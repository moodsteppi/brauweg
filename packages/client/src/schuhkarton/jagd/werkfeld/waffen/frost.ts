/** Froststrahler am Fenster im Flur: Hinter dem Rahmen liegt der Garten, und wo der Strahl war, wächst Eis darüber. Was bald wieder taut, tropft und wird kleiner. */
import { eisfeld, strahlort } from '@brauweg/schuhkarton-kern/jagd/spiele/waffen/frost';
import type { FrostAufgabe } from '@brauweg/schuhkarton-kern/jagd/typen';
import { SPIEL } from '@brauweg/schuhkarton-kern/jagd/werte';

import { FARBE } from '../../../farben';
import type { Feld } from '../lage';
import type { Teil } from '../modell';
import { eckig } from '../pfad';
import { aufFeld, type Waffenbau } from './gemeinsam';

const { spalten, zeilen, taut: TAUT, absetzen } = SPIEL.frost;
/** So lange vorher sieht man ihm an, dass es taut, und so schnell wächst es. */
const WARNT = 1.8, WAECHST = 0.16;
const FELDER = Array.from({ length: spalten * zeilen }, (_, nr) => nr);

/** Eine Scholle, etwas größer als ihr Feld, damit nebeneinander keine Fugen bleiben. Jede bricht an anderen Stellen. */
function scholle(f: Feld, nr: number): string {
  const b = (f.b / spalten) * 0.62, h = (f.h / zeilen) * 0.62, ecken = 8;
  return `M${Array.from({ length: ecken }, (_, i) => { const w = ((i + 0.5) / ecken) * 2 * Math.PI, r = 1.02 + 0.13 * Math.sin(nr * 2.7 + i * 2.1), e = Math.max(Math.abs(Math.cos(w)), Math.abs(Math.sin(w))); return `${((Math.cos(w) / e) * b * r).toFixed(1)} ${((Math.sin(w) / e) * h * r).toFixed(1)}`; }).join('L')}Z`;
}
interface Teile { eis: Teil[]; glanz: Teil[]; tropfen: Teil[] }

