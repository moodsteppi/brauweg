/**
 * Die Regelzeile: Mit welchen Regeln spielt dieser Tisch?
 *
 * Bis zum 22.09.2026 sah das im Spiel niemand — nur der Tischoeffner hatte
 * die Regler vor Augen, und auch der nur im Bot-Zweig. Robins Entscheidung
 * (P6): Der Oeffner stellt ein, und JEDER sieht den Regelsatz, bevor er
 * beitritt bzw. bevor es losgeht. Also steht die Zeile an zwei Stellen: im
 * Wartesaal (Regelsatz von `/tables/:id/rules`, weil es noch keine Sicht
 * gibt) und im Spielkopf (Regelsatz aus der Sicht). Beide Male dieselbe
 * Komponente, damit die Woerter nicht auseinanderlaufen.
 *
 * Sie bildet keine Regel nach: Sie liest die Felder des Regelsatzes und benennt sie.
 */

import { createContext, useContext } from 'react';

import { aktiveSprache } from '../../i18n';
import { eskalationsHinweis, inhaltsChip, inhaltsHinweis, modusChip } from './modi';
import { haerteName, MINISPIEL_NAME, type PartyMinispiel, type PartyRegelsatz } from './sicht';
import { inApp } from '../../laufzeit';
import { tz } from './text';

export function Regelzeile({
  regeln,
  runden,
}: {
  regeln: PartyRegelsatz;
  /** Die Rundenzahl steht nicht im Regelsatz (sie ist Sache des Tisches). */
  runden?: number;
}): React.JSX.Element {
  const alle = Object.keys(MINISPIEL_NAME).length;
  const anzahl = regeln.minispiele.length;
  const spiele =
    anzahl >= alle
      ? tz('regelzeile.alle', { alle })
      : tz('regelzeile.teil', { anzahl, alle });
  const spieleTitel = regeln.minispiele.map((id) => MINISPIEL_NAME[id]).join(', ');
  /* Der Modus (seit 22.09.2026) steht vorn; das Turnier bekommt keinen Chip. */
  const modus = modusChip(regeln);
  const hinweis = eskalationsHinweis(regeln) ?? inhaltsHinweis(regeln);
  /* Die Inhaltsstufe (seit 27.09.2026): genau, gemischt, oder bei alten Tischen die Obergrenze. */
  const inhalte = inhaltsChip(regeln);
  /* In der Eskalation gilt nicht die eingestellte Haerte, sondern die der
     Runde — und vor der ersten Runde (Wartesaal) steht nur fest, dass sie steigt. */
  const haerte = regeln.modus === 'eskalation' ? (regeln.eskalation?.schluckFaktor ?? null) : regeln.schluckFaktor;
  return (
    <p className="pk-regelzeile" aria-label={tz('regelzeile.aria')}>
      {modus ? (
        <span className="pk-regelchip" data-pk-modus={regeln.modus}>
          {modus}
        </span>
      ) : null}
      {runden !== undefined ? <span className="pk-regelchip">{tz('regelzeile.runden', { n: runden })}</span> : null}
      <span className="pk-regelchip" title={spieleTitel}>
        {spiele}
      </span>
      <span className="pk-regelchip">
        {tz('regelzeile.haerte', { wert: haerte === null ? tz('regelzeile.steigt') : (haerteName(haerte) ?? haerte) })}
      </span>
      {inhalte && !inApp ? (
        <span className="pk-regelchip" data-pk-inhalte={regeln.inhaltsMischung ?? ''}>
          {inhalte}
        </span>
      ) : null}
      {/* In der App ist nichts davon wählbar, also steht es dort auch nicht. */}
      {inApp ? null : (
        <span className="pk-regelchip" data-alkoholfrei={regeln.trinkmodus ? undefined : ''}>
          {regeln.trinkmodus ? tz('regelzeile.trinkmodus') : tz('regelzeile.alkoholfrei')}
        </span>
      )}
      {hinweis ? <span className="pk-regelhinweis">{hinweis}</span> : null}
    </p>
  );
}

/**
 * Sagt Leuten, die nicht auf Deutsch spielen, dass Fragen und Regeln deutsch
 * sind. Der Server schickt sie so, und alle am Tisch sehen dieselben. Ohne den
 * Satz haelt man das fuer einen Fehler (wie `zeigeSprachhinweis` bei Browort).
 *
 * Er steht im Menue, im Wartesaal und in der ersten Runde: Wer von der
 * Startseite oder aus der Suche kommt, sieht weder Menue noch Wartesaal.
 * Nur Bus fahren kommt ohne Texte vom Server aus; der Koenigsbecher nicht,
 * dort bringt der Bube eine Regel-Karte. `null` heisst: die ganze Kiste.
 */
export function FragenHinweis({
  minispiele,
  className = 'spe-text',
}: {
  minispiele: readonly PartyMinispiel[] | null;
  className?: string;
}): React.JSX.Element | null {
  if (aktiveSprache() === 'de' || minispiele?.every((id) => id === 'busfahrer')) return null;
  return <p className={className}>{tz('menue.teileDeutsch')}</p>;
}

/**
 * Der Regelsatz fuer den Wartesaal, per Kontext statt als Prop.
 *
 * Der Grund ist die Baustelle vom 22.09.2026: Am Wartesaal-Block in
 * `screens/Partykiste.tsx` arbeitete gleichzeitig eine zweite Hand (Einladung).
 * Eine einzelne JSX-Zeile laesst sich zusammenfuehren, eine geaenderte
 * Signatur samt Aufrufer nicht — also bekommt die Lobby EINE Zeile
 * (`<LobbyRegelzeile />`), und der Bildschirm reicht den Regelsatz aussen
 * herum. `null` heisst "noch nicht geladen": Dann steht nichts da, keine
 * Vorgabe, die wie die Wahrheit aussaehe.
 */
export const RegelsatzKontext = createContext<{ regeln: PartyRegelsatz | null; runden: number } | null>(null);

export function LobbyRegelzeile(): React.JSX.Element | null {
  const stand = useContext(RegelsatzKontext);
  if (!stand || !stand.regeln) return null;
  return (
    <>
      <Regelzeile regeln={stand.regeln} runden={stand.runden} />
      <FragenHinweis minispiele={stand.regeln.minispiele} />
    </>
  );
}
