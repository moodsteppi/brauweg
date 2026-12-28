/**
 * Was im Haus Krach macht, wenn jemand darauftritt (KRACHMACHER im Kern): Quietscheenten, Luftpolsterfolie, Schnüre mit Glöckchen, lose
 * Dielen, Krümel, Dosentürme, Klaviermatten und Murmeln. Es ist bunter als alles andere am Boden, denn man soll es rechtzeitig sehen.
 *
 * Je Krachmacher ein Gelenk: Tritt jemand darauf, wackelt genau dieser. Was wo liegt, steht im Kern; Regel ist hier nichts.
 */
import { Matrix4, type Bone } from 'three';

import { KRACHMACHER, type Krachmacher } from '@brauweg/schuhkarton-kern/jagd/krach';
import type { KrachArt } from '@brauweg/schuhkarton-kern/jagd/typen';
import { KRACHARTEN } from '@brauweg/schuhkarton-kern/jagd/werte';

import { amBoden, FARBE, FLECK, lage, type Anstrich, type Bastler, type P2, type Saeule } from '../../modelle/stil-haus';
import { abteilBei, kasten, kreis, type Haus, type Zufall } from './formen';

const papp = (farbe: string, linie = 1.3): Anstrich => ({ farbe, muster: 'stift', linie });
const R = Math.PI / 2;
/** So hoch über dem Boden liegt es: Teppiche, Schnee und Schwellen bleiben darunter. */
const LIEGT = 0.045;
const BUNT = [FARBE.terrakotta, '#4f86a8', FARBE.senf, FARBE.laub, FARBE.pflaume] as const;

/** Um seine Mitte gebaut, längs x am längsten; `lang` und `tief` in Metern. */
type Bau = (k: Bastler, z: Zufall, lang: number, tief: number, ecken: number) => void;

function dose(k: Bastler, farbe: string, ecken: number): void {
  k.drehkoerper([[0.2, 0], [0.2, 0.5], [0, 0.5]], ecken, papp('#c3cfd2', 1.2), 0.5);
  k.drehkoerper([[0.206, 0.1], [0.206, 0.4]], ecken, { farbe, muster: 'stift', linie: 0 });
}

