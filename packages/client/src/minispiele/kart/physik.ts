/**
 * Fahrphysik des Pinguin-Kartrennens: Arcade, nicht Simulation.
 *
 * **Gas gibt das Spiel** (Robin, 06.12.2026, Konzept): Am Handy hält der
 * Daumen das Lenken oder den Drift, nie ein Pedal. Ein Kart beschleunigt
 * also von selbst auf seine Höchstfahrt; neben der Fahrbahn (Gras) liegt die
 * deutlich tiefer, an der Strohballenwand prallt es ab. Mit der Bremse
 * kommt man aus jeder Ecke rückwärts wieder heraus.
 *
 * **Driften** ist das Können: Drift halten und in die Kurve lenken. Das Kart
 * hüpft kurz, dreht dann in die Kurve und lädt dabei auf — blau, orange,
 * lila. Beim Loslassen gibt es einen Schub, je Stufe länger.
 *
 * Seit Robins Rückmeldung zur Probe (06.12.2026: „sehr einschneidend, wenn
 * man es drückt") ist der Drift weich und lang: Er baut sich in einem Anlauf
 * auf, statt sofort voll einzuschlagen, Gegenlenken macht ihn fast gerade
 * (beendet ihn aber nie), und das Kart RUTSCHT — die Fahrt (`fahrt`) zieht
 * der Blickrichtung (`rich`) hinterher, statt ihr starr zu folgen.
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
  /** Bremsen; im Stand fährt das Kart damit rückwärts (raus aus jeder Ecke). */
  bremse?: boolean;
}

export interface Kart {
  x: number;
  z: number;
  /** Höhe über der Fahrbahn (Schanze). */
  y: number;
  vy: number;
  /** Blickrichtung des Karts in Bogenmaß; vorwärts ist (cos, sin) in (x, z). */
  rich: number;
  /** Richtung, in die es sich wirklich bewegt. Im Drift hinkt sie `rich` hinterher — das ist das Rutschen. */
  fahrt: number;
  /** Tempo entlang `fahrt`; negativ = rückwärts. */
  tempo: number;
  /** Driftseite: 0 = kein Drift, 1 = rechts herum, −1 = links herum. */
  drift: -1 | 0 | 1;
  /** Geladene Driftzeit (die Stufe hängt daran); Mitlenken lädt schneller als Gegenlenken. */
  ladung: number;
  /** 0 → 1: Wie weit der Drift schon eingesetzt hat. Er schlägt nicht sofort voll ein. */
  anlauf: number;
  /** Der kleine Hüpfer beim Driftbeginn (nur fürs Bild): Höhe und Steiggeschwindigkeit. */
  hupf: number;
  hupfV: number;
  /** Trick in der Luft: Restzeit der Drehung fürs Bild; `trickBonus` gibt bei der Landung mehr Schub. */
  trick: number;
  trickBonus: boolean;
  /** War der Drift-Knopf im letzten Takt gedrückt? Hüpfer und Trick gibt es nur beim Drücken, nicht beim Halten. */
  driftVorher: boolean;
  /** Restzeit des Schubs in Sekunden. */
  boost: number;
  /** Restzeit des Drehers nach einem Treffer. */
  dreher: number;
  /** Höchstfahrt-Faktor des Fahrers: 1 für Menschen, Bots streuen darunter. */
  motor: number;
  /** Nur für die Bühne: Wie weit der Körper beim Driften zusätzlich quer steht. */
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
  /** Wurde gerade ein Schub ausgelöst (Drift, Feld, Trick)? Nur für Klang und Funken, die Bühne setzt zurück. */
  schub: number;
}

export const MAX = 24;
export const BOOST_MAX = 33;
const GRAS_MAX = 11;
const BESCHLEUNIGUNG = 13;
const BREMSE_GRAS = 30;
/** Lenkrate bei voller Fahrt, Bogenmaß je Sekunde. */
const LENKEN = 1.85;
/**
 * Drift dreht von selbst so stark in die Kurve, Lenken verstärkt oder lockert:
 * voll gegen = 0,2 rad/s (fast geradeaus — so hält ein Drift eine lange,
 * weite Kurve), voll mit = 2,1 rad/s (enger als normales Lenken).
 */
