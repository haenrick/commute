// Autobahn-Hinweise für die Pendelstrecke Hannover <-> Braunschweig.
//
// Datenquelle: https://verkehr.autobahn.de/o/autobahn (Die Autobahn GmbH des
// Bundes, ohne API-Key). Die Zeitfenster der Baustellen stehen dort nur als
// Freitext in `description`; dieses Modul liest sie aus, filtert auf den
// Streckenabschnitt und die Fahrtrichtung und formuliert kurze Hinweise.
//
// Keine Abhängigkeiten, damit es in der Netlify Function und in
// `node --test` gleichermaßen läuft.

const { spanOf } = require('./route');

const ZONE = 'Europe/Berlin';
const BASE_URL = 'https://verkehr.autobahn.de/o/autobahn';
const TYPES = ['roadworks', 'closure', 'warning'];

// Pendelstrecke (Koordinaten der Anschlussstellen aus OpenStreetMap):
//   Braunschweig-Weststadt -> A391 nordwärts -> Kreuz Braunschweig-Nord
//   -> A2 westwärts -> Kreuz Hannover-Buchholz -> A37 bis Weidetorkreisel
// `axis`/`hbs`: Richtung H->BS ist auf A37 und A2 ostwärts (+lng), auf der
// A391 südwärts (-lat). Die API kennt keine eigene A391; deren Meldungen
// stehen unter A2 oder A39.
const ROADS = ['A2', 'A39', 'A37'];
// `roads`: unter welcher Autobahn die API die Meldungen des Abschnitts führt.
const SEGMENTS = [
  { name: 'A37', roads: ['A37'], axis: 'lng', hbs: +1, box: { south: 52.395, north: 52.425, west: 9.78, east: 9.86 } },
  { name: 'A2', roads: ['A2'], axis: 'lng', hbs: +1, box: { south: 52.30, north: 52.45, west: 9.84, east: 10.525 } },
  { name: 'A391', roads: ['A2', 'A39'], axis: 'lat', hbs: -1, box: { south: 52.248, north: 52.33, west: 10.47, east: 10.535 } },
];
// Anschlussstellen-Meldungen ("aus Richtung …") zählen nur, wo du auf- oder
// abfährst bzw. am Kreuz die Autobahn wechselst.
const RAMP_ZONES = [
  { name: 'Braunschweig-Weststadt', box: { south: 52.245, north: 52.262, west: 10.48, east: 10.51 } },
  { name: 'Kreuz Braunschweig-Nord', box: { south: 52.305, north: 52.325, west: 10.50, east: 10.535 }, mustMention: /Hannover|\bFR H\b/ },
  { name: 'Kreuz Hannover-Buchholz', box: { south: 52.405, north: 52.425, west: 9.83, east: 9.865 }, mustMention: /A ?37|Messeschnellweg|Braunschweig|\bFR BS\b/ },
];

const SOON_MS = 12 * 3600e3;
const UPCOMING_MS = 7 * 24 * 3600e3;
const LEVELS = ['now', 'soon', 'upcoming', 'ongoing'];
// Staus mit weniger Verzögerung gelten als leicht (gelb statt rot).
const MINOR_DELAY_MIN = 5;

const WEEKDAYS = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
const SHORT_WEEKDAYS = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];

const DIRECTIONS = {
  'H-BS': { eastbound: true, destination: 'Braunschweig' },
  'BS-H': { eastbound: false, destination: 'Hannover' },
};

// ---------------------------------------------------------------------------
// Zeit in Europe/Berlin ohne Bibliothek

const partsFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: ZONE, hourCycle: 'h23',
  year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', weekday: 'short',
});
const WD = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

// Lokale Bestandteile eines Zeitpunkts in Berlin.
function berlinParts(date) {
  const p = Object.fromEntries(partsFormatter.formatToParts(date).map(x => [x.type, x.value]));
  return { year: +p.year, month: +p.month, day: +p.day, hour: +p.hour, minute: +p.minute, wday: WD[p.weekday] };
}

