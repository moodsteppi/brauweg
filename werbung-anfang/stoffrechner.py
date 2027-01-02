"""Rechnet die Decke einmal vor und legt sie in stoff.npz ab, damit jedes Bild für sich gerechnet werden kann.

python stoffrechner.py   (rund eine Minute)
Alles im Raum des Betts: Ursprung am Boden unter der Bettmitte, Kopfende −x.
"""
import os
import sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bettszene as bs  # noqa: E402
from grund import kapsel, kurve, mische, stufe, v  # noqa: E402

FORM, HALB = (40, 48), (0.66, 0.8)
BX, BY, OBEN = 0.86, 0.51, 0.565


def kasten(P):
    """Bett samt Matratze: gerundeter Quader."""
    q = np.abs(P - v(0.0, 0, OBEN / 2)) - v(BX - 0.05, BY - 0.05, OBEN / 2 - 0.05)
    return np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0) - 0.05


class Decke:
    def __init__(self, p):
        self.p, self.v = p.copy(), np.zeros_like(p)
        n, m = FORM
        nr = np.arange(n * m).reshape(n, m)
        gx, gy = 2 * HALB[0] / (n - 1), 2 * HALB[1] / (m - 1)
        gr = []
        def dazu(a, b, l, hart):
            gr.append((a.ravel(), b.ravel(), l, hart))
        for s in (0, 1):
            dazu(nr[s:-1:2], nr[s + 1::2][:nr[s:-1:2].shape[0]], gx, 1.0)
            dazu(nr[:, s:-1:2], nr[:, s + 1::2][:, :nr[:, s:-1:2].shape[1]], gy, 1.0)
            for q in (0, 1):
                a, b = nr[s:-1:2, q:-1:2], nr[s + 1::2, q + 1::2]
                k = (min(a.shape[0], b.shape[0]), min(a.shape[1], b.shape[1]))
                dazu(a[:k[0], :k[1]], b[:k[0], :k[1]], np.hypot(gx, gy), 0.35)
                a, b = nr[s + 1::2, q:-1:2], nr[s:-1:2, q + 1::2]
                k = (min(a.shape[0], b.shape[0]), min(a.shape[1], b.shape[1]))
                dazu(a[:k[0], :k[1]], b[:k[0], :k[1]], np.hypot(gx, gy), 0.35)
        for s in range(6):
            a = nr[s::6]
            b = nr[s + 3::6]
            k = min(len(a), len(b))
            dazu(a[:k], b[:k], 3 * gx, 0.12)
            a, b = nr[:, s::6], nr[:, s + 3::6]
            k = min(a.shape[1], b.shape[1])
            dazu(a[:, :k], b[:, :k], 3 * gy, 0.12)
        self.gr = gr

    def stossen(self, p, alt, koerper, haut=0.018):
        tiefen = [(kasten, None)] + [((lambda P, k=k: kapsel(P, *k)), None) for k in koerper]
        for d, _ in tiefen:
            a = d(p)
            i = np.where(a < haut)[0]
            if len(i):
                q = p[i]
                e = 1e-3
                n = np.stack([d(q + v(e, 0, 0)) - d(q - v(e, 0, 0)), d(q + v(0, e, 0)) - d(q - v(0, e, 0)), d(q + v(0, 0, e)) - d(q - v(0, 0, e))], 1)
                n /= np.maximum(1e-9, np.linalg.norm(n, axis=1))[:, None]
                tief = (haut - a[i])[:, None]
                p[i] += n * tief
                # Reibung: Stoff auf Filz rutscht kaum.
                w = p[i] - alt[i]
                w -= n * (w * n).sum(1)[:, None]
                p[i] -= w * 0.6
        u = p[:, 2] < 0.02
        p[u, 2] = 0.02
        return p

    def schritt(self, dt, pins, koerper, teile=10, runden=10, luft=1.6):
        h = dt / teile
        for s in range(teile):
            alt = self.p.copy()
            self.v[:, 2] -= 20 * h
            self.v *= np.exp(-luft * h)
            p = self.p + self.v * h
            pi, po = pins(s / teile) if pins else (None, None)
            for _ in range(runden):
                if pi is not None:
                    p[pi] = po
                for a, b, l, hart in self.gr:
                    d = p[b] - p[a]
                    w = np.maximum(1e-9, np.linalg.norm(d, axis=1))[:, None]
                    k = d * (0.5 * hart * (w - l) / w)
                    p[a] += k
                    p[b] -= k
            p = self.stossen(p, alt, koerper)
            if pi is not None:
                p[pi] = po
            self.v = np.clip((p - alt) / h, -9, 9)
            self.p = p


