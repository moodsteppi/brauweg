/**
 * Die Liane an der Seite der Badewanne: eine Treppe aus großen Blättern, abwechselnd links und rechts. Man springt hinein, das Blatt gibt nach, und wer genau dann
 * drückt, wenn es unten umkehrt, den schleudert es auf das nächste. Oben wirft einen das letzte auf den Wannenrand.
 *
 * Die Feder ist eine gedämpfte Schwingung, der Flug eine Wurfparabel mit derselben Schwerkraft wie jeder Sprung (MENSCH.schwerkraft). Was hier herauskommt, zeichnet der Client
 * unverändert: Das Blatt hängt genau so tief, wie die Füße stehen. Deshalb schwebt keiner darüber und steckt keiner darin.
 *
 * Reine Rechnung wie alles in bewegung.ts, von dort gerufen; Server und Gerät rechnen dasselbe. Zahlen: BLATT in werte.ts.
 */
import { WANNE } from './badezimmer.js';
import { RANKEN } from './badmoebel.js';
import type { Vorfall } from './bewegung.js';
import type { Blattsprung, Lauffigur, Punkt, Punkt3 } from './typen.js';
import { BLATT, KLETTERN, MENSCH } from './werte.js';

const EPS = 1e-6, G = MENSCH.schwerkraft;
const rund = (v: number): number => Math.round(v * 1e4) / 1e4;

/** Hier wächst die Liane die Wanne hinauf. `seite`: -1 zur Front hin, 1 zur Wand hin. */
export const LIANE = { x: WANNE.x1 + 0.16, z: RANKEN[1].aussen.z } as const;
/** `x`, `y`, `z`: Hier stehen die Füße, solange niemand das Blatt belastet. */
export interface Lianenblatt extends Punkt3 { nr: number; seite: -1 | 1 }
/** Je zwei liegen nah an der Wanne und je zwei weiter außen: So hängt über keinem Kopf gleich das übernächste. */
export const BLAETTER: readonly Lianenblatt[] = Array.from({ length: BLATT.anzahl }, (_, nr) => {
  const seite = nr % 2 ? 1 : -1;
  return { nr, seite, x: WANNE.x1 + (nr % 4 < 2 ? BLATT.nah : BLATT.fern), y: rund(BLATT.erstes + nr * BLATT.stufe), z: LIANE.z + seite * BLATT.seite };
});
/** Dorthin wirft einen das letzte Blatt: mitten auf den Rand. */
export const LIANENZIEL: Punkt3 = { x: WANNE.x1 - 0.5, y: WANNE.rand, z: LIANE.z };
/** Blatt mit dieser Nummer; nach dem letzten kommt der Rand. */
export const blattziel = (nr: number): Punkt3 => BLAETTER[nr] ?? LIANENZIEL;

// ---------------------------------------------------------------- Die Feder

/** So schnell schwingt es (Bogenmaß je Sekunde). Wer mehrmals hintereinander trifft, kommt mit mehr Wucht an, und das Blatt wird straffer. */
export const federtempo = (folge: number): number => BLATT.feder.schnell * (1 + BLATT.feder.straffer * Math.min(folge, BLATT.feder.folge));
type Schwung = Pick<Blattsprung, 'wucht' | 'schnell'>;
/** So weit (m) hängt es `t` Sekunden nach der Landung unter seiner Ruhelage. Am Ende bleibt, was das Gewicht ausmacht. */
export const blattTief = ({ wucht, schnell }: Schwung, t: number): number => BLATT.feder.sack + Math.exp(-BLATT.feder.daempft * t) * (wucht * Math.sin(schnell * t) - BLATT.feder.sack * Math.cos(schnell * t));
/** Wann es zum ersten Mal ganz unten ist und umkehrt: dort, wo `blattTief` nicht mehr wächst. */
export const umkehr = ({ wucht: a, schnell: w }: Schwung): number => { const { daempft: d, sack: s } = BLATT.feder; return Math.atan2(s * d + a * w, a * d - s * w) / w; };

/** Was ein Druck so viele Sekunden nach der Landung wert ist. `ruht`: Das Blatt steht fast still, da holt man neu Schwung. */
export type Blattdruck = 'zaehltNicht' | 'frueh' | 'gut' | 'genau' | 'spaet' | 'ruht';
export function blattdruck(b: Schwung, t: number): Blattdruck {
  const u = umkehr(b);
  if (t < BLATT.pause - EPS) return 'zaehltNicht';
  if (Math.abs(t - u) <= BLATT.fenster.genau + EPS) return 'genau';
  if (t < u * BLATT.fenster.von - EPS) return 'frueh';
  if (t <= u * BLATT.fenster.bis + EPS) return 'gut';
  return t <= u * BLATT.fenster.bis + BLATT.fenster.spaet + EPS ? 'spaet' : 'ruht';
}

