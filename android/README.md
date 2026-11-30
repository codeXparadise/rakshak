# RAKSHAK Android Citizen App

Native Android citizen emergency application built with **Kotlin**, **Jetpack Compose (Material 3)**, **Supabase Kotlin SDK 3.0.2** (`Auth`, `PostgREST`, `Realtime`, `Storage`), **Google Play Services Location**, and **CameraX**.

---

## Features

- **Citizen-Only Supabase Auth:** Email/password sign-in, multi-step registration with email OTP verification, password reset, and strict role enforcement (`assertCitizenOnlyAccount` blocks Responder/Admin accounts from signing into the Citizen app).
- **One-Tap & Witness SOS:** Self SOS countdown and third-person witness reporting across `Human`, `Fire`, and `Animal` categories.
- **Hardware Telemetry & Evidence:** High-accuracy GPS triangulation via `FusedLocationProviderClient` and photo capture via `CameraX` uploaded directly to Supabase Storage (`sos-media`).
- **Medical ID & Trusted Circle:** Syncs emergency medical info (blood group, allergies, medications, conditions, organ donor status) and trusted contacts in real time.
- **Live Case Tracking:** Real-time status updates (`dispatched` → `on_scene` → `resolved`) shared with the Citizen Web App and Responder Console.

---

## Prerequisites

- **JDK 17**
- **Android SDK** (`compileSdk 35`, `minSdk 26`, `targetSdk 35`)
- **Gradle Wrapper** (`./gradlew` / `gradlew.bat`)

---

## Configuration

Set your shared Supabase project URL and publishable/anon key in `android/gradle.properties` (never embed `SUPABASE_SERVICE_ROLE_KEY` in the APK):

```properties
SUPABASE_URL=https://vtemsbjfsudijfrglvnn.supabase.co
SUPABASE_ANON_KEY=sb_publishable_...
```

Create `android/local.properties` (gitignored) pointing to your local Android SDK:

```properties
sdk.dir=C:\\Users\\<user>\\AppData\\Local\\Android\\Sdk
```

---

## Build & Run

```bash
# Compile Kotlin sources
./gradlew compileDebugKotlin

# Build installable APK
./gradlew assembleDebug
# Output: android/app/build/outputs/apk/debug/app-debug.apk
```

Prebuilt release APKs are published as **`rakshak.apk`** under GitHub Releases.
