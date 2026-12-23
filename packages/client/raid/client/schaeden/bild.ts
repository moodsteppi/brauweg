// Bildatlas der Gebäudeschäden, beim Start im Code gemalt (Regel 10 in docs/RAID-UMWELT.md): Brandloch, Rußfahne, zerbrochene
// Scheiben, Vorhang, Putz mit Mauerwerk, Beton mit Bewehrung, Einschüsse, Risse, Mauerloch, Dachloch, Wasserspur.
// Gemalt statt geliefert, weil keine Bestellung nötig ist und die Formen so aus einer Hand kommen. Alles mit festem Samen: jeder Spieler
// sieht dieselben Bilder. Farben bewusst gedeckt (Göttingen im Sommer, verlassen, kein Comic).
import * as THREE from 'three';

export const BREITE = 2048, HOEHE = 1024;
/** Felder im Atlas: x, y, Breite, Höhe in Pixeln (y von oben) */
export const FELD = {
  loch: [0, 0, 256, 256], fahne: [256, 0, 256, 512], scherbenA: [512, 0, 256, 256], scherbenB: [512, 256, 256, 256], vorhang: [768, 0, 128, 512],
  ablauf: [896, 0, 128, 512], putz: [1024, 0, 512, 512], beton: [1536, 0, 512, 512], schuesseA: [0, 256, 256, 256], riss: [0, 512, 256, 512],
  mauerloch: [256, 512, 512, 512], dachloch: [768, 512, 512, 512], schuesseB: [1280, 512, 256, 256], putzKlein: [1280, 768, 256, 256], russ: [1536, 512, 512, 256],
  lochB: [1536, 768, 256, 256],
} as const;
export type Feldname = keyof typeof FELD;
export const FELDNAMEN = Object.keys(FELD) as Feldname[];
/** Feld als Ausschnitt in Texturkoordinaten (u0, v0, du, dv), 2 px eingerückt gegen Nachbarn in den kleinen Mipstufen */
export function ausschnitt(n: Feldname): [number, number, number, number] {
  const [x, y, w, h] = FELD[n];
  return [(x + 2) / BREITE, 1 - (y + h - 2) / HOEHE, (w - 4) / BREITE, (h - 4) / HOEHE];
}

/** fester Zufall je Bild */
const zufall = (s: number) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
type Z = () => number;
type C = CanvasRenderingContext2D;

/** ausgefranster Umriss um (cx, cy): Halbmesser rx/ry, Zacken je nach rau */
function umriss(z: Z, cx: number, cy: number, rx: number, ry: number, rau: number, n = 44): [number, number][] {
  const p: [number, number][] = [], ph = z() * 6.28, ph2 = z() * 6.28;
  for (let i = 0; i < n; i++) {
    const w = (i / n) * Math.PI * 2, k = 1 + rau * (0.45 * Math.sin(w * 3 + ph) + 0.3 * Math.sin(w * 7 + ph2) + (z() - 0.5) * 0.9);
    p.push([cx + Math.cos(w) * rx * k, cy + Math.sin(w) * ry * k]);
  }
  return p;
}
function pfad(c: C, p: [number, number][]) { c.beginPath(); p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); }
/** feine Körnung: viele kleine Punkte, damit nichts nach Vektorgrafik aussieht */
function koernung(c: C, z: Z, x: number, y: number, w: number, h: number, n: number, farbe: string, a0: number, a1: number, gr = 2) {
  c.fillStyle = farbe;
  for (let i = 0; i < n; i++) { c.globalAlpha = a0 + z() * (a1 - a0); const s = 0.6 + z() * gr; c.fillRect(x + z() * w, y + z() * h, s, s); }
  c.globalAlpha = 1;
}
/** Mauerwerk im Läuferverband; Farbe je Stein leicht anders */
function mauerwerk(c: C, z: Z, x: number, y: number, w: number, h: number, stein: number) {
  const sh = stein * 0.36; c.fillStyle = '#8e877b'; c.fillRect(x, y, w, h);
  for (let r = 0, yy = y; yy < y + h; r++, yy += sh) for (let xx = x - (r % 2) * stein * 0.5 - stein; xx < x + w; xx += stein) {
    const t = z(), ro = 118 + t * 40, gr = 62 + t * 22 + z() * 8, bl = 46 + t * 14; c.fillStyle = `rgb(${ro | 0},${gr | 0},${bl | 0})`;
    c.fillRect(xx + 1.5, yy + 1.5, stein - 3, sh - 3);
    c.fillStyle = 'rgba(0,0,0,0.18)'; c.fillRect(xx + 1.5, yy + sh - 3.5, stein - 3, 2); // Unterkante im Schatten
  }
  koernung(c, z, x, y, w, h, (w * h) / 40, '#2a1d14', 0.05, 0.25);
}

