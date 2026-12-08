// node --test lib/
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildUrl, toReports } = require('./tomtom');

// Antwort im Format der Incident Details API v5 ([lng, lat], Fahrtrichtung).
const incident = (iconCategory, coordinates, props = {}) => ({
  type: 'Feature',
  geometry: { type: 'LineString', coordinates },
  properties: { iconCategory, magnitudeOfDelay: 2, roadNumbers: ['A2', 'E30'],
    events: [{ description: 'Stockender Verkehr', code: 101 }], ...props },
});

// A2 zwischen Peine und Peine-Ost, ostwärts (H -> BS) bzw. westwärts
const A2_EAST = [[10.235, 52.3378], [10.26, 52.3368]];
const A2_WEST = [[10.26, 52.3368], [10.235, 52.3378]];

test('URL fragt v5 mit properties-Feldern und Strecken-BBox ab', () => {
  const url = new URL(buildUrl('KEY'));
  assert.equal(url.pathname, '/traffic/services/5/incidentDetails');
  assert.match(url.searchParams.get('fields'), /properties\{iconCategory,magnitudeOfDelay/);
  assert.equal(url.searchParams.get('language'), 'de-DE');
  assert.equal(url.searchParams.get('bbox'), '9.75,52.24,10.56,52.43');
});

test('Stau in Fahrtrichtung mit Ort, Beschreibung und Verzögerung', () => {
  const json = { incidents: [incident(6, A2_EAST, { from: 'Peine', to: 'Peine-Ost', delay: 540, roadNumbers: ['A2'] })] };
  const [report, ...rest] = toReports(json, 'H-BS');
  assert.deepEqual(rest, []);
  const { span, ...fields } = report;
  assert.deepEqual(fields,
    { source: 'TomTom', level: 'now', icon: '🐌', title: 'Stau A2', desc: 'Peine → Peine-Ost: Stockender Verkehr (+9 Min.)', group: 'jam', delayMin: 9, minor: false });
  // Abschnitt auf der Strecke (km ab Weidetor) für lib/merge.js
  assert.ok(span && span.from < span.to, JSON.stringify(span));
  assert.deepEqual(toReports(json, 'BS-H'), []);
});

test('Gegenrichtung nur ohne Richtungsfilter', () => {
  const json = { incidents: [incident(6, A2_WEST)] };
  assert.equal(toReports(json, 'H-BS').length, 0);
  assert.equal(toReports(json, 'BS-H').length, 1);
  assert.equal(toReports(json, null).length, 1);
});

test('A391 nordwärts gehört zu BS -> H', () => {
  const json = { incidents: [incident(1, [[10.4915, 52.2780], [10.4911, 52.2830]], { roadNumbers: ['A391'] })] };
  assert.equal(toReports(json, 'BS-H').length, 1);
  assert.equal(toReports(json, 'H-BS').length, 0);
});

test('Messeschnellweg am Weidetor zählt', () => {
  const json = { incidents: [incident(8, [[9.796, 52.3955], [9.812, 52.4027]], { roadNumbers: ['B3'] })] };
  assert.equal(toReports(json, 'H-BS').length, 1);
});

test('Leichte Verzögerungen fallen weg, Unfälle nie', () => {
  const json = { incidents: [
    incident(6, A2_EAST, { magnitudeOfDelay: 1 }),
    incident(1, A2_EAST, { magnitudeOfDelay: 0, events: [{ description: 'Unfall' }] }),
  ] };
  assert.deepEqual(toReports(json, 'H-BS').map(r => r.title), ['Unfall A2/E30']);
});

test('Fahrstreifensperrung ohne Verzögerung ist Hintergrund, mit Verzögerung akut', () => {
  const json = { incidents: [
    incident(7, A2_EAST, { magnitudeOfDelay: 0, events: [{ description: 'Fahrstreifen gesperrt' }] }),
    incident(9, A2_EAST, { magnitudeOfDelay: 3, events: [{ description: 'Baustelle' }] }),
  ] };
  assert.deepEqual(toReports(json, 'H-BS').map(r => r.level), ['ongoing', 'now']);
});

test('Stadtstraßen ohne passende Straßennummer fallen weg', () => {
  // Gesperrte Straße direkt neben der A2, aber ohne Straßennummer bzw. Kreisstraße
  const json = { incidents: [
    incident(8, A2_EAST, { roadNumbers: [] }),
    incident(8, A2_EAST, { roadNumbers: ['K5'] }),
    incident(6, [[9.90, 52.40], [9.91, 52.39]], { roadNumbers: ['A7'] }), // A7 am Kreuz Hannover-Ost
  ] };
  assert.deepEqual(toReports(json, null), []);
});

test('Querende Straßen und Straßen abseits der Strecke fallen weg', () => {
  const json = { incidents: [
    incident(8, [[10.245, 52.330], [10.245, 52.345]], { roadNumbers: ['B6'] }), // kreuzt die A2
    incident(1, [[9.95, 52.15], [9.96, 52.15]]), // Hildesheim
    incident(1, [[9.73, 52.375], [9.74, 52.375]], { roadNumbers: ['B6'] }), // Hannover-Innenstadt
  ] };
  assert.deepEqual(toReports(json, null), []);
});

test('Unbekannte Kategorien und kaputte Antworten werden ignoriert', () => {
  assert.deepEqual(toReports({ incidents: [incident(4, A2_EAST)] }, 'H-BS'), []); // Regen
  assert.deepEqual(toReports({}, 'H-BS'), []);
  assert.deepEqual(toReports(null, 'H-BS'), []);
});
