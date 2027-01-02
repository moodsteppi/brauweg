"""Selbst gebaute Klänge für die Tonspur der Fangjagd. Nur numpy, kein Zufall ohne Saat: Jeder Lauf ergibt dieselben Zahlen.

`fangjagd-klang-bauen.py` legt sie als Schichten unter die Aufnahmen. Gebaut wird hier, wovon es keine freie Aufnahme gibt oder was eine Aufnahme nicht
hergibt: Sirenen, ein Motor nach Zündungen, eine Rakete, Stimmen, tiefe Schläge, Luftzüge.

Jede Funktion gibt eine Mono-Spur in 44100 Hz zurück. Bahnen sind Listen aus (Zeit in s, Wert).
"""
import numpy as np

RATE = 44100
ZWEIPI = 2 * np.pi


def bahn(punkte, n):
    """Ein Wert je Abtastpunkt, dazwischen gerade. Eine einzelne Zahl bleibt stehen."""
    if not isinstance(punkte, (list, tuple)): return np.full(n, float(punkte))
    return np.interp(np.arange(n) / RATE, [p[0] for p in punkte], [p[1] for p in punkte])

def zahl(dauer): return int(dauer * RATE)
def lauf(f): return ZWEIPI * np.cumsum(f) / RATE
def zufall(saat): return np.random.default_rng(saat)
def satt(x, zug): return np.tanh(x * zug) / np.tanh(zug)
def auf_eins(x): return x / (np.abs(x).max() + 1e-12)


# ---------------------------------------------------------------- Rauschen

