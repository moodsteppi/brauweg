/**
 * Die Tür des Alien von der Küche in die Garage, und dahinter Podest und Treppe: Die Garage liegt tiefer. Zwei schwere Flügel greifen in der Mitte ineinander und fahren
 * auseinander in die doppelte Mauer, sobald seine Hand dort hindurchwill. Unten bleibt ein Stück zu, gerade so hoch wie die abgeschnittene Wand in seiner Sicht; darüber
 * kommt kein Mensch. Durch die beiden Bullaugen sieht man schon vorher, wer kommt.
 */
import type { Bone } from 'three';

import { GARAGE_MASS as GARAGE } from '@brauweg/schuhkarton-kern/jagd/garagenplan';
import { GARAGENTIEFE } from '@brauweg/schuhkarton-kern/jagd/grund';

import { amBoden, FLECK, klemme, lage, type Anstrich, type Bastler, type P2, type Saeule } from '../../modelle/stil-haus';
import { kasten, kreis, SCHNITT, type Haus } from './formen';
import { AUS_DEM_PLAN, KUECHENWAND, MAUERMITTE as MITTE, TOR_MASS as TOR, TREPPE_MASS as TREPPE } from './garagenlage';
import { TUEROBEN } from './gartentueren';

const T = GARAGENTIEFE, X = (TOR.von + TOR.bis) / 2, HALB = (TOR.bis - TOR.von) / 2, TIEFE = GARAGE.z0 - KUECHENWAND, R = Math.PI / 2;
const papp = (farbe: string, linie = 1.3): Anstrich => ({ farbe, muster: 'stift', linie });
const LACK = papp('#756a9c', 1.5), FELD = papp('#8c81b3', 1.1), STAHL = papp('#a9b3bd', 1.2), TIEF = papp('#4b4458', 1), NEON = '#7df0d2', GELB = '#e9bb3c';
/** Sekunden, bis die Flügel ganz auf oder zu sind; so weit schauen sie dann noch heraus; und so lange zittert die Tür, wenn sie zugeschlagen ist. */
const DAUER = 0.45, REST = 0.12, NACH = 0.3;
/** Unterkante, Höhe und Dicke der Flügel, und wie breit der Spalt zwischen ihnen ist. */
const UNTEN = SCHNITT + 0.03, HOCH = TUEROBEN - SCHNITT - 0.06, DICK = 0.34, SPALT = 0.03;
/** Die Naht in der Mitte, von unten nach oben: Dort greifen die Flügel ineinander. */
const NAHT: readonly P2[] = [[-0.42, 0], [-0.42, 2.5], [0.42, 3.5], [0.42, 7.1], [-0.42, 8.1], [-0.42, HOCH]];
const AUGE = { x: 1.72, y: 5.3, r: 0.72, rand: 0.98 } as const;

export class Garagentuer {
  private readonly fluegel: { bone: Bone; seite: -1 | 1 }[] = [];
  private offen = 0;
  /** Ganz zu: Dann sieht man nicht mehr hindurch. */
  get zu(): boolean { return this.offen < 0.002 && this.ziel === 0; }
  private ziel = 0;
  private seit = Infinity;

