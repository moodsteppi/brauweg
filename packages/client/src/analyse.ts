/**
 * Nutzungsanalyse mit Einwilligung — Tracking Stufe 2 (11.12.2026; Server:
 * packages/server/src/analyse.ts, docs/TRACKING.md).
 *
 * Stufe 1 (statistik-ereignis.ts) laeuft fuer alle, ohne Kennung. Diese Datei
 * laeuft NUR, wenn im Banner „Zulassen“ gewaehlt wurde. Dann — und erst dann —
 * entsteht im Geraetespeicher eine Zufallskennung, und Ansichten, Knopfdruecke,
 * Trichterschritte und geoeffnete Spiele gehen gebuendelt an den Server.
 *
 * Was NICHT erfasst wird: Eingaben in Felder, Chattexte, Namen, Spielzuege.
 * Ein Knopf wird ueber `data-analyse="…"` benannt oder ueber seine sichtbare
 * Beschriftung (gekuerzt). Felder (`input`, `textarea`, `select`) und alles
 * unter `[data-analyse-aus]` bleiben aussen vor.
 *
 * Die Wahl selbst liegt unter `brauweg:analyse-wahl` — das ist ohne
 * Einwilligung erlaubt (sie ist ja die Antwort auf die Frage, § 25 Abs. 2
 * Nr. 2 TDDDG). Die Kennung `brauweg:analyse-geraet` gibt es nur bei „ja“, und
 * „nein“ loescht sie samt allem beim Server (`widerrufen`).
 */

import { api } from './api';
import { inApp } from './laufzeit';
import type { Quelle } from './herkunft-topf';

export type AnalyseWahl = 'ja' | 'nein';
type Art = 'ansicht' | 'klick' | 'schritt' | 'spiel' | 'fehler';

const SCHLUESSEL_WAHL = 'brauweg:analyse-wahl';
const SCHLUESSEL_GERAET = 'brauweg:analyse-geraet';
/** Neue Fassung des Bannertexts → neu fragen. */
export const WAHL_FASSUNG = 1;

/** Nie mehr als so viele je Sendung (Server: EREIGNISSE_JE_SENDUNG = 60). */
const JE_SENDUNG = 50;
const TAKT_MS = 10_000;

interface Gespeichert {
  readonly wahl: AnalyseWahl;
  readonly fassung: number;
  readonly am: string;
}

function lies(): Gespeichert | null {
  try {
    const roh = localStorage.getItem(SCHLUESSEL_WAHL);
    if (!roh) return null;
    const w = JSON.parse(roh) as Gespeichert;
    return w.fassung === WAHL_FASSUNG && (w.wahl === 'ja' || w.wahl === 'nein') ? w : null;
  } catch {
    return null;
  }
}

/** Die aktuelle Wahl, oder null: noch nie gefragt. */
export function analyseWahl(): AnalyseWahl | null {
  return lies()?.wahl ?? null;
}

/**
 * „Datenschutz-Einstellungen“ geklickt: Banner zeigen, die bisherige Wahl
 * aber stehen lassen, bis neu gewaehlt ist. (Erster Anlauf loeschte sie
 * sofort — dann sah ein folgendes „Ablehnen“ kein „ja“ mehr und loeschte die
 * Kennung nicht. In der Vorschau am 11.12.2026 aufgefallen.)
 */
let neuGefragt = false;

/**
 * Kennt der Server die Nutzungsanalyse? Auf der Webseite immer: Sie kommt von
 * ihm. Eine neue App laeuft aber bis zum Update-Tag gegen die alte Produktion,
 * auch in Apples Pruefung — und die kennt weder die Routen noch den Abschnitt
 * im Datenschutztext, auf den das Banner verweist. Dort wird deshalb erst
 * gefragt, wenn der Server es zusagt (`analyse` in `/api/health`).
 * `null` = er hat noch nichts gesagt.
 */
let zugesagt: boolean | null = null;

function serverKennt(): boolean {
  return zugesagt ?? !inApp;
}

/** Soll das Banner sichtbar sein? */
export function bannerOffen(): boolean {
  return neuGefragt || (serverKennt() && analyseWahl() === null);
}

/** Gibt es etwas einzustellen? Wer schon gewaehlt hat, kommt immer an seine Wahl. */
export function analyseEinstellbar(): boolean {
  return serverKennt() || analyseWahl() !== null;
}

