/* lernen.js – eigene Handschrift aus ausgefüllten Probenbögen bauen (Kopie für alle, 2026-12-06).

   Nachbau des Python-Wegs, Schritt für Schritt gleich gerechnet:
     goodnotes.lies → liesGoodnotes      pdf.seiten_beschriftungen → beschriftungen
     proben.lies_bogen → probenLesen      matheproben.lies_mathebogen → probenLesen("mathe")
     schrift.schrift_bauen + formelsatz.mathe_bauen + web.exportieren → schriftBauen
   Ausgabe im Format von daten.json (glyphen, werte, hoehe, groesse, mathe). Läuft im Browser und in Node
   (Gegenprobe: tests/test_lernen.py). Ändert sich der Python-Weg, muss diese Datei mit.
   Lässt sich ein Messwert bei einer fremden Schrift nicht bestimmen, nimmt schriftBauen einen Standardwert
   und schreibt eine Meldung. */

// ------------------------------------------------------------------ Bytes, Protobuf, ZIP, LZ4
const dec = new TextDecoder();
const txt = b => dec.decode(b);
const latin1 = b => { let s = ""; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return s; };
const ausLatin1 = s => Uint8Array.from(s, c => c.charCodeAt(0));

function liesVarint(b, i) {
  let w = 0, f = 1;
  for (;;) { if (i >= b.length) throw new Error("Varint zu kurz"); const c = b[i++]; w += (c & 127) * f; f *= 128; if (c < 128) break; }
  return [w, i];
}
function pbLesen(b) {   // → [[Feld, Typ, Wert]]; Wert: Zahl (Typ 0) oder Bytes
  const out = []; let i = 0;
  while (i < b.length) {
    let k; [k, i] = liesVarint(b, i);
    const f = Math.floor(k / 8), t = k % 8;
    if (f === 0) throw new Error("Feld 0");
    let v;
    if (t === 0) [v, i] = liesVarint(b, i);
    else if (t === 1) { v = b.subarray(i, i + 8); i += 8; }
    else if (t === 5) { v = b.subarray(i, i + 4); i += 4; }
    else if (t === 2) { let n; [n, i] = liesVarint(b, i); if (i + n > b.length) throw new Error("zu kurz"); v = b.subarray(i, i + n); i += n; }
    else throw new Error("Typ " + t);
    out.push([f, t, v]);
  }
  return out;
}
const feld = (felder, nr, standard) => { for (const [f, , v] of felder) if (f === nr) return v; return standard; };
function datensaetze(b) { const out = []; for (let i = 0; i < b.length;) { let n; [n, i] = liesVarint(b, i); out.push(b.subarray(i, i + n)); i += n; } return out; }
function verbinde(teile) { const out = new Uint8Array(teile.reduce((a, t) => a + t.length, 0)); let o = 0; for (const t of teile) { out.set(t, o); o += t.length; } return out; }
async function entpackeStrom(bytes, art) { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream(art))).arrayBuffer()); }

export async function zipLesen(buf) {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let e = buf.length - 22;
  while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error("Das ist keine GoodNotes-Datei.");
  const n = dv.getUint16(e + 10, true), out = [];
  let p = dv.getUint32(e + 16, true);
  for (let i = 0; i < n; i++) {
    if (dv.getUint32(p, true) !== 0x02014b50) throw new Error("Die Datei ist beschädigt.");
    const methode = dv.getUint16(p + 10, true), gepackt = dv.getUint32(p + 20, true);
    const ln = dv.getUint16(p + 28, true), le = dv.getUint16(p + 30, true), lc = dv.getUint16(p + 32, true), lokal = dv.getUint32(p + 42, true);
    const name = txt(buf.subarray(p + 46, p + 46 + ln));
    const start = lokal + 30 + dv.getUint16(lokal + 26, true) + dv.getUint16(lokal + 28, true);
    const roh = buf.subarray(start, start + gepackt);
    out.push({ name, daten: methode === 8 ? await entpackeStrom(roh, "deflate-raw") : roh.slice() });
    p += 46 + ln + le + lc;
  }
  return out;
}
function lz4Block(src, n) {
  const out = new Uint8Array(n); let o = 0, i = 0;
  while (i < src.length) {
    const tk = src[i++]; let lit = tk >> 4;
    if (lit === 15) { let c; do { c = src[i++]; lit += c; } while (c === 255); }
    out.set(src.subarray(i, i + lit), o); o += lit; i += lit;
    if (i >= src.length || o >= n) break;
    const ab = src[i] | (src[i + 1] << 8); i += 2;
    let len = tk & 15;
    if (len === 15) { let c; do { c = src[i++]; len += c; } while (c === 255); }
    len += 4;
    for (let k = 0; k < len; k++, o++) out[o] = out[o - ab];
  }
  return out.subarray(0, o);
}
function entpacken(b) {   // wie goodnotes.entpacken (Apple-LZ4-Blöcke)
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength), teile = [];
  for (let i = 0; i + 4 <= b.length;) {
    const m = txt(b.subarray(i, i + 4));
    if (m === "bv4$") break;
    if (m === "bv41") { const n = dv.getUint32(i + 4, true), c = dv.getUint32(i + 8, true); teile.push(lz4Block(b.subarray(i + 12, i + 12 + c), n)); i += 12 + c; }
    else if (m === "bv4-") { const n = dv.getUint32(i + 4, true); teile.push(b.subarray(i + 8, i + 8 + n)); i += 8 + n; }
    else throw new Error("unbekannter Block");
  }
  return verbinde(teile);
}

// ------------------------------------------------------------------ GoodNotes lesen (wie goodnotes.lies)
const PDF_ZU_EINHEIT = 11 / 6, KARO = 16 * PDF_ZU_EINHEIT, SEITENBREITE = 834.24;
const BAUPLAN = "vuA(v)A(S(uu))A(S(uuuu))vA(f)";

function strichLesen(daten) {   // → {start, stuecke, breite, nr} oder null; wirft bei fremden Objekten
  const d = entpacken(daten);
  if (txt(d.subarray(0, 4)) !== "tpl\0") throw new Error("keine tpl-Daten");
  const ende = d.indexOf(0, 8);
  if (ende < 0 || txt(d.subarray(8, ende)) !== BAUPLAN) throw new Error("anderer Bauplan");
  const dv = new DataView(d.buffer, d.byteOffset, d.byteLength);
  let i = ende + 1 + 2;
  const breite = dv.getFloat32(i, true); i += 4;
  let n = dv.getUint32(i, true); i += 4 + 2 * n;
  n = dv.getUint32(i, true); i += 4;
  const start = [];
  for (let k = 0; k < n; k++, i += 8) start.push([dv.getFloat32(i, true), dv.getFloat32(i + 4, true)]);
  n = dv.getUint32(i, true); i += 4;
  const stuecke = [];
  for (let k = 0; k < n; k++, i += 16) stuecke.push([dv.getFloat32(i, true), dv.getFloat32(i + 4, true), dv.getFloat32(i + 8, true), dv.getFloat32(i + 12, true)]);
  i += 2; n = dv.getUint32(i, true); i += 4 + 4 * n;
  if (i !== d.length) throw new Error("Reste am Ende");
  if (!start.length) return null;
  return { start: start[0], stuecke, breite, nr: 0 };
}
const schl = v => v === undefined ? "\u0000" : (typeof v === "number" ? "#" + v : latin1(v));
function seiteLesen(name, b) {
  const seite = { datei: name, striche: [], pdfSeite: 0, schluessel: "", karo: null, unlesbar: 0 };
  const nummern = new Map(), geloescht = new Set();
  for (const d of datensaetze(b)) {
    const p = pbLesen(d);
    let inhalt = feld(p, 7);
    if (inhalt === undefined) {
      nummern.set(schl(feld(p, 1)), feld(p, 9, 0));
      if (feld(p, 3) === 1) geloescht.add(schl(feld(p, 1)));
      continue;
    }
    inhalt = pbLesen(inhalt);
    const daten = feld(inhalt, 2);
    if (daten === undefined) continue;
    if (geloescht.has(schl(feld(inhalt, 1))) || feld(inhalt, 14) === 1) continue;
    let s;
    try { s = strichLesen(daten); } catch { seite.unlesbar++; continue; }   // anderes Objekt (Form, Text …)
    if (s) { s.nr = nummern.get(schl(feld(inhalt, 1))) ?? 0; seite.striche.push(s); }
  }
  return seite;
}
const uuidZahl = s => BigInt("0x" + s.replaceAll("-", ""));
function seitenAngaben(ereignisse) {
  const papier = new Map(), ebenen = new Map();
  for (const d of datensaetze(ereignisse)) {
    for (const [f, t, v] of pbLesen(d)) {
      if (t !== 2) continue;
      let p; try { p = pbLesen(v); } catch { continue; }
      if (f === 2 && feld(p, 8) !== undefined && feld(p, 5) !== undefined) {
        const karo = feld(p, 7);
        papier.set(schl(feld(p, 2)), { pdfSeite: feld(p, 5), anhang: feld(p, 4) instanceof Uint8Array ? txt(feld(p, 4)) : "",
          karo: karo instanceof Uint8Array ? new DataView(karo.buffer, karo.byteOffset, 8).getFloat64(0, true) : null });
      } else if (f === 54 && feld(p, 3) !== undefined) {
        const id = feld(p, 2), k = schl(id);
        if (!ebenen.has(k)) ebenen.set(k, { id });
        const e = ebenen.get(k);
        try { e.papier = schl(feld(pbLesen(feld(p, 3)), 1)); } catch { continue; }
        if (feld(p, 4) !== undefined) { try { e.schluessel = latin1(feld(pbLesen(feld(p, 4)), 1, new Uint8Array())); } catch {} }
      }
    }
  }
  const out = new Map();
  for (const e of ebenen.values()) {
    if (!papier.has(e.papier) || !(e.id instanceof Uint8Array)) continue;
    let z; try { z = uuidZahl(txt(e.id)); } catch { continue; }
    out.set((z + 1n).toString(), { ...papier.get(e.papier), schluessel: e.schluessel ?? "" });
  }
  return out;
}
/** GoodNotes-Datei (Bytes) → {seiten, pdf}; Seiten in GoodNotes-Reihenfolge, jede mit ihrem Hintergrund (s.pdf).
    pdf ist das erste PDF der Datei. s.unlesbar zählt Objekte, die keine bekannten Stiftstriche sind. */
