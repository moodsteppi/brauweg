/**
 * Kisten in der Datenbank: Regal, Aufschließen, Öffnen, Abkürzen, Tages-,
 * Stufen- und Kauf-Kisten, Joker und Auffüllen.
 *
 * Was in einer Kiste steckt und mit welcher Chance, steht in `kisten.ts`.
 * Hier steht nur, wann gewürfelt wird und wohin das Ergebnis geht.
 *
 * Jede Änderung läuft in EINER Transaktion, die zuerst die Kontozeile sperrt
 * (`for update`). Das reiht alle Kisten-Aufrufe eines Kontos hintereinander:
 * Zwei Geräte, die zugleich öffnen, könnten sonst beide denselben fast vollen
 * Skin sehen, beide ein Teil hineinlegen und einen Skin mit 11/10 hinterlassen.
 * Der Preis ist gering, weil ein Konto selten zweimal pro Sekunde öffnet.
 *
 * `gutschreiben` und `abbuchen` nehmen das Datenbankhandle. Innerhalb der
 * Transaktion bekommen sie `tx`, wie in `tagesmarkt.ts`: Die Helfer benutzen
 * nur select und update, und die Transaktion bleibt dadurch atomar.
 */

import { and, eq, isNotNull, isNull, sql } from 'drizzle-orm';

import type { Db } from './db/types.js';
import * as s from './db/schema.js';
import { conflict, forbidden, notFound } from './errors.js';
import { aktiveBoosts, type AktiverBoost } from './boosts.js';
import { entitlementsFor } from './entitlements.js';
import { KATALOG } from './kosmetik.js';
import { erfuellteAufgaben } from './quests.js';
import { stufeFuerPunkte } from './level.js';
import { istFrei, WAREN } from './tischware.js';
import { heute, STUFEN_EDELSTEINE, STUFENTRUHEN, stufenTruheId, tagesTruheId } from './truhen.js';
import { abbuchen, gutschreiben, standVon, type Stand } from './waehrung.js';
import {
  abkuerzenPreis,
  AUFSCHLIESSEN_MS,
  auffuellenPreis,
  chancenListe,
  inhaltWuerfeln,
  KAUF_KISTEN,
  kisteFuerGrad,
  type KistenArt,
  type KistenChancen,
  type KistenInhalt,
  REGAL_PLAETZE,
  type Sammelstand,
  type Sammelziel,
  siegesKisteWuerfeln,
  type SiegesArt,
  TEILE_JE_EMOTE,
  TEILE_JE_SKIN,
  TEIL_STUFEN,
  teilStufe,
  type TeilStufe,
  type Zufall,
} from './kisten.js';

/** Ab so vielen erfüllten Tagesaufgaben geht die Tageskiste auf (Robin: 5 von 8). */
export const TAGESKISTE_AB_AUFGABEN = 5;

/** Tisch-Kosmetik, die eine Kiste ganz bringen kann. Emotes kommen als Teile, Inhaltspakete nie. */
const TISCHWARE_ARTEN = new Set(['szene', 'blatt', 'ruecken', 'wappen', 'klang', 'musik']);

/** Skins, die man sammeln kann: kaufbar gegen Edelsteine, nicht geschenkt, nicht frei. */
function sammelSkins() {
  return KATALOG.filter((st) => st.slot === 'skin' && st.herkunft === 'shop' && st.preis.gems > 0);
}

/**
 * Emotes, die man sammeln kann: alle, die man auch kaufen könnte. Nur
 * erspielbare gehören nicht dazu — sonst ließen sie sich über Teile und
 * Auffüllen doch kaufen (codex-Prüfung zu #710).
 */
function sammelEmotes() {
  return WAREN.filter((w) => w.art === 'emote' && !istFrei(w) && !w.nurErspielt && w.preis.gems > 0);
}

type Tx = Db;

/**
 * Die Kontozeile sperren. Jede Transaktion, die Kisten, Teile oder Geld eines
 * Kontos ändert, tut das ZUERST — auch der Trophäenweg. Sperrt einer erst eine
 * andere Zeile und dann das Konto, während ein zweiter es umgekehrt tut, warten
 * beide aufeinander, bis Postgres einen abbricht (codex-Prüfung zu #710).
 */
export async function kontoSperren(tx: Tx, accountId: string) {
  return sperren(tx, accountId);
}

async function sperren(tx: Tx, accountId: string) {
  const [konto] = await tx.select().from(s.account).where(eq(s.account.id, accountId)).for('update');
  if (!konto) throw notFound('accountUnknown');
  return konto;
}

