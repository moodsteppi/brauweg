/**
 * Tagesstatistik ohne Einwilligung (Tracking Stufe 0, 26.10.2026).
 *
 * Gezaehlt wird nur, was der Server fuer den Betrieb ohnehin weiss: dass ein
 * Tisch entstanden ist, eine Partie losging oder endete, ein Konto angelegt
 * oder gesichert wurde. Der Client erfaehrt davon nichts und schickt dafuer
 * nichts — es gibt keinen Aufruf, kein Cookie, keine Kennung. Damit greift
 * § 25 TDDDG nicht, und die Rechtsgrundlage ist das berechtigte Interesse am
 * Betrieb (Art. 6 Abs. 1 lit. f DSGVO). Rein lokal laufende Spiele bleiben
 * unsichtbar; das ist gewollt, nicht vergessen.
 *
 * **Gezaehlt, nie protokolliert** — dasselbe Muster wie `herkunft_zaehler`
 * (src/herkunft.ts): Summen je Kalendertag (Berlin), Metrik und hoechstens
 * drei Dimensionen in `stats_tag`. Keine Konto-Kennung, keine Adresse, kein
 * Tischcode. Die Dimensionen sind ausschliesslich Konstanten aus dem Code
 * (Spielkennung aus der Registry, `Tischart`, `Ausgang`, `Kontoart`) — wer
 * dort Freitext unterbringen koennte, haette eine Protokollspalte gebaut.
 *
 * **Gepuffert:** `zaehle` schreibt nicht, es merkt sich die Summe im Speicher.
 * `statistikSchreiben` legt den Puffer per Upsert ab — im Minutentakt und beim
 * Herunterfahren (index.ts). Ein Absturz kostet also hoechstens eine Minute
 * Zaehlung; dafuer kostet ein Tischstart keine zusaetzliche Abfrage.
 *
 * **Nie ein Fehler nach aussen.** Eine fehlende Zaehlung ist ein Aergernis,
 * eine Partie, die an der Statistik haengt, ein Ausfall. Alles hier faengt
 * selbst ab und schreibt ins Log.
 */

import { and, eq, isNull, ne, or, sql } from 'drizzle-orm';
import type { BotLevel, GameId } from '@brauweg/game-api';
import { MINISPIELE, type MinispielId } from '@brauweg/game-partykiste';

import type { Db } from './db/types.js';
import * as s from './db/schema.js';
import { istTeam, nurTeam, ohneTeam } from './teamkonten.js';
import { heute } from './truhen.js';

