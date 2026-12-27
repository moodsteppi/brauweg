/** Was im Haus fest steht und den Menschen passt, dazu die Kästchen mit den Schlüsseln. Jedes ist oben genau so hoch, wie man darauf steht. Die Möbel des Alien: riesenmoebel.ts. */
import { Matrix4, type Bone } from 'three';

import { KAESTEN, KASTENMASS, MOEBEL, type Moebel, type MoebelArt } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { KastenSicht } from '@brauweg/schuhkarton-kern/jagd/typen';

import { amBoden, Bastler, FARBE, FLECK, klemme, lage, type Anstrich, type P2, type Saeule } from '../../modelle/stil-haus';
import { abteilBei, HOLZ, kasten, kreis, sichthoehe, SPURFARBEN, type Haus } from './formen';
import { RIESENBAU } from './riesenmoebel';
import { istWeg, Schlossreihe } from './schloesser';

const SCHNEEWEISS: Anstrich = { farbe: '#f7fbfd', muster: 'papier', linie: 0.8, linienfarbe: '#a9c3cf' };

const MOEBELBAU: Partial<Record<MoebelArt, (k: Bastler, m: Moebel, ecken: number, nr: number) => void>> = {
  /** Die Gefriertruhe steht offen; der Schnee darin quillt über. */
  truhe(k, { b, t, y: h }, ecken) {
    const blech: Anstrich = { farbe: '#dfeaee', muster: 'stift', linie: 1.3 };
    k.quader(b, h - 0.1, t, blech);
    k.bei(lage(0, h - 0.1, 0), () => k.quader(b, 0.1, t, { ...blech, farbe: '#b9ced6' }));
    k.bei(amBoden(0, h + 0.006, 0), () => k.blatt(kasten(b - 0.3, t - 0.3), SCHNEEWEISS));
    for (const [x, z, r] of [[-0.8, 0.1, 0.5], [0.1, -0.15, 0.62], [0.9, 0.15, 0.46]] as const) k.bei(lage(x, h - 0.12, z), () => k.kugel(r, Math.min(9, ecken), SCHNEEWEISS, r * 0.5));
    // Der Deckel lehnt hochgeklappt an der Wand, und vorn klebt eine Schneeflocke.
    k.bei(lage(0, h, -t / 2 + 0.06, 0, -0.1), () => k.quader(b, 1.3, 0.1, blech));
    k.bei(lage(b * 0.3, h * 0.5, t / 2 + 0.01), () => { for (let i = 0; i < 3; i++) { const w = (i * Math.PI) / 3; k.zug([[-Math.cos(w) * 0.26, -Math.sin(w) * 0.26], [Math.cos(w) * 0.26, Math.sin(w) * 0.26]], FARBE.blaugrau, 4); } });
    k.bei(lage(0, 0, t / 2 + 0.25), () => k.kugel(0.7, Math.min(10, ecken), SCHNEEWEISS, 0.24));
  },
  sofa(k, { b, t, y: h }) {
    const stoff: Anstrich = { farbe: FARBE.pflaume, muster: 'stoff', linie: 1.2 };
    k.quader(b, h - 0.2, t, stoff);
    for (const s of [-1, 1]) k.bei(lage((s * b) / 4, h - 0.2, 0), () => k.quader(b / 2 - 0.05, 0.2, t, { ...stoff, farbe: '#93506f' }));
  },
  lehne(k, { b, t, y: h }) {
    k.quader(b, h, t, { farbe: FARBE.pflaume, muster: 'stoff', linie: 1.2 });
    k.bei(lage(0, 0, -t / 2 - 0.008, Math.PI), () => { for (const x of [-b / 3, 0, b / 3]) k.bei(lage(x, h * 0.78, 0), () => k.blatt(kreis(0.09, 7), { farbe: FARBE.senf, linie: 0.8 })); });
  },
  kommode(k, { b, t, y: h }) {
    k.quader(b, h - 0.08, t - 0.06, { ...HOLZ, farbe: '#c98f5f', muster: 'tischholz' });
    k.bei(lage(0, h - 0.08, 0), () => k.quader(b, 0.08, t, HOLZ));
    k.bei(lage(-b / 2 - 0.008, 0, 0, -Math.PI / 2), () => {
      for (const y of [0.1, 0.46, 0.8]) for (const s of [-1, 1]) {
        const x = (s * t) / 4;
        k.blatt([[x - t * 0.22, y], [x + t * 0.22, y], [x + t * 0.22, y + 0.28], [x - t * 0.22, y + 0.28]], { farbe: '#e0b27e', muster: 'dielen', linie: 1 });
        k.bei(lage(x, y + 0.14, 0.01), () => k.blatt(kreis(0.05, 6), { farbe: FARBE.creme, linie: 0.8 }));
      }
    });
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
        for (const [x, y] of p) k.bei(lage(x * halb * 0.55, y * halb * 0.55, 0.008), () => k.blatt(kreis(b * 0.1, Math.min(10, ecken)), { farbe: FARBE.terrakotta, linie: 0.7 }));
      });
      const m = h / 2;
      augen(amBoden(0, h, 0), b / 2, [-1, 1], [1, 1], [0, 0], [-1, -1], [1, -1]);
      augen(lage(0, m, t / 2), b / 2, [-1, 1], [0, 0], [1, -1]);
      augen(lage(0, m, -t / 2, Math.PI), b / 2, [-1, 1], [1, 1], [-1, -1], [1, -1]);
      augen(lage(b / 2, m, 0, Math.PI / 2), t / 2, [0, 0]);
      augen(lage(-b / 2, m, 0, -Math.PI / 2), t / 2, [-1, -1], [1, 1]);
    });
  },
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
  /** Umgekippt; was herausgelaufen ist, liegt daneben (LACHEN). Welche Farbe drin war, sieht man innen. */
  eimer(k, { b, t, y: h }, ecken, nr) {
    const r = h / 2, farbe = SPURFARBEN[nr % 2 ? 2 : 1], blech: Anstrich = { farbe: '#c3cfd2', muster: 'stift', linie: 1.2 };
    // Er zeigt mit der Öffnung zu seiner Lache: der eine nach rechts, der andere nach links.
    k.bei(lage(0, r, 0, nr % 2 ? Math.PI : 0, 0, -Math.PI / 2), () => {
      k.drehkoerper([[0, -b / 2], [r * 0.74, -b / 2], [r, b / 2], [r * 0.9, b / 2], [r * 0.7, -b * 0.3], [0, -b * 0.3]], ecken, blech);
      k.drehkoerper([[0, b * 0.18], [r * 0.86, b * 0.2]], ecken, { farbe, linie: 0 });
      for (const y of [-0.2, 0.24]) k.bei(amBoden(0, y * b, 0), () => k.bogen(0, 0, r * (0.88 + y * 0.28), farbe, 3, 0, Math.PI * 2, ecken));
    });
    k.bei(amBoden(0, 0.02, 0), () => k.schlauch([[-b * 0.3, -t * 0.4, 0], [0, -t * 0.5, 0.02], [b * 0.3, -t * 0.4, 0]], 0.025, 5, { farbe: FARBE.tinte, linie: 0 }));
  },
};