/** Abgeplatzter Putz über Mauerwerk (oder Beton mit Bewehrung): der Kern, die Putzkante mit Schatten, ein schmutziger Hof */
function abplatzung(c: C, z: Z, x: number, y: number, g: number, beton: boolean, flocken: number) {
  const cx = x + g / 2, cy = y + g / 2, haupt = umriss(z, cx, cy, g * 0.34, g * 0.27, 0.42);
  // Hof: grau verschmutzter Putz um die Stelle
  c.save(); const hof = c.createRadialGradient(cx, cy, g * 0.2, cx, cy, g * 0.48); hof.addColorStop(0, 'rgba(70,64,56,0.38)'); hof.addColorStop(1, 'rgba(70,64,56,0)');
  c.fillStyle = hof; c.fillRect(x, y, g, g); c.restore();
  const kern = (p: [number, number][]) => {
    c.save(); pfad(c, p); c.clip();
    if (beton) {
      c.fillStyle = '#8d8a84'; c.fillRect(x, y, g, g); koernung(c, z, x, y, g, g, g * 9, '#5d5a55', 0.2, 0.7, 3); koernung(c, z, x, y, g, g, g * 4, '#b5b1a8', 0.2, 0.6, 2.5);
      c.strokeStyle = '#6b3d22'; c.lineWidth = g * 0.014; for (let i = 0; i < 3; i++) { const yy = y + g * (0.36 + i * 0.13 + (z() - 0.5) * 0.03); c.beginPath(); c.moveTo(x, yy); c.lineTo(x + g, yy + (z() - 0.5) * 6); c.stroke(); }
      c.strokeStyle = 'rgba(120,60,30,0.35)'; c.lineWidth = 3; for (let i = 0; i < 12; i++) { const xx = x + z() * g, yy = y + g * (0.4 + z() * 0.3); c.beginPath(); c.moveTo(xx, yy); c.lineTo(xx + (z() - 0.5) * 4, yy + 10 + z() * 30); c.stroke(); } // Rostläufer
    } else mauerwerk(c, z, x, y, g, g, g * 0.125);
    // Schatten unter der oberen Putzkante: die Stelle liegt tiefer als die Wand
    c.translate(0, g * 0.022); c.strokeStyle = 'rgba(15,10,6,0.55)'; c.lineWidth = g * 0.05; pfad(c, p); c.stroke(); c.restore();
  };
  kern(haupt);
  // die Putzkante selbst: hell und gebrochen
  c.save(); c.strokeStyle = 'rgba(214,206,190,0.95)'; c.lineWidth = g * 0.012; pfad(c, haupt); c.stroke(); c.restore();
  for (let i = 0; i < flocken; i++) { // kleine Stellen daneben
    const w = z() * 6.28, d = g * (0.3 + z() * 0.12), p = umriss(z, cx + Math.cos(w) * d, cy + Math.sin(w) * d * 0.8, g * (0.03 + z() * 0.05), g * (0.025 + z() * 0.04), 0.5, 18);
    kern(p); c.save(); c.strokeStyle = 'rgba(214,206,190,0.9)'; c.lineWidth = g * 0.008; pfad(c, p); c.stroke(); c.restore();
  }
}