/** Was das Konto noch sammeln kann, mit dem Teile-Stand. */
export async function sammelstandVon(tx: Tx, accountId: string, ownsEverything: boolean): Promise<Sammelstand> {
  if (ownsEverything) return { skins: [], emotes: [], tischware: [] };
  const [besitzZeilen, vorrat] = await Promise.all([
    tx.select({ itemId: s.accountCosmetic.itemId }).from(s.accountCosmetic).where(eq(s.accountCosmetic.accountId, accountId)),
    tx
      .select({ kennung: s.kontoVorrat.kennung, anzahl: s.kontoVorrat.anzahl })
      .from(s.kontoVorrat)
      .where(and(eq(s.kontoVorrat.accountId, accountId), eq(s.kontoVorrat.art, 'teil'))),
  ]);
  const besitz = new Set(besitzZeilen.map((z) => z.itemId));
  const teile = new Map(vorrat.map((z) => [z.kennung, z.anzahl]));

  const skins: Sammelziel[] = sammelSkins()
    .filter((st) => !besitz.has(st.id))
    .map((st) => {
      const stufe = teilStufe(st.seltenheit);
      return { id: st.id, art: 'skin', stufe, benoetigt: TEILE_JE_SKIN[stufe], hat: teile.get(st.id) ?? 0 };
    });
  const emotes: Sammelziel[] = sammelEmotes()
    .filter((w) => !besitz.has(w.id))
    .map((w) => {
      const stufe = teilStufe(w.seltenheit);
      return { id: w.id, art: 'emote', stufe, benoetigt: TEILE_JE_EMOTE[stufe], hat: teile.get(w.id) ?? 0 };
    });
  const tischware = WAREN.filter((w) => TISCHWARE_ARTEN.has(w.art) && !istFrei(w) && !w.nurErspielt && !besitz.has(w.id)).map(
    (w) => w.id,
  );
  return { skins, emotes, tischware };
}

async function vorratPlus(tx: Tx, accountId: string, art: 'teil' | 'joker' | 'boost', kennung: string, plus: number): Promise<number> {
  const [zeile] = await tx
    .insert(s.kontoVorrat)
    .values({ accountId, art, kennung, anzahl: plus })
    .onConflictDoUpdate({
      target: [s.kontoVorrat.accountId, s.kontoVorrat.art, s.kontoVorrat.kennung],
      set: { anzahl: sql`${s.kontoVorrat.anzahl} + ${plus}` },
    })
    .returning({ anzahl: s.kontoVorrat.anzahl });
  return zeile?.anzahl ?? plus;
}

/** Ein Stück gehört jetzt dem Konto; seine Teile werden nicht mehr gebraucht. */
async function besitzEintragen(tx: Tx, accountId: string, itemId: string): Promise<void> {
  await tx.insert(s.accountCosmetic).values({ accountId, itemId }).onConflictDoNothing();
  await tx
    .delete(s.kontoVorrat)
    .where(and(eq(s.kontoVorrat.accountId, accountId), eq(s.kontoVorrat.art, 'teil'), eq(s.kontoVorrat.kennung, itemId)));
}

function benoetigtFuer(ziel: string): { benoetigt: number; stufe: TeilStufe; direktpreis: number; art: 'skin' | 'emote' } | null {
  const skin = sammelSkins().find((st) => st.id === ziel);
  if (skin) {
    const stufe = teilStufe(skin.seltenheit);
    return { benoetigt: TEILE_JE_SKIN[stufe], stufe, direktpreis: skin.preis.gems, art: 'skin' };
  }
  const emote = sammelEmotes().find((w) => w.id === ziel);
  if (emote) {
    const stufe = teilStufe(emote.seltenheit);
    return { benoetigt: TEILE_JE_EMOTE[stufe], stufe, direktpreis: emote.preis.gems, art: 'emote' };
  }
  return null;
}

/** Teile ablegen; ist das Stück voll, gehört es dem Konto. Gibt zurück, ob es voll wurde. */
async function teileAblegen(tx: Tx, accountId: string, ziel: string, anzahl: number): Promise<boolean> {
  const bedarf = benoetigtFuer(ziel);
  if (!bedarf || anzahl <= 0) return false;
  const neu = await vorratPlus(tx, accountId, 'teil', ziel, anzahl);
  if (neu >= bedarf.benoetigt) {
    await besitzEintragen(tx, accountId, ziel);
    return true;
  }
  return false;
}

