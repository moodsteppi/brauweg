/**
 * Kartenflächen.
 *
 * `CardFront` zeigt die Vorderseite im gewaehlten Blatt: beim Bildblatt das
 * Bild, beim Textblatt Farbe und Wert als Zeichen. Bei den Bildblaettern
 * traegt das Bild die Information, deshalb steht der Kartenname im alt-Text —
 * Vorlesegeraete und ein nicht geladenes Bild ergeben dieselbe Ausgabe wie das
 * Textblatt.
 *
 * `CardBack` ist die Rueckseite fuer fremde Haende: das Rueckenbild des Blatts,
 * oder ein gezeichnetes Muster, wo es keins gibt (Textblatt).
 */

import { useState } from 'react';

import { cardImage, deckBack, type Deck } from './decks';
import { cardLabel, cardName, isRed, rankLabel, suitSymbol } from './i18n';
import type { Card } from './protocol';

export function CardFront({
  card,
  deck,
}: {
  card: Card;
  deck: Deck;
}): React.JSX.Element {
  const src = cardImage(deck, card);
  // Nicht jedes Blatt bringt jede Karte mit: Die meisten Blaetter reichen nur
  // von Neun bis Ass (Doppelkopf), Skat braucht aber auch Sieben und Acht.
  // Fehlt die Datei, faellt die Karte auf die Textdarstellung zurueck, statt
  // ein kaputtes Bild zu zeigen (ein weisser Kasten sieht nach Fehler aus).
  // Gemerkt wird die ADRESSE des kaputten Bilds, nicht „kaputt ja/nein" samt
  // Effekt zum Zuruecksetzen: Der Effekt laeuft erst nach dem Zeichnen, und kam
  // der Bildfehler ihm zuvor, loeschte er ihn wieder — der weisse Kasten blieb.
  const [kaputt, setKaputt] = useState<string | null>(null);

  if (src && src !== kaputt) {
    return (
      <>
        <img
          className="pc-img"
          src={src}
          alt={cardName(card)}
          draggable={false}
          onError={() => setKaputt(src)}
        />
        {deck.eigeneEcke && <EckenChip card={card} />}
      </>
    );
  }
  // Ein Bildblatt ohne diese Karte (fast alle Blätter reichen nur von Neun bis
  // Ass): eine gezeichnete Zahlkarte im selben Format statt der schlichten
  // Textkarte. Die sah in einer Bildhand wie ein Fehler aus (Tom, 06.12.2026,
  // Schwimmen: „die 7 ist verbuggt“).
  if (deck.dir && /^[2-9]$|^10$|^T$/.test(card.rank) && ['C', 'S', 'H', 'D'].includes(card.suit)) {
    return <ZahlKarte card={card} />;
  }
  return <TextKarte card={card} />;
}

/** Augen einer Zahlkarte im üblichen Bild: Spalte links, rechts und in der Mitte (x, y in 0–100 × 0–145). */
const AUGEN: Readonly<Record<string, readonly (readonly [number, number])[]>> = {
  '7': [[32, 38], [68, 38], [50, 56], [32, 72], [68, 72], [32, 106], [68, 106]],
  '8': [[32, 38], [68, 38], [50, 56], [32, 72], [68, 72], [50, 89], [32, 106], [68, 106]],
  '9': [[32, 36], [68, 36], [32, 60], [68, 60], [50, 72], [32, 84], [68, 84], [32, 108], [68, 108]],
  '10': [[32, 36], [68, 36], [50, 48], [32, 60], [68, 60], [32, 84], [68, 84], [50, 96], [32, 108], [68, 108]],
};

function ZahlKarte({ card }: { card: Card }): React.JSX.Element {
  const rot = isRed(card);
  const zeichen = suitSymbol(card.suit);
  const wert = rankLabel(card.rank);
  const augen = AUGEN[card.rank === 'T' ? '10' : card.rank] ?? [];
  return (
    <span
      className={`pc-text pc-zahl${rot ? ' pc-red' : ''}${card.suit === 'C' ? ' pc-kreuz' : ''}`}
      aria-label={cardName(card)}
    >
      <svg viewBox="0 0 100 145" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
        <rect className="pc-zahl-papier" x="5" y="5" width="90" height="135" rx="7" />
        <g className="pc-text-tinte">
          <text x="14" y="26" textAnchor="middle" fontSize={wert.length > 1 ? 16 : 20} fontWeight="800">
            {wert}
          </text>
          <text x="14" y="42" textAnchor="middle" fontSize="16">
            {zeichen}
          </text>
          {augen.map(([x, y], i) => (
            <text key={i} x={x} y={y + 6} textAnchor="middle" fontSize="18" transform={y > 72 ? `rotate(180 ${x} ${y})` : undefined}>
              {zeichen}
            </text>
          ))}
          <g transform="rotate(180 50 72.5)">
            <text x="14" y="26" textAnchor="middle" fontSize={wert.length > 1 ? 16 : 20} fontWeight="800">
              {wert}
            </text>
            <text x="14" y="42" textAnchor="middle" fontSize="16">
              {zeichen}
            </text>
          </g>
        </g>
      </svg>
    </span>
  );
}

