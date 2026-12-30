/**
 * News-Fenster auf dem Start (30.12.2026).
 *
 * Das Team legt im brotool (Spielen → News) eine News an, und jedes Konto
 * sieht sie beim naechsten Oeffnen von Webseite oder App genau einmal. Dafuer
 * muss nichts ausgeliefert werden: Der Inhalt steht in der Datenbank, der
 * Client fragt beim Oeffnen danach (`client/src/news/`).
 *
 * Hier liegen Pruefung, Auswahl und Zaehlung; die Routen in
 * `http/news-routen.ts`, die Beschreibung in `docs/TEAM-SCHNITTSTELLE.md`.
 */

import { and, desc, eq, gt, isNotNull, isNull, lte, or, sql } from 'drizzle-orm';
import type { GameId } from '@brauweg/game-api';

import { BILD_DATA_URL, bytesAusDataUrl, istEchtesBild } from './bilder.js';
import type { Db } from './db/types.js';
import * as s from './db/schema.js';
import { badRequest } from './errors.js';
import { freigabeAuf, registry, type Plattform } from './games/registry.js';
import { imUmfang, type Umfang } from './umfang.js';

/** Mehr Fenster hintereinander klickt niemand mehr bewusst weg; der Rest kommt beim naechsten Oeffnen. */
export const MAX_NEWS_ZUGLEICH = 3;

/** Laenge der data-URL. Das brotool verkleinert vorher, das hier ist die Grenze gegen Versehen. */
export const NEWS_BILD_MAX = 2_000_000;

export const NEWS_PLATTFORMEN = ['web', 'ios', 'android'] as const;
export type NewsPlattform = (typeof NEWS_PLATTFORMEN)[number];

/** Die Reiter des Hubs, zu denen ein Knopf fuehren darf (`Tab` in client/src/screens/GameSelect.tsx). */
export const NEWS_REITER = ['shop', 'cup', 'blatt', 'clan', 'profil'] as const;

/** Spiele, die allein und ohne Modul laufen, aber einen eigenen Einstieg haben. */
const SOLO = ['kartenmanufaktur', 'browort', 'prosubway', 'flyingbro', 'brosiedler'] as const;

/** Historisch heisst iOS im Server `app` (games/registry.ts); im brotool steht, was ein Mensch versteht. */
export function newsPlattform(plattform: Plattform): NewsPlattform {
  return plattform === 'app' ? 'ios' : plattform;
}

/** Alle Spiele, zu denen ein Knopf fuehren kann — fuer die Auswahl im brotool. */
export function newsSpiele(): string[] {
  return [...registry.all().map((meta) => meta.id as string), ...SOLO];
}

/**
 * Ein Knopfziel: ein Spiel, ein Reiter oder eine https-Adresse.
 *
 * Alles andere faellt hier durch, vor allem `javascript:` — das Ziel landet im
 * Client als `href`.
 */
export function istZiel(ziel: string): boolean {
  if (ziel.startsWith('spiel:')) return newsSpiele().includes(ziel.slice(6));
  if (ziel.startsWith('reiter:')) return (NEWS_REITER as readonly string[]).includes(ziel.slice(7));
  if (!ziel.startsWith('https://')) return false;
  try {
    return new URL(ziel).hostname.includes('.');
  } catch {
    return false;
  }
}

/**
 * Fuehrt der Knopf hier irgendwohin? Eine News fuer alle Plattformen kann ein
 * Spiel nennen, das es in der App oder in diesem Umfang nicht gibt. Dann faellt
 * der Knopf weg statt ins Leere zu fuehren (DESIGN.md: keine toten Knoepfe).
 */
function zielHier(ziel: string | null, plattform: Plattform, umfang: Umfang): string | null {
  if (!ziel?.startsWith('spiel:')) return ziel;
  const spiel = ziel.slice(6);
  if ((SOLO as readonly string[]).includes(spiel)) {
    // Flying Bro laeuft quer, die App nur hochkant (GameSelect, `soloStarten`).
    if (spiel === 'flyingbro' && plattform !== 'web') return null;
    return imUmfang(umfang, spiel) ? ziel : null;
  }
  return freigabeAuf(spiel as GameId, plattform, umfang) === 'spielbar' ? ziel : null;
}

