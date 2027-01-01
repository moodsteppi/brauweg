/**
 * Der Ausgang durch das Klo. Auf der Brille liegt der Deckel, quer davor der Balken mit den Schlössern. Ist beides auf, klappt der Deckel an den Spülkasten hoch, und
 * wer hineinspringt, den dreht der Strudel hinunter. Heraus kommt man im Garten aus einem dicken Rohr, das vor dem Zaun aus der Erde ragt.
 * Welche Farbe er hat, wann der Balken fällt und was gerade zu sehen ist, sagt ausgaenge.ts.
 */
import { Matrix4, type Bone } from 'three';

import { AUSLASS, KLO, KLOSTAND, SCHUESSEL } from '@brauweg/schuhkarton-kern/jagd/badmoebel';
import { DURCHGANG } from '@brauweg/schuhkarton-kern/jagd/werte';

import { amBoden, FARBE, FLECK, lage, type Anstrich, type Bastler, type P2, type Saeule } from '../../modelle/stil-haus';
import { HAUSFARBEN, HOLZ, kasten, kreis, rundeck, type Haus } from './formen';
import { fluchtmann, tafelrahmen, werkzeugtafel } from './schilder';

const R = Math.PI / 2, MITTE = (KLO.x0 + KLO.x1) / 2, BREIT = KLO.x1 - KLO.x0, TIEF = KLO.z1 - KLO.z0;
const papp = (farbe: string, linie = 1.2): Anstrich => ({ farbe, muster: 'stift', linie });
const BETON: Anstrich = { farbe: '#a9b3ae', muster: 'stift', linie: 1.4 }, INNEN: Anstrich = { farbe: '#2b2a33', linie: 0 };
/** Der Deckel dreht sich hinten an der Brille, bis er fast am Spülkasten lehnt. */
const ACHSE = { y: KLO.brille - 0.12, z: KLO.z1 - 0.18 } as const, OFFEN = 1.56;
export const deckellage = (auf: number): Matrix4 => lage(MITTE, ACHSE.y, ACHSE.z, 0, auf * OFFEN);
/** Hier liegen Balken und Schlösser: vorn über der Kante, vor der Brust dessen, der auf der Stufe steht. `x` läuft an ihm entlang. */
export const RIEGELORT = lage(MITTE, KLO.brille - 0.02, KLO.z0 - 0.14, Math.PI);

interface Teile { deckel: Bone; frei: readonly Bone[]; farben: readonly Bone[]; sperre: readonly Bone[] }

/** Rotes Klebeband über Kreuz, wie an den anderen. */
function kreuz(k: Bastler, b: number, h: number): void { for (const s of [1, -1]) k.streifen(0, 0, Math.hypot(b, h), 0.24, s * Math.atan2(h, b), 0.02 + s * 0.004, FARBE.terrakotta); }

