// Die Pendelstrecke als Linie durch die Anschlussstellen (OpenStreetMap),
// in Fahrtrichtung Hannover -> Braunschweig. Punkte: [lng, lat].
const ROUTE_LINE = [
  [9.7932, 52.3941], // Weidetor (Messeschnellweg)
  [9.8181, 52.4054], // Hannover-Misburg (A37)
  [9.8391, 52.4100], // Kreuz Hannover-Buchholz (A37)
  [9.8550, 52.4120], // Kreuz Hannover-Buchholz (A2)
  [9.8983, 52.3972], // Kreuz Hannover-Ost
  [9.9623, 52.3903], // Lehrte
  [10.0221, 52.3820], // Lehrte-Ost
  [10.1193, 52.3636], // Hämelerwald
  [10.1604, 52.3602], // Rastplatz Röhrse
  [10.2314, 52.3379], // Peine
  [10.2684, 52.3364], // Peine-Ost
  [10.3569, 52.3397], // Zweidorfer Holz
  [10.4220, 52.3349], // Braunschweig-Watenbüttel
  [10.4699, 52.3258], // Braunschweig-Hafen
  [10.5187, 52.3147], // Kreuz Braunschweig-Nord
  [10.5102, 52.3062], // Braunschweig-Hansestraße (A391)
  [10.4911, 52.2825], // Kreuz Braunschweig-Ölper
  [10.4918, 52.2724], // Braunschweig-Lehndorf
  [10.4953, 52.2532], // Braunschweig-Weststadt
];

const R = 6371000;
const COS_LAT = Math.cos(52.35 * Math.PI / 180);
// [lng, lat] -> Meter in lokaler Projektion (für einige 100 km genau genug)
const xy = ([lng, lat]) => [lng * Math.PI / 180 * R * COS_LAT, lat * Math.PI / 180 * R];

let offset = 0; // Meter ab Weidetor bis zum Anfang des Abschnitts
const SEGMENTS = ROUTE_LINE.slice(0, -1).map((a, i) => {
  const [ax, ay] = xy(a);
  const [bx, by] = xy(ROUTE_LINE[i + 1]);
  const len = Math.hypot(bx - ax, by - ay);
  const seg = { ax, ay, dx: (bx - ax) / len, dy: (by - ay) / len, len, start: offset };
  offset += len;
  return seg;
});
const ROUTE_KM = offset / 1000;

// Abstand eines Punkts zur Strecke (m), Richtung des nächsten Abschnitts
// (Einheitsvektor in Richtung H -> BS) und Streckenkilometer ab Weidetor.
function nearest(point) {
  const [px, py] = xy(point);
  let best = { dist: Infinity, dir: [0, 0], km: 0 };
  for (const s of SEGMENTS) {
    const t = Math.max(0, Math.min(s.len, (px - s.ax) * s.dx + (py - s.ay) * s.dy));
    const dist = Math.hypot(px - (s.ax + t * s.dx), py - (s.ay + t * s.dy));
    if (dist < best.dist) best = { dist, dir: [s.dx, s.dy], km: (s.start + t) / 1000 };
  }
  return best;
}

// Höchstabstand eines Geometriepunkts zur Linie, damit er für den Abschnitt
// zählt (die Linie verbindet nur die Anschlussstellen).
const SPAN_NEAR_M = 1000;
// Punktmeldungen bekommen einen Abschnitt dieser Länge um den Punkt.
const MIN_SPAN_KM = 1;

// Abschnitt einer Meldung auf der Strecke: { from, to } in km ab Weidetor
// (from <= to, unabhängig von der Fahrtrichtung), oder null, wenn kein
// Punkt nah genug an der Strecke liegt. coords: [[lng, lat], …]
function spanOf(coords) {
  const kms = coords.map(nearest).filter(h => h.dist <= SPAN_NEAR_M).map(h => h.km);
  if (kms.length === 0) return null;
  let from = Math.min(...kms);
  let to = Math.max(...kms);
  if (to - from < MIN_SPAN_KM) {
    const mid = (from + to) / 2;
    from = mid - MIN_SPAN_KM / 2;
    to = mid + MIN_SPAN_KM / 2;
  }
  const r = v => Math.round(v * 100) / 100;
  return { from: r(Math.max(0, from)), to: r(Math.min(ROUTE_KM, to)) };
}

// Richtung einer Linie [[lng, lat], …] als Einheitsvektor, oder null für Punkte.
function heading(coords) {
  if (coords.length < 2) return null;
  const [ax, ay] = xy(coords[0]);
  const [bx, by] = xy(coords[coords.length - 1]);
  const len = Math.hypot(bx - ax, by - ay);
  return len < 30 ? null : [(bx - ax) / len, (by - ay) / len];
}

module.exports = { ROUTE_LINE, ROUTE_KM, nearest, heading, spanOf };
