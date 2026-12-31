/**
 * Die gemeinsame Bühne der Minispiele. Gespielt wird im Haus, an dem, was kaputt ist: Die Spiele bauen ihre Teile als Modelle in das Werkfeld ihrer Station
 * (`useBau`, werkfeld/) und rücken sie in jedem Bild zurecht. Hier stehen der Finger, die Bildfolge, die Hand des Alien und die Tastenzeichen.
 *
 * Gerechnet wird in den Einheiten des Felds: quer 720 × 360, hochkant ein schmales hohes, in dem jedes Spiel seine Sachen untereinander statt nebeneinander
 * stellt; bloß verkleinert wären sie dort halb so groß. Der Finger trifft es entlang seines Strahls durch die Kamera. Ziele sind mindestens 64 Einheiten groß:
 * Bei 844 × 390 wie bei 390 × 844 ist eine Einheit rund ein Pixel, auf den kleinsten Handys (667 × 375, 320 × 568) noch 0,9 und 0,75.
 */
import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type PointerEvent, type ReactNode } from 'react';

import type { OffeneAufgabe, SpielSicht, SpielZug } from '@brauweg/schuhkarton-kern/jagd/typen';
import type { Urteil } from '@brauweg/schuhkarton-kern/jagd/spiele/index';

import { FARBE } from '../../farben';
import { useGeraet, usePadArt } from '../eingabe/geraet';
import { FENSTER } from '../eingabe/navigation';
import { empfangePad, RANG } from '../eingabe/padquelle';
import { kreuzVon, NULL, type Ausschlag, type Kreuz } from '../eingabe/padwerte';
import type { Ruf } from '../oberflaeche/Patzer';
import { Padbild, type Padzeichenart } from '../oberflaeche/Zeichen';
import { baueHand, baueRing, baueZeiger, type Griff } from '../werkfeld/hand';
import { feldFuer, QUERFELD, type Durchblick, type Feld, type Ort } from '../werkfeld/lage';
import { Modell, type Teil } from '../werkfeld/modell';
import type { Werkfeld } from '../werkfeld/werkfeld';
import type { Stand } from './vorausbuch';
import type { Offen, Regung } from './zugbuch';

export { feldFuer, QUERFELD, type Feld, type Ort };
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
  /**
   * Ein Strahl: Liegt der Finger schon auf, wenn es losgeht, brennt er gleich. Das gilt für den, der noch im Anflug drückt, und für den, den das Gerät schon für fertig hielt
   * und der Server nicht: Niemand soll dafür neu ansetzen müssen.
   */
  weiter?: boolean;
}

/** Rechnet Bildschirm in Bühne um. Beides kommt vom Browser in derselben Einheit, der PC-Zoom kürzt sich deshalb heraus. */
export function aufBuehne(r: { left: number; top: number; width: number; height: number }, x: number, y: number, f: Feld = QUERFELD): Ort {
  const s = Math.min(r.width / f.b, r.height / f.h) || 1;
  return { x: f.x + (x - r.left - (r.width - f.b * s) / 2) / s, y: f.y + (y - r.top - (r.height - f.h * s) / 2) / s };
}

/** Nimmt der Rahmen gerade Eingaben an, was tut er bei der ersten, und welches Feld gilt, von wo aus gesehen? */
export interface Werkstatt { offen: boolean; beginnt(): void; feld: Feld; werk: Werkfeld; blick: Durchblick; /** Breite des Bildes durch seine Höhe. */ seiten: number; /** Am Gerät ist weniger Bewegung eingestellt. */ sanft: boolean }
export const Annahme = createContext<Werkstatt | null>(null);
export function useWerkstatt(): Werkstatt {
  const w = useContext(Annahme);
  if (!w) throw new Error('Nur im Rahmen eines Minispiels.');
  return w;
}
/** Baut Teile in das Werkfeld, solange die Komponente da ist, und neu, wenn sich etwas aus `von` ändert. Zurück kommt, was `bau` zurückgibt: die beweglichen. */
export function useBau<T>(bau: (m: Modell) => T, von: readonly unknown[]): T {
  const { werk } = useWerkstatt(), { modell, teile } = useMemo(() => { const m = new Modell(); return { modell: m, teile: bau(m) }; }, [werk, ...von]);
  useLayoutEffect(() => { werk.stelleAuf(modell); return () => werk.raeumeAb(modell); }, [werk, modell]);
  return teile;
}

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
  const { offen, feld } = useWerkstatt(), geraet = useGeraet(), kreuz = useBau(baueZeiger, []), hier = useRef(art.ab), hin = useRef(art.ab), um = useRef(jetzt()), haengt = useRef(false), [da, zeige] = useState(false);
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
    if (da && offen) kreuz.setze(hier.current.x, hier.current.y, { z: 40 }); else kreuz.weg();
  });
  return null;
}

