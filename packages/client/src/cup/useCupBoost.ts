import { useEffect, useState } from 'react';

import { api } from '../api';
import { berlinerTag } from './datum';
import { cupBoostHeute, cupReiterSichtbar, type CupStand } from './sicht';

/** Der Plan steht für den ganzen Tag fest; den Wechsel um Mitternacht fängt `TAGESWECHSEL_MS`. */
const TAKT_MS = 5 * 60_000;

/** So oft wird nur am Gerät nachgesehen, ob ein neuer Tag begonnen hat. */
const TAGESWECHSEL_MS = 60_000;

/**
 * Der heutige Cup-Boost des gewählten Spiels für die Lobby, 1 ohne. Er kommt
 * vom Server (`/api/cup`). Kennt der den Cup nicht (`me.cup`) oder antwortet er
 * nicht, bleibt es bei 1: Das Zeichen ist Zugabe, die Lobby hängt nicht daran.
 */
export function useCupBoost(spiel: string, mitCup: boolean): number {
  const [stand, setStand] = useState<CupStand | null>(null);
  useEffect(() => {
    if (!mitCup || !cupReiterSichtbar()) return;
    let lebt = true;
    // Gerätetag der letzten Antwort. Verglichen wird er nur mit dem Gerätetag von jetzt, nie mit
    // `stand.heute`: Ein Gerät mit falschem Datum (und jeder Probetag) wiche davon immer ab, sähe
    // den ganzen Cup über keinen Boost und lüde jede Minute.
    let geladenAm: string | null = null;
    // Antworten können sich überholen. Verworfen wird nur, was älter ist als eine schon ANGEKOMMENE Antwort: Ein
    // jüngerer Abruf, der bloß gestartet ist, kann noch scheitern. Nummern statt Tage, weil nach einer
    // zurückgestellten Geräteuhr sonst jede Antwort als alt gälte.
    let gestartet = 0;
    let angekommen = 0;
    const neuerTag = (): boolean => geladenAm !== null && berlinerTag() !== geladenAm;
    const hole = (): void => {
      // Der Boost von gestern verschwindet sofort, auch wenn der Abruf scheitert oder die Seite verborgen ist.
      if (neuerTag()) setStand(null);
      if (document.hidden) return;
      // Der Tag der Frage, nicht der Antwort: Die kann über Mitternacht unterwegs sein und noch gestern meinen.
      const tag = berlinerTag();
      const nummer = ++gestartet;
      void api
        .cup()
        .then((s) => {
          if (!lebt || nummer < angekommen) return;
          angekommen = nummer;
          geladenAm = tag;
          setStand(s);
        })
        .catch(() => undefined);
    };
    hole();
    const uhr = window.setInterval(hole, TAKT_MS);
    // Scheitert der Abruf, bleibt der alte Tag stehen, und die nächste Minute versucht es wieder.
    const tagesUhr = window.setInterval(() => {
      if (neuerTag()) hole();
    }, TAGESWECHSEL_MS);
    document.addEventListener('visibilitychange', hole);
    return () => {
      lebt = false;
      window.clearInterval(uhr);
      window.clearInterval(tagesUhr);
      document.removeEventListener('visibilitychange', hole);
    };
  }, [mitCup]);
  return cupBoostHeute(stand, spiel);
}
