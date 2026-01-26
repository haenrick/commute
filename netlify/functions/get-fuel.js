exports.handler = async (event) => {
    const ids = event.queryStringParameters.ids;
    // Greift sicher auf den Key in Netlify zu:
    const apiKey = process.env.TK_API_KEY; 

    if (!ids || !apiKey) {
        return { statusCode: 400, body: JSON.stringify({ error: 'IDs oder Key fehlen' }) };
    }

    try {
        const url = `https://creativecommons.tankerkoenig.de/json/prices.php?ids=${ids}&apikey=${apiKey}`;
        const response = await fetch(url);
        const data = await response.json();

        if (data.ok) {
            // Wir suchen die günstigste aus der Liste
            const prices = data.prices;
            const idList = ids.split(',');
            let best = null;
            let minPrice = Infinity;

            idList.forEach(id => {
                const s = prices[id];
                if (s && s.status === 'open' && s.diesel < minPrice) {
                    minPrice = s.diesel;
                    best = {
                        name: id.startsWith('51d4b') ? 'JET Lehrte' : 'Station', // Namen-Mapping
                        diesel: s.diesel,
                        e10: s.e10
                    };
                }
            });

            return {
                statusCode: 200,
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ status: 'ok', best: best })
            };
        }
        throw new Error('API Fehler');
    } catch (error) {
        return { statusCode: 500, body: JSON.stringify({ error: error.message }) };
    }
};