/** schwarzes Brandloch eines Fensters samt Laibung und Resten des Fensterkreuzes; der Rand ist verrußt */
function brandloch(c: C, z: Z, x: number, y: number, g: number, kreuz: boolean) {
  const r = g * 0.07;
  c.fillStyle = 'rgba(12,10,8,0.85)'; pfad(c, umriss(z, x + g / 2, y + g / 2, g * 0.5, g * 0.5, 0.06, 60)); c.fill();
  c.fillStyle = '#0a0806'; c.fillRect(x + r, y + r, g - 2 * r, g - 2 * r);
  // Laibung: oben und links ein Rest Licht, unten die verkohlte Bank
  let lg = c.createLinearGradient(x + r, 0, x + r + g * 0.13, 0); lg.addColorStop(0, 'rgba(62,54,46,0.9)'); lg.addColorStop(1, 'rgba(62,54,46,0)'); c.fillStyle = lg; c.fillRect(x + r, y + r, g * 0.13, g - 2 * r);
  lg = c.createLinearGradient(0, y + r, 0, y + r + g * 0.1); lg.addColorStop(0, 'rgba(48,42,36,0.9)'); lg.addColorStop(1, 'rgba(48,42,36,0)'); c.fillStyle = lg; c.fillRect(x + r, y + r, g - 2 * r, g * 0.1);
  c.fillStyle = '#1b1612'; c.fillRect(x + r, y + g - r - g * 0.05, g - 2 * r, g * 0.05);
  // Raum dahinter: eine Spur ausgebrannter Decke
  lg = c.createLinearGradient(0, y + r, 0, y + g * 0.6); lg.addColorStop(0, 'rgba(30,26,22,0.8)'); lg.addColorStop(1, 'rgba(30,26,22,0)'); c.fillStyle = lg; c.fillRect(x + g * 0.2, y + r, g * 0.6, g * 0.5);
  if (kreuz) { // verkohltes Fensterkreuz, an einer Stelle weggebrochen
    c.fillStyle = '#16110d'; c.fillRect(x + g * 0.47, y + r, g * 0.06, g * 0.46); c.fillRect(x + g * 0.47, y + g * 0.7, g * 0.06, g * 0.23 - r);
    c.save(); c.translate(x + g * 0.3, y + g * 0.36); c.rotate(0.12); c.fillRect(-g * 0.22, 0, g * 0.38, g * 0.05); c.restore();
    c.fillStyle = 'rgba(90,70,52,0.5)'; c.fillRect(x + g * 0.47, y + r, g * 0.012, g * 0.46);
  }
  koernung(c, z, x + r, y + r, g - 2 * r, g - 2 * r, g * 3, '#2e2620', 0.2, 0.6);
  // Ruß über den Rand hinaus in den Rahmen
  koernung(c, z, x, y, g, r * 1.4, g * 2, '#050403', 0.3, 0.9, 3);
}

/** Rußfahne: steigt aus dem Fenster nach oben, wird breiter und dünner, mit Zungen */
function fahne(c: C, z: Z, x: number, y: number, w: number, h: number) {
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
  for (let i = 0; i < 260; i++) {
    const t = Math.pow(z(), 0.8), yy = y + h * (1 - t), breit = w * (0.3 + 0.22 * t), xx = x + w / 2 + (z() - 0.5) * breit + Math.sin(t * 9 + i) * w * 0.04 * t,
      rr = w * (0.06 + 0.1 * t + z() * 0.05), a = 0.11 * (1 - t) ** 1.4 + 0.012;
    const gr = c.createRadialGradient(xx, yy, 0, xx, yy, rr); gr.addColorStop(0, `rgba(10,8,6,${a})`); gr.addColorStop(1, 'rgba(10,8,6,0)'); c.fillStyle = gr; c.fillRect(xx - rr, yy - rr, rr * 2, rr * 2);
  }
  // Ansatz am Sturz sehr dunkel
  const lg = c.createLinearGradient(0, y + h, 0, y + h * 0.8); lg.addColorStop(0, 'rgba(6,5,4,0.92)'); lg.addColorStop(1, 'rgba(6,5,4,0)'); c.fillStyle = lg; c.fillRect(x + w * 0.16, y + h * 0.8, w * 0.68, h * 0.2);
  // senkrechte Schlieren vom Regen
  c.strokeStyle = 'rgba(20,16,12,0.12)'; for (let i = 0; i < 18; i++) { const xx = x + w * (0.25 + z() * 0.5); c.lineWidth = 1 + z() * 3; c.beginPath(); c.moveTo(xx, y + h * (0.3 + z() * 0.4)); c.lineTo(xx + (z() - 0.5) * 6, y + h); c.stroke(); }
  c.restore();
}

