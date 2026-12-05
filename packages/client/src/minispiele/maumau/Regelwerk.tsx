import { t } from '../../i18n';
import { tf } from '../../i18n/einsetzen';
import type { MauMauRegeln } from './sicht';

/**
 * Das Regelwerk von Mau-Mau, aus dem Regelsatz des Tisches gebaut (Tom,
 * 05.12.2026: „oben die Möglichkeit, aufs Regelwerk zu klicken, … welche
 * Karte was macht, und einmal die Basic-Regeln“). Es steht hier einmal und
 * wird am Tisch und in der Spielwahl gezeigt — beide lesen denselben
 * Regelsatz, also sagt das Regelwerk nie etwas anderes als das Spiel.
 */
export function MauRegelwerk({ regeln }: { regeln: MauMauRegeln }): React.JSX.Element {
  const karten: string[] = [];
  if (regeln.siebenZiehen) {
    karten.push(t('maumau.regelwerk.sieben') + (regeln.siebenStapeln ? ` ${t('maumau.regelwerk.siebenStapeln')}` : ''));
  }
  if (regeln.achtAussetzen) {
    karten.push(t('maumau.regelwerk.acht') + (regeln.achtKontern ? ` ${t('maumau.regelwerk.achtKontern')}` : ''));
  }
  if (regeln.neunRichtung) karten.push(t('maumau.regelwerk.neun'));
  if (regeln.bubeWuenschen) {
    karten.push(
      `${t('maumau.regelwerk.bube')} ${t(regeln.bubeAufBube ? 'maumau.regelwerk.bubeAufBube' : 'maumau.regelwerk.bubeNichtAufBube')}`,
    );
  }
  if (regeln.assNochmal) karten.push(t('maumau.regelwerk.ass'));
  karten.push(t('maumau.regelwerk.normal'));
  return (
    <div className="mau-regelwerk">
      <h3>{t('maumau.regelwerk.basis')}</h3>
      <ul>
        <li>{tf('maumau.regelwerk.b1', { n: regeln.startKarten })}</li>
        <li>{t('maumau.regelwerk.b2')}</li>
        <li>{t(regeln.nachZiehenLegen ? 'maumau.regelwerk.b3n' : 'maumau.regelwerk.b3a')}</li>
        <li>{t('maumau.regelwerk.b4')}</li>
        <li>{t('maumau.regelwerk.b5')}</li>
        {regeln.bisPunkte > 0 && <li>{tf('maumau.regelwerk.b6', { n: regeln.bisPunkte })}</li>}
      </ul>
      <h3>{t('maumau.regelwerk.karten')}</h3>
      <ul>
        {karten.map((k) => (
          <li key={k}>{k}</li>
        ))}
      </ul>
      <h3>{t('maumau.regelwerk.mau')}</h3>
      <p>{t(regeln.mauPflicht ? 'maumau.regelwerk.mauPflicht' : 'maumau.regelwerk.mauAuto')}</p>
    </div>
  );
}

