# Veloce Browser Flatpak

This directory contains the Flatpak manifest, AppStream metadata, desktop file
and the generated offline dependency sources for Veloce Browser.

## Runtime and engine

The manifest uses `org.gnome.Platform//51`. The Linux application is a Tauri 2
application backed by WebKitGTK 4.1 through Wry; it is not a Microsoft WebView2
or Chromium build on Linux.

## Permissions

The manifest grants only the resources the browser needs:

- `--share=network` for web navigation and downloads.
- Wayland, fallback X11 and IPC sockets for the desktop window.
- `--socket=pulseaudio` for web audio and video playback.
- `--device=dri` for GPU-accelerated rendering.
- `--filesystem=xdg-download:rw` for the browser download directory.

The manifest deliberately does not grant `--filesystem=home`. File pickers and
open-file actions should use desktop portals, so a website does not receive
unrestricted access to the profile or home directory.

## Re-generating dependency sources

Flathub builds run without network access during compilation. Regenerate the
source lists whenever `package-lock.json` or `src-tauri/Cargo.lock` changes:

```sh
git clone https://github.com/flatpak/flatpak-builder-tools.git
python3 -m pip install --user -e flatpak-builder-tools/node
flatpak-node-generator --no-requests-cache -o flatpak/node-sources.json npm package-lock.json
python3 flatpak-builder-tools/cargo/flatpak-cargo-generator.py \
  -o flatpak/cargo-sources.json src-tauri/Cargo.lock
```

The checked-in JSON files are the generated sources used by the manifest. Do
not run `npm install` or `cargo` with network access from a Flatpak build.

## Local build on Linux

Install Flatpak, `org.flatpak.Builder`, `org.gnome.Platform//51` and
`org.gnome.Sdk//51`, then run:

```sh
flatpak run org.flatpak.Builder --force-clean --user --disable-cache \
  --repo flatpak-repo flatpak/io.github.wannabe494639_beep.VeloceBrowser.yml
flatpak run --command=flatpak-builder-lint org.flatpak.Builder \
  manifest flatpak/io.github.wannabe494639_beep.VeloceBrowser.yml
```

The current Windows workspace does not contain Flatpak or `flatpak-builder`,
so this environment can validate the JSON/XML and source pinning but cannot
claim a native Flatpak build or a live WebKitGTK test.

## Flathub review blocker

The Veloce repository currently has no project-wide source license. The
AppStream file therefore uses the explicit `LicenseRef-proprietary` marker and
calls out the issue. Flathub requires a valid project license; add the license
chosen by the project owner before asking for final approval. No license was
invented here.