/** Den gewürfelten Inhalt gutschreiben. Gibt die Stücke zurück, die dadurch vollständig wurden. */
async function inhaltAnwenden(tx: Tx, accountId: string, inhalt: KistenInhalt, extraEdelsteine = 0): Promise<string[]> {
  if (inhalt.muenzen > 0) await gutschreiben(tx, accountId, 'coins', inhalt.muenzen);
  const edelsteine = inhalt.edelsteine + extraEdelsteine;
  if (edelsteine > 0) await gutschreiben(tx, accountId, 'gems', edelsteine);

  const fertig: string[] = [];
  for (const teil of inhalt.teile) {
    if (await teileAblegen(tx, accountId, teil.ziel, teil.anzahl)) fertig.push(teil.ziel);
  }
  for (const joker of inhalt.joker) await vorratPlus(tx, accountId, 'joker', joker.stufe, joker.anzahl);
  for (const boost of inhalt.boosts) await vorratPlus(tx, accountId, 'boost', boost, 1);
  if (inhalt.tischware) await besitzEintragen(tx, accountId, inhalt.tischware);
  if (inhalt.skin) {
    await besitzEintragen(tx, accountId, inhalt.skin);
    fertig.push(inhalt.skin);
  }
  return fertig;
}

export interface KistenFund {
  readonly kisteId: string;
  readonly art: KistenArt;
  readonly quelle: string;
  readonly inhalt: KistenInhalt;
  /** Feste Edelsteine obendrauf (Stufenkisten), nicht Teil des Wurfs. */
  readonly extraEdelsteine: number;
  /** Stücke, die durch diese Kiste vollständig wurden. */
  readonly fertig: readonly string[];
  readonly stand: Stand;
}

/**
 * Würfeln, gutschreiben, als geöffnete Kiste festhalten — alles in der
 * übergebenen Transaktion. Für Kisten, die nicht im Regal stehen.
 */
async function sofortOeffnen(
  tx: Tx,
  accountId: string,
  art: KistenArt,
  quelle: string,
  ownsEverything: boolean,
  zufall: Zufall,
  extraEdelsteine = 0,
  herkunft: string | null = null,
): Promise<Omit<KistenFund, 'stand'>> {
  const stand = await sammelstandVon(tx, accountId, ownsEverything);
  const inhalt = inhaltWuerfeln(art, stand, zufall);
  const fertig = await inhaltAnwenden(tx, accountId, inhalt, extraEdelsteine);
  const [zeile] = await tx
    .insert(s.kiste)
    .values({ accountId, art, quelle, herkunft, inhalt: { ...inhalt, extraEdelsteine, fertig }, geoeffnetAm: new Date() })
    .returning({ id: s.kiste.id });
  return { kisteId: zeile!.id, art, quelle, inhalt, extraEdelsteine, fertig };
}

// ---------------------------------------------------------------------------
// Sieges-Kisten und Regal
// ---------------------------------------------------------------------------

export type SiegesErgebnis = { readonly art: SiegesArt; readonly platz: number } | { readonly voll: true };

/**
 * Ein Sieg legt eine Kiste ins Regal — oder keine, wenn es voll ist.
 *
 * Ein volles Regal verschluckt den Sieg nicht stumm: Das Ergebnis sagt es,
 * und die Partie-Nachricht trägt es zum Bildschirm (Robin: „Ist das Regal
 * voll, bringt ein Sieg keine Kiste, und das wird angezeigt").
 */
export async function siegesKisteVergeben(
  db: Db,
  accountId: string,
  verteilung: 'menschen' | 'bots',
  herkunft: string,
  zufall: Zufall = Math.random,
): Promise<SiegesErgebnis> {
  return db.transaction(async (transaktion) => {
    const tx = transaktion as unknown as Tx;
    // Das Partie-Ende wartet auf diese Transaktion. Hängt die Kontozeile (ein
    // anderer Aufruf hält sie), soll sie nach kurzer Zeit aufgeben, statt das
    // Partie-Ende mitzureißen: Eine fehlende Kiste ist ein Ärgernis, ein Tisch
    // ohne Schlussmeldung ein Ausfall (codex-Prüfung zu #710).
    await tx.execute(sql`set local lock_timeout = '2s'`);
    await sperren(tx, accountId);
    // Dieselbe Partie und derselbe Sitz bringen höchstens eine Kiste, auch wenn
    // die Abrechnung ein zweites Mal läuft (etwa nach einem Neustart).
    const [schon] = await tx
      .select({ art: s.kiste.art, platz: s.kiste.platz })
      .from(s.kiste)
      .where(and(eq(s.kiste.accountId, accountId), eq(s.kiste.herkunft, herkunft)));
    if (schon) return { art: schon.art as SiegesArt, platz: schon.platz ?? 0 };
    const belegt = await tx
      .select({ platz: s.kiste.platz })
      .from(s.kiste)
      .where(and(eq(s.kiste.accountId, accountId), isNull(s.kiste.geoeffnetAm), isNotNull(s.kiste.platz)));
    const besetzt = new Set(belegt.map((z) => z.platz));
    const platz = Array.from({ length: REGAL_PLAETZE }, (_, i) => i).find((i) => !besetzt.has(i));
    if (platz === undefined) return { voll: true as const };
    const art = siegesKisteWuerfeln(verteilung, zufall);
    await tx.insert(s.kiste).values({ accountId, art, quelle: verteilung === 'bots' ? 'sieg-bots' : 'sieg', platz, herkunft });
    return { art, platz };
  });
}

