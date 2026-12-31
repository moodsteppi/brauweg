import { useEffect } from 'react';

import { controllerFrei } from './belegung';
import { padFamilie, padsJetzt } from './pads';
import './pad-navigation.css';

/**
 * Die App mit dem Controller bedienen (Robin, 07.12.2026): Wer mit dem
 * Controller Kart fährt, soll danach auch „Bereit“ und „Spielen“ drücken
 * können, ohne zur Maus zu greifen.
 *
 * - Stick links oder Steuerkreuz: zum nächsten Knopf in diese Richtung.
 *   Auf einem Schieberegler verstellen links und rechts den Wert.
 * - A (PlayStation ✕, Switch A): den gewählten Knopf drücken. Ist noch keiner
 *   gewählt, drückt A den Hauptknopf der Seite (`data-pad-haupt`, auf der
 *   Startseite „Spielen“ bzw. „Bereit melden“).
 * - Y (PlayStation △, Switch X — der obere Knopf): immer der Hauptknopf.
 * - B (PlayStation ○, Switch B): zurück, wie Esc — hört ein Blatt nicht darauf,
 *   sein Schließen-Knopf.
 *
 * Solange etwas den Controller selbst liest (`data-pad-spiel`: das laufende
 * Rennen, der Controller-Beitritt, das Umbelegen), schweigt die Navigation —
 * sonst wäre A im Rennen Item UND Klick auf den Pause-Knopf.
 *
 * Hinter dem Umfang-Schalter `controller` wie alles mit Controllern.
 */

const KNOEPFE = 'button, a[href], input:not([type="hidden"]), select, textarea, [role="button"], [role="radio"], [role="tab"], [role="checkbox"], [role="switch"], [tabindex]';
const FENSTER = '[role="dialog"], [aria-modal="true"], dialog[open]';
/** Erst nach so langem Halten wiederholt der Stick, dann in diesem Takt. */
const WIEDERHOLEN_AB_MS = 380;
const WIEDERHOLEN_MS = 150;

export type Richtung = 'hoch' | 'runter' | 'links' | 'rechts';

function sichtbar(el: HTMLElement): boolean {
  const r = el.getBoundingClientRect();
  if (r.width <= 0 || r.height <= 0) return false;
  if (el.closest('[inert], [aria-hidden="true"]')) return false;
  const s = getComputedStyle(el);
  return s.visibility !== 'hidden' && s.display !== 'none' && s.pointerEvents !== 'none';
}

const gesperrt = (el: HTMLElement): boolean => el.getAttribute('aria-disabled') === 'true';

function waehlbar(el: HTMLElement): boolean {
  if ((el as HTMLButtonElement).disabled) return false;
  if (el.getAttribute('tabindex') === '-1' && !el.matches('button, a[href], input, select, textarea')) return false;
  return sichtbar(el);
}

function bedienbar(el: HTMLElement): boolean {
  return !gesperrt(el) && waehlbar(el);
}

/** Das oberste offene Blatt — darunter liegt alles, was gerade nicht gemeint ist. */
export function bereich(): ParentNode {
  const fenster = [...document.querySelectorAll<HTMLElement>(FENSTER)].filter(sichtbar);
  return fenster.at(-1) ?? document;
}

export function kandidaten(): HTMLElement[] {
  return [...bereich().querySelectorAll<HTMLElement>(KNOEPFE)].filter(bedienbar);
}

