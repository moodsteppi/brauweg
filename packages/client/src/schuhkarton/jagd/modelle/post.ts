/**
 * Post in der Haustür: Im rechten Flügel sitzt ein Schlitz aus Messing. Kommt welche, klappert er, dann rutschen die Briefe einzeln hindurch, segeln auf die Matte und
 * bleiben gegeneinandergelehnt liegen. Von da an ist der Stapel ein Ding wie jedes andere (dinge.ts); gebaut wird er aus denselben Briefen in derselben Lage.
 *
 * Wann was fällt, steht im Kern (jagd/briefschlitz.ts). Steckte ein Werkzeug darin, liegt unter ihm sein dicker Umschlag, schon aufgerissen.
 */
import { Matrix4, Quaternion, Vector3, type Bone } from 'three';

import type { Dingmass } from '@brauweg/schuhkarton-kern/jagd/arena';
import { BRIEFSCHLITZ, FUNDPLATZ, FUSSMATTE, POST, POSTPLAETZE } from '@brauweg/schuhkarton-kern/jagd/briefschlitz';
import type { PostSicht } from '@brauweg/schuhkarton-kern/jagd/typen';

import { amBoden, FARBE, FLECK, klemme, lage, type Anstrich, type Bastler, type P2, type Saeule } from '../../modelle/stil-haus';
import { kasten, kreis, SCHNITT, type Haus, type Zufall } from './formen';

const R = Math.PI / 2, MESSING: Anstrich = { farbe: '#dba63c', muster: 'stift', linie: 1.3 }, KRITZEL = '#4a5a7a', STEMPEL = '#3b4a78';

// ---------------------------------------------------------------- Ein Brief

type Briefart = 'brief' | 'luftpost' | 'karte';
interface Brief { b: number; h: number; farbe: string; art: Briefart; marke: 'kopf' | 'untertasse' | 'planet' }
const BRIEFE: readonly Brief[] = [
  { b: 2.2, h: 1.45, farbe: '#d9b88a', art: 'brief', marke: 'planet' },
  { b: 2.2, h: 1.42, farbe: '#e7bdb0', art: 'brief', marke: 'untertasse' },
  { b: 2.2, h: 1.42, farbe: '#f7f1e0', art: 'luftpost', marke: 'kopf' },
  { b: 2.1, h: 1.35, farbe: '#cddfe6', art: 'brief', marke: 'kopf' },
  { b: 1.3, h: 0.95, farbe: '#fbf3df', art: 'karte', marke: 'planet' },
  { b: 1.3, h: 0.95, farbe: '#f0dca8', art: 'brief', marke: 'untertasse' },
];
/** Wie sie am Ende liegen, um die Mitte des Stapels: einer flach, zwei als Zelt darüber, einer quer obenauf, eine Karte darauf und ein kleiner vor dem rechten Ende. Links geht es hinein. */
export const STAPELLAGE: readonly Matrix4[] = [
  lage(-0.05, 0.05, 0.03, 0.1, -R), lage(-0.08, 0.66, -0.5, Math.PI + 0.06, -0.5), lage(0.06, 0.66, 0.5, -0.07, -0.5),
  lage(0.04, 1.32, -0.02, 0.17, -R + 0.03), lage(-0.42, 1.38, 0.08, -0.42, -R + 0.03), lage(1.12, 0.5, 0.06, R + 0.1, -0.2),
];

