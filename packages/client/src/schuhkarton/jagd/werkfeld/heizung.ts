/**
 * Die Schalttafel der Heizung von vorn: vier dicke Glasrohre voll heißem Wasser, unten quer hindurch das Verbindungsrohr, darunter je Ventil ein Handrad. Wie hoch es überall stehen
 * soll, sagen ein Messingring um jedes Rohr und eine Linie quer über die Tafel: So sieht man auf einen Blick, welches zu voll ist.
 */
import { SPIEL } from '@brauweg/schuhkarton-kern/jagd/werte';

import { FARBE } from '../../farben';
import type { Ort } from './lage';
import type { Modell, Teil } from './modell';
import { eckig, oval } from './pfad';

const { rohre: ROHRE, voll: VOLL, soll: SOLL } = SPIEL.heizung;
/** `oben`, `unten`: So weit reicht das Glas. `quer`: Mitte vom Verbindungsrohr. `rad`: die drei Handräder. `nah`: So weit daneben zählt ein Finger noch, nach links und rechts, nach oben und nach unten. */
export interface Heiztafel { rohr: readonly number[]; oben: number; unten: number; quer: number; rad: readonly Ort[]; nah: { x: number; hoch: number; runter: number }; ventil: Ort; ruht: Ort; wand: readonly [number, number, number, number] }
const tafel = (x0: number, je: number, radY: number, l: Omit<Heiztafel, 'rohr' | 'rad'>): Heiztafel => {
  const rohr = Array.from({ length: ROHRE }, (_, i) => x0 + i * je);
  return { ...l, rohr, rad: rohr.slice(0, -1).map((x) => ({ x: x + je / 2, y: radY })) };
};
export const QUER: Heiztafel = tafel(141, 146, 300, { oben: 84, unten: 212, quer: 240, nah: { x: 73, hoch: 74, runter: 60 }, ventil: { x: 646, y: 92 }, ruht: { x: 392, y: 330 }, wand: [64, 40, 632, 316] });
export const HOCH: Heiztafel = tafel(211.5, 99, 342, { oben: -16, unten: 226, quer: 262, nah: { x: 49.5, hoch: 92, runter: 78 }, ventil: { x: 360, y: -84 }, ruht: { x: 392, y: 430 }, wand: [164, -122, 392, 536] });
/** Halbmesser vom Glas und vom Handrad. */
export const GLAS = 23, RAD = 42;
/** So weit dreht sich ein Rad mit jedem Stück Wasser (Grad). */
export const JE_DRUCK = 90;
/** Mitte der Rohre vor der Tafel, und die Oberseite der Räder. */
export const DAVOR = 26, OBENAUF = 84;
/** Wie hoch ein Füllstand ist, als Stelle auf dem Feld. */
export const pegel = (l: Heiztafel, stand: number): number => l.unten - ((l.unten - l.oben) * stand) / VOLL;

const MESSING = '#d9a441', DUNKEL = '#a8742a', HELL = '#ffe9ad', HEISS = '#f4743b', SCHAUM = '#ffc36b', NACHT = '#3b2c33';
const glueht = (farbe: string, licht: readonly [number, number] = [0.4, 0.4]): { farbe: string; licht: readonly [number, number]; linie: number } => ({ farbe, licht, linie: 0 });
/** In Hundertsteln gebaut und dann gestreckt. */
const SAEULE = 100;
export const BLASEN = 5, TROPFEN = 7, WOLKEN = 11;