export function baueKloausgang(h: Haus, { deckel, frei, farben, sperre }: Teile): void {
  const { k } = h.badezimmer, { k: g, fest, boden } = h.garten, c = KLO.kasten, auf = c.z - 0.2;
  // Der Deckel, von der Achse aus nach vorn. Unten drunter ist er blass, da schaut ja sonst niemand hin.
  k.an(deckel, () => k.stueck(() => k.bei(amBoden(0, 0, -TIEF / 2 + 0.08), () => {
    const lack: Anstrich = { farbe: '#e8745a', muster: 'papier', linie: 1.5 };
    k.platte(rundeck(BREIT + 0.06, TIEF + 0.04, 1.02, 4), 0.14, lack, { farbe: '#f6d9c4', muster: 'papier', linie: 1.2 }, papp('#c4553e'));
    // Drei Augen und ein Grinsen: Es ist ein Alienklo.
    k.bei(lage(0, 0, 0.146), () => {
      for (const [x, y, r] of [[-0.55, 0.3, 0.22], [0, 0.52, 0.27], [0.55, 0.3, 0.22]] as const) { k.bei(lage(x, y, 0), () => { k.blatt(kreis(r, 14), { farbe: FARBE.creme, linie: 1.2 }); k.blatt(kreis(r * 0.46, 10).map(([p, q]): P2 => [p + 0.03, q - 0.03]), { farbe: FARBE.tinte }, [], 0.006); }); }
      k.zug(Array.from({ length: 11 }, (_, i): P2 => { const w = Math.PI + (i / 10) * Math.PI; return [Math.cos(w) * 0.72, Math.sin(w) * 0.42 - 0.12]; }), FARBE.tinte, 5, 0.006);
      k.blatt([[-0.12, -0.52], [0.12, -0.52], [0.1, -0.76], [-0.1, -0.76]], { farbe: FARBE.creme, linie: 1.1 }, [], 0.004);
    });
  })));

  // Auf dem Spülkasten stehen die Schilder auf zwei Stäben, von der Tür aus wie von oben zu lesen.
  const y = c.y + 0.5, x = c.x + 0.9, tafel = [c.x - 0.95, c.y + 1.45, auf, Math.PI] as const, staebe = (um: number, hoch: number): void => { for (const s of [-1, 1]) k.bei(lage(um + s * 0.4, c.y, auf + 0.06), () => k.drehkoerper([[0.05, 0], [0.05, hoch], [0, hoch]], 6, papp('#e2c48f', 0.9))); };
  k.an(frei[0]!, () => { staebe(tafel[0], 0.5); staebe(x, 0.6); werkzeugtafel(k, 'klobuerste', ...tafel); });
  for (const [i, farbe] of HAUSFARBEN.entries()) k.an(farben[i]!, () => {
    fluchtmann(k, x, y, auf, Math.PI, 1.3, farbe);
    tafelrahmen(k, ...tafel, farbe);
    // Der Ring liegt vor dem Tritt, und auf der Stufe, auf der man steht, noch ein kleiner.
    k.bei(amBoden(KLOSTAND.x, 0.036, 56.3), () => k.blatt(kreis(1.3, 24), { farbe, muster: 'stift', linie: 1.6, licht: [0.3, 0.5] }, [kreis(0.95, 20)]));
    k.bei(amBoden(KLOSTAND.x, KLOSTAND.y + 0.03, KLOSTAND.z), () => k.blatt(rundeck(1.7, 0.86, 0.3, 3), { farbe, muster: 'stift', linie: 1.4, licht: [0.3, 0.5] }, [rundeck(1.36, 0.56, 0.2, 3)]));
  });
  k.an(sperre[0]!, () => k.bei(amBoden(MITTE, KLO.brille + 0.05, (KLO.z0 + KLO.z1) / 2), () => kreuz(k, 2.5, 2.1)));

  // Das Rohr im Garten: Die Mündung zeigt nach Norden, hinten steckt es in einem Erdhügel.
  const r = AUSLASS.b / 2 - 0.03, m = AUSLASS.hoch / 2, lang = AUSLASS.z1 - AUSLASS.z0;
  g.an(fest, () => {
    g.stueck(() => {
      g.bei(lage(AUSLASS.x, m, AUSLASS.z1, 0, -R), () => {
        g.drehkoerper([[r - 0.06, 0], [r - 0.06, lang - 0.36], [r, lang - 0.34], [r, lang], [r - 0.18, lang], [r - 0.2, 0.2], [0, 0.2]], 16, BETON);
        for (const u of [0.42, 0.8]) g.bei(lage(0, u, 0), () => g.drehkoerper([[r - 0.055, 0], [r - 0.02, 0.03], [r - 0.02, 0.1], [r - 0.055, 0.13]], 16, papp('#8b9792', 1)));
      });
      // Innen ist es dunkel; man sieht nur den ersten nassen Streifen.
      g.bei(lage(AUSLASS.x, m, AUSLASS.z0 + 0.5, Math.PI), () => g.blatt(kreis(r - 0.18, 16), INNEN));
      g.bei(amBoden(AUSLASS.x, AUSLASS.innen - 0.02, AUSLASS.z0 + 0.24), () => g.blatt(kasten(0.6, 0.5), { farbe: '#7fc6d6', muster: 'papier', linie: 0.8 }));
    });
    g.stueck(() => g.bei(lage(AUSLASS.x, 0, AUSLASS.z1 - 0.02).multiply(new Matrix4().makeScale(1.35, 1, 0.7)), () => g.kugel(0.98, 14, { farbe: '#7a5a3c', muster: 'stift', linie: 1.3 }, 1.2)));
  });
  g.an(boden, () => {
    // Der Schatten liegt über der Pfütze: Knapp darunter schaute er einmal hindurch und einmal nicht.
    g.bei(amBoden(AUSLASS.davor.x, 0.03, AUSLASS.z0 - 0.75), () => {
      g.blatt(kreis(1, 16).map(([p, q], i): P2 => [p * (0.95 + 0.12 * Math.sin(i * 2.3)), q * (0.72 + 0.08 * Math.cos(i * 1.7))]), { farbe: '#8fcbe0', muster: 'papier', linie: 1.3, licht: [0.05, 0.15] });
      g.zug([[-0.4, 0.1], [-0.1, 0.18], [0.2, 0.12]], '#ffffff', 3, 0.006);
    });
    g.bei(amBoden(AUSLASS.x, 0.045, AUSLASS.z0 + 0.4), () => g.fleck(FLECK.rund, 1.5, 1.5, FARBE.loch, 0.35, 0.3));
  });
  g.an(sperre[1]!, () => g.bei(lage(AUSLASS.x, m, AUSLASS.z0 - 0.05, Math.PI), () => kreuz(g, 1.5, 1.4)));
}

