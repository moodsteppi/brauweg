/**
 * Der Film zum Wurmloch im Planetenkasten: Der Sog zieht ihn lang wie Kaugummi, und mit einem Plopp ist er weg. Durch einen Tunnel aus Sternenlicht purzelt er hoch über dem kleinen Planeten in eine Schleuse, direkt in
 * eine zusammengebastelte Rettungskapsel. Luke zu, Faust auf den roten Knopf, und die Kapsel schießt hinunter, mit glühendem Schild, bis ein Taschentuch als Fallschirm aufgeht. Unten steigt er aus: Der
 * Planet ist so klein, dass man sieht, wie er sich unter ihm wegkrümmt, und im Himmel klebt das Alien an der Scheibe und kommt nicht heran.
 *
 * Nur Rechnen, ohne three.js; gebaut wird in wurmbau.ts, die Schatter stehen in wurmstoffe.ts. Ab dem Tunnel spielt alles in einer eigenen Kulisse hoch über der Stadt (`WURMSTUDIO`).
 */
import { AUSGAENGE } from '@brauweg/schuhkarton-kern/jagd/arena';
import { PLANETARIUM } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';
import type { Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

import { klemme, mische } from '../../../modelle/stil-haus';
import { aufWeg, type Stelle, type Wegpunkt } from '../../filmweg';
import { film, HUEFTE, R, RUND, satz, stufe, type Fluchtbild, type Fluchtmarke, type Teil } from './drehbuch';

export const WURMSTUDIO: Punkt3 = { x: -150, y: 260, z: 130 };
const im = (p: Punkt3): Punkt3 => ({ x: p.x + WURMSTUDIO.x, y: p.y + WURMSTUDIO.y, z: p.z + WURMSTUDIO.z });
const kam = (x: number, y: number, z: number): Stelle => [x + WURMSTUDIO.x, y + WURMSTUDIO.y, z + WURMSTUDIO.z];

/** Unter dieser Nummer steht der Film, solange der Kern den Ausgang noch nicht kennt. */
const OHNE_AUSGANG = 90;
export const WURMWEG = AUSGAENGE.find((d) => (d.art as string) === 'wurmloch')?.nr ?? OHNE_AUSGANG;

/** Wann was geschieht. */
const Z = { zieht: 0.35, weg: 1.08, tunnel: 1.25, schleuse: 2.5, sitzt: 3.08, zu: 3.24, drin: 3.62, knopf: 4.06, los: 4.4, faellt: 5.15, glueht: 5.35, landung: 6.75, schirm: 6.98, boden: 7.75, auf: 8.35, springt: 8.5, steht: 8.85, dauer: 9.85 } as const;
export const WURMZEITEN = Z;
/** Die Kapsel: So groß ist sie außen und so weit das Fenster, gemessen von ihrer Mitte. `unten`: Dort steht sie auf. */
export const KAPSEL = { r: 1.08, fenster: 0.56, unten: 1.16 } as const;
/** Der Planet, auf dem er landet, hat seinen höchsten Punkt im Nullpunkt der Kulisse. */
export const KUGEL = 4.7;
/** Der große rote Knopf, von der Mitte der Kapsel aus. */
export const KNOPF: Punkt3 = { x: 0, y: -0.34, z: 0.2 };
/** Die Mitte des Strudels auf dem Glas, auf der Seite zur Tür: davor ist der Rand des Tischs. */
export const STRUDEL: Punkt3 = { x: PLANETARIUM.x, y: PLANETARIUM.boden + 1.35, z: PLANETARIUM.z - PLANETARIUM.glas - 0.05 };
const RAND: Punkt3 = { x: PLANETARIUM.x - 0.1, y: PLANETARIUM.boden, z: PLANETARIUM.z - PLANETARIUM.glas - 0.3 };

export type Wurmort = 'glas' | 'tunnel' | 'schleuse' | 'sturz' | 'wiese';
/** Was von diesem Film im Bild steht. Alle Orte außer dem am Glas zählen vom Nullpunkt der Kulisse. */
export interface Wurmbild {
  ort: Wurmort;
  /** `auf`: wie weit er offen ist; `blitz`: Gerade ist jemand hindurch. Am Glas steht er im Haus. */
  strudel: (Teil & { auf: number; blitz: number }) | null;
  /** `hell`: So nah ist das Ende des Tunnels. */
  hell: number;
  /** `luke`: 0 zu, 1 offen, `null`: Die Kamera steht darin. `knopf`: wie tief er gedrückt ist. `glut`: 0 bis 1. */
  kapsel: (Teil & { luke: number | null; knopf: number; glut: number }) | null;
  /** Am Gestell in der Schleuse blinkt es rot. */
  alarm: number;
  /** Von wo man den großen Planeten sieht, im Maß seines Schatters (planet/shader.ts). */
  auge: Punkt3;
  wolken: number;
  /** Das Taschentuch: `auf` 0 bis 1, `faellt`: So weit ist es schon zusammengesunken. */
  schirm: (Teil & { auf: number; faellt: number }) | null;
  /** Das Gesicht am Himmel, samt dem Raum dahinter: wie weit es schon da ist, wie fest es sich an die Scheibe drückt und wohin es schaut. Erst wenn die Luke aufgeht, sieht man es. */
  alien: { kommt: number; platt: number; blick: number } | null;
}

// ---------------------------------------------------------------- Wo die Kapsel ist

/** Dorthin geht es hinunter, schräg von der Kamera weg. */
export const WURMHIN = { y: -0.55, z: -0.835 } as const;
const HIN = WURMHIN, KIPPT = Math.atan2(-HIN.z, -HIN.y);
/** Der Schild zeigt nach unten; um `kipp` schaut er in Flugrichtung, und um ihre eigene Achse dreht sie sich um `dreh`. Ausgegeben in den Winkeln, die auch die Figur versteht. */
export function gekippt(kipp: number, dreh: number): { gier: number; neigt: number; rollt: number } {
  const s = Math.sin(kipp), c = Math.cos(kipp), S = Math.sin(dreh), C = Math.cos(dreh);
  return { neigt: Math.asin(klemme(s * C, -1, 1)), gier: Math.atan2(S, c * C), rollt: Math.atan2(s * S, c) };
}
/** Dreht einen Punkt mit: erst um z, dann x, dann y, wie `lage`. */
function mitgedreht({ x, y, z }: Punkt3, { gier = 0, neigt = 0, rollt = 0 }: Teil): Punkt3 {
  const a = x * Math.cos(rollt) - y * Math.sin(rollt), b = x * Math.sin(rollt) + y * Math.cos(rollt), c = b * Math.cos(neigt) - z * Math.sin(neigt), d = b * Math.sin(neigt) + z * Math.cos(neigt);
  return { x: a * Math.cos(gier) + d * Math.sin(gier), y: c, z: d * Math.cos(gier) - a * Math.sin(gier) };
}
const schiesst = (t: number): number => 17 * Math.max(0, t - Z.los - 0.12) ** 1.6;
const HOEHE: readonly Wegpunkt[] = [[6.6, 0, 17, 0], [Z.schirm, 0, 11.4, 0], [Z.schirm + 0.16, 0, 10.1, 0], [Z.boden - 0.02, 0, KAPSEL.unten, 0]];
/** Zwei Hüpfer, der zweite kaum noch. */
const HUEPFT = [[Z.boden, 8.12, 0.85], [8.12, 8.32, 0.16]] as const;
const hopser = (t: number): number => { const h = HUEPFT.find(([a, b]) => t > a && t < b); if (!h) return 0; const u = (t - h[0]) / (h[1] - h[0]); return h[2] * 4 * u * (1 - u); };
function kapsel(t: number): NonNullable<Wurmbild['kapsel']> {
  const knopf = stufe(Z.knopf - 0.05, Z.knopf, t) * (1 - 0.5 * stufe(Z.knopf + 0.1, Z.knopf + 0.25, t));
  if (t < Z.los) {
    const zittert = stufe(Z.knopf, Z.knopf + 0.1, t) * 0.02, plumpst = t > Z.sitzt ? 0.07 * Math.exp(-(t - Z.sitzt) * 9) * Math.sin((t - Z.sitzt) * 30) : 0;
    return { x: Math.sin(t * 61) * zittert, y: -Math.abs(plumpst) + Math.sin(t * 77) * zittert, z: 0, gier: 0, neigt: 0, rollt: plumpst, luke: t >= Z.drin ? null : 1 - stufe(Z.sitzt, Z.zu, t) ** 2, knopf, glut: 0 };
  }
  if (t < Z.faellt) { const s = schiesst(t); return { x: 0, y: HIN.y * s, z: HIN.z * s, ...gekippt(KIPPT * stufe(Z.los, Z.los + 0.16, t), 0.95 * stufe(Z.los, Z.los + 0.16, t) + 0.4 * stufe(4.7, Z.faellt, t)), luke: 0, knopf, glut: 0.4 * stufe(Z.los + 0.1, Z.los + 0.2, t) }; }
  if (t < Z.landung) {
    const glut = stufe(Z.glueht, 5.8, t) * (1 - 0.45 * stufe(6.45, 6.7, t)), wild = 0.02 + 0.045 * glut;
    return { x: Math.sin(t * 53) * wild, y: Math.sin(t * 67 + 1) * wild, z: 0, ...gekippt(KIPPT + 0.05 * Math.sin(t * 9) * glut, 2.5 + 0.35 * (t - Z.faellt) + 0.06 * Math.sin(t * 23) * glut), luke: 0, knopf, glut };
  }
  // Am Schirm schaukelt sie, nach dem Aufprall wackelt sie aus.
  const ruck = Math.max(0, t - Z.schirm), schaukelt = t < Z.boden ? 0.26 * Math.sin(ruck * 7.5) * Math.exp(-ruck * 1.1) : 0.13 * Math.sin((t - Z.boden) * 15) * Math.exp(-(t - Z.boden) * 4);
  return { x: t < Z.boden ? -3 * schaukelt : 0, y: aufWeg(HOEHE, t).y + hopser(t), z: 0, gier: 0.25 * (1 - stufe(Z.schirm, Z.boden, t)), neigt: schaukelt * 0.3, rollt: schaukelt, luke: stufe(Z.auf, Z.auf + 0.1, t) * (1 + 0.12 * Math.sin((t - Z.auf) * 30) * Math.exp(-Math.max(0, t - Z.auf) * 9)), knopf, glut: 0.35 * (1 - stufe(Z.schirm, Z.boden, t)) };
}

// ---------------------------------------------------------------- Wo er ist

/** Wo in der Kapsel seine Hüfte ist und wo die Füße ständen. */
const SITZ: Punkt3 = { x: 0, y: -0.02, z: -0.16 };
/** Er sitzt darin wie angewachsen: Gedreht wird er um die Hüfte (figuren.ts), sie um ihre Mitte. */
function darin(k: Teil): Punkt3 { const h = mitgedreht(SITZ, k); return { x: k.x + h.x, y: k.y + h.y - HUEFTE, z: k.z + h.z }; }
/** Der Boden unter ihm: Der Planet fällt schon nach zwei Schritten merklich ab. */
export const kugelboden = (x: number, z: number): number => Math.sqrt(KUGEL * KUGEL - x * x - z * z) - KUGEL;
const WIESE = { x: 0.95, z: 1.75 } as const;

function figur(t: number): NonNullable<Fluchtbild['figur']> {
  if (t < Z.tunnel) {
    const legt = stufe(Z.zieht, 0.62, t), laeuft = klemme(t / Z.zieht), lang = 1 + 1.5 * stufe(0.5, 0.9, t), rein = stufe(0.86, Z.weg, t);
    const steht = { x: mische(RAND.x - 1.25, RAND.x - 0.15, laeuft), y: RAND.y, z: RAND.z - 0.1 }, hin = { x: STRUDEL.x, y: STRUDEL.y - HUEFTE, z: STRUDEL.z - 0.6 * lang * (1 - rein) }, hoch = satz(steht, hin, 0.1, legt);
    // Erst hebt es ihn hoch, dann liegt er mit dem Kopf voran in der Luft und wird immer länger und dünner.
    return { ...hoch, gier: mische(R, 0, legt), neigt: R * 0.96 * legt, haltung: t < Z.zieht ? 'laeuft' : t < 0.5 ? 'faellt' : 'haengt_dran', tempo: t < Z.zieht ? 4 : 1, gross: Math.max(0.02, 1 - rein), lang };
  }
  if (t < Z.schleuse) {
    const u = t - Z.tunnel, e = { x: 0.55 * Math.sin(u * 3.1), y: -0.5 + 0.4 * Math.cos(u * 2.6), z: -4.6 - 0.9 * u };
    return { ...im(e), gier: 0.6 + u * 2.2, neigt: u * 4.6, rollt: Math.sin(u * 4) * 0.5, haltung: 'faellt', tempo: 1, lang: 1 + 0.35 * (1 - stufe(0, 0.5, u)) };
  }
  const k = kapsel(t), sitz = darin(k), wie = { gier: k.gier ?? 0, neigt: k.neigt ?? 0, rollt: k.rollt ?? 0 };
  if (t < Z.sitzt) {
    // Oben aus dem Loch, einmal überschlagen und durch die offene Luke auf den Sitz.
    const u = klemme((t - Z.schleuse) / (Z.sitzt - Z.schleuse)), p = aufWeg([[0, LOCH.x, LOCH.y - 0.5, LOCH.z], [0.5, 0.5, 1.15, 1.75], [0.78, 0.1, 0.05, 1.15], [1, sitz.x, sitz.y, sitz.z]], u);
    return { ...im(p), gier: mische(1.1, 0, u), neigt: RUND * (stufe(0, 0.85, u) - 1), haltung: u < 0.72 ? 'faellt' : 'faehrt', tempo: 1 };
  }
  if (t < Z.springt) {
    const drueckt = t > Z.drin - 0.25 && t < Z.los;
    return { ...im(sitz), ...wie, haltung: drueckt ? 'haut_drauf' : t >= Z.los && t < Z.boden ? 'haelt_sich' : 'faehrt', tempo: drueckt ? stufe(Z.knopf - 0.12, Z.knopf, t) : t >= Z.los && t < Z.boden ? 1 : 0 };
  }
  const ziel = { ...WIESE, y: kugelboden(WIESE.x, WIESE.z) }, u = klemme((t - Z.springt) / (Z.steht - Z.springt)), da = t >= Z.steht, schraeg = Math.hypot(WIESE.x, WIESE.z) / KUGEL;
  // Auf einer so kleinen Kugel steht man schräg, sobald man vom höchsten Punkt weggeht.
  return { ...im(da ? ziel : satz(sitz, ziel, 0.5, u)), gier: 0.12 * u, neigt: schraeg * 0.8 * u, rollt: -schraeg * 0.3 * u, haltung: !da ? 'springt' : t < 9.25 ? 'jubelt' : 'winkt', tempo: 0 };
}
/** Das Loch in der Decke der Schleuse, durch das er hereinfällt. */
export const LOCH: Punkt3 = { x: 0.75, y: 3.1, z: 1.35 };

// ---------------------------------------------------------------- Was sonst noch zu sehen ist

/** Der Abstand zum großen Planeten: erst schwebt man darüber, dann fällt man, und zuletzt ist der Boden ganz nah. Sein Mittelpunkt wandert dabei nach unten, sonst sähe man den Horizont nicht mehr. */
function auge(t: number): Punkt3 {
  const u = klemme((t - Z.faellt) / (Z.landung - Z.faellt)), weit = 5.14 + 9 * (1 - u) ** 2.2 - 0.2 * Math.min(0, t - Z.faellt), w = t < Z.faellt ? KIPPT : mische(1.2, 0.12, stufe(5.4, 6.7, t));
  return { x: t < Z.faellt ? 0 : -2.6 * (1 - u) ** 2, y: Math.cos(w) * weit, z: Math.sin(w) * weit };
}
function strudel(t: number): Wurmbild['strudel'] {
  if (t < Z.tunnel) return { ...STRUDEL, gier: Math.PI, auf: (0.55 + 0.45 * stufe(0, 0.4, t)) * (1 - 0.75 * stufe(Z.weg, Z.tunnel, t)), gross: 1.05, blitz: stufe(0.98, Z.weg, t) * (1 - stufe(Z.weg, Z.weg + 0.12, t)) };
  if (t >= Z.schleuse && t < Z.los) return { ...LOCH, neigt: R, auf: 1 - stufe(2.85, 3.15, t), gross: 1, blitz: 1 - stufe(Z.schleuse, 2.72, t) };
  // Auch das am Himmel geht zu, und dann kommt keiner mehr nach.
  if (t >= Z.auf) return { x: -3.6, y: 4.6, z: -9, auf: 1 - stufe(9, 9.35, t), gross: 1.5, blitz: stufe(9.2, 9.3, t) };
  return null;
}
function schirm(t: number): Wurmbild['schirm'] {
  if (t < Z.landung) return null;
  const k = kapsel(t), auf = t < Z.schirm ? 0 : Math.min(1.14, stufe(0, 0.13, t - Z.schirm) * (1 + 0.14 * Math.cos((t - Z.schirm) * 16) * Math.exp(-(t - Z.schirm) * 5))), faellt = stufe(Z.boden + 0.05, 8.5, t), oben = mitgedreht({ x: 0, y: KAPSEL.r + 0.1, z: 0 }, k);
  return { x: mische(k.x + oben.x, 2, faellt), y: mische(k.y + oben.y, kugelboden(2, -0.5) + 0.14, faellt), z: mische(k.z + oben.z, -0.5, faellt), gier: 0.3 * faellt, neigt: 0, rollt: (k.rollt ?? 0) * 1.3 * (1 - faellt) - 0.42 * faellt, auf, faellt };
}
const ortVon = (t: number): Wurmort => (t < Z.tunnel ? 'glas' : t < Z.schleuse ? 'tunnel' : t < Z.faellt ? 'schleuse' : t < Z.landung ? 'sturz' : 'wiese');
function bild(t: number): Fluchtbild {
  const ort = ortVon(t);
  return {
    figur: figur(t), teile: {},
    wurm: {
      ort, strudel: strudel(t), hell: ort === 'tunnel' ? stufe(2.25, Z.schleuse, t) ** 2 + 1 - stufe(Z.tunnel, 1.36, t) : 0, kapsel: t < Z.schleuse ? null : kapsel(t), alarm: t < Z.knopf ? 0 : 0.5 + 0.5 * Math.sin((t - Z.knopf) * 26),
      auge: auge(t), wolken: stufe(5.95, Z.landung, t) * (t < Z.landung ? 1 : 0), schirm: schirm(t), alien: t >= Z.auf ? { kommt: stufe(8.35, 8.85, t), platt: stufe(8.8, 9.05, t) * (1 + 0.05 * Math.sin(t * 5)), blick: stufe(8.8, 9.2, t) } : null,
    },
  };
}

// ---------------------------------------------------------------- Die Kamera

const marke = (um: number, ort: Punkt3, mehr: Partial<Fluchtmarke>): Fluchtmarke => ({ um, ort: im(ort), ...mehr });
const K0: Punkt3 = { x: 0, y: 0, z: 0 }, FUNKEN = ['#ffd27a', '#ff9a3c', '#fff3d0'] as const, GRAS = ['#7fae66', '#a9cf8f', '#5e9258'] as const, TINTE = ['#8d6bff', '#58d6f0', '#ffffff'] as const;
const nach = (t: number): Stelle => { const k = kapsel(t); return kam(k.x, k.y - 0.05, k.z); };

export const WURMFILM = film(Z.dauer, [
  // Am Rand des Tischs, von schräg vorn: links läuft er an, rechts ist der Strudel auf dem Glas.
  { steht: 0.7, stuetzen: [
    { t: 0, ort: [STRUDEL.x - 3.9, STRUDEL.y + 0.5, STRUDEL.z - 3.4], ziel: [STRUDEL.x - 0.6, STRUDEL.y - 0.35, STRUDEL.z], offen: 44 },
    { t: 0.7, ort: [STRUDEL.x - 4.1, STRUDEL.y + 0.45, STRUDEL.z - 2.9], ziel: [STRUDEL.x - 0.1, STRUDEL.y - 0.1, STRUDEL.z - 1], offen: 44 },
    { t: 0.95, ort: [STRUDEL.x - 3.8, STRUDEL.y + 0.4, STRUDEL.z - 2.8], ziel: [STRUDEL.x - 0.1, STRUDEL.y - 0.05, STRUDEL.z - 0.95], offen: 44 },
    { t: 1.24, ort: [STRUDEL.x - 2.9, STRUDEL.y + 0.3, STRUDEL.z - 2.4], ziel: [STRUDEL.x, STRUDEL.y, STRUDEL.z], offen: 40 },
  ] },
  { steht: 1.9, stuetzen: [
    { t: Z.tunnel, ort: kam(0.3, 0.1, 0), ziel: kam(0, -0.1, -5), offen: 62 },
    { t: 1.9, ort: kam(0, 0, -0.6), ziel: kam(0.1, -0.1, -5), offen: 54 },
    { t: 2.49, ort: kam(-0.3, 0.1, -0.9), ziel: kam(0, 0, -5.5), offen: 66 },
  ] },
  // Die Schleuse: Erst sieht man das Loch in der Decke und die offene Kapsel, dann fährt sie an das Bullauge heran.
  { steht: 3.4, stuetzen: [
    { t: Z.schleuse, ort: kam(1.7, 1.2, 6.6), ziel: kam(0.1, 1.85, 0.3), offen: 54 },
    { t: 3.1, ort: kam(1.3, 0.9, 5.4), ziel: kam(0, 0.15, 0), offen: 44 },
    { t: 3.61, ort: kam(0.7, 0.4, 3.9), ziel: kam(0, 0, 0.2), offen: 42 },
  ] },
  // Durch das Fenster hinein: vorn der Knopf, dahinter er.
  { steht: 4.2, stuetzen: [
    { t: Z.drin, ort: kam(0.42, 0.42, 1.5), ziel: kam(0, 0.06, 0), offen: 54 },
    { t: Z.knopf, ort: kam(0.32, 0.38, 1.36), ziel: kam(0, 0.02, 0), offen: 52 },
    { t: 4.39, ort: kam(0.3, 0.38, 1.42), ziel: kam(0, 0.06, 0), offen: 56 },
  ] },
  { steht: 4.62, stuetzen: [
    { t: Z.los, ort: kam(2.9, 1.9, 4.6), ziel: nach, offen: 48 },
    { t: 4.75, ort: kam(2.9, 1.6, 3.9), ziel: nach, offen: 50 },
    { t: 5.14, ort: kam(2.3, 0.1, -0.4), ziel: nach, offen: 46 },
  ] },
  { steht: 5.95, stuetzen: [
    { t: Z.faellt, ort: kam(-2, 3.2, 4.9), ziel: kam(0.5, 0.35, -0.6), offen: 50 },
    { t: 5.95, ort: kam(-0.7, 3.7, 4.6), ziel: kam(0.3, 0.3, -0.9), offen: 52 },
    { t: 6.74, ort: kam(0.8, 3.3, 3.9), ziel: kam(0, 0.4, -1), offen: 60 },
  ] },
  { steht: 7.45, stuetzen: [
    { t: Z.landung, ort: kam(2.6, 1.6, 7.4), ziel: (t) => { const k = kapsel(t); return kam(k.x * 0.5, k.y + 0.9, 0); }, offen: 54 },
    { t: Z.boden, ort: kam(2.2, 1.5, 6.6), ziel: (t) => { const k = kapsel(t); return kam(k.x * 0.5, k.y * 0.8 + 0.45, 0); }, offen: 48 },
    { t: 8.34, ort: kam(1.9, 1.5, 6.1), ziel: (t) => { const k = kapsel(t); return kam(k.x * 0.5, k.y * 0.8 + 0.1, 0); }, offen: 46 },
  ] },
  // Er steigt aus, und dann zieht sie zurück, bis der ganze Planet im Bild ist und darüber das enttäuschte Gesicht.
  { steht: 9.84, stuetzen: [
    { t: Z.auf, ort: kam(1.5, 1, 5.9), ziel: kam(0.2, 0.7, 0.3), offen: 46 },
    { t: 8.9, ort: kam(1.3, 1.1, 6.5), ziel: kam(0.5, 0.9, 0.6), offen: 46 },
    { t: 9.35, ort: kam(0.6, 2, 11), ziel: kam(0.2, 2, 0), offen: 47 },
    { t: 9.84, ort: kam(0.25, 2.5, 13.2), ziel: kam(0.1, 2.3, 0), offen: 48 },
  ] },
], bild, [
  { um: 0.08, ort: STRUDEL, klang: 'wurm_sog' }, { um: 0.5, ort: STRUDEL, klang: 'wurm_dehnt' }, { um: Z.weg, ort: STRUDEL, klang: 'wurm_plopp', teile: { zahl: 16, farben: TINTE, wucht: 0.5, gross: 0.1 } },
  marke(1.27, { x: 0, y: 0, z: -4 }, { klang: 'wurm_tunnel' }),
  marke(2.52, LOCH, { klang: 'wurm_plopp', hoehe: 1.25, staerke: 0.7 }), marke(Z.sitzt, K0, { klang: 'versteck_stoff', beben: 0.12 }), marke(Z.zu, K0, { klang: 'kapsel_luke', beben: 0.15 }),
  marke(Z.knopf, K0, { klang: 'kapsel_knopf', beben: 0.15 }), marke(Z.los, K0, { klang: 'kapsel_zuendet', beben: 0.55 }), marke(4.56, { x: 0, y: -0.9, z: 0.6 }, { teile: { zahl: 22, farben: FUNKEN, wucht: 1.1, gross: 0.14 } }),
  marke(Z.faellt + 0.03, K0, { klang: 'kapsel_stuerzt' }), marke(5.7, K0, { beben: 0.3 }), marke(6.05, K0, { beben: 0.4 }), marke(6.4, K0, { beben: 0.5 }),
  marke(Z.schirm, { x: 0, y: 11, z: 0 }, { klang: 'schirm_ruck', beben: 0.3 }), marke(Z.boden, K0, { klang: 'kapsel_landet', beben: 0.65, staub: 1, teile: { zahl: 20, farben: GRAS, wucht: 1, gross: 0.15 } }), marke(8.12, K0, { klang: 'versteck_laub', staub: 0.5 }),
  marke(Z.auf, { x: 0, y: 1.2, z: 1 }, { klang: 'kapsel_luke', hoehe: 1.3, staerke: 0.7, staub: 0.4 }), marke(8.62, { x: 1, y: 1, z: 1 }, { klang: 'wiese_still' }), marke(Z.steht, { ...WIESE, y: 0 }, { klang: 'versteck_laub', staerke: 0.5 }),
  marke(9, { ...WIESE, y: 0.6 }, { klang: 'entkommen' }), marke(9.3, { x: -3.6, y: 4.6, z: -9 }, { klang: 'wurm_plopp', hoehe: 1.5, staerke: 0.5 }),
]);
