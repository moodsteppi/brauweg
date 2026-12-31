/**
 * Stammkanone am Damm: Das Tor steht offen, das Wasser schießt hindurch. Vier Stämme gehören quer davor, der unterste zuerst. Der nächste dreht sich schon im Fadenkreuz; wer
 * abdrückt, wenn er waagerecht steht, trifft in die Halterung, alles andere nimmt der Strom mit.
 */
import { stammwinkel } from '@brauweg/schuhkarton-kern/jagd/spiele/waffen/biber';
import type { BiberAufgabe } from '@brauweg/schuhkarton-kern/jagd/typen';
import { SPIEL } from '@brauweg/schuhkarton-kern/jagd/werte';

import { FARBE, wuerfel } from '../../../modelle/stil-haus';
import { stamm } from '../../modelle/wildgarten/damm';
import type { Modell, Teil } from '../modell';
import { eckig } from '../pfad';
import { plopp, pocht } from '../regung';
import { aufFeld, QUADRAT, unterwegs, type Waffenbau } from './gemeinsam';

const { lagen, schief } = SPIEL.biber, LAGEN = [0, 1, 2, 3] as const, STRAENGE = Array.from({ length: 9 }, (_, i) => i), GISCHT = Array.from({ length: 8 }, (_, i) => i), GRAD = 180 / Math.PI;
/** Ein Stamm im Feld: halbe Länge und Dicke, als Anteil seiner Breite. */
const HALB = 0.37, DICK = 0.077;
/** So lange (s) treibt ein schiefer davon. */
const TREIBT = 0.9;
interface Teile { straenge: Teil[]; gischt: Teil[]; staemme: Teil[]; plaetze: Teil[]; dreht: Teil; passt: Teil; fliegt: Teil; treibt: Teil }

const holz = (m: Modell, b: number, nr: number): void => m.fremd({}, (k) => stamm(k, HALB * b * 0.01, DICK * b * 0.01, nr));

