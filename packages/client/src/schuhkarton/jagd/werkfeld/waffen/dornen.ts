/**
 * Dornenwerfer an der Schneise: Links hängt der Anfang der Ranke in der verkohlten Hecke, und Samen für Samen wächst sie hinüber. Der nächste muss in ihrer Reichweite landen, dem
 * hellen Kreis um die Knospe. Auf den drei Glutnestern, die der Mäher zurückließ, verpufft er.
 */
import { hinueber, inGlut, samenort, spitze } from '@brauweg/schuhkarton-kern/jagd/spiele/waffen/dornen';
import type { DornenAufgabe } from '@brauweg/schuhkarton-kern/jagd/typen';
import { SPIEL } from '@brauweg/schuhkarton-kern/jagd/werte';

import { FARBE, wuerfel } from '../../../modelle/stil-haus';
import type { Modell, Teil } from '../modell';
import { eckig, oval } from '../pfad';
import { kette, plopp, pocht } from '../regung';
import { aufFeld, FAELLT, prallt, QUADRAT, unterwegs, type Waffenbau } from './gemeinsam';

const { weit: REICHT, glut: GLUT } = SPIEL.dornen, GRUEN = '#5f9a45', NESTER = GLUT.orte.map((_, i) => i), GLIEDER = [0, 1, 2, 3, 4] as const;
/** Mehr Stücke als sonst je gebraucht werden; wer im Kreis wächst, sieht nur die letzten. */
const STUECKE = Array.from({ length: 14 }, (_, i) => i), FUNKEN = Array.from({ length: 9 }, (_, i) => i);
/** So lange (s) wächst ein neues Stück, und so lange raucht ein verbrannter Samen. */
const WAECHST = 0.28, PUFF = 0.7;
const BLUETEN = ['#ff7fc0', '#ffd23f', '#f6f0ff'] as const;
interface Teile { ketten: Teil[][]; dornen: Teil[][]; blueten: Teil[]; nester: Teil[]; funken: Teil[]; knospe: Teil; reichweite: Teil; fliegt: Teil; faellt: Teil; puff: Teil; haken: Teil }

const samen = (m: Modell): void => { m.kugel(0, 0, 0, 11, { farbe: '#8d5a3a', muster: 'stift' }, { ecken: 11, ry: 14 }); for (const [x, y] of [[-10, -4], [10, -4], [0, -14], [-7, 9], [7, 9]] as const) m.gedreht(x, y, 0, [[3, 3], [1.6, -2], [0, -8]], { farbe: '#f0dfa8', linie: 1 }, { ecken: 6 }); m.blatt('M0 -12Q12 -24 3 -32Q-8 -24 0 -12Z', '#8fce62', 4, 1.3); };

