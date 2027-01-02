/**
 * Oben auf dem Aquarium: ein silberner Rahmen mit einem Gitter darin, auf dem man steht und durch das man ins Wasser schaut, die offene Luke neben dem Filter, und was jemand hier oben liegen ließ.
 * Darüber reichen schlanke Pfosten bis zur Zimmerdecke, und an den beiden Wänden leuchten Röhren nach unten. Wo man steht und wo das Loch ist, sagt allein der Kern (`DECKEL` in aquarium.ts).
 *
 * Alles liegt flach oder steht am Rand: Bis zur Decke ist gerade Platz für eine Figur.
 */
import { BECKEN, DECKEL } from '@brauweg/schuhkarton-kern/jagd/aquarium';
import { MAUER } from '@brauweg/schuhkarton-kern/jagd/arena';

import { amBoden, lage, type Bastler } from '../../../modelle/stil-haus';
import { kasten, kreis, type Zufall } from '../formen';
import { fladen, LEUCHTET, papp, type P3 } from '../terrarien/bauteile';
import { R } from './mass';
import { silber, silberkasten, SILBERTIEF } from './silber';

const B = BECKEN, D = DECKEL, L = D.luke, OBEN = D.hoehe, UNTEN = D.hoehe - D.dicke;
/** So breit ist der Rahmen, und so breit sind die Leisten um die Luke. */
const RAND = 0.34, SAUM = 0.16;

export function baueDeckel(k: Bastler, w: Zufall, fein: boolean): void {
  rahmen(k, fein);
  gitter(k, fein);
  luke(k, fein);
  darueber(k, fein);
  kleinkram(k, w, fein);
}

function rahmen(k: Bastler, fein: boolean): void {
  const b = B.x1 - B.x0, t = B.z1 - B.z0, mx = (B.x0 + B.x1) / 2, mz = (B.z0 + B.z1) / 2;
  const leiste = (x: number, z: number, breit: number, tief: number): void => k.stueck(() => k.bei(lage(x, UNTEN, z), () => silberkasten(k, breit, D.dicke, tief, 1.4, fein)));
  leiste(mx, B.z0 + RAND / 2, b - 0.02, RAND); leiste(mx, B.z1 - RAND / 2 - 0.01, b - 0.02, RAND - 0.02);
  // Die kurzen Seiten liegen ein Haar tiefer als die langen: In derselben Höhe flackerten die Ecken.
  for (const x of [B.x0 + RAND / 2 + 0.01, B.x1 - RAND / 2 - 0.01]) k.stueck(() => k.bei(lage(x, UNTEN + 0.004, mz), () => k.quader(RAND - 0.02, D.dicke - 0.01, t - 2 * RAND, silber())));
  // Oben auf dem Rahmen ein Glanz quer durchs Blech und Schrauben.
  if (fein) k.bei(amBoden(0, OBEN + 0.008, 0), () => { for (let i = 0; i < 9; i++) { const x = B.x0 + 1 + i * 1.9; k.blatt([[x, -B.z0 - 0.03], [x + 0.3, -B.z0 - 0.03], [x + 0.14, -B.z0 - RAND + 0.03], [x - 0.16, -B.z0 - RAND + 0.03]], { farbe: '#f3f8fd', licht: [0.3, 0.3] }); } });
}

