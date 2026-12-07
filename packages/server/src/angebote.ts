/**
 * Sonderangebote des Shops (Robin, 02.12.2026: „Sonderangebot mit Coins, mit
 * Gems, allem drum und dran“ — Konzept: Pakete plus Tages-Deal).
 *
 * Drei Sorten, alle mit festem Preis aus diesem Katalog und nie aus der
 * Datenbank:
 *
 *  - **Pakete gegen Edelsteine** (`saison`, `start`): mehrere Stuecke, oft mit
 *    Muenzen dazu, billiger als einzeln. Einmal je Konto.
 *  - **Das Paket der Woche gegen Muenzen** (`woche`): Kartenblatt und Tisch
 *    zusammen, rotiert montags. Es ist das Muenz-Gegenstueck zu den
 *    Edelsteinpaketen und deshalb auch in der App zu haben.
 *  - **Der Tages-Deal gegen Edelsteine**: ein Skin oder ein legendaeres Stueck,
 *    fuer alle gleich, ein Viertel billiger. Gekauft wird er ueber den
 *    gewoehnlichen Kosmetikkauf (`kaufen` in shop.ts fragt `dealPreis`).
 *
 * **Was man schon besitzt, wird vom Paketpreis abgezogen**, anteilig nach dem
 * Einzelwert. Andersherum waere ein Paket, in dem ein schon gekaufter Skin
 * steckt, fuer genau die Leute ein schlechtes Geschaeft, die am meisten
 * gekauft haben. Was ganz besessen ist und keine Muenzen bringt, ist nicht
 * mehr kaufbar.
 *
 * **Gekauft merkt sich eine Besitzzeile** `angebot-<id>` in `account_cosmetic`
 * — dieselbe Tabelle, in der die Sieg-Marken des Kalenders und das
 * Admin-Recht stehen. Keine Migration, und der Primaerschluessel sperrt den
 * zweiten Kauf auch bei zwei gleichzeitigen Anfragen.
 *
 * Die Einbahnstrasse bleibt: Ein Paket gegen Edelsteine darf Muenzen
 * enthalten (das ist `edelsteineZuMuenzen` mit Beigabe), ein Paket gegen
 * Muenzen nie Edelsteine und nie Muenzen. Ein Test haelt das fest.
 */

import { createHash } from 'node:crypto';

import { eq } from 'drizzle-orm';

import type { Db } from './db/types.js';
import * as s from './db/schema.js';
import { conflict, notFound } from './errors.js';
import { entitlementsFor } from './entitlements.js';
import { KATALOG, type Stueck, besitzt, garderobeVon, stueckMit } from './kosmetik.js';
import { besitzVon, wareMit } from './tischware.js';
import { heute } from './truhen.js';
import { marktWechsel } from './tagesmarkt.js';
import { abbuchen, gutschreiben, inEdelsteine, standVon, type Stand, type Waehrung } from './waehrung.js';

// ---------------------------------------------------------------------------
// Katalog
// ---------------------------------------------------------------------------

export type AngebotArt = 'saison' | 'start' | 'woche';

export interface Paketangebot {
  readonly id: string;
  readonly art: AngebotArt;
  readonly nameKey: string;
  /** Womit bezahlt wird. Ein Paket hat genau einen Preis. */
  readonly waehrung: Waehrung;
  /** Voller Paketpreis, bevor Besitz abgezogen wird. */
  readonly preis: number;
  /** Kosmetik- oder Warenkennungen, so wie sie in `account_cosmetic` stehen. */
  readonly stuecke: readonly string[];
  /** Muenzen obendrauf. Nur bei Paketen gegen Edelsteine. */
  readonly muenzen: number;
  /** Erster und letzter Berliner Kalendertag, beide eingeschlossen. Null: offen. */
  readonly vonTag: string | null;
  readonly bisTag: string | null;
}