const BAU: Readonly<Record<KrachArt, Bau>> = {
  ente(k, _z, _l, _t, ecken) {
    const gelb = papp('#f6c62f', 1.4);
    k.bei(lage(0, 0.17, -0.03), () => k.kugel(0.27, ecken, gelb, 0.18));
    k.bei(lage(0, 0.4, 0.13), () => {
      k.kugel(0.16, ecken - 1, gelb);
      k.bei(lage(0, -0.05, 0.13), () => k.quader(0.15, 0.05, 0.14, papp(FARBE.terrakotta, 1)));
      for (const s of [-1, 1]) k.bei(lage(s * 0.09, 0.04, 0.14, s * 0.5), () => k.blatt(kreis(0.03, 6), { farbe: FARBE.tinte }));
    });
    // Das Schwänzchen.
    k.bei(lage(0, 0.27, -0.27, Math.PI, -0.5), () => k.blatt([[-0.08, 0], [0.08, 0], [0, 0.17]], { ...gelb, linie: 1.1 }));
  },
  folie(k, _z, lang, tief) {
    k.bei(amBoden(0, 0, 0), () => {
      k.blatt(kasten(lang, tief), { farbe: '#a9d5e6', muster: 'papier', linie: 1.6, linienfarbe: '#4f8fb0' });
      const n = Math.round(lang / 0.42), m = Math.round(tief / 0.42);
      for (let j = 0; j < m; j++) for (let i = 0; i < n - (j % 2); i++) {
        const x = ((i + 0.5 + (j % 2) / 2) / n - 0.5) * lang, y = ((j + 0.5) / m - 0.5) * tief;
        k.blatt(kreis(0.155, 6).map(([a, b]): P2 => [x + a, y + b]), { farbe: '#e6f6fb', linie: 0.6, linienfarbe: '#4f8fb0' }, [], 0.02);
      }
    });
  },
  glocke(k, _z, lang, _t, ecken) {
    const halb = lang / 2 - 0.12, tief = (x: number): number => 0.3 - 0.06 * (1 - (x / halb) ** 2), n = 5;
    for (let i = 0; i < n; i++) { const a = -halb + (i * 2 * halb) / n, b = a + (2 * halb) / n; k.linie([a, tief(a), 0], [b, tief(b), 0], 4.5, FARBE.terrakotta); }
    for (let i = 0; i < 4; i++) {
      const x = -halb + ((i + 0.5) * halb) / 2;
      k.bei(lage(x, tief(x) - 0.17, 0), () => k.drehkoerper([[0.12, 0], [0.1, 0.09], [0.05, 0.17], [0, 0.18]], Math.max(6, ecken - 2), { ...papp(FARBE.senf, 1.2), licht: [0.2, 0.3] }));
    }
  },
  diele(k, _z, lang, tief) {
    // Sie liegt auf einem Nagel auf und steht darum an einem Ende hoch.
    k.bei(lage(0, 0.03, 0, 0, 0, 0.035), () => k.bei(amBoden(0, 0.06, 0), () => {
      k.platte(kasten(lang - 0.08, tief - 0.08), 0.07, { farbe: '#efc98d', muster: 'dielen', gross: 1.4, linie: 1.6 }, { farbe: FARBE.holzTief }, { farbe: FARBE.holz, linie: 0 });
      for (const [x, y] of [[-0.42, -0.3], [-0.42, 0.3], [0.42, -0.3], [0.42, 0.3]] as const) k.blatt(kreis(0.045, 6).map(([a, b]): P2 => [a + x * lang, b + y * tief]), { farbe: '#5a4a3a' }, [], 0.006);
      k.zug([[-0.34 * lang, 0.05], [-0.12 * lang, -0.07], [0.06 * lang, 0.06], [0.33 * lang, -0.05]], FARBE.holzTief, 2, 0.008);
    }));
  },
  kruemel(k, z, lang, tief, ecken) {
    for (let i = 0; i < (ecken > 6 ? 16 : 10); i++) {
      const w = z() * 6.28, r = Math.sqrt(z()) * 0.88, g = 0.1 + z() * 0.13, f = 0.75 + z() * 0.25;
      k.bei(lage((Math.cos(w) * r * lang) / 2, 0.01 + i * 0.002, (Math.sin(w) * r * tief) / 2, z() * 6.28, -R + (z() - 0.5) * 0.3), () => k.blatt([[-g, -g * f * 0.6], [g * 0.2, -g], [g, -g * 0.2], [g * 0.7, g * 0.8], [-g * 0.6, g * f]], { farbe: ['#f0b341', '#e0932c', '#f6cf73'][i % 3]!, muster: 'stift', linie: 1.1 }));
    }
  },
  dosen(k, _z, _l, _t, ecken) {
    for (const [i, [x, zz, y]] of ([[-0.22, 0.12, 0], [0.22, 0.12, 0], [0, -0.26, 0], [0, 0, 0.5]] as const).entries()) k.bei(lage(x, y, zz, i), () => dose(k, BUNT[i]!, ecken));
  },
  klavier(k, _z, lang, tief) {
    k.bei(amBoden(0, 0, 0), () => {
      k.blatt(kasten(lang, tief), papp(FARBE.pflaume, 1.5));
      const n = 8, b = (lang - 0.24) / n;
      for (let i = 0; i < n; i++) {
        const x = (i - (n - 1) / 2) * b;
        k.blatt(kasten(b - 0.03, tief - 0.24).map(([a, y]): P2 => [a + x, y]), { farbe: '#fffdf6', linie: 1.1 }, [], 0.012);
        if (i % 7 !== 2 && i % 7 !== 6 && i < n - 1) k.blatt(kasten(b * 0.55, (tief - 0.24) * 0.58).map(([a, y]): P2 => [a + x + b / 2, y + (tief - 0.24) * 0.21]), { farbe: FARBE.tinte }, [], 0.024);
      }
    });
  },
  murmeln(k, z, lang, _t, ecken) {
    const n = ecken > 6 ? 7 : 5;
    for (let i = 0; i < n; i++) {
      const w = i * 2.4 + z() * 0.5, r = (lang / 2) * (i === 0 ? 0 : 0.4 + 0.5 * z()), g = 0.1 + z() * 0.045;
      k.bei(lage(Math.cos(w) * r, g, Math.sin(w) * r), () => k.kugel(g, Math.max(6, ecken - 2), { ...papp(BUNT[i % 5]!, 1.2), licht: [0.15, 0.25] }));
    }
  },
};
/** Längs z gelegt wird es gedreht. */
const masse = (k: Krachmacher): { lang: number; tief: number; dreh: number } =>
  k.r > 0 ? { lang: 2 * k.r, tief: 2 * k.r, dreh: k.nr * 1.7 } : k.b >= k.t ? { lang: k.b, tief: k.t, dreh: 0 } : { lang: k.t, tief: k.b, dreh: R };

/** Sekunden, bis es wieder still liegt. */
const WACKELT = 0.9;
/** So lange liegen die Dosen am Boden; danach steht der Turm wieder. */
const DOSEN_LIEGEN = KRACHARTEN.dosen.pause - 0.6;
interface Stueck { k: Krachmacher; dreh: number; bone: Bone; umgefallen: Bone | null; seit: number }

export class Krachzeug {
  private readonly liste: Stueck[];

