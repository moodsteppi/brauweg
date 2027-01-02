/**
 * BroweGGames-Cup — der Neujahrscup vom 1. bis 7.1.2027 (Tom, 27.12.2026).
 *
 * Geplant war er als Weihnachtsturnier vom 24. bis 31.12.2026 (Tom,
 * 19.12.2026). Verschoben, weil der Cup zum 24.12. nicht in der Produktion
 * war: Ein Turnier, dessen erste Tage niemand spielen konnte, wäre keins.
 *
 * Reine Regeln ohne Datenbank: Zeitfenster, Boost-Plan, Pokal-Formel. Gebucht
 * wird in `cup-dienst.ts`, gezeigt über `GET /api/cup` (http/cup-routen.ts),
 * der Reiter im Client heißt „Cup" (screens/Cup.tsx).
 *
 * Die Cup-Pokale sind eine EIGENE Währung neben den Trophäen. Trophäen sind
 * nullsummig und können sinken; der Cup soll zum Spielen einladen, deshalb
 * gibt es dort nur Plus (Tom: „nie Minus"). Würde der Cup Trophäen
 * mitbuchen, verschöbe ein Boost-Tag die Dauerrangliste für immer.
 *
 * Gewertet (Tom, 27.12.2026: „Top 3 Spiele pro Tag … aus einem Spiel würden
 * zählen"): Je Konto, Cup-Tag und Spiel zählen die DREI BESTEN Runden
 * (`RUNDEN_JE_SPIEL`); die Zahl der Spiele ist nicht begrenzt. Der Cup-Stand
 * ist die Summe davon über alle Tage und Spiele. Vorher zählte jede Runde,
 * mit halbem Ertrag ab der elften — wer ein Spiel sehr oft spielte, kam
 * trotzdem nach vorn. Gewollt ist Abwechslung, ohne Zehnkampf-Pflicht.
 *
 * Gebucht wird weiter jede Runde; ausgewählt wird erst beim Lesen
 * (`cup-dienst.ts`). Eine schwächere Runde nimmt deshalb nichts weg, sie
 * zählt nur nicht.
 *
 * Gleichstände: Unter gleich hohen Runden zählt die früher gebuchte (dann die
 * kleinere Partie-Kennung) — eine gleich gute neue Runde verdrängt also keine.
 * In der Rangliste teilen sich gleiche Pokale einen Platz („1, 2, 2, 4"),
 * untereinander stehen sie nach Name, dann Kontokennung.
 *
 * Quelle für Platz und Teilnehmer ist dieselbe wie bei den Trophäen:
 * `standings` des Moduls am Partie-Ende (runtime/party.ts). Damit gelten die
 * Sonderfälle aus CLAUDE.md von selbst: BroCooked setzt alle auf Platz 1 —
 * die Gleichstand-Regel unten macht daraus den Mittelwert, ein Miteinander
 * bringt also allen dasselbe und keinem den Siegerwert. Golf und Feldherr
 * melden über die Geräte, enden aber am selben Partie-Ende.
 */

/** Erster gewerteter Tag (Berliner Zeit, ab 0 Uhr). */
export const CUP_START = '2027-01-01';
/** Letzter gewerteter Tag (Berliner Zeit, bis 23:59). */
export const CUP_ENDE = '2027-01-07';
/** Bis einschließlich dieses Tages steht der Reiter mit dem Endstand da. */
export const CUP_SICHTBAR_BIS = '2027-01-11';

export type CupPhase = 'vorher' | 'laeuft' | 'vorbei' | 'aus';

/** Das Berliner Datum als JJJJ-MM-TT — der Tag wechselt um Mitternacht dort, nicht in UTC. */
export function berlinerTag(jetzt: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Berlin',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(jetzt);
}

