# Schuhkarton: das Riesenhaus

Der Bauplan zu diesem Umbau. Die Regeln danach stehen in [`SCHUHKARTON.md`](SCHUHKARTON.md); weicht etwas ab, gilt die Doku.

## Was sich ändert und warum

1. **Das kleine Haus steht im großen.** Die Menschen beginnen in ihrem kleinen Haus, und das steht im Wohnzimmer des Alien. Sie brechen aus
   und kommen im Riesenhaus heraus: vier Zimmer im Ring, mit einem Sofa wie einem Berg und Tischbeinen wie Säulen. Das Alien läuft darin
   herum, durch seine Türen von Zimmer zu Zimmer.
2. **Greifen ist leicht.** Einmal tippen genügt: Die Hand schießt hin, nimmt, wer dort zu sehen ist, und zielt dorthin, wo er gleich ist. Sie
   liegt genau unter dem Finger und ist durchsichtig, solange sie schwebt. Wer in die Hand gerät, wird von allein ins Glas geworfen, sobald
   sie darüber ist.
3. **Faustschlag.** Eine Schockwelle wirft alle in der Nähe um, auch wer sich versteckt. Danach kann die Hand fast sofort greifen.
   Dafür dauert es lange bis zum nächsten Schlag.
4. **Zerstörung.** Was unter der Faust steht, geht kaputt und bleibt es: Tische, Betten, Kartons, Stücke der Wände vom kleinen Haus. Im
   Boden bleiben Dellen mit Rissen.
5. **Mehr Geheimwege** als Ausgleich: fünf Gänge unter dem Boden und vier Mauselöcher durch die dicken Mauern.
6. **Pannen statt Zwang.** Im Haus geht etwas kaputt und stört nur das Alien: das Licht, der Herd, der Kessel, eine Fliege, nasse Socken. Es
   darf bleiben und damit leben. Heil wird es erst, wenn es hingeht und das Minispiel schafft.

## Der Vertrag (Kern)

Alles steht in `packages/schuhkarton-kern/src/jagd/`; die Zahlen in `werte.ts`, die Orte in `arena.ts`.

- `arena.ts`: `INNEN` 68 × 46, `KLEINHAUS`, `MAUER`/`MAUERN` (dicke Innenmauern über Kreuz, 12 hoch), `TUEREN` (vier, je 8 breit),
  `MAUSELOECHER` (vier), `WAENDE` (das kleine Haus in Stücken; Nummer = Stelle in `sicht.waende`), `OEFFNUNG`, `MOEBEL` mit den Riesenmöbeln,
  `HOCHPLATTEN` (Tischplatten hoch über allem, nur Bild), `GLAESER` (vier), `STATIONEN` (wo das Alien was repariert), `DINGE` mit den neuen
  Arten `schuh`, `tasse`, `kissen`, `DURCHGAENGE` (0–4 Bretter, 5 Klappe, 6 Fenster, 7 Luke, 8 Gitter). `raumBei` nennt eines der vier
  Zimmer, `freieSicht(a, b)` sagt, ob eine Mauer dazwischen steht, `handweg` führt durch die Türen. `festmacher()` nimmt jetzt den ganzen Stand
  `{ dinge, waende }`.
- Aktionen des Alien: `{art:'hand', x, z}` führt nur; `{art:'greifen', x, z}` packt zu oder legt ab (einmal, nichts wird gehalten);
  `{art:'schlag'}`; `{art:'reparieren', spiel}`; `{art:'spiel', …}` wie bisher.
- Sicht: `alien.geste` neu `schlagen`; `alien.schlag` (`{x,y,z,seit,dauer}`, solange die Faust ausholt); `alien.anlauf` mit `mensch`;
  `alien.pannen` (`{spiel, seit}[]`, sieht jeder); `alien.pflicht` nur noch `geht`/`weg`/`kommt`, sonst `null`; `alien.eigen` mit
  `griffPause` und `schlagPause`. `waende` (0 = heil, sonst seit wann kaputt), `krater` (`{x,y,z,um}[]`), `dinge[].lage` neu `kaputt`,
  Zustand der Menschen neu `geworfen`, `lauffigur.liegt`.
- Ereignisse: neu `schlagAnlauf`, `schlag` (mit `dinge`, `waende`), `geworfen`, `panne`, `behoben`; `alienRuf` gibt es nicht mehr.
- `PROTOKOLL` ist 5.

## Die Pannen

| Spiel | Was los ist | Was es das Alien kostet |
|---|---|---|
| `kabel` | Das Licht ist aus. | Halber Lichtkreis. Die Menschen sehen so gut wie vorher. |
| `suppe` | Sie brennt an, alles voller Rauch. | Etwas weniger Licht, keine Spuren am Boden. |
| `kessel` | Er pfeift ohne Ende. | Es hört nichts mehr. |
| `fliege` | Sie kitzelt. | Jede Pause der Hand dauert länger. |
| `socken` | Nass: kalte Füße. | Es ist langsamer. |
