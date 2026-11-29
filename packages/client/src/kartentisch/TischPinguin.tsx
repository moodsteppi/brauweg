import { useEffect, useState } from 'react';

import type { Figur } from '../startseite/lobby';
import { TISCH_SPALTEN, TISCH_ZEILEN, tischBlatt, tischRaster, type Haltung } from './pinguine';

/**
 * Ein Pinguin am Kartentisch, als Bildfolge (Vorbild: `startseite/LobbyFigur`).
 *
 * Im Stand steht er still — genau wie in der Lobby (Robin, 29.11.2026: das
 * Dauerwippen wirkte unruhig). Bewegt wird er nur, wenn am Tisch etwas
 * passiert: Ansage (Daumen), Stich oder Sieg (Jubeln), Zuruf (Winken).
 *
 * `anlass` startet dieselbe Haltung neu: Sagt jemand zweimal hintereinander
 * an, hebt der Pinguin zweimal den Daumen. Ohne Schleife fällt er danach in
 * den Stand zurück.
 */
export function TischPinguin({
  figur,
  haltung,
  anlass = 0,
  schleife = false,
}: {
  figur: Figur;
  haltung: Haltung;
  anlass?: number | string;
  schleife?: boolean;
}): React.JSX.Element {
  const [laufend, setLaufend] = useState<Haltung>(haltung);
  const [bild, setBild] = useState(0);

  useEffect(() => {
    setLaufend(haltung);
    setBild(0);
    if (haltung === 'stand') return;
    if (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      // Ohne Bewegung: ein ruhiges Bild aus der Mitte der Folge statt Zappeln.
      setBild(Math.floor(tischRaster(haltung).bilder / 2));
      return;
    }
    const raster = tischRaster(haltung);
    const takt = (raster.sekunden * 1000) / raster.bilder;
    let nr = 0;
    const uhr = window.setInterval(() => {
      nr += 1;
      if (nr >= raster.bilder) {
        if (schleife) {
          nr = 0;
        } else {
          window.clearInterval(uhr);
          setLaufend('stand');
          setBild(0);
          return;
        }
      }
      setBild(nr);
    }, takt);
    return () => window.clearInterval(uhr);
  }, [haltung, anlass, schleife]);

  const raster = tischRaster(laufend);
  const zelle = raster.weite;
  const x = bild * zelle;
  const px = TISCH_SPALTEN - zelle <= 0 ? 0 : (x / (TISCH_SPALTEN - zelle)) * 100;
  const py = TISCH_ZEILEN - 1 <= 0 ? 0 : (raster.zeile / (TISCH_ZEILEN - 1)) * 100;
  return (
    <span
      className={`kt-pinguin${zelle > 1 ? ' is-breit' : ''}`}
      aria-hidden="true"
      style={{
        aspectRatio: String(zelle),
        backgroundImage: `url(${tischBlatt(figur)})`,
        backgroundSize: `${(TISCH_SPALTEN / zelle) * 100}% ${TISCH_ZEILEN * 100}%`,
        backgroundPosition: `${px}% ${py}%`,
      }}
    />
  );
}
