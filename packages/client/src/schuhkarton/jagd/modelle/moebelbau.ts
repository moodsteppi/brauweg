/** Was im Haus fest steht und den Menschen passt, dazu die Kästchen mit den Schlüsseln. Jedes ist oben genau so hoch, wie man darauf steht. Die Möbel des Alien: riesenmoebel.ts. */
import { Matrix4, type Bone } from 'three';

import { FEST, KAESTEN, KASTENMASS, LACHEN, MOEBEL, type Moebel, type MoebelArt } from '@brauweg/schuhkarton-kern/jagd/arena';
import { richtungIn } from '@brauweg/schuhkarton-kern/jagd/garagenplan';
import { inGarage } from '@brauweg/schuhkarton-kern/jagd/grund';
import type { KastenSicht, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

import { amBoden, Bastler, FARBE, FLECK, klemme, lage, type Anstrich, type P2, type Saeule } from '../../modelle/stil-haus';
import { blumentopf } from './fensterplatz';
import { fusshoehe, HOLZ, kasten, kreis, platzFuer, ROHRTIEFE, rundeck, SCHNITTKANTE, sichthoehe, SOCKELFUELLUNG, SPURFARBEN, type Haus } from './formen';
import { BETTBAU, bettinneres, istBettwand, schwebt } from './bett';
import { lose, nachfedern, NACHFEDERN } from './klappern';
import { GARAGENBAU } from './garagenmoebel';
import { RIESENBAU } from './riesenmoebel';
import { istWeg, Schlossreihe } from './schloesser';
import { SCHRANKBAU, schrankinneres } from './schrank';
import { TISCHBAU } from './terrarien/tische';
import { TERRARIUMBAU } from './terrarium';

const STAHL: Anstrich = { farbe: '#aebcbf', muster: 'stift', linie: 1.1 };
const SCHNEEWEISS: Anstrich = { farbe: '#f7fbfd', muster: 'papier', linie: 0.8, linienfarbe: '#a9c3cf' };

const MOEBELBAU: Partial<Record<MoebelArt, (k: Bastler, m: Moebel, ecken: number, nr: number) => void>> = {
  topf(k, { b, y: h }, ecken) {
    const r = b / 2, email: Anstrich = { farbe: FARBE.terrakotta, muster: 'stift', linie: 1.4 };
    k.drehkoerper([[0, 0], [r * 0.92, 0], [r * 0.96, h - 0.14], [r, h - 0.08], [r, h], [0, h]], ecken, email);
    k.bei(amBoden(0, h + 0.006, 0), () => k.bogen(0, 0, r * 0.8, '#8c3f36', 3, 0, 7, 16));
    for (const s of [-1, 1]) k.bei(lage(0, h * 0.62, s * (r + 0.02)), () => k.quader(0.5, 0.18, 0.24, { farbe: '#8c3f36', linie: 1 }));
  },
  kessel(k, { b, y: h }, ecken) {
    const r = b / 2, blech: Anstrich = { farbe: FARBE.blaugrau, muster: 'stift', linie: 1.4 };
    k.drehkoerper([[0, 0], [r * 0.94, 0], [r, h * 0.35], [r * 0.94, h * 0.72], [r * 0.8, h - 0.06], [r * 0.7, h], [0, h]], ecken, blech);
    k.bei(amBoden(0, h + 0.006, 0), () => k.blatt(kreis(r * 0.3, 10), { farbe: FARBE.tinte }));
    k.schlauch([[-r * 0.85, h * 0.4, 0], [-r * 1.12, h * 0.6, 0], [-r * 1.3, h * 0.95, 0]], (q) => 0.2 - q * 0.07, 6, { farbe: FARBE.blaugrau, linie: 1.2 });
  },
  /** Die Obstschale. Oben liegen die Früchte dicht an dicht: Man steht darauf, nicht darin. */
  schale(k, { b, y: h }, ecken) {
    const r = b / 2;
    k.drehkoerper([[0, 0], [r * 0.55, 0], [r * 0.6, 0.18], [r * 0.97, h * 0.66], [r, h * 0.72], [r * 0.9, h * 0.72], [0, h * 0.62]], ecken, { farbe: FARBE.blaugrau, muster: 'stift', linie: 1.4 });
    for (let i = 0; i < 6; i++) {
      const w = (i / 5) * 2 * Math.PI, weit = i < 5 ? r * 0.56 : 0, g = r * 0.34;
      k.bei(lage(Math.cos(w) * weit, h - g - 0.02, Math.sin(w) * weit, w), () => {
        k.kugel(g, Math.min(9, ecken - 1), { farbe: [FARBE.terrakotta, FARBE.senf, '#8fbf6a'][i % 3]!, muster: 'papier', linie: 1 });
        // Stiel und Blatt: Ohne sie sähe es von oben aus wie Wollknäuel.
        k.linie([0, g * 0.96, 0], [0.05, g * 1.2, 0.04], 3, FARBE.holzTief);
        k.bei(lage(0.03, g * 1.04, 0, 0.4, -Math.PI / 2 + 0.3), () => k.blatt([[0, 0], [0.24, -0.1], [0.5, 0], [0.24, 0.14]], { farbe: FARBE.laubTief, linie: 1 }));
      });
    }
  },
  leuchte(k, { b, y: h }, ecken) {
    const r = b / 2;
    k.drehkoerper([[0, 0], [r, 0], [r, 0.2], [r * 0.7, 0.4], [r, h * 0.45], [r * 0.9, h * 0.75], [r * 0.4, h], [0, h]], ecken, { farbe: FARBE.blaugrau, muster: 'stift', linie: 1.2 });
  },
  /** Eine Dose Schuhcreme ist umgekippt, der Deckel sitzt schief. Was herausläuft, führt zu ihrer Lache; die Farbe sieht man unter dem Deckel. */
  cremedose(k, { x, z, b, t, y: h }, ecken) {
    const lache = LACHEN.reduce((a, l) => (Math.hypot(l.x - x, l.z - z) < Math.hypot(a.x - x, a.z - z) ? l : a)), farbe = SPURFARBEN[lache.farbe as 1 | 2 | 3], um = rundeck(b, t, 0.46, Math.max(2, Math.floor(ecken / 4)));
    k.polster(um, [[0.94, 0], [0.96, 0.4], [0, 0.4]], { ...STAHL, muster: 'papier' });
    k.polster(um, [[0.9, 0.38], [0.92, 0.5], [0, 0.5]], { farbe, linie: 0 });
    k.bei(lage(0, 0.46, 0, 0.08), () => k.polster(um, [[1, 0], [1, h - 0.5], [0.94, h - 0.46], [0, h - 0.46]], { farbe: '#4a3a3c', muster: 'papier', linie: 1.2 }));
    k.bei(amBoden(0, h + 0.006, 0), () => { k.blatt(kreis(0.34, 10), { farbe: FARBE.senf, linie: 0.8 }); k.zug([[-0.2, -0.06], [-0.04, 0.12], [0.2, 0.1], [0.2, -0.06]], '#4a3a3c', 3, 0.006, true); });
    const hin = Math.atan2(z - lache.z, lache.x - x);
    k.bei(lage(0, 0, 0, hin), () => { k.bei(amBoden(0.95, 0.03, 0), () => k.blatt([[-0.5, -0.24], [0.1, -0.3], [0.6, -0.16], [0.9, 0.04], [0.5, 0.24], [0, 0.18], [-0.5, 0.26]], { farbe, linie: 1 })); k.bei(lage(b * 0.42, 0, 0, Math.PI / 2), () => k.blatt([[-0.2, 0.48], [0.2, 0.48], [0.24, 0.02], [-0.18, 0.02]], { farbe, linie: 1 }, [], 0.06)); });
  },
  /** Die Vase auf der Kommode, mit Blumen bis ganz hinauf. */
  vase(k, { b, y: h }, ecken) {
    const r = b / 2, rand = h * 0.6;
    k.drehkoerper([[0, 0], [r * 0.6, 0], [r, rand * 0.36], [r * 0.9, rand * 0.6], [r * 0.46, rand * 0.86], [r * 0.6, rand], [0, rand - 0.06]], ecken, { farbe: '#5f97a8', muster: 'stift', linie: 1.4 });
    k.drehkoerper([[r * 1.005, rand * 0.36], [r * 0.98, rand * 0.5]], ecken, { farbe: FARBE.creme, linie: 0 });
    for (let i = 0; i < 5; i++) {
      const w = i * 1.257, weit = i ? r * 0.62 : 0, y = h - 0.3 - (i % 3) * 0.12, farbe = [FARBE.terrakotta, FARBE.senf, '#a9557a'][i % 3]!;
      k.schlauch([[0, rand - 0.1, 0], [Math.cos(w) * weit, y, Math.sin(w) * weit]], 0.035, 4, { farbe: FARBE.laubTief, linie: 0 });
      k.bei(lage(Math.cos(w) * weit, y + 0.04, Math.sin(w) * weit), () => { k.drehkoerper([[0, -0.1], [0.3, 0.06], [0.26, 0.16], [0, 0.1]], 7, { farbe, muster: 'stift', linie: 1 }); k.bei(lage(0, 0.14, 0), () => k.kugel(0.1, 6, { farbe: FARBE.creme, linie: 0.7 }, 0.1)); });
    }
  },
  /** Die Post von gestern: drei Umschläge und eine Postkarte. */
  briefe(k, { b, t, y: h }) {
    for (const [i, farbe] of ['#f3ead6', '#cddde2', '#fbf7ec'].entries()) k.bei(lage(0, (i * h) / 3, 0, (i - 1) * 0.05), () => k.quader(b - 0.16 - (i % 2) * 0.1, h / 3, t - 0.16, { farbe, muster: 'papier', linie: 1 }));
    k.bei(amBoden(0, h + 0.006, 0, 0.05), () => { k.zug([[-b * 0.42, t * 0.44], [0, 0.1], [b * 0.42, t * 0.44]], '#a99a7f', 2); k.blatt(kasten(0.36, 0.44).map(([x, y]): P2 => [x + b * 0.26, y - t * 0.32]), { farbe: FARBE.terrakotta, linie: 0.9 }); for (const y of [-0.3, -0.5, -0.7]) k.zug([[-b * 0.3, y], [b * 0.02, y]], FARBE.tinte, 2); });
  },
  /** Fünf große Knöpfe übereinander. */
  knopfturm(k, { b, y: h }, ecken) {
    const r = b / 2, n = 5, dick = h / n;
    for (const [i, farbe] of ['#c2604f', '#f3ead6', '#5f97a8', '#dba63c', '#a9557a'].entries()) k.bei(lage(0, i * dick, 0), () => k.drehkoerper([[0, 0], [r * 0.86, 0], [r, dick * 0.3], [r, dick * 0.8], [r * 0.95, dick], ...(i === n - 1 ? [[r * 0.74, dick], [r * 0.7, dick - 0.05], [0, dick - 0.05]] as const : [[0, dick] as const])], ecken, { farbe, muster: 'papier', linie: 1.2 }));
    k.bei(amBoden(0, h - 0.044, 0), () => { for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) k.blatt(kreis(0.075, 7).map(([p, q]): P2 => [p + x * 0.14, q + y * 0.14]), { farbe: '#3a2c2a' }); k.zug([[-0.14, -0.14], [0.14, 0.14]], FARBE.creme, 3.4, 0.01); k.zug([[-0.14, 0.14], [0.14, -0.14]], FARBE.creme, 3.4, 0.01); });
  },
  /** Ein Weinkorken, unten noch rot. */
  korken(k, { b, y: h }, ecken) {
    const r = b / 2, kork: Anstrich = { farbe: '#d8a873', muster: 'pappe', linie: 1.2 };
    k.drehkoerper([[0, 0], [r * 0.95, 0], [r, 0.08], [r, h * 0.24]], ecken, { ...kork, farbe: '#9c4a4e' });
    k.drehkoerper([[r, h * 0.24], [r, h - 0.08], [r * 0.94, h], [0, h]], ecken, kork);
    for (let i = 0; i < 9; i++) k.bei(lage(0, h * (0.34 + ((i * 0.37) % 0.58)), 0, i * 2.2), () => k.bei(lage(0, 0, r * 0.985), () => k.blatt(kreis(0.055, 6).map(([x, y]): P2 => [x * (1 + (i % 3) * 0.5), y]), { farbe: '#8a5a34' })));
    k.bei(amBoden(0, h + 0.006, 0), () => { for (const [x, y] of [[-0.2, 0.12], [0.16, 0.2], [0.05, -0.22], [-0.26, -0.14], [0.3, -0.06]] as const) k.blatt(kreis(0.05, 6).map(([p, q]): P2 => [p * 1.4 + x, q + y]), { farbe: '#a87b4e' }); k.zug(kreis(r * 0.84, ecken), '#a87b4e', 1.4, 0, true); });
  },
  /** Drei Schächtelchen übereinander, jedes anders bedruckt. Oben ist es eben. */
  schachtelstapel(k, { b, t, y: h }) {
    let y = 0;
    for (const [i, [anteil, farbe, rand]] of ([[0.38, '#5f97a8', '#f3ead6'], [0.33, '#dba63c', '#c2604f'], [0.29, '#c2604f', '#f0dca8']] as const).entries()) {
      const hh = h * anteil, bb = b - i * 0.06, tt = t - i * 0.03;
      k.bei(lage((i - 1) * 0.02, y, 0), () => {
        k.quader(bb, hh, tt, { farbe, muster: 'pappe', linie: 1.3 });
        for (const s of [0, Math.PI]) k.bei(lage(0, 0, 0, s), () => k.bei(lage(0, hh / 2, tt / 2 + 0.008), () => { k.blatt(kasten(bb * 0.62, hh * 0.56), { farbe: rand, linie: 1 }); if (i === 0) for (const x of [-0.5, 0, 0.5]) k.bogen(x, 0, 0.14, farbe, 4, 0, 7, 8); else if (i === 1) k.zug([[-0.6, -0.12], [-0.3, 0.14], [0, -0.12], [0.3, 0.14], [0.6, -0.12]], farbe, 4.5, 0.008); else for (const x of [-0.45, 0, 0.45]) k.zug([[x - 0.12, -0.12], [x + 0.12, 0.12]], farbe, 4.5, 0.008); }));
        for (const x of [-1, 1]) k.bei(lage(x * bb / 2 + x * 0.008, hh / 2, 0, (x * Math.PI) / 2), () => k.blatt(kreis(Math.min(0.26, hh * 0.3), 9), { farbe: rand, linie: 1 }));
      });
      y += hh;
    }
    k.bei(amBoden(0, h + 0.006, 0), () => k.zug(kasten(b - 0.36, t - 0.24), '#f0dca8', 2.4, 0, true));
  },
  /** Eine Pappröhre, senkrecht über einem Loch im Boden. Was darin steckt, malt karton.ts. */
  papprolle(k, { b, y: h }, ecken) {
    const r = b / 2, n = Math.max(12, ecken), pappe: Anstrich = { farbe: '#c99a63', muster: 'pappe', linie: 1.4 };
    k.drehkoerper([[r, 0], [r, h], [r * 0.84, h]], n, pappe);
    k.drehkoerper([[r * 0.84, h], [r * 0.84, h - ROHRTIEFE], [0, h - ROHRTIEFE]], n, { farbe: '#5a4030', linie: 1 });
    // Die Naht läuft schräg herum, daran erkennt man die Rolle.
    const naht = (ab: number): (readonly [number, number, number])[] => Array.from({ length: 13 }, (_, i) => { const w = ab + i * 0.42; return [Math.cos(w) * r * 1.012, (h * i) / 12, Math.sin(w) * r * 1.012] as const; });
    for (const ab of [0, 3.14]) { const p = naht(ab); for (let i = 0; i < 12; i++) k.linie(p[i]!, p[i + 1]!, 2.2, '#8a5a34'); }
  },
  buecher(k, { b, t, y: h }, _ecken, nr) {
    const toene = nr % 2 ? [FARBE.laub, FARBE.creme, FARBE.pflaume] : [FARBE.pflaume, FARBE.senf, FARBE.blaugrau];
    const hoehen = [0.4, 0.32, 0.28], rueck = [0, 0.05, -0.07];
    let y = 0;
    for (const [i, anteil] of hoehen.entries()) {
      const bb = b - i * 0.14, tt = t - i * 0.1, hh = h * anteil, deckel = 0.045, einband: Anstrich = { farbe: toene[i]!, muster: 'stift', linie: 1.1 };
      k.bei(lage(rueck[i]!, y, 0), () => {
        k.quader(bb, deckel, tt, einband);
        k.bei(lage(0, hh - deckel, 0), () => k.quader(bb, deckel, tt, einband));
        k.bei(lage(0, deckel, -0.03), () => k.quader(bb - 0.1, hh - 2 * deckel, tt - 0.1, { farbe: FARBE.papier, muster: 'papier', linie: 0 }));
        k.bei(lage(0, 0, tt / 2 - 0.02), () => k.quader(bb, hh, 0.05, einband));
        for (const x of [-bb * 0.34, bb * 0.34]) k.linie([x, 0.04, tt / 2 + 0.01], [x, hh - 0.04, tt / 2 + 0.01], 3, FARBE.creme);
      });
      y += hh;
    }
    k.bei(amBoden(rueck[2]!, h + 0.006, 0), () => k.zug([[-b * 0.36, -t * 0.32], [b * 0.36, -t * 0.32], [b * 0.36, t * 0.32], [-b * 0.36, t * 0.32]], FARBE.creme, 2, 0.004, true));
  },
  streichholz(k, { b, t, y: h }) {
    k.quader(b - 0.1, h - 0.06, t - 0.06, { farbe: FARBE.creme, muster: 'papier', linie: 1 });
    k.bei(lage(-0.05, 0, 0), () => k.quader(b - 0.22, h, t, { farbe: FARBE.blaugrau, muster: 'stift', linie: 1.2 }));
    k.bei(amBoden(-0.05, h + 0.006, 0), () => {
      const [x, y] = [b * 0.32, t * 0.34];
      k.blatt([[-x, -y], [x, -y], [x, y], [-x, y]], { farbe: FARBE.creme, muster: 'papier', linie: 0.8 });
      k.zug([[-x * 0.6, -y * 0.5], [x * 0.35, y * 0.4]], FARBE.holzTief, 4);
      k.bogen(x * 0.42, y * 0.48, 0.06, FARBE.terrakotta, 5, 0, 7, 7);
    });
    // Reibfläche.
    for (const s of [0, Math.PI]) k.bei(lage(-0.05, h * 0.5, 0, s), () => k.bei(lage(0, 0, t / 2 + 0.006), () => k.blatt([[-b * 0.4, -h * 0.26], [b * 0.4, -h * 0.26], [b * 0.4, h * 0.26], [-b * 0.4, h * 0.26]], { farbe: '#8a5a4a', muster: 'stoff', linie: 0.7 })));
  },
  garnrolle(k, { b, y: h }, ecken, nr) {
    const r = b / 2, holz: Anstrich = { farbe: FARBE.holz, muster: 'dielen', linie: 1.1 }, faden = nr % 2 ? FARBE.terrakotta : FARBE.laub;
    k.drehkoerper([[0, 0], [r, 0], [r, 0.12], [r * 0.72, 0.24], [0, 0.24]], ecken, holz);
    k.drehkoerper([[r * 0.7, 0.2], [r * 0.86, h * 0.35], [r * 0.86, h * 0.65], [r * 0.7, h - 0.2]], ecken, { farbe: faden, muster: 'stoff', linie: 0.9 });
    k.drehkoerper([[0, h - 0.24], [r * 0.72, h - 0.24], [r, h - 0.12], [r, h], [0, h]], ecken, holz);
    for (const a of [0.38, 0.5, 0.62]) k.bei(amBoden(0, h * a, 0), () => k.bogen(0, 0, r * 0.875, FARBE.tinte, 0.7, 0, Math.PI * 2, ecken));
    k.bei(amBoden(0, h + 0.006, 0), () => k.blatt(kreis(r * 0.26, 8), { farbe: FARBE.loch, linie: 0.8 }));
  },
  radiergummi(k, { b, t, y: h }) {
    k.quader(b, h - 0.03, t - 0.06, { farbe: '#f0d3c8', muster: 'papier', linie: 1.1 });
    k.bei(lage(b * 0.14, 0, 0), () => k.quader(b * 0.68, h, t, { farbe: FARBE.pflaume, muster: 'stift', linie: 1.1 }));
    k.bei(amBoden(b * 0.14, h + 0.006, 0), () => { for (const y of [-t * 0.22, t * 0.22]) k.zug([[-b * 0.33, y], [b * 0.33, y]], FARBE.creme, 4); });
  },
  wuerfel(k, { b, t, y: ganz }, ecken) {
    // Ein Würfel muss würfelig aussehen. Ist der Körper höher als breit, steht er deshalb auf einer flachen Schachtel.
    const sockel = Math.max(0, ganz - b), h = ganz - sockel;
    if (sockel > 0) k.quader(b, sockel, t, { farbe: FARBE.senf, muster: 'stift', linie: 1.1 });
    k.bei(lage(0, sockel, 0), () => {
      k.quader(b, h, t, { farbe: FARBE.creme, muster: 'papier', linie: 1.3 });
      const augen = (m: Matrix4, halb: number, ...p: P2[]): void => k.bei(m, () => {
        for (const [x, y] of p) k.bei(lage(x * halb * 0.55, y * halb * 0.55, 0.008), () => k.blatt(kreis(b * 0.1, Math.min(8, ecken)), { farbe: FARBE.terrakotta, linie: 0.7 }));
      });
      const m = h / 2;
      augen(amBoden(0, h, 0), b / 2, [-1, 1], [1, 1], [0, 0], [-1, -1], [1, -1]);
      augen(lage(0, m, t / 2), b / 2, [-1, 1], [0, 0], [1, -1]);
      augen(lage(0, m, -t / 2, Math.PI), b / 2, [-1, 1], [1, 1], [-1, -1], [1, -1]);
      augen(lage(b / 2, m, 0, Math.PI / 2), t / 2, [0, 0]);
      augen(lage(-b / 2, m, 0, -Math.PI / 2), t / 2, [-1, -1], [1, 1]);
    });
  },
  blumentopf: (k, m, ecken) => blumentopf(k, m, ecken),
  /** Sie kippt beim Gießen, also baut und bewegt sie fensterplatz.ts. */
  giesskanne() {},
  /** Zerbrochen: Der Schnee ist hinaus, das Häuschen steht noch darin. */
  schneekugel(k, { b, y: h }, ecken) {
    const r = b / 2, glas: Anstrich = { farbe: '#cfe6ee', muster: 'papier', linie: 1.2 };
    k.drehkoerper([[0, 0], [r, 0], [r, 0.22], [r * 0.82, 0.42], [0, 0.42]], ecken, { ...HOLZ, farbe: '#a8653f', muster: 'tischholz' });
    k.drehkoerper([[0, 0.42], [r * 0.7, 0.42], [r * 0.5, 0.52], [0, 0.56]], ecken, SCHNEEWEISS);
    // Scherben ringsum, jede anders hoch; die höchste sagt, wie hoch man steht.
    const n = 9;
    for (let i = 0; i < n; i++) {
      const w = (i / n) * 2 * Math.PI, hoch = [h, 0.8, 1, 0.7, h, 0.75, 0.95, 0.65, 1.05][i]!, s = r * 0.31;
      k.bei(lage(Math.sin(w) * r * 0.8, 0, Math.cos(w) * r * 0.8, w), () => k.blatt([[-s, 0.4], [s, 0.4], [s * 0.7, hoch * 0.8], [s * 0.1, hoch], [-s * 0.8, hoch * 0.72]], glas));
    }
    k.bei(lage(0, 0.5, 0, 0.5), () => { k.quader(0.42, 0.3, 0.36, { farbe: FARBE.terrakotta, muster: 'stift' }); k.bei(lage(0, 0.3, 0), () => k.drehkoerper([[0.36, 0], [0, 0.32]], 4, { farbe: FARBE.pflaume, muster: 'stift' })); });
  },
};

