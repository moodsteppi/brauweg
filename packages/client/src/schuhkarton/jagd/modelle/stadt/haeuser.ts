/**
 * Die Häuser von Tropfstadt: gebaut aus dem, was in einem Badezimmer herunterfällt, und aus dem, was vom Raumschiff übrig ist. Welches wo steht, in welcher Farbe und mit welchem Laden, sagt
 * `stadtplan` im Kern; die Körper stehen im Grundriss, hier kommt nur das Bild dazu. Oben schließt jedes genau dort ab, wo man steht.
 *
 * An welchem Ende der Stadt man ist, sieht man jedem Haus an. Am Rand stehen schmale Türme aus Seife, Fliesen, Messing und Flakons, gerade und blank, mit Balkonen und
 * großen Fenstern. Unter dem Bauch lehnen niedrige Hütten aus Pappe, Wattestäbchen, Folie und Kronkorken aneinander, schief, geflickt und bis an die Emaille aufgestockt.
 *
 * Jedes wird für sich gebaut: Null ist die Mitte am Fuß, vorn ist +z, x zeigt nach rechts, wenn man hinausschaut.
 */
import { AUFBAUTEN, BAUSTOFFE, THEKE, type Bauplatz, type Hausplan, type Kistenbau, type Rundbau } from '@brauweg/schuhkarton-kern/jagd/stadt';

import { FLECK, lage, mische, wuerfel, type Anstrich, type Bastler, type P2 } from '../../../modelle/stil-haus';
import { kasten, kreis, type Zufall } from '../formen';
import { BUNT, glatt, glueht, HOLZ, MESSING, papp, R, STEINLICHT, WARM } from './bau';
import { klappe, marktstand, regal, schild, vordach, ware } from './laeden';
import { balkon, fensterchen } from './markt';

const TON: Readonly<Record<Kistenbau | Rundbau, readonly string[]>> = {
  seife: ['#f3b9c6', '#bfe3d0', '#c9c4ec', '#f7e3a6', '#b9dcec', '#f2cdb0'], fliesen: ['#b9d6de', '#cfe3d6', '#e9d3dc', '#e6e0c4', '#c4cfe6', '#f0ece2'], messing: ['#dcaa50', '#d39a4c', '#e2b765', '#cfa25a', '#d8a866', '#c9954a'], flakon: ['#f0a9c4', '#a9d8e8', '#c9b4ee', '#f7d79a', '#a9e0c4', '#f4b8a0'],
  schachtel: ['#d9674e', '#d9a24a', '#5f86a4', '#7fa36e', '#b67fb0', '#c99a62'], platine: ['#3f8a66', '#2f6f8a', '#5a4a94', '#3f7d4f', '#8a3f5c', '#2f7d78'], schwamm: ['#e2c25a', '#e29a5a', '#8fb97c', '#dc8fa6', '#84b2c6', '#d6c8a0'], handtuch: ['#c97360', '#6a93b0', '#d6a24a', '#84a878', '#a67eac', '#dcc8ae'],
  batterien: ['#b8483c', '#4d4668', '#2f7d78', '#c98840', '#5f6fa0', '#668f5c'], folie: ['#c8d2d9', '#d9c08a', '#b9c8d8', '#d8b4b0', '#bcd0c4', '#c9c0d8'], watte: ['#e7a9bd', '#9fc4da', '#f1e8d6', '#b9d8ae', '#cdb6e2', '#f0cf96'],
  shampoo: ['#7fc9b8', '#e79ab4', '#8fb0e0', '#eab04a', '#a48fd0', '#f0855c'], tiegel: ['#7fb7c9', '#c78ac0', '#9ccb86', '#e2694f', '#f0e3c4', '#6d7fc0'], tube: ['#fbf7ec', '#dff1f4', '#ffe9ef', '#eaf5dc', '#fff1cf', '#e8e4f7'], lockenwickler: ['#f19ab4', '#9fd8c4', '#c9a4e0', '#f7cf6a', '#8fc6de', '#f2a07a'], badekugel: ['#f3a9c0', '#b7a4e6', '#a6dcc8', '#f7d77a', '#9cc9ee', '#f2b48c'],
  klorolle: ['#cfa87a', '#c29562', '#d2b48e', '#bd9068', '#d6b892', '#c69e78'], becher: ['#d6a04a', '#5f86a4', '#d98f70', '#e0dace', '#845a92', '#6aa090'], kronkorken: ['#c2604f', '#5f8fae', '#6f9f63', '#d9a24a', '#8a5a9a', '#b9c4cf'],
};
const zweiter = (ton: number, n: number): string => BUNT[(ton * 3 + n) % 8]!;

/** Das Verkaufsfenster in der Vorderwand; dahinter ist ein kleiner heller Raum, in dem jemand steht. */
interface Loch { x0: number; x1: number; y0: number; y1: number; tief: number }
interface Haus { b: number; t: number; h: number; arm: boolean; spitz: boolean; /** Obendrauf steht noch etwas. */ voll?: boolean; loch: Loch | null; /** Rundes hat vorn und hinten nicht denselben Halbmesser wie zur Seite. */ platt: number }

/** Baut ein Haus samt Laden. */
export function baueHaus(k: Bastler, p: Bauplatz, plan: Hausplan, fein: boolean): void {
  const z = wuerfel(plan.samen), quer = p.front[0] !== 0, b = (quer ? p.t : p.b) - 0.02, t = (quer ? p.b : p.t) - 0.02, arm = p.viertel === 'arm', seite = p.theke ? (p.theke.x - p.x) * p.front[1] - (p.theke.z - p.z) * p.front[0] : 0;
  const loch: Loch | null = p.theke ? { x0: seite - 0.42, x1: seite + 0.42, y0: THEKE.h - 0.02, y1: Math.min(p.h - 0.12, 1.38), tief: Math.min(t - 0.08, 0.6) } : null;
  k.bei(lage(p.x, p.y0, p.z, Math.atan2(p.front[0], p.front[1])), () => {
    if (p.immer === 'stand') { marktstand(k, plan.laden!, plan.ton, z, fein); return; }
    if (p.immer) return;
    k.bei(lage(0, 0.013, 0, 0, -R), () => k.fleck(FLECK.kasten, b / 2 + 0.3, t / 2 + 0.3, '#0c0a1c', arm ? 0.5 : 0.36, 0));
    // Unter dem Bauch steht nichts gerade.
    k.bei(lage(0, 0, 0, 0, 0, arm ? (z() - 0.5) * 0.07 : 0), () => huelle(k, p.form, plan, { b, t, h: p.h, arm, spitz: p.spitz, voll: AUFBAUTEN.some((e) => e.auf === p.id), loch, platt: t / b }, z, fein));
    if (loch) laden(k, plan, loch, p.h, t, arm, z, fein);
  });
}
/** Was unter dem Bauch noch obendrauf passt: ein Schlafplatz bis an die Emaille, aus einem anderen Baustoff als das Haus darunter. */
export function baueAufbau(k: Bastler, p: Bauplatz, plan: Hausplan, fein: boolean): void {
  const a = AUFBAUTEN.find((e) => e.auf === p.id);
  if (!a) return;
  const z = wuerfel(plan.samen ^ 0x51f1), stoffe = BAUSTOFFE.arm.kiste.filter((s) => s !== plan.bau), quer = p.front[0] !== 0, b = (quer ? a.z1 - a.z0 : a.x1 - a.x0) - 0.05, t = (quer ? a.x1 - a.x0 : a.z1 - a.z0) - 0.05;
  k.bei(lage((a.x0 + a.x1) / 2, a.y0 + 0.012, (a.z0 + a.z1) / 2, Math.atan2(p.front[0], p.front[1]) + (z() - 0.5) * 0.09), () => huelle(k, 'kiste', { ...plan, bau: stoffe[Math.floor(z() * stoffe.length)]!, ton: (plan.ton + 3) % 6 }, { b, t, h: a.y - a.y0 - 0.03, arm: true, spitz: true, loch: null, platt: 1 }, z, fein));
}
function huelle(k: Bastler, form: Bauplatz['form'], plan: Hausplan, h: Haus, z: Zufall, fein: boolean): void {
  if (form === 'kiste') kiste(k, plan, h, z, fein); else k.bei(lage(0, 0, 0).scale({ x: 1, y: 1, z: h.platt } as never), () => rund(k, plan, h, z, fein));
  beiwerk(k, form, plan, h, z, fein);
}

