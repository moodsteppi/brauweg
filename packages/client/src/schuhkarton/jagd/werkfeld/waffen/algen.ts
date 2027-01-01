/**
 * Algenwerfer am Filter: Oben die drei Schlitze, aus denen es sprudelt, darunter steigt in jeder Säule eine dicke Blase hinauf. Eine Spore, die sie trifft, fährt darin mit und geht oben auf: Aus dem Schlitz wird
 * ein Büschel. Die Strömung schiebt jeden Schuss zur Seite; wohin gerade, zeigen die Wasserpflanzen links und rechts und was im Wasser treibt.
 */
import { blasenhoehe, blasenort, blasenweg, drift, getroffen, sporenort, sporenziel } from '@brauweg/schuhkarton-kern/jagd/spiele/waffen/algen';
import type { AlgenAufgabe } from '@brauweg/schuhkarton-kern/jagd/typen';
import { SPIEL } from '@brauweg/schuhkarton-kern/jagd/werte';

import { FARBE, wuerfel } from '../../../modelle/stil-haus';
import type { Modell, Teil } from '../modell';
import { eckig, oval } from '../pfad';
import { plopp, pocht } from '../regung';
import { aufFeld, FAELLT, QUADRAT, unterwegs, type Waffenbau } from './gemeinsam';

const Z = SPIEL.algen, SCHLITZE = Z.schlitze.map((_, i) => i), KLEINE = Array.from({ length: 15 }, (_, i) => i), HALME = Array.from({ length: 6 }, (_, i) => i), STAUB = Array.from({ length: 10 }, (_, i) => i);
/** Halbmesser der großen Blase als Anteil des Felds. */
const BLASE = Z.trifft * 0.82, GRUEN = ['#5fbf7a', '#3f9a68', '#8fd66a'] as const;
interface Teile { raeder: Teil[]; blasen: Teil[]; gilt: Teil[]; kleine: Teil[]; halme: Teil[]; staub: Teil[]; bueschel: Teil[]; faehrt: Teil; fliegt: Teil; faellt: Teil }

/** Eine Spore: ein Filzball mit zwei Augen, der sich auf die Reise freut. */
function spore(m: Modell, r: number): void {
  for (let i = 0; i < 9; i++) { const w = (i / 9) * 2 * Math.PI; m.schlauch(`M${Math.cos(w) * r * 0.7} ${Math.sin(w) * r * 0.7}Q${Math.cos(w + 0.2) * r * 1.2} ${Math.sin(w + 0.2) * r * 1.2} ${Math.cos(w + 0.5) * r * 1.5} ${Math.sin(w + 0.5) * r * 1.5}`, (t) => r * (0.17 - 0.12 * t), { farbe: GRUEN[i % 3]!, linie: 0.9 }, { ecken: 5 }); }
  m.kugel(0, 0, 0, r, { farbe: GRUEN[0], muster: 'stift', linie: 1.5 }, { ecken: 12 });
  for (const s of [-1, 1]) { m.kugel(s * r * 0.36, -r * 0.16, r * 0.84, r * 0.27, { farbe: '#ffffff', linie: 1 }, { ecken: 9 }); m.kugel(s * r * 0.33, -r * 0.12, r * 1.06, r * 0.12, { farbe: FARBE.tinte, linie: 0 }, { ecken: 7 }); }
  m.strich(`M${-r * 0.3} ${r * 0.34}Q0 ${r * 0.62} ${r * 0.3} ${r * 0.34}`, FARBE.tinte, 2.6, r * 0.98);
}

