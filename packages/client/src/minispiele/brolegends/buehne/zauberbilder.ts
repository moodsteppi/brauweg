/**
 * BroLegends, Bühne: die gemalten Bilder der Zauber (Tom, 08.12.2026: „dass die wirklich ihre eigenen Effekte
 * haben … Eisringe mit Schneeflocken“).
 *
 * Alles wird beim ersten Gebrauch auf eine Leinwand gezeichnet — keine Dateien, nichts zu laden. Die Bilder
 * sind weiß oder hell gehalten und werden beim Zeichnen eingefärbt; nur wo zwei Farben nötig sind (Flocke mit
 * blauem Rand, Flamme von Gelb nach Rot), steckt die Farbe im Bild. Der Boden ist hell (Eis): Darum haben die
 * hellen Zeichen einen dunkleren Rand, sonst sähe man sie nicht.
 */

import { CanvasTexture, SRGBColorSpace } from 'three';

import { effektUrl } from '../bilder';
import { feld } from './effektbilder';

export type Zauberbild =
  | 'weich'
  | 'flocke'
  | 'stern'
  | 'rauch'
  | 'flamme'
  | 'splitter'
  | 'tropfen'
  | 'note'
  | 'frostkreis'
  | 'runenkreis'
  | 'blitzkreis'
  | 'glutkreis'
  | 'wellen'
  | 'stossring'
  | 'hieb'
  | 'risse'
  | 'strudel'
  | 'kronenkreis'
  | Siegelbild
  | 'gemalt';

/**
 * Die gemalten Runensiegel (19.12.2026, Bogen `siegel` der Effektbilder): eins je Element, eins für Beschwörungen
 * und ein Stern. Anders als die gezeichneten Bilder bringen sie ihre Farbe mit — beim Zeichnen weiß lassen.
 */
export type Siegelbild = 'siegel-eis' | 'siegel-feuer' | 'siegel-blitz' | 'siegel-tier' | 'siegel-erde' | 'siegel-dunkel' | 'siegel-beschwoerung' | 'siegel-stern';
/** Was hier auf die Leinwand gezeichnet wird; der Rest kommt aus den Effektbildern. */
type Gezeichnet = Exclude<Zauberbild, Siegelbild | 'gemalt'>;

type Maler = (c: CanvasRenderingContext2D, s: number) => void;

/** Fester Zufall: Die Bilder sollen bei jedem Start gleich aussehen. */
function zufall(saat: number): () => number {
  let z = saat;
  return () => {
    z = (z * 1664525 + 1013904223) % 4294967296;
    return z / 4294967296;
  };
}

/** Eine Schneeflocke mit sechs Armen und Widerhaken, um die Mitte gezeichnet. */
function flocke(c: CanvasRenderingContext2D, x: number, y: number, r: number, dick: number, farbe: string): void {
  c.save();
  c.translate(x, y);
  c.strokeStyle = farbe;
  c.lineWidth = dick;
  c.lineCap = 'round';
  for (let i = 0; i < 6; i += 1) {
    c.rotate(Math.PI / 3);
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(0, -r);
    for (const t of [0.45, 0.72]) {
      const l = r * (t < 0.6 ? 0.34 : 0.22);
      c.moveTo(0, -r * t);
      c.lineTo(-l, -r * t - l);
      c.moveTo(0, -r * t);
      c.lineTo(l, -r * t - l);
    }
    c.stroke();
  }
  c.restore();
}

/** Ein gezackter Strahl von der Mitte nach außen, mit Ästen. */
function zacken(c: CanvasRenderingContext2D, z: () => number, winkel: number, lang: number, dick: number, tiefe: number): void {
  let x = 0;
  let y = 0;
  let w = winkel;
  const schritte = 5;
  for (let i = 0; i < schritte; i += 1) {
    w += (z() - 0.5) * 0.9;
    const nx = x + Math.cos(w) * (lang / schritte);
    const ny = y + Math.sin(w) * (lang / schritte);
    c.lineWidth = dick * (1 - i / (schritte + 1));
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(nx, ny);
    c.stroke();
    x = nx;
    y = ny;
    if (tiefe > 0 && z() < 0.5) {
      c.save();
      c.translate(x, y);
      zacken(c, z, w + (z() < 0.5 ? 0.8 : -0.8), lang * 0.4, dick * 0.6, tiefe - 1);
      c.restore();
    }
  }
}

