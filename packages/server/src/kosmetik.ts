/**
 * Der Pinguin und seine Ausstattung.
 *
 * Dieselbe Trennung wie bei Kartenblatt und Szenerie: **Der Server kennt
 * Kennung, Platz und Preis, nie das Aussehen.** Wie eine Wollmuetze aussieht,
 * weiss allein der Client — und muss es auch, denn ein Bild, das der Server
 * kennt, waere ein Bild, das er ausliefern muesste.
 *
 * Fuenf Plaetze, weil sich fuenf am Pinguin ueberschneidungsfrei zeichnen
 * lassen: Kopf, Rumpf, Fuesse, eine Flosse, und der Raum ringsum. Ein
 * sechster Platz ist ein Eintrag in `SLOTS` und keine Migration — die
 * Zuordnung steht in `account_avatar` als Zeile, nicht als Spalte.
 *
 * **Jedes Stueck hat zwei Preise**, einen in Muenzen und einen in Edelsteinen;
 * bezahlt wird mit einer der beiden, und der Kaeufer waehlt. Gefuehrt wird
 * trotzdem nur eine Zahl je Stueck — die zweite leitet `waehrung.ts` aus dem
 * Kurs ab. Zwei von Hand gepflegte Preise waeren zwei Wahrheiten, und die
 * zweite faellt erst auf, wenn jemand den billigeren Weg gefunden hat.
 *
 * Dass damit auch die legendaeren Stuecke erspielbar sind, ist die Folge und
 * gewollt: Sie kosten in Muenzen das Fuenfzehnfache, sind also weit teurer als
 * alles andere im Regal, aber nicht mehr unerreichbar fuer den, der nicht zahlt.
 *
 * **Preis 0 heisst "gehoert allen".** Dafuer entsteht keine Besitzzeile: Sonst
 * bekaeme jedes neue Konto fuenf Zeilen geschenkt, nur damit es einen Pulli
 * anziehen darf. Besitz wird deshalb immer ueber `besitzt()` gefragt und nie
 * allein ueber die Tabelle.
 *
 * **Die Preise sind vorlaeufig.** Sie stehen hier, damit der Shop echte Zahlen
 * zeigt und die Abbuchung wirklich laeuft; ausbalanciert ist daran nichts.
 * Wer sie aendert, aendert nur diese Datei — alte Besitzzeilen bleiben gueltig,
 * weil dort kein Preis steht.
 */

import { eq } from 'drizzle-orm';

import type { Db } from './db/types.js';
import * as s from './db/schema.js';
import { notFound } from './errors.js';
import { inEdelsteine, inMuenzen, type Waehrung } from './waehrung.js';

// ---------------------------------------------------------------------------
// Plaetze
// ---------------------------------------------------------------------------

/**
 * `hals` (Robin, 05.12.2026) ist der achte: Schal, Fliege, Kette. Die Skins
 * sind seitdem **Sets** aus Teilen fuer Kopf, Hals, Brille und Oberteil (siehe
 * `SET_TEILE`), und jedes Teil laesst sich mit Teilen anderer Sets mischen.
 * Der Pinguin darunter ist fuer alle derselbe.
 *
 * `skin` ist der siebte Platz und anders als die sechs davor: Er wechselt nicht
 * ein Stueck am gemalten Pinguin, sondern den ganzen 3D-Pinguin der Lobby und
 * des Profils (Robin, 29.11.2026 — ein Pinguin je Spieler, Skins gegen
 * Edelsteine). Er steht trotzdem hier und nicht in einer eigenen Tabelle:
 * Kaufen, Besitz (`account_cosmetic`) und Anziehen (`account_avatar`) laufen
 * damit ohne Migration ueber dieselben Wege, und der getragene Skin kommt mit
 * `/api/me` auf jedes Geraet. Der alte Kleiderschrank kennt den Platz nicht
 * (seine Liste steht im Client) und zeigt ihn deshalb auch nicht.
 */
export const SLOTS = ['hut', 'brille', 'oberteil', 'schuhe', 'hand', 'aura', 'skin', 'hals'] as const;
export type Slot = (typeof SLOTS)[number];

export function istSlot(wert: string): wert is Slot {
  return (SLOTS as readonly string[]).includes(wert);
}

// ---------------------------------------------------------------------------
// Katalog
// ---------------------------------------------------------------------------

