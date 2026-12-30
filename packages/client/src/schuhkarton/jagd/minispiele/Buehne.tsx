/**
 * Die gemeinsame Bühne der Minispiele: ein Feld, das in den Bereich neben der Kerbe passt und dessen Kulisse darüber
 * hinausläuft. Quer sind es 720 × 360, hochkant ein schmales hohes, in dem jedes Spiel seine Sachen untereinander statt
 * nebeneinander stellt; bloß verkleinert wären sie dort halb so groß. Hier stehen der Finger, die Bildfolge und die Teile, die in
 * mehreren Spielen vorkommen (Hand, Pappe, Klebeband). Ziele sind mindestens 64 Einheiten groß: Bei 844 × 390 wie bei 390 × 844 ist
 * eine Einheit rund ein Pixel, auf den kleinsten Handys (667 × 375, 320 × 568) noch 0,9 und 0,75.
 */
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type PointerEvent, type ReactNode, type Ref } from 'react';

import type { Farbe, OffeneAufgabe, SpielArt, SpielSicht, SpielZug } from '@brauweg/schuhkarton-kern/jagd/typen';
import type { Urteil } from '@brauweg/schuhkarton-kern/jagd/spiele/index';

import { FARBE } from '../../farben';
import { useGeraet, usePadArt } from '../eingabe/geraet';
import { FENSTER } from '../eingabe/navigation';
import { empfangePad, RANG } from '../eingabe/padquelle';
import { kreuzVon, NULL, type Ausschlag, type Kreuz } from '../eingabe/padwerte';
import type { Ruf } from '../oberflaeche/Patzer';
import { Padbild, type Padzeichenart } from '../oberflaeche/Zeichen';
import type { Stand } from './vorausbuch';
import type { Offen, Regung } from './zugbuch';

export interface Ort { x: number; y: number }
export interface Feld extends Ort { b: number; h: number }
export const QUERFELD: Feld = { x: 0, y: 0, b: 720, h: 360 };
/** Die Mitte ist in beiden Feldern dieselbe Stelle, x = 360. Nur der Kessel steht etwas links davon. */
const HOCHFELD: Feld = { x: 160, y: -130, b: 400, h: 580 };
export const feldFuer = (spiel: SpielArt, hoch: boolean): Feld => (!hoch ? QUERFELD : spiel === 'kessel' ? { ...HOCHFELD, x: 104, b: 424 } : HOCHFELD);
export const MITTE: Ort = { x: 360, y: 180 };

const HOCHKANT = '(max-aspect-ratio: 1/1)';
const beiDrehung = (f: () => void): (() => void) => {
  const frage = globalThis.matchMedia?.(HOCHKANT);
  frage?.addEventListener('change', f);
  return () => frage?.removeEventListener('change', f);
};
export const useHochkant = (): boolean => useSyncExternalStore(beiDrehung, () => globalThis.matchMedia?.(HOCHKANT).matches ?? false);

/** Was der Rahmen jedem Spiel gibt. */
export interface Spielteil<A extends SpielSicht> {
  /** null, solange die Aufgabe nicht gestellt ist: Dann steht nur die Kulisse. */
  aufgabe: A | null;
  /** Punkte, wie sie gerade zu zeigen sind, samt Zügen, die noch unterwegs sind. */
  punkte: number;
  unterwegs: readonly Offen[];
  gesperrt: boolean;
  fertig: boolean;
  hoch: boolean;
  /** Die Hand macht noch vor, was zu tun ist. */
  vormachen: boolean;
  /**
   * Meldet einen Zug mit dem Urteil der Regeln; `wo` ist die Stelle, an der es funkt.
   * `ziel`: so viele Punkte sind es danach, falls das nicht einfach einer mehr ist (siehe zugbuch.ts).
   * `ruf`: was bei einem Fehler dasteht, falls es nicht jedes Mal dasselbe ist (RUF in Minispiel.tsx).
   */
  melde(zug: SpielZug, urteil: Urteil, wo?: Ort, ziel?: number, ruf?: Ruf): Regung;
  /** Fehler ohne eigenen Zug (der Becher läuft über). */
  fehler(): void;
}

