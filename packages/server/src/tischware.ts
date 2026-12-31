/**
 * Ware fuer den Tisch: Szenerien und Kartenblaetter.
 *
 * Dieselbe Trennung wie bei der Pinguin-Kosmetik: **Der Server kennt Kennung
 * und Preis, nie das Aussehen.** Wie eine Szenerie aussieht, weiss allein der
 * Client — hier steht nur, was sie kostet und ob sie jemandem gehoert.
 *
 * Der Besitz liegt in derselben Tabelle wie die Kosmetik (`account_cosmetic`).
 * Sie traegt eine freie Kennung und kein Fremdschluesselfeld auf den Katalog;
 * damit ist eine neue Warenart eine Datei und keine Migration. Die Kennungen
 * duerfen sich zwischen den Katalogen deshalb nicht ueberschneiden — die
 * Praefixe `szene-` und `blatt-` halten sie auseinander.
 *
 * **Preis 0 heisst "gehoert allen".** Die zehn Szenerien der ersten Stunde
 * bleiben kostenlos: Wer sich an einen dunklen Filz gewoehnt hat, soll ihn
 * nicht ploetzlich kaufen muessen. Neu ist neu und kostet.
 *
 * **Die Preise sind vorlaeufig** — wie bei der Kosmetik. Sie stehen hier,
 * damit der Shop echte Zahlen zeigt; ausbalanciert ist daran nichts.
 */

import { and, eq, inArray } from 'drizzle-orm';

import type { Db } from './db/types.js';
import * as s from './db/schema.js';
import { entitlementsFor } from './entitlements.js';
import { forbidden, notFound } from './errors.js';
import { BEZAHLPAKETE, bezahlpaketeIm, inhaltspaketId, type Inhaltspaket } from './inhaltspakete.js';
import { type Preis, type Seltenheit } from './kosmetik.js';
import { inEdelsteine, inMuenzen } from './waehrung.js';

/**
 * Warensorten.
 *
 * `ruecken` ist bewusst getrennt vom `blatt`: Die Rueckseite ist das, was
 * alle am Tisch sehen, die Vorderseiten sieht nur die eigene Hand. Damit ist
 * eine Rueckseite fuer sich verkaufbar — und genau deshalb sind die zehn neuen
 * Blaetter schon jetzt brauchbar, obwohl von ihnen erst die Rueckseite gemalt
 * ist.
 */
export type WareArt =
  | 'szene'
  | 'blatt'
  | 'ruecken'
  | 'emote'
  // Die Emotes der Startseite (der 3D-Pinguin tanzt, wirft einen Schneeball …).
  // Eigene Art und nicht `emote`: Jene sind Zurufe am Tisch mit eigenem Bild —
  // im selben Regal stünde ein Schneeball plötzlich als Sticker zur Wahl.
  | 'lobbyemote'
  | 'wappen'
  | 'klang'
  | 'musik'
  // Spielinhalt statt Aussehen: ein Golf-Kurs, ein Partykiste-Themenpaket
  // (seit 22.09.2026, siehe inhaltspakete.ts).
  | 'inhaltspaket'
  // Kart-Baukasten (seit 09.12.2026): Karosserie, Reifen und Gleiter fürs
  // Pinguin-Kartrennen. Nur im Shop, nie in Truhe oder Tagesmarkt — beide
  // führen eine eigene Liste der Arten, die sie kennen (kisten-dienst.ts,
  // tagesmarkt.ts), und neue Arten bleiben dort draußen, bis jemand sie
  // ausdrücklich aufnimmt.
  | 'kartteil';

