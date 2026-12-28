/**
 * Was ein Druck auf den großen Knopf bewirkt, für den Kern und für das Gerät.
 *
 * Die Regelteile (glas, kasten, durchgang, streich, beim Alien pflicht) entscheiden in handeln() mit genau diesen Prüfungen, und wirkungVonTun() fragt sie in der
 * Reihenfolge von HANDELN aus runde.ts ab. Damit beschriftet das Gerät den Knopf. Ob beides zusammenpasst, prüft jagd-tun.test.ts.
 *
 * Alles hier rechnet nur; Welt und Sicht passen beide darauf. Wer gar nicht drücken darf (in der Hand, im Glas, schon
 * draußen), den weisen runde.ts und die Regelteile vorher ab.
 */
import { DURCHGAENGE, GLASMASS, KAESTEN, KASTENMASS, STATIONEN, STREICHE, WERKZEUG_FUER, freieSicht } from './arena.js';
import { untenDrin } from './tunnel.js';
import type { DurchgangSicht, GlasNr, KastenZustand, Panne, Punkt, Punkt3, Schluessel, Sicht, SpielArt, WerkzeugArt } from './typen.js';
import { DURCHGANG, GLASWERTE, KASTEN, STREICH, TUNNELWERTE, WEG } from './werte.js';

/** Gegen die Rundung aufgelaufener Schritte. */
const EPS = 1e-9;

export interface Stehend extends Punkt3 { amBoden: boolean }

const weit = (a: Punkt, b: Punkt): number => Math.hypot(a.x - b.x, a.z - b.z);

/** Auch von oben auf dem Deckel. */
export const reichtAnsGlas = (f: Stehend, g: Punkt): boolean =>
  f.amBoden && !untenDrin(f.y) && f.y <= GLASMASS.hoehe + EPS && weit(f, g) - GLASMASS.radius <= GLASWERTE.reichweite;

/** Vor welchem Kästchen steht die Figur? Egal, ob etwas darin ist. */
export function vorKasten(f: Stehend): number | null {
  if (!f.amBoden || untenDrin(f.y) || f.y > KASTENMASS.h + EPS) return null;
  let bester: number | null = null, wert: number = KASTEN.reichweite + EPS;
  for (const k of KAESTEN) {
    const w = Math.hypot(Math.max(0, Math.abs(f.x - k.x) - KASTENMASS.b / 2), Math.max(0, Math.abs(f.z - k.z) - KASTENMASS.t / 2));
    if (w <= wert) { wert = w; bester = k.nr; }
  }
  return bester;
}

/** An welcher Stelle für einen Streich steht die Figur? Egal, ob gerade einer geht. */
export const vorStreich = (f: Stehend): number | null => (f.amBoden && !untenDrin(f.y) && f.y < 1 ? STREICHE.find((s) => weit(f, s) <= STREICH.reichweite + EPS)?.nr ?? null : null);
/** Unter diesem Namen steht in `zusatz.streich`, wo gerade einer geht. */
export const bereiteStreiche = 'bereit';
export const streicheAus = ({ zusatz }: Pick<Sicht, 'zusatz'>): readonly { nr: number; bereit: boolean }[] => {
  const roh = zusatz.streich?.[bereiteStreiche];
  return STREICHE.map(({ nr }) => ({ nr, bereit: Array.isArray(roh) && roh[nr] === true }));
};

/** Was das Alien von hier aus reparieren kann: das nächste Kaputte in Reichweite seiner Hand, ohne Mauer dazwischen. */
export function vorPanne({ hand, pannen }: { hand: Punkt; pannen: readonly Panne[] }): SpielArt | null {
  let bestes: SpielArt | null = null, wert: number = WEG.reichweite + EPS;
  for (const { spiel } of pannen) {
    const w = weit(hand, STATIONEN[spiel]);
    if (w > wert || !freieSicht(hand, STATIONEN[spiel])) continue;
    wert = w;
    bestes = spiel;
  }
  return bestes;
}

