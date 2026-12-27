# Veloce Browser

**[Deutsch](README.md) · [English](README.en.md)**

Veloce is a separate, lightweight browser built with **Tauri 2**, Rust, React and TypeScript. It does not modify Astra, its installation, or its profile data.

## Current release: v0.1.33

These links download the release assets directly from GitHub:

- [Windows x64 setup](https://github.com/wannabe494639-beep/veloce-browser/releases/latest/download/VeloceBrowser-Setup-x64.exe)
- [Android ARM64 APK](https://github.com/wannabe494639-beep/veloce-browser/releases/latest/download/VeloceBrowser-Android-arm64-debug.apk)
- [Linux AppImage](https://github.com/wannabe494639-beep/veloce-browser/releases/latest/download/VeloceBrowser-Linux-x64.AppImage)
- [Linux Debian/Ubuntu DEB](https://github.com/wannabe494639-beep/veloce-browser/releases/latest/download/VeloceBrowser-Linux-x64.deb)
- [Linux Fedora RPM](https://github.com/wannabe494639-beep/veloce-browser/releases/latest/download/VeloceBrowser-Linux-x64.rpm)
- [NixOS flake](https://github.com/wannabe494639-beep/veloce-browser/releases/latest/download/VeloceBrowser-NixOS-flake.tar.gz)
- [Source archive](https://github.com/wannabe494639-beep/veloce-browser/releases/latest/download/VeloceBrowser-Source.zip)

See the [latest release](https://github.com/wannabe494639-beep/veloce-browser/releases/latest) for checksums and release notes.

## Platforms and engines

| Platform | Engine | Status |
| --- | --- | --- |
| Windows | Microsoft WebView2 | Release setup available; extension APIs are used when provided by the runtime. |
| Linux | WebKitGTK 4.1 | AppImage, DEB and RPM available; system libraries are required. |
| Android | Android System WebView | ARM64 test APK available; it is not signed with a private production key. |
| macOS | WKWebView through Tauri/Wry | No signed macOS artifact is included in this release. |

Linux does **not** use Microsoft WebView2 or Chromium. Unsupported capabilities are shown explicitly instead of being reported as working.

## Included functionality

- Tabs, tab switching and closing, history, back, forward, reload and home.
- URL/search handling in the address bar.
- Native page WebViews below Veloce's browser chrome.
- Settings, downloads, bookmarks, zoom, fullscreen and session restore.
- Best-effort background-tab memory saving where supported by the platform.
- GPU acceleration and disk cache remain enabled by default.
- Download history with status and operating-system file opening.
- Windows default-browser registration through Windows settings.

## Ad and tracker protection

Windows manages uBlock Origin Lite and SponsorBlock through the WebView2 extension API and reports the real installed/enabled state.

Linux cannot load Chrome/WebView2 extensions directly. uBlock Origin Lite and SponsorBlock are therefore not reported as active. A limited native WebKitGTK page filter for known advertising and telemetry domains is available instead. It is not a full uBlock replacement and does not guarantee ad-free YouTube playback.

## Linux integration

The Linux build uses native GTK child ordering so menus and settings are not covered by page WebViews. WebView bounds are synchronized when tabs or the window change.

Linux packages require compatible WebKitGTK 4.1, GTK3, GStreamer and `xdg-utils` libraries. CI checks the DEB on Ubuntu 22.04, the RPM on Fedora 45 and the NixOS wrapper. Arch, Manjaro and openSUSE are not fully runtime-validated. See [docs/LINUX.md](docs/LINUX.md).

## Flatpak / Flathub

The complete Flatpak manifest, AppStream metadata, desktop file and reproducible offline dependency sources are in [flatpak/](flatpak/). The manifest uses WebKitGTK 4.1 on Linux and grants network, audio, GPU and only the Downloads directory. A local Flatpak build requires `flatpak-builder` and the GNOME 51 runtime; those Linux tools are not installed in the Windows development environment. Before Flathub approval, the project also needs a project-wide source license because the repository currently makes no license claim.

## Performance and data

The 300-MB idle and 700-MB ten-tab values are evaluation targets, not hard limits. Actual usage depends on pages, WebView processes, GPU and drivers. Veloce avoids permanent polling and experimental GPU-disable flags.

Settings, sessions and download metadata are stored in Veloce's own Tauri app-data directory (`com.veloce.browser`). The Android release APK is an ARM64 debug build; a production update requires a protected release key.

## Development

```sh
npm install
npm run build
npm run tauri dev
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/LINUX.md](docs/LINUX.md) and [docs/ANDROID_PORT.md](docs/ANDROID_PORT.md) for platform requirements and known limitations.

## v0.1.33 verification

The frontend build, 11 Rust tests, Windows installer, Android ARM64 APK, Linux AppImage/DEB/RPM, NixOS wrapper, Ubuntu 22.04 DEB check and Fedora 45 RPM check passed in CI. Live YouTube playback on a specific Fedora machine and testing on a physical Android device were not performed.
