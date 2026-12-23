import { t } from '../i18n';
import { tf } from '../i18n/einsetzen';
import type { SkatRoundView } from '../protocol';
import { mitFett } from '../screens/ClanTeile';
import './lernen.css';

/**
 * Der Tipp am Skat-Uebungstisch (Lektion „Dein erstes Spiel", Robin
 * 03.12.2026). Gegenstueck zu LernTipp.tsx beim Doppelkopf.
 *
 * Ein Satz zur Lage, nur aus der Sicht: Phase, wer am Zug ist, wer allein
 * spielt, wie viele Karten `legal` erlaubt. Beim Reizen nennt er den hoechsten
 * Wert aus der Reizhilfe des Servers (`reizHilfe`) — er rechnet keinen
 * Spielwert selbst aus (CLAUDE.md).
 */
export function SkatTipp({ round, meinSitz }: { round: SkatRoundView; meinSitz: number }): React.JSX.Element | null {
  const satz = skatTippText(round, meinSitz);
  if (!satz) return null;
  // Wie beim Doppelkopf: Beim Bedienen dunkelt lernen.css die nicht erlaubten
  // Handkarten ab — nur dann stimmt „Nur die hellen Karten".
  const bedienen =
    round.phase === 'stich' && round.isMyTurn && round.trick.length > 0 && round.legal.length < round.hand.length;
  return (
    <div className="ln-tipp" role="status" data-bedienen={bedienen ? '' : undefined}>
      <span className="ln-tipp-symbol" aria-hidden="true">
        ?
      </span>
      <span>{satz}</span>
    </div>
  );
}

/** Ein Satz zur Lage. Eigene Funktion, damit er sich ohne Tisch pruefen laesst. */
export function skatTippText(round: SkatRoundView, meinSitz: number): React.ReactNode {
  const dran = round.isMyTurn;
  const allein = round.declarer === meinSitz;
  switch (round.phase) {
    case 'reizen': {
      if (round.reiz.amZug !== meinSitz) return t('lernen.tipp.skat.andereReizen');
      const farben = round.reizHilfe.filter((z) => z.spiel !== 'null' && z.spiel !== 'grand');
      const bestes = farben.length > 0 ? Math.max(...farben.map((z) => z.maxWert)) : 0;
      return mitFett(tf('lernen.tipp.skat.reizen', { wert: bestes }), 'b');
    }
    case 'skat':
      return dran ? mitFett(t('lernen.tipp.skat.skat'), 'b') : null;
    case 'druecken':
      return dran ? mitFett(t('lernen.tipp.skat.druecken'), 'b') : null;
    case 'ansage':
      return dran ? mitFett(t('lernen.tipp.skat.ansage'), 'b') : null;
    case 'stich': {
      // Ramsch (alle haben gepasst): kein Alleinspieler, keine Partner.
      if (round.gameType?.kind === 'ramsch') return mitFett(t('lernen.tipp.skat.ramsch'), 'b');
      if (!dran) return allein ? t('lernen.tipp.skat.wartenAllein') : t('lernen.tipp.skat.wartenPartner');
      if (round.trick.length === 0) {
        return mitFett(allein ? t('lernen.tipp.skat.ausspielenAllein') : t('lernen.tipp.skat.ausspielenPartner'), 'b');
      }
      if (round.legal.length < round.hand.length) return mitFett(t('lernen.tipp.skat.bedienen'), 'b');
      return allein ? t('lernen.tipp.skat.freiAllein') : t('lernen.tipp.skat.freiPartner');
    }
    default:
      return null;
  }
}
