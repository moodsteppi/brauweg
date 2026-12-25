/**
 * Die Übung: eine Bühne aus Papier, von der Seite gesehen, mit denselben Knöpfen wie im Spiel. Gerechnet wird in uebungslauf.ts,
 * hier wird nur gezeichnet und weitergereicht, was der Daumen tut.
 */
import { useCallback, useEffect, useReducer, useRef, useState, type ReactNode } from 'react';

import type { BauwerkArt, Rolle } from '@brauweg/schuhkarton-kern/jagd/typen';
import { GLASWERTE } from '@brauweg/schuhkarton-kern/jagd/werte';

import { t } from '../../../i18n';
import { tf } from '../../../i18n/einsetzen';
import { beimDruck } from '../../oberflaeche/druck';
import { fuehle } from '../../oberflaeche/fuehlbar';
import { Baurad } from './Baurad';
import { Klopfbild, RufBild } from './Bilder';
import { AlienBuehne, MenschBuehne, type Kamera } from './Buehne';
import type { Hinweis, Ton } from './hinweis';
import './jagd.css';
import './rahmen.css';
import type { MenschLage } from './lage';
import { Habe, Knoepfe } from './MenschTeil';
import { verbindeTasten, type Tasten } from './tasten';
import { hinweisSatz } from './texte';
import { AlienUebung, KESSELTIPPS, MenschUebung, UEBUNGSZEIT, type Ausgang } from './uebungslauf';

const DT = 1 / 60;

/** Rechnet mit festen Schritten, zeichnet mit jedem Bild. Ein Gerät, das kurz hängt, holt nur ein Viertel Sekunde nach. */
function useLauf(schritt: (dt: number) => void): void {
  const jetzt = useRef(schritt), [, zeichne] = useReducer((n: number) => n + 1, 0);
  jetzt.current = schritt;
  useEffect(() => {
    let vorher = performance.now(), rest = 0, bild = 0;
    const lauf = (zeit: number): void => {
      rest += Math.min(0.25, Math.max(0, (zeit - vorher) / 1000));
      vorher = zeit;
      for (; rest >= DT; rest -= DT) jetzt.current(DT);
      zeichne();
      bild = requestAnimationFrame(lauf);
    };
    bild = requestAnimationFrame(lauf);
    return () => cancelAnimationFrame(bild);
  }, []);
}
/** Spürbar weiter: Jede geschaffte Aufgabe kommt auch in der Hand an. */
function useWeiter(n: number): void {
  const vorher = useRef(n);
  useEffect(() => { if (n > vorher.current) fuehle('erfuellt'); vorher.current = n; }, [n]);
}

function Rahmen({ rolle, n, von, zeit, ausgang, satz, ton, bild, danachSpiel, onNochmal, onFertig, children }: {
  rolle: Rolle; n: number; von: number; zeit: number; ausgang: Ausgang; satz: string; ton: Ton; bild?: ReactNode;
  danachSpiel: boolean; onNochmal: () => void; onFertig: () => void; children: ReactNode;
}): ReactNode {
  return (
    <div className="skj-schirm skj-uebung" data-rolle={rolle} role="dialog" aria-modal="true" aria-label={t('schuhkarton.jagd.uebung')}>
      {children}
      <div className="skj-ebene">
        <p className="skj-pille skj-schrittzahl">
          <b>{tf('schuhkarton.jagd.uebung.schritt', { n: Math.min(n + 1, von), von })}</b>
          <i aria-hidden="true"><i style={{ transform: `scaleX(${1 - Math.min(1, zeit / UEBUNGSZEIT)})` }} /></i>
        </p>
        {!ausgang && <button type="button" className="skj-raus" onClick={onFertig}>{t('schuhkarton.ueberspringen')}</button>}
        {!ausgang && <p key={satz} className="skj-hinweis" data-ton={ton} role="status">{bild}<span>{satz}</span></p>}
      </div>
      {ausgang && (
        <div className="skj-schluss">
          <div>
            <h2 role="status">{t(`schuhkarton.jagd.uebung.${ausgang}`)}</h2>
            <button type="button" className="sk-haupt" autoFocus onClick={onFertig}>{danachSpiel ? t('schuhkarton.losSpielen') : t('schuhkarton.fertig')}</button>
            <button type="button" onClick={onNochmal}>{t('schuhkarton.jagd.uebung.nochmal')}</button>
          </div>
        </div>
      )}
      <p className="sk-quer">{t('schuhkarton.spiel.quer')}</p>
    </div>
  );
}