/** Was die Spiele bekommen, deren ganze Aufgabe schon hier liegt: Der Rahmen rechnet voraus, sie zeichnen nur und melden Züge. */
export interface Offenteil<A extends OffeneAufgabe> extends Omit<Spielteil<A>, 'aufgabe' | 'unterwegs' | 'melde' | 'fehler'> {
  /** Aufgabe und Serverzeit, wie sie genau jetzt zu zeigen sind; null, solange nichts gestellt ist. Eine Abschrift, bei jedem Aufruf neu. */
  stand(): Stand<A> | null;
  /** Ein Zug. Urteil, Punkte, Funken und Fehler macht der Rahmen; `wo` funkt es, bei `nach` erst nach so vielen Sekunden. */
  ziehe(zug: SpielZug, wo?: Ort, nach?: number): Urteil;
  /** In jedem Bild, wo etwas auch ohne Zug geschieht: Der Rahmen zeigt, was seit dem letzten Mal dazukam. */
  schau(wo: Ort): Regung;
}

export const jetzt = (): number => performance.now() / 1000;

// ---------------------------------------------------------------- Finger

export interface Finger {
  /** `maus`: Der Zeiger verdeckt nichts, ein Finger schon. */
  runter?(o: Ort, maus: boolean): void;
  zieht?(o: Ort, maus: boolean): void;
  hoch?(o: Ort): void;
  /** Die Maus, ohne dass eine Taste gedrückt ist. */
  schwebt?(o: Ort): void;
  /** Wo nur getippt wird, zählt jeder Finger: Quer spielt man mit beiden Daumen. */
  jeder?: boolean;
}

/** Rechnet Bildschirm in Bühne um. Beides kommt vom Browser in derselben Einheit, der PC-Zoom kürzt sich deshalb heraus. */
export function aufBuehne(r: { left: number; top: number; width: number; height: number }, x: number, y: number, f: Feld = QUERFELD): Ort {
  const s = Math.min(r.width / f.b, r.height / f.h) || 1;
  return { x: f.x + (x - r.left - (r.width - f.b * s) / 2) / s, y: f.y + (y - r.top - (r.height - f.h * s) / 2) / s };
}

export const ausschnitt = (f: Feld): string => `${f.x} ${f.y} ${f.b} ${f.h}`;

/** Nimmt der Rahmen gerade Eingaben an, was tut er bei der ersten, und welches Feld gilt? */
export const Annahme = createContext<{ offen: boolean; beginnt(): void; feld: Feld }>({ offen: false, beginnt: () => undefined, feld: QUERFELD });

/**
 * Zeigen ohne Finger: Stick oder Pfeile führen einen Zeiger, A oder die Leertaste tippt dort. Das Spiel merkt davon nichts, es bekommt dieselben
 * Aufrufe wie vom Finger.
 */
