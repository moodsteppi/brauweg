/**
 * Unter dem Haus: vier Tunnelnetze, in denen man wirklich läuft, doppelt so schnell wie oben.
 *
 * Hinunter und hinauf geht es nur durch die Löcher. Dicht neben jedem Glas ist eines (GLASLOECHER in arena.ts): Wer frei wird, verschwindet darin, sonst
 * wartete das Alien daneben und finge ihn gleich wieder. Nicht jedes hängt mit jedem zusammen: Jedes Netz verbindet drei oder vier, in einer
 * Reihe oder um eine Kreuzung, und wer unten ist, sucht sich aus, wo er wieder herauskommt. Die Netze berühren einander nie. Unten sieht
 * und greift einen niemand; horcht das Alien aber, spürt es jeden dort unten, auch wer stillhält (horchen.ts).
 */
import type { Punkt } from './typen.js';
import { TUNNELWERTE } from './werte.js';

/** So tief unter dem Boden stehen die Füße. Darüber ist noch Platz für den Kopf und eine Decke aus Erde. */
export const TIEFE = 2.2;

interface Tunnelnetz {
  loecher: readonly Punkt[];
  /** Biegungen und Kreuzungen ohne Ausstieg. */
  dazwischen: readonly Punkt[];
  /** Was verbunden ist: Stellen in `loecher`, dahinter gezählt `dazwischen`. */
  strecken: readonly (readonly [number, number])[];
}
export const TUNNELNETZE: readonly Tunnelnetz[] = [
  // Vier in einer Reihe: aus der Kammer im kleinen Haus ins Schlafzimmer, dort an drei Stellen, die mittlere am Glas.
  { loecher: [{ x: 6.2, z: 35.8 }, { x: 13.6, z: 17.4 }, { x: 20.5, z: 14.05 }, { x: 25.2, z: 11.6 }], dazwischen: [{ x: 8.0, z: 27.6 }], strecken: [[0, 4], [4, 1], [1, 2], [2, 3]] },
  // Noch eine Reihe: aus der Stube des kleinen Hauses in die Küche, dort am Glas vorbei und bis ans andere Ende.
  { loecher: [{ x: 19.6, z: 42.0 }, { x: 43.4, z: 43.4 }, { x: 52.5, z: 37.35 }, { x: 61.8, z: 40.6 }], dazwischen: [{ x: 31.0, z: 41.4 }], strecken: [[0, 4], [4, 1], [1, 2], [2, 3]] },
  // Die große Kreuzung unter der Mitte: in jedes Zimmer eines, im Wohnzimmer am Glas.
  { loecher: [{ x: 28.36, z: 33.06 }, { x: 37.4, z: 20.6 }, { x: 45.6, z: 28.4 }, { x: 20.4, z: 20.6 }], dazwischen: [{ x: 35.0, z: 24.8 }, { x: 27.6, z: 23.4 }], strecken: [[0, 4], [1, 4], [2, 4], [3, 5], [5, 4]] },
  // Eine Gabelung im Osten: zwei Löcher in der Werkstatt, eines davon am Glas, und eines in der Küche.
  { loecher: [{ x: 62.0, z: 18.6 }, { x: 47.93, z: 11.68 }, { x: 54.4, z: 28.9 }], dazwischen: [{ x: 55.0, z: 19.6 }], strecken: [[0, 3], [1, 3], [2, 3]] },
];
/** Alle Löcher der Reihe nach; so sind auch die ersten Einträge in DURCHGAENGE gezählt. */
export const LOECHER: readonly (Punkt & { netz: number })[] = TUNNELNETZE.flatMap((n, netz) => n.loecher.map((l) => ({ ...l, netz })));
export interface Tunnel { netz: number; a: Punkt; b: Punkt }
export const TUNNEL: readonly Tunnel[] = TUNNELNETZE.flatMap((n, netz) => {
  const alle = [...n.loecher, ...n.dazwischen];
  return n.strecken.map(([a, b]) => ({ netz, a: alle[a]!, b: alle[b]! }));
});

/** Der nächste Punkt auf der Mittellinie eines Tunnels. */
function aufLinie({ a, b }: Tunnel, x: number, z: number): Punkt {
  const dx = b.x - a.x, dz = b.z - a.z, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)));
  return { x: a.x + dx * t, z: a.z + dz * t };
}
/** Der Tunnel, in dem diese Stelle liegt oder dem sie am nächsten ist, und wie weit sie neben seiner Mitte liegt. */
export function tunnelBei(x: number, z: number): { tunnel: Tunnel; mitte: Punkt; daneben: number } {
  let bester: { tunnel: Tunnel; mitte: Punkt; daneben: number } | null = null;
  for (const tunnel of TUNNEL) {
    const mitte = aufLinie(tunnel, x, z), daneben = Math.hypot(x - mitte.x, z - mitte.z);
    if (!bester || daneben < bester.daneben) bester = { tunnel, mitte, daneben };
  }
  return bester!;
}
/** Passt hier jemand hin? */
export const imTunnel = (x: number, z: number): boolean => tunnelBei(x, z).daneben <= TUNNELWERTE.halb + 1e-6;
/** Hält jemanden zwischen den Erdwänden: die Stelle selbst oder die nächste, an der noch Platz ist. */
export function zwischenErde(x: number, z: number): Punkt {
  const { mitte, daneben } = tunnelBei(x, z);
  if (daneben <= TUNNELWERTE.halb) return { x, z };
  const t = TUNNELWERTE.halb / daneben;
  return { x: mitte.x + (x - mitte.x) * t, z: mitte.z + (z - mitte.z) * t };
}
/** Unter dem Boden? Dort gelten eigene Regeln: Laufen, Sehen, Horchen und Schlagen fragen alle hier. */
export const untenDrin = (y: number): boolean => y < -0.5;
