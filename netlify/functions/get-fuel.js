exports.handler = async (event) => {
    const ids = event.queryStringParameters.ids || "";
    const apiKey = process.env.TK_API_KEY ? process.env.TK_API_KEY.trim() : null;

    if (!apiKey) {
        return { statusCode: 200, body: JSON.stringify({ status: 'error', best: { name: "⚠️ API Key fehlt", diesel: 0 } }) };
    }

    // WIR ERKENNEN DIE RICHTUNG ANHAND DER ALTEN IDs
    // H-BS Route (Startet meist mit 51d4b... oder Lehrte-IDs)
    // Wir setzen den Suchpunkt zentral an die A2 bei Lehrte/Hämelerwald
    let lat = 52.375; 
    let lng = 10.050; // Bereich Lehrte/Hämelerwald
    let regionName = "A2 Lehrte";

    // Wenn die Anfrage aus Braunschweig kommt (BS-H Route)
    // Erkennbar an IDs, die mit 85871... oder 2a884... anfangen
    if (ids.includes('85871') || ids.includes('2a884')) {
        lat = 52.28; 
        lng = 10.52; // Bereich Braunschweig
        regionName = "Braunschweig";
    }

    try {
        // Radius-Suche (10km) statt ID-Suche
        // sort=price sortiert automatisch den günstigsten nach oben
        const url = `https://creativecommons.tankerkoenig.de/json/list.php?lat=${lat}&lng=${lng}&rad=10&sort=price&type=diesel&apikey=${apiKey}`;
        
        const response = await fetch(url);
        const data = await response.json();

        if (!data.ok) {
            return { statusCode: 200, body: JSON.stringify({ status: 'ok', best: { name: "⚠️ " + data.message, diesel: 0 } }) };
        }

        // Wir haben jetzt eine Liste aller Tankstellen im Umkreis, sortiert nach Preis
        // Wir suchen die erste, die geöffnet ist.
        let bestStation = null;

        // Versuche, die günstigste OFFENE Station zu finden
        const openStations = data.stations.filter(s => s.isOpen);
        
        if (openStations.length > 0) {
            // Die Liste ist schon nach Preis sortiert, also ist die erste die beste
            const winner = openStations[0];
            bestStation = {
                name: winner.brand + ' ' + winner.place, // z.B. "JET Lehrte"
                diesel: winner.diesel,
                e10: winner.e10
            };
        } else {
            // Wenn ALLES zu hat (Nachts), nehmen wir die günstigste geschlossene
            if (data.stations.length > 0) {
                const winner = data.stations[0]; // Immer noch die billigste, aber zu
                bestStation = {
                    name: "(Zu) " + winner.brand + ' ' + winner.place,
                    diesel: winner.diesel,
                    e10: winner.e10
                };
            }
        }

        // Notfall: Keine Stationen gefunden
        if (!bestStation) {
            bestStation = {
                name: "Keine Stationen in " + regionName,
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
