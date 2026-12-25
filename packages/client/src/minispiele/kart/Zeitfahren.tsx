/**
 * Zeitfahren mit Geist (Robin, 09.12.2026): allein gegen die Uhr, drei Runden, keine Würfel. Die Bestzeit je
 * Strecke fährt als Geist mit (geist.ts). Ein eigener Eintrag im Kartmenü, nicht im Suchen — dort gehört er
 * nicht hin („nicht aus unserem Muster rausfallen“).
 *
 * Bühne, Anzeige und Steuerung kommen aus `Rennbild.tsx`, wie bei `ProbeKart.tsx`; hier stehen Streckenwahl,
 * Startblatt und Zielblatt.
 */

import { useEffect, useRef, useState } from 'react';

import { api } from '../../api';
import { t } from '../../i18n';
import { tf } from '../../i18n/einsetzen';
import { figurVonSkin } from '../../spind/skin';
import { wahlLaden } from './baukasten';
import { geistLaden, geistMerken, rundenzeiten } from './geist';
import { klangWecken } from './klang';
import { streckenName } from './namen';
import { type Rennen, zeitfahrRennen } from './rennen';
import { type Lenkart, lenkartLaden, Lenkwahl, querFesthalten, Rennbild, zeitText } from './Rennbild';
import { baueStrecke } from './strecke';
import { STRECKEN } from './strecken';
import stil from './kart.module.css';

type Phase = 'start' | 'rennen' | 'ziel';

/** `?auto`: wie in der Probe — das Kart fährt selbst, zum Ansehen ohne Hände. */
const AUTO = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('auto');

/** Die Strecken in der Reihenfolge der Cups. */
const REIHE = ['burghof', 'wolkeninsel', 'piratenbucht', 'bergwerk', 'sofie', 'weihnachtsmarkt', 'eisberg', 'goettingen', 'burgnacht'].filter((k) => STRECKEN[k]);

export function Zeitfahren({ onZurueck, start = null }: { onZurueck: () => void; start?: string | null }): React.JSX.Element {
  const [kennung, setKennung] = useState<string | null>(start && STRECKEN[start] ? start : null);
  if (kennung) return <Lauf key={kennung} kennung={kennung} onWechsel={() => setKennung(null)} onZurueck={onZurueck} />;
  return (
    <div className={stil.seite} style={{ background: 'linear-gradient(rgba(10, 24, 40, 0.35), rgba(10, 24, 40, 0.55)), url(/hub/banner-kart.webp) center / cover, #4f9fe3' }}>
      <div className={stil.blatt}>
        <p className={stil.oben}>{t('kart.zeit.kopf')}</p>
        <h1>{t('kart.zeit.waehlen')}</h1>
        <div className={stil.zeitwahl}>
          {REIHE.map((k) => {
            const g = geistLaden(k);
            return (
              <button key={k} type="button" onClick={() => setKennung(k)}>
                <b>{streckenName(STRECKEN[k]!)}</b>
                <em>{g ? zeitText(g.zeit) : '–:––.––'}</em>
              </button>
            );
          })}
        </div>
        <button type="button" className={stil.zurueck} onClick={onZurueck}>
          {t('tisch.zurueck')}
        </button>
      </div>
    </div>
  );
}

