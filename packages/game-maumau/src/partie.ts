/**
 * Ablauf einer Mau-Mau-Partie.
 *
 * Die Regeln sind die verbreiteten deutschen (Tom, 05.12.2026: „Mau
 * vorbereiten“ — Hausregeln gibt es fast so viele wie Familien, siehe
 * docs/SPIELE-IDEEN.md). Gewählt wurde:
 *
 * - 32 Karten, zwei bis fünf Personen, jede bekommt fünf Karten. Eine Karte
 *   liegt offen, der Rest ist der Nachziehstapel. Die offene Startkarte ist
 *   nie eine Sieben, Acht oder ein Bube, damit die erste Person nicht schon
 *   vor ihrem ersten Zug bestraft wird.
 * - Gelegt wird, was in Farbe oder Wert zur obersten Karte passt.
 * - **Sieben:** Die nächste Person zieht zwei Karten — oder legt selbst eine
 *   Sieben, dann zieht die übernächste vier, und so weiter.
 * - **Acht:** Die nächste Person setzt aus.
 * - **Bube:** passt auf alles außer auf einen Buben und wünscht eine Farbe.
 *   Danach gilt nur noch die gewünschte Farbe (oder ein weiterer Bube).
 * - Wer nicht legen kann oder will, zieht eine Karte. Passt sie, darf man sie
 *   sofort legen, sonst ist die nächste Person dran.
 * - Ist der Nachziehstapel leer, wird der Ablagestapel bis auf die oberste
 *   Karte gemischt und wird zum neuen Nachziehstapel.
 * - „Mau“ und „Mau-Mau“ ruft die Oberfläche selbst — vergessen kann man es
 *   hier nicht, also gibt es dafür auch keine Strafkarte.
 *
 * Wertung: Wer zuerst keine Karte mehr hat, gewinnt die Runde. Alle anderen
 * schreiben die Karten auf ihrer Hand als Strafpunkte auf (`strafwert`). Nach
 * der letzten Runde liegt vorn, wer die wenigsten Strafpunkte hat.
 */

import { BLATT, type Farbe, FARBEN, type Karte, gabeRng, karteZu, mische, strafwert } from './karten.js';

export const MIN_SITZE = 2;
export const MAX_SITZE = 5;
export const HANDKARTEN = 5;

export interface Regeln {
  /** Sieben auf Sieben gibt weiter und erhöht die Strafe (Standard: ja). */
  readonly siebenStapeln: boolean;
}

export const STANDARD_REGELN: Regeln = { siebenStapeln: true };

export type Phase = 'spiel' | 'ende';

/** Was zuletzt passiert ist — für die Anzeige am Tisch. */
export type LetzterZug =
  | { readonly sitz: number; readonly art: 'karte'; readonly karte: number; readonly wunsch: Farbe | null }
  | { readonly sitz: number; readonly art: 'ziehen'; readonly anzahl: number }
  | { readonly sitz: number; readonly art: 'passen' };

export interface RundenErgebnis {
  /** 1-basiert, für die Anzeige. */
  readonly runde: number;
  /** Wer zuerst keine Karte mehr hatte; null, wenn die Runde festlief. */
  readonly gewinner: number | null;
  /** Strafpunkte dieser Runde je Sitz. */
  readonly strafe: readonly number[];
  /** Die Karten, die am Ende noch auf jeder Hand lagen. */
  readonly reste: readonly (readonly number[])[];
}

export interface Runde {
  readonly geber: number;
  readonly phase: Phase;
  readonly haende: readonly (readonly number[])[];
  readonly stapel: readonly number[];
  /** Ablagestapel, die oberste Karte zuletzt. */
  readonly ablage: readonly number[];
  /** Nach einem Buben: die gewünschte Farbe. */
  readonly wunsch: Farbe | null;
  /** Offene Strafe aus Siebenen: so viele Karten zieht, wer nicht kontert. */
  readonly ziehen: number;
  readonly amZug: number;
  /** Die gerade gezogene Karte, die man noch legen darf. */
  readonly gezogen: number | null;
  /** Wie oft in dieser Runde schon gemischt wurde (Zufall fürs Mischen). */
  readonly gemischt: number;
  /** Züge in Folge ohne gelegte Karte und ohne gezogene — Schutz vor dem Festlaufen. */
  readonly stillstand: number;
  readonly letzterZug: LetzterZug | null;
  readonly ergebnis: RundenErgebnis | null;
}

