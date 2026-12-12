# FamilyGuard Companion — Android Child Companion App

Pre-configured for:
- **Package ID**: `com.familyguard.companion`
- **Default Pairing Code**: `Generate 6-digit code in dashboard`
- **Dashboard URL**: `https://familyguard.example.com`
- **Target SDK**: Android API 34 (Min API 26)

## Included Capabilities
- **5-Step Guided Onboarding**: Guardian Consent, 6-Digit Binding Code + 3s Guardian Confirmation, Edit Child Profile (Avatar + Age), Categorized Permissions, and Background Reliability (Device Admin, Ignore Battery Optimization, Auto-Start & Power-Saving Settings).
- **Invite & QR Deep-Linking**: Opens `familyguard://connect?code=...&guardian=...` and dashboard HTTPS invite links with pre-filled pairing info.
- **Transparent Safety Controls**: Live GPS, battery, UsageStats screen time, Device Admin + overlay lock (`DeviceLockedActivity`), alarm ring, parent notices, camera/mic runtime prompts, per-session screen sharing, and local `WebFilterVpnService`.

## Cloud Build APK with GitHub Actions (Recommended)
1. Unzip this archive and push the files to a new GitHub repository (branch `main`).
2. Open the repository's **Actions** tab — **Build FamilyGuard Companion APK** runs automatically (~3 minutes).
3. Download `familyguard-companion-debug.apk` from **Releases > Latest** (direct URL: `https://github.com/<your-user>/<your-repo>/releases/latest/download/familyguard-companion-debug.apk`) or from the workflow run's **Artifacts**.
4. Paste that direct Release URL into your FamilyGuard dashboard's **Android APK Builder** so Step 1 of **Bind Device** displays a scannable APK download QR code.

## Local Build in Android Studio
1. Unzip and open this folder in **Android Studio**.
2. Click **Build > Build Bundle(s) / APK(s) > Build APK(s)** (or run `gradle assembleDebug`).
3. Install `app/build/outputs/apk/debug/app-debug.apk` on the child's Android phone.
