#!/usr/bin/env python3
"""Begrünt die Umgebung des Brauwegs in den Raid-Weltdaten.

Zwei Schritte, beide nur an Daten (kein Code):
1. Bodenkarte (`kacheln/*_boden.png`): Flächen ohne Klasse (0, im Spiel Betonplatten), auf denen das Luftbild
   Garten zeigt, werden Gras (4). Büschel, Sträucher und Hecken setzt `rasen.ts` dort von selbst.
2. `welt/baeume.json`: Alleebäume in den Lücken am Brauweg, Garten- und Parkbäume in den Grünflächen.

Aufruf im Wurzelordner, immer auf den unveränderten Daten:  python3 werkzeug/brauweg_begruenen.py
Braucht numpy, scipy und Pillow. Der Zufall ist fest, das Ergebnis also wiederholbar.
"""
import gzip, json, math, struct, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

RAID = Path(__file__).resolve().parent.parent / 'packages/client/public/raid'
KACHEL, N, X0, Y0 = 250, 512, -1000, -1000
I, J = range(0, 4), range(0, 5)          # Kacheln x -1000…0, y -1000…250
S = N / KACHEL                           # Pixel je Meter
UMKREIS = 200                            # Meter um den Brauweg
H, B = len(J) * N, len(I) * N
OBEN = Y0 + len(J) * KACHEL

px = lambda x, y: ((x - X0) * S, (OBEN - y) * S)
welt = lambda c, r: (X0 + (c + .5) / S, OBEN - (r + .5) / S)
lage = lambda i, j: (slice((len(J) - 1 - j) * N, (len(J) - j) * N), slice(i * N, (i + 1) * N))

# Karten zusammensetzen
roh, luft = np.zeros((H, B), np.uint8), np.zeros((H, B, 3), np.float32)
for i in I:
    for j in J:
        roh[lage(i, j)] = np.array(Image.open(RAID / f'kacheln/{i}_{j}_boden.png'))[..., 0]
        luft[lage(i, j)] = np.array(Image.open(RAID / f'kacheln/{i}_{j}.jpg').convert('RGB').resize((N, N), Image.BOX))
klasse = roh % 16

# Hausgrundrisse
d = (RAID / 'welt/grundrisse.grk').read_bytes()
if d[:2] == b'\x1f\x8b': d = gzip.decompress(d)
kopf = struct.unpack('<I', d[4:8])[0]
felder = json.loads(d[8:8 + kopf])['felder']
def feld(n, t):
    f = felder[n]; return np.frombuffer(d, t, f['anzahl'], 8 + kopf + f['offset'])
rpos, rstart = feld('rpos', '<f4').reshape(-1, 2), feld('rstart', '<u4')
ende = np.append(rstart[1:], len(rpos))
if ende.max() > len(rpos) or (np.diff(rstart.astype(np.int64)) < 0).any(): sys.exit('rstart passt nicht zu rpos')
bild = Image.new('1', (B, H)); z = ImageDraw.Draw(bild)
for a, e in zip(rstart, ende):
    p = rpos[a:e]
    if len(p) > 2 and p[:, 0].max() > X0 and p[:, 0].min() < 0 and p[:, 1].min() < OBEN:
        z.polygon([px(*q) for q in p.tolist()], fill=1)
haus = np.array(bild)

# Umkreis um den Brauweg
strassen = json.loads((RAID / 'welt/strassen.json').read_text())
brauweg = [s['p'] for s in strassen if s.get('n') == 'Brauweg' and s['k'] == 'residential']
bild = Image.new('1', (B, H), 1); z = ImageDraw.Draw(bild)
for p in brauweg: z.line([px(*q) for q in p], fill=0)
nah = nd.distance_transform_edt(np.array(bild)) / S
zone = nah < UMKREIS

# 1. Gärten: im Luftbild farbig statt grau (Asphalt, Flachdach), Rauschen über 2,5 m geglättet
r, g, b = (nd.uniform_filter(luft[..., k], 5) for k in range(3))
garten = (g > b * 1.07) & (r < g * 1.12) & (g < 175)
garten = nd.binary_opening(nd.median_filter(garten, 5), iterations=2)
teile, _ = nd.label(garten)
garten = np.where(teile > 0, np.bincount(teile.ravel())[teile] > 40 * S * S, False)
neu = garten & zone & (klasse == 0) & ~nd.binary_dilation(haus, iterations=1)
klasse2 = np.where(neu, 4, klasse)