export interface Zeigerart {
  /** Hier steht er zuerst. */
  ab: Ort;
  /** Stellen, von denen er zur nächsten springt. Fehlt: Er fliegt frei. */
  halte?: readonly Ort[];
  /** Was er antippt, hängt an ihm, bis noch einmal gedrückt wird. */
  zieht?: boolean;
}
/** So schnell fliegt der freie Zeiger, Einheiten je Sekunde. */
const ZEIGER_TEMPO = 560;
/** Der nächste Halt in dieser Richtung: Der Weg zählt einfach, der Versatz quer doppelt. */
export function naechsterHalt(von: Ort, p: Ort, halte: readonly Ort[]): Ort | null {
  let best: Ort | null = null, wert = Infinity;
  for (const h of halte) {
    const vor = (h.x - von.x) * p.x + (h.y - von.y) * p.y, quer = Math.abs((h.x - von.x) * p.y) + Math.abs((h.y - von.y) * p.x);
    if (vor > 4 && vor + 2 * quer < wert) { wert = vor + 2 * quer; best = h; }
  }
  return best;
}
function Zeigerbild({ art, finger }: { art: Zeigerart; finger: Finger }): ReactNode {
  const { offen, feld } = useContext(Annahme), geraet = useGeraet(), bild = useRef<SVGGElement>(null), hier = useRef(art.ab), hin = useRef(art.ab), um = useRef(jetzt()), haengt = useRef(false), [da, zeige] = useState(false);
  // Hochkant oder quer liegt alles woanders.
  useLayoutEffect(() => { hier.current = hin.current = art.ab; }, [feld]);
  // Mit dem Controller gibt es keinen anderen Zeiger, also sieht man ihn gleich; mit der Tastatur erst, wenn ihn jemand holt, denn dort ist auch die Maus.
  useEffect(() => { zeige(geraet === 'pad'); }, [geraet]);
  useEffect(() => {
    const weg = (): void => zeige(false);
    window.addEventListener('pointerdown', weg);
    return () => window.removeEventListener('pointerdown', weg);
  }, []);
  const unten = useTasten((code) => {
    const p = pfeil(code);
    if (!p && code !== 'Space' && code !== 'Enter') return false;
    zeige(true);
    if (p) { if (art.halte) hin.current = naechsterHalt(hin.current, p, art.halte) ?? hin.current; return true; }
    hier.current = hin.current;
    if (haengt.current) { haengt.current = false; finger.hoch?.(hin.current); return true; }
    finger.runter?.(hin.current, true);
    if (art.zieht) haengt.current = true;
    return true;
  });
  useEffect(() => { if (!offen && haengt.current) { haengt.current = false; finger.hoch?.(hier.current); } }, [offen]);
  useBilder((t) => {
    const dt = Math.min(0.05, t - um.current), h = hier.current;
    um.current = t;
    if (art.halte) hier.current = { x: h.x + (hin.current.x - h.x) * (1 - Math.exp(-dt * 22)), y: h.y + (hin.current.y - h.y) * (1 - Math.exp(-dt * 22)) };
    else {
      const p = gehalten(unten), rand = 24;
      hier.current = hin.current = { x: Math.min(feld.x + feld.b - rand, Math.max(feld.x + rand, h.x + p.x * ZEIGER_TEMPO * dt)), y: Math.min(feld.y + feld.h - rand, Math.max(feld.y + rand, h.y + p.y * ZEIGER_TEMPO * dt)) };
    }
    if (haengt.current) finger.zieht?.(hier.current, true);
    setze(bild.current, hier.current);
  });
  return (
    <g ref={bild} className="skm-zeiger" opacity={da && offen ? 1 : 0}>
      {[{ stroke: FARBE.tinte, strokeWidth: 12 }, { stroke: '#fff6cf', strokeWidth: 6 }].map((s, i) => <path key={i} d="M27 0A27 27 0 1 1 -27 0A27 27 0 1 1 27 0ZM0 -38V-20M0 38V20M-38 0H-20M38 0H20" fill="none" strokeLinecap="round" {...s} />)}
      <circle r="4.5" fill="#fff6cf" stroke={FARBE.tinte} strokeWidth="2.5" />
    </g>
  );
}

