/* Zeichen mit dem Apple Pencil schreiben (seit 2026-12-27): Aufgabenlisten, Handballen-Schutz, Schreibfläche, Profil prüfen.
   Rechnendes ist ohne Oberfläche in Node testbar (tests/js/schreiben.mjs). Oberfläche dazu: index.html, „Meine Schrift“.
   Profil siehe ersatz.js; zusätzlich: Variante.aus = nicht benutzen, profil.aus = ["8 2"] = Probe 2 der fertigen Schrift
   nicht benutzen, profil.entwurf = {z, s} = angefangenes Zeichen. Variante.k = 1: auf Karo in Heftgröße geschrieben; ohne k: auf der
   großen Fläche mit vier Hilfslinien (nur 2026-12-27), dort wird jede Schrift runder und breiter als im Heft. */
import { strichAusPunkten, satzTeilen, kurveDurch } from "./ersatz.js";

const reihe = s => [...s];
export const KLEIN = reihe("abcdefghijklmnopqrstuvwxyzäöüß"), GROSS = reihe("ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÜ"), ZIFFERN = reihe("0123456789"),
  SATZZEICHEN = reihe(".,;:!?-–()„“'/+=%&€§"), PAARE = ["ch", "sch", "ck", "en", "er", "ei", "ie", "st", "tt", "ll", "nd", "un", "ge", "be", "te", "de"];
export const GRUPPEN = [["Kleinbuchstaben", KLEIN], ["Großbuchstaben", GROSS], ["Ziffern", ZIFFERN], ["Satzzeichen", SATZZEICHEN], ["Buchstabenpaare", PAARE]];
/* Kurz genug für eine Zeile auf dem iPad hochkant, nur Kleinbuchstaben nach dem ersten, keine Satzzeichen. Liegen in profil.saetze, nicht in profil.zeichen. */
export const SAETZE = ["Sie war nun zu warm", "Du musst es mir sagen", "Da waren alle schon"], istSatz = z => SAETZE.includes(z);
/** Wo im Profil liegen die Proben zu z? */
export const fach = (profil, z) => istSatz(z) ? profil.saetze ??= {} : profil.zeichen;
export const MODI = { saetze: { zeichen: SAETZE, ziel: 1 }, schnell: { zeichen: KLEIN, ziel: 1 }, voll: { zeichen: [...KLEIN, ...GROSS, ...ZIFFERN, ...SATZZEICHEN], ziel: 3 }, paare: { zeichen: PAARE, ziel: 2 } };

export const leeresProfil = () => ({ art: "handschrift-profil", version: 2, zeichen: {}, aus: [] });
const aktive = (profil, z) => ((istSatz(z) ? profil?.saetze : profil?.zeichen)?.[z] || []).filter(v => !v.aus).length;
/** Wie viele brauchbare Proben gibt es? basis = fertige Schrift (daten.json oder aus GoodNotes-Bögen) */
export function anzahl(z, profil, basis) {
  return aktive(profil, z) + (basis?.glyphen?.[z] || []).filter((_, i) => !profil?.aus?.includes(`${z} ${i}`)).length;
}
/** Was fehlt noch? Rundenweise: erst jedes Zeichen einmal, dann jedes ein zweites Mal … → [z, …] */
export function aufgaben(modus, profil, basis) {
  const { zeichen, ziel } = MODI[modus], out = [];
  for (let runde = 1; runde <= ziel; runde++) for (const z of zeichen) if (anzahl(z, profil, basis) < runde) out.push(z);
  return out;
}
export function fortschritt(modus, profil, basis) {
  const { zeichen, ziel } = MODI[modus];
  return { fertig: zeichen.reduce((s, z) => s + Math.min(ziel, anzahl(z, profil, basis)), 0), ganz: zeichen.length * ziel };
}
const NAMEN = { ".": "Punkt", ",": "Komma", ";": "Strichpunkt", ":": "Doppelpunkt", "!": "Ausrufezeichen", "?": "Fragezeichen", "-": "Bindestrich",
  "–": "Gedankenstrich", "(": "Klammer auf", ")": "Klammer zu", "„": "Anführungszeichen unten", "“": "Anführungszeichen oben", "'": "Apostroph",
  "/": "Schrägstrich", "+": "Plus", "=": "Gleichheitszeichen", "%": "Prozent", "&": "Und-Zeichen", "€": "Euro", "§": "Paragraf", "ß": "Eszett" };