/** Das feste Verzeichnis. Eine neue Metrik ist eine Zeile hier, keine Migration. */
export const METRIKEN = [
  /** Ein Tisch ist angelegt — von Hand, ueber die Mitspielersuche oder als Uebung. */
  'lobby_erstellt',
  /** Eine Partie an einem Servertisch ist losgegangen (nicht: wiederaufgenommen). */
  'online_runde_gestartet',
  /** … und ist zu Ende, mit `Ausgang`. */
  'online_runde_beendet',
  /** Menschen an gestarteten Partien, aufsummiert. Bots zaehlen nicht. */
  'online_spieler',
  /** Neues Konto, `modus` = `Kontoart`. */
  'konto_erstellt',
  /** Aus einem Gast wurde ein richtiges Konto (Mail/Passwort oder Anbieter). */
  'konto_upgrade',
  /** Konten mit mindestens einer angemeldeten Anfrage an diesem Tag. */
  'aktive_konten',
  /** Je Minispiel im Regelsatz eines gestarteten Partykiste-Tisches, `spiel` = MinispielId. */
  'minispiel_gespielt',
  /** Je gestartetem Partykiste-Tisch, `ergebnis` = an|aus. Nie je Person, nie Schlucke. */
  'partykiste_trinkmodus',
  /** Abweichung vom Modul-Regelsatz beim Start: `modus` = Schluessel, `ergebnis` = Wert(klasse). */
  'regel_variante',
  /** Gestartete Tische mit Bots, `ergebnis` = Bot-Stufe. */
  'bot_stufe',
  /** Ein Pro-Subway-Lauf ist gemeldet (nach der Pruefung). */
  'runner_lauf',
  /** Eine Lernpfad-Lektion ist abgeschlossen — ohne die Lektion. */
  'lektion_fertig',
  /** Browort/Clanwort: `ergebnis` = begonnen | geloest | verloren. */
  'wortspiel_runde',
  /** Kartenmanufaktur, `modus` = Aktionstyp aus dem festen Verzeichnis der Route. */
  'manufaktur_aktion',
  /** Ein Muenz-Code ist eingeloest (src/muenzcodes.ts) — ohne Code, ohne Betrag. */
  'code_eingeloest',
  /** Ein Aktionscode ist eingeloest (Adventskalender, src/muenzcodes.ts) — ohne Code, ohne Belohnung. */
  'aktionscode_eingeloest',
  /** Flying Bro: ein gemeldeter Versuch, `ergebnis` = geschafft | verloren — ohne Level, ohne Punkte. */
  'flyingbro_versuch',
  /**
   * Der Client ist gestartet (05.12.2026, http/statistik-routen.ts), `modus` =
   * web | ios | android, `ergebnis` = Herkunftstopf (seit 11.12.2026, siehe
   * `QUELLEN` in statistik-routen.ts; leer bei aelteren Clients). Der einzige Zaehler, den der Client selbst ausloest —
   * ohne Kennung, wie der Besuch bei `herkunft_zaehler`. Neuladen zaehlt neu.
   */
  'besuch',
  /** Ein Spiel wurde im Hub geoeffnet, `spiel` aus dem festen Verzeichnis (statistik-routen.ts). Auch rein lokale. */
  'spiel_geoeffnet',
  /** Ein Kalendertuerchen ging auf diesem Geraet zum ersten Mal auf, `ergebnis` = Tag 1–24. */
  'kalender_tuer',
  // --- Trichter (11.12.2026, docs/TRACKING.md) -------------------------------
  // Robin wollte wissen, wo Neue haengen bleiben und wie lang ihr Weg bis zum
  // ersten Spiel ist. Am 11.12. hing jemand an der Mailbestaetigung, und das
  // liess sich nur noch aus den Railway-Zugriffen zusammensuchen. Alles hier
  // bleibt Stufe 0: Summen, Konstanten, keine Kennung.
  /**
   * Ein Schritt auf dem Weg vom Besuch zum Spiel, `modus` = Schritt aus
   * `TRICHTER_SCHRITTE` (http/statistik-routen.ts). Je Seitenaufruf hoechstens
   * einmal je Schritt — der Client merkt sich das im Speicher.
   */
  'trichter',
  /**
   * Das erste geoeffnete Spiel eines Seitenaufrufs: `spiel`, `modus` = Klick-
   * stufe, `ergebnis` = Zeitstufe seit dem Start. Nur Stufen, nie die Zahl —
   * eine genaue Klickzahl samt Sekunden waere schon fast ein Fingerabdruck.
   */
  'weg_bis_spiel',
  /**
   * Eine abgelehnte Anfrage an die Anmeldung, `modus` = Vorgang (login,
   * registrieren, bestaetigen, …), `ergebnis` = Fehlercode aus errors.ts. Ohne
   * Adresse: welche Huerde, nicht wer.
   */
  'anmelde_huerde',
  /** Eine Mailadresse ist bestaetigt — der Schritt nach `konto_erstellt` (registriert). */
  'mail_bestaetigt',
  /**
   * Erster Start einer frisch installierten App, `modus` = ios | android
   * (11.12.2026). Robin wollte Downloads direkt sehen; App Store Connect
   * liefert sie erst am Folgetag (bro-server). Gezaehlt wird, wer die App
   * auch oeffnet — der Bestand, der per Update kommt, nicht (der Client
   * erkennt ihn an der vorhandenen Sitzung).
   */
  'app_installiert',
] as const;
export type Metrik = (typeof METRIKEN)[number];