/** Ein Gelenk, das ein zu hohes Möbel für das Alien auf diesen Anteil zusammendrückt. `schattenlos`: Es wirft keinen Schatten, sonst wäre es im Kleiderschrank dunkel. */
export interface Presse { bone: Bone; anteil: number; schattenlos: boolean }
/** Was nicht schwer genug ist, um stehen zu bleiben, wenn die Faust daneben einschlägt. */
const KIPPELT: ReadonlySet<MoebelArt> = new Set<MoebelArt>(['topf', 'kessel', 'schale', 'leuchte', 'vase', 'schneekugel', 'buecher', 'knopfturm', 'garnrolle', 'korken', 'wuerfel', 'schachtelstapel']), KLIRRT: ReadonlySet<MoebelArt> = new Set<MoebelArt>(['topf', 'kessel', 'schale', 'leuchte', 'vase', 'schneekugel']);
/** Die Becken baut der Ordner `terrarien` selbst, den Planeten der Ordner `planet`. */
const TERRARIEN: ReadonlySet<MoebelArt> = new Set<MoebelArt>(['becken', 'planetenfuss', 'planetenglas', 'planetenstufe']);
export function baueMoebel(h: Haus, ecken: number): Presse[] {
  const pressen: Presse[] = [], je = new Map<string, Bone>();
  MOEBEL.forEach((dort, nr) => {
    if (TERRARIEN.has(dort.art)) return;
    const { k, fest, oben, da: m } = platzFuer(h, dort), anteil = sichthoehe(m) / m.y, riese = RIESENBAU[m.art] ?? SCHRANKBAU[m.art] ?? BETTBAU[m.art] ?? GARAGENBAU[m.art] ?? TERRARIUMBAU[m.art] ?? TISCHBAU[m.art], schrank = m.art in SCHRANKBAU, wand = schrank || istBettwand(m) || (m.art === 'bettsaum'), schattenlos = schrank || (wand && m.art !== 'bettsaum'), fuss = fusshoehe(m), hier = { ...m, y: m.y - fuss };
    if (!schwebt(m)) k.an(fest, () => k.bei(amBoden(m.x, fuss + 0.036, m.z), () => k.fleck(m.rund ? FLECK.rund : FLECK.kasten, m.b / 2 + (schattenlos ? 0.22 : 0.5), m.t / 2 + (schattenlos ? 0.22 : 0.5), FARBE.tinte, 0.5, 0.5)));
    // Alles gleich Hohe in einem Zimmer teilt sich ein Gelenk: Gedrückt wird es ab dem Boden, wo es steht, ist gleich.
    const art = `${fest.name}-${m.y}${schattenlos ? '-schrank' : ''}`;
    if (anteil < 1 && !je.has(art)) { const bone = k.gelenk(`presse-${art}`); je.set(art, bone); pressen.push({ bone, anteil, schattenlos }); }
    const traeger = anteil < 1 ? je.get(art)! : fest, alles = (): void => k.bei(lage(m.x, fuss, m.z), () => (riese ? riese(k, hier, ecken, oben) : MOEBELBAU[m.art]!(k, hier, ecken, nr)));
    // Die Bretter vom Kleiderschrank und alles unter dem Bett sind Wände: Sie stehen nicht für sich, und gefüllt sind sie auch.
    const bau = wand ? (): void => { alles(); if (!schwebt(m)) k.bei(amBoden(m.x, SOCKELFUELLUNG, m.z), () => k.blatt(kasten(m.b - 0.06, m.t - 0.06), SCHNITTKANTE)); } : (): void => k.stueck(alles);
    if (KIPPELT.has(m.art)) lose(k, traeger, { art: 'steht', ort: { x: m.x, y: fuss, z: m.z }, ...(m.rund ? { weit: m.b * 0.46 } : { weit: m.b / 2, tief: m.t / 2 }), hoch: hier.y, ragt: Math.hypot(m.b, m.t) / 2, klirrt: KLIRRT.has(m.art) }, bau); else k.an(traeger, bau);
  });
  schrankinneres(h);
  bettinneres(h);
  return pressen;
}

