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
/** `sofie`: Sofies Bauernhof (08.12.2026), die fünfte Karte — erstes Rennen des Stern-Cups, der Bro-Cup bleibt bei vier. */
/** `weihnachtsmarkt`: verschneite Altstadt bei Abendlicht (09.12.2026), das zweite Rennen des Stern-Cups. */
/** `eisberg`: der Eisberg-Gletscher (09.12.2026), Heimat der Pinguine — das dritte Rennen des Stern-Cups. */
/** `goettingen`: die Universitätsstadt an einem Sommertag (09.12.2026), das vierte Rennen des Stern-Cups. */
export const STRECKEN = ['burghof', 'wolkeninsel', 'piratenbucht', 'bergwerk', 'burgnacht', 'sofie', 'weihnachtsmarkt', 'eisberg', 'goettingen'] as const;
/** Woraus der Zufall zieht: jede Strecke einmal, die Nacht ist nur eine Fassung des Burghofs. */
const ZUFALL_STRECKEN = ['burghof', 'wolkeninsel', 'piratenbucht', 'bergwerk', 'sofie', 'weihnachtsmarkt', 'eisberg', 'goettingen'] as const;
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

/**
 * Cups (Robin, 07.12.2026, nach Mario Kart: „Menüauswahl … mit einem Cup-Bild … Leaderboard und Punktanzeige …
 * in einem Cup auch zwischendurch, dass es dann so über die Runden hinweg läuft“): vier Rennen am selben Tisch,
 * Punkte je Platz, nach jedem Rennen die Zwischenwertung.
 * Der Stern-Cup (Robin, 09.12.2026: „Kannst den Cup schon reinbauen, und dann hat er erstmal nur 2 Strecken“)
 * fuhr zuerst zwei Rennen — Sofies Bauernhof, dann der Weihnachtsmarkt —, seit dem 09.12.2026 vier: dazu der
 * Eisberg-Gletscher und Göttingen (Robin: „Lass Vulkan und mach eis in Cup 2 dann hat der 4 volle Rennen“).
 * `POKALE` im Client hat dieselbe Reihenfolge.
 * Länge setzt nichts voraus: Partie, Wertung und Lobby lesen sie aus `strecken.length`.
 */
export const CUPS = {
  bro: ['burghof', 'wolkeninsel', 'piratenbucht', 'bergwerk'],
  stern: ['sofie', 'weihnachtsmarkt', 'eisberg', 'goettingen'],
} as const satisfies Record<string, readonly Streckenname[]>;
/**
 * Der Zufallscup (Robin, 12.12.2026: „einfach 4 zufällige maps als cup“): vier verschiedene Strecken, gezogen aus
 * der Saat des Tisches — so sehen alle Geräte dieselben vier, und ein Modul hat ohnehin keinen eigenen Zufall.
 * Gezogen wird aus `ZUFALL_STRECKEN` wie beim Einzelrennen „Zufall“: die Nacht ist nur eine Fassung des Burghofs.
 */
export const ZUFALLSCUP = 'zufall';
export const ZUFALLSCUP_RENNEN = 4;
export type Cupname = keyof typeof CUPS | typeof ZUFALLSCUP;
/** Alle Cups in Lobby-Reihenfolge: der Zufallscup zuerst, wie „Zufall“ vor den Strecken (Robin, 12.12.2026). */
export const CUPNAMEN: readonly Cupname[] = [ZUFALLSCUP, ...(Object.keys(CUPS) as (keyof typeof CUPS)[])];
/** Spielart-Kennung eines Cups (`cup-bro`): so steht er neben den Strecken in der Lobby. */
export const cupArt = (c: Cupname): string => `cup-${c}`;
export const istCup = (x: unknown): x is Cupname => typeof x === 'string' && (x === ZUFALLSCUP || Object.prototype.hasOwnProperty.call(CUPS, x));

