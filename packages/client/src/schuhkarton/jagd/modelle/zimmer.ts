/**
 * Die vier Zimmer des Alien: Böden, Mauern, Türen und Mauselöcher. Jedes hat seine Farbe an der Wand und am Boden; wer sich umschaut, weiß
 * ohne Karte, wo er ist. Alles ist für jemanden gebaut, der siebenmal so groß ist: Eine Diele ist breiter als ein Mensch hoch, und die
 * Scheuerleiste reicht ihm bis zum Bauch.
 *
 * Zwei Ansichten: Der Mensch steht zwischen zwölf Meter hohen Mauern. Für das Alien sind sie auf Kniehöhe abgeschnitten, sonst
 * verdeckte jede den Boden dahinter, und es griffe blind. Die Schnittfläche zeigt die Wellpappe: Hier geht es weiter hinauf.
 */
import { GLAESER, GLASMASS, INNEN, KLEINHAUS, LACHEN, LOCHHOEHE, MAUER, MAUERN, MAUSELOECHER, SCHNEE, STATIONEN, TUEREN, type Durchbruch } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { Raum } from '@brauweg/schuhkarton-kern/jagd/typen';

import { amBoden, FARBE, FLECK, lage, type Anstrich, type Bastler, type Muster, type P2 } from '../../modelle/stil-haus';
import { FENSTER, GITTER, GITTERBREITE, KLAPPE, KLAPPENBREITE, SCHEIBE, zettel } from './ausgaenge';
import { alsUmriss, AUSSENWAND, HOLZ, kasten, klecks, kreis, LEISTE, SCHNITT, SPURFARBEN, type Abteil, type Haus, type Kanten, type Zufall } from './formen';

const HALBMAUER = MAUER.dicke / 2, R = Math.PI / 2;
/** Der freie Raum zwischen den Mauern. */
export const RAUM: Readonly<Record<Raum, Kanten>> = {
  schlafzimmer: { x0: INNEN.x0, x1: MAUER.x - HALBMAUER, z0: INNEN.z0, z1: MAUER.z - HALBMAUER },
  werkstatt: { x0: MAUER.x + HALBMAUER, x1: INNEN.x1, z0: INNEN.z0, z1: MAUER.z - HALBMAUER },
  wohnzimmer: { x0: INNEN.x0, x1: MAUER.x - HALBMAUER, z0: MAUER.z + HALBMAUER, z1: INNEN.z1 },
  kueche: { x0: MAUER.x + HALBMAUER, x1: INNEN.x1, z0: MAUER.z + HALBMAUER, z1: INNEN.z1 },
};
const RAEUME = Object.keys(RAUM) as Raum[];
const TAPETE: Readonly<Record<Raum, Muster>> = { schlafzimmer: 'schlafen', werkstatt: 'werken', wohnzimmer: 'wohnen', kueche: 'kueche' };
const FUGENFARBE: Readonly<Record<Raum, string>> = { schlafzimmer: '#f1ead9', werkstatt: '#8b9a90', wohnzimmer: FARBE.creme, kueche: FARBE.creme };
export const SCHNITTKANTE: Anstrich = { muster: 'welle', linie: 1.1 };
/** Oberkante der Türen des Alien. */
const TUERHOEHE = 10.2;
const LEISTENHOEHE = 0.55;
/** So viel Wand rings um ein Mauseloch gehört zum gefressenen Rand. */
const LOCHRAND = 0.5, LOCHOBEN = LOCHHOEHE + 0.3;
/** Das Mauseloch wird für das Alien so weit zusammengedrückt, dass es unter der abgeschnittenen Mauer endet: Man sieht, dass eines da ist, und auch, dass die Hand nicht hineinkommt. */
export const LOCHSTAUCHUNG = SCHNITT / LOCHOBEN;

// ---------------------------------------------------------------- Mauern

interface Oeffnung { von: number; bis: number; unten: number; oben: number; art: 'tuer' | 'maus' | 'ausgang' }
const tuer = (t: Durchbruch): Oeffnung => ({ von: t.von, bis: t.bis, unten: 0, oben: TUERHOEHE, art: 'tuer' });
const maus = (t: Durchbruch): Oeffnung => ({ von: t.von - LOCHRAND, bis: t.bis + LOCHRAND, unten: 0, oben: LOCHOBEN, art: 'maus' });
const um = (mitte: number, breite: number, unten: number, oben: number): Oeffnung => ({ von: mitte - breite / 2, bis: mitte + breite / 2, unten, oben, art: 'ausgang' });
/** Öffnungen in Weltmaßen längs ihrer Wandlinie. */
const OEFFNUNGEN: readonly (Oeffnung & { achse: 'x' | 'z'; bei: number })[] = [
  ...TUEREN.map((t) => ({ ...tuer(t), achse: t.achse, bei: MAUER[t.achse] })), ...MAUSELOECHER.map((t) => ({ ...maus(t), achse: t.achse, bei: MAUER[t.achse] })),
  { achse: 'z', bei: INNEN.z0, ...um(KLAPPE.a.x, KLAPPENBREITE, 0, SCHNITT) },
  { achse: 'x', bei: INNEN.x1, ...um(FENSTER.a.z, SCHEIBE.breite, SCHEIBE.unten, SCHEIBE.oben) },
  { achse: 'x', bei: INNEN.x0, ...um(GITTER.a.z, GITTERBREITE, 0, SCHNITT) },
];
/** Die Öffnungen einer Seite, längs gemessen von ihrer linken Ecke aus. */
interface Loch { a: number; b: number; unten: number; oben: number; art: Oeffnung['art'] }
const loecher = (achse: 'x' | 'z', bei: number, von: number, bis: number, links: (w: number) => number): Loch[] =>
  OEFFNUNGEN.filter((o) => o.achse === achse && Math.abs(o.bei - bei) < 1 && o.von >= von - 1e-6 && o.bis <= bis + 1e-6)
    .map((o) => { const p = links(o.von), q = links(o.bis); return { a: Math.min(p, q), b: Math.max(p, q), unten: o.unten, oben: o.oben, art: o.art }; }).sort((p, q) => p.a - q.a);

