/**
 * Das Eichhörnchen, auf dem man aus dem Wildgarten reitet: so groß wie ein Pony für den, der aufsitzt, mit Fliegerbrille und Schal. Es sitzt im Garten vor seinem Kobel
 * (fluchtorte.ts) und springt im Film durch die Wipfel (flucht/wild.ts). Hier stehen Form und Haltung, sonst nichts.
 *
 * Vorn ist +z, der Ursprung liegt am Boden unter der Mitte. Gebaut ist es, wie es läuft; sitzt es, richtet sich der Leib um die Hüfte auf und die Hinterpfoten bleiben stehen.
 */
import { Matrix4, type Bone } from 'three';

import { amBoden, FARBE, FLECK, lage, mische, type Anstrich, type Bastler, type P2 } from '../../../modelle/stil-haus';
import { kreis } from '../formen';

const R = Math.PI / 2;
const FELL = '#c4622d', FELLTIEF = '#a64d22', FELLHELL = '#e08a4a', BAUCH = '#fbeed6', SCHAL = '#3f9aa3';
const fell = (farbe = FELL, linie = 1.4): Anstrich => ({ farbe, muster: 'flausch', linie }), glatt = (farbe: string, linie = 1.1): Anstrich => ({ farbe, muster: 'stift', linie });

/** Hier sitzt man auf: so hoch und so weit hinter der Mitte, wenn es läuft. */
export const EICHHORNSITZ = { y: 0.98, z: 0.2 } as const;
/** Um diesen Punkt richtet es sich auf. */
const HUEFTE = { y: 0.46, z: -0.5 } as const, AUFRECHT = 1.12;
const HALS = { y: 0.86, z: 0.62 } as const, STEISS = { y: 0.74, z: -0.86 } as const, SCHULTER = { x: 0.27, y: 0.56, z: 0.5 } as const, KNIE = { x: 0.33, y: 0.5, z: -0.5 } as const;
/** Der Schwanz hängt in vier Stücken aneinander und schwingt deshalb nach: Länge und Dicke jedes Stücks. */
const SCHWANZ = [[0.34, 0.22], [0.44, 0.34], [0.46, 0.42], [0.36, 0.36]] as const;

export interface Eichhornglieder { leib: Bone; kopf: Bone; brille: Bone; lider: Bone; schwanz: readonly Bone[]; arme: readonly [Bone, Bone]; beine: readonly [Bone, Bone]; schal: Bone; nuss: Bone }
export const eichhornknochen = (g: Eichhornglieder): Bone[] => [g.leib, g.kopf, g.brille, g.lider, ...g.schwanz, ...g.arme, ...g.beine, g.schal, g.nuss];

/** Eine Haselnuss, die Spitze nach oben, `r` dick: das, womit man es lockt. */
export function haselnuss(k: Bastler, r: number, n = 9): void {
  k.drehkoerper([[0, -r * 0.95], [r * 0.62, -r * 0.86], [r, -r * 0.2], [r * 0.9, r * 0.42], [r * 0.42, r * 0.98], [0, r * 1.2]], n, { farbe: '#b8763a', muster: 'dielen', linie: 1.3 }, -1);
  // Unten sitzt sie noch in ihrem Hütchen, und das ist wie immer zerzaust.
  k.drehkoerper(Array.from({ length: 4 }, (_, i): P2 => [r * [0.3, 0.86, 1.1, 1.04][i]!, r * [-1.06, -0.86, -0.28, -0.12][i]!]), n, glatt('#8fae5a', 1.1), 0.2);
  for (let i = 0; i < 7; i++) { const w = (i / 7) * Math.PI * 2; k.bei(lage(Math.cos(w) * r * 1.05, -r * 0.2, Math.sin(w) * r * 1.05, R - w, 0.25), () => { const z: P2[] = [[-r * 0.3, 0], [r * 0.3, 0], [r * 0.05, r * (0.5 + 0.18 * (i % 2))]]; k.blatt(z, glatt('#a5c46c', 0.8)); k.blatt(z, glatt('#7f9e4d', 0), [], -0.006, true); }); }
  k.linie([-r * 0.3, r * 0.5, r * 0.74], [-r * 0.42, -r * 0.02, r * 0.94], 1.6, '#e3b27a');
}