export interface Ware {
  /** Kennung MIT Praefix, so wie sie in `account_cosmetic` steht. */
  readonly id: string;
  readonly art: WareArt;
  /** Kennung OHNE Praefix — so heisst sie in `account.tableScene` bzw. `cardDeck`. */
  readonly wert: string;
  readonly nameKey: string;
  readonly seltenheit: Seltenheit;
  /**
   * Beide Preise, wie bei der Pinguin-Kosmetik. Gepflegt wird EINE Zahl,
   * die zweite leitet der Kurs ab — sonst gaebe es zwei Wahrheiten, die
   * beim naechsten Kursschritt auseinanderlaufen.
   */
  readonly preis: Preis;
  /**
   * Nur bei `inhaltspaket`: welches Spiel, welches Regelsatzfeld. Der Wert
   * steht in `wert`. Der Client braucht es, um die Kachel in der Auswahl
   * des Spiels zu sperren — ohne die Kennung zerlegen zu muessen.
   */
  readonly inhalt?: { readonly spiel: string; readonly feld: string };
  /**
   * Nur zu erspielen, nicht zu kaufen (Kartenmanufaktur, seit 23.10.2026).
   * Der Preis steht trotzdem da — er sagt, was das Stueck wert ist, und haelt
   * `istFrei` falsch: Preis 0 hiesse „gehoert allen".
   */
  readonly nurErspielt?: true;
}

/**
 * Warenbauer. Der Muenzpreis wird gepflegt, der Edelsteinpreis folgt dem
 * Kurs — **aufgerundet**, wie in `kosmetik.ts`: Abgerundet waere der direkte
 * Edelsteinpreis billiger als derselbe Betrag ueber den Umtausch, ein Rabatt,
 * den niemand entschieden hat. Preis 0 bleibt auf beiden Seiten 0.
 */
function ware(art: WareArt, praefix: string) {
  return (
    wert: string,
    muenzen: number,
    seltenheit: Seltenheit = 'gewoehnlich',
  ): Ware => ({
    id: `${praefix}-${wert}`,
    art,
    wert,
    nameKey: `${praefix}.${wert}`,
    seltenheit,
    preis: { coins: muenzen, gems: muenzen === 0 ? 0 : inEdelsteine(muenzen) },
  });
}

function erspielt(ware: Ware): Ware {
  return { ...ware, nurErspielt: true };
}

const szene = ware('szene', 'szene');
const blatt = ware('blatt', 'blatt');
const ruecken = ware('ruecken', 'ruecken');
const emote = ware('emote', 'emote');
const lobbyEmote = ware('lobbyemote', 'lobbyemote');
/**
 * Wappen tragen ihre Kennung schon im Wert (`wappen-3`), damit sie ohne
 * Umrechnung in `club.crest` passt. Die Warenkennung heisst deshalb
 * `wappen-wappen-3` — haesslich, aber sie steht nirgends in der Oberflaeche,
 * und ein Sonderfall im Praefix waere schlimmer als ein haesslicher Schluessel.
 */
const wappen = ware('wappen', 'wappen');

/**
 * Klang und Musik.
 *
 * Zwei Arten und nicht eine, weil sie verschieden schwer sind: Ein Klangpaket
 * sind ein paar Kilobyte und liegt beim eigenen Ursprung, ein Musikstueck ist
 * ein Megabyte und zieht irgendwann um (siehe `docs/KLANG.md`). Wer sie in
 * einen Topf wirft, kann sie spaeter nicht getrennt ausliefern.
 *
 * **Beides ist nur zu hoeren, nie zu sehen.** Deshalb gibt es hier — anders
 * als bei Szenerie, Blatt und Rueckseite — keine Pruefung beim Einstellen:
 * Welches Paket jemand hoert, geht keinen Mitspieler etwas an, und die Wahl
 * steht am Geraet statt am Konto. Gekauft wird trotzdem am Server, sonst
 * waere der Kauf keiner.
 */
const klang = ware('klang', 'klang');
/**
 * Kart-Teile. Sie sind ausgewogen (`packages/client/src/minispiele/kart/baukasten.ts`:
 * jede Werte-Summe 0) — gekauft wird ein Aussehen mit anderem Fahrgefühl,
 * kein Vorsprung. Deshalb prüft der Server beim Rennen auch nicht, ob man ein
 * gewähltes Teil besitzt: Wer schummelt, fährt ein anderes Kart, aber kein
 * schnelleres. Die Kennung ohne Präfix ist die Teile-Kennung im Client.
 */