export async function liesGoodnotes(bytes) {
  const eintraege = await zipLesen(bytes);
  const seiten = eintraege.filter(e => e.name.startsWith("notes/")).map(e => seiteLesen(e.name, e.daten));
  const ev = eintraege.find(e => e.name === "index.events.pb");
  const angaben = ev ? seitenAngaben(ev.daten) : new Map();
  const istPdf = e => e.name.startsWith("attachments/") && latin1(e.daten.subarray(0, 5)) === "%PDF-";
  const pdf = eintraege.find(istPdf)?.daten ?? null;
  const pfade = new Map(), ia = eintraege.find(e => e.name === "index.attachments.pb");   // Anhang-Kennung → Datei
  if (ia) for (const d of datensaetze(ia.daten)) { try { const p = pbLesen(d); pfade.set(txt(feld(p, 1)), txt(feld(p, 2))); } catch {} }
  const pdfVon = id => eintraege.find(e => e.name === (pfade.get(id) ?? "attachments/" + id) && istPdf(e))?.daten ?? null;
  for (const s of seiten) {
    let a = {}; try { a = angaben.get(uuidZahl(s.datei.split("/")[1]).toString()) || {}; } catch {}
    s.pdfSeite = a.pdfSeite ?? 0; s.karo = a.karo ?? null; s.schluessel = a.schluessel ?? "";
    s.pdf = a.anhang ? pdfVon(a.anhang) : pdf;
  }
  seiten.sort((a, b) => a.schluessel < b.schluessel ? -1 : a.schluessel > b.schluessel ? 1 : a.pdfSeite - b.pdfSeite);
  return { seiten, pdf };
}

// ------------------------------------------------------------------ Beschriftungen im Hintergrund-PDF (wie pdf.py)
const CP1252 = { 0x80: "€", 0x82: "‚", 0x83: "ƒ", 0x84: "„", 0x85: "…", 0x86: "†", 0x87: "‡", 0x88: "ˆ", 0x89: "‰", 0x8a: "Š",
  0x8b: "‹", 0x8c: "Œ", 0x8e: "Ž", 0x91: "‘", 0x92: "’", 0x93: "“", 0x94: "”", 0x95: "•", 0x96: "–", 0x97: "—", 0x98: "˜",
  0x99: "™", 0x9a: "š", 0x9b: "›", 0x9c: "œ", 0x9e: "ž", 0x9f: "Ÿ" };
function pdfText(roh) {   // roh: latin1-String mit PDF-Escapes → Text (cp1252)
  const out = [];
  for (let i = 0; i < roh.length;) {
    const c = roh.charCodeAt(i);
    if (c === 0x5c) {
      const m = /^[0-7]{1,3}/.exec(roh.slice(i + 1, i + 4));
      if (/[0-9]/.test(roh[i + 1] ?? "") && m) { out.push(parseInt(m[0], 8)); i += 1 + m[0].length; continue; }
      const n = roh[i + 1] ?? "";
      out.push(...({ n: [10], r: [13], t: [9] }[n] ?? [...n].map(x => x.charCodeAt(0))));
      i += 2; continue;
    }
    out.push(c); i++;
  }
  return out.map(b => CP1252[b] ?? String.fromCharCode(b)).join("");
}
const TEXT_RE = /BT \/F1 ([\d.]+) Tf ([\d.]+) ([\d.]+) ([\d.]+) rg ([\d.]+) ([\d.]+) Td \((.*?)\) Tj ET/g;
/** Hintergrund-PDF → je Seite [{text, x, y, groesse, muster}] (Einheiten der Strichdaten, y von oben). */
export async function beschriftungen(pdf) {
  const s = latin1(pdf), obj = new Map();
  for (const m of s.matchAll(/(\d+) 0 obj\s*([\s\S]*?)endobj/g)) obj.set(+m[1], m[2]);
  const seitenObj = [...obj.values()].find(v => v.includes("/Type /Pages"));
  if (!seitenObj) throw new Error("Im Bogen fehlt das Seitenverzeichnis.");
  const kinder = [.../(\d+) 0 R/g[Symbol.matchAll](/\/Kids \[(.*?)\]/.exec(seitenObj)[1])].map(m => +m[1]);
  const out = [];
  for (const k of kinder) {
    const seite = obj.get(k);
    const hoehe = parseFloat(/\/MediaBox \[[\d.]+ [\d.]+ [\d.]+ ([\d.]+)\]/.exec(seite)[1]);
    const inhalt = obj.get(+/\/Contents (\d+) 0 R/.exec(seite)[1]);
    let strom = /stream\r?\n([\s\S]*?)\r?\nendstream/.exec(inhalt)[1];
    if (inhalt.includes("/FlateDecode")) strom = latin1(await entpackeStrom(ausLatin1(strom), "deflate"));
    const liste = [];
    for (const m of strom.matchAll(TEXT_RE)) {
      const [, gr, r, g, b, x, y, t] = m;
      liste.push({ text: pdfText(t), x: parseFloat(x) * PDF_ZU_EINHEIT, y: (hoehe - parseFloat(y)) * PDF_ZU_EINHEIT,
        groesse: parseFloat(gr), muster: r === "0.38" && g === "0.5" && b === "0.68" });
    }
    out.push(liste);
  }
  return out;
}

// ------------------------------------------------------------------ Mathe-Helfer (wie statistics, numpy)
const summe = a => a.reduce((x, y) => x + y, 0);
const mittel = a => { if (!a.length) throw new Error("leer"); return summe(a) / a.length; };
const median = a => { if (!a.length) throw new Error("leer"); const s = [...a].sort((x, y) => x - y), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
const pstdev = a => { const m = mittel(a); return Math.sqrt(mittel(a.map(x => (x - m) ** 2))); };
const steigung = (xs, ys) => { const mx = mittel(xs), my = mittel(ys); let z = 0, n = 0; xs.forEach((x, i) => { z += (x - mx) * (ys[i] - my); n += (x - mx) ** 2; }); return z / n; };
function pyRound(x) { const f = Math.floor(x), d = x - f; return d > 0.5 ? f + 1 : d < 0.5 ? f : (f % 2 === 0 ? f : f + 1); }
const zeichenVon = s => [...s];
const istAlnum = z => /^[\p{L}\p{N}]$/u.test(z);
const maxNach = (liste, fn) => liste.reduce((m, x) => fn(x) > fn(m) ? x : m);   // erstes Maximum wie Python max()

// ------------------------------------------------------------------ Striche
function punkte(s, schritte = 6) {
  const out = [s.start]; let [x0, y0] = s.start;
  for (const [kx, ky, x, y] of s.stuecke) {
    for (let i = 1; i <= schritte; i++) {
      const t = i / schritte, a = (1 - t) ** 2, b = 2 * (1 - t) * t, c = t * t;
      out.push([a * x0 + b * kx + c * x, a * y0 + b * ky + c * y]);
    }
    x0 = x; y0 = y;
  }
  return out;
}
function rahmenS(s) {
  const p = punkte(s, 2); let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of p) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
  return [x0, y0, x1, y1];
}
function rahmenL(striche) {
  const r = striche.map(rahmenS);
  return [Math.min(...r.map(q => q[0])), Math.min(...r.map(q => q[1])), Math.max(...r.map(q => q[2])), Math.max(...r.map(q => q[3]))];
}
const verschiebe = (s, dx, dy) => ({ start: [s.start[0] + dx, s.start[1] + dy], stuecke: s.stuecke.map(([a, b, c, d]) => [a + dx, b + dy, c + dx, d + dy]), breite: s.breite, nr: s.nr });
const strecke = (s, f) => ({ start: [s.start[0] * f, s.start[1] * f], stuecke: s.stuecke.map(([a, b, c, d]) => [a * f, b * f, c * f, d * f]), breite: s.breite, nr: s.nr });
const nachNr = st => [...st].sort((a, b) => a.nr - b.nr);

// ------------------------------------------------------------------ Probenbögen lesen (wie proben.py, matheproben.py)
const KARO_VERSATZ_STANDARD = 15.5 * PDF_ZU_EINHEIT;
let KARO_VERSATZ = KARO_VERSATZ_STANDARD;
const karoLinie = k => KARO_VERSATZ + k * KARO;
function grundlinieUnter(y) { let k = 0; while (karoLinie(k) < y) k++; return karoLinie(k); }

function gruppen(striche, n) {   // wie proben._gruppen → [gruppen, schaerfe]
  if (!striche.length) return [[], 0];
  const sortiert = [...striche].sort((a, b) => rahmenS(a)[0] - rahmenS(b)[0]);
  const bloecke = [[sortiert[0]]], rechts = [rahmenS(sortiert[0])[2]];
  for (const s of sortiert.slice(1)) {
    const [x0, , x1] = rahmenS(s);
    if (x0 <= rechts.at(-1)) { bloecke.at(-1).push(s); rechts[rechts.length - 1] = Math.max(rechts.at(-1), x1); }
    else { bloecke.push([s]); rechts.push(x1); }
  }
  const luecken = bloecke.slice(1).map((b, i) => Math.min(...b.map(s => rahmenS(s)[0])) - rechts[i]);
  if (bloecke.length < n) return [bloecke, 0];
  const schnitte = [...luecken.keys()].sort((i, j) => luecken[j] - luecken[i]).slice(0, n - 1).sort((i, j) => i - j);
  const out = []; let start = 0;
  for (const i of schnitte) { out.push(bloecke.slice(start, i + 1).flat()); start = i + 1; }
  out.push(bloecke.slice(start).flat());
  const getrennt = schnitte.map(i => luecken[i]), innen = luecken.filter((_, i) => !schnitte.includes(i));
  const schaerfe = !getrennt.length || !innen.length || Math.max(...innen) <= 0 ? Infinity : Math.min(...getrennt) / Math.max(...innen);
  return [out, schaerfe];
}
function gewichteteUnterkante(striche) {
  const paare = striche.map(s => { const r = rahmenS(s); return [r[3], r[3] - r[1] + 0.1]; }).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const halb = summe(paare.map(p => p[1])) / 2; let s = 0;
  for (const [m, w] of paare) { s += w; if (s >= halb) return m; }
  return paare.at(-1)[0];
}
function gemesseneGrundlinie(striche) {
  if (!striche.length) return null;
  return karoLinie(pyRound((gewichteteUnterkante(striche) - karoLinie(0)) / KARO));
}
const probeRahmen = p => rahmenL(p.striche);