/**
 * Wie eine Partie geendet hat.
 *
 *   - `abgeschlossen`: regulaer zu Ende (auch die Uebungsrunde nach ihrer
 *     einen Runde).
 *   - `abgebrochen`: aufgeloest, weil jemand ging, ein Bot scheiterte, der
 *     Solotisch verworfen wurde oder der Tisch einen Tag stillstand.
 *   - `verbindung_verloren`: alle Menschen offline, der Tisch hat aufgegeben.
 */
export type Ausgang = 'abgeschlossen' | 'abgebrochen' | 'verbindung_verloren';

export type Kontoart = 'gast' | 'registriert';

/**
 * Was fuer ein Tisch das war — EINE Spalte, deshalb mit Vorrang von oben nach
 * unten: Eine Uebungsrunde sitzt auch mit Bots, ein Clantisch kann Bots
 * haben. `privat` ist `on_request`, also auch der Tisch der Mitspielersuche,
 * sofern dort niemand fehlte (sonst `mit_bots`).
 */
export type Tischart = 'uebung' | 'clan' | 'mit_bots' | 'oeffentlich' | 'privat';

export function tischart(tisch: {
  readonly visibility: s.TableVisibility;
  readonly uebung: boolean;
  readonly mitBots: boolean;
}): Tischart {
  if (tisch.uebung) return 'uebung';
  if (tisch.visibility === 'club_only') return 'clan';
  if (tisch.mitBots) return 'mit_bots';
  return tisch.visibility === 'public' ? 'oeffentlich' : 'privat';
}

/** Wie eine Wortspiel-Runde steht: angefangen, oder vom Server entschieden. */
export type Wortausgang = 'begonnen' | 'geloest' | 'verloren';

/**
 * Was in die drei Spalten darf. Jeder Wert ist ein Bezeichner aus dem Code
 * oder aus einem gegen das Modul geprueften Regelsatz — die einzigen
 * Zeichenketten aus einem Regelsatz laufen durch `regelAbweichungen`, die
 * Freitext und Kennungslisten aussiebt.
 */
/**
 * Eine Spielkennung aus dem Hub, gegen das feste Verzeichnis geprueft
 * (http/statistik-routen.ts, `spielKennung`). Nur dort entsteht der Typ —
 * so landet in `spiel` weiter nichts, was nicht im Code steht.
 */
export type SpielImHub = string & { readonly __imVerzeichnis: true };

export interface Dimensionen {
  readonly spiel?: GameId | MinispielId | 'browort' | 'clanwort' | SpielImHub;
  readonly modus?: Tischart | Kontoart | string;
  readonly ergebnis?: Ausgang | Wortausgang | BotLevel | 'an' | 'aus' | string;
}

interface Zeile {
  datum: string;
  metrik: Metrik;
  spiel: string;
  modus: string;
  ergebnis: string;
  wert: number;
}

/**
 * Obergrenze fuer verschiedene Schluessel im Puffer. Im Betrieb sind es ein
 * paar Hundert am Tag; mehr gibt es nur, wenn die Datenbank tagelang nicht
 * schreibt und der Puffer alles zurueckbehaelt. Dann lieber Zaehlung
 * verlieren als Speicher.
 */
export const PUFFER_HOECHSTENS = 10_000;

const puffer = new Map<string, Zeile>();
let ueberlaufGemeldet = false;

