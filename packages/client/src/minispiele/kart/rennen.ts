/**
 * Ein Rennen in der Probe: Karts, Item-Würfel, Startampel, Zielankunft.
 *
 * Läuft komplett auf dem Gerät (erster Schnitt, ohne Netz). Die Bühne ruft
 * `rennenSchritt` mit festem Takt; alles hier ist reine Logik ohne three,
 * damit Startampel, Würfel und Zusammenstöße geprüft werden können.
 */

import { type Eingabe, type Kart, botEingabe, reihenfolge, schritt, startKart } from './physik';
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
  { name: 'Kalle', farbe: '#d9342b', linie: -2, motor: 0.955 },
  { name: 'Fiete', farbe: '#2f6fd0', linie: 1.6, motor: 0.97 },
  { name: 'Ida', farbe: '#8e44c9', linie: -0.4, motor: 0.985 },
];

/** Ein neues Rennen: der Spieler startet hinten (Platz 4), damit man sich nach vorn fahren muss. */
export function neuesRennen(strecke: Strecke, name = 'Du', farbe = '#3d9a4a', autopilot = false): Rennen {
  const fahrer: Fahrer[] = BOTS.map((b, i) => ({
    name: b.name,
    farbe: b.farbe,
    bot: true,
    linie: b.linie,
    kart: startKart(strecke, i, b.motor),
    item: null,
    itemUhr: 0,
  }));
  fahrer.push({ name, farbe, bot: autopilot, linie: 0.8, kart: startKart(strecke, BOTS.length), item: null, itemUhr: 0 });
  const wuerfel: Wuerfel[] = [];
  for (const anteil of strecke.plan.wuerfel) {
    for (const quer of [-4.5, -1.5, 1.5, 4.5]) {
      const o = ortVon(strecke, anteil, quer);
      wuerfel.push({ x: o.x, z: o.z, weg: 0 });
    }
  }
  return { strecke, fahrer, wuerfel, zeit: -COUNTDOWN, ich: fahrer.length - 1 };
}

/** Ein Takt. `eingabe` ist die des Spielers; `zuenden` = Item-Knopf in diesem Takt gedrückt. */
export function rennenSchritt(r: Rennen, eingabe: Eingabe, zuenden: boolean, dt: number): void {
  r.zeit += dt;
  const los = r.zeit >= 0;
  const wurf = zufall(Math.floor(r.zeit * 60) + 7);

  r.fahrer.forEach((f, i) => {
    const k = f.kart;
    // Im Ziel rollt man aus und fährt als Bot weiter, damit niemand mitten auf der Strecke stehen bleibt.
    const imZiel = k.ziel !== null;
    if (!los) return;
    const e: Eingabe = f.bot || imZiel ? botEingabe(k, r.strecke, f.linie) : eingabe;
    schritt(k, e, r.strecke, dt, r.zeit);

    // Item zünden.
    const willZuenden = f.bot ? (f.item !== null && (f.itemUhr -= dt) <= 0) : zuenden && i === r.ich;
    if (f.item === 'fisch' && willZuenden) {
      k.boost = Math.max(k.boost, FISCH_SCHUB);
      k.schub = 3;
      f.item = null;
    }
  });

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