export function baueKopf(k: Bastler, n: number): void {
  k.bei(lage(0, 0.2, 0.2), () => {
    k.kugel(0.39, n + 3, fell(), 0.36);
    // Backen wie zwei Tennisbälle, darunter das helle Kinn.
    for (const s of [-1, 1]) k.bei(lage(s * 0.19, -0.13, 0.15), () => k.kugel(0.21, n, fell(BAUCH, 1.1), 0.18));
    k.bei(lage(0, -0.05, 0.3), () => k.kugel(0.17, n, fell(BAUCH, 0), 0.14));
    k.bei(lage(0, 0.03, 0.47), () => k.kugel(0.062, 7, glatt('#5b2f2b', 1), 0.048));
    k.linie([0, -0.02, 0.475], [0, -0.1, 0.46], 1.8, '#5b2f2b');
    // Zwei Zähne, auf die es stolz ist.
    for (const s of [-1, 1]) k.bei(lage(s * 0.038, -0.2, 0.435, 0, 0.08), () => k.quader(0.066, 0.11, 0.03, { farbe: '#fffdf4', linie: 0.9, licht: [0.2, 0.3] }));
    for (const s of [-1, 1]) {
      k.bei(lage(s * 0.215, 0.09, 0.27, s * 0.62), () => {
        k.kugel(0.105, 9, { farbe: FARBE.tinte, linie: 1 }, 0.125);
        k.bei(lage(0.028, 0.045, 0.084), () => k.kugel(0.034, 6, { farbe: '#ffffff', linie: 0, licht: [0.6, 0.9] })); k.bei(lage(-0.03, -0.035, 0.094), () => k.kugel(0.016, 5, { farbe: '#ffffff', linie: 0, licht: [0.5, 0.8] }));
      });
      for (const w of [-0.3, 0, 0.28]) k.linie([s * 0.2, -0.1, 0.36], [s * 0.6, -0.1 + w * 0.42, 0.3], 0.9, '#6b3a24');
      // Pinselohren.
      k.bei(lage(s * 0.23, 0.3, -0.05, s * 0.5, -0.12, s * -0.24), () => {
        const ohr: P2[] = [[-0.12, -0.04], [0.12, -0.04], [0.13, 0.16], [0.02, 0.36], [-0.11, 0.16]];
        k.platte(ohr, 0.05, fell(FELL, 1.3), fell(FELLTIEF, 1.1), fell(FELLTIEF, 0)); k.blatt(ohr.map(([x, y]): P2 => [x * 0.55, y * 0.66 + 0.02]), fell('#eeb08a', 0), [], 0.008);
        for (const [x, w] of [[-0.03, 0.22], [0.02, 0], [0.06, -0.24]] as const) k.schlauch([[x, 0.3, -0.02], [x - w * 0.12, 0.44, -0.03], [x - w * 0.34, 0.56, -0.06]], (t) => 0.034 - t * 0.03, 4, fell(FELLTIEF, 0.8));
      });
    }
  });
}
/** Die Fliegerbrille, um die Augen gebaut. Hochgeschoben sitzt sie auf der Stirn. */
function baueBrille(k: Bastler, n: number): void {
  const leder = glatt('#6a4630', 1.1);
  for (const s of [-1, 1]) k.bei(lage(s * 0.2, 0.3, 0.52, s * 0.52, R), () => {
    k.drehkoerper([[0.15, 0], [0.175, 0.03], [0.17, 0.09], [0.125, 0.1], [0.125, 0.07], [0, 0.07]], n + 3, glatt('#e0b04a', 1.3), 0.4);
    k.bei(lage(0, 0.075, 0, 0, -R), () => { k.blatt(kreis(0.124, 14), { farbe: '#8fd6e6', linie: 0, licht: [0.18, 0.3] }, [], 0.004); k.zug([[-0.06, 0.02], [0.02, 0.075]], '#ffffff', 3, 0.012); k.zug([[-0.02, -0.03], [0.06, 0.03]], '#ffffff', 2, 0.012); });
  });
  k.schlauch([[-0.07, 0.31, 0.59], [0, 0.325, 0.61], [0.07, 0.31, 0.59]], 0.03, 5, leder);
  for (const s of [-1, 1]) k.schlauch([[s * 0.31, 0.31, 0.44], [s * 0.4, 0.31, 0.24], [s * 0.33, 0.3, 0], [0, 0.3, -0.17]], 0.032, 5, leder);
}

