# Changelog

Alle nennenswerten Änderungen an diesem Projekt werden in dieser Datei dokumentiert.


## [v0.5.1] - unveröffentlicht

### 🌦️ Wetter
- **Eigene Zeichen je Wetterlage** statt Regen für alles ab Code 4: 🌤️ überwiegend klar, ☁️ bedeckt, 🌫️ Nebel, 🌦️ Niesel, 🌧️ Regen/Schauer, 🧊 gefrierender Regen (Glatteis), 🌨️ Schnee, ⛈️ Gewitter. Grundlage ist die WMO-Code-Tabelle aus der Open-Meteo-Doku. Beim Antippen bzw. für Screenreader steht die Beschreibung dabei („Nebel mit Reif – Glättegefahr“).

### 🛣️ Routen
- **Die schnellere Alternative steht oben:** B65 und A7/A39 sind nach Fahrzeit sortiert; vorher stand die B65 immer zuerst.

## [v0.5.0] - 2026-12-08

### 🛡️ Nur noch die App öffentlich
- **Netlify veröffentlicht nur `public/`:** Bisher war der ganze Repo-Ordner abrufbar (`package.json`, CHANGELOG, README, Function-Code, Tests, Fixtures, die alte `indexv1.html`). `indexv1.html` ist gelöscht.
- **Sicherheits-Header:** Content-Security-Policy (nur die Dienste, die die App nutzt), Referrer-Policy und `nosniff`. Kein Inline-Skript mehr; die App-Logik steht in `public/app.js`.
- **Keine Bibliotheken mehr von CDNs:** Alpine (fest 3.17.6) und das CSS werden von der eigenen Seite geladen. Vorher kam Alpine als „irgendeine 3.x“ von jsDelivr und Tailwind als Play-CDN, das das CSS erst im Browser erzeugt.

### ⚡ Schneller
- Tailwind wird beim Deploy zu einer 12-KB-CSS-Datei gebaut, statt im Browser. Favicon von 863 KB auf 4 KB verkleinert.
- Gemessen im iPhone-Format mit leerem Cache (Median aus 5 Läufen): erstes Bild nach ~440 ms statt ~800 ms.

### 🧰 Technik
- `netlify.toml` mit Build-Befehl (`npm run build`), Publish- und Functions-Ordner; vorher nur in der Netlify-Oberfläche (leer).
- Neue Tests: `lib/deploy.test.js` (was veröffentlicht wird, Header, feste Versionen) und `tests/csp.spec.ts` (App läuft unter der echten CSP ohne Verstöße).
- `axios` entfernt (ungenutzt). README auf Deutsch und aktuellem Stand.

## [v0.4.4] - 2026-12-08

### ⛽ Tanken: richtige Station, richtiger Preis
- **Nur Stationen an der Strecke:** Empfohlen wird nur, was höchstens 2,5 km neben der Pendelstrecke liegt. Vorher konnte eine billige Station in Salzgitter (fast 10 km abseits, gegen die Fahrtrichtung) gewinnen.
- **Nur offene Stationen:** Geschlossene zählen nicht mehr als günstigste (vorher „(Zu) …“ als Empfehlung).
- **E10 und Diesel getrennt:** Jede Sorte zeigt ihre eigene günstigste Station mit Navi-Link. Vorher kam der E10-Preis immer von der Station mit dem billigsten Diesel.
- **Preis wie an der Zapfsäule:** 1,92⁹ € statt 1.93 €; 1,999 wird nicht mehr zu 2,00 aufgerundet.
- **Umweg in Minuten** je Station („direkt an der Strecke“ oder „ca. 6 Min. Umweg“), aus dem Abstand zur Strecke. Der nie angezeigte Text „sparst aber bares Geld“ ist weg.
- **Karte** zeigt beide Stationen (D und E), oder eine, wenn es dieselbe ist.
- **Klare Hinweise** statt „Keine Stationen gefunden (…)“: keine offene Station an der Strecke, keine Preise gemeldet oder Tankerkönig nicht erreichbar.

### 🛣️ Routenvergleich fair
- **Alle Routen mit aktueller Verkehrslage:** Vorher zählte der Verkehr nur bei der A2; B65 und Südumweg wurden ohne Verkehr gerechnet und wirkten je nach Lage zu gut oder zu schlecht.
- **Südumweg über A7 und A39** statt durch Hildesheim-Mitte: Wegpunkt auf der A39 kurz hinter dem Dreieck Salzgitter, je Richtung auf der eigenen Fahrbahn. Gemessen (8.12.): 86 km und ~59 min statt 103 km und 85 min – der Umweg war rund 25 Min. zu lang angesetzt und wurde bei A2-Stau zu spät empfohlen. Anzeige jetzt „Südumweg A7/A39“.

