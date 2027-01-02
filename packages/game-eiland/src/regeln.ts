/**
 * Regelsatz von Eiland.
 *
 * Was hier NICHT hineingehoert: Einsatz, Topf, Preise (game-api, Grundsatz 4).
 *
 * Den Nebel gibt es seit dem 06.12.2026 nicht mehr (docs/EILAND-UEBERARBEITUNG-
 * 2026-12-06.md, E1) — mit ihm gingen `sichtweite` und die Grautoene. Ein
 * gespeicherter Regelsatz, der `sichtweite` noch traegt, wird nicht
 * abgewiesen; das Feld wird schlicht nicht mehr gelesen.
 */

/** Laengste Rundenfrist, die ein Regelsatz setzen darf (`rundenMs`). */
export const RUNDENFRIST_HOECHST_MS = 300_000;

export interface EilandRegeln {
  readonly spalten: number;
  readonly zeilen: number;
  /**
   * Seen auf der ganzen Karte.
   *
   * Bis zum 06.12.2026 hiess das "je Kartenhaelfte", weil die Karte
   * punktsymmetrisch gebaut wurde. Seitdem wird sie frei gewuerfelt
   * (karte.ts), und die Zahl gilt fuer die ganze Karte; die Vorgabe ist von 2
   * auf 4 gestiegen, damit die Dichte dieselbe bleibt. Ein alter Regelsatz mit
   * 2 bekommt eben eine Karte mit zwei Seen — weniger Hindernis, kein Fehler.
   */
  readonly seen: number;
  /**
   * Berge auf der ganzen Karte. Einzelne Felder, keine Ketten: Sie sollen den
   * Weg verengen, nicht die Karte zerschneiden.
   */
  readonly berge: number;
  /**
   * Flussketten auf der Karte (seit dem 06.12.2026, E5). Optional, weil ein
   * Regelsatz von vorher sie nicht kennt — dann gibt es keine Fluesse, und
   * die Karte ist dieselbe wie gewohnt.
   *
   * Ein Fluss ist begehbar, kostet aber das Doppelte. Er verengt also nicht
   * den Weg wie ein Berg, sondern verteuert ihn — und die Fairnesspruefung
   * (fairness.ts) rechnet genau das mit.
   */
  readonly fluesse?: number;
  /** So viele Ornamente sollen auf der Karte liegen; eingesammelte ruecken nach. */
  readonly ornamente: number;
  /**
   * Obergrenze fuer Felder je Runde.
   *
   * Ohne sie waechst das Kontingent mit jedem Ornament weiter, und weil
   * Ornamente nachruecken, ist es nach oben offen: Wer die ersten fuenf
   * einsammelt, nimmt danach die halbe Karte in einer Runde und die Partie
   * ist entschieden, bevor der Gegner sein Gebiet gesehen hat. Sechs laesst
   * fuenf Ornamente voll wirken und deckelt erst danach.
   */
  readonly kontingentMax: number;
  /**
   * Spielart. Seit dem 06.12.2026 gibt es nur noch eine: `klar`, die offene
   * Karte.
   *
   * Das Feld bleibt trotzdem, weil die Plattform es verlangt: Eine Spielart
   * (`GameMeta.spielarten`) traegt ihre Kennung als `config.variante`, die
   * Tischliste haengt sie an (tables/service.ts), und die Suchschlange fuehrt
   * je `variante` einen Topf. Ein Spiel ohne `variante` fiele dort in den
   * Topf ohne Spielart, und eine alte App mit Spielartauswahl fuende ihren
   * Tisch nicht mehr.
   */
  readonly variante: EilandVariante;
  /**
   * Wie lange eine Runde hoechstens dauert. Danach gilt der Zettel jedes noch
   * offenen Sitzes als abgegeben — leer, wenn nichts angetippt war — und die
   * Runde wird aufgeloest (`fristAbgelaufen` in partie.ts).
   *
   * DAS MODUL MISST DIE ZEIT NICHT. Es nennt nur die Dauer; gemessen wird sie
   * von der Plattform, die nach Ablauf `advancePhase` ruft (game-api,
   * Grundsatz 1 und `phaseMs`). Deshalb steht hier eine Dauer und kein
   * Zeitpunkt — einen Zeitpunkt koennte dieses Paket gar nicht bilden.
   *
   * WARUM ES SIE GIBT: Bis zum 07.09.2026 endete eine Runde ausschliesslich,
   * wenn der LETZTE Sitz abgegeben hatte. Einen Deckel gab es nur mittelbar
   * ueber die Zugzeit der Plattform, und die taugt hier so wenig wie bei
   * Tafelrunde: Beide Sitze waehlen gleichzeitig, `currentActor` nennt nur
   * einen offenen — die Zugzeit wird also bei jeder Aktion irgendeines Sitzes
   * neu gestellt und faellt am Botsitz ganz weg. Damit sie nicht vor der
   * Rundenfrist ablaeuft, ist sie laenger (`zugzeitMs` in adapter.ts).
   */
  readonly rundenMs: number;
}

