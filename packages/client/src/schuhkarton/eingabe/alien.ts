/**
 * Steuerung des Alien. Handy: Ein Finger führt die Hand; ruht er kurz, greift sie zu und lässt erst mit
 * dem Finger wieder los. Zwei Finger drehen das Haus. PC: Die Hand folgt der Maus, linke Taste greift,
 * rechte Taste dreht. 1 und 2 sind die Knöpfe „Geschenk“ und „Prüfen“. Ziffern gehen zuerst an die Anzeige: Bei
 * offenem Regal wählen sie das Geschenk, sonst sind 3, 4 und 5 Kippen, Schütteln und Wand.
 */
import type { Punkt } from '@brauweg/schuhkarton-kern/typen';

import { tipptText } from './mensch';

/** So lange muss der Finger ruhen, bis die Hand zugreift. */
export const GREIFEN_MS = 260;
const RUHE_PX = 12;
/** Die Hand liegt am Handy über dem Finger, sonst verdeckt er genau das, was man greifen will. */
const UEBER_DEM_FINGER = 44;
const DREHEN_JE_PX = 0.007;

export interface AlienZiele {
  /** Punkt im Haus unter einer Stelle des Bildschirms. */
  boden(clientX: number, clientY: number): Punkt | null;
  fuehre(p: Punkt, greift: boolean): void;
  loslassen(): void;
  drehen(um: number): void;
  geschenk(): void;
  pruefen(): void;
  /** Wo der eine führende Finger liegt und worauf er zeigt; null, sobald keiner mehr führt. Nie bei der Maus. */
  finger?(f: Fingerlage | null): void;
  /** 1 bis 9. `true` heißt: verbraucht, die Taste ist dann kein Knopf mehr (offenes Regal). */
  ziffer?(n: number): boolean;
}
export interface Fingerlage { x: number; y: number; zielX: number; zielY: number; greift: boolean }

export function alienEingabe(flaeche: HTMLElement, z: AlienZiele): { entsorgen(): void } {
  const finger = new Map<number, { x: number; y: number }>();
  let greift = false, drehtMaus = false, ort = { x: 0, y: 0 }, ruhe = { x: 0, y: 0 };
  let uhr: ReturnType<typeof setTimeout> | undefined;
  /** Nach dem Drehen führt der übrig gebliebene Finger nicht plötzlich die Hand. */
  let gesperrt = false;

  const fuehre = (): void => { const p = z.boden(ort.x, ort.y); if (p) z.fuehre(p, greift); };
  const melde = (): void => z.finger?.({ x: ort.x, y: ort.y + UEBER_DEM_FINGER, zielX: ort.x, zielY: ort.y, greift });
  const lassLos = (): void => { clearTimeout(uhr); greift = false; z.finger?.(null); z.loslassen(); };
  const warteAufRuhe = (): void => {
    clearTimeout(uhr);
    ruhe = { ...ort };
    uhr = setTimeout(() => { greift = true; melde(); fuehre(); }, GREIFEN_MS);
  };

  const runter = (e: PointerEvent): void => {
    try { flaeche.setPointerCapture(e.pointerId); } catch { /* Der Finger ist schon wieder weg. */ }
    if (e.pointerType === 'mouse') {
      if (e.button === 2) { drehtMaus = true; ort = { x: e.clientX, y: e.clientY }; }
      else if (e.button === 0) { greift = true; ort = { x: e.clientX, y: e.clientY }; fuehre(); }
      return;
    }
    finger.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (finger.size === 1) { gesperrt = false; ort = { x: e.clientX, y: e.clientY - UEBER_DEM_FINGER }; melde(); fuehre(); warteAufRuhe(); }
    else { gesperrt = true; lassLos(); }
  };
  const bewegt = (e: PointerEvent): void => {
    if (e.pointerType === 'mouse') {
      if (drehtMaus) z.drehen((e.clientX - ort.x) * -DREHEN_JE_PX);
      ort = { x: e.clientX, y: e.clientY };
      if (!drehtMaus) fuehre();
      return;
    }
    const alt = finger.get(e.pointerId);
    if (!alt) return;
    if (finger.size === 2) {
      const [a, b] = [...finger.values()] as [typeof alt, typeof alt];
      const vorher = { mitte: (a.x + b.x) / 2, winkel: Math.atan2(b.y - a.y, b.x - a.x) };
      alt.x = e.clientX; alt.y = e.clientY;
      const nachher = { mitte: (a.x + b.x) / 2, winkel: Math.atan2(b.y - a.y, b.x - a.x) };
      const dreh = Math.atan2(Math.sin(nachher.winkel - vorher.winkel), Math.cos(nachher.winkel - vorher.winkel));
      z.drehen((nachher.mitte - vorher.mitte) * -DREHEN_JE_PX - dreh);
      return;
    }
    alt.x = e.clientX; alt.y = e.clientY;
    if (gesperrt || finger.size !== 1) return;
    ort = { x: e.clientX, y: e.clientY - UEBER_DEM_FINGER };
    melde();
    fuehre();
    if (!greift && Math.hypot(ort.x - ruhe.x, ort.y - ruhe.y) > RUHE_PX) warteAufRuhe();
  };
  const hoch = (e: PointerEvent): void => {
    if (e.pointerType === 'mouse') {
      if (e.button === 2) drehtMaus = false; else if (e.button === 0) lassLos();
      return;
    }
    if (finger.delete(e.pointerId) && finger.size === 0) lassLos();
  };
  const abbruch = (e: PointerEvent): void => { finger.delete(e.pointerId); drehtMaus = false; lassLos(); };
  const keinMenue = (e: Event): void => e.preventDefault();
  const taste = (e: KeyboardEvent): void => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || tipptText(e.target)) return;
    const ziffer = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
    if (ziffer && z.ziffer?.(Number(ziffer[1]))) return;
    if (e.code === 'Digit1' || e.code === 'Numpad1') z.geschenk();
    if (e.code === 'Digit2' || e.code === 'Numpad2') z.pruefen();
  };
  const allesLos = (): void => { finger.clear(); drehtMaus = false; lassLos(); };

  flaeche.addEventListener('pointerdown', runter);
  flaeche.addEventListener('pointermove', bewegt);
  flaeche.addEventListener('pointerup', hoch);
  flaeche.addEventListener('pointercancel', abbruch);
  flaeche.addEventListener('contextmenu', keinMenue);
  window.addEventListener('keydown', taste);
  window.addEventListener('blur', allesLos);
  return {
    entsorgen() {
      allesLos();
      flaeche.removeEventListener('pointerdown', runter);
      flaeche.removeEventListener('pointermove', bewegt);
      flaeche.removeEventListener('pointerup', hoch);
      flaeche.removeEventListener('pointercancel', abbruch);
      flaeche.removeEventListener('contextmenu', keinMenue);
      window.removeEventListener('keydown', taste);
      window.removeEventListener('blur', allesLos);
    },
  };
}
