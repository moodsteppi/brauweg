/**
 * Der Weg für Wegpunkt und Karte: wohin man als Nächstes muss, um an eine Stelle im Haus zu kommen, durch Türen und Mauselöcher und um den
 * Schuhkarton herum. Ohne das führte er quer durch die Mauern.
 *
 * Vor und hinter jedem Durchlass steht ein Wegpunkt; verbunden ist, was sich ohne Wand dazwischen sieht. Möbel zählen nicht, um die läuft
 * jeder von selbst herum. Die Gänge unter dem Boden auch nicht: Die soll man selbst entdecken. Für den Garten gibt es ein eigenes Netz: um
 * die Ecken des Hauses, durch die Lücken in den Zäunen und die Gänge in den dicken Hecken. Über alle anderen Hecken springt oder klettert man, die zählen nicht. Im Schuhkarton führt der
 * Weg über die Sachen darin; den kennt lage.ts.
 */
import { KARTON, KARTONWAENDE, MAUER, MAUERN, MAUSELOECHER, MOEBEL, PAPPE, TUEREN, DURCHGAENGE, FENSTERSPALT } from '@brauweg/schuhkarton-kern/jagd/arena';
import { BECKEN } from '@brauweg/schuhkarton-kern/jagd/aquarium';
import { BAD, BADLOECHER, HEIZRAUM } from '@brauweg/schuhkarton-kern/jagd/badezimmer';
import { GLASHAUS, SCHLUPFLOCH, hinterGlas } from '@brauweg/schuhkarton-kern/jagd/biosphaere';
import { AUSSENWAENDE, HINDERNISSE, INNEN, TUNNELLUKE, UMRISS, VERBINDUNG } from '@brauweg/schuhkarton-kern/jagd/grund';
import { GRUEN } from '@brauweg/schuhkarton-kern/jagd/gruen';
import { PLANETARIUM, PLANETENSTUFE, TERRARIENTUER } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';
import type { Punkt, Punkt3, Rechteck } from '@brauweg/schuhkarton-kern/jagd/typen';
import { BADECKE } from '@brauweg/schuhkarton-kern/jagd/wildgarten';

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

type Paar = readonly [Punkt, Punkt];
/** Je ein Punkt zu beiden Seiten; `quer` ist die Achse, über die man hindurchgeht. */
const paar = (quer: 'x' | 'z', bei: number, laengs: number, dicke: number): Paar => {
  const d = dicke / 2 + DAVOR;
  return quer === 'x' ? [{ x: bei - d, z: laengs }, { x: bei + d, z: laengs }] : [{ x: laengs, z: bei - d }, { x: laengs, z: bei + d }];
};
const mitte = (o: { von: number; bis: number }): number => (o.von + o.bis) / 2;
/** Durch eine breite Tür geht man auch am Rand; ein Punkt allein in der Mitte machte Umwege. */
const DURCHLAESSE: readonly Paar[] = [
  ...TUEREN.flatMap((t) => [t.von + 1, mitte(t), t.bis - 1].map((l) => paar(t.achse, MAUER[t.achse], l, MAUER.dicke))),
  ...MAUSELOECHER.map((l) => paar(l.achse, MAUER[l.achse], mitte(l), MAUER.dicke)),
];
/** Ein Punkt neben jeder Ecke eines Kastens, damit der Weg um ihn herumführt. Er ist sein eigenes Gegenüber. */
const ecken = ({ x0, x1, z0, z1 }: { x0: number; x1: number; z0: number; z1: number }, weg: number): Paar[] =>
  [x0 - weg, x1 + weg].flatMap((x) => [z0 - weg, z1 + weg].map((z): Paar => [{ x, z }, { x, z }]));

interface Netz { punkte: Punkt[]; nachbarn: { nr: number; laenge: number }[][]; sieht(a: Punkt, b: Punkt): boolean; /** Je Ziel die Länge des Wegs von jedem Punkt und der nächste darauf. */ wege: Map<Punkt, Wege> }
interface Wege { rest: number[]; danach: (number | null)[] }