/** Stäbe in beide Richtungen. Nur ihre Oberseite und, wo man sie von der Seite sieht, ein zweites Blatt: Als Kästen wären es sechsmal so viele Dreiecke. */
function gitter(k: Bastler, fein: boolean): void {
  const x0 = B.x0 + RAND, x1 = B.x1 - RAND, z0 = B.z0 + RAND, z1 = B.z1 - RAND, weit = fein ? 0.52 : 0.8, dick = fein ? 0.05 : 0.065, stab = silber(0), dunkel = silber(0, SILBERTIEF);
  /** Ein Stab entlang x (`quer`) oder z, in so viele Stücke zerlegt, wie die Luke es verlangt. */
  const linie = (quer: boolean, bei: number): void => {
    const von = quer ? x0 : z0, bis = quer ? x1 : z1, a = (quer ? L.x0 : L.z0) - SAUM, e = (quer ? L.x1 : L.z1) + SAUM, trifft = quer ? bei > L.z0 - SAUM && bei < L.z1 + SAUM : bei > L.x0 - SAUM && bei < L.x1 + SAUM;
    for (const [p, q] of trifft ? [[von, a], [e, bis]] as const : [[von, bis]] as const) {
      if (q - p < 0.05) continue;
      const m = (p + q) / 2, l = q - p, y = OBEN - (quer ? 0.03 : 0.01);
      k.bei(quer ? amBoden(m, y, bei) : amBoden(bei, y, m, R), () => k.blatt(kasten(l, dick), stab));
      k.bei(quer ? lage(m, y - 0.028, bei) : lage(bei, y - 0.028, m, R), () => k.blatt(kasten(l, 0.05), dunkel));
    }
  };
  for (let x = x0 + weit / 2; x < x1; x += weit) linie(false, x);
  for (let z = z0 + weit; z < z1 - 0.1; z += weit * 1.6) linie(true, z);
}

function luke(k: Bastler, fein: boolean): void {
  const mx = (L.x0 + L.x1) / 2, mz = (L.z0 + L.z1) / 2, b = L.x1 - L.x0, t = L.z1 - L.z0;
  k.stueck(() => {
    for (const s of [-1, 1]) { k.bei(lage(mx, UNTEN + 0.01, mz + s * (t / 2 + SAUM / 2)), () => k.quader(b + 2 * SAUM, D.dicke - 0.006, SAUM, silber(1.3))); k.bei(lage(mx + s * (b / 2 + SAUM / 2), UNTEN + 0.01, mz), () => k.quader(SAUM, D.dicke - 0.012, t, silber(1.3))); }
    // Der leuchtende Rand sitzt innen im Loch: Oben läuft man darüber hinweg, und von unten zeigt er, wo es hinausgeht.
    const leuchtet = papp('#6dfff0', 0, LEUCHTET);
    for (const s of [-1, 1]) { k.bei(lage(mx, OBEN - 0.13, mz + s * (t / 2 - 0.012), s > 0 ? Math.PI : 0), () => k.blatt(kasten(b - 0.04, 0.1), leuchtet)); k.bei(lage(mx + s * (b / 2 - 0.012), OBEN - 0.13, mz, s > 0 ? -R : R), () => k.blatt(kasten(t - 0.04, 0.1), leuchtet)); }
    k.bei(amBoden(0, OBEN + 0.006, 0), () => { const g = 0.05; for (const [x0, x1, z0, z1] of [[L.x0 - g, L.x1 + g, L.z0 - g, L.z0], [L.x0 - g, L.x1 + g, L.z1, L.z1 + g], [L.x0 - g, L.x0, L.z0, L.z1], [L.x1, L.x1 + g, L.z0, L.z1]] as const) k.blatt([[x0, -z1], [x1, -z1], [x1, -z0], [x0, -z0]], leuchtet); });
  });
  // Zwei Flügel, ganz aufgeschlagen: Sie liegen links und rechts auf dem Gitter, man läuft darüber.
  for (const s of [-1, 1]) k.stueck(() => {
    const innen = s < 0 ? L.x0 - SAUM : L.x1 + SAUM, g = 0.72;
    k.bei(lage(innen + s * (g / 2 + 0.04), OBEN + 0.006, mz), () => {
      k.quader(g, 0.03, t - 0.06, silber(1.3, '#b9c7d6'));
      k.bei(amBoden(0, 0.036, 0), () => { for (const [u, v] of (fein ? [[-0.18, -0.38], [0.18, -0.38], [-0.18, 0.02], [0.18, 0.02], [-0.18, 0.42], [0.18, 0.42]] as const : [])) k.zug([[u - 0.07, v - 0.07], [u + 0.07, v + 0.07]], SILBERTIEF, 3); });
      k.schlauch([[s * 0.22, 0.03, -0.16], [s * 0.22, 0.085, -0.13], [s * 0.22, 0.085, 0.13], [s * 0.22, 0.03, 0.16]], 0.022, fein ? 6 : 4, papp('#ff8f6b', 1));
    });
    if (fein) for (const z of [-0.45, 0.45]) k.bei(lage(innen, OBEN + 0.03, mz + z - 0.09, 0, R), () => k.drehkoerper([[0, 0], [0.035, 0], [0.035, 0.18], [0, 0.18]], fein ? 7 : 5, silber(1.1)));
  });
}

