# 0.1.30

- Discover Veloce's actual installed desktop entry for Linux default-browser registration and package verification, rather than assuming a filename. This corrects the Ubuntu validation failure in 0.1.29 and improves diagnostics.

# 0.1.29

- Correct a Linux-only Rust format-string error that blocked the Linux package build for 0.1.28. This version carries the same Liquid Glass and Linux integration changes.

# 0.1.28

- Rework Liquid Glass as a dark neutral surface without the previous blue cast. Add a persisted 0–100 intensity control and neutral, warm, and subtle violet tints. The Android chrome keeps mobile dimensions in this design.
- Implement the Linux default browser action for installed DEB/RPM packages. Packages now include a desktop entry declaring HTTP and HTTPS with a `%u` URL argument. The action applies and verifies the user-level associations; non-integrated AppImages report their limitation.
- Add a Linux CI smoke test that opens a local page in the installed WebKitGTK browser and checks that its JavaScript runs. This does not certify external websites or video codecs.
- Android layout and control behavior still require a real device or emulator test; no Android runtime fix is claimed in this release beyond the Liquid Glass mobile sizing adjustment.

# 0.1.27

- Add a persisted Liquid Glass interface option alongside New, Classic and Dark Side. The translucent surfaces use fixed gradients and no continuous animation.
- Add persisted checkbox, switch and on/off button styles for Veloce settings controls.
- Add German and English interface selection. German remains the default; the primary browser controls and settings are localized, while some diagnostics and technical help text remain in German.
- Extend release checks and restrained availability notices to Android and Linux. These platforms open the official release for manual package installation; automatic in-app installation remains Windows-only. No package is downloaded in the background.
- Android's currently debug-signed APK may not update an existing APK with a different signature. Linux package installation is handled by the user's package manager or AppImage workflow.

# 0.1.26

- Fix Android page height feedback: the native web page now uses the Activity container's measured size instead of the browser shell WebView's reduced height. Reapply layout when that container changes size.
- Add persisted Dark Side interface design with deeper surfaces and coordinated tab, address bar, menu and settings styling on desktop and Android.
- The mobile site view remains the Android default. Live device and video playback validation are still required.

# 0.1.25

- Add persisted New and Classic interface designs. Fresh profiles use New; older profiles keep Classic until changed.
- Show elapsed time for running downloads while the download panel is open. WebView download events do not provide transferred bytes, so no artificial percentage or ETA is shown.
- Show update availability and platform limitations in Settings on Windows, Linux and Android. Windows release details include source, platform and verified installer size.
- Improve narrow Android settings layout and safe-area fit.

# 0.1.24 — 2026-12-15

- Correct the important-tab interaction: right-clicking a tab now opens a Veloce context menu with URL/title copy, tab switching, closing and the important/YouTube-upload protection action.
- The previous extra left-click pin control is removed so ordinary tab clicks keep their normal activation behavior.
- Context menus close on outside click or Escape and stay inside the Veloce window.

# 0.1.23 — 2026-12-15

- Add a visible left-click control on every tab to mark it as important. Important tabs are excluded from automatic sleeping and WebView disposal.
- YouTube and Studio tabs label the same control as “YouTube-Upload schützen” and explain that it protects the browser tab during an upload without claiming that YouTube itself cannot cancel an upload.
- Keep the existing persisted pin state and memory-saving behavior for all other tabs.

# 0.1.22 — 2026-12-15

- Android startup no longer aborts when the Tauri shell WebView has not yet been attached to the native view hierarchy. The plugin now installs its page layer when the parent becomes available instead of throwing during `load`.
- Late Android file-picker registration and download-receiver restrictions are handled as optional capabilities, so they cannot terminate the browser before the UI appears.
- Tab creation reports a clear readiness error while the Android page layer is being attached; no automatic reload or YouTube-specific bypass was added.

# 0.1.21 — 2026-12-15

- Performance: Bundled WebView2 extensions are prepared during the start screen so the first external tab does not wait for their installation. uBlock Origin Lite, SponsorBlock and tracker protection remain enabled.
- The first YouTube navigation now reuses the already prepared extension profile; no YouTube-specific request bypass or automatic reload was added.