export type RegalZustand = 'wartet' | 'schliesst' | 'fertig';

export interface RegalKiste {
  readonly id: string;
  readonly art: KistenArt;
  readonly platz: number;
  readonly zustand: RegalZustand;
  readonly fertigAb: string | null;
  /** Restzeit bis offen (bei `wartet` die volle Aufschließzeit). */
  readonly restMs: number;
  /** Was Abkürzen jetzt kostet. 0, wenn sie schon fertig ist. */
  readonly abkuerzenPreis: number;
}

function regalZeile(
  zeile: { id: string; art: string; platz: number | null; aufschliessenAb: Date | null; fertigAb: Date | null },
  now: Date,
): RegalKiste {
  const art = zeile.art as SiegesArt;
  const dauer = AUFSCHLIESSEN_MS[art] ?? 0;
  let zustand: RegalZustand = 'wartet';
  let restMs = dauer;
  if (zeile.fertigAb) {
    restMs = Math.max(0, zeile.fertigAb.getTime() - now.getTime());
    zustand = restMs === 0 ? 'fertig' : 'schliesst';
  }
  return {
    id: zeile.id,
    art,
    platz: zeile.platz ?? 0,
    zustand,
    fertigAb: zeile.fertigAb ? zeile.fertigAb.toISOString() : null,
    restMs,
    abkuerzenPreis: zustand === 'fertig' ? 0 : abkuerzenPreis(restMs),
  };
}

async function regalZeilen(tx: Tx, accountId: string) {
  return tx
    .select({ id: s.kiste.id, art: s.kiste.art, platz: s.kiste.platz, aufschliessenAb: s.kiste.aufschliessenAb, fertigAb: s.kiste.fertigAb })
    .from(s.kiste)
    .where(and(eq(s.kiste.accountId, accountId), isNull(s.kiste.geoeffnetAm), isNotNull(s.kiste.platz)));
}

/** Die vier Plätze, leer als `null`. */
export async function regalVon(db: Db, accountId: string, now = new Date()): Promise<(RegalKiste | null)[]> {
  const zeilen = await regalZeilen(db, accountId);
  const plaetze: (RegalKiste | null)[] = Array.from({ length: REGAL_PLAETZE }, () => null);
  for (const zeile of zeilen) {
    if (zeile.platz !== null && zeile.platz < REGAL_PLAETZE) plaetze[zeile.platz] = regalZeile(zeile, now);
  }
  return plaetze;
}

async function regalKisteLesen(tx: Tx, accountId: string, kisteId: string) {
  const [zeile] = await tx
    .select()
    .from(s.kiste)
    .where(and(eq(s.kiste.id, kisteId), eq(s.kiste.accountId, accountId)))
    .for('update');
  if (!zeile || zeile.platz === null) throw notFound('kisteUnbekannt');
  if (zeile.geoeffnetAm) throw conflict('chestAlreadyOpened');
  return zeile;
}

/**
 * Aufschließen beginnen. Es schließt immer nur eine Kiste gleichzeitig auf.
 * Läuft schon eine, ist das ein Konflikt und kein stilles Einreihen.
 */
export async function kisteAufschliessen(db: Db, accountId: string, kisteId: string, now = new Date()): Promise<(RegalKiste | null)[]> {
  await db.transaction(async (transaktion) => {
    const tx = transaktion as unknown as Tx;
    await sperren(tx, accountId);
    const zeile = await regalKisteLesen(tx, accountId, kisteId);
    if (zeile.fertigAb) throw conflict('kisteSchliesstSchon');
    const laeuft = (await regalZeilen(tx, accountId)).some((z) => z.fertigAb && z.fertigAb.getTime() > now.getTime());
    if (laeuft) throw conflict('kisteAndereSchliesst');
    const dauer = AUFSCHLIESSEN_MS[zeile.art as SiegesArt] ?? 0;
    await tx
      .update(s.kiste)
      .set({ aufschliessenAb: now, fertigAb: new Date(now.getTime() + dauer) })
      .where(eq(s.kiste.id, kisteId));
  });
  return regalVon(db, accountId, now);
}