### 🚦 Meldungen
- **Leichte Staus nicht mehr rot:** Staus unter 5 Min. Verzögerung erscheinen gelb, nach den akuten, und lösen keinen roten Punkt aus (vorher z. B. „Stau +2 Min.“ rot als akut). Meldet TomTom am selben Ort einen größeren Stau, wird die Meldung wieder rot.
- **TomTom-Meldungen mit Abzeichen** „Jetzt“ bzw. „Dauer“ wie die der Autobahn GmbH.
- **Autobahn GmbH teilweise nutzen:** Fällt eine der 9 Abfragen (3 Autobahnen × 3 Arten) aus, kommen die anderen trotzdem, mit dem Hinweis „gerade unvollständig“. Vorher fiel dann die ganze Quelle aus.
- **Zeitlimits:** 5 s je Autobahn-Abfrage (jetzt parallel), 8 s für TomTom und Tankerkönig. Eine hängende API hält die App nicht mehr auf.

### 🧰 Technik
- Neuer UI-Test `tests/routen.spec.ts` mit nachgebautem Google-Skript: alle 4 Abfragen mit Verkehr, Wegpunkt auf der richtigen Fahrbahn, Empfehlung bei A2-Stau.
- Auswahl in `lib/fuel.js` mit Unit-Tests; `get-fuel` ist nur noch der Abruf (mit 8-s-Timeout) und liefert `{ diesel, e10, note }` je mit Name, Preis, Koordinaten und Umweg.

## [v0.4.3] - 2026-12-08

### 🔀 Meldungen zusammengeführt
- **Keine Doppelungen mehr:** Meldet die Autobahn GmbH und TomTom dasselbe Ereignis, erscheint es als eine Karte mit beiden Quellen. Grundlage ist die Autobahn GmbH (Anschlussstellen, Zeitfenster), darunter stehen die TomTom-Ergänzungen vollständig (z. B. Live-Verzögerung, Fahrstreifensperrung als Ursache).
- **Abgleich über den Ort, nicht den Text** (`lib/merge.js`): Jede Meldung bekommt einen Abschnitt in km ab Weidetor (`spanOf` in `lib/route.js`). Zusammengeführt wird nur bei passender Art (gleiche Art oder Stau an Baustelle/Sperrung), höchstens 1 km Abstand und wenn die Autobahn-Meldung jetzt gilt (eine Nachtbaustelle ab 20 Uhr erklärt keinen Stau um 17 Uhr).
- **Nichts geht verloren:** Was nicht eindeutig passt, bleibt eine eigene Meldung; Unfälle, Pannen und Glätte immer.
- **Live-Stau an einer Dauerbaustelle** macht diese akut (rot statt eingeklappt).
- **Reihenfolge:** dringlich zuerst, dann entlang der Strecke in Fahrtrichtung.

### 🛡️ Robuster und sicherer (aus dem Review)
- **App funktioniert auch ohne Google:** Wetter, Sprit und Meldungen laden sofort; das Google-Skript lädt async. Kommt es nicht (Werbeblocker, schlechtes Netz), steht „Fahrzeiten gerade nicht verfügbar“ statt einer leeren App mit ewigem „Lädt …“.
- **Kein Mix der Richtungen mehr:** Antworten, die nach einem Richtungswechsel noch für die alte Richtung ankommen, werden verworfen; beim Umschalten werden die alten Fahrzeiten sofort ausgeblendet.
- **Regen-% für die richtige Stunde:** Open-Meteo wird in Europe/Berlin abgefragt (vorher GMT, also 1 bzw. im Sommer 2 Stunden verschoben).
- **Google-Abfragen:** die drei Vergleichsrouten parallel statt nacheinander; Fehler einer Route bringen die Anzeige nicht mehr zum Absturz.
- **Functions nehmen nur `dir=H-BS` oder `BS-H` an,** alles andere gibt 400 ohne Aufruf der externen APIs. Vorher erzeugte jeder Zufallswert einen eigenen CDN-Cache-Eintrag und einen Aufruf bei TomTom bzw. Tankerkönig.

### 🧰 Technik
- Neue Function `get-meldungen` holt beide Quellen parallel, führt zusammen und meldet je Quelle `ok`/`error`; ersetzt `get-autobahn` und `get-traffic`. Gecacht wird nur eine vollständige Antwort (3 Min.).
- Tests mit einer echten Lage vom 08.12.2026 (`lib/fixtures`) und einem nachgebauten Ausfall von TomTom.

## [v0.4.2] - unveröffentlicht

### 📱 Als App installierbar (PWA)
- **Web-App-Manifest** mit Name, Icons (192/512 px) und Vollbild-Modus: „Zum Startbildschirm hinzufügen“ legt CommuteSync wie eine App ab, auf Android auch per Installieren-Hinweis.
- Theme-Farbe und eigenes Touch-Icon (180 px) fürs iPhone; `_headers` liefert das Manifest als `application/manifest+json` aus.

