/**
 * Steuerung der Menschen. Handy: Der linke Daumen läuft (der Stick entsteht, wo er aufsetzt), rechts wischen dreht den Blick,
 * dazu vier Knöpfe; alles davon zugleich. PC: WASD oder Pfeile, Maus ziehen, Leertaste, E, B mit Ziffern, Q.
 */
import { baueKnopf, knopfleiste, mitFingern, tipptText, type Knopf } from './knopf';

/** Weg des Daumens bis zum vollen Tempo, in CSS-Pixeln. */
const AUSSCHLAG = 52;
const TOTPUNKT = 0.14;

export interface MenschZiele {
  /** Blick drehen, in CSS-Pixeln. */
  drehen(dx: number, dy: number): void;
  springen(an: boolean): void;
  tun(an: boolean): void;
  baurad(): void;
  /** 1 bis 7 am PC: ein Bauwerk aus dem Rad. */
  ziffer(n: number): void;
  zeichen(): void;
}
export type MenschWorte = Record<'springen' | 'tun' | 'baurad' | 'zeichen', string>;
export interface MenschEingabe {
  /** Aus Sicht der Kamera, Länge höchstens 1. */
  richtung(): { rechts: number; vor: number };
  /** Zum Ausgrauen und Anleuchten durch die Oberfläche. */
  knoepfe: Record<keyof MenschWorte, HTMLButtonElement>;
  entsorgen(): void;
}

const TASTEN: Record<string, readonly [rechts: number, vor: number]> = {
  KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
};

export function menschEingabe(flaeche: HTMLElement, z: MenschZiele, worte: MenschWorte, knoepfeZeigen = mitFingern()): MenschEingabe {
  const unten = new Set<string>(), ab = new AbortController(), { signal } = ab;
  let lauf: { id: number; x: number; y: number; rechts: number; vor: number } | null = null;
  let blick: { id: number; x: number; y: number } | null = null;

  const stick = document.createElement('div'), knauf = document.createElement('div');
  stick.className = 'sk-stick';
  knauf.className = 'sk-knauf';
  stick.hidden = true;
  stick.append(knauf);
  flaeche.append(stick);

  const leiste = knopfleiste(flaeche);
  if (!knoepfeZeigen) leiste.style.display = 'none';
  const bau: Record<keyof MenschWorte, Knopf> = {
    springen: baueKnopf(leiste, 'springen', worte.springen, (an) => z.springen(an)),
    tun: baueKnopf(leiste, 'tun', worte.tun, (an) => z.tun(an)),
    baurad: baueKnopf(leiste, 'baurad', worte.baurad, (an) => { if (an) z.baurad(); }),
    zeichen: baueKnopf(leiste, 'zeichen', worte.zeichen, (an) => { if (an) z.zeichen(); }),
  };

  const zieheStick = (e: PointerEvent): void => {
    const dx = (e.clientX - lauf!.x) / AUSSCHLAG, dy = (e.clientY - lauf!.y) / AUSSCHLAG;
    const l = Math.hypot(dx, dy), f = l > 1 ? 1 / l : 1;
    knauf.style.transform = `translate(${(dx * f * 50).toFixed(1)}%, ${(dy * f * 50).toFixed(1)}%)`;
    // Hinter dem Totpunkt von null an, sonst springt die Figur mit dem ersten Ausschlag los.
    const kraft = l < TOTPUNKT ? 0 : (Math.min(1, l) - TOTPUNKT) / (1 - TOTPUNKT) / l;
    lauf!.rechts = dx * kraft;
    lauf!.vor = -dy * kraft;
  };
  flaeche.addEventListener('pointerdown', (e) => {
    const r = flaeche.getBoundingClientRect(), links = e.pointerType !== 'mouse' && e.clientX - r.left < r.width * 0.5;
    if (links ? lauf : blick) return;
    try { flaeche.setPointerCapture(e.pointerId); } catch { /* Der Finger ist schon wieder weg. */ }
    if (!links) { blick = { id: e.pointerId, x: e.clientX, y: e.clientY }; return; }
    lauf = { id: e.pointerId, x: e.clientX, y: e.clientY, rechts: 0, vor: 0 };
    stick.style.left = `${((e.clientX - r.left) / r.width) * 100}%`;
    stick.style.top = `${((e.clientY - r.top) / r.height) * 100}%`;
    knauf.style.transform = '';
    stick.hidden = false;
  }, { signal });
  flaeche.addEventListener('pointermove', (e) => {
    if (lauf?.id === e.pointerId) zieheStick(e);
    if (blick?.id !== e.pointerId) return;
    z.drehen(e.clientX - blick.x, e.clientY - blick.y);
    blick.x = e.clientX;
    blick.y = e.clientY;
  }, { signal });
  const hoch = (e: PointerEvent): void => {
    if (lauf?.id === e.pointerId) { lauf = null; stick.hidden = true; }
    if (blick?.id === e.pointerId) blick = null;
  };
  flaeche.addEventListener('pointerup', hoch, { signal });
  flaeche.addEventListener('pointercancel', hoch, { signal });
  flaeche.addEventListener('contextmenu', (e) => e.preventDefault(), { signal });

  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || tipptText(e.target)) return;
    if (TASTEN[e.code]) { unten.add(e.code); e.preventDefault(); return; }
    // Die Leertaste rollte sonst die Seite, auch in der Wiederholung.
    if (e.code === 'Space') e.preventDefault();
    if (e.repeat) return;
    const ziffer = /^(?:Digit|Numpad)([1-7])$/.exec(e.code);
    if (ziffer) z.ziffer(Number(ziffer[1]));
    else if (e.code === 'KeyB') z.baurad();
    else if (e.code === 'KeyQ') z.zeichen();
    else if (e.code === 'Space' || e.code === 'KeyE') { unten.add(e.code); if (e.code === 'Space') z.springen(true); else z.tun(true); }
  }, { signal });
  window.addEventListener('keyup', (e) => {
    // Nur was hier gedrückt wurde: Ein E aus dem Textfeld ließe sonst einen Knopf los, den nie jemand hielt.
    if (!unten.delete(e.code)) return;
    if (e.code === 'Space') z.springen(false);
    if (e.code === 'KeyE') z.tun(false);
  }, { signal });
  /** Fenster verloren: Das Loslassen käme nie an, die Figur liefe weiter. */
  const allesLos = (): void => {
    if (unten.delete('Space')) z.springen(false);
    if (unten.delete('KeyE')) z.tun(false);
    unten.clear();
    lauf = blick = null;
    stick.hidden = true;
    for (const k of Object.values(bau)) k.loslassen();
  };
  window.addEventListener('blur', allesLos, { signal });

  return {
    richtung() {
      let rechts = lauf?.rechts ?? 0, vor = lauf?.vor ?? 0;
      for (const t of unten) { rechts += TASTEN[t]?.[0] ?? 0; vor += TASTEN[t]?.[1] ?? 0; }
      const l = Math.max(1, Math.hypot(rechts, vor));
      return { rechts: rechts / l, vor: vor / l };
    },
    knoepfe: { springen: bau.springen.element, tun: bau.tun.element, baurad: bau.baurad.element, zeichen: bau.zeichen.element },
    entsorgen() {
      allesLos();
      ab.abort();
      for (const k of Object.values(bau)) k.entsorgen();
      leiste.remove();
      stick.remove();
    },
  };
}