function neueKennung(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  // Sehr alte Browser: Version-4-Form aus Math.random — reicht fuer eine Analysekennung.
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

function geraet(): string | null {
  try {
    let id = localStorage.getItem(SCHLUESSEL_GERAET);
    if (!id) {
      id = neueKennung();
      localStorage.setItem(SCHLUESSEL_GERAET, id);
    }
    return id;
  } catch {
    return null;
  }
}

function plattform(): 'web' | 'ios' | 'android' {
  if (!inApp) return 'web';
  return window.BRAUWEG_APP?.plattform === 'android' ? 'android' : 'ios';
}

// ---------------------------------------------------------------------------

const sitzung = neueKennung();
let quelle: Quelle | undefined;
let puffer: { t: number; art: Art; name: string; wert?: string }[] = [];
let takt: ReturnType<typeof setInterval> | null = null;
let horcher: ((e: Event) => void) | null = null;
const beobachter = new Set<() => void>();

function aktiv(): boolean {
  return analyseWahl() === 'ja';
}

/** Ein Ereignis vormerken. Ohne Einwilligung passiert hier nichts. */
export function analyseNotiere(art: Art, name: string, wert?: string): void {
  if (!aktiv()) return;
  const sauber = name.replace(/\s+/g, ' ').trim().slice(0, 60);
  if (!sauber) return;
  puffer.push({ t: Date.now(), art, name: sauber, ...(wert ? { wert: wert.slice(0, 60) } : {}) });
  if (puffer.length >= JE_SENDUNG) senden();
}

function senden(beimSchliessen = false): void {
  if (puffer.length === 0) return;
  const id = geraet();
  if (!id) {
    puffer = [];
    return;
  }
  const ereignisse = puffer.slice(0, JE_SENDUNG);
  puffer = puffer.slice(JE_SENDUNG);
  const sendung = { geraet: id, sitzung, plattform: plattform(), ...(quelle ? { quelle } : {}), ereignisse };
  try {
    // Beim Schliessen ueberlebt nur eine Anfrage mit `keepalive` — anders als
    // ein Beacon traegt sie aber die Anmeldung mit (in der App ein Bearer).
    api.analyseSenden(sendung, beimSchliessen).catch(() => undefined);
  } catch {
    /* eine verlorene Sendung ist nur eine Luecke im Weg */
  }
}

/** Name eines angeklickten Elements — oder null, wenn es nichts zu merken gibt. */
export function knopfName(ziel: Element | null): string | null {
  if (!ziel) return null;
  if (ziel.closest('[data-analyse-aus], input, textarea, select, [contenteditable="true"]')) return null;
  const benannt = ziel.closest('[data-analyse]');
  if (benannt) return benannt.getAttribute('data-analyse');
  const knopf = ziel.closest('button, a, [role="button"], [role="tab"], [role="menuitem"]');
  if (!knopf) return null;
  const text =
    knopf.getAttribute('aria-label') ||
    knopf.getAttribute('title') ||
    (knopf.textContent ?? '').replace(/\s+/g, ' ').trim();
  return text ? text.slice(0, 40) : null;
}

function starten(): void {
  if (takt || typeof window === 'undefined') return;
  takt = setInterval(() => senden(), TAKT_MS);
  horcher = (e: Event) => {
    const name = knopfName(e.target as Element | null);
    if (name) analyseNotiere('klick', name);
  };
  document.addEventListener('click', horcher, true);
  document.addEventListener('visibilitychange', schliessHorcher);
  window.addEventListener('pagehide', schliessHorcher);
}

function schliessHorcher(): void {
  if (document.visibilityState === 'hidden') senden(true);
}

function anhalten(): void {
  if (takt) clearInterval(takt);
  takt = null;
  if (horcher) document.removeEventListener('click', horcher, true);
  horcher = null;
  document.removeEventListener('visibilitychange', schliessHorcher);
  window.removeEventListener('pagehide', schliessHorcher);
  puffer = [];
}

/** Einmal beim Start (main.tsx). Laeuft nur an, wenn schon „ja“ gewaehlt ist. */
export function analyseEinrichten(herkunftsTopf: Quelle): void {
  quelle = herkunftsTopf;
  if (aktiv()) starten();
  if (!inApp) return;
  // Ohne Antwort (Netz weg) bleibt es bei „nicht fragen“ — bis zum naechsten Start.
  api
    .gesundheit()
    .then((antwort) => {
      zugesagt = antwort.analyse === true;
      beobachter.forEach((f) => f());
    })
    .catch(() => undefined);
}

/** Die Antwort aus dem Banner oder den Einstellungen. */
export function analyseWaehlen(wahl: AnalyseWahl): void {
  neuGefragt = false;
  try {
    localStorage.setItem(
      SCHLUESSEL_WAHL,
      JSON.stringify({ wahl, fassung: WAHL_FASSUNG, am: new Date().toISOString() } satisfies Gespeichert),
    );
  } catch {
    /* privater Modus: dann fragt das Banner beim naechsten Mal wieder */
  }
  if (wahl === 'ja') {
    starten();
    analyseNotiere('ansicht', 'einwilligung_ja');
  } else {
    anhalten();
    // Immer, nicht nur nach einem „ja“: Liegt eine Kennung herum, gehoert sie weg.
    widerrufen();
  }
  beobachter.forEach((f) => f());
}

/** „Nein“ nach „ja“: Kennung weg, beim Server alles zur Kennung loeschen. */
function widerrufen(): void {
  try {
    const id = localStorage.getItem(SCHLUESSEL_GERAET);
    localStorage.removeItem(SCHLUESSEL_GERAET);
    if (id) api.analyseWiderruf(id).catch(() => undefined);
  } catch {
    /* nichts gespeichert, nichts zu loeschen */
  }
}

/** Banner erneut zeigen (Einstellungen → Datenschutz). */
export function analyseNeuFragen(): void {
  neuGefragt = true;
  beobachter.forEach((f) => f());
}

/** Fuer Banner und Einstellungen: gerufen, wenn sich die Wahl oder die Zusage des Servers aendert. */
export function beobachteWahl(f: () => void): () => void {
  beobachter.add(f);
  return () => beobachter.delete(f);
}

/** Nur Tests. */
export function analysePuffer(): readonly { art: Art; name: string }[] {
  return puffer;
}