const kartteil = ware('kartteil', 'kartteil');
const musik = ware('musik', 'musik');

/**
 * Zusatzpakete. Die Liste selbst steht in `inhaltspakete.ts` — dort, wo
 * auch steht, welches Regelsatzfeld sie tragen; hier werden sie nur zu Ware.
 * Derselbe Bauer wie oben, damit Kennung und Edelsteinpreis nach derselben
 * Regel entstehen (`party-paket-jga`, aufgerundet nach Kurs).
 */
function inhaltsware(paket: Inhaltspaket): Ware {
  const grund = ware('inhaltspaket', paket.praefix)(paket.wert, paket.muenzen, paket.seltenheit);
  return { ...grund, inhalt: { spiel: paket.spiel, feld: paket.feld } };
}

/**
 * Der Katalog.
 *
 * Kartenblaetter fehlen hier noch mit Absicht: Von den zehn neuen Blaettern
 * ist bisher nur die Rueckseite gemalt. Ein Blatt ohne seine vierundzwanzig
 * Vorderseiten waere am Tisch ein Feld aus kaputten Bildern — verkaufen laesst
 * es sich erst, wenn es vollstaendig ist. Der Weg dorthin ist eine Zeile je
 * Blatt (`blatt('eiche', 600)`) und sonst nichts.
 */