/**
 * Seltenheit. Steuert im Client nur den Rahmen — sie ist eine Aussage ueber
 * den Preis, keine ueber die Wirkung: **Kosmetik veraendert nie das Spiel.**
 * Ein Hut, der Trumpf sticht, waere der Anfang von Pay-to-win.
 */
export const SELTENHEITEN = ['gewoehnlich', 'selten', 'episch', 'legendaer'] as const;
export type Seltenheit = (typeof SELTENHEITEN)[number];

/**
 * Woher ein Stueck kommt.
 *
 * `shop` ist kaufbar, `geschenk` nicht — es gibt nur einen Weg hinein (heute:
 * den Geburtstag). Ohne diese Unterscheidung waere das Geburtstagsoutfit fuer
 * 200 Muenzen zu haben, und der Geburtstag damit belanglos.
 */
export type Herkunft = 'shop' | 'geschenk';

/**
 * Was ein Stueck kostet — in beiden Waehrungen.
 *
 * Beide Zahlen stehen gleichberechtigt da, damit die Oberflaeche nicht rechnen
 * muss und der Server nicht zweimal: Der Client zeigt, was hier steht.
 */
export interface Preis {
  readonly coins: number;
  readonly gems: number;
}

export interface Stueck {
  readonly id: string;
  readonly slot: Slot;
  readonly nameKey: string;
  readonly seltenheit: Seltenheit;
  readonly herkunft: Herkunft;
  /** 0 in beiden Waehrungen heisst: gehoert allen, kein Kauf noetig. */
  readonly preis: Preis;
  /**
   * Teil eines Sets: die Kennung des Skins (`skin-<figur>`), der es mitbringt.
   * Wer das Set besitzt, besitzt das Teil (`besitzt`), ohne eigene Zeile —
   * so gilt jeder schon gekaufte Skin sofort fuer alle seine Teile.
   */
  readonly set?: string;
}

/**
 * Der Katalog.
 *
 * Je Platz ein Stueck zum Preis 0, damit der Kleiderschrank ohne eine einzige
 * Muenze benutzbar ist — ein Editor, der beim ersten Oeffnen nur Schloesser
 * zeigt, erklaert sich nicht.
 *
 * Darueber je Platz eine Reihe, deren Preis in **Muenzen** gefuehrt wird, und
 * genau ein legendaeres Stueck, dessen Preis in **Edelsteinen** gefuehrt wird.
 * Welche Waehrung hier steht, sagt nur, worin die Zahl gepflegt ist — kaufen
 * kann man jedes Stueck in beiden (siehe Kopf der Datei). Das legendaere ist
 * je Platz eines, und der teuerste Platz ist die Aura, weil sie am weitesten
 * sichtbar ist.
 */