const DATUM = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Der Cup-Tag „heute".
 *
 * `CUP_HEUTE=2027-01-01` stellt den Tag fest — nach dem Muster von
 * `UMFANG_KALENDER_HEUTE` (kalender.ts). Gesetzt NUR auf staging, damit der
 * Cup dort schon vor dem 1.1. Pokale bucht und man Boosts und Rangliste
 * ausprobieren kann. **Vor jedem Prod-Release muss die Variable weg** — auf
 * einer echten Ausgabe verschöbe sie das Turnier. Ein unbrauchbarer Wert
 * zählt nicht (lieber der echte Tag als ein Fantasietag).
 */
export function cupHeute(jetzt: Date = new Date(), env: NodeJS.ProcessEnv = process.env): string {
  const fest = env.CUP_HEUTE?.trim();
  if (fest && DATUM.test(fest)) return fest;
  return berlinerTag(jetzt);
}

/** Ob der Testschalter wirkt — für die Startzeile im Log und die Anzeige „Probebetrieb". */
export function cupProbe(env: NodeJS.ProcessEnv = process.env): string | null {
  const fest = env.CUP_HEUTE?.trim();
  return fest && DATUM.test(fest) ? fest : null;
}

/** JJJJ-MM-TT lässt sich als Text vergleichen. */
export function cupPhase(tag: string): CupPhase {
  if (tag < CUP_START) return 'vorher';
  if (tag <= CUP_ENDE) return 'laeuft';
  if (tag <= CUP_SICHTBAR_BIS) return 'vorbei';
  return 'aus';
}

/** Die sieben Cup-Tage in Reihenfolge. */
export function cupTage(): string[] {
  const tage: string[] = [];
  for (let d = 1; d <= 7; d++) tage.push(`2027-01-0${d}`);
  return tage;
}

// ---------------------------------------------------------------------------
// Boost-Plan
// ---------------------------------------------------------------------------

export type BoostFaktor = 1.5 | 2;

export interface Boost {
  readonly spiel: string;
  readonly faktor: BoostFaktor;
}

/**
 * Je Tag zwei bis drei geboostete Spiele, abwechselnd ×2 und ×1,5.
 *
 * Fest im Code und für alle Tage im Voraus sichtbar („morgen geboostet"),
 * damit Reels und Hinweise darauf bauen können. Nur Spiele, die in der
 * Produktion während des Cups in App UND Webseite spielbar sind: Türchen 1–23
 * des Dezember-Kalenders (docs/release/2026-12-07-update.md), auf der
 * Produktion gilt der Kalender mit `UMFANG_KALENDER_WEB=an` auch im Web.
 * Draußen bleiben Würfelglanz (nur App), Partykiste (Tür 24 nur auf
 * staging), Kartrennen und BroLegends (in der App „Bald") sowie alles ohne
 * Tisch (Solo-Spiele), weil der Cup am Partie-Ende des Tisches bucht.
 *
 * Im Januar sind alle Türchen offen (`kalenderTag`, kalender.ts).
 *
 * Beim Verschieben auf Januar (27.12.2026) sind die Tage in derselben
 * Reihenfolge geblieben: 24.–30.12. liegt jetzt auf 1.–7.1. Weggefallen ist
 * der achte Tag (Golf, Zauberer, Skat) — er brachte nur Spiele, die an
 * einem anderen Tag schon geboostet sind, so bleibt jedes einmal dran.
 * Am 6.1. steht Zauberer an der Stelle von Poker: Poker gibt es in der App
 * nicht mehr (Tom, 27.12.2026), und ein Boost, den nur die Webseite spielen
 * kann, wäre unfair.
 *
 * Wer den Plan ändert: `cup.test.ts` prüft Länge, Faktoren und Spiele.
 */
