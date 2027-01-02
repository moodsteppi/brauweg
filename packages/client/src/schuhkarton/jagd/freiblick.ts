/**
 * Entscheidet je Bildpunkt, was von Haus und Arm zu sehen ist. Ein Zimmer ist EIN Netz, einzelne Wände oder Tische lassen sich
 * darin nicht verstecken. Diese Dinge:
 *
 *  - Steht beim Menschen ein Gegenstand vor der eigenen Figur (ein Würfel, ein Busch, das Sofa), wird er im Ganzen durchscheinend: Der Umriss
 *    bleibt als Strich, die Flächen gehen. Ein Loch darin ginge auch, aber dann schaute man in etwas Hohles.
 *  - Steht eine Wand davor, fällt sie im Ganzen weg, soweit sie vor der Figur steht. Was stehen bleibt, sieht an der Schnittkante aus wie massive
 *    Pappe. Was zu einer Wand gehört, sagt nicht der Ort eines Bildpunkts, sondern die Mitte des Stücks, zu dem er gehört (`aStueck` in
 *    stil-haus.ts): Sonst fehlte allem, was an der Wand steht, eine Scheibe.
 *  - Wer unter den Dielen kriecht, und für alles, was nicht weiß, wozu es gehört (Glas, Risse), bleibt ein Kegel von der Kamera zur Figur frei.
 *  - Beim Alien ist nur hell, was der Server ihm zeigt: der Kreis um seine Hand, bis zur Mauer und durch offene Türen, und dahinter, wo ein
 *    hohes Möbel den Blick verstellt, ein Schatten; im Kleiderschrank und unter dem Bett nur, was dicht unter der Hand ist. Das ist keine
 *    Zierde: Was im Dunkeln geschieht, schickt der Server nicht, und ein heller leerer Boden sähe aus, als wäre niemand dort.
 *  - Unter dem Riesenbett ist es dunkel, für beide: Dort leuchten nur Lämpchen (bettlicht.ts).
 *  - Arm und Hand des Alien lassen sich durchscheinend stellen, damit es sieht, wonach es greift.
 *  - Ein Schild wird durchscheinend, sobald jemand dahintersteht, für beide Seiten und für jeden Menschen, den man sieht. Vor wem, rechnet freihalten.ts aus.
 *
 * Alle Höhen gelten im Bild, auch die der Körper: In der Garage liegen sie tiefer als im Kern (ebene.ts).
 *
 * Ränder lösen sich in Punkte auf statt in Glas (das bräuchte Sortieren). Der Ort eines Bildpunkts kommt aus `gl_FragCoord`, nicht aus
 * einem eigenen Varying: So passt derselbe Zusatz vor jeden Stoff, auch vor die mit Gelenken, ohne dessen Eckenrechnung zu kennen.
 */
import { Vector2, Vector3, Vector4, type Material, type Object3D, type PerspectiveCamera, type WebGLRenderer } from 'three';

import { BETT, FEST, HANDHOCH, HOCHPLATTEN, imSchrank, INNEN, KARTON, klemme, MAUER, MAUERN, MAUSELOECHER, MOEBEL, PAPPE, RAUMSCHIFF, RUTSCHBAHN, RUTSCHE as SPULE, RUTSCHE_MASS as SPULE_MASS, SCHRANK, TUEREN, unterkante, type Moebel } from '@brauweg/schuhkarton-kern/jagd/arena';
import { BAD, BADTUER, HEIZTUER } from '@brauweg/schuhkarton-kern/jagd/badezimmer';
import { BETTARTEN, unterBett } from '@brauweg/schuhkarton-kern/jagd/bett';
import { FELS, inHoehle, VERSATZ } from '@brauweg/schuhkarton-kern/jagd/biosphaere';
import { DECKMOEBEL } from '@brauweg/schuhkarton-kern/jagd/deckung';
import { GARAGE_MASS, rechteckIn } from '@brauweg/schuhkarton-kern/jagd/garagenplan';
import { AUSSENWAND, GARAGE, GARAGENTIEFE, GARAGENTOR, GARTENTUEREN, inGarage, VERBINDUNG } from '@brauweg/schuhkarton-kern/jagd/grund';
import { TERRARIENRAUM, TERRARIENTUER } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';
import type { Punkt, Punkt3, Rechteck } from '@brauweg/schuhkarton-kern/jagd/typen';
import { DECKUNG } from '@brauweg/schuhkarton-kern/jagd/werte';

import { STUECKMASS, STUECKORT } from '../modelle/stil-haus';
import { BETTLICHT } from './bettlicht';
import { bodenhoehe, insBild, tiefe } from './ebene';
import { durchblickt, SCHILDER_HOECHSTENS, type Durchblick } from './freihalten';
import { ARMLUFT } from './kameraarm';
import { badkoerper, mitGang, WANNENFRONT } from './freiblick-bad';
import { auskunft, WANDBIT } from './modelle/raumblick';
import { RAHMEN } from './modelle/tuerrahmen';
import { ausDerStadt, imHohlraum } from './stadtblick';

/** Bis hier bleibt stehen, was wegfällt: Man sieht noch, wo es ist. */
const FUSSLEISTE = 0.2;
/** So weit steht vor der Pappe des Schuhkartons innen etwas vor (ein Flicken) und außen (das Seil, der Aufkleber), und was an den Mauern hängt (Rahmen, Bilder, Schlösser). */
const NEBEN = 0.13, DRAUSSEN = 0.4, BEHANG = 0.5;
/** Bis hier reicht, was flach auf dem Boden liegt (Teppich, Fußmatte, Schnee). Und tiefer unter ihm ist nur, wer unter den Dielen kriecht. */
const BODEN = 0.07, KRIECHT = -0.3;
/** So viele große Körper können zugleich im Weg sein. Mehr kreuzt der kurze Blick der Menschenkamera nie, auch nicht im Kleiderschrank oder in einer Ecke der Garage, wo jede Wand zwei sind. */
const KOERPER_ZUGLEICH = 8;
/** Hier hören Dielen und Möbel nach unten auf. */
const UNTERKANTE = -0.5;
/** So weit hinter der Tapete der Garage fängt an, was schon zur anderen Seite der Mauer gehört. */
const INNEN_AB = 0.2;
const zahl = (n: number): string => n.toFixed(2);
const vier = (k: { x0: number; x1: number; z0: number; z1: number }): string => `vec4(${[k.x0, k.x1, k.z0, k.z1].map(zahl).join(', ')})`;

// ---------------------------------------------------------------- Was im Weg stehen kann

/** Ein Körper, der im Ganzen verschwindet: `teile` sagen, wo er wirklich steht, die Kanten, was mit ihm verschwindet. `geist`: Er wird durchscheinend, statt wie eine Wand bis auf einen Sockel zu fehlen. */
export interface Koerper { name: string; aussen: boolean; geist: boolean; x0: number; x1: number; z0: number; z1: number; y0: number; y1: number; teile: readonly (Rechteck & { unten: number; oben: number })[] }
const AUSSEN: ReadonlySet<string> = new Set(['west', 'ost', 'nord', 'sued', 'garage-west', 'terrarien-nord', 'terrarien-west', 'terrarien-west-aussen', 'terrarien-ost', 'terrarien-sued', ...['nord', 'ost', 'sued'].flatMap((s) => [`garage-${s}`, `garage-${s}-aussen`]), 'bad-nord', 'bad-west', 'bad-ost', 'bad-sued', 'bad-kerbe', 'heiz-nord', 'heiz-west', 'heiz-sued', 'tunnel-nord', 'tunnel-sued']);
const um = (name: string, x0: number, x1: number, z0: number, z1: number, y1: number, teile: Koerper['teile'], y0 = FUSSLEISTE, geist = false): Koerper => ({ name, aussen: AUSSEN.has(name), geist, x0, x1, z0, z1, y0, y1, teile });
const voll = (r: Rechteck, oben: number, unten = 0): Koerper['teile'][number] => ({ x: r.x, z: r.z, b: r.b, t: r.t, unten, oben });
/** Dasselbe in der Garage, wo im Bild alles tiefer steht. */
const drunten = (k: Koerper): Koerper => ({ ...k, y0: k.y0 - GARAGENTIEFE, y1: k.y1 - GARAGENTIEFE, teile: k.teile.map((t) => ({ ...t, unten: t.unten - GARAGENTIEFE, oben: t.oben - GARAGENTIEFE })) });
/** Höher ist keine Mauer, noch steht etwas darauf. */
const HOCH = 14;
/** Die vier Seiten des Schuhkartons. Jede verschwindet mit allem, was daran klebt. */
function kartonseiten(): Koerper[] {
  const { x0, x1, z0, z1 } = KARTON, d = PAPPE.dicke, a = d + DRAUSSEN, oben = PAPPE.hoehe, laengs = { z: (z0 + z1) / 2, t: z1 - z0 + 2 * d }, quer = { x: (x0 + x1) / 2, b: x1 - x0 + 2 * d };
  return [
    um('karton-west', x0 - a, x0 + NEBEN, z0 - a, z1 + a, oben + 0.5, [voll({ x: x0 - d / 2, b: d, ...laengs }, oben)]), um('karton-ost', x1 - NEBEN, x1 + a, z0 - a, z1 + a, oben + 0.5, [voll({ x: x1 + d / 2, b: d, ...laengs }, oben)]),
    um('karton-nord', x0 - a, x1 + a, z0 - a, z0 + NEBEN, oben + 0.5, [voll({ z: z0 - d / 2, t: d, ...quer }, oben)]), um('karton-sued', x0 - a, x1 + a, z1 - NEBEN, z1 + a, oben + 0.5, [voll({ z: z1 + d / 2, t: d, ...quer }, oben)]),
  ];
}