function mitte(el: HTMLElement): { x: number; y: number } {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

/** Der nächste Knopf in Blickrichtung: Abstand in Richtung zählt einfach, Versatz quer doppelt. */
export function naechster(von: HTMLElement, richtung: Richtung, liste: HTMLElement[]): HTMLElement | null {
  const a = mitte(von);
  let best: HTMLElement | null = null;
  let bestWert = Infinity;
  for (const el of liste) {
    if (el === von) continue;
    const b = mitte(el);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const vor = richtung === 'rechts' ? dx : richtung === 'links' ? -dx : richtung === 'runter' ? dy : -dy;
    const quer = richtung === 'rechts' || richtung === 'links' ? Math.abs(dy) : Math.abs(dx);
    if (vor <= 4) continue;
    const wert = vor + 2 * quer;
    if (wert < bestWert) {
      bestWert = wert;
      best = el;
    }
  }
  return best;
}

function hauptknopf(): HTMLElement | null {
  const el = bereich().querySelector<HTMLElement>('[data-pad-haupt]');
  return el && bedienbar(el) ? el : null;
}

function waehle(el: HTMLElement): void {
  document.documentElement.classList.add('pad-nav');
  el.focus({ preventScroll: true });
  el.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
}

/**
 * Wartet der gewählte Knopf nur auf eine Antwort (`aria-disabled`, z. B. „Bereit?“), bleibt er gewählt. Sonst spränge
 * der nächste Druck auf den ersten Knopf der Seite, und der danach öffnete dort etwas.
 */
export function gewaehlt(): HTMLElement | null {
  const el = document.activeElement as HTMLElement | null;
  if (!el || el === document.body || !bereich().contains(el) || !waehlbar(el)) return null;
  return el;
}

/** Ein Regler nimmt links und rechts selbst: sonst käme man mit dem Controller an ihm vorbei, aber nie an ihn heran. */
function schiebt(el: HTMLElement, richtung: Richtung): boolean {
  if (!(el instanceof HTMLInputElement) || el.type !== 'range' || (richtung !== 'links' && richtung !== 'rechts')) return false;
  if (richtung === 'links') el.stepDown(); else el.stepUp();
  // Der Browser meldet das nur, wenn ein Mensch schiebt.
  el.dispatchEvent(new Event('input', { bubbles: true }));
  return true;
}

/** Ein Schritt mit dem Stick. Ohne gewählten Knopf beginnt es beim Hauptknopf, sonst oben links. */
export function bewege(richtung: Richtung): void {
  const liste = kandidaten();
  if (!liste.length) return;
  const jetzt = gewaehlt();
  if (!jetzt) {
    waehle(hauptknopf() ?? liste[0]!);
    return;
  }
  if (schiebt(jetzt, richtung)) return;
  const ziel = naechster(jetzt, richtung, liste);
  if (ziel) waehle(ziel);
}

export function bestaetige(): void {
  const el = gewaehlt();
  if (el) {
    document.documentElement.classList.add('pad-nav');
    if (gesperrt(el)) return;
    // Ein Textfeld hat den Fokus schon — „Drücken“ hieße dort nichts.
    if (!el.matches('input:not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"]), textarea, select')) el.click();
    return;
  }
  const haupt = hauptknopf();
  if (haupt) haupt.click();
  else bewege('runter');
}

export function hauptDruecken(): void {
  hauptknopf()?.click();
}

const SCHLIESSEN = /^(schließen|zurück|abbrechen|fertig|×|✕)$/i;

export function zurueck(): void {
  const fenster = bereich();
  const ziel = (document.activeElement as HTMLElement | null) ?? document.body;
  const esc = new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true });
  ziel.dispatchEvent(esc);
  if (esc.defaultPrevented || !(fenster instanceof HTMLElement)) return;
  // Die meisten Blätter hören gar nicht auf Esc (Spielmodus-Wahl) — dann ihr eigener
  // Schließen-Knopf. Erst nach dem Neuzeichnen: Hat Esc das Blatt doch zugemacht, ist es
  // dann weg, und es wird nicht ein zweites Mal geschlossen.
  setTimeout(() => {
    if (!fenster.isConnected || !sichtbar(fenster)) return;
    const knoepfe = [...fenster.querySelectorAll<HTMLElement>('button, [role="button"]')].filter(bedienbar);
    const knopf = knoepfe.find((k) => k.hasAttribute('data-pad-zurueck'))
      ?? knoepfe.find((k) => SCHLIESSEN.test((k.getAttribute('aria-label') ?? k.textContent ?? '').trim()));
    knopf?.click();
  }, 80);
}

type Stand = { richtung: Richtung | null; seit: number; zuletzt: number; ja: boolean; nein: boolean; haupt: boolean };

