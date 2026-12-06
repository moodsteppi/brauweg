/**
 * Ablauf einer Mau-Mau-Partie.
 *
 * Grundregeln (Tom, 05.12.2026: „Mau vorbereiten“): 32 Karten, zwei bis fünf
 * Personen. Gelegt wird, was in Farbe oder Wert zur obersten Karte passt. Wer
 * nicht legen kann oder will, zieht eine Karte. Wer zuerst keine Karte mehr
 * hat, gewinnt die Runde; alle anderen schreiben ihre Reste als Strafpunkte
 * auf (`strafwert`). Vorn liegt am Ende, wer die wenigsten hat.
 *
 * Hausregeln gibt es fast so viele wie Familien (docs/SPIELE-IDEEN.md). Tom
 * wollte sie einzeln einstellbar haben („Zusehen, dass man alles individuell
 * einstellen kann“), deshalb steht jede im Regelsatz (`Regeln`) mit einer
 * Vorgabe, die die verbreitetste Spielweise ist. Was eine Regel bewirkt,
 * steht an ihrem Feld; der Tisch liest den Regelsatz aus der Sicht und zeigt
 * ihn im Regelwerk.
 *
 * Die offene Startkarte wirkt nie (kein Ziehen, Aussetzen, Wunsch). Gewählt
 * wird trotzdem bevorzugt eine gewöhnliche Karte, damit es nicht so aussieht,
 * als hätte die erste Person eine Sieben überhört.
 */

import { BLATT, type Farbe, FARBEN, type Karte, gabeRng, karteZu, mische, strafwert } from './karten.js';

export const MIN_SITZE = 2;
export const MAX_SITZE = 5;
export const MIN_HANDKARTEN = 3;
export const MAX_HANDKARTEN = 7;

export interface Regeln {
  /** Karten auf die Hand zu Beginn jeder Runde (3 bis 7). */
  readonly startKarten: number;
  /** Nach dem Ziehen darf man die gezogene Karte sofort legen. Aus: Der Zug ist vorbei. */
  readonly nachZiehenLegen: boolean;
  /** Sieben: Die nächste Person zieht zwei Karten. */
  readonly siebenZiehen: boolean;
  /** Sieben auf Sieben gibt die Strafe weiter und erhöht sie um zwei. */
  readonly siebenStapeln: boolean;
  /** Acht: Die nächste Person setzt aus. */
  readonly achtAussetzen: boolean;
  /** Acht auf Acht gibt das Aussetzen an die übernächste Person weiter. */
  readonly achtKontern: boolean;
  /** Bube: passt auf alles und wünscht eine Farbe. Aus: ein gewöhnlicher Bube. */
  readonly bubeWuenschen: boolean;
  /** Ein wünschender Bube darf auch auf einen Buben gelegt werden. */
  readonly bubeAufBube: boolean;
  /** Neun: Die Spielrichtung dreht sich. */
  readonly neunRichtung: boolean;
  /** Ass: Wer es legt, ist gleich noch einmal dran. */
  readonly assNochmal: boolean;
  /**
   * „Mau“ vor der letzten Karte und „Mau-Mau“ beim Ausgehen muss man sagen.
   * Wer es vergisst, zieht eine Strafkarte (beim Ausgehen ist die Runde dann
   * nicht vorbei). Aus: Der Tisch ruft es selbst.
   */
  readonly mauPflicht: boolean;
  /** Ab so vielen Strafpunkten endet die Partie nach der Runde; 0 heißt: nur die Rundenzahl zählt. */
  readonly bisPunkte: number;
}

export const STANDARD_REGELN: Regeln = {
  startKarten: 5,
  nachZiehenLegen: true,
  siebenZiehen: true,
  siebenStapeln: true,
  achtAussetzen: true,
  achtKontern: false,
  bubeWuenschen: true,
  bubeAufBube: false,
  neunRichtung: false,
  assNochmal: false,
  mauPflicht: false,
  bisPunkte: 0,
};