// ---------------------------------------------------------------- Der Flug

/** Im hohen Bogen von hier dorthin: `ueber` Meter über das Ziel hinaus. */
function bogen(von: Punkt3, nach: Punkt3, ueber: number): { hoch: number; dauer: number } {
  const gipfel = Math.max(von.y, nach.y) + ueber, hoch = Math.sqrt(2 * G * (gipfel - von.y));
  return { hoch, dauer: hoch / G + Math.sqrt((2 * (gipfel - nach.y)) / G) };
}
/** Je mehr Treffer hintereinander, desto höher. */
const schwungbogen = (folge: number): number => BLATT.bogen.gut + BLATT.bogen.mehr * Math.min(Math.max(0, folge - 1), BLATT.feder.folge);
/** Hebt ab: zu `nr`, von dort, wo sie gerade ist. */
function fliege(f: Lauffigur, b: Blattsprung, nr: number, ueber: number, lage: 'fliegt' | 'rutscht', seit: number): void {
  Object.assign(b, { nr, lage, seit, von: { x: f.x, y: f.y, z: f.z }, hin: null, ...bogen(f, blattziel(nr), ueber) });
}
/** Das Blatt schnellt mit ihr hinauf. Oben ist es gerade so schnell, wie der Sprung beginnt: Deshalb geht das eine ohne Ruck in das andere über. */
function schnelle(b: Blattsprung, seit: number): void {
  const unten = blattTief(b, b.seit - seit), hier = BLAETTER[b.nr]!;
  Object.assign(b, { lage: 'schnellt', seit, wucht: unten, dauer: (Math.max(0.02, unten) * Math.PI) / 2 / bogen(hier, blattziel(b.hin!), b.ueber).hoch });
}
/** Mit den Füßen voran im Blatt: `tempo` m/s abwärts. */
function lande(b: Blattsprung, nr: number, tempo: number, seit: number): void {
  const schnell = federtempo(b.folge);
  Object.assign(b, { nr, lage: 'federt', seit, schnell, wucht: rund((BLATT.feder.nimmt * tempo) / schnell), hin: null, dauer: 0, hoch: 0 });
}
const neu = (): Blattsprung => ({ nr: 0, lage: 'federt', seit: 0, wucht: 0, schnell: federtempo(0), dauer: 0, hoch: 0, ueber: 0, von: { x: 0, y: 0, z: 0 }, hin: null, folge: 0, patzer: 0, daneben: 0, spaet: false });

/** Springt sie hier vom Boden ab, dann ins unterste Blatt? Nur wer hin will oder stillsteht; wer daran vorbeiläuft, springt wie überall. */
export function springtInsBlatt(f: Lauffigur, lenkung: Punkt): boolean {
  const b = BLAETTER[0]!, dx = b.x - f.x, dz = b.z - f.z, d = Math.hypot(dx, dz), l = Math.hypot(lenkung.x, lenkung.z);
  return Math.abs(f.y) < MENSCH.stufe && d <= BLATT.ansprung && (l === 0 || d < BLATT.halb || (dx * lenkung.x + dz * lenkung.z) / (d * l) >= KLETTERN.gerade);
}
export function beginneBlattsprung(f: Lauffigur): Blattsprung {
  const b = neu();
  fliege(f, b, 0, BLATT.bogen.hinein, 'fliegt', 0);
  return b;
}
/** Fällt sie gerade von oben durch ein Blatt? Es fängt jeden auf, außer er ist eben erst abgesprungen (`kanteBis`) oder wurde geworfen. */
export function faengtBlatt(f: Lauffigur, vorherY: number): Blattsprung | null {
  if (f.amBoden || f.vy >= 0 || f.kanteBis < 0 || f.liegt > 0) return null;
  const hier = BLAETTER.find((b) => vorherY >= b.y && f.y < b.y && Math.hypot(b.x - f.x, b.z - f.z) < BLATT.halb);
  if (!hier) return null;
  const b = neu();
  lande(b, hier.nr, Math.min(-f.vy, BLATT.fangtempo), 0);
  return b;
}

// ---------------------------------------------------------------- Ein Takt

/** `oben`: auf dem Wannenrand. `ab`: abgesprungen. `rutscht`: vom untersten Blatt auf den Boden. */
export type Blattende = 'oben' | 'ab' | 'rutscht';

