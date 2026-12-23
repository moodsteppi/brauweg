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
import { grundflaeche, HAUS, klemme, streckeTrifft } from '@brauweg/schuhkarton-kern/haus';
import type { Aufenthalt, Moebel, Punkt, Punkt3, Zimmer } from '@brauweg/schuhkarton-kern/typen';
import { MOEBEL } from '@brauweg/schuhkarton-kern/werte';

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

/** So weit ragen Fensterbrett und Fußleiste der Rückwand ins Zimmer. Schnitte die Nahebene knapper, schwebte ein Rest davon vor den Figuren. */
export const RUECKWAND = 0.085;

const HINTER = { haus: 3.1, tisch: 5.5 } as const;
const UEBER = { haus: 1.55, tisch: 3 } as const;
/** Oberer und unterer Bildrand als Steigung: unten gerade noch die Füße, oben das Gesicht des Alien. */
const RAND = { haus: { oben: 0.74, unten: 0.57 }, tisch: { oben: 0.55, unten: 0.62 } } as const;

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
    if (z < 0) nah = Math.max(nah, -z + RUECKWAND);
  }
  return {
    ort: { x: ortX, y: f.y + (art === 'haus' ? HAUS.boden : 0) + UEBER[art], z },
    gier, neigung: 0,
    oeffnung: (2 * Math.atan((oben + unten) / 2) * 180) / Math.PI,
    hebung: (oben - unten) / 2 / (oben + unten),
    nah: Math.max(0.1, nah),
  };
}

/**
 * Steht dieses Möbel zwischen der Kamera und der eigenen Figur und ist es hoch genug, um das Bild zu
 * füllen? Wer dicht vor dem Schrank stand, sah sonst nur dessen Rückseite. Weiter hinten braucht es
 * nichts: Was mehr als 0,8 hinter der Figur steht, schneidet die Nahebene ohnehin weg.
 */
export function verstelltBlick(figur: Punkt, m: Pick<Moebel, 'art' | 'x' | 'z' | 'y' | 'viertel'>): boolean {
  if (m.y + MOEBEL[m.art].h < 1) return false;
  if (figur.z <= m.z) return false;
  const r = grundflaeche(m);
  return streckeTrifft({ x: figur.x, z: figur.z - 0.9 }, figur, { ...r, b: r.b + 0.7 });
}

/** Wohin die Menschen-Kamera auf dem Tisch schauen will. */
export const gierAufTisch = (f: Punkt, zimmer: Zimmer): number =>
  Math.atan2(f.x - (zimmer * HAUS.zimmerBreite) / 2, f.z - HAUS.tiefe / 2);

const ALIEN_OEFFNUNG = 36;
const ALIEN_NEIGUNG = 0.98;
/** Höhe, auf die die Alien-Kamera zielt, und Luft rund ums Haus. */
const ALIEN_ZIEL = 1;
const ALIEN_LUFT = 0.35;

/** `seiten` ist Breite durch Höhe des Bildes. */
export function alienKamera(zimmer: Zimmer, drehung: number, seiten: number): Kameralage {
  const halb = Math.tan((ALIEN_OEFFNUNG * Math.PI) / 360);
  const breite = (zimmer * HAUS.zimmerBreite) / 2 + ALIEN_LUFT, tief = HAUS.tiefe / 2 + ALIEN_LUFT;
  const sinN = Math.sin(ALIEN_NEIGUNG), cosN = Math.cos(ALIEN_NEIGUNG);
  // So nah wie möglich, aber jede Ecke des Kartons bleibt im Bild, auch die Oberkanten der Wände.
  let d = 0;
  for (const x of [-breite, breite]) for (const z of [-tief, tief]) for (const y of [-ALIEN_ZIEL, HAUS.boden + HAUS.wandHoehe + 0.1 - ALIEN_ZIEL]) {
    const quer = x * Math.cos(drehung) - z * Math.sin(drehung);
    const zurKamera = x * Math.sin(drehung) + z * Math.cos(drehung);
    const naeher = zurKamera * cosN + y * sinN;
    d = Math.max(d, naeher + Math.abs(quer) / (halb * seiten), naeher + Math.abs(y * cosN - zurKamera * sinN) / halb);
  }
  const laengs = Math.abs(Math.sin(drehung)) * breite + Math.abs(Math.cos(drehung)) * tief;
  const mitte = { x: (zimmer * HAUS.zimmerBreite) / 2, z: HAUS.tiefe / 2 };
  const weg = cosN * d;
  return {
    ort: { x: mitte.x + Math.sin(drehung) * weg, y: ALIEN_ZIEL + sinN * d, z: mitte.z + Math.cos(drehung) * weg },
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
