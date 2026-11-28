/**
 * Brosiedler, Wirtschafts-Probe: die Stufen 1–2 (Bauern, Bürger) als reine
 * Rechnung, ohne DOM, ohne Uhr, ohne Zufall.
 *
 * Wozu: Bevor der Regelkern (`packages/game-brosiedler`) entsteht, wollen wir
 * sehen, ob sich das Hochentwickeln gut anfühlt — wann der erste Aufstieg
 * kommt, wie schnell die Siedlung wächst und ob die Kasse einmal eng wird.
 * Ein Bauplan-Bot spielt dafür wie ein vernünftiger Mensch, die Probe zeichnet
 * die Kurven (BROSIEDLER-PLAN.md, Abschnitt 10).
 *
 * Deterministisch ist sie aus demselben Grund wie später der Kern (Abschnitt
 * 8): Wer an einer Zahl dreht, soll nur die Wirkung dieser Zahl sehen und kein
 * Würfelrauschen. Deshalb gibt es hier keinen Zufall, und die Reihenfolge von
 * Häusern und Betrieben ist immer die Bauzeit.
 *
 * 1 Takt = 1 Spielsekunde, wie im Plan. Alle Raten in `WERTE` stehen aber je
 * Minute, weil man in Minuten denkt; umgerechnet wird erst in der Schleife.
 *
 * Absichtlich weggelassen, weil es die Kurven nicht ändert, sondern nur die
 * Karte: Straßen, Reichweiten, Weglängen. Dienste sind einfache Schalter
 * („gibt es einen Marktplatz ja/nein“).
 */

// ---------------------------------------------------------------------------
// Begriffe
// ---------------------------------------------------------------------------

export const WAREN = [
  'fisch',
  'obst',
  'most',
  'weizen',
  'mehl',
  'brot',
  'wolle',
  'kleidung',
  'holz',
  'bretter',
] as const;
export type Ware = (typeof WAREN)[number];

/** Was die Bewohner verbrauchen. Alles andere sind Zwischenwaren oder Baustoffe. */
export const ENDWAREN = ['fisch', 'most', 'brot', 'kleidung'] as const;
export type Endware = (typeof ENDWAREN)[number];

export const BETRIEBSARTEN = [
  'fischerhuette',
  'obstgarten',
  'mosterei',
  'weizenfeld',
  'muehle',
  'baeckerei',
  'schaffarm',
  'weberei',
  'holzfaeller',
  'saegewerk',
] as const;
export type Betriebsart = (typeof BETRIEBSARTEN)[number];

export const DIENSTE = ['marktplatz', 'kapelle'] as const;
export type Dienst = (typeof DIENSTE)[number];

export const STUFEN = ['bauern', 'buerger'] as const;
export type Stufe = (typeof STUFEN)[number];

export interface Kosten {
  taler: number;
  holz: number;
  bretter: number;
}

export interface Betriebswerte {
  /** Spielsekunden für eine Einheit. */
  takte: number;
  /** Taler je Minute, auch im Leerlauf — sonst lohnt Überbauen nie zu wenig. */
  unterhalt: number;
  bau: Kosten;
}

export interface Stufenwerte {
  bewohnerJeHaus: number;
  /** Taler je Bewohner und Minute bei voller Zufriedenheit. */
  steuer: number;
  /** Einheiten je Bewohner und Minute; 0 heißt „braucht die Stufe nicht“. */
  verbrauch: Record<Endware, number>;
}

export interface Werte {
  start: { taler: number; lager: Record<Ware, number> };
  /** Höchstbestand je Ware; ist er erreicht, ruht der Betrieb. */
  lagerMax: number;
  betriebe: Record<Betriebsart, Betriebswerte>;
  dienste: Record<Dienst, { unterhalt: number; bau: Kosten }>;
  stufen: Record<Stufe, Stufenwerte>;
  huette: { bau: Kosten };
  aufstieg: {
    kosten: Kosten;
    /** Anteil der Bedürfnisse (0–1), ab dem ein Haus als voll versorgt gilt. */
    versorgungsschwelle: number;
    /** So viele Sekunden muss ein Haus voll versorgt sein. */
    dauer: number;
  };
  zufriedenheit: {
    /** Wert eines frisch gebauten Hauses (0–1). */
    start: number;
    /** Anstieg je Minute, solange das Haus voll versorgt ist. */
    anstieg: number;
    /** Abfall je Minute bei völligem Mangel; bei halbem Mangel die Hälfte. */
    abfall: number;
    /**
     * Anteil der Steuer, den auch ein ganz unzufriedenes Haus zahlt. Ohne ihn
     * gibt es eine Todesspirale: Mangel → keine Steuer → kein Geld für den
     * Betrieb, der den Mangel behebt. Das widerspräche „keine Strafe“ im Plan.
     */
    steuerGrund: number;
  };
  bot: {
    /** Der Bot handelt alle so viele Sekunden einmal (ein Bau je Handlung). */
    takt: number;
    /** Gebaut wird, wenn die Leistung unter Bedarf × Marge fällt. */
    marge: number;
    /** So viel bleibt in der Kasse, bevor ein neues Wohnhaus kommt. */
    reserveHaus: number;
    /** So viel bleibt in der Kasse, bevor ein Betrieb kommt. */
    reserveBetrieb: number;
    /** Holz und Bretter je Minute, die der Bot fürs Bauen einplant … */
    baustoffGrund: number;
    /** … plus so viel je Bewohner. */
    baustoffJeBewohner: number;
    /** So viele Hütten auf halbem Weg zum Aufstieg zählt der Bot schon als Bürger. */
    vorgriff: number;
    /**
     * So viele Fachwerkhäuser lässt der Bot auch ohne fertige Bürger-Ketten
     * aufsteigen. Ein Spieler will die neue Stufe sehen, bevor er für sie baut.
     */
    vorhut: number;
  };
  /** Nur für die Ereignisliste: unter diesem Stand gilt die Kasse als eng. */
  talerKnapp: number;
}

