/**
 * Die Kampfsimulation — zwei Bretthaelften treten an, heraus kommt ein Bericht.
 *
 * Hier wird nichts zugesehen und nichts angezeigt: Der ganze Kampf wird in
 * einem Rutsch durchgerechnet, und die Oberflaeche spielt hinterher das
 * Ablaufprotokoll ab. Ein Kampf, den man nachrechnen kann, ist auch ein
 * Kampf, den man aufzeichnen, wiederholen und in einem Fehlerbericht
 * mitschicken kann.
 *
 * Reine Funktion: kein Netz, keine Datenbank, keine Uhr, kein Zufall ausser
 * dem uebergebenen Seed (game-api, Grundsatz 1). Die uebergebenen Bretter
 * werden nie veraendert — die Streiter sind Kopien, die nur innerhalb dieser
 * Datei leben.
 *
 * Die Synergie-Boni (synergien.ts) greifen an genau einer Stelle ein:
 * `baueStreiter` rechnet sie einmal je Seite aus und gibt sie an `werteFuer`
 * — danach stehen die Werte und werden nicht mehr angefasst.
 *
 * DIE ROLLE WIRKT SEIT DEM 06.09.2026 — genau EINE von fuenf. Ein `beistand`
 * heilt, statt zu schlagen (`HEILUNG_FAKTOR`, `sucheWunde`); Wache, Schuetze,
 * Magier und Meuchler unterscheiden sich weiterhin allein ueber ihre Werte
 * und ihre `reichweite`. Das ist Absicht und keine halbe Arbeit: Die vier
 * kaempfen alle dadurch, dass sie zuschlagen, und ein Meuchler, der doppelten
 * Schaden gegen die hinterste Reihe macht, waere eine neue Regel und keine
 * Reparatur. Der Beistand war der einzige, dessen Rolle ohne Wirkung
 * bedeutungslos war — er teilte am wenigsten aus UND hielt am wenigsten aus.
 *
 * Seit dem 23.09.2026 gibt es dafuer einen VERGLEICHSSCHALTER, keine Regel:
 * `meuchlerZielwahl` im Kampfregler laesst einen Meuchler Fernkaempfer
 * suchen, damit man die neue Regel messen kann, bevor jemand sie beschliesst.
 * Im Standard steht er aus, und dann gilt der Absatz oben unveraendert.
 *
 * NOCH NICHT DABEI: Faehigkeiten und Mana. Ein eigener Auftrag; er greift an
 * derselben Stelle in die Zugschleife ein, an der jetzt die Heilung steht
 * (dort kaeme das Wirken einer Faehigkeit vor dem Angriff, mit Mana aus
 * Treffern). Die Heilung ist NICHT die Faehigkeit des Beistands, sondern das,
 * was seine Rolle im Grundkampf ausmacht — eine Faehigkeit kommt zusaetzlich.
 *
 * ZUR ZEIT: Gerechnet wird in ganzen Millisekunden und in festen Takten von
 * `TAKT_MS`. Keine Gleitkommazeit, kein `Date.now()`. Sekundenbruchteile als
 * Kommazahl aufzusummieren waere der sicherste Weg, zwei Laeufe derselben
 * Saat nach ein paar hundert Angriffen auseinanderlaufen zu lassen — und
 * genau das darf hier nicht passieren.
 */

import {
  type EinheitId,
  type Grundwerte,
  type Rolle,
  type Stufe,
  RUESTUNG_HOECHSTWERT,
  einheit,
  werteFuer,
} from './katalog.js';
import { bonusFuerEinheit, effekteFuerEinheit, zaehleMarken } from './synergien.js';
import {
  type Faehigkeit,
  type FaehigkeitId,
  MANA_JE_ANGRIFF,
  MANA_JE_TREFFER,
  WIRKUNG,
  faehigkeitVon,
} from './faehigkeiten.js';
import {
  ARENA_FELDER,
  ARENA_SPALTEN,
  type Seite,
  SEITEN,
  arenaAbstand,
  arenaLinie,
  arenaNachbarn,
  arenaNachbarnFuer,
  gegenseite,
  nachArena,
} from './arena.js';
import { type Saat, baueZufall } from './zufall.js';

// ---------------------------------------------------------------------------
// Die Stellschrauben
// ---------------------------------------------------------------------------

/**
 * Die Taktlaenge der Simulation.
 *
 * Hundert Millisekunden sind fein genug, dass ein Zuschauer keine Stufen
 * sieht (die Anzeige blendet zwischen zwei Ereignissen ohnehin weich um), und
 * grob genug, dass ein voller Kampf in ein paar hundert Durchlaeufen erledigt
 * ist. Alle Wartezeiten sind Vielfache davon, damit kein Ereignis zwischen
 * zwei Takte faellt und dort auf den naechsten warten muss.
 */
export const TAKT_MS = 100;

/** Wie lange eine Einheit fuer ein Feld braucht. Zwei Felder je Sekunde. */
export const SCHRITT_MS = 500;

/**
 * Nach dieser Zeit ist Schluss, auch wenn beide Seiten noch stehen.
 *
 * Ohne diese Grenze kann die Schleife ewig laufen: Eine Nahkampfeinheit, die
 * von den eigenen Leuten eingekeilt ist, kommt an ihr Ziel womoeglich nie
 * heran (siehe `schrittZiel`), und zwei Bretter aus lauter Schildknappen
 * halten einander sehr lange aus.
 *
 * WARUM AUSGERECHNET 45 SEKUNDEN: Eine Abbruchgrenze taugt nur etwas, wenn sie
 * die Ausnahme bleibt — sonst entscheidet nicht mehr der Kampf, sondern
 * `entscheideNachZeit`. Auf Brettern aus ECHTEN Partien dauert ein Kampf heute
 * 17,0 s im Median, und 6,1 % laufen in die Grenze (500 Partien zu viert,
 * werkzeug/spielzeit.mjs, nachgemessen am 06.09.2026). Das ist die
 * Groessenordnung, fuer die die 45 s gedacht sind: ein Rettungsseil. Die Zahl
 * ist an zwei Tagen von 1,8 auf 4,6 und dann auf 9,9 Prozent gestiegen und
 * seither wieder auf 6,1 gefallen — dazwischen liegen die beiden
 * Katalogeingriffe vom 05.09. abends (Elementar bekam eine Vorderreihe, der
 * Schildknappe die Marke Untot). Unten steht, woran jeder Schritt lag; hier
 * steht der Grund, aus dem die Zahl ueberhaupt beobachtet wird.
 *
 * DIESE 17 SEKUNDEN HAENGEN AM ZEITRAFFER, und das ist der Satz, um den es
 * hier geht. Die Zahl stand schon einmal an dieser Stelle — damals aus einer
 * anderen Messung: 800 zufaellig besetzte Bretterpaare OHNE Deckel, Median
 * 17 s, das neunte Zehntel bei 35 s, rund 2 bis 4 Prozent abgeschnitten. Auf
 * echten Brettern stimmte sie nie: Ein Bot kauft nicht zufaellig, er nimmt das
 * Beste, verschmilzt auf Stufe 2 und 3 und sammelt Marken, deren Boni Leben
 * und Ruestung dazulegen. Solche Kaempfe dauerten 35,2 s, und abgeschnitten
 * wurden 27,7 % — jeder dritte Kampf ging an die Uhr statt ans Brett
 * (gefunden am 05.09.2026 beim Zerlegen der Spielzeit).
 *
 * Repariert hat das nicht die Grenze, sondern `STANDARD_REGLER.zeitraffer`:
 * Er steht seit demselben Tag auf 2, und damit sind aus 35,2 s wieder 17,3 s
 * geworden und aus 27,7 % noch 1,8 %. WER IHN AUF 1 ZURUECKSTELLT, HOLT DEN
 * ALTEN ZUSTAND MIT ZURUECK — die Begruendung dieser Konstante gilt dann nicht
 * mehr.
 *
 * DIE ZWEITE SCHRAUBE IST DER LADEN, und sie zieht in die Gegenrichtung: Seit
 * ein Kauf den ganzen Laden neu zieht (partie.ts, `fuelleLaden`), stehen sich
 * bessere Bretter gegenueber, und aus den 1,8 % sind 4,6 % geworden. Das ist
 * weiterhin ein Rettungsseil, aber es ist die Zahl, die ein Eingriff am
 * Katalog oder am Laden zuerst bewegt. Die volle Auswertung steht in
 * docs/TAFELRUNDE-SPIELZEIT.md, Abschnitt 6.
 *
 * DIE DRITTE IST DER BOT, und sie zieht am staerksten: Seit er auf Marken
 * spielt (bot.ts, `heerStaerke`), stellt er Synergien auf, die Leben und
 * Ruestung dazulegen — aus 4,6 % sind 9,9 % geworden. Es ist DIESELBE Ursache
 * wie oben, nur eine Stufe weiter: ein besser besetztes Brett. Die kuerzere
 * Partie (12 statt 14 Startleben) hat daran nichts geaendert, sie nimmt die
 * Rundenzahl und nicht die Kampfdauer (9,5 % gegen 9,7 %). WENN DIESE ZAHL
 * WEITER STEIGT, ist es Zeit fuer die Frage, die hier bisher immer mit "nein"
 * beantwortet wurde: nicht die Grenze senken, sondern den Katalog
 * entschaerfen — Ruestung ist der Wert, der jeden Kampf doppelt verlaengert.
 *
 * DIE ZAHL 45_000 SELBST BLEIBT UNVERAENDERT, weil sie das falsche Ende war:
 * Wer sie senkt, laesst mehr Kaempfe von der Uhr entscheiden statt weniger.
 * Kuerzer werden Kaempfe ueber den Ablauf (den Zeitraffer) oder ueber den
 * Katalog.
 *
 * AM 06.09.2026 IST DIESER SATZ NACHGERECHNET WORDEN, weil Robin nach
 * kuerzeren Wartezeiten gefragt hat und die Grenze der einzige Hebel ist, der
 * den SCHWANZ der Kampfdauer trifft (der Median liegt bei 17 s, das neunte
 * Zehntel bei 40 s). Gemessen wurde mit ZWEI Werkzeugen, und die Trennung ist
 * kein Zufall — die eine Frage laesst sich mit dem anderen Verfahren gar
 * nicht beantworten:
 *
 *   werkzeug/hoechstdauer.mjs (300 Partien zu viert, 5.125 Kaempfe): Jede
 *   Paarung wird nach dem gebauten Lauf NOCH EINMAL gerechnet — dieselben
 *   Bretter, dieselbe Kampfsaat, nur die Grenze anders. Nur so laesst sich
 *   sagen, ob derselbe Kampf ANDERS ausgeht; sobald einer das tut, laufen die
 *   Partien auseinander.
 *
 *              Kampf (Mittel)   von der Uhr   anderer Sieger   unentschieden
 *     45 s          20,1 s          6,0 %           —                0,1 %
 *     30 s          18,3 s         19,7 %         1,3 %              0,6 %
 *     25 s          17,1 s         26,6 %         3,0 %              1,4 %
 *     20 s          15,5 s         38,8 %         4,5 %              1,5 %
 *
 *   werkzeug/spielzeit.mjs --nur hoechstdauer (dieselben 300 Partien, aber
 *   jede Zeile mit ihren EIGENEN Partien): Spielzeit im Median 6:32 heute,
 *   6:11 bei 30 s, 6:00 bei 25 s. Die Markenspanne bewegt sich dabei gar
 *   nicht (x0,74-1,34 gegen x0,75-1,33), und ein eindeutiger Sieger kommt
 *   weiterhin in jeder Partie zustande.
 *
 * Zwei Auskuenfte stecken darin, und sie zeigen in verschiedene Richtungen.
 * Die eine: Die Uhr urteilt fast immer wie das Brett — bei 30 s bekommt nur
 * jeder 77. Kampf einen anderen Sieger. Die Ausgewogenheit haelt also. Die
 * andere: Der ANTEIL verdreifacht sich. Bei 30 s endet jeder fuenfte Kampf
 * mit "Zeit abgelaufen", waehrend auf beiden Seiten noch Einheiten stehen —
 * das ist keine Ausnahme mehr, sondern eine Spielart, und "Rettungsseil"
 * waere das falsche Wort dafuer. Dafuer wird die Partie um 5 % kuerzer.
 *
 * DIE ZAHL BLEIBT DESHALB BEI 45_000, und die Entscheidung liegt bei Robin
 * (Karte im Issueboard). Die Wartezeit, um die es ihm ging, kam ohnehin
 * ueberwiegend woanders her: aus dem Takt der Botzuege (`BOT_TAKT_MS` in
 * adapter.ts, 12,8 s im Median je Runde) und aus dem Nachlauf
 * (`KAMPF_NACHLAUF_MS`, 2,5 s je Runde). Beide sind am 06.09.2026 gefallen,
 * ohne eine einzige Regel anzufassen.
 *
 * Zwei Proben halten das fest: die in test/kampf.test.ts auf zufaelligen
 * Brettern (sie sagt etwas ueber den Katalog — dort sind es mit dem
 * Standardregler 10,5 s und 0,3 %) und die in test/spielzeit.test.ts auf
 * Brettern aus echten Partien (sie sagt etwas ueber das Spiel). Die beiden
 * Zahlenpaare liegen auseinander, und zwar immer; wer nur eines liest, zieht
 * den falschen Schluss.
 *
 * WER GEWINNT DANN: siehe `entscheideNachZeit`.
 */
