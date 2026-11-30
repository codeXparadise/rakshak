import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { createServer as createViteServer } from 'vite';
import {
  db,
  RoleForbiddenError,
  signSessionToken,
  UPLOADS_DIR,
  verifySessionToken,
} from './server/db';
import { validateRegistrationStep } from './src/utils/emergencyLogic';
import type {
  DevicePermission,
  EmergencyCategory,
  EmergencyMode,
  RegistrationPayload,
  SosCase,
  ThemeMode,
} from './src/types/rakshak';

const PORT = 3000;
const app = express();

app.use(express.json({ limit: '2mb' }));

// Allowed MIME types for user-recorded audio notes, photos, and videos
const ALLOWED_MIME_PREFIXES = ['audio/', 'image/', 'video/'];
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_MIME_PREFIXES.some((prefix) => file.mimetype.startsWith(prefix))) {
      cb(null, true);
    } else {
      cb(new Error('Only audio, image, and video evidence files are permitted.'));
    }
  },
});

// Real-time SSE subscribers keyed by caseId (complements Supabase Realtime)
const caseStreamClients = new Map<string, Set<Response>>();

function broadcastCaseUpdate(sosCase: SosCase): void {
  const clients = caseStreamClients.get(sosCase.id);
  if (!clients) return;
  const payload = `data: ${JSON.stringify(sosCase)}\n\n`;
  for (const res of clients) {
    try {
      res.write(payload);
    } catch {
      clients.delete(res);
    }
  }
}

interface AuthedRequest extends Request {
  userId?: string;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const queryToken = typeof req.query.token === 'string' ? req.query.token.trim() : '';
  const resolved = verifySessionToken(token || queryToken);
  if (!resolved) {
    res.status(401).json({ error: 'Authentication required. Please log in to RAKSHAK.' });
    return;
  }
  req.userId = resolved;
  next();
}

// Public Supabase client configuration (never exposes SUPABASE_SERVICE_ROLE_KEY)
app.get('/api/config/public', async (_req, res) => {
  const syncStatus = await db.probeSupabase(false);
  const pub = db.getPublicSupabaseConfig();
  res.json({
    supabaseUrl: pub.url,
    supabaseAnonKey: pub.anonKey,
    syncStatus,
  });
});

app.post('/api/system/verify-supabase', async (_req, res) => {
  const syncStatus = await db.probeSupabase(true);
  res.json({ syncStatus });
});

app.post('/api/system/migrate-postgres', async (_req, res) => {
  const result = await db.migrateDirectPostgres();
  res.status(result.migrated ? 200 : 400).json(result);
});

app.get('/api/system/schema-sql', (_req, res) => {
  try {
    const schemaPath = path.resolve(process.cwd(), 'supabase', 'schema.sql');
    const sql = fs.readFileSync(schemaPath, 'utf8');
    res.json({ sql });
  } catch {
    res.status(404).json({ error: 'Schema SQL file not found.' });
  }
});

// Multi-step Registration -> creates Profile, Primary Contact, and Android Permissions in DB
app.post('/api/auth/register', async (req, res) => {
  try {
    const body = req.body as Partial<RegistrationPayload>;
    const step1Errors = validateRegistrationStep(1, body);
    const step2Errors = validateRegistrationStep(2, body);
    const step3Errors = validateRegistrationStep(3, body);
    const allErrors = { ...step1Errors, ...step2Errors, ...step3Errors };

    if (Object.keys(allErrors).length > 0) {
      res.status(400).json({ error: 'Please complete all required registration fields.', fields: allErrors });
      return;
    }

    const created = await db.registerUser(body as RegistrationPayload);
    const token = signSessionToken(created.profile.id);
    const syncStatus = await db.probeSupabase(false);

    res.status(201).json({
      token,
      profile: created.profile,
      contacts: created.contacts,
      permissions: created.permissions,
      cases: [],
      syncStatus,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Registration failed.';
    const status = err instanceof RoleForbiddenError ? 403 : 400;
    res.status(status).json({ error: message });
  }
});

// Login with Phone or Email + Password
app.post('/api/auth/login', async (req, res) => {
  try {
    const identifier = typeof req.body?.identifier === 'string' ? req.body.identifier.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!identifier || !password) {
      res.status(400).json({ error: 'Please enter your phone or email and password.' });
      return;
    }

    const profile = await db.authenticateUser(identifier, password);
    if (!profile) {
      res.status(401).json({ error: 'Invalid credentials. Check your phone/email and password or register a new account.' });
      return;
    }

    const [contacts, permissions, cases, syncStatus] = await Promise.all([
      db.getUserContacts(profile.id),
      db.getUserPermissions(profile.id),
      db.getUserCases(profile.id),
      db.probeSupabase(false),
    ]);

    const token = signSessionToken(profile.id);
    res.json({ token, profile, contacts, permissions, cases, syncStatus });
  } catch (err) {
    const status = err instanceof RoleForbiddenError ? 403 : 500;
    res.status(status).json({ error: err instanceof Error ? err.message : 'Login failed.' });
  }
});

// Fetch live authenticated user state strictly from DB
app.get('/api/auth/me', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const profile = await db.getProfileById(req.userId!);
    if (!profile) {
      res.status(404).json({ error: 'User profile not found.' });
      return;
    }
    const [contacts, permissions, cases, syncStatus] = await Promise.all([
      db.getUserContacts(profile.id),
      db.getUserPermissions(profile.id),
      db.getUserCases(profile.id),
      db.probeSupabase(false),
    ]);
    res.json({ profile, contacts, permissions, cases, syncStatus });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load session.' });
  }
});