/** zerbrochene Scheibe: dunkler Raum, Scherben mit Zacken im Rahmen, ein paar Sprünge */
function scherben(c: C, z: Z, x: number, y: number, g: number) {
  const lg = c.createLinearGradient(0, y, 0, y + g); lg.addColorStop(0, '#1c1915'); lg.addColorStop(1, '#2b2620'); c.fillStyle = lg; c.fillRect(x, y, g, g);
  c.fillStyle = 'rgba(55,47,38,0.55)'; c.fillRect(x + g * (0.1 + z() * 0.4), y + g * 0.55, g * 0.35, g * 0.45); // Schrank oder Rücken eines Sessels
  koernung(c, z, x, y, g, g, g * 2, '#4a4136', 0.1, 0.3);
  // Scherben von jeder Seite: Zacken ins Leere
  const glas = (pk: [number, number][]) => { pfad(c, pk); c.fillStyle = 'rgba(150,163,168,0.62)'; c.fill(); c.strokeStyle = 'rgba(225,232,235,0.85)'; c.lineWidth = 1.6; c.stroke(); };
  const n = 4 + Math.floor(z() * 3);
  for (let s = 0; s < 4; s++) for (let i = 0; i < n; i++) {
    if (z() < 0.3) continue;
    const a = i / n + z() * 0.08, b = a + 0.12 + z() * 0.18, tief = g * (0.08 + z() * (z() < 0.25 ? 0.45 : 0.2)), m = (a + b) / 2;
    const P = (t: number, d: number): [number, number] => s === 0 ? [x + t * g, y + d] : s === 1 ? [x + g - d, y + t * g] : s === 2 ? [x + (1 - t) * g, y + g - d] : [x + d, y + (1 - t) * g];
    glas([P(a, 0), P(b, 0), P(m + (z() - 0.5) * 0.08, tief)]);
  }
  // eine fast ganze Scheibe in einer Ecke mit Sprüngen
  const ex = x + (z() < 0.5 ? 0 : g * 0.45), ey = y; glas([[ex, ey], [ex + g * 0.55, ey], [ex + g * 0.3, ey + g * 0.42], [ex + g * 0.08, ey + g * 0.6], [ex, ey + g * 0.5]]);
  c.strokeStyle = 'rgba(235,240,242,0.7)'; c.lineWidth = 1; const sx = ex + g * 0.2, sy = ey + g * 0.18;
  for (let i = 0; i < 7; i++) { const w = z() * 6.28; c.beginPath(); c.moveTo(sx, sy); c.lineTo(sx + Math.cos(w) * g * 0.25, sy + Math.sin(w) * g * 0.25); c.stroke(); }
  // Staub am unteren Rahmen
  koernung(c, z, x, y + g * 0.9, g, g * 0.1, g, '#8a8070', 0.2, 0.5);
}

/** Vorhang mit Falten, unten zerfetzt; Farbe kommt je Stück aus der Instanz */
function vorhang(c: C, z: Z, x: number, y: number, w: number, h: number) {
  const unten: [number, number][] = []; for (let i = 0; i <= 12; i++) unten.push([x + (w * i) / 12, y + h * (0.82 + z() * 0.17)]);
  c.save(); c.beginPath(); c.moveTo(x + 2, y); c.lineTo(x + w - 2, y); for (let i = unten.length - 1; i >= 0; i--) c.lineTo(...unten[i]); c.closePath(); c.clip();
  for (let i = 0; i < w; i++) { const f = 0.72 + 0.2 * Math.sin(i * 0.33) + 0.08 * Math.sin(i * 0.9 + 1); const v = Math.round(220 * f); c.fillStyle = `rgb(${v},${v},${Math.round(v * 0.96)})`; c.fillRect(x + i, y, 1, h); }
  const lg = c.createLinearGradient(0, y, 0, y + h); lg.addColorStop(0, 'rgba(40,34,26,0.15)'); lg.addColorStop(0.6, 'rgba(60,50,38,0.1)'); lg.addColorStop(1, 'rgba(60,46,30,0.55)'); c.fillStyle = lg; c.fillRect(x, y, w, h);
  koernung(c, z, x, y, w, h, w * 12, '#5a4c3a', 0.05, 0.25);
  c.restore();
  c.fillStyle = '#3a342c'; c.fillRect(x, y, w, 5); // Stange
}

/** Wasserspur: dunkle Fahnen von oben, wo die Rinne überläuft */
function ablauf(c: C, z: Z, x: number, y: number, w: number, h: number) {
  for (let i = 0; i < 9; i++) {
    const xx = x + w * (0.2 + z() * 0.6), l = h * (0.35 + z() * 0.6), b = 4 + z() * 18, lg = c.createLinearGradient(0, y, 0, y + l);
    lg.addColorStop(0, `rgba(35,32,24,${0.35 + z() * 0.25})`); lg.addColorStop(1, 'rgba(35,32,24,0)'); c.fillStyle = lg; c.fillRect(xx - b / 2, y, b, l);
  }
  koernung(c, z, x, y, w, h * 0.3, w * 6, '#2d3a24', 0.05, 0.3); // Algen oben
}