/*
 * 27.11.2026: VON 45 AUF 55 SEKUNDEN. Seit die Feldplaetze mit der Runde
 * wachsen (2 bis 7, regeln.ts) und es Schilde und Wiederkehr gibt, stehen
 * mehr Einheiten laenger: Mit 45 s liefen 13,2 % der Kaempfe an die Uhr,
 * mit 55 s sind es 9,2 %, die Partie zu viert bleibt bei 6:57 im Median
 * (werkzeug/spielzeit.mjs, 300 Partien). Der Absatz oben beschreibt den
 * Stand davor.
 */
export const HOECHSTDAUER_MS = 55_000;

/**
 * Grundschaden am Verlierer, unabhaengig davon, was noch steht.
 *
 * Ohne ihn koennte ein Spieler, der jede Runde knapp verliert, ewig
 * weiterspielen, sobald der Gegner mit einer einzigen Einheit gewinnt. Der
 * Grundschaden sorgt dafuer, dass eine Niederlage immer kostet.
 */
export const SCHADEN_GRUNDWERT = 1;

/**
 * Durch so viel wird die Stufensumme der ueberlebenden Gegner geteilt.
 *
 * Der Teiler kam am 05.09.2026 mit den 20 Startleben (vorher 100, siehe
 * regeln.ts). Ohne ihn kostet eine Niederlage im spaeten Spiel acht bis zehn
 * Punkte, und eine Partie zu viert war nach acht Runden vorbei — gemessen ueber
 * 300 Partien, nicht geschaetzt. Die Reihe, jeweils Median der Runden zu viert
 * und noch bei 20 Startleben: ohne Teiler 8, mit Teiler 2 dann 13, mit Teiler 3
 * dann 15.
 *
 * DREI, WEIL DIE RUNDE NICHT DIE SCHRAUBE IST, an der gekuerzt wurde. Nach
 * unten begrenzt die Rundenzahl das Spiel selbst: Wer ausscheidet, bevor sein
 * Brett steht, hat nicht verloren, sondern nicht gespielt. Genau deshalb ging
 * die Kuerzung der Partie auf acht Minuten ueberwiegend ueber den Zeitraffer
 * und nur zum kleineren Teil ueber die Startleben (20 auf 14, spaeter auf
 * 12): Der Teiler blieb, wo er ist.
 *
 * HEUTE LIEGT DER MEDIAN BEI 9 RUNDEN (12 Startleben seit dem 05.09.2026
 * abends; 10 waren es bei 14). Die Grenze, ab der die Runde zu kurz wird,
 * steht damit nicht mehr im Gefuehl, sondern gemessen in regeln.ts: Wer
 * ausscheidet, hat im Schnitt 3,35 Einheiten auf dem Brett, und kein
 * einziges Ausscheiden ueber 500 Partien geschah mit hoechstens zweien. Was
 * die Runde kostet, ist das obere Ende — vier Einheiten stehen in 15,2 %
 * statt 21,0 % der Antritte, und die hoechste Synergieschwelle faellt von
 * 0,9 % auf 0,3 %.
 *
 * Wer den Teiler doch anfasst, misst danach mit werkzeug/spielzeit.mjs: Von 3
 * auf 2 sind es heute 8 Runden und 6:42 statt 9 und 7:27.
 *
 * AM 28.11.2026 GEPRUEFT UND BEI DREI GEBLIEBEN: Seit zwei statt drei Kopien
 * verschmelzen, schrumpfte die Partie zu viert von 6:48 auf 5:27. Teiler 6
 * haette sie auf 6:37 gebracht, aber dann kosten ein und vier Ueberlebende der
 * Stufe 1 gleich viel — die Probe "zaehlt hoehere Stufen beim Schaden
 * schwerer" in kampf.test.ts haelt genau das fest. Verlaengert wurde
 * stattdessen ueber die Startleben (12 auf 16, regeln.ts).
 *
 * `ceil` und nicht `round`: Eine Niederlage gegen einen einzelnen Ueberlebenden
 * der Stufe 1 soll die vollen zwei Punkte kosten (Grundwert plus eins) und
 * nicht durch die Rundung zum halben Preis werden.
 */
export const SCHADEN_STUFEN_TEILER = 3;

/**
 * Wie viel Leben ein Beistand je Handgriff zurueckgibt — als Vielfaches
 * seines eigenen Angriffs.
 *
 * WARUM DIE HEILUNG AM ANGRIFF HAENGT und nicht als sechster Grundwert im
 * Katalog steht: Der Angriff ist der Wert, der bei einem Beistand sonst
 * brachliegt (Moosheiler 26, Runenpriester 38, Lichtwahrerin 50 — jeweils der
 * niedrigste seiner Kostenstufe). Er skaliert schon mit der Sternstufe und mit
 * dem Synergie-Bonus auf Angriff (`werteFuer` in katalog.ts), und beides soll
 * fuer eine Heilung genauso gelten wie fuer einen Schlag. Ein eigener
 * Grundwert waere ein zweiter Weg, dasselbe zu sagen — und der erste, den
 * jemand beim Balancieren vergisst.
 *
 * WARUM ES UEBERHAUPT EINE WIRKUNG GIBT. Bis zum 06.09.2026 wertete diese
 * Datei die Rolle gar nicht aus, nur `reichweite`. Damit war ein Beistand eine
 * schwache Einheit ohne jeden Ausgleich: Im Monokultur-Turnier (drei Kopien
 * gegen drei, `werkzeug/turnier.mjs`) gewannen Moosheiler, Runenpriester und
 * Lichtwahrerin ZUSAMMEN 0 von 114 Kaempfen — in jeder Kostenstufe die letzte
 * Zeile. Zur Wahl stand auch, ihnen einfach Werte auf Stufenniveau zu geben
 * und die Rolle zum blossen Aufstellungshinweis zu erklaeren; dagegen sprach,
 * dass der Laden die Rolle anzeigt und das Konzept sie als Kampfart fuehrt
 * (docs/spiele/auto-battler-konzept.md, "Einheiten und Verschmelzen"). Eine
 * angezeigte Eigenschaft, die nichts tut, ist schlimmer als keine.
 *
 * DIE ZAHL IST GEMESSEN, nicht geschaetzt. Entschieden hat sie die
 * Beistandsprobe in `werkzeug/turnier.mjs` — nicht die Rollenquote im
 * Monokultur-Turnier, und der Unterschied ist wichtig: Drei Heiler
 * gegeneinander koennen nur an der Uhr gewinnen (ausfuehrlich bei
 * `beistandsprobe` in test/turnier.ts). Die Probe fragt stattdessen, was ein
 * Spieler fragt — lohnt ein Brettplatz fuer einen Heiler? Zwei Kopien einer
 * Einheit plus ein Beistand gegen drei Kopien derselben Einheit, je 190
 * Kaempfe:
 *
 *     Faktor    Platz gut angelegt?
 *       0,0           21,1 %            (der alte Zustand)
 *       1,0           28,9 %
 *       1,25          37,4 %
 *       1,5           46,3 %
 *       1,6           53,7 %
 *       2,0           64,7 %
 *       3,0           74,2 %
 *
 * Die 21,1 % in der ersten Zeile sind kein Widerspruch zu den null Siegen im
 * Monokultur-Turnier: Zwei Dorfwachen mit einem nutzlosen Dritten daneben
 * gewinnen manchmal trotzdem. Sie sind die Messlatte — so viel gewinnt die
 * Seite, die den Platz WEGGIBT.
 *
 * 1,5 liegt knapp UNTER dem Gleichstand, und das mit Absicht: Die Probe gibt
 * dem Heiler zwei Verbuendete, das Spiel gibt ihm bis zu acht — der Wert einer
 * Rolle, die auf andere wirkt, waechst mit der Zahl der anderen. Gegengeprueft
 * mit vier und fuenf Einheiten je Seite (`--kopien`) steht die Probe bei 55,3
 * und 42,1 %; ein klarer Trend nach oben ist das nicht, ein Gleichstand rund
 * um 50 % schon. Wer auf 1,6 geht, macht den Heilerplatz zur besseren Wahl als
 * einen dritten Kaempfer, und dann steht in jedem Heer ein Heiler.
 *
 * DIE ZWEITE SCHRANKE IST DIE UHR, und sie ist der Grund, aus dem hier nicht
 * hoeher gedreht wurde. Heilung verlaengert jeden Kampf doppelt, weil beide
 * Seiten laenger stehen — dieselbe Falle wie bei der Ruestung (siehe
 * `RUESTUNG_HOECHSTWERT` in katalog.ts und `HOECHSTDAUER_MS` oben). Ueber 1.500
 * echte Partien zu viert sind aus 0,6 % an der Hoechstdauer 1,7 % geworden und
 * aus 14,5 s Kampf 14,8 s; die Spielzeit blieb bei 6:00 im Median. Das ist
 * bezahlbar. Wie schnell es das nicht mehr ist, zeigt der Gegenversuch, den
 * Angriff des Moosheilers von 26 auf 34 zu heben: 15,7 % an der Uhr und 6:54
 * Spielzeit — die Probe in test/spielzeit.test.ts (Schranke 10 %) waere
 * gefallen. Der Katalog ist deshalb unangetastet geblieben.
 *
 * WER HIER DREHT, MISST BEIDES: `werkzeug/turnier.mjs --heilung <faktor>`
 * fuer die Rolle und `werkzeug/ausgewogenheit.mjs` fuer die Partie. Die Probe
 * in test/spielzeit.test.ts faengt den Rueckschlag ab, die in
 * test/turnier.test.ts die Rolle.
 */
export const HEILUNG_FAKTOR = 1.5;

/**
 * Was ein Handgriff eines Beistands an Leben zurueckgibt.
 *
 * Gerundet und mindestens 1, aus denselben zwei Gruenden wie bei
 * `schadenNach`: Ganze Zahlen, weil sie angezeigt werden und weil zwei Laeufe
 * derselben Saat sonst auseinanderlaufen koennten — und ein Boden, damit ein
 * kleiner Angriffswert nicht aus der Heilung eine Handlung ohne Wirkung macht.
 * Eine Heilung um 0 waere kein kleiner Effekt, sondern ein Ereignis im
 * Protokoll, das die Anzeige zeichnet und an dem nichts passiert.
 *
 * DER BODEN GILT NICHT FUER DEN FAKTOR 0 — dort heilt gar niemand, und die
 * Entscheidung darueber faellt beim Aufrufer (`simuliereKampf`). Der Grund
 * steht dort: Mit Boden waere ein Faktor von 0 nicht "die Rolle ohne Wirkung",
 * sondern "ein Beistand, der seine Zuege verschenkt".
 *
 * Ueberheilt wird nicht — das begrenzt der Aufrufer am fehlenden Leben des
 * Ziels, weil nur er es kennt.
 */
export function heilkraft(angriff: number, faktor: number = HEILUNG_FAKTOR): number {
  return Math.max(1, Math.round(angriff * faktor));
}

// ---------------------------------------------------------------------------
// Die Stellschrauben als Buendel
// ---------------------------------------------------------------------------

/**
 * Dieselben fuenf Zahlen, aber einstellbar.
 *
 * WOZU: Um zu beantworten, welche Stellschraube eine Partie wie viel kuerzer
 * macht, muss man jede EINZELN drehen und dieselben 500 Partien noch einmal
 * rechnen (docs/TAFELRUNDE-SPIELZEIT.md). Mit vier `const` im Modul ginge das
 * nur, indem der Messstand den Kampf ein zweites Mal nachbaut — und dann misst
 * er seine eigene Kopie und nicht das Spiel.
 *
 * WAS ES NICHT IST: eine Regel des Tisches. Der Regler steht bewusst NICHT in
 * `TafelrundeRegeln` (regeln.ts), denn der Regelsatz kommt als JSON von aussen
 * — ein selbstgebauter Tisch koennte sich sonst einen Zeitraffer von 10
 * einstellen. Wer den Standard aendern will, aendert die Konstanten oben; der
 * Regler ist der Weg, das vorher zu messen.
 */