export const KATALOG: readonly Stueck[] = [
  // --- Kopf ---------------------------------------------------------------
  frei('hut-wollmuetze', 'hut'),
  muenzen('hut-strohhut', 'hut', 120),
  muenzen('hut-zylinder', 'hut', 250, 'selten'),
  muenzen('hut-bergsteiger', 'hut', 400, 'episch'),
  edelsteine('hut-krone', 'hut', 40, 'legendaer'),
  geschenk('hut-partyhut', 'hut', 'episch'),
  geschenk('hut-doktorhut', 'hut', 'legendaer'),

  // --- Augen ----------------------------------------------------------------
  // Eigener Platz und nicht Teil des Hutes: Wer eine Sonnenbrille aufsetzt,
  // soll seine Muetze behalten duerfen. Die Brille liegt beim Zeichnen unter
  // dem Hut, damit ein breiter Hutrand darueber faellt.
  frei('brille-keine', 'brille'),
  muenzen('brille-sonnenbrille', 'brille', 140),
  muenzen('brille-lesebrille', 'brille', 140),
  muenzen('brille-taucherbrille', 'brille', 220, 'selten'),
  muenzen('brille-skibrille', 'brille', 320, 'selten'),
  edelsteine('brille-monokel', 'brille', 45, 'legendaer'),

  // --- Rumpf --------------------------------------------------------------
  frei('oberteil-pulli', 'oberteil'),
  muenzen('oberteil-trikot', 'oberteil', 120),
  muenzen('oberteil-weste', 'oberteil', 200),
  muenzen('oberteil-regenjacke', 'oberteil', 320, 'selten'),
  edelsteine('oberteil-frack', 'oberteil', 60, 'legendaer'),
  geschenk('oberteil-meisterrobe', 'oberteil', 'legendaer'),

  // --- Fuesse -------------------------------------------------------------
  frei('schuhe-flossen', 'schuhe'),
  muenzen('schuhe-gummistiefel', 'schuhe', 100),
  muenzen('schuhe-turnschuhe', 'schuhe', 180),
  muenzen('schuhe-schlittschuhe', 'schuhe', 260, 'selten'),
  edelsteine('schuhe-goldstiefel', 'schuhe', 50, 'legendaer'),

  // --- Flosse -------------------------------------------------------------
  frei('hand-kakao', 'hand'),
  muenzen('hand-kartenfaecher', 'hand', 150),
  muenzen('hand-wanderstab', 'hand', 220),
  muenzen('hand-laterne', 'hand', 300, 'selten'),
  edelsteine('hand-zauberstab', 'hand', 55, 'legendaer'),

  // --- Ringsum ------------------------------------------------------------
  frei('aura-glitzer', 'aura'),
  muenzen('aura-blaetter', 'aura', 200),
  muenzen('aura-schneeflocken', 'aura', 280, 'selten'),
  muenzen('aura-funken', 'aura', 380, 'episch'),
  edelsteine('aura-sterne', 'aura', 70, 'legendaer'),
  geschenk('aura-konfetti', 'aura', 'episch'),

  // --- Flying Bro ---------------------------------------------------------
  // Aussehen zum Schleuderspiel (docs/SPEZIFIKATION-FLYINGBRO.md, „Kosmetik
  // fuer den Hauptshop"): in den sechs vorhandenen Plaetzen, kein eigener —
  // ein neuer Platz waere eine neue Ebene in jedem Pinguinbild. Bezahlt wird
  // wie ueberall mit Muenzen oder Edelsteinen, NIE mit Flugmeilen: Die bleiben
  // im Spiel (flyingbro-kern/shop.ts), sonst fuehrte ein Weg von den Meilen
  // ins Hub. Die Kartenkiste in der Flosse ist der Schleuder-Look — die
  // Schleuder des Spiels ist ein Band zwischen zwei Kartenkisten.
  muenzen('hut-fliegerkappe', 'hut', 220, 'selten'),
  muenzen('brille-fliegerbrille', 'brille', 180),
  muenzen('oberteil-fliegerschal', 'oberteil', 260, 'selten'),
  muenzen('aura-kondensstreifen', 'aura', 380, 'episch'),
  edelsteine('hand-kartenkiste', 'hand', 45, 'legendaer'),
  // Nur fuer alle Sterne (flyingbro.ts, FLYINGBRO_GOLDHELM): kaeuflich waere
  // der Erfolg fuer ein paar hundert Muenzen zu haben.
  geschenk('hut-goldhelm', 'hut', 'legendaer'),

  // --- Skins --------------------------------------------------------------
  // Der ganze Pinguin (siehe `SLOTS`). Die Kennung hinter `skin-` ist die
  // Figur im Client (`public/start/gruppe/figuren/<figur>.webp`). `basis`
  // ist der Start-Pinguin mit gruener Kappe, runder Brille und BG-Abzeichen —
  // er gehoert allen, deshalb Preis 0 und keine Besitzzeile.
  //
  // Preise in Edelsteinen nach Seltenheit (Robin: „etwa 250–600"). Sie liegen
  // bewusst weit ueber einem Hut (40): Ein Skin ist der ganze Pinguin, den
  // jeder in der Lobby sieht. Wie bei jedem Stueck gilt der Muenzpreis aus dem
  // Kurs mit — fuer Skins das 15-fache, also nur fuer sehr Fleissige.
  frei('skin-basis', 'skin'),
  edelsteine('skin-lea', 'skin', 250, 'selten'),
  edelsteine('skin-mia', 'skin', 300, 'selten'),
  edelsteine('skin-robin', 'skin', 300, 'selten'),
  edelsteine('skin-eisvogel', 'skin', 450, 'episch'),
  edelsteine('skin-tom', 'skin', 450, 'episch'),
  edelsteine('skin-jonas', 'skin', 600, 'legendaer'),

  // --- Teile des Grundpinguins ------------------------------------------------
  // Robin (30.11.2026): „Wie lege ich Mütze etc. ab?“ — der neue Grundpinguin
  // ist nackt, Kappe, Brille und BG-Münze trägt man wie jedes andere Stück.
  // Gratis, weil sie zur Grundausstattung gehören. Gezeichnet werden sie nur
  // auf dem Grundpinguin (Client: TEIL_STUECK in startseite/lobby.ts).
  //
  // Seit dem 05.12.2026 das Set „Bro“. Die Muenze bleibt im Platz `oberteil`
  // (die Kennung traegt ihren Platz im Namen, und sie steht schon in Besitz-
  // und Avatarzeilen) — sie laesst sich also mit jedem Schal kombinieren,
  // nicht aber mit dem Pullunder.
  frei('hut-bg-kappe', 'hut'),
  frei('brille-bg-rund', 'brille'),
  frei('oberteil-bg-muenze', 'oberteil'),

  // --- Set-Teile ------------------------------------------------------------
  // Robin (05.12.2026): Die Skins werden Sets. Jedes Teil gehoert dem, der das
  // Set hat (`set`), und ist auch einzeln kaeuflich — einzeln zusammen teurer
  // als das Set, sonst kauft niemand das Set. Ein Set mit nur einem Teil
  // kostet einzeln dasselbe. Gemalt sind sie im Client als Ebenen auf dem
  // 2D-Grundpinguin (`public/start/gruppe/2d/teile/<kennung>.webp`).
  setTeil('hut-eisvogel-zylinder', 'hut', 320, 'episch', 'skin-eisvogel'),
  setTeil('hals-eisvogel-fliege', 'hals', 220, 'episch', 'skin-eisvogel'),
  setTeil('hut-robin-schiebermuetze', 'hut', 200, 'selten', 'skin-robin'),
  setTeil('oberteil-robin-pullunder', 'oberteil', 200, 'selten', 'skin-robin'),
  setTeil('hut-mia-bluete', 'hut', 160, 'selten', 'skin-mia'),
  setTeil('hals-mia-schal', 'hals', 220, 'selten', 'skin-mia'),
  setTeil('hut-tom-fliegerhaube', 'hut', 320, 'episch', 'skin-tom'),
  setTeil('hals-tom-schal', 'hals', 220, 'episch', 'skin-tom'),
  setTeil('hut-lea-bommelmuetze', 'hut', 250, 'selten', 'skin-lea'),
  setTeil('hut-jonas-dreispitz', 'hut', 600, 'legendaer', 'skin-jonas'),
];