// ---------------------------------------------------------------- Mensch

const LAUFTASTEN: Record<string, readonly [number, number]> = {
  KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
};
/** So weit muss der Daumen ziehen, bis die Figur voll läuft. */
const STICK = 46;

type Seite = { danachSpiel: boolean; onNochmal: () => void; onFertig: () => void };

function MenschSeite({ danachSpiel, onNochmal, onFertig }: Seite): ReactNode {
  const [u] = useState(() => new MenschUebung()), [rad, setRad] = useState(false);
  const eingabe = useRef({ springen: false, tun: false, unten: new Set<string>(), stick: null as null | { id: number; x: number; y: number; dx: number; dy: number } });
  const kamera = useRef<Kamera | null>(null);
  useLauf((dt) => {
    const { springen, tun, unten, stick } = eingabe.current;
    let x = 0, z = 0;
    for (const code of unten) { x += LAUFTASTEN[code]![0]; z += LAUFTASTEN[code]![1]; }
    if (stick) { x = stick.dx / STICK; z = stick.dy / STICK; }
    u.schritt(dt, { x: Math.max(-1, Math.min(1, x)), z: Math.max(-1, Math.min(1, z)), springen, tun });
  });
  useWeiter(u.n);

  const bauen = (): void => { if (u.darfWaehlen) { fuehle('druck'); setRad((r) => !r); } else fuehle('gesperrt'); };
  const waehle = (art: BauwerkArt): void => {
    if (art !== 'leiter') { fuehle('gesperrt'); return; }
    fuehle('halten'); u.waehle(); setRad(false);
  };
  const tasten = useRef<Tasten | null>(null);
  tasten.current = {
    bauen, zeichen: () => {}, zurueck: () => { if (rad) setRad(false); else onFertig(); },
    tun: (an) => { eingabe.current.tun = an; }, springen: (an) => { eingabe.current.springen = an; },
    ziffer: (n) => { const plan = rad ? u.plaene()[n - 1] : undefined; if (plan) waehle(plan.art); return plan !== undefined; },
  };
  useEffect(() => verbindeTasten(() => tasten.current!), []);
  useEffect(() => {
    const { unten } = eingabe.current;
    const runter = (e: KeyboardEvent): void => { if (LAUFTASTEN[e.code] && !e.ctrlKey && !e.metaKey && !e.altKey) { unten.add(e.code); e.preventDefault(); } };
    const hoch = (e: KeyboardEvent): void => { unten.delete(e.code); }, weg = (): void => unten.clear();
    window.addEventListener('keydown', runter); window.addEventListener('keyup', hoch); window.addEventListener('blur', weg);
    return () => { window.removeEventListener('keydown', runter); window.removeEventListener('keyup', hoch); window.removeEventListener('blur', weg); };
  }, []);

  const tat = u.tat(), f = u.figur, stick = eingabe.current.stick;
  const mensch: MenschLage = {
    id: 0, leben: GLASWERTE.leben, drin: true, tasche: u.tasche, haende: f.haende, knoepfe: 0, tat, zeichen: null,
    plaene: u.plaene(), bauenVoll: false, frei: true, automat: null, schilder: [],
  };
  const ruf: Hinweis | null = u.ruf && { text: u.ruf.text, ton: u.ruf.text === 'gleichWeg' ? 'ruf' : 'gross' };
  return (
    <Rahmen rolle="mensch" n={u.n} von={u.aufgaben.length} zeit={u.zeit} ausgang={u.ausgang} danachSpiel={danachSpiel} onNochmal={onNochmal} onFertig={onFertig}
      satz={ruf ? hinweisSatz(ruf) : t(`schuhkarton.jagd.uebung.${u.aufgabe}`)} ton={ruf?.ton ?? 'ruhig'}>
      <div className="skj-buehne" role="img" aria-label={t('schuhkarton.jagd.uebung.buehne')}
        onPointerDown={(e) => {
          if (eingabe.current.stick || e.button > 0) return;
          try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* Der Finger ist schon wieder weg. */ }
          eingabe.current.stick = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
        }}
        onPointerMove={(e) => { const s = eingabe.current.stick; if (s?.id === e.pointerId) { s.dx = e.clientX - s.x; s.dy = e.clientY - s.y; } }}
        onLostPointerCapture={(e) => { if (eingabe.current.stick?.id === e.pointerId) eingabe.current.stick = null; }}
        onPointerUp={(e) => { if (eingabe.current.stick?.id === e.pointerId) eingabe.current.stick = null; }}>
        <MenschBuehne u={u} kamera={kamera} />
      </div>
      {!u.ausgang && (
        <div className="skj-ebene" data-feld={rad ? 'baurad' : undefined} data-ruft={u.darfWaehlen && !rad ? 'bauen' : undefined}>
          {!rad && <Stickbild dx={stick?.dx ?? 0} dy={stick?.dy ?? 0} />}
          <Habe tasche={u.tasche} haende={f.haende} knoepfe={0} />
          {rad ? <Baurad plaene={mensch.plaene} voll={false} onWahl={waehle} onZu={bauen} />
            : <Knoepfe mensch={mensch} geist={null} zeichenOffen={false} onTun={(an) => { eingabe.current.tun = an; }} onSpringen={(an) => { eingabe.current.springen = an; }} onBauen={bauen} onZeichenUm={null} onZeichen={() => {}} />}
        </div>
      )}
    </Rahmen>
  );
}
/** Zeigt, wo der linke Daumen hingehört. Er darf überall aufsetzen; am PC stehen die vier Tasten daneben. */
function Stickbild({ dx, dy }: { dx: number; dy: number }): ReactNode {
  const l = Math.max(1, Math.hypot(dx, dy) / STICK);
  return (
    <div className="skj-stick" aria-hidden="true">
      <i style={{ transform: `translate(${(dx / l) * 0.7}px, ${(dy / l) * 0.7}px)` }} />
      <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>
    </div>
  );
}

