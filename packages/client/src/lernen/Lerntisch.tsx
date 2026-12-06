import { useState } from 'react';
import { CardBack, CardFront } from '../CardFace';
import type { Deck } from '../decks';
import type { Card } from '../protocol';
import type { LernTisch } from './sicht';

export function Lerntisch({ tisch, deck }: { tisch: LernTisch; deck: Deck }) {
  const [gezogen, ziehe] = useState<number | null>(null);
  const [aufgedeckt, deckeAuf] = useState(false);
  const bild = (karte: Card) => <span className="pc ln-karte" key={karte.id}><CardFront card={karte} deck={deck}/></span>;
  if (tisch.art === 'board') return <div className="ln-demotisch">
    <strong>Gemeinschaftskarten</strong><div className="ln-reihe">{tisch.board.map(bild)}</div>
    <strong>Deine Hand</strong><div className="ln-reihe">{tisch.hand.map(bild)}</div>
  </div>;
  const stapel = (karte: Card, frei: boolean) => <><span className="pc ln-karte ln-ruecken" aria-hidden="true"><CardBack deck={deck}/></span>{bild(karte)}{frei && <span className="ln-stapel-hinweis">↗</span>}</>;
  const antwort = gezogen === null ? null : tisch.antwortIndex[gezogen]!;
  const unterkarte = (karte: Card) => aufgedeckt ? bild(karte) : <span className="pc ln-karte" aria-label="Noch verdeckt"><CardBack deck={deck}/></span>;
  return <div className="ln-demotisch">
    <strong>Gegenüber</strong><div className="ln-auslage">{tisch.oben.map((k,i) => <div key={k.id}>{antwort === i ? unterkarte(tisch.obenDarunter[i]!) : stapel(k,false)}</div>)}</div>
    <strong>Deine Auslage</strong><div className="ln-auslage">{tisch.unten.map((k,i) =>
      <button key={k.id} aria-label={'Stapel ' + (i+1) + ' ausspielen'} aria-pressed={gezogen === i} disabled={gezogen !== null} onClick={() => ziehe(i)}>
        {gezogen === i ? unterkarte(tisch.darunter[i]!) : stapel(k,gezogen === null)}
      </button>)}</div>
    {gezogen !== null && antwort !== null && <>
      <strong>Dieser Stich</strong><div className="ln-reihe">{bild(tisch.unten[gezogen]!)}{bild(tisch.oben[antwort]!)}</div>
      <p aria-live="polite">{aufgedeckt ? 'Jetzt liegen beide unteren Karten offen. Ab dem nächsten Stich dürft ihr sie spielen.' : 'Beide haben gespielt. Jetzt deckt ihr nur die beiden frei gewordenen Karten auf.'}</p>
      <button className="hb-kn" onClick={() => {
        if (aufgedeckt) ziehe(null);
        deckeAuf(!aufgedeckt);
      }}>{aufgedeckt ? 'Anderen Stapel ausprobieren' : 'Freie Karten aufdecken'}</button>
    </>}
  </div>;
}
