// Baustellen, Sperrungen und Staus auf der A2 zwischen Hannover und
// Braunschweig, für die gewählte Fahrtrichtung (?dir=H-BS | BS-H).
const { buildNotices, fetchRaw } = require('../../lib/autobahn');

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
        return {
            statusCode: 200,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status: 'ok', fetchedAt: new Date(cache.at).toISOString(), notices })
        };
    } catch (error) {
        // Wie bei get-traffic: Frontend soll nicht crashen.
        return {
            statusCode: 200,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status: 'error', message: error.message, notices: [] })
        };
    }
};