const DRIFT_GRUND = 1.15;
const DRIFT_LENK = 0.95;
/** So lange braucht der Drift, bis er voll eingesetzt hat (Sekunden). */
const DRIFT_ANLAUF = 0.35;
/** Wie schnell die Fahrt der Blickrichtung folgt: mit Grip fast sofort, im Drift deutlich träger (Rutschen). */
const GRIP = 12;
const GRIP_DRIFT = 3.2;
/** Ab diesem Tempo greift ein Drift. */
const DRIFT_AB = 12;
/** Ladeschwellen der drei Stufen (geladene Zeit) und der Schub je Stufe. */
export const STUFEN = [0.75, 1.6, 2.6] as const;
const SCHUB = [0.6, 1.05, 1.6] as const;
const BREMSE = 38;
const RUECKWAERTS_MAX = 8;
const TURBO_FELD = 1.2;
const SCHANZE_VY = 9.5;
const SCHWERE = 26;
const LANDE_SCHUB = 0.35;
const TRICK_SCHUB = 0.9;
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
  const rich = Math.atan2(ort.tz, ort.tx);
  return {
    x: ort.x,
    z: ort.z,
    y: 0,
    vy: 0,
    rich,
    fahrt: rich,
    tempo: 0,
    drift: 0,
    ladung: 0,
    anlauf: 0,
    hupf: 0,
    hupfV: 0,
    trick: 0,
    trickBonus: false,
    driftVorher: false,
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

export function winkelDiff(a: number, b: number): number {
  let d = a - b;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

/** Abstand entlang der Strecke von a nach b, auf eine halbe Runde gefaltet. */
export function streckenAbstand(strecke: Strecke, a: number, b: number): number {
  let d = b - a;
  if (d > strecke.laenge / 2) d -= strecke.laenge;
  if (d < -strecke.laenge / 2) d += strecke.laenge;
  return d;
}

/** Drift beenden; mit `auszahlen` gibt die erreichte Stufe Schub. */
function driftEnde(k: Kart, auszahlen: boolean): void {
  const n = auszahlen ? stufe(k.ladung) : 0;
  if (n > 0) {
    k.boost = Math.max(k.boost, SCHUB[n - 1]!);
    k.schub = n;
  }
  k.drift = 0;
  k.ladung = 0;
  k.anlauf = 0;
}

/** Ein Schritt. `zeit` ist die Rennzeit (für die Zielankunft); ändert `k` an Ort und Stelle. */
export function schritt(k: Kart, ein: Eingabe, strecke: Strecke, dt: number, zeit = 0): void {
  const lenken = Math.max(-1, Math.min(1, ein.lenken));
  const amBoden = k.y <= 0;
  const gedrueckt = ein.drift && !k.driftVorher;
  k.driftVorher = ein.drift;

  // --- Hüpfer und Trick (beim Drücken, nicht beim Halten) ---
  if (gedrueckt && amBoden && k.tempo > 6 && k.hupf <= 0) k.hupfV = 3.4;
  if (gedrueckt && !amBoden && k.y > 0.4 && k.trick <= 0 && k.dreher <= 0) {
    k.trick = 0.45;
    k.trickBonus = true;
  }
  if (k.hupfV !== 0 || k.hupf > 0) {
    k.hupfV -= SCHWERE * dt;
    k.hupf += k.hupfV * dt;
    if (k.hupf <= 0) {
      k.hupf = 0;
      k.hupfV = 0;
    }
  }
  if (k.trick > 0) k.trick = Math.max(0, k.trick - dt);

  // --- Drift an und aus ---
  // Beginnt, sobald bei gehaltenem Knopf eingelenkt wird — auch erst nach dem Hüpfer.
  if (k.drift === 0 && ein.drift && !ein.bremse && amBoden && k.tempo > DRIFT_AB && Math.abs(lenken) > 0.15 && k.dreher <= 0) {
    k.drift = lenken > 0 ? 1 : -1;
    k.ladung = 0;
    k.anlauf = 0;
  }
  if (k.drift !== 0 && (!ein.drift || ein.bremse || k.tempo < DRIFT_AB * 0.6 || k.dreher > 0)) {
    driftEnde(k, !ein.bremse && k.dreher <= 0);
  }

  // --- Drehen ---
  // Rückwärts dreht das Lenken andersherum, wie bei jedem Auto.
  const griff = Math.min(1, Math.abs(k.tempo) / 10) * (k.tempo < 0 ? -1 : 1);
  let dreh: number;
  if (k.dreher > 0) {
    dreh = 0;
  } else if (k.drift !== 0) {
    k.anlauf = Math.min(1, k.anlauf + dt / DRIFT_ANLAUF);
    // Weicher Einsatz: Zu Beginn lenkt das Kart noch normal, dann übernimmt der Drift.
    const mit = lenken * k.drift;
    const driftDreh = k.drift * (DRIFT_GRUND + DRIFT_LENK * mit);
    const normal = lenken * LENKEN;
    dreh = (normal + (driftDreh - normal) * k.anlauf) * griff;
    // Mitlenken lädt schneller als Gegenlenken — wer die Kurve eng nimmt, wird belohnt.
    k.ladung += dt * k.anlauf * (0.75 + 0.45 * Math.max(0, mit));
  } else {
    dreh = lenken * LENKEN * griff * (amBoden ? 1 : 0.4);
  }
  k.rich += dreh * dt;
  // Die Fahrt folgt der Blickrichtung: mit Grip fast sofort, im Drift träge.
  const grip = k.drift !== 0 ? GRIP_DRIFT + (GRIP - GRIP_DRIFT) * (1 - k.anlauf) : amBoden ? GRIP : 2;
  k.fahrt += winkelDiff(k.rich, k.fahrt) * Math.min(1, dt * grip);
  // Der Körper steht im Drift zusätzlich etwas schräg; beruhigt sich danach weich.
  const querZiel = k.drift * 0.22 * k.anlauf;
  k.quer += (querZiel - k.quer) * Math.min(1, dt * 5);

  // --- Tempo ---
  const lage = lageAuf(strecke, k.x, k.z, k.index);
  const neben = Math.abs(lage.quer) > strecke.halb + 0.3;
  if (k.boost > 0) k.boost = Math.max(0, k.boost - dt);
  if (k.dreher > 0) k.dreher = Math.max(0, k.dreher - dt);
  if (ein.bremse && k.dreher <= 0) {
    // Erst bremsen, im Stand rückwärts.
    if (k.tempo > 0.5) k.tempo = Math.max(0, k.tempo - BREMSE * dt);
    else k.tempo = Math.max(-RUECKWAERTS_MAX, k.tempo - BESCHLEUNIGUNG * 0.8 * dt);
  } else {
    const ziel = k.dreher > 0 ? 0 : k.boost > 0 ? BOOST_MAX : (neben ? GRAS_MAX : MAX) * k.motor;
    if (k.tempo < ziel) {
      // Schub reißt sofort an, normales Gas zieht gleichmäßig hoch; aus dem Rückwärts erst kräftig abbremsen.
      const zug = k.tempo < 0 ? BREMSE : k.boost > 0 ? BESCHLEUNIGUNG * 3 : BESCHLEUNIGUNG;
      k.tempo = Math.min(ziel, k.tempo + zug * dt);
    } else {
      k.tempo = Math.max(ziel, k.tempo - (neben || k.dreher > 0 ? BREMSE_GRAS : 8) * dt);
    }
  }
  if (k.drift !== 0) k.tempo *= 1 - 0.03 * dt;

  // --- Bewegen ---
  k.x += Math.cos(k.fahrt) * k.tempo * dt;
  k.z += Math.sin(k.fahrt) * k.tempo * dt;
  if (!amBoden || k.vy > 0) {
    k.vy -= SCHWERE * dt;
    k.y = Math.max(0, k.y + k.vy * dt);
    if (k.y <= 0) {
      k.vy = 0;
      // Saubere Landung gibt einen kleinen Schub, mit Trick einen großen.
      k.boost = Math.max(k.boost, k.trickBonus ? TRICK_SCHUB : LANDE_SCHUB);
      if (k.trickBonus) k.schub = 2;
      k.trickBonus = false;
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
    // Rückwärts an die Wand: nicht umdrehen, nur abbremsen.
    if (k.tempo > 0) k.rich = bahn + winkelDiff(k.rich, bahn) * 0.3;
    k.fahrt = k.rich;
    k.tempo *= 0.55;
    driftEnde(k, false);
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
 * Schübe wie ein guter Spieler. Gemessen wird an der Fahrt, nicht an der
 * Blickrichtung: Im Drift zeigt die Nase in die Kurve, und wer danach lenkt,
 * fährt außen in die Wand.
 */
export function botEingabe(k: Kart, strecke: Strecke, linie: number): Eingabe {
  const lage = lageAuf(strecke, k.x, k.z, k.index);
  const voraus = 7 + Math.max(0, k.tempo) * 0.45;
  const ziel = ortVon(strecke, (lage.s + voraus) / strecke.laenge, linie);
  const soll = Math.atan2(ziel.z - k.z, ziel.x - k.x);
  const diff = winkelDiff(soll, k.fahrt);
  // Weiter voraus: Wie stark knickt die Strecke? Danach richtet sich der Drift.
  const fern = ortVon(strecke, (lage.s + voraus * 2.2) / strecke.laenge, 0);
  const knick = winkelDiff(Math.atan2(fern.tz, fern.tx), Math.atan2(lage.tz, lage.tx));
  // Steht der Bot verkehrt herum (nach einem Dreher an der Wand), setzt er kurz zurück.
  const bahn = Math.atan2(lage.tz, lage.tx);
  if (Math.abs(winkelDiff(k.rich, bahn)) > 2.2 && Math.abs(k.tempo) < 3) return { lenken: 1, drift: false, bremse: true };
  // Weiter driften nur, solange die Kurve in Driftrichtung weitergeht und das Kart nicht schon zu weit
  // eingedreht ist — sonst zieht der enge Drift es nach innen ins Gras.
  const drift =
    k.drift !== 0
      ? knick * k.drift > 0.18 && diff * k.drift > -0.12 && Math.abs(lage.quer) < strecke.halb - 1
      : Math.abs(knick) > 0.6 && k.tempo > 16 && Math.abs(lage.quer) < strecke.halb - 2;
  return { lenken: Math.max(-1, Math.min(1, diff * 2.6)), drift };
}
