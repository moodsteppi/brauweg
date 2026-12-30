/**
 * Die Übung: eine Bühne aus Papier, von der Seite gesehen, mit denselben Knöpfen wie im Spiel. Gerechnet wird in uebungslauf.ts,
 * hier wird nur gezeichnet und weitergereicht, was der Daumen tut.
 */
import { useCallback, useEffect, useReducer, useRef, useState, type PointerEvent, type ReactNode } from 'react';

import type { KnackZug, Rolle } from '@brauweg/schuhkarton-kern/jagd/typen';

import { t } from '../../../i18n';
import { tf } from '../../../i18n/einsetzen';
import { fuehle } from '../../oberflaeche/fuehlbar';
import { Knackspiel } from '../knackspiel/Knackspiel';
import type { Zeiger } from '../eingabe/alien';
import { menschZeigt } from '../eingabe/mensch';
import { Nachlauf } from '../eingabe/nachlauf';
import { useSteuerung } from '../eingabe/steuerung';
import { AlienBuehne, MenschBuehne, zeigtAuf, type Kamera } from './Buehne';
import type { Ton } from './hinweis';
import './jagd.css';
import './rahmen.css';
import { AlienKnoepfe, MenschKnoepfe } from './Knoepfe';
import { hatKnopf } from './tun';
import { verbindeTasten, type Tasten } from './tasten';
import { AlienUebung, MenschUebung, UEBUNGSPAUSE, UEBUNGSZEIT, type Ausgang } from './uebungslauf';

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

