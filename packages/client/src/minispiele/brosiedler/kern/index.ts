/**
 * Brosiedler — der Regelkern.
 *
 * Reine Logik: kein DOM, kein React, kein three, kein `Math.random`, keine
 * Uhr. Zufall nur aus der Saat, Zeit nur in Takten (1 Takt = 1 Spielsekunde).
 * Vertrag: docs/BROSIEDLER-UMSETZUNG.md, Abschnitt „Kern-Schnittstelle“.
 *
 *   neuesSpiel(einstellungen)            → Spielstand
 *   befehl(stand, spieler, befehl)       → { ok: true, id? } | { ok: false, grund }
 *   takt(stand, n = 1)                   → Spielstand   (genau, deterministisch)
 *   nachrechnen(stand, sekunden)         → Nachrechnung (grob, höchstens 8 h)
 *   sichtFuer(stand, spieler, seit?)     → Sicht
 *   speichern(stand) / laden(text)       → string / Spielstand
 *   pruefeBauen(stand, spieler, art, x, y) → Vorschau für den Geist beim Bauen
 *
 * `befehl`, `takt` und `nachrechnen` ändern den Stand an Ort und Stelle (die
 * Karte allein hat 65 536 Felder; eine Kopie je Sekunde wäre teuer). Wer
 * einen unveränderten Stand braucht, nimmt `laden(speichern(stand))`.
 *
 * Entscheidungen der Nacht 28./29.11.2026 (Robin schlief, keine Rückfragen):
 *
 * Welt
 * - 256 × 256 Felder, 10–14 Inseln (Robin, nachgereicht in der Nacht). Vier
 *   gleich gebaute Startinseln als Raute (Spieler links), je ~80 Felder breit,
 *   flach, mit Obst und Lehm; ohne Bots sind die übrigen drei frei.
 * - Lehm ist eine Fruchtbarkeit, weil „die Startinsel hat immer Lehm“ sonst
 *   nichts besagen würde. Weizen und Schafe wachsen überall.
 * - Jedes Landfeld gehört zu genau einer Insel; Wasser hat die Nummer -1.
 * - Eine Insel gehört genau einem Siedler: dem, der dort das erste Kontor
 *   baut. Das hält das Lager je Insel eindeutig und macht „Kontor fällt,
 *   Insel wechselt“ einfach. Ein Kontor auf einer neuen Insel braucht ein
 *   eigenes Handelsschiff und wird aus dem Lager der Heimat bezahlt.
 * - Das erste Kontor samt Straßenring setzt der Kern selbst, dazu ein
 *   Handelsschiff je Siedler und ein Waldgürtel, damit jeder Holz findet.
 *
 * Bauen
 * - Gebaut wird auf Strand und Wiese; Minen auch am Hang (Hügel) neben einem
 *   Berg; Straßen auch auf Hügeln. Bäume unter einem Bau werden gerodet.
 * - Holzfäller brauchen beim Bauen 4 Bäume im Umkreis 5 (zum Wald siehe
 *   die Nachträge unten).
 * - Einfluss: Kontor 20, Lagerhaus und Marktplatz je 18 Felder (bis zum
 *   05.12.2026 je 12); Dienste reichen 10 Felder, der Marktplatz 12 (auf
 *   80er-Inseln sonst zu eng). Lagerhaus und Marktplatz dürfen auch
 *   außerhalb des Einflusses stehen, solange ihr Kreis ans Gebiet anschließt
 *   (`ausdehnen`, Robin: „um groß zu erweitern“). Start: 1500 Taler.
 * - Straßen kosten 2 Taler je Feld. Abreißen gibt die Hälfte der Baustoffe
 *   zurück (bei aufgestiegenen Häusern die der Hütte), das letzte Kontor
 *   einer Insel lässt sich nicht abreißen. Stilllegen halbiert den Unterhalt.
 * - Wohnhäuser ab Stufe 2 entstehen nur durch Aufstieg. Das Stadtpalais ist
 *   2 × 2: Es wächst über freie Nachbarfelder; fehlt der Platz, wartet das
 *   Haus (`wartetAufPlatz`) — abgerissen wird nichts.
 *
 * Wirtschaft
 * - Zahlen für Stufe 1–2 aus der Probe, 3–4 weitergebaut (`katalog.ts`).
 * - Betriebe brauchen eine Straße zum Lager (Kontor/Lagerhaus) ihrer Insel;
 *   ab 10 Feldern Weg arbeiten sie langsamer, ab 40 nur noch halb so schnell.
 * - Häuser bekommen Waren über einen Marktplatz in Reichweite und brauchen
 *   selbst keine Straße; Dienste (auch der Markt) müssen angeschlossen sein.
 * - Aufstieg nach 240 s Vollversorgung, bezahlt aus dem Lager der Insel. Der
 *   Spieler kann den Aufstieg je Stufe sperren; dann steigen nur noch zwei
 *   Häuser (Vorhut) dorthin auf. Mangel: Zufriedenheit sinkt, Sockel 40 %.
 * - Taler dürfen online unter null fallen (dann geht nur kein Bau mehr);
 *   offline schrumpft die Kasse nie.
 *
 * Schiffe und Handel
 * - Routen mit 2–8 Halten zwischen eigenen Kontoren, je Halt erst Löschen,
 *   dann Laden bis zur angegebenen Menge; Laderaum 80. Ändert ein neuer
 *   Routenbefehl nur Mengen, fährt das Schiff weiter, statt umzukehren.
 * - Der fahrende Händler handelt zu festen Preisen, mit begrenztem Vorrat
 *   und begrenzter Abnahme je Ware (füllt sich nach); siehe Nachträge.
 *
 * Kampf (abschaltbar, ab Stufe 3)
 * - Ein Kontor fällt nach 120 s Beschuss; die ganze Insel wechselt samt
 *   Gebäuden und Lager. Zurückgeschossen wird nur auf Piraten und auf
 *   Schiffe, die gerade etwas vom Schützen angreifen.
 * - Piraten ab Minute 20, alle 10–15 Minuten, höchstens zwei; sie rauben die
 *   Ladung eines Handelsschiffs und ziehen ab. Bots greifen nur auf „schwer“
 *   an, und nie eine Startinsel.
 *
 * Nachträge vom 29.11.2026 (Spielstand-Version 2)
 * - Wald ist eine Ressource (`wald.ts`): Holzfäller fällen je Holz einen Baum
 *   im Umkreis 5, arbeiten bei unter 10 Bäumen anteilig langsamer, ohne Baum
 *   gar nicht. Wald wächst langsam am Waldrand nach; der Förster (`foerster`,
 *   1 × 1) pflanzt alle 15 s im Umkreis 5, und `aufforsten` setzt Bäume auf
 *   gewählte Felder in Reichweite eines eigenen Försters (3 Taler je Baum).
 * - Der fahrende Händler fährt echt und arbeitet beim Anlegen die stehenden
 *   `handelsauftraege` des Siedlers ab. Der Sofort-Handel (`handel`) bleibt,
 *   kostet aber das Doppelte und bringt beim Verkauf gut die Hälfte.
 * - Bots: eine Stunde Sperre für frisch eroberte Inseln, 40 min Pause nach
 *   eigener Eroberung, 25 min Abstand zwischen zwei Bot-Eroberungen; den
 *   Menschen greifen sie erst an, wenn er Kaufleute hat. Hopfen und Trauben
 *   fahren mit Vorrang, Stufe 3 öffnet erst mit Bier- und Weinpuffer daheim.
 *
 * Nach dem Anspielen am 29.11.2026 (früh)
 * - Holzfäller alle 15 statt 20 s: Die erste Viertelstunde war sonst Warten
 *   auf Holz; ein Förster hält jetzt genau einen Holzfäller im Gleichgewicht.
 * - `knappsteWaren` rechnet je Insel und nimmt die knappste: Summiert über
 *   alle Inseln sah die Heimat versorgt aus, wenn die Kolonie Überschuss hatte.
 * - `pruefeStrasse` und `pruefeAufforsten` (Vorschau beim Ziehen) und
 *   `reichweiteVon` (Kreis beim Bauen) — dieselben Regeln wie die Befehle.
 *
 * Zeit
 * - `nachrechnen`: Minutenschritte, keine Aufstiege, keine Bots, kein Kampf,
 *   kein Wald, kein Händler, keine Strafe (siehe `zeit.ts`).
 */

