/**
 * Dornenwerfer an der Schneise: Links stecken drei Wurzeln in der verkohlten Hecke, rechts drei Haken. Eine Wurzel fassen, die Ranke quer über das Loch ziehen und am Haken mit
 * derselben Blüte loslassen; zu früh, und sie schnurrt zurück wie ein Maßband.
 */
import { rankenort, rankenziel } from '@brauweg/schuhkarton-kern/jagd/spiele/waffen/dornen';
import type { DornenAufgabe } from '@brauweg/schuhkarton-kern/jagd/typen';
import { SPIEL } from '@brauweg/schuhkarton-kern/jagd/werte';

import { FARBE, wuerfel } from '../../../modelle/stil-haus';
import type { Modell, Teil } from '../modell';
import { eckig, oval } from '../pfad';
import { kette, plopp, pocht } from '../regung';
import { aufFeld, QUADRAT, strahle, type Feldort, type Waffenbau } from './gemeinsam';

const { ranken: ZAHL } = SPIEL.dornen, RANKEN = Array.from({ length: ZAHL }, (_, i) => i), GLIEDER = Array.from({ length: 15 }, (_, i) => i);
/** Je Ranke eine Blüte, an der man Wurzel und Haken als Paar erkennt: Farbe und Form. */
const BLUETE = [{ farbe: '#ff7fc0', zahl: 5 }, { farbe: '#ffd23f', zahl: 8 }, { farbe: '#8fb8ff', zahl: 4 }] as const, GRUEN = '#5f9a45';
/** So schnell (s) schnurrt eine losgelassene zurück. */
const SCHNURRT = 0.28;
interface Teile { ketten: Teil[][]; dornen: Teil[][]; wurzeln: Teil[]; haken: Teil[]; blueten: Teil[][]; ringe: Teil[]; ziele: Teil[]; faden: Teil; zuletzt: { nr: number; ort: Feldort; um: number } | null }

const bluete = (m: Modell, r: number, nr: number, z = 0): void => { const { farbe, zahl } = BLUETE[nr]!; for (let i = 0; i < zahl; i++) { const w = (i / zahl) * 2 * Math.PI; m.blatt(oval(Math.cos(w) * r * 0.62, Math.sin(w) * r * 0.62, r * (zahl > 6 ? 0.34 : 0.46)), { farbe, muster: 'stift' }, z + i * 0.12, 1.2); } m.kugel(0, 0, z + 1, r * 0.34, { farbe: nr === 1 ? '#c2604f' : '#ffe27a', licht: [0.2, 0.2] }, { ecken: 9, rz: r * 0.2 }); };
/** Der Bogen einer Ranke: Sie hängt ein wenig durch, jede anders herum. */
const bogenweg = (von: { x: number; y: number }, nach: { x: number; y: number }, nr: number, t: number) => (k: number): readonly [number, number] => { const l = Math.hypot(nach.x - von.x, nach.y - von.y), h = Math.sin(k * Math.PI) * l * 0.1 * (nr % 2 ? -1 : 1), s = Math.sin(k * 11 + nr * 2 + t) * Math.min(7, l * 0.03) * Math.sin(k * Math.PI); return [von.x + (nach.x - von.x) * k, von.y + (nach.y - von.y) * k + h + s]; };