### ✨ Verbesserungen
- **Keine falsche Entwarnung mehr:** Fällt TomTom oder die Autobahn GmbH aus, steht das gelb im Kasten „Auf deiner Strecke“. „Gerade nichts los“ erscheint nur noch, wenn beide Quellen geantwortet haben; antwortet nur eine, sagt der Text, von welcher die Entwarnung stammt.
- **„Stand HH:MM“ gut lesbar im Kopf;** älter als 15 Min. wird er gelb mit „veraltet“.
- **Hängende Quelle blockiert nichts mehr:** jede Abfrage hat höchstens 12 s, danach hört der 🔄-Knopf auf zu drehen und der Stand wird gesetzt (vorher drehte er endlos, wenn Google nicht antwortete).
- **Automatisch neu laden,** wenn die App nach mehr als 5 Min. wieder in den Vordergrund kommt (z. B. vom Startbildschirm).

## [v0.4.1] - unveröffentlicht

### ⚡️ Weniger Abfragen
- **Netlify-CDN-Cache für die Functions** (`lib/http.js`): Sprit und Autobahn 5 Min., TomTom 3 Min., je Fahrtrichtung getrennt; Fehler werden nie gecacht.
- **Browser:** Wetter wird beim Richtungswechsel nicht neu geladen (15 Min.), Google-Fahrzeiten je Richtung 2 Min. gespeichert. Der 🔄-Knopf holt alles frisch.

### 🐛 Bug Fixes
- **Doppelte Abfragen beim Laden:** `init()` lief zweimal (Alpine ruft es automatisch auf, zusätzlich `x-init`), dadurch gingen alle Abfragen inkl. vier Google-Abfragen doppelt raus.
- **Sprit:** Stationen ohne Dieselpreis führten zu einem Absturz (`data` nicht definiert) statt zum Hinweis „Keine Diesel-Preise“.

## [v0.4.0] - unveröffentlicht

### 🚧 Autobahn-Hinweise
- **Neuer Kasten „A2 Baustellen & Sperrungen“** für die gewählte Fahrtrichtung, Daten von verkehr.autobahn.de (Die Autobahn GmbH, ohne Key).
- **Dringliches zuerst:** laufende Baustellen/Staus rot, alles in den nächsten 12 Stunden gelb, z. B. „Wenn du heute Abend noch nach Braunschweig fahren möchtest, beachte die Nachtbaustelle zwischen Lehrte-Ost und Hämelerwald von 20 bis 24 Uhr“.
- „Nächste 7 Tage“ und „Dauerbaustellen“ einklappbar.
- Neue Function `get-autobahn`, Logik in `lib/autobahn.js`, Unit-Tests mit `npm run test:unit`.
- **Nur was auf der Strecke liegt:** Eine Meldung zählt, wenn ihr Mittelpunkt auf der Strecke liegt; lange Abschnitte, die nur hineinragen (z. B. Godshorn – Hannover-Ost), fallen weg.
- **Strecke:** Braunschweig-Weststadt – A391 – Kreuz Braunschweig-Nord – A2 – Kreuz Hannover-Buchholz – A37 bis Weidetorkreisel; Anschlussstellen-Meldungen nur an der Auffahrt Weststadt und an den Kreuz-Rampen der Strecke.

### 💅 UI & Design
- **Navigation:** Buttons „Google Maps“ und „Waze“ starten die Route zum Ziel der gewählten Richtung; Fußzeile „made with ❤️ 4 u · v0.4.0“ mit aktueller Version.
- **Klarere Gliederung in Kästen:** Wetter (Temperatur und Regen zusammen), Fahrtzeit (statt „A2 Fahrzeit“), „Auf deiner Strecke“ (Autobahn GmbH und TomTom-Verkehrsfunk zusammen), Tanken (Station, Preise, Karte).

### 🛠 Technik
- **CI:** läuft jetzt im offiziellen Playwright-Container auf Linux (auf macOS-Runnern hing die Browser-Installation, der Workflow lief nie durch), inkl. Unit-Tests; Vergleichsbilder für macOS (lokal) und Linux (CI).

### 🐛 Bug Fixes
- **Verkehrsfunk:** Die alte Quelle `traffic.autobahn.de` existiert nicht mehr und wurde entfernt (lieferte nur noch stille Fehler).
- **TomTom auf API v5 umgebaut:** Die alte Auswertung las Felder (`type`, `details.head`), die es in v5 nicht gibt, daher kam nie eine Meldung an. Jetzt: `properties.iconCategory`, `magnitudeOfDelay`, `events`, `from`/`to`, `delay`; nur Meldungen auf A2/E30, A37, A391, B3 (Messeschnellweg) und B6, höchstens 400 m von der Streckenlinie (`lib/route.js`, Weidetor bis Braunschweig-Weststadt) und in Fahrtrichtung; Unfälle, Staus und Sperrungen oben, Baustellen/Fahrstreifensperrungen ohne Verzögerung unter „Weitere“. Logik in `lib/tomtom.js` mit Tests.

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