async function regalKisteOeffnen(
  db: Db,
  accountId: string,
  kisteId: string,
  abkuerzen: boolean,
  zeitpunkt: Date | undefined,
  zufall: Zufall,
): Promise<KistenFund> {
  return db.transaction(async (transaktion) => {
    const tx = transaktion as unknown as Tx;
    const konto = await sperren(tx, accountId);
    const zeile = await regalKisteLesen(tx, accountId, kisteId);
    // Die Uhr erst NACH der Sperre lesen: Wer auf die Kontozeile gewartet hat,
    // während die Kiste fertig wurde, zahlt sonst für Zeit, die schon vorbei ist.
    const now = zeitpunkt ?? new Date();
    const ansicht = regalZeile(zeile, now);
    if (abkuerzen) {
      // Inzwischen fertig: einfach öffnen, ohne Edelsteine und ohne Fehler —
      // der Spieler wollte die Kiste offen haben, und das ist sie jetzt.
      if (ansicht.zustand !== 'fertig') await abbuchen(tx, accountId, 'gems', ansicht.abkuerzenPreis);
    } else if (ansicht.zustand !== 'fertig') {
      throw conflict('kisteNochZu');
    }
    const art = zeile.art as KistenArt;
    const stand = await sammelstandVon(tx, accountId, entitlementsFor(konto).ownsEverything);
    const inhalt = inhaltWuerfeln(art, stand, zufall);
    const fertig = await inhaltAnwenden(tx, accountId, inhalt);
    // Der Platz wird frei, weil die Zeile jetzt geöffnet ist (Teilindex).
    await tx
      .update(s.kiste)
      .set({ inhalt: { ...inhalt, extraEdelsteine: 0, fertig }, geoeffnetAm: now, fertigAb: zeile.fertigAb ?? now })
      .where(eq(s.kiste.id, kisteId));
    // Der Stand in derselben Transaktion: Ein Fehler beim Lesen danach meldete
    // sonst einen Fehlschlag für etwas, das längst gebucht ist.
    return { kisteId, art, quelle: zeile.quelle, inhalt, extraEdelsteine: 0, fertig, stand: await standVon(tx, accountId) };
  });
}

/** Eine fertige Kiste aus dem Regal öffnen. */
export function kisteOeffnen(db: Db, accountId: string, kisteId: string, now?: Date, zufall: Zufall = Math.random): Promise<KistenFund> {
  return regalKisteOeffnen(db, accountId, kisteId, false, now, zufall);
}

/** Mit Edelsteinen abkürzen und sofort öffnen (1 je angefangene 10 Minuten, mindestens 1). */
export function kisteAbkuerzen(db: Db, accountId: string, kisteId: string, now?: Date, zufall: Zufall = Math.random): Promise<KistenFund> {
  return regalKisteOeffnen(db, accountId, kisteId, true, now, zufall);
}

// ---------------------------------------------------------------------------
// Tageskiste, Stufenkisten, Kauf-Kisten
// ---------------------------------------------------------------------------

/**
 * Die Tageskiste: einmal am Tag, ab 5 von 8 erfüllten Aufgaben.
 *
 * Die Sperre ist dieselbe Zeile in `chest_claim` wie bei der alten
 * Tagestruhe (`tag-2026-12-07`). Wer an diesem Tag die alte geholt hat, holt
 * keine neue mehr.
 */
export async function tagesKisteOeffnen(db: Db, accountId: string, now = new Date(), zufall: Zufall = Math.random): Promise<KistenFund> {
  if ((await erfuellteAufgaben(db, accountId, now)) < TAGESKISTE_AB_AUFGABEN) throw conflict('kisteAufgabenFehlen');
  return einmaligOeffnen(db, accountId, tagesTruheId(heute(now)), 'tag', 'holz', 'tag', 0, zufall);
}

/** Eine Stufenkiste: dieselben Stufen wie die alten Stufentruhen, neuer Inhalt, feste Edelsteine wie bisher. */
export async function stufenKisteOeffnen(db: Db, accountId: string, stufe: number, zufall: Zufall = Math.random): Promise<KistenFund> {
  const eintrag = STUFENTRUHEN.find((t) => t.stufe === stufe);
  if (!eintrag) throw notFound('chestUnknown');
  const [konto] = await db.select({ xp: s.account.xp }).from(s.account).where(eq(s.account.id, accountId));
  if (!konto) throw notFound('accountUnknown');
  if (stufeFuerPunkte(konto.xp) < stufe) throw conflict('chestLocked');
  return einmaligOeffnen(db, accountId, stufenTruheId(stufe), kisteFuerGrad(eintrag.grad), eintrag.grad, 'stufe', STUFEN_EDELSTEINE[eintrag.grad], zufall);
}

