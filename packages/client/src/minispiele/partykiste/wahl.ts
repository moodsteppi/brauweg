/**
 * Die Auswahl im Menue der Partykiste: Minispiele, Inhaltsstufe, Themenpaket,
 * Modus — was sie speichert und wie daraus der Regelsatz wird.
 *
 * Anlass (22.09.2026): Das Menue zeigte die Minispiele nur als Liste, waehlbar
 * war nichts, obwohl der Regelsatz `minispiele` seit dem ersten Tag kann. Bei
 * sechs Runden kamen deshalb immer die ersten sechs der Liste — Wahrheit oder
 * Pflicht sah man erst ab Runde neun. Dazu kamen am selben Tag `inhaltsHaerte`
 * und `paket` ins Modul, die der Bildschirm noch nicht schicken konnte.
 *
 * Diese Datei ist ohne React, damit Test und Vertrag sie lesen koennen, ohne
 * einen Bildschirm aufzubauen. Die Kacheln stehen in `Auswahl.tsx`.
 *
 * WOHER DIE LISTEN KOMMEN — und warum nicht alle von derselben Stelle:
 *
 * - Die Minispiele kommen aus dem Regelsatz des MODULS (`defaultConfig()`,
 *   vom Server ueber `useSpielVorgabe`), nicht aus einer Abschrift. Die
 *   Vorgabe traegt alle Minispiele in Modulreihenfolge; kommt dort eines
 *   dazu, steht es ohne Aenderung hier als Kachel im Menue.
 * - Die Themenpakete und Modi kennt der Client nur als Namen
 *   (`PAKET_NAME`, `MODUS_NAME`): Die Vorgabe sagt `paket: null`, nicht,
 *   welche es gibt. Beide sind Spiegelbilder, und der Vertrag
 *   (`vertrag/partykiste-auswahl.test.ts`) haelt sie gegen das Modul.
 */

import { spielartErlaubt } from '../../app-inhalt';
import { MINISPIEL_NAME, WER_BIN_ICH_THEMEN, type PartyMinispiel, type PartyWerBinIchThema } from './sicht';
import { tz } from './text';

// ---------------------------------------------------------------------------
// Anzeigenamen
// ---------------------------------------------------------------------------

/**
 * Wie ein Minispiel ablaeuft: alle zugleich oder einer nach dem anderen.
 *
 * Spiegelbild von `ablaufVon` in packages/game-partykiste/src/partie.ts,
 * geprueft im Vertrag. Bis zum 23.09.2026 stand hier `istReihum` — das sagt
 * aber, ob eine Runde endet, wenn jeder einmal dran war, und haette das
 * Kategorien-Battle (reihum im Kreis) „gleichzeitig" genannt. `Partial`, weil parallel neue Minispiele entstehen:
 * Fehlt eines hier, zeigt die Kachel den Ablauf eben nicht an — ein fehlender
 * Eintrag darf den Bau nicht brechen, ein FALSCHER faellt im Vertrag auf.
 */
export const MINISPIEL_ABLAUF: Partial<Record<PartyMinispiel, 'gleichzeitig' | 'reihum'>> = {
  imposter: 'gleichzeitig',
  quiz: 'gleichzeitig',
  werbinich: 'reihum',
  niemals: 'gleichzeitig',
  wereher: 'gleichzeitig',
  busfahrer: 'reihum',
  schaetzen: 'gleichzeitig',
  entweder: 'gleichzeitig',
  wahrheitpflicht: 'reihum',
  kategorien: 'reihum',
  mehrheit: 'gleichzeitig',
  regelkarte: 'gleichzeitig',
  bombe: 'reihum',
  zehnsekunden: 'gleichzeitig',
  koenigsbecher: 'reihum',
  /* Seit 06.12.2026: Bei Wellenlaenge spricht zwar einer, aber gezeigt wird zugleich. */
  wellenlaenge: 'gleichzeitig',
  zeitstrahl: 'gleichzeitig',
};