export interface Kampfregler {
  /** Taktlaenge der Simulation, siehe `TAKT_MS`. */
  readonly taktMs: number;
  /** Abbruchgrenze, siehe `HOECHSTDAUER_MS`. */
  readonly hoechstdauerMs: number;
  /** Teiler der Stufensumme beim Schaden, siehe `SCHADEN_STUFEN_TEILER`. */
  readonly schadenStufenTeiler: number;
  /**
   * Wie viel schneller alles ablaeuft: Angriffstempo UND Schrittweite.
   *
   * 1 ist der ungeraffte Ablauf, 1,5 macht denselben Kampf in zwei Dritteln
   * der Zeit; der Standard steht auf 2, siehe `STANDARD_REGLER`. Ein Faktor
   * und keine zwei Zahlen, weil beides zusammengehoert: Wer
   * nur schneller schlagen, aber gleich langsam laufen laesst, verschiebt das
   * Kraefteverhaeltnis zwischen Nah- und Fernkampf, statt den Kampf zu
   * raffen.
   *
   * ACHTUNG, DAS AENDERT DIE ANZEIGE MIT. Die Oberflaeche spielt das
   * Ablaufprotokoll in Echtzeit ab (`zeitMs`); ein Zeitraffer macht den Kampf
   * am Bildschirm tatsaechlich schneller und nicht nur die Rechnung kuerzer.
   */
  readonly zeitraffer: number;
  /**
   * Heilkraft eines Beistands als Vielfaches seines Angriffs, siehe
   * `HEILUNG_FAKTOR`. Eine 0 nimmt der Rolle ihre Wirkung und stellt damit
   * genau den Stand vor dem 06.09.2026 her — der Vergleichslauf, mit dem der
   * Faktor gewaehlt wurde.
   *
   * ACHTUNG, DIESER REGLER WIRKT NUR AUF DEN KAMPF. Der Bot bewertet einen
   * Beistand mit `HEILUNG_FAKTOR` selbst (`leistung` in bot.ts) und kennt
   * keinen Regler — er simuliert ja keinen Kampf. In `werkzeug/turnier.mjs`
   * ist das genau richtig, dort spielt kein Bot mit. Wer dagegen GANZE
   * PARTIEN mit einem anderen Faktor messen will, aendert die Konstante und
   * baut neu; sonst heilt der Kampf anders, als der Bot einkauft, und die
   * Tabelle beantwortet keine Frage.
   */
  readonly heilungFaktor: number;
  /**
   * Wen ein Meuchler angreift, siehe `waehleZiel`.
   *
   * `'naechster'` ist der gebaute Stand: Ein Meuchler nimmt wie jeder den
   * naechstgelegenen Gegner, und das ist fast immer die gepanzerte vordere
   * Reihe (docs/TAFELRUNDE-MEUCHLER-KAMPFBILD.md). `'fernkaempfer'` laesst ihn
   * unter den lebenden Gegnern zuerst einen Fernkaempfer suchen
   * (`FERNKAEMPFER_ROLLEN`) und nur, wenn keiner mehr steht, den Naechsten.
   *
   * EIN VERGLEICHSSCHALTER UND KEINE REGEL. Ein Meuchler mit eigener Zielwahl
   * ist genau die "neue Regel", die der Kopf dieser Datei ausschliesst; ob
   * sie kommt, entscheidet ein Mensch nach der Messung
   * (docs/TAFELRUNDE-MEUCHLER-ZIELWAHL-PROBE.md). Der Standard bleibt darum
   * `'naechster'`, und mit ihm laeuft jeder Kampf Ereignis fuer Ereignis wie
   * vor dem Schalter.
   *
   * ACHTUNG, WIE BEI `heilungFaktor`: Der Bot kennt den Schalter nicht und
   * kauft und stellt Meuchler auf, als griffen sie den Naechsten an. Eine
   * Messung mit `'fernkaempfer'` zeigt also, was die Zielwahl bei
   * UNVERAENDERTEM Bot ausrichtet — nicht, was ein Bot daraus machen koennte.
   */
  readonly meuchlerZielwahl: 'naechster' | 'fernkaempfer';
}

/**
 * Der gebaute Ablauf: drei Konstanten dieser Datei und der Zeitraffer.
 *
 * DER ZEITRAFFER STEHT AUF 2 (seit dem 05.09.2026, Robins Entscheidung nach
 * der Messung in docs/TAFELRUNDE-SPIELZEIT.md). Er ist die einzige Schraube,
 * die die Partie kuerzt, ohne eine Runde zu streichen: Der Kampf fiel von
 * 35,2 s auf 17,3 s im Median, die Partie von 13:31 auf 7:25 — bei
 * gleichzeitig 14 Startleben, siehe `DEFAULT_REGELN` in regeln.ts. Die beiden
 * Zahlen gehoeren zusammen und wurden zusammen gemessen; wer eine davon
 * anfasst, misst mit werkzeug/spielzeit.mjs neu.
 *
 * SEIT DIE LADENREGEL DAZUKAM (kostenloses Wuerfeln, ein Kauf zieht den ganzen
 * Laden neu) stehen die Zahlen bei 17,6 s und 7:34 im Median bei 10 Runden.
 * Beide Aenderungen sind am 05.09.2026 auf getrennten Zweigen entstanden und
 * erst beim Zusammenfuehren gemeinsam wirksam geworden — die Messung dazu ist
 * Abschnitt 6 in docs/TAFELRUNDE-SPIELZEIT.md.
 *
 * HEUTE — 12 Startleben und ein Bot, der auf Marken spielt — sind es 17,0 s
 * im Median und 7:04 bei 9 Runden (nachgemessen am 06.09.2026, 500 Partien zu
 * viert; die 20,2 s und 7:23, die hier bis dahin standen, stammen von vor den
 * Katalogeingriffen des 05.09. abends). Der Kampf ist gegenueber dem Stand vor
 * dem Zeitraffer laenger geworden und nicht kuerzer: Staerkere Bretter halten
 * laenger durch. Die Partie ist trotzdem kuerzer, weil sie weniger Runden hat.
 *
 * ACHTUNG: Er wirkt auch am Bildschirm. Die Oberflaeche spielt das
 * Ablaufprotokoll in Echtzeit ab, die Figuren laufen und schlagen also
 * tatsaechlich doppelt so schnell.
 */
export const STANDARD_REGLER: Kampfregler = {
  taktMs: TAKT_MS,
  hoechstdauerMs: HOECHSTDAUER_MS,
  schadenStufenTeiler: SCHADEN_STUFEN_TEILER,
  zeitraffer: 2,
  heilungFaktor: HEILUNG_FAKTOR,
  meuchlerZielwahl: 'naechster',
};

// ---------------------------------------------------------------------------
// Was hinein geht
// ---------------------------------------------------------------------------

/**
 * Eine aufgestellte Einheit.
 *
 * Deckungsgleich mit `Kaempfer` aus partie.ts und trotzdem hier noch einmal
 * genannt: Diese Datei darf partie.ts NICHT kennen, weil partie.ts sie kennt.
 * Ein Ringschluss zwischen den beiden waere der Preis fuer einen gesparten
 * Typ von drei Zeilen.
 */
export interface Aufgestellt {
  readonly id: EinheitId;
  readonly stufe: Stufe;
}

/**
 * Eine Bretthaelfte, wie sie im Heer steht: ein Platz je Feld, `null` = leer.
 * Die Platznummern sind BRETTPLAETZE (brett.ts), nicht Arenaplaetze.
 */
export type Brettseite = readonly (Aufgestellt | null)[];

// ---------------------------------------------------------------------------
// Was herauskommt
// ---------------------------------------------------------------------------

/** Die Zustaende, die ein `zustand`-Ereignis melden kann. */
export type Zustand =
  | 'betaeubt'
  | 'langsam'
  | 'schild'
  | 'panzer'
  | 'schildwall'
  | 'brand'
  | 'kampfgeist';

/** Warum der Kampf zu Ende ist. */
export type Endgrund =
  /** Eine Seite steht nicht mehr. Der Normalfall. */
  | 'ausgeloescht'
  /** `HOECHSTDAUER_MS` erreicht, beide Seiten stehen noch. */
  | 'zeit';

/**
 * Eine Einheit im Kampf, wie sie nach aussen sichtbar ist.
 *
 * `platz` ist ein ARENAPLATZ, kein Brettplatz — beide Seiten stehen im selben
 * Gitter, sonst gaebe es keinen Abstand zwischen ihnen. Wer daraus wieder
 * einen Brettplatz braucht, nimmt `vonArena` aus arena.ts.
 */
export interface Kaempferstand {
  /** Stabile Kennung innerhalb dieses Kampfes. Alle Ereignisse nennen sie. */
  readonly id: number;
  readonly seite: Seite;
  readonly einheitId: EinheitId;
  readonly stufe: Stufe;
  readonly platz: number;
  readonly leben: number;
  readonly hoechstesLeben: number;
  /**
   * Mana und Schild zu diesem Zeitpunkt (seit dem 27.11.2026). Im `start`
   * zeigen sie, wer schon mit Mana (Elementar) oder Schild (Waechter)
   * beginnt — der Bildschirm soll das nicht aus Marken nachrechnen.
   */
  readonly mana: number;
  readonly schild: number;
}

/**
 * Ein Ereignis des Ablaufprotokolls.
 *
 * Das Protokoll ist der eigentliche Ertrag dieser Datei: Aus ihm spielt die
 * Anzeige den Kampf ab, ohne selbst eine Regel nachzubauen (CLAUDE.md, "Der
 * Client bildet keine Regel nach"). Jedes Ereignis traegt seinen Zeitpunkt in
 * Millisekunden seit Kampfbeginn, und die Liste ist nach `zeitMs` aufsteigend
 * sortiert — die Anzeige kann sie also einfach der Reihe nach abarbeiten.
 *
 * Ereignisse desselben Zeitpunkts stehen in Zugreihenfolge. Auch das ist Teil
 * der Zusicherung: Zwei Laeufe derselben Saat liefern dieselbe Liste, Eintrag
 * fuer Eintrag.
 */
export type Ereignis =
  /** Eine Einheit ist ein Feld weit gezogen. Beide Plaetze sind Arenaplaetze. */
  | {
      readonly art: 'bewegung';
      readonly zeitMs: number;
      readonly wer: number;
      readonly von: number;
      readonly nach: number;
    }
  /**
   * Eine Einheit hat getroffen. `lebenDanach` spart der Anzeige das Mitrechnen.
   *
   * SEIT DEM 27.11.2026 (Faehigkeiten und Markeneffekte) mit drei Zusaetzen,
   * alle fertig gerechnet, damit der Bildschirm nichts nachrechnet:
   * `manaWer`/`manaZiel` sind das Mana beider NACH dem Treffer (fuer den
   * Manabalken), `quelle` sagt, ob der Treffer aus einer Faehigkeit oder aus
   * einem Brand kommt (fehlt beim gewoehnlichen Hieb), und `abgefangen` ist der
   * Teil, den ein Schild geschluckt hat — `schaden` ist dann nur der Rest, der
   * am Leben ankam.
   */
  | {
      readonly art: 'treffer';
      readonly zeitMs: number;
      readonly wer: number;
      readonly ziel: number;
      readonly schaden: number;
      readonly lebenDanach: number;
      readonly manaWer: number;
      readonly manaZiel: number;
      readonly quelle?: 'faehigkeit' | 'brand';
      readonly abgefangen?: number;
      /** Was vom Schild des Ziels danach noch steht (0 = keiner mehr). */
      readonly schildDanach: number;
    }
  /**
   * Eine Einheit wirkt ihre Faehigkeit. Kommt VOR den Treffern, Heilungen und
   * Zustaenden, die daraus folgen; `ziele` nennt alle, die es betrifft.
   */
  | {
      readonly art: 'faehigkeit';
      readonly zeitMs: number;
      readonly wer: number;
      readonly faehigkeit: FaehigkeitId;
      readonly ziele: readonly number[];
    }
  /**
   * Ein Zustand beginnt: betaeubt, verlangsamt, Schild, Panzer, Schildwall,
   * Brand oder Kampfgeist. `bisMs` ist das Ende (null = bis er aufgebraucht ist,
   * beim Schild), `menge` die Groesse eines Schildes.
   */
  | {
      readonly art: 'zustand';
      readonly zeitMs: number;
      readonly wer: number;
      readonly zustand: Zustand;
      readonly bisMs: number | null;
      readonly menge?: number;
    }
  /** Eine Einheit springt (Hinterhalt der Meuchler, Schattensprung). */
  | {
      readonly art: 'sprung';
      readonly zeitMs: number;
      readonly wer: number;
      readonly von: number;
      readonly nach: number;
    }
  /** Ein gefallener Untoter steht wieder auf (Markeneffekt Wiederkehr). */
  | {
      readonly art: 'wiederkehr';
      readonly zeitMs: number;
      readonly wer: number;
      readonly lebenDanach: number;
    }
  /**
   * Ein Beistand hat einen Verbuendeten geheilt (`sucheWunde`).
   *
   * Gleiche Form wie `treffer`, nur mit `menge` statt `schaden` — und
   * absichtlich ein EIGENES Ereignis und kein Treffer mit negativer Zahl: Die
   * Anzeige zeichnet beides verschieden, und ein Vorzeichen, das die Bedeutung
   * umdreht, ist die Art Falle, bei der ein vergessenes `Math.abs` einen
   * Heilblitz zum Schadensblitz macht.
   *
   * `menge` ist immer mindestens 1 und nie mehr, als dem Ziel fehlte:
   * Ueberheilen gibt es nicht, `lebenDanach` ist hoechstens `hoechstesLeben`.
   */
  | {
      readonly art: 'heilung';
      readonly zeitMs: number;
      readonly wer: number;
      readonly ziel: number;
      readonly menge: number;
      readonly lebenDanach: number;
      /** Mana des Heilers danach. */
      readonly manaWer: number;
      /** Fehlt beim gewoehnlichen Heilen des Beistands. */
      readonly quelle?: 'faehigkeit' | 'wachstum';
    }
  /** Eine Einheit ist gefallen. Kommt immer unmittelbar nach dem toedlichen Treffer. */
  | { readonly art: 'tod'; readonly zeitMs: number; readonly wer: number }
  /** Der Kampf ist vorbei. Immer das letzte Ereignis, genau einmal. */
  | {
      readonly art: 'ende';
      readonly zeitMs: number;
      readonly sieger: Seite | null;
      readonly grund: Endgrund;
    };

