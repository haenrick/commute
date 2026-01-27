# Changelog

Alle nennenswerten Änderungen an diesem Projekt werden in dieser Datei dokumentiert.

## [v0.3.0] - 2026-01-27

### 🚀 Neue Features

#### Navigation zur günstigsten Tankstelle
- **Klickbare Empfehlung:** Der Name der günstigsten Tankstelle ist nun ein direkter Link.
- **Google Maps Integration:** Ein Klick öffnet sofort die Route (Navigation) zur exakten Position der Tankstelle.
- **Backend Upgrade:** Die API liefert nun exakte Geokoordinaten (`lat`/`lng`) statt nur Adressen.

#### A2 Korridor Scan (Intelligente Suche)
- **Mehrfach-Suche:** Statt nur an einem Ort sucht die App nun an 4 strategischen Punkten entlang der Route (Hannover City, Lehrte, Peine, Braunschweig).
- **Parallele Abfrage:** Alle Punkte werden gleichzeitig abgefragt, um Wartezeiten zu minimieren.
- **Bester Preis:** Aus knapp 100 möglichen Tankstellen wird automatisch die günstigste herausgefiltert.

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
