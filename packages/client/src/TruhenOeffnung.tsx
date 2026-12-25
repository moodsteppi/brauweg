import { useCallback, useEffect, useRef, useState } from 'react';
import type { Grad } from './api';
import { t, zahl as inSprache } from './i18n';
import { tf } from './i18n/einsetzen';
import { spiele } from './klang';
import { truhenBild } from './truhenbild';
import { TRUHEN_STIL, TRUHEN_ZEIT } from './truhen-ablauf';
import { useZeitgeber } from './zeitgeber';
import './truhen-oeffnung.css';
export type { Grad } from './api';

export const TRUHE_DAUER_MS = TRUHEN_ZEIT.fertig * 1000;

/**
 * Die Truhe ist vorgerendert: drei kurze Filme je Grad aus einer echten
 * 3D-Szene (Bretter, Beschläge, Licht, Bloom, Münzflug) — gebaut mit
 * `brauweg-art/truhe`. Im Gerät läuft nur noch Video, kein WebGL.
 *   landen  – die Truhe fällt herein und schlägt auf
 *   warten  – Schleife: sie atmet, Licht dringt aus der Fuge
 *   auf     – spannen, aufplatzen, Lichtsäule, Münzregen; bleibt offen stehen
 */
const film = (grad: Grad, teil: 'landen' | 'warten' | 'auf') => `/truhe/truhe-${grad}-${teil}.mp4`;
const offenBild = (grad: Grad) => `/truhe/truhe-${grad}-offen.webp`;
const haufenBild = (grad: Grad) => `/truhe/muenzen-${grad}.webp`;

function useWenigerBewegung(): boolean {
  const [weniger, setWeniger] = useState(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);
  useEffect(() => {
    const frage = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const wechsel = () => setWeniger(frage?.matches ?? false);
    frage?.addEventListener('change', wechsel);
    return () => frage?.removeEventListener('change', wechsel);
  }, []);
  return weniger;
}

/** Abspielen darf nie werfen: jsdom kennt kein play(), Stromsparmodus lehnt ab. */
function abspielen(video: HTMLVideoElement | null): void {
  if (!video) return;
  try { const p = video.play() as Promise<void> | undefined; p?.catch?.(() => {}); } catch { /* bleibt auf dem Standbild */ }
}

/** Zählt erst, wenn die Karte steht; Vorlesen bekommt nur den endgültigen Betrag. */
function MuenzenZahl({ wert, aktiv, weniger }: { wert: number; aktiv: boolean; weniger: boolean }) {
  const [zahl, setZahl] = useState(0);
  useEffect(() => {
    if (!aktiv) { setZahl(0); return; }
    if (weniger) { setZahl(wert); return; }
    let bild = 0;
    const timer = window.setTimeout(() => {
      const start = performance.now();
      const weiter = (jetzt: number) => {
        const t = Math.min(1, (jetzt - start) / 900);
        setZahl(Math.round(wert * (1 - (1 - t) ** 3)));
        if (t < 1) bild = requestAnimationFrame(weiter);
      };
      bild = requestAnimationFrame(weiter);
    }, (TRUHEN_ZEIT.belohnung + 0.25) * 1000);
    return () => { window.clearTimeout(timer); cancelAnimationFrame(bild); };
  }, [wert, aktiv, weniger]);
  return <>{inSprache(zahl)}</>;
}

