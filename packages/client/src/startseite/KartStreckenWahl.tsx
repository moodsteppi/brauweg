import { spielartName, spielartText } from '../spielarten/SpielartKarten';
import { spielartBild } from '../spielarten/bilder';
import { Abschnitt, Chipwahl, Kachelwahl } from './Einstellungsteile';

/**
 * Streckenwahl fürs Kartrennen im Regel-Blatt der Lobby. Der Burghof bei Nacht ist für den Server eine eigene
 * Strecke (`burgnacht`), hier aber keine eigene Kachel: Robin, 07.12.2026: „wenn man Burghof anklickt … so
 * kleines Pop-up drunter … Tag oder Nacht“. Wer den Burghof wählt, bekommt darunter die Tageszeit — wie die
 * Bedenkzeit unter „Klassisch“ beim Schach (SchachModusWahl).
 *
 * Eine Regel steht hier nicht: Jede Kachel und jeder Chip ist eine Spielart des Moduls, und was der Server
 * nicht anbietet, ist gesperrt.
 */

/** Spielarten, die als Tageszeit unter einer anderen Kachel stehen: Nacht-Fassung → Tag-Fassung. */
const NACHT_VON: Readonly<Record<string, string>> = { burgnacht: 'burghof' };
const TAG_ZU_NACHT: Readonly<Record<string, string>> = { burghof: 'burgnacht' };

const ZEICHEN: Readonly<Record<string, string>> = { zufall: '🎲', burghof: '🏰', wolkeninsel: '☁️', piratenbucht: '🏴‍☠️', bergwerk: '⛏️' };

export function KartStreckenWahl({
  art,
  verfuegbar,
  onWahl,
}: {
  art: string | undefined;
  /** Kennungen, die der Server anbietet, in seiner Reihenfolge. */
  verfuegbar: readonly string[];
  onWahl: (art: string) => void;
}): React.JSX.Element {
  const aktuell = art ?? verfuegbar[0] ?? 'burghof';
  // Die Kachel: bei der Nacht-Fassung die des Tages.
  const kachel = NACHT_VON[aktuell] ?? aktuell;
  const nachtArt = TAG_ZU_NACHT[kachel];
  const nacht = aktuell !== kachel;
  const bild = spielartBild('kart', aktuell);
  return (
    <>
      <Abschnitt zeichen="🏁" titel="Strecke">
        <Kachelwahl
          label="Strecke"
          gewaehlt={kachel}
          onWahl={(id) => {
            // Wechselt man zwischen Strecken, bleibt es Tag; ein Klick auf die schon gewählte Kachel ändert nichts.
            if (id !== kachel) onWahl(id);
          }}
          kacheln={verfuegbar
            .filter((id) => !NACHT_VON[id])
            .map((id) => ({ id, name: spielartName('kart', id), bild: spielartBild('kart', id), zeichen: ZEICHEN[id] ?? '🏁' }))}
        />
      </Abschnitt>
      {nachtArt && verfuegbar.includes(nachtArt) && (
        <Abschnitt zeichen={nacht ? '🌙' : '☀️'} titel="Tageszeit">
          <Chipwahl
            label="Tageszeit"
            wert={nacht ? 'nacht' : 'tag'}
            werte={[
              { wert: 'tag', name: '☀️ Tag' },
              { wert: 'nacht', name: '🌙 Nacht' },
            ]}
            onWahl={(w) => onWahl(w === 'nacht' ? nachtArt : kachel)}
          />
        </Abschnitt>
      )}
      <div className="sg-artvorschau" aria-live="polite">
        {bild && <img src={bild} alt="" />}
        <div>
          <p>{spielartText('kart', aktuell)}</p>
        </div>
      </div>
    </>
  );
}