/**
 * Ein Zeichen je Minispiel fuer die Kachel. Kein Bild: Fuer die Kiste gibt es
 * noch keine Grafik, und ein `<img>` auf eine Datei, die es nicht gibt, sieht
 * nach Fehler aus (CLAUDE.md). Fehlt ein Zeichen, steht der Anfangsbuchstabe.
 */
export const MINISPIEL_ZEICHEN: Partial<Record<PartyMinispiel, string>> = {
  imposter: '🕵️',
  quiz: '❓',
  werbinich: '🎭',
  niemals: '🙊',
  wereher: '👉',
  busfahrer: '🚌',
  schaetzen: '🎯',
  entweder: '⚖️',
  wahrheitpflicht: '🎲',
  kategorien: '🗂️',
  mehrheit: '👥',
  regelkarte: '📜',
  bombe: '💣',
  zehnsekunden: '⏱️',
  koenigsbecher: '👑',
  wellenlaenge: '📡',
  zeitstrahl: '⏳',
};

/** Name eines Minispiels — auch fuer eines, das der Client noch nicht beschreibt. */
export function minispielName(id: string): string {
  return (MINISPIEL_NAME as Record<string, string>)[id] ?? id;
}

/**
 * Die Inhaltsstufe (`inhaltsHaerte`). Heisst im Bildschirm absichtlich NICHT
 * „Härte“: Der Regler fuer `schluckFaktor` steht direkt darueber schon so
 * da, und zwei Regler mit demselben Namen — einer fuer Glaeser, einer fuer
 * Texte — stellt niemand richtig ein (regeln.ts, Entscheidung vom 22.09.2026).
 */
export function inhaltTitel(): string {
  return tz('inhalt.titel');
}

/*
 * Titel und Text als Getter: Die Liste steht auf Modulebene, ihre Woerter
 * werden aber erst beim Zeichnen nachgeschlagen — sonst bliebe die Kachel
 * nach dem Sprachwechsel bis zum Neuladen in der alten Sprache.
 */
export const INHALT_STUFEN = ([1, 2, 3] as const).map((stufe) => ({
  stufe,
  get titel(): string {
    return tz(`inhalt.stufe.${stufe}`);
  },
  get text(): string {
    return tz(`inhalt.text.${stufe}`);
  },
}));

/**
 * Die vierte Kachel (seit dem 27.09.2026, Robin: „oder man macht gemischt
 * an, dann ist zufällig aus allen"). Seitdem liefert jede der drei Stufen
 * NUR sich selbst (`inhaltsMischung: 'genau'` im Modul); wer mischen will,
 * nimmt diese. Geschickt wird sie als `inhaltsHaerte: 3` (Gast: 2) mit
 * `inhaltsMischung: 'gemischt'` — die Kennung der Kachel ist keine Stufe.
 */
export const INHALT_GEMISCHT = 'gemischt';
/* Die Woerter der Kachel „gemischt" stehen unter `partykiste.ui.inhalt.gemischt*`;
   fuer einen Gast heisst „alle Stufen": ohne derb. So steht es auch auf der Kachel.
   Warum „derb" fuer einen Gast gesperrt ist, steht als Grund in der Kachel
   (`partykiste.ui.inhalt.derbGrundGast`). */

/**
 * Die Kacheln unter „Inhalte", fuer beide Hubs gleich: harmlos · pikant ·
 * derb · gemischt. „gemischt" nur, wenn das Modul es kennt (`mischungBekannt`
 * weiter unten); „derb" fuer einen Gast gesperrt.
 */
