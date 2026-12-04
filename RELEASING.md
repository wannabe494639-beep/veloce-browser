# Veloce release process

For every code change intended for users, publish a new patch version instead of replacing an existing release.

Keep the version synchronized in `package.json`, the root package entry in `package-lock.json`, `src-tauri/Cargo.toml`, the `veloce-browser` package entry in `src-tauri/Cargo.lock`, and `src-tauri/tauri.conf.json`.

Push the release commit to `main` with `[release]` in its commit message. The GitHub Actions workflow builds the Windows NSIS installer and Linux AppImage, Debian package, Fedora RPM and NixOS flake archive, then attaches the packages and source ZIP to a new `v<version>` GitHub release. CI installs the RPM in a Fedora 45 container and builds the NixOS wrapper; live desktop playback still requires a real graphical session.

The website's NixOS download should target `https://github.com/wannabe494639-beep/veloce-browser/releases/latest/download/VeloceBrowser-NixOS-flake.tar.gz` and use the Nix profile install command in `docs/LINUX.md`. This remains current when a new release is published. The website's Windows download should target `https://github.com/wannabe494639-beep/veloce-browser/releases/latest/download/VeloceBrowser-Setup-x64.exe` so publishing a new GitHub release updates the download without a hard-coded version URL. Keep the visible version in sync with the latest release.

Do not claim a playback-time or memory improvement unless the corresponding behavior was measured in the running app. Build success alone is not a runtime performance test.
