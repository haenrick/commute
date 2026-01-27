exports.handler = async (event) => {
    const direction = event.queryStringParameters.dir || "H-BS";
    const apiKey = process.env.TK_API_KEY ? process.env.TK_API_KEY.trim() : null;

    if (!apiKey) {
        return { statusCode: 200, body: JSON.stringify({ status: 'error', best: { name: "API Key fehlt", diesel: 0 } }) };
    }

    let lat, lng, regionName;

    // Koordinaten etwas zentrierter setzen
    if (direction === 'BS-H') {
        // Südroute: Wir suchen primär um Hildesheim (A7/A39 Schnittstelle)
        // statt nur in Braunschweig West. Das deckt die Route besser ab.
        lat = 52.15; // Hildesheim Höhe
        lng = 9.95;
        regionName = "Hildesheim (Südroute)";
    } else {
        // Lehrte Zentrum (besser als A2 Hämelerwald)
        lat = 52.37;
        lng = 9.97;
        regionName = "Lehrte";
    }

    try {
        // 1. Haupt-Suchpunkt (Route)
        const points = [{ lat, lng }];
        // 2. Zusatz-Punkt entfernt (auf User-Wunsch für Stabilität)

        let allStations = [];
        let debugErrors = [];

        // SEQUENTIELLE ABFRAGE (um Rate Limits zu vermeiden)
        for (const p of points) {
            try {
                // Radius: Default 15km, oder spezifisch für den Punkt
                const radius = p.rad || 15;
                const url = `https://creativecommons.tankerkoenig.de/json/list.php?lat=${p.lat}&lng=${p.lng}&rad=${radius}&sort=dist&type=all&apikey=${apiKey}`;

                const res = await fetch(url, {
                    headers: { 'User-Agent': 'CommuteSync/0.3' }
                });

                const text = await res.text();

                if (!res.ok) {
                    debugErrors.push(`HTTP ${res.status}`);
                    continue;
                }

                try {
                    const json = JSON.parse(text);
                    if (json.ok && json.stations) {
                        allStations = allStations.concat(json.stations);
                    } else {
                        debugErrors.push(json.message || "API Error");
                    }
                } catch (e) {
                    debugErrors.push("Invalid JSON");
                }
            } catch (err) {
                debugErrors.push(err.message || "Fetch Error");
            }
        }

        // Deduplizierung basierend auf ID
        const uniqueStations = Array.from(new Map(allStations.map(s => [s.id, s])).values());

        // Alle Stationen durchgehen
        let bestStation = null;
        let minPrice = Infinity;

        // Falls die Liste leer ist
        if (uniqueStations.length === 0) {
            return {
                statusCode: 200,
                body: JSON.stringify({
                    status: 'ok',
                    best: {
                        name: `Keine Stationen gefunden. (${debugErrors.join(", ")})`,
                        diesel: 0,
                        e10: 0
                    }
                })
            };
        }

        uniqueStations.forEach(s => {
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
