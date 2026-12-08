const { json, directionOf, badRequest } = require('../../lib/http');
const { SEARCH, RADIUS_KM, pick } = require('../../lib/fuel');

function error(message) {
    // Nicht cachen: meist ein vorübergehender Fehler
    return json({ status: 'error', message, diesel: null, e10: null });
}

exports.handler = async (event) => {
    const dir = directionOf(event);
    if (!dir) return badRequest('dir muss H-BS oder BS-H sein');
    const apiKey = process.env.TK_API_KEY ? process.env.TK_API_KEY.trim() : null;
    if (!apiKey) return error('Tankerkönig-Key fehlt');

    const { lat, lng } = SEARCH[dir];
    const url = `https://creativecommons.tankerkoenig.de/json/list.php?lat=${lat}&lng=${lng}&rad=${RADIUS_KM}&sort=dist&type=all&apikey=${apiKey}`;

    let data;
    try {
        const res = await fetch(url, {
            headers: { 'User-Agent': 'CommuteSync/0.4' },
            signal: AbortSignal.timeout(8000),
        });
        if (!res.ok) return error(`Tankerkönig antwortet mit ${res.status}`);
        data = await res.json();
    } catch (e) {
        return error(e.name === 'TimeoutError' ? 'Tankerkönig antwortet nicht' : 'Tankerkönig nicht erreichbar');
    }
    if (!data || !data.ok || !Array.isArray(data.stations)) {
        return error((data && data.message) || 'Tankerkönig liefert keine Liste');
    }

    const result = pick(data.stations);
    return json({ status: 'ok', ...result }, { cacheSeconds: 300, vary: ['dir'] });
};