// Update Profile / Medical ID / Preferences
app.patch('/api/profile', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const body = req.body ?? {};
    const validThemes: ThemeMode[] = ['light', 'dark', 'system'];
    const themePreference =
      typeof body.themePreference === 'string' && validThemes.includes(body.themePreference as ThemeMode)
        ? (body.themePreference as ThemeMode)
        : undefined;

    const updated = await db.updateProfile(req.userId!, {
      email: typeof body.email === 'string' ? body.email : undefined,
      fullName: typeof body.fullName === 'string' ? body.fullName : undefined,
      phone: typeof body.phone === 'string' ? body.phone : undefined,
      city: typeof body.city === 'string' ? body.city : undefined,
      address: typeof body.address === 'string' ? body.address : undefined,
      pincode: typeof body.pincode === 'string' ? body.pincode : undefined,
      dateOfBirth: typeof body.dateOfBirth === 'string' ? body.dateOfBirth : undefined,
      gender: typeof body.gender === 'string' ? body.gender : undefined,
      bloodGroup: typeof body.bloodGroup === 'string' ? body.bloodGroup : undefined,
      allergies: typeof body.allergies === 'string' ? body.allergies : undefined,
      medications: typeof body.medications === 'string' ? body.medications : undefined,
      medicalConditions:
        typeof body.medicalConditions === 'string' ? body.medicalConditions : undefined,
      organDonor: typeof body.organDonor === 'boolean' ? body.organDonor : undefined,
      emergencyNotes: typeof body.emergencyNotes === 'string' ? body.emergencyNotes : undefined,
      hapticsEnabled: typeof body.hapticsEnabled === 'boolean' ? body.hapticsEnabled : undefined,
      themePreference,
    });
    res.json({ profile: updated });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Profile update failed.' });
  }
});

// Change Password
app.post('/api/auth/change-password', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const currentPassword = String(req.body?.currentPassword ?? '');
    const newPassword = String(req.body?.newPassword ?? '');
    await db.changePassword(req.userId!, currentPassword, newPassword);
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to change password.' });
  }
});

// Delete Account
app.delete('/api/account', requireAuth, async (req: AuthedRequest, res) => {
  try {
    await db.deleteAccount(req.userId!);
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to delete account.' });
  }
});

// Trusted Circle Contacts CRUD
app.get('/api/contacts', requireAuth, async (req: AuthedRequest, res) => {
  const contacts = await db.getUserContacts(req.userId!);
  res.json({ contacts });
});

app.post('/api/contacts', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const relation = typeof req.body?.relation === 'string' ? req.body.relation.trim() : 'Guardian';
    const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';
    const isPrimary = Boolean(req.body?.isPrimary);

    if (name.length < 2 || phone.replace(/\D/g, '').length < 10) {
      res.status(400).json({ error: 'Enter a valid contact name and 10-digit phone number.' });
      return;
    }

    const contact = await db.addContact(req.userId!, { name, relation, phone, isPrimary });
    const contacts = await db.getUserContacts(req.userId!);
    res.status(201).json({ contact, contacts });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to save contact.' });
  }
});

app.delete('/api/contacts/:id', requireAuth, async (req: AuthedRequest, res) => {
  const deleted = await db.deleteContact(req.userId!, String(req.params.id));
  if (!deleted) {
    res.status(404).json({ error: 'Contact not found.' });
    return;
  }
  const contacts = await db.getUserContacts(req.userId!);
  res.json({ deleted: true, contacts });
});

// Android Device Permissions Matrix
app.put('/api/permissions', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const permissionKey = req.body?.permissionKey as DevicePermission['permissionKey'];
    const granted = Boolean(req.body?.granted);
    const permissions = await db.setUserPermission(req.userId!, permissionKey, granted);
    res.json({ permissions });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to update permission.' });
  }
});

// Safe Zones Directory (populated in database, fetched via API)
app.get('/api/safe-zones', async (req, res) => {
  const zoneType = typeof req.query.zoneType === 'string' ? req.query.zoneType : undefined;
  const zones = await db.getSafeZones(zoneType);
  res.json({ zones });
});