/** `ZUFALLSCUP_RENNEN` verschiedene Strecken aus der Saat (Fisher-Yates mit mulberry32). */
export function zufallsStrecken(saat: number): Streckenname[] {
  let a = saat >>> 0;
  const zufall = (): number => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const topf: Streckenname[] = [...ZUFALL_STRECKEN];
  for (let i = topf.length - 1; i > 0; i -= 1) {
    const j = Math.floor(zufall() * (i + 1));
    [topf[i], topf[j]] = [topf[j]!, topf[i]!];
  }
  return topf.slice(0, ZUFALLSCUP_RENNEN);
}

/** Die Strecken eines Cups: fest aus `CUPS`, beim Zufallscup aus der Saat. */
export function cupStrecken(c: Cupname, saat: number): Streckenname[] {
  return c === ZUFALLSCUP ? zufallsStrecken(saat) : [...CUPS[c]];
}
/** Punkte je Platz im Cup — wie bei Mario Kart oben weit auseinander, damit ein Sieg mehr zählt als Beständigkeit. */
export const CUP_PUNKTE = [15, 12, 10, 9, 8, 7, 6, 5] as const;
/**
 * So lange steht die Zwischenwertung, wenn nicht alle vorher „weiter“ tippen. Lang genug zum Lesen und für das
 * Hochzählen der Punkte; kurz genug, dass ein Tisch mit einem Abwesenden nicht hängt.
 */
export const ZWISCHEN_MS = 20_000;

export interface KartRegeln {
  readonly strecke: Streckenname;
  readonly runden: number;
  /** Gesetzt: ein Cup statt eines Einzelrennens; `strecke` ist dann die erste seiner Strecken. */
  readonly cup?: Cupname;
}

/** Stand eines Cups über die Rennen hinweg. */
export interface Cupstand {
  readonly name: Cupname;
  readonly strecken: readonly Streckenname[];
  /** Index des laufenden (oder gerade gewerteten) Rennens, ab 0. */
  readonly nr: number;
  /** Punkte je Sitz, aufsummiert über alle gewerteten Rennen. */
  readonly punkte: readonly number[];
  /** Einlauf jedes gewerteten Rennens (Sitze von Platz 1 abwärts). */
  readonly rennen: readonly (readonly number[])[];
  /** Punkte je Sitz aus dem zuletzt gewerteten Rennen — die Geräte zeigen damit „+15“, ohne die Tabelle nachzubauen. */
  readonly zuletzt: readonly number[];
}

export const DEFAULT_REGELN: KartRegeln = { strecke: 'burghof', runden: 3 };

/** Kürzeste glaubhafte Runde in Sekunden. Burghof, Wolkeninsel und Piratenbucht dauern gut eine Minute, das Bergwerk gut 100 s; mit allen Abkürzungen und Schub keine unter 45 s. */
export const RUNDE_MIN = 30;
/**
 * So lange wartet der Start höchstens auf Geräte, die nicht „bereit" melden.
 * Seit dem 09.12.2026 steht davor die Wahlphase (Teile wählen, die Strecke lädt
 * dahinter): 25 s reichten zum Laden, aber nicht auch noch zum Aussuchen.
 */
export const BEREIT_MS = 35_000;

/**
 * Nachlauf: So lange fahren die Bots noch, wenn alle Menschen im Ziel sind (Robin, 11.12.2026). Vorher endete
 * das Rennen in dem Moment, in dem der letzte Mensch ankam — online, wo Auffüller wie echte Fahrer heißen,
 * verriet das die Bots: Auf einen echten Mitspieler hätte das Rennen gewartet. Wer bis dahin nicht ankommt,
 * steht nach seiner Lage auf der Strecke im Endstand.
 */
export const NACHLAUF_MS = 45_000;

/**
 * Die Teilewahl eines Sitzes aus dem Kart-Baukasten: Karosserie, Reifen, Gleiter.
 * Das Modul kennt den Katalog nicht (der steht im Client, `minispiele/kart/baukasten.ts`)
 * und prüft nur die Form; was ein Gerät nicht kennt, fährt dort als Standardteil.
 * Den Besitz prüft niemand: Alle Teile sind gleich stark, ein fremdes Teil ist nur Aussehen.
 */
export interface Teilwahl {
  readonly kart: string;
  readonly reifen: string;
  readonly gleiter: string;
}