/** Ein Gelenk, das ein zu hohes Möbel für das Alien auf diesen Anteil zusammendrückt. */
export interface Presse { bone: Bone; anteil: number }
export function baueMoebel(h: Haus, ecken: number): Presse[] {
  const pressen: Presse[] = [], je = new Map<string, Bone>();
  MOEBEL.forEach((m, nr) => {
    const { k, fest, oben } = abteilBei(h, m.x, m.z), anteil = sichthoehe(m) / m.y, riese = RIESENBAU[m.art];
    k.an(fest, () => k.bei(amBoden(m.x, 0.024, m.z), () => k.fleck(m.rund ? FLECK.rund : FLECK.kasten, m.b / 2 + 0.5, m.t / 2 + 0.5, FARBE.tinte, 0.5, 0.5)));
    // Alles gleich Hohe in einem Zimmer teilt sich ein Gelenk: Gedrückt wird es ab dem Boden, wo es steht, ist gleich.
    const art = `${fest.name}-${m.y}`;
    if (anteil < 1 && !je.has(art)) { const bone = k.gelenk(`presse-${art}`); je.set(art, bone); pressen.push({ bone, anteil }); }
    k.an(anteil < 1 ? je.get(art)! : fest, () => k.bei(lage(m.x, 0, m.z), () => (riese ? riese(k, m, ecken, oben) : MOEBELBAU[m.art]!(k, m, ecken, nr))));
  });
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
interface Kasten { deckel: Bone; schluessel: Bone; reihe: Schlossreihe; offen: number; ziel: number; heraus: number; da: boolean | null; zustand: KastenSicht['zustand'] | null }

/** Über jedem verschlossenen Kästchen dreht sich ein großer Schlüssel: In einem Haus voller Kram fände man es sonst nicht. */
export class Kaesten {
  private readonly liste: Kasten[];
  private uhr = 0;
  private readonly m = new Matrix4();

  constructor(h: Haus) {
    const holz: Anstrich = { farbe: '#b5714a', muster: 'tischholz', linie: 1.3 }, band: Anstrich = { farbe: FARBE.senf, muster: 'stift', linie: 0.9 };
    this.liste = KAESTEN.map(({ nr, x, z }) => {
      const { k, fest } = abteilBei(h, x, z), deckel = k.gelenk(`kasten-deckel-${nr}`), schluessel = k.gelenk(`kasten-schluessel-${nr}`), tief = KH - 0.12;
      k.an(fest, () => {
        k.bei(amBoden(x, 0.03, z), () => k.fleck(FLECK.kasten, KB / 2 + 0.3, KT / 2 + 0.3, FARBE.tinte, 0.5, 0.5));
        k.bei(lage(x, 0, z), () => {
          k.quader(KB, tief, KT, holz);
          for (const s of [-1, 1]) k.bei(lage(s * KB * 0.36, 0, 0), () => k.quader(0.1, tief + 0.01, KT + 0.02, band));
          k.bei(amBoden(0, tief + 0.008, 0), () => k.blatt(kasten(KB - 0.14, KT - 0.14), { farbe: '#3a2622', linie: 1 }));
        });
      });
      // Der Deckel klappt nach hinten auf, die Schlösser hängen vorn.
      k.an(deckel, () => k.bei(lage(0, 0, KT / 2), () => {
        k.quader(KB + 0.04, 0.12, KT + 0.04, holz);
        for (const s of [-1, 1]) k.bei(lage(s * KB * 0.36, 0, 0), () => k.quader(0.1, 0.13, KT + 0.06, band));
      }));
      const reihe = new Schlossreihe(k, `kasten-${nr}`, lage(x, KH - 0.14, z + KT / 2 + 0.05), 2, 0.34, 0.8);
      k.an(schluessel, () => schluesselform(k, 0.75));
      return { deckel, schluessel, reihe, offen: 0, ziel: 0, heraus: 0, da: null, zustand: null };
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
  neu(): void { for (const l of this.liste) { l.zustand = null; l.heraus = 0; l.reihe.neu(); } }

  /** Was sich bewegt, bleibt über seinem Kästchen; am höchsten steigt der Schlüssel. */
  *bereiche(): Generator<readonly [Bone, Saeule]> { for (const [nr, l] of this.liste.entries()) for (const b of [l.deckel, l.schluessel, ...l.reihe.gelenke]) yield [b, { x: KAESTEN[nr]!.x, z: KAESTEN[nr]!.z, weit: 1.7, oben: KH + 2.8 }]; }
  /** Schlüssel und Schlösser, die es gerade nicht gibt. */
  *verborgen(): Generator<Bone> { for (const l of this.liste) for (const b of [l.schluessel, ...l.reihe.gelenke]) if (istWeg(b)) yield b; }
  /** Liefert, ob etwas dazukam oder wegfiel. */
  aktualisieren(dt: number): boolean {
    let neu = false;
    this.uhr += dt;
    this.liste.forEach((l, nr) => {
      if (l.reihe.aktualisieren(dt)) neu = true;
      l.heraus = Math.max(0, l.heraus - dt);
      if (l.zustand !== 'leer' || l.offen !== l.ziel) {
        l.offen += klemme(l.ziel - l.offen, -dt / AUFKLAPPEN, dt / AUFKLAPPEN);
        this.stelle(nr);
      }
      const da = !istWeg(l.schluessel);
      if (da !== l.da) { l.da = da; neu = true; }
    });
    return neu;
  }
  private stelle(nr: number): void {
    const l = this.liste[nr]!, { x, z } = KAESTEN[nr]!, o = l.offen * l.offen * (3 - 2 * l.offen);
    l.deckel.matrix.copy(lage(x, KH - 0.12, z - KT / 2, 0, -o * 1.9));
    const steigt = l.heraus > 0 ? 1 - l.heraus / HERAUS : 0, da = l.zustand === 'zu' || l.heraus > 0;
    if (!da) { l.schluessel.matrix.makeScale(0, 0, 0); return; }
    const g = 1 - steigt * steigt;
    l.schluessel.matrix.copy(lage(x, KH + 0.75 + Math.sin(this.uhr * 2 + nr) * 0.08 + steigt * 1.4, z, this.uhr * (1.4 + steigt * 8) + nr)).multiply(this.m.makeScale(g, g, g));
  }
}
