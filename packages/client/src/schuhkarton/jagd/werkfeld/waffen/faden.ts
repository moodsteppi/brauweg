/**
 * Die Nähkanone am Wurmloch: In der Mitte dreht sich der Strudel, an seinem Rand kreisen fünf goldene Ösen. Geschossen wird in die, die leuchtet; die Nadel zieht den Faden hinter sich her, immer hinüber in die
 * übernächste. Mit jedem Stich wird das Loch kleiner, und am Ende steht darüber ein Stern.
 */
import { oesenort, oeseNach } from '@brauweg/schuhkarton-kern/jagd/spiele/waffen/faden';
import type { FadenAufgabe } from '@brauweg/schuhkarton-kern/jagd/typen';
import { SPIEL } from '@brauweg/schuhkarton-kern/jagd/werte';

import { FARBE } from '../../../modelle/stil-haus';
import { FADENROSA } from '../../modelle/planet/werkzeug';
import type { Teil } from '../modell';
import { oval } from '../pfad';
import { pocht } from '../regung';
import { aufFeld, FAELLT, QUADRAT, unterwegs, type Waffenbau } from './gemeinsam';

const Z = SPIEL.faden, OESEN = Array.from({ length: Z.oesen }, (_, i) => i), STAUB = Array.from({ length: 14 }, (_, i) => i), GARN = { farbe: FADENROSA, licht: [0.5, 0.6] as [number, number] };
interface Teile { arme: Teil; innen: Teil; oesen: Teil[]; gilt: Teil; stiche: Teil[]; zug: Teil; nadel: Teil; staub: Teil[]; stern: Teil }
/** Ein Arm des Strudels: von der Mitte nach außen, zum Ende hin dünner. */
const arm = (r: number, w: number): string => { const p = (t: number, breit: number): string => { const a = w + t * 3.1 + breit, q = r * (0.16 + 0.8 * t); return `${(Math.cos(a) * q).toFixed(1)} ${(Math.sin(a) * q).toFixed(1)}`; }, n = 8; return `M${Array.from({ length: n + 1 }, (_, i) => p(i / n, 0)).join('L')}L${Array.from({ length: n + 1 }, (_, i) => p(1 - i / n, 0.8 * (i / n) + 0.16)).join('L')}Z`; };

