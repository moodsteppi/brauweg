/**
 * Wo die Kamera steht. Reine Rechnung ohne three.js; szene.ts überträgt das Ergebnis.
 *
 * Mensch: dicht hinter der Figur, Blick aus dem Haus heraus zum Alien (+z). Die Blickrichtung bleibt
 * waagerecht und das Bildfenster wird nach oben geschoben: So stehen Wände senkrecht, das Alien ragt
 * über die Vorderwand, und die Nahebene liegt genau parallel zur Rückwand. Steht die Figur an der
 * Rückwand, wandert die Kamera durch sie hindurch, und die Nahebene schneidet die Wand weg.
 *
 * Alien: von vorn oben ins Haus. Der eigene Kopf liegt vor der Nahebene und stört nicht.
 */
import { HAUS, klemme } from '@brauweg/schuhkarton-kern/haus';
import type { Aufenthalt, Punkt, Punkt3, Zimmer } from '@brauweg/schuhkarton-kern/typen';

export interface Kameralage {
  ort: Punkt3;
  /** Drehung um die Hochachse; 0 schaut nach +z. */
  gier: number;
  /** Neigung in Bogenmaß, negativ schaut nach unten. */
  neigung: number;
  /** Senkrechter Öffnungswinkel in Grad. */
  oeffnung: number;
  /** Bildfenster nach oben geschoben, in Bildhöhen. */
  hebung: number;
  nah: number;
}

const HINTER = { haus: 3.1, tisch: 5.5 } as const;
const UEBER = { haus: 1.55, tisch: 3 } as const;
/** Oberer und unterer Bildrand als Steigung: unten gerade noch die Füße, oben das Gesicht des Alien. */
const RAND = { haus: { oben: 0.74, unten: 0.52 }, tisch: { oben: 0.55, unten: 0.62 } } as const;

/** `gier` ist im Haus 0; auf dem Tisch schaut die Kamera vom Haus weg zur Kante. */
export function menschKamera(f: Punkt3 & { ort: Aufenthalt }, zimmer: Zimmer, gier: number): Kameralage {
  const art = f.ort === 'haus' ? 'haus' : 'tisch';
  const d = HINTER[art];
  const x = f.x - Math.sin(gier) * d, z = f.z - Math.cos(gier) * d;
  const { oben, unten } = RAND[art];
  let nah = d - 0.8;
  let ortX = x;
  if (art === 'haus') {
    // Nicht in die Seitenwand hinein: Dort sähe man die Wand von innen statt das Zimmer.
    ortX = klemme(x, 0.7, zimmer * HAUS.zimmerBreite - 0.7);
    if (z < 0) nah = Math.max(nah, -z + 0.06);
  }
  return {
    ort: { x: ortX, y: f.y + (art === 'haus' ? HAUS.boden : 0) + UEBER[art], z },
    gier, neigung: 0,
    oeffnung: (2 * Math.atan((oben + unten) / 2) * 180) / Math.PI,
    hebung: (oben - unten) / 2 / (oben + unten),
    nah: Math.max(0.1, nah),
  };
}

/** Wohin die Menschen-Kamera auf dem Tisch schauen will. */
export const gierAufTisch = (f: Punkt, zimmer: Zimmer): number =>
  Math.atan2(f.x - (zimmer * HAUS.zimmerBreite) / 2, f.z - HAUS.tiefe / 2);

const ALIEN_OEFFNUNG = 36;
const ALIEN_NEIGUNG = 0.98;

/** `seiten` ist Breite durch Höhe des Bildes. */
export function alienKamera(zimmer: Zimmer, drehung: number, seiten: number): Kameralage {
  const halb = Math.tan((ALIEN_OEFFNUNG * Math.PI) / 360);
  const breite = (zimmer * HAUS.zimmerBreite) / 2 + 0.8;
  const quer = Math.abs(Math.cos(drehung)) * breite + Math.abs(Math.sin(drehung)) * (HAUS.tiefe / 2 + 0.8);
  const laengs = Math.abs(Math.sin(drehung)) * breite + Math.abs(Math.cos(drehung)) * (HAUS.tiefe / 2 + 0.8);
  const hoch = laengs * Math.sin(ALIEN_NEIGUNG) + (HAUS.wandHoehe / 2) * Math.cos(ALIEN_NEIGUNG);
  // Die vordere Hauskante liegt näher an der Kamera als die Mitte und braucht deshalb mehr Platz.
  const d = Math.max(quer / (halb * seiten), hoch / halb) + laengs * Math.cos(ALIEN_NEIGUNG);
  const mitte = { x: (zimmer * HAUS.zimmerBreite) / 2, z: HAUS.tiefe / 2 };
  const weg = Math.cos(ALIEN_NEIGUNG) * d;
  return {
    ort: { x: mitte.x + Math.sin(drehung) * weg, y: 1 + Math.sin(ALIEN_NEIGUNG) * d, z: mitte.z + Math.cos(drehung) * weg },
    gier: drehung + Math.PI, neigung: -ALIEN_NEIGUNG, oeffnung: ALIEN_OEFFNUNG, hebung: 0,
    nah: Math.max(1, d - laengs - 3.5),
  };
}

/** Daumen oder Tasten in Weltachsen. Bei Blick nach +z liegt rechts bei −x. */
export function stickZuWelt(rechts: number, vor: number, gier: number): Punkt {
  const l = Math.max(1, Math.hypot(rechts, vor));
  const s = Math.sin(gier), c = Math.cos(gier);
  return { x: (vor * s - rechts * c) / l, z: (vor * c + rechts * s) / l };
}
