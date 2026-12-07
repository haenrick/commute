// node --test lib/
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildUrl, toReports } = require('./tomtom');

// Antwort im Format der Incident Details API v5 ([lng, lat], Fahrtrichtung).
const incident = (iconCategory, coordinates, props = {}) => ({
  type: 'Feature',
  geometry: { type: 'LineString', coordinates },
  properties: { iconCategory, magnitudeOfDelay: 2, events: [{ description: 'Stockender Verkehr', code: 101 }], ...props },
});

// A2 bei Peine, ostwärts (H -> BS) bzw. westwärts
const A2_EAST = [[10.20, 52.34], [10.25, 52.337]];
const A2_WEST = [[10.25, 52.337], [10.20, 52.34]];

test('URL fragt v5 mit properties-Feldern und Strecken-BBox ab', () => {
  const url = new URL(buildUrl('KEY'));
  assert.equal(url.pathname, '/traffic/services/5/incidentDetails');
  assert.match(url.searchParams.get('fields'), /properties\{iconCategory,magnitudeOfDelay/);
  assert.equal(url.searchParams.get('language'), 'de-DE');
  assert.equal(url.searchParams.get('bbox'), '9.70,52.24,10.56,52.45');
});

test('Stau in Fahrtrichtung mit Ort, Beschreibung und Verzögerung', () => {
  const json = { incidents: [incident(6, A2_EAST, { from: 'Peine', to: 'Peine-Ost', delay: 540, roadNumbers: ['A2'] })] };
  assert.deepEqual(toReports(json, 'H-BS'), [
    { source: 'TomTom', icon: '🐌', title: 'Stau A2', desc: 'Peine → Peine-Ost: Stockender Verkehr (+9 Min.)' },
  ]);
  assert.deepEqual(toReports(json, 'BS-H'), []);
});

test('Gegenrichtung nur ohne Richtungsfilter', () => {
  const json = { incidents: [incident(6, A2_WEST)] };
  assert.equal(toReports(json, 'H-BS').length, 0);
  assert.equal(toReports(json, 'BS-H').length, 1);
  assert.equal(toReports(json, null).length, 1);
});

test('Leichte Verzögerungen fallen weg, Unfälle nie', () => {
  const json = { incidents: [
    incident(6, A2_EAST, { magnitudeOfDelay: 1 }),
    incident(1, A2_EAST, { magnitudeOfDelay: 0, events: [{ description: 'Unfall' }] }),
  ] };
  assert.deepEqual(toReports(json, 'H-BS').map(r => r.title), ['Unfall']);
});

test('Hannover-Ende (Weidetor/B6) zählt in beiden Richtungen', () => {
  const b6 = incident(8, [[9.78, 52.39], [9.78, 52.40]], { roadNumbers: ['B6'], events: [{ description: 'Gesperrt' }] });
  assert.equal(toReports({ incidents: [b6] }, 'H-BS').length, 1);
  assert.equal(toReports({ incidents: [b6] }, 'BS-H').length, 1);
});

test('Abseits der Strecke (B65, Hildesheim) nichts', () => {
  const json = { incidents: [
    incident(1, [[10.0, 52.29], [10.05, 52.29]]), // B65-Gegend
    incident(1, [[9.95, 52.15], [9.96, 52.15]]),  // Hildesheim
  ] };
  assert.deepEqual(toReports(json, null), []);
});

test('Unbekannte Kategorien und kaputte Antworten werden ignoriert', () => {
  assert.deepEqual(toReports({ incidents: [incident(4, A2_EAST)] }, 'H-BS'), []); // Regen
  assert.deepEqual(toReports({}, 'H-BS'), []);
  assert.deepEqual(toReports(null, 'H-BS'), []);
});