/** Matratze und Decke: Wer darunter ist, für den sind sie ganz weg, sonst schaute die Kamera nur auf das Bett. Steht es bloß davor, wird es durchscheinend wie jedes Möbel. */
const BETTDECKE = 'riesenbett';
/** Was wie die Bretter vom Kleiderschrank für sich allein wegfällt. */
const irrwand = (m: Moebel): boolean => imSchrank(m) || BETTARTEN.has(m.art);
/** Ab dieser Höhe über dem Garagenboden gehört die Spule zu ihrem oberen Teil: Er fängt unter der Stelle an, an der sie geteilt gebaut ist (antriebsspule.ts). */
const SPULENOBERTEIL = 2.7;
/** Über der Höhle im Terrarium geht alles weg, was höher liegt als hier, aber nur für den, der darin ist, und nur, wenn die Kamera darüber oder vor dem Felsen steht (hochkant tut sie das bei den Aufgaben am Glas). Draußen wird jeder Brocken für sich durchscheinend. */
// Der Schnitt liegt knapp unter dem Sturz über dem Eingang: Hochkant steht die Kamera so dicht davor, dass schon ein Streifen davon das halbe Bild füllte.
const HOEHLENDACH = 'hoehlendach', HOEHLENSCHNITT = VERSATZ.y + FELS.mund.hoch - 0.04, UNTERM_DACH = VERSATZ.y + 1.95;
const BROCKEN = FEST.filter((f) => f.id.startsWith('laser-') || f.id === 'kaefig');
const RUTSCHE = 'rutsche', RUTSCHE_OBEN = 'rutsche-oben', SCHIFFSBODEN = 'raumschiff-boden', BAHN: readonly Punkt3[] = RUTSCHBAHN.map(insBild);
/** Wer auf ihr sitzt, unter dem bleibt sie stehen, auch wenn er schon tiefer ist als ihr oberes Ende. */
const rutscht = (p: Punkt3): boolean => BAHN.some((b, i) => {
  const a = BAHN[i - 1];
  if (!a) return false;
  const [dx, dy, dz] = [b.x - a.x, b.y - a.y, b.z - a.z], t = klemme(((p.x - a.x) * dx + (p.y - a.y) * dy + (p.z - a.z) * dz) / (dx * dx + dy * dy + dz * dz), 0, 1);
  return Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t, p.z - a.z - dz * t) < 0.6;
});
/**
 * Das Raumschiff: rundum vier Stücke vom Rand, damit für jemanden darin nur das wegfällt, was zwischen ihm und der Kamera steht, und der Boden für jemanden, der dahinter
 * steht. Wer darunter ist, für den bleibt alles, dort duckt sich die Kamera mit (kamera.ts).
 */
function schiff(): Koerper[] {
  const { x, z, radius, unten, boden, rand } = RAUMSCHIFF, weit = radius + 1.4, innen = radius - rand.dick - 0.35, oben = 7.4, posten = FEST.filter((f) => f.id.startsWith('raumschiff-rand-')).map((f) => voll(f, rand.hoehe, unten)), auf = boden + 0.03;
  const seite = (name: string, x0: number, x1: number, z0: number, z1: number): Koerper => um(`raumschiff-${name}`, x0, x1, z0, z1, oben, posten.filter((p) => p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1), auf, true);
  const platte = FEST.find((f) => f.id === SCHIFFSBODEN)!, kante = 1.7 * radius;
  return [
    seite('west', x - weit, x - innen, z - weit, z + weit), seite('ost', x + innen, x + weit, z - weit, z + weit), seite('nord', x - weit, x + weit, z - weit, z - innen), seite('sued', x - weit, x + weit, z + innen, z + weit),
    um(SCHIFFSBODEN, x - weit, x + weit, z - weit, z + weit, auf, [voll({ x, z, b: kante, t: kante }, platte.y, unten)], unten - 0.3, true),
  ];
}
function sammle(): Koerper[] {
  const rutschteile = FEST.filter((f) => f.id.startsWith('rutsche-')), { mitte, fuss } = SPULE;
  const { x0, x1, z0, z1 } = INNEN, h = MAUER.dicke / 2 + BEHANG, d = 1.2, g = GARAGE, gx = (g.x0 + g.x1) / 2, gz = (g.z0 + g.z1) / 2, e = TERRARIENRAUM, ex = (e.x0 + e.x1) / 2, ez = (e.z0 + e.z1) / 2;
  const mauer = (achse: 'x' | 'z'): Koerper['teile'] => {
    const bei = MAUER[achse], quer = (r: Rechteck): boolean => (achse === 'x' ? r.b < r.t : r.b > r.t) && Math.abs(r[achse] - bei) < 0.01;
    // Der Türrahmen steht auf beiden Seiten vor. Ohne ihn verdeckte er halb, wer dicht dahinter an der Wand steht.
    const rahmen = TUEREN.filter((t) => t.achse === achse).flatMap((t) => [t.von - RAHMEN.breit / 2, t.bis + RAHMEN.breit / 2]).map((l) => {
      const dick = MAUER.dicke + 2 * RAHMEN.vor;
      return voll(achse === 'x' ? { x: bei, z: l, b: dick, t: RAHMEN.breit } : { x: l, z: bei, b: RAHMEN.breit, t: dick }, MAUER.hoehe);
    });
    return [...rahmen, ...MAUERN.filter(quer).map((m) => voll(m, MAUER.hoehe)), ...MAUSELOECHER.filter((l) => l.achse === achse).map((l) => {
      const lang = l.bis - l.von, mitte = (l.von + l.bis) / 2;
      return voll(achse === 'x' ? { x: bei, z: mitte, b: MAUER.dicke, t: lang } : { x: mitte, z: bei, b: lang, t: MAUER.dicke }, MAUER.hoehe);
    })];
  };
  /** Der Kasten um ein Möbel endet an den Wänden seines Zimmers: Was dahintersteht, verschwindet mit, aber nie die Wand, an der es lehnt. */
  const imZimmer = (r: Rechteck, rand: number): readonly [number, number, number, number] => {
    const halb = MAUER.dicke / 2, west = r.x < MAUER.x, nord = r.z < MAUER.z;
    const a = inGarage(r) ? g : r.z > z1 && r.x > e.x0 ? e : null;
    return (a ? [Math.max(r.x - r.b / 2 - rand, a.x0), Math.min(r.x + r.b / 2 + rand, a.x1), Math.max(r.z - r.t / 2 - rand, a.z0), Math.min(r.z + r.t / 2 + rand, a.z1)] : [Math.max(r.x - r.b / 2 - rand, west ? x0 : MAUER.x + halb), Math.min(r.x + r.b / 2 + rand, west ? MAUER.x - halb : x1), Math.max(r.z - r.t / 2 - rand, nord ? z0 : MAUER.z + halb), Math.min(r.z + r.t / 2 + rand, nord ? MAUER.z - halb : z1)])
      .map((v, i) => v + (i % 2 ? -0.02 : 0.02)) as [number, number, number, number];
  };
  /** Eine Wand vom Kleiderschrank oder unter dem Bett: außen mit allem, was daran hängt, innen nur sie selbst, sonst fehlte der nächsten ein Stück. */
  const schrankwand = (r: Rechteck): readonly [number, number, number, number] => {
    const { x0: a, x1: b, z0: c, z1: d } = imSchrank(r) ? SCHRANK : BETT, [west, ost, nord, sued] = [r.x - r.b / 2, r.x + r.b / 2, r.z - r.t / 2, r.z + r.t / 2], dran = 0.42, frei = 0.03;
    return [west - (west < a + 0.01 && r.b < r.t ? dran : frei), ost + (ost > b - 0.01 && r.b < r.t ? dran : frei), Math.max(z0 + 0.02, nord - (nord < c + 0.01 && r.t < r.b ? dran : frei)), sued + (sued > d - 0.01 && r.t < r.b ? dran : frei)];
  };
  const sturz = FEST.find((f) => f.id === 'sturz-schrank')!;
  /** Zwischen Küche und Garage, für beide Seiten dasselbe. */
  const doppelt = voll({ x: (x1 + g.x0) / 2, z: gz, b: g.x0 - x1, t: g.z1 - g.z0 + d }, HOCH, -GARAGENTIEFE);
  /** Die Wand nach Süden hat zu den Terrarien hin eine offene Tür: links und rechts davon ein Stück, und der Rahmen auf beiden Seiten. */
  const mitTuer = (von: number, bis: number, z: number, t: number): Koerper['teile'] => [[von, TERRARIENTUER.von], [TERRARIENTUER.bis, bis]].map(([a, b]) => voll({ x: (a! + b!) / 2, z, b: b! - a!, t }, HOCH));
  const rahmenTerrarien = [TERRARIENTUER.von - RAHMEN.breit / 2, TERRARIENTUER.bis + RAHMEN.breit / 2].map((x) => voll({ x, z: (z1 + e.z0) / 2, b: RAHMEN.breit, t: e.z0 - z1 + 2 * RAHMEN.vor }, MAUER.hoehe));
  const doppeltTerrarien = [...mitTuer(e.x0 - d, e.x1 + d, (z1 + e.z0) / 2, e.z0 - z1), ...rahmenTerrarien];
  /** Und zwischen Wohnzimmer und Bad. */
  const doppeltBad = voll({ x: (BAD.x0 - d + VERBINDUNG.x0) / 2, z: (z1 + BAD.z0) / 2, b: VERBINDUNG.x0 - BAD.x0 + d, t: BAD.z0 - z1 }, HOCH);
  /** Oder dem Heizraum. */
  const doppeltHeiz = voll({ x: (VERBINDUNG.x0 + e.x0) / 2, z: (z1 + BAD.z0) / 2, b: e.x0 - VERBINDUNG.x0, t: BAD.z0 - z1 }, HOCH);
  /** Eine Außenwand der Garage: Innen reicht sie bis auf deren Boden, die Fassade nur bis auf die Wiese. Beide gehen zusammen, jede behält ihren Sockel. `x`, `z`: ganz außen, dazwischen, ganz innen. */
  const garagenwand = (seite: string, x: readonly number[] | null, z: readonly number[] | null, teile: Koerper['teile']): Koerper[] => {
    return [0, 1].map((innen) => {
      const [a, b] = x ? [x[innen]!, x[innen + 1]!].sort((p, q) => p - q) as [number, number] : [g.x0 + 0.1, g.x1 + d], [c, f] = z ? [z[innen]!, z[innen + 1]!].sort((p, q) => p - q) as [number, number] : [g.z0 - d, g.z1 + d];
      return um(`garage-${seite}${innen ? '' : '-aussen'}`, a, b, c, f, HOCH, teile, innen ? FUSSLEISTE - GARAGENTIEFE : FUSSLEISTE);
    });
  };
  // Um die Spule mit der Rutsche, von der Mauer der Küche an.
  const rutsche = ((r) => [r.x - r.b / 2, r.x + r.b / 2, r.z - r.t / 2, r.z + r.t / 2] as const)(rechteckIn(((a, b, c, f) => ({ x: (a + b) / 2, z: (c + f) / 2, b: b - a, t: f - c }))(SPULE_MASS.x - SPULE_MASS.b / 2 - 0.3, SPULE_MASS.mitte.x + fuss + 0.6, GARAGE_MASS.z0 + 0.1, SPULE_MASS.mitte.z + fuss + 0.4)));
  const hier = (r: Rechteck, k: Koerper): Koerper => (inGarage(r) ? drunten(k) : k);
  return [
    um('mauer-x', MAUER.x - h, MAUER.x + h, z0 - 1, z1 + 1, HOCH, mauer('x')), um('mauer-z', x0 - 1, x1 + 1, MAUER.z - h, MAUER.z + h, HOCH, mauer('z')),
    um('west', x0 - d, x0 + BEHANG, z0 - d, z1 + d, HOCH, [voll({ x: x0 - d / 4, z: (z0 + z1) / 2, b: d / 2, t: z1 - z0 + 2 }, HOCH)]),
    // Neben der Garage ist sie doppelt: Dahinter kommt gleich deren Wand, und beide gehen zusammen. Der Sockel bleibt auf jeder Seite über ihrem eigenen Boden stehen.
    um('ost', x1 - BEHANG, g.x0 - INNEN_AB, z0 - d, z1 + d, HOCH, [voll({ x: x1 + d / 4, z: (z0 + z1) / 2, b: d / 2, t: z1 - z0 + 2 }, HOCH), doppelt]),
    um('nord', x0 - d, x1 + d, z0 - d, z0 + BEHANG, HOCH, [voll({ x: (x0 + x1) / 2, z: z0 - d / 4, b: x1 - x0 + 2, t: d / 2 }, HOCH)]),
    // Nach Süden steht hinter ihr überall noch eine.
    um('sued', x0 - d, x1 + d, z1 - BEHANG, e.z0 - INNEN_AB, HOCH, [...mitTuer(x0 - 1, x1 + 1, z1 + d / 4, d / 2), ...doppeltTerrarien, doppeltBad, doppeltHeiz]),
    um('garage-west', g.x0 - INNEN_AB, g.x0 + BEHANG, g.z0 - INNEN_AB, g.z1 + INNEN_AB, HOCH, [doppelt], FUSSLEISTE - GARAGENTIEFE),
    ...garagenwand('nord', null, [g.z0 - d, g.z0 - INNEN_AB, g.z0 + BEHANG], [voll({ x: gx, z: g.z0 - d / 4, b: g.x1 - g.x0 + d, t: d / 2 }, HOCH, -GARAGENTIEFE)]),
    ...garagenwand('ost', [g.x1 + d, g.x1 + INNEN_AB, g.x1 - BEHANG], null, [voll({ x: g.x1 + d / 4, z: gz, b: d / 2, t: g.z1 - g.z0 + d }, HOCH, -GARAGENTIEFE)]),
    ...garagenwand('sued', null, [g.z1 + d, g.z1 + INNEN_AB, g.z1 - BEHANG], [voll({ x: gx, z: g.z1 + d / 4, b: g.x1 - g.x0 + d, t: d / 2 }, HOCH, -GARAGENTIEFE)]),
    um('terrarien-nord', e.x0 - INNEN_AB, e.x1 + INNEN_AB, e.z0 - INNEN_AB, e.z0 + BEHANG, HOCH, doppeltTerrarien),
    // Zum Heizraum und zum Spinnentunnel hin ein Körper je Seite; sie gehen zusammen.
    ...([['terrarien-west-aussen', e.x0 - d, e.x0 - INNEN_AB], ['terrarien-west', e.x0 - INNEN_AB, e.x0 + BEHANG]] as const).map(([name, a, b]) => um(name, a, b, e.z0 + 0.1, e.z1 + d, HOCH, mitGang(voll, e.x0 - d / 4, d / 2, HOCH, e.z0 - d / 2, e.z1 + d / 2))),
    um('terrarien-ost', e.x1 - BEHANG, e.x1 + d, e.z0 + 0.1, e.z1 + d, HOCH, [voll({ x: e.x1 + d / 4, z: ez, b: d / 2, t: e.z1 - e.z0 + d }, HOCH)]),
    um('terrarien-sued', e.x0 - d, e.x1 + d, e.z1 - BEHANG, e.z1 + d, HOCH, [voll({ x: ex, z: e.z1 + d / 4, b: e.x1 - e.x0 + d, t: d / 2 }, HOCH)]),
    ...kartonseiten(),
    // Möbel, hinter denen man ganz verschwindet. Was darauf steht, geht mit.
    ...MOEBEL.filter((m) => m.dicke > 1.6).map((m) => hier(m, um(m.id, ...(irrwand(m) ? schrankwand(m) : imZimmer(m, 0.35)), m.y + 6, [voll(m, m.y, unterkante(m))], unterkante(m) + FUSSLEISTE, !irrwand(m)))),
    ...MOEBEL.filter((m) => m.art === BETTDECKE).map((m) => um(BETTDECKE, ...imZimmer(m, 0.3), m.y + 6, [voll(m, m.y, unterkante(m))], unterkante(m) - 0.1, true)),
    um(sturz.id, ...schrankwand(sturz), sturz.y + 6, [voll(sturz, sturz.y, unterkante(sturz))], unterkante(sturz) - 0.2),
    ...HOCHPLATTEN.map((p) => hier(p, um(p.art, ...imZimmer(p, 0.3), p.y + 6, [voll(p, p.y, unterkante(p))], unterkante(p) - 0.1, true))),
    // Brocken, die keine Möbel sind: Dicht davor steht die Kamera mitten darin und sähe nur, dass sie hohl sind.
    ...BROCKEN.map((f) => hier(f, um(f.id, ...imZimmer(f, 0.3), f.y + 0.6, [voll(f, f.y, unterkante(f))], unterkante(f) - 0.05, true))),
    um(HOEHLENDACH, FELS.x0 - 0.3, FELS.x1 + 0.3, FELS.schacht.z1 - 0.4, FELS.z1 + 1.6, HOCH, [voll({ x: (FELS.x0 + FELS.x1) / 2, z: (FELS.schacht.z1 + FELS.z1) / 2, b: FELS.x1 - FELS.x0, t: FELS.z1 - FELS.schacht.z1 }, VERSATZ.y + FELS.dach, VERSATZ.y + FELS.decke)], HOEHLENSCHNITT),
    // Unter dem Blech läuft man hindurch, und die Spule ist rund: Ein einziger Kasten um alles träfe auch, wer weit daneben steht.
    drunten(um(RUTSCHE, ...rutsche, 8.5, rutschteile.map((f) => voll(f.rund ? { ...f, b: f.b * 0.86, t: f.t * 0.86 } : f, f.y, unterkante(f))), 0.02, true)),
    drunten(um(RUTSCHE_OBEN, ...rutsche, 8.5, [voll({ ...mitte, b: 2 * fuss * 0.86, t: 2 * fuss * 0.86 }, 7.4, SPULENOBERTEIL)], SPULENOBERTEIL, true)),
    ...schiff().map(drunten),
    ...badkoerper(um, voll, { hoch: HOCH, behang: BEHANG, d, innenAb: INNEN_AB, doppelt: doppeltBad, doppeltHeiz }),
  ];
}
export const KOERPER: readonly Koerper[] = sammle();
/** Welche Wand fehlt, wenn dieser Körper fort ist: Dahinter muss dann alles gezeichnet werden (raumblick.ts). Was hier nicht steht, ist ein Möbel oder der Schuhkarton. */
const WAND_ZU: Readonly<Record<string, number>> = {
  'mauer-x': WANDBIT.x, 'mauer-z': WANDBIT.z, sued: WANDBIT.sued | WANDBIT.aussen, ost: WANDBIT.ost | WANDBIT.aussen, 'garage-west': WANDBIT.ost, 'terrarien-nord': WANDBIT.sued, 'bad-nord': WANDBIT.sued, 'heiz-nord': WANDBIT.sued,
  'heiz-west': WANDBIT.mundBad, 'heiz-sued': WANDBIT.luke, 'tunnel-nord': WANDBIT.luke, 'tunnel-sued': WANDBIT.kerbe, 'bad-kerbe': WANDBIT.kerbe,
  ...Object.fromEntries(['', '-aussen'].map((s) => [`terrarien-west${s}`, WANDBIT.mundTerrarien | WANDBIT.aussen])),
  ...Object.fromEntries(['west', 'nord', 'bad-west', 'bad-ost', 'bad-sued', 'terrarien-ost', 'terrarien-sued', ...['nord', 'ost', 'sued'].flatMap((s) => [`garage-${s}`, `garage-${s}-aussen`])].map((n) => [n, WANDBIT.aussen])),
};

