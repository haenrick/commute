// node --test lib/
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildNotices, parseWindows, berlinTime } = require('./autobahn');

const t = (y, mo, d, h = 0, mi = 0) => berlinTime(y, mo, d, h, mi);

// Meldung auf der A2 bei lat 52.4; Geometrie in Fahrtrichtung (Ost = H->BS).
// `_road`: Autobahn, unter der die API die Meldung führt (setzt fetchRaw).
function event({ from, to, lat = 52.4, road = 'A2', ...data }) {
  return { geometry: { type: 'LineString', coordinates: [[from, lat], [to, lat]] }, _road: road, ...data };
}

const lehrteEast = event({
  from: 10.10, to: 10.11, display_type: 'SHORT_TERM_ROADWORKS', title: 'A2 | Lehrte-Ost - Hämelerwald',
  subtitle: ' Hannover -> Braunschweig',
  description: ['Die Baustelle ist zu folgenden Zeiträumen gültig:',
    'Jeden Tag zwischen dem 30.11.26 und dem 14.12.26 von 20:00 bis 00:00 Uhr.', '',
    'Länge: 0.6 km | Maximale Durchfahrtsbreite: 5.5 m'],
});

const haemelerwaldWest = event({
  from: 10.15, to: 10.08, display_type: 'SHORT_TERM_ROADWORKS', title: 'A2 | Hämelerwald - Hannover-Ost',
  subtitle: ' Braunschweig -> Hannover',
  description: ['10.12.26 von 09:00 bis 15:00 Uhr', 'Länge: 4.62 km | Maximale Durchfahrtsbreite: 7 m'],
});

const texts = (raw, dir, now) => buildNotices(raw, dir, now).map(n => `[${n.level}] ${n.text}`);

// --- Zeitfenster -------------------------------------------------------------

test('Zeitfenster an einem Tag', () => {
  const [w] = parseWindows(['09.12.26 von 08:00 bis 17:30 Uhr']);
  assert.deepEqual([w.from, w.to], [t(2026, 12, 9, 8), t(2026, 12, 9, 17, 30)]);
});

test('Ende 00:00 liegt am Folgetag', () => {
  const [w] = parseWindows(['10.12.26 von 20:00 bis 00:00 Uhr']);
  assert.deepEqual(w.to, t(2026, 12, 11));
});

test('Fenster über zwei Tage und 24:00', () => {
  const [a] = parseWindows(['18.12.26 18:00 bis zum 19.12.26 06:00 Uhr.']);
  assert.deepEqual([a.from, a.to], [t(2026, 12, 18, 18), t(2026, 12, 19, 6)]);
  const [b] = parseWindows(['25.08.26 00:00 Uhr bis zum 17.12.26 24:00 Uhr.']);
  assert.deepEqual(b.to, t(2026, 12, 18));
});

test('Serie: jeden Tag', () => {
  const ws = parseWindows(['Jeden Tag zwischen dem 30.11.26 und dem 14.12.26 von 20:00 bis 00:00 Uhr.']);
  assert.equal(ws.length, 15);
  assert.deepEqual(ws[0].from, t(2026, 11, 30, 20));
  assert.deepEqual(ws[14].to, t(2026, 12, 15));
});

test('Serie: nur genannte Wochentage', () => {
  const ws = parseWindows(['Jeden Dienstag und Freitag zwischen dem 07.12.26 und dem 18.12.26 von 00:00 bis 05:00 Uhr.']);
  assert.deepEqual(ws.map(w => w.from), [t(2026, 12, 8), t(2026, 12, 11), t(2026, 12, 15), t(2026, 12, 18)]);
});

test('Dauerbaustelle mit Beginn und Ende, Stau ohne Ende', () => {
  const [a] = parseWindows(['Beginn: 17.10.26 um 05:00 Uhr', 'Ende: 06.05.27 um 00:00 Uhr', '(Ende der Gesamtmaßnahme: 18.05.29)']);
  assert.deepEqual([a.from, a.to], [t(2026, 10, 17, 5), t(2027, 5, 6)]);
  const [b] = parseWindows(['Angespannte Verkehrslage, seit 07.12.2026, 18:00']);
  assert.deepEqual([b.from, b.to], [t(2026, 12, 7, 18), null]);
});

