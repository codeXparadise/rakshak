import 'dotenv/config';
import { AsyncLocalStorage } from 'node:async_hooks';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Pool } from 'pg';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  CATEGORY_META,
  DEFAULT_ANDROID_PERMISSIONS,
  buildInitialTimeline,
  buildTriageSummary,
  computeNextCaseStage,
  generateCaseCode,
} from '../src/utils/emergencyLogic';
import type {
  CaseMediaItem,
  CaseStatus,
  DevicePermission,
  EmergencyCategory,
  EmergencyMode,
  RegistrationPayload,
  SafeZone,
  SosCase,
  SupabaseSyncStatus,
  ThemeMode,
  TimelineEvent,
  TrustedContact,
  UserProfile,
} from '../src/types/rakshak';

const REQUIRED_TABLES = [
  'profiles',
  'trusted_contacts',
  'device_permissions',
  'sos_cases',
  'case_timeline_events',
  'case_media',
  'safe_zones',
] as const;

const SEED_SAFE_ZONES: Omit<SafeZone, 'id'>[] = [
  {
    name: 'AIIMS Trauma & Emergency Center',
    zoneType: 'hospital',
    address: 'Ring Road, Ansari Nagar East, New Delhi',
    city: 'New Delhi',
    phone: '108',
    latitude: 28.5672,
    longitude: 77.21,
    open247: true,
    responseCapacity: 'Level 1 Trauma • 14 Ambulances',
  },
  {
    name: 'Central Dispatch Station Desk #4',
    zoneType: 'police',
    address: 'Sector 14 Main Expressway, Gurugram',
    city: 'Gurugram',
    phone: '112',
    latitude: 28.4744,
    longitude: 77.0432,
    open247: true,
    responseCapacity: 'Rapid PCR Dispatch • 24/7',
  },
  {
    name: 'Safdarjung Fire & Rescue Station',
    zoneType: 'fire',
    address: 'Aurobindo Marg, South Delhi',
    city: 'New Delhi',
    phone: '101',
    latitude: 28.5681,
    longitude: 77.2066,
    open247: true,
    responseCapacity: '4 Fire Tenders • Hydraulic Rescue',
  },
  {
    name: 'Sanjay Gandhi Animal Care Rescue',
    zoneType: 'animal_rescue',
    address: 'Raja Garden, Shivaji Marg, New Delhi',
    city: 'New Delhi',
    phone: '011-25448062',
    latitude: 28.6534,
    longitude: 77.1219,
    open247: true,
    responseCapacity: 'Wildlife & Stray Ambulance Unit',
  },
  {
    name: 'Medanta Emergency Trauma Hub',
    zoneType: 'hospital',
    address: 'CH Baktawar Singh Rd, Sector 38, Gurugram',
    city: 'Gurugram',
    phone: '108',
    latitude: 28.4395,
    longitude: 77.0407,
    open247: true,
    responseCapacity: 'Cardiac & Trauma ICU • Active',
  },
  {
    name: 'Connaught Place Citizen Safety Post',
    zoneType: 'police',
    address: 'Outer Circle, Block M, New Delhi',
    city: 'New Delhi',
    phone: '112',
    latitude: 28.6328,
    longitude: 77.2197,
    open247: true,
    responseCapacity: 'Emergency PCR & Rapid Response',
  },
];

const IS_SERVERLESS = Boolean(
  process.env.VERCEL || process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME
);
export const DATA_DIR = IS_SERVERLESS
  ? path.join(os.tmpdir(), 'rakshak-data')
  : path.resolve(process.cwd(), 'data');
export const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

const SESSION_SECRET = (() => {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16) {
    return process.env.SESSION_SECRET;
  }
  if (
    process.env.SUPABASE_SERVICE_ROLE_KEY &&
    process.env.SUPABASE_SERVICE_ROLE_KEY.length >= 16
  ) {
    return crypto
      .createHash('sha256')
      .update(`rakshak-session:${process.env.SUPABASE_SERVICE_ROLE_KEY}`)
      .digest('hex');
  }
  if (IS_SERVERLESS) {
    const seed =
      process.env.SITE_ID ||
      process.env.NETLIFY_SITE_ID ||
      process.env.NEXT_PUBLIC_SUPABASE_URL ||
      'rakshak-serverless';
    return crypto.createHash('sha256').update(`rakshak-session:${seed}`).digest('hex');
  }
  return crypto.randomBytes(32).toString('hex');
})();

const userTokenStorage = new AsyncLocalStorage<string | undefined>();

export function signSessionToken(userId: string, sbToken?: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      uid: userId,
      ...(sbToken ? { sb: sbToken } : {}),
      iat: Date.now(),
      exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
    })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySessionPayload(
  token: string
): { userId: string; sbToken?: string } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      uid?: string;
      sb?: string;
      exp?: number;
    };
    if (!parsed.uid || !parsed.exp || Date.now() > parsed.exp) return null;
    return { userId: parsed.uid, sbToken: parsed.sb };
  } catch {
    return null;
  }
}

export function verifySessionToken(token: string): string | null {
  return verifySessionPayload(token)?.userId ?? null;
}

export class RoleForbiddenError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RoleForbiddenError';
  }
}

const RESPONDER_ROLES = new Set(['operator', 'supervisor', 'admin', 'responder']);

class RakshakDatabase {
  private sqlite: DatabaseSync;
  private supabase: SupabaseClient | null = null;
  private supabaseAuth: SupabaseClient | null = null;
  private hasServiceRoleKey = false;
  private lastSbTokens = new Map<string, string>();
  private pgPool: Pool | null = null;
  private supabaseUrl: string;
  private supabaseAnonKey: string;
  private directPostgresHost: string;
  private syncStatus: SupabaseSyncStatus;
  private lastProbeAt = 0;
  private pgMigrationAttempted = false;

  constructor() {
    this.supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
    this.supabaseAnonKey = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '').trim();
    const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
    this.hasServiceRoleKey = Boolean(
      serviceRoleKey &&
        (serviceRoleKey.startsWith('eyJ') || serviceRoleKey.startsWith('sb_secret_'))
    );