/** Truhe fällt herein → Tipp → spannen, aufplatzen, Münzregen → Karte mit Betrag → bewusster Tipp. */
export function TruhenOeffnung({ grad, muenzen, onFertig }: { grad: Grad; muenzen: number; onFertig: () => void }): React.JSX.Element {
  const [phase, setPhase] = useState<'zu' | 'auf' | 'fertig'>('zu');
  const [bild, setBild] = useState<'landen' | 'warten' | 'auf'>('landen');
  const [ersatz, setErsatz] = useState(false);
  const weniger = useWenigerBewegung();
  const knopf = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const landen = useRef<HTMLVideoElement>(null);
  const warten = useRef<HTMLVideoElement>(null);
  const auf = useRef<HTMLVideoElement>(null);
  const einmal = useRef(false);
  const { starte } = useZeitgeber();
  const stil = TRUHEN_STIL[grad];
  const kaputt = useCallback(() => setErsatz(true), []);

  useEffect(() => {
    const vorher = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const scrollen = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog.current?.focus({ preventScroll: true });
    return () => { document.body.style.overflow = scrollen; vorher?.focus(); };
  }, []);
  useEffect(() => { if (phase !== 'auf') knopf.current?.focus({ preventScroll: true }); }, [phase]);
  useEffect(() => {
    if (phase !== 'auf') return;
    const timer = window.setTimeout(() => setPhase('fertig'), weniger ? 350 : TRUHE_DAUER_MS);
    const klang = window.setTimeout(() => spiele('muenzenregen', 0.6), weniger ? 80 : TRUHEN_ZEIT.muenzen * 1000);
    return () => { window.clearTimeout(timer); window.clearTimeout(klang); };
  }, [phase, weniger]);

  const gelandet = (): void => { if (bild === 'landen') { setBild('warten'); abspielen(warten.current); } };
  const tippen = (): void => {
    if (phase === 'zu') {
      spiele('truhe-auf', 0.75); setPhase('auf');
      if (auf.current) { try { auf.current.currentTime = 0; } catch { /* noch nicht geladen */ } }
      abspielen(auf.current);
      landen.current?.pause();
    } else if (phase === 'fertig' && !einmal.current) { einmal.current = true; onFertig(); }
  };

  const filme = !ersatz && !weniger;
  const klasse = `truhe-oeffnung grad-${grad} ist-${phase}${weniger ? ' ist-ruhig' : ''}${ersatz ? ' ist-ersatz' : ''}`;
  return <div className={klasse}
    style={{ '--glut': stil.licht, '--verzoegerung': `${TRUHEN_ZEIT.belohnung}s` } as React.CSSProperties}
    ref={dialog} tabIndex={-1} role="dialog" aria-modal="true" aria-label={tf('truhenoeffnung.aria', { truhe: stil.name })} aria-describedby="truhe-bedienhinweis" onClick={tippen}
    onKeyDown={e => {
      // Der Dialog hat genau einen bedienbaren Knopf; Tab darf nicht ins verdeckte Hub wandern.
      if (e.key === 'Tab') { e.preventDefault(); knopf.current?.focus(); }
    }}>
    <div className="truhe-film" aria-hidden="true" data-bild={phase === 'zu' ? bild : 'auf'}>
      {filme ? <>
        <video ref={landen} className="truhe-film-landen" src={film(grad, 'landen')} muted playsInline autoPlay preload="auto"
          onPlaying={() => { if (phase === 'zu') starte('landen', 330, () => spiele('truhe', 0.55)); }}
          onEnded={gelandet} onError={kaputt} />
        <video ref={warten} className="truhe-film-warten" src={film(grad, 'warten')} muted playsInline loop preload="auto" onError={kaputt} />
        <video ref={auf} className="truhe-film-auf" src={film(grad, 'auf')} muted playsInline preload="auto" onError={kaputt} />
      </> : <img className="truhe-ersatz" src={phase === 'zu' ? truhenBild(grad) : (weniger ? offenBild(grad) : truhenBild(grad))} alt="" draggable={false} />}
    </div>
    <header className="truhe-titel"><span>{t('truhenoeffnung.kopf')}</span><h2>{stil.name}</h2></header>
    <div className="truhe-belohnung" aria-hidden="true">
      <div className="truhe-karte">
        <i className="truhe-karte-strahlen" />
        <img className="truhe-haufen" src={haufenBild(grad)} alt="" draggable={false} />
        <strong className="truhe-betrag">×<MuenzenZahl wert={muenzen} aktiv={phase !== 'zu'} weniger={weniger} /></strong>
        <span className="truhe-art">{t('truhenoeffnung.muenzen')}</span>
      </div>
    </div>
    <p className="truhe-ansage" role="status">{phase === 'fertig' ? tf('truhenoeffnung.erhalten', { n: inSprache(muenzen) }) : ''}</p>
    <div className="truhe-unten">
      <button ref={knopf} className="truhe-weiter" aria-disabled={phase === 'auf'}
        onClick={e => { e.stopPropagation(); tippen(); }}>
        {t(phase === 'zu' ? 'truhenoeffnung.oeffnen' : phase === 'fertig' ? 'truhenoeffnung.weiter' : 'truhenoeffnung.laeuft')}
      </button>
      <p className="truhe-hinweis" id="truhe-bedienhinweis">{t(`truhenoeffnung.hinweis.${phase}`)}</p>
    </div>
  </div>;
}
