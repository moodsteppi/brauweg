/**
 * Der kurze Film, wenn man selbst sabotiert: Die Kamera fährt an den Griff heran, folgt dem, was man angestoßen hat, und sieht zu, wie es kaputtgeht. Danach ist wieder die Spielkamera
 * dran. Bei den Dominosteinen zeigt er nur den Schubs und gleitet gleich zurück: Dort will man weg sein, bevor es kracht. Nur wer drückt, sieht ihn; für alle anderen läuft dasselbe im Haus ab, aber ihr Blick gehört ihnen.
 *
 * Dazu der allerletzte: Wer zum dritten Mal gefangen wird, sieht einmal zu, wie er ins Einmachglas fällt und der Deckel zugeht (GLASFILM). Danach schaut er frei zu.
 * Und wer entkommt, sieht seine Flucht (FLUCHTFILM); wie die aussieht, steht in modelle/flucht/ablauf.ts.
 *
 * Und der zum Farbeimer in der Garage (FARBFILM): Vom Brett aus sähe man ihn nur hinter der Kante verschwinden. Von der Seite sieht man, wen er trifft.
 *
 * Und der zur Kreatur (KREATURFILM): Wer sie befreit hat, sieht, wie sie auf den Rand klettert und davonflattert. Das Alien ahnt davon noch nichts.
 *
 * Nur Rechnen: kein three.js. Wo sie wann steht, sind Stützpunkte; dazwischen fährt sie weich und nie über einen hinaus, damit sie in keinem Möbel landet (sabotagefilm.test.ts).
 */
