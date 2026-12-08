// JSON-Antworten der Netlify Functions mit Cache-Steuerung.
//
// Erfolgreiche Antworten hält Netlifys CDN `cacheSeconds` lang vor (getrennt
// nach den Query-Parametern in `vary`, z. B. der Fahrtrichtung), der Browser
// 1 Minute. So treffen Aufrufe kurz hintereinander - Neuladen, Richtung hin
// und zurück - nicht jedes Mal die externen APIs. Fehler werden nie gecacht.
function json(body, { cacheSeconds = 0, vary = [] } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (cacheSeconds > 0) {
    headers['Cache-Control'] = 'public, max-age=60';
    headers['Netlify-CDN-Cache-Control'] = `public, durable, s-maxage=${cacheSeconds}, stale-while-revalidate=60`;
    if (vary.length) headers['Netlify-Vary'] = `query=${vary.join('|')}`;
  } else {
    headers['Cache-Control'] = 'no-store';
  }
  return { statusCode: 200, headers, body: JSON.stringify(body) };
}

// Gültige Fahrtrichtungen. Alles andere lehnen die Functions mit 400 ab:
// Jeder neue `dir`-Wert wäre sonst ein eigener CDN-Cache-Eintrag und damit
// ein Aufruf der externen API (Kontingent von TomTom und Tankerkönig).
const DIRECTIONS = ['H-BS', 'BS-H'];

// Fahrtrichtung aus ?dir=, oder null, wenn sie fehlt oder ungültig ist.
function directionOf(event) {
  const dir = event && event.queryStringParameters && event.queryStringParameters.dir;
  return DIRECTIONS.includes(dir) ? dir : null;
}

function badRequest(message) {
  return {
    statusCode: 400,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    body: JSON.stringify({ status: 'error', message }),
  };
}

module.exports = { json, directionOf, badRequest, DIRECTIONS };
