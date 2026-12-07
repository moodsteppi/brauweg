/**
 * Pinguin-Kartrennen online: was der Server von einem Rennen verwahrt.
 *
 * Die Physik fährt auf den Geräten (`packages/client/src/minispiele/kart/`):
 * Jedes Gerät steuert sein eigenes Kart und funkt seinen Stand über das
 * Gateway an die anderen (`kartfunk`, nicht über dieses Modul — ein Stand
 * fünfzehnmal je Sekunde wäre fünfzehn Schnappschüsse in der Datenbank).
 * Die Bots fährt das Gerät mit dem kleinsten menschlichen Sitz.
 *
 * Hier liegt nur, was alle brauchen, um dasselbe Rennen zu fahren und am
 * Ende denselben Endstand zu sehen:
 *
 * - **Saat, Sitze, Bot-Sitze, Strecke, Runden.**
 * - **Startfreigabe:** Jedes Gerät meldet `bereit`, sobald die Bühne steht.
 *   Sind alle Menschen bereit, gilt das Rennen als gestartet, und jedes Gerät
 *   zählt ab dieser Sicht die Ampel herunter. Wer nie bereit meldet (Tab
 *   verdeckt, Ladefehler), hält die anderen höchstens `BEREIT_MS` auf.
 * - **Zielzeiten** mit Rundenzeiten. Plausibel heißt: so viele Runden wie
 *   gefahren werden, jede mindestens `RUNDE_MIN` lang, die Summe passt. Ein
 *   erfundenes Ergebnis lässt sich so nicht schneller machen als eine echte
 *   Runde; mehr kann ein Server ohne Physik nicht prüfen.
 * - **Bot-Ziele** meldet jedes menschliche Gerät, das den Bot ins Ziel kommen
 *   sieht; die erste Meldung zählt. So hängt der Endstand nicht an einem
 *   einzigen Gerät.
 */

/** Strecken, die das Modul kennt. Der Client baut sie selbst (strecken.ts). */
/**
 * `burgnacht`: der Burghof bei Nacht (07.12.2026) — gleiche Strecke, anderes Licht; für den Server eine eigene.
 * In der Lobby ist er keine eigene Kachel, sondern „Tageszeit: Nacht“ unter dem Burghof (KartStreckenWahl).
 */
export const STRECKEN = ['burghof', 'wolkeninsel', 'piratenbucht', 'bergwerk', 'burgnacht'] as const;
/** Woraus der Zufall zieht: jede Strecke einmal, die Nacht ist nur eine Fassung des Burghofs. */
const ZUFALL_STRECKEN = ['burghof', 'wolkeninsel', 'piratenbucht', 'bergwerk'] as const;
export type Streckenname = (typeof STRECKEN)[number];

/**
 * „Zufall" ist keine Strecke, sondern ein Wunsch im Regelsatz: `createParty`
 * zieht daraus eine echte Strecke aus der Saat (Robin, 06.12.2026: „rein
 * Zufall, eine der Karten, oder eine spezielle"). In der Partie steht immer
 * eine echte Strecke — die Geräte bauen sie aus der Sicht.
 */
export const ZUFALL = 'zufall';

/** Die Strecke zu einer Saat. Aus der Saat und nicht aus Math.random: Ein Modul hat keinen eigenen Zufall. */
export function streckeAusSaat(saat: number): Streckenname {
  return ZUFALL_STRECKEN[(saat >>> 0) % ZUFALL_STRECKEN.length]!;
}

export interface KartRegeln {
  readonly strecke: Streckenname;
  readonly runden: number;
}

export const DEFAULT_REGELN: KartRegeln = { strecke: 'burghof', runden: 3 };

/** Kürzeste glaubhafte Runde in Sekunden. Burghof, Wolkeninsel und Piratenbucht dauern gut eine Minute, das Bergwerk gut 100 s; mit allen Abkürzungen und Schub keine unter 45 s. */
export const RUNDE_MIN = 30;
/** So lange wartet der Start höchstens auf Geräte, die nicht „bereit" melden. */
export const BEREIT_MS = 25_000;
/**
 * Sicherheitsnetz: So lange nach dem Ende der Startfrist schließt der Server
 * das Rennen mit dem ab, was vorliegt. Eine Deckelung ab dem Start, keine
 * Frist „ohne Meldung": Die Plattform legt die Frist einer Schaupause beim
 * Beginn fest, und keine Aktion schiebt sie auf. Ein Rennen dauert gut drei
 * Minuten, bis zu fünf Runden also gut sechs — darum je Runde 2,5 min und
 * 2 min dazu (drei Runden: 9,5 min). Fest 6 min hätten ein Fünf-Runden-Rennen
 * abgeschlossen, bevor es zu Ende war. Das Bergwerk mit gut 100 s je Runde
 * (Passstraße) bleibt unter den 2,5 min.
 */
