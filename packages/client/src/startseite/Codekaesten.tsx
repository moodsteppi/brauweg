/**
 * Die zwei Codes, sauber getrennt (Tom, 27.12.2026): der kurze **Gruppencode**
 * (fünf Zeichen, unter „Einladen“) und der feste **Freundescode** (acht
 * Zeichen, unter „Freunde › Hinzufügen“). Wer den einen ins Feld des anderen
 * tippt, bekommt gesagt, wohin er gehört.
 */

import { useEffect, useState } from 'react';

import { api, ApiError } from '../api';
import { t } from '../i18n';
import { tf } from '../i18n/einsetzen';

const GRUPPENCODE_LAENGE = 5;
const FREUNDESCODE_LAENGE = 8;
const nurZeichen = (s: string): string => s.toUpperCase().replace(/[^A-Z0-9]/g, '');
const lesbar = (code: string): string => `${code.slice(0, 4)}-${code.slice(4)}`;

/** „Code bekommen?“ unter „Einladen“. Wer schon mit anderen zusammensteht, wird vor dem Wechsel gefragt. */
export function GruppencodeFeld({ inGruppe, onCode }: { inGruppe: boolean; onCode: (code: string) => void }): React.JSX.Element {
  const [eingabe, setEingabe] = useState('');
  const [frage, setFrage] = useState(false);
  const code = nurZeichen(eingabe);
  const falsch = code.length === FREUNDESCODE_LAENGE;
  return (
    <div className="sg-codekasten">
      <strong>{t('sg.code.bekommen')}</strong>
      <form
        className="sg-code-eingabe"
        onSubmit={(e) => {
          e.preventDefault();
          if (code.length < 3 || falsch) return;
          if (inGruppe) setFrage(true);
          else onCode(code);
        }}
      >
        <label className="sg-suchfeld sg-code-feld">
          <input
            placeholder={t('sg.code.eingeben')}
            aria-label={t('sg.code.eingeben')}
            value={eingabe}
            maxLength={10}
            autoCapitalize="characters"
            autoCorrect="off"
            onChange={(e) => { setEingabe(e.target.value.toUpperCase()); setFrage(false); }}
          />
        </label>
        <button type="submit" className="sg-gold sg-klein" disabled={code.length < 3 || falsch}>
          {t('sg.beitreten')}
        </button>
      </form>
      {falsch && <small role="alert">{t('sg.code.istFreundescode')}</small>}
      {frage && (
        <div className="sg-eigencode" role="alertdialog" aria-label={t('sg.code.wechselFrage')}>
          <small>{t('sg.code.wechselFrage')}</small>
          <button type="button" className="sg-gold sg-klein" onClick={() => { setFrage(false); onCode(code); }}>{t('sg.code.wechseln')}</button>
          <button type="button" className="sg-holz sg-klein" onClick={() => setFrage(false)}>{t('sg.code.bleiben')}</button>
        </div>
      )}
    </div>
  );
}

/**
 * Oben der eigene Freundescode zum Weitergeben, darunter das Feld für den von
 * jemand anderem. Wird `verbunden` wahr, fragt der Kasten noch einmal: In der
 * App ist die Seite `echt`, bevor der Server das erste Mal geantwortet hat.
 */
export function Freundescode({ echt, verbunden = echt }: { echt: boolean; verbunden?: boolean }): React.JSX.Element | null {
  const [eigener, setEigener] = useState<string | null>(echt ? null : 'BR7WEGPK');
  const [eingabe, setEingabe] = useState('');
  const [hinweis, setHinweis] = useState<string | null>(null);
  const [sendet, setSendet] = useState(false);
  // Die alte Produktion kennt keine Freundescodes (404): dann fehlen beide Kästen, Namenssuche und Link bleiben.
  const [gibtEs, setGibtEs] = useState(true);
  useEffect(() => {
    if (!echt) return;
    let lebt = true;
    api.freundescode()
      .then((a) => lebt && setEigener(a.code))
      .catch((e: unknown) => { if (lebt && e instanceof ApiError && e.status === 404) setGibtEs(false); });
    return () => { lebt = false; };
  }, [echt, verbunden]);
  const kopieren = async (): Promise<void> => {
    if (!eigener) return;
    try {
      await navigator.clipboard.writeText(lesbar(eigener));
      setHinweis(t('sg.freundescode.kopiert'));
    } catch {
      // Ohne Zwischenablage steht der Code ja da und lässt sich markieren.
    }
  };
  const teilen = async (): Promise<void> => {
    if (!eigener) return;
    if (!navigator.share) return kopieren();
    await navigator.share({ title: 'BroweGGames', text: tf('sg.freundescode.teilenText', { code: lesbar(eigener) }) }).catch(() => undefined);
  };
  const senden = async (): Promise<void> => {
    const code = nurZeichen(eingabe);
    if (code.length === GRUPPENCODE_LAENGE) return setHinweis(t('sg.freundescode.istGruppencode'));
    if (!echt) return setHinweis(t('sg.neu.probe'));
    setSendet(true);
    try {
      const a = await api.anfrageMitCode(code);
      setHinweis(tf(a.status === 'accepted' ? 'sg.anfragen.angenommen' : 'sg.freundescode.gesendet', { name: a.name }));
      setEingabe('');
    } catch (e) {
      setHinweis(e instanceof ApiError ? t(e.messageKey) : t('sg.neu.fehler'));
    } finally {
      setSendet(false);
    }
  };
  if (!gibtEs) return null;
  return (
    <>
      <div className="sg-codekasten">
        <strong>{t('sg.freundescode.dein')}</strong>
        <div className="sg-eigencode">
          <output aria-label={t('sg.freundescode.dein')}>{eigener ? lesbar(eigener) : '····-····'}</output>
          <button type="button" className="sg-holz sg-klein" disabled={!eigener} onClick={() => void kopieren()}>{t('sg.freundescode.kopieren')}</button>
          <button type="button" className="sg-gold sg-klein" disabled={!eigener} onClick={() => void teilen()}>{t('sg.teilen')}</button>
        </div>
      </div>
      <div className="sg-codekasten">
        <strong>{t('sg.freundescode.fremd')}</strong>
        <form className="sg-code-eingabe" onSubmit={(e) => { e.preventDefault(); void senden(); }}>
          <label className="sg-suchfeld sg-code-feld">
            <input
              placeholder="XXXX-XXXX"
              aria-label={t('sg.freundescode.eingeben')}
              value={eingabe}
              maxLength={12}
              autoCapitalize="characters"
              autoCorrect="off"
              onChange={(e) => { setEingabe(e.target.value.toUpperCase()); setHinweis(null); }}
            />
          </label>
          <button type="submit" className="sg-gold sg-klein" disabled={sendet || nurZeichen(eingabe).length < GRUPPENCODE_LAENGE}>
            {t('sg.neu.anfragen')}
          </button>
        </form>
        {hinweis && <small role="status">{hinweis}</small>}
      </div>
    </>
  );
}