// ---------------------------------------------------------------- Kästchen

/** Bart, Schaft und Ring, aufrecht in der Zeichenebene. */
export function schluesselform(k: Bastler, g: number): void {
  const gold: Anstrich = { farbe: FARBE.senf, muster: 'stift', linie: 1.6, licht: [0.45, 0.6] };
  for (const s of [0, 1]) k.bei(lage(0, 0, s ? -0.05 * g : 0.05 * g), () => {
    k.blatt(kreis(0.26 * g, 12).map(([x, y]): P2 => [x, y + 0.5 * g]), gold, [kreis(0.12 * g, 10).map(([x, y]): P2 => [x, y + 0.5 * g])], 0, s === 1);
    k.blatt([[-0.06 * g, -0.46 * g], [0.26 * g, -0.46 * g], [0.26 * g, -0.32 * g], [0.06 * g, -0.32 * g], [0.06 * g, -0.22 * g], [0.2 * g, -0.22 * g], [0.2 * g, -0.08 * g], [0.06 * g, -0.08 * g], [0.06 * g, 0.28 * g], [-0.06 * g, 0.28 * g]], gold, [], 0, s === 1);
  });
}

/** Sekunden, bis der Deckel offen ist, und so lange steigt der Schlüssel danach noch heraus. */
const AUFKLAPPEN = 0.35, HERAUS = 0.9;
const { b: KB, t: KT, h: KH } = KASTENMASS;
/** Wie viel Platz neben einem Kästchen ist, in Metern, höchstens 2,5: So weit weg steht noch, wer davor arbeitet. */
function platzNeben(k: Punkt3, r: { x: number; z: number }): number {
  for (let d = 0.1; d < 2.5; d += 0.1) {
    const x = k.x + r.x * (KT / 2 + d), z = k.z + r.z * (KT / 2 + d);
    if (FEST.some((f) => !f.id.startsWith('kasten-') && Math.abs(f.x - x) < f.b / 2 && Math.abs(f.z - z) < f.t / 2 && f.y > k.y + KH / 2 && f.y - f.dicke < k.y + KH)) return d;
  }
  return 2.5;
}
/**
 * Wohin ein Kästchen schaut: 1 wie gebaut, -1 umgedreht. Steht es mit den Schlössern dicht vor einer Wand, sieht man sonst nur seinen Rücken, und der Deckel klappt einem entgegen.
 * In der Garage ist der Plan gedreht, dort schaut „vorn“ im Haus woandershin.
 */