/** Ein Stück Wandfläche, am Schnitt geteilt: Darüber sieht es nur der Mensch. */
function feld({ k, fest, wand }: Abteil, x0: number, x1: number, u: number, o: number, a: Anstrich, z = 0): void {
  if (x1 - x0 < 1e-6) return;
  for (const [bone, y0, y1] of [[fest, u, Math.min(o, SCHNITT)], [wand, Math.max(u, SCHNITT), o]] as const) if (y1 - y0 > 1e-6) k.an(bone, () => k.blatt([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], a, [], z));
}
const senkrecht = ({ k, fest, wand }: Abteil, x: number, u: number, o: number, z = 0.004): void => {
  if (u < SCHNITT) k.an(fest, () => k.linie([x, u, z], [x, Math.min(o, SCHNITT), z], 1.3));
  if (o > SCHNITT) k.an(wand, () => k.linie([x, Math.max(u, SCHNITT), z], [x, o, z], 1.3));
};
/** Ein Brett, das am Schnitt endet und darüber nur für den Menschen weitergeht. */
export function pfosten({ k, fest, wand }: Abteil, x: number, b: number, hoch: number, dick: number, a: Anstrich, z = 0): void {
  k.an(fest, () => k.bei(lage(x, 0, z + dick / 2), () => k.brett(b, SCHNITT, dick, a)));
  k.an(wand, () => k.bei(lage(x, SCHNITT, z + dick / 2), () => k.brett(b, hoch - SCHNITT, dick, a)));
}

/** Eine Zimmerseite, wie man vor ihr steht: x nach rechts, die Wand bei z = 0. */
function seite(a: Abteil, l: number, auf: readonly Loch[], r: Raum, z: Zufall): void {
  const { k, fest, wand, loch } = a, tapete: Anstrich = { muster: TAPETE[r] }, leiste: Anstrich = { farbe: FUGENFARBE[r], muster: 'stift', linie: 1 };
  let ab = 0;
  for (const o of [...auf, { a: l, b: l, unten: 0, oben: 0, art: 'ausgang' } as Loch]) {
    feld(a, ab, o.a, 0, MAUER.hoehe, tapete);
    // Die Leiste reicht bis an den Türrahmen, nicht dahinter.
    const vorn = auf.find((e) => e.b === ab)?.art === 'tuer' ? RAHMEN : 0, hinten = o.art === 'tuer' && o.b > o.a ? RAHMEN : 0, x0 = ab + vorn, x1 = o.a - hinten;
    if (x1 - x0 > 0.05) k.an(fest, () => {
      k.bei(lage((x0 + x1) / 2, 0, 0.05), () => k.brett(x1 - x0, LEISTENHOEHE, 0.1, leiste));
      k.linie([x0, LEISTENHOEHE - 0.12, 0.104], [x1, LEISTENHOEHE - 0.12, 0.104], 0.7);
      // An den Wänden ist der Boden dunkler, sonst schwebten sie.
      k.bei(amBoden((x0 + x1) / 2, 0.02, 0.9, Math.PI), () => k.fleck(FLECK.kante, (x1 - x0) / 2, 0.9, FARBE.loch, 0.3, 0.3));
    });
    if (o.b > o.a) {
      feld(a, o.a, o.b, 0, o.unten, tapete);
      feld(a, o.a, o.b, o.oben, MAUER.hoehe, tapete);
      if (o.art === 'tuer') rahmen(a, o.a, o.b);
      if (o.art === 'maus') k.an(loch, () => k.bei(lage((o.a + o.b) / 2, 0, 0), () => mauseloch(k, tapete, z, (o.a + o.b) / 2)));
    }
    ab = o.b;
  }
  for (const x of [0, l]) senkrecht(a, x, 0, MAUER.hoehe, 0.02);
  // Die Deckenkante: Darüber ist nur noch Papierhimmel.
  k.an(wand, () => k.bei(lage(l / 2, MAUER.hoehe - 0.7, 0.18), () => k.brett(l, 0.7, 0.36, leiste)));
}

