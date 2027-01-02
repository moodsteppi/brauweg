/**
 * Worin man im Garten verschwindet, soweit es steht: die dicken Hecken mit ihrem Gang und die Büsche. Wo sie stehen und wie groß sie sind, sagt der Kern (grund.ts, gruen.ts); das
 * hohe Gras biegt sich und steht deshalb für sich (gras.ts).
 *
 * Jede Hälfte einer Hecke, ihr Dach und der Kranz um jeden Eingang sind je EIN Gegenstand: Stehen sie zwischen Kamera und Figur, werden sie im Ganzen durchscheinend (jagd/freiblick.ts). Im Gang selbst
 * steht die Kamera unter dem Dach und zwischen den Hälften, da bleibt alles stehen, und es ist eng und dunkel.
 */
import { GRUND, HECKENGANG, UMRISS, type Hindernis } from '@brauweg/schuhkarton-kern/jagd/grund';
import { GRUEN, GRUENHOCH, type Gruen } from '@brauweg/schuhkarton-kern/jagd/gruen';

import { amBoden, FARBE, FLECK, lage, type Bastler, type P2 } from '../../modelle/stil-haus';
import { alsUmriss, kasten, kreis, type Zufall } from './formen';

const LAUB = ['#5f9058', '#6f9f63', '#669860'] as const, SCHATTIG = ['#35523c', '#3f6045', '#476c4b'] as const, HELL = ['#7fae66', '#8dbb78', '#6f9f63'] as const;
/** Blätter an den Wänden des Gangs: alle heller als die Wand, sonst sähe man von ihnen nur den Umriss. */
const IM_SCHATTEN = [SCHATTIG[1], SCHATTIG[2], LAUB[0]] as const;
const BLUETEN = [FARBE.creme, '#e7a7b4', FARBE.creme, FARBE.senf] as const;
const HALB = Math.PI / 2;
/** Ein Blatt, unten am Stiel. */
const blattform = (g: number): P2[] => [[0, 0], [0.32 * g, 0.42 * g], [0, g], [-0.32 * g, 0.42 * g]];
/** So groß sind die Stücke, aus denen eine Hecke geschnitten ist. */
const STUECK = 3.2;
/** So weit stehen Blätter in den Gang hinein. Mehr, und sie stünden vor der Kamera. */
const RAGT = 0.2;
/** So weit hängen Blätter vom Dach des Gangs herab. Reichte es der Kamera darunter bis vor die Linse, würde das ganze Dach durchscheinend. */
const HAENGT = 0.14;
const HECKENGAENGE: readonly Gruen[] = GRUEN.filter((g) => g.art === 'heckengang');
/** Eine Blüte mit einem Punkt in der Mitte; ohne ihn sieht sie von nahem aus wie ein Aufkleber. */
const bluete = (k: Bastler, r: number, i: number): void => { k.blatt(kreis(r, 5), { farbe: BLUETEN[i % 4]!, linie: 1.1 }); k.blatt(kreis(r * 0.36, 4), { farbe: i % 4 === 3 ? FARBE.creme : FARBE.senf }, [], 0.01); };
const fast = (a: number, b: number): boolean => Math.abs(a - b) < 0.02;

/** Eine Seite: die Mitte ihres Fußes, wohin sie schaut und wie lang sie ist. */
interface Seite { x: number; z: number; dreh: number; lang: number; art: 'aussen' | 'gang' | 'verdeckt' }
function seiten(h: Hindernis): Seite[] {
  const [x0, x1, z0, z1] = [h.x - h.b / 2, h.x + h.b / 2, h.z - h.t / 2, h.z + h.t / 2];
  const gang = (achse: 'x' | 'z', bei: number): boolean => HECKENGAENGE.some((g) => (achse === 'x' ? g.t > g.b && fast(Math.abs(bei - g.x), g.b / 2) && fast(g.z, h.z) : g.b > g.t && fast(Math.abs(bei - g.z), g.t / 2) && fast(g.x, h.x)));
  const art = (achse: 'x' | 'z', bei: number, weg: boolean): Seite['art'] => (weg ? 'verdeckt' : gang(achse, bei) ? 'gang' : 'aussen');
  return [
    { x: 0, z: h.t / 2, dreh: 0, lang: h.b, art: art('z', z1, fast(z1, GRUND.z1) || fast(z1, UMRISS.z0)) }, { x: 0, z: -h.t / 2, dreh: Math.PI, lang: h.b, art: art('z', z0, fast(z0, GRUND.z0)) },
    { x: h.b / 2, z: 0, dreh: HALB, lang: h.t, art: art('x', x1, fast(x1, GRUND.x1)) }, { x: -h.b / 2, z: 0, dreh: -HALB, lang: h.t, art: art('x', x0, fast(x0, GRUND.x0)) },
  ];
}