/** Alle Probenbögen einer Datei. Viele legen die Bögen in ein gemeinsames Heft: Dann gehört jede Seite zu dem PDF,
    das ihr Hintergrund ist. Andere Seiten im Heft werden übergangen; liegt ein Bogen doppelt drin, zählt der mit
    den meisten Strichen. */
export async function boegenErkennen(bytes) {
  const doc = await liesGoodnotes(bytes), gruppen = new Map(), gefunden = new Map();
  for (const s of doc.seiten) if (s.pdf) { if (!gruppen.has(s.pdf)) gruppen.set(s.pdf, []); gruppen.get(s.pdf).push(s); }
  if (!gruppen.size) throw new Error("In der Datei steckt kein Probenbogen (kein PDF).");
  let fehler;
  for (const [pdf, seiten] of gruppen) {
    let b;
    try { b = await bogenAusDokument({ pdf, seiten }); } catch (e) { fehler = e; continue; }
    if (!gefunden.has(b.art) || b.striche > gefunden.get(b.art).striche) gefunden.set(b.art, b);
  }
  if (!gefunden.size) throw gruppen.size > 1 ? new Error("In dem Heft ist keiner der Probenbögen.") : fehler;
  return [...gefunden.values()];
}
/** Der erste Bogen einer Datei: „buchstaben“, „paare“ oder „mathe“ (am grauen Titel). */
export async function bogenErkennen(bytes) { return (await boegenErkennen(bytes))[0]; }
/** Wie bogenErkennen, aber aus schon gelesenem Dokument {pdf, seiten: [{pdfSeite, striche}]} (auch für Tests). */
export async function bogenAusDokument(doc) {
  if (!doc.pdf) throw new Error("In der Datei steckt kein Probenbogen (kein PDF).");
  let seiten;
  try { seiten = await beschriftungen(doc.pdf); } catch { throw new Error("Das ist keiner der Probenbögen."); }
  const titel = seiten.flat().filter(b => !b.muster).map(b => b.text).join(" ");
  const art = /Probenbogen Paare/.test(titel) ? "paare" : /Probenbogen Mathe/.test(titel) ? "mathe"
    : seiten.flat().some(b => b.muster) ? "buchstaben" : null;
  if (!art) throw new Error("Das ist keiner der Probenbögen.");
  // Bögen mit großen Kästchen (grossbogen.py): Titel „Kästchen 1,5-fach“. Alles durch den Faktor teilen,
  // dann liegt jede Karolinie wie beim normalen Bogen und der Rest des Lesers bleibt gleich.
  const fm = /Kästchen (\d+(?:,\d+)?)-fach/.exec(titel), faktor = fm ? parseFloat(fm[1].replace(",", ".")) : 1;
  if (faktor !== 1) {
    for (const liste of seiten) for (const b of liste) { b.x /= faktor; b.y /= faktor; }
    for (const s of doc.seiten) s.striche = s.striche.map(q => strecke(q, 1 / faktor));
  }
  return { art, doc, seiten, faktor, striche: doc.seiten.reduce((a, s) => a + s.striche.length, 0),
    unlesbar: doc.seiten.reduce((a, s) => a + (s.unlesbar ?? 0), 0) };
}

function zeilenBuchstaben(seiten, grund, nurB) {
  const namen = grund.boegen.namen, zeilen = [];
  seiten.forEach((beschr, i) => {
    const seiteNr = i + 1, muster = beschr.filter(b => b.muster);
    const teilA = !nurB && beschr.some(b => !b.muster && /^Teil A/.test(b.text));   // normaler Bogen: Seite 1–3
    const spalten = [...new Set(muster.map(b => pyRound(b.x)))].sort((a, b) => a - b);
    for (const b of muster) {
      const gl = grundlinieUnter(b.y), spalte = spalten.indexOf(pyRound(b.x));
      // bis zur nächsten Beschriftung derselben Zeile; steht rechts keine, gehört die ganze Zeile dazu (große Schrift)
      const rechts = muster.filter(m => Math.abs(m.y - b.y) < 1 && m.x > b.x + 1).map(m => m.x);
      const xBis = rechts.length ? Math.min(...rechts) - 5 : SEITENBREITE;
      const text = namen[b.text] ?? b.text;
      if (zeichenVon(text).length > 15) {   // Satz aus Teil C: geschrieben 1 und 3 Kästchen unter die Beschriftung
        for (const k of [1, 3]) zeilen.push({ schluessel: text, teil: "C", seite: seiteNr, grundlinie: gl + k * KARO, xVon: b.x, xBis, erwartet: text.split(/\s+/).filter(Boolean).length, striche: [] });
      } else if (teilA) zeilen.push({ schluessel: text, teil: "A", seite: seiteNr, grundlinie: gl, xVon: b.x, xBis, erwartet: 5, striche: [] });
      else zeilen.push({ schluessel: text, teil: "B", seite: seiteNr, grundlinie: gl, xVon: b.x, xBis, erwartet: 3, striche: [] });
    }
  });
  return zeilen;
}
const MATHE_BAND = { A: [1.5, 0.5], B: [2.0, 1.0], C: [1.5, 1.5] }, MATHE_ANZAHL = { A: 5, B: 3 };
function zeilenMathe(seiten, grund) {
  const teile = grund.boegen.mathe_teile, zeilen = [];
  seiten.forEach((beschr, i) => {
    const seiteNr = i + 1, muster = beschr.filter(b => b.muster);
    for (const b of muster) {
      const teil = teile[b.text];
      if (!teil) throw new Error(`Unbekannte Beschriftung „${b.text}“ auf Seite ${seiteNr}`);
      const gl = grundlinieUnter(b.y);
      if (teil === "C") { for (const t of [2, 5]) zeilen.push({ schluessel: b.text, teil, seite: seiteNr, grundlinie: gl + t * KARO, xVon: 0, xBis: SEITENBREITE, erwartet: 1, striche: [] }); continue; }
      const rechts = muster.filter(m => Math.abs(m.y - b.y) < 1 && m.x > b.x + 1).map(m => m.x);
      zeilen.push({ schluessel: b.text, teil, seite: seiteNr, grundlinie: gl, xVon: b.x, xBis: rechts.length ? Math.min(...rechts) - 5 : SEITENBREITE, erwartet: MATHE_ANZAHL[teil], striche: [] });
    }
  });
  return zeilen;
}

/** Wie hoch reicht die Schrift über die Linie? Median je Zeile (Teil A/B), in Kästchen. Kleine Schrift: 0,3 bis 0,46. */
function schrifthoehe(zeilen) {
  const h = [];
  for (const z of zeilen) if (z.teil !== "C" && z.striche.length) h.push((z.grundlinie - Math.min(...z.striche.map(s => rahmenS(s)[1]))) / KARO);
  return h.length ? median(h) : 0;
}
const GROSSE_SCHRIFT = 0.7;   // ab hier (Kästchen über der Linie, etwa doppelt so groß wie kleine Schrift) gleicht der Leser aus

/* Größere Schrift auf dem normalen Bogen: Zwei Zeichen stehen nebeneinander, die Proben des linken reichen dann oft
   über die rechte Beschriftung hinaus. Solange die Reihenfolge stimmt, ist die ganze Zeile eine Folge von n1 + n2
   Proben: erst die linken, dann die rechten. Erst die Grenze zwischen übereinanderliegenden Zeilen,
   dann waagerecht: nur wenn die Zeilen einzeln nicht aufgehen, wird so neu verteilt
   (bei kleiner Schrift ändert sich nichts). Gibt die Zahl der so ausgeglichenen Zeilenpaare zurück. */
function groesseAusgleichen(zeilen) {
  if (schrifthoehe(zeilen) < GROSSE_SCHRIFT) return 0;
  const reihen = new Map();
  for (const z of zeilen) {
    if (z.teil === "C") continue;
    const k = `${z.seite}/${Math.round(z.grundlinie)}`;
    if (!reihen.has(k)) reihen.set(k, []);
    reihen.get(k).push(z);
  }
  const geht = (z, schwelle) => { const [g, sch] = gruppen(z.striche, z.erwartet); return g.length === z.erwartet && sch >= schwelle; };
  let n = 0;
  // 1. senkrecht: bei großer Schrift greifen Unterlängen und hohe Zeichen (“ ' ´) in die Nachbarzeile. Grenze zwischen
  //    zwei übereinanderliegenden Zeilen so verschieben, dass beide aufgehen (sonst bleibt sie, wo sie war).
  const mitte = s => { const r = rahmenS(s); return [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2]; };
  const punkte = z => (geht(z, 1.5) ? 2 : gruppen(z.striche, z.erwartet)[0].length === z.erwartet ? 1 : 0);
  const streuung = z => {   // wie verschieden hoch die Proben einer Zeile sind (Variationskoeffizient)
    const h = gruppen(z.striche, z.erwartet)[0].map(g => { const r = rahmenL(g); return r[3] - r[1] + 0.05 * KARO; });
    return h.length > 1 ? pstdev(h) / mittel(h) : 1;
  };
  const sortiert = zeilen.filter(z => z.teil !== "C").sort((a, b) => a.seite - b.seite || a.grundlinie - b.grundlinie);
  for (const l of sortiert) {
    const u = sortiert.filter(o => o.seite === l.seite && o.grundlinie < l.grundlinie - 1 && o.xVon < l.xBis && l.xVon < o.xBis)
      .sort((a, b) => b.grundlinie - a.grundlinie)[0];
    if (!u || l.grundlinie - u.grundlinie > 3.5 * KARO || (geht(u, 1.5) && geht(l, 1.5))) continue;
    const fest = new Map(), beweglich = [];
    for (const [z, o] of [[u, l], [l, u]]) for (const s of z.striche) {
      const [mx] = mitte(s);
      if (o.xVon <= mx && mx < o.xBis) beweglich.push(s); else fest.set(s, z);
    }
    const pu = punkte(u), pl = punkte(l), vorher = pu + pl, alt = [u.striche, l.striche], sv = streuung(u) + streuung(l);
    let best = null;
    for (let b = u.grundlinie + 0.2 * KARO; b < l.grundlinie - 0.3 * KARO; b += 0.1 * KARO) {
      u.striche = [...fest].filter(([, z]) => z === u).map(([s]) => s).concat(beweglich.filter(s => mitte(s)[1] < b));
      l.striche = [...fest].filter(([, z]) => z === l).map(([s]) => s).concat(beweglich.filter(s => mitte(s)[1] >= b));
      const qu = punkte(u), ql = punkte(l), p = qu + ql, abstand = Math.abs(b - (l.grundlinie - 1.5 * KARO));
      if (p > vorher && qu >= pu && ql >= pl && streuung(u) + streuung(l) <= sv + 0.02 && (!best || p > best.p || (p === best.p && abstand < best.abstand))) best = { p, abstand, u: u.striche, l: l.striche };
    }
    if (best) { u.striche = nachNr(best.u); l.striche = nachNr(best.l); n++; } else [u.striche, l.striche] = alt;
  }
  // 2. waagerecht (siehe oben)
  for (const reihe of reihen.values()) {
    reihe.sort((a, b) => a.xVon - b.xVon);
    for (let i = 0; i + 1 < reihe.length; i++) {
      const [a, b] = [reihe[i], reihe[i + 1]];
      if (geht(a, 1.5) && geht(b, 1.5)) continue;
      const [g, sch] = gruppen([...a.striche, ...b.striche], a.erwartet + b.erwartet);
      if (g.length !== a.erwartet + b.erwartet || sch < 1.2) continue;
      a.striche = g.slice(0, a.erwartet).flat();
      b.striche = g.slice(a.erwartet).flat();
      n++; i++;
    }
  }
  return n;
}

