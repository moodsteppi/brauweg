/**
 * Steuerung des Alien. Handy: Ein Finger führt die Hand; ruht er kurz, greift sie zu und lässt erst mit dem Finger wieder los.
 * Ruht er am Rand, fährt das Bild weiter durchs Haus, und gegriffen wird erst, wenn es steht: Sonst schlüge die Hand auf jeder
 * längeren Strecke unterwegs ins Leere.
 * Zwei Finger zusammen: das ganze Haus, auseinander: wieder nah. PC: Die Hand folgt der Maus, linke Taste greift, das
 * Mausrad zoomt. Der Knopf für die Übersicht gehört der Anzeige.
 *
 * Weitergegeben wird die Stelle auf dem Bildschirm, nicht der Punkt im Haus: Die Kamera fährt der Hand nach, und unter
 * einem ruhenden Finger liegt im nächsten Bild ein anderer Ort. Den rechnet die Szene je Bild.
 */
/** So lange muss der Finger ruhen, bis die Hand zugreift. */
export const GREIFEN_MS = 260;
const RUHE_PX = 12;
/** Die Hand liegt am Handy über dem Finger, sonst verdeckt er genau das, was man greifen will. */
export const UEBER_DEM_FINGER = 44;
/** Um diesen Teil muss sich der Abstand zweier Finger ändern, bevor umgeschaltet wird. */
const ZWICKEN = 0.18;
/** So breit ist der Rand, als Teil des Bildes. */
const RAND = 0.16;

export interface Zeiger { x: number; y: number; greift: boolean }
export interface AlienZiele {
  /** null: Kein Finger führt mehr, die Hand bleibt, wo sie ist. Bei der Maus kommt das nur beim Verlassen des Fensters. */
  zeiger(z: Zeiger | null): void;
  uebersicht(an: boolean): void;
  /** Schiebt sich das Bild gerade weiter? Dann liegt unter einem ruhenden Finger ständig etwas anderes. */
  faehrt(): boolean;
}
export interface AlienEingabe {
  /** Weg vom Platz: Ein liegender Finger führt nichts mehr, auch nicht nach der Rückkehr. */
  sperren(an: boolean): void;
  entsorgen(): void;
}

export function alienEingabe(flaeche: HTMLElement, z: AlienZiele): AlienEingabe {
  const finger = new Map<number, { x: number; y: number }>(), ab = new AbortController(), { signal } = ab;
  let greift = false, ort = { x: 0, y: 0 }, ruhe = { x: 0, y: 0 }, abstand = 0, gesperrt = false;
  let uhr: ReturnType<typeof setTimeout> | undefined;
  /** Nach dem Zoomen führt der übrig gebliebene Finger nicht plötzlich die Hand. */
  let nurZoom = false;

  const melde = (): void => { if (!gesperrt) z.zeiger({ ...ort, greift }); };
  const lassLos = (): void => { clearTimeout(uhr); greift = false; z.zeiger(null); };
  const amRand = (): boolean => {
    const r = flaeche.getBoundingClientRect(), b = r.width * RAND, h = r.height * RAND;
    // Unten zählt der Finger, sonst die Stelle über ihm: Dorthin zeigt er, und tiefer als der Bildrand kommt er nicht.
    return ort.x < r.left + b || ort.x > r.right - b || ort.y < r.top + h || ort.y + UEBER_DEM_FINGER > r.bottom - h;
  };
  const warteAufRuhe = (): void => {
    clearTimeout(uhr);
    ruhe = { ...ort };
    uhr = setTimeout(() => {
      if (z.faehrt() && amRand()) { warteAufRuhe(); return; }
      greift = true;
      melde();
    }, GREIFEN_MS);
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
  const allesLos = (): void => { finger.clear(); nurZoom = false; lassLos(); };
  window.addEventListener('blur', allesLos, { signal });

  return {
    sperren(an) {
      if (an === gesperrt) return;
      gesperrt = an;
      if (an) allesLos();
    },
    entsorgen() {
      allesLos();
      ab.abort();
    },
  };
}