/** Volles Laub von `unten` bis `oben`, in Stücken geschnitten, jedes ein wenig anders hoch und mit einer runden Kuppe. */
function laubkoerper(k: Bastler, h: Hindernis, unten: number, z: Zufall): void {
  const nx = Math.max(1, Math.round(h.b / STUECK)), nz = Math.max(1, Math.round(h.t / STUECK)), b = h.b / nx, t = h.t / nz;
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const oben = h.y - 0.5 + z() * 0.2;
    k.bei(lage(-h.b / 2 + (i + 0.5) * b, 0, -h.t / 2 + (j + 0.5) * t), () => {
      k.bei(lage(0, unten, 0), () => k.quader(b, oben - unten, t, { farbe: LAUB[(i + 2 * j) % 3]!, muster: 'stift', gross: 2, linie: 0 }));
      k.bei(lage(0, oben - 0.12, 0, z() * 3), () => k.drehkoerper([[Math.min(b, t) * 0.56, 0], [Math.min(b, t) * 0.42, 0.34], [0, 0.5]], 5, { farbe: HELL[(i + j) % 3]!, muster: 'stift', gross: 2, linie: 1.3 }, 0.4));
    });
  }
}
/** Außen: ein paar gezeichnete Blätter und Blüten. */
function schmuck(k: Bastler, s: Seite, unten: number, oben: number, z: Zufall, fein: boolean): void {
  const hoch = oben - unten;
  k.bei(lage(s.x, unten, s.z, s.dreh), () => {
    k.linie([-s.lang / 2, 0.02, 0.01], [-s.lang / 2, hoch - 0.5, 0.01], 1.3); k.linie([s.lang / 2, 0.02, 0.01], [s.lang / 2, hoch - 0.5, 0.01], 1.3); k.linie([-s.lang / 2, hoch - 0.45, 0.01], [s.lang / 2, hoch - 0.45, 0.01], 1.3);
    for (let i = 0; i < s.lang * (fein ? 0.7 : 0.5); i++) k.bei(lage((z() - 0.5) * (s.lang - 0.5), 0.2 + z() * (hoch - 1), 0.03, 0, 0), () => k.bogen(0, 0, 0.15, FARBE.laubTief, 2, 0.3, 2.8, 2));
    // Jede Blüte liegt einen Hauch vor der letzten: Wo sich zwei überdecken, flackerten sie sonst.
    for (let i = 0; i < s.lang * (fein ? 0.6 : 0.35); i++) k.bei(lage((z() - 0.5) * (s.lang - 0.4), 0.4 + z() * (hoch - 1.1), 0.04 + (i % 6) * 0.004), () => k.blatt(kreis(0.13 + z() * 0.05, 5), { farbe: BLUETEN[i % 4]!, linie: 1 }));
  });
}
/** Innen am Gang: dunkel, und Blätter stehen heraus. */
function gangwand(k: Bastler, s: Seite, z: Zufall, fein: boolean): void {
  k.bei(lage(s.x, 0, s.z, s.dreh), () => {
    k.bei(lage(0, HECKENGANG.hoch / 2, 0.012), () => k.blatt(kasten(s.lang - 0.02, HECKENGANG.hoch), { farbe: SCHATTIG[0], muster: 'stift', gross: 1.4 }));
    for (let i = 0; i < s.lang * (fein ? 3.2 : 2.6); i++) {
      const g = 0.3 + z() * 0.18;
      k.bei(lage((z() - 0.5) * (s.lang - 0.2), 0.05 + z() * (HECKENGANG.hoch - 0.35), 0.01, 0, 0.35 + z() * 0.25, (z() - 0.5) * 2.4), () => k.blatt(blattform(Math.min(g, RAGT * 2.2)), { farbe: IM_SCHATTEN[i % 3]!, muster: 'stift', linie: i % 3 ? 0 : 0.9 }));
    }
  });
}

