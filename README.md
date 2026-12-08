# CommuteSync

Pendler-Dashboard Hannover ⇄ Braunschweig: Fahrzeit A2 mit Alternativen (B65, A7/A39), Meldungen auf der Strecke,
günstigste Tankstelle an der Strecke und Wetter. Live: https://commutesynch.netlify.app (als Homescreen-App fürs iPhone).

## Aufbau

| Ordner / Datei | Inhalt |
| --- | --- |
| `public/` | Alles, was Netlify veröffentlicht: `index.html`, `app.js` (Alpine-Komponente), Icons, Manifest, `_headers` |
| `src/app.css` | Tailwind-Quelle; wird zu `public/app.css` gebaut |
| `netlify/functions/` | `get-fuel` (Tankerkönig), `get-meldungen` (Autobahn GmbH + TomTom) |
| `lib/` | Logik der Functions (Strecke, Auswahl, Zusammenführen) mit Unit-Tests |
| `tests/` | Playwright-Tests der Oberfläche (alle externen Dienste nachgebaut) |
| `netlify.toml` | Build-Befehl, Publish-Ordner `public/`, Functions-Ordner |

`public/app.css` und `public/alpine.min.js` entstehen mit `npm run build` und stehen nicht im Repo.
Alpine und Tailwind (v3) haben feste Versionen in `package.json`.

## Entwickeln

```bash
npm ci
npm run build        # CSS + Alpine nach public/
npm run test:unit    # Unit-Tests (lib/)
npm test             # Playwright; baut vorher selbst und startet einen Server auf :8081
```

Bei jeder Änderung die Version an drei Stellen mitziehen: `package.json`, `version` in `public/app.js`,
neuester Eintrag in `CHANGELOG.md` (ein Unit-Test prüft das).

## Deploy

- Netlify baut `main` von GitHub (`haenrick/commute`) automatisch; Pull Requests bekommen eine Deploy-Preview.
- Umgebungsvariablen in Netlify: `TK_API_KEY` (Tankerkönig), `TOMTOM_API_KEY` (TomTom).
- Der Google-Key steht in `public/index.html` und `public/app.js`. Er ist in der Google Cloud Console auf die
  Live-Domain, drei APIs und Tageslimits beschränkt; Previews bekommen deshalb keine Fahrzeiten.
- Sicherheits-Header (CSP, Referrer-Policy, nosniff) stehen in `public/_headers`. Ein neuer externer Dienst muss
  dort in die CSP, sonst blockiert ihn der Browser (`tests/csp.spec.ts` fällt dann um).
