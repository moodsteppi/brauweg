/**
 * Feedback-Knopf fuers interne Testen auf Staging.
 *
 * Als eigene Wurzel neben <App/> gemountet (siehe main.tsx), nicht als Teil
 * von dessen Bildschirmen: App.tsx hat pro Bildschirm einen fruehen `return`,
 * ein Einhaengen dort haette an zehn Stellen wiederholt werden muessen. Holt
 * sich `me` deshalb selbst und zeigt sich nur bei `stage === 'staging'` —
 * auf Produktion gibt es diesen Knopf nie, damit ihn kein echter Spieler zu
 * sehen bekommt. Position ist ziehbar und bleibt ueber `localStorage`
 * erhalten, damit er sich dauerhaft aus dem Weg schieben laesst.
 */

import { useEffect, useRef, useState } from 'react';

import { t } from './i18n';
import { useSprache } from './i18n/useSprache';
import html2canvas from 'html2canvas';
import { api } from './api';
import { pcZoom, vh } from './pc-gross';
import { istTestAdresse } from './testumgebung';

const POSITION_SCHLUESSEL = 'front-feedback-pos';
const STANDARD_POSITION = { top: 72, right: 12 };
/** Ab wann ein Pointer-Down eher ein Ziehen als ein Klick war. */
const ZIEH_SCHWELLE_PX = 6;

type Position = { top: number; right: number };

function gespeichertePosition(): Position {
  try {
    const roh = localStorage.getItem(POSITION_SCHLUESSEL);
    if (!roh) return STANDARD_POSITION;
    const wert = JSON.parse(roh) as Partial<Position>;
    if (typeof wert.top === 'number' && typeof wert.right === 'number') return wert as Position;
  } catch {
    // Kaputter Eintrag ist kein Grund, den Knopf verschwinden zu lassen.
  }
  return STANDARD_POSITION;
}

/** Screenshot als komprimiertes JPEG-DataURL, damit er unter FEEDBACK_BILD_MAX_ZEICHEN bleibt. */
async function screenshotMachen(): Promise<string> {
  const leinwand = await html2canvas(document.body, { logging: false, useCORS: true });
  return leinwand.toDataURL('image/jpeg', 0.6);
}

/**
 * In der App steht schon beim Start fest, mit welchem Server sie spricht
 * (`BRAUWEG_API_BASE` im Build, TestFlight: staging, Store: www). Tom,
 * 05.12.2026: „Immer, wenn ein TestFlight gebaut wird, soll auch dieser
 * Marienkäfer drin sein … dann weiß man, auf welcher Plattform man ist."
 * Bis dahin erschien er erst nach der Anmeldung (`me`) — auf dem
 * Anmeldebildschirm sah ein TestFlight-Build aus wie die Store-App.
 */
export function stageAusApp(apiBase: string | undefined): 'staging' | null {
  if (!apiBase) return null;
  try {
    // Auch gegen dev „staging“: Der Wert ist die Stufe, und dev läuft mit STAGE=staging.
    return istTestAdresse(new URL(apiBase).hostname) ? 'staging' : null;
  } catch {
    return null;
  }
}