async function einmaligOeffnen(
  db: Db,
  accountId: string,
  chestId: string,
  art: KistenArt,
  grad: 'holz' | 'bronze' | 'silber' | 'gold' | 'diamant',
  quelle: string,
  extraEdelsteine: number,
  zufall: Zufall,
): Promise<KistenFund> {
  return db.transaction(async (transaktion) => {
    const tx = transaktion as unknown as Tx;
    const konto = await sperren(tx, accountId);
    // Die Sperre zuerst: Nur wer die Zeile anlegt, würfelt.
    const eingetragen = await tx
      .insert(s.chestClaim)
      .values({ accountId, chestId, grade: grad, coins: 0 })
      .onConflictDoNothing()
      .returning({ chestId: s.chestClaim.chestId });
    if (eingetragen.length === 0) throw conflict('chestAlreadyOpened');
    const fund = await sofortOeffnen(tx, accountId, art, quelle, entitlementsFor(konto).ownsEverything, zufall, extraEdelsteine);
    await tx
      .update(s.chestClaim)
      .set({ coins: fund.inhalt.muenzen })
      .where(and(eq(s.chestClaim.accountId, accountId), eq(s.chestClaim.chestId, chestId)));
    return { ...fund, stand: await standVon(tx, accountId) };
  });
}

/** Die Arten, die man kaufen kann — eigene Schlüssel, kein `constructor` aus dem Prototyp. */
export function istKaufArt(art: string): art is KistenArt {
  return Object.hasOwn(KAUF_KISTEN, art);
}

/**
 * Eine Kauf-Kiste gegen Edelsteine: sofort offen, Inhalt wie erspielt.
 *
 * `anfrage` ist eine Kennung, die der Bildschirm je Kauf einmal würfelt und
 * bei einer Wiederholung gleich lässt. Kam die erste Antwort nie an (Funkloch),
 * bucht die Wiederholung nicht ein zweites Mal ab, sondern liefert dieselbe
 * Kiste noch einmal (codex-Prüfung zu #710).
 */
export async function kisteKaufen(db: Db, accountId: string, art: string, zufall: Zufall = Math.random, anfrage?: string): Promise<KistenFund> {
  if (!istKaufArt(art)) throw notFound('chestUnknown');
  const preis = KAUF_KISTEN[art]!;
  const herkunft = anfrage ? `kauf:${anfrage}` : null;
  return db.transaction(async (transaktion) => {
    const tx = transaktion as unknown as Tx;
    const konto = await sperren(tx, accountId);
    if (herkunft) {
      const [schon] = await tx
        .select()
        .from(s.kiste)
        .where(and(eq(s.kiste.accountId, accountId), eq(s.kiste.herkunft, herkunft)));
      if (schon) {
        const gespeichert = schon.inhalt as KistenInhalt & { extraEdelsteine?: number; fertig?: string[] };
        return {
          kisteId: schon.id,
          art: schon.art as KistenArt,
          quelle: schon.quelle,
          inhalt: gespeichert,
          extraEdelsteine: gespeichert.extraEdelsteine ?? 0,
          fertig: gespeichert.fertig ?? [],
          stand: await standVon(tx, accountId),
        };
      }
    }
    await abbuchen(tx, accountId, 'gems', preis);
    const fund = await sofortOeffnen(tx, accountId, art, 'kauf', entitlementsFor(konto).ownsEverything, zufall, 0, herkunft);
    return { ...fund, stand: await standVon(tx, accountId) };
  });
}

/**
 * Die Kiste einer Trophäenweg-Station, in der Transaktion des Wegs. Die
 * Sperre (`weg_abholung`) hat der Aufrufer da schon angelegt.
 */
export async function wegKisteOeffnen(
  tx: Db,
  accountId: string,
  grad: 'holz' | 'bronze' | 'silber' | 'gold' | 'diamant',
  zufall: Zufall = Math.random,
): Promise<Omit<KistenFund, 'stand'>> {
  const konto = await sperren(tx, accountId);
  return sofortOeffnen(tx, accountId, kisteFuerGrad(grad), 'weg', entitlementsFor(konto).ownsEverything, zufall);
}

// ---------------------------------------------------------------------------
// Joker und Auffüllen
// ---------------------------------------------------------------------------

/**
 * Joker einsetzen: Jeder ersetzt ein Teil eines beliebigen Skins oder Emotes
 * seiner Stufe. Mehr Joker, als dem Stück fehlen, werden nicht verbraucht.
 */
