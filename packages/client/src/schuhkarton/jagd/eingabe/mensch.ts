/**
 * Laufen und Umsehen. Zwei Arten, einstellbar im Menü (steuerung.ts):
 *
 * `menschEingabe`, der Stick. Handy: Der linke Daumen läuft (der Stick entsteht, wo er aufsetzt), rechts wischen dreht den Blick, beides
 *   zugleich. PC: WASD oder Pfeile, Maus ziehen.
 * `menschZeigt`, wie beim Alien. Handy: Die Figur läuft dem Finger nach, solange er liegt; nah an ihr schleicht sie. Ein kurzer Tipp
 *   schickt sie dorthin, ein zweiter Finger dreht den Blick. PC: dasselbe mit der linken Maustaste, umgesehen wird mit der rechten. WASD geht weiter.
 *
 * Alle Knöpfe und die übrigen Tasten gehören der Anzeige (oberflaeche/tasten.ts); hörten beide darauf, spränge die Figur zweimal.
 */
import { TIPP_MS, TIPP_PX, type Zeiger } from './alien';
import { baueStick, lauftasten, type Richtung } from './stick';

export interface MenschZiele {
  /** Blick drehen, in CSS-Pixeln. */
  drehen(dx: number, dy: number): void;
}
export interface MenschEingabe {
  richtung(): Richtung;
  entsorgen(): void;
}

const UEBERNOMMEN = new WeakSet<Event>();
/** Ein Finger, der woanders aufgesetzt hat, läuft ab jetzt, auch in der rechten Hälfte: Dort liegt quer die Karte zum Knacken. */
export function laufAb(flaeche: HTMLElement, e: { pointerId: number; pointerType: string; isPrimary: boolean }, ab: { x: number; y: number }): void {
  const druck = new PointerEvent('pointerdown', { pointerId: e.pointerId, pointerType: e.pointerType, isPrimary: e.isPrimary, clientX: ab.x, clientY: ab.y });
  UEBERNOMMEN.add(druck);
  flaeche.dispatchEvent(druck);
}
const halteFest = (flaeche: HTMLElement, e: PointerEvent): void => { try { flaeche.setPointerCapture(e.pointerId); } catch { /* Der Finger ist schon wieder weg. */ } };

export function menschEingabe(flaeche: HTMLElement, z: MenschZiele): MenschEingabe {
  const ab = new AbortController(), { signal } = ab, stick = baueStick(flaeche, signal, true);
  let blick: { id: number; x: number; y: number } | null = null;

  flaeche.addEventListener('pointerdown', (e) => {
    const r = flaeche.getBoundingClientRect(), links = UEBERNOMMEN.has(e) || (e.pointerType !== 'mouse' && e.clientX - r.left < r.width * 0.5);
    if (links ? stick.liegt : blick) return;
    halteFest(flaeche, e);
    if (links) stick.beginne(e); else blick = { id: e.pointerId, x: e.clientX, y: e.clientY };
  }, { signal });
  flaeche.addEventListener('pointermove', (e) => {
    stick.ziehe(e);
    if (blick?.id !== e.pointerId) return;
    z.drehen(e.clientX - blick.x, e.clientY - blick.y);
    blick.x = e.clientX;
    blick.y = e.clientY;
  }, { signal });
  const hoch = (e: PointerEvent): void => { stick.hoch(e); if (blick?.id === e.pointerId) blick = null; };
  flaeche.addEventListener('pointerup', hoch, { signal });
  flaeche.addEventListener('pointercancel', hoch, { signal });
  flaeche.addEventListener('contextmenu', (e) => e.preventDefault(), { signal });
  /** Fenster verloren: Das Loslassen käme nie an, die Figur liefe weiter. */
  window.addEventListener('blur', () => { stick.loslassen(); blick = null; }, { signal });

  return {
    richtung: () => stick.richtung(),
    entsorgen() {
      blick = null;
      ab.abort();
      stick.entsorgen();
    },
  };
}

