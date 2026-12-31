/** Das geplatzte Rohr im offenen Spülenschrank: Mauerwerk, davor neun Felder, in denen echte Rohrstücke liegen, links der Zulauf, rechts das Fallrohr und die Wanne. */
import type { Himmel, RohrAufgabe, Rohrstueck } from '@brauweg/schuhkarton-kern/jagd/typen';

import { FARBE } from '../../farben';
import type { Ort } from './lage';
import type { Modell, Teil } from './modell';
import { eckig, oval } from './pfad';

/** Linke obere Ecke des Kastens, Seite eines Felds, und wo das Fallrohr und das Becken sind. */
export interface Kastenmass { x: number; y: number; je: number; fall: number; becken: { x0: number; x1: number; y: number }; ruht: Ort }
export const QUER: Kastenmass = { x: 216, y: 60, je: 96, fall: 578, becken: { x0: 528, x1: 704, y: 322 }, ruht: { x: 636, y: 392 } };
export const HOCH: Kastenmass = { x: 196, y: -60, je: 102, fall: 532, becken: { x0: 336, x1: 552, y: 322 }, ruht: { x: 470, y: 452 } };
const WASSER = { farbe: '#3f9ad0', licht: [0.25, 0.25] } as const, HELL = { farbe: '#bfe8f8', licht: [0.45, 0.45] } as const, METALL = '#c3ced1', LEER = '#59696f', MESSING = '#e0a93a';
/** Halbe Dicke von Rohr und Muffe, Breite der Rinne vorn darin, und in welcher Höhe über der Mauer die Mitte liegt. */
const R = 21, MUFFE = 27, RINNE = 17, HOCHAUF = 25;

const kante = (d: Himmel, h: number): Ort => [{ x: 0, y: -h }, { x: h, y: 0 }, { x: 0, y: h }, { x: -h, y: 0 }][d]!;
const weg = (t: Rohrstueck, h: number): string => { const a = kante(t.ein, h), b = kante(t.aus, h); return `M${a.x} ${a.y}Q0 0 ${b.x} ${b.y}`; };

/** Ein Stück Rohr, vorn der Länge nach offen: In der Rinne steht Wasser oder nichts. */
function leitung(m: Modell, d: string, voll: boolean): void {
  m.schlauch(d, R, METALL, { z: HOCHAUF, ecken: 14 });
  m.strich(d, FARBE.tinte, RINNE + 5, HOCHAUF + R - 1, true);
  m.strich(d, voll ? WASSER : LEER, RINNE, HOCHAUF + R + 0.4, true);
}
function muffe(m: Modell, x: number, y: number, quer: boolean, lang = 13): void { m.schlauch(quer ? `M${x - lang / 2} ${y}H${x + lang / 2}` : `M${x} ${y - lang / 2}V${y + lang / 2}`, MUFFE, MESSING, { z: HOCHAUF, ecken: 14 }); }