    if (this.supabaseUrl && this.supabaseAnonKey) {
      this.supabaseAuth = createClient(this.supabaseUrl, this.supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      this.supabase = createClient(
        this.supabaseUrl,
        this.hasServiceRoleKey ? serviceRoleKey : this.supabaseAnonKey,
        {
          auth: { persistSession: false, autoRefreshToken: false },
        }
      );
    }

    let urlHost = '';
    let derivedDbHost = 'db.vtemsbjfsudijfrglvnn.supabase.co';
    try {
      if (this.supabaseUrl) {
        urlHost = new URL(this.supabaseUrl).host;
        const ref = urlHost.split('.')[0];
        if (ref) derivedDbHost = `db.${ref}.supabase.co`;
      }
    } catch {
      urlHost = '';
    }

    this.directPostgresHost = (process.env.SUPABASE_DB_HOST || derivedDbHost).trim();
    const databaseUrl = (process.env.DATABASE_URL || '').trim();
    const dbPassword = (process.env.SUPABASE_DB_PASSWORD || process.env.PGPASSWORD || '').trim();
    const directPostgresConfigured = Boolean(databaseUrl || dbPassword);

    if (directPostgresConfigured) {
      this.pgPool = databaseUrl
        ? new Pool({
            connectionString: databaseUrl,
            ssl: { rejectUnauthorized: false },
            connectionTimeoutMillis: 8000,
          })
        : new Pool({
            host: this.directPostgresHost,
            port: Number(process.env.SUPABASE_DB_PORT || 5432),
            database: (process.env.SUPABASE_DB_NAME || 'postgres').trim(),
            user: (process.env.SUPABASE_DB_USER || 'postgres').trim(),
            password: dbPassword,
            ssl: { rejectUnauthorized: false },
            connectionTimeoutMillis: 8000,
          });
    }

    this.syncStatus = {
      configured: Boolean(this.supabaseUrl && this.supabaseAnonKey),
      urlHost,
      tablesReady: false,
      storageReady: false,
      activeEngine: 'sqlite_local_mirror',
      realtimeEnabled: false,
      directPostgresHost: this.directPostgresHost,
      directPostgresConfigured,
      directPostgresConnected: false,
      checkedAt: new Date().toISOString(),
      missingTables: [...REQUIRED_TABLES],
    };

    this.sqlite = new DatabaseSync(path.join(DATA_DIR, 'rakshak.db'));
    this.initSqliteSchema();

    if (this.pgPool) {
      this.migrateDirectPostgres().catch(() => {});
    }
  }

  public async migrateDirectPostgres(): Promise<{
    migrated: boolean;
    error?: string;
    syncStatus: SupabaseSyncStatus;
  }> {
    if (!this.pgPool) {
      const syncStatus = await this.probeSupabase(true);
      return {
        migrated: false,
        error: `Add SUPABASE_DB_PASSWORD or DATABASE_URL to .env to connect directly to ${this.directPostgresHost}:5432.`,
        syncStatus,
      };
    }

    try {
      const client = await this.pgPool.connect();
      try {
        const schemaPath = path.resolve(process.cwd(), 'supabase', 'schema.sql');
        const schemaSql = fs.readFileSync(schemaPath, 'utf8');
        await client.query(schemaSql);
        await client.query(`NOTIFY pgrst, 'reload schema';`);
        this.syncStatus = {
          ...this.syncStatus,
          directPostgresConnected: true,
          directPostgresError: undefined,
        };
      } finally {
        client.release();
      }
      // Allow PostgREST schema cache 600ms to reload after NOTIFY
      await new Promise((r) => setTimeout(r, 600));
      const syncStatus = await this.probeSupabase(true);
      return { migrated: true, syncStatus };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Direct PostgreSQL connection failed.';
      this.syncStatus = {
        ...this.syncStatus,
        directPostgresConnected: false,
        directPostgresError: message,
      };
      const syncStatus = await this.probeSupabase(true);
      return { migrated: false, error: message, syncStatus };
    }
  }

