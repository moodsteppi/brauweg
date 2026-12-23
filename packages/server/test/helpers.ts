/**
 * Testfundament.
 *
 * PGlite ist echtes Postgres, uebersetzt nach WebAssembly. Damit laufen die
 * Migrationen und alle Abfragen gegen dieselbe Datenbank wie in Produktion,
 * ohne dass ein Dienst installiert sein muss. Jeder Test bekommt eine frische
 * Instanz im Arbeitsspeicher.
 *
 * Frisch heisst seit dem 23.12.2026: aus einem fertig migrierten Abbild
 * geladen, nicht jedes Mal neu angelegt. `new PGlite()` fuehrt intern initdb
 * aus (rund 2,5 s), die Migrationen kosten weitere 0,6 s — und das zahlte
 * JEDER der rund 830 Servertests, die eine Datenbank brauchen. Das war der
 * groesste Posten im CI-Lauf: 1223 von 1870 s Testzeit (Lauf vom 22.12.2026),
 * davon 515 Tests mit 3–4 s, fast alles Anlauf. Ein Abbild zu laden kostet
 * rund 0,5 s. Der Inhalt ist derselbe: Das Abbild IST die migrierte Datenbank,
 * als Datenverzeichnis gesichert, und jeder Test bekommt seine eigene Kopie —
 * nichts wird zwischen Tests geteilt.
 */

