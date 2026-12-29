/**
 * Laufen und Umsehen. Zwei Arten, einstellbar im Menü (steuerung.ts):
 *
 * `menschEingabe`, der Stick. Handy: Der linke Daumen läuft (der Stick entsteht, wo er aufsetzt), rechts wischen dreht den Blick, beides
 *   zugleich. PC: WASD oder Pfeile, Maus ziehen.
 * `menschZeigt`, wie beim Alien. Handy: Die Figur läuft dem Finger nach, solange er liegt; nah an ihr schleicht sie. Ein kurzer Tipp
 *   schickt sie dorthin. Wer rechts aufsetzt und zieht, dreht den Blick, auch mit dem einzigen Finger; ist er links aufgesetzt, darf er zum
 *   Laufen überallhin. PC: dasselbe mit der linken Maustaste, umgesehen wird mit der rechten. WASD geht weiter.
 *
 * Der Blick lässt sich immer drehen, auch wenn das Alien dicht dran ist und ihn sonst zu sich zieht: Solange der Finger liegt, gehört die
 * Kamera ihm allein (`haelt`). Auch wer auf einem der Knöpfe aufsetzt und zieht, dreht: Dort liegt der rechte Daumen ohnehin.
 *
 * Alle Knöpfe und die übrigen Tasten gehören der Anzeige (oberflaeche/tasten.ts); hörten beide darauf, spränge die Figur zweimal.
 */
import { TIPP_MS, TIPP_PX, type Zeiger } from './alien';
import { baueStick, lauftasten, type Richtung } from './stick';