export interface NewsEingabe {
  readonly titel: string;
  readonly text: string;
  readonly titelEn: string | null;
  readonly textEn: string | null;
  readonly knopf: string | null;
  readonly knopfEn: string | null;
  readonly ziel: string | null;
  /** `undefined` laesst das Bild, wie es ist, `null` nimmt es weg. */
  readonly bild?: string | null;
  readonly plattformen: readonly NewsPlattform[];
  readonly aktiv: boolean;
  readonly von: Date | null;
  readonly bis: Date | null;
}

export interface TeamNews extends Omit<NewsEingabe, 'bild' | 'von' | 'bis'> {
  readonly id: string;
  readonly hatBild: boolean;
  readonly von: string | null;
  readonly bis: string | null;
  readonly erstellt: string;
  readonly gesehen: number;
  readonly geklickt: number;
}

/** Eine News, wie der Client sie zeigt. `en` ist `null`, wenn es keine Uebersetzung gibt. */
export interface NewsAnzeige {
  readonly id: string;
  readonly de: NewsText;
  readonly en: NewsText | null;
  readonly ziel: string | null;
  readonly bild: string | null;
}
export interface NewsText {
  readonly titel: string;
  readonly text: string;
  readonly knopf: string | null;
}

/** 400 und nicht 404: 404 heisst an der Team-Schnittstelle „Schluessel falsch". */
const unbekannt = () => badRequest('newsUnbekannt');

function pruefe(e: NewsEingabe): void {
  if (e.bild && (e.bild.length > NEWS_BILD_MAX || !BILD_DATA_URL.test(e.bild) || !istEchtesBild(e.bild))) {
    throw badRequest('newsBild');
  }
  if (e.ziel !== null && !istZiel(e.ziel)) throw badRequest('newsZiel');
  // Ein Knopf ohne Ziel und ein Ziel ohne Knopf sind beides halbe Sachen.
  if ((e.knopf === null) !== (e.ziel === null)) throw badRequest('newsKnopf');
  if (e.von && e.bis && e.bis <= e.von) throw badRequest('newsZeitraum');
}

/** Alles ausser dem Bild: Zwanzig Bilder zu je einer halben Million Zeichen braucht keine Liste. */
const FELDER = {
  id: s.news.id,
  titel: s.news.titel,
  text: s.news.text,
  titelEn: s.news.titelEn,
  textEn: s.news.textEn,
  knopf: s.news.knopf,
  knopfEn: s.news.knopfEn,
  ziel: s.news.ziel,
  hatBild: sql<boolean>`${s.news.bild} is not null`,
  plattformen: s.news.plattformen,
  aktiv: s.news.aktiv,
  von: s.news.von,
  bis: s.news.bis,
  erstellt: s.news.erstellt,
  geaendert: s.news.geaendert,
};

/**
 * Die letzten News mit Stand. Gezaehlt werden nur Konten ausserhalb des Teams,
 * wie ueberall in der Statistik (teamkonten.ts).
 */
export async function teamNews(db: Db, id?: string): Promise<TeamNews[]> {
  const zaehlt = sql`${s.account.id} is not null`;
  const zeilen = await db
    .select({
      ...FELDER,
      gesehen: sql<number>`count(*) filter (where ${zaehlt})::int`,
      geklickt: sql<number>`count(*) filter (where ${zaehlt} and ${s.newsGesehen.geklickt})::int`,
    })
    .from(s.news)
    .leftJoin(s.newsGesehen, eq(s.newsGesehen.newsId, s.news.id))
    .leftJoin(
      s.account,
      and(eq(s.account.id, s.newsGesehen.accountId), eq(s.account.team, false), eq(s.account.isStaff, false)),
    )
    .where(id ? eq(s.news.id, id) : undefined)
    .groupBy(s.news.id)
    .orderBy(desc(s.news.erstellt))
    .limit(200);
  return zeilen.map(({ geaendert: _, ...z }) => ({
    ...z,
    hatBild: Boolean(z.hatBild),
    plattformen: z.plattformen as NewsPlattform[],
    von: z.von?.toISOString() ?? null,
    bis: z.bis?.toISOString() ?? null,
    erstellt: z.erstellt.toISOString(),
  }));
}

export async function legeNewsAn(db: Db, eingabe: NewsEingabe): Promise<TeamNews> {
  pruefe(eingabe);
  const [zeile] = await db
    .insert(s.news)
    .values({ ...eingabe, plattformen: [...eingabe.plattformen] })
    .returning({ id: s.news.id });
  return (await teamNews(db, zeile!.id))[0]!;
}

