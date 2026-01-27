exports.handler = async (event) => {
    // IDs holen und säubern
    let rawIds = event.queryStringParameters.ids || "";
    const cleanIds = rawIds.replace(/\s/g, ''); 
    const apiKey = process.env.TK_API_KEY ? process.env.TK_API_KEY.trim() : null;

    if (!cleanIds || !apiKey) return { statusCode: 200, body: JSON.stringify({ status: 'ok', best: { name: "Config fehlt", diesel: 0 } }) };

    try {
        const url = `https://creativecommons.tankerkoenig.de/json/prices.php?ids=${cleanIds}&apikey=${apiKey}`;
        const response = await fetch(url);
        const data = await response.json();

        if (!data.ok) return { statusCode: 200, body: JSON.stringify({ status: 'ok', best: { name: "API Error: " + data.message, diesel: 0 } }) };

        const returnedIDs = Object.keys(data.prices);
        
        // --- DEBUG MODUS ---
        // Wir schauen uns die allererste Station an, die zurückkam.
        if (returnedIDs.length > 0) {
            const firstID = returnedIDs[0];
            const stationData = data.prices[firstID];
            
            // Wir bauen einen String, der uns ALLES verrät
            // Beispiel: "CLOSED | D:false | E10:1.70"
            const status = stationData.status; // "open" oder "closed"
            const diesel = stationData.diesel; // Preis oder "false"
            
            // Mapping Versuchen
            let nameHint = "Unbekannt";
            if (firstID.includes('51d4b')) nameHint = "JET Lehrte";
            else if (firstID.includes('85871')) nameHint = "JET BS";
            else if (firstID.includes('479c7')) nameHint = "HEM Lehrte";
            
            // DAS hier wird auf deinem Handy angezeigt:
            const debugText = `${nameHint} (${status}) D:${diesel}`;

            return {
                statusCode: 200,
                body: JSON.stringify({ 
                    status: 'ok', 
                    best: { 
                        name: debugText, // <--- HIER STEHT DIE WAHRHEIT
                        diesel: (typeof diesel === 'number') ? diesel : 0,
                        e10: 0
                    } 
                })
            };
        }

        return {
            statusCode: 200,
            body: JSON.stringify({ status: 'ok', best: { name: "⚠️ API leer (0 Stationen)", diesel: 0 } })
        };

    } catch (error) {
        return { statusCode: 500, body: JSON.stringify({ error: error.message }) };
    }
};
