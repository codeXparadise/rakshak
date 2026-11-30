# RAKSHAK — Multi-Platform Emergency Response Ecosystem

**RAKSHAK** is a unified, real-time emergency SOS reporting, citizen safety, and AI-assisted responder dispatch platform backed by a **shared Supabase backend** (PostgreSQL, Auth, Realtime, Storage, and strict database-enforced Role-Based Access Control).

> **Important:** RAKSHAK is an emergency coordination prototype and is **not** a replacement for official emergency services (**112**, **108**, **101** in India).

---

## Repository Structure

```text
rakshak-app/
├── .github/workflows/       # CI verification & Android APK release workflows
├── android/                 # Native Kotlin + Jetpack Compose Citizen Android App
├── web/                     # Express + Vite + React 19 Citizen Web App
├── responder/               # Next.js 16 Responder Console + Python Local AI Triage Sidecar
├── capacitor.config.ts      # Capacitor configuration for web/mobile shell
├── CHANGELOG.md             # Platform-wide changelog (continuing RAKSHAKS history)
└── README.md                # This file
```

---

## Core Architecture & Shared Backend

All three applications connect to the same Supabase project and enforce **strict role separation** at the database, API, and UI levels:

- **Citizen Role (`citizen`)** — Used by [android/](android/README.md) and [web/](web/README.md):
  - Stored in `public.profiles` (`role = 'citizen'`) and `auth.users.app_metadata.role = 'citizen'`.
  - Citizens can register, manage their Medical ID & Trusted Contacts, trigger Self or Third-Person SOS dispatches, upload audio/photo/video evidence to the `sos-media` bucket, and track live responder progress.
  - **Strictly blocked** from signing in or registering on the Responder Console (`HTTP 403`).
- **Responder / Admin Role (`operator` | `supervisor` | `admin`)** — Used by [responder/](responder/README.md):
  - Stored in `public.responder_profiles` and `auth.users.app_metadata.role`.
  - All responder routes (`/`, `/cases`, `/human`, `/fire`, `/animal`, `/back-office`, `/profile`, `/safe-zones`) and operational APIs require verified HTTP-only session authentication.
  - Includes a local Python AI sidecar (`Cactus Mirage` vision/OCR + `Laya Multilingual` priority & division classifier) with cross-platform automated model installation.
  - **Strictly blocked** from signing into the Citizen Web or Android apps (`HTTP 403`).
- **Database-Level Mutual Exclusion:**
  - PostgreSQL triggers (`private.enforce_citizen_role_exclusivity` and `private.enforce_responder_role_exclusivity`) and hardened RLS policies prevent cross-role profile creation or privilege escalation directly at the database layer.

---

## Quick Start

### 1. Database Setup (Shared Supabase)
Apply [web/supabase/schema.sql](web/supabase/schema.sql) to your Supabase PostgreSQL instance. It is fully idempotent and configures all 8 tables, RBAC triggers, RLS policies, Realtime publications, `sos-media` storage policies, and default regional `safe_zones`.

### 2. Citizen Web App (`web/`)
```bash
cd web
cp .env.example .env   # Fill in Supabase credentials
npm install
npm run dev            # http://localhost:3000
```
See [web/README.md](web/README.md) for full details.

### 3. Responder Console & Local AI Sidecar (`responder/`)
```bash
cd responder
cp .env.example .env   # Fill in Supabase credentials (including SUPABASE_SERVICE_ROLE_KEY)
npm run setup          # Cross-platform: downloads missing AI models, Python deps, & npm deps
npm run ai:start       # Starts FastAPI AI sidecar on http://127.0.0.1:8001
npm run dev            # Starts Responder Console on http://localhost:3001
```
See [responder/README.md](responder/README.md) for full details.

### 4. Citizen Android App (`android/`)
Open `android/` in Android Studio or build from CLI:
```bash
cd android
./gradlew assembleDebug
```
See [android/README.md](android/README.md) for full details, or download the prebuilt **`rakshak.apk`** from the **GitHub Releases** page (`stable-prototype`).

---

## Verification & CI

- **Web:** `cd web && npm run lint && npx tsx --test src/utils/emergencyLogic.test.ts && npm run build`
- **Responder:** `cd responder && npm run models:check && npm test && npm run lint && npm run build`
- **Responder Python Installer:** `cd responder && python -m unittest scripts/test_install.py`
- **Android:** `cd android && ./gradlew assembleDebug`
