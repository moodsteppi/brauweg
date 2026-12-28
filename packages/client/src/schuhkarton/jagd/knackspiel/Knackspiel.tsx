/**
 * Die Karte zum Knacken: acht kurze Spiele, die über dem unteren Rand des Bildes liegen. Das Haus bleibt darüber frei, denn wer hier
 * spielt, muss die Hand kommen sehen. Hier stehen Rahmen, Finger und Tasten; jedes Spiel hat seine eigene Datei (teil.tsx). Gewertet
 * wird im Server; was man tut, zeigt die Karte sofort (knackbuch.ts).
 *
 * Weglaufen bricht ab. Wo nur getippt wird, wird aus einem Zug mit dem Finger wieder Laufen: Die Karte gibt ihn an die Spielfläche
 * darunter ab (`onWeg`). Wo der Finger selbst zieht oder hält, geht das nur neben der Karte. Am PC spielen Leertaste, Pfeile und
 * Ziffern, gelaufen wird mit WASD.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, type PointerEvent, type ReactNode } from 'react';

import type { KnackArt, KnackZug, Knackaufgabe, Stelle } from '@brauweg/schuhkarton-kern/jagd/typen';
import { DT, KNACKFELD } from '@brauweg/schuhkarton-kern/jagd/werte';

import { t } from '../../../i18n';
import { fuehle } from '../../oberflaeche/fuehlbar';
import { aufBuehne, jetzt, useBilder } from '../minispiele/Buehne';
import { draht } from './Draht';
import { hebel } from './Hebel';
import { Knackbuch, type Knackbild, type Knackstelle, type Regung } from './knackbuch';
import './knackspiel.css';
import { latten } from './Latten';
import { merken } from './Merken';
import { schloss } from './Schloss';
import { Schlossbild, type Hand, type Spielteil, type Taste, type Tisch } from './teil';
import { tresor } from './Tresor';
import { wippe } from './Wippe';
import { wischen } from './Wischen';

/** So weit (px) darf der Finger beim Tippen rutschen; darüber hinaus will jemand weg. */
const WEG_PX = 44;
const KARTE = { x: 0, y: 0, ...KNACKFELD };

const TEILE = { schloss, hebel, wischen, latten, draht, tresor, merken, wippe } satisfies Record<KnackArt, unknown>;
/** Die Aufgabe trägt ihr Spiel im Feld `art`; welches es ist, weiß der Übersetzer hier nicht mehr. */
const teilFuer = (art: KnackArt): Spielteil<Knackaufgabe> => TEILE[art] as unknown as Spielteil<Knackaufgabe>;

export interface KnackspielProps {
  stelle: Knackstelle;
  /** Die Serverzeit, wie sie gerade auf dem Bildschirm steht. */
  zeit: () => number;
  schicke: (zug: KnackZug) => number;
  /** Der Finger will laufen: Die Spielfläche übernimmt ihn dort, wo er aufgesetzt hat. */
  onWeg?: (e: PointerEvent, ab: { x: number; y: number }) => void;
}

// ---------------------------------------------------------------- Tasten

const PFEILE: Record<string, readonly [taste: Taste, x: number, y: number]> = { ArrowLeft: ['links', -1, 0], ArrowRight: ['rechts', 1, 0], ArrowUp: ['hoch', 0, -1], ArrowDown: ['runter', 0, 1] };
/** Was diese Taste auf der Karte bedeutet; undefined: nichts, sie gehört jemand anderem. */
function tasteFuer(code: string): Taste | undefined {
  if (code === 'Space' || code === 'KeyE') return 'druck';
  const ziffer = /^(?:Digit|Numpad)([0-9])$/.exec(code);
  return ziffer ? Number(ziffer[1]) : PFEILE[code]?.[0];
}

/**
 * Tasten auf der Karte. Sie hört vor allen anderen zu und gibt nichts davon weiter: Dieselben Pfeile laufen sonst los und brächen das
 * Knacken ab, die Leertaste spränge, und eine Ziffer täte, was sie in der Anzeige tut. Liefert die Pfeile, die gerade liegen.
 */
