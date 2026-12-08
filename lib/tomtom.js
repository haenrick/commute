// TomTom Traffic Incident Details API v5 -> Meldungen für die Pendelstrecke.
// Doku: https://developer.tomtom.com/traffic-api/documentation/traffic-incidents/incident-details
//
// Zweite Quelle neben der Autobahn GmbH: Unfälle, Staus und Sperrungen auf
// der Strecke selbst, auch auf dem Messeschnellweg bis zum Weidetor.
const { nearest, heading, spanOf } = require('./route');

const URL_BASE = 'https://api.tomtom.com/traffic/services/5/incidentDetails';
// Weidetor bis Braunschweig-Weststadt, mit etwas Rand.
const BBOX = '9.75,52.24,10.56,52.43';
const FIELDS = '{incidents{type,geometry{type,coordinates},properties{iconCategory,magnitudeOfDelay,' +
  'events{description,code,iconCategory},from,to,length,delay,roadNumbers}}}';

// Nur Meldungen auf diesen Straßen (Messeschnellweg = B3/A37).
const ROADS = new Set(['A2', 'E30', 'A37', 'A391', 'B3', 'B6']);
// Höchstabstand zur Streckenlinie; die Linie läuft durch die Anschlussstellen
// und weicht zwischen ihnen etwas von der Fahrbahn ab.
const MAX_DIST_M = 400;
// Mindest-Übereinstimmung der Richtung (cos 50°): Querstraßen fallen weg.
const MIN_ALIGN = 0.64;

// iconCategory laut v5-Doku. group: Art für das Zusammenführen mit der
// Autobahn GmbH (lib/merge.js); ohne group bleibt die Meldung immer eigenständig.
const CATEGORIES = {
  1: { icon: '💥', label: 'Unfall', always: true },
  6: { icon: '🐌', label: 'Stau', group: 'jam' },
  7: { icon: '🚧', label: 'Fahrstreifen gesperrt', ongoing: true, group: 'works' },
  8: { icon: '⛔', label: 'Sperrung', always: true, group: 'closure' },
  9: { icon: '🚧', label: 'Baustelle', ongoing: true, group: 'works' },
  14: { icon: '🚗', label: 'Pannenfahrzeug', always: true },
  3: { icon: '⚠️', label: 'Gefahr', always: true },
  5: { icon: '🧊', label: 'Glätte', always: true },
};
// magnitudeOfDelay: 0 unbekannt, 1 gering, 2 mittel, 3 stark, 4 gesperrt
const MIN_MAGNITUDE = 2;
// Staus mit weniger Verzögerung (Minuten) gelten als leicht (gelb statt rot).
const MINOR_DELAY_MIN = 5;

function buildUrl(key) {
  const params = new URLSearchParams({
    key, bbox: BBOX, fields: FIELDS, language: 'de-DE', timeValidityFilter: 'present',
  });
  return `${URL_BASE}?${params}`;
}

// TomTom-Koordinaten sind [lng, lat]; LineStrings laufen in Fahrtrichtung.
function coordsOf(geometry) {
  if (!geometry || !Array.isArray(geometry.coordinates)) return [];
  return geometry.type === 'Point' ? [geometry.coordinates] : geometry.coordinates;
}

// Liegt der Vorfall auf der Strecke und (falls gewünscht) in Fahrtrichtung?
// eastbound: true = H -> BS, false = BS -> H, null = egal
function onRoute(coords, eastbound) {
  if (coords.length === 0) return false;
  // Mittelpunkt muss nah an der Strecke liegen (lange Abschnitte, die nur
  // hineinragen, zählen nicht).
  const mid = coords.length === 2
    ? [(coords[0][0] + coords[1][0]) / 2, (coords[0][1] + coords[1][1]) / 2]
    : coords[Math.floor(coords.length / 2)];
  const hit = nearest(mid);
  if (hit.dist > MAX_DIST_M) return false;

  const h = heading(coords);
  if (!h) return true; // Punktmeldung: Richtung unbekannt
  const align = h[0] * hit.dir[0] + h[1] * hit.dir[1];
  if (Math.abs(align) < MIN_ALIGN) return false; // kreuzt die Strecke
  return eastbound === null || (eastbound ? align > 0 : align < 0);
}

// json: Antwort der API; dir: 'H-BS' | 'BS-H' | null (beide Richtungen)
function toReports(json, dir = null) {
  const eastbound = dir === 'H-BS' ? true : dir === 'BS-H' ? false : null;
  const reports = [];
  const seen = new Set();

  for (const inc of (json && json.incidents) || []) {
    const p = inc.properties || {};
    const cat = CATEGORIES[p.iconCategory];
    if (!cat) continue;
    const delaying = p.magnitudeOfDelay >= MIN_MAGNITUDE;
    // Baustellen/Fahrstreifensperrungen ohne nennenswerte Verzögerung: als
    // Hintergrund ("ongoing") statt als akute Meldung.
    const level = cat.always || delaying ? 'now' : cat.ongoing ? 'ongoing' : null;
    if (!level) continue;
    if (!(p.roadNumbers || []).some(r => ROADS.has(r))) continue;
    const coords = coordsOf(inc.geometry);
    if (!onRoute(coords, eastbound)) continue;

    const roads = (p.roadNumbers || []).join('/');
    const where = [p.from, p.to].filter(Boolean).join(' → ');
    const event = (p.events || []).map(e => e.description).filter(Boolean)[0];
    const delay = p.delay > 60 ? ` (+${Math.round(p.delay / 60)} Min.)` : '';
    const title = roads ? `${cat.label} ${roads}` : cat.label;
    const desc = `${[where, event].filter(Boolean).join(': ')}${delay}` || cat.label;

    const id = `${title}|${desc}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const delayMin = p.delay > 0 ? Math.round(p.delay / 60) : null;
    const minor = cat.group === 'jam' && delayMin !== null && delayMin < MINOR_DELAY_MIN;
    reports.push({ source: 'TomTom', level, icon: cat.icon, title, desc, group: cat.group || null, span: spanOf(coords), delayMin, minor });
  }
  return reports;
}

module.exports = { buildUrl, toReports, BBOX };
