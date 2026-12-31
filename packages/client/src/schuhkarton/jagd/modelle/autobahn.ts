/**
 * Die Strecke für den Flitzer vor der Haustür, so gezeichnet, dass man sie auf den ersten Blick für eine hält: angemalte Kiesel wie an einer Rennbahn, Reifenspuren auf der Erde, ein Start im
 * Karo und am Ende eine Schranke im Zaun. An der Gabelung davor zeigt ein grünes Schild den Weg zu Fuß nach links, ein gelbes die Autos nach rechts.
 *
 * Wo alles steht und wie hoch es ist, sagt der Kern (jagd/autostrecke.ts). Zufall kommt hier aus eigenen Würfeln, sonst rückte im übrigen Garten jedes Blatt woandershin.
 */
import type { Bone } from 'three';
import { Matrix4 } from 'three';

import { ANLAUF, AUTOTOR, FAHRBREIT, FAHRLINIE, HUETCHEN, KIESEL, KIESELREIHEN, PFUETZE, SCHANZE } from '@brauweg/schuhkarton-kern/jagd/autostrecke';
import type { Hindernis } from '@brauweg/schuhkarton-kern/jagd/grund';
import type { Punkt } from '@brauweg/schuhkarton-kern/jagd/typen';
import { FLITZER } from '@brauweg/schuhkarton-kern/jagd/werte';

import { amBoden, FARBE, FLECK, klemme, lage, wuerfel, type Anstrich, type Bastler, type P2, type Saeule } from '../../modelle/stil-haus';
import { HOLZ, kasten, kreis, type Haus } from './formen';
import { autoschild, wegschild } from './schilder';

const R = Math.PI / 2, ROT = '#c8452f', GELB = '#f2b632', GRUEN = ['#7fae66', '#6f9f63', '#8dbb78'] as const;
/**
 * So hoch liegt, was flach am Boden ist, jedes ein gutes Stück über dem Nächsten: die Wiese bei −0,04, darüber Gras bei −0,016.
 * `erde` die Bahn, `spur` Reifenspuren und Karo, `rand` und `wasser` die Pfütze, `welle` darauf.
 */
const HOCH = { erde: -0.026, spur: -0.012, rand: 0.002, wasser: 0.016, welle: 0.028, brett: 0.05 } as const;

// ---------------------------------------------------------------- Der Boden

/** Die Mitte der Bahn als weiche Kurve, alle `weit` Meter ein Punkt; `quer` zeigt nach rechts. */
function kurve(weit: number): (Punkt & { quer: P2 })[] {
  const p = FAHRLINIE, aus: Punkt[] = [];
  for (let i = 0; i < p.length - 1; i++) {
    const [a, b, c, d] = [p[Math.max(0, i - 1)]!, p[i]!, p[i + 1]!, p[Math.min(p.length - 1, i + 2)]!], n = Math.max(1, Math.round(Math.hypot(c.x - b.x, c.z - b.z) / weit));
    const bei = (u: number, w: 'x' | 'z'): number => 0.5 * (2 * b[w] + (c[w] - a[w]) * u + (2 * a[w] - 5 * b[w] + 4 * c[w] - d[w]) * u * u + (3 * b[w] - a[w] - 3 * c[w] + d[w]) * u ** 3);
    for (let j = 0; j < n; j++) aus.push({ x: bei(j / n, 'x'), z: bei(j / n, 'z') });
  }
  aus.push(p[p.length - 1]!);
  return aus.map((q, i) => { const a = aus[Math.max(0, i - 1)]!, b = aus[Math.min(aus.length - 1, i + 1)]!, l = Math.hypot(b.x - a.x, b.z - a.z) || 1; return { ...q, quer: [-(b.z - a.z) / l, (b.x - a.x) / l] as P2 }; });
}
/** Ein Stück neben der Mitte, schon in der Zeichenebene von `amBoden`, die nach hinten zählt. */
const daneben = (q: Punkt & { quer: P2 }, weit: number): P2 => [q.x + q.quer[0] * weit, -(q.z + q.quer[1] * weit)];

