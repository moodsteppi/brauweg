"""Der Mensch im Bett: eine Bewegung, die Stoffrechnung und Bild gemeinsam benutzen. Ort im Raum des Betts (Kopfende −x)."""
import numpy as np
from grund import *

LIEGEFLAECHE = 0.565
HUEFTE = v(-0.02, 0, LIEGEFLAECHE + 0.085)
AUF, SITZ = 18.15, 18.75  # so lange richtet er sich auf


def winkel(t):
    """Neigung des Rumpfs in Grad: 8 = liegt, 72 = sitzt."""
    if t < AUF:
        return 9 + 0.8 * np.sin(t * 2.1)
    return 9 + 66 * stufe(AUF, SITZ, t) + 5 * np.sin((t - SITZ) * 5) * np.exp(-(t - SITZ) * 4) * (t > SITZ)


def rumpf(t):
    w = R(winkel(t))
    return v(-np.cos(w), 0, np.sin(w))


def glieder(t):
    """Kapseln (a, b, r) des Körpers unter der Decke."""
    r = rumpf(t)
    h = HUEFTE
    atem = 0.006 * np.sin(t * 2.4)
    return [(h, h + r * 0.24, 0.1 + atem, 0.1 + atem), (h + (0, 0.06, 0.01), (0.33, 0.07, h[2] - 0.01), 0.085, 0.07), (h - (0, 0.06, -0.01), (0.33, -0.07, h[2] - 0.01), 0.085, 0.07),
            ((0.36, 0.085, h[2] - 0.01), (0.37, 0.09, h[2] + 0.08), 0.085, 0.07), ((0.36, -0.085, h[2] - 0.01), (0.37, -0.09, h[2] + 0.08), 0.085, 0.07), ((0.1, 0, h[2] - 0.03), (0.3, 0, h[2] - 0.03), 0.08, 0.08)]


def haende(t):
    """Beide halten den Saum der Decke vor der Brust; im Sitzen sinken sie in den Schoß."""
    s = stufe(AUF, SITZ + 0.15, t)
    r = rumpf(t)
    vor = v(r[2], 0, -r[0])
    a = HUEFTE + r * 0.2 + vor * 0.14
    b = HUEFTE + v(0.14, 0, 0.14)
    m = mische(a, b, s)
    return m + (0, 0.1, 0), m - (0, 0.1, 0)
