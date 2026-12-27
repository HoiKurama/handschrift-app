/* Natürliches Setzen (seit 2026-12-27): alles, was gesetzten Text von einer Computerschrift unterscheidet.
   Reine Rechenfunktionen ohne Oberfläche, von index.html beim Start geladen und in Node testbar (tests/js/lebendig.mjs).
   Strich = {sx, sy, k:[kx,ky,x,y,…], w, d?}; d = Druck je Knoten (Anfang und jedes Kurvenende), 1 = normal.
   K = Kästchenbreite. Zufall kommt immer von außen, damit eine Variante („Seed“) gleich bleibt. */

/** Stetiges Rauschen in einer Dimension: gleiche Saat → gleiche Kurve, Werte in [-1, 1], ändert sich langsam über x. */
export function rauschen1(saat) {
  const wert = i => { let h = Math.imul(i ^ (saat * 374761393 | 0), 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1; };
  return x => { const i = Math.floor(x), t = x - i, s = t * t * (3 - 2 * t); return wert(i) * (1 - s) + wert(i + 1) * s; };
}

/** Variante eines Zeichens wählen: nie die letzte, nie eine aus demselben Wort, solange es genug gibt.
    merk = {im: Map Variante → wie oft im Wort, letzte}; wird fortgeschrieben. Reichen die Varianten nicht,
    kommt die im Wort seltenste (nie zweimal hintereinander). */
export function varianteWaehlen(n, merk, zufall) {
  let wahl = [...Array(n).keys()].filter(i => i !== merk.letzte);
  if (!wahl.length) wahl = [0];
  const min = Math.min(...wahl.map(i => merk.im.get(i) || 0));
  wahl = wahl.filter(i => (merk.im.get(i) || 0) === min);
  const v = wahl[Math.min(wahl.length - 1, Math.floor(zufall() * wahl.length))];
  merk.im.set(v, (merk.im.get(v) || 0) + 1); merk.letzte = v;
  return v;
}

/** Glatte Verformung: ein sanftes Feld verschiebt den ganzen Buchstaben (Kreuzungen bleiben zusammen, kein Zittern).
    staerke = größte übliche Verschiebung, welle = Wellenlänge, beide in derselben Einheit wie die Striche. */
export function verziehen(striche, saat, staerke, welle) {
  const r = i => (rauschen1(saat + 101)(i * 7.31 + 0.5) + 1) / 2;
  const wellen = [0, 1, 2, 3].map(i => {
    const a = r(i) * 2 * Math.PI, f = 2 * Math.PI / (welle * (0.9 + 0.9 * r(i + 10)));
    return [Math.cos(a) * f, Math.sin(a) * f, r(i + 20) * 2 * Math.PI];
  });
  const fn = (x, y) => {
    const s = wellen.map(([fx, fy, p]) => Math.sin(fx * x + fy * y + p));
    return [x + staerke * (0.6 * s[0] + 0.4 * s[1]), y + staerke * (0.6 * s[2] + 0.4 * s[3])];
  };
  return striche.map(s => {
    const k = new Array(s.k.length), [sx, sy] = fn(s.sx, s.sy);
    for (let i = 0; i < s.k.length; i += 2) { const [x, y] = fn(s.k[i], s.k[i + 1]); k[i] = x; k[i + 1] = y; }
    return { ...s, sx, sy, k };
  });
}

/* ---------- Optischer Abstand: Umriss je Höhenband statt Kasten um den Buchstaben */
const BAND = 0.045, OBEN = 1.3, UNTEN = 0.7, N = Math.ceil((OBEN + UNTEN) / BAND);
/** Linker und rechter Rand der Striche je Höhenband (y = 0 Grundlinie). */
export function profil(striche, K) {
  const l = new Float64Array(N).fill(Infinity), r = new Float64Array(N).fill(-Infinity);
  let x0 = Infinity, x1 = -Infinity;
  const setz = (x, y) => {
    const b = Math.max(0, Math.min(N - 1, Math.floor((y / K + OBEN) / BAND)));
    if (x < l[b]) l[b] = x; if (x > r[b]) r[b] = x; if (x < x0) x0 = x; if (x > x1) x1 = x;
  };
  for (const s of striche) {
    let ax = s.sx, ay = s.sy; setz(ax, ay);
    for (let i = 0; i < s.k.length; i += 4) {
      const kx = s.k[i], ky = s.k[i + 1], x = s.k[i + 2], y = s.k[i + 3];
      const n = Math.max(1, Math.ceil((Math.abs(y - ay) + Math.abs(ky - ay)) / (BAND * K)));
      for (let j = 1; j <= n; j++) { const t = j / n, u = 1 - t; setz(u * u * ax + 2 * u * t * kx + t * t * x, u * u * ay + 2 * u * t * ky + t * t * y); }
      ax = x; ay = y;
    }
  }
  return { l, r, x0, x1 };
}
function luecken(a, b, xh, K) {   // je Band: Abstand bei Verschiebung 0; benachbarte Bänder zählen mit (nichts verhakt sich)
  const von = Math.floor((OBEN - xh / K * 1.15) / BAND), bis = Math.ceil((OBEN + 0.02) / BAND), zone = [];
  let eng = Infinity;
  for (let i = 0; i < N; i++) {
    const L = Math.min(b.l[Math.max(0, i - 1)], b.l[i], b.l[Math.min(N - 1, i + 1)]), g = L - a.r[i];
    if (g < eng) eng = g;
    if (i >= von && i <= bis) zone.push(Number.isFinite(b.l[i] - a.r[i]) ? b.l[i] - a.r[i] : Infinity);
  }
  return { eng, zone };
}
/** Helle Fläche zwischen zwei Buchstaben bei Verschiebung t, gemittelt über die x-Höhe; große Buchten zählen nur bis `deckel`. */
const weiss = (zone, t, deckel) => zone.reduce((s, g) => s + Math.max(0, Math.min(deckel, g + t)), 0) / zone.length;
export function weissBei(a, b, t, xh, K) { return weiss(luecken(a, b, xh, K).zone, t, 0.32 * K); }
/** Verschiebung für b, so dass die helle Fläche zwischen a und b `ziel` ist. Nie Berührung, nie weit vom Kasten-Abstand weg. */
export function optischerAbstand(a, b, ziel, xh, K) {
  const { eng, zone } = luecken(a, b, xh, K), kasten = a.x1 - b.x0;
  let lo = kasten - 0.2 * K, hi = kasten + 0.2 * K;
  for (let i = 0; i < 22; i++) { const t = (lo + hi) / 2; if (weiss(zone, t, 0.32 * K) < ziel) lo = t; else hi = t; }
  const t = (lo + hi) / 2;
  return Math.max(t, Number.isFinite(eng) ? 0.035 * K - eng : kasten - 0.1 * K);
}

/* ---------- Strichbreite und Umriss */
/** Breite je Knoten als Faktor: aus dem Stiftdruck (s.d), sonst aus der Form geschätzt (enge Kurven langsam = kräftiger,
    lange gerade Züge schnell = dünner, abwärts etwas kräftiger). Anfang und Ende laufen aus. */
export function breiten(s) {
  const n = s.k.length / 4, x = [s.sx], y = [s.sy];
  for (let i = 0; i < s.k.length; i += 4) { x.push(s.k[i + 2]); y.push(s.k[i + 3]); }
  const l = [0]; for (let i = 1; i <= n; i++) l.push(l[i - 1] + Math.hypot(x[i] - x[i - 1], y[i] - y[i - 1]));
  const ganz = l[n] || 0, w = s.w || 1.56;
  if (ganz < 1.6 * w) return new Array(n + 1).fill(1.12);   // Punkt
  let b;
  if (s.d && s.d.length === n + 1) b = s.d.slice();
  else {
    const f = 2.2 * w; b = [];
    let i0 = 0, i1 = 0;
    for (let i = 0; i <= n; i++) {
      while (l[i] - l[i0] > f) i0++;
      while (i1 < n && l[i1] - l[i] < f) i1++;
      const ax = x[i] - x[i0], ay = y[i] - y[i0], bx = x[i1] - x[i], by = y[i1] - y[i], la = Math.hypot(ax, ay), lb = Math.hypot(bx, by);
      const dreh = la && lb ? (1 - (ax * bx + ay * by) / (la * lb)) / 2 : 0;
      const ab = (y[i1] - y[i0]) / (Math.hypot(x[i1] - x[i0], y[i1] - y[i0]) || 1);
      b.push(0.96 + 0.16 * Math.min(1, dreh * 1.6) + 0.09 * ab);
    }
  }
  for (let runde = 0; runde < 2; runde++) b = b.map((v, i) => (b[Math.max(0, i - 1)] + 2 * v + b[Math.min(n, i + 1)]) / 4);
  const an = Math.min(1.2 * w, 0.2 * ganz), aus = Math.min(1.9 * w, 0.24 * ganz);
  return b.map((v, i) => {
    const a = s.offenA ? 1 : 0.74 + 0.26 * Math.min(1, l[i] / an), e = s.offenE ? 1 : 0.56 + 0.44 * Math.sqrt(Math.min(1, (ganz - l[i]) / aus));
    return v * a * e;
  });
}
/** Umriss eines Strichs als Liste geschlossener Vielecke [[x, y], …] (Füllregel „nonzero“), runde Enden. fein = Punktabstand.
    An Umkehrpunkten wird geteilt: Beide Teile enden dort rund, sonst sähe die Spitze abgeschnitten aus. */
export function umriss(s, faktor = 1, fein = 1.1) {
  const w = (s.w || 1.56) * faktor;
  const kreis = (x, y, r, a0 = 0, a1 = 2 * Math.PI, n = 12) => Array.from({ length: n }, (_, i) => { const a = a0 + (a1 - a0) * (n > 5 && a1 - a0 > 6 ? i / n : i / (n - 1)); return [x + r * Math.cos(a), y + r * Math.sin(a)]; });
  const b = breiten(s), p = [[s.sx, s.sy, b[0]]];
  let ax = s.sx, ay = s.sy;
  for (let i = 0, q = 0; i < s.k.length; i += 4, q++) {
    const kx = s.k[i], ky = s.k[i + 1], x = s.k[i + 2], y = s.k[i + 3];
    const n = Math.max(1, Math.ceil((Math.hypot(kx - ax, ky - ay) + Math.hypot(x - kx, y - ky)) / fein));
    for (let j = 1; j <= n; j++) {
      const t = j / n, u = 1 - t, px = u * u * ax + 2 * u * t * kx + t * t * x, py = u * u * ay + 2 * u * t * ky + t * t * y;
      const l = p[p.length - 1], ende = j === n && i + 4 >= s.k.length;
      if (Math.hypot(px - l[0], py - l[1]) < 0.35 * fein) { if (ende && p.length > 1) p[p.length - 1] = [px, py, b[q + 1]]; continue; }
      p.push([px, py, b[q] * u + b[q + 1] * t]);
    }
    ax = x; ay = y;
  }
  if (p.length < 2) return [kreis(s.sx, s.sy, 0.56 * w)];
  const teile = [];
  let von = 0;
  for (let i = 1; i < p.length - 1; i++) {
    const a = [p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]], c = [p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]];
    if (a[0] * c[0] + a[1] * c[1] < 0.35 * Math.hypot(...a) * Math.hypot(...c)) { teile.push(p.slice(von, i + 1)); von = i; }
  }
  teile.push(p.slice(von));
  return teile.map(q => vieleck(q, w, kreis));
}
function vieleck(p, w, kreis) {
  const li = [], re = [], n = p.length;
  for (let i = 0; i < n; i++) {
    const v = p[Math.max(0, i - 1)], h = p[Math.min(n - 1, i + 1)], l = Math.hypot(h[0] - v[0], h[1] - v[1]) || 1;
    const nx = -(h[1] - v[1]) / l * w * p[i][2] / 2, ny = (h[0] - v[0]) / l * w * p[i][2] / 2;
    li.push([p[i][0] + nx, p[i][1] + ny]); re.push([p[i][0] - nx, p[i][1] - ny]);
  }
  const wA = Math.atan2(p[0][1] - p[1][1], p[0][0] - p[1][0]), wE = Math.atan2(p[n - 1][1] - p[n - 2][1], p[n - 1][0] - p[n - 2][0]);
  const kappe = (q, a) => kreis(q[0], q[1], w * q[2] / 2, a + Math.PI / 2, a - Math.PI / 2, 9).slice(1, 8);
  return [...li, ...kappe(p[n - 1], wE), ...re.reverse(), ...kappe(p[0], wA)];
}
/** Tinte: Helligkeit und Breite schwanken ganz leicht und langsam von Strich zu Strich → [Aufhellung 0…1, Breitenfaktor]. */
const tinteA = rauschen1(4711), tinteB = rauschen1(815);
export const tinte = i => [0.05 * (1 + tinteA(i * 0.13)), 1 + 0.045 * tinteB(i * 0.09)];

