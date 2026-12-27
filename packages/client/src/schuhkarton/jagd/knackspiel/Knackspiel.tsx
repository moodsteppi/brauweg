/**
 * Die Karte zum Knacken: vier kurze Spiele, die über dem unteren Rand des Bildes liegen. Das Haus bleibt darüber frei, denn wer hier
 * tippt, muss die Hand kommen sehen. Gewertet wird im Server; was man drückt, zeigt die Karte sofort (knackbuch.ts).
 *
 * Weglaufen bricht ab. Damit das auch geht, wenn der Daumen auf der Karte liegt, wird aus einem Zug mit dem Finger wieder Laufen: Die
 * Karte gibt ihn an die Spielfläche darunter ab (`onWeg`). Am PC knacken Leertaste und Pfeile, gelaufen wird mit WASD.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react';

import { drehung, zeigerOrt } from '@brauweg/schuhkarton-kern/jagd/knackspiele';
import type { KnackZug, Richtung, SchlossAufgabe, SchraubenAufgabe, Seite } from '@brauweg/schuhkarton-kern/jagd/typen';
import { KNACK } from '@brauweg/schuhkarton-kern/jagd/werte';

import { t } from '../../../i18n';
import { FARBE } from '../../farben';
import { fuehle } from '../../oberflaeche/fuehlbar';
import { useBilder } from '../minispiele/Buehne';
import { Knackbuch, type Knackbild, type Knackstelle, type Regung } from './knackbuch';
import './knackspiel.css';

/** So weit (px) darf der Finger beim Tippen rutschen; darüber hinaus will jemand weg. */
const WEG_PX = 44;
const GRUEN = '#6fae4e', RAND = { stroke: FARBE.tinte, strokeWidth: 4, strokeLinejoin: 'round', strokeLinecap: 'round' } as const;

export interface KnackspielProps {
  stelle: Knackstelle;
  /** Die Serverzeit, wie sie gerade auf dem Bildschirm steht. */
  zeit: () => number;
  schicke: (zug: KnackZug) => number;
  /** Der Finger will laufen: Die Spielfläche übernimmt ihn dort, wo er aufgesetzt hat. */
  onWeg?: (e: PointerEvent, ab: { x: number; y: number }) => void;
}

// ---------------------------------------------------------------- Teile

/** Ein Vorhängeschloss; der Bügel springt mit `auf` hoch. */
const Schlossbild = ({ x, y, s, auf }: { x: number; y: number; s: number; auf: number }): ReactNode => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path className="skk-buegel" style={{ transform: `translateY(${-auf * 13}px)` }} d="M-15 2V-14a15 15 0 0 1 30 0V2" fill="none" stroke={FARBE.tinte} strokeWidth="13" />
    <path className="skk-buegel" style={{ transform: `translateY(${-auf * 13}px)` }} d="M-15 2V-14a15 15 0 0 1 30 0V2" fill="none" stroke="#b9c2c6" strokeWidth="6" />
    <rect x="-25" y="-2" width="50" height="40" rx="8" fill={FARBE.senf} {...RAND} />
    <path d="M0 12a5 5 0 0 1 3 9l2 8H-5l2-8a5 5 0 0 1 3-9Z" fill={FARBE.tinte} />
  </g>
);

/** Das grüne Feld der Bahn und die Zacken an seinen Rändern: Es ist auch ohne Farbe zu finden. */
const BAHN = { x: 104, b: 280, y: 42, h: 46 } as const;
function Schloss({ aufgabe: a, bild, zeit }: { aufgabe: SchlossAufgabe; bild: Knackbild; zeit: () => number }): ReactNode {
  const dietrich = useRef<SVGGElement>(null), steht = useRef<number | null>(null);
  useBilder(() => {
    // Nach einem Treffer oder Fehler bleibt der Dietrich kurz, wo er war: So sieht man, woran es lag.
    if (!bild.wartet && !bild.gesperrt) steht.current = null; else steht.current ??= zeigerOrt(a, zeit());
    const ort = steht.current ?? zeigerOrt(a, zeit());
    dietrich.current?.setAttribute('transform', `translate(${(BAHN.x + ort * BAHN.b).toFixed(1)} ${BAHN.y})`);
  });
  const von = BAHN.x + a.von * BAHN.b, breit = (a.bis - a.von) * BAHN.b;
  return (
    <svg className="skk-bild" viewBox="0 0 400 130" aria-hidden="true">
      <Schlossbild x={48} y={58} s={1.25} auf={bild.wartet ? 1 : 0} />
      <rect x={BAHN.x - 8} y={BAHN.y} width={BAHN.b + 16} height={BAHN.h} rx="14" fill="#d8c49b" {...RAND} />
      <rect className="skk-feld" x={von} y={BAHN.y + 2} width={breit} height={BAHN.h - 4} rx="7" fill={GRUEN} />
      <path d={`M${von} ${BAHN.y - 9}v10M${von + breit} ${BAHN.y - 9}v10M${von} ${BAHN.y + BAHN.h - 1}v10M${von + breit} ${BAHN.y + BAHN.h - 1}v10`} {...RAND} stroke="#2f6123" strokeWidth="5" />
      <g ref={dietrich}>
        <path d={`M0 -14V${BAHN.h + 16}`} {...RAND} strokeWidth="13" /><path d={`M0 -14V${BAHN.h + 16}`} {...RAND} stroke={FARBE.creme} strokeWidth="6" />
        <circle cy={BAHN.h + 22} r="11" fill={FARBE.terrakotta} {...RAND} />
      </g>
    </svg>
  );
}

