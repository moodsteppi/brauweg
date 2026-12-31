/**
 * Harzspritze am Kobel: Das Törchen hat vier Fugen, und aus einer davon schaut immer das Eichhörnchen heraus. Wo es gerade nicht ist, klebt ein Klecks Harz sie zu; ihm auf die
 * Nase gespritzt, niest es alles wieder weg.
 */
import { schautAus } from '@brauweg/schuhkarton-kern/jagd/spiele/waffen/harz';
import type { HarzAufgabe } from '@brauweg/schuhkarton-kern/jagd/typen';
import { SPIEL } from '@brauweg/schuhkarton-kern/jagd/werte';

import { FARBE, wuerfel } from '../../../modelle/stil-haus';
import { baueKopf } from '../../modelle/wildgarten/eichhorn';
import { HARZGOLD } from '../../modelle/wildgarten/waffen';
import type { Modell, Teil } from '../modell';
import { oval } from '../pfad';
import { plopp, pocht } from '../regung';
import { aufFeld, FAELLT, QUADRAT, unterwegs, type Waffenbau } from './gemeinsam';

const { fugen, takt } = SPIEL.harz, FUGEN = [0, 1, 2, 3] as const, AUS = [{ x: -1, y: 0 }, { x: 0, y: -1 }, { x: 1, y: 0 }, { x: 0, y: 1 }] as const;
/** Halbmesser des Törchens und der Öffnung dahinter, als Anteil des Felds: Die Fugen liegen dazwischen. */
const TOR = 0.235, OEFFNUNG = 0.365;
/** So schnell (s) taucht es auf und wieder ab, und so lange schüttelt es sich nach einem Treffer auf die Nase. */
const TAUCHT = 0.13, NIEST = 0.6;
interface Teile { kopf: Teil; tor: Teil; ringe: Teil[]; kleckse: Teil[]; tropfen: Teil[]; fliegt: Teil; klatscht: Teil }

const klecks = (m: Modell, r: number, nr: number): void => {
  const a = { farbe: HARZGOLD, linie: 1.5, licht: [0.35, 0.45] as const };
  m.schatten(4, 7, 0, r * 1.7, r * 1.2, 0.32);
  for (const [x, y, z, g] of [[0, 0, 8, 1], [-0.85, 0.12, 5, 0.72], [0.88, -0.05, 5, 0.7], [0.3, 0.5, 6, 0.62], [-0.42, -0.4, 5, 0.6]] as const) m.kugel(x * r, (y + 0.1 * Math.sin(nr * 3 + x * 5)) * r, z, g * r * 0.74, a, { ecken: 12, rz: g * r * 0.42 });
  m.strich(`M${-r * 0.5} ${-r * 0.24}Q${-r * 0.1} ${-r * 0.52} ${r * 0.4} ${-r * 0.3}`, { farbe: '#fff0c0', licht: [0.4, 0.5] }, 4, 8 + r * 0.33);
};