/* ---------- Verbindungen zwischen Buchstaben */
/** Wie oft verbindet diese Schrift zwei Buchstaben? Aus Paaren und Wörtern: weniger Striche als einzeln geschrieben =
    verbunden. → {alle: Anteil über alles, je: {Buchstabe: Anteil nach diesem Buchstaben}} */
export function verbindungsAnteil(glyphen) {
  const einzeln = {}, je = {}, median = a => a.sort((p, q) => p - q)[Math.floor(a.length / 2)];
  for (const z in glyphen) if ([...z].length === 1) einzeln[z] = median(glyphen[z].map(g => g.s.length));
  let ja = 0, von = 0;
  for (const z in glyphen) {
    const c = [...z];
    if (c.length < 2 || !c.every(b => /\p{L}/u.test(b) && einzeln[b])) continue;
    for (const g of glyphen[z]) {
      const v = Math.max(0, Math.min(c.length - 1, c.reduce((s, b) => s + einzeln[b], 0) - g.s.length));
      ja += v; von += c.length - 1;
      if (c.length === 2) { je[c[0]] ??= [0, 0]; je[c[0]][0] += v; je[c[0]][1]++; }
    }
  }
  return { alle: von ? ja / von : null, je: Object.fromEntries(Object.entries(je).map(([b, [v, n]]) => [b, v / n])) };
}
const laenge = s => { let l = 0, x = s.sx, y = s.sy; for (let i = 0; i < s.k.length; i += 4) { l += Math.hypot(s.k[i + 2] - x, s.k[i + 3] - y); x = s.k[i + 2]; y = s.k[i + 3]; } return l; };
/** Verbindungsstrich vom Ausgang des linken zum Anfang des rechten Buchstabens, wenn beide dafür passen, sonst null.
    Markiert die verbundenen Enden (offenE/offenA), damit sie nicht auslaufen. */
