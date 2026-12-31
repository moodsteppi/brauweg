/**
 * Das Handy als Kegel-Controller: wer dran ist, eine kleine Bahn von oben mit
 * den stehenden Kegeln und der Kugel (ohne Bahnlinie, seit dem 02.12.2026 wird
 * gewischt), darunter dieselbe Wurfgeste
 * wie im Spiel selbst (minispiele/kegeln/Zielen.tsx). Die Vorschau geht mit
 * höchstens zehn Nachrichten je Sekunde an den Fernseher.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Aktion, KegelPrivat } from '@brauweg/broremote-kern';
import { BAHN_HALB, BAHN_LAENGE, KEGEL, type WurfEingabe } from '@brauweg/game-kegeln/bahn';
import { t } from '../../i18n';
import { tf, tn } from '../../i18n/einsetzen';
import { VORGABE, Zielen } from '../../minispiele/kegeln/Zielen';
import '../../minispiele/kegeln/kegeln.css';

export function KegelController({ kegel, senden }: { kegel: KegelPrivat; senden: (a: Aktion) => void }): React.JSX.Element {
  const [e, setE] = useState<WurfEingabe>(VORGABE);
  const [geworfen, setGeworfen] = useState(0);
  const letzte = useRef(0);
  const offen = useRef<WurfEingabe | null>(null);
  const takt = useRef<ReturnType<typeof setTimeout> | null>(null);
  const darf = kegel.amZug && kegel.phase === 'zielen' && geworfen !== kegel.zug;
  // Kam der Wurf nicht an (Verbindung kurz weg), ist man nach 5 s noch dran: wieder freigeben.
  useEffect(() => {
    if (geworfen !== kegel.zug || !kegel.amZug || kegel.phase !== 'zielen') return;
    const t = setTimeout(() => setGeworfen(0), 5000);
    return () => clearTimeout(t);
  }, [geworfen, kegel.zug, kegel.amZug, kegel.phase]);

  useEffect(() => () => { if (takt.current) clearTimeout(takt.current); }, []);
  // Beim Zugwechsel keine alte Vorschau mehr hinterherschicken.
  useEffect(() => { if (takt.current) { clearTimeout(takt.current); takt.current = null; } offen.current = null; }, [kegel.zug]);
  const aendern = useCallback((n: WurfEingabe) => {
    setE(n);
    if (!darf) return;
    // Gedrosselt: höchstens alle 100 ms, der letzte Stand kommt immer an.
    offen.current = n;
    const jetzt = performance.now();
    const zug = kegel.zug;
    const schicke = () => { if (offen.current) { senden({ art: 'kegelziel', ...offen.current, zug }); offen.current = null; letzte.current = performance.now(); } };
    if (jetzt - letzte.current > 100) schicke();
    else if (!takt.current) takt.current = setTimeout(() => { takt.current = null; schicke(); }, 100);
  }, [darf, senden, kegel.zug]);
  const werfen = useCallback((n: WurfEingabe) => {
    if (!darf) return;
    if (takt.current) { clearTimeout(takt.current); takt.current = null; offen.current = null; }
    setGeworfen(kegel.zug);
    senden({ art: 'kegelwurf', zug: kegel.zug, ...n });
  }, [darf, kegel.zug, senden]);

  // Draufsicht: 18 m Bahn auf 260 Einheiten Höhe, Breite 3,4-fach überhöht, damit man die Kurve sieht.
  const sx = (x: number) => 50 + (x / BAHN_HALB) * 38;
  const sy = (z: number) => 272 + (z / (BAHN_LAENGE + 0.9)) * 262;
  return (
    <div className="kg-controller">
      <div className={`kg-controller-kopf${kegel.amZug ? ' ist-dran' : ''}`} role="status" aria-live="polite">
        {kegel.phase === 'ende' ? <strong>{kegel.gewonnen ? t('kegeln.handy.gewonnen') : tf('kegeln.handy.platz', { n: kegel.platz })}</strong>
          : darf ? <strong>{t('kegeln.handy.dran')}</strong>
          : kegel.phase === 'rollen' ? <strong>{t('kegeln.handy.rollt')}</strong>
          : <strong>{tf('kegeln.banner.andere', { name: kegel.dran })}</strong>}
        <span>{tn('kegeln.handy.stand', kegel.punkte, { durchgang: kegel.durchgang, von: kegel.durchgaenge, platz: kegel.platz })}</span>
      </div>
      <div className="kg-controller-mitte">
        <svg className="kg-minibahn" viewBox="0 0 100 290" aria-label={t('kegeln.handy.bahn')}>
          <rect x="8" y="2" width="84" height="276" rx="6" fill="#2a1838" />
          <rect x="12" y="6" width="76" height="266" rx="3" fill="#c98e55" />
          {KEGEL.map((k, i) => (
            <circle key={i} cx={sx(k.x)} cy={sy(k.z)} r="3.3" fill={kegel.stehend & (1 << i) ? '#fff' : '#ffffff22'} stroke={kegel.stehend & (1 << i) ? '#e8343f' : 'none'} strokeWidth="1.2" />
          ))}
          {darf && <circle cx={sx(e.x / 1000)} cy={sy(0)} r="4.2" fill="#2f6bff" stroke="#fff" strokeWidth="1" />}
        </svg>
        <div className="kg-controller-geste">
          <Zielen controller aktiv={darf} vorgabe={e} onAendern={aendern} onWerfen={werfen} />
          {!darf && <p className="kg-controller-warten">{kegel.phase === 'ende' ? t('kegeln.handy.vorbei') : kegel.phase === 'rollen' ? t('kegeln.handy.schau') : tf('kegeln.handy.wirft', { name: kegel.dran })}</p>}
        </div>
      </div>
    </div>
  );
}
