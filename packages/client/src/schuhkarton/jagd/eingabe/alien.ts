/**
 * Steuerung des Alien. Handy: Ein Finger führt die Hand; ruht er kurz, greift sie zu und lässt erst mit dem Finger wieder los.
 * Zwei Finger zusammen: die ganze Arena, auseinander: wieder nah. PC: Die Hand folgt der Maus, linke Taste greift, das
 * Mausrad zoomt. 1 und 2 sind Klopfen und Schütteln.
 *
 * Weitergegeben wird die Stelle auf dem Bildschirm, nicht der Punkt in der Arena: Die Kamera fährt der Hand nach, und unter
 * einem ruhenden Finger liegt im nächsten Bild ein anderer Ort. Den rechnet die Szene je Bild.
 */
import { baueKnopf, knopfleiste, mitFingern, tipptText } from './knopf';

/** So lange muss der Finger ruhen, bis die Hand zugreift. */
export const GREIFEN_MS = 260;
const RUHE_PX = 12;
/** Die Hand liegt am Handy über dem Finger, sonst verdeckt er genau das, was man greifen will. */
export const UEBER_DEM_FINGER = 44;
/** Um diesen Teil muss sich der Abstand zweier Finger ändern, bevor umgeschaltet wird. */
const ZWICKEN = 0.18;

export interface Zeiger { x: number; y: number; greift: boolean }
export interface AlienZiele {
  /** null: Kein Finger führt mehr, die Hand bleibt, wo sie ist. Bei der Maus kommt das nur beim Verlassen des Fensters. */
  zeiger(z: Zeiger | null): void;
  uebersicht(an: boolean): void;
  klopfen(): void;
  schuetteln(): void;
}
export type AlienWorte = Record<'klopfen' | 'schuetteln', string>;
export interface AlienEingabe {
  knoepfe: Record<keyof AlienWorte, HTMLButtonElement>;
  /** Weg vom Platz: Knöpfe verschwinden, und ein liegender Finger führt nichts mehr, auch nicht nach der Rückkehr. */
  sperren(an: boolean): void;
  entsorgen(): void;
}

export function alienEingabe(flaeche: HTMLElement, z: AlienZiele, worte: AlienWorte, knoepfeZeigen = mitFingern()): AlienEingabe {
  const finger = new Map<number, { x: number; y: number }>(), ab = new AbortController(), { signal } = ab;
  let greift = false, ort = { x: 0, y: 0 }, ruhe = { x: 0, y: 0 }, abstand = 0, gesperrt = false;
  let uhr: ReturnType<typeof setTimeout> | undefined;
  /** Nach dem Zoomen führt der übrig gebliebene Finger nicht plötzlich die Hand. */
  let nurZoom = false;

  const leiste = knopfleiste(flaeche);
  const zeige = (an: boolean): void => { leiste.style.display = an && knoepfeZeigen ? '' : 'none'; };
  zeige(true);
  const klopfen = baueKnopf(leiste, 'klopfen', worte.klopfen, (an) => { if (an) z.klopfen(); });
  const schuetteln = baueKnopf(leiste, 'schuetteln', worte.schuetteln, (an) => { if (an) z.schuetteln(); });

  const melde = (): void => { if (!gesperrt) z.zeiger({ ...ort, greift }); };
  const lassLos = (): void => { clearTimeout(uhr); greift = false; z.zeiger(null); };
  const warteAufRuhe = (): void => {
    clearTimeout(uhr);
    ruhe = { ...ort };
    uhr = setTimeout(() => { greift = true; melde(); }, GREIFEN_MS);
  };
  const weite = (): number => { const [a, b] = [...finger.values()]; return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0; };

  flaeche.addEventListener('pointerdown', (e) => {
    if (gesperrt) return;
    try { flaeche.setPointerCapture(e.pointerId); } catch { /* Der Finger ist schon wieder weg. */ }
    if (e.pointerType === 'mouse') {
      if (e.button !== 0) return;
      greift = true;
      ort = { x: e.clientX, y: e.clientY };
      melde();
      return;
    }
    finger.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (finger.size === 1) { nurZoom = false; ort = { x: e.clientX, y: e.clientY - UEBER_DEM_FINGER }; melde(); warteAufRuhe(); }
    else { nurZoom = true; abstand = weite(); lassLos(); }
  }, { signal });
  flaeche.addEventListener('pointermove', (e) => {
    if (gesperrt) return;
    if (e.pointerType === 'mouse') { ort = { x: e.clientX, y: e.clientY }; melde(); return; }
    const f = finger.get(e.pointerId);
    if (!f) return;
    f.x = e.clientX;
    f.y = e.clientY;
    if (nurZoom) {
      if (finger.size !== 2) return;
      const w = weite();
      // Danach zählt der neue Abstand: So geht es in einem Zug hin und wieder zurück.
      if (w < abstand * (1 - ZWICKEN)) { z.uebersicht(true); abstand = w; } else if (w > abstand * (1 + ZWICKEN)) { z.uebersicht(false); abstand = w; }
      return;
    }
    ort = { x: e.clientX, y: e.clientY - UEBER_DEM_FINGER };
    melde();
    if (!greift && Math.hypot(ort.x - ruhe.x, ort.y - ruhe.y) > RUHE_PX) warteAufRuhe();
  }, { signal });
  flaeche.addEventListener('pointerup', (e) => {
    if (e.pointerType === 'mouse') { if (e.button === 0 && greift) { greift = false; melde(); } return; }
    if (finger.delete(e.pointerId) && finger.size === 0) lassLos();
  }, { signal });
  flaeche.addEventListener('pointercancel', (e) => { finger.delete(e.pointerId); lassLos(); }, { signal });
  flaeche.addEventListener('contextmenu', (e) => e.preventDefault(), { signal });
  flaeche.addEventListener('wheel', (e) => {
    e.preventDefault();
    if (!gesperrt && e.deltaY !== 0) z.uebersicht(e.deltaY > 0);
  }, { signal, passive: false });
  window.addEventListener('keydown', (e) => {
    if (gesperrt || e.repeat || e.ctrlKey || e.metaKey || e.altKey || tipptText(e.target)) return;
    if (e.code === 'Digit1' || e.code === 'Numpad1') z.klopfen();
    if (e.code === 'Digit2' || e.code === 'Numpad2') z.schuetteln();
  }, { signal });
  const allesLos = (): void => { finger.clear(); nurZoom = false; lassLos(); };
  window.addEventListener('blur', allesLos, { signal });

  return {
    knoepfe: { klopfen: klopfen.element, schuetteln: schuetteln.element },
    sperren(an) {
      if (an === gesperrt) return;
      gesperrt = an;
      zeige(!an);
      if (an) allesLos();
    },
    entsorgen() {
      allesLos();
      ab.abort();
      klopfen.entsorgen();
      schuetteln.entsorgen();
      leiste.remove();
    },
  };
}
