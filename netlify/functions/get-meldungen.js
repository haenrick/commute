// Meldungen für die Pendelstrecke aus beiden Quellen, zusammengeführt
// (lib/merge.js), für die gewählte Fahrtrichtung (?dir=H-BS | BS-H).
//   - Die Autobahn GmbH (verkehr.autobahn.de, ohne Key): Baustellen mit
//     Zeitfenstern, Sperrungen, Staus
//   - TomTom Traffic Incidents v5 (TOMTOM_API_KEY): Live-Staus, Unfälle
// Fällt eine Quelle aus, kommen die Meldungen der anderen trotzdem; `sources`
// sagt dem Frontend, welche fehlt (keine falsche Entwarnung).
const { buildNotices, fetchRaw } = require('../../lib/autobahn');
const { buildUrl, toReports } = require('../../lib/tomtom');
const { mergeNotices } = require('../../lib/merge');
const { json, directionOf, badRequest } = require('../../lib/http');

// Warmer Lambda-Container: Antworten der Autobahn-API 5 Minuten wiederverwenden,
// unvollständige (einzelne Abfragen fehlgeschlagen) nur 1 Minute.
let autobahnCache = null;
const AUTOBAHN_CACHE_MS = 5 * 60e3;
const AUTOBAHN_PARTIAL_CACHE_MS = 60e3;
const TOMTOM_TIMEOUT_MS = 8000;

async function loadAutobahn() {
    const maxAge = autobahnCache && autobahnCache.raw.missing.length ? AUTOBAHN_PARTIAL_CACHE_MS : AUTOBAHN_CACHE_MS;
    if (!autobahnCache || Date.now() - autobahnCache.at > maxAge) {
        autobahnCache = { at: Date.now(), raw: await fetchRaw() };
    }
    return autobahnCache;
}

async function loadTomTom() {
    const key = process.env.TOMTOM_API_KEY ? process.env.TOMTOM_API_KEY.trim() : null;
    if (!key) throw new Error('TOMTOM_API_KEY fehlt');
    let res;
    try {
        res = await fetch(buildUrl(key), { signal: AbortSignal.timeout(TOMTOM_TIMEOUT_MS) });
    } catch (e) {
        // Fehlertext könnte die URL mit Key enthalten
        throw new Error(e.name === 'TimeoutError' ? 'TomTom antwortet nicht' : 'TomTom nicht erreichbar');
    }
    // Statuscode reicht zur Diagnose; die URL enthält den Key und wird nie ausgegeben.
    if (!res.ok) throw new Error(`TomTom antwortet mit ${res.status}`);
    return res.json();
}

exports.handler = async (event) => {
    const dir = directionOf(event);
    if (!dir) return badRequest('dir muss H-BS oder BS-H sein');
    const now = new Date();
    const [ab, tt] = await Promise.allSettled([loadAutobahn(), loadTomTom()]);

    const sources = {
        autobahn: ab.status !== 'fulfilled' ? { status: 'error', error: ab.reason.message }
            : ab.value.raw.missing.length ? { status: 'partial', missing: ab.value.raw.missing }
            : { status: 'ok' },
        tomtom: tt.status === 'fulfilled' ? { status: 'ok' } : { status: 'error', error: tt.reason.message },
    };
    let notices = [];
    try {
        const autobahn = ab.status === 'fulfilled' ? buildNotices(ab.value.raw, dir, now) : [];
        const tomtom = tt.status === 'fulfilled' ? toReports(tt.value, dir) : [];
        notices = mergeNotices(autobahn, tomtom, dir);
    } catch (e) {
        return json({ status: 'error', message: e.message, sources, notices: [] });
    }

    const complete = sources.autobahn.status === 'ok' && sources.tomtom.status === 'ok';
    return json({
        status: complete ? 'ok' : 'partial',
        fetchedAt: (ab.status === 'fulfilled' ? new Date(ab.value.at) : now).toISOString(),
        sources,
        notices,
    // Nur vollständige Antworten cachen: Ausfälle sollen sich schnell erholen.
    }, complete ? { cacheSeconds: 180, vary: ['dir'] } : {});
};