export const harzbau: Waffenbau<HarzAufgabe, Teile> = {
  weise: 'schuss', flug: 0.2, fenster: QUADRAT,
  // Dorthin, wo es noch offen ist und wo es nicht gleich auftaucht.
  richtig(a, zeit) { const da = schautAus(a, zeit), bald = schautAus(a, zeit + 0.35), frei = FUGEN.filter((i) => !a.zu[i] && i !== da), nr = frei.find((i) => i !== bald) ?? frei[0] ?? a.zu.indexOf(false); return nr < 0 ? null : fugen[nr]!; },
  baue(m, f) {
    const z = wuerfel(77), cx = f.x + f.b / 2, cy = f.y + f.h / 2, r = TOR * f.b, R = OEFFNUNG * f.b, holz = ['#a17d55', '#8b6a48', '#b48d62', '#93714d'] as const;
    m.stueck(() => {
      // Der Kobel: eine Kugel aus Zweigen, und vorn ein Rahmen aus einem gebogenen Ast.
      m.rund(cx, cy, -6, [[0, 0], [R * 1.62, 0], [R * 1.5, 9], [R * 1.2, 15], [0, 15]], { farbe: '#9a7650', muster: 'dielen' }, { ecken: 30, hart: 0.2 });
      for (let i = 0; i < 46; i++) { const w = i * 2.4, d = R * (1.16 + z() * 0.36), l = 0.3 + z() * 0.24; const p = (u: number, o: number): string => `${(cx + Math.cos(w + u * l) * (d + o)).toFixed(1)} ${(cy + Math.sin(w + u * l) * (d + o)).toFixed(1)}`; m.schlauch(`M${p(-1, 7)}Q${p(0, -5)} ${p(1, 6)}`, 3.4 + z() * 2.4, { farbe: holz[i % 4]!, muster: 'dielen', linie: 1.1 }, { z: 9 + z() * 5, ecken: 5 }); }
      for (const [w, d] of [[0.7, 1.55], [2.6, 1.5], [3.9, 1.6], [5.5, 1.52]] as const) for (const s of [-0.5, 0, 0.5]) m.bei(cx + Math.cos(w) * R * d, cy + Math.sin(w) * R * d, { z: 18, dreh: (w + s) * 57 + 90 }, () => m.pappe('M0 4Q15 -10 0 -34Q-15 -10 0 4Z', { farbe: s ? '#7fae66' : '#8dbb78', muster: 'stift' }, { z: 3, dick: 2 }));
      // Drinnen ist es dunkel; nur in den vier Fugen fällt Licht hindurch.
      m.rund(cx, cy, 10, [[0, 0], [R, 0], [R, 0.4], [0, 0.4]], { farbe: '#33241f', linie: 1.6 }, { ecken: 32 });
      m.rund(cx, cy, 10, [[R * 0.98, 0], [R * 1.14, 0], [R * 1.17, 8], [R * 1.05, 14], [R * 0.98, 9]], { farbe: '#c49a68', muster: 'dielen' }, { ecken: 32, hart: 0.1 });
      for (const { x, y } of AUS) m.schein(cx + x * R * 0.82, cy + y * R * 0.82, 11.5, R * 0.42, R * 0.42, '#ffdf9a', 0.55);
    });
    const g = f.b * 0.075;
    return {
      kopf: m.teil('kopf', () => m.fremd({ s: 1 }, (k) => baueKopf(k, 11))),
      tor: m.teil('tor', () => {
        m.schatten(5, 8, 0, r * 1.2, r * 1.2, 0.4);
        m.rund(0, 0, 0, [[0, 0], [r * 0.95, 0], [r, 4], [r, 11], [r * 0.93, 14], [0, 14]], { farbe: '#d14a3a', muster: 'dielen' }, { ecken: 28 });
        for (const x of [-0.42, 0.05, 0.5]) m.strich(`M${x * r} ${-r * 0.8}V${r * 0.8}`, '#a3352a', 2.6, 14.6);
        // Ein Herz als Guckloch, ein Messingknauf, und wer hier wohnt.
        m.blatt(`M0 ${r * 0.02}C${-r * 0.34} ${-r * 0.24} ${-r * 0.22} ${-r * 0.56} 0 ${-r * 0.36}C${r * 0.22} ${-r * 0.56} ${r * 0.34} ${-r * 0.24} 0 ${r * 0.02}Z`, '#3a2420', 15, 1.6);
        m.kugel(r * 0.62, r * 0.12, 18, 6.5, { farbe: '#f0c04a' }, { ecken: 10 });
        m.pappe(`M${-r * 0.5} ${r * 0.28}H${r * 0.5}V${r * 0.62}H${-r * 0.5}Z`, { farbe: FARBE.creme, muster: 'papier' }, { z: 17, dick: 2.4 });
        m.bei(0, r * 0.45, { z: 17.6 }, () => { m.blatt('M-6 5Q-12 -4 -3 -10Q0 -13 3 -10Q12 -4 6 5Z', '#b8763a', 0.2, 1.4); m.blatt('M-9 -4Q0 -11 9 -4L6 -9Q0 -14 -6 -9Z', '#8fae5a', 0.6, 1.1); });
      }),
      ringe: m.teile('ring', FUGEN, () => { m.strich(oval(0, 0, g * 1.5), FARBE.tinte, 9, 0); m.strich(oval(0, 0, g * 1.5), { farbe: '#fff6cf', licht: [0.4, 0.4] }, 5, 1); }),
      kleckse: m.teile('klecks', FUGEN, (nr) => klecks(m, g * 1.35, nr)),
      tropfen: m.teile('tropfen', FUGEN, () => m.gedreht(0, 0, 0, [[0, -g * 1.7], [g * 0.34, -g * 1.3], [g * 0.2, -g * 0.5], [g * 0.3, 0]], { farbe: HARZGOLD, linie: 1.2, licht: [0.4, 0.5] }, { ecken: 9, hart: 0 })),
      fliegt: m.teil('fliegt', () => klecks(m, g * 0.8, 1)), klatscht: m.teil('klatscht', () => klecks(m, g * 1.1, 2)),
    };
  },
  male({ kopf, tor, ringe, kleckse, tropfen, fliegt, klatscht }, { a, zeit, t, schuss, muendung, fertig, sanft }, f) {
    if (!a) { for (const e of [kopf, tor, ...ringe, ...kleckse, ...tropfen, fliegt, klatscht]) e.weg(); return; }
    const inDerLuft = schuss !== null && schuss.k < 1, ab = schuss ? schuss.seit - harzbau.flug : -1, getroffen = schuss?.trifft ? FUGEN.reduce<number>((best, i) => (Math.hypot(fugen[i]!.x - schuss.ziel.x, fugen[i]!.y - schuss.ziel.y) < Math.hypot(fugen[best]!.x - schuss.ziel.x, fugen[best]!.y - schuss.ziel.y) ? i : best), 0) : -1;
    const mitte = aufFeld(f, { x: 0.5, y: 0.5 }), nr = fertig ? null : schautAus(a, zeit), letzte = a.zu.filter((zu) => !zu).length <= 1, niest = schuss !== null && !schuss.trifft && ab >= 0 && ab < NIEST ? 1 - ab / NIEST : 0;
    for (const i of FUGEN) {
      const o = aufFeld(f, fugen[i]!), zu = a.zu[i]! && !(inDerLuft && i === getroffen), frisch = i === getroffen && !inDerLuft ? plopp(ab + 0.04, 0.24) : 1;
      if (zu) { kleckse[i]!.setze(o.x, o.y, { z: 26, dreh: i % 2 ? 0 : 90, s: frisch, sx: 1.25 }); const zieht = sanft ? 0.6 : Math.min(1, Math.max(0, ab)) ; tropfen[i]!.setze(o.x + (i % 2 ? 16 : 0), o.y + 12, { z: 36, s: 0.9, sy: i === getroffen ? 0.3 + 0.9 * zieht : 1.2 }); } else { kleckse[i]!.weg(); tropfen[i]!.weg(); }
      // Der Ring zeigt, wo jetzt frei ist.
      if (!zu && !fertig && (i !== nr || letzte)) ringe[i]!.setze(o.x, o.y, { z: 40, s: sanft ? 1 : pocht(t + i, 0.08) }); else ringe[i]!.weg();
    }
    // Der Kopf fährt aus der Fuge heraus, blinzelt und ist wieder weg. Klebt alles bis auf eine, bleibt er drin.
    if (nr === null || letzte) kopf.weg();
    else {
      const seit = (((zeit - a.ab) % takt) + takt) % takt, raus = sanft ? 1 : Math.min(1, seit / TAUCHT, (takt - seit) / TAUCHT), weit = (0.17 + 0.175 * raus) * f.b, { x, y } = AUS[nr]!, w = niest * Math.sin(t * 60) * 7;
      kopf.setze(mitte.x + x * weit + w, mitte.y + y * weit + 16, { z: 17 + 7 * raus, s: 0.86, dreh: x * 14 + (sanft ? 0 : Math.sin(t * 7) * 5) + niest * Math.sin(t * 47) * 16, wende: x * -14 });
    }
    // Es rüttelt von innen am Törchen, solange noch etwas offen ist.
    const ruettelt = sanft || fertig ? 0 : Math.max(0, Math.sin(t * 2.3)) * Math.sin(t * 41);
    tor.setze(mitte.x + ruettelt * 1.6, mitte.y, { z: 27, dreh: ruettelt * 1.2 });
    if (inDerLuft) { const p = unterwegs(muendung, { ...aufFeld(f, schuss.ziel), z: 40 }, schuss.k); fliegt.setze(p.x, p.y - 30 * Math.sin(Math.PI * schuss.k), { z: p.z, s: 0.7 + 0.3 * schuss.k, sx: 1.3 }); } else fliegt.weg();
    if (schuss && !schuss.trifft && ab >= 0 && ab < FAELLT * 1.5) { const o = aufFeld(f, schuss.ziel); klatscht.setze(o.x, o.y + 150 * ab * ab, { z: 48, sx: 1.2, sy: 1 + ab, s: 1 - ab / (FAELLT * 1.5) }); } else klatscht.weg();
  },
};
