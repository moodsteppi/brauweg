// Aushänge, Suchzettel, Schilder und Absperrband: eine Leinwand, im Code gemalt, damit es keine Bilddatei gibt, die jemand bestellen,
// wandeln und auf Schachbrett prüfen muss. Die Dinge lesen sie über ihre uv (dinge.ts); ein weißer Block trägt alles, was keine Schrift hat.
// Nur ausgedachte Stellen („Krisenstab“, „Sammelstelle 3“) und keine echten Namen – das ist eine Kulisse, kein Dokument.
import * as THREE from 'three';

export const GROESSE = 1024;
/** Felder in Pixeln: x, y, Breite, Höhe (y von oben) */
export const FELD = {
  evakA: [0, 0, 256, 360], evakB: [256, 0, 256, 360],
  sammelBand: [512, 0, 512, 96], sammelSchild: [512, 96, 256, 256], wasser: [768, 96, 256, 256], kontroll: [512, 352, 512, 128],
  such0: [0, 360, 128, 180], such1: [128, 360, 128, 180], such2: [256, 360, 128, 180], such3: [384, 360, 128, 180],
  karton: [512, 480, 256, 128], tuerZettel: [768, 480, 128, 180], gedenkZettel: [896, 480, 128, 180],
  gedenkTafel: [0, 540, 384, 256], sperr: [384, 540, 256, 360], foto: [896, 660, 128, 128],
  band: [0, 960, 896, 64], weiss: [896, 800, 128, 224],
} satisfies Record<string, [number, number, number, number]>;
export type Feldname = keyof typeof FELD;

/** uv eines Feldpunkts: s, t 0…1 von links unten (CanvasTexture dreht beim Hochladen, v = 1 − y) */
export const feldUv = (f: Feldname, s: number, t: number): [number, number] => { const [x, y, w, h] = FELD[f]; return [(x + s * w) / GROESSE, 1 - (y + (1 - t) * h) / GROESSE]; };
export const WEISS_UV = feldUv('weiss', 0.5, 0.5);

const SCHRIFT = '"Arial Narrow", "Helvetica Neue", Arial, sans-serif', HAND = 'Georgia, "Times New Roman", serif';
let leinwand: THREE.CanvasTexture | null = null;

