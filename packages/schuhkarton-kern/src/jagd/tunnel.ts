/**
 * Unter dem Haus: vier Tunnelnetze, in denen man wirklich läuft, doppelt so schnell wie oben.
 *
 * Hinunter und hinauf geht es nur durch die Löcher. Nicht jedes hängt mit jedem zusammen: Jedes Netz verbindet drei bis fünf, in einer Reihe oder um eine
 * Kreuzung, und wer unten ist, sucht sich aus, wo er wieder herauskommt. Rings um den Schuhkarton liegt an jeder Seite eines, nah an den Wegen hinaus: Wer
 * herauskommt, ist gleich wieder weg und taucht in einem anderen Zimmer auf. Sonst brauchte das Alien nur am Karton zu warten. Zwei Netze enden außerdem
 * unter dem Schuhkarton: Ist das diese Runde der Weg hinaus (karton.ts), kommt man von dort herunter, hinauf nie. Unter dem Flur geht außerdem ein Gang bis an
 * die Außenwand, der dort aufhört: Mit Schaufel und Schlüsseln gräbt man sich hindurch (Ausgang „grabung“). Die Netze berühren einander nie. Unten
 * sieht und greift einen niemand; horcht das Alien aber, spürt es jeden dort unten, auch wer stillhält (horchen.ts).
 */
import type { Punkt } from './typen.js';
import { DURCHGANG, TUNNELWERTE } from './werte.js';

/** So tief unter dem Boden stehen die Füße. Darüber ist noch Platz für den Kopf und eine Decke aus Erde. */
export const TIEFE = 2.2;

export interface Tunnelnetz {
  loecher: readonly Punkt[];
  /** Biegungen und Kreuzungen ohne Ausstieg. */
  dazwischen: readonly Punkt[];
  /** Unter dem Schuhkarton. */
  karton?: readonly Punkt[];
  /** Ein Gang, der aufhört. An seinem letzten Punkt wird gegraben. */
  sackgasse?: readonly Punkt[];
  /** Was verbunden ist: Stellen in `loecher`, dahinter gezählt `dazwischen`, dann `karton`, dann `sackgasse` (netzpunkte). */
  strecken: readonly (readonly [number, number])[];
}
export const TUNNELNETZE: readonly Tunnelnetz[] = [
  // Das Wohnzimmer hängt mit dem Schlafzimmer zusammen: hinter dem Couchtisch und westlich vom Schuhkarton hinunter, dort in der Ecke neben der Spielecke und an zwei weiteren Stellen herauf.
  { loecher: [{ x: 6.2, z: 35.8 }, { x: 1.6, z: 15.9 }, { x: 20.5, z: 14.05 }, { x: 25.2, z: 11.6 }, { x: 18.6, z: 33.2 }], dazwischen: [{ x: 6.4, z: 28.6 }], strecken: [[0, 5], [5, 1], [4, 5], [1, 2], [2, 3]] },
  // Eine Reihe: vom Schuhkarton und südlich davon am Sessel vorbei in die Küche, dort unter dem Esstisch hindurch bis ans andere Ende.
  { loecher: [{ x: 19.6, z: 42.0 }, { x: 43.4, z: 43.4 }, { x: 52.5, z: 37.35 }, { x: 61.8, z: 40.6 }, { x: 25.0, z: 40.6 }], dazwischen: [{ x: 31.0, z: 41.4 }], karton: [{ x: 21.15, z: 37.55 }], strecken: [[0, 4], [4, 5], [5, 1], [1, 2], [2, 3], [6, 0]] },
  // Die große Kreuzung unter der Mitte: vom Schuhkarton, östlich und nördlich davon in jedes andere Zimmer. Vom Loch im Flur geht es weiter bis an die Hauswand neben der Haustür: Diesen Gang
  // kann das Alien nicht ganz versperren, dafür hat er zu viele Löcher, und aus dem Karton kommt man auch hinein.
  { loecher: [{ x: 37.4, z: 20.6 }, { x: 45.6, z: 28.4 }, { x: 20.4, z: 20.6 }, { x: 31.8, z: 33.0 }, { x: 25.0, z: 29.0 }], dazwischen: [{ x: 35.0, z: 24.8 }, { x: 27.6, z: 23.4 }], karton: [{ x: 28.85, z: 37.55 }], sackgasse: [{ x: 42.6, z: 1.2 }], strecken: [[7, 3], [3, 5], [0, 5], [1, 5], [4, 6], [2, 6], [6, 5], [0, 8]] },
  // Eine Gabelung im Osten: zwei Löcher im Flur und eines in der Küche.
  { loecher: [{ x: 62.0, z: 18.6 }, { x: 47.93, z: 11.68 }, { x: 54.4, z: 28.9 }], dazwischen: [{ x: 55.0, z: 19.6 }], strecken: [[0, 3], [1, 3], [2, 3]] },
];
/** Alle Löcher der Reihe nach; so sind auch die ersten Einträge in DURCHGAENGE gezählt. */
export const LOECHER: readonly (Punkt & { netz: number })[] = TUNNELNETZE.flatMap((n, netz) => n.loecher.map((l) => ({ ...l, netz })));
/** Welches Loch im Boden ist näher als `bis` an dieser Stelle? Die Löcher liegen weit auseinander, es ist höchstens eines. */
export function lochBei(x: number, z: number, bis: number = DURCHGANG.loch.rand): (Punkt & { nr: number }) | null {
  const nr = LOECHER.findIndex((l) => Math.abs(l.x - x) < bis && Math.abs(l.z - z) < bis && Math.hypot(l.x - x, l.z - z) < bis);
  return nr < 0 ? null : { x: LOECHER[nr]!.x, z: LOECHER[nr]!.z, nr };
}
/** Hier hört der Gang vor der Erde auf. */
export const GRABSTELLE: Punkt = TUNNELNETZE.flatMap((n) => n.sackgasse?.at(-1) ?? [])[0]!;
/** Hier hinunter geht es nur aus dem Schuhkarton. */
export const KARTONLOECHER: readonly Punkt[] = TUNNELNETZE.flatMap((n) => n.karton ?? []);
/** So sind die Stellen in `strecken` gezählt. */
export const netzpunkte = (n: Tunnelnetz): Punkt[] => [...n.loecher, ...n.dazwischen, ...(n.karton ?? []), ...(n.sackgasse ?? [])];
export interface Tunnel { netz: number; a: Punkt; b: Punkt }
export const TUNNEL: readonly Tunnel[] = TUNNELNETZE.flatMap((n, netz) => {
  const alle = netzpunkte(n);
  return n.strecken.map(([a, b]) => ({ netz, a: alle[a]!, b: alle[b]! }));
});

/** Der nächste Punkt auf der Mittellinie eines Tunnels oder Rohrs. */
export function aufLinie({ a, b }: Pick<Tunnel, 'a' | 'b'>, x: number, z: number): Punkt {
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
/** Unter dem Boden oder in den Rohren (rohre.ts), wo einen das Haus nicht mehr angeht? Dort gelten eigene Regeln: Laufen, Sehen, Horchen und Schlagen fragen alle hier. */
export const untenDrin = (y: number): boolean => y < -0.5;
