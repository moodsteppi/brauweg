/**
 * Stammkanone am Damm: Drei Reihen Äste, und in jeder treibt ein Loch hin und her, durch das der Fluss schießt. Die unterste ist zuerst dran. Der Stamm ist eine Weile unterwegs,
 * also zielt man dorthin, wo das Loch gleich ist; sitzt er, steckt er darin wie ein Korken und die Reihe hält still.
 */
import { lueckenort } from '@brauweg/schuhkarton-kern/jagd/spiele/waffen/biber';
import type { BiberAufgabe } from '@brauweg/schuhkarton-kern/jagd/typen';
import { SPIEL } from '@brauweg/schuhkarton-kern/jagd/werte';

import { FARBE, wuerfel } from '../../../modelle/stil-haus';
import type { Modell, Teil } from '../modell';
import { eckig, oval } from '../pfad';
import { plopp, pocht } from '../regung';
import { aufFeld, FAELLT, prallt, QUADRAT, unterwegs, type Waffenbau } from './gemeinsam';

const { hoch: HOCH, trifft, flug } = SPIEL.biber, REIHEN = HOCH.map((_, i) => i), STRAENGE = Array.from({ length: 12 }, (_, i) => i), GISCHT = Array.from({ length: 9 }, (_, i) => i);
/** Halbmesser von Loch und Stamm als Anteil des Felds, und wo links und rechts die Pfosten stehen. */
const LOCH = trifft * 0.92, PFOSTEN = 0.045;
/** Die Äste einer Reihe sind so lang gebaut und werden gestaucht, bis sie zwischen Pfosten und Loch passen. */
const LANG = 100;
interface Teile { links: Teil[]; rechts: Teil[]; loecher: Teil[]; ringe: Teil[]; staemme: Teil[]; straenge: Teil[]; gischt: Teil[]; fliegt: Teil; faellt: Teil; /** Wo die Reihe stehen blieb, als ihr Stamm saß. */ sitzt: (number | null)[] }

/** Ein Stamm, von vorn gesehen: Rinde, Schnittfläche mit Ringen, und an der Kante hat jemand genagt. */
function korken(m: Modell, r: number, nr: number): void {
  m.schatten(4, 7, -14, r * 1.2, r * 1.2, 0.4);
  m.rund(0, 0, -16, [[0, 0], [r * 0.98, 0], [r * 1.02, 10], [r, 26], [r * 0.86, 33], [0, 33]], { farbe: '#8a6443', muster: 'dielen' }, { ecken: 20, hart: 0.2 });
  m.blatt(oval(0, 0, r * 0.84), { farbe: '#f0d8a4', muster: 'papier' }, 18, 1.5);
  for (const q of [0.6, 0.38, 0.17]) m.strich(oval(r * 0.04, -r * 0.03, r * q), '#c79a5e', 2.6, 18.8);
  for (let i = 0; i < 7; i++) { const w = i * 0.9 + nr, d = r * 0.9; m.bei(Math.cos(w) * d, Math.sin(w) * d, { z: 15, dreh: (w * 180) / Math.PI + 90 }, () => m.blatt('M-6 3Q0 -5 6 3L3 7H-3Z', '#fff0cc', 2, 1.1)); }
}