/** Ein Regelsatz aus einer älteren Fassung bekommt die fehlenden Felder aus der Vorgabe. */
export const vollstaendig = (regeln: Partial<Regeln> | null | undefined): Regeln => ({ ...STANDARD_REGELN, ...(regeln ?? {}) });

export type Phase = 'spiel' | 'ende';

/** Was zuletzt passiert ist — für die Anzeige am Tisch. */
export type LetzterZug =
  | {
      readonly sitz: number;
      readonly art: 'karte';
      readonly karte: number;
      readonly wunsch: Farbe | null;
      /** „Mau“ oder „Mau-Mau“ vergessen: eine Strafkarte gezogen. */
      readonly strafkarte: boolean;
    }
  | { readonly sitz: number; readonly art: 'ziehen'; readonly anzahl: number }
  | { readonly sitz: number; readonly art: 'passen' }
  | { readonly sitz: number; readonly art: 'aussetzen' };

export interface RundenErgebnis {
  /** 1-basiert, für die Anzeige. */
  readonly runde: number;
  /** Wer zuerst keine Karte mehr hatte (oder, wenn die Runde festlief, wer am wenigsten hielt). */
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
  /** Eine Acht liegt, und wer dran ist, muss aussetzen oder mit einer Acht kontern. */
  readonly aussetzen: boolean;
  /** 1 im Uhrzeigersinn, -1 nach einer Neun dagegen. */
  readonly richtung: 1 | -1;
  readonly amZug: number;
  /** Die gerade gezogene Karte, die man noch legen darf. */
  readonly gezogen: number | null;
  /** Wie oft in dieser Runde schon gemischt wurde (Zufall fürs Mischen). */
  readonly gemischt: number;
  /** Züge in Folge ohne gelegte und ohne gezogene Karte — Schutz vor dem Festlaufen. */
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
  | { readonly type: 'karte'; readonly karte: number; readonly wunsch?: Farbe; readonly mau?: true }
  | { readonly type: 'ziehen' }
  | { readonly type: 'passen' }
  | { readonly type: 'aussetzen' }
  | { readonly type: 'weiter' };

export class Regelverstoss extends Error {}

const istSonderkarte = (k: Karte): boolean => ['7', '8', '9', 'J', 'A'].includes(k.rank);

// -- Runde ---------------------------------------------------------------------

export function neueRunde(sitze: number, geber: number, rng: () => number, startKarten = STANDARD_REGELN.startKarten): Runde {
  const g = mische(BLATT.map((k) => k.id), rng);
  const haende = Array.from({ length: sitze }, (_, s) => g.slice(s * startKarten, (s + 1) * startKarten));
  const rest = g.slice(sitze * startKarten);
  // Startkarte: die erste, die keine Sonderkarte ist. Die übersprungenen
  // bleiben in ihrer Reihenfolge im Stapel.
  const i = Math.max(0, rest.findIndex((id) => !istSonderkarte(karteZu(id))));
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
    aussetzen: false,
    richtung: 1,
    amZug: (geber + 1) % sitze,
    gezogen: null,
    gemischt: 0,
    stillstand: 0,
    letzterZug: null,
    ergebnis: null,
  };
}

export const oben = (r: Runde): Karte => karteZu(r.ablage[r.ablage.length - 1]!);

/** Passt die Karte auf den Ablagestapel (ohne offene Strafe)? */
export function passt(r: Runde, id: number, regeln: Regeln): boolean {
  const k = karteZu(id);
  const o = oben(r);
  if (k.rank === 'J' && regeln.bubeWuenschen) return o.rank !== 'J' || regeln.bubeAufBube;
  if (r.wunsch) return k.suit === r.wunsch;
  return k.suit === o.suit || k.rank === o.rank;
}

/** Muss beim Legen dieser Karte „Mau“ bzw. „Mau-Mau“ gesagt werden? */
const mauFaellig = (r: Runde, sitz: number, regeln: Regeln): boolean =>
  regeln.mauPflicht && r.haende[sitz]!.length <= 2;

/**
 * Karten-Aktionen für eine Karte: Ein wünschender Bube gibt es viermal, je
 * Wunschfarbe. Ist „Mau“ fällig, gibt es jede Aktion mit und ohne Ansage —
 * Vergessen ist erlaubt und kostet eine Strafkarte.
 */
