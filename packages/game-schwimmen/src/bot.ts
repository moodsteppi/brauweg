/**
 * Der Schwimmen-Bot, dieselbe Faustregel wie der Bot am einzelnen Gerät
 * (client/src/minispiele/schwimmen/spiel.ts, `botZug`): den Tausch nehmen,
 * der die Hand am meisten verbessert, mit 31 sofort, ab 27 klopfen. Er sieht
 * nur die Sicht — eigene Hand und Mitte, beides offen.
 *
 * Die Stufe ändert die Klopfgrenze: „anfaenger“ klopft erst spät und
 * übersieht Verbesserungen um einen Punkt, „experte“ klopft früher.
 */

import type { BotLevel } from '@brauweg/game-api';

import { type Aktion, type AssRegel, punkte } from './partie.js';
import type { SchwimmenSicht } from './sicht.js';

const KLOPFEN: Readonly<Record<BotLevel, number>> = { anfaenger: 29, standard: 27, experte: 26, genie: 26 };

export function botZug(sicht: SchwimmenSicht, stufe: BotLevel): Aktion {
  if (sicht.phase === 'wertung' || sicht.phase === 'ende') return { type: 'weiter' };
  const asse: AssRegel = sicht.regeln.asse;
  const hand = sicht.hand.map((k) => k.id);
  const mitte = sicht.mitte.map((k) => k.id);
  const wert = (karten: number[]): number => punkte(karten, asse);
  // Die zweite Hand ist verdeckt: behalten, wenn die erste brauchbar ist, sonst blind tauschen.
  if (sicht.phase === 'geberwahl') return { type: 'geberwahl', zweite: wert(hand) < (stufe === 'anfaenger' ? 15 : 20) };

  let bester = wert(hand) + (stufe === 'anfaenger' ? 1 : 0);
  let zug: Aktion = { type: 'passen' };
  const pruefe = (karten: number[], kandidat: Aktion): void => {
    const w = wert(karten);
    if (w > bester) {
      bester = w;
      zug = kandidat;
    }
  };
  pruefe(mitte, { type: 'alle' });
  hand.forEach((_, eigen) =>
    mitte.forEach((k, m) => pruefe(hand.map((alt, i) => (i === eigen ? k : alt)), { type: 'tausch', eigen, mitte: m })),
  );
  // Nur ein echter Zug zu 31 beendet sofort — der Anfänger-Aufschlag zählt dabei nicht.
  if (bester >= 31 && (zug as Aktion).type !== 'passen') return zug;
  if (sicht.kannKlopfen && wert(hand) >= KLOPFEN[stufe]) return { type: 'klopfen' };
  // Ein eingefahrener Tisch mit schwachen Händen deckt nach ein paar Runden auf.
  if (sicht.kannKlopfen && ((zug as Aktion).type === 'passen' && sicht.letzterZug?.art === 'frisch' || sicht.zuege > sicht.sitze * 5)) {
    return { type: 'klopfen' };
  }
  return zug;
}