// Emergency SOS Cases
app.get('/api/cases', requireAuth, async (req: AuthedRequest, res) => {
  const cases = await db.getUserCases(req.userId!);
  res.json({ cases });
});

app.post('/api/cases', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const sosMode = req.body?.sosMode as EmergencyMode;
    const category = req.body?.category as EmergencyCategory;
    const locationAddress =
      typeof req.body?.locationAddress === 'string' ? req.body.locationAddress.trim() : '';

    if (sosMode !== 'self' && sosMode !== 'third_person') {
      res.status(400).json({ error: 'Invalid SOS mode.' });
      return;
    }
    if (category !== 'human' && category !== 'animal' && category !== 'fire') {
      res.status(400).json({ error: 'Invalid emergency category.' });
      return;
    }
    if (locationAddress.length < 3) {
      res.status(400).json({ error: 'Incident location is required to dispatch responders.' });
      return;
    }

    const createdCase = await db.createSosCase(req.userId!, {
      sosMode,
      category,
      locationAddress,
      latitude: typeof req.body?.latitude === 'number' ? req.body.latitude : null,
      longitude: typeof req.body?.longitude === 'number' ? req.body.longitude : null,
      accuracyMeters: typeof req.body?.accuracyMeters === 'number' ? req.body.accuracyMeters : 3,
      description: typeof req.body?.description === 'string' ? req.body.description : '',
      quickTags: Array.isArray(req.body?.quickTags) ? req.body.quickTags : [],
    });

    broadcastCaseUpdate(createdCase);
    res.status(201).json({ sosCase: createdCase });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to create SOS case.' });
  }
});

app.get('/api/cases/:id', requireAuth, async (req: AuthedRequest, res) => {
  const sosCase = await db.getCaseById(req.userId!, String(req.params.id));
  if (!sosCase) {
    res.status(404).json({ error: 'Case not found.' });
    return;
  }
  res.json({ sosCase });
});

app.post('/api/cases/:id/advance', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const updated = await db.advanceCaseStage(req.userId!, String(req.params.id));
    broadcastCaseUpdate(updated);
    res.json({ sosCase: updated });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to advance case.' });
  }
});

// Audio & Image/Video Evidence Upload -> Supabase Storage (`sos-media`) or local mirror
app.post(
  '/api/cases/:id/media',
  requireAuth,
  upload.single('file'),
  async (req: AuthedRequest, res) => {
    try {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'Please attach an audio, photo, or video file.' });
        return;
      }
      const durationSeconds = Number(req.body?.durationSeconds || 0) || 0;
      const mediaItem = await db.saveCaseMedia({
        userId: req.userId!,
        caseId: String(req.params.id),
        fileBuffer: file.buffer,
        originalName: file.originalname || 'evidence-upload',
        mimeType: file.mimetype,
        durationSeconds,
      });

      const updatedCase = await db.getCaseById(req.userId!, String(req.params.id));
      if (updatedCase) broadcastCaseUpdate(updatedCase);
      res.status(201).json({ media: mediaItem, sosCase: updatedCase });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Media upload failed.' });
    }
  }
);

// Serve locally mirrored evidence files with strict path confinement
app.get('/api/media/:filename', (req, res) => {
  const rawName = path.basename(String(req.params.filename));
  const resolved = path.resolve(UPLOADS_DIR, rawName);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).json({ error: 'Media file not found.' });
    return;
  }
  res.sendFile(resolved);
});

// Real-time Server-Sent Events stream for live Case Tracking updates
app.get('/api/cases/:id/stream', requireAuth, async (req: AuthedRequest, res) => {
  const caseId = String(req.params.id);
  const owned = await db.getCaseById(req.userId!, caseId);
  if (!owned) {
    res.status(404).json({ error: 'Case not found.' });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  res.write(`data: ${JSON.stringify(owned)}\n\n`);

  let set = caseStreamClients.get(caseId);
  if (!set) {
    set = new Set();
    caseStreamClients.set(caseId, set);
  }
  set.add(res);

  const heartbeat = setInterval(() => {
    try {
      res.write(': keepalive\n\n');
    } catch {
      clearInterval(heartbeat);
    }
  }, 20000);

  req.on('close', () => {
    clearInterval(heartbeat);
    set?.delete(res);
  });
});

// Error handler for Multer / JSON errors
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  res.status(400).json({ error: err.message || 'Request failed.' });
});

export { app };
export default app;

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`RAKSHAK server listening on http://0.0.0.0:${PORT}`);
  });
}

if (!process.env.VERCEL && !process.env.NETLIFY && !process.env.AWS_LAMBDA_FUNCTION_NAME) {
  startServer();
}
