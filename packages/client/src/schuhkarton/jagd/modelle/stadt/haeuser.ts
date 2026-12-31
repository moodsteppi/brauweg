/**
 * Die Häuser von Tropfstadt: gebaut aus dem, was in einem Badezimmer herunterfällt, und aus dem, was vom Raumschiff übrig ist. Welches wo steht, in welcher Farbe und mit welchem Laden, sagt
 * `stadtplan` im Kern; die Körper stehen im Grundriss, hier kommt nur das Bild dazu. Oben schließt jedes genau dort ab, wo man steht.
 *
 * Jedes wird für sich gebaut: Null ist die Mitte am Fuß, vorn ist +z, x zeigt nach rechts, wenn man hinausschaut.
 */
import { THEKE, type Bauplatz, type Hausplan, type Kistenbau, type Turmbau } from '@brauweg/schuhkarton-kern/jagd/stadt';

import { FLECK, lage, mische, wuerfel, type Anstrich, type Bastler, type P2 } from '../../../modelle/stil-haus';
import { kasten, kreis, type Zufall } from '../formen';
import { BUNT, glatt, glueht, HOLZ, KUPFER, papp, R, STEINLICHT, WARM } from './bau';
import { fensterchen } from './markt';
import { marktstand, regal, schild, theke, vordach, ware } from './laeden';

const TON: Readonly<Record<Kistenbau | Turmbau, readonly string[]>> = {
  seife: ['#f3b9c6', '#bfe3d0', '#c9c4ec', '#f7e3a6', '#b9dcec', '#f2cdb0'], schachtel: ['#e2694f', '#eab04a', '#5f8fae', '#7fae6e', '#c78ac0', '#d9a566'], platine: ['#3f8a66', '#2f6f8a', '#5a4a94', '#3f7d4f', '#8a3f5c', '#2f7d78'],
  fliesen: ['#b9d6de', '#cfe3d6', '#e9d3dc', '#e6e0c4', '#c4cfe6', '#f0ece2'], schwamm: ['#f2d25a', '#f2a65a', '#9ccb86', '#f19ab4', '#8fc6de', '#e8d9b0'], handtuch: ['#d9785f', '#6f9fc0', '#eab04a', '#8fb77f', '#b586bd', '#f0dcc0'], batterien: ['#c8483a', '#4d4668', '#2f7d78', '#d98f3f', '#5f6fae', '#6f9f63'],
  klorolle: ['#d8b487', '#cda06c', '#dcc09a', '#c99a72', '#e0c4a0', '#d2ab84'], tube: ['#fbf7ec', '#dff1f4', '#ffe9ef', '#eaf5dc', '#fff1cf', '#e8e4f7'], shampoo: ['#7fc9b8', '#e79ab4', '#8fb0e0', '#eab04a', '#a48fd0', '#f0855c'], lockenwickler: ['#f19ab4', '#9fd8c4', '#c9a4e0', '#f7cf6a', '#8fc6de', '#f2a07a'],
  tiegel: ['#7fb7c9', '#c78ac0', '#9ccb86', '#e2694f', '#f0e3c4', '#6d7fc0'], becher: ['#eab04a', '#5f8fae', '#e79a78', '#f0ece2', '#8a5a9a', '#6fae9a'], badekugel: ['#f3a9c0', '#b7a4e6', '#a6dcc8', '#f7d77a', '#9cc9ee', '#f2b48c'],
};
const zweiter = (ton: number, n: number): string => BUNT[(ton * 3 + n) % 8]!;

/** Baut ein Haus samt Laden. */
export function baueHaus(k: Bastler, p: Bauplatz, plan: Hausplan, fein: boolean): void {
  const z = wuerfel(plan.samen), quer = p.front[0] !== 0, b = quer ? p.t : p.b, t = quer ? p.b : p.t, dreh = Math.atan2(p.front[0], p.front[1]), seite = p.theke ? (p.theke.x - p.x) * p.front[1] - (p.theke.z - p.z) * p.front[0] : 0;
  k.bei(lage(p.x, p.y0, p.z, dreh), () => {
    if (p.immer === 'stand') { marktstand(k, plan.laden!, plan.ton, z, fein); return; }
    if (p.immer === 'pumpwerk' || p.immer === 'rathaus') return;
    const weg = p.theke ? Math.abs(quer ? p.theke.x - p.x : p.theke.z - p.z) : 0;
    if (p.immer === 'block') { blockladen(k, plan, z, fein, weg); return; }
    k.bei(lage(0, 0.013, 0, 0, -R), () => k.fleck(p.form === 'rund' ? FLECK.rund : FLECK.kasten, b / 2 + 0.45, t / 2 + 0.45, '#0c0a1c', 0.42, 0));
    const nische = p.theke && !p.theke.tief && p.form === 'kiste' ? seite : null;
    if (p.form === 'kiste') kiste(k, plan, b, p.h, t, nische, seite, z, fein); else turm(k, plan, b / 2, p.h, p.spitz, z, fein);
    if (p.theke) laden(k, p, plan, seite, weg, t, z, fein);
    beiwerk(k, p, plan, b, t, z);
  });
}

// ---------------------------------------------------------------- Kisten