export interface ZeigeZiele extends MenschZiele {
  /** Hier liegt der Finger. null: Er ist weg, sie bleibt stehen. */
  zeiger(z: Zeiger | null): void;
  /** Kurz getippt: dorthin laufen, auch ohne Finger. */
  geheZu(z: Zeiger): void;
}
export interface MenschZeigt extends MenschEingabe { /** Umschalt ist unten: schleichen, wie weit der Zeiger auch weg ist. */ langsam(): boolean }
export function menschZeigt(flaeche: HTMLElement, z: ZeigeZiele): MenschZeigt {
  const ab = new AbortController(), { signal } = ab, tasten = lauftasten(signal);
  let fuehrt: { id: number } | null = null, blick: { id: number; x: number; y: number } | null = null;
  /** Der Druck, aus dem noch ein Tipp werden kann. */
  let tipp: (Zeiger & { um: number }) | null = null;
  const stelle = (e: PointerEvent): Zeiger => ({ x: e.clientX, y: e.clientY });
  const lassLos = (): void => { fuehrt = tipp = null; z.zeiger(null); };

  flaeche.addEventListener('pointerdown', (e) => {
    const dreht = e.pointerType === 'mouse' ? e.button === 2 : fuehrt !== null;
    if (dreht ? blick : fuehrt) return;
    halteFest(flaeche, e);
    if (dreht) {
      // Zwei Finger fast zugleich heißt umsehen und nicht loslaufen: Sonst käme niemand dazu, sich aus einem Versteck heraus umzusehen.
      if (tipp && e.timeStamp - tipp.um < TIPP_MS) lassLos();
      blick = { id: e.pointerId, ...stelle(e) };
      return;
    }
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    fuehrt = { id: e.pointerId };
    tipp = { ...stelle(e), um: e.timeStamp };
    z.zeiger(stelle(e));
  }, { signal });
  flaeche.addEventListener('pointermove', (e) => {
    // Bei der Maus haben beide Tasten dieselbe Nummer: Die rechte dreht, die linke führt, und beides geht zugleich.
    if (blick?.id === e.pointerId) {
      z.drehen(e.clientX - blick.x, e.clientY - blick.y);
      Object.assign(blick, stelle(e));
    }
    if (e.pointerType === 'mouse') {
      // Eine zweite Taste meldet der Browser nur als Bewegung, ebenso, wenn eine von beiden wieder oben ist.
      if (e.button === 2) blick = e.buttons & 2 ? { id: e.pointerId, ...stelle(e) } : null;
      if (e.button === 0 && !(e.buttons & 1) && fuehrt) lassLos();
      if (e.button === 0 && e.buttons & 1 && !fuehrt) fuehrt = { id: e.pointerId };
    }
    if (fuehrt?.id !== e.pointerId) return;
    if (tipp && Math.hypot(e.clientX - tipp.x, e.clientY - tipp.y) > TIPP_PX) tipp = null;
    z.zeiger(stelle(e));
  }, { signal });
  const hoch = (e: PointerEvent): void => {
    if (blick?.id === e.pointerId) blick = null;
    if (fuehrt?.id !== e.pointerId) return;
    // Hingeschickt wird dorthin, wo der Finger aufsetzte: Beim Abheben rollt er noch ein Stück.
    const hin = e.type === 'pointerup' && tipp && e.timeStamp - tipp.um < TIPP_MS ? { x: tipp.x, y: tipp.y } : null;
    lassLos();
    if (hin) z.geheZu(hin);
  };
  flaeche.addEventListener('pointerup', hoch, { signal });
  flaeche.addEventListener('pointercancel', hoch, { signal });
  flaeche.addEventListener('contextmenu', (e) => e.preventDefault(), { signal });
  const allesLos = (): void => { tasten.loslassen(); blick = null; lassLos(); };
  window.addEventListener('blur', allesLos, { signal });

  return {
    richtung: () => tasten.richtung(),
    langsam: () => tasten.langsam(),
    entsorgen() { ab.abort(); allesLos(); },
  };
}
