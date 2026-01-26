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

        if (data.ok) {
            const prices = data.prices;
            const idList = ids.split(',');

            // Wir suchen die beste Station
            idList.forEach(id => {
                const s = prices[id];
                
                // Sicherheitscheck: Existiert die Station und hat sie einen Preis?
                if (s && s.diesel) {
                    // Logik: Wir bevorzugen offene Stationen. 
                    // Aber wenn wir noch gar keine haben, nehmen wir auch eine geschlossene.
                    // Oder wenn wir schon eine haben, nehmen wir eine günstigere.
                    
                    const isBetterPrice = s.diesel < minPrice;
                    const isOpen = s.status === 'open';
                    
                    // Wenn wir noch gar nichts haben ODER der neue Preis besser ist
                    if (!bestStation || isBetterPrice) {
                         // Mapping der Namen
                        const realName = id.startsWith('51d4b') ? 'JET Lehrte' : 
                                         id.startsWith('85871') ? 'JET BS Hamburger Str.' : 
                                         id.startsWith('479c7') ? 'HEM Lehrte' : 
                                         id.startsWith('2a884') ? 'HEM BS Celler Str.' : 'Station';

                        minPrice = s.diesel;
                        bestStation = {
                            name: isOpen ? realName : `(Zu) ${realName}`,
                            diesel: s.diesel,
                            e10: s.e10
                        };
                    }
                }
            });
        }

        // FALLBACK: Wenn wirklich gar keine Daten kamen (passiert nachts oft)
        if (!bestStation) {
            bestStation = {
                name: "Alle geschlossen",
                diesel: 0, 
                e10: 0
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
