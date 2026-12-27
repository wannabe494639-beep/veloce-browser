# Veloce Browser

**[Deutsch](README.md) · [English](README.en.md)**

Veloce ist ein eigenständiger, schlanker Browser auf Basis von **Tauri 2**, Rust, React und TypeScript. Astra wird nicht verändert: Installation, Profil und Sitzungsdaten von Veloce bleiben getrennt.

## Aktueller Release: v0.1.33

Die öffentlichen Release-Dateien stehen auf GitHub bereit. Die direkten Links laden die Dateien ohne Umweg über eine zusätzliche Downloadseite:

- [Windows x64 Setup](https://github.com/wannabe494639-beep/veloce-browser/releases/latest/download/VeloceBrowser-Setup-x64.exe)
- [Android ARM64 APK](https://github.com/wannabe494639-beep/veloce-browser/releases/latest/download/VeloceBrowser-Android-arm64-debug.apk)
- [Linux AppImage](https://github.com/wannabe494639-beep/veloce-browser/releases/latest/download/VeloceBrowser-Linux-x64.AppImage)
- [Linux Debian/Ubuntu DEB](https://github.com/wannabe494639-beep/veloce-browser/releases/latest/download/VeloceBrowser-Linux-x64.deb)
- [Linux Fedora RPM](https://github.com/wannabe494639-beep/veloce-browser/releases/latest/download/VeloceBrowser-Linux-x64.rpm)
- [NixOS-Flake](https://github.com/wannabe494639-beep/veloce-browser/releases/latest/download/VeloceBrowser-NixOS-flake.tar.gz)
- [Quellcode-Archiv](https://github.com/wannabe494639-beep/veloce-browser/releases/latest/download/VeloceBrowser-Source.zip)

Der [vollständige Release](https://github.com/wannabe494639-beep/veloce-browser/releases/latest) enthält Prüfsummen und die Versionshinweise.

## Plattformen und Browser-Engine

| Plattform | Engine | Status |
| --- | --- | --- |
| Windows | Microsoft WebView2 | Release-Setup verfügbar; Erweiterungs-API wird genutzt, wenn die Runtime sie bereitstellt. |
| Linux | WebKitGTK 4.1 | AppImage, DEB und RPM verfügbar. Die Systembibliotheken müssen vorhanden sein. |
| Android | Android System WebView | ARM64-Test-APK verfügbar; nicht mit einem privaten Produktionsschlüssel signiert. |
| macOS | WKWebView über Tauri/Wry | In diesem Release kein signiertes macOS-Artefakt enthalten. |

Linux verwendet **nicht** Microsoft WebView2 und nicht Chromium. Die Oberfläche zeigt deshalb WebKitGTK und kennzeichnet nicht unterstützte Funktionen ausdrücklich.

## Wichtige Funktionen

- Tabs, Tabwechsel, Tab-Schließen, Verlauf, Zurück, Vorwärts, Neu laden und Startseite.
- Adressleiste und Suche mit URL- und Suchbegriff-Erkennung.
- Native Webseiten-WebViews unterhalb der Veloce-Browserleiste.
- Einstellungen, Downloads, Lesezeichen, Zoom, Vollbild und Sitzungswiederherstellung.
- Hintergrundtabs können ausgeblendet und – soweit die Plattform es unterstützt – speichersparend angehalten werden.
- GPU-Beschleunigung und Festplattencache bleiben standardmäßig aktiv.
- Downloadliste mit Dateiname, Ziel, Status und Öffnen der fertig geladenen Datei über das Betriebssystem.
- Windows-Registrierung als Standardbrowser über die Windows-Einstellungen.

## Werbe- und Trackerschutz

Unter Windows werden uBlock Origin Lite und SponsorBlock über die offizielle WebView2-Erweiterungs-API verwaltet. Der tatsächliche Installations- und Aktivierungsstatus wird angezeigt.

Unter Linux können Chrome/WebView2-Erweiterungen nicht einfach geladen werden. uBlock Origin Lite und SponsorBlock werden dort nicht als aktiv vorgetäuscht. Stattdessen gibt es einen begrenzten nativen WebKitGTK-Seitenschutz für bekannte Werbe- und Telemetrie-Domains. Das ist kein vollständiger uBlock-Ersatz und garantiert keine werbefreie YouTube-Wiedergabe.

## Linux-Integration

Der Linux-Build korrigiert die native GTK-Reihenfolge zwischen Shell-WebView und Seiten-WebViews, damit Menüs und Einstellungen nicht von einer Website überdeckt werden. Die WebView-Bounds werden bei Fenster- und Tabänderungen synchronisiert.

Benötigt werden je nach Distribution unter anderem WebKitGTK 4.1, GTK3, GStreamer und `xdg-utils`. Die CI prüft die DEB-Installation unter Ubuntu 22.04, die RPM-Installation unter Fedora 45 und den NixOS-Wrapper. Arch, Manjaro und openSUSE sind nicht vollständig als Laufzeitumgebung validiert. Details stehen in [docs/LINUX.md](docs/LINUX.md).

## Flatpak / Flathub

Das vollständige Flatpak-Manifest, die AppStream-Metadaten, die Desktop-Datei und die reproduzierbaren Offline-Quelllisten liegen unter [flatpak/](flatpak/). Das Manifest verwendet unter Linux WebKitGTK 4.1 und gewährt Netzwerk, Audio, GPU sowie ausschließlich dem Download-Ordner Zugriff. Ein lokaler Flatpak-Build benötigt `flatpak-builder` und den GNOME-51-Runtime; die Windows-Entwicklungsumgebung enthält diese Linux-Werkzeuge nicht. Vor einer Flathub-Freigabe muss außerdem eine projektweite Quelllizenz ergänzt werden, da das Repository aktuell bewusst keine Lizenz behauptet.

## Leistung und Speicher

Die 300-MB-Leerlauf- und 700-MB-Zehn-Tab-Werte sind unverbindliche Messziele, keine harte Grenze. Webseiten, WebView-Prozesse, GPU und Treiber bestimmen den tatsächlichen Verbrauch. Veloce verwendet kein dauerhaftes Polling und keine experimentellen GPU-Abschaltflags.

Für YouTube werden Requests, Qualität und Erweiterungseinstellungen nicht pauschal verändert. Eine feste Ladezeit oder eine allgemeine YouTube-Fehlerfreiheit wird nicht versprochen.

## Daten und Updates

Veloce speichert Einstellungen, Sitzungen und Downloadmetadaten im eigenen Tauri-Anwendungsdatenordner `com.veloce.browser`. Das Profil wird bei einem normalen Update nicht durch das Repository oder das Release-Archiv überschrieben. Die Android-APK im Release ist ein ARM64-Debug-Build; für ein installierbares Produktions-Update wird ein dauerhaft geschützter Release-Schlüssel benötigt.

## Entwicklung

```sh
npm install
npm run build
npm run tauri dev
```

Für Windows wird WebView2 und für Linux die dokumentierte GTK/WebKitGTK-Entwicklungsumgebung benötigt. Ein Build auf Windows validiert den Linux-Backend-Code nicht; die Linux-Pakete werden deshalb in GitHub Actions gebaut.

## Tatsächliche Prüfung von v0.1.33

- Frontend-Build erfolgreich.
- Rust-Testlauf: 11 Tests erfolgreich, 1 Live-Installer-Test absichtlich übersprungen.
- Windows-Installer und Android-ARM64-APK erfolgreich gebaut.
- Linux AppImage, DEB, RPM und NixOS-Flake erfolgreich gebaut.
- Ubuntu-22.04-DEB-, Fedora-45-RPM- und NixOS-Paketprüfungen erfolgreich.
- Ein Live-YouTube-Test auf deiner konkreten Fedora-Hardware und ein Test auf einem echten Android-Gerät wurden nicht durchgeführt.

Weitere technische Grenzen und die Testmethodik stehen in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/LINUX.md](docs/LINUX.md) und [docs/ANDROID_PORT.md](docs/ANDROID_PORT.md).

## Lizenzhinweis

Das Projekt enthält derzeit keine projektweite Lizenz. Die Lizenzen der gebündelten Drittanbieter-Erweiterungen liegen unter `src-tauri/licenses/extensions/`. Die öffentliche Sichtbarkeit des Repositorys erlaubt nicht automatisch die Weiterverwendung des Veloce-Quellcodes.
