/**
 * Ein Rennen in der Probe: Karts, Item-Würfel, Startampel, Zielankunft.
 *
 * Läuft komplett auf dem Gerät (erster Schnitt, ohne Netz). Die Bühne ruft
 * `rennenSchritt` mit festem Takt; alles hier ist reine Logik ohne three,
 * damit Startampel, Würfel und Zusammenstöße geprüft werden können.
 *
 * Seit dem zweiten Schnitt (06.12.2026) dazu:
 * - **Raketenstart:** Wer den Drift-Knopf in der letzten Ampelsekunde drückt, schießt los. Wer zu früh drückt, würgt ab.
 * - **Windschatten:** Wer dicht hinter einem anderen fährt, lädt einen kleinen Schub.
 */

import { type Eingabe, type Kart, botEingabe, reihenfolge, schritt, startKart, winkelDiff } from './physik';
import { type Strecke, ortVon } from './strecke';

/** Was ein Fahrer im Fach haben kann. Erste Fassung: nur die Fischrakete (Schub). */
export type Item = 'fisch';

export interface Fahrer {
  name: string;
  farbe: string;
  bot: boolean;
  /** Eigene Linie neben der Mitte (Bots). */
  linie: number;
  kart: Kart;
  item: Item | null;
  /** Bots zünden ihr Item nach dieser Wartezeit. */
  itemUhr: number;
  /** Wann in der Ampelphase der Drift-Knopf zuerst gedrückt wurde (Rennzeit, negativ), sonst null. */
  startDruck: number | null;
  /** Restzeit, in der das Kart nach einem Frühstart stottert und nicht anfährt. */
  stotter: number;
  /** Geladener Windschatten in Sekunden. */
  windschatten: number;
  /** Ein kurzes Wort für die Anzeige („Raketenstart!") und wie lange es noch steht. */
  ansage: string;
  ansageUhr: number;
}

export interface Wuerfel {
  x: number;
  z: number;
  /** Sekunden, bis der Würfel nach dem Einsammeln wieder da ist. */
  weg: number;
}

export interface Rennen {
  strecke: Strecke;
  fahrer: Fahrer[];
  wuerfel: Wuerfel[];
  /** Sekunden seit dem Ampelstart; vor dem Start negativ (Countdown). */
  zeit: number;
  /** Das eigene Kart. */
  ich: number;
}

export const COUNTDOWN = 3;
const FISCH_SCHUB = 1.3;
const WUERFEL_PAUSE = 3;
/** Raketenstart: Drücken in diesem Fenster vor dem Start (Sekunden Rennzeit). Früher = abgewürgt. */
export const START_FENSTER: readonly [number, number] = [-0.8, -0.05];
const START_SCHUB = 1.1;
const STOTTERN = 0.9;
/** Windschatten: so weit hinter einem anderen, so schmal der Kegel, so lange bis zum Schub. */
const WIND_WEIT = 11;
const WIND_KEGEL = 0.22;
const WIND_VOLL = 1.3;