function aufnehmen(zeile: Zeile): void {
  const schluessel = [zeile.datum, zeile.metrik, zeile.spiel, zeile.modus, zeile.ergebnis].join(
    '\u0000',
  );
  const da = puffer.get(schluessel);
  if (da) {
    da.wert += zeile.wert;
    return;
  }
  if (puffer.size >= PUFFER_HOECHSTENS) {
    if (!ueberlaufGemeldet) {
      ueberlaufGemeldet = true;
      // eslint-disable-next-line no-console
      console.error(`Statistik: Puffer voll (${PUFFER_HOECHSTENS}), neue Schluessel verworfen`);
    }
    return;
  }
  puffer.set(schluessel, { ...zeile });
}

/**
 * Zaehlt `n` fuer die Metrik am heutigen Tag (Berlin). Schreibt nicht selbst
 * — siehe `statistikSchreiben` — und wirft nie.
 */
export function zaehle(metrik: Metrik, dim: Dimensionen = {}, n = 1, jetzt = new Date()): void {
  try {
    if (!Number.isSafeInteger(n) || n <= 0) return;
    aufnehmen({
      datum: heute(jetzt),
      metrik,
      spiel: dim.spiel ?? '',
      modus: dim.modus ?? '',
      ergebnis: dim.ergebnis ?? '',
      wert: n,
    });
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error(`Statistik (${metrik}):`, err);
  }
}

/**
 * Wie `zaehle`, aber nur, wenn das Konto nicht zum Team gehoert
 * (src/teamkonten.ts). Fuer alles, was genau einer Person geschieht.
 */
export function zaehleFuer(
  accountId: string | null | undefined,
  metrik: Metrik,
  dim: Dimensionen = {},
  n = 1,
  jetzt = new Date(),
): void {
  if (istTeam(accountId)) return;
  zaehle(metrik, dim, n, jetzt);
}

/**
 * Am Tisch: nur zaehlen, wenn dort nicht ausschliesslich Team sitzt.
 * `konten` sind die Menschen (ohne Bots und Hausspieler).
 */
export function zaehleAmTisch(
  konten: readonly (string | null | undefined)[],
  metrik: Metrik,
  dim: Dimensionen = {},
): void {
  if (nurTeam(konten)) return;
  zaehle(metrik, dim);
}

/**
 * Den Puffer per Upsert ablegen. Schlaegt das fehl, wandert alles zurueck in
 * den Puffer und kommt beim naechsten Takt wieder — die Summen addieren sich
 * dort zu dem, was inzwischen dazukam. Wirft nie.
 *
 * Der Puffer wird VOR dem Schreiben geleert: Was waehrenddessen gezaehlt wird,
 * landet im naechsten Takt und nicht doppelt.
 */
export async function statistikSchreiben(db: Db): Promise<void> {
  if (puffer.size === 0) return;
  const zeilen = [...puffer.values()];
  puffer.clear();
  ueberlaufGemeldet = false;

  const t = s.statsTag;
  try {
    await db
      .insert(t)
      .values(zeilen)
      .onConflictDoUpdate({
        target: [t.datum, t.metrik, t.spiel, t.modus, t.ergebnis],
        set: { wert: sql`${t.wert} + excluded.wert` },
      });
  } catch (err) {
    for (const zeile of zeilen) aufnehmen(zeile);
    // eslint-disable-next-line no-console
    console.error(`Statistik: ${zeilen.length} Zeilen nicht geschrieben, naechster Versuch im Takt:`, err);
  }
}

/** Nur fuer Tests: Was liegt gerade im Puffer? */
export function pufferStand(): readonly Readonly<Zeile>[] {
  return [...puffer.values()];
}

// ---------------------------------------------------------------------------
// Aktive Konten
// ---------------------------------------------------------------------------

/*
 * Wer heute schon vermerkt ist. Nur damit nicht jede Anfrage eine Schreib-
 * abfrage kostet — die Wahrheit steht in `account.zuletzt_aktiv`, und die
 * bedingte Aktualisierung unten zaehlt jedes Konto je Tag hoechstens einmal,
 * auch ueber Neustarts und mehrere Prozesse hinweg. Der Satz lebt nur bis
 * Mitternacht und nie auf der Platte.
 */
