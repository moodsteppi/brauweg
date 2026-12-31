# Wildgarten – gemeinsamer Auftrag

Spiel „Fangjagd / Schuhkarton“ (`packages/schuhkarton-kern` = Regeln, `packages/client/src/schuhkarton` = Bild). Lies zuerst `CLAUDE.md`, `docs/SCHUHKARTON.md`
(mindestens Aufbau, Vertrag, Modelle, Garten, Badezimmer, Terrarium) und `packages/schuhkarton-kern/src/jagd/wildgarten.ts`: Das ist der verbindliche Grundriss.

## Was gebaut wird (Wunsch des Auftraggebers, wörtlich)

> im gelben soll der Garten hin, das ist ein abgeschlossener Raum des Gartens mit Kisten und 2 Fluchtmöglichkeiten. Einmal Riesen Baum hochklettern und mit
> Eichhörnchen fliehen oder mit den sci fi Rasenmäher mit Lasern durchbrennen. Viel Natur zum verstecken. Im Riesen Baum unten ein Loch als Eingang und darunter
> eine sci fi Ameisenkolonie die man sehen kann. Animiere echten Ameisenschwarm Verhalten was man beobachten kann. Man kann an der Hauswand hochklettern und durch
> ein gekipptes Fenster rein oder raus und je Seite braucht es einen Weg nach oben.
> – Ein Fluss mit papierboot als Fluchtweg
> – Steine, Schilf, Wellen, Schaum im Wasser, Enten, Grünzeug unter Wasser, eine Insel, um die der Fluss fließt. Wenn der Boot-Exit aktiv ist, muss man einen Damm
>   öffnen, und das ist dann die Aufgabe mit Item.

„Im Gelben“ = links und unten um das Bad herum. Den Grundriss dazu gibt es schon (wildgarten.ts), die Insel trägt den Riesenbaum.

## Vier Teile, vier Sitzungen gleichzeitig

1. **Regeln** (`auftrag/REGELN.md`): Kern, Server, Bots, Zusammenstöße, Wege, Ausgänge.
2. **Welt** (`auftrag/WELT.md`): Landschaft, Fluss, Baum außen, Hecke, Fenster, Kletterwege, Kamera, Karte.
3. **Ameisen** (`auftrag/AMEISEN.md`): Ameisenstadt unter dem Harzboden, Baum innen, Schwarmverhalten.
4. **Flucht** (`auftrag/FLUCHT.md`): Mäher, Eichhörnchen, Damm, Boot, drei Fluchtfilme, Werkzeuge, drei Alien-Waffen samt Aufgaben, Zeichen, Texte, Klang.

Jede Sitzung baut NUR ihren Teil. Eine fünfte (die Hauptsitzung) führt alles zusammen, testet und liefert aus. Damit das ohne Streit geht:
- Maße nur aus `wildgarten.ts` lesen, nie abschreiben. Ändern darf sie nur „Regeln“. Passt etwas nicht, im Bericht sagen und mit der jetzigen Zahl weiterbauen.
- Neues in NEUE Dateien (Client: Ordner `packages/client/src/schuhkarton/jagd/modelle/wildgarten/`), in vorhandene nur kleine Haken von wenigen Zeilen.
- Namen, die alle benutzen: Ausgänge `eichhorn`, `maeher`, `papierboot`; Werkzeuge `nuss`, `laserzelle`, `kurbel`; Waffen des Alien, die sie wieder zumachen:
  `harz` (Harzspritze klebt das Astloch vom Eichhörnchen zu), `dornen` (Dornenwerfer lässt die Schneise zuwachsen), `biber` (Stammkanone schießt den Damm wieder zu).
- Wer Namen braucht, die „Regeln“ erst anlegt: selbst genauso in den Typen ergänzen (nur die Zeile), das führt die Hauptsitzung zusammen.

## Arbeitsweise

- Alles deutsch: Bezeichner, Kommentare (sie sagen, WARUM), Commits, Texte im Spiel; Spieltexte zusätzlich englisch. Keine Personennamen, keine Modellnamen.
- Kern: deterministisch, kein `Math.random`/`Date`/`performance`, kein `let` auf Modulebene. Bild: nichts darf in einer Ebene mit etwas anderem liegen
  (`modelle/flackern.test.ts`), Polster und Körper oben geschlossen, Grenzen für Dreiecke in `modelle/haus.test.ts`; was weit weg ist, wird nicht gezeichnet.
- Stil: gezeichnetes Bilderbuch wie der Rest (Anstrich, Linien, Muster aus `modelle/formen.ts`), dazu Sci-Fi mit Witz. Alles soll sich bewegen und lebendig sein,
  liebevoll bis ins Kleine. Sieh dir vorher Garten, Terrarium, Bad und Tropfstadt im Bild an, daran wird es gemessen.
- Es ist ein Handyspiel: hochkant 390x844 zuerst. Ein altes iPhone muss es zeichnen können.
- Bilder: `auftrag/vorschau.sh node auftrag/foto.cjs <szenen.cjs> <name,…>` legt `bild/<name>-<i>.png` an. Eine Szene ist
  `module.exports = { baum: { q: 'rolle=mensch&menschen=2&lage=ort&x=3&y=0&z=70&ax=3&az=69', m: '390x844', z: [1], js: '{ kam(t,g){ return {x:0,y:4,z:66,zx:3,zy:3,zz:78,f:50} } }' } }`
  (`q` für `jagd/proben/runde.html`, `m` Bildmaß, `z` Sekunden, `kam` feste Kamera oder weglassen; höchstens 4 Menschen). SIEH dir jedes Bild an und bessere nach,
  bis es wirklich schön ist. Bilder und Szenendateien nicht ins Repo.
- Prüfen: Kern `cd packages/schuhkarton-kern && npx tsc -p . && cd dist/test && node --test jagd-<name>.test.js`; Client `npx tsc --noEmit` in `packages/client` und
  `npx vitest run <datei>`. Nur Tests des Spiels, die deine Änderung treffen kann; am Ende einmal `npm run build`.
- Kein Pull Request, kein Merge, nie nach `main` oder `staging`. Nur auf den eigenen Arbeitszweig dieser Sitzung hochladen, gern früh und mehrmals.
- Der Ordner `auftrag/` bleibt, wie er ist, er wird nicht ausgeliefert.
- Docs: deinen Absatz in `docs/SCHUHKARTON.md` unter einer Überschrift „### Der Wildgarten“ mit deinem Teil als Unterpunkt.

Am Ende kurz berichten: Zweig, Commit, was fertig ist, was geprüft wurde, was fehlt, und welche Haken die Hauptsitzung noch verbinden muss.