test('Sommerzeit wird berücksichtigt', () => {
  assert.equal(t(2026, 7, 1, 12).toISOString(), '2026-07-01T10:00:00.000Z');
  assert.equal(t(2026, 12, 1, 12).toISOString(), '2026-12-01T11:00:00.000Z');
});

// --- Hinweise ----------------------------------------------------------------

test('Nachtbaustelle wird am Abend vorher angekündigt (dein Beispiel)', () => {
  assert.deepEqual(texts({ roadworks: [lehrteEast] }, 'H-BS', t(2026, 12, 8, 17, 30)), [
    '[soon] Wenn du heute Abend noch nach Braunschweig fahren möchtest, beachte die Nachtbaustelle ' +
    'zwischen Lehrte-Ost und Hämelerwald von 20 bis 24 Uhr (0,6 km, Fahrbahn 5,5 m).',
  ]);
});

test('Kurzform für die Liste', () => {
  const [n] = buildNotices({ roadworks: [lehrteEast] }, 'H-BS', t(2026, 12, 8, 17, 30));
  assert.deepEqual([n.icon, n.title, n.badge], ['🚧', 'Nachtbaustelle Lehrte-Ost – Hämelerwald', 'Heute Abend']);
});

test('Laufende Baustelle steht unter "Jetzt"', () => {
  assert.deepEqual(texts({ roadworks: [lehrteEast] }, 'H-BS', t(2026, 12, 8, 21, 15)), [
    '[now] Jetzt: Nachtbaustelle zwischen Lehrte-Ost und Hämelerwald, noch bis 24 Uhr (0,6 km, Fahrbahn 5,5 m).',
  ]);
});

test('Jede Fahrtrichtung sieht nur ihre Fahrbahn', () => {
  const raw = { roadworks: [lehrteEast, haemelerwaldWest] };
  const now = t(2026, 12, 8, 17, 30);
  assert.equal(buildNotices(raw, 'H-BS', now).length, 1);
  assert.deepEqual(texts(raw, 'BS-H', now), [
    '[upcoming] Do 10.12., von 9 bis 15 Uhr: Tagesbaustelle zwischen Hämelerwald und Hannover-Ost (4,6 km).',
  ]);
});

test('Morgendliche Baustelle am Vorabend: "morgen früh", einspurig', () => {
  const raw = { roadworks: [event({ from: 9.86, to: 9.90, display_type: 'SHORT_TERM_ROADWORKS',
    title: 'A2 | Godshorn - Hannover-Ost',
    description: ['09.12.26 von 07:00 bis 17:00 Uhr', 'Länge: 12.41 km | Maximale Durchfahrtsbreite: 3.5 m'] })] };
  assert.deepEqual(texts(raw, 'H-BS', t(2026, 12, 8, 22)), [
    '[soon] Wenn du morgen früh nach Braunschweig fahren möchtest, beachte die Tagesbaustelle ' +
    'zwischen Godshorn und Hannover-Ost von 7 bis 17 Uhr (12 km, einspurig).',
  ]);
});

test('Stau mit Verzögerung', () => {
  const raw = { warning: [event({ from: 10.25, to: 10.2, display_type: 'WARNING', title: 'A2 | Peine - Hämelerwald',
    delayTimeValue: '8', abnormalTrafficType: 'QUEUING_TRAFFIC', description: ['Beginn: 08.12.26 um 17:05 Uhr'] })] };
  assert.deepEqual(texts(raw, 'BS-H', t(2026, 12, 8, 17, 30)), ['[now] Jetzt: Stau zwischen Peine und Hämelerwald (+8 Min.).']);
});

test('Dauerbaustelle ist Kontext', () => {
  const raw = { roadworks: [event({ from: 10.3, to: 10.4, display_type: 'ROADWORKS',
    title: 'A2 | Peine - Braunschweig-Watenbüttel',
    description: ['Beginn: 05.11.26 um 00:00 Uhr', 'Ende: 30.06.27 um 00:00 Uhr', 'Länge: 6.9 km | Max. 80 km/h'] })] };
  assert.deepEqual(texts(raw, 'H-BS', t(2026, 12, 8, 17, 30)), [
    '[ongoing] Dauerbaustelle zwischen Peine und Braunschweig-Watenbüttel seit 05.11. (6,9 km, max. 80 km/h).',
  ]);
});