export interface Kampfbericht {
  /**
   * Die Saat, mit der gerechnet wurde — damit ein Bericht allein nachspielbar
   * ist. Immer als Zeichenkette, auch wenn eine Zahl hereinkam: Sonst haette
   * derselbe Kampf je nach Aufrufer zwei verschiedene Berichte.
   */
  readonly saat: string;
  /** Wer innerhalb eines Taktes zuerst handelt. Kommt aus der Saat, siehe `simuliereKampf`. */
  readonly erstZieher: Seite;
  /** Alle Einheiten mit vollem Leben auf ihrem Startplatz. Der Aufbau der Buehne. */
  readonly start: readonly Kaempferstand[];
  /** Das Ablaufprotokoll, aufsteigend nach Zeit. Endet mit genau einem `ende`. */
  readonly ereignisse: readonly Ereignis[];
  /** `null` heisst unentschieden — dann nimmt niemand Schaden. */
  readonly sieger: Seite | null;
  readonly grund: Endgrund;
  readonly dauerMs: number;
  /** Wer noch steht, mit Restleben und Endplatz. Leer, wenn sich beide ausgeloescht haben. */
  readonly ueberlebende: readonly Kaempferstand[];
  /** Schaden am Verlierer. Bei unentschieden 0. */
  readonly schaden: number;
}

// ---------------------------------------------------------------------------
// Der Zustand waehrend des Kampfes
// ---------------------------------------------------------------------------

/**
 * Ein Streiter waehrend der Simulation — veraenderlich, aber nur hier drin.
 *
 * Das ist die eine Stelle im Paket, an der ein Feld ueberschrieben wird statt
 * ein neues Objekt zu entstehen. Der Grund ist Rechenzeit: Ein Kampf macht
 * bis zu vierhundert Takte mal achtzehn Einheiten, und dabei jedes Mal die
 * ganze Aufstellung neu zu bauen waere Verschwendung. Nach aussen dringt
 * davon nichts — es gehen ausschliesslich frisch gebaute `Kaempferstand`
 * hinaus, und die Eingabe wird nicht angefasst.
 */
interface Streiter {
  readonly id: number;
  readonly seite: Seite;
  readonly einheitId: EinheitId;
  readonly stufe: Stufe;
  /**
   * Die Kampfrolle, einmal beim Aufbau aus dem Katalog gelesen.
   *
   * Sie steht hier und wird nicht je Takt nachgeschlagen: Die Zugschleife
   * fragt fuer JEDE Einheit in JEDEM Takt danach, und `einheit()` ist eine
   * Kartensuche. Nach aussen dringt sie nicht — ein `Kaempferstand` traegt
   * `einheitId`, und wer die Rolle braucht, holt sie sich aus dem Katalog.
   */
  readonly rolle: Rolle;
  readonly werte: Grundwerte;
  readonly hoechstesLeben: number;
  /** Rang in der Zugreihenfolge. Entscheidet auch den Gleichstand bei der Zielwahl. */
  rang: number;
  platz: number;
  leben: number;
  /** Ab wann diese Einheit wieder angreifen bzw. ziehen darf, in Millisekunden. */
  angriffFreiAb: number;
  schrittFreiAb: number;

  // --- Seit dem 27.11.2026: Faehigkeit, Mana, Zustaende, Markeneffekte -------
  readonly faehigkeit: Faehigkeit | null;
  mana: number;
  /** Bis wann die Einheit nichts tun kann (Kopfnuss, Stampfer). */
  betaeubtBis: number;
  /** Bis wann sie verlangsamt ist, und um wie viel Prozent (Frostring). */
  langsamBis: number;
  langsamProzent: number;
  /** Lebenspunkte, die ein Schild noch schluckt (Waechter, Runenschild). */
  schild: number;
  /** Bis wann jeder Treffer nur halb zaehlt (Panzer einziehen). */
  panzerBis: number;
  /** Zusaetzliche Ruestung bis zu einem Zeitpunkt (Schildwall). */
  ruestungPlus: number;
  ruestungPlusBis: number;
  /** Brand: Schaden je Spielsekunde, bis wann, von wem, naechster Takt. */
  brandJeSek: number;
  brandBis: number;
  brandQuelle: number;
  brandNaechster: number;
  /** Markeneffekte, einmal beim Aufbau aufgeloest. 0 = nicht aktiv. */
  readonly kampfgeistProzent: number;
  kampfgeistAn: boolean;
  readonly wachstumProzentJeSek: number;
  wachstumNaechster: number;
  readonly wiederkehrProzent: number;
  readonly glutProzentJeSek: number;
  readonly glutSek: number;
  readonly hinterhalt: boolean;
  /** Fuer die passiven Faehigkeiten: gezaehlte Schuesse, erster Treffer. */
  schuesse: number;
  ersterTrefferOffen: boolean;
}

/**
 * Wartezeit zwischen zwei Angriffen, in ganzen Takten.
 *
 * `tempo` ist die Zahl der Angriffe je Sekunde und eine Kommazahl (0,6 bis
 * 1,05). Sie wird hier EINMAL in eine ganze Zahl von Millisekunden verwandelt
 * und danach nur noch addiert; so kann sich kein Gleitkommarest ueber
 * hunderte Angriffe aufsummieren. Aufgerundet auf ganze Takte, damit ein
 * Angriff nicht zwischen zwei Takten faellig wird und dadurch effektiv
 * langsamer waere, als sein Tempo verspricht.
 *
 * Mindestens ein Takt: Ein Tempo ueber 10 gibt es heute nicht, aber eine
 * Wartezeit von 0 waere eine Endlosschleife im Takt.
 */
export function angriffstakt(tempo: number, regler: Kampfregler = STANDARD_REGLER): number {
  const roh = Math.round(1000 / (tempo * regler.zeitraffer));
  return Math.max(regler.taktMs, Math.ceil(roh / regler.taktMs) * regler.taktMs);
}

/**
 * Wie lange ein Feld weit ziehen dauert, in ganzen Takten.
 *
 * Dieselbe Aufrundung wie beim Angriff und aus demselben Grund: Ein Schritt,
 * der zwischen zwei Takten faellig wird, wartet sonst auf den naechsten und
 * dauert damit effektiv laenger, als `SCHRITT_MS` sagt.
 */
export function schrittdauer(regler: Kampfregler = STANDARD_REGLER): number {
  const roh = Math.round(SCHRITT_MS / regler.zeitraffer);
  return Math.max(regler.taktMs, Math.ceil(roh / regler.taktMs) * regler.taktMs);
}

/**
 * Was ein Angriff nach Ruestung uebrig laesst.
 *
 * Ruestung ist ein Abzug in Prozentpunkten (10 bis 50), nicht ein fester
 * Betrag: Ein fester Abzug macht schwache Angriffe wirkungslos und starke
 * kaum schwaecher, und die 50 des Wurzelriesen wuerden jede Einheit zu einem
 * Gold vollstaendig abprallen lassen.
 *
 * Mindestens 1: Damit ein Kampf immer irgendwann endet, auch wenn spaeter
 * einmal eine Synergie die Ruestung ueber 100 Punkte schiebt. Ohne diesen
 * Boden stuende dann eine unsterbliche Einheit auf dem Feld.
 */
export function schadenNach(angriff: number, ruestung: number): number {
  return Math.max(1, Math.round((angriff * (100 - ruestung)) / 100));
}

/**
 * Der Schaden, den der Verlierer am Lebensbalken nimmt.
 *
 * Grundschaden plus die geteilte Stufe jeder ueberlebenden Gegnereinheit — so
 * steht es im Konzept ("Schaden am Verlierer nach verbliebenen
 * Gegnereinheiten"). Die Stufe und nicht die Kopfzahl, weil ein einzelner
 * Stufe-3-Riese ein knapperes Ergebnis ist als drei unversehrte
 * Stufe-1-Einheiten, aber ein schwererer Gegner als eine einzelne
 * Stufe-1-Einheit.
 *
 * Warum ueberhaupt geteilt wird, steht bei `SCHADEN_STUFEN_TEILER`.
 */
export function schadenFuerVerlierer(
  ueberlebende: readonly Kaempferstand[],
  teiler: number = SCHADEN_STUFEN_TEILER,
): number {
  const stufen = ueberlebende.reduce((summe, k) => summe + k.stufe, 0);
  return SCHADEN_GRUNDWERT + Math.ceil(stufen / teiler);
}

// ---------------------------------------------------------------------------
// Aufbau
// ---------------------------------------------------------------------------

function standVon(s: Streiter): Kaempferstand {
  return {
    id: s.id,
    seite: s.seite,
    einheitId: s.einheitId,
    stufe: s.stufe,
    platz: s.platz,
    leben: s.leben,
    hoechstesLeben: s.hoechstesLeben,
    mana: s.mana,
    schild: s.schild,
  };
}

/**
 * Baut aus den beiden Bretthaelften die Streiterliste.
 *
 * Nur was auf dem BRETT steht, kaempft — die Bank sieht zu, sie kommt hier gar
 * nicht erst an. Die Reihenfolge ist fest (erst Seite 0 in Brettordnung, dann
 * Seite 1), und daraus entstehen die Kennungen. Sie sind damit unabhaengig von
 * der Saat: Zwei Kaempfe derselben Bretter mit verschiedenen Saaten reden
 * trotzdem von denselben Einheiten, und ein Fehlerbericht bleibt vergleichbar.
 *
 * Hier kommen die Synergie-Boni auf die Werte — an genau einer Stelle, weil
 * `werte` danach nicht mehr angefasst wird. Gezaehlt wird je Seite ueber die
 * EIGENE Bretthaelfte: Die Krieger des Gegners staerken nicht meine.
 */
function baueStreiter(bretter: readonly [Brettseite, Brettseite]): Streiter[] {
  const streiter: Streiter[] = [];
  for (const seite of SEITEN) {
    const zaehlung = zaehleMarken(bretter[seite]);
    // `aufgestellt` und nicht `einheit`: Der Name wuerde die gleichnamige
    // Katalogfunktion verdecken, aus der die Rolle kommt.
    bretter[seite].forEach((aufgestellt, brettPlatz) => {
      if (!aufgestellt) return;
      const w = werteFuer(
        aufgestellt.id,
        aufgestellt.stufe,
        bonusFuerEinheit(aufgestellt.id, zaehlung),
      );
      const faehigkeit = faehigkeitVon(aufgestellt.id);
      let kampfgeistProzent = 0;
      let wachstumProzentJeSek = 0;
      let wiederkehrProzent = 0;
      let glutProzentJeSek = 0;
      let glutSek = 0;
      let hinterhalt = false;
      let manaStartProzent = 0;
      let schildProzent = 0;
      for (const effekt of effekteFuerEinheit(aufgestellt.id, zaehlung)) {
        switch (effekt.art) {
          case 'kampfgeist':
            kampfgeistProzent += effekt.angriffProzent;
            break;
          case 'schutzschild':
            schildProzent += effekt.lebenProzent;
            break;
          case 'wachstum':
            wachstumProzentJeSek += effekt.lebenProzentJeSek;
            break;
          case 'aufgeladen':
            manaStartProzent += effekt.manaProzent;
            break;
          case 'wiederkehr':
            wiederkehrProzent = Math.max(wiederkehrProzent, effekt.lebenProzent);
            break;
          case 'glut':
            glutProzentJeSek += effekt.angriffProzentJeSek;
            glutSek = Math.max(glutSek, effekt.sek);
            break;
          case 'hinterhalt':
            hinterhalt = true;
            break;
        }
      }
      const manaMax = faehigkeit?.art === 'aktiv' ? faehigkeit.mana : 0;
      streiter.push({
        id: streiter.length,
        seite,
        einheitId: aufgestellt.id,
        stufe: aufgestellt.stufe,
        rolle: einheit(aufgestellt.id).rolle,
        werte: w,
        hoechstesLeben: w.leben,
        rang: 0, // wird gleich vergeben, sobald der Erstzieher feststeht
        platz: nachArena(brettPlatz, seite),
        leben: w.leben,
        angriffFreiAb: 0,
        schrittFreiAb: 0,
        faehigkeit,
        mana: Math.min(manaMax, Math.round((manaMax * manaStartProzent) / 100)),
        betaeubtBis: 0,
        langsamBis: 0,
        langsamProzent: 0,
        schild: Math.round((w.leben * schildProzent) / 100),
        panzerBis: 0,
        ruestungPlus: 0,
        ruestungPlusBis: 0,
        brandJeSek: 0,
        brandBis: 0,
        brandQuelle: -1,
        brandNaechster: 0,
        kampfgeistProzent,
        kampfgeistAn: false,
        wachstumProzentJeSek,
        wachstumNaechster: 0,
        wiederkehrProzent,
        glutProzentJeSek,
        glutSek,
        hinterhalt,
        schuesse: 0,
        ersterTrefferOffen: faehigkeit?.id === 'ersterTreffer',
      });
    });
  }
  return streiter;
}

/**
 * Die Zugreihenfolge innerhalb eines Taktes.
 *
 * Erst alle Einheiten des Erstziehers in Brettordnung, dann die der anderen
 * Seite. Der Rang steht fuer den ganzen Kampf fest und entscheidet ausserdem
 * den Gleichstand bei der Zielwahl — beides aus demselben Grund an derselben
 * Zahl: Waeren es zwei verschiedene Ordnungen, muesste man bei jedem Befund
 * zweimal nachsehen, welche gerade greift.
 */
function vergibRaenge(streiter: Streiter[], erstZieher: Seite): Streiter[] {
  const reihenfolge = [...streiter].sort((a, b) => {
    if (a.seite !== b.seite) return a.seite === erstZieher ? -1 : 1;
    return a.id - b.id;
  });
  reihenfolge.forEach((s, i) => {
    s.rang = i;
  });
  return reihenfolge;
}

