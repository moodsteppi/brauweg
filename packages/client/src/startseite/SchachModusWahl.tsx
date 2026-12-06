import { spielartName, spielartText } from '../spielarten/SpielartKarten';
import { spielartBild } from '../spielarten/bilder';

/**
 * Modusauswahl für BroChess im Einstellungsdialog der Lobby (Tom, 05.12.2026:
 * „bei Schach die Modis Secret Dame und Nebelschach mit rein wie die Special
 * Modi beim Poker"). Oben die Modi als Karten, darunter die Bedenkzeit als
 * Chips — die gibt es nur beim klassischen Schach; die Spezialmodi spielen
 * fest mit zehn Minuten (game-brochess/src/spielarten.ts).
 *
 * Eine Regel steht hier nicht: Jede Karte ist eine Spielart des Moduls, und
 * was der Server nicht anbietet, ist gesperrt.
 */

const KLASSISCH = ['schnell', 'fuenf', 'blitz', 'bullet'] as const;

const MODI: readonly { id: string; art: string | null }[] = [
  // null: Klassisch — die Spielart kommt aus der Zeit-Reihe.
  { id: 'klassisch', art: null },
  { id: 'nebel', art: 'nebel' },
  { id: 'secretdame', art: 'secretdame' },
  { id: 'spezial', art: 'spezial' },
];

const istKlassisch = (art: string | undefined): boolean => !art || (KLASSISCH as readonly string[]).includes(art);

export function SchachModusWahl({
  art,
  verfuegbar,
  onWahl,
}: {
  art: string | undefined;
  /** Kennungen, die der Server anbietet. */
  verfuegbar: readonly string[];
  onWahl: (art: string) => void;
}): React.JSX.Element {
  const klassisch = istKlassisch(art);
  const zeit = klassisch ? (art ?? 'schnell') : 'schnell';
  const aktuell = klassisch ? zeit : art!;
  const bild = spielartBild('brochess', aktuell);
  return (
    <div className="sg-poker sg-schach">
      <h3>Modus</h3>
      <div className="sg-poker-modi" role="radiogroup" aria-label="Schach-Modus">
        {MODI.map((m) => {
          const ziel = m.art ?? zeit;
          const an = m.art === null ? klassisch : art === m.art;
          const frei = verfuegbar.includes(ziel);
          return (
            <button
              key={m.id}
              type="button"
              role="radio"
              className="sg-poker-modus"
              aria-checked={an}
              data-an={an || undefined}
              data-bald={!frei || undefined}
              disabled={!frei}
              onClick={() => onWahl(ziel)}
            >
              <strong>{m.art === null ? 'Klassisch' : spielartName('brochess', m.art)}</strong>
              {!frei && <em>Bald</em>}
            </button>
          );
        })}
      </div>
      {klassisch && (
        <>
          <h3>Bedenkzeit</h3>
          <div className="sg-chips" role="radiogroup" aria-label="Bedenkzeit">
            {KLASSISCH.map((z) => (
              <button
                key={z}
                type="button"
                role="radio"
                aria-checked={z === zeit}
                data-an={z === zeit || undefined}
                disabled={!verfuegbar.includes(z)}
                onClick={() => onWahl(z)}
              >
                {spielartName('brochess', z)}
              </button>
            ))}
          </div>
        </>
      )}
      <div className="sg-artvorschau" aria-live="polite">
        {bild && <img src={bild} alt="" />}
        <div>
          <strong>{klassisch ? `Klassisch · ${spielartName('brochess', zeit)}` : spielartName('brochess', aktuell)}</strong>
          <p>{spielartText('brochess', aktuell)}</p>
        </div>
      </div>
    </div>
  );
}