/* Große Schrift: Striche ohne Zeile (z. B. ein sehr hohes Integralzeichen) gehören zu der Zeile, deren Striche direkt
   darüber oder darunter stehen (waagerecht überlappend, senkrecht höchstens 1 Kästchen Luft). */
function zweiteChance(zeilen, unzugeordnet) {
  const rest = [];
  for (const [seiteNr, s] of unzugeordnet) {
    const [x0, y0, x1, y1] = rahmenS(s), mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    let best = null;
    for (const z of zeilen) {
      if (z.seite !== seiteNr || !(z.xVon <= mx && mx < z.xBis) || Math.abs(my - z.grundlinie) > 3.5 * KARO) continue;
      for (const t of z.striche) {
        const [a0, b0, a1, b1] = rahmenS(t);
        if (a1 < x0 || a0 > x1) continue;
        const luft = Math.max(0, b0 - y1, y0 - b1);
        if (luft < KARO && (!best || luft < best.luft)) best = { z, luft };
      }
    }
    if (best) best.z.striche.push(s); else rest.push([seiteNr, s]);
  }
  for (const z of zeilen) z.striche = nachNr(z.striche);
  return rest;
}

/* Teil C: „Jeden Satz in die zwei Zeilen darunter“ verstehen manche als einen Satz über beide Zeilen (vor allem bei
   großer Schrift). Hat keine der beiden Zeilen genug Wortgruppen, zusammen aber genau so viele wie Wörter, werden die
   Wörter der Reihe nach verteilt. Gibt Map Zeile → {gr, woerter}. */
/* Passen die Gruppen zu den Wörtern? Streuung der Breite je Buchstabe (logarithmisch): richtige Zuordnung etwa 0,2 bis 0,3,
   Wortstücke statt Wörter über 0,6. */
function wortPassung(gr, woerter) {
  if (gr.length !== woerter.length || gr.length < 2) return Infinity;
  return pstdev(gr.map((g, i) => { const r = rahmenL(g); return Math.log((r[2] - r[0] + 0.1 * KARO) / (zeichenVon(woerter[i]).length * KARO)); }));
}
const WORT_PASST = 0.45, WORT_PASST_NICHT = 0.6;
function saetzeUeberZweiZeilen(zeilen) {
  const saetze = new Map(), out = new Map();
  for (const z of zeilen) if (z.teil === "C") { if (!saetze.has(z.schluessel)) saetze.set(z.schluessel, []); saetze.get(z.schluessel).push(z); }
  for (const [satz, [a, b]] of saetze) {
    if (!b || !a.striche.length || !b.striche.length) continue;
    const woerter = satz.split(/\s+/).filter(Boolean), n = woerter.length;
    const allein = z => { const [g, sch] = gruppen(z.striche, n); return g.length === n ? sch : 0; };
    const sa = allein(a), sb = allein(b);
    // Eine Zeile mit lauter einzeln geschriebenen Buchstaben „geht“ manchmal auch allein auf. Darum zählt nur, ob die
    // Aufteilung über beide Zeilen deutlich klarer ist (doppelte Trennschärfe). Zwei ganze Abschriften schaffen das nie.
    // Zweiter Weg: Stehen die Buchstaben einzeln, sind die Lücken kein klares Zeichen. Dann entscheiden die Wortbreiten.
    const ganz = Math.min(...[a, b].map(z => wortPassung(gruppen(z.striche, n)[0], woerter)));
    let best = null, breite = null;
    for (let n1 = 1; n1 < n; n1++) {
      const [g1, s1] = gruppen(a.striche, n1), [g2, s2] = gruppen(b.striche, n - n1);
      if (g1.length !== n1 || g2.length !== n - n1) continue;
      const sch = Math.min(s1, s2), passt = wortPassung([...g1, ...g2], woerter);
      if (sch > 1 && passt < WORT_PASST && passt < 0.6 * ganz && (!breite || passt < breite.passt)) breite = { passt, g1, g2, n1 };
      if (sch >= 1.5 && sch >= 2 * Math.max(sa, sb) && (!best || sch > best.sch)) best = { sch, g1, g2, n1 };
    }
    best ??= breite;
    if (!best) continue;
    out.set(a, { gr: best.g1, woerter: woerter.slice(0, best.n1) });
    out.set(b, { gr: best.g2, woerter: woerter.slice(best.n1) });
  }
  return out;
}

/* Manche schreiben jedes Zeichen nur 1- oder 2-mal statt 5- bzw. 3-mal. Dann darf die Zeile nicht in die erwartete Zahl
   von Stücken zerlegt werden (aus „be“ würden sonst „b“ und „e“). Woran man es merkt: In den meisten Zeilen eines Teils
   gibt es weniger Stücke mit echtem Abstand (ab 0,5 Kästchen) als erwartet, und die normale Teilung ergibt
   ungleiche Stücke. Setzt dann z.erwartet und gibt [{teil, statt, meist}] zurück. */
const PROBEN_ABSTAND = 0.5;
function wenigeProben(zeilen) {
  const out = [];
  const stuecke = z => {
    const r = z.striche.map(rahmenS).sort((a, b) => a[0] - b[0]); let n = 1, rechts = r[0][2];
    for (const q of r.slice(1)) { if (q[0] - rechts >= PROBEN_ABSTAND * KARO) n++; rechts = Math.max(rechts, q[2]); }
    return n;
  };
  const gleichmaessig = z => {
    const [g] = gruppen(z.striche, z.erwartet);
    if (g.length !== z.erwartet) return false;
    const b = g.map(q => { const r = rahmenL(q); return r[2] - r[0] + 0.1 * KARO; });
    return pstdev(b) / mittel(b) < 0.35;
  };
  for (const teil of ["A", "B"]) {
    const eigene = zeilen.filter(z => z.teil === teil && z.striche.length && z.erwartet > 1);
    if (eigene.length < 5) continue;
    const zahl = new Map(eigene.map(z => [z, stuecke(z)])), statt = eigene[0].erwartet;
    if (eigene.filter(z => zahl.get(z) < statt).length <= eigene.length / 2 || eigene.filter(gleichmaessig).length >= eigene.length / 2) continue;
    for (const z of eigene) z.erwartet = Math.min(statt, zahl.get(z));
    out.push({ teil, statt, meist: median([...zahl.values()]) });
  }
  return out;
}
/* Teil C: erwartet sind die Sätze 1 und 3 Kästchen unter der Beschriftung. Wer eine Zeile Luft lässt, schreibt auf 2 und 4.
   Verschiebt die beiden Zeilen eines Satzes, wenn die Striche dort deutlich besser aufsitzen. */
function saetzeTiefer(zeilen, seiten) {
  const saetze = new Map();
  for (const z of zeilen) if (z.teil === "C") { if (!saetze.has(z.schluessel)) saetze.set(z.schluessel, []); saetze.get(z.schluessel).push(z); }
  for (const paar of saetze.values()) {
    if (paar.length !== 2) continue;
    const oben = paar[0].grundlinie - KARO, r = seiten.filter(s => s.pdfSeite === paar[0].seite).flatMap(s => s.striche.map(rahmenS))
      .filter(q => { const m = (q[1] + q[3]) / 2; return m > oben && m < oben + 4.5 * KARO; });
    if (r.length < 5) continue;
    const daneben = d => summe(r.map(q => Math.min(...paar.map(z => Math.abs(q[3] - z.grundlinie - d))) * (q[3] - q[1] + 0.1)));
    if (daneben(KARO) < 0.6 * daneben(0)) for (const z of paar) z.grundlinie += KARO;
  }
}

