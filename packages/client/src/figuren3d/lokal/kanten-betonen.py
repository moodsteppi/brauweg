"""
Kantenlinie zwischen Weiss und Dunkel in ein fertig gerendertes Figurenblatt.

Robin (30.11.2026, am iPhone auf der Buehne): „am Auge und Bauch ist die Linie
im Weiss auch nicht so betont, wie sie sein sollte“. Die gerenderten Pinguine
gehen dort weich von Weiss in Dunkelblau ueber — bei den KI-Figuren steckt der
Verlauf in der Textur, beim Hybrid-Pinguin in den Eckfarben. Gewuenscht ist
eine saubere, leicht abgesetzte Linie wie beim Golf-Pinguin.

**Warum im Bild und nicht am Modell.** Eine Linie in der Textur braeche an
jeder UV-Naht ab (Weiss und Dunkel liegen dort oft auf getrennten Inseln),
eine am Modell muesste fuer jeden Skin einzeln gebaut werden. Im fertigen Bild
ist die Grenze genau das, was man sieht: gleich breit fuer jede Figur und jedes
Bild der Bewegung, und das alte Blatt bleibt der Ausgangspunkt — kein neuer
GPU-Lauf noetig.

Ablauf je Blatt:
  1. dreifach vergroessert Weiss (hell, kaum Farbe) und Dunkel (dunkel) suchen;
     kleine weisse Flecken (Augenglanz, Glanzpunkte auf dem Koerper) zaehlen
     nicht, sonst bekaeme jeder Glanzpunkt einen Ring;
  2. Linie = was nicht Weiss ist, hoechstens `breite` vom Weiss entfernt liegt
     UND an Dunkel grenzt — so bekommt Weiss neben Schnabel, Fliege oder
     Hintergrund keine Linie, und der weiche Uebergang verschwindet unter ihr;
  3. Maske wieder verkleinern (Mittelwert = Kantenglaettung) und mit einem
     tiefen Blau ueberblenden. Der Alphakanal bleibt unangetastet.

Aufruf (venv-sg hat scipy):
  python kanten-betonen.py <eingang.png> <ausgang.png> --kante 384 [--breite 0.0042] [--schaerfen 0.35]
"""

import argparse

import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

ap = argparse.ArgumentParser()
ap.add_argument("eingang")
ap.add_argument("ausgang")
ap.add_argument("--kante", type=int, required=True, help="Zellhoehe des Blatts in Pixeln")
# Linienbreite als Anteil der Zellhoehe: 1,6 px bei 384, 3,2 px bei 768 —
# auf der Buehne am iPhone (Zelle ~900 Geraetepixel) rund 4 px.
ap.add_argument("--breite", type=float, default=0.0042)
ap.add_argument("--farbe", default="1f2335", help="Linienfarbe (tiefer als der Koerper #3e4560)")
ap.add_argument("--deckung", type=float, default=0.92)
ap.add_argument("--schaerfen", type=float, default=0.35, help="Unscharfmaske, 0 = aus")
args = ap.parse_args()
AUF = 3 if args.kante < 600 else 2

# Vergroesserung fuer die Masken — ergibt beim Verkleinern glatte Linienkanten.
# Ab 768 reicht 2: die Linie ist dort schon gut 3 Pixel breit, und 3 kostete
# je Blatt fast vier Minuten.

bild = Image.open(args.eingang).convert("RGBA")
farbe = np.array([int(args.farbe[i : i + 2], 16) / 255.0 for i in (0, 2, 4)], np.float32)