  constructor(h: Haus, z: Zufall, fein: boolean) {
    const ecken = fein ? 9 : 6;
    this.liste = KRACHMACHER.map((m) => {
      const { k, fest, boden } = abteilBei(h, m.x, m.z), { lang, tief, dreh } = masse(m), bone = k.gelenk(`krach-${m.nr}`);
      k.an(bone, () => BAU[m.art](k, z, lang, tief, ecken));
      // Die Garnrollen, zwischen denen die Schnur hängt, wackeln nicht mit.
      if (m.art === 'glocke') k.an(fest, () => k.bei(lage(m.x, 0, m.z, dreh), () => { for (const s of [-1, 1]) k.bei(lage(s * (lang / 2 - 0.02), 0, 0), () => k.drehkoerper([[0.17, 0], [0.17, 0.07], [0.1, 0.09], [0.1, 0.36], [0.17, 0.38], [0.17, 0.45], [0, 0.45]], ecken, papp(FARBE.holz, 1.2), 0.5)); }));
      if (m.art === 'ente' || m.art === 'dosen') k.an(boden, () => k.bei(amBoden(m.x, 0.036, m.z), () => k.fleck(FLECK.rund, m.r + 0.12, m.r + 0.12, FARBE.loch, 0.4, 0.4)));
      let umgefallen: Bone | null = null;
      if (m.art === 'dosen') {
        umgefallen = k.gelenk(`krach-liegt-${m.nr}`);
        k.an(umgefallen, () => { for (const [i, [x, zz, w]] of ([[-0.5, 0.2, 0.4], [0.45, 0.35, 2.2], [0.1, -0.55, 1.3], [0.7, -0.3, 0.1]] as const).entries()) k.bei(lage(x, 0.2, zz, w, R), () => dose(k, BUNT[i]!, ecken)); });
      }
      return { k: m, dreh, bone, umgefallen, seit: Infinity };
    });
    for (const s of this.liste) this.stelle(s);
  }

  /** Eben ist jemand darauf getreten (Ereignis `krach`). */
  macht(nr: number): void { const s = this.liste[nr]; if (s) s.seit = 0; }
  neu(): void { for (const s of this.liste) { s.seit = Infinity; this.stelle(s); } }
  *bereiche(): Generator<readonly [Bone, Saeule]> {
    for (const { k, bone, umgefallen } of this.liste) for (const b of [bone, umgefallen]) if (b) yield [b, { x: k.x, z: k.z, weit: (k.r || Math.max(k.b, k.t) / 2) + 0.6, oben: 1.3 }];
  }
  /** Umgefallen oder nicht: Eines von beiden ist immer weg. */
  *verborgen(): Generator<Bone> { for (const { umgefallen, bone, seit } of this.liste) if (umgefallen) yield liegt(seit) ? bone : umgefallen; }
  /** Liefert, ob etwas dazukam oder wegfiel. */
  aktualisieren(dt: number): boolean {
    let neu = false;
    for (const s of this.liste) {
      if (s.seit === Infinity) continue;
      const vorher = liegt(s.seit);
      s.seit += dt;
      if (s.seit > (s.umgefallen ? DOSEN_LIEGEN + WACKELT : WACKELT)) s.seit = Infinity;
      if (s.umgefallen && liegt(s.seit) !== vorher) neu = true;
      this.stelle(s);
    }
    return neu;
  }

  private readonly m = new Matrix4();
  private stelle({ k, dreh, bone, umgefallen, seit }: Stueck): void {
    const t = seit === Infinity ? 1 : Math.min(1, seit / WACKELT), aus = (1 - t) ** 2, schwingt = Math.sin(seit === Infinity ? 0 : seit * 26) * aus;
    let y = LIEGT, kippt = 0, rollt = 0, breit = 1, hoch = 1, um = dreh;
    switch (k.art) {
      // Erst platt, dann federt sie zurück.
      case 'ente': hoch = 1 - 0.6 * aus * Math.abs(Math.cos(t * 9)); breit = 1 + 0.35 * (1 - hoch); break;
      case 'folie': case 'klavier': hoch = 1; y += 0.02 * Math.abs(schwingt); kippt = 0.012 * schwingt; break;
      case 'glocke': kippt = 0; y = 0.04 * Math.abs(schwingt); rollt = 0.02 * schwingt; break;
      case 'diele': rollt = -0.07 * aus * Math.abs(Math.cos(t * 7)); break;
      case 'kruemel': y += 0.05 * Math.abs(schwingt); um += 0.05 * schwingt; break;
      case 'murmeln': um += 1.5 * (1 - (1 - t) ** 3) * (seit === Infinity ? 0 : 1); breit = 1 + 0.25 * Math.sin(Math.PI * t) * (seit === Infinity ? 0 : 1); hoch = breit; break;
      case 'dosen': {
        const hoeher = seit === Infinity ? 1 : Math.max(0, Math.min(1, (seit - DOSEN_LIEGEN) / 0.4));
        umgefallen!.matrix.copy(lage(k.x, LIEGT + 0.12 * Math.abs(schwingt), k.z, dreh + 0.3 * t)).multiply(this.m.makeScale(1, 1, 1));
        // Beim Aufbauen wächst der Turm aus dem Boden, statt dazustehen.
        breit = hoch = liegt(seit) ? 0 : 0.4 + 0.6 * hoeher;
        if (!liegt(seit)) umgefallen!.matrix.makeScale(0, 0, 0);
      }
    }
    bone.matrix.copy(lage(k.x, y, k.z, um, kippt, rollt)).multiply(this.m.makeScale(breit, hoch, breit));
  }
}
const liegt = (seit: number): boolean => seit < DOSEN_LIEGEN;