/** Durch welche Wände es nicht geht, und die Punkte vor und hinter jedem Durchlass. Die beiden eines Paars gehören zusammen. */
interface Plan { steht: readonly Rechteck[]; paare: readonly Paar[]; stufe?: Stufe }
/** `auf` steht im Weg, außer man ist darauf oder will dorthin; dann steht `neben` im Weg. */
interface Stufe { auf: Rechteck; neben: readonly Rechteck[] }
/**
 * Hinter Wohnzimmer und Küche stehen zwei Wände dicht aneinander, zwischen Küche und Garage ebenso. Wo sie offen sind, sagt der Kern: AUSSENWAENDE haben dort Lücken, für die beiden Löcher ins
 * Bad und in den Heizraum und die Tür zu den Terrarien. Hindurch läuft man einfach, sonst verschwände der Pfeil mitten im Loch. In die Garage geht es zu Fuß nur durch das Loch
 * hinter dem Vorratsschrank, auch wenn noch Bretter davor sind; die Rutsche führt nur hinein.
 */
const SUEDWAND = { z: (INNEN.z1 + BAD.z0) / 2, t: BAD.z0 - INNEN.z1 } as const;
const LOCH = DURCHGAENGE.find((d) => d.art === 'bretterloch')!;
/**
 * Hoch oben im Bad das gekippte Fenster, der einzige Weg in den Wildgarten und zurück. Hier bleibt die Wand zu, und das Zeichen steht erst auf dem Brett: Hinge es gleich am Ziel dahinter,
 * wüsste niemand, dass man klettern muss. `BRETTNAH`: Wer so nah auf dem Brett steht, dem zeigt es schon auf die andere Seite.
 */
const FENSTER: readonly Punkt3[] = [FENSTERSPALT.a, FENSTERSPALT.b], BRETTNAH = { weit: 0.5, hoch: 1.5 } as const;
/** Um diese Ecke vom Bad herum reicht der Wildgarten. */
const GARTENECKE: Punkt = { x: BADECKE.x - DAVOR, z: BADECKE.z + DAVOR };
/** Der Tunnel und die Luke darin. Am Kreuzungspunkt sieht man in alle drei Richtungen, also steht dort noch einer. */
const KREUZUNG: Punkt = { x: mitte(TUNNELLUKE), z: (VERBINDUNG.z0 + VERBINDUNG.z1) / 2 };
const TUNNEL: readonly Paar[] = [paar('x', (VERBINDUNG.x0 + VERBINDUNG.x1) / 2, KREUZUNG.z, VERBINDUNG.x1 - VERBINDUNG.x0), [KREUZUNG, { x: KREUZUNG.x, z: HEIZRAUM.z1 - DAVOR }]];
/** Das Glashaus der Kreatur steht auf einem Tisch, darunter läuft man einfach hindurch. Nur wer darin ist, muss wissen, wo es hinausgeht: durchs Schlupfloch. */
const streifen = (x0: number, x1: number, z0: number, z1: number): Rechteck => ({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, b: x1 - x0, t: z1 - z0 });
const GLAS: readonly Rechteck[] = (({ x0, x1, z0, z1, wand }) => [streifen(x0, x1, z0, z0 + wand), streifen(x0, x0 + wand, z0, z1), streifen(x1 - wand, x1, z0, z1), streifen(x0, SCHLUPFLOCH.x0, z1 - wand, z1), streifen(SCHLUPFLOCH.x1, x1, z1 - wand, z1)])(GLASHAUS);
const GLASWEGE: readonly Paar[] = [paar('z', GLASHAUS.z1 - GLASHAUS.wand / 2, (SCHLUPFLOCH.x0 + SCHLUPFLOCH.x1) / 2, GLASHAUS.wand), ...ecken(GLASHAUS, DAVOR)];
/** Das große Aquarium reicht vom Boden bis zur Decke: Herum geht es nur außen, hinein durch eine Wasserhaut (beckenweg.ts). Die anderen Terrarien stehen auf Tischen, da läuft man darunter hindurch. */
const TANK: Rechteck = { x: (BECKEN.x0 + BECKEN.x1) / 2, z: (BECKEN.z0 + BECKEN.z1) / 2, b: BECKEN.x1 - BECKEN.x0, t: BECKEN.z1 - BECKEN.z0 };
/** Der Tisch mit dem kleinen Planeten: Unter der Platte läuft man hindurch, um Fuß und Stufe herum. Er steht genau zwischen der Tür und der unteren Wasserhaut. */
const PLANETENTISCH = ((m): { x0: number; x1: number; z0: number; z1: number } => ({ x0: Math.min(...m.map((f) => f.x - f.b / 2)), x1: Math.max(...m.map((f) => f.x + f.b / 2)), z0: Math.min(...m.map((f) => f.z - f.t / 2)), z1: Math.max(...m.map((f) => f.z + f.t / 2)) }))(MOEBEL.filter((m) => m.art === 'planetenfuss' || m.art === 'planetenstufe'));
const FUSSHINTEN: Rechteck = streifen(PLANETENTISCH.x0, PLANETENTISCH.x1, PLANETARIUM.z - PLANETARIUM.glas, PLANETENTISCH.z1);
/**
 * Was vor der Scheibe liegt, ist beides: im Weg für alle, die vorbeiwollen, und die Treppe für alle, die hinauf zum Wurmloch oder zum Hebel wollen. Wäre es nur ein Klotz, läge das Ziel
 * mitten darin, und der Pfeil pendelte davor ohne Ende hin und her. Dafür zählen dann die Ränder der Platte daneben: Sonst führte er von der Seite unter den Tisch.
 */
