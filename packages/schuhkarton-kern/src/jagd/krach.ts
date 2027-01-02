/**
 * Krachmacher: Im ganzen Haus liegt Zeug, das Töne macht. Wer darauftritt, den hört das Alien, aber nur ganz grob: Es erfährt eine von acht
 * Himmelsrichtungen, nicht wo, nicht was und nicht wer. Außerdem ist er danach einen Augenblick laut, eine Schallwelle fände ihn also.
 *
 * Zwei Sorten: Über das eine kommt niemand leise (Quietscheente, Luftpolsterfolie …), da hilft nur außen herum oder darüberspringen. Über
 * das andere kann man schleichen (knarrende Dielen, Krümel). In jeder Tür liegt etwas, und in jeder bleibt eine schmale Stelle frei: Es
 * soll Mühe machen, leise zu sein, aber es soll gehen.
 *
 * Aktionen: keine. Schreibt: Mensch.lautBis. Meldet: krach (wo und was, für die Menschen) und laerm (nur die Richtung, nur für das Alien).
 * Kracht der große Dominostein um (streich.ts), klingt das für das Alien genauso: Es kann nicht wissen, ob dort gerade jemand ist.
 * Läuft der Fernseher oder der Motor vom Raumschiff (streich.ts), übertönt er das alles: Dann hört das Alien nur noch, und immer wieder, aus welcher Richtung er dröhnt.
 * Ist das Alien weg, hört es nichts. Zahlen: KRACH. Was wo liegt, steht hier und ändert sich nie; dass Dosen umgefallen sind, ist nur Bild.
 */
import { STREICHE, imKarton } from './arena.js';
import { wirdGefuehrt } from './bewegung.js';
import { ortIn } from './garagenplan.js';
import { istWeg } from './sicht.js';
import type { Kontext, KrachArt, Mensch, Punkt, Punkt3, RegelteilFabrik, Teilsicht } from './typen.js';
import { nurKreatur } from './welt.js';
import { DROEHNT, KRACH, KRACHARTEN, MENSCH } from './werte.js';

/** Rund mit `r` oder ein Rechteck aus `b` (längs x) und `t` (längs z). */
export interface Krachmacher extends Punkt { nr: number; art: KrachArt; r: number; b: number; t: number }

const rund = (art: KrachArt, r: number, ...orte: readonly (readonly [number, number])[]): Omit<Krachmacher, 'nr'>[] => orte.map(([x, z]) => ({ art, x, z, r, b: 0, t: 0 }));
const eckig = (art: KrachArt, b: number, t: number, ...orte: readonly (readonly [number, number])[]): Omit<Krachmacher, 'nr'>[] => orte.map(([x, z]) => ({ art, x, z, r: 0, b, t }));

export const KRACHMACHER: readonly Krachmacher[] = [
  // In den vier Türen: links und rechts etwas, dazwischen eine Lücke.
  ...eckig('glocke', 0.3, 3.9, [34, 9.95], [34, 36.9]), ...eckig('glocke', 3.6, 0.3, [27.1, 23], [52, 23]),
  ...eckig('kruemel', 1.8, 2.4, [34, 14.6]), ...eckig('folie', 1.8, 2.6, [34, 32.6]), ...eckig('klavier', 2.6, 1, [22.5, 23]), ...eckig('folie', 2.6, 1.8, [47.5, 23]),
  // Rund um den Schuhkarton, auf jeder Seite eine Lücke. Vor dem Startloch liegt nichts: Da kommen am Anfang alle auf einmal heraus.
  ...eckig('diele', 0.9, 1.6, [18.7, 35.8]), ...eckig('diele', 1.6, 0.9, [31.2, 38.6], [27.6, 29.6]), ...rund('ente', 0.35, [21.4, 30.2]), ...eckig('folie', 1.6, 2.2, [22.6, 40]),
  // Wohnzimmer
  ...rund('kruemel', 1, [3.8, 29.0], [18.0, 42.2]), ...rund('ente', 0.35, [6.6, 38.4], [17.6, 30.6]), ...rund('dosen', 0.55, [29.3, 28.6]), ...eckig('klavier', 2.6, 1, [9.6, 41.0]),
  ...rund('murmeln', 0.8, [20.2, 44.2]),
  // Küche
  ...rund('murmeln', 0.8, [36.4, 39.8], [58.6, 28.6]), ...rund('ente', 0.35, [48.6, 39.2], [62.9, 29]), ...rund('dosen', 0.55, [43.4, 39.2]), ...rund('kruemel', 1, [52.6, 39.2], [53.4, 31.2]),
  ...eckig('diele', 1.6, 0.9, [42, 34.4], [51.3, 44]), ...eckig('folie', 2.2, 1.6, [60.2, 25.2]),
  // Schlafzimmer
  ...rund('ente', 0.35, [20.8, 8.2], [2.6, 17]), ...eckig('diele', 1.6, 0.9, [14, 8.3], [22, 14.4]), ...rund('kruemel', 1, [27.8, 12]), ...rund('murmeln', 0.8, [27.3, 14.0]),
  ...eckig('folie', 2.2, 1.6, [27.8, 17]), ...rund('dosen', 0.55, [19.4, 12.9]), ...eckig('klavier', 2.6, 1, [24, 18.8]),
  // Flur
  ...rund('dosen', 0.55, [45.4, 8.6]), ...rund('murmeln', 0.8, [50.4, 6.2]), ...rund('ente', 0.35, [56, 11.4], [40.4, 14.9]), ...eckig('folie', 2.2, 1.6, [45.6, 16.9]), ...rund('kruemel', 1, [50.4, 19.8]),
  ...eckig('diele', 1.6, 0.9, [38.6, 9.6], [60.4, 17.2]), ...eckig('klavier', 2.6, 1, [55, 20.6]), ...eckig('glocke', 3.4, 0.3, [49.8, 2.6]),
  // Garage, in ihrem Bauplan gemessen: Farbdosen, Schrauben, Späne und eine Ente, die niemand vermisst.
  ...[...rund('dosen', 0.55, [53.4, 50.2]), ...rund('murmeln', 0.8, [46.3, 50.2]), ...rund('kruemel', 1, [45.2, 57.6]), ...rund('ente', 0.35, [59.9, 54.2])].map(ortIn),
  // Terrarien: verschütteter Sand, Glasperlen vom alten Aquarium, ein loses Brett in der Tür und noch eine Ente.
  ...rund('kruemel', 1, [59.5, 48.5]), ...rund('murmeln', 0.8, [45.3, 57.9]), ...eckig('diele', 1.6, 0.9, [55.6, 48.2]), ...rund('ente', 0.35, [37.9, 53.2]),
].map((k, nr) => ({ nr, ...k }));

