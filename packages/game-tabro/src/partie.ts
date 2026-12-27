/**
 * Der Spielablauf von Tabro.
 *
 * Zwei Teams, reihum erklärt einer seinem Team Begriffe, ohne die fünf
 * verbotenen Wörter zu sagen. Das andere Team sieht dieselbe Karte und summt,
 * wenn doch eins fällt. Gesprochen wird im echten Leben (oder am Telefon) —
 * das Modul hält nur Karten, Uhr, Reihenfolge und Punkte.
 *
 *   aufstellung → bereit → erklaeren → bereit → … → ende
 *
 * Eine Runde heißt: Beide Teams haben einmal erklärt.
 *
 * Bots können weder erklären noch raten noch zuhören. Sie füllen deshalb nur
 * Plätze (dasselbe Muster wie „Wellenlänge" in der Partykiste, wo nur
 * Menschen Hinweise geben): Sie kommen nie als Erklärer dran und summen nie.
 * Ein Team ohne einen einzigen Menschen setzt aus.
 */

import { KARTEN, type TabroKarte } from './karten.js';
import { WEITER_FREI, type KartenArt, type TabroAktion, type Team } from './regeln.js';
import { baueZufall, ganzzahl, gemischt } from './zufall.js';

export interface GespielteKarte {
  readonly begriff: string;
  /** `offen`: lag noch auf dem Tisch, als die Zeit um war. */
  readonly art: KartenArt | 'offen';
  readonly wert: number;
}

/** Ein beendeter Zug: Wer hat erklärt, was kam dabei heraus. */
export interface ZugErgebnis {
  readonly runde: number;
  readonly team: Team;
  readonly erklaerer: number;
  readonly punkte: number;
  readonly karten: readonly GespielteKarte[];
}

export type TabroPhase = 'aufstellung' | 'bereit' | 'erklaeren' | 'ende';

export interface TabroPartie {
  readonly saat: string;
  readonly sitze: number;
  readonly runden: number;
  readonly botSitze: readonly number[];
  readonly ausgestiegen: readonly number[];
  readonly teams: readonly Team[];
  /** Wie oft neu gemischt wurde — geht in die Saat ein, sonst käme immer dieselbe Aufteilung. */
  readonly mischungen: number;
  readonly phase: TabroPhase;
  readonly runde: number;
  /** Fängt mit 1 an und zählt jeden Zug; trennt zwei Uhren hintereinander. */
  readonly zug: number;
  readonly startTeam: Team;
  readonly amTeam: Team;
  readonly erklaerer: number | null;
  /** Wer in seinem Team zuletzt dran war — von dort geht es reihum weiter. */
  readonly zuletzt: readonly [number, number];
  /** Wer in diesem Zug schon verzichtet oder die Frist verpasst hat. */
  readonly ausgelassen: readonly number[];
  /** Die Reihenfolge der Karten, als Stellen in `KARTEN`. Nie in einer Sicht. */
  readonly stapel: readonly number[];
  /** Laufende Nummer der offenen Karte über die ganze Partie. */
  readonly karteNr: number;
  readonly weiterBenutzt: number;
  readonly zugKarten: readonly GespielteKarte[];
  readonly verlauf: readonly ZugErgebnis[];
}

export function erzeugePartie(o: {
  saat: string;
  sitze: number;
  runden: number;
  botSitze: readonly number[];
  /** Feste Aufteilung statt Auslosen (Spiel an einem Handy: dort sitzen die Teams schon zusammen). */
  teams?: readonly Team[];
}): TabroPartie {
  const startTeam: Team = ganzzahl(baueZufall(`${o.saat}|start`), 2) === 0 ? 0 : 1;
  return {
    saat: o.saat,
    sitze: o.sitze,
    runden: o.runden,
    botSitze: o.botSitze,
    ausgestiegen: [],
    teams: o.teams ?? teile(o.saat, 0, o.sitze, o.botSitze),
    mischungen: 0,
    phase: 'aufstellung',
    runde: 1,
    zug: 0,
    startTeam,
    amTeam: startTeam,
    erklaerer: null,
    zuletzt: [-1, -1],
    ausgelassen: [],
    stapel: gemischt(KARTEN.map((_, i) => i), baueZufall(`${o.saat}|karten`)),
    karteNr: 0,
    weiterBenutzt: 0,
    zugKarten: [],
    verlauf: [],
  };
}