  constructor(h: Haus, private readonly sanft = false) {
    const { k, wand } = h.garage;
    for (const s of [-1, 1] as const) {
      const bone = k.gelenk(`garagentuer-${s}`);
      this.fluegel.push({ bone, seite: s });
      k.an(bone, () => fluegel(k, s));
      // Die Laibung, in die er fährt. So tief wie die Mauer, sonst sieht man neben dem Flügel durch sie hindurch.
      k.an(wand, () => k.bei(lage(X + s * (HALB - 0.004), T + UNTEN, MITTE, -s * R), () => k.blatt([[-TIEFE / 2, 0], [TIEFE / 2, 0], [TIEFE / 2, HOCH], [-TIEFE / 2, HOCH]], TIEF)));
    }
    for (const [a, z, dreh, auf, pfosten] of [[h.kueche, KUECHENWAND, Math.PI, 0, 0.56], [h.garage, GARAGE.z0, 0, T, 0.28]] as const) {
      const { k: b } = a, seiten = (u: number, o: number): void => { for (const s of [-1, 1]) b.bei(lage(s * (HALB + pfosten / 2), u, 0.12), () => b.brett(pfosten, o - u, 0.24, STAHL)); };
      const steht = lage(X, 0, z, dreh);
      b.bei(a === h.kueche ? steht.premultiply(AUS_DEM_PLAN) : steht, () => {
        b.an(a.fest, () => { seiten(0, SCHNITT - 0.01); b.bei(lage(0, auf, 0.03), () => warnstreifen(b, 2 * HALB, SCHNITT)); });
        if (auf) b.an(a.krone, () => seiten(SCHNITT, auf + SCHNITT));
        b.an(a.wand, () => {
          seiten(SCHNITT, auf + TUEROBEN - 0.2);
          b.bei(lage(0, auf + TUEROBEN - 0.2, 0.25), () => {
            b.brett(2 * (HALB + pfosten), 0.95, 0.5, STAHL);
            for (let i = 0; i < 7; i++) b.bei(lage((i - 3) * 0.86, 0.47, 0.262), () => { b.blatt(kreis(0.2, 14), TIEF); b.blatt(kreis(0.14, 12), { farbe: i === 3 ? '#ff9ed2' : NEON, licht: [0.4, 0.9] }, [], 0.006); });
          });
        });
      });
    }
    treppe(h);
    this.stelle();
  }
  *bereiche(): Generator<readonly [Bone, Saeule]> { for (const { bone } of this.fluegel) yield [bone, { x: X, z: MITTE, weit: 2 * HALB, oben: T + TUEROBEN }]; }
  /** Für das Alien ist über dem Schnitt nichts, auch kein Flügel. */
  *verborgen(tief: number): Generator<Bone> { if (tief > 0.3) for (const f of this.fluegel) yield f.bone; }
  /** `auf`: Das Alien will hindurch oder ist drüben. */
  setze(auf: boolean): void { this.ziel = auf ? 1 : 0; }
  neu(): void { this.offen = this.ziel; this.seit = Infinity; this.stelle(); }
  /** Liefert, ob sich etwas bewegt hat. */
  aktualisieren(dt: number): boolean {
    if (this.offen !== this.ziel) { this.offen += klemme(this.ziel - this.offen, -dt / DAUER, dt / DAUER); this.seit = 0; } else if (this.seit < NACH) this.seit += dt; else return false;
    this.stelle();
    return true;
  }
  private stelle(): void {
    const o = this.offen, weit = o * o * (3 - 2 * o) * (HALB - REST), bebt = this.sanft || o > 0 || this.seit >= NACH ? 0 : 0.03 * Math.sin(this.seit * 90) * (1 - this.seit / NACH);
    for (const { bone, seite } of this.fluegel) bone.matrix.copy(lage(X + seite * (weit + Math.abs(bebt)), T + UNTEN, MITTE));
  }
}

/** Ein Flügel, von der Mitte der Tür aus: `s` nach rechts oder links. */
function fluegel(k: Bastler, s: -1 | 1): void {
  const naht = NAHT.map(([x, y]): P2 => [x + s * SPALT, y]), rand = s * HALB, umriss: P2[] = s > 0 ? [[rand, 0], [rand, HOCH], ...[...naht].reverse()] : [[rand, HOCH], [rand, 0], ...naht];
  // Das Loch im Flügel ist etwas größer als der Ring, der darin steckt: Gleich groß lägen beide Ränder aufeinander.
  const loch = kreis(AUGE.r + 0.03, 20).map(([x, y]): P2 => [x + s * AUGE.x, y + AUGE.y]);
  k.bei(lage(0, 0, DICK / 2), () => k.platte(umriss, DICK, LACK, LACK, STAHL, [loch]));
  k.bei(lage(s * AUGE.x, AUGE.y, DICK / 2 + 0.1), () => k.platte(kreis(AUGE.rand, 22), DICK + 0.2, STAHL, STAHL, STAHL, [kreis(AUGE.r, 20)]));
  for (const d of [1, -1]) k.bei(lage(0, 0, (d * DICK) / 2, d > 0 ? 0 : Math.PI), () => {
    // Von hinten gesehen liegt alles gespiegelt.
    const l = (p: readonly P2[]): P2[] => { const q = p.map(([x, y]): P2 => [x * d, y]); return d > 0 ? q : q.reverse(); };
    const innen = (y: number): number => { const i = NAHT.findIndex(([, b]) => b >= y), [ax, ay] = NAHT[Math.max(0, i - 1)]!, [bx, by] = NAHT[Math.max(1, i)]!; return ax + ((bx - ax) * (y - ay)) / (by - ay || 1); };
    const feld = (u: number, o: number): void => { const p: P2[] = [[s * 0.42 + innen(u), u], [s * (HALB - 0.32), u], [s * (HALB - 0.32), o], [s * 0.42 + innen(o), o]]; k.blatt(l(s > 0 ? p : [...p].reverse()), FELD, [], 0.012); };
    feld(0.45, 2.1); feld(8.4, HOCH - 0.45);
    // Der leuchtende Strich entlang der Naht zeigt, wo sie aufgeht.
    k.zug(l(NAHT.map(([x, y]): P2 => [x + s * 0.2, y])), NEON, 9, 0.014);
    for (let i = 0; i < 8; i++) { const w = (i / 8) * 2 * Math.PI; k.bei(lage(d * (s * AUGE.x + Math.cos(w) * 0.85), AUGE.y + Math.sin(w) * 0.85, 0.106), () => k.blatt(kreis(0.06, 6), TIEF)); }
    for (const y of [2.35, 8.12]) for (const x of [HALB - 0.5, HALB - 1.2]) k.bei(lage(d * s * x, y, 0.012), () => k.blatt(kreis(0.08, 7), TIEF));
  });
}