export function verbinden(links, rechts, K) {
  const gross = st => st.filter(s => s.k.length >= 4 && laenge(s) > 0.09 * K);
  const L = gross(links), R = gross(rechts);
  if (!L.length || !R.length) return null;
  const endeX = s => s.k[s.k.length - 2], a = L.reduce((m, s) => endeX(s) > endeX(m) ? s : m), b = R[0], n = a.k.length;
  const E = [a.k[n - 2], a.k[n - 1]], S = [b.sx, b.sy];
  const zurueck = (s, weit) => { for (let i = s.k.length - 6; i >= 2; i -= 4) if (Math.hypot(E[0] - s.k[i], E[1] - s.k[i + 1]) > weit) return [s.k[i], s.k[i + 1]]; return [s.sx, s.sy]; };
  const vor = (s, weit) => { for (let i = 2; i < s.k.length; i += 4) if (Math.hypot(s.k[i] - S[0], s.k[i + 1] - S[1]) > weit) return [s.k[i], s.k[i + 1]]; return [s.k[s.k.length - 2], s.k[s.k.length - 1]]; };
  const pe = zurueck(a, 0.05 * K), ps = vor(b, 0.05 * K);
  const norm = (x, y) => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
  const de = norm(E[0] - pe[0], E[1] - pe[1]), ds = norm(ps[0] - S[0], ps[1] - S[1]);
  const dx = S[0] - E[0], dy = S[1] - E[1], weit = Math.hypot(dx, dy);
  const rechtsAus = Math.max(...links.map(s => Math.max(s.sx, ...s.k.filter((_, i) => i % 4 === 2)))) - E[0];
  const linksEin = S[0] - Math.min(...rechts.map(s => Math.min(s.sx, ...s.k.filter((_, i) => i % 4 === 2))));
  if (rechtsAus > 0.05 * K || linksEin > 0.07 * K || dx < 0.015 * K || weit > 0.3 * K || Math.abs(dy) > 0.24 * K) return null;
  if (de[0] < 0.35 || ds[0] < -0.45 || E[1] > 0.06 * K || E[1] < -0.32 * K) return null;
  const h = 0.4 * weit, c1 = [E[0] + de[0] * h, E[1] + de[1] * h], c2 = [S[0] - Math.max(0, ds[0]) * h, S[1] - ds[1] * h * 0.6];
  const m = [(c1[0] + c2[0]) / 2, (c1[1] + c2[1]) / 2];
  a.offenE = true; b.offenA = true;
  return { sx: E[0], sy: E[1], k: [...c1, ...m, ...c2, ...S], w: a.w, offenA: true, offenE: true };
}

/** Punkte über Ä, Ö, Ü auf höchstens `max` über den Buchstaben senken (auf Probenbögen geraten sie oft zu hoch). */
export function punkteSenken(varianten, max) {
  return varianten.map(g => {
    const r = g.s.map(([, sy, k]) => { let o = sy, u = sy; for (let i = 3; i < k.length; i += 4) { o = Math.min(o, k[i]); u = Math.max(u, k[i]); } return [o, u]; });
    const ganz = Math.min(...r.map(q => q[0])), unten = Math.max(...r.map(q => q[1])), hoch = q => q[1] < ganz + 0.3 * (unten - ganz);
    const koerper = r.filter(q => !hoch(q));
    if (!koerper.length || koerper.length === r.length) return g;
    const luft = Math.min(...koerper.map(q => q[0])) - Math.max(...r.filter(hoch).map(q => q[1]));
    if (luft <= max) return g;
    const ab = luft - max;
    return { ...g, s: g.s.map((st, i) => hoch(r[i]) ? [st[0], st[1] + ab, st[2].map((v, j) => j % 2 ? v + ab : v), ...st.slice(3)] : st) };
  });
}