/** Ein Stück einer dicken Hecke: eine der beiden Hälften, oder das Dach über dem Gang samt den Rahmen um die beiden Eingänge. */
export function heckenteil(k: Bastler, h: Hindernis, z: Zufall, fein: boolean): void {
  const dach = h.art === 'heckendach', unten = dach ? HECKENGANG.hoch : 0;
  if (!dach) k.bei(amBoden(h.x, 0.012, h.z), () => k.fleck(FLECK.kasten, h.b / 2 + 0.4, h.t / 2 + 0.4, FARBE.loch, 0.35, 0.35));
  k.bei(lage(h.x, 0, h.z), () => k.stueck(() => {
    laubkoerper(k, h, unten, z);
    for (const s of seiten(h)) {
      if (s.art === 'aussen') schmuck(k, s, unten, h.y, z, fein);
      else if (s.art === 'gang' && !dach) gangwand(k, s, z, fein);
    }
    if (dach) gangdach(k, h, z, fein);
  }));
  if (dach) eingaenge(k, h, z, fein);
}
function gangdach(k: Bastler, h: Hindernis, z: Zufall, fein: boolean): void {
  const laengs = h.b > h.t, lang = laengs ? h.b : h.t, { breit, hoch } = HECKENGANG;
  // Von hier an ist +z der Weg hindurch.
  k.bei(lage(0, 0, 0, laengs ? HALB : 0), () => {
    k.bei(lage(0, hoch - 0.012, 0, 0, HALB), () => k.blatt(kasten(breit, lang - 0.02), { farbe: SCHATTIG[0], muster: 'stift', gross: 1.4 }));
    for (let i = 0; i < lang * (fein ? 3.2 : 2.6); i++) k.bei(lage((z() - 0.5) * (breit - 0.2), hoch, (z() - 0.5) * (lang - 0.2), z() * 6.28, 0, Math.PI + (z() - 0.5) * 1.8), () => k.blatt(blattform(HAENGT * (0.7 + z() * 0.3)), { farbe: IM_SCHATTEN[i % 3]!, muster: 'stift', linie: i % 3 ? 0 : 0.9 }));
    // Obenauf blüht es genau dort, wo der Gang läuft: Von oben sieht man sonst nicht, wohin er führt.
    for (let i = 0; i < lang * 1.2; i++) k.bei(amBoden((z() - 0.5) * (breit - 0.5), h.y + 0.02, (i + 0.5) / 1.2 - lang / 2), () => bluete(k, 0.19, i));
  });
}
/** Der Rahmen um jeden Eingang, für sich: Er reicht bis zum Boden. Gehörte er zum Dach, steckte die Kamera im Gang in dessen Kasten, und das Dach fehlte. */
function eingaenge(k: Bastler, h: Hindernis, z: Zufall, fein: boolean): void {
  const laengs = h.b > h.t, lang = laengs ? h.b : h.t, { breit, hoch } = HECKENGANG;
  k.bei(lage(h.x, 0, h.z, laengs ? HALB : 0), () => {
    for (const s of [1, -1]) k.bei(lage(0, 0, s * (lang / 2 + 0.02), s > 0 ? 0 : Math.PI), () => k.stueck(() => {
      // Die oberen Ecken sind zugewachsen: So wird aus dem Loch ein runder Bogen.
      for (const l of [1, -1]) k.blatt(([[breit / 2 + 0.05, hoch + 0.05], [breit / 2 - 0.62, hoch + 0.05], [breit / 2 - 0.26, hoch - 0.16], [breit / 2 - 0.08, hoch - 0.42], [breit / 2 + 0.05, hoch - 0.75]] as const).map(([x, y]): P2 => [l * x, y])[l > 0 ? 'slice' : 'reverse'](), { farbe: LAUB[0], muster: 'stift', linie: 1.3 });
      // Ein Kranz aus Blättern und Blüten um den Eingang: Daran erkennt man ihn von weitem, auch von oben.
      const n = 9;
      for (let i = 0; i < n; i++) {
        const w = -0.25 + (i / (n - 1)) * (Math.PI + 0.5), x = Math.cos(w) * (breit / 2 + 0.16), y = 0.95 + Math.sin(w) * (hoch - 0.8);
        k.bei(lage(x, y, 0.03, 0, 0.25, w - HALB + (z() - 0.5) * 0.8), () => k.blatt(blattform(0.52), { farbe: HELL[i % 3]!, muster: 'stift', linie: 1.1 }));
        if (i % 2) k.bei(lage(x * 1.05, y + 0.06, 0.12), () => bluete(k, 0.17, i >> 1));
      }
    }));
  });
}