// ---------------------------------------------------------------- Alien

function AlienSeite({ danachSpiel, onNochmal, onFertig }: Seite): ReactNode {
  const [u] = useState(() => new AlienUebung());
  const eingabe = useRef({ hand: null as null | { x: number; y: number }, greift: false });
  useLauf((dt) => u.schritt(dt, eingabe.current));
  useWeiter(u.n);
  const klopfe = (): void => fuehle(u.klopfe() ? 'halten' : 'gesperrt');
  const tasten = useRef<Tasten | null>(null);
  tasten.current = {
    bauen: () => {}, zeichen: () => {}, tun: () => {}, springen: () => {}, zurueck: onFertig,
    ziffer: (n) => { if (n !== 1 || u.aufgabe !== 'klopfen') return false; klopfe(); return true; },
  };
  useEffect(() => verbindeTasten(() => tasten.current!), []);
  const lass = useCallback((): void => { eingabe.current.greift = false; }, []);
  const ruft = u.aufgabe === 'kessel' && !u.amKessel;
  return (
    <Rahmen rolle="alien" n={u.n} von={u.aufgaben.length} zeit={u.zeit} ausgang={u.ausgang} danachSpiel={danachSpiel} onNochmal={onNochmal} onFertig={onFertig}
      satz={ruft ? t('schuhkarton.jagd.hinweis.kessel') : t(`schuhkarton.jagd.uebung.${u.aufgabe}`)} ton={ruft ? 'ruf' : 'ruhig'} bild={ruft && <RufBild spiel="kessel" />}>
      <AlienBuehne u={u} onHand={(ort, greift) => { eingabe.current.hand = ort; if (greift !== undefined) eingabe.current.greift = greift; }} onLos={lass} />
      {!u.ausgang && u.aufgabe === 'klopfen' && (
        <div className="skj-ebene"><div className="skj-knoepfe">
          <button type="button" className="skj-schlag" data-bereit {...beimDruck(klopfe)}><Klopfbild /><b>{t('schuhkarton.jagd.klopfen')}</b><kbd>1</kbd></button>
        </div></div>
      )}
      {u.amKessel && (
        <div className="skj-kessel">
          <button type="button" aria-label={t('schuhkarton.jagd.uebung.kessel')} {...beimDruck(() => { fuehle('druck'); u.tippeKessel(); })}><RufBild spiel="kessel" /></button>
          <p aria-hidden="true">{Array.from({ length: KESSELTIPPS }, (_, i) => <i key={i} data-an={i < u.getippt || undefined} />)}</p>
        </div>
      )}
    </Rahmen>
  );
}

export function Uebung({ rolle, danachSpiel = false, onFertig }: { rolle: Rolle; danachSpiel?: boolean; onFertig: () => void }): ReactNode {
  const [mal, setMal] = useState(0), Seite = rolle === 'alien' ? AlienSeite : MenschSeite;
  return <Seite key={mal} danachSpiel={danachSpiel} onNochmal={() => setMal((n) => n + 1)} onFertig={onFertig} />;
}
