/**
 * Die drei Filme zu den Wegen aus dem Wildgarten: auf dem Eichhörnchen durch die Wipfel und mit einem Satz über die Straße, mit dem Lasermäher durch die Hecke und in den
 * Sonnenuntergang, im Papierboot auf der Flutwelle über den Damm, die Stromschnellen hinab und vor ein Preisgericht aus Enten.
 *
 * Sie spielen nicht in der Welt hinter dem Zaun wie die anderen (ablauf.ts), sondern in eigenen Kulissen hoch über ihr (`STUDIO`): Wipfel, Wasserfall und Abendsonne gibt es
 * dort unten nicht, und was am Garten umgebaut wird, stellt so nie einen Baum vor die Kamera. Alles hier zählt ab dem Boden der Kulisse; `im` rückt es an seinen Platz.
 *
 * Nur Rechnen, ohne three.js; gebaut wird in wildkulisse.ts.
 */
import type { Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

import { klemme, mische } from '../../../modelle/stil-haus';
import { aufWeg, richtung, tempo, type Stelle, type Wegpunkt } from '../../filmweg';
import type { Dammlage } from '../wildgarten/damm';
import { EICHHORNSITZ, type Eichhornlage } from '../wildgarten/eichhorn';
import { BOOTSITZ } from '../wildgarten/boot';
import { MAEHERSITZ, type Maeherlage } from '../wildgarten/maeher';
import type { Schneisenlage } from '../wildgarten/schneise';
import { aufgesessen, film, mitfahrt, R, satz, stelle, stufe, type Fluchtmarke, type Teil } from './drehbuch';

/** Hier stehen die Kulissen: weit über dem Haus und nie über der Garage, denn alles darüber rückt ebene.ts mit ihr nach unten. */
export const STUDIO: Punkt3 = { x: 34, y: 230, z: -190 };
const im = (p: Punkt3): Punkt3 => ({ ...p, x: p.x + STUDIO.x, y: p.y + STUDIO.y, z: p.z + STUDIO.z });
const kam = (x: number, y: number, z: number): Stelle => [x + STUDIO.x, y + STUDIO.y, z + STUDIO.z];
const auf = (p: Punkt3, hoch = 0): Stelle => stelle(im(p), hoch);

export type Szene = 'ast' | 'wipfel' | 'strasse' | 'hecke' | 'wiese' | 'abend' | 'damm' | 'schnellen' | 'see';
/** So viele Stücke der gemähten Spur legt der Mäher vor unseren Augen. */
export const SPURSTUECKE = 34;
export type Beweglich = 'zweig0' | 'zweig1' | 'zweig2' | 'uhu' | 'uhulid' | 'landeast' | 'wagen' | 'welle' | 'schnecke' | 'maulwurf' | 'falter' | `spur${number}` | `flocke${number}`;
export interface Entenlage { ort: Teil; paddelt?: number; schild?: number; schnattert?: boolean; blick?: number }
/** Was die Kulisse in diesem Augenblick zeigt; alle Orte ab ihrem Boden. */
export interface Wildbild {
  szene: Szene;
  eichhorn?: { ort: Teil; lage: Omit<Eichhornlage, 't'> };
  maeher?: { ort: Teil; lage: Omit<Maeherlage, 't'> };
  schneise?: Omit<Schneisenlage, 't'>;
  damm?: Omit<Dammlage, 't'>;
  boot?: Teil & { faehrt: boolean };
  enten?: readonly Entenlage[];
  biber?: { ort: Teil; aufgeregt: number };
  beweg?: Partial<Record<Beweglich, Teil>>;
}

const LAUB = ['#6f9f63', '#8dbb78', '#5b9070', '#b3bf6a'] as const, WASSER = ['#6fb1d0', '#a9d6ea', '#ffffff'] as const, GRAS = ['#a9d46a', '#8dbb58', '#cfe58a'] as const, FEDERN = ['#a08468', '#e9dcc2', '#7c6248'] as const, GLUT = ['#ff7a4a', '#ffd36a', '#4a3d38'] as const;
/** Eine gedämpfte Feder, `s` Sekunden nach dem Stoß: Sie gibt nach, schlägt zurück und kommt zur Ruhe. */
const federt = (s: number, schnell: number, daempft: number): number => (s <= 0 ? 0 : Math.exp(-s * daempft) * Math.sin(s * schnell));
/** Wie steil es gerade geht, aus zwei Augenblicken: positiv heißt Nase nach unten. */
const gefaelle = (ort: (t: number) => Punkt3, t: number): number => { const a = ort(t - 0.04), b = ort(t + 0.04); return -Math.atan2(b.y - a.y, Math.max(0.05, Math.hypot(b.x - a.x, b.z - a.z))); };

// ---------------------------------------------------------------- Auf dem Eichhörnchen durch die Wipfel

const AST = { schnitt: 2.2, laeuft: 1.02, springt: 1.42, von: -2.3, kante: 2.5 } as const;
/** Auf dem Ast: erst Anlauf, dann über die Kamera hinweg. */
function vomAst(t: number): Punkt3 {
  if (t < AST.springt) return { x: 0, y: 0, z: mische(AST.von - 0.35 * stufe(0.6, 1, t), AST.kante, klemme((t - AST.laeuft) / (AST.springt - AST.laeuft)) ** 1.5) };
  return satz({ x: 0, y: 0, z: AST.kante }, { x: -1.6, y: 0.4, z: 11.4 }, 2.5, klemme((t - AST.springt) / 1.35));
}
/** Wo es in den Wipfeln aufkommt, wann, und wie lange es dort einfedert. In der Mitte sitzt der Uhu. */
export const LANDET = [{ t: 2.04, x: -9.4, y: 0.4 }, { t: 2.86, x: -3.3, y: 0 }, { t: 3.6, x: 2.5, y: 1.32 }, { t: 4.36, x: 8.4, y: 0.2 }, { t: 5.2, x: 15.6, y: 1.6 }] as const;
const FEDERT_EIN = 0.13, WIPFEL = 4.72;
const biegung = (i: number, t: number): number => 0.2 * federt(t - LANDET[i]!.t, 13, 3.2);
function durchWipfel(t: number): { ort: Punkt3; streckt: number; nr: number; luft: boolean } {
  const i = Math.max(0, LANDET.findIndex((l) => l.t + FEDERT_EIN > t) - 1), a = LANDET[i]!, b = LANDET[i + 1]!, los = a.t + FEDERT_EIN, u = klemme((t - los) / (b.t - los));
  if (t > b.t) return { ort: { x: b.x, y: b.y - 0.34 * Math.sin(klemme((t - b.t) / FEDERT_EIN) * Math.PI), z: 0 }, streckt: -0.9, nr: i + 1, luft: false };
  return { ort: satz({ ...a, z: 0 }, { ...b, z: 0 }, 2.15, u), streckt: Math.cos(u * Math.PI * 0.94) * 0.95 + 0.05, nr: i, luft: true };
}
/** Der weite Satz: ab hier, bis dort. Unten liegt die Straße. */
const WEIT = { ab: 4.55, an: 6.2, von: { x: -14, y: 0.8, z: 0 }, nach: { x: 10.4, y: 0, z: 0 }, hoch: 3.6, stamm: 17.4 } as const;
/** So tief geht der Ast in die Knie, auf dem es landet; er hängt am Stamm bei `stamm`. */
const landebiegung = (t: number): number => 0.125 * federt(t - WEIT.an, 7.2, 1.7);
function ueberDieStrasse(t: number): Punkt3 {
  if (t < WEIT.an) return satz(WEIT.von, WEIT.nach, WEIT.hoch, (t - WEIT.ab) / (WEIT.an - WEIT.ab));
  return { ...WEIT.nach, y: -Math.sin(landebiegung(t)) * (WEIT.stamm - WEIT.nach.x) };
}
const STEIGT_AB = 6.78, STEHT = 7.12;
const eichort = (t: number): Punkt3 => (t < AST.schnitt ? vomAst(t) : t < WIPFEL ? durchWipfel(t).ort : ueberDieStrasse(t));
function eichhornbild(t: number): NonNullable<Wildbild['eichhorn']> {
  const p = eichort(t);
  if (t < AST.schnitt) {
    const duckt = stufe(0.62, 0.98, t) * (1 - stufe(1.02, 1.12, t)), rennt = t > AST.laeuft && t < AST.springt, fliegt = t >= AST.springt;
    // Erst schüttelt es den Kopf, bis die Brille sitzt.
    return { ort: { ...p, gier: fliegt ? -0.12 * stufe(1.42, 2, t) : 0, neigt: fliegt ? klemme(gefaelle(vomAst, t), -0.7, 0.4) : 0.13 * duckt, y: p.y - 0.1 * duckt + (rennt ? Math.abs(Math.sin(t * 19)) * 0.12 : 0) },
      lage: { sitzt: 0, streckt: fliegt ? 1 - 0.5 * stufe(1.8, 2.3, t) : rennt ? Math.sin(t * 38) * 0.6 : -0.55 * duckt, brille: stufe(0.34, 0.46, t), kopfGier: Math.sin(t * 34) * 0.2 * stufe(0.18, 0.26, t) * (1 - stufe(0.46, 0.56, t)), kopfNick: -0.12 + 0.2 * duckt, wind: stufe(1.1, 1.4, t), blinzelt: t > 0.27 && t < 0.42 } };
  }
  if (t < WIPFEL) { const w = durchWipfel(t); return { ort: { ...p, gier: R, neigt: w.luft ? klemme(gefaelle((s) => durchWipfel(s).ort, t), -0.6, 0.6) * 0.85 : 0.06 }, lage: { sitzt: 0, streckt: w.streckt, brille: 1, wind: 1 } }; }
  const setzt = stufe(6.95, 7.2, t), da = t >= WEIT.an;
  return { ort: { ...p, gier: mische(R, 0.42, setzt), neigt: da ? 0 : klemme(gefaelle(ueberDieStrasse, t), -0.5, 0.45) * 0.8, rollt: da ? 0 : Math.sin(t * 5) * 0.05 }, lage: { sitzt: setzt, streckt: da ? -0.7 * Math.exp(-(t - WEIT.an) * 6) : 1, brille: 1 - stufe(7.1, 7.25, t), wind: da ? 0.2 : 1, frisst: setzt, kopfGier: 0.12 * setzt } };
}
/** Den Rest sieht er sich von der Seite an: Er rutscht herunter und reißt die Arme hoch. */
const DANEBEN: Punkt3 = { x: WEIT.nach.x - 1.75, y: 0.02, z: 0.42 };
function eichreiter(t: number): Punkt3 & { gier: number; neigt?: number } {
  const { ort } = eichhornbild(Math.min(t, STEIGT_AB)), sitzt = aufgesessen(ort, EICHHORNSITZ.y, EICHHORNSITZ.z);
  if (t < STEIGT_AB) return { ...sitzt, gier: ort.gier!, neigt: ort.neigt! };
  const senkt = -Math.sin(landebiegung(t)) * (WEIT.stamm - DANEBEN.x), u = klemme((t - STEIGT_AB) / (STEHT - STEIGT_AB));
  return { ...satz(sitzt, { ...DANEBEN, y: DANEBEN.y + senkt }, 0.55, u), gier: mische(R, 0.35, u) };
}
const WAGEN: Wegpunkt[] = [[4.4, 2.3, -8.96, -44], [5.4, 2.3, -8.96, -21], [6, 2.3, -8.96, -12.5], [6.5, 2.3, -8.96, -10.4]];
const marke = (um: number, ort: Punkt3, rest: Omit<Fluchtmarke, 'um' | 'ort'>): Fluchtmarke => ({ um, ort: im(ort), ...rest });
const laubfetzen = (zahl: number, wucht: number): NonNullable<Fluchtmarke['teile']> => ({ zahl, farben: LAUB, wucht, gross: 0.24 });

export const EICHHORNFILM = film(8, [
  { steht: 0.7, stuetzen: [
    { t: 0, ort: kam(2.35, 2.25, 1.9), ziel: (t) => auf(vomAst(t), 1.15), offen: 32 },
    { t: 0.9, ort: kam(2.5, 1.9, 2.7), ziel: (t) => auf(vomAst(t), 1.1), offen: 36 },
    { t: 1.45, ort: kam(2.5, 1.1, 8.2), ziel: (t) => auf(vomAst(t), 1), offen: 42 },
    { t: AST.schnitt - 0.01, ort: kam(2.1, 0.9, 11.4), ziel: (t) => auf(vomAst(t), 0.8), offen: 48 },
  ] },
  // Neben ihm her von Baum zu Baum; der Uhu bekommt es als Letzter mit.
  { steht: 3.6, stuetzen: mitfahrt(AST.schnitt, WIPFEL, [42, 40], (t, u) => kam(mische(-6.2, 9.8, u), 2.3 + 0.4 * Math.sin(u * 5), 7.4), (t) => auf({ ...durchWipfel(t).ort, y: durchWipfel(t).ort.y * 0.7 + 0.35 }, 0.9)) },
  // Schräg vor ihm und ein Stück darüber: So sieht man, wie tief es hinuntergeht.
  { steht: 5.45, stuetzen: [
    ...mitfahrt(WIPFEL, 6.2, [40, 42], (t, u) => { const p = ueberDieStrasse(t); return kam(p.x + 4.4 + 0.4 * u, p.y + 2.8 - 0.9 * u, 5.4 - 0.2 * u); }, (t) => auf(ueberDieStrasse(t), 0.45)),
    { t: 7, ort: kam(12.8, 1.75, 5.4), ziel: (t) => auf({ x: 9.7, y: ueberDieStrasse(t).y * 0.7, z: 0.2 }, 0.95), offen: 40 },
    { t: 8, ort: kam(12, 1.6, 5.2), ziel: (t) => auf({ x: 9.6, y: ueberDieStrasse(t).y * 0.7, z: 0.2 }, 0.95), offen: 38 },
  ] },
], (t) => {
  const eichhorn = eichhornbild(t), p = eichreiter(t), jubelt = t >= STEHT, wild: Wildbild = { szene: t < AST.schnitt ? 'ast' : t < WIPFEL ? 'wipfel' : 'strasse', eichhorn };
  if (wild.szene === 'ast') wild.beweg = { falter: { x: -2.6 + Math.sin(t * 2.1) * 0.5, y: 2.4 + Math.sin(t * 3.3) * 0.2, z: -5 + Math.cos(t * 1.7) * 0.4, gier: t * 2 } };
  if (wild.szene === 'wipfel') {
    const platt = federt(t - LANDET[2]!.t, 15, 4), wach = t > LANDET[2]!.t;
    wild.beweg = { zweig0: { x: LANDET[1]!.x, y: 0, z: 0, rollt: 0, neigt: biegung(1, t) }, zweig1: { x: LANDET[2]!.x, y: 0, z: 0, neigt: biegung(2, t) * 0.5 }, zweig2: { x: LANDET[3]!.x, y: 0, z: 0, neigt: biegung(3, t) },
      uhu: { x: LANDET[2]!.x, y: 0.02, z: 0, gross: 1, lang: 1 - 0.38 * Math.max(0, platt), rollt: wach ? 0.12 * Math.sin(t * 21) * Math.exp(-(t - LANDET[2]!.t) * 2) : 0.03 * Math.sin(t * 2) }, ...(wach ? {} : { uhulid: { x: LANDET[2]!.x, y: 0.02, z: 0, rollt: 0.03 * Math.sin(t * 2) } }) };
  }
  if (wild.szene === 'strasse') wild.beweg = { landeast: { x: WEIT.stamm, y: 0, z: 0, rollt: landebiegung(t) }, wagen: { ...aufWeg(WAGEN, t), gier: 0 } };
  return { figur: { ...im(p), gier: p.gier, ...(p.neigt === undefined ? {} : { neigt: p.neigt }), haltung: jubelt ? 'jubelt' : t > STEIGT_AB ? 'springt' : t > 4.95 && t < 5.95 ? 'winkt' : 'reitet', tempo: 0 }, teile: {}, wild };
}, [
  marke(0.36, { x: 0, y: 1.6, z: -2 }, { klang: 'deckel_schraubt', staerke: 0.5, hoehe: 1.7 }), marke(0.7, { x: 0, y: 1, z: -2 }, { klang: 'ente_quietscht', hoehe: 2, staerke: 0.4 }), marke(1.1, { x: 0, y: 0, z: -1 }, { klang: 'klettern_holz', staerke: 0.8 }), marke(1.25, { x: 0, y: 0, z: 1 }, { klang: 'klettern_holz', staerke: 0.9 }),
  marke(1.43, { x: 0, y: 0.2, z: 2.5 }, { klang: 'versteck_laub', teile: laubfetzen(14, 0.8), beben: 0.12 }), marke(1.6, { x: 0, y: 2, z: 5 }, { klang: 'weggeweht', staerke: 0.8 }),
  marke(LANDET[1]!.t, { x: LANDET[1]!.x, y: 0.1, z: 0 }, { klang: 'versteck_laub', teile: laubfetzen(16, 0.8), beben: 0.1 }), marke(LANDET[2]!.t, { x: LANDET[2]!.x, y: 1.3, z: 0 }, { klang: 'ente_quietscht', hoehe: 0.7, teile: { zahl: 14, farben: FEDERN, wucht: 0.7, gross: 0.2 }, beben: 0.14 }), marke(LANDET[3]!.t, { x: LANDET[3]!.x, y: 0.2, z: 0 }, { klang: 'versteck_laub', teile: laubfetzen(16, 0.8), beben: 0.1 }),
  marke(WIPFEL + 0.05, { x: -10, y: 3, z: 0 }, { klang: 'weggeweht', staerke: 1 }), marke(5.35, { x: 2, y: -8, z: -16 }, { klang: 'stein_schabt', hoehe: 1.5, staerke: 0.7 }), marke(WEIT.an, { ...WEIT.nach, y: 0.2 }, { klang: 'holz_bricht', staerke: 0.35, hoehe: 0.8, teile: laubfetzen(26, 1.1), beben: 0.3 }), marke(6.3, WEIT.nach, { klang: 'versteck_laub' }), marke(STEHT, DANEBEN, { klang: 'entkommen' }), marke(7.4, { ...WEIT.nach, y: 1.4 }, { klang: 'kruemel_knirschen', hoehe: 1.3 }), marke(7.75, { ...WEIT.nach, y: 1.4 }, { klang: 'kruemel_knirschen', hoehe: 1.4 }),
]);

// ---------------------------------------------------------------- Mit dem Mäher durch die Hecke

const HECKE = { gluht: 0.12, rund: 1.12, kippt: 1.28, liegt: 1.68, schnitt: 2.72 } as const;
const MAEHWEG: { hecke: Wegpunkt[]; wiese: Wegpunkt[]; abend: Wegpunkt[] } = {
  hecke: [[0, 0, 0, -4.4], [1.5, 0, 0, -4.4], [1.9, 0, 0, -1.4], [2.25, 0.1, 0, 3], [2.8, 0.5, 0, 10]],
  // Der Mund und die Zunge: Alles andere hat er schon gemäht, ehe man hinsieht.
  wiese: [[2.6, -3.9, 0, 1.4], [2.85, -3.2, 0, 2.7], [3.15, -1.5, 0, 4.1], [3.45, 0.5, 0, 4.4], [3.75, 2.3, 0, 3.7], [4, 3.1, 0, 4.9], [4.25, 2.9, 0, 6.9], [4.55, 1.6, 0, 8], [4.85, 0.5, 0, 6.9], [5.15, 0.3, 0, 5], [5.45, 0.2, 0, 3.4]],
  abend: [[5.2, 0, 0, -0.8], [6, -0.5, 0, -5.2], [7, 0.2, 0, -12.5], [8, -0.2, 0, -21]],
};
/** Alles, was in Gras geschnitten ist: Kopf, Fühler, Augen. Der Mund kommt als Letztes. */
export const MAEHGESICHT = { kopf: { x: 0, z: 0, rx: 6.7, rz: 8.2 }, augen: [{ x: -2.6, z: -2.4, r: 1.35 }, { x: 2.6, z: -2.4, r: 1.35 }], fuehler: [[{ x: -2.6, z: -7.4 }, { x: -4.4, z: -11.4 }], [{ x: 2.6, z: -7.4 }, { x: 4.4, z: -11.4 }]] } as const;
const WIESE = 5.3, maehweg = (t: number): readonly Wegpunkt[] => (t < HECKE.schnitt ? MAEHWEG.hecke : t < WIESE ? MAEHWEG.wiese : MAEHWEG.abend);
const maeherBei = (t: number): Teil & { gier: number; neigt: number } => {
  const weg = maehweg(t), p = aufWeg(weg, t), holpert = t < HECKE.schnitt ? 0 : 0.05 * Math.abs(Math.sin(t * 9));
  // Beim Start hebt es ihm die Vorderräder.
  const steigt = t < HECKE.schnitt ? 0.34 * stufe(1.55, 1.95, t) * (1 - stufe(2.25, 2.6, t)) : 0;
  return { ...p, y: p.y + holpert + steigt * 0.7, gier: t < 1.55 ? 0 : richtung(weg, t), neigt: -steigt + (t < HECKE.schnitt ? 0 : 0.03 * Math.sin(t * 9)), rollt: t < HECKE.schnitt || t > WIESE ? 0.02 * Math.sin(t * 8) : 0.06 * Math.sin(t * 6) };
};
/** Wo die Spur schon liegt: je Stück seine Mitte und Richtung, und wann der Mäher darüber war. */
export const MAEHSPUR = Array.from({ length: SPURSTUECKE }, (_, i) => { const t = 2.66 + ((i + 0.5) / SPURSTUECKE) * 2.72, p = aufWeg(MAEHWEG.wiese, t), v = tempo(MAEHWEG.wiese, t); return { t, x: p.x, z: p.z, gier: richtung(MAEHWEG.wiese, t), lang: v * (2.72 / SPURSTUECKE) + 0.5 }; });
const fahrer = (m: Teil): Punkt3 => aufgesessen(m, MAEHERSITZ.y - 0.02, -MAEHERSITZ.z);
const grasfetzen = (um: number, zahl: number): Fluchtmarke => { const p = maeherBei(um); return marke(um, { x: p.x - Math.sin(p.gier) * 1.9, y: 0.35, z: p.z - Math.cos(p.gier) * 1.9 }, { teile: { zahl, farben: GRAS, wucht: 0.9, gross: 0.16 } }); };

export const MAEHERFILM = film(7.9, [
  { steht: 2.1, stuetzen: [
    { t: 0, ort: kam(1.5, 1.7, 8.6), ziel: kam(0, 1.65, 1.4), offen: 34 },
    { t: 1.2, ort: kam(1.7, 1.5, 8.2), ziel: kam(0, 1.55, 1.4), offen: 34 },
    { t: 1.75, ort: kam(2.4, 1.2, 9.6), ziel: (t) => { const p = maeherBei(t); return kam(p.x * 0.5, 1.45, Math.max(1.4, p.z)); }, offen: 38 },
    { t: HECKE.schnitt - 0.01, ort: kam(3.6, 2.5, 13.4), ziel: (t) => auf(maeherBei(t), 1.4), offen: 44 },
  ] },
  // Erst dicht hinter ihm her, dann hinauf, bis man sieht, was er da eigentlich mäht.
  { steht: 5, stuetzen: [
    { t: HECKE.schnitt, ort: kam(-7.8, 2.3, 4.4), ziel: (t) => auf(maeherBei(t), 1.1), offen: 34 },
    { t: 3.3, ort: kam(-5.2, 4.6, 10.6), ziel: (t) => auf(maeherBei(t), 0.9), offen: 36 },
    { t: 4, ort: kam(-1.4, 15, 14.6), ziel: (t) => { const p = maeherBei(t); return kam(p.x * 0.5, 0.4, p.z * 0.8 + 0.6); }, offen: 38 },
    { t: 4.7, ort: kam(0, 27, 9.6), ziel: kam(0, 0, 0.8), offen: 41 },
    { t: WIESE - 0.01, ort: kam(0, 28.6, 9), ziel: kam(0, 0, -0.9), offen: 40 },
  ] },
  // Der Sonne entgegen. An der Ziellinie steht eine Schnecke und hat gewonnen.
  { steht: 6.3, stuetzen: [
    { t: WIESE, ort: kam(-1.9, 2.9, 3.4), ziel: (t) => auf(maeherBei(t), 1.7), offen: 34 },
    { t: 6.4, ort: kam(-0.9, 2.5, 2.4), ziel: (t) => auf(maeherBei(t), 2), offen: 34 },
    { t: 7.9, ort: kam(1, 1.9, 1.2), ziel: (t) => auf({ ...maeherBei(t), x: 0 }, 2.4), offen: 36 },
  ] },
], (t) => {
  const m = maeherBei(t), szene: Szene = t < HECKE.schnitt ? 'hecke' : t < WIESE ? 'wiese' : 'abend', wild: Wildbild = { szene }, p = fahrer(m), um = stufe(5.75, 6.1, t);
  const weg = maehweg(t);
  wild.maeher = { ort: m, lage: { zelle: true, laeuft: true, weit: t * tempo(weg, t) * 0.8, lenkt: t < HECKE.schnitt ? 0 : klemme(Math.sin(richtung(weg, t + 0.12) - m.gier) * 3, -1, 1), strahl: szene === 'hecke' && t > 1.7 && t < 2.2 ? 6 : szene === 'wiese' ? 1.5 : 0, ...(szene === 'wiese' ? { ziel: [[-0.3, 0.72], [0.3, 0.72]] as const } : {}) } };
  if (szene === 'hecke') wild.schneise = { brennt: klemme((t - HECKE.gluht) / (HECKE.rund - HECKE.gluht)), offen: klemme((t - HECKE.kippt) / (HECKE.liegt - HECKE.kippt)), dornen: 0, liegt: true };
  if (szene === 'wiese') { wild.beweg = { maulwurf: { x: -5.4, y: -0.8 + 0.85 * stufe(2.8, 3, t), z: 5.6, gier: 0.6 + 0.4 * Math.sin(t * 3) } }; MAEHSPUR.forEach((s, i) => { if (s.t <= t) wild.beweg![`spur${i}`] = { x: s.x, y: 0, z: s.z, gier: s.gier, lang: s.lang }; }); }
  if (szene === 'abend') wild.beweg = { schnecke: { x: 1.75, y: 0, z: -2.6 - 0.05 * t, gier: Math.PI + 0.75 } };
  return { figur: { ...im(p), y: im(p).y + 0.72 * um, gier: m.gier + Math.PI * um, neigt: m.neigt * Math.cos(Math.PI * um), haltung: szene === 'abend' && t > 5.85 ? 'jubelt' : 'faehrt', tempo: 0 }, teile: {}, wild };
}, [
  marke(HECKE.gluht, { x: 1.3, y: 0.4, z: 1.5 }, { klang: 'laser_laedt', staerke: 0.8 }), ...[0.35, 0.6, 0.85].map((um, i) => marke(um, { x: [1.3, 0.3, -1.2][i]!, y: [1, 2.3, 1][i]!, z: 1.6 }, { teile: { zahl: 7, farben: GLUT, wucht: 0.5, gross: 0.13 } })), marke(1.14, { x: 0, y: 1, z: 1.5 }, { klang: 'laser_schuss', staerke: 0.9 }), marke(HECKE.liegt, { x: 0, y: 0.1, z: 3.2 }, { klang: 'holz_bricht', staerke: 0.8, staub: 0.9, beben: 0.3, teile: { zahl: 18, farben: LAUB, wucht: 1, gross: 0.26 } }),
  marke(1.72, { x: 0, y: 0.6, z: -1 }, { klang: 'motor_an', hoehe: 1.25 }), marke(2.05, { x: 0, y: 1, z: 1 }, { klang: 'weggeweht', teile: { zahl: 16, farben: [...GLUT, ...LAUB], wucht: 1.1, gross: 0.22 }, beben: 0.2 }),
  grasfetzen(2.85, 10), grasfetzen(3.05, 10), marke(3.1, { x: 0, y: 0.5, z: 4 }, { klang: 'flitzer_faehrt', hoehe: 0.8 }), grasfetzen(3.3, 10), grasfetzen(3.6, 9), grasfetzen(4, 8), marke(4.75, { x: 0, y: 1, z: 2 }, { klang: 'kreatur_fiept', hoehe: 0.7 }),
  marke(5.5, { x: 0, y: 1, z: -2 }, { klang: 'flitzer_faehrt', hoehe: 0.7, staerke: 0.7 }), grasfetzen(5.45, 12), grasfetzen(5.7, 9), marke(6.15, { x: 0, y: 1, z: -6 }, { klang: 'entkommen' }),
]);

// ---------------------------------------------------------------- Im Papierboot auf der Flutwelle

const FLUT = { schnitt: 2.35, kommt: 0.15, oben: 1.02, bricht: 1.5 } as const, SCHNELLEN = 5.05;
/** So hoch liegt das Wasser dort: Es fällt in drei Stufen, dazwischen geht es sacht hinab. */
export const STUFEN = [-9, -2.4, 4.6] as const;
export const fluss = (z: number): number => -0.09 * z - STUFEN.reduce((h, s) => h + 0.62 * stufe(s - 0.5, s + 0.7, z), 0);
/** Der See: Fallkante, Preisgericht und Wasser. */
export const SEE = { kante: { y: 6.6, z: -6.6 }, gericht: { y: 2.25, z: -2.7 } } as const;
const BOOTWEG: { damm: Wegpunkt[]; schnellen: Wegpunkt[]; oben: Wegpunkt[]; unten: Wegpunkt[] } = {
  damm: [[0, 0.1, 0.5, -7.5], [0.5, 0, 1.4, -5], [FLUT.oben, 0, 3.55, -1.6], [1.3, 0, 3.7, 0.4], [1.58, 0.1, 2.1, 2.6], [1.8, 0.2, 0.35, 4.3], [2.4, 0.6, 0.12, 10.6]],
  schnellen: [[2.2, -0.9, 0, -16], [2.9, 0.9, 0, -9.6], [3.5, -0.8, 0, -4], [4.1, 0.9, 0, 1.6], [4.7, -0.4, 0, 7], [5.3, 0, 0, 12.6]],
  oben: [[4.9, 0.4, SEE.kante.y + 0.05, -11.4], [5.4, 0.2, SEE.kante.y, -6.6]], unten: [[6.25, 0, 0, 1], [6.7, -0.35, 0, 1.9], [7.4, -0.95, 0, 2.3], [8.2, -1.05, 0, 2.4]],
};
const FAELLT = 5.4, PLATSCHT = 6.25;
function bootsort(t: number): Punkt3 {
  if (t < FLUT.schnitt) return aufWeg(BOOTWEG.damm, t);
  if (t < SCHNELLEN) { const p = aufWeg(BOOTWEG.schnellen, t), hopst = STUFEN.reduce((h, s) => { const u = (p.z - s) / 2.6; return h + (u > 0 && u < 1 ? 0.75 * 4 * u * (1 - u) : 0); }, 0); return { ...p, y: fluss(p.z) + hopst + 0.06 * Math.sin(t * 13) }; }
  if (t < FAELLT) return aufWeg(BOOTWEG.oben, t);
  // Im Bogen über das Gericht hinweg.
  if (t < PLATSCHT) return satz({ x: 0.2, y: SEE.kante.y, z: -6.6 }, { x: 0, y: 0, z: 1 }, 1.25, (t - FAELLT) / (PLATSCHT - FAELLT));
  const s = t - PLATSCHT; return { ...aufWeg(BOOTWEG.unten, t), y: -0.62 * federt(s, 8.5, 2.6) };
}
const bootBei = (t: number): Teil & { gier: number; neigt: number; rollt: number } => {
  const p = bootsort(t), schnell = t > FLUT.schnitt && t < SCHNELLEN, ruhig = t >= PLATSCHT ? Math.exp(-(t - PLATSCHT) * 1.5) : 1, luft = t >= FAELLT && t < PLATSCHT;
  const gier = schnell ? richtung(BOOTWEG.schnellen, t) * 1.3 + 0.18 * Math.sin(t * 5) : t >= PLATSCHT ? 0.55 * stufe(PLATSCHT + 0.1, 7.3, t) : 0.05 * Math.sin(t * 6);
  return { ...p, gier, neigt: klemme(gefaelle(bootsort, t), -0.75, 0.8) * (luft ? 0.7 : t >= PLATSCHT ? 0.25 : 0.85) + 0.05 * Math.sin(t * 7) * ruhig, rollt: (schnell ? 0.16 : 0.07) * Math.sin(t * 6.3) * ruhig };
};
const spritzer = (um: number, zahl: number, wucht: number, mehr: Partial<Fluchtmarke> = {}): Fluchtmarke => marke(um, { ...bootsort(um), y: bootsort(um).y + 0.25 }, { klang: 'bekleckst', staerke: 0.7, hoehe: 1.05, teile: { zahl, farben: WASSER, wucht, gross: 0.15 }, ...mehr });
/** Wer neben dem Boot her paddelt: seitlich, wie weit hinter ihm am Anfang und am Ende. Die erste überholt. */
const RENNER = [{ seit: 2.15, von: -2.6, bis: 1.5 }, { seit: -2.1, von: 0.6, bis: -1.4 }, { seit: 1.75, von: 1.6, bis: 2.9 }] as const;
/** Wann welche Note hochgeht. Die dritte überlegt länger. */
const NOTEN = [6.62, 6.8, 7.18] as const;

export const FLUTFILM = film(8.1, [
  { steht: 1.1, stuetzen: [
    { t: 0, ort: kam(-1.9, 1.1, 8.4), ziel: kam(0.3, 2.1, 0), offen: 36 },
    { t: 0.9, ort: kam(-2, 1, 8.8), ziel: (t) => { const p = bootsort(t); return kam(p.x * 0.5 + 0.2, p.y * 0.75 + 0.8, Math.min(3, p.z)); }, offen: 38 },
    { t: 1.5, ort: kam(-2.5, 1.1, 10.4), ziel: (t) => auf(bootsort(t), 0.9), offen: 42 },
    { t: FLUT.schnitt - 0.01, ort: kam(-3.1, 1.6, 15.2), ziel: (t) => auf(bootsort(t), 0.8), offen: 42 },
  ] },
  { steht: 3.6, stuetzen: mitfahrt(FLUT.schnitt, SCHNELLEN, [38, 42], (t, u) => { const z = aufWeg(BOOTWEG.schnellen, t).z; return kam(mische(3.7, 2.6, u), fluss(z + 4) + 2.5 - 0.3 * u, z + mische(6.2, 5.6, u)); }, (t) => { const p = aufWeg(BOOTWEG.schnellen, t); return auf({ x: p.x * 0.6, y: mische(fluss(p.z), bootsort(t).y, 0.6), z: p.z }, 0.8); }) },
  { steht: 7.4, stuetzen: [
    { t: SCHNELLEN, ort: kam(-1.5, 1.5, 10.6), ziel: (t) => auf(bootsort(t), 0.2), offen: 36 },
    { t: 5.7, ort: kam(-1.4, 1.5, 10.4), ziel: (t) => auf({ ...bootsort(t), x: 0 }, 0.3), offen: 40 },
    { t: 6.5, ort: kam(-1.1, 1.7, 10), ziel: kam(0, 1.95, 0), offen: 42 },
    { t: 8.1, ort: kam(-0.5, 1.8, 9.2), ziel: kam(0, 2.15, 0), offen: 42 },
  ] },
], (t) => {
  const b = bootBei(t), szene: Szene = t < FLUT.schnitt ? 'damm' : t < SCHNELLEN ? 'schnellen' : 'see', wild: Wildbild = { szene, boot: { ...b, faehrt: t > 1.72 && !(t >= FAELLT && t < PLATSCHT) && t < 7 } }, beweg: NonNullable<Wildbild['beweg']> = {};
  if (szene === 'damm') {
    const weit = stufe(0.1, 0.75, t), hoch = stufe(FLUT.kommt, FLUT.oben, t) * (1 - 0.72 * stufe(FLUT.bricht, 2.2, t));
    wild.damm = { weit, kurbel: weit * 3.4, druck: 1, gruen: { von: 0.5, bis: 0.75 }, strom: stufe(0.3, 1.2, t), staemme: 0, kracht: stufe(0.1, 0.3, t) * (1 - stufe(1.4, 1.9, t)) };
    // Hinter dem Damm steigt sie auf, trägt das Boot hinüber und fällt davor in sich zusammen.
    beweg.welle = { x: 0, y: 0, z: mische(-3.4, 0.5, stufe(FLUT.kommt, 1.5, t)), gross: 0.05 + 0.95 * hoch };
    wild.biber = { ort: { x: 1.62, y: 1.64, z: 0.25, gier: -0.25 }, aufgeregt: stufe(0.05, 0.25, t) };
  } else if (szene === 'schnellen') {
    const mitte = aufWeg(BOOTWEG.schnellen, t), u = (t - FLUT.schnitt) / (SCHNELLEN - FLUT.schnitt);
    wild.enten = RENNER.map(({ seit, von, bis }, i) => { const z = mitte.z + mische(von, bis, u) + 0.3 * Math.sin(t * 3 + i * 2); return { ort: { x: mitte.x * 0.3 + seit, y: fluss(z) + 0.02, z, gier: 0.1 * Math.sin(t * 4 + i), neigt: klemme(-Math.atan2(fluss(z + 0.4) - fluss(z - 0.4), 0.8), -0.5, 0.6) }, paddelt: 1, schnattert: i === 0 && t > 3.6, blick: i === 0 ? -0.5 * u : 0 }; });
  } else {
    const duckt = stufe(5.6, 5.76, t) * (1 - stufe(6.05, 6.3, t));
    wild.enten = NOTEN.map((um, i) => ({ ort: { x: (i - 1) * 1.36 + 0.05, y: SEE.gericht.y - 0.2 * duckt, z: SEE.gericht.z + (i === 1 ? -0.12 : 0.1), gier: (1 - i) * 0.16 }, schild: stufe(um, um + 0.16, t), schnattert: t > um && t < um + 0.5, blick: (i - 1) * -0.14, paddelt: 0 }));
  }
  if (szene !== 'damm') for (let i = 0; i < 8; i++) { const v = szene === 'schnellen' ? 7.5 : 0.5, lang = szene === 'schnellen' ? 34 : 5, z = (((t * v + i * lang * 0.381) % lang) + lang) % lang - (szene === 'schnellen' ? 20 : 2); beweg[`flocke${i}`] = { x: ((i * 0.618) % 1 - 0.5) * 4.6, y: szene === 'schnellen' ? fluss(z) + 0.03 : 0.02, z, gier: i * 2 + t, gross: 0.7 + 0.3 * (i % 3) }; }
  wild.beweg = beweg;
  const jubelt = t >= 6.7;
  const um = { ...b, y: b.y + (jubelt ? 0.1 : 0) }, p = aufgesessen(um, BOOTSITZ.y, BOOTSITZ.z);
  return { figur: { ...im(p), gier: b.gier, neigt: b.neigt, haltung: jubelt ? 'jubelt' : t >= FAELLT && t < PLATSCHT ? 'winkt' : 'reitet', tempo: 0 }, teile: {}, wild };
}, [
  marke(0.12, { x: 0, y: 1, z: 0 }, { klang: 'holz_bricht', staerke: 0.7, beben: 0.3, teile: { zahl: 14, farben: ['#8a6443', '#b48d62', '#ecd3a2'], wucht: 1, gross: 0.24 } }), marke(0.35, { x: 0, y: 0.6, z: 1.4 }, { klang: 'rohr_platzt', staerke: 0.9, teile: { zahl: 20, farben: WASSER, wucht: 1.2, gross: 0.18 } }), marke(0.55, { x: 1.6, y: 2.4, z: 0.2 }, { klang: 'ente_quietscht', hoehe: 0.8, staerke: 0.7 }),
  marke(1.05, { x: 0, y: 3.4, z: 0 }, { klang: 'weggeweht', staerke: 0.9 }), marke(1.35, { x: 0, y: 2.6, z: 1.4 }, { teile: { zahl: 22, farben: WASSER, wucht: 1.1, gross: 0.16 } }), spritzer(1.82, 26, 1.2, { beben: 0.35 }),
  ...STUFEN.map((s, i) => { let t = FLUT.schnitt; while (t < SCHNELLEN && aufWeg(BOOTWEG.schnellen, t).z < s + 2.7) t += 1 / 60; return spritzer(Math.min(t, SCHNELLEN - 0.05), 16, 0.95, { hoehe: 1 + i * 0.08, beben: 0.14 }); }), marke(3.7, { x: 2, y: 0.6, z: 0 }, { klang: 'ente_quietscht', hoehe: 1.15, staerke: 0.6 }), marke(4.35, { x: -2, y: 0.4, z: 4 }, { klang: 'ente_quietscht', hoehe: 1.3, staerke: 0.5 }),
  marke(FAELLT + 0.02, { ...SEE.kante, x: 0 }, { klang: 'weggeweht', staerke: 1 }), spritzer(PLATSCHT, 34, 1.4, { beben: 0.4, staerke: 1, hoehe: 0.85 }), ...NOTEN.map((um, i) => marke(um + 0.1, { x: (i - 1) * 1.3, y: 3.4, z: -2.6 }, { klang: 'ente_quietscht', hoehe: [1.1, 1.25, 0.85][i]!, staerke: 0.7 })), marke(6.95, { x: 0, y: 1, z: 2 }, { klang: 'entkommen' }),
]);
