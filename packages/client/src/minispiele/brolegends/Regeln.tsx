/**
 * Die Regeln in sieben Sätzen — der Einstieg des Regelwerks (`Regelwerk.tsx`). Bis zum 19.12.2026 stand die Liste
 * in `Allein.tsx` unter einem Aufklappfeld; seit es das Regelwerk gibt, hat sie ihre eigene Datei, damit Allein
 * und Regelwerk sich nicht gegenseitig einbinden.
 */
import { t } from '../../i18n';
import { tf } from '../../i18n/einsetzen';
import { HOECHSTSTUFE, STUFEN_REIHE } from './elementstand';
import { KILL_ZIEL } from './kern/welt';
import { Zeichen } from './Zeichen';
import { useRechner } from './rechner';
import stil from './brolegends.module.css';

export function Regeln(): React.JSX.Element {
  const rechner = useRechner();
  return (
    <ul className={stil.regeln}>
      <li>
        <span>
          <Zeichen name="pokal" farbe="#ffe27a" />
        </span>
        <span>{tf('brolegends.regel.ziel', { n: KILL_ZIEL })}</span>
      </li>
      <li>
        <span>
          <Zeichen name="stick" farbe="#ffe27a" />
        </span>
        <span>
          {rechner
            ? t('brolegends.regel.laufenMaus')
            : t('brolegends.regel.laufenHand')}
        </span>
      </li>
      <li>
        <span>
          <Zeichen name="funken" farbe="#ffe27a" />
        </span>
        <span>{rechner ? t('brolegends.regel.zaubernMaus') : t('brolegends.regel.zaubernHand')}</span>
      </li>
      <li>
        <span>
          <Zeichen name="sanduhr" farbe="#ffe27a" />
        </span>
        <span>{t('brolegends.regel.ausholen')}</span>
      </li>
      <li>
        <span>
          <Zeichen name="hoch" farbe="#ffe27a" />
        </span>
        <span>{tf('brolegends.regel.stufen', { ab: STUFEN_REIHE[0]!, bis: HOECHSTSTUFE })}</span>
      </li>
      <li>
        <span>
          <Zeichen name="muenze" farbe="#ffe27a" />
        </span>
        <span>{t('brolegends.regel.haendler')}</span>
      </li>
      <li>
        <span>
          <Zeichen name="drache" farbe="#ffe27a" />
        </span>
        <span>{t('brolegends.regel.dschungel')}</span>
      </li>
    </ul>
  );
}