export function stillstandMs(runden: number): number {
  return (runden * 150 + 120) * 1000;
}
/** Punkte nach Platz (die Plattform braucht eine Zahl je Sitz). */
const PUNKTE = [10, 8, 6, 5, 4, 3, 2, 1];

export interface Zielmeldung {
  /** Gesamtzeit in Sekunden ab dem Startschuss. */
  readonly zeit: number;
  /** Rundenzeiten in Sekunden. */
  readonly runden: readonly number[];
}

export interface KartPartie {
  readonly saat: number;
  readonly sitze: number;
  readonly botSitze: readonly number[];
  readonly botStufe: string;
  readonly regeln: KartRegeln;
  /** Menschliche Sitze, die „bereit" gemeldet haben. */
  readonly bereit: readonly number[];
  /** Ist das Rennen freigegeben? Ab der ersten Sicht mit `true` läuft auf jedem Gerät die Ampel. */
  readonly gestartet: boolean;
  readonly ziele: Readonly<Record<number, Zielmeldung>>;
  readonly ausstiege: readonly number[];
  /**
   * Reihenfolge der Sitze, die beim Abschluss nicht im Ziel waren — so, wie
   * das letzte meldende Gerät sie auf der Strecke sah (vorn zuerst).
   */
  readonly restFolge: readonly number[];
  /** Endstand: Sitze von Platz 1 abwärts. */
  readonly ausgang: { readonly folge: readonly number[] } | null;
  /**
   * Läuft noch die Startfrist (`BEREIT_MS`) der Plattform? Sie läuft weiter,
   * auch wenn alle schon vorher bereit waren — die Plattform verschiebt eine
   * einmal gestellte Frist nicht (`scheduleInterlude` in runtime/party.ts).
   * Ohne dieses Feld schloss ihr Ablauf das gerade gestartete Rennen ab
   * (06.12.2026: Endstand drei Sekunden nach LOS). Ihr Ablauf nimmt jetzt nur
   * das Feld weg; erst danach beginnt die Stillstandsfrist.
   */
  readonly startFrist?: boolean;
  /** Zählt jede Änderung — die Marke für die Sicht (`viewCursor`). */
  readonly stand: number;
}

export type KartAktion =
  | { readonly art: 'bereit' }
  | {
      readonly art: 'ziel';
      readonly zeit: number;
      readonly runden: readonly number[];
      /** Für einen Bot-Sitz melden (sonst der eigene). */
      readonly fuer?: number;
      /** Die übrigen Sitze auf der Strecke, vorn zuerst — für den Endstand, falls sie nicht mehr ankommen. */
      readonly rest?: readonly number[];
    }
  | { readonly art: 'aufgabe' }
  | { readonly art: 'nichts' };

export function erzeugePartie(o: { regeln: KartRegeln; saat: number; sitze: number; botSitze?: readonly number[]; botStufe?: string }): KartPartie {
  return {
    saat: o.saat >>> 0,
    sitze: o.sitze,
    botSitze: [...(o.botSitze ?? [])].sort((a, b) => a - b),
    botStufe: o.botStufe ?? 'genie',
    regeln: o.regeln,
    bereit: [],
    gestartet: false,
    ziele: {},
    ausstiege: [],
    restFolge: [],
    ausgang: null,
    startFrist: true,
    stand: 0,
  };
}

/** Menschliche Sitze, die noch im Rennen sind. */
export function menschen(p: KartPartie): number[] {
  const r: number[] = [];
  for (let s = 0; s < p.sitze; s += 1) if (!p.botSitze.includes(s) && !p.ausstiege.includes(s)) r.push(s);
  return r;
}

/** Wirft, wenn die Meldung nicht zu einem echten Rennen passt (siehe Dateikopf). */
export function pruefeZiel(p: KartPartie, zeit: number, runden: readonly number[]): void {
  if (!Number.isFinite(zeit) || zeit <= 0 || zeit > 3600) throw new Error('Zielzeit unglaubhaft');
  if (!Array.isArray(runden) || runden.length !== p.regeln.runden) throw new Error('Rundenzahl passt nicht');
  let summe = 0;
  for (const r of runden) {
    if (typeof r !== 'number' || !Number.isFinite(r) || r < RUNDE_MIN) throw new Error('Rundenzeit unglaubhaft');
    summe += r;
  }
  // Die Summe der Runden ist die Gesamtzeit; ein Bild Spiel für Rundungen.
  if (Math.abs(summe - zeit) > 0.5) throw new Error('Rundenzeiten passen nicht zur Zielzeit');
}

function gueltigeFolge(p: KartPartie, folge: unknown): number[] {
  if (!Array.isArray(folge)) return [];
  const gesehen = new Set<number>();
  const r: number[] = [];
  for (const s of folge) {
    if (typeof s !== 'number' || !Number.isInteger(s) || s < 0 || s >= p.sitze || gesehen.has(s)) continue;
    gesehen.add(s);
    r.push(s);
  }
  return r;
}