/**
 * Zwei Teams auslosen: erst die Menschen abwechselnd, dann die Bots in die
 * Lücken. Andersherum säßen bei vier Leuten und vier Bots schnell drei
 * Menschen in einem Team und einer allein im anderen.
 */
function teile(saat: string, mischung: number, sitze: number, bots: readonly number[]): Team[] {
  const alle = Array.from({ length: sitze }, (_, s) => s);
  const los = baueZufall(`${saat}|teams|${mischung}`);
  const menschen = gemischt(alle.filter((s) => !bots.includes(s)), los);
  const reihe = [...menschen, ...gemischt(alle.filter((s) => bots.includes(s)), los)];
  const teams: Team[] = new Array<Team>(sitze).fill(0);
  reihe.forEach((s, i) => { teams[s] = i % 2 === 0 ? 0 : 1; });
  return teams;
}

const istMensch = (p: TabroPartie, sitz: number): boolean =>
  sitz >= 0 && sitz < p.sitze && !p.botSitze.includes(sitz) && !p.ausgestiegen.includes(sitz);

/** Die anwesenden Menschen eines Teams, nach Sitz. */
export function menschenIm(p: TabroPartie, team: Team): number[] {
  return p.teams.flatMap((t, s) => (t === team && istMensch(p, s) ? [s] : []));
}

export const gegner = (team: Team): Team => (team === 0 ? 1 : 0);

/** Wer die Teams ordnet und losschickt: der Tischöffner, sonst der nächste Mensch, sonst Sitz 0. */
export function leiter(p: TabroPartie): number {
  for (let s = 0; s < p.sitze; s++) if (istMensch(p, s)) return s;
  return 0;
}

export function karte(p: TabroPartie): TabroKarte {
  return KARTEN[p.stapel[p.karteNr % p.stapel.length]! % KARTEN.length]!;
}

/** Punkte je Team aus den beendeten Zügen und dem laufenden. */
export function punkte(p: TabroPartie): [number, number] {
  const stand: [number, number] = [0, 0];
  for (const z of p.verlauf) stand[z.team] += z.punkte;
  stand[p.amTeam] += summe(p.zugKarten);
  return stand;
}

const summe = (karten: readonly GespielteKarte[]): number => karten.reduce((n, k) => n + k.wert, 0);

/** Darf dieser Sitz summen? Nur anwesende Menschen aus dem Team, das zuhört. */
export function darfSummen(p: TabroPartie, sitz: number): boolean {
  return p.phase === 'erklaeren' && istMensch(p, sitz) && p.teams[sitz] === gegner(p.amTeam);
}

/** Darf dieser Sitz den Platz `ziel` ins andere Team setzen? Den eigenen jeder, fremde nur der Leiter. */
export function darfWechseln(p: TabroPartie, sitz: number, ziel: number): boolean {
  if (p.phase !== 'aufstellung' || !istMensch(p, sitz)) return false;
  if (!Number.isInteger(ziel) || ziel < 0 || ziel >= p.sitze) return false;
  if (ziel !== sitz && sitz !== leiter(p)) return false;
  // Ein leeres Team gäbe es sonst wirklich: alle nacheinander nach links.
  return p.teams.filter((t) => t === p.teams[ziel]).length > 1;
}

export class RegelVerstoss extends Error {}

function verstoss(was: string): never {
  throw new RegelVerstoss(`tabro: ${was}`);
}

/**
 * Führt eine Aktion aus. Liefert DASSELBE Objekt zurück, wenn sie zu spät
 * kommt (die Karte ist schon weg, der Zug vorbei): Die Plattform verbucht
 * dann nichts und schickt niemandem eine Fehlermeldung.
 */
