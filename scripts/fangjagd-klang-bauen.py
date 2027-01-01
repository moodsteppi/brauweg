#!/usr/bin/env python3
"""Baut die Tonspur der Fangjagd: echte Aufnahmen (alle CC0) und selbst gebaute Klänge, geschnitten, gemischt und hintereinander in EINE mp3-Datei gelegt.

    python3 scripts/fangjagd-klang-bauen.py <ordner mit den entpackten npm-Paketen>

Erwartet darin `game-sound-effects/package`, `media-cut-workbench-sounds-sfx/package` und `fastmotion/package` (`npm pack`, entpacken, nichts davon ausführen)
und `vsco`, einen Klon von github.com/sgossner/VSCO-2-CE (Orchester, Note für Note). Die selbst gebauten Klänge kommen aus `fangjagd_klang_werkstatt.py`.
Braucht numpy und ffmpeg mit libmp3lame. Schreibt:

    packages/client/public/klang/fangjagd/aufnahmen.mp3          die Tonspur
    packages/client/src/schuhkarton/jagd/klang/aufnahmen.ts      wo darin welches Stück liegt
    docs/schuhkarton/klang-herkunft.md                           aus welchen Dateien jedes Stück gemischt ist

Warum eine Datei statt neunzig: Ein Abruf statt neunzig, und entweder ist alles da oder nichts (dann gelten die gerechneten Klänge).
Warum fertig gemischt statt Schicht für Schicht im Spiel: Am Pult laufen höchstens zehn Geräusche zugleich. Ein Faustschlag aus
fünf Aufnahmen braucht so eine Stimme statt fünf.

Jedes Stück beginnt mit seiner ersten Welle (die Stille davor ist weggeschnitten), denn es wird auf das Bild gesetzt. Vorn in der Spur
steckt ein Knacks als Marke: Je nach Browser stellt der Decoder ein paar Hundertstel Stille voran, und an der Marke misst das Spiel, wie viele.
"""
import hashlib, json, os, subprocess, sys
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fangjagd_klang_werkstatt import SELBST, satt

RATE = 44100
MARKE = 0.05          # s, Ort des Knackses in der Spur
LUECKE = 0.045        # s Stille zwischen zwei Stücken; mp3 verschmiert Einsätze um gut 20 ms nach vorn
KBIT, FERTIG = 48, 32000   # kbit/s und Abtastrate der fertigen Datei: über 15 kHz haben die Quellen fast nichts, und entpackt spart es ein Viertel Speicher
SPITZE = 10 ** (-1.6 / 20)   # Luft für die Überschwinger des Wandlers
# Ziele aus aussteuerung.ts (LUFS, lauteste 400 ms) und die Spitze, die dort erlaubt ist: Mehr Abstand darf ein Stück nicht haben, sonst wird es nie laut genug.
ZIEL = {'leise': -31, 'mittel': -26, 'laut': -21}
ERLAUBT = -3.5

# ---------------------------------------------------------------- Rechnen