function useTasten(taste: (t: Taste) => void, lass: () => void): Set<string> {
  const [unten] = useState(() => new Set<string>()), neu = useRef({ taste, lass });
  useLayoutEffect(() => { neu.current = { taste, lass }; });
  // Schon mit dem ersten Bild der Karte, nicht erst danach.
  useLayoutEffect(() => {
    const runter = (e: KeyboardEvent): void => {
      const was = tasteFuer(e.code);
      if (was === undefined || e.ctrlKey || e.metaKey || e.altKey || (e.target instanceof HTMLElement && e.target.closest('[role=dialog]'))) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.repeat) return;
      if (PFEILE[e.code]) unten.add(e.code);
      neu.current.taste(was);
    };
    const hoch = (e: KeyboardEvent): void => { unten.delete(e.code); };
    // Wer das Fenster wechselt, lässt Taste und Finger woanders los.
    const weg = (): void => { unten.clear(); neu.current.lass(); };
    window.addEventListener('keydown', runter, true); window.addEventListener('keyup', hoch, true); window.addEventListener('blur', weg);
    return () => { window.removeEventListener('keydown', runter, true); window.removeEventListener('keyup', hoch, true); window.removeEventListener('blur', weg); };
  }, [unten]);
  return unten;
}
function pfeile(unten: ReadonlySet<string>): { x: number; y: number } {
  let x = 0, y = 0;
  // In der Reihenfolge, in der sie gedrückt wurden: Beim schnellen Wechsel liegt die alte oft noch.
  for (const code of unten) { const [, dx, dy] = PFEILE[code]!; if (dx) x = dx; if (dy) y = dy; }
  return { x, y };
}

// ---------------------------------------------------------------- Karte

interface Finger { x: number; y: number; ort: Stelle; maus: boolean }

