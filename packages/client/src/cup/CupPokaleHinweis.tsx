import { useEffect, useRef, useState } from 'react';

import { t, zahl } from '../i18n';
import { tf } from '../i18n/einsetzen';
import type { PartyMessage } from '../protocol';
import { CupPokal } from './CupPokal';

import './cup-pokale-hinweis.css';

/**
 * „+6 für heute" oder „Deine drei besten Runden in Skat bleiben" nach
 * Partie-Ende, solange der BroweGGames-Cup läuft.
 *
 * Gebaut wie der Sieges-Kisten-Hinweis (kisten/SiegesKistenHinweis.tsx): hört
 * global auf den Partie-Rundruf (useTable feuert `brauweg:cup-pokale`), damit
 * nicht jedes der Spiele ihn einzeln einbauen muss. Je Tisch nur einmal, weil
 * der Server die Schlussnachricht beim Wiederverbinden noch einmal schickt.
 * Sitzt eine Zeile unter dem Kisten-Hinweis — nach einem Sieg kommen beide.
 */
export function CupPokaleHinweis({ accountId }: { accountId: string }): React.JSX.Element | null {
  const [hinweis, setHinweis] = useState<{ pokale: number; boost: number; plus?: number; spiel: string } | null>(null);
  const gesehen = useRef(new Set<string>());

  useEffect(() => {
    const hoeren = (e: Event): void => {
      const party = (e as CustomEvent<PartyMessage>).detail;
      if (gesehen.current.has(party.tableId)) return;
      const sitz = party.seats.find((s) => s.accountId === accountId)?.seat;
      const eintrag = party.cupPokale?.find((k) => k.seat === sitz);
      if (sitz === undefined || !eintrag) return;
      gesehen.current.add(party.tableId);
      setHinweis({ pokale: eintrag.pokale, boost: eintrag.boost, plus: eintrag.plus, spiel: party.game });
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
  const boost = hinweis.boost > 1 ? tf('cup.ende.boost', { f: zahl(hinweis.boost) }) : null;
  // Ob die Runde zählt, sagt allein der Server (`plus`). Ohne das Feld (älterer
  // Server) bleibt es bei den gebuchten Pokalen.
  const { plus } = hinweis;
  const titel =
    plus === undefined
      ? tf('cup.ende.pokale', { n: zahl(hinweis.pokale) })
      : plus > 0
        ? tf('cup.ende.plus', { n: zahl(plus) })
        : tf('cup.ende.bleibt', { spiel: t(`game.${hinweis.spiel}`) });
  const unterzeile =
    plus === 0 ? tf('cup.ende.runde', { n: zahl(hinweis.pokale) }) : (boost ?? t('cup.ende.unterzeile'));
  return (
    <button type="button" className="cph" role="status" onClick={() => setHinweis(null)}>
      <CupPokal groesse={40} />
      <span className="cph-text">
        <strong>{titel}</strong>
        <small>{unterzeile}</small>
      </span>
    </button>
  );
}