export function FeedbackWidget(): React.JSX.Element | null {
  // Steht neben `App`, nicht darunter: Ohne das bliebe es beim Umschalten in der alten Sprache.
  useSprache();
  const [stage, setStage] = useState<'production' | 'staging' | 'development' | null>(() =>
    stageAusApp(typeof window === 'undefined' ? undefined : window.BRAUWEG_APP?.apiBase),
  );
  const [position, setPosition] = useState<Position>(gespeichertePosition);
  const [offen, setOffen] = useState(false);
  const [screenshot, setScreenshot] = useState<string | null>(null);
  const [beschreibung, setBeschreibung] = useState('');
  const [sendeStatus, setSendeStatus] = useState<'bereit' | 'sendet' | 'fehler' | 'fertig'>('bereit');

  const ziehStart = useRef<{ x: number; y: number; top: number; right: number } | null>(null);
  const hatGezogen = useRef(false);

  useEffect(() => {
    api
      .me()
      .then((m) => setStage(m.stage))
      // Abgemeldet antwortet `me` nicht — dann bleibt, was die App-Adresse sagt.
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!offen) return;
    const aufEscape = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setOffen(false);
    };
    document.addEventListener('keydown', aufEscape);
    return () => document.removeEventListener('keydown', aufEscape);
  }, [offen]);

  const onPointerDown = (e: React.PointerEvent<HTMLButtonElement>): void => {
    e.currentTarget.setPointerCapture(e.pointerId);
    hatGezogen.current = false;
    ziehStart.current = { x: e.clientX, y: e.clientY, top: position.top, right: position.right };
  };

  const onPointerMove = (e: React.PointerEvent<HTMLButtonElement>): void => {
    const start = ziehStart.current;
    if (!start) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.abs(dx) > ZIEH_SCHWELLE_PX || Math.abs(dy) > ZIEH_SCHWELLE_PX) hatGezogen.current = true;
    if (!hatGezogen.current) return;
    // Zeiger in Bildschirmpixeln, Lage im (am PC gezoomten) Baum.
    const z = pcZoom();
    setPosition({ top: start.top + dy / z, right: start.right - dx / z });
  };

  const onPointerUp = async (): Promise<void> => {
    const wurdeGezogen = hatGezogen.current;
    ziehStart.current = null;
    if (wurdeGezogen) {
      localStorage.setItem(POSITION_SCHLUESSEL, JSON.stringify(position));
      return;
    }
    setOffen(true);
    setSendeStatus('bereit');
    setScreenshot(null);
    setBeschreibung('');
    try {
      setScreenshot(await screenshotMachen());
    } catch {
      setScreenshot(null);
    }
  };

  const absenden = async (): Promise<void> => {
    if (!beschreibung.trim()) return;
    setSendeStatus('sendet');
    try {
      await api.feedbackSenden({
        beschreibung: beschreibung.trim(),
        screenshot: screenshot ?? undefined,
        seite: location.pathname,
      });
      setSendeStatus('fertig');
    } catch {
      setSendeStatus('fehler');
    }
  };

  if (stage !== 'staging') return null;

  return (
    <>
      <button
        type="button"
        aria-label={t('feedback.geben')}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={() => void onPointerUp()}
        style={{
          position: 'fixed',
          // Unter der Notch beginnt der Bildschirm erst bei `safe-area-inset-top`:
          // Ohne den Zuschlag lag der Käfer in der iOS-App genau auf der Kopfzeile
          // der Tische und halb über dem Regelknopf (Simulator, 06.12.2026).
          top: `calc(${position.top}px + env(safe-area-inset-top, 0px))`,
          right: position.right,
          zIndex: 9999,
          width: 44,
          height: 44,
          borderRadius: '50%',
          border: 'none',
          background: '#2d2d2d',
          color: '#fff',
          fontSize: 20,
          cursor: 'grab',
          boxShadow: '0 2px 8px rgba(0,0,0,0.35)',
        }}
      >
        🐞
      </button>

      {offen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 10000,
            background: 'rgba(0,0,0,0.6)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
          onClick={() => setOffen(false)}
        >
          <div
            style={{
              background: '#1e1e1e',
              color: '#fff',
              borderRadius: 12,
              padding: 20,
              width: `min(480px, ${vh(90, 'vw')})`,
              maxHeight: vh(85, 'vh'),
              overflowY: 'auto',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <h2 style={{ marginTop: 0 }}>{t('feedback.titel')}</h2>
            {screenshot && (
              <img
                src={screenshot}
                alt={t('feedback.bild')}
                style={{ width: '100%', borderRadius: 8, marginBottom: 12, border: '1px solid #444' }}
              />
            )}
            <textarea
              value={beschreibung}
              onChange={(e) => setBeschreibung(e.target.value)}
              placeholder={t('feedback.frage')}
              rows={4}
              style={{ width: '100%', boxSizing: 'border-box', marginBottom: 12 }}
            />
            {sendeStatus === 'fehler' && <p style={{ color: '#f66' }}>{t('feedback.fehler')}</p>}
            {sendeStatus === 'fertig' ? (
              <p>{t('feedback.danke')}</p>
            ) : (
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                <button type="button" onClick={() => setOffen(false)}>
                  {t('feedback.abbrechen')}
                </button>
                <button
                  type="button"
                  disabled={!beschreibung.trim() || sendeStatus === 'sendet'}
                  onClick={() => void absenden()}
                >
                  {t(sendeStatus === 'sendet' ? 'feedback.sendet' : 'feedback.absenden')}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