const MALER: Record<Gezeichnet, Maler> = {
  weich: (c, s) => {
    const g = c.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.85)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, s, s);
  },
  flocke: (c, s) => {
    flocke(c, s / 2, s / 2, s * 0.42, s * 0.13, 'rgba(38,118,214,0.9)');
    flocke(c, s / 2, s / 2, s * 0.42, s * 0.055, '#ffffff');
  },
  stern: (c, s) => {
    const m = s / 2;
    const g = c.createRadialGradient(m, m, 0, m, m, m);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.25, 'rgba(255,255,255,0.5)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.beginPath();
    for (let i = 0; i < 8; i += 1) {
      const r = i % 2 === 0 ? m * 0.98 : m * 0.16;
      const w = (i / 8) * Math.PI * 2;
      c.lineTo(m + Math.cos(w) * r, m + Math.sin(w) * r);
    }
    c.closePath();
    c.fill();
  },
  rauch: (c, s) => {
    const z = zufall(7);
    for (let i = 0; i < 9; i += 1) {
      const x = s * (0.3 + z() * 0.4);
      const y = s * (0.3 + z() * 0.4);
      const r = s * (0.16 + z() * 0.14);
      const g = c.createRadialGradient(x, y - r * 0.2, 0, x, y, r);
      g.addColorStop(0, 'rgba(255,255,255,0.75)');
      g.addColorStop(0.6, 'rgba(214,230,244,0.45)');
      g.addColorStop(1, 'rgba(170,200,226,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, s, s);
    }
  },
  flamme: (c, s) => {
    const g = c.createLinearGradient(0, s, 0, 0);
    g.addColorStop(0, 'rgba(255,246,170,1)');
    g.addColorStop(0.3, 'rgba(255,176,46,0.95)');
    g.addColorStop(0.7, 'rgba(240,74,20,0.8)');
    g.addColorStop(1, 'rgba(150,20,10,0)');
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(s * 0.5, s * 0.02);
    c.bezierCurveTo(s * 0.62, s * 0.3, s * 0.9, s * 0.5, s * 0.82, s * 0.76);
    c.bezierCurveTo(s * 0.76, s * 0.96, s * 0.24, s * 0.96, s * 0.18, s * 0.76);
    c.bezierCurveTo(s * 0.1, s * 0.5, s * 0.42, s * 0.34, s * 0.5, s * 0.02);
    c.fill();
  },
  splitter: (c, s) => {
    const g = c.createLinearGradient(s * 0.3, 0, s * 0.7, s);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.5, '#bfe9ff');
    g.addColorStop(1, '#58b4f0');
    c.fillStyle = g;
    c.strokeStyle = 'rgba(24,96,180,0.95)';
    c.lineWidth = s * 0.05;
    c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(s * 0.5, s * 0.04);
    c.lineTo(s * 0.72, s * 0.42);
    c.lineTo(s * 0.56, s * 0.96);
    c.lineTo(s * 0.3, s * 0.5);
    c.closePath();
    c.fill();
    c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.9)';
    c.lineWidth = s * 0.025;
    c.beginPath();
    c.moveTo(s * 0.5, s * 0.1);
    c.lineTo(s * 0.52, s * 0.8);
    c.stroke();
  },
  tropfen: (c, s) => {
    const g = c.createRadialGradient(s * 0.42, s * 0.55, 0, s / 2, s * 0.6, s * 0.36);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.5, '#8fd4ff');
    g.addColorStop(1, '#1f78d8');
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(s * 0.5, s * 0.06);
    c.bezierCurveTo(s * 0.86, s * 0.5, s * 0.82, s * 0.94, s * 0.5, s * 0.94);
    c.bezierCurveTo(s * 0.18, s * 0.94, s * 0.14, s * 0.5, s * 0.5, s * 0.06);
    c.fill();
  },
  /** Ein Schallbogen: drei gebogene Striche, wie ein Ruf. */
  note: (c, s) => {
    c.lineCap = 'round';
    for (let i = 0; i < 3; i += 1) {
      c.strokeStyle = `rgba(255,255,255,${1 - i * 0.25})`;
      c.lineWidth = s * (0.09 - i * 0.015);
      c.beginPath();
      c.arc(s * 0.5, s * 0.92, s * (0.26 + i * 0.26), -Math.PI * 0.8, -Math.PI * 0.2);
      c.stroke();
    }
  },
  /** Der Eisring: ein Kranz aus Eiszacken, darin sechs Schneeflocken und eine große in der Mitte. */
  frostkreis: (c, s) => {
    const m = s / 2;
    const z = zufall(3);
    c.translate(m, m);
    const g = c.createRadialGradient(0, 0, m * 0.2, 0, 0, m);
    g.addColorStop(0, 'rgba(120,200,255,0)');
    g.addColorStop(0.7, 'rgba(120,200,255,0.3)');
    g.addColorStop(0.9, 'rgba(200,236,255,0.55)');
    g.addColorStop(1, 'rgba(200,236,255,0)');
    c.fillStyle = g;
    c.beginPath();
    c.arc(0, 0, m, 0, Math.PI * 2);
    c.fill();
    // Zackenkranz
    c.fillStyle = 'rgba(255,255,255,0.95)';
    c.strokeStyle = 'rgba(30,110,210,0.9)';
    c.lineWidth = s * 0.008;
    for (let i = 0; i < 36; i += 1) {
      const w = (i / 36) * Math.PI * 2;
      const hoch = m * (0.1 + z() * 0.12);
      c.save();
      c.rotate(w);
      c.beginPath();
      c.moveTo(-m * 0.045, -m * 0.8);
      c.lineTo(0, -m * 0.8 - hoch);
      c.lineTo(m * 0.045, -m * 0.8);
      c.closePath();
      c.fill();
      c.stroke();
      c.restore();
    }
    c.strokeStyle = 'rgba(30,110,210,0.85)';
    c.lineWidth = s * 0.022;
    c.beginPath();
    c.arc(0, 0, m * 0.8, 0, Math.PI * 2);
    c.stroke();
    c.strokeStyle = '#ffffff';
    c.lineWidth = s * 0.01;
    c.beginPath();
    c.arc(0, 0, m * 0.8, 0, Math.PI * 2);
    c.stroke();
    c.beginPath();
    c.arc(0, 0, m * 0.62, 0, Math.PI * 2);
    c.stroke();
    for (let i = 0; i < 6; i += 1) {
      const w = (i / 6) * Math.PI * 2 + 0.26;
      const x = Math.cos(w) * m * 0.46;
      const y = Math.sin(w) * m * 0.46;
      flocke(c, x, y, m * 0.13, s * 0.022, 'rgba(30,110,210,0.9)');
      flocke(c, x, y, m * 0.13, s * 0.009, '#ffffff');
    }
    flocke(c, 0, 0, m * 0.26, s * 0.03, 'rgba(30,110,210,0.9)');
    flocke(c, 0, 0, m * 0.26, s * 0.012, '#ffffff');
  },
  /** Der Zauberkreis: zwei Ringe, Striche wie auf einem Zifferblatt, ein Sechsstern. */
  runenkreis: (c, s) => {
    const m = s / 2;
    c.translate(m, m);
    const male = (farbe: string, dick: number): void => {
      c.strokeStyle = farbe;
      c.lineWidth = dick;
      c.beginPath();
      c.arc(0, 0, m * 0.94, 0, Math.PI * 2);
      c.stroke();
      c.beginPath();
      c.arc(0, 0, m * 0.76, 0, Math.PI * 2);
      c.stroke();
      for (let i = 0; i < 24; i += 1) {
        const w = (i / 24) * Math.PI * 2;
        const innen = i % 2 === 0 ? 0.78 : 0.84;
        c.beginPath();
        c.moveTo(Math.cos(w) * m * innen, Math.sin(w) * m * innen);
        c.lineTo(Math.cos(w) * m * 0.92, Math.sin(w) * m * 0.92);
        c.stroke();
      }
      for (const dreh of [0, Math.PI]) {
        c.beginPath();
        for (let i = 0; i < 3; i += 1) {
          const w = dreh + (i / 3) * Math.PI * 2 - Math.PI / 2;
          c.lineTo(Math.cos(w) * m * 0.74, Math.sin(w) * m * 0.74);
        }
        c.closePath();
        c.stroke();
      }
      c.beginPath();
      c.arc(0, 0, m * 0.36, 0, Math.PI * 2);
      c.stroke();
    };
    male('rgba(20,30,60,0.55)', s * 0.03);
    male('#ffffff', s * 0.014);
  },
  /** Blitzspuren am Boden: gezackte Äste von der Mitte nach außen. */
  blitzkreis: (c, s) => {
    const m = s / 2;
    const male = (farbe: string, dick: number, saat: number): void => {
      const z = zufall(saat);
      c.save();
      c.translate(m, m);
      c.strokeStyle = farbe;
      c.lineCap = 'round';
      for (let i = 0; i < 7; i += 1) zacken(c, z, (i / 7) * Math.PI * 2 + z() * 0.4, m * 0.92, dick, 2);
      c.restore();
    };
    male('rgba(60,40,150,0.7)', s * 0.045, 11);
    male('#ffffff', s * 0.02, 11);
    const g = c.createRadialGradient(m, m, 0, m, m, m * 0.3);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, s, s);
  },
  /** Glut am Boden: dunkle Kruste, darin glühende Risse. */
  glutkreis: (c, s) => {
    const m = s / 2;
    const g = c.createRadialGradient(m, m, 0, m, m, m);
    g.addColorStop(0, 'rgba(255,150,30,0.85)');
    g.addColorStop(0.55, 'rgba(210,60,14,0.8)');
    g.addColorStop(0.85, 'rgba(70,18,8,0.75)');
    g.addColorStop(1, 'rgba(40,10,6,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, s, s);
    const z = zufall(5);
    c.save();
    c.translate(m, m);
    c.lineCap = 'round';
    c.strokeStyle = 'rgba(255,236,140,0.95)';
    for (let i = 0; i < 9; i += 1) zacken(c, z, (i / 9) * Math.PI * 2, m * 0.85, s * 0.016, 1);
    c.restore();
    c.strokeStyle = 'rgba(255,214,90,0.95)';
    c.lineWidth = s * 0.02;
    c.beginPath();
    c.arc(m, m, m * 0.9, 0, Math.PI * 2);
    c.stroke();
  },
  /** Schallwellen: gebrochene Bögen um die Mitte. */
  wellen: (c, s) => {
    const m = s / 2;
    const z = zufall(9);
    c.translate(m, m);
    c.lineCap = 'round';
    for (let k = 0; k < 4; k += 1) {
      const r = m * (0.3 + k * 0.21);
      for (let i = 0; i < 5; i += 1) {
        const a = (i / 5) * Math.PI * 2 + z() * 0.6 + k;
        const lang = 0.5 + z() * 0.5;
        c.strokeStyle = 'rgba(30,10,60,0.5)';
        c.lineWidth = s * 0.034;
        c.beginPath();
        c.arc(0, 0, r, a, a + lang);
        c.stroke();
        c.strokeStyle = '#ffffff';
        c.lineWidth = s * 0.016;
        c.beginPath();
        c.arc(0, 0, r, a, a + lang);
        c.stroke();
      }
    }
  },
  /** Ein Stoßring: außen hart, nach innen weich auslaufend. */
  stossring: (c, s) => {
    const m = s / 2;
    const g = c.createRadialGradient(m, m, m * 0.5, m, m, m);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.8, 'rgba(255,255,255,0.55)');
    g.addColorStop(0.93, 'rgba(255,255,255,1)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, s, s);
  },
  /** Der Hieb: eine Sichel, vorn hell und dick, hinten dünn auslaufend. */
  hieb: (c, s) => {
    const m = s / 2;
    c.translate(m, m);
    for (let i = 0; i < 60; i += 1) {
      const t = i / 60;
      const w = t * Math.PI * 1.25;
      c.strokeStyle = `rgba(255,255,255,${t * t})`;
      c.lineWidth = s * (0.02 + t * 0.16);
      c.beginPath();
      c.arc(0, 0, m * (0.86 - t * 0.08), w, w + 0.06);
      c.stroke();
    }
  },
  /** Risse im Eis nach einem Einschlag. */
  risse: (c, s) => {
    const m = s / 2;
    const z = zufall(21);
    c.translate(m, m);
    c.lineCap = 'round';
    c.strokeStyle = 'rgba(16,60,110,0.85)';
    for (let i = 0; i < 11; i += 1) zacken(c, z, (i / 11) * Math.PI * 2 + z() * 0.3, m * (0.6 + z() * 0.36), s * 0.022, 2);
    c.strokeStyle = 'rgba(16,60,110,0.6)';
    c.lineWidth = s * 0.012;
    for (const r of [0.3, 0.58]) {
      for (let i = 0; i < 6; i += 1) {
        const a = z() * Math.PI * 2;
        c.beginPath();
        c.arc(0, 0, m * r, a, a + 0.5 + z() * 0.5);
        c.stroke();
      }
    }
  },
  /** Ein Strudel: Spiralarme, die sich zur Mitte drehen. */
  strudel: (c, s) => {
    const m = s / 2;
    c.translate(m, m);
    c.lineCap = 'round';
    for (let arm = 0; arm < 5; arm += 1) {
      for (let i = 0; i < 40; i += 1) {
        const t = i / 40;
        const w = (arm / 5) * Math.PI * 2 + t * 2.6;
        const r = m * (0.12 + t * 0.82);
        c.strokeStyle = `rgba(255,255,255,${0.9 * (1 - t) + 0.1})`;
        c.lineWidth = s * (0.012 + (1 - t) * 0.03);
        c.beginPath();
        c.arc(0, 0, r, w, w + 0.12);
        c.stroke();
      }
    }
  },
  /** Der Kaiserkreis: ein Strahlenkranz mit Kronenzacken. */
  kronenkreis: (c, s) => {
    const m = s / 2;
    c.translate(m, m);
    const male = (farbe: string, dick: number): void => {
      c.strokeStyle = farbe;
      c.lineWidth = dick;
      c.lineJoin = 'round';
      c.beginPath();
      c.arc(0, 0, m * 0.6, 0, Math.PI * 2);
      c.stroke();
      c.beginPath();
      for (let i = 0; i <= 24; i += 1) {
        const w = (i / 24) * Math.PI * 2;
        const r = i % 2 === 0 ? m * 0.95 : m * 0.68;
        c.lineTo(Math.cos(w) * r, Math.sin(w) * r);
      }
      c.closePath();
      c.stroke();
      for (let i = 0; i < 12; i += 1) {
        const w = (i / 12) * Math.PI * 2;
        c.beginPath();
        c.moveTo(Math.cos(w) * m * 0.2, Math.sin(w) * m * 0.2);
        c.lineTo(Math.cos(w) * m * 0.56, Math.sin(w) * m * 0.56);
        c.stroke();
      }
    };
    male('rgba(110,60,0,0.6)', s * 0.034);
    male('#ffffff', s * 0.016);
  },
};