/** Proben eines Bogens. ausschluss: Set mit „Schlüssel Nummer“ (wie ausschluss.txt). Warnungen: {text, schluessel}. */
export function probenLesen(bogen, grund, ausschluss = new Set(), { ausgleich = true } = {}) {
  KARO_VERSATZ = grund.karo_versatz ?? KARO_VERSATZ_STANDARD;
  const mathe = bogen.art === "mathe";
  const zeilen = mathe ? zeilenMathe(bogen.seiten, grund) : zeilenBuchstaben(bogen.seiten, grund, bogen.art === "paare");
  const band = z => mathe ? MATHE_BAND[z.teil] : [1.5, 0.5];
  if (ausgleich && !mathe) saetzeTiefer(zeilen, bogen.doc.seiten);
  let unzugeordnet = [];
  for (const seite of bogen.doc.seiten) {
    const eigene = zeilen.filter(z => z.seite === seite.pdfSeite);
    for (const s of seite.striche) {
      const [x0, y0, x1, y1] = rahmenS(s), mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
      const z = eigene.find(z => z.grundlinie - band(z)[0] * KARO <= my && my < z.grundlinie + band(z)[1] * KARO && z.xVon <= mx && mx < z.xBis);
      if (z) z.striche.push(s); else unzugeordnet.push([seite.pdfSeite, s]);
    }
  }
  const gross = ausgleich && schrifthoehe(zeilen) >= GROSSE_SCHRIFT;
  if (gross && unzugeordnet.length) unzugeordnet = zweiteChance(zeilen, unzugeordnet);
  const wenig = ausgleich ? wenigeProben(zeilen) : [];
  const angepasst = ausgleich ? groesseAusgleichen(zeilen) : 0;
  const kombi = ausgleich && !mathe ? saetzeUeberZweiZeilen(zeilen) : new Map();
  // Große Schrift: Unterlängen und Striche in halber Höhe (–, ·) ziehen die gemessene Linie weiter weg. Hinweis erst,
  // wenn die Probe mehr als 0,5 Kästchen plus die Hälfte des Überstands über GROSSE_SCHRIFT daneben steht.
  const toleranz = 0.5 * KARO + (ausgleich ? 0.5 * Math.max(0, schrifthoehe(zeilen) - GROSSE_SCHRIFT) * KARO : 0);
  const hoch = new Set(grund.boegen.hoch), proben = [], warnungen = [], abschrift = new Map();
  const warn = (schluessel, text) => warnungen.push({ schluessel, text });
  for (const w of wenig) warn(null, `Teil ${w.teil}: meistens nur ${w.meist}-mal statt ${w.statt}-mal geschrieben. Das geht, aber gleiche Buchstaben sehen sich dann im Text sehr ähnlich.`);
  const aus = (k, nr) => ausschluss.has(`${k} ${nr}`);
  for (const z of zeilen) {
    if (z.teil === "C" && mathe) {
      const nr = (abschrift.get(z.schluessel) ?? 0) + 1; abschrift.set(z.schluessel, nr);
      if (!z.striche.length) warn(z.schluessel, `Formel „${z.schluessel}“, Abschrift ${nr}: keine Striche`);
      else if (!aus(z.schluessel, nr)) proben.push({ schluessel: z.schluessel, teil: "C", nr, seite: z.seite, grundlinie: z.grundlinie, striche: nachNr(z.striche), zeileNr: nr });
      continue;
    }
    if (!mathe || z.teil === "A") {
      const gem = gemesseneGrundlinie(z.striche);
      const ausnahme = (mathe ? z.schluessel === "grad" : hoch.has(z.schluessel))
        || (toleranz > 0.5 * KARO && STRICHE_WIE_MINUS.includes(z.schluessel));   // Minus & Co. stehen in halber Höhe
      if (gem !== null && Math.abs(gem - z.grundlinie) > 0.5 * KARO && !ausnahme
          && (toleranz <= 0.5 * KARO || Math.abs(gewichteteUnterkante(z.striche) - z.grundlinie) > toleranz))
        warn(z.schluessel, `„${z.schluessel.slice(0, 20)}“ (Seite ${z.seite}): steht nicht auf der Karolinie unter der Beschriftung (${((gem - z.grundlinie) / KARO).toFixed(1)} Kästchen daneben)`);
    }
    let [gr, schaerfe] = gruppen(z.striche, z.erwartet);
    if (z.teil === "C") {
      const nrZ = (abschrift.get(z.schluessel) ?? 0) + 1; abschrift.set(z.schluessel, nrZ);
      let woerter = z.schluessel.split(/\s+/).filter(Boolean);
      if (kombi.has(z)) ({ gr, woerter } = kombi.get(z));
      else if (gr.length !== woerter.length || schaerfe < 1.2 || (ausgleich && wortPassung(gr, woerter) > WORT_PASST_NICHT)) {
        warn(z.schluessel, `Satz „${z.schluessel.slice(0, 20)}…“, Zeile ${nrZ}: ${gr.length} Wortgruppen für ${woerter.length} Wörter – die Wortabstände sind nicht eindeutig`);
        woerter = gr.map(() => "?");
      }
      gr.forEach((g, i) => proben.push({ schluessel: woerter[i], teil: "C", nr: i + 1, seite: z.seite, grundlinie: z.grundlinie, striche: nachNr(g), zeileNr: nrZ }));
      continue;
    }
    if (gr.length !== z.erwartet) warn(z.schluessel, `„${z.schluessel}“: ${gr.length} statt ${z.erwartet} Proben erkannt`);
    else if (schaerfe < 1.5) warn(z.schluessel, `„${z.schluessel}“: Proben stehen zu dicht, die Trennung ist unsicher`);
    gr.forEach((g, i) => { if (!aus(z.schluessel, i + 1)) proben.push({ schluessel: z.schluessel, teil: z.teil, nr: i + 1, seite: z.seite, grundlinie: z.grundlinie, striche: nachNr(g) }); });
  }
  for (const [seiteNr, s] of unzugeordnet) { const [x0, y0] = rahmenS(s); warn(null, `Strich ohne Zeile auf Seite ${seiteNr} bei x=${Math.round(x0)}, y=${Math.round(y0)}`); }
  return { art: bogen.art, proben, zeilen, warnungen, unzugeordnet: unzugeordnet.length, angepasst, grosseSchrift: gross, wenig };
}

// ------------------------------------------------------------------ Schrift bauen (wie schrift.py)
const KURZ = "acemnorsuvwxz", OBER = "bdhkl", UNTER = "gpqy", OHNE_GRUNDLINIE = "gjpqyfßJQ";
const GRUPPEN = [KURZ, OBER, UNTER, "ABCDEFGHIKLMNOPRSTUVWXYZ", "0123456789"];
const UMLAUTE = { "ä": "a", "ö": "o", "ü": "u", "Ä": "A", "Ö": "O", "Ü": "U" };
const VARIANTE_SPIELRAUM = 0.07, GRUPPE_ZUG = 0.5;
const STRICHE_WIE_MINUS = ["-", "–", "·"], KLEINER_AUF_GROSS = ["?"], TIEFER_AUF_GROSS = ["“", "'"];
/* Standardwerte, falls bei einer fremden Schrift etwas nicht messbar ist (gerundete Durchschnittswerte, in
   Kästchen bzw. Grad). Sie stammen aus keiner Probe, nur Zahlen. */
export const STANDARDWERTE = { x_hoehe: 0.23, oberlaenge: 0.38, unterlaenge: 0.14, grossbuchstabe: 0.39, ziffer: 0.36,
  streuung_breite: 0.12, streuung_hoehe: 0.08, massstab: 0.75, massstab_streuung: 0.1, massstab_unterlaenge: 0.8,
  buchstabenabstand: 0.05, abstand_vor_satzzeichen: 0.13, buchstabenabstand_streuung: 0.035, wortbreite_fehler: 0.14,
  woerter_gemessen: 0, formelabstand: 0.24, formelabstand_streuung: 0.05, wortabstand: 0.6, wortabstand_min: 0.4,
  wortabstand_max: 1.0, wortabstand_streuung: 0.15, grundlinie_mittel: 0, grundlinie_streuung: 0.02, zeilensteigung: 0,
  neigung_einzeln: 0, neigung_fliesstext: 0, massstab_teil_b: 0.95, neigung_teil_b: 0, striche_je_buchstabe_verhaeltnis: 0.8 };

function glypheAusProbe(p) {
  const [x0, y0, x1, y1] = probeRahmen(p);
  const striche = p.striche.map(s => verschiebe(s, -x0, -p.grundlinie));
  const letzter = striche.at(-1);
  return { schluessel: p.schluessel, teil: p.teil, nr: p.nr, striche, breite: x1 - x0, oben: p.grundlinie - y0, unten: y1 - p.grundlinie,
    ein: striche[0].start, aus: letzter.stuecke.length ? letzter.stuecke.at(-1).slice(2) : letzter.start };
}
function neigung(striche) {
  let s = 0, w = 0;
  for (const st of striche) {
    const p = punkte(st, 4);
    for (let i = 0; i + 1 < p.length; i++) {
      let dx = p[i + 1][0] - p[i][0], dy = p[i + 1][1] - p[i][1];
      const l = Math.hypot(dx, dy);
      if (l < 0.3 || Math.abs(dx) > 0.7 * Math.abs(dy)) continue;
      if (dy > 0) { dx = -dx; dy = -dy; }
      s += Math.atan2(dx, -dy) * (180 / Math.PI) * l; w += l;
    }
  }
  return w ? s / w : null;
}
const skaliereG = (g, f) => ({ ...g, striche: g.striche.map(s => strecke(s, f)), breite: g.breite * f, oben: g.oben * f, unten: g.unten * f,
  ein: [g.ein[0] * f, g.ein[1] * f], aus: [g.aus[0] * f, g.aus[1] * f] });
const groesseG = g => g.oben + g.unten;

class Schrift {
  constructor(glyphen) { this.glyphen = glyphen; this.werte = {}; this.hoehe = {}; this.groesse = {}; }
  hat(z) { return this.glyphen.has(z); }
  mittel(z, wert) { return mittel(this.glyphen.get(z).map(g => g[wert])); }
}

function grundlinieAngleichen(glyphen) {
  const passend = [...glyphen.keys()].filter(z => glyphen.get(z)[0].teil === "A" && zeichenVon(z).length === 1 && istAlnum(z) && !OHNE_GRUNDLINIE.includes(z));
  if (!passend.length) return;
  const ziel = median(passend.flatMap(z => glyphen.get(z).map(g => g.unten)));
  for (const z of passend) glyphen.set(z, glyphen.get(z).map(g => {
    const dy = ziel - g.unten;
    return { ...g, striche: g.striche.map(s => verschiebe(s, 0, dy)), oben: g.oben - dy, unten: ziel, ein: [g.ein[0], g.ein[1] + dy], aus: [g.aus[0], g.aus[1] + dy] };
  }));
}
const woerterC = e => e.proben.filter(p => p.teil === "C" && p.schluessel !== "?");
function bVerhaeltnis(glyphen, sch) {
  const w = [];
  for (const [z, gs] of glyphen) if (zeichenVon(z).every(c => sch.hat(c))) for (const g of gs) w.push(g.oben / Math.max(...zeichenVon(z).map(c => sch.mittel(c, "oben"))));
  return median(w);
}