// ---------------------------------------------------------------------------
// Zielwahl und Bewegung
// ---------------------------------------------------------------------------

/**
 * Das naechstgelegene lebende Ziel auf der Gegenseite.
 *
 * Bei gleichem Abstand gewinnt der niedrigere Rang. Irgendeine feste Regel
 * muss es geben, sonst haengt das Ziel an der Reihenfolge, in der die Liste
 * gerade durchlaufen wird — und die aendert sich, sobald jemand die
 * Streiterliste umbaut. Der Rang ist die Ordnung, die ohnehin schon feststeht.
 *
 * `kommtInFrage` engt die Auswahl ein (nur fuer `waehleZiel`); ohne sie ist
 * es der Naechste schlechthin.
 */
function sucheZiel(
  wer: Streiter,
  alle: readonly Streiter[],
  kommtInFrage: (anderer: Streiter) => boolean = () => true,
): Streiter | null {
  const feindSeite = gegenseite(wer.seite);
  let bestes: Streiter | null = null;
  let besterAbstand = Infinity;
  for (const anderer of alle) {
    if (anderer.seite !== feindSeite || anderer.leben <= 0) continue;
    if (!kommtInFrage(anderer)) continue;
    const d = arenaAbstand(wer.platz, anderer.platz);
    if (
      d < besterAbstand ||
      (d === besterAbstand && bestes !== null && anderer.rang < bestes.rang)
    ) {
      bestes = anderer;
      besterAbstand = d;
    }
  }
  return bestes;
}

/**
 * Die Rollen, die ein Meuchler mit `meuchlerZielwahl: 'fernkaempfer'` sucht.
 *
 * AM KATALOG BELEGT: Schuetzen und Magier haben Reichweite 3 oder 4, jeder
 * Beistand 2, jede Wache und jeder Meuchler 1 (katalog.ts, Stand 23.09.2026).
 * Die drei Rollen sind also genau die Einheiten mit Reichweite ueber 1 — und
 * damit dieselbe Menge, die werkzeug/meuchler-kampfbild.mjs als "Fern" zaehlt
 * (`reichweite > 1`). Gefragt wird trotzdem die Rolle und nicht die Zahl:
 * Die Zielwahl soll eine Rolle treffen, und ein kuenftiger Wachturm mit
 * Reichweite 2 waere darum noch lange kein Ziel fuer einen Meuchler.
 */
const FERNKAEMPFER_ROLLEN: ReadonlySet<Rolle> = new Set<Rolle>(['schuetze', 'magier', 'beistand']);

/**
 * Wen `wer` in diesem Takt angreift oder ansteuert.
 *
 * Fuer alle ausser einem Meuchler unter `'fernkaempfer'` ist das `sucheZiel`
 * ohne Einschraenkung — also im Standard fuer ausnahmslos jeden. Unter dem
 * Schalter sucht ein Meuchler zuerst den naechsten Fernkaempfer, mit derselben
 * Gleichstandsregel (Abstand, dann Rang) und damit ebenso wiederholbar; steht
 * keiner mehr, faellt er auf den Naechsten zurueck. Null gibt es nur, wenn die
 * Gegenseite ausgeloescht ist — daran haengt der Abbruch in der Zugschleife.
 */
function waehleZiel(wer: Streiter, alle: readonly Streiter[], regler: Kampfregler): Streiter | null {
  if (wer.rolle === 'meuchler' && regler.meuchlerZielwahl === 'fernkaempfer') {
    const fern = sucheZiel(wer, alle, (anderer) => FERNKAEMPFER_ROLLEN.has(anderer.rolle));
    if (fern) return fern;
  }
  return sucheZiel(wer, alle);
}

/**
 * Der verwundete Verbuendete in Reichweite, der dem Tod am naechsten ist —
 * oder null.
 *
 * DER ANTEIL ENTSCHEIDET, nicht das fehlende Leben. Wer nach dem groessten
 * Loch heilt, versorgt immer den zaehsten Koerper: Ein Wurzelriese mit 1150
 * Leben hat bei halber Fuellung 575 fehlend, ein Funkenlehrling mit 470 kann
 * gar nicht so viel verlieren — der Lehrling stuerbe mit 30 Leben daneben,
 * waehrend der Riese aufgefuellt wird. Der Anteil misst dagegen, wen der
 * naechste Treffer umbringt, und das ist die Frage, auf die eine Heilung
 * antwortet.
 *
 * Verglichen wird mit Kreuzmultiplikation statt mit einer Division, aus
 * demselben Grund wie in `entscheideNachZeit`: Zwei gleiche Anteile koennen
 * als Gleitkommazahl um ein Bit auseinanderliegen, und dann haengt das
 * Heilziel an einem Rundungsrest. Bei Gleichstand gewinnt der niedrigere
 * Rang — dieselbe feste Ordnung wie bei der Zielwahl.
 *
 * SICH SELBST HEILT EIN BEISTAND NICHT, und das ist die wichtigste Zeile hier.
 * Zum einen ist es die Rolle: Ein Beistand steht anderen bei. Zum anderen
 * endet der Kampf sonst womoeglich nie — ein einzeln uebrig gebliebener
 * Heiler, dessen Heilkraft ueber dem eingehenden Schaden liegt, koennte sich
 * bis `HOECHSTDAUER_MS` selbst am Leben halten, ohne dem Gegner je etwas
 * anzutun. So faellt er auf den Angriff zurueck, sobald niemand mehr da ist,
 * dem er helfen kann, und der Kampf geht zu Ende.
 *
 * Ein Ziel mit vollem Leben kommt nicht in Frage: Sonst waere die Handlung
 * eine Heilung um 0, und der Beistand haette einen Takt lang nichts getan,
 * statt anzugreifen.
 */
function sucheWunde(wer: Streiter, alle: readonly Streiter[]): Streiter | null {
  let bestes: Streiter | null = null;
  for (const anderer of alle) {
    if (anderer.id === wer.id) continue;
    if (anderer.seite !== wer.seite || anderer.leben <= 0) continue;
    if (anderer.leben >= anderer.hoechstesLeben) continue;
    if (arenaAbstand(wer.platz, anderer.platz) > wer.werte.reichweite) continue;
    if (bestes === null) {
      bestes = anderer;
      continue;
    }
    const links = anderer.leben * bestes.hoechstesLeben;
    const rechts = bestes.leben * anderer.hoechstesLeben;
    if (links < rechts || (links === rechts && anderer.rang < bestes.rang)) bestes = anderer;
  }
  return bestes;
}

/**
 * Wie viele Schritte jedes freie Feld von einem Feld in Reichweite des Ziels
 * entfernt ist — gezaehlt nur ueber freie Felder.
 *
 * Eine Breitensuche ruckwaerts: Sie beginnt bei allen freien Feldern, von
 * denen aus `wer` das Ziel treffen koennte, und laeuft von dort ueber freie
 * Felder nach aussen. Das eigene Feld von `wer` zaehlt als frei — er steht ja
 * nur sich selbst im Weg. Was in der Karte fehlt, ist von keinem Treffplatz
 * aus zu erreichen.
 *
 * Die Reihenfolge der Nachbarn spielt hier keine Rolle: Die Karte ist eine
 * Menge von Abstaenden, und die sind unter der Spiegelung von selbst gleich.
 */
function wegkarte(
  wer: Streiter,
  zielPlatz: number,
  belegt: ReadonlyMap<number, number>,
): Map<number, number> {
  const frei = (platz: number) => platz === wer.platz || !belegt.has(platz);
  const karte = new Map<number, number>();
  let rand: number[] = [];
  for (let platz = 0; platz < ARENA_FELDER; platz++) {
    if (!frei(platz) || arenaAbstand(platz, zielPlatz) > wer.werte.reichweite) continue;
    karte.set(platz, 0);
    rand.push(platz);
  }
  for (let tiefe = 1; rand.length > 0; tiefe++) {
    const naechster: number[] = [];
    for (const platz of rand) {
      for (const nachbar of arenaNachbarn(platz)) {
        if (karte.has(nachbar) || !frei(nachbar)) continue;
        karte.set(nachbar, tiefe);
        naechster.push(nachbar);
      }
    }
    rand = naechster;
  }
  return karte;
}

/**
 * Das freie Nachbarfeld, das auf dem kuerzesten freien Weg zum Ziel liegt —
 * oder null, wenn es keinen solchen Weg gibt.
 *
 * SEIT DEM 03.12.2026 EIN WEG UND NICHT MEHR DER GERADE SCHRITT. Vorher ging
 * eine Einheit nur auf ein Feld, das nach Luftlinie STRIKT naeher am Ziel lag.
 * Stand ein eigener Nahkaempfer davor, gab es so ein Feld nicht, und der
 * zweite blieb stehen, bis der vordere fiel — Robin hat es in der ersten Runde
 * gesehen (Schildpinguin vorn, Laternengeist dahinter, der Laternengeist
 * 33,7 s untaetig). In 500 Bot-Partien stand in 62 % der Kaempfe mindestens
 * eine Einheit drei Sekunden und laenger so herum, obwohl ein freier Weg um
 * den Vordermann herum bestand.
 *
 * KEIN KREISLAUFEN, aus demselben Grund wie frueher das "strikt": Der Schritt
 * geht immer auf ein Feld, dessen Wegabstand um eins KLEINER ist als der
 * eigene. Solange sich niemand bewegt, kommt die Einheit also mit jedem
 * Schritt an, und zwei Einheiten koennen nicht um ein Feld herum tanzen. Wer
 * gar keinen Weg hat, bleibt stehen (die Hoechstdauer faengt den Rest ab).
 *
 * Bei mehreren gleich kurzen Wegen gewinnt das Feld, das nach Luftlinie
 * naeher am Ziel liegt, dann das erste in der Ordnung von
 * `arenaNachbarnFuer`. Ohne Hindernis ist das genau der alte gerade Schritt —
 * der Anmarsch auf offenem Feld sieht aus wie vorher.
 *
 * DIE SEITE GEHOERT IN DIESE ZEILE, sonst waere der Kampf nicht
 * spiegelaequivariant: Die Nachbarordnung des odd-r-Rasters haengt an der
 * Paritaet der Reihe, und die Punktspiegelung, mit der Seite 1 in die Arena
 * kommt, wechselt sie. Mit `arenaNachbarn` (ohne Seite) wich die eine
 * Haelfte deshalb in eine andere Richtung aus als die andere, und 498 von
 * 500 getauschten Aufstellungen liefen auseinander. Die ganze Begruendung
 * steht bei `arenaNachbarnFuer`.
 */
function schrittZiel(
  wer: Streiter,
  zielPlatz: number,
  belegt: ReadonlyMap<number, number>,
): number | null {
  const karte = wegkarte(wer, zielPlatz, belegt);
  const eigener = karte.get(wer.platz);
  if (eigener === undefined) return null;
  let bestes: number | null = null;
  let besteLuftlinie = Infinity;
  for (const platz of arenaNachbarnFuer(wer.platz, wer.seite)) {
    if (belegt.has(platz) || karte.get(platz) !== eigener - 1) continue;
    const d = arenaAbstand(platz, zielPlatz);
    if (d < besteLuftlinie) {
      bestes = platz;
      besteLuftlinie = d;
    }
  }
  return bestes;
}

/**
 * Der Gegner, den `wer` auf dem kuerzesten freien Weg erreicht, samt erstem
 * Schritt — oder null. Gebraucht, wenn das gewaehlte Ziel rundum zugestellt
 * ist: Dann soll die Einheit nicht neben dem Gedraenge warten, sondern den
 * naechsten Gegner angehen, an den sie herankommt.
 *
 * Gleichstand: kuerzerer Weg, dann niedrigerer Rang — dieselbe feste Ordnung
 * wie bei der Zielwahl.
 */
function ausweichZiel(
  wer: Streiter,
  alle: readonly Streiter[],
  ausser: Streiter,
  belegt: ReadonlyMap<number, number>,
): { ziel: Streiter; nach: number } | null {
  const feindSeite = gegenseite(wer.seite);
  let bestes: { ziel: Streiter; nach: number } | null = null;
  let besterWeg = Infinity;
  for (const anderer of alle) {
    if (anderer === ausser || anderer.seite !== feindSeite || anderer.leben <= 0) continue;
    const weg = wegkarte(wer, anderer.platz, belegt).get(wer.platz);
    if (weg === undefined) continue;
    if (weg < besterWeg || (weg === besterWeg && bestes !== null && anderer.rang < bestes.ziel.rang)) {
      const nach = schrittZiel(wer, anderer.platz, belegt);
      if (nach === null) continue;
      bestes = { ziel: anderer, nach };
      besterWeg = weg;
    }
  }
  return bestes;
}

// ---------------------------------------------------------------------------
// Das Ende
// ---------------------------------------------------------------------------

function lebende(alle: readonly Streiter[], seite: Seite): Streiter[] {
  return alle.filter((s) => s.seite === seite && s.leben > 0);
}

