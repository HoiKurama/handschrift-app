/* Aus wenigen Zeichen eine ganze Schrift (seit 2026-12-27). Reine Rechenfunktionen, in Node testbar (tests/js/ersatz.mjs).
   Reihenfolge je Zeichen: selbst geschrieben → aus eigenen Zeichen abgeleitet (ä = a + eigene Punkte) → Ersatzschrift
   (ersatzschrift.json, frei lizenziert), angepasst an Neigung, Höhen und Breite der eigenen Zeichen.
   Profil = {art:"handschrift-profil", version:2, zeichen:{a:[{s:[[[x,y,druck,zeit],…],…]}]}}; x-Höhe = 1, Grundlinie 0, y nach unten.
   Glyphe = {t:"A"|"B", b, s:[[sx,sy,[kx,ky,x,y,…]],…]} wie in daten.json. */
import { verziehen } from "./lebendig.js";
import { ersatzMatheAus, STANDARDWERTE } from "./lernen.js";

const KURZ = "acemnorsuvwxz", OBER = "bdhkl", UNTER = "gpqy", MIT_UNTEN = "gjpqyfßJQ,;„()[]{}|/@§µ";
const GROSS = "ABCDEFGHIJKLMNOPRSTUVWXYZ", ZIFFERN = "0123456789";
const GLEICH_GROSS = "cosvwxz";   // Groß- und Kleinbuchstabe haben dieselbe Form
const zeichenVon = s => [...s];
const median = a => { const b = [...a].sort((p, q) => p - q); return b.length ? b[b.length >> 1] : NaN; };
const grenze = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const r2 = v => Math.round(v * 100) / 100 || 0;

/* ---------- Striche (Glyphen-Format) abbilden und messen */
const karte = (st, fn) => st.map(([sx, sy, k, ...rest]) => {
  const [x, y] = fn(sx, sy), n = new Array(k.length);
  for (let i = 0; i < k.length; i += 2) [n[i], n[i + 1]] = fn(k[i], k[i + 1]);
  return [x, y, n, ...rest];
});
const schieb = (st, dx, dy, f = 1, g = f) => karte(st, (x, y) => [x * f + dx, y * g + dy]);
export function kasten(st) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const p = (x, y) => { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; };
  for (const [sx, sy, k] of st) { p(sx, sy); for (let i = 2; i < k.length; i += 4) p(k[i], k[i + 1]); }
  return { x0, y0, x1, y1, b: x1 - x0, h: y1 - y0 };
}
function neigungVon(glyphen) {   // Grad, positiv = nach rechts geneigt; aus den fast senkrechten Stücken
  let s = 0, w = 0;
  for (const st of glyphen) for (const [sx, sy, k] of st) {
    let ax = sx, ay = sy;
    for (let i = 2; i < k.length; i += 4) {
      let dx = k[i] - ax, dy = k[i + 1] - ay; ax = k[i]; ay = k[i + 1];
      const l = Math.hypot(dx, dy); if (!l || Math.abs(dx) > 0.7 * Math.abs(dy)) continue;
      if (dy > 0) { dx = -dx; dy = -dy; }
      s += Math.atan2(dx, -dy) * 180 / Math.PI * l; w += l;
    }
  }
  return w ? s / w : 0;
}
const glyphe = (t, st) => { const q = kasten(st); return { t, b: r2(q.b), s: st.map(([x, y, k, ...r]) => [r2(x - q.x0), r2(y), k.map((v, i) => r2(i % 2 ? v : v - q.x0)), ...r]) }; };

/* ---------- Aufgezeichnete Stiftpunkte → weiche Striche. Druck und Tempo werden gespeichert, aber nicht benutzt: Jeder Strich ist überall gleich dick. */
/** Runde Kurve durch alle Stiftpunkte (Catmull-Rom, zentripetal: ohne Schlaufen und Überschwingen), als dichter Punktzug.
    Schnell geschrieben liegen nur wenige Punkte auf einer Rundung; gerade verbunden würde aus einem „o“ ein Vieleck.
    Wo der Stift scharf umkehrt (über 100°), bleibt die Spitze. Weitere Werte je Punkt (Druck, Zeit) laufen gleichmäßig mit. */