/** Eine Marke mit gezahntem Rand, darauf ein Kopf mit großen Augen, eine Untertasse oder ein Ringplanet. */
function marke(k: Bastler, was: Brief['marke'], g: number): void {
  const b = 0.42 * g, h = 0.5 * g, n = 5, rand: P2[] = [];
  for (const [x0, y0, x1, y1] of [[-b, -h, b, -h], [b, -h, b, h], [b, h, -b, h], [-b, h, -b, -h]] as const) for (let i = 0; i < 2 * n; i++) { const q = i / (2 * n), ein = i % 2 ? 0.88 : 1; rand.push([(x0 + (x1 - x0) * q) * 0.5 * (y0 === y1 ? 1 : ein), (y0 + (y1 - y0) * q) * 0.5 * (y0 === y1 ? ein : 1)]); }
  k.blatt(rand, { farbe: FARBE.weiss, linie: 0.9 });
  k.blatt(kasten(b * 0.74, h * 0.76), { farbe: { kopf: '#5c4a8a', untertasse: '#e08a5a', planet: '#3f7f8f' }[was], muster: 'stift', linie: 0.7 }, [], 0.004);
  k.bei(lage(0, 0, 0.008), () => {
    if (was === 'kopf') {
      k.blatt(([[0, -0.36], [0.2, -0.14], [0.32, 0.12], [0.2, 0.34], [-0.2, 0.34], [-0.32, 0.12], [-0.2, -0.14]] as const).map(([x, y]): P2 => [x * b, y * h * 0.86]), { farbe: '#9ccf7a', linie: 0.8 });
      for (const s of [-1, 1]) k.bei(lage(s * 0.13 * b, 0.05 * h, 0.004, 0, 0, s * 0.5), () => k.blatt(kreis(1, 8).map(([x, y]): P2 => [x * 0.07 * b, y * 0.12 * h]), { farbe: FARBE.tinte }));
    } else if (was === 'untertasse') {
      k.blatt(kreis(1, 9).map(([x, y]): P2 => [x * 0.16 * b, y * 0.15 * h + 0.08 * h]), { farbe: '#cfe6ee', linie: 0.7 });
      k.blatt(kreis(1, 11).map(([x, y]): P2 => [x * 0.31 * b, y * 0.1 * h]), { farbe: '#aebcbf', linie: 0.8 }, [], 0.003);
      for (const s of [-1, 0, 1]) k.zug([[s * 0.1 * b, -0.12 * h], [s * 0.16 * b, -0.26 * h]], FARBE.creme, 1.6, 0.004);
    } else {
      k.blatt(kreis(0.17 * b, 10), { farbe: '#f0c36a', linie: 0.8 });
      k.zug(kreis(1, 12).map(([x, y]): P2 => [x * 0.31 * b, y * 0.08 * h + x * 0.06 * h]), FARBE.creme, 1.8, 0.004, true);
    }
  });
}
/** Zwei Ringe, in der Mitte ein Stern, und daneben die Wellen, die über die Marke laufen. */
function stempel(k: Bastler, r: number): void {
  k.bogen(0, 0, r, STEMPEL, 2, 0, Math.PI * 2, 14); k.bogen(0, 0, r * 0.66, STEMPEL, 1.4, 0, Math.PI * 2, 12);
  for (let i = 0; i < 3; i++) { const w = (i / 3) * Math.PI; k.zug([[-Math.cos(w) * r * 0.4, -Math.sin(w) * r * 0.4], [Math.cos(w) * r * 0.4, Math.sin(w) * r * 0.4]], STEMPEL, 1.4, 0.006); }
  for (let i = -1; i <= 1; i++) k.zug(Array.from({ length: 7 }, (_, j): P2 => [r * 1.12 + j * r * 0.36, i * r * 0.42 + (j % 2 ? 0.1 : -0.1) * r]), STEMPEL, 1.7, 0.006);
}
/** Ein Brief in seiner eigenen Ebene, Mitte bei (0, 0), die Anschrift nach +z. */
export function brief(k: Bastler, nr: number): void {
  const { b, h, farbe, art, marke: bild } = BRIEFE[nr % BRIEFE.length]!, papier: Anstrich = { farbe, muster: 'papier', linie: 1.4 }, g = h / 1.4;
  k.platte(kasten(b, h), 0.035, papier, papier, { farbe });
  k.bei(lage(0, 0, 0.004), () => {
    if (art === 'luftpost') {
      // Schräge Streifen ringsum, rot und blau.
      const n = 11, m = 7, d = 0.1;
      for (const s of [-1, 1]) for (let i = 0; i < n; i++) { const x = -b / 2 + ((i + 0.5) / n) * b; k.blatt(([[-0.055, -d / 2], [0.025, -d / 2], [0.055, d / 2], [-0.025, d / 2]] as const).map(([p, q]): P2 => [x + p, s * (h / 2 - d / 2 - 0.01) + q]), { farbe: i % 2 ? '#c2604f' : '#4a6a94' }); }
      for (const s of [-1, 1]) for (let i = 1; i < m - 1; i++) { const y = -h / 2 + ((i + 0.5) / m) * h; k.blatt(([[-d / 2, -0.06], [d / 2, -0.02], [d / 2, 0.06], [-d / 2, 0.02]] as const).map(([p, q]): P2 => [s * (b / 2 - d / 2 - 0.01) + p, y + q]), { farbe: i % 2 ? '#4a6a94' : '#c2604f' }); }
    }
    if (art === 'karte') k.zug([[0, -h * 0.4], [0, h * 0.42]], KRITZEL, 1.6);
    // Der Absender klein oben links, die Anschrift groß in der Mitte: Schrift, die nur das Alien lesen kann.
    if (art !== 'karte') for (const [i, l] of [0.42, 0.3].entries()) k.zug([[-b * 0.42, h * 0.34 - i * 0.12 * g], [-b * 0.42 + l * g, h * 0.34 - i * 0.12 * g]], KRITZEL, 1.5);
    for (const [i, l] of [0.8, 0.62, 0.7].entries()) {
      const x0 = art === 'karte' ? 0.08 : -b * 0.16, y = h * (art === 'karte' ? 0.02 : 0.06) - i * 0.2 * g, n = Math.round((l * g * (art === 'karte' ? 0.7 : 1.1)) / 0.085);
      k.zug(Array.from({ length: n }, (_, j): P2 => [x0 + j * 0.085, y + [0, 0.07, -0.02, 0.05, 0.01, 0.09, -0.03][(j * 3 + i * 2 + nr) % 7]! * g]), KRITZEL, 2);
    }
    k.bei(lage(b / 2 - 0.34 * g, h / 2 - 0.38 * g, 0.004), () => marke(k, bild, g));
    k.bei(lage(b / 2 - 0.98 * g, h / 2 - 0.36 * g, 0.012, 0, 0, 0.12), () => stempel(k, 0.2 * g));
  });
  // Hinten die Lasche mit einem Siegel, auf der Karte ein Bild: zwei Monde über einem Berg.
  k.bei(lage(0, 0, -0.04, Math.PI), () => {
    if (art === 'karte') {
      k.blatt(kasten(b - 0.1, h - 0.1), { farbe: '#3f4a78', muster: 'stift', linie: 1 }); k.blatt([[-b * 0.45, -h * 0.44], [b * 0.45, -h * 0.44], [b * 0.45, -h * 0.1], [b * 0.16, h * 0.12], [-b * 0.1, -h * 0.16], [-b * 0.3, h * 0.02], [-b * 0.45, -h * 0.2]], { farbe: '#a9557a', muster: 'stift', linie: 1 }, [], 0.004);
      for (const [x, y, r] of [[-0.2, 0.22, 0.11], [0.24, 0.28, 0.07]] as const) k.bei(lage(x * b, y * h, 0.004), () => k.blatt(kreis(r, 9), { farbe: '#f0dca8', linie: 0.9 }));
      return;
    }
    k.zug([[-b * 0.49, h * 0.48], [0, -h * 0.08], [b * 0.49, h * 0.48]], '#8d7a5e', 2); for (const s of [-1, 1]) k.zug([[s * b * 0.49, -h * 0.48], [s * b * 0.14, h * 0.02]], '#8d7a5e', 1.4);
    k.bei(lage(0, -h * 0.04, 0.008), () => { k.blatt(kreis(0.15 * g, 10), { farbe: '#a5383a', muster: 'stift', linie: 1.1 }); k.bogen(0, 0, 0.08 * g, '#6d2426', 1.6, 0, 7, 8); });
  });
}

