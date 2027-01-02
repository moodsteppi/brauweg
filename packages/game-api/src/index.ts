/**
 * Spielmodul-Schnittstelle der Plattform.
 *
 * Server, Lobby und Client kennen NUR diese Schnittstelle. Sie wissen nicht,
 * dass es Doppelkopf gibt. Ein weiteres Kartenspiel ist damit ein neues Paket,
 * das GameModule erfuellt, und kein Eingriff in Server oder Client.
 *
 * Grundsaetze, die nicht aufgeweicht werden duerfen:
 *
 *   1. Ein Spielmodul ist eine reine Logikbibliothek. Kein Netzwerk, keine
 *      Datenbank, keine Uhr, kein Zufall ausser dem uebergebenen Seed.
 *      Gleicher Zustand plus gleiche Aktion ergibt immer gleiches Ergebnis.
 *
 *   2. Sichtbarkeit entsteht ausschliesslich in viewFor. Der Client bekommt
 *      nie den vollen Zustand und blendet nichts selbst aus.
 *
 *   3. Troph\u00e4en sind NICHT Teil des Spielmoduls. Ein Modul liefert nur
 *      Platzierungen, die Plattform rechnet daraus die Wertung. Deshalb
 *      funktioniert dieselbe Rangliste ueber alle Spiele hinweg.
 *
 *   4. Der Regelsatz eines Spiels enthaelt niemals Einsatz, Topf oder Preise.
 *      Regelwerk und Waehrung bleiben getrennt.
 */

// ---------------------------------------------------------------------------
// Bot-Spielstaerke
// ---------------------------------------------------------------------------

/**
 * Spielstaerke eines Bots — eine Tischeinstellung, kein Spielzustand.
 *
 * Vier Stufen, damit ein aufgefuellter Tisch weder langweilig (zu schwach)
 * noch aussichtslos (zu stark) ist. `genie` zaehlt Karten und spielt auf
 * groesste Siegwahrscheinlichkeit — die uebrigen kommen ohne Gedaechtnis aus.
 * Nicht jedes Spiel muss alle Stufen unterscheiden; ein Modul, das nur eine
 * Strategie kennt, spielt sie fuer jede Stufe. Nachgezaehlt am 05.09.2026
 * werten vier von zehn Modulen sie aus: Doppelkopf, Easy Poker und
 * Tafelrunde im Zug (`botAction`), Mememory dagegen schon beim Aufbau der
 * Partie (`createParty`) — sein Bot hat ein Gedaechtnis, und wie viel er
 * sich merkt, steht vor dem ersten Zug fest. Die uebrigen sechs ignorieren
 * die Stufe.
 *
 * Diese Aufzaehlung veraltet, sobald ein Modul nachzieht, und ein Grep nach
 * `BotLevel` traegt nicht: Eiland und Filler nennen den Typ nur, um zu
 * begruenden, warum sie ihn NICHT auswerten. Wer es genau wissen will,
 * sieht in `botAction` und `createParty` des Moduls nach, ob der Parameter
 * ankommt.
 */
export type BotLevel = 'anfaenger' | 'standard' | 'experte' | 'genie';

/** Vorgabe, wenn ein Tisch keine Stufe gesetzt hat. */
export const DEFAULT_BOT_LEVEL: BotLevel = 'standard';

// ---------------------------------------------------------------------------
// Spielkennung und Beschreibung
// ---------------------------------------------------------------------------

