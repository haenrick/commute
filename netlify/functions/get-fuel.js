exports.handler = async function(event, context) {
    // API-Key aus den Netlify-Einstellungen
    const API_KEY = process.env.TANKERKOENIG_API_KEY;
    const stationId = event.queryStringParameters.id;

    if (!stationId) {
        return { statusCode: 400, body: JSON.stringify({ error: "Station ID fehlt" }) };
    }

    const url = `https://creativecommons.tankerkoenig.de/json/detail.php?id=${stationId}&apikey=${API_KEY}`;

    try {
        // Wir nutzen das eingebaute fetch (kein require nötig!)
        const response = await fetch(url);
        const data = await response.json();

        return {
            statusCode: 200,
            headers: {
                "Content-Type": "application/json",
                "Access-Control-Allow-Origin": "*"
            },
            body: JSON.stringify(data)
        };
    } catch (error) {
        return {
            statusCode: 500,
            body: JSON.stringify({ error: "Server-Fehler beim Abrufen der Preise" })
        };
    }
};