export interface Partie {
  readonly regeln: Regeln;
  readonly sitze: number;
  readonly runden: number;
  readonly seed: number;
  readonly seedHex: string | null;
  readonly rundeNr: number;
  readonly runde: Runde | null;
  /** Strafpunkte der Partie je Sitz. Weniger ist besser. */
  readonly punkte: readonly number[];
  readonly verlauf: readonly RundenErgebnis[];
  readonly pause: boolean;
  readonly weiter: readonly number[];
  readonly botSitze: readonly number[];
  readonly verlassen: readonly number[];
  readonly fertig: boolean;
}

export type Aktion =
  | { readonly type: 'karte'; readonly karte: number; readonly wunsch?: Farbe }
  | { readonly type: 'ziehen' }
  | { readonly type: 'passen' }
  | { readonly type: 'weiter' };

export class Regelverstoss extends Error {}

const istSonderkarte = (k: Karte): boolean => k.rank === '7' || k.rank === '8' || k.rank === 'J';

// -- Runde ---------------------------------------------------------------------

export function neueRunde(sitze: number, geber: number, rng: () => number): Runde {
  const g = mische(BLATT.map((k) => k.id), rng);
  const haende = Array.from({ length: sitze }, (_, s) => g.slice(s * HANDKARTEN, (s + 1) * HANDKARTEN));
  const rest = g.slice(sitze * HANDKARTEN);
  // Startkarte: die erste, die keine Sonderkarte ist. Die übersprungenen
  // bleiben in ihrer Reihenfolge im Stapel.
  const i = rest.findIndex((id) => !istSonderkarte(karteZu(id)));
  const start = rest[i]!;
  const stapel = [...rest.slice(0, i), ...rest.slice(i + 1)];
  return {
    geber,
    phase: 'spiel',
    haende,
    stapel,
    ablage: [start],
    wunsch: null,
    ziehen: 0,
    amZug: (geber + 1) % sitze,
    gezogen: null,
    gemischt: 0,
    stillstand: 0,
    letzterZug: null,
    ergebnis: null,
  };
}

export const oben = (r: Runde): Karte => karteZu(r.ablage[r.ablage.length - 1]!);

/** Passt die Karte auf den Ablagestapel (ohne offene Sieben-Strafe)? */
export function passt(r: Runde, id: number): boolean {
  const k = karteZu(id);
  const o = oben(r);
  if (k.rank === 'J') return o.rank !== 'J';
  if (r.wunsch) return k.suit === r.wunsch;
  return k.suit === o.suit || k.rank === o.rank;
}

/** Karten-Aktionen für eine Karte: ein Bube gibt es viermal, je Wunschfarbe. */
function legeAktionen(id: number): Aktion[] {
  return karteZu(id).rank === 'J'
    ? FARBEN.map((wunsch) => ({ type: 'karte', karte: id, wunsch }))
    : [{ type: 'karte', karte: id }];
}

/** Karten-Ids, die der Sitz gerade legen darf. */
export function legbareKarten(r: Runde, sitz: number, regeln: Regeln): number[] {
  if (r.phase !== 'spiel' || r.amZug !== sitz) return [];
  const hand = r.haende[sitz]!;
  if (r.ziehen > 0) return regeln.siebenStapeln ? hand.filter((id) => karteZu(id).rank === '7') : [];
  if (r.gezogen !== null) return passt(r, r.gezogen) ? [r.gezogen] : [];
  return hand.filter((id) => passt(r, id));
}

export function rundenAktionen(r: Runde, sitz: number, regeln: Regeln): Aktion[] {
  if (r.phase !== 'spiel' || r.amZug !== sitz) return [];
  const legen = legbareKarten(r, sitz, regeln).flatMap(legeAktionen);
  if (r.gezogen !== null) return [...legen, { type: 'passen' }];
  return [...legen, { type: 'ziehen' }];
}

const naechster = (sitze: number, sitz: number, schritte = 1): number => (sitz + schritte) % sitze;