/** Erde, Reifenspuren, der Start im Karo, die flachen Bretter vor der Schanze und die Pfütze dahinter. */
export function bahnboden(k: Bastler, fein: boolean): void {
  const z = wuerfel(191), q = kurve(fein ? 0.9 : 1.2), halb = FAHRBREIT + 0.05;
  k.bei(amBoden(0, 0, 0), () => {
    // Am Rand ausgefranst, denn dort wächst sie zu.
    const rand = (s: number): P2[] => q.map((p, i) => daneben(p, s * (halb + (i && i < q.length - 1 ? (z() - 0.5) * 0.22 : 0))));
    k.blatt([...rand(1), ...rand(-1).reverse()], { farbe: '#cfae7d', muster: 'stift', gross: 3, linie: 1.1, linienfarbe: '#a98a5d' }, [], HOCH.erde);
    for (const s of [-1, 1]) for (let i = 1; i < q.length - 1; i++) {
      const [a, b] = [q[i]!, q[i + 1]!].map((p) => daneben(p, s * 0.36)) as [P2, P2];
      k.zug([a, b], '#8d6d47', fein ? 9 : 7, HOCH.spur);
      // Das Profil: kurze Kerben quer in der Spur.
      if (fein && i % 2) { const [c, d] = [0.27, 0.45].map((w) => daneben(q[i]!, s * w)) as [P2, P2]; k.zug([c, d], '#6f5335', 2, HOCH.spur + 0.004); }
    }
    // Vor jeder Kurve zeigt ein Pfeil in der Erde weiter: Von dort unten sieht man nicht um die Ecke.
    for (const anteil of [0.26, 0.44, 0.62]) {
      const i = Math.round(anteil * (q.length - 1)), p = q[i]!, vor: P2 = [p.quer[1], -p.quer[0]], wo = (u: number, v: number): P2 => [p.x + p.quer[0] * v + vor[0] * u, -(p.z + p.quer[1] * v + vor[1] * u)];
      for (const u of [-0.28, 0.12]) k.zug([wo(u, -0.24), wo(u + 0.26, 0), wo(u, 0.24)], FARBE.creme, 8, HOCH.spur + 0.012);
    }
  });
  karo(k, FAHRLINIE[2]!, -0.35, HOCH.spur + 0.004);
  k.bei(amBoden(ANLAUF.x, 0, ANLAUF.z), () => {
    for (let i = 0; i < 5; i++) k.bei(lage(-ANLAUF.b / 2 + ((i + 0.5) * ANLAUF.b) / 5, 0, 0, 0, 0, (z() - 0.5) * 0.06), () => k.blatt(kasten(ANLAUF.b / 5 - 0.03, ANLAUF.t), { farbe: i % 2 ? '#d9a566' : '#c98f5a', muster: 'dielen', linie: 1.3 }, [], HOCH.brett - 0.02));
  });
  const { b, t } = PFUETZE, teich = (g: number): P2[] => Array.from({ length: fein ? 22 : 14 }, (_, i): P2 => { const w = (i / (fein ? 22 : 14)) * Math.PI * 2, r = 0.94 + Math.sin(w * 3 + 1) * 0.05 + Math.sin(w * 5) * 0.03; return [Math.sign(Math.cos(w)) * Math.abs(Math.cos(w)) ** 0.7 * (b / 2) * g * r, Math.sign(Math.sin(w)) * Math.abs(Math.sin(w)) ** 0.7 * (t / 2) * g * r]; });
  k.bei(amBoden(PFUETZE.x, 0, PFUETZE.z), () => {
    k.blatt(teich(1.06), { farbe: '#8a6a48', muster: 'stift', gross: 2, linie: 1.2, linienfarbe: '#5e4630' }, [], HOCH.rand);
    k.blatt(teich(0.92), { farbe: '#8cc4d8', muster: 'papier', gross: 2, linie: 1.3, linienfarbe: '#4f8fb0' }, [], HOCH.wasser);
    for (const [x, y, g] of [[-0.45, 0.4, 1], [0.35, 0.05, 1.3], [-0.2, -0.5, 0.9], [0.5, 0.62, 0.7]] as const) k.zug([[x - 0.3 * g, y], [x - 0.1 * g, y + 0.07], [x + 0.1 * g, y], [x + 0.3 * g, y + 0.07]], '#ffffff', 2, HOCH.welle);
  });
}
/** Zwei Reihen Karo quer über die Bahn. */
function karo(k: Bastler, { x, z }: Punkt, dreh: number, y: number): void {
  const n = 6, b = (2 * FAHRBREIT) / n;
  // Die hellen Felder liegen über einem dunklen Streifen: halb so viele Blätter.
  k.bei(amBoden(x, y, z, dreh), () => {
    k.blatt(kasten(2 * b, n * b), { farbe: FARBE.tinte, linie: 1 });
    for (let i = 0; i < n; i++) k.blatt(kasten(b, b).map(([u, v]): P2 => [u + (i % 2 ? b : -b) / 2, v + (i - (n - 1) / 2) * b]), { farbe: FARBE.creme }, [], 0.01);
  });
}

