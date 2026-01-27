exports.handler = async (event) => {
    const ids = event.queryStringParameters.ids;
    // .trim() entfernt versehentliche Leerzeichen am Key
    const apiKey = process.env.TK_API_KEY ? process.env.TK_API_KEY.trim() : null; 

    if (!ids || !apiKey) {
        return { 
            statusCode: 200, 
            body: JSON.stringify({ 
                status: 'ok', 
                best: { name: "⚠️ FEHLER: Key fehlt in Netlify", diesel: 0, e10: 0 } 
            }) 
        };
    }

    try {
        const url = `https://creativecommons.tankerkoenig.de/json/prices.php?ids=${ids}&apikey=${apiKey}`;
        const response = await fetch(url);
        const data = await response.json();

        // 1. DER WICHTIGSTE CHECK: Hat Tankerkönig "Nein" gesagt?
        if (!data.ok) {
            return {
                statusCode: 200,
                body: JSON.stringify({
                    status: 'ok',
                    best: { 
                        // Wir schreiben den echten Fehler direkt in den Namen!
                        name: "⚠️ API Sagt: " + data.message, 
                        diesel: 0, 
                        e10: 0 
                    }
                })
            };
        }

        // 2. Daten verarbeiten
        const prices = data.prices;
        const idList = ids.split(',').map(id => id.trim()); // Leerzeichen entfernen!
        let bestStation = null;
        let minPrice = Infinity;

        idList.forEach(id => {
            const s = prices[id];
            if (s) { // Existiert die ID in der Antwort?
                // Wir nehmen ALLES was eine Zahl ist, egal ob offen oder zu
                const dieselPrice = parseFloat(s.diesel); 
                
                // Debugging: Auch geschlossene Stationen mit Preisen akzeptieren
                if (typeof s.diesel !== 'undefined') {
                    if (dieselPrice < minPrice) {
                        minPrice = dieselPrice;
                        const isOpen = s.status === 'open';
                        
                        let realName = 'Station';
                        if (id.startsWith('51d4b')) realName = 'JET Lehrte';
                        else if (id.startsWith('85871')) realName = 'JET BS Ham. Str.';
                        else if (id.startsWith('479c7')) realName = 'HEM Lehrte';
                        else if (id.startsWith('2a884')) realName = 'HEM BS Celler Str.';

                        bestStation = {
                            name: isOpen ? realName : `(Zu) ${realName}`,
                            diesel: dieselPrice,
                            e10: s.e10
                        };
                    }
                }
            }
        });

        // Fallback: Wenn IDs in der Liste waren, aber Tankerkönig sie nicht kennt
        if (!bestStation) {
            // Wir prüfen die erste ID, um zu sehen, was los ist
            const firstID = idList[0];
            const debugInfo = prices[firstID] ? "Daten da, aber Logik falsch" : "ID nicht in API-Antwort";
            
            bestStation = {
                name: "⚠️ " + debugInfo,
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
        return { 
            statusCode: 200, 
            body: JSON.stringify({ 
                status: 'ok', 
                best: { name: "⚠️ Crash: " + error.message, diesel: 0, e10: 0 } 
            }) 
        };
    }
};