// ---------------------------------------------------------------------------
// Die Zahlen
// ---------------------------------------------------------------------------

/** Was ein Betrieb herstellt und woraus. Das ist die Kette, keine Stellschraube. */
export const KETTE: Record<Betriebsart, { ware: Ware; rohstoff: Ware | null }> = {
  fischerhuette: { ware: 'fisch', rohstoff: null },
  obstgarten: { ware: 'obst', rohstoff: null },
  mosterei: { ware: 'most', rohstoff: 'obst' },
  weizenfeld: { ware: 'weizen', rohstoff: null },
  muehle: { ware: 'mehl', rohstoff: 'weizen' },
  baeckerei: { ware: 'brot', rohstoff: 'mehl' },
  schaffarm: { ware: 'wolle', rohstoff: null },
  weberei: { ware: 'kleidung', rohstoff: 'wolle' },
  holzfaeller: { ware: 'holz', rohstoff: null },
  saegewerk: { ware: 'bretter', rohstoff: 'holz' },
};

/** Welche Dienste eine Stufe braucht (Plan, Abschnitt 3: Bürger brauchen „+ Kapelle“). */
export const DIENSTBEDARF: Record<Stufe, Dienst[]> = {
  bauern: ['marktplatz'],
  buerger: ['marktplatz', 'kapelle'],
};

const k = (taler: number, holz: number, bretter: number): Kosten => ({ taler, holz, bretter });

/**
 * Alle Stellschrauben an einer Stelle. Die Probe zeigt sie als Tabelle mit
 * Zahlenfeldern, damit man ohne Neubau dreht.
 *
 * Die Verhältnisse sind so gewählt, dass die Ketten glatt aufgehen: Zwei
 * Weizenfelder (40 s) füllen eine Mühle (20 s), anderthalb Schaffarmen eine
 * Weberei. Eine Fischerhütte versorgt etwa acht Hütten, eine Bäckerei etwa
 * fünf Fachwerkhäuser. Bürger zahlen je Kopf das Doppelte und wohnen zu sechst
 * statt zu zweit — darum lohnt sich der Aufstieg, obwohl ihre Ketten teuer sind.
 */
export const WERTE: Werte = {
  start: {
    taler: 1000,
    lager: {
      // Ein kleiner Vorrat, damit die ersten Bauern nicht hungern, bis der
      // erste Fang da ist — das meldete sonst gleich in Minute 1 „Mangel“.
      fisch: 6,
      obst: 0,
      most: 6,
      weizen: 0,
      mehl: 0,
      brot: 0,
      wolle: 0,
      kleidung: 0,
      holz: 40,
      bretter: 20,
    },
  },
  lagerMax: 40,
  betriebe: {
    fischerhuette: { takte: 30, unterhalt: 2.5, bau: k(60, 3, 2) },
    obstgarten: { takte: 30, unterhalt: 1.5, bau: k(40, 2, 0) },
    mosterei: { takte: 30, unterhalt: 3, bau: k(80, 2, 3) },
    weizenfeld: { takte: 40, unterhalt: 1.5, bau: k(40, 2, 0) },
    muehle: { takte: 20, unterhalt: 5, bau: k(120, 3, 4) },
    baeckerei: { takte: 20, unterhalt: 5, bau: k(100, 3, 4) },
    schaffarm: { takte: 45, unterhalt: 2.5, bau: k(50, 3, 1) },
    weberei: { takte: 30, unterhalt: 5.5, bau: k(120, 3, 4) },
    // Holzfäller und Sägewerk kosten keine Bretter, sonst kann sich die Insel
    // festfahren: kein Brett ohne Sägewerk, kein Sägewerk ohne Brett.
    holzfaeller: { takte: 20, unterhalt: 1, bau: k(30, 0, 0) },
    saegewerk: { takte: 30, unterhalt: 2.5, bau: k(60, 4, 0) },
  },
  dienste: {
    marktplatz: { unterhalt: 2.5, bau: k(100, 4, 2) },
    kapelle: { unterhalt: 5, bau: k(150, 4, 5) },
  },
  stufen: {
    bauern: {
      bewohnerJeHaus: 2,
      steuer: 3,
      verbrauch: { fisch: 0.12, most: 0.1, brot: 0, kleidung: 0 },
    },
    buerger: {
      bewohnerJeHaus: 6,
      steuer: 5,
      verbrauch: { fisch: 0.08, most: 0.08, brot: 0.1, kleidung: 0.06 },
    },
  },
  huette: { bau: k(30, 3, 0) },
  aufstieg: {
    kosten: k(0, 2, 4),
    versorgungsschwelle: 0.95,
    dauer: 240,
  },
  zufriedenheit: {
    start: 0.6,
    anstieg: 0.25,
    abfall: 0.15,
    steuerGrund: 0.4,
  },
  bot: {
    takt: 10,
    marge: 1.1,
    reserveHaus: 300,
    reserveBetrieb: 40,
    baustoffGrund: 1,
    baustoffJeBewohner: 0.02,
    vorgriff: 2,
    vorhut: 2,
  },
  talerKnapp: 100,
};