/** Der ganze Stapel, um die Mitte seines Platzes. */
export const poststapel = (k: Bastler): void => STAPELLAGE.forEach((m, i) => k.bei(m, () => brief(k, i)));
/** Nach dem Faustschlag: zwei zerknickte Umschläge, Schnipsel und eine Marke, die sich gelöst hat. */
export function posttruemmer(k: Bastler, { b, t }: Dingmass, z: Zufall, haufen: number): void {
  if (haufen < 2) {
    const s = haufen ? 1 : -1, farbe = BRIEFE[haufen ? 2 : 1]!.farbe, zack: P2[] = Array.from({ length: 6 }, (_, i): P2 => [-s * (0.1 + (i % 2 ? 0.14 : 0) + z() * 0.06), -0.6 + i * 0.24]), aussen: P2[] = [[s * 0.95, 0.62], [s * 0.98, -0.58]];
    k.bei(lage(s * b * 0.24, 0.06 + haufen * 0.03, s * 0.12, s * 0.3, 0, s * 0.03), () => k.bei(amBoden(0, 0, 0), () => {
      k.blatt(s > 0 ? [...zack, ...aussen].reverse() : [...zack, ...aussen], { farbe, muster: 'papier', linie: 1.3 });
      for (let i = 0; i < 3; i++) k.zug([[s * 0.2, 0.2 - i * 0.18], [s * (0.72 - i * 0.08), 0.22 - i * 0.18]], KRITZEL, 1.8);
      k.zug([[s * 0.1, -0.5], [s * 0.5, 0.05], [s * 0.4, 0.5]], '#8d7a5e', 1.6);
    }));
    return;
  }
  // Jeder in seiner Höhe: Die Schnipsel der beiden Stapel liegen durcheinander.
  for (let i = 0; i < 9; i++) { const w = ((i + z() * 0.7) / 9) * 2 * Math.PI, r = 0.6 + z() * 0.45; k.bei(amBoden(Math.cos(w) * r * b * 0.58, 0.02 + z() * 0.03, Math.sin(w) * r * t * 0.72, z() * 6.28), () => { if (i === 0) { marke(k, 'kopf', 1.1); return; } k.blatt(kreis(1, 6).map(([x, y]): P2 => [x * 0.22 * (0.6 + z() * 0.6), y * 0.18 * (0.6 + z() * 0.6)]), { farbe: BRIEFE[i % BRIEFE.length]!.farbe, muster: 'papier', linie: 1 }); }); }
}

