/**
 * Tarnname für Admins (Robin, 10.12.2026).
 *
 * Admins (src/admin.ts) können in den Einstellungen ein Häkchen setzen. Dann
 * heißt ihr Konto ÜBERALL anders: am Tisch, in der Gruppe, in Freundeslisten,
 * Ranglisten und unten in der eigenen Anzeige — so lassen sich Videos unter
 * anderem Namen aufnehmen. Der Name ist der erste freie aus der eigenen Liste,
 * sonst ein Bot-Name (src/botnamen.ts), fest je Konto.
 *
 * Bis zum Abend des 10.12.2026 galt die Tarnung nur am Tisch und wechselte je
 * Tisch (Robin: „gilt das für den Account überall praktisch, geht das?“).
 * Dafür hätte jede Stelle, die einen Namen ausgibt, die Tarnung kennen
 * müssen — über dreißig Abfragen. Stattdessen tauscht der Server Anzeigename
 * und Profilbild AM KONTO und merkt sich die echten in `admin_tarnname`. Fällt
 * das Häkchen, kommen sie zurück.
 *
 * Zurückgesetzt wird nur, was die Tarnung selbst gesetzt hat: Hat jemand
 * zwischendurch ein neues Profilbild hochgeladen, bleibt es.
 */

import { and, eq, ne } from 'drizzle-orm';

import { BOTNAMEN } from './botnamen.js';
import type { Db } from './db/types.js';
import * as s from './db/schema.js';
import { conflict, notFound } from './errors.js';

/** Höchstens so viele eigene Namen, je höchstens so lang (passt aufs Namensschild wie die Bot-Namen). */
export const TARN_MAX_NAMEN = 30;
export const TARN_MAX_LAENGE = 16;

function streuwert(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * Reihenfolge der Kandidaten: erst die eigene Liste, wie eingetragen; ohne
 * Liste die Bot-Namen ab einer festen Stelle je Konto — so bleibt der Name über
 * Aus- und Einschalten derselbe, solange er frei ist.
 */
export function tarnKandidaten(accountId: string, eigene: readonly string[]): readonly string[] {
  if (eigene.length > 0) return eigene;
  const start = streuwert(`konto:${accountId}`) % BOTNAMEN.length;
  return [...BOTNAMEN.slice(start), ...BOTNAMEN.slice(0, start)];
}

/** Bereinigt eine eigene Liste: getrimmt, ohne Leere und Doppelte, gekürzt. */
export function saubereListe(namen: readonly string[]): string[] {
  const gesehen = new Set<string>();
  const aus: string[] = [];
  for (const roh of namen) {
    const name = roh.trim().slice(0, TARN_MAX_LAENGE);
    const schluessel = name.toLocaleLowerCase('de');
    if (name.length < 2 || gesehen.has(schluessel)) continue;
    gesehen.add(schluessel);
    aus.push(name);
    if (aus.length >= TARN_MAX_NAMEN) break;
  }
  return aus;
}

export interface TarnStand {
  readonly an: boolean;
  readonly eigene: readonly string[];
  /** Der Name, den das Konto gerade trägt — getarnt oder echt. */
  readonly name: string;
}

export async function tarnStand(db: Db, accountId: string): Promise<TarnStand> {
  const [konto] = await db.select({ name: s.account.displayName }).from(s.account).where(eq(s.account.id, accountId));
  if (!konto) throw notFound('accountUnknown');
  const [zeile] = await db
    .select({ an: s.adminTarnname.an, eigene: s.adminTarnname.eigene })
    .from(s.adminTarnname)
    .where(eq(s.adminTarnname.accountId, accountId));
  return { an: zeile?.an ?? false, eigene: zeile?.eigene ?? [], name: konto.name };
}

/**
 * Schaltet die Tarnung (oder ändert die Liste) und tauscht dabei Name und Bild
 * am Konto. Der Anzeigename ist eindeutig (`account_display_name_key`), also
 * nimmt die Tarnung nur einen Namen, den kein anderes Konto trägt.
 */
export async function tarnungSetzen(db: Db, accountId: string, an: boolean, rohListe: readonly string[]): Promise<TarnStand> {
  const eigene = saubereListe(rohListe);
  return db.transaction(async (tx0) => {
    const tx = tx0 as unknown as Db;
    const [konto] = await tx
      .select({ name: s.account.displayName, bild: s.account.avatar })
      .from(s.account)
      .where(eq(s.account.id, accountId))
      .for('update');
    if (!konto) throw notFound('accountUnknown');
    const [alt] = await tx.select().from(s.adminTarnname).where(eq(s.adminTarnname.accountId, accountId));
    const getarnt = alt?.an === true && alt.echterName !== null;

    if (!an) {
      if (getarnt) {
        // Nur zurücksetzen, was die Tarnung gesetzt hat.
        const name = konto.name === alt.aktiverName ? alt.echterName! : konto.name;
        if (name !== konto.name && (await vergeben(tx, accountId, name))) throw conflict('echterNameVergeben');
        await tx
          .update(s.account)
          .set({ displayName: name, ...(konto.bild === null && alt.echtesBild !== null ? { avatar: alt.echtesBild } : {}) })
          .where(eq(s.account.id, accountId));
      }
      await speichern(tx, accountId, { an: false, eigene, echterName: null, echtesBild: null, aktiverName: null });
      return { an: false, eigene, name: getarnt && konto.name === alt.aktiverName ? alt.echterName! : konto.name };
    }

    let name: string | null = null;
    for (const kandidat of tarnKandidaten(accountId, eigene)) {
      if (!(await vergeben(tx, accountId, kandidat))) {
        name = kandidat;
        break;
      }
    }
    if (name === null) throw conflict('tarnnameVergeben');
    const echterName = getarnt ? alt.echterName! : konto.name;
    const echtesBild = getarnt ? alt.echtesBild : konto.bild;
    await tx.update(s.account).set({ displayName: name, avatar: null }).where(eq(s.account.id, accountId));
    await speichern(tx, accountId, { an: true, eigene, echterName, echtesBild, aktiverName: name });
    return { an: true, eigene, name };
  });
}

async function vergeben(db: Db, accountId: string, name: string): Promise<boolean> {
  const [treffer] = await db
    .select({ id: s.account.id })
    .from(s.account)
    .where(and(eq(s.account.displayName, name), ne(s.account.id, accountId)))
    .limit(1);
  return treffer !== undefined;
}

async function speichern(
  db: Db,
  accountId: string,
  werte: { an: boolean; eigene: string[]; echterName: string | null; echtesBild: string | null; aktiverName: string | null },
): Promise<void> {
  await db
    .insert(s.adminTarnname)
    .values({ accountId, ...werte })
    .onConflictDoUpdate({ target: s.adminTarnname.accountId, set: { ...werte, aktualisiert: new Date() } });
}