let vermerktTag = '';
const vermerkt = new Set<string>();

/**
 * Ein Konto hat eine angemeldete Anfrage gestellt (auth/service.ts,
 * `sessionFromToken` — HTTP wie WebSocket).
 *
 * Statt eines naechtlichen Zaehllaufs zaehlt der Uebergang selbst: Springt
 * `zuletzt_aktiv` auf heute, ist das Konto heute neu aktiv. Das Ergebnis ist
 * dieselbe Zahl, die ein Lauf um Mitternacht ermitteln wuerde, braucht aber
 * keinen Zeitplan, der einen Neustart um 00:01 verpassen koennte. Wirft nie.
 */
export async function aktivVermerken(db: Db, accountId: string, jetzt = new Date()): Promise<void> {
  const tag = heute(jetzt);
  if (tag !== vermerktTag) {
    vermerktTag = tag;
    vermerkt.clear();
  }
  if (vermerkt.has(accountId)) return;
  vermerkt.add(accountId);

  try {
    const neu = await db
      .update(s.account)
      .set({ zuletztAktiv: tag })
      .where(
        and(
          eq(s.account.id, accountId),
          or(isNull(s.account.zuletztAktiv), ne(s.account.zuletztAktiv, tag)),
        ),
      )
      .returning({ id: s.account.id });
    // `zuletzt_aktiv` ruecken auch Team-Konten nach — nur gezaehlt werden sie nicht.
    if (neu.length > 0) zaehleFuer(accountId, 'aktive_konten', {}, 1, jetzt);
  } catch (err) {
    // Beim naechsten Mal noch einmal versuchen, statt den Tag zu verlieren.
    vermerkt.delete(accountId);
    // eslint-disable-next-line no-console
    console.error('Statistik (aktive_konten):', err);
  }
}

// ---------------------------------------------------------------------------
// Partiestart: Tisch, Spieler, Bots, Regelsatz
// ---------------------------------------------------------------------------

/**
 * Schluessel, die zwar im Regelsatz stehen, aber keine Regel sind: Kennung
 * und Anzeigename (Freitext!), Version, die vom Tisch ueberschriebenen
 * Groessen und das Uebungsmerkmal, das schon `Tischart` traegt.
 */
const KEINE_REGEL = new Set(['id', 'name', 'version', 'tableSize', 'rounds', 'training']);

/**
 * So sieht ein Wert aus, der als Dimension taugt: ein Bezeichner wie
 * `with9`, `redealAndBock`, `nebel`. Alles andere — Leerzeichen, Umlaute,
 * Ueberlaenge — ist kein Aufzaehlungswert, sondern Text, und bleibt draussen.
 */
const BEZEICHNER = /^[A-Za-z][A-Za-z0-9_-]{0,31}$/;

export interface RegelAbweichung {
  readonly schluessel: string;
  readonly wert: string;
}

/**
 * Wo weicht ein Regelsatz vom Vorgabesatz des Moduls ab? Rein und
 * spielblind — die Form der Vorgabe entscheidet, wie verglichen wird:
 *
 *   - Wahrheitswert: `an` / `aus`.
 *   - Zahl: `kleiner` / `groesser` als die Vorgabe. Keine Rohwerte: Ein
 *     Startkapital von 137 waere eine Spalte, die sich jeder selbst fuellt.
 *   - Zeichenkette (oder Vorgabe `null`, Partykiste `paket`): der Wert, wenn
 *     er wie ein Bezeichner aussieht — gueltige Werte prueft vorher das Modul.
 *   - Liste von Zeichenketten: weicht die Menge ab, je Element eine Zeile.
 *   - Alles andere (Objekte, Schluessel ohne Vorgabe wie bei Golf und
 *     BroChess, deren Vorgabe leer ist): nicht gezaehlt. Lieber eine Luecke
 *     als eine Spalte, in der Freitext oder Upload-Kennungen landen.
 */