# 2. Bäume
baeume = json.loads((RAID / 'welt/baeume.json').read_text())
alt = [(q[0], q[1]) for q in baeume]
raster = {}
def merken(x, y): raster.setdefault((int(x // 10), int(y // 10)), []).append((x, y))
for q in alt: merken(*q)
def abstand(x, y):
    i, j = int(x // 10), int(y // 10)
    return min((math.hypot(x - a, y - c) for u in (-1, 0, 1) for v in (-1, 0, 1) for a, c in raster.get((i + u, j + v), [])), default=99)
gras = np.isin(klasse2, (4, 10))
zumHaus = nd.distance_transform_edt(~haus) / S
zumRand = nd.distance_transform_edt(gras) / S
def an(karte, x, y):
    c, r = px(x, y); c, r = int(c), int(r)
    return karte[r, c] if 0 <= r < H and 0 <= c < B else 0

allee = []
for p in brauweg:
    rest = 4.0
    for (xa, ya), (xb, yb) in zip(p, p[1:]):
        l = math.hypot(xb - xa, yb - ya)
        if not l: continue
        ux, uy = (xb - xa) / l, (yb - ya) / l
        while rest < l:
            for seite in (-1, 1):
                t = 2.0
                while t < 9 and an(klasse2, xa + ux * rest - uy * seite * t, ya + uy * rest + ux * seite * t) in (1, 7): t += .25
                x, y = xa + ux * rest - uy * seite * (t + .8), ya + uy * rest + ux * seite * (t + .8)
                if t < 9 and an(klasse2, x, y) in (0, 2, 4, 11) and an(zumHaus, x, y) > 2.2 and abstand(x, y) > 8:
                    allee.append([round(x, 2), round(y, 2), .95]); merken(x, y)
            rest += 11
        rest -= l

# Gehölz im Luftbild: dunkel und unruhig; heller, glatter Rasen (Sportwiese) bleibt offen
hell = luft.mean(2)
m = nd.uniform_filter(hell, 9)
unruhe = np.sqrt(np.maximum(nd.uniform_filter(hell ** 2, 9) - m ** 2, 0))
dichte = np.clip((unruhe - 9) / 16, 0, 1) * np.clip((150 - m) / 60, .15, 1)
zufall = np.random.default_rng(1912)
garten_b = []
rr, cc = np.nonzero(gras & zone & (zumHaus > 3.2) & (zumRand > 1.6))
for k in zufall.permutation(len(rr)):
    dd = dichte[rr[k], cc[k]]
    if zufall.random() > .02 + .5 * dd: continue
    x, y = welt(cc[k], rr[k])
    if abstand(x, y) < 6.5 + 7 * (1 - dd): continue
    eng = zumHaus[rr[k], cc[k]] < 5.5
    garten_b.append([round(x, 2), round(y, 2), round(float(zufall.uniform(.5, .7) if eng else zufall.uniform(.7, 1.12)), 2)]); merken(x, y)

# Baumform festschreiben: baeume.ts macht aus Bäumen mit sechs oder mehr Nachbarn in 18 m teils Fichten. Durch die neuen
# Gartenbäume träfe das auch die alten Bäume und die Allee. Gleiche Rechnung wie dort, ohne die Nadelbaum-Regel.
def nachbarn(liste):
    a = np.array([q[:2] for q in liste]); from scipy.spatial import cKDTree
    b = cKDTree(a); return [len(n) - 1 for n in b.query_ball_point(a, 18)]
def festlegen(q):
    x, y, f = q[0], q[1], q[2] if len(q) > 2 else 1
    if len(q) > 3: return q
    eins = lambda v: abs(math.fmod(v, 1))
    if f <= 1.2 and abs(math.sin(x * .917 + y * .311) * 5531) % 1 < .1: return q  # Birke, bleibt ohnehin
    feld = abs(math.sin(math.floor(x / 50) * 7.13 + math.floor(y / 50) * 3.71) * 1000) % 1
    form = 2 if f > 1.2 else 0 if feld < .5 else 1 if feld < .75 else 2
    # Form 0 gilt in baeume.ts als „nicht fest“, dort würfelt es die Größe weiter selbst
    return [x, y, f if form == 0 else round((.75 + eins(math.sin(x * 12.9898 + y * 78.233) * 43758.5453) * .55) * f, 3), form]
baeume = [festlegen(q) if n < 6 and an(nah, *q[:2]) and an(nah, *q[:2]) < UMKREIS + 20 else q for q, n in zip(baeume, nachbarn(baeume))]
allee = [festlegen(q) for q in allee]
garten_b = [festlegen(q) if an(nah, *q[:2]) < 18 else q for q in garten_b]

# Schreiben: nur geänderte Kacheln, obere vier Bits (Fahrbahnanteil) bleiben
aus = np.where(neu, (roh & 0xF0) | 4, roh).astype(np.uint8)
for i in I:
    for j in J:
        if neu[lage(i, j)].any():
            datei = RAID / f'kacheln/{i}_{j}_boden.png'
            a = np.array(Image.open(datei)); a[..., 0] = aus[lage(i, j)]  # G und B tragen andere Angaben
            Image.fromarray(a).save(datei, optimize=True)
            print('Kachel', i, j, round(neu[lage(i, j)].sum() / S / S), 'm² neu grün')
(RAID / 'welt/baeume.json').write_text(json.dumps(baeume + allee + garten_b, separators=(',', ':')))
print(f'{len(allee)} Alleebäume, {len(garten_b)} Garten-/Parkbäume, vorher {sum(bool(an(zone, *q)) for q in alt)} im Umkreis')
