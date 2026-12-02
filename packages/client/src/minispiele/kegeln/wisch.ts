/**
 * Vom Fingerwisch zum Wurf, als reine Rechnung (ohne React, prüfbar).
 *
 * Robin, 02.12.2026: „wirklich so mit Finger wischen“. Mit Schleuder, Linie
 * und Reglern ließ sich dieselbe perfekte Linie immer wieder einstellen und
 * Strikes waren reproduzierbar. Beim Wischen entsteht alles aus einer Bewegung:
 *
 * - **Startpunkt**: wo der Finger aufsetzt (links/rechts der Mitte der Fläche).
 * - **Kraft**: wie schnell der Finger am Ende nach oben fliegt.
 * - **Richtung**: wie schräg der ganze Wisch ist. In der Mitte stark gestaucht
 *   (Potenz 1,6): Ein leicht schiefer Daumen wirft noch ungefähr gerade.
 * - **Drall**: wie sehr der Wisch einen Bogen macht (Winkel der zweiten Hälfte
 *   gegen die erste). Ein Bogen nach rechts am Ende = Kurve nach rechts.
 *
 * Bildschirm-y wächst nach unten; „nach oben wischen“ heißt also y nimmt ab.
 */
import { GRENZE, type WurfEingabe } from '@brauweg/game-kegeln/bahn';

export interface Punkt { x: number; y: number; t: number }

export type WischErgebnis =
  | { ok: true; eingabe: WurfEingabe }
  | { ok: false; grund: 'kurz' | 'langsam' | 'runter' };

/** Über dieses Zeitfenster am Ende zählt das Tempo (ms). */
const TEMPO_FENSTER = 90;
/** Tempo in Flächenhöhen je Sekunde: darunter zählt es nicht, ab VOLL ist es volle Kraft. */
const TEMPO_MIN = 1.1;
const TEMPO_LEER = 1.4;
const TEMPO_VOLL = 6.5;
/** Schräge des Wischs (dx je dy), bei der die Richtung am Anschlag ist. */
const SCHRAEG_VOLL = 0.38;
/** Bogen (rad), ab dem bzw. bei dem der Drall zählt bzw. voll ist. */
const BOGEN_TOT = 0.07;
const BOGEN_VOLL = 0.75;

const klemme = (n: number, max: number, min = -max) => Math.max(min, Math.min(max, Math.round(n))) + 0;

/** Wo die Kugel liegt, wenn der Finger bei `x` aufsetzt (mm, ganzzahlig). */
export function startAus(x: number, breite: number): number {
  const rel = (x - breite / 2) / (breite / 2);
  return klemme(rel * GRENZE.x * 1.1, GRENZE.x);
}

export function wischAuswerten(punkte: readonly Punkt[], breite: number, hoehe: number): WischErgebnis {
  if (punkte.length < 2) return { ok: false, grund: 'kurz' };
  const a = punkte[0]!, z = punkte[punkte.length - 1]!;
  const hoch = a.y - z.y;
  if (hoch < hoehe * 0.12) return { ok: false, grund: hoch < -hoehe * 0.05 ? 'runter' : 'kurz' };

  // Tempo am Ende: ab dem letzten Punkt, der mindestens TEMPO_FENSTER zurückliegt.
  let i = punkte.length - 2;
  while (i > 0 && z.t - punkte[i]!.t < TEMPO_FENSTER) i--;
  const b = punkte[i]!;
  const dt = Math.max(8, z.t - b.t);
  const tempo = ((b.y - z.y) / hoehe) / (dt / 1000);
  if (tempo < TEMPO_MIN) return { ok: false, grund: 'langsam' };
  const kraft = klemme(((tempo - TEMPO_LEER) / (TEMPO_VOLL - TEMPO_LEER)) * GRENZE.kraft, GRENZE.kraft, 0);

  // Richtung aus der Sehne vom Aufsetzen bis zum Loslassen.
  const schraeg = (z.x - a.x) / hoch;
  const s = Math.min(1, Math.abs(schraeg) / SCHRAEG_VOLL);
  const richtung = klemme(Math.sign(schraeg) * Math.pow(s, 1.6) * GRENZE.richtung, GRENZE.richtung);

  // Drall aus dem Bogen: Winkel der zweiten Hälfte des Weges gegen die erste.
  const mitte = punkte[mitteNachWeg(punkte)]!;
  const w1 = Math.atan2(mitte.x - a.x, a.y - mitte.y);
  const w2 = Math.atan2(z.x - mitte.x, mitte.y - z.y);
  const bogen = w2 - w1;
  const bs = Math.max(0, Math.abs(bogen) - BOGEN_TOT) / (BOGEN_VOLL - BOGEN_TOT);
  const drall = klemme(Math.sign(bogen) * Math.min(1, bs) * GRENZE.drall, GRENZE.drall);

  return { ok: true, eingabe: { x: startAus(a.x, breite), richtung, kraft, drall } };
}

/** Index des Punkts, an dem die Hälfte des Fingerwegs zurückgelegt ist. */
function mitteNachWeg(p: readonly Punkt[]): number {
  let gesamt = 0;
  for (let i = 1; i < p.length; i++) gesamt += Math.hypot(p[i]!.x - p[i - 1]!.x, p[i]!.y - p[i - 1]!.y);
  let weg = 0;
  for (let i = 1; i < p.length; i++) {
    weg += Math.hypot(p[i]!.x - p[i - 1]!.x, p[i]!.y - p[i - 1]!.y);
    if (weg >= gesamt / 2) return Math.min(p.length - 2, Math.max(1, i));
  }
  return Math.max(1, Math.floor(p.length / 2));
}
