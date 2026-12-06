/**
 * Der Mau-Mau-Bot.
 *
 * Er sieht nur die Sicht (`MauMauSicht`), also genau das, was ein Mensch am
 * Tisch sieht. Mau-Mau hat wenig Tiefe; eine Suche lohnt nicht. Die Stufen
 * unterscheiden sich darum in der Faustregel:
 *
 * - „anfaenger“ legt irgendeine passende Karte (Zufall aus der Sicht).
 * - Ab „standard“ hält er Buben bis zuletzt zurück, legt bevorzugt die Farbe,
 *   von der er am meisten hat, wünscht sich die stärkste eigene Farbe und
 *   kontert eine Sieben, wenn er kann.
 * - Ab „experte“ setzt er Sieben und Acht gezielt, wenn die nächste Person
 *   nur noch wenige Karten hat, und wirft teure Karten früh ab.
 */

import { type BotLevel, keimAus, zufallAusKeim } from '@brauweg/game-api';

import { type Farbe, FARBEN, type Karte, strafwert } from './karten.js';
import type { Aktion } from './partie.js';
import type { MauMauSicht } from './sicht.js';

function lieblingsfarbe(hand: readonly Karte[], ohne?: number): Farbe {
  const zaehl = FARBEN.map((f) => hand.filter((k) => k.suit === f && k.rank !== 'J' && k.id !== ohne).length);
  return FARBEN[zaehl.indexOf(Math.max(...zaehl))]!;
}

/**
 * Die Aktion für eine Karte, genau so geformt wie in `legalActions`: Wunsch
 * nur bei einem wünschenden Buben, „Mau“ nur, wenn es fällig ist — der Bot
 * vergisst es nie.
 */
function lege(k: Karte, sicht: MauMauSicht): Aktion {
  const grund: Aktion =
    k.rank === 'J' && sicht.regeln.bubeWuenschen
      ? { type: 'karte', karte: k.id, wunsch: lieblingsfarbe(sicht.hand, k.id) }
      : { type: 'karte', karte: k.id };
  return sicht.mauFaellig ? ({ ...grund, mau: true } as Aktion) : grund;
}

export function botZug(sicht: MauMauSicht, stufe: BotLevel): Aktion {
  if (sicht.pause) return { type: 'weiter' };
  const hand = sicht.hand;
  const legbar = hand.filter((k) => sicht.legal.includes(k.id));
  const ausweg: Aktion = sicht.kannAussetzen ? { type: 'aussetzen' } : sicht.kannPassen ? { type: 'passen' } : { type: 'ziehen' };
  if (legbar.length === 0) return ausweg;

  if (stufe === 'anfaenger') {
    const rng = zufallAusKeim(keimAus(sicht.runde, sicht.stapel, ...sicht.hand.map((k) => k.id), sicht.oben?.id ?? -1));
    const k = legbar[Math.floor(rng() * legbar.length)]!;
    return lege(k, sicht);
  }

  // Gegen eine Sieben oder Acht: kontern, sonst ziehen bzw. aussetzen (legbar enthält dann nur diese).
  if (sicht.ziehen > 0 || sicht.aussetzen) return lege(legbar[0]!, sicht);

  const ich = sicht.ich ?? 0;
  const naechste = sicht.anzahl[(ich + 1) % sicht.sitze] ?? 5;
  const zaehl = (f: Farbe): number => hand.filter((k) => k.suit === f).length;

  const bewertet = legbar.map((k) => {
    let wert = zaehl(k.suit) * 2;
    if (k.rank === 'J') wert -= 30; // Buben retten später jede Lage.
    if (stufe === 'experte' || stufe === 'genie') {
      if ((k.rank === '7' || k.rank === '8') && naechste <= 2) wert += 25;
      wert += strafwert(k) / 4; // Teure Karten zuerst los.
    }
    // Die letzte Karte vor dem Ausgehen: lieber keinen Buben festhalten,
    // wenn sonst nichts mehr passt.
    if (hand.length === 1) wert += 100;
    return { k, wert };
  });
  bewertet.sort((a, b) => b.wert - a.wert || a.k.id - b.k.id);
  return lege(bewertet[0]!.k, sicht);
}