function legeAktionen(id: number, mau: boolean, regeln: Regeln): Aktion[] {
  const grund: Aktion[] =
    karteZu(id).rank === 'J' && regeln.bubeWuenschen
      ? FARBEN.map((wunsch) => ({ type: 'karte', karte: id, wunsch }))
      : [{ type: 'karte', karte: id }];
  return mau ? grund.flatMap((a) => [{ ...a, mau: true } as Aktion, a]) : grund;
}

/** Karten-Ids, die der Sitz gerade legen darf. */
export function legbareKarten(r: Runde, sitz: number, regeln: Regeln): number[] {
  if (r.phase !== 'spiel' || r.amZug !== sitz) return [];
  const hand = r.haende[sitz]!;
  if (r.ziehen > 0) return regeln.siebenStapeln ? hand.filter((id) => karteZu(id).rank === '7') : [];
  if (r.aussetzen) return regeln.achtKontern ? hand.filter((id) => karteZu(id).rank === '8') : [];
  if (r.gezogen !== null) return passt(r, r.gezogen, regeln) ? [r.gezogen] : [];
  return hand.filter((id) => passt(r, id, regeln));
}

export function rundenAktionen(r: Runde, sitz: number, regeln: Regeln): Aktion[] {
  if (r.phase !== 'spiel' || r.amZug !== sitz) return [];
  const mau = mauFaellig(r, sitz, regeln);
  const legen = legbareKarten(r, sitz, regeln).flatMap((id) => legeAktionen(id, mau, regeln));
  if (r.aussetzen) return [...legen, { type: 'aussetzen' }];
  if (r.gezogen !== null) return [...legen, { type: 'passen' }];
  return [...legen, { type: 'ziehen' }];
}

const naechster = (sitze: number, sitz: number, richtung: 1 | -1, schritte = 1): number =>
  (((sitz + richtung * schritte) % sitze) + sitze) % sitze;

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
    ergebnis: { runde: rundeNr + 1, gewinner: sieger, strafe: strafeFinal, reste: r.haende.map((h) => [...h]) },
  };
}

function legeKarte(r: Runde, sitz: number, aktion: Extract<Aktion, { type: 'karte' }>, p: Partie): Runde {
  const { regeln, sitze: n } = p;
  const id = aktion.karte;
  if (!legbareKarten(r, sitz, regeln).includes(id)) throw new Regelverstoss('Karte passt nicht');
  const k = karteZu(id);
  const wuenscht = k.rank === 'J' && regeln.bubeWuenschen;
  if (wuenscht && (!aktion.wunsch || !FARBEN.includes(aktion.wunsch))) throw new Regelverstoss('Bube braucht einen Wunsch');
  const mauFehlt = mauFaellig(r, sitz, regeln) && aktion.mau !== true;

  const hand = r.haende[sitz]!.filter((x) => x !== id);
  let next: Runde = {
    ...r,
    haende: r.haende.map((h, s) => (s === sitz ? hand : h)),
    ablage: [...r.ablage, id],
    wunsch: wuenscht ? aktion.wunsch! : null,
    gezogen: null,
    stillstand: 0,
    letzterZug: { sitz, art: 'karte', karte: id, wunsch: wuenscht ? aktion.wunsch! : null, strafkarte: mauFehlt },
  };
  // Vergessenes „Mau“/„Mau-Mau“: eine Strafkarte — beim Ausgehen ist die Runde dann nicht vorbei.
  if (mauFehlt) next = ziehe(next, sitz, 1, p).runde;
  if (next.haende[sitz]!.length === 0) return beende(next, sitz, p.rundeNr);

  const weiter = (schritte = 1): number => naechster(n, sitz, next.richtung, schritte);
  if (k.rank === '7' && regeln.siebenZiehen) return { ...next, ziehen: r.ziehen + 2, amZug: weiter() };
  if (k.rank === '8' && regeln.achtAussetzen) {
    // Mit Kontern entscheidet die nächste Person selbst; sonst setzt sie gleich aus.
    // Zu zweit trifft die Acht den Gegner, und man ist selbst gleich wieder dran.
    return regeln.achtKontern ? { ...next, aussetzen: true, amZug: weiter() } : { ...next, aussetzen: false, amZug: weiter(2) };
  }
  if (k.rank === '9' && regeln.neunRichtung) {
    const richtung = (next.richtung * -1) as 1 | -1;
    return { ...next, richtung, amZug: naechster(n, sitz, richtung) };
  }
  if (k.rank === 'A' && regeln.assNochmal) return { ...next, amZug: sitz };
  return { ...next, amZug: weiter() };
}