/** Vom Deckel bis zur Zimmerdecke: dünne Pfosten an den beiden freien Kanten und oben ein Balken. In den Ecken an den Wänden hängen die Röhren. */
function darueber(k: Bastler, fein: boolean): void {
  const decke = MAUER.hoehe - 0.02, hoch = decke - OBEN, balken = 0.1;
  // Am Kabel, wo man über die Kante steigt, steht keiner.
  for (const [x, z] of [[B.x0 + 0.1, B.z0 + 0.1], [51.2, B.z0 + 0.1], [59.9, B.z0 + 0.1], [B.x1 - 0.1, B.z0 + 0.1], [B.x0 + 0.1, B.z1 - 0.1]] as const) k.stueck(() => k.bei(lage(x, OBEN - 0.01, z), () => silberkasten(k, 0.09, hoch - balken + 0.02, 0.09, fein ? 1.1 : 0, false)));
  k.stueck(() => k.bei(lage((B.x0 + B.x1) / 2, decke - balken, B.z0 + 0.1), () => silberkasten(k, B.x1 - B.x0 - 0.04, balken, 0.16, 1.2, fein)));
  k.stueck(() => k.bei(lage(B.x0 + 0.1, decke - balken, (B.z0 + B.z1) / 2 + 0.08), () => k.quader(0.16, balken - 0.006, B.z1 - B.z0 - 0.2, silber(fein ? 1.2 : 0))));
  const roehre = (x: number, z: number, dreh: number, lang: number): void => k.stueck(() => k.bei(lage(x, decke, z, dreh), () => {
    k.bei(lage(0, -0.09, 0), () => k.quader(lang, 0.085, 0.24, silber(fein ? 1.2 : 0)));
    k.bei(lage(-lang / 2 + 0.08, -0.13, 0, 0, 0, -R), () => k.drehkoerper([[0, 0], [0.045, 0], [0.045, lang - 0.16], [0, lang - 0.16]], fein ? 7 : 5, papp('#e9ffff', 0, [0.95, 1])));
  }));
  for (const x of [50.2, 54.6, 59.0]) roehre(x, B.z1 - 0.16, 0, 3.9);
  roehre(B.x1 - 0.16, 60.3, R, 4.2);
}

