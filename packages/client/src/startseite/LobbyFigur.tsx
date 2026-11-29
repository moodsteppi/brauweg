import { useEffect, useRef, useState } from 'react';

import { BLATT_SPALTEN, BLATT_ZEILEN, FUSS, blattVon, rasterVon, type Emote, type Figur } from './lobby';

/**
 * Ein Lobby-Pinguin als Bildfolge: ein Blatt je Figur, eine Zeile je Emote.
 *
 * **Bildfolgen statt Live-3D.** Bis zu acht Figuren mit eigener Bewegung auf
 * einer Bühne, am Handy, neben dem ganzen Hub: Eine WebGL-Leinwand dafür
 * kostete Akku und einen Kontext (CLAUDE.md, „Context Lost“). Die Blätter
 * sind aus echten 3D-Modellen gerendert und sehen genauso aus.
 *
 * Gezeichnet wird über `background-position` in Prozent, damit die Figur jede
 * Größe annehmen kann — die Bühne skaliert sie mit der Gruppe.
 *
 * Eine Bewegung ohne Schleife läuft einmal und meldet sich dann über
 * `onFertig`; der Aufrufer schaltet zurück auf `stand`.
 */
export function LobbyFigur({
  figur,
  emote,
  onFertig,
  hoehe,
  standbild: standbildWunsch,
}: {
  figur: Figur;
  emote: Emote;
  onFertig?: () => void;
  /** CSS-Höhe der Figur (z. B. `42cqh`); die Breite folgt dem Raster. */
  hoehe: string;
  /** Nur ein Bild zeigen (Emote-Rad): das wievielte, 0–1 der Folge. */
  standbild?: number;
}): React.JSX.Element {
  const raster = rasterVon(emote);
  // Im Stand steht der Pinguin still (Robin, 29.11.2026: das leichte Dauerwippen wirkte „längender“) —
  // bewegt wird er nur, wenn er ein Emote spielt.
  const standbild = standbildWunsch ?? (emote === 'stand' ? 0 : undefined);
  const [bild, setBild] = useState(() => (standbild === undefined ? 0 : Math.min(raster.bilder - 1, Math.round(standbild * (raster.bilder - 1)))));
  const fertig = useRef(onFertig);
  fertig.current = onFertig;

  useEffect(() => {
    if (standbild !== undefined) {
      setBild(Math.min(raster.bilder - 1, Math.round(standbild * (raster.bilder - 1))));
      return;
    }
    setBild(0);
    const takt = (raster.sekunden * 1000) / raster.bilder;
    let nr = 0;
    const uhr = window.setInterval(() => {
      nr += 1;
      if (nr >= raster.bilder) {
        if (raster.schleife) nr = 0;
        else {
          window.clearInterval(uhr);
          fertig.current?.();
          return;
        }
      }
      setBild(nr);
    }, takt);
    return () => window.clearInterval(uhr);
  }, [emote, figur, raster, standbild]);

  // Zelle in Blatteinheiten (Zellhöhe = 1).
  const zellBreite = raster.weite;
  const x = bild * zellBreite;
  const y = raster.zeile;
  // background-position in %: Versatz / (Blattgröße − Ausschnitt).
  const px = BLATT_SPALTEN - zellBreite <= 0 ? 0 : (x / (BLATT_SPALTEN - zellBreite)) * 100;
  const py = BLATT_ZEILEN - 1 <= 0 ? 0 : (y / (BLATT_ZEILEN - 1)) * 100;
  return (
    <span
      className="sg-figur"
      aria-hidden="true"
      style={{
        height: hoehe,
        aspectRatio: String(zellBreite),
        backgroundImage: `url(${blattVon(figur)})`,
        backgroundSize: `${(BLATT_SPALTEN / zellBreite) * 100}% ${BLATT_ZEILEN * 100}%`,
        backgroundPosition: `${px}% ${py}%`,
        // Die Füße stehen im Blatt nicht am Zellrand, sondern bei FUSS — so
        // tief rückt die Figur nach unten, damit sie auf der Linie steht.
        marginBottom: `calc(${hoehe} * ${(FUSS - 1).toFixed(3)})`,
      }}
    />
  );
}
