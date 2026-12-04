# Linux installation and media support

## Linux engine

Veloce uses Tauri's native WebKitGTK renderer on Linux. It does not use Microsoft WebView2 or Chromium on Fedora. The Linux build targets WebKitGTK 4.1 (GTK 3 with libsoup 3); install the Fedora-native RPM so DNF resolves the matching system engine and libraries.

## Fedora 45 installation

Download the x86_64 RPM from the GitHub release or directly from:

`https://github.com/wannabe494639-beep/veloce-browser/releases/latest/download/VeloceBrowser-Linux-x64.rpm`

Install it with DNF:

```sh
sudo dnf install ./VeloceBrowser-Linux-x64.rpm
```

The RPM declares dependencies on `webkit2gtk4.1`, GTK 3, AppIndicator, OpenSSL and GStreamer, including Fedora's `gstreamer1-plugins-good`, `gstreamer1-plugins-bad-free` and `gstreamer1-plugin-libav`. DNF installs them from the configured Fedora repositories. The additional codec plugins cover common YouTube formats but cannot guarantee playback for every video, codec, DRM mode, GPU driver or network condition.

If a video has no image or sound after installation, check that GStreamer can load its libav plugin:

```sh
gst-inspect-1.0 libav
```

If the command is missing, install Fedora's diagnostic tools with `sudo dnf install gstreamer1-tools`. Do not install third-party codec repositories just to test this build.

## AppImage and Debian package

The AppImage is built on Ubuntu with Tauri's `bundleMediaFramework` option and the available GStreamer base, good, bad-free and libav plugins. CI checks that the playback and libav plugin files are present in the generated image. WebKitGTK itself is not bundled, so the host still needs WebKitGTK 4.1 and its system libraries. The RPM is the recommended Fedora package because it declares Fedora package dependencies.

The `.deb` is intended for Debian/Ubuntu and declares its matching package names. Linux has no bundled WebView2 Chrome extensions; extension support in the app is Windows-WebView2-specific.

## Verification boundary

The release workflow verifies that the RPM declares its Fedora runtime dependencies, installs it in a Fedora 45 container, checks for unresolved dynamic libraries and confirms GStreamer libav plugin availability. It does not launch a graphical desktop session, play a live YouTube video or exercise GPU acceleration. Those runtime behaviors must be checked on a Fedora 45 desktop. No fixed video startup time or universal codec compatibility is promised.