function vermessen(sch, e, melde) {
  const K = KARO, w = {};
  const mess = (name, fn) => { try { const v = fn(); if (!Number.isFinite(v)) throw 0; w[name] = v; } catch { w[name] = STANDARDWERTE[name]; melde(name); } };
  const medianVon = (zeichen, attr) => median(zeichenVon(zeichen).filter(z => sch.hat(z)).flatMap(z => sch.glyphen.get(z).map(g => g[attr])));
  mess("x_hoehe", () => medianVon(KURZ, "oben") / K);
  mess("oberlaenge", () => medianVon(OBER, "oben") / K);
  mess("unterlaenge", () => medianVon(UNTER, "unten") / K);
  mess("grossbuchstabe", () => medianVon("ABCDEFGHIJKLMNOPQRSTUVWXYZ", "oben") / K);
  mess("ziffer", () => medianVon("0123456789", "oben") / K);
  const cvB = [], cvH = [];
  for (const [z, gs] of sch.glyphen) if (gs.length >= 4 && zeichenVon(z).length === 1 && istAlnum(z)) {
    const b = gs.map(g => g.breite), h = gs.map(groesseG);
    cvB.push(pstdev(b) / mittel(b)); cvH.push(pstdev(h) / mittel(h));
  }
  mess("streuung_breite", () => median(cvB));
  mess("streuung_hoehe", () => median(cvH));

  const woerter = woerterC(e).filter(p => zeichenVon(p.schluessel).every(c => sch.hat(c)));
  const obenV = [], untenV = [];
  for (const p of woerter) {
    const [, y0, , y1] = probeRahmen(p), cs = zeichenVon(p.schluessel);
    obenV.push((p.grundlinie - y0) / Math.max(...cs.map(c => sch.mittel(c, "oben"))));
    if (cs.some(c => "gjpqyf".includes(c))) untenV.push((y1 - p.grundlinie) / Math.max(...cs.map(c => sch.mittel(c, "unten"))));
  }
  mess("massstab", () => median(obenV));
  const s = w.massstab;
  mess("massstab_streuung", () => pstdev(obenV));
  mess("massstab_unterlaenge", () => median(untenV));

  const abstaende = [], breiten = [], summen = [], lueckenN = [];
  for (const p of woerter) {
    const [x0, , x1] = probeRahmen(p), cs = zeichenVon(p.schluessel);
    const su = summe(cs.map(c => sch.mittel(c, "breite"))), n = cs.length - 1;
    breiten.push(x1 - x0); summen.push(su); lueckenN.push(n);
    if (n) abstaende.push(((x1 - x0) - s * su) / n);
  }
  let g = STANDARDWERTE.buchstabenabstand * K;
  mess("buchstabenabstand", () => { g = median(abstaende); return g / K; });
  const vorPunkt = [];
  for (const p of woerter) {
    if (!p.schluessel.endsWith(".") || p.striche.length < 2) continue;
    const punkt = maxNach(p.striche, q => rahmenS(q)[0]);
    const davor = Math.max(...p.striche.filter(q => q !== punkt).map(q => rahmenS(q)[2]));
    vorPunkt.push((rahmenS(punkt)[0] - davor) / K);
  }
  mess("abstand_vor_satzzeichen", () => median(vorPunkt));
  mess("buchstabenabstand_streuung", () => pstdev(abstaende) / K);
  mess("wortbreite_fehler", () => Math.sqrt(mittel(breiten.map((b, i) => { const r = (b - (s * summen[i] + g * lueckenN[i])) / b; return r * r; }))));
  w.woerter_gemessen = woerter.length;

  const luecken = [], lagen = [], steigungen = [], zeilen = new Map();
  for (const p of woerter) { const k = p.seite + "|" + p.grundlinie; if (!zeilen.has(k)) zeilen.set(k, []); zeilen.get(k).push(p); }
  for (const ps of zeilen.values()) {
    ps.sort((a, b) => probeRahmen(a)[0] - probeRahmen(b)[0]);
    for (let i = 0; i + 1 < ps.length; i++) luecken.push((probeRahmen(ps[i + 1])[0] - probeRahmen(ps[i])[2]) / K);
    const xs = [], ys = [];
    for (const p of ps) { ys.push((gewichteteUnterkante(p.striche) - p.grundlinie) / K); const r = probeRahmen(p); xs.push((r[0] + r[2]) / 2 / K); }
    ps.forEach((p, i) => { if (!zeichenVon(p.schluessel).some(c => OHNE_GRUNDLINIE.includes(c))) lagen.push(ys[i]); });
    if (ps.length >= 2) steigungen.push(steigung(xs, ys));
  }
  let formel = [];
  for (const zeile of [1, 2]) {
    const ps = e.proben.filter(p => p.teil === "C" && p.schluessel === "?" && p.zeileNr === zeile).sort((a, b) => probeRahmen(a)[0] - probeRahmen(b)[0]);
    for (let i = 0; i + 1 < ps.length; i++) formel.push((probeRahmen(ps[i + 1])[0] - probeRahmen(ps[i])[2]) / K);
  }
  if (luecken.length) formel = formel.filter(x => x < Math.min(...luecken));
  mess("formelabstand", () => formel.length ? median(formel) : median(luecken));
  mess("formelabstand_streuung", () => formel.length > 1 ? pstdev(formel) : 0);
  mess("wortabstand", () => median(luecken));
  mess("wortabstand_min", () => Math.min(...luecken));
  mess("wortabstand_max", () => Math.max(...luecken));
  mess("wortabstand_streuung", () => pstdev(luecken));
  mess("grundlinie_mittel", () => mittel(lagen));
  mess("grundlinie_streuung", () => pstdev(lagen));
  mess("zeilensteigung", () => mittel(steigungen));

  const nA = []; for (const gs of sch.glyphen.values()) for (const g of gs) if (g.teil === "A") { const n = neigung(g.striche); if (n !== null) nA.push(n); }
  mess("neigung_einzeln", () => median(nA));
  mess("neigung_fliesstext", () => median(woerter.map(p => neigung(p.striche)).filter(n => n !== null)));
  const bGlyphen = new Map([...sch.glyphen].filter(([, gs]) => gs[0].teil === "B"));
  const bNeig = [];
  for (const [z, gs] of bGlyphen) if (zeichenVon(z).every(c => sch.hat(c))) for (const g of gs) { const n = neigung(g.striche); if (n !== null) bNeig.push(n); }
  mess("massstab_teil_b", () => bVerhaeltnis(bGlyphen, sch));
  mess("neigung_teil_b", () => median(bNeig));
  mess("striche_je_buchstabe_verhaeltnis", () => {
    let ist = 0, soll = 0;
    for (const p of woerter) { ist += p.striche.length; soll += summe(zeichenVon(p.schluessel).map(c => median(sch.glyphen.get(c).map(g => g.striche.length)))); }
    return ist / soll;
  });
  return w;
}

function paareEinbauen(sch, e) {
  const neu = new Map();
  for (const p of e.proben) if (p.teil === "B" && !sch.hat(p.schluessel)) { if (!neu.has(p.schluessel)) neu.set(p.schluessel, []); neu.get(p.schluessel).push(glypheAusProbe(p)); }
  if (!neu.size) return;
  const f = sch.werte.massstab_teil_b / bVerhaeltnis(neu, sch);
  sch.werte.paare_faktor = f;
  for (const [z, gs] of neu) sch.glyphen.set(z, gs.map(g => skaliereG(g, f)));
}
function hoehenKorrektur(sch, e) {
  const s = sch.werte.massstab, out = {};
  const punkteH = [];
  for (const p of woerterC(e)) if (p.schluessel.endsWith(".")) { const l = maxNach(p.striche, q => rahmenS(q)[0]); punkteH.push(p.grundlinie - rahmenS(l)[3]); }
  if (punkteH.length && sch.hat(".")) out["."] = s * median(sch.glyphen.get(".").map(g => -g.unten)) - median(punkteH);
  const striche = [];
  for (const p of e.proben) if (p.teil === "C" && p.schluessel === "?" && p.striche.length === 1) {
    const [x0, y0, x1, y1] = probeRahmen(p);
    if (y1 - y0 < 0.35 * (x1 - x0)) striche.push(p.grundlinie - (y0 + y1) / 2);
  }
  if (striche.length) {
    const ziel = median(striche);
    for (const z of STRICHE_WIE_MINUS) if (sch.hat(z)) out[z] = s * median(sch.glyphen.get(z).map(g => (g.oben - g.unten) / 2)) - ziel;
  }
  return out;
}
function grossWunsch(sch) {
  const s = sch.werte.massstab, gross = sch.werte.grossbuchstabe * KARO;
  for (const z of KLEINER_AUF_GROSS) if (sch.hat(z)) { const o = median(sch.glyphen.get(z).map(g => g.oben)); if (o > gross) sch.groesse[z] = gross / o; }
  for (const z of TIEFER_AUF_GROSS) if (sch.hat(z)) { const o = median(sch.glyphen.get(z).map(g => g.oben)); if (o > gross) sch.hoehe[z] = (sch.hoehe[z] ?? 0) + s * (o - gross); }
}
function groessenAngleichen(sch) {
  const gl = sch.glyphen;
  const passend = [...gl.keys()].filter(z => gl.get(z)[0].teil === "B" || (zeichenVon(z).length === 1 && istAlnum(z)));
  const med = new Map(passend.map(z => [z, median(gl.get(z).map(groesseG))])), ziel = new Map(med);
  for (const gruppe of GRUPPEN) {
    const drin = zeichenVon(gruppe).filter(z => med.has(z));
    if (drin.length < 3) continue;
    const mitte = median(drin.map(z => med.get(z)));
    for (const z of drin) ziel.set(z, med.get(z) * (mitte / med.get(z)) ** GRUPPE_ZUG);
  }
  for (const [u, b] of Object.entries(UMLAUTE)) if (ziel.has(u) && med.has(b)) ziel.set(u, med.get(u) * ziel.get(b) / med.get(b));
  for (const z of passend) {
    const lo = ziel.get(z) * (1 - VARIANTE_SPIELRAUM), hi = ziel.get(z) * (1 + VARIANTE_SPIELRAUM), fZ = ziel.get(z) / med.get(z);
    gl.set(z, gl.get(z).map(g => { const h = groesseG(g) * fZ, f = fZ * (h > 0 ? Math.min(hi, Math.max(lo, h)) / h : 1); return Math.abs(f - 1) < 1e-9 ? g : skaliereG(g, f); }));
  }
}

