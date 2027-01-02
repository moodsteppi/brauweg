/**
 * Wo man einfach hindurchläuft. Ein offener Durchgang hat keinen Knopf: Wer auf ihn zuläuft, ist unterwegs, auch durch das Kippfenster, in ein Loch im Boden oder durch einen
 * aufgebrochenen Ausgang. Aufmachen muss man ihn weiter selbst (tun.ts).
 *
 * Gerechnet wird in menschSchritt() (bewegung.ts), damit das Gerät es im selben Takt zeigt wie der Server. Hier steht nur, von wo und in welche Richtung es zählt:
 * - In einer Wand läuft man gegen die Öffnung, und zwar einigermaßen gerade: Wer an der Wand entlangrennt, kommt daran vorbei.
 * - Ein Loch, ein Tier oder ein Gefährt läuft man an, gleich von welcher Seite. Was man nur streift, nimmt einen nicht mit.
 * - Unter dem Boden geht es hinauf, wo man unter einem Loch gegen die Erde weiterläuft. Am Ende eines Gangs genügt ein Augenblick; wo er nur vorbeiführt, muss man es schon wollen, sonst
 *   stünde oben, wer bloß eine Biegung schnitt. Wer lieber drückt, kann das dort weiterhin.
 * Die Wege oben aus dem Schuhkarton (laeuftHinein in tun.ts), die Rohre (rohre.ts) und das Loch in der Wannenfront (stadt.ts) haben eigene Regeln.
 */
import { DURCHGAENGE, GRABUNG, RAUMSCHIFF } from './arena.js';
import { SCHUESSEL } from './badmoebel.js';
import { imRohr } from './rohre.js';
import { imStadt } from './stadt.js';
import { LOECHER, TUNNELNETZE, untenDrin, zwischenErde } from './tunnel.js';
import type { Durchgang, DurchgangArt, DurchgangSicht, Lauffigur, Punkt, Punkt3 } from './typen.js';
import { DURCHGANG, EINSTIEG, ROHRWERTE } from './werte.js';
import { EICHHORNAST, MAEHER, STEG } from './wildgarten.js';

/** `n`: In diese Richtung (Länge 1) geht es durch eine Wand. null: Es zählt, ob man auf `ort` zuläuft. */
interface Stelle { ort: Punkt3; n: Punkt | null; /** So weit daneben geht es noch hinein. */ breit: number; /** So nah muss man sein. */ weit: number; /** So hoch über `ort` zählt es noch. */ hoch: number; drang: number; rueck: boolean }