const SCHEIBE = { x: 200, y: 66, r: 48 } as const, UMFANG = 2 * Math.PI * SCHEIBE.r;
function Schraube({ aufgabe: a, bild, zeit }: { aufgabe: SchraubenAufgabe; bild: Knackbild; zeit: () => number }): ReactNode {
  const kopf = useRef<SVGGElement>(null), steht = useRef(0);
  useBilder(() => {
    if (!bild.wartet) steht.current = Math.min(1, drehung(a, zeit()));
    kopf.current?.setAttribute('transform', `translate(${SCHEIBE.x} ${SCHEIBE.y}) rotate(${(steht.current * 360).toFixed(1)})`);
  });
  return (
    <svg className="skk-bild" viewBox="0 0 400 130" aria-hidden="true">
      <g transform={`rotate(-90 ${SCHEIBE.x} ${SCHEIBE.y})`} fill="none">
        <circle cx={SCHEIBE.x} cy={SCHEIBE.y} r={SCHEIBE.r} stroke={FARBE.tinte} strokeWidth="25" /><circle cx={SCHEIBE.x} cy={SCHEIBE.y} r={SCHEIBE.r} stroke="#d8c49b" strokeWidth="18" />
        <circle className="skk-feld" cx={SCHEIBE.x} cy={SCHEIBE.y} r={SCHEIBE.r} stroke={GRUEN} strokeWidth="18" strokeDasharray={`${(a.bis - a.von) * UMFANG} ${UMFANG}`} strokeDashoffset={-a.von * UMFANG} />
      </g>
      <path d="M200 0v14" {...RAND} />
      <g ref={kopf} transform={`translate(${SCHEIBE.x} ${SCHEIBE.y})`}>
        <circle r="33" fill="#b9c2c6" {...RAND} /><path d="M-20 0H20M0 -20V20" {...RAND} strokeWidth="9" />
        {/* Der Zeiger liegt über dem Ring: Er muss im Grünen stehen, wenn man loslässt. */}
        <path d="M0 -30V-60" {...RAND} strokeWidth="13" /><path d="M0 -30V-60" {...RAND} stroke={FARBE.creme} strokeWidth="6" />
      </g>
      <path d="M296 40q26 26 0 52m0 0l2 -17m-2 17l17 -4" fill="none" {...RAND} strokeWidth="6" /><path d="M104 92q-26 -26 0 -52m0 0l-2 17m2 -17l-17 4" fill="none" {...RAND} strokeWidth="6" />
    </svg>
  );
}

const DREHUNG: Record<Richtung, number> = { hoch: 0, rechts: 90, runter: 180, links: 270 };
const Pfeil = ({ wohin }: { wohin: Richtung }): ReactNode => (
  <svg className="skk-pfeil" viewBox="0 0 48 48" aria-hidden="true"><path style={{ transform: `rotate(${DREHUNG[wohin]}deg)` }} d="M24 5 42 25H31V43H17V25H6Z" fill={FARBE.creme} {...RAND} /></svg>
);
/** In dieser Reihenfolge liegen die Pfeiltasten auch auf dem Tisch. */
const TASTENFELD: readonly Richtung[] = ['links', 'runter', 'hoch', 'rechts'];
const PFEILTASTE: Record<string, Richtung> = { ArrowUp: 'hoch', ArrowDown: 'runter', ArrowLeft: 'links', ArrowRight: 'rechts' };

// ---------------------------------------------------------------- Karte