/**
 * Die Spielart: nur noch die offene Karte.
 *
 * Ein Typ aus einem Wort statt eines festen Strings, damit die Stellen, die
 * eine Spielart erwarten (Sicht, Spielarten-Liste), nicht umgebaut werden
 * muessen, falls eines Tages wieder eine dazukommt.
 */
export type EilandVariante = 'klar';

export const VARIANTEN: readonly EilandVariante[] = ['klar'];

/**
 * Spielarten, die ein Regelsatz nennen DARF, ohne abgewiesen zu werden.
 * `nebel` steht hier, weil eine App von vor dem 06.12.2026 sie noch anbietet
 * und in die Suche schickt; ihr Tisch wird offen gespielt (`erstellePartie`
 * schreibt `klar` fest), statt dass der Spieler eine Fehlermeldung sieht.
 */
const ALTE_VARIANTEN: readonly string[] = ['nebel'];

export function istVariante(wert: unknown): wert is EilandVariante {
  return typeof wert === 'string' && (VARIANTEN as readonly string[]).includes(wert);
}

/**
 * 10 x 10, wie besprochen. Zehn Spalten sind am Handy 36 px je Feld — an der
 * Grenze dessen, was ein Daumen trifft, aber die Felder sind hier Ziele fuer
 * einen bedaechtigen Tipp und keine schnelle Folge wie bei Filler.
 */
export const DEFAULT_REGELN: EilandRegeln = {
  spalten: 10,
  zeilen: 10,
  /*
   * Vier Seen, sieben Berge, zwei Fluesse auf der ganzen Karte: dieselbe
   * Hindernisdichte wie vorher mit 2 Seen und 4 Bergen je Haelfte — ein Berg
   * weniger, weil die Fluesse den Weg zusaetzlich verteuern. Die Schwellen in
   * fairness.ts sind an genau diesem Satz gemessen.
   */
  seen: 4,
  berge: 7,
  fluesse: 2,
  ornamente: 4,
  kontingentMax: 6,
  variante: 'klar',
  /*
   * 60 Sekunden je Runde: dieselbe Zahl wie die Zugzeit der Plattform
   * (`turnTimeoutMs`), und aus demselben Gefuehl heraus — ein Zettel sind
   * hoechstens `kontingentMax` bedaechtige Tipps. Kuerzer heisst, jemandem den Zettel wegzunehmen,
   * den er gerade zusammenstellt; sie ist als Deckel gegen den gedacht, der
   * nicht mehr hinsieht, nicht als Zeitdruck.
   */
  rundenMs: 60_000,
};

/**
 * Nur zu zweit.
 *
 * Nicht aus Bequemlichkeit: Die Fairnesspruefung (fairness.ts) und die
 * Hausregel ("gleich weit von beiden Gebieten") sind fuer genau zwei Sitze
 * gebaut. Wer das aufmacht, braucht zuerst eine Antwort darauf, was "gleich
 * weit" bei dreien heisst — und wem ein Feld gehoert, das drei zugleich wollen.
 */
export const SEAT_COUNTS: readonly number[] = [2];

/** Eine Partie ist eine Karte. Es gibt nichts zu rotieren. */
export function rotationSize(): number {
  return 1;
}

export function suggestedRounds(): readonly number[] {
  return [1];
}

export interface RegelProblem {
  readonly path: string;
  readonly messageKey: string;
  readonly severity: 'error' | 'warning';
}

const FELDER = ['spalten', 'zeilen', 'seen', 'berge', 'ornamente', 'kontingentMax'] as const;

/**
 * Prueft den Regelsatz. Nimmt `unknown` entgegen, weil er als JSON von aussen
 * kommt — aus einem Formular oder aus der Datenbank (siehe validateConfig in
 * game-api).
 */
