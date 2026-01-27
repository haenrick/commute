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
        // A2 Korridor Punkte (Hannover -> Braunschweig)
        // 1. Hannover City (Zentrum/List)
        // 2. Hannover-Ost / Lehrte (A2 Start)
        // 3. Peine / Hämelerwald (Mitte)
        // 4. Braunschweig West / Lehndorf (Ende)
        const searchPoints = [
            { lat: 52.376, lng: 9.732 },  // H-City
            { lat: 52.390, lng: 9.960 },  // H-Ost/Lehrte
            { lat: 52.330, lng: 10.190 }, // Peine
            { lat: 52.280, lng: 10.520 }  // BS-West
        ];

        // Alle Abfragen parallel starten (10km Radius für Überlappung)
        // Alle Abfragen parallel starten (10km Radius für Überlappung)
        // Alle Abfragen parallel starten (10km Radius für Überlappung)
        // ACHTUNG: Parallele Abfragen führen zu "503 Rate Limit Exceeded".
        // Daher schalten wir um auf SEQUENTIELLE Abfrage.
        const results = [];

        for (const p of searchPoints) {
            try {
                // API-Key wird oben aus Env gelesen. 
                const res = await fetch(`https://creativecommons.tankerkoenig.de/json/list.php?lat=${p.lat}&lng=${p.lng}&rad=10&sort=dist&type=all&apikey=${apiKey}`, {
                    headers: { 'User-Agent': 'CommuteSync/0.3' }
                });

                const text = await res.text();

                if (!res.ok) {
                    results.push({ status: "rejected", reason: `HTTP ${res.status}: ${text.substring(0, 50)}` });
                } else {
                    try {
                        const json = JSON.parse(text);
                        results.push({ status: "fulfilled", value: json });
                    } catch (e) {
                        results.push({ status: "rejected", reason: "Invalid JSON" });
                    }
                }
            } catch (err) {
                results.push({ status: "rejected", reason: err.message || "Fetch Error" });
            }
        }

        // Alle Stationen in einen Array werfen
        let allStations = [];
        let debugErrors = [];

        results.forEach(result => {
            // Nur erfolgreiche Requests (fulfilled) betrachten
            if (result.status === "fulfilled") {
                const data = result.value;
                if (data && (data.ok === true || data.ok === "true") && data.stations) {
                    allStations = allStations.concat(data.stations);
                } else {
                    debugErrors.push(data.message || data.error || "Unknown API Error");
                }
            } else {
                debugErrors.push(result.reason || "Request failed");
            }
        });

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
                        name: `Keine Stationen gefunden. Errors: ${debugErrors.join(", ")}`,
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
                    const distFn = s.dist || 0; // Distanz vom Suchpunkt (der auf der Route liegt)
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
                name: `Keine Diesel-Preise (${uniqueStations.length} Stationen gef.)`,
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