const nach = (von: Punkt, bis: Punkt): Punkt => { const x = bis.x - von.x, z = bis.z - von.z, l = Math.hypot(x, z); return { x: x / l, z: z / l }; };
const wand = (ort: Punkt3, n: Punkt, mehr: Partial<Stelle> = {}): Stelle => ({ ort, n, breit: EINSTIEG.breit, weit: EINSTIEG.weit, hoch: DURCHGANG.hoehe, drang: EINSTIEG.drang, rueck: false, ...mehr });
const ziel = (ort: Punkt3, weit: number, breit: number, mehr: Partial<Stelle> = {}): Stelle => ({ ort, n: null, breit, weit, hoch: DURCHGANG.hoehe, drang: 0, rueck: false, ...mehr });
const geradeaus = (breit?: number) => ({ a, b }: Durchgang): Stelle[] => [wand(a, nach(a, b), breit === undefined ? {} : { breit })];
const beidseits = (breit?: number) => ({ a, b }: Durchgang): Stelle[] => [wand(a, nach(a, b), breit === undefined ? {} : { breit }), wand(b, nach(b, a), { rueck: true, ...(breit === undefined ? {} : { breit }) })];
/** Hier liegt das Papierboot am Steg. */
const BOOT: Punkt3 = { x: STEG.x - 1.9, y: 0, z: STEG.z };
const ANSATZ: Partial<Record<DurchgangArt, (d: Durchgang) => Stelle[]>> = {
  brett: ({ a }) => [ziel(a, DURCHGANG.loch.rand + 0.15, EINSTIEG.loch)],
  klappe: geradeaus(), gitter: geradeaus(), abfluss: geradeaus(), mauerloch: geradeaus(0.85), oberlicht: geradeaus(0.8), fenster: geradeaus(0.95),
  luke: ({ a }) => [ziel(a, 0.7, EINSTIEG.loch)],
  bretterloch: beidseits(), kippfenster: beidseits(0.9),
  rutsche: ({ a }) => [wand(a, { x: 1, z: 0 }, { breit: 0.8 })],
  // Sie hält einen lange fest, und an ihr vorbei will man auch: Hier zählt erst, wer einen Augenblick dagegenläuft.
  leiter: ({ a, b }) => [wand(a, nach(a, b), { breit: 0.5, drang: EINSTIEG.leiter })],
  schiffsluke: () => [ziel({ ...RAUMSCHIFF.luke, y: 0 }, 0.7, EINSTIEG.loch), ziel({ ...RAUMSCHIFF.luke, y: RAUMSCHIFF.boden }, 0.7, EINSTIEG.loch, { rueck: true })],
  // Von der Stufe davor oder oben auf der Brille.
  toilette: ({ a }) => [ziel({ x: SCHUESSEL.x, y: a.y, z: SCHUESSEL.z }, 2.2, 0.9, { hoch: 1.1 })],
  eichhorn: ({ a }) => [ziel({ x: EICHHORNAST.bis.x - 0.4, y: a.y, z: EICHHORNAST.bis.z }, 0.9, 0.7)],
  // Von jeder Seite, und oben darauf erst recht.
  maeher: () => [ziel({ x: MAEHER.x, y: 0, z: MAEHER.z }, 2.2, 1.2, { hoch: MAEHER.h + 0.1 })],
  // Vom Steg oder aus dem Wasser, und gleich von der Kurbel aus.
  papierboot: ({ a }) => [ziel(BOOT, 1.6, 1, { hoch: 0.8 }), wand(a, nach(a, BOOT))],
  // Im Wasser genügt es, dicht davor zu sein und hineinzuwollen.
  filter: ({ a }) => [wand(a, { x: 0, z: 1 }, { breit: 0.9 })],
  wurmloch: ({ a }) => [wand(a, { x: 0, z: 1 }, { breit: 0.6 })],
};
const STELLEN: readonly (Stelle & { nr: number })[] = DURCHGAENGE.flatMap((d) => (ANSATZ[d.art]?.(d) ?? []).map((s) => ({ ...s, nr: d.nr })));
/** Diese Löcher liegen am Ende eines Gangs; so gezählt wie in LOECHER. */
const AM_ENDE: readonly boolean[] = TUNNELNETZE.flatMap(({ loecher, strecken }) => loecher.map((_, i) => strecken.filter((s) => s.includes(i)).length === 1));
const UNTEN: readonly (Punkt & { nr: number; rueck: boolean; drang: number })[] = [
  ...LOECHER.map(({ x, z }, nr) => ({ x, z, nr, rueck: true, drang: AM_ENDE[nr] ? EINSTIEG.unten.ende : EINSTIEG.unten.sonst })),
  { x: GRABUNG.a.x, z: GRABUNG.a.z, nr: GRABUNG.nr, rueck: false, drang: EINSTIEG.unten.ende },
];

/** Was ringsum gerade offen ist, aus Welt oder Sicht. */
export type Offen = readonly Pick<DurchgangSicht, 'nr' | 'zustand' | 'gesperrt'>[];
export interface Einstieg { nr: number; rueck: boolean; /** So lange (s) muss man schon hinwollen. */ drang: number }

function vonUnten(f: Punkt, hin: Punkt, offen: Offen): Einstieg | null {
  const { nah, probe, rest } = EINSTIEG.unten, p = zwischenErde(f.x + hin.x * probe, f.z + hin.z * probe);
  // Da geht es noch weiter.
  if ((p.x - f.x) * hin.x + (p.z - f.z) * hin.z > probe * rest) return null;
  return UNTEN.find((u) => offen[u.nr]?.zustand === 'offen' && Math.hypot(u.x - f.x, u.z - f.z) <= nah) ?? null;
}

