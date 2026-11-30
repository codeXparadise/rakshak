# RAKSHAK Responder Console & Local AI Triage Sidecar

Operational emergency dispatch console built with **Next.js 16 (App Router)**, **React 19**, **Tailwind CSS v4**, **MapLibre GL**, and **Supabase**, paired with a local **FastAPI** AI sidecar running **Cactus Mirage** (vision/OCR) and **Laya Multilingual** (priority & division routing).

---

## Features

- **Strict Authentication & Route Lockdown:** Every operational page (`/`, `/cases`, `/cases/[caseCode]`, `/human`, `/fire`, `/animal`, `/back-office`, `/profile`, `/safe-zones`) and API route requires verified Responder/Admin HTTP-only session authentication via `src/proxy.ts` and server-side `requireResponderSession()` / `requireResponderApiAuth()`.
- **Role-Based Access Control (RBAC):** Citizen accounts (`public.profiles` / `app_metadata.role = 'citizen'`) are strictly blocked (`HTTP 403`) from signing into or registering on the Responder Console.
- **Live Tactical Dispatch:** Real-time MapLibre GL incident map, division filtering (`human`, `fire`, `animal`), 5-stage protocol transitions, field drill simulator, and Safe Zone dispatch hub management.
- **Cross-Platform Local AI Setup:** Automated installer (`scripts/install.mjs` + `scripts/download_models.py`) downloads `convaiinnovations/laya-multilingual` and `Cactus-Compute/mirage` into `responder/model/` if missing, installs Python dependencies, and starts the sidecar across Windows, macOS, and Linux.

---

## Prerequisites

- **Node.js 22+** and **npm 10+**
- **Python 3.10+**

---

## Setup & Run

1. **Configure environment variables:**
   ```bash
   cp .env.example .env
   ```
   Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`.

2. **One-command cross-platform setup (models + Python AI deps + npm deps):**
   ```bash
   npm run setup
   ```
   Or manage models individually:
   ```bash
   npm run models:check      # Check whether local models exist under model/
   npm run models:download   # Download missing models only
   ```

3. **Start the Local AI Triage Sidecar & Responder Console:**
   ```bash
   # Terminal 1: Local AI Sidecar (http://127.0.0.1:8001)
   npm run ai:start

   # Terminal 2: Responder Console (http://localhost:3001)
   npm run dev
   ```

---

## Verification & Tests

```bash
npm test                                    # Vitest unit & RBAC/installer tests
npm run lint                                # ESLint
npm run build                               # Next.js production build
python -m unittest scripts/test_install.py  # Python model downloader tests
```

---

## Deploying to Vercel & Netlify

Set the project root/base directory to `responder/` and configure `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and optionally `AI_SIDECAR_URL`:

- **Vercel:** Configured via [vercel.json](vercel.json) (`nextjs` framework preset + `no-store` API headers).
- **Netlify:** Configured via [netlify.toml](netlify.toml) (`publish = ".next"`, Node 22).