export function kastenschau(k: Punkt3): { schau: 1 | -1; /** Wie weit der Deckel aufgeht, im Bogenmaß. */ weit: number } {
  const r = inGarage(k) ? richtungIn({ x: 0, z: 1 }) : { x: 0, z: 1 }, vorn = platzNeben(k, r), hinten = platzNeben(k, { x: -r.x, z: -r.z }), um = vorn < 1.5 && hinten > vorn;
  // Lehnt er sich dicht an der Wand nach hinten, steckt er darin und ist weg. Dort bleibt er deutlich vor der Senkrechten stehen.
  return { schau: um ? -1 : 1, weit: (um ? vorn : hinten) < 0.25 ? 1.05 : 1.9 };
}
interface Kasten { schau: 1 | -1; weit: number; deckel: Bone; schluessel: Bone; reihe: Schlossreihe; offen: number; ziel: number; /** Sekunden, seit der Deckel angeschlagen ist. */ steht: number; heraus: number; da: boolean | null; zustand: KastenSicht['zustand'] | null }

/** Über jedem verschlossenen Kästchen dreht sich ein großer Schlüssel: In einem Haus voller Kram fände man es sonst nicht. */
export class Kaesten {
  private readonly liste: Kasten[];
  /** Wo es gebaut ist, in den Maßen seines Abteils (platzFuer). */
  private readonly wo: Punkt3[] = [];
  private uhr = 0;
  private readonly m = new Matrix4();