/** So weit vor einer Wand fängt sie an zu verschwinden, sonst führe die Kamera hindurch, solange sie noch da ist. Weniger als die Luft, die sie sonst davor lässt (kameraarm.ts). */
const WANDNAEHE = ARMLUFT - 0.05;
/**
 * Was schon weg ist, kommt erst wieder, wenn der Blick um so viel daran vorbeigeht, dicht an der Kamera um `nah`. Ohne diesen Abstand zuckte eine Wand oder ein
 * Schrank bei jedem Zittern des Fingers weg und wieder her, solange der Blick genau an der Kante entlangläuft.
 */
const HALT = { sonst: 0.12, nah: 0.04 } as const;
/** Anteil der Strecke, der durch den Kasten führt; dicht an der Kamera gilt er als dicker. */
function trifft(a: Punkt3, b: Punkt3, r: Koerper['teile'][number], weg: boolean): boolean {
  for (const [dick, von, bis] of [[WANDNAEHE + (weg ? HALT.nah : 0), 0, 0.3], [weg ? HALT.sonst : 0, 0.3, 0.97]] as const) {
    let t0: number = von, t1: number = bis;
    for (const [p, q, min, max] of [[a.x, b.x, r.x - r.b / 2 - dick, r.x + r.b / 2 + dick], [a.z, b.z, r.z - r.t / 2 - dick, r.z + r.t / 2 + dick], [a.y, b.y, r.unten - dick, r.oben + (weg ? HALT.nah : 0)]] as const) {
      const d = q - p;
      if (Math.abs(d) < 1e-9) { if (p < min || p > max) t1 = -1; continue; }
      const u = (min - p) / d, v = (max - p) / d;
      t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v));
    }
    if (t0 < t1) return true;
  }
  return false;
}
/** Steht jemand darin oder darunter? */
const imSchiff = (p: Punkt3): boolean => Math.hypot(p.x - RAUMSCHIFF.x, p.z - RAUMSCHIFF.z) < RAUMSCHIFF.radius;
/** Steht die Figur darauf? Der Tisch unter den eigenen Füßen bleibt stehen, auch wenn man von schräg unten hinaufschaut. */
const traegt = (r: Koerper['teile'][number], p: Punkt3): boolean => p.y > 1 - tiefe(p) && p.y > r.oben - 0.15 && Math.abs(p.x - r.x) < r.b / 2 + 0.3 && Math.abs(p.z - r.z) < r.t / 2 + 0.3;
const kriecht = (p: Punkt3): boolean => p.y < KRIECHT - tiefe(p) && !imHohlraum(p);
/** Tropfstadt liegt tiefer als die Fliesen davor. */
const stehtAuf = (p: Punkt3): number => (imHohlraum(p) ? p.y : Math.max(bodenhoehe(p), p.y));
/**
 * Wer gerade durch die Außenwand schlüpft oder unter einer Mauer hindurchkriecht, steckt mitten darin. Dann muss sie ringsum weg, sonst
 * sähe man von der Flucht nur eine halbe Pappwand. Wer unter einem Sturz hindurchgeht, steckt nicht darin.
 */