/** Einschusslöcher: dunkler Kern, abgeplatzter Hof, Haarrisse */
function schuesse(c: C, z: Z, x: number, y: number, g: number, n: number, streu: number) {
  for (let i = 0; i < n; i++) {
    const cx = x + g / 2 + (z() - 0.5) * g * streu, cy = y + g / 2 + (z() - 0.5) * g * streu * 0.7, r = g * (0.014 + z() * 0.01), hof = r * (2.4 + z() * 1.6);
    const p = umriss(z, cx, cy, hof, hof, 0.35, 16); pfad(c, p); c.fillStyle = 'rgba(190,182,168,0.85)'; c.fill(); // frischer Putz unter der Farbe
    c.fillStyle = 'rgba(120,96,78,0.7)'; pfad(c, umriss(z, cx, cy, hof * 0.6, hof * 0.6, 0.3, 12)); c.fill();
    c.strokeStyle = 'rgba(30,26,22,0.6)'; c.lineWidth = 1; for (let k = 0; k < 4; k++) { const w = z() * 6.28; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(w) * hof * 1.7, cy + Math.sin(w) * hof * 1.7); c.stroke(); }
    c.fillStyle = '#0d0b09'; c.beginPath(); c.arc(cx, cy, r, 0, 6.28); c.fill();
    c.fillStyle = 'rgba(0,0,0,0.28)'; c.beginPath(); c.arc(cx + r * 0.4, cy + r * 0.9, r * 1.3, 0, 6.28); c.fill();
  }
}

/** Riss in der Wand: Zickzack mit Ästen, dunkle Fuge und heller Grat */
function riss(c: C, z: Z, x: number, y: number, w: number, h: number) {
  const zweig = (x0: number, y0: number, l: number, dicke: number, tiefe: number) => {
    let px = x0, py = y0; const schritte = 14;
    for (let i = 0; i < schritte && py > y + 4; i++) {
      const nx = Math.max(x + 4, Math.min(x + w - 4, px + (z() - 0.5) * w * 0.16)), ny = py - l / schritte, d = dicke * (1 - i / schritte * 0.7);
      c.strokeStyle = 'rgba(220,212,198,0.5)'; c.lineWidth = d + 1.5; c.beginPath(); c.moveTo(px + 1, py + 1); c.lineTo(nx + 1, ny + 1); c.stroke();
      c.strokeStyle = 'rgba(18,14,10,0.9)'; c.lineWidth = d; c.beginPath(); c.moveTo(px, py); c.lineTo(nx, ny); c.stroke();
      if (tiefe > 0 && z() < 0.18) zweig(nx, ny, l * 0.35, d * 0.6, tiefe - 1);
      px = nx; py = ny;
    }
  };
  zweig(x + w * 0.5, y + h - 4, h * 0.95, 4, 2);
}

/** Mauerloch: Ecke oder Wandstück weggebrochen, dunkler Raum dahinter, Steine am Rand */
function mauerloch(c: C, z: Z, x: number, y: number, g: number) {
  const cx = x + g / 2, cy = y + g / 2, aussen = umriss(z, cx, cy, g * 0.46, g * 0.44, 0.22, 60), innen = umriss(z, cx, cy + g * 0.02, g * 0.3, g * 0.27, 0.35, 50);
  c.save(); pfad(c, aussen); c.clip(); mauerwerk(c, z, x, y, g, g, g * 0.1);
  for (let i = 0; i < 26; i++) { // ausgebrochene Steine: Lücken im Verband
    const xx = x + g * (0.1 + z() * 0.8), yy = y + g * (0.1 + z() * 0.8); c.fillStyle = 'rgba(28,22,18,0.8)'; c.fillRect(xx, yy, g * 0.08, g * 0.03);
  }
  c.restore();
  c.save(); c.strokeStyle = 'rgba(214,206,190,0.95)'; c.lineWidth = g * 0.012; pfad(c, aussen); c.stroke(); c.restore();
  pfad(c, innen); const rg = c.createRadialGradient(cx, cy, g * 0.05, cx, cy, g * 0.34); rg.addColorStop(0, '#070605'); rg.addColorStop(1, '#17120e'); c.fillStyle = rg; c.fill();
  c.save(); pfad(c, innen); c.clip(); c.fillStyle = 'rgba(60,46,32,0.6)'; c.fillRect(x, cy + g * 0.06, g, g * 0.02); // ein Deckenbalken
  c.translate(0, g * 0.03); c.strokeStyle = 'rgba(0,0,0,0.6)'; c.lineWidth = g * 0.04; pfad(c, innen); c.stroke(); c.restore();
}