/**
 * Die Teile je Set. `skin-basis` ist das Set „Bro“ mit Kappe, Muenze und
 * Brille; die uebrigen ergeben sich aus `set` im Katalog.
 */
export const SET_TEILE: Readonly<Record<string, readonly string[]>> = (() => {
  const teile: Record<string, string[]> = { 'skin-basis': ['hut-bg-kappe', 'oberteil-bg-muenze', 'brille-bg-rund'] };
  for (const stueck of KATALOG) if (stueck.set) (teile[stueck.set] ??= []).push(stueck.id);
  return teile;
})();

/** Die Plaetze, deren Teile man am Pinguin sieht — in Zeichenreihenfolge von hinten nach vorn. */
export const TEIL_PLAETZE = ['oberteil', 'hals', 'brille', 'hut'] as const;

/**
 * Welche Teile man am Pinguin sieht — die eine Regel fuer Spind, Buehne,
 * Gruppe und Freunde (der Client rechnet sie nicht nach):
 *
 *  - **Ein alter Skin** (`skin-<figur>`, nicht `basis`) zeigt sein Set. So
 *    steht, wer vor den Sets einen Skin gekauft und getragen hat, weiter so
 *    da; der Spind setzt beim ersten Umziehen `skin-basis` und die Teile.
 *  - **Nie angezogen** (keine Zeile in `skin` und den Teile-Plaetzen): das
 *    Set „Bro“. Ein neues Konto ist nicht nackt, und wer ablegt, hat damit
 *    eine `skin`-Zeile und bleibt abgelegt.
 *  - Sonst, was in den Plaetzen steht — **nur Set-Teile**. Die alten
 *    gezeichneten Extras (Robin, 05.12.2026: ausgeblendet) gibt es als Ebene
 *    nicht, also zeigt sie auch niemand.
 */
