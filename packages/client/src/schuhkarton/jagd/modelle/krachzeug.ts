/**
 * Was im Haus Krach macht, wenn jemand darauftritt (KRACHMACHER im Kern): Quietscheenten, Luftpolsterfolie, Schnüre mit Glöckchen, lose
 * Dielen, Krümel, Dosentürme, Klaviermatten und Murmeln. Es ist bunter als alles andere am Boden, denn man soll es rechtzeitig sehen.
 *
 * Hier steht, wie es gebaut ist: je Krachmacher ein paar Gelenke, das erste heißt `krach-<nr>`, die übrigen `krach-<nr>-<teil>`. Wie die
 * sich bewegen, rechnet krachbewegung.ts. Tritt jemand darauf, spielt genau dieser seine Szene. Nur die Klaviermatte folgt den Füßen
 * (klaviatur.ts). Was wo liegt, steht im Kern; Regel ist hier nichts.
 */
import { type Bone, Matrix4 } from 'three';

import { INNEN, KARTONWAENDE, MAUERN, MOEBEL, RUMPF } from '@brauweg/schuhkarton-kern/jagd/arena';
import { BAD, HEIZRAUM } from '@brauweg/schuhkarton-kern/jagd/badezimmer';
import { ortImPlan } from '@brauweg/schuhkarton-kern/jagd/garagenplan';
import { GARAGE, imBad, imHeizraum, inGarage } from '@brauweg/schuhkarton-kern/jagd/grund';
import { aufKrach, KRACHMACHER, type Krachmacher } from '@brauweg/schuhkarton-kern/jagd/krach';
import { TERRARIENRAUM } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';
import type { KrachArt, Punkt, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';
import { KRACHARTEN, MENSCH } from '@brauweg/schuhkarton-kern/jagd/werte';

import { amBoden, FARBE, FLECK, lage, type Anstrich, type Bastler, type P2, type Saeule } from '../../modelle/stil-haus';
import { fusshoehe, kasten, kreis, platzFuer, type Haus, type Zufall } from './formen';
import { BEBT, bebt, DAUER, folienblasen, folienecke, murmelgroesse, murmelzahl, nagelort, RAGT, RINGWEIT, schnurhoehe, STARR, szene, type Mass, type Szene, type Tritt } from './krachbewegung';
import { Klaviatur, klavierruhe, LIEGT, note, NOTEN, TASTEN, tastenlage, tastenort } from './klaviatur';
import { istWeg } from './schloesser';

const papp = (farbe: string, linie = 1.3): Anstrich => ({ farbe, muster: 'stift', linie });
const R = Math.PI / 2;
const BUNT = [FARBE.terrakotta, '#4f86a8', FARBE.senf, FARBE.laub, FARBE.pflaume] as const;
/** So leuchten die acht Tasten der Klaviermatte, von links. Keine sieht aus wie ihr pflaumenblauer Rand. */
const TASTENFARBEN = ['#f2553a', '#f98f1f', '#ffd21f', '#7fca3f', '#1fbf9f', '#3aa5f2', '#7f7bf7', '#f66bb5'] as const;
/** Luftpolster. */
const BLAU = '#4f8fb0';

/** Baut ein Teil im Maß seines Gelenks. */
type Bau = (k: Bastler, teil: number, m: Mass, ecken: number, z: Zufall) => void;
const verschoben = (umriss: readonly P2[], x: number, y: number): P2[] => umriss.map(([a, b]): P2 => [a + x, b + y]);

const BAU: Readonly<Record<KrachArt, Bau>> = {
  ente(k, teil, _m, ecken) {
    const gelb = papp('#f6c62f', 1.4);
    if (teil === 0) {
      k.bei(lage(0, 0.17, -0.03), () => k.kugel(0.27, Math.max(6, ecken - 1), gelb, 0.18));
      // Das Schwänzchen.
      k.bei(lage(0, 0.27, -0.27, Math.PI, -0.5), () => k.blatt([[-0.08, 0], [0.08, 0], [0, 0.17]], { ...gelb, linie: 1.1 }));
    } else if (teil === 1) k.bei(lage(0, 0.4, 0.13), () => {
      k.kugel(0.16, Math.max(5, ecken - 2), gelb);
      k.bei(lage(0, -0.05, 0.13), () => k.quader(0.15, 0.05, 0.14, papp(FARBE.terrakotta, 1)));
      for (const s of [-1, 1]) k.bei(lage(s * 0.09, 0.04, 0.14, s * 0.5), () => k.blatt(kreis(0.03, 6), { farbe: FARBE.tinte }));
    });
    else k.bei(amBoden(0, 0, 0), () => k.fleck(FLECK.rund, 0.47, 0.47, FARBE.loch, 0.4, 0.4));
  },
  folie(k, teil, m) {
    const { lang, tief } = m, luft: Anstrich = { farbe: '#a9d5e6', muster: 'papier', linie: 1.6, linienfarbe: BLAU }, e = folienecke(tief), l = lang / 2, t = tief / 2;
    if (teil > 4) {
      k.drehkoerper(m.fein ? [[0.17, 0], [0.13, 0.075], [0, 0.105]] : [[0.17, 0], [0, 0.11]], 6, { farbe: '#f3fbfd', linie: 0 });
      // Darunter, bis sie platzt, der Papierstern. Ein größerer dahinter ist billiger als ein Umriss.
      const stern = (g: number): P2[] => Array.from({ length: 10 }, (_, i): P2 => { const w = (i / 10) * 2 * Math.PI, r = i % 2 ? 0.44 * g : g; return [Math.cos(w) * r, Math.sin(w) * r]; });
      k.bei(amBoden(0, -0.02, 0), () => { k.blatt(stern(0.27), { farbe: BLAU }); k.blatt(stern(0.225), { farbe: '#fffdf6', licht: [0.15, 0.25] }, [], -0.03); });
      return;
    }
    // Jede Ecke ist ein eigenes Stück, damit sie hochschlagen kann. In welchem eine flache Blase liegt, sagt die Falte.
    const sx = teil === 1 || teil === 4 ? 1 : -1, sz = teil < 3 ? 1 : -1, dicke = folienblasen(m), jenseits = (x: number, z: number, rand: number): boolean => Math.abs(x) - l + Math.abs(z) - t > -e + rand;
    k.bei(amBoden(0, 0, 0), () => {
      k.blatt(teil ? [[sx * (l - e), -sz * t], [sx * l, -sz * t], [sx * l, -sz * (t - e)]] : [[-l + e, -t], [l - e, -t], [l, -t + e], [l, t - e], [l - e, t], [-l + e, t], [-l, t - e], [-l, -t + e]], luft);
      const n = Math.round(lang / 0.42), reihen = Math.round(tief / 0.42);
      for (let j = 0; j < reihen; j++) for (let i = 0; i < n - (j % 2); i++) {
        const x = ((i + 0.5 + (j % 2) / 2) / n - 0.5) * lang, z = ((j + 0.5) / reihen - 0.5) * tief;
        if (dicke.some(([a, b]) => Math.hypot(a - x, b - z) < 0.3) || (teil ? !jenseits(x, z, 0.1) || x * sx < 0 || z * sz < 0 : jenseits(x, z, -0.12))) continue;
        k.blatt(verschoben(kreis(0.155, 6), x, -z), { farbe: '#e6f6fb', linie: 0.6, linienfarbe: BLAU }, [], 0.012);
      }
    });
  },
  glocke(k, teil, _m, ecken) {
    if (teil < 5) k.linie([-0.5, 0, 0], [0.5, 0, 0], 4.5, FARBE.terrakotta);
    else k.bei(lage(0, -0.18, 0), () => k.drehkoerper([[0.155, -0.02], [0.12, 0.09], [0.06, 0.18], [0, 0.19]], 6, { ...papp(FARBE.senf, 1.2), licht: [0.2, 0.3] }));
  },
  diele(k, teil, { lang, tief }) {
    if (teil === 1) { k.drehkoerper([[0, -0.2], [0.026, 0], [0.065, 0.004], [0, 0.04]], 5, { farbe: '#5b5f63', linie: 0 }); return; }
    k.bei(amBoden(0, 0.06, 0), () => {
      k.platte(kasten(lang - 0.08, tief - 0.08), 0.07, { farbe: '#efc98d', muster: 'dielen', gross: 1.4, linie: 1.6 }, { farbe: FARBE.holzTief }, { farbe: FARBE.holz, linie: 0 });
      const [nx, , nz] = nagelort(lang, tief);
      for (const [x, y] of [[-nx, -nz], [-nx, nz], [nx, nz], [nx, -nz]] as const) k.blatt(verschoben(kreis(0.045, 6), x, y), { farbe: '#5a4a3a' }, [], 0.004);
      k.zug([[-0.34 * lang, 0.05], [-0.12 * lang, -0.07], [0.06 * lang, 0.06], [0.33 * lang, -0.05]], FARBE.holzTief, 2, 0.008);
    });
  },
  kruemel(k, teil, { lang, tief }, ecken, z) {
    const stueck = (g: number, f: number, i: number): void => k.blatt([[-g, -g * f * 0.6], [g * 0.2, -g], [g, -g * 0.2], [g * 0.7, g * 0.8], [-g * 0.6, g * f]], { farbe: ['#f0b341', '#e0932c', '#f6cf73'][i % 3]!, muster: 'stift', linie: 1.1 });
    if (teil > 1) { stueck(0.13 + (teil % 3) * 0.02, 0.9, teil); return; }
    for (let i = teil; i < (ecken > 6 ? 12 : 8); i += 2) {
      const w = z() * 6.28, r = Math.sqrt(z()) * 0.88;
      k.bei(lage((Math.cos(w) * r * lang) / 2, 0.01 + i * 0.002, (Math.sin(w) * r * tief) / 2, z() * 6.28, -R + (z() - 0.5) * 0.3), () => stueck(0.1 + z() * 0.13, 0.75 + z() * 0.25, i));
    }
  },
  dosen(k, teil, _m, ecken) {
    k.drehkoerper([[0.2, 0], [0.2, 0.5], [0, 0.5]], ecken, papp('#c3cfd2', 1.2), 0.5);
    k.bei(amBoden(0, 0.02, 0), () => k.blatt(kreis(0.195, ecken), { farbe: '#a9b6ba' }));
    k.drehkoerper([[0.206, 0.09], [0.206, 0.41]], ecken, { farbe: BUNT[[2, 0, 1, 3][teil]!]!, muster: 'stift', linie: 0 });
    // Ein Schild: Daran sieht man, dass sie rollt.
    for (const w of [0, Math.PI]) k.bei(lage(Math.sin(w) * 0.212, 0.25, Math.cos(w) * 0.212, w), () => k.blatt(kasten(0.15, 0.2), { farbe: FARBE.creme }));
  },
  klavier(k, teil, { lang, tief }) {
    const b = (lang - 0.24) / TASTEN, t = tief - 0.24;
    if (teil === 0) {
      k.bei(amBoden(0, 0, 0), () => k.blatt(kasten(lang, tief), papp(FARBE.pflaume, 1.5)));
      // Die schwarzen Tasten bleiben oben.
      for (let i = 0; i < TASTEN - 1; i++) if (i % 7 !== 2 && i % 7 !== 6) k.bei(amBoden(tastenort(lang, i) + b / 2, 0.085, -t * 0.21), () => k.blatt(kasten(b * 0.5, t * 0.56), { farbe: FARBE.tinte }));
    } else if (teil <= TASTEN) {
      k.bei(amBoden(0, 0.045, 0), () => k.blatt(kasten(b - 0.03, t), { farbe: '#fffdf6', linie: 1.1 }));
      // Ihre Unterseite ist bunt und leuchtet: Die liegt oben, solange sie gedrückt ist. Sonst steckt sie unter der Matte, wo der freie Blick
      // sie nicht zeigt, wenn er die Taste auflöst.
      k.bei(amBoden(0, -0.03, 0), () => k.blatt(kasten(b - 0.05, t - 0.05), { farbe: TASTENFARBEN[teil - 1]!, licht: [0.6, 0.85] }));
    } else {
      const farbe = [FARBE.pflaume, FARBE.terrakotta, '#4f86a8', FARBE.laub][teil - TASTEN - 1]!, a: Anstrich = { farbe, muster: 'papier', licht: [0.2, 0.35], linie: 1.2 }, kopf = (x: number): void => k.blatt(kreis(0.13, 9).map(([p, q]): P2 => [p * 1.15 + x, q * 0.85 + p * 0.25]), a);
      // Eine Achtel und zwei verbundene.
      if (teil % 2) { kopf(0); k.blatt([[0.1, 0.02], [0.15, 0.02], [0.15, 0.42], [0.32, 0.26], [0.34, 0.36], [0.15, 0.6], [0.1, 0.6]], a, [], 0.004); }
      else { kopf(-0.18); kopf(0.18); k.blatt([[-0.08, 0.02], [-0.03, 0.02], [-0.03, 0.4], [0.28, 0.46], [0.28, 0.02], [0.33, 0.02], [0.33, 0.6], [-0.08, 0.52]], a, [], 0.004); }
    }
  },
  murmeln(k, teil, { nr }) {
    const g = murmelgroesse(nr, teil);
    k.kugel(g, 6, { ...papp(BUNT[teil % 5]!, 1.2), licht: [0.15, 0.25] });
    // Ein heller Streifen: Sonst sähe man nicht, dass sie rollt.
    k.bei(lage(0, 0, 0, teil, 1.1), () => k.drehkoerper([[g * 1.01, -g * 0.16], [g * 1.01, g * 0.16]], 6, { farbe: '#fffdf6', licht: [0.15, 0.25], linie: 0 }));
  },
};
/** Die Garnrollen, zwischen denen die Schnur hängt. */
const garnrollen = (k: Bastler, lang: number, ecken: number): void => { for (const s of [-1, 1]) k.bei(lage(s * (lang / 2 - 0.02), 0, 0), () => k.drehkoerper([[0.17, 0], [0.1, 0.09], [0.1, 0.36], [0.17, 0.38], [0.17, 0.45], [0, 0.45]], Math.max(6, ecken - 2), papp(FARBE.holz, 1.2), 0.5)); };

/** Längs z gelegt wird es gedreht. */
const masse = (k: Krachmacher): { lang: number; tief: number; dreh: number } =>
  k.r > 0 ? { lang: 2 * k.r, tief: 2 * k.r, dreh: k.nr * 1.7 } : k.b >= k.t ? { lang: k.b, tief: k.t, dreh: 0 } : { lang: k.t, tief: k.b, dreh: R };
/** Wie weit längs der Mitte liegt der Punkt? */
const laengs = (k: Krachmacher, { x, z }: Punkt): number => { const { dreh } = masse(k); return (x - k.x) * Math.cos(dreh) - (z - k.z) * Math.sin(dreh); };
/** Eine Taste der Klaviermatte ging hinunter. */
export interface Anschlag { stelle: number; taste: number }
/** Tritt jemand bei `fuss` darauf: wohin alles wegspringt, wo der Fuß längs steht, und wie lang es ist. Ohne `fuss` mitten hinein. */
export function trittAuf(k: Krachmacher, fuss?: Punkt): Tritt & { lang: number } {
  const { lang, dreh } = masse(k), dx = fuss ? fuss.x - k.x : 0, dz = fuss ? fuss.z - k.z : 0, mitten = Math.hypot(dx, dz) < 0.02;
  return { w: mitten ? R : Math.atan2(-dx, -dz) - dreh, x: mitten ? -lang / 4 : laengs(k, fuss!), lang };
}
/** Bis hierhin kann etwas rollen, ohne in einem Möbel oder einer Wand zu verschwinden. */
const platzUm = ({ x, z }: Punkt): number => { const r = inGarage({ x, z }) ? GARAGE : z > INNEN.z1 ? (imHeizraum({ x, z }) ? HEIZRAUM : imBad({ x, z }) ? BAD : TERRARIENRAUM) : INNEN; return Math.min(x - r.x0, r.x1 - x, z - r.z0, r.z1 - z, ...[...MAUERN, ...KARTONWAENDE, ...RUMPF, ...MOEBEL.filter((m) => fusshoehe(m) < 1)].map((m) => Math.hypot(Math.max(0, Math.abs(x - m.x) - m.b / 2), Math.max(0, Math.abs(z - m.z) - m.t / 2)))); };

interface Stueck {
  /** In der Garage in den Maßen ihres Plans, und dorthin bringt `hin`, was aus den Regeln kommt. */
  k: Krachmacher; hin: <P extends Punkt>(p: P) => P; wo: Matrix4; ruhe: readonly Matrix4[]; teile: Bone[]; seit: number; tritt: Tritt;
  /** Alles außer der Klaviermatte. */
  szene: { lege: Szene['lege']; dauer: number } | null;
  /** Seit dem letzten Beben, und wie stark es hier war. */
  bebt: number; kraft: number;
  /** Nur die Klaviermatte: ihre Tasten und die Noten, die daraus aufsteigen. */
  klavier: { tasten: Klaviatur; noten: Bone[] } | null;
}

export class Krachzeug {
  private readonly liste: Stueck[];

  /** `sanft`: Im Gerät ist „weniger Bewegung“ eingestellt. Dann zuckt nur, was klingt. */
  constructor(h: Haus, z: Zufall, fein: boolean, private readonly sanft = false) {
    const ecken = fein ? 9 : 6;
    this.liste = KRACHMACHER.map((dort) => {
      const { k, fest, boden, da: m } = platzFuer(h, dort), { lang, tief, dreh } = masse(m), mass: Mass = { nr: m.nr, lang, tief, platz: platzUm(dort), fein }, s = m.art === 'klavier' ? null : szene(m.art, mass), ruhe = s?.ruhe ?? klavierruhe(lang), wo = lage(m.x, 0, m.z, dreh);
      const teil = (i: number): Bone => { const b = k.gelenk(i ? `krach-${m.nr}-${i}` : `krach-${m.nr}`); k.an(b, () => k.stueck(() => { if (m.art === 'folie' && i > 0 && i < 5) k.bei(ruhe[i]!.clone().invert().multiply(ruhe[0]!), () => BAU.folie(k, i, mass, ecken, z)); else BAU[m.art](k, i, mass, ecken, z); })); return b; };
      const teile = ruhe.map((_, i) => teil(i)), klavier = m.art === 'klavier' ? { tasten: new Klaviatur(lang, !sanft), noten: Array.from({ length: NOTEN }, (_, i) => teil(teile.length + i)) } : null;
      if (m.art === 'glocke') k.an(fest, () => k.bei(wo, () => garnrollen(k, lang, ecken)));
      if (m.art === 'dosen') k.an(boden, () => k.bei(amBoden(m.x, 0.036, m.z), () => k.fleck(FLECK.rund, m.r + 0.12, m.r + 0.12, FARBE.loch, 0.4, 0.4)));
      // Die Schnur um die Murmeln: An ihr prallen sie ab, und bis hierhin klappert es.
      if (m.art === 'murmeln') k.an(boden, () => k.bei(amBoden(m.x, 0.04, m.z), () => k.zug(kreis(RINGWEIT, fein ? 20 : 11), '#4f86a8', 4.5, 0, true)));
      return { k: m, hin: m === dort ? (p) => p : ortImPlan, wo, ruhe, szene: s && m.art !== 'klavier' ? { lege: s.lege, dauer: DAUER[m.art] } : null, teile, seit: Infinity, tritt: { w: R, x: 0 }, bebt: Infinity, kraft: 0, klavier };
    });
    for (const s of this.liste) this.stelle(s);
  }

  /** Eben ist jemand darauf getreten (Ereignis `krach`), und zwar bei `fuss`: Von dort springt alles weg. Die Klaviermatte wartet nicht darauf, sie sieht die Füße selbst. */
  macht(nr: number, fuss?: Punkt): void {
    const s = this.liste[nr];
    if (!s?.szene) return;
    s.tritt = trittAuf(s.k, fuss && s.hin(fuss));
    if (this.sanft) { s.bebt = 0; s.kraft = 0.6; return; }
    s.seit = 0; s.bebt = Infinity;
  }
  /** Je Bild: Hier stehen gerade Füße, alle, die man sieht. Liefert, welche Tasten der Klaviermatten eben hinuntergingen. Wo es klingt, ist dasselbe wie im Kern. */
  betritt(fuesse: readonly Punkt3[]): Anschlag[] {
    return this.liste.flatMap(({ k, hin, klavier }) => {
      if (!klavier) return [];
      const da = fuesse.map(hin).filter((f) => f.y > -0.5 && f.y < KRACHARTEN[k.art].hoch && aufKrach(k, f.x, f.z, MENSCH.radius * 0.5));
      return klavier.tasten.betritt(da.map((f) => laengs(k, f))).map((taste) => ({ stelle: k.nr, taste }));
    });
  }
  /** Der Boden bebt: Was in `weit` Metern liegt, klappert, das Nächste am stärksten. Was gerade ohnehin fliegt, stört das nicht. */
  bebe(ort: Punkt, weit: number, kraft: number): void {
    for (const s of this.liste) {
      const { x, z } = s.hin(ort), nah = kraft * (1 - Math.hypot(s.k.x - x, s.k.z - z) / weit);
      if (nah > 0.05 && s.seit === Infinity) { s.bebt = 0; s.kraft = this.sanft ? nah * 0.3 : nah; }
    }
  }
  neu(): void { for (const s of this.liste) { s.seit = s.bebt = Infinity; s.klavier?.tasten.neu(); this.stelle(s); } }
  *bereiche(): Generator<readonly [Bone, Saeule]> {
    for (const { k, teile, klavier } of this.liste) { const { weit, oben } = RAGT[k.art]; for (const b of [...teile, ...(klavier?.noten ?? [])]) yield [b, { x: k.x, z: k.z, weit: (k.r || Math.hypot(k.b, k.t) / 2) + weit, oben }]; }
  }
  /** Was es nur unterwegs gibt: fliegende Krümel und Noten. */
  *verborgen(): Generator<Bone> { for (const { teile, klavier } of this.liste) for (const b of [...teile, ...(klavier?.noten ?? [])]) if (istWeg(b)) yield b; }
  /** Liefert, ob etwas dazukam oder wegfiel. */
  aktualisieren(dt: number): boolean {
    let neu = false;
    for (const s of this.liste) {
      if (s.seit === Infinity && s.bebt === Infinity && (s.klavier?.tasten.ruht ?? true)) continue;
      if ((s.seit += dt) >= (s.szene?.dauer ?? 0)) s.seit = Infinity;
      if ((s.bebt += dt) >= BEBT) s.bebt = Infinity;
      s.klavier?.tasten.aktualisieren(dt);
      if (this.stelle(s)) neu = true;
    }
    return neu;
  }

  private readonly m = new Matrix4();
  private stelle({ k, wo, ruhe, szene: s, teile, seit, tritt, bebt: seitBeben, kraft, klavier }: Stueck): boolean {
    let neu = false;
    const setze = (b: Bone, lage: Matrix4): void => { const war = istWeg(b); b.matrix.multiplyMatrices(wo, lage); if (istWeg(b) !== war) neu = true; };
    // Eine Taste, auf der jemand steht, hüpft auch bei einem Beben nicht.
    const spielt = (i: number): boolean => klavier !== null && i > 0 && klavier.tasten.seit[i - 1]! < Infinity;
    teile.forEach((b, i) => setze(b, spielt(i) ? tastenlage(ruhe[i]!, klavier!.tasten.unten[i - 1]!, klavier!.tasten.seit[i - 1]!) : s && seit < Infinity ? s.lege(seit, i, tritt) : seitBeben < Infinity && i >= STARR[k.art] ? bebt(ruhe[i]!, seitBeben, i, kraft, k.art === 'glocke' ? 0 : 0.13) : ruhe[i]!));
    klavier?.noten.forEach((b, i) => { const { taste, seit: um } = klavier.tasten.noten[i]!; setze(b, note(um, taste, i, k.b >= k.t ? k.b : k.t)); });
    return neu;
  }
}
