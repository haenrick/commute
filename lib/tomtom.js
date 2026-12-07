// TomTom Traffic Incident Details API v5 -> Meldungen für die Pendelstrecke.
// Doku: https://developer.tomtom.com/traffic-api/documentation/traffic-incidents/incident-details
//
// Ergänzt die Autobahn GmbH dort, wo deren API nichts weiß: Unfälle und Staus
// am Hannoverschen Ende (Weidetor, Messeschnellweg/B6, Bothfeld) und als
// zweite Quelle auf der Autobahn.
const { SEGMENTS } = require('./autobahn');

const URL_BASE = 'https://api.tomtom.com/traffic/services/5/incidentDetails';
// Hannover-Buchholz/Weidetor bis Braunschweig-Weststadt, mit etwas Rand.
const BBOX = '9.70,52.24,10.56,52.45';
const FIELDS = '{incidents{type,geometry{type,coordinates},properties{iconCategory,magnitudeOfDelay,' +
  'events{description,code,iconCategory},from,to,length,delay,roadNumbers}}}';

// Hannoversches Ende abseits der Autobahn (Weidetor, B6/Messeschnellweg,
// Bothfeld): Meldungen dort zählen in beiden Richtungen.
const CITY_END = { south: 52.37, north: 52.43, west: 9.72, east: 9.83 };

// iconCategory laut v5-Doku
const CATEGORIES = {
  1: { icon: '💥', label: 'Unfall', always: true },
  6: { icon: '🐌', label: 'Stau' },
  7: { icon: '🚧', label: 'Fahrstreifen gesperrt' },
  8: { icon: '⛔', label: 'Sperrung', always: true },
  9: { icon: '🚧', label: 'Baustelle' },
  14: { icon: '🚗', label: 'Pannenfahrzeug', always: true },
  3: { icon: '⚠️', label: 'Gefahr', always: true },
  5: { icon: '🧊', label: 'Glätte', always: true },
};
// magnitudeOfDelay: 0 unbekannt, 1 gering, 2 mittel, 3 stark, 4 gesperrt
const MIN_MAGNITUDE = 2;

function buildUrl(key) {
  const params = new URLSearchParams({
    key, bbox: BBOX, fields: FIELDS, language: 'de-DE', timeValidityFilter: 'present',
  });
  return `${URL_BASE}?${params}`;
}

const inBox = ([lng, lat], b) => lat >= b.south && lat <= b.north && lng >= b.west && lng <= b.east;

// TomTom-Koordinaten sind [lng, lat]; LineStrings laufen in Fahrtrichtung.
function coordsOf(geometry) {
  if (!geometry || !Array.isArray(geometry.coordinates)) return [];
  return geometry.type === 'Point' ? [geometry.coordinates] : geometry.coordinates;
}

function onRoute(coords, eastbound) {
  if (coords.length === 0) return false;
  if (coords.some(c => inBox(c, CITY_END))) return true;

  const [lng1, lat1] = coords[0];
  const [lng2, lat2] = coords[coords.length - 1];
  const dLat = lat2 - lat1;
  const dLng = (lng2 - lng1) * Math.cos(52.3 * Math.PI / 180);
  const tiny = Math.hypot(dLat, dLng) < 0.0003;
  const axis = Math.abs(dLng) >= Math.abs(dLat) ? 'lng' : 'lat';

  return SEGMENTS.some(seg => {
    const b = seg.box;
    if (!coords.some(([lng, lat]) => lat >= b.south && lat <= b.north && lng >= b.west && lng <= b.east)) return false;
    if (tiny || eastbound === null) return true;
    if (axis !== seg.axis) return false;
    return Math.sign(axis === 'lng' ? dLng : dLat) === (eastbound ? seg.hbs : -seg.hbs);
  });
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
    if (!cat.always && !(p.magnitudeOfDelay >= MIN_MAGNITUDE)) continue;
    if (!onRoute(coordsOf(inc.geometry), eastbound)) continue;

    const roads = (p.roadNumbers || []).join('/');
    const where = [p.from, p.to].filter(Boolean).join(' → ');
    const event = (p.events || []).map(e => e.description).filter(Boolean)[0];
    const delay = p.delay > 60 ? ` (+${Math.round(p.delay / 60)} Min.)` : '';
    const title = roads ? `${cat.label} ${roads}` : cat.label;
    const desc = `${[where, event].filter(Boolean).join(': ')}${delay}` || cat.label;

    const id = `${title}|${desc}`;
    if (seen.has(id)) continue;
    seen.add(id);
    reports.push({ source: 'TomTom', icon: cat.icon, title, desc });
  }
  return reports;
}

module.exports = { buildUrl, toReports, BBOX };
