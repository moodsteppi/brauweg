"""Schneidet die gerenderten Teile zu und schreibt sie samt ihren Maßen dorthin, wo die Startseite sie liest (docs/ASSETS-START-KULISSEN.md).

    python3 packages/client/werkzeug/kulisse/teile.py <ordner von teile.cjs> <golf|schuhkarton>

Maße in cqw (ein Hundertstel der Bühnenbreite): `x` ab der Mitte, `y` ab der Unterkante der Bühne, negativ ist darüber.
"""
import json
import sys
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter

ordner, spiel = Path(sys.argv[1]), sys.argv[2]
client = Path(__file__).resolve().parents[2]
ziel = client / f"public/start/gruppe/kulisse/{spiel}"
DPR, MITTE, UNTEN = 3, 225, 663  # wie in teile.cjs und kamera.ts
cqw = lambda px: round(px / 3.9, 3)
masse = {}


def lade(name):
    return Image.open(ordner / f"{name}.png").convert("RGBA")


def lege(name, bilder, kasten, guete=86, faktor=1.0):
    """`kasten` in Renderpunkten; mehrere Bilder ergeben einen waagrechten Streifen."""
    x0, y0, x1, y1 = kasten
    b, h = round((x1 - x0) * faktor), round((y1 - y0) * faktor)
    streifen = Image.new("RGBA", (b * len(bilder), h))
    for i, m in enumerate(bilder):
        streifen.paste(m.crop(kasten).resize((b, h), Image.LANCZOS) if faktor != 1 else m.crop(kasten), (i * b, 0))
    schreibe(name, streifen, x0 / DPR, y0 / DPR, (x1 - x0) / DPR, (y1 - y0) / DPR, guete)
    if len(bilder) > 1:
        masse[name]["bilder"] = len(bilder)


def schreibe(name, bild, x, y, b, h, guete):
    bild.save(ziel / f"{name}.webp", quality=guete, alpha_quality=92, method=6)
    masse[name] = {"x": cqw(x - MITTE), "y": cqw(y - UNTEN), "b": cqw(b), "h": cqw(h)}
    print(f"{name:12} {bild.size} {(ziel / f'{name}.webp').stat().st_size / 1024:.1f} kB {masse[name]}")


def rahmen(*bilder, luft=2):
    k = None
    for m in bilder:
        n = m.getchannel("A").point(lambda a: 255 if a > 8 else 0).getbbox()
        k = n if k is None else (min(k[0], n[0]), min(k[1], n[1]), max(k[2], n[2]), max(k[3], n[3]))
    return (max(0, k[0] - luft), max(0, k[1] - luft), min(bilder[0].width, k[2] + luft), min(bilder[0].height, k[3] + luft))


# Gras und Blätter vertragen weniger Güte als flache Farben, an deren Kanten man Klötzchen sähe.
guete = {"golf": (74, 70), "schuhkarton": (86, 82)}[spiel]
lade("leer").crop((30 * DPR, 0, 420 * DPR, 936 * DPR)).convert("RGB").save(ziel / "buehne-hoch.webp", quality=guete[0], method=6)
lade("leer-quer").convert("RGB").save(ziel / "buehne-quer.webp", quality=guete[1], method=6)