export const BOOST_PLAN: Readonly<Record<string, readonly Boost[]>> = {
  '2027-01-01': [
    { spiel: 'doppelkopf', faktor: 2 },
    { spiel: 'wizard', faktor: 1.5 },
    { spiel: 'golf', faktor: 2 },
  ],
  '2027-01-02': [
    { spiel: 'skat', faktor: 1.5 },
    { spiel: 'filler', faktor: 2 },
  ],
  '2027-01-03': [
    { spiel: 'tafelrunde', faktor: 2 },
    { spiel: 'maumau', faktor: 1.5 },
    { spiel: 'brochess', faktor: 2 },
  ],
  '2027-01-04': [
    { spiel: 'cambio', faktor: 1.5 },
    { spiel: 'schwimmen', faktor: 2 },
  ],
  '2027-01-05': [
    { spiel: 'dreckbro', faktor: 2 },
    { spiel: 'bauernskat', faktor: 1.5 },
    { spiel: 'mememory', faktor: 2 },
  ],
  '2027-01-06': [
    { spiel: 'wizard', faktor: 1.5 },
    { spiel: 'kegeln', faktor: 2 },
  ],
  '2027-01-07': [
    { spiel: 'brobluff', faktor: 2 },
    { spiel: 'eiland', faktor: 1.5 },
    { spiel: 'doppelkopf', faktor: 2 },
  ],
};

/** Der Boost eines Spiels an einem Tag; 1 ohne Boost. */
export function boostFaktor(tag: string, spiel: string): number {
  return BOOST_PLAN[tag]?.find((b) => b.spiel === spiel)?.faktor ?? 1;
}

/**
 * Der Plan aus Sicht eines Tages. Vor dem Cup gilt der erste Tag als „heute"
 * der Vorschau, damit der Countdown die Boosts des Starts zeigen kann.
 */
export function boostSicht(heute: string): { tag: string; boosts: readonly Boost[]; heute: boolean }[] {
  return cupTage().map((tag) => ({ tag, boosts: BOOST_PLAN[tag] ?? [], heute: tag === heute }));
}

// ---------------------------------------------------------------------------
// Pokal-Formel
// ---------------------------------------------------------------------------

/**
 * Ausgleich für lange und kurze Spiele: Pokale je Runde mal diesem Faktor.
 *
 * Fest je Spiel und nicht gemessen: Eine gemessene Dauer belohnte Trödeln
 * und Pausen, ein fester Wert ist erklärbar („lange Spiele geben mehr") und
 * prüfbar. Eingestuft nach der üblichen Dauer einer Partie am Tisch:
 * lang 1,5 (Doppelkopf, Skat, Zauberer, Tafelrunde, BroLegends), etwas
 * länger 1,25 (Golf, Easy Poker), normal 1, kurz 0,75, sehr kurz 0,5.
 * Unbekannte Spiele zählen normal.
 */
export const LAENGE: Readonly<Record<string, number>> = {
  doppelkopf: 1.5,
  skat: 1.5,
  wizard: 1.5,
  tafelrunde: 1.5,
  brolegends: 1.5,
  golf: 1.25,
  easypoker: 1.25,
  cambio: 1,
  bauernskat: 1,
  eiland: 1,
  brochess: 1,
  dreckbro: 1,
  partykiste: 1,
  brocooked: 1,
  tabro: 1,
  maumau: 0.75,
  schwimmen: 0.75,
  brobluff: 0.75,
  mememory: 0.75,
  kegeln: 0.75,
  feldherr: 0.75,
  filler: 0.5,
  kart: 0.5,
};

export function laengeFaktor(spiel: string): number {
  return LAENGE[spiel] ?? 1;
}

/** Ein Bot als Gegner zählt halb so viel wie ein Mensch (Tom: „Bots zählen weniger"). */
export const BOT_GEWICHT = 0.5;

/**
 * Ein Gast als Gegner zählt wie ein Bot (21.12.2026). Ein Gastkonto kostet
 * einen Klick: Mit einem zweiten Gerät ließen sich sonst „menschliche"
 * Gegner herstellen, die absichtlich verlieren — Faktor 2 statt 1,25 für
 * jede geschobene Runde. Gebucht wird dem Gast selbst trotzdem voll.
 *
 * Dasselbe gilt für ein Konto mit unbestätigter Adresse
 * (`unbestaetigteWieGaeste` in cup-dienst.ts).
 */
export const GAST_GEWICHT = BOT_GEWICHT;

