/**
 * Die Karte zum Nachsehen vor dem Spiel: das Haus mit allem, was dort immer am selben Ort ist. Wer auf der Karte ein Zeichen antippt, liest, was das ist und wozu es
 * gut ist. Darunter steht mit einem Wort, was die Zeichen heißen: Dort angetippt, bleibt nur das stehen, dafür größer; noch einmal, und alles ist wieder da.
 *
 * Man kann sie näher heranholen und schieben (kartengriff.ts), und sie hat zwei Ansichten: „Plan“ ist gezeichnet, „Echt“ zeigt die Welt des Spiels von oben. Beide teilen
 * sich Ausschnitt und Zeichen. Die echte wird erst geholt, wenn jemand sie sehen will; bis sie steht, bleibt der Plan da, und kann das Gerät sie nicht zeichnen, auch danach.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';

import { t } from '../../../i18n';
import { ersteGuete } from '../../guete';
import { Symbol } from '../../oberflaeche/rahmen/Symbole';
import type { Kartenwelt } from '../kartenwelt';
import './jagd.css';
import { dingtext, dingtitel, kartending, LEGENDE, PLAN, type Eintrag } from './kartendinge';
import { kartengriff, type Kartengriff } from './kartengriff';
import { ausschnitt, ganz, massstab, zeichenmass, ZOOM, type Flaeche, type Kasten } from './kartenzoom';
import { Hausplan, ZEICHEN } from './Minikarte';
import './rahmen.css';

const ANSICHTEN = [['plan', 'karte'], ['echt', 'haus']] as const;
type Ansicht = (typeof ANSICHTEN)[number][0];
const ABLAGE = 'schuhkarton-karte';
function gemerkteAnsicht(): Ansicht {
  try { return localStorage.getItem(ABLAGE) === 'echt' ? 'echt' : 'plan'; } catch { return 'plan'; }
}
function merkeAnsicht(a: Ansicht): void {
  try { localStorage.setItem(ABLAGE, a); } catch { /* Dann gilt es, bis die Karte zugeht. */ }
}

/** Die echte Welt unter den Zeichen. Einmal gebaut, bleibt sie bis zum Schließen, auch hinter dem Plan. `onGeladen`: 0 bis 1; `onFehlt`: Hier geht es nicht. */
function Echtbild({ da, stueck, onGeladen, onFehlt }: { da: boolean; stueck: Flaeche; onGeladen: (anteil: number) => void; onFehlt: () => void }): ReactNode {
  const halter = useRef<HTMLDivElement>(null), welt = useRef<Kartenwelt | null>(null), jetzt = useRef(stueck);
  useEffect(() => {
    const ab = new AbortController(), { signal } = ab;
    void (async () => {
      try {
        // Ohne WebGL braucht auch niemand die 3D-Bibliothek zu holen.
        if (!('WebGLRenderingContext' in globalThis)) throw new Error('WebGL fehlt');
        const { baueKartenwelt } = await import('../kartenwelt');
        if (signal.aborted || !halter.current) return;
        welt.current = await baueKartenwelt({ halter: halter.current, guete: ersteGuete(), plan: PLAN, melde: (n) => { if (!signal.aborted) onGeladen(n); }, signal });
        welt.current?.zeige(jetzt.current);
      } catch { if (!signal.aborted) onFehlt(); }
    })();
    return () => { ab.abort(); welt.current?.entsorgen(); welt.current = null; };
  }, [onGeladen, onFehlt]);
  // Im selben Zug wie die Zeichen darüber, sonst hinkte eines dem anderen ein Bild hinterher.
  useLayoutEffect(() => { jetzt.current = stueck; if (da) welt.current?.zeige(stueck); }, [stueck, da]);
  return <div ref={halter} className="skj-echt" data-da={da || undefined} aria-hidden="true" />;
}