/** `neu` legt die Knochen an, `n` sind die Ecken einer Rundung. */
export function baueEichhorn(k: Bastler, neu: (name: string) => Bone, n: number): Eichhornglieder {
  const g: Eichhornglieder = { leib: neu('leib'), kopf: neu('kopf'), brille: neu('brille'), lider: neu('lider'), schwanz: SCHWANZ.map((_, i) => neu(`schwanz${i}`)), arme: [neu('arm0'), neu('arm1')], beine: [neu('bein0'), neu('bein1')], schal: neu('schal'), nuss: neu('nuss') };
  k.an(g.leib, () => {
    k.bei(lage(0, 0.6, -0.92, 0, R - 0.1), () => k.drehkoerper([[0, 0], [0.28, 0.05], [0.44, 0.3], [0.43, 0.62], [0.36, 0.98], [0.32, 1.28], [0.2, 1.52], [0, 1.6]], n + 2, fell(), -1));
    k.bei(lage(0, 0.53, 0.02, 0, 0.06), () => k.bei(new Matrix4().makeScale(0.74, 0.86, 1.72), () => k.kugel(0.41, n + 1, fell(BAUCH, 0))));
    k.bei(lage(0, 0.68, 0.6), () => k.kugel(0.25, n, fell(BAUCH, 1), 0.27));
    // Drei dunkle Streifen über den Rücken, so schief, wie man sie malt.
    for (const x of [-0.13, 0, 0.13]) k.linie([x, 1.03 - Math.abs(x) * 0.24, -0.42], [x * 0.8, 0.99 - Math.abs(x) * 0.2, 0.28], 2.2, FELLTIEF);
  });
  k.an(g.kopf, () => baueKopf(k, n));
  k.an(g.brille, () => baueBrille(k, n));
  // Zu sehen, wenn es blinzelt: zwei Deckel aus Fell über den Augen.
  k.an(g.lider, () => { for (const s of [-1, 1]) k.bei(lage(s * 0.222, 0.29, 0.475, s * 0.62), () => k.kugel(0.115, 8, fell(FELLHELL, 1), 0.135)); });
  SCHWANZ.forEach(([l, r], i) => k.an(g.schwanz[i]!, () => {
    const innen = i === 0 ? 0.16 : SCHWANZ[i - 1]![1] * 0.86;
    k.drehkoerper([[0, -0.1], [innen * 0.8, -0.04], [r, l * 0.5], [i === 3 ? r * 0.72 : r * 0.94, l], [i === 3 ? r * 0.3 : r * 0.5, l + r * 0.42], [0, l + r * (i === 3 ? 0.75 : 0.55)]], n + 1, fell(i === 3 ? '#efb27a' : i === 2 ? FELLHELL : FELL, 1.4), -1);
    // Der helle Streifen auf der Unterseite, und ein paar Haare stehen immer ab.
    for (const s of [-1, 1]) k.bei(lage(s * r * 0.86, l * 0.55, -r * 0.24, 0, 0, s * -0.7), () => { const b: P2[] = [[-0.09, 0], [0.09, 0], [0.02, 0.22]]; k.blatt(b, fell(i > 1 ? '#efb27a' : FELLHELL, 1)); k.blatt(b, fell(FELLHELL, 0), [], -0.006, true); });
  }));
  g.arme.forEach((b, i) => { const s = i ? -1 : 1; k.an(b, () => {
    k.schlauch([[0, 0.02, 0], [s * 0.03, -0.18, 0.05], [s * 0.01, -0.36, 0.03], [0, -0.5, 0.06]], (t) => 0.125 - t * 0.05, 7, fell(FELL, 1.2));
    k.bei(lage(0, -0.52, 0.1), () => { k.kugel(0.09, 7, fell(FELLTIEF, 1), 0.06); for (const x of [-0.045, 0, 0.045]) k.bei(lage(x, -0.02, 0.07), () => k.kugel(0.03, 5, fell(FELLTIEF, 0.8))); });
  }); });
  g.beine.forEach((b, i) => { const s = i ? -1 : 1; k.an(b, () => {
    k.bei(lage(s * 0.04, -0.08, 0), () => k.bei(new Matrix4().makeScale(0.62, 1.05, 1.1), () => k.kugel(0.31, n, fell(FELL, 1.3))));
    k.bei(lage(s * 0.05, -0.44, 0.1), () => { k.bei(new Matrix4().makeScale(0.62, 0.42, 1.5), () => k.kugel(0.17, 8, fell(FELLTIEF, 1.1))); for (const x of [-0.06, 0, 0.06]) k.bei(lage(x, -0.01, 0.25), () => k.kugel(0.04, 5, fell(FELLTIEF, 0.8))); });
  }); });
  // Der Schal: ein Wulst um den Hals und zwei Enden, die im Wind liegen.
  k.an(g.schal, () => {
    const stoff: Anstrich = { farbe: SCHAL, muster: 'stoff', linie: 1.3 };
    k.bei(lage(0, 0, 0, 0, R - 0.5), () => k.schlauch([...kreis(0.29, 12), [0.29, 0] as P2].map(([x, z]) => [x, 0, z] as const), 0.075, 6, stoff));
    for (const [w, l] of [[0.16, 0.86], [-0.12, 0.66]] as const) k.bei(lage(w, 0.2, -0.22, Math.PI + w * 1.6, -0.12), () => k.bei(amBoden(0, 0, 0, Math.PI), () => {
      const b: P2[] = [[-0.08, 0], [0.08, 0], [0.12, l * 0.5], [0.1, l], [0.05, l - 0.06], [0, l + 0.02], [-0.05, l - 0.06], [-0.1, l], [-0.06, l * 0.5]];
      k.blatt(b, stoff); k.blatt(b, { ...stoff, linie: 0 }, [], -0.01, true); k.zug([[-0.09, l * 0.8], [0.1, l * 0.8]], FARBE.creme, 4, 0.008); k.zug([[-0.09, l * 0.68], [0.1, l * 0.68]], FARBE.creme, 2.4, 0.008);
    }));
  });
  k.an(g.nuss, () => haselnuss(k, 0.21, n));
  return g;
}