// ---------------------------------------------------------------------------
// Ergebnis
// ---------------------------------------------------------------------------

export interface Minutenwert {
  minute: number;
  bauern: number;
  buerger: number;
  bewohner: number;
  huetten: number;
  fachwerkhaeuser: number;
  taler: number;
  /** Taler je Minute (Steuer minus Unterhalt) zu diesem Zeitpunkt. */
  bilanz: number;
  /** Mittlere Zufriedenheit aller Häuser (0–1), 1 wenn es keine gibt. */
  zufriedenheit: number;
  lager: Record<Ware, number>;
  betriebe: number;
  betriebeJeArt: Record<Betriebsart, number>;
}

export interface Ereignis {
  sekunde: number;
  minute: number;
  text: string;
}

export interface Ergebnis {
  reihe: Minutenwert[];
  ereignisse: Ereignis[];
  kennzahlen: {
    /** Minute (mit Bruchteil) des ersten Aufstiegs, `null` wenn keiner kam. */
    ersterAufstieg: number | null;
    bewohnerEnde: number;
    tiefsterTaler: number;
    tiefsterTalerMinute: number;
    /** Höchster Stand VOR dem Tiefpunkt — zeigt, wie tief die Kasse fiel. */
    hoechsterTalerDavor: number;
  };
}

// ---------------------------------------------------------------------------
// Zustand
// ---------------------------------------------------------------------------

interface Haus {
  stufe: Stufe;
  zufriedenheit: number;
  /** Geglättete Versorgung (0–1), damit ein Fisch, der zwei Sekunden zu spät kommt, keinen Aufstieg kippt. */
  versorgung: number;
  /** Sekunden voll versorgt, Richtung Aufstieg. */
  zaehler: number;
}

interface Betrieb {
  art: Betriebsart;
  laeuft: boolean;
  fortschritt: number;
}

interface Zustand {
  sekunde: number;
  taler: number;
  lager: Record<Ware, number>;
  haeuser: Haus[];
  betriebe: Betrieb[];
  dienste: Record<Dienst, boolean>;
  bilanz: number;
  ereignisse: Ereignis[];
  gemeldet: Set<string>;
  mangelSeit: Record<Endware, number>;
  mangelEnde: Record<Endware, number>;
  talerKnappGemeldet: boolean;
  /** Der Bot sperrt den Aufstieg, solange die Bürger-Ketten fehlen (wie ein Spieler es kann). */
  aufstiegErlaubt: boolean;
}

/** Anzeigenamen mit dem passenden „erste/erster/erstes“ für die Ereignisliste. */
export const NAMEN: Record<Betriebsart | Dienst, { name: string; erstes: string }> = {
  fischerhuette: { name: 'Fischerhütte', erstes: 'erste Fischerhütte' },
  obstgarten: { name: 'Obstgarten', erstes: 'erster Obstgarten' },
  mosterei: { name: 'Mosterei', erstes: 'erste Mosterei' },
  weizenfeld: { name: 'Weizenfeld', erstes: 'erstes Weizenfeld' },
  muehle: { name: 'Mühle', erstes: 'erste Mühle' },
  baeckerei: { name: 'Bäckerei', erstes: 'erste Bäckerei' },
  schaffarm: { name: 'Schaffarm', erstes: 'erste Schaffarm' },
  weberei: { name: 'Weberei', erstes: 'erste Weberei' },
  holzfaeller: { name: 'Holzfäller', erstes: 'erster Holzfäller' },
  saegewerk: { name: 'Sägewerk', erstes: 'erstes Sägewerk' },
  marktplatz: { name: 'Marktplatz', erstes: 'erster Marktplatz' },
  kapelle: { name: 'Kapelle', erstes: 'erste Kapelle' },
};

