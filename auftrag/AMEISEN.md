# Teil 3: Ameisen

1. **Baum innen:** Durch das Loch kommt man in einen hohlen Raum (`RIESENBAUM.hohl`, `HARZBODEN`): Wände aus Holz mit Fraßgängen, leuchtendes Harz, der Boden ein klares Stück
   Harz. Darunter, `HARZBODEN.tief` tief und weiter als der Raum darüber, liegt die **Ameisenstadt**: Kammern und Gänge im Schnitt wie in einem Ameisenbau, aber Sci-Fi –
   leuchtende Röhren, Aufzüge aus Tautropfen, Pilzfarm unter Lampen, Zuckerreaktor, Brutkammer mit Wärmelampen, Müllkammer, Werkstatt, Thronsaal der Königin mit
   Antennenanlage, Soldatinnen am Tor. Eigener Look, nicht noch einmal Tropfstadt. Von oben auf den ersten Blick zu verstehen und lange interessant.
2. **Echtes Schwarmverhalten**, keine Schleifen-Animation. Eigenes kleines Rechenmodell im Bild (fester Startwert je Runde, fester Zeitschritt, ohne `Math.random`, damit es
   auf jedem Gerät gleich aussieht; einige hundert Ameisen als Instanzen, billig): 
   - Duftspuren: Kundschafterinnen suchen zufällig, legen auf dem Heimweg mit Futter eine Spur, andere folgen und verstärken sie, sie verfliegt; so entstehen von selbst
     Straßen, und die kürzere setzt sich durch. Fällt eine Quelle weg, verwaist die Straße nach und nach.
   - Gegenverkehr auf Bahnen, Fühlerkontakt beim Begegnen, Futter weitergeben, schwere Stücke zu mehreren tragen, Stau und Umleitung an Engstellen, lebende Brücke
     über eine Lücke, die sich bildet, wenn viele hinüberwollen, und sich wieder auflöst.
   - Arbeitsteilung: Brutpflege, Pilzfarm, Müll, Bau, Wache, Sammeln; wo Arbeit liegen bleibt, wechseln welche hin.
   - Alarm läuft als Welle durch die Stadt, wenn jemand auf den Harzboden springt oder das Alien auf den Baum haut: Soldatinnen heraus, Brut in Sicherheit, danach Beruhigung.
3. **Draußen** dazu eine Ameisenstraße: aus einer Ritze am Stamm die Rinde hinauf, über Wurzeln und den umgestürzten Stamm zu Futterstellen im Garten (heruntergefallene
   Beere, Kekskrümel), Blattstücke wie Segel tragend. Menschen im Weg: Die Straße fließt um sie herum und schließt sich wieder.
4. Kleine Probe für das Rechenmodell mit Tests: Straße entsteht, kürzerer Weg gewinnt, Brücke bildet und löst sich, Alarmwelle, gleicher Startwert = gleiches Bild,
   Rechenzeit je Bild (Ziel deutlich unter 1 ms auf einem normalen Rechner). Weit weg oder unsichtbar: nicht rechnen, beim Herkommen vorlaufen lassen.
5. Ton: leises Krabbeln und Surren, lauter, je näher man am Harz ist, im Alarm schneller (vorhandenes Klangsystem in `jagd/klang`).

Zum Ansehen: Solange es den Raum in den Regeln nicht gibt, mit fester Kamera (`kam`) hineinschauen. Wie es im Spiel aussieht: Figur steht auf dem Harz, Kamera nah und geneigt.
