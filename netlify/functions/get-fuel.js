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

        if (data.ok) {
            const prices = data.prices;
            const idList = ids.split(',');
            let bestStation = null;
            let minPrice = Infinity;

            idList.forEach(id => {
                const s = prices[id];
                // ÄNDERUNG: Wir prüfen NICHT mehr auf s.status === 'open'
                // Damit du auch nachts Preise siehst!
                if (s && s.diesel && s.diesel < minPrice) {
                    minPrice = s.diesel;
                    bestStation = {
                        // Wir fügen (Zu) hinzu, wenn sie eigentlich geschlossen ist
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

            return {
                statusCode: 200,
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ status: 'ok', best: bestStation })
            };
        }
        throw new Error('API Fehler');
    } catch (error) {
        return { statusCode: 500, body: JSON.stringify({ error: error.message }) };
    }
};