export function inhaltsKacheln(
  vorgabe: Record<string, unknown> | null,
  gast: boolean,
): { kennung: string; titel: string; untertitel: string; deaktiviert?: string }[] {
  const stufen = INHALT_STUFEN.map((s) => ({
    kennung: String(s.stufe),
    titel: s.titel,
    untertitel: s.text,
    ...(gast && s.stufe === 3 ? { deaktiviert: tz('inhalt.derbGrundGast') } : {}),
  }));
  /* Solange die Vorgabe laedt, schon da — sonst springt das Raster, wenn sie kommt. */
  if (vorgabe !== null && !mischungBekannt(vorgabe)) return stufen;
  return [
    ...stufen,
    {
      kennung: INHALT_GEMISCHT,
      titel: tz('inhalt.gemischt'),
      untertitel: gast ? tz('inhalt.gemischtGast') : tz('inhalt.gemischtText'),
    },
  ];
}

/**
 * Die Themenpakete — Spiegelbild von `PAKETE` (inhalte/typen.ts). Die
 * Reihenfolge ist die des Moduls, die Kennungen aendern sich dort nie.
 */
export const PAKET_NAME: Record<string, string> = {};
/* Getter statt Woertern: Die Schluessel sind die Liste der Pakete (`in`,
   `Object.keys`), die Namen werden erst beim Lesen in der aktiven Sprache
   nachgeschlagen. */
for (const kennung of ['wg-abend', 'jga', 'weihnachten', 'studenten', 'arbeit']) {
  Object.defineProperty(PAKET_NAME, kennung, { enumerable: true, get: () => tz(`paket.${kennung}`) });
}

/** Die Kachel fuer `paket: null`. Keine Paketkennung — `PAKETE` kennt sie nicht. */
export const PAKET_ALLES = 'alles';

/**
 * Die Spielmodi — seit #211 kennt das Modul sie (`SPIELMODI`, `modi.ts`), und
 * `defaultConfig()` traegt `modus: 'turnier'`, also stehen die Kacheln im
 * Menue (`modusBekannt`). Der Vertrag (vertrag/partykiste-auswahl.test.ts)
 * haelt diese Liste gegen `SPIELMODI` und `validateConfig`.
 */
export const MODI = (['turnier', 'eskalation', 'themenabend', 'team'] as const).map((kennung) => ({
  kennung,
  /* Getter wie bei INHALT_STUFEN: nachgeschlagen beim Zeichnen, nicht beim Laden. */
  get titel(): string {
    return tz(`modus.${kennung}.titel`);
  },
  get text(): string {
    return tz(`modus.${kennung}.text`);
  },
}));

// ---------------------------------------------------------------------------
// Gemerkt im Browser
// ---------------------------------------------------------------------------

export const SCHLUESSEL_MINISPIELE = 'partykiste.minispiele';
export const SCHLUESSEL_INHALT = 'partykiste.inhaltsHaerte';
export const SCHLUESSEL_PAKET = 'partykiste.paket';
export const SCHLUESSEL_MODUS = 'partykiste.modus';
export const SCHLUESSEL_THEMEN = 'partykiste.werBinIchThemen';

/**
 * Was der Nutzer selbst gewaehlt hat. `null` heisst jeweils: nie angefasst,
 * es gilt die Vorgabe des Moduls — und die wird dann auch nicht mitgeschickt,
 * sondern kommt aus `defaultConfig()`. So bekommt, wer nie waehlt, ein neu
 * hinzugekommenes Minispiel von selbst dazu.
 */
export interface PartyWahl {
  minispiele: string[] | null;
  /**
   * Eine Stufe (1 bis 3) oder `INHALT_GEMISCHT`. Unter demselben Schluessel
   * gemerkt wie vor dem 27.09.2026 — eine alte 1, 2 oder 3 gilt weiter, und
   * heisst seitdem „genau diese Stufe".
   */
  inhaltsHaerte: number | typeof INHALT_GEMISCHT | null;
  /** Eine Paketkennung oder `PAKET_ALLES`. */
  paket: string | null;
  modus: string | null;
  /**
   * Die Themen fuer „Wer bin ich" (seit 06.12.2026). `null` oder fehlt = alle —
   * optional, damit eine Wahl von davor (und jeder Test, der eine baut) gilt.
   */
  werBinIchThemen?: string[] | null;
}