const stecktIn = (k: Koerper, p: Punkt3): boolean => { if (k.name === HOEHLENDACH) return inHoehle(p); const rand = kriecht(p) ? 0.9 : k.aussen ? 0.2 : -9; return k.teile.some((r) => !(k.aussen && r.unten > p.y + 1.2) && Math.abs(p.x - r.x) < r.b / 2 + rand && Math.abs(p.z - r.z) < r.t / 2 + rand); };
/** Bauch, Kopf und beide Schultern. */
export function stellenAn(kamera: Punkt3, figur: Punkt3): Punkt3[] {
  const l = Math.hypot(figur.x - kamera.x, figur.z - kamera.z) || 1, sx = (-(figur.z - kamera.z) / l) * 0.3, sz = ((figur.x - kamera.x) / l) * 0.3;
  return [[0, 0.5, 0], [0, 1.05, 0], [sx, 0.6, sz], [-sx, 0.6, -sz]].map(([x, y, z]) => ({ x: figur.x + x!, y: stehtAuf(figur) + y!, z: figur.z + z! }));
}
/** Welche Körper zwischen Kamera und Figur stehen. Geprüft wird auch zum Kopf und zu beiden Schultern, sonst fehlte ein halber Mensch. `schon`: Das war eben noch im Weg. */
export function davor(kamera: Punkt3, figur: Punkt3, schon: readonly Koerper[] = []): Koerper[] {
  const ziele = stellenAn(kamera, figur);
  // Auf den letzten Metern fährt die Kamera zwischen den Windungen und mitten durch den Glaskern. Dann geht weg, was darüber noch kommt, und das Blech unter ihm bleibt.
  const faehrt = rutscht(figur), stadt = ausDerStadt(kamera, figur) || imHohlraum(figur), da = (k: Koerper): boolean => (k.name === WANNENFRONT ? stadt : k.name === 'wanne' ? !stadt : k.name === RUTSCHE ? !faehrt : k.name !== RUTSCHE_OBEN || (faehrt && figur.y < k.y0 - 0.8));
  return KOERPER.filter((k) => da(k) && (k.name === HOEHLENDACH ? inHoehle(figur) && (kamera.y > UNTERM_DACH || kamera.z > FELS.z1) : !(k.name === SCHIFFSBODEN && imSchiff(figur)) && (stecktIn(k, figur) || (k.name === BETTDECKE && unterBett(figur)) || k.teile.some((r) => !traegt(r, figur) && ziele.some((z) => trifft(kamera, z, r, schon.includes(k)))))));
}
/** Sieht man von dieser Figur überhaupt etwas, wenn `fest` stehen bleibt? Schon eine Schulter genügt. */
const zuSehen = (kamera: Punkt3, figur: Punkt3, fest: readonly Koerper[]): boolean => stellenAn(kamera, figur).some((z) => !fest.some((k) => k.teile.some((r) => !traegt(r, figur) && trifft(kamera, z, r, false))));
/** Was für das Alien im Haus stehen bleibt: Die Wände sind für es abgeschnitten, die Tischplatten aus Glas (tischglas.ts). */
const FUER_DAS_ALIEN = KOERPER.filter((k) => k.geist && !HOCHPLATTEN.some((p) => p.art === k.name));
/** Zeigt das Bild von oben etwas von ihm, oder steht er ganz hinter einem Möbel? */
export const vonObenZuSehen = (kamera: Punkt3, figur: Punkt3): boolean => zuSehen(kamera, figur, FUER_DAS_ALIEN);
/** Steht zwischen den beiden eine Wand? Auf Augenhöhe gefragt. */
export const wandZwischen = (kamera: Punkt, figur: Punkt): boolean => davor({ ...kamera, y: bodenhoehe(kamera) + 1 }, { ...figur, y: bodenhoehe(figur) }).length > 0;

// ---------------------------------------------------------------- Zusatz für die Grafikkarte