export const WAREN: readonly Ware[] = [
  // --- Die zehn der ersten Stunde: kostenlos, sie waren immer da ----------
  szene('stube', 0),
  szene('filz-blau', 0),
  szene('filz-rot', 0),
  szene('filz-grau', 0),
  szene('holz-hell', 0),
  szene('winter', 0),
  szene('sommer', 0),
  szene('nacht', 0),
  szene('zauberturm', 0),
  szene('sternenwiese', 0),

  // --- Neu und kaufbar ----------------------------------------------------
  szene('wirtshaus', 250),
  szene('kaminzimmer', 250),
  szene('bibliothek', 350, 'selten'),
  szene('berghuette', 350, 'selten'),
  szene('gartenlaube', 350, 'selten'),
  szene('herbst', 450, 'selten'),
  szene('marmor', 600, 'episch'),
  szene('samt-blau', 600, 'episch'),
  szene('kapitaen', 600, 'episch'),
  szene('basar', 900, 'legendaer'),

  // --- Kartenblaetter -----------------------------------------------------
  // Wer ein Blatt hat, hat auch dessen Rueckseite - sie steckt darin. Die
  // Rueckseite allein bleibt trotzdem einzeln zu haben: Sie ist billiger und
  // das, was die anderen sehen.
  blatt('text', 0),
  blatt('minimal2', 0),
  blatt('minimal4', 0),
  blatt('klassisch', 0),
  blatt('schach-pinguin', 1600, 'episch'),
  blatt('zauberwald', 0),
  blatt('eiche', 600),
  blatt('winterhof', 600),
  blatt('sommerwiese', 600),
  blatt('kupferstich', 800, 'selten'),
  blatt('schiefer', 800, 'selten'),
  blatt('nachthimmel', 1000, 'selten'),
  blatt('rubin', 1200, 'episch'),
  blatt('smaragd', 1200, 'episch'),
  blatt('koeniglich', 1600, 'episch'),
  blatt('pinguin', 2000, 'legendaer'),

  // --- Kartenrueckseiten --------------------------------------------------
  // `standard` ist die Rueckseite des jeweils gewaehlten Blattes und damit
  // das, was ohne Zutun gilt.
  ruecken('standard', 0),
  ruecken('eiche', 200),
  ruecken('winterhof', 200),
  ruecken('sommerwiese', 200),
  ruecken('kupferstich', 300, 'selten'),
  ruecken('schiefer', 300, 'selten'),
  ruecken('nachthimmel', 400, 'selten'),
  ruecken('rubin', 500, 'episch'),
  ruecken('smaragd', 500, 'episch'),
  ruecken('koeniglich', 700, 'episch'),
  ruecken('pinguin', 900, 'legendaer'),
  // Je abgeschlossener Manufaktur einer, der Kartenpalast mit dem ersten
  // Jubilaeum (manufaktur/rueckseiten.ts).
  erspielt(ruecken('manufaktur-dorf', 400, 'selten')),
  erspielt(ruecken('manufaktur-fluss', 500, 'selten')),
  erspielt(ruecken('manufaktur-berg', 700, 'episch')),
  erspielt(ruecken('manufaktur-hafen', 900, 'episch')),
  erspielt(ruecken('manufaktur-palast', 1500, 'legendaer')),

  // --- Lobby-Emotes -------------------------------------------------------
  // Die Emotes des eigenen Pinguins auf der Startseite (Robin, 29.11.2026:
  // „Emotes tanzen etc im Homescreen … kannst dann im Shop kaufen“). Die
  // freien (Winken, Tanzen, Jubeln, Lachen, Daumen, Verbeugen) stehen nicht im
  // Katalog — `darfBenutzen` lässt Unbekanntes durch. Gepflegt wird der
  // Münzpreis: 1800 Münzen sind beim Kurs 15 genau 120 Edelsteine.
  lobbyEmote('schneeball', 1800, 'selten'),

  // --- Emotes -------------------------------------------------------------
  // Zwei sind frei: Wer noch nie etwas gekauft hat, soll trotzdem einmal
  // lachen und einmal loben koennen. Ein Tisch, an dem nur zahlende Gaeste
  // reagieren duerfen, ist ein stiller Tisch.
  emote('grinsen', 0),
  emote('gut-gespielt', 0),
  emote('lachtraenen', 80),
  emote('schmunzeln', 80),
  emote('guter-stich', 100),
  emote('na-sowas', 100),
  emote('wird-eng', 100),
  emote('nochmal', 100),
  emote('prusten', 150, 'selten'),
  emote('verlegen', 150, 'selten'),
  // Kisten-Rework: Die Teile-Zahlen (5/10/20 je Seltenheit) stehen in
  // kisten.ts; der Preis hier ist der Direktkauf und bestimmt, was das
  // Auffuellen fehlender Teile kostet. 250/400 setzen die Treppe 80/100/150
  // fort; von Robin abgenommen am 07.12.2026.
  emote('jubel', 250, 'episch'),
  emote('staunen', 250, 'episch'),
  emote('cool', 250, 'episch'),
  emote('krone', 400, 'legendaer'),
  emote('feuer', 400, 'legendaer'),

  // --- Wappen -------------------------------------------------------------
  // Die acht der ersten Stunde bleiben frei, damit jeder Clan ein Zeichen
  // hat. Die zehn neuen kosten.
  wappen('wappen-1', 0),
  wappen('wappen-2', 0),
  wappen('wappen-3', 0),
  wappen('wappen-4', 0),
  wappen('wappen-5', 0),
  wappen('wappen-6', 0),
  wappen('wappen-7', 0),
  wappen('wappen-8', 0),
  wappen('wappen-9', 250),
  wappen('wappen-10', 250),
  wappen('wappen-11', 250),
  wappen('wappen-12', 350, 'selten'),
  wappen('wappen-13', 350, 'selten'),
  wappen('wappen-14', 450, 'selten'),
  wappen('wappen-15', 450, 'selten'),
  wappen('wappen-16', 550, 'episch'),
  wappen('wappen-17', 550, 'episch'),
  wappen('wappen-18', 800, 'legendaer'),

  // --- Klangpakete --------------------------------------------------------
  // `grund` ist der Satz, der immer da ist — er steht hier nur, damit die
  // Auswahl in den Einstellungen vollstaendig ist und man zurueckwechseln
  // kann. Ein Paket muss nicht alle Klaenge mitbringen: Was fehlt, kommt aus
  // dem Grundsatz. `glas` tauscht acht Stueck aus und wiegt 19 kB.
  klang('grund', 0),
  klang('glas', 300),

  // --- Musik --------------------------------------------------------------
  // `stube` ist frei, aus demselben Grund wie die zwei freien Zurufe: Ein
  // Spiel, in dem nur zahlende Gaeste Musik haben, ist fuer alle anderen ein
  // stummes Spiel. Es ist zugleich das kuerzeste Stueck (62 s) — wer nichts
  // kauft, hoert es also am oeftesten, und deshalb ist es das unaufdringlichste.
  //
  // Vier Stuecke sind 5,2 MB. Das ist die Grenze: Ab dem fuenften gehoert
  // Musik auf einen eigenen Ort, siehe `docs/KLANG.md`.
  musik('stube', 0),
  musik('wiese', 300),
  musik('traeume', 350, 'selten'),
  musik('dorf', 400, 'selten'),

  // --- Kart-Baukasten ---------------------------------------------------------
  // Die drei Standardteile je Gruppe gehören allen und stehen nicht im Katalog
  // (sie sind kein Besitz, sondern die Grundausstattung). Karosserien kosten
  // mehr als Reifen und Gleiter: Sie sind das, was man im Rennen am meisten sieht.
  kartteil('goldfisch', 900, 'selten'),
  kartteil('schlitten', 900, 'selten'),
  kartteil('goldfelge', 450),
  kartteil('regenbogen', 450),

  // --- Zusatzpakete (Golf-Kurse, Partykiste-Themen) -------------------------
  // Nur die kostenpflichtigen: Was frei ist, steht gar nicht im Katalog und
  // muss es auch nicht — ein Kurs ist kein Besitz, den man einstellt, sondern
  // ein Feld im Regelsatz des Tisches.
  ...BEZAHLPAKETE.map(inhaltsware),
];

