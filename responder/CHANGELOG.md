# Changelog — RAKSHAK Responder Console

All notable changes to the `responder/` Next.js 16 console and local AI triage sidecar are documented here.

## [0.3.0] - Stable Prototype (`stable-prototype`) - 2026-12-01

### Added
- Integrated `responder/` into the `rakshak-app` monorepo sharing the unified Supabase backend.
- Added cross-platform installation & model bootstrap system (`scripts/download_models.py`, `scripts/install.mjs`, `scripts/run_ai_service.mjs`, `scripts/python_env.mjs`, `scripts/test_install.py`) to auto-download `laya-multilingual` and `cactus-mirage` into `model/` if missing.
- Added `server.py` auto-check to download missing models before initializing Laya/Mirage.
- Added full authentication & RBAC lockdown: `src/proxy.ts`, `src/lib/auth.ts`, `/api/auth/login`, `/api/auth/register`, `/api/auth/logout`, `/api/auth/me`, server-page guards, and API route auth checks.

### Fixed
- Locked down all Responder pages and API endpoints against unauthenticated access.
- Removed unauthenticated `"Quick Desk"` login bypass from `OperatorLoginForm`.
- Blocked Citizen accounts from logging into or registering on the Responder Console (`HTTP 403`).