test('Außerhalb des Abschnitts, vorbei oder zu weit in der Zukunft: nichts', () => {
  const desc = d => ({ display_type: 'SHORT_TERM_ROADWORKS', title: 'A2 | X - Y', description: [d] });
  const raw = { roadworks: [
    event({ from: 11.6, to: 11.7, ...desc('08.12.26 von 20:00 bis 23:00 Uhr') }), // Magdeburg
    event({ from: 10.1, to: 10.2, ...desc('08.12.26 von 08:00 bis 12:00 Uhr') }), // vorbei
    event({ from: 10.1, to: 10.2, ...desc('28.12.26 von 08:00 bis 12:00 Uhr') }), // > 7 Tage
  ] };
  assert.deepEqual(buildNotices(raw, 'H-BS', t(2026, 12, 8, 17, 30)), []);
});

test('Anschlussstellen nur, wo du auf-/abfährst oder wechselst', () => {
  const ramp = (lat, lng, name, extra = '') => event({ from: lng, to: lng + 0.002, lat, display_type: 'CLOSURE_ENTRY_EXIT',
    title: `A2 - Fahrbahninstandsetzung${extra}`, subtitle: `AS ${name} (aus Richtung X)`,
    description: ['08.12.26 von 20:00 bis 23:00 Uhr'] });
  const result = texts({ closure: [
    ramp(52.4276, 9.776, 'Hannover-Bothfeld'),                                  // nicht auf der Strecke
    ramp(52.3820, 10.022, 'Lehrte-Ost'),                                        // nur Durchfahrt
    ramp(52.2724, 10.4918, 'Braunschweig-Lehndorf'),                            // nur Durchfahrt
    ramp(52.2532, 10.4953, 'Braunschweig-Weststadt'),                           // Auffahrt
    ramp(52.3147, 10.5187, 'Kreuz Braunschweig-Nord', ' Tangente A2 auf A391 FR Berlin'),
    ramp(52.3150, 10.5180, 'Kreuz Braunschweig-Nord', ' A391 auf A2 FR Hannover'),
    ramp(52.4168, 9.8544, 'Kreuz Hannover-Buchholz', ' A2 auf A37'),
    ramp(52.4160, 9.8500, 'Kreuz Hannover-Buchholz', ' A2 auf A7 FR Kassel'),
  ] }, 'H-BS', t(2026, 12, 8, 17, 30));
  assert.equal(result.length, 3);
  assert.match(result[0], /Braunschweig-Weststadt/);
  assert.match(result[1], /Kreuz Braunschweig-Nord/);
  assert.match(result[2], /Kreuz Hannover-Buchholz/);
});

// A391 läuft Nord-Süd: H->BS ist südwärts.
test('A391: südwärts gehört zu H -> BS, nordwärts zu BS -> H', () => {
  const a391 = (fromLat, toLat, title) => ({ display_type: 'SHORT_TERM_ROADWORKS', title, description: ['08.12.26 von 20:00 bis 23:00 Uhr'],
    geometry: { type: 'LineString', coordinates: [[10.49, fromLat], [10.492, toLat]] } });
  const raw = { roadworks: [a391(52.30, 52.28, 'A391 | Hansestraße - Ölper'), a391(52.28, 52.30, 'A391 | Ölper - Hansestraße')] };
  const now = t(2026, 12, 8, 17, 30);
  assert.match(texts(raw, 'H-BS', now).join(), /Hansestraße und Ölper/);
  assert.match(texts(raw, 'BS-H', now).join(), /Ölper und Hansestraße/);
  assert.equal(texts(raw, 'H-BS', now).length, 1);
});

test('A37 zwischen Weidetor und Kreuz Buchholz: ostwärts ist H -> BS', () => {
  const raw = { roadworks: [event({ from: 9.80, to: 9.83, lat: 52.405, road: 'A37', display_type: 'SHORT_TERM_ROADWORKS',
    title: 'A37 | Hannover-Misburg - Kreuz Hannover-Buchholz', description: ['08.12.26 von 20:00 bis 23:00 Uhr'] })] };
  const now = t(2026, 12, 8, 17, 30);
  assert.equal(buildNotices(raw, 'H-BS', now).length, 1);
  assert.equal(buildNotices(raw, 'BS-H', now).length, 0);
});