/** Vier Wände und ein Deckel. In der Vorderwand kann ein Verkaufsfenster sein, dahinter ist ein kleiner, heller Raum. */
function waende(k: Bastler, b: number, h: number, t: number, a: Anstrich, deckel: Anstrich, nische: number | null, innen = '#f7dca8'): void {
  const wand = (l: number): P2[] => [[-l / 2, 0], [l / 2, 0], [l / 2, h], [-l / 2, h]], x0 = (nische ?? 0) - 0.52, x1 = x0 + 1.04, y0 = 0.5, y1 = 1.62;
  k.stueck(() => {
    k.bei(lage(0, 0, t / 2), () => k.blatt(wand(b), a, nische === null ? [] : [[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]]));
    k.bei(lage(0, 0, -t / 2, Math.PI), () => k.blatt(wand(b), a)); k.bei(lage(b / 2, 0, 0, R), () => k.blatt(wand(t), a)); k.bei(lage(-b / 2, 0, 0, -R), () => k.blatt(wand(t), a));
    k.bei(lage(0, h, 0, 0, -R), () => k.blatt(kasten(b, t), deckel));
  });
  if (nische === null) return;
  const tief = 0.72, hell: Anstrich = { farbe: innen, muster: 'stift', linie: 0.8, licht: [0.1, 0.3] };
  k.bei(lage(nische, 0, t / 2 - tief), () => {
    k.blatt([[-0.52, y0], [0.52, y0], [0.52, y1], [-0.52, y1]], hell);
    for (const s of [-1, 1]) k.bei(lage(s * 0.52, 0, tief / 2, -s * R), () => k.blatt([[-tief / 2, y0], [tief / 2, y0], [tief / 2, y1], [-tief / 2, y1]], hell));
    k.bei(lage(0, y1, tief / 2, 0, R), () => k.blatt(kasten(1.04, tief), hell)); k.bei(lage(0, y0, tief / 2, 0, -R), () => k.blatt(kasten(1.04, tief), { ...hell, farbe: '#c79a66' }));
    k.bei(lage(0, 1.45, tief / 2), () => k.kugel(0.06, 6, glueht(WARM, 1.3)));
  });
}
function kiste(k: Bastler, plan: Hausplan, b: number, h: number, t: number, nische: number | null, seite: number, z: Zufall, fein: boolean): void {
  const farbe = TON[plan.bau as Kistenbau][plan.ton]!, zwei = zweiter(plan.ton, 2);
  switch (plan.bau as Kistenbau) {
    case 'seife': {
      waende(k, b, h, t, papp(farbe, 1.8), papp('#fdf6f0', 0), nische);
      // Die Ecken sind rund gewaschen, oben liegt Schaum wie Schnee und tropft über den Rand.
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.stueck(() => k.bei(lage(sx * (b / 2 - 0.02), 0, sz * (t / 2 - 0.02)), () => k.drehkoerper([[0.14, 0], [0.13, h - 0.02]], 7, papp(farbe, 1))));
      schaum(k, b, h, t, z, fein);
      for (let i = 0; i < 3; i++) k.bei(lage((z() - 0.5) * b * 0.8, h * (0.62 + z() * 0.25), t / 2 + 0.012), () => { k.bogen(0, 0, 0.13 + z() * 0.1, '#ffffff', 2, 0.4, 2.6, 6); });
      break;
    }
    case 'schachtel': {
      // Eine Streichholzschachtel: die Hülle bunt, an der Seite die Reibfläche, oben schaut die Lade heraus.
      waende(k, b, h, t, papp(farbe, 1.6), papp('#e6c594', 0), nische);
      for (const s of [-1, 1]) k.bei(lage(s * (b / 2 + 0.006), 0, 0, s * R), () => k.blatt(kasten(t * 0.82, h * 0.3).map(([x, y]): P2 => [x, y + h * 0.72]), { farbe: '#6a4238', muster: 'flausch', linie: 0.9 }));
      k.bei(lage(0, h * 0.8, t / 2 + 0.01), () => { k.blatt(kasten(b * 0.86, h * 0.26), papp('#fdf3e0', 1.1)); for (let i = 0; i < 9; i++) { const w = (i / 9) * Math.PI; k.linie([Math.cos(w) * 0.17, -h * 0.1 + Math.sin(w) * 0.17, 0.01], [Math.cos(w) * 0.36, -h * 0.1 + Math.sin(w) * 0.3, 0.01], 2.4, zwei); } k.blatt(kreis(0.15, 12).map(([x, y]): P2 => [x, y - h * 0.08]), papp(zwei, 1), [], 0.012); });
      rand(k, b, h, t, papp(farbe, 1.2), 0.1); streichhoelzer(k, b, h, t, z);
      break;
    }
    case 'platine': {
      const gruen: Anstrich = { farbe, muster: 'stift', linie: 1.5 }, gold = '#eab95c';
      waende(k, b, h, t, gruen, papp('#4d4668', 0), nische);
      for (const [dreh, l, w] of [[0, b, t], [R, t, b], [-R, t, b]] as const) k.bei(lage(0, 0, 0, dreh).multiply(lage(0, 0, w / 2 + 0.008)), () => {
        for (let i = 0; i < (fein ? 7 : 4); i++) { const x = (z() - 0.5) * l * 0.86, y = h * 0.62 + z() * h * 0.3, d = (z() < 0.5 ? -1 : 1) * 0.22, u = Math.max(-l / 2 + 0.1, Math.min(l / 2 - 0.1, x + d)); k.zug([[x, h - 0.05], [x, y], [u, y - Math.abs(u - x)], [u, y - 0.5]], gold, 1.8); k.blatt(kreis(0.045, 6).map(([a, c]): P2 => [a + u, c + y - 0.5]), { farbe: gold }, [], 0.004); }
        if (dreh || nische === null) k.bei(lage((z() - 0.5) * l * 0.3, h * 0.66, 0), () => { k.brett(0.42, 0.3, 0.09, papp('#2f2a3c', 1)); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) k.linie([-0.15 + i * 0.1, 0.15 + s * 0.15, 0.03], [-0.15 + i * 0.1, 0.15 + s * 0.23, 0.01], 2, '#dfe6ea'); });
        for (let i = 0; i < 3; i++) k.bei(lage((z() - 0.5) * l * 0.8, h * (0.5 + z() * 0.42), 0.02), () => k.kugel(0.045, 6, glueht(['#ff6b5e', '#ffd98a', STEINLICHT][i]!, 1.2)));
      });
      rand(k, b, h, t, { farbe: '#5a4a68', muster: 'stift', linie: 1.2 }, 0.08); kondensatoren(k, b, h, t, z);
      break;
    }
    case 'fliesen': {
      waende(k, b, h, t, papp('#8d7f98', 1.6), papp('#cfc4bd', 0), nische);
      const d = 0.44;
      for (const [dreh, l, w] of [[0, b, t], [R, t, b], [-R, t, b]] as const) { const nx = Math.floor(l / d), ny = Math.floor(h / d), sx = l / nx, sy = h / ny; k.bei(lage(0, 0, 0, dreh).multiply(lage(0, 0, w / 2 + 0.02)), () => k.stueck(() => { for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
        const x = -l / 2 + (i + 0.5) * sx, y = (j + 0.5) * sy;
        if (z() < 0.1 || (dreh === 0 && nische !== null && Math.abs(x - nische) < 0.52 + sx / 2 && y > 0.5 - sy / 2 && y < 1.62 + sy / 2)) continue;
        const e = (): number => (z() - 0.5) * 0.03;
        k.blatt([[x - sx / 2 + 0.03, y - sy / 2 + 0.03 + e()], [x + sx / 2 - 0.03, y - sy / 2 + 0.03], [x + sx / 2 - 0.03 + e(), y + sy / 2 - 0.03], [x - sx / 2 + 0.03, y + sy / 2 - 0.03 + e()]], { farbe: z() < 0.16 ? zwei : farbe, linie: 0.8 });
      } })); }
      rand(k, b, h, t, papp('#e9dcc2', 1.2), 0.12); borstensaum(k, b, h, t, zwei);
      break;
    }
    case 'schwamm': {
      waende(k, b, h - 0.34, t, { farbe, muster: 'flausch', linie: 1.8 }, papp(farbe, 0), nische);
      for (const [dreh, l, w] of [[0, b, t], [R, t, b], [-R, t, b]] as const) k.bei(lage(0, 0, 0, dreh).multiply(lage(0, 0, w / 2 + 0.008)), () => { for (let i = 0; i < (fein ? 13 : 7); i++) { const x = (z() - 0.5) * (l - 0.2), y = 0.12 + z() * (h - 0.6), g = 0.04 + z() * 0.075; if (dreh === 0 && Math.abs(x - seite) < 0.68 && y > 0.4 && y < 1.75) continue; k.blatt(kreis(g, 7).map(([a, c]): P2 => [a * 1.2 + x, c + y]), { farbe: '#8a6a3a', muster: 'stift' }); } });
      // Oben drauf die grüne Scheuerseite als Dach.
      k.stueck(() => k.bei(lage(0, h - 0.34, 0), () => k.quader(b + 0.16, 0.34, t + 0.12, { farbe: '#5f9a6a', muster: 'flausch', linie: 1.6 }, 0.02, z)));
      break;
    }
    case 'handtuch': {
      // Ein Gestell aus Zahnstochern, darüber ein Handtuch.
      waende(k, b, h, t, { farbe, muster: 'stoff', linie: 1.4 }, { farbe, muster: 'stoff' }, nische);
      for (const [dreh, l, w] of [[0, b, t], [R, t, b], [-R, t, b]] as const) k.bei(lage(0, 0, 0, dreh).multiply(lage(0, 0, w / 2 + 0.01)), () => { for (const y of [h * 0.72, h * 0.8]) k.blatt(kasten(l, y > h * 0.75 ? 0.07 : 0.16).map(([x, q]): P2 => [x, q + y]), { farbe: '#fdf3e0', muster: 'stoff' }); const n = Math.round(l / 0.12); for (let i = 0; i <= n; i++) k.linie([-l / 2 + (i / n) * l, 0.02, 0.012], [-l / 2 + (i / n) * l + 0.02, 0.17, 0.012], 1.6, '#fdf3e0'); });
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.stueck(() => k.bei(lage(sx * (b / 2 + 0.03), 0, sz * (t / 2 + 0.03)), () => k.drehkoerper([[0.055, 0], [0.05, h + 0.05], [0.01, h + 0.3]], 6, { ...HOLZ, linie: 1 })));
      break;
    }
    case 'batterien': {
      // Aufrecht nebeneinander: Rundungen vorn, oben die Pole unter einem Brett.
      const n = Math.max(3, Math.round(b / 0.8)), r = b / n / 2, hoch = h - 0.16;
      waende(k, b - r * 0.6, hoch, t, papp('#4d4668', 0), papp('#4d4668', 0), nische);
      for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const x = -b / 2 + r * (2 * i + 1), im = s > 0 && nische !== null && Math.abs(x - nische) < 0.52 + r; for (const [u, o] of im ? [[0, 0.48], [1.64, hoch]] as const : [[0, hoch]] as const) k.stueck(() => k.bei(lage(x, 0, s * (t / 2 - r)), () => { const m = hoch * 0.72, punkte: P2[] = [[r, u]]; if (u < m && o > m) punkte.push([r, m]); punkte.push([r, o]); k.drehkoerper(punkte, 12, papp(farbe, 1.2)); if (o === hoch) { k.drehkoerper([[r * 1.012, m], [r * 1.012, hoch - 0.02]], 12, papp('#e0b15a', 1)); } })); if (s > 0 && !im) k.bei(lage(x, hoch * 0.5, t / 2 + 0.012), () => { k.linie([-0.1, 0, 0], [0.1, 0, 0], 4, '#fdf3e0'); if (i % 2) k.linie([0, -0.1, 0], [0, 0.1, 0], 4, '#fdf3e0'); }); }
      k.stueck(() => k.bei(lage(0, hoch, 0), () => k.quader(b + 0.12, 0.16, t + 0.1, { ...HOLZ, linie: 1.5 }, 0.012, z)));
      break;
    }
  }
}
/** Leiste um das Dach. Sie schaut ein wenig darüber hinaus: Auf gleicher Höhe flackerten beide. */
function rand(k: Bastler, b: number, h: number, t: number, a: Anstrich, dick: number): void {
  k.stueck(() => { for (const [dreh, l, w] of [[0, b, t], [R, t, b], [Math.PI, b, t], [-R, t, b]] as const) k.bei(lage(0, h - dick * 1.4 + 0.014, 0, dreh).multiply(lage(0, 0, w / 2)), () => k.brett(l + dick * 1.6, dick * 1.4, dick, a)); });
}
/** Zahnbürstenborsten hängen als Traufe über die Wand. */
function borstensaum(k: Bastler, b: number, h: number, t: number, farbe: string): void {
  for (const [dreh, l, w] of [[0, b, t], [R, t, b], [-R, t, b]] as const) k.bei(lage(0, h - 0.12, 0, dreh).multiply(lage(0, 0, w / 2 + 0.06, 0, -0.3)), () => { const n = Math.round(l / 0.17); for (let i = 0; i < n; i++) { const x = -l / 2 + ((i + 0.5) / n) * l, u = l / n / 2 - 0.008; k.blatt([[x - u, 0], [x - u, -0.3 - (i % 3) * 0.03], [x + u, -0.32 + (i % 2) * 0.03], [x + u, 0]], { farbe: i % 2 ? farbe : '#fdf3e0', muster: 'welle', linie: 0.7 }); } });
}
function schaum(k: Bastler, b: number, h: number, t: number, z: Zufall, fein: boolean): void {
  k.stueck(() => { for (const [dreh, l, w] of [[0, b, t], [R, t, b], [-R, t, b]] as const) k.bei(lage(0, h, 0, dreh).multiply(lage(0, 0, w / 2 + 0.02)), () => { const n = Math.round(l / 0.3); for (let i = 0; i < n; i++) k.bei(lage(-l / 2 + ((i + 0.5) / n) * l, -0.09 - z() * 0.05, 0), () => k.kugel(0.17 + z() * 0.05, fein ? 7 : 5, { farbe: '#ffffff', linie: 0.9, licht: [0, 0.1] }, 0.1 + z() * 0.07)); }); });
}
function streichhoelzer(k: Bastler, b: number, h: number, t: number, z: Zufall): void {
  // Als Firstschmuck an der Rückkante: Da steht niemand.
  k.stueck(() => { for (let i = 0; i < 5; i++) k.bei(lage((i / 4 - 0.5) * b * 0.7, h, -t / 2 + 0.05, 0, 0, (z() - 0.5) * 0.3), () => { k.quader(0.05, 0.42 + z() * 0.2, 0.05, { ...HOLZ, linie: 0.8 }); k.bei(lage(0, 0.5, 0), () => k.kugel(0.055, 6, papp('#c8483a', 0.8), 0.08)); }); });
}
function kondensatoren(k: Bastler, b: number, h: number, t: number, z: Zufall): void {
  k.stueck(() => { for (let i = 0; i < 4; i++) k.bei(lage((i / 3 - 0.5) * b * 0.74, h, -t / 2 + 0.12), () => { const r = 0.07 + z() * 0.05; k.drehkoerper([[r, 0], [r, 0.2 + z() * 0.16], [r * 0.7, 0.4], [0, 0.4]], 7, papp(['#5f6fae', '#2f2a3c', '#d98f3f'][i % 3]!, 0.9)); }); });
  k.linie([b * 0.36, h, -t / 2 + 0.1], [b * 0.36, h + 0.9, -t / 2 + 0.1], 2.4, '#dfe6ea'); k.bei(lage(b * 0.36, h + 0.92, -t / 2 + 0.1), () => k.kugel(0.05, 6, glueht('#ff6b5e', 1.3)));
}

