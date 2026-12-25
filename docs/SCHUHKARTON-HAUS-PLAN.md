# Fangjagd: Flucht aus dem Haus (Entwurf und Bauplan)

Stand 25.12.2026. Dieses Dokument ist die eine Quelle für den Umbau. Nach dem Umbau beschreibt
[`SCHUHKARTON.md`](SCHUHKARTON.md) das fertige Spiel, hier bleibt stehen, was entschieden wurde und warum.

## Der Auftrag

Die Welt soll größer sein. Man beginnt in einem Startraum, muss dort heraus und dann aus dem Haus. Es gibt verschiedene
Ausgänge (Tür einen Spalt offen, Loch in der Wand, Loch im Boden). Das Alien muss zwischendurch seine Aufgaben machen; in der
Zeit läuft man weg, und danach muss es einen wiederfinden. Die Anzeige soll am Handy deutlich einfacher und kleiner werden.

## Freigegeben (vom Auftraggeber mit „Ja“ bestätigt)

- **Bauen raus:** nur noch laufen, verstecken, entkommen. Tasche, Baumenü, Knöpfe-Währung und Zug fallen weg.
- **Haus:** Startraum, Kinderzimmer, Flur, Küche, Wohnzimmer, dann der Garten als Ziel.
- **Ausgänge:** Türspalt, Loch in der Wand, loses Bodenbrett mit Kriechgang. Aus dem Haus: Katzenklappe, gekipptes Fenster,
  Kellerluke. Welche offen sind, wechselt jede Runde.
- **Alien:** Es sieht nur den Raum, in dem seine Hand gerade ist. Rennen und knarrende Türen verraten einen kurz, Schleichen
  nicht. Nach jeder Aufgabe beginnt es wieder im Startraum.
- **Gefangen:** wie bisher unters Glas im Startraum, andere können befreien.
- **Anzeige:** oben klein Zeit und Leben, links laufen, rechts ein großer Knopf, der sich der Lage anpasst, und ein kleiner zum
  Springen. Hochkant und quer.
- **Bots** lernen das Haus mit; der Ausgleich wird neu gemessen.

## Eigene Festlegungen (beim Bauen entschieden, jede lässt sich einzeln ändern)

- **Schütteln fällt weg.** Es warf Kletternde ab; ohne Leitern hat es keine Wirkung. Klopfen bleibt und scheucht Versteckte auf.
- **Klettern an Leiter, Netz und Seil fällt weg**, ebenso die Zeichen-Auswahl (acht Gesten): In der neuen Anzeige ist kein Platz.
- **Grundriss** (Meter, x nach rechts, z nach vorn zum Alien), Wände 3,2 m hoch und 0,4 m dick:

  ```
        x 0            12     17              30
    z 0  +--------------+------+---------------+
         | Kinderzimmer    Flur    Küche       | > Katzenklappe
   Luke <|              |      |               |
    z 9  +---Loch-------+      +----offen------+
         | Startraum   Tür        Wohnzimmer   | > Fenster (über die Kommode)
         | (Gläser)     |      |               |
    z 18 +--------------+------+---------------+
            Bodenbrett ~~~ Kriechgang ~~~>
  ```
- **Durchgänge** laufen geführt ab (wie das Hochziehen an Kanten): ein Druck auf den großen Knopf, dann dauert es seine Zeit.
  Je Runde sind zwei von drei Wegen aus dem Startraum und zwei von drei aus dem Haus offen; verschlossene sieht man als solche.
- **Unter dem Boden** kann die Hand niemanden greifen. Im Türspalt, im Loch, in Klappe und Fenster schon.
- **Die Kamera der Menschen** schaut steiler hinab; Wände zwischen ihr und der Figur sind aufgeschnitten wie bei einem Puppenhaus.
- **Der erste Ruf zur Aufgabe** kommt früh, damit die Flucht aus dem Startraum schnell losgeht.

## Aufbau

| Teil | Datei | Was |
|---|---|---|
| Karte | `schuhkarton-kern/src/jagd/arena.ts` | Räume, Wände, Möbel, Gläser, Durchgänge, Geometrie-Helfer |
| Durchgang | `.../durchgang.ts` (neu) | Wer darf hinein, Weg und Dauer, Ende (Garten = entkommen), Knarren |
| Geräusche | `.../geraeusch.ts` (neu) | Rennen und Knarren als ungenauer Ort für das Alien |
| Sicht | `.../sicht.ts` | Das Alien sieht nur den Raum seiner Hand |
| Bots | `.../bots/*` | Wege durch Räume, Verstecken, Suchen |
| Haus | `client/.../jagd/modelle/haus.ts`, `moebel.ts`, `garten.ts` | ersetzt `arena.ts` |
| Bild | `client/.../jagd/{szene,kamera,freiblick}.ts` | Aufgeschnittene Wände, dunkle Räume, Geräuschringe |
| Anzeige | `client/.../jagd/oberflaeche/*` | wenige kleine Teile, hochkant und quer |

## Schritte

Jeder Schritt endet mit grünen Tests des betroffenen Pakets und einem Commit.

1. **Kern: Haus statt Karton.** Karte, Bewegung ohne Klettern, Durchgänge, Sicht je Raum, Geräusche, Wertung über den Garten;
   Bauen, Teile, Zug, Automat, Schütteln, Zeichen gelöscht. `PROTOKOLL` 3.
2. **Kern: Bots und Ausgleich.** Menschen-Bot flieht, versteckt sich, befreit; Alien-Bot sucht Räume ab. Ziel 45 bis 55 % Siege
   der Menschen über alle Besetzungen.
3. **Client: Haus, Garten, Kamera, Dunkel.** Höchstens 60 Zeichenaufrufe und 120.000 Dreiecke am Handy.
4. **Client: Anzeige, Übung, Anleitung, Ergebnis, Minispiele** in hochkant und quer, deutsch und englisch.
5. **Server, Vorschauseiten, Doku.** Gelöschtes mit einer leeren Suche belegt.
6. **Prüfen:** Bilder am Handy in beiden Lagen und Rollen, eine ganze Runde im echten Browser, alle Tests, Build.

## Worauf zu achten ist

- Zwei Finger zugleich: laufen und den großen Knopf drücken.
- Verbindung weg, während jemand im Kriechgang steckt: Er kommt am anderen Ende heraus und bleibt nicht unter dem Boden.
- Alle sitzen im Glas, während das Alien fort ist: Die Runde endet nicht vorzeitig, Gläser gehen von selbst auf.
- Zeit läuft ab, während jemand durchs Fenster steigt.
- Handy wird mitten in der Runde gedreht: Anzeige und Kamera passen sofort, nichts hängt unter dem Finger fest.