export function Knackspiel({ stelle, zeit, schicke, onWeg }: KnackspielProps): ReactNode {
  const karte = useRef<HTMLDivElement>(null), feld = useRef<HTMLDivElement>(null), stand = useRef<HTMLElement>(null), schickt = useRef(schicke), [, zeichne] = useReducer((n: number) => n + 1, 0);
  schickt.current = schicke;
  /**
   * Die Karte geht einen Takt nach. Der Server wertet keinen Zug für später als seinen letzten Takt, und bei einer schnellen Leitung
   * wäre die Zeit auf dem Bildschirm schon weiter: Er sähe den Zeiger noch neben dem Grünen, das man hier getroffen hat.
   */
  const uhr = useCallback(() => zeit() - DT, [zeit]);
  const buch = useMemo(() => new Knackbuch((zug) => schickt.current(zug)), []);
  // Schon beim Zeichnen, nicht danach: Sonst stünde für ein Bild noch das alte Schloss da.
  useMemo(() => buch.sicht(stelle, uhr()), [buch, stelle, uhr]);
  const { spiel } = buch, bild = buch.bild(uhr())!, { aufgabe } = bild, { art } = aufgabe, teil = teilFuer(art), { Bild } = teil;

  const [regung, setRegung] = useState<{ art: 'gut' | 'fehler'; nr: number } | null>(null);
  const zeige = useCallback((r: Regung): Regung => {
    if (r) { fuehle(r === 'gut' ? 'druck' : 'gesperrt'); setRegung((alt) => ({ art: r, nr: (alt?.nr ?? 0) + 1 })); zeichne(); }
    return r;
  }, []);

  const uhrzeit = useRef(uhr);
  uhrzeit.current = uhr;
  const griff = useRef<Hand>({}), unten = useTasten((was) => griff.current.taste?.(was), () => lassAlles.current());
  const tisch = useMemo((): Tisch => {
    const zeitJetzt = (): number => uhrzeit.current();
    let letztes: Knackbild | null = null;
    return {
      // Kommt mitten im Zeichnen schon das nächste Spiel, sieht dieses noch einmal seinen eigenen letzten Stand.
      bild() { const b = buch.spiel === spiel ? buch.bild(zeitJetzt()) : null; return b ? (letztes = b) : letztes!; },
      zeit: zeitJetzt,
      frei: () => buch.spiel === spiel && buch.frei(zeitJetzt()),
      tu: (zug) => zeige(buch.zug(zug, zug.um)),
      sammle: (zug) => zeige(buch.sammle(zug, zug.um)),
      leere: () => buch.leere(zeitJetzt()),
      pfeile: () => pfeile(unten),
    };
  }, [buch, spiel, unten, zeige]);
  const hand = useMemo(() => { tisch.bild(); return teil.hand(tisch); }, [teil, tisch]);

  const finger = useRef(new Map<number, Finger>()), aktiv = useRef<number | null>(null);
  /** Hebt den führenden Finger; liegt noch einer, führt der weiter: So wechseln sich an der Wippe zwei Daumen ab. */
  const lass = (id: number): void => {
    if (!finger.current.delete(id) || aktiv.current !== id) return;
    const [naechster, f] = [...finger.current].at(-1) ?? [null, null];
    aktiv.current = naechster;
    if (f && teil.zieht) hand.runter?.(f.ort, f.maus); else hand.hoch?.();
  };
  const lassAlles = useRef(() => undefined as void);
  lassAlles.current = () => { finger.current.clear(); aktiv.current = null; hand.hoch?.(); };

  // Ein neues Spiel unter dem Finger, der noch vom vorigen liegt: Wo er ohnehin liegen bleibt, gilt er weiter.
  useLayoutEffect(() => {
    griff.current = hand;
    const f = aktiv.current === null ? undefined : finger.current.get(aktiv.current);
    if (f && teil.zieht) hand.runter?.(f.ort, f.maus);
    fuehle('halten');
  }, [hand, teil]);
  // Wer weggeht, lässt los, auch wenn der Finger noch auf dem Glas liegt.
  useEffect(() => () => { unten.clear(); griff.current.hoch?.(); }, [unten]);

  const satzFuer = (b: Knackbild, um: number): string => (b.gesperrt ? `fehler.${art}` : stelle.knack.ziel.art === 'glas' ? 'glas' : teil.satz?.(b.aufgabe, um) ?? art);
  const satz = satzFuer(bild, uhr()), gezeigt = useRef(''), zuletzt = useRef(jetzt());
  gezeigt.current = `${satz} ${bild.fertig}`;
  useBilder((um) => {
    const dt = Math.min(0.1, Math.max(0, um - zuletzt.current));
    zuletzt.current = um;
    griff.current.bild?.(dt);
    zeige(buch.schritt(uhr()));
    const b = buch.bild(uhr())!;
    stand.current!.style.transform = `scaleX(${b.fortschritt.toFixed(3)})`;
    // Das Ende der Sperre soll man sofort sehen, nicht erst mit der nächsten Sicht.
    const da = `${satzFuer(b, uhr())} ${b.fertig}`;
    if (gezeigt.current !== da) { gezeigt.current = da; zeichne(); }
  });

  const aufFeld = (e: PointerEvent): Stelle => {
    const o = aufBuehne((feld.current ?? karte.current)!.getBoundingClientRect(), e.clientX, e.clientY, KARTE);
    return [o.x, o.y];
  };
  return (
    <div ref={karte} className="skk" data-art={art} data-gesperrt={bild.gesperrt || undefined} data-fertig={bild.fertig || undefined} data-regung={regung && `${regung.art}${regung.nr % 2}`} role="group" aria-label={t(`schuhkarton.jagd.knack.${art}`)}
      onPointerDown={(e) => {
        if (e.button > 0) return;
        const f: Finger = { x: e.clientX, y: e.clientY, ort: aufFeld(e), maus: e.pointerType === 'mouse' };
        finger.current.set(e.pointerId, f);
        aktiv.current = e.pointerId;
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* Der Finger ist schon wieder weg. */ }
        hand.runter?.(f.ort, f.maus);
      }}
      onPointerMove={(e) => {
        const f = finger.current.get(e.pointerId);
        if (!f) return;
        if (teil.zieht) { f.ort = aufFeld(e); if (aktiv.current === e.pointerId) hand.zieht?.(f.ort); return; }
        if (!onWeg || f.maus || Math.hypot(e.clientX - f.x, e.clientY - f.y) < WEG_PX) return;
        lass(e.pointerId);
        onWeg(e, { x: f.x, y: f.y });
      }}
      onPointerUp={(e) => lass(e.pointerId)} onPointerCancel={(e) => lass(e.pointerId)} onLostPointerCapture={(e) => lass(e.pointerId)} onContextMenu={(e) => e.preventDefault()}>
      <header>
        {stelle.riegel > 0 && (
          <span className="skk-riegel" aria-hidden="true">
            {Array.from({ length: stelle.riegel }, (_, i) => <svg key={i} viewBox="-34 -42 68 88" data-auf={i < stelle.auf || undefined}><Schlossbild x={0} y={4} s={1} auf={i < stelle.auf} /></svg>)}
          </span>
        )}
        <p role="status">{t(`schuhkarton.jagd.knack.${satz}`)}</p>
      </header>
      <div ref={feld} className="skk-spiel" key={spiel}><Bild aufgabe={aufgabe} gesperrt={bild.gesperrt} tisch={tisch} hand={hand} /></div>
      {teil.taste && <kbd>{t(`schuhkarton.jagd.knack.taste.${teil.taste}`)}</kbd>}
      <span className="skk-stand" aria-hidden="true"><i ref={stand} /></span>
    </div>
  );
}