export const KEINE_WAHL: PartyWahl = { minispiele: null, inhaltsHaerte: null, paket: null, modus: null, werBinIchThemen: null };

function lies(schluessel: string): string | null {
  try {
    return localStorage.getItem(schluessel);
  } catch {
    return null;
  }
}

function schreib(schluessel: string, wert: string | null): void {
  try {
    if (wert === null) localStorage.removeItem(schluessel);
    else localStorage.setItem(schluessel, wert);
  } catch {
    /* Privates Fenster. Die Wahl gilt trotzdem — nur eben nicht morgen. */
  }
}

/** Die gemerkte Wahl. Was sich nicht lesen laesst, zaehlt als nie gewaehlt. */
/** Ein gemerkter Modus, den es in der App nicht gibt, faellt auf die Vorgabe zurueck. */
function modusHier(modus: string | null): string | null {
  return modus !== null && spielartErlaubt('partykiste', modus) ? modus : null;
}

export function gemerkteWahl(): PartyWahl {
  let minispiele: string[] | null = null;
  try {
    const roh: unknown = JSON.parse(lies(SCHLUESSEL_MINISPIELE) ?? 'null');
    if (Array.isArray(roh) && roh.every((x) => typeof x === 'string') && roh.length > 0) minispiele = roh;
  } catch {
    minispiele = null;
  }
  let werBinIchThemen: string[] | null = null;
  try {
    const roh: unknown = JSON.parse(lies(SCHLUESSEL_THEMEN) ?? 'null');
    if (Array.isArray(roh) && roh.every((x) => typeof x === 'string') && roh.length > 0) werBinIchThemen = roh;
  } catch {
    werBinIchThemen = null;
  }
  const inhalt = lies(SCHLUESSEL_INHALT);
  const stufe = Number(inhalt);
  return {
    minispiele,
    inhaltsHaerte: inhalt === INHALT_GEMISCHT ? INHALT_GEMISCHT : stufe === 1 || stufe === 2 || stufe === 3 ? stufe : null,
    paket: lies(SCHLUESSEL_PAKET),
    modus: modusHier(lies(SCHLUESSEL_MODUS)),
    werBinIchThemen,
  };
}

export function merkeWahl(wahl: PartyWahl): void {
  schreib(SCHLUESSEL_MINISPIELE, wahl.minispiele ? JSON.stringify(wahl.minispiele) : null);
  schreib(SCHLUESSEL_INHALT, wahl.inhaltsHaerte === null ? null : String(wahl.inhaltsHaerte));
  schreib(SCHLUESSEL_PAKET, wahl.paket);
  schreib(SCHLUESSEL_MODUS, wahl.modus);
  schreib(SCHLUESSEL_THEMEN, wahl.werBinIchThemen ? JSON.stringify(wahl.werBinIchThemen) : null);
}

// ---------------------------------------------------------------------------
// Aus Vorgabe und Wahl wird, was angezeigt und geschickt wird
// ---------------------------------------------------------------------------

/**
 * Mindestens drei Minispiele. Das Modul nimmt auch eines (`validateConfig`
 * verlangt nur „nicht leer“) — die Grenze ist eine des Menues: Mit einem
 * laeuft der Abend auf „dreimal Quiz hintereinander“ hinaus, mit zweien auf
 * ein stures Hin und Her, denn seit dem 27.09.2026 mischt das Modul ohne
 * direkte Wiederholung (`minispielFolge`) — bei zwei Spielen bleibt da
 * nichts zu mischen (PARTYKISTE.md).
 */
export const MINDESTENS_MINISPIELE = 3;