export function Buehne({ finger, zeiger, children }: { finger: Finger; zeiger?: Zeigerart; children: ReactNode }): ReactNode {
  const { offen, beginnt, feld } = useContext(Annahme);
  const bild = useRef<SVGSVGElement>(null), einer = useRef<number | null>(null), letzter = useRef<Ort>({ x: 0, y: 0 });
  const ort = (e: PointerEvent): Ort => (letzter.current = aufBuehne(bild.current!.getBoundingClientRect(), e.clientX, e.clientY, feld));
  // Endet das Spiel unter dem Finger, gilt er als gehoben; sonst hinge der Kessel weiter schief.
  const hoch = useRef(finger.hoch);
  hoch.current = finger.hoch;
  useEffect(() => {
    if (!offen && einer.current !== null) { einer.current = null; hoch.current?.(letzter.current); }
  }, [offen]);
  const endet = (e: PointerEvent): void => {
    if (einer.current !== e.pointerId) return;
    einer.current = null;
    finger.hoch?.(ort(e));
  };
  return (
    <div
      className="skm-finger"
      onPointerDown={(e) => {
        // Nur ein Finger zählt, der zweite Handballen nicht.
        if (!offen || e.button > 0) return;
        if (einer.current !== null) { if (finger.jeder) finger.runter?.(ort(e), false); return; }
        einer.current = e.pointerId;
        try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch { /* Der Finger ist schon wieder weg. */ }
        beginnt();
        finger.runter?.(ort(e), e.pointerType === 'mouse');
      }}
      onPointerMove={(e) => {
        if (einer.current === e.pointerId) finger.zieht?.(ort(e), e.pointerType === 'mouse');
        else if (offen && finger.schwebt && einer.current === null && e.pointerType === 'mouse') { beginnt(); finger.schwebt(ort(e)); }
      }}
      onPointerUp={endet}
      onPointerCancel={endet}
      onLostPointerCapture={endet}
      onContextMenu={(e) => e.preventDefault()}
    >
      <svg ref={bild} className="skm-bild" viewBox={ausschnitt(feld)} preserveAspectRatio="xMidYMid meet" aria-hidden="true">{children}{zeiger && <Zeigerbild art={zeiger} finger={finger} />}</svg>
    </div>
  );
}

export interface Unten { readonly current: ReadonlySet<string>; /** Wohin der linke Stick gerade zeigt, Länge höchstens 1. */ readonly stick: Ausschlag }
const PADCODE: Readonly<Record<Kreuz, string>> = { hoch: 'ArrowUp', runter: 'ArrowDown', links: 'ArrowLeft', rechts: 'ArrowRight' };
/**
 * Tasten und Controller. `druck` bekommt den `code` jeder neu gedrückten Taste und sagt, ob sie hier etwas tut, `los` den jeder, die danach wieder
 * oben ist; zurück kommt, was gerade unten ist, für alles, was so lange läuft, wie man hält. Der Controller spricht dieselbe Sprache: A ist die
 * Leertaste, Steuerkreuz und Stick sind die Pfeile. So kennt jedes Spiel nur eine Bedienung und lässt sich mit beidem spielen.
 */
export function useTasten(druck: (code: string) => boolean, los?: (code: string) => void): Unten {
  const { offen, beginnt } = useContext(Annahme), [unten] = useState(() => ({ current: new Set<string>(), stick: NULL as Ausschlag })), neu = useRef({ druck, los });
  useLayoutEffect(() => { neu.current = { druck, los }; });
  useEffect(() => {
    if (!offen) return;
    const gehalten = unten.current;
    const nimm = (code: string): void => { if (neu.current.druck(code)) { gehalten.add(code); beginnt(); } }, gib = (code: string): void => { if (gehalten.delete(code)) neu.current.los?.(code); };
    const runter = (e: KeyboardEvent): void => {
      if (e.ctrlKey || e.metaKey || e.altKey || imFenster(e.target)) return;
      if (!e.repeat) nimm(e.code);
      // Sonst rollte die Seite mit den Pfeilen, und die Leertaste drückte den Knopf, auf dem noch der Fokus steht.
      if (gehalten.has(e.code)) e.preventDefault();
    };
    const hoch = (e: KeyboardEvent): void => gib(e.code), leer = (): void => { unten.stick = NULL; for (const c of [...gehalten]) gib(c); };
    window.addEventListener('keydown', runter);
    window.addEventListener('keyup', hoch);
    // Wer das Fenster wechselt, lässt die Taste woanders los.
    window.addEventListener('blur', leer);
    let zeigt: string | null = null;
    const abPad = empfangePad({
      rang: RANG.kleinesSpiel, lass() { zeigt = null; leer(); },
      bild(p) {
        const k = kreuzVon(p), code = k && PADCODE[k];
        unten.stick = p.links;
        if (code !== zeigt) { if (zeigt) gib(zeigt); zeigt = code; if (code) nimm(code); }
        if (p.neu.has('ja')) nimm('Space');
        if (p.los.has('ja')) gib('Space');
      },
    });
    return () => {
      abPad();
      leer();
      window.removeEventListener('keydown', runter);
      window.removeEventListener('keyup', hoch);
      window.removeEventListener('blur', leer);
    };
  }, [offen]);
  return unten;
}
const imFenster = (z: EventTarget | null): boolean => z instanceof HTMLElement && z.closest(FENSTER) !== null;
const PFEIL: Readonly<Record<string, Ort>> = { ArrowLeft: { x: -1, y: 0 }, KeyA: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 }, KeyD: { x: 1, y: 0 }, ArrowUp: { x: 0, y: -1 }, KeyW: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 }, KeyS: { x: 0, y: 1 } };
export const pfeil = (code: string): Ort | null => PFEIL[code] ?? null;
/** Wohin der Stick oder alle gehaltenen Pfeile zusammen zeigen. Der Stick auch nur ein wenig. */
export const gehalten = ({ current, stick }: Unten): Ort => {
  if (stick.x || stick.y) return stick;
  const s = { x: 0, y: 0 };
  for (const c of current) { const p = PFEIL[c]; if (p) { s.x += p.x; s.y += p.y; } }
  return { x: Math.sign(s.x), y: Math.sign(s.y) };
};

