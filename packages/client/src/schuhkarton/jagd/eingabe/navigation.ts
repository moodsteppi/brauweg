/**
 * Seiten und Fenster ohne Finger bedienen: Steuerkreuz, Stick oder Pfeiltasten wandern von Knopf zu Knopf, A oder die Eingabetaste drückt,
 * B oder Esc geht zurück. Die Schritte selbst macht dieselbe Navigation wie auf der ganzen Seite (eingabe/PadNavigation.tsx); hier steht nur,
 * wann sie dran ist. In einer laufenden Runde gehört alles dem Spiel, bis ein Fenster offen ist.
 */
import { bereich, bewege, gewaehlt, neuerStand, schritt, type Richtung } from '../../../eingabe/PadNavigation';
import { holeGeraet } from './geraet';
import { empfangePad, RANG } from './padquelle';
import { kreuzVon, PADKNOEPFE, type Padstand } from './padwerte';

/** Die Übung ist als Ganzes ein Fenster, und darin läuft ein Spiel. Solange darüber nichts aufgeht, ist sie keines zum Durchblättern. */
export const FENSTER = '[role=dialog]:not(.skj-uebung)';
/** Wie weit der Stick für `schritt` hinausmuss (PadNavigation.tsx). */
const STICK_AB = 0.55;
const fenster = (): HTMLElement | null => { const b = bereich(); return b instanceof HTMLElement && b.matches(FENSTER) ? b : null; };
const seite = (): boolean => document.querySelector('.sk-spiel') === null;

/** Für `schritt` sieht jeder Controller aus wie ein Xbox-Controller; was A ist, hat padwerte.ts schon entschieden. */
const alsPad = (p: Padstand): Gamepad => ({ id: '', axes: [p.links.x, p.links.y], buttons: PADKNOEPFE.map((k) => ({ pressed: p.unten.has(k) })) }) as unknown as Gamepad;

const PFEILE: Readonly<Record<string, Richtung>> = { ArrowUp: 'hoch', ArrowDown: 'runter', ArrowLeft: 'links', ArrowRight: 'rechts' };
const text = (z: EventTarget | null): boolean => z instanceof HTMLInputElement && !/^(?:range|button|submit|checkbox|radio)$/.test(z.type);
/** Auf der hineingezoomten Karte schieben die Pfeile die Karte (oberflaeche/kartengriff.ts), solange man nicht auf einem Knopf daneben steht. */
const karte = (z: EventTarget | null): boolean => z instanceof Element && (z === document.body ? z.querySelector('[data-pfeile]') : z.closest('[data-pfeile]')) !== null;
const regler = (z: EventTarget | null): boolean => z instanceof HTMLInputElement && z.type === 'range';

export function horcheNavigation(): () => void {
  let stand = neuerStand();
  const bild = (p: Padstand): void => {
    // Mit dem Controller soll man immer sehen, wo man steht, auch auf einer Seite, die eben erst aufging.
    if (holeGeraet() === 'pad') {
      if (gewaehlt()) document.documentElement.classList.add('pad-nav');
      // Der Druck, mit dem der Rahmen erscheint, zeigt ihn nur; er schiebt ihn nicht gleich weiter.
      else { bewege('runter'); stand = { ...stand, richtung: kreuzVon(p, STICK_AB), seit: performance.now(), zuletzt: performance.now() }; }
    }
    schritt([alsPad(p)], stand, performance.now());
    if (p.neu.has('nein')) zurueckOhneEsc();
    if (p.neu.has('start')) document.querySelector<HTMLElement>('.skj-menue [data-pad-haupt]')?.click();
  };
  const lass = (): void => { stand = neuerStand(); };
  const ab = new AbortController(), abFenster = empfangePad({ rang: RANG.fenster, dran: () => fenster() !== null, bild, lass }), abSeite = empfangePad({ rang: RANG.seite, dran: seite, bild, lass });
  // Vor allen anderen: Sonst liefe hinter dem offenen Menü die Figur mit.
  window.addEventListener('keydown', (e) => {
    const richtung = PFEILE[e.code];
    if (!richtung || e.ctrlKey || e.metaKey || e.altKey || (!fenster() && !seite()) || karte(e.target)) return;
    const quer = richtung === 'links' || richtung === 'rechts';
    if (quer && (text(e.target) || regler(e.target))) return;
    e.preventDefault();
    e.stopPropagation();
    bewege(richtung);
  }, { signal: ab.signal, capture: true });
  // Der helle Rahmen gehört dem, der ohne Zeiger spielt.
  window.addEventListener('pointerdown', () => document.documentElement.classList.remove('pad-nav'), { signal: ab.signal, capture: true });
  return () => { ab.abort(); abFenster(); abSeite(); document.documentElement.classList.remove('pad-nav'); };
}

/**
 * Wo niemand auf Esc hört, sagt der Knopf selbst, dass er der Weg zurück ist. Führt er aus dem Raum hinaus (`waehlen`), wird er nur ausgewählt:
 * Ein Versehen soll keinen Platz kosten.
 */
function zurueckOhneEsc(): void {
  const hier = fenster(), knopf = (hier ?? document).querySelector<HTMLElement>('[data-pad-zurueck]');
  if (knopf?.dataset.padZurueck === 'waehlen') knopf.focus(); else if (!hier) knopf?.click();
}
