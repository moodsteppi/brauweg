/**
 * Was einer Baustelle noch fehlt, schwebt über ihr. Der Inhalt kommt aus der Lage; der Platz wandert mit der Kamera und wird
 * deshalb in jedem Bild direkt am Element gesetzt, ohne React neu zeichnen zu lassen.
 */
import { useEffect, useRef, type ReactNode } from 'react';

import type { Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

import { Hammerbild, TeilBild } from './Bilder';
import type { Schild, Spielquelle } from './lage';
import { baustelleSatz } from './texte';

export function Schilder({ schilder, quelle }: { schilder: readonly Schild[]; quelle: Spielquelle }): ReactNode {
  const halter = useRef<HTMLDivElement>(null), orte = useRef(new Map<number, Punkt3>());
  orte.current = new Map(schilder.map((s) => [s.id, s.ort]));
  useEffect(() => {
    let lauf = 0;
    const setze = (): void => {
      for (const e of halter.current?.children ?? []) {
        if (!(e instanceof HTMLElement)) continue;
        const ort = orte.current.get(Number(e.dataset.id)), p = ort && quelle.aufSchirm(ort);
        e.style.visibility = p ? 'visible' : 'hidden';
        if (p) e.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px) translate(-50%, -100%)`;
      }
      lauf = requestAnimationFrame(setze);
    };
    setze();
    return () => cancelAnimationFrame(lauf);
  }, [quelle]);
  return (
    <div className="skj-schilder" ref={halter}>
      {schilder.map((s) => (
        <p key={s.id} data-id={s.id} role="img" aria-label={baustelleSatz(s.art, s.fehlt)} data-bereit={s.fehlt.length === 0 || undefined}>
          {s.fehlt.length === 0 ? <><Hammerbild /><i><i style={{ transform: `scaleX(${s.stand})` }} /></i></>
            : s.fehlt.map((f) => <span key={f.art}><TeilBild art={f.art} />{f.n > 1 && <b>×{f.n}</b>}</span>)}
        </p>
      ))}
    </div>
  );
}