export const dornenbau: Waffenbau<DornenAufgabe, Teile> = {
  weise: 'schuss', flug: 0.22, fenster: QUADRAT,
  richtig: (a) => (hinueber(a) >= 1 ? null : samenort(a)),
  baue(m, f) {
    const z = wuerfel(191), { x, y, b, h } = f, laub = ['#5c9a52', '#4c8748', '#6fae5c', '#7fbb62'] as const, gluht = (px: number, py: number): void => { m.kugel(px, py, 12, 3.4 + z() * 2, { farbe: '#ff8a3c', linie: 0.8, licht: [0.8, 0.8] }, { ecken: 7 }); m.schein(px, py, 14, 17, 17, '#ff8a3c', 0.6); };
    const blattwerk = (px: number, py: number, hoch: number): void => m.bei(px, py, { z: hoch, dreh: z() * 360, kipp: 14 }, () => m.blatt('M0 14Q13 0 0 -18Q-13 0 0 14Z', { farbe: laub[Math.floor(z() * 4)]!, muster: 'stift' }, 0.5 + z() * 3, 1.3));
    m.stueck(() => {
      // Hinter dem Loch liegt die Freiheit: Wiese, Himmel und ein Weg. Die soll weg.
      m.blatt(eckig(x + b * 0.04, y - 6, b * 0.92, h + 24), '#cfe9ee', 0); m.blatt(`M${x + b * 0.04} ${y + h * 0.6}Q${x + b * 0.4} ${y + h * 0.5} ${x + b * 0.96} ${y + h * 0.62}V${y + h + 18}H${x + b * 0.04}Z`, { farbe: '#a9d07f', muster: 'stift' }, 0.6, 1.4);
      m.blatt(`M${x + b * 0.38} ${y + h + 18}Q${x + b * 0.6} ${y + h * 0.8} ${x + b * 0.5} ${y + h * 0.56}Q${x + b * 0.76} ${y + h * 0.8} ${x + b * 0.66} ${y + h + 18}Z`, { farbe: '#ecd9a8', muster: 'stift' }, 0.9, 1);
      m.blatt(oval(x + b * 0.7, y + h * 0.13, 17), { farbe: '#fff3bd', licht: [0.5, 0.5] }, 0.4);
    });
    // Die Hecke links, rechts und oben, am Rand verkohlt.
    for (const s of [0, 1] as const) m.stueck(() => {
      const wx = s ? x + b * 0.93 : x + b * 0.07, aus = s ? 1 : -1, zacken = Array.from({ length: 13 }, (_, i): string => `${(wx - aus * (i % 2 ? 9 : 0)).toFixed(1)} ${(y - 26 + (i / 12) * (h + 50)).toFixed(1)}`).join('L');
      m.pappe(`M${zacken}L${wx + aus * 66} ${y + h + 24}L${wx + aus * 66} ${y - 26}Z`, { farbe: '#548f4c', muster: 'flausch' }, { z: 7, dick: 7 });
      m.strich(`M${zacken}`, '#2c2426', 13, 7.8); for (let i = 0; i < 5; i++) gluht(wx - aus * 5, y + h * (0.06 + i * 0.22 + z() * 0.06));
      for (let i = 0; i < 26; i++) blattwerk(wx + aus * (20 + z() * 40), y - 14 + z() * (h + 26), 8);
    });
    m.stueck(() => { m.pappe(`M${x - 48} ${y - 58}H${x + b + 48}V${y - 14}${Array.from({ length: 12 }, (_, i) => `L${(x + b - (i + 0.5) * (b / 12)).toFixed(1)} ${(y - 14 + (i % 2 ? 0 : 12)).toFixed(1)}`).join('')}L${x - 48} ${y - 14}Z`, { farbe: '#4c8748', muster: 'flausch' }, { z: 9, dick: 7 }); for (let i = 0; i < 24; i++) blattwerk(x - 36 + z() * (b + 72), y - 50 + z() * 34, 10); });
    const g = GLUT.r * b, r = REICHT * b;
    return {
      ketten: STUECKE.map((nr) => m.teile(`ranke${nr}`, GLIEDER, (i) => m.schlauch('M-5 0L5 0', 6.6 - (i % 2) * 0.5, { farbe: (nr + i) % 3 ? GRUEN : '#6fae4f', muster: 'stift', linie: 1.5 }, { ecken: 8 }))),
      dornen: STUECKE.map((nr) => m.teile(`dorn${nr}`, [0, 1], () => m.bei(0, 0, { kipp: 24 }, () => m.gedreht(0, -3, 0, [[4.8, 0], [2.2, 9], [0, 19]], { farbe: '#f0dfa8', linie: 1.2 }, { ecken: 7, hart: 0.2 })))),
      // An jedem Knoten geht eine Blüte auf.
      blueten: m.teile('bluete', STUECKE, (nr) => { const farbe = BLUETEN[nr % 3]!; for (let i = 0; i < 5; i++) { const w = (i / 5) * 2 * Math.PI; m.blatt(oval(Math.cos(w) * 10, Math.sin(w) * 10, 7.4), { farbe, muster: 'stift' }, i * 0.12, 1.2); } m.kugel(0, 0, 1, 5.4, { farbe: nr % 3 === 1 ? '#c2604f' : '#ffe27a', licht: [0.2, 0.2] }, { ecken: 9, rz: 3 }); }),
      // Ein Nest aus verkohlten Ästen, darin glüht es. So groß, wie es den Samen verbrennt.
      nester: m.teile('nest', NESTER, (nr) => {
        m.schein(0, 0, 0, g * 1.5, g * 1.5, '#ff7a2a', 0.75);
        m.rund(0, 0, 1, [[0, 0], [g * 0.94, 0], [g * 0.86, 7], [g * 0.5, 11], [0, 12]], { farbe: '#a93a20', muster: 'stift', licht: [0.35, 0.4] }, { ecken: 20 });
        m.kugel(0, 0, 9, g * 0.56, { farbe: '#ff9a3c', linie: 0, licht: [0.85, 0.9] }, { ecken: 14, rz: 7 }); m.kugel(0, 0, 12, g * 0.27, { farbe: '#ffe07a', linie: 0, licht: [1, 1] }, { ecken: 10, rz: 6 });
        for (let i = 0; i < 13; i++) { const w = i * 2.4 + nr, q = g * (0.3 + 0.55 * ((i * 0.618) % 1)), l = g * (0.36 + z() * 0.22); m.schlauch(`M${(Math.cos(w) * q - Math.sin(w) * l).toFixed(1)} ${(Math.sin(w) * q + Math.cos(w) * l).toFixed(1)}L${(Math.cos(w) * q + Math.sin(w) * l).toFixed(1)} ${(Math.sin(w) * q - Math.cos(w) * l).toFixed(1)}`, 3.6 + z() * 2, { farbe: i % 4 ? '#3a2d2c' : '#5a4038', muster: 'dielen', linie: 1 }, { z: 9 + (i % 4) * 3, ecken: 6 }); }
        for (let i = 0; i < 5; i++) { const w = i * 1.26 + nr * 2; gluht(Math.cos(w) * g * 0.45, Math.sin(w) * g * 0.45); }
      }),
      funken: m.teile('funke', FUNKEN, (i) => m.kugel(0, 0, 0, 2.6 + (i % 3), { farbe: i % 2 ? '#ffd23f' : '#ff8a3c', linie: 0, licht: [0.9, 0.95] }, { ecken: 6 })),
      knospe: m.teil('knospe', () => { m.kugel(0, 0, 0, 13, { farbe: '#8fce62', muster: 'stift' }, { ecken: 12, ry: 12, rz: 9 }); for (const s of [-1, 1]) m.blatt(`M0 0Q${s * 12} -20 ${s * 26} -14Q${s * 18} 2 0 0Z`, '#7fbb62', 6, 1.3); m.kugel(0, -3, 7, 6, { farbe: '#ff7fc0' }, { ecken: 9 }); }),
      // Gestrichelt, so weit kommt sie.
      reichweite: m.teil('reichweite', () => { for (let i = 0; i < 18; i++) { const w = (i / 18) * 2 * Math.PI, v = w + 0.2, d = `M${(Math.cos(w) * r).toFixed(1)} ${(Math.sin(w) * r).toFixed(1)}A${r} ${r} 0 0 1 ${(Math.cos(v) * r).toFixed(1)} ${(Math.sin(v) * r).toFixed(1)}`; m.strich(d, FARBE.tinte, 8.5, 0); m.strich(d, { farbe: '#fff6cf', licht: [0.4, 0.4] }, 4.6, 1); } }),
      // Drüben wartet ein krummer Ast, an dem sie sich festhält.
      haken: m.teil('haken', () => { m.schatten(4, 7, 0, 24, 24, 0.35); m.schlauch('M36 14Q14 16 6 4Q-6 -12 6 -20Q19 -22 17 -8', (t) => 9 - t * 3.6, { farbe: '#8d6748', muster: 'dielen' }, { z: 8, ecken: 9 }); }),
      fliegt: m.teil('fliegt', () => samen(m)), faellt: m.teil('faellt', () => samen(m)),
      puff: m.teil('puff', () => { for (const [a, c, q] of [[0, 0, 15], [14, -6, 11], [-13, -3, 12], [3, -17, 11]] as const) m.kugel(a, c, 0, q, { farbe: '#6d6468', linie: 1.2, licht: [0.1, 0.1] }, { ecken: 9 }); }),
    };
  },
  male({ ketten, dornen, blueten, nester, funken, knospe, reichweite, haken, fliegt, faellt, puff }, { a, t, schuss, muendung, fertig, sanft }, f) {
    if (!a) { for (const e of [...ketten.flat(), ...dornen.flat(), ...blueten, ...nester, ...funken, knospe, reichweite, haken, fliegt, faellt, puff]) e.weg(); return; }
    const inDerLuft = schuss !== null && schuss.k < 1, ab = schuss ? schuss.seit - dornenbau.flug : -1, da = a.ranken.length - (inDerLuft && schuss.trifft ? 1 : 0), erste = Math.max(1, da - STUECKE.length), waechst = schuss?.trifft && ab >= 0 ? Math.min(1, ab / WAECHST) : 1;
    a.glut.forEach((g, i) => { const o = aufFeld(f, g); nester[i]!.setze(o.x, o.y, { z: 14, s: sanft ? 1 : pocht(t * 0.7 + i, 0.025) }); });
    // Aus jedem Nest steigen Funken.
    funken.forEach((e, i) => { const g = a.glut[i % a.glut.length]!, o = aufFeld(f, g), k = (t * (0.5 + (i % 4) * 0.12) + i * 0.37) % 1; if (sanft) { e.weg(); return; } e.setze(o.x + Math.sin(i * 2.4) * f.b * 0.09 + 6 * Math.sin(t * 3 + i), o.y - k * f.h * 0.24, { z: 34 + 10 * k, s: 1 - k }); });
    const rechts = aufFeld(f, { x: 0.92, y: spitze(a).x > 0.7 ? spitze(a).y : 0.5 });
    haken.setze(rechts.x, rechts.y, { z: 12 });
    let kopf = aufFeld(f, a.ranken[0]!);
    STUECKE.forEach((nr) => {
      const i = erste + nr, teile = [...ketten[nr]!, ...dornen[nr]!, blueten[nr]!];
      if (i >= da) { for (const e of teile) e.weg(); return; }
      const von = aufFeld(f, a.ranken[i - 1]!), ganz = aufFeld(f, a.ranken[i]!), k = i === da - 1 ? waechst : 1, nach = { x: von.x + (ganz.x - von.x) * k, y: von.y + (ganz.y - von.y) * k };
      kopf = nach;
      if (Math.hypot(nach.x - von.x, nach.y - von.y) < 8) { for (const e of teile) e.weg(); return; }
      // Jedes Stück schlägt einen kleinen Bogen, mal so herum und mal so.
      const l = Math.hypot(nach.x - von.x, nach.y - von.y), qx = -(nach.y - von.y) / l, qy = (nach.x - von.x) / l, weg = (u: number): readonly [number, number] => { const s = Math.sin(u * Math.PI) * (l * 0.13 * (i % 2 ? -1 : 1) + (sanft ? 0 : 2 * Math.sin(t * 2.2 + i))); return [von.x + (nach.x - von.x) * u + qx * s, von.y + (nach.y - von.y) * u + qy * s]; };
      kette(ketten[nr]!, weg, () => 32);
      dornen[nr]!.forEach((d, j) => { const u = j ? 0.72 : 0.36, [px, py] = weg(u), [rx, ry] = weg(u + 0.04), w = (Math.atan2(ry - py, rx - px) * 180) / Math.PI; d.setze(px, py, { z: 35, dreh: w + (j ? 24 : 158), s: k }); });
      blueten[nr]!.setze(von.x, von.y, { z: 40, dreh: i * 40, s: i === da - 1 ? plopp(k * 0.3, 0.3) : 1 });
    });
    if (fertig) { knospe.weg(); reichweite.weg(); } else {
      const kipp = sanft ? 0 : 8 * Math.sin(t * 3);
      knospe.setze(kopf.x, kopf.y, { z: 42, dreh: 60 + kipp, s: sanft ? 1 : pocht(t, 0.08) });
      if (inDerLuft || waechst < 1) reichweite.weg(); else reichweite.setze(kopf.x, kopf.y, { z: 44, dreh: sanft ? 0 : t * 10 });
    }
    if (inDerLuft) { const p = unterwegs(muendung, { ...aufFeld(f, schuss.ziel), z: 40 }, schuss.k); fliegt.setze(p.x, p.y - 26 * Math.sin(Math.PI * schuss.k), { z: p.z, dreh: sanft ? 0 : 420 * schuss.k, s: 0.7 + 0.3 * schuss.k }); } else fliegt.weg();
    if (!schuss || schuss.trifft || ab < 0) { faellt.weg(); puff.weg(); return; }
    const o = aufFeld(f, schuss.ziel);
    // In der Glut verpufft er, zu weit weg fällt er einfach hinunter.
    if (inGlut(a, schuss.ziel)) { faellt.weg(); if (ab < PUFF) puff.setze(o.x, o.y - 70 * ab, { z: 60, s: (0.5 + 1.3 * ab) * Math.min(1, (PUFF - ab) * 5), dreh: 60 * ab }); else puff.weg(); } else { puff.weg(); if (ab < FAELLT) prallt(faellt, o, ab, sanft, 30); else faellt.weg(); }
  },
};