  private initSqliteSchema(): void {
    this.sqlite.exec(`
      PRAGMA foreign_keys = ON;

      CREATE TABLE IF NOT EXISTS profiles (
        id TEXT PRIMARY KEY,
        email TEXT UNIQUE NOT NULL,
        phone TEXT UNIQUE NOT NULL,
        full_name TEXT NOT NULL,
        date_of_birth TEXT DEFAULT '',
        gender TEXT DEFAULT '',
        city TEXT NOT NULL DEFAULT '',
        address TEXT NOT NULL DEFAULT '',
        pincode TEXT DEFAULT '',
        blood_group TEXT DEFAULT 'O+',
        allergies TEXT DEFAULT '',
        medications TEXT DEFAULT '',
        medical_conditions TEXT DEFAULT '',
        organ_donor INTEGER DEFAULT 0,
        emergency_notes TEXT DEFAULT '',
        haptics_enabled INTEGER DEFAULT 1,
        theme_preference TEXT DEFAULT 'system',
        password_hash TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS trusted_contacts (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        name TEXT NOT NULL,
        relation TEXT NOT NULL DEFAULT 'Emergency Contact',
        phone TEXT NOT NULL,
        is_primary INTEGER NOT NULL DEFAULT 0,
        notify_on_sos INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS device_permissions (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        permission_key TEXT NOT NULL,
        label TEXT NOT NULL,
        android_manifest_name TEXT NOT NULL,
        granted INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL,
        UNIQUE(user_id, permission_key),
        FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS sos_cases (
        id TEXT PRIMARY KEY,
        case_code TEXT UNIQUE NOT NULL,
        user_id TEXT NOT NULL,
        sos_mode TEXT NOT NULL,
        category TEXT NOT NULL,
        status TEXT NOT NULL,
        location_address TEXT NOT NULL,
        latitude REAL,
        longitude REAL,
        accuracy_meters REAL DEFAULT 3.0,
        description TEXT DEFAULT '',
        quick_tags_json TEXT DEFAULT '[]',
        responder_unit TEXT NOT NULL,
        dispatch_center TEXT NOT NULL,
        eta_minutes INTEGER NOT NULL DEFAULT 4,
        distance_km REAL NOT NULL DEFAULT 1.2,
        triage_summary TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS case_timeline_events (
        id TEXT PRIMARY KEY,
        case_id TEXT NOT NULL,
        step_index INTEGER NOT NULL,
        title TEXT NOT NULL,
        subtitle TEXT NOT NULL,
        status TEXT NOT NULL,
        occurred_at TEXT,
        created_at TEXT NOT NULL,
        UNIQUE(case_id, step_index),
        FOREIGN KEY (case_id) REFERENCES sos_cases(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS case_media (
        id TEXT PRIMARY KEY,
        case_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        media_type TEXT NOT NULL,
        file_name TEXT NOT NULL,
        mime_type TEXT NOT NULL,
        storage_path TEXT NOT NULL,
        public_url TEXT NOT NULL,
        duration_seconds INTEGER DEFAULT 0,
        created_at TEXT NOT NULL,
        FOREIGN KEY (case_id) REFERENCES sos_cases(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS safe_zones (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        zone_type TEXT NOT NULL,
        address TEXT NOT NULL,
        city TEXT NOT NULL,
        phone TEXT NOT NULL,
        latitude REAL NOT NULL,
        longitude REAL NOT NULL,
        open_24_7 INTEGER NOT NULL DEFAULT 1,
        response_capacity TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
    `);

    const countRow = this.sqlite.prepare('SELECT COUNT(*) as cnt FROM safe_zones').get() as {
      cnt: number;
    };
    if (countRow.cnt === 0) {
      const insert = this.sqlite.prepare(`
        INSERT INTO safe_zones (id, name, zone_type, address, city, phone, latitude, longitude, open_24_7, response_capacity, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const now = new Date().toISOString();
      for (const z of SEED_SAFE_ZONES) {
        insert.run(
          crypto.randomUUID(),
          z.name,
          z.zoneType,
          z.address,
          z.city,
          z.phone,
          z.latitude,
          z.longitude,
          z.open247 ? 1 : 0,
          z.responseCapacity,
          now
        );
      }
    }
  }

  public getPublicSupabaseConfig(): { url: string; anonKey: string } {
    return {
      url: this.supabaseUrl,
      anonKey: this.supabaseAnonKey,
    };
  }

  public async probeSupabase(force = false): Promise<SupabaseSyncStatus> {
    if (!this.supabase || !this.supabaseUrl || !this.supabaseAnonKey) {
      return this.syncStatus;
    }
    const now = Date.now();
    if (!force && now - this.lastProbeAt < 20000) {
      return this.syncStatus;
    }
    this.lastProbeAt = now;

    const missingTables: string[] = [];
    let permissionDenied = false;
    await Promise.all(
      REQUIRED_TABLES.map(async (tableName) => {
        try {
          const { error } = await this.supabase!.from(tableName).select('id').limit(1);
          if (error) {
            if (error.code === '42501' || error.message.toLowerCase().includes('permission denied')) {
              permissionDenied = true;
            }
            missingTables.push(tableName);
          }
        } catch {
          missingTables.push(tableName);
        }
      })
    );

    let storageReady = false;
    try {
      const res = await fetch(`${this.supabaseUrl}/storage/v1/bucket`, {
        headers: { apikey: this.supabaseAnonKey },
      });
      if (res.ok) {
        const buckets = (await res.json()) as Array<{ id?: string; name?: string }>;
        storageReady = buckets.some((b) => b.id === 'sos-media' || b.name === 'sos-media');
      }
    } catch {
      storageReady = false;
    }

    const tablesReady = missingTables.length === 0;
    if (!tablesReady && this.pgPool && !this.pgMigrationAttempted) {
      this.pgMigrationAttempted = true;
      return (await this.migrateDirectPostgres()).syncStatus;
    }
    this.syncStatus = {
      ...this.syncStatus,
      tablesReady,
      storageReady,
      activeEngine: tablesReady
        ? this.syncStatus.directPostgresConnected
          ? 'supabase_postgres'
          : 'supabase'
        : 'sqlite_local_mirror',
      realtimeEnabled: tablesReady,
      directPostgresError:
        !tablesReady && permissionDenied && !this.syncStatus.directPostgresError
          ? 'Supabase tables exist but need GRANT permissions for anon/authenticated. Add SUPABASE_DB_PASSWORD to .env or run the updated supabase/schema.sql.'
          : this.syncStatus.directPostgresError,
      checkedAt: new Date().toISOString(),
      missingTables,
    };
    return this.syncStatus;
  }

  private mapProfileRow(row: Record<string, unknown>): UserProfile {
    return {
      id: String(row.id),
      email: String(row.email),
      phone: String(row.phone),
      fullName: String(row.full_name),
      dateOfBirth: String(row.date_of_birth ?? ''),
      gender: String(row.gender ?? ''),
      city: String(row.city ?? ''),
      address: String(row.address ?? ''),
      pincode: String(row.pincode ?? ''),
      bloodGroup: String(row.blood_group ?? 'O+'),
      allergies: String(row.allergies ?? ''),
      medications: String(row.medications ?? ''),
      medicalConditions: String(row.medical_conditions ?? ''),
      organDonor: Boolean(row.organ_donor),
      emergencyNotes: String(row.emergency_notes ?? ''),
      hapticsEnabled: row.haptics_enabled === undefined ? true : Boolean(row.haptics_enabled),
      themePreference: (row.theme_preference as ThemeMode) || 'system',
      createdAt: String(row.created_at),
    };
  }

  private mapContactRow(row: Record<string, unknown>): TrustedContact {
    return {
      id: String(row.id),
      userId: String(row.user_id),
      name: String(row.name),
      relation: String(row.relation ?? 'Emergency Contact'),
      phone: String(row.phone),
      isPrimary: Boolean(row.is_primary),
      notifyOnSos: row.notify_on_sos === undefined ? true : Boolean(row.notify_on_sos),
      createdAt: String(row.created_at),
    };
  }

  private mapTimelineRow(row: Record<string, unknown>): TimelineEvent {
    return {
      id: String(row.id),
      caseId: String(row.case_id),
      stepIndex: Number(row.step_index),
      title: String(row.title),
      subtitle: String(row.subtitle),
      status: row.status as TimelineEvent['status'],
      occurredAt: row.occurred_at ? String(row.occurred_at) : null,
    };
  }

  private mapMediaRow(row: Record<string, unknown>): CaseMediaItem {
    return {
      id: String(row.id),
      caseId: String(row.case_id),
      userId: String(row.user_id),
      mediaType: row.media_type as CaseMediaItem['mediaType'],
      fileName: String(row.file_name),
      mimeType: String(row.mime_type),
      storagePath: String(row.storage_path),
      publicUrl: String(row.public_url),
      durationSeconds: Number(row.duration_seconds ?? 0),
      createdAt: String(row.created_at),
    };
  }

  private mapSafeZoneRow(row: Record<string, unknown>): SafeZone {
    return {
      id: String(row.id),
      name: String(row.name),
      zoneType: row.zone_type as SafeZone['zoneType'],
      address: String(row.address),
      city: String(row.city),
      phone: String(row.phone),
      latitude: Number(row.latitude),
      longitude: Number(row.longitude),
      open247: Boolean(row.open_24_7),
      responseCapacity: String(row.response_capacity),
    };
  }

  private async useSupabase(): Promise<boolean> {
    const status = await this.probeSupabase(false);
    return Boolean(this.supabase && status.tablesReady);
  }

  public runWithUserToken<T>(sbToken: string | undefined, fn: () => T): T {
    return userTokenStorage.run(sbToken, fn);
  }

  public consumeLastSbToken(userId: string): string | undefined {
    const token = this.lastSbTokens.get(userId);
    if (token) this.lastSbTokens.delete(userId);
    return token;
  }

  private dbClient(): SupabaseClient {
    if (this.hasServiceRoleKey || !this.supabaseUrl || !this.supabaseAnonKey) {
      return this.supabase!;
    }
    const sbToken = userTokenStorage.getStore();
    if (sbToken) {
      return createClient(this.supabaseUrl, this.supabaseAnonKey, {
        global: { headers: { Authorization: `Bearer ${sbToken}` } },
        auth: { persistSession: false, autoRefreshToken: false },
      });
    }
    return this.supabase!;
  }

  public async registerUser(payload: RegistrationPayload): Promise<{
    profile: UserProfile;
    contacts: TrustedContact[];
    permissions: DevicePermission[];
  }> {
    const email = payload.email.trim().toLowerCase();
    const phone = payload.phone.trim();
    const passwordHash = hashPassword(payload.password);
    const userId = crypto.randomUUID();
    const now = new Date().toISOString();

    if (await this.useSupabase()) {
      const [{ data: existingResponder }, { data: existingEmail }, { data: existingPhone }] =
        await Promise.all([
          this.supabase!.from('responder_profiles').select('id').ilike('email', email).limit(1),
          this.supabase!.from('profiles').select('id').eq('email', email).limit(1),
          this.supabase!.from('profiles').select('id').eq('phone', phone).limit(1),
        ]);

      if (existingResponder && existingResponder.length > 0) {
        throw new RoleForbiddenError(
          'This email belongs to a Responder/Admin account. Responders cannot register as Citizens.'
        );
      }
      if (
        (existingEmail && existingEmail.length > 0) ||
        (existingPhone && existingPhone.length > 0)
      ) {
        throw new Error('An account with this email or phone number already exists.');
      }

      let resolvedUserId: string = userId;
      let writeClient: SupabaseClient = this.supabase!;
      if (this.hasServiceRoleKey) {
        const { data: usersList } = await this.supabase!.auth.admin.listUsers({ perPage: 200 });
        const existingAuth = usersList?.users?.find(
          (u) => (u.email || '').toLowerCase() === email
        );
        if (existingAuth) {
          const existingRole = String(existingAuth.app_metadata?.role || '').toLowerCase();
          if (RESPONDER_ROLES.has(existingRole)) {
            throw new RoleForbiddenError(
              'This email belongs to a Responder/Admin account. Responders cannot register as Citizens.'
            );
          }
          resolvedUserId = existingAuth.id;
        } else {
          const { data: createdAuth, error: authCreateErr } =
            await this.supabase!.auth.admin.createUser({
              id: userId,
              email,
              password: payload.password,
              email_confirm: true,
              app_metadata: { role: 'citizen' },
              user_metadata: {
                full_name: payload.fullName.trim(),
                phone,
              },
            });
          if (authCreateErr) {
            throw new Error(authCreateErr.message || 'Unable to register auth user.');
          }
          if (createdAuth.user?.id) {
            resolvedUserId = createdAuth.user.id;
          }
        }
      } else if (this.supabaseAuth) {
        const { data: signUpData, error: signUpErr } = await this.supabaseAuth.auth.signUp({
          email,
          password: payload.password,
          options: {
            data: {
              full_name: payload.fullName.trim(),
              phone,
            },
          },
        });
        if (signUpErr) {
          throw new Error(signUpErr.message || 'Unable to register auth user.');
        }
        if (signUpData.user?.id) {
          resolvedUserId = signUpData.user.id;
        }
        if (signUpData.session?.access_token) {
          this.lastSbTokens.set(resolvedUserId, signUpData.session.access_token);
          writeClient = createClient(this.supabaseUrl, this.supabaseAnonKey, {
            global: { headers: { Authorization: `Bearer ${signUpData.session.access_token}` } },
            auth: { persistSession: false, autoRefreshToken: false },
          });
        }
      }

      const { data: inserted, error: profErr } = await writeClient
        .from('profiles')
        .insert({
          id: resolvedUserId,
          email,
          phone,
          full_name: payload.fullName.trim(),
          role: 'citizen',
          date_of_birth: payload.dateOfBirth || '',
          gender: payload.gender || '',
          city: payload.city.trim(),
          address: payload.address.trim(),
          pincode: (payload.pincode || '').trim(),
          blood_group: payload.bloodGroup || 'O+',
          allergies: (payload.allergies || '').trim(),
          medications: (payload.medications || '').trim(),
          medical_conditions: (payload.medicalConditions || '').trim(),
          organ_donor: Boolean(payload.organDonor),
          emergency_notes: (payload.emergencyNotes || '').trim(),
          haptics_enabled: true,
          theme_preference: 'system',
          password_hash: passwordHash,
        })
        .select('*')
        .single();

      if (profErr || !inserted) {
        throw new Error(profErr?.message || 'Unable to create profile in Supabase.');
      }

      const contacts: TrustedContact[] = [];
      if (payload.emergencyContactName?.trim() && payload.emergencyContactPhone?.trim()) {
        const { data: contactRow } = await writeClient
          .from('trusted_contacts')
          .insert({
            user_id: resolvedUserId,
            name: payload.emergencyContactName.trim(),
            relation: (payload.emergencyContactRelation || 'Primary Guardian').trim(),
            phone: payload.emergencyContactPhone.trim(),
            is_primary: true,
            notify_on_sos: true,
          })
          .select('*')
          .single();
        if (contactRow) contacts.push(this.mapContactRow(contactRow));
      }

      const permRows = DEFAULT_ANDROID_PERMISSIONS.map((p) => ({
        user_id: resolvedUserId,
        permission_key: p.permissionKey,
        label: p.label,
        android_manifest_name: p.androidManifestName,
        granted: Boolean(payload.permissions?.[p.permissionKey]),
        updated_at: now,
      }));
      await writeClient.from('device_permissions').insert(permRows);

      const permissions = await this.runWithUserToken(
        this.lastSbTokens.get(resolvedUserId),
        () => this.getUserPermissions(resolvedUserId)
      );
      return {
        profile: this.mapProfileRow(inserted),
        contacts,
        permissions,
      };
    }

    // SQLite persistence path (active until Supabase SQL schema is executed)
    const dup = this.sqlite
      .prepare('SELECT id FROM profiles WHERE lower(email) = ? OR phone = ? LIMIT 1')
      .get(email, phone);
    if (dup) {
      throw new Error('An account with this email or phone number already exists.');
    }

    this.sqlite
      .prepare(
        `INSERT INTO profiles (
          id, email, phone, full_name, date_of_birth, gender, city, address, pincode,
          blood_group, allergies, medications, medical_conditions, organ_donor,
          emergency_notes, haptics_enabled, theme_preference, password_hash, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        userId,
        email,
        phone,
        payload.fullName.trim(),
        payload.dateOfBirth || '',
        payload.gender || '',
        payload.city.trim(),
        payload.address.trim(),
        (payload.pincode || '').trim(),
        payload.bloodGroup || 'O+',
        (payload.allergies || '').trim(),
        (payload.medications || '').trim(),
        (payload.medicalConditions || '').trim(),
        payload.organDonor ? 1 : 0,
        (payload.emergencyNotes || '').trim(),
        1,
        'system',
        passwordHash,
        now,
        now
      );

    if (payload.emergencyContactName?.trim() && payload.emergencyContactPhone?.trim()) {
      this.sqlite
        .prepare(
          `INSERT INTO trusted_contacts (id, user_id, name, relation, phone, is_primary, notify_on_sos, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          crypto.randomUUID(),
          userId,
          payload.emergencyContactName.trim(),
          (payload.emergencyContactRelation || 'Primary Guardian').trim(),
          payload.emergencyContactPhone.trim(),
          1,
          1,
          now
        );
    }

    const permStmt = this.sqlite.prepare(
      `INSERT INTO device_permissions (id, user_id, permission_key, label, android_manifest_name, granted, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    for (const p of DEFAULT_ANDROID_PERMISSIONS) {
      permStmt.run(
        crypto.randomUUID(),
        userId,
        p.permissionKey,
        p.label,
        p.androidManifestName,
        payload.permissions?.[p.permissionKey] ? 1 : 0,
        now
      );
    }

    const profile = (await this.getProfileById(userId))!;
    const contacts = await this.getUserContacts(userId);
    const permissions = await this.getUserPermissions(userId);
    return { profile, contacts, permissions };
  }

  public async authenticateUser(identifier: string, password: string): Promise<UserProfile | null> {
    const clean = identifier.trim();
    const lower = clean.toLowerCase();

    if (await this.useSupabase()) {
      if (lower.includes('@')) {
        const { data: responderByEmail } = await this.supabase!
          .from('responder_profiles')
          .select('id')
          .ilike('email', lower)
          .limit(1);
        if (responderByEmail && responderByEmail.length > 0) {
          throw new RoleForbiddenError(
            'Responder/Admin accounts cannot sign in to the Citizen Web App. Please use the Responder Console.'
          );
        }
      }

      const { data: byEmail } = await this.supabase!
        .from('profiles')
        .select('*')
        .eq('email', lower)
        .limit(1);
      let row = (byEmail && byEmail[0]) as Record<string, unknown> | undefined;
      if (!row) {
        const { data: byPhone } = await this.supabase!
          .from('profiles')
          .select('*')
          .eq('phone', clean)
          .limit(1);
        row = (byPhone && byPhone[0]) as Record<string, unknown> | undefined;
      }
      if (row) {
        const rowRole = String(row.role || 'citizen').toLowerCase();
        if (rowRole !== 'citizen') {
          throw new RoleForbiddenError(
            'Responder/Admin accounts cannot sign in to the Citizen Web App.'
          );
        }
        if (verifyPassword(password, String(row.password_hash || ''))) {
          return this.mapProfileRow(row);
        }
      }

      // Fallback: authenticate against Supabase Auth (e.g. users registered via Android app)
      if (lower.includes('@') && this.supabaseAuth) {
        const { data: authData, error: authErr } =
          await this.supabaseAuth.auth.signInWithPassword({
            email: lower,
            password,
          });
        if (!authErr && authData.user) {
          const appRole = String(authData.user.app_metadata?.role || '').toLowerCase();
          if (RESPONDER_ROLES.has(appRole)) {
            throw new RoleForbiddenError(
              'Responder/Admin accounts cannot sign in to the Citizen Web App. Please use the Responder Console.'
            );
          }

          const userClient = authData.session?.access_token
            ? createClient(this.supabaseUrl, this.supabaseAnonKey, {
                global: { headers: { Authorization: `Bearer ${authData.session.access_token}` } },
                auth: { persistSession: false, autoRefreshToken: false },
              })
            : this.supabase!;

          if (authData.session?.access_token) {
            this.lastSbTokens.set(authData.user.id, authData.session.access_token);
          }

          const { data: responderRow } = await userClient
            .from('responder_profiles')
            .select('id')
            .eq('id', authData.user.id)
            .maybeSingle();
          if (responderRow) {
            throw new RoleForbiddenError(
              'Responder/Admin accounts cannot sign in to the Citizen Web App. Please use the Responder Console.'
            );
          }

          const { data: existingProfile } = await userClient
            .from('profiles')
            .select('*')
            .eq('id', authData.user.id)
            .maybeSingle();

          if (existingProfile) {
            return this.mapProfileRow(existingProfile as Record<string, unknown>);
          }

          const meta = (authData.user.user_metadata || {}) as Record<string, unknown>;
          const newProfile = {
            id: authData.user.id,
            full_name: String(meta.full_name || meta.name || lower.split('@')[0] || 'RAKSHAK User'),
            phone: String(meta.phone || authData.user.phone || ''),
            email: lower,
            role: 'citizen',
            password_hash: '',
          };
          const { data: insertedProfile, error: insertErr } = await userClient
            .from('profiles')
            .upsert(newProfile, { onConflict: 'id' })
            .select('*')
            .single();

          if (!insertErr && insertedProfile) {
            return this.mapProfileRow(insertedProfile as Record<string, unknown>);
          }
          return this.mapProfileRow(newProfile as Record<string, unknown>);
        }
      }

      return null;
    }

    const row = this.sqlite
      .prepare('SELECT * FROM profiles WHERE lower(email) = ? OR phone = ? LIMIT 1')
      .get(lower, clean) as Record<string, unknown> | undefined;
    if (!row) return null;
    if (!verifyPassword(password, String(row.password_hash || ''))) return null;
    return this.mapProfileRow(row);
  }

  public async getProfileById(userId: string): Promise<UserProfile | null> {
    if (await this.useSupabase()) {
      const { data } = await this.dbClient().from('profiles').select('*').eq('id', userId).single();
      return data ? this.mapProfileRow(data) : null;
    }
    const row = this.sqlite.prepare('SELECT * FROM profiles WHERE id = ?').get(userId) as
      | Record<string, unknown>
      | undefined;
    return row ? this.mapProfileRow(row) : null;
  }

  public async updateProfile(
    userId: string,
    patch: Partial<{
      email: string;
      fullName: string;
      phone: string;
      city: string;
      address: string;
      pincode: string;
      dateOfBirth: string;
      gender: string;
      bloodGroup: string;
      allergies: string;
      medications: string;
      medicalConditions: string;
      organDonor: boolean;
      emergencyNotes: string;
      hapticsEnabled: boolean;
      themePreference: ThemeMode;
    }>
  ): Promise<UserProfile> {
    const now = new Date().toISOString();
    const existing = await this.getProfileById(userId);
    if (!existing) throw new Error('Profile not found.');

    const merged = {
      email: patch.email !== undefined ? patch.email.trim().toLowerCase() : existing.email,
      full_name: patch.fullName !== undefined ? patch.fullName.trim() : existing.fullName,
      phone: patch.phone !== undefined ? patch.phone.trim() : existing.phone,
      city: patch.city !== undefined ? patch.city.trim() : existing.city,
      address: patch.address !== undefined ? patch.address.trim() : existing.address,
      pincode: patch.pincode !== undefined ? patch.pincode.trim() : existing.pincode,
      date_of_birth: patch.dateOfBirth !== undefined ? patch.dateOfBirth : existing.dateOfBirth,
      gender: patch.gender !== undefined ? patch.gender : existing.gender,
      blood_group: patch.bloodGroup !== undefined ? patch.bloodGroup : existing.bloodGroup,
      allergies: patch.allergies !== undefined ? patch.allergies : existing.allergies,
      medications: patch.medications !== undefined ? patch.medications : existing.medications,
      medical_conditions:
        patch.medicalConditions !== undefined ? patch.medicalConditions : existing.medicalConditions,
      organ_donor: patch.organDonor !== undefined ? patch.organDonor : existing.organDonor,
      emergency_notes:
        patch.emergencyNotes !== undefined ? patch.emergencyNotes : existing.emergencyNotes,
      haptics_enabled:
        patch.hapticsEnabled !== undefined ? patch.hapticsEnabled : existing.hapticsEnabled,
      theme_preference:
        patch.themePreference !== undefined ? patch.themePreference : existing.themePreference,
      updated_at: now,
    };

    if (await this.useSupabase()) {
      const { data, error } = await this.dbClient()
        .from('profiles')
        .update(merged)
        .eq('id', userId)
        .select('*')
        .single();
      if (error || !data) throw new Error(error?.message || 'Failed to update profile.');
      return this.mapProfileRow(data);
    }

    this.sqlite
      .prepare(
        `UPDATE profiles SET
          email = ?, full_name = ?, phone = ?, city = ?, address = ?, pincode = ?,
          date_of_birth = ?, gender = ?, blood_group = ?, allergies = ?,
          medications = ?, medical_conditions = ?, organ_donor = ?,
          emergency_notes = ?, haptics_enabled = ?, theme_preference = ?, updated_at = ?
         WHERE id = ?`
      )
      .run(
        merged.email,
        merged.full_name,
        merged.phone,
        merged.city,
        merged.address,
        merged.pincode,
        merged.date_of_birth,
        merged.gender,
        merged.blood_group,
        merged.allergies,
        merged.medications,
        merged.medical_conditions,
        merged.organ_donor ? 1 : 0,
        merged.emergency_notes,
        merged.haptics_enabled ? 1 : 0,
        merged.theme_preference,
        merged.updated_at,
        userId
      );

    return (await this.getProfileById(userId))!;
  }

  public async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string
  ): Promise<void> {
    if (!newPassword || newPassword.length < 6) {
      throw new Error('New password must be at least 6 characters.');
    }

    const existing = await this.getProfileById(userId);
    if (!existing) throw new Error('Account not found.');

    if (await this.useSupabase()) {
      const { data: row } = await this.dbClient()
        .from('profiles')
        .select('password_hash')
        .eq('id', userId)
        .single();

      const storedHash = String((row as Record<string, unknown> | null)?.password_hash || '');
      let verified = storedHash ? verifyPassword(currentPassword, storedHash) : false;

      if (!verified && existing.email && this.supabaseAuth) {
        const { data: authData, error: authErr } = await this.supabaseAuth.auth.signInWithPassword({
          email: existing.email.toLowerCase(),
          password: currentPassword,
        });
        if (!authErr && authData.user) {
          verified = true;
          if (authData.session?.access_token) {
            const userClient = createClient(this.supabaseUrl, this.supabaseAnonKey, {
              global: { headers: { Authorization: `Bearer ${authData.session.access_token}` } },
              auth: { persistSession: false, autoRefreshToken: false },
            });
            const { error: updErr } = await userClient.auth.updateUser({ password: newPassword });
            if (updErr) throw new Error(updErr.message);
          }
        }
      }

      if (!verified) {
        throw new Error('Current password is incorrect.');
      }

      if (storedHash) {
        const { error: hashErr } = await this.dbClient()
          .from('profiles')
          .update({ password_hash: hashPassword(newPassword), updated_at: new Date().toISOString() })
          .eq('id', userId);
        if (hashErr) throw new Error(hashErr.message);
      }
      return;
    }

    const row = this.sqlite
      .prepare('SELECT password_hash FROM profiles WHERE id = ?')
      .get(userId) as { password_hash?: string } | undefined;
    if (!row || !verifyPassword(currentPassword, String(row.password_hash || ''))) {
      throw new Error('Current password is incorrect.');
    }
    this.sqlite
      .prepare('UPDATE profiles SET password_hash = ?, updated_at = ? WHERE id = ?')
      .run(hashPassword(newPassword), new Date().toISOString(), userId);
  }

  public async deleteAccount(userId: string): Promise<void> {
    if (await this.useSupabase()) {
      const { error } = await this.dbClient().from('profiles').delete().eq('id', userId);
      if (error) throw new Error(error.message);
      return;
    }
    this.sqlite.prepare('DELETE FROM profiles WHERE id = ?').run(userId);
  }

  public async getUserContacts(userId: string): Promise<TrustedContact[]> {
    if (await this.useSupabase()) {
      const { data } = await this.dbClient()
        .from('trusted_contacts')
        .select('*')
        .eq('user_id', userId)
        .order('is_primary', { ascending: false })
        .order('created_at', { ascending: true });
      return (data || []).map((r) => this.mapContactRow(r));
    }

    const rows = this.sqlite
      .prepare(
        'SELECT * FROM trusted_contacts WHERE user_id = ? ORDER BY is_primary DESC, created_at ASC'
      )
      .all(userId) as Record<string, unknown>[];
    return rows.map((r) => this.mapContactRow(r));
  }

  public async addContact(
    userId: string,
    input: { name: string; relation: string; phone: string; isPrimary?: boolean }
  ): Promise<TrustedContact> {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();

    if (await this.useSupabase()) {
      const client = this.dbClient();
      if (input.isPrimary) {
        await client
          .from('trusted_contacts')
          .update({ is_primary: false })
          .eq('user_id', userId);
      }
      const { data, error } = await client
        .from('trusted_contacts')
        .insert({
          id,
          user_id: userId,
          name: input.name.trim(),
          relation: input.relation.trim() || 'Trusted Contact',
          phone: input.phone.trim(),
          is_primary: Boolean(input.isPrimary),
          notify_on_sos: true,
        })
        .select('*')
        .single();
      if (error || !data) throw new Error(error?.message || 'Failed to add contact.');
      return this.mapContactRow(data);
    }

    if (input.isPrimary) {
      this.sqlite
        .prepare('UPDATE trusted_contacts SET is_primary = 0 WHERE user_id = ?')
        .run(userId);
    }
    this.sqlite
      .prepare(
        `INSERT INTO trusted_contacts (id, user_id, name, relation, phone, is_primary, notify_on_sos, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        userId,
        input.name.trim(),
        input.relation.trim() || 'Trusted Contact',
        input.phone.trim(),
        input.isPrimary ? 1 : 0,
        1,
        now
      );

    const row = this.sqlite.prepare('SELECT * FROM trusted_contacts WHERE id = ?').get(id) as Record<
      string,
      unknown
    >;
    return this.mapContactRow(row);
  }

  public async deleteContact(userId: string, contactId: string): Promise<boolean> {
    if (await this.useSupabase()) {
      const { error } = await this.dbClient()
        .from('trusted_contacts')
        .delete()
        .eq('id', contactId)
        .eq('user_id', userId);
      return !error;
    }
    const res = this.sqlite
      .prepare('DELETE FROM trusted_contacts WHERE id = ? AND user_id = ?')
      .run(contactId, userId);
    return Number(res.changes) > 0;
  }

  public async getUserPermissions(userId: string): Promise<DevicePermission[]> {
    let savedRows: Array<Record<string, unknown>> = [];
    if (await this.useSupabase()) {
      const { data } = await this.dbClient()
        .from('device_permissions')
        .select('*')
        .eq('user_id', userId);
      savedRows = (data || []) as Array<Record<string, unknown>>;
    } else {
      savedRows = this.sqlite
        .prepare('SELECT * FROM device_permissions WHERE user_id = ?')
        .all(userId) as Array<Record<string, unknown>>;
    }

    const map = new Map<string, Record<string, unknown>>();
    for (const r of savedRows) {
      map.set(String(r.permission_key), r);
    }

    return DEFAULT_ANDROID_PERMISSIONS.map((def) => {
      const saved = map.get(def.permissionKey);
      return {
        ...def,
        id: saved ? String(saved.id) : undefined,
        granted: saved ? Boolean(saved.granted) : false,
        updatedAt: saved ? String(saved.updated_at) : undefined,
      };
    });
  }

  public async setUserPermission(
    userId: string,
    permissionKey: DevicePermission['permissionKey'],
    granted: boolean
  ): Promise<DevicePermission[]> {
    const def = DEFAULT_ANDROID_PERMISSIONS.find((p) => p.permissionKey === permissionKey);
    if (!def) throw new Error('Unknown Android permission key.');
    const now = new Date().toISOString();

    if (await this.useSupabase()) {
      await this.dbClient().from('device_permissions').upsert(
        {
          user_id: userId,
          permission_key: def.permissionKey,
          label: def.label,
          android_manifest_name: def.androidManifestName,
          granted,
          updated_at: now,
        },
        { onConflict: 'user_id,permission_key' }
      );
      return this.getUserPermissions(userId);
    }

    this.sqlite
      .prepare(
        `INSERT INTO device_permissions (id, user_id, permission_key, label, android_manifest_name, granted, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(user_id, permission_key) DO UPDATE SET granted = excluded.granted, updated_at = excluded.updated_at`
      )
      .run(
        crypto.randomUUID(),
        userId,
        def.permissionKey,
        def.label,
        def.androidManifestName,
        granted ? 1 : 0,
        now
      );

    return this.getUserPermissions(userId);
  }

  public async getSafeZones(zoneType?: string): Promise<SafeZone[]> {
    if (await this.useSupabase()) {
      let query = this.supabase!.from('safe_zones').select('*');
      if (zoneType && zoneType !== 'all') {
        query = query.eq('zone_type', zoneType);
      }
      const { data } = await query.order('name', { ascending: true });
      return (data || []).map((r) => this.mapSafeZoneRow(r));
    }

    const rows =
      zoneType && zoneType !== 'all'
        ? (this.sqlite
            .prepare('SELECT * FROM safe_zones WHERE zone_type = ? ORDER BY name ASC')
            .all(zoneType) as Record<string, unknown>[])
        : (this.sqlite.prepare('SELECT * FROM safe_zones ORDER BY name ASC').all() as Record<
            string,
            unknown
          >[]);
    return rows.map((r) => this.mapSafeZoneRow(r));
  }

  private async hydrateCase(row: Record<string, unknown>): Promise<SosCase> {
    const caseId = String(row.id);
    let timeline: TimelineEvent[] = [];
    let media: CaseMediaItem[] = [];

    if (await this.useSupabase()) {
      const client = this.dbClient();
      const [{ data: tl }, { data: md }] = await Promise.all([
        client
          .from('case_timeline_events')
          .select('*')
          .eq('case_id', caseId)
          .order('step_index', { ascending: true }),
        client
          .from('case_media')
          .select('*')
          .eq('case_id', caseId)
          .order('created_at', { ascending: false }),
      ]);
      timeline = (tl || []).map((r) => this.mapTimelineRow(r));
      media = (md || []).map((r) => this.mapMediaRow(r));
    } else {
      const tlRows = this.sqlite
        .prepare('SELECT * FROM case_timeline_events WHERE case_id = ? ORDER BY step_index ASC')
        .all(caseId) as Record<string, unknown>[];
      const mdRows = this.sqlite
        .prepare('SELECT * FROM case_media WHERE case_id = ? ORDER BY created_at DESC')
        .all(caseId) as Record<string, unknown>[];
      timeline = tlRows.map((r) => this.mapTimelineRow(r));
      media = mdRows.map((r) => this.mapMediaRow(r));
    }

    let quickTags: string[] = [];
    if (Array.isArray(row.quick_tags)) {
      quickTags = row.quick_tags.map(String);
    } else if (typeof row.quick_tags_json === 'string') {
      try {
        const parsed = JSON.parse(row.quick_tags_json);
        if (Array.isArray(parsed)) quickTags = parsed.map(String);
      } catch {
        quickTags = [];
      }
    }

    return {
      id: caseId,
      caseCode: String(row.case_code),
      userId: String(row.user_id),
      sosMode: row.sos_mode as EmergencyMode,
      category: row.category as EmergencyCategory,
      status: row.status as CaseStatus,
      locationAddress: String(row.location_address),
      latitude: row.latitude !== null && row.latitude !== undefined ? Number(row.latitude) : null,
      longitude:
        row.longitude !== null && row.longitude !== undefined ? Number(row.longitude) : null,
      accuracyMeters: Number(row.accuracy_meters ?? 3),
      description: String(row.description ?? ''),
      quickTags,
      responderUnit: String(row.responder_unit),
      dispatchCenter: String(row.dispatch_center),
      etaMinutes: Number(row.eta_minutes ?? 4),
      distanceKm: Number(row.distance_km ?? 1.2),
      triageSummary: String(row.triage_summary),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
      timeline,
      media,
    };
  }

  public async createSosCase(
    userId: string,
    input: {
      sosMode: EmergencyMode;
      category: EmergencyCategory;
      locationAddress: string;
      latitude?: number | null;
      longitude?: number | null;
      accuracyMeters?: number;
      description?: string;
      quickTags?: string[];
    }
  ): Promise<SosCase> {
    const id = crypto.randomUUID();
    const caseCode = generateCaseCode();
    const now = new Date().toISOString();
    const meta = CATEGORY_META[input.category];
    const unitNum = Math.floor(10 + Math.random() * 88);
    const responderUnit = `${meta.responderUnitPrefix}-${unitNum}`;
    const dispatchCenter = meta.dispatchCenter;
    const quickTags = (input.quickTags || []).filter((t) => typeof t === 'string' && t.trim());
    const description = (input.description || '').trim();
    const triageSummary = buildTriageSummary({
      sosMode: input.sosMode,
      category: input.category,
      locationAddress: input.locationAddress.trim(),
      quickTags,
      description,
    });
    const timelineDraft = buildInitialTimeline({
      caseId: id,
      category: input.category,
      sosMode: input.sosMode,
      responderUnit,
      dispatchCenter,
      createdAtIso: now,
    });

    if (await this.useSupabase()) {
      const client = this.dbClient();
      const { data: caseRow, error } = await client
        .from('sos_cases')
        .insert({
          id,
          case_code: caseCode,
          user_id: userId,
          sos_mode: input.sosMode,
          category: input.category,
          status: 'dispatched',
          location_address: input.locationAddress.trim(),
          latitude: input.latitude ?? null,
          longitude: input.longitude ?? null,
          accuracy_meters: input.accuracyMeters ?? 3,
          description,
          quick_tags: quickTags,
          responder_unit: responderUnit,
          dispatch_center: dispatchCenter,
          eta_minutes: 4,
          distance_km: 1.2,
          triage_summary: triageSummary,
          created_at: now,
          updated_at: now,
        })
        .select('*')
        .single();
      if (error || !caseRow) {
        throw new Error(error?.message || 'Failed to dispatch SOS case to Supabase.');
      }

      await client.from('case_timeline_events').insert(
        timelineDraft.map((ev) => ({
          id: crypto.randomUUID(),
          case_id: id,
          step_index: ev.stepIndex,
          title: ev.title,
          subtitle: ev.subtitle,
          status: ev.status,
          occurred_at: ev.occurredAt,
          created_at: now,
        }))
      );

      return this.hydrateCase(caseRow);
    }

    this.sqlite
      .prepare(
        `INSERT INTO sos_cases (
          id, case_code, user_id, sos_mode, category, status, location_address,
          latitude, longitude, accuracy_meters, description, quick_tags_json,
          responder_unit, dispatch_center, eta_minutes, distance_km, triage_summary,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        caseCode,
        userId,
        input.sosMode,
        input.category,
        'dispatched',
        input.locationAddress.trim(),
        input.latitude ?? null,
        input.longitude ?? null,
        input.accuracyMeters ?? 3,
        description,
        JSON.stringify(quickTags),
        responderUnit,
        dispatchCenter,
        4,
        1.2,
        triageSummary,
        now,
        now
      );

    const tlStmt = this.sqlite.prepare(
      `INSERT INTO case_timeline_events (id, case_id, step_index, title, subtitle, status, occurred_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const ev of timelineDraft) {
      tlStmt.run(
        crypto.randomUUID(),
        id,
        ev.stepIndex,
        ev.title,
        ev.subtitle,
        ev.status,
        ev.occurredAt,
        now
      );
    }

    const row = this.sqlite.prepare('SELECT * FROM sos_cases WHERE id = ?').get(id) as Record<
      string,
      unknown
    >;
    return this.hydrateCase(row);
  }

  public async getUserCases(userId: string): Promise<SosCase[]> {
    if (await this.useSupabase()) {
      const { data } = await this.dbClient()
        .from('sos_cases')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });
      return Promise.all((data || []).map((r) => this.hydrateCase(r)));
    }

    const rows = this.sqlite
      .prepare('SELECT * FROM sos_cases WHERE user_id = ? ORDER BY created_at DESC')
      .all(userId) as Record<string, unknown>[];
    return Promise.all(rows.map((r) => this.hydrateCase(r)));
  }

  public async getCaseById(userId: string, caseId: string): Promise<SosCase | null> {
    if (await this.useSupabase()) {
      const { data } = await this.dbClient()
        .from('sos_cases')
        .select('*')
        .eq('id', caseId)
        .eq('user_id', userId)
        .single();
      return data ? this.hydrateCase(data) : null;
    }

    const row = this.sqlite
      .prepare('SELECT * FROM sos_cases WHERE id = ? AND user_id = ?')
      .get(caseId, userId) as Record<string, unknown> | undefined;
    return row ? this.hydrateCase(row) : null;
  }

  public async advanceCaseStage(userId: string, caseId: string): Promise<SosCase> {
    const current = await this.getCaseById(userId, caseId);
    if (!current) throw new Error('SOS case not found.');

    const next = computeNextCaseStage(current.status);
    const now = new Date().toISOString();

    if (await this.useSupabase()) {
      const client = this.dbClient();
      await client
        .from('sos_cases')
        .update({
          status: next.nextStatus,
          eta_minutes: next.etaMinutes,
          distance_km: next.distanceKm,
          updated_at: now,
        })
        .eq('id', caseId)
        .eq('user_id', userId);

      for (const step of current.timeline) {
        let newStatus: TimelineEvent['status'] = step.status;
        let occurredAt = step.occurredAt;
        if (next.nextStatus === 'resolved') {
          newStatus = 'completed';
          if (!occurredAt) occurredAt = now;
        } else if (step.stepIndex < next.activeStepIndex) {
          newStatus = 'completed';
          if (!occurredAt) occurredAt = now;
        } else if (step.stepIndex === next.activeStepIndex) {
          newStatus = 'active';
          if (!occurredAt) occurredAt = now;
        }
        await client
          .from('case_timeline_events')
          .update({ status: newStatus, occurred_at: occurredAt })
          .eq('id', step.id);
      }

      return (await this.getCaseById(userId, caseId))!;
    }

    this.sqlite
      .prepare(
        'UPDATE sos_cases SET status = ?, eta_minutes = ?, distance_km = ?, updated_at = ? WHERE id = ? AND user_id = ?'
      )
      .run(next.nextStatus, next.etaMinutes, next.distanceKm, now, caseId, userId);

    const updStep = this.sqlite.prepare(
      'UPDATE case_timeline_events SET status = ?, occurred_at = ? WHERE id = ?'
    );
    for (const step of current.timeline) {
      let newStatus: TimelineEvent['status'] = step.status;
      let occurredAt = step.occurredAt;
      if (next.nextStatus === 'resolved') {
        newStatus = 'completed';
        if (!occurredAt) occurredAt = now;
      } else if (step.stepIndex < next.activeStepIndex) {
        newStatus = 'completed';
        if (!occurredAt) occurredAt = now;
      } else if (step.stepIndex === next.activeStepIndex) {
        newStatus = 'active';
        if (!occurredAt) occurredAt = now;
      }
      updStep.run(newStatus, occurredAt, step.id);
    }

    return (await this.getCaseById(userId, caseId))!;
  }

  public async saveCaseMedia(params: {
    userId: string;
    caseId: string;
    fileBuffer: Buffer;
    originalName: string;
    mimeType: string;
    durationSeconds?: number;
  }): Promise<CaseMediaItem> {
    const owned = await this.getCaseById(params.userId, params.caseId);
    if (!owned) throw new Error('SOS case not found.');

    const mediaId = crypto.randomUUID();
    const safeExt =
      path
        .extname(params.originalName)
        .replace(/[^a-zA-Z0-9.]/g, '')
        .slice(0, 10) ||
      (params.mimeType.startsWith('audio/')
        ? '.webm'
        : params.mimeType.startsWith('video/')
          ? '.mp4'
          : '.jpg');
    const storedFileName = `${params.caseId}-${mediaId}${safeExt}`;
    const mediaType: CaseMediaItem['mediaType'] = params.mimeType.startsWith('audio/')
      ? 'audio'
      : params.mimeType.startsWith('video/')
        ? 'video'
        : 'image';
    const now = new Date().toISOString();

    let storagePath = `${params.userId}/${storedFileName}`;
    let publicUrl = `/api/media/${storedFileName}`;

    // Try uploading directly to Supabase Storage bucket `sos-media` when configured & ready
    const status = await this.probeSupabase(false);
    const storageClient = this.dbClient();
    if (this.supabase && (status.storageReady || !this.hasServiceRoleKey)) {
      const { error: uploadErr } = await storageClient.storage
        .from('sos-media')
        .upload(storagePath, params.fileBuffer, {
          contentType: params.mimeType,
          upsert: false,
        });
      if (!uploadErr) {
        const { data: urlData } = storageClient.storage
          .from('sos-media')
          .getPublicUrl(storagePath);
        if (urlData?.publicUrl) {
          publicUrl = urlData.publicUrl;
        }
      } else {
        // Persist safely into local uploads directory as mirror
        const dest = path.resolve(UPLOADS_DIR, storedFileName);
        if (!dest.startsWith(UPLOADS_DIR + path.sep)) {
          throw new Error('Invalid upload destination.');
        }
        fs.writeFileSync(dest, params.fileBuffer);
        storagePath = `local/${storedFileName}`;
      }
    } else {
      const dest = path.resolve(UPLOADS_DIR, storedFileName);
      if (!dest.startsWith(UPLOADS_DIR + path.sep)) {
        throw new Error('Invalid upload destination.');
      }
      fs.writeFileSync(dest, params.fileBuffer);
      storagePath = `local/${storedFileName}`;
    }

    if (await this.useSupabase()) {
      const { data, error } = await this.dbClient()
        .from('case_media')
        .insert({
          id: mediaId,
          case_id: params.caseId,
          user_id: params.userId,
          media_type: mediaType,
          file_name: params.originalName.slice(0, 120),
          mime_type: params.mimeType,
          storage_path: storagePath,
          public_url: publicUrl,
          duration_seconds: params.durationSeconds ?? 0,
          created_at: now,
        })
        .select('*')
        .single();
      if (error || !data) throw new Error(error?.message || 'Failed to save media record.');
      return this.mapMediaRow(data);
    }

    this.sqlite
      .prepare(
        `INSERT INTO case_media (id, case_id, user_id, media_type, file_name, mime_type, storage_path, public_url, duration_seconds, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        mediaId,
        params.caseId,
        params.userId,
        mediaType,
        params.originalName.slice(0, 120),
        params.mimeType,
        storagePath,
        publicUrl,
        params.durationSeconds ?? 0,
        now
      );

    const row = this.sqlite
      .prepare('SELECT * FROM case_media WHERE id = ?')
      .get(mediaId) as Record<string, unknown>;
    return this.mapMediaRow(row);
  }
}

export const db = new RakshakDatabase();
