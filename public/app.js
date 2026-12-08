// CommuteSync – App-Logik (Alpine-Komponente), geladen von index.html
function commuteApp() {
    return {
        version: '0.5.1', // muss zu package.json und CHANGELOG passen (npm run test:unit)
        direction: 'H-BS',
        loading: false,
        travelTime: '--',
        altTime: '--',
        southTime: '--',
        fuel: { diesel: null, e10: null, note: '', error: '' },
        temp: '--',
        rainProb: '--',
        weatherCode: 0,
        lastUpdateAt: 0,
        now: Date.now(),
        recommendation: 'Berechne Route...',
        meldungen: [], // beide Quellen, zusammengeführt (get-meldungen)
        autobahnError: '',
        trafficError: '',
        meldungenStand: '',
        showLater: false,

        // Ziel je Richtung (wie in getGoogleData)
        get destinationAddress() {
            return this.direction === 'H-BS' ? 'Virchowstraße, Braunschweig' : 'Walter-Flex-Strasse, Hannover';
        },
        get originAddress() {
            return this.direction === 'H-BS' ? 'Walter-Flex-Strasse, Hannover' : 'Virchowstraße, Braunschweig';
        },
        get googleMapsUrl() {
            const p = new URLSearchParams({ api: '1', origin: this.originAddress, destination: this.destinationAddress, travelmode: 'driving' });
            return `https://www.google.com/maps/dir/?${p}`;
        },
        get wazeUrl() {
            return `https://waze.com/ul?q=${encodeURIComponent(this.destinationAddress)}&navigate=yes`;
        },

        // Sortierung (Dringlichkeit, dann in Fahrtrichtung) kommt vom Server.
        get mainItems() { return this.meldungen.filter(n => n.level === 'now' || n.level === 'soon'); },
        // Eingeklappt: nächste 7 Tage und Dauerbaustellen
        get laterItems() { return this.meldungen.filter(n => n.level === 'upcoming' || n.level === 'ongoing'); },
        get sourceErrors() { return [this.autobahnError, this.trafficError].filter(Boolean); },
        // Entwarnung nur für Quellen, die auch geantwortet haben.
        get clearText() {
            if (this.autobahnError && this.trafficError) return '';
            if (this.trafficError) return 'Keine Baustellen oder Sperrungen von der Autobahn GmbH gemeldet.';
            if (this.autobahnError) return 'Keine Staus oder Unfälle von TomTom gemeldet.';
            return '✅ Gerade nichts los: keine Baustellen oder Staus in deiner Richtung.';
        },
        get isStale() { return this.lastUpdateAt > 0 && this.now - this.lastUpdateAt > this.STALE_AFTER; },
        get standText() {
            if (!this.lastUpdateAt) return 'Lädt …';
            const t = new Date(this.lastUpdateAt).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
            return 'Stand ' + t + (this.isStale ? ' · veraltet' : '');
        },
        get hasAlerts() { return this.mainItems.length > 0; },
        // Roter Punkt nur für Akutes, nicht für leichte Staus (< 5 Min.)
        get hasUrgent() { return this.mainItems.some(n => !n.minor); },

        stations: {
            'H-BS': ['51d4b466-a095-1aa0-e100-800054595775', '479c7205-f938-4e56-9e90-21a4f0013b5d', '83492751-247f-44a6-9762-b918731362e6'],
            'BS-H': ['85871f39-67d4-42b7-8495-2079f89e4722', '2a884e1b-4e8a-49e0-8438-b7696417537e', '00060411-0001-4444-8888-000000000001']
        },

        // WMO-Wettercodes laut Open-Meteo-Doku (open-meteo.com/en/docs): Zeichen + Beschreibung
        get weather() {
            const c = Number(this.weatherCode);
            if (c === 0) return { icon: '☀️', text: 'Klar' };
            if (c === 1) return { icon: '🌤️', text: 'Überwiegend klar' };
            if (c === 2) return { icon: '⛅', text: 'Teilweise bewölkt' };
            if (c === 3) return { icon: '☁️', text: 'Bedeckt' };
            if (c === 45) return { icon: '🌫️', text: 'Nebel' };
            if (c === 48) return { icon: '🌫️', text: 'Nebel mit Reif – Glättegefahr' };
            if (c >= 51 && c <= 55) return { icon: '🌦️', text: 'Nieselregen' };
            if (c === 56 || c === 57 || c === 66 || c === 67) return { icon: '🧊', text: 'Gefrierender Regen – Glatteis' };
            if ((c >= 61 && c <= 65) || (c >= 80 && c <= 82)) return { icon: '🌧️', text: c >= 80 ? 'Regenschauer' : 'Regen' };
            if ((c >= 71 && c <= 77) || c === 85 || c === 86) return { icon: '🌨️', text: c >= 85 ? 'Schneeschauer' : 'Schnee' };
            if (c >= 95 && c <= 99) return { icon: '⛈️', text: c === 96 || c === 99 ? 'Gewitter mit Hagel' : 'Gewitter' };
            return { icon: '🌡️', text: 'Wetter unbekannt' };
        },
        get weatherIcon() { return this.weather.icon; },
        // Die schnellere Alternative steht oben (unbekannte Zeit zählt als langsam).
        get altFirst() {
            const a = parseInt(this.altTime), s = parseInt(this.southTime);
            return isNaN(s) || (!isNaN(a) && a <= s);
        },

        // Preis wie an der Zapfsäule: 1,92⁹ (nicht auf 2,00 gerundet)
        priceMain(st) {
            if (!st || !(st.price > 0)) return '--';
            const [euro, cent] = st.price.toFixed(3).split('.');
            return `${euro},${cent.slice(0, 2)}`;
        },
        priceSup(st) {
            if (!st || !(st.price > 0)) return '';
            return st.price.toFixed(3).slice(-1);
        },
        navUrl(st) {
            return `https://www.google.com/maps/dir/?api=1&destination=${st.lat},${st.lng}`;
        },
        detourText(st) {
            if (!st) return '';
            return st.detourMin <= 2 ? 'direkt an der Strecke' : `ca. ${st.detourMin} Min. Umweg`;
        },

        get mapUrl() {
            const apiKey = 'AIzaSyBdgzjKdat5DRahX-02F2LxhaPiSGq6N28';
            const size = '500x400';

            // Günstigste Station je Sorte; ist es dieselbe, nur ein Marker
            const stations = [['D', 'red', this.fuel.diesel], ['E', 'green', this.fuel.e10]]
                .filter(([, , st]) => st && st.lat && st.lng);
            const same = stations.length === 2
                && stations[0][2].lat === stations[1][2].lat && stations[0][2].lng === stations[1][2].lng;
            if (stations.length === 1 || same) {
                const center = `${stations[0][2].lat},${stations[0][2].lng}`;
                return `https://maps.googleapis.com/maps/api/staticmap?center=${center}&zoom=13&size=${size}&maptype=roadmap&markers=color:red%7Clabel:S%7C${center}&key=${apiKey}`;
            }
            if (stations.length === 2) {
                // Ohne center/zoom passt Google den Ausschnitt an beide Marker an
                const markers = stations.map(([label, color, st]) => `&markers=color:${color}%7Clabel:${label}%7C${st.lat},${st.lng}`).join('');
                return `https://maps.googleapis.com/maps/api/staticmap?size=${size}&maptype=roadmap${markers}&key=${apiKey}`;
            } else {
                // Default mode
                const center = '52.34,10.15';
                const marker = this.direction === 'H-BS' ? '52.36,9.97' : '52.28,10.52';
                return `https://maps.googleapis.com/maps/api/staticmap?center=${center}&zoom=10&size=${size}&maptype=roadmap&markers=color:blue%7Clabel:T%7C${marker}&key=${apiKey}`;
            }
        },

        // Alpine ruft init() automatisch auf (kein x-init nötig, sonst läuft es doppelt).
        // Nicht auf Google warten: Wetter, Sprit und Meldungen laden sofort,
        // die Fahrzeiten kommen, sobald das (async geladene) Google-Skript da ist.
        init() {
            this.updateAll();
            // Minütlich prüfen, ob der Stand veraltet ist (nur Anzeige, keine Abfrage).
            setInterval(() => { this.now = Date.now(); }, 60e3);
            // App aus dem Hintergrund geholt (z. B. vom Startbildschirm):
            // ist der Stand älter als 5 Min., neu laden.
            document.addEventListener('visibilitychange', () => {
                this.now = Date.now();
                if (document.visibilityState === 'visible' && !this.loading
                    && this.now - this.lastUpdateAt > this.REFRESH_AFTER) this.updateAll();
            });
        },

        // Zwischenspeicher im Browser: Wetter (gleicher Ort für beide
        // Richtungen) 15 Min., Google-Fahrzeiten je Richtung 2 Min.
        // Die Functions cacht Netlify (siehe lib/http.js).
        // force = 🔄-Knopf: alles frisch holen.
        weatherAt: 0,
        googleCache: {},
        WEATHER_TTL: 15 * 60e3,
        GOOGLE_TTL: 2 * 60e3,
        REFRESH_AFTER: 5 * 60e3,
        STALE_AFTER: 15 * 60e3,
        SOURCE_TIMEOUT: 12e3,
        GOOGLE_WAIT: 8e3,
        // Wegpunkt Südumweg (A39 nördlich Dreieck Salzgitter, OSM-Fahrbahnen geprüft 2026-12-08)
        A39_VIA: { 'H-BS': { lat: 52.09567, lng: 10.18245 }, 'BS-H': { lat: 52.09566, lng: 10.18200 } },
        updateSeq: 0,

        fetchJson(url, force) {
            return fetch(url, force ? { cache: 'no-cache' } : {}).then(r => r.json());
        },

        async updateAll(force = false) {
            // Nur der jüngste Lauf setzt Stand und Knopf zurück (z. B. bei
            // schnellem Richtungswechsel laufen zwei gleichzeitig).
            const seq = ++this.updateSeq;
            this.loading = true;
            try {
                // Jede Quelle höchstens 12 s: hängt eine (z. B. Google ruft bei
                // abgelehntem Key nie zurück), bleiben Knopf und Stand nicht hängen.
                const limit = p => Promise.race([p, new Promise(r => setTimeout(r, this.SOURCE_TIMEOUT))]);
                await Promise.all([
                    this.getWeather(force),
                    this.getFuelPrices(force),
                    this.getGoogleData(force),
                    this.getMeldungen(force)
                ].map(limit));
            } catch (e) { console.error("Update Fehler:", e); }
            if (seq !== this.updateSeq) return;
            // Google hat nicht (rechtzeitig) geantwortet: sagen statt ewig "Berechne Route..."
            if (this.travelTime === '--') this.recommendation = 'Fahrzeiten gerade nicht verfügbar.';
            this.lastUpdateAt = this.now = Date.now();
            this.loading = false;
        },

        // Fahrzeiten der anderen Richtung nicht stehen lassen, bis die neuen da sind.
        setDirection(dir) {
            if (dir === this.direction) return;
            this.direction = dir;
            this.travelTime = this.altTime = this.southTime = '--';
            this.recommendation = 'Berechne Route...';
            this.fuel = { diesel: null, e10: null, note: '', error: '' };
            this.updateAll();
        },

        async getWeather(force = false) {
            if (!force && Date.now() - this.weatherAt < this.WEATHER_TTL) return;
            try {
                // timezone: sonst liefert Open-Meteo die Stunden in GMT (Regen-% eine
                // bzw. im Sommer zwei Stunden verschoben).
                const res = await fetch('https://api.open-meteo.com/v1/forecast?latitude=52.32&longitude=10.23&current=temperature_2m,weather_code&hourly=precipitation_probability&forecast_days=1&timezone=Europe%2FBerlin');
                const data = await res.json();
                this.temp = Math.round(data.current.temperature_2m);
                this.weatherCode = data.current.weather_code;
                // Stunde von Open-Meteo selbst ("2026-12-08T17:15" -> "2026-12-08T17:00")
                const hour = data.current.time && data.hourly.time
                    ? data.hourly.time.indexOf(data.current.time.slice(0, 13) + ':00') : -1;
                this.rainProb = data.hourly.precipitation_probability[hour >= 0 ? hour : new Date().getHours()];
                this.weatherAt = Date.now();
            } catch (e) { }
        },

        async getFuelPrices(force = false) {
            // Die Function wählt je Sorte die günstigste offene Station an der Strecke (lib/fuel.js)
            const dir = this.direction;
            try {
                const data = await this.fetchJson(`/.netlify/functions/get-fuel?dir=${dir}`, force);
                if (this.direction !== dir) return; // inzwischen umgeschaltet

                if (data.status === 'ok') {
                    this.fuel = { diesel: data.diesel || null, e10: data.e10 || null, note: data.note || '', error: '' };
                } else {
                    this.fuel = { diesel: null, e10: null, note: '', error: data.message || 'Spritpreise gerade nicht verfügbar.' };
                }
            } catch (e) {
                if (this.direction !== dir) return;
                console.error("Sprit Fehler:", e);
                this.fuel = { diesel: null, e10: null, note: '', error: 'Spritpreise gerade nicht verfügbar.' };
            }
        },

        async getMeldungen(force = false) {
            const AUTOBAHN_DOWN = 'Baustellen-Daten der Autobahn GmbH gerade nicht verfügbar';
            const AUTOBAHN_PARTIAL = 'Baustellen-Daten der Autobahn GmbH gerade unvollständig';
            const TOMTOM_DOWN = 'TomTom-Meldungen gerade nicht verfügbar';
            const dir = this.direction;
            try {
                const data = await this.fetchJson(`/.netlify/functions/get-meldungen?dir=${dir}`, force);
                if (this.direction !== dir) return; // inzwischen umgeschaltet
                const src = data.sources || {};
                const ok = name => data.status !== 'error' && src[name] && src[name].status === 'ok';
                this.meldungen = data.notices || [];
                const partial = data.status !== 'error' && src.autobahn && src.autobahn.status === 'partial';
                this.autobahnError = ok('autobahn') ? '' : partial ? AUTOBAHN_PARTIAL : AUTOBAHN_DOWN;
                this.trafficError = ok('tomtom') ? '' : TOMTOM_DOWN;
                this.meldungenStand = data.fetchedAt && (ok('autobahn') || partial)
                    ? 'Stand ' + new Date(data.fetchedAt).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })
                    : '';
            } catch (e) {
                if (this.direction !== dir) return;
                console.error("Meldungen Fehler:", e);
                this.meldungen = [];
                this.meldungenStand = '';
                this.autobahnError = AUTOBAHN_DOWN;
                this.trafficError = TOMTOM_DOWN;
            }
        },

        // Wartet höchstens GOOGLE_WAIT auf das async geladene Google-Skript.
        async waitForGoogle() {
            const until = Date.now() + this.GOOGLE_WAIT;
            while (typeof google === 'undefined' || !google.maps || !google.maps.DistanceMatrixService) {
                if (Date.now() > until) return false;
                await new Promise(r => setTimeout(r, 200));
            }
            return true;
        },

        async getGoogleData(force = false) {
            const dir = this.direction;
            const cached = this.googleCache[dir];
            if (!force && cached && Date.now() - cached.at < this.GOOGLE_TTL) {
                Object.assign(this, cached.values);
                this.calculateBest();
                return;
            }
            if (!(await this.waitForGoogle())) {
                if (this.direction === dir) this.recommendation = 'Fahrzeiten gerade nicht verfügbar (Google lädt nicht).';
                return;
            }
            const service = new google.maps.DistanceMatrixService();
            const origin = dir === 'H-BS' ? 'Walter-Flex-Strasse, Hannover' : 'Virchowstraße, Braunschweig';
            const destination = dir === 'H-BS' ? 'Virchowstraße, Braunschweig' : 'Walter-Flex-Strasse, Hannover';
            // Südumweg A7/A39: Punkt auf der A39 kurz hinter dem Dreieck Salzgitter, je Richtung auf
            // der eigenen Fahrbahn (die zwei liegen ~12 m auseinander; Ri. BS östlich, Ri. H westlich).
            // Google rastet auf die nächste Straße ein – mit der falschen Fahrbahn wären es ~23 km mehr.
            const via = this.A39_VIA[dir];
            const waypoint = new google.maps.LatLng(via.lat, via.lng);
            // Eine Abfrage -> Element der Matrix, oder null bei Fehler
            const matrix = req => new Promise(resolve => service.getDistanceMatrix(
                { origins: [req.from], destinations: [req.to], travelMode: 'DRIVING', ...req.options },
                (res, status) => {
                    const el = status === 'OK' && res.rows[0] && res.rows[0].elements[0];
                    resolve(el && el.status === 'OK' ? el : null);
                }));
            const minutes = d => Math.round(d.value / 60);
            // Alle Routen mit aktueller Verkehrslage, sonst ist der Vergleich schief.
            const traffic = { drivingOptions: { departureTime: new Date() } };
            const time = el => el.duration_in_traffic || el.duration;

            const main = await matrix({ from: origin, to: destination, options: traffic });
            if (this.direction !== dir) return; // inzwischen umgeschaltet
            if (!main) {
                this.recommendation = 'Fahrzeiten gerade nicht verfügbar.';
                return;
            }
            const [alt, south1, south2] = await Promise.all([
                matrix({ from: origin, to: destination, options: { avoidHighways: true, ...traffic } }),
                matrix({ from: origin, to: waypoint, options: traffic }),
                matrix({ from: waypoint, to: destination, options: traffic }),
            ]);
            if (this.direction !== dir) return;
            const values = {
                travelTime: minutes(time(main)),
                altTime: alt ? minutes(time(alt)) : '--',
                southTime: south1 && south2 ? minutes({ value: time(south1).value + time(south2).value }) : '--',
            };
            Object.assign(this, values);
            this.calculateBest();
            this.googleCache[dir] = { at: Date.now(), values };
        },

        calculateBest() {
            const t = parseInt(this.travelTime);
            if (isNaN(t)) return;
            const a = parseInt(this.altTime) || 999;
            const s = parseInt(this.southTime) || 999;
            const routes = [
                { name: 'A2', time: t },
                { name: 'B65', time: a },
                { name: 'A7/A39', time: s }
            ];
            const best = routes.reduce((prev, curr) => prev.time < curr.time ? prev : curr);
            if (best.name === 'A2') {
                this.recommendation = t <= 47 ? "✅ A2 ist frei. Gute Fahrt!" : "⚠️ A2 zäh, aber noch am schnellsten.";
            } else {
                this.recommendation = `🚨 Nimm die ${best.name}! Ersparnis: ${t - best.time} Min.`;
            }
        },

        get statusColor() {
            const t = parseInt(this.travelTime);
            if (isNaN(t)) return 'bg-slate-500';
            return t <= 47 ? 'bg-green-500' : (t <= 55 ? 'bg-orange-500' : 'bg-red-500');
        },
        get statusText() {
            const t = parseInt(this.travelTime);
            if (isNaN(t)) return 'text-slate-500';
            return t <= 47 ? 'text-green-400' : (t <= 55 ? 'text-orange-400' : 'text-red-500');
        }
    }
}