export type GameId =
  | 'doppelkopf'
  | 'wizard'
  /**
   * Feldherr ist kein Kartenspiel, sondern ein Echtzeitduell. Es erfuellt
   * dieselbe Schnittstelle, nutzt aber weder Zugfolge noch Runden: siehe
   * docs/FELDHERR-PLAN.md.
   */
  | 'feldherr'
  /**
   * Mememory ist wie Feldherr kein Kartenspiel: ein Memory-Duell zu zweit auf
   * einem 5x8-Brett aus Meme-Bildern. Zugbasiert bleibt es trotzdem, es nutzt
   * also die Schnittstelle vollstaendig — anders als Feldherr sogar die
   * Schaupause (das Zurueckdrehen zweier ungleicher Karten).
   */
  | 'mememory'
  /**
   * Poker: Texas Hold'em zu zweit bis sechst, auf vier Schaltflaechen
   * eingedampft. Die Zahlen im Regelsatz (Startstapel, Blinds) sind
   * Partiechips — welche Waehrung das auf der Plattform ist, weiss das
   * Modul nicht (Grundsatz 4). Die Plattform mappt sie auf BroJetons.
   */
  | 'easypoker'
  /**
   * Filler ist wie Mememory kein Kartenspiel: ein Flaechenduell zu zweit auf
   * einem 8x7-Raster. Jeder startet auf einer Ecke und faerbt sein Gebiet um,
   * bis nichts mehr frei ist. Die Abwandlung gegenueber dem Vorbild steckt
   * ganz in `viewFor`: Sichtbar ist nur das eigene Gebiet und dessen Rand,
   * alles andere bleibt grau — siehe packages/game-filler/src/sicht.ts.
   */
  | 'filler'
  /**
   * Eiland ist wie Filler kein Kartenspiel: eine Landnahme zu zweit auf einer
   * 10x10-Karte aus Gras, Seen und Bergen. Zwei Dinge weichen von allem
   * anderen ab — beide Spieler waehlen GLEICHZEITIG, und wollen beide dasselbe
   * Feld, entscheidet ein Muenzwurf. `currentActor` nennt trotzdem einen Sitz,
   * damit Zugzeit und Bot-Uebernahme greifen; wer handeln darf, entscheidet
   * allein das Modul (siehe amZug in packages/game-eiland/src/partie.ts).
   */
  | 'eiland'
  /**
   * Tafelrunde ist ein Auto-Battler und damit das erste Spiel ohne Blatt: Jeder
   * baut zwischen den Runden aus einem eigenen Laden ein Heer auf, drei
   * gleiche Einheiten verschmelzen zur naechsten Stufe. Der Kampf laeuft
   * spaeter automatisch ab — im Regelkern steht bisher nur die Vorbereitung.
   * Besonderheit: Es gibt keine Zugfolge. Alle Sitze ruesten GLEICHZEITIG,
   * `currentActor` nennt trotzdem einen Sitz (wie bei Eiland), damit Zugzeit
   * und Bot-Uebernahme der Plattform ueberhaupt greifen.
   */
  | 'tafelrunde'
  | 'skat'
  | 'schafkopf'
  | 'romme'
  | 'maumau'
  | 'schwimmen'
  | 'backgammon'
  | 'bauernskat'
  | 'werwolf'
  /**
   * DreckBro: Kartenspiel fuer 2 bis 5, jeder will seine drei Pinguine als
   * Erster ganz einsauen, die anderen werfen Schneebaelle. Haelt sich wie
   * BroChess an jede Annahme der Schnittstelle — feste Zugfolge,
   * `legalActions` vollstaendig (jede Karte mit jedem Ziel einzeln).
   * Bis zum 04.11.2026 stand hier die Vorschau `drecksau` ohne Modul.
   */
  | 'brobluff'
  /**
   * Pinguin-Kegeln (seit dem 30.11.2026): Bowling reihum, die Physik ist
   * Rapier als WebAssembly und rechnet auf jedem Geraet bitgleich. Anders als
   * Golf rechnet deshalb auch der SERVER jeden Wurf nach (docs/KEGELN.md);
   * `legalActions` ist leer, weil ein Wurf vier freie Zahlen ist.
   */
  | 'kegeln'
  /**
   * Pinguin-Kartrennen (seit dem 06.12.2026): Echtzeit wie Golf und
   * Feldherr — `currentActor` immer null, `legalActions` leer. Gefahren wird
   * auf den Geräten, die Stände gehen als `kartfunk` am Modul vorbei über das
   * Gateway; das Modul verwahrt Start und Zielzeiten (docs/KART-PLAN.md).
   */
  | 'kart'
  /**
   * BroLegends (seit dem 08.12.2026): Pinguin-Duell auf zwei Lanes, Echtzeit
   * wie das Kartrennen — `currentActor` immer null, `legalActions` leer.
   * Der Gastgeber rechnet die Welt und funkt sie als `kartfunk` am Modul
   * vorbei; das Modul verwahrt Start und Ausgang (docs/BROLEGENDS.md).
   */
  | 'brolegends'
  | 'dreckbro'
  /**
   * Cabo/Cambio: Ablegespiel mit vier verdeckten Karten, Werte minimieren.
   * "Cabo" ist ein eingetragenes Markenzeichen (AMIGO) - dieselbe Lage wie bei
   * Wizard. Cambio ist der traditionelle, markenfreie Name der Spielfamilie
   * (auch Golf/Kambio genannt), genau wie Mau-Mau der markenfreie Name fuer
   * UNO ist.
   */
  | 'cambio'
  /**
   * "Phase 10" ist ein eingetragenes Markenzeichen (Mattel/Fundex). Stufenrommé
   * beschreibt dieselbe Spielfamilie (Contract Rummy mit festen Kombinationen
   * je Runde) ohne den Produktnamen zu verwenden.
   */
  | 'phase10'
  /**
   * Golf ist wie Feldherr kein Zugspiel, sondern Echtzeit im Gleichschritt
   * (Weg B, siehe SPEZIFIKATION-GOLF.md): 1 bis 8 Spieler zielen und schiessen
   * gleichzeitig und live auf derselben Minigolfbahn. Der Server rechnet keine
   * Physik — er verwahrt nur Saatkorn, Bot-Sitze, die Zugliste der Schlaege
   * und die Ergebnismeldungen. `currentActor` ist deshalb wie bei Feldherr
   * immer null; anders als Feldherr braucht Golf aber eine Schaupause
   * (`interludeMs`/`advanceInterlude`), weil sonst kein Timer je von selbst
   * weiterliefe, solange niemand ein Ergebnis meldet.
   */
  | 'golf'
  /**
   * Partykiste: ein Turnier aus Partyminispielen fuer 4 bis 12 Leute —
   * Imposter, Allgemeinwissen, Wer bin ich, Ich hab noch nie, Wer wuerde eher,
   * Bus fahren. EIN Modul und nicht sechs, weil sechs Spiele auf einer Party
   * sechsmal "Tisch suchen" hiessen; gewertet wird ueber alle Runden zusammen.
   *
   * Zwei Dinge sind neu daran: Es ist das erste Spiel mit mehr als acht Sitzen
   * — deshalb steht die Sitzgrenze der Plattform jetzt bei zwoelf — und das
   * erste, dessen Runde im RAUM stattfindet. Geredet wird am Tisch, getippt
   * wird nur die Entscheidung; genau deshalb braucht es, anders als Werwolf,
   * keinen freien Text zwischen den Sitzen.
   */
  | 'partykiste'
  /**
   * BroCooked ist wie Golf Echtzeit im Gleichschritt (Weg B), aber das erste
   * MITEINANDER der Plattform: Eine hektische Kueche fuer 1 bis 4 Koeche, in
   * der alle zusammen EINE Punktzahl erkochen. Der Server rechnet keine
   * Kueche — er verwahrt Saatkorn, Regelsatz, Bot-Sitze, die Eingabeliste und
   * die Ergebnismeldungen (docs/SPEZIFIKATION-BROCOOKED.md). `currentActor`
   * ist deshalb immer null, `legalActions` leer, und `standings` setzt alle
   * auf Platz 1: Wer hier eine Rangfolge einzieht, baut ein anderes Spiel.
   */
  | 'brocooked'
  /**
   * BroChess: klassisches Schach zu zweit. Anders als die Duelle davor haelt
   * es sich an JEDE Annahme der Schnittstelle — feste Zugfolge, und
   * `legalActions` zaehlt jeden legalen Zug einzeln auf, auch jede
   * Umwandlung. Der Bildschirm hebt daraus die Zielfelder hervor.
   */
  | 'brochess'
  | 'wuerfelglanz'
  /** Begriffe umschreiben in zwei Teams (27.12.2026, docs/TABRO.md). */
  | 'tabro';

/**
 * Zustand eines Spiels im Produkt. Vorschau-Spiele werden in der Lobby
 * angezeigt, lassen sich aber nicht starten.
 */
export type GameAvailability = 'playable' | 'preview';