// Berliner Ortszeit -> Date. Stunden über 23 (z. B. "24:00") laufen in den
// Folgetag über.
function berlinTime(year, month, day, hour = 0, minute = 0) {
  const guess = Date.UTC(year, month - 1, day, hour, minute);
  // Offset an dieser Stelle bestimmen (zweimal, wegen Sommerzeitwechsel).
  let ts = guess;
  for (let i = 0; i < 2; i++) {
    const p = berlinParts(new Date(ts));
    const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
    ts = guess - (asUtc - ts);
  }
  return new Date(ts);
}

// Kalendertag (Berlin) als Zahl, zum Vergleichen von Tagen.
function dayNumber(date) {
  const p = berlinParts(date);
  return Math.round(Date.UTC(p.year, p.month - 1, p.day) / 86400e3);
}

// ---------------------------------------------------------------------------
// Zeitfenster aus dem Freitext
//
// Vorkommende Formate (alle 104 Autobahnen, Dez. 2026):
//   "09.12.26 von 08:00 bis 17:30 Uhr"
//   "18.12.26 18:00 bis zum 19.12.26 06:00 Uhr."
//   "25.08.26 00:00 Uhr bis zum 17.12.26 24:00 Uhr."
//   "Jeden Montag, Dienstag und Freitag zwischen dem 30.11.26 und dem 18.12.26 von 09:00 bis 16:00 Uhr."
//   "Jeden Tag zwischen dem 30.11.26 und dem 14.12.26 von 20:00 bis 00:00 Uhr."
//   "Beginn: 17.10.26 um 05:00 Uhr" + "Ende: 06.05.27 um 00:00 Uhr"
//   "Angespannte Verkehrslage, seit 07.12.2026, 18:00"
// Ein Ende vor oder gleich dem Beginn ("20:00 bis 00:00") liegt am Folgetag.

const D = String.raw`(\d{2})\.(\d{2})\.(\d{2}(?:\d{2})?)`;
const T = String.raw`(\d{1,2}):(\d{2})`;
const RE = {
  recurring: new RegExp(`Jeden (.+?) zwischen dem ${D} und dem ${D} von ${T} bis ${T}`),
  span: new RegExp(`${D},? ${T}(?: Uhr)? bis zum ${D},? ${T}`),
  sameDay: new RegExp(`${D} von ${T} bis ${T}`),
  begin: new RegExp(`Beginn: ${D} um ${T}`),
  end: new RegExp(`^Ende: ${D} um ${T}`),
  since: new RegExp(`seit ${D}, ${T}`),
};
const MAX_RECURRING = 400;

const year4 = y => (+y < 100 ? 2000 + +y : +y);
const at = (d, mo, y, h, mi) => berlinTime(year4(y), +mo, +d, +h, +mi);

function dailyWindow(y, mo, d, h1, m1, h2, m2) {
  const from = berlinTime(y, mo, d, +h1, +m1);
  let to = berlinTime(y, mo, d, +h2, +m2);
  if (to <= from) to = berlinTime(y, mo, d + 1, +h2, +m2);
  return { from, to };
}