const GROESSE: Partial<Record<Zauberbild, number>> = { weich: 64, stern: 64, flocke: 96, splitter: 96, tropfen: 64, flamme: 96, rauch: 128, note: 96, gemalt: 1024 };
const lager = new Map<Zauberbild, CanvasTexture>();

/** Schwarz bis zu dieser Helligkeit (0–255) gilt als Grund: Die Bögen sind nicht überall ganz schwarz. */
const GRUND = 20;

/**
 * Ein Effektbild auf die Leinwand holen, sobald es geladen ist: den ganzen Bogen oder eins seiner Felder. Die
 * Bögen `funken` und `siegel` sind auf Schwarz gemalt; hier wird die Helligkeit zur Deckkraft und die Farbe auf
 * volle Helligkeit gezogen, damit das Bild auf dem hellen Eis nicht grau steht. Bis das Bild da ist, bleibt die
 * Leinwand leer — das Teilchen oder Zeichen ist so lange unsichtbar.
 */
function ladeGemalt(t: CanvasTexture, leinwand: HTMLCanvasElement, bogen: 'funken' | 'siegel', name: string | null): void {
  const url = effektUrl(bogen);
  if (!url || typeof Image === 'undefined') return;
  const bild = new Image();
  bild.onload = () => {
    const c = leinwand.getContext('2d', { willReadFrequently: true });
    if (!c) return;
    const s = leinwand.width;
    const f = name ? feld(bogen, name) : null;
    if (f) c.drawImage(bild, f.u * bild.width, (1 - f.v - f.kante) * bild.height, f.kante * bild.width, f.kante * bild.height, 0, 0, s, s);
    else c.drawImage(bild, 0, 0, s, s);
    const daten = c.getImageData(0, 0, s, s);
    const p = daten.data;
    for (let i = 0; i < p.length; i += 4) {
      const hell = Math.max(p[i]!, p[i + 1]!, p[i + 2]!);
      if (hell > GRUND) {
        const k = 255 / hell;
        p[i] = p[i]! * k;
        p[i + 1] = p[i + 1]! * k;
        p[i + 2] = p[i + 2]! * k;
      }
      p[i + 3] = Math.max(0, ((hell - GRUND) * 255) / (255 - GRUND));
    }
    c.putImageData(daten, 0, 0);
    t.needsUpdate = true;
  };
  bild.src = url;
}

/** Das Bild als Textur; beim ersten Mal gemalt (oder aus den Effektbildern geholt), danach aus dem Lager. */
export function zauberbild(name: Zauberbild): CanvasTexture {
  let t = lager.get(name);
  if (t) return t;
  const gemalt = name === 'gemalt' ? (['funken', null] as const) : name.startsWith('siegel-') ? (['siegel', name.slice(7)] as const) : null;
  const s = GROESSE[name] ?? (gemalt ? 512 : 256);
  const leinwand = document.createElement('canvas');
  leinwand.width = s;
  leinwand.height = s;
  if (!gemalt) {
    const c = leinwand.getContext('2d');
    if (c) MALER[name as Gezeichnet](c, s);
  }
  t = new CanvasTexture(leinwand);
  t.colorSpace = SRGBColorSpace;
  lager.set(name, t);
  if (gemalt) ladeGemalt(t, leinwand, gemalt[0], gemalt[1]);
  return t;
}