def flach(z=0.0):
    n, m = FORM
    x, y = np.meshgrid(np.linspace(-HALB[0], HALB[0], n), np.linspace(-HALB[1], HALB[1], m), indexing='ij')
    return np.stack([x, y, 0 * x + z], -1).reshape(-1, 3)


FPS = 12
# Weg der Hand mit dem karierten Flicken, Mitte der gegriffenen Kante (E3, Bilder 72 bis 90)
WEG_KARO = [(0.0, (1.12, -2.1, 2.42)), (0.72, (1.05, -2.05, 2.45)), (1.0, (0.4, -1.1, 1.75)), (1.28, (0.2, 0.15, 1.2)), (1.5, (0.18, 0.66, 0.68))]
WEG_PUNKT = [(0.0, (-0.42, -2.1, 2.42)), (0.66, (-0.4, -2.1, 2.44)), (1.05, (-1.6, -1.9, 4.6))]


def weg(w, t):
    return kurve(t, w) + v(0.02 * np.sin(t * 9), 0, 0.02 * np.sin(t * 7 + 1))


def griff(ort, n=13):
    """Die gegriffenen Punkte: ein Stück der hinteren Kante, zwischen den Fingern leicht gerafft."""
    a, m = FORM
    mitte = a // 2
    i = np.arange(mitte - n, mitte + n + 1)
    idx = np.r_[i * m + m - 1, i * m + m - 2]
    gx, gy = 2 * HALB[0] / (a - 1), 2 * HALB[1] / (m - 1)
    x = (i - mitte) * gx * 0.93
    w = 0.03 * np.sin((i - mitte) * 0.9)
    o = np.stack([x, w, 0 * x], 1)
    return idx, np.r_[o, o - v(0, 0, gy)] + ort


def rechne():
    aus = {}
    # E3: beide Flicken hängen, der karierte wird über das Bett gezogen.
    for name, w in (('karo', WEG_KARO), ('punkt', WEG_PUNKT)):
        p = flach()
        q = np.stack([p[:, 0], 0.02 * np.sin(p[:, 0] * 11) + 0.01 * np.sin(p[:, 1] * 7), p[:, 1] - HALB[1]], 1) + weg(w, 0)
        d = Decke(q)
        for _ in range(34):
            d.schritt(1 / 24, lambda u: griff(weg(w, 0)), [], luft=4)
        bilder = []
        for b in range(20):
            bilder.append(d.p.copy())
            t = b / FPS
            d.schritt(1 / FPS, (lambda u, t=t: griff(weg(w, t + u / FPS))) if t < 1.5 or name == 'punkt' else None, [])
        aus[name] = np.array(bilder, np.float32)
        if name == 'karo':
            for _ in range(20):
                d.schritt(1 / 24, None, [], luft=6)
            aus['liegt'] = d.p.astype(np.float32)
    # Nacht: Die Decke liegt auf ihm, dann setzt er sich auf.
    p = flach(1.05)
    p[:, 0] += 0.36
    d = Decke(p)
    k = bs.glieder(13.6)
    for _ in range(40):
        d.schritt(1 / 24, None, k, luft=5)
    a, m = FORM
    # Der Saum am Kopfende hängt an den Händen.
    def halten(t):
        l, r = bs.haende(t)
        j = [int(m / 2 + s * 0.1 / (2 * HALB[1] / (m - 1))) for s in (1, -1)]
        idx = np.array([j[0], j[0] + m, j[1], j[1] + m])
        return idx, np.array([l, l + v(0.03, 0, 0), r, r + v(0.03, 0, 0)]) + v(0, 0, -0.01)
    start = d.p.copy()
    for i in range(24):
        idx, z = halten(13.6)
        d.schritt(1 / 24, lambda u, i=i: (idx, mische(start[idx], z, stufe(0, 20, i + u))), k, luft=5)
    bilder = []
    for b in range(163, 276):
        t = b / FPS
        bilder.append(d.p.copy())
        d.schritt(1 / FPS, lambda u, t=t: halten(t + u / FPS), bs.glieder(t + 0.5 / FPS), teile=14, luft=3)
    aus['nacht'] = np.array(bilder, np.float32)
    return aus


if __name__ == '__main__':
    import time
    t = time.time()
    a = rechne()
    np.savez_compressed(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'stoff.npz'), **{k: x.astype(np.float16) for k, x in a.items()})
    print({k: x.shape for k, x in a.items()}, round(time.time() - t, 1), 's')