export async function jokerEinsetzen(db: Db, accountId: string, ziel: string, anzahl: number): Promise<{ readonly fertig: boolean; readonly hat: number; readonly benoetigt: number }> {
  const bedarf = benoetigtFuer(ziel);
  if (!bedarf) throw notFound('itemUnknown');
  if (!Number.isInteger(anzahl) || anzahl < 1) throw conflict('jokerAnzahl');
  return db.transaction(async (transaktion) => {
    const tx = transaktion as unknown as Tx;
    await sperren(tx, accountId);
    const hat = await besitzOderTeile(tx, accountId, ziel);
    if (hat === 'besitzt') throw conflict('itemAlreadyOwned');
    const setzen = Math.min(anzahl, bedarf.benoetigt - hat);
    const abgezogen = await tx
      .update(s.kontoVorrat)
      .set({ anzahl: sql`${s.kontoVorrat.anzahl} - ${setzen}` })
      .where(
        and(
          eq(s.kontoVorrat.accountId, accountId),
          eq(s.kontoVorrat.art, 'joker'),
          eq(s.kontoVorrat.kennung, bedarf.stufe),
          sql`${s.kontoVorrat.anzahl} >= ${setzen}`,
        ),
      )
      .returning({ anzahl: s.kontoVorrat.anzahl });
    if (abgezogen.length === 0) throw conflict('jokerFehlen');
    const fertig = await teileAblegen(tx, accountId, ziel, setzen);
    return { fertig, hat: fertig ? bedarf.benoetigt : hat + setzen, benoetigt: bedarf.benoetigt };
  });
}

/** Die fehlenden Teile eines Stücks mit Edelsteinen auffüllen, anteilig vom Direktpreis. */
export async function teileAuffuellen(db: Db, accountId: string, ziel: string): Promise<{ readonly bezahlt: number; readonly stand: Stand }> {
  const bedarf = benoetigtFuer(ziel);
  if (!bedarf) throw notFound('itemUnknown');
  // Ohne Edelsteinpreis gibt es nichts anteilig zu rechnen: Auffüllen hieße
  // dann „gratis" (codex-Prüfung zu #710). `sammelEmotes` lässt solche Stücke
  // schon nicht herein; die Prüfung hier hält auch, wenn sich das einmal ändert.
  if (!(bedarf.direktpreis > 0)) throw forbidden('itemNotForSale');
  return db.transaction(async (transaktion) => {
    const tx = transaktion as unknown as Tx;
    await sperren(tx, accountId);
    const hat = await besitzOderTeile(tx, accountId, ziel);
    if (hat === 'besitzt') throw conflict('itemAlreadyOwned');
    const preis = auffuellenPreis(bedarf.direktpreis, bedarf.benoetigt, hat);
    await abbuchen(tx, accountId, 'gems', preis);
    await besitzEintragen(tx, accountId, ziel);
    return { bezahlt: preis, stand: await standVon(tx, accountId) };
  });
}

async function besitzOderTeile(tx: Tx, accountId: string, ziel: string): Promise<number | 'besitzt'> {
  const [besitz] = await tx
    .select({ id: s.accountCosmetic.itemId })
    .from(s.accountCosmetic)
    .where(and(eq(s.accountCosmetic.accountId, accountId), eq(s.accountCosmetic.itemId, ziel)));
  if (besitz) return 'besitzt';
  const [teil] = await tx
    .select({ anzahl: s.kontoVorrat.anzahl })
    .from(s.kontoVorrat)
    .where(and(eq(s.kontoVorrat.accountId, accountId), eq(s.kontoVorrat.art, 'teil'), eq(s.kontoVorrat.kennung, ziel)));
  return teil?.anzahl ?? 0;
}

// ---------------------------------------------------------------------------
// Übersicht
// ---------------------------------------------------------------------------

export interface SammelAnsicht {
  readonly id: string;
  readonly art: 'skin' | 'emote';
  readonly stufe: TeilStufe;
  readonly hat: number;
  readonly benoetigt: number;
  readonly besitzt: boolean;
  /** Was Auffüllen jetzt kostet; 0, wenn schon im Besitz. */
  readonly auffuellenPreis: number;
}

export interface KistenUebersicht {
  readonly regal: readonly (RegalKiste | null)[];
  readonly tag: { readonly geholt: boolean; readonly erfuellt: number; readonly noetig: number };
  readonly stufen: readonly {
    readonly stufe: number;
    readonly art: KistenArt;
    readonly edelsteine: number;
    readonly offen: boolean;
    readonly geholt: boolean;
    readonly fehltStufen: number;
  }[];
  readonly sammlung: readonly SammelAnsicht[];
  readonly joker: Readonly<Record<TeilStufe, number>>;
  readonly boosts: Readonly<Record<string, number>>;
  /** Boosts, die gerade wirken (nicht abgelaufen); `bis` null = wartet auf seinen Verbrauch. */
  readonly aktiv: readonly AktiverBoost[];
  readonly kauf: readonly { readonly art: KistenArt; readonly preis: number }[];
  readonly chancen: readonly KistenChancen[];
}