export const WARENNAMEN: Record<Ware, string> = {
  fisch: 'Fisch',
  obst: 'Obst',
  most: 'Most',
  weizen: 'Weizen',
  mehl: 'Mehl',
  brot: 'Brot',
  wolle: 'Wolle',
  kleidung: 'Kleidung',
  holz: 'Holz',
  bretter: 'Bretter',
};

const BEWOHNER_MARKEN = [25, 50, 100, 150, 200, 300, 500, 1000];

/** Tiefe Kopie, damit die Probe die Tabelle ändern kann, ohne `WERTE` anzufassen. */
export function kopiereWerte(werte: Werte = WERTE): Werte {
  return JSON.parse(JSON.stringify(werte)) as Werte;
}

/** Leerer Datensatz je Schlüssel — vermeidet `Partial` und damit `undefined` in den Kurven. */
function nullen<T extends string>(schluessel: readonly T[]): Record<T, number> {
  const r = {} as Record<T, number>;
  for (const s of schluessel) r[s] = 0;
  return r;
}

/** Aus der Tabelle kommen beliebige Eingaben; eine 0 als Takt hieße Teilen durch null. */
const mindestens = (zahl: number, min: number): number => (Number.isFinite(zahl) && zahl > min ? zahl : min);

// ---------------------------------------------------------------------------
// Bausteine der Rechnung
// ---------------------------------------------------------------------------

function bewohnerVon(haus: Haus, werte: Werte): number {
  return werte.stufen[haus.stufe].bewohnerJeHaus;
}

function kannZahlen(z: Zustand, kosten: Kosten, reserve: number): boolean {
  return z.taler - kosten.taler >= reserve && z.lager.holz >= kosten.holz && z.lager.bretter >= kosten.bretter;
}

function zahle(z: Zustand, kosten: Kosten): void {
  z.taler -= kosten.taler;
  z.lager.holz -= kosten.holz;
  z.lager.bretter -= kosten.bretter;
}

function melde(z: Zustand, text: string): void {
  z.ereignisse.push({ sekunde: z.sekunde, minute: Math.floor(z.sekunde / 60), text });
}

/** Einheiten je Minute, die alle Betriebe einer Ware zusammen schaffen können. */
function leistung(z: Zustand, werte: Werte, ware: Ware): number {
  let summe = 0;
  for (const b of z.betriebe) {
    if (KETTE[b.art].ware === ware) summe += 60 / mindestens(werte.betriebe[b.art].takte, 1);
  }
  return summe;
}

/**
 * Bedarf je Minute, so wie ihn ein Spieler einschätzt: Verbrauch der Häuser,
 * Rohstoffhunger der nachgelagerten Betriebe bei voller Leistung und die
 * Baustoffe fürs Weiterbauen.
 *
 * Häuser, die mehr als halb auf dem Weg zum Aufstieg sind, zählen schon als
 * Bürger. Ohne diesen Vorgriff baut der Bot die Brotkette erst, wenn die
 * ersten Bürger schon hungern — kein vernünftiger Spieler wartet so lange.
 */
function bedarf(z: Zustand, werte: Werte, ware: Ware): { haeuser: number; betriebe: number } {
  let haeuser = 0;
  if ((ENDWAREN as readonly string[]).includes(ware)) {
    const endware = ware as Endware;
    const halbeDauer = werte.aufstieg.dauer / 2;
    let vorgriff = Math.max(0, werte.bot.vorgriff);
    for (const h of z.haeuser) {
      let stufe = h.stufe;
      // Nur die nächsten paar Aufsteiger: Wer alle wartenden Hütten als Bürger
      // zählt, baut die Bauern-Ketten doppelt so groß, wie sie je gebraucht werden.
      if (stufe === 'bauern' && h.zaehler >= halbeDauer && vorgriff > 0) {
        stufe = 'buerger';
        vorgriff -= 1;
      }
      haeuser += werte.stufen[stufe].bewohnerJeHaus * werte.stufen[stufe].verbrauch[endware];
    }
  }
  if (ware === 'holz' || ware === 'bretter') {
    haeuser += werte.bot.baustoffGrund + bewohnerGesamt(z, werte) * werte.bot.baustoffJeBewohner;
    // Jede Hütte, die nur noch auf Baustoffe wartet, soll binnen zwei Minuten
    // aufsteigen können. Ohne diesen Posten stapeln sich die Taler, während
    // die Siedlung am Sägewerk hängt — und der Bot merkt es nie. Gezählt wird
    // nur, solange der Aufstieg erlaubt ist: Hütten, die an der Sperre warten,
    // ließen sonst ein Sägewerk nach dem anderen entstehen.
    if (z.aufstiegErlaubt || buergerhaeuserVon(z) < werte.bot.vorhut) {
      let wartend = 0;
      for (const h of z.haeuser) if (h.stufe === 'bauern' && h.zaehler >= werte.aufstieg.dauer) wartend += 1;
      haeuser += (wartend * werte.aufstieg.kosten[ware]) / 2;
    }
  }
  let betriebe = 0;
  for (const b of z.betriebe) {
    if (KETTE[b.art].rohstoff === ware) betriebe += 60 / mindestens(werte.betriebe[b.art].takte, 1);
  }
  return { haeuser, betriebe };
}

