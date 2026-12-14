# Direct downloads for the Veloce Browser website

The Windows installer is published as a GitHub Release asset. A site button can link straight to that asset; the browser visitor does not need to open GitHub's release page:

```text
https://github.com/wannabe494639-beep/veloce-browser/releases/latest/download/VeloceBrowser-Setup-x64.exe
```

Linux x86_64 downloads use the same direct-release pattern:

```text
https://github.com/wannabe494639-beep/veloce-browser/releases/latest/download/VeloceBrowser-Linux-x64.AppImage
https://github.com/wannabe494639-beep/veloce-browser/releases/latest/download/VeloceBrowser-Linux-x64.deb
https://github.com/wannabe494639-beep/veloce-browser/releases/latest/download/VeloceBrowser-Linux-x64.rpm
https://github.com/wannabe494639-beep/veloce-browser/releases/latest/download/VeloceBrowser-NixOS-flake.tar.gz
```

The current Android test download is available directly from the latest public release:

```text
https://github.com/wannabe494639-beep/veloce-browser/releases/latest/download/VeloceBrowser-Android-arm64-debug.apk
```

This link downloads an ARM64 debug-signed APK for testing. It is not an in-place-updatable production APK and is not suitable for Play Store distribution until a stable private signing key is configured. Do not label it as a universal Android build: x86/x86_64 Android devices are not included.

The `.deb` targets Debian/Ubuntu-family distributions, the `.rpm` targets Fedora, and the AppImage is an option on other distributions that provide compatible WebKitGTK 4.1 system libraries. CI installation checks cover Ubuntu 22.04 and Fedora 45. Do not label every Linux distribution as tested: Arch/Manjaro, openSUSE and other releases are not currently validated. Linux uses WebKitGTK and does not support the bundled WebView2 extensions.

Base44/React Windows button example:

```jsx
<a
  className="download-button"
  href="https://github.com/wannabe494639-beep/veloce-browser/releases/latest/download/VeloceBrowser-Setup-x64.exe"
  aria-label="Veloce Browser für Windows herunterladen"
>
  Für Windows herunterladen
</a>
```

Linux download choices should label the `.deb` for Debian/Ubuntu, the `.rpm` for Fedora, and the Nix flake for NixOS x86_64. The NixOS action can show this command: `nix --extra-experimental-features 'nix-command flakes' profile install 'tarball+https://github.com/wannabe494639-beep/veloce-browser/releases/latest/download/VeloceBrowser-NixOS-flake.tar.gz'`. This uses the NixOS package manager and does not require installing `appimage-run` separately. The AppImage is for systems with compatible host WebKitGTK 4.1. Mark a Linux format available only after its release asset exists; the `latest/download` URL alone cannot make an unpublished package available.

The URLs become valid after the matching `v*` tag workflow finishes successfully and publishes its assets. The workflow in `.github/workflows/release-windows.yml` creates the Windows installer and source archive, then builds Linux packages. To publish an update, update the app version in `package.json`, `src-tauri/tauri.conf.json` and `src-tauri/Cargo.toml`, push the changes, and push a matching version tag. Each release includes `VeloceBrowser-Source.zip`, created from committed source only; it excludes the local browser profile and saved website credentials.

This is a download integration, not an embedded browser: Veloce is a native Tauri/WebView2 desktop app and cannot run inside the Base44 page. The landing page should offer the installer and link to the source/release notes separately if desired. Windows may show its usual publisher warning because releases are unsigned unless a code-signing certificate is configured.

