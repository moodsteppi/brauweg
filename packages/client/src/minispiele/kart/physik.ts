/**
 * Fahrphysik des Pinguin-Kartrennens: Arcade, nicht Simulation.
 *
 * **Gas gibt das Spiel** (Robin, 06.12.2026, Konzept): Am Handy hält der
 * Daumen das Lenken oder den Drift, nie ein Pedal. Ein Kart beschleunigt
 * also von selbst auf seine Höchstfahrt; neben der Fahrbahn (Gras) liegt die
 * deutlich tiefer, an der Strohballenwand prallt es ab.
 *
 * **Driften** ist das Können: Drift halten und in die Kurve lenken. Das Kart
 * dreht dann enger, als es greifen könnte, und lädt dabei auf — blau,
 * orange, lila. Beim Loslassen gibt es einen Schub, je Stufe länger.
 *
 * Reine Funktion `schritt(kart, eingabe, strecke, dt)`: kein three, kein
 * DOM, kein Zufall. Damit lässt sich jede Regel prüfen, und Bots fahren mit
 * derselben Physik wie Menschen — sie bekommen nur eine andere Eingabe.
 */

import { type Strecke, lageAuf, ortVon } from './strecke';

export interface Eingabe {
  /** −1 ganz links … 1 ganz rechts. */
  lenken: number;
  drift: boolean;
}

export interface Kart {
  x: number;
  z: number;
  /** Höhe über der Fahrbahn (Schanze). */
  y: number;
  vy: number;
  /** Fahrtrichtung in Bogenmaß; vorwärts ist (cos, sin) in (x, z). */
  rich: number;
  tempo: number;
  /** Driftseite: 0 = kein Drift, 1 = rechts herum, −1 = links herum. */
  drift: -1 | 0 | 1;
  /** Wie lange schon gedriftet wird, in Sekunden (die Stufe hängt daran). */
  ladung: number;
  /** Restzeit des Schubs in Sekunden. */
  boost: number;
  /** Restzeit des Drehers nach einem Treffer. */
  dreher: number;
  /** Höchstfahrt-Faktor des Fahrers: 1 für Menschen, Bots streuen darunter. */
  motor: number;
  /** Nur für die Bühne: Wie weit der Körper beim Driften quer steht. */
  quer: number;
  /** Letzter Streckenindex (Suchhinweis). */
  index: number;
  /** Abstand zur Mitte, für Gras und Wand. */
  abstand: number;
  /** Zurückgelegter Streckenweg über alle Runden; vor der Startlinie negativ. */
  weg: number;
  /** Letztes `s` auf der Strecke, für den Wegzuwachs. */
  sAlt: number;
  /** Zeitpunkt der Zielankunft in Sekunden seit Start, sonst null. */
  ziel: number | null;
  /** Turbofeld, über dem das Kart zuletzt war — sonst gäbe jedes Bild auf dem Feld neuen Schub. */
  turboFeld: number;
  /** Wurde gerade ein Schub ausgelöst (Drift oder Feld)? Nur für Klang und Funken, die Bühne setzt zurück. */
  schub: number;
}

export const MAX = 24;
export const BOOST_MAX = 33;
const GRAS_MAX = 11;
const BESCHLEUNIGUNG = 13;
const BREMSE_GRAS = 30;
/** Lenkrate bei voller Fahrt, Bogenmaß je Sekunde. */
const LENKEN = 1.85;
/** Drift dreht von selbst so stark in die Kurve, Lenken verstärkt oder lockert. */
const DRIFT_GRUND = 1.25;
const DRIFT_LENK = 0.95;
/** Ab diesem Tempo greift ein Drift. */
const DRIFT_AB = 12;
/** Ladezeiten der drei Stufen und der Schub je Stufe. */
export const STUFEN = [0.7, 1.45, 2.3] as const;
const SCHUB = [0.55, 1.0, 1.5] as const;
const TURBO_FELD = 1.2;
const SCHANZE_VY = 9.5;
const SCHWERE = 26;
/** Außerhalb dieses Abstands zur Fahrbahnkante steht die Strohballenwand. */
export const WAND = 4.5;

/** Die Driftstufe 0–3 aus der Ladung. */
export function stufe(ladung: number): number {
  let n = 0;
  for (const g of STUFEN) if (ladung >= g) n += 1;
  return n;
}

/**
 * Ein Kart auf der Startaufstellung: Reihe `reihe`, links oder rechts,
 * hinter der Startlinie.
 */