export function sichtbareTeile(getragen: Readonly<Partial<Record<string, string>>>): string[] {
  const skin = getragen.skin;
  if (skin && skin !== 'skin-basis' && SET_TEILE[skin]) return [...SET_TEILE[skin]];
  const bro = SET_TEILE['skin-basis'] ?? [];
  if (!skin && TEIL_PLAETZE.every((platz) => !getragen[platz])) return [...bro];
  return TEIL_PLAETZE.map((platz) => getragen[platz]).filter(
    (id): id is string => !!id && (!!stueckMit(id)?.set || bro.includes(id)),
  );
}

function setTeil(id: string, slot: Slot, gems: number, seltenheit: Seltenheit, set: string): Stueck {
  return { ...edelsteine(id, slot, gems, seltenheit), set };
}

function frei(id: string, slot: Slot): Stueck {
  return {
    id,
    slot,
    nameKey: `kosmetik.${id}`,
    seltenheit: 'gewoehnlich',
    herkunft: 'shop',
    preis: { coins: 0, gems: 0 },
  };
}

/** Preis in Muenzen gefuehrt, der Edelsteinpreis kommt aus dem Kurs. */
function muenzen(
  id: string,
  slot: Slot,
  coins: number,
  seltenheit: Seltenheit = 'gewoehnlich',
): Stueck {
  return {
    id,
    slot,
    nameKey: `kosmetik.${id}`,
    seltenheit,
    herkunft: 'shop',
    preis: { coins, gems: inEdelsteine(coins) },
  };
}

/** Preis in Edelsteinen gefuehrt, der Muenzpreis kommt aus dem Kurs. */
function edelsteine(id: string, slot: Slot, gems: number, seltenheit: Seltenheit): Stueck {
  return {
    id,
    slot,
    nameKey: `kosmetik.${id}`,
    seltenheit,
    herkunft: 'shop',
    preis: { coins: inMuenzen(gems), gems },
  };
}

/** Nur zu bekommen, nicht zu kaufen. Der Preis ist bewusst unerreichbar. */
function geschenk(id: string, slot: Slot, seltenheit: Seltenheit): Stueck {
  return {
    id,
    slot,
    nameKey: `kosmetik.${id}`,
    seltenheit,
    herkunft: 'geschenk',
    preis: { coins: 0, gems: 0 },
  };
}

const NACH_ID = new Map(KATALOG.map((stueck) => [stueck.id, stueck]));

export function stueckMit(id: string): Stueck | undefined {
  return NACH_ID.get(id);
}

/** Wirft, wenn es die Kennung nicht gibt. Fuer Endpunkte, die eine erwarten. */
export function requireStueck(id: string): Stueck {
  const stueck = NACH_ID.get(id);
  if (!stueck) throw notFound('itemUnknown');
  return stueck;
}

/**
 * Was das Stueck in dieser Waehrung kostet.
 *
 * Eine Funktion und kein `stueck.preis[waehrung]` an den Aufrufstellen: Der
 * Zugriff soll durch eine Stelle laufen, die sich anpassen laesst, falls je ein
 * Stueck nur in einer Waehrung zu haben sein soll.
 */
export function preisIn(stueck: Stueck, waehrung: Waehrung): number {
  return waehrung === 'gems' ? stueck.preis.gems : stueck.preis.coins;
}

/** Das Geburtstagsoutfit — was der Geburtstags-Pinguin einbringt. */
export const GEBURTSTAGS_OUTFIT = ['hut-partyhut', 'aura-konfetti'] as const;

/**
 * Das Doko-Meister-Outfit — nach sieben Tagen Lernserie (lernpfad.ts). Ein
 * Geschenk und nicht kaeuflich: Sonst waere es fuer Edelsteine zu haben, und
 * die Serie belanglos (dieselbe Begruendung wie beim Geburtstag).
 */
export const LERN_OUTFIT = ['hut-doktorhut', 'oberteil-meisterrobe'] as const;

/**
 * Der Goldhelm — fuer alle Sterne in Flying Bro (flyingbro.ts). Ein Geschenk
 * aus demselben Grund wie das Lern-Outfit: Der Erfolg soll sich nicht kaufen
 * lassen.
 */
export const FLYINGBRO_GOLDHELM = 'hut-goldhelm';

