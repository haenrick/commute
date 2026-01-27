exports.handler = async (event) => {
    // Wir nehmen die IDs aus der URL und reinigen sie von Leerzeichen
    let rawIds = event.queryStringParameters.ids || "";
    // Entferne alle Leerzeichen und Zeilenumbrüche
    const cleanIds = rawIds.replace(/\s/g, ''); 
    
    const apiKey = process.env.TK_API_KEY ? process.env.TK_API_KEY.trim() : null;

    if (!cleanIds || !apiKey) {
        return { statusCode: 200, body: JSON.stringify({ status: 'ok', best: { name: "⚠️ Config fehlt", diesel: 0 } }) };
    }

    try {
        const url = `https://creativecommons.tankerkoenig.de/json/prices.php?ids=${cleanIds}&apikey=${apiKey}`;
        const response = await fetch(url);
        const data = await response.json();

        if (!data.ok) {
            return { statusCode: 200, body: JSON.stringify({ status: 'ok', best: { name: "⚠️ API Error: " + data.message, diesel: 0 } }) };
        }

        // --- HIER IST DIE MAGIE ---
        // Statt gezielt zu suchen, schauen wir uns einfach alles an, was zurückkam.
        const returnedStations = Object.keys(data.prices); // Liste aller IDs, die die API gesendet hat
        
        let bestStation = null;
        let minPrice = Infinity;

        // Wir gehen durch jede Station, die die API kennt
        returnedStations.forEach(id => {
            const s = data.prices[id];
            
            // Preis sicher als Zahl lesen
            const dieselPrice = parseFloat(s.diesel); 
            const e10Price = parseFloat(s.e10);

            // Prüfen ob Preis gültig (> 0) und besser als bisheriges Minimum
            if (!isNaN(dieselPrice) && dieselPrice > 0 && dieselPrice < minPrice) {
                minPrice = dieselPrice;
                const isOpen = s.status === 'open';

                // Namen zuordnen (wir prüfen nur Teile der ID, das ist sicherer)
                let realName = 'Unbekannte Station';
                if (id.includes('51d4b')) realName = 'JET Lehrte';
                else if (id.includes('85871')) realName = 'JET BS Ham. Str.';
                else if (id.includes('479c7')) realName = 'HEM Lehrte';
                else if (id.includes('2a884')) realName = 'HEM BS Celler Str.';
                else realName = 'Station ' + id.substring(0,4);

                bestStation = {
                    name: isOpen ? realName : `(Zu) ${realName}`,
                    diesel: dieselPrice,
                    e10: e10Price
                };
            }
        });

        // Wenn immer noch nichts gefunden wurde (z.B. alle Preise fehlen)
        if (!bestStation) {
            // Debug: Wir zeigen an, wie viele Stationen die API zurückgab
            bestStation = {
                name: `⚠️ Keine Preise (API lieferte ${returnedStations.length} Stationen)`,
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