function richtungVon(p: Gamepad): Richtung | null {
  const x = p.axes[0] ?? 0;
  const y = p.axes[1] ?? 0;
  const k = (n: number): boolean => !!p.buttons[n]?.pressed;
  if (k(12)) return 'hoch';
  if (k(13)) return 'runter';
  if (k(14)) return 'links';
  if (k(15)) return 'rechts';
  if (Math.max(Math.abs(x), Math.abs(y)) < 0.55) return null;
  return Math.abs(x) > Math.abs(y) ? (x > 0 ? 'rechts' : 'links') : y > 0 ? 'runter' : 'hoch';
}

/** Ein Bild der Schleife — eigene Funktion, damit der Test sie ohne Bildtakt aufrufen kann. */
export function schritt(pads: Gamepad[], stand: Stand, jetzt: number): void {
  let richtung: Richtung | null = null;
  let ja = false;
  let nein = false;
  let haupt = false;
  for (const p of pads) {
    richtung ??= richtungVon(p);
    // Switch beschriftet andersherum: rechts ist A, unten B (siehe beitrittsKnoepfe in pads.ts).
    const nintendo = padFamilie(p.id) === 'nintendo';
    ja ||= !!p.buttons[nintendo ? 1 : 0]?.pressed;
    nein ||= !!p.buttons[nintendo ? 0 : 1]?.pressed;
    haupt ||= !!p.buttons[3]?.pressed;
  }
  // Beim Controller-Beitritt sind A und B belegt (mitfahren/raus) — dort bleibt nur Y für den Start.
  const pause = !!document.querySelector('[data-pad-spiel]:not([data-pad-spiel="beitritt"])');
  const nurHaupt = !pause && !!document.querySelector('[data-pad-spiel="beitritt"]');
  if (nurHaupt) {
    if (haupt && !stand.haupt) hauptDruecken();
  } else if (!pause) {
    if (richtung && richtung !== stand.richtung) {
      bewege(richtung);
      stand.seit = jetzt;
      stand.zuletzt = jetzt;
    } else if (richtung && jetzt - stand.seit >= WIEDERHOLEN_AB_MS && jetzt - stand.zuletzt >= WIEDERHOLEN_MS) {
      bewege(richtung);
      stand.zuletzt = jetzt;
    }
    // Erst beim Loslassen von A: Sonst landet derselbe Druck, der eine Seite öffnet, auf deren erstem Knopf.
    if (!ja && stand.ja) bestaetige();
    if (haupt && !stand.haupt) hauptDruecken();
    if (nein && !stand.nein) zurueck();
  }
  stand.richtung = richtung;
  stand.ja = ja;
  stand.nein = nein;
  stand.haupt = haupt;
}

export function neuerStand(): Stand {
  return { richtung: null, seit: 0, zuletzt: 0, ja: false, nein: false, haupt: false };
}

export function PadNavigation(): null {
  const an = controllerFrei();
  useEffect(() => {
    if (!an || typeof navigator === 'undefined' || !navigator.getGamepads) return;
    const stand = neuerStand();
    let bild = 0;
    // Nur laufen, solange ein Controller da ist — am Handy ohne Controller kein Dauertakt.
    const lauf = (): void => {
      const pads = padsJetzt();
      if (!pads.length) {
        bild = 0;
        return;
      }
      schritt(pads, stand, performance.now());
      bild = requestAnimationFrame(lauf);
    };
    const starte = (): void => {
      if (!bild) bild = requestAnimationFrame(lauf);
    };
    // Maus oder Finger: der Leuchtrahmen gehört nur dem Controller.
    const weg = (): void => document.documentElement.classList.remove('pad-nav');
    window.addEventListener('gamepadconnected', starte);
    window.addEventListener('pointerdown', weg, true);
    starte();
    return () => {
      window.removeEventListener('gamepadconnected', starte);
      window.removeEventListener('pointerdown', weg, true);
      if (bild) cancelAnimationFrame(bild);
      weg();
    };
  }, [an]);
  return null;
}