const RAHMEN = 0.95;
function rahmen(a: Abteil, x0: number, x1: number): void {
  const lack: Anstrich = { ...LEISTE, linie: 1.3 };
  for (const [x, s] of [[x0, -1], [x1, 1]] as const) {
    pfosten(a, x + (s * RAHMEN) / 2, RAHMEN, TUERHOEHE, 0.16, lack);
    pfosten(a, x + s * RAHMEN * 0.5, RAHMEN * 0.4, TUERHOEHE - 0.3, 0.07, { ...lack, linie: 0.8 }, 0.16);
    // Klötzchen am Fuß.
    a.k.an(a.fest, () => a.k.bei(lage(x + (s * (RAHMEN + 0.1)) / 2, 0, 0.12), () => a.k.brett(RAHMEN + 0.1, 0.62, 0.24, lack)));
  }
  a.k.an(a.wand, () => a.k.bei(lage((x0 + x1) / 2, TUERHOEHE, 0.1), () => a.k.brett(x1 - x0 + 2 * RAHMEN + 0.3, 0.9, 0.24, lack)));
}

/** Gefressener Rand: Er bleibt überall ein wenig außerhalb der Öffnung im Kern. Wo man Wand sieht, ist auch welche. */
function mauseloch(k: Bastler, tapete: Anstrich, z: Zufall, mitte: number): void {
  const l = MAUSELOECHER[0]!, r = (l.bis - l.von) / 2, b = r + LOCHRAND, tief = HALBMAUER;
  const innen: P2[] = [[-r - 0.04, 0], [-r - 0.16, 0.28], [-r - 0.02, 0.5], [-r - 0.12, 0.84], [-r + 0.02, 1.1], [-0.42, 1.42], [-0.16, 1.5], [0.04, 1.66], [0.3, 1.52], [r - 0.12, 1.34], [r + 0.03, 1.04], [r + 0.15, 0.74], [r + 0.03, 0.46], [r + 0.12, 0.2], [r + 0.04, 0]];
  // Vom Anfang der Wand aus gemessen, damit das Muster der Tapete durchläuft.
  k.bei(lage(-mitte, 0, 0), () => k.blatt(([[-b, 0], ...innen, [b, 0], [b, LOCHOBEN], [-b, LOCHOBEN]] as P2[]).map(([x, y]): P2 => [x + mitte, y]), tapete));
  // Der Gang dahinter, bis zur Mitte der Mauer; die andere Hälfte baut das Nachbarzimmer.
  const dunkel: Anstrich = { farbe: '#4a3730', muster: 'pappe' };
  for (let i = 0; i + 1 < innen.length; i++) {
    const [ax, ay] = innen[i]!, [bx, by] = innen[i + 1]!, w = Math.atan2(by - ay, bx - ax), len = Math.hypot(bx - ax, by - ay);
    k.bei(lage(ax, ay, 0, 0, 0, w), () => k.bei(amBoden(0, 0, 0), () => k.blatt([[0, 0], [len, 0], [len, tief], [0, tief]], dunkel)));
  }
  k.zug(innen, FARBE.pappeTief, 5, 0.01);
  k.zug(innen, FARBE.tinte, 1.6, 0.016);
  k.bei(amBoden(0, 0.012, -tief / 2), () => k.blatt(kasten(2 * r + 0.2, tief), { farbe: '#8d6a4b', muster: 'dielen' }));
  // Krümel.
  for (let i = 0; i < 5; i++) k.bei(amBoden((z() - 0.5) * 1.5, 0.028, 0.25 + z() * 0.5, z() * 6), () => k.blatt(kreis(0.05 + z() * 0.05, 5), { farbe: FARBE.pappe, linie: 0.7 }));
  zettel(k, 0, 1.25, 0, z);
}

/** Schnittflächen der Mauern und die Laibungen der Türen; an den Kreuzungen gehört die Fläche einer Mauer allein, sonst flimmerte sie. */
function mauerkronen(h: Haus): void {
  const krone = (a: Abteil, x0: number, x1: number, z0: number, z1: number): void => { if (x1 - x0 > 0.01 && z1 - z0 > 0.01) a.k.an(a.krone, () => a.k.bei(amBoden(0, SCHNITT, 0), () => a.k.blatt(alsUmriss({ x0, x1, z0, z1 }), SCHNITTKANTE))); };
  const west = MAUER.x - HALBMAUER, ost = MAUER.x + HALBMAUER;
  for (const m of MAUERN) {
    const x0 = m.x - m.b / 2, x1 = m.x + m.b / 2, z0 = m.z - m.t / 2, z1 = m.z + m.t / 2;
    if (m.b < m.t || x1 <= west || x0 >= ost) krone(h[m.b < m.t ? (m.z < MAUER.z ? 'schlafzimmer' : 'wohnzimmer') : m.x < MAUER.x ? 'wohnzimmer' : 'kueche'], x0, x1, z0, z1);
    else { krone(h.wohnzimmer, x0, west, z0, z1); krone(h.kueche, ost, x1, z0, z1); }
  }
  for (const l of MAUSELOECHER) {
    const quer = l.achse === 'x', mitte = (l.von + l.bis) / 2, x = quer ? MAUER.x : mitte, z = quer ? mitte : MAUER.z, a = h[quer ? (z < MAUER.z ? 'schlafzimmer' : 'wohnzimmer') : x < MAUER.x ? 'wohnzimmer' : 'kueche'];
    const lang = l.bis - l.von + 2 * LOCHRAND, [b, t] = quer ? [MAUER.dicke, lang] : [lang, MAUER.dicke];
    krone(a, x - b / 2, x + b / 2, z - t / 2, z + t / 2);
    // Gestrichelt wie auf einem Bauplan: Hier läuft unter der Schnittfläche ein Gang hindurch.
    a.k.an(a.krone, () => a.k.bei(amBoden(x, SCHNITT + 0.02, z, quer ? R : 0), () => { for (const s of [-1, 1]) for (const y of [-0.42, 0, 0.42]) a.k.zug([[s * 0.55, y - 0.13], [s * 0.55, y + 0.13]], FARBE.tinte, 3.4, 0); }));
  }
  for (const t of TUEREN) for (const [bei, dreh] of [[t.von, 0], [t.bis, Math.PI]] as const) {
    const quer = t.achse === 'x', x = quer ? MAUER.x : bei, z = quer ? bei : MAUER.z;
    // Die Stirnseite schaut in die Türöffnung.
    const a = h[quer ? (z < MAUER.z ? 'schlafzimmer' : 'wohnzimmer') : x < MAUER.x ? 'wohnzimmer' : 'kueche'];
    a.k.bei(lage(x, 0, z, quer ? dreh : R + dreh), () => a.k.bei(lage(-HALBMAUER, 0, 0), () => feld(a, 0, MAUER.dicke, 0, TUERHOEHE, { ...LEISTE, linie: 1.2 })));
  }
}

