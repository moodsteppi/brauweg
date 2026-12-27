/**
 * Steuerung des Alien. Handy: Der Finger ist die Hand, genau dort, wo er liegt. Ziehen führt sie nur; ein kurzer Tipp greift beim
 * Abheben, und liegt unter dem Finger schon ein Mensch, greift bereits der Druck. Wer etwas hält, stellt es mit einem Tipp ab. Zwei Finger
 * zusammen: das ganze Haus, auseinander: wieder nah.
 * PC: Die Hand folgt der Maus, die linke Taste greift, die rechte schlägt, das Mausrad zoomt. Alles mit einem Knopf gehört der Anzeige.
 *
 * Weitergegeben wird die Stelle auf dem Bildschirm, nicht der Punkt im Haus: Die Kamera fährt der Hand nach, und unter
 * einem ruhenden Finger liegt im nächsten Bild ein anderer Ort. Den rechnet die Szene je Bild.
 */
/** Ein Tipp ist kürzer und wandert weniger als das. Alles andere ist Ziehen und greift nie. */
export const TIPP_MS = 250;
export const TIPP_PX = 12;
/** Um diesen Teil muss sich der Abstand zweier Finger ändern, bevor umgeschaltet wird. */
const ZWICKEN = 0.18;

/** Bildpunkte im Fenster, genau unter dem Finger. */
export interface Zeiger { x: number; y: number }
export interface AlienZiele {
  /** Führt die Hand, greift nie. null: Kein Finger führt mehr, sie bleibt, wo sie ist. Bei der Maus kommt das nur beim Verlassen des Fensters. */
  zeiger(z: Zeiger | null): void;
  /** Getippt: dorthin greifen oder, mit voller Hand, dort abstellen. */
  greife(z: Zeiger): void;
  schlage(): void;
  /** Liegt dort (großzügig) ein sichtbarer Mensch? Dann greift schon der Druck. */
  aufMensch(z: Zeiger): boolean;
  uebersicht(an: boolean): void;
}
export interface AlienEingabe {
  /** Beim Reparieren: Ein liegender Finger führt nichts mehr, auch danach nicht. */
  sperren(an: boolean): void;
  entsorgen(): void;
}

export function alienEingabe(flaeche: HTMLElement, z: AlienZiele): AlienEingabe {
  const finger = new Map<number, Zeiger>(), ab = new AbortController(), { signal } = ab;
  let abstand = 0, gesperrt = false;
  /** Der Druck, aus dem noch ein Tipp werden kann. */
  let tipp: (Zeiger & { um: number }) | null = null;
  /** Nach dem Zoomen führt der übrig gebliebene Finger nicht plötzlich die Hand. */
  let nurZoom = false;

  const stelle = (e: PointerEvent): Zeiger => ({ x: e.clientX, y: e.clientY });
  const lassLos = (): void => { tipp = null; z.zeiger(null); };
  const weite = (): number => { const [a, b] = [...finger.values()]; return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0; };
  const mausTaste = (e: PointerEvent): void => { if (e.button === 0) z.greife(stelle(e)); else if (e.button === 2) z.schlage(); };

  flaeche.addEventListener('pointerdown', (e) => {
    if (gesperrt) return;
    try { flaeche.setPointerCapture(e.pointerId); } catch { /* Der Finger ist schon wieder weg. */ }
    const ort = stelle(e);
    if (e.pointerType === 'mouse') { z.zeiger(ort); mausTaste(e); return; }
    finger.set(e.pointerId, ort);
    if (finger.size > 1) { nurZoom = true; abstand = weite(); lassLos(); return; }
    nurZoom = false;
    z.zeiger(ort);
    // Hat schon der Druck gegriffen, darf das Abheben nicht noch einmal: Dann ließe die Hand den Menschen gleich wieder fallen.
    if (z.aufMensch(ort)) { tipp = null; z.greife(ort); } else tipp = { ...ort, um: e.timeStamp };
  }, { signal });
  flaeche.addEventListener('pointermove', (e) => {
    if (gesperrt) return;
    const ort = stelle(e);
    // Kommt bei der Maus eine zweite Taste dazu, meldet der Browser keinen neuen Druck, sondern nur eine Bewegung.
    if (e.pointerType === 'mouse') { z.zeiger(ort); if (e.button >= 0 && e.buttons & (e.button === 2 ? 2 : 1)) mausTaste(e); return; }
    const f = finger.get(e.pointerId);
    if (!f) return;
    Object.assign(f, ort);
    if (nurZoom) {
      if (finger.size !== 2) return;
      const w = weite();
      // Danach zählt der neue Abstand: So geht es in einem Zug hin und wieder zurück.
      if (w < abstand * (1 - ZWICKEN)) { z.uebersicht(true); abstand = w; } else if (w > abstand * (1 + ZWICKEN)) { z.uebersicht(false); abstand = w; }
      return;
    }
    if (tipp && Math.hypot(ort.x - tipp.x, ort.y - tipp.y) > TIPP_PX) tipp = null;
    z.zeiger(ort);
  }, { signal });
  flaeche.addEventListener('pointerup', (e) => {
    if (e.pointerType === 'mouse' || !finger.delete(e.pointerId) || finger.size > 0) return;
    // Gegriffen wird, wo der Finger aufsetzte: Beim Abheben rollt er noch ein Stück.
    if (tipp && e.timeStamp - tipp.um < TIPP_MS) z.greife({ x: tipp.x, y: tipp.y });
    lassLos();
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