/** Ruft `male` in jedem Bild. Bewegung geht so am React-Baum vorbei; der zeichnet nur neu, wenn die Sicht kommt. */
export function useBilder(male: (zeit: number) => void): void {
  const neu = useRef(male);
  useLayoutEffect(() => { neu.current = male; });
  useLayoutEffect(() => {
    let nr = 0;
    const bild = (): void => { neu.current(jetzt()); nr = requestAnimationFrame(bild); };
    bild();
    return () => cancelAnimationFrame(nr);
  }, []);
}

// ---------------------------------------------------------------- Vormachen

const weich = (t: number): number => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
/** Geht der Reihe nach durch Halte: [Zeit, Ort]. Dazwischen gleitet die Hand. */
export function entlang(halte: readonly (readonly [number, Ort])[], t: number): Ort {
  let i = 0;
  while (i < halte.length - 1 && halte[i + 1]![0] <= t) i++;
  const [von, a] = halte[i]!, [bis, b] = halte[i + 1] ?? halte[i]!;
  const k = bis > von ? weich((t - von) / (bis - von)) : 0;
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
}

// ---------------------------------------------------------------- Teile

export const STRICH = { stroke: FARBE.tinte, strokeWidth: 3, strokeLinejoin: 'round', strokeLinecap: 'round' } as const;
/** Haut des Alien, wie an der Hand über dem Haus: pflaumenfarben mit rosa Fingerspitzen. */
const HAUT = { ton: '#8a3a63', hell: '#c67d92', tief: '#5a2341' } as const;

/** Ein Stück Pappe oder Papier: Schatten, Fläche, Tintenrand. */
export function Pappe({ d, farbe, schatten = 5, rand = 3 }: { d: string; farbe: string; schatten?: number; rand?: number }): ReactNode {
  return (
    <>
      <path d={d} fill={FARBE.tinte} opacity="0.2" transform={`translate(${schatten * 0.6} ${schatten})`} />
      <path d={d} fill={farbe} {...STRICH} strokeWidth={rand} />
    </>
  );
}

/** Klebeband mit gezackten Enden, Mitte bei (x, y). */
export function Band({ x, y, dreh = 0, lang = 56 }: { x: number; y: number; dreh?: number; lang?: number }): ReactNode {
  const h = lang / 2;
  return <path transform={`translate(${x} ${y}) rotate(${dreh})`} d={`M${-h} -9L${h} -9L${h - 4} -4L${h} 0L${h - 4} 4L${h} 9L${-h} 9L${-h + 4} 4L${-h} 0L${-h + 4} -4Z`} fill="#f3e3a6" opacity="0.82" stroke="#b79d58" strokeWidth="1.2" />;
}