import { MASCHINEN, MOTOR_MASS as MO, RAUMSCHIFF_MASS as RAUMSCHIFF } from '@brauweg/schuhkarton-kern/jagd/arena';
import { EIMERBRETT_MASS as EIMERBRETT, eimerlageMass, KNALLUM, LOSUM, SCHAUTUM } from '@brauweg/schuhkarton-kern/jagd/eimerplatz';
import { LOCH_MASS as LOCH } from '@brauweg/schuhkarton-kern/jagd/fliegerplatz';
import { ortIn } from '@brauweg/schuhkarton-kern/jagd/garagenplan';
import { VERSATZ } from '@brauweg/schuhkarton-kern/jagd/biosphaere';
import { hinaus } from '@brauweg/schuhkarton-kern/jagd/kreatur';
import type { MenschId, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';
import { FEHLSTART } from '@brauweg/schuhkarton-kern/jagd/werte';
import { KREATUR } from '@brauweg/schuhkarton-kern/jagd/werte';

import { insBild } from './ebene';
import { weich, type Stelle, type Stuetze } from './filmweg';
import { schiffslage, SCHLAEGT_AUF } from './flieger/schiffslage';
import { hochkant, kurz, type Kameralage } from './kamera';
import { FLUCHTEN, type Flucht } from './modelle/flucht/ablauf';
import { GLAESER, GLASPLATZ, GLASZEITEN } from './modelle/glaslage';
import { TUERBLICK } from './modelle/sabotage/badablauf';
import { PLANETARIUM } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';
import { BODENBLICK } from '@brauweg/schuhkarton-kern/jagd/inkursion';
import { AUTO, autoLage, DOMINO, FERNSEHER, HEIZREGLER, LASER, LASERZEITEN, MOTOR, PLANET, SEILZUG, WASSERHAHN, zeiten } from './modelle/sabotage/ablauf';

export const FILM = {
  /** Sekunden, in denen sie aus der Spielkamera heranfährt. */
  hin: 0.5,
  /** So viel weiter offen ist sie auf einem hochkant gehaltenen Handy: Sonst wäre vom Geschehen nur ein Streifen zu sehen. */
  hochkant: 1.55,
} as const;

const ZA = zeiten(AUTO), ZD = zeiten(DOMINO), ZL = zeiten(LASER), ZF = zeiten(FERNSEHER), ZM = zeiten(MOTOR), ZH = zeiten(WASSERHAHN), ZR = zeiten(HEIZREGLER), ZP = zeiten(PLANET), DX = MASCHINEN.domino.x, { fernseher: TV } = MASCHINEN;
const dasAuto = (vor: number) => (t: number): Stelle => { const l = autoLage(t); return [l.x, l.y + 0.45, l.z - vor]; };

/** Springt der Motor zum zweiten Mal an, geht sein Film anders weiter: Das Schiff hebt ab und kracht ins Rolltor. Bis dahin ist er derselbe. */
export const STARTFILM = 9;
const SCHIFFSTART = ZM.trifft, KRACHT = SCHIFFSTART + FEHLSTART.kracht;
export const STARTENDE = SCHIFFSTART + 5.9;
const dasSchiff = (t: number): Stelle => { const l = schiffslage(Math.max(0, t - SCHIFFSTART)); return [RAUMSCHIFF.x + l.x, 3.1 + l.y, RAUMSCHIFF.z + l.z]; };
/** Welche Nummer man wegdrückt: Wer den Film vom Motor nicht sehen will, bekommt danach auch nicht den vom Start. */
const urfilm = (nr: number | undefined): number | null => (nr === STARTFILM ? MOTOR : nr ?? null);

/** Der Film zum Glas von Mensch `id` hat die Nummer `GLASFILM + id`. */
export const GLASFILM = 10;
export const GLASENDE = 4.6;
/** Der Film zur Flucht durch Ausgang `nr` hat die Nummer `FLUCHTFILM + nr`. */
export const FLUCHTFILM = 100;
const fluchtfilm = ({ stuetzen, schnitte, steht, dauer }: Flucht): Film => ({ stuetzen, schnitte, dauer, schnitt: true, ruhig: steht.map((s, i) => [i === 0 ? 0 : schnitte[i - 1]!, s]) });
/** Über die Bücher hinweg, die davor auf dem Tisch liegen. */
const glasfilm = ({ x, y, z }: Punkt3): Film => ({
  stuetzen: [
    { t: 0, ort: [x + 1.5, y + 1.75, z + 3.3], ziel: [x, y + 2.3, z], offen: 58 },
    { t: GLASZEITEN.faellt + 0.1, ort: [x + 1.4, y + 1.8, z + 3.1], ziel: [x, y + 1.2, z], offen: 54 },
    { t: GLASZEITEN.zu + 0.1, ort: [x + 0.9, y + 1.9, z + 2.8], ziel: [x, y + 1.25, z], offen: 48 },
    { t: 3, ort: [x + 0.35, y + 1.75, z + 2.5], ziel: [x, y + 0.95, z], offen: 46 },
    { t: GLASENDE, ort: [x + 0.1, y + 1.75, z + 2.7], ziel: [x, y + 1.05, z], offen: 50 },
  ],
  ruhig: [[0, 2]],
  schnitt: true,
  dauer: GLASENDE,
});

/** Auf einem Kreis um den Glaskasten: `grad` 0 steht vor dem Hebel (zur Tür), positiv weiter nach rechts herum. */
const umDenPlaneten = (grad: number, weit: number, hoch: number): Stelle => [PLANETARIUM.x + Math.sin((grad * Math.PI) / 180) * weit, hoch, PLANETARIUM.z - Math.cos((grad * Math.PI) / 180) * weit];
const PLANETENBLICK: Stelle = [PLANETARIUM.x, (PLANETARIUM.boden + PLANETARIUM.hoehe) / 2, PLANETARIUM.z];

/** Nach allen Gläsern. Gezählt wird ab dem Augenblick, in dem sie frei ist (KreaturSicht.seit). */
export const KREATURFILM = 30;
export const KREATURENDE = KREATUR.raus + 0.45;
/** Ein Ort im eigenen Maß des großen Terrariums (biosphaere.ts). */
const beimGlas = (x: number, y: number, z: number): Stelle => [x + VERSATZ.x, y + VERSATZ.y, z + VERSATZ.z];
/** Wo ihr Kopf ist, während sie hinausklettert. */
const dieKreatur = (t: number): Stelle => { const o = hinaus(Math.min(1, t / KREATUR.raus)); return [o.x, o.y + 0.5, o.z]; };

/** Gezählt wird ab dem Druck. Am Ende gleitet sie zurück; laufen kann man da schon wieder. */
export const FARBFILM = 40;
const HEIM = 0.55;
export const FARBENDE = SCHAUTUM + HEIM;
/** Sie folgt dem Eimer hinunter, aber nicht ganz so tief: Dann bleibt das Brett mit dem, der ihm nachschaut, am oberen Rand im Bild. */
const derEimer = (t: number): Stelle => { const { x, y, z } = eimerlageMass({ lage: 'kippt', seit: 0, mal: 1 }, t).mitte; return [x - 0.2, EIMERBRETT.y + 0.4 + (y - EIMERBRETT.y - 0.4) * 0.6, z]; };

interface Film {
  stuetzen: readonly Stuetze[];
  ruhig: readonly (readonly [ab: number, stuetze: number])[];
  /** So viele Sekunden vor dem Ende macht sie sich auf den Weg zurück in die Spielkamera. Ohne das endet er mit einem Schnitt. */
  heim?: number;
  /** Fängt mit einem Schnitt an: Sein Ort liegt ganz woanders im Haus, dorthin zu fahren ginge durch die Wände. */
  schnitt?: boolean;
  /** Zu diesen Zeiten springt sie mitten im Film. Dazwischen zählen nur die Stützen dieser einen Einstellung. */
  schnitte?: readonly number[];
  /** Ohne das dauert er so lange wie die Sabotage dieser Nummer. */
  dauer?: number;
  /** Er spielt in der Garage: Alle Orte zählen in ihrem Plan (garagenplan.ts im Kern). */
  imPlan?: boolean;
}
/** Je Sabotage und je Glas. `ruhig`: Wer weniger Bewegung eingestellt hat, sieht nur diese stehenden Bilder, jedes ab seiner Zeit, mit einer Blende dazwischen. */
const FILME: Readonly<Record<number, Film>> = {
  ...Object.fromEntries(GLAESER.map((id) => [GLASFILM + id, glasfilm(GLASPLATZ[id])])),
  ...Object.fromEntries(Object.entries(FLUCHTEN).map(([nr, f]) => [FLUCHTFILM + Number(nr), fluchtfilm(f)])),
  [AUTO]: {
    stuetzen: [
      { t: 0, ort: [30.1, 1.5, 12.5], ziel: [31.8, 0.7, 11.1], offen: 50 },
      { t: ZA.los - 0.12, ort: [30.2, 1.15, 12.0], ziel: [31.85, 0.65, 11.0], offen: 44 },
      { t: ZA.los + 0.4, ort: [30.45, 1.15, 11.1], ziel: dasAuto(0.3), offen: 54 },
      { t: ZA.los + 0.95, ort: [30.5, 0.95, 8.6], ziel: dasAuto(0.4), offen: 56 },
      { t: ZA.trifft - 0.45, ort: [30.2, 0.95, 6.2], ziel: dasAuto(0.5), offen: 58 },
      { t: ZA.trifft, ort: [30.0, 1.4, 4.3], ziel: [31.4, 1.9, 0.5], offen: 58 },
      { t: ZA.trifft + 0.5, ort: [30.1, 1.5, 3.8], ziel: [31.45, 1.6, 0.6], offen: 54 },
      { t: ZA.ende, ort: [30.0, 1.75, 4.1], ziel: [31.5, 1.1, 0.8], offen: 52 },
    ],
    ruhig: [[0, 1], [ZA.los + 0.7, 5]],
  },
  [DOMINO]: {
    stuetzen: [
      { t: 0, ort: [21.3, 1.3, 30.3], ziel: [DX, 0.8, 29.85], offen: 50 },
      { t: 0.75, ort: [21.1, 1.5, 30.15], ziel: [DX, 0.95, 29.7], offen: 46 },
      { t: ZD.ende, ort: [21.9, 2.3, 29.8], ziel: [DX, 1.7, 28.4], offen: 56 },
    ],
    ruhig: [[0, 1]],
    heim: 0.55,
  },
  [LASER]: {
    stuetzen: [
      { t: 0, ort: [43.1, 1.25, 38.6], ziel: [41.6, 0.9, 36.5], offen: 48 },
      { t: ZL.los - 0.05, ort: [42.7, 0.95, 38.1], ziel: [41.6, 0.9, 36.5], offen: 42 },
      { t: ZL.los + 0.32, ort: [43.6, 2.4, 39.6], ziel: [43.2, 2.4, 36], offen: 56 },
      { t: ZL.los + 0.6, ort: [44.3, 3.0, 39.2], ziel: [46.4, 2.4, 36], offen: 56 },
      { t: LASERZEITEN.schuss, ort: [45.4, 3.4, 38.3], ziel: [54, 2.4, 36], offen: 58 },
      { t: LASERZEITEN.da + 0.1, ort: [55.4, 3.3, 37.9], ziel: [63.4, 2.5, 36], offen: 52 },
      { t: ZL.trifft - 0.05, ort: [59.3, 3.2, 37.6], ziel: [63.4, 2.45, 36], offen: 46 },
      { t: ZL.trifft + 0.35, ort: [58.2, 3.3, 37.7], ziel: [62.9, 2.1, 35.6], offen: 54 },
      { t: ZL.ende, ort: [57.8, 3.5, 37.8], ziel: [62.5, 1.5, 35.4], offen: 52 },
    ],
    ruhig: [[0, 1], [ZL.los, 3], [LASERZEITEN.schuss, 6]],
  },
  // Über seine Schulter auf den Knopf, dann zurück, bis das ganze Bild zu sehen ist.
  [FERNSEHER]: {
    stuetzen: [
      { t: 0, ort: [13.7, 4.3, 40.9], ziel: [TV.knopf.x, 3.4, 43], offen: 46 },
      { t: ZF.los - 0.15, ort: [13.9, 4.1, 41.2], ziel: [TV.knopf.x, 3.5, 43], offen: 42 },
      { t: ZF.trifft, ort: [13.2, 4.7, 38.6], ziel: [12.9, 4.6, 43.3], offen: 54 },
      { t: ZF.trifft + 0.7, ort: [12.4, 5.0, 36.4], ziel: [TV.x, 5.0, 43.3], offen: 56 },
      { t: ZF.ende, ort: [12.1, 5.2, 35.9], ziel: [TV.x, 5.0, 43.3], offen: 54 },
    ],
    ruhig: [[0, 1], [ZF.trifft - 0.05, 3]],
  },
  // Der Deckel geht auf, sie schaut über den Rand direkt in die Kamera, flattert über den Felsen, stemmt die große Klappe auf und ist im Zimmer.
  [KREATURFILM]: {
    stuetzen: [
      { t: 0, ort: beimGlas(9.6, 4.6, 16.9), ziel: beimGlas(8.1, 1.4, 14.4), offen: 52 },
      { t: 0.95, ort: beimGlas(9.3, 4.4, 17.1), ziel: beimGlas(8.3, 2.4, 14.8), offen: 48 },
      { t: 1.6, ort: beimGlas(9.1, 3.9, 17.5), ziel: dieKreatur, offen: 40 },
      { t: 2.2, ort: beimGlas(9.2, 3.9, 17.5), ziel: dieKreatur, offen: 38 },
      { t: 2.9, ort: beimGlas(11.6, 4.3, 18.6), ziel: dieKreatur, offen: 50 },
      // Über den Wäschekorb hinweg, der vor der Klappe steht.
      { t: 3.5, ort: beimGlas(18.8, 2.7, 19.6), ziel: dieKreatur, offen: 46 },
      { t: 4.1, ort: beimGlas(18.5, 2.6, 19.1), ziel: dieKreatur, offen: 44 },
      { t: KREATURENDE, ort: beimGlas(18.9, 2.8, 19.7), ziel: dieKreatur, offen: 54 },
    ],
    ruhig: [[0, 1], [2, 3], [5, 7]],
    heim: 0.5,
    dauer: KREATURENDE,
  },
  // Erst von der Seite, wie er stemmt; dann weicht sie über die Treppe zurück, bis Brett, Eimer und Boden zugleich zu sehen sind.
  [FARBFILM]: {
    imPlan: true,
    stuetzen: [
      { t: 0, ort: [55.5, 6.5, 50.4], ziel: derEimer, offen: 50 },
      { t: LOSUM - 0.2, ort: [56.0, 5.7, 52.4], ziel: derEimer, offen: 50 },
      { t: KNALLUM, ort: [56.7, 4.6, 55.4], ziel: derEimer, offen: 56 },
      { t: FARBENDE, ort: [56.9, 4.7, 56.0], ziel: [52.9, 2.3, 51.4], offen: 58 },
    ],
    ruhig: [[0, 1], [LOSUM, 3]],
    heim: HEIM,
    dauer: FARBENDE,
  },
  // Dicht am Griff, solange er zieht. Springt der Motor an, steigt sie zwischen den Rippen der Haube hinaus und schaut von draußen zu, wie die Motorplatte auffliegt.
  [MOTOR]: {
    imPlan: true,
    stuetzen: [
      { t: 0, ort: [52.0, 3.75, 57.9], ziel: [MO.x, 2.75, 56.1], offen: 50 },
      { t: SEILZUG.ab[2], ort: [51.9, 3.5, 57.6], ziel: [MO.x, 2.8, 56.0], offen: 44 },
      { t: ZM.los + 0.05, ort: [52.2, 4.1, 57.7], ziel: [MO.x, 2.9, 55.4], offen: 52 },
      { t: ZM.los + 0.62, ort: [55.2, 4.9, 55.2], ziel: [MO.x + 1.2, 2.9, 54.0], offen: 58 },
      { t: ZM.trifft + 0.75, ort: [55.9, 3.5, 50.6], ziel: [52.2, 3.0, 53.2], offen: 58 },
      { t: ZM.ende, ort: [56.6, 4.2, 49.6], ziel: [51.6, 3.5, 54.0], offen: 60 },
    ],
    ruhig: [[0, 1], [ZM.trifft - 0.05, 5]],
  },
  // Über das Wasser auf das Rad. Kommt der Schwall, weicht sie zurück, bis man die halbe Wanne sieht.
  [WASSERHAHN]: {
    stuetzen: [
      { t: 0, ort: [9.0, 6.1, 58.6], ziel: [7.6, 5.0, 60.6], offen: 50 },
      { t: ZH.los - 0.1, ort: [8.8, 5.8, 58.9], ziel: [7.7, 5.0, 60.7], offen: 46 },
      { t: ZH.trifft + 0.1, ort: [11.6, 6.1, 58.6], ziel: [9.4, 4.6, 60.8], offen: 52 },
      { t: ZH.trifft + 1, ort: [14.2, 6.6, 58.5], ziel: [10.2, 4.2, 60.8], offen: 58 },
      { t: ZH.ende, ort: [15.0, 7.0, 58.3], ziel: [10.8, 4.0, 60.8], offen: 58 },
    ],
    ruhig: [[0, 1], [ZH.trifft - 0.05, 3]],
  },
  // Das letzte Ziel liegt vor der Tür und nicht dahinter: Was zwischen Kamera und Ziel steht, löst sich auf, und das wären die Tür und die Rohre daneben.
  // Über die Schulter aufs Rad, dann ganz nah an den Zeiger. Fliegt das Ventil auf, weicht sie zurück, und zuletzt schaut sie zwischen den klopfenden Rohren durch die große Tür: Jetzt hat das ganze Haus etwas davon.
  [HEIZREGLER]: {
    stuetzen: [
      { t: 0, ort: [31.1, 1.7, 51.45], ziel: [33.1, 1.1, 49.9], offen: 46 },
      { t: ZR.los - 0.15, ort: [31.3, 1.65, 51.35], ziel: [33.15, 1.3, 49.9], offen: 38 },
      { t: ZR.trifft - 0.3, ort: [31.7, 1.8, 50.95], ziel: [33.25, 1.55, 49.85], offen: 34 },
      { t: ZR.trifft + 0.2, ort: [31.1, 2.1, 50.95], ziel: [34.2, 2.35, 49.1], offen: 58 },
      { t: TUERBLICK, ort: [30.8, 2.1, 50.9], ziel: [33.9, 2.5, 48.7], offen: 60 },
      { t: TUERBLICK + 0.65, ort: [30.9, 2, 51.15], ziel: [30.1, 1.9, 47.4], offen: 62 },
      { t: ZR.ende, ort: [31, 1.95, 51.35], ziel: [30.16, 1.85, 47.4], offen: 60 },
    ],
    ruhig: [[0, 1], [ZR.los + 0.3, 2], [ZR.trifft - 0.05, 3], [TUERBLICK + 0.3, 5]],
  },
  // Über die Schulter auf den Hebel, Totale am Kasten, Eintauchen (dahinter der Bodenblick, den die Szene zeigt), zurück zur Berührung, ganz nah an die Naht und für den weißen Kern wieder weit.
  [PLANET]: {
    stuetzen: [
      { t: 0, ort: umDenPlaneten(30, 3.4, 4.6), ziel: [PLANETARIUM.hebel.x, PLANETARIUM.hebel.y + 0.4, PLANETARIUM.hebel.z], offen: 50 },
      { t: ZP.los, ort: umDenPlaneten(20, 4.4, 4.8), ziel: PLANETENBLICK, offen: 54 },
      { t: ZP.los + 1.7, ort: umDenPlaneten(5, 4.0, 4.7), ziel: PLANETENBLICK, offen: 52 },
      { t: ZP.los + BODENBLICK.von, ort: umDenPlaneten(0, 2.1, 3.9), ziel: PLANETENBLICK, offen: 40 },
      { t: ZP.los + BODENBLICK.bis, ort: umDenPlaneten(-20, 4.4, 4.9), ziel: PLANETENBLICK, offen: 54 },
      { t: ZP.los + 7.8, ort: umDenPlaneten(-24, 4.1, 4.8), ziel: PLANETENBLICK, offen: 52 },
      { t: ZP.los + 7.8, ort: umDenPlaneten(-28, 2.5, 4.1), ziel: PLANETENBLICK, offen: 36 },
      { t: ZP.los + 8.6, ort: umDenPlaneten(-34, 2.3, 4.0), ziel: PLANETENBLICK, offen: 34 },
      { t: ZP.los + 8.6, ort: umDenPlaneten(-40, 4.6, 5.1), ziel: PLANETENBLICK, offen: 58 },
      { t: ZP.ende, ort: umDenPlaneten(-55, 5.0, 5.2), ziel: PLANETENBLICK, offen: 60 },
    ],
    schnitte: [ZP.los + BODENBLICK.bis, ZP.los + 7.8, ZP.los + 8.6],
    ruhig: [[0, 0], [ZP.los + 0.1, 1], [ZP.trifft - 0.1, 4]],
  },
  // Sie flieht zur Südseite, sieht zu, wie es stottert und abhebt, schwenkt ihm nach zum Tor und wieder zurück, bis es liegt. Zuletzt schaut sie durch das Loch in den Himmel.
  [STARTFILM]: {
    imPlan: true,
    stuetzen: [
      { t: 0, ort: [52.0, 3.75, 57.9], ziel: [MO.x, 2.75, 56.1], offen: 50 },
      { t: SEILZUG.ab[2], ort: [51.9, 3.5, 57.6], ziel: [MO.x, 2.8, 56.0], offen: 44 },
      { t: ZM.los + 0.05, ort: [52.2, 4.1, 57.7], ziel: [MO.x, 2.9, 55.4], offen: 52 },
      { t: SCHIFFSTART + 0.15, ort: [55.6, 5.0, 58.3], ziel: dasSchiff, offen: 60 },
      { t: SCHIFFSTART + 0.75, ort: [57.0, 4.6, 61.2], ziel: dasSchiff, offen: 64 },
      { t: SCHIFFSTART + FEHLSTART.schiesst - 0.1, ort: [56.5, 4.2, 62.0], ziel: dasSchiff, offen: 60 },
      { t: KRACHT, ort: [56.0, 4.3, 62.0], ziel: dasSchiff, offen: 66 },
      { t: SCHIFFSTART + SCHLAEGT_AUF, ort: [57.0, 4.7, 61.4], ziel: dasSchiff, offen: 62 },
      { t: SCHIFFSTART + FEHLSTART.liegt + 0.15, ort: [57.0, 4.9, 61.0], ziel: [50.8, 3.0, 56.8], offen: 62 },
      { t: SCHIFFSTART + 5.2, ort: [56.4, 5.8, 58.6], ziel: [LOCH.x, LOCH.y - 0.4, LOCH.z + 0.2], offen: 58 },
      { t: STARTENDE, ort: [57.4, 6.4, 57.0], ziel: [LOCH.x, LOCH.y, LOCH.z], offen: 52 },
    ],
    ruhig: [[0, 1], [SCHIFFSTART - 0.05, 4], [KRACHT - 0.05, 6], [SCHIFFSTART + FEHLSTART.liegt, 8], [SCHIFFSTART + 5.0, 9]],
    dauer: STARTENDE,
  },
};

/** Die Stützpunkte stehen in den Höhen der Regeln. In der Garage liegt das Bild tiefer. */
const punktIn = (imPlan = false) => ([x, y, z]: Stelle): Punkt3 => insBild(imPlan ? ortIn({ x, y, z }) : { x, y, z }), GRAD = Math.PI / 180;

function lageAus(ort: Punkt3, ziel: Punkt3, offen: number, seiten: number): Kameralage {
  const x = ziel.x - ort.x, y = ziel.y - ort.y, z = ziel.z - ort.z, k = 1 + (FILM.hochkant - 1) * hochkant(seiten);
  return { ort, gier: Math.atan2(x, z), neigung: -Math.atan2(y, Math.hypot(x, z)), oeffnung: (2 * Math.atan(Math.tan((offen * GRAD) / 2) * k)) / GRAD };
}
/** Wo die Filmkamera `t` Sekunden nach dem Druck steht. `ziel`: worauf sie schaut. */
export function filmlage(nr: number, t: number, seiten: number, ruhig = false): Kameralage & { ziel: Punkt3 } {
  const { stuetzen: alle, ruhig: bilder, schnitte = [], imPlan } = FILME[nr]!, punkt = punktIn(imPlan), ab = schnitte.filter((s) => s <= t).at(-1) ?? 0, bis = schnitte.find((s) => s > t) ?? Infinity, stuetzen = ruhig ? alle : alle.filter((s) => s.t >= ab && s.t < bis), bei = (z: Stuetze['ziel']): Stelle => (typeof z === 'function' ? z(t) : z);
  if (ruhig) {
    const s = stuetzen[bilder.filter(([ab]) => ab <= t).at(-1)?.[1] ?? 0]!, ziel = punkt(typeof s.ziel === 'function' ? s.ziel(s.t) : s.ziel), ort = punkt(s.ort);
    return { ...lageAus(ort, ziel, s.offen, seiten), ziel };
  }
  const zeit = stuetzen.map((s) => s.t), durch = (w: (s: Stuetze) => number): number => weich(zeit, stuetzen.map(w), t);
  const ort = punkt([durch((s) => s.ort[0]), durch((s) => s.ort[1]), durch((s) => s.ort[2])]), ziel = punkt([durch((s) => bei(s.ziel)[0]), durch((s) => bei(s.ziel)[1]), durch((s) => bei(s.ziel)[2])]);
  return { ...lageAus(ort, ziel, durch((s) => s.offen), seiten), ziel };
}
/** Bei welchem stehenden Bild man ist: Wechselt es, wird überblendet. */
const bildnummer = (nr: number, t: number): number => FILME[nr]!.ruhig.filter(([ab]) => ab <= t).length;

/** Ist er vorbei? */
export const filmende = (nr: number): number => FILME[nr]?.dauer ?? zeiten(nr).ende;

export interface Filmauftrag { nr: number; t: number }
export interface Filmbild { lage: Kameralage; ziel: Punkt3 }

/** Auf halbem Weg von einer Lage zur anderen. */
export const zwischen = (a: Kameralage, b: Kameralage, k: number): Kameralage => {
  const m = (x: number, y: number): number => x + (y - x) * k;
  return { ort: { x: m(a.ort.x, b.ort.x), y: m(a.ort.y, b.ort.y), z: m(a.ort.z, b.ort.z) }, gier: a.gier + kurz(b.gier - a.gier) * k, neigung: m(a.neigung, b.neigung), oeffnung: m(a.oeffnung, b.oeffnung) };
};

/** Merkt sich, ob er läuft. Einmal je Bild gefragt. */
export class Sabotagefilm {
  private laeuft: { nr: number; von: Kameralage; war: number } | null = null;
  /** Diesen hat man weggedrückt: Er fängt nicht wieder an. */
  private aus: number | null = null;

  constructor(/** Am Gerät ist weniger Bewegung eingestellt. */ private readonly ruhig = false) {}

  get an(): boolean { return this.laeuft !== null; }
  /** Steht sie in einem Fluchtfilm, also weit weg vom Haus? */
  get weitDraussen(): boolean { return this.laeuft !== null && this.laeuft.nr >= FLUCHTFILM; }
  abbrechen(): void { this.aus = urfilm(this.laeuft?.nr) ?? this.aus; }
  /** Zeigt er das? Nicht, wenn es vorbei oder weggedrückt ist. */
  soll(a: Filmauftrag | null): a is Filmauftrag { return a !== null && urfilm(a.nr) !== this.aus && a.t < filmende(a.nr); }
  /** Springt die Ansicht im nächsten Bild? Dann braucht es vorher eines von der alten. */
  blendet(a: Filmauftrag | null): boolean {
    if (!this.soll(a)) return this.laeuft !== null;
    return (this.laeuft?.nr !== a.nr && FILME[a.nr]!.schnitt === true) || (this.ruhig && (this.laeuft === null || bildnummer(a.nr, a.t) !== this.laeuft.war));
  }
  /** `spielkamera`: wo sie ohne den Film stünde; `zuletzt`: wo sie im letzten Bild stand. `null`: Es läuft keiner. */
  bild(a: Filmauftrag | null, spielkamera: Kameralage, zuletzt: Kameralage | null, seiten: number): Filmbild | null {
    if (urfilm(a?.nr) !== this.aus) this.aus = null;
    if (!this.soll(a)) { this.laeuft = null; return null; }
    if (this.laeuft?.nr !== a.nr) this.laeuft = { nr: a.nr, von: zuletzt ?? spielkamera, war: 0 };
    this.laeuft!.war = bildnummer(a.nr, a.t);
    const l = filmlage(a.nr, a.t, seiten, this.ruhig), u = this.ruhig || FILME[a.nr]!.schnitt ? 1 : Math.min(1, a.t / FILM.hin), k = u * u * (3 - 2 * u);
    const { heim } = FILME[a.nr]!, rest = heim && !this.ruhig ? Math.min(1, (filmende(a.nr) - a.t) / heim) : 1;
    if (rest < 1) return { ziel: l.ziel, lage: zwischen(spielkamera, l, rest * rest * (3 - 2 * rest)) };
    return { ziel: l.ziel, lage: k >= 1 ? l : zwischen(this.laeuft!.von, l, k) };
  }
}