/** Alle Minispiele, die das Modul kennt, in seiner Reihenfolge — oder `null`, solange die Vorgabe fehlt. */
export function alleMinispiele(vorgabe: Record<string, unknown> | null): string[] | null {
  const liste = vorgabe?.['minispiele'];
  if (!Array.isArray(liste)) return null;
  return liste.filter((x): x is string => typeof x === 'string');
}

/**
 * Die Minispiele, wie sie gerade gelten: die gemerkte Wahl, bereinigt um
 * alles, was das Modul nicht (mehr) kennt — sonst lehnte der Server den
 * ganzen Tisch ab. Bleiben zu wenige uebrig, gilt wieder die Vorgabe.
 */
export function wirksameMinispiele(vorgabe: Record<string, unknown> | null, wahl: PartyWahl): string[] | null {
  const alle = alleMinispiele(vorgabe);
  if (!alle) return null;
  if (!wahl.minispiele) return alle;
  const bekannt = new Set(alle);
  const sauber = wahl.minispiele.filter((id, i, liste) => bekannt.has(id) && liste.indexOf(id) === i);
  return sauber.length >= Math.min(MINDESTENS_MINISPIELE, alle.length) ? sauber : alle;
}

/**
 * Die neue Minispielwahl zum Merken. Sind alle an, wird sie NICHT gemerkt:
 * Wer so spielt, soll ein neues Minispiel von selbst bekommen, statt fuer
 * immer auf dem Stand von heute zu bleiben.
 *
 * Verglichen wird seit dem 27.09.2026 als Menge — die Reihenfolge bedeutet
 * nichts mehr (das Modul mischt), und bis dahin durfte „alle, aber
 * umsortiert“ gemerkt werden. Dasselbe `verschiebe` fuer die Hoch- und
 * Runter-Knoepfe ist mit der Reihenfolge gegangen.
 */
export function minispielWahl(vorgabe: Record<string, unknown> | null, neu: readonly string[]): string[] | null {
  const alle = alleMinispiele(vorgabe);
  const menge = new Set(neu);
  if (alle && alle.length === menge.size && alle.every((id) => menge.has(id))) return null;
  return [...neu];
}

/**
 * Die Inhaltsstufe, wie sie angezeigt und geschickt wird.
 *
 * Ein Gast bekommt „derb“ nicht: Die Kachel ist gesperrt, und eine von
 * frueher gemerkte 3 (etwa vor dem Abmelden) wird als „pikant“ angezeigt
 * UND so geschickt — nicht still derb gewaehlt und am Server gekappt. Die
 * Kappung am Server (`erzeugePartie`, `INHALTS_HAERTE_GAST_MAX`) bleibt
 * trotzdem die eigentliche Sperre: Sie gilt auch fuer Gaeste, die sich erst
 * spaeter an den Tisch eines Kontos setzen, und die sieht dieses Menue nie.
 */
export function wirksameInhaltsHaerte(
  vorgabe: Record<string, unknown> | null,
  wahl: PartyWahl,
  gast: boolean,
): number | null {
  const kachel = wirksameInhaltsKachel(vorgabe, wahl, gast);
  if (kachel === null) return null;
  const stufe = kachel === INHALT_GEMISCHT ? 3 : Number(kachel);
  return gast && stufe > 2 ? 2 : stufe;
}

/**
 * Kennt das Modul „genau/gemischt"? Nur dann steht die Kachel „gemischt" da
 * und geht `inhaltsMischung` mit — derselbe Gedanke wie bei `modusBekannt`:
 * Ein Server von davor ignorierte das Feld still und spielte „bis derb".
 */
export function mischungBekannt(vorgabe: Record<string, unknown> | null): boolean {
  return typeof vorgabe?.['inhaltsMischung'] === 'string';
}

/**
 * Welche der vier Inhalte-Kacheln gilt: '1', '2', '3' oder `INHALT_GEMISCHT`
 * — oder null, solange weder Wahl noch Vorgabe da ist. Fuer einen Gast wird
 * aus '3' eine '2' (siehe oben); „gemischt" bleibt „gemischt", heisst fuer
 * ihn aber harmlos + pikant.
 */