/** Fassade zum Garten, dazu die Schnittfläche der Außenwand. */
function aussen(h: Haus): void {
  const { x0, x1, z0, z1 } = INNEN, d = AUSSENWAND, pappe: Anstrich = { farbe: '#e2c79a', muster: 'pappe', gross: 3 }, a = h.garten, { k } = a;
  const stelle = (m: ReturnType<typeof lage>, l: number, auf: readonly Loch[]): void => k.bei(m, () => {
    let ab = 0;
    for (const o of [...auf, { a: l, b: l, unten: 0, oben: 0 }]) {
      feld(a, ab, o.a, -0.05, MAUER.hoehe, pappe);
      if (o.b > o.a) { feld(a, o.a, o.b, -0.05, o.unten, pappe); feld(a, o.a, o.b, o.oben, MAUER.hoehe, pappe); }
      ab = o.b;
    }
    for (const x of [0, l]) senkrecht(a, x, 0, MAUER.hoehe, 0.02);
    // Bretterfugen.
    k.an(a.wand, () => { for (const y of [2.6, 5.2, 7.8, 10.4]) k.linie([0, y, 0.01], [l, y, 0.01], 1); });
  });
  stelle(lage(x1 + d, 0, z0 - d, Math.PI), x1 - x0 + 2 * d, loecher('z', z0, x0, x1, (w) => x1 + d - w));
  stelle(lage(x0 - d, 0, z1 + d), x1 - x0 + 2 * d, []);
  stelle(lage(x0 - d, 0, z0 - d, -R), z1 - z0 + 2 * d, loecher('x', x0, z0, z1, (w) => w - z0 + d));
  stelle(lage(x1 + d, 0, z1 + d, R), z1 - z0 + 2 * d, loecher('x', x1, z0, z1, (w) => z1 + d - w));
  // Laibungen der drei Ausgänge in der Wand und die Krone.
  const tief: Anstrich = { farbe: '#8d6a4b', muster: 'pappe' };
  for (const o of OEFFNUNGEN.filter((e) => e.art === 'ausgang')) {
    const nord = o.achse === 'z', m = nord ? lage(0, 0, z0) : o.bei === x0 ? lage(x0, 0, 0, R) : lage(x1, 0, 0, -R), s = nord ? 1 : o.bei === x0 ? -1 : 1;
    k.bei(m, () => { for (const [w, dreh] of [[o.von, R], [o.bis, -R]] as const) k.bei(lage(s * w, 0, 0, s * dreh), () => k.bei(lage(dreh * s > 0 ? 0 : -d, 0, 0), () => feld(a, 0, d, o.unten, o.oben, tief))); });
  }
  k.an(a.krone, () => {
    const kante = (r: Kanten): void => k.bei(amBoden(0, SCHNITT, 0), () => k.blatt(alsUmriss(r), SCHNITTKANTE));
    kante({ x0: x0 - d, x1: x1 + d, z0: z0 - d, z1: z0 }); kante({ x0: x0 - d, x1: x1 + d, z0: z1, z1: z1 + d });
    kante({ x0: x0 - d, x1: x0, z0, z1 }); kante({ x0: x1, x1: x1 + d, z0, z1 });
  });
}

// ---------------------------------------------------------------- Boden