/** Wie viel Tippen von innen noch bringt, 1 bis 0. Der Vorteil gilt für das ganze Glas, `getippt` sind alle seine Insassen. */
export function tippenOffen(getippt: readonly number[]): number {
  const offen = 1 - getippt.reduce((summe, n) => summe + n, 0);
  return offen > EPS ? offen : 0;
}

export interface VorDurchgang { nr: number; /** Steht am Ende `b` und ginge nach `a`: unten im Tunnel unter einem Loch. */ rueck: boolean }
/** Vor welchem Durchgang steht die Figur, oder unter welchem Loch? Egal, ob er offen ist. */
export function vorDurchgang(f: Stehend): VorDurchgang | null {
  if (!f.amBoden) return null;
  let bester: VorDurchgang | null = null, wert: number = (untenDrin(f.y) ? TUNNELWERTE.reichweite : DURCHGANG.reichweite) + EPS;
  for (const d of DURCHGAENGE) for (const rueck of d.hinaus ? [false] : [false, true]) {
    const ende = rueck ? d.b : d.a, w = weit(f, ende);
    if (w > wert || Math.abs(f.y - ende.y) > DURCHGANG.hoehe) continue;
    wert = w;
    bester = { nr: d.nr, rueck };
  }
  return bester;
}

/** Was ringsum ist, aus Welt oder Sicht. */
export interface TunLage {
  figur: Stehend;
  /** `befreibar`: Es sitzt jemand darin, der noch herausdarf. */
  glaeser: readonly (Punkt & { nr: GlasNr; befreibar: boolean })[];
  kaesten: readonly { nr: number; zustand: KastenZustand }[];
  durchgaenge: readonly Pick<DurchgangSicht, 'nr' | 'zustand'>[];
  schluessel: Schluessel;
  werkzeuge: readonly { art: WerkzeugArt; da: boolean }[];
  /** Wo gerade ein Streich geht (streicheAus). */
  streiche: readonly { nr: number; bereit: boolean }[];
}
export const alleSchluessel = ({ da, noetig }: Schluessel): boolean => da >= noetig;
/** Womit dieser Ausgang aufgeht; null bei einem Bodenbrett. */
export const werkzeugFuer = (nr: number): WerkzeugArt | null => { const { art } = DURCHGAENGE[nr]!; return art === 'brett' ? null : WERKZEUG_FUER[art]; };
export const hatWerkzeug = (werkzeuge: TunLage['werkzeuge'], nr: number): boolean => { const art = werkzeugFuer(nr); return art === null || werkzeuge.some((w) => w.art === art && w.da); };
export type TunWirkung =
  | { art: 'befreien'; nr: GlasNr }
  | { art: 'kasten'; nr: number }
  | { art: 'knacken'; nr: number }
  | { art: 'hindurch'; nr: number; rueck: boolean }
  | { art: 'streich'; nr: number };

/** null = der Druck bewirkt nichts. */
export function wirkungVonTun({ figur, glaeser, kaesten, durchgaenge, schluessel, werkzeuge, streiche }: TunLage): TunWirkung | null {
  const glas = glaeser.find((g) => g.befreibar && reichtAnsGlas(figur, g));
  if (glas) return { art: 'befreien', nr: glas.nr };
  const kasten = vorKasten(figur);
  if (kasten !== null && kaesten[kasten]?.zustand === 'zu') return { art: 'kasten', nr: kasten };
  const vor = vorDurchgang(figur), zustand = vor && durchgaenge[vor.nr]?.zustand;
  if (!vor || !zustand || zustand === 'zu' || zustand === 'unbekannt') {
    const streich = vorStreich(figur);
    return streich !== null && streiche[streich]?.bereit ? { art: 'streich', nr: streich } : null;
  }
  if (zustand === 'verriegelt') return alleSchluessel(schluessel) && hatWerkzeug(werkzeuge, vor.nr) ? { art: 'knacken', nr: vor.nr } : null;
  return { art: 'hindurch', ...vor };
}