def betone(teil):
    """Eine Zeile des Blatts (Hoehe = Kante). Zeilenweise, weil das ganze Blatt
    dreifach vergroessert ueber eine Milliarde Gleitkommazahlen braeuchte."""
    w, h = teil.size
    g = np.asarray(teil.resize((w * AUF, h * AUF), Image.BILINEAR)).astype(np.float32) / 255.0
    rgb, a = g[..., :3], g[..., 3]
    hell = rgb @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    mx, mn = rgb.max(-1), rgb.min(-1)
    satt = (mx - mn) / np.maximum(mx, 1e-4)

    deckend = a > 0.5
    # Weiss grosszuegig: Die KI-Texturen schattieren das Gesicht bis ins Grau.
    weiss = deckend & (hell > 0.55) & (satt < 0.22)
    # Dunkel heisst hier: das Gefieder — dunkel UND blaustichig. Ohne den
    # Blaustich zaehlten der schwarze Zylinder, die gruene Kappe und jeder
    # graue Schatten unter dem Schnabel mit, und die Linie zoege sich quer
    # durchs Gesicht.
    dunkel = deckend & (hell < 0.40) & (rgb[..., 2] - rgb[..., 0] > 0.04)

    zelle = (args.kante * AUF) ** 2

    def grosse(maske, anteil):
        """Nur Flaechen ab `anteil` der Zelle: Augenglanz, Pupillen, Brillenrand
        und Texturkruemel bekommen sonst je einen eigenen Ring."""
        etiketten, anzahl = ndimage.label(maske)
        if not anzahl:
            return maske
        flaechen = ndimage.sum(maske, etiketten, index=np.arange(1, anzahl + 1))
        behalten = np.zeros(anzahl + 1, bool)
        behalten[1:] = flaechen >= anteil * zelle
        return behalten[etiketten]

    r = args.breite * args.kante * AUF
    # Glaetten (weichzeichnen, bei 0,5 schneiden): Die Grenze in der Textur
    # ist kruemelig, die Linie soll es nicht sein.
    weiss = ndimage.gaussian_filter(grosse(weiss, 0.0009).astype(np.float32), r) > 0.5
    dunkel = ndimage.gaussian_filter(grosse(dunkel, 0.01).astype(np.float32), r) > 0.5

    abstand_weiss = ndimage.distance_transform_edt(~weiss)
    abstand_dunkel = ndimage.distance_transform_edt(~dunkel)
    # Der Uebergang zwischen Weiss und Dunkel ist bei den KI-Figuren mehrere
    # Pixel breit; die Linie deckt ihn ganz und reicht `r` ins Dunkel hinein.
    # Nur dort, wo wirklich Dunkel angrenzt: sonst zoege sich die Linie um
    # jeden Schnabel und jede Fliege.
    linie = deckend & ~weiss & (abstand_weiss <= r * 2.2) & (abstand_dunkel <= r) & (abstand_weiss + abstand_dunkel <= r * 3.2)

    # Zurueck auf Blattgroesse: Mittelwert je AUF x AUF = Deckung mit Kantenglaettung.
    deckung = linie.reshape(h, AUF, w, AUF).mean(axis=(1, 3)).astype(np.float32)
    klein = np.asarray(teil).astype(np.float32) / 255.0
    k = (deckung * args.deckung)[..., None]
    klein[..., :3] = klein[..., :3] * (1 - k) + farbe * k
    return Image.fromarray((np.clip(klein, 0, 1) * 255 + 0.5).astype(np.uint8), "RGBA"), r / AUF


W, H = bild.size
aus = Image.new("RGBA", (W, H))
for oben in range(0, H, args.kante):
    zeile, breite_px = betone(bild.crop((0, oben, W, min(H, oben + args.kante))))
    aus.paste(zeile, (0, oben))

if args.schaerfen > 0:
    # Nur die Farbe schaerfen: eine geschaerfte Alphakante bekaeme einen Saum.
    farbteil = aus.convert("RGB").filter(
        ImageFilter.UnsharpMask(radius=max(1.0, args.kante / 384), percent=int(args.schaerfen * 100), threshold=2)
    )
    aus = Image.merge("RGBA", (*farbteil.split(), aus.getchannel("A")))
aus.save(args.ausgang)
print(f"{args.ausgang}: Linienbreite {breite_px:.1f} px")