/** Pakete gegen Edelsteine. */
export const EDELSTEIN_PAKETE: readonly Paketangebot[] = [
  {
    // Zum Release und durch den Advent. Die Schneeflocken-Aura, die
    // Schlittschuhe und der Schneeball sind das Winterliche im Katalog.
    id: 'paket-winter',
    art: 'saison',
    nameKey: 'angebot.paket-winter',
    waehrung: 'gems',
    preis: 129,
    stuecke: ['aura-schneeflocken', 'schuhe-schlittschuhe', 'lobbyemote-schneeball'],
    muenzen: 500,
    vonTag: '2026-12-01',
    bisTag: '2027-01-06',
  },
  {
    // Das Paket fuer den Anfang: ein Skin und ein Polster Muenzen, knapp zum
    // halben Preis. Dauerhaft, aber einmal je Konto.
    id: 'paket-start',
    art: 'start',
    nameKey: 'angebot.paket-start',
    waehrung: 'gems',
    preis: 199,
    stuecke: ['skin-lebkuchen'],
    muenzen: 1_500,
    vonTag: null,
    bisTag: null,
  },
];

/**
 * Pakete der Woche gegen Muenzen, montags reihum. Je ein Kartenblatt und ein
 * Tisch, die zusammenpassen, gut 30 % unter dem Einzelpreis.
 */
export const WOCHEN_PAKETE: readonly Paketangebot[] = [
  woche('woche-sternenabend', 945, ['blatt-nachthimmel', 'szene-bibliothek']),
  woche('woche-kaminabend', 799, ['blatt-eiche', 'szene-kaminzimmer', 'ruecken-schiefer']),
  woche('woche-winterhof', 665, ['blatt-winterhof', 'szene-berghuette']),
  woche('woche-koenigshof', 1_540, ['blatt-koeniglich', 'szene-samt-blau']),
  woche('woche-sommerfest', 665, ['blatt-sommerwiese', 'szene-gartenlaube']),
];

function woche(id: string, preis: number, stuecke: readonly string[]): Paketangebot {
  return { id, art: 'woche', nameKey: `angebot.${id}`, waehrung: 'coins', preis, stuecke, muenzen: 0, vonTag: null, bisTag: null };
}

/** Rabatt des Tages-Deals in Prozent. */
export const DEAL_RABATT = 25;

/**
 * Was als Tages-Deal in Frage kommt: nur Skins. Bis zum 05.12.2026 auch das
 * legendaere Stueck je Platz — das waren gezeichnete Huete und Brillen, die
 * nicht auf den gemalten Pinguin passten. Seitdem gibt es nur noch ganze
 * Skins und Emotes (Robin).
 */
export const DEAL_KANDIDATEN: readonly Stueck[] = KATALOG.filter(
  (stueck) => stueck.herkunft === 'shop' && stueck.preis.gems > 0 && stueck.slot === 'skin',
);

/** Edelsteine, die jedes Konto einmal abholen darf (web, mit Shop im Umfang). */
export const STARTGESCHENK_EDELSTEINE = 50;
const STARTGESCHENK_MARKE = 'geschenk-edelsteine-start';

const MARKE_PRAEFIX = 'angebot-';

// ---------------------------------------------------------------------------
// Zeit
// ---------------------------------------------------------------------------

/** Tageszahl seit 1970 fuer einen Berliner Kalendertag `JJJJ-MM-TT`. */
function tagesZahl(tag: string): number {
  const [j, m, t] = tag.split('-').map(Number) as [number, number, number];
  return Math.round(Date.UTC(j, m - 1, t) / 86_400_000);
}

function tagAus(zahl: number): string {
  return new Date(zahl * 86_400_000).toISOString().slice(0, 10);
}

/** Wochenzahl, die montags umspringt (der 1.1.1970 war ein Donnerstag). */
function wochenZahl(tag: string): number {
  return Math.floor((tagesZahl(tag) + 3) / 7);
}