// ---------------------------------------------------------------- Kisten

const INNEN: Anstrich = { farbe: '#f7dca8', muster: 'stift', linie: 0.8, licht: [0.1, 0.3] };
/** Ist an dieser Stelle der Vorderwand noch Wand, mit so viel Platz ringsum? */
const wandDa = (l: Loch | null, x: number, y: number, r = 0.08): boolean => !l || x < l.x0 - r || x > l.x1 + r || y < l.y0 - 0.12 - r || y > l.y1 + r;
/** Vier Wände und ein Deckel, vorn vielleicht mit Verkaufsfenster. */
function waende(k: Bastler, { b, h, t, loch }: Haus, a: Anstrich, deckel: Anstrich): void {
  const wand = (l: number): P2[] => [[-l / 2, 0], [l / 2, 0], [l / 2, h], [-l / 2, h]];
  k.stueck(() => {
    k.bei(lage(0, 0, t / 2), () => k.blatt(wand(b), a, loch ? [[[loch.x0, loch.y0], [loch.x1, loch.y0], [loch.x1, loch.y1], [loch.x0, loch.y1]]] : []));
    k.bei(lage(0, 0, -t / 2, Math.PI), () => k.blatt(wand(b), a)); k.bei(lage(b / 2, 0, 0, R), () => k.blatt(wand(t), a)); k.bei(lage(-b / 2, 0, 0, -R), () => k.blatt(wand(t), a));
    k.bei(lage(0, h, 0, 0, -R), () => k.blatt(kasten(b, t), deckel));
  });
  if (loch) k.bei(lage(0, 0, t / 2), () => stube(k, loch));
}
/** Der Raum hinter dem Fenster. Seine Mündung liegt bei z = 0. */
function stube(k: Bastler, { x0, x1, y0, y1, tief }: Loch): void {
  const b = x1 - x0, unten = y0 - 0.34;
  k.bei(lage((x0 + x1) / 2, 0, -tief), () => {
    k.blatt([[-b / 2, unten], [b / 2, unten], [b / 2, y1], [-b / 2, y1]], INNEN);
    for (const s of [-1, 1]) k.bei(lage(s * b / 2, 0, tief / 2, -s * R), () => k.blatt([[-tief / 2, unten], [tief / 2, unten], [tief / 2, y1], [-tief / 2, y1]], INNEN));
    k.bei(lage(0, y1, tief / 2, 0, R), () => k.blatt(kasten(b, tief), INNEN)); k.bei(lage(0, unten, tief / 2, 0, -R), () => k.blatt(kasten(b, tief), { ...INNEN, farbe: '#c79a66' }));
    k.bei(lage(b * 0.32, y1 - 0.09, tief * 0.6), () => k.kugel(0.04, 6, glueht(WARM, 1.3)));
  });
}
/** Dreimal dasselbe: vorn und an beiden Seiten. `w` ist der Abstand der Wand von der Mitte, `l` ihre Länge. */
const seiten = (b: number, t: number, vor: number, bau: (l: number, vorn: boolean) => void, k: Bastler): void => { for (const [dreh, l, w] of [[0, b, t], [R, t, b], [-R, t, b]] as const) k.bei(lage(0, 0, 0, dreh).multiply(lage(0, 0, w / 2 + vor)), () => bau(l, dreh === 0)); };