/** `r` ohne `loch`, in höchstens vier Stücken. */
function ohne(r: Kanten, loch: Kanten): Kanten[] {
  if (loch.x0 >= r.x1 || loch.x1 <= r.x0 || loch.z0 >= r.z1 || loch.z1 <= r.z0) return [r];
  const z0 = Math.max(r.z0, loch.z0), z1 = Math.min(r.z1, loch.z1);
  return [{ ...r, z1: z0 }, { ...r, z0: z1 }, { x0: r.x0, x1: loch.x0, z0, z1 }, { x0: loch.x1, x1: r.x1, z0, z1 }].filter((e) => e.x1 - e.x0 > 0.01 && e.z1 - e.z0 > 0.01);
}
/** `frei`: Dort liegt etwas darauf, etwa ein Teppich. Fugen und Nägel zeichneten sich sonst hindurch, denn Striche liegen immer eine Spur vor ihrer Fläche. */
function dielen(k: Bastler, z: Zufall, f: Kanten, toene: readonly string[], breit: number, lang: number, frei: readonly Kanten[] = []): void {
  const reihen = Math.round((f.z1 - f.z0) / breit), b = (f.z1 - f.z0) / reihen, fuge = 0.03;
  k.bei(amBoden(0, 0, 0), () => {
    k.blatt(alsUmriss(f), { farbe: FARBE.loch }, [], -0.03);
    for (let r = 0; r < reihen; r++) for (let x = f.x0 - ((r * lang * 0.37) % lang); x < f.x1; x += lang) {
      const d: Kanten = { x0: Math.max(f.x0, x) + fuge, x1: Math.min(f.x1, x + lang) - fuge, z0: f.z0 + r * b + fuge, z1: f.z0 + (r + 1) * b - fuge }, farbe = toene[Math.floor(z() * toene.length)]!, dreh = z();
      if (d.x1 - d.x0 < 0.3) continue;
      for (const s of frei.reduce<Kanten[]>((l, loch) => l.flatMap((e) => ohne(e, loch)), [d])) {
        k.blatt(alsUmriss(s), { farbe, muster: 'dielen', gross: 3 });
        for (const e of ['z0', 'z1'] as const) if (s[e] === d[e]) k.zug([[s.x0, -s[e]], [s.x1, -s[e]]], FARBE.holzTief, 0.9, 0);
        for (const e of ['x0', 'x1'] as const) if (s[e] === d[e]) {
          k.zug([[s[e], -s.z0], [s[e], -s.z1]], FARBE.holzTief, 0.9, 0);
          // An jedem Ende ein Nagel, so groß wie eine Hand.
          if (s.z0 === d.z0 && s.z1 === d.z1) k.bei(lage(s[e] + (e === 'x0' ? 0.35 : -0.35), -(s.z0 + s.z1) / 2, 0.008, 0, 0, dreh), () => k.blatt(kasten(0.15, 0.15), { farbe: '#7d6a50' }));
        }
      }
    }
  });
}
function kacheln(k: Bastler, f: Kanten, seite: number, toene: readonly [string, string]): void {
  const n = Math.round((f.x1 - f.x0) / seite), m = Math.round((f.z1 - f.z0) / seite), b = (f.x1 - f.x0) / n, t = (f.z1 - f.z0) / m, fuge = 0.035;
  k.bei(amBoden(0, 0, 0), () => {
    k.blatt(alsUmriss(f), { farbe: '#8f9d97' }, [], -0.03);
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      k.blatt(alsUmriss({ x0: f.x0 + i * b + fuge, x1: f.x0 + (i + 1) * b - fuge, z0: f.z0 + j * t + fuge, z1: f.z0 + (j + 1) * t - fuge }), { farbe: toene[(i + j) % 2]!, muster: 'papier', gross: 2, linie: 0.8, linienfarbe: '#7f8d88' });
    }
  });
}
/** Ein Teppich mit Rand und Fransen an den schmalen Seiten. */
function teppich(k: Bastler, f: Kanten, farbe: string, rand: string, streifen: string): void {
  const x = (f.x0 + f.x1) / 2, z = (f.z0 + f.z1) / 2, b = f.x1 - f.x0, t = f.z1 - f.z0;
  k.bei(amBoden(x, 0.012, z), () => {
    k.blatt(kasten(b, t), { farbe: rand, muster: 'stoff', gross: 2.4, linie: 1.1 });
    k.blatt(kasten(b - 1.1, t - 1.1), { farbe, muster: 'stoff', gross: 2.4, linie: 0.9 }, [], 0.006);
    k.zug(kasten(b - 1.9, t - 1.9), streifen, 8, 0.01, true);
    for (let i = 0; i <= Math.round(b / 0.6); i++) for (const s of [-1, 1]) k.zug([[-b / 2 + 0.15 + (i * (b - 0.3)) / Math.round(b / 0.6), (s * t) / 2], [-b / 2 + 0.15 + (i * (b - 0.3)) / Math.round(b / 0.6) + (i % 2 ? 0.05 : -0.05), s * (t / 2 + 0.4)]], rand, 6, 0);
  });
}