export const fadenbau: Waffenbau<FadenAufgabe, Teile> = {
  weise: 'schuss', flug: Z.flug, fenster: QUADRAT,
  richtig: (a, zeit) => (a.naht < Z.oesen ? oesenort(a, oeseNach(a.naht), zeit + Z.flug) : null),
  baue(m, f) {
    const { b } = f, mx = f.x + b / 2, my = f.y + f.h / 2, r = Z.radius * b;
    m.stueck(() => {
      // Der Ring, an dem das Loch hängt: dunkles Metall, dahinter Nacht.
      m.blatt(oval(mx, my, r * 1.46), { farbe: '#4a4664', muster: 'stift', linie: 1.8 }, 0, 2.4); m.blatt(oval(mx, my, r * 1.3), { farbe: '#1d1638', muster: 'stift' }, 2, 1.8);
      for (let i = 0; i < 26; i++) { const w = i * 2.4, q = r * (1.05 + 0.2 * ((i * 7) % 5) / 4); m.blatt(oval(mx + Math.cos(w) * q, my + Math.sin(w) * q, 1.6 + (i % 3)), { farbe: i % 4 ? '#bfeaff' : '#ffd45c', licht: [0.5, 0.6] }, 2.6, 0); }
      for (const w of [0, 1.85, 3.9]) m.bei(mx + Math.sin(w) * r * 1.5, my - Math.cos(w) * r * 1.5, { dreh: (w * 180) / Math.PI }, () => m.pappe('M-15 12L0 -24L15 12Z', { farbe: '#ffd45c', muster: 'stift', licht: [0.2, 0.3] }, { z: 4, dick: 5 }));
    });
    return {
      // Flach vor der Nacht, in zwei Farben, und darin die Wiese, zu der es ginge.
      arme: m.teil('arme', () => { for (let i = 0; i < 5; i++) m.blatt(arm(r, (i / 5) * 2 * Math.PI), { farbe: i % 2 ? '#a86bff' : '#62d8f2', licht: [0.3, 0.4] }, 0.4 * (i % 2), 1.2); }),
      innen: m.teil('innen', () => { const q = r * 0.42; m.blatt(oval(0, 0, q), { farbe: '#8fc8ee', licht: [0.2, 0.3], linie: 1.6 }, 0); m.blatt(`M${-q * 0.97} ${q * 0.2}Q0 ${-q * 0.16} ${q * 0.97} ${q * 0.2}A${q} ${q} 0 0 1 ${-q * 0.97} ${q * 0.2}Z`, { farbe: '#7cc05a', muster: 'stift' }, 1, 1.2); m.blatt(oval(-q * 0.4, -q * 0.38, q * 0.17), { farbe: '#fff2b0', licht: [0.4, 0.5] }, 1, 0.9); for (const [x, y] of [[-0.5, 0.45], [0.1, 0.35], [0.45, 0.55]] as const) m.blatt(oval(x * q, y * q, q * 0.07), { farbe: '#ff8fbe' }, 2, 0.7); }),
      oesen: m.teile('oese', OESEN, () => { m.rund(0, 0, 0, [[b * 0.03, 0], [b * 0.056, 0], [b * 0.056, 5], [b * 0.03, 6]], { farbe: '#f2c53d', muster: 'stift' }, { ecken: 13 }); m.blatt(oval(0, 0, b * 0.03), { farbe: '#1d1638' }, 1, 0); }),
      gilt: m.teil('gilt', () => { m.strich(oval(0, 0, b * 0.088), FARBE.tinte, 8, 0); m.strich(oval(0, 0, b * 0.088), { farbe: '#fff6cf', licht: [0.5, 0.5] }, 4.6, 1); }),
      // Hundert lang, nach rechts: In die Länge gezogen wird er beim Malen.
      stiche: m.teile('stich', OESEN, () => { m.strich('M0 0H100', FARBE.tinte, 9, 0); m.strich('M0 0H100', GARN, 5, 1); }), zug: m.teil('zug', () => { m.strich('M0 0H100', FARBE.tinte, 7, 0); m.strich('M0 0H100', GARN, 4, 1); }),
      nadel: m.teil('nadel', () => { m.pappe('M-34 -4.5H16L34 0L16 4.5H-34A4.5 4.5 0 0 1 -34 -4.5Z', { farbe: '#d3dde0', muster: 'stift' }, { z: 0, dick: 5 }); m.blatt(oval(-29, 0, 2.2), { farbe: FARBE.tinte }, 1, 0); }),
      staub: m.teile('staub', STAUB, (i) => m.blatt(oval(0, 0, 2.2 + (i % 3)), { farbe: i % 2 ? '#ffffff' : '#bfeaff', licht: [0.5, 0.6] }, 0, 0)),
      stern: m.teil('stern', () => m.blatt(oval(0, 0, r * 0.3), { farbe: '#ffd9fb', licht: [0.5, 0.6], linie: 1.4 }, 0)),
    };
  },
  male({ arme, innen, oesen, gilt, stiche, zug, nadel, staub, stern }, { a, zeit, t, schuss, muendung, fertig, sanft }, f) {
    if (!a) { for (const e of [arme, innen, ...oesen, gilt, ...stiche, zug, nadel, ...staub, stern]) e.weg(); return; }
    const ort = (nr: number): { x: number; y: number } => aufFeld(f, oesenort(a, nr, zeit)), mitte = { x: f.x + f.b / 2, y: f.y + f.h / 2 };
    // Ein Stich zählt im Kern mit dem Schuss; zu sehen ist er erst, wenn die Nadel da ist.
    const fliegt = schuss !== null && schuss.k < 1, naht = Math.max(0, a.naht - (fliegt && schuss.trifft ? 1 : 0)), gross = 1 - 0.78 * (naht / Z.oesen), dreh = sanft ? 0 : t * 70;
    const linie = (e: Teil, von: { x: number; y: number }, nach: { x: number; y: number }, z: number, bis = 1): void => { const dx = (nach.x - von.x) * bis, dy = (nach.y - von.y) * bis; e.setze(von.x, von.y, { z, dreh: (Math.atan2(dy, dx) * 180) / Math.PI, sx: Math.max(0.001, Math.hypot(dx, dy) / 100) }); };
    arme.setze(mitte.x, mitte.y, { z: 8, dreh, s: gross }); innen.setze(mitte.x, mitte.y, { z: 12, s: gross * (sanft ? 1 : pocht(t * 1.3, 0.03)) });
    staub.forEach((e, i) => { const u = sanft ? (i * 0.37) % 1 : (t * 0.33 + i * 0.173) % 1, w = i * 2.4 + u * 3, q = Z.radius * f.b * (1.2 - u); e.setze(mitte.x + Math.cos(w) * q, mitte.y + Math.sin(w) * q, { z: 10, s: gross * Math.sin(Math.PI * u) + 0.01 }); });
    OESEN.forEach((nr) => { const p = ort(nr); oesen[nr]!.setze(p.x, p.y, { z: 16 }); });
    const ziel = oeseNach(a.naht);
    if (a.naht < Z.oesen && !fertig) { const p = ort(ziel); gilt.setze(p.x, p.y, { z: 30, s: sanft ? 1 : pocht(t * 1.6, 0.07) }); } else gilt.weg();
    // Der nullte Stich macht den Faden nur fest; gezogen wird ab dem zweiten, und der letzte schließt den Stern.
    OESEN.forEach((nr) => { const zu = nr < Z.oesen - 1 ? naht > nr + 1 : naht >= Z.oesen; if (zu) linie(stiche[nr]!, ort(oeseNach(nr)), ort(oeseNach(nr + 1)), 24 + nr * 0.8); else stiche[nr]!.weg(); });
    if (naht >= Z.oesen) stern.setze(mitte.x, mitte.y, { z: 30, s: 0.3 + 0.3 * (sanft ? 1 : pocht(t * 2, 0.15)) }); else stern.weg();
    if (schuss && schuss.k < 1) {
      const hin = aufFeld(f, schuss.ziel), q = unterwegs(muendung, { ...hin, z: 40 }, schuss.k), w = (Math.atan2(hin.y - muendung.y, hin.x - muendung.x) * 180) / Math.PI;
      nadel.setze(q.x, q.y, { z: q.z, dreh: w, s: 1.3 - 0.4 * schuss.k });
      linie(zug, naht > 0 ? ort(oeseNach(naht - 1)) : muendung, q, 36);
    } else {
      // Daneben: Sie trudelt in den Strudel und ist weg.
      const seit = schuss && !schuss.trifft ? schuss.seit - Z.flug : Infinity, u = seit / (FAELLT * 1.2);
      if (schuss && u < 1) { const o = aufFeld(f, schuss.ziel); nadel.setze(o.x + (mitte.x - o.x) * u * u, o.y + (mitte.y - o.y) * u * u, { z: 38, dreh: sanft ? 0 : 700 * u, s: Math.max(0.05, 0.9 * (1 - u)) }); } else nadel.weg();
      zug.weg();
    }
  },
};