export function rundeHandeln(r: Runde, sitz: number, aktion: Aktion, p: Partie): Runde {
  if (r.phase !== 'spiel' || sitz !== r.amZug) throw new Regelverstoss('Nicht am Zug');
  const n = p.sitze;
  const weiter = (): number => naechster(n, sitz, r.richtung);

  if (aktion.type === 'karte') return legeKarte(r, sitz, aktion, p);

  if (aktion.type === 'aussetzen') {
    if (!r.aussetzen) throw new Regelverstoss('Keine Acht offen');
    return { ...r, aussetzen: false, amZug: weiter(), letzterZug: { sitz, art: 'aussetzen' } };
  }

  if (aktion.type === 'ziehen') {
    if (r.gezogen !== null || r.aussetzen) throw new Regelverstoss('Ziehen geht gerade nicht');
    if (r.ziehen > 0) {
      const { runde, gezogen } = ziehe(r, sitz, r.ziehen, p);
      return {
        ...runde,
        ziehen: 0,
        amZug: weiter(),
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
      const next = { ...runde, amZug: weiter(), stillstand, letzterZug };
      return stillstand >= 2 * n ? beende(next, null, p.rundeNr) : next;
    }
    // Ohne „sofort legen“ oder wenn die Karte nicht passt, ist gleich die nächste Person dran.
    if (!p.regeln.nachZiehenLegen || !passt(runde, karte, p.regeln)) {
      return { ...runde, amZug: weiter(), stillstand: 0, letzterZug };
    }
    return { ...runde, gezogen: karte, stillstand: 0, letzterZug };
  }

  if (aktion.type === 'passen') {
    if (r.gezogen === null) throw new Regelverstoss('Erst ziehen');
    return { ...r, gezogen: null, amZug: weiter(), letzterZug: { sitz, art: 'passen' } };
  }

  throw new Regelverstoss('Unbekannte Aktion');
}

// -- Partie --------------------------------------------------------------------

export function erstellePartie(
  regeln: Partial<Regeln>,
  sitze: number,
  runden: number,
  seed: number,
  seedHex: string | null,
  botSitze: readonly number[],
): Partie {
  const p: Partie = {
    regeln: vollstaendig(regeln),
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
  return { ...p, runde: neueRunde(p.sitze, geberVon(p.sitze, p.rundeNr), rng, p.regeln.startKarten), pause: false, weiter: [] };
}

const alleSitze = (p: Partie): number[] => Array.from({ length: p.sitze }, (_, s) => s);

/** Menschen, die in der Abrechnung „Weiter“ tippen dürfen. */
export function pauseSitze(p: Partie): number[] {
  return alleSitze(p).filter((s) => !p.botSitze.includes(s) && !p.verlassen.includes(s));
}

/** Ist die Partie nach dieser Runde vorbei — Rundenzahl erreicht oder die Punktegrenze? */
export function letzteRunde(p: Partie): boolean {
  if (p.rundeNr + 1 >= p.runden) return true;
  return p.regeln.bisPunkte > 0 && Math.max(...p.punkte) >= p.regeln.bisPunkte;
}

export function beendePause(p: Partie): Partie {
  if (!p.pause) return p;
  if (letzteRunde(p)) return { ...p, pause: false, weiter: [], fertig: true };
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
    // Ein spätes „Weiter“ (die Runde läuft schon) ist kein Fehler — zwei tippen fast gleichzeitig.
    if (!p.pause) return p;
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