function kleinkram(k: Bastler, w: Zufall, fein: boolean): void {
  const n = fein ? 11 : 7, pfuetze = (x: number, z: number, b: number, t: number, nr: number): void => k.bei(amBoden(x, OBEN + 0.014 + nr * 0.0015, z, nr), () => { k.blatt(fladen(b, t, n + 2, 0.16, nr), { farbe: '#8fe0ea', linie: 0.9, licht: [0.1, 0.2] }); k.blatt(fladen(b * 0.34, t * 0.2, 7, 0.1, nr).map(([u, v]) => [u - b * 0.14, v + t * 0.16] as const), { farbe: '#f2ffff', licht: [0.3, 0.3] }, [], 0.006); });
  // Rings um die Luke ist es nass, und eine Spur aus Tropfen führt zum Kabel.
  for (const [i, [x, z, b, t]] of ([[59.15, 62.2, 0.9, 0.6], [60.8, 61.75, 1.1, 0.5], [62.95, 62.35, 0.6, 0.8], [57.7, 60.5, 0.5, 0.36]] as const).entries()) pfuetze(x, z, b, t, i);
  for (let i = 0; i < (fein ? 9 : 4); i++) { const u = i / 9, x = 59 - u * 3.3 + (w() - 0.5) * 0.5, z = 61.6 - u * 3.4 + (w() - 0.5) * 0.5; k.bei(amBoden(x, OBEN + 0.012, z), () => k.blatt(kreis(0.05 + w() * 0.05, 6), { farbe: '#8fe0ea', licht: [0.1, 0.2] })); }
  // In der Ecke links hinten, wo niemand entlangmuss: Futterdose mit Fischgesicht, daneben ist etwas herausgefallen.
  k.stueck(() => k.bei(lage(47.75, OBEN, 63.3, 2.3), () => {
    k.drehkoerper([[0, 0.012], [0.24, 0.012], [0.24, 0.46], [0, 0.46]], n, papp('#ff8f6b', 1.4), 0.8); k.drehkoerper([[0, 0.46], [0.255, 0.46], [0.255, 0.53], [0, 0.54]], n, silber(1.2), 0.8); k.drehkoerper([[0.245, 0.1], [0.245, 0.36]], n, papp('#fff3d6', 0));
    k.bei(lage(0, 0.23, 0.262), () => { k.blatt([[-0.12, 0], [-0.02, 0.075], [0.08, 0.02], [0.14, 0.07], [0.14, -0.07], [0.08, -0.02], [-0.02, -0.075]], { farbe: '#3f9aa6', linie: 1 }); k.blatt(kreis(0.016, 6).map(([a, b]) => [a - 0.06, b + 0.015] as const), { farbe: '#1f1930' }, [], 0.006); });
  }));
  for (let i = 0; i < (fein ? 6 : 3); i++) k.bei(amBoden(48.25 + w() * 0.5, OBEN + 0.013 + i * 0.001, 62.75 + w() * 0.5, w() * 6), () => k.blatt(kreis(0.035, 5), { farbe: ['#d9566f', '#e8a53f', '#7fb04f'][i % 3]! }));
  // Der Kescher liegt an der Südkante.
  k.stueck(() => k.bei(lage(52.6, OBEN + 0.05, 63.3, 0.06), () => {
    k.schlauch([[-1.15, 0, 0], [0.45, 0, 0]], 0.03, 5, papp('#3f8fc4', 1)); k.schlauch(Array.from({ length: fein ? 11 : 8 }, (_, i, l = fein ? 10 : 7): P3 => { const a = (i / l) * 2 * Math.PI; return [0.78 - Math.cos(a) * 0.34, 0.01, Math.sin(a) * 0.26]; }), 0.024, 5, silber(1));
    k.bei(amBoden(0.78, -0.025, 0), () => { k.blatt(kreis(0.3, 10).map(([a, b]) => [a * 1.1, b * 0.84] as const), { farbe: '#9fe8c8' }); for (const u of [-0.16, 0, 0.16]) { k.zug([[u - 0.1, -0.2], [u + 0.1, 0.2]], '#4fa88a', 1.6, 0.004); k.zug([[u + 0.1, -0.2], [u - 0.1, 0.2]], '#4fa88a', 1.6, 0.004); } });
  }));
  // Ein Thermometer klemmt am Rahmen und reicht ins Wasser hinab.
  k.stueck(() => k.bei(lage(B.x1 - RAND - 0.07, OBEN - 0.85, 59.2, -R), () => { k.blatt([[-0.09, 0], [0.09, 0], [0.09, 0.95], [-0.09, 0.95]], { farbe: '#fff8e8', linie: 1.2 }); k.blatt([[-0.025, 0.1], [0.025, 0.1], [0.025, 0.62], [-0.025, 0.62]], { farbe: '#e0503f', licht: LEUCHTET }, [], 0.006); for (let i = 0; i < 5; i++) k.zug([[0.035, 0.2 + i * 0.13], [0.075, 0.2 + i * 0.13]], '#5d5668', 1.6, 0.006); }));
}
