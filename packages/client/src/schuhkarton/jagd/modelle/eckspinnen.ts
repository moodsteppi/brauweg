/**
 * In den oberen Ecken wohnen kleine Spinnen vom Planeten des Alien: rund, hell, mit viel zu großen Augen. Sie wippen in ihren Netzen, lassen sich ab und zu an einem Faden
 * herunter und schauen dem Menschen nach, der gerade am nächsten ist. Reine Zier: Sie machen kein Geräusch, niemand stößt dagegen, und fürs Alien sind sie mit den Wänden weg.
 * Vom Wesen im Terrarium unterscheidet man sie auf den ersten Blick, denn das ist dunkel und hat Flügel.
 */
import { Matrix4, type Bone } from 'three';

import type { Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

import { mischeWinkel } from '../../abgleich';
import { FARBE, FLECK, klemme, lage, type Bastler, type P2, type Saeule } from '../../modelle/stil-haus';
import { kreis, type Haus } from './formen';
import { gaesteImPlan } from './garagenlage';
import { RAUM, type Zimmer } from './zimmer';

type P3 = readonly [number, number, number];
/** In welcher Ecke: `x` und `z` sagen, an welchem Ende des Zimmers. `oben`: So hoch sitzt die Spitze des Netzes, gleich unter der Deckenkante. `vor`: So weit vor der Ecke hängt sie, wo für VOR kein Platz ist. */
interface Platz { raum: Zimmer; x: 0 | 1; z: 0 | 1; oben: number; vor?: number; fell: string; bauch: string }
const PLAETZE: readonly Platz[] = [
  // In den beiden anderen Ecken der Garage ist kein Platz: Dort sind der Kasten vom Rolltor und das Steigrohr. Die zweite wohnt unter dem Brett mit dem Papierflugzeug, neben seiner Strebe.
  { raum: 'garage', x: 0, z: 0, oben: 12.1, fell: '#a9e0c6', bauch: '#d8f3e4' }, { raum: 'garage', x: 0, z: 1, oben: 10.1, vor: 0.85, fell: '#f3c3a9', bauch: '#fbe4d6' },
  { raum: 'schlafzimmer', x: 0, z: 0, oben: 10.9, fell: '#f0dd9a', bauch: '#fbf2cf' }, { raum: 'schlafzimmer', x: 1, z: 1, oben: 10.9, fell: '#d4c3f2', bauch: '#ece3fb' },
  { raum: 'flur', x: 1, z: 0, oben: 10.9, fell: '#a9d8e6', bauch: '#dbf0f6' },
  { raum: 'wohnzimmer', x: 0, z: 1, oben: 10.9, fell: '#f3b9c4', bauch: '#fbe0e5' }, { raum: 'wohnzimmer', x: 1, z: 0, oben: 10.9, fell: '#f0dd9a', bauch: '#fbf2cf' },
  { raum: 'kueche', x: 1, z: 0, oben: 10.9, fell: '#cfc0f0', bauch: '#ece3fb' },
  { raum: 'badezimmer', x: 1, z: 1, oben: 10.9, fell: '#f3b9c4', bauch: '#fbe0e5' },
  // Die einzige Ecke im Heizraum ohne Rohre davor.
  { raum: 'heizraum', x: 0, z: 0, oben: 10.9, fell: '#f3c3a9', bauch: '#fbe4d6' },
];
/** So weit reicht das Netz an den Wänden entlang und hinunter, und so weit vor der Ecke hängt die Spinne. */
const NETZ = 2.3, VOR = 1.05, KOERPER = 0.4;
/** Jede lässt sich in ihrem eigenen Takt herunter: so lange dauert eine Runde, so lange davon hinab, unten und wieder hinauf, und so tief geht es. */
const RUNDE = 17, HINAB = 1.9, UNTEN = 4.2, HINAUF = 3.4, TIEF = 3.6;
/** Weiter weg bemerken sie niemanden. Schneller als das drehen sie sich nicht nach jemandem um (rad/s). */
const SEHWEITE = 15, DREHT = 2.6;

/** Ein Netz quer über die Ecke, zwischen zwei Wänden und der Deckenkante: Speichen von der Mitte zum Rand und dazwischen Fäden, die durchhängen. */
function netz(k: Bastler, sx: number, sz: number): void {
  const a: P3 = [sx * NETZ, 0, 0.03 * sz], b: P3 = [0.03 * sx, 0, sz * NETZ], c: P3 = [0.03 * sx, -NETZ * 0.95, 0.03 * sz], m: P3 = [sx * NETZ * 0.3, -NETZ * 0.3, sz * NETZ * 0.3];
  const zw = (p: P3, q: P3, t: number): P3 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
  const rand = [a, zw(a, b, 0.5), b, zw(b, c, 0.4), c, zw(c, a, 0.6)], weiss = '#f6f3fa';
  for (const p of rand) k.linie(m, p, 1.5, weiss);
  for (const [i, t] of [0.28, 0.52, 0.78].entries()) for (let j = 0; j < 6; j++) {
    // Eine Stelle ist gerissen.
    if (i === 2 && j === 4) continue;
    const p = zw(m, rand[j]!, t), q = zw(m, rand[(j + 1) % 6]!, t), h = zw(zw(p, q, 0.5), m, 0.16);
    k.linie(p, h, 1.1, weiss); k.linie(h, q, 1.1, weiss);
  }
}
/** Die Spinne schaut nach +z, der Faden sitzt oben auf dem Kopf. */
function spinne(k: Bastler, { fell, bauch }: Platz): void {
  const r = KOERPER, haut = { farbe: fell, muster: 'flausch' as const, linie: 1.3 };
  k.kugel(r, 11, haut, r * 0.9);
  k.bei(lage(0, -0.09, 0.06), () => k.kugel(r * 0.86, 9, { farbe: bauch, muster: 'flausch' }, r * 0.76));
  // Acht kurze Beine, wie bei jemandem, der sich am Seil festhält.
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const v = 0.24 - i * 0.17, hoch = 0.34 - i * 0.07; k.schlauch([[s * r * 0.8, 0.02, v], [s * (r + 0.24), hoch, v * 1.35], [s * (r + 0.34), hoch - 0.36 - i * 0.03, v * 1.6]], (t) => 0.05 - t * 0.02, 5, { farbe: fell, muster: 'stift', linie: 0.9 }); }
  for (const s of [-1, 1]) k.bei(lage(s * 0.17, 0.09, r * 0.8, s * 0.2), () => {
    k.kugel(0.19, 10, { farbe: '#ffffff', linie: 1.1, licht: [0.12, 0.5] }, 0.21);
    k.bei(lage(-s * 0.02, 0, 0.186), () => { k.blatt(kreis(0.115, 12), { farbe: FARBE.tinte }); k.blatt(kreis(0.04, 7).map(([x, y]): P2 => [x + 0.04, y + 0.05]), { farbe: '#ffffff', licht: [0.4, 0.9] }, [], 0.004); });
  });
  k.bei(lage(0, -0.13, r * 0.93, 0, 0.2), () => k.zug([[-0.07, 0.02], [0, -0.03], [0.07, 0.02]], FARBE.tinte, 2, 0.01));
  for (const s of [-1, 1]) k.bei(lage(s * 0.27, -0.07, r * 0.76, s * 0.6), () => k.fleck(FLECK.rund, 0.08, 0.05, '#e08a8a', 0.5, 0.5));
}