/** Die Berliner Mitternacht nach dem Ende eines Kalendertags, als ISO-Zeit. */
export function endeVon(tag: string): string {
  const [j, m, t] = tag.split('-').map(Number) as [number, number, number];
  // Mittags UTC liegt sicher im Berliner Tag, auch an den Umstellungstagen.
  return marktWechsel(new Date(Date.UTC(j, m - 1, t, 11)));
}

/** Das Paket dieser Woche und sein letzter Tag (Sonntag). */
export function wochenPaket(now = new Date()): { readonly paket: Paketangebot; readonly bisTag: string } {
  const tag = heute(now);
  const nummer = wochenZahl(tag);
  const paket = WOCHEN_PAKETE[nummer % WOCHEN_PAKETE.length]!;
  return { paket, bisTag: tagAus(nummer * 7 - 3 + 6) };
}

function laeuft(paket: Paketangebot, tag: string): boolean {
  return (paket.vonTag === null || tag >= paket.vonTag) && (paket.bisTag === null || tag <= paket.bisTag);
}

/** Alle Pakete, die heute laufen — das der Woche mit seinem Sonntag als Ende. */
export function paketeHeute(now = new Date()): readonly Paketangebot[] {
  const tag = heute(now);
  const { paket, bisTag } = wochenPaket(now);
  return [...EDELSTEIN_PAKETE.filter((p) => laeuft(p, tag)), { ...paket, bisTag }];
}

/** Der Tages-Deal: fuer alle gleich, wechselt um Berliner Mitternacht. */
export function dealHeute(now = new Date()): { readonly stueck: Stueck; readonly preis: number; readonly tag: string } {
  const tag = heute(now);
  const hash = createHash('sha256').update(`deal:${tag}`).digest();
  const stueck = DEAL_KANDIDATEN[hash.readUInt32BE(0) % DEAL_KANDIDATEN.length]!;
  return { stueck, preis: Math.floor((stueck.preis.gems * (100 - DEAL_RABATT)) / 100), tag };
}

/**
 * Was dieses Stueck heute in Edelsteinen kostet, wenn es der Tages-Deal ist —
 * sonst null. Fuer `kaufen` in shop.ts.
 */
export function dealPreis(itemId: string, now = new Date()): number | null {
  const deal = dealHeute(now);
  return deal.stueck.id === itemId ? deal.preis : null;
}

// ---------------------------------------------------------------------------
// Wert und Besitz
// ---------------------------------------------------------------------------

/** Einzelpreis eines Paketstuecks in der Paketwaehrung. */
function einzelwert(id: string, waehrung: Waehrung): number {
  const stueck = stueckMit(id);
  if (stueck) return waehrung === 'gems' ? stueck.preis.gems : stueck.preis.coins;
  const ware = wareMit(id);
  if (ware) return waehrung === 'gems' ? ware.preis.gems : ware.preis.coins;
  throw new Error(`Paketstueck ${id} steht in keinem Katalog`);
}

/** Was das Paket einzeln gekauft kosten wuerde — die Zahl, die durchgestrichen dasteht. */
export function paketWert(paket: Paketangebot): number {
  const stuecke = paket.stuecke.reduce((summe, id) => summe + einzelwert(id, paket.waehrung), 0);
  return stuecke + (paket.waehrung === 'gems' ? inEdelsteine(paket.muenzen) : 0);
}

/**
 * Der Preis fuer dieses Konto: anteilig ohne das, was schon gehoert.
 *
 * Gerundet wird auf, damit das Abziehen nie billiger macht, als die Rechnung
 * sagt; mindestens 1, damit ein Paket nie geschenkt ist.
 */
