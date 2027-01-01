/**
 * Wo die Kamera steht, wenn der Mensch in einem Gang steckt, der kaum größer ist als er: im Heckengang, im Spinnentunnel und in dessen Luke zum Heizraum.
 *
 * Sie bleibt darin, wohin man auch schaut. Nach hinten ist Platz, zur Seite nicht: Wer quer schaut, dem rückt sie näher, und was zur Seite fehlt, holt sie sich längs des Gangs. So
 * steht sie immer schräg hinter ihm statt hinter den Ziegeln oder in seinem Kopf. Dreht er weiter herum, wechselt sie auf die andere Seite von ihm.
 *
 * Nur Rechnen, wie kamera.ts. Alles in Bildhöhen.
 */
import { GRUEN, GRUENHOCH } from '@brauweg/schuhkarton-kern/jagd/gruen';
import { HEIZRAUM } from '@brauweg/schuhkarton-kern/jagd/badezimmer';
import { klemme } from '@brauweg/schuhkarton-kern/jagd/arena';
import { TUNNELLUKE, VERBINDUNG } from '@brauweg/schuhkarton-kern/jagd/grund';
import type { Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';
import { KAEMPFER } from './modelle/gangbogen';

/** Ein Gang: seine Mitte, halb so lang und halb so breit, wie er ist. `rund`: Oben schließt ihn ein Bogen (gangbogen.ts). */
export interface Enge { name: string; x: number; z: number; achse: 'x' | 'z'; lang: number; halb: number; hoch: number; rund: boolean }
const enge = (name: string, r: { x: number; z: number; b: number; t: number }, achse: 'x' | 'z', hoch: number, rund: boolean): Enge => ({ name, x: r.x, z: r.z, achse, lang: (achse === 'x' ? r.b : r.t) / 2, halb: (achse === 'x' ? r.t : r.b) / 2, hoch, rund });
const V = VERBINDUNG;
export const ENGEN: readonly Enge[] = [
  ...GRUEN.filter((g) => g.art === 'heckengang').map((g) => enge(`hecke-${g.nr}`, g, g.b > g.t ? 'x' : 'z', GRUENHOCH.heckengang, false)),
  enge('spinnentunnel', { x: (V.x0 + V.x1) / 2, z: (V.z0 + V.z1) / 2, b: V.x1 - V.x0, t: V.z1 - V.z0 }, 'x', V.hoch, true),
  enge('luke', { x: (TUNNELLUKE.von + TUNNELLUKE.bis) / 2, z: (HEIZRAUM.z1 + V.z0) / 2, b: TUNNELLUKE.bis - TUNNELLUKE.von, t: V.z0 - HEIZRAUM.z1 }, 'z', V.hoch, true),
];

/** So weit bleibt sie von Wand und Decke weg. Näher daran ragte eine Ecke des Bildes hindurch, und man sähe hinter die Ziegel. */
export const GANGLUFT = 0.3;
/** Näher kommt sie ihm nicht, solange der Gang lang genug ist: Sonst füllte sein Rücken das Bild. */
export const GANGNAH = 1;
/** Mit den Füßen so hoch über dem Boden ist man nicht mehr im Gang, sondern klettert über die Hecke. Dazwischen gleitet es. */
const DRUEBER = { von: 1.2, bis: 1.6 } as const;
/** Bis so weit vor seinem Ende steht sie ganz wie darin: So lange ist sie selbst noch im Gang, wenn er hinausläuft. */
const GANZ = 0.8;
/** Erst wenn er so weit in die andere Richtung schaut, wechselt sie die Seite: Genau quer sprange sie sonst hin und her. */
const WECHSELT = 0.2;

/** Längs und quer, gemessen von der Mitte des Gangs. */
const innen = (e: Enge, p: { x: number; z: number }): readonly [number, number] => (e.achse === 'x' ? [p.x - e.x, p.z - e.z] : [p.z - e.z, p.x - e.x]);
/** So hoch darf sie dort sein, so weit neben der Mitte. */
export const gangdecke = (e: Enge, quer: number): number => (e.rund ? KAEMPFER + (e.hoch - KAEMPFER - GANGLUFT) * Math.sqrt(Math.max(0, 1 - (quer / (e.halb - GANGLUFT)) ** 2)) : e.hoch - GANGLUFT);

/** Wie sehr jemand in diesem Gang steckt: 1 darin und dicht davor, `rand` Meter vor seinem Ende 0. Es hängt am Ort und nicht an der Zeit, also steht sie auch bei einem Sprint schon richtig, wenn er hineinläuft. */
export function steckt(e: Enge, p: Punkt3, rand: number): number {
  const [l, q] = innen(e, p), davor = Math.max(0, Math.abs(l) - e.lang), daneben = Math.max(0, Math.abs(q) - e.halb);
  if (p.y < 0 || (daneben > 0 && davor === 0)) return 0;
  const t = klemme((rand - Math.hypot(davor, daneben)) / (rand - GANZ), 0, 1) * klemme((DRUEBER.bis - p.y) / (DRUEBER.bis - DRUEBER.von), 0, 1);
  return t * t * (3 - 2 * t);
}
/** Der Gang, in dem er am meisten steckt. An der Ecke zwischen zweien bleibt es beim bisherigen, bis er deutlich im anderen ist. */
export function engeBei(p: Punkt3, rand: number, bisher: Enge | null = null): { enge: Enge; drin: number } | null {
  let beste: { enge: Enge; drin: number } | null = null, guete = 0;
  for (const e of ENGEN) {
    const drin = steckt(e, p, rand); if (drin <= 0) continue;
    const [l, q] = innen(e, p), wert = drin - Math.max(0, Math.abs(l) - e.lang, Math.abs(q) - e.halb) + (e === bisher ? 0.15 : 0);
    if (!beste || wert > guete) { beste = { enge: e, drin }; guete = wert; }
  }
  return beste;
}

/** Wo sie im Gang steht, gemessen von den Augen. `zurueck`: waagerecht von ihm zu ihr (Länge 1). `seite`: auf welcher Seite von ihm sie zuletzt war, längs des Gangs. */
export function gangplatz(e: Enge, auge: Punkt3, zurueck: { x: number; z: number }, neigung: number, weit: number, seite: -1 | 1 | 0): { x: number; y: number; z: number; seite: -1 | 1 } {
  const [l0, q0] = innen(e, auge), [lr, qr] = e.achse === 'x' ? [zurueck.x, zurueck.z] : [zurueck.z, zurueck.x], platz = e.halb - GANGLUFT - (e.rund ? 0.1 : 0), flach = weit * Math.cos(neigung);
  const quer = klemme(q0 + flach * qr, -platz, platz) - q0, hin: -1 | 1 = seite === 0 || Math.abs(lr) > WECHSELT ? (lr < 0 ? -1 : 1) : seite;
  let laengs = hin * Math.max(flach * Math.abs(lr), Math.sqrt(Math.max(0, GANGNAH ** 2 - quer ** 2)));
  // Aus der Luke heraus steht gleich die andere Wand vom Tunnel.
  if (e.name === 'luke') laengs = Math.min(laengs, V.z1 - GANGLUFT - e.z - l0);
  const y = Math.min(auge.y + weit * Math.sin(neigung), gangdecke(e, q0 + quer)) - auge.y;
  return e.achse === 'x' ? { x: laengs, y, z: quer, seite: hin } : { x: quer, y, z: laengs, seite: hin };
}
/** Dieselbe Stelle, aber unter der Decke, solange sie im Gang ist. */
export function unterDecke(e: Enge, ort: Punkt3): Punkt3 {
  const [l, q] = innen(e, ort);
  if (Math.abs(l) > e.lang + GANGLUFT || Math.abs(q) > e.halb || ort.y > e.hoch + 1) return ort;
  const hoch = gangdecke(e, klemme(q, GANGLUFT - e.halb, e.halb - GANGLUFT));
  return ort.y > hoch ? { ...ort, y: hoch } : ort;
}
