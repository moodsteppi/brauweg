/**
 * Der Weg für Wegpunkt und Karte: wohin man als Nächstes muss, um an eine Stelle im Haus zu kommen, durch Türen, Mauselöcher, die Öffnungen
 * des kleinen Hauses und die Lücken, die das Alien hineingeschlagen hat. Ohne das führte er quer durch die Mauern.
 *
 * Vor und hinter jedem Durchlass steht ein Wegpunkt; verbunden ist, was sich ohne Wand dazwischen sieht. Möbel zählen nicht, um die läuft
 * jeder von selbst herum. Die Gänge unter dem Boden auch nicht: Die soll man selbst entdecken. Für den Garten gibt es ein eigenes Netz: um
 * die Ecken des Hauses und durch die Lücken in den Zäunen. Über Hecken springt oder klettert man, die zählen nicht.
 */
import { MAUER, MAUERN, MAUSELOECHER, OEFFNUNG, TUEREN, WAENDE, WAND } from '@brauweg/schuhkarton-kern/jagd/arena';
import { AUSSENWAENDE, HINDERNISSE, UMRISS } from '@brauweg/schuhkarton-kern/jagd/grund';
import type { Punkt, Rechteck } from '@brauweg/schuhkarton-kern/jagd/typen';

/** So weit bleibt der Weg von jeder Ecke weg. */
const RAND = 0.15;
/** So weit vor und hinter der Wand steht ein Wegpunkt. */
const DAVOR = 0.5;

const weit = (a: Punkt, b: Punkt): number => Math.hypot(a.x - b.x, a.z - b.z);

/** Geht die Strecke durch dieses Rechteck? */
function trifft(a: Punkt, b: Punkt, r: Rechteck): boolean {
  let von = 0, bis = 1;
  for (const [o, d, mitte, halb] of [[a.x, b.x - a.x, r.x, r.b / 2 + RAND], [a.z, b.z - a.z, r.z, r.t / 2 + RAND]] as const) {
    if (Math.abs(d) < 1e-9) { if (Math.abs(o - mitte) >= halb) return false; continue; }
    const t0 = (mitte - halb - o) / d, t1 = (mitte + halb - o) / d;
    von = Math.max(von, Math.min(t0, t1));
    bis = Math.min(bis, Math.max(t0, t1));
    if (von >= bis) return false;
  }
  return true;
}

/** Je ein Punkt zu beiden Seiten; `quer` ist die Achse, über die man hindurchgeht. */
const paar = (quer: 'x' | 'z', bei: number, laengs: number, dicke: number): [Punkt, Punkt] => {
  const d = dicke / 2 + DAVOR;
  return quer === 'x' ? [{ x: bei - d, z: laengs }, { x: bei + d, z: laengs }] : [{ x: laengs, z: bei - d }, { x: laengs, z: bei + d }];
};
const mitte = (o: { von: number; bis: number }): number => (o.von + o.bis) / 2;
/** Durch eine breite Tür geht man auch am Rand; ein Punkt allein in der Mitte machte Umwege. */
const DURCHLAESSE: readonly [Punkt, Punkt][] = [
  ...TUEREN.flatMap((t) => [t.von + 1, mitte(t), t.bis - 1].map((l) => paar(t.achse, MAUER[t.achse], l, MAUER.dicke))),
  ...MAUSELOECHER.map((l) => paar(l.achse, MAUER[l.achse], mitte(l), MAUER.dicke)),
  ...Object.values(OEFFNUNG).map((o) => paar(o.achse, o.bei, mitte(o), WAND.dicke)),
];

interface Netz { punkte: Punkt[]; nachbarn: { nr: number; laenge: number }[][]; sieht(a: Punkt, b: Punkt): boolean; /** Je Ziel die Länge des Wegs von jedem Punkt und der nächste darauf. */ wege: Map<Punkt, Wege> }
interface Wege { rest: number[]; danach: (number | null)[] }

/** Durch welche Wände es nicht geht, und die Punkte vor und hinter jedem Durchlass. Die beiden eines Paars gehören zusammen. */
type Plan = (waende: readonly number[]) => { steht: readonly Rechteck[]; paare: readonly [Punkt, Punkt][] };
const HAUSPLAN: Plan = (waende) => ({
  steht: [...MAUERN, ...WAENDE.filter((_, i) => !waende[i])],
  paare: [...DURCHLAESSE, ...WAENDE.filter((_, i) => waende[i]).map((w) => (w.b < w.t ? paar('x', w.x, w.z, w.b) : paar('z', w.z, w.x, w.t)))],
});
const UM_DIE_ECKE = 1.2;
const GARTENPLAN: Plan = () => ({
  steht: [...AUSSENWAENDE, ...HINDERNISSE.filter((h) => h.art === 'zaun')],
  paare: [
    ...[UMRISS.x0 - UM_DIE_ECKE, UMRISS.x1 + UM_DIE_ECKE].map((x): [Punkt, Punkt] => [{ x, z: UMRISS.z0 - UM_DIE_ECKE }, { x, z: UMRISS.z0 - UM_DIE_ECKE }]),
    ...HINDERNISSE.filter((h) => h.art === 'kasten' || h.griffig).map((h) => (h.b < h.t ? paar('x', h.x, h.z, h.b) : paar('z', h.z, h.x, h.t))),
  ],
});