export function wirksameInhaltsKachel(
  vorgabe: Record<string, unknown> | null,
  wahl: PartyWahl,
  gast: boolean,
): string | null {
  if (wahl.inhaltsHaerte === INHALT_GEMISCHT) {
    /* Ohne Modul, das „gemischt" versteht, bleibt davon „bis derb" — angezeigt als derb bzw. pikant. */
    if (mischungBekannt(vorgabe) || vorgabe === null) return INHALT_GEMISCHT;
    return gast ? '2' : '3';
  }
  if (wahl.inhaltsHaerte === null && vorgabe?.['inhaltsMischung'] === INHALT_GEMISCHT) return INHALT_GEMISCHT;
  const roh = vorgabe?.['inhaltsHaerte'];
  const stufe = wahl.inhaltsHaerte ?? (typeof roh === 'number' ? roh : null);
  if (stufe === null) return null;
  return String(gast && stufe > 2 ? 2 : stufe);
}

/** Das Paket als Kachelkennung: `PAKET_ALLES` fuer `null`. Unbekanntes zaehlt als „alles“. */
export function wirksamesPaket(vorgabe: Record<string, unknown> | null, wahl: PartyWahl): string | null {
  if (wahl.paket !== null) return wahl.paket in PAKET_NAME ? wahl.paket : PAKET_ALLES;
  if (!vorgabe) return null;
  const roh = vorgabe['paket'];
  return typeof roh === 'string' && roh in PAKET_NAME ? roh : PAKET_ALLES;
}

/**
 * Kennt das Modul einen Modus? Nur dann erscheinen die Kacheln.
 *
 * Der Modus kommt mit einer eigenen Karte in Regel und Engine. Bis sie gemergt
 * ist, fehlt `modus` in `defaultConfig()` — und ein Menue, das trotzdem Modi
 * anboete, verspraeche etwas, das der Server gar nicht versteht (schlimmer:
 * `validateConfig` ignoriert ein unbekanntes Feld, der Tisch liefe still als
 * Turnier).
 */
export function modusBekannt(vorgabe: Record<string, unknown> | null): boolean {
  return typeof vorgabe?.['modus'] === 'string';
}

export function wirksamerModus(vorgabe: Record<string, unknown> | null, wahl: PartyWahl): string | null {
  if (!modusBekannt(vorgabe)) return null;
  if (wahl.modus !== null && MODI.some((m) => m.kennung === wahl.modus)) return wahl.modus;
  return vorgabe!['modus'] as string;
}

// ---------------------------------------------------------------------------
// Themen fuer „Wer bin ich" (seit dem 06.12.2026, Robins Entscheidung)
// ---------------------------------------------------------------------------

/**
 * Kennt das Modul die Themen? `defaultConfig()` traegt seit Fassung 5
 * `werBinIchThemen: null`. Derselbe Gedanke wie bei `modusBekannt`: Ein
 * Server von davor ignorierte das Feld still, die Chips versprachen dann
 * etwas, das niemand tut.
 */
export function themenBekannt(vorgabe: Record<string, unknown> | null): boolean {
  return vorgabe !== null && 'werBinIchThemen' in vorgabe;
}

/** Die Chips stehen nur da, wenn „Wer bin ich" ueberhaupt mitspielt. */
export function themenSichtbar(vorgabe: Record<string, unknown> | null, minispiele: readonly string[] | null): boolean {
  return themenBekannt(vorgabe) && (minispiele ?? []).includes('werbinich');
}

/**
 * Die Themen, wie sie gelten: die gemerkte Wahl, bereinigt um alles, was das
 * Modul nicht kennt — `null` heisst alle. Bereinigt wird gegen den Spiegel
 * `WER_BIN_ICH_THEMEN` (sicht.ts), den der Vertrag gegen das Modul haelt.
 */