export interface GameMeta {
  /**
   * Produktfreigabe ausschließlich für die nativen Hüllen — iOS und seit dem
   * 05.12.2026 auch Android (registry.ts, `plattformErlaubt`). Der Name ist
   * älter als die Android-Freigabe.
   */
  readonly nurIos?: boolean;
  readonly id: GameId;
  /** Anzeigename, laeuft ueber die Uebersetzungsschluessel des Clients. */
  readonly nameKey: string;
  readonly availability: GameAvailability;
  /**
   * Zulaessige Spielerzahlen am Tisch, z.B. Doppelkopf [3, 4, 5].
   *
   * Zugleich ein Versprechen: Mit `defaultConfig()` ist JEDE dieser Zahlen
   * spielbar. Suche (`zielSitze`), Lobby und plattform-invarianten.test.ts
   * verlassen sich darauf und bauen Tische mit der Vorgabe. Eine Zahl, die
   * nur mit einem bestimmten Regelsatz geht, gehoert nach
   * `sitzeNurMitRegelsatz`.
   */
  readonly seatCounts: readonly number[];
  /**
   * Weitere Spielerzahlen, die nur mit einem passenden Regelsatz gehen —
   * etwa Filler zu viert, das es nur in Extreme gibt (seit dem 23.11.2026).
   *
   * Ausser `seatCounts`, weil die Vorgabe dort nicht gilt: Stuende die Vier
   * dort, baute die Suche jede Filler-Suche als Vierertisch, die Lobby boete
   * ihn mit der Vorgabe an, und `validateConfig` wiese ihn ab. Gelesen wird
   * das Feld allein vom Tischbau (`createTable`): Er nimmt die Zahl an und
   * ueberlaesst `validateConfig`, ob der mitgeschickte Regelsatz sie traegt.
   * Fehlt das Feld, gibt es keine solchen Zahlen.
   */
  readonly sitzeNurMitRegelsatz?: readonly number[];
  /**
   * Die Tischgroesse der Mitspielersuche, wenn sie NICHT die groesste aus
   * `seatCounts` sein soll. Muss in `seatCounts` stehen.
   *
   * Seit dem 28.11.2026, fuer Tafelrunde (Robin: "Wieso sind es jetzt 8
   * Spieler Standard?"): Die Suche baute dort seit dem 05.09.2026 Tische zu
   * acht und fuellte sie mit Bots, obwohl Bot-Tisch, Lobby und alle Messungen
   * auf vier stehen. Acht bleiben fuer den verabredeten Tisch erlaubt — nur
   * die Suche nimmt sie nicht mehr. Fehlt das Feld, gilt die groesste Zahl.
   */
  readonly suchSitze?: number;
  /**
   * Laenge der Geberrotation bei gegebener Spielerzahl. Die Rundenzahl einer
   * Partie muss ein Vielfaches davon sein, damit jeder gleich oft gibt.
   */
  rotationSize(seats: number): number;
  /** Empfohlene Rundenzahlen zur Auswahl in der Lobby. */
  suggestedRounds(seats: number): readonly number[];
  /**
   * xpBasis zaehlt gelegte Karten — nur dann speist sie die Kartenaufgaben
   * des Tages. Fehlt das Feld, gilt ja — gedacht fuer die Kartenspiele, und
   * nur sie zaehlen Karten. Jedes andere Modul setzt ausdruecklich nein, weil
   * seine xpBasis etwas anderes misst: bei Feldherr etwa die Partiedauer, und
   * die als "gelegte Karten" zu zaehlen hiesse, die Kartenaufgabe mit jedem
   * Gefecht zu fuellen. Wer ein neues Spiel ohne Karten anlegt, setzt nein.
   */
  readonly xpBasisZaehltKarten?: boolean;
  /**
   * `legalActions` zaehlt NICHT jeden erlaubten Zug auf. Fehlt das Feld, gilt
   * nein — die Liste ist dann vollstaendig.
   *
   * Es gibt genau zwei Arten, unvollstaendig zu sein, und sie sehen von aussen
   * verschieden aus:
   *
   *   1. GAR NICHTS aufzaehlen. Skat (Druecken, Ansage), Doppelkopf (Armut)
   *      und Eiland tun das: Der Zug ist eine Menge von Karten oder Feldern,
   *      der Client baut ihn aus der Sicht. Eine leere Liste sagt das schon,
   *      dieses Feld braucht es dafuer nicht.
   *   2. Nur EINEN TEIL aufzaehlen. Tafelrunde tut das: Kaufen, Wuerfeln,
   *      Aufsteigen und Verkaufen stehen drin, das Verschieben nicht — es
   *      waere ein Paar aus 19 Plaetzen und damit bis zu 342 Eintraege in
   *      jeder Sicht, die ueber die Leitung geht.
   *
   * Nur der zweite Fall braucht dieses Feld, denn von aussen ist eine
   * unvollstaendige Liste nicht von einer vollstaendigen zu unterscheiden.
   * Wer es setzt, nimmt sich damit eine Pruefung weg (siehe
   * plattform-invarianten.test.ts) — und muss dafuer sicherstellen, dass
   * `act` jeden unerlaubten Zug abweist. Das tut es ohnehin, aber hier haengt
   * es allein daran.
   */
  readonly legalActionsUnvollstaendig?: boolean;
  /**
   * Name des Regelsatz-Felds, das den Chip-Stapel je Sitz angibt.
   *
   * Fehlt es, kennt die Partie keine Plattform-Chips. Ist es gesetzt, zieht
   * die Plattform diesen Betrag in BroJetons ein, sobald die Partie startet,
   * und zahlt den Reststapel am Ende zurueck. Das Modul rechnet weiter nur
   * mit Zahlen — welche Waehrung das ist, weiss allein die Plattform
   * (Grundsatz 4: der Regelsatz enthaelt keinen Geldbeutel).
   */
  readonly chipStackField?: string;
  /**
   * Der Regelsatz darf sich in der Lobby noch aendern (seit dem 22.09.2026,
   * zuerst fuer die Bahnauswahl von Golf). Fehlt das Feld, gilt nein: Der
   * Regelsatz steht ab dem Anlegen des Tisches fest, wie bisher.
   *
   * Opt-in und nicht fuer alle, weil ein Regelsatz mehr sein kann als
   * Spielregeln — beim Poker haengt am Chip-Feld der Einsatz, den die
   * Plattform beim Beitritt schon geprueft hat. Wer das Feld setzt, sagt zu,
   * dass jeder gueltige Regelsatz fuer die schon Sitzenden zumutbar ist.
   * Aendern darf nur, wer auf Sitz 0 sitzt, und nur solange der Tisch
   * wartet (`setzeTischregeln` im Server).
   */
  readonly regelnInDerLobby?: boolean;
  /**
   * Obergrenze fuer die Pause der Plattform zwischen zwei Botzuegen.
   *
   * Die Plattform wartet zwischen zwei Botzuegen `botDelayMs` (0,8 s), damit
   * man jede gelegte Karte einzeln wahrnimmt. Das passt fuer ein Kartenspiel,
   * in dem ein Sitz je Stich EINMAL dran ist. Es passt nicht fuer ein Spiel,
   * in dem ein Bot je Runde ein Dutzend Handgriffe macht: Bei Tafelrunde
   * ruesten alle gleichzeitig, `currentActor` nennt aber immer nur einen Sitz
   * — die Bots arbeiten also NACHEINANDER ihre Kaeufe ab, und wer schon
   * "Bereit" getippt hat, sitzt so lange davor. Gemessen am 06.09.2026 zu
   * viert: 16 fremde Handgriffe je Runde im Median, 30 im neunten Zehntel —
   * mit 0,8 s sind das 12,8 s bzw. 24 s reines Warten je Runde.
   *
   * EINE OBERGRENZE UND KEIN WERT: Verrechnet wird `Math.min` mit der
   * Einstellung der Laufzeit. Ein Modul kann den Takt damit kuerzen, aber
   * keiner kann ihn verlaengern — sonst saesse ein Test, der die Laufzeit
   * ausdruecklich auf `botDelayMs: 0` stellt, die Pause dieses Moduls trotzdem
   * ab.
   *
   * Fehlt das Feld, gilt der Takt der Plattform. Das ist der Normalfall.
   */
  readonly botTaktHoechstMs?: number;
  /**
   * Wie lange ein Bot vor dem ALLERERSTEN Zug einer Partie wartet, in
   * Millisekunden.
   *
   * Mit dem Takt der Plattform (0,8 s) zog der Bot bei Mememory, waehrend
   * der Client das Brett noch aufbaute — die erste aufgedeckte Karte war
   * etwa 0,2 s zu sehen. Gilt nur, solange die Partie noch keinen Zug hat
   * (auch nach einem Neustart des Servers, weil das an der Revision haengt
   * und nicht an einem Merker im Speicher).
   *
   * Verlaengert nur, nie kuerzt es — und steht die Laufzeit auf
   * `botDelayMs: 0` (Tests), entfaellt es ganz, aus demselben Grund wie bei
   * `botTaktHoechstMs`. Fehlt das Feld, gilt der Takt der Plattform.
   */
  readonly startpauseMs?: number;
  /**
   * Zugzeit eines MENSCHEN in diesem Spiel, in Millisekunden.
   *
   * Die Plattform gibt 60 Sekunden je Zug vor (`turnTimeoutMs`), danach zieht
   * der Bot fuer den Sitz. Fuer ein Kartenspiel reicht das: Eine Karte legt
   * man in Sekunden. Es reicht nicht fuer ein Spiel, dessen Zug im RAUM
   * stattfindet — bei der Partykiste redet die Runde erst, dann wird
   * abgestimmt, und bei "Wer bin ich" fragt einer die Runde aus. Am
   * 19.09.2026 zu zwoelft gemessen: Die 60 Sekunden liefen mitten in der
   * Diskussion ab, und der Bot stimmte fuer Leute, die noch redeten.
   *
   * Nur VERLAENGERN, nie kuerzen: Verrechnet wird `Math.max` mit der
   * Einstellung der Laufzeit, damit ein Test mit kurzer Zugzeit nicht durch
   * ein Modul ausgehebelt wird, das sie noch kuerzer haette. Gedeckelt bei
   * zehn Minuten (`ZUGZEIT_HOECHST_MS`) — laenger hiesse, ein verlassener
   * Tisch bliebe eine Viertelstunde stehen.
   *
   * Fehlt das Feld, gilt die Zugzeit der Plattform. Das ist der Normalfall.
   */
  readonly zugzeitMs?: number;
  /**
   * Für einen MENSCHEN spielt in diesem Spiel nie ein Bot — weder nach einer
   * abgelaufenen Zugzeit noch nach dem Verlassen noch verdeckt für einen
   * Admin (`vertretungAn`, server/src/admin.ts). Wer nicht mitspielt, tut
   * eben nichts.
   *
   * Gesetzt bei Tafelrunde (Robin, Testrunde 05.12.2026: „Wenn ein Spieler
   * nicht mitspielt, dann kauft er halt keine Truppen mehr und verliert").
   * Dort rüsten alle gleichzeitig, die Phase hat ihre eigene Frist, und ein
   * Bot, der für einen anwesenden Spieler mitkauft, nimmt ihm das Spiel aus
   * der Hand. Bots auf eigenen Sitzen (Auffüller) spielen ganz normal.
   *
   * Fehlt das Feld, gilt die Bot-Übernahme der Plattform. Das ist der Normalfall.
   */
  readonly ohneBotVertretung?: boolean;
  /**
   * Als abwesend gilt in diesem Spiel nur, wer die VERBINDUNG verloren hat.
   *
   * Sonst beginnt die Abwesenheit schon mit einer verpassten Frist und endet
   * erst mit der naechsten eigenen Aktion. Bei Tabro raet man aber laut mit,
   * ohne je zu tippen: Wer zweimal sein „Los" verstreichen liess, galt nach
   * fuenf Minuten als ausgestiegen, obwohl er am Tisch sass (27.12.2026).
   *
   * Wer beim Beginn der Partie nicht verbunden ist, gilt ab da als abwesend.
   *
   * Fehlt das Feld, zaehlt auch die verpasste Frist. Das ist der Normalfall.
   */
  readonly abwesendNurOhneVerbindung?: boolean;
  /**
   * Darf ein Tisch ohne Bots nach einem Ausstieg normal weiterspielen?
   * Gefragt wird an jeder Rundengrenze nach einem Ausstieg, mit dem Stand von
   * DORT — nicht beim Ausstieg selbst: In der Aufstellung lassen sich die
   * Teams danach noch mischen.
   *
   * Sonst endet ein solcher Tisch an der naechsten Rundengrenze als
   * „abgebrochen" (`afterAction` in server/src/runtime/party.ts), weil ein Bot
   * den Mitspieler nicht ersetzt. Tabro braucht keinen Ersatz, solange beide
   * Teams zu zweit sind. Bei true zaehlt die Partie am Ende wie jede andere;
   * wer gegangen ist, bekommt trotzdem nichts. Uebungsrunden enden davon
   * unberuehrt nach einer Runde.
   *
   * `party` ist der Partiezustand des Moduls (die Meta kennt seinen Typ nicht).
   * Fehlt das Feld, gilt der Abbruch. Das ist der Normalfall.
   */
  weiterNachAusstieg?(party: unknown): boolean;
  /**
   * Fertige Regelsaetze zur Auswahl, seit dem 28.11.2026 (Robin: „die
   * Zwischenseiten wie bei Farbduell, Spielarten als Karten"). Die ERSTE ist
   * die Vorgabe des Einstiegs. Fehlt das Feld, hat das Spiel keine Spielarten
   * und der Einstieg zeigt eine einzige grosse Karte.
   *
   * Warum im Modul und nicht im Client: Ein Regelsatz ist Wissen des Moduls.
   * Stuende „Doppelkopf Hart" als Abschrift im Bildschirm, ueberstimmte sie
   * beim Tischbau das Modul (CLAUDE.md, „Was das Modul weiss, schreibt der
   * Client nicht ab") — und der Validator saehe sie erst, wenn jemand tippt.
   * So prueft `spielarten.test.ts` je Modul jede einzelne beim Bauen.
   *
   * Jede `config` traegt `variante: <id>`: Die Suchschlange fuehrt je
   * `config.variante` einen eigenen Topf (`schluessel` in
   * server/src/suche/schlange.ts). Ohne das stuenden „Anfaenger" und „Hart"
   * im selben Topf, und es galte der Regelsatz des ersten Suchenden.
   * `validateConfig` muss den Zusatzschluessel deshalb dulden — `shapeProblems`
   * tut das (es prueft nur, dass nichts FEHLT).
   *
   * Namen und Saetze stehen nicht hier, sondern im Woerterbuch des Clients
   * (`spielart.<spiel>.<id>.name` und `.text`): Das Modul kennt keine Sprache.
   */
  readonly spielarten?: readonly Spielart[];
}