export function verarbeite(p: TabroPartie, sitz: number, aktion: TabroAktion): TabroPartie {
  switch (aktion?.art) {
    case 'mischen': {
      if (p.phase !== 'aufstellung') return p;
      if (sitz !== leiter(p)) verstoss('nur der Tischöffner mischt');
      const mischungen = p.mischungen + 1;
      const raus = [...p.botSitze, ...p.ausgestiegen];
      return { ...p, mischungen, teams: teile(p.saat, mischungen, p.sitze, raus) };
    }
    case 'wechsel': {
      if (p.phase !== 'aufstellung') return p;
      if (!darfWechseln(p, sitz, aktion.sitz)) verstoss('dieser Platz lässt sich nicht versetzen');
      return { ...p, teams: p.teams.map((t, s) => (s === aktion.sitz ? gegner(t) : t)) };
    }
    case 'los':
      if (p.phase === 'aufstellung') {
        if (sitz !== leiter(p)) verstoss('nur der Tischöffner legt los');
        return naechsterZug({ ...p, zug: 1 });
      }
      if (p.phase !== 'bereit') return p;
      if (sitz !== p.erklaerer) verstoss('nur der Erklärer startet seinen Zug');
      return { ...p, phase: 'erklaeren', weiterBenutzt: 0, zugKarten: [] };
    case 'auslassen':
      if (p.phase !== 'bereit') return p;
      if (sitz !== p.erklaerer) verstoss('nur der Erklärer gibt seinen Zug ab');
      return lasseAus(p);
    case 'erraten':
    case 'weiter':
    case 'verboten': {
      if (p.phase !== 'erklaeren' || aktion.karte !== p.karteNr) return p;
      if (aktion.art === 'verboten' ? !darfSummen(p, sitz) : sitz !== p.erklaerer) {
        verstoss('das darf dieser Platz gerade nicht');
      }
      return lege(p, aktion.art);
    }
    default:
      return verstoss('unbekannte Aktion');
  }
}

/** Was eine Karte zählt. Die einzige Stelle mit den Punkten; `weiterVorher` ist die Zahl der „Weiter" davor im selben Zug. */
function wert(art: GespielteKarte['art'], weiterVorher: number): number {
  if (art === 'erraten') return 1;
  return art === 'verboten' || (art === 'weiter' && weiterVorher >= WEITER_FREI) ? -1 : 0;
}

/** Die offene Karte abrechnen und die nächste aufdecken. */
function lege(p: TabroPartie, art: KartenArt): TabroPartie {
  return {
    ...p,
    zugKarten: [...p.zugKarten, { begriff: karte(p).begriff, art, wert: wert(art, p.weiterBenutzt) }],
    weiterBenutzt: p.weiterBenutzt + (art === 'weiter' ? 1 : 0),
    karteNr: p.karteNr + 1,
  };
}

/** Die Minute ist um (oder der Erklärer weg): Zug abschließen, der Nächste ist dran. */
export function beendeZug(p: TabroPartie): TabroPartie {
  if (p.phase !== 'erklaeren' || p.erklaerer === null) return p;
  const karten: GespielteKarte[] = [...p.zugKarten, { begriff: karte(p).begriff, art: 'offen', wert: 0 }];
  const ergebnis: ZugErgebnis = {
    runde: p.runde, team: p.amTeam, erklaerer: p.erklaerer, punkte: summe(karten), karten,
  };
  const zuletzt: [number, number] = [...p.zuletzt];
  zuletzt[p.amTeam] = p.erklaerer;
  return weiterMitAnderem({
    ...p, verlauf: [...p.verlauf, ergebnis], zugKarten: [], karteNr: p.karteNr + 1, zuletzt,
  });
}

/** Der Erklärer gibt ab oder hat die Frist verpasst: Der Nächste aus seinem Team springt ein. */
export function lasseAus(p: TabroPartie): TabroPartie {
  if (p.phase !== 'bereit' || p.erklaerer === null) return p;
  return naechsterZug({ ...p, ausgelassen: [...p.ausgelassen, p.erklaerer] });
}