function buergerhaeuserVon(z: Zustand): number {
  let summe = 0;
  for (const h of z.haeuser) if (h.stufe === 'buerger') summe += 1;
  return summe;
}

function bewohnerGesamt(z: Zustand, werte: Werte): number {
  let summe = 0;
  for (const h of z.haeuser) summe += bewohnerVon(h, werte);
  return summe;
}

function errichte(z: Zustand, werte: Werte, art: Betriebsart): void {
  zahle(z, werte.betriebe[art].bau);
  z.betriebe.push({ art, laeuft: false, fortschritt: 0 });
  if (!z.gemeldet.has(art)) {
    z.gemeldet.add(art);
    melde(z, NAMEN[art].erstes);
  }
}

/** Welcher Betrieb stellt eine Ware her? Jede Ware hat genau einen. */
const HERSTELLER = Object.fromEntries(
  BETRIEBSARTEN.map((art) => [KETTE[art].ware, art]),
) as Record<Ware, Betriebsart>;

/**
 * Reihenfolge, in der der Bot nach Engpässen sucht. Baustoffe zuerst, weil
 * alles andere an ihnen hängt; innerhalb einer Kette das Endprodukt vor dem
 * Rohstoff, denn erst die neue Bäckerei erzeugt den Mehlbedarf, der dann die
 * Mühle rechtfertigt.
 */
const PRUEFREIHENFOLGE: Ware[] = [
  'bretter',
  'holz',
  'fisch',
  'most',
  'obst',
  'brot',
  'mehl',
  'weizen',
  'kleidung',
  'wolle',
];

/**
 * Der Bauplan-Bot: eine Handlung je Aufruf.
 *
 * Er spielt wie ein vernünftiger Mensch, nicht wie ein Optimierer: erst den
 * Markt, dann was knapp wird, dann die Kapelle, und nur wenn nichts knapp ist
 * und die Kasse ein Polster hat, ein neues Wohnhaus. Ist etwas knapp, aber zu
 * teuer, wartet er lieber, statt das Geld in Häuser zu stecken — genau
 * dieses Warten erzeugt die Spannungsphase, die wir sehen wollen.
 */
function botHandelt(z: Zustand, werte: Werte): void {
  const { bot } = werte;

  if (!z.dienste.marktplatz) {
    baueDienst(z, werte, 'marktplatz', bot.reserveBetrieb);
    return;
  }

  z.aufstiegErlaubt = buergerKettenBereit(z, werte);

  // Die Kapelle vor jeder Ware, sobald es Bürger gibt: Ohne sie fehlt jedem
  // Bürgerhaus ein Sechstel, egal wie viel Brot im Lager liegt.
  if (!z.dienste.kapelle && z.haeuser.some((h) => h.stufe === 'buerger')) {
    baueDienst(z, werte, 'kapelle', bot.reserveBetrieb);
    return;
  }

  for (const ware of PRUEFREIHENFOLGE) {
    if (!istKnapp(z, werte, ware)) continue;
    const art = HERSTELLER[kettenanfang(z, werte, ware)];
    // Eine neue Kette fängt der Bot erst an, wenn er sie ganz bezahlen kann.
    // Eine halbe Brotkette kostet Unterhalt und liefert nichts — und genau
    // daraus wurde in den ersten Messläufen eine Armutsfalle, aus der die
    // Siedlung nie wieder herauskam.
    const neueKette = leistung(z, werte, ware) === 0;
    const reserve = bot.reserveBetrieb + (neueKette ? kettenpreis(werte, ware) - werte.betriebe[art].bau.taler : 0);
    if (kannZahlen(z, werte.betriebe[art].bau, reserve)) {
      errichte(z, werte, art);
      return;
    }
    // Knapp, aber nicht bezahlbar: warten statt anderswo auszugeben. Mit
    // einer Ausnahme: Brauchen die Bauern die Ware gar nicht, darf weiter eine
    // Hütte entstehen (über der Hausreserve). Sonst schrumpft die Steuer,
    // während der Bot spart, und er kommt nie an — die Armutsfalle aus den
    // ersten Messläufen, bei der eine Siedlung bei 20 Bewohnern stehen blieb.
    if (bauernBrauchen(werte, ware)) return;
    break;
  }

  if (kannZahlen(z, werte.huette.bau, bot.reserveHaus)) {
    zahle(z, werte.huette.bau);
    z.haeuser.push({
      stufe: 'bauern',
      zufriedenheit: werte.zufriedenheit.start,
      versorgung: werte.zufriedenheit.start,
      zaehler: 0,
    });
    if (z.haeuser.length === 1) melde(z, 'erste Hütte, die ersten Bauern ziehen ein');
  }
}