export function Knackspiel({ stelle, zeit, schicke, onWeg }: KnackspielProps): ReactNode {
  const schickt = useRef(schicke), [, zeichne] = useState(0);
  schickt.current = schicke;
  const buch = useMemo(() => new Knackbuch((zug) => schickt.current(zug)), []);
  // Schon beim Zeichnen, nicht danach: Sonst stünde für ein Bild noch das alte Schloss da.
  useMemo(() => buch.sicht(stelle, zeit()), [buch, stelle, zeit]);
  const [regung, setRegung] = useState<{ art: 'gut' | 'fehler'; nr: number } | null>(null);

  const zeige = useCallback((r: Regung): void => {
    if (r) { fuehle(r === 'gut' ? 'druck' : 'gesperrt'); setRegung((alt) => ({ art: r, nr: (alt?.nr ?? 0) + 1 })); }
    zeichne((n) => n + 1);
  }, []);
  const ziehe = useCallback((zug: KnackZug): void => zeige(buch.zug(zug, zeit())), [buch, zeige, zeit]);

  const bild = buch.bild(zeit())!, { aufgabe } = bild, { art } = aufgabe;
  /** Finger oder Taste liegt auf der Schraube. */
  const haelt = useRef(false);
  const druecke = useCallback((an: boolean): void => {
    haelt.current = an;
    const jetzt = zeit(), a = buch.bild(jetzt)?.aufgabe;
    if (a?.art === 'schloss' && an) ziehe({ spiel: 'schloss', um: jetzt });
    if (a?.art === 'schraube' && !an && a.haeltSeit !== null) ziehe({ spiel: 'schraube', haelt: false, um: jetzt });
  }, [buch, ziehe, zeit]);
  useBilder(() => {
    const jetzt = zeit(), r = buch.schritt(jetzt), a = buch.bild(jetzt)?.aufgabe;
    if (r) { haelt.current = false; zeige(r); return; }
    // Wer zu früh aufsetzt, muss nicht neu ansetzen: Es dreht sich, sobald es darf.
    if (haelt.current && a?.art === 'schraube' && a.haeltSeit === null && buch.frei(jetzt)) ziehe({ spiel: 'schraube', haelt: true, um: jetzt });
  });
  // Das Ende der Sperre soll man sofort sehen, nicht erst mit der nächsten Sicht.
  useEffect(() => {
    if (!bild.gesperrt) return;
    const uhr = setInterval(() => zeichne((n) => n + 1), 60);
    return () => clearInterval(uhr);
  }, [bild.gesperrt]);
  useEffect(() => { fuehle('halten'); }, [stelle.auf, art]);

  const tasten = useRef({ druecke, ziehe, art });
  useLayoutEffect(() => { tasten.current = { druecke, ziehe, art }; });
  // Schon mit dem ersten Bild der Karte, nicht erst danach.
  useLayoutEffect(() => {
    // Vor allen anderen: Dieselben Pfeile laufen sonst los und brächen das Knacken damit ab.
    const nimm = (e: KeyboardEvent): void => { e.preventDefault(); e.stopImmediatePropagation(); };
    const runter = (e: KeyboardEvent): void => {
      const { art: spiel, druecke: d, ziehe: z } = tasten.current, wohin = PFEILTASTE[e.code];
      if (e.ctrlKey || e.metaKey || e.altKey || (e.target instanceof HTMLElement && e.target.closest('[role=dialog]'))) return;
      if (wohin) {
        nimm(e);
        if (e.repeat) return;
        if (spiel === 'pfeile') z({ spiel: 'pfeile', richtung: wohin });
        if (spiel === 'hebel' && (wohin === 'links' || wohin === 'rechts')) z({ spiel: 'hebel', seite: wohin });
      } else if (e.code === 'Space' || e.code === 'KeyE') {
        nimm(e);
        if (!e.repeat) d(true);
      }
    };
    const hoch = (e: KeyboardEvent): void => { if (e.code === 'Space' || e.code === 'KeyE') tasten.current.druecke(false); };
    const weg = (): void => tasten.current.druecke(false);
    window.addEventListener('keydown', runter, true); window.addEventListener('keyup', hoch, true); window.addEventListener('blur', weg);
    return () => { window.removeEventListener('keydown', runter, true); window.removeEventListener('keyup', hoch, true); window.removeEventListener('blur', weg); };
  }, []);

  const finger = useRef(new Map<number, { x: number; y: number }>());
  const lass = (e: PointerEvent): void => { if (finger.current.delete(e.pointerId) && finger.current.size === 0) druecke(false); };
  const knopf = (zug: KnackZug, name: string, dran: boolean, inhalt: ReactNode, taste: string): ReactNode => (
    <button key={name} type="button" aria-label={t(`schuhkarton.jagd.knack.${name}`)} data-dran={dran || undefined}
      onPointerDown={(e) => { if (e.button > 0) return; e.preventDefault(); ziehe(zug); }} onClick={(e) => { if (e.detail === 0) ziehe(zug); }}>
      {inhalt}<kbd>{taste}</kbd>
    </button>
  );
  const satz = bild.gesperrt ? 'daneben' : stelle.knack.ziel.art === 'glas' ? 'glas' : art;
  return (
    <div className="skk" data-art={art} data-gesperrt={bild.gesperrt || undefined} data-regung={regung && `${regung.art}${regung.nr % 2}`} role="group" aria-label={t(`schuhkarton.jagd.knack.${satz}`)}
      onPointerDown={(e) => {
        if (e.button > 0) return;
        finger.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* Der Finger ist schon wieder weg. */ }
        if (finger.current.size === 1) druecke(true);
      }}
      onPointerMove={(e) => {
        const ab = finger.current.get(e.pointerId);
        if (!ab || !onWeg || e.pointerType === 'mouse' || Math.hypot(e.clientX - ab.x, e.clientY - ab.y) < WEG_PX) return;
        lass(e);
        onWeg(e, ab);
      }}
      onPointerUp={lass} onPointerCancel={lass} onLostPointerCapture={lass} onContextMenu={(e) => e.preventDefault()}>
      <header>
        {stelle.riegel > 0 && (
          <span className="skk-riegel" aria-hidden="true">
            {Array.from({ length: stelle.riegel }, (_, i) => <svg key={i} viewBox="-34 -42 68 88" data-auf={i < stelle.auf || undefined}><Schlossbild x={0} y={4} s={1} auf={i < stelle.auf ? 1 : 0} /></svg>)}
          </span>
        )}
        <p role="status">{t(`schuhkarton.jagd.knack.${satz}`)}</p>
      </header>
      <div className="skk-spiel">
        {aufgabe.art === 'schloss' && <Schloss aufgabe={aufgabe} bild={bild} zeit={zeit} />}
        {aufgabe.art === 'schraube' && <Schraube aufgabe={aufgabe} bild={bild} zeit={zeit} />}
        {aufgabe.art === 'hebel' && (
          <div className="skk-hebel">
            {knopf({ spiel: 'hebel', seite: 'links' }, 'links', aufgabe.dran !== 'rechts', <Pfeil wohin="links" />, '←')}
            <Brechstange dran={aufgabe.dran} />
            {knopf({ spiel: 'hebel', seite: 'rechts' }, 'rechts', aufgabe.dran !== 'links', <Pfeil wohin="rechts" />, '→')}
          </div>
        )}
        {aufgabe.art === 'pfeile' && (
          <div className="skk-pfeile">
            <p aria-hidden="true">{aufgabe.folge.map((r, i) => <i key={i} data-stand={bild.wartet || i < aufgabe.stelle ? 'fertig' : i === aufgabe.stelle ? 'dran' : undefined}><Pfeil wohin={r} /></i>)}</p>
            <div>{TASTENFELD.map((r) => knopf({ spiel: 'pfeile', richtung: r }, r, false, <Pfeil wohin={r} />, { links: '←', runter: '↓', hoch: '↑', rechts: '→' }[r]))}</div>
          </div>
        )}
      </div>
      {(art === 'schloss' || art === 'schraube') && <kbd>␣</kbd>}
      <span className="skk-stand" aria-hidden="true">
        {art === 'schloss' || art === 'schraube'
          ? Array.from({ length: KNACK[art].schritte }, (_, i) => <i key={i} data-an={bild.fortschritt * KNACK[art].schritte > i + 0.5 || undefined} />)
          : <i><i style={{ transform: `scaleX(${bild.fortschritt})` }} /></i>}
      </span>
    </div>
  );
}

/** Steckt unter dem Schloss oder unter dem Glasrand und kippt mit jedem Zug zur anderen Seite. */
const Brechstange = ({ dran }: { dran: Seite | null }): ReactNode => (
  <svg className="skk-stange" viewBox="0 0 120 120" aria-hidden="true">
    <path d="M10 112H110" {...RAND} strokeWidth="8" />
    <g style={{ transform: `rotate(${dran === null ? 0 : dran === 'rechts' ? -20 : 20}deg)` }}>
      <path d="M60 110V24q0 -14 15 -14h9" fill="none" {...RAND} strokeWidth="17" /><path d="M60 110V24q0 -14 15 -14h9" fill="none" {...RAND} stroke={FARBE.terrakotta} strokeWidth="9" />
    </g>
  </svg>
);