export interface Heizteile {
  wasser: Teil[]; spiegel: Teil[]; blasen: Teil[][]; /** Die Messingkappen oben auf dem Glas: Am Ende atmen sie auf. */ kappen: Teil[]; gut: Teil[]; leuchtet: Teil[];
  raeder: Teil[]; pfeile: Teil[]; gleich: Teil[]; tropfen: Teil[]; deckel: Teil; wolken: Teil[]; zeiger: Teil; hauch: Teil[];
}
export function baueHeiztafel(m: Modell, hoch: boolean): Heizteile {
  const l = hoch ? HOCH : QUER, [x0, y0, b, h] = l.wand, ziel = pegel(l, SOLL), links = l.rohr[0]!, rechts = l.rohr.at(-1)!, r = GLAS;
  m.stueck(() => {
    // Rot lackiertes Blech mit Messingrand: Davor leuchten Glas und Wasser.
    m.pappe(eckig(x0 - 9, y0 - 9, b + 18, h + 18, 26), { farbe: MESSING, muster: 'stift' }, { z: -4, dick: 12, rand: DUNKEL });
    m.pappe(eckig(x0 + 5, y0 + 5, b - 10, h - 10, 18), { farbe: '#2f6a6d', muster: 'stift' }, { z: 0, dick: 5 });
    for (const x of [x0 + 20, x0 + b - 20]) for (const y of [y0 + 20, y0 + h - 20]) { m.rund(x, y, 0, [[0, 0], [8, 0], [7, 4], [0, 6]], MESSING, { ecken: 12 }); m.strich(`M${x - 4} ${y - 3}L${x + 4} ${y + 3}`, DUNKEL, 2.4, 6.6); }
  });
  m.stueck(() => {
    // Die Ziellinie läuft quer über alles, mit je einem Pfeil am Rand. Hell auf dunkel, dazu gestrichelt: Sie hängt nicht an einer Farbe.
    const strecke = `M${links - r - 4} ${ziel}H${rechts + r + 4}`;
    m.strich(strecke, FARBE.tinte, 11, 1.2); for (let x = links - r - 2; x < rechts + r; x += 18) m.strich(`M${x} ${ziel}H${Math.min(x + 11, rechts + r + 2)}`, glueht(HELL, [0.3, 0.3]), 5.4, 2);
    for (const s of [-1, 1]) { const x = s < 0 ? links - r - 8 : rechts + r + 8; m.pappe(`M${x} ${ziel}L${x + s * 15} ${ziel - 12}V${ziel + 12}Z`, { farbe: '#ffcf4d', licht: [0.2, 0.2] }, { z: 9, dick: 6 }); }
  });
  // Das Verbindungsrohr, ebenfalls aus Glas: Darin sieht man es hinüberlaufen.
  m.stueck(() => {
    m.schatten((links + rechts) / 2, l.quer + 12, 2, rechts - links + 60, 46, 0.35, 'kasten');
    m.schlauch(`M${links} ${l.quer}H${rechts}`, 13, { farbe: HEISS, licht: [0.25, 0.25] }, { z: DAVOR, ecken: 14 });
    m.strich(`M${links + 30} ${l.quer - 6}H${rechts - 30}`, glueht('#ffd9a8'), 3.4, DAVOR + 13.4);
    // An jedem Ventil sitzt eine Muffe, von ihr führt die Spindel hinunter zum Rad.
    for (const p of l.rad) { m.schlauch(`M${p.x} ${l.quer + 4}V${p.y}`, 7, DUNKEL, { z: DAVOR + 4, ecken: 9 }); }
  });
  l.rohr.forEach((x) => m.stueck(() => {
    m.schatten(x + 8, (l.oben + l.unten) / 2 + 6, 1.5, 2 * r + 26, l.unten - l.oben + 46, 0.34, 'kasten');
    // Das leere Glas ist dunkel, so hebt sich das Volle davon ab. Rund und einen Hauch schmaler als das Wasser: Flach dahinter verschöbe es sich, sobald man schräg darauf sieht.
    m.gedreht(x, l.unten + 4, DAVOR, [[0, 0], [r - 1.6, 0], [r - 1.6, l.unten - l.oben + 8], [0, l.unten - l.oben + 8]], { farbe: NACHT, muster: 'stift' }, { ecken: 20, hart: 0 });
    // Eine Marke je Stück, damit man zählen kann, wie viel noch fehlt.
    for (let s = 1; s < VOLL; s++) if (s !== SOLL) m.strich(`M${x + r + 5} ${pegel(l, s)}H${x + r + 13}`, HELL, 3, 1.6);
    // Der Glanz liegt auf der Rundung, also links weiter hinten.
    m.strich(`M${x - 14} ${l.oben + 10}V${l.unten - 14}`, glueht('#ffffff', [0.5, 0.5]), 5, DAVOR + 21); m.strich(`M${x - 6} ${l.oben + 20}V${l.oben + 20 + (hoch ? 60 : 30)}`, glueht('#ffffff', [0.5, 0.5]), 2.6, DAVOR + r + 2);
    // Der Ring ums Rohr, genau dort, wo es stehen soll.
    m.gedreht(x, ziel, DAVOR, [[r + 1, -4], [r + 5.5, -4.6], [r + 6.5, 0], [r + 5.5, 4.6], [r + 1, 4]], { farbe: '#ffcf4d', licht: [0.12, 0.12] }, { ecken: 22 });
    // Der Fuß sitzt auf dem Verbindungsrohr.
    m.gedreht(x, l.quer + 15, DAVOR, [[0, 0], [19, 0], [21, 4], [21, 20], [r + 7, 25], [r + 7, l.quer + 15 - l.unten + 5], [r + 2, l.quer + 15 - l.unten + 9], [0, l.quer + 15 - l.unten + 9]], MESSING, { ecken: 20 });
    m.strich(`M${x - 11} ${l.quer + 4}V${l.quer - 8}`, glueht(HELL, [0.2, 0.2]), 4, DAVOR + 21.6);
  }));
  // Das Überdruckventil: ein Stutzen mit Deckel und darunter die Uhr, deren Zeiger bis zum Schluss im Roten zittert.
  const v = l.ventil, uhr = hoch ? { x: v.x + 92, y: v.y + 2 } : { x: v.x, y: v.y + 74 };
  m.stueck(() => {
    if (hoch) m.schlauch(`M${v.x - 100} ${v.y + 30}H${uhr.x}V${v.y + 20}`, 7, MESSING, { z: 14, ecken: 10 }); else m.schlauch(`M${v.x} ${v.y + 30}V${l.quer}H${rechts + 10}`, 7, MESSING, { z: 14, ecken: 10 });
    m.gedreht(v.x, v.y + 34, 22, [[0, 0], [20, 0], [20, 8], [13, 12], [13, 26], [19, 30], [19, 36], [0, 36]], MESSING, { ecken: 18 });
    m.rund(uhr.x, uhr.y, 8, [[0, 0], [27, 0], [27, 12], [22, 15], [0, 15]], MESSING, { ecken: 24 });
    m.blatt(oval(uhr.x, uhr.y, 20.5), FARBE.creme, 24, 1.4);
    m.strich(`M${uhr.x + 4} ${uhr.y - 14.5}A15 15 0 0 1 ${uhr.x + 15} ${uhr.y + 1}`, FARBE.terrakotta, 6, 24.8); m.strich(`M${uhr.x - 15} ${uhr.y + 1}A15 15 0 0 1 ${uhr.x - 4} ${uhr.y - 14.5}`, FARBE.blattgruen, 6, 24.8);
  });

  const wasser = m.teile('wasser', l.rohr, () => m.gedreht(0, 0, 0, [[0, 0], [r, 0], [r, SAEULE], [0, SAEULE]], { farbe: HEISS, licht: [0.3, 0.32], linie: 0.9 }, { ecken: 20, hart: 0 }));
  // Der Spiegel ist etwas höher als nötig: So bleibt keine Lücke, wenn er schief steht.
  const spiegel = m.teile('spiegel', l.rohr, () => m.gedreht(0, 0, 0, [[0, -7], [r - 0.4, -7], [r + 0.3, -3], [r + 0.3, 2], [r - 3, 4.4], [0, 4.4]], { farbe: SCHAUM, licht: [0.5, 0.55], linie: 1 }, { ecken: 20 }));
  const blasen = l.rohr.map(() => m.teile('blase', Array.from({ length: BLASEN }), (_, i) => m.kugel(0, 0, 0, 3.6 + (i % 3) * 1.3, { farbe: '#ffe7bd', licht: [0.45, 0.45], linie: 0.7 }, { ecken: 8 })));
  const kappen = m.teile('kappe', l.rohr, () => { m.gedreht(0, 8, 0, [[0, 0], [r + 6, 0], [r + 8, 3], [r + 8, 13], [r + 3, 18], [12, 21], [9, 27], [0, 28]], MESSING, { ecken: 22 }); m.strich('M-16 2V-5', glueht(HELL, [0.2, 0.2]), 4, r + 8.6); });
  // Stimmt es, geht ein grünes Lämpchen mit Haken an, und hinter dem Rohr wird es hell.
  const gut = m.teile('gut', l.rohr, () => { m.schein(0, 0, 1, 64, 64, '#9df27a', 0.5); m.rund(0, 0, 0, [[0, 0], [13.5, 0], [13.5, 5], [11, 8], [0, 9]], { farbe: '#8fe05f', licht: [0.4, 0.4] }, { ecken: 18 }); m.strich('M-6 0L-1.6 5L7 -5', FARBE.tinte, 4.4, 9.8); });
  const leuchtet = m.teile('leuchtet', l.rohr, () => m.schein(0, 0, 0, 2 * r + 78, l.unten - l.oben + 76, '#ffe08a', 0.62));
  const raeder = m.teile('rad', l.rad, () => {
    m.rund(0, 0, 40, Array.from({ length: 11 }, (_, i): [number, number] => { const w = (i / 10 - 0.25) * Math.PI * 2; return [RAD - 9 + Math.cos(w) * 9, Math.sin(w) * 9]; }), FARBE.terrakotta, { ecken: 26 });
    for (let i = 0; i < 4; i++) { const w = (i * Math.PI) / 2; m.schlauch(`M0 0L${(Math.cos(w) * (RAD - 9)).toFixed(1)} ${(Math.sin(w) * (RAD - 9)).toFixed(1)}`, 6, FARBE.terrakotta, { z: 40, ecken: 8 }); }
    m.rund(0, 0, 36, [[0, 0], [15, 0], [15, 10], [11, 15], [0, 16]], MESSING, { ecken: 16 });
    // An einem Knauf sieht man, dass es sich dreht.
    m.kugel(0, -(RAD - 9), 50, 9.5, FARBE.creme, { ecken: 11 });
  });
  // Der Pfeil liegt auf dem Verbindungsrohr über seinem Rad und zeigt, wohin es flösse; wo beide gleich hoch stehen, liegt dort ein Gleichheitszeichen.
  const pfeile = m.teile('fliesst', l.rad, () => { m.pappe('M-23 -10H1V-21L27 0L1 21V10H-23Z', { farbe: FARBE.creme, licht: [0.3, 0.3] }, { z: 4, dick: 7 }); });
  const gleich = m.teile('gleich', l.rad, () => { m.pappe(oval(0, 0, 15), { farbe: '#b9c2c6' }, { z: 3, dick: 5 }); m.strich('M-7 -4H7M-7 4H7', FARBE.tinte, 3.6, 4); });
  const tropfen = m.teile('tropfen', Array.from({ length: TROPFEN }), (_, i) => m.kugel(0, 0, 0, 8 - (i % 3), { farbe: '#ffb35c', licht: [0.45, 0.45], linie: 1 }, { ecken: 9 }));
  const deckel = m.teil('deckel', () => { m.gedreht(0, 0, 0, [[0, 0], [22, 0], [23, 4], [15, 11], [6, 14], [6, 20], [0, 22]], FARBE.terrakotta, { ecken: 18 }); });
  const dampf = { farbe: '#f7fbfa', licht: [0.3, 0.3] as [number, number], linie: 1.1 };
  const wolken = m.teile('wolke', Array.from({ length: WOLKEN }), (_, i) => { for (const [x, y, g] of [[0, 0, 15], [13, 4, 10], [-12, 3, 11], [3, -10, 11]] as const) m.kugel(x, y, 0, g * (0.85 + (i % 3) * 0.12), dampf, { ecken: 9 }); });
  const hauch = m.teile('hauch', l.rohr, () => { for (const [x, y, g] of [[0, 0, 9], [8, 2, 6.5], [-8, 2, 7], [1, -7, 7]] as const) m.kugel(x, y, 0, g, dampf, { ecken: 8 }); });
  const zeiger = m.teil('zeiger', () => { m.pappe('M-2.6 5L0 -16L2.6 5Z', FARBE.tinte, { z: 27, dick: 1.4, linie: 0.6 }); m.rund(0, 0, 26, [[0, 0], [4, 0], [3, 3], [0, 3.4]], FARBE.terrakotta, { ecken: 10 }); });
  return { wasser, spiegel, blasen, kappen, gut, leuchtet, raeder, pfeile, gleich, tropfen, deckel, wolken, zeiger, hauch };
}
/** Wo die Uhr hängt: Ihr Zeiger dreht sich um diese Stelle. */
export const uhrBei = (hoch: boolean): Ort => (hoch ? { x: HOCH.ventil.x + 92, y: HOCH.ventil.y + 2 } : { x: QUER.ventil.x, y: QUER.ventil.y + 74 });
/** Eine Säule ist so hoch gebaut; gestreckt wird sie auf ihren Pegel. */
export const saeule = (hoehe: number): number => Math.max(0.03, hoehe / SAEULE);