function parseWindows(lines) {
  lines = (lines || []).map(l => String(l).trim());
  const found = [];

  for (const line of lines) {
    let m;
    if ((m = RE.recurring.exec(line))) {
      const [, days, d1, mo1, y1, d2, mo2, y2, h1, m1, h2, m2] = m;
      const allowed = days.trim() === 'Tag'
        ? [0, 1, 2, 3, 4, 5, 6]
        : WEEKDAYS.map((name, i) => (days.includes(name) ? i : -1)).filter(i => i >= 0);
      const first = Date.UTC(year4(y1), mo1 - 1, +d1);
      const last = Date.UTC(year4(y2), mo2 - 1, +d2);
      for (let t = first, n = 0; t <= last && n < MAX_RECURRING; t += 86400e3, n++) {
        const day = new Date(t);
        if (allowed.includes(day.getUTCDay())) {
          found.push(dailyWindow(day.getUTCFullYear(), day.getUTCMonth() + 1, day.getUTCDate(), h1, m1, h2, m2));
        }
      }
    } else if ((m = RE.span.exec(line))) {
      found.push({ from: at(...m.slice(1, 6)), to: at(...m.slice(6, 11)) });
    } else if ((m = RE.sameDay.exec(line))) {
      const [, d, mo, y, h1, m1, h2, m2] = m;
      found.push(dailyWindow(year4(y), +mo, +d, h1, m1, h2, m2));
    }
  }

  if (found.length === 0) {
    // Dauerbaustelle ("Beginn/Ende") oder Stau ("seit …", ohne Ende)
    const start = lines.map(l => RE.begin.exec(l) || RE.since.exec(l)).find(Boolean);
    if (start) {
      const finish = lines.map(l => RE.end.exec(l)).find(Boolean);
      found.push({ from: at(...start.slice(1, 6)), to: finish ? at(...finish.slice(1, 6)) : null });
    }
  }
  return found.sort((a, b) => a.from - b.from);
}

// ---------------------------------------------------------------------------
// Meldungen

function toEvent(type, data) {
  const coords = data.geometry && data.geometry.type === 'LineString' && Array.isArray(data.geometry.coordinates)
    ? data.geometry.coordinates.map(([lng, lat]) => [+lat, +lng])
    : data.coordinate ? [[+data.coordinate.lat, +data.coordinate.long]] : [];
  const description = (data.description || []).map(String);
  const detail = re => {
    for (const line of description) {
      const m = re.exec(line);
      if (m) return parseFloat(m[1]);
    }
    return null;
  };
  const displayType = String(data.display_type || '');
  let kind = 'roadworks';
  if (type === 'closure' || displayType.startsWith('CLOSURE')) kind = 'closure';
  else if (type === 'warning' || displayType === 'WARNING') kind = 'warning';
  else if (displayType === 'SHORT_TERM_ROADWORKS') kind = 'shortTerm';

  return {
    id: String(data.identifier || ''),
    road: data._road || 'A2', // von fetchRaw gesetzt
    kind,
    title: String(data.title || '').trim(),
    subtitle: String(data.subtitle || '').trim(),
    future: data.future === true,
    description,
    geometry: coords, // [[lat, lng], …] in Fahrtrichtung
    windows: parseWindows(description),
    lengthKm: detail(/Länge: ([\d.]+) km/),
    widthM: detail(/Durchfahrtsbreite: ([\d.]+) m/),
    speedLimit: detail(/Max\. (\d+) km\/h/),
    delayMinutes: parseInt(data.delayTimeValue, 10) || null,
    trafficType: data.abnormalTrafficType || null,
  };
}

const isRamp = e => e.subtitle.includes('(aus Richtung');

// "A2 | Lehrte-Ost - Hämelerwald" -> ["Lehrte-Ost", "Hämelerwald"]
function section(e) {
  const [road, rest] = e.title.split(' | ');
  if (!rest || !/^A\d/.test(road)) return null;
  const ends = rest.split(' - ');
  return ends.length === 2 ? ends : null;
}

// Mittlerer Punkt einer Linie (bei zwei Punkten deren Mitte).
function midpoint(points) {
  if (points.length === 2) return [(points[0][0] + points[1][0]) / 2, (points[0][1] + points[1][1]) / 2];
  return points[Math.floor(points.length / 2)];
}

const inBox = ([lat, lng], b) => lat >= b.south && lat <= b.north && lng >= b.west && lng <= b.east;