const KENNUNG = /^[a-z0-9-]{1,24}$/;

/** Nimmt nur eine wohlgeformte Wahl an, sonst null (dann fährt der Sitz den Standard). */
export function wahlAus(x: unknown): Teilwahl | null {
  if (typeof x !== 'object' || x === null || Array.isArray(x)) return null;
  const o = x as Record<string, unknown>;
  const ok = (v: unknown): v is string => typeof v === 'string' && KENNUNG.test(v);
  if (!ok(o.kart) || !ok(o.reifen) || !ok(o.gleiter)) return null;
  return { kart: o.kart, reifen: o.reifen, gleiter: o.gleiter };
}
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
  /**
   * Teilewahl je Sitz, wie sie mit „bereit“ kam (seit 09.12.2026). Bleibt im Cup über die Rennen
   * stehen; ein neues „bereit“ mit Wahl ersetzt sie. Fehlt bei älteren Partien.
   */
  readonly teile?: Readonly<Record<number, Teilwahl>>;
  /** Ist das Rennen freigegeben? Ab der ersten Sicht mit `true` läuft auf jedem Gerät die Ampel. */
  readonly gestartet: boolean;
  readonly ziele: Readonly<Record<number, Zielmeldung>>;
  readonly ausstiege: readonly number[];
  /**
   * Reihenfolge der Sitze, die beim Abschluss nicht im Ziel waren — so, wie
   * das letzte meldende Gerät sie auf der Strecke sah (vorn zuerst).
   */
  readonly restFolge: readonly number[];
  /** Endstand: Sitze von Platz 1 abwärts. Im Cup die Gesamtwertung, erst nach dem letzten Rennen. */
  readonly ausgang: { readonly folge: readonly number[] } | null;
  /** Nur im Cup. */
  readonly cup?: Cupstand;
  /**
   * Im Cup zwischen zwei Rennen: Das Rennen `cup.nr` ist gewertet, die Zwischenwertung steht. Weiter geht es,
   * wenn alle Menschen „weiter“ gemeldet haben oder nach `ZWISCHEN_MS`.
   */
  readonly zwischen?: boolean;
  /** Menschliche Sitze, die in der Zwischenwertung „weiter“ gemeldet haben. */
  readonly weiter?: readonly number[];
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
  | { readonly art: 'bereit'; readonly teile?: Teilwahl }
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
  | { readonly art: 'weiter' }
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
    ...(o.regeln.cup ? { cup: { name: o.regeln.cup, strecken: cupStrecken(o.regeln.cup, o.saat), nr: 0, punkte: Array.from({ length: o.sitze }, () => 0), rennen: [], zuletzt: Array.from({ length: o.sitze }, () => 0) } } : {}),
  };
}

/** Die Saat eines Rennens: im Cup je Rennen eine andere, damit Würfel und Bots nicht viermal gleich fallen. */
export function rennSaat(p: KartPartie): number {
  return (p.saat + (p.cup?.nr ?? 0) * 0x9e3779b1) >>> 0;
}

/**
 * Ein Rennen steht fest. Einzelrennen: Das ist der Endstand. Cup: Punkte gutschreiben; nach dem letzten Rennen
 * steht die Gesamtwertung als Endstand, sonst folgt die Zwischenwertung.
 */
function rennenFertig(p: KartPartie, folge: number[]): KartPartie {
  if (!p.cup) return { ...p, ausgang: { folge } };
  const punkte = [...p.cup.punkte];
  const zuletzt = punkte.map(() => 0);
  folge.forEach((sitz, i) => {
    // Wer ausgestiegen ist, bekommt nichts mehr — er steht nur der Vollständigkeit halber hinten im Einlauf.
    if (p.ausstiege.includes(sitz)) return;
    zuletzt[sitz] = CUP_PUNKTE[i] ?? 0;
    punkte[sitz] = (punkte[sitz] ?? 0) + zuletzt[sitz]!;
  });
  const cup: Cupstand = { ...p.cup, punkte, zuletzt, rennen: [...p.cup.rennen, folge] };
  const q: KartPartie = { ...p, cup, restFolge: folge };
  if (cup.nr >= cup.strecken.length - 1) return { ...q, zwischen: false, ausgang: { folge: cupFolge(q) } };
  return { ...q, zwischen: true, weiter: [] };
}