// ---------------------------------------------------------------- Das Wasser in der Schüssel

/** So lange (s) dreht es sich, nachdem jemand hineingesprungen ist, und so oft in der Sekunde. */
const SPUELT = DURCHGANG.dauer.toilette + 0.8, RUNDEN = 2.2;
const weich = (t: number): number => { const u = Math.min(1, Math.max(0, t)); return u * u * (3 - 2 * u); };
/** Wie heftig es gerade dreht, 0 bis 1. `seit`: Sekunden, seit einer losgesprungen ist. */
export const spuelkraft = (seit: number): number => weich((seit - 0.35) / 0.3) * weich((SPUELT - seit) / 1.2);

export class Klostrudel {
  private readonly bone: Bone;
  private seit = Infinity;
  private winkel = 0;
  constructor(h: Haus, private readonly sanft = false) {
    const { k } = h.badezimmer;
    this.bone = k.gelenk('klostrudel');
    k.an(this.bone, () => k.bei(amBoden(0, 0, 0), () => {
      k.blatt(rundeck(1.86, 1.5, 0.7, 4), { farbe: '#8fd3dc', muster: 'papier', licht: [0.08, 0.22] });
      // Drei Arme, die sich zur Mitte hin zudrehen. Steht das Wasser, sind es nur ein paar helle Kringel.
      for (let a = 0; a < 3; a++) k.zug(Array.from({ length: 12 }, (_, i): P2 => { const t = i / 11, w = a * ((2 * Math.PI) / 3) + t * 3.4, r = 0.68 * (1 - t) + 0.1; return [Math.cos(w) * r, Math.sin(w) * r]; }), '#ffffff', 3.4, 0.008);
      k.blatt(kreis(0.12, 9), { farbe: '#2f6f86' }, [], 0.01);
    }));
    this.stelle();
  }
  *bereiche(): Generator<readonly [Bone, Saeule]> { yield [this.bone, { x: SCHUESSEL.x, z: SCHUESSEL.z, weit: 1.2, oben: KLO.brille }]; }
  spuele(): void { this.seit = 0; }
  neu(): void { this.seit = Infinity; this.winkel = 0; this.stelle(); }
  aktualisieren(dt: number): void {
    if (this.seit > SPUELT) return;
    this.seit += dt;
    this.winkel -= dt * RUNDEN * 2 * Math.PI * spuelkraft(this.seit) * (this.sanft ? 0.3 : 1);
    this.stelle();
  }
  private stelle(): void {
    const kraft = this.seit > SPUELT ? 0 : spuelkraft(this.seit), eng = 1 - 0.12 * kraft;
    this.bone.matrix.copy(lage(SCHUESSEL.x, SCHUESSEL.wasser - 0.04 - 0.4 * kraft, SCHUESSEL.z + 0.06, this.winkel)).multiply(new Matrix4().makeScale(this.winkel === 0 ? 1 : 0.82 * eng, 1, eng));
  }
}
