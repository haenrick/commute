exports.handler = async (event) => {
    const tomtomKey = process.env.TOMTOM_API_KEY;
    // Bounding Box für Hannover <-> BS
    const BBOX = "9.6,52.15,10.7,52.45"; 

    try {
        // traffic.autobahn.de existiert nicht mehr (DNS). Meldungen der
        // Autobahn GmbH kommen jetzt über get-autobahn (verkehr.autobahn.de).
        const promises = [Promise.resolve(null)];

        // Nur TomTom abfragen, wenn Key da ist
        if (tomtomKey) {
            promises.push(
                fetch(`https://api.tomtom.com/traffic/services/5/incidentDetails?key=${tomtomKey}&bbox=${BBOX}&fields={incidents{type,geometry{type,coordinates},details{head,magnitudeOfDelay}}}&language=de-DE`).catch(e => null)
            );
        }

        const [autobahnRes, tomtomRes] = await Promise.all(promises);

        let mergedReports = [];

        // --- 1. AUTOBAHN GMBH ---
        if (autobahnRes && autobahnRes.ok) {
            const autobahnData = await autobahnRes.json();
            if (autobahnData.warning) {
                autobahnData.warning.forEach(w => {
                    const text = (w.description ? w.description.join(" ") : "") + (w.subtitle || "");
                    // Grober Filter für die Region
                    if (text.includes("Hannover") || text.includes("Braunschweig") || text.includes("Lehrte") || text.includes("Peine") || text.includes("Hämelerwald")) {
                        mergedReports.push({
                            source: "Bund",
                            icon: "⚠️",
                            title: w.title || "Gefahr",
                            desc: w.subtitle || "Verkehrsmeldung",
                            road: "A2"
                        });
                    }
                });
            }
        }

        // --- 2. TOMTOM ---
        if (tomtomRes && tomtomRes.ok) {
            const tomtomData = await tomtomRes.json();
            if (tomtomData.incidents) {
                tomtomData.incidents.forEach(inc => {
                    const type = inc.type;
                    let icon = "🚗";
                    let label = "Verkehr";
                    // 1=Unfall, 6=Stau
                    if (type === 1) { icon = "💥"; label = "Unfall"; }
                    else if (type === 6) { icon = "🐌"; label = "Stau"; }

                    if (inc.details && (inc.details.magnitudeOfDelay > 1 || type === 1)) {
                        mergedReports.push({
                            source: "TomTom",
                            icon: icon,
                            title: label,
                            desc: inc.details.head,
                            road: "B65/A2"
                        });
                    }
                });
            }
        }

        return {
            statusCode: 200,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ status: mergedReports.length > 0 ? 'warning' : 'clean', messages: mergedReports })
        };

    } catch (error) {
        // Fehler abfangen, damit Frontend nicht crasht
        return { statusCode: 200, body: JSON.stringify({ status: 'clean', messages: [], error: error.message }) };
    }
};
