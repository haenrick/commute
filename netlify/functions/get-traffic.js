// Verkehrsmeldungen von TomTom (Traffic Incident Details API v5) für die
// Pendelstrecke, gefiltert auf die Fahrtrichtung (?dir=H-BS | BS-H).
// Baustellen/Sperrungen der Autobahn GmbH liefert get-autobahn.
const { buildUrl, toReports } = require('../../lib/tomtom');
const { json } = require('../../lib/http');

exports.handler = async (event) => {
    const key = process.env.TOMTOM_API_KEY ? process.env.TOMTOM_API_KEY.trim() : null;
    const dirParam = event.queryStringParameters && event.queryStringParameters.dir;
    const dir = dirParam === 'BS-H' || dirParam === 'H-BS' ? dirParam : null;
    // status 'error' (nie gecacht): das Frontend zeigt dann „TomTom nicht verfügbar“
    // statt einer falschen Entwarnung.
    if (!key) return json({ status: 'error', messages: [], error: 'TOMTOM_API_KEY fehlt' });

    try {
        const res = await fetch(buildUrl(key));
        if (!res.ok) {
            // Statuscode reicht zur Diagnose; die URL enthält den Key und wird nicht ausgegeben.
            return json({ status: 'error', messages: [], error: `TomTom antwortet mit ${res.status}` });
        }
        const messages = toReports(await res.json(), dir);
        return json({ status: messages.length > 0 ? 'warning' : 'clean', messages }, { cacheSeconds: 180, vary: ['dir'] });
    } catch (error) {
        return json({ status: 'error', messages: [], error: 'TomTom nicht erreichbar' });
    }
};