export function Kartenschau({ onZu }: { onZu: () => void }): ReactNode {
  const [nur, setNur] = useState<Eintrag | null>(null), [gewaehlt, setGewaehlt] = useState<string | null>(null), ding = kartending(gewaehlt);
  const [ansicht, setAnsicht] = useState(gemerkteAnsicht), [geladen, setGeladen] = useState(0), [ohne, setOhne] = useState(false);
  const [blick, setBlick] = useState(() => ganz(PLAN)), [kasten, setKasten] = useState<Kasten>({ b: PLAN.b, h: PLAN.t });
  const flaeche = useRef<HTMLDivElement>(null), griff = useRef<Kartengriff | null>(null);
  useEffect(() => {
    const taste = (e: KeyboardEvent): void => { if (e.key === 'Escape') onZu(); };
    window.addEventListener('keydown', taste);
    return () => window.removeEventListener('keydown', taste);
  }, [onZu]);
  useLayoutEffect(() => {
    const el = flaeche.current!, mass = (): Kasten => ({ b: el.clientWidth || PLAN.b, h: el.clientHeight || PLAN.t });
    let k = mass();
    const g = kartengriff(el, { plan: PLAN, kasten: () => k, sanft: globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false, melde: setBlick });
    griff.current = g;
    setKasten(k);
    // Dreht man das Handy, passt sich beides zugleich an.
    const w = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => { k = mass(); setKasten(k); g.passe(); });
    w?.observe(el);
    return () => { w?.disconnect(); g.entsorgen(); griff.current = null; };
  }, []);

  // Hinter dem Plan bleibt die echte Welt stehen: Wer hin und her schaltet, wartet nur einmal.
  const [gebraucht, setGebraucht] = useState(ansicht === 'echt');
  const waehle = (a: Ansicht): void => { setAnsicht(a); merkeAnsicht(a); setOhne(false); if (a === 'echt') setGebraucht(true); };
  const fehlt = useCallback(() => { setAnsicht('plan'); merkeAnsicht('plan'); setGebraucht(false); setGeladen(0); setOhne(true); }, []);
  const stueck = ausschnitt(blick, PLAN, kasten), echt = ansicht === 'echt' && geladen === 1;
  const [titel, text] = ding ? [dingtitel(ding), dingtext(ding)] : [null, t(ohne ? 'schuhkarton.karte.ohneEcht' : 'schuhkarton.karte.tipp')];
  return (
    <div className="skj-schirm skj-kartenschau" role="dialog" aria-modal="true" aria-label={t('schuhkarton.karte')}>
      <div ref={flaeche} className="skj-hausplan" data-pfeile={blick.zoom > 1 || undefined} onFocus={(e) => { const d = kartending(e.target.getAttribute('data-ding')); if (d) griff.current?.hole(d); }}>
        {gebraucht && <Echtbild da={echt} stueck={stueck} onGeladen={setGeladen} onFehlt={fehlt} />}
        <Hausplan nur={nur} gewaehlt={gewaehlt} onWahl={setGewaehlt} ausschnitt={stueck} mass={zeichenmass(blick.zoom, massstab(PLAN, kasten))} echt={echt} />
        <div className="skj-ansicht" role="group" aria-label={t('schuhkarton.karte.ansicht')}>
          {ANSICHTEN.map(([a, art]) => <button key={a} type="button" aria-pressed={ansicht === a} onClick={() => waehle(a)}><Symbol art={art} />{t(`schuhkarton.karte.ansicht.${a}`)}</button>)}
        </div>
        <div className="skj-zoom">
          <button type="button" aria-label={t('schuhkarton.karte.naeher')} aria-disabled={blick.zoom >= ZOOM.bis} onClick={() => griff.current?.um(ZOOM.knopf)}><Symbol art="neu" /></button>
          <button type="button" aria-label={t('schuhkarton.karte.weiter')} aria-disabled={blick.zoom <= 1} onClick={() => griff.current?.um(1 / ZOOM.knopf)}><Symbol art="minus" /></button>
        </div>
        {ansicht === 'echt' && !echt && <p className="skj-baut" role="status" style={{ '--geladen': geladen } as CSSProperties}>{t('schuhkarton.laedt')}</p>}
      </div>
      <div className="skj-kartentext" aria-live="polite">{titel !== null && <h2>{titel}</h2>}<p>{text}</p></div>
      <div className="skj-sorten">
        {(Object.keys(LEGENDE) as Eintrag[]).map((e) => <button key={e} type="button" aria-pressed={nur === e} onClick={() => { setNur(nur === e ? null : e); setGewaehlt(null); }}><svg viewBox="-5 -5 10 10" aria-hidden="true">{ZEICHEN[e]}</svg>{t(`schuhkarton.karte.legende.${e}`)}</button>)}
      </div>
      <footer><button type="button" className="sk-haupt" data-pad-haupt onClick={onZu}><Symbol art="haken" />{t('schuhkarton.fertig')}</button></footer>
    </div>
  );
}