def farbrauschen(dauer, mitte, breite, huelle, saat):
    """Rauschen, dessen Tonlage wandert. `mitte` in Hz, `breite` in Oktaven (halbe Glocke). So klingen Wind, Dampf und Luftzüge; feste Filter klängen nach Radio."""
    n = zahl(dauer); N, hop = 1024, 256; fenster = np.hanning(N + 1)[:N]
    x = zufall(saat).standard_normal(n + 2 * N); aus = np.zeros(n + 2 * N)
    f = np.maximum(np.fft.rfftfreq(N, 1 / RATE), 20); okt = np.log2(f)
    m, b = np.log2(bahn(mitte, n + 2 * N)), bahn(breite, n + 2 * N)
    for a in range(0, n + N, hop):
        g = np.exp(-0.5 * ((okt - m[max(0, a - N // 2)]) / b[max(0, a - N // 2)]) ** 2)
        # Je Oktave gleich viel Kraft, sonst bestünde alles Breite aus Zischen.
        aus[a:a + N] += np.fft.irfft(np.fft.rfft(x[a:a + N] * fenster) * g / np.sqrt(f / 1000), N) * fenster
    return auf_eins(aus[N:N + n] * bahn(huelle, n))

def knistern(dauer, je_sekunde, lage, klingt, huelle, saat, streut=0.35):
    """Lauter winzige Brüche: Funken, Fasern, Holz. `lage` in Hz, `klingt` in s."""
    z = zufall(saat); n = zahl(dauer); aus = np.zeros(n + zahl(0.2)); h = bahn(huelle, n); dichte = bahn(je_sekunde, n); hz = bahn(lage, n)
    u = 0.0
    while u < dauer:
        i = zahl(u)
        if i >= n: break
        k = klingt * (0.5 + z.random()); m = zahl(min(0.19, k * 7)); t = np.arange(m) / RATE
        ton = hz[i] * 2 ** (streut * z.standard_normal())
        aus[i:i + m] += h[i] * z.random() ** 2 * np.exp(-t / k) * (np.sin(ZWEIPI * ton * t) + 0.7 * z.standard_normal(m)) * np.minimum(1, t / 0.0003)
        u += z.exponential(1 / max(1, dichte[i]))
    return auf_eins(aus[:n])


# ---------------------------------------------------------------- Töne

def tiefschlag(von, bis, dauer, faellt=0.06, zug=1.6, klick=0.0, saat=1):
    """Ein Schlag in die Magengrube: Der Ton stürzt ab und klingt tief aus. `zug` macht Obertöne, damit ihn auch ein kleiner Lautsprecher ahnen lässt."""
    n = zahl(dauer); t = np.arange(n) / RATE
    x = np.sin(lauf(bis + (von - bis) * np.exp(-t / faellt))) * np.exp(-t / (dauer / 4.5)) * np.minimum(1, t / 0.0015)
    x = satt(x, zug)
    if klick: x[:zahl(0.01)] += klick * zufall(saat).standard_normal(zahl(0.01)) * np.exp(-np.arange(zahl(0.01)) / RATE / 0.002)
    return auf_eins(x)

def glocke(hz, dauer, teile=((1, 1, 1), (2.756, 0.5, 0.55), (5.404, 0.28, 0.3), (8.93, 0.12, 0.16))):
    """Ein Metallstab: (Vielfaches, Stärke, Anteil an der Dauer) je Teilton. Die krummen Vielfachen machen das Pling."""
    n = zahl(dauer); t = np.arange(n) / RATE; x = np.zeros(n)
    for v, a, d in teile: x += a * np.sin(ZWEIPI * hz * v * t) * np.exp(-6.9 * t / (dauer * d)) * np.minimum(1, t / 0.0006)
    return auf_eins(x)

def summen(dauer, hz, obertoene, huelle, zittert=0.0, takt=5.0, saat=1):
    """Ein stehender Ton aus seinen Obertönen, mit leichtem Zittern: Trafo, Triebwerk, Antrieb."""
    n = zahl(dauer); z = zufall(saat); t = np.arange(n) / RATE
    f = bahn(hz, n) * (1 + zittert * np.sin(ZWEIPI * takt * t + z.random() * 6)); p = lauf(f); x = np.zeros(n)
    for k, a in enumerate(obertoene, 1): x += a * np.sin(k * p + z.random() * 6.28)
    return auf_eins(x * bahn(huelle, n))

def sirene(dauer, hz, huelle, saat=1):
    """Eine Lochscheibe, die Luft zerhackt: fast ein Rechteck, und der Trichter davor lässt nur die Mitten durch."""
    n = zahl(dauer); p = lauf(bahn(hz, n)); x = np.zeros(n); f = bahn(hz, n)
    for k in range(1, 15):
        # Der Trichter: am stärksten um 1400 Hz.
        x += (1.0 if k % 2 else 0.45) / k ** 0.75 * np.exp(-0.5 * (np.log2(k * f / 1400) / 1.1) ** 2) * np.sin(k * p + k)
    return auf_eins(satt(auf_eins(x), 1.8) * bahn(huelle, n))


# ---------------------------------------------------------------- Stimmen

SELBSTLAUTE = {  # Lage (Hz), Breite (Hz), Stärke (dB) der ersten fünf Formanten eines Menschen
    'm': ((260, 60, 0), (1000, 200, -26), (2200, 260, -32), (3000, 300, -38), (3900, 400, -44)),
    'e': ((430, 70, 0), (2050, 130, -11), (2700, 180, -15), (3500, 260, -22), (4500, 350, -30)),
    'ä': ((680, 90, 0), (1750, 130, -7), (2550, 180, -13), (3500, 260, -21), (4500, 350, -28)),
    'ö': ((480, 80, 0), (1450, 120, -12), (2250, 170, -18), (3300, 260, -28), (4300, 350, -34)),
    'h': ((700, 300, -14), (1600, 400, -14), (2600, 500, -16), (3600, 600, -20), (4600, 700, -26)),
    'u': ((310, 60, 0), (760, 100, -14), (2300, 200, -32), (3300, 300, -40), (4300, 400, -46)),
}

def stimme(dauer, hz, laute, huelle, saat, kopf=1.0, rau=0.012, hauch=0.06, druck=0.0, knarrt=None):
    """Singen mit Stimmlippen: Bei jedem Schlag der Stimmlippen klingen die fünf Hohlräume kurz nach.

    `hz` Tonhöhe, `laute` [(Zeit, Laut)], dazwischen gleitet der Mund. `kopf` über 1: kleiner Kopf, also hellere Hohlräume. `rau` Unruhe der Schläge,
    `hauch` Luft dazwischen, `druck` lässt jeden zweiten Schlag schwächer ausfallen (gepresst). `knarrt` (Hz, Tiefe) rollt wie ein r."""
    z = zufall(saat); n = zahl(dauer); aus = np.zeros(n + zahl(0.06)); f0 = bahn(hz, n); h = bahn(huelle, n)
    form = np.array([SELBSTLAUTE[l] for _, l in laute], float); zeiten = [t for t, _ in laute]
    u, i = 0.0, 0
    while u < dauer:
        s = zahl(u)
        if s >= n: break
        fm = np.array([[np.interp(u, zeiten, form[:, k, j]) for j in range(3)] for k in range(5)])
        m = zahl(0.04); t = np.arange(m) / RATE; a = h[s] * (1 + 0.1 * z.standard_normal()) * (1 - druck * (i % 2))
        if knarrt: a *= 1 - knarrt[1] * (0.5 + 0.5 * np.cos(ZWEIPI * knarrt[0] * u))
        for lage, breit, stark in fm:
            aus[s:s + m] += a * 10 ** (stark / 20) * np.sin(ZWEIPI * lage * kopf * t) * np.exp(-np.pi * breit * kopf * t) * (1 - np.exp(-t / 0.0006)) * (0.5 + 0.5 * np.cos(np.pi * t / t[-1]))
        u += max(0.0008, (1 + rau * z.standard_normal()) / f0[s]); i += 1
    x = auf_eins(aus[:n])
    if hauch: x = x + hauch * farbrauschen(dauer, 2600 * kopf, 0.8, [(a, b) for a, b in zip(np.linspace(0, dauer, 24), np.interp(np.linspace(0, dauer, 24), [p[0] for p in huelle], [p[1] for p in huelle]))], saat + 7)
    return auf_eins(x)

def schnurren(dauer, je_sekunde, huelle, saat, koerper=1.0):
    """Eine Katze schnurrt mit etwa 26 Stößen je Sekunde; jeder ist ein kleiner Puff, in dem Brust und Kehle mitschwingen."""
    z = zufall(saat); n = zahl(dauer); aus = np.zeros(n + zahl(0.08)); h = bahn(huelle, n); u = 0.0; i = 0
    while u < dauer:
        s = zahl(u)
        if s >= n: break
        m = zahl(0.05); t = np.arange(m) / RATE; puff = np.zeros(m)
        for lage, a, k in ((118, 1, 0.014), (260, 0.9, 0.01), (540, 0.6, 0.007), (1150, 0.34, 0.005), (2400, 0.16, 0.003)):
            puff += a * np.sin(ZWEIPI * lage * koerper * (1 + 0.06 * z.standard_normal()) * t) * np.exp(-t / k)
        puff += 0.5 * np.convolve(z.standard_normal(m), np.ones(9) / 9, 'same') * np.exp(-t / 0.008)
        aus[s:s + m] += h[s] * (0.75 + 0.5 * z.random()) * (1 if i % 2 else 0.8) * puff * np.minimum(1, t / 0.0008); i += 1
        u += (1 + 0.05 * z.standard_normal()) / np.interp(u, [p[0] for p in je_sekunde], [p[1] for p in je_sekunde])
    return auf_eins(satt(auf_eins(aus[:n]), 1.4))


# ---------------------------------------------------------------- Motoren

def motor(dauer, zuendungen, huelle, saat, rohr=((62, 1, 0.03), (124, 0.8, 0.022), (235, 0.6, 0.016), (430, 0.4, 0.01), (820, 0.22, 0.006)), zylinder=(1, 0.82, 0.94, 0.74), holpert=0.03, blech=0.25, zug=2.2, aussetzer=0.0):
    """Ein Motor nach Zündungen: Jede stößt einen Druckschlag ins Auspuffrohr, und das Rohr klingt auf seinen eigenen Tönen nach.

    `zuendungen` je Sekunde, `rohr` (Hz, Stärke, Nachklang in s), `zylinder` verschieden starke Zylinder (das macht das Wummern), `holpert` ungleiche Abstände,
    `blech` Ventile und Gehäuse, `aussetzer` Anteil der Zündungen, die ausfallen."""
    z = zufall(saat); n = zahl(dauer); aus = np.zeros(n + zahl(0.25)); h = bahn(huelle, n); f = bahn(zuendungen, n); u, i = 0.0, 0
    while u < dauer:
        s = zahl(u)
        if s >= n: break
        stark = h[s] * zylinder[i % len(zylinder)] * (0.85 + 0.3 * z.random()) * (0.12 if z.random() < aussetzer else 1)
        m = zahl(min(0.24, max(k for _, _, k in rohr) * 7)); t = np.arange(m) / RATE; x = np.zeros(m)
        for hz, a, k in rohr: x += a * np.sin(ZWEIPI * hz * (1 + 0.012 * z.standard_normal()) * t) * np.exp(-t / k)
        # Der Knall selbst ist Rauschen, nur wenige Millisekunden lang.
        x += 0.8 * np.convolve(z.standard_normal(m), np.ones(14) / 14 ** 0.5, 'same') * np.exp(-t / 0.0045)
        if blech: x += blech * z.standard_normal(m) * np.exp(-np.abs(t - 0.004) / 0.0012)
        aus[s:s + m] += stark * x * np.minimum(1, t / 0.0007)
        u += (1 + holpert * z.standard_normal()) / max(1.0, f[s]); i += 1
    return auf_eins(satt(auf_eins(aus[:n]), zug))

def rakete(dauer, huelle, saat, tief=140, prasselt=1.0):
    """Ein Triebwerk: ein tiefer, breiter Strom und darin Hunderte harter Stöße. Das Prasseln unterscheidet die Rakete vom Wasserfall."""
    z = zufall(saat); n = zahl(dauer); h = bahn(huelle, n)
    x = farbrauschen(dauer, [(0, tief), (dauer, tief * 1.5)], 1.3, [(0, 1), (dauer, 1)], saat) + 0.45 * farbrauschen(dauer, [(0, 700), (dauer, 1300)], 1.2, [(0, 1), (dauer, 1)], saat + 1)
    stoesse = np.zeros(n + 2000); u = 0.0
    while u < dauer:
        i = zahl(u); m = int(90 + 260 * z.random()); stoesse[i:i + m] += (0.3 + z.random() ** 3) * np.linspace(1, -1, m) * (1 if z.random() < 0.85 else -1)
        u += z.exponential(1 / 150)
    # Der Strom flackert, sonst klänge er nach Föhn.
    flackern = 1 + 0.35 * np.interp(np.arange(n), np.arange(0, n + 1800, 1800), z.standard_normal(len(np.arange(0, n + 1800, 1800))).clip(-1.5, 1.5))
    return auf_eins(satt(auf_eins(x * flackern + 0.55 * prasselt * stoesse[:n]), 2.4) * h)

def flattern(dauer, schlaege, saat, tief=300, hoch=1500):
    """Große Flügel: Jeder Schlag schaufelt Luft, erst dunkel, dann hell und wieder dunkel. `schlaege` [(Zeit, Länge, Stärke)]."""
    n = zahl(dauer); aus = np.zeros(n + zahl(0.5))
    for i, (ab, lang, stark) in enumerate(schlaege):
        x = farbrauschen(lang, [(0, tief), (lang * 0.42, hoch), (lang, tief * 0.8)], [(0, 0.9), (lang * 0.4, 1.3), (lang, 0.8)], [(0, 0), (lang * 0.34, 1), (lang * 0.5, 0.75), (lang, 0)], saat + i)
        a = zahl(ab); aus[a:a + len(x)] += stark * x
    return auf_eins(aus[:n])

def phaser(x, weg, tiefe=0.9, stufen=3):
    """Dieselbe Spur noch einmal, um eine wandernde Winzigkeit versetzt: Das löscht Streifen aus dem Klang, und die Streifen wandern. `weg` in ms."""
    n = len(x); d = bahn(weg, n) * RATE / 1000; i = np.arange(n, dtype=float); aus = x.copy()
    for k in range(1, stufen + 1): aus += (tiefe ** k) * np.interp(i - k * d, i, x, left=0) * (1 if k % 2 == 0 else -1)
    return aus


# ---------------------------------------------------------------- Die fertigen Stücke

AN = lambda d, rein=0.02, raus=0.1: [(0, 0), (rein, 1), (max(rein, d - raus), 1), (d, 0)]
KLEIN = ((150, 1, 0.012), (310, 0.9, 0.009), (640, 0.6, 0.006), (1250, 0.35, 0.004))   # Auspuff eines kleinen Motors
GROSS = ((48, 1, 0.045), (96, 1, 0.034), (176, 0.7, 0.024), (330, 0.5, 0.015), (610, 0.3, 0.009))

def _phasen(saat, steigt):
    n = zahl(1.05); t = np.arange(n) / RATE
    luft = farbrauschen(1.05, [(0, 500), (0.4, 1900), (1.05, 420)], 1.5, [(0, 0), (0.16, 0.8), (0.42, 1), (1.05, 0)], saat)
    chor = sum(np.sin(lauf(bahn([(0, h), (0.4, h * steigt), (1.05, h * 0.86)], n)) + k) / (1 + 0.4 * k) for k, h in enumerate((110, 164.8, 220.6, 329, 441.5, 660))) * bahn([(0, 0), (0.18, 0.8), (0.45, 1), (1.05, 0)], n)
    return auf_eins(phaser(luft + 0.55 * auf_eins(chor), [(0, 6.5), (0.42, 0.35), (1.05, 7.5)], 0.92, 4) * (1 + 0.25 * np.sin(ZWEIPI * 7 * t)))

def _hupe():
    """MÄÄÄJPP: Die Lippen gehen auf, ein schräger Zweiklang quäkt, und der Riegel schneidet ihn ab."""
    d = 0.78; n = zahl(d); x = np.zeros(n); f = bahn([(0, 0.94), (0.05, 1), (0.68, 1), (d, 0.9)], n)
    mund = [(0, 'm'), (0.05, 'm'), (0.11, 'ä'), (0.62, 'ä'), (0.72, 'e'), (d, 'e')]
    for hz, a in ((174.6, 1), (207.7, 0.85), (349.2, 0.3)):
        x += a * stimme(d, [(t, hz * v) for t, v in ((0, 0.94), (0.05, 1), (0.68, 1), (d, 0.9))], mund, [(0, 0), (0.025, 0.5), (0.1, 1), (0.7, 1), (0.755, 0.8), (d, 0)], int(hz), kopf=0.95, rau=0.001, hauch=0)
    p = lauf(233 * f); saege = sum(np.sin(k * p) / k for k in range(1, 40)) + sum(np.sin(k * p * 1.189) / k for k in range(1, 34))
    return auf_eins(satt(auf_eins(x) + 0.35 * auf_eins(saege) * bahn([(0, 0), (0.09, 0.4), (0.13, 1), (0.74, 1), (d, 0)], n), 3.2))

def _unten():
    """brrrrummmmennn: erst rollt es, dann summt es, und am Ende sackt es weg."""
    d = 1.15
    return stimme(d, [(0, 92), (0.4, 84), (d, 62)], [(0, 'u'), (0.38, 'u'), (0.6, 'm'), (d, 'm')], [(0, 0), (0.03, 1), (0.75, 0.8), (d, 0)], 5, kopf=0.62, rau=0.006, hauch=0.02)

def _rollen(d, saat):
    n = zahl(d); t = np.arange(n) / RATE; x = farbrauschen(d, [(0, 190), (d, 110)], 1.1, [(0, 1), (d, 1)], saat)
    return auf_eins(x * (0.25 + 0.75 * np.abs(np.sin(np.pi * 23 * t)) ** 0.7) * bahn([(0, 0), (0.02, 1), (0.34, 0.9), (d, 0)], n))

def _triller(d, saat, grund):
    """lrrlrlrr: eine Zunge, die zwischen zwei hohen Tönen schlägt, mal schneller, mal langsamer."""
    n = zahl(d); t = np.arange(n) / RATE; rate = bahn([(0, 15), (d * 0.4, 24), (d, 31)], n); w = np.sin(lauf(rate)); hoch = 0.5 + 0.5 * np.tanh(3 * w)
    f = grund * (1 + 0.26 * hoch) * bahn([(0, 0.9), (d, 1.12)], n); p = lauf(f); x = np.sin(p + 1.1 * np.sin(2 * p)) + 0.35 * np.sin(2.01 * p) + 0.15 * np.sin(3.03 * p)
    return auf_eins(x * (0.35 + 0.65 * np.abs(np.sin(lauf(rate) / 1.0)) ** 0.6) * bahn([(0, 0), (0.03, 0.8), (d * 0.8, 1), (d, 0)], n))

def _knarz(d, saat, rate, stark, holz, riss=0.0031, rau=0.95, wild=0.22):
    """Holz reibt auf Holz: Es klemmt, rutscht, klemmt. Jeder Rutsch ist ein winziges Reißen (Rauschen von `riss` Sekunden), das durch die Eigentöne des Bretts geht.

    `rate` Rutscher je Sekunde und `stark` ihre Kraft, beide gleichmäßig über die Dauer verteilt, `holz` [(Hz, Stärke, Güte)]. Die Werte unten hat ein Erkennungsprogramm für
    Geräusche ausgesucht: Unter einigen Tausend Versuchen sind es die, die es am sichersten „Knarren“ nennt (und nicht „Knurren“ oder „Tröte“)."""
    z = zufall(saat); n = zahl(d); puls = np.zeros(n); u = 0.01; wo = np.linspace(0, 1, len(rate)); wie = np.linspace(0, 1, len(stark))
    while u < d - 0.03:
        k = zahl(u); m = zahl(riss) + 2; e = min(m, n - k); r = np.exp(np.interp(u / d, wo, np.log(rate)))
        puls[k:k + e] += (0.4 + 0.6 * z.random()) * np.interp(u / d, wie, stark) * (z.standard_normal(m) * rau + (1 - rau) * np.hanning(m) * 3)[:e]; u += (1 + wild * (z.random() - 0.5) * 2) / r
    w = np.fft.rfftfreq(2 * n, 1 / RATE); weg = np.zeros(len(w), complex)
    for hz, a, guete in holz: weg += a * (1j * w * hz / guete) / (hz * hz - w * w + 1j * w * hz / guete)
    return auf_eins(np.fft.irfft(np.fft.rfft(puls, 2 * n) * weg)[:n])

def _aufdrehen(teile):
    """Setzt Motorstücke hintereinander und blendet sie ineinander. (Beginn, Spur)"""
    n = max(zahl(a) + len(x) for a, x in teile); aus = np.zeros(n)
    for a, x in teile: aus[zahl(a):zahl(a) + len(x)] += x
    return auf_eins(aus)

def _wasser(d, saat, huelle, tief=300):
    """Ein Schwall: dunkles Rauschen und darin aufsteigende Blasen, denn erst die machen aus Rauschen Wasser."""
    z = zufall(saat); n = zahl(d); x = farbrauschen(d, [(0, tief * 2), (d * 0.4, tief * 3.2), (d, tief)], 1.3, huelle, saat); blasen = np.zeros(n + 8000); h = bahn(huelle, n); u = 0.0
    while u < d:
        i = zahl(u)
        if i >= n: break
        k = 0.02 + 0.05 * z.random(); m = zahl(k); t = np.arange(m) / RATE; f = tief * (1 + 3 * z.random())
        blasen[i:i + m] += h[i] * z.random() * np.sin(ZWEIPI * (f * t + f * 0.9 * t * t / (2 * k))) * np.sin(np.pi * t / k) ** 2
        u += z.exponential(1 / 70)
    return auf_eins(x + 0.9 * auf_eins(blasen[:n]))

def _pappe(d, saat, tief, flattert):
    """Ein Plumps in einen Karton: Die Luft darin gibt einen kurzen, hohlen Stoß, die Wände schnarren matt nach. Anders als bei Holz klingt kein Ton nach."""
    n = zahl(d); t = np.arange(n) / RATE; z = zufall(saat)
    hohl = sum(a * np.sin(ZWEIPI * tief * v * (1 - 0.1 * np.minimum(1, t / 0.05)) * t) * np.exp(-t / k) for v, a, k in ((1, 1, 0.045), (1.72, 0.6, 0.03), (2.6, 0.35, 0.02)))
    wand = farbrauschen(d, [(0, 620), (d, 380)], 0.75, [(0, 1), (0.03, 0.7), (0.12, 0.25), (d, 0)], saat) * (0.55 + 0.45 * np.sign(np.sin(ZWEIPI * flattert * t + 0.8 * np.sin(ZWEIPI * 9 * t))))
    return auf_eins((0.45 * hohl + 1.0 * wand) * np.minimum(1, t / 0.0025))

def _hoho():
    """Ein riesiges, zufriedenes „ho ho ho“."""
    d = 1.15; n = zahl(d); aus = np.zeros(n)
    for i, (ab, hz, stark) in enumerate(((0, 92, 1), (0.27, 86, 0.95), (0.54, 80, 0.9), (0.82, 70, 0.75))):
        l = 0.25 if i < 3 else 0.33; x = stimme(l, [(0, hz * 1.12), (l, hz * 0.84)], [(0, 'h'), (0.05, 'ö'), (l, 'u')], [(0, 0), (0.05, 0.7), (0.09, 1), (l * 0.6, 0.7), (l, 0)], 64 + i, kopf=0.68, rau=0.03, hauch=0.16, druck=0.15)
        a = zahl(ab); aus[a:a + len(x)] += stark * x[:n - a]
    return auf_eins(aus)

MAEH = {  # Was ein kleiner Mensch in der Hand so von sich gibt: (Länge, Tonhöhe, Laute, Hülle, gepresst)
    0: (0.44, [(0, 300), (0.1, 372), (0.3, 352), (0.44, 268)], [(0, 'm'), (0.07, 'm'), (0.13, 'e'), (0.36, 'e'), (0.44, 'h')], [(0, 0), (0.03, 0.45), (0.13, 1), (0.34, 0.85), (0.44, 0)], 0.15),
    1: (0.3, [(0, 318), (0.08, 360), (0.3, 250)], [(0, 'm'), (0.05, 'm'), (0.1, 'ä'), (0.3, 'ä')], [(0, 0), (0.025, 0.5), (0.1, 1), (0.2, 0.8), (0.3, 0)], 0.25),
    2: (0.4, [(0, 292), (0.1, 330), (0.24, 420), (0.4, 455)], [(0, 'm'), (0.06, 'm'), (0.12, 'e'), (0.4, 'e')], [(0, 0), (0.03, 0.4), (0.13, 0.9), (0.28, 1), (0.4, 0)], 0.1),
    3: (0.38, [(0, 262), (0.09, 300), (0.2, 405), (0.38, 300)], [(0, 'm'), (0.1, 'm'), (0.17, 'ö'), (0.26, 'ä'), (0.38, 'ä')], [(0, 0), (0.03, 0.6), (0.17, 1), (0.27, 0.9), (0.38, 0)], 0.3),
}
def _maeh(i):
    d, hz, laute, h, druck = MAEH[i]
    # Beim Zappeln wackelt auch der Brustkorb: Die Stimme eiert im selben Takt.
    t = np.linspace(0, d, 40); eiert = np.interp(t, [p[0] for p in hz], [p[1] for p in hz]) * (1 + 0.035 * np.sin(ZWEIPI * 11 * t))
    return stimme(d, list(zip(t, eiert)), laute, h, 40 + i, kopf=1.16, rau=0.014, hauch=0.1, druck=druck)

SELBST = {
    # Tiefe Schläge
    'bums_riese': lambda: tiefschlag(96, 34, 0.75, 0.05, 2.2),
    'bums_faust': lambda: tiefschlag(150, 40, 0.9, 0.05, 2.6, 0.5),
    'bums_kurz': lambda: tiefschlag(130, 52, 0.38, 0.035, 2.0, 0.3),
    'bums_schritt': lambda: tiefschlag(120, 62, 0.16, 0.02, 1.5),
    'bums_erde': lambda: tiefschlag(105, 58, 0.14, 0.016, 1.2),
    'bums_tor': lambda: tiefschlag(118, 30, 1.5, 0.09, 2.8, 0.6),
    'bums_waffe': lambda: tiefschlag(210, 38, 0.6, 0.07, 2.4),
    'grollen': lambda: farbrauschen(1.4, [(0, 130), (1.4, 62)], 0.9, [(0, 0), (0.05, 1), (0.5, 0.7), (1.4, 0)], 31),
    'rumpeln': lambda: auf_eins(farbrauschen(1.3, [(0, 170), (1.3, 90)], 0.95, [(0, 0), (0.02, 1), (0.16, 0.35), (0.3, 0.95), (0.45, 0.3), (0.56, 0.8), (0.8, 0.4), (1.3, 0)], 33)),
    # Luft
    'wusch_faust': lambda: farbrauschen(0.47, [(0, 900), (0.3, 1500), (0.47, 420)], [(0, 0.8), (0.3, 1.5), (0.47, 1)], [(0, 0), (0.12, 0.2), (0.33, 1), (0.47, 0)], 11),
    'wusch_faust_tief': lambda: farbrauschen(0.47, [(0, 330), (0.47, 120)], 0.9, [(0, 0), (0.1, 0.25), (0.34, 1), (0.47, 0)], 12),
    'wusch_sprung0': lambda: farbrauschen(0.34, [(0, 420), (0.16, 1500), (0.34, 2600)], 1.1, [(0, 0), (0.07, 1), (0.16, 0.7), (0.34, 0)], 13),
    'wusch_sprung1': lambda: farbrauschen(0.32, [(0, 480), (0.14, 1750), (0.32, 2900)], 1.1, [(0, 0), (0.06, 1), (0.15, 0.7), (0.32, 0)], 14),
    'wusch_sprung2': lambda: farbrauschen(0.36, [(0, 380), (0.17, 1350), (0.36, 2400)], 1.1, [(0, 0), (0.08, 1), (0.18, 0.7), (0.36, 0)], 15),
    'fluegel0': lambda: flattern(0.58, [(0, 0.26, 0.8), (0.21, 0.36, 1)], 21),
    'fluegel1': lambda: flattern(0.58, [(0, 0.25, 0.9), (0.21, 0.37, 1)], 24, 260, 1300),
    'phasen0': lambda: _phasen(51, 1.5), 'phasen1': lambda: _phasen(53, 1.34),
    # Alarm und Hupe
    'sirene': lambda: sirene(1.75, [(0, 430), (0.45, 980), (0.9, 520), (1.35, 980), (1.75, 600)], [(0, 0), (0.04, 1), (1.5, 1), (1.75, 0)]),
    'hupe': _hupe,
    # Stimmen
    **{f'maeh{i}': (lambda i=i: _maeh(i)) for i in MAEH},
    'grr': lambda: stimme(0.3, [(0, 74), (0.3, 58)], [(0, 'ö'), (0.12, 'ä'), (0.3, 'ö')], [(0, 0), (0.02, 1), (0.2, 0.8), (0.3, 0)], 61, kopf=0.8, rau=0.05, hauch=0.25, druck=0.35, knarrt=(27, 0.75)),
    'hoho': _hoho,
    'grummeln': lambda: stimme(0.62, [(0, 88), (0.14, 104), (0.62, 58)], [(0, 'm'), (0.12, 'ö'), (0.35, 'u'), (0.62, 'm')], [(0, 0), (0.05, 0.8), (0.18, 1), (0.45, 0.7), (0.62, 0)], 62, kopf=0.66, rau=0.03, hauch=0.08, druck=0.2, knarrt=(21, 0.35)),
    'unten_summt': _unten, 'unten_rollt': lambda: _rollen(0.62, 71),
    'triller': lambda: _triller(0.5, 1, 1250), 'triller_hoch': lambda: _triller(0.62, 2, 1900),
    'mrrp': lambda: stimme(0.34, [(0, 430), (0.16, 620), (0.34, 860)], [(0, 'm'), (0.1, 'm'), (0.2, 'e'), (0.34, 'ä')], [(0, 0), (0.04, 0.9), (0.24, 1), (0.34, 0)], 81, kopf=1.6, rau=0.01, hauch=0.1, knarrt=(27, 0.8)),
    'quieken': lambda: stimme(0.36, [(0, 900), (0.07, 1320), (0.2, 1100), (0.36, 560)], [(0, 'e'), (0.2, 'ä'), (0.36, 'm')], [(0, 0), (0.02, 1), (0.2, 0.9), (0.36, 0)], 82, kopf=1.7, rau=0.01, hauch=0.08),
    'schnurrt': lambda: schnurren(1.5, [(0, 24.7), (0.7, 27.2), (0.8, 22.3), (1.5, 24.7)], [(0, 0), (0.12, 0.9), (0.66, 1), (0.74, 0.35), (0.86, 0.9), (1.3, 0.8), (1.5, 0)], 509, 0.87),
    # Motoren
    'maeher0': lambda: motor(1.12, 18, AN(1.12, 0.02, 0.08), 91, rohr=((84, 1, 0.02), (168, 0.9, 0.016), (340, 0.7, 0.011), (690, 0.4, 0.007), (1400, 0.2, 0.004)), zylinder=(1, 0.7), holpert=0.02, blech=0.45, zug=2.0),
    'maeher1': lambda: motor(1.12, 18, AN(1.12, 0.02, 0.08), 92, rohr=((88, 1, 0.02), (174, 0.9, 0.016), (350, 0.7, 0.011), (700, 0.4, 0.007), (1430, 0.2, 0.004)), zylinder=(0.72, 1), holpert=0.02, blech=0.45, zug=2.0),
    'flitzer_motor': lambda: motor(1.25, [(0, 86), (0.6, 92), (1.25, 86)], AN(1.25, 0.05, 0.08), 93, rohr=KLEIN, zylinder=(1, 0.7), holpert=0.03, blech=0.35, zug=2.0),
    'flitzer_getriebe': lambda: summen(1.25, [(0, 640), (0.6, 690), (1.25, 640)], (1, 0.5, 0.6, 0.2, 0.25), AN(1.25, 0.05, 0.08), 0.012, 17, 94),
    'leerlauf': lambda: motor(2.1, [(0, 23), (1, 24.5), (2.1, 23)], AN(2.1, 0.06, 0.1), 95, rohr=GROSS, holpert=0.045, blech=0.3, zug=2.4, aussetzer=0.05),
    'hustet': lambda: _aufdrehen([(0, motor(0.34, [(0, 15), (0.34, 9)], [(0, 1), (0.34, 0.5)], 96, rohr=GROSS, holpert=0.2, zug=2.6, aussetzer=0.25)), (0.36, 0.5 * motor(0.16, 8, [(0, 1), (0.16, 0)], 97, rohr=GROSS, zug=2.6))]),
    'springt_an': lambda: _aufdrehen([(0, 0.8 * motor(0.5, [(0, 8), (0.5, 15)], [(0, 0.8), (0.5, 1)], 98, rohr=GROSS, holpert=0.18, zug=2.6, aussetzer=0.25)), (0.46, motor(1.3, [(0, 20), (0.42, 74), (0.7, 58), (1.3, 31)], [(0, 0.8), (0.4, 1), (1, 0.8), (1.3, 0)], 99, rohr=GROSS, holpert=0.03, blech=0.35, zug=2.8))]),
    'schiff_an': lambda: _aufdrehen([(0, 0.8 * motor(0.55, [(0, 7), (0.55, 14)], [(0, 0.8), (0.55, 1)], 101, rohr=GROSS, holpert=0.16, zug=2.6, aussetzer=0.2)), (0.5, motor(1.9, [(0, 18), (0.6, 82), (1.0, 60), (1.9, 27)], [(0, 0.8), (0.5, 1), (1.3, 0.85), (1.9, 0)], 102, rohr=GROSS, holpert=0.03, blech=0.4, zug=3.0))]),
    'antrieb': lambda: summen(2.1, [(0, 212), (1, 222), (2.1, 212)], (1, 0.35, 0.5, 0.1, 0.2), AN(2.1, 0.08, 0.1), 0.01, 5, 103),
    'stottern': lambda: motor(1.1, [(0, 8), (1.1, 13)], [(0, 0.7), (1.05, 1), (1.1, 0)], 104, rohr=GROSS, holpert=0.22, blech=0.5, zug=2.6, aussetzer=0.3),
    'rakete': lambda: rakete(1.72, [(0, 0), (0.05, 0.9), (0.9, 0.7), (1.05, 1), (1.6, 0.9), (1.72, 0)], 105),
    'rakete_heult': lambda: summen(1.72, [(0, 180), (0.9, 330), (1.72, 520)], (1, 0.5, 0.7, 0.3, 0.4, 0.15, 0.2), [(0, 0), (0.3, 0.4), (1, 1), (1.6, 0.8), (1.72, 0)], 0.02, 13, 106),
    # Holz, Pappe, Seil, Strom, Wasser
    'pappe_gross': lambda: _pappe(0.34, 116, 128, 74), 'pappe_klein': lambda: _pappe(0.2, 117, 176, 96),
    'brett0': lambda: _knarz(1.1, 13, (24.5, 47.5, 45.6, 10.2, 46.6), (0.2, 0.94, 0.71, 0.72, 0.25, 0.1), ((2918, 0.34, 13.6), (1263, 0.107, 21.2), (2339, 0.444, 6.9), (2858, 0.79, 6.6), (824, 0.137, 10.4), (2632, 0.172, 4.8), (168, 0.115, 2.7))),
    'brett1': lambda: _knarz(1.0, 14, (18, 36, 52, 14, 38), (0.3, 1, 0.6, 0.8, 0.3, 0.1), ((2480, 0.5, 12), (1180, 0.15, 18), (2050, 0.5, 7), (2700, 0.7, 6.5), (760, 0.16, 10), (2300, 0.2, 5), (150, 0.12, 2.7))),
    'deckel': lambda: _knarz(0.5, 12, (72, 52, 45, 55, 127), (0.3, 0.7, 0.5, 0.8, 0.9, 0.2), ((2587, 0.66, 4.2), (745, 0.69, 22), (458, 0.145, 4.7), (1970, 0.2, 12.8), (1854, 0.59, 24.8), (3651, 0.57, 6.1)), 0.0033, 0.86, 0.5),
    'fasern': lambda: knistern(1.25, [(0, 90), (0.3, 260), (0.5, 110), (0.8, 300), (1.25, 90)], 900, 0.0016, [(0, 0), (0.25, 1), (0.48, 0.25), (0.75, 1), (1.0, 0.3), (1.25, 0)], 121, 0.7),
    'zweige0': lambda: knistern(0.42, 150, 1900, 0.0013, [(0, 0), (0.05, 1), (0.25, 0.7), (0.42, 0)], 122, 0.8), 'zweige1': lambda: knistern(0.42, 130, 1600, 0.0015, [(0, 0), (0.1, 1), (0.3, 0.8), (0.42, 0)], 123, 0.8),
    'trafo': lambda: summen(0.66, [(0, 100), (0.66, 100)], (0.5, 1, 0.2, 0.7, 0.15, 0.55, 0.1, 0.4, 0.05, 0.3, 0.05, 0.22), [(0, 0), (0.03, 0.8), (0.64, 1), (0.66, 0)], 0.002, 3, 124),
    'strom_weg': lambda: summen(0.8, [(0, 100), (0.8, 24)], (0.6, 1, 0.3, 0.6, 0.2, 0.4, 0.1, 0.2), [(0, 1), (0.8, 0)], 0.004, 3, 125),
    'funken': lambda: knistern(0.66, [(0, 60), (0.3, 200), (0.6, 420), (0.66, 420)], 3600, 0.0009, [(0, 0.5), (0.4, 0.6), (0.62, 1), (0.66, 0)], 126, 0.5),
    'schwall0': lambda: _wasser(1.3, 131, [(0, 0), (0.08, 1), (0.3, 0.7), (0.55, 0.9), (1.3, 0)], 260),
    'schwall1': lambda: _wasser(1.1, 132, [(0, 0), (0.06, 1), (0.3, 0.6), (1.1, 0)], 300),
    'strudel': lambda: auf_eins(_wasser(1.3, 133, [(0, 0), (0.3, 0.7), (0.9, 1), (1.3, 0)], 190) * (0.45 + 0.55 * np.abs(np.sin(lauf(bahn([(0, 5), (0.8, 11), (1.3, 19)], zahl(1.3))) / 2)))),
    # Waffen
    'strahl': lambda: auf_eins(satt(np.sin(lauf(120 + 1500 * np.exp(-np.arange(zahl(0.42)) / RATE / 0.06))) * np.exp(-np.arange(zahl(0.42)) / RATE / 0.11), 2.2)),
    # Glockentöne
    'glas_tief': lambda: glocke(784, 0.5, ((1, 1, 1), (2.01, 0.35, 0.6), (3.9, 0.12, 0.3))), 'glas_hoch': lambda: glocke(2093, 0.9, ((1, 1, 1), (2.01, 0.25, 0.5), (3.9, 0.1, 0.25))),
    'ping': lambda: glocke(2349, 0.34, ((1, 1, 1), (2.756, 0.3, 0.4), (5.404, 0.1, 0.2))),
    'ping_lampe': lambda: glocke(2960, 1.3),
}