export const dornenbau: Waffenbau<DornenAufgabe, Teile> = {
  weise: 'griff', flug: 0, fenster: QUADRAT,
  richtig(a) { if (a.haelt) return rankenziel(a, a.haelt.nr); const nr = a.dran.indexOf(false); return nr < 0 ? null : rankenort(a, nr); },
  baue(m, f) {
    const z = wuerfel(191), { x, y, b, h } = f, laub = ['#5c9a52', '#4c8748', '#6fae5c', '#7fbb62'] as const, gluht = (px: number, py: number): void => { m.kugel(px, py, 12, 3.4 + z() * 2, { farbe: '#ff8a3c', linie: 0.8, licht: [0.8, 0.8] }, { ecken: 7 }); m.schein(px, py, 14, 17, 17, '#ff8a3c', 0.6); };
    m.stueck(() => {
      // Hinter dem Loch liegt die Freiheit: Wiese und Himmel. Die soll weg.
      m.blatt(eckig(x + b * 0.06, y - 6, b * 0.88, h + 24), '#cfe9ee', 0); m.blatt(`M${x + b * 0.06} ${y + h * 0.6}Q${x + b * 0.4} ${y + h * 0.5} ${x + b * 0.94} ${y + h * 0.62}V${y + h + 18}H${x + b * 0.06}Z`, { farbe: '#a9d07f', muster: 'stift' }, 0.6, 1.4);
      m.blatt(oval(x + b * 0.66, y + h * 0.2, 19), { farbe: '#fff3bd', licht: [0.5, 0.5] }, 0.4);
    });
    // Die Hecke links, rechts und oben, am Rand verkohlt.
    for (const s of [0, 1] as const) m.stueck(() => {
      const wx = s ? x + b * 0.885 : x + b * 0.115, aus = s ? 1 : -1, zacken = Array.from({ length: 13 }, (_, i): string => `${(wx - aus * (i % 2 ? 9 : 0)).toFixed(1)} ${(y - 26 + (i / 12) * (h + 50)).toFixed(1)}`).join('L');
      m.pappe(`M${zacken}L${wx + aus * 78} ${y + h + 24}L${wx + aus * 78} ${y - 26}Z`, { farbe: '#548f4c', muster: 'flausch' }, { z: 7, dick: 7 });
      m.strich(`M${zacken}`, '#2c2426', 13, 7.8); for (let i = 0; i < 5; i++) gluht(wx - aus * 5, y + h * (0.06 + i * 0.22 + z() * 0.06));
      for (let i = 0; i < 26; i++) m.bei(wx + aus * (22 + z() * 48), y - 14 + z() * (h + 26), { z: 8, dreh: z() * 360, kipp: 14 }, () => m.blatt('M0 14Q13 0 0 -18Q-13 0 0 14Z', { farbe: laub[Math.floor(z() * 4)]!, muster: 'stift' }, 0.5 + z() * 3, 1.3));
    });
    m.stueck(() => { m.pappe(`M${x - 62} ${y - 58}H${x + b + 62}V${y - 14}${Array.from({ length: 12 }, (_, i) => `L${(x + b - (i + 0.5) * (b / 12)).toFixed(1)} ${(y - 14 + (i % 2 ? 0 : 12)).toFixed(1)}`).join('')}L${x - 62} ${y - 14}Z`, { farbe: '#4c8748', muster: 'flausch' }, { z: 9, dick: 7 }); for (let i = 0; i < 24; i++) m.bei(x - 50 + z() * (b + 100), y - 50 + z() * 34, { z: 10, dreh: z() * 360, kipp: 14 }, () => m.blatt('M0 14Q13 0 0 -18Q-13 0 0 14Z', { farbe: laub[Math.floor(z() * 4)]!, muster: 'stift' }, 0.5 + z() * 3, 1.3)); });
    return {
      ketten: RANKEN.map((nr) => m.teile(`ranke${nr}`, GLIEDER, (i) => m.schlauch('M-5 0L5 0', 6.4 - i * 0.13, { farbe: i % 3 === nr ? '#6fae4f' : GRUEN, muster: 'stift', linie: 1.5 }, { ecken: 8 }))),
      dornen: RANKEN.map((nr) => m.teile(`dorn${nr}`, GLIEDER, () => m.bei(0, 0, { kipp: 24 }, () => m.gedreht(0, -3, 0, [[4.6, 0], [2, 8], [0, 17]], { farbe: '#f0dfa8', linie: 1.2 }, { ecken: 7, hart: 0.2 })))),
      blueten: RANKEN.map((nr) => m.teile(`bluete${nr}`, [0, 1, 2], (i) => bluete(m, 13 + i * 2, nr))),
      // Die Wurzel ist eine Knolle, aus der schon der Trieb schaut; der Haken ein krummer Ast. An beiden sitzt dieselbe Blüte.
      wurzeln: m.teile('wurzel', RANKEN, (nr) => { m.schatten(4, 7, 0, 30, 26, 0.35); m.kugel(-4, 2, 6, 21, { farbe: '#8d6748', muster: 'stift' }, { ecken: 13, ry: 18, rz: 14 }); for (const [a, c] of [[-20, 15], [-24, -2], [-16, -17]] as const) m.schlauch(`M-10 0Q${a} ${c * 0.5} ${a - 12} ${c}`, 3.6, { farbe: '#8d6748', linie: 1.1 }, { z: 5, ecken: 6 }); m.schlauch('M4 -2Q14 -8 20 -4', 6, GRUEN, { z: 14, ecken: 8 }); m.bei(-5, 1, { z: 20 }, () => bluete(m, 14, nr)); }),
      haken: m.teile('haken', RANKEN, (nr) => { m.schatten(4, 7, 0, 26, 24, 0.35); m.schlauch('M34 12Q14 14 6 4Q-6 -10 6 -18Q17 -20 16 -8', (t) => 8 - t * 3.4, { farbe: '#8d6748', muster: 'dielen' }, { z: 8, ecken: 9 }); m.bei(25, 5, { z: 18 }, () => bluete(m, 14, nr)); }),
      ringe: m.teile('ring', RANKEN, () => { m.strich(oval(0, 0, 31), FARBE.tinte, 9, 0); m.strich(oval(0, 0, 31), { farbe: '#fff6cf', licht: [0.4, 0.4] }, 5, 1); }),
      ziele: m.teile('ziel', RANKEN, () => { m.strich(oval(0, 0, 33), FARBE.tinte, 11, 0); m.strich(oval(0, 0, 33), { farbe: '#8fe05f', licht: [0.5, 0.5] }, 6.4, 1); }),
      faden: m.teil('faden', () => m.schlauch('M0 0V-10', 2.6, { farbe: '#8fe05f', licht: [0.8, 0.8], linie: 0 }, { ecken: 6 })),
      zuletzt: null,
    };
  },
  male(teile, { a, t, ziel, muendung, fertig, sanft }, f) {
    const { ketten, dornen, blueten, wurzeln, haken, ringe, ziele, faden } = teile;
    if (!a) { for (const e of [...ketten.flat(), ...dornen.flat(), ...blueten.flat(), ...wurzeln, ...haken, ...ringe, ...ziele, faden]) e.weg(); return; }
    // Eben losgelassen: Von dort zieht sie sich zurück.
    if (a.haelt) teile.zuletzt = { nr: a.haelt.nr, ort: { ...ziel }, um: t };
    const z = teile.zuletzt, weht = sanft ? 0 : t * 2.2;
    for (const nr of RANKEN) {
      const von = aufFeld(f, rankenort(a, nr)), hin = aufFeld(f, rankenziel(a, nr)), dran = a.dran[nr]!, zieht = a.haelt?.nr === nr, schnurrt = !dran && !zieht && z?.nr === nr ? 1 - (t - z.um) / SCHNURRT : 0;
      const puls = sanft ? 1 : pocht(t + nr, 0.07), ruhe = !dran && a.haelt === null && !fertig;
      wurzeln[nr]!.setze(von.x, von.y, { z: 14, s: zieht && !sanft ? 1.06 + 0.03 * Math.sin(t * 30) : 1 }); haken[nr]!.setze(hin.x, hin.y, { z: 14, dreh: dran && !sanft ? 3 * Math.sin(t * 3 + nr) : 0 });
      if (ruhe) ringe[nr]!.setze(von.x, von.y, { z: 40, s: puls }); else ringe[nr]!.weg();
      if (zieht) ziele[nr]!.setze(hin.x, hin.y, { z: 40, s: puls }); else ziele[nr]!.weg();
      const spitze = dran ? hin : zieht ? aufFeld(f, ziel) : schnurrt > 0 ? { x: von.x + (aufFeld(f, z!.ort).x - von.x) * schnurrt, y: von.y + (aufFeld(f, z!.ort).y - von.y) * schnurrt } : null;
      if (!spitze || Math.hypot(spitze.x - von.x, spitze.y - von.y) < 14) { for (const e of [...ketten[nr]!, ...dornen[nr]!, ...blueten[nr]!]) e.weg(); continue; }
      const weg = bogenweg(von, spitze, nr, weht), hoch = (k: number): number => 24 + nr * 3 + 10 * Math.sin(k * Math.PI), sitzt = dran && z?.nr === nr ? plopp(t - z.um, 0.35) : 1;
      kette(ketten[nr]!, weg, hoch);
      dornen[nr]!.forEach((d, i) => { if (i % 2) { d.weg(); return; } const k = (i + 0.7) / GLIEDER.length, [px, py] = weg(k), [qx, qy] = weg(k + 0.02), w = (Math.atan2(qy - py, qx - px) * 180) / Math.PI; d.setze(px, py, { z: hoch(k) + 3, dreh: w + (i % 4 ? 24 : 158), s: (dran ? 1.1 : 0.8) * (dran ? sitzt : 1) }); });
      // Sitzt sie, geht sie auf.
      blueten[nr]!.forEach((e, i) => { if (!dran) { e.weg(); return; } const k = [0.24, 0.52, 0.78][i]!, [px, py] = weg(k); e.setze(px, py, { z: hoch(k) + 9, dreh: i * 40, s: sitzt }); });
    }
    if (a.haelt) strahle(faden, muendung, { ...aufFeld(f, ziel), z: 30 }, 1 + (sanft ? 0 : 0.3 * Math.sin(t * 24))); else faden.weg();
  },
};