/** Rasterpunkte in festem Muster statt im Rauschen: So liest das Auge sie als durchscheinend und nicht als Schmutz. */
const KOPF = /* glsl */ `
uniform vec4 uFreiFigur; // Figur aus Sicht der Kamera, w = so viel davor bleibt stehen; 0 = aus
uniform vec4 uFreiBild;  // Bildgröße in Punkten, halbe Öffnung waagerecht und senkrecht
uniform vec4 uFreiOben;  // Himmelsrichtung aus Sicht der Kamera, w = Höhe, unter der nichts verschwindet (ab Kamera)
uniform vec2 uFreiNah;   // Tiefe, bis zu der nichts steht, und ab der alles steht
uniform float uFreiBoden; // Höhe (ab Kamera), unter der nichts verschwindet, auch nicht dicht vor der Kamera: der Fußboden
uniform vec2 uFreiOberwelt; // wie weit alles über der Erde weg ist, 0 bis 1, und ab welcher Höhe (ab Kamera) das gilt
uniform vec4 uFreiHand;  // Hand aus Sicht der Kamera, w = weiter weg von ihr steht nichts; 0 = aus
uniform float uFreiDurch; // Arm und Hand: 0 fest bis 1 fast weg
uniform vec4 uFreiX;     // Achse +x des Hauses aus Sicht der Kamera, w = x der Kamera
uniform vec4 uFreiZ;     // dasselbe für +z
uniform vec4 uFreiKasten[KOERPER]; // was im Weg steht: x von, x bis, z von, z bis
uniform vec4 uFreiHoch[KOERPER];   // dazu y von, y bis (ab Kamera), wie weit es schon weg ist, und 1, wenn auch hinter der Figur nichts davon bleibt, -1, wenn es nur durchscheinend wird
uniform vec2 uFreiBett; // Höhe der Kamera im Haus, und wie sehr die eigene Figur unter dem Riesenbett ist, 0 bis 1
uniform vec4 uFreiLicht; // Mitte des Lichtkreises im Haus (x, z), sein Halbmesser, w = wie dunkel es ringsum ist; 0 = alles hell
uniform vec2 uFreiGeist; // wie sehr es gerade durch eine Wand geistert, 0 bis 1, und eine laufende Uhr dazu
vec3 freiPunkt() {
  float tief = 1.0 / gl_FragCoord.w;
  return vec3((gl_FragCoord.xy / uFreiBild.xy * 2.0 - 1.0) * uFreiBild.zw * tief, -tief);
}
float freiRaster() {
  // Vier mal vier Punkte, jeder mit seiner eigenen Schwelle.
  vec2 a = mod(floor(gl_FragCoord.xy), 2.0), b = mod(floor(gl_FragCoord.xy * 0.5), 2.0);
  return (4.0 * mod(2.0 * a.x + 3.0 * a.y, 4.0) + mod(2.0 * b.x + 3.0 * b.y, 4.0) + 0.5) / 16.0;
}
vec4 freiTon = vec4(0.0); // Farbe einer Schnittkante, w = wie sehr sie gilt
VARYINGS
void freierBlick() {
  ZEICHEN
  float tief = 1.0 / gl_FragCoord.w, korn = freiRaster();
  vec3 p = freiPunkt();
  float hoch = dot(p, uFreiOben.xyz);
  if (uFreiOberwelt.x > 0.0 && hoch > uFreiOberwelt.y && korn < uFreiOberwelt.x) discard;
  GEGENSTAND
  if (hoch < uFreiBoden) return;
  if (NAHES tief < mix(uFreiNah.x, uFreiNah.y, korn)) discard;
  DURCH
  if (uFreiFigur.w + uFreiHand.w <= 0.0) return;
  if (uFreiHand.w > 0.0 && length(p - uFreiHand.xyz) > uFreiHand.w * (1.0 + 0.15 * korn)) discard;
  if (uFreiFigur.w <= 0.0) return;
  float weg = length(uFreiFigur.xyz), t = dot(p, uFreiFigur.xyz) / (weg * weg);
  // Knapp vor der Figur ist Schluss, sonst löste sich auf, woran sie lehnt. Von weit oben zählt der Abstand, nicht der Anteil.
  float bis = max(0.9, 1.0 - uFreiFigur.w / weg);
  WAND
  if (t > bis) return;
  if (hoch < uFreiOben.w) return;
  // Kein Kegel um einen Punkt, sondern um die ganze Figur vom Scheitel bis zum Boden: Wer umgeworfen neben etwas Großem liegt, liegt tiefer als seine Brust.
  vec3 ab = p - uFreiFigur.xyz * t, auf = uFreiOben.xyz - uFreiFigur.xyz * dot(uFreiOben.xyz, uFreiFigur.xyz) / (weg * weg);
  ab -= auf * clamp(dot(ab, auf) / max(dot(auf, auf), 0.001), -0.65 * t, 0.35 * t);
  float weite = mix(0.3, 0.72, clamp(t, 0.0, 1.0));
  float rand = length(ab) / weite + smoothstep(2.2 * bis - 1.2, bis, t);
  if (rand < 0.72 + 0.28 * korn) discard;
}
// Geht der Strahl von der Hand (hier) nach dort durch eine Tür dieser Mauer? Beides quer zur Mauer und längs an ihr gemessen.
float freiTuer(vec2 hier, vec2 dort, float bei, vec4 tueren) {
  float a = hier.x - bei, b = dort.x - bei;
  if (a * b >= 0.0) return 1.0;
  float l = mix(hier.y, dort.y, a / (a - b));
  float d = max(min(l - tueren.x, tueren.y - l), min(l - tueren.z, tueren.w - l));
  // Dicht hinter der Tür ist die Kante scharf, weiter weg weich.
  float weich = 0.05 + 0.05 * abs(b);
  return smoothstep(-weich, weich, d);
}
// Dieselbe Regel wie gedeckt() im Kern, mit weichen Rändern: Steht dieses Möbel zwischen Hand und Stelle, und liegt sie dicht dahinter? 0 im Schatten, 1 hell.
float freiMoebel(vec2 hand, vec2 o, vec4 k, float niedrig) {
  vec2 mitte = vec2(k.x + k.y, k.z + k.w) * 0.5, halb = vec2(k.y - k.x, k.w - k.z) * 0.5, ab = abs(o - mitte) - halb;
  // Was darauf steht, sieht es. Und von oben schaut es auf beiden Seiten hinunter.
  if (max(ab.x, ab.y) < 0.02 || (niedrig > 0.5 && all(lessThan(abs(hand - mitte), halb)))) return 1.0;
  float dahinter = length(max(ab, 0.0));
  if (dahinter > DICHT) return 1.0;
  vec2 d = o - hand, e = vec2(abs(d.x) < 0.001 ? 0.001 : d.x, abs(d.y) < 0.001 ? 0.001 : d.y), p = (mitte - halb - hand) / e, q = (mitte + halb - hand) / e;
  float durch = min(1.0, min(max(p.x, q.x), max(p.y, q.y))) - max(0.0, max(min(p.x, q.x), min(p.y, q.y)));
  return 1.0 - smoothstep(0.0, 0.35, durch * length(d)) * smoothstep(0.0, 0.3, DICHT - dahinter);
}
BETTLICHT
float freiDeckung(vec2 hand, vec2 o, float h) {
  float weit = length(o - hand), nah = 1.0 - smoothstep(NAH - 0.25, NAH + 0.15, weit), hell = 1.0;
  if (o.x > SCHRANK.x && o.x < SCHRANK.y && o.y > SCHRANK.z && o.y < SCHRANK.w) return nah;
  if (unterBett(o, h)) return nah;
  DECKMOEBEL
  return max(hell, nah);
}
// Worin eine Stelle liegt: 0 im Haus, 1 Bad, 2 Heizraum samt dem Deckel vom Spinnentunnel, 3 bei den Terrarien, 4 Garage, 5 Rohrgasse hinter dem Heizraum, -1 im Freien.
int freiRaum(vec2 o) {
  if (o.x > HAUSX0 && o.x < HAUSX1 && o.y > HAUSZ0 && o.y <= HAUSZ1) return 0;
  if (o.x >= HAUSX1 && o.x < GARAGEX1 && o.y > GARAGEZ0 && o.y < GARAGEZ1) return 4;
  if (o.y <= HAUSZ1) return -1;
  if (o.x > HEIZX0 && o.x < TERRARIENX0 + 0.1 && o.y < HEIZZ1) return 2;
  if (o.x > BADX1 - 0.1 && o.x < TERRARIENX0 + 0.1 && o.y < BADZ1 + 0.1) return 5;
  if (o.x > BADX0 && o.x < BADX1 && o.y < BADZ1) return 1;
  return o.x > TERRARIENX0 && o.x < TERRARIENX1 && o.y < TERRARIENZ1 ? 3 : -1;
}
// Die Mauern zwischen den Zimmern.
float freiMauern(vec2 m, vec2 o) { return freiTuer(m, o, MX, TUERX) * freiTuer(m.yx, o.yx, MZ, TUERZ); }
// Licht zwischen dem Haus und einem der Räume daneben fällt nur durch dessen Tür.
float freiTor(int raum, vec2 m, vec2 o) {
  return freiMauern(m, o) * (raum == 4 ? freiTuer(m, o, GARAGENWAND, GARAGENTOR) : freiTuer(m.yx, o.yx, SUEDWAND, raum == 1 ? BADTUER : raum == 2 ? HEIZTUER : TERRARIENTUER));
}
void freiesLicht() {
  if (uFreiLicht.w <= 0.0) return;
  vec3 p = freiPunkt();
  vec2 o = vec2(dot(p, uFreiX.xyz) + uFreiX.w, dot(p, uFreiZ.xyz) + uFreiZ.w), m = uFreiLicht.xy;
  float hell = 1.0 - smoothstep(uFreiLicht.z - 0.7, uFreiLicht.z + 0.25, length(o - m));
  int hier = freiRaum(o), hand = freiRaum(m);
  // Draußen im Garten ist es immer hell: Dort sieht das Alien jeden, den nichts deckt.
  if (hier < 0) hell = 1.0;
  // In die Rohrgasse kommt kein Licht von draußen, aber die Rohre darin glimmen.
  else if (hier == 5) hell = 0.45;
  else {
    if (hell > 0.0) {
      if (hier == 0 && hand == 0) hell *= freiMauern(m, o);
      else if (hier == 0 && hand > 0) hell *= freiTor(hand, m, o);
      else if (hier > 0 && hand == 0) hell *= freiTor(hier, m, o);
      // Aus dem Garten fällt es nur durch die Gartentüren ins Haus, und aus einem der Räume in keinen anderen.
      else if (hier == 0) hell *= m.y > HAUSZ1 ? 0.0 : freiMauern(m, o) * freiTuer(m, o, HAUSX0, GARTENWEST) * freiTuer(m, o, HAUSX1, GARTENOST) * freiTuer(m.yx, o.yx, HAUSZ0, GARTENNORD);
      else if (hier != hand) hell = 0.0;
    }
    // Im Heizraum brennt der Kessel.
    if (hier == 2) hell = max(0.45, hell);
    if (hell > 0.0) hell *= freiDeckung(m, o, dot(p, uFreiOben.xyz) + uFreiBett.x);
  }
  gl_FragColor.rgb *= mix(vec3(1.0), mix(vec3(0.3, 0.33, 0.46), vec3(1.0), hell), uFreiLicht.w);
}
BETTDUNKEL
void freierGeist() {
  gl_FragColor.rgb = mix(gl_FragColor.rgb, freiTon.rgb, freiTon.w);
  GEISTERLICHT
}
`.replace('DECKMOEBEL', DECKMOEBEL.map((k) => `hell = min(hell, freiMoebel(hand, o, ${vier(k)}, ${k.y <= HANDHOCH ? '1.0' : '0.0'}));`).join('\n  '))
  .replace('BETTLICHT', BETTLICHT).replace(/\bSCHRANK\b/g, vier(SCHRANK)).replace(/\bDICHT\b/g, zahl(DECKUNG.dicht)).replace(/\bNAH\b/g, zahl(DECKUNG.nah))
  .replace(/\bKOERPER\b/g, String(KOERPER_ZUGLEICH)).replace(/\bMX\b/g, zahl(MAUER.x)).replace(/\bMZ\b/g, zahl(MAUER.z))
  .replace(/\bHAUS([XZ][01])\b/g, (_, k: string) => zahl(INNEN[k.toLowerCase() as 'x0' | 'x1' | 'z0' | 'z1']))
  .replace(/\b(GARAGE|TERRARIEN)([XZ][01])\b/g, (_, r: string, k: string) => zahl((r === 'GARAGE' ? GARAGE : TERRARIENRAUM)[k.toLowerCase() as 'x0' | 'x1' | 'z0' | 'z1']))
  .replace(/\bGARAGENWAND\b/g, zahl((INNEN.x1 + GARAGE.x0) / 2)).replace(/\bSUEDWAND\b/g, zahl((INNEN.z1 + BAD.z0) / 2))
  .replace(/\b(GARAGENTOR|BADTUER|HEIZTUER|TERRARIENTUER)\b/g, (_, t: string) => { const { von, bis } = { GARAGENTOR, BADTUER, HEIZTUER, TERRARIENTUER }[t as 'BADTUER']; return `vec4(${[von, bis, von, bis].map(zahl).join(', ')})`; })
  .replace(/\bHEIZX0\b/g, zahl(VERBINDUNG.x0)).replace(/\bHEIZZ1\b/g, zahl(VERBINDUNG.z1 + AUSSENWAND))
  .replace(/\bBAD([XZ]1|X0)\b/g, (_, k: string) => zahl(BAD[k.toLowerCase() as 'x0' | 'x1' | 'z1']))
  .replace(/\bGARTEN(WEST|OST|NORD)\b/g, (_, k: string) => { const t = GARTENTUEREN.find((g) => (k === 'NORD' ? g.achse === 'z' : g.achse === 'x' && g.seite === (k === 'OST' ? 1 : -1)))!; return `vec4(${[t.von, t.bis, t.von, t.bis].map(zahl).join(', ')})`; })
  .replace(/\bTUER([XZ])\b/g, (_, a: string) => `vec4(${TUEREN.filter((t) => t.achse === a.toLowerCase()).flatMap((t) => [t.von, t.bis]).map(zahl).join(', ')})`);

/** Was nicht aus dem Bastelkasten kommt (Glas, Risse), weiß nicht, wozu es gehört; dort entscheidet der Ort. */
const WAND_NACH_ORT = /* glsl */ `if (uFreiHoch[0].z > 0.0) {
    float x = dot(p, uFreiX.xyz) + uFreiX.w, z = dot(p, uFreiZ.xyz) + uFreiZ.w, da = 1.0 - smoothstep(bis - 0.03, bis, t);
    for (int i = 0; i < KOERPER; i++) {
      vec4 k = uFreiKasten[i], h = uFreiHoch[i];
      if (h.z > 0.0 && x > k.x && x < k.y && z > k.z && z < k.w && hoch > h.x && hoch < h.y && korn < h.z * max(da, h.w)) discard;
    }
  }`;

/** Was die Ecken über ihren Gegenstand herausfinden: wie weit seine Wand weg ist, ab welcher Höhe (ab Kamera), ob auch hinter der Figur; und wie weit er selbst weg ist, 1 durchscheinend, 2 ganz. */
const VARYINGS = 'varying vec4 vFreiStueck;\n// Wie sehr die Stelle am Umriss liegt, und 1, wenn der Gegenstand für sich steht.\nvarying vec2 vFreiArt;';
/** Unter dem Bett liegt Dunkelheit auf allem, was dort steht. Das Alien schaut durch das Bett hindurch, und für es ist schon alles dunkel, was nicht unter seiner Hand liegt: Doppelt sähe es das Labyrinth nicht mehr. */
const BETTDUNKEL = `void freiesBett() {
  vec3 p = freiPunkt();
  vec2 o = vec2(dot(p, uFreiX.xyz) + uFreiX.w, dot(p, uFreiZ.xyz) + uFreiZ.w);
  float h = dot(p, uFreiOben.xyz) + uFreiBett.x;
  if (unterBett(o, h)) gl_FragColor.rgb *= mix(bettlicht(o, h), vec3(1.0), 0.7 * uFreiLicht.w);
  // Und wer darunter ist, für den tritt das Zimmer zurück: Die Kamera schaut durch das Bett hindurch, hell wäre nur, was nicht hierhergehört.
  else gl_FragColor.rgb *= mix(vec3(1.0), vec3(0.4, 0.38, 0.5), uFreiBett.y);
}`;
/** So viel von den Flächen fehlt, wenn etwas durchscheinend ist, und so viel von den Strichen. */
const FLAECHE_WEG = 0.9, STRICH_WEG = 0.35;
const GEGENSTAND = (art: 'flaeche' | 'strich' | 'fleck'): string => `if (vFreiStueck.w > 0.0) {
    float geist = min(vFreiStueck.w, 1.0), fort = max(vFreiStueck.w - 1.0, 0.0);
    ${art === 'fleck' ? 'float fehlt = 1.0;' : art === 'strich' ? `// Der Umriss ist die Rückseite eines etwas größeren Körpers. Bleiben soll sein Rand, nicht das Schwarze dahinter: Gemessen an den Ecken allein bliebe bei allem Dünnen und Großen (die Falte im Teppich) eine dunkle Fläche stehen. Gezeichnete Striche haben genau 1.
    float rand = vFreiArt.x;
    if (rand < 0.999) { vec3 n = cross(dFdx(p), dFdy(p)); rand = min(rand, 1.0 - abs(dot(normalize(n), normalize(p)))); }
    float fehlt = mix(1.0, ${zahl(STRICH_WEG)}, smoothstep(0.6, 0.9, rand));` : `// Die Innenseite zeigte, dass es hohl ist.
    if (!gl_FrontFacing && korn < geist * 1.6) discard;
    float fehlt = ${zahl(FLAECHE_WEG)};`}
    if (korn < max(geist * fehlt, fort)) discard;
  }`;