// ---------------------------------------------------------------- Türme

function turm(k: Bastler, plan: Hausplan, r: number, h: number, spitz: boolean, z: Zufall, fein: boolean): void {
  const farbe = TON[plan.bau as Turmbau][plan.ton]!, zwei = zweiter(plan.ton, 1), n = fein ? 18 : 12;
  switch (plan.bau as Turmbau) {
    case 'klorolle': {
      k.stueck(() => k.drehkoerper([[r, 0], [r, h - 0.02], [r - 0.06, h], ...(spitz ? [] : [[0, h] as P2])], n, { farbe, muster: 'pappe', linie: 1.6 }));
      // Die Naht läuft schräg herum, und ein Rest Papier hängt als Sonnensegel herab.
      for (let i = 0; i < 16; i++) { const w = i * 0.42, v = (i + 1) * 0.42, q = (h / 16) * i, s = (h / 16) * (i + 1); k.linie([Math.sin(w) * r * 1.004, q, Math.cos(w) * r * 1.004], [Math.sin(v) * r * 1.004, s, Math.cos(v) * r * 1.004], 1.4, '#a87b4e'); }
      k.stueck(() => k.drehkoerper([[r + 0.05, h * 0.74], [r + 0.06, h * 0.96], [r + 0.02, h * 0.97]], n, { farbe: '#fdfaf2', muster: 'flausch', linie: 1.2 }));
      if (spitz) borstendach(k, r, h, zwei, n);
      break;
    }
    case 'tiegel': {
      k.stueck(() => k.drehkoerper([[r * 0.94, 0], [r, 0.1], [r, h * 0.7], [r * 0.9, h * 0.76]], n, papp(farbe, 1.6)));
      k.stueck(() => k.drehkoerper([[r * 0.99, h * 0.76], [r * 0.99, h - 0.05], [r * 0.94, h], [0, h]], n, papp('#f4efe6', 1.5)));
      for (let i = 0; i < n; i++) { const w = ((i + 0.5) / n) * 2 * Math.PI; k.linie([Math.sin(w) * r, h * 0.78, Math.cos(w) * r], [Math.sin(w) * r, h - 0.07, Math.cos(w) * r], 1.2, '#b9ab98'); }
      k.stueck(() => k.drehkoerper([[r * 1.012, h * 0.3], [r * 1.012, h * 0.58]], n, papp('#fdf3e0', 1)));
      break;
    }
    case 'lockenwickler': {
      k.stueck(() => k.drehkoerper([[r * 0.9, 0], [r * 0.9, h - 0.04], [r * 0.84, h], ...(spitz ? [] : [[0, h] as P2])], n, papp(farbe, 1.5)));
      // Ringe und Stacheln.
      for (let y = 0.3; y < h - 0.1; y += 0.62) k.stueck(() => k.drehkoerper([[r * 0.9, y - 0.05], [r * 0.96, y - 0.04], [r * 0.96, y + 0.04], [r * 0.9, y + 0.05]], n, papp(farbe, 0.9)));
      for (let y = 0.6, j = 0; y < h - 0.2; y += 0.31, j++) for (let i = 0; i < 9; i++) { const w = ((i + (j % 2) / 2) / 9) * 2 * Math.PI; if (Math.cos(w) > 0.62 && y < 2) continue; k.linie([Math.sin(w) * r * 0.9, y, Math.cos(w) * r * 0.9], [Math.sin(w) * r * 1.02, y + 0.03, Math.cos(w) * r * 1.02], 3, zwei); }
      if (spitz) { k.stueck(() => k.drehkoerper([[r * 0.6, h], [r * 0.6, h + 0.14], [r * 0.98, h + 0.2], [r * 0.5, h + 0.7], [0, h + 1.05]], n, papp(zwei, 1.5))); k.bei(lage(0, h + 1.12, 0), () => k.kugel(0.1, 7, glueht(WARM, 1.2, 0.8))); }
      break;
    }
    case 'becher': {
      k.stueck(() => k.drehkoerper([[r * 0.84, 0], [r * 0.97, h - 0.1], [r, h - 0.05], [r * 0.97, h], [0, h]], n, papp(farbe, 1.6)));
      k.stueck(() => k.schlauch([[-r * 0.86, h * 0.26, -0.1], [-r - 0.3, h * 0.34, -0.14], [-r - 0.34, h * 0.62, -0.14], [-r * 0.92, h * 0.74, -0.1]], 0.085, 7, papp(farbe, 1.2)));
      for (const y of [h * 0.7, h * 0.78]) k.stueck(() => k.drehkoerper([[r * mische(0.84, 0.97, y / h) + 0.012, y - 0.05], [r * mische(0.84, 0.97, y / h) + 0.016, y + 0.05]], n, papp('#fdf3e0', 0.8)));
      break;
    }
    case 'badekugel': {
      k.stueck(() => k.drehkoerper([[r * 0.78, 0], [r * 0.97, h * 0.24], [r, h * 0.5], [r * 0.94, h * 0.78], [r * 0.76, h - 0.02], [0, h]], n, { farbe, muster: 'flausch', linie: 1.6 }));
      for (let i = 0; i < (fein ? 40 : 20); i++) { const w = z() * 6.28, y = 0.15 + z() * (h * 0.7), s = r * (y < h * 0.24 ? mische(0.78, 0.97, y / (h * 0.24)) : y < h / 2 ? mische(0.97, 1, (y / h - 0.24) / 0.26) : mische(1, 0.94, (y / h - 0.5) / 0.28)) + 0.012; k.bei(lage(Math.sin(w) * s, y, Math.cos(w) * s, w, 0, z() * 3), () => k.blatt(kasten(0.1, 0.045), papp(BUNT[Math.floor(z() * 8)]!, 0))); }
      break;
    }
    case 'shampoo': {
      k.stueck(() => k.drehkoerper([[r * 0.93, 0], [r, 0.12], [r, h * 0.74], [r * 0.86, h * 0.88], [r * 0.42, h * 0.97], [r * 0.38, h]], n, papp(farbe, 1.7)));
      k.stueck(() => k.drehkoerper([[r * 1.01, h * 0.44], [r * 1.01, h * 0.68]], n, papp('#fdf3e0', 1)));
      for (let i = 0; i < 5; i++) { const w = i * 1.25 + 0.6; k.bei(lage(Math.sin(w) * r * 1.02, h * 0.56, Math.cos(w) * r * 1.02, w), () => { k.blatt(kreis(0.13, 7), papp(zwei, 0.8)); k.blatt(kreis(0.05, 6), papp('#f7d77a', 0), [], 0.006); }); }
      // Der Pumpkopf ist ein Ausguck.
      k.stueck(() => { k.drehkoerper([[r * 0.46, h], [r * 0.46, h + 0.3], [r * 0.16, h + 0.34], [r * 0.16, h + 0.78]], fein ? 12 : 9, papp('#f4efe6', 1.4)); k.bei(lage(0, h + 0.78, 0.18), () => k.quader(0.42, 0.24, 0.98, papp('#f4efe6', 1.4), 0.01)); });
      k.bei(lage(0, h + 0.9, 0.68), () => k.kugel(0.09, 7, glueht(STEINLICHT, 1.2, 0.8)));
      break;
    }
    case 'tube': {
      // Sie steht auf ihrem Deckel, wird nach oben flach und ist am Ende gefalzt.
      const ring = (y: number, b: number, t: number): [number, number, number][] => Array.from({ length: n }, (_, i) => { const w = -(i / n) * 2 * Math.PI; return [Math.cos(w) * b, y, Math.sin(w) * t]; });
      k.stueck(() => k.drehkoerper([[r * 0.8, 0], [r * 0.72, 0.62], [r * 0.6, 0.66]], n, papp(zwei, 1.5)));
      for (let i = 0; i < n; i++) { const w = ((i + 0.5) / n) * 2 * Math.PI; k.linie([Math.sin(w) * r * 0.79, 0.06, Math.cos(w) * r * 0.79], [Math.sin(w) * r * 0.73, 0.58, Math.cos(w) * r * 0.73], 1.4); }
      k.stueck(() => k.haut([ring(0.66, r * 0.6, r * 0.6), ring(0.92, r * 0.98, r * 0.98), ring(h * 0.4, r, r * 0.92), ring(h * 0.72, r * 1.03, r * 0.6), ring(h + 0.35, r * 1.06, 0.07)].map((e) => e), papp(farbe, 1.7), 0.5));
      k.stueck(() => k.bei(lage(0, h + 0.33, 0), () => k.quader(r * 2.14, 0.3, 0.12, papp('#cfd8de', 1.3))));
      // Streifen und ein lachender Zahn als Wappen.
      for (const [y, c] of [[h * 0.5, zwei], [h * 0.56, '#5f8fae']] as const) { const q = mische(0.92, 0.6, (y / h - 0.4) / 0.32); k.stueck(() => k.haut([ring(y - 0.09, r * 1.022, r * (q + 0.028)), ring(y + 0.09, r * 1.028, r * (q + 0.01))], papp(c, 0), 0.5)); }
      k.bei(lage(0, h * 0.8, r * 0.52, 0, -0.17), () => { k.blatt([[-0.26, 0.24], [-0.3, 0.02], [-0.2, -0.3], [-0.12, -0.32], [-0.06, -0.08], [0.06, -0.08], [0.12, -0.32], [0.2, -0.3], [0.3, 0.02], [0.26, 0.24], [0.1, 0.3], [0, 0.24], [-0.1, 0.3]], glatt('#ffffff', 1.5)); for (const s of [-1, 1]) k.blatt(kreis(0.03, 6).map(([a, c]): P2 => [a + s * 0.1, c + 0.1]), { farbe: '#2d2a32' }, [], 0.01); k.bogen(0, 0.06, 0.08, '#2d2a32', 1.6, -2.6, -0.5, 5); });
      break;
    }
  }
}
/** Spitzdach aus Zahnbürstenborsten. */
function borstendach(k: Bastler, r: number, h: number, farbe: string, n: number): void {
  const m = n + 4;
  k.stueck(() => { for (const [y, r0, r1, hoch, versatz] of [[h - 0.16, r + 0.24, r * 0.62, 0.62, 0], [h + 0.34, r * 0.74, r * 0.1, 0.95, 0.5]] as const) for (let i = 0; i < m; i++) {
    const a = ((i + versatz) / m) * 2 * Math.PI, c = ((i + 1 + versatz) / m) * 2 * Math.PI, p = (w: number, q: number, u: number): [number, number, number] => [Math.sin(w) * q, u, Math.cos(w) * q], auf = (i % 2) * 0.05;
    k.haut([[p(a, r0, y - auf), p(c, r0, y - auf), p(c, r0 - 0.02, y - auf + 0.01), p(a, r0 - 0.02, y - auf + 0.01)], [p(a, r1, y + hoch), p(c, r1, y + hoch), p(c, r1 - 0.02, y + hoch), p(a, r1 - 0.02, y + hoch)]], { farbe: i % 3 ? farbe : '#fdf3e0', muster: 'welle', linie: 0 }, -1);
    k.linie(p(a, r0, y), p(a, r1, y + hoch), 1.1);
  } });
  k.linie([0, h + 1.1, 0], [0, h + 1.75, 0], 3, '#dfe6ea'); k.bei(lage(0, h + 1.8, 0), () => k.kugel(0.085, 7, glueht(STEINLICHT, 1.3, 0.8)));
}