/** So hoch ist das Glas in seinen eigenen Einheiten. */
const GLAS = 1000;
/** Die Fläche für den Finger. `children` sind Zeichen auf dem Glas davor (Tasten), gesetzt an Stellen des Felds. */
export function Buehne({ finger, zeiger, children }: { finger: Finger; zeiger?: Zeigerart; children?: ReactNode }): ReactNode {
  const { offen, beginnt, blick, seiten } = useWerkstatt();
  const bild = useRef<HTMLDivElement>(null), einer = useRef<number | null>(null), letzter = useRef<Ort>({ x: 0, y: 0 });
  /** Was wirklich aufliegt, auch wenn es gerade nicht zählt; gemerkt nur, wo es zählt (`weiter`). */
  const liegt = useRef<{ id: number; maus: boolean } | null>(null);
  const ort = (e: PointerEvent): Ort => { const r = bild.current!.getBoundingClientRect(); return (letzter.current = blick.aufFeld((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height)); };
  // Endet das Spiel unter dem Finger, gilt er als gehoben; sonst hinge der Kessel weiter schief.
  const jetziger = useRef(finger);
  jetziger.current = finger;
  useEffect(() => {
    if (!offen && einer.current !== null) { einer.current = null; jetziger.current.hoch?.(letzter.current); }
    if (offen && einer.current === null && liegt.current && jetziger.current.weiter) { einer.current = liegt.current.id; beginnt(); jetziger.current.runter?.(letzter.current, liegt.current.maus); }
  }, [offen]);
  const endet = (e: PointerEvent): void => {
    if (liegt.current?.id === e.pointerId) liegt.current = null;
    if (einer.current !== e.pointerId) return;
    einer.current = null;
    finger.hoch?.(ort(e));
  };
  return (
    <div
      ref={bild}
      className="skm-finger"
      onPointerDown={(e) => {
        // Nur ein Finger zählt, der zweite Handballen nicht.
        if (e.button > 0) return;
        const fange = (): void => { try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch { /* Der Finger ist schon wieder weg. */ } };
        if (finger.weiter && einer.current === null) liegt.current = { id: e.pointerId, maus: e.pointerType === 'mouse' };
        if (!offen) { if (finger.weiter) { fange(); ort(e); } return; }
        if (einer.current !== null) { if (finger.jeder) finger.runter?.(ort(e), false); return; }
        einer.current = e.pointerId;
        fange();
        beginnt();
        finger.runter?.(ort(e), e.pointerType === 'mouse');
      }}
      onPointerMove={(e) => {
        if (einer.current === e.pointerId) finger.zieht?.(ort(e), e.pointerType === 'mouse');
        else if (offen && finger.schwebt && einer.current === null && e.pointerType === 'mouse') { beginnt(); finger.schwebt(ort(e)); }
        else if (!offen && liegt.current?.id === e.pointerId) ort(e);
      }}
      onPointerUp={endet}
      onPointerCancel={endet}
      onLostPointerCapture={endet}
      onContextMenu={(e) => e.preventDefault()}
    >
      <svg className="skm-glas" viewBox={`0 0 ${GLAS * seiten} ${GLAS}`} preserveAspectRatio="none" aria-hidden="true">{children}</svg>
      {zeiger && <Zeigerbild art={zeiger} finger={finger} />}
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
  const { offen, beginnt } = useWerkstatt(), [unten] = useState(() => ({ current: new Set<string>(), stick: NULL as Ausschlag })), neu = useRef({ druck, los });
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

export const weich = (t: number): number => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
/** Geht der Reihe nach durch Halte: [Zeit, Ort]. Dazwischen gleitet die Hand. */
export function entlang(halte: readonly (readonly [number, Ort])[], t: number): Ort {
  let i = 0;
  while (i < halte.length - 1 && halte[i + 1]![0] <= t) i++;
  const [von, a] = halte[i]!, [bis, b] = halte[i + 1] ?? halte[i]!;
  const k = bis > von ? weich((t - von) / (bis - von)) : 0;
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
}

// ---------------------------------------------------------------- Teile

const STRICH = { stroke: FARBE.tinte, strokeWidth: 3, strokeLinejoin: 'round', strokeLinecap: 'round' } as const;

/** Die Hand des Alien mit dem Druckring darunter; sie macht vor, was zu tun ist, und arbeitet mit. `dreh` und `s` stehen fest, `setze` bewegt sie in jedem Bild;
 * `z` ist die Oberseite von dem, was sie anfasst. */
export function useHand(griff: Griff, dreh = -24, s = 0.84): { setze(o: Ort, druck?: boolean, k?: number, z?: number): void; weg(): void } {
  const { alien } = useWerkstatt().werk, { hand, ring } = useBau((m) => ({ hand: baueHand(m, griff, dreh, s, alien), ring: baueRing(m) }), [griff, dreh, s]);
  return {
    setze(o, druck = false, k = druck ? 0.94 : 1, z = 18) { hand.setze(o.x, o.y, { s: k, z: druck ? z : z + 14 }); if (druck) ring.setze(o.x, o.y, { z: z + 1 }); else ring.weg(); },
    weg() { hand.weg(); ring.weg(); },
  };
}

/** Wo eine Stelle des Felds auf dem Glas liegt und wie groß dort eine Einheit ist. */
function useAufGlas(): (x: number, y: number) => string {
  const { blick, seiten } = useWerkstatt();
  return (x, y) => { const o = blick.zumSchirm({ x, y }), r = blick.zumSchirm({ x: x + 10, y }); return `translate(${(o.x * GLAS * seiten).toFixed(1)} ${(o.y * GLAS).toFixed(1)}) scale(${(((r.x - o.x) * GLAS * seiten) / 10).toFixed(3)})`; };
}

/**
 * Eine Taste zum Ansehen, Mitte bei (x, y), je nachdem, womit gerade gespielt wird; mit dem Finger keine. `an`: ein Pfeil in Grad (0 zeigt nach
 * rechts), ein Zeichen oder die Leertaste. Zeichen, etwa Ziffern, gibt es am Controller nicht.
 */
export function Taste({ x, y, an }: { x: number; y: number; an: number | string | 'leer' }): ReactNode {
  const geraet = useGeraet(), auf = useAufGlas(), b = an === 'leer' ? 40 : 15;
  if (geraet === 'finger') return null;
  if (geraet === 'pad') return an === 'leer' ? <Padtaste x={x} y={y} an="ja" /> : typeof an === 'number' ? <Padtaste x={x} y={y} an={(['nachRechts', 'runter', 'nachLinks', 'hoch'] as const)[((an / 90) % 4 + 4) % 4]!} /> : null;
  return (
    <g className="skm-taste" transform={auf(x, y)}>
      <path d={`M${-b} -13H${b}V17H${-b}Z`} fill={FARBE.tinte} {...STRICH} />
      <path d={`M${-b} -15H${b}V11H${-b}Z`} fill={FARBE.creme} {...STRICH} />
      {an === 'leer' ? <path d="M-22 -1V4H22V-1" fill="none" {...STRICH} />
        : typeof an === 'number' ? <path transform={`translate(0 -2) rotate(${an})`} d="M-7 0H7M2 -5L7 0L2 5" fill="none" {...STRICH} />
          : <text y="5" textAnchor="middle" fontSize="19" fontWeight="900" fill={FARBE.tinte}>{an}</text>}
    </g>
  );
}
const Padtaste = ({ x, y, an }: { x: number; y: number; an: Padzeichenart }): ReactNode => <g className="skm-taste" transform={`${useAufGlas()(x, y)} scale(1.15)`}><Padbild an={an} familie={usePadArt()} /></g>;

/** Die vier Pfeiltasten, wie sie auf der Tastatur liegen, unten links beginnend bei (x, y); am Controller ist es der eine Stick. */
export function Pfeiltasten({ x, y }: { x: number; y: number }): ReactNode {
  return useGeraet() === 'pad' ? <Padtaste x={x + 68} y={y} an="stickLinks" /> : <><Taste x={x + 34} y={y - 34} an={-90} /><Taste x={x} y={y} an={180} /><Taste x={x + 34} y={y} an={90} /><Taste x={x + 68} y={y} an={0} /></>;
}
/** Stick und A, wo der Zeiger spielt. Nur am Controller: Am PC ist die Maus da. */
export function Zeigertasten({ x, y }: { x: number; y: number }): ReactNode {
  return useGeraet() === 'pad' ? <><Padtaste x={x} y={y} an="stickLinks" /><Padtaste x={x + 44} y={y} an="ja" /></> : null;
}

/** Seit wann `was` so ist, wie es ist (Uhr von `jetzt`); beim ersten Blick schon immer. */
export function useSeit(was: unknown): number {
  const r = useRef({ was, um: -Infinity });
  if (r.current.was !== was) r.current = { was, um: jetzt() };
  return r.current.um;
}
/** Gleitet dem Ziel nach; `k` ist der Anteil je Bild bei 60 Bildern in der Sekunde. */
export const nach = (o: Ort, ziel: Ort, k = 0.24): Ort => ({ x: o.x + (ziel.x - o.x) * k, y: o.y + (ziel.y - o.y) * k });
export const klemme = (n: number, von = 0, bis = 1): number => Math.min(bis, Math.max(von, n));
export type { Teil };