/** Zieht bis zu `anzahl` Karten; ist der Stapel leer, wird die Ablage gemischt. */
function ziehe(r: Runde, sitz: number, anzahl: number, p: Partie): { runde: Runde; gezogen: number[] } {
  let stapel = [...r.stapel];
  let ablage = [...r.ablage];
  let gemischt = r.gemischt;
  const gezogen: number[] = [];
  for (let i = 0; i < anzahl; i++) {
    if (stapel.length === 0 && ablage.length > 1) {
      const rng = gabeRng(p.seed, p.seedHex, 1000 + p.rundeNr * 100 + gemischt);
      stapel = mische(ablage.slice(0, -1), rng);
      ablage = ablage.slice(-1);
      gemischt++;
    }
    const k = stapel.shift();
    if (k === undefined) break;
    gezogen.push(k);
  }
  const haende = r.haende.map((h, s) => (s === sitz ? [...h, ...gezogen] : h));
  return { runde: { ...r, stapel, ablage, gemischt, haende }, gezogen };
}

function beende(r: Runde, gewinner: number | null, rundeNr: number): Runde {
  const strafe = r.haende.map((h, s) => (s === gewinner ? 0 : h.reduce((sum, id) => sum + strafwert(karteZu(id)), 0)));
  // Lief die Runde fest, gewinnt, wer die wenigsten Strafpunkte hält.
  const sieger = gewinner ?? strafe.indexOf(Math.min(...strafe));
  const strafeFinal = gewinner === null ? strafe.map((x, s) => (s === sieger ? 0 : x)) : strafe;
  return {
    ...r,
    phase: 'ende',
    gezogen: null,
    ergebnis: { runde: rundeNr + 1, gewinner: gewinner ?? sieger, strafe: strafeFinal, reste: r.haende.map((h) => [...h]) },
  };
}

export function rundeHandeln(r: Runde, sitz: number, aktion: Aktion, p: Partie): Runde {
  if (r.phase !== 'spiel' || sitz !== r.amZug) throw new Regelverstoss('Nicht am Zug');
  const n = p.sitze;

  if (aktion.type === 'karte') {
    const id = aktion.karte;
    if (!legbareKarten(r, sitz, p.regeln).includes(id)) throw new Regelverstoss('Karte passt nicht');
    const k = karteZu(id);
    if (k.rank === 'J' && (!aktion.wunsch || !FARBEN.includes(aktion.wunsch))) throw new Regelverstoss('Bube braucht einen Wunsch');
    const hand = r.haende[sitz]!.filter((x) => x !== id);
    const haende = r.haende.map((h, s) => (s === sitz ? hand : h));
    let next: Runde = {
      ...r,
      haende,
      ablage: [...r.ablage, id],
      wunsch: k.rank === 'J' ? aktion.wunsch! : null,
      gezogen: null,
      stillstand: 0,
      letzterZug: { sitz, art: 'karte', karte: id, wunsch: k.rank === 'J' ? aktion.wunsch! : null },
    };
    if (hand.length === 0) return beende(next, sitz, p.rundeNr);
    if (k.rank === '7') next = { ...next, ziehen: r.ziehen + 2, amZug: naechster(n, sitz) };
    // Zu zweit trifft die Acht den Gegner, und man ist selbst gleich wieder dran.
    else if (k.rank === '8') next = { ...next, amZug: naechster(n, sitz, 2) };
    else next = { ...next, amZug: naechster(n, sitz) };
    return next;
  }

  if (aktion.type === 'ziehen') {
    if (r.gezogen !== null) throw new Regelverstoss('Schon gezogen');
    if (r.ziehen > 0) {
      const { runde, gezogen } = ziehe(r, sitz, r.ziehen, p);
      return {
        ...runde,
        ziehen: 0,
        amZug: naechster(n, sitz),
        stillstand: gezogen.length === 0 ? r.stillstand + 1 : 0,
        letzterZug: { sitz, art: 'ziehen', anzahl: gezogen.length },
      };
    }
    const { runde, gezogen } = ziehe(r, sitz, 1, p);
    const karte = gezogen[0];
    const letzterZug: LetzterZug = { sitz, art: 'ziehen', anzahl: gezogen.length };
    if (karte === undefined) {
      // Nichts mehr zu ziehen: weiter, und mitzählen, damit die Runde nicht festläuft.
      const stillstand = r.stillstand + 1;
      const next = { ...runde, amZug: naechster(n, sitz), stillstand, letzterZug };
      return stillstand >= 2 * n ? beende(next, null, p.rundeNr) : next;
    }
    // Passt die gezogene Karte nicht, ist ohne weiteren Tipp die nächste Person dran.
    if (!passt(runde, karte)) return { ...runde, amZug: naechster(n, sitz), stillstand: 0, letzterZug };
    return { ...runde, gezogen: karte, stillstand: 0, letzterZug };
  }

  if (aktion.type === 'passen') {
    if (r.gezogen === null) throw new Regelverstoss('Erst ziehen');
    return { ...r, gezogen: null, amZug: naechster(n, sitz), letzterZug: { sitz, art: 'passen' } };
  }

  throw new Regelverstoss('Unbekannte Aktion');
}

