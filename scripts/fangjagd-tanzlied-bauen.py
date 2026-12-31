"""
Baut das Tanzlied des Churros aus der Tonspur des Videos, nach dem auch sein Tanz abgenommen ist.

    python3 scripts/fangjagd-tanzlied-bauen.py <video.mp4>

Das Video liegt nicht im Repo. Braucht numpy und ffmpeg mit libmp3lame. Schreibt:
    packages/client/public/klang/fangjagd/tanzlied.mp3      die Schleife, mit etwas Rand davor und dahinter
und druckt die Zahlen für LIEDDATEI in jagd/klang/tanzlied.ts; der Tanz springt danach an derselben Stelle zurück (modelle/mensch/tanz.ts).

Die Musik wiederholt sich nach 6,4 s, das Video hat davon knapp zwei Runden; danach kommt das Schlussgeräusch der App. Die Schleife ist deshalb genau
zwei Runden lang: das Video bis kurz vor diesem Geräusch, der fehlende Rest aus der Runde davor. Beide Nähte liegen, wo sich die Wellen am besten decken.
"""
import hashlib
import os
import subprocess
import sys

import numpy as np

RATE = 44100
KBIT = 112
RUNDE = 6.41
# Hier (s) sitzt die Naht: so spät wie möglich, aber noch vor dem Schlussgeräusch.
NAHT = (10.6, 11.2)
# So viel (s) der Schleife steht noch einmal vor und hinter ihr. Jeder Browser schneidet den Vorlauf der Datei anders ab; im Kreis ist es gleich, wo er beginnt.
RAND = 0.25


def deckung(x, y):
    return float(x @ y / (np.linalg.norm(x) * np.linalg.norm(y) + 1e-9))


def main():
    video = sys.argv[1]
    wurzel = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    ziel = os.path.join(wurzel, 'packages/client/public/klang/fangjagd/tanzlied.mp3')
    roh = subprocess.run(['ffmpeg', '-v', 'error', '-i', video, '-vn', '-ac', '1', '-ar', str(RATE), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    m = np.frombuffer(roh, np.float32).astype(float)
    s = lambda t: int(round(t * RATE))
    fenster = s(0.35)

    # Naht 1: vom Video in die Runde davor.
    _, i, k = max((deckung(m[i - fenster:i], m[i - k - fenster:i - k]), i, k)
                  for i in range(s(NAHT[0]), s(NAHT[1]), s(0.01)) for k in range(s(RUNDE - 0.04), s(RUNDE + 0.04), 4))
    # Naht 2: vom Ende zurück an den Anfang. Das Video blendet seine ersten Hundertstel ein, deshalb zählt erst, was danach kommt.
    ab = s(0.12)
    guete, r = max((deckung(m[ab:ab + fenster], m[ab + r:ab + r + fenster]), r) for r in range(s(RUNDE - 0.08), s(RUNDE + 0.08)))
    n = r + k
    print(f'Naht bei {i / RATE:.3f} s, Runde {k / RATE:.4f} s; Anfang wie {r / RATE:.4f} s ({guete:.2f}); Schleife {n / RATE:.4f} s', file=sys.stderr)

    ring = np.zeros(n)
    ring[:i] = m[:i]
    ring[i:] = m[i - k:n - k]
    # Gerade überblendet, nicht mit gleicher Leistung: Die Wellen decken sich hier ja, es würde sonst kurz lauter.
    f = s(0.06)
    t = np.linspace(0, 1, f)
    ring[i - f:i] = m[i - f:i] * (1 - t) + m[i - f - k:i - k] * t
    t = np.linspace(0, 1, ab)
    ring[:ab] = m[:ab] * t + m[r:r + ab] * (1 - t)
    ring *= 0.7 / np.abs(ring).max()

    rand = s(RAND)
    fertig = np.concatenate([ring[-rand:], ring, ring[:rand]]).astype(np.float32)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', '-', '-map_metadata', '-1', '-fflags', '+bitexact',
                    '-c:a', 'libmp3lame', '-b:a', f'{KBIT}k', '-id3v2_version', '0', '-write_id3v1', '0', ziel], input=fertig.tobytes(), check=True)
    datei = open(ziel, 'rb').read()
    kennung = hashlib.sha256(datei).hexdigest()[:10]
    print(f"export const LIEDDATEI = {{ pfad: '/klang/fangjagd/tanzlied.mp3?v={kennung}', bytes: {len(datei)}, rate: {RATE}, werte: {n}, sprung: {k}, rand: {rand} }} as const;")


main()
