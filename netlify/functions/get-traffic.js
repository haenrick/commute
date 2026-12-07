// Verkehrsmeldungen von TomTom (Traffic Incident Details API v5) für die
// Pendelstrecke, gefiltert auf die Fahrtrichtung (?dir=H-BS | BS-H).
// Baustellen/Sperrungen der Autobahn GmbH liefert get-autobahn.
const { buildUrl, toReports } = require('../../lib/tomtom');

exports.handler = async (event) => {
    const key = process.env.TOMTOM_API_KEY ? process.env.TOMTOM_API_KEY.trim() : null;
    const dirParam = event.queryStringParameters && event.queryStringParameters.dir;
    const dir = dirParam === 'BS-H' || dirParam === 'H-BS' ? dirParam : null;
    const reply = (body) => ({
        statusCode: 200,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
    });

    if (!key) return reply({ status: 'clean', messages: [], info: 'TOMTOM_API_KEY fehlt' });

    try {
        const res = await fetch(buildUrl(key));
        if (!res.ok) {
            // Statuscode reicht zur Diagnose; die URL enthält den Key und wird nicht ausgegeben.
            return reply({ status: 'clean', messages: [], error: `TomTom antwortet mit ${res.status}` });
        }
        const messages = toReports(await res.json(), dir);
        return reply({ status: messages.length > 0 ? 'warning' : 'clean', messages });
    } catch (error) {
        // Fehler abfangen, damit Frontend nicht crasht
        return reply({ status: 'clean', messages: [], error: 'TomTom nicht erreichbar' });
    }
};
