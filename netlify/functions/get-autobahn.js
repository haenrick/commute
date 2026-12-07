// Baustellen, Sperrungen und Staus auf der A2 zwischen Hannover und
// Braunschweig, für die gewählte Fahrtrichtung (?dir=H-BS | BS-H).
const { buildNotices, fetchRaw } = require('../../lib/autobahn');
const { json } = require('../../lib/http');

// Warmer Lambda-Container: Antworten der API 5 Minuten wiederverwenden.
let cache = null;
const CACHE_MS = 5 * 60e3;

exports.handler = async (event) => {
    const dir = (event.queryStringParameters && event.queryStringParameters.dir) === 'BS-H' ? 'BS-H' : 'H-BS';

    try {
        if (!cache || Date.now() - cache.at > CACHE_MS) {
            cache = { at: Date.now(), raw: await fetchRaw() };
        }
        const notices = buildNotices(cache.raw, dir, new Date());
        return json({ status: 'ok', fetchedAt: new Date(cache.at).toISOString(), notices }, { cacheSeconds: 300, vary: ['dir'] });
    } catch (error) {
        // Wie bei get-traffic: Frontend soll nicht crashen.
        return json({ status: 'error', message: error.message, notices: [] });
    }
};