/**
 * Wer gewinnt, wenn die Zeit ablaeuft?
 *
 * DIE ENTSCHEIDUNG, mit Begruendung — die Aufgabe verlangt sie ausdruecklich:
 *
 * 1. Der HOEHERE ANTEIL am eigenen Gesamtleben gewinnt. Nicht die absolute
 *    Lebenssumme: Ein Brett aus teuren Einheiten hat von Haus aus mehr Leben
 *    und wuerde jedes Zeitpatt gewinnen, ohne im Kampf irgendetwas geleistet
 *    zu haben. Der Anteil misst dagegen, wer den anderen naeher an den Tod
 *    gedrueckt hat — und das ist die einzige Leistung, die in einem Kampf
 *    ohne Sieger ueberhaupt messbar ist.
 * 2. Bei gleichem Anteil zaehlt, wer mehr Einheiten stehen hat. Das ist der
 *    Massstab, mit dem der Schaden am Verlierer ohnehin gerechnet wird.
 * 3. Sonst ist es UNENTSCHIEDEN, und dann nimmt niemand Schaden. Ein
 *    Muenzwurf aus der Saat waere hier moeglich und trotzdem falsch: Der
 *    Spieler saehe zwei identische Kaempfe und einmal Schaden, einmal nicht.
 *
 * Gerechnet wird mit Kreuzmultiplikation statt mit einer Division, damit der
 * Vergleich exakt bleibt. Zwei Anteile als Gleitkommazahl koennen bei
 * gleichem Verhaeltnis um ein Bit auseinanderliegen — und dann faellt ein
 * Unentschieden zufaellig auf eine Seite.
 */
function entscheideNachZeit(alle: readonly Streiter[]): Seite | null {
  const werte = SEITEN.map((seite) => {
    const stehende = lebende(alle, seite);
    return {
      seite,
      leben: stehende.reduce((s, k) => s + k.leben, 0),
      gesamt: alle.filter((k) => k.seite === seite).reduce((s, k) => s + k.hoechstesLeben, 0),
      koepfe: stehende.length,
    };
  });
  const a = werte[0]!;
  const b = werte[1]!;

  const linkeSeite = a.leben * b.gesamt;
  const rechteSeite = b.leben * a.gesamt;
  if (linkeSeite !== rechteSeite) return linkeSeite > rechteSeite ? a.seite : b.seite;
  if (a.koepfe !== b.koepfe) return a.koepfe > b.koepfe ? a.seite : b.seite;
  return null;
}

// ---------------------------------------------------------------------------
// Die Simulation
// ---------------------------------------------------------------------------

/**
 * Rechnet einen ganzen Kampf durch.
 *
 * `bretter[0]` kaempft gegen `bretter[1]`; welcher Spieler auf welcher Seite
 * steht, entscheidet die Partie, nicht diese Datei. Uebergeben wird jeweils
 * `heer.brett` — nur das Brett, die Bank bleibt aussen vor.
 *
 * WOFUER DIE SAAT GEBRAUCHT WIRD: fuer genau eine Frage — wer innerhalb eines
 * Taktes zuerst handelt. Alles andere am Kampf ist fest gerechnet, und das
 * soll auch so bleiben: Ein Wuerfel auf jeden einzelnen Treffer waere fuer
 * den Zuschauer nicht mehr nachvollziehbar. Der Erstzieher ist aber keine
 * Kleinigkeit, sondern der einzige systematische Vorteil im ganzen Modell:
 * Bei zwei gleichen Brettern gewinnt zwangslaeufig, wer zuerst schlaegt.
 * Waere das immer Seite 0, haette in jedem Spiegelkampf derselbe Sitz recht —
 * ein Vorteil, den niemand erspielt hat. Die Saat verteilt ihn.
 *
 * Gleiche Saat plus gleiche Bretter ergibt denselben Ablauf, Ereignis fuer
 * Ereignis (siehe test/kampf.test.ts).
 */
