import { t } from '../i18n';
import { tf } from '../i18n/einsetzen';
import { bannerFuer } from '../screens/StartNeu';
import { CupBoeller } from './CupBoeller';
import { CupStern } from './CupStern';
import type { CupSpielHeute } from './sicht';

/**
 * Eine Spielkarte im Cup, groß unter „Heute geboostet" und klein unter „Alle
 * Cup-Spiele": dieselben drei Böller, dieselben Worte.
 *
 * Voll heißt nicht gesperrt: Eine bessere Runde ersetzt die schwächste.
 * Deshalb bleibt die Karte ein Knopf mit derselben Zeile wie die anderen; Haken und
 * drei gezündete Böller sagen genug (Tom, 27.12.2026).
 */
export function CupSpielkarte({
  spiel,
  faktor,
  stand,
  jeSpiel,
  zeile = null,
  platz = null,
  von = 0,
  klein = false,
  onPick,
}: {
  spiel: string;
  faktor: number;
  /** Eigener Tagesstand; fehlt für Gäste und außerhalb der Cup-Tage. */
  stand?: CupSpielHeute;
  jeSpiel: number;
  /** Aufforderung ganz unten (nur Boost-Karten). */
  zeile?: string | null;
  /** Eigener Platz in diesem Spiel über den ganzen Cup (nur kleine Karten). */
  platz?: number | null;
  von?: number;
  klein?: boolean;
  onPick: (gameId: string) => void;
}): React.JSX.Element {
  const voll = stand !== undefined && stand.runden >= jeSpiel;
  return (
    <button
      type="button"
      className={`cup-boost${klein ? ' is-klein' : ''}${faktor >= 2 ? ' is-doppelt' : ''}${faktor > 1 ? '' : ' is-ohne'}${voll ? ' is-voll' : ''}`}
      onClick={() => onPick(spiel)}
    >
      <span className="cup-boost-bild">
        <img src={bannerFuer(spiel)} alt="" draggable={false} loading={klein ? 'lazy' : undefined} decoding="async" />
        {voll && (
          <svg className="cup-haken" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="11" fill="#74ebc0" stroke="#0b2c2f" strokeWidth="2" />
            <path d="M6.500 12.500l3.700 3.700 7.300-8" fill="none" stroke="#0b2c2f" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </span>
      {faktor > 1 && <CupStern faktor={faktor} />}
      <span className="cup-boost-name">{t(`game.${spiel}`)}</span>
      {platz !== null && <span className="cup-boost-platz">{tf('cup.spiele.platz', { platz, von })}</span>}
      {stand && <CupBoeller n={stand.runden} von={jeSpiel} />}
      {zeile && <span className="cup-boost-los">{zeile}</span>}
    </button>
  );
}
