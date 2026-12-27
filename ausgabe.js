/* PDF aus gesetzten Seiten (seit 2026-12-27): Papierlinien, Textmarker und Tinte als Vektoren, dadurch beim Zoomen und
   Drucken scharf. Ohne Bibliothek, in Node testbar (tests/js/ausgabe.mjs). */
import { umriss, tinte } from "./lebendig.js";
const enc = new TextEncoder(), z = v => { const s = v.toFixed(2); return s.includes(".") ? s.replace(/\.?0+$/, "") : s; };
async function packen(b) {
  if (typeof CompressionStream === "undefined") return null;
  return new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer());
}
/** seiten: [[Strich, …], …]; o = {breite, hoehe (Einheiten), punkt (pt je Einheit), linien: [[x0,y0,x1,y1,[r,g,b]], …], rgb: [0–255 ×3]} */
export async function pdfBauen(seiten, o) {
  const f = o.punkt, B = o.breite * f, H = o.hoehe * f, teile = [enc.encode("%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n")], lage = [];
  let laenge = teile[0].length;
  const schreib = b => { b = typeof b === "string" ? enc.encode(b) : b; teile.push(b); laenge += b.length; };
  const objekt = (nr, kopf, strom) => { lage[nr] = laenge; schreib(`${nr} 0 obj\n${kopf}\n`); if (strom) { schreib("stream\n"); schreib(strom); schreib("\nendstream\n"); } schreib("endobj\n"); };
  const n = seiten.length, inhaltNr = i => 4 + 2 * i;
  objekt(1, "<< /Type /Catalog /Pages 2 0 R >>");
  objekt(2, `<< /Type /Pages /Count ${n} /Kids [${seiten.map((_, i) => `${3 + 2 * i} 0 R`).join(" ")}] >>`);
  for (let i = 0; i < n; i++) {
    // Koordinaten wie im Setzer: y nach unten, Ursprung oben links
    const c = [`${z(f)} 0 0 ${z(-f)} 0 ${z(H)} cm`.replace(z(f), f.toFixed(6)).replace(z(-f), (-f).toFixed(6)), "1 J 1 j 0.92 w"];
    let farbe = "";
    for (const [x0, y0, x1, y1, rgb] of o.linien) { const s = rgb.map(v => z(v / 255)).join(" ") + " RG"; if (s !== farbe) c.push(farbe = s); c.push(`${z(x0)} ${z(y0)} m ${z(x1)} ${z(y1)} l S`); }
    for (const s of seiten[i].filter(s => s.farbe)) {   // Textmarker: durchsichtig (GS1), unter der Schrift
      c.push(`q /M${Math.round(s.farbe[3] * 100)} gs ${s.farbe.slice(0, 3).map(z).join(" ")} RG ${z(s.w)} w ${z(s.sx)} ${z(s.sy)} m`);
      for (let k = 0, ax = s.sx, ay = s.sy; k < s.k.length; k += 4) { const [kx, ky, x, y] = s.k.slice(k, k + 4); c.push([ax + (kx - ax) * 2 / 3, ay + (ky - ay) * 2 / 3, x + (kx - x) * 2 / 3, y + (ky - y) * 2 / 3, x, y].map(z).join(" ") + " c"); ax = x; ay = y; }
      c.push("S Q");
    }
    seiten[i].filter(s => !s.farbe).forEach((s, j) => {
      const [hell, breit] = tinte(j);
      c.push(o.rgb.map(v => (Math.round(v + (255 - v) * hell) / 255).toFixed(3)).join(" ") + " rg");
      for (const p of umriss(s, breit, 1.0)) c.push(`${z(p[0][0])} ${z(p[0][1])} m`, ...p.slice(1).map(q => `${z(q[0])} ${z(q[1])} l`), "h");
      c.push("f");
    });
    const roh = enc.encode(c.join("\n")), klein = await packen(roh), deckkraft = [...new Set(seiten[i].filter(s => s.farbe).map(s => Math.round(s.farbe[3] * 100)))];
    const gs = deckkraft.length ? ` /ExtGState << ${deckkraft.map(d => `/M${d} << /CA ${d / 100} >>`).join(" ")} >>` : "";
    objekt(3 + 2 * i, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${z(B)} ${z(H)}] /Resources <<${gs} >> /Contents ${inhaltNr(i)} 0 R >>`);
    objekt(inhaltNr(i), `<< /Length ${(klein || roh).length}${klein ? " /Filter /FlateDecode" : ""} >>`, klein || roh);
  }
  const start = laenge, anz = 3 + 2 * n;
  schreib(`xref\n0 ${anz}\n0000000000 65535 f \n` + Array.from({ length: anz - 1 }, (_, i) => `${String(lage[i + 1]).padStart(10, "0")} 00000 n \n`).join("") + `trailer\n<< /Size ${anz} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`);
  const alles = new Uint8Array(laenge); let p = 0; for (const t of teile) { alles.set(t, p); p += t.length; }
  return alles;
}
