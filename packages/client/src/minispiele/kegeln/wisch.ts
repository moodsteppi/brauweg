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
const TEMPO_VOLL = 6.5;
/** Schräge des Wischs (dx je dy), bei der die Richtung am Anschlag ist. */
const SCHRAEG_VOLL = 0.38;
/** Bogen (rad), ab dem bzw. bei dem der Drall zählt bzw. voll ist. */
const BOGEN_TOT = 0.07;
const BOGEN_VOLL = 0.75;

const klemme = (n: number, max: number, min = -max) => Math.max(min, Math.min(max, Math.round(n))) + 0;

/** Wo die Kugel liegt, wenn der Finger bei `x` aufsetzt (mm, ganzzahlig). */
export function startAus(x: number, breite: number): number {
  if (!(breite > 0) || !Number.isFinite(x)) return 0;
  const rel = (x - breite / 2) / (breite / 2);
  return klemme(rel * GRENZE.x * 1.1, GRENZE.x);
}

export function wischAuswerten(punkte: readonly Punkt[], breite: number, hoehe: number): WischErgebnis {
  if (punkte.length < 2 || !(breite > 0) || !(hoehe > 0)) return { ok: false, grund: 'kurz' };
  if (punkte.some((q) => !Number.isFinite(q.x) || !Number.isFinite(q.y) || !Number.isFinite(q.t))) return { ok: false, grund: 'kurz' };
  const a = punkte[0]!, z = punkte[punkte.length - 1]!;
  const hoch = a.y - z.y;
  if (hoch < hoehe * 0.12) return { ok: false, grund: hoch < -hoehe * 0.05 ? 'runter' : 'kurz' };

  // Tempo am Ende: Position genau TEMPO_FENSTER vor dem Loslassen (zwischen zwei Punkten
  // gemittelt). Wer oben stillhält und dann loslässt, hat so kein Tempo mehr (codex-Befund).
  const b = beiZeit(punkte, z.t - TEMPO_FENSTER);
  const dt = Math.max(8, z.t - b.t);
  const tempo = ((b.y - z.y) / hoehe) / (dt / 1000);
  if (!(tempo >= TEMPO_MIN)) return { ok: false, grund: 'langsam' };
  const kraft = klemme(((tempo - TEMPO_MIN) / (TEMPO_VOLL - TEMPO_MIN)) * GRENZE.kraft, GRENZE.kraft, 0);

  // Richtung aus der Sehne vom Aufsetzen bis zum Loslassen.
  const schraeg = (z.x - a.x) / hoch;
  const s = Math.min(1, Math.abs(schraeg) / SCHRAEG_VOLL);
  const richtung = klemme(Math.sign(schraeg) * Math.pow(s, 1.6) * GRENZE.richtung, GRENZE.richtung);

  // Drall aus dem Bogen: Winkel der zweiten Hälfte des Weges gegen die erste.
  // Ohne Zwischenpunkte (nur Aufsetzen und Loslassen) gibt es keinen Bogen.
  const mitte = punkte.length > 2 ? mitteNachWeg(punkte) : null;
  let bogen = 0;
  if (mitte && Math.hypot(mitte.x - a.x, mitte.y - a.y) > 4 && Math.hypot(z.x - mitte.x, z.y - mitte.y) > 4) {
    const w1 = Math.atan2(mitte.x - a.x, a.y - mitte.y);
    const w2 = Math.atan2(z.x - mitte.x, mitte.y - z.y);
    bogen = Math.atan2(Math.sin(w2 - w1), Math.cos(w2 - w1));
  }
  const bs = Math.max(0, Math.abs(bogen) - BOGEN_TOT) / (BOGEN_VOLL - BOGEN_TOT);
  const drall = klemme(Math.sign(bogen) * Math.min(1, bs) * GRENZE.drall, GRENZE.drall);

  return { ok: true, eingabe: { x: startAus(a.x, breite), richtung, kraft, drall } };
}

/** Der Punkt auf halber Weglänge (zwischen zwei Messpunkten gemittelt). */
function mitteNachWeg(p: readonly Punkt[]): { x: number; y: number } {
  let gesamt = 0;
  for (let i = 1; i < p.length; i++) gesamt += Math.hypot(p[i]!.x - p[i - 1]!.x, p[i]!.y - p[i - 1]!.y);
  let weg = 0;
  for (let i = 1; i < p.length; i++) {
    const s = Math.hypot(p[i]!.x - p[i - 1]!.x, p[i]!.y - p[i - 1]!.y);
    if (weg + s >= gesamt / 2 && s > 0) {
      const w = (gesamt / 2 - weg) / s;
      return { x: p[i - 1]!.x + (p[i]!.x - p[i - 1]!.x) * w, y: p[i - 1]!.y + (p[i]!.y - p[i - 1]!.y) * w };
    }
    weg += s;
  }
  return p[0]!;
}

/** Position zur Zeit `t` (zwischen zwei Punkten gemittelt; vor dem ersten: der erste). */
function beiZeit(p: readonly Punkt[], t: number): Punkt {
  if (t <= p[0]!.t) return p[0]!;
  for (let i = p.length - 1; i > 0; i--) {
    const a = p[i - 1]!, b = p[i]!;
    if (a.t <= t) {
      const w = b.t > a.t ? (t - a.t) / (b.t - a.t) : 1;
      return { x: a.x + (b.x - a.x) * w, y: a.y + (b.y - a.y) * w, t };
    }
  }
  return p[0]!;
}