/** Steht hier jemand darauf? */
export const aufKrach = (k: Krachmacher, x: number, z: number, rand = 0): boolean =>
  (k.r > 0 ? Math.hypot(x - k.x, z - k.z) <= k.r + rand : Math.abs(x - k.x) <= k.b / 2 + rand && Math.abs(z - k.z) <= k.t / 2 + rand);
/** Hebt der Fuß weit genug ab, macht es keinen Ton. `liste`: Nur unter diesen suchen, wenn jemand die fernen schon aussortiert hat; die Reihenfolge bleibt die von KRACHMACHER. */
export const krachBei = (p: Punkt3, rand = 0, liste: readonly Krachmacher[] = KRACHMACHER): Krachmacher | null => (p.y < -0.5 ? null : liste.find((k) => p.y < KRACHARTEN[k.art].hoch && aufKrach(k, p.x, p.z, rand)) ?? null);

/** Acht Richtungen, 0 ist +z, dann im Sinn von Math.atan2(x, z) weiter. */
export const RICHTUNGEN = 8;
export const richtungsWinkel = (r: number): number => (r * 2 * Math.PI) / RICHTUNGEN;
/** Etwas verwackelt, damit niemand aus dem Umspringen zwischen zwei Richtungen einen genauen Strahl rechnet. */
export function grobeRichtung(von: Punkt, nach: Punkt, wackelt: number): number {
  const w = Math.atan2(nach.x - von.x, nach.z - von.z) + wackelt;
  return ((Math.round((w * RICHTUNGEN) / (2 * Math.PI)) % RICHTUNGEN) + RICHTUNGEN) % RICHTUNGEN;
}

/** Kein Alien überhört das, außer es ist weg, etwas dröhnt, oder es hat nur noch Ohren für seine Kreatur. Es erfährt nur, aus welcher Richtung es kam. true: Eines hat es gehört. */
export function laermt(k: Kontext, ort: Punkt): boolean {
  let gehoert = false;
  const { welt } = k, uebertoent = nurKreatur(welt) || welt.pannen.some((p) => DROEHNT.has(p.spiel));
  for (const alien of welt.aliens) {
    // Auch wenn es weg ist, wird gewürfelt: Sonst hinge der Zufall der Runde daran.
    const richtung = grobeRichtung(alien.hand, ort, (k.zufall() * 2 - 1) * KRACH.wackelt);
    if (istWeg({ alien }) || uebertoent) continue;
    gehoert = true;
    k.melde({ art: 'laerm', richtung }, alien.nr);
  }
  return gehoert;
}

const machtKrach = (f: Mensch): boolean => f.ort === 'haus' && !imKarton(f) && f.gang === null && !wirdGefuehrt(f) && f.liegt <= 0;

export const krach: RegelteilFabrik = () => {
  /** Je Krachmacher: Vorher macht er keinen Ton mehr. */
  const wiederUm = KRACHMACHER.map(() => 0);
  let droehntUm = 0;
  /** Dröhnt etwas? Dann sagt es jedem Alien, das da ist, immer wieder grob, wo es steht. */
  function droehnt(k: Kontext): void {
    const { welt } = k, da = STREICHE.find((s) => s.spiel !== null && DROEHNT.has(s.spiel) && welt.pannen.some((p) => p.spiel === s.spiel));
    if (!da) { droehntUm = 0; return; }
    if (welt.zeit < droehntUm) return;
    droehntUm = welt.zeit + KRACH.droehnt.alle;
    for (const alien of welt.aliens) if (!istWeg({ alien }) && !nurKreatur(welt) && Math.hypot(alien.hand.x - da.x, alien.hand.z - da.z) > KRACH.droehnt.daneben) k.melde({ art: 'laerm', richtung: grobeRichtung(alien.hand, da, 0) }, alien.nr);
  }
  return {
    name: 'krach',
    start(_k: Kontext): void {},
    schritt(k: Kontext, _dt: number): void {
      const { welt } = k;
      droehnt(k);
      for (const f of welt.menschen) {
        if (!machtKrach(f) || f.tempo < KRACH.ruht) continue;
        const da = krachBei(f, MENSCH.radius * 0.5);
        if (!da || welt.zeit < wiederUm[da.nr]! || (KRACHARTEN[da.art].wann === 'schnell' && f.tempo <= MENSCH.leise)) continue;
        wiederUm[da.nr] = welt.zeit + KRACHARTEN[da.art].pause;
        f.lautBis = Math.max(f.lautBis, welt.zeit + KRACH.laut);
        k.melde({ art: 'krach', stelle: da.nr, mensch: f.id, x: f.x, y: f.y, z: f.z });
        laermt(k, f);
      }
    },
    handeln: () => false,
    sicht(_k: Kontext): Teilsicht | null { return null; },
  };
};