function kiste(k: Bastler, plan: Hausplan, e: Haus, z: Zufall, fein: boolean): void {
  const farbe = TON[plan.bau as Kistenbau][plan.ton]!, zwei = zweiter(plan.ton, 2), { b, h, t, loch } = e;
  switch (plan.bau as Kistenbau) {
    // ---- Am Rand und am Rohr
    case 'seife': {
      waende(k, e, papp(farbe, 1.4), papp('#fdf6f0', 0));
      // Die Ecken sind rund gewaschen, oben liegt Schaum wie Schnee und tropft über den Rand; vorn ist ein Feld eingeprägt.
      for (const s of [-1, 1]) k.stueck(() => k.bei(lage(s * (b / 2 - 0.05), 0, t / 2 - 0.05), () => k.drehkoerper([[0.075, 0], [0.075, h - 0.015]], 8, papp(farbe, 0.7))));
      for (let y = loch ? 1.62 : 1.05; y < h - 0.5; y += 1.06) k.bei(lage(0, Math.min(y + 0.42, h - 0.42), t / 2 + 0.012), () => { const u = b / 2 - 0.16; k.blatt([[-u, -0.3], [-u + 0.1, -0.4], [u - 0.1, -0.4], [u, -0.3], [u, 0.3], [u - 0.1, 0.4], [-u + 0.1, 0.4], [-u, 0.3]], { farbe: '#ffffff', linie: 0.9, linienfarbe: farbe }, [[[-u + 0.05, -0.28], [-u + 0.12, -0.35], [u - 0.12, -0.35], [u - 0.05, -0.28], [u - 0.05, 0.28], [u - 0.12, 0.35], [-u + 0.12, 0.35], [-u + 0.05, 0.28]]]); });
      schaum(k, b, h, t, z, fein);
      break;
    }
    case 'fliesen': {
      waende(k, e, papp('#b9aebb', 1.2), papp('#e3dcd2', 0));
      const d = 0.27;
      seiten(b, t, 0.014, (l, vorn) => k.stueck(() => { const nx = Math.max(2, Math.floor(l / d)), ny = Math.floor(h / d), sx = l / nx, sy = h / ny; for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
        const x = -l / 2 + (i + 0.5) * sx, y = (j + 0.5) * sy, u = sx / 2 - 0.016, v = sy / 2 - 0.016;
        if ((vorn && !wandDa(loch, x, y, sx / 2 + 0.01)) || (!vorn && !fein)) continue;
        k.blatt([[x - u, y - v], [x + u, y - v], [x + u, y + v], [x - u, y + v]], { farbe: j % 5 === 4 ? '#fdf8ec' : (i + j) % 7 === 0 ? zwei : farbe, linie: 0.6 });
      } }), k);
      // Messingleisten, wie sie im Bad an den Kanten sitzen.
      for (const s of [-1, 1]) k.stueck(() => k.bei(lage(s * b / 2, 0, t / 2 + 0.005), () => k.quader(0.05, h - 0.01, 0.05, MESSING)));
      leiste(k, b, h, t, papp('#fdf8ec', 1), 0.08);
      break;
    }
    case 'messing': {
      waende(k, e, { farbe, muster: 'stift', linie: 1.4 }, papp('#b9853a', 0));
      // Kanneliert wie ein alter Wasserhahn, dazwischen Bänder mit Nieten.
      seiten(b, t, 0.012, (l, vorn) => {
        const n = Math.round(l / 0.115); for (let i = 1; i < n; i++) { const x = -l / 2 + (i / n) * l; if (vorn && loch && x > loch.x0 - 0.05 && x < loch.x1 + 0.05) { k.linie([x, 0.06, 0], [x, loch.y0 - 0.14, 0], 1.6, '#a8742f'); k.linie([x, loch.y1 + 0.08, 0], [x, h - 0.1, 0], 1.6, '#a8742f'); } else k.linie([x, 0.06, 0], [x, h - 0.1, 0], 1.6, i % 3 ? '#a8742f' : '#f4d692'); }
        for (let y = 1.55; y < h - 0.2; y += 0.78) { k.blatt([[-l / 2, y - 0.05], [l / 2, y - 0.05], [l / 2, y + 0.05], [-l / 2, y + 0.05]], papp('#f0cc84', 0.9), [], 0.012); if (vorn) for (let i = 0; i < 4; i++) k.blatt(kreis(0.018, 6).map(([a, c]): P2 => [a + (i / 3 - 0.5) * (l - 0.12), c + y]), papp('#8f6226', 0), [], 0.024); }
      }, k);
      leiste(k, b, h, t, papp('#f0cc84', 1.1), 0.11);
      break;
    }
    case 'flakon': {
      // Geschliffenes Glas, unten steht noch Parfüm darin: Abends leuchtet das ganze Haus.
      waende(k, e, { farbe, muster: 'papier', linie: 1.4, licht: [0.06, 0.2] }, { farbe: '#fdf6f0', muster: 'papier' });
      seiten(b, t, 0.012, (l, vorn) => {
        const u = l / 2;
        k.blatt([[-u, 0], [u, 0], [u, vorn && loch ? 0.44 : h * 0.44], [-u, vorn && loch ? 0.44 : h * 0.4]], { farbe: mischt(farbe, '#7a3a68', 0.22), linie: 0, licht: [0.06, 0.24] });
        for (const s of [-1, 1]) { k.blatt([[s * u, 0.02], [s * (u - 0.09), 0.12], [s * (u - 0.09), h - 0.12], [s * u, h - 0.02]] as P2[], { farbe: '#ffffff', linie: 0.7, licht: [0.04, 0.12] }, [], 0.012); }
      }, k);
      if (h > 2) k.bei(lage(0, etikett(h), t / 2 + 0.026), () => { k.blatt(kreis(0.3, 16).map(([x, y]): P2 => [x * Math.min(1, b / 0.95), y * 0.8]), papp('#fdf8ec', 1)); for (let i = 0; i < 5; i++) { const w = (i / 5) * 6.283 + 0.3; k.blatt(kreis(0.062, 7).map(([x, y]): P2 => [x + Math.cos(w) * 0.095, y + Math.sin(w) * 0.095]), papp(zwei, 0.6), [], 0.011); } k.blatt(kreis(0.05, 7), papp('#f7d77a', 0.6), [], 0.022); });
      // Der Stöpsel sitzt hinten auf der Kante.
      k.stueck(() => k.bei(lage(-b * 0.2, h, -t / 2 + 0.13), () => { k.drehkoerper([[0.1, 0], [0.1, 0.09], [0.075, 0.11], [0.12, 0.2], [0.09, 0.32], [0, 0.36]], 8, MESSING); }));
      leiste(k, b, h, t, papp('#fdf8ec', 0.9), 0.05);
      break;
    }
    // ---- Unter dem Bauch
    case 'schachtel': {
      // Eine Streichholzschachtel: die Hülle bunt, an der Seite die Reibfläche, vorn die abgeschabte Sonne.
      waende(k, e, { farbe, muster: 'pappe', linie: 1.4 }, { farbe: '#d6b484', muster: 'pappe' });
      for (const s of [-1, 1]) k.bei(lage(s * (b / 2 + 0.008), h * 0.55, 0, s * R), () => k.blatt(kasten(t * 0.86, h * 0.36), { farbe: '#6a4238', muster: 'flausch', linie: 0.8 }));
      if (!loch) k.bei(lage(0, h * 0.62, t / 2 + 0.01), () => { k.blatt(kasten(b * 0.84, h * 0.5), papp('#f3e4c8', 1)); for (let i = 0; i < 7; i++) { const w = ((i + 0.5) / 7) * Math.PI; k.linie([Math.cos(w) * 0.12, -0.06 + Math.sin(w) * 0.12, 0.01], [Math.cos(w) * 0.23, -0.06 + Math.sin(w) * 0.23, 0.01], 2, zwei); } k.blatt(kreis(0.095, 10).map(([x, y]): P2 => [x, y - 0.06]), papp(zwei, 0.9), [], 0.012); });
      if (!e.voll) streichhoelzer(k, b, h, t, z);
      break;
    }
    case 'platine': {
      const gold = '#d9aa58';
      waende(k, e, { farbe, muster: 'stift', linie: 1.2 }, papp('#4d4668', 0));
      seiten(b, t, 0.01, (l, vorn) => {
        for (let i = 0; i < (fein ? 6 : 3); i++) { const x = (z() - 0.5) * l * 0.86, y = h * (0.4 + z() * 0.5), u = Math.max(-l / 2 + 0.06, Math.min(l / 2 - 0.06, x + (z() < 0.5 ? -0.13 : 0.13))); if (vorn && (!wandDa(loch, x, y) || !wandDa(loch, u, y - 0.3))) continue; k.zug([[x, h - 0.04], [x, y], [u, y - Math.abs(u - x)], [u, y - 0.3]], gold, 1.5); k.blatt(kreis(0.028, 6).map(([a, c]): P2 => [a + u, c + y - 0.3]), { farbe: gold }, [], 0.006); }
        for (let i = 0; i < 3; i++) { const x = (i - 1) * l * 0.4, y = h - 0.09; k.bei(lage(x, y, 0.012), () => k.kugel(0.026, 5, glueht(['#ff6b5e', '#ffd98a', STEINLICHT][i]!, 1.2))); }
      }, k);
      leiste(k, b, h, t, { farbe: '#5a4a68', muster: 'stift', linie: 1 }, 0.05); if (!e.voll) kondensatoren(k, b, h, t, z);
      break;
    }
    case 'schwamm': {
      const unten = h - 0.17;
      waende(k, { ...e, h: unten }, { farbe, muster: 'flausch', linie: 1.4 }, papp(farbe, 0));
      seiten(b, t, 0.01, (l, vorn) => { for (let i = 0; i < (fein ? 10 : 5); i++) { const x = (z() - 0.5) * (l - 0.12), y = 0.08 + z() * (unten - 0.14), g = 0.022 + z() * 0.035; if (vorn && !wandDa(loch, x, y, g + 0.02)) continue; k.blatt(kreis(g, 6).map(([a, c]): P2 => [a * 1.2 + x, c + y]), { farbe: '#8a6a3a', muster: 'stift' }); } }, k);
      // Oben drauf die grüne Scheuerseite als Dach.
      k.stueck(() => k.bei(lage(0, unten, 0), () => k.quader(b + 0.09, 0.17, t + 0.08, { farbe: '#5f8f66', muster: 'flausch', linie: 1.2 }, 0.014, z)));
      break;
    }
    case 'handtuch': {
      // Ein Gestell aus Zahnstochern, darüber ein ausgefranster Lappen.
      waende(k, e, { farbe, muster: 'stoff', linie: 1.2 }, { farbe, muster: 'stoff' });
      seiten(b, t, 0.012, (l, vorn) => { for (const y of [h - 0.1, h - 0.17]) k.blatt(kasten(l, 0.035).map(([x, q]): P2 => [x, q + y]), { farbe: '#efe3cf', muster: 'stoff' }); const n = Math.round(l / 0.08); for (let i = 0; i <= n; i++) { const x = -l / 2 + (i / n) * l; k.linie([x, 0.015, 0], [x + 0.012, 0.09 + (i % 3) * 0.012, 0], 1.3, '#efe3cf'); } if (vorn) flicken(k, -b / 2 + 0.12, 0.36, 0.17, zwei, z); }, k);
      for (const s of [-1, 1]) for (const q of [-1, 1]) k.stueck(() => k.bei(lage(s * (b / 2 + 0.012), 0, q * (t / 2 + 0.012), 0, q * 0.02, s * 0.03), () => k.drehkoerper([[0.03, 0], [0.028, h], [0.004, h + 0.13]], 6, { ...HOLZ, linie: 0.8 })));
      break;
    }
    case 'batterien': {
      // Aufrecht nebeneinander: Rundungen vorn, oben ein Brett über den Polen.
      const n = Math.max(3, Math.round(b / 0.27)), r = b / n / 2, hoch = h - 0.07;
      waende(k, { ...e, b: b - r * 0.5, t: t - r * 0.9, h: hoch, loch: loch && { ...loch, tief: loch.tief - r } }, papp('#4d4668', 0), papp('#4d4668', 0));
      for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
        const x = -b / 2 + r * (2 * i + 1), im = s > 0 && loch && x + r > loch.x0 && x - r < loch.x1, a = papp((i + plan.ton) % 4 === 1 ? '#8d8796' : farbe, 0.9);
        for (const [u, o] of im ? [[0, loch.y0 - 0.02], [loch.y1 + 0.02, hoch]] as const : [[0, hoch]] as const) if (o - u > 0.03) k.stueck(() => k.bei(lage(x, 0, s * (t / 2 - r)), () => { const m = hoch * 0.72, q: P2[] = [[r, u]]; if (u < m && o > m) q.push([r, m]); q.push([r, o]); k.drehkoerper(q, 10, a); if (o === hoch && u < m) k.drehkoerper([[r * 1.03, m], [r * 1.03, hoch - 0.02]], 10, papp('#d6a656', 0.8)); }));
        if (s > 0 && !im) k.bei(lage(x, hoch * 0.45, t / 2 + 0.01), () => { k.linie([-0.05, 0, 0], [0.05, 0, 0], 3, '#fdf3e0'); if (i % 2) k.linie([0, -0.05, 0], [0, 0.05, 0], 3, '#fdf3e0'); });
      }
      k.stueck(() => k.bei(lage(0, hoch, 0), () => k.quader(b + 0.08, 0.07, t + 0.07, { ...HOLZ, linie: 1.1 }, 0.008, z)));
      break;
    }
    case 'folie': {
      // Zerknitterte Folie über einem Karton, mit Klebeband festgemacht. Jede Falte glänzt anders.
      waende(k, e, papp(mischt(farbe, '#8b93a4', 0.4), 1.2), papp(farbe, 0));
      seiten(b, t, 0.012, (l, vorn) => k.stueck(() => {
        const nx = Math.max(3, Math.round(l / 0.24)), ny = Math.max(3, Math.round(h / 0.26)), gitter = Array.from({ length: nx + 1 }, (_, i) => Array.from({ length: ny + 1 }, (_, j): P2 => [(i / nx - 0.5) * l + (i % nx ? (z() - 0.5) * 0.4 * l / nx : 0), (j / ny) * h + (j % ny ? (z() - 0.5) * 0.4 * h / ny : 0)]));
        for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
          const [p, q, r, s] = [gitter[i]![j]!, gitter[i + 1]![j]!, gitter[i + 1]![j + 1]!, gitter[i]![j + 1]!], mitte: P2 = [(p[0] + r[0]) / 2, (p[1] + r[1]) / 2];
          if (vorn && loch && mitte[0] > loch.x0 - 0.2 && mitte[0] < loch.x1 + 0.2 && mitte[1] > loch.y0 - 0.16 && mitte[1] < loch.y1 + 0.16) continue;
          for (const d of [[p, q, r], [p, r, s]] as const) k.blatt([...d], { farbe: mischt(farbe, ['#ffffff', '#7d8698', '#e9eef2', '#a7b0c0'][Math.floor(z() * 4)]!, 0.3 + z() * 0.35), linie: 0, licht: [0, z() < 0.2 ? 0.12 : 0] });
        }
      }), k);
      for (const s of [-1, 1]) k.bei(lage(s * b * 0.36, h - 0.1, t / 2 + 0.026, 0, 0, s * 0.5), () => k.blatt(kasten(0.2, 0.07), { farbe: '#e8d8a8', linie: 0.7 }));
      leiste(k, b, h, t, papp(mischt(farbe, '#ffffff', 0.4), 0.9), 0.045);
      break;
    }
    case 'watte': {
      // Palisaden aus Wattestäbchen, die Köpfe schauen über das Dach.
      waende(k, { ...e, loch }, papp('#a88f78', 0.8), { farbe: '#f3ece0', muster: 'flausch' });
      seiten(b, t, 0.03, (l, vorn) => { if (!vorn && !fein) return; const n = Math.round(l / 0.095); for (let i = 0; i < n; i++) k.stueck(() => {
        const x = -l / 2 + ((i + 0.5) / n) * l, im = vorn && loch && x > loch.x0 - 0.03 && x < loch.x1 + 0.03, a = papp((i + plan.ton) % 5 === 0 ? '#fdf8ec' : farbe, 0.6), kopf = h + 0.02 + (i % 3) * 0.018, weiss: Anstrich = { farbe: '#fffdf6', muster: 'flausch', linie: 0.6 };
        const stab = (u: number, o: number): void => k.bei(lage(x, 0, 0), () => k.drehkoerper([[0.026, u], [0.026, o]], 5, a));
        if (im) { stab(0, loch.y0 - 0.03); if (h - loch.y1 > 0.1) stab(loch.y1 + 0.03, h - 0.1); } else stab(0, h - 0.1);
        k.bei(lage(x, kopf - 0.07, 0), () => k.drehkoerper([[0.026, -0.05], [0.045, -0.015], [0.042, 0.04], [0, 0.07]], 6, weiss));
      }); if (vorn) for (const y of [0.2, h - 0.2]) k.linie([-l / 2, y, 0.03], [l / 2, y + 0.02, 0.03], 2.4, '#c2604f'); }, k);
      break;
    }
  }
}
const mischt = (a: string, b: string, t: number): string => { const h = (f: string, i: number): number => parseInt(f.slice(1 + i * 2, 3 + i * 2), 16); return `#${[0, 1, 2].map((i) => Math.round(h(a, i) + (h(b, i) - h(a, i)) * t).toString(16).padStart(2, '0')).join('')}`; };
/** Leiste um das Dach. Sie schaut ein wenig darüber hinaus: Auf gleicher Höhe flackerten beide. */
function leiste(k: Bastler, b: number, h: number, t: number, a: Anstrich, dick: number): void {
  k.stueck(() => { for (const [dreh, l, w] of [[0, b, t], [R, t, b], [Math.PI, b, t], [-R, t, b]] as const) k.bei(lage(0, h - dick * 1.4 + 0.014, 0, dreh).multiply(lage(0, 0, w / 2 - (dreh === 0 ? 0 : dick * 0.7))), () => k.brett(l + (dreh % Math.PI ? -0.03 : 0.012), dick * 1.4, dick, a)); });
}
/** Wie hoch am Flakon das Etikett sitzt. */
const etikett = (h: number): number => Math.min(h - 0.5, 2);
/** Ein aufgenähter Flicken. */
function flicken(k: Bastler, x: number, y: number, g: number, farbe: string, z: Zufall): void {
  k.bei(lage(x, y, 0.008, 0, 0, (z() - 0.5) * 0.5), () => { k.blatt(kasten(g, g * 0.9), { farbe, muster: 'karo', linie: 0.8, gross: 0.5 }); for (let i = 0; i < 3; i++) for (const s of [-1, 1]) k.linie([(i - 1) * g * 0.32, s * g * 0.38, 0.008], [(i - 1) * g * 0.32, s * g * 0.55, 0.008], 1.2, '#4d4668'); });
}
function schaum(k: Bastler, b: number, h: number, t: number, z: Zufall, fein: boolean): void {
  k.stueck(() => seiten(b, t, 0.01, (l, vorn) => { if (!vorn && !fein) return; const n = Math.round(l / 0.17); for (let i = 0; i < n; i++) k.bei(lage(-l / 2 + ((i + 0.5) / n) * l, h - 0.05 - z() * 0.03, -0.02), () => k.kugel(0.085 + z() * 0.03, fein ? 7 : 5, { farbe: '#ffffff', linie: 0.7, licht: [0, 0.1] }, 0.05 + z() * 0.045)); }, k));
}
function streichhoelzer(k: Bastler, b: number, h: number, t: number, z: Zufall): void {
  // An der Rückkante: Da steht niemand.
  k.stueck(() => { for (let i = 0; i < 4; i++) k.bei(lage((i / 3 - 0.5) * b * 0.7, h, -t / 2 + 0.03, 0, 0, (z() - 0.5) * 0.3), () => { k.quader(0.03, 0.17 + z() * 0.08, 0.03, { ...HOLZ, linie: 0.6 }); k.bei(lage(0, 0.22, 0), () => k.kugel(0.03, 5, papp('#c8483a', 0.6), 0.045)); }); });
}
function kondensatoren(k: Bastler, b: number, h: number, t: number, z: Zufall): void {
  k.stueck(() => { for (let i = 0; i < 3; i++) k.bei(lage((i / 2 - 0.5) * b * 0.7, h, -t / 2 + 0.06), () => { const r = 0.035 + z() * 0.02; k.drehkoerper([[r, 0], [r, 0.12 + z() * 0.06], [r * 0.7, 0.19], [0, 0.19]], 7, papp(['#5f6fae', '#2f2a3c', '#d98f3f'][i]!, 0.7)); }); });
}