const NACH_ID = new Map(WAREN.map((ware) => [ware.id, ware]));
/**
 * Nach Art und Wert, fuer die Pruefung beim Einstellen. Ohne Zusatzpakete:
 * Deren Wert ist nur je Spiel eindeutig (ein Golf-Kurs und ein Partypaket
 * duerften gleich heissen), und eingestellt werden sie nicht, sondern am
 * Tisch verlangt (`verlangeInhaltspakete`).
 */
const NACH_WERT = new Map(
  WAREN.filter((ware) => ware.art !== 'inhaltspaket').map((ware) => [`${ware.art}:${ware.wert}`, ware]),
);

/**
 * Kostenlos heisst: in BEIDEN Waehrungen null. Ein Stueck mit
 * `{coins: 0, gems: 3}` waere sonst gratis statt guenstig — derselbe Riegel
 * wie in `besitzt()` fuer die Kosmetik.
 */
export function istFrei(ware: Ware): boolean {
  return ware.preis.coins === 0 && ware.preis.gems === 0;
}

export function wareMit(id: string): Ware | undefined {
  return NACH_ID.get(id);
}

export function requireWare(id: string): Ware {
  const ware = NACH_ID.get(id);
  if (!ware) throw notFound('itemUnknown');
  return ware;
}

/** Alle Kennungen, die dieses Konto besitzt — inklusive der kostenlosen. */
export async function besitzVon(
  db: Db,
  accountId: string,
  ownsEverything: boolean,
): Promise<Set<string>> {
  if (ownsEverything) return new Set(WAREN.map((w) => w.id));

  const gekauft = await db
    .select({ itemId: s.accountCosmetic.itemId })
    .from(s.accountCosmetic)
    .where(
      and(
        eq(s.accountCosmetic.accountId, accountId),
        inArray(
          s.accountCosmetic.itemId,
          WAREN.map((w) => w.id),
        ),
      ),
    );

  const eigen = new Set(gekauft.map((z) => z.itemId));
  for (const ware of WAREN) if (istFrei(ware)) eigen.add(ware.id);
  return eigen;
}