export function zeichenName(z) {
  if (istSatz(z)) return "Alles in eine Zeile, im normalen Tempo";
  if ([...z].length > 1) return "zusammen, wie im Wort";
  return NAMEN[z] || (/\p{Lu}/u.test(z) ? "großer Buchstabe" : /\p{L}/u.test(z) ? "kleiner Buchstabe" : /\p{N}/u.test(z) ? "Ziffer" : "Zeichen");
}
/** Pause nach dem letzten Strich, bis automatisch das nächste Zeichen kommt: länger, wo noch Punkte oder Querstriche folgen */
export function pauseFuer(z, striche) {
  const oft = { i: 2, j: 2, t: 2, f: 2, x: 2, ä: 3, ö: 3, ü: 3, Ä: 3, Ö: 3, Ü: 3, A: 2, E: 3, F: 2, H: 3, T: 2, K: 2, "!": 2, "?": 2, ":": 2, ";": 2, "=": 2, "+": 2, "%": 3, "„": 2, "“": 2, "€": 3 };
  const soll = [...z].length > 1 ? 2 + [...z].filter(c => oft[c]).length : oft[z] || 1;
  return striche >= soll ? 900 : 1900;
}

/* ---------- Handballen-Schutz */
/** Entscheidet je Berührung, ob sie schreibt. Sobald einmal ein Stift da war, schreiben Finger und Handballen nie mehr.
    Kommt der Handballen vor dem Stift auf (üblich), wird sein Strich wieder verworfen. */
export class Stiftwache {
  constructor(stiftGesehen = false) { this.stift = stiftGesehen; this.aktiv = null; this.finger = new Set(); this.letzterFinger = -1e9; }
  /** → "schreiben" | "ignorieren" | "verwerfen" (Finger-Strich löschen, dann schreiben) */
  runter({ id, art, breite = 0, zeit = 0 }) {
    if (art === "pen") {
      const verwerfen = !this.stift && (this.aktiv?.art === "touch" || zeit - this.letzterFinger < 1200);
      this.stift = true; this.aktiv = { id, art };
      return verwerfen ? "verwerfen" : "schreiben";
    }
    if (art === "touch") {
      this.finger.add(id);
      if (this.stift || this.aktiv || this.finger.size > 1 || breite > 45) return "ignorieren";
    } else if (this.aktiv) return "ignorieren";
    this.aktiv = { id, art };
    return "schreiben";
  }
  schreibt(id) { return this.aktiv?.id === id; }
  hoch({ id, zeit = 0 }) {   // → true, wenn dieser Zeiger geschrieben hat
    this.finger.delete(id);
    if (this.aktiv?.id !== id) return false;
    if (this.aktiv.art === "touch") this.letzterFinger = zeit;
    this.aktiv = null;
    return true;
  }
}