// ------------------------------------------------------------------ Mathe (wie formelsatz.mathe_bauen)
const abNull = st => { const x0 = rahmenL(st)[0]; return st.map(s => verschiebe(s, -x0, 0)); };
const hoeheS = s => { const r = rahmenS(s); return r[3] - r[1]; }, breiteS = s => { const r = rahmenS(s); return r[2] - r[0]; };
function pfeilStriche(st) {
  const flach = st.filter(s => hoeheS(s) < 0.12 * KARO), rest = st.filter(s => !flach.includes(s));
  if (!rest.length) return flach;
  const obenRest = Math.min(...rest.map(q => rahmenS(q)[1]));
  return flach.filter(s => rahmenS(s)[3] < obenRest);
}
function matheBauen(e, grund) {
  const ausKuerzel = Object.fromEntries(Object.entries(grund.kuerzel.mathe_schluessel).map(([z, k]) => [k, z]));
  const m = { zeichen: new Map(), bruchstriche: [], wurzeln: [], pfeile: [], integrale: [], summen: [] };
  for (const p of e.proben) {
    const g = glypheAusProbe(p);
    if (p.teil === "A") {
      const z = ausKuerzel[p.schluessel]; if (!z) continue;
      g.schluessel = z; if (!m.zeichen.has(z)) m.zeichen.set(z, []); m.zeichen.get(z).push(g);
    } else if (p.teil === "B") {
      const k = p.schluessel, st = g.striche;
      if (k.startsWith("bruch")) m.bruchstriche.push(abNull([maxNach(st, s => breiteS(s) / (hoeheS(s) + 1))]));
      else if (k.startsWith("wurzel")) m.wurzeln.push(abNull([maxNach(st, breiteS)]));
      else if (k.startsWith("vec")) { const pf = pfeilStriche(st); if (pf.length) m.pfeile.push(abNull(pf)); }
      else if (k.startsWith("int")) m.integrale.push(abNull([maxNach(st, hoeheS)]));
      else if (k.startsWith("summe")) m.summen.push(abNull([maxNach(st, s => hoeheS(s) * breiteS(s))]));
    }
  }
  return m;
}

// ------------------------------------------------------------------ Mathe ohne Mathebogen: Ersatz-Formen
/* Wer den Mathebogen nicht ausfüllt, bekommt einfache Formen: jede Form ist eine Liste von Strichen, jeder Strich
   eine Punktfolge (u nach rechts, v nach oben, Einheit = eigene x-Höhe, v = 0 ist die eigene Grundlinie).
   Ein dritter Eintrag 1 macht den Punkt zur Ecke, sonst läuft die Linie rund hindurch. Jede Variante wird
   leicht verwackelt, damit sich gleiche Zeichen nicht gleichen. */
function oval(cx, cy, rx, ry, start = Math.PI / 2, n = 14) {
  const p = [];
  for (let i = 0; i <= n; i++) { const a = start + 2 * Math.PI * i / n; p.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]); }
  return p;
}
function welle(u0, u1, v, hub, n = 8) {
  const p = [];
  for (let i = 0; i <= n; i++) { const t = i / n; p.push([u0 + (u1 - u0) * t, v + hub * Math.sin(2 * Math.PI * t)]); }
  return p;
}
const spiegeln = (form, b) => form.map(st => st.map(([u, v, e]) => [b - u, v, e]));
function ersatzFormen(C, O, U) {   // C, O, U: Großbuchstaben-, Oberlängen-, Unterlängenhöhe in x-Höhen
  const kleinerGleich = [[[1.1, 1.55], [0.1, 1.0, 1], [1.1, 0.45]], [[0.1, 0.05], [1.15, 0.1]]];
  const r = 0.75 * C;   // Höhe der Pfeile und Gleichheitszeichen (etwa Mitte der Großbuchstaben)
  return {
    "π": [[[0, 0.92], [0.8, 1.0], [1.8, 1.02]], [[0.5, 1.0], [0.47, 0.5], [0.3, 0.05]], [[1.25, 1.0], [1.22, 0.4], [1.3, 0.05], [1.55, 0.15]]],
    "α": [[[1.05, 1.25], [0.85, 0.6], [0.6, 0.2], [0.3, 0.05], [0.05, 0.35], [0.15, 0.9], [0.45, 1.15], [0.7, 0.95], [0.95, 0.35], [1.2, 0.05]]],
    "β": [[[0.1, -U], [0.1, 0.8], [0.2, O * 0.85], [0.45, O], [0.75, O * 0.85], [0.7, O * 0.62], [0.35, O * 0.55, 1], [0.85, 0.85], [0.95, 0.35], [0.65, 0.0], [0.3, 0.0], [0.1, 0.2]]],
    "γ": [[[0, 1.0], [0.25, 0.95], [0.5, 0.35], [0.55, -0.2], [0.45, -U * 0.9], [0.35, -0.4], [0.5, 0.1], [0.8, 0.65], [1.05, 1.05]]],
    "δ": [[[0.85, O * 0.92], [0.5, O], [0.25, O * 0.85], [0.4, 1.15], [0.8, 0.85], [0.95, 0.45], [0.75, 0.05], [0.4, 0.0], [0.1, 0.3], [0.2, 0.75], [0.6, 1.0]]],
    "Δ": [[[0.6, C], [0, 0, 1], [1.25, 0, 1], [0.6, C, 1]]],
    "ε": [[[0.8, 0.95], [0.45, 1.05], [0.15, 0.85], [0.25, 0.58], [0.5, 0.52, 1], [0.2, 0.45], [0.05, 0.2], [0.35, 0.0], [0.7, 0.05], [0.85, 0.2]]],
    "θ": [oval(0.45, C / 2, 0.45, C / 2), [[0.05, C / 2], [0.85, C / 2]]],
    "λ": [[[0.05, O], [0.3, O * 0.95], [0.6, 0.8], [0.9, 0.1], [1.05, 0.0]], [[0.52, 1.0], [0.0, 0.0]]],
    "μ": [[[0.1, 1.0], [0.1, -U]], [[0.1, 0.45], [0.3, 0.05], [0.6, 0.0], [0.85, 0.3], [0.9, 1.0, 1], [0.9, 0.2], [1.0, 0.0], [1.15, 0.1]]],
    "ρ": [[[0.15, -U], [0.15, 0.5], [0.3, 0.9], [0.6, 1.0], [0.9, 0.75], [0.9, 0.3], [0.6, 0.0], [0.3, 0.05], [0.15, 0.3]]],
    "σ": [[[1.2, 1.0], [0.55, 1.0], [0.2, 0.8], [0.05, 0.4], [0.35, 0.0], [0.7, 0.05], [0.9, 0.45], [0.8, 0.85], [0.55, 1.0]]],
    "φ": [[[0.6, O * 0.95], [0.58, -U]], oval(0.6, 0.5, 0.55, 0.5)],
    "ω": [[[0.2, 1.0], [0.0, 0.45], [0.25, 0.0], [0.5, 0.1], [0.62, 0.6, 1], [0.75, 0.1], [1.0, 0.0], [1.25, 0.45], [1.05, 1.0]]],
    "Ω": [[[0.05, 0], [0.45, 0, 1], [0.45, 0.15], [0.12, 0.5 * C], [0.2, 0.85 * C], [0.65, C], [1.1, 0.85 * C], [1.18, 0.5 * C], [0.85, 0.15], [0.85, 0, 1], [1.25, 0]]],
    "∞": [[[1.15, 0.7], [1.45, 1.05], [1.95, 1.0], [2.15, 0.7], [1.95, 0.4], [1.45, 0.35], [1.15, 0.7], [0.85, 1.05], [0.35, 1.0], [0.15, 0.7], [0.35, 0.4], [0.85, 0.35], [1.15, 0.7]]],
    "°": [oval(0.3, C * 1.15, 0.27, 0.27)],
    "∈": [[[1.0, 1.15], [0.5, 1.15], [0.15, 0.9], [0.05, 0.58], [0.15, 0.25], [0.5, 0.0], [1.0, 0.0]], [[0.08, 0.58], [0.8, 0.58]]],
    "ℝ": [[[0.1, 0], [0.1, C]], [[0.35, 0], [0.35, C, 1], [0.8, C], [1.1, 0.85 * C], [1.1, 0.62 * C], [0.8, 0.5 * C], [0.35, 0.5 * C, 1], [1.15, 0]]],
    "ℕ": [[[0.1, 0], [0.1, C]], [[0.35, 0], [0.35, C, 1], [1.15, 0, 1], [1.15, C]]],
    "∫": [[[0, -U * 0.9], [0.15, -U], [0.35, -U * 0.6], [0.45, 0.6], [0.55, O * 1.5], [0.75, O * 1.75], [0.95, O * 1.6]]],
    "√": [[[0, 0.75], [0.2, 0.85, 1], [0.55, 0.05, 1], [0.95, C * 1.4, 1], [2.0, C * 1.42]]],
    "∑": [[[1.45, C * 1.3], [0.05, C * 1.3, 1], [0.8, C * 0.65, 1], [0.05, 0.0, 1], [1.5, 0.0]]],
    "→": [[[0, r], [1.4, r * 1.02], [2.7, r]], [[2.25, r + 0.4], [2.7, r, 1], [2.25, r - 0.4]]],
    "⇒": [[[0, r + 0.25], [2.4, r + 0.27]], [[0, r - 0.25], [2.4, r - 0.23]], [[2.1, r + 0.65], [2.75, r, 1], [2.1, r - 0.65]]],
    "⇔": [[[0.4, r + 0.25], [2.4, r + 0.27]], [[0.4, r - 0.25], [2.4, r - 0.23]], [[2.1, r + 0.65], [2.75, r, 1], [2.1, r - 0.65]],
      [[0.65, r + 0.65], [0, r, 1], [0.65, r - 0.65]]],
    "≤": kleinerGleich,
    "≥": spiegeln(kleinerGleich, 1.2),
    "≠": [[[0, r + 0.25], [1.2, r + 0.27]], [[0, r - 0.25], [1.2, r - 0.23]], [[0.85, r + 0.75], [0.35, r - 0.75]]],
    "≈": [welle(0, 1.3, r + 0.25, 0.12), welle(0, 1.3, r - 0.25, 0.12)],
    "±": [[[0.6, C * 1.05], [0.6, 0.45]], [[0.05, 0.75 * C], [1.15, 0.75 * C]], [[0.05, 0.05], [1.15, 0.08]]],
    "[": [[[0.55, C * 1.1], [0.1, C * 1.1, 1], [0.08, -U * 0.5, 1], [0.55, -U * 0.5]]],
    "]": spiegeln([[[0.55, C * 1.1], [0.1, C * 1.1, 1], [0.08, -U * 0.5, 1], [0.55, -U * 0.5]]], 0.65),
    "|": [[[0.1, C * 1.15], [0.08, -U * 0.6]]],
  };
}
const ERSATZ_BAUSTEINE = {   // gleiche Einheit; Größe wie Teil B (wird beim Setzen ohnehin gestreckt)
  bruchstriche: [[[0, 2.0], [1.0, 2.05], [2.2, 1.98]]],
  wurzeln: [[[0, 1.0], [0.25, 1.15, 1], [0.6, 0.1, 1], [1.05, 3.1, 1], [2.2, 3.1], [3.4, 3.12]]],
  pfeile: [[[0, 2.2], [0.9, 2.22], [1.9, 2.2]], [[1.55, 2.45], [1.9, 2.2, 1], [1.55, 1.95]]],
  integrale: [[[0, -0.55], [0.25, -0.8], [0.5, -0.35], [0.6, 2.5], [0.75, 5.2], [1.0, 5.6], [1.25, 5.3]]],
  summen: [[[1.75, 4.0], [0.05, 4.0, 1], [0.9, 2.15, 1], [0.05, 0.3, 1], [1.85, 0.3]]],
};
function zufallVon(text) {   // fester Zufall je Zeichen und Variante (mulberry32)
  let a = 2166136261; for (const c of text) a = Math.imul(a ^ c.codePointAt(0), 16777619);
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function catmull(p, n = 5) {   // runde Linie durch alle Punkte
  if (p.length < 3) return p;
  const out = [p[0]];
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)];
    for (let k = 1; k <= n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map(j => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t3)));
    }
  }
  return out;
}
/** Form → Striche im Glyphen-Format (x nach rechts, y nach unten, Grundlinie bei y = basis). */
function formZeichnen(form, h, basis, zufall) {
  const wackel = () => (zufall() + zufall() + zufall() - 1.5) * 0.05;   // ≈ ±0,05 x-Höhen
  const fx = 1 + (zufall() - 0.5) * 0.08, fy = 1 + (zufall() - 0.5) * 0.08, schraeg = (zufall() - 0.5) * 0.08;
  return form.map((st, nr) => {
    const p = st.map(([u, v, e]) => [u + wackel(), v + wackel(), e]);
    let linie = [p[0]], lauf = [p[0]];
    for (let i = 1; i < p.length; i++) {
      lauf.push(p[i]);
      if (p[i][2] || i === p.length - 1) { linie.push(...catmull(lauf).slice(1)); lauf = [p[i]]; }
    }
    linie = linie.map(([u, v]) => [(u * fx + v * schraeg) * h, basis - v * fy * h]);
    const stuecke = linie.slice(1).map(([x, y], i) => [(linie[i][0] + x) / 2, (linie[i][1] + y) / 2, x, y]);
    return { start: linie[0], stuecke, breite: 1, nr };
  });
}
function ersatzMathe(sch) {
  const w = sch.werte, K = KARO;
  const alnumA = [...sch.glyphen.values()].flat().filter(g => g.teil === "A" && zeichenVon(g.schluessel).length === 1 && istAlnum(g.schluessel));
  const basis = alnumA.length ? median(alnumA.map(g => g.unten)) : 0;   // Grundlinie der Buchstaben (y nach unten)
  const h = Math.max(w.x_hoehe * K + basis, 0.08 * K);
  const C = Math.min(Math.max((w.grossbuchstabe * K + basis) / h, 1.3), 2.6);
  const O = Math.min(Math.max((w.oberlaenge * K + basis) / h, 1.3), 2.8);
  const U = Math.min(Math.max((w.unterlaenge * K - basis) / h, 0.4), 1.6);
  const m = { zeichen: new Map(), bruchstriche: [], wurzeln: [], pfeile: [], integrale: [], summen: [] };
  for (const [z, form] of Object.entries(ersatzFormen(C, O, U))) {
    const gs = [];
    for (let nr = 1; nr <= 4; nr++) {
      const st = abNull(formZeichnen(form, h, basis, zufallVon(`${z} ${nr}`))), [, y0, x1, y1] = rahmenL(st), letzter = st.at(-1);
      gs.push({ schluessel: z, teil: "A", nr, striche: st, breite: x1, oben: -y0, unten: y1, ein: st[0].start,
        aus: letzter.stuecke.length ? letzter.stuecke.at(-1).slice(2) : letzter.start });
    }
    m.zeichen.set(z, gs);
  }
  const fB = w.massstab_teil_b;   // Teil-B-Maßstab: Bausteine werden beim Setzen mit massstab / massstab_teil_b vergrößert
  for (const [art, form] of Object.entries(ERSATZ_BAUSTEINE))
    for (let nr = 1; nr <= 4; nr++) m[art].push(abNull(formZeichnen(form, h * fB, basis * fB, zufallVon(`${art} ${nr}`))));
  return m;
}