/**
 * Die Marge gilt nur für den Verbrauch, nicht für den Rohstoffhunger der
 * Betriebe: Eine Mosterei braucht genau einen Obstgarten. Mit Marge wären es
 * zwei, und jede Kette trüge einen nutzlosen Betrieb im Unterhalt mit.
 */
function istKnapp(z: Zustand, werte: Werte, ware: Ware): boolean {
  const b = bedarf(z, werte, ware);
  const soll = b.haeuser * werte.bot.marge + b.betriebe;
  return soll > 0 && leistung(z, werte, ware) < soll - 1e-9;
}

/** Hängt eine Bauern-Ware (oder ein Baustoff) an dieser Ware? */
function bauernBrauchen(werte: Werte, ware: Ware): boolean {
  if (ware === 'holz' || ware === 'bretter') return true;
  for (const endware of ENDWAREN) {
    if (!(werte.stufen.bauern.verbrauch[endware] > 0)) continue;
    let w: Ware | null = endware;
    while (w !== null) {
      if (w === ware) return true;
      w = KETTE[HERSTELLER[w]].rohstoff;
    }
  }
  return false;
}

/** Taler für je einen Betrieb jeder Stufe der Kette, die `ware` herstellt. */
function kettenpreis(werte: Werte, ware: Ware): number {
  const art = HERSTELLER[ware];
  const rohstoff = KETTE[art].rohstoff;
  return werte.betriebe[art].bau.taler + (rohstoff === null ? 0 : kettenpreis(werte, rohstoff));
}

/**
 * Wo in der Kette fehlt es wirklich? Erst der Rohstoff, dann der Betrieb, der
 * ihn verarbeitet. Sonst stellt der Bot eine zweite Bäckerei hin, solange die
 * erste noch auf ihre Mühle wartet, und zahlt Unterhalt für Stillstand.
 */
function kettenanfang(z: Zustand, werte: Werte, ware: Ware): Ware {
  const rohstoff = KETTE[HERSTELLER[ware]].rohstoff;
  if (rohstoff !== null && istKnapp(z, werte, rohstoff)) return kettenanfang(z, werte, rohstoff);
  return ware;
}

/**
 * Der Aufstieg ist erlaubt, wenn die Kapelle steht und jede Bürger-Ware
 * mindestens für die schon vorhandenen Bürger plus ein weiteres Haus reicht.
 * Die Vorhut darf auch ohne das (siehe `versorge`).
 * Ein Spieler, der Bürger ohne Brot einziehen lässt, bereut es — und der Bot
 * soll zeigen, wie sich gutes Spiel anfühlt, nicht schlechtes.
 */
function buergerKettenBereit(z: Zustand, werte: Werte): boolean {
  const buerger = werte.stufen.buerger;
  const haeuser = buergerhaeuserVon(z) + 1;
  if (!z.dienste.kapelle) return false;
  for (const ware of ENDWAREN) {
    const rate = buerger.verbrauch[ware];
    if (rate > 0 && leistung(z, werte, ware) < haeuser * buerger.bewohnerJeHaus * rate) return false;
  }
  return true;
}

function baueDienst(z: Zustand, werte: Werte, dienst: Dienst, reserve: number): void {
  const { bau } = werte.dienste[dienst];
  if (!kannZahlen(z, bau, reserve)) return;
  zahle(z, bau);
  z.dienste[dienst] = true;
  melde(z, NAMEN[dienst].erstes);
}

/** Ein Takt für alle Betriebe: Rohstoff nehmen, arbeiten, abliefern. */
function produziere(z: Zustand, werte: Werte): void {
  for (const b of z.betriebe) {
    const { ware, rohstoff } = KETTE[b.art];
    if (!b.laeuft) {
      // Der Rohstoff wird beim Start genommen, nicht beim Abliefern. Sonst
      // arbeiten zwei Bäckereien auf dasselbe eine Mehl.
      if (z.lager[ware] >= werte.lagerMax) continue;
      if (rohstoff !== null) {
        if (z.lager[rohstoff] < 1) continue;
        z.lager[rohstoff] -= 1;
      }
      b.laeuft = true;
      b.fortschritt = 0;
    }
    b.fortschritt += 1;
    if (b.fortschritt >= mindestens(werte.betriebe[b.art].takte, 1)) {
      z.lager[ware] += 1;
      b.laeuft = false;
    }
  }
}

