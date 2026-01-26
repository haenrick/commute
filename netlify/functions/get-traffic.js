exports.handler = async (event) => {
    const tomtomKey = process.env.TOMTOM_API_KEY;

    // Koordinaten-Box für Hannover <-> Braunschweig
    // (Damit wir keine Meldungen aus Berlin oder Dortmund bekommen)
    const BBOX = "9.6,52.15,10.7,52.45"; 

    try {
        // 1. Parallel beide Quellen abfragen
        const [autobahnRes, tomtomRes] = await Promise.all([
            fetch("https://traffic.autobahn.de/api/v1/warning/A2"),
            fetch(`https://api.tomtom.com/traffic/services/5/incidentDetails?key=${tomtomKey}&bbox=${BBOX}&fields={incidents{type,geometry{type,coordinates},details{head,magnitudeOfDelay}}}&language=de-DE`)
        ]);

        const autobahnData = await autobahnRes.json();
        const tomtomData = await tomtomRes.json();

        let mergedReports = [];

        // --- QUELLE 1: AUTOBAHN GMBH (Offizielle Warnungen) ---
        if (autobahnData.warning) {
            autobahnData.warning.forEach(w => {
                // Einfacher Text-Filter für unsere Region
                const text = w.description.join(" ") + w.subtitle;
                if (text.includes("Hannover") || text.includes("Braunschweig") || text.includes("Lehrte") || text.includes("Peine") || text.includes("Hämelerwald")) {
                    mergedReports.push({
                        source: "Bund",
                        icon: "⚠️",
                        title: w.title || "Gefahr",
                        desc: w.subtitle + ": " + w.description[0],
                        road: "A2"
                    });
                }
            });
        }

        // --- QUELLE 2: TOMTOM (Live Traffic & B65) ---
        if (tomtomData.incidents) {
            tomtomData.incidents.forEach(inc => {
                // Wir filtern nur relevante Events (Stau, Unfall, Gefahr)
                // TomTom Codes: 1=Accident, 2=Fog, 3=Dangerous Conditions, 4=Rain, 5=Ice, 6=Jam
                const type = inc.type;
                let icon = "🚗";
                let label = "Verkehr";

                if (type === 1) { icon = "💥"; label = "Unfall"; }
                else if (type === 6) { icon = "🐌"; label = "Stau"; }
                else if (type === 3 || type === 5) { icon = "❄️"; label = "Gefahr"; }

                // Nur wenn es nennenswerte Verzögerung gibt oder es ein Unfall ist
                if (inc.details.magnitudeOfDelay > 1 || type === 1) {
                    mergedReports.push({
                        source: "TomTom",
                        icon: icon,
                        title: label,
                        desc: inc.details.head, // z.B. "Stau zwischen X und Y"
                        road: "Live"
                    });
                }
            });
        }

        // Deduplizierung (ganz simpel): Wenn keine Meldungen da sind
        if (mergedReports.length === 0) {
            return {
                statusCode: 200,
                body: JSON.stringify({ status: 'clean', messages: [] })
            };
        }

        return {
            statusCode: 200,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ status: 'warning', messages: mergedReports })
        };

    } catch (error) {
        return { statusCode: 500, body: JSON.stringify({ error: error.message }) };
    }
};
