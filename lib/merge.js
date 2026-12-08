// Führt Meldungen der Autobahn GmbH und von TomTom zusammen.
//
// Abgeglichen wird über den Ort, nicht den Text: Beide Quellen bekommen einen
// Abschnitt auf der Strecke (`span`, km ab Weidetor, lib/route.js) und eine
// Art (`group`: jam | works | closure). Eine TomTom-Meldung hängt sich an eine
// Autobahn-Meldung, wenn
//   - die Arten zusammenpassen (gleiche Art, oder Stau an Baustelle/Sperrung),
//   - die Abschnitte sich überlappen oder höchstens MAX_GAP_KM auseinander liegen,
//   - die Autobahn-Meldung jetzt gilt (nicht erst später: eine Nachtbaustelle
//     ab 20 Uhr erklärt keinen Stau um 17 Uhr).
// Es geht nichts verloren: Die TomTom-Meldung steht vollständig in `extra`
// der Autobahn-Meldung. Was nicht passt (und Unfälle, Pannen, Glätte, die
// keine group haben), bleibt eine eigene Meldung. Im Zweifel lieber doppelt
// als falsch verschmolzen.

const MAX_GAP_KM = 1;
const RANK = { now: 0, soon: 1, upcoming: 2, ongoing: 3 };
const ACTIVE = new Set(['now', 'ongoing']);
// Welche Arten zusammengehören können (in beide Richtungen).
const COMPATIBLE = {
  jam: new Set(['jam', 'works', 'closure']),
  works: new Set(['works', 'jam']),
  closure: new Set(['closure', 'jam']),
};

const SOURCE_AUTOBAHN = 'Autobahn GmbH';
const SOURCE_TOMTOM = 'TomTom';

// Lücke zwischen zwei Abschnitten in km (negativ = Überlappung).
const gap = (a, b) => Math.max(a.from, b.from) - Math.min(a.to, b.to);

function matches(report, notice) {
  return Boolean(report.group && report.span && notice.group && notice.span)
    && ACTIVE.has(notice.level)
    && COMPATIBLE[report.group].has(notice.group)
    && gap(report.span, notice.span) <= MAX_GAP_KM;
}

// Beste Autobahn-Meldung für eine TomTom-Meldung: gleiche Art vor passender
// Art, dann der nächste Abschnitt.
function bestMatch(report, notices) {
  let best = null;
  let bestKey = null;
  for (const n of notices) {
    if (!matches(report, n)) continue;
    const key = [n.group === report.group ? 0 : 1, gap(report.span, n.span)];
    if (!best || key[0] < bestKey[0] || (key[0] === bestKey[0] && key[1] < bestKey[1])) {
      best = n;
      bestKey = key;
    }
  }
  return best;
}

// autobahn: buildNotices(...); tomtom: toReports(...); dir: 'H-BS' | 'BS-H'
// Ergebnis: eine Liste, sortiert nach Dringlichkeit und dann in Fahrtrichtung.
function mergeNotices(autobahn, tomtom, dir = 'H-BS') {
  const notices = autobahn.map(n => ({ ...n, minor: Boolean(n.minor), sources: [SOURCE_AUTOBAHN], extra: [] }));
  const own = [];

  for (const r of tomtom) {
    const target = bestMatch(r, notices);
    if (target) {
      target.extra.push({ icon: r.icon, title: r.title, text: r.desc, level: r.level });
      if (!target.sources.includes(SOURCE_TOMTOM)) target.sources.push(SOURCE_TOMTOM);
      // Live-Stau an einer Dauerbaustelle macht sie akut. Leicht bleibt eine
      // Meldung nur, wenn alles, was sie akut macht, leicht ist.
      if (RANK[r.level] < RANK[target.level]) {
        target.level = r.level;
        target.minor = Boolean(r.minor);
      } else if (r.level === target.level && r.level === 'now') {
        target.minor = target.minor && Boolean(r.minor);
      }
    } else {
      own.push({
        level: r.level, kind: r.group || 'incident', icon: r.icon, title: r.title,
        badge: r.level === 'now' ? 'Jetzt' : r.level === 'ongoing' ? 'Dauer' : '',
        minor: Boolean(r.minor),
        text: r.desc, from: null, to: null, group: r.group, span: r.span,
        sources: [SOURCE_TOMTOM], extra: [],
      });
    }
  }

  const all = [...notices, ...own];
  // In Fahrtrichtung: H -> BS mit steigenden km, BS -> H mit fallenden.
  const sign = dir === 'BS-H' ? -1 : 1;
  const pos = n => (n.span ? sign * (n.span.from + n.span.to) / 2 : Infinity);
  return all
    .map((n, i) => ({ n, i }))
    .sort((a, b) => RANK[a.n.level] - RANK[b.n.level]
      || Number(a.n.minor) - Number(b.n.minor) // leichte Staus nach den akuten
      // Bevorstehende nach Beginn, alles andere entlang der Strecke
      || (a.n.level === 'soon' || a.n.level === 'upcoming'
        ? String(a.n.from).localeCompare(String(b.n.from))
        : pos(a.n) - pos(b.n))
      || a.i - b.i)
    .map(({ n }) => n);
}

module.exports = { mergeNotices, MAX_GAP_KM, SOURCE_AUTOBAHN, SOURCE_TOMTOM };
