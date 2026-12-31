import type { Spielart } from '../api';
import { t } from '../i18n';
import { spielartName, spielartText } from '../spielarten/SpielartKarten';
import { spielartBild } from '../spielarten/bilder';
import { Abschnitt, Chipwahl, Kachelwahl } from './Einstellungsteile';

/**
 * Streckenwahl fürs Kartrennen im Regel-Blatt der Lobby.
 *
 * - **Grand Prix:** die Cups (`cup-<name>`) als Wappen-Kacheln. Ist einer gewählt, stehen darunter seine
 *   Strecken als Bildreihe — wie bei Mario Kart (Robin, 07.12.2026: „die Menüauswahl … mit einem Cup-Bild …
 *   so vom Prinzip will ich das auch“).
 * - **Einzelrennen:** Zufall und die Strecken. Der Burghof bei Nacht ist für den Server eine eigene Strecke
 *   (`burgnacht`), hier aber keine eigene Kachel (Robin, 07.12.: „wenn man Burghof anklickt … so kleines Pop-up
 *   drunter … Tag oder Nacht“): Unter dem Burghof steht die Tageszeit — wie die Bedenkzeit beim Schach.
 *
 * Eine Regel steht hier nicht: Jede Kachel und jeder Chip ist eine Spielart des Moduls, und was der Server nicht
 * anbietet, fehlt. Welche Strecken ein Cup hat, liefert das Modul in der Spielart mit (`config.strecken`).
 */

/** Spielarten, die als Tageszeit unter einer anderen Kachel stehen: Nacht-Fassung → Tag-Fassung. */
const NACHT_VON: Readonly<Record<string, string>> = { burgnacht: 'burghof' };
const TAG_ZU_NACHT: Readonly<Record<string, string>> = { burghof: 'burgnacht' };

const ZEICHEN: Readonly<Record<string, string>> = { zufall: '🎲', burghof: '🏰', wolkeninsel: '☁️', piratenbucht: '🏴‍☠️', bergwerk: '⛏️', sofie: '🐄', weihnachtsmarkt: '🎄', eisberg: '🧊', goettingen: '🪿' };

export function KartStreckenWahl({
  art,
  arten,
  onWahl,
}: {
  art: string | undefined;
  /** Spielarten, die der Server anbietet, in seiner Reihenfolge. */
  arten: readonly Spielart[];
  onWahl: (art: string) => void;
}): React.JSX.Element {
  const verfuegbar = arten.map((a) => a.id);
  const aktuell = art ?? verfuegbar[0] ?? 'burghof';
  const istCup = aktuell.startsWith('cup-');
  // Die Kachel: bei der Nacht-Fassung die des Tages.
  const kachel = NACHT_VON[aktuell] ?? aktuell;
  const nachtArt = TAG_ZU_NACHT[kachel];
  const nacht = aktuell !== kachel;
  const cups = verfuegbar.filter((id) => id.startsWith('cup-'));
  const einzel = verfuegbar.filter((id) => !id.startsWith('cup-') && !NACHT_VON[id]);
  const bild = spielartBild('kart', aktuell);
  const cupStrecken = ((): readonly string[] => {
    const s = arten.find((a) => a.id === aktuell)?.config.strecken;
    return Array.isArray(s) ? s.filter((x): x is string => typeof x === 'string') : [];
  })();
  return (
    <>
      {cups.length > 0 && (
        <Abschnitt zeichen="🏆" titel={t('sg.kart.grandPrix')}>
          <Kachelwahl
            label={t('sg.kart.cup')}
            gewaehlt={istCup ? aktuell : undefined}
            onWahl={(id) => id !== aktuell && onWahl(id)}
            kacheln={cups.map((id) => ({ id, name: spielartName('kart', id), bild: spielartBild('kart', id), zeichen: id === 'cup-zufall' ? '🎲' : '🏆' }))}
          />
          {istCup && (
            // Spalten nach der Streckenzahl: Der Stern-Cup hat vorerst zwei, in vier festen Spalten klebten sie links.
            <div className="sg-cupstrecken" aria-label={t('sg.kart.streckenImCup')} style={{ '--anzahl': Math.max(1, cupStrecken.length) } as React.CSSProperties}>
              {/* Schlüssel mit Stelle: Der Zufallscup zeigt viermal „zufall“, gezogen wird erst am Tisch. */}
              {cupStrecken.map((s, i) => (
                <figure key={`${i}-${s}`}>
                  {spielartBild('kart', s) ? <img src={spielartBild('kart', s)!} alt="" /> : <span aria-hidden="true">{ZEICHEN[s] ?? '🏁'}</span>}
                  <figcaption>
                    {i + 1}. {spielartName('kart', s)}
                  </figcaption>
                </figure>
              ))}
            </div>
          )}
        </Abschnitt>
      )}
      <Abschnitt zeichen="🏁" titel={cups.length > 0 ? t('sg.kart.einzelrennen') : t('sg.kart.strecke')}>
        <Kachelwahl
          label={t('sg.kart.strecke')}
          gewaehlt={istCup ? undefined : kachel}
          onWahl={(id) => {
            // Wechselt man zwischen Strecken, bleibt es Tag; ein Klick auf die schon gewählte Kachel ändert nichts.
            if (id !== kachel || istCup) onWahl(id);
          }}
          kacheln={einzel.map((id) => ({ id, name: spielartName('kart', id), bild: spielartBild('kart', id), zeichen: ZEICHEN[id] ?? '🏁' }))}
        />
      </Abschnitt>
      {!istCup && nachtArt && verfuegbar.includes(nachtArt) && (
        <Abschnitt zeichen={nacht ? '🌙' : '☀️'} titel={t('sg.kart.tageszeit')}>
          <Chipwahl
            label={t('sg.kart.tageszeit')}
            wert={nacht ? 'nacht' : 'tag'}
            werte={[
              { wert: 'tag', name: t('sg.kart.tag') },
              { wert: 'nacht', name: t('sg.kart.nacht') },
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