  constructor(h: Haus, private readonly sanft = false) {
    const holz: Anstrich = { farbe: '#b5714a', muster: 'tischholz', linie: 1.3 }, band: Anstrich = { farbe: FARBE.senf, muster: 'stift', linie: 0.9 };
    this.liste = KAESTEN.map((kasten_) => {
      const { k, fest, da: { nr, x, y, z } } = platzFuer(h, kasten_), deckel = k.gelenk(`kasten-deckel-${nr}`), schluessel = k.gelenk(`kasten-schluessel-${nr}`), tief = KH - 0.12, { schau, weit } = kastenschau(kasten_);
      this.wo.push({ x, y, z });
      k.an(fest, () => {
        k.bei(amBoden(x, y + 0.03, z), () => k.fleck(FLECK.kasten, KB / 2 + 0.3, KT / 2 + 0.3, FARBE.tinte, 0.5, 0.5));
        k.bei(lage(x, y, z), () => k.stueck(() => {
          k.quader(KB, tief, KT, holz);
          for (const s of [-1, 1]) k.bei(lage(s * KB * 0.36, 0.01, 0), () => k.quader(0.1, tief, KT + 0.02, band));
          k.bei(amBoden(0, tief + 0.008, 0), () => k.blatt(kasten(KB - 0.14, KT - 0.14), { farbe: '#3a2622', linie: 1 }));
        }));
      });
      // Der Deckel klappt nach hinten auf, die Schlösser hängen vorn.
      k.an(deckel, () => k.bei(lage(0, 0, KT / 2), () => k.stueck(() => {
        k.quader(KB + 0.04, 0.12, KT + 0.04, holz);
        for (const s of [-1, 1]) k.bei(lage(s * KB * 0.36, 0.01, 0), () => k.quader(0.1, 0.12, KT + 0.06, band));
      })));
      const reihe = new Schlossreihe(k, `kasten-${nr}`, lage(x, y + KH - 0.14, z + schau * (KT / 2 + 0.05), schau < 0 ? Math.PI : 0), 2, 0.34, 0.8);
      k.an(schluessel, () => schluesselform(k, 0.75));
      return { schau, weit, deckel, schluessel, reihe, offen: 0, ziel: 0, steht: Infinity, heraus: 0, da: null, zustand: null };
    });
    this.liste.forEach((_, nr) => this.stelle(nr));
  }