// ------------------------------------------------------------------ Ausgabe wie web.exportieren
const r2 = x => Math.round(x * 100) / 100 || 0;
const strichAus = s => [r2(s.start[0]), r2(s.start[1]), s.stuecke.flat().map(r2)];

/** Ergebnisse von probenLesen → Schrift im Format von daten.json und Meldungen (fehlende Messwerte, Zeichen).
    ergebnisse: {buchstaben, paare?, mathe?} */
export function schriftBauen(ergebnisse, grund) {
  KARO_VERSATZ = grund.karo_versatz ?? KARO_VERSATZ_STANDARD;
  const e = ergebnisse.buchstaben, meldungen = [];
  if (!e) throw new Error("Der Buchstabenbogen fehlt.");
  const glyphen = new Map();
  for (const p of e.proben) if (p.teil === "A" || p.teil === "B") { if (!glyphen.has(p.schluessel)) glyphen.set(p.schluessel, []); glyphen.get(p.schluessel).push(glypheAusProbe(p)); }
  grundlinieAngleichen(glyphen);
  const sch = new Schrift(glyphen);
  sch.werte = vermessen(sch, e, name => meldungen.push({ art: "standardwert", name }));
  if (ergebnisse.paare) paareEinbauen(sch, ergebnisse.paare);
  sch.hoehe = hoehenKorrektur(sch, e);
  grossWunsch(sch);
  groessenAngleichen(sch);
  const mitMathebogen = !!ergebnisse.mathe;
  const m = mitMathebogen ? matheBauen(ergebnisse.mathe, grund) : ersatzMathe(sch);
  for (const [z, gs] of m.zeichen) if (!sch.hat(z)) sch.glyphen.set(z, gs);
  const glyphenAus = {};
  for (const [z, gs] of sch.glyphen) glyphenAus[z] = gs.map(g => ({ t: g.teil, b: r2(g.breite), s: g.striche.map(strichAus) }));
  const listeAus = l => l.map(st => st.map(strichAus));
  return {
    schrift: { glyphen: glyphenAus, werte: sch.werte, hoehe: sch.hoehe, groesse: sch.groesse,
      mathe: { bruchstriche: listeAus(m.bruchstriche), wurzeln: listeAus(m.wurzeln), pfeile: listeAus(m.pfeile),
        integrale: listeAus(m.integrale), summen: listeAus(m.summen) },
      mitMathebogen, gebaut: new Date().toISOString().slice(0, 10) },
    meldungen,
  };
}

/** Bequemer Gesamtweg: Bytes der Bögen → Schrift. ausschluss: Set „Schlüssel Nummer“ je Bogenart. */
export async function schriftLernen(dateien, grund, ausschluss = {}) {
  const ergebnisse = {}, boegen = {};
  for (const bytes of dateien) {
    for (const b of await boegenErkennen(bytes)) {
      boegen[b.art] = b;
      ergebnisse[b.art] = probenLesen(b, grund, ausschluss[b.art] ?? new Set());
    }
  }
  return { boegen, ergebnisse, ...schriftBauen(ergebnisse, grund) };
}

/** Formel-Zeichen und -Bausteine als Ersatz-Formen, passend zu einer schon fertigen Schrift im Format von daten.json
    (für Schriften, die in der App mit dem Stift geschrieben wurden). → {zeichen: {z: [{t, b, s}]}, mathe} */
export function ersatzMatheAus(glyphen, werte) {
  const karte = new Map(Object.entries(glyphen).map(([z, gs]) => [z, gs.map(g => {
    let unten = -Infinity; for (const [, sy, k] of g.s) { unten = Math.max(unten, sy); for (let i = 3; i < k.length; i += 4) unten = Math.max(unten, k[i]); }
    return { teil: "A", schluessel: z, unten };
  })]));
  const m = ersatzMathe({ glyphen: new Map([...karte].filter(([z]) => /^[a-zA-Z0-9]$/.test(z) && !OHNE_GRUNDLINIE.includes(z))), werte });
  const l = x => x.map(st => st.map(strichAus));
  return { zeichen: Object.fromEntries([...m.zeichen].map(([z, gs]) => [z, gs.map(g => ({ t: "A", b: r2(g.breite), s: g.striche.map(strichAus) }))])),
    mathe: { bruchstriche: l(m.bruchstriche), wurzeln: l(m.wurzeln), pfeile: l(m.pfeile), integrale: l(m.integrale), summen: l(m.summen) } };
}