/** Schnee und Lachen: Hier hinterlässt man Spuren. Sie sind so groß wie im Kern, sonst klebte Farbe an jemandem, der daran vorbeilief. */
function flecken(h: Haus, z: Zufall, ecken: number): void {
  const n = ecken * 2;
  for (const [nr, s] of SCHNEE.entries()) {
    const { k, boden } = nr === 0 ? h.kueche : h.schlafzimmer;
    k.an(boden, () => {
      k.bei(amBoden(s.x, 0.02, s.z), () => {
        k.blatt(klecks(s, 1.01, n, z, 0.07), { farbe: '#c3d8e2', muster: 'papier', linie: 1, linienfarbe: '#8fb0c4' });
        k.blatt(klecks(s, 0.95, n, z, 0.08), { farbe: '#f4fafc', muster: 'papier', licht: [0.12, 0.2] }, [], 0.008);
        // Funkeln.
        for (let i = 0; i < 18; i++) { const w = z() * 6.28, r = Math.sqrt(z()) * 0.85, x = Math.cos(w) * s.rx * r, y = Math.sin(w) * s.rz * r; for (const d of [0, 1]) k.linie([x - 0.1 * (1 - d), y - 0.1 * d, 0.014], [x + 0.1 * (1 - d), y + 0.1 * d, 0.014], 1.8, '#a9c3cf'); }
      });
      for (let i = 0; i < 9; i++) { const w = (i / 9) * 6.28 + z() * 0.5, g = 0.18 + z() * 0.24; k.bei(lage(s.x + Math.cos(w) * s.rx * 0.98, 0, s.z + Math.sin(w) * s.rz * 0.98), () => k.kugel(g, Math.min(8, ecken), { farbe: '#f7fbfd', muster: 'papier', linie: 0.8, linienfarbe: '#a9c3cf' }, g * 0.45)); }
    });
  }
  for (const l of LACHEN) {
    const farbe = SPURFARBEN[l.farbe as 1 | 2 | 3], mehl = l.farbe === 3, { k, boden } = mehl ? h.kueche : h.werkstatt;
    k.an(boden, () => k.bei(amBoden(l.x, 0.026, l.z), () => {
      k.blatt(klecks(l, 1.02, n, z, mehl ? 0.05 : 0.14), { farbe, muster: mehl ? 'papier' : 'stift', linie: 1, linienfarbe: mehl ? FARBE.pappe : FARBE.tinte });
      // Ein Glanz am Rand, sonst sieht Farbe aus wie ein Loch.
      if (!mehl) k.bogen(0, 0, Math.min(l.rx, l.rz) * 0.72, '#ffffff', 3, 1.7, 2.8, 8);
      for (let i = 0; i < 6; i++) { const w = z() * 6.28, r = 1.06 + z() * 0.14; k.blatt(kreis(0.06 + z() * 0.09, 7).map(([x, y]) => [x + Math.cos(w) * l.rx * r, y + Math.sin(w) * l.rz * r] as const), { farbe, linie: 0.7 }); }
    }));
  }
}

function boeden(h: Haus, z: Zufall): void {
  const auf = (r: Raum, bau: (k: Bastler, f: Kanten) => void): void => { const { k, boden } = h[r]; k.an(boden, () => bau(k, RAUM[r])); };
  auf('wohnzimmer', (k, f) => {
    const matte: Kanten = { x0: 22.2, x1: 32.9, z0: 29.4, z1: 45.4 };
    dielen(k, z, f, ['#cf9f72', '#c79668', '#d6a97e', '#cb9a6c'], 1.32, 9.6, [matte, KLEINHAUS]);
    teppich(k, matte, '#5f8f9c', FARBE.creme, FARBE.senf);
  });
  auf('kueche', (k, f) => kacheln(k, f, 2.2, ['#eef1e6', '#a5c7c1']));
  auf('schlafzimmer', (k, f) => k.bei(amBoden(0, 0, 0), () => {
    // Auslegeware mit einem hellen Saum aus Garn.
    k.blatt(alsUmriss(f), { farbe: '#b3a0c4', muster: 'flausch' });
    k.blatt(kreis(1, 36).map(([x, y]): P2 => [x * 6.6 + 21, y * 5.4 - 12.6]), { farbe: FARBE.creme, muster: 'flausch', linie: 1.1 }, [], 0.01);
    k.blatt(kreis(1, 36).map(([x, y]): P2 => [x * 5.9 + 21, y * 4.7 - 12.6]), { farbe: '#d98f8a', muster: 'flausch', linie: 0.9 }, [], 0.016);
    k.blatt(kreis(1, 32).map(([x, y]): P2 => [x * 3.7 + 21, y * 2.8 - 12.6]), { farbe: '#efd9a4', muster: 'flausch', linie: 0.9 }, [], 0.022);
  }));
  // Werkstatt: helle Dielen, damit man die Farbe darauf sieht.
  auf('werkstatt', (k, f) => dielen(k, z, f, ['#ded6c4', '#d5ccb8', '#e6dfce'], 1.5, 11.4));
  // Schwellen in den Türen. An ihnen sieht das Alien auch von oben, wo es hindurchgeht.
  for (const t of TUEREN) {
    const quer = t.achse === 'x', mitte = (t.von + t.bis) / 2, x = quer ? MAUER.x : mitte, zz = quer ? mitte : MAUER.z, { k, boden } = h[quer ? (zz < MAUER.z ? 'schlafzimmer' : 'wohnzimmer') : x < MAUER.x ? 'wohnzimmer' : 'kueche'];
    k.an(boden, () => k.bei(amBoden(x, 0.008, zz, quer ? R : 0), () => {
      k.blatt(kasten(t.bis - t.von, MAUER.dicke + 0.1), { ...HOLZ, farbe: '#a86f43', gross: 3, linie: 1.3 });
      for (const s of [-1, 1]) k.zug([[(t.von - t.bis) / 2, s * (MAUER.dicke / 2 - 0.1)], [(t.bis - t.von) / 2, s * (MAUER.dicke / 2 - 0.1)]], FARBE.senf, 5, 0.006);
    }));
  }
  // Wo die Gläser stehen, klebt ein Ring. So weiß man auch ohne Gefangene, wohin das Alien trägt.
  for (const g of GLAESER) {
    const { k, boden } = h[RAEUME.find((r) => { const f = RAUM[r]; return g.x > f.x0 && g.x < f.x1 && g.z > f.z0 && g.z < f.z1; })!];
    k.an(boden, () => k.bei(amBoden(g.x, 0.03, g.z), () => {
      const a = GLASMASS.radius + 0.02, b = GLASMASS.radius + 0.24;
      k.blatt(kreis(b, 24), { farbe: FARBE.pflaume, muster: 'stift', linie: 1 }, [kreis(a, 24)]);
      for (let i = 0; i < 12; i++) { const w = (i / 12) * 2 * Math.PI; k.linie([Math.cos(w) * a, Math.sin(w) * a, 0.006], [Math.cos(w) * b, Math.sin(w) * b, 0.006], 2.4, FARBE.creme); }
    }));
  }
}

