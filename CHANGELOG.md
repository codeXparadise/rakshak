# Changelog

All notable changes to the **RAKSHAK** platform (`ravi-chavancodes/RAKSHAKS`) are documented in this file.

## [0.3.0] - Stable Prototype (`stable-prototype`) - 2026-12-01

### Added
- **Multi-Project Monorepo Consolidation (`rakshak-app`):** Unified the **Android Citizen App** (`android/`), **Citizen Web App** (`web/`), and **Responder & Local AI Dispatch Console** (`responder/`) into a single repository sharing one Supabase backend.
- **Native Android App (`android/`):** Kotlin + Jetpack Compose application with Supabase Auth (email/OTP/password reset), FusedLocationProvider GPS triangulation, CameraX evidence capture, SOS countdown & witness reporting, Medical ID, and live case tracking.
- **Citizen Web App (`web/`):** Express + Vite + React 19 application with citizen registration/login, live SSE + Supabase Realtime telemetry, audio/photo/video evidence upload, safe zones locator, and optional local SQLite mirror.
- **Responder Console + Local AI Triage (`responder/`):** Next.js 16 operational console with MapLibre GL tactical map, division boards (`human`, `fire`, `animal`), back-office hub management, field drill simulation, and FastAPI local AI sidecar powered by **Cactus Mirage** (vision/OCR) and **Laya Multilingual** (priority/category routing).
- **Cross-Platform Model & Dependency Installer (`responder/scripts/`):** Added `download_models.py`, `install.mjs`, `run_ai_service.mjs`, and `test_install.py` to automatically detect and download missing local AI models (`convaiinnovations/laya-multilingual` and `Cactus-Compute/mirage`) into `responder/model/` across Windows, macOS, and Linux, plus `server.py` auto-bootstrap.
- **Strict Role-Based Access Control (RBAC) & Route Lockdown:**
  - Database-level mutual exclusion triggers (`enforce_citizen_role_exclusivity`, `enforce_responder_role_exclusivity`), `profiles.role = 'citizen'` constraint, and hardened RLS policies preventing privilege escalation on `responder_profiles`.
  - Next.js 16 `proxy.ts`, server-side session verification (`requireResponderSession`, `requireResponderApiAuth`), HTTP-only cookies, and `/api/auth/*` endpoints locking down every Responder page and API route.
  - Citizen-only login/registration enforcement across both `web/` (`RoleForbiddenError` HTTP `403`) and `android/` (`assertCitizenOnlyAccount`).
  - Removed the unauthenticated `"Quick Desk"` bypass from the Responder login screen.
- **CI/CD & Android Release Pipeline:** Updated `.github/workflows/ci.yml` for the monorepo and added `.github/workflows/release.yml` to build and publish `rakshak.apk`.
- **Web APK Download & Serverless Deployment Configs:** Added direct `rakshak.apk` beta testing download buttons to the Citizen Web App navigation bar and landing page (`LandingPage.tsx`, `HomeHubScreen.tsx`), added Vercel (`vercel.json`, `web/api/index.ts`) and Netlify (`netlify.toml`, `web/netlify/functions/api.ts`) deployment configs for both `web/` and `responder/`, and made `web/server.ts` / `web/server/db.ts` serverless-safe (`/tmp/rakshak-data` fallback).

### Fixed
- Resolved unauthenticated access to Responder Console pages and operational APIs.
- Fixed cross-role credential leakage where citizen accounts could sign into the Responder portal or responder/admin accounts could auto-provision citizen profiles on Web/Android.
- Made `web/supabase/schema.sql` fully idempotent (`DROP POLICY IF EXISTS`) for safe repeated migrations.

## [0.2.0] - 2026-11-27

### Added
- Interactive full-viewport scroll storytelling canvas (`RakshakStoryCanvas` and `story-vector-art`) illustrating highway approach, crosswalk collision (`HIT!` impact feedback), bystander smartphone photo & GPS capture, rear-view ambulance stretcher rescue, and full departure before final SOS call-to-action fade-in.
- True `9:16` smartphone hardware mockup (`StoryPhoneHud`) synchronized with scene progress on desktop, paired with a compact bottom status bar for mobile screens.
- Three dynamically placed story captions with character-by-character typing reveals and `prefers-reduced-motion` support.
- Responsive mobile hamburger navigation drawer (`#mobile-nav-drawer`) in the global sticky header alongside a quick-access SOS button and direct `112` / `108` / `101` dial links.
- Official RAKSHAK shield emblem and wordmark integrated across the navbar, footer, favicon metadata, and `/about` route.

### Fixed
- Resolved a visibility bug where below-the-fold dispatch guarantee cards in `#overview-content` could stay hidden (`opacity: 0`) behind `whileInView` intersection delays after scrolling or jumping via anchor links.
- Prevented horizontal document overflow and multi-line link wrapping on mobile viewports.

### Changed
- Rewrote landing page and story copy for plain, direct civic clarity and replaced redundant card styling with hairline architectural grids and typographic ledgers.
- Removed temporary verification screenshots and internal testing report artifacts from the repository for a clean production structure.

## [0.1.0] - 2026-11-25

### Added
- Initial Next.js 16 + Supabase (Postgres/PostGIS, Auth, Storage, Realtime) foundation for location-based emergency reporting and coordination.
- 6-step citizen SOS flow (`/report`) with GPS pin selection, manual address fallback, optional 10-second private audio recording, idempotent submission (`client_request_id`), and rate-limited `POST /api/incidents`.
- Live case tracker (`/track/[ref]`), password-authenticated citizen and responder portals (`/login`, `/dashboard`, `/responder`), and isolated administrator portal (`/admin/login`, `/admin`).
- Server-enforced status state machine (`transition_case_status()`) separating `Submitted`, `Assigned`, and `Accepted`, backed by RLS policies, Vitest unit tests, and Playwright E2E coverage.
