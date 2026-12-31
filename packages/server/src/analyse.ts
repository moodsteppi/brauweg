/**
 * Nutzungsanalyse mit Einwilligung — Tracking Stufe 2 (11.12.2026).
 *
 * Stufe 0/1 (statistik.ts) zaehlt fuer alle, ohne Kennung, nur Summen. Damit
 * sieht man, DASS von hundert Besuchern acht ein Konto anlegen, aber nicht,
 * WIE der Weg der anderen 92 aussah. Robin: „wissen, wie viele Klicks sie
 * brauchen, bis sie spielen … wollen ja richtig optimieren“. Das geht nur mit
 * Einzelwegen, und Einzelwege sind ein Protokoll — also nur, wer im Banner
 * „Zulassen“ gewaehlt hat (Art. 6 Abs. 1 lit. a DSGVO, § 25 Abs. 1 TDDDG fuer
 * die Geraetekennung im Speicher).
 *
 * Bewusst in der eigenen Datenbank statt bei einem Analysedienst: kein
 * Drittanbieter, keine Uebermittlung, kein Auftragsverarbeitungsvertrag, und
 * die Datenschutzerklaerung kann weiter „keine Analysedienste Dritter“ sagen.
 *
 * Was gespeichert wird, ist eng begrenzt (`ANALYSE_ARTEN`, Laengen unten):
 * welche Ansicht, welcher Knopf (seine Beschriftung), welcher Trichterschritt,
 * welches Spiel. Keine Eingaben aus Formularen, keine Namen, keine Chats — der
 * Client liest nur Knopfbeschriftungen und `data-analyse`-Namen.
 *
 * Aufbewahrung 90 Tage (`analyseAufraeumen`, stuendlich aus index.ts). Mit dem
 * Konto geht alles, was angemeldet entstand (cascade); der Widerruf im Banner
 * loescht alles zur Geraetekennung (`analyseWiderruf`).
 */

import { and, count, desc, eq, gte, inArray, lt, min, max, sql } from 'drizzle-orm';

import type { Db } from './db/types.js';
import * as s from './db/schema.js';

export const ANALYSE_ARTEN = ['ansicht', 'klick', 'schritt', 'spiel', 'fehler'] as const;
export type AnalyseArt = (typeof ANALYSE_ARTEN)[number];

/** Aufbewahrung. Laenger braucht kein Trichter; kuerzer machte Wochenvergleiche unmoeglich. */
export const AUFBEWAHRUNG_TAGE = 90;
/** Hoechstens so viele Ereignisse je Sendung — der Client schickt alle paar Sekunden. */
export const EREIGNISSE_JE_SENDUNG = 60;

export interface AnalyseEingang {
  readonly geraet: string;
  readonly sitzung: string;
  readonly plattform: string;
  readonly quelle?: string | undefined;
  readonly ereignisse: readonly {
    readonly t: number;
    readonly art: AnalyseArt;
    readonly name: string;
    readonly wert?: string | undefined;
  }[];
}

/**
 * Speichert eine Sendung. Zeitstempel kommen vom Geraet (die Reihenfolge eines
 * Weges zaehlt auf die Sekunde), werden aber auf ±1 Tag um jetzt geklemmt —
 * eine falsch gestellte Uhr soll keine Sitzung ins Jahr 1970 legen.
 */
export async function analyseSpeichern(
  db: Db,
  eingang: AnalyseEingang,
  accountId: string | null,
  jetzt = new Date(),
): Promise<number> {
  const tag = 86_400_000;
  const zeilen = eingang.ereignisse.slice(0, EREIGNISSE_JE_SENDUNG).map((e) => {
    const t = Math.abs(e.t - jetzt.getTime()) > tag ? jetzt.getTime() : e.t;
    return {
      geraet: eingang.geraet,
      sitzung: eingang.sitzung,
      accountId,
      zeit: new Date(t),
      art: e.art,
      name: e.name,
      wert: e.wert ?? null,
      plattform: eingang.plattform,
      quelle: eingang.quelle ?? null,
    };
  });
  if (zeilen.length === 0) return 0;
  await db.insert(s.analyseEreignis).values(zeilen);
  return zeilen.length;
}

/** Widerruf: alles zu dieser Geraetekennung weg, sofort. */
export async function analyseWiderruf(db: Db, geraet: string): Promise<void> {
  await db.delete(s.analyseEreignis).where(eq(s.analyseEreignis.geraet, geraet));
}

/** Loescht, was aelter als die Aufbewahrung ist. Nie ein Fehler nach aussen. */
export async function analyseAufraeumen(db: Db, jetzt = new Date()): Promise<void> {
  try {
    const grenze = new Date(jetzt.getTime() - AUFBEWAHRUNG_TAGE * 86_400_000);
    await db.delete(s.analyseEreignis).where(lt(s.analyseEreignis.zeit, grenze));
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('analyseAufraeumen:', err);
  }
}

// ---------------------------------------------------------------------------
// Auswertung fuer das Team (GET /api/analyse/uebersicht, /api/analyse/sitzung/:id)
// ---------------------------------------------------------------------------

