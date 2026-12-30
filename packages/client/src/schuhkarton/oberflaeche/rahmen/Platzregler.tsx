/**
 * Wie viele mitspielen: antippen, oder von der Auswahl aus nach links und rechts ziehen. Der Knauf hängt am Finger, zuckt bei jeder Zahl und
 * rastet beim Loslassen auf der nächsten ein. Gezogen wird überall auf der Leiste, nicht nur auf dem Knauf: Der ist kleiner als ein Daumen.
 */
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';

import { PLAETZE, type Plaetze } from '@brauweg/schuhkarton-kern/jagd/protokoll';

import { t } from '../../../i18n';
import { fuehle } from '../fuehlbar';

/** Darunter ist es noch ein Tippen (Punkte). */
const RUHIG = 6;
/** Ein kurzer Wisch springt eine Zahl weiter, auch wenn er nicht bis zur Hälfte reicht (Millisekunden, Punkte). */
const WISCH = { dauer: 260, weg: 14 } as const;
/** So lange gilt die eigene Wahl, bis der Server sie bestätigt; danach steht wieder da, was er sagt. */
const WARTET = 1500;

/** Wo der Knauf steht, gezählt in Zahlen ab der ersten. Über den Rand hinaus gibt er nur noch wenig nach. */
export function knaufort(von: number, schritte: number, erste: number): number {
  const letzte = PLAETZE.length - 1, ort = von + schritte;
  return ort < erste ? erste - (erste - ort) * 0.22 : ort > letzte ? letzte + (ort - letzte) * 0.22 : ort;
}
/** Auf welcher Zahl er einrastet. */
export function raste(von: number, schritte: number, erste: number, wisch: boolean): number {
  const nah = Math.round(von + schritte), ziel = wisch && nah === von ? von + Math.sign(schritte) : nah;
  return Math.max(erste, Math.min(PLAETZE.length - 1, ziel));
}

export function Platzregler({ plaetze, mindestens, gesperrt, onWahl }: {
  plaetze: Plaetze;
  /** So viele sind schon da; weniger Plätze gehen nicht. */
  mindestens: number;
  gesperrt: boolean;
  onWahl: (n: Plaetze) => void;
}): ReactNode {
  const [ort, setOrt] = useState<number | null>(null), [wunsch, setWunsch] = useState<Plaetze | null>(null);
  const zug = useRef<{ zeiger: number; x: number; um: number; von: number; breit: number; zieht: boolean; zuletzt: number } | null>(null), gezogen = useRef(false);
  const erste = Math.max(0, PLAETZE.findIndex((n) => n >= mindestens)), steht = PLAETZE.indexOf(wunsch ?? plaetze);
  useEffect(() => { setWunsch(null); }, [plaetze]);
  useEffect(() => {
    if (wunsch === null) return;
    const uhr = setTimeout(() => setWunsch(null), WARTET);
    return () => clearTimeout(uhr);
  }, [wunsch]);

  const waehle = (nr: number): void => {
    const n = PLAETZE[nr];
    if (n === undefined || nr < erste || gesperrt || nr === steht) return;
    setWunsch(n);
    onWahl(n);
  };
  const runter = (e: PointerEvent<HTMLDivElement>): void => {
    gezogen.current = false;
    if (gesperrt || zug.current || (e.pointerType === 'mouse' && e.button !== 0)) return;
    // Mitten im Zug kann der Server eine andere Zahl melden: Gerechnet wird von der, bei der man losgezogen ist.
    zug.current = { zeiger: e.pointerId, x: e.clientX, um: e.timeStamp, von: steht, breit: e.currentTarget.getBoundingClientRect().width / PLAETZE.length || 1, zieht: false, zuletzt: steht };
  };
  const zieh = (e: PointerEvent<HTMLDivElement>): void => {
    const z = zug.current;
    if (!z || z.zeiger !== e.pointerId) return;
    const dx = e.clientX - z.x;
    if (!z.zieht) {
      if (Math.abs(dx) < RUHIG) return;
      z.zieht = gezogen.current = true;
      e.currentTarget.setPointerCapture?.(e.pointerId);
    }
    const neu = knaufort(z.von, dx / z.breit, erste), nah = Math.round(neu);
    if (nah !== z.zuletzt) { z.zuletzt = nah; fuehle('druck'); }
    setOrt(neu);
  };
  const los = (e: PointerEvent<HTMLDivElement>, abgebrochen: boolean): void => {
    const z = zug.current;
    if (!z || z.zeiger !== e.pointerId) return;
    zug.current = null;
    if (!z.zieht) return;
    setOrt(null);
    const dx = e.clientX - z.x;
    if (!abgebrochen) waehle(raste(z.von, dx / z.breit, erste, e.timeStamp - z.um < WISCH.dauer && Math.abs(dx) > WISCH.weg));
  };
  const taste = (e: KeyboardEvent): void => {
    const hin = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (hin) { e.preventDefault(); waehle(steht + hin); }
  };
  const jetzt = ort ?? steht;
  return (
    <div className="sk-platzregler" role="radiogroup" aria-label={t('schuhkarton.plaetze')} aria-disabled={gesperrt || undefined} data-zieht={ort !== null || undefined} style={{ '--ort': jetzt, '--zahl': PLAETZE.length } as CSSProperties}
      onPointerDown={runter} onPointerMove={zieh} onPointerUp={(e) => los(e, false)} onPointerCancel={(e) => los(e, true)} onKeyDown={taste}
      onClickCapture={(e) => { if (gezogen.current) { gezogen.current = false; e.stopPropagation(); } }}>
      <i aria-hidden="true" />
      {PLAETZE.map((n, i) => (
        <button key={n} type="button" role="radio" aria-checked={i === steht} data-an={i === Math.round(jetzt) || undefined} disabled={gesperrt || i < erste} onClick={() => waehle(i)}>{n}</button>
      ))}
    </div>
  );
}
