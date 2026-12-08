// Prüft, dass die App installierbar bleibt (Manifest, Icons, Einbindung).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..', 'public'); // das, was Netlify veröffentlicht
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

test('Manifest ist gültig und alle Icons existieren', () => {
  const m = JSON.parse(read('manifest.webmanifest'));
  assert.equal(m.display, 'standalone');
  assert.equal(m.start_url, '/');
  const sizes = m.icons.map(i => i.sizes);
  assert.ok(sizes.includes('192x192') && sizes.includes('512x512'), 'Icons 192 und 512 nötig');
  for (const icon of m.icons) assert.ok(fs.existsSync(path.join(root, icon.src)), icon.src);
});

test('index.html bindet Manifest und Touch-Icon ein', () => {
  const html = read('index.html');
  assert.match(html, /<link rel="manifest" href="\/manifest.webmanifest">/);
  const touch = html.match(/rel="apple-touch-icon" href="([^"]+)"/)[1];
  assert.ok(fs.existsSync(path.join(root, touch)), touch);
});

test('Netlify liefert das Manifest mit passendem Typ aus (_headers)', () => {
  assert.match(read('_headers'), /\/manifest\.webmanifest\s+Content-Type: application\/manifest\+json/);
});
