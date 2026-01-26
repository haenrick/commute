exports.handler = async (event) => {
    const ids = event.queryStringParameters.ids;
    const apiKey = process.env.TK_API_KEY; 

    if (!ids || !apiKey) {
        return { statusCode: 400, body: JSON.stringify({ error: 'IDs oder Key fehlen' }) };
    }

    try {
        const url = `https://creativecommons.tankerkoenig.de/json/prices.php?ids=${ids}&apikey=${apiKey}`;
        const response = await fetch(url);
        const data = await response.json();

        let bestStation = null;
        let minPrice = Infinity;

        // ECHTE DATEN PRÜFEN
        if (data.ok) {
            const prices = data.prices;
            const idList = ids.split(',');
            
            idList.forEach(id => {
                const s = prices[id];
                // Wir nehmen jeden Preis, der größer als 0 ist
                if (s && s.diesel && s.diesel > 0 && s.diesel < minPrice) {
                    minPrice = s.diesel;
                    bestStation = {
                        name: (s.status === 'open' ? '' : '(Zu) ') + (
                              id.startsWith('51d4b') ? 'JET Lehrte' : 
                              id.startsWith('85871') ? 'JET BS Hamburger Str.' : 
                              id.startsWith('479c7') ? 'HEM Lehrte' : 
                              id.startsWith('2a884') ? 'HEM BS Celler Str.' : 'Station'),
                        diesel: s.diesel,
                        e10: s.e10
                    };
                }
            });
        }

        // *** DEBUG / NACHT-MODUS ***
        // Wenn keine Station gefunden wurde (weil alle zu sind oder API leer),
        // geben wir eine Test-Station zurück.
        if (!bestStation) {
            bestStation = {
                name: "⚠️ DEBUG: Alles zu / API leer",
                diesel: 1.55, // Test-Preis
                e10: 1.65     // Test-Preis
            };
        }

        return {
            statusCode: 200,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ status: 'ok', best: bestStation })
        };

    } catch (error) {
        return { statusCode: 500, body: JSON.stringify({ error: error.message }) };
    }
};