/**
 * Ein fertiger Regelsatz mit Kennung — siehe `GameMeta.spielarten`.
 *
 * `runden` ist die Rundenzahl, die eine Suche in dieser Spielart nimmt, wenn
 * sie nicht die erste aus `suggestedRounds` sein soll (Golf: ein Kurs hat
 * sechs bis neun Bahnen, die erste Vorschlagszahl waere zwei Loecher). Fehlt
 * es, rechnet die Vermittlung wie bisher.
 */
export interface Spielart {
  readonly id: string;
  readonly config: unknown;
  readonly runden?: number;
  /**
   * Die Spielart liegt hinter einem Schalter (seit dem 28.11.2026, zuerst
   * Golf neu): Der gewoehnliche Einstieg zeigt sie nicht, und Quick-Play ohne
   * Wahl fuehrt nie zu ihr — die ERSTE Spielart darf deshalb nie eine solche
   * sein. Fehlt das Feld, ist es eine Spielart wie jede andere. Die Route
   * `/api/games/:id/spielarten` liefert nur Kennung, `config` und `runden`
   * aus; ein Modul, dessen Client das Kennzeichen braucht, schreibt es
   * deshalb zusaetzlich in die `config`.
   */
  readonly neu?: boolean;
}

/**
 * Laengste Kennung einer Spielart. Dieselbe Grenze wie `spielartVon` in der
 * Suchschlange — laenger, und sie fiele dort still in den Topf ohne Spielart.
 */