/** Das andere Team ist dran; hat es in dieser Runde schon erklärt, beginnt die nächste. */
function weiterMitAnderem(p: TabroPartie): TabroPartie {
  const amTeam = gegner(p.amTeam);
  return naechsterZug({
    ...p, amTeam, zug: p.zug + 1, ausgelassen: [], runde: p.runde + (amTeam === p.startTeam ? 1 : 0),
  });
}

/** Einen Erklärer für `amTeam` suchen. Findet sich keiner, setzt das Team aus. */
function naechsterZug(p: TabroPartie): TabroPartie {
  const fertig = (): TabroPartie => ({ ...p, phase: 'ende', erklaerer: null, runde: Math.min(p.runde, p.runden) });
  if (p.runde > p.runden) return fertig();
  // Kein Mensch mehr da: nichts zu erklären, sonst liefe die Partie Runde um Runde leer.
  if (menschenIm(p, 0).length + menschenIm(p, 1).length === 0) return fertig();
  const offen = menschenIm(p, p.amTeam).filter((s) => !p.ausgelassen.includes(s));
  if (offen.length === 0) return weiterMitAnderem(p);
  const erklaerer = offen.find((s) => s > p.zuletzt[p.amTeam]) ?? offen[0]!;
  return { ...p, phase: 'bereit', erklaerer };
}

export function steigeAus(p: TabroPartie, sitz: number): TabroPartie {
  if (p.ausgestiegen.includes(sitz)) return p;
  const ohne = { ...p, ausgestiegen: [...p.ausgestiegen, sitz] };
  if (sitz !== p.erklaerer) return ohne;
  if (p.phase === 'erklaeren') return beendeZug(ohne);
  return p.phase === 'bereit' ? naechsterZug(ohne) : ohne;
}

/**
 * Das Siegerteam — null bei Gleichstand und wenn nur ein Team erklärt hat.
 * Ohne die zweite Bedingung gewönne, wer allein gegen Bots sitzt und „Erraten"
 * durchtippt, jede Partie samt Cup-Pokalen.
 */
export function siegerTeam(p: TabroPartie): Team | null {
  if (!p.verlauf.some((z) => z.team === 0) || !p.verlauf.some((z) => z.team === 1)) return null;
  const [a, b] = punkte(p);
  return a === b ? null : a > b ? 0 : 1;
}

/**
 * Einen Fehltipp im zuletzt beendeten Zug richtigstellen. Nur für das Spiel an
 * einem Handy: Am Tisch mit eigenen Handys gibt es dafür keine Aktion, dort
 * änderte sonst einer allein den Punktestand aller. Gerechnet wird der ganze
 * Zug neu, denn ein „Weiter" mehr oder weniger verschiebt, welches etwas kostet.
 */
export function korrigiere(p: TabroPartie, stelle: number, art: GespielteKarte['art']): TabroPartie {
  const zug = p.verlauf.at(-1);
  if (!zug || (p.phase !== 'bereit' && p.phase !== 'ende') || !zug.karten[stelle]) return p;
  // „Zeit um" gibt es nur für die Karte, die am Schluss noch dalag.
  if (art === 'offen' && stelle !== zug.karten.length - 1) return p;
  let weiter = 0;
  const karten = zug.karten.map((k, i): GespielteKarte => {
    const neu = i === stelle ? art : k.art;
    return { begriff: k.begriff, art: neu, wert: wert(neu, neu === 'weiter' ? weiter++ : weiter) };
  });
  return { ...p, verlauf: [...p.verlauf.slice(0, -1), { ...zug, karten, punkte: summe(karten) }] };
}

/** Dieselben Teams noch einmal: Das andere Team fängt an, und zuerst kommen die Karten, die noch niemand gesehen hat. */
export function revanche(p: TabroPartie, saat: string): TabroPartie {
  const startTeam = gegner(p.startTeam);
  const ab = p.karteNr % p.stapel.length;
  return {
    ...erzeugePartie({ saat, sitze: p.sitze, runden: p.runden, botSitze: p.botSitze, teams: p.teams }),
    startTeam,
    amTeam: startTeam,
    stapel: [...p.stapel.slice(ab), ...p.stapel.slice(0, ab)],
  };
}
