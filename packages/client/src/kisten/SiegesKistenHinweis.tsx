import { useEffect, useRef, useState } from 'react';

import type { KistenArt } from '../api';
import { tf } from '../i18n/einsetzen';
import { t } from '../i18n';
import type { PartyMessage } from '../protocol';
import { kistenBild, kistenName, kistenNeu } from './kisten';

import './sieges-kisten-hinweis.css';

/**
 * „Holzkiste gewonnen! Sie wartet im Regal." — bzw. „Regal voll".
 *
 * Hört auf den Partie-Rundruf (useTable feuert `brauweg:siegeskisten`), sucht
 * den eigenen Sitz über die Konto-Kennung und zeigt die Kiste ein paar
 * Sekunden über allem. Ein volles Regal verschluckt den Sieg nicht stumm
 * (Artefakt: „Ist das Regal voll, bringt ein Sieg keine Kiste, und das wird
 * angezeigt"). Je Tisch nur einmal: Der Server schickt die Partie-Nachricht
 * nach dem Ende auch beim Wiederverbinden noch einmal.
 */
export function SiegesKistenHinweis({ accountId }: { accountId: string }): React.JSX.Element | null {
  const [hinweis, setHinweis] = useState<{ art?: KistenArt; voll: boolean } | null>(null);
  const gesehen = useRef(new Set<string>());

  useEffect(() => {
    const hoeren = (e: Event): void => {
      const party = (e as CustomEvent<PartyMessage>).detail;
      if (!kistenNeu() || gesehen.current.has(party.tableId)) return;
      const sitz = party.seats.find((s) => s.accountId === accountId)?.seat;
      const eintrag = party.kisten?.find((k) => k.seat === sitz);
      if (sitz === undefined || !eintrag) return;
      gesehen.current.add(party.tableId);
      setHinweis({ art: eintrag.art as KistenArt | undefined, voll: eintrag.voll === true });
      // Das Regal auf der Startseite holt sich den neuen Stand.
      window.dispatchEvent(new Event('brauweg:kisten'));
    };
    window.addEventListener('brauweg:siegeskisten', hoeren);
    return () => window.removeEventListener('brauweg:siegeskisten', hoeren);
  }, [accountId]);

  useEffect(() => {
    if (!hinweis) return;
    const zeit = window.setTimeout(() => setHinweis(null), 5000);
    return () => window.clearTimeout(zeit);
  }, [hinweis]);

  if (!hinweis) return null;
  return (
    <button type="button" className="skh" role="status" data-voll={hinweis.voll || undefined} onClick={() => setHinweis(null)}>
      {hinweis.art && !hinweis.voll && <img src={kistenBild(hinweis.art)} alt="" />}
      <span>
        {hinweis.voll || !hinweis.art ? t('kisten.sieg.voll') : tf('kisten.sieg.kiste', { kiste: kistenName(hinweis.art) })}
      </span>
    </button>
  );
}
