# YouTube-Start unter Windows prüfen

Unter **Einstellungen → Video & Medien → YouTube-Ladezeiten** zeigt Veloce die letzten Messwerte des aktiven Tabs. Bei direkter Navigation beginnt die Messung mit dem Dokument. Bei einem Videoklick innerhalb von YouTube beginnt sie mit dem Klick. „Medienelement beginnt zu laden“ ist ein Ereignis des Players. Die erste Netzwerkanfrage und der Empfang der ersten Videodaten lassen sich daraus nicht ableiten.

„Wiedergabe gestartet“ kommt vom HTML-Medienelement. Einen ersten Frame zählt Veloce erst, wenn die Engine einen Frame an den Compositor übergibt und der Player zum ausgewählten Video gehört. YouTubes sichtbare Werbezustände werden dabei ausgelassen. Wenn der Browser die Frame-API nicht bereitstellt, bleibt der Wert offen. Die [Frame-API](https://developer.mozilla.org/en-US/docs/Web/API/HTMLVideoElement/requestVideoFrameCallback) misst die Übergabe an den Compositor und garantiert keine Messung der tatsächlichen Ausgabe am Monitor.

Die Diagnose speichert keine Historie. Pro Versuch untersucht sie bis zu fünf langsame oder sichtbar fehlgeschlagene Anfragen und beendet die Beobachtung nach dem ersten Frame, einem neuen Versuch oder 45 Sekunden. Angezeigt werden feste Gruppen wie `youtube.com /youtubei/v1/player` und `googlevideo.com /videoplayback`. Browserseitig blockierte oder vor Abschluss abgebrochene Anfragen können fehlen. Für diese Fälle eignet sich die Netzwerkansicht der [WebView2-Entwicklerwerkzeuge](https://learn.microsoft.com/microsoft-edge/webview2/how-to/debug-devtools). Übernimm aus solchen Mitschnitten nur Status, Ressourcentyp und feste URL-Muster.

## Vergleich auf demselben Rechner

1. Referenz und geänderten Build unter gleicher WebView2-Version, gleichem Netzwerk und gleicher Bildschirmgröße starten. Für Erstbesuche getrennte Testprofile verwenden. Einwilligungsdialoge und Anmeldestatus dokumentieren. GPU, Cache, Werbeschutz und SponsorBlock in der gleichen Konfiguration betreiben.
2. Kaltstart bis zur bedienbaren Oberfläche, Schnellzugriff bis zu bedienbarer YouTube-Startseite und Klick bis zum ersten Frame unabhängig stoppen. Bei direkter Video-URL gilt der Dokumentstart in der Diagnose. Für einen Vergleich ab App-Start ist eine zusätzliche externe Uhr erforderlich.
3. Ein zuvor ungesehenes Video und einen erneuten Aufruf eines begonnenen Videos messen. Pro Szenario mehrere Durchläufe und Videoauflösung, Median und langsamste Stichprobe festhalten. Cache-Zustand und Zeitpunkt pro Durchlauf vermerken.
4. Bei auffälligen Durchläufen die Netzwerkansicht prüfen. Einen blockierten Werbeaufruf erst dann als Ursache einer Verzögerung werten, wenn sich der Zusammenhang mit einer konkreten Player-Phase reproduzieren lässt.
5. Zusätzlich Suche, Tabwechsel, Sitzungswiederherstellung, Ton, Vollbild, eine normale Website und Vor/Zurück prüfen. Für Lastmessungen Veloce samt Renderer und GPU-Prozess betrachten. Bei gleichzeitig laufendem Spiel auch dessen Framezeiten vergleichen.

## Plattformen und Alternativen

| Ansatz | Aufwand und Grenzen |
| --- | --- |
| WebView2 unter Windows weiterverwenden | Veloce teilt Umgebung und Profil, behält den Cache und verwendet den GPU-Pfad der Runtime. Der Ansatz erhält die vorhandene Erweiterungsverwaltung und die Aktualisierung der Engine über Microsoft. Der Zugriff auf Ressourcen und Browserfunktionen richtet sich nach den WebView2-APIs. |
| Mehr Anfragen in Rust abfangen | Jede zusätzliche Entscheidung auf dem synchronen WebView2-Anfragepfad kann Ladezeit kosten. Änderungen lohnen sich bei einem belegten Engpass. Auf Linux und Android wären eigene Adapter und eigene Kompatibilitätstests nötig. |
| Browser mit eigenem Chromium-Fork | Ein direkt integrierter Filter wie Brave Shields kann tiefer in die Engine greifen. Für Veloce wären eine neue Host-Architektur, eigene Engine-Updates und erneute Tests für Erweiterungen, Sitzungen, Codecs und Stabilität nötig. Ein schnellerer Videostart folgt daraus erst nach Messung. |

Unter Linux nutzt Veloce WebKitGTK mit GStreamer. Android nutzt Android System WebView. Die hier beschriebene Windows-Integration für Erweiterungen und Messmeldungen steht diesen Varianten nicht zur Verfügung.

## Teststand vom 12. Dezember 2026

Windows 25H2 (Build 26200), Ryzen 7 5800X3D, WebView2 158.0.4370.61. Die Windows-Läufe nutzten von der installierten App getrennte Testprofile, die reguläre Netzverbindung dieses Rechners und keine Google-Anmeldung. GPU und Tracker-Navigationsschutz waren aktiviert. Die Erweiterungsverwaltung meldete uBlock Origin Lite und SponsorBlock als aktiv.

| Prüfung | Beobachtung |
| --- | --- |
| Startseite und YouTube-Schnellzugriff | Das YouTube-Dokument wurde in einer Stichprobe nach rund 0,95 s im Windows-Accessibility-Baum sichtbar. Die Uhr lief ab der Suche nach dem Schnellzugriff im Fenster. Das war weder eine Messung bis zur bedienbaren Startseite noch bis zur Videowiedergabe. |
| Direktaufruf eines öffentlichen Videos | In Referenz und geändertem Build erschien nach der Ablehnung optionaler Cookies erneut die Einwilligungsoberfläche. Es gab keinen verwertbaren Frame-Wert und keine Auflösungsmessung. |
| Netzwerkdiagnose | Der WebView2-Debug-Endpunkt war erreichbar. Befehle der lokalen Debug-Verbindung liefen bei beiden verwendeten Clients in ein Zeitlimit. Fehlerhafte oder blockierte Videorequests und deren Zuordnung zu Filtern sind damit offen. |
| Browseroberfläche und normale Website | `example.com` war sichtbar. Ein neuer Tab zeigte die Veloce-Startseite. Das Optionen-Menü sowie die Einstellungen für Video und Erweiterungen ließen sich in Windows öffnen. Der Rückwechsel zum Website-Tab wurde nicht eindeutig bestätigt. |
| Automatisierte Prüfungen | Frontend-Build, Windows-Testbuild, sechs Rust-Tests, drei JavaScript-Tests und Rust-Check für Android ARM64 erfolgreich. Der Android-Check ersetzt keinen APK- oder Gerätetest. |

Ein Vergleich bis zum ersten Frame bleibt offen. Gleiches gilt für YouTube-Suche, neue gegenüber begonnenen Videos, Tabwechsel mit laufender Wiedergabe, Sitzungswiederherstellung, Ton, Vollbild und den Einfluss auf Spielleistung. Für Linux stand keine Laufzeitumgebung zur Verfügung. Aus den vorhandenen Stichproben lässt sich weder ein Tempoeffekt noch eine Ursache in einer bestimmten Filterregel ableiten.