/** Schnittkante der Pappe und die Tusche daran, in Bildschirmfarben. */
const SCHNITTFARBE = 'vec3(0.86, 0.72, 0.52)', SCHNITTTUSCHE = 'vec3(0.18, 0.165, 0.2)';
const WAND_IM_GANZEN = (flaeche: boolean): string => `if (vFreiStueck.x > 0.0) {
    float fehlt = vFreiStueck.x * max(1.0 - smoothstep(bis - 0.004, bis, t), vFreiStueck.z);
    if (hoch > vFreiStueck.y && korn < fehlt) discard;
    ${flaeche ? `// Wer in den Schnitt schaut, sieht die Rückseite der Pappe gegenüber: So wirkt sie gefüllt. Vorn läuft an der Kante ein Strich entlang.
    if (!gl_FrontFacing) freiTon = vec4(${SCHNITTFARBE}, vFreiStueck.x);
    else if (fehlt > 0.0 ? hoch > vFreiStueck.y - 0.03 : hoch > vFreiStueck.y && vFreiStueck.z < 0.5 && t < bis + 0.006) freiTon = vec4(${SCHNITTTUSCHE}, vFreiStueck.x);` : ''}
  }
  // Über der Erde ist damit alles gesagt: Der Kegel unten fräße nur Ränder in Türpfosten, die neben der Figur stehen.
  if (vFreiArt.y > 0.5 || uFreiOberwelt.x <= 0.0) return;`;

/** Rechnet je Ecke, was mit ihrem ganzen Gegenstand geschieht: Alle Ecken eines Stücks kommen zum selben Ergebnis. */
const ECKE = /* glsl */ `
uniform vec4 uFreiFigur;
uniform vec4 uFreiOben;
uniform vec2 uFreiNah;
uniform vec4 uFreiX;
uniform vec4 uFreiZ;
uniform vec4 uFreiKasten[KOERPER];
uniform vec4 uFreiHoch[KOERPER];
uniform vec4 uFreiSchild[SCHILDER]; // wie weit jedes Schild fort ist, 0 bis 1, vier je Paket
${VARYINGS}
void freieEcke() {
  vFreiStueck = vec4(0.0, 1.0e4, 0.0, 0.0);
  vFreiArt = vec2(stueckRand, aStueck.w);
  // Schilder weichen vor jedem, nicht nur vor der eigenen Figur; das Alien hat keine. Also vor allem anderen.
  int schild = int(aHalb.w * 255.0 + 0.5) - 1;
  if (schild >= 0) vFreiStueck.w = SCHILDWEG * uFreiSchild[schild / 4][schild % 4];
  if (uFreiFigur.w <= 0.0) return;
  vec3 m = (stueckLage * vec4(aStueck.xyz * STUECKORT, 1.0)).xyz, h = aHalb.xyz * STUECKMASS, a = stueckLage[0].xyz * h.x, b = stueckLage[1].xyz * h.y, c = stueckLage[2].xyz * h.z;
  vec3 oben = uFreiOben.xyz, x = uFreiX.xyz, z = uFreiZ.xyz;
  vec2 ort = vec2(dot(m, x), dot(m, z)), da = ort + vec2(uFreiX.w, uFreiZ.w);
  float hoch = dot(m, oben);
  for (int i = 0; i < KOERPER; i++) {
    vec4 k = uFreiKasten[i], g = uFreiHoch[i];
    if (g.z <= 0.0 || da.x <= k.x || da.x >= k.y || da.y <= k.z || da.y >= k.w || hoch >= g.y) continue;
    if (g.w < 0.0) { if (hoch > g.x) vFreiStueck.w = max(vFreiStueck.w, g.z); }
    else if (g.z > vFreiStueck.x) vFreiStueck.xyz = vec3(g.z, g.x, g.w);
  }
  // Der Kasten um den Gegenstand, so gedreht wie er selbst: zwei Richtungen am Boden und die Höhe.
  vec3 e1 = a - oben * dot(a, oben), quer = c - oben * dot(c, oben);
  e1 = length(e1) > 0.5 * length(a) && length(a) > 0.0 ? normalize(e1) : length(quer) > 0.0 ? normalize(quer) : x;
  vec3 e2 = cross(oben, e1);
  float halb = abs(dot(a, oben)) + abs(dot(b, oben)) + abs(dot(c, oben));
  ort = vec2(dot(m, e1), dot(m, e2));
  vec2 weite = vec2(abs(dot(a, e1)) + abs(dot(b, e1)) + abs(dot(c, e1)), abs(dot(a, e2)) + abs(dot(b, e2)) + abs(dot(c, e2)));
  // Worin die Kamera steckt, das ist ganz weg; Wände und Böden bleiben, dafür gibt es die Kästen oben. Ein einzelnes Blatt erst dicht davor: Im Gewölbe des Spinnentunnels ist sie jedem Ziegel nah.
  float daneben = max(max(abs(ort.x) - weite.x, abs(ort.y) - weite.y), abs(hoch) - halb);
  if (aStueck.w > 0.5 || (max(weite.x, weite.y) < 1.2 && hoch + halb > uFreiOben.w)) vFreiStueck.w = max(vFreiStueck.w, 2.0 * (1.0 - smoothstep(0.02, aStueck.w > 0.5 ? 0.2 : 0.08, daneben)));
  if (aStueck.w < 0.5) return;
  // Der Blick von der Kamera bis knapp vor die Figur, im Grundriss: Wie lange läuft er durch den Kasten um diesen Gegenstand?
  vec2 figur = vec2(dot(uFreiFigur.xyz, e1), dot(uFreiFigur.xyz, e2));
  float weit = max(length(figur), 0.001), anteil = max(0.0, 1.0 - VORFIGUR / weit);
  vec2 blick = figur * anteil, e = vec2(abs(blick.x) < 0.001 ? 0.001 : blick.x, abs(blick.y) < 0.001 ? 0.001 : blick.y);
  float mitte = dot(uFreiFigur.xyz, oben) * anteil, knie = mitte - 0.3 * anteil, kopf = mitte + 0.6 * anteil, davor = 0.0;
  for (int i = 0; i < 2; i++) {
    // Dicht vor der Kamera verdeckt auch, was weiter daneben steht.
    float vorn = float(i) * 0.5, neben = i == 0 ? NEBENAN : NEBENHER;
    vec2 p = (ort - weite - neben) / e, q = (ort + weite + neben) / e;
    float von = max(vorn, max(min(p.x, q.x), min(p.y, q.y))), bis = min(vorn + 0.5, min(max(p.x, q.x), max(p.y, q.y)));
    // Streift der Blick nur eine Ecke, fängt es sacht an. Sonst spränge es, wenn er längs an einer Seite entlangläuft: Dort ist der Weg im Kasten gleich so lang wie er selbst.
    vec2 hin = blick / (weit * max(anteil, 0.001));
    float drin = smoothstep(0.0, SACHT, dot(weite + neben, abs(hin.yx)) - abs(ort.x * hin.y - ort.y * hin.x));
    // Und in der Höhe: Die Knie müssen darüber hinweg zu sehen sein oder der Scheitel darunter hindurch.
    davor = max(davor, drin * smoothstep(0.0, 0.15, (bis - von) * weit * anteil) * smoothstep(0.0, 0.2, hoch + halb - min(von * knie, bis * knie)) * smoothstep(0.0, 0.2, max(von * kopf, bis * kopf) - hoch + halb));
  }
  // Worauf die Figur steht, bleibt.
  davor *= smoothstep(0.0, 0.08, hoch + halb - uFreiOben.w);
  vFreiStueck.w = max(vFreiStueck.w, davor);
}
`;
/** So weit (siehe VARYINGS) geht ein Schild: Die Flächen sind weg, und vom Strich steht noch ein Viertel. Wie bei den Möbeln wäre zu wenig, denn auf Schildern ist fast alles Strich. */
const SCHILDWEG = 1.75, SCHILDPAKETE = Math.ceil(SCHILDER_HOECHSTENS / 4);
/** So weit vor der Figur hört auf, was sie verdeckt (woran sie lehnt, bleibt stehen); und so breit ist der Blick zu jeder Seite, dicht vor der Kamera und dicht vor der Figur. */
const VORFIGUR = 0.4, NEBENAN = 0.3, NEBENHER = 0.1;
/** So weit (m) muss der Blick seitlich in einen Gegenstand reichen, bis er ganz durchscheint. */
const SACHT = 0.2;
/** Für den Test einzeln: Hängt an das `main` der Ecken an, was `mitFreiblick` für sie wissen will. */
export function mitFreiecke(vertex: string): string {
  if (vertex.includes('freieEcke();') || !vertex.includes('stueckLage')) return vertex;
  const kopf = ECKE.replace(/\bKOERPER\b/g, String(KOERPER_ZUGLEICH)).replace(/\bSCHILDER\b/g, String(SCHILDPAKETE)).replace(/\bSCHILDWEG\b/g, zahl(SCHILDWEG)).replace(/\bSTUECKORT\b/g, zahl(STUECKORT)).replace(/\bSTUECKMASS\b/g, zahl(STUECKMASS)).replace(/\bVORFIGUR\b/g, zahl(VORFIGUR)).replace(/\bNEBENHER\b/g, zahl(NEBENHER)).replace(/\bNEBENAN\b/g, zahl(NEBENAN)).replace(/\bSACHT\b/g, zahl(SACHT));
  return `${vertex.replace(/void\s+main\s*\(\s*(?:void)?\s*\)\s*\{/, 'void freiEckhaupt() {')}\n${kopf}\nvoid main() {\n  freiEckhaupt();\n  freieEcke();\n}\n`;
}

/** So hoch über der Fläche liegt die Mitte der Hand, und so weit um sie herum sieht das Alien etwas von sich (m). */
const HANDMITTE = 4.5, ARM = 6.5;
/** Dasselbe, solange sie nur schwebt: Hand und Ärmelrand, mehr nicht. Am Handy lag sonst ein Drittel des Felds unter dem Arm. */
const ARM_RUHT = 3.2;

/**
 * Handschatten und Druckwelle stecken im selben Netz wie der Arm (`alien/zeichen.ts`) und haben als Einziges darin weniger als
 * volle Deckung. Für das Alien ist der Schatten die einzige Zielmarke. Er liegt auf der Fläche, viereinhalb Meter unter der
 * Hand, und verschwände sonst mit dem ruhenden Arm. Gefragt wird, ob der Arm überhaupt gekürzt wird, nach Tiefe oder nach Abstand.
 * Solange ein Mensch spielt (beides 0), gibt es dafür keinen Grund.
 */
const ZEICHEN = 'if ((uFreiNah.y > 0.0 || uFreiHand.w > 0.0) && vDeckung < 0.95) return;';