// ---------------------------------------------------------------- Woran man stößt

/** Eine Reihe Kiesel, abwechselnd rot und weiß angemalt. Wo eine Reihe an die nächste stößt, liegen sie dicht. */
function kiesel(k: Bastler, lang: number, tief: number, fein: boolean, z: () => number): void {
  const n = Math.max(2, Math.round(lang / (fein ? 0.55 : 0.68))), l = lang / n;
  for (let i = 0; i < n; i++) {
    const hoch = KIESEL.hoch * (0.86 + z() * 0.2), stein: Anstrich = { farbe: i % 2 ? '#d4583f' : '#f4ead2', muster: 'stift', gross: 1.4, linie: 1.2 };
    k.bei(lage(-lang / 2 + (i + 0.5) * l, 0, (z() - 0.5) * 0.05, (z() - 0.5) * 0.5).multiply(new Matrix4().makeScale(l * 0.55, hoch, tief * 0.58)), () => k.drehkoerper([[0.98, 0], [0.84, 0.66], [0, 1]], 5, stein, 0.2));
  }
}
/** Ein Hütchen: ein Fuß, der Kegel und zwei helle Ringe darum. */
function huetchen(k: Bastler, ecken: number): void {
  const { radius: r, hoch } = HUETCHEN, orange: Anstrich = { farbe: '#e2702f', muster: 'stift', linie: 1.4 }, bei = (y: number): number => (r * 0.72 * (hoch + 0.05 - y)) / hoch;
  k.quader(r * 1.9, 0.06, r * 1.9, orange);
  k.drehkoerper([[bei(0.06), 0.06], [bei(hoch - 0.02), hoch - 0.02], [0, hoch]], ecken, orange, 0.2);
  for (const [a, b] of [[0.2, 0.31], [0.4, 0.48]] as const) k.drehkoerper([[bei(a) + 0.012, a], [bei(b) + 0.012, b]], ecken, { farbe: FARBE.creme, linie: 0 }, -1);
}
/** Ein Ast quer über der Bahn, längs x: ein wenig krumm, mit Zweigen und ein paar Blättern daran. */
function ast(k: Bastler, lang: number, hoch: number, fein: boolean, z: () => number): void {
  const r = hoch * 0.62, rinde: Anstrich = { farbe: '#94683f', muster: 'dielen', linie: 1.3 }, n = 4;
  k.schlauch(Array.from({ length: n }, (_, i): [number, number, number] => [-lang / 2 + (i / (n - 1)) * lang, hoch - r, (z() - 0.5) * 0.16]), (t) => r * (1 - t * 0.3), 5, rinde);
  for (const s of [-1, 1]) {
    const x = s * lang * (0.18 + z() * 0.16);
    k.schlauch([[x, hoch - r, 0], [x + 0.2, hoch * 0.8, s * 0.2], [x + 0.34, hoch * 1.3, s * 0.36]], (t) => 0.035 * (1 - t * 0.5), 3, { ...rinde, linie: 1 });
    k.bei(lage(x + 0.34, hoch * 1.2, s * 0.36, s * 0.7, -1.1), () => k.blatt([[0, 0], [0.1, 0.12], [0, 0.32], [-0.1, 0.12]], { farbe: GRUEN[s > 0 ? 1 : 2]!, linie: 0.9 }));
  }
}
/** Die Schanze: ein breites Brett, das hinten auf zwei Holzklötzen liegt, mit Pfeilen darauf. Für die Regeln sind es Stufen, im Bild ist es glatt. */
function schanze(k: Bastler, ecken: number): void {
  const { x0, x1, breit, hoch } = SCHANZE, lang = Math.hypot(x1 - x0, hoch), neigt = Math.atan2(hoch, x1 - x0), dick = 0.09, brett: Anstrich = { farbe: '#e0ad6c', muster: 'dielen', linie: 1.5 };
  k.bei(lage((x0 + x1) / 2, 0, SCHANZE.z), () => {
    k.bei(lage(0, hoch / 2 - dick / 2 - 0.01, 0, 0, 0, neigt), () => {
      k.bei(lage(0, -dick / 2, 0), () => k.quader(lang, dick, breit, brett));
      k.bei(amBoden(0, dick / 2 + 0.012, 0), () => {
        for (const u of [-0.72, -0.1, 0.52]) k.blatt([[u, -0.62], [u + 0.34, 0], [u, 0.62], [u + 0.24, 0.62], [u + 0.58, 0], [u + 0.24, -0.62]] as P2[], { farbe: ROT, muster: 'stift', linie: 1.2 });
      });
      // An den Kanten rot und weiß: Danach kommt nichts mehr.
      for (const s of [-1, 1]) k.bei(lage(0, 0.012 - dick / 2, s * (breit / 2 + 0.03)), () => k.quader(lang, dick + 0.05, 0.05, { farbe: GELB, muster: 'stift', linie: 1.2 }));
    });
    // Liegende Klötze quer darunter, das Hirnholz schaut an beiden Seiten heraus.
    for (const [x, r] of [[0.78, 0.26], [-0.02, 0.125]] as const) k.bei(lage(x, r, -breit / 2 - 0.12, 0, R), () => k.drehkoerper([[0, 0], [r, 0], [r, breit + 0.24], [0, breit + 0.24]], ecken, { ...HOLZ, linie: 1.3 }));
    for (const s of [-1, 1]) k.bei(lage(0.78, 0.26, s * (breit / 2 + 0.13), s > 0 ? 0 : Math.PI), () => { k.blatt(kreis(0.2, 10), { farbe: '#e8c793', linie: 1 }); k.bogen(0, 0, 0.1, FARBE.holzTief, 1.4, 0, 6.3, 8); });
  });
}

