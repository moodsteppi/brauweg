import { useEffect, useRef, useState } from 'react';

import { t, zahl } from '../i18n';
import { tf } from '../i18n/einsetzen';
import type { PartyMessage } from '../protocol';
import { CupPokal } from './CupPokal';

import './cup-pokale-hinweis.css';

/**
 * „+38 Cup-Pokale" nach Partie-Ende, solange der BroweGGames-Cup läuft.
 *
 * Gebaut wie der Sieges-Kisten-Hinweis (kisten/SiegesKistenHinweis.tsx): hört
 * global auf den Partie-Rundruf (useTable feuert `brauweg:cup-pokale`), damit
 * nicht jedes der Spiele ihn einzeln einbauen muss. Je Tisch nur einmal, weil
 * der Server die Schlussnachricht beim Wiederverbinden noch einmal schickt.
 * Sitzt eine Zeile unter dem Kisten-Hinweis — nach einem Sieg kommen beide.
 */
export function CupPokaleHinweis({ accountId }: { accountId: string }): React.JSX.Element | null {
  const [hinweis, setHinweis] = useState<{ pokale: number; boost: number } | null>(null);
  const gesehen = useRef(new Set<string>());

  useEffect(() => {
    const hoeren = (e: Event): void => {
      const party = (e as CustomEvent<PartyMessage>).detail;
      if (gesehen.current.has(party.tableId)) return;
      const sitz = party.seats.find((s) => s.accountId === accountId)?.seat;
      const eintrag = party.cupPokale?.find((k) => k.seat === sitz);
      if (sitz === undefined || !eintrag) return;
      gesehen.current.add(party.tableId);
      setHinweis({ pokale: eintrag.pokale, boost: eintrag.boost });
    };
    window.addEventListener('brauweg:cup-pokale', hoeren);
    return () => window.removeEventListener('brauweg:cup-pokale', hoeren);
  }, [accountId]);

  useEffect(() => {
    if (!hinweis) return;
    const zeit = window.setTimeout(() => setHinweis(null), 6000);
    return () => window.clearTimeout(zeit);
  }, [hinweis]);

  if (!hinweis) return null;
  return (
    <button type="button" className="cph" role="status" onClick={() => setHinweis(null)}>
      <CupPokal groesse={40} />
      <span className="cph-text">
        <strong>{tf('cup.ende.pokale', { n: zahl(hinweis.pokale) })}</strong>
        <small>{hinweis.boost > 1 ? tf('cup.ende.boost', { f: zahl(hinweis.boost) }) : t('cup.ende.unterzeile')}</small>
      </span>
    </button>
  );
}