/**
 * Durchscheinend heißt: Die Fläche geht, die Form bleibt. Der Umriss steht als Strich weiter da, und die Haut wird zum Rand hin wieder
 * dicht; so sieht man noch jeden Finger und dahinter den Menschen.
 */
const DURCH_UMRISS = `if (uFreiDurch > 0.0) {
    // Der Umriss ist die Rückseite eines etwas größeren Körpers. Zu sehen sein soll nur sein Rand, nicht das Schwarze hinter der löchrigen Haut.
    vec3 o = freiPunkt(), n = cross(dFdx(o), dFdy(o));
    if (korn < uFreiDurch * (1.0 - smoothstep(0.3, 0.7, 1.0 - abs(dot(normalize(n), normalize(o)))))) discard;
  }`;
const DURCH_HAUT = `if (uFreiDurch > 0.0) {
    float rand = 1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition)));
    if (korn < uFreiDurch * (1.0 - 0.75 * smoothstep(0.45, 0.8, rand))) discard;
  }`;

/**
 * Geht es durch eine Wand, leuchtet der Strich, der sonst Tinte ist, und über die Haut laufen helle Streifen nach oben. So erkennt man es auch im Augenwinkel:
 * Gewöhnlich ist an ihm nichts hell.
 */
// Der Schatten am Boden steckt im selben Netz und bleibt dunkel.
const GEIST_UMRISS = 'if (uFreiGeist.x > 0.0 && vDeckung > 0.95) gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.72, 0.95, 1.0), uFreiGeist.x);';
const GEIST_HAUT = `if (uFreiGeist.x > 0.0) {
    float streif = 0.5 + 0.5 * sin(dot(freiPunkt(), uFreiOben.xyz) * 5.0 - uFreiGeist.y * 9.0);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.58, 0.86, 1.0) * (0.55 + 0.45 * dot(gl_FragColor.rgb, vec3(0.3333))), uFreiGeist.x * (0.5 + 0.4 * streif));
  }`;

/**
 * `DURCH_HAUT` braucht `vViewPosition`; bei three steckt der Name in einem Baustein, der hier noch nicht eingesetzt ist. Das Haus ist aus
 * demselben Grundstoff, wird aber nie durchscheinend und spart sich die Rechnung; ebenso das hohe Gras.
 */
const KENNT_BLICK = /vViewPosition|lights_toon_pars_fragment/, BLEIBT_FEST = /vMuster|vGlanz|vHalm/;

/** Für den Test einzeln: Aus dem `main` des Stoffs wird ein Teil, davor steht der freie Blick, dahinter das Licht. Ein zweites Mal ändert nichts. */
export function mitFreiblick(fragment: string, stueck = false): string {
  if (fragment.includes('freierBlick();')) return fragment;
  const umriss = fragment.includes('varying float vDeckung'), flaeche = BLEIBT_FEST.test(fragment), art = flaeche ? 'flaeche' : fragment.includes('varying vec3 vMass') ? 'fleck' : 'strich';
  // Wer seinen Gegenstand kennt, wird vor der Nase der Kamera nicht aufgeschnitten: Er geht im Ganzen oder bleibt. Nur im freien Flug gibt es keine Figur, nach der das ginge.
  const kopf = KOPF.replace('NAHES', stueck ? 'uFreiFigur.w <= 0.0 &&' : '').replace('VARYINGS', stueck ? VARYINGS : '').replace('BETTDUNKEL', stueck ? BETTDUNKEL : '').replace('GEGENSTAND', stueck ? GEGENSTAND(art) : '').replace('WAND', stueck ? WAND_IM_GANZEN(flaeche) : WAND_NACH_ORT.replace('KOERPER', String(KOERPER_ZUGLEICH))).replace('ZEICHEN', umriss ? ZEICHEN : '').replace('DURCH', umriss ? DURCH_UMRISS : fragment.includes('normal_pars_fragment') && KENNT_BLICK.test(fragment) && !BLEIBT_FEST.test(fragment) ? DURCH_HAUT : '').replace('GEISTERLICHT', umriss ? GEIST_UMRISS : GEIST_HAUT);
  return `${fragment.replace(/void\s+main\s*\(\s*(?:void)?\s*\)\s*\{/, (m) => `${kopf}${m.replace('main', 'freiHaupt')}`)}\nvoid main() {\n  freierBlick();\n  freiHaupt();\n${stueck ? '  freiesBett();\n' : ''}  freiesLicht();\n  freierGeist();\n}\n`;
}

/** So durchscheinend ist es in der Wand. Mehr, und man sähe nicht, wohin es will. */
const GEISTERDURCH = 0.62;

type Werte = Record<string, { value: number | Vector2 | Vector4 | Vector4[] }>;
/**
 * Der Stoff der Modelle gehört beiden Szenen, solange die Güte wechselt. Jede hat ihre eigene Zeichenfläche, und die sagt beim
 * Übersetzen, wessen Werte gelten. Hängte die neue ihre einfach hinten an, übersetzte die alte den Stoff noch einmal und
 * zeichnete bis zum Tausch mit fremden Werten.
 */
const JE_STOFF = new WeakMap<Material, WeakMap<object, Werte>>();
/** Ohne Zeichenfläche, nur im Test. */
const OHNE = {};

/** Je Sekunde: wie schnell etwas im Weg verschwindet und wiederkommt, und wie schnell es ringsum dunkel wird. */
const WAND_RATE = 14, LICHT_RATE = 7;
/** So nah an der Kamera schnitte deren vordere Ebene hinein. */
const DRIN = 0.15;
export class Freiblick {
  constructor(private readonly flaeche: WebGLRenderer | null = null) {}
  private readonly u = {
    uFreiFigur: { value: new Vector4(0, 0, -1, 0) }, uFreiBild: { value: new Vector4(1, 1, 1, 1) }, uFreiOben: { value: new Vector4(0, 1, 0, 0) },
    uFreiNah: { value: new Vector2(0, 0) }, uFreiHand: { value: new Vector4(0, 0, 0, 0) }, uFreiX: { value: new Vector4(0, 0, 0, 1) }, uFreiZ: { value: new Vector4(0, 0, 0, 1) },
    uFreiKasten: { value: Array.from({ length: KOERPER_ZUGLEICH }, () => new Vector4()) }, uFreiHoch: { value: Array.from({ length: KOERPER_ZUGLEICH }, () => new Vector4()) },
    uFreiDurch: { value: 0 }, uFreiGeist: { value: new Vector2(0, 0) }, uFreiOberwelt: { value: new Vector2(0, 0) }, uFreiBoden: { value: -1e4 }, uFreiBett: { value: new Vector2(0, 0) }, uFreiLicht: { value: new Vector4(0, 0, 1, 0) },
    uFreiSchild: { value: Array.from({ length: SCHILDPAKETE }, () => new Vector4()) },
  };
  private readonly schon = new WeakSet<Material>();
  private readonly v = new Vector3();
  /** Was gerade weg ist oder verschwindet, und wie weit. */
  private readonly weg = new Map<Koerper, number>();
  /** Was im letzten Bild im Weg stand. */
  private im: readonly Koerper[] = [];

  /** Alle Stoffe unter `wurzel`. Vor dem ersten Zeichnen rufen, sonst steht das Programm schon ohne den Zusatz. */
  anwenden(wurzel: Object3D): void {
    wurzel.traverse((o) => {
      const m = (o as { material?: Material | Material[] }).material;
      // `weitereStoffe`: was ein Netz erst später trägt (der Kasten des kleinen Planeten während der Inkursion).
      for (const s of [...(Array.isArray(m) ? m : m ? [m] : []), ...((o.userData.weitereStoffe ?? []) as Material[])]) this.stoff(s);
    });
  }

  private stoff(m: Material): void {
    // Was selbst leuchtet oder qualmt und nie im Weg sein soll (Raketen und Trümmer im Planetenkasten): weder gerastert noch abgedunkelt.
    if (m.userData.ohneFreiblick || this.schon.has(m)) return;
    this.schon.add(m);
    const da = JE_STOFF.get(m), werte = da ?? new WeakMap<object, Werte>();
    werte.set(this.flaeche ?? OHNE, this.u);
    if (da) return;
    JE_STOFF.set(m, werte);
    const vorher = m.onBeforeCompile, schluessel = m.customProgramCacheKey;
    m.onBeforeCompile = (s, r) => {
      vorher.call(m, s, r);
      Object.assign(s.uniforms, werte.get(r ?? OHNE));
      const ecken = mitFreiecke(s.vertexShader), stueck = ecken !== s.vertexShader;
      s.vertexShader = ecken;
      s.fragmentShader = mitFreiblick(s.fragmentShader, stueck);
      // Boden und Farbtropfen gehören nicht zum Alien: Sie werden nie durchscheinend und sparen sich die Rechnung.
      if (m.userData.bleibtFest) s.fragmentShader = s.fragmentShader.replace(DURCH_HAUT, '');
      // Der Fisch, auf dem man reitet, ist immer im Weg und soll trotzdem ganz bleiben (modelle/aquarium/stoff.ts).
      if (m.userData.reitfisch) s.fragmentShader = s.fragmentShader.replace('void freierBlick() {', 'void freierBlick() {\n  if (amReitfisch(vWasser)) return;');
      // Wasser ist selbst durchsichtig: Um einen Schwimmer herum fehlte es sonst.
      if (m.name === 'badwasser' || m.name === 'flusswasser' || m.name === 'aquariumwasser') s.fragmentShader = s.fragmentShader.replace('  if (uFreiFigur.w <= 0.0) return;\n', '  return;\n');
    };
    // Ohne eigenen Schlüssel nähme three das Programm desselben Stoffs aus einer Szene ohne Freiblick.
    m.customProgramCacheKey = () => `${schluessel.call(m)}|frei${m.userData.bleibtFest ? '|fest' : ''}`;
    m.needsUpdate = true;
  }

  /**
   * Löst auf, was der Kamera näher ist als das, worauf sie schaut: Der eigene Arm des Alien reicht von hinten über sie
   * hinweg und läge sonst quer über dem halben Haus. `ziel` ist die Stelle unter der Hand; Finger und
   * Handrücken bleiben stehen, dahinter löst sich der Arm auf. Liegt die Hand vorn und hoch, reicht die Tiefe allein
   * nicht: Dann stünde der eigene Kopf mitten in der Übersicht. Deshalb verschwindet auch, was seitlich weit weg ist.
   * `ruhe` von 0 bis 1: wie weit sich der Arm bis auf die Hand zurückgezogen hat, weil sie gerade nichts tut.
   * `alles`: Es geschieht mehr als an dieser Hand, etwa die Druckwelle beim Wegwehen.
   */
  naehe(kamera: PerspectiveCamera, ziel: { x: number; y: number; z: number }, alles = false, ruhe = 0): void {
    kamera.updateMatrixWorld();
    const p = this.v.set(ziel.x, ziel.y, ziel.z).applyMatrix4(kamera.matrixWorldInverse), tief = -p.z;
    this.u.uFreiNah.value.set(tief - 9, tief - 8.4);
    p.set(ziel.x, ziel.y + HANDMITTE, ziel.z).applyMatrix4(kamera.matrixWorldInverse);
    this.u.uFreiHand.value.set(p.x, p.y, p.z, alles ? 0 : ARM + (ARM_RUHT - ARM) * ruhe);
  }

