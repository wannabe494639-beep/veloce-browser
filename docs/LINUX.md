# Linux installation and compatibility

## Engine and supported package families

On Linux, Veloce renders pages with the system WebKitGTK 4.1 engine through Tauri/Wry. It does not use Microsoft WebView2 or Chromium. Install the package suited to your distribution so its package manager can resolve the native engine, GTK, OpenSSL and media dependencies.

| Distribution family | Package | Status |
| --- | --- | --- |
| Debian 12 / Ubuntu 22.04 and compatible derivatives such as Linux Mint and Pop!_OS | `.deb` | Built in CI; the release workflow installs it on Ubuntu 22.04. Other versions should be checked for matching package names. |
| Fedora | `.rpm` | Built in CI; dependency installation is checked in a Fedora 45 container. |
| NixOS x86_64 | Nix flake package | Built from each release AppImage in CI with WebKitGTK/runtime libraries supplied through Nixpkgs; does not require installing appimage-run separately. A graphical live-session test is still needed. |
| Other distributions that provide WebKitGTK 4.1, GTK 3 and compatible system libraries | AppImage | Built in CI. The AppImage bundles the available GStreamer media plugins, but WebKitGTK and its system libraries remain host dependencies. |

The Debian/Ubuntu package and Fedora RPM are the recommended choices for those families because their package managers install declared dependencies. The screenshot showing “format not supported” is expected when a Fedora RPM is opened on NixOS; RPM and DEB are not universal Linux package formats. NixOS users should use the dedicated flake instructions below. Arch/Manjaro, openSUSE and other distributions may be able to run the AppImage when the required WebKitGTK 4.1 system libraries are present, but those distributions are not part of the current CI installation checks. This is a practical package matrix, not a guarantee for every distribution, release, architecture or desktop environment. Current packages are x86_64.

## NixOS installation

Each published release includes a small flake archive that installs Veloce through Nix. It wraps the release AppImage with WebKitGTK 4.1 and the runtime libraries Veloce needs, so a separate `appimage-run` installation is not required. NixOS, Nix itself and network access for the initial download are still required; graphics drivers and the desktop display server remain provided by the system.

If flakes are not enabled in the system configuration, these command-line flags enable them for this command only:

```sh
nix --extra-experimental-features 'nix-command flakes' profile install \\
  'tarball+https://github.com/wannabe494639-beep/veloce-browser/releases/latest/download/VeloceBrowser-NixOS-flake.tar.gz'
```

This installs Veloce in the user's Nix profile. The release workflow checks that Nix can build the wrapper and that the launcher, desktop entry and icon are present; it does not claim that a GUI session or live YouTube playback was tested on NixOS. For the one-time launch without adding it to the profile, replace `profile install` with `run`.

## Fedora installation

Download the x86_64 RPM from the GitHub release or directly from:

`https://github.com/wannabe494639-beep/veloce-browser/releases/latest/download/VeloceBrowser-Linux-x64.rpm`

Install with DNF:

```sh
sudo dnf install ./VeloceBrowser-Linux-x64.rpm
```

The RPM declares Fedora-native dependencies for WebKitGTK 4.1, GTK 3, AppIndicator, OpenSSL and GStreamer, including the good, bad-free and libav plugins. Fedora's `gstreamer1` package provides `gst-inspect-1.0`; if the diagnostic command is missing, install `gstreamer1` from the enabled Fedora repositories. Do not add a third-party codec repository solely to test Veloce.

The included plugins cover common formats but cannot guarantee playback for every codec, DRM mode, GPU driver, video or network condition.

## Debian and Ubuntu installation

Download the x86_64 `.deb` from the GitHub release and install it using the system package manager:

```sh
sudo apt install ./VeloceBrowser-Linux-x64.deb
```

The package declares WebKitGTK 4.1, GTK, AppIndicator, OpenSSL and GStreamer dependencies. The release workflow checks installation and dynamic library resolution on Ubuntu 22.04. Derivatives and different releases can rename or split system packages; if the package manager reports an unavailable dependency, use a distribution-compatible AppImage setup only if its WebKitGTK requirements are met, or wait for a package targeted to that distribution.

## AppImage

The AppImage is built on Ubuntu with Tauri's `bundleMediaFramework` option. CI confirms that GStreamer playback and libav plugin files are present in the image. WebKitGTK itself is not bundled, so the host must provide WebKitGTK 4.1 (GTK 3 / libsoup 3) and compatible system libraries.

Make the AppImage executable and run it:

```sh
chmod +x VeloceBrowser-Linux-x64.AppImage
./VeloceBrowser-Linux-x64.AppImage
```

The AppImage can be a convenient option on distributions without a dedicated package, but it does not remove the WebKitGTK host requirement.

## Video and extension limits

Linux video rendering and decoding depend on WebKitGTK, GStreamer plugins, the installed GPU driver, website support and network conditions. The CI checks package installation and plugin presence; it does not launch a graphical desktop session, play a live YouTube video or exercise GPU acceleration. No fixed video startup time or universal codec compatibility is promised.

Browser extension support is platform-specific. The bundled uBlock Origin Lite and SponsorBlock packages are Chromium/WebView2 extensions and are therefore reported as unavailable under WebKitGTK rather than being shown as falsely active. Linux releases expose the real **Veloce Linux-Nativschutz**: a small local WebKitGTK page-level fallback for known advertising/telemetry hosts plus the existing top-level tracker-navigation guard. It is intentionally documented as a limited alternative, not as uBlock compatibility or a complete request firewall. Chrome Web Store installation is not available on Linux.

When a settings/download panel is open, Veloce also reorders the native GTK shell WebView above page WebViews. This is required because CSS `z-index` and `pointer-events` cannot reorder separate native WebKitGTK widgets. If a distribution's GTK/WebKit runtime lacks the declared API, Veloce reports the native error instead of silently leaving the panel underneath a page.
