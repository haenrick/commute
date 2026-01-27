# Changelog

Alle nennenswerten Änderungen an diesem Projekt werden in dieser Datei dokumentiert.

## [v0.4.0] - Unreleased

### 💅 UI & Design
- **Info-Anzeige:** Der berechnete Zeitverlust für den Umweg wird jetzt direkt unter den Spritpreisen angezeigt (z.B. "2 Min Umweg").
- **Footer:** Ein dezenter "made with <3 4 u" Hinweis wurde hinzugefügt.

## [v0.4.0] - Unreleased

## [v0.3.0] - 2026-01-27

### 🚀 Neue Features

#### Intelligente Tank-Infos
- **Umweg-Rechner:** Die App zeigt nun an, wie viel Zeit der Umweg zur günstigsten Tankstelle kostet (z.B. "Du brauchst ca. 6 Min. für den Umweg, sparst aber bares Geld!").
- **Südroute Anzeige:** Die Fahrzeit-Berechnung für die Südroute (A39/A7) wurde präzisiert (Wegpunkt: Hildesheim).
- **Fokus auf Stabilität:** Um API-Fehler zu vermeiden, nutzen wir eine robuste Single-Point-Suche mit **10 km Radius**.
- **Navigation zur günstigsten Tankstelle:** Klickbare Empfehlung mit direkter Google Maps Route.
- **Backend Upgrade:** Robustere API-Anbindung (User-Agent, Fehlerbehandlung).

#### Dynamische Karten-Vorschau
- **Auto-Zoom:** Sobald eine günstige Tankstelle gefunden wird, zoomt die Karte automatisch auf deren Standort (Level 13).
- **Visueller Marker:** Ein roter Pin markiert die genaue Lage der Station auf der Karte.
- **Smart Fallback:** Ohne Daten bleibt die Karte in der gewohnten Übersicht zwischen Hannover und Braunschweig.

### 🐛 Bug Fixes
- **Fehlerbehandlung:** Ein Fehler, bei dem API-Probleme verschwiegen wurden, wurde behoben. Jetzt erscheint eine klare Fehlermeldung.
- **npm Scripts:** Syntaxfehler und Duplikate in der `package.json` wurden korrigiert.

### 🛠 Technik & Infrastruktur
- **Automatisierte Tests:** E2E-Tests mit Playwright eingerichtet.
- **Visual Regression:** Pixelgenaue Design-Prüfung bei jedem Update.
- **CI/CD:** GitHub Actions Pipeline konfiguriert (auf `macos-latest` für Konsistenz).
