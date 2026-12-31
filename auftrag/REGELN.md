# Teil 1: Regeln

**Zuerst (binnen kurzer Zeit) und dann gleich hochladen:** Typen und Grundgerüst, damit die anderen weiterkommen – die neuen Arten bei Ausgängen, Werkzeugen, Waffen,
`DURCHGAENGE`/`WERKZEUG_FUER`/`WAFFE_FUER`/`WAFFENPLAETZE`, `imWildgarten` in Grundriss und Bereichen, so dass alles übersetzt und man den Garten betreten kann.

1. **Raum:** Der Wildgarten gehört zum Gelände (`grund.ts`: `GELAENDE`, `aufsGelaende`, `bereichBei`, `vorDerWand`, Außenwände, `HANDWAENDE`, Wegenetz, Sicht, Karte).
   Er ist abgeschlossen: Hecke ringsum, kein Weg vom übrigen Garten. Wer dort ist, gilt NICHT als ausgebrochen (kein Standort-Alarm); er ist wie ein Zimmer unter
   freiem Himmel. Das Alien kommt wie bei Wänden sonst hinein (Hand geradeaus, Körper springt nach), sieht und greift dort normal.
2. **Kippfenster:** Menschen klettern innen im Bad hinauf (Weg aus Vorhandenem bauen: Wannenrand, Handtuch, Duschstange, Ablage – leicht zu finden, mit Kletterstellen und
   Sprüngen, die auf dem Handy gut gehen) und außen am Spalier (Klettern im Takt wie an der Hecke). Durch den Spalt schlüpft man als kurzer Schritt hindurch, beide
   Richtungen. Das Alien kann einen dort abpflücken.
3. **Fluss:** waten wie im Bach (langsam, nasse Spuren danach), die Strömung trägt sacht mit, Steine und Stamm trocken. Insel mit Riesenbaum: Baumpilze hinauf, breiter Ast.
   Wer von oben fällt, landet hart wie sonst. Loch im Baum: hinein passt nur, wer klein ist, drinnen ist man gedeckt (wie in den anderen Schlupflöchern, mit denselben
   Regeln gegen ewiges Sitzen), haut das Alien gegen den Stamm, fliegt man heraus wie beim Tunneleingang.
4. **Grün:** `WILDGRUEN` als Verstecke; Schilf wie Gras, Laub wie Busch, Farn wie Busch. Rascheln wie sonst.
5. **Kisten:** an `WILDKAESTEN`, in die Auslosung der Kästchen je Runde aufnehmen, so dass meist eine im Wildgarten steht. Ein bis zwei Ablagen für Werkzeuge.
6. **Drei Ausgänge** (`WILDFLUCHTEN`): Schlüssel plus Werkzeug wie überall, danach die Aufgabe. `eichhorn`: Nuss hinhalten; `maeher`: Zelle einsetzen, Laser hochfahren,
   mit Knall durch die Hecke; `papierboot`: Kurbel am Damm einsetzen und den Damm aufkurbeln (eigene Aufgabe im Takt: kurbeln, wenn der Druck es zulässt; zu früh
   rutscht sie zurück und es kracht), dann reißt das Wasser das Boot mit. Alle drei führen gleich ganz hinaus (wie Toilette und Papierflugzeug), kein Weg zum Gartentor.
   Je Runde ist mindestens einer davon unter den möglichen Ausgängen, wenn es die Zahl hergibt, aber nie alle; ein offener bleibt für die anderen offen, bis das Alien
   ihn mit der passenden Waffe schließt. Die Waffen verhalten sich genau wie die vorhandenen (`waffen.ts`), mit eigener kleiner Aufgabe je Waffe (Muster der vorhandenen).
7. **Damm** als Zustand für alle sichtbar: zu, wird gekurbelt, offen (Wasser schießt durch, Pegel davor sinkt).
8. **Bots:** kennen Fenster, Garten, Kisten und die drei Ausgänge, kommen hin und zurück und bleiben nirgends hängen; das Alien sucht dort auch.
9. Protokollnummer um eins hoch mit Kommentar. Serverseitige Tests und Umfang des Bildpakets prüfen.
10. Tests: neue Datei `test/jagd-wildgarten.test.ts` (abgeschlossen, Weg hin und zurück auf beiden Seiten, Fluss, Baum, Loch, jeder Ausgang auf und wieder zu, kein
    Standort-Alarm, Bots) und alle vorhandenen Kern-Tests am Ende grün.
