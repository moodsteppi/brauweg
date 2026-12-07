import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { CardBack, CardFront } from '../CardFace';
import type { Deck } from '../decks';
import type { CambioMove, CambioRoundView, Card } from '../protocol';
import { rechteckImLayout } from '../pc-gross';
import './cambio-kartenflug.css';

type Ort = CambioMove['from'];
interface Flug {
  von: Ort;
  nach: Ort;
  startKarte: Card | null;
  endKarte: Card | null;
}

function wege(zug: CambioMove, vorher: CambioRoundView, jetzt: CambioRoundView): Flug[] {
  const { from: von, to: nach } = zug;
  const startKarte = von === 'discard' ? vorher.topDiscard : von === 'drawn' ? vorher.drawn : null;
  const endKarte = nach === 'discard' ? jetzt.topDiscard : nach === 'drawn' ? jetzt.drawn : null;
  const fluege: Flug[] = [{ von, nach, startKarte, endKarte }];
  if (typeof nach === 'object') {
    // Beim Blind-/Spiegeltausch gehen beide Karten verdeckt auf den jeweils anderen Platz.
    fluege.push(typeof von === 'object'
      ? { von: nach, nach: von, startKarte: null, endKarte: null }
      : { von: nach, nach: 'discard', startKarte: null, endKarte: jetzt.topDiscard });
  }
  return fluege;
}

function rechteck(tisch: HTMLElement, selektor: string) {
  // In Layout-Pixeln: Die Flugkarte wird im (am PC gezoomten) Baum gesetzt.
  const el = tisch.querySelector(selektor);
  return el ? rechteckImLayout(el) : undefined;
}

/** In der fremden Hand sieht man die gezogene Karte nur von hinten. Sie landet mittig vor dem Sitz. */
function position(tisch: HTMLElement, ort: Ort, seat: number, gezogen?: DOMRect) {
  if (ort === 'drawn' && gezogen) return gezogen;
  if (ort === 'stock') return rechteck(tisch, '.cambio-stapel--verdeckt');
  if (ort === 'discard') return rechteck(tisch, '.cambio-stapel--offen');
  if (typeof ort === 'object') {
    return rechteck(tisch, `[data-cambio-hand="${ort.seat}"] [data-cambio-slot="${ort.index}"]`);
  }
  const hand = rechteck(tisch, `[data-cambio-hand="${seat}"]`);
  const slot = rechteck(tisch, `[data-cambio-hand="${seat}"] [data-cambio-slot]`);
  if (hand && slot) return new DOMRect(hand.x + (hand.width - slot.width) / 2, hand.y, slot.width, slot.height);
}

interface Spur extends Flug { stil: CSSProperties }

export function CambioKartenflug({ round, deck }: { round: CambioRoundView; deck: Deck }) {
  const ebene = useRef<HTMLDivElement>(null);
  const zuletzt = useRef<{ round: CambioRoundView; gezogen?: DOMRect } | null>(null);
  const [animation, setAnimation] = useState<{ nr: number; spuren: Spur[] } | null>(null);

  useLayoutEffect(() => {
    const tisch = ebene.current?.parentElement;
    if (!tisch || !ebene.current) return;
    const vorher = zuletzt.current;
    const gezogen = rechteck(tisch, '.cambio-gezogen > .pc-img, .cambio-gezogen > .pc-text');
    zuletzt.current = { round, gezogen };
    const zug = round.lastMove;
    if (!vorher || !zug || zug.nr === vorher.round.lastMove?.nr) return;
    if (zug.nr !== (vorher.round.lastMove?.nr ?? 0) + 1 || vorher.round.seat !== round.seat ||
        document.hidden || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setAnimation(null);
      return;
    }
    const basis = rechteckImLayout(ebene.current);
    const spuren: Spur[] = [];
    for (const flug of wege(zug, vorher.round, round)) {
      const start = position(tisch, flug.von, zug.seat, vorher.gezogen);
      const ende = position(tisch, flug.nach, zug.seat, gezogen);
      if (!start?.width || !ende?.width) continue;
      const dx = ende.x - start.x + (ende.width - start.width) / 2;
      const dy = ende.y - start.y + (ende.height - start.height) / 2;
      spuren.push({ ...flug, stil: {
        left: start.x - basis.x, top: start.y - basis.y, width: start.width, height: start.height,
        '--flug-x': dx + 'px', '--flug-y': dy + 'px',
        '--mitte-x': (dx / 2 - Math.sign(dy) * 9) + 'px',
        '--mitte-y': (dy / 2 + Math.sign(dx) * 9 - 5) + 'px',
        '--flug-skala': ende.width / start.width,
      } as CSSProperties });
    }
    setAnimation(spuren.length ? { nr: zug.nr, spuren } : null);
  }, [round]);

  return <div className="cambio-flugbahn" ref={ebene} aria-hidden="true">
    {animation?.spuren.map((spur, i) => <div key={animation.nr + ':' + i} className="cambio-flugkarte"
      data-ziel={typeof spur.nach === 'string' ? spur.nach : 'platz'} style={spur.stil}
      onAnimationEnd={e => {
        if (e.target === e.currentTarget) setAnimation(aktuell => aktuell?.nr === animation.nr ? null : aktuell);
      }}>
      <div className={spur.startKarte?.id !== spur.endKarte?.id ? 'cambio-flug-inhalt dreht' : 'cambio-flug-inhalt'}>
        <span className="cambio-flug-seite">{spur.startKarte ? <CardFront deck={deck} card={spur.startKarte} /> : <CardBack deck={deck} />}</span>
        {spur.startKarte?.id !== spur.endKarte?.id && <span className="cambio-flug-seite rueckseite">
          {spur.endKarte ? <CardFront deck={deck} card={spur.endKarte} /> : <CardBack deck={deck} />}
        </span>}
      </div>
    </div>)}
  </div>;
}