export function wirksameThemen(wahl: PartyWahl): PartyWerBinIchThema[] | null {
  const roh = wahl.werBinIchThemen ?? null;
  if (!roh) return null;
  const sauber = WER_BIN_ICH_THEMEN.filter((t) => roh.includes(t));
  return sauber.length > 0 && sauber.length < WER_BIN_ICH_THEMEN.length ? sauber : null;
}

/**
 * Ein Thema an- oder abwaehlen. Ausgangspunkt „alle" (null): Der erste Tipp
 * waehlt GENAU dieses Thema — so meint man es, wenn man auf „Sport" tippt.
 * Wird das letzte abgewaehlt oder sind wieder alle an, heisst es wieder „alle".
 */
export function themaUmschalten(wahl: PartyWahl, thema: PartyWerBinIchThema): string[] | null {
  const jetzt = wirksameThemen(wahl);
  if (jetzt === null) return [thema];
  const neu = jetzt.includes(thema) ? jetzt.filter((t) => t !== thema) : [...jetzt, thema];
  return neu.length === 0 || neu.length === WER_BIN_ICH_THEMEN.length ? null : WER_BIN_ICH_THEMEN.filter((t) => neu.includes(t));
}

/**
 * Der Regelsatz, der beim Tischanlegen als `config` geht.
 *
 * Grundlage ist die VORGABE DES MODULS, darauf `basis` (Trinkmodus und
 * Schluckfaktor aus den Einstellungen), darauf die Auswahl. Die Reihenfolge
 * ist der Punkt: Der Server schreibt eine mitgeschickte `config` unveraendert
 * als Regelsatz fest (spiel-vorgabe.ts) — was hier fehlt, fehlt am Tisch.
 * Deshalb kommt jedes Feld, das niemand gewaehlt hat, aus der Vorgabe und
 * nicht aus einer Zahl in diesem Client.
 *
 * `minispiele` aus `basis` wird dabei bewusst ueberschrieben: Die
 * Einstellungen kannten bis hierher nur „alle“, und das war eine Abschrift.
 */
export function regelsatzAus(
  vorgabe: Record<string, unknown>,
  basis: Record<string, unknown>,
  wahl: PartyWahl,
  gast: boolean,
): Record<string, unknown> {
  const config: Record<string, unknown> = { ...vorgabe, ...basis };
  const minispiele = wirksameMinispiele(vorgabe, wahl);
  if (minispiele) config['minispiele'] = minispiele;
  const stufe = wirksameInhaltsHaerte(vorgabe, wahl, gast);
  if (stufe !== null) config['inhaltsHaerte'] = stufe;
  /* Genau oder gemischt — nur, wenn das Modul das Feld kennt (mischungBekannt). */
  if (mischungBekannt(vorgabe)) {
    const kachel = wirksameInhaltsKachel(vorgabe, wahl, gast);
    config['inhaltsMischung'] = kachel === INHALT_GEMISCHT ? 'gemischt' : 'genau';
  }
  const paket = wirksamesPaket(vorgabe, wahl);
  if (paket !== null) config['paket'] = paket === PAKET_ALLES ? null : paket;
  const modus = wirksamerModus(vorgabe, wahl);
  if (modus !== null) {
    config['modus'] = modus;
    /*
     * Der Modus ist zugleich die Spielart (`GameMeta.spielarten`, seit dem
     * 28.11.2026) — mit derselben Kennung als `variante`, wie in jeder
     * Spielart des Moduls. Die Schlange topft danach: Wer ueber Quick-Play
     * an einen Partykiste-Tisch kommt, landet im selben Modus.
     */
    config['variante'] = modus;
  }
  /* Die Themen nur, wenn das Modul sie kennt; null = alle, wie in der Vorgabe. */
  if (themenBekannt(vorgabe)) config['werBinIchThemen'] = wirksameThemen(wahl);
  return config;
}