/**
 * Ein Tisch ohne einen einzigen menschlichen Gegner gibt die Hälfte
 * (21.12.2026). Trophäen zählen Bot-Tische gar nicht (`countsForRanking`);
 * der Cup soll auch allein spielbar bleiben, aber ohne diesen Faktor brachte
 * ein Doppelkopf-Sieg gegen drei Bots an einem Tag mit Boost ×2 38 Pokale — wer abends
 * Bots abspielt, hätte die Rangliste angeführt.
 */
export const OHNE_MENSCHEN = 0.5;

/**
 * Mehr Gegner geben mehr, aber gedeckelt: ein Mensch als Gegner = 1,0,
 * jeder weitere Gegnerwert +0,5, höchstens 3,0. Ohne Deckel brächte eine
 * Partykiste zu zwölft das Elffache einer Schachpartie.
 */
export function gegnerFaktor(gegnerMenschen: number, gegnerBots: number): number {
  const wert = gegnerMenschen + BOT_GEWICHT * gegnerBots;
  return Math.min(3, Math.max(0.5, 0.5 + 0.5 * wert));
}

/** So viele Runden zählen je Konto, Cup-Tag und Spiel — die besten. */
export const RUNDEN_JE_SPIEL = 3;

/** Was aus den Runden EINES Spiels an EINEM Tag in den Stand eingeht. */
export function zaehlendeSumme(pokale: readonly number[]): number {
  return [...pokale]
    .sort((a, b) => b - a)
    .slice(0, RUNDEN_JE_SPIEL)
    .reduce((n, p) => n + p, 0);
}

/**
 * Anteil der Platzierung zwischen 0 (letzter) und 1 (erster).
 *
 * Bei Gleichstand der Mittelwert der Plätze, die die Gruppe belegt — wie bei
 * den Trophäen (`awardForParty`). BroCooked mit allen auf Platz 1 ergibt so
 * für jeden 0,5.
 */
export function platzAnteil(platz: number, plaetze: readonly number[]): number {
  const n = plaetze.length;
  if (n <= 1) return 1;
  const gleich = plaetze.filter((p) => p === platz).length;
  const mittel = platz + (gleich - 1) / 2;
  return Math.min(1, Math.max(0, (n - mittel) / (n - 1)));
}

export interface CupRunde {
  readonly spiel: string;
  /** Platz dieses Sitzes (1 = bester). */
  readonly platz: number;
  /** Alle Plätze der Partie, auch der Bots. */
  readonly plaetze: readonly number[];
  /** Menschliche Gegner mit eigenem Konto (Gäste zählen bei den Bots, siehe GAST_GEWICHT). */
  readonly gegnerMenschen: number;
  /** Bots, Hausspieler und Gäste unter den Gegnern. */
  readonly gegnerBots: number;
  /** Boost des Tages (1, 1,5 oder 2). */
  readonly boost: number;
}

/** Teilnahme 2, dazu bis zu 8 für die Platzierung. */
export const GRUND_TEILNAHME = 2;
export const GRUND_PLATZ = 8;

/**
 * Pokale für eine beendete Runde:
 *
 *   (2 + 8 · Platzanteil) · Gegnerfaktor · Länge · Boost
 *   · (½ ohne menschlichen Gegner), gerundet, mindestens 1.
 *
 * Kein abnehmender Ertrag mehr: Gegen das Farmen wirkt, dass je Spiel und
 * Tag nur die besten Runden zählen (`zaehlendeSumme`).
 */
export function pokaleFuer(r: CupRunde): number {
  const roh =
    (GRUND_TEILNAHME + GRUND_PLATZ * platzAnteil(r.platz, r.plaetze)) *
    gegnerFaktor(r.gegnerMenschen, r.gegnerBots) *
    laengeFaktor(r.spiel) *
    r.boost *
    (r.gegnerMenschen > 0 ? 1 : OHNE_MENSCHEN);
  return Math.max(1, Math.round(roh));
}
