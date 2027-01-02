# Werbung Fangjagd: der Anfang (23 Sekunden, 276 Bilder bei 12 je Sekunde)

Stop-Motion-Miniatur, ganz aus Code gebaut: keine fremden Modelle, Bilder oder Schriftzüge.

- `render.py` rechnet Bilder (`--von 0 --bis 91 --ziel ordner`, `bis` ausgeschlossen). Jedes Bild hängt nur von seiner Nummer ab, Vorhandenes wird übersprungen.
- `einstellungen.py` ist das Drehbuch E1 bis E9, `kulisse.py` Karton, Bett und Tisch, `hand.py` und `alien.py` das Alien, `mensch.py` die Figur skin 0, `grund.py` Formen und Werkstoffe.
- `stoff.npz` ist die vorgerechnete Decke; `stoffrechner.py` erzeugt sie neu (nötig, wenn sich `bettszene.py` ändert).
- `filme.sh <ordner>` macht daraus `E1.mp4` bis `E9.mp4`.

Grenzen der Einstellungen (Bilder): 0, 36, 72, 91, 113, 131, 163, 210, 233, 276.

Einrichten: `uv venv --python /usr/bin/python3.11 bl && VIRTUAL_ENV=$PWD/bl uv pip install --no-cache bpy==4.5.18`

Der Karton ist 8 × 6 × 3,8 statt 8 × 8 × 4,1 wie im Spiel: Quadratisch liest man ihn von außen nicht als Schuhkarton.
