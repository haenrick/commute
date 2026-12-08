// Zusammenführen von Autobahn GmbH und TomTom (lib/merge.js), mit einer echten
// Lage vom 08.12.2026 ~17 Uhr (lib/fixtures) und konstruierten Grenzfällen.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { buildNotices } = require('./autobahn');
const { toReports } = require('./tomtom');
const { mergeNotices } = require('./merge');
const { spanOf, nearest, ROUTE_KM } = require('./route');

const fixture = f => JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', f), 'utf8'));
const A = fixture('lage-autobahn.json');
const T = fixture('lage-tomtom.json');
const NOW = new Date(A.fetchedAt);

function lage(dir) {
  const autobahn = buildNotices(A.raw, dir, NOW);
  const tomtom = toReports(T, dir);
  return { autobahn, tomtom, merged: mergeNotices(autobahn, tomtom, dir) };
}

test('route: Streckenkilometer ab Weidetor, Punkt wird zu 1 km', () => {
  assert.equal(Math.round(nearest([9.7932, 52.3941]).km), 0); // Weidetor
  assert.equal(Math.round(nearest([10.4953, 52.2532]).km), Math.round(ROUTE_KM)); // Weststadt
  const hämelerwald = spanOf([[10.1193, 52.3636]]);
  assert.ok(Math.abs(hämelerwald.to - hämelerwald.from - 1) < 0.01);
  assert.equal(spanOf([[11.5, 52.1]]), null, 'Magdeburg liegt nicht an der Strecke');
});

test('echte Lage H-BS: derselbe Stau aus beiden Quellen wird eine Karte', () => {
  const { merged } = lage('H-BS');
  const stau = merged.find(n => n.title === 'Stau Röhrse Nord – Zweidorfer Holz Süd');
  assert.deepEqual(stau.sources, ['Autobahn GmbH', 'TomTom']);
  assert.ok(stau.extra.some(x => x.title === 'Stau A2/E30' && /\+60 Min\./.test(x.text)), 'TomTom-Stau hängt dran');
  assert.ok(stau.extra.some(x => x.title.startsWith('Fahrstreifen gesperrt')), 'Ursache hängt dran');
  // Kein zweiter Eintrag für den TomTom-Stau mit +60 Min.
  assert.equal(merged.filter(n => /\+60 Min\./.test(n.text)).length, 0);
});

test('echte Lage H-BS: Unfall und kleiner Stau bleiben eigenständig', () => {
  const { merged } = lage('H-BS');
  const unfall = merged.find(n => n.title === 'Unfall A2/E30');
  assert.deepEqual(unfall.sources, ['TomTom']);
  const kleinerStau = merged.find(n => n.sources[0] === 'TomTom' && /Lehrte-Ost.*\+2 Min\./.test(n.text));
  assert.ok(kleinerStau, 'Stau bei Lehrte-Ost bleibt eigene Meldung');
});

test('echte Lage H-BS: Nachtbaustelle ab heute Abend erklärt keinen Stau jetzt', () => {
  const { merged } = lage('H-BS');
  const nacht = merged.find(n => n.title === 'Nachtbaustelle Lehrte-Ost – Hämelerwald');
  assert.equal(nacht.level, 'soon');
  assert.deepEqual(nacht.extra, []);
});

test('echte Lage: nichts geht verloren', () => {
  for (const dir of ['H-BS', 'BS-H']) {
    const { autobahn, tomtom, merged } = lage(dir);
    const own = merged.filter(n => n.sources.length === 1 && n.sources[0] === 'TomTom').length;
    const attached = merged.reduce((sum, n) => sum + n.extra.length, 0);
    assert.equal(own + attached, tomtom.length, `${dir}: jede TomTom-Meldung steht irgendwo`);
    assert.equal(merged.length - own, autobahn.length, `${dir}: jede Autobahn-Meldung steht da`);
  }
});

test('echte Lage H-BS: dringlich zuerst, dann in Fahrtrichtung', () => {
  const { merged } = lage('H-BS');
  const now = merged.filter(n => n.level === 'now');
  const km = now.map(n => (n.span.from + n.span.to) / 2);
  assert.deepEqual(km, [...km].sort((a, b) => a - b));
  const order = ['now', 'soon', 'upcoming', 'ongoing'];
  const levels = merged.map(n => order.indexOf(n.level));
  assert.deepEqual(levels, [...levels].sort((a, b) => a - b));
});

// --- konstruierte Fälle
const ab = (o) => ({ level: 'now', kind: 'roadworks', icon: '🚧', title: 'Baustelle', badge: '', text: 'AB', from: null, to: null, group: 'works', span: { from: 10, to: 12 }, ...o });
const tt = (o) => ({ source: 'TomTom', level: 'now', icon: '🐌', title: 'Stau A2/E30', desc: 'TT', group: 'jam', span: { from: 11, to: 13 }, ...o });

test('Stau an Dauerbaustelle: Baustelle wird akut', () => {
  const [n] = mergeNotices([ab({ level: 'ongoing' })], [tt()]);
  assert.equal(n.level, 'now');
  assert.deepEqual(n.sources, ['Autobahn GmbH', 'TomTom']);
});

test('Abstand: bis 1 km zusammen, darüber getrennt', () => {
  assert.equal(mergeNotices([ab()], [tt({ span: { from: 12.9, to: 14 } })]).length, 1);
  assert.equal(mergeNotices([ab()], [tt({ span: { from: 13.1, to: 14 } })]).length, 2);
});

test('Unfälle und Meldungen ohne Abschnitt werden nie zusammengeführt', () => {
  assert.equal(mergeNotices([ab()], [tt({ group: null, title: 'Unfall A2/E30' })]).length, 2);
  assert.equal(mergeNotices([ab()], [tt({ span: null })]).length, 2);
});

test('Arten: Baustelle und Sperrung verschmelzen nicht', () => {
  assert.equal(mergeNotices([ab()], [tt({ group: 'closure', icon: '⛔' })]).length, 2);
});

test('Gleiche Art geht vor passender Art', () => {
  const works = ab({ title: 'Baustelle' });
  const jam = ab({ title: 'Stau', group: 'jam', kind: 'warning', span: { from: 12.5, to: 13 } });
  const merged = mergeNotices([works, jam], [tt()]);
  assert.equal(merged.find(n => n.title === 'Stau').extra.length, 1);
  assert.equal(merged.find(n => n.title === 'Baustelle').extra.length, 0);
});

test('BS-H: Reihenfolge mit fallenden Kilometern', () => {
  const a = ab({ title: 'A', span: { from: 40, to: 41 } });
  const b = ab({ title: 'B', span: { from: 10, to: 11 } });
  assert.deepEqual(mergeNotices([b, a], [], 'BS-H').map(n => n.title), ['A', 'B']);
  assert.deepEqual(mergeNotices([a, b], [], 'H-BS').map(n => n.title), ['B', 'A']);
});
