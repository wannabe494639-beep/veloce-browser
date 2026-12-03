## 0.1.7-beta.9 — 2026-12-03

- Build the Android launcher icon from the same Veloce SVG as desktop releases and add adaptive and round launcher icons for Android 8 and newer.
- Verify that the generated launcher images and adaptive icon resources are present before packaging.
- The Android System WebView does not support desktop Chrome extensions; this release does not change YouTube filtering or claim a playback speed improvement.

# Changelog

## 0.1.7-beta.4 — Android mobile layout and update safety

- Android WebView now defaults to the mobile viewport and mobile User-Agent; desktop-site mode can be selected globally or per website.
- Added a browser-toolbar toggle for the current website and a setting to reset it to the global preference.
- Android CI assigns versionCode 1008, audits package ID/API/ABI/signature, and isolates unsigned test APKs under `com.veloce.browser.debug`.
- A production update is published only when a protected signing keystore and its expected certificate fingerprint are configured in GitHub Actions secrets.

## 0.1.7-beta.3 — 2026-11-30

- Keep the native Android browser container at the full activity size, independent of the compact toolbar WebView.
- Synchronize the native start-page/content mode with the selected React tab during layout updates to avoid a clipped start page and black content area after restore or navigation.
- Add a stable latest Android test APK release URL for the website download button while preserving versioned public test releases.

## 0.1.7-beta.1 — 2026-11-26

- Harden Android startup so a temporarily unavailable native WebView parent or optional Android integration cannot immediately abort plugin initialization.
- Log startup integration failures to Android logcat and report a clear error if a tab is requested before the native page container is ready.

## 0.1.6-beta.1 — 2026-11-26

- Retry the Android ARM64 beta workflow with the current Android SDK setup action and only supported SDK package names.
- Mark the shared Rust application entry point with Tauri's required mobile entry-point macro so Android's JNI runtime symbols are exported.
- Verify the ARM64 ABI in Tauri's generated APK and collect its actual output path before uploading the test artifact.
- Advance the Android beta package version so future test builds can install as a newer application version.

## 0.1.5-beta.1 — 2026-11-26

- Add the first ARM64 Android port using Android System WebView in a Kotlin tab adapter with the shared Tauri/Rust and React/TypeScript application.
- Add touch-oriented mobile layout, a saved top/bottom browser-bar preference, Android Back handling, system share, file selection, DownloadManager downloads, external HTTP(S) links, browser-role settings, and video custom fullscreen.
- Keep desktop Chrome extensions out of the Android package and clearly mark Android extension installation as unsupported by System WebView.
- Add an Android ARM64 debug-APK workflow artifact. This is a development beta; no stable signing key, Play Store package, website download, emulator/device verification, or performance claim is included yet.

## 0.1.4 — 2026-11-25

- Break down YouTube click-to-first-frame timing by player request, metadata, start readiness, and first rendered frame.
- Avoid synchronous session-file writes during YouTube's single-page navigation to a video.
- Keep the shared WebView2 cache, video requests, uBlock Origin Lite, and SponsorBlock behavior unchanged.
- This release does not guarantee a fixed YouTube start time; live playback timing depends on the player, connection, cache, and media server.