export function simuliereKampf(
  bretter: readonly [Brettseite, Brettseite],
  saat: Saat,
  regler: Kampfregler = STANDARD_REGLER,
): Kampfbericht {
  const alsText = String(saat);
  const schritt = schrittdauer(regler);
  const zufall = baueZufall(alsText);
  const erstZieher: Seite = zufall() < 0.5 ? 0 : 1;

  const alle = baueStreiter(bretter);
  const reihenfolge = vergibRaenge(alle, erstZieher);
  const start = alle.map(standVon);

  // Wer steht wo. Der Wert ist die Kennung und nicht nur ein Haken: Beim
  // Nachsehen, warum eine Einheit nicht vorankommt, will man wissen, WER ihr
  // im Weg steht.
  const belegt = new Map<number, number>();
  for (const s of alle) belegt.set(s.platz, s.id);

  const ereignisse: Ereignis[] = [];
  let jetzt = 0;
  let grund: Endgrund = 'ausgeloescht';

  /**
   * Eine Spielsekunde in Kampfmillisekunden, auf ganze Takte gerundet. Die
   * Dauern der Faehigkeiten und Effekte stehen in Spielsekunden
   * (faehigkeiten.ts); mit dem Zeitraffer laeuft alles schneller, also auch
   * sie — sonst hielte ein Schildwall bei doppeltem Tempo doppelt so viele
   * Angriffe aus.
   */
  const dauer = (sek: number): number =>
    Math.max(regler.taktMs, Math.round((sek * 1000) / regler.zeitraffer / regler.taktMs) * regler.taktMs);
  const sekunde = dauer(1);

  /** Der Untote, der wiederkehrt, kehrt je Seite einmal wieder. */
  const wiederkehrGenutzt: [boolean, boolean] = [false, false];

  const lebt = (s: Streiter): boolean => s.leben > 0;
  const manaMax = (s: Streiter): number => (s.faehigkeit?.art === 'aktiv' ? s.faehigkeit.mana : 0);
  const ladeMana = (s: Streiter, menge: number): void => {
    const max = manaMax(s);
    if (max > 0 && lebt(s)) s.mana = Math.min(max, s.mana + menge);
  };

  /** Ruestung samt Schildwall, gedeckelt wie im Katalog. */
  const ruestungVon = (s: Streiter): number =>
    Math.min(RUESTUNG_HOECHSTWERT, s.werte.ruestung + (jetzt < s.ruestungPlusBis ? s.ruestungPlus : 0));

  /** Angriff samt Kampfgeist (Krieger unter halbem Leben). */
  const angriffVon = (s: Streiter): number =>
    s.kampfgeistAn ? Math.round((s.werte.angriff * (100 + s.kampfgeistProzent)) / 100) : s.werte.angriff;

  /** Wartezeit bis zum naechsten Angriff, verlangsamt, wenn Frost wirkt. */
  const wartezeit = (s: Streiter, grundMs: number): number => {
    if (jetzt >= s.langsamBis || s.langsamProzent <= 0) return grundMs;
    const roh = Math.round((grundMs * 100) / (100 - s.langsamProzent));
    return Math.ceil(roh / regler.taktMs) * regler.taktMs;
  };

  const zustand = (s: Streiter, z: Zustand, bisMs: number | null, menge?: number): void => {
    ereignisse.push(
      menge === undefined
        ? { art: 'zustand', zeitMs: jetzt, wer: s.id, zustand: z, bisMs }
        : { art: 'zustand', zeitMs: jetzt, wer: s.id, zustand: z, bisMs, menge },
    );
  };

  /**
   * Fuegt einem Ziel Schaden zu, der schon nach Ruestung gerechnet ist — mit
   * allem, was daran haengt: Panzer, Schild, Mana, Kampfgeist, Wiederkehr, Tod.
   * EINE Stelle fuer alle Quellen (Hieb, Faehigkeit, Brand), damit kein Weg
   * einen Schild oder eine Wiederkehr vergisst.
   */
  const verletze = (
    quelle: Streiter,
    ziel: Streiter,
    roh: number,
    art: 'hieb' | 'faehigkeit' | 'brand',
  ): void => {
    let schaden = jetzt < ziel.panzerBis ? Math.max(1, Math.round(roh / 2)) : roh;
    let abgefangen = 0;
    if (ziel.schild > 0) {
      abgefangen = Math.min(ziel.schild, schaden);
      ziel.schild -= abgefangen;
      schaden -= abgefangen;
    }
    ziel.leben = Math.max(0, ziel.leben - schaden);
    if (art !== 'brand') ladeMana(ziel, MANA_JE_TREFFER);
    const treffer: Ereignis = {
      art: 'treffer',
      zeitMs: jetzt,
      wer: quelle.id,
      ziel: ziel.id,
      schaden,
      lebenDanach: ziel.leben,
      manaWer: quelle.mana,
      manaZiel: ziel.mana,
      schildDanach: ziel.schild,
      ...(art === 'hieb' ? {} : { quelle: art }),
      ...(abgefangen > 0 ? { abgefangen } : {}),
    };
    ereignisse.push(treffer);
    if (ziel.leben === 0) {
      if (ziel.wiederkehrProzent > 0 && !wiederkehrGenutzt[ziel.seite]) {
        wiederkehrGenutzt[ziel.seite] = true;
        ziel.leben = Math.max(1, Math.round((ziel.hoechstesLeben * ziel.wiederkehrProzent) / 100));
        ereignisse.push({ art: 'wiederkehr', zeitMs: jetzt, wer: ziel.id, lebenDanach: ziel.leben });
        /*
         * Brand und Betaeubung enden mit dem Tod. Seit dem 03.12.2026 sagt
         * das auch ein Ereignis (`bisMs` = jetzt) — vorher wurden sie nur
         * still zurueckgesetzt, und die Anzeige zeigte den Zurueckgekehrten
         * weiter betaeubt, waehrend er schon wieder zuschlug.
         */
        if (ziel.brandBis >= ziel.brandNaechster && ziel.brandBis > 0) zustand(ziel, 'brand', jetzt);
        if (ziel.betaeubtBis > jetzt) zustand(ziel, 'betaeubt', jetzt);
        ziel.brandBis = 0;
        ziel.betaeubtBis = 0;
        pruefeKampfgeist(ziel);
        return;
      }
      belegt.delete(ziel.platz);
      ereignisse.push({ art: 'tod', zeitMs: jetzt, wer: ziel.id });
      return;
    }
    pruefeKampfgeist(ziel);
  };

  /**
   * Kampfgeist (Marke Krieger) gilt UNTER halbem Leben — in beide Richtungen.
   * Bis zum 03.12.2026 ging er nur an: Wer zurueckgeheilt wurde oder voller
   * wiederkehrte, behielt den Bonus bis zum Kampfende, obwohl der Text
   * „unter halbem Leben" sagt. Das Ende meldet ein Zustand mit `bisMs` =
   * jetzt, so wie die Anzeige jeden abgelaufenen Zustand liest.
   */
  function pruefeKampfgeist(s: Streiter): void {
    if (s.kampfgeistProzent <= 0 || s.leben <= 0) return;
    const unterHalb = s.leben * 2 < s.hoechstesLeben;
    if (unterHalb && !s.kampfgeistAn) {
      s.kampfgeistAn = true;
      zustand(s, 'kampfgeist', null);
    } else if (!unterHalb && s.kampfgeistAn) {
      s.kampfgeistAn = false;
      zustand(s, 'kampfgeist', jetzt);
    }
  }

  /**
   * Brand setzen (Markeneffekt Glut). Ein neuer Treffer verlaengert den Brand.
   *
   * SEIT DEM 03.12.2026 IN DREI PUNKTEN ANDERS, alle drei gemessen: Ein
   * neuer Treffer setzte den Tick-Takt jedes Mal neu (`brandNaechster =
   * jetzt + sekunde`), unter Dauerbeschuss tickte der Brand deshalb alle
   * 700–800 ms statt jede Sekunde. Und ein schwaecherer Brand ersetzte einen
   * staerkeren (Funkensalamander 9 statt Drachenkind 13 je Tick). Jetzt
   * laeuft der Takt weiter, der staerkere Brand bleibt, nur die Dauer wird
   * verlaengert. (Der dritte Punkt, der fehlende letzte Tick, steht in der
   * Zugschleife.)
   */
  const entzuende = (wer: Streiter, ziel: Streiter): void => {
    if (wer.glutProzentJeSek <= 0 || !lebt(ziel)) return;
    const jeSek = Math.max(1, Math.round((angriffVon(wer) * wer.glutProzentJeSek) / 100));
    const brennt = ziel.brandBis > 0 && ziel.brandBis >= ziel.brandNaechster;
    if (!brennt) ziel.brandNaechster = jetzt + sekunde;
    if (!brennt || jeSek >= ziel.brandJeSek) {
      ziel.brandJeSek = jeSek;
      ziel.brandQuelle = wer.id;
    }
    ziel.brandBis = Math.max(ziel.brandBis, jetzt + dauer(wer.glutSek));
    zustand(ziel, 'brand', ziel.brandBis);
  };

  /**
   * Ein gewoehnlicher Hieb, mit den passiven Faehigkeiten und dem Brand.
   * Eine Funktion, weil ihn seit `meuchlerZielwahl` zwei Stellen austeilen —
   * zwei Abschriften liefen beim ersten geaenderten Ereignisfeld auseinander.
   */
  const schlage = (wer: Streiter, ziel: Streiter): void => {
    let faktor = 1;
    if (wer.faehigkeit?.id === 'jederVierte') {
      wer.schuesse += 1;
      if (wer.schuesse % 4 === 0) faktor *= WIRKUNG.jederVierteFaktor;
    }
    if (wer.ersterTrefferOffen) {
      wer.ersterTrefferOffen = false;
      faktor *= WIRKUNG.ersterTrefferFaktor;
    }
    wer.angriffFreiAb = jetzt + wartezeit(wer, angriffstakt(wer.werte.tempo, regler));
    ladeMana(wer, MANA_JE_ANGRIFF);
    verletze(wer, ziel, schadenNach(Math.round(angriffVon(wer) * faktor), ruestungVon(ziel)), 'hieb');
    entzuende(wer, ziel);
  };

  /** Schaden aus einer Faehigkeit: Faktor auf den Angriff, dann Ruestung. */
  const trifft = (wer: Streiter, ziel: Streiter, faktor: number): void => {
    if (!lebt(ziel)) return;
    verletze(wer, ziel, schadenNach(Math.round(angriffVon(wer) * faktor), ruestungVon(ziel)), 'faehigkeit');
  };

  const heile = (wer: Streiter, ziel: Streiter, roh: number, quelle?: 'faehigkeit' | 'wachstum'): void => {
    if (!lebt(ziel) || ziel.leben >= ziel.hoechstesLeben) return;
    const menge = Math.min(Math.max(1, roh), ziel.hoechstesLeben - ziel.leben);
    ziel.leben += menge;
    pruefeKampfgeist(ziel);
    ereignisse.push({
      art: 'heilung',
      zeitMs: jetzt,
      wer: wer.id,
      ziel: ziel.id,
      menge,
      lebenDanach: ziel.leben,
      manaWer: wer.mana,
      ...(quelle ? { quelle } : {}),
    });
  };

  // --- Wen Faehigkeiten treffen ------------------------------------------------
  //
  // ALLE AUSWAHLEN GEHEN UEBER ABSTAND UND RANG, wie die Zielwahl. Damit bleibt
  // der Kampf spiegelaequivariant (siehe arena.ts): Tauscht man die Seiten und
  // den Erstzieher, waehlt jede Faehigkeit dasselbe Ziel auf der anderen Seite.

  const feinde = (wer: Streiter): Streiter[] =>
    alle.filter((s) => s.seite !== wer.seite && lebt(s)).sort((a, b) => a.rang - b.rang);
  const freunde = (wer: Streiter): Streiter[] =>
    alle.filter((s) => s.seite === wer.seite && lebt(s)).sort((a, b) => a.rang - b.rang);
  const abstand = (a: Streiter, b: Streiter): number => arenaAbstand(a.platz, b.platz);
  /** Das kleinste Element nach `wert`, bei Gleichstand das mit niedrigerem Rang. */
  const kleinstes = (liste: readonly Streiter[], wert: (s: Streiter) => number): Streiter | null => {
    let bestes: Streiter | null = null;
    let besterWert = Infinity;
    for (const s of liste) {
      const w = wert(s);
      if (w < besterWert) {
        bestes = s;
        besterWert = w;
      }
    }
    return bestes;
  };

  /** Springt auf das freie Nachbarfeld eines Gegners. False, wenn keins frei ist. */
  const springe = (wer: Streiter, zu: Streiter): boolean => {
    const ziel = arenaNachbarnFuer(zu.platz, wer.seite).find((p) => !belegt.has(p));
    if (ziel === undefined) return false;
    const von = wer.platz;
    belegt.delete(von);
    belegt.set(ziel, wer.id);
    wer.platz = ziel;
    ereignisse.push({ art: 'sprung', zeitMs: jetzt, wer: wer.id, von, nach: ziel });
    return true;
  };

  /** Der hinterste Gegner: am weitesten weg, bei Gleichstand der niedrigere Rang. */
  /*
   * „Hinterster" heisst seit dem 03.12.2026: am tiefsten in der Haelfte des
   * Gegners, von der eigenen Seite aus gesehen (`tiefe`), bei Gleichstand der
   * Weitere. Vorher war es nur der am weitesten Entfernte — fuer den
   * Hinterhalt vor dem Kampf dasselbe, fuer den Schattensprung mitten im
   * Kampf nicht: Stand die Waschbaerklinge schon hinten, war der Weiteste die
   * Front, und sie sprang zurueck (gemessen: 600 von 1168 Spruengen).
   */
  const tiefe = (wer: Streiter, s: Streiter): number => {
    const reihe = Math.floor(s.platz / ARENA_SPALTEN);
    return wer.seite === 0 ? -reihe : reihe;
  };
  const hinterster = (wer: Streiter): Streiter | null =>
    kleinstes(feinde(wer), (s) => -tiefe(wer, s) * 100 - abstand(wer, s));

  /**
   * Wirkt die aktive Faehigkeit, wenn sie gerade etwas bewirken kann.
   * False heisst: nicht gewirkt, das Mana bleibt voll, die Einheit handelt
   * normal weiter. So verpufft keine Faehigkeit ins Leere (ein Heiler ohne
   * Verwundete, ein Speer ohne Ziel in Reichweite).
   */
  const wirke = (wer: Streiter, ziel: Streiter): boolean => {
    const f = wer.faehigkeit;
    if (!f || f.art !== 'aktiv') return false;
    const inReichweite = abstand(wer, ziel) <= wer.werte.reichweite;
    const melde = (ziele: readonly Streiter[]): void => {
      ereignisse.push({
        art: 'faehigkeit',
        zeitMs: jetzt,
        wer: wer.id,
        faehigkeit: f.id,
        ziele: ziele.map((s) => s.id),
      });
      // Das Mana leert sich MIT dem Wirken, nicht danach: Die Treffer der
      // Faehigkeit melden sonst noch einen vollen Balken.
      wer.mana = 0;
    };
    switch (f.id) {
      case 'schildwall': {
        if (!inReichweite) return false;
        melde([wer]);
        wer.ruestungPlus = WIRKUNG.schildwallRuestung;
        wer.ruestungPlusBis = jetzt + dauer(WIRKUNG.schildwallSek);
        zustand(wer, 'schildwall', wer.ruestungPlusBis);
        return true;
      }
      case 'panzer': {
        if (!inReichweite) return false;
        melde([wer]);
        wer.panzerBis = jetzt + dauer(WIRKUNG.panzerSek);
        zustand(wer, 'panzer', wer.panzerBis);
        return true;
      }
      case 'kopfnuss': {
        if (!inReichweite) return false;
        melde([ziel]);
        trifft(wer, ziel, 1);
        if (lebt(ziel)) {
          ziel.betaeubtBis = Math.max(ziel.betaeubtBis, jetzt + dauer(WIRKUNG.kopfnussBetaeubungSek));
          zustand(ziel, 'betaeubt', ziel.betaeubtBis);
        }
        return true;
      }
      case 'funkenwurf': {
        if (!inReichweite) return false;
        const nachbar = kleinstes(
          feinde(wer).filter((s) => s !== ziel && abstand(s, ziel) === 1),
          () => 0,
        );
        melde(nachbar ? [ziel, nachbar] : [ziel]);
        trifft(wer, ziel, WIRKUNG.funkenwurfZiel);
        if (nachbar) trifft(wer, nachbar, WIRKUNG.funkenwurfNachbar);
        return true;
      }
      case 'kraeuterwolke': {
        // Wie beim Heilen der Rolle: Mit Faktor 0 (Vergleichslauf ohne
        // Heilung) heilt auch keine Faehigkeit — sonst bliebe ein Rest.
        if (regler.heilungFaktor <= 0) return false;
        const verwundet = freunde(wer).filter(
          // In Reichweite und nicht nur nebenan (seit dem 03.12.2026): Der
          // Igelheiler bleibt mit Reichweite 2 auf Abstand stehen, und mit
          // „nur Nachbarn" lag sein voller Balken in 69 von 233 Kaempfen brach.
          (s) => s !== wer && abstand(wer, s) <= wer.werte.reichweite && s.leben < s.hoechstesLeben,
        );
        if (verwundet.length === 0) return false;
        melde(verwundet);
        const menge = heilkraft(wer.werte.angriff, regler.heilungFaktor * WIRKUNG.kraeuterwolkeHeilung);
        for (const s of verwundet) heile(wer, s, menge, 'faehigkeit');
        return true;
      }
      case 'speerstoss': {
        if (!inReichweite) return false;
        const d = abstand(wer, ziel);
        const dahinter = kleinstes(
          feinde(wer).filter((s) => s !== ziel && abstand(s, ziel) === 1 && abstand(wer, s) === d + 1),
          () => 0,
        );
        melde(dahinter ? [ziel, dahinter] : [ziel]);
        trifft(wer, ziel, WIRKUNG.speerstossZiel);
        if (dahinter) trifft(wer, dahinter, WIRKUNG.speerstossDahinter);
        return true;
      }
      case 'axtwirbel':
      case 'stampfer': {
        const ringsum = feinde(wer).filter((s) => abstand(wer, s) === 1);
        if (ringsum.length === 0) return false;
        melde(ringsum);
        for (const s of ringsum) {
          trifft(wer, s, f.id === 'axtwirbel' ? WIRKUNG.axtwirbel : WIRKUNG.stampferSchaden);
          if (f.id === 'stampfer' && lebt(s)) {
            s.betaeubtBis = Math.max(s.betaeubtBis, jetzt + dauer(WIRKUNG.stampferBetaeubungSek));
            zustand(s, 'betaeubt', s.betaeubtBis);
          }
        }
        return true;
      }
      case 'doppelpfeil': {
        if (!inReichweite) return false;
        const zweiter = kleinstes(
          feinde(wer).filter((s) => s !== ziel && abstand(wer, s) <= wer.werte.reichweite),
          (s) => abstand(wer, s),
        );
        melde(zweiter ? [ziel, zweiter] : [ziel]);
        trifft(wer, ziel, WIRKUNG.doppelpfeil);
        // Steht nur einer in Reichweite, bekommt er beide Pfeile — mit einem
        // war die Faehigkeit schwaecher als ein gewoehnlicher Schuss (0,8).
        trifft(wer, zweiter ?? ziel, WIRKUNG.doppelpfeil);
        return true;
      }
      case 'zielschuss': {
        const schwaechster = kleinstes(feinde(wer), (s) => s.leben);
        if (!schwaechster) return false;
        melde([schwaechster]);
        trifft(wer, schwaechster, WIRKUNG.zielschuss);
        return true;
      }
      case 'frostring': {
        if (!inReichweite) return false;
        const ring = feinde(wer).filter((s) => abstand(s, ziel) <= 1);
        melde(ring);
        trifft(wer, ziel, WIRKUNG.frostringZiel);
        for (const s of ring) {
          if (!lebt(s)) continue;
          s.langsamProzent = WIRKUNG.frostringLangsamProzent;
          s.langsamBis = jetzt + dauer(WIRKUNG.frostringSek);
          zustand(s, 'langsam', s.langsamBis);
        }
        return true;
      }
      case 'schattensprung': {
        // Steht kein Gegner tiefer als sie selbst, ist sie schon hinten: kein
        // Sprung zurueck zur Front, sie trifft das Ziel vor sich.
        const tiefster = hinterster(wer);
        const opfer = tiefster && tiefe(wer, tiefster) > tiefe(wer, wer) ? tiefster : inReichweite ? ziel : null;
        if (!opfer) return false;
        if (abstand(wer, opfer) > 1 && !springe(wer, opfer)) return false;
        melde([opfer]);
        trifft(wer, opfer, WIRKUNG.schattensprung);
        return true;
      }
      case 'runenschild': {
        const schwaechster = kleinstes(freunde(wer), (s) => s.leben / s.hoechstesLeben);
        if (!schwaechster) return false;
        melde([schwaechster]);
        const menge = Math.round((schwaechster.hoechstesLeben * WIRKUNG.runenschildLebenProzent) / 100);
        schwaechster.schild += menge;
        zustand(schwaechster, 'schild', null, menge);
        return true;
      }
      case 'feuerstrahl': {
        /*
         * Durch das Ziel hindurch bis zur Reichweite (seit dem 03.12.2026).
         * Vorher zaehlten nur Gegner ZWISCHEN Drachenkind und Ziel — das Ziel
         * ist aber immer der naechste Gegner, also stand nie jemand
         * dazwischen: 710 von 710 Feuerstrahlen trafen genau einen.
         */
        if (!inReichweite) return false;
        const felder = new Set(arenaLinie(wer.platz, ziel.platz, wer.werte.reichweite, wer.seite));
        const linie = feinde(wer).filter((s) => s === ziel || felder.has(s.platz));
        melde(linie);
        for (const s of linie) trifft(wer, s, WIRKUNG.feuerstrahl);
        return true;
      }
      case 'kettenblitz': {
        if (!inReichweite) return false;
        const kette: Streiter[] = [ziel];
        while (kette.length < WIRKUNG.kettenblitz.length) {
          const letzter = kette[kette.length - 1]!;
          const naechster = kleinstes(
            feinde(wer).filter((s) => !kette.includes(s) && abstand(s, letzter) <= 2),
            (s) => abstand(s, letzter),
          );
          if (!naechster) break;
          kette.push(naechster);
        }
        melde(kette);
        kette.forEach((s, i) => trifft(wer, s, WIRKUNG.kettenblitz[i]!));
        return true;
      }
      case 'seelenraub': {
        if (!inReichweite) return false;
        melde([ziel]);
        // Gezaehlt am Treffer und nicht am Leben danach: Kehrt ein Untoter
        // im selben Hieb wieder, steht er wieder mit Leben da, und die Rechnung
        // „vorher minus nachher" ergab null geraubtes Leben.
        const vorher = ziel.leben;
        const ab = ereignisse.length;
        trifft(wer, ziel, WIRKUNG.seelenraub);
        const hieb = ereignisse.slice(ab).find((e) => e.art === 'treffer' && e.ziel === ziel.id);
        const geraubt = hieb && hieb.art === 'treffer' ? Math.min(vorher, hieb.schaden) : 0;
        heile(wer, wer, Math.round(geraubt * WIRKUNG.seelenraubHeilAnteil), 'faehigkeit');
        return true;
      }
      case 'klingentanz': {
        if (!inReichweite) return false;
        const ringsum = feinde(wer).filter((s) => s !== ziel && abstand(wer, s) === 1);
        melde([ziel, ...ringsum]);
        for (let i = 0; i < WIRKUNG.klingentanzHiebe; i++) trifft(wer, ziel, WIRKUNG.klingentanzHieb);
        for (const s of ringsum) trifft(wer, s, WIRKUNG.klingentanzHieb);
        return true;
      }
      case 'lichtsegen': {
        // Wie beim Heilen der Rolle: Mit Faktor 0 (Vergleichslauf ohne
        // Heilung) heilt auch keine Faehigkeit — sonst bliebe ein Rest.
        if (regler.heilungFaktor <= 0) return false;
        // Anders als das Heilen der Rolle schliesst der Segen die Wirkerin ein:
        // Er kostet volles Mana, kann sie also nicht endlos am Leben halten
        // (der Grund, warum ein Beistand sich sonst nicht heilt).
        const verwundet = freunde(wer).filter((s) => s.leben < s.hoechstesLeben);
        if (verwundet.length === 0) return false;
        melde(verwundet);
        const menge = heilkraft(wer.werte.angriff, regler.heilungFaktor * WIRKUNG.lichtsegenHeilung);
        for (const s of verwundet) heile(wer, s, menge, 'faehigkeit');
        return true;
      }
      case 'jederVierte':
      case 'ersterTreffer':
        return false;
    }
  };

  // --- Hinterhalt: Meuchler springen vor dem ersten Takt ----------------------
  for (const wer of reihenfolge) {
    // Nur Nahkaempfer springen. Ein Armbrustschuetze mit der Marke Meuchler
    // (Nachtpfeil) landete sonst mitten unter den Gegnern: gemessen fiel er
    // damit im Turnier von 71 % auf 0 % (27.11.2026).
    if (!wer.hinterhalt || wer.werte.reichweite > 1) continue;
    const opfer = hinterster(wer);
    if (opfer) springe(wer, opfer);
  }
  // Schilde aus dem Markeneffekt der Waechter als Zustand melden, damit die
  // Anzeige sie von Beginn an zeichnet.
  for (const wer of reihenfolge) {
    if (wer.schild > 0) zustand(wer, 'schild', null, wer.schild);
    if (wer.wachstumProzentJeSek > 0) wer.wachstumNaechster = sekunde;
  }

  for (;;) {
    // Erst pruefen, dann handeln: Ein bereits entschiedener Kampf soll nicht
    // noch einen Takt lang Ereignisse erzeugen, in denen Ueberlebende auf
    // niemanden mehr einschlagen.
    if (lebende(alle, 0).length === 0 || lebende(alle, 1).length === 0) {
      grund = 'ausgeloescht';
      break;
    }
    if (jetzt >= regler.hoechstdauerMs) {
      grund = 'zeit';
      break;
    }

    // Laufende Effekte zuerst, in Zugreihenfolge: Brand und Wachstum.
    for (const s of reihenfolge) {
      if (!lebt(s)) continue;
      // `>=` und nicht `>`: Ein Brand ueber drei Sekunden tickt dreimal, auch
      // im Takt, in dem er endet (bis zum 03.12.2026 fiel der letzte weg).
      if (s.brandBis > 0 && s.brandBis >= s.brandNaechster && jetzt >= s.brandNaechster) {
        // Der Brand steht auf dem Brennenden selbst (`wer` = Ziel): Der Drache,
        // der ihn gelegt hat, ist womoeglich schon gefallen, und ein Toter, der
        // noch Treffer austeilt, waere fuer die Anzeige ein Widerspruch.
        verletze(s, s, s.brandJeSek, 'brand');
        s.brandNaechster += sekunde;
        if (!lebt(s)) continue;
      }
      if (s.wachstumProzentJeSek > 0 && jetzt >= s.wachstumNaechster) {
        s.wachstumNaechster += sekunde;
        heile(s, s, Math.round((s.hoechstesLeben * s.wachstumProzentJeSek) / 100), 'wachstum');
      }
    }
    if (lebende(alle, 0).length === 0 || lebende(alle, 1).length === 0) continue;

    for (const wer of reihenfolge) {
      if (wer.leben <= 0) continue; // im selben Takt schon gefallen
      if (jetzt < wer.betaeubtBis) continue; // betaeubt: tut nichts

      const ziel = waehleZiel(wer, alle, regler);
      if (!ziel) break; // Gegenseite ausgeloescht — der Rest des Taktes entfaellt

      // Volle Faehigkeit geht vor allem anderen, aber nur, wenn die Einheit
      // gerade handeln darf (dieselbe Wartezeit wie ein Angriff).
      if (
        wer.faehigkeit?.art === 'aktiv' &&
        wer.mana >= wer.faehigkeit.mana &&
        jetzt >= wer.angriffFreiAb &&
        wirke(wer, ziel)
      ) {
        wer.mana = 0;
        wer.angriffFreiAb = jetzt + wartezeit(wer, angriffstakt(wer.werte.tempo, regler));
        continue;
      }

      /*
       * Ein Beistand heilt, solange es in seiner Reichweite einen Verwundeten
       * gibt — auch dann, wenn er selbst gerade einen Gegner treffen koennte.
       * Heilen GEHT VOR schlagen, sonst waere die Wirkung auf die Faelle
       * beschraenkt, in denen der Heiler ohnehin nichts zu tun hat, und das ist
       * im Nahkampf nie.
       *
       * Nach der Zielsuche und nicht davor: Ist die Gegenseite schon
       * ausgeloescht, ist der Kampf entschieden, und dann soll niemand mehr
       * ein Ereignis erzeugen (siehe die Pruefung am Kopf der Schleife).
       *
       * Findet er niemanden, faellt er auf Angriff und Bewegung zurueck — ein
       * Beistand ist keine wehrlose Einheit, sein Angriff ist nur der
       * niedrigste seiner Stufe.
       *
       * `heilungFaktor > 0` gehoert in DIESE Bedingung und nicht nach innen:
       * `heilkraft` hat einen Boden von 1, damit ein kleiner Angriffswert
       * keine Heilung um null erzeugt. Bei einem Faktor von 0 wuerde derselbe
       * Boden dafuer sorgen, dass ein Beistand jeden Takt einen einzigen
       * Lebenspunkt verschenkt, statt anzugreifen — und dann waere der
       * Vergleichslauf mit 0 nicht der Stand VOR der Rolle, sondern ein
       * schlechterer.
       */
      if (wer.rolle === 'beistand' && regler.heilungFaktor > 0) {
        const wunde = sucheWunde(wer, alle);
        if (wunde) {
          if (jetzt < wer.angriffFreiAb) continue;
          wer.angriffFreiAb = jetzt + wartezeit(wer, angriffstakt(wer.werte.tempo, regler));
          ladeMana(wer, MANA_JE_ANGRIFF);
          heile(wer, wunde, heilkraft(wer.werte.angriff, regler.heilungFaktor));
          continue;
        }
      }

      if (arenaAbstand(wer.platz, ziel.platz) <= wer.werte.reichweite) {
        if (jetzt < wer.angriffFreiAb) continue;
        schlage(wer, ziel);
        continue;
      }

      /*
       * Der Schritt geht auf DAS GEWAEHLTE Ziel und nicht auf den Naechsten —
       * das ist der ganze Sinn von `waehleZiel`: Ein Meuchler, der einen
       * Schuetzen sucht, aber auf den naechsten Gegner zulaeuft, landet an der
       * Front und steht dort, ohne zuzuschlagen. `schrittZiel` nimmt dafuer
       * nichts Neues, es bekommt nur einen anderen Zielplatz.
       */
      if (jetzt < wer.schrittFreiAb) continue;
      let nach = schrittZiel(wer, ziel.platz, belegt);
      if (nach === null) {
        /*
         * Kein freier Weg zum Ziel. Wer dabei einen ANDEREN Gegner in
         * Reichweite hat, schlaegt den — sonst stuende ein Meuchler, dessen
         * Weg zum Schuetzen die gegnerische Wache versperrt, neben genau
         * dieser Wache und taete bis zur Hoechstdauer nichts, waehrend sie
         * auf ihn einhaut. Laeuft sein Angriff gerade noch nach, wartet er
         * daneben, statt wegzulaufen.
         *
         * IM STANDARD GREIFT DER ERSATZHIEB NIE: Dort ist `ziel` schon der
         * Naechste, und ist der ausser Reichweite, ist es jeder andere auch.
         */
        const nah = sucheZiel(wer, alle);
        if (nah && nah !== ziel && arenaAbstand(wer.platz, nah.platz) <= wer.werte.reichweite) {
          if (jetzt >= wer.angriffFreiAb) schlage(wer, nah);
          continue;
        }
        /*
         * Ist das Ziel rundum zugestellt — eigene und fremde Leute auf jedem
         * Feld, von dem aus man es treffen koennte —, geht die Einheit den
         * Gegner an, den sie erreicht (seit dem 03.12.2026; vorher wartete
         * sie neben dem Gedraenge). Erreicht sie gar keinen, bleibt sie stehen.
         */
        const ausweich = ausweichZiel(wer, alle, ziel, belegt);
        if (ausweich === null) continue;
        nach = ausweich.nach;
      }
      const von = wer.platz;
      belegt.delete(von);
      belegt.set(nach, wer.id);
      wer.platz = nach;
      wer.schrittFreiAb = jetzt + wartezeit(wer, schritt);
      ereignisse.push({ art: 'bewegung', zeitMs: jetzt, wer: wer.id, von, nach });
    }

    jetzt += regler.taktMs;
  }

  // `dauerMs` liegt damit einen Takt hinter dem letzten Ereignis: Der Takt, in
  // dem der letzte Gegner faellt, wird zu Ende gespielt, und erst der naechste
  // Schleifendurchlauf stellt das Ende fest. Das ist gewollt — die Anzeige
  // braucht nach dem letzten Todesstoss ohnehin einen Wimpernschlag, bevor sie
  // das Ergebnis einblendet.

  const sieger =
    grund === 'zeit'
      ? entscheideNachZeit(alle)
      : lebende(alle, 0).length > 0
        ? 0
        : lebende(alle, 1).length > 0
          ? 1
          : null;

  ereignisse.push({ art: 'ende', zeitMs: jetzt, sieger, grund });

  const ueberlebende = alle.filter((s) => s.leben > 0).map(standVon);
  const schaden =
    sieger === null
      ? 0
      : schadenFuerVerlierer(
          ueberlebende.filter((k) => k.seite === sieger),
          regler.schadenStufenTeiler,
        );

  return {
    saat: alsText,
    erstZieher,
    start,
    ereignisse,
    sieger,
    grund,
    dauerMs: jetzt,
    ueberlebende,
    schaden,
  };
}