// ---------------------------------------------------------------- Schlitz, Matte, Umschlag

/** Die Matte aus Kokos, mit dickem Rand; mitten darauf eine Untertasse. Sie liegt flach, darüber läuft man. */
function matte({ flur: { k, boden } }: Haus): void {
  const { x0, x1, z0, z1 } = FUSSMATTE, b = x1 - x0, t = z1 - z0, dunkel = '#7d5a3a';
  k.an(boden, () => k.bei(amBoden((x0 + x1) / 2, 0.012, (z0 + z1) / 2), () => {
    k.blatt(kasten(b, t), { farbe: '#8a6442', muster: 'flausch', linie: 1.4 });
    k.blatt(kasten(b - 0.6, t - 0.6), { farbe: '#c89f67', muster: 'flausch', gross: 1.6, linie: 1 }, [], 0.004);
    for (let i = 0; i <= 26; i++) for (const s of [-1, 1]) { const y = -t / 2 + 0.08 + (i * (t - 0.16)) / 26; k.zug([[(s * b) / 2, y], [s * (b / 2 + 0.24), y + (i % 2 ? 0.04 : -0.04)]], dunkel, 2.6, 0); }
    k.bei(lage(-b * 0.2, 0, 0.008), () => {
      k.blatt(kreis(1, 14).map(([x, y]): P2 => [x * 0.62, y * 0.62 + 0.3]), { farbe: dunkel, muster: 'flausch' });
      k.blatt(kreis(1, 18).map(([x, y]): P2 => [x * 1.6, y * 0.42]), { farbe: dunkel, muster: 'flausch' }, [], 0.003);
      for (const s of [-1, 0, 1]) k.blatt(kreis(0.13, 8).map(([x, y]): P2 => [x + s * 0.8, y - 0.04]), { farbe: '#c89f67' }, [], 0.006);
      for (const s of [-1, 0, 1]) k.zug([[s * 0.5, -0.5], [s * 0.85, -1.15]], dunkel, 7, 0);
    });
  }));
}
/** Der Umschlag, in dem ein Werkzeug steckte: gepolstert, aufgerissen, die Blasenfolie schaut heraus. */
function umschlag(k: Bastler): void {
  const pack: Anstrich = { farbe: '#cf9f5e', muster: 'pappe', linie: 1.4 };
  k.bei(lage(0, 0, 0.05), () => k.polster(kasten(1.9, 1.35), [[0.98, 0], [1, 0.07], [0.92, 0.15], [0, 0.17]], pack));
  k.bei(amBoden(0.96, 0.09, 0.05), () => { k.blatt([[-0.12, -0.6], [0.3, -0.5], [0.22, -0.2], [0.42, 0.1], [0.2, 0.34], [0.3, 0.58], [-0.12, 0.62]], { farbe: '#dff0f2', muster: 'stoff', linie: 1.1 }); k.blatt([[-0.16, -0.66], [0.06, -0.62], [0.12, -0.3], [0, 0], [0.14, 0.3], [0.02, 0.64], [-0.16, 0.68]], { ...pack, farbe: '#b98548' }, [], 0.01); });
  k.bei(amBoden(-0.52, 0.182, -0.22), () => marke(k, 'kopf', 0.9));
  k.bei(amBoden(0.02, 0.182, -0.2, 0.1), () => stempel(k, 0.17));
}

