/**
 * Brosiedler-Oberfläche: kurze Meldungen („Haus aufgestiegen“, „Piraten!“).
 *
 * Höchstens drei stehen gleichzeitig; eine neue schiebt die älteste hinaus.
 * Gute Nachrichten gehen nach 3,5 s, schlechte bleiben 6 s — die soll man
 * nicht verpassen, nur weil man gerade eine Straße zieht.
 *
 * Jede Meldung räumt ihren eigenen Zeitgeber, angelegt an ihrer Nummer
 * (CLAUDE.md: Effekte an Schlüssel, nicht an Objekte — ein Zeitgeber am
 * ganzen Feld würde bei jeder neuen Meldung alle anderen neu starten).
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import type { Ware } from '../kern';
import { AktionSymbol, WarenSymbol, type Aktion } from './symbole';
import type { Ton } from './texte';
import stil from './oberflaeche.module.css';

/**
 * Das Bild vor einer Meldung: ein gemaltes Aktions- oder Warensymbol. Bis zum
 * 29.11.2026 stand hier ein Emoji (🏴‍☠️ 💾 🔨 …) — die letzte Stelle, an der
 * neben dem gemalten Set noch eine zweite Bildfamilie auftauchte (Prüfer,
 * Mangel 8: „einzelne Symbole weichen im Stil noch ab“).
 */
export type MeldungsSymbol = { aktion: Aktion } | { ware: Ware };

export interface Meldung {
  nr: number;
  text: string;
  ton: Ton;
  symbol?: MeldungsSymbol;
}

const HOECHSTENS = 3;

export function useMeldungen(): { meldungen: Meldung[]; melde: (text: string, ton?: Ton, symbol?: MeldungsSymbol) => void; weg: (nr: number) => void } {
  const [meldungen, setMeldungen] = useState<Meldung[]>([]);
  const naechste = useRef(1);
  const melde = useCallback((text: string, ton: Ton = 'neutral', symbol?: MeldungsSymbol) => {
    const nr = naechste.current++;
    setMeldungen((alt) => {
      // Dieselbe Meldung zweimal hintereinander (zweimal „Fisch fehlt“) nur einmal zeigen.
      if (alt.some((m) => m.text === text)) return alt;
      return [...alt, { nr, text, ton, symbol }].slice(-HOECHSTENS);
    });
  }, []);
  const weg = useCallback((nr: number) => setMeldungen((alt) => alt.filter((m) => m.nr !== nr)), []);
  return { meldungen, melde, weg };
}

function EineMeldung({ m, weg }: { m: Meldung; weg: (nr: number) => void }): React.JSX.Element {
  useEffect(() => {
    const z = window.setTimeout(() => weg(m.nr), m.ton === 'schlecht' ? 6000 : 3500);
    return () => window.clearTimeout(z);
  }, [m.nr, m.ton, weg]);
  return (
    <li className={stil.meldung} data-ton={m.ton} onClick={() => weg(m.nr)}>
      {m.symbol && ('aktion' in m.symbol ? <AktionSymbol name={m.symbol.aktion} groesse={24} /> : <WarenSymbol ware={m.symbol.ware} groesse={24} nackt />)}
      <span>{m.text}</span>
    </li>
  );
}

export function Meldungen({ meldungen, weg }: { meldungen: Meldung[]; weg: (nr: number) => void }): React.JSX.Element {
  return (
    <ol className={stil.meldungen} aria-live="polite">
      {meldungen.map((m) => (
        <EineMeldung key={m.nr} m={m} weg={weg} />
      ))}
    </ol>
  );
}