/** Alles, was der Bildschirm über Kisten braucht, in einem Aufruf. */
export async function kistenFuer(db: Db, accountId: string, now = new Date()): Promise<KistenUebersicht> {
  const [konto] = await db.select().from(s.account).where(eq(s.account.id, accountId));
  if (!konto) throw notFound('accountUnknown');
  const ownsEverything = entitlementsFor(konto).ownsEverything;

  const [regal, erfuellt, claims, vorrat, besitzZeilen, aktiv] = await Promise.all([
    regalVon(db, accountId, now),
    erfuellteAufgaben(db, accountId, now),
    db.select({ chestId: s.chestClaim.chestId }).from(s.chestClaim).where(eq(s.chestClaim.accountId, accountId)),
    db.select().from(s.kontoVorrat).where(eq(s.kontoVorrat.accountId, accountId)),
    db.select({ itemId: s.accountCosmetic.itemId }).from(s.accountCosmetic).where(eq(s.accountCosmetic.accountId, accountId)),
    aktiveBoosts(db, accountId, now),
  ]);
  const geholt = new Set(claims.map((c) => c.chestId));
  const besitz = new Set(besitzZeilen.map((z) => z.itemId));
  const stufeJetzt = stufeFuerPunkte(konto.xp);
  const zaehler = (art: string) => new Map(vorrat.filter((v) => v.art === art).map((v) => [v.kennung, v.anzahl]));
  const teile = zaehler('teil');
  const jokerZ = zaehler('joker');

  const sammlung: SammelAnsicht[] = [
    ...sammelSkins().map((st) => ({ id: st.id, art: 'skin' as const, stufe: teilStufe(st.seltenheit), preis: st.preis.gems })),
    ...sammelEmotes().map((w) => ({ id: w.id, art: 'emote' as const, stufe: teilStufe(w.seltenheit), preis: w.preis.gems })),
  ].map(({ id, art, stufe, preis }) => {
    const benoetigt = (art === 'skin' ? TEILE_JE_SKIN : TEILE_JE_EMOTE)[stufe];
    const hatEs = ownsEverything || besitz.has(id);
    const hat = hatEs ? benoetigt : Math.min(benoetigt, teile.get(id) ?? 0);
    return { id, art, stufe, hat, benoetigt, besitzt: hatEs, auffuellenPreis: hatEs ? 0 : auffuellenPreis(preis, benoetigt, hat) };
  });

  return {
    regal,
    tag: { geholt: geholt.has(tagesTruheId(heute(now))), erfuellt, noetig: TAGESKISTE_AB_AUFGABEN },
    stufen: STUFENTRUHEN.map((t) => ({
      stufe: t.stufe,
      art: kisteFuerGrad(t.grad),
      edelsteine: STUFEN_EDELSTEINE[t.grad],
      offen: stufeJetzt >= t.stufe && !geholt.has(stufenTruheId(t.stufe)),
      geholt: geholt.has(stufenTruheId(t.stufe)),
      fehltStufen: Math.max(0, t.stufe - stufeJetzt),
    })),
    sammlung,
    joker: Object.fromEntries(TEIL_STUFEN.map((st) => [st, jokerZ.get(st) ?? 0])) as Record<TeilStufe, number>,
    boosts: Object.fromEntries(vorrat.filter((v) => v.art === 'boost' && v.anzahl > 0).map((v) => [v.kennung, v.anzahl])),
    aktiv,
    kauf: Object.entries(KAUF_KISTEN).map(([art, preis]) => ({ art: art as KistenArt, preis: preis! })),
    chancen: chancenListe(),
  };
}

/**
 * Wie viele Kisten bereitliegen — für `/api/me` und die Zahl an der
 * Aufgaben-Pille: fertige im Regal, die Tageskiste (falls erreicht) und
 * offene Stufenkisten.
 */
export async function bereiteKisten(db: Db, accountId: string, xp: number, now = new Date()): Promise<number> {
  const regal = await regalVon(db, accountId, now);
  const fertig = regal.filter((k) => k?.zustand === 'fertig').length;
  const stufeJetzt = stufeFuerPunkte(xp);
  const ids = [
    ...STUFENTRUHEN.filter((t) => stufeJetzt >= t.stufe).map((t) => stufenTruheId(t.stufe)),
    tagesTruheId(heute(now)),
  ];
  const claims = await db.select({ chestId: s.chestClaim.chestId }).from(s.chestClaim).where(eq(s.chestClaim.accountId, accountId));
  const geholt = new Set(claims.map((c) => c.chestId));
  const stufen = ids.filter((id) => id.startsWith('stufe-') && !geholt.has(id)).length;
  const tagOffen = !geholt.has(tagesTruheId(heute(now))) && (await erfuellteAufgaben(db, accountId, now)) >= TAGESKISTE_AB_AUFGABEN;
  return fertig + stufen + (tagOffen ? 1 : 0);
}
