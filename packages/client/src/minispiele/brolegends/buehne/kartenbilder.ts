/**
 * BroLegends, Bühne: die Bilder der Karte laden (Tom, 18.12.2026: „nutz Higgsfield jetzt für die Map").
 *
 * Acht WebP-Bilder unter `bilder/karte/`: vier Kacheln für den Boden (Schnee, Pflaster, Eis, Waldboden), eine für
 * die Felsen (Eisfels), zwei Zeichen mit durchsichtigem Rand (Drachensiegel, Basisplatte) und das Panorama. Die
 * Bühne wartet nicht auf sie: Solange eins lädt, steht eine Farbe an seiner Stelle; fehlt eins, bleibt es dabei
 * (der Boden fällt dann auf das gemalte Kartenbild zurück, `Grund.tsx`).
 */

import { useEffect, useState } from 'react';
import { useThree } from '@react-three/fiber';
import { ClampToEdgeWrapping, LinearFilter, MirroredRepeatWrapping, RepeatWrapping, SRGBColorSpace, type Texture, TextureLoader } from 'three';

import { kartenUrl } from '../bilder';

export type Kartenbild = 'schnee' | 'pflaster' | 'eis' | 'waldboden' | 'eisfels' | 'drachensiegel' | 'basisplatte' | 'panorama';

/** `kachel` wiederholt sich in beide Richtungen, `zeichen` liegt einmal da, `rundblick` spiegelt sich rundum. */
export type Bildart = 'kachel' | 'zeichen' | 'rundblick';

/** Am Rechner (Maus) darf die Bühne schärfer zeichnen als am Handy: größere Leinwand, schärfere Schrägsicht. */
export const feineMaus = (): boolean => typeof matchMedia === 'function' && matchMedia('(hover: hover) and (pointer: fine)').matches;

/** Ein geladenes Bild und wer es gerade benutzt — der Himmel und sein Spiegelbild im Meer teilen sich das Panorama. */
interface Fach {
  bild: Texture | null | undefined;
  nutzer: number;
  hoerer: Set<(bild: Texture | null) => void>;
}
const FAECHER = new Map<string, Fach>();

function richte(t: Texture, art: Bildart, schraeg: number): void {
  t.colorSpace = SRGBColorSpace;
  if (art === 'kachel') {
    t.wrapS = RepeatWrapping;
    t.wrapT = RepeatWrapping;
    // Die Kamera schaut schräg auf den Boden: Ohne das verschwimmen die Kacheln nach hinten.
    t.anisotropy = Math.min(feineMaus() ? 8 : 4, schraeg);
  } else if (art === 'rundblick') {
    // Gespiegelt wiederholt schließt das Panorama rundum an sich selbst an. Ohne Verkleinerungsstufen: Am
    // Sprung des Winkels (hinten, bei ±180°) griffe die Karte sonst für eine Bildzeile zur kleinsten Stufe.
    t.wrapS = MirroredRepeatWrapping;
    t.wrapT = ClampToEdgeWrapping;
    t.generateMipmaps = false;
    t.minFilter = LinearFilter;
  } else {
    t.anisotropy = Math.min(4, schraeg);
  }
  t.needsUpdate = true;
}

/**
 * Ein Kartenbild als Textur: `undefined`, solange es lädt, `null`, wenn es fehlt. Jedes Bild wird nur einmal
 * geladen, auch wenn mehrere Teile der Bühne es brauchen; der letzte, der geht, gibt es frei.
 */
export function useKartenbild(name: Kartenbild, art: Bildart): Texture | null | undefined {
  const gl = useThree((s) => s.gl);
  const [bild, setBild] = useState<Texture | null | undefined>(() => FAECHER.get(name)?.bild);
  useEffect(() => {
    let fach = FAECHER.get(name);
    if (!fach) {
      const neu: Fach = { bild: undefined, nutzer: 0, hoerer: new Set() };
      fach = neu;
      FAECHER.set(name, neu);
      const fertig = (t: Texture | null): void => {
        // Niemand wartet mehr (die Bühne ist schon wieder zu): gleich freigeben.
        if (FAECHER.get(name) !== neu) {
          t?.dispose();
          return;
        }
        neu.bild = t;
        for (const h of neu.hoerer) h(t);
      };
      const url = kartenUrl(name);
      if (!url) fertig(null);
      else
        new TextureLoader().load(
          url,
          (t) => {
            richte(t, art, gl.capabilities.getMaxAnisotropy());
            fertig(t);
          },
          undefined,
          () => fertig(null),
        );
    }
    const meins = fach;
    meins.nutzer += 1;
    meins.hoerer.add(setBild);
    setBild(meins.bild);
    return () => {
      meins.hoerer.delete(setBild);
      meins.nutzer -= 1;
      if (meins.nutzer > 0) return;
      meins.bild?.dispose();
      if (FAECHER.get(name) === meins) FAECHER.delete(name);
    };
  }, [name, art, gl]);
  return bild;
}
