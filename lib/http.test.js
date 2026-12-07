const test = require('node:test');
const assert = require('node:assert/strict');
const { json } = require('./http');

test('Erfolg: CDN-Cache mit Vary auf die Fahrtrichtung', () => {
  const r = json({ status: 'ok' }, { cacheSeconds: 300, vary: ['dir'] });
  assert.equal(r.statusCode, 200);
  assert.equal(r.headers['Netlify-CDN-Cache-Control'], 'public, durable, s-maxage=300, stale-while-revalidate=60');
  assert.equal(r.headers['Netlify-Vary'], 'query=dir');
  assert.equal(r.headers['Cache-Control'], 'public, max-age=60');
  assert.deepEqual(JSON.parse(r.body), { status: 'ok' });
});

test('Ohne cacheSeconds (Fehler): nicht speichern', () => {
  const r = json({ status: 'error' });
  assert.equal(r.headers['Cache-Control'], 'no-store');
  assert.equal(r.headers['Netlify-CDN-Cache-Control'], undefined);
});