def lade(pfad):
    b = subprocess.run(['ffmpeg', '-v', 'error', '-i', pfad, '-ac', '1', '-ar', str(RATE), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(b, np.float32).astype(np.float64)

def biquad(x, b, a):
    m = 1 << int(np.ceil(np.log2(len(x) + 8192)))
    w = np.exp(-2j * np.pi * np.arange(m // 2 + 1) / m)
    return np.fft.irfft(np.fft.rfft(x, m) * (b[0] + b[1] * w + b[2] * w * w) / (a[0] + a[1] * w + a[2] * w * w), m)[:len(x)]

def filt(x, art, f, q=0.707, db=0.0):
    w = 2 * np.pi * min(f, RATE * 0.45) / RATE; c = np.cos(w); al = np.sin(w) / (2 * q); A = 10 ** (db / 40)
    if art == 'hp': b, a = [(1 + c) / 2, -(1 + c), (1 + c) / 2], [1 + al, -2 * c, 1 - al]
    elif art == 'lp': b, a = [(1 - c) / 2, 1 - c, (1 - c) / 2], [1 + al, -2 * c, 1 - al]
    elif art == 'bp': b, a = [al, 0, -al], [1 + al, -2 * c, 1 - al]
    elif art == 'bell': b, a = [1 + al * A, -2 * c, 1 - al * A], [1 + al / A, -2 * c, 1 - al / A]
    else:
        s = 1 if art == 'hs' else -1; r = 2 * np.sqrt(A) * al
        b = [A * ((A + 1) + s * (A - 1) * c + r), -s * 2 * A * ((A - 1) + s * (A + 1) * c), A * ((A + 1) + s * (A - 1) * c - r)]
        a = [(A + 1) - s * (A - 1) * c + r, s * 2 * ((A - 1) - s * (A + 1) * c), (A + 1) - s * (A - 1) * c - r]
    return biquad(x, b, a)

def kgewichtet(x):
    f, g, q = 1681.974450955533, 3.999843853973347, 0.7071752369554196
    k = np.tan(np.pi * f / RATE); vh = 10 ** (g / 20); vb = vh ** 0.4996667741545416; n = 1 + k / q + k * k
    x = biquad(x, [(vh + vb * k / q + k * k) / n, 2 * (k * k - vh) / n, (vh - vb * k / q + k * k) / n], [1, 2 * (k * k - 1) / n, (1 - k / q + k * k) / n])
    f, q = 38.13547087602444, 0.5003270373238773; k = np.tan(np.pi * f / RATE); n = 1 + k / q + k * k
    return biquad(x, [1, -2, 1], [1, 2 * (k * k - 1) / n, (1 - k / q + k * k) / n])

def lufs(x):
    """Lauteste 400 ms auf beiden Ohren, wie `lautheit` in messen.ts."""
    n = int(0.4 * RATE); y = kgewichtet(np.concatenate([x, np.zeros(n)])) ** 2; c = np.concatenate([[0], np.cumsum(y)])
    return -0.691 + 10 * np.log10(max(1e-12, 2 * (c[n:] - c[:-n]).max() / n))

def handy(x): return filt(x, 'hp', 350)
def db(x): return 20 * np.log10(np.abs(x).max() + 1e-12)
def einsatz(x, unter=26): return int(np.argmax(np.abs(x) >= np.abs(x).max() * 10 ** (-unter / 20)))
def tempo_aendern(x, t):
    """Schneller heisst höher, wie bei einem Tonband. `t` ist eine Zahl oder (Anfang, Ende)."""
    a, b = (t, t) if not isinstance(t, tuple) else t
    if a == b == 1: return x
    if max(a, b) > 1.05: x = filt(filt(x, 'lp', RATE * 0.45 / max(a, b)), 'lp', RATE * 0.45 / max(a, b))
    n = int(len(x) / ((a + b) / 2)); u = np.arange(n) / n
    p = (a * u + (b - a) * u * u / 2) * n
    return np.interp(np.clip(p, 0, len(x) - 1), np.arange(len(x)), x)

def begrenze(x, hoechst):
    """Drückt nur die Spitzen, mit 1,5 ms Vorausblick, damit nichts knackt."""
    n = int(0.0015 * RATE); g = np.minimum(1, hoechst / (np.abs(x) + 1e-12))
    g = np.lib.stride_tricks.sliding_window_view(np.pad(g, (n, n), constant_values=1), 2 * n + 1).min(1)
    los = np.exp(-1 / (0.05 * RATE)); y = np.empty_like(g); v = 1.0
    for i, w in enumerate(g):
        v = w if w < v else 1 - (1 - v) * los; v = min(v, w) if w < v else v; y[i] = v
    k = np.hanning(2 * n + 1); y = np.convolve(np.pad(y, (n, n), mode='edge'), k / k.sum(), 'valid')
    return np.clip(x * y, -hoechst, hoechst)

ZUFALL = np.random.default_rng(20261230)
def hallraum(art):
    if art == 'tunnel': dauer, hz, moden = 0.45, 1500, ()                       # Erde schluckt die Höhen
    elif art == 'rohr': dauer, hz, moden = 0.42, 3800, (215, 342, 655, 1010, 1490)  # Blech dröhnt auf seinen eigenen Tönen
    elif art == 'rolle': dauer, hz, moden = 0.16, 2600, ()                       # hohle Pappe: kurz und ohne Ton
    elif art == 'saal': dauer, hz, moden = 1.5, 4200, ()                         # Konzertsaal, für alles, was das Orchester spielt
    else: dauer, hz, moden = 0.5, 2600, ()                                       # großes Zimmer
    n = int(dauer * RATE); t = np.arange(n) / RATE
    h = filt(filt(ZUFALL.standard_normal(n) * np.exp(-6.9 * t / dauer), 'lp', hz), 'hp', 120)
    h /= np.sqrt((h ** 2).sum())
    for i, f in enumerate(moden): h += 0.022 * 0.8 ** i * np.sin(2 * np.pi * f * t + i) * np.exp(-t * 14)
    h[:int(0.004 * RATE)] *= 0.2
    return h

def falte(x, h):
    m = 1 << int(np.ceil(np.log2(len(x) + len(h)))); return np.fft.irfft(np.fft.rfft(x, m) * np.fft.rfft(h, m), m)[:len(x) + len(h)]

# ---------------------------------------------------------------- Partitur

I, R, O, F, S = 'impact-sounds/', 'rpg-audio/', 'opengameart/', 'freesound/', 'sci-fi-sounds/'
M = 'M:'   # media-cut-workbench-sounds-sfx, nach Nummer
W = 'W:'   # fastmotion (Wyzowl), nach Ordner/Datei
V = 'V:'   # VSCO 2 CE, nach Pfad
Q = 'Q:'   # selbst gebaut, nach Name in fangjagd_klang_werkstatt.py
BECKEN = 'Percussion/cymbal-crash1_ff_rr1'

# Hier soll es wummern, auch wenn ein Handy davon wenig abbekommt: (so viel Verlust am Handy ist erlaubt (dB), so viel Obertöne des Basses kommen dazu).
# Ein kleiner Lautsprecher kann 50 Hz nicht, aber 150 und 250 Hz daraus: Daran hört das Ohr den tiefen Ton mit.
BASS = {
    'alien_schritt': (9, 0.7), 'alien_da': (8, 0.7), 'alien_geht': (7, 0.5), 'alien_kommt': (7, 0.4), 'einschlag': (8.5, 0.7), 'aufprall': (8, 0.6), 'broeckeln': (8, 0.6), 'laerm': (8, 0.6), 'echo_unten': (8, 0.6), 'seil_kracht': (7, 0.5),
    'schritt_erde': (8, 0.4), 'schritt_stein': (7, 0.4), 'alien_schritt_selbst': (7, 0.3), 'waffe_schuss': (9, 0.8), 'panne_motor': (8, 0.6), 'motor_an': (8, 0.6), 'motor_hustet': (8, 0.6), 'motor_laeuft': (8, 0.5),
    'panne_muell': (7, 0.5), 'schiff_startet': (8, 0.6), 'tor_reisst': (8, 0.7), 'karton_rein': (7, 0.3), 'verlaengerung': (7, 0.4), 'sieg_alien': (7, 0.4),
}

def t(quelle, laut=0.0, ab=0.0, von=None, lang=None, tempo=1.0, an=0.001, aus=None, eq=(), genau=False):
    """Ein Teil: `laut` in dB (jede Quelle ist vorher auf gleiche Spitze gebracht), `ab` Beginn im Stück, `von`/`lang` Ausschnitt der Quelle in s.
    Ohne `genau` beginnt der Ausschnitt an seiner ersten Welle (bei `VORLAUT` an seinem Schlag). `an`/`aus`: Ein- und Ausblenden."""
    return dict(quelle=quelle, laut=laut, ab=ab, von=von, lang=lang, tempo=tempo, an=an, aus=aus, eq=eq, genau=genau)

# Vor dem eigentlichen Schlag raschelt oder schleift es in diesen Aufnahmen; gemeint ist mit `ab` immer der Schlag.
VORLAUT = (R + 'bookPlace', R + 'doorClose', R + 'bookClose')
# Bläser und Streicher schwellen an. Ihr Ton beginnt für das Ohr erst, wenn er halbwegs steht.
SCHWILLT = (V + 'Brass', V + 'Strings/Violin Section/susVib', V + 'Strings/Violin Section/Trem', V + 'Strings/Cello Section/susvib')
def schwelle(q): return 6 if q.startswith(VORLAUT) else 14 if q.startswith(SCHWILLT) else 26
def hell(d): return (('hs', 1600, 0.7, d),)
def hoch(f): return (('hp', f, 0.7, 0),)
def tief(f): return (('lp', f, 0.7, 0),)
def band(f, q=0.8): return (('bp', f, q, 0),)
def nr(i, n=5): return f'{i % n:03d}'

def reihe(quellen, zeiten, laut, **k):
    """Mehrere Einzelschläge hintereinander: reihum aus `quellen`, je mit Zeitpunkt und Lautheit."""
    return [t(quellen[i % len(quellen)], l, z, **k) for i, (z, l) in enumerate(zip(zeiten, laut))]

def rollen(quellen, dauer, takt, lauf, saat, **k):
    """Kugel oder Rad auf Holz: Es sind lauter kleine Stöße. `takt` ist der Abstand am Anfang und am Ende, `lauf` die Lautheit dabei."""
    z = np.random.default_rng(saat); teile = []; u = 0.0; i = 0
    while u < dauer:
        a = u / dauer
        teile.append(t(quellen[i % len(quellen)], lauf[0] + (lauf[1] - lauf[0]) * a - 9 * z.random(), u, tempo=1 + 0.25 * (z.random() - 0.5), **k))
        u += (takt[0] + (takt[1] - takt[0]) * a) * (0.7 + 0.6 * z.random()); i += 1
    return teile

TON = {'C': 0, 'C#': 1, 'D': 2, 'D#': 3, 'E': 4, 'F': 5, 'F#': 6, 'G': 7, 'G#': 8, 'A': 9, 'A#': 10, 'B': 11}
def midi(name, okt): return 12 * (int(name[-1]) + okt) + TON[name[:-1]]
# Instrument: (Aufnahme für lange Töne, für kurze, was es an Tönen gibt (lang, kurz), Zählweise der Oktaven, Einschwingen in s). Gespielt wird der nächste Ton, um den Rest schneller oder langsamer.
ORCHESTER = {
    'trompete': ('Brass/Trumpet/sus/Sum_SHTrumpet_sus_{}_v3_rr1', 'Brass/Trumpet/stac/Sum_SHTrumpet_stac_{}_v3_rr1', 'F2 A2 C3 D#3 G3 A#3 D4 F4 A4 C5', 'F2 A2 C3 D#3 F3 G3 A#3 D4 F4 A4 C5', 2, 0.008),
    'horn': ('Brass/F Horn/sus/MOHorn_sus_{}_v3_1', None, 'C1 D#1 G1 A#1 D2 F2 A2 C3', '', 2, 0.012),
    'posaune': ('Brass/Tenor Trombone/sus/tenortbn_sus_{}_v3_1', 'Brass/Tenor Trombone/stac/tenortbn_stac_{}_v4_rr1', 'D#1 F1 A#1 D2 F2 C3 D#3 F3', 'A#0 F1 A#1 F2 A#2 D3 F3', 2, 0.01),
    'tuba': ('Brass/Tuba/sus/Tuba3_sus_{}_v3_rr1_Mid', 'Brass/Tuba/stac/Tuba3_stac_{}_v2_rr1_Sum', 'A#0 D#1 F1 A#1 D2 F2 A#2', 'A#0 D#1 F1 A#1 D2 F2 A#2 D3', 2, 0.01),
    'geigen': ('Strings/Violin Section/susVib/VlnEns_susVib_{}_v2', None, 'G2 A2 B2 D3 F#3 A3 C4 E4 G4 B4 D5', '', 2, 0.02),
    'tremolo': ('Strings/Violin Section/Trem/VlnEns_Trem_{}_v2', None, 'G2 A2 B2 D3 A3 C4 E4 G4 B4 D5', '', 2, 0.02),
    'zupf': (None, 'Strings/Violin Section/Pizz/VlnEns_Pizz_{}_v2_rr1', '', 'G2 A2 B2 D3 F#3 A3 C4 E4 G4 B4 D5', 2, 0.001),
    'cello': ('Strings/Cello Section/susvib/susvib_{}_v3_1', 'Strings/Cello Section/spic/spic_{}_v2_RR1', 'C1 E1 G1 B1 D2 F2 A2 C3', 'C1 E1 G1 B1 D2 F2 A2 C3 E3 G3 B3 D4 F4', 2, 0.02),
    'harfe': (None, 'Strings/Harp/KSHarp_{}_mf', '', 'D2 F2 A2 C3 E3 G3 B3 D4 F4 A4 C5 E5 G5 B5 D6 F6 A6 B6', 1, 0.001),
    'glocken': (None, 'Percussion/Glock/glock_medium_{}', '', 'G4 C5 G5 C6 G6 C7', 2, 0.001),
}
def noten(wer, was, dauer, laut, lang3=None):
    """Spielt `was` = ((Ton als MIDI-Nummer, Beginn), …), jeden Ton `dauer` Sekunden, den letzten `lang3`. Kurze Töne nehmen die gestoßenen Aufnahmen."""
    lang_, kurz, hat_lang, hat_kurz, okt, an = ORCHESTER[wer]; teile = []
    for i, (m, ab) in enumerate(was):
        d = lang3 if lang3 and i == len(was) - 1 else dauer; steht = bool(lang_) and (d > 0.3 or not kurz)
        name = min((hat_lang if steht else hat_kurz).split(), key=lambda n: (abs(midi(n, okt) - m), midi(n, okt) < m)); tempo = 2 ** ((m - midi(name, okt)) / 12); aus = 0.28 if steht and d > 0.6 else 0.07
        # Unter 120 ms ist ein Bläserstoß nur ein Huster: Er bekommt so viel Nachklang, dass man die Tonhöhe hört.
        teile.append(t(V + (lang_ if steht else kurz).format(name), laut, ab, lang=(max(d, 0.1) + aus) * tempo, tempo=tempo, an=an, aus=aus))
    return teile

# Die Hakenkanone: Die Feder schlägt, Luft pufft, und das Seil surrt von der Rolle.
ABSCHUSS = [t(O + 'arrow-1', -3, 0, lang=0.3), t(O + 'gunshot-2', -7, 0, lang=0.25, tempo=0.7, eq=(('lp', 2500, 0.7, 0),)), t(I + 'impactPunch_heavy_002', 2, 0, eq=(('hs', 500, 0.7, 5),)), t(O + 'spring-2', -12, 0.0, lang=0.3),
            t(O + 'zipper-1', -11, 0.05, von=0.2, lang=0.4, tempo=1.3, an=0.03, aus=0.06, eq=(('hp', 500, 0.7, 0),)), t(M + '002', -8, 0.03, lang=0.4, an=0.02)]

LAUB = [(1, 0.0), (2, 0.18), (3, 0.05), (5, 0.55), (4, 1.15), (2, 1.05)]
KRIBBEL = lambda i, laut, ab=0.0, lang=0.2, **k: t(O + f'leaves-{LAUB[i % 6][0]}', laut, ab, von=LAUB[i % 6][1], lang=lang, **k)

# Name: (Stufe, Höchstlänge in s, Hall oder None, [Fassungen]). Mehrere Fassungen, damit nie zweimal dasselbe hintereinander klingt.
PARTITUR = {
    # ---------------------------------------------- Schritte
    'schritt_holz': ('leise', 0.2, None, [[
        t(I + f'footstep_wood_{nr(i)}', -4, eq=hell(5)), t(R + f'footstep0{(0, 3, 4, 6, 8)[i]}', -3, eq=hoch(180)), t(I + f'impactWood_light_{nr(i)}', -12, 0.004, eq=hoch(300))] for i in range(5)]),
    'schritt_teppich': ('leise', 0.17, None, [[
        t(I + f'footstep_carpet_{nr((0, 1, 3, 4)[i])}', 0, eq=(('hs', 900, 0.7, 5), ('lp', 3800, 0.7, 0))), t(R + f'cloth{(2, 4, 1, 3)[i]}', -13, 0.012, lang=0.12, eq=hoch(500))] for i in range(4)]),
    'schritt_schnee': ('leise', 0.32, None, [[
        t(I + f'footstep_snow_{nr(i)}', 0, eq=(('ls', 250, 0.7, -5), ('hs', 1500, 0.7, 11)))] for i in range(5)]),
    'schritt_wasser': ('leise', 0.42, None, [
        [t(O + 'splash-1', 0, von=0.09, lang=0.3), t(O + 'squish-4', -9, 0.0, eq=tief(1800))],
        [t(O + 'splash-5', 0, von=0.0, lang=0.24), t(O + 'splash-4', -8, 0.05, von=0.085, lang=0.12)],
        [t(O + 'splash-5', 0, von=0.11, lang=0.32, tempo=0.92), t(O + 'squish-3', -10, eq=tief(1500))],
        [t(O + 'splash-2', 0, lang=0.36, tempo=1.08), t(O + 'splash-4', -7, 0.09, von=0.22, lang=0.09)],
        [t(O + 'splash-1', 0, von=0.09, lang=0.3, tempo=0.84), t(O + 'swim-1', -6, 0.07, von=0.22, lang=0.2), t(O + 'squish-4', -5, tempo=0.9, eq=tief(1800))]]),
    'schritt_gras': ('leise', 0.26, None, [[
        t(I + f'footstep_grass_{nr(i)}', -1, lang=0.24, eq=hell(8)), KRIBBEL(i, -10, 0.006, 0.16)] for i in range(5)]),
    'schritt_blech': ('leise', 0.42, 'rohr', [[
        t(I + f'footstep_concrete_{nr(i)}', 0, eq=hell(5)), t(I + f'impactMetal_medium_{nr((0, 3, 1, 4)[i])}', -10, 0.002, tempo=(0.8, 0.88, 0.74, 0.95)[i]), t(I + f'impactTin_medium_{nr(i)}', -5, 0.002), t(R + f'footstep0{(0, 4, 6, 8)[i]}', -8, 0.0, eq=hoch(250))] for i in range(4)]),
    'schritt_pappe': ('leise', 0.2, None, [[
        t(R + 'bookPlace1', 0, tempo=(0.95, 1.05, 1.15, 0.86)[i], lang=0.19), t(I + f'impactGeneric_light_{nr(i)}', -7)] for i in range(4)]),
    'schritt_stoff': ('leise', 0.24, None, [[
        t(I + f'footstep_carpet_{nr((3, 0, 1, 4)[i])}', -3, tempo=0.85, eq=tief(1800)), t(R + f'cloth{(4, 2, 3, 2)[i]}', -4, 0.0, von=(0.03, 0.03, 0.03, 0.14)[i], lang=0.18, eq=hell(5))] for i in range(4)]),
    # ---------------------------------------------- Springen, landen, klettern, verstecken
    'landung': ('leise', 0.24, None, [[
        t(I + f'impactSoft_medium_{nr(i)}', -5), t(R + f'footstep0{(1, 4, 6)[i]}', 0, eq=hell(4)), t(R + f'cloth{(4, 1, 2)[i]}', -7, 0.025, lang=0.16, eq=hell(4))] for i in range(3)]),
    'klettern_holz': ('mittel', 0.3, None, [[
        t(I + f'impactWood_light_{nr((0, 2, 1, 4)[i])}', 0, eq=hell(5)), t(R + f'footstep0{(0, 3, 6, 8)[i]}', -5, 0.055, eq=hoch(250)), t(R + 'creak3', -17, 0.05, tempo=(0.6, 0.7, 0.55, 0.65)[i], lang=0.16), t(R + f'cloth{(2, 4, 2, 4)[i]}', -9, 0.03, lang=0.2)] for i in range(4)]),
    'klettern_stoff': ('mittel', 0.32, None, [[
        t(R + f'cloth{(4, 2, 3, 1)[i]}', 0, lang=0.3, eq=hell(7)), t(I + f'impactSoft_medium_{nr(i)}', -10), t(R + 'handleSmallLeather2', -12, 0.04, tempo=(1, 0.85, 1.1, 0.9)[i])] for i in range(3)]),
    'versteck_laub': ('leise', 0.46, None, [[
        KRIBBEL(i + 2, 0, 0, 0.42, an=0.003), KRIBBEL(i, -4, 0.12, 0.25), t(O + 'twig_snap-1', -8, 0.09, von=0.055, lang=0.14)] for i in range(3)]),
    'versteck_papier': ('leise', 0.44, None, [
        [t(O + 'paper-5', 0, von=0.08, lang=0.42, eq=hell(4)), t(O + 'paper-4', -4, 0.02, von=0.05)],
        [t(O + 'paper-4', 0, von=0.05, eq=hell(3)), t(O + 'paper-1', -3, 0.08, von=0.12, lang=0.25, eq=hell(5))],
        [t(O + 'paper-2', 0, 0.02, von=0.2, lang=0.28, eq=hell(5)), t(O + 'paper-5', -4, 0, von=0.2, lang=0.3)]]),
    'versteck_pappe': ('leise', 0.44, None, [
        [t(O + 'paper-2', -4, 0, von=0.2, lang=0.2, tempo=0.8), t(R + 'bookPlace1', 0, 0.26, tempo=0.72), t(R + 'bookOpen', -3, 0.0)],
        [t(O + 'paper-5', -5, 0, von=0.12, lang=0.24, tempo=0.85), t(R + 'bookPlace3', 0, 0.23, tempo=0.7), t(R + 'bookOpen', -3, 0.0, tempo=0.9)]]),
    'versteck_tasse': ('leise', 0.52, None, [
        [t(F + 'porcelain-5', -7, 0, von=0.0, lang=0.12), t(F + 'porcelain-4', 0, 0.26, von=0.48, lang=0.22), t(R + 'cloth2', -9, 0.05, lang=0.2)],
        [t(F + 'porcelain-1', -7, 0), t(F + 'porcelain-2', 0, 0.26, von=0.425, lang=0.26), t(R + 'cloth4', -9, 0.05, lang=0.2)]]),
    'versteck_moebel': ('leise', 0.3, None, [[
        t(R + f'cloth{(4, 2, 3)[i]}', -3, lang=0.26, eq=hell(5)), t(I + f'impactWood_light_{nr((1, 3, 0)[i])}', 0, 0.10, eq=hell(4)), t(R + f'footstep0{(2, 5, 7)[i]}', -2)] for i in range(3)]),
    'geworfen': ('mittel', 0.6, None, [[
        t(M + f'00{(2, 1, 3)[i]}', 0, tempo=0.7, an=0.004), t(R + f'cloth{(1, 3, 2)[i]}', -5, 0.03, tempo=1.1, eq=hell(5)), t(R + f'cloth{(4, 2, 1)[i]}', -8, 0.24, lang=0.3, eq=hell(5))] for i in range(3)]),
    'bekleckst': ('leise', 0.26, None, [[t(O + f'squish-{(4, 5, 3)[i]}', 0, tempo=(0.9, 1.0, 0.95)[i], lang=0.24), t(O + 'splash-4', -9, 0.1, von=0.22, lang=0.09)] for i in range(3)]),
    # ---------------------------------------------- Die Hand und die Faust
    'fehlgriff': ('mittel', 0.42, None, [[
        t(O + 'slap-1', -1, tempo=(0.72, 0.8, 0.66)[i]), t(I + f'impactPunch_medium_{nr((0, 1, 2)[i])}', -2), t(I + f'impactPlank_medium_{nr(i)}', -7, 0.004, lang=0.25), t(R + f'cloth{(4, 2, 3)[i]}', -9, 0.07, lang=0.25)] for i in range(3)]),
    'packen': ('mittel', 0.34, None, [[
        t(R + f'cloth{(2, 4)[i]}', 0, lang=0.3, eq=hell(6)), t(I + f'impactPunch_medium_{nr(i)}', -4, 0.0, eq=hell(4)), t(M + '028', -9, 0.0, lang=0.12)] for i in range(2)]),
    'entwischt': ('mittel', 0.3, None, [[
        t(R + f'cloth{(4, 2)[i]}', 0, tempo=1.45, eq=hell(6)), t(O + 'pop-2', -5, 0.05, tempo=(1.1, 1.0)[i]), t(M + f'00{(1, 3)[i]}', -7, 0.03, lang=0.25)] for i in range(2)]),
    'ranken_halten': ('laut', 0.85, None, [[
        t(O + f'leaves-{(1, 2)[i]}', 0, von=(0.0, 0.05)[i], lang=0.6, an=0.004, eq=(('ls', 400, 0.7, 6),)), t(O + 'twig_snap-2', -4, 0.02, von=0.385, lang=0.14, tempo=0.8), t(O + 'twig_snap-1', -5, 0.4, tempo=0.8), KRIBBEL(3 + i, -3, 0.48, 0.34)] for i in range(1)]),
    'klebeband': ('laut', 0.95, None, [[
        t(M + '164', 0, 0, von=0.1, lang=0.62, tempo=1.12, eq=(('hp', 500, 0.7, 0), ('bell', 2400, 1.0, 7))), t(O + 'zipper-1', -7, 0.05, von=1.18, lang=0.5, eq=hoch(700)), t(O + 'paper-3', -1, 0.62, von=0.34, lang=0.1, eq=hell(8)), t(R + 'bookPlace3', -6, 0.76)]]),
    'moebel_hoch': ('mittel', 0.66, None, [[
        t(I + f'impactWood_medium_{nr((0, 2)[i])}', -2, 0, eq=hell(6)), t(I + f'impactWood_light_{nr(i)}', -6, 0.07), t(R + f'creak{(2, 1)[i]}', -9, 0.05, von=(0.0, 0.08)[i], lang=0.42, tempo=0.68), t(O + 'sawing-1', -9, 0.04, von=0.03, lang=0.2, tempo=0.5, eq=tief(1800))] for i in range(1)]),
    'moebel_hin': ('laut', 0.5, None, [[
        t(I + f'impactWood_heavy_{nr((0, 3, 4)[i])}', 0, eq=(('hs', 500, 0.7, 9),)), t(I + f'impactPlank_medium_{nr((4, 0, 3)[i])}', -2, 0.003, eq=hell(8)), t(R + f'bookPlace{(1, 2, 3)[i]}', -4, 0.002, tempo=0.8), t(I + f'impactWood_medium_{nr(i)}', -6, 0.1, eq=hell(6)), t(I + f'impactPlank_medium_{nr(i)}', -13, 0.17)] for i in range(3)]),
    'karton_hoch': ('mittel', 0.42, None, [[
        t(R + 'bookOpen', 0, tempo=(0.8, 0.9)[i]), t(O + f'paper-{(2, 5)[i]}', -3, 0.03, von=(0.2, 0.15)[i], lang=0.3, tempo=0.85)] for i in range(2)]),
    'karton_hin': ('mittel', 0.45, 'rolle', [[
        t(R + 'bookPlace1', 0, tempo=(0.68, 0.78)[i]), t(I + f'impactGeneric_light_{nr(i)}', -6), t(R + f'bookPlace{(2, 1)[i]}', -7, 0.14, tempo=0.85), t(O + 'paper-2', -12, 0.12, von=0.25, lang=0.15)] for i in range(2)]),
    'weggeweht': ('mittel', 1.0, None, [[
        t(M + '005', 0, 0, von=(0.1, 0.9)[i], lang=0.72, an=0.03, aus=0.25, tempo=0.95), t(O + 'whoosh-4', -9, 0, lang=0.66, aus=0.4, an=0.02, eq=tief(5000)), t(O + f'paper-{(5, 4)[i]}', -5, 0.12, eq=hell(3)), t(O + 'paper-1', -8, 0.42, von=0.1, lang=0.25),
        t(R + f'bookPlace{(3, 2)[i]}', -3, 0.7), t(O + 'paper-2', -7, 0.72, von=0.22, lang=0.2)] for i in range(1)]),
    'holz_bricht': ('mittel', 0.95, None, [[
        t(O + 'wood_chop-1', 0, lang=0.5, eq=hell(4)), t(O + f'twig_snap-{(1, 2)[i]}', -3, 0.01, von=(0.055, 0.385)[i], lang=0.2, tempo=0.5), t(O + f'wood_chop-{(4, 2)[i]}', -4, 0.05), t(I + f'impactPlank_medium_{nr((0, 3)[i])}', -4, 0.34, eq=hell(8)), t(I + f'impactPlank_medium_{nr((4, 1)[i])}', -8, 0.5, eq=hell(8)), t(I + f'impactWood_medium_{nr(i)}', -10, 0.62)] for i in range(1)]),
    'pappe_reisst': ('mittel', 0.62, None, [
        [t(M + '164', 0, 0, von=0.1, lang=0.34, tempo=0.85, eq=hell(5)), t(O + 'paper-5', -4, 0.1, von=0.2, lang=0.3), t(R + 'bookPlace2', -5, 0.4, tempo=0.8)]]),
    'tasse_zerspringt': ('mittel', 0.95, None, [
        [t(F + 'porcelain-4', 0, von=0.0, lang=0.2), t(O + 'dishes-2', -2, 0.004, tempo=1.1), t(F + 'porcelain-4', -7, 0.21, von=0.26, lang=0.4, tempo=1.25), t(O + 'dishes-4', -10, 0.3, tempo=1.4), *reihe([I + 'impactGlass_light_001', I + 'impactGlass_light_002'], (0.35, 0.47, 0.56, 0.68), (-11, -13, -15, -18), tempo=1.5)]]),
    'stoff_platzt': ('mittel', 0.62, None, [[
        t(I + f'impactSoft_heavy_{nr(i)}', -4, lang=0.3), t(M + '164', -1, 0.01, von=(0.15, 0.45)[i], lang=0.2, tempo=0.62, eq=(('bell', 1300, 0.8, 6),)), t(R + f'cloth{(3, 1)[i]}', -3, 0.08, eq=hell(6)), t(O + 'leaves-3', -16, 0.18, von=0.1, lang=0.4, tempo=0.7)] for i in range(1)]),
    'blech_beult': ('mittel', 0.95, None, [[
        t(O + f'clang-{(1, 2)[i]}', 0, lang=0.7, aus=0.5, eq=hell(5)), t(I + f'impactMetal_medium_{nr((0, 3)[i])}', -3), t(R + f'metalPot{(2, 3)[i]}', -7, 0.2, von=(0.14, 0.12)[i], lang=0.6)] for i in range(1)]),
    # ---------------------------------------------- Durch das Haus
    'dielen': ('mittel', 0.85, None, [[
        t(I + f'impactPlank_medium_{nr((0, 3)[i])}', 0, eq=hell(9)), t(I + f'impactWood_light_{nr((0, 2)[i])}', -2, 0.13, eq=hell(4)), t(O + 'sawing-1', -5, 0.24, von=(0.03, 0.27)[i], lang=0.19, tempo=0.52, eq=tief(2200)), t(I + f'impactWood_medium_{nr(i)}', -4, 0.62, eq=hell(6))] for i in range(2)]),
    'klappe': ('mittel', 0.68, None, [[
        t(R + 'doorClose_4', 0, lang=0.2, tempo=(1.2, 1.35)[i], eq=hell(7)), *reihe([I + f'impactGeneric_light_{nr(i)}', I + f'impactGeneric_light_{nr(i + 2)}'], (0.0, 0.17, 0.32, 0.45), (-3, -4, -8, -12), eq=hell(7)), t(R + 'creak3', -15, 0.03, tempo=(0.9, 1.1)[i])] for i in range(2)]),
    'gitter': ('mittel', 0.85, None, [[
        t(F + 'gate-1', 0, von=0.45, lang=0.55, aus=0.3), t(I + f'impactMetal_light_{nr(i + 4)}', -2, 0, tempo=0.85), t(I + f'impactMetal_light_{nr(i)}', -6, 0.19), t(I + f'impactMetal_medium_{nr((0, 3)[i])}', -4, 0.4), t(I + f'impactMetal_light_{nr(i + 2)}', -10, 0.6), t(R + 'cloth2', -10, 0.1, eq=hell(5))] for i in range(1)]),
    'rohr_rutscht': ('mittel', 0.95, 'rohr', [[
        t(O + f'clang-{(3, 1)[i]}', -7, 0, lang=0.4, aus=0.3), t(R + f'cloth{(3, 1)[i]}', 0, 0.02, tempo=0.8, eq=hell(6)), t(O + f'squish-{(4, 3)[i]}', -7, 0.2, tempo=0.85), t(R + f'cloth{(1, 3)[i]}', -2, 0.38, tempo=0.7, eq=hell(5)), t(O + 'bubbles-3', -8, 0.55)] for i in range(1)]),
    'rolle_rutscht': ('mittel', 1.2, 'rolle', [[
        t(R + 'cloth3', -3, 0, tempo=0.62, eq=hell(5)), t(O + 'paper-5', -3, 0.02, von=0.1, lang=0.45, tempo=(0.75, 0.55)), t(O + 'paper-2', -6, 0.5, von=0.12, lang=0.38, tempo=(0.75, 0.6)), t(R + 'bookPlace1', 0, 1.0, tempo=0.7), t(I + 'impactSoft_medium_001', -4, 1.0)]]),
    'pappe_schlupf': ('mittel', 0.52, None, [[
        t(O + f'paper-{(5, 2)[i]}', 0, von=(0.1, 0.16)[i], lang=0.4, tempo=0.85), t(R + 'bookOpen', -3, 0.0, tempo=0.85), t(R + f'bookPlace{(2, 3)[i]}', -5, 0.24, tempo=0.9)] for i in range(2)]),
    'zugenagelt': ('mittel', 0.4, None, [[
        t(I + f'impactWood_medium_{nr((0, 2)[i])}', 0, eq=hell(7)), t(I + f'impactWood_medium_{nr((3, 1)[i])}', -2, 0.17, eq=hell(7)), t(I + f'impactPlank_medium_{nr(i)}', -8, 0.17)] for i in range(2)]),
    'tuer_auf': ('mittel', 0.95, None, [[
        t(R + f'doorOpen_{(1, 2)[i]}', 0, von=(0.13, 0.12)[i], lang=0.4), t(R + f'creak{(1, 2)[i]}', -11, 0.12, tempo=0.55), t(I + 'impactPlank_medium_002', -9, 0.42, eq=hell(6))] for i in range(1)]),
    # Das Knarren ist erst nach 0,07 s zu hören, und erst dort beginnt das Stück: Zu fällt die Tür so nach 0,38 s.
    'tuer_zu': ('mittel', 0.8, None, [[
        t(R + 'creak3', -13, 0, tempo=0.6), t(R + f'doorClose_{(1, 4)[i]}', 0, 0.45, eq=hell(3)), t(I + f'impactWood_medium_{nr(i)}', -4, 0.45, eq=hell(5))] for i in range(1)]),
    'ausgang_auf': ('mittel', 1.1, None, [[
        t(O + 'wood_chop-4', -2, 0), t(O + 'twig_snap-1', -8, 0.0, von=0.055, lang=0.14, tempo=0.6), t(R + 'creak2', -10, 0.25, von=0.5, lang=0.28, tempo=0.6), t(R + f'doorOpen_{(2, 1)[i]}', -3, 0.28, von=(0.12, 0.13)[i], lang=0.25),
        t(I + f'impactPlank_medium_{nr((4, 0)[i])}', 0, 0.5, eq=hell(8)), t(I + f'impactWood_heavy_{nr(i)}', -2, 0.5, eq=hell(8)), t(I + f'impactWood_light_{nr(i)}', -7, 0.64)] for i in range(1)]),
    # ---------------------------------------------- Schlösser
    'nesteln': ('leise', 0.55, None, [
        [t(O + 'unlock-1', 0, von=0.0, lang=0.5)], [t(O + 'unlock-3', 0, von=0.1, lang=0.48, eq=hoch(400))],
        [t(O + 'unlock-2', 0, von=0.16, lang=0.42), t(R + 'metalClick', -9, 0.33, von=0.085, lang=0.1)], [t(R + 'metalClick', -2, 0, von=0.085, lang=0.3), t(O + 'unlock-4', -3, 0.2)]]),
    'scheppern': ('laut', 0.95, None, [[
        t(R + f'metalPot{(3, 1)[i]}', 0, lang=0.62), t(I + f'impactMetal_medium_{nr((3, 0)[i])}', -3), t(R + 'metalPot2', -5, 0.3, von=0.14, lang=0.5), t(I + 'impactTin_medium_003', -7, 0.46)] for i in range(1)]),
    # ---------------------------------------------- Krachmacher
    # Jedes Stück ist EIN Aufschlag; wann er kommt, sagt die Bewegung (AUFPRALL in modelle/krachbewegung.ts).
    'ente_quietscht': ('mittel', 0.2, None, [[t(O + 'bicycle_horn-1', 0, von=(0.02, 0.31)[i], lang=0.3, tempo=(1.6, 1.75)[i], an=0.004, eq=(('hp', 500, 0.7, 0), ('bell', 2600, 0.8, 5))), t(I + f'impactSoft_medium_{nr(i)}', -12, 0, lang=0.1)] for i in range(2)]),
    'diele_knarrt': ('mittel', 0.4, None, [
        [t(R + 'creak1', 0, von=0.09, tempo=0.72), t(I + 'impactWood_light_000', -8, 0.0, eq=hell(4))],
        [t(R + 'creak2', 0, von=0.3, tempo=0.78), t(I + 'impactWood_light_002', -3, 0.0, eq=hell(4))]]),
    'diele_klappt': ('mittel', 0.16, None, [[
        t(I + f'impactPlank_medium_{nr((0, 3, 4)[i])}', 0, eq=hell(8)), t(I + f'impactWood_medium_{nr(i)}', -4, eq=hell(5))] for i in range(3)]),
    'gloeckchen': ('mittel', 0.42, None, [
        [t(O + 'bell-5', 0, von=0.035, lang=0.34, aus=0.24, tempo=0.78)], [t(O + 'bell-2', 0, lang=0.34, aus=0.24, tempo=0.78)]]),
    'folie_knallt': ('mittel', 0.09, None, [
        [t(O + 'pop-4', 0), t(O + 'plastic-1', -10, 0.002, von=0.17, lang=0.08)], [t(O + 'pop-4', 0, tempo=1.25), t(O + 'plastic-3', -9, 0.002, von=0.6, lang=0.08)], [t(O + 'pop-1', 0, tempo=1.45), t(O + 'plastic-1', -9, 0.002, von=0.3, lang=0.08)]]),
    'kruemel_knirschen': ('mittel', 0.2, None, [
        [t(O + 'eat-3', 0, von=0.33, lang=0.2, eq=hoch(300)), t(I + 'footstep_snow_000', -6, eq=hell(9))],
        [t(O + 'eat-2', 0, von=0.14, lang=0.2, eq=hoch(300)), t(I + 'footstep_snow_003', -6, eq=hell(9))],
        [t(O + 'eat-3', 0, von=0.2, lang=0.2, tempo=1.1, eq=hoch(300)), t(O + 'eat-2', -3, 0.03, von=0.18, lang=0.17, eq=hoch(300))]]),
    'dose_scheppert': ('laut', 0.26, None, [[
        t(I + f'impactTin_medium_{nr((0, 1, 3, 4)[i])}', 0, tempo=1.1, eq=hell(8)), t(I + f'impactMetal_light_{nr(i)}', -9, 0.002, tempo=0.8), *([t(R + f'metalPot{(3, 2)[i // 2]}', -6, 0.004, lang=0.24)] if i % 2 == 0 else [])] for i in range(4)]),
    'dosen_rollen': ('mittel', 0.75, None, [[
        *rollen([I + 'impactTin_medium_001', I + 'impactTin_medium_004', I + 'impactMetal_light_002'], 0.68, (0.04, 0.075), (0, -11), 5, lang=0.06, eq=hell(4))]]),
    'murmel_klickt': ('mittel', 0.09, None, [[
        t(I + f'impactGlass_light_{nr((0, 2, 4)[i])}', 0, tempo=(1.3, 1.45, 1.2)[i], lang=0.09)] for i in range(3)]),
    'murmeln_rollen': ('leise', 1.5, None, [[
        *rollen([I + 'impactWood_light_001', I + 'impactGeneric_light_002', I + 'impactGlass_light_004'], 1.46, (0.022, 0.06), (0, -13), 11, lang=0.05, eq=hell(4))]]),
    # Geschirr, das auf seiner Kante kippelt, so oft wie in modelle/klappern.ts.
    'klirren': ('leise', 0.72, None, [[
        *reihe([O + 'dishes-4', F + 'porcelain-1', F + 'porcelain-5'][i:] + [I + 'impactGlass_light_002'], (0, 0.05, 0.23, 0.29, 0.45, 0.67), (0, -6, -3, -9, -8, -14), lang=0.2, tempo=(1.15, 1.3)[i]), *reihe([I + 'impactMetal_light_003', I + 'impactGlass_light_001'], (0.02, 0.24, 0.46), (-10, -12, -16), tempo=1.5, lang=0.1)] for i in range(2)]),
    # ---------------------------------------------- Das Alien
    # ---------------------------------------------- Pannen
    'panne_kessel': ('laut', 1.7, None, [[
        t(O + 'steam_whistle-2', 0, 0.0, von=0.02, lang=2.3, tempo=(1.75, 2.1), an=0.02, aus=0.2, eq=(('bell', 1900, 0.7, 4),)), t(O + 'steam_whistle-1', -7, 0.15, lang=1.9, tempo=2.0, an=0.1, aus=0.2), t(O + 'hiss-1', -8, 0.1, an=0.2, aus=0.4), t(O + 'hiss-3', -7, 0.75, an=0.1, aus=0.4), t(I + 'impactTin_medium_000', -4, 0.0)]]),
    'kessel_pfeift': ('leise', 2.0, None, [[
        t(O + 'steam_whistle-2', 0, 0.0, von=0.5, lang=1.6, tempo=1.9, an=0.12, aus=0.12, genau=True), t(O + 'steam_whistle-2', 0, 0.7, von=0.5, lang=1.6, tempo=1.9, an=0.12, aus=0.12, genau=True), t(O + 'steam_whistle-2', 0, 1.28, von=0.6, lang=1.36, tempo=1.9, an=0.12, aus=0.12, genau=True),
        t(O + 'hiss-1', -13, 0.0, an=0.12, aus=0.3), t(O + 'hiss-2', -13, 0.6, an=0.2, aus=0.3), t(O + 'hiss-3', -13, 1.2, an=0.2, aus=0.2)]]),
    'panne_fliege': ('laut', 2.3, None, [[t(F + 'bee-2', 0, 0, von=0.36, lang=2.6, tempo=1.22, an=0.01, eq=(('ls', 300, 0.7, -4), ('hs', 1000, 0.7, 6))), t(I + 'impactGlass_light_000', -9, 1.95, tempo=0.8)]]),
    'panne_suppe': ('laut', 2.5, None, [[
        t(O + 'bubbles-1', 0, 0, von=0.09, lang=2.0, eq=hell(4)), t(O + 'bubbles-5', -2, 0.55), t(O + 'bubbles-2', -2, 1.0), t(O + 'bubbles-5', -1, 1.35, tempo=0.9), *reihe([R + 'metalPot2', I + 'impactMetal_light_001', I + 'impactMetal_light_002'], (0.62, 0.95, 1.12, 1.24, 1.34, 1.43), (-9, -9, -8, -8, -7, -7), lang=0.12),
        t(F + 'frying_sizzle-2', -6, 1.5, von=0.4, lang=0.95, an=0.02, aus=0.6)]]),
    'panne_rohr': ('laut', 2.3, None, [[
        t(R + 'metalPot3', -1, 0, lang=0.3), t(I + 'impactMetal_medium_003', 0), t(O + 'car_crash-2', -5, 0, lang=0.3), t(O + 'splash-3', 0, 0.08, von=0.05, lang=1.9, an=0.02, aus=0.9), t(O + 'toilet_flush-3', -4, 0.12, von=0.3, lang=2.0, an=0.03, aus=0.7), t(O + 'spray-2', -13, 0.06, von=0.03, lang=1.4, aus=0.8), t(O + 'splash-2', -5, 0.9), t(O + 'splash-5', -6, 1.3)]]),
    # Nur die Trommel; die Pieper des Trockners rechnet das Spiel dazu.
    'trommel': ('laut', 2.2, None, [[
        t(F + 'generator-1', -9, 0, lang=2.1, tempo=(1.0, 0.35), an=0.01, aus=0.9), *reihe([I + 'impactSoft_heavy_001', I + 'impactSoft_heavy_003', I + 'impactSoft_heavy_004'], (0, 0.2, 0.42, 0.68, 1.0, 1.4, 1.9), (0, -1, -2, -3, -4, -6, -8), eq=(('hs', 350, 0.7, 9),)), *reihe([I + 'impactTin_medium_002', I + 'impactTin_medium_000'], (0.01, 0.43, 1.01, 1.41), (-12, -13, -15, -17), tempo=0.7)]]),
    'panne_teller': ('laut', 2.2, None, [[
        *reihe([F + 'porcelain-5', O + 'dishes-2', F + 'porcelain-1'], (0, 0.36, 0.66, 0.91, 1.12, 1.29, 1.42, 1.52, 1.59, 1.65, 1.7), (-6, -6, -5, -5, -4, -5, -5, -6, -7, -8, -9), lang=0.24, tempo=1.1), t(F + 'porcelain-4', -9, 0.1, tempo=0.9), t(F + 'porcelain-3', -8, 0.75), t(O + 'dishes-3', 0, 1.74), t(O + 'dishes-4', -4, 1.76, tempo=0.9)]]),
    'panne_katze': ('laut', 2.2, None, [[t(O + 'cat-1', 0, 0, von=0.09, lang=0.78, an=0.01, eq=hoch(300)), t(O + 'cat-3', 0, 0.95, von=0.3, lang=0.9, tempo=1.25, an=0.01, eq=(('hp', 300, 0.7, 0), ('hs', 1200, 0.7, 6))), t(O + 'hiss-1', -9, 1.6, an=0.03, tempo=0.8, aus=0.4)]]),
    'panne_buecher': ('laut', 2.2, None, [[
        *reihe([R + 'bookPlace1', R + 'bookPlace2', R + 'bookPlace3'], (0, 0.42, 0.72, 0.9, 1.03, 1.13, 1.22, 1.3, 1.42, 1.58), (-2, -2, -1, -1, 0, 0, 0, -1, -3, -6), tempo=0.75), *reihe([I + 'impactSoft_medium_000', I + 'impactWood_medium_001'], (0, 0.42, 0.9, 1.13, 1.3), (-4, -5, -4, -3, -4)), t(R + 'bookFlip1', -5, 1.45, von=0.29), t(R + 'bookFlip2', -6, 1.72), t(R + 'bookClose', -6, 1.62)]]),
    'panne_schalter': ('laut', 1.2, None, [[
        *reihe([M + '066', O + 'lever-1', M + '067', O + 'lever-2'], (0, 0.16, 0.32, 0.48), (0, 0, -1, 0), lang=0.15), *reihe([O + 'lever-2', O + 'lever-1'], (0, 0.16, 0.32, 0.48), (-3, -5, -2, -1), tempo=0.85), t(F + 'generator-2', -7, 0, lang=0.95, tempo=(1.0, 0.45), aus=0.6)]]),
    # ---------------------------------------------- Sabotage: Laserkanone und Rohr
    'abzug_knarzt': ('mittel', 0.8, None, [[
        t(F + 'gate-2', 0, 0, von=0.44, lang=0.6, eq=hell(4)), t(R + 'creak2', -5, 0.02, tempo=0.62, lang=0.4), t(R + 'creak1', -7, 0.2, tempo=0.5, von=0.28, lang=0.24), t(I + 'impactMetal_medium_000', -1, 0.6, tempo=0.8), t(R + 'metalLatch', -4, 0.6, tempo=0.7)]]),
    'laser_laedt': ('mittel', 0.84, None, [[
        t(F + 'generator-1', -2, 0, von=0.2, lang=0.85, tempo=(0.8, 1.25), an=0.03, aus=0.03), t(O + 'electric-1', -4, 0, von=0.1, lang=0.8, an=0.5, aus=0.03, eq=hoch(1500)), *rollen([F + 'matchstick-5', F + 'lighter-4'], 0.74, (0.1, 0.02), (-8, -3), 21, lang=0.03, eq=hoch(1200))]]),
    'laser_schuss': ('laut', 0.85, None, [[
        t(S + f'laserLarge_{nr((0, 3)[i])}', 0, 0, eq=(('ls', 200, 0.7, -5), ('hs', 1000, 0.7, 5))), t(O + 'whip-1', -3, 0, lang=0.2), t(O + 'gunshot-1', -2, 0, lang=0.4, tempo=0.75, aus=0.3), t(I + f'impactPunch_heavy_{nr(i)}', -2, 0.01, eq=hell(6)), t(S + 'explosionCrunch_001', -5, 0.02, lang=0.7, aus=0.5)] for i in range(1)]),
    'laser_treffer': ('laut', 0.95, None, [[
        t(S + 'impactMetal_003', -2, 0, eq=hell(8)), t(O + f'clang-{(2, 1)[i]}', 0, 0.0, lang=0.4, aus=0.3, eq=hell(6)), t(I + f'impactMetal_light_{nr(i)}', -5, 0.0, tempo=0.7), t(O + f'hiss-{(1, 2)[i]}', -7, 0.03, an=0.01, aus=0.5, tempo=0.85), t(F + 'frying_sizzle-2', -8, 0.12, von=1.2, lang=0.8, aus=0.5)] for i in range(1)]),
    'rohr_platzt': ('laut', 1.35, None, [[
        t(O + 'car_crash-2', -2, 0, lang=0.3, tempo=1.1), t(I + 'impactMetal_medium_003', 0), t(M + '164', -5, 0.01, von=0.15, lang=0.14, tempo=0.8, eq=(('bell', 1500, 1, 8),)), t(R + 'metalPot3', -4, 0.03, lang=0.25), t(O + 'splash-3', 0, 0.1, von=0.3, lang=1.2, an=0.015, aus=0.5), t(O + 'spray-2', -11, 0.09, von=0.03, lang=1.1, aus=0.6), t(O + 'splash-2', -3, 0.35), t(O + 'toilet_flush-3', -5, 0.15, von=0.3, lang=1.1, aus=0.4)]]),
    # ---------------------------------------------- Sabotage: Domino und Teller
    'stein_schabt': ('mittel', 0.28, None, [[
        t(O + 'sawing-1', 0, 0, von=(0.03, 0.72)[i], lang=0.13, tempo=0.48, eq=(('ls', 200, 0.7, 4),)), t(O + 'ice-4', -6, 0.0, von=0.12, lang=0.24, tempo=0.95, an=0.02), t(I + f'impactMining_{nr(i)}', -8, 0.0, lang=0.2, eq=hell(8))] for i in range(1)]),
    'domino_kippt': ('mittel', 0.3, None, [[
        t(I + f'impactWood_heavy_{nr((1, 2)[i])}', 0, eq=(('hs', 500, 0.7, 9),)), t(I + f'impactPlank_medium_{nr((1, 2)[i])}', -2, 0.002, eq=hell(8)), t(O + 'hammer-4', -9, tempo=0.6, lang=0.08), t(I + f'footstep_concrete_{nr(i)}', -7, eq=hell(8))] for i in range(2)]),
    'regal_rumst': ('laut', 0.7, None, [[
        t(I + f'impactWood_heavy_{nr(i)}', 0, eq=(('hs', 500, 0.7, 9),)), t(I + f'impactPlank_medium_{nr((4, 0)[i])}', -1, 0.002, eq=hell(8)), t(I + f'impactGlass_light_{nr(i)}', -6), t(O + 'dishes-4', -9, 0.05, aus=0.4), t(F + 'porcelain-3', -11, 0.12, von=0.1)] for i in range(2)]),
    # Je Teller ein Ruf: Sie rollen nacheinander von der Kante.
    'teller_scherben': ('laut', 0.66, None, [[
        *[[t(O + 'dishes-3', 0, von=0.26, lang=0.3), t(F + 'porcelain-4', -1, von=0.48, lang=0.2)], [t(O + 'dishes-2', 0), t(F + 'porcelain-2', 0, von=0.425, lang=0.28)],
          [t(O + 'dishes-3', 0, tempo=0.88, von=0.26, lang=0.3), t(F + 'porcelain-4', -2, von=0.26, tempo=1.1)], [t(O + 'dishes-2', -1, tempo=0.88), t(F + 'porcelain-2', -2, von=0.425, lang=0.28, tempo=1.15)]][i],
        *reihe([I + f'impactGlass_light_{nr(i + k)}' for k in (0, 2)], (0.13 + 0.01 * i, 0.22, 0.31 - 0.01 * i, 0.44, 0.55), (-8, -9, -11, -14, -17), tempo=1.7)] for i in range(4)]),
    # ---------------------------------------------- Das Einmachglas
    # Ins Stroh, und das Glas darunter antwortet dumpf.
    'glas_rein': ('mittel', 0.62, None, [[
        t(I + 'impactSoft_heavy_001', 0, eq=hell(7)), KRIBBEL(0, -2, 0.0, 0.4), KRIBBEL(2, -7, 0.1, 0.3), t(I + 'impactGlass_heavy_002', -2, 0.004, tempo=0.62, eq=(('bell', 900, 0.8, 8),)), t(I + 'impactGlass_medium_001', -7, 0.006, tempo=0.5, aus=0.35), t(R + 'cloth1', -8, 0.03, lang=0.25, eq=hell(5))]]),
    # Setzt auf, dann dreimal nachgefasst; beim letzten Mal geht es nicht weiter.
    'deckel_schraubt': ('mittel', 0.86, None, [[
        t(I + 'impactMetal_light_001', -1, 0, tempo=0.85), t(R + 'metalPot3', -5, 0, lang=0.16), t(I + 'impactGlass_medium_001', -9, 0.002, lang=0.2),
        *[t(O + 'wrench-1', -2, ab + 0.01, von=von, lang=0.16, tempo=0.8, an=0.02, aus=0.03) for ab, von in ((0.02, 0.35), (0.28, 0.7), (0.57, 1.4))],
        *[t(O + 'sawing-1', -5, ab + 0.01, von=von, lang=0.2, tempo=1.02, an=0.02, aus=0.03, eq=hoch(700)) for ab, von in ((0.02, 0.03), (0.28, 0.29), (0.57, 0.55))],
        t(R + 'metalLatch', -6, 0.765, tempo=0.8), t(I + 'impactGlass_heavy_003', -5, 0.765, lang=0.09)]]),
    'glas_klopft': ('mittel', 0.16, None, [[
        t(I + f'impactGlass_heavy_{nr((0, 2, 3, 4)[i])}', 0, tempo=(0.9, 0.95, 0.72, 0.82)[i], lang=0.15, eq=(('bell', 1100, 0.7, 6), ('lp', 3600, 0.7, 0))), t(I + f'impactPunch_medium_{nr(i)}', -5, lang=0.12, eq=hell(5))] for i in range(4)]),
    # ---------------------------------------------- Sabotage: Aufziehauto und Strom
    'schluessel_ratscht': ('mittel', 0.38, None, [[t(M + '133', 0, lang=0.33, tempo=(0.97, 1.05, 0.9)[i], eq=(('ls', 400, 0.7, -4),))] for i in range(3)]),
    'auto_faehrt': ('mittel', 1.25, None, [[
        t(O + 'turret-1', -2, 0, von=0.1, lang=1.55, tempo=(0.95, 1.55), an=0.02, aus=0.06, eq=(('hp', 500, 0.7, 0), ('hs', 1500, 0.7, 6))), t(O + 'spring-5', -13, 0, lang=0.7, tempo=(0.5, 0.75), eq=hoch(500)), *rollen([I + 'impactWood_light_001', I + 'impactTin_medium_002', I + 'impactGeneric_light_003'], 1.18, (0.055, 0.024), (-6, -2), 51, lang=0.05, eq=hell(5))]]),
    'auto_springt': ('mittel', 0.6, None, [[
        t(I + 'impactPlank_medium_004', 0, eq=hell(8)), t(I + 'impactTin_medium_001', -3), t(I + 'impactPlank_medium_000', -2, 0.075, eq=hell(8)), t(I + 'impactMetal_light_001', -8, 0.075, tempo=0.8), t(M + '002', -2, 0.1, tempo=0.95, an=0.05)]]),
    'auto_kracht': ('laut', 0.95, None, [[
        t(O + f'car_crash-{(1, 2)[i]}', -1, 0, lang=0.5, tempo=1.45, eq=hoch(200)), t(I + f'impactTin_medium_{nr(i)}', 0, 0.0, eq=hell(8)), t(I + f'impactMetal_medium_{nr((0, 3)[i])}', -2), t(R + f'metalPot{(3, 2)[i]}', -5, 0.1), *reihe([I + f'impactTin_medium_{nr(k)}' for k in range(3)], (0.2, 0.33, 0.47), (-6, -8, -11), tempo=1.2, eq=hell(8)), t(O + 'spring-4', -9, 0.1, lang=0.5)] for i in range(1)]),
    'strom_knistert': ('laut', 1.0, None, [[
        t(O + 'electric-1', -1, 0, von=0.0, lang=0.78, aus=0.012), *rollen([F + 'matchstick-5', F + 'lighter-4', F + 'matchstick-2'], 0.72, (0.05, 0.03), (-2, 0), 61, lang=0.03, eq=hoch(900)), t(F + 'matchstick-1', -3, 0.02, lang=0.3), t(M + '066', 0, 0.78, lang=0.2), t(O + 'lever-1', 0, 0.78), t(O + 'lever-2', -2, 0.785, tempo=0.7)]]),
    # ============================================== Nach dem Anhören neu gemischt: eigene Klänge (Q), Aufnahmen und Orchester (V) übereinander
    # ---------------------------------------------- Das Alien ist riesig: Der Boden gibt nach, nichts quietscht
    'alien_schritt': ('laut', 0.8, None, [[
        t(Q + 'bums_riese', 0, tempo=(1, 0.93, 1.06, 0.97)[i]), t(I + f'impactSoft_heavy_{nr((0, 1, 3, 4)[i])}', -2, tempo=0.8, eq=tief(1100)), t(O + f'ground_slam-{(1, 2, 3, 4)[i]}', -7, lang=0.5, eq=tief(700)), t(I + f'impactPunch_heavy_{nr((0, 2, 3, 4)[i])}', -5, tempo=0.72, eq=tief(1600)),
        t(W + 'booms-and-bass/boom-hit-soft', -8, 0.01, lang=0.7, aus=0.4), t(I + f'impactPlank_medium_{nr(i)}', -17, 0.05, tempo=0.6, eq=tief(1400))] for i in range(4)]),
    'alien_schritt_selbst': ('leise', 0.34, None, [[
        t(I + f'footstep_wood_{nr((0, 2, 3, 4)[i])}', 0, tempo=0.74, eq=tief(2600)), t(R + f'footstep0{(1, 4, 6, 8)[i]}', -5, 0.002, tempo=0.78, eq=tief(3000)), t(I + f'impactSoft_medium_{nr(i)}', -3, tempo=0.85), t(Q + 'bums_schritt', -9), t(R + f'cloth{(2, 4, 1, 3)[i]}', -16, 0.05, lang=0.2)] for i in range(4)]),
    # Zwei Tritte, es reibt sich die Hände und brummt zufrieden.
    'alien_da': ('laut', 1.45, None, [[
        *[t(Q + 'bums_riese', -i, ab, tempo=1 - 0.05 * i) for i, ab in enumerate((0, 0.27))], *[t(I + f'impactSoft_heavy_{nr(i)}', 4, ab, tempo=0.8, eq=tief(1200)) for i, ab in enumerate((0, 0.27))], *[t(O + f'ground_slam-{i + 2}', -8, ab, lang=0.4, eq=tief(700)) for i, ab in enumerate((0, 0.27))],
        *[t(R + f'cloth{k}', l, ab, lang=0.2, tempo=0.8, an=0.02, eq=hell(4)) for k, l, ab in ((1, -2, 0.56), (3, -1, 0.72), (1, -1, 0.88), (3, -3, 1.03))], t(Q + 'grummeln', -7, 0.66), t(F + 'gasp-1', -12, 0.66, tempo=0.8)]]),
    # Es brummt unwillig, greift zum Werkzeugkasten und stapft los.
    'alien_geht': ('mittel', 1.6, None, [[
        t(Q + 'grummeln', -2, 0), t(O + 'roar-4', 0, 0, lang=0.5, tempo=0.9, aus=0.1), t(W + 'mechanical/mechanical-latch-heavy', -5, 0.5), t(R + 'handleCoins', -11, 0.56, lang=0.4, tempo=0.7), t(O + 'wrench-1', -7, 0.58, von=0.35, lang=0.34, tempo=0.85), t(O + 'chain-2', -12, 0.6, lang=0.35),
        *[t(Q + 'bums_riese', l, ab) for l, ab in ((-5, 0.86), (-8, 1.2))], *[t(I + f'impactSoft_heavy_{nr(i)}', l, ab, tempo=0.8, eq=tief(1200)) for i, (l, ab) in enumerate(((-6, 0.86), (-9, 1.2)))]]]),
    'alien_kommt': ('laut', 2.3, 'saal', [[
        *noten('tuba', ((41, 0), (41, 0.24), (35, 0.48)), 0.2, 0, lang3=1.3), *noten('posaune', ((53, 0), (53, 0.24), (47, 0.48)), 0.2, -2, lang3=1.3), *noten('posaune', ((54, 0.48),), 1.2, -6), *noten('horn', ((59, 0.48), (65, 0.48)), 1.2, -7), *noten('cello', ((41, 0.48),), 1.3, -6),
        *[t(V + 'VSCO 1 Percussion/drums/bass/bdrum_fff_1', l, ab, lang=0.9, aus=0.4) for l, ab in ((-5, 0), (-5, 0.24), (-1, 0.48))], t(V + 'Percussion/Timpani/Rolls/Timpani1_Roll_v5_rr1_Sum', -9, 0.5, von=0.3, lang=1.3, aus=1.0)]]),
    # Es wird dünn wie Nebel: Streifen wandern durch den Klang, erst hinauf, dann wieder zurück.
    'alien_geist': ('mittel', 1.25, 'saal', [[
        t(Q + f'phasen{i}', 0, 0, an=0.03), t(S + f'forceField_{nr((0, 3)[i])}', -9, 0.05, tempo=(0.8, 0.7)[i]), t(W + 'reverse-whooshes/reverse-whoosh-short-soft', -9, 0.0, an=0.02), t(Q + f'phasen{i}', -8, 0.13, tempo=1.5, an=0.03)] for i in range(2)]),
    # Knöchel, dann reißt die Faust die Luft mit. Die Luft wird dunkler, statt zu steigen: Steigen heißt, dass die Hand jemanden greift.
    'schlag_anlauf': ('laut', 0.45, None, [[
        t(W + 'whooshes/whoosh-medium-soft', 0, 0, tempo=(1.05, 1.15)[i], lang=0.5, an=0.02, aus=0.06), t(W + 'whooshes/whoosh-medium-hard', -6, 0, tempo=(0.95, 1.05)[i], lang=0.45, aus=0.05, eq=tief(5000)), t(Q + 'wusch_faust', -16, 0, lang=0.45), t(Q + 'wusch_faust_tief', -4, 0, lang=0.45)] for i in range(2)]),
    'einschlag': ('laut', 1.5, None, [[
        t(Q + 'bums_faust', 0), t(I + f'impactPunch_heavy_{nr((1, 3)[i])}', -2, eq=(('bell', 700, 0.8, 6),)), t(O + f'ground_slam-{(1, 3)[i]}', -3, 0.002), t(W + 'cinematic-hits/cinematic-slam-big', -4, 0.002, lang=1.3, aus=0.8), t(I + f'impactWood_heavy_{nr(i)}', -7, 0.01, eq=hell(5)),
        t(I + f'impactPlank_medium_{nr((0, 3)[i])}', -8, 0.006, eq=hell(6)), t(S + 'explosionCrunch_000', -8, 0.01, lang=0.8, aus=0.6), t(Q + 'grollen', -8, 0.06), *reihe([I + f'footstep_concrete_{nr(k)}' for k in range(4)], (0.3, 0.42, 0.57, 0.78), (-17, -18, -20, -23), tempo=1.3)] for i in range(2)]),
    # Mit dem Knöchel geklopft; dann die flache Hand (0,52 s: HORCHEN.anlauf), und etwas Fremdes schwirrt lrrlrlrr über den Boden davon.
    'horchen': ('laut', 2.3, 'tunnel', [[
        t(I + 'impactWood_medium_001', -5, 0, eq=tief(2500)), t(Q + 'triller', -12, 0.06, lang=0.44, an=0.03, aus=0.08),
        t(O + 'slap-1', -4, 0.52, tempo=0.66), t(I + 'impactSoft_heavy_001', -4, 0.52), t(Q + 'bums_kurz', -7, 0.52), t(Q + 'triller_hoch', -2, 0.54, aus=0.3), t(Q + 'triller_hoch', -8, 0.98, tempo=1.18, an=0.05, aus=0.3), t(Q + 'triller_hoch', -14, 1.4, tempo=1.35, an=0.05, aus=0.3),
        t(V + 'Miscellania Raw/Misc 1/alien3_1', -11, 0.56, von=0.2, lang=1.6, tempo=(1.5, 1.2), an=0.05, aus=1.0, eq=hoch(700)), t(S + 'forceField_000', -12, 0.56)]]),
    # Bring: tief, mit einem Triller davor. Bing: hoch.
    'echo': ('mittel', 0.95, 'saal', [[
        *[t(Q + 'glas_tief', l, ab) for l, ab in ((-9, 0), (-7, 0.04), (0, 0.08))], *noten('harfe', ((67, 0.08),), 0.5, -4), t(Q + 'glas_hoch', 0, 0.3), *noten('glocken', ((84, 0.3),), 0.7, -5), *noten('harfe', ((84, 0.3),), 0.5, -7)]]),
    'echo_unten': ('mittel', 1.3, 'tunnel', [[
        t(Q + 'unten_rollt', 0, 0), t(Q + 'unten_summt', -1, 0.0), t(V + 'VSCO 1 Percussion/drums/bass/bdrum_roll_short_1', -5, 0, lang=0.7, aus=0.4), *noten('tuba', ((41, 0.3),), 0.85, -7)]]),
    # Was man vom Krach im Haus hört: Es poltert, fällt nach und grollt durch die Dielen.
    'laerm': ('laut', 1.7, None, [[
        t(Q + 'rumpeln', 0, 0), *[t(I + f'impactWood_heavy_{nr(k)}', l, ab, tempo=0.72, eq=tief(1700)) for k, l, ab in ((0, -2, 0), (2, -4, 0.17), (4, -3, 0.31), (1, -7, 0.55))], t(O + 'thunder-1', -4, 0.02, von=0.48, lang=1.5, aus=1.0, eq=(('hs', 250, 0.7, 5), ('lp', 1500, 0.7, 0))),
        t(O + 'ground_slam-2', -5, 0), t(W + 'booms-and-bass/bass-rumble-short', -6, 0.05, aus=0.6), t(O + 'dishes-4', -22, 0.34, aus=0.4)]]),
    # ---------------------------------------------- Menschen
    # Erst der Tritt: beide Füße stoßen sich kurz nacheinander vom Boden ab, mit Bauch. Dann erst das Zischen. Ohne ihn hing der Sprung in der Luft.
    'sprung': ('leise', 0.3467, None, [[
        t(R + f'footstep0{(2, 5, 7)[i]}', 0, 0, tempo=(1.06, 1.0, 1.12)[i], eq=hell(3)), t(R + f'footstep0{(7, 2, 5)[i]}', -4, 0.019, tempo=(1.16, 1.12, 1.2)[i], eq=hell(2)),
        t(I + f'impactSoft_medium_{nr((1, 3, 4)[i])}', -3, 0, tempo=(1.2, 1.12, 1.28)[i]), t(Q + 'bums_kurz', -6, 0.002, tempo=(1.5, 1.4, 1.62)[i], lang=0.15, aus=0.08),
        t(W + 'whooshes/whoosh-medium-soft', -5, 0.03, tempo=(1.45, 1.6, 1.3)[i], lang=0.5, an=0.02, aus=0.1), t(Q + f'wusch_sprung{i}', -4, 0.028, an=0.012), t(R + f'cloth{(2, 4, 3)[i]}', -14, 0.02, von=0.03, lang=0.14, tempo=1.2)] for i in range(3)]),
    'aufprall': ('mittel', 0.95, None, [[
        t(Q + 'bums_kurz', 0, tempo=(1, 0.92, 1.05)[i]), t(I + f'impactPunch_heavy_{nr((0, 2, 4)[i])}', -2, eq=hell(3)), t(I + f'impactSoft_heavy_{nr(i)}', -3), t(O + f'ground_slam-{(3, 4, 1)[i]}', -4, lang=0.6, aus=0.3), t(I + f'impactPlank_medium_{nr((0, 3, 4)[i])}', -9, 0.003, eq=hell(5)),
        t(R + f'cloth{(1, 3, 1)[i]}', -11, 0.06, lang=0.4, eq=hell(4)), t(Q + 'grollen', -13, 0.04, lang=0.8, aus=0.5), *reihe([I + f'footstep_concrete_{nr(k)}' for k in range(3)], (0.19, 0.3, 0.46), (-17, -19, -22), tempo=1.3)] for i in range(3)]),
    # Nur Blätter und Halme, die zur Seite gedrückt werden und zurückschwingen. Kein Tritt darin.
    'klettern': ('mittel', 0.52, None, [[
        t(O + 'leaves-2', -7, 0, von=(0.05, 0.45, 0.85, 1.2)[i], lang=0.5, tempo=(0.8, 0.9, 0.85, 0.95)[i], an=0.02, aus=0.2), t(O + 'leaves-3', 0, 0.02, von=(0.0, 0.1, 0.24, 0.34)[i], lang=0.42, tempo=(0.8, 0.9, 0.75, 0.84)[i], an=0.03, aus=0.2), KRIBBEL(i, -8, 0.05, 0.4, an=0.03, aus=0.15), t(Q + f'zweige{i % 2}', -20, 0.04)] for i in range(4)]),
    # Meeh, mäh, meee: die Stimme kommt beim Wackeln mit, dazu raschelt der Ärmel.
    'zappeln': ('leise', 0.46, None, [[
        t(Q + f'maeh{i}', 0, 0), t(F + 'gasp-2', -11, 0, lang=0.3, tempo=1.5, aus=0.1), t(R + f'cloth{(4, 2, 3, 1)[i]}', -11, 0, von=(0.03, 0.14, 0.14, 0.02)[i], lang=0.2, tempo=1.15, eq=hell(5))] for i in range(4)]),
    'versteck_stoff': ('leise', 0.44, None, [[
        t(W + 'foley/foley-fabric-slide', -1, 0, tempo=(0.95, 1.1, 0.85)[i], an=0.03, aus=0.18, eq=tief(2600)), t(R + f'cloth{(3, 2, 1)[i]}', -3, 0.02, von=0.03, lang=0.34, tempo=0.85, an=0.03, aus=0.15, eq=tief(2400)), t(I + f'footstep_carpet_{nr(i)}', -7, 0.2, tempo=0.8, an=0.008, eq=tief(1200))] for i in range(3)]),
    # Pappe: hohl und matt, mit flatternden Wänden. Erst ein Streifen am Rand, dann plumpst jemand auf den Boden (0,12 s) und rutscht nach.
    'karton_rein': ('laut', 0.95, None, [[
        t(W + 'foley/foley-paper-slide', -6, 0, von=0.06, lang=0.3, tempo=1.2, an=0.005, eq=tief(3500)), t(Q + 'pappe_gross', 0, 0.12), t(O + 'plastic-4', -2, 0.12, von=0.1, lang=0.4, tempo=0.6, aus=0.1, eq=tief(2600)), t(I + 'impactSoft_heavy_001', -6, 0.12), t(O + 'paper-2', -5, 0.13, von=0.2, lang=0.3, tempo=0.7, eq=tief(4000)),
        t(Q + 'pappe_klein', -5, 0.36), t(O + 'plastic-3', -6, 0.36, von=0.1, lang=0.3, tempo=0.65, aus=0.12, eq=tief(2600)), t(Q + 'pappe_klein', -11, 0.53, tempo=1.15), t(W + 'foley/foley-paper-slide', -12, 0.5, tempo=0.9, aus=0.2, eq=tief(3000))]]),
    'schritt_erde': ('leise', 0.26, None, [[
        t(I + f'footstep_grass_{nr(i + 1)}', -3, tempo=0.72, eq=tief(1300)), t(Q + 'bums_erde', -3, tempo=(1, 0.9, 1.1, 0.95)[i]), t(I + f'impactSoft_medium_{nr(i)}', -4, tempo=0.85, eq=tief(1100)), t(I + f'footstep_snow_{nr(i)}', -12, 0.012, lang=0.2, tempo=0.8, eq=tief(1700))] for i in range(4)]),
    'schritt_stein': ('leise', 0.2, None, [[
        t(I + f'footstep_concrete_{nr(i)}', 0, tempo=0.8, eq=tief(1500)), t(Q + 'bums_schritt', -4, tempo=(1, 1.08, 0.94, 1.04, 0.9)[i]), t(I + f'impactSoft_medium_{nr(i)}', -8, tempo=0.9), t(I + f'footstep_concrete_{nr(i + 2)}', -18, 0.02, tempo=1.1)] for i in range(5)]),
    # ---------------------------------------------- Seil, Brett, Haken: die Garage
    # Hanf in der Faust: dreimal nachgefasst, die Fasern knistern, der Ärmel schleift. Nichts quietscht.
    'seil': ('mittel', 1.35, None, [[
        *[t('casino-audio/cards-pack-take-out-1', -5, ab, tempo=te, an=0.02, aus=0.1, eq=(('lp', 3800, 0.7, 0),)) for ab, te in ((0, 0.8), (0.42, 0.68), (0.86, 0.74))], *[t(W + 'foley/foley-fabric-slide', -1, ab, tempo=te, an=0.03, aus=0.15, eq=(('hp', 250, 0.7, 0), ('lp', 3000, 0.7, 0))) for ab, te in ((0, 1), (0.42, 0.88), (0.86, 0.95))],
        t(Q + 'fasern', -10, 0.02), *[t(I + f'impactSoft_medium_{nr(k)}', -6, ab, eq=hell(4)) for k, ab in enumerate((0.0, 0.41, 0.85))], *[t(R + f'handleSmallLeather{k}', -8, ab, tempo=0.7) for k, ab in (('', 0.22), ('2', 0.66))], t(R + 'cloth1', -9, 0.45, lang=0.3, tempo=0.66, an=0.02, aus=0.12)]]),
    # Ein Ruck geht durch den Balken, das Seil ist straff wie eine Saite.
    'seil_kracht': ('laut', 1.3, None, [[
        t(I + 'impactWood_heavy_002', 0, 0), t(Q + 'bums_kurz', -3, 0), t(O + 'whip-1', -5, 0, lang=0.2, tempo=0.8), t(O + 'wood_chop-1', -4, 0.004, tempo=0.7), t(I + 'impactMetal_heavy_001', -9, 0.01, tempo=0.8, lang=0.6, aus=0.3), t(Q + 'fasern', -5, 0.1, lang=0.9, aus=0.3), t(O + 'twig_snap-2', -7, 0.14, von=0.385, lang=0.14, tempo=0.5),
        t(R + 'cloth1', -9, 0.12, tempo=0.55, aus=0.2), *reihe([I + 'footstep_concrete_001', I + 'footstep_concrete_003'], (0.34, 0.47, 0.66), (-15, -17, -20), tempo=1.2), t(Q + 'grollen', -12, 0.02, lang=0.9, aus=0.5)]]),
    # Echtes Holz, das sich unter einem Gewicht biegt: reiben, klemmen, rutschen, und am Ende schlägt es auf.
    'brett_knarrt': ('mittel', 1.25, None, [[
        t(I + f'impactPlank_medium_{nr((1, 2)[i])}', -9, 0, tempo=0.8, eq=tief(2500)), t(Q + f'brett{i}', 0, 0.03), t(R + 'doorOpen_1', (-10, -11)[i], 0.05, tempo=(0.877, 0.75)[i], an=0.01, aus=0.1, lang=0.8),
        t(I + f'impactWood_medium_{nr(i)}', -14, (1.06, 0.98)[i], tempo=0.85)] for i in range(2)]),
    # Die Feder der Kanone, das Seil surrt von der Rolle, bei 0,42 s ist der Haken oben (HAKENFLUG).
    'haken_trifft': ('laut', 1.35, None, [[
        *ABSCHUSS, t(I + 'impactMetal_heavy_002', 0, 0.42, lang=0.8, aus=0.5), t(O + 'clang-3', -3, 0.42, lang=0.6, aus=0.4), t(R + 'metalLatch', -5, 0.47, tempo=0.8), t(O + 'chain-1', -8, 0.5, lang=0.4), t(I + 'impactMetal_medium_002', -6, 0.55), t(O + 'whip-1', -9, 0.66, lang=0.18, tempo=0.7), t(Q + 'fasern', -11, 0.66, lang=0.5, aus=0.2)]]),
    # Am Dach abgeprallt, und nach 0,62 s scheppert er auf den Beton.
    'haken_daneben': ('laut', 1.8, None, [[
        *ABSCHUSS, t(I + 'impactPlank_medium_004', -2, 0.42, eq=hell(5)), t(I + 'impactWood_heavy_003', -2, 0.42), t(I + 'impactMetal_light_002', -8, 0.43, tempo=0.7),
        t(I + 'impactMetal_heavy_004', 0, 1.04, lang=0.6, aus=0.3), t(O + 'clang-2', -3, 1.04, lang=0.5, aus=0.3), t(I + 'footstep_concrete_002', -5, 1.04, tempo=0.7), *reihe([I + 'impactMetal_medium_001', I + 'impactMetal_light_004', I + 'impactMetal_medium_003'], (1.15, 1.26, 1.37, 1.48), (-4, -6, -8, -12), tempo=0.95), t(O + 'chain-2', -6, 1.12, lang=0.6, aus=0.3)]]),
    # ---------------------------------------------- Ausgänge und Schlösser
    # MÄÄÄJPP, und dahinter fällt der Riegel zu.
    'ausgang_zu': ('laut', 1.25, None, [[
        t(Q + 'hupe', 0, 0), t(O + 'car_horn-1', -6, 0.1, lang=0.42, tempo=0.7, an=0.03, aus=0.05), t(W + 'impacts/impact-heavy-hard', -1, 0.77), t(I + 'impactMetal_heavy_000', -4, 0.77, lang=0.45, aus=0.25, tempo=0.85), t(W + 'mechanical/mechanical-latch-heavy', -6, 0.8)]]),
    'broeckeln': ('mittel', 1.25, None, [[
        t(Q + 'bums_kurz', -3), t(I + 'impactMining_000', -5, 0, lang=0.45, eq=hell(4)), t(O + 'ground_slam-4', -3, 0), t(S + 'explosionCrunch_002', -2, 0.01, lang=0.7, aus=0.5), t(Q + 'grollen', -7, 0.03), t(O + 'ground_slam-5', -9, 0.14, tempo=0.7), t(O + 'ice-3', -14, 0.1, lang=0.6, tempo=0.6, aus=0.3, eq=tief(2500)),
        *reihe([I + f'footstep_concrete_{nr(k)}' for k in range(5)], (0.12, 0.25, 0.33, 0.48, 0.58, 0.74, 0.92), (-9, -10, -13, -12, -15, -17, -20), tempo=0.9, eq=hell(5)), *reihe([I + 'impactMining_003', I + 'impactMining_001'], (0.3, 0.52), (-8, -11), lang=0.3), t(O + 'dig-1', -10, 0.42, von=0.55, lang=0.19, tempo=0.8)]]),
    # Der Schlüssel dreht, der Bügel springt auf, und bei 0,42 s liegt das Schloss am Boden.
    'riegel': ('laut', 0.85, None, [[
        t(O + 'unlock-4', -2, 0, von=0.1), t(R + 'metalLatch', 0, 0.06), t(W + 'mechanical/mechanical-latch-heavy', -1, 0.06), t(R + 'metalClick', -3, 0.15, von=0.085, lang=0.12), t(O + 'chain-3', -12, 0.18, lang=0.2),
        t(I + 'impactMetal_medium_001', -4, 0.42, tempo=0.9, lang=0.3), t(I + 'impactWood_light_000', -4, 0.42), t(I + 'impactMetal_light_002', -16, 0.53, tempo=0.6, lang=0.1), t(O + 'chain-3', -13, 0.5, lang=0.25)]]),
    'knack_gut': ('leise', 0.36, None, [
        [t(O + 'unlock-4', 0, von=0.155, lang=0.09), t(Q + 'ping', -3, 0.004)], [t(O + 'reload-3', 0, lang=0.08, tempo=0.85), t(Q + 'ping', -3, 0.004, tempo=1.06)], [t(R + 'metalClick', 0, von=0.085, lang=0.08, tempo=0.8, eq=(('bell', 1200, 0.8, 6),)), t(Q + 'ping', -3, 0.004, tempo=0.95)]]),
    'knack_fehler': ('mittel', 0.42, None, [
        [t(Q + 'grr', -3, 0.02), t(O + 'zombie-4', 0, 0.02, lang=0.42, tempo=1.35, aus=0.08), t(R + 'metalLatch', -2), t(O + 'unlock-3', -5, 0.05, von=0.32, lang=0.12), t(I + 'impactMetal_light_001', -11, 0.0, tempo=0.6)],
        [t(Q + 'grr', -3, 0.02, tempo=0.9), t(O + 'zombie-5', 0, 0.02, lang=0.34, tempo=1.1, aus=0.08), t(O + 'unlock-2', -2, von=0.29, lang=0.2), t(R + 'metalLatch', -4, 0.09), t(I + 'impactMetal_light_002', -10, 0.0, tempo=0.6)]]),
    # Nur der erste Klack vom Riegel, groß und langsam.
    'knopf_klackt': ('mittel', 0.26, None, [[t(R + 'metalLatch', 0, tempo=0.8), t(O + 'lever-1', -2, 0.002, tempo=0.8, lang=0.16)]]),
    # Bei 0,45 s ist das Kästchen auf (HOLT): echte Schlüssel in der Hand, dann Harfe und drei Trompeten.
    'schluessel': ('laut', 1.95, 'saal', [[
        t(W + 'everyday-props/props-box-open', -4, 0, lang=0.3), t(R + 'metalLatch', -9, 0), t(M + '173', 0, 0.3, lang=0.8, aus=0.3), t(R + 'handleCoins2', -7, 0.34, tempo=1.1),
        *noten('harfe', ((72, 0.62), (76, 0.69), (79, 0.76), (84, 0.83)), 1.0, -5), *noten('trompete', ((72, 0.62), (76, 0.76), (79, 0.9)), 0.13, -5, lang3=0.62), *noten('horn', ((60, 0.9), (64, 0.9)), 0.7, -9), *noten('glocken', ((96, 0.9),), 0.8, -12), t(V + 'Percussion/BellTree_Stroke1_v1_Sum', -20, 0.85, lang=0.9, aus=0.5)]]),
    'schluessel_alle': ('laut', 2.9, 'saal', [[
        t(M + '173', -3, 0, von=0.03, lang=0.7, aus=0.2), t(R + 'handleCoins2', -9, 0.05), t(R + 'handleCoins', -10, 0.3),
        *noten('harfe', ((60, 0.3), (64, 0.37), (67, 0.44), (72, 0.51), (76, 0.58), (79, 0.65)), 1.0, -7), *noten('trompete', ((67, 0.5), (72, 0.64), (76, 0.78)), 0.13, -3), *noten('trompete', ((79, 0.96), (76, 0.96), (72, 0.96)), 1.4, -4), *noten('posaune', ((48, 0.96), (55, 0.96)), 1.4, -6), *noten('horn', ((60, 0.96), (64, 0.96), (67, 0.96)), 1.4, -8),
        t(V + 'Percussion/Timpani/Timpani1_Hit_v3_rr1_Sum', -5, 0.96, lang=1.4, aus=0.8, tempo=1.09), t(V + BECKEN, -10, 0.96, lang=1.7, aus=1.3), *noten('glocken', ((91, 0.96), (96, 1.1)), 1.0, -13), t(V + 'Percussion/BellTree_Stroke2_v1_Sum', -18, 0.9, lang=1.4, aus=0.8)]]),
    # ---------------------------------------------- Pannen und ihr Ende
    'behoben': ('mittel', 1.7, 'saal', [[
        t(W + 'mechanical/mechanical-ratchet-heavy', -3, 0, lang=0.4), t(W + 'mechanical/mechanical-latch-heavy', 0, 0.42), t(R + 'metalLatch', -4, 0.43), *noten('harfe', ((72, 0.56), (76, 0.64), (79, 0.72), (84, 0.8)), 0.8, -4), *noten('geigen', ((72, 0.8), (76, 0.8)), 0.6, -13), *noten('glocken', ((84, 0.8),), 0.8, -11)]]),
    # Trafo und Funken werden schneller, dann KLONK: Der Hebel der Sicherung springt um, und das Brummen sackt weg.
    'panne_kabel': ('laut', 1.6, None, [[
        t(O + 'electric-1', 3, 0, von=0.0, lang=0.69, aus=0.02, eq=hoch(400)), t(Q + 'funken', -1, 0), t(V + 'Miscellania Raw/Misc 1/zap3', 2, 0.12, lang=0.5, aus=0.05), t(Q + 'trafo', -17, 0), *reihe([F + 'matchstick-5', F + 'lighter-4'], (0.08, 0.27, 0.41, 0.52, 0.6, 0.66), (-3, -2, 0, 1, 2, 3), lang=0.04, eq=hoch(1200)),
        t(W + 'mechanical/mechanical-switch-heavy', 0, 0.7, tempo=0.7), t(W + 'impacts/impact-heavy-firm', 0, 0.7), t(I + 'impactMetal_heavy_003', -2, 0.7, tempo=0.62, lang=0.45, aus=0.3), t(O + 'lever-1', -2, 0.7, tempo=0.75), t(Q + 'bums_kurz', -5, 0.7), t(Q + 'strom_weg', -20, 0.74)]]),
    # Einmal flackert es kurz, dann zerspringt das Glas (0,64 s), und ein hoher Ton steht noch lange im Raum: pinggggg.
    'panne_lampe': ('laut', 2.3, None, [[
        t(O + 'electric-1', -13, 0, von=0.5, lang=0.1, eq=hoch(1200)), t(O + 'electric-1', -12, 0.3, von=1.2, lang=0.08, eq=hoch(1200)),
        t(V + 'Miscellania Raw/Misc 1/glass_break2', 0, 0.64), t(O + 'pop-1', -3, 0.64, tempo=1.1), t(O + 'dishes-2', -4, 0.645, tempo=1.5), t(V + 'Miscellania Raw/Misc 1/glass_break5', -6, 0.68, tempo=1.15), t(Q + 'ping_lampe', -3, 0.65), t(I + 'impactGlass_medium_001', -8, 0.64, tempo=1.5),
        *reihe([I + 'impactGlass_light_002', I + 'impactGlass_light_000', I + 'impactGlass_light_003'], (0.9, 1.0, 1.08, 1.19, 1.31, 1.48, 1.66), (-10, -10, -12, -13, -15, -18, -21), tempo=1.8)]]),
    'panne_motor': ('laut', 2.7, None, [[
        t(Q + 'schiff_an', 0, 0), t(O + 'car_start-1', -4, 0.45, lang=2.1, aus=0.5, tempo=0.8, eq=(('ls', 250, 0.7, 5),)), t(W + 'booms-and-bass/boom-hit-medium', -6, 0.5), t(F + 'generator-1', -11, 0.6, lang=1.8, tempo=(0.9, 1.1), an=0.3, aus=0.7), t(I + 'impactTin_medium_003', -12, 0.5)]]),
    # Der Eimer schlägt auf den Boden, die Tonne dröhnt nach, der Inhalt kommt hinterher.
    'panne_muell': ('laut', 2.3, None, [[
        t(Q + 'bums_kurz', -1, 0), t(O + 'ground_slam-3', -2, 0), t(I + 'impactMetal_heavy_002', -1, 0, tempo=0.7, lang=0.8, aus=0.5), t(W + 'cinematic-hits/cinematic-metal-big', -8, 0, lang=1.0, aus=0.7), t(R + 'metalPot1', -2, 0.01, lang=0.45), t(O + 'car_crash-1', -6, 0, lang=0.4),
        *reihe([I + f'impactTin_medium_{nr(k)}' for k in range(5)], (0.24, 0.38, 0.52, 0.66, 0.88, 1.04, 1.32), (-4, -5, -5, -7, -8, -10, -13), eq=hell(7)), t(R + 'metalPot3', -7, 0.44), t(R + 'metalPot2', -9, 0.97, von=0.14), t(O + 'plastic-2', -6, 1.07, eq=hell(5)), t(O + 'paper-4', -8, 1.32), t(O + 'plastic-1', -8, 1.4, von=0.17)]]),
    # Es läuft und läuft, bei 0,45 und 1,05 s schwappt es über den Rand und klatscht auf die Fliesen.
    'panne_wanne': ('laut', 2.7, None, [[
        t(O + 'water_flow-2', -3, 0, von=0.3, lang=2.6, an=0.02, aus=0.9), t(O + 'pour-1', -6, 0, lang=1.6, aus=0.5), t(Q + 'schwall0', -1, 0.42), t(O + 'splash-3', 0, 0.45, von=0.05, lang=1.2, aus=0.5), t(Q + 'schwall1', 0, 1.02), t(O + 'splash-1', -2, 1.05), t(O + 'splash-2', -3, 1.08, tempo=0.85), t(O + 'splash-5', -4, 1.4),
        *reihe([F + 'drip-1', F + 'drip-2', F + 'drip-3'], (1.72, 1.9, 2.06, 2.3), (-7, -8, -9, -11)), t(O + 'bubbles-3', -9, 0.8), t(O + 'squish-4', -8, 1.1, tempo=0.7)]]),
    'fernseher_an': ('laut', 0.95, None, [[
        t(M + '066', -2, 0, lang=0.2), t(Q + 'strom_weg', -1, 0.03, tempo=1.15), t(O + 'electric-1', -5, 0.04, von=0.1, lang=0.7, aus=0.4, eq=hoch(900)), t(W + 'digital/digital-static', -6, 0.05, lang=0.7, aus=0.45), *rollen([F + 'matchstick-5', F + 'lighter-4'], 0.5, (0.03, 0.09), (-6, -14), 23, lang=0.03, eq=hoch(1200))]]),
    # ---------------------------------------------- Motoren
    'motor_an': ('laut', 1.9, None, [[
        t(Q + 'springt_an', 0, 0), t(O + 'car_start-1', -3, 0.1, lang=1.9, tempo=1.1, aus=0.5, eq=(('ls', 250, 0.7, 4),)), t(I + 'impactTin_medium_001', -12, 0.0, tempo=0.7), t(W + 'booms-and-bass/boom-hit-soft', -9, 0.46, lang=0.8, aus=0.5)]]),
    'motor_hustet': ('mittel', 0.75, None, [[
        t(O + 'car_start-1', 0, 0, lang=0.5, tempo=0.95, aus=0.08), t(Q + 'hustet', -2, 0), t(I + 'impactTin_medium_003', -13, 0.0, tempo=0.6), t(O + 'gunshot-1', 1, 0.46, lang=0.25, tempo=0.6, eq=tief(1400)), t(O + 'hiss-1', -14, 0.48, lang=0.25, aus=0.2)]]),
    # Läuft in der Schleife: alle 1,9 s ein neues Stück, das ins alte überblendet.
    'motor_laeuft': ('leise', 2.05, None, [[
        t(Q + 'leerlauf', 0, 0, an=0.07, aus=0.12), t(F + 'generator-1', -6, 0, von=0.3, lang=2.05, an=0.07, aus=0.12), t(O + 'helicopter-3', -9, 0, von=0.3, lang=2.05, an=0.07, aus=0.12), t(Q + 'antrieb', -16, 0, an=0.07, aus=0.12)]]),
    'flitzer_faehrt': ('leise', 1.25, None, [[
        t(Q + 'flitzer_motor', 0, 0, an=0.05, aus=0.1), t(F + 'generator-1', -5, 0, von=0.5, lang=2.3, tempo=1.84, an=0.05, aus=0.1, eq=hoch(200)), t(Q + 'flitzer_getriebe', -15, 0, an=0.05, aus=0.1), *rollen([I + 'impactGeneric_light_002', I + 'impactTin_medium_002'], 1.18, (0.06, 0.06), (-16, -16), 51, lang=0.05)]]),
    'maeher_tuckert': ('leise', 1.1, None, [[
        t(F + 'generator-1', 0, 0, von=0.4 + 1.5 * i, lang=1.15, tempo=1.05, an=0.02, aus=0.1), t(Q + f'maeher{i}', -8, 0, an=0.02, aus=0.1), t(O + 'helicopter-2', -14, 0, von=0.5 + i, lang=1.1, tempo=1, an=0.03, aus=0.1, eq=hoch(600))] for i in range(2)]),
    # Stottern bis 1,1 s, dann zündet das Triebwerk, bei 2,1 s schießt es davon, bei 2,8 s kracht es (FEHLSTART). Den Aufprall macht tor_reisst.
    'schiff_startet': ('laut', 2.9, None, [[
        t(Q + 'stottern', -5, 0), t(F + 'generator-2', -13, 0, lang=1.1, tempo=(0.5, 1.2), aus=0.1), *reihe([O + 'hiss-1', O + 'hiss-3'], (0.3, 0.75), (-15, -12), lang=0.3),
        t(W + 'booms-and-bass/boom-drop-strong', -1, 1.1, lang=1.7, aus=0.6), t(Q + 'bums_tor', -2, 1.1), t(Q + 'rakete', 0, 1.1), t(S + 'thrusterFire_000', -2, 1.12, von=0.3, lang=1.7, an=0.05, aus=0.1), t(O + 'thunder-1', -5, 1.1, von=0.48, lang=1.7, aus=0.4, eq=hell(6)), t(Q + 'rakete_heult', -13, 1.1), t(W + 'whooshes/whoosh-slow-hard', -3, 1.9, aus=0.2)]]),
    'tor_reisst': ('laut', 2.9, None, [[
        t(Q + 'bums_tor', 0, 0), t(O + 'car_crash-1', -5, 0), t(W + 'impacts/impact-heavy-hard', -2, 0), t(I + 'impactPlate_heavy_000', -7, 0, tempo=0.6, lang=0.6, aus=0.3), t(W + 'cinematic-hits/cinematic-metal-massive', -6, 0, lang=2.0, aus=1.3), t(S + 'explosionCrunch_003', 1, 0, lang=1.1, aus=0.6), t(V + 'Miscellania Raw/Misc 1/metal_hit13', -4, 0.01, lang=1.2, aus=0.6), t(F + 'gate-1', -13, 0.25, von=0.45, lang=0.6, tempo=0.7),
        *reihe([I + f'impactTin_medium_{nr(k)}' for k in range(5)], (0.16, 0.3, 0.41, 0.56, 0.72, 0.95), (-12, -13, -14, -14, -15, -17), tempo=0.85, eq=hell(6)),
        t(Q + 'bums_kurz', -1, 1.15), t(O + 'ground_slam-5', 1, 1.15), t(I + 'impactMetal_heavy_001', -4, 1.15, tempo=0.7, lang=0.8, aus=0.5), *reihe([I + 'impactMetal_light_001', I + 'impactTin_medium_002', I + 'impactMetal_light_004'], (1.34, 1.5, 1.66, 1.86), (-15, -16, -18, -21))]]),
    # ---------------------------------------------- Waffe, Alarm, Spülung, Klodeckel
    'waffe_schuss': ('mittel', 0.8, None, [[
        t(Q + 'bums_waffe', 0, 0, tempo=(1, 0.94)[i]), t(Q + 'strahl', -5, 0, tempo=(1, 1.08)[i]), t(S + f'laserLarge_{nr((1, 4)[i])}', -6, 0, tempo=0.8), t(S + 'lowFrequency_explosion_001', -4, 0.005, aus=0.4), t(I + f'impactPunch_heavy_{nr(i)}', -5, 0, tempo=0.85), t(W + 'booms-and-bass/bass-808-short', -7, 0.01, lang=0.5, aus=0.3)] for i in range(2)]),
    'ausbruch': ('laut', 1.95, None, [[
        t(Q + 'sirene', 0, 0), t(V + 'Miscellania Raw/Misc 1/siren1', -3, 0, von=1.2, lang=2.1, tempo=1.1, an=0.03, aus=0.4), t(O + 'siren-1', -7, 0, von=0.0, lang=1.8, an=0.03, aus=0.3)]]),
    'spuelung': ('laut', 3.6, None, [[
        t(O + 'lever-2', -5, 0, tempo=0.8), t(R + 'metalClick', -9, 0.03, von=0.085, lang=0.1), t(O + 'toilet_flush-1', 0, 0.08, lang=3.5, aus=0.8), t(O + 'toilet_flush-3', -5, 0.15, lang=2.6, tempo=0.92, aus=1.0), t(Q + 'strudel', -6, 1.5)]]),
    # Ein Scharnier, das lange niemand geölt hat; dann schlägt der Deckel an den Kasten (0,5 s).
    'deckel_knarrt': ('mittel', 0.78, None, [[
        t(Q + 'deckel', 0, 0.0), t(R + 'doorOpen_1', -14, 0.0, lang=0.45, tempo=1.0, aus=0.05), t(F + 'porcelain-1', -11, 0.5, tempo=0.62, lang=0.2), t(I + 'impactPlate_light_001', -4, 0.5, tempo=0.7, lang=0.25), t(I + 'impactWood_light_002', -7, 0.5, tempo=0.8)]]),
    # ---------------------------------------------- Momo
    # Zwei Schläge, 0 und 0,21 s, wie im Bild.
    'kreatur_fluegel': ('mittel', 0.62, None, [[
        t(W + 'whooshes/whoosh-medium-soft', -1, 0, tempo=(1.5, 1.6)[i], lang=0.48, an=0.01), t(W + 'whooshes/whoosh-medium-soft', 0, 0.21, tempo=(1.25, 1.35)[i], lang=0.5, an=0.02), t(Q + f'fluegel{i}', -5, 0, an=0.01), t(R + 'cloth3', -10, 0.04, lang=0.16, tempo=0.9), t(R + 'cloth3', -9, 0.28, lang=0.2, tempo=0.8)] for i in range(2)]),
    # Erst das Türchen, dann läuft es hinauf, und Momo gurrt und schnurrt.
    'kreatur_los': ('laut', 3.1, 'saal', [[
        t(R + 'metalLatch', -6, 0), t(F + 'gate-1', -14, 0.03, von=0.45, lang=0.4, tempo=1.3),
        *noten('harfe', ((67, 0.14), (72, 0.22), (76, 0.3), (79, 0.38), (84, 0.46)), 1.4, -6), *noten('trompete', ((72, 0.3), (76, 0.46)), 0.13, -10, lang3=0.13), *noten('trompete', ((79, 0.62),), 0.6, -9), *noten('horn', ((60, 0.62), (64, 0.62), (67, 0.62)), 0.9, -10), *noten('geigen', ((72, 0.62), (76, 0.62)), 1.1, -13), *noten('glocken', ((91, 0.62),), 0.9, -14),
        t(Q + 'mrrp', -2, 1.0), t(Q + 'schnurrt', -1, 1.36)]]),
    # Die Hand saust heran, Momo quiekt auf, flattert noch zweimal, und das Türchen fällt zu.
    'kreatur_gefangen': ('laut', 1.6, None, [[
        t(W + 'whooshes/whoosh-medium-hard', -3, 0, von=0.1, tempo=1.1), t(R + 'cloth2', -4, 0.19, lang=0.3, eq=hell(4)), t(I + 'impactSoft_heavy_001', -3, 0.19), t(Q + 'quieken', -1, 0.22), t(Q + 'fluegel0', -8, 0.36, tempo=1.25), t(Q + 'quieken', -7, 0.66, tempo=0.82),
        t(I + 'impactMetal_medium_002', -4, 1.02, tempo=0.85, lang=0.4, aus=0.2), t(R + 'metalLatch', -3, 1.04), t(Q + 'bums_kurz', -9, 1.02)]]),
    # ---------------------------------------------- Große Augenblicke, gespielt vom Orchester
    # Der Klang, auf den alle hinspielen: drei Auftakte, ein Aufstieg, Becken, Pauken.
    'entkommen': ('laut', 3.3, 'saal', [[
        *noten('trompete', ((67, 0), (67, 0.13), (67, 0.26)), 0.11, -2), *noten('trompete', ((72, 0.4), (76, 0.78)), 0.34, -1), *noten('trompete', ((79, 1.12), (84, 1.12)), 1.6, -2), *noten('trompete', ((76, 1.12),), 1.6, -5),
        *noten('horn', ((60, 0.4), (64, 0.4), (65, 0.78), (69, 0.78)), 0.34, -6), *noten('horn', ((60, 1.12), (64, 1.12), (67, 1.12)), 1.6, -6), *noten('posaune', ((48, 0.4), (55, 0.4), (53, 0.78)), 0.34, -5), *noten('posaune', ((48, 1.12), (55, 1.12)), 1.6, -4), *noten('tuba', ((36, 0.4), (41, 0.78)), 0.34, -6), *noten('tuba', ((36, 1.12),), 1.5, -5),
        *noten('tremolo', ((72, 1.12), (79, 1.12)), 1.7, -10), *noten('harfe', ((72, 0.84), (76, 0.9), (79, 0.96), (84, 1.02)), 1.0, -11), *noten('glocken', ((84, 1.12), (88, 1.24), (91, 1.36), (96, 1.48)), 1.0, -13),
        t(V + 'Percussion/Timpani/Timpani1_Hit_v3_rr1_Sum', -5, 0.4, lang=0.8, aus=0.3, tempo=1.09), t(V + 'Percussion/Timpani/Rolls/Timpani1_Roll_v5_rr1_Sum', -10, 0.66, von=1.5, lang=0.5, tempo=1.09, an=0.2, aus=0.05), t(V + 'Percussion/Timpani/Timpani1_Hit_v3_rr1_Sum', -3, 1.12, lang=1.8, aus=1.0, tempo=1.09), t(V + 'Percussion/BDrumNewhit_v7_rr1_Sum', -5, 1.12, lang=1.4, aus=0.8), t(V + BECKEN, -9, 1.12, lang=2.0, aus=1.5)]]),
    'sieg_mensch': ('laut', 4.1, 'saal', [[
        *noten('trompete', ((72, 0), (72, 0.14), (72, 0.28)), 0.11, -2), *noten('trompete', ((72, 0.42), (74, 0.86)), 0.4, -1), *noten('trompete', ((68, 0.42), (70, 0.86)), 0.4, -5), *noten('trompete', ((76, 1.3), (79, 1.3)), 0.3, -3), *noten('trompete', ((84, 1.62), (79, 1.62), (76, 1.62)), 2.0, -3),
        *noten('horn', ((63, 0.42), (68, 0.42), (65, 0.86), (70, 0.86)), 0.4, -6), *noten('horn', ((60, 1.3), (64, 1.3), (67, 1.3)), 2.3, -6), *noten('posaune', ((44, 0.42), (51, 0.42), (46, 0.86), (53, 0.86)), 0.4, -4), *noten('posaune', ((48, 1.3), (55, 1.3)), 2.3, -4), *noten('tuba', ((32, 0.42), (34, 0.86)), 0.4, -5), *noten('tuba', ((36, 1.3),), 2.0, -5),
        *noten('tremolo', ((72, 1.3), (79, 1.3)), 2.3, -10), *noten('glocken', ((84, 1.62), (88, 1.76), (91, 1.9), (96, 2.04)), 1.2, -13),
        t(V + 'Percussion/Timpani/Timpani1_Hit_v3_rr1_Sum', -6, 0.42, lang=0.5, aus=0.2, tempo=0.86), t(V + 'Percussion/Timpani/Timpani1_Hit_v3_rr1_Sum', -6, 0.86, lang=0.5, aus=0.2, tempo=0.97), t(V + 'Percussion/Timpani/Rolls/Timpani1_Roll_v5_rr1_Sum', -9, 1.3, von=1.5, lang=2.4, aus=1.4, tempo=1.09), t(V + 'Percussion/BDrumNewhit_v7_rr1_Sum', -4, 1.3, lang=1.4, aus=0.8),
        t(V + BECKEN, -9, 1.3, lang=2.6, aus=2.0), t(O + 'applause-1', -15, 1.5, lang=2.5, an=0.5, aus=1.2)]]),
    # Schadenfroh: Zupfgeigen und Tuba schleichen herein, die Posaune rutscht weg, der Gong schlägt zu.
    'sieg_alien': ('laut', 4.0, 'saal', [[
        *noten('tuba', ((36, 0), (39, 0.26), (42, 0.52), (43, 0.78)), 0.2, -2), *noten('posaune', ((48, 0), (51, 0.26), (54, 0.52), (55, 0.78)), 0.2, -4), *noten('zupf', ((60, 0), (63, 0.26), (66, 0.52), (67, 0.78), (72, 1.04), (71, 1.17)), 0.4, -5),
        *noten('tuba', ((36, 1.36),), 2.0, -2), *noten('posaune', ((48, 1.36), (55, 1.36)), 0.28, -2), *noten('cello', ((36, 1.36), (48, 1.36)), 2.1, -2), *noten('tremolo', ((60, 1.36), (63, 1.36), (72, 1.36)), 2.1, -5), *noten('geigen', ((67, 1.36),), 2.0, -9),
        t(V + 'VSCO 1 Percussion/varMetal/Gong/gong_hit_f', -5, 1.36, lang=2.4, aus=1.8), t(V + 'VSCO 1 Percussion/drums/bass/bdrum_fff_1', -2, 1.36, lang=1.4, aus=0.8), t(V + 'Percussion/Timpani/Rolls/Timpani1_Roll_v5_rr1_Sum', -10, 0.9, von=1.0, lang=0.5, tempo=1.09, an=0.2, aus=0.05), t(Q + 'hoho', -3, 2.1)]]),
    # Erst die Menschen, dann das Alien, und beide zucken mit den Schultern.
    'unentschieden': ('laut', 3.0, 'saal', [[
        *noten('trompete', ((67, 0), (72, 0.16), (76, 0.32)), 0.14, -3, lang3=0.36), *noten('tuba', ((48, 0.78), (43, 0.94), (39, 1.1)), 0.16, -2, lang3=0.36), *noten('posaune', ((60, 0.78), (55, 0.94), (51, 1.1)), 0.16, -5, lang3=0.36), *noten('tremolo', ((62, 0), (67, 0)), 1.5, -14),
        *noten('zupf', ((67, 1.62), (60, 1.84)), 0.5, 0), *noten('cello', ((48, 1.62), (48, 1.84)), 0.25, -3), *noten('glocken', ((91, 1.62), (84, 1.84)), 0.6, -12), t(I + 'impactWood_light_001', -11, 1.84), t(V + 'Percussion/Triangle6-Hit_v2_rr1_Sum', -18, 1.84, lang=0.9, aus=0.5)]]),
    'endspurt': ('laut', 2.3, 'saal', [[
        *[x for ab in (0, 0.2, 0.4) for x in (*noten('posaune', ((50, ab), (57, ab)), 0.13, -2), *noten('trompete', ((69, ab), (74, ab)), 0.12, -3), *noten('tuba', ((38, ab),), 0.14, -3), t(V + 'Percussion/Timpani/Timpani2_Hit_v3_rr1_Sum', -4, ab, lang=0.5, aus=0.2))],
        *noten('posaune', ((45, 0.64), (57, 0.64)), 1.1, -2), *noten('trompete', ((69, 0.64), (73, 0.64), (76, 0.64)), 1.1, -3), *noten('horn', ((57, 0.64), (61, 0.64), (64, 0.64)), 1.1, -6), *noten('tuba', ((33, 0.64),), 1.1, -3), *noten('tremolo', ((69, 0.64), (76, 0.64)), 1.2, -8),
        t(V + 'Percussion/Timpani/Rolls/Timpani2_Roll_v5_rr1_Sum', -6, 0.64, von=1.5, lang=1.2, aus=0.4, tempo=0.96), t(V + 'Percussion/BDrumNewhit_v7_rr1_Sum', -5, 0.64, lang=1.0, aus=0.6), t(V + BECKEN, -11, 0.64, lang=1.4, aus=1.0)]]),
    # Ein Herzschlag in der großen Trommel, darüber stehen tiefe Bläser, und das Becken schwillt an.
    'verlaengerung': ('laut', 3.1, 'saal', [[
        *[t(V + 'VSCO 1 Percussion/drums/bass/bdrum_fff_1', l, ab, lang=0.7, aus=0.3) for l, ab in ((0, 0), (-3, 0.24), (0, 0.9), (-3, 1.14))], *noten('posaune', ((38, 0), (45, 0), (46, 0.9)), 0.85, -5), *noten('tuba', ((38, 0), (38, 0.9)), 0.85, -4), *noten('horn', ((50, 0), (53, 0.9)), 0.85, -7), *noten('cello', ((38, 0),), 1.75, -7),
        t(V + 'Percussion/susCymb1-cresc-Short_v1', -8, 0.0, lang=1.8, an=0.05), *noten('posaune', ((38, 1.8), (45, 1.8), (53, 1.8)), 1.0, -2), *noten('tuba', ((38, 1.8),), 1.0, -3), *noten('horn', ((57, 1.8), (62, 1.8)), 1.0, -6), *noten('tremolo', ((74, 1.8), (77, 1.8)), 1.0, -9), t(V + 'VSCO 1 Percussion/drums/bass/bdrum_fff_1', 0, 1.8, lang=1.2, aus=0.7), t(V + BECKEN, -9, 1.8, lang=1.3, aus=1.0)]]),
}

# ---------------------------------------------------------------- Mischen

class Archiv:
    def __init__(self, ordner):
        self.spiel = os.path.join(ordner, 'game-sound-effects/package/public/sounds'); self.schnitt = os.path.join(ordner, 'media-cut-workbench-sounds-sfx/package')
        liste = json.load(open(os.path.join(self.schnitt, 'sounds.json'), encoding='utf-8'))['sounds']
        self.nummern = {s['id']: s for s in liste}; self.da = {}
        self.bewegt, self.orchester = os.path.join(ordner, 'fastmotion/package/sounds'), os.path.join(ordner, 'vsco')
    def pfad(self, q):
        if q.startswith(W): return os.path.join(self.bewegt, q[2:] + '.flac')
        if q.startswith(V): return os.path.join(self.orchester, q[2:] + '.wav')
        if not q.startswith(M): return os.path.join(self.spiel, q + '.mp3')
        s = self.nummern[q[2:]]
        # Nur Aufnahmen und nur ausdrücklich CC0; ein Teil des Pakets ist gerechnet und gehört nicht hierher.
        if s['license'] != 'CC0-1.0' or s.get('origin') == 'synthesized': raise SystemExit(f'{q}: keine CC0-Aufnahme')
        return os.path.join(self.schnitt, s['file'])
    def hole(self, q):
        if q not in self.da: self.da[q] = SELBST[q[2:]]() if q.startswith(Q) else lade(self.pfad(q))
        return self.da[q]

def obertoene(x, menge):
    """Legt über den tiefen Bass seine eigenen Obertöne."""
    b = filt(filt(x, 'lp', 130), 'lp', 130); hoch_ = np.abs(b).max() + 1e-9
    return x + menge * hoch_ * filt(filt(satt(b / hoch_, 4.5), 'hp', 150), 'lp', 700)

def mische(archiv, teile, hall, stufe, hoechstlang, bass=None):
    aus = np.zeros(int((hoechstlang + 1.2) * RATE))
    for p in teile:
        x = archiv.hole(p['quelle']); von = int((p['von'] or 0) * RATE)
        if not p['genau']:
            # An die erste Welle: Gesucht wird nur im Ausschnitt, sonst zöge ein lauterer Schlag weiter hinten den Beginn dorthin.
            bis = von + int((p['lang'] or 0.4) * RATE); von += max(0, einsatz(x[von:bis], schwelle(p['quelle'])) - int(0.0015 * RATE))
        x = x[von:von + int(p['lang'] * RATE)] if p['lang'] else x[von:]
        x = tempo_aendern(x - 0, p['tempo'])
        for art, f, q, g in p['eq']: x = filt(x, art, f, q, g)
        x = x / (np.abs(x).max() + 1e-9) * 10 ** (p['laut'] / 20)
        an, ende = max(1, min(len(x), int(p['an'] * RATE))), min(len(x), int((p['aus'] if p['aus'] is not None else min(0.03, len(x) / RATE / 3)) * RATE))
        x[:an] *= np.linspace(0, 1, an, endpoint=False)
        if ende: x[-ende:] *= np.cos(np.linspace(0, np.pi / 2, ende)) ** 2
        ab = int(p['ab'] * RATE); x = x[:len(aus) - ab]; aus[ab:ab + len(x)] += x
    if hall: y = falte(aus, hallraum(hall)); aus = aus + 0.5 * y[:len(aus)]
    handyverlust, menge = bass or (4.6, 0)
    if menge: aus = obertoene(aus, menge)
    aus = filt(aus, 'hp', 32 if bass else 50)
    aus = aus[einsatz(aus, 30):]
    # Ein Handy gibt unter 350 Hz fast nichts wieder: So weit wird der Bass gesenkt, dass dort genug übrig bleibt.
    for _ in range(12):
        if lufs(aus) - lufs(handy(aus)) < handyverlust: break
        aus = filt(aus, 'ls', 330, 0.7, -1.5)
    leise = np.abs(aus) >= np.abs(aus).max() * 10 ** (-46 / 20); lang = min(int(np.nonzero(leise)[0][-1]) + int(0.01 * RATE), int(hoechstlang * RATE)); aus = aus[:lang].copy()
    n = min(int(0.04 * RATE), lang // 4); aus[-n:] *= np.cos(np.linspace(0, np.pi / 2, n)) ** 2; aus[:22] *= np.linspace(0, 1, 22)
    # Zu spitz: Erst die Spitzen drücken, bis der Klang seine Lautheit erreicht, ohne den Begrenzer im Pult zu treffen.
    luft = ERLAUBT - ZIEL[stufe] - 2.0   # so weit kann mp3 überschwingen
    for _ in range(20):
        zu = db(aus) - lufs(aus) - luft
        if zu <= 0: break
        aus = begrenze(aus, np.abs(aus).max() * 10 ** (-min(3, zu + 0.2) / 20))
    return aus

def baue(ordner):
    archiv = Archiv(ordner); fassungen = {}
    for name, (stufe, lang, hall, liste) in PARTITUR.items():
        roh = [mische(archiv, teile, hall, stufe, lang, BASS.get(name)) for teile in liste]
        # Alle Fassungen gleich laut, so laut es die spitzeste erlaubt.
        ziel = min(lufs(x) - db(x) for x in roh) + 20 * np.log10(SPITZE)
        fassungen[name] = [x * 10 ** ((ziel - lufs(x)) / 20) for x in roh]
    return archiv, fassungen

def lege(fassungen):
    knacks = np.zeros(int(0.12 * RATE)); k = int(MARKE * RATE); knacks[k:k + 12] = 0.9 * np.sin(np.linspace(0, np.pi, 12)); knacks[k + 12:k + 24] = -knacks[k:k + 12]
    spur, ort, um = [knacks], {}, len(knacks)
    for name, liste in fassungen.items():
        ort[name] = []
        for x in liste:
            ort[name].append((um / RATE, len(x) / RATE)); spur += [x, np.zeros(int(LUECKE * RATE))]; um += len(x) + int(LUECKE * RATE)
    return np.concatenate(spur + [np.zeros(int(0.1 * RATE))]), ort

def wandle(x, ziel):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', '-', '-map_metadata', '-1', '-fflags', '+bitexact', '-ar', str(FERTIG), '-c:a', 'libmp3lame', '-b:a', f'{KBIT}k', '-id3v2_version', '0', '-write_id3v1', '0', ziel], input=x.astype(np.float32).tobytes(), check=True)

def marke(x):
    a = np.abs(x[:int(0.25 * RATE)]); return int(np.argmax(a >= 0.5 * a.max())) / RATE

def messe(x, ort):
    """Prüft die fertige mp3-Datei, nicht die Mischung davor."""
    versatz = marke(x) - MARKE; zeilen = {}
    for name, liste in ort.items():
        for ab, dauer in liste:
            y = x[int((ab + versatz) * RATE):int((ab + versatz + dauer) * RATE)]
            s = np.abs(np.fft.rfft(y)) ** 2; f = np.fft.rfftfreq(len(y), 1 / RATE)
            zeilen.setdefault(name, []).append((einsatz(y) / RATE * 1000, lufs(y), db(y), lufs(y) - lufs(handy(y)), float(np.exp((np.log(np.maximum(f, 20)) * s).sum() / s.sum()))))
    return versatz, zeilen

HERKUNFT_KOPF = """# Fangjagd: Herkunft der Aufnahmen

Erzeugt von `scripts/fangjagd-klang-bauen.py`, nicht von Hand ändern. Alle Aufnahmen stehen laut Angabe der Sammlungen unter **CC0 1.0** (gemeinfrei, ohne Pflicht zur Nennung). Was „selbst gebaut“ heißt, rechnet `scripts/fangjagd_klang_werkstatt.py`.

| Paket (npm) | Kürzel | Lizenzangabe | Was drin ist |
|---|---|---|---|
| `game-sound-effects` | `ordner/datei` | README: alle Klänge CC0 1.0 | Kenney (`impact-sounds`, `rpg-audio`, `sci-fi-sounds`), OpenGameArt (`opengameart`), Freesound über FSD50K (`freesound`) |
| `media-cut-workbench-sounds-sfx` | `media-cut/nummer` | `sounds.json`: `CC0-1.0` je Datei | Aufnahmen aus den in Klammern genannten Sammlungen; die gerechneten Klänge des Pakets sind ausgeschlossen |
| `fastmotion` | `fastmotion/ordner/datei` | `LICENSE-SOUNDS`: CC0 1.0, voller Text | Geräusche von Wyzowl: Schläge, Luftzüge, Mechanik, Stoff und Papier |
| VSCO 2 Community Edition (github.com/sgossner/VSCO-2-CE) | `vsco/pfad` | `LICENSE`: CC0 1.0 | Ein Orchester, Ton für Ton aufgenommen: Bläser, Streicher, Harfe, Pauken, Becken, dazu Glasbruch, Sirenen, Metall |

**Noch zu prüfen, bevor die Tonspur in die Produktion geht:** Bei den Aufnahmen aus `opengameart/` und `freesound/` ist die Lizenz nicht auf der Seite jeder einzelnen Datei nachgesehen, sondern der Sammlung geglaubt. Urheber und Ursprung je Datei stehen nicht im npm-Paket; laut dessen README listet sie `more-sounds.json` in seinem Repo. Die Kenney-Pakete sind dieselben wie in `docs/KLANG.md`.

Geschnitten, gefiltert, gemischt und auf gleiche Lautheit gebracht hat sie das Skript.

| Stück in der Tonspur | Gemischt aus |
|---|---|
"""

if __name__ == '__main__':
    if len(sys.argv) != 2: raise SystemExit(__doc__)
    wurzel = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    ziel = os.path.join(wurzel, 'packages/client/public/klang/fangjagd/aufnahmen.mp3'); os.makedirs(os.path.dirname(ziel), exist_ok=True)
    archiv, fassungen = baue(sys.argv[1]); spur, ort = lege(fassungen); wandle(spur, ziel)
    versatz, zeilen = messe(lade(ziel), ort); roh = open(ziel, 'rb').read(); kennung = hashlib.sha256(roh).hexdigest()[:10]
    print(f'{len(roh) / 1000:.0f} kB, {len(spur) / RATE:.1f} s, {sum(map(len, ort.values()))} Stücke in {len(ort)} Gruppen, Marke {versatz * 1000:+.1f} ms')
    schlecht = 0
    for name, z in zeilen.items():
        stufe = PARTITUR[name][0]; fehl = [w for w in z if w[0] > 15 or w[2] - w[1] > ERLAUBT - ZIEL[stufe] or w[3] > BASS.get(name, (4.6, 0))[0] + 1]; schlecht += len(fehl)
        print(f"{'!!' if fehl else '  '} {name:19s} {len(z)}x {sum(d for _, d in ort[name]) / len(z):4.2f}s Einsatz {max(w[0] for w in z):4.1f} ms  Lautheit {min(w[1] for w in z):6.1f}..{max(w[1] for w in z):6.1f}  Spitze {max(w[2] for w in z):5.1f}  Handy -{max(w[3] for w in z):3.1f}  Mitte {min(w[4] for w in z):5.0f}..{max(w[4] for w in z):5.0f} Hz")
    with open(os.path.join(wurzel, 'packages/client/src/schuhkarton/jagd/klang/aufnahmen.ts'), 'w', encoding='utf-8') as d:
        d.write('/**\n * Wo in der Tonspur welche Aufnahme liegt. ERZEUGT von scripts/fangjagd-klang-bauen.py, nicht von Hand ändern; dort steht auch, woraus jede gemischt ist.\n'
                ' *\n * Je Fassung: Beginn und Länge in Sekunden, dann gemessen an der fertigen Datei: Einsatz (ms), Lautheit (LUFS), Spitze (dBFS), Verlust am Handy (dB).\n */\n')
        d.write(f"export const TONSPUR = {{ pfad: '/klang/fangjagd/aufnahmen.mp3?v={kennung}', bytes: {len(roh)}, dauer: {len(spur) / RATE:.3f}, /** Hier (s) sitzt der Knacks, an dem das Spiel den Vorlauf des Decoders misst. */ marke: {MARKE} }} as const;\n\n")
        d.write('export type Fassung = readonly [ab: number, dauer: number, einsatz: number, lautheit: number, spitze: number, handy: number];\nconst TAFEL = {\n')
        for name, liste in ort.items():
            d.write(f'  {name}: [' + ', '.join(f'[{a:.4f}, {l:.4f}, {m[0]:.1f}, {m[1]:.1f}, {m[2]:.1f}, {m[3]:.1f}]' for (a, l), m in zip(liste, zeilen[name])) + '],\n')
        d.write('} as const satisfies Record<string, readonly Fassung[]>;\nexport type Aufnahme = keyof typeof TAFEL;\nexport const AUFNAHMEN: Readonly<Record<Aufnahme, readonly Fassung[]>> = TAFEL;\n')
    from collections import OrderedDict
    herkunft = OrderedDict()
    for name, (_, _, _, liste) in PARTITUR.items(): herkunft[name] = sorted({p['quelle'] for teile in liste for p in teile})
    def nenne(q):
        if q.startswith(Q): return f'selbst gebaut: `{q[2:]}`'
        if q.startswith(W): return f'`fastmotion/{q[2:]}`'
        if q.startswith(V): return f'`vsco/{q[2:]}`'
        if not q.startswith(M): return f'`{q}`'
        s = archiv.nummern[q[2:]]; return f"`media-cut/{s['id']}` ({s['upstream']['name']})"
    os.makedirs(os.path.join(wurzel, 'docs/schuhkarton'), exist_ok=True)
    with open(os.path.join(wurzel, 'docs/schuhkarton/klang-herkunft.md'), 'w', encoding='utf-8') as d:
        d.write(HERKUNFT_KOPF)
        for name, q in herkunft.items(): d.write(f'| `{name}` | {", ".join(map(nenne, q))} |\n')
    if schlecht: raise SystemExit(f'{schlecht} Stücke außerhalb der Grenzen')