/**
 * Die gezeichnete Karte des Textblatts.
 *
 * Frueher stand hier eine Zeile Text in fester Schriftgroesse. Die war am
 * Rechner in Ordnung und im Hochformat unlesbar: Die Karte ist dort keine
 * 50 Pixel breit, die Schrift blieb aber bei 1,15rem stehen und lief entweder
 * ueber den Rand oder verschwand im Zusammenschieben der Hand.
 *
 * Jetzt ist es ein SVG mit fester `viewBox`. Damit skaliert alles exakt mit
 * der Kartengroesse mit — vom Kartenruecken-kleinen Stich bis zur
 * herangezoomten Handkarte — und die Schriftgroesse muss nirgends je
 * Tischplatz gerechnet werden.
 *
 * Der Index sitzt oben LINKS und nicht mittig: In der Hand liegen die Karten
 * uebereinander, sichtbar ist nur ein schmaler Streifen am linken Rand. Wert
 * und Farbe muessen in diesem Streifen stehen, sonst sieht man von acht der
 * zehn Karten nichts als Weiss. Das grosse Zeichen in der Mitte ist fuer die
 * Karten, die frei liegen: Stich, letzter Stich, Ouvert.
 */
function TextKarte({ card }: { card: { suit: string; rank: string } }): React.JSX.Element {
  // Zauberer und Narr haben weder Farbe noch Wert — sie sind, was sie sind.
  // Ihr Buchstabe steht deshalb allein und gross in der Mitte. Er kommt aus
  // dem Woerterbuch (`karte.kurz.*`), weil er der Anfang des Kartennamens ist
  // — auf Englisch heisst der Zauberer „Mage", ein Z waere dort ein Raetsel.
  if (card.suit === 'Z' || card.suit === 'N') {
    const z = card.suit === 'Z';
    return (
      <span className={`pc-text pc-text--sonder pc-text--${z ? 'z' : 'n'}`} aria-label={cardName(card)}>
        <svg viewBox="0 0 100 145" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
          <g className="pc-text-tinte">
            <text x="50" y="88" textAnchor="middle" fontSize="62" fontWeight="800">
              {cardLabel(card)}
            </text>
            {z && (
              <text x="50" y="122" textAnchor="middle" fontSize="26">
                ★
              </text>
            )}
          </g>
        </svg>
      </span>
    );
  }

  const rot = isRed(card);
  const zeichen = suitSymbol(card.suit);
  const wert = rankLabel(card.rank);
  // Die viewBox folgt --pc-ratio (1.452): 100 breit, 145 hoch.
  return (
    // Kreuz in Dunkelgrün (Tom, 06.12.2026: „Pik und Kreuz sind viel zu gleich“) —
    // wie beim Vierfarbenblatt, damit die beiden schwarzen Farben auf einen Blick
    // auseinanderzuhalten sind.
    <span className={`pc-text${rot ? ' pc-red' : ''}${card.suit === 'C' ? ' pc-kreuz' : ''}`} aria-label={cardName(card)}>
      <svg viewBox="0 0 100 145" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
        <g className="pc-text-tinte">
          {/* Index oben links: Wert ueber Farbzeichen, beides im sichtbaren
              Streifen. Die Zehn ist zweistellig und braucht eine kleinere
              Schrift — sonst schneidet der Kartenrand ihre Eins ab, und aus
              der Zehn wird eine Null. */}
          <text
            x="15"
            y="34"
            textAnchor="middle"
            fontSize={wert.length > 1 ? 24 : 30}
            fontWeight="800"
          >
            {wert}
          </text>
          <text x="15" y="62" textAnchor="middle" fontSize="28">
            {zeichen}
          </text>
          {/* Grosses Zeichen fuer frei liegende Karten — unten rechts, weit
              genug nach aussen, dass es NICHT in den sichtbaren Streifen der
              Nachbarkarte ragt. Sonst steht unter jedem Index noch ein halbes
              fremdes Zeichen, und die Reihe wird unruhiger als vorher. */}
          <text x="74" y="114" textAnchor="middle" fontSize="40" opacity="0.85">
            {zeichen}
          </text>
        </g>
      </svg>
    </span>
  );
}

/**
 * Gezeichnete Ecken-Anzeige (Wert + Farbe) fuer Bildblaetter, die sie nicht im
 * Bild tragen. Ein SVG, damit die Schrift mit jeder Kartengroesse mitskaliert,
 * ohne dass die Groesse je Tischplatz gerechnet werden muss. Der Pergament-Chip
 * ist opak: Beim Zauberwald verdeckt er das flache weisse Kaestchen im Bild,
 * auf spaeteren kaestchenfreien Karten liegt er einfach auf der Malerei.
 */
function EckenChip({ card }: { card: Card }): React.JSX.Element {
  const sonder = card.suit === 'Z' || card.suit === 'N';
  if (sonder) {
    const z = card.suit === 'Z';
    return (
      <span className={`pc-ecke pc-ecke--sonder${z ? ' pc-ecke--z' : ' pc-ecke--n'}`} aria-hidden="true">
        <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet">
          <text x="50" y={z ? '54' : '66'} textAnchor="middle" fontSize="60" fontWeight="800" className="pc-ecke-tinte">
            {cardLabel(card)}
          </text>
          {z && (
            <text x="50" y="90" textAnchor="middle" fontSize="30" className="pc-ecke-tinte">
              ★
            </text>
          )}
        </svg>
      </span>
    );
  }
  return (
    <span className={`pc-ecke${isRed(card) ? ' pc-ecke--rot' : ''}${card.suit === 'C' ? ' pc-ecke--kreuz' : ''}`} aria-hidden="true">
      <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet">
        <text x="50" y="48" textAnchor="middle" fontSize="46" fontWeight="800" className="pc-ecke-tinte">
          {rankLabel(card.rank)}
        </text>
        <text x="50" y="92" textAnchor="middle" fontSize="40" className="pc-ecke-tinte">
          {suitSymbol(card.suit)}
        </text>
      </svg>
    </span>
  );
}

export function CardBack({ deck }: { deck: Deck }): React.JSX.Element {
  const src = deckBack(deck);
  if (src) return <img className="pc-img" src={src} alt="" draggable={false} />;
  return <span className="pc-back" aria-hidden="true" />;
}