export function pruefeRegeln(config: unknown): RegelProblem[] {
  if (typeof config !== 'object' || config === null) {
    return [{ path: 'config', messageKey: 'ruleset.notAnObject', severity: 'error' }];
  }
  const gegeben = config as Record<string, unknown>;
  const probleme: RegelProblem[] = [];

  for (const feld of FELDER) {
    const wert = gegeben[feld];
    if (wert === undefined) {
      probleme.push({ path: feld, messageKey: 'ruleset.fieldMissing', severity: 'error' });
      continue;
    }
    if (typeof wert !== 'number' || !Number.isInteger(wert)) {
      probleme.push({ path: feld, messageKey: 'ruleset.fieldWrongType', severity: 'error' });
    }
  }
  if (probleme.length > 0) return probleme;

  const regeln = gegeben as unknown as EilandRegeln;
  const { spalten, zeilen, seen, berge, ornamente, kontingentMax } = regeln;

  if (spalten < 6 || spalten > 14) {
    probleme.push({ path: 'spalten', messageKey: 'ruleset.spaltenAusserhalb', severity: 'error' });
  }
  if (zeilen < 6 || zeilen > 14) {
    probleme.push({ path: 'zeilen', messageKey: 'ruleset.zeilenAusserhalb', severity: 'error' });
  }
  /*
   * Bis 12 Seen und 24 Berge: die alten Grenzen je Haelfte, verdoppelt, weil
   * die Zahl seit dem 06.12.2026 fuer die ganze Karte gilt.
   */
  if (seen < 0 || seen > 12) {
    probleme.push({ path: 'seen', messageKey: 'ruleset.seenAusserhalb', severity: 'error' });
  }
  if (berge < 0 || berge > 24) {
    probleme.push({ path: 'berge', messageKey: 'ruleset.bergeAusserhalb', severity: 'error' });
  }
  if (ornamente < 1 || ornamente > 8) {
    probleme.push({ path: 'ornamente', messageKey: 'ruleset.ornamenteAusserhalb', severity: 'error' });
  }
  if (kontingentMax < 1 || kontingentMax > 20) {
    probleme.push({
      path: 'kontingentMax',
      messageKey: 'ruleset.kontingentAusserhalb',
      severity: 'error',
    });
  }

  /*
   * Fluesse sind optional (siehe EilandRegeln.fluesse). Mehr als vier waeren
   * auf 14 × 14 schon ein Netz, in dem jeder Weg doppelt kostet.
   */
  const fluesse = gegeben['fluesse'];
  if (fluesse !== undefined && fluesse !== null) {
    if (typeof fluesse !== 'number' || !Number.isInteger(fluesse)) {
      probleme.push({ path: 'fluesse', messageKey: 'ruleset.fieldWrongType', severity: 'error' });
    } else if (fluesse < 0 || fluesse > 4) {
      probleme.push({ path: 'fluesse', messageKey: 'ruleset.fluesseAusserhalb', severity: 'error' });
    }
  }

  /*
   * Hindernisse duerfen die Karte nicht auffressen: Seen zu hoechstens fuenf
   * Feldern und Berge zusammen hoechstens 30 % der Karte. Darueber findet die
   * Fairnesspruefung kaum noch eine Karte, in der beide genug Land erreichen.
   * Die Vorgabe (4 Seen, 7 Berge) liegt mit 27 von 30 knapp darunter.
   */
  if (seen * 5 + berge > (spalten * zeilen * 3) / 10) {
    probleme.push({ path: 'seen', messageKey: 'ruleset.zuVieleHindernisse', severity: 'error' });
  }

  /*
   * Fehlt die Spielart, ist es ein Tisch aus der ersten Fassung; `nebel`
   * schickt eine App von vor dem 06.12.2026. Beides wird offen gespielt
   * (`erstellePartie` schreibt `klar` fest) — abgewiesen wird nur, was es
   * nie gab.
   */
  const variante = gegeben['variante'];
  if (
    variante !== undefined &&
    variante !== null &&
    !istVariante(variante) &&
    !(typeof variante === 'string' && ALTE_VARIANTEN.includes(variante))
  ) {
    probleme.push({ path: 'variante', messageKey: 'ruleset.varianteUnbekannt', severity: 'error' });
  }

  /*
   * Die Rundenfrist darf fehlen, aus demselben Grund wie die Spielart: Tische
   * und Snapshots von VOR dem 07.09.2026 kennen sie nicht, und ein abgelehnter
   * Regelsatz waere ein Tisch, der nach einem Deploy nicht mehr aufgeht.
   * Ergaenzt wird sie in `mitFrist`. Steht sie da, muss sie stimmen — unter
   * zehn Sekunden waere die Runde vorbei, bevor jemand das zweite Feld
   * antippt, ueber fuenf Minuten ist es kein Deckel mehr.
   */
  const rundenMs = gegeben['rundenMs'];
  if (rundenMs !== undefined && rundenMs !== null) {
    if (typeof rundenMs !== 'number' || !Number.isInteger(rundenMs)) {
      probleme.push({ path: 'rundenMs', messageKey: 'ruleset.fieldWrongType', severity: 'error' });
    } else if (rundenMs < 10_000 || rundenMs > RUNDENFRIST_HOECHST_MS) {
      probleme.push({ path: 'rundenMs', messageKey: 'ruleset.rundenfristAusserhalb', severity: 'error' });
    }
  }

  return probleme;
}

/**
 * Fehlende Rundenfrist aus der Vorgabe ergaenzen.
 *
 * `rundenMs` kam am 07.09.2026 dazu. Ein Regelsatz, der VORHER gespeichert
 * wurde — an einem wartenden Tisch oder in einem Partie-Snapshot —, hat das
 * Feld nicht, und `undefined` waere hier keine harmlose Luecke: `phaseMs`
 * gaebe der Plattform dann `undefined` statt einer Dauer, und die Runde
 * stuende wieder ohne Deckel da. Derselbe Griff wie `mitFrist` in
 * game-tafelrunde.
 */
export function mitFrist(regeln: EilandRegeln): EilandRegeln {
  return regeln.rundenMs === undefined
    ? { ...regeln, rundenMs: DEFAULT_REGELN.rundenMs }
    : regeln;
}
