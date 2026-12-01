import { useCallback, useEffect, useState } from 'react';
import { api, ApiError } from '../api';
import { t } from '../i18n';
import { Schliessen } from '../screens/HbBlatt';
import { Moduswahl } from './Moduswahl';
import type { QuadorleAnsicht } from './sicht';
import { Raster, Tastatur, useWortEingabe } from './Spielfeld';
import { tz, zeigeSprachhinweis } from './text';

export function Quadorle({ onClose, onKlassisch }: { onClose: () => void; onKlassisch: () => void }) {
  const [runde, setRunde] = useState<QuadorleAnsicht | null>(null);
  const [fehler, setFehler] = useState('');
  const [auswahl, setAuswahl] = useState(0);
  const laden = useCallback(async () => {
    setFehler('');
    try { setRunde(await api.quadorle()); }
    catch (err) { setFehler(t(err instanceof ApiError ? err.messageKey : 'browort.ui.keineVerbindung')); }
  }, []);
  useEffect(() => { void laden(); }, [laden]);
  const schicke = async (wort: string) => {
    if (!runde) throw new Error('Runde fehlt');
    try { return await api.quadorleVersuch(wort, runde.tag, runde.versuche.length); }
    catch (err) {
      if (err instanceof ApiError && err.status === 409) await laden();
      throw err;
    }
  };
  const spiel = useWortEingabe({ runde, schicke, onNeu: setRunde, aktiv: !!runde && !runde.fertig });
  const offen = runde?.felder.findIndex(feld => !feld.geloest) ?? -1;
  const fokus = runde?.felder[auswahl]?.geloest && offen >= 0 ? offen : auswahl;
  return <div className="hb-voll bw bw-tageswort bw-quadorle" role="dialog" aria-modal="true" aria-label="Quadorle">
    <header className="hb-voll-kopf">
      <Schliessen onClick={onClose} />
      <div className="hb-voll-titel"><h1>Quadorle</h1><span>{t('browort.ui.vierWoerter')}{zeigeSprachhinweis() && <> · {t('browort.ui.deutschesWortspiel')}</>}</span></div>
    </header>
    <Moduswahl quadorle wechseln={onKlassisch} gesperrt={spiel.laeuft} />
    {!runde ? <div className="bw-mitte">{fehler
      ? <p role="alert">{fehler} <button type="button" onClick={laden}>{t('browort.ui.nochmal')}</button></p>
      : t('browort.ui.einenMoment')}</div> : <>
      <div className="bw-quad-stand" role="status">
        <strong>{tz('browort.ui.vierStand', { n: runde.felder.filter(f => f.geloest).length })}</strong>
        <span>{tz('browort.ui.versucheStand', { n: runde.versuche.length, max: runde.maxVersuche })}</span>
      </div>
      <div className="bw-quad-rolle">
        <div className="bw-quad-felder">{runde.felder.map((feld, i) => <section key={i} aria-label={tz('browort.ui.wortNr', { n: i + 1 })}>
          <div className="bw-quad-kopf">
            <button type="button" disabled={feld.geloest || runde.fertig} aria-pressed={fokus === i && !runde.fertig}
              onClick={() => setAuswahl(i)}>{tz('browort.ui.wortNr', { n: i + 1 })}</button>
            {feld.loesung && <strong>{feld.geloest ? '✓ ' : ''}{feld.loesung}</strong>}
          </div>
          <Raster versuche={feld.versuche} eingabe={feld.geloest || runde.fertig ? '' : spiel.eingabe}
            max={runde.maxVersuche} wackelt={!feld.geloest && spiel.wackelt} aufdecken={spiel.aufdecken} />
        </section>)}</div>
      </div>
      {runde.fertig ? <div className="bw-quad-abschluss" role="status">
        <strong>{t(runde.geloest ? 'browort.ui.alleVier' : 'browort.ui.rundeVorbei')}</strong> {t('browort.ui.morgen')}
      </div> : <>
        <p className="bw-quad-hilfe" role={spiel.meldung ? 'alert' : undefined}>
          {spiel.meldung || tz('browort.ui.tastaturFeld', { n: fokus + 1 })}
        </p>
        <Tastatur versuche={runde.felder[fokus]!.versuche} gesperrt={spiel.laeuft} onTaste={spiel.taste} />
      </>}
    </>}
  </div>;
}
