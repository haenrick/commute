exports.handler = async (event) => {
    // Wir lesen jetzt die Richtung (dir) statt ids
    // Erwartet: "H-BS" oder "BS-H"
    const direction = event.queryStringParameters.dir || "H-BS";
    const apiKey = process.env.TK_API_KEY ? process.env.TK_API_KEY.trim() : null;

    if (!apiKey) {
        return { statusCode: 200, body: JSON.stringify({ status: 'error', message: "API Key fehlt" }) };
    }

    // Koordinaten festlegen
    let lat, lng, regionName;

    if (direction === 'BS-H') {
        // Start in Braunschweig -> Wir suchen in BS (Weststadt/Lehndorf)
        lat = 52.26; 
        lng = 10.50; 
        regionName = "Braunschweig";
    } else {
        // Start in Hannover -> Wir suchen in Lehrte (A2 Auffahrt)
        lat = 52.38; 
        lng = 10.03; 
        regionName = "Lehrte (A2)";
    }

    try {
        // Radius-Suche (5km)
        const url = `https://creativecommons.tankerkoenig.de/json/list.php?lat=${lat}&lng=${lng}&rad=5&sort=price&type=diesel&apikey=${apiKey}`;
        
        const response = await fetch(url);
        const data = await response.json();

        if (!data.ok) {
            return { statusCode: 200, body: JSON.stringify({ status: 'error', message: data.message }) };
        }

        // Suche die Günstigste (die Liste ist dank sort=price schon sortiert!)
        // Wir nehmen die erste, die einen Preis hat.
        let bestStation = null;
        
        // Filter: Station muss existieren und einen Diesel-Preis haben (nicht false/null)
        const validStations = data.stations.filter(s => s.diesel && typeof s.diesel === 'number');

        // 1. Priorität: Offene Stationen
        const openStations = validStations.filter(s => s.isOpen);
        
        if (openStations.length > 0) {
            const winner = openStations[0];
            bestStation = {
                name: winner.brand + ' ' + winner.place,
                diesel: winner.diesel,
                e10: winner.e10
            };
        } else if (validStations.length > 0) {
            // 2. Priorität: Geschlossene Stationen (besser als nichts)
            const winner = validStations[0];
            bestStation = {
                name: "(Zu) " + winner.brand + ' ' + winner.place,
                diesel: winner.diesel,
                e10: winner.e10
            };
        }

        if (!bestStation) {
            bestStation = {
                name: "Keine Preise in " + regionName,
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