export type Griff = 'zeigt' | 'greift' | 'flach';
/** Finger je Griff: von der Hand zur Spitze. Bei `zeigt` und `greift` liegt die Spitze auf (0, 0). */
const FINGER: Record<Griff, readonly string[]> = {
  // Der Zeigefinger sitzt am Rand, der Daumen steht ab. Mit je einem krummen Finger links und rechts war es ein Mittelfinger.
  zeigt: ['M-24 84Q-44 78 -46 62', 'M4 62Q8 50 9 47', 'M22 68Q29 58 27 53', 'M-15 66L0 11'],
  greift: ['M-21 66Q-32 34 -12 12', 'M21 66Q32 34 12 12', 'M0 66Q3 30 0 10'],
  flach: ['M-20 62Q-32 20 -34 -14', 'M20 62Q32 20 34 -14', 'M0 62V-26'],
};

/**
 * Hand des Alien mit Ringelärmel. Der Zeiger liegt bei (0, 0) der Gruppe, der Arm läuft nach unten aus dem Bild, auch wenn das
 * Handy hochkant steht und der Finger ganz oben ist. `ref` bewegt sie; gedreht wird innen, damit die Spiele nur einen Ort
 * setzen müssen.
 */
export function Hand({ ref, griff, dreh = -20, s = 1, className }: { ref?: Ref<SVGGElement>; griff: Griff; dreh?: number; s?: number; className?: string }): ReactNode {
  return (
    <g ref={ref} className="skm-hand">
      <g transform={`rotate(${dreh}) scale(${s})`}>
        <g className={className}>
          <path d="M-24 128V2300H24V128Z" fill={FARBE.blaugrau} {...STRICH} strokeWidth="4" />
          <path d="M0 157.5V2290" stroke={FARBE.creme} strokeWidth="44" strokeDasharray="17 33" />
          {FINGER[griff].map((d) => <path key={d} d={d} fill="none" stroke={FARBE.tinte} strokeWidth="27" strokeLinecap="round" />)}
          <path d="M-32 80C-34 56 -16 50 0 50C16 50 34 56 32 80C31 102 24 112 17 122H-17C-24 112 -31 102 -32 80Z" fill={HAUT.ton} {...STRICH} strokeWidth="4" />
          {FINGER[griff].map((d) => <path key={d} d={d} fill="none" stroke={HAUT.ton} strokeWidth="20" strokeLinecap="round" />)}
          {FINGER[griff].map((d) => <path key={d} d={d} pathLength="100" fill="none" stroke={HAUT.hell} strokeWidth="20" strokeLinecap="round" strokeDasharray="0.1 200" strokeDashoffset="-99.9" />)}
          <ellipse cx="-9" cy="84" rx="8" ry="5" fill={HAUT.hell} opacity="0.7" />
          <ellipse cx="9" cy="94" rx="5" ry="3.4" fill={HAUT.hell} opacity="0.7" />
          {griff !== 'flach' && <path d="M-15 70Q-12 77 -5 76M15 70Q12 77 5 76" fill="none" stroke={HAUT.tief} strokeWidth="3" strokeLinecap="round" />}
          <rect x="-29" y="116" width="58" height="22" rx="9" fill={FARBE.creme} {...STRICH} strokeWidth="4" />
        </g>
      </g>
    </g>
  );
}

/**
 * Eine Taste zum Ansehen, Mitte bei (x, y), je nachdem, womit gerade gespielt wird; mit dem Finger keine. `an`: ein Pfeil in Grad (0 zeigt nach
 * rechts), ein Zeichen oder die Leertaste. Zeichen, etwa Ziffern, gibt es am Controller nicht.
 */
