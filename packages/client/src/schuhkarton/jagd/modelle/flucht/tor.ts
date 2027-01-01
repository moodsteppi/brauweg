/**
 * Womit die Filme zum Ausgang anfangen: am Gartentor, durch das man eben gelaufen ist. Man kommt herausgerannt, und dort wartet, womit es weitergeht: die Wildgans, die Maus, das Spielzeugauto, der Gully.
 * Früher sah man sich an dieser Stelle noch einmal aus dem Haus klettern, obwohl man längst am Zaun war; das verstand keiner.
 *
 * Jede Szene ist für alle drei Tore dieselbe. Gerechnet wird vom Tor aus: `vor` nach draußen, `seit` nach rechts, wenn man von draußen auf das Tor schaut, und `hoch`. Was sich bewegt, zieht im Bild von links nach rechts.
 */
import { GARTENTORE, tormitte } from '@brauweg/schuhkarton-kern/jagd/grund';
import type { Punkt, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

import { GRIFFHOEHE } from '../../../modelle/mensch/fluchthaltungen';
import { klemme, mische } from '../../../modelle/stil-haus';
import { aufWeg, richtung, tempo, type Stelle, type Stuetze, type Wegpunkt } from '../../filmweg';
import { amBoden, aufgesessen, MENGE, pendel, R, satz, stelle, stufe, type Flucht, type Fluchtbild, type Fluchtmarke, type Teil } from './drehbuch';

export type Torart = 'gans' | 'maus' | 'auto' | 'seife' | 'gully' | 'grube' | 'wind' | 'boot' | 'leine';
/** Was die Filme von ihren Tieren und Sachen wissen: wo man darauf sitzt, wie sie laufen und woran sie hängen. */
export interface Torzeug {
  /** So hoch und so weit hinter der Mitte sitzt man auf der Gans und auf der Maus. */
  gans: { y: number; z: number };
  maus: { y: number; z: number };
  /** Die Maus auf einem Weg: Sie hoppelt. */
  mausAuf: (weg: readonly Wegpunkt[], t: number) => Teil & { gier: number };
  leine: { von: Punkt3; nach: Punkt3; bei: (u: number) => Punkt3 };
  laub: readonly string[]; wasser: readonly string[]; erde: readonly string[]; flaum: readonly string[]; schaum: readonly string[];
}
interface Szene { bild: (t: number) => Fluchtbild; marken: readonly Fluchtmarke[]; /** Wohin die Kamera schaut; sonst auf den, der flieht. */ ziel?: (t: number) => Stelle; kamera?: { vor: number; seit: number; hoch: number }; offen?: readonly [number, number] }

/** So lange dauert die Einstellung am Tor, dann springt er, und dann ist er drauf, drin oder drunter. */
export const TORZEIT = 1.9;
const SPRINGT = 0.85, DA = 1.25;

type Ort = readonly [t: number, vor: number, seit: number, hoch: number];
/** Rechnet vom Tor aus in die Welt. */
export function vomTor(nr: number): { hin: Punkt; rechts: Punkt; hinaus: number; quer: number; ort: (vor: number, seit: number, hoch?: number) => Punkt3; weg: (punkte: readonly Ort[]) => Wegpunkt[] } {
  const t = GARTENTORE.find((e) => e.nr === nr) ?? GARTENTORE[1]!, m = tormitte(t), aussen = t.bei < 0 ? -1 : 1, hin = t.achse === 'z' ? { x: 0, z: aussen } : { x: aussen, z: 0 }, rechts = { x: hin.z, z: -hin.x };
  const ort = (vor: number, seit: number, hoch = 0): Punkt3 => ({ x: m.x + hin.x * vor + rechts.x * seit, y: hoch, z: m.z + hin.z * vor + rechts.z * seit });
  return { hin, rechts, hinaus: Math.atan2(hin.x, hin.z), quer: Math.atan2(rechts.x, rechts.z), ort, weg: (punkte) => punkte.map(([s, vor, seit, hoch]): Wegpunkt => { const p = amBoden(ort(vor, seit, hoch)); return [s, p.x, p.y, p.z]; }) };
}

const TIERE: Record<Torart, (g: ReturnType<typeof vomTor>, z: Torzeug) => Szene> = {
  /** Sie streicht am Zaun entlang, und er springt im Vorbeiflug auf. */
  gans: (g, z) => {
    const flug = g.weg([[-0.2, 3.6, -13, 5.6], [0.6, 3.2, -5.4, 2.3], [DA, 2.8, 0, 1.15], [1.7, 3, 4.2, 2.1], [2.3, 3.6, 9.6, 5]]), start = g.ort(1.5, 0);
    const gans = (t: number): Teil & { gier: number } => ({ ...aufWeg(flug, t), gier: richtung(flug, t), neigt: -0.12, rollt: Math.sin(t * 1.4) * 0.08 });
    return {
      ziel: (t) => { const p = aufWeg(flug, t), a = g.ort(mische(-1.2, 1.5, klemme(t / SPRINGT)), 0, 0.9), u = stufe(SPRINGT, DA, t); return [mische(a.x, p.x, u), mische(a.y, p.y + 0.7, u), mische(a.z, p.z, u)]; },
      bild: (t) => {
        const tier = gans(t), sitz = aufgesessen(tier, z.gans.y, z.gans.z), u = klemme((t - SPRINGT) / (DA - SPRINGT));
        return { figur: t < SPRINGT ? rennt(g, t) : { ...satz(start, sitz, 0.7, u), gier: mische(g.hinaus, g.hinaus + naeher(tier.gier - g.hinaus), u), neigt: tier.neigt! * u, haltung: u < 1 ? 'springt' : 'reitet', tempo: 0 }, teile: { gans0: tier } };
      },
      marken: [{ um: 0.35, ort: stelleAls(aufWeg(flug, 0.35)), klang: 'ente_quietscht', hoehe: 0.62 }, { um: DA, ort: g.ort(2.8, 0, 1.4), klang: 'versteck_stoff', beben: 0.12, teile: { zahl: 9, farben: z.flaum, wucht: 0.5, gross: 0.18 } }, { um: 1.45, ort: g.ort(3, 2), klang: 'weggeweht', staerke: 0.7 }],
    };
  },
  /** Sie kommt am Zaun entlang gehoppelt. */
  maus: (g, z) => {
    const lauf = g.weg([[-0.2, 3.4, -11, 0], [0.7, 3, -4, 0], [DA, 2.8, 0, 0], [1.7, 3, 3.8, 0], [2.3, 3.4, 9, 0]]), start = g.ort(1.5, 0);
    return {
      bild: (t) => {
        const m = z.mausAuf(lauf, t), sitz = aufgesessen(m, z.maus.y, z.maus.z), u = klemme((t - SPRINGT) / (DA - SPRINGT));
        return { figur: t < SPRINGT ? rennt(g, t) : { ...satz(start, sitz, 0.8, u), gier: mische(g.hinaus, g.hinaus + naeher(m.gier - g.hinaus), u), neigt: m.neigt! * u, haltung: u < 1 ? 'springt' : 'reitet', tempo: 0 }, teile: { maus: m } };
      },
      marken: [{ um: 0.3, ort: g.ort(3, -6, 0.5), klang: 'ente_quietscht', hoehe: 1.9, staerke: 0.6 }, { um: DA, ort: g.ort(2.8, 0, 0.6), klang: 'versteck_stoff', staub: 0.3 }, { um: 1.5, ort: g.ort(3, 2.4), klang: 'ente_quietscht', hoehe: 1.8, staerke: 0.5, staub: 0.3 }],
    };
  },
  /** Das Spielzeugauto steht schon da; er springt hinein und gibt Gas. */
  auto: (g) => {
    const weg = g.weg([[DA + 0.05, 3, -0.4, 0], [1.6, 3, 1, 0], [TORZEIT, 3.1, 3.6, 0], [2.3, 3.4, 8, 0]]), start = g.ort(1.5, 0), steht = amBoden(g.ort(3, -0.4));
    return {
      bild: (t) => {
        const faehrt = t > DA + 0.05, p = faehrt ? aufWeg(weg, t) : steht, u = klemme((t - SPRINGT) / (DA - SPRINGT)), drin = t >= DA;
        const auto = { ...p, winkel: g.quer, tempo: faehrt ? tempo(weg, t) : 0, leer: !drin };
        return { figur: t < SPRINGT ? rennt(g, t) : { ...satz(start, { ...steht, y: steht.y + 0.35 }, 1, u), ...(drin ? p : {}), gier: mische(g.hinaus, g.quer, u), haltung: drin ? 'faehrt' : 'springt', tempo: drin ? 6 : 0 }, flitzer: auto, teile: {} };
      },
      marken: [{ um: 0.12, ort: steht, klang: 'motor_an', staerke: 0.6, hoehe: 1.3 }, { um: DA, ort: steht, klang: 'auto_springt', beben: 0.1 }, { um: 1.36, ort: g.ort(3, -1), klang: 'auto_faehrt', staub: 0.7 }],
    };
  },
  /** Wie einer, der mit dem Brett zum Strand rennt: Die Seife über dem Kopf, dann wirft er sie hin und springt auf. */
  seife: (g, z) => {
    const WIRFT = 0.6, LIEGT = 0.9, start = g.ort(1.5, 0), da = amBoden(g.ort(3, -0.3)), weg = g.weg([[DA, 3, -0.3, 0], [1.55, 3, 1, 0], [TORZEIT, 3.1, 3.8, 0], [2.3, 3.4, 8.6, 0]]);
    return {
      bild: (t) => {
        const f = rennt(g, t), hand: Punkt3 = { x: f.x, y: f.y + GRIFFHOEHE + 0.06, z: f.z }, los = rennt(g, WIRFT), u = klemme((t - SPRINGT) / (DA - SPRINGT)), rutscht = t > DA;
        const p = t < WIRFT ? hand : t < LIEGT ? satz({ ...los, y: los.y + GRIFFHOEHE + 0.06 }, da, 0.25, (t - WIRFT) / (LIEGT - WIRFT)) : rutscht ? aufWeg(weg, t) : da;
        const seife: Teil = { ...p, gier: mische(g.hinaus, g.quer, stufe(WIRFT, LIEGT, t)), neigt: t < LIEGT ? 0.25 * stufe(WIRFT, WIRFT + 0.15, t) * (1 - stufe(LIEGT - 0.12, LIEGT, t)) : 0 }, drauf = { x: p.x, y: p.y + 0.33, z: p.z };
        const teile: Fluchtbild['teile'] = { seife };
        if (rutscht) for (let i = 0; i < MENGE.blase; i++) { const um = DA + i * 0.07, alt = t - um; if (alt > 0) { const b = aufWeg(weg, um); teile[`blase${i}`] = { x: b.x + Math.sin(i * 2.4) * 0.4, y: b.y + 0.25 + alt * 1.3, z: b.z + Math.cos(i * 2.4) * 0.4, gross: Math.min(1, alt * 6) * (0.6 + 0.35 * (i % 3)) }; } }
        return { figur: t < SPRINGT ? { ...f, haltung: t < WIRFT + 0.05 ? 'traegt_hoch' : 'laeuft' } : { ...(u < 1 ? satz(start, drauf, 0.7, u) : drauf), gier: mische(g.hinaus, g.quer - R, u), haltung: u < 1 ? 'springt' : 'surft', tempo: 0 }, teile };
      },
      marken: [{ um: LIEGT, ort: da, klang: 'bekleckst', hoehe: 1.2, staerke: 0.6, teile: { zahl: 10, farben: z.schaum, wucht: 0.4, gross: 0.12 } }, { um: DA, ort: da, klang: 'rohr_rutscht', hoehe: 1.3, teile: { zahl: 14, farben: z.schaum, wucht: 0.6, gross: 0.13 } }],
    };
  },
  /** Der Deckel liegt schon daneben: Er springt hinein, und der Deckel geht hinter ihm zu. */
  gully: (g) => {
    const loch = amBoden(g.ort(3.1, 0, 0.05)), start = g.ort(1.5, 0), neben = g.ort(3, 1.9);
    return {
      kamera: { vor: 8.6, seit: 1.9, hoch: 2 },
      ziel: (t) => { const p = t < SPRINGT ? rennt(g, t) : loch, u = stufe(SPRINGT - 0.3, DA, t), a = rennt(g, Math.min(t, SPRINGT)); return [mische(a.x, p.x, u), mische(a.y + 0.9, loch.y + 0.4, u), mische(a.z, p.z, u)]; },
      bild: (t) => {
        const u = klemme((t - SPRINGT) / (DA + 0.1 - SPRINGT)), zu = stufe(1.42, 1.72, t), deckel: Teil = { x: mische(neben.x, loch.x, zu), y: loch.y + 0.03 + 0.25 * Math.sin(Math.PI * zu), z: mische(neben.z, loch.z, zu), rollt: 0.3 * Math.sin(Math.PI * zu) };
        return { figur: t < SPRINGT ? rennt(g, t) : u >= 1 ? null : { ...satz(start, { ...loch, y: loch.y - 1.5 }, 1.1, u), gier: g.hinaus, haltung: 'springt', tempo: 0 }, teile: { gully: loch, deckel } };
      },
      marken: [{ um: DA, ort: loch, klang: 'rohr_rutscht', staerke: 0.6, hoehe: 0.8 }, { um: 1.7, ort: loch, klang: 'dose_scheppert', staub: 0.35, beben: 0.1 }],
    };
  },
  /** Mit dem Kopf voran in die Wiese, die Schaufel hinterher; dann wandert ein Hügel auf einen zu. */
  grube: (g, z) => {
    const start = g.ort(1.5, 0), loch = amBoden(g.ort(3, 0)), weg = g.weg([[DA, 3, 0, 0], [1.6, 3.7, -0.2, 0], [TORZEIT, 4.8, -0.6, 0], [2.3, 6.4, -1, 0]]);
    return {
      kamera: { vor: 8.8, seit: 1.8, hoch: 1.7 },
      ziel: (t) => { const a = rennt(g, Math.min(t, SPRINGT)), p = aufWeg(weg, t), u = stufe(SPRINGT - 0.3, DA + 0.1, t); return [mische(a.x, p.x, u), mische(a.y + 0.9, p.y + 0.4, u), mische(a.z, p.z, u)]; },
      bild: (t) => {
        const u = klemme((t - SPRINGT) / (DA - SPRINGT)), teile: Fluchtbild['teile'] = {}, kopf = aufWeg(weg, t), da = t >= DA, auf = stufe(DA, DA + 0.15, t);
        if (da) {
          teile.huegel0 = { ...kopf, gross: auf * (1.05 + Math.sin(t * 17) * 0.08), gier: 0 };
          for (let i = 1; i < 6; i++) { const um = DA + i * 0.12; if (t > um) teile[`huegel${i}`] = { ...aufWeg(weg, um - 0.12), gross: 0.95 * stufe(0, 0.12, t - um), gier: i * 2 }; }
        }
        teile.schaufel = da ? { x: kopf.x, y: kopf.y + mische(0.9, 0.34, auf) + Math.sin(t * 12) * 0.08, z: kopf.z, gier: richtung(weg, t), neigt: Math.sin(t * 9) * 0.22 } : { x: loch.x, y: loch.y + 0.34, z: loch.z, gier: g.quer, neigt: 0.15 };
        return { figur: t < SPRINGT ? rennt(g, t) : u >= 1 ? null : { ...satz(start, { ...loch, y: loch.y - 1.3 }, 1.3, u), gier: g.hinaus, neigt: 2.5 * stufe(0, 0.75, u), haltung: 'springt', tempo: 0 }, teile };
      },
      marken: [{ um: DA - 0.02, ort: loch, klang: 'broeckeln', staub: 0.5, beben: 0.2, teile: { zahl: 16, farben: z.erde, wucht: 0.8, gross: 0.22 } }, { um: 1.55, ort: loch, klang: 'broeckeln', hoehe: 1.2, staub: 0.3 }],
    };
  },
  /** Eine Böe, voll mit Schirmchen, hebt ihn von den Füßen. */
  wind: (g, z) => {
    const weg = g.weg([[SPRINGT, 1.5, 0, 0], [1.1, 2.3, 0.4, 1.1], [1.45, 2.6, 1.6, 3], [TORZEIT, 2.4, 3.4, 6], [2.3, 2, 5.4, 9.6]]), boe = g.weg([[0, 3, -8, 0.6], [SPRINGT, 2.4, -1.4, 0.8], [1.4, 2.8, 2.2, 2.8], [TORZEIT, 2.6, 4, 6.2], [2.3, 2.2, 6, 10]]);
    return {
      kamera: { vor: 9, seit: -0.6, hoch: 1.4 }, offen: [42, 54],
      bild: (t) => {
        const teile: Fluchtbild['teile'] = {}, fliegt = t >= SPRINGT, p = aufWeg(weg, t);
        for (let i = 0; i < MENGE.samen; i++) { const b = aufWeg(boe, t - i * 0.07), w = i * 2.4; teile[`samen${i}`] = { x: b.x + Math.sin(w + t * 3) * (0.5 + 0.16 * i), y: b.y + 0.3 + (i % 3) * 0.45, z: b.z + Math.cos(w + t * 3) * (0.5 + 0.16 * i), rollt: Math.sin(t * 6 + w) * 0.6, gross: 0.6 }; }
        return { figur: fliegt ? { ...p, gier: g.hinaus + (t - SPRINGT) * 3, neigt: -(t - SPRINGT) * 3.4, haltung: 'zappelt', tempo: 1 } : rennt(g, t), teile };
      },
      marken: [{ um: 0.55, ort: g.ort(2.6, -3, 1), klang: 'weggeweht' }, { um: SPRINGT, ort: g.ort(1.6, 0), staub: 1, beben: 0.2, teile: { zahl: 10, farben: z.flaum, wucht: 0.7, gross: 0.16 } }],
    };
  },
  /** Er bringt das Papierboot mit, über dem Kopf, und rennt damit zum Bach. */
  boot: (g) => {
    const weg = g.weg([[-0.3, -4.2, 0, 0], [0, -2.7, 0, 0], [SPRINGT, 1.6, 0, 0], [1.4, 4.2, 0.9, 0], [TORZEIT, 5.6, 3.2, 0], [2.3, 6, 5.4, 0]]);
    return {
      kamera: { vor: 9.4, seit: -0.4, hoch: 1.5 }, offen: [38, 50],
      bild: (t) => { const p = aufWeg(weg, t), gier = richtung(weg, t); return { figur: { ...p, gier, haltung: 'traegt_hoch', tempo: tempo(weg, t) }, teile: { boot: { ...p, y: p.y + GRIFFHOEHE + 0.04 + Math.abs(Math.sin(t * 13)) * 0.06, gier, neigt: Math.sin(t * 13) * 0.05, rollt: Math.sin(t * 6.5) * 0.06 } } }; },
      marken: [{ um: 0.3, ort: g.ort(-1, 0, 1.2), klang: 'versteck_papier' }, { um: 1.1, ort: g.ort(3, 0.4, 1.2), klang: 'versteck_papier', hoehe: 1.1 }],
    };
  },
  /** Am Torpfosten hängt eine Leine: Er springt mit dem Kleiderbügel hoch und rutscht daran davon. */
  leine: (g, z) => {
    const { von, nach, bei } = z.leine, pfosten = g.ort(0, -1.72, 3.7), gier = g.hinaus + 0.3, dreh = gier - Math.atan2(nach.x - von.x, nach.z - von.z), c = Math.cos(dreh), s = Math.sin(dreh);
    // Dieselbe Leine wie am Haus, nur an den Pfosten gestellt und nach draußen gedreht.
    const liegt: Teil = { x: pfosten.x - (von.x * c + von.z * s), y: pfosten.y - von.y, z: pfosten.z - (von.z * c - von.x * s), gier: dreh };
    const lang = Math.hypot(nach.x - von.x, nach.z - von.z), an = (d: number): Punkt3 => { const p = bei(d / lang); return { x: p.x * c + p.z * s + liegt.x, y: p.y + liegt.y, z: p.z * c - p.x * s + liegt.z }; };
    const FAHRT: Wegpunkt[] = [[DA, 2.6, 0, 0], [1.55, 3.4, 0, 0], [TORZEIT, 5.4, 0, 0], [2.3, 9, 0, 0]], start = g.ort(1.5, 0);
    return {
      kamera: { vor: 9, seit: 2.7, hoch: 1.5 }, offen: [42, 48],
      bild: (t) => {
        const u = klemme((t - SPRINGT) / (DA - SPRINGT)), haken = an(aufWeg(FAHRT, t).x), neigt = (Math.sin((t - DA) * 5) * 0.2 - 0.1) * stufe(DA, DA + 0.2, t), f = rennt(g, t), haengt = pendel(haken, neigt, gier), hoch = GRIFFHOEHE + 0.6;
        const unten = t < SPRINGT ? f : { ...satz(start, haengt, 0.25, u), gier: mische(g.hinaus, gier, u) };
        return {
          figur: t < SPRINGT ? { ...f, haltung: 'traegt_hoch' } : { ...(u < 1 ? unten : { ...haengt, gier }), neigt: u < 1 ? 0 : neigt, haltung: 'haengt_dran', tempo: 0 },
          teile: { leine: liegt, buegel: u < 1 ? { x: unten.x, y: unten.y + hoch, z: unten.z, gier: unten.gier } : { ...haken, gier, neigt } },
        };
      },
      marken: [{ um: DA, ort: g.ort(2.4, -1, 3), klang: 'seil' }, { um: 1.4, ort: g.ort(3, -0.8, 3), klang: 'seil_ratscht', beben: 0.08 }],
    };
  },
};
/** Aus dem Garten heraus, durch das Tor hindurch. */
function rennt(g: ReturnType<typeof vomTor>, t: number): NonNullable<Fluchtbild['figur']> { const u = klemme(t / SPRINGT), p = amBoden(g.ort(mische(-2.7, 1.5, u), 0)); return { ...p, gier: g.hinaus, haltung: 'laeuft', tempo: 4.9 }; }
const naeher = (w: number): number => Math.atan2(Math.sin(w), Math.cos(w));
const stelleAls = ({ x, y, z }: Punkt3): Punkt3 => ({ x, y, z });

/** Genau am Schnitt läge die Zeit sonst um einen Rundungsfehler davor, und die neue Einstellung begänne mit einem Bild aus der alten. */
const HAAR = 1e-9;
/** Stellt den Anfang am Tor vor einen Film, der schon unterwegs beginnt. */
export function abTor(tor: number, art: Torart, zeug: Torzeug, weiter: Flucht): Flucht {
  const g = vomTor(tor), s = TIERE[art](g, zeug), { vor, seit, hoch } = s.kamera ?? { vor: 8.8, seit: 1.5, hoch: 1.4 }, [offen, zuletzt] = s.offen ?? [40, 48], um = TORZEIT - weiter.stuetzen[0]!.t;
  const ziel = s.ziel ?? ((t: number): Stelle => stelle(s.bild(t).figur!, 0.9)), ort = (a: number, b: number, c: number): Stelle => stelle(amBoden(g.ort(a, b, c)));
  const torbild: Stuetze[] = [{ t: 0, ort: ort(vor, seit, hoch), ziel, offen }, { t: SPRINGT, ort: ort(vor - 0.3, seit + 0.1, hoch), ziel, offen: mische(offen, zuletzt, 0.5) }, { t: DA, ort: ort(vor - 0.3, seit + 0.1, hoch), ziel, offen: mische(offen, zuletzt, 0.8) }, { t: TORZEIT - 0.01, ort: ort(vor - 0.1, seit, hoch + 0.1), ziel, offen: zuletzt }];
  return {
    dauer: weiter.dauer + um,
    schnitte: [TORZEIT, ...weiter.schnitte.map((t) => t + um)],
    stuetzen: [...torbild, ...weiter.stuetzen.map((e) => ({ ...e, t: e.t + um, ziel: typeof e.ziel === 'function' ? verschoben(e.ziel, um) : e.ziel }))],
    steht: [1, ...weiter.steht.map((i) => i + torbild.length)],
    bild: (t) => (t < TORZEIT ? s.bild(t) : weiter.bild(t - um + HAAR)),
    marken: [{ um: 0.08, ort: g.ort(0, 0), klang: 'ausgang_offen', staerke: 0.4 }, { um: SPRINGT, ort: g.ort(1.5, 0), klang: 'sprung' }, ...s.marken, ...weiter.marken.map((m) => ({ ...m, um: m.um + um }))],
  };
}
/** Alle Stützen einer Fahrt teilen sich ein Ziel und merken es sich (drehbuch.ts, `mitfahrt`): Verschoben wird es deshalb auch nur einmal. */
const VERSCHOBEN = new WeakMap<(t: number) => Stelle, Map<number, (t: number) => Stelle>>();
function verschoben(ziel: (t: number) => Stelle, um: number): (t: number) => Stelle {
  let je = VERSCHOBEN.get(ziel);
  if (!je) VERSCHOBEN.set(ziel, (je = new Map()));
  let f = je.get(um);
  if (!f) je.set(um, (f = (t) => ziel(t - um + HAAR)));
  return f;
}