import { createHash } from 'node:crypto';
import { after } from 'node:test';
import { existsSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import * as schema from '../src/db/schema.js';
import type { Db } from '../src/db/types.js';
import type { AuthDeps } from '../src/auth/service.js';
import { register, verifyEmail } from '../src/auth/service.js';
import { ConsoleMailer, type Mail } from '../src/mail/index.js';

const here = dirname(fileURLToPath(import.meta.url));
/** dist/test -> packages/server/drizzle */
const MIGRATIONS = resolve(here, '../../drizzle');

/** Sammelt Mails, statt sie zu senden, und schweigt dabei. */
export class TestMailer extends ConsoleMailer {
  /** Auf true setzen, um einen Ausfall des Versanddienstes nachzustellen. */
  failNext = false;

  override async send(mail: Mail): Promise<void> {
    if (this.failNext) {
      this.failNext = false;
      throw new Error('Versanddienst nicht erreichbar');
    }
    this.sent.push(mail);
  }

  /** Letzter Link aus der zuletzt an diese Adresse gesendeten Mail. */
  lastLink(to: string): string {
    const mail = [...this.sent].reverse().find((m) => m.to === to);
    if (!mail) throw new Error(`keine Mail an ${to}`);
    const match = mail.text.match(/https?:\/\/\S+/);
    if (!match) throw new Error(`kein Link in der Mail an ${to}`);
    return match[0];
  }

  tokenFrom(to: string): string {
    const url = new URL(this.lastLink(to));
    const token = url.searchParams.get('token');
    if (!token) throw new Error(`kein Token im Link an ${to}`);
    return token;
  }
}

export interface TestContext {
  readonly db: Db;
  readonly mailer: TestMailer;
  readonly auth: AuthDeps;
  close(): Promise<void>;
}

/**
 * Schluessel des Abbilds: jede Migrationsdatei samt Journal und die
 * PGlite-Fassung. Aendert sich eine Migration, ohne dass jemand neu baut
 * (`node --test` direkt nach einer Aenderung unter drizzle/), passt der
 * Schluessel nicht mehr, und das Abbild wird neu angelegt — ein altes Abbild
 * liesse sonst Tests gegen ein Schema laufen, das es nicht mehr gibt.
 */
function vorlagenSchluessel(): string {
  const hash = createHash('sha256');
  // Das Paket gibt seine package.json nicht frei (`exports`), also vom
  // Einstiegspunkt aufwaerts suchen.
  let paket = dirname(fileURLToPath(import.meta.resolve('@electric-sql/pglite')));
  while (!existsSync(join(paket, 'package.json')) && dirname(paket) !== paket) paket = dirname(paket);
  hash.update(readFileSync(join(paket, 'package.json')));
  const dateien = (ordner: string): string[] =>
    readdirSync(ordner, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? dateien(join(ordner, e.name)) : [join(ordner, e.name)],
    );
  for (const datei of dateien(MIGRATIONS).sort()) {
    hash.update(datei.slice(MIGRATIONS.length)).update(readFileSync(datei));
  }
  return hash.digest('hex').slice(0, 16);
}

let vorlage: Promise<Blob> | null = null;

/**
 * Das migrierte Abbild, je Testprozess einmal gebaut und zusaetzlich als Datei
 * neben den Tests abgelegt (dist/test/, raeumt jeder Build mit weg). `node
 * --test` startet je Testdatei einen eigenen Prozess; ohne die Datei zahlte
 * jede der rund 120 Dateien den Anlauf einmal selbst.
 *
 * Die Datei ist nur ein Zwischenspeicher: Ist sie nicht lesbar oder nicht
 * schreibbar (zwei Prozesse gleichzeitig, Windows-Sperre), wird eben gebaut.
 * Geschrieben wird erst unter eigenem Namen, dann umbenannt — ein halb
 * geschriebenes Abbild darf kein anderer Prozess zu sehen bekommen.
 */
function migrierteVorlage(): Promise<Blob> {
  vorlage ??= (async () => {
    const datei = join(here, `.pglite-vorlage-${vorlagenSchluessel()}.tar`);
    try {
      return new Blob([readFileSync(datei)]);
    } catch {
      // Noch nicht da — dann bauen.
    }
    const client = new PGlite();
    try {
      await migrate(drizzle(client) as never, { migrationsFolder: MIGRATIONS });
      const abbild = await client.dumpDataDir('none');
      try {
        const zwischen = `${datei}.${process.pid}`;
        writeFileSync(zwischen, Buffer.from(await abbild.arrayBuffer()));
        renameSync(zwischen, datei);
      } catch {
        // Der Zwischenspeicher ist Bequemlichkeit, kein Teil der Pruefung.
      }
      return abbild;
    } finally {
      await client.close();
    }
  })();
  return vorlage;
}

// Ein aus dem Abbild GELADENES PGlite haelt den Prozess am Leben, bis jemand
// `close()` ruft — ein frisches `new PGlite()` tut das nicht (nachgestellt am
// 23.12.2026, ohne sichtbares Handle in `_getActiveHandles`). Mehrere Dateien
// (gastkonto, gruppe, kisten) schliessen ihren Kontext nie; mit dem Abbild
// liefen ihre Tests gruen durch, aber der Prozess endete nicht, und
// `node --test` wartete ewig — in der CI bis zum Job-Abbruch. Deshalb schliesst
// ein Datei-Haken am Ende alles, was noch offen ist. Registriert wird er beim
// Laden dieses Moduls, also auf Dateiebene, nicht im ersten Test.
const offen = new Set<PGlite>();
after(async () => {
  for (const client of offen) {
    if (!client.closed) await client.close().catch(() => {});
  }
  offen.clear();
});

export async function createTestContext(): Promise<TestContext> {
  const client = new PGlite({ loadDataDir: await migrierteVorlage() });
  offen.add(client);
  // PGlite und node-postgres liefern strukturgleiche Handles. Der Unterschied
  // wird genau hier einmal ueberbrueckt, damit der Produktivpfad ehrlich
  // getypt bleibt.
  const db = drizzle(client, { schema, casing: 'snake_case' }) as unknown as Db;

  const mailer = new TestMailer();
  const auth: AuthDeps = {
    db,
    mailer,
    publicUrl: 'http://localhost:5173',
    sessionTtlDays: 30,
  };

  return {
    db,
    mailer,
    auth,
    close: async () => {
      offen.delete(client);
      await client.close();
    },
  };
}

export const INVITE = 'BRAUWEG-BETA';

export async function seedInvite(db: Db, maxUses = 50): Promise<void> {
  await db.insert(schema.inviteCode).values({ code: INVITE, maxUses });
}

/** Registriert ein Konto, bestaetigt die Adresse und gibt die Kennung zurueck. */
export async function createVerifiedAccount(
  ctx: TestContext,
  displayName: string,
  email = `${displayName.toLowerCase()}@example.org`,
): Promise<{ accountId: string; email: string }> {
  await register(ctx.auth, {
    email,
    password: 'geheim-genug-1234',
    displayName,
    inviteCode: INVITE,
    birthday: '1990-06-15',
  });
  const accountId = await verifyEmail(ctx.db, ctx.mailer.tokenFrom(email));
  return { accountId, email };
}

export { schema };