/** So hoch und so weit vom Scharnier weg sitzt der Schlitz im Flügel; der hängt an seinem eigenen Knochen (gartentueren.ts). */
const TUERMITTE = 50, SCHARNIER = 4.98, ORT = { x: BRIEFSCHLITZ.x - TUERMITTE - SCHARNIER, y: BRIEFSCHLITZ.y - SCHNITT - 0.03 } as const;
/** So lange steckt er erst im Schlitz, als Anteil am Weg. */
const RUTSCHT = 0.3;
const weich = (t: number): number => { const k = klemme(t); return k * k * (3 - 2 * k); };

export class Post {
  private readonly tuer: Bone;
  private readonly klappe: Bone;
  private readonly briefe: readonly Bone[];
  private readonly packen: Bone;
  private stand: PostSicht | null = null;
  private liegt = true;
  private fund = false;
  private zeit = 0;
  /** Sekunden, seit der Umschlag da ist. */
  private packzeit = Infinity;
  private tief = false;
  private bild = '';
  private readonly m = new Matrix4();
  private readonly von = { ort: new Vector3(), dreh: new Quaternion(), mass: new Vector3() };
  private readonly nach = { ort: new Vector3(), dreh: new Quaternion(), mass: new Vector3() };
  private readonly taumel = new Quaternion();