/**
 * Ein Takt Verbrauch. Bürger werden zuerst bedient, dann die Bauern, jeweils
 * die ältesten Häuser zuerst. Eine gerechte Gleichverteilung sähe fairer aus,
 * ließe aber alle Häuser derselben Stufe in derselben Sekunde aufsteigen — die
 * Kurve wäre eine Treppe, und das Spiel fühlte sich nicht so an.
 */
function versorge(z: Zustand, werte: Werte): void {
  const fehlt = nullen(ENDWAREN);
  // Live gezählt, nicht beim Bot: Zwischen zwei Bot-Takten können mehrere
  // Hütten fertig werden, und die Vorhut soll trotzdem genau so groß bleiben.
  let buergerhaeuser = buergerhaeuserVon(z);
  const reihenfolge = [
    ...z.haeuser.filter((h) => h.stufe === 'buerger'),
    ...z.haeuser.filter((h) => h.stufe === 'bauern'),
  ];
  const { versorgungsschwelle, dauer } = werte.aufstieg;
  const { anstieg, abfall } = werte.zufriedenheit;

  for (const h of reihenfolge) {
    const stufe = werte.stufen[h.stufe];
    const bewohner = stufe.bewohnerJeHaus;
    let erfuellt = 0;
    let beduerfnisse = 0;
    for (const ware of ENDWAREN) {
      const rate = stufe.verbrauch[ware];
      if (!(rate > 0)) continue;
      beduerfnisse += 1;
      const noetig = (bewohner * rate) / 60;
      const gegeben = Math.min(noetig, z.lager[ware]);
      z.lager[ware] -= gegeben;
      erfuellt += noetig > 0 ? gegeben / noetig : 1;
      if (gegeben < noetig) fehlt[ware] += 1;
    }
    for (const dienst of DIENSTBEDARF[h.stufe]) {
      beduerfnisse += 1;
      if (z.dienste[dienst]) erfuellt += 1;
    }
    const jetzt = beduerfnisse > 0 ? erfuellt / beduerfnisse : 1;
    // Glättung über etwa 20 Sekunden.
    h.versorgung += (jetzt - h.versorgung) / 20;

    const voll = h.versorgung >= versorgungsschwelle;
    const delta = voll ? anstieg : -abfall * (1 - h.versorgung);
    h.zufriedenheit = Math.min(1, Math.max(0, h.zufriedenheit + delta / 60));

    if (h.stufe === 'bauern') {
      // Ein kurzer Mangel soll den Weg zum Aufstieg bremsen, nicht auf null setzen.
      h.zaehler = voll ? h.zaehler + 1 : Math.max(0, h.zaehler - 2);
      const erlaubt = z.aufstiegErlaubt || buergerhaeuser < werte.bot.vorhut;
      if (h.zaehler >= dauer && erlaubt && kannZahlen(z, werte.aufstieg.kosten, 0)) {
        zahle(z, werte.aufstieg.kosten);
        h.stufe = 'buerger';
        h.zaehler = 0;
        buergerhaeuser += 1;
        if (!z.gemeldet.has('aufstieg')) {
          z.gemeldet.add('aufstieg');
          melde(z, 'erstes Fachwerkhaus, die ersten Bürger ziehen ein');
        }
      }
    }
  }

  // Mangel melden, sobald er 30 s anhält — kürzere Lücken sind nur Takt-Rauschen.
  for (const ware of ENDWAREN) {
    if (fehlt[ware] > 0) {
      if (z.mangelSeit[ware] < 0) {
        z.mangelSeit[ware] = z.sekunde;
      } else if (z.sekunde - z.mangelSeit[ware] === 30) {
        // Nach einer Pause von zwei Minuten ist es ein neuer Engpass und wird wieder gemeldet.
        if (z.mangelEnde[ware] < 0 || z.mangelSeit[ware] - z.mangelEnde[ware] >= 120) {
          melde(z, `Mangel an ${WARENNAMEN[ware]}`);
        }
      }
    } else if (z.mangelSeit[ware] >= 0) {
      if (z.sekunde - z.mangelSeit[ware] >= 30) z.mangelEnde[ware] = z.sekunde;
      z.mangelSeit[ware] = -1;
    }
  }
}

function kasse(z: Zustand, werte: Werte): void {
  const grund = Math.min(1, Math.max(0, werte.zufriedenheit.steuerGrund));
  let steuer = 0;
  for (const h of z.haeuser) {
    const stufe = werte.stufen[h.stufe];
    const anteil = grund + (1 - grund) * h.zufriedenheit;
    steuer += stufe.bewohnerJeHaus * stufe.steuer * anteil;
  }
  let unterhalt = 0;
  for (const b of z.betriebe) unterhalt += werte.betriebe[b.art].unterhalt;
  for (const d of DIENSTE) if (z.dienste[d]) unterhalt += werte.dienste[d].unterhalt;
  z.bilanz = steuer - unterhalt;
  z.taler += z.bilanz / 60;
}

