/**
 * Themen fuer „Wer bin ich" — Chips im Menue (seit dem 06.12.2026, Robins
 * Entscheidung).
 *
 * Nur sichtbar, wenn das Modul die Themen kennt UND „Wer bin ich" mitspielt
 * (`themenSichtbar` in wahl.ts). Ohne Auswahl gelten alle; der erste Tipp
 * waehlt genau ein Thema (`themaUmschalten`). Gemerkt wird ueber dieselbe
 * Wahl wie Minispiele und Pakete (localStorage, `merkeWahl`). Reicht ein
 * Thema nicht fuer den Abend, mischt das Modul weich nach — das sagt der
 * Hinweis darunter, gerechnet wird es hier nicht.
 */

import { WER_BIN_ICH_THEMEN } from './sicht';
import { tz } from './text';
import { themaUmschalten, themenSichtbar, wirksameMinispiele, wirksameThemen, type PartyWahl } from './wahl';
import './neue-spiele.css';

export function ThemenChips({
  vorgabe,
  wahl,
  onWahl,
  hinweisKlasse = 'pk-aw-hinweis',
}: {
  vorgabe: Record<string, unknown> | null;
  wahl: PartyWahl;
  onWahl: (neu: PartyWahl) => void;
  /** Das alte und das neue Hub setzen ihre Hinweise verschieden. */
  hinweisKlasse?: string;
}): React.JSX.Element | null {
  if (!themenSichtbar(vorgabe, wirksameMinispiele(vorgabe, wahl))) return null;
  const gewaehlt = wirksameThemen(wahl);
  return (
    <div className="pk-aw-block pk-themen" data-pk-themen="">
      <h3 className="pk-aw-titel">{tz('auswahl.werBinIchThemen')}</h3>
      <div className="pk-themen-chips" role="group" aria-label={tz('auswahl.werBinIchThemen')}>
        <button
          type="button"
          className="pk-thema-chip"
          aria-pressed={gewaehlt === null}
          data-pk-thema="alle"
          onClick={() => onWahl({ ...wahl, werBinIchThemen: null })}
        >
          {tz('auswahl.themenAlle')}
        </button>
        {WER_BIN_ICH_THEMEN.map((thema) => (
          <button
            key={thema}
            type="button"
            className="pk-thema-chip"
            aria-pressed={gewaehlt !== null && gewaehlt.includes(thema)}
            data-pk-thema={thema}
            onClick={() => onWahl({ ...wahl, werBinIchThemen: themaUmschalten(wahl, thema) })}
          >
            {tz(`thema.${thema}`)}
          </button>
        ))}
      </div>
      <p className={hinweisKlasse}>{tz('auswahl.themenWeich')}</p>
    </div>
  );
}