export const SPIELART_KENNUNG_MAX = 24;

/** Obergrenze fuer `GameMeta.zugzeitMs`. */
export const ZUGZEIT_HOECHST_MS = 10 * 60_000;

// ---------------------------------------------------------------------------
// Regelsatz
// ---------------------------------------------------------------------------

export interface ConfigProblem {
  /** Feldpfad im Regelsatz, damit der Client die Meldung am Feld anzeigt. */
  readonly path: string;
  readonly messageKey: string;
  readonly severity: 'error' | 'warning';
}

// ---------------------------------------------------------------------------
// Partie und Wertung
// ---------------------------------------------------------------------------

export interface PartyStanding {
  readonly seat: number;
  /** Spielpunkte nach den Regeln des jeweiligen Spiels. */
  readonly points: number;
  /** 1 = bester Platz. Gleichstand vergibt denselben Rang mehrfach. */
  readonly place: number;
  readonly left: boolean;
}

export interface CreatePartyOptions<TConfig> {
  readonly config: TConfig;
  readonly seats: number;
  readonly rounds: number;
  /** Bestimmt jedes Geben. Gleicher Seed ergibt dieselbe Partie. */
  readonly seed: number;
  /**
   * Geheime Zufallsbasis als Hexkette, aus einer kryptografischen Quelle.
   *
   * Ein Zahlen-Seed ist klein genug, dass ein Mitspieler ihn aus den eigenen
   * Karten durchprobieren und danach jede Hand am Tisch berechnen kann.
   * Module, die daraus ihre Gaben ableiten, muessen diese Basis benutzen;
   * fehlt sie (Tests), bleibt nur der reproduzierbare Zahlen-Seed.
   */
  readonly seedHex?: string;
  /**
   * Plaetze, die von einem Bot gespielt werden.
   *
   * Warum das hierher gehoert und nicht erst in `botAction`: Ein Modul, dessen
   * Bot ein GEDAECHTNIS hat, muss den Platz dafuer beim Aufbau der Partie
   * anlegen — spaeter gibt es keine Stelle mehr, an der Zustand entsteht.
   * Mememory ist so eines (siehe stufen.ts). Ohne diese Liste bliebe nur, die
   * Bot-Sitze in die `config` zu schreiben, und die steht beim Auffuellen
   * eines wartenden Tisches laengst fest.
   *
   * Fehlt das Feld, sitzt kein Bot am Tisch oder das Modul braucht die
   * Auskunft nicht — beides ist der Normalfall, deshalb optional.
   */
  readonly botSeats?: readonly number[];
  /**
   * Spielstaerke, die fuer die Bots DIESES Tisches eingestellt ist
   * (`filters.botLevel`, aenderbar solange gewartet wird).
   *
   * Sie steht auch in `botAction` zur Verfuegung; hier ist sie fuer Module,
   * die daraus schon beim Aufbau etwas ableiten muessen.
   */
  readonly botLevel?: BotLevel;
  /**
   * Plaetze, auf denen ein GASTKONTO sitzt (Konto ohne Mail und ohne
   * Altersangabe, `account.gastSeit`).
   *
   * Seit dem 22.09.2026 fuer die Partykiste: Ihre Inhaltsstufe "derb" gibt
   * es nur an Tischen ohne Gast, und wer sitzt, steht erst beim Start fest —
   * also hier, nicht in der eingefrorenen `config`. Fehlt das Feld, sitzt
   * kein Gast am Tisch oder die Laufzeit weiss es nicht; ein Modul, das die
   * Auskunft braucht, muss dann die strengere Seite waehlen.
   */
  readonly gastSeats?: readonly number[];
}