# 0.1.20 — 2026-12-14

- Android now includes the same canonical Veloce logo generated for Windows and Linux releases.
- Android plugin event listeners are explicitly included in the ACL, fixing the `android-tabs.registerListener` / `Command not found` startup error.
- The Android release build validates the regenerated launcher assets before assembling the APK.

# 0.1.19 — 2026-12-14

- Android ARM64 debug APK builds now retry transient Gradle/Maven registry throttling before failing the release.
- Tagged releases continue to attach the Android APK and checksum alongside Windows and Linux assets.

# 0.1.18 — 2026-12-14

- Add an Android ARM64 APK to every tagged public release through the same verified release workflow as Windows and Linux.
- Verify the Android package name, ARM64 ABI, tagged version name and SHA-256 checksum before publishing the release asset.
- Label the APK honestly as debug-signed development software: stable in-place updates require a private release signing key, and no Android device/emulator runtime result is claimed here.

# 0.1.16 — 2026-12-14

- Show a dismissible bottom notification when the optional GitHub update check finds a release. “Details” opens Settings → Updates; no installer or download starts automatically.
- Keep manual update checks and the existing gaming/fullscreen pause behavior.

# 0.1.15 — 2026-12-14

- Keep background-tab sleep timers stable when another tab changes state. Hidden WebView2 tabs now reach the configured memory-saving timeout instead of having their timers restarted by unrelated tab events.
- Preserve the active tab and media behavior; no YouTube request, filter, extension or quality path was changed.
- This reduces the time unused tabs can retain renderer memory, but it does not impose a hard RAM limit. WebView2 process and GPU memory remain shared and site-dependent.

## 0.1.14 — 2026-12-13

- Match a saved window to its exact monitor coordinates before falling back to its display name. This avoids choosing the wrong screen when monitors have the same name.
- Keep the selected performance profile when changing unrelated privacy and general settings.
- Add explicit Windows WebView2 actions to clear all-site cookies and website storage or only disk cache. Both require confirmation; bookmarks, Veloce settings and saved passwords are outside these WebView2 data kinds.
- No YouTube request, ad blocker, SponsorBlock or video pipeline changes are included. Faster playback has not been measured or claimed.

## 0.1.13 — 2026-12-12

- Windows can check GitHub for updates manually or once per launch when enabled. Setup downloads and installation require a click.
- The updater checks the installer against GitHub's SHA-256 digest and saves the open session before starting setup.
- YouTube diagnostics show player events and the first frame separately. No playback performance improvement has been confirmed.

## 0.1.10 — 2026-12-04

- Fix Fedora 45 release validation by using Fedora's actual `gstreamer1` package for the `gst-inspect-1.0` diagnostic.
- Avoid SIGPIPE in Ubuntu and Fedora package checks by scanning package file lists without closing a pipe early.
- Add an Ubuntu 22.04 CI installation and dynamic-library check for the Debian package.
- Document Linux packages for Debian/Ubuntu-family systems and Fedora, with the WebKitGTK requirements and untested-distribution limits for AppImage users.

## 0.1.8 — 2026-12-04

- Add a native Fedora RPM with explicit WebKitGTK 4.1 and GStreamer runtime dependencies.
- Install GStreamer base, good, bad-free and libav plugins in the Ubuntu AppImage build environment so the enabled media framework can include available decoders.
- Build the RPM and verify its dependency resolution and libav plugin in Fedora 45 CI; no live YouTube playback result is claimed.

## 0.1.7 — 2026-12-03

- Regenerate Windows and Linux bundle icons from the canonical Veloce logo during release builds.
- Stop replaying previously buffered Resource Timing entries at each YouTube video click; the startup diagnostic now records only resources that start after the click.
- This reduces diagnostic work only. It does not claim a fixed improvement in YouTube network or video startup time.

# Changelog

## 0.1.6 — 2026-11-27

- Publish the current Windows browser build as a stable release.
- Use Windows system fonts for clearer browser controls and slightly larger text in key controls and settings.
- Reduce the blur used by floating panels to keep the UI lighter to composite.
- No measured YouTube startup-time or RAM improvement is claimed in this release.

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
