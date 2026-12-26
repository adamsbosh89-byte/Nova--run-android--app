# NOVA RUN — Android Native Project (Release 1.0.0)

Real **Kotlin + Jetpack Compose** Android Studio project for **NOVA RUN** (`com.novarun.app`, `versionName = "1.0.0"`, `versionCode = 1`).  
Preserved alongside the separate web PWA version without replacing or deleting it.

## Key Technical Stack
- **AGP**: `8.7.3` | **Kotlin**: `2.1.0` | **KSP**: `2.1.0-1.0.29` | **Gradle**: `8.11.1` | **JDK**: `17`
- **SDK**: `compileSdk = 35`, `targetSdk = 35`, `minSdk = 26`
- **UI**: Jetpack Compose BOM `2024.12.01`, Material 3 (Dark `#09090B`, Neon `#B8FF00`, White), Arabic RTL & English LTR
- **Database**: Room `2.6.1` (`nova_run.db`) + DataStore Preferences
- **Music**: Media3 `1.5.1` (`ExoPlayer` + `MediaSessionService`) with Android **Storage Access Framework (SAF)** local files — no autoplay, no broad `READ_MEDIA_AUDIO` / `READ_EXTERNAL_STORAGE` permissions needed
- **Location & Maps**: `play-services-location:21.3.0` + `osmdroid:6.1.20` (OpenStreetMap, zero hardcoded coordinates)

## Release 1.0.0 QA Fixes
1. `finishWorkout` awaits Room save and draft cleanup inside `NonCancellable + Dispatchers.IO` before stopping `TrackingService`.
2. `TrackingService.onStartCommand` recovers saved draft on `START_STICKY` null-intent restarts and restores `accuracySum`, `accuracyCount`, and `isApproximateLocation`.
3. Concurrent draft saves are serialized with a `Mutex` and monotonic sequence counter so stale writes never overwrite newer state.
4. `MetricsUtils.computeCrossedSplits` emits every whole KM split when a single GPS update crosses multiple kilometers.
5. Rejected GPS points are excluded from average accuracy calculations.
6. `WALK` and `RUN` work even if `ACTIVITY_RECOGNITION` is denied (steps show as unavailable).
7. Approximate-only (`ACCESS_COARSE_LOCATION`) fallback uses balanced accuracy and shows an explicit accuracy notice.
8. `ACCESS_BACKGROUND_LOCATION` is requested only via an explicit two-step bilingual rationale dialog in **More -> Settings**.
9. Denied `POST_NOTIFICATIONS` is handled safely without crashing.
10. Hardcoded Riyadh coordinates removed from `OsmRouteMap`; displays an honest waiting state until real GPS arrives.
11. `OsmRouteMap` attaches a `LifecycleEventObserver` (`onResume` / `onPause` / `onDetach`) and only redraws overlays on meaningful changes.
12. `estimateCalories` guards against `NaN`, negative, and outlier inputs and labels results as estimated.
13. Unnecessary `READ_MEDIA_AUDIO` and `READ_EXTERNAL_STORAGE` removed while keeping working SAF local playback.
14. Music never autoplays without explicit user action.
15. Default 5 / 10 / 21 / 42 KM challenge seeding uses a `Mutex` + `OnConflictStrategy.IGNORE`; custom challenges count from their creation date.

## Unit Tests
JUnit 4 tests are included at `app/src/test/java/com/novarun/app/MetricsUtilsTest.kt`.  
Run them locally or in CI with:
```bash
gradle testDebugUnitTest
```

## Release Signing (Secure — No Hardcoded Passwords)
Release builds enable **R8 shrinking & minification** (`proguard-rules.pro` preserves Room, Gson `TypeToken`/`Signature`, Media3, `osmdroid`, and Location classes).

To generate a **signed** Release APK, choose one option (never commit real keystores or passwords):

1. **Local file (`keystore.properties`)** — ignored by `.gitignore`:
   ```bash
   cp keystore.properties.example keystore.properties
   ```
   Fill in `storeFile`, `storePassword`, `keyAlias`, and `keyPassword`.
2. **Environment variables** (CI / GitHub Actions):
   - `NOVA_KEYSTORE_PATH` (in GitHub Actions, set secret `NOVA_KEYSTORE_BASE64`)
   - `NOVA_KEYSTORE_PASSWORD`
   - `NOVA_KEY_ALIAS`
   - `NOVA_KEY_PASSWORD`

If signing credentials are absent, `assembleRelease` produces an **unsigned** release APK (`app-release-unsigned.apk`).

## Building the APK
### Option A: Android Studio (Recommended)
1. Open the `android/` directory in **Android Studio Ladybug (2024.2+)** or newer with **JDK 17** and **Android SDK 35**.
2. Android Studio will generate/sync the Gradle Wrapper automatically from `gradle/wrapper/gradle-wrapper.properties`.
3. Run unit tests (`MetricsUtilsTest`).
4. Click **Build -> Build Bundle(s) / APK(s) -> Build APK(s)** or **Build -> Generate Signed Bundle / APK** for Release 1.0.0.
   - Debug output: `app/build/outputs/apk/debug/app-debug.apk`
   - Release output: `app/build/outputs/apk/release/app-release.apk` (or `app-release-unsigned.apk`)

### Option B: GitHub Actions
Push this folder to a GitHub repository and run **Build NOVA RUN Android Release 1.0.0** in the **Actions** tab.
The workflow runs `testDebugUnitTest`, `assembleDebug`, and `assembleRelease` using Gradle `8.11.1`.

> **Important Schema Note**: `ActiveSessionDraftEntity` added 3 columns (`accuracySum`, `accuracyCount`, `isApproximateLocation`). Clean Release 1.0.0 installs are unaffected; upgrading over an earlier pre-1.0.0 dev build clears local tables via `fallbackToDestructiveMigration()`.
