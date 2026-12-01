# Veloce Android port: inventory and implementation plan

Status: Android port is maintained on `feature/android-port`. Public test asset `android-test-latest` currently points to beta `0.1.7-beta.3`; this change prepares beta `0.1.7-beta.4`, versionCode `1008`. Frontend and host Rust checks pass locally. Android compilation/device verification for beta4 is pending a GitHub Actions run; this machine has no Android SDK configured and ADB could not start its daemon. Do not treat the new Android behavior as device-verified until that run and a device check complete.

## Existing implementation

- The app is a Tauri 2.12.5 application with a React 19 / TypeScript UI and a Rust coordinator (`src-tauri/src/lib.rs`). Shared logic includes URL/search normalization, tab metadata, settings, bookmarks, download metadata, and JSON session persistence.
- The browser chrome is the Tauri `main` webview. Website tabs are separate Tauri child webviews (`Window::add_child`) positioned below it. The Windows implementation additionally injects WebView2 COM behavior, shares a WebView2 environment, handles extensions, downloads, video fullscreen, and process memory reporting.
- Several injected page scripts depend on `window.chrome.webview`; extension management and most detailed memory controls use WebView2-only APIs. The current cross-platform non-Windows branch is not a mobile browser implementation.
- The existing tracker check is for top-level navigation. It does not currently filter normal page subresources. Chrome Web Store extensions are not supported by the Linux/macOS system-webview design either.

## Engine decision

Use **Android System WebView** for the first Android port. Tauri already targets this engine on Android. It is Chromium-based, is normally updated as an Android system component, and is not bundled into every Veloce APK. That best fits the small package and low-idle-resource goals.

GeckoView is the alternative if browser-managed WebExtensions become the priority. It is designed for embedding browser content and exposes a WebExtension API, but it bundles a separate Gecko engine and makes Veloce responsible for its package size, lifecycle, and release updates. It does not make Chrome Web Store extensions compatible. On Android System WebView, Chrome extensions including uBlock Origin Lite cannot be installed as extensions; the mobile product must either expose an honest unsupported state or implement separately audited native filtering and SponsorBlock integration.

Tauri's Android WebView is the application shell. The current design's additional child WebViews are not a supported nested-WebView composition on Android. The Android port therefore needs an Android-native page-view adapter (Kotlin) hosted in the Tauri Activity, with explicit touch routing and layout bounds so the React browser chrome and overlays remain interactive. CSS alone cannot solve native view stacking or hit testing.

