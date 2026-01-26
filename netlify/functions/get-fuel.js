const fetch = require('node-fetch');

exports.handler = async function(event, context) {
    // Hol den API-Key aus den Netlify Environment Variables
    const API_KEY = process.env.TANKERKOENIG_API_KEY;
    const stationId = event.queryStringParameters.id;

    if (!stationId) {
        return { statusCode: 400, body: "Station ID fehlt" };
    }

    // Tankerkönig API URL (Detail-Abfrage für eine Tankstelle)
    const url = `https://creativecommons.tankerkoenig.de/json/detail.php?id=${stationId}&apikey=${API_KEY}`;

    try {
        const response = await fetch(url);
        const data = await response.json();

        return {
            statusCode: 200,
            headers: {
                "Content-Type": "application/json",
                "Access-Control-Allow-Origin": "*" // Erlaubt deiner Website den Zugriff
            },
            body: JSON.stringify(data)
        };
    } catch (error) {
        return {
            statusCode: 500,
            body: JSON.stringify({ error: "Fehler beim Abrufen der Preise" })
        };
    }
};