// ---------------------------------------------------------------- Rundes

/** Wie `drehkoerper`, vorn aber mit einem Loch: Dort ist die Wand ein offener Bogen, und man sieht ihre Innenseite. */
function mantel(k: Bastler, profil: readonly P2[], n: number, a: Anstrich, loch: Loch | null, r: number, hart = 0.72): void {
  if (!loch) { k.stueck(() => k.drehkoerper(profil, n, a, hart)); return; }
  const bei = (y: number): number => { for (let i = 0; i + 1 < profil.length; i++) { const [r0, y0] = profil[i]!, [r1, y1] = profil[i + 1]!; if (y >= y0 && y <= y1 && y1 > y0) return mische(r0, r1, (y - y0) / (y1 - y0)); } return profil[profil.length - 1]![0]; };
  const von = profil[0]![1], bis = profil[profil.length - 1]![1], stueck = (u: number, o: number): P2[] => [[bei(u), u], ...profil.filter(([, y]) => y > u + 1e-4 && y < o - 1e-4), [bei(o), o]] as P2[], y0 = Math.max(von, Math.min(bis, loch.y0)), y1 = Math.max(von, Math.min(bis, loch.y1));
  if (y0 - von > 0.01) k.stueck(() => k.drehkoerper(stueck(von, y0), n, a, hart));
  if (y1 - y0 > 0.01) k.stueck(() => { const halb = Math.asin(Math.min(0.96, loch.x1 / r)), m = n, ring = ([q, y]: P2): [number, number, number][] => { const w = Array.from({ length: m + 1 }, (_, i) => halb + (i / m) * (2 * Math.PI - 2 * halb)); return [...w.slice().reverse().map((g): [number, number, number] => [Math.sin(g) * q, y, Math.cos(g) * q]), ...w.map((g): [number, number, number] => [Math.sin(g) * (q - 0.03), y, Math.cos(g) * (q - 0.03)])]; }; k.haut(stueck(y0, y1).map(ring), a, hart); });
  if (bis - y1 > 0.01 || profil[profil.length - 1]![0] === 0) k.stueck(() => k.drehkoerper(y1 >= bis ? [[bei(y1), y1], profil[profil.length - 1]!] : [...stueck(y1, bis).slice(0, -1), ...profil.filter(([, y]) => y === bis)], n, a, hart));
}
function rund(k: Bastler, plan: Hausplan, e: Haus, z: Zufall, fein: boolean): void {
  const { h, spitz, loch } = e, r = e.b / 2, farbe = TON[plan.bau as Rundbau][plan.ton]!, zwei = zweiter(plan.ton, 1), n = fein ? 18 : 12;
  if (loch) {
    // Innen ein heller Zylinder, etwas kleiner als das Haus.
    const oben = loch.y1 + 0.02, innen = loch.y0 - 0.34;
    k.stueck(() => { const halb = Math.asin(Math.min(0.96, loch.x1 / r)) + 0.02, ring = (y: number): [number, number, number][] => { const w = Array.from({ length: 13 }, (_, i) => halb + (i / 12) * (2 * Math.PI - 2 * halb)); return [...w.slice().reverse().map((g): [number, number, number] => [Math.sin(g) * (r - 0.045), y, Math.cos(g) * (r - 0.045)]), ...w.map((g): [number, number, number] => [Math.sin(g) * (r - 0.06), y, Math.cos(g) * (r - 0.06)])]; }; k.haut([ring(innen), ring(oben)], INNEN, 1); });
    for (const [y, d, c] of [[oben, R, INNEN], [innen, -R, { ...INNEN, farbe: '#c79a66' }]] as const) k.bei(lage(0, y, 0, 0, d), () => k.blatt(kreis(r - 0.05, 14), c));
    k.bei(lage(0.1, loch.y1 - 0.09, -r * 0.3), () => k.kugel(0.04, 6, glueht(WARM, 1.3)));
  }
  switch (plan.bau as Rundbau) {
    // ---- Am Rand
    case 'shampoo': {
      mantel(k, [[r * 0.93, 0], [r, 0.1], [r, h * 0.8], [r * 0.86, h * 0.9], [r * 0.5, h * 0.965], [r * 0.46, h]], n, papp(farbe, 1.4), null, r);
      for (const [u, o] of [[0.3, 0.42], [0.62, 0.72]] as const) k.stueck(() => k.drehkoerper([[r * 1.015, h * u], [r * 1.015, h * o]], n, papp('#fdf3e0', 0.9)));
      for (let i = 0; i < 6; i++) { const w = i * 1.05 + 0.5; k.bei(lage(Math.sin(w) * r * 1.03, h * 0.36, Math.cos(w) * r * 1.03, w), () => { k.blatt(kreis(0.09, 7), papp(zwei, 0.7)); k.blatt(kreis(0.035, 6), papp('#f7d77a', 0), [], 0.011); }); }
      // Der Pumpkopf ist ein Ausguck unter dem Wannenrand.
      k.stueck(() => { k.drehkoerper([[r * 0.5, h], [r * 0.5, h + 0.12], [r * 0.14, h + 0.14], [r * 0.14, h + 0.26]], 10, papp('#f4efe6', 1.1)); k.bei(lage(0, h + 0.24, 0.1), () => k.quader(0.22, 0.12, 0.5, papp('#f4efe6', 1.1), 0.006)); });
      k.bei(lage(0, h + 0.3, 0.38), () => k.kugel(0.045, 6, glueht(STEINLICHT, 1.2, 0.7)));
      break;
    }
    case 'tiegel': {
      // Cremetiegel, einer auf dem anderen, jeder mit geriffeltem Deckel.
      const m = Math.max(3, Math.round(h / 0.95)), g = h / m;
      for (let j = 0; j < m; j++) k.bei(lage(0, j * g, 0), () => {
        k.stueck(() => k.drehkoerper([[r * 0.95, 0], [r, 0.05], [r, g * 0.7], [r * 0.92, g * 0.76]], n, papp(j % 2 ? TON.tiegel[(plan.ton + 2) % 6]! : farbe, 1.2)));
        k.stueck(() => k.drehkoerper([[r * 0.985, g * 0.76], [r * 0.985, g - 0.03], [r * 0.95, g - 0.005], ...(j === m - 1 ? [[0, g - 0.005] as P2] : [])], n, papp('#fbf6ea', 1.1)));
        for (let i = 0; i < n; i++) { const w = ((i + 0.5) / n) * 2 * Math.PI; k.linie([Math.sin(w) * r * 0.995, g * 0.79, Math.cos(w) * r * 0.995], [Math.sin(w) * r * 0.995, g - 0.05, Math.cos(w) * r * 0.995], 1, '#cfc2ac'); }
      });
      break;
    }
    case 'lockenwickler': {
      mantel(k, [[r * 0.92, 0], [r * 0.92, h - 0.03], [r * 0.86, h], [0, h]], n, papp(farbe, 1.2), null, r);
      for (let y = 0.3; y < h - 0.1; y += 0.52) k.stueck(() => k.drehkoerper([[r * 0.92, y - 0.035], [r * 0.985, y - 0.025], [r * 0.985, y + 0.025], [r * 0.92, y + 0.035]], n, papp('#fdf3e0', 0.8)));
      for (let y = 0.56, j = 0; y < h - 0.2; y += 0.26, j++) for (let i = 0; i < 9; i++) { const w = ((i + (j % 2) / 2) / 9) * 2 * Math.PI; if (Math.cos(w) > 0.72) continue; k.linie([Math.sin(w) * r * 0.92, y, Math.cos(w) * r * 0.92], [Math.sin(w) * r * 1.0, y + 0.015, Math.cos(w) * r * 1.0], 2.4, zwei); }
      if (spitz) kappe(k, r, h, zwei, n);
      break;
    }
    case 'badekugel': {
      // Badekugeln, aufeinandergestapelt: Streusel darauf, und jede sprudelt ein bisschen.
      const m = Math.max(3, Math.round(h / 0.84)), g = h / m;
      for (let j = 0; j < m; j++) { const f = j % 2 ? TON.badekugel[(plan.ton + 2) % 6]! : farbe; k.bei(lage(0, j * g, 0), () => {
        k.stueck(() => k.drehkoerper([[r * 0.6, 0], [r * 0.86, g * 0.14], [r, g * 0.42], [r, g * 0.58], [r * 0.86, g * 0.86], [r * 0.6, g - 0.004], ...(j === m - 1 ? [[0, g - 0.004] as P2] : [])], n, { farbe: f, muster: 'flausch', linie: 1.2 }));
        k.stueck(() => k.drehkoerper([[r * 1.005, g * 0.47], [r * 1.025, g * 0.5], [r * 1.005, g * 0.53]], n, papp('#fdf3e0', 0.6)));
        for (let i = 0; i < (fein ? 9 : 4); i++) { const w = z() * 6.28, y = 0.2 + z() * 0.2; for (const q of [y]) k.bei(lage(Math.sin(w) * r * mische(0.88, 1.008, (q - 0.14) / 0.3), g * (z() < 0.5 ? q : 1 - q), Math.cos(w) * r * mische(0.88, 1.008, (q - 0.14) / 0.3), w, 0, z() * 3), () => k.blatt(kasten(0.07, 0.028), papp(BUNT[Math.floor(z() * 8)]!, 0), [], 0.012)); }
      }); }
      break;
    }
    case 'tube': {
      // Sie steht auf ihrem Deckel, wird nach oben flach und ist am Ende gefalzt.
      const ring = (y: number, b: number, t: number): [number, number, number][] => Array.from({ length: n }, (_, i) => { const w = -(i / n) * 2 * Math.PI; return [Math.cos(w) * b, y, Math.sin(w) * t]; });
      k.stueck(() => k.drehkoerper([[r * 0.86, 0], [r * 0.8, 0.88], [r * 0.6, 0.92]], n, papp(zwei, 1.2)));
      for (let i = 0; i < n; i++) { const w = ((i + 0.5) / n) * 2 * Math.PI; if (Math.cos(w) > 0.8) continue; k.linie([Math.sin(w) * r * 0.87, 0.05, Math.cos(w) * r * 0.87], [Math.sin(w) * r * 0.81, 0.84, Math.cos(w) * r * 0.81], 1.2); }
      k.stueck(() => k.haut([ring(0.92, r * 0.6, r * 0.6), ring(1.08, r * 0.97, r * 0.97), ring(h * 0.45, r * 0.99, r * 0.94), ring(h * 0.75, r, r * 0.62), ring(h + 0.12, r, 0.05)], papp(farbe, 1.4), 0.5));
      k.stueck(() => k.bei(lage(0, h + 0.1, 0), () => k.quader(r * 2.0, 0.17, 0.09, papp('#cfd8de', 1.1))));
      for (const [y, c] of [[h * 0.52, zwei], [h * 0.555, '#5f8fae']] as const) { const q = mische(0.94, 0.62, (y / h - 0.45) / 0.3); k.stueck(() => k.haut([ring(y - 0.05, r * 1.01, r * (q + 0.022)), ring(y + 0.05, r * 1.012, r * (q + 0.008))], papp(c, 0), 0.5)); }
      k.bei(lage(0, h * 0.84, r * 0.47, 0, -0.17), () => { k.blatt(([[-0.26, 0.24], [-0.3, 0.02], [-0.2, -0.3], [-0.12, -0.32], [-0.06, -0.08], [0.06, -0.08], [0.12, -0.32], [0.2, -0.3], [0.3, 0.02], [0.26, 0.24], [0.1, 0.3], [0, 0.24], [-0.1, 0.3]] as P2[]).map(([a, c]): P2 => [a * 0.7, c * 0.7]), glatt('#ffffff', 1.1), [], 0.02); for (const s of [-1, 1]) k.blatt(kreis(0.022, 6).map(([a, c]): P2 => [a + s * 0.07, c + 0.07]), { farbe: '#2d2a32' }, [], 0.032); k.bei(lage(0, 0, 0.034), () => k.bogen(0, 0.04, 0.055, '#2d2a32', 1.4, -2.6, -0.5, 5)); });
      break;
    }
    // ---- Unter dem Bauch
    case 'klorolle': {
      mantel(k, [[r, 0], [r, h - 0.015], [r - 0.03, h], [0, h]], n, { farbe, muster: 'pappe', linie: 1.2 }, loch, r);
      // Die Naht läuft schräg herum, und oben klebt ein Rest Papier.
      for (let i = 0; i < 12; i++) { const w = 0.9 + i * 0.4, v = w + 0.4, q = (h / 12) * i, s = (h / 12) * (i + 1); if (Math.cos((w + v) / 2) > 0.6) continue; k.linie([Math.sin(w) * r * 1.008, q, Math.cos(w) * r * 1.008], [Math.sin(v) * r * 1.008, s, Math.cos(v) * r * 1.008], 1.2, '#94683c'); }
      k.stueck(() => k.drehkoerper([[r + 0.022, h - 0.12], [r + 0.03, h - 0.02], [r - 0.01, h + 0.014]], n, { farbe: '#f3ecdc', muster: 'flausch', linie: 0.9 }));
      break;
    }
    case 'becher': {
      // Ein Joghurtbecher, auf den Kopf gestellt; der Rand liegt unten.
      const s = (y: number): number => mische(0.95, 0.8, y / h);
      k.stueck(() => k.drehkoerper([[r, 0], [r, 0.035], [r * 0.95, 0.045]], n, papp(farbe, 1)));
      mantel(k, [[r * 0.95, 0.04], [r * 0.8, h], [0, h]], n, papp(farbe, 1.3), loch, r);
      k.stueck(() => k.drehkoerper([[r * (s(h - 0.12)) + 0.012, h - 0.12], [r * s(h - 0.04) + 0.012, h - 0.04]], n, papp('#f3e4c8', 0.7)));
      break;
    }
    case 'kronkorken': {
      // Kronkorken, einer über den anderen gestülpt. Bei jedem steht der gezackte Rand ein Stück vor.
      const m = Math.max(4, Math.round(h / 0.24)), g = h / m, farben = [farbe, TON.kronkorken[(plan.ton + 2) % 6]!, '#d6cdb8'];
      const profil: P2[] = [];
      for (let j = 0; j < m; j++) profil.push([r * 0.99, j * g], [r * 0.9, j * g + g * 0.42], [r * 0.88, (j + 1) * g - 0.006]);
      for (let j = 0; j < m; j++) mantel(k, [...profil.slice(j * 3, j * 3 + 3), ...(j === m - 1 ? [[0, h] as P2] : [])], n, papp(farben[j % 3]!, 1), loch && (loch.y0 < (j + 1) * g && loch.y1 > j * g) ? loch : null, r);
      for (let j = 0; j < m; j++) for (let i = 0; i < n * 2; i++) { const w = ((i + 0.5) / (n * 2)) * 2 * Math.PI, y = j * g; if (loch && Math.abs(Math.sin(w) * r) < loch.x1 + 0.03 && Math.cos(w) > 0 && y + g * 0.4 > loch.y0 && y < loch.y1) continue; k.linie([Math.sin(w) * r * 0.995, y + 0.01, Math.cos(w) * r * 0.995], [Math.sin(w) * r * 0.915, y + g * 0.38, Math.cos(w) * r * 0.915], 1.2, '#5a4a58'); }
      break;
    }
  }
}
/** Spitze aus einem Tubendeckel, bis knapp unter den Wannenrand. */
function kappe(k: Bastler, r: number, h: number, farbe: string, n: number): void {
  k.stueck(() => k.drehkoerper([[r * 0.95, h + 0.005], [r * 0.99, h + 0.05], [r * 0.5, h + 0.2], [0.05, h + 0.3], [0, h + 0.3]], n, papp(farbe, 1.2)));
  k.bei(lage(0, h + 0.34, 0), () => k.kugel(0.05, 7, glueht(WARM, 1.2, 0.7)));
}