// -- Partie --------------------------------------------------------------------

export function erstellePartie(
  regeln: Regeln,
  sitze: number,
  runden: number,
  seed: number,
  seedHex: string | null,
  botSitze: readonly number[],
): Partie {
  const p: Partie = {
    regeln,
    sitze,
    runden,
    seed,
    seedHex,
    rundeNr: 0,
    runde: null,
    punkte: Array.from({ length: sitze }, () => 0),
    verlauf: [],
    pause: false,
    weiter: [],
    botSitze: [...botSitze],
    verlassen: [],
    fertig: false,
  };
  return starteRunde(p);
}

/** Das Geben wandert reihum; Sitz 0 kommt in der ersten Runde zuerst raus. */
export const geberVon = (sitze: number, rundeNr: number): number => (rundeNr + sitze - 1) % sitze;

function starteRunde(p: Partie): Partie {
  const rng = gabeRng(p.seed, p.seedHex, p.rundeNr);
  return { ...p, runde: neueRunde(p.sitze, geberVon(p.sitze, p.rundeNr), rng), pause: false, weiter: [] };
}

const alleSitze = (p: Partie): number[] => Array.from({ length: p.sitze }, (_, s) => s);

/** Menschen, die in der Abrechnung „Weiter“ tippen dürfen. */
export function pauseSitze(p: Partie): number[] {
  return alleSitze(p).filter((s) => !p.botSitze.includes(s) && !p.verlassen.includes(s));
}

export function beendePause(p: Partie): Partie {
  if (!p.pause) return p;
  if (p.rundeNr + 1 >= p.runden) return { ...p, pause: false, weiter: [], fertig: true };
  return starteRunde({ ...p, rundeNr: p.rundeNr + 1 });
}

export function partieAktionen(p: Partie, sitz: number): Aktion[] {
  if (p.fertig || !p.runde) return [];
  if (p.pause) return pauseSitze(p).includes(sitz) && !p.weiter.includes(sitz) ? [{ type: 'weiter' }] : [];
  return rundenAktionen(p.runde, sitz, p.regeln);
}

export function amZug(p: Partie): number | null {
  if (p.fertig || p.pause || !p.runde || p.runde.phase === 'ende') return null;
  return p.runde.amZug;
}

export function handeln(p: Partie, sitz: number, aktion: Aktion): Partie {
  if (p.fertig) throw new Regelverstoss('Die Partie ist vorbei');
  if (!aktion || typeof aktion !== 'object') throw new Regelverstoss('Keine Aktion');
  if (aktion.type === 'weiter') {
    if (!p.pause) throw new Regelverstoss('Keine Abrechnung offen');
    if (!pauseSitze(p).includes(sitz) || p.weiter.includes(sitz)) return p;
    const weiter = [...p.weiter, sitz];
    const offen = pauseSitze(p).filter((s) => !weiter.includes(s));
    return offen.length === 0 ? beendePause({ ...p, weiter }) : { ...p, weiter };
  }
  if (p.pause || !p.runde) throw new Regelverstoss('Gerade wird nicht gespielt');
  const runde = rundeHandeln(p.runde, sitz, aktion, p);
  if (runde.phase !== 'ende') return { ...p, runde };
  const e = runde.ergebnis!;
  const punkte = p.punkte.map((pk, s) => pk + (e.strafe[s] ?? 0));
  return { ...p, runde, punkte, verlauf: [...p.verlauf, e], pause: true, weiter: [] };
}

export function verlasse(p: Partie, sitz: number): Partie {
  if (p.verlassen.includes(sitz)) return p;
  const next = { ...p, verlassen: [...p.verlassen, sitz] };
  if (!next.pause) return next;
  const offen = pauseSitze(next).filter((s) => !next.weiter.includes(s));
  return offen.length === 0 ? beendePause(next) : next;
}

/** Platz nach Strafpunkten: wenigste zuerst, Gleichstand teilt den Platz. */
export function plaetze(p: Partie): number[] {
  return p.punkte.map((pk) => 1 + p.punkte.filter((x) => x < pk).length);
}
