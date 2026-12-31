/**
 * Rechnet ein Rezept ohne Browser in Zahlen um. Nur für rezepte.test.ts, das Spiel lädt diese Datei nie.
 *
 * jsdom kennt kein WebAudio. Damit trotzdem jeder Testlauf merkt, wenn jemand ein Rezept ändert und die
 * Aussteuerung vergisst, stehen Schwinger, Filter und Hülle hier nach der WebAudio-Norm noch einmal. Hall,
 * Richtung und Begrenzer fehlen; die gültigen Zahlen misst probe.ts am echten WebAudio.
 */
import { RATE } from '../../klang/messen';
import { laenge, zufallAus, type Bahn, type Rezept, type Schicht } from '../../klang/schicht';

/** Exponentielle Rampe zwischen den Stützpunkten, wie `fahre` im Pult. */
function gleiten(bahn: Bahn): (t: number) => number {
  let i = 0;
  return (t) => {
    while (i < bahn.length - 1 && bahn[i + 1]![0] <= t) i += 1;
    const a = bahn[i]!, b = bahn[i + 1];
    return !b || t <= a[0] ? a[1] : a[1] * (b[1] / a[1]) ** ((t - a[0]) / (b[0] - a[0]));
  };
}

/** Aufwärts gerade, abwärts exponentiell, wie `huelle` im Pult. */
function huelle(bahn: Bahn): (t: number) => number {
  let i = 0;
  return (t) => {
    while (i < bahn.length - 1 && bahn[i + 1]![0] <= t) i += 1;
    const a = bahn[i]!, b = bahn[i + 1];
    if (!b) return 0;
    const weg = (t - a[0]) / (b[0] - a[0]);
    return b[1] >= a[1] ? a[1] + (b[1] - a[1]) * weg : a[1] * (Math.max(0.001, b[1]) / a[1]) ** weg;
  };
}

function welle(art: Schicht['quelle'], phase: number): number {
  const p = phase - Math.floor(phase);
  switch (art) {
    case 'sine': return Math.sin(2 * Math.PI * p);
    case 'triangle': return p < 0.25 ? 4 * p : p < 0.75 ? 2 - 4 * p : 4 * p - 4;
    case 'square': return p < 0.5 ? 1 : -1;
    default: return p < 0.5 ? 2 * p : 2 * p - 2;
  }
}

function schicht(s: Schicht, aus: Float32Array, rauschen: () => number): void {
  if (s.quelle === 'aufnahme') throw new Error('Aufnahmen misst nur der Browser, siehe probe.ts');
  const n = Math.round(s.dauer * RATE);
  const ab = Math.round(s.ab * RATE);
  const hz = s.hoehe && gleiten(s.hoehe);
  const laut = huelle(s.huelle);
  const mitte = s.filter && gleiten(s.filter.bahn);
  let phase = 0, x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  let b0 = 1, b1 = 0, b2 = 0, a1 = 0, a2 = 0;
  for (let i = 0; i < n; i += 1) {
    const t = i / RATE;
    const x = s.quelle === 'rauschen' ? rauschen() * 2 - 1 : welle(s.quelle, phase);
    if (hz) phase += hz(t) / RATE;
    // WebAudio rechnet die Filterwerte auch nur blockweise genau; alle 32 Werte genügt.
    if (mitte && i % 32 === 0) {
      const w = (2 * Math.PI * mitte(t)) / RATE;
      const c = Math.cos(w);
      const { art, q } = s.filter!;
      // Bei Tief- und Hochpass ist Q laut Norm in dB angegeben, beim Bandpass nicht.
      const al = Math.sin(w) / (2 * (art === 'bandpass' ? q : 10 ** (q / 20)));
      const a0 = 1 + al;
      if (art === 'bandpass') { b0 = al / a0; b1 = 0; b2 = -al / a0; }
      else if (art === 'lowpass') { b0 = b2 = (1 - c) / 2 / a0; b1 = (1 - c) / a0; }
      else if (art === 'highpass') { b0 = b2 = (1 + c) / 2 / a0; b1 = -(1 + c) / a0; }
      else throw new Error(`Filter ${art} kennt rechnen.ts nicht`);
      a1 = (-2 * c) / a0; a2 = (1 - al) / a0;
    }
    const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    aus[ab + i]! += y * laut(t) * s.laut;
  }
}

/** Einkanalig, mit Nachlauf, damit auch kurze Klänge das Messfenster füllen. */
export function rechne(r: Rezept, verstaerkung: number, saat = 1): Float32Array {
  const aus = new Float32Array(Math.ceil((laenge(r) + 0.5) * RATE));
  const rauschen = zufallAus(saat);
  for (const s of r) schicht(s, aus, rauschen);
  return aus.map((w) => w * verstaerkung);
}