export const biberbau: Waffenbau<BiberAufgabe, Teile> = {
  weise: 'schuss', flug: 0.22, fenster: QUADRAT,
  richtig: (a) => (a.drin < lagen.length ? { x: 0.5, y: lagen[a.drin]! } : null),
  baue(m, f) {
    const z = wuerfel(313), { x, y, b, h } = f, rinde = ['#8a6443', '#a07a52', '#74543a', '#b48d62'] as const;
    m.stueck(() => {
      m.blatt(eckig(x + b * 0.08, y - 14, b * 0.84, h + 34), { farbe: '#3f7f96', muster: 'stift' }, 0, 1.6);
      // Oben schaut noch der Schieber heraus.
      m.pappe(eckig(x + b * 0.1, y - 40, b * 0.8, 34, 3), { farbe: '#a07a52', muster: 'dielen' }, { z: 14, dick: 8 }); m.pappe(eckig(x + b * 0.1, y - 22, b * 0.8, 9), { farbe: '#7d8a92', muster: 'stift' }, { z: 17, dick: 4 });
    });
    // Links und rechts die Pfosten mit Rasten, dahinter der Wall aus Ästen.
    for (const s of [-1, 1] as const) m.stueck(() => {
      const px = x + b * (s < 0 ? 0.055 : 0.945);
      for (let i = 0; i < 11; i++) { const py = y - 8 + i * ((h + 20) / 10), l = 52 + z() * 26; m.schlauch(`M${px} ${py + 4}L${px + s * l} ${py + (z() - 0.5) * 22}`, 8 + z() * 3, { farbe: rinde[Math.floor(z() * 4)]!, muster: 'dielen' }, { z: 3 + (i % 2) * 5, ecken: 8 }); m.kugel(px + s * l, py + 2, 5, 7, { farbe: '#ecd3a2', linie: 1.1 }, { ecken: 8 }); }
      m.pappe(eckig(px - 15, y - 48, 30, h + 74, 4), { farbe: '#9a7148', muster: 'dielen' }, { z: 24, dick: 18 });
      for (const l of lagen) m.pappe(`M${px - 17} ${y + l * h + DICK * b + 2}H${px + 17}V${y + l * h + DICK * b + 12}H${px - 17}Z`, { farbe: '#7d8a92', muster: 'stift' }, { z: 28, dick: 6 });
    });
    const r = DICK * b;
    return {
      straenge: m.teile('strang', STRAENGE, (i) => { m.schlauch(`M0 -34Q${i % 2 ? 7 : -7} 0 0 34`, (t) => 4.4 * Math.sin(Math.PI * (0.12 + 0.76 * t)), { farbe: i % 3 ? '#dff2f6' : '#8ccbdc', linie: 0, licht: [0.25, 0.25] }, { ecken: 6 }); }),
      gischt: m.teile('gischt', GISCHT, () => { for (const [a, c, g] of [[0, 0, 11], [11, -4, 8], [-10, 2, 8], [2, -9, 7]] as const) m.kugel(a, c, 0, g, { farbe: '#f6fcfb', linie: 1.1, licht: [0.2, 0.2] }, { ecken: 8 }); }),
      staemme: m.teile('stamm', LAGEN, (nr) => { m.schatten(5, r * 0.9, -r, HALB * b, r * 1.1, 0.35, 'kasten'); holz(m, b, nr); }),
      // Wo der nächste hingehört: ein heller Umriss.
      plaetze: m.teile('platz', LAGEN, () => { const d = eckig(-HALB * b, -r, 2 * HALB * b, 2 * r, r * 0.8); m.strich(d, FARBE.tinte, 8, 0); m.strich(d, { farbe: '#fff6cf', licht: [0.4, 0.4] }, 4.4, 1); }),
      dreht: m.teil('dreht', () => holz(m, b * 0.82, 1)), passt: m.teil('passt', () => { const d = eckig(-HALB * b * 0.9, -r * 1.35, 1.8 * HALB * b, 2.7 * r, r); m.strich(d, { farbe: '#8fe05f', licht: [0.6, 0.6] }, 7, 0); }),
      fliegt: m.teil('fliegt', () => holz(m, b, 0)), treibt: m.teil('treibt', () => holz(m, b * 0.9, 2)),
    };
  },
  male({ straenge, gischt, staemme, plaetze, dreht, passt, fliegt, treibt }, { a, zeit, t, ziel, schuss, muendung, fertig, gesperrt, sanft }, f) {
    if (!a) { for (const e of [...straenge, ...gischt, ...staemme, ...plaetze, dreht, passt, fliegt, treibt]) e.weg(); return; }
    const inDerLuft = schuss !== null && schuss.k < 1, liegen = a.drin - (inDerLuft && schuss.trifft ? 1 : 0), offen = 1 - liegen / lagen.length, dicht = fertig && !inDerLuft;
    // Das Wasser schießt noch dort hindurch, wo keiner liegt: Mit jedem Stamm wird die Öffnung niedriger.
    const unten = f.y + f.h * (liegen ? lagen[liegen - 1]! - 0.11 : 1.03), oben = f.y - 4;
    straenge.forEach((g, i) => { if (dicht || offen <= 0) { g.weg(); return; } const k = sanft ? 0.5 : (t * (1.7 + (i % 3) * 0.3) + i * 0.37) % 1, sx = f.x + f.b * (0.15 + 0.7 * ((i * 0.618) % 1)); g.setze(sx, oben + (unten - oben) * k, { z: 8 + (i % 3) * 3, sy: 0.5 + 0.6 * offen, s: 0.9 }); });
    gischt.forEach((g, i) => { if (dicht) { g.weg(); return; } const k = sanft ? 0.4 : (t * 2.1 + i * 0.29) % 1; g.setze(f.x + f.b * (0.16 + 0.68 * ((i + 0.5) / GISCHT.length)) + 5 * Math.sin(t * 9 + i), unten - 14 * Math.sin(Math.PI * k), { z: 18, s: 0.55 + 0.5 * Math.sin(Math.PI * k) }); });
    for (const nr of LAGEN) {
      const o = aufFeld(f, { x: 0.5, y: lagen[nr]! });
      if (nr < liegen) { const neu = schuss?.trifft && nr === schuss.nr ? plopp(schuss.seit - biberbau.flug + 0.05, 0.25) : 1; staemme[nr]!.setze(o.x, o.y - 10 * (1 - neu), { z: 34, dreh: (nr % 2 ? 1 : -1) * 0.8 + (1 - neu) * 6 }); } else staemme[nr]!.weg();
      if (nr === a.drin && !fertig && !inDerLuft) plaetze[nr]!.setze(o.x, o.y, { z: 40, s: sanft ? 1 : pocht(t, 0.03) }); else plaetze[nr]!.weg();
    }
    // Der nächste dreht sich im Fadenkreuz. Steht er waagerecht, leuchtet ein Rahmen darum.
    const w = stammwinkel(a, zeit), wartet = a.drin < lagen.length && !inDerLuft && !gesperrt && !fertig, o = aufFeld(f, ziel);
    if (wartet) { dreht.setze(o.x, o.y, { z: 66, dreh: w * GRAD, s: sanft ? 0.9 : 0.9 + 0.02 * Math.sin(t * 5) }); if (Math.abs(Math.sin(w)) <= schief) passt.setze(o.x, o.y, { z: 80, s: 0.9 }); else passt.weg(); } else { dreht.weg(); passt.weg(); }
    const stand = schuss ? stammwinkel(a, schuss.um) : 0;
    if (inDerLuft) { const p = unterwegs(muendung, { ...aufFeld(f, schuss.trifft ? { x: 0.5, y: lagen[Math.min(schuss.nr, 3)]! } : schuss.ziel), z: 40 }, schuss.k); fliegt.setze(p.x, p.y, { z: p.z, dreh: stand * GRAD, s: 0.5 + 0.5 * schuss.k }); } else fliegt.weg();
    // Schief: Er poltert gegen die Pfosten und verschwindet im Tor.
    const ab = schuss && !schuss.trifft ? schuss.seit - biberbau.flug : -1;
    if (schuss && ab >= 0 && ab < TREIBT) { const p = aufFeld(f, schuss.ziel), k = ab / TREIBT; treibt.setze(p.x + (f.x + f.b / 2 - p.x) * k + 10 * Math.sin(ab * 26) * (1 - k), p.y + 40 * k * k, { z: 40 - 60 * k, dreh: stand * GRAD + (sanft ? 0 : 210 * k), s: 1 - 0.8 * k }); } else treibt.weg();
  },
};