// ---------------------------------------------------------------- Wandschmuck

/** Bilder hängen für das Alien auf Augenhöhe, für den Menschen also hoch oben: Er sieht vor allem den Rahmen von unten. */
function schmuck(h: Haus): void {
  const an = (r: Raum, x: number, y: number, z: number, dreh: number, bau: (k: Bastler) => void): void => { const { k, oben } = h[r]; k.an(oben, () => k.bei(lage(x, y, z, dreh), () => bau(k))); };
  const bild = (r: Raum, x: number, z: number, dreh: number, b: number, hh: number, muster: Muster, farbe: string, y = 3.4): void => an(r, x, y + hh / 2, z, dreh, (k) => {
    const d = 0.42;
    for (const s of [-1, 1]) { k.bei(lage((s * (b + d)) / 2, -hh / 2 - d, 0.13), () => k.brett(d, hh + 2 * d, 0.26, { farbe, muster: 'tischholz', linie: 1.3 })); k.bei(lage(0, (s * (hh + d)) / 2 - d / 2, 0.13), () => k.brett(b, d, 0.26, { farbe, muster: 'tischholz', linie: 1.3 })); }
    k.blatt(kasten(b, hh), { muster, linie: 1 }, [], 0.08);
  });
  const { wohnzimmer: w, kueche: q, schlafzimmer: s, werkstatt: e } = RAUM;
  bild('wohnzimmer', w.x0, 39, R, 4.2, 4.2, 'wirDrei', FARBE.holzTief);
  bild('wohnzimmer', 11, w.z1, Math.PI, 5, 3.6, 'heftseite', FARBE.pflaume, 4);
  bild('wohnzimmer', 26.5, w.z1, Math.PI, 3.6, 3.6, 'herz', FARBE.senf, 6);
  bild('wohnzimmer', 12, w.z0, 0, 4.4, 3.4, 'wirDrei', FARBE.terrakotta, 7);
  bild('kueche', 44, q.z1, Math.PI, 3.4, 3.4, 'herz', FARBE.blaugrau);
  bild('kueche', 59, q.z1, Math.PI, 4.6, 3.8, 'heftseite', FARBE.terrakotta, 3.8);
  bild('schlafzimmer', s.x0, 18.6, R, 3.2, 3.2, 'herz', FARBE.creme, 4);
  bild('schlafzimmer', 30.4, s.z0, 0, 3.6, 3.6, 'wirDrei', FARBE.senf);
  bild('schlafzimmer', 14, s.z1, Math.PI, 4.4, 3.6, 'wirDrei', FARBE.creme, 3.8);
  bild('werkstatt', 58.5, e.z1, Math.PI, 5, 4, 'heftseite', FARBE.holzTief);
  bild('werkstatt', 40, e.z1, Math.PI, 3.2, 3.2, 'herz', FARBE.holzTief, 4);
  // Steckdosen: so groß wie ein halber Mensch, ein Stück über der Leiste.
  const dose = (r: Raum, x: number, z: number, dreh: number): void => an(r, x, 1.75, z, dreh, (k) => {
    k.bei(lage(0, -0.55, 0.05), () => k.brett(1.1, 1.1, 0.1, { farbe: FARBE.creme, muster: 'papier', linie: 1.3 }));
    k.bei(lage(0, 0, 0.104), () => { k.blatt(kreis(0.42, 16), { farbe: '#e2d8c4', linie: 1.1 }); for (const d of [-0.16, 0.16]) k.bei(lage(d, 0, 0.006), () => k.blatt(kreis(0.075, 8), { farbe: FARBE.tinte })); });
  });
  dose('wohnzimmer', 30.8, w.z0, 0); dose('wohnzimmer', w.x0, 33.6, R); dose('kueche', 56.6, q.z0, 0); dose('kueche', q.x0, 29, R); dose('kueche', 63, q.z1, Math.PI);
  dose('schlafzimmer', s.x1, 18.6, -R); dose('schlafzimmer', s.x0, 16, R); dose('werkstatt', e.x0, 18.4, R); dose('werkstatt', e.x1, 20.4, -R);
}

/**
 * Woran das Alien repariert, wenn etwas kaputtgeht (STATIONEN): Herd und Lampe sind Möbel, hier kommen Sicherungskasten und Wäsche dazu.
 * Gegen beides stößt niemand, also hängt das eine flach an der Wand und das andere liegt flach am Boden.
 */