// Liegt die Meldung auf einem Abschnitt und in Fahrtrichtung? Die Geometrie
// der API ist in Fahrtrichtung geordnet (geprüft an allen A2-Meldungen).
function onTrip(e, dir) {
  if (e.geometry.length === 0) return false;

  if (isRamp(e)) {
    const text = [e.title, e.subtitle, ...e.description].join(' ');
    return RAMP_ZONES.some(z => inBox(e.geometry[0], z.box) && (!z.mustMention || z.mustMention.test(text)));
  }

  const first = e.geometry[0];
  const last = e.geometry[e.geometry.length - 1];
  const dLat = last[0] - first[0];
  const dLng = (last[1] - first[1]) * Math.cos(52.3 * Math.PI / 180); // gleiche Einheit wie dLat
  const tiny = Math.hypot(dLat, dLng) < 0.0003; // Punkt ohne Richtung
  const axis = Math.abs(dLng) >= Math.abs(dLat) ? 'lng' : 'lat';

  // Der Mittelpunkt muss auf der Strecke liegen: lange Abschnitte, die nur
  // mit einem Ende hineinragen (z. B. Godshorn – Hannover-Ost), zählen nicht.
  const mid = midpoint(e.geometry);
  return SEGMENTS.some(seg => {
    if (!seg.roads.includes(e.road)) return false;
    if (!inBox(mid, seg.box)) return false;
    if (tiny) return true;
    if (axis !== seg.axis) return false;
    const delta = axis === 'lng' ? dLng : dLat;
    return Math.sign(delta) === (dir.eastbound ? seg.hbs : -seg.hbs);
  });
}

function classify(e, now) {
  if (e.kind === 'warning') return { level: 'now', window: e.windows[0] || null };

  if (e.windows.length === 0) {
    const level = e.future ? 'upcoming' : e.kind === 'roadworks' ? 'ongoing' : 'now';
    return { level, window: null };
  }

  const window = e.windows.find(w => !w.to || w.to > now);
  if (!window) return null;

  if (window.from <= now) {
    const longRunning = e.kind === 'roadworks' && (!window.to || window.to - window.from > 2 * 86400e3);
    return { level: longRunning ? 'ongoing' : 'now', window };
  }
  if (window.from - now <= SOON_MS) return { level: 'soon', window };
  if (window.from - now <= UPCOMING_MS) return { level: 'upcoming', window };
  return null;
}

// ---------------------------------------------------------------------------
// Texte

const hourText = d => {
  const p = berlinParts(d);
  return p.minute ? `${p.hour}:${String(p.minute).padStart(2, '0')}` : String(p.hour);
};
const clock = d => `${hourText(d)} Uhr`;
const isMidnight = d => { const p = berlinParts(d); return p.hour === 0 && p.minute === 0; };
const dayLabel = d => {
  const p = berlinParts(d);
  return `${SHORT_WEEKDAYS[p.wday]} ${String(p.day).padStart(2, '0')}.${String(p.month).padStart(2, '0')}.`;
};
const number = v => {
  const r = v < 10 ? Math.round(v * 10) / 10 : Math.round(v);
  return String(r).replace('.', ',');
};

function label(e, window) {
  if (e.kind === 'warning') return e.trafficType === 'SLOW_TRAFFIC' ? 'Stockender Verkehr' : 'Stau';
  if (e.kind === 'closure') return 'Sperrung';
  if (e.kind === 'roadworks') return 'Dauerbaustelle';
  const h = window ? berlinParts(window.from).hour : 12;
  return h >= 19 || h < 5 ? 'Nachtbaustelle' : 'Tagesbaustelle';
}

function location(e) {
  const ends = section(e);
  if (ends) return `zwischen ${ends[0]} und ${ends[1]}`;
  if (e.subtitle) return `an ${e.subtitle}`;
  return e.title;
}

function details(e) {
  const parts = [];
  if (e.lengthKm > 0) parts.push(`${number(e.lengthKm)} km`);
  if (e.widthM && e.widthM < 4.5) parts.push('einspurig');
  else if (e.widthM && e.widthM < 7) parts.push(`Fahrbahn ${number(e.widthM)} m`);
  if (e.speedLimit) parts.push(`max. ${e.speedLimit} km/h`);
  return parts.length ? ` (${parts.join(', ')})` : '';
}