/**
 * Ein Kampfbericht als Zeichenkette, Zeile fuer Zeile.
 *
 * Nicht fuer die Oberflaeche, sondern fuer Proben und Fehlerberichte: Zwei
 * Laeufe zu vergleichen heisst dann, zwei Texte zu vergleichen, und die erste
 * abweichende Zeile nennt Zeitpunkt und Beteiligte. Ohne so eine Form endet
 * jede Determinismus-Probe in einer Objektdiagonale, in der niemand sieht,
 * WELCHES der vierhundert Ereignisse abweicht.
 */
export function protokollText(bericht: Kampfbericht): string {
  const zeilen = bericht.ereignisse.map((e) => {
    const zeit = String(e.zeitMs).padStart(6, ' ');
    switch (e.art) {
      case 'bewegung':
        return `${zeit} bewegung ${e.wer} ${e.von} -> ${e.nach}`;
      case 'treffer':
        return `${zeit} treffer  ${e.wer} -> ${e.ziel} ${e.schaden} (${e.lebenDanach})${e.quelle ? ` [${e.quelle}]` : ''}${e.abgefangen ? ` schild ${e.abgefangen}` : ''}`;
      case 'heilung':
        return `${zeit} heilung  ${e.wer} -> ${e.ziel} +${e.menge} (${e.lebenDanach})${e.quelle ? ` [${e.quelle}]` : ''}`;
      case 'faehigkeit':
        return `${zeit} kann     ${e.wer} ${e.faehigkeit} -> ${e.ziele.join(',')}`;
      case 'zustand':
        return `${zeit} zustand  ${e.wer} ${e.zustand}${e.bisMs === null ? '' : ` bis ${e.bisMs}`}${e.menge === undefined ? '' : ` ${e.menge}`}`;
      case 'sprung':
        return `${zeit} sprung   ${e.wer} ${e.von} -> ${e.nach}`;
      case 'wiederkehr':
        return `${zeit} kehrt    ${e.wer} (${e.lebenDanach})`;
      case 'tod':
        return `${zeit} tod      ${e.wer}`;
      case 'ende':
        return `${zeit} ende     sieger=${e.sieger ?? '-'} grund=${e.grund}`;
    }
  });
  return zeilen.join('\n');
}

/** Alle Ueberlebenden einer Seite — das braucht die Partie fuer den Schaden. */
export function ueberlebendeVon(bericht: Kampfbericht, seite: Seite): readonly Kaempferstand[] {
  return bericht.ueberlebende.filter((k) => k.seite === seite);
}