export interface MenschZiele {
  /** Blick drehen, in CSS-Pixeln. */
  drehen(dx: number, dy: number): void;
  /** Ein Finger liegt zum Umsehen auf, auch wenn er gerade stillhält, oder er ist wieder weg. */
  haelt?(an: boolean): void;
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

interface Blick { readonly liegt: boolean; beginne(e: PointerEvent): void; loslassen(): void }
/** Der Finger oder die Maustaste, die den Blick dreht. Es gibt immer nur einen. */
function baueBlick(flaeche: HTMLElement, z: MenschZiele, signal: AbortSignal): Blick {
  /** `ab`: So weit muss er erst ziehen. Auf einem Knopf rutscht jeder Daumen ein wenig, und das Bild ruckte bei jedem Druck. */
  let da: { id: number; x: number; y: number; ab: number } | null = null;
  const beginne = (e: PointerEvent, ab = 0): void => { da = { id: e.pointerId, x: e.clientX, y: e.clientY, ab }; if (ab === 0) z.haelt?.(true); };
  const loslassen = (): void => { if (!da) return; da = null; z.haelt?.(false); };
  // Die Knöpfe liegen neben der Fläche und behalten ihren Finger; was ihm geschieht, kommt nur hier oben vorbei.
  const ringsum = flaeche.parentElement ?? flaeche;
  ringsum.addEventListener('pointerdown', (e) => {
    if (!da && e.pointerType !== 'mouse' && e.target instanceof Element && e.target.closest('.skj-knoepfe')) beginne(e, TIPP_PX);
  }, { signal });
  ringsum.addEventListener('pointermove', (e) => {
    if (da?.id !== e.pointerId) return;
    const dx = e.clientX - da.x, dy = e.clientY - da.y;
    if (Math.hypot(dx, dy) < da.ab) return;
    if (da.ab > 0) z.haelt?.(true); else z.drehen(dx, dy);
    Object.assign(da, { x: e.clientX, y: e.clientY, ab: 0 });
  }, { signal });
  const hoch = (e: PointerEvent): void => { if (da?.id === e.pointerId) loslassen(); };
  ringsum.addEventListener('pointerup', hoch, { signal });
  ringsum.addEventListener('pointercancel', hoch, { signal });
  return { get liegt() { return da !== null; }, beginne, loslassen };
}

export function menschEingabe(flaeche: HTMLElement, z: MenschZiele): MenschEingabe {
  const ab = new AbortController(), { signal } = ab, stick = baueStick(flaeche, signal, true), blick = baueBlick(flaeche, z, signal);

  flaeche.addEventListener('pointerdown', (e) => {
    const r = flaeche.getBoundingClientRect(), links = UEBERNOMMEN.has(e) || (e.pointerType !== 'mouse' && e.clientX - r.left < r.width * 0.5);
    if (links ? stick.liegt : blick.liegt) return;
    halteFest(flaeche, e);
    (links ? stick : blick).beginne(e);
  }, { signal });
  flaeche.addEventListener('pointermove', (e) => { stick.ziehe(e); }, { signal });
  const hoch = (e: PointerEvent): void => { stick.hoch(e); };
  flaeche.addEventListener('pointerup', hoch, { signal });
  flaeche.addEventListener('pointercancel', hoch, { signal });
  flaeche.addEventListener('contextmenu', (e) => e.preventDefault(), { signal });
  /** Fenster verloren: Das Loslassen käme nie an, die Figur liefe weiter. */
  window.addEventListener('blur', () => { stick.loslassen(); blick.loslassen(); }, { signal });

  return {
    richtung: () => stick.richtung(),
    entsorgen() {
      blick.loslassen();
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
/** Ab hier (Anteil der Breite) dreht ein Finger den Blick. Nicht genau die Hälfte: In der Mitte steht die Figur, und dicht neben ihr schleicht man. */
export const DREHSEITE = 0.6;
/** `drehseite`: 1, wo es nichts zu drehen gibt. */
export function menschZeigt(flaeche: HTMLElement, z: ZeigeZiele, drehseite = DREHSEITE): MenschZeigt {
  const ab = new AbortController(), { signal } = ab, tasten = lauftasten(signal), blick = baueBlick(flaeche, z, signal);
  let fuehrt: { id: number } | null = null;
  /** Der Druck, aus dem noch ein Tipp werden kann. */
  let tipp: (Zeiger & { id: number; um: number }) | null = null;
  const stelle = (e: PointerEvent): Zeiger => ({ x: e.clientX, y: e.clientY });
  const lassLos = (): void => { fuehrt = tipp = null; z.zeiger(null); };
  const rechts = (e: PointerEvent): boolean => { const r = flaeche.getBoundingClientRect(); return drehseite < 1 && !UEBERNOMMEN.has(e) && e.clientX - r.left >= r.width * drehseite; };

  flaeche.addEventListener('pointerdown', (e) => {
    const seite = e.pointerType !== 'mouse' && rechts(e), dreht = e.pointerType === 'mouse' ? e.button === 2 : seite || fuehrt !== null;
    if (dreht ? blick.liegt : fuehrt) return;
    halteFest(flaeche, e);
    if (dreht) {
      // Links zwei Finger fast zugleich heißt umsehen und nicht loslaufen. Rechts gilt das nicht: Dort setzen beide Daumen auch zusammen auf.
      if (!seite && tipp && e.timeStamp - tipp.um < TIPP_MS) lassLos();
      // Auch rechts schickt ein kurzer Tipp sie los, solange kein anderer Finger führt.
      if (seite && !fuehrt) tipp = { id: e.pointerId, ...stelle(e), um: e.timeStamp };
      blick.beginne(e);
      return;
    }
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    fuehrt = { id: e.pointerId };
    tipp = { id: e.pointerId, ...stelle(e), um: e.timeStamp };
    z.zeiger(stelle(e));
  }, { signal });
  flaeche.addEventListener('pointermove', (e) => {
    // Bei der Maus haben beide Tasten dieselbe Nummer: Die rechte dreht, die linke führt, und beides geht zugleich.
    if (e.pointerType === 'mouse') {
      // Eine zweite Taste meldet der Browser nur als Bewegung, ebenso, wenn eine von beiden wieder oben ist.
      if (e.button === 2) { if (e.buttons & 2) blick.beginne(e); else blick.loslassen(); }
      if (e.button === 0 && !(e.buttons & 1) && fuehrt) lassLos();
      if (e.button === 0 && e.buttons & 1 && !fuehrt) fuehrt = { id: e.pointerId };
    }
    if (tipp?.id === e.pointerId && Math.hypot(e.clientX - tipp.x, e.clientY - tipp.y) > TIPP_PX) tipp = null;
    if (fuehrt?.id === e.pointerId) z.zeiger(stelle(e));
  }, { signal });
  const hoch = (e: PointerEvent): void => {
    // Hingeschickt wird dorthin, wo der Finger aufsetzte: Beim Abheben rollt er noch ein Stück.
    const hin = e.type === 'pointerup' && tipp?.id === e.pointerId && e.timeStamp - tipp.um < TIPP_MS ? { x: tipp.x, y: tipp.y } : null;
    if (tipp?.id === e.pointerId) tipp = null;
    if (fuehrt?.id === e.pointerId) lassLos(); else if (fuehrt) return;
    if (hin) z.geheZu(hin);
  };
  flaeche.addEventListener('pointerup', hoch, { signal });
  flaeche.addEventListener('pointercancel', hoch, { signal });
  flaeche.addEventListener('contextmenu', (e) => e.preventDefault(), { signal });
  const allesLos = (): void => { tasten.loslassen(); blick.loslassen(); lassLos(); };
  window.addEventListener('blur', allesLos, { signal });

  return {
    richtung: () => tasten.richtung(),
    langsam: () => tasten.langsam(),
    entsorgen() { ab.abort(); allesLos(); },
  };
}
