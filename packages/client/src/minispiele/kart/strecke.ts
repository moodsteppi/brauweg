/**
 * Die Strecke des Pinguin-Kartrennens (Robin, 06.12.2026).
 *
 * Eine Strecke ist eine geschlossene Linie aus Stützpunkten in der Ebene
 * (x nach rechts, z nach „unten“ wie in three), daraus eine Catmull-Rom-Kurve,
 * fein abgetastet. Alles, was fährt, fragt nur `lageAuf`: Wie weit bin ich
 * entlang der Strecke (`s`), wie weit neben der Mitte (`quer`), und wohin
 * zeigt sie hier? Damit rechnen Physik, Rundenzählung, Bots und Bühne —
 * niemand braucht die Kurve selbst.
 *
 * Reine Logik ohne three und ohne DOM, damit die Physik ohne Leinwand
 * geprüft werden kann.
 */

export interface Punkt {
  x: number;
  z: number;
}

/** Ein Ding auf der Strecke, angegeben als Anteil der Runde (0–1) und Abstand zur Mitte. */
export interface Streckenort {
  anteil: number;
  quer: number;
}

export interface Streckenplan {
  kennung: string;
  name: string;
  /** Stützpunkte im Uhrzeigersinn von oben gesehen; der erste ist die Startlinie. */
  punkte: readonly Punkt[];
  /** Fahrbahnbreite in Einheiten. */
  breite: number;
  runden: number;
  /** Turbofelder: Wer drüberfährt, bekommt einen Schub. */
  turbos: readonly Streckenort[];
  /** Reihen von Item-Würfeln (je eine Reihe quer über die Fahrbahn). */
  wuerfel: readonly number[];
  /** Schanzen: wer drüberfährt, hebt ab. */
  schanzen: readonly Streckenort[];
}

export interface Abtastung {
  x: number;
  z: number;
  /** Richtung der Strecke (Einheitsvektor). */
  tx: number;
  tz: number;
  /** Weg vom Start bis hier. */
  s: number;
}

export interface Strecke {
  plan: Streckenplan;
  proben: readonly Abtastung[];
  laenge: number;
  halb: number;
}

/** So fein wird abgetastet: ein Punkt etwa alle 0,5 Einheiten. */
const SCHRITT = 0.5;

function catmull(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

export function baueStrecke(plan: Streckenplan): Strecke {
  const n = plan.punkte.length;
  const roh: Punkt[] = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = plan.punkte[(i - 1 + n) % n]!;
    const p1 = plan.punkte[i]!;
    const p2 = plan.punkte[(i + 1) % n]!;
    const p3 = plan.punkte[(i + 2) % n]!;
    const abstand = Math.hypot(p2.x - p1.x, p2.z - p1.z);
    const teile = Math.max(4, Math.ceil(abstand / SCHRITT));
    for (let k = 0; k < teile; k += 1) {
      const t = k / teile;
      roh.push({ x: catmull(p0.x, p1.x, p2.x, p3.x, t), z: catmull(p0.z, p1.z, p2.z, p3.z, t) });
    }
  }
  const proben: Abtastung[] = [];
  let s = 0;
  for (let i = 0; i < roh.length; i += 1) {
    const a = roh[i]!;
    const b = roh[(i + 1) % roh.length]!;
    const vor = roh[(i - 1 + roh.length) % roh.length]!;
    if (i > 0) s += Math.hypot(a.x - vor.x, a.z - vor.z);
    const dx = b.x - vor.x;
    const dz = b.z - vor.z;
    const l = Math.hypot(dx, dz) || 1;
    proben.push({ x: a.x, z: a.z, tx: dx / l, tz: dz / l, s });
  }
  const letzte = roh[roh.length - 1]!;
  const laenge = s + Math.hypot(roh[0]!.x - letzte.x, roh[0]!.z - letzte.z);
  return { plan, proben, laenge, halb: plan.breite / 2 };
}