/** Was unter dem Gang auf dem Boden liegt: feuchte Erde und altes Laub. Bleibt immer stehen, auch wenn die Hecke gerade durchscheinend ist. */
export function gangboden(k: Bastler, z: Zufall): void {
  for (const g of HECKENGAENGE) {
    const { x, z: zz, b, t } = g, laengs = b > t;
    k.bei(amBoden(0, 0, 0), () => k.blatt(alsUmriss({ x0: x - b / 2 - (laengs ? 0.5 : 0), x1: x + b / 2 + (laengs ? 0.5 : 0), z0: zz - t / 2 - (laengs ? 0 : 0.5), z1: zz + t / 2 + (laengs ? 0 : 0.5) }), { farbe: '#6f6a4c', muster: 'stift', gross: 1.5, linie: 1.1 }, [], 0.006));
    // Jede Farbe auf ihrer eigenen Höhe: Wo zwei Blätter übereinander liegen, flackern sie sonst.
    for (let i = 0; i < Math.max(b, t) * 1.5; i++) k.bei(amBoden(x + (z() - 0.5) * (b - 0.3), 0.012 + (i % 3) * 0.005, zz + (z() - 0.5) * (t - 0.3), z() * 6.28), () => k.blatt(blattform(0.24), { farbe: ['#8a7a4a', '#5f7a4c', '#a8894f'][i % 3]!, linie: 0.8 }));
  }
}
/** Der dunklere Boden, auf dem hohes Gras steht, mit krummem Rand: Von oben ist es sofort eine Fläche. */
export function grasboden(k: Bastler, z: Zufall): void {
  for (const g of GRUEN) if (g.art === 'gras' && !g.wild) {
    const rand: P2[] = [], n = (l: number): number => Math.max(2, Math.round(l / 0.9));
    const seite = (ax: number, ay: number, bx: number, by: number): void => { const m = n(Math.hypot(bx - ax, by - ay)); for (let i = 0; i < m; i++) { const u = i / m, d = (z() - 0.3) * 0.3; rand.push([ax + (bx - ax) * u + Math.sign(by - ay) * d, ay + (by - ay) * u - Math.sign(bx - ax) * d]); } };
    const [x, y] = [g.b / 2, g.t / 2];
    seite(-x, -y, x, -y); seite(x, -y, x, y); seite(x, y, -x, y); seite(-x, y, -x, -y);
    const halt = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
    k.bei(amBoden(g.x, 0, g.z), () => k.blatt(rand.map(([px, py]): P2 => [halt(px, GRUND.x0 - g.x, GRUND.x1 - g.x), halt(py, g.z - (g.x > UMRISS.x0 && g.x < UMRISS.x1 ? UMRISS.z0 : GRUND.z1), g.z - GRUND.z0)]), { farbe: '#6d9a58', muster: 'stift', gross: 2, linie: 1, linienfarbe: FARBE.laubTief }, [], 0.008));
  }
}

/** Ein Busch, durch den man hindurchläuft: höher und lockerer als die Sträucher, in die man sich duckt, und voller Blüten. */
export function busch(k: Bastler, g: Gruen, z: Zufall, fein: boolean): void {
  const r = g.b / 2, h = GRUENHOCH.busch, n = fein ? 6 : 5;
  /** Ein Laubballen, unten offen: Dort schaut niemand hin. */
  const ballen = (q: number, ry: number, farbe: string): void => k.drehkoerper([[q * 0.8, -ry * 1.1], [q, 0], [q * 0.68, ry * 0.74], [0, ry]], n, { farbe, muster: 'stift', gross: 2, linie: 1.4 }, -1);
  // Zwei Büsche stehen halb im Bach: Ihr Schatten liegt über dem Wasser.
  k.bei(amBoden(g.x, 0.02, g.z), () => k.fleck(FLECK.rund, r + 0.5, r + 0.5, FARBE.loch, 0.4, 0.4));
  k.bei(lage(g.x, 0, g.z, z() * 6), () => k.stueck(() => {
    for (let i = 0; i < 6; i++) {
      const w = (i / 6) * 6.28 + z() * 0.3, q = r * (0.46 + z() * 0.06), y = h * (i % 2 ? 0.52 : 0.4);
      k.bei(lage(Math.sin(w) * (r - q), y, Math.cos(w) * (r - q)), () => ballen(q, h * 0.34, LAUB[i % 3]!));
    }
    for (const [x, zz, q] of [[0.26, 0.1, 0.52], [-0.28, -0.14, 0.48]] as const) k.bei(lage(x * r, h * 0.72, zz * r), () => ballen(q * r, h * 0.28, HELL[q > 0.5 ? 1 : 0]!));
    for (let i = 0; i < 10; i++) { const w = i * 2.4 + z() * 0.3, y = 0.35 + z() * 0.4, weit = r * (1.02 - 0.55 * Math.max(0, y - 0.45) / 0.3 * 0.6); k.bei(lage(Math.sin(w) * weit, h * y, Math.cos(w) * weit, w, -0.3), () => bluete(k, 0.15, i)); }
  }));
}
