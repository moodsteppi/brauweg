/**
 * Broweg-Admins am Tisch (Tom, 24.11.2026).
 *
 * Die Gruender (Liste `ADMIN_EMAILS`, Adressen mit Komma getrennt — dieselbe
 * Form wie `STAFF_EMAILS`, staff.ts) koennen eine Einladung annehmen und
 * mitspielen, und sobald sie die App verlassen oder „Bot uebernimmt" tippen,
 * spielt fuer sie ein Bot auf hoechster Stufe weiter — ohne dass es am Tisch
 * zu sehen ist (`vertretungAn` in runtime/party.ts). Fuer die Mitspieler
 * sieht es aus, als spiele der Admin weiter.
 *
 * Bewusst eine eigene Liste und nicht `STAFF_EMAILS`: Dort steht in der
 * Produktion das Demokonto fuer die App-Store-Pruefung, und das soll nie
 * verdeckt von einem Bot vertreten werden.
 *
 * Ob es ueberhaupt greift, entscheidet `ADMIN_VERTRETUNG` (an/aus). Vorgabe
 * wie bei den Hausrunden: staging an, Produktion aus — die Produktion kommt,
 * sobald die iOS-App mit dem passenden Client ausgeliefert ist.
 *
 * Die Partie zaehlt normal (Rangliste, Trophaeen, auch fuer das Admin-Konto).
 *
 * Zweiter Weg zum Admin (Tom, 29.11.2026): der Code aus `ADMIN_CODE`, im
 * selben Feld eingeloest wie die Muenz-Codes (Einstellungen → Code
 * einloesen, nur auf der Webseite). Damit muss niemand die Adressen von
 * Robin, Niklas und Emil in eine Umgebungsvariable tragen und neu deployen.
 * Das Recht liegt danach am Konto (`ADMIN_RECHT` in `account_cosmetic`, der
 * Besitztabelle mit freier Kennung — deshalb keine Migration) und gilt auch
 * in der App. Der Code selbst steht nie im Repo, nur in der Umgebung.
 */

import { and, eq } from 'drizzle-orm';

import type { Db } from './db/types.js';
import * as s from './db/schema.js';
import { parseStaffEmails } from './staff.js';

/** Vertretung an? Staging an, Produktion aus — per Umgebung umstellbar. */
export function adminVertretungAn(stage: string, env: NodeJS.ProcessEnv = process.env): boolean {
  const wert = env.ADMIN_VERTRETUNG?.trim().toLowerCase();
  if (wert === 'an') return true;
  if (wert === 'aus') return false;
  return stage === 'staging';
}

/**
 * Kennung des per Code freigeschalteten Rechts in `account_cosmetic`. Der
 * Doppelpunkt haelt sie aus jedem Katalog heraus: Kein Kosmetik-Stueck heisst
 * so, und alle Leser der Tabelle fragen nur nach Kennungen aus ihrem Katalog.
 */
export const ADMIN_RECHT = 'recht:admin-vertretung';

/** Gross/klein, Leerzeichen und Bindestriche egal — wie bei den Muenz-Codes. */
function normalisiere(code: string): string {
  return code.toUpperCase().replace(/[\s-]/g, '');
}

/**
 * Prueft Konten gegen `ADMIN_EMAILS` und das per Code freigeschaltete Recht. Je Konto einmal nachgeschlagen und
 * gemerkt: Gefragt wird bei jeder Verbindung, und die Adresse aendert sich
 * in der Laufzeit eines Servers praktisch nie.
 */
export class AdminListe {
  private readonly adressen: ReadonlySet<string>;
  private readonly gemerkt = new Map<string, boolean>();

  private readonly code: string | null;

  constructor(
    private readonly db: Db,
    roh: string | undefined | null,
    /** `ADMIN_CODE`; ohne ihn gibt es keinen Weg ueber den Code. */
    code?: string | null,
  ) {
    this.adressen = new Set(parseStaffEmails(roh));
    const sauber = code ? normalisiere(code) : '';
    this.code = sauber.length > 0 ? sauber : null;
  }

  async istAdmin(accountId: string): Promise<boolean> {
    const bekannt = this.gemerkt.get(accountId);
    if (bekannt !== undefined) return bekannt;
    const [zeile] = await this.db
      .select({ email: s.account.email })
      .from(s.account)
      .where(eq(s.account.id, accountId));
    let ja = !!zeile?.email && this.adressen.has(zeile.email.trim().toLowerCase());
    if (!ja) {
      const [recht] = await this.db
        .select({ itemId: s.accountCosmetic.itemId })
        .from(s.accountCosmetic)
        .where(and(eq(s.accountCosmetic.accountId, accountId), eq(s.accountCosmetic.itemId, ADMIN_RECHT)));
      ja = !!recht;
    }
    this.gemerkt.set(accountId, ja);
    return ja;
  }

  /**
   * Ist `eingabe` der Admin-Code, bekommt das Konto das Recht (zweimal
   * eingeloest aendert nichts) und `true` zurueck; sonst `false`, und der
   * Aufrufer probiert die gewoehnlichen Codes.
   *
   * Der Merker wird sofort gesetzt: Gateway und HTTP teilen sich diese
   * Instanz (index.ts), und ein vorher gemerktes `false` liesse den Knopf
   * sonst bis zum Neustart des Servers verschwunden.
   */
  async loeseCodeEin(accountId: string, eingabe: string): Promise<boolean> {
    if (!this.code || normalisiere(eingabe) !== this.code) return false;
    await this.db.insert(s.accountCosmetic).values({ accountId, itemId: ADMIN_RECHT }).onConflictDoNothing();
    this.gemerkt.set(accountId, true);
    return true;
  }
}