export interface Lage {
  /** Index der nächsten Abtastung — als Hinweis für den nächsten Aufruf. */
  index: number;
  /** Weg entlang der Strecke, 0 bis `laenge`. */
  s: number;
  /** Abstand zur Mitte; positiv = rechts in Fahrtrichtung. */
  quer: number;
  tx: number;
  tz: number;
}

/**
 * Wo liegt (x, z) auf der Strecke? Mit Hinweis wird nur in der Nähe gesucht
 * (je Bild bewegt sich ein Kart höchstens ein paar Abtastungen weit); ohne
 * Hinweis alles. Ein Kart, das quer über eine Wiese abkürzt, findet so
 * trotzdem zurück: Weicht der nahe Treffer zu weit ab, wird global gesucht.
 */
export function lageAuf(strecke: Strecke, x: number, z: number, hinweis = -1): Lage {
  const p = strecke.proben;
  const n = p.length;
  let best = -1;
  let bestD = Infinity;
  const pruefe = (i: number): void => {
    const q = p[i]!;
    const d = (q.x - x) * (q.x - x) + (q.z - z) * (q.z - z);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  };
  if (hinweis >= 0) {
    for (let k = -60; k <= 60; k += 1) pruefe((hinweis + k + n) % n);
  }
  if (best < 0 || bestD > (strecke.halb + 12) ** 2) {
    for (let i = 0; i < n; i += 1) pruefe(i);
  }
  const q = p[best]!;
  // Rechts in Fahrtrichtung: Normale (−tz, tx) zeigt in three von oben gesehen nach rechts.
  const quer = (x - q.x) * -q.tz + (z - q.z) * q.tx;
  const laengs = (x - q.x) * q.tx + (z - q.z) * q.tz;
  let s = q.s + laengs;
  if (s < 0) s += strecke.laenge;
  if (s >= strecke.laenge) s -= strecke.laenge;
  return { index: best, s, quer, tx: q.tx, tz: q.tz };
}

/** Ort auf der Strecke als Weltpunkt. */
export function ortVon(strecke: Strecke, anteil: number, quer = 0): Abtastung {
  const ziel = (((anteil % 1) + 1) % 1) * strecke.laenge;
  const p = strecke.proben;
  // Binäre Suche über s.
  let lo = 0;
  let hi = p.length - 1;
  while (lo < hi) {
    const mitte = (lo + hi + 1) >> 1;
    if (p[mitte]!.s <= ziel) lo = mitte;
    else hi = mitte - 1;
  }
  const q = p[lo]!;
  const rest = ziel - q.s;
  return { x: q.x + q.tx * rest - q.tz * quer, z: q.z + q.tz * rest + q.tx * quer, tx: q.tx, tz: q.tz, s: ziel };
}

/**
 * Burghof: Start auf der Marktstraße, eine lange Gerade zum Burgtor, die
 * Haarnadel um den Turm, die Schikane durchs Dorf und zurück. Eine Runde
 * misst gut 500 Einheiten, bei Höchstfahrt rund 25 Sekunden.
 */
export const BURGHOF: Streckenplan = {
  kennung: 'burghof',
  name: 'Burghof-Ring',
  punkte: [
    { x: 0, z: 0 },
    { x: 45, z: 2 },
    { x: 85, z: -6 },
    { x: 112, z: -30 },
    { x: 116, z: -62 },
    { x: 96, z: -88 },
    { x: 64, z: -92 },
    { x: 44, z: -72 },
    { x: 22, z: -62 },
    { x: 2, z: -78 },
    { x: -22, z: -100 },
    { x: -56, z: -96 },
    { x: -78, z: -70 },
    { x: -76, z: -36 },
    { x: -52, z: -8 },
    { x: -26, z: 0 },
  ],
  breite: 13,
  runden: 3,
  turbos: [
    { anteil: 0.08, quer: 0 },
    { anteil: 0.5, quer: -2.5 },
    { anteil: 0.86, quer: 2.5 },
  ],
  wuerfel: [0.2, 0.62],
  schanzen: [{ anteil: 0.34, quer: 0 }],
};