/** Podest und Stufen aus Riffelblech, vorn an jeder Kante ein gelber Streifen und darunter zwei Lämpchen, damit niemand stolpert, der so groß ist. */
function treppe(h: Haus): void {
  const { k, fest, boden } = h.garage, blech = papp('#8f99a5', 1.4), wange = papp('#6d6780', 1.3);
  for (const [i, f] of TREPPE.entries()) k.an(fest, () => k.bei(lage(f.x, 0, f.z), () => k.stueck(() => {
    k.quader(f.b, f.y - 0.07, f.t, wange);
    k.bei(lage(0, f.y - 0.07, 0), () => k.quader(f.b, 0.07, f.t, blech));
    k.bei(amBoden(0, f.y + 0.004, 0), () => {
      for (let x = -HALB + 0.5; x < HALB - 0.3; x += 0.52) for (let y = -f.t / 2 + 0.42; y < f.t / 2 - 0.12; y += 0.34) k.zug([[x, y], [x + 0.2, y + (Math.round(x * 10) % 2 ? 0.09 : -0.09)]], '#6f7986', 2.2, 0.002);
      k.bei(lage(0, -f.t / 2 + 0.11, 0.002), () => k.blatt(kasten(f.b, 0.2), { farbe: GELB, muster: 'stift', linie: 1 }));
      // Hier putzt es sich die Füße ab: drei Zehen, breit auseinander.
      if (i === 0) for (const s of [-1, 1]) k.bei(lage(s * 1.15, 0.1, 0.004, 0, 0, -s * 0.12), () => { k.blatt(kreis(0.42, 14).map(([x, y]): P2 => [x, y * 0.8 + 0.18]), { farbe: '#6fae6c', muster: 'stift' }); for (const z of [-1, 0, 1]) k.blatt(kreis(0.17, 10).map(([x, y]): P2 => [x + z * 0.36, y - 0.36 + Math.abs(z) * 0.1]), { farbe: '#6fae6c', muster: 'stift' }); });
    });
    for (const s of [-1, 1]) k.bei(lage(s * (HALB - 0.42), f.y - 0.17, f.t / 2 + 0.008), () => { k.blatt(kreis(0.085, 12), TIEF); k.blatt(kreis(0.055, 10), { farbe: NEON, licht: [0.45, 0.95] }, [], 0.004); });
    // An der Seite sieht man, dass es ein Kasten ist.
    if (i === 0) for (const s of [-1, 1]) k.bei(lage(s * (f.b / 2 + 0.01), 0, 0, s * R), () => k.bei(lage(0, 0.2, 0), () => { k.blatt([[-0.6, 0], [0.6, 0], [0.6, 0.95], [-0.6, 0.95]], TIEF); for (let y = 0.14; y < 0.9; y += 0.19) k.zug([[-0.52, y], [0.52, y]], '#8f99a5', 4, 0.008); }));
  })));
  const unten = TREPPE[TREPPE.length - 1]!;
  k.an(boden, () => k.bei(amBoden(X, 0.014, unten.z + unten.t / 2 + 0.3), () => { k.bei(lage(0, 0, 0.01), () => k.fleck(FLECK.schein, 3.4, 0.9, NEON, 0.03, 0.2)); k.bei(lage(0, -0.25, 0), () => warnstreifen(k, 2 * HALB, 0.5)); }));
}

/** Gelb mit schwarzen Schrägstreifen, `h` hoch von der Unterkante aus. Zeichenebene. */
export function warnstreifen(k: Bastler, b: number, h: number): void {
  k.bei(lage(0, h / 2, 0), () => k.blatt(kasten(b, h), { farbe: GELB, muster: 'stift', linie: 1.4 }));
  const s = 0.62, n = Math.ceil(b / (2 * s));
  for (let i = 0; i < n; i++) {
    const x0 = -b / 2 + i * 2 * s + 0.2, je = (p: number, y: number): P2 => [klemme(p, -b / 2, b / 2), y];
    if (x0 + s < b / 2) k.blatt([je(x0, 0.02), je(x0 + s, 0.02), je(x0 + s + h * 0.5, h - 0.02), je(x0 + h * 0.5, h - 0.02)], { farbe: '#3b3444', muster: 'stift' }, [], 0.006);
  }
}