  /** Für Menschen: Schwebt die Hand dicht vor der Kamera, verdeckte ein einziger Finger das halbe Bild. Erst ab der Mitte zur Figur steht sie da. */
  vorDerKamera(kamera: PerspectiveCamera, fuss: { x: number; y: number; z: number }): void {
    const weit = kamera.position.distanceTo(this.v.set(fuss.x, fuss.y + 0.6, fuss.z));
    this.u.uFreiNah.value.set(weit * 0.45, weit * 0.62);
    this.u.uFreiHand.value.w = 0;
  }

  /** Ein Bild aus einer anderen Kamera (der Spiegel im Bad): Darin steht alles, nichts löst sich auf. Danach gilt wieder, was vorher galt. */
  fremd(kamera: PerspectiveCamera, breite: number, hoehe: number, zeichne: () => void): void {
    const { u } = this, alt = Object.values(u).map(({ value: w }) => (typeof w === 'number' ? w : Array.isArray(w) ? w.map((v) => v.clone()) : w.clone()));
    this.stelle(kamera, null, breite, hoehe);
    u.uFreiNah.value.set(0, 0); u.uFreiHand.value.w = 0; u.uFreiDurch.value = 0; u.uFreiOberwelt.value.set(0, 0); u.uFreiLicht.value.w = 0;
    for (const v of u.uFreiHoch.value) v.set(0, 0, 0, 0);
    try { zeichne(); } finally {
      Object.values(u).forEach((e, i) => {
        const w = alt[i]!;
        if (typeof w === 'number') e.value = w;
        else if (Array.isArray(w)) w.forEach((v, j) => (e.value as Vector4[])[j]!.copy(v));
        else (e.value as Vector4).copy(w as Vector4);
      });
    }
  }

  /** Hier bleibt alles stehen, auch dicht vor der Kamera. Nach `stelle` mit `null` rufen. */
  ganz(): void { this.u.uFreiNah.value.set(0, 0); }

  /** Alienarm und Hand: 0 fest bis 1 fast weg. */
  durchsicht(anteil: number): void { this.u.uFreiDurch.value = klemme(anteil, 0, 1) * 0.94; }

  /** Es geht durch eine Wand: `anteil` 0 bis 1, `uhr` in Sekunden. Nach `durchsicht` rufen; durchscheinend ist es dann mindestens zur Hälfte. */
  geistere(anteil: number, uhr: number): void {
    const a = anteil < 0.01 ? 0 : klemme(anteil, 0, 1);
    this.u.uFreiGeist.value.set(a, uhr % 1000);
    this.u.uFreiDurch.value = Math.max(this.u.uFreiDurch.value, a * GEISTERDURCH);
  }

  /** Wer im Tunnel ist, sieht vom Haus darüber nichts: `anteil` 0 bis 1, `auge` ist die Höhe der Kamera. Vor `stelle` egal, je Bild. */
  oberwelt(anteil: number, auge: number): void { this.u.uFreiOberwelt.value.set(anteil, UNTERKANTE - auge); }

  /** Wie weit jedes Schild fort ist (`Schilderblick.weg`), das erste hat in den Modellen die Nummer 1. */
  schilder(weg: readonly number[]): void { this.u.uFreiSchild.value.forEach((v, i) => v.set(weg[i * 4] ?? 0, weg[i * 4 + 1] ?? 0, weg[i * 4 + 2] ?? 0, weg[i * 4 + 3] ?? 0)); }

  /** Ist von dem, der hier steht, etwas zu sehen? Was sich vor der eigenen Figur gerade auflöst, zählt nicht mehr, und durch die Außenwand schaut man, wo sie eines von den `fenstern` hat. Nach `stelle` fragen. */
  siehtBis(kamera: Punkt3, ort: Punkt3, fenster: readonly Durchblick[]): boolean { return zuSehen(kamera, ort, KOERPER.filter((k) => (this.weg.get(k) ?? 0) <= 0.5 && !(k.aussen && durchblickt(kamera, ort, fenster)))); }

  /** Wie weit dieser Körper gerade weg ist, 0 bis 1 (von innen gesehen bis 2). */
  anteil(name: string): number { for (const [k, w] of this.weg) if (k.name === name) return w; return 0; }

  /** Hell ist nur der Kreis um `mitte`; `null` macht alles hell (nach dem Ende, für Zuschauer). `dt` = 0 stellt sofort um. */
  licht(mitte: Punkt | null, radius: number, dt: number): void {
    const l = this.u.uFreiLicht.value, ziel = mitte ? 1 : 0;
    if (mitte) l.set(mitte.x, mitte.z, radius, l.w);
    l.w += (ziel - l.w) * (dt > 0 ? 1 - Math.exp(-LICHT_RATE * dt) : 1);
    if (l.w < 0.002) l.w = 0;
  }

  /**
   * Je Bild, nachdem die Kamera steht. `fuss` ist der Ort der Füße, `null` schaltet ab. `schwebt`: Es gibt keinen Boden, der stehen
   * bleiben müsste. `dt` = 0 stellt die Wände sofort.
   */
  stelle(kamera: PerspectiveCamera, fuss: { x: number; y: number; z: number } | null, breite: number, hoehe: number, schwebt = false, dt = 0): void {
    const f = this.u.uFreiFigur.value, h = Math.tan((kamera.fov * Math.PI) / 360), o = kamera.position;
    this.u.uFreiBild.value.set(breite, hoehe, h * kamera.aspect, h);
    kamera.updateMatrixWorld();
    this.v.set(1, 0, 0).transformDirection(kamera.matrixWorldInverse);
    this.u.uFreiX.value.set(this.v.x, this.v.y, this.v.z, o.x);
    this.v.set(0, 0, 1).transformDirection(kamera.matrixWorldInverse);
    this.u.uFreiZ.value.set(this.v.x, this.v.y, this.v.z, o.z);
    // Wo oben ist, braucht auch, wer keine Figur hat: Das Licht unter dem Bett fragt nach der Höhe.
    this.v.set(0, 1, 0).transformDirection(kamera.matrixWorldInverse);
    this.u.uFreiOben.value.set(this.v.x, this.v.y, this.v.z, this.u.uFreiOben.value.w);
    const b = this.u.uFreiBett.value, darunter = fuss && unterBett(fuss) ? 1 : 0;
    b.set(o.y, dt > 0 ? b.y + (darunter - b.y) * (1 - Math.exp(-LICHT_RATE * dt)) : darunter);
    if (!fuss) { f.w = 0; this.u.uFreiBoden.value = -1e4; return; }
    this.v.set(fuss.x, fuss.y + 0.6, fuss.z).applyMatrix4(kamera.matrixWorldInverse);
    // Die Finger liegen an der Figur an; von ihnen darf nichts davor stehen bleiben. Sonst reicht der freie Blick bis dicht an sie heran.
    f.set(this.v.x, this.v.y, this.v.z, schwebt ? 0.01 : 0.18);
    this.v.set(0, 1, 0).transformDirection(kamera.matrixWorldInverse);
    // Was der Kamera auf der Nase sitzt (ein Lampenschirm, ein Stuhlbein), wäre ein Balken quer durchs Bild.
    if (!schwebt) { const weit = o.distanceTo(fuss as Vector3); this.u.uFreiNah.value.set(weit * 0.32, weit * 0.36); }
    // Der Fußboden samt Teppich löst sich nie auf, sonst sähe man vorn im Bild in das Dunkle darunter. Nur wer selbst dort unten kriecht, muss hindurchsehen.
    this.u.uFreiBoden.value = schwebt || kriecht(fuss) ? -1e4 : BODEN + Math.min(bodenhoehe(fuss), bodenhoehe(o)) - o.y;
    if (!schwebt) { const a = auskunft(kamera); a.kriecht = kriecht(fuss); a.stadt = ausDerStadt(o, fuss); }
    // Worauf die Figur steht, bleibt. Schaut die Kamera von unten herauf, zählt ihre eigene Höhe.
    this.u.uFreiOben.value.set(this.v.x, this.v.y, this.v.z, schwebt ? -1e4 : Math.min(Math.max(fuss.y, imHohlraum(fuss) ? 0 : fuss.y) + 0.06 - o.y, -0.3));
    this.im = schwebt ? [] : davor(o, fuss, dt > 0 ? this.im : []);
    this.raeume(this.im, o, fuss, dt);
    if (!schwebt) { let weg = 0; for (const k of this.weg.keys()) weg |= WAND_ZU[k.name] ?? 0; auskunft(kamera).weg = weg; }
  }
  /** Blendet aus, was im Weg steht, und blendet wieder ein, was es nicht mehr tut. */
  private raeume(im: readonly Koerper[], kamera: Punkt3, fuss: Punkt3, dt: number): void {
    const auge = kamera.y;
    for (const k of im) if (!this.weg.has(k)) this.weg.set(k, 0);
    for (const [k, w] of this.weg) {
      // Steckt die Kamera selbst darin, ist es sofort weg, und zwar ganz: Von innen sieht auch ein Umriss nach nichts aus.
      const luft = DRIN + (w > 1 ? HALT.sonst : 0), drin = k.teile.some((r) => Math.abs(kamera.x - r.x) < r.b / 2 + luft && Math.abs(kamera.z - r.z) < r.t / 2 + luft && kamera.y > r.unten - luft && kamera.y < r.oben + luft);
      const ziel = !im.includes(k) ? 0 : drin && k.geist ? 2 : 1, neu = dt > 0 && !drin ? w + (ziel - w) * (1 - Math.exp(-WAND_RATE * dt)) : ziel;
      if (neu < 0.004) this.weg.delete(k); else this.weg.set(k, Math.abs(ziel - neu) < 0.01 ? ziel : neu);
    }
    const liste = [...this.weg].sort((a, b) => b[1] - a[1]);
    for (let i = 0; i < KOERPER_ZUGLEICH; i++) {
      const [k, w] = liste[i] ?? [null, 0];
      if (k) this.u.uFreiKasten.value[i]!.set(k.x0, k.x1, k.z0, k.z1);
      this.u.uFreiHoch.value[i]!.set((k?.y0 ?? 0) - auge, (k?.y1 ?? 0) - auge, w, !k ? 0 : k.name === BETTDECKE && unterBett(fuss) ? 1 : k.geist ? -1 : stecktIn(k, fuss) ? 1 : 0);
    }
  }
}