export function startKart(strecke: Strecke, platz: number, motor = 1): Kart {
  const reihe = Math.floor(platz / 2);
  const seite = platz % 2 === 0 ? -1 : 1;
  const zurueck = 6 + reihe * 5.5;
  const ort = ortVon(strecke, -zurueck / strecke.laenge, seite * strecke.halb * 0.45);
  const lage = lageAuf(strecke, ort.x, ort.z);
  return {
    x: ort.x,
    z: ort.z,
    y: 0,
    vy: 0,
    rich: Math.atan2(ort.tz, ort.tx),
    tempo: 0,
    drift: 0,
    ladung: 0,
    boost: 0,
    dreher: 0,
    motor,
    quer: 0,
    index: lage.index,
    abstand: lage.quer,
    weg: lage.s > strecke.laenge / 2 ? lage.s - strecke.laenge : lage.s,
    sAlt: lage.s,
    ziel: null,
    turboFeld: -1,
    schub: 0,
  };
}

function winkelDiff(a: number, b: number): number {
  let d = a - b;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

/** Abstand entlang der Strecke von a nach b, auf eine halbe Runde gefaltet. */
function streckenAbstand(strecke: Strecke, a: number, b: number): number {
  let d = b - a;
  if (d > strecke.laenge / 2) d -= strecke.laenge;
  if (d < -strecke.laenge / 2) d += strecke.laenge;
  return d;
}

/** Ein Schritt. `zeit` ist die Rennzeit (für die Zielankunft); ändert `k` an Ort und Stelle. */
export function schritt(k: Kart, ein: Eingabe, strecke: Strecke, dt: number, zeit = 0): void {
  const lenken = Math.max(-1, Math.min(1, ein.lenken));
  const amBoden = k.y <= 0;

  // --- Drift an und aus ---
  if (k.drift === 0 && ein.drift && amBoden && k.tempo > DRIFT_AB && Math.abs(lenken) > 0.2 && k.dreher <= 0) {
    k.drift = lenken > 0 ? 1 : -1;
    k.ladung = 0;
  }
  if (k.drift !== 0 && (!ein.drift || k.tempo < DRIFT_AB * 0.6 || k.dreher > 0)) {
    const n = k.dreher > 0 ? 0 : stufe(k.ladung);
    if (n > 0) {
      k.boost = Math.max(k.boost, SCHUB[n - 1]!);
      k.schub = n;
    }
    k.drift = 0;
    k.ladung = 0;
  }

  // --- Drehen ---
  const griff = Math.min(1, k.tempo / 10);
  let dreh: number;
  if (k.dreher > 0) {
    dreh = 0;
  } else if (k.drift !== 0) {
    // Gegenlenken lockert den Drift, Mitlenken zieht ihn zu — eng ist er immer.
    dreh = k.drift * (DRIFT_GRUND + DRIFT_LENK * lenken * k.drift) * griff;
    k.ladung += dt;
  } else {
    dreh = lenken * LENKEN * griff * (amBoden ? 1 : 0.4);
  }
  k.rich += dreh * dt;
  // Der Körper steht im Drift schräg zur Fahrt; beruhigt sich danach weich.
  const querZiel = k.drift * 0.42;
  k.quer += (querZiel - k.quer) * Math.min(1, dt * 8);

  // --- Tempo ---
  const lage = lageAuf(strecke, k.x, k.z, k.index);
  const neben = Math.abs(lage.quer) > strecke.halb + 0.3;
  if (k.boost > 0) k.boost = Math.max(0, k.boost - dt);
  if (k.dreher > 0) k.dreher = Math.max(0, k.dreher - dt);
  const ziel = k.dreher > 0 ? 0 : k.boost > 0 ? BOOST_MAX : (neben ? GRAS_MAX : MAX) * k.motor;
  if (k.tempo < ziel) {
    // Schub reißt sofort an, normales Gas zieht gleichmäßig hoch.
    k.tempo = Math.min(ziel, k.tempo + (k.boost > 0 ? BESCHLEUNIGUNG * 3 : BESCHLEUNIGUNG) * dt);
  } else {
    k.tempo = Math.max(ziel, k.tempo - (neben || k.dreher > 0 ? BREMSE_GRAS : 8) * dt);
  }
  if (k.drift !== 0) k.tempo *= 1 - 0.04 * dt;

  // --- Bewegen ---
  k.x += Math.cos(k.rich) * k.tempo * dt;
  k.z += Math.sin(k.rich) * k.tempo * dt;
  if (!amBoden || k.vy > 0) {
    k.vy -= SCHWERE * dt;
    k.y = Math.max(0, k.y + k.vy * dt);
    if (k.y <= 0) {
      k.vy = 0;
      // Saubere Landung gibt einen kleinen Schub.
      k.boost = Math.max(k.boost, 0.35);
    }
  }

  // --- Lage, Wand, Felder ---
  const neu = lageAuf(strecke, k.x, k.z, lage.index);
  const grenze = strecke.halb + WAND;
  if (Math.abs(neu.quer) > grenze) {
    // Zurück an die Wand, Tempo halbieren, Richtung zur Fahrbahn hin abprallen lassen.
    const zuviel = Math.abs(neu.quer) - grenze;
    const seite = Math.sign(neu.quer);
    k.x -= -neu.tz * seite * zuviel;
    k.z -= neu.tx * seite * zuviel;
    const bahn = Math.atan2(neu.tz, neu.tx);
    k.rich = bahn + winkelDiff(k.rich, bahn) * 0.3;
    k.tempo *= 0.55;
    k.drift = 0;
    k.ladung = 0;
  }
  k.index = neu.index;
  k.abstand = neu.quer;

  if (k.y <= 0) {
    let auf = -1;
    strecke.plan.turbos.forEach((t, i) => {
      const d = streckenAbstand(strecke, t.anteil * strecke.laenge, neu.s);
      if (Math.abs(d) < 2.6 && Math.abs(neu.quer - t.quer) < 2.4) auf = i;
    });
    if (auf >= 0 && auf !== k.turboFeld) {
      k.boost = Math.max(k.boost, TURBO_FELD);
      k.schub = 3;
    }
    k.turboFeld = auf;
    for (const s of strecke.plan.schanzen) {
      const d = streckenAbstand(strecke, s.anteil * strecke.laenge, neu.s);
      if (d >= 0 && d < 1.2 && Math.abs(neu.quer - s.quer) < 3.5 && k.tempo > 8) {
        k.vy = SCHANZE_VY * Math.min(1, k.tempo / MAX);
        k.y = 0.01;
      }
    }
  }

  // --- Runden ---
  k.weg += streckenAbstand(strecke, k.sAlt, neu.s);
  k.sAlt = neu.s;
  if (k.ziel === null && k.weg >= strecke.plan.runden * strecke.laenge) k.ziel = zeit;
}

/** Die angezeigte Runde (1 bis `runden`), solange das Kart fährt. */
export function rundeVon(k: Kart, strecke: Strecke): number {
  return Math.max(1, Math.min(strecke.plan.runden, Math.floor(k.weg / strecke.laenge) + 1));
}

/** Platzierungen: Wer im Ziel ist, nach Zeit; sonst nach zurückgelegtem Weg. Gibt die Indizes in Reihenfolge. */
export function reihenfolge(karts: readonly Kart[]): number[] {
  return karts
    .map((k, i) => i)
    .sort((a, b) => {
      const ka = karts[a]!;
      const kb = karts[b]!;
      if (ka.ziel !== null && kb.ziel !== null) return ka.ziel - kb.ziel;
      if (ka.ziel !== null) return -1;
      if (kb.ziel !== null) return 1;
      return kb.weg - ka.weg;
    });
}

/**
 * Ein Bot fährt mit derselben Physik; er schaut ein Stück voraus auf seine
 * eigene Linie (`linie` neben der Mitte) und lenkt dorthin. In engen Kurven
 * driftet er und lässt los, sobald die Kurve aufgeht — so holt er sich die
 * Schübe wie ein guter Spieler.
 */
export function botEingabe(k: Kart, strecke: Strecke, linie: number): Eingabe {
  const lage = lageAuf(strecke, k.x, k.z, k.index);
  const voraus = 7 + k.tempo * 0.45;
  const ziel = ortVon(strecke, (lage.s + voraus) / strecke.laenge, linie);
  const soll = Math.atan2(ziel.z - k.z, ziel.x - k.x);
  const diff = winkelDiff(soll, k.rich);
  // Weiter voraus: Wie stark knickt die Strecke? Danach richtet sich der Drift.
  const fern = ortVon(strecke, (lage.s + voraus * 2.2) / strecke.laenge, 0);
  const knick = winkelDiff(Math.atan2(fern.tz, fern.tx), Math.atan2(lage.tz, lage.tx));
  // Weiter driften nur, solange die Kurve in Driftrichtung weitergeht und das Kart nicht schon zu weit
  // eingedreht ist — sonst zieht der enge Drift es nach innen ins Gras.
  const drift =
    k.drift !== 0
      ? knick * k.drift > 0.18 && diff * k.drift > -0.08 && Math.abs(lage.quer) < strecke.halb - 1
      : Math.abs(knick) > 0.6 && k.tempo > 16 && Math.abs(lage.quer) < strecke.halb - 2;
  return { lenken: Math.max(-1, Math.min(1, diff * 2.6)), drift };
}