function relativeDay(dayNum, now) {
  const diff = dayNum - dayNumber(now);
  if (diff === 0) return 'heute';
  if (diff === 1) return 'morgen';
  return `am ${WEEKDAYS[new Date(dayNum * 86400e3).getUTCDay()]}`;
}

// "heute Abend", "morgen früh", "heute Nacht", "am Donnerstagabend", "am Freitag ab 9 Uhr"
function whenPhrase(time, now) {
  const { hour } = berlinParts(time);
  let day = dayNumber(time);
  if (hour < 5) day -= 1; // 0–5 Uhr gehört zur Nacht davor
  const part = hour >= 5 && hour <= 10 ? 'früh' : hour >= 17 && hour <= 21 ? 'Abend' : hour >= 11 && hour <= 16 ? null : 'Nacht';
  const prefix = relativeDay(day, now);
  if (!part) return `${prefix} ab ${clock(time)}`;
  if (prefix.startsWith('am ')) return part === 'früh' ? `${prefix} früh` : `${prefix}${part.toLowerCase()}`;
  return `${prefix} ${part}`;
}

// "von 9 bis 16 Uhr", "von 20 bis 24 Uhr", "von 20 Uhr bis 5 Uhr früh", "von 8 Uhr bis Fr 18.12., 16 Uhr"
function span(window) {
  const { from, to } = window;
  if (!to) return `ab ${clock(from)}`;
  const days = dayNumber(to) - dayNumber(from);
  if (days === 0 || (days === 1 && isMidnight(to))) return `von ${hourText(from)} bis ${days ? '24' : hourText(to)} Uhr`;
  if (days === 1 && berlinParts(to).hour <= 10) return `von ${clock(from)} bis ${clock(to)} früh`;
  return `von ${clock(from)} bis ${dayLabel(to)}, ${clock(to)}`;
}

// Mitternacht als "24 Uhr" des Vortags.
function untilText(to, now) {
  const [day, text] = isMidnight(to) ? [new Date(to - 60e3), '24 Uhr'] : [to, clock(to)];
  return dayNumber(day) === dayNumber(now) ? text : `${dayLabel(day)}, ${text}`;
}

function noticeText(e, level, window, destination, now) {
  const l = label(e, window);
  const where = location(e);
  if (level === 'now') {
    if (e.kind === 'warning') return `Jetzt: ${l} ${where}${e.delayMinutes > 0 ? ` (+${e.delayMinutes} Min.)` : ''}.`;
    return `Jetzt: ${l} ${where}${window && window.to ? `, noch bis ${untilText(window.to, now)}` : ''}${details(e)}.`;
  }
  if (level === 'soon') {
    const noch = dayNumber(window.from) === dayNumber(now) ? ' noch' : '';
    return `Wenn du ${whenPhrase(window.from, now)}${noch} nach ${destination} fahren möchtest, ` +
      `beachte die ${l} ${where} ${span(window)}${details(e)}.`;
  }
  if (level === 'upcoming') {
    if (!window) return `Angekündigt: ${l} ${where}${details(e)}.`;
    return `${dayLabel(window.from)}, ${span(window)}: ${l} ${where}${details(e)}.`;
  }
  const since = window ? ` seit ${dayLabel(window.from).slice(3)}` : '';
  return `${l} ${where}${since}${details(e)}.`;
}

// Kurzform für die Liste: Icon, Titelzeile und Abzeichen.
const ICONS = { shortTerm: '🚧', roadworks: '🚧', closure: '⛔', warning: '🐌' };
// Art für das Zusammenführen mit TomTom (lib/merge.js)
const GROUPS = { shortTerm: 'works', roadworks: 'works', closure: 'closure', warning: 'jam' };