export function federe(f: Lauffigur, b: Blattsprung, lenkung: Punkt, drueckt: boolean, dt: number, vorfaelle: Vorfall[]): Blattende | null {
  const melde = (was: Extract<Vorfall, { art: 'blatt' }>['was'], genau = false): void => { vorfaelle.push({ art: 'blatt', was, nr: b.nr, folge: b.folge, genau }); };
  b.seit = rund(b.seit + dt);
  if (b.lage === 'federt') {
    // Von der Liane weg heißt hinunter, wie an jeder Wand (KLETTERN.weg). Wer schon gedrückt hat, fliegt noch mit.
    if (b.hin === null && lenkung.x > KLETTERN.weg && b.seit >= BLATT.pause) return 'ab';
    let seitUmkehr = b.seit - umkehr(b);
    if (drueckt && b.hin === null) {
      const wie = blattdruck(b, b.seit);
      if (wie === 'gut' || wie === 'genau') {
        b.folge++; b.daneben = 0;
        b.ueber = schwungbogen(b.folge);
        b.hin = Math.min(BLATT.anzahl, b.nr + (wie === 'genau' ? 2 : 1));
        seitUmkehr = Math.min(0, seitUmkehr);
        melde('schnellt', wie === 'genau');
      } else if (wie !== 'zaehltNicht') {
        const ruht = wie === 'ruht';
        b.folge = 0;
        if (!ruht) { b.patzer++; b.daneben++; b.spaet = wie === 'spaet'; }
        if (b.daneben >= BLATT.daneben) {
          b.daneben = 0;
          melde('rutscht');
          if (b.nr === 0) return 'rutscht';
          fliege(f, b, b.nr - 1, BLATT.bogen.rutscht, 'rutscht', 0);
        } else {
          // Nur ein Hopser auf der Stelle. Aus der Ruhe holt man damit Schwung für den nächsten.
          b.ueber = ruht ? BLATT.bogen.ansatz : BLATT.bogen.daneben;
          b.hin = b.nr;
          melde(ruht ? 'hopst' : 'daneben');
          schnelle(b, 0);
        }
      }
    }
    // Losgelassen wird man erst, wenn es umkehrt, auch wer einen Augenblick früher drückte.
    if (b.lage === 'federt' && b.hin !== null && b.seit >= umkehr(b) - EPS) schnelle(b, Math.max(0, seitUmkehr));
  }
  if (b.lage === 'schnellt' && b.seit >= b.dauer) {
    const hier = BLAETTER[b.nr]!;
    f.y = hier.y;
    fliege(f, b, b.hin!, b.ueber, 'fliegt', b.seit - b.dauer);
  }
  if ((b.lage === 'fliegt' || b.lage === 'rutscht') && b.seit >= b.dauer) {
    if (b.nr >= BLATT.anzahl) { Object.assign(f, LIANENZIEL); return 'oben'; }
    lande(b, b.nr, G * b.dauer - b.hoch, b.seit - b.dauer);
    const { x, z } = blattziel(b.nr);
    f.x = x; f.z = z;
    melde('landet');
  }
  stelle(f, b, dt);
  return null;
}

/** Wo sie dabei ist und wohin sie schaut. */
function stelle(f: Lauffigur, b: Blattsprung, dt: number): void {
  const ziel = blattziel(b.nr), vorher = { x: f.x, z: f.z };
  if (b.lage === 'federt' || b.lage === 'schnellt') {
    // Wer daneben aufkam, rutscht in die Mitte: Dort hängt das Blatt am tiefsten.
    const heran = 1 - Math.exp(-BLATT.heran * dt);
    f.x += (ziel.x - f.x) * heran;
    f.z += (ziel.z - f.z) * heran;
    f.y = ziel.y - (b.lage === 'federt' ? blattTief(b, b.seit) : b.wucht * Math.cos((Math.PI / 2) * Math.min(1, b.seit / b.dauer)));
    f.vy = 0;
  } else {
    const t = b.seit, u = t / b.dauer;
    f.x = b.von.x + (ziel.x - b.von.x) * u;
    f.z = b.von.z + (ziel.z - b.von.z) * u;
    f.y = b.von.y + b.hoch * t - (G * t * t) / 2;
    f.vy = b.hoch - G * t;
  }
  f.tempo = Math.hypot(f.x - vorher.x, f.z - vorher.z) / dt;
  // Halb zur Liane, halb dorthin, wohin es geht: So springt man im Zickzack, ohne sich jedes Mal ganz umzudrehen.
  const steht = b.lage === 'federt' || b.lage === 'schnellt', hin = blattziel(b.hin !== null && b.hin !== b.nr ? b.hin : steht ? b.nr + 1 : b.nr), her = steht ? ziel : b.von;
  const soll = Math.atan2(hin.x - her.x - BLATT.blick, hin.z - her.z), fehlt = Math.atan2(Math.sin(soll - f.winkel), Math.cos(soll - f.winkel));
  f.winkel += fehlt * (1 - Math.exp(-BLATT.dreht * dt));
}