/* ---------- Striche → Probe und Prüfung */
const r3 = v => Math.round(v * 1000) / 1000;
/** Striche in Bildpunkten → Variante in x-Höhen (Grundlinie 0). mass = {xh, grund} in Bildpunkten */
export function probeAus(striche, mass) {
  const x0 = Math.min(...striche.flat().map(p => p[0])), t0 = striche[0]?.[0]?.[3] ?? 0;
  return { s: striche.map(s => {
    const out = [];
    s.forEach((p, i) => {
      const q = [r3((p[0] - x0) / mass.xh), r3((p[1] - mass.grund) / mass.xh), r3(p[2]), Math.round(p[3] - t0)], v = out.at(-1);
      if (!v || i === s.length - 1 || Math.hypot(q[0] - v[0], q[1] - v[1]) > 0.012) out.push(q);
    });
    return out;
  }).filter(s => s.length) };
}
/** Offensichtlich verunglückt? → Hinweis oder null */
export function pruefeProbe(z, probe) {
  const p = probe.s.flat();
  if (!p.length) return "Hier steht noch nichts.";
  if (istSatz(z)) return satzTeilen(z, probe.s.map(strichAusPunkten).filter(Boolean)) ? null : "Die Wörter ließen sich nicht trennen. Schreib den ganzen Satz in eine Zeile, mit klaren Lücken zwischen den Wörtern.";
  const b = Math.max(...p.map(q => q[0])) - Math.min(...p.map(q => q[0])), h = Math.max(...p.map(q => q[1])) - Math.min(...p.map(q => q[1]));
  if (/[\p{L}\p{N}]/u.test(z) && Math.max(b, h) < 0.3) return "Das war nur ein Punkt. Schreib das Zeichen etwas größer.";
  return null;
}
/** Gespeichertes oder geladenes Profil prüfen; Unlesbares fällt einzeln weg, der Rest bleibt. → Profil oder null */
export function profilPruefen(roh) {
  if (!roh || typeof roh !== "object" || !roh.zeichen || typeof roh.zeichen !== "object" || Array.isArray(roh.zeichen)) return null;
  const punkt = q => Array.isArray(q) && q.length >= 2 && q.slice(0, 4).every(v => typeof v === "number" && Number.isFinite(v)) && Math.abs(q[0]) < 50 && Math.abs(q[1]) < 50;
  const variante = v => v && Array.isArray(v.s) && v.s.length && v.s.length < 80 && v.s.every(s => Array.isArray(s) && s.length && s.every(punkt));
  const p = leeresProfil();
  for (const [z, vs] of Object.entries(roh.zeichen)) {
    if (!z || [...z].length > 12 || !Array.isArray(vs)) continue;
    const gut = vs.filter(variante).map(v => ({ s: v.s, ...(v.k ? { k: 1 } : {}), ...(v.aus ? { aus: true } : {}) }));
    if (gut.length) p.zeichen[z] = gut;
  }
  for (const z of SAETZE) { const v = Array.isArray(roh.saetze?.[z]) && roh.saetze[z].filter(variante).at(-1); if (v) (p.saetze ??= {})[z] = [{ s: v.s, k: 1 }]; }
  if (Array.isArray(roh.aus)) p.aus = roh.aus.filter(a => typeof a === "string").slice(0, 2000);
  if (roh.entwurf && typeof roh.entwurf.z === "string" && variante(roh.entwurf)) p.entwurf = { z: roh.entwurf.z, s: roh.entwurf.s };
  return p;
}
/** Sicherungsdatei lesen: neue Form (Schrift und Profil) und alte (nur Schrift, bis 2026-12-27). Wirft bei kaputten Dateien. */
export function sicherungLesen(text) {
  let roh;
  try { roh = JSON.parse(text); } catch { throw new Error("Die Datei ist beschädigt oder keine Sicherung. An deiner Schrift wurde nichts geändert."); }
  const istSchrift = s => s && typeof s === "object" && s.glyphen && s.werte && s.mathe && Object.values(s.glyphen).every(g => Array.isArray(g) && g.length && g.every(v => Array.isArray(v?.s)));
  const schrift = istSchrift(roh?.schrift) ? roh.schrift : istSchrift(roh) ? roh : null, profil = profilPruefen(roh?.art === "handschrift-profil" ? roh : roh?.profil);
  if (!schrift && !(profil && Object.keys(profil.zeichen).length)) throw new Error("In dieser Datei steckt keine Handschrift. An deiner Schrift wurde nichts geändert.");
  return { schrift, profil, name: kurzName(roh?.name, "") };
}

/* ---------- Mehrere Schriften. Die benutzte liegt wie immer unter „schrift“ und „profil“; das Regal („regal“) kennt ihren
   Namen und hält die weggelegten: { aktiv: { id, name, fest }, liste: [{ id, name, fest, schrift, profil }] }.
   fest = die mitgelieferte Schrift aus daten.json (nur private Fassung): Sie steht nie im Speicher und lässt sich nicht löschen.
   Alle Funktionen ändern nichts am Übergebenen und liefern { regal, schrift, profil }. */
