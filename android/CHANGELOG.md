# Changelog — RAKSHAK Android App

All notable changes to the `android/` native Kotlin citizen app are documented here.

## [0.3.0] - Stable Prototype (`stable-prototype`) - 2026-12-01

### Added
- Native Kotlin + Jetpack Compose citizen app (`com.rakshak.emergency`) integrated into the `rakshak-app` monorepo.
- Supabase Auth (Sign In, Sign Up with OTP verification, Resend OTP, Password Reset, and Session Restore) connected to the shared Supabase backend.
- Strict citizen-only RBAC guard (`assertCitizenOnlyAccount`) blocking Responder/Admin accounts from signing in or auto-provisioning `public.profiles` rows.
- Hardware integrations: `FusedLocationProviderClient` GPS location capture and `CameraX` photo evidence upload to Supabase Storage (`sos-media`).
- Live SOS dispatch, Medical ID management, Trusted Circle contacts, and 5-step timeline tracking.