function stationen(h: Haus): void {
  const { k, fest, boden, oben } = h.werkstatt, x = STATIONEN.kabel.x - 1.55, blech: Anstrich = { farbe: '#8fa3a8', muster: 'stift', linie: 1.4 }, kabel = [FARBE.terrakotta, FARBE.senf, FARBE.laub] as const;
  k.an(fest, () => k.bei(lage(x, 0.5, 0.14), () => k.brett(2.3, SCHNITT - 0.5, 0.28, blech)));
  k.an(oben, () => k.bei(lage(x, SCHNITT, 0.14), () => {
    k.brett(2.3, 3.3, 0.28, blech);
    k.bei(lage(0, 3.3, 0), () => k.brett(0.5, MAUER.hoehe - SCHNITT - 4, 0.2, { ...blech, farbe: FARBE.creme }));
    k.bei(lage(0, 0, 0.145), () => {
      k.bei(lage(0, 2.3, 0), () => { k.blatt(kreis(0.72, 3).map(([a, b]): P2 => [-b, a]), { farbe: FARBE.senf, linie: 1.5 }); k.blatt([[0.1, 0.42], [-0.2, -0.02], [-0.02, -0.02], [-0.1, -0.3], [0.2, 0.1], [0.02, 0.1]], { farbe: FARBE.tinte }, [], 0.008); });
      for (const [i, farbe] of kabel.entries()) k.bei(lage((i - 1) * 0.6, 0.35, 0), () => { k.blatt(kasten(0.42, 0.8).map(([a, b]): P2 => [a, b + 0.4]), { farbe: FARBE.creme, linie: 1.2 }); k.bei(lage(0, i === 1 ? 0.12 : 0.44, 0.06), () => k.brett(0.24, 0.26, 0.12, { farbe, linie: 1 })); });
    });
  }));
  k.an(boden, () => {
    // Die Kabel hängen heraus: Das ist es, was das Alien von oben sieht.
    for (const [i, farbe] of kabel.entries()) {
      const w = x + (i - 1) * 0.6, weit = 2.4 + i * 0.7;
      k.schlauch([[w, 0.62, 0.3], [w, 0.1, 0.42], [w + 0.3 * (i - 1), 0.06, 1.1], [w + 0.5, 0.06, weit * 0.7], [w + 0.2 + 0.3 * i, 0.06, weit]], 0.065, 5, { farbe, linie: 1 });
      k.bei(lage(w + 0.2 + 0.3 * i, 0, weit), () => k.quader(0.3, 0.14, 0.34, { farbe: FARBE.creme, linie: 1.1 }));
    }
  });
  // Frische Wäsche neben dem Bett: zwei Ringelsocken, jede so lang wie drei Menschen.
  const { k: s, boden: teppichboden } = h.schlafzimmer, { x: sx, z: sz } = STATIONEN.socken;
  s.an(teppichboden, () => { for (const [dx, dz, dreh, farbe, ringel] of [[0.5, 0.5, 0.5, '#7fa7b4', FARBE.creme], [-1.7, 0.2, -0.35, FARBE.terrakotta, FARBE.senf]] as const) s.bei(amBoden(sx + dx, 0.016, sz + dz, dreh), () => {
    s.blatt([[-0.5, 1.5], [0.5, 1.5], [0.48, -0.2], [0.62, -0.62], [1.3, -0.86], [1.56, -1.18], [1.36, -1.52], [0.5, -1.56], [-0.2, -1.4], [-0.54, -0.9]], { farbe, muster: 'stoff', gross: 2, linie: 1.3 });
    for (const y of [1.18, 0.7, 0.22]) s.blatt(kasten(0.97, 0.22).map(([a, b]): P2 => [a, b + y]), { farbe: ringel, muster: 'stoff', gross: 2 }, [], 0.008);
    s.blatt([[1.06, -0.8], [1.3, -0.86], [1.56, -1.18], [1.36, -1.52], [1.0, -1.53]], { farbe: ringel, muster: 'stoff', gross: 2, linie: 0.8 }, [], 0.008);
  }); });
}

export function baueZimmer(h: Haus, z: Zufall, ecken: number): void {
  boeden(h, z);
  flecken(h, z, ecken);
  for (const r of RAEUME) {
    const a = h[r], f = RAUM[r], b = f.x1 - f.x0, t = f.z1 - f.z0;
    for (const [m, l, auf] of [
      [lage(f.x0, 0, f.z0), b, loecher('z', f.z0, f.x0, f.x1, (w) => w - f.x0)], [lage(f.x1, 0, f.z1, Math.PI), b, loecher('z', f.z1, f.x0, f.x1, (w) => f.x1 - w)],
      [lage(f.x0, 0, f.z1, R), t, loecher('x', f.x0, f.z0, f.z1, (w) => f.z1 - w)], [lage(f.x1, 0, f.z0, -R), t, loecher('x', f.x1, f.z0, f.z1, (w) => w - f.z0)],
    ] as const) a.k.bei(m, () => seite(a, l, auf, r, z));
  }
  mauerkronen(h);
  aussen(h);
  schmuck(h);
  stationen(h);
}