export function aushangBild(): THREE.CanvasTexture {
  if (leinwand) return leinwand;
  const c = document.createElement('canvas'); c.width = c.height = GROESSE; const g = c.getContext('2d')!;
  let s = 913; const z = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, GROESSE, GROESSE); // weiß: was die Mip-Stufen vom Rand des weißen Blocks mitnehmen, färbt nichts
  const ins = (f: Feldname, mal: (w: number, h: number) => void) => { const [x, y, w, h] = FELD[f]; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); mal(w, h); g.restore(); };
  /** Papier: leicht vergilbt, Wasserflecken, eine Knickfalte – neu sähe es aus wie gestern gedruckt */
  const papier = (w: number, h: number, grund: string, alt = 1) => {
    g.fillStyle = grund; g.fillRect(0, 0, w, h);
    const v = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.2, w / 2, h / 2, Math.max(w, h) * 0.75); v.addColorStop(0, 'rgba(120,100,60,0)'); v.addColorStop(1, `rgba(120,95,55,${0.28 * alt})`); g.fillStyle = v; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 5 * alt; i++) { const r = 6 + z() * w * 0.18; g.fillStyle = `rgba(110,90,55,${0.05 + z() * 0.07})`; g.beginPath(); g.ellipse(z() * w, z() * h, r, r * (0.6 + z() * 0.5), z() * 3, 0, 6.3); g.fill(); }
    g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(0, h * (0.45 + z() * 0.1), w, 2); g.fillStyle = 'rgba(0,0,0,0.08)'; g.fillRect(0, h * 0.5 + 2, w, 1.5);
  };
  const text = (t: string, x: number, y: number, gr: number, farbe = '#1d1b19', art = `700 ${gr}px ${SCHRIFT}`, mitte = true, breit = 0) => { g.font = art; g.fillStyle = farbe; g.textAlign = mitte ? 'center' : 'left'; g.textBaseline = 'alphabetic'; if (breit) g.fillText(t, x, y, breit); else g.fillText(t, x, y); };
  /** Handschrift: jeder Buchstabe etwas anders gesetzt, Filzstift */
  const hand = (t: string, x: number, y: number, gr: number, farbe = '#1f2a4a') => { g.font = `italic 600 ${gr}px ${HAND}`; g.fillStyle = farbe; g.textAlign = 'left'; let px = x - g.measureText(t).width / 2; for (const ch of t) { g.save(); g.translate(px, y + (z() - 0.5) * gr * 0.12); g.rotate((z() - 0.5) * 0.12); g.fillText(ch, 0, 0); g.restore(); px += g.measureText(ch).width * (0.96 + z() * 0.08); } };
  const zeilen = (l: string[], x: number, y: number, gr: number, abstand: number, farbe = '#2a2723') => l.forEach((t, i) => text(t, x, y + i * abstand, gr, farbe, `500 ${gr}px ${SCHRIFT}`, false));
  /** Klebeband an den Ecken: zeigt, dass es ein Zettel an der Wand ist */
  const kleber = (w: number, h: number) => { g.fillStyle = 'rgba(225,215,170,0.75)'; for (const [x, y] of [[0, 0], [w, 0], [0, h], [w, h]]) { g.save(); g.translate(x, y); g.rotate(x ? -0.7 : 0.7); g.fillRect(-18, -6, 36, 12); g.restore(); } };

  ins('evakA', (w, h) => {
    papier(w, h, '#efede6'); g.fillStyle = '#b3261e'; g.fillRect(0, 0, w, 62); text('EVAKUIERUNG', w / 2, 44, 34, '#f4f1ea');
    text('Dieser Stadtteil', w / 2, 98, 21); text('wird geräumt', w / 2, 122, 21);
    zeilen(['Begeben Sie sich zur', 'nächsten Sammelstelle.', '', 'Mitnehmen:', '– Ausweis, Medikamente', '– Wasser für 3 Tage', '– warme Kleidung', '', 'Türen nicht abschließen.'], 18, 156, 15, 18.5);
    g.fillStyle = '#2a2723'; g.fillRect(18, h - 34, w - 36, 1.5); text('Krisenstab · Aushang Nr. 7', w / 2, h - 14, 13, '#4a4540', `500 13px ${SCHRIFT}`); kleber(w, h);
  });
  ins('evakB', (w, h) => {
    papier(w, h, '#e8d34a', 0.8); g.fillStyle = '#1d1b19'; g.fillRect(0, 0, w, 8); g.fillRect(0, h - 8, w, 8); text('ACHTUNG', w / 2, 58, 44);
    text('Ausgangssperre', w / 2, 104, 22); text('20 – 6 Uhr', w / 2, 132, 26);
    zeilen(['Leitungswasser nur', 'abgekocht trinken.', '', 'Gebissene Personen', 'sofort melden.', 'Nicht selbst behandeln!'], 22, 176, 17, 21);
    text('Krisenstab', w / 2, h - 22, 14, '#2a2723', `500 14px ${SCHRIFT}`); kleber(w, h);
  });
  ins('sammelBand', (w, h) => { g.fillStyle = '#e9e6dd'; g.fillRect(0, 0, w, h); g.fillStyle = '#2e5b8a'; g.fillRect(0, 0, w, 14); g.fillRect(0, h - 14, w, 14); text('SAMMELSTELLE 3', w / 2, 52, 40, '#24476c'); text('Erste Hilfe · Wasser · Registrierung', w / 2, 76, 17, '#3a3a3a', `500 17px ${SCHRIFT}`); for (let i = 0; i < 9; i++) { g.fillStyle = `rgba(90,80,60,${0.05 + z() * 0.06})`; g.fillRect(z() * w, z() * h, 30 + z() * 90, 8 + z() * 30); } });
  ins('sammelSchild', (w, h) => {
    papier(w, h, '#f1efe8', 0.6); g.fillStyle = '#2e5b8a'; g.fillRect(0, 0, w, 70); text('SAMMEL-', w / 2, 34, 28, '#f1efe8'); text('STELLE', w / 2, 62, 28, '#f1efe8');
    g.fillStyle = '#1d1b19'; g.beginPath(); g.moveTo(60, 125); g.lineTo(160, 125); g.lineTo(160, 100); g.lineTo(205, 140); g.lineTo(160, 180); g.lineTo(160, 155); g.lineTo(60, 155); g.fill();
    text('Registrierung', w / 2, 212, 20); text('bitte anstellen', w / 2, 236, 17, '#3a3632', `500 17px ${SCHRIFT}`);
  });
  ins('wasser', (w, h) => { papier(w, h, '#eef2f4', 0.7); g.fillStyle = '#2f6f9a'; g.fillRect(0, 0, w, 64); text('TRINKWASSER', w / 2, 44, 30, '#f2f5f6'); text('Ausgabe 8 – 12 Uhr', w / 2, 108, 22); text('2 Liter pro Person', w / 2, 142, 22); text('Kanister mitbringen', w / 2, 184, 18, '#3a3632', `500 18px ${SCHRIFT}`); hand('heute keins mehr!', w / 2, 230, 24, '#9a2018'); });
  ins('kontroll', (w, h) => { g.fillStyle = '#f0ede4'; g.fillRect(0, 0, w, h); g.fillStyle = '#b3261e'; g.fillRect(0, 0, w, 10); g.fillRect(0, h - 10, w, 10); text('KONTROLLSTELLE', w / 2, 60, 50); text('HALT · Ausweis bereithalten · Fahrzeug abstellen', w / 2, 96, 21, '#2a2723', `600 21px ${SCHRIFT}`); for (let i = 0; i < 14; i++) { g.fillStyle = `rgba(80,65,45,${0.04 + z() * 0.08})`; g.fillRect(z() * w, z() * h, 10 + z() * 60, 4 + z() * 20); } });
  const such = (f: Feldname, kopf: string, unten: string[], hund = false) => ins(f, (w, h) => {
    papier(w, h, '#f2f0ea', 1.2); text(kopf, w / 2, 26, kopf.length > 9 ? 17 : 23, '#1d1b19');
    g.fillStyle = '#9a968e'; g.fillRect(14, 34, w - 28, 72); g.fillStyle = '#5e5b56'; // Fotokopie, kein Gesicht: nur der Umriss
    if (hund) { g.beginPath(); g.ellipse(w / 2 + 6, 82, 30, 15, 0, 0, 6.3); g.fill(); g.beginPath(); g.ellipse(w / 2 - 26, 66, 12, 11, 0, 0, 6.3); g.fill(); g.fillRect(w / 2 - 30, 84, 6, 20); g.fillRect(w / 2 + 26, 84, 6, 20); }
    else { g.beginPath(); g.ellipse(w / 2, 60, 15, 18, 0, 0, 6.3); g.fill(); g.beginPath(); g.ellipse(w / 2, 108, 36, 26, 0, Math.PI, 0); g.fill(); }
    unten.forEach((t, i) => text(t, w / 2, 122 + i * 15, 12.5, '#2a2723', `500 12.5px ${SCHRIFT}`));
    g.strokeStyle = 'rgba(40,36,30,0.55)'; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(0, h - 22); g.lineTo(w, h - 22); g.stroke(); g.setLineDash([]);
    for (let i = 0; i < 6; i++) { if (z() < 0.35) { g.clearRect(i * (w / 6), h - 22, w / 6 - 1, 22); g.fillStyle = '#7d776c'; g.fillRect(i * (w / 6), h - 22, w / 6 - 1, 22); continue; } g.fillStyle = '#4a463f'; g.fillRect(i * (w / 6) + w / 12, h - 19, 1, 16); }
    kleber(w, h);
  });
  such('such0', 'VERMISST', ['seit Dienstag', 'zuletzt am Bahnhof', 'bitte melden!']);
  such('such1', 'Wer hat meine', ['Mama gesehen?', 'blaue Jacke, grauer', 'Rucksack']);
  such('such2', 'HUND ENTLAUFEN', ['hört auf „Bruno“', 'nicht anfassen,', 'nur Bescheid geben'], true);
  such('such3', 'Familie 3. OG', ['wir sind im Zeltlager', 'am Stadion.', 'Kommt nach!']);
  ins('karton', (w, h) => { g.fillStyle = '#a98a5e'; g.fillRect(0, 0, w, h); for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(80,60,35,${0.06 + z() * 0.08})`; g.fillRect(0, z() * h, w, 1 + z() * 2); } hand('GESCHLOSSEN', w / 2, 56, 40, '#141210'); hand('nichts mehr da!', w / 2, 102, 30, '#141210'); });
  ins('tuerZettel', (w, h) => { papier(w, h, '#f4f2ec', 0.8); g.strokeStyle = 'rgba(70,110,170,0.35)'; for (let y = 30; y < h; y += 17) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); } hand('Sind zur', w / 2, 44, 18); hand('Sammelstelle', w / 2, 66, 18); hand('Nord.', w / 2, 88, 18); hand('Kommt nach!', w / 2, 118, 18, '#8a1d17'); hand('– Mama', w / 2 + 12, 150, 16); kleber(w, h); });
  ins('gedenkZettel', (w, h) => { papier(w, h, '#f0eee7', 1.1); hand('Wir', w / 2, 60, 22); hand('vergessen', w / 2, 90, 22); hand('euch nicht', w / 2, 120, 22); g.strokeStyle = '#8a1d17'; g.lineWidth = 3; g.beginPath(); g.moveTo(w / 2, 158); g.bezierCurveTo(w / 2 - 22, 140, w / 2 - 14, 128, w / 2, 140); g.bezierCurveTo(w / 2 + 14, 128, w / 2 + 22, 140, w / 2, 158); g.stroke(); g.lineWidth = 1; });
  ins('gedenkTafel', (w, h) => { g.fillStyle = '#4a3a2a'; g.fillRect(0, 0, w, h); for (let i = 0; i < 30; i++) { g.fillStyle = `rgba(20,14,8,${0.08 + z() * 0.12})`; g.fillRect(0, z() * h, w, 1 + z() * 3); } g.fillStyle = '#e9e5da'; g.fillRect(14, 14, w - 28, h - 28); hand('Für unsere Nachbarn', w / 2, 84, 30); hand('Wir vergessen', w / 2, 140, 34); hand('euch nicht.', w / 2, 186, 34); });
  ins('sperr', (w, h) => { papier(w, h, '#e3762b', 0.7); g.fillStyle = '#1d1b19'; g.fillRect(0, 0, w, 78); text('SPERRGEBIET', w / 2, 52, 36, '#e3762b'); text('Betreten verboten', w / 2, 122, 25); text('Lebensgefahr', w / 2, 154, 25); zeilen(['Der Bereich wird nicht', 'mehr versorgt.', 'Kein Wasser, kein Strom,', 'keine Hilfe vor Ort.'], 22, 204, 18, 23, '#1d1b19'); text('Krisenstab', w / 2, h - 22, 15, '#1d1b19', `600 15px ${SCHRIFT}`); kleber(w, h); });
  ins('foto', (w, h) => { g.fillStyle = '#efece4'; g.fillRect(0, 0, w, h); g.fillStyle = '#7a776f'; g.fillRect(12, 12, w - 24, h - 34); g.fillStyle = '#56534e'; g.beginPath(); g.ellipse(w / 2, 52, 16, 19, 0, 0, 6.3); g.fill(); g.beginPath(); g.ellipse(w / 2, 100, 34, 22, 0, Math.PI, 0); g.fill(); });
  ins('band', (w, h) => { for (let x = -h; x < w + h; x += 56) { g.fillStyle = (x / 56) % 2 ? '#c8261c' : '#f0ece4'; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 56, 0); g.lineTo(x + 56 - h, h); g.lineTo(x - h, h); g.fill(); } for (let x = 30; x < w; x += 320) { g.fillStyle = '#f0ece4'; g.fillRect(x, 16, 268, 32); text('ABSPERRUNG · NICHT BETRETEN', x + 134, 41, 21, '#b3261e', `800 21px ${SCHRIFT}`); } });
  ins('weiss', (w, h) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); });

  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return (leinwand = t);
}
