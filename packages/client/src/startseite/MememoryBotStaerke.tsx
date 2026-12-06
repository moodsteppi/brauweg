/**
 * Bot-Staerke fuer Mememory im Zahnrad der Startseite (seit dem 06.12.2026).
 *
 * Eigene Datei und nicht in StartGruppe.tsx: Dort arbeiten mehrere Sitzungen
 * gleichzeitig, und so bleibt der Eingriff dort eine Zeile.
 *
 * Gewaehlt wird in die `config` als `botStufe` (game-mememory, regeln.ts):
 * Die Startseite weiss beim Einstellen noch nicht, auf welchen Plaetzen
 * spaeter Bots sitzen, eine Liste je Sitz ginge also nicht. Ohne Wahl steht
 * „Schwer" da — genau das, was das Modul ohne `botStufe` ohnehin nimmt
 * (`stufeAusBotLevel`). Die Anzeige erfindet also keine eigene Vorgabe.
 *
 * Bewusst ohne Erklaersatz unter den Chips: Die vier Namen sagen genug, und
 * am Startbildschirm soll nichts erklaert werden.
 */

import { t } from '../i18n';
import { STUFEN, type Stufe } from '../minispiele/mememory/Stufenregler';
import { Abschnitt, Chipwahl } from './Einstellungsteile';

const VORGABE: Stufe = 'schwer';

/** Dieselben Bausteine wie jede andere Einstellung im Regel-Blatt (Einstellungsteile.tsx). */
export function MememoryBotStaerke({
  config,
  onConfig,
}: {
  config: Record<string, unknown>;
  onConfig: (neu: Record<string, unknown>) => void;
}): React.JSX.Element {
  const jetzt = (STUFEN as readonly unknown[]).includes(config.botStufe) ? (config.botStufe as Stufe) : VORGABE;
  const titel = t('mememory.warten.botStaerke');
  return (
    <Abschnitt zeichen="🤖" titel={titel}>
      <Chipwahl
        label={titel}
        werte={STUFEN.map((stufe) => ({ wert: stufe, name: t(`mememory.stufe.${stufe}`) }))}
        wert={jetzt}
        onWahl={(stufe) => onConfig({ ...config, botStufe: stufe })}
      />
    </Abschnitt>
  );
}