function Rahmen({ rolle, n, von, zeit, ausgang, satz, ton, danachSpiel, onNochmal, onFertig, children }: {
  rolle: Rolle; n: number; von: number; zeit: number; ausgang: Ausgang; satz: string; ton: Ton;
  danachSpiel: boolean; onNochmal: () => void; onFertig: () => void; children: ReactNode;
}): ReactNode {
  return (
    <div className="skj-schirm skj-uebung" data-rolle={rolle} role="dialog" aria-modal="true" aria-label={t('schuhkarton.jagd.uebung')}>
      {children}
      <div className="skj-ebene">
        <p className="skj-schrittzahl">
          <b>{tf('schuhkarton.jagd.uebung.schritt', { n: Math.min(n + 1, von), von })}</b>
          <i aria-hidden="true"><i style={{ transform: `scaleX(${1 - Math.min(1, zeit / UEBUNGSZEIT)})` }} /></i>
        </p>
        {!ausgang && <button type="button" className="skj-raus" onClick={onFertig}>{t('schuhkarton.ueberspringen')}</button>}
        {!ausgang && satz !== '' && <p key={satz} className="skj-hinweis" data-ton={ton} role="status"><span>{satz}</span></p>}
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
  const [u] = useState(() => new MenschUebung());
  const zeit = useCallback(() => u.zeit, [u]), knacke = useCallback((zug: KnackZug) => u.knacke(zug), [u]);
  const buehne = useRef<HTMLDivElement>(null);
  /** Wie im Spiel: Wer den Finger wegzieht, läuft weg, und die Bühne übernimmt ihn. */
  const laufeWeg = (e: PointerEvent, ab: { x: number; y: number }): void => {
    buehne.current?.dispatchEvent(new window.PointerEvent('pointerdown', { bubbles: true, pointerId: e.pointerId, pointerType: e.pointerType, clientX: ab.x, clientY: ab.y, isPrimary: e.isPrimary }));
  };
  const eingabe = useRef({ springen: false, unten: new Set<string>(), stick: null as null | { id: number; x: number; y: number; dx: number; dy: number } });
  const kamera = useRef<Kamera | null>(null);
  // Dem Finger nach, wenn man so steuert: dieselbe Eingabe wie im Spiel, nur rechnet die flache Bühne die Stelle um.
  const mitFinger = useSteuerung('mensch') === 'finger', [lauf] = useState(() => new Nachlauf()), finger = useRef<Zeiger | null>(null);
  const zeigt = (z: Zeiger): ReturnType<typeof zeigtAuf> | null => kamera.current && zeigtAuf(buehne.current!, kamera.current, z, u.figur);
  useEffect(() => {
    if (!mitFinger) return;
    const e = menschZeigt(buehne.current!, {
      drehen: () => undefined,
      zeiger: (z) => { finger.current = z; },
      geheZu: (z) => { const p = zeigt(z); if (p) lauf.geheZu(p); },
      // Hier steht die Kamera fest, also führt der Finger überall.
    }, 1);
    return () => { e.entsorgen(); lauf.halt(); };
  }, [mitFinger]);
  useLauf((dt) => {
    const { springen, unten, stick } = eingabe.current;
    let x = 0, z = 0;
    for (const code of unten) { x += LAUFTASTEN[code]![0]; z += LAUFTASTEN[code]![1]; }
    if (stick) { x = stick.dx / STICK; z = stick.dy / STICK; }
    const l = Math.max(1, Math.hypot(x, z));
    if (x || z || u.gang) lauf.halt();
    else if (mitFinger) ({ x, z } = lauf.richtung(u.figur, finger.current && zeigt(finger.current), false, dt));
    u.schritt(dt, { x: x / l, z: z / l, springen });
  });
  useWeiter(u.n);

  const tun = (): void => { fuehle('halten'); u.tun(); };
  const springen = (an: boolean): void => { if (an) fuehle('druck'); eingabe.current.springen = an; };
  const tasten = useRef<Tasten | null>(null);
  tasten.current = { tun, springen, horchen: () => undefined, karte: () => undefined, zurueck: onFertig, ziffer: () => false };
  useEffect(() => verbindeTasten(() => tasten.current!), []);
  useEffect(() => {
    const { unten } = eingabe.current;
    const runter = (e: KeyboardEvent): void => {
      if (LAUFTASTEN[e.code] && !e.ctrlKey && !e.metaKey && !e.altKey) { unten.add(e.code); e.preventDefault(); }
    };
    const hoch = (e: KeyboardEvent): void => { unten.delete(e.code); };
    const weg = (): void => { unten.clear(); };
    window.addEventListener('keydown', runter); window.addEventListener('keyup', hoch); window.addEventListener('blur', weg);
    return () => { window.removeEventListener('keydown', runter); window.removeEventListener('keyup', hoch); window.removeEventListener('blur', weg); };
  }, []);

  const tat = u.tat(), stelle = u.ausgang ? null : u.stelle, stick = eingabe.current.stick, ton: Ton = u.zuruf ? (u.zuruf.text === 'gehoert' || u.zuruf.text === 'gequietscht' ? 'warnung' : 'wichtig') : u.aufgabe === 'verstecken' ? 'gross' : u.aufgabe === 'stillhalten' ? 'wichtig' : 'ruhig';
  // Beim Knacken steht der Satz auf der Karte, und unterwegs gibt es nichts zu tun.
  const satz = stelle || u.gang ? '' : u.klettert ? t('schuhkarton.jagd.hinweis.klettern') : t(`schuhkarton.jagd.uebung.${u.zuruf?.text ?? u.aufgabe}`);
  return (
    <Rahmen rolle="mensch" n={u.n} von={u.aufgaben.length} zeit={u.zeit} ausgang={u.ausgang} danachSpiel={danachSpiel} onNochmal={onNochmal} onFertig={onFertig} satz={satz} ton={ton}>
      <div ref={buehne} className="skj-buehne" role="img" aria-label={t('schuhkarton.jagd.uebung.buehne')}
        onPointerDown={(e) => {
          if (mitFinger || eingabe.current.stick || e.button > 0) return;
          try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* Der Finger ist schon wieder weg. */ }
          eingabe.current.stick = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
        }}
        onPointerMove={(e) => { const s = eingabe.current.stick; if (s?.id === e.pointerId) { s.dx = e.clientX - s.x; s.dy = e.clientY - s.y; } }}
        onLostPointerCapture={(e) => { if (eingabe.current.stick?.id === e.pointerId) eingabe.current.stick = null; }}
        onPointerUp={(e) => { if (eingabe.current.stick?.id === e.pointerId) eingabe.current.stick = null; }}>
        <MenschBuehne u={u} kamera={kamera} ziel={lauf.ziel} />
      </div>
      {stelle && <Knackspiel stelle={stelle} zeit={zeit} schicke={knacke} onWeg={laufeWeg} onAbbrechen={() => u.lasse()} />}
      {!u.ausgang && !stelle && (
        <div className="skj-ebene">
          {!mitFinger && <Stickbild dx={stick?.dx ?? 0} dy={stick?.dy ?? 0} />}
          <MenschKnoepfe mensch={{ tat, frei: tat.art !== 'unterwegs' }} zug={u.zug} onDruck={(an) => { if (an && hatKnopf(tat.art)) tun(); else springen(an); }} />
        </div>
      )}
    </Rahmen>
  );
}
/** Zeigt, wo der linke Daumen hingehört. Er darf überall aufsetzen; am PC stehen die Tasten daneben. */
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
  useLauf((dt) => u.schritt(dt));
  useWeiter(u.n);
  const spuere = (tu: () => void) => (): void => { fuehle('halten'); tu(); };
  const greifen = spuere(() => { if (u.davor) u.repariere(); else u.greifeHier(); }), schlag = spuere(() => u.schlage()), horchen = spuere(() => u.horche());
  const tasten = useRef<Tasten | null>(null);
  tasten.current = { tun: greifen, springen: (an) => { if (an) schlag(); }, horchen, karte: () => undefined, zurueck: onFertig, ziffer: () => false };
  useEffect(() => verbindeTasten(() => tasten.current!), []);
  return (
    <Rahmen rolle="alien" n={u.n} von={u.aufgaben.length} zeit={u.zeit} ausgang={u.ausgang} danachSpiel={danachSpiel} onNochmal={onNochmal} onFertig={onFertig}
      satz={t(`schuhkarton.jagd.uebung.${u.satz}`)} ton="ruhig">
      <AlienBuehne u={u} />
      {!u.ausgang && (
        <div className="skj-ebene" data-aufgabe={u.aufgabe}>
          <AlienKnoepfe alien={{ uebersicht: false, voll: u.voll, davor: u.davor ? 'schalter' : null, faust: u.pause > 0 ? 1 - u.pause / UEBUNGSPAUSE : null, faustlos: null, horchen: null, taub: null }} onGreifen={greifen} onSchlag={schlag} onHorchen={horchen} />
        </div>
      )}
    </Rahmen>
  );
}

export function Uebung({ rolle, danachSpiel = false, onFertig }: { rolle: Rolle; danachSpiel?: boolean; onFertig: () => void }): ReactNode {
  const [mal, setMal] = useState(0), Seite = rolle === 'alien' ? AlienSeite : MenschSeite;
  return <Seite key={mal} danachSpiel={danachSpiel} onNochmal={() => setMal((n) => n + 1)} onFertig={onFertig} />;
}