export const istLeer = ({ schrift, profil, fest } = {}) => !fest && !schrift && !Object.keys(profil?.zeichen || {}).length && !Object.keys(profil?.saetze || {}).length && !profil?.entwurf;
const kurzName = (n, sonst) => (typeof n === "string" ? n.replace(/\s+/g, " ").trim().slice(0, 40) : "") || sonst;
export function regalPruefen(roh, fest = false) {
  const ok = Array.isArray(roh?.liste) && Number.isInteger(roh.aktiv?.id), r = { aktiv: { id: ok ? roh.aktiv.id : 1, name: kurzName(roh?.aktiv?.name, "Meine Schrift"), fest: ok ? !!roh.aktiv.fest && fest : fest }, liste: [] };
  for (const e of ok ? roh.liste : []) {
    if (!Number.isInteger(e?.id) || e.id === r.aktiv.id || r.liste.some(a => a.id === e.id) || (e.fest && !fest)) continue;
    const n = { id: e.id, name: kurzName(e.name, `Schrift ${e.id}`), fest: !!e.fest, schrift: e.fest || !e.schrift?.glyphen ? null : e.schrift, profil: profilPruefen(e.profil) };
    if (!istLeer(n)) r.liste.push(n);
  }
  return r;
}
/** Die benutzte Schrift ins Regal legen (leere verschwinden) → Liste, nach Alter sortiert */
const wegliegend = (r, { schrift = null, profil = null }) => {
  const e = { ...r.aktiv, schrift: r.aktiv.fest ? null : schrift, profil };
  return (istLeer(e) ? r.liste : [...r.liste, e]).slice().sort((a, b) => a.id - b.id);
};
export function schriftNeu(r, jetzt, { name, schrift = null, profil = null } = {}) {
  const liste = wegliegend(r, jetzt), id = Math.max(r.aktiv.id, ...liste.map(e => e.id)) + 1, namen = new Set(liste.map(e => e.name));
  let n = kurzName(name, liste.length ? `Schrift ${liste.length + 1}` : "Meine Schrift"); const stamm = name ? n : "Schrift";
  for (let i = 2; namen.has(n); i++) n = `${stamm} ${i}`;
  return { regal: { aktiv: { id, name: n, fest: false }, liste }, schrift, profil };
}
export function schriftWechseln(r, jetzt, id) {
  const e = r.liste.find(a => a.id === id); if (!e) return { regal: r, ...jetzt };
  return { regal: { aktiv: { id: e.id, name: e.name, fest: e.fest }, liste: wegliegend(r, jetzt).filter(a => a.id !== id) }, schrift: e.schrift, profil: e.profil };
}
/** Löschen. Ist es die benutzte, kommt die zuletzt angelegte andere dran, sonst eine leere. Die feste bleibt immer. */
export function schriftEntfernen(r, jetzt, id) {
  if (id !== r.aktiv.id) return { regal: { ...r, liste: r.liste.filter(e => e.id !== id || e.fest) }, ...jetzt };
  if (r.aktiv.fest) return { regal: r, ...jetzt };
  const rest = r.liste.at(-1), ohne = { ...r, aktiv: { ...r.aktiv, fest: false } };
  return rest ? schriftWechseln(ohne, {}, rest.id) : schriftNeu(ohne, {});
}
export const schriftNennen = (r, name) => ({ ...r, aktiv: { ...r.aktiv, name: kurzName(name, r.aktiv.name) } });

