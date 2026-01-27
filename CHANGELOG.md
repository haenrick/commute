# Changelog

Alle nennenswerten Änderungen an diesem Projekt werden in dieser Datei dokumentiert.

## [v0.3.0] - 2026-01-27

### 🚀 Neue Features

#### Intelligente Tank-Infos
- **Umweg-Rechner:** Die App zeigt nun an, wie viel Zeit der Umweg zur günstigsten Tankstelle kostet (z.B. "Du brauchst ca. 6 Min. für den Umweg, sparst aber bares Geld!").
- **Südroute Optimierung:** Für die Rückfahrt (BS -> H) wird nun intelligent im Raum Hildesheim gesucht, um die A39/A7 Route optimal abzudecken.
- **Fokus auf Stabilität:** Um API-Fehler zu vermeiden, nutzen wir wieder die bewährte Single-Point-Suche (statt Korridor-Scan), aber mit intelligenterer Datenaufbereitung (Umweg-Info).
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