// ---------------------------------------------------------------- Tür, Fenster, Laden

function tuer(k: Bastler, x: number, ort: (x: number) => ReturnType<typeof lage>, farbe: string): void {
  const bogen = (r: number, h: number): P2[] => [[r, 0], [r, h], ...Array.from({ length: 5 }, (_, i): P2 => { const w = ((i + 0.5) / 5) * Math.PI; return [Math.cos(w) * r, h + Math.sin(w) * r * 0.9]; }), [-r, h], [-r, 0]];
  k.stueck(() => k.bei(ort(x), () => { k.blatt(bogen(0.31, 0.78), papp('#f2dcb2', 1.3), [], 0.02); k.blatt(bogen(0.235, 0.76), { farbe, muster: 'dielen', linie: 1.1 }, [], 0.032); k.blatt(kreis(0.085, 8).map(([a, c]): P2 => [a, c + 0.74]), glueht(WARM, 0.9, 0.9), [], 0.04); k.blatt(kreis(0.028, 6).map(([a, c]): P2 => [a - 0.15, c + 0.42]), { farbe: '#f7d77a', linie: 0.7 }, [], 0.045); k.bei(lage(0, 0, 0.1), () => k.quader(0.56, 0.07, 0.2, papp('#e9dcc2', 1))); }));
}
function laden(k: Bastler, p: Bauplatz, plan: Hausplan, seite: number, weg: number, t: number, z: Zufall, fein: boolean): void {
  const art = plan.laden!, tief = p.theke!.tief, rund = p.form === 'rund', wand = t / 2, vor = tief ? 1.18 : 0.72, hoch = Math.min(p.h - 0.12, 2.08), breit = THEKE.b + 0.2;
  k.bei(lage(seite, 0, weg), () => theke(k, art, plan.ton, z, fein));
  k.bei(lage(seite, 0, wand - (rund ? 0.16 : 0)), () => vordach(k, breit, hoch, vor + (rund ? 0.16 : 0), plan.ton));
  if (tief && !rund) k.bei(lage(seite, 0.86, wand), () => regal(k, art, z, fein));
  if (tief && rund) k.bei(lage(seite * 0.4, 1, wand - 0.02), () => fensterchen(k, 0.22, WARM, 0.03));
  // Das Schild hängt quer zur Gasse: So sieht man es, wenn man sie entlangläuft. Die große Ware steht auf dem Vordach.
  const arm = seite + (seite > 0 ? 1 : -1) * (breit / 2 - 0.02), y = Math.min(p.h - 0.1, hoch + 0.42);
  k.stueck(() => k.bei(lage(arm, y, wand - (rund ? 0.35 : 0)), () => { k.linie([0, 0, 0], [0, 0, 0.95 + (rund ? 0.35 : 0)], 3.4, '#4d4668'); k.linie([0, -0.3, 0], [0, 0, 0.42], 2, '#4d4668'); }));
  k.bei(lage(arm, y - 0.36, wand + 0.55, R), () => schild(k, art, zweiter(plan.ton, 3), 0.8));
  const g = 2.7;
  if (p.h > 2.4) k.bei(lage(seite, hoch - vor * 0.14, wand + vor * 0.42).scale({ x: g, y: g, z: g } as never), () => ware(k, art, z, plan.samen % 4));
}
/** Ein Laden in einer Mauer: Torbogen, Regal, Vordach, Schild. */
function blockladen(k: Bastler, plan: Hausplan, z: Zufall, fein: boolean, weg: number): void {
  const art = plan.laden!, w = 0.05, bogen = (r: number, h: number): P2[] => [[r, 0], [r, h], ...Array.from({ length: 7 }, (_, i): P2 => { const u = ((i + 0.5) / 7) * Math.PI; return [Math.cos(u) * r, h + Math.sin(u) * 0.32]; }), [-r, h], [-r, 0]];
  k.bei(lage(0, 0, w), () => { k.blatt(bogen(0.86, 1.36), papp('#f2dcb2', 1.4), [], 0.012); k.blatt(bogen(0.76, 1.32), { farbe: '#5a3f58', muster: 'stift', linie: 1, licht: [0, 0.1] }, [], 0.022); k.fleck(FLECK.schein, 0.9, 1.1, WARM, 0, 0.12); });
  k.bei(lage(0, 0.62, w), () => regal(k, art, z, fein, 1.3));
  k.bei(lage(0, 0, w), () => vordach(k, 1.8, 1.96, 0.98, plan.ton));
  k.bei(lage(0, 0, weg), () => theke(k, art, plan.ton, z, fein));
  k.bei(lage(0.98, 1.5, w + 0.52, R), () => schild(k, art, zweiter(plan.ton, 3), 0.72)); k.linie([0.98, 1.84, w], [0.98, 1.84, w + 0.85], 3, '#4d4668');
}
/** Tür, Fenster und was sich an einer Wand so ansammelt: Kabel, Rohre, Blumenkästen, Leuchtdioden, eine Leiter. */
function beiwerk(k: Bastler, p: Bauplatz, plan: Hausplan, b: number, t: number, z: Zufall): void {
  const rund = p.form === 'rund', r = b / 2, dick = ['becher', 'badekugel'].includes(plan.bau ?? '') ? 0.9 : plan.bau === 'lockenwickler' ? 0.92 : plan.bau === 'tube' ? 0.84 : 1, laedt = p.theke !== null, seite = laedt ? ((p.theke!.x - p.x) * p.front[1] - (p.theke!.z - p.z) * p.front[0]) : 0;
  // Auf einer Rundung steht alles schräg zur Seite.
  const vorn = (x: number, y = 0, vor = 0.01): ReturnType<typeof lage> => { if (!rund) return lage(x, y, t / 2 + vor); const w = x / r; return lage(Math.sin(w) * (r * dick + vor), y, Math.cos(w) * (r * dick + vor), w); };
  const tx = rund ? (laedt ? (seite > 0 ? -1.05 : 1.05) * r * 0.9 : 0) : laedt ? (seite > 0 ? -1 : 1) * Math.min(b / 2 - 0.34, 0.8) : -0.4;
  tuer(k, tx, (x) => vorn(x, 0, 0.02), zweiter(plan.ton, 5));
  // Fenster in der oberen Etage und an den Seiten.
  const oben = laedt ? 2.55 : 1.55, farbe = (): string => (z() < 0.72 ? WARM : z() < 0.5 ? STEINLICHT : '#ff9ed2');
  for (let y = oben; y < p.h - (p.spitz ? 0.9 : 0.42); y += 0.92) for (const x of rund ? [-0.75, 0.75, 2.4, -2.4] : [-b * 0.27, b * 0.27]) {
    if (z() < 0.2 && y > oben) continue;
    k.bei(vorn(x * (rund ? r : 1), y, 0.035), () => {
      if (z() < 0.55) fensterchen(k, 0.19 + z() * 0.05, farbe()); else { k.blatt(kasten(0.46, 0.5), papp('#7a5636', 1)); k.blatt(kasten(0.36, 0.4), glueht(farbe(), 0.85), [], 0.012); k.linie([0, -0.2, 0.02], [0, 0.2, 0.02], 1.3, '#5a3b2a'); k.linie([-0.18, 0, 0.02], [0.18, 0, 0.02], 1.3, '#5a3b2a'); for (const s of [-1, 1]) k.blatt(kasten(0.15, 0.5).map(([a, c]): P2 => [a + s * 0.31, c]), { farbe: zweiter(plan.ton, 4), muster: 'welle', linie: 0.9 }, [], 0.015); }
      if (z() < 0.6) blumenkasten(k, z);
    });
  }
  if (!rund) for (const s of [-1, 1]) for (let y = 1.25; y < p.h - 0.45; y += 1.15) if (z() < 0.62) k.bei(lage((s * b) / 2 + s * 0.01, y, (z() - 0.5) * t * 0.4, s * R), () => fensterchen(k, 0.2, farbe(), 0.02));
  // Kabel an der Kante hinauf, daran Dioden; auf der anderen Seite ein Fallrohr aus einem Strohhalm.
  const kx = tx > 0 ? b / 2 - 0.1 : -b / 2 + 0.1;
  if (!rund) { for (let y = 0.1; y < p.h - 0.2; y += 0.6) k.linie([kx, y, t / 2 + 0.03], [kx + (z() - 0.5) * 0.08, Math.min(p.h, y + 0.6), t / 2 + 0.03], 2.2, '#3a3350'); k.stueck(() => k.schlauch([[-kx, 0.06, t / 2 + 0.07], [-kx, p.h - 0.2, t / 2 + 0.07], [-kx, p.h - 0.1, t / 2 - 0.02]], 0.045, 5, z() < 0.5 ? KUPFER : papp('#f4efe6', 0.9))); }
  else if (p.spitz && z() < 0.8) k.bei(lage(0, 0, 0, 1.9 + z()), () => { for (const s of [-0.12, 0.12]) k.linie([s, 0.1, r * dick + 0.06], [s, p.h * 0.7, r * dick + 0.06], 2.4, '#e6c594'); for (let y = 0.3; y < p.h * 0.7; y += 0.28) k.linie([-0.12, y, r * dick + 0.06], [0.12, y, r * dick + 0.06], 2, '#e6c594'); });
  // Ein Balkon aus einem Marmeladendeckel, hoch oben, wo niemand mit dem Kopf anstößt.
  if (p.spitz && p.h > 4) k.bei(vorn(0, p.h * 0.6, 0), () => { k.stueck(() => { k.drehkoerper([[0.4, 0], [0.42, 0.05], [0.42, 0.18], [0.39, 0.18], [0.38, 0.06], [0, 0.06]], 10, papp(zweiter(plan.ton, 6), 1.2)); }); k.bei(lage(0, 0.34, 0.05), () => k.blatt(kasten(0.34, 0.56), glueht(WARM, 0.85, 1.1))); });
}
function blumenkasten(k: Bastler, z: Zufall): void {
  k.bei(lage(0, -0.36, 0.01), () => { k.brett(0.42, 0.1, 0.12, { ...HOLZ, linie: 0.9 }); for (let i = 0; i < 4; i++) k.bei(lage(-0.15 + i * 0.1, 0.14, 0.07), () => k.kugel(0.06 + z() * 0.03, 5, { farbe: ['#6f9f63', '#8fc07a', '#e79ab4', '#527f55'][Math.floor(z() * 4)]!, muster: 'flausch', linie: 0.6 })); });
}