/** Fester Zufall für die Probe — dieselbe Aufstellung bei jedem Öffnen. */
function zufall(saat: number): () => number {
  let a = saat >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const BOTS = [
  { name: 'Kalle', farbe: '#d9342b', linie: -2, motor: 0.955, start: -0.4 },
  { name: 'Fiete', farbe: '#2f6fd0', linie: 1.6, motor: 0.97, start: null },
  { name: 'Ida', farbe: '#8e44c9', linie: -0.4, motor: 0.985, start: -0.3 },
];

function neuerFahrer(name: string, farbe: string, bot: boolean, linie: number, kart: Kart): Fahrer {
  return { name, farbe, bot, linie, kart, item: null, itemUhr: 0, startDruck: null, stotter: 0, windschatten: 0, ansage: '', ansageUhr: 0 };
}

/** Ein neues Rennen: der Spieler startet hinten (Platz 4), damit man sich nach vorn fahren muss. */
export function neuesRennen(strecke: Strecke, name = 'Du', farbe = '#3d9a4a', autopilot = false): Rennen {
  const fahrer: Fahrer[] = BOTS.map((b, i) => {
    const f = neuerFahrer(b.name, b.farbe, true, b.linie, startKart(strecke, i, b.motor));
    // Bots starten verschieden gut — ein fester Plan, damit die Probe bei jedem Öffnen gleich läuft.
    f.startDruck = b.start;
    return f;
  });
  const ich = neuerFahrer(name, farbe, autopilot, 0.8, startKart(strecke, BOTS.length));
  if (autopilot) ich.startDruck = -0.3;
  fahrer.push(ich);
  const wuerfel: Wuerfel[] = [];
  for (const anteil of strecke.plan.wuerfel) {
    for (const quer of [-4.5, -1.5, 1.5, 4.5]) {
      const o = ortVon(strecke, anteil, quer);
      wuerfel.push({ x: o.x, z: o.z, weg: 0 });
    }
  }
  return { strecke, fahrer, wuerfel, zeit: -COUNTDOWN, ich: fahrer.length - 1 };
}

function ansagen(f: Fahrer, text: string): void {
  f.ansage = text;
  f.ansageUhr = 1.4;
}

/** Ein Takt. `eingabe` ist die des Spielers; `zuenden` = Item-Knopf in diesem Takt gedrückt. */
export function rennenSchritt(r: Rennen, eingabe: Eingabe, zuenden: boolean, dt: number): void {
  const vorher = r.zeit;
  r.zeit += dt;
  const los = r.zeit >= 0;
  const wurf = zufall(Math.floor(r.zeit * 60) + 7);
  const ich = r.fahrer[r.ich]!;

  if (!los) {
    // Ampelphase: Nur das erste Drücken zählt, Bots haben ihren Zeitpunkt schon.
    if (!ich.bot && eingabe.drift && ich.startDruck === null) ich.startDruck = r.zeit;
    // Der Knopf zählt für den Drift erst nach dem Start — sonst hüpft das Kart schon an der Ampel.
    ich.kart.driftVorher = eingabe.drift;
    return;
  }
  if (vorher < 0) {
    // Der Startschuss: Raketenstart oder Abwürgen.
    for (const f of r.fahrer) {
      const d = f.startDruck;
      if (d === null) continue;
      if (d >= START_FENSTER[0] && d <= START_FENSTER[1]) {
        f.kart.boost = START_SCHUB;
        f.kart.schub = 2;
        ansagen(f, 'Raketenstart!');
      } else if (d < START_FENSTER[0]) {
        f.stotter = STOTTERN;
        ansagen(f, 'Zu früh!');
      }
    }
  }

  r.fahrer.forEach((f, i) => {
    const k = f.kart;
    if (f.ansageUhr > 0) f.ansageUhr = Math.max(0, f.ansageUhr - dt);
    if (f.stotter > 0) {
      f.stotter = Math.max(0, f.stotter - dt);
      k.tempo = 0;
      return;
    }
    // Im Ziel rollt man aus und fährt als Bot weiter, damit niemand mitten auf der Strecke stehen bleibt.
    const imZiel = k.ziel !== null;
    const e: Eingabe = f.bot || imZiel ? botEingabe(k, r.strecke, f.linie) : eingabe;
    const luftVorher = k.y > 0 && k.trickBonus;
    schritt(k, e, r.strecke, dt, r.zeit);
    if (luftVorher && k.y <= 0) ansagen(f, 'Trick!');

    // Item zünden.
    const willZuenden = f.bot ? f.item !== null && (f.itemUhr -= dt) <= 0 : zuenden && i === r.ich;
    if (f.item === 'fisch' && willZuenden) {
      k.boost = Math.max(k.boost, FISCH_SCHUB);
      k.schub = 3;
      f.item = null;
    }
  });

  // Windschatten: Wer im schmalen Kegel hinter einem anderen fährt, lädt; voll geladen gibt es Schub.
  for (const f of r.fahrer) {
    const k = f.kart;
    let drin = false;
    if (k.tempo > MIN_WIND_TEMPO && k.boost <= 0 && k.y <= 0) {
      for (const o of r.fahrer) {
        if (o === f) continue;
        const dx = o.kart.x - k.x;
        const dz = o.kart.z - k.z;
        const d = Math.hypot(dx, dz);
        if (d < 2.5 || d > WIND_WEIT) continue;
        if (Math.abs(winkelDiff(Math.atan2(dz, dx), k.fahrt)) < WIND_KEGEL) {
          drin = true;
          break;
        }
      }
    }
    f.windschatten = drin ? f.windschatten + dt : Math.max(0, f.windschatten - dt * 2);
    if (f.windschatten >= WIND_VOLL) {
      f.windschatten = 0;
      k.boost = Math.max(k.boost, 0.8);
      k.schub = 1;
      ansagen(f, 'Windschatten!');
    }
  }

  // Würfel einsammeln.
  for (const w of r.wuerfel) {
    if (w.weg > 0) {
      w.weg = Math.max(0, w.weg - dt);
      continue;
    }
    for (const f of r.fahrer) {
      const k = f.kart;
      if (k.y > 1.2) continue;
      if ((k.x - w.x) ** 2 + (k.z - w.z) ** 2 < 2.2 ** 2) {
        w.weg = WUERFEL_PAUSE;
        if (f.item === null) {
          f.item = 'fisch';
          f.itemUhr = 0.6 + wurf() * 2.5;
        }
        break;
      }
    }
  }

  // Zusammenstöße: auseinanderschieben, der Schnellere gibt etwas Tempo ab.
  const n = r.fahrer.length;
  for (let a = 0; a < n; a += 1) {
    for (let b = a + 1; b < n; b += 1) {
      const ka = r.fahrer[a]!.kart;
      const kb = r.fahrer[b]!.kart;
      const dx = kb.x - ka.x;
      const dz = kb.z - ka.z;
      const d = Math.hypot(dx, dz);
      const min = 1.7;
      if (d >= min || d === 0 || Math.abs(ka.y - kb.y) > 1) continue;
      const schub = (min - d) / 2;
      ka.x -= (dx / d) * schub;
      ka.z -= (dz / d) * schub;
      kb.x += (dx / d) * schub;
      kb.z += (dz / d) * schub;
      const mittel = (ka.tempo + kb.tempo) / 2;
      ka.tempo = ka.tempo * 0.85 + mittel * 0.15;
      kb.tempo = kb.tempo * 0.85 + mittel * 0.15;
    }
  }
}

/** Unter diesem Tempo gibt es keinen Windschatten (im Stau an der Ampel lädt niemand). */
const MIN_WIND_TEMPO = 18;

/** Platz (1-basiert) jedes Fahrers. */
export function plaetze(r: Rennen): number[] {
  const folge = reihenfolge(r.fahrer.map((f) => f.kart));
  const platz = new Array<number>(folge.length);
  folge.forEach((i, p) => {
    platz[i] = p + 1;
  });
  return platz;
}

/** Ist das Rennen für den Spieler vorbei? */
export function fertig(r: Rennen): boolean {
  return r.fahrer[r.ich]!.kart.ziel !== null;
}