function headline(e, window) {
  const ends = section(e);
  return `${label(e, window)} ${ends ? `${ends[0]} – ${ends[1]}` : e.subtitle || e.title}`;
}

function badge(level, window, now) {
  if (level === 'now') return 'Jetzt';
  if (!window) return level === 'ongoing' ? 'Dauer' : 'Angekündigt';
  if (level === 'soon') {
    const w = whenPhrase(window.from, now);
    return w.charAt(0).toUpperCase() + w.slice(1);
  }
  if (level === 'upcoming') return dayLabel(window.from);
  return `seit ${dayLabel(window.from).slice(3)}`;
}

// ---------------------------------------------------------------------------

// raw: { roadworks: [...], closure: [...], warning: [...] } wie von der API.
function buildNotices(raw, dirKey, now = new Date()) {
  const dir = DIRECTIONS[dirKey] || DIRECTIONS['H-BS'];
  const seen = new Set();
  const notices = [];

  const ids = new Set();
  for (const type of TYPES) {
    for (const data of raw[type] || []) {
      const e = toEvent(type, data);
      if (e.id && ids.has(e.id)) continue;
      ids.add(e.id);
      if (!onTrip(e, dir)) continue;
      const c = classify(e, now);
      if (!c) continue;
      const text = noticeText(e, c.level, c.window, dir.destination, now);
      if (seen.has(text)) continue; // API liefert manche Fenster doppelt
      seen.add(text);
      notices.push({
        level: c.level,
        kind: e.kind,
        icon: ICONS[e.kind],
        title: headline(e, c.window),
        badge: badge(c.level, c.window, now),
        text,
        from: c.window ? c.window.from.toISOString() : null,
        to: c.window && c.window.to ? c.window.to.toISOString() : null,
        group: GROUPS[e.kind],
        span: spanOf(e.geometry.map(([lat, lng]) => [lng, lat])),
        minor: e.kind === 'warning' && e.delayMinutes > 0 && e.delayMinutes < MINOR_DELAY_MIN,
      });
    }
  }
  notices.sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level) || String(a.from).localeCompare(String(b.from)));
  return notices;
}

// Holt roadworks/closure/warning für alle ROADS und legt sie je Typ zusammen.
// Einzelne fehlgeschlagene Abfragen (Fehler oder Zeitlimit) stehen in
// `raw.missing` (z. B. "A39/closure"); die übrigen werden trotzdem genutzt.
// Erst wenn alle ausfallen, gilt die Quelle als ausgefallen.
const FETCH_TIMEOUT_MS = 5000;

async function fetchRaw(fetchImpl = fetch) {
  const jobs = ROADS.flatMap(road => TYPES.map(type => ({ road, type })));
  const results = await Promise.allSettled(jobs.map(async ({ road, type }) => {
    const res = await fetchImpl(`${BASE_URL}/${road}/services/${type}`, {
      headers: { 'User-Agent': 'commutesync' },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`Autobahn-API antwortet mit ${res.status}`);
    return res.json();
  }));

  const raw = Object.fromEntries(TYPES.map(t => [t, []]));
  raw.missing = [];
  results.forEach((r, i) => {
    const { road, type } = jobs[i];
    const json = r.status === 'fulfilled' ? r.value : null;
    if (!json || typeof json !== 'object') {
      raw.missing.push(`${road}/${type}`);
      return;
    }
    if (Array.isArray(json[type])) raw[type].push(...json[type].map(item => ({ ...item, _road: road })));
  });
  if (raw.missing.length === jobs.length) {
    const first = results.find(r => r.status === 'rejected');
    throw new Error(first && /antwortet/.test(first.reason.message) ? first.reason.message : 'Autobahn-API nicht erreichbar');
  }
  return raw;
}

module.exports = { buildNotices, fetchRaw, parseWindows, berlinTime, SEGMENTS, LEVELS, MINOR_DELAY_MIN };
