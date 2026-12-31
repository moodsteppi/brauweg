import { t } from '../i18n';
import { tf } from '../i18n/einsetzen';
import { spielartName, spielartText } from '../spielarten/SpielartKarten';
import { spielartBild } from '../spielarten/bilder';
import { Abschnitt, Chipwahl, Kachelwahl } from './Einstellungsteile';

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

const MODI: readonly { id: string; art: string | null; zeichen: string }[] = [
  // null: Klassisch — die Spielart kommt aus der Zeit-Reihe.
  { id: 'klassisch', art: null, zeichen: '♟️' },
  { id: 'nebel', art: 'nebel', zeichen: '🌫️' },
  { id: 'secretdame', art: 'secretdame', zeichen: '👸' },
  { id: 'spezial', art: 'spezial', zeichen: '✨' },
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
  // Dieselben Bausteine wie jedes andere Spiel im Regel-Blatt (Robin, 06.12.2026).
  return (
    <>
      <Abschnitt zeichen="♟️" titel={t('sg.modus')}>
        <Kachelwahl
          label={t('sg.schach.modus')}
          gewaehlt={MODI.find((m) => (m.art === null ? klassisch : art === m.art))?.id}
          onWahl={(id) => {
            const m = MODI.find((x) => x.id === id);
            if (m) onWahl(m.art ?? zeit);
          }}
          kacheln={MODI.map((m) => {
            const frei = verfuegbar.includes(m.art ?? zeit);
            return {
              id: m.id,
              name: m.art === null ? t('sg.schach.klassisch') : spielartName('brochess', m.art),
              zeichen: m.zeichen,
              gesperrt: !frei,
              unter: frei ? undefined : t('sg.bald'),
            };
          })}
        />
      </Abschnitt>
      {klassisch && (
        <Abschnitt zeichen="⏱️" titel={t('sg.schach.bedenkzeit')}>
          <Chipwahl
            label={t('sg.schach.bedenkzeit')}
            wert={zeit}
            werte={KLASSISCH.map((z) => ({ wert: z, name: spielartName('brochess', z), gesperrt: !verfuegbar.includes(z) }))}
            onWahl={onWahl}
          />
        </Abschnitt>
      )}
      <div className="sg-artvorschau" aria-live="polite">
        {bild && <img src={bild} alt="" />}
        <div>
          <strong>{klassisch ? tf('sg.schach.klassischZeit', { zeit: spielartName('brochess', zeit) }) : spielartName('brochess', aktuell)}</strong>
          <p>{spielartText('brochess', aktuell)}</p>
        </div>
      </div>
    </>
  );
}