export function preisFuer(paket: Paketangebot, eigene: ReadonlySet<string>): number | null {
  const offen = paket.stuecke.filter((id) => !eigene.has(id));
  if (offen.length === 0 && paket.muenzen === 0) return null;
  if (offen.length === paket.stuecke.length) return paket.preis;
  const wert = paketWert(paket);
  const rest = offen.reduce((summe, id) => summe + einzelwert(id, paket.waehrung), 0)
    + (paket.waehrung === 'gems' ? inEdelsteine(paket.muenzen) : 0);
  return Math.max(1, Math.ceil((paket.preis * rest) / wert));
}

interface Besitz {
  readonly eigene: ReadonlySet<string>;
  readonly marken: ReadonlySet<string>;
}

async function besitzLaden(db: Db, accountId: string): Promise<Besitz> {
  const [konto] = await db
    .select({ premiumUntil: s.account.premiumUntil, isStaff: s.account.isStaff })
    .from(s.account)
    .where(eq(s.account.id, accountId));
  if (!konto) throw notFound('accountUnknown');
  const alles = entitlementsFor(konto).ownsEverything;
  const garderobe = await garderobeVon(db, accountId);
  const waren = await besitzVon(db, accountId, alles);
  const eigene = new Set<string>(waren);
  for (const stueck of KATALOG) if (besitzt(stueck, garderobe, alles)) eigene.add(stueck.id);
  // Marken stehen nur in der rohen Besitzliste der Garderobe.
  const marken = new Set([...garderobe.besitz].filter((id) => id.startsWith(MARKE_PRAEFIX) || id === STARTGESCHENK_MARKE));
  return { eigene, marken };
}

// ---------------------------------------------------------------------------
// Ansicht
// ---------------------------------------------------------------------------

export interface PaketAnsicht {
  readonly id: string;
  readonly art: AngebotArt;
  readonly nameKey: string;
  readonly waehrung: Waehrung;
  readonly stuecke: readonly { readonly id: string; readonly besessen: boolean }[];
  readonly muenzen: number;
  /** Einzeln gekauft — durchgestrichen. */
  readonly wert: number;
  /** Was es dieses Konto kostet. Null: nichts mehr zu holen. */
  readonly preis: number | null;
  readonly gekauft: boolean;
  /** Ende als ISO-Zeit (Berliner Mitternacht), oder null, wenn es bleibt. */
  readonly endetAm: string | null;
}

export interface DealAnsicht {
  readonly itemId: string;
  readonly slot: string;
  readonly seltenheit: string;
  readonly normalpreis: number;
  readonly preis: number;
  readonly rabatt: number;
  readonly besessen: boolean;
  readonly endetAm: string;
}

export interface AngeboteAnsicht {
  readonly pakete: readonly PaketAnsicht[];
  readonly deal: DealAnsicht;
  readonly startgeschenk: { readonly betrag: number; readonly geholt: boolean };
}

export async function angeboteFuer(db: Db, accountId: string, now = new Date()): Promise<AngeboteAnsicht> {
  const { eigene, marken } = await besitzLaden(db, accountId);
  const deal = dealHeute(now);
  return {
    pakete: paketeHeute(now).map((paket) => {
      const gekauft = marken.has(MARKE_PRAEFIX + paket.id);
      return {
        id: paket.id,
        art: paket.art,
        nameKey: paket.nameKey,
        waehrung: paket.waehrung,
        stuecke: paket.stuecke.map((id) => ({ id, besessen: eigene.has(id) })),
        muenzen: paket.muenzen,
        wert: paketWert(paket),
        preis: gekauft ? null : preisFuer(paket, eigene),
        gekauft,
        endetAm: paket.bisTag ? endeVon(paket.bisTag) : null,
      };
    }),
    deal: {
      itemId: deal.stueck.id,
      slot: deal.stueck.slot,
      seltenheit: deal.stueck.seltenheit,
      normalpreis: deal.stueck.preis.gems,
      preis: deal.preis,
      rabatt: DEAL_RABATT,
      besessen: eigene.has(deal.stueck.id),
      endetAm: marktWechsel(now),
    },
    startgeschenk: { betrag: STARTGESCHENK_EDELSTEINE, geholt: marken.has(STARTGESCHENK_MARKE) },
  };
}