/** Dachloch: verkohlt, mit Resten der Ziegelreihen am Rand */
function dachloch(c: C, z: Z, x: number, y: number, g: number) {
  const cx = x + g / 2, cy = y + g / 2, aussen = umriss(z, cx, cy, g * 0.47, g * 0.45, 0.2, 60), innen = umriss(z, cx, cy, g * 0.34, g * 0.32, 0.3, 50);
  c.save(); pfad(c, aussen); c.clip();
  for (let r = 0, yy = y; yy < y + g; r++, yy += g * 0.05) for (let xx = x - (r % 2) * g * 0.04; xx < x + g; xx += g * 0.08) { const t = z(); c.fillStyle = `rgb(${(60 + t * 50) | 0},${(34 + t * 20) | 0},${(26 + t * 12) | 0})`; c.fillRect(xx + 1, yy + 1, g * 0.08 - 2, g * 0.05 - 2); }
  const rg = c.createRadialGradient(cx, cy, g * 0.25, cx, cy, g * 0.5); rg.addColorStop(0, 'rgba(8,6,5,0.95)'); rg.addColorStop(1, 'rgba(8,6,5,0.1)'); c.fillStyle = rg; c.fillRect(x, y, g, g);
  c.restore();
  pfad(c, innen); c.fillStyle = '#050404'; c.fill();
  koernung(c, z, x, y, g, g, g * 3, '#1a1410', 0.2, 0.7, 3);
}

/** breiter Ruß, etwa unter einer Traufe über einem Dachloch */
function russ(c: C, z: Z, x: number, y: number, w: number, h: number) {
  for (let i = 0; i < 140; i++) {
    const t = z(), xx = x + w * (0.1 + z() * 0.8), yy = y + h * t, rr = h * (0.15 + z() * 0.25), a = 0.12 * (1 - t);
    const gr = c.createRadialGradient(xx, yy, 0, xx, yy, rr); gr.addColorStop(0, `rgba(10,8,6,${a})`); gr.addColorStop(1, 'rgba(10,8,6,0)'); c.fillStyle = gr; c.fillRect(xx - rr, yy - rr, rr * 2, rr * 2);
  }
}

let atlas: THREE.CanvasTexture | null = null;
/** einmal malen, danach geteilt; Malzeit am PC rund 40 ms */
export function schadenAtlas(handy: boolean): THREE.Texture {
  if (atlas) return atlas;
  const leinwand = document.createElement('canvas'); leinwand.width = BREITE; leinwand.height = HOEHE;
  const c = leinwand.getContext('2d')!, f = (n: Feldname) => FELD[n];
  let s = 1; const z = () => zufall(++s * 7919);
  { const [x, y, g] = f('loch'); brandloch(c, z(), x, y, g, true); }
  { const [x, y, g] = f('lochB'); brandloch(c, z(), x, y, g, false); }
  { const [x, y, w, h] = f('fahne'); fahne(c, z(), x, y, w, h); }
  { const [x, y, g] = f('scherbenA'); scherben(c, z(), x, y, g); }
  { const [x, y, g] = f('scherbenB'); scherben(c, z(), x, y, g); }
  { const [x, y, w, h] = f('vorhang'); vorhang(c, z(), x, y, w, h); }
  { const [x, y, w, h] = f('ablauf'); ablauf(c, z(), x, y, w, h); }
  { const [x, y, g] = f('putz'); abplatzung(c, z(), x, y, g, false, 4); }
  { const [x, y, g] = f('putzKlein'); abplatzung(c, z(), x, y, g, false, 2); }
  { const [x, y, g] = f('beton'); abplatzung(c, z(), x, y, g, true, 3); }
  { const [x, y, g] = f('schuesseA'); schuesse(c, z(), x, y, g, 9, 0.6); }
  { const [x, y, g] = f('schuesseB'); schuesse(c, z(), x, y, g, 16, 0.85); }
  { const [x, y, w, h] = f('riss'); riss(c, z(), x, y, w, h); }
  { const [x, y, g] = f('mauerloch'); mauerloch(c, z(), x, y, g); }
  { const [x, y, g] = f('dachloch'); dachloch(c, z(), x, y, g); }
  { const [x, y, w, h] = f('russ'); russ(c, z(), x, y, w, h); }
  atlas = new THREE.CanvasTexture(leinwand); atlas.colorSpace = THREE.SRGBColorSpace; atlas.anisotropy = handy ? 2 : 8;
  return atlas;
}
