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

module.exports = { json };
