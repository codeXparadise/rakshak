# Changelog — RAKSHAK Citizen Web App

All notable changes to the `web/` Express + Vite + React citizen web application are documented here.

## [0.3.0] - Stable Prototype (`stable-prototype`) - 2026-12-01

### Added
- Express + Vite + React 19 Citizen Web App integrated into `rakshak-app/web/` with shared Supabase backend support and SQLite local mirror.
- Strict citizen-only RBAC enforcement (`RoleForbiddenError` HTTP `403`) in `/api/auth/login` and `/api/auth/register` blocking Responder/Admin credentials.
- Automatic Supabase Auth user provisioning (`app_metadata.role = 'citizen'`) on Web registration so citizens can sign in seamlessly across both Web and Android.
- Updated `web/supabase/schema.sql` to be 100% idempotent with `profiles.role = 'citizen'`, `responder_profiles`, mutual-exclusion DB triggers, and hardened RLS policies.
