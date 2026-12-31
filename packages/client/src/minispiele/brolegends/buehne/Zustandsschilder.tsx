/**
 * BroLegends, Bühne: die Zustände als Wörter über dem Kopf (Tom, 08.12.2026: „wenn ich zappe, muss da stehen
 * stunned"). Über jedem Pinguin und jedem Monster hängt ein Schild; darauf stehen alle Zustände, die gerade
 * wirken — Betäubt, Stumm, Schwach … Gemalt wird ein Schild nur, wenn sich seine Wörter ändern.
 */

import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CanvasTexture, type Sprite, SRGBColorSpace } from 'three';

import { aktiveSprache } from '../../../i18n';
import { ZUSTAENDE, type Zustand } from '../kern/faehigkeiten';
import { type Einheit, PINGUIN, type Welt, istHeld, zustaende } from '../kern/welt';
import { zeige } from './sichtbar';

type WeltRef = React.RefObject<Welt>;

const BREIT = 512;
const HOCH = 128;
/** Bis zu vier Pinguine und fünf Monster. */
const SCHILDER = 9;

function male(c: HTMLCanvasElement, liste: readonly Zustand[]): void {
  const g = c.getContext('2d');
  if (!g) return;
  g.clearRect(0, 0, BREIT, HOCH);
  g.font = '900 34px system-ui, -apple-system, "Segoe UI", sans-serif';
  g.textBaseline = 'middle';
  // Zwei Zeilen von unten nach oben: Das Wichtigste steht direkt über dem Lebensbalken.
  const zeilen: Zustand[][] = [[], []];
  const breiten = [0, 0];
  for (const z of liste) {
    const b = g.measureText(ZUSTAENDE[z].wort.toUpperCase()).width + 34;
    const i = breiten[0]! + b <= BREIT ? 0 : 1;
    if (breiten[i]! + b > BREIT) continue;
    zeilen[i]!.push(z);
    breiten[i]! += b;
  }
  zeilen.forEach((zeile, i) => {
    let x = (BREIT - breiten[i]!) / 2;
    const y = HOCH - 32 - i * 62;
    for (const z of zeile) {
      const k = ZUSTAENDE[z];
      const wort = k.wort.toUpperCase();
      const b = g.measureText(wort).width + 24;
      g.fillStyle = 'rgba(6,14,26,0.9)';
      g.beginPath();
      g.roundRect(x + 3, y - 27, b + 4, 54, 14);
      g.fill();
      g.fillStyle = k.farbe;
      g.beginPath();
      g.roundRect(x + 6, y - 24, b - 2, 48, 11);
      g.fill();
      g.fillStyle = '#0a1420';
      g.fillText(wort, x + 17, y + 2);
      x += b + 10;
    }
  });
}

export function Zustandsschilder({ welt }: { welt: WeltRef }): React.JSX.Element {
  const bilder = useMemo(
    () =>
      Array.from({ length: SCHILDER }, () => {
        const c = document.createElement('canvas');
        c.width = BREIT;
        c.height = HOCH;
        const t = new CanvasTexture(c);
        t.colorSpace = SRGBColorSpace;
        return { c, t, stand: '' };
      }),
    [],
  );
  useEffect(() => () => bilder.forEach((b) => b.t.dispose()), [bilder]);
  const schilder = useRef<(Sprite | null)[]>([]);
  useFrame(() => {
    const w = welt.current;
    const alle: Einheit[] = [...w.helden, ...w.monster];
    for (let i = 0; i < SCHILDER; i += 1) {
      const s = schilder.current[i];
      const e = alle[i];
      if (!s) continue;
      const liste = e && !e.tot && zeige(w, e) ? zustaende(e) : [];
      s.visible = liste.length > 0;
      if (!e || liste.length === 0) continue;
      // Die Sprache gehört dazu: Das Schild ist gemalt und bliebe nach einem Wechsel sonst in der alten stehen.
      const stand = `${aktiveSprache()}:${liste.join(',')}`;
      const b = bilder[i]!;
      if (b.stand !== stand) {
        b.stand = stand;
        male(b.c, liste);
        b.t.needsUpdate = true;
      }
      // Über dem Kopf des Pinguins, beim Kaiserpinguin höher.
      const hoch = istHeld(e) ? PINGUIN.hoehe * (e.kaiserUhr > 0 ? 1.35 : 1) + 2.6 : 4.4 + e.r * 1.6;
      s.position.set(e.x, hoch, e.z);
    }
  });
  return (
    <>
      {bilder.map((b, i) => (
        <sprite
          key={i}
          visible={false}
          scale={[7, 1.75, 1]}
          renderOrder={12}
          ref={(s) => {
            schilder.current[i] = s;
          }}
        >
          <spriteMaterial map={b.t} transparent depthTest={false} depthWrite={false} />
        </sprite>
      ))}
    </>
  );
}