// ---------------------------------------------------------------------------
// Besitz und Getragenes
// ---------------------------------------------------------------------------

export interface Garderobe {
  /** Kennungen aller Stuecke, die diesem Konto gehoeren (ohne die freien). */
  readonly besitz: ReadonlySet<string>;
  /** Was gerade getragen wird, je Platz. Ein leerer Platz fehlt. */
  readonly getragen: Readonly<Partial<Record<Slot, string>>>;
}

/**
 * Was einem Konto gehoert und was es traegt.
 *
 * **Getragenes wird beim Lesen NICHT gegen den Besitz geprueft.** Der Besitz
 * wird beim Anziehen geprueft (`shop.ts`, `anziehen`), und gekaufte Stuecke
 * bleiben fuer immer — es gibt also keinen gewoehnlichen Weg, etwas zu tragen,
 * was einem nicht gehoert.
 *
 * Einen Grenzfall gibt es doch: Ein Testkonto (`ownsEverything`) darf alles
 * anziehen; verliert es das Merkmal, bleibt das Angezogene an. Das ist
 * hingenommen und nicht behoben, weil die Abhilfe teuer und der Fall
 * bedeutungslos ist: Die Pruefung muesste bei JEDEM `/api/me` laufen — dem
 * haeufigsten Aufruf der Anwendung —, und betroffen sind ausschliesslich
 * Konten aus `STAFF_EMAILS`. Kaeufliche Stuecke koennen nicht verfallen.
 *
 * Sollte es je zeitlich begrenzte Kosmetik geben (ein Stueck, das nur mit VIP
 * traegt), muss diese Entscheidung neu getroffen werden.
 */
export async function garderobeVon(db: Db, accountId: string): Promise<Garderobe> {
  const [eigene, angezogen] = await Promise.all([
    db
      .select({ itemId: s.accountCosmetic.itemId })
      .from(s.accountCosmetic)
      .where(eq(s.accountCosmetic.accountId, accountId)),
    db
      .select({ slot: s.accountAvatar.slot, itemId: s.accountAvatar.itemId })
      .from(s.accountAvatar)
      .where(eq(s.accountAvatar.accountId, accountId)),
  ]);

  const getragen: Partial<Record<Slot, string>> = {};
  for (const zeile of angezogen) {
    // Ein Platz, den der Katalog nicht mehr kennt, wird stillschweigend
    // uebergangen statt angezeigt: Die Zeile kann aus der Zeit vor einer
    // Umbenennung stammen, und ein leerer Platz ist besser als ein Loch.
    if (istSlot(zeile.slot)) getragen[zeile.slot] = zeile.itemId;
  }

  return { besitz: new Set(eigene.map((zeile) => zeile.itemId)), getragen };
}

/**
 * Gehoert dieses Stueck dem Konto?
 *
 * Vier Wege zu "ja": Der Preis ist 0, es steht in der Besitztabelle, das
 * Konto besitzt das Set des Teils, oder es ist ein Testkonto
 * (`ownsEverything`). Der dritte ist der Grund, warum
 * das eine Funktion ist und kein `besitz.has(id)` an zwanzig Stellen.
 */
export function besitzt(
  stueck: Stueck,
  garderobe: Garderobe,
  ownsEverything = false,
): boolean {
  if (ownsEverything) return true;
  // Frei ist nur, was in BEIDEN Waehrungen nichts kostet. Ein Stueck mit
  // `{ coins: 0, gems: 3 }` waere sonst gratis statt guenstig.
  if (stueck.preis.coins === 0 && stueck.preis.gems === 0 && stueck.herkunft === 'shop') {
    return true;
  }
  // Ein Set-Teil gehoert dem, der das Set hat — auch ohne eigene Zeile.
  if (stueck.set && garderobe.besitz.has(stueck.set)) return true;
  return garderobe.besitz.has(stueck.id);
}

/** Traegt ein Stueck ins Eigentum ein. Zweimal aufgerufen aendert nichts. */
export async function schenken(
  db: Db,
  accountId: string,
  itemIds: readonly string[],
): Promise<void> {
  const gueltig = itemIds.filter((id) => NACH_ID.has(id));
  if (gueltig.length === 0) return;

  await db
    .insert(s.accountCosmetic)
    .values(gueltig.map((itemId) => ({ accountId, itemId })))
    .onConflictDoNothing();
}