// ---------------------------------------------------------------- Tür, Fenster, Laden

function tuer(k: Bastler, m: ReturnType<typeof lage>, farbe: string, g: number, blank: boolean): void {
  const bogen = (r: number, h: number): P2[] => [[r, 0], [r, h], ...Array.from({ length: 5 }, (_, i): P2 => { const w = ((i + 0.5) / 5) * Math.PI; return [Math.cos(w) * r, h + Math.sin(w) * r * 0.9]; }), [-r, h], [-r, 0]];
  k.stueck(() => k.bei(m.clone().scale({ x: g, y: g, z: 1 } as never), () => {
    k.blatt(bogen(0.22, 0.6), papp(blank ? '#fdf3e0' : '#c79a66', 1.1), [], 0.014); k.blatt(bogen(0.17, 0.585), { farbe, muster: 'dielen', linie: 1, gross: 0.5 }, [], 0.026); k.blatt(kreis(0.06, 8).map(([a, c]): P2 => [a, c + 0.58]), glueht(WARM, 0.9, 0.7), [], 0.038); k.blatt(kreis(0.02, 6).map(([a, c]): P2 => [a - 0.11, c + 0.32]), { farbe: '#f7d77a', linie: 0.6 }, [], 0.038);
    k.bei(lage(0, 0, 0.075), () => k.quader(0.44, 0.045, 0.13, papp(blank ? '#f0cc84' : '#b98e62', 0.9)));
  }));
}
function laden(k: Bastler, plan: Hausplan, loch: Loch, h: number, t: number, arm: boolean, z: Zufall, fein: boolean): void {
  const art = plan.laden!, x = (loch.x0 + loch.x1) / 2, wand = t / 2, hoch = Math.min(h - 0.04, loch.y1 + 0.16), vor = arm ? 0.36 : 0.44;
  k.bei(lage(x, 0, wand), () => { klappe(k, art, plan.ton, z, fein, arm); if (fein && loch.y1 > 1.2) k.bei(lage(0, 0.98, -loch.tief), () => regal(k, art, z, fein, 0.76)); });
  k.bei(lage(x, 0, wand + 0.012), () => vordach(k, arm ? 0.94 : 1, hoch, vor, plan.ton, arm));
  // Das Schild hängt quer zur Gasse: So sieht man es, wenn man sie entlangläuft. Die große Ware steht auf dem Vordach.
  const y = Math.min(h - 0.02, hoch + 0.34) + (arm ? 0.12 : 0), g = arm ? 0.42 : 0.5, arm_ = x + (plan.samen % 2 ? 1 : -1) * 0.34;
  k.stueck(() => k.bei(lage(arm_, y, wand), () => { if (arm) k.linie([0, -0.16, -0.02], [0, 0, -0.02], 2.8, '#4d4668'); k.linie([0, 0, -0.02], [0, 0, 0.42], 2.6, '#4d4668'); k.linie([0, arm ? -0.12 : -0.15, 0], [0, 0, 0.2], 1.6, '#4d4668'); }));
  k.bei(lage(arm_, y - 0.42 * g - 0.02, wand + 0.24, R), () => schild(k, art, zweiter(plan.ton, 3), g));
  const q = arm ? 1.1 : 1.5;
  if (hoch + 0.34 < h + (arm ? 0.4 : 0)) k.bei(lage(2 * x - arm_ * 0.55 - x * 0.45, hoch - vor * 0.16, wand + vor * 0.45).scale({ x: q, y: q, z: q } as never), () => ware(k, art, z, plan.samen % 4));
}
/** Tür, Fenster und was sich an einer Wand so ansammelt: am Rand Balkone, Blumen und Messing, unter dem Bauch Kabel, Flicken und Leitern. */
function beiwerk(k: Bastler, form: Bauplatz['form'], plan: Hausplan, { b, t, h, arm, loch, platt }: Haus, z: Zufall, fein: boolean): void {
  const kugelig = form === 'rund', r = b / 2, bau = plan.bau, dick = bau === 'lockenwickler' ? 0.985 : bau === 'becher' ? 0.88 : bau === 'kronkorken' ? 0.96 : 1;
  /** Eine Stelle an der Vorderseite; auf einer Rundung zeigt sie schräg nach außen. */
  const vorn = (x: number, y: number, vor = 0.02): ReturnType<typeof lage> => { if (!kugelig) return lage(x, y, t / 2 + vor); const w = Math.asin(Math.max(-0.95, Math.min(0.95, x / r))); return lage(Math.sin(w) * (r * dick + vor), y, Math.cos(w) * (r * dick * platt + vor), Math.atan2(Math.sin(w) * platt, Math.cos(w))); };
  const farbe = (): string => (z() < 0.75 ? WARM : z() < 0.5 ? STEINLICHT : '#ff9ed2');
  if (arm) {
    if (!loch) {
      // Ein Schlafplatz obendrauf: ein Vorhang als Tür, ein rundes Fenster, eine Leiter aus Streichhölzern.
      const s = z() < 0.5 ? -1 : 1;
      k.bei(vorn(s * b * 0.24, 0, 0.034), () => { const u = Math.min(0.13, b * 0.18); k.blatt([[-u, 0.01], [u, 0.01], [u * 0.9, 0.56], [-u * 0.9, 0.56]], { farbe: zweiter(plan.ton, 5), muster: 'stoff', linie: 1 }); k.linie([-u * 1.3, 0.57, 0.012], [u * 1.3, 0.57, 0.012], 2.2, '#8a5426'); });
      k.bei(vorn(-s * b * 0.24, Math.min(0.72, h - 0.24), 0.034), () => fensterchen(k, 0.085, farbe(), 0.012));
    } else {
      for (const s of [-1, 1]) if (z() < 0.7) { const x = s * (b / 2 - 0.07); if (wandDa(loch, x, 0.86, 0.03)) k.bei(vorn(x, 0.86, 0.034), () => fensterchen(k, 0.05, farbe(), 0.012)); }
      if (b > 1 && !kugelig) k.bei(vorn(-b / 2 + 0.1, 0.24, 0.03), () => flicken(k, 0, 0, 0.13, zweiter(plan.ton, 4), z));
    }
    // Kabel, die jemand einfach drübergehängt hat, mit zwei Lämpchen daran.
    const x0 = -b / 2 + 0.05, x1 = b / 2 - 0.05, y = h - 0.03, n = 5; for (let i = 0; i < n; i++) { const a = i / n, c = (i + 1) / n, tief = (u: number): number => y - 0.13 * 4 * u * (1 - u); k.linie([x0 + (x1 - x0) * a, tief(a), t / 2 + 0.07], [x0 + (x1 - x0) * c, tief(c), t / 2 + 0.07], 1.4, '#3a3350'); }
    if (fein) for (const u of [0.3, 0.7]) k.bei(lage(x0 + (x1 - x0) * u, y - 0.15, t / 2 + 0.07), () => k.kugel(0.024, 5, glueht(farbe(), 1.2)));
    return;
  }
  // ---- Am Rand
  if (!loch) { tuer(k, vorn(0, 0, 0.02), zweiter(plan.ton, 5), 1, true); for (const s of [-1, 1]) k.bei(vorn(s * r * 0.72, 0.72, 0.05), () => { k.kugel(0.04, 6, glueht(WARM, 1.2, 0.6)); k.fleck(FLECK.schein, 0.17, 0.17, WARM, 0, 0.4); }); }
  const ab = loch ? 1.98 : 1.3, stock = 0.66;
  for (let y = ab, i = 0; y < h - 0.26; y += stock, i++) {
    // Wo beim Flakon das Etikett klebt, ist kein Fenster.
    if (form === 'kiste' && plan.bau === 'flakon' && h > 2 && Math.abs(y - etikett(h)) < 0.5) continue;
    if (i % 2 === (loch ? 1 : (plan.samen >> 3) % 2) && h - y > 0.5) {
      // Ein Balkon mit Glastür. Gleich über einem Laden nicht, da steht die große Ware auf dem Vordach.
      const f = farbe();
      balkon(k, vorn(0, y - 0.24, 0), Math.min(0.24, b * 0.24), zweiter(plan.ton, 6 + i));
      k.bei(vorn(0, y, 0.026), () => { k.blatt([[-0.13, -0.21], [0.13, -0.21], [0.13, 0.17], [0, 0.26], [-0.13, 0.17]], papp('#fdf3e0', 1), [], 0.012); k.blatt([[-0.095, -0.21], [0.095, -0.21], [0.095, 0.15], [0, 0.215], [-0.095, 0.15]], glueht(f, 0.9), [], 0.024); k.linie([0, -0.21, 0.03], [0, 0.2, 0.03], 1.2, '#a8742f'); k.linie([-0.095, 0, 0.03], [0.095, 0, 0.03], 1.2, '#a8742f'); });
      if (b > 0.98) for (const s of [-1, 1]) k.bei(vorn(s * b * 0.36, y + 0.02, 0.026), () => fensterchen(k, 0.07, farbe(), 0.012));
    } else for (const s of b > 0.75 ? [-1, 1] : [0]) k.bei(vorn(s * b * 0.235, y, 0.026), () => {
      const u = Math.min(0.1, b * 0.1), f = farbe();
      k.blatt([[-u - 0.03, -0.16], [u + 0.03, -0.16], [u + 0.03, 0.14], [0, 0.21], [-u - 0.03, 0.14]], papp('#fdf3e0', 1), [], 0.012); k.blatt([[-u, -0.13], [u, -0.13], [u, 0.12], [0, 0.17], [-u, 0.12]], glueht(f, 0.9), [], 0.024); k.linie([0, -0.13, 0.03], [0, 0.16, 0.03], 1.1, '#a8742f'); k.linie([-u, 0.01, 0.03], [u, 0.01, 0.03], 1.1, '#a8742f');
      if (fein && z() < 0.7) blumenkasten(k, z);
    });
  }
}
function blumenkasten(k: Bastler, z: Zufall): void {
  k.bei(lage(0, -0.225, 0.012), () => { k.brett(0.24, 0.055, 0.07, { ...HOLZ, linie: 0.7 }); for (let i = 0; i < 3; i++) k.bei(lage(-0.075 + i * 0.075, 0.075, 0.04), () => k.kugel(0.036 + z() * 0.014, 5, { farbe: ['#6f9f63', '#e79ab4', '#8fc07a', '#f7d77a'][Math.floor(z() * 4)]!, muster: 'flausch', linie: 0.5 })); });
}