/** Zeichnet, was von HINDERNISSE zur Strecke gehört. `false`: Das hier gehört nicht dazu. */
export function streckenstueck(k: Bastler, h: Hindernis, fein: boolean): boolean {
  const laengs = h.b >= h.t, lang = laengs ? h.b : h.t, tief = laengs ? h.t : h.b, ecken = fein ? 10 : 7, z = wuerfel(Math.round(Math.abs(h.x * 53 + h.z * 17)) + 7);
  const schatten = (b: number, t: number, form: number = FLECK.kante): void => k.bei(amBoden(h.x, 0.012, h.z, laengs ? 0 : R), () => k.fleck(form, b, t, FARBE.loch, 0.3, 0.3));
  switch (h.art) {
    case 'kiesel': {
      schatten(lang / 2 + 0.1, tief / 2 + 0.22);
      // In Stücken, damit eines allein durchscheinend wird, wenn es im Weg ist.
      const n = Math.max(1, Math.round(lang / 3.2));
      k.bei(lage(h.x, 0, h.z, laengs ? 0 : R), () => { for (let i = 0; i < n; i++) k.bei(lage(-lang / 2 + ((i + 0.5) * lang) / n, 0, 0), () => k.stueck(() => kiesel(k, lang / n, tief, fein, z))); });
      return true;
    }
    case 'huetchen': schatten(0.44, 0.44, FLECK.rund); k.bei(lage(h.x, 0, h.z, z() * 1.5), () => k.stueck(() => huetchen(k, ecken))); return true;
    case 'ast': schatten(lang / 2, tief / 2 + 0.12); k.bei(lage(h.x, 0, h.z, laengs ? 0 : R), () => k.stueck(() => ast(k, lang, h.y, fein, z))); return true;
    case 'schanze':
      // Gezeichnet wird sie einmal, mit der höchsten Stufe.
      if (h.y >= SCHANZE.hoch - 1e-6) { k.bei(amBoden((SCHANZE.x0 + SCHANZE.x1) / 2 + 0.2, 0.012, SCHANZE.z), () => k.fleck(FLECK.kante, 1, SCHANZE.breit / 2 + 0.25, FARBE.loch, 0.34, 0.34)); k.stueck(() => schanze(k, ecken)); }
      return true;
    default: return false;
  }
}