References: [Tauri webview versions](https://v2.tauri.app/reference/webview-versions/), [Tauri Android prerequisites](https://v2.tauri.app/start/prerequisites/), [Tauri mobile plugin development](https://v2.tauri.app/develop/plugins/develop-mobile/), [Android WebView embedding](https://developer.android.com/develop/ui/views/layout/webapps/embed-web-content-in-app), [GeckoView overview](https://mozilla.github.io/geckoview/), [GeckoView WebExtensions](https://mozilla.github.io/geckoview/consumer/docs/web-extensions).

## Implementation stages

1. **Mobile build foundation:** initialize and commit the Tauri Android project, set Android package metadata and ARM64 target, and add a GitHub Actions Android build. Keep the existing Windows/Linux build and release jobs unchanged.
2. **Native page adapter:** add a Kotlin Tauri mobile plugin that owns Android `WebView` instances and lifecycle. Keep Rust as the source of truth for tab IDs, URLs, settings, and session metadata; route create/activate/navigate/back/forward/reload/close/layout through a typed adapter. Use the Android system WebView for page tabs and avoid a second bundled engine.
3. **Mobile composition and controls:** lay out the native page view under the touch browser chrome; route page touches to page content and toolbar/overlay touches to React. Add phone/tablet breakpoints, bottom address-bar preference, keyboard/window-inset handling, orientation, fullscreen video, Android back, share, uploads, permissions, downloads, external links, and default-browser declarations.
4. **Platform parity and honest capability reporting:** reuse shared Rust navigation/session/settings code. Adapt playback checkpoints and native download events to a documented bridge instead of assuming `window.chrome.webview`. Keep unsupported Chromium extensions unavailable on Android; implement only independently auditable native filters/features and label their real status.
5. **Security and data:** validate HTTP(S) navigation, keep TLS verification and Safe Browsing, restrict privileged IPC to the shell, request permissions only when used, and use Android Keystore-backed encryption for any saved secrets. Do not expose an unrestricted JavaScript interface to website origins.
6. **Validation and release:** run Rust/frontend tests, Android ARM64 build, and emulator smoke tests for browsing, navigation, tab switching, full-screen media, uploads/downloads, pause/resume, memory pressure, and session recovery. Measure package size and idle/one-page/video memory on a named emulator/device. Publish a beta only after those checks; require a private, stable Android signing key through GitHub Actions secrets before a release intended to upgrade in place. Never commit the key.

## Implemented in this branch

- A Tauri Android project and Kotlin Android System WebView tab plugin keep the web page layer native and the React controls in the Tauri shell. Only the active page WebView is shown; the shell and page view use explicit bounds so browser controls remain outside the page hit area.
- Tab creation, activation, close, navigation, history, reload, per-tab zoom, layout updates, Android Back, system share, file selection, DownloadManager downloads, external links, browser-role prompt, and video custom fullscreen have Android adapters.
- The address bar can be placed at the top or bottom under **Einstellungen → Aussehen**. The preference is stored with the shared Rust settings and applied to the native page WebView bounds.
- Android website pages default to the system WebView's mobile User-Agent and responsive viewport. **Einstellungen → Allgemein → Website-Ansicht als Standard** chooses mobile or desktop globally; the toolbar monitor/phone toggle saves an exception for the current host, including its subdomains. The “Globale Ansicht für diese Website verwenden” action removes that host override. Changing mode reloads affected pages so the next request uses the matching User-Agent. This does not resize or CSS-scale Veloce's browser controls.
- Android shows an explicit unsupported state for Chrome extensions; desktop extension assets are excluded from generated Android assets. The Android page-view currently performs top-level tracker-domain checks only, not full subresource filtering.
- The Android workflow audits APK package ID, versionCode, minSdk, ABI, and certificate fingerprint. With the protected signing secrets below it builds the release package `com.veloce.browser`; without them it builds a debug package `com.veloce.browser.debug`, allowing side-by-side installation without replacing or deleting the existing app or its data. The stable direct URL is `https://github.com/wannabe494639-beep/veloce-browser/releases/download/android-test-latest/Veloce-Android-arm64.apk`; a compatibility alias `Veloce-Android-arm64-Testbuild.apk` is also refreshed.

## Release signing and install conflicts

- Android updates preserve the existing profile only when both the application ID and signing certificate match. A build with a different signature cannot update the installed package. The workflow never uninstalls an app or clears its data.
- For an in-place release update, configure these repository Actions secrets: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`, and `ANDROID_SIGNING_CERT_SHA256`. The fingerprint secret pins the intended release certificate; if the APK fingerprint differs, CI stops before publication. Keep the keystore private and out of Git.
- If those secrets are absent, CI deliberately publishes an isolated `.debug` test package. It does not update the existing `com.veloce.browser` installation. This is the safe fallback until the original release keystore and certificate are available.
- Version beta4 uses `versionCode=1008`, up from the existing public beta's `1007` line. The CI audit makes the actual APK metadata visible instead of assuming Gradle generated it correctly.

## Current environment and release gates

In this environment, `ANDROID_HOME` and `ANDROID_SDK_ROOT` are unset and the expected SDK directories are absent. An ADB executable exists in another app's tools folder, but starting its daemon failed, so no connected device or emulator was available for installation tests. Android ARM64 compilation and Kotlin compilation must be verified by the GitHub Actions run after this change.

The public beta3 asset is a 129,674,112-byte ARM64 APK with SHA-256 `834740f71e78e92e8b70c6ec5410c3cc6d8cbec425af51ee960ab823502fa281`. Its release metadata does not include a signing-certificate fingerprint, so the existing Android installer signature has not been compared with beta4. The next CI run logs the new package/version/certificate data; only a release build using the original pinned keystore can update that installed package in place.

No device or emulator tests have been performed here. YouTube/mobile viewport, desktop switch persistence, tab operation, touch, downloads/uploads, share sheet, fullscreen, role picker, session restore, and data-preserving update all remain to be verified on a device. CI can build and publish a new Android APK, but without the original signing key it can only publish the `.debug` package alongside the current app. The stable website button must not be described as providing an in-place update unless the pinned signing key is configured and the release APK verifies against it.

No APK, Android feature, or performance result is marked complete until it has been built and tested. The Windows/Linux code is not to be rewritten as part of this Android adapter work.
