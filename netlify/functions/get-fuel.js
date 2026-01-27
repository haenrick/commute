exports.handler = async (event) => {
    const direction = event.queryStringParameters.dir || "H-BS";
    const apiKey = process.env.TK_API_KEY ? process.env.TK_API_KEY.trim() : null;

    if (!apiKey) {
        return { statusCode: 200, body: JSON.stringify({ status: 'error', best: { name: "API Key fehlt", diesel: 0 } }) };
    }

    let lat, lng, regionName;

    // Koordinaten etwas zentrierter setzen
    if (direction === 'BS-H') {
        // Braunschweig Zentrum/West
        lat = 52.26;
        lng = 10.51;
        regionName = "Braunschweig";
    } else {
        // Lehrte Zentrum (besser als A2 Hämelerwald)
        lat = 52.37;
        lng = 9.97;
        regionName = "Lehrte";
    }

    try {
        // Radius auf 15km erhöht! type=all für maximale Trefferquote.
        // User-Agent Header für Stabilität.
        const url = `https://creativecommons.tankerkoenig.de/json/list.php?lat=${lat}&lng=${lng}&rad=15&sort=dist&type=all&apikey=${apiKey}`;

        const response = await fetch(url, {
            headers: { 'User-Agent': 'CommuteSync/0.3' }
        });

        const text = await response.text();

        if (!response.ok) {
            return { statusCode: 200, body: JSON.stringify({ status: 'error', best: { name: `API Error ${response.status}`, diesel: 0 } }) };
        }

        let data;
        try {
            data = JSON.parse(text);
        } catch (e) {
            return { statusCode: 200, body: JSON.stringify({ status: 'error', best: { name: "API Error (Invalid JSON)", diesel: 0 } }) };
        }

        if (!data.ok) {
            return { statusCode: 200, body: JSON.stringify({ status: 'error', best: { name: "API: " + data.message, diesel: 0 } }) };
        }

        // Alle Stationen durchgehen
        let bestStation = null;
        let minPrice = Infinity;

        // Falls die Liste leer ist, geben wir das direkt aus
        if (!data.stations || data.stations.length === 0) {
            return {
                statusCode: 200,
                body: JSON.stringify({
                    status: 'ok',
                    best: { name: `0 Stationen in ${regionName} (Rad: 15km)`, diesel: 0, e10: 0 }
                })
            };
        }

        data.stations.forEach(s => {
            // ROBUSTE PREIS-ERKENNUNG
            // Wir wandeln alles in Zahlen um, egal was kommt
            const diesel = parseFloat(s.diesel);
            const e10 = parseFloat(s.e10);

            // Prüfen ob Dieselpreis existiert (> 0)
            if (!isNaN(diesel) && diesel > 0) {
                // Wenn günstiger als bisheriges Minimum
                if (diesel < minPrice) {
                    minPrice = diesel;

                    // Wir bevorzugen offene, nehmen aber auch geschlossene (Fallback)
                    const isOpen = s.isOpen;

                    // Dauer für Umweg berechnen (Hin- und Rückweg)
                    // Heuristik: Distanz * 2 / 40km/h (Schnitt für Abfahrt/Stadt) * 60 Min
                    const distFn = s.dist || 0; // Distanz vom Suchpunkt
                    const detourKm = distFn * 2;
                    const detourMinutes = Math.ceil((detourKm / 40) * 60);

                    let detourText = "";
                    if (detourMinutes <= 2) {
                        detourText = "Kein nennenswerter Umweg! ⚡️";
                    } else {
                        detourText = `Du brauchst ca. ${detourMinutes} Min. für den Umweg, sparst aber bares Geld! 💸`;
                    }

                    bestStation = {
                        name: (isOpen ? "" : "(Zu) ") + s.brand + " " + s.place,
                        diesel: diesel,
                        e10: e10,
                        lat: s.lat,
                        lng: s.lng,
                        detourInfo: detourText
                    };
                }
            }
        });

        if (!bestStation) {
            bestStation = {
                name: `Keine Diesel-Preise (${data.stations.length} Stationen gef.)`,
                diesel: 0,
                e10: 0,
                detourInfo: ""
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