  constructor(h: Haus, private readonly sanft = false) {
    const { k } = h.flur;
    this.tuer = k.gelenke.find((b) => b.name === 'gartentuer-0-1')!;
    k.an(this.tuer, () => { for (const v of [1, -1]) k.bei(lage(ORT.x, ORT.y, v * 0.17, v > 0 ? 0 : Math.PI), () => blende(k)); });
    matte(h);
    this.klappe = k.gelenk('briefklappe');
    k.an(this.klappe, () => k.bei(lage(0, -BRIEFSCHLITZ.h - 0.06, 0.03), () => {
      k.brett(BRIEFSCHLITZ.b + 0.16, BRIEFSCHLITZ.h + 0.08, 0.05, { ...MESSING, farbe: '#e9bb55' });
      // Ein Umschlag ist darin eingeprägt.
      k.bei(lage(0, 0.29, 0.03), () => { k.zug(kasten(0.52, 0.32), '#8a6420', 2, 0.002, true); k.zug([[-0.26, 0.16], [0, -0.03], [0.26, 0.16]], '#8a6420', 2, 0.002); });
    }));
    this.briefe = BRIEFE.map((_, i) => { const b = k.gelenk(`brief-${i}`); k.an(b, () => k.stueck(() => brief(k, i))); return b; });
    this.packen = k.gelenk('fundumschlag');
    k.an(this.packen, () => { k.bei(amBoden(0, 0.02, 0), () => k.fleck(FLECK.kasten, 1.2, 0.9, FARBE.tinte, 0.4, 0.4)); k.stueck(() => umschlag(k)); });
    this.stelle();
  }
  *bereiche(): Generator<readonly [Bone, Saeule]> {
    const p = { x: 52, z: 2, weit: 5, oben: BRIEFSCHLITZ.y + 1.5 };
    for (const b of [this.klappe, ...this.briefe, this.packen]) yield [b, p];
  }
  /** Der wievielte Brief ist schon unterwegs? */
  private get unterwegs(): number { const s = this.stand; return !s || s.lieferung === 0 || this.liegt ? 0 : klemme(Math.floor((this.zeit - s.seit - POST.klappert) / POST.abstand) + 1, 0, POST.briefe); }
  /** Für das Alien ist über dem Schnitt keine Tür, also auch keine Klappe; die Briefe sieht es fallen. */
  *verborgen(tief: number): Generator<Bone> { if (tief > 0.3) yield this.klappe; yield* this.briefe.slice(this.unterwegs); if (!this.fund) yield this.packen; }

  /** Je Bild. `liegt`: Der Stapel dieser Lieferung ist da. `fund`: Auf seinem Platz liegt ein Werkzeug aus der Post. */
  setze(p: PostSicht, liegt: boolean, fund: boolean, zeit: number): void {
    // Wer erst dazukommt, sieht ihn schon liegen.
    if (fund && !this.fund) this.packzeit = this.stand ? 0 : Infinity;
    // Ist das Werkzeug weg, bleibt der leere Umschlag.
    this.fund ||= fund;
    this.stand = p; this.liegt = liegt; this.zeit = zeit;
  }
  neu(): void { this.stand = null; this.liegt = true; this.fund = false; this.packzeit = Infinity; this.stelle(); }
  /** Liefert, ob die Liste des Verborgenen neu gerechnet werden muss. */
  aktualisieren(dt: number, tief: number): boolean {
    this.packzeit += dt; this.tief = tief > 0.3;
    const bild = `${this.unterwegs} ${this.fund} ${this.tief}`, neu = bild !== this.bild;
    this.bild = bild;
    this.stelle();
    return neu;
  }