export const frostbau: Waffenbau<FrostAufgabe, Teile> = {
  weise: 'strahl', flug: 0,
  fenster: { quer: { x: 178, y: 30, b: 364, h: 262 }, hoch: { x: 176, y: -84, b: 368, h: 350 } },
  // In zwei Bahnen: oben hin, unten zurück. Wer in der Mitte anfing, nimmt den Rest auf dem Rückweg mit.
  richtig(a, zeit) {
    // Über die Leitung gesehen ist sein letzter Zug immer etwas älter; abgesetzt ist er erst, wenn deutlich mehr fehlt.
    if (!a.strahl || zeit - a.strahl.um > 2 * absetzen) return { x: eisfeld(0).x, y: 0.25 };
    const { x, y } = a.strahl, offen = FELDER.filter((nr) => a.eis[nr] === null), oben = offen.some((nr) => nr < spalten * 2), bahn = oben ? 0.25 : 0.75;
    if (Math.abs(y - bahn) > 0.03) return { x, y: y + Math.max(-0.3, Math.min(0.3, bahn - y)) };
    const hier = offen.filter((nr) => oben === nr < spalten * 2).map((nr) => eisfeld(nr).x), rechts = hier.some((e) => e > x), links = hier.some((e) => e < x);
    return (oben ? rechts : !links) ? { x: Math.min(0.9, x + 0.3), y: bahn } : { x: Math.max(0.1, x - 0.3), y: bahn };
  },
  baue(m, f) {
    const { x, y, b, h } = f, rand = 20;
    m.stueck(() => {
      m.pappe(eckig(x - rand - 12, y - rand - 12, b + 2 * rand + 24, h + 2 * rand + 30, 8), { farbe: '#9db7a0', muster: 'kueche' }, { z: 1, dick: 4 });
      m.blatt(eckig(x, y, b, h), '#bfe3ee', 2);
      // Sonne, Wolke, Hügel und der Zaun: So sieht man, dass es hier hinausgeht.
      m.rund(x + b * 0.82, y + h * 0.2, 2.2, [[0, 0], [24, 0], [24, 0.4], [0, 0.4]], { farbe: '#ffe08a', linie: 1.2, licht: [0.4, 0.4] });
      for (const [cx, cy, r] of [[0.2, 0.24, 20], [0.28, 0.2, 26], [0.37, 0.25, 18]] as const) m.rund(x + b * cx, y + h * cy, 2.4, [[0, 0], [r, 0], [r, 0.3], [0, 0.3]], { farbe: FARBE.creme, linie: 0 });
      m.blatt(`M${x} ${y + h}V${y + h * 0.66}Q${x + b * 0.3} ${y + h * 0.48} ${x + b * 0.56} ${y + h * 0.66}T${x + b} ${y + h * 0.6}V${y + h}Z`, '#8fc07c', 2.8, 1.4);
      m.blatt(`M${x} ${y + h}V${y + h * 0.84}Q${x + b * 0.5} ${y + h * 0.7} ${x + b} ${y + h * 0.86}V${y + h}Z`, '#6f9f63', 3.2, 1.4);
      for (let i = 0; i < 7; i++) m.blatt(eckig(x + b * (0.05 + i * 0.145), y + h * 0.72, 11, h * 0.2, 4), FARBE.creme, 3.6, 1.2);
    });
    m.stueck(() => {
      m.pappe(`${eckig(x - rand, y - rand, b + 2 * rand, h + 2 * rand, 6)}${eckig(x, y, b, h)}`, { farbe: '#f3e3bf', muster: 'stift' }, { z: 22, dick: 20 });
      m.pappe(eckig(x - rand - 16, y + h + rand - 6, b + 2 * rand + 32, 20, 5), { farbe: '#f3e3bf', muster: 'stift' }, { z: 34, dick: 32 });
    });
    return {
      eis: m.teile('eis', FELDER, (nr) => {
        m.pappe(scholle(f, nr), { farbe: nr % 2 ? '#e6f6fc' : '#d6eef8', muster: 'papier', licht: [0.2, 0.25] }, { z: 4, dick: 5, rand: '#9fd0e2', linie: 1.1 });
        const l = Math.min(f.b / spalten, f.h / zeilen) * 0.3;
        for (let i = 0; i < 3; i++) { const w = (i * Math.PI) / 3 + nr, c = Math.cos(w) * l, s = Math.sin(w) * l; m.strich(`M${-c} ${-s}L${c} ${s}`, '#a9d7e8', 3, 4.5); }
      }),
      glanz: m.teile('glanz', FELDER.filter((nr) => nr % 3 === 0), () => m.blatt('M0 -13L3 -3L13 0L3 3L0 13L-3 3L-13 0L-3 -3Z', { farbe: '#ffffff', licht: [0.8, 0.8] }, 0)),
      tropfen: m.teile('tropfen', [0, 1, 2, 3], () => m.pappe('M0 -11Q9 2 0 8Q-9 2 0 -11Z', '#8fcbe0', { z: 3, dick: 4 })),
    };
  },
  male({ eis, glanz, tropfen }, { a, zeit, t, sanft, fertig }, f) {
    let naechster = 0;
    for (const nr of FELDER) {
      const seit = a?.eis[nr], o = aufFeld(f, eisfeld(nr)), alt = seit === null || seit === undefined ? 0 : zeit - seit, rest = fertig ? 9 : TAUT - alt;
      if (seit === null || seit === undefined || !a) { eis[nr]!.weg(); if (nr % 3 === 0) glanz[nr / 3]!.weg(); continue; }
      const klein = rest < WARNT ? 0.72 + 0.28 * (rest / WARNT) + (sanft ? 0 : 0.03 * Math.sin(t * 17 + nr)) : 1, da = sanft ? 1 : Math.min(1, 0.4 + (alt / WAECHST) * 0.6);
      eis[nr]!.setze(o.x, o.y, { z: 6 + (nr % 5) * 0.7, s: klein * da });
      if (nr % 3 === 0) { const w = Math.max(0, Math.sin(t * 2.4 + nr)); if (w > 0.2 && !sanft) glanz[nr / 3]!.setze(o.x - 12, o.y - 10, { z: 18, s: 0.8 * w }); else glanz[nr / 3]!.weg(); }
      if (rest < WARNT && naechster < tropfen.length && !sanft) { const k = (t * 1.6 + nr * 0.37) % 1; tropfen[naechster++]!.setze(o.x + 14 * Math.sin(nr), o.y + 16 + 46 * k * k, { z: 16, s: 1 - 0.5 * k }); }
    }
    for (let i = naechster; i < tropfen.length; i++) tropfen[i]!.weg();
  },
};
/** Dort trifft er gerade auf, auch zwischen zwei Zügen. */
export const frostpunkt = (a: FrostAufgabe, finger: { x: number; y: number }, zeit: number): { x: number; y: number } => strahlort(a, finger, zeit);