// ---------------------------------------------------------------- Schilder und Schranke

/** An der Gabelung vor der Haustür, hinter den Kieseln, wo niemand läuft und niemand fährt: links zu Fuß, rechts im Auto. */
export function gabelung(k: Bastler): void {
  const z = KIESELREIHEN[0]!.z - 0.34, pfahl = (x: number): void => k.bei(lage(x, 0, z), () => k.quader(0.14, 0.72, 0.14, { ...HOLZ, linie: 1.2 }));
  for (const x of [48.75, 51.45]) pfahl(x);
  // Niedrig: Gleich nach der Klappe steht oben im Bild der Hinweis, und darunter soll man sie noch sehen.
  wegschild(k, 48.75, 0.52, z + 0.12, 0, 1.3, FARBE.laub, -1);
  autoschild(k, 51.45, 0.52, z + 0.12, 0, 1.3, 1);
}

/** Sie senkt sich schneller, als sie hochgeht (s). */
const SENKT = 0.7;
/**
 * Die Schranke am Ende. Steht ein Auto davor, geht sie langsam hoch, genau so lange, wie es die Regeln verlangen (FLITZER.schranke): Wer oben ist, ist frei. Dabei
 * schaltet die Ampel daneben von Rot auf Grün.
 */
export class Autoschranke {
  private readonly balken: Bone;
  private readonly gruen: Bone;
  private readonly rot: Bone;
  private auf = 0;
  private ziel = 0;