  /** Wie weit die Klappe offen steht: Erst rappelt sie, dann hebt sie jeder Brief einmal. */
  private get offen(): number {
    const s = this.stand, t = s && !this.liegt ? this.zeit - s.seit : -1;
    if (t < 0) return 0;
    if (t < POST.klappert) return this.sanft ? 0.3 : 0.55 * Math.abs(Math.sin(t * 19)) * weich(t * 6);
    const seit = t - POST.klappert, i = Math.min(POST.briefe - 1, Math.floor(seit / POST.abstand)), q = (seit - i * POST.abstand) / (POST.faellt * RUTSCHT * 2.2);
    return q < 1 ? Math.sin(Math.min(1, q * 1.4) * R) : Math.max(0, 1 - (q - 1) * 3.2);
  }
  private stelle(): void {
    this.klappe.matrix.copy(this.tuer.matrix).multiply(lage(ORT.x, ORT.y + BRIEFSCHLITZ.h / 2 + 0.06, 0.2, 0, -this.offen * 1.25));
    const s = this.stand, n = this.unterwegs;
    if (s) for (let i = 0; i < n; i++) this.wirf(i, klemme((this.zeit - s.seit - POST.klappert - i * POST.abstand) / POST.faellt), POSTPLAETZE[s.lieferung - 1] ?? POSTPLAETZE[0]!);
    // Auch der Umschlag fällt aus dem Schlitz, im Bogen, und rutscht noch ein Stück.
    const q = klemme(this.packzeit / 0.7), weg = weich(q), y = (BRIEFSCHLITZ.y - 0.2) * (1 - q * q);
    this.packen.matrix.copy(lage(BRIEFSCHLITZ.x + (FUNDPLATZ.x - BRIEFSCHLITZ.x) * weg, y, 0.4 + (FUNDPLATZ.z - 0.4) * weg, 0.3 + (1 - weg) * 1.6, (1 - weg) * 0.8));
  }
  /** Erst schiebt er sich flach durch die Tür, dann segelt er auf seinen Platz. */
  private wirf(i: number, u: number, platz: { x: number; z: number }): void {
    const { von, nach } = this, bone = this.briefe[i]!, { h } = BRIEFE[i]!, raus = klemme(u / RUTSCHT), faellt = klemme((u - RUTSCHT) / (1 - RUTSCHT));
    this.m.copy(this.tuer.matrix).multiply(lage(ORT.x, ORT.y - 0.06, -h * 0.55 + raus * (h * 1.1 + 0.2), 0, -R + 0.06)).decompose(von.ort, von.dreh, von.mass);
    if (faellt > 0) {
      this.m.makeTranslation(platz.x, 0, platz.z).multiply(STAPELLAGE[i]!).decompose(nach.ort, nach.dreh, nach.mass);
      const s = this.sanft ? 0 : Math.sin(faellt * Math.PI);
      von.ort.set(von.ort.x + (nach.ort.x - von.ort.x) * weich(faellt) + s * (i % 2 ? 0.5 : -0.5), von.ort.y + (nach.ort.y - von.ort.y) * faellt * (0.35 + 0.65 * faellt), von.ort.z + (nach.ort.z - von.ort.z) * weich(faellt * 1.1) + s * 0.35);
      von.dreh.slerp(nach.dreh, weich(faellt)).multiply(this.taumel.setFromAxisAngle(ACHSE, s * (i % 2 ? 0.7 : -0.6)));
    }
    bone.matrix.compose(von.ort, von.dreh, EINS);
  }
}
const ACHSE = new Vector3(0.6, 0.3, 0.74).normalize(), EINS = new Vector3(1, 1, 1);
/** Die Blende um den Schlitz, mit vier Schrauben; dahinter ist es dunkel. */
function blende(k: Bastler): void {
  const { b, h } = BRIEFSCHLITZ;
  k.bei(lage(0, 0, 0.02), () => k.platte(kasten(b + 0.5, h + 0.42), 0.05, MESSING, MESSING, MESSING, [[...kasten(b, h)].reverse()]));
  k.blatt(kasten(b, h), { farbe: FARBE.loch }, [], -0.02);
  for (const x of [-1, 1]) for (const y of [-1, 1]) k.bei(lage(x * (b / 2 + 0.13), y * (h / 2 + 0.1), 0.026), () => { k.blatt(kreis(0.05, 7), { farbe: '#a87b2a', linie: 0.9 }); k.zug([[-0.03, -0.02], [0.03, 0.02]], FARBE.tinte, 1.2); });
}