/** Endstand: erst alle im Ziel nach Zeit, dann die übrigen nach der zuletzt gemeldeten Lage, Ausgestiegene zuletzt. */
export function endFolge(p: KartPartie): number[] {
  const im = Object.keys(p.ziele)
    .map(Number)
    .sort((a, b) => p.ziele[a]!.zeit - p.ziele[b]!.zeit || a - b);
  const rest: number[] = [];
  for (const s of p.restFolge) if (!im.includes(s) && !p.ausstiege.includes(s)) rest.push(s);
  for (let s = 0; s < p.sitze; s += 1) if (!im.includes(s) && !rest.includes(s) && !p.ausstiege.includes(s)) rest.push(s);
  const weg = p.ausstiege.filter((s) => !im.includes(s));
  return [...im, ...rest, ...weg];
}

/** Sind alle Menschen im Ziel oder ausgestiegen, steht der Endstand fest. */
function vielleichtFertig(p: KartPartie): KartPartie {
  if (p.ausgang) return p;
  if (menschen(p).some((s) => p.ziele[s] === undefined)) return p;
  return { ...p, ausgang: { folge: endFolge(p) } };
}

/** Sind alle Menschen bereit, geht es los. */
function vielleichtLos(p: KartPartie): KartPartie {
  if (p.gestartet) return p;
  if (menschen(p).some((s) => !p.bereit.includes(s))) return p;
  return { ...p, gestartet: true };
}

export function verarbeite(p: KartPartie, sitz: number, a: KartAktion): KartPartie {
  if (p.ausgang) return p;
  switch (a?.art) {
    case 'nichts':
      return p;
    case 'bereit':
      if (p.bereit.includes(sitz)) return p;
      return vielleichtLos({ ...p, bereit: [...p.bereit, sitz], stand: p.stand + 1 });
    case 'aufgabe':
      return ausstieg(p, sitz);
    case 'ziel': {
      if (!p.gestartet) throw new Error('Das Rennen läuft noch nicht');
      const fuer = a.fuer ?? sitz;
      // Fremde Ziele nur für Bots: Einen Menschen meldet nur sein eigenes Gerät.
      if (fuer !== sitz && !p.botSitze.includes(fuer)) throw new Error('Nur Bots dürfen fremd gemeldet werden');
      if (!Number.isInteger(fuer) || fuer < 0 || fuer >= p.sitze) throw new Error('Sitz unbekannt');
      pruefeZiel(p, a.zeit, a.runden);
      const rest = a.rest === undefined ? p.restFolge : gueltigeFolge(p, a.rest);
      // Die erste Meldung zählt; spätere (zweites Gerät, Wiederholung) ändern nur die Restfolge.
      if (p.ziele[fuer] !== undefined) return rest === p.restFolge ? p : { ...p, restFolge: rest, stand: p.stand + 1 };
      return vielleichtFertig({ ...p, ziele: { ...p.ziele, [fuer]: { zeit: a.zeit, runden: [...a.runden] } }, restFolge: rest, stand: p.stand + 1 });
    }
    default:
      throw new Error('Unbekannte Aktion');
  }
}

export function ausstieg(p: KartPartie, sitz: number): KartPartie {
  if (p.ausgang || p.ausstiege.includes(sitz)) return p;
  // Wer geht, hält weder den Start noch den Endstand auf.
  return vielleichtFertig(vielleichtLos({ ...p, ausstiege: [...p.ausstiege, sitz], stand: p.stand + 1 }));
}

/**
 * Sicherheitsnetz der Plattform (`advanceInterlude`): Vor dem Start geht es
 * ohne die Säumigen los, danach schließt das Rennen mit dem, was vorliegt.
 */
export function schliesseAb(p: KartPartie): KartPartie {
  if (p.ausgang) return p;
  if (!p.gestartet) return { ...p, gestartet: true, startFrist: false, stand: p.stand + 1 };
  // Das Rennen lief schon (alle waren früher bereit): Es endet nur die Startfrist.
  if (p.startFrist) return { ...p, startFrist: false, stand: p.stand + 1 };
  return { ...p, ausgang: { folge: endFolge(p) }, stand: p.stand + 1 };
}

export interface Platzierung {
  readonly sitz: number;
  readonly platz: number;
  readonly punkte: number;
  readonly zeit: number | null;
}

export function platzierungen(p: KartPartie): Platzierung[] {
  const folge = p.ausgang?.folge ?? endFolge(p);
  return folge.map((sitz, i) => ({ sitz, platz: i + 1, punkte: p.ausgang ? (PUNKTE[i] ?? 0) : 0, zeit: p.ziele[sitz]?.zeit ?? null }));
}