if spiel == "golf":
    f = json.loads((ordner / "masse.json").read_text())["fluegel"]
    # Ein Flügel, viermal: Im Modell stehen sie ungleich, und im Drehen sähe man das als Eiern. Maße ab der Nabe in Renderpunkten.
    roh = lade("fluegel")
    mx, my, r = roh.width / 2, roh.height / 2, 560
    kontur = [(-10, 10), (22, -32), (76, -124), (74, -152), (225, -374), (280, -490), (495, -345), (495, -240), (296, -130), (146, -26), (127, -30), (127, -48), (108, -52), (56, -20), (40, -4)]
    gross = Image.new("L", (r * 8, r * 8))
    ImageDraw.Draw(gross).polygon([((x + r) * 4, (y + r) * 4) for x, y in kontur], fill=255)
    einer = roh.crop((round(mx - r), round(my - r), round(mx + r), round(my + r)))
    einer.putalpha(ImageChops.multiply(einer.getchannel("A"), gross.resize((r * 2, r * 2), Image.LANCZOS)))
    alle = Image.new("RGBA", einer.size)
    for w in range(4):
        alle.alpha_composite(einer.rotate(90 * w))
    scheibe = Image.new("L", (r * 8, r * 8))
    ImageDraw.Draw(scheibe).ellipse([(r - 43) * 4, (r - 43) * 4, (r + 43) * 4, (r + 43) * 4], fill=255)
    nabe = roh.crop((round(mx - r), round(my - r), round(mx + r), round(my + r)))
    nabe.putalpha(ImageChops.multiply(nabe.getchannel("A"), scheibe.resize((r * 2, r * 2), Image.LANCZOS)))
    alle.alpha_composite(nabe)
    je = f["seite"] / roh.width  # Einheiten des Modells je Renderpunkt
    halb = r * je * (f["a"] + f["d"]) / f["seite"]  # halbe Breite auf der Seite
    gr = round(halb * 2 * DPR)
    schreibe("fluegel", alle.resize((gr, gr), Image.LANCZOS), f["x"] - halb, f["y"] - halb, 2 * halb, 2 * halb, 84)

    for n in ("pinguin-l", "pinguin-r", "schlaeger", "ball", "ballschatten"):
        m = lade(n)
        lege(n, [m], rahmen(m))
    wehen = [lade(f"fahne_{i}") for i in range(16)]
    lege("fahne", wehen, rahmen(*wehen, luft=9))

    # Davor: nur was Flügel und hüpfende Pinguine verdecken kann.
    vorn, maske = lade("vorn"), Image.new("L", (roh.width, roh.height))
    d = ImageDraw.Draw(maske)
    d.ellipse([(f["x"] - halb - 2) * DPR, (f["y"] - halb - 2) * DPR, (f["x"] + halb + 2) * DPR, (f["y"] + halb + 2) * DPR], fill=255)
    for n in ("pinguin-l", "pinguin-r"):
        x0, y0, x1, y1 = rahmen(lade(n))
        d.rectangle([x0 - 12, y0 - 60, x1 + 12, y1 + 6], fill=255)
    vorn.putalpha(ImageChops.multiply(vorn.getchannel("A"), maske))
    lege("vorn", [vorn], rahmen(vorn), 78)

    # Der Rasen vor dem Loch: Dahinter verschwindet der Ball. Mitte und Halbachsen des Lochs wie in golf.ts.
    lx, oben, unten = (293 + 30) * DPR, (150 + 700 * 2.34 / 7.62 + 87.5) * DPR, (150 + 700 * 2.34 / 7.28 + 87.5) * DPR
    rx, mitte = 0.17 * 700 / 7.45 * DPR, (oben + unten) / 2
    rasen, maske = lade("vorn"), Image.new("L", (roh.width, roh.height))
    d = ImageDraw.Draw(maske)
    d.rectangle([lx - rx - 8, mitte, lx + rx + 8, mitte + 84], fill=255)
    d.ellipse([lx - rx, oben, lx + rx, unten], fill=0)
    rasen.putalpha(ImageChops.multiply(rasen.getchannel("A"), maske))
    lege("lochrand", [rasen], rahmen(rasen, luft=0))
    masse["loch"] = {"x": cqw(lx / DPR - MITTE), "y": cqw(mitte / DPR - UNTEN)}
else:
    rand = 0
    kopf = lade("kopf")
    # Unter dem Kartonrand sieht man ihn nie; ein Streifen Zugabe, weil er sich hebt.
    b = rahmen(kopf)
    zu = (150 + 700 * 0.58 / 10.0 + 87.5) * DPR + 60
    kopf.paste((0, 0, 0, 0), (0, round(zu), kopf.width, kopf.height))
    lege("kopf", [kopf], rahmen(kopf))
    augen = [lade(f"augen_{n}") for n in ("ruhig", "links", "rechts", "vorn", "ruhig+halb", "ruhig+zu")]
    # Nur was sich zwischen den Blicken ändert; ringsum bleibt Luft, sonst blitzte beim Wiegen der Rand des Nachbarbilds durch.
    anders = Image.new("L", augen[0].size)
    for m in augen[1:]:
        anders = ImageChops.lighter(anders, ImageChops.difference(augen[0].convert("RGB"), m.convert("RGB")).convert("L").point(lambda a: 255 if a > 6 else 0))
    anders = anders.filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(1.5))
    for m in augen:
        m.putalpha(ImageChops.multiply(m.getchannel("A"), anders))
    lege("augen", augen, rahmen(*augen, luft=9))
    for n in ("fuehler-l", "fuehler-r", "finger-00", "finger-01", "finger-02"):
        m = lade(n)
        lege(n, [m], rahmen(m))
    masse["rand"] = {"y": cqw(150 + 700 * 0.58 / 10.0 + 87.5 - UNTEN)}

(client / f"src/startseite/kulisse-{spiel}.json").write_text(json.dumps(masse, indent=1) + "\n")
for n in ("buehne-hoch", "buehne-quer"):
    print(n, (ziel / f"{n}.webp").stat().st_size // 1024, "kB")