export interface Eichhornlage {
  /** 0 läuft auf allen vieren, 1 sitzt aufrecht. */
  sitzt: number;
  /** Sekunden; danach laufen Atem, Schwanz und Nase. */
  t: number;
  /** −1 zieht im Lauf die Beine unter sich, 1 streckt sie im Sprung weit von sich. */
  streckt?: number;
  kopfGier?: number;
  kopfNick?: number;
  /** 0 bis 1: So hoch hält es die Nuss vors Maul und nagt. */
  frisst?: number;
  /** 0: Die Brille sitzt auf der Stirn, 1: vor den Augen. */
  brille?: number;
  blinzelt?: boolean;
  /** Steht im Wind: Schwanz und Schal legen sich nach hinten. */
  wind?: number;
}
const LEER = new Matrix4().makeScale(0, 0, 0), M = new Matrix4();
/** Setzt alle Glieder; `ort` ist der Punkt am Boden unter ihm. */
export function stelleEichhorn(g: Eichhornglieder, ort: Matrix4, { sitzt, t, streckt = 0, kopfGier = 0, kopfNick = 0, frisst = 0, brille = 0, blinzelt = false, wind = 0 }: Eichhornlage): void {
  const atmet = Math.sin(t * 3.1) * 0.012, auf = AUFRECHT * sitzt;
  // Um die Hüfte aufrichten; die steht im Sitzen etwas tiefer.
  const leib = g.leib.matrix.copy(ort).multiply(lage(0, HUEFTE.y - 0.06 * sitzt, HUEFTE.z, 0, -auf + 0.16 * streckt * (1 - sitzt))).multiply(lage(0, -HUEFTE.y, -HUEFTE.z)).multiply(M.makeScale(1 + atmet, 1 + atmet, 1));
  g.kopf.matrix.copy(leib).multiply(lage(0, HALS.y, HALS.z - 0.06 * sitzt, kopfGier, auf * 0.94 + kopfNick + (frisst > 0 ? 0.05 * Math.sin(t * 24) * frisst : 0) - 0.1 * streckt * (1 - sitzt), Math.sin(t * 1.3) * 0.05 * sitzt));
  // Hochgeschoben kippt sie um die Ohren nach oben und hinten.
  const hoch = 1 - brille;
  g.brille.matrix.copy(g.kopf.matrix).multiply(lage(0, 0.2, 0.2, 0, -0.62 * hoch)).multiply(M.makeScale(1 - 0.1 * hoch, 1 - 0.14 * hoch, 1 - 0.06 * hoch)).multiply(lage(0, -0.2 + 0.03 * hoch, -0.2 - 0.02 * hoch));
  if (blinzelt) g.lider.matrix.copy(g.kopf.matrix); else g.lider.matrix.copy(LEER);
  // Im Sitzen steht der Schwanz wie ein Fragezeichen hinter ihm, im Lauf weht er in einem Bogen nach.
  let am = M.copy(leib).multiply(lage(0, STEISS.y - 0.12 * sitzt, STEISS.z, 0, 0)).clone();
  const biegt = [mische(-1.75, 0.62, sitzt), mische(0.62, 0.5, sitzt), mische(0.3, 0.16, sitzt), mische(-0.5, -0.95, sitzt)];
  g.schwanz.forEach((b, i) => {
    const schwung = Math.sin(t * mische(7.5, 1.9, sitzt) - i * 0.9) * mische(0.13, 0.07, sitzt), quer = Math.sin(t * 1.4 - i * 0.7) * 0.09, flach = i === 0 ? -0.18 * wind : -0.16 * wind;
    am = am.multiply(lage(0, i ? SCHWANZ[i - 1]![0] : 0, 0, 0, biegt[i]! + schwung + flach + (i === 0 ? 0.35 * streckt * (1 - sitzt) : 0), quer));
    b.matrix.copy(am);
  });
  g.arme.forEach((b, i) => {
    const s = i ? -1 : 1, lauf = -0.1 - 1.25 * streckt + 0.12 * s * Math.sin(t * 19) * (1 - Math.abs(streckt));
    // Beim Nagen kommen beide Pfoten vor dem Maul zusammen.
    b.matrix.copy(leib).multiply(lage(s * mische(SCHULTER.x, SCHULTER.x - 0.05, frisst), SCHULTER.y, SCHULTER.z, s * -0.34 * sitzt * frisst, mische(lauf, mische(-0.2, -1.12, frisst) + 0.3, sitzt), s * mische(0.05, -0.3 * frisst, sitzt)));
  });
  g.beine.forEach((b, i) => {
    const s = i ? -1 : 1, lauf = 0.1 + 1.2 * streckt;
    if (sitzt > 0.5) b.matrix.copy(ort).multiply(lage(s * (KNIE.x + 0.02), KNIE.y - 0.02, KNIE.z + 0.06, s * 0.3)); else b.matrix.copy(leib).multiply(lage(s * KNIE.x, KNIE.y, KNIE.z, 0, lauf));
  });
  g.schal.matrix.copy(leib).multiply(lage(0, HALS.y - 0.02, HALS.z - 0.04, Math.sin(t * 5.1) * 0.12 * (0.3 + wind), auf * 0.9 + Math.sin(t * 9) * 0.08 * wind - 0.7 * (1 - wind) * 0.6));
  if (frisst > 0) g.nuss.matrix.copy(g.kopf.matrix).multiply(lage(0, mische(-0.4, -0.13, frisst), 0.62, t * 0.7, 0.35)); else g.nuss.matrix.copy(LEER);
}
/** Der Schatten unter ihm; er gehört an ein eigenes Gelenk oder an den Boden, auf dem es sitzt. */
export const eichhornschatten = (k: Bastler, y = 0.05): void => k.bei(amBoden(0, y, -0.1), () => k.fleck(FLECK.rund, 0.62, 1.05, FARBE.tinte, 0.34, 0.34));