export interface Rohrteile { stuecke: { platte: Teil[]; leer: Teil; voll: Teil }[]; kreisel: Teil; tropfen: Teil[]; perlen: Teil[]; rahmen: Teil; strahl: Teil; bad: Teil; ablauf: { leer: Teil; voll: Teil } }
export function baueRohr(m: Modell, a: RohrAufgabe | null, hoch: boolean): Rohrteile {
  const { x, y, je, fall, becken: b } = hoch ? HOCH : QUER, seite = 3 * je, ende = x + seite, h = je / 2, zeile = (z: number): number => y + je * (z + 0.5);
  const von = zeile(a?.teile[0]?.zeile ?? 0), nach = zeile(a?.teile.at(-1)?.zeile ?? 2), unten = Math.max(nach + 26, b.y - (hoch ? 46 : 20)), mitte = (b.x0 + b.x1) / 2;
  m.stueck(() => {
    // Die Rückwand vom Schrank, und darin der Rahmen mit der Mauer.
    m.pappe(eckig(x - 20, y - 20, seite + 40, seite + 40, 10), '#8d7a63', { z: -4, dick: 22 });
    for (let i = 0; i < 9; i++) {
      const l = x + (i % 3) * je, o = y + Math.floor(i / 3) * je, stein = (sx: number, sy: number, sb: number): void => m.kasten(l + sx * je, o + sy * je, -4, sb * je - 4, je / 3 - 4, 6, { farbe: ['#b98468', '#ad7759', '#c08d70'][(i + Math.round(sx * 7 + sy * 5)) % 3]!, linie: 0.8 });
      stein(0.25, 1 / 6, 0.5); stein(0.75, 1 / 6, 0.5); stein(0.125, 0.5, 0.25); stein(0.5, 0.5, 0.5); stein(0.875, 0.5, 0.25); stein(0.25, 5 / 6, 0.5); stein(0.75, 5 / 6, 0.5);
    }
    m.klebeband(x - 12, y - 12, 1, -42); m.klebeband(x - 12, y + seite + 12, 1, 42);
  });
  m.stueck(() => {
    // Der Zulauf kommt von links aus der Wand und steht immer unter Wasser.
    leitung(m, `M${hoch ? x - 120 : -160} ${von}H${x - 2}`, true); muffe(m, x - 12, von, true);
    if (!hoch) {
      // Der Hahn: ein rotes Rad auf dem Rohr.
      muffe(m, 82, von, true); muffe(m, 134, von, true);
      m.schlauch(`M108 ${von - 16}V${von - 46}`, 8, METALL, { z: HOCHAUF });
      m.rund(108, von - 52, HOCHAUF - 7, [[0, 0], [24, 0], [26, 7], [24, 14], [0, 14]], FARBE.terrakotta);
      m.strich(`M92 ${von - 52}H124M108 ${von - 68}V${von - 36}`, FARBE.tinte, 4, HOCHAUF + 7.6); m.rund(108, von - 52, HOCHAUF + 6, [[0, 0], [7, 0], [6, 5], [0, 6]], FARBE.creme);
    }
  });
  const abfluss = `M${ende + 2} ${nach}H${fall - 26}Q${fall} ${nach} ${fall} ${nach + 26}V${unten}`;
  const ablauf = { leer: m.teil('ablauf', () => leitung(m, abfluss, false)), voll: m.teil('ablauf', () => leitung(m, abfluss, true)) };
  m.stueck(() => {
    muffe(m, ende + 12, nach, true); muffe(m, fall, unten - 6, false);
    // Die Wanne: hinten die Wand, vorn offen, damit man das Wasser steigen sieht.
    const { x0, x1, y: r } = b, schale = `M${x0 + 12} ${r}H${x1 - 12}C${x1 - 16} ${r + 74} ${x1 - 44} ${r + 92} ${x1 - 74} ${r + 92}H${x0 + 74}C${x0 + 44} ${r + 92} ${x0 + 16} ${r + 74} ${x0 + 12} ${r}Z`;
    m.pappe(schale, '#c3d2ce', { z: 6, dick: 6 }); m.pappe(schale, '#e6efec', { z: 64, dick: 10 });
    m.kasten(mitte, r, 0, x1 - x0, 15, 70, FARBE.creme);
    m.schlauch(`M${mitte} ${r + 88}V${r + 210}`, 20, '#c8d5d1', { z: 34 });
  });
  const strahl = m.teil('strahl', () => { m.schlauch(`M${fall} ${unten - 8}V${b.y + 6}`, 11, { ...WASSER, linie: 1 }, { z: HOCHAUF, ecken: 10 }); m.strich(`M${fall - 3} ${unten - 4}V${b.y}`, HELL, 5, HOCHAUF + 11.5); });
  // Von oben sieht man es im Becken stehen, sobald alles dicht ist.
  const bad = m.teil('bad', () => { m.kasten(0, 0, 4, b.x1 - b.x0 - 22, 8, 58, { ...WASSER, linie: 1 }); m.strich(`M-46 -5H-14M10 -5H52`, HELL, 5, 63); });
  const platten = ['#e9dcbf', '#fff3c9', '#bfe3ee'].map((farbe) => (): void => m.pappe(eckig(-h + 4, -h + 4, je - 8, je - 8, 5), farbe, { z: 6, dick: 6 }));
  const stuecke = (a?.teile ?? []).map((t) => {
    const stueck = (voll: boolean): Teil => m.teil('rohrstueck', () => {
      const d = weg(t, h - 1);
      leitung(m, d, voll);
      for (const e of [t.ein, t.aus]) { const k = kante(e, h - 9); muffe(m, k.x, k.y, e % 2 === 1); }
      m.schattenlang(d, 7, 34, 0.13);
    });
    return { platte: platten.map((bau) => m.teil('platte', bau)), leer: stueck(false), voll: stueck(true) };
  });
  // Dreh mich: zwei Pfeile im Kreis um das Stück, an dem es weitergeht.
  const kreisel = m.teil('kreisel', () => {
    const r = h * 0.86, bogen = `M${-h * 0.36} ${-h * 0.78}A${r} ${r} 0 0 1 ${h * 0.78} ${-h * 0.36}M${h * 0.36} ${h * 0.78}A${r} ${r} 0 0 1 ${-h * 0.78} ${h * 0.36}`;
    m.strich(bogen, FARBE.tinte, 14, 0); m.strich(bogen, { farbe: FARBE.creme, licht: [0.4, 0.4] }, 8, 1);
    for (const w of [0, 180]) m.bei(0, 0, { dreh: w }, () => m.bei(h * 0.82, -h * 0.24, { dreh: 72 }, () => { m.blatt('M-14 -16L15 0L-14 16Z', FARBE.tinte, 1.5); m.blatt('M-9 -9.5L8.5 0L-9 9.5Z', { farbe: FARBE.creme, licht: [0.4, 0.4] }, 2.5); }));
  });
  const tropfen = m.teile('tropfen', Array.from({ length: 9 }), () => m.kugel(0, 0, 0, 7.5, { ...WASSER, linie: 1.3 }, { ry: 10, ecken: 9 }));
  const perlen = m.teile('perle', Array.from({ length: 14 }), () => m.blatt(oval(0, 0, 4, 2.6), HELL));
  const rahmen = m.teil('wahl', () => m.strich(eckig(-h, -h, je, je, 6), { farbe: FARBE.terrakotta, licht: [0.2, 0.2] }, 9, HOCHAUF + 6));
  return { stuecke, kreisel, tropfen, perlen, rahmen, strahl, bad, ablauf };
}
/** So hoch über der Mauer liegt die Oberseite der Rohre. */
export const OBENAUF = HOCHAUF + R + 2;
export { kante };