const BUECHERTREPPE: Stufe = {
  auf: streifen(PLANETENTISCH.x0, PLANETENTISCH.x1, PLANETENTISCH.z0, PLANETARIUM.z - PLANETARIUM.glas),
  // Bis an die Bücher heran, nicht nur bis an den breiteren Fuß unter der Platte: Durch die Lücke dazwischen ging es sonst am Stapel vorbei unter den Tisch.
  neben: [[-PLANETARIUM.tisch, -PLANETENSTUFE.b / 2 - RAND], [PLANETENSTUFE.b / 2 + RAND, PLANETARIUM.tisch]]
    .map(([von, bis]) => streifen(PLANETARIUM.x + von!, PLANETARIUM.x + bis!, PLANETARIUM.z - PLANETARIUM.tisch, PLANETARIUM.z + PLANETARIUM.tisch)),
};
/** Breit wie eine Zimmertür, also auch hier je ein Punkt am Rand. */
const TERRARIENWEGE: readonly Paar[] = [TERRARIENTUER.von + 1, mitte(TERRARIENTUER), TERRARIENTUER.bis - 1].map((l) => paar('z', SUEDWAND.z, l, SUEDWAND.t));
const HAUSPLAN: Plan = { steht: [...MAUERN, ...KARTONWAENDE, ...AUSSENWAENDE, TANK, FUSSHINTEN], stufe: BUECHERTREPPE, paare: [...DURCHLAESSE, [LOCH.a, LOCH.b], [FENSTERSPALT.a, FENSTERSPALT.b], [GARTENECKE, GARTENECKE], ...TUNNEL, ...TERRARIENWEGE, ...ecken(BECKEN, DAVOR), ...ecken(PLANETENTISCH, DAVOR), ...BADLOECHER.map((l) => paar('z', SUEDWAND.z, mitte(l), SUEDWAND.t)), ...ecken(KARTON, PAPPE.dicke + DAVOR)] };
const UM_DIE_ECKE = 1.2;
const GARTENPLAN: Plan = {
  steht: [...AUSSENWAENDE, ...HINDERNISSE.filter((h) => h.art === 'zaun' || h.art === 'dickhecke')],
  paare: [
    ...[UMRISS.x0 - UM_DIE_ECKE, UMRISS.x1 + UM_DIE_ECKE].map((x): Paar => [{ x, z: UMRISS.z0 - UM_DIE_ECKE }, { x, z: UMRISS.z0 - UM_DIE_ECKE }]),
    ...GRUEN.filter((g) => g.art === 'heckengang').map((g) => (g.b > g.t ? paar('x', g.x, g.z, g.b) : paar('z', g.z, g.x, g.t))),
    ...HINDERNISSE.filter((h) => h.art === 'kasten' || h.griffig).map((h) => (h.b < h.t ? paar('x', h.x, h.z, h.b) : paar('z', h.z, h.x, h.t))),
  ],
};