/* ---------- Schreibfläche */
/** Größe eines Kästchens in Bildpunkten. Wie ein in GoodNotes herangezoomtes Heft: Wer groß auf eine leere Fläche malt, schreibt anders. */
export const KAESTCHEN = 64;
/** Noch benutzte Zeichen von der alten, großen Fläche → [z, …] */
export const grosseZeichen = profil => Object.entries(profil?.zeichen || {}).filter(([, vs]) => vs.some(v => !v.k && !v.aus)).map(([z]) => z);
/** Meldet der Browser nur ganze Bildpunkte, wird aus kleiner Schrift eine Treppe: gleichmäßig verteilen und weich mitteln. */
export function treppeGlaetten(p) {
  if (p.length < 4) return p;
  p = kurveDurch(p, 0.5);
  const l = [0]; for (let i = 1; i < p.length; i++) l.push(l[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
  const n = Math.round(l.at(-1)); if (n < 5) return p;
  let q = [];
  for (let i = 0, j = 0; i <= n; i++) {
    const z = l.at(-1) * i / n; while (j < p.length - 2 && l[j + 1] < z) j++;
    const t = Math.min(1, Math.max(0, (z - l[j]) / (l[j + 1] - l[j] || 1))); q.push(p[j].map((v, k) => v + (p[j + 1][k] - v) * t));
  }
  for (let r = 0; r < 4; r++) q = q.map((v, i) => !i || i === n ? v : v.map((w, k) => k < 2 ? (q[i - 1][k] + 2 * w + q[i + 1][k]) / 4 : w));
  return q;
}
/** Karopapier in Heftgröße. heft = {x: x-Höhe, stift: Stiftdicke} in Kästchen. rueck.strich() nach jedem fertigen Strich, rueck.beginn() beim Aufsetzen, rueck.stift() beim ersten Stift. */
export class Schreibflaeche {
  constructor(canvas, rueck, { stiftGesehen = false } = {}) {
    this.heft = { x: 0.23, stift: 0.053 };
    this.c = canvas; this.g = canvas.getContext("2d", { desynchronized: true }); this.rueck = rueck;
    this.wache = new Stiftwache(stiftGesehen); this.striche = []; this.zurueck = []; this.lauf = null; this.stiftZeit = -1e9;
    const opt = { passive: false };
    canvas.addEventListener("pointerdown", e => this.runter(e), opt);
    canvas.addEventListener("pointermove", e => this.weiter(e), opt);
    for (const n of ["pointerup", "pointercancel"]) canvas.addEventListener(n, e => this.hoch(e, n === "pointercancel"), opt);
    // Safari: kein Scrollen, keine Lupe, keine Textauswahl, kein „Kritzeln“ auf der Fläche
    for (const n of ["touchstart", "touchmove", "touchend", "contextmenu", "selectstart", "dblclick"]) canvas.addEventListener(n, e => e.preventDefault(), opt);
  }
  messen() {
    const r = this.c.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 3);
    if (!r.width) return;
    const alt = this.mass;
    this.b = r.width; this.h = r.height;
    this.c.width = Math.round(r.width * dpr); this.c.height = Math.round(r.height * dpr); this.dpr = dpr;
    const xh = this.heft.x * KAESTCHEN;
    this.mass = { xh, grund: Math.round(r.height * 0.58) };
    if (alt && (alt.xh !== xh || alt.b !== r.width || alt.grund !== this.mass.grund)) {   // Drehen des iPads: Angefangenes wandert mit
      const f = xh / alt.xh, um = s => s.map(p => [r.width / 2 + (p[0] - alt.b / 2) * f, this.mass.grund + (p[1] - alt.grund) * f, p[2], p[3]]);
      this.striche = this.striche.map(um); this.zurueck = this.zurueck.map(um);
    }
    this.mass.b = r.width; this.zeichnen();
  }
  punkt(e) { if (!Number.isInteger(e.clientX) || !Number.isInteger(e.clientY)) this.fein = true; const r = this.c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top, e.pointerType === "pen" ? e.pressure || 0.01 : 0, e.timeStamp]; }
  runter(e) {
    e.preventDefault();
    if (e.pointerType === "mouse" && e.button) return;
    const neu = e.pointerType === "pen" && !this.wache.stift, was = this.wache.runter({ id: e.pointerId, art: e.pointerType, breite: Math.max(e.width || 0, e.height || 0), zeit: e.timeStamp });
    if (neu) this.rueck.stift?.();
    if (was === "ignorieren") return;
    if (was === "verwerfen") { if (this.lauf) this.lauf = null; else if (this.fingerStrich && this.striche.at(-1) === this.fingerStrich) this.striche.pop(); }
    try { this.c.setPointerCapture(e.pointerId); } catch {}
    if (e.pointerType === "pen") this.stiftZeit = performance.now();
    this.fein = false; this.zurueck = []; this.lauf = [this.punkt(e)]; this.lauf.art = e.pointerType; this.rueck.beginn?.(); this.zeichnen();
  }
  weiter(e) {
    if (!this.wache.schreibt(e.pointerId) || !this.lauf) return;
    e.preventDefault();
    if (e.pointerType === "pen") this.stiftZeit = performance.now();
    const alle = e.getCoalescedEvents?.() || [], von = this.lauf.length - 1;
    for (const q of alle.length ? alle : [e]) { const p = this.punkt(q), v = this.lauf.at(-1); if (Math.hypot(p[0] - v[0], p[1] - v[1]) > 0.3) this.lauf.push(p); }
    this.stueck(this.lauf, von);
  }
  hoch(e, abbruch) {
    if (!this.wache.hoch({ id: e.pointerId, zeit: e.timeStamp }) || !this.lauf) return;
    const s = this.lauf; this.lauf = null;
    if (abbruch && s.art !== "pen") { this.zeichnen(); return; }   // Safari bricht Finger-Striche ab, wenn daraus eine Geste wird
    const f = this.fein ? s : treppeGlaetten(s);
    this.striche.push(f); this.fingerStrich = s.art === "touch" ? f : null;
    this.zeichnen(); this.rueck.strich?.();
  }
  get stiftbreite() { return this.heft.stift * KAESTCHEN; }   // so dick wie im Heft: Danach richtet sich, wie eng man Bögen schreibt
  stueck(s, von) {   // beim Schreiben: nur das Neue zeichnen, damit die Tinte am Stift klebt
    const g = this.g; g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); g.strokeStyle = this.farbe; g.lineCap = g.lineJoin = "round"; g.lineWidth = this.stiftbreite;
    for (let i = Math.max(1, von); i < s.length; i++) {
      const a = s[i - 1], b = s[i], v = s[i - 2], x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2;   // rund von Mitte zu Mitte; der letzte halbe Schritt kommt mit dem nächsten Punkt
      g.beginPath(); g.moveTo(v ? (v[0] + a[0]) / 2 : a[0], v ? (v[1] + a[1]) / 2 : a[1]); g.quadraticCurveTo(a[0], a[1], x, y); g.stroke();
    }
  }
  zeichnen() {
    if (!this.mass) return;
    const g = this.g, { xh, grund } = this.mass, linie = (x0, y0, x1, y1) => { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); g.clearRect(0, 0, this.b, this.h);
    g.strokeStyle = "#d3dae6"; g.lineWidth = 1;
    for (let v = (this.b / 2) % KAESTCHEN; v < this.b; v += KAESTCHEN) linie(Math.round(v) + 0.5, 0, Math.round(v) + 0.5, this.h);
    for (let v = grund % KAESTCHEN; v < this.h; v += KAESTCHEN) linie(0, v + 0.5, this.b, v + 0.5);
    g.strokeStyle = "#2446b8"; g.lineWidth = 1.6; linie(0, grund + 0.5, this.b, grund + 0.5);
    this.farbe = g.strokeStyle = "#1b2330";
    for (const s of this.striche) tintenStrich(g, s, this.stiftbreite, xh);
    if (this.lauf) this.stueck(this.lauf, 1);
  }
  rueckgaengig() { const s = this.striche.pop(); if (s) this.zurueck.push(s); this.zeichnen(); return !!s; }
  wiederholen() { const s = this.zurueck.pop(); if (s) this.striche.push(s); this.zeichnen(); return !!s; }
  leeren() { this.striche = []; this.zurueck = []; this.lauf = null; this.zeichnen(); }
  setzen(probe) {   // gespeicherte Probe wieder auf die Fläche legen
    const { xh, grund } = this.mass, xs = probe.s.flat().map(p => p[0]), mitte = (Math.min(...xs) + Math.max(...xs)) / 2;
    this.striche = probe.s.map(s => s.map(p => [this.b / 2 + (p[0] - mitte) * xh, grund + p[1] * xh, p[2] || 0, p[3] || 0])); this.zurueck = []; this.zeichnen();
  }
  probe() { return this.striche.length ? { ...probeAus(this.striche, this.mass), k: 1 } : null; }
}
/** Einen Punktzug weich und überall gleich dick zeichnen (Farbe: g.strokeStyle); einheit = Bildpunkte je x-Höhe */
export function tintenStrich(g, punkte, breite, einheit) {
  const s = strichAusPunkten(punkte.map(p => [p[0] / einheit, p[1] / einheit]));
  if (!s) return;
  const [x, y, k] = [s[0] * einheit, s[1] * einheit, s[2].map(v => v * einheit)];
  g.lineCap = g.lineJoin = "round"; g.lineWidth = breite; g.beginPath(); g.moveTo(x, y);
  if (!k.length) g.lineTo(x + 0.01, y);
  for (let i = 0; i < k.length; i += 4) g.quadraticCurveTo(k[i], k[i + 1], k[i + 2], k[i + 3]);
  g.stroke();
}