export const biberbau: Waffenbau<BiberAufgabe, Teile> = {
  weise: 'schuss', flug, fenster: QUADRAT,
  richtig: (a, zeit) => (a.fest < a.reihen.length ? lueckenort(a, a.fest, zeit + flug) : null),
  baue(m, f) {
    const z = wuerfel(313), { x, y, b, h } = f, r = LOCH * b, rinde = ['#8a6443', '#a07a52', '#74543a', '#b48d62'] as const;
    m.stueck(() => {
      m.blatt(eckig(x + b * 0.03, y - 14, b * 0.94, h + 34), { farbe: '#2f6f86', muster: 'stift' }, 0, 1.6);
      // Oben hängt der Schieber; der ist ja leider offen.
      m.pappe(eckig(x + b * 0.05, y - 34, b * 0.9, h * 0.19 + 34, 3), { farbe: '#c49a68', muster: 'dielen' }, { z: 16, dick: 8 }); m.pappe(eckig(x + b * 0.05, y + h * 0.19 - 9, b * 0.9, 10), { farbe: '#7d8a92', muster: 'stift' }, { z: 20, dick: 4 });
      for (const s of [0.2, 0.5, 0.8]) m.rund(x + b * s, y + h * 0.19 - 4, 20, [[0, 0], [4, 0], [3, 3], [0, 3.4]], '#c3cfd2', { ecken: 8 });
    });
    for (const s of [-1, 1] as const) m.stueck(() => {
      const px = x + b * (s < 0 ? PFOSTEN : 1 - PFOSTEN);
      for (let i = 0; i < 11; i++) { const py = y - 8 + i * ((h + 20) / 10), l = 46 + z() * 22; m.schlauch(`M${px} ${py + 4}L${px + s * l} ${py + (z() - 0.5) * 22}`, 8 + z() * 3, { farbe: rinde[Math.floor(z() * 4)]!, muster: 'dielen' }, { z: 3 + (i % 2) * 5, ecken: 8 }); m.kugel(px + s * l, py + 2, 5, 7, { farbe: '#ecd3a2', linie: 1.1 }, { ecken: 8 }); }
      m.pappe(eckig(px - 14, y - 46, 28, h + 72, 4), { farbe: '#9a7148', muster: 'dielen' }, { z: 34, dick: 28 });
    });
    // Drei Äste übereinander, von der Kante am Loch nach außen.
    const buendel = (s: number, nr: number): void => { for (const [i, dy] of [-0.66, 0, 0.66].entries()) { const o = dy * r * 1.24, kurz = i === 1 ? 7 : 0; m.schlauch(`M${s * kurz} ${o}L${s * LANG} ${o + (z() - 0.5) * 3}`, r * 0.43, { farbe: rinde[(i + nr + (s > 0 ? 1 : 0)) % 4]!, muster: 'dielen' }, { z: 14 + (i === 1 ? 5 : 0), ecken: 9 }); m.kugel(s * kurz, o, 14 + (i === 1 ? 5 : 0), r * 0.36, { farbe: '#ecd3a2', linie: 1.2 }, { ecken: 9, rz: r * 0.36 }); } };
    return {
      links: m.teile('links', REIHEN, (nr) => buendel(-1, nr)), rechts: m.teile('rechts', REIHEN, (nr) => buendel(1, nr)),
      loecher: m.teile('loch', REIHEN, () => { m.blatt(oval(0, 0, r * 1.04), { farbe: '#8fd3dc', licht: [0.2, 0.25] }, 2, 1.4); m.blatt(oval(0, 0, r * 0.66), { farbe: '#dff2f6', licht: [0.3, 0.35] }, 3, 0); }),
      ringe: m.teile('ring', REIHEN, () => { m.strich(oval(0, 0, r * 1.12), FARBE.tinte, 9, 0); m.strich(oval(0, 0, r * 1.12), { farbe: '#fff6cf', licht: [0.4, 0.4] }, 5, 1); }),
      staemme: m.teile('stamm', REIHEN, (nr) => korken(m, r, nr)),
      straenge: m.teile('strang', STRAENGE, (i) => m.schlauch(`M0 -26Q${i % 2 ? 6 : -6} 0 0 26`, (t) => 5 * Math.sin(Math.PI * (0.12 + 0.76 * t)), { farbe: i % 3 ? '#e6f6f9' : '#8ccbdc', linie: 0.8, licht: [0.25, 0.25] }, { ecken: 6 })),
      gischt: m.teile('gischt', GISCHT, () => { for (const [a, c, g] of [[0, 0, 11], [11, -4, 8], [-10, 2, 8], [2, -9, 7]] as const) m.kugel(a, c, 0, g, { farbe: '#f6fcfb', linie: 1.1, licht: [0.2, 0.2] }, { ecken: 8 }); }),
      fliegt: m.teil('fliegt', () => korken(m, r, 5)), faellt: m.teil('faellt', () => korken(m, r, 3)),
      sitzt: REIHEN.map(() => null),
    };
  },
  male(teile, { a, zeit, t, schuss, muendung, fertig, sanft }, f) {
    const { links, rechts, loecher, ringe, staemme, straenge, gischt, fliegt, faellt, sitzt } = teile;
    if (!a) { for (const e of [...links, ...rechts, ...loecher, ...ringe, ...staemme, ...straenge, ...gischt, fliegt, faellt]) e.weg(); sitzt.fill(null); return; }
    const inDerLuft = schuss !== null && schuss.k < 1, fest = a.fest - (inDerLuft && schuss.trifft ? 1 : 0), r = LOCH * f.b, unten = f.y + f.h * 1.04;
    const orte = REIHEN.map((nr) => {
      // Noch frei: Sie treibt. Sitzt der Stamm, bleibt sie stehen, wo er sie traf.
      if (nr >= a.fest) sitzt[nr] = null; else sitzt[nr] ??= schuss?.trifft && schuss.nr === nr ? lueckenort(a, nr, schuss.um + flug).x : 0.5;
      const frei = lueckenort(a, nr, zeit); return aufFeld(f, nr < fest ? { x: sitzt[nr]!, y: frei.y } : frei);
    });
    for (const nr of REIHEN) {
      const o = orte[nr]!, wackelt = sanft || nr < fest ? 0 : 1.6 * Math.sin(t * 13 + nr * 2), kante = { l: f.x + PFOSTEN * f.b, r: f.x + (1 - PFOSTEN) * f.b };
      links[nr]!.setze(o.x - r, o.y + wackelt, { sx: Math.max(0.05, (o.x - r - kante.l) / LANG) }); rechts[nr]!.setze(o.x + r, o.y - wackelt, { sx: Math.max(0.05, (kante.r - o.x - r) / LANG) });
      loecher[nr]!.setze(o.x, o.y, { z: 4, s: sanft ? 1 : pocht(t * 2 + nr, 0.05) });
      if (nr < fest) { const neu = schuss?.trifft && nr === schuss.nr ? plopp(schuss.seit - flug + 0.05, 0.25) : 1; staemme[nr]!.setze(o.x, o.y, { z: 26 + 12 * (1 - neu), dreh: nr * 50, s: 0.9 + 0.1 * neu }); } else staemme[nr]!.weg();
      if (nr === a.fest && !fertig && !inDerLuft) ringe[nr]!.setze(o.x, o.y, { z: 44, s: sanft ? 1 : pocht(t, 0.05) }); else ringe[nr]!.weg();
    }
    // Aus jedem offenen Loch schießt es heraus und fällt über die Reihen darunter.
    straenge.forEach((g, i) => { const nr = i % REIHEN.length, o = orte[nr]!; if (nr < fest || fertig) { g.weg(); return; } const k = sanft ? 0.4 : (t * (1.5 + (i % 4) * 0.2) + i * 0.29) % 1, seite = (((i * 0.618) % 1) - 0.5) * r * 1.3; g.setze(o.x + seite * (1 + 0.5 * k), o.y + (unten - o.y) * k * k, { z: 30 + 26 * Math.sin(Math.PI * Math.min(1, k * 1.4)), s: 0.7 + 0.35 * k, sy: 0.35 + k }); });
    gischt.forEach((g, i) => { const nr = i % REIHEN.length, o = orte[nr]!; if (nr < fest || fertig) { g.weg(); return; } const k = sanft ? 0.4 : (t * 2.1 + i * 0.29) % 1, amLoch = i < 3; g.setze(o.x + (amLoch ? 0 : (i - 5.5) * 9) + 5 * Math.sin(t * 9 + i), (amLoch ? o.y + 5 : unten) - 12 * Math.sin(Math.PI * k), { z: amLoch ? 30 : 46, s: (amLoch ? 0.75 : 0.6) + 0.5 * Math.sin(Math.PI * k) }); });
    if (inDerLuft) { const p = unterwegs(muendung, { ...aufFeld(f, schuss.ziel), z: 34 }, schuss.k); fliegt.setze(p.x, p.y - 54 * Math.sin(Math.PI * schuss.k), { z: p.z + 20 * Math.sin(Math.PI * schuss.k), dreh: sanft ? 0 : 300 * schuss.k, s: 0.8 + 0.2 * schuss.k }); } else fliegt.weg();
    const ab = schuss && !schuss.trifft ? schuss.seit - flug : -1;
    if (schuss && ab >= 0 && ab < FAELLT) prallt(faellt, aufFeld(f, schuss.ziel), ab, sanft, 50); else faellt.weg();
  },
};
