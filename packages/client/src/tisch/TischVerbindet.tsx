import '../screens/spiel-einstieg.css';
import { t } from '../i18n';
import { Ladekreis } from '../Ladekreis';

export function TischVerbindet({ fehler, erneut, zurueck }: {
  fehler?: string | null;
  erneut: () => void;
  zurueck: () => void;
}) {
  return <main className="spe tisch-verbindet">
    <Ladekreis text={fehler || t('tisch.verbindung.aufbau')} />
    <div>
      {fehler && <button className="hb-kn" onClick={erneut}>{t('tisch.verbindung.neu')}</button>}
      <button className="hb-kn" onClick={zurueck}>{t('tisch.zurueck')}</button>
    </div>
  </main>;
}
