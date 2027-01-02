/**
 * Die fünfzehn Waffen, mit denen das Alien einen offenen Ausgang wieder zumacht: Spielzeug aus Pappe und Blech, jedes vorn so geformt wie das, was es tut. Dieselbe Form liegt im Haus
 * (waffen.ts), steckt in seiner Hand und steht im Minispiel vor dem Ausgang (werkfeld/waffe.ts).
 *
 * Gebaut wird längs auf x, vorn ist +x und oben +y, der Griff ist im Nullpunkt. Rund 2,6 m lang: Das Alien hält sie mit einer Hand, und ein Mensch stünde aufrecht dahinter.
 */
import type { WaffenArt } from '@brauweg/schuhkarton-kern/jagd/typen';

import { FARBE, lage, type Anstrich, type Bastler, type P2 } from '../../modelle/stil-haus';
import { ALGENGRUEN, algenform } from './aquarium/werkzeug';
import { kreis } from './formen';
import { fadenform, FADENROSA } from './planet/werkzeug';
import { biberform, BIBERBLAU, dornenform, DORNGRUEN, harzform, HARZGOLD } from './wildgarten/waffen';

const R = Math.PI / 2, papp = (farbe: string, linie = 1.6): Anstrich => ({ farbe, muster: 'stift', linie }), leuchtet = (farbe: string, linie = 1.2): Anstrich => ({ farbe, linie, licht: [0.45, 0.85] });
const STAHL = '#c3cfd2', DUNKEL = '#4c4653';
/** So weit vor dem Griff kommt es heraus, und dort sitzt die Kugel, die in der Farbe des Ausgangs leuchtet. */
export const MUENDUNG = 1.62;
export const GLUTORT = { x: -0.42, y: 0.52, r: 0.27 } as const;

/** Ein Drehkörper, der nach vorn liegt: Profil [Radius, x]. */
const laengs = (k: Bastler, profil: readonly P2[], a: Anstrich, { x = 0, y = 0, z = 0, ecken = 12 }: { x?: number; y?: number; z?: number; ecken?: number } = {}): void => k.bei(lage(x, y, z, 0, 0, -R), () => k.drehkoerper(profil, ecken, a));
/** Griff, Abzug und der Sockel für die Kugel sind bei allen gleich: So erkennt man sie als eine Familie. */
function griff(k: Bastler, farbe: string): void {
  k.bei(lage(-0.12, -0.74, 0, 0, 0, -0.24), () => { k.quader(0.34, 0.72, 0.28, papp(DUNKEL)); for (const y of [0.14, 0.3, 0.46]) k.bei(lage(0, y, 0), () => k.quader(0.38, 0.05, 0.32, papp(farbe, 0.8))); });
  k.schlauch([[0.12, -0.22, 0], [0.36, -0.46, 0], [0.16, -0.62, 0]], 0.035, 5, papp(DUNKEL, 0.8));
  k.bei(lage(GLUTORT.x, 0.2, 0), () => k.drehkoerper([[0.3, 0], [0.32, 0.08], [0.24, 0.16], [0, 0.16]], 12, papp(STAHL, 1.3)));
}

