// Tankstellen-Auswahl für die Pendelstrecke (Tankerkönig-Liste -> günstigste
// offene Station je Sorte, nur nah an der Strecke).
const { nearest } = require('./route');

// Suchpunkt je Richtung: dort, wo man auf dem Weg tanken würde.
const SEARCH = {
  'H-BS': { lat: 52.37, lng: 9.97, label: 'Lehrte' },
  'BS-H': { lat: 52.26, lng: 10.51, label: 'Braunschweig' },
};
const RADIUS_KM = 10;

// Höchstabstand zur Strecke. Lehrte und Braunschweig-Zentrum liegen bei
// knapp 1,8 km, Salzgitter und Wolfenbüttel bei 9 bis 11 km.
const MAX_ROUTE_KM = 2.5;
// Umweg-Schätzung: hin und zurück, im Schnitt 40 km/h abseits der Autobahn.
const DETOUR_KMH = 40;

function price(v) {
  const n = typeof v === 'number' ? v : parseFloat(v);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function detourMinutes(routeKm) {
  return Math.ceil((routeKm * 2) / DETOUR_KMH * 60);
}

// Stationen, die offen sind und nah genug an der Strecke liegen,
// mit Abstand zur Strecke in km.
function candidates(stations) {
  const seen = new Set();
  const out = [];
  for (const s of stations || []) {
    if (!s || seen.has(s.id)) continue;
    seen.add(s.id);
    if (s.isOpen !== true) continue;
    if (!Number.isFinite(s.lat) || !Number.isFinite(s.lng)) continue;
    const routeKm = nearest([s.lng, s.lat]).dist / 1000;
    if (routeKm > MAX_ROUTE_KM) continue;
    out.push({ s, routeKm });
  }
  return out;
}

function cheapest(list, fuel) {
  let best = null;
  for (const c of list) {
    const p = price(c.s[fuel]);
    if (p === null) continue;
    // Gleicher Preis: die Station näher an der Strecke
    if (!best || p < best.price || (p === best.price && c.routeKm < best.routeKm)) {
      best = { ...c, price: p };
    }
  }
  if (!best) return null;
  const { s } = best;
  return {
    name: [s.brand || s.name, s.place].filter(Boolean).join(' ').trim(),
    price: best.price,
    lat: s.lat,
    lng: s.lng,
    detourMin: detourMinutes(best.routeKm),
  };
}

// Ergebnis für die App: je Sorte die günstigste Station oder null.
function pick(stations) {
  const list = candidates(stations);
  const diesel = cheapest(list, 'diesel');
  const e10 = cheapest(list, 'e10');
  let note = '';
  if (!diesel && !e10) {
    note = list.length === 0
      ? 'Gerade keine offene Tankstelle an der Strecke.'
      : 'Gerade keine Preise an der Strecke gemeldet.';
  }
  return { diesel, e10, note };
}

module.exports = { SEARCH, RADIUS_KM, MAX_ROUTE_KM, pick, candidates, detourMinutes };
