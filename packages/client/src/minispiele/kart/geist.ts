/**
 * Zeitfahren mit Geist (Robin, 09.12.2026: „Zeitfahren + Geist“ als eigener Modus, nicht ins Suchen gepresst).
 *
 * Während der Fahrt nimmt das Rennen die eigene Lage zehnmal je Sekunde auf (`Aufnahme`). Wer die Bestzeit
 * schlägt, speichert die Aufnahme als Geist der Strecke im Gerät; beim nächsten Zeitfahren fährt dieser Geist
 * durchsichtig mit, zwischen zwei Proben weich übergeblendet. Kein Server: Bestzeiten sind hier eine Sache des
 * eigenen Geräts, und ein Geist von 300 s wiegt rund 60 kB — zu viel für jede Runde übers Netz, genug für
 * localStorage.
 */

import type { Kart } from './physik';
import type { Strecke } from './strecke';

/** Abstand zweier Proben in Sekunden. Feiner sieht man nicht: Zwischen den Proben wird übergeblendet. */
export const GEIST_TAKT = 0.1;
/** Werte je Probe: x, y, z, Blickrichtung (samt Driftwinkel, so wie das Kart im Bild steht). */
const JE = 4;

export interface Aufnahme {
  takt: number;
  /** Flach hintereinander: je Probe `JE` Zahlen, Probe n gehört zur Rennzeit n · takt. */
  punkte: number[];
  /** Rennzeit beim Überfahren der Ziellinie, je Runde (die letzte ist die Endzeit). */
  runden: number[];
}

export interface Geistspur extends Aufnahme {
  /** Endzeit des Geists. */
  zeit: number;
  /** Wer ihn gefahren ist (fürs Startblatt). */
  name: string;
}

export function neueAufnahme(): Aufnahme {
  return { takt: GEIST_TAKT, punkte: [], runden: [] };
}

/** Ein Takt der Aufnahme: Proben bis zur Rennzeit nachtragen, Rundenzeiten beim Überfahren der Linie merken. */
export function aufnehmen(a: Aufnahme, k: Kart, zeit: number, strecke: Strecke): void {
  if (zeit < 0) return;
  const fertig = a.runden.length >= strecke.plan.runden;
  if (!fertig) {
    while (a.punkte.length / JE <= zeit / a.takt) {
      a.punkte.push(runde2(k.x), runde2(k.y), runde2(k.z), runde2(k.rich + k.quer));
    }
  }
  const runde = Math.floor(k.weg / strecke.laenge);
  while (a.runden.length < Math.min(runde, strecke.plan.runden)) a.runden.push(k.ziel ?? zeit);
}

const runde2 = (v: number): number => Math.round(v * 100) / 100;

/** Wo der Geist zur Rennzeit `zeit` steht. `false`, wenn er schon im Ziel ist oder es nichts gibt. */
export function geistLage(spur: Aufnahme, zeit: number, aus: { x: number; y: number; z: number; rich: number }): boolean {
  const n = spur.punkte.length / JE;
  if (n < 2 || zeit < 0) return false;
  const f = zeit / spur.takt;
  const i = Math.floor(f);
  if (i >= n - 1) return false;
  const w = f - i;
  const p = spur.punkte;
  const a = i * JE;
  const b = a + JE;
  aus.x = p[a]! + (p[b]! - p[a]!) * w;
  aus.y = p[a + 1]! + (p[b + 1]! - p[a + 1]!) * w;
  aus.z = p[a + 2]! + (p[b + 2]! - p[a + 2]!) * w;
  // Winkel über den kurzen Weg blenden, sonst dreht sich der Geist beim Sprung über ±π einmal im Kreis.
  let d = p[b + 3]! - p[a + 3]!;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  aus.rich = p[a + 3]! + d * w;
  return true;
}

/** Rundenzeiten aus den Linienzeiten: erste Runde ab dem Start, jede weitere ab der vorigen Linie. */
export function rundenzeiten(runden: readonly number[]): number[] {
  return runden.map((t, i) => t - (i === 0 ? 0 : runden[i - 1]!));
}

const schluessel = (kennung: string): string => `brauweg.kart.geist.${kennung}`;

/** Der gespeicherte Geist einer Strecke; kaputte oder fremde Daten zählen als keiner. */
export function geistLaden(kennung: string): Geistspur | null {
  try {
    const roh = typeof localStorage !== 'undefined' ? localStorage.getItem(schluessel(kennung)) : null;
    if (!roh) return null;
    const g = JSON.parse(roh) as Partial<Geistspur>;
    if (typeof g.zeit !== 'number' || !Array.isArray(g.punkte) || !Array.isArray(g.runden) || typeof g.takt !== 'number' || g.takt <= 0) return null;
    return { zeit: g.zeit, punkte: g.punkte, runden: g.runden, takt: g.takt, name: typeof g.name === 'string' ? g.name : 'Du' };
  } catch {
    return null;
  }
}

/**
 * Nach dem Ziel: Ist die Zeit besser als der gespeicherte Geist (oder gibt es keinen), wird die Aufnahme der
 * neue Geist. Gibt zurück, ob es eine neue Bestzeit war.
 */
export function geistMerken(kennung: string, a: Aufnahme, zeit: number, name: string): boolean {
  const alt = geistLaden(kennung);
  if (alt && alt.zeit <= zeit) return false;
  try {
    const spur: Geistspur = { ...a, zeit, name };
    localStorage.setItem(schluessel(kennung), JSON.stringify(spur));
  } catch {
    // Speicher voll oder gesperrt (privates Fenster): Die Bestzeit gilt dann nur für diese Fahrt.
  }
  return true;
}