  constructor({ garten: { k, fest } }: Haus) {
    const x = (AUTOTOR.von + AUTOTOR.bis) / 2, breit = AUTOTOR.bis - AUTOTOR.von, pfosten: Anstrich = { farbe: GELB, muster: 'tischholz', linie: 1.5 };
    this.balken = k.gelenk('autoschranke');
    [this.rot, this.gruen] = [k.gelenk('ampel-rot'), k.gelenk('ampel-gruen')];
    k.bei(lage(x, 0, AUTOTOR.bei), () => {
      k.an(fest, () => {
        for (const s of [-1, 1]) k.bei(lage(s * (breit / 2 + 0.22), 0, 0), () => k.stueck(() => {
          k.quader(0.4, 3, 0.4, pfosten);
          k.bei(lage(0, 3.2, 0), () => k.kugel(0.28, 9, { farbe: ROT, muster: 'stift' }));
          for (const y of [0.5, 1.7]) k.bei(lage(0, y, 0), () => k.quader(0.43, 0.3, 0.43, { farbe: FARBE.tinte, linie: 0 }));
        }));
        k.bei(lage(0, 2.6, 0), () => k.quader(breit + 0.1, 0.2, 0.26, pfosten));
        // Die Ampel hängt am rechten Pfosten.
        k.bei(lage(breit / 2 + 0.22, 1.98, 0.3), () => k.quader(0.3, 0.62, 0.16, { farbe: '#4c4653', linie: 1.3 }));
        // Worin sich der Balken dreht, mit dem Gewicht am kurzen Ende.
        k.bei(lage(-breit / 2 - 0.22, 0.72, 0.31), () => k.quader(0.34, 0.44, 0.2, { farbe: '#c3cfd2', muster: 'stift', linie: 1.3 }));
      });
      autoschild(k, 0, 2.86, 0, 0, 1.45, 0);
    });
    const lang = breit - 0.06, n = 6;
    // Von der Angel aus nach rechts.
    k.an(this.balken, () => k.stueck(() => {
      for (let i = 0; i < n; i++) k.bei(lage(0.2 + ((i + 0.5) * lang) / n, -0.09, 0), () => k.quader(lang / n, 0.18, 0.12, { farbe: i % 2 ? '#f4ead2' : ROT, muster: 'stift', linie: 1.3 }));
      k.bei(lage(-0.3, -0.16, 0), () => k.quader(0.34, 0.32, 0.18, { farbe: '#4c4653', linie: 1.3 }));
    }));
    for (const [b, farbe] of [[this.rot, '#ff5a3c'], [this.gruen, '#8fe04a']] as const) k.an(b, () => k.kugel(0.1, 8, { farbe, linie: 1.2, licht: [0.9, 1] }));
    this.stelle();
  }
  *bereiche(): Generator<readonly [Bone, Saeule]> { for (const b of [this.balken, this.rot, this.gruen]) yield [b, { x: (AUTOTOR.von + AUTOTOR.bis) / 2, z: AUTOTOR.bei, weit: 3, oben: 4.2 }]; }
  /** Wie weit sie offen ist, 0 bis 1. */
  get offen(): number { return this.auf; }
  /** `gleich`: ohne dass man sie sich bewegen sieht, für den Anfang eines Films. */
  setze(autoDavor: boolean, gleich = false): void {
    this.ziel = autoDavor ? 1 : 0;
    if (gleich && this.auf !== this.ziel) { this.auf = this.ziel; this.stelle(); }
  }
  neu(): void { this.auf = this.ziel = 0; this.stelle(); }
  aktualisieren(dt: number): void {
    if (this.auf === this.ziel) return;
    this.auf += klemme(this.ziel - this.auf, -dt / SENKT, dt / FLITZER.schranke);
    if (Math.abs(this.auf - this.ziel) < 1e-6) this.auf = this.ziel;
    this.stelle();
  }
  private stelle(): void {
    const x = AUTOTOR.von - 0.22, a = this.auf, w = a * a * (3 - 2 * a) * 1.42, lampe = (an: boolean): number => (an ? 1 : 0.55), ampel = (b: Bone, y: number, an: boolean): void => { b.matrix.copy(lage(AUTOTOR.bis + 0.22, y, AUTOTOR.bei + 0.4)).multiply(new Matrix4().makeScale(lampe(an), lampe(an), lampe(an) * 0.6)); };
    this.balken.matrix.copy(lage(x, 0.95, AUTOTOR.bei + 0.5, 0, 0, w));
    ampel(this.rot, 2.44, a < 0.92);
    ampel(this.gruen, 2.16, a >= 0.92);
  }
}
