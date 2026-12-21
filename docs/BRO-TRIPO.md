# Der Bro und seine Skins aus Tripo (07.12.2026)

Robin, 07.12.2026: „V2 wird der Default-Bro … wie Fall Guys: immer V2, dann mit
Designs und Farben variieren, aber die Charakterform bleibt.“ Danach: „base Skin und
die beiden als 3 Skins, die bisherigen können raus“, und die Emotes in echtem 3D
statt als gemalte 2D-Posen.

## Was im Client steht

| Skin | Kennung | Blätter |
|---|---|---|
| Standard-Bro | `skin-basis` | `public/start/gruppe/{figuren,portraits}/bro.webp`, `buehne/bro/<emote>.webp` |
| Lebkuchen-Bro | `skin-lebkuchen` (300 Edelsteine, selten) | dasselbe unter `lebkuchen` |
| Astronaut | `skin-astronaut` (450 Edelsteine, episch) | dasselbe unter `astronaut` |
| Kuh-Bro | `skin-kuh` (300, selten), Hörner-Haarreif | unter `kuh` |
| Rennfahrer | `skin-rennfahrer` (450, episch), Rennbrille auf der Stirn | unter `rennfahrer` |
| Weihnachts-Bro | `skin-weihnacht` (600, legendär), Zipfelmütze | unter `weihnacht` |

Die letzten drei kamen am selben Abend dazu (Robin: „nochmal 3"), je mit einem
eigenen 3D-Teil (~80 Credits je Teil).

Dazu die Tisch-Blätter `public/kartentisch/pinguine/<name>.webp`
(`kartentisch/tischpinguine.mjs bro lebkuchen astronaut rennfahrer kuh weihnacht`),
die Spind-Vorschau `public/start/spind/vorschau/<name>.webp` und der Kart-Fahrer
`public/kart/fahrer/<name>.glb` (`entwuerfe/kartrennen/bros/kart-bro.py <rig.glb> <ziel.glb> 10000`,
dazu der Name in `FAHRER_SKINS`).

- `startseite/lobby.ts`: `FIGUREN` sind nur noch die Tripo-Bros. Sie stehen immer als
  3D-Bildfolge auf der Bühne (`PINGUIN_2D` führt sie nicht), mit Bühnenblatt in 768
  ohne die Weiche `?pinguin=neu`, und mit eigenem Fußpunkt `FUSS_BRO = 0.92` (die
  Helmkuppel weitet den Ausschnitt).
- Die alten Figuren (eisvogel, robin, mia, tom, lea, jonas) bleiben im Typ `Figur`,
  weil Kartentisch, Kart, Schwimmen und die Proben sie als **Bot-Figuren** zeigen.
  Kaufen oder tragen kann man sie nicht mehr. Ein Konto, das einen alten Skin trägt,
  sieht den Standard-Bro (`figurVonSkin`). Die Zeile in `account_avatar` bleibt.
- Kappe, Brille und Münze passen nicht auf den neuen Kopf: `hatTeile` ist immer
  `false`.

## Wie ein Bro entsteht

Werkstatt: `D:/Claude/entwuerfe/pinguin3d/tripo/` (Originale, GLBs, Probebilder).
Die Skripte liegen hier unter `packages/client/src/figuren3d/lokal/tripo/`.

1. **Form (einmal, Tripo-Credits):** V2 ist ein Tripo-Studio-Modell (HD v3.5,
   `detailed`, 4K-PBR, Mehransicht aus einem codex-Konzeptblatt). Antworten sind GLB
   mit meshopt. Deshalb zuerst `npx @gltf-transform/cli dequantize`, dann
   `v2-normieren.py`: 1,8 m hoch, Blick nach -Y, 400k Flächen.
2. **Skin = nur Textur (ohne Credits):** codex malt das Design auf die vier
   V2-Ansichten (vorn/links/hinten/rechts). `projizieren.py` projiziert sie mit
   genau den Renderkameras auf das V2-Netz und backt sie in dessen UV. Netz, UV und
   Rig bleiben gleich.
   `--rueckfall "#hex"` setzt die Farbe für den Scheitel, den keine Ansicht sieht.
   Tripos `texture_model` haben wir verworfen: Es übernimmt nur die Vorderansicht.
3. **Zubehör, das die Form sprengt:** ein eigenes kleines Tripo-Modell (Helmring,
   Hörner, Mütze, Brille; je ~80 Credits). Der Helmring sitzt mit `helm-setzen.py`,
   alles andere mit `teil-setzen.py` (`--breite`, `--oben|--unten`, `--mitte_y`,
   `--kipp` (negativ kippt die Oberseite nach hinten), `--mass_unten`/`--x_bereich`,
   damit z. B. der Bommel nicht als Unterkante zählt, `--name helm_…`). Die Werte der
   drei Teile stehen in der Werkstatt unter `tripo/skins/teile-werte.txt`. Glas kann Tripo nicht, die Kuppel ist
   eine Kugel in Blender mit dem Material `helmglas` (Alpha 0,05).
4. **Rig:** `riggen-lobby.py --stellvertreter 0.02` mit `punkte/lobby-bro.punkte.json`
   (Astronaut, Kuh, Weihnacht: eigene `lobby-<name>.punkte.json`, Körperhöhe =
   1,8 / Gesamthöhe, weil das Teil übersteht). Bone Heat scheitert am Tripo-Netz (0 von 200k Ecken). Deshalb rechnet
   `--stellvertreter` die Gewichte auf einem Voxel-Abguss und überträgt sie. Teile
   mit dem Namen `helm…` hängen starr am Kopf.
5. **Bildfolgen:** alle **gemeinsam** rendern, damit Ausschnitt und Fußpunkt
   gleich sind:
   `bildfolgen-rendern.mjs --modelle <ordner> --kante 768 --ueberabtastung 1.5 --satz lobby --drehung 94 --grad 4 --belichtung 1.2`.
   Danach `buehnenblatt.mjs <blatt.png> <name> public/start/gruppe` und die
   Porträts aus dem ersten Bild von `stand` (auf 192).
   `--drehung 94 --grad 4` (seit 07.12. abends, Robin: „guckt etwas nach unten und
   zur Seite, das muss gar nicht"): gerade von vorn, Kamera fast auf Augenhöhe.
   Vorher 73/16 – von oben sah man den Scheitel, den keine Ansicht trifft.

`tripo-ansicht.py` rendert eine GLB zum Vergleichen mit Werkstatt-Kamera und -Licht
(Cycles); `--zielhoehe`, `--sicht`, `--mitte_z`, `--versatz` für eigene Leinwände.

## Offen

- Weitere Skin-Ideen: Pirat, Logo-Anstecker.