interface Tier { platz: Platz; bone: Bone; faden: Bone; x: number; z: number; gier: number; nick: number; versatz: number }

export class Eckspinnen {
  private readonly tiere: Tier[];
  constructor(h: Haus, private readonly sanft: boolean) {
    this.tiere = PLAETZE.map((platz, i) => {
      const { k, oben } = h[platz.raum], f = RAUM[platz.raum], sx = platz.x ? -1 : 1, sz = platz.z ? -1 : 1, ex = platz.x ? f.x1 : f.x0, ez = platz.z ? f.z1 : f.z0;
      k.an(oben, () => k.bei(lage(ex, platz.oben, ez), () => netz(k, sx, sz)));
      const bone = k.gelenk(`eckspinne-${i}`), faden = k.gelenk(`eckfaden-${i}`);
      k.an(bone, () => k.stueck(() => spinne(k, platz)));
      k.an(faden, () => k.linie([0, 0, 0], [0, -1, 0], 1.6, '#f6f3fa'));
      return { platz, bone, faden, x: ex + sx * (platz.vor ?? VOR), z: ez + sz * (platz.vor ?? VOR), gier: Math.atan2(sx, sz), nick: 0.2, versatz: i * 6.1 };
    });
    this.stelle(0, 0, 1, []);
  }
  *bereiche(): Generator<readonly [Bone, Saeule]> { for (const { bone, faden, x, z, platz } of this.tiere) for (const b of [bone, faden]) yield [b, { x, z, weit: 1, oben: platz.oben + 1 }]; }
  *verborgen(tief: number): Generator<Bone> { if (tief >= 0.9) for (const { bone, faden } of this.tiere) { yield bone; yield faden; } }
  /** `hoch`: wie weit das, was nur Menschen sehen, aufgeklappt ist. `fuesse`: wo jemand steht. Die in der Garage leben in ihrem Plan. */
  stelle(t: number, dt: number, hoch: number, fuesse: readonly Punkt3[]): void {
    const drueben = gaesteImPlan(fuesse);
    for (const e of this.tiere) {
      const u = (t + e.versatz) % RUNDE, weich = (a: number): number => { const s = klemme(a); return s * s * (3 - 2 * s); };
      // Hinab lässt sie sich fallen und federt nach; hinauf klettert sie Zug um Zug.
      const seil = this.sanft ? 0.25 : u < HINAB ? weich(u / HINAB) : u < HINAB + UNTEN ? 1 + 0.05 * Math.exp(-(u - HINAB) * 1.6) * Math.sin((u - HINAB) * 7) : u < HINAB + UNTEN + HINAUF ? 1 - klemme((u - HINAB - UNTEN) / HINAUF + 0.02 * Math.sin(u * 14)) : 0;
      const wippt = this.sanft ? 0 : Math.sin(t * 2.1 + e.versatz), pendelt = this.sanft ? 0 : seil * 0.16 * Math.sin(t * 1.35 + e.versatz);
      const lang = 0.75 + seil * TIEF + wippt * 0.05, x = e.x + pendelt * 0.8, z = e.z + pendelt * 0.5, y = e.platz.oben - lang;
      let nah: Punkt3 | null = null, weit = SEHWEITE;
      for (const f of e.platz.raum === 'garage' ? drueben : fuesse) { const d = Math.hypot(f.x - x, f.z - z); if (d < weit && this.imZimmer(e.platz.raum, f)) { weit = d; nah = f; } }
      // Ohne Besuch schaut sie sich im Zimmer um.
      const mitte = Math.atan2(e.platz.x ? -1 : 1, e.platz.z ? -1 : 1), soll = nah ? Math.atan2(nah.x - x, nah.z - z) : mitte + (this.sanft ? 0 : 0.7 * Math.sin(t * 0.43 + e.versatz * 2));
      const kopf = nah ? klemme(Math.atan2(y - nah.y - 0.9, Math.max(0.5, weit)), -0.5, 1.05) : 0.25, a = dt === 0 ? 1 : 1 - Math.exp(-DREHT * dt);
      e.gier = mischeWinkel(e.gier, soll, a); e.nick += (kopf - e.nick) * a;
      e.bone.matrix.copy(lage(x, y, z, e.gier, e.nick, pendelt * 0.5)).multiply(m.makeScale(hoch, hoch, hoch));
      // Der Faden reicht vom Netz bis zu ihrem Rücken.
      e.faden.matrix.copy(lage(e.x, e.platz.oben - 0.2, e.z, 0, -pendelt * 0.12, pendelt * 0.22)).multiply(m.makeScale(1, Math.max(0.001, (lang - 0.2 - KOERPER * 0.7) * hoch), 1));
    }
  }
  private imZimmer(r: Zimmer, { x, z }: Punkt3): boolean { const f = RAUM[r]; return x > f.x0 - 1 && x < f.x1 + 1 && z > f.z0 - 1 && z < f.z1 + 1; }
}
const m = new Matrix4();