// ---------------------------------------------------------------------------
// Kauf
// ---------------------------------------------------------------------------

export interface Paketkauf {
  readonly angebotId: string;
  readonly waehrung: Waehrung;
  readonly bezahlt: number;
  readonly stuecke: readonly string[];
  readonly muenzen: number;
  readonly stand: Stand;
}

/** Welche Waehrung ein Paket kostet — fuer die Sperren an der Route. */
export function paketWaehrung(angebotId: string, now = new Date()): Waehrung | null {
  return paketeHeute(now).find((p) => p.id === angebotId)?.waehrung ?? null;
}

/**
 * Ein Paket kaufen.
 *
 * In EINER Transaktion: Marke setzen, abbuchen, Stuecke eintragen, Muenzen
 * gutschreiben. Faellt die Abbuchung durch, ist auch die Marke wieder weg —
 * sonst stuende ein Konto ohne Deckung danach als „schon gekauft“ da.
 */
export async function angebotKaufen(db: Db, accountId: string, angebotId: string, now = new Date()): Promise<Paketkauf> {
  const paket = paketeHeute(now).find((p) => p.id === angebotId);
  if (!paket) {
    // Bekannt, aber nicht heute: abgelaufen oder eine andere Woche.
    const bekannt = [...EDELSTEIN_PAKETE, ...WOCHEN_PAKETE].some((p) => p.id === angebotId);
    throw bekannt ? conflict('angebotAbgelaufen') : notFound('angebotUnbekannt');
  }
  return db.transaction(async (tx) => {
    const t = tx as unknown as Db;
    await tx.select({ id: s.account.id }).from(s.account).where(eq(s.account.id, accountId)).for('update');
    const { eigene } = await besitzLaden(t, accountId);
    const preis = preisFuer(paket, eigene);
    if (preis === null) throw conflict('itemAlreadyOwned');
    const marke = await tx
      .insert(s.accountCosmetic)
      .values({ accountId, itemId: MARKE_PRAEFIX + paket.id })
      .onConflictDoNothing()
      .returning({ id: s.accountCosmetic.itemId });
    if (marke.length === 0) throw conflict('angebotSchonGekauft');

    await abbuchen(t, accountId, paket.waehrung, preis);
    const neu = paket.stuecke.filter((id) => !eigene.has(id));
    if (neu.length > 0) {
      await tx.insert(s.accountCosmetic).values(neu.map((itemId) => ({ accountId, itemId }))).onConflictDoNothing();
    }
    if (paket.muenzen > 0) await gutschreiben(t, accountId, 'coins', paket.muenzen);
    return { angebotId: paket.id, waehrung: paket.waehrung, bezahlt: preis, stuecke: neu, muenzen: paket.muenzen, stand: await standVon(t, accountId) };
  });
}

/** Das Startgeschenk abholen: einmal je Konto. */
export async function startgeschenkHolen(db: Db, accountId: string): Promise<{ readonly gems: number; readonly stand: Stand }> {
  return db.transaction(async (tx) => {
    const t = tx as unknown as Db;
    const marke = await tx
      .insert(s.accountCosmetic)
      .values({ accountId, itemId: STARTGESCHENK_MARKE })
      .onConflictDoNothing()
      .returning({ id: s.accountCosmetic.itemId });
    if (marke.length === 0) throw conflict('startgeschenkSchonGeholt');
    await gutschreiben(t, accountId, 'gems', STARTGESCHENK_EDELSTEINE);
    return { gems: STARTGESCHENK_EDELSTEINE, stand: await standVon(t, accountId) };
  });
}

/** Fuer Tests und die Route: ist das eine Paketkennung? */
export function istPaketKennung(id: string): boolean {
  return [...EDELSTEIN_PAKETE, ...WOCHEN_PAKETE].some((p) => p.id === id);
}