export function regelAbweichungen(config: unknown, vorgabe: unknown): RegelAbweichung[] {
  if (!istObjekt(config) || !istObjekt(vorgabe)) return [];
  const ab: RegelAbweichung[] = [];
  for (const [schluessel, standard] of Object.entries(vorgabe)) {
    if (KEINE_REGEL.has(schluessel) || !(schluessel in config)) continue;
    const wert = config[schluessel];
    if (typeof standard === 'boolean') {
      if (typeof wert === 'boolean' && wert !== standard) {
        ab.push({ schluessel, wert: wert ? 'an' : 'aus' });
      }
    } else if (typeof standard === 'number') {
      if (typeof wert === 'number' && Number.isFinite(wert) && wert !== standard) {
        ab.push({ schluessel, wert: wert < standard ? 'kleiner' : 'groesser' });
      }
    } else if (typeof standard === 'string' || standard === null) {
      if (typeof wert === 'string' && wert !== standard && BEZEICHNER.test(wert)) {
        ab.push({ schluessel, wert });
      }
    } else if (Array.isArray(standard) && standard.every((x) => typeof x === 'string')) {
      if (!Array.isArray(wert) || !wert.every((x) => typeof x === 'string')) continue;
      const gleich =
        new Set(wert).size === new Set(standard).size && wert.every((x) => standard.includes(x));
      if (gleich) continue;
      for (const element of new Set(wert)) {
        if (BEZEICHNER.test(element)) ab.push({ schluessel, wert: element });
      }
    }
  }
  return ab;
}

function istObjekt(wert: unknown): wert is Record<string, unknown> {
  return typeof wert === 'object' && wert !== null && !Array.isArray(wert);
}

/**
 * Eine Partie an einem Servertisch ist losgegangen (runtime/party.ts, nur
 * beim echten Start, nie beim Wiederaufnehmen). Alles, was der Start ueber
 * den Tisch weiss, in einem Zug — und alles hinter einem Fang: Ein
 * Regelsatz, der hier unerwartet aussieht, darf den Start nicht kosten.
 */
export function partieBeginnZaehlen(start: {
  readonly spiel: GameId;
  readonly tischart: Tischart;
  /** Konten der Menschen am Tisch (ohne Bots und Hausspieler) — nur fuer den Team-Abzug, nie gespeichert. */
  readonly konten: readonly (string | null)[];
  /** Bot-Stufe, wenn mindestens ein Sitz von Anfang an ein Bot ist. */
  readonly botStufe: BotLevel | null;
  readonly config: unknown;
  readonly vorgabe: unknown;
}): void {
  try {
    const { spiel } = start;
    // Ein Tisch nur mit Team ist kein Spielbetrieb (src/teamkonten.ts).
    if (nurTeam(start.konten)) return;
    const dim = { spiel, modus: start.tischart };
    zaehle('online_runde_gestartet', dim);
    zaehle('online_spieler', dim, ohneTeam(start.konten));
    if (start.botStufe) zaehle('bot_stufe', { spiel, ergebnis: start.botStufe });

    for (const { schluessel, wert } of regelAbweichungen(start.config, start.vorgabe)) {
      zaehle('regel_variante', { spiel, modus: schluessel, ergebnis: wert });
    }

    if (spiel === 'partykiste' && istObjekt(start.config)) {
      const { minispiele, trinkmodus } = start.config;
      if (Array.isArray(minispiele)) {
        // Gegen das Verzeichnis des Moduls: `spiel` bekommt nur, was es dort gibt.
        for (const id of new Set(minispiele)) {
          if (MINISPIELE.includes(id as MinispielId)) {
            zaehle('minispiel_gespielt', { spiel: id as MinispielId });
          }
        }
      }
      if (typeof trinkmodus === 'boolean') {
        zaehle('partykiste_trinkmodus', { ergebnis: trinkmodus ? 'an' : 'aus' });
      }
    }
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('Statistik (Partiestart):', err);
  }
}