export function kurveDurch(p, schritt) {
  if (p.length < 3) return p;
  const ab = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]), out = [p[0]];
  const spitz = p.map((b, i) => { const a = p[i - 1], c = p[i + 1]; return !a || !c || (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]) < -0.17 * ab(a, b) * ab(b, c); });
  for (let i = 0; i < p.length - 1; i++) {
    const b = p[i], c = p[i + 1], l = ab(b, c), n = Math.min(64, Math.ceil(l / schritt));
    if (n > 1) {
      const h = Math.sqrt(l);
      const richtung = (j, k) => {   // Tangente in p[j] mal h, k = Achse
        const a = p[j - 1], m = p[j], e = p[j + 1], h1 = Math.sqrt(ab(a, m)), h2 = Math.sqrt(ab(m, e));
        return h1 && h2 ? h * ((m[k] - a[k]) / h1 - (e[k] - a[k]) / (h1 + h2) + (e[k] - m[k]) / h2) : c[k] - b[k];
      };
      const m = [0, 1].map(k => {   // an Enden und Spitzen: Bogen läuft einfach aus
        const v = spitz[i] ? null : richtung(i, k), w = spitz[i + 1] ? null : richtung(i + 1, k), d = c[k] - b[k];
        return [v ?? (w === null ? d : (3 * d - w) / 2), w ?? (v === null ? d : (3 * d - v) / 2)];
      });
      for (let j = 1; j < n; j++) {
        const t = j / n, t2 = t * t, t3 = t2 * t;
        out.push(b.map((v, k) => k > 1 ? v + (c[k] - v) * t : (2 * t3 - 3 * t2 + 1) * v + (t3 - 2 * t2 + t) * m[k][0] + (3 * t2 - 2 * t3) * c[k] + (t3 - t2) * m[k][1]));
      }
    }
    out.push(c);
  }
  return out;
}
/** punkte: [[x, y, druck, zeit], …] in x-Höhen → [sx, sy, k] */
export function strichAusPunkten(punkte) {
  const p = kurveDurch(punkte.filter((q, i) => !i || Math.hypot(q[0] - punkte[i - 1][0], q[1] - punkte[i - 1][1]) > 1e-4), 0.03);
  if (!p.length) return null;
  let ganz = 0; const l = [0];
  for (let i = 1; i < p.length; i++) l.push(ganz += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
  if (ganz < 0.06) return [p[0][0], p[0][1], []];   // Punkt
  const n = Math.max(3, Math.min(160, Math.round(ganz / 0.07))), q = [];
  for (let i = 0, j = 0; i <= n; i++) {   // gleichmäßig verteilen: iPad-Punkte liegen je nach Tempo verschieden dicht
    const z = ganz * i / n;
    while (j < p.length - 2 && l[j + 1] < z) j++;
    const t = grenze((z - l[j]) / (l[j + 1] - l[j] || 1), 0, 1), a = p[j], b = p[j + 1];
    q.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  // Ein Mal weich mitteln nimmt das Raster des Digitalisierers weg, Ecken bleiben erkennbar
  const g = q.map((v, i) => !i || i === n ? v : [0, 1].map(k => (q[i - 1][k] + 4 * v[k] + q[i + 1][k]) / 6));
  const k = [];
  for (let i = 1; i < n; i++) {   // Kurven durch die Mitten der Punkte: überall ohne Knick
    const e = i === n - 1 ? g[n] : [(g[i][0] + g[i + 1][0]) / 2, (g[i][1] + g[i + 1][1]) / 2];
    k.push(g[i][0], g[i][1], e[0], e[1]);
  }
  return [g[0][0], g[0][1], k];
}
function profilGlyphen(profil, U) {
  const zeichen = profil?.zeichen || {}, roh = {};
  for (const [z, vs] of Object.entries(zeichen)) {
    const l = vs.filter(v => !v.aus).map(v => ({ s: v.s.map(strichAusPunkten).filter(Boolean), k: !!v.k })).filter(v => v.s.length);
    if (l.length) roh[z] = l;
  }
  const da = s => zeichenVon(s).filter(z => roh[z]), out = {}, xh = U;
  for (const k of [true, false]) {   // in Heftgröße und groß Geschriebenes getrennt auf die gleiche x-Höhe bringen
    const mit = s => da(s).filter(z => roh[z].some(v => v.k === k)), hoch = z => median(roh[z].filter(v => v.k === k).map(v => -kasten(v.s).y0));
    let h = median(mit(KURZ).map(hoch));
    if (!(h > 0)) { const gr = [...mit(OBER), ...mit(GROSS), ...mit(ZIFFERN)]; h = gr.length ? median(gr.map(hoch)) / 1.65 : 1; }
    const f = U / (k ? grenze(h, 0.3, 9) : grenze(h, 0.45, 2.2));
    for (const l of Object.values(roh)) for (const v of l) if (v.k === k) v.s = schieb(v.s, 0, 0, f);
  }
  for (const [z, l] of Object.entries(roh)) {
    const cs = zeichenVon(z), steht = cs.every(c => /[\p{L}\p{N}]/u.test(c) && !MIT_UNTEN.includes(c)), h = median(l.map(v => kasten(v.s).h));
    const gruppe = cs.length === 1 && KURZ.includes(z) ? xh : null;
    out[z] = l.map(({ s, k }) => {
      const q = kasten(s);
      let g = 1;
      if (/[\p{L}\p{N}]/u.test(z) && q.h > 0.2 * U) { g *= (h / q.h) ** 0.5; if (gruppe && -q.y0 > 0.2 * U) g *= grenze(gruppe / -q.y0, 0.6, 1.6) ** 0.45; }
      const dy = steht ? -0.75 * q.y1 : 0;
      return { ...glyphe(cs.length > 1 ? "B" : "A", karte(s, (x, y) => [x * g, (y + dy) * g])), klein: k };
    });
  }
  // Satzzeichen sitzen in den Hilfslinien oft zu hoch oder zu tief: Punkte auf die Grundlinie, Zeichen oben an die Großbuchstaben
  const oben = median(da(GROSS + OBER).filter(z => out[z]).map(z => -kasten(out[z][0].s).y0)) || 1.66 * U;
  const lage = (z, y) => { if (out[z]) out[z] = out[z].map(g => ({ ...g, s: schieb(g.s, 0, y(kasten(g.s))) })); };
  for (const z of ".:!?…") lage(z, q => -q.y1);
  for (const z of ",;") lage(z, q => grenze(q.y1, 0.2 * U, 0.6 * U) - q.y1);
  for (const z of "“'") lage(z, q => -oben - q.y0);
  for (const z of "-–") lage(z, q => -0.5 * U - (q.y0 + q.y1) / 2);
  return out;
}

/* ---------- Ableiten aus eigenen Zeichen */
const PUNKT = [0, 0, []];
const koerperUndPunkte = st => {   // Buchstaben mit Punkten oben: [Körper, Punkte]
  const q = kasten(st), oben = s => kasten([s]).y1 < q.y0 + 0.32 * q.h;
  return [st.filter(s => !oben(s)), st.filter(oben)];
};
function ableiten(hol, m) {
  // hol(z) → eigene Varianten (Strichlisten) oder null; m = Maße in Zeichen-Einheiten {x, ober, versal, ziffer, unten}
  const aus = {}, da = z => hol(z), setz = (z, l) => { if (!da(z) && l?.length) aus[z] = l; };
  const punkt = () => {   // eigener Punkt: vom i, j, ä, ö, ü oder vom Satzpunkt
    for (const z of "ijäöüÄÖÜ") { const g = da(z)?.[0], p = g && koerperUndPunkte(g)[1]; if (p?.length) { const q = kasten([p[0]]); if (q.h < 0.45 * m.x) return schieb([p[0]], -(q.x0 + q.x1) / 2, -(q.y0 + q.y1) / 2); } }
    const g = da(".")?.[0]; if (g) { const q = kasten(g); return schieb(g, -(q.x0 + q.x1) / 2, -(q.y0 + q.y1) / 2); }
    return [PUNKT];
  };
  const P = punkt(), eigenerPunkt = P[0] !== PUNKT;
  for (const [u, b] of ["äa", "öo", "üu", "ÄA", "ÖO", "ÜU"].map(zeichenVon)) {
    setz(u, da(b)?.map((st, i) => {
      const q = kasten(st), y = q.y0 - 0.38 * m.x, mitte = (q.x0 + q.x1) / 2 + 0.05 * m.x, d = grenze(0.24 * q.b, 0.16 * m.x, 0.28 * m.x);
      return [...st, ...schieb(P, mitte - d, y + 0.03 * m.x * (i % 2 ? 1 : -1)), ...schieb(P, mitte + d, y)];
    }));
    setz(b, da(u)?.map(st => koerperUndPunkte(st)[0]).filter(st => st.length));
  }
  for (const k of GLEICH_GROSS) {
    const G = k.toUpperCase();
    const auf = (st, h, b) => { const q = kasten(st), f = h / Math.max(q.h, 0.3 * m.x); return schieb(schieb(st, 0, -q.y1), 0, 0, b * f, f); };
    setz(G, da(k)?.map(st => auf(st, m.versal, 0.88)));
    setz(k, da(G)?.map(st => auf(st, m.x, 1.06)));
  }
  const O = da("O") || da("o"); if (O) setz("0", O.map(st => { const q = kasten(st); return schieb(st, 0, 0, 0.62 * m.ziffer / Math.max(q.b, 0.4 * q.h), m.ziffer / q.h); }));
  if (eigenerPunkt) { setz(".", [P]); setz(":", [[...schieb(P, 0, -0.75 * m.x), ...P]]); setz("·", [schieb(P, 0, -0.5 * m.x)]); }
  const komma = da(",");
  if (komma) {
    const breit = 0.32 * m.x;
    setz(";", komma.map(st => [...schieb(P, (kasten(st).x0 + kasten(st).x1) / 2, -0.75 * m.x), ...st]));
    setz("„", komma.map(st => [...st, ...schieb(st, breit, 0)]));
    setz("'", komma.map(st => schieb(st, 0, -m.versal - kasten(st).y0)));
    setz("“", komma.map(st => { const q = kasten(st), dreh = karte(st, (x, y) => [q.x0 + q.x1 - x, q.y0 + q.y1 - y - m.versal - q.y0]); return [...dreh, ...schieb(dreh, breit, 0)]; }));
  }
  const strich = da("-") || da("–");
  if (strich) {
    const auf = (st, b, y) => { const q = kasten(st); return schieb(schieb(st, -q.x0, -(q.y0 + q.y1) / 2), 0, y, b / Math.max(q.b, 0.01), 1); };
    setz("-", strich.map(st => auf(st, 0.75 * m.x, -0.45 * m.x))); setz("–", strich.map(st => auf(st, 1.15 * m.x, -0.5 * m.x)));
    setz("=", strich.map(st => [...auf(st, 1.1 * m.x, -0.72 * m.x), ...auf(st, 1.08 * m.x, -0.32 * m.x)]));
    setz("+", strich.map(st => { const w = auf(st, 1.15 * m.x, 0); return [...schieb(w, 0, -0.55 * m.x), ...karte(w, (x, y) => [0.56 * m.x - y, x - 1.12 * m.x])]; }));
  }
  const spiegel = st => { const q = kasten(st); return karte(st, (x, y) => [q.x0 + q.x1 - x, y]); };
  for (const [a, b] of ["()", "<>", "[]"]) { setz(a, da(b)?.map(spiegel)); setz(b, da(a)?.map(spiegel)); }
  for (const [h, n] of ["²2", "³3", "⁴4"].map(zeichenVon)) setz(h, da(n)?.map(st => schieb(st, 0, -0.62 * m.versal, 0.55)));
  return aus;
}

/* ---------- Ersatzschrift anpassen */
let vorlageNeigung = null;
function ersatzAnpassen(z, vorlage, m, stil) {
  const roh = vorlage.zeichen[z]; if (!roh) return null;
  vorlageNeigung ??= neigungVon([..."nhlitdbmu"].map(c => vorlage.zeichen[c]));
  const sch = Math.tan((stil.neigung - vorlageNeigung) * Math.PI / 180), O = vorlage.oberlaenge, U = vorlage.unterlaenge;
  const gross = /\p{Lu}/u.test(z), ziffer = /\p{N}/u.test(z), klein = /\p{Ll}/u.test(z);
  const hoehe = y => {   // y nach unten; Klein- und Oberlängen getrennt strecken, damit alles zur eigenen Schrift passt
    if (y > 0) return y * m.unten / U;
    if (gross) return y * m.versal / vorlage.versal;
    if (ziffer) return y * m.ziffer / vorlage.ziffer;
    if (y >= -1) return y * m.x;
    return -m.x - (-y - 1) * (m.ober - m.x) / (O - 1);
  };
  const b = m.x * stil.breit * (gross ? grenze(m.versal / m.x / vorlage.versal, 0.85, 1.2) : klein ? 1 : 0.95);
  const f = ",;„".includes(z) ? 1.45 : 1;   // Kommas der Vorlage sind sehr klein, in normaler Größe sähen sie wie Punkte aus
  return karte(roh, (x, y) => { const h = hoehe(y) * (y > -0.35 ? f : 1); return [x * b * (z === "„" ? 1.15 : 1) - h * sch, h]; });
}
/** Aus einer Form mehrere machen, damit sich ein Zeichen nicht sichtbar wiederholt. */
function vielfalt(z, l, U, ziel = 3) {
  const out = l.slice();
  for (let i = l.length; i < ziel; i++) {
    const saat = zeichenVon(z)[0].codePointAt(0) * 13 + i * 97, r = n => ((Math.imul(saat + n, 2654435761) >>> 0) / 4294967296 - 0.5);
    const st = l[i % l.length], fx = 1 + 0.12 * r(1), fy = 1 + 0.07 * r(2), s = 0.06 * r(3);
    const v = verziehen(st.map(([sx, sy, k]) => ({ sx, sy, k })), saat, 0.05 * U, 1.9 * U).map(s => [s.sx, s.sy, s.k]);
    out.push(karte(v, (x, y) => [x * fx - y * s, y * fy]));
  }
  return out;
}

/* ---------- Sätze im normalen Tempo: Abstände und Größe im Fließtext (wie Teil C der Probenbögen). Die Neigung nicht:
   An echten Sätzen kam sie so unzuverlässig heraus, dass sie besser bei den einzelnen Zeichen bleibt. */
/** Striche eines geschriebenen Satzes den Wörtern zuordnen: die größten Lücken trennen. → [{wort, st, q}, …] oder null, wenn es nicht eindeutig ist */
export function satzTeilen(text, striche) {
  const worte = text.split(" "), l = striche.map(s => ({ s, q: kasten([s]) })).sort((a, b) => a.q.x0 - b.q.x0), luecken = [];
  let bis = l[0]?.q.x1;
  for (let i = 1; i < l.length; i++) { if (l[i].q.x0 > bis) luecken.push([l[i].q.x0 - bis, i]); bis = Math.max(bis, l[i].q.x1); }
  luecken.sort((a, b) => b[0] - a[0]);
  const n = worte.length - 1;
  if (!l.length || luecken.length < n || (luecken[n] && luecken[n - 1][0] < 1.15 * luecken[n][0])) return null;
  const grenzen = [0, ...luecken.slice(0, n).map(g => g[1]).sort((a, b) => a - b), l.length];
  const teile = worte.map((wort, i) => { const st = l.slice(grenzen[i], grenzen[i + 1]).map(e => e.s); return { wort, st, q: kasten(st) }; });
  // Passen die Breiten zu den Wörtern? Sonst fehlt eines oder eine Lücke liegt mitten im Wort
  const lang = w => zeichenVon(w).reduce((s, c) => s + ("mwMW".includes(c) ? 1.6 : "ijltrf".includes(c) ? 0.6 : 1), 0), je = teile.map(e => e.q.b / lang(e.wort)), m = median(je);
  return je.every(v => v > 0.45 * m && v < 2.2 * m) ? teile : null;
}
/** saetze: [{text, st: Striche in Glyphen-Einheiten}]; glyphen einzeln geschrieben → gemessene Werte in Kästchen (nur, was messbar war) */
export function satzWerte(saetze, glyphen, K) {
  const kaesten = {}, buchstabe = c => kaesten[c] ??= (g => ({ b: median(g.map(q => q.b)), o: median(g.map(q => q.y0)), u: median(g.map(q => q.y1)) }))(glyphen[c].map(v => kasten(v.s)));
  const luecken = [], groessen = [], breiten = [];
  for (const { text, st } of saetze) {
    const teile = satzTeilen(text, st); if (!teile) continue;
    teile.forEach((e, i) => { if (i) luecken.push((e.q.x0 - teile[i - 1].q.x1) / K); });
    for (const e of teile) {
      const cs = zeichenVon(e.wort); if (!cs.every(c => glyphen[c])) continue;
      const m = cs.map(buchstabe), hoch = Math.max(...m.map(q => q.u)) - Math.min(...m.map(q => q.o));
      groessen.push(e.q.h / hoch); breiten.push([e.q.b, m.reduce((s, q) => s + q.b, 0), cs.length - 1]);
    }
  }
  const w = {};
  if (luecken.length) {
    const m = grenze(median(luecken), 0.2, 2.5), mittel = luecken.reduce((a, b) => a + b, 0) / luecken.length;
    Object.assign(w, { wortabstand: m, wortabstand_min: 0.65 * m, wortabstand_max: 1.6 * m, wortabstand_streuung: Math.min(0.3 * m, Math.sqrt(luecken.reduce((s, v) => s + (v - mittel) ** 2, 0) / luecken.length)) });
  }
  if (groessen.length >= 3) {
    w.massstab = grenze(median(groessen), 0.45, 2.2);
    w.buchstabenabstand = grenze(median(breiten.filter(b => b[2]).map(([b, summe, n]) => (b - w.massstab * summe) / n / K)), -0.12 * w.massstab, 0.4 * w.massstab);
  }
  return w;
}

const AKZENTE = { "\u0301": "´", "\u0300": "`", "\u0302": "^", "\u0308": "¨", "\u0327": "¸", "\u0303": "~", "\u030a": "°" };
/** Schrift vervollständigen. basis = Schrift im Format von daten.json oder null, profil = in der App geschriebene Zeichen oder
    null, vorlage = ersatzschrift.json. → {glyphen, werte, hoehe, groesse, mathe, herkunft:{z:"eigen"|"abgeleitet"|"ersatz"}, nachbauen(z)} */
export function schriftErgaenzen({ basis = null, profil = null, vorlage, karo }) {
  const K = karo, W0 = basis?.werte || { ...STANDARDWERTE, massstab_teil_b: 1 }, U = W0.x_hoehe * K;
  const glyphen = {}, herkunft = {};
  for (const [z, gs] of Object.entries(basis?.glyphen || {})) {
    const gut = gs.filter((_, i) => !profil?.aus?.includes(`${z} ${i}`));   // in „Meine Schrift“ ausgeschaltete Proben
    if (gut.length) { glyphen[z] = gut; herkunft[z] = "eigen"; }
  }
  const neu = profilGlyphen(profil, U), namen = Object.keys(neu), buchst = namen.filter(z => /^\p{L}+$/u.test(z));
  const eigenN = neigungVon(buchst.flatMap(z => neu[z].map(g => g.s)));
  /* Breite und Höhe zu den vorhandenen Proben desselben Zeichens ziehen: groß Geschriebenes stark, Heftgröße nur wenig */
  const gross = {};
  const vergleich = (z, g) => { const a = /^[\p{L}\p{N}]+$/u.test(z) && glyphen[z]?.[0]?.t === g.t && basis.glyphen[z]; if (!a) return null; const alt = basis.glyphen[z].filter(v => glyphen[z].includes(v)).map(v => kasten(v.s)), q = kasten(g.s);
    return alt.length && q.b > 0.15 * U && q.h > 0.15 * U ? { b: grenze(median(alt.map(v => v.b)) / q.b, 0.6, 1.6), h: grenze(median(alt.map(v => v.h)) / q.h, 0.6, 1.6) } : null; };
  if (basis) { const v = namen.flatMap(z => neu[z].filter(g => !g.klein).map(g => vergleich(z, g)).filter(Boolean)); gross.b = v.length >= 3 ? median(v.map(q => q.b)) : 1; }
  const angleichen = (g, z, klein) => {
    const v = vergleich(z, g), n = klein ? 0.35 : 0.75;
    if (!v && (klein || !/\p{L}/u.test(z))) return g;
    const fx = (v ? v.b : gross.b) ** n, fy = v ? v.h ** n : 1;
    return glyphe(g.t, schieb(g.s, 0, 0, fx, fy));
  };
  for (const z of namen) {
    const t = neu[z][0].t;
    let l = neu[z];
    const klein = l.map(g => g.klein);
    if (basis) {   // neue Zeichen so neigen und vergrößern, dass sie zu den vorhandenen passen
      const ziel = t === "B" ? W0.neigung_teil_b : W0.neigung_einzeln, s = buchst.length >= 5 ? Math.tan(grenze(ziel - eigenN, -15, 15) * Math.PI / 180) : 0, f = t === "B" ? W0.massstab_teil_b : 1;
      l = l.map(g => glyphe(t, karte(g.s, (x, y) => [(x - y * s) * f, y * f])));
      l = l.map((g, i) => angleichen(g, z, klein[i]));
      // Satzzeichen genau dorthin, wo die vorhandenen sitzen: Der Satz verschiebt sie danach alle um basis.hoehe
      if (!/[\p{L}\p{N}]/u.test(z) && basis.glyphen[z]) { const lage = s => { const q = kasten(s); return (q.y0 + q.y1) / 2; }, soll = median(basis.glyphen[z].map(g => lage(g.s))); l = l.map(g => glyphe(t, schieb(g.s, 0, soll - lage(g.s)))); }
    } else l = l.map(({ t, b, s }) => ({ t, b, s }));
    glyphen[z] = [...(glyphen[z]?.[0]?.t === t ? glyphen[z] : []), ...l]; herkunft[z] = "eigen";
  }
  // Maße der eigenen Zeichen; was fehlt, aus üblichen Verhältnissen
  const einzel = s => zeichenVon(s).filter(z => herkunft[z] === "eigen" && glyphen[z][0].t === "A");
  const mass = (s, unten) => median(einzel(s).map(z => median(glyphen[z].map(g => { const q = kasten(g.s); return unten ? q.y1 : -q.y0; }))));
  const oder = (v, sonst, lo, hi) => Number.isFinite(v) && v > 0 ? grenze(v, lo * U, hi * U) : sonst;
  let ober = mass(OBER), versal = mass(GROSS);
  const nO = einzel(OBER).length;   // ein, zwei Buchstaben sagen noch wenig: zur üblichen Oberlänge hin mitteln
  if (nO && nO < 3) ober = (nO * ober + (3 - nO) * 1.66 * U) / 3;
  ober = oder(ober, oder(versal, 1.66 * U, 1.2, 3), 1.2, 3); versal = oder(versal, 1.02 * ober, 1.15, 3);
  const m = { x: U, ober, versal, ziffer: oder(mass(ZIFFERN), 0.94 * versal, 1.1, 3), unten: oder(mass(UNTER, true), 0.62 * (basis ? 1 : ober / 1.66), 0.3, 1.8) };
  if (!Number.isFinite(mass(UNTER, true))) m.unten = 0.75 * (ober - U) + 0.1 * U;
  const werte = basis ? { ...W0 } : { ...W0, x_hoehe: U / K, oberlaenge: ober / K, unterlaenge: m.unten / K, grossbuchstabe: versal / K, ziffer: m.ziffer / K };
  const neigung = basis ? W0.neigung_einzeln : buchst.length >= 3 ? grenze(eigenN, -25, 35) : 0;
  if (!basis) Object.assign(werte, { wortabstand: 0.44, wortabstand_min: 0.3, wortabstand_max: 0.75, wortabstand_streuung: 0.1, ziffernabstand: 0.1 });
  if (!basis) for (const k of ["neigung_einzeln", "neigung_fliesstext", "neigung_teil_b"]) werte[k] = neigung;
  // Breite der eigenen Buchstaben im Vergleich zur Ersatzschrift
  const vb = zeichenVon("abcdeghknopqrsuvwxyzmBDEHKNRSU").filter(z => herkunft[z] === "eigen" && vorlage.zeichen[z]);
  const stil = { neigung, breit: 1 };
  const breit = median(vb.map(z => median(glyphen[z].map(g => kasten(g.s).b)) / kasten(ersatzAnpassen(z, vorlage, m, stil)).b));
  stil.breit = Number.isFinite(breit) ? grenze(1 + (breit - 1) * Math.min(1, vb.length / 4), 0.6, 1.5) : 0.95;

  const aufnehmen = (z, l, woher) => { glyphen[z] = vielfalt(z, l, U).map(st => glyphe("A", st)); herkunft[z] = woher; };
  const eigene = z => herkunft[z] === "eigen" && glyphen[z][0].t === "A" ? glyphen[z].map(g => g.s) : null;
  const abgeleitet = ableiten(eigene, m);
  for (const [z, l] of Object.entries(abgeleitet)) if (!glyphen[z]) aufnehmen(z, l, "abgeleitet");
  // Sätze: nur für Schriften, die ganz in der App entstehen; Probenbögen bringen ihre Maße selbst mit
  const saetze = basis ? [] : Object.entries(profil?.saetze || {}).map(([text, v]) => ({ text, st: v.at(-1).s.map(strichAusPunkten).filter(Boolean).map(([x, y, k]) => [x * U, y * U, k.map(q => q * U)]) }));
  Object.assign(werte, satzWerte(saetze, glyphen, K));
  // Mischformen: Umlaut aus Ersatz-Buchstaben mit eigenen Punkten gibt es nicht extra, die Ersatzschrift hat sie fertig
  const mathe = ersatzMatheAus(Object.fromEntries(Object.entries(glyphen).filter(([, g]) => g[0].t === "A")), werte);
  for (const z of Object.keys(vorlage.zeichen)) if (!glyphen[z] && z.trim()) aufnehmen(z, [ersatzAnpassen(z, vorlage, m, stil)], "ersatz");
  for (const [z, gs] of Object.entries(mathe.zeichen)) if (!glyphen[z]) { glyphen[z] = gs; herkunft[z] = "ersatz"; }
  /** Seltene Buchstaben (č, ş, é …) bei Bedarf aus Grundbuchstabe und Akzent zusammensetzen. → true, wenn es ging */
  const nachbauen = z => {
    if (glyphen[z]) return true;
    const [b, ...ak] = z.normalize("NFD"); if (!ak.length || !glyphen[b] || !ak.every(a => glyphen[AKZENTE[a]])) return false;
    aufnehmen(z, glyphen[b].map(g => { const q = kasten(g.s); return [...g.s, ...ak.flatMap(a => {
      const s = glyphen[AKZENTE[a]][0].s, r = kasten(s), breit = grenze(0.45 * U / Math.max(r.b, 0.05 * U), 0.3, 1), y = a === "\u0327" ? 0.05 * U - r.y0 * breit : q.y0 - 0.18 * U - r.y1 * breit;
      return schieb(s, (q.x0 + q.x1) / 2 - (r.x0 + r.x1) / 2 * breit, y, breit); })]; }), herkunft[b] === "eigen" ? "abgeleitet" : "ersatz");
    return true;
  };
  return { glyphen, werte, hoehe: { ...(basis?.hoehe || {}) }, groesse: { ...(basis?.groesse || {}) },
    mathe: basis?.mathe || mathe.mathe, mitMathebogen: !!basis?.mitMathebogen, herkunft, nachbauen };
}

/* ---------- Wie echt wird es? */
const DEUTSCH = "Zwei Boxer jagen Eva quer durch den Sylter Hafen, und die anderen sehen ihnen vom Ufer aus zu: Warum rennen sie so schnell? Am Abend ist es wieder ruhig, das Meer rauscht, der Wind weht über die Dünen. In der Schule haben wir 1, 2 oder 3 Stunden geübt.";
const wert = (h, n) => h === "eigen" ? (n >= 3 ? 1 : n === 2 ? 0.88 : 0.75) : h === "abgeleitet" ? 0.45 : 0;
/** Anteil „eigene Schrift“ am Text (0–100) und die Zeichen, die am meisten bringen: [{z, gewinn (Prozentpunkte), n}] */
export function guete(text, schrift, wieviele = 5) {
  const zaehl = new Map(); let ganz = 0, summe = 0;
  for (const z of (text.trim() ? text : DEUTSCH).normalize("NFC")) if (/[\p{L}\p{N}.,;:!?()„“'+=–\-]/u.test(z) && schrift.herkunft[z]) { zaehl.set(z, (zaehl.get(z) || 0) + 1); ganz++; }
  const v = [];
  for (const [z, n] of zaehl) {
    const g = schrift.glyphen[z].length, jetzt = wert(schrift.herkunft[z], g), dann = schrift.herkunft[z] === "eigen" ? wert("eigen", g + 1) : 0.75;
    summe += n * jetzt;
    if (dann > jetzt) v.push({ z, n, gewinn: 100 * n * (dann - jetzt) / ganz });
  }
  v.sort((a, b) => b.gewinn - a.gewinn || a.z.localeCompare(b.z));
  return { prozent: ganz ? Math.round(100 * summe / ganz) : 0, vorschlaege: v.slice(0, wieviele) };
}