export interface SitzungKurz {
  readonly sitzung: string;
  readonly geraet: string;
  readonly beginn: string;
  readonly ende: string;
  readonly ereignisse: number;
  readonly klicks: number;
  readonly plattform: string;
  readonly quelle: string | null;
  readonly angemeldet: boolean;
  /** Klicks bis zum ersten `spiel`-Ereignis, null wenn keins kam. */
  readonly klicksBisSpiel: number | null;
  /** Sekunden bis zum ersten `spiel`-Ereignis. */
  readonly sekundenBisSpiel: number | null;
  /** Die Trichterschritte dieser Sitzung in ihrer Reihenfolge. */
  readonly schritte: readonly string[];
}

export interface AnalyseUebersicht {
  readonly tage: number;
  readonly sitzungen: number;
  readonly geraete: number;
  readonly mitSpiel: number;
  readonly klicksBisSpielMedian: number | null;
  readonly sekundenBisSpielMedian: number | null;
  /** Die haeufigsten Knoepfe: Name → Anzahl. */
  readonly knoepfe: readonly { readonly name: string; readonly anzahl: number }[];
  /** Die haeufigsten Ansichten. */
  readonly ansichten: readonly { readonly name: string; readonly anzahl: number }[];
  /** Die letzten Sitzungen, neueste zuerst. */
  readonly letzte: readonly SitzungKurz[];
}

function median(werte: number[]): number | null {
  if (werte.length === 0) return null;
  const sortiert = [...werte].sort((a, b) => a - b);
  const mitte = Math.floor(sortiert.length / 2);
  return sortiert.length % 2 ? sortiert[mitte]! : Math.round((sortiert[mitte - 1]! + sortiert[mitte]!) / 2);
}

/** Verdichtet die Ereignisse einer Sitzung (zeitlich sortiert) zu einer Zeile. */
export function sitzungVerdichten(
  ereignisse: readonly { zeit: Date; art: string; name: string; plattform: string; quelle: string | null; geraet: string; sitzung: string; accountId: string | null }[],
): SitzungKurz | null {
  const erste = ereignisse[0];
  const letzte = ereignisse[ereignisse.length - 1];
  if (!erste || !letzte) return null;
  let klicks = 0;
  let klicksBisSpiel: number | null = null;
  let sekundenBisSpiel: number | null = null;
  const schritte: string[] = [];
  for (const e of ereignisse) {
    if (e.art === 'klick') klicks += 1;
    if (e.art === 'schritt' && !schritte.includes(e.name)) schritte.push(e.name);
    if (e.art === 'spiel' && klicksBisSpiel === null) {
      klicksBisSpiel = klicks;
      sekundenBisSpiel = Math.round((e.zeit.getTime() - erste.zeit.getTime()) / 1000);
    }
  }
  return {
    sitzung: erste.sitzung,
    geraet: erste.geraet,
    beginn: erste.zeit.toISOString(),
    ende: letzte.zeit.toISOString(),
    ereignisse: ereignisse.length,
    klicks,
    plattform: erste.plattform,
    quelle: erste.quelle,
    angemeldet: ereignisse.some((e) => e.accountId !== null),
    klicksBisSpiel,
    sekundenBisSpiel,
    schritte,
  };
}

/** Wie viele Sitzungen die Uebersicht hoechstens einzeln verdichtet. */
const SITZUNGEN_HOECHSTENS = 300;

export async function analyseUebersicht(db: Db, tage: number, jetzt = new Date()): Promise<AnalyseUebersicht> {
  const seit = new Date(jetzt.getTime() - tage * 86_400_000);
  const imZeitraum = gte(s.analyseEreignis.zeit, seit);

  const [zahlen] = await db
    .select({
      sitzungen: sql<number>`count(distinct ${s.analyseEreignis.sitzung})::int`,
      geraete: sql<number>`count(distinct ${s.analyseEreignis.geraet})::int`,
    })
    .from(s.analyseEreignis)
    .where(imZeitraum);

  const haeufigste = async (art: AnalyseArt) =>
    (
      await db
        .select({ name: s.analyseEreignis.name, anzahl: count() })
        .from(s.analyseEreignis)
        .where(and(imZeitraum, eq(s.analyseEreignis.art, art)))
        .groupBy(s.analyseEreignis.name)
        .orderBy(desc(count()))
        .limit(25)
    ).map((z) => ({ name: z.name, anzahl: Number(z.anzahl) }));

  // Die juengsten Sitzungen zuerst bestimmen, dann nur deren Ereignisse laden —
  // sonst zoege eine Woche mit vielen Besuchern alles auf einmal in den Speicher.
  const juengste = await db
    .select({ sitzung: s.analyseEreignis.sitzung, beginn: min(s.analyseEreignis.zeit), ende: max(s.analyseEreignis.zeit) })
    .from(s.analyseEreignis)
    .where(imZeitraum)
    .groupBy(s.analyseEreignis.sitzung)
    .orderBy(desc(max(s.analyseEreignis.zeit)))
    .limit(SITZUNGEN_HOECHSTENS);

  const ids = juengste.map((z) => z.sitzung);
  const roh =
    ids.length === 0
      ? []
      : await db
          .select()
          .from(s.analyseEreignis)
          .where(inArray(s.analyseEreignis.sitzung, ids))
          .orderBy(s.analyseEreignis.sitzung, s.analyseEreignis.zeit);

  const jeSitzung = new Map<string, typeof roh>();
  for (const z of roh) {
    const liste = jeSitzung.get(z.sitzung) ?? [];
    liste.push(z);
    jeSitzung.set(z.sitzung, liste);
  }
  const verdichtet = ids
    .map((id) => sitzungVerdichten(jeSitzung.get(id) ?? []))
    .filter((z): z is SitzungKurz => z !== null);

  const mitSpiel = verdichtet.filter((z) => z.klicksBisSpiel !== null);
  return {
    tage,
    sitzungen: zahlen?.sitzungen ?? 0,
    geraete: zahlen?.geraete ?? 0,
    mitSpiel: mitSpiel.length,
    klicksBisSpielMedian: median(mitSpiel.map((z) => z.klicksBisSpiel!)),
    sekundenBisSpielMedian: median(mitSpiel.map((z) => z.sekundenBisSpiel!)),
    knoepfe: await haeufigste('klick'),
    ansichten: await haeufigste('ansicht'),
    letzte: verdichtet.slice(0, 100),
  };
}

