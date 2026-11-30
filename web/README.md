# RAKSHAK Citizen Web App

Citizen emergency response web portal built with **Express**, **Vite**, **React 19**, **Tailwind CSS v4**, and **Supabase** (with an automatic local SQLite fallback mirror when offline).

---

## Features

- **Citizen Authentication & RBAC:** Multi-step citizen registration, email/phone login, and strict `RoleForbiddenError` (`HTTP 403`) enforcement preventing Responder/Admin accounts from signing into the Citizen Web App.
- **Cross-Platform Credential Sync:** Citizens registered via Web or Android share the same Supabase Auth & `public.profiles` identity.
- **Self & Witness SOS Flow:** Interactive countdown, category selection (`human`, `animal`, `fire`), quick tags, GPS location, and audio/photo/video evidence upload.
- **Live Telemetry:** Real-time updates combining Server-Sent Events (SSE) and Supabase Realtime (`postgres_changes`).
- **Safe Zones & Medical ID:** Regional emergency facility directory and synchronized Medical ID / Trusted Circle management.

---

## Setup & Run

1. **Configure environment variables:**
   ```bash
   cp .env.example .env
   ```
   Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and optionally `SUPABASE_DB_PASSWORD` / `DATABASE_URL` (for automatic Postgres schema migration).

2. **Install & run:**
   ```bash
   npm install
   npm run dev      # http://localhost:3000
   ```

3. **Verify:**
   ```bash
   npm run lint
   npx tsx --test src/utils/emergencyLogic.test.ts
   npm run build
   ```

---

## Deploying to Vercel & Netlify

Set the project root/base directory to `web/` and configure `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`:

- **Vercel:** Uses [vercel.json](vercel.json) + [api/index.ts](api/index.ts) (serves `dist/` static assets + Express `/api/*` serverless function).
- **Netlify:** Uses [netlify.toml](netlify.toml) + [netlify/functions/api.ts](netlify/functions/api.ts) (serves `dist/` + `/api/*` Netlify Function).