/** In welchen offenen Durchgang läuft er gerade hinein? Ob er überhaupt laufen kann, prüft, wer fragt. */
export function einstiegVoraus(f: Punkt3, lenkung: Punkt, offen: Offen): Einstieg | null {
  const l = Math.hypot(lenkung.x, lenkung.z);
  if (l < ROHRWERTE.will) return null;
  const hin = { x: lenkung.x / l, z: lenkung.z / l };
  if (untenDrin(f.y)) return imRohr(f.y) || imStadt(f.y) ? null : vonUnten(f, hin, offen);
  return STELLEN.find(({ nr, ort, n, breit, weit, hoch }) => {
    if (f.y < ort.y - DURCHGANG.hoehe || f.y > ort.y + hoch || offen[nr]?.zustand !== 'offen' || offen[nr]?.gesperrt) return false;
    const x = ort.x - f.x, z = ort.z - f.z;
    if (!n) return Math.hypot(x, z) <= weit && x * hin.x + z * hin.z > 0 && Math.abs(x * hin.z - z * hin.x) <= breit;
    // `fehlt`: So weit steht er noch vor der Stelle; darüber hinaus kommt man nur bis an die Wand.
    const fehlt = x * n.x + z * n.z;
    return hin.x * n.x + hin.z * n.z >= ROHRWERTE.geradezu && Math.abs(x * n.z - z * n.x) <= breit && fehlt <= EINSTIEG.davor && fehlt >= -weit;
  }) ?? null;
}

/** So muss er laufen (Länge 1), um von hier durch diesen Durchgang zu kommen; was er daneben steht, gleicht er dabei aus. null: Dort läuft man nicht hinein. */
export function einstiegRichtung(f: Punkt3, nr: number): Punkt | null {
  const s = STELLEN.filter((e) => e.nr === nr && Math.abs(e.ort.y - f.y) <= Math.max(e.hoch, 0.5)).sort((a, b) => Math.hypot(a.ort.x - f.x, a.ort.z - f.z) - Math.hypot(b.ort.x - f.x, b.ort.z - f.z))[0];
  if (!s) return nr === GRABUNG.nr ? nach(GRABUNG.a, GRABUNG.b) : null;
  const x = s.ort.x - f.x, z = s.ort.z - f.z;
  // Steht er genau darauf, geht er erst einen Schritt weg, und im nächsten Takt wieder hin.
  if (!s.n) { const l = Math.hypot(x, z); return l < 0.02 ? { x: 1, z: 0 } : { x: x / l, z: z / l }; }
  const quer = Math.max(-0.6, Math.min(0.6, 1.5 * (x * s.n.z - z * s.n.x))), l = Math.hypot(1, quer);
  return { x: (s.n.x + s.n.z * quer) / l, z: (s.n.z - s.n.x * quer) / l };
}

const KIPPFENSTERWEG = DURCHGAENGE.find((d) => d.art === 'kippfenster')!;
/** Steht er am Kippfenster dort, wo man herauskommt? Auf beiden Seiten ist nur ein schmales Brett, und dahinter geht es tief hinunter. */
export const aufDemSims = (f: Punkt3): boolean => [KIPPFENSTERWEG.a, KIPPFENSTERWEG.b].some((p) => Math.abs(f.y - p.y) < 0.3 && Math.hypot(f.x - p.x, f.z - p.z) < 0.5);
/** Hält er den Stick noch so wie in dem Augenblick, in dem er herauskam? */
export const haeltNoch = ({ winkel }: NonNullable<Lauffigur['haelt']>, { x, z }: Punkt): boolean => Math.hypot(x, z) >= ROHRWERTE.will && Math.cos(Math.atan2(x, z) - winkel) > 0.5;
