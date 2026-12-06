/**
 * „Kenn ich nicht" bei Wer bin ich (seit dem 06.12.2026, Robins Entscheidung)
 * — in eigener Datei, damit die parallel neu gestaltete Tischansicht ihn nur
 * einhaengen muss. Das Finale zeigt seit dem Zusammenfuehren allein das
 * Kopfband (TischNeu.tsx); ein zweiter Hinweis darunter sagte dasselbe noch
 * einmal.
 *
 * Der Knopf steht an einem fremden Namen genau dann, wenn die Sicht den Sitz
 * in `tauschbar` nennt. Ob noch getauscht werden darf (hoechstens dreimal,
 * nicht nach dem Erraten, nie der eigene), rechnet das Modul — hier nicht.
 * Der Tausch selbst ist eine Aktion (`kennIchNicht`); auf staging meldet der
 * Bildschirm den Namen zusaetzlich still als „unbekannt" (`melde`), damit
 * Robin sieht, welche Namen am Tisch keiner kennt.
 */

import type { PartyAktion, PartykisteSicht, WerBinIchSicht } from './sicht';
import { tz } from './text';
import './neue-spiele.css';

export function KennIchNichtKnopf({
  sicht,
  sitz,
  wer,
  sende,
  melde,
}: {
  sicht: PartykisteSicht;
  sitz: number;
  /** Der Spielername des Sitzes — fuer die Beschriftung beim Vorlesen. */
  wer: string;
  sende: (aktion: PartyAktion) => void;
  /** Nur auf staging gesetzt: meldet den Namen still als unbekannt. */
  melde?: (name: string) => void;
}): React.JSX.Element | null {
  const daten = sicht.daten as WerBinIchSicht;
  /* `?? []`: Ein Server von vor dem 06.12.2026 schickt das Feld nicht. */
  if (!(daten.tauschbar ?? []).includes(sitz)) return null;
  const name = daten.namen[sitz];
  return (
    <button
      type="button"
      className="pk-kenn-ich-nicht"
      data-pk-kennichnicht={sitz}
      aria-label={tz('werbinich.kennIchNichtFuer', { name: wer })}
      onClick={() => {
        if (name && melde) melde(name);
        sende({ art: 'kennIchNicht', sitz });
      }}
    >
      {tz('werbinich.kennIchNicht')}
    </button>
  );
}