// ---------------------------------------------------------------------------
// Das Spielmodul
// ---------------------------------------------------------------------------

/**
 * TParty   vollstaendiger Partiezustand, nur serverseitig
 * TAction  Aktion eines Spielers
 * TView    gefilterte Sicht eines Sitzes
 * TConfig  Regelsatz
 */
export interface GameModule<TParty, TAction, TView, TConfig> {
  readonly meta: GameMeta;

  /**
   * Protokollversion des Moduls. Aendert sich TAction oder TView, steigt sie.
   * Der Server weist Clients ab, die zu alt sind, statt sie mitten in der
   * Partie scheitern zu lassen.
   */
  readonly protocolVersion: number;

  // -- Regelsatz ------------------------------------------------------------

  defaultConfig(): TConfig;

  /**
   * Prueft den Regelsatz auf Widersprueche, auch gegen Spielerzahl und
   * Rundenzahl. Leeres Ergebnis bedeutet spielbar.
   *
   * Nimmt bewusst `unknown` entgegen und nicht TConfig: Der Regelsatz kommt
   * als JSON von aussen, aus einem Formular oder aus der Datenbank. Ihn hier
   * schon als gueltig zu typisieren hiesse anzunehmen, was diese Methode
   * gerade erst feststellen soll. Ein Modul muss also auch Bruchstuecke und
   * Unsinn abweisen, nicht nur widerspruechliche Einstellungen.
   */
  validateConfig(config: unknown, seats: number, rounds: number): ConfigProblem[];

  /**
   * Daten, die ein Bildschirm VOR der Partie braucht, um den Regelsatz
   * einstellen zu lassen — bei Golf die Kurse und die Themen je Bahn. Der
   * Server reicht sie unbesehen als `lobby` in `GET /api/games/:id/defaults`
   * durch. Es gibt sie, damit der Client solche Listen nicht abschreibt
   * (CLAUDE.md: „Was das Modul weiss, schreibt der Client nicht ab"); vor der
   * Partie gibt es noch keine Sicht, in die sie gehoeren koennten.
   *
   * Optional; muss JSON-tauglich sein.
   */
  lobbyDaten?(): unknown;

  // -- Ablauf ---------------------------------------------------------------

  createParty(options: CreatePartyOptions<TConfig>): TParty;

  /**
   * Einzige Stelle, die Zustand aendert. Validiert die Aktion erneut, auch
   * wenn der Client sie schon geprueft hat. Wirft bei Regelverstoss.
   */
  act(party: TParty, seat: number, action: TAction): TParty;

  /**
   * Die Aktion eines GERAETS, bevor `act` sie sieht — fuer Felder, die nur
   * der Bot-Weg setzen darf.
   *
   * Seit dem 13.10.2026 fuer die Partykiste: Das „Weiter" des Bots traegt
   * `vertreten`, und daran erkennt das Modul den Zeitablauf (kein Wurf fuer
   * den Letzten). `act` selbst sieht nicht, ob ein Mensch oder der Bot
   * geschickt hat, und das Modul weiss nur von dauerhaften Bot-Sitzen, nicht
   * von der Uebernahme nach der Zugzeit. Ohne diesen Schritt trank ein
   * Geraet, das die Marke mitschickte, als Letzter nie.
   *
   * Die Plattform ruft es fuer jede Aktion, die ueber die Leitung kommt, und
   * fuer keine Bot-Aktion. Weil die Aktion dort noch ungeprueft ist, muss das
   * Modul auch Unsinn heil durchreichen — abweisen ist Sache von `act`.
   *
   * Optional: Fehlt es, geht die Aktion unveraendert an `act`.
   */
  vomGeraet?(action: TAction): TAction;

  /** Sitz, der am Zug ist, oder null wenn gerade niemand handeln muss. */
  currentActor(party: TParty): number | null;

  /**
   * Aktionen, die dieser Sitz gerade ausfuehren darf. Der Client baut daraus
   * seine Schaltflaechen, statt Regeln nachzubilden.
   */
  legalActions(party: TParty, seat: number): TAction[];

  isFinished(party: TParty): boolean;

  /**
   * Ist (noch) gar nichts gespielt? Endet eine Partie so, behandelt die
   * Plattform sie wie eine abgebrochene: kein Sieg in Statistik, Aufgaben und
   * Clankrieg, keine Kiste, keine Pokale.
   *
   * Fuer Spiele, die sich ohne einen einzigen Zug beenden lassen (Tabro: jeder
   * gibt nur ab) oder ohne ein Ergebnis (Golf: alle gehen, bevor ein Geraet
   * etwas meldet) und dann alle auf Platz 1 setzen. Fehlt die Methode, zaehlt
   * jede beendete Partie.
   */
  nichtGespielt?(party: TParty): boolean;

  /**
   * Steht der Platz dieses Sitzes schon fest, obwohl die Partie noch laeuft?
   *
   * Fuer Spiele, in denen man ausscheidet (Tafelrunde, Schwimmen, Bro Bluff)
   * oder vor den anderen fertig ist (DreckBro).
   * Wer danach einen Tisch gegen Bots verlaesst, gibt nichts mehr auf: Die
   * Plattform laesst die Bots zu Ende spielen und bucht das Ergebnis, statt
   * die Partie wegzuwerfen. Fehlt die Methode, bleibt jedes Verlassen einer
   * laufenden Partie ein Aufgeben.
   */
  platzFest?(party: TParty, seat: number): boolean;

  /**
   * Schaupause: Die Partie zeigt gerade etwas (z.B. die Rundenabrechnung),
   * niemand ist am Zug, und es soll trotzdem von selbst weitergehen.
   *
   * Liefert die Solldauer der Pause in Millisekunden, sonst null. Das Modul
   * bleibt uhrlos: Es nennt nur die Dauer, die Zeit misst die Plattform und
   * ruft nach Ablauf advanceInterlude auf. Spieler koennen die Pause vorher
   * ueber normale Aktionen beenden (z.B. "Weiter" je Sitz).
   *
   * Optional: Ein Spiel ohne solche Pausen laesst beide Methoden weg.
   */
  interludeMs?(party: TParty): number | null;