function baueNetz({ steht, paare, stufe }: Plan): Netz {
  const sieht = (a: Punkt, b: Punkt): boolean => {
    if (steht.some((r) => trifft(a, b, r))) return false;
    if (!stufe) return true;
    return trifft(a, a, stufe.auf) || trifft(b, b, stufe.auf) ? !stufe.neben.some((r) => trifft(a, b, r)) : !trifft(a, b, stufe.auf);
  };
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
/** Jedes Gerät braucht nur einen je Netz. `ziele` müssen immer dieselben Objekte sein. */
/** `y` braucht es am Kippfenster, wo zählt, ob man oben auf dem Brett steht oder darunter, und beim Glashaus: darin oder unter dem Tisch. */
export type Wegweiser = (von: Punkt & { y?: number }, ziele: readonly Punkt[]) => Wegstueck | null;
/** Wer schon auf der Platte steht, geht dort am Glas entlang und nicht erst wieder hinunter zur Treppe. */
const obenAmPlaneten = ({ x, y, z }: Punkt & { y?: number }): boolean =>
  y !== undefined && y > PLANETARIUM.boden - 0.1 && Math.max(Math.abs(x - PLANETARIUM.x), Math.abs(z - PLANETARIUM.z)) < PLANETARIUM.tisch + RAND;
export const gartenweiser = (): Wegweiser => wegweiser(GARTENPLAN);
export function wegweiser(plan: Plan = HAUSPLAN): Wegweiser {
  const draussen = baueNetz(plan), imGlas = plan === HAUSPLAN ? baueNetz({ steht: [...plan.steht, ...GLAS], paare: [...plan.paare, ...GLASWEGE] }) : draussen;
  return (von, ziele) => {
    const netz = von.y !== undefined && hinterGlas({ x: von.x, y: von.y, z: von.z }) ? imGlas : draussen;
    let bestes: Fund | null = null;
    const nimm = (laenge: number, ueber: number | null, ziel: Punkt): void => { if (!bestes || laenge < bestes.laenge) bestes = { laenge, ueber, ziel }; };
    const zuSehen = netz.punkte.flatMap((p, nr) => (netz.sieht(von, p) ? [{ nr, laenge: weit(von, p) }] : []));
    for (const ziel of ziele) {
      if (netz.sieht(von, ziel) || (obenAmPlaneten(von) && trifft(ziel, ziel, BUECHERTREPPE.auf))) { nimm(weit(von, ziel), null, ziel); continue; }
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
    const brett = FENSTER.find((p) => p === weg[0]), drueben = brett && FENSTER.includes(weg[1] as Punkt3);
    if (brett && drueben && von.y !== undefined && Math.abs(von.y - brett.y) < BRETTNAH.hoch && weit(von, brett) < BRETTNAH.weit) weg.shift();
    return { weg: [...weg, b.ziel], laenge: b.laenge };
  };
}