  setze(alle: readonly KastenSicht[]): void {
    for (const s of alle) {
      const l = this.liste[s.nr];
      if (!l) continue;
      l.reihe.setze(s.zustand === 'leer' ? 0 : s.riegel, s.zustand === 'zu' ? s.auf : s.riegel, s.fortschritt);
      if (s.zustand === l.zustand) continue;
      // Beim ersten Bild steht alles schon, wie es ist: Aufgehen sieht man nur, was gerade aufging.
      if (l.zustand === 'zu' && s.zustand === 'offen') l.heraus = HERAUS;
      else if (l.zustand === null) l.offen = s.zustand === 'zu' ? 0 : 1;
      l.ziel = s.zustand === 'zu' ? 0 : 1;
      l.zustand = s.zustand;
      this.stelle(s.nr);
    }
  }
  neu(): void { for (const l of this.liste) { l.zustand = null; l.heraus = 0; l.steht = Infinity; l.reihe.neu(); } }

  /** Was sich bewegt, bleibt über seinem Kästchen; am höchsten steigt der Schlüssel. */
  *bereiche(): Generator<readonly [Bone, Saeule]> { for (const [nr, l] of this.liste.entries()) for (const b of [l.deckel, l.schluessel, ...l.reihe.gelenke]) yield [b, { x: this.wo[nr]!.x, z: this.wo[nr]!.z, weit: 1.7, oben: this.wo[nr]!.y + KH + 2.8 }]; }
  /** Schlüssel und Schlösser, die es gerade nicht gibt. */
  *verborgen(): Generator<Bone> { for (const l of this.liste) for (const b of [l.schluessel, ...l.reihe.gelenke]) if (istWeg(b)) yield b; }
  /** Liefert, ob etwas dazukam oder wegfiel. */
  aktualisieren(dt: number): boolean {
    let neu = false;
    this.uhr += dt;
    this.liste.forEach((l, nr) => {
      if (l.reihe.aktualisieren(dt)) neu = true;
      l.heraus = Math.max(0, l.heraus - dt);
      const federt = l.steht < NACHFEDERN;
      l.steht = l.offen === l.ziel ? l.steht + dt : 0;
      if (l.zustand !== 'leer' || l.offen !== l.ziel || federt) {
        l.offen += klemme(l.ziel - l.offen, -dt / AUFKLAPPEN, dt / AUFKLAPPEN);
        this.stelle(nr);
      }
      const da = !istWeg(l.schluessel);
      if (da !== l.da) { l.da = da; neu = true; }
    });
    return neu;
  }
  private stelle(nr: number): void {
    const l = this.liste[nr]!, { x, y, z } = this.wo[nr]!, o = l.offen * l.offen * (3 - 2 * l.offen);
    // Er schlägt hinten an und federt; beim Zufallen hüpft er noch einmal.
    const nach = this.sanft ? 0 : nachfedern(l.steht) * 0.3;
    l.deckel.matrix.copy(lage(x, y + KH - 0.12, z - l.schau * (KT / 2), l.schau < 0 ? Math.PI : 0, -o * l.weit - (l.offen < 1 ? Math.abs(nach) : nach)));
    const steigt = l.heraus > 0 ? 1 - l.heraus / HERAUS : 0, da = l.zustand === 'zu' || l.heraus > 0;
    if (!da) { l.schluessel.matrix.makeScale(0, 0, 0); return; }
    const g = 1 - steigt * steigt;
    l.schluessel.matrix.copy(lage(x, y + KH + 0.75 + Math.sin(this.uhr * 2 + nr) * 0.08 + steigt * 1.4, z, this.uhr * (1.4 + steigt * 8) + nr)).multiply(this.m.makeScale(g, g, g));
  }
}