/**
 * Darf dieses Konto diese Szenerie beziehungsweise dieses Blatt einstellen?
 *
 * Wird beim Speichern der Themen gefragt. Ohne diese Pruefung waere ein
 * Aufruf mit fremder Kennung der Weg, eine Szenerie zu benutzen, ohne sie zu
 * haben — der Client entscheidet hier nichts.
 *
 * Unbekannte Kennungen gelten als erlaubt: Sie sind schon durch die Liste in
 * `scenes.ts` beziehungsweise `decks.ts` gegangen und gehoeren dann zu einer
 * Ware, die (noch) nicht im Katalog steht. Sperren wuerde bedeuten, dass ein
 * vergessener Katalogeintrag eine bestehende Einstellung unbrauchbar macht.
 */
export async function darfBenutzen(
  db: Db,
  accountId: string,
  art: WareArt,
  wert: string,
  ownsEverything: boolean,
): Promise<boolean> {
  const ware = NACH_WERT.get(`${art}:${wert}`);
  if (!ware) return true;
  if (istFrei(ware) || ownsEverything) return true;

  const [zeile] = await db
    .select({ itemId: s.accountCosmetic.itemId })
    .from(s.accountCosmetic)
    .where(
      and(
        eq(s.accountCosmetic.accountId, accountId),
        eq(s.accountCosmetic.itemId, ware.id),
      ),
    );
  return Boolean(zeile);
}

/**
 * Wer einen Tisch mit einem Zusatzpaket aufmacht, muss es besitzen.
 *
 * Gefragt beim Anlegen (`createTable`) und beim Umstellen in der Lobby
 * (`setzeTischregeln`), mit `vorher` = dem bisherigen Regelsatz des Tisches:
 * Verlangt wird nur, was NEU dazukommt. Steht der Kurs schon am Tisch, hat
 * ihn jemand bezahlt, und wer danach nur die Lochzahl verstellt, schaltet
 * nichts frei.
 *
 * **Ein Tisch, ein Kaeufer.** Die Mitspieler brauchen das Paket nicht —
 * deshalb fragt `joinTable` hier gar nicht erst. Sonst waere das Paket am
 * Tisch nutzlos: Ein JGA-Paket, das nur spielt, wenn alle zehn Gaeste es
 * gekauft haben, spielt nie, und ein Profi-Kurs, fuer den man erst drei
 * Freunde zum Kaufen ueberreden muss, wird nicht gekauft. Gekauft wird das
 * Recht, den Abend damit AUFZUMACHEN — wie ein Brettspiel, das einer
 * mitbringt.
 *
 * Kein Datenbankzugriff, solange der Regelsatz nichts Kostenpflichtiges
 * traegt: Fast jeder Tisch geht hier also ohne Umweg durch.
 */
export async function verlangeInhaltspakete(
  db: Db,
  accountId: string,
  spiel: string,
  config: unknown,
  vorher?: unknown,
): Promise<void> {
  const schonDa = new Set(bezahlpaketeIm(spiel, vorher).map(inhaltspaketId));
  const noetig = bezahlpaketeIm(spiel, config)
    .map(inhaltspaketId)
    .filter((id) => !schonDa.has(id));
  if (noetig.length === 0) return;

  const [konto] = await db
    .select({ premiumUntil: s.account.premiumUntil, isStaff: s.account.isStaff })
    .from(s.account)
    .where(eq(s.account.id, accountId));
  if (!konto) throw notFound('accountUnknown');
  if (entitlementsFor(konto).ownsEverything) return;

  const gekauft = await db
    .select({ itemId: s.accountCosmetic.itemId })
    .from(s.accountCosmetic)
    .where(and(eq(s.accountCosmetic.accountId, accountId), inArray(s.accountCosmetic.itemId, noetig)));
  const eigen = new Set(gekauft.map((z) => z.itemId));
  if (noetig.some((id) => !eigen.has(id))) throw forbidden('inhaltspaketFehlt');
}