/** Aendert den Inhalt. Wer sie schon gesehen hat, sieht sie nicht noch einmal. */
export async function aendereNews(db: Db, id: string, eingabe: NewsEingabe): Promise<TeamNews> {
  pruefe(eingabe);
  await db
    .update(s.news)
    // drizzle laesst `undefined` weg — genau das, was `bild` ohne Angabe heissen soll.
    .set({ ...eingabe, plattformen: [...eingabe.plattformen], geaendert: new Date() })
    .where(eq(s.news.id, id));
  const [stand] = await teamNews(db, id);
  if (!stand) throw unbekannt();
  return stand;
}

export async function schalteNews(db: Db, id: string, aktiv: boolean): Promise<TeamNews> {
  await db.update(s.news).set({ aktiv, geaendert: new Date() }).where(eq(s.news.id, id));
  const [stand] = await teamNews(db, id);
  if (!stand) throw unbekannt();
  return stand;
}

export async function loescheNews(db: Db, id: string): Promise<void> {
  const weg = await db.delete(s.news).where(eq(s.news.id, id)).returning({ id: s.news.id });
  if (weg.length === 0) throw unbekannt();
}

export async function newsBildRoh(db: Db, id: string): Promise<string | null> {
  const [zeile] = await db.select({ bild: s.news.bild }).from(s.news).where(eq(s.news.id, id));
  return zeile?.bild ?? null;
}

/** Das Bild fuer den Browser. Von einem Entwurf gibt es keins: Die Route kennt kein Konto. */
export async function newsBild(db: Db, id: string): Promise<{ typ: string; bytes: Buffer } | null> {
  const [zeile] = await db
    .select({ bild: s.news.bild })
    .from(s.news)
    .where(and(eq(s.news.id, id), eq(s.news.aktiv, true), isNotNull(s.news.bild)));
  return zeile?.bild ? bytesAusDataUrl(zeile.bild) : null;
}

/** Was dieses Konto jetzt zu sehen bekommt, die neueste zuerst. */
export async function offeneNews(
  db: Db,
  accountId: string,
  plattform: Plattform,
  umfang: Umfang,
  jetzt = new Date(),
): Promise<NewsAnzeige[]> {
  const zeilen = await db
    .select(FELDER)
    .from(s.news)
    .leftJoin(s.newsGesehen, and(eq(s.newsGesehen.newsId, s.news.id), eq(s.newsGesehen.accountId, accountId)))
    .where(
      and(
        eq(s.news.aktiv, true),
        isNull(s.newsGesehen.newsId),
        or(isNull(s.news.von), lte(s.news.von, jetzt)),
        or(isNull(s.news.bis), gt(s.news.bis, jetzt)),
        sql`${newsPlattform(plattform)} = any(${s.news.plattformen})`,
      ),
    )
    // Eine geplante News ist so neu wie ihr Beginn, nicht wie ihr Entwurf.
    .orderBy(desc(sql`coalesce(${s.news.von}, ${s.news.erstellt})`))
    .limit(MAX_NEWS_ZUGLEICH);
  return zeilen.map((z) => {
    const ziel = zielHier(z.ziel, plattform, umfang);
    return {
      id: z.id,
      de: { titel: z.titel, text: z.text, knopf: ziel ? z.knopf : null },
      en: z.titelEn && z.textEn ? { titel: z.titelEn, text: z.textEn, knopf: ziel ? z.knopfEn : null } : null,
      ziel,
      // Die Marke wechselt mit jeder Aenderung, sonst zeigte der Browser das alte Bild weiter.
      bild: z.hatBild ? `/api/news/${z.id}/bild?v=${z.geaendert.getTime()}` : null,
    };
  });
}

/**
 * Geschlossen oder angetippt. Zweimal ist kein Fehler, und auch nicht eine
 * News, die inzwischen geloescht ist: Der Spieler hatte sie nur noch offen.
 */
export async function newsGesehen(db: Db, accountId: string, id: string, geklickt: boolean): Promise<void> {
  // `insert … select`: Ein Fremdschluesselfehler bei geloeschter News waere ein 500.
  await db.execute(sql`
    insert into ${s.newsGesehen} ("news_id", "account_id", "geklickt")
    select ${s.news.id}, ${accountId}::uuid, ${geklickt}::boolean from ${s.news} where ${s.news.id} = ${id}::uuid
    on conflict ("news_id", "account_id")
    do update set "geklickt" = ${s.newsGesehen}."geklickt" or excluded."geklickt"
  `);
}