  /** Beendet die laufende Schaupause nach Ablauf der Zeit. */
  advanceInterlude?(party: TParty): TParty;

  /**
   * Merkmal der laufenden Schaupause, wie `phaseKey` für Phasen: Wechselt es,
   * stellt die Plattform eine neue Frist, statt die alte weiterlaufen zu lassen.
   *
   * Nötig, wenn zwei Pausen OHNE Zug dazwischen aufeinanderfolgen. Beim
   * Doppelkopf endet die Rundenpause mit dem letzten „Weiter“, und gleich danach
   * kommt die gleichzeitige Vorbehaltsabfrage — auch sie ohne Sitz am Zug. Ohne
   * Merkmal erbte die Abfrage die Restzeit der Rundenpause, und man wurde nur
   * ganz kurz gefragt, ob man gesund ist (Robin, 10.12.2026).
   *
   * Optional: Ein Modul, dessen Pausen ohnehin durch einen Zug getrennt sind,
   * lässt es weg.
   */
  interludeKey?(party: TParty): string | number | null;

  /**
   * Frist der laufenden PHASE — anders als die Schaupause auch dann, wenn
   * jemand am Zug ist.
   *
   * Liefert die Solldauer der Phase in Millisekunden, sonst null. Das Modul
   * bleibt uhrlos wie ueberall (Grundsatz 1): Es nennt nur die Dauer, gemessen
   * wird sie von der Plattform, und nach Ablauf ruft sie advancePhase auf. Die
   * Frist steht ab Beginn der Phase FEST — eine Aktion irgendeines Sitzes
   * verschiebt sie nicht.
   *
   * WARUM ES DAS NEBEN interludeMs GIBT: Eine Schaupause heisst, dass niemand
   * handeln darf; die Plattform fragt sie deshalb nur, wenn currentActor null
   * ist. Ein Spiel, in dem alle GLEICHZEITIG handeln (Tafelrunde, Eiland),
   * nennt aber trotzdem einen Sitz, damit Zugzeit und Bot-Uebernahme greifen —
   * und hat damit gar keine Frist mehr: Die Zugzeit wird bei jeder Aktion
   * irgendeines Sitzes neu gestellt und faellt beim Botsitz ganz weg. Genau
   * diese Luecke schliesst diese Frist.
   *
   * Sie taugt NICHT als zweite Zugzeit: Sie gilt fuer die Phase und damit fuer
   * alle Sitze, nicht fuer einen einzelnen. Wer nach Ablauf noch nicht
   * gehandelt hat, bekommt vom Modul das, was seine Regeln dafuer vorsehen.
   *
   * Woran die Plattform eine NEUE Phase erkennt, gibt es in zwei Fassungen —
   * ein Modul braucht genau eine davon:
   *
   *   1. Diese Methode liefert zwischen zwei Fristen einmal null. Das ist der
   *      einfache Weg und der von Tafelrunde: Dazwischen liegt die Kampfphase.
   *   2. Das Modul nennt zusaetzlich `phaseKey`. Den braucht, wessen Phasen
   *      OHNE Zwischenschritt aufeinanderfolgen — bei Eiland loest die letzte
   *      Abgabe einer Runde die naechste unmittelbar aus, ein null-Durchgang
   *      kommt dort nie vor, und ohne Merkmal liefe die Frist der ersten Runde
   *      bis zum Partieende weiter.
   *
   * Optional: Ein Spiel mit fester Zugfolge laesst beide Methoden weg.
   */
  phaseMs?(party: TParty): number | null;

  /**
   * Merkmal der laufenden Phase — wechselt es, ist die alte Frist verfallen
   * und die Plattform stellt eine neue.
   *
   * Gedacht ist eine Zahl, die das Modul ohnehin fuehrt (bei Eiland die
   * Rundennummer); erfunden werden muss nichts. Zwei aufeinanderfolgende
   * Phasen duerfen dasselbe Merkmal nicht zweimal tragen, sonst erbt die
   * zweite die Restzeit der ersten.
   *
   * Optional und nur zusammen mit `phaseMs` sinnvoll: Ein Modul, dessen
   * Fristen ohnehin durch ein null getrennt sind, laesst es weg.
   */
  phaseKey?(party: TParty): string | number | null;

  /**
   * Bleibt die Frist der laufenden Phase auf dem Server? true heisst: Die
   * Plattform misst sie wie jede andere, schickt `phaseDeadline` aber als null
   * an alle Geraete — Spieler wie Zuschauer.
   *
   * Seit dem 23.09.2026 fuer die Bombe der Partykiste: Dort IST die Restzeit
   * das Spiel. Wer sie kennt, gibt kurz vor Schluss nicht mehr weiter, und die
   * Sicht allein hilft nicht, weil die Frist neben ihr ueber die Leitung geht
   * (`viewFor` in runtime/party.ts). Ein Modul, das sie verdecken will, muss
   * es deshalb hier sagen, nicht in `viewFor`.
   *
   * Optional und nur zusammen mit `phaseMs` sinnvoll. Fehlt es, geht die
   * Frist mit — der Normalfall, denn meist SOLL man sie sehen (Tafelrunde).
   */
  phaseHidden?(party: TParty): boolean;

  /** Beendet die laufende Phase nach Ablauf der Frist. */
  advancePhase?(party: TParty): TParty;