/**
 * Stufe 1 daneben: die Trichter-Summen aus `stats_tag` fuer denselben
 * Zeitraum — fuer ALLE Besucher, auch die, die abgelehnt haben. Die
 * Bildschirmansicht stellt beides nebeneinander.
 */
export interface TrichterSummen {
  readonly von: string;
  /** Metrik → Dimension (`modus`/`ergebnis` zusammengesetzt) → Summe. */
  readonly werte: Readonly<Record<string, Readonly<Record<string, number>>>>;
}

const TRICHTER_METRIKEN = [
  'besuch',
  'trichter',
  'konto_erstellt',
  'konto_upgrade',
  'mail_bestaetigt',
  'spiel_geoeffnet',
  'weg_bis_spiel',
  'anmelde_huerde',
  'online_runde_gestartet',
  'app_installiert',
] as const;

export async function trichterSummen(db: Db, von: string): Promise<TrichterSummen> {
  const zeilen = await db
    .select({
      metrik: s.statsTag.metrik,
      spiel: s.statsTag.spiel,
      modus: s.statsTag.modus,
      ergebnis: s.statsTag.ergebnis,
      wert: sql<number>`sum(${s.statsTag.wert})::bigint`,
    })
    .from(s.statsTag)
    .where(and(gte(s.statsTag.datum, von), inArray(s.statsTag.metrik, [...TRICHTER_METRIKEN])))
    .groupBy(s.statsTag.metrik, s.statsTag.spiel, s.statsTag.modus, s.statsTag.ergebnis);

  const werte: Record<string, Record<string, number>> = {};
  for (const z of zeilen) {
    // Pro Metrik die sprechende Dimension: Besuch nach Herkunft, Huerde nach
    // Vorgang/Code, Weg nach Klickstufe, der Rest nach `modus`.
    const schluessel =
      z.metrik === 'besuch'
        ? z.ergebnis || 'unbekannt'
        : z.metrik === 'anmelde_huerde'
          ? `${z.modus}/${z.ergebnis}`
          : z.metrik === 'spiel_geoeffnet'
            ? z.spiel
            : z.modus || 'gesamt';
    const metrik = (werte[z.metrik] ??= {});
    metrik[schluessel] = (metrik[schluessel] ?? 0) + Number(z.wert);
    // Besuche zusaetzlich nach Plattform: App gegen Webseite.
    if (z.metrik === 'besuch') {
      const p = (werte.besuch_plattform ??= {});
      p[z.modus || 'unbekannt'] = (p[z.modus || 'unbekannt'] ?? 0) + Number(z.wert);
    }
    // Die Zeitstufen des Weges zusaetzlich unter eigenem Namen.
    if (z.metrik === 'weg_bis_spiel') {
      const zeit = (werte.weg_bis_spiel_zeit ??= {});
      zeit[z.ergebnis] = (zeit[z.ergebnis] ?? 0) + Number(z.wert);
    }
  }
  return { von, werte };
}

export interface SitzungEreignis {
  readonly zeit: string;
  readonly art: string;
  readonly name: string;
  readonly wert: string | null;
}

export async function analyseSitzung(db: Db, sitzung: string): Promise<SitzungEreignis[]> {
  const zeilen = await db
    .select({
      zeit: s.analyseEreignis.zeit,
      art: s.analyseEreignis.art,
      name: s.analyseEreignis.name,
      wert: s.analyseEreignis.wert,
    })
    .from(s.analyseEreignis)
    .where(eq(s.analyseEreignis.sitzung, sitzung))
    .orderBy(s.analyseEreignis.zeit)
    .limit(2000);
  return zeilen.map((z) => ({ zeit: z.zeit.toISOString(), art: z.art, name: z.name, wert: z.wert }));
}
