// Was Netlify veröffentlicht und wie die Seite geschützt ist (Review A1, S3, S4, S5).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

test('netlify.toml: nur public/ wird veröffentlicht, gebaut mit npm run build', () => {
  const toml = read('netlify.toml');
  assert.match(toml, /^\s*publish = "public"$/m);
  assert.match(toml, /^\s*command = "npm run build"$/m);
  assert.match(toml, /^\s*directory = "netlify\/functions"$/m);
});

test('public/ enthält nur App-Dateien (keine Repo-, Test- oder Doku-Dateien)', () => {
  const erlaubt = new Set(['index.html', 'app.js', 'app.css', 'alpine.min.js', '_headers', 'manifest.webmanifest', 'favicon.png', 'icons']);
  for (const f of fs.readdirSync(path.join(root, 'public'))) assert.ok(erlaubt.has(f), `unerwartet in public/: ${f}`);
});

test('index.html: kein Inline-Skript, keine CDN-Bibliotheken', () => {
  const html = read('public/index.html');
  const skripte = [...html.matchAll(/<script\b([^>]*)>/g)].map(m => m[1]);
  assert.ok(skripte.length > 0);
  for (const attrs of skripte) assert.match(attrs, /\bsrc="/, `Inline-Skript gefunden: <script${attrs}>`);
  assert.doesNotMatch(html, /cdn\.tailwindcss\.com|cdn\.jsdelivr\.net|unpkg\.com/);
  assert.doesNotMatch(html, /<style\b/);
});

test('Alpine und Tailwind haben feste Versionen', () => {
  const dev = JSON.parse(read('package.json')).devDependencies;
  assert.match(dev.alpinejs, /^\d+\.\d+\.\d+$/);
  assert.match(dev.tailwindcss, /^3\.\d+\.\d+$/);
});

test('_headers: CSP, Referrer-Policy und nosniff für alle Seiten', () => {
  const block = read('public/_headers').split(/\n(?=\S)/).find(b => b.startsWith('/*\n'));
  assert.ok(block, 'Block für /* fehlt');
  const csp = block.match(/Content-Security-Policy: (.+)/)[1];
  for (const d of ["default-src 'self'", "object-src 'none'", "frame-ancestors 'none'", "base-uri 'self'"]) assert.ok(csp.includes(d), d);
  assert.doesNotMatch(csp.match(/script-src [^;]+/)[0], /'unsafe-inline'/, 'Skripte nie inline erlauben');
  assert.match(csp, /connect-src [^;]*https:\/\/api\.open-meteo\.com/);
  assert.match(block, /Referrer-Policy: strict-origin-when-cross-origin/);
  assert.match(block, /X-Content-Type-Options: nosniff/);
});