test('Lange Abschnitte, die nur mit einem Ende hineinragen, zählen nicht (Godshorn)', () => {
  const raw = { roadworks: [event({ from: 9.703, to: 9.898, lat: 52.42, display_type: 'SHORT_TERM_ROADWORKS',
    title: 'A2 | Godshorn - Hannover-Ost', description: ['09.12.26 von 07:00 bis 17:00 Uhr'] })] };
  assert.deepEqual(buildNotices(raw, 'H-BS', t(2026, 12, 8, 17, 30)), []);
});

test('A2 westlich von Buchholz (Lahe, Bothfeld) gehört nicht mehr zur Strecke', () => {
  const raw = { roadworks: [event({ from: 9.77, to: 9.83, lat: 52.425, display_type: 'SHORT_TERM_ROADWORKS',
    title: 'A2 | Hannover-Bothfeld - Hannover-Lahe', description: ['08.12.26 von 20:00 bis 23:00 Uhr'] })] };
  assert.deepEqual(buildNotices(raw, 'H-BS', t(2026, 12, 8, 17, 30)), []);
});

test('Meldungen anderer Autobahnen im selben Gebiet zählen nicht', () => {
  // A7 an der Messe, von der API unter A37 geführt
  const raw = { roadworks: [event({ from: 9.868, to: 9.882, lat: 52.30, road: 'A37', display_type: 'SHORT_TERM_ROADWORKS',
    title: 'A7 von Hannover-Wülferode nach Hildesheim', description: ['09.12.26 von 08:00 bis 12:00 Uhr'] })] };
  assert.deepEqual(buildNotices(raw, 'H-BS', t(2026, 12, 8, 17, 30)), []);
});

test('A2 östlich vom Kreuz Braunschweig-Nord gehört nicht zur Strecke', () => {
  const raw = { roadworks: [event({ from: 10.54, to: 10.56, lat: 52.32, display_type: 'SHORT_TERM_ROADWORKS',
    title: 'A2 | Braunschweig-Flughafen - Braunschweig-Ost', description: ['08.12.26 von 20:00 bis 23:00 Uhr'] })] };
  assert.deepEqual(buildNotices(raw, 'H-BS', t(2026, 12, 8, 17, 30)), []);
});

test('Doppelte Meldungen der API erscheinen einmal', () => {
  assert.equal(buildNotices({ roadworks: [lehrteEast, lehrteEast] }, 'H-BS', t(2026, 12, 8, 17, 30)).length, 1);
});

// R6/R7: Fällt eine der 9 Abfragen aus, bleiben die anderen; erst wenn alle
// ausfallen, gilt die Quelle als ausgefallen. Jede Abfrage hat ein Zeitlimit.
test('fetchRaw: einzelne Ausfälle stehen in missing, der Rest kommt trotzdem', async () => {
  const { fetchRaw } = require('./autobahn');
  const seen = [];
  const raw = await fetchRaw(async (url, opts) => {
    seen.push(opts && opts.signal);
    const [, road, type] = url.match(/autobahn\/(\w+)\/services\/(\w+)/);
    if (road === 'A39' && type === 'closure') throw new Error('timeout');
    if (road === 'A37' && type === 'warning') return { ok: false, status: 502 };
    return { ok: true, json: async () => ({ [type]: [{ identifier: `${road}-${type}` }] }) };
  });
  assert.deepEqual(raw.missing.sort(), ['A37/warning', 'A39/closure']);
  assert.equal(raw.roadworks.length, 3);
  assert.equal(raw.closure.length, 2);
  assert.equal(raw.warning.length, 2);
  assert.ok(seen.every(s => s && typeof s.aborted === 'boolean'), 'jede Abfrage mit AbortSignal');
});

test('fetchRaw: alle ausgefallen -> Fehler', async () => {
  const { fetchRaw } = require('./autobahn');
  await assert.rejects(fetchRaw(async () => ({ ok: false, status: 503 })), /Autobahn-API antwortet mit 503/);
  await assert.rejects(fetchRaw(async () => { throw new Error('x'); }), /Autobahn-API nicht erreichbar/);
});