export const algenbau: Waffenbau<AlgenAufgabe, Teile> = {
  weise: 'schuss', flug: Z.flug, fenster: QUADRAT,
  richtig: sporenziel,
  baue(m, f) {
    const z = wuerfel(419), { x, y, b, h } = f, r = BLASE * b, oben = y + Z.oben * h, schlitz = (nr: number): number => x + Z.schlitze[nr]! * b;
    m.stueck(() => {
      // Dahinter das Wasser, nach unten dunkler, und Lichtbahnen darin.
      m.blatt(eckig(x + 2, y - 4, b - 4, h + 22, 14), { farbe: '#2b86a6', muster: 'stift' }, 0, 1.6);
      m.blatt(eckig(x + 4, y + h * 0.58, b - 8, h * 0.48, 12), { farbe: '#1d6a8c', muster: 'stift' }, 1, 0);
      for (const [a, g] of [[0.16, 0.09], [0.44, 0.06], [0.7, 0.11]] as const) m.blatt(`M${x + a * b} ${y + 6}H${x + (a + g) * b}L${x + (a + g * 2.2 - 0.14) * b} ${y + h * 0.9}H${x + (a - 0.14) * b}Z`, { farbe: '#55aac4', licht: [0.1, 0.1] }, 2, 0);
    });
    m.stueck(() => {
      // Der Filterkasten: Blech mit Schrauben, und je Schlitz ein dunkles Loch mit einem Rahmen.
      m.pappe(eckig(x - 10, y - 38, b + 20, oben - y + 52, 12), { farbe: '#8fa5ab', muster: 'stift' }, { z: 22, dick: 22 });
      m.pappe(eckig(x - 2, y - 30, b + 4, 15, 6), { farbe: '#f0785a', muster: 'stift' }, { z: 27, dick: 4 });
      for (const [a, c] of [[0, 1], [b, 1]] as const) m.rund(x + a, oben + 2 * c, 23, [[0, 0], [5, 0], [4, 4], [0, 4.6]], '#d3dde0', { ecken: 8 });
      for (const nr of SCHLITZE) { m.blatt(oval(schlitz(nr), oben - 6, r * 1.14), { farbe: '#5f7379', linie: 1.3 }, 23.5, 1.4); m.blatt(oval(schlitz(nr), oben - 6, r * 0.94), { farbe: '#1c2f3a', linie: 1 }, 24.5, 1.2); }
    });
    m.stueck(() => {
      // Kies, und unter jeder Säule ein Sprudelstein.
      for (let i = 0; i < 17; i++) m.kugel(x + 8 + (i / 16) * (b - 16), y + h + 9 + (i % 3) * 5, 14 + (i % 2) * 8, 11 + z() * 7, { farbe: ['#d9c7a4', '#c4ad8a', '#e6d9bd', '#a99a86'][i % 4]!, muster: 'stift', linie: 1.3 }, { ecken: 8 });
      for (const nr of SCHLITZE) m.rund(schlitz(nr), y + h + 6, 24, [[0, 0], [20, 0], [19, 10], [12, 18], [0, 19]], { farbe: '#7f9db0', muster: 'stift' }, { ecken: 11 });
    });
    return {
      raeder: m.teile('rad', SCHLITZE, () => { for (const w of [0, 60, 120]) m.bei(0, 0, { dreh: w }, () => m.pappe(eckig(-r * 0.92, -3.2, r * 1.84, 6.4, 3), { farbe: '#b9c9ce', muster: 'stift' }, { z: 2, dick: 3 })); m.kugel(0, 0, 4, 6, '#f0785a', { ecken: 9 }); }),
      blasen: m.teile('blase', SCHLITZE, () => { m.blatt(oval(0, 0, r), { farbe: '#bfe9f0', licht: [0.2, 0.25], linie: 1.8 }, 0); m.blatt(oval(0, r * 0.1, r * 0.8), { farbe: '#8fd0e0', licht: [0.15, 0.2] }, 0.8, 0); m.strich(`M${-r * 0.62} ${-r * 0.1}Q${-r * 0.56} ${-r * 0.56} ${-r * 0.1} ${-r * 0.64}`, { farbe: '#ffffff', licht: [0.6, 0.6] }, 6, 1.6); m.kugel(r * 0.4, r * 0.42, 1, r * 0.1, { farbe: '#ffffff', licht: [0.6, 0.6], linie: 0 }, { ecken: 7 }); }),
      gilt: m.teile('gilt', SCHLITZE, () => { m.strich(oval(0, 0, r * 1.2), FARBE.tinte, 7.5, 0); m.strich(oval(0, 0, r * 1.2), { farbe: '#fff6cf', licht: [0.4, 0.4] }, 4, 1); }),
      kleine: m.teile('kleine', KLEINE, (i) => { const g = 3.5 + (i % 4) * 1.5; m.blatt(oval(0, 0, g), { farbe: '#d6f2f5', licht: [0.25, 0.3], linie: 1.1 }, 0); }),
      // Nach oben gebaut und am Fuß gedreht: So liegen sie im Strom.
      halme: m.teile('halm', HALME, (i) => { const l = h * (0.34 + 0.09 * (i % 3)); m.schlauch(`M0 0Q${7 - (i % 2) * 14} ${-l * 0.4} 0 ${-l * 0.68}T0 ${-l}`, (t) => 6.4 * (1 - t * 0.72), { farbe: GRUEN[(i + 1) % 3]!, muster: 'stift', linie: 1.2 }, { ecken: 6 }); for (const t of [0.3, 0.5, 0.7]) m.bei(0, -l * t, { dreh: i % 2 ? 62 : -62, z: 3 }, () => m.blatt('M-4 0Q-7 -13 0 -24Q7 -13 4 0Z', GRUEN[i % 3]!, 0, 1.1)); }),
      staub: m.teile('staub', STAUB, () => m.strich('M-9 0H9', { farbe: '#cfeef2', licht: [0.3, 0.3] }, 2.4, 0)),
      bueschel: m.teile('bueschel', SCHLITZE, (nr) => {
        for (let i = 0; i < 15; i++) { const w = -2.5 + (i / 14) * 5, l = r * (1.05 + 0.5 * ((i * 7 + nr) % 5) / 4), ex = Math.sin(w) * l, ey = -Math.cos(w) * l * 0.8 + r * 0.7; m.schlauch(`M${ex * 0.12} ${r * 0.12}Q${ex * 0.9} ${ey * 0.2} ${ex} ${ey}`, (t) => r * (0.2 - 0.14 * t), { farbe: GRUEN[(i + nr) % 3]!, muster: 'stift', linie: 1.1 }, { z: 6 + (i % 3) * 4, ecken: 6 }); }
        m.bei(0, 2, { z: 16 }, () => spore(m, r * 0.46));
      }),
      faehrt: m.teil('faehrt', () => spore(m, r * 0.46)), fliegt: m.teil('fliegt', () => spore(m, r * 0.46)), faellt: m.teil('faellt', () => spore(m, r * 0.4)),
    };
  },
  male({ raeder, blasen, gilt, kleine, halme, staub, bueschel, faehrt, fliegt, faellt }, { a, zeit, t, schuss, muendung, fertig, sanft }, f) {
    if (!a) { for (const e of [...raeder, ...blasen, ...gilt, ...kleine, ...halme, ...staub, ...bueschel, faehrt, fliegt, faellt]) e.weg(); return; }
    const r = BLASE * f.b, zug = drift(a, zeit) / Z.drift, schlitz = SCHLITZE.map((nr) => aufFeld(f, { x: Z.schlitze[nr]!, y: Z.oben })), da = schuss ? schuss.um + Z.flug : 0;
    // Welche Säule der letzte Schuss traf, steht nicht in der Sicht; die Regel sagt es noch einmal, als wäre keine zu.
    const nrTraf = schuss?.trifft ? getroffen({ ...a, zu: a.zu.map(() => false) }, schuss.ziel, schuss.um) : null, seit = schuss ? schuss.seit - Z.flug : -1, faehrtNoch = nrTraf !== null && seit < Z.steigt;
    for (const nr of SCHLITZE) {
      const zu = a.zu[nr]! && !(nr === nrTraf && faehrtNoch), o = blasenort(a, nr, zeit), p = blasenhoehe(a, nr, zeit), ort = aufFeld(f, o), s = schlitz[nr]!;
      raeder[nr]!.setze(s.x, s.y - 6, { z: 25, dreh: sanft || zu ? nr * 20 : t * 110 + nr * 40, s: 0.98 });
      if (zu) { const neu = nr === nrTraf ? plopp(seit - Z.steigt + 0.02, 0.35) : 1; bueschel[nr]!.setze(s.x, s.y - 6, { z: 28, s: 0.25 + 0.75 * neu, dreh: sanft ? 0 : 4 * Math.sin(t * 1.9 + nr) + 9 * zug }); } else bueschel[nr]!.weg();
      const steigt = nr === nrTraf && seit >= 0 && faehrtNoch;
      if (steigt) {
        // Mit ihr darin wird die Blase schneller und verschwindet im Schlitz.
        const von = blasenhoehe(a, nr, da), u = Math.min(1, seit / Z.steigt), q = aufFeld(f, blasenweg(nr, von + (1 - von) * u * u)), klein = 1 - 0.35 * u;
        blasen[nr]!.setze(q.x, q.y, { z: 34, s: klein * (1 + (sanft ? 0 : 0.14 * Math.exp(-seit * 9) * Math.sin(seit * 40))) }); faehrt.setze(q.x, q.y, { z: 39, s: klein, dreh: sanft ? 0 : 16 * Math.sin(seit * 15) });
      } else if (a.zu[nr] && !(nr === nrTraf && seit < 0)) blasen[nr]!.weg();
      else { const da = Math.min(1, p * 12) * Math.min(1, (1 - p) * 14); blasen[nr]!.setze(ort.x, ort.y, { z: 32, s: Math.max(0.05, da) * (sanft ? 1 : pocht(t * 2.2 + nr, 0.035)) }); }
      if (!a.zu[nr] && !fertig && p > Z.gilt.von && p < Z.gilt.bis) gilt[nr]!.setze(ort.x, ort.y, { z: 38, s: sanft ? 1 : pocht(t + nr * 0.3, 0.04) }); else gilt[nr]!.weg();
    }
    if (!faehrtNoch || seit < 0) faehrt.weg();
    kleine.forEach((g, i) => { const nr = i % 3; if (a.zu[nr]) { g.weg(); return; } const p = sanft ? (i * 0.37) % 1 : (t * (0.42 + (i % 4) * 0.06) + i * 0.27) % 1, o = aufFeld(f, blasenweg(nr, p)); g.setze(o.x + (((i * 0.618) % 1) - 0.5) * r * 1.9 + 4 * Math.sin(t * 4 + i), o.y, { z: 20 + (i % 3) * 3, s: Math.min(1, p * 8) }); });
    halme.forEach((g, i) => { const links = i % 2 === 0, n = Math.floor(i / 2); g.setze(f.x + (links ? 10 + n * 13 : f.b - 10 - n * 13), f.y + f.h + 8, { z: 9 + n * 4, dreh: 30 * zug + (sanft ? 0 : 5 * Math.sin(t * 2.3 + i)) }); });
    staub.forEach((g, i) => { const u = ((((i * 0.37 + (sanft ? 0 : driftweg(a, zeit))) % 1) + 1) % 1); g.setze(f.x + (0.06 + 0.88 * u) * f.b, f.y + f.h * (0.3 + 0.64 * ((i * 0.618) % 1)), { z: 12, s: 0.5 + 0.5 * Math.sin(Math.PI * u), sx: 0.3 + Math.abs(zug) }); });
    if (schuss && schuss.k < 1) {
      // Erst geradeaus, dann nimmt das Wasser sie mit.
      const auf = aufFeld(f, sporenort(a, schuss.ziel, schuss.um)), ziel = aufFeld(f, schuss.ziel), q = unterwegs(muendung, { ...ziel, z: 34 }, schuss.k);
      fliegt.setze(q.x + (auf.x - ziel.x) * schuss.k ** 2, q.y, { z: q.z, dreh: sanft ? 0 : 260 * schuss.k, s: 1.5 - 0.5 * schuss.k });
    } else fliegt.weg();
    // Daneben: Sie treibt ab, dreht sich und sinkt auf den Kies.
    if (schuss && !schuss.trifft && seit >= 0 && seit < FAELLT * 1.6) { const o = aufFeld(f, sporenort(a, schuss.ziel, schuss.um)); faellt.setze(o.x + 60 * zug * seit, o.y + 90 * seit * seit + 20 * seit, { z: 30, dreh: sanft ? 0 : 200 * seit, s: Math.max(0.05, 1 - (seit / (FAELLT * 1.6)) ** 3) }); } else faellt.weg();
  },
};
/** So weit ist das Wasser seit dem Anfang hin- und hergeschwappt, in Feldbreiten: das, woraus `drift` der Schwung ist. */
const driftweg = ({ ab, strom }: AlgenAufgabe, zeit: number): number => -0.5 * Math.cos(2 * Math.PI * (strom + (zeit - ab) / Z.stromtakt));