function schnappschuss(z: Zustand, werte: Werte, minute: number): Minutenwert {
  let bauern = 0;
  let buerger = 0;
  let huetten = 0;
  let zufrieden = 0;
  for (const h of z.haeuser) {
    if (h.stufe === 'bauern') {
      bauern += bewohnerVon(h, werte);
      huetten += 1;
    } else {
      buerger += bewohnerVon(h, werte);
    }
    zufrieden += h.zufriedenheit;
  }
  const betriebeJeArt = nullen(BETRIEBSARTEN);
  for (const b of z.betriebe) betriebeJeArt[b.art] += 1;
  return {
    minute,
    bauern,
    buerger,
    bewohner: bauern + buerger,
    huetten,
    fachwerkhaeuser: z.haeuser.length - huetten,
    taler: z.taler,
    bilanz: z.bilanz,
    zufriedenheit: z.haeuser.length > 0 ? zufrieden / z.haeuser.length : 1,
    lager: { ...z.lager },
    betriebe: z.betriebe.length,
    betriebeJeArt,
  };
}

// ---------------------------------------------------------------------------
// Einstieg
// ---------------------------------------------------------------------------

/**
 * Rechnet `minuten` Spielminuten durch und liefert je Minute einen Messpunkt
 * (Minute 0 ist der Start), die Ereignisliste und ein paar Kennzahlen.
 */
export function simuliere(minuten: number, werte: Werte = WERTE): Ergebnis {
  const sekunden = Math.max(0, Math.round(mindestens(minuten, 0) * 60));
  const z: Zustand = {
    sekunde: 0,
    taler: werte.start.taler,
    lager: { ...nullen(WAREN), ...werte.start.lager },
    haeuser: [],
    betriebe: [],
    dienste: { marktplatz: false, kapelle: false },
    bilanz: 0,
    ereignisse: [],
    gemeldet: new Set(),
    mangelSeit: { fisch: -1, most: -1, brot: -1, kleidung: -1 },
    mangelEnde: { fisch: -1, most: -1, brot: -1, kleidung: -1 },
    talerKnappGemeldet: false,
    aufstiegErlaubt: false,
  };
  const botTakt = Math.round(mindestens(werte.bot.takt, 1));
  const reihe: Minutenwert[] = [schnappschuss(z, werte, 0)];

  let ersterAufstieg: number | null = null;
  let tiefsterTaler = z.taler;
  let tiefsterTalerSekunde = 0;
  let hoechsterBisher = z.taler;
  let hoechsterTalerDavor = z.taler;
  let markeIndex = 0;

  for (let s = 1; s <= sekunden; s++) {
    z.sekunde = s;
    if ((s - 1) % botTakt === 0) botHandelt(z, werte);
    produziere(z, werte);
    versorge(z, werte);
    kasse(z, werte);

    if (ersterAufstieg === null && z.gemeldet.has('aufstieg')) ersterAufstieg = s / 60;

    if (z.taler > hoechsterBisher) hoechsterBisher = z.taler;
    if (z.taler < tiefsterTaler) {
      tiefsterTaler = z.taler;
      tiefsterTalerSekunde = s;
      hoechsterTalerDavor = hoechsterBisher;
    }

    if (z.taler < werte.talerKnapp && !z.talerKnappGemeldet) {
      z.talerKnappGemeldet = true;
      melde(z, `Kasse wird eng: unter ${Math.round(werte.talerKnapp)} Taler`);
    } else if (z.talerKnappGemeldet && z.taler >= werte.talerKnapp * 3) {
      // Erst bei deutlichem Abstand wieder scharf, sonst flackert die Meldung an der Schwelle.
      z.talerKnappGemeldet = false;
      melde(z, 'Kasse erholt sich');
    }

    const bewohner = bewohnerGesamt(z, werte);
    while (markeIndex < BEWOHNER_MARKEN.length && bewohner >= BEWOHNER_MARKEN[markeIndex]) {
      melde(z, `${BEWOHNER_MARKEN[markeIndex]} Bewohner`);
      markeIndex += 1;
    }

    if (s % 60 === 0) reihe.push(schnappschuss(z, werte, s / 60));
  }

  return {
    reihe,
    ereignisse: z.ereignisse,
    kennzahlen: {
      ersterAufstieg,
      bewohnerEnde: bewohnerGesamt(z, werte),
      tiefsterTaler,
      tiefsterTalerMinute: tiefsterTalerSekunde / 60,
      hoechsterTalerDavor,
    },
  };
}