function Lauf({ kennung, onWechsel, onZurueck }: { kennung: string; onWechsel: () => void; onZurueck: () => void }): React.JSX.Element {
  const strecke = useState(() => baueStrecke(STRECKEN[kennung]!))[0];
  const [phase, setPhase] = useState<Phase>(AUTO ? 'rennen' : 'start');
  const [lenkart, setLenkart] = useState<Lenkart>(lenkartLaden);
  const [lauf, setLauf] = useState(0);
  const [skin, setSkin] = useState(() => figurVonSkin(null));
  const [name, setName] = useState(() => t('tisch.online.du'));
  const [geflogen, setGeflogen] = useState(AUTO);
  const [mitGeist, setMitGeist] = useState(true);
  const [geist, setGeist] = useState(() => geistLaden(kennung));
  // Ergebnis der letzten Fahrt: Zeit, Rundenzeiten, Abstand zur alten Bestzeit.
  const [ergebnis, setErgebnis] = useState<{ zeit: number; runden: number[]; neu: boolean; vorher: number | null } | null>(null);
  const rennen = useRef<Rennen>(zeitfahrRennen(strecke, name, '#3d9a4a', AUTO, skin, wahlLaden(), geist));
  useEffect(() => {
    let weg = false;
    api
      .me()
      .then((me) => {
        if (weg) return;
        setSkin(figurVonSkin(me.avatar.skin));
        if (me.displayName) setName(me.displayName);
      })
      .catch(() => undefined);
    return () => {
      weg = true;
    };
  }, []);
  useEffect(() => {
    if (import.meta.env.DEV) (window as unknown as { kartRennen?: () => Rennen }).kartRennen = () => rennen.current;
  }, []);

  const starten = (): void => {
    querFesthalten();
    klangWecken();
    rennen.current = zeitfahrRennen(strecke, name, '#3d9a4a', AUTO, skin, wahlLaden(), mitGeist ? geist : null);
    setErgebnis(null);
    setLauf((n) => n + 1);
    setPhase('rennen');
  };

  const imZiel = (): void => {
    setPhase((p) => (p === 'rennen' ? 'ziel' : p));
    const r = rennen.current;
    const zeit = r.fahrer[r.ich]!.kart.ziel;
    if (zeit === null || !r.aufnahme) return;
    const vorher = geist?.zeit ?? null;
    const neu = geistMerken(kennung, r.aufnahme, zeit, name);
    if (neu) setGeist(geistLaden(kennung));
    setErgebnis({ zeit, runden: rundenzeiten(r.aufnahme.runden), neu, vorher });
  };

  return (
    <Rennbild rennen={rennen} lauf={lauf} laeuft={phase === 'rennen'} zeigen={phase !== 'start'} lenkart={lenkart} auto={AUTO} onZiel={imZiel} vorspann={{ ober: t('kart.zeitfahren') }} onVorspannEnde={() => setGeflogen(true)}>
      {phase === 'start' && geflogen && (
        <div className={stil.blatt} data-unten="">
          <p className={stil.oben}>{tf('kart.zeit.runden', { n: strecke.plan.runden })}</p>
          <h1>{streckenName(strecke.plan)}</h1>
          <p className={stil.klein}>{geist ? tf('kart.zeit.mitBestzeit', { zeit: zeitText(geist.zeit) }) : t('kart.zeit.ohneBestzeit')}</p>
          {geist && (
            <div className={stil.wahl} style={{ gridTemplateColumns: '1fr 1fr' }}>
              <button type="button" style={{ minHeight: 38 }} data-an={mitGeist ? '' : undefined} onClick={() => setMitGeist(true)}>
                {t('kart.zeit.mitGeist')}
              </button>
              <button type="button" style={{ minHeight: 38 }} data-an={!mitGeist ? '' : undefined} onClick={() => setMitGeist(false)}>
                {t('kart.zeit.ohneGeist')}
              </button>
            </div>
          )}
          <Lenkwahl lenkart={lenkart} onWahl={setLenkart} />
          <button type="button" className={stil.los} onClick={starten}>
            {t('kart.zeit.los')}
          </button>
          <button type="button" className={stil.zurueck} onClick={onWechsel}>
            {t('kart.zeit.andere')}
          </button>
        </div>
      )}

      {phase === 'ziel' && (
        <div className={stil.blatt}>
          <p className={stil.oben}>{tf('kart.ziel.strecke', { strecke: streckenName(strecke.plan) })}</p>
          <h1 className={ergebnis?.neu ? stil.bestzeit : undefined}>{ergebnis?.neu ? t('kart.zeit.neu') : ergebnis ? zeitText(ergebnis.zeit) : t('kart.ziel')}</h1>
          {ergebnis && (
            <>
              <ol className={stil.runden}>
                {ergebnis.runden.map((z, i) => (
                  <li key={i} style={{ '--i': i } as React.CSSProperties}>
                    <span>{tf('kart.runde.n', { n: i + 1 })}</span>
                    <em>{zeitText(z)}</em>
                  </li>
                ))}
                <li data-gesamt="" style={{ '--i': ergebnis.runden.length } as React.CSSProperties}>
                  <span>{t('kart.zeit.gesamt')}</span>
                  <em>{zeitText(ergebnis.zeit)}</em>
                </li>
              </ol>
              {ergebnis.vorher !== null && (
                <p className={stil.klein} data-besser={ergebnis.zeit < ergebnis.vorher ? '' : undefined}>
                  {tf(ergebnis.zeit < ergebnis.vorher ? 'kart.zeit.schneller' : 'kart.zeit.langsamer', { s: Math.abs(ergebnis.vorher - ergebnis.zeit).toFixed(2) })}
                </p>
              )}
            </>
          )}
          <button type="button" className={stil.los} onClick={starten}>
            {t('kart.nochmal')}
          </button>
          <button type="button" className={stil.zurueck} onClick={onWechsel}>
            {t('kart.zeit.andere')}
          </button>
          <button type="button" className={stil.zurueck} onClick={onZurueck}>
            {t('tisch.zurueck')}
          </button>
        </div>
      )}
    </Rennbild>
  );
}