const FORM: Record<WaffenArt, (k: Bastler) => void> = {
  /** Ein Hufeisenmagnet auf einem kurzen Rohr. */
  magnet(k) {
    laengs(k, [[0, -0.95], [0.26, -0.92], [0.34, -0.7], [0.34, 0.42], [0.2, 0.56], [0.2, 0.74], [0, 0.74]], papp('#7fa7b4'));
    laengs(k, [[0.37, -0.1], [0.39, 0], [0.37, 0.1]], papp(FARBE.creme, 1));
    const rot = papp('#d8402f', 1.8);
    k.schlauch([[1.02, 0, -0.5], [0.84, 0, -0.46], [0.7, 0, -0.26], [0.66, 0, 0], [0.7, 0, 0.26], [0.84, 0, 0.46], [1.02, 0, 0.5]], 0.19, 8, rot);
    for (const s of [-1, 1]) { laengs(k, [[0.19, 0.98], [0.19, 1.3]], rot, { z: s * 0.5, ecken: 8 }); laengs(k, [[0.2, 1.28], [0.2, 1.6], [0, 1.6]], papp(FARBE.creme), { z: s * 0.5, ecken: 8 }); }
    griff(k, '#d8402f');
  },
  /** Eine Eistüte aus Eisblau: hinten der Tank mit Kühlrippen, vorn ein Trichter, an dem Zapfen hängen. */
  frost(k) {
    laengs(k, [[0, -1], [0.3, -0.94], [0.42, -0.7], [0.42, 0.1], [0.28, 0.3], [0.16, 0.4], [0.16, 1], [0, 1]], papp('#9ed4e6'));
    for (const x of [-0.62, -0.18, 0.02]) laengs(k, [[0.4, x - 0.04], [0.5, x], [0.4, x + 0.04]], papp(FARBE.weiss, 1));
    laengs(k, [[0.16, 0.92], [0.4, 1.58], [0.44, 1.62], [0.34, 1.6], [0.1, 1], [0, 1]], papp('#d9f1f8', 1.7));
    for (const [w, l] of [[-0.5, 0.34], [0, 0.46], [0.5, 0.3]] as const) k.bei(lage(1.42, -0.3, w * 0.5, 0, 0, Math.PI), () => k.drehkoerper([[0.07, 0], [0.05, l * 0.5], [0, l]], 6, leuchtet('#e8f8fd', 1)));
    k.bei(lage(0.1, 0.42, 0, 0, -R), () => { for (let i = 0; i < 3; i++) { const w = (i * Math.PI) / 3; k.zug([[Math.cos(w) * 0.24, Math.sin(w) * 0.24], [-Math.cos(w) * 0.24, -Math.sin(w) * 0.24]], FARBE.weiss, 4, 0.02); } });
    griff(k, '#5fb7d6');
  },
  /** Gedrungen, mit einer Trommel voller Nägel; vorn vier Zinken, zwischen denen es glüht. */
  nagler(k) {
    laengs(k, [[0, -0.9], [0.3, -0.86], [0.36, -0.6], [0.36, 0.5], [0.24, 0.62], [0.24, 1.12], [0, 1.12]], papp('#e0a93a'));
    k.bei(lage(0.34, -0.36, 0, 0, R), () => k.bei(lage(0, 0, -0.3), () => { k.platte(kreis(0.42, 12), 0.6, papp(DUNKEL), papp(DUNKEL), papp('#6a6273')); }));
    k.bei(lage(0.34, -0.36, 0.305), () => { for (let i = 0; i < 6; i++) k.blatt(kreis(0.07, 7).map(([x, y]): P2 => [x + Math.cos(i * 1.047) * 0.27, y + Math.sin(i * 1.047) * 0.27]), papp(STAHL, 0.8), [], 0.006); });
    for (let i = 0; i < 4; i++) { const w = i * R + R / 2; k.schlauch([[1.02, Math.cos(w) * 0.2, Math.sin(w) * 0.2], [1.24, Math.cos(w) * 0.34, Math.sin(w) * 0.34], [MUENDUNG, Math.cos(w) * 0.2, Math.sin(w) * 0.2]], 0.06, 6, papp(STAHL, 1.1)); }
    k.bei(lage(1.24, 0, 0), () => k.kugel(0.15, 9, leuchtet('#ff8f6b')));
    griff(k, '#c2604f');
  },
  /** Zwei Gasflaschen nebeneinander, ein Schlauch, ein schlankes Rohr mit krummer Spitze und blauer Flamme. */
  schweiss(k) {
    for (const [z, farbe] of [[-0.26, '#d9785f'], [0.26, '#5f97a8']] as const) { laengs(k, [[0, -1.02], [0.2, -1], [0.25, -0.88], [0.25, 0.1], [0.12, 0.26], [0.1, 0.36], [0, 0.36]], papp(farbe), { z, ecken: 10 }); laengs(k, [[0.265, -0.6], [0.265, -0.42]], papp(FARBE.creme, 0.8), { z, ecken: 10 }); }
    k.schlauch([[0.3, 0, -0.26], [0.5, 0.06, -0.1], [0.62, 0.04, 0]], 0.05, 6, papp(DUNKEL, 0.8)); k.schlauch([[0.3, 0, 0.26], [0.5, 0.06, 0.1], [0.62, 0.04, 0]], 0.05, 6, papp(DUNKEL, 0.8));
    k.schlauch([[0.56, 0.04, 0], [1.02, 0.06, 0], [1.26, 0.04, 0], [1.44, -0.06, 0]], (t) => 0.13 - 0.05 * t, 8, papp('#e0a93a'));
    k.bei(lage(1.42, -0.05, 0, 0, 0, -R - 0.42), () => k.drehkoerper([[0.07, 0], [0.11, 0.07], [0.06, 0.18], [0, 0.32]], 7, leuchtet('#bfe6ff', 1)));
    griff(k, '#e0a93a');
  },
  /** Ein Glasballon voller Schaum auf dem Rücken, vorn ein weiter Trichter, aus dem es schon quillt. */
  schaum(k) {
    laengs(k, [[0, -0.8], [0.22, -0.78], [0.28, -0.6], [0.28, 0.7], [0.18, 0.8], [0.18, 0.9], [0, 0.9]], papp('#e58fb4'));
    k.bei(lage(0.34, 0.5, 0), () => { k.kugel(0.42, 11, { farbe: '#f3fbff', linie: 1.6, licht: [0.25, 0.4] }); });
    k.bei(lage(0.34, 0.14, 0), () => k.drehkoerper([[0.26, 0], [0.3, 0.06], [0.24, 0.16], [0, 0.16]], 10, papp(STAHL, 1.1)));
    laengs(k, [[0.18, 0.84], [0.3, 1.2], [0.52, 1.48], [0.55, 1.52], [0.42, 1.46], [0.16, 1.1], [0, 1.1]], papp('#f6c9da', 1.7), { ecken: 14 });
    for (const [y, z, r] of [[0.1, 0.12, 0.2], [-0.14, -0.1, 0.18], [0.02, -0.26, 0.15], [-0.18, 0.2, 0.14]] as const) k.bei(lage(1.42, y, z), () => k.kugel(r, 8, { farbe: FARBE.weiss, linie: 1.1 }));
    griff(k, '#b8557f');
  },
  /** Vorn eine Gabel mit zwei Leuchtspitzen, an der Seite die Spule mit dem Faden. */
  netz(k) {
    laengs(k, [[0, -0.95], [0.24, -0.92], [0.3, -0.72], [0.3, 0.6], [0.18, 0.72], [0.18, 1.0], [0, 1.0]], papp('#8d7fa6'));
    for (const s of [-1, 1]) {
      k.schlauch([[0.94, 0, 0], [1.12, 0, s * 0.3], [1.36, 0, s * 0.42], [1.56, 0, s * 0.34]], 0.08, 7, papp(FARBE.creme));
      k.bei(lage(1.56, 0, s * 0.34), () => k.kugel(0.13, 9, leuchtet('#b9ffcf')));
      k.bei(lage(0.2, 0.02, s * 0.3, s > 0 ? 0 : Math.PI), () => { k.platte(kreis(0.44, 14), 0.06, papp('#6a5a86'), papp('#6a5a86'), papp('#54466e')); k.bei(lage(0, 0, 0.1), () => { k.platte(kreis(0.3, 14), 0.1, leuchtet('#8fe6a8'), leuchtet('#8fe6a8'), leuchtet('#8fe6a8', 0)); for (const r of [0.12, 0.2, 0.26]) k.bogen(0, 0, r, '#3d8f5c', 2, 0, Math.PI * 2, 12); }); });
    }
    griff(k, '#5b4a7d');
  },
  /** Ein Knallkorkengewehr: Holz, ein Messingrohr, vorn steckt der Korken an seiner Schnur. */
  pfropfen(k) {
    laengs(k, [[0, -1], [0.2, -0.98], [0.3, -0.7], [0.32, 0.1], [0.24, 0.3], [0, 0.3]], { farbe: FARBE.holz, muster: 'dielen', linie: 1.6 });
    laengs(k, [[0.24, 0.24], [0.24, 1.16], [0.31, 1.2], [0.31, 1.3], [0.2, 1.3], [0, 1.3]], papp('#e0a93a', 1.7), { ecken: 13 });
    for (const x of [0.5, 0.86]) laengs(k, [[0.24, x - 0.05], [0.29, x], [0.24, x + 0.05]], papp('#f3cf6d', 0.9), { ecken: 13 });
    laengs(k, [[0.19, 1.26], [0.27, 1.6], [0.24, 1.62], [0, 1.62]], { farbe: FARBE.pappeHell, muster: 'pappe', linie: 1.5 });
    k.schlauch([[1.5, -0.24, 0], [1.3, -0.52, 0.06], [0.98, -0.5, 0.04], [0.8, -0.24, 0]], 0.025, 4, { farbe: FARBE.creme, linie: 0.7 });
    // Darunter die Pumpe.
    laengs(k, [[0.1, 0.3], [0.1, 1.02], [0, 1.02]], papp(STAHL, 1), { y: -0.36, ecken: 8 }); laengs(k, [[0.16, 0.5], [0.18, 0.56], [0.18, 0.84], [0.16, 0.9]], papp('#5f97a8', 1), { y: -0.36, ecken: 9 });
    griff(k, '#a86f43');
  },
  /** Drei Klauen halten eine Kugel, die nirgends aufliegt. */
  schwerkraft(k) {
    laengs(k, [[0, -0.95], [0.3, -0.9], [0.4, -0.66], [0.36, 0.2], [0.44, 0.36], [0.4, 0.52], [0.16, 0.56], [0, 0.56]], papp('#5b4a7d'));
    laengs(k, [[0.41, -0.3], [0.44, -0.22], [0.41, -0.14]], leuchtet('#c79bff', 0.9)); laengs(k, [[0.39, 0], [0.42, 0.06], [0.39, 0.12]], leuchtet('#c79bff', 0.9));
    for (let i = 0; i < 3; i++) { const w = (i * 2 * Math.PI) / 3, c = Math.cos(w), s = Math.sin(w); k.schlauch([[0.44, c * 0.3, s * 0.3], [0.78, c * 0.56, s * 0.56], [1.2, c * 0.52, s * 0.52], [1.58, c * 0.24, s * 0.24]], (t) => 0.11 - 0.05 * t, 7, papp(STAHL)); }
    k.bei(lage(1.04, 0, 0), () => k.kugel(0.29, 11, leuchtet('#b06bff', 1.4)));
    griff(k, '#8f6bd6');
  },
  /** Eine Druckluftflasche, ein langes Rohr, und vorn steckt ein riesiger Pömpel. An der Seite hängt die Rolle mit dem Seil. */
  harpune(k) {
    laengs(k, [[0, -1.08], [0.12, -1.06], [0.3, -0.92], [0.34, -0.74], [0.34, 0.02], [0.24, 0.2], [0.16, 0.26], [0, 0.26]], papp('#5f97a8'));
    for (const x of [-0.66, -0.12]) laengs(k, [[0.35, x - 0.05], [0.37, x], [0.35, x + 0.05]], papp(FARBE.creme, 0.9));
    laengs(k, [[0.17, 0.2], [0.17, 0.92], [0.23, 0.95], [0.23, 1.04], [0.12, 1.05], [0, 1.05]], papp(STAHL, 1.5));
    // Der Zeiger der Druckluft steht im Roten.
    k.bei(lage(0.42, 0.18, 0), () => k.drehkoerper([[0.06, 0], [0.06, 0.14], [0, 0.14]], 7, papp(DUNKEL, 0.8)));
    k.bei(lage(0.42, 0.42, 0, 0, -R), () => { k.platte(kreis(0.2, 14), 0.07, papp(FARBE.creme, 1.2), papp(STAHL), papp('#e0a93a')); k.zug([[0, 0], [0.12, 0.08]], '#d8402f', 5, 0.012); });
    laengs(k, [[0.08, 1], [0.08, 1.2], [0, 1.2]], { farbe: '#e2b777', muster: 'dielen', linie: 1.2 }, { ecken: 8 });
    laengs(k, [[0.1, 1.12], [0.16, 1.16], [0.22, 1.26], [0.36, 1.42], [0.42, 1.58], [0.41, MUENDUNG], [0.35, 1.6], [0.15, 1.36], [0, 1.34]], papp('#f0bf3a', 1.9), { ecken: 16 });
    laengs(k, [[0.4, 1.5], [0.44, 1.54], [0.42, 1.6]], papp('#fbe39a', 0.9), { ecken: 16 });
    for (const s of [-1, 1]) k.bei(lage(0.52, -0.12, s * 0.2, s > 0 ? 0 : Math.PI), () => { k.platte(kreis(0.27, 14), 0.05, papp('#e0a93a'), papp('#e0a93a'), papp('#b8842a')); k.bei(lage(0, 0, 0.09), () => { k.platte(kreis(0.19, 14), 0.08, papp(FARBE.creme, 1.1), papp(FARBE.creme), papp(FARBE.creme, 0)); for (const r of [0.08, 0.13]) k.bei(lage(0, 0, 0.012), () => k.bogen(0, 0, r, FARBE.pappe, 2.4)); }); });
    k.schlauch([[0.6, 0.06, 0.24], [0.86, 0.24, 0.16], [1.1, 0.16, 0.06], [1.16, 0.06, 0]], 0.024, 4, { farbe: FARBE.creme, linie: 0.7 });
    griff(k, '#f0bf3a');
  },
  /** Ein Kaugummiautomat: hinten das Glas voller bunter Kugeln, vorn eine Tröte, aus der schon eine Blase schaut. */
  kaugummi(k) {
    laengs(k, [[0, -0.95], [0.24, -0.92], [0.32, -0.7], [0.32, 0.34], [0.2, 0.5], [0.2, 0.94], [0, 0.94]], papp('#d8402f'));
    laengs(k, [[0.34, -0.36], [0.37, -0.28], [0.34, -0.2]], papp(FARBE.creme, 0.9));
    k.bei(lage(0.3, 0.26, 0), () => k.drehkoerper([[0.24, 0], [0.32, 0.06], [0.28, 0.16], [0, 0.16]], 12, papp(STAHL, 1.2)));
    k.bei(lage(0.3, 0.72, 0), () => {
      k.kugel(0.38, 12, { farbe: '#e6f6fb', linie: 1.5, licht: [0.2, 0.3] });
      for (const [i, farbe] of ['#ff7fb0', '#ffd23f', '#7fc6e8', '#8fd06a', '#ff7fb0', '#f08a4b', '#ffd23f', '#7fc6e8', '#ff7fb0', '#8fd06a'].entries()) { const w = i * 2.4, v = -0.5 + (i % 5) * 0.28; k.bei(lage(Math.cos(w) * 0.32 * Math.cos(v), Math.sin(v) * 0.32, Math.sin(w) * 0.32 * Math.cos(v)), () => k.kugel(0.11, 7, papp(farbe, 0.8))); }
    });
    k.bei(lage(0.3, 1.08, 0), () => k.drehkoerper([[0.2, 0], [0.22, 0.05], [0.12, 0.13], [0, 0.15]], 10, papp('#d8402f', 1.2)));
    laengs(k, [[0.18, 0.88], [0.24, 1.12], [0.42, 1.3], [0.44, 1.34], [0.34, 1.32], [0.14, 1.06], [0, 1.06]], papp('#f3cf6d', 1.7), { ecken: 14 });
    k.bei(lage(1.36, 0, 0), () => k.kugel(0.3, 11, { farbe: '#ff8fbe', linie: 1.6, licht: [0.2, 0.35] }));
    griff(k, '#e0a93a');
  },
  // Die drei aus dem Wildgarten.
  harz(k) { harzform(k); griff(k, '#e8b44a'); },
  dornen(k) { dornenform(k); griff(k, '#c94be6'); },
  biber(k) { biberform(k); griff(k, '#4a9ac0'); },
  // Und die aus dem Aquarium.
  algen(k) { algenform(k); griff(k, '#3f8f7a'); },
  // Am kleinen Planeten.
  faden(k) { fadenform(k); griff(k, '#e0b04a'); },
};
export const waffenform = (k: Bastler, art: WaffenArt): void => FORM[art](k);
/** Welche Farbe der Strahl hat, im Haus wie im Minispiel. */
export const STRAHLFARBE: Readonly<Record<WaffenArt, string>> = { magnet: '#ff8f7a', frost: '#c9f2ff', nagler: '#ffb03a', schweiss: '#9fd8ff', schaum: '#ffffff', netz: '#9dffb8', pfropfen: '#ffe08a', schwerkraft: '#c79bff', harpune: '#ff9ab0', kaugummi: '#ff8fbe', harz: HARZGOLD, dornen: DORNGRUEN, biber: BIBERBLAU, algen: ALGENGRUEN, faden: FADENROSA };