export function Taste({ x, y, an }: { x: number; y: number; an: number | string | 'leer' }): ReactNode {
  const geraet = useGeraet(), b = an === 'leer' ? 40 : 15;
  if (geraet === 'finger') return null;
  if (geraet === 'pad') return an === 'leer' ? <Padtaste x={x} y={y} an="ja" /> : typeof an === 'number' ? <Padtaste x={x} y={y} an={(['nachRechts', 'runter', 'nachLinks', 'hoch'] as const)[((an / 90) % 4 + 4) % 4]!} /> : null;
  return (
    <g className="skm-taste" transform={`translate(${x} ${y})`}>
      <path d={`M${-b} -13H${b}V17H${-b}Z`} fill={FARBE.tinte} {...STRICH} />
      <path d={`M${-b} -15H${b}V11H${-b}Z`} fill={FARBE.creme} {...STRICH} />
      {an === 'leer' ? <path d="M-22 -1V4H22V-1" fill="none" {...STRICH} />
        : typeof an === 'number' ? <path transform={`translate(0 -2) rotate(${an})`} d="M-7 0H7M2 -5L7 0L2 5" fill="none" {...STRICH} />
          : <text y="5" textAnchor="middle" fontSize="19" fontWeight="900" fill={FARBE.tinte}>{an}</text>}
    </g>
  );
}
const Padtaste = ({ x, y, an }: { x: number; y: number; an: Padzeichenart }): ReactNode => <g className="skm-taste" transform={`translate(${x} ${y}) scale(1.15)`}><Padbild an={an} familie={usePadArt()} /></g>;

/** Die vier Pfeiltasten, wie sie auf der Tastatur liegen, unten links beginnend bei (x, y); am Controller ist es der eine Stick. */
export function Pfeiltasten({ x, y }: { x: number; y: number }): ReactNode {
  return useGeraet() === 'pad' ? <Padtaste x={x + 68} y={y} an="stickLinks" /> : <><Taste x={x + 34} y={y - 34} an={-90} /><Taste x={x} y={y} an={180} /><Taste x={x + 34} y={y} an={90} /><Taste x={x + 68} y={y} an={0} /></>;
}
/** Stick und A, wo der Zeiger spielt. Nur am Controller: Am PC ist die Maus da. */
export function Zeigertasten({ x, y }: { x: number; y: number }): ReactNode {
  return useGeraet() === 'pad' ? <><Padtaste x={x} y={y} an="stickLinks" /><Padtaste x={x + 44} y={y} an="ja" /></> : null;
}

/** Setzt eine Gruppe an einen Ort. */
export function setze(el: SVGGElement | null, o: Ort, zusatz = ''): void { el?.setAttribute('transform', `translate(${o.x.toFixed(1)} ${o.y.toFixed(1)})${zusatz}`); }

/** Der Ring unter der Fingerspitze: hier liegt beim Vormachen gerade der Finger auf. */
export const Druckring = ({ ref }: { ref: Ref<SVGGElement> }): ReactNode => (
  <g ref={ref} className="skm-ring"><circle r="30" fill={FARBE.creme} opacity="0.35" /><circle r="30" fill="none" stroke={FARBE.creme} strokeWidth="9" /><circle r="30" fill="none" stroke={FARBE.tinte} strokeWidth="3" /></g>
);

/** Farben für Kabel und Socken. Sie unterscheiden sich auch in der Helligkeit; verlässlich ist aber immer Form oder Muster. */
export const SPIELFARBE: Record<Farbe, string> = { rot: FARBE.terrakotta, blau: '#4f86a8', gelb: '#e8bb4a', gruen: FARBE.blattgruen, lila: FARBE.pflaume };

/** Schatten in der Ecke der Pappkulisse und ein paar Wellen, damit die Fläche nach Karton aussieht. */
export function Wand({ farbe, linie }: { farbe: string; linie: string }): ReactNode {
  return (
    <>
      <rect x="-900" y="-700" width="2520" height="1760" fill={farbe} />
      {Array.from({ length: 42 }, (_, i) => <path key={i} d={`M${-900 + i * 60} -700V1060`} stroke={linie} strokeWidth="2" opacity="0.5" />)}
    </>
  );
}