/** Gesamtwertung: nach Punkten; bei Gleichstand zählt das bessere letzte Rennen. Ausgestiegene zuletzt. */
export function cupFolge(p: KartPartie): number[] {
  const c = p.cup;
  if (!c) return endFolge(p);
  const letztes = c.rennen[c.rennen.length - 1] ?? [];
  const lp = (s: number): number => {
    const i = letztes.indexOf(s);
    return i < 0 ? 99 : i;
  };
  const alle = Array.from({ length: p.sitze }, (_, i) => i);
  const da = alle.filter((s) => !p.ausstiege.includes(s)).sort((a, b) => (c.punkte[b] ?? 0) - (c.punkte[a] ?? 0) || lp(a) - lp(b) || a - b);
  return [...da, ...p.ausstiege.filter((s) => s < p.sitze)];
}

/** Aus der Zwischenwertung ins nächste Rennen des Cups: Start, Ziele und Lage von vorn, Punkte und Ausstiege bleiben. */
export function naechstesRennen(p: KartPartie): KartPartie {
  if (!p.cup || !p.zwischen) return p;
  const nr = p.cup.nr + 1;
  return {
    ...p,
    cup: { ...p.cup, nr },
    regeln: { ...p.regeln, strecke: p.cup.strecken[nr]! },
    zwischen: false,
    weiter: [],
    bereit: [],
    gestartet: false,
    ziele: {},
    restFolge: [],
    startFrist: true,
    stand: p.stand + 1,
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

/** Bots, die noch fahren: weder im Ziel noch ausgestiegen. */
function offeneBots(p: KartPartie): number[] {
  return p.botSitze.filter((s) => p.ziele[s] === undefined && !p.ausstiege.includes(s));
}

/**
 * Nachlauf: Alle Menschen sind im Ziel, Bots fahren noch. Dann wartet das Rennen auf sie, höchstens
 * `NACHLAUF_MS` (siehe dort). Ohne Menschen nicht — dann fährt niemand die Bots.
 */
export function imNachlauf(p: KartPartie): boolean {
  if (p.ausgang || p.zwischen || !p.gestartet) return false;
  const m = menschen(p);
  return m.length > 0 && m.every((s) => p.ziele[s] !== undefined) && offeneBots(p).length > 0;
}

/** Sind alle Menschen im Ziel oder ausgestiegen und alle Bots angekommen (siehe `imNachlauf`), steht der Endstand fest. */
function vielleichtFertig(p: KartPartie): KartPartie {
  if (p.ausgang || p.zwischen) return p;
  const m = menschen(p);
  if (m.some((s) => p.ziele[s] === undefined)) return p;
  if (m.length > 0 && offeneBots(p).length > 0) return p;
  return rennenFertig(p, endFolge(p));
}

/**
 * Welcher Abschnitt gerade läuft — für `interludeKey`: Jeder Abschnitt bekommt seine eigene volle Frist.
 * Ohne das erbte im Cup die Fahrzeugwahl des nächsten Rennens die Stillstandsfrist des vorigen (bis zu
 * 9,5 min, Robin 11.12.2026: „keine Begrenzung, bis ich meinen Wagen picken muss“), wenn alle in der
 * Zwischenwertung „weiter“ getippt hatten — die Plattform verschiebt eine laufende Frist sonst nicht.
 */
export function abschnitt(p: KartPartie): string {
  const nr = p.cup?.nr ?? 0;
  if (p.zwischen) return `${nr}:zwischen`;
  if (!p.gestartet || p.startFrist) return `${nr}:start`;
  if (imNachlauf(p)) return `${nr}:nachlauf`;
  return `${nr}:rennen`;
}

/** Zwischenwertung: Haben alle Menschen „weiter“ getippt, geht es ohne die Frist weiter. */
function vielleichtWeiter(p: KartPartie): KartPartie {
  if (!p.zwischen) return p;
  if (menschen(p).some((s) => !(p.weiter ?? []).includes(s))) return p;
  return naechstesRennen(p);
}

/** Sind alle Menschen bereit, geht es los. */
function vielleichtLos(p: KartPartie): KartPartie {
  if (p.gestartet) return p;
  if (menschen(p).some((s) => !p.bereit.includes(s))) return p;
  return { ...p, gestartet: true };
}

export function verarbeite(p: KartPartie, sitz: number, a: KartAktion): KartPartie {
  if (p.ausgang) return p;
  if (p.zwischen) {
    // Zwischen zwei Rennen zählt nur „weiter“ und das Gehen. Späte Meldungen des gewerteten Rennens (ein Gerät
    // meldet einen Bot noch nach) werden still verworfen statt geworfen — sie sind kein Fehler des Geräts.
    if (a?.art === 'aufgabe') return ausstieg(p, sitz);
    if (a?.art !== 'weiter' || (p.weiter ?? []).includes(sitz)) return p;
    return vielleichtWeiter({ ...p, weiter: [...(p.weiter ?? []), sitz], stand: p.stand + 1 });
  }
  switch (a?.art) {
    case 'nichts':
    case 'weiter':
      return p;
    case 'bereit': {
      if (p.bereit.includes(sitz)) return p;
      // Die Wahl steckt im Bereit (Robin: „seine Ready-Taste ist zugleich das Bereit“) — eine Meldung, kein Wettlauf
      // zwischen zwei Aktionen. Eine kaputte Wahl verwirft nur die Wahl, nicht das Bereit.
      const wahl = wahlAus(a.teile);
      const teile = wahl ? { ...(p.teile ?? {}), [sitz]: wahl } : p.teile;
      return vielleichtLos({ ...p, bereit: [...p.bereit, sitz], ...(teile ? { teile } : {}), stand: p.stand + 1 });
    }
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
  const q = { ...p, ausstiege: [...p.ausstiege, sitz], stand: p.stand + 1 };
  // Wer geht, hält weder den Start noch den Endstand noch die Zwischenwertung auf. Geht im Cup der letzte
  // Mensch, ist der Cup aus: Ohne Menschen fährt niemand die Bots.
  if (q.cup && menschen(q).length === 0) return { ...q, zwischen: false, ausgang: { folge: cupFolge(q) } };
  if (q.zwischen) return vielleichtWeiter(q);
  return vielleichtFertig(vielleichtLos(q));
}

/**
 * Sicherheitsnetz der Plattform (`advanceInterlude`): Vor dem Start geht es
 * ohne die Säumigen los, danach schließt das Rennen mit dem, was vorliegt.
 */
export function schliesseAb(p: KartPartie): KartPartie {
  if (p.ausgang) return p;
  if (p.zwischen) return naechstesRennen(p);
  if (!p.gestartet) return { ...p, gestartet: true, startFrist: false, stand: p.stand + 1 };
  // Das Rennen lief schon (alle waren früher bereit): Es endet nur die Startfrist.
  if (p.startFrist) return { ...p, startFrist: false, stand: p.stand + 1 };
  return { ...rennenFertig(p, endFolge(p)), stand: p.stand + 1 };
}

export interface Platzierung {
  readonly sitz: number;
  readonly platz: number;
  readonly punkte: number;
  readonly zeit: number | null;
}

export function platzierungen(p: KartPartie): Platzierung[] {
  // Im Cup sind die Punkte die des Cups: Die Plattform wertet Trophäen und Rangfolge über die ganze Partie.
  if (p.cup) {
    const c = p.cup;
    return (p.ausgang?.folge ?? cupFolge(p)).map((sitz, i) => ({ sitz, platz: i + 1, punkte: c.punkte[sitz] ?? 0, zeit: null }));
  }
  const folge = p.ausgang?.folge ?? endFolge(p);
  return folge.map((sitz, i) => ({ sitz, platz: i + 1, punkte: p.ausgang ? (PUNKTE[i] ?? 0) : 0, zeit: p.ziele[sitz]?.zeit ?? null }));
}