export { neuesSpiel, SPIELSTAND_VERSION } from './spiel';
export { befehl } from './befehle';
export { takt, nachrechnen } from './zeit';
export type { Nachrechnung } from './zeit';
export { sichtFuer } from './sicht';
export type { Bedarf, BedarfGrund, Kartenstand, Sicht, InselSicht, GebaeudeSicht, HausSicht, SchiffSicht, SpielerSicht } from './sicht';
export { speichern, laden } from './speicher';
export { pruefeBauen, pruefeStrasse } from './bauen';
export type { Strassenprüfung } from './bauen';
export { pruefeAufforsten } from './wald';
export { strassenweg } from './raster';
export { BREITE, HOEHE } from './welt';

export {
  WAREN,
  WARENNAMEN,
  ENDWAREN,
  BAUSTOFFE,
  STUFEN,
  STUFENNAMEN,
  STUFENWERTE,
  DIENSTE,
  GEBAEUDE,
  GEBAEUDE_IDS,
  GRUPPENNAMEN,
  HERSTELLER,
  SCHIFFE,
  SCHIFFSARTEN,
  KLIMAS,
  KLIMANAMEN,
  FRUCHTBARKEITEN,
  FRUCHTBARKEITSNAMEN,
  INSELGROESSEN,
  INSELGROESSENNAMEN,
  BOEDEN,
  BOTSTAERKEN,
  BOTSTAERKENAMEN,
  ZIELE,
  GRUENDE,
  WERTE,
  HAENDLERPREIS,
  kaufpreis,
  verkaufpreis,
  sofortKaufpreis,
  sofortVerkaufpreis,
  beduerfnisse,
  reichweiteVon,
} from './katalog';
export type {
  Ware,
  Baustoff,
  Kosten,
  Stufe,
  Dienst,
  GebaeudeId,
  GebaeudeDef,
  Gruppe,
  Schiffsart,
  SchiffDef,
  Klima,
  Fruchtbarkeit,
  Inselgroesse,
  Boden,
  Botstaerke,
  ZielId,
  Grund,
} from './katalog';
export type {
  Spielstand,
  Einstellungen,
  Befehl,
  Ergebnis,
  Karte,
  Insel,
  Gebaeude,
  Haus,
  Schiff,
  Route,
  Halt,
  Ladeauftrag,
  Handelsauftrag,
  Spieler,
  Ereignis,
  Ereignisart,
  Lager,
} from './typen';