function baueNetz(plan: Plan, waende: readonly number[]): Netz {
  const { steht, paare } = plan(waende), sieht = (a: Punkt, b: Punkt): boolean => !steht.some((r) => trifft(a, b, r));
  const punkte = paare.flat(), nachbarn: Netz['nachbarn'] = punkte.map(() => []);
  punkte.forEach((p, i) => {
    for (let j = i + 1; j < punkte.length; j++) {
      // Die beiden Seiten eines Durchlasses gehören zusammen, auch wenn er knapp ist.
      if (!(i % 2 === 0 && j === i + 1) && !sieht(p, punkte[j]!)) continue;
      const laenge = weit(p, punkte[j]!);
      nachbarn[i]!.push({ nr: j, laenge });
      nachbarn[j]!.push({ nr: i, laenge });
    }
  });
  return { punkte, nachbarn, sieht, wege: new Map() };
}

/** Von jedem Punkt der kürzeste Weg nach `ziel`. */
function wegeNach(netz: Netz, ziel: Punkt): Wege {
  const da = netz.wege.get(ziel);
  if (da) return da;
  const rest = netz.punkte.map((p) => (netz.sieht(p, ziel) ? weit(p, ziel) : Infinity)), danach: (number | null)[] = rest.map(() => null);
  const offen = new Set(rest.keys());
  while (offen.size) {
    let n = -1;
    for (const i of offen) if (n < 0 || rest[i]! < rest[n]!) n = i;
    offen.delete(n);
    for (const { nr, laenge } of netz.nachbarn[n]!) if (rest[n]! + laenge < rest[nr]!) { rest[nr] = rest[n]! + laenge; danach[nr] = n; }
  }
  const wege = { rest, danach };
  netz.wege.set(ziel, wege);
  return wege;
}

export interface Wegstueck { /** Von hier an: Zum ersten Punkt geht es geradeaus, der letzte ist das Ziel. */ weg: Punkt[]; /** So weit ist es im Ganzen. */ laenge: number }

interface Fund { laenge: number; ueber: number | null; ziel: Punkt }
/** Jedes Gerät braucht nur einen je Netz; neu gerechnet wird, wenn eine Wand fällt. `ziele` müssen immer dieselben Objekte sein. */
export type Wegweiser = (von: Punkt, ziele: readonly Punkt[], waende: readonly number[]) => Wegstueck | null;
export const gartenweiser = (): Wegweiser => wegweiser(GARTENPLAN);
export function wegweiser(plan: Plan = HAUSPLAN): Wegweiser {
  let stand: string | null = null, netz: Netz;
  return (von, ziele, waende) => {
    const jetzt = waende.map((w) => (w ? 1 : 0)).join('');
    if (jetzt !== stand) { stand = jetzt; netz = baueNetz(plan, waende); }
    let bestes: Fund | null = null;
    const nimm = (laenge: number, ueber: number | null, ziel: Punkt): void => { if (!bestes || laenge < bestes.laenge) bestes = { laenge, ueber, ziel }; };
    const zuSehen = netz.punkte.flatMap((p, nr) => (netz.sieht(von, p) ? [{ nr, laenge: weit(von, p) }] : []));
    for (const ziel of ziele) {
      if (netz.sieht(von, ziel)) { nimm(weit(von, ziel), null, ziel); continue; }
      const { rest } = wegeNach(netz, ziel);
      for (const { nr, laenge } of zuSehen) nimm(laenge + rest[nr]!, nr, ziel);
    }
    const b = bestes as Fund | null;
    if (!b) return null;
    const weg: Punkt[] = [];
    for (let n = b.ueber; n !== null; n = wegeNach(netz, b.ziel).danach[n]!) {
      // Ab dem fernsten Punkt, den man von hier geradeaus erreicht: Sonst spränge das Zeichen kurz vor jeder Tür hin und her.
      if (netz.sieht(von, netz.punkte[n]!)) weg.length = 0;
      weg.push(netz.punkte[n]!);
    }
    return { weg: [...weg, b.ziel], laenge: b.laenge };
  };
}
