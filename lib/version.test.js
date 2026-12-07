// Die Version steht an drei Stellen; dieser Test hält sie zusammen.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

test('Version in package.json, index.html und CHANGELOG stimmt überein', () => {
  const pkg = JSON.parse(read('package.json')).version;
  const html = read('index.html').match(/version: '([^']+)'/)[1];
  const changelog = read('CHANGELOG.md').match(/^## \[v([^\]]+)\]/m)[1];
  assert.equal(html, pkg, 'index.html');
  assert.equal(changelog, pkg, 'neuester Eintrag im CHANGELOG');
});