  /**
   * Schachuhr: ein Zeitkonto je Sitz statt einer Zugzeit, die bei jedem Zug
   * neu anfaengt. Seit dem 22.10.2026 fuer BroChess (Bullet, Blitz, Rapid).
   *
   * Die Arbeit ist geteilt wie ueberall: Die Plattform MISST — sie weiss,
   * seit wann der Sitz am Zug ist, und weckt sich, wenn sein Konto leer ist.
   * Das Modul REGELT — wie viel Zeit es gibt, wann der Zuschlag kommt (das
   * ist Teil von `act`) und was ein Zeitablauf heisst (Verlust, oder Remis,
   * wenn der Gegner gar nicht mattsetzen koennte). Ein Modul hat ja keine
   * Uhr (Grundsatz oben); es bekommt die verbrauchte Zeit als Zahl.
   *
   * Solange `restMs` eine Zahl liefert, gilt fuer diesen Sitz KEINE Zugzeit
   * und keine Bot-Uebernahme nach Ablauf: Wer am Schachbrett die Zeit
   * ueberschreitet, verliert, statt dass ein Bot fuer ihn zieht.
   *
   * Optional: Fehlt es oder liefert `restMs` null, laeuft die Zugzeit wie
   * bei jedem anderen Spiel.
   */
  schachuhr?: {
    /** Restzeit des Sitzes vor dem laufenden Zug in ms, null = ohne Uhr. */
    restMs(party: TParty, seat: number): number | null;
    /**
     * Bucht verbrauchte Zeit ab. Ist das Konto damit leer, beendet das Modul
     * die Partie nach seinen Regeln — die Plattform erkennt das an
     * `isFinished` und wirft die Aktion, die zu spaet kam, weg.
     */
    verbrauche(party: TParty, seat: number, ms: number): TParty;
  };

  standings(party: TParty): PartyStanding[];

  /** Markiert einen Sitz als ausgestiegen. Die Partie laeuft mit Bot weiter. */
  markLeft(party: TParty, seat: number): TParty;

  // -- Sichtbarkeit ---------------------------------------------------------

  /**
   * `seit` ist die Marke, die der Empfaenger schon hat (siehe `viewCursor`).
   * Module ohne anwachsende Sicht ignorieren sie und liefern immer alles —
   * das ist der Normalfall und die Voreinstellung.
   */
  viewFor(party: TParty, seat: number, seit?: number): TView;

  /**
   * Neutrale Sicht fuer Zuschauer, OHNE jede Hand.
   *
   * Diese Trennung ist nicht verhandelbar: Bei verdeckter Partnerschaft waere
   * ein Zuschauer mit Handeinsicht ein perfekter Komplize. Er muesste einem
   * Spieler nur mitteilen, wer die zweite Kreuz-Dame haelt.
   */
  spectatorView(party: TParty, seit?: number): TView;

  /**
   * Laenge des anwachsenden Teils der Sicht.
   *
   * Die Sicht eines Kartenspiels ist so gross wie das Blatt und bleibt es.
   * Bei Feldherr ist sie die Zugliste der ganzen Partie: Sie waechst mit
   * jedem Zug, und wer sie bei jedem Rundruf vollstaendig verschickt, sendet
   * ueber eine Partie hinweg das Quadrat davon (gemessen: 800 Zuege = 40 MB
   * ueber die Leitung statt 0,1 MB). Am Handy heisst das, dass die
   * Simulation gegen Ende der Partie bei jedem Zug ins Stocken geraet,
   * waehrend JSON.parse ein halbes Hundert Kilobyte zerlegt.
   *
   * Ein Modul, das diese Methode anbietet, verspricht: Der Teil ist
   * append-only, und `viewFor(..., seit)` liefert alles ab `seit`. Die
   * Plattform merkt sich je Verbindung, wie weit sie beliefert ist, und
   * schickt beim Rundruf nur noch den Zuwachs. Beim `join` — also auch nach
   * jedem Wiederverbinden — geht immer die volle Sicht raus, damit ein
   * Empfaenger nie auf einem Loch sitzen bleibt.
   *
   * Fehlt die Methode, bleibt alles wie bisher: `seit` ist immer 0.
   */
  viewCursor?(party: TParty): number;

  // -- Bot ------------------------------------------------------------------

  /**
   * Nimmt ausschliesslich die gefilterte Sicht entgegen, nie den Partiezustand.
   * So kann der Bot bauartbedingt nicht schummeln.
   *
   * `level` ist die gewuenschte Spielstaerke (eine Einstellung des Tisches,
   * kein Spielzustand). Ein Modul, dem die Stufe egal ist, ignoriert den
   * Parameter einfach — deshalb ist er optional und die bisherigen Module
   * bleiben unveraendert gueltig.
   */
  /** Previously observed cards a memory-game bot may remember between turns. */
  botViewFor?(state: TParty, seat: number): TView;
  botAction(view: TView, level?: BotLevel): TAction;

  // -- Persistenz -----------------------------------------------------------

  /** Snapshot nach jeder Aktion, damit ein Neustart Tische nicht verwirft. */
  serialize(party: TParty): unknown;
  deserialize(raw: unknown): TParty;

  /**
   * Abgeschlossene Teilabschnitte der Partie, aeltester zuerst.
   *
   * Was ein solcher Abschnitt ist, weiss nur das Modul: beim Doppelkopf eine
   * Runde, bei einem anderen Spiel etwas anderes. Die Plattform speichert die
   * Eintraege unveraendert als jsonb und wertet sie NICHT aus; sie zaehlt
   * lediglich, wie viele schon abgelegt sind, um neue anzuhaengen.
   *
   * Optional: Ein Spiel ohne Zwischenabrechnung laesst die Methode weg.
   */
  completedSegments?(party: TParty): readonly unknown[];

  /**
   * Grundlage der Erfahrungspunkte: gelegte Karten je Sitz.
   *
   * Die Plattform vergibt einen Punkt je Karte und verdoppelt fuer jeden
   * mit positivem Trophaeengewinn. Wie viele Karten eine Partie hatte,
   * weiss aber nur das Modul — beim Doppelkopf sind es Blattgroesse mal
   * Runden, beim Zauberer die Summe der Rundennummern.
   *
   * Fehlt die Methode, gibt es fuer dieses Spiel keine Punkte. Das ist
   * Absicht: Lieber gar keine als geratene.
   */
  xpBasis?(party: TParty): Readonly<Record<number, number>>;
}

// ---------------------------------------------------------------------------
// Registrierung
// ---------------------------------------------------------------------------

export type AnyGameModule = GameModule<unknown, unknown, unknown, unknown>;

export interface GameRegistry {
  all(): readonly GameMeta[];
  /** Nur spielbare Module. Vorschau-Spiele haben keins. */
  get(id: GameId): AnyGameModule | undefined;
}

// ---------------------------------------------------------------------------
// Gemeinsame Adapter-Helfer
// ---------------------------------------------------------------------------

export { pruefeSnapshotVersion, shapeProblems, snapshotCodec, spielartAus } from './helfer.js';

// ---------------------------------------------------------------------------
// Suchkern fuer Bots (Stichproben-Suche, Loeser fuer Stichspiele)
// ---------------------------------------------------------------------------

export * from './suche/index.js';
