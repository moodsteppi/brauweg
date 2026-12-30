/**
 * Fliegen beim Zuschauen (zuschauerkamera.ts), mit allem, was da ist.
 *
 * Finger: links entsteht der Stick, wo der Daumen aufsetzt, rechts dreht man den Blick, und zwei Finger ziehen sich heran oder schieben sich weg.
 * PC: WASD oder Pfeile, Leertaste hinauf, Umschalt hinab, Mausrad vor und zurück. Controller: linker Stick, RT hinauf, LT hinab.
 * Umsehen mit der gefangenen Maus und dem rechten Stick geht weiter wie im Spiel (zusatz.ts), sonst verlöre man die Maus genau beim Entkommen. Die
 * Knöpfe gehören auch hier der Anzeige.
 */
import { ZOOM, type Lenkung } from '../zuschauerkamera';
import { beimErstenFinger } from './mensch';
import { FENSTER } from './navigation';
import { empfangePad, RANG } from './padquelle';
import { RUHE, type Padstand } from './padwerte';
import { baueStick, SCHLEICHEN } from './stick';

export interface Zuschauziele {
  /** Blick drehen, in CSS-Pixeln. */
  drehen(dx: number, dy: number): void;
  /** Der Finger hält den Blick fest. */
  haelt(an: boolean): void;
  /** Vor (positiv) und zurück, in Sekunden vollen Flugs. */
  zoomen(s: number): void;
}
export interface Zuschaueingabe { lenkung(): Lenkung; entsorgen(): void }

/** Zwei Finger gehören zusammen, wenn sie so kurz nacheinander (ms) und so nah beieinander (Bildpunkte) aufsetzen. Zwei Daumen liegen weiter auseinander. */
const ZUSAMMEN = { ms: 260, px: 210 } as const;
/** Ein Raster am Mausrad meldet so viel; Touchpads melden viel öfter viel weniger. */
const RASTER = 100;
/** So weit (Bildpunkte) muss es schon gezogen sein. Ein Tipp daneben oder der Klick, der die Maus fängt, wirft sonst aus der Übersicht. */
const ZIEHT = 6;

export function zuschauEingabe(flaeche: HTMLElement, z: Zuschauziele): Zuschaueingabe {
  const ab = new AbortController(), { signal } = ab, stick = baueStick(flaeche, signal, false);
  const finger = new Map<number, { x: number; y: number; links: boolean; um: number; zieht: boolean }>();
  /** Der Zeiger, der den Blick dreht, und wie weit die zwei Finger beim Zoomen auseinander sind. */
  let blick: number | null = null, weite: number | null = null;
  let pad: Padstand = RUHE;
  const nimmBlick = (id: number): void => { blick = id; z.haelt(true); }, lassBlick = (): void => { if (blick === null) return; blick = null; z.haelt(false); };
  const auseinander = (): number => { const [a, b] = [...finger.values()]; return a && b ? Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)) : 20; };

  beimErstenFinger(flaeche, signal, () => { finger.clear(); weite = null; stick.abheben(); lassBlick(); });
  flaeche.addEventListener('pointerdown', (e) => {
    try { flaeche.setPointerCapture(e.pointerId); } catch { /* Der Finger ist schon wieder weg. */ }
    if (e.pointerType === 'mouse') { if (blick === null && e.button === 0) { nimmBlick(e.pointerId); finger.set(e.pointerId, { x: e.clientX, y: e.clientY, links: false, um: e.timeStamp, zieht: false }); } return; }
    const r = flaeche.getBoundingClientRect(), da = { x: e.clientX, y: e.clientY, links: e.clientX - r.left < r.width * 0.5, um: e.timeStamp, zieht: false }, [erster] = [...finger.values()];
    if (finger.size >= 2) return;
    finger.set(e.pointerId, da);
    if (erster && (erster.links === da.links || (da.um - erster.um < ZUSAMMEN.ms && Math.hypot(da.x - erster.x, da.y - erster.y) < ZUSAMMEN.px))) {
      stick.loslassen();
      lassBlick();
      weite = auseinander();
      return;
    }
    if (da.links) stick.beginne(e); else nimmBlick(e.pointerId);
  }, { signal });
  flaeche.addEventListener('pointermove', (e) => {
    const f = finger.get(e.pointerId);
    if (!f) return;
    const dx = e.clientX - f.x, dy = e.clientY - f.y;
    f.zieht ||= Math.hypot(dx, dy) >= ZIEHT;
    if (blick === e.pointerId && !f.zieht) return;
    Object.assign(f, { x: e.clientX, y: e.clientY });
    if (weite !== null) {
      if (finger.size < 2) return;
      const neu = auseinander();
      z.zoomen(ZOOM.finger * Math.log2(neu / weite));
      weite = neu;
      return;
    }
    if (blick !== e.pointerId) stick.ziehe(e); else if (f.zieht) z.drehen(dx, dy);
  }, { signal });
  const hoch = (e: PointerEvent): void => {
    if (!finger.delete(e.pointerId)) return;
    if (blick === e.pointerId) lassBlick();
    stick.hoch(e);
    // Der zweite Finger, der noch liegt, dreht danach nicht auf einmal: Erst wenn beide weg sind, zählt wieder jeder für sich.
    if (finger.size === 0) weite = null;
  };
  flaeche.addEventListener('pointerup', hoch, { signal });
  flaeche.addEventListener('pointercancel', hoch, { signal });
  flaeche.addEventListener('contextmenu', (e) => e.preventDefault(), { signal });
  flaeche.addEventListener('wheel', (e) => {
    e.preventDefault();
    const d = e.deltaMode === 0 ? e.deltaY / RASTER : e.deltaY / 3;
    if (d !== 0) z.zoomen(-Math.sign(d) * Math.min(1.5, Math.abs(d)) * ZOOM.rad);
  }, { signal, passive: false });

  const unten = new Set<string>();
  // Im offenen Menü drückt die Leertaste den Knopf, auf dem man steht.
  window.addEventListener('keydown', (e) => { if (e.target instanceof HTMLElement && e.target.closest(FENSTER)) return; if (!e.ctrlKey && !e.metaKey && !e.altKey && /^(?:Space|Shift(?:Left|Right))$/.test(e.code)) unten.add(e.code); }, { signal });
  window.addEventListener('keyup', (e) => { unten.delete(e.code); }, { signal });
  const allesLos = (): void => { finger.clear(); weite = null; unten.clear(); stick.loslassen(); lassBlick(); };
  window.addEventListener('blur', allesLos, { signal });

  const abPad = empfangePad({ rang: RANG.spiel, stickSofort: true, lass() { pad = RUHE; }, bild(p) { pad = p; } });

  return {
    lenkung() {
      const runter = unten.has('ShiftLeft') || unten.has('ShiftRight'), r = stick.richtung(), f = runter ? 1 / SCHLEICHEN : 1;
      const rechts = r.rechts * f + pad.links.x, vor = r.vor * f - pad.links.y, l = Math.max(1, Math.hypot(rechts, vor));
      return { rechts: rechts / l, vor: vor / l, hoch: Math.max(-1, Math.min(1, (unten.has('Space') ? 1 : 0) - (runter ? 1 : 0) + pad.rt - pad.lt)) };
    },
    entsorgen() { allesLos(); ab.abort(); abPad(); stick.entsorgen(); },
  };
}
