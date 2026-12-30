/**
 * Die gemeinsame Bühne der Minispiele: ein Feld, das in den Bereich neben der Kerbe passt und dessen Kulisse darüber
 * hinausläuft. Quer sind es 720 × 360, hochkant ein schmales hohes, in dem jedes Spiel seine Sachen untereinander statt
 * nebeneinander stellt; bloß verkleinert wären sie dort halb so groß. Hier stehen der Finger, die Bildfolge und die Teile, die in
 * mehreren Spielen vorkommen (Hand, Pappe, Klebeband). Ziele sind mindestens 64 Einheiten groß: Bei 844 × 390 wie bei 390 × 844 ist
 * eine Einheit rund ein Pixel, auf den kleinsten Handys (667 × 375, 320 × 568) noch 0,9 und 0,75.
 */
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useSyncExternalStore, type PointerEvent, type ReactNode, type Ref } from 'react';

import type { Farbe, OffeneAufgabe, SpielArt, SpielSicht, SpielZug } from '@brauweg/schuhkarton-kern/jagd/typen';
import type { Urteil } from '@brauweg/schuhkarton-kern/jagd/spiele/index';

import { FARBE } from '../../farben';
import type { Ruf } from '../oberflaeche/Patzer';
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

export function Buehne({ finger, children }: { finger: Finger; children: ReactNode }): ReactNode {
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
      <svg ref={bild} className="skm-bild" viewBox={ausschnitt(feld)} preserveAspectRatio="xMidYMid meet" aria-hidden="true">{children}</svg>
    </div>
  );
}

/**
 * Die Tasten am PC. `druck` bekommt den `code` jeder neu gedrückten Taste und sagt, ob sie hier etwas tut; zurück kommt, was gerade unten ist,
 * für alles, was so lange läuft, wie man hält.
 */
export function useTasten(druck: (code: string) => boolean): { readonly current: ReadonlySet<string> } {
  const { offen, beginnt } = useContext(Annahme), unten = useRef(new Set<string>()), neu = useRef(druck);
  useLayoutEffect(() => { neu.current = druck; });
  useEffect(() => {
    if (!offen) return;
    const gehalten = unten.current, runter = (e: KeyboardEvent): void => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (!e.repeat && neu.current(e.code)) { gehalten.add(e.code); beginnt(); }
      // Sonst rollte die Seite mit den Pfeilen, und die Leertaste drückte den Knopf, auf dem noch der Fokus steht.
      if (gehalten.has(e.code)) e.preventDefault();
    };
    const hoch = (e: KeyboardEvent): void => { gehalten.delete(e.code); }, leer = (): void => gehalten.clear();
    window.addEventListener('keydown', runter);
    window.addEventListener('keyup', hoch);
    // Wer das Fenster wechselt, lässt die Taste woanders los.
    window.addEventListener('blur', leer);
    return () => {
      leer();
      window.removeEventListener('keydown', runter);
      window.removeEventListener('keyup', hoch);
      window.removeEventListener('blur', leer);
    };
  }, [offen]);
  return unten;
}
const PFEIL: Readonly<Record<string, Ort>> = { ArrowLeft: { x: -1, y: 0 }, KeyA: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 }, KeyD: { x: 1, y: 0 }, ArrowUp: { x: 0, y: -1 }, KeyW: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 }, KeyS: { x: 0, y: 1 } };
export const pfeil = (code: string): Ort | null => PFEIL[code] ?? null;
/** Wohin alle gehaltenen Pfeile zusammen zeigen. */
export const gehalten = (unten: ReadonlySet<string>): Ort => { const s = { x: 0, y: 0 }; for (const c of unten) { const p = PFEIL[c]; if (p) { s.x += p.x; s.y += p.y; } } return { x: Math.sign(s.x), y: Math.sign(s.y) }; };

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

/** Eine Taste zum Ansehen, Mitte bei (x, y). Zu sehen nur, wo es eine Maus gibt. `an`: ein Pfeil in Grad (0 zeigt nach rechts), ein Zeichen oder die Leertaste. */
export function Taste({ x, y, an }: { x: number; y: number; an: number | string | 'leer' }): ReactNode {
  const b = an === 'leer' ? 40 : 15;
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

/** Die vier Pfeiltasten, wie sie auf der Tastatur liegen, unten links beginnend bei (x, y). */
export const Pfeiltasten = ({ x, y }: { x: number; y: number }): ReactNode => <><Taste x={x + 34} y={y - 34} an={-90} /><Taste x={x} y={y} an={180} /><Taste x={x + 34} y={y} an={90} /><Taste x={x + 68} y={y} an={0} /></>;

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
