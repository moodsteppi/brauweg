// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/gedraenge.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// 23.12. (Niklas: „bessere Horde, wenn viele Zombies auf engem Raum sind“): Gedränge im Client aus den gezeigten Lagen erkennen.
// Nur fürs Bild – kein Feld im Netzprotokoll, das Verhalten rechnet der Server (gemeinsam/zombies.ts). Nachbarn über ein Raster
// (Zelle 1,3 m, je Zombie die 3×3 Zellen um ihn), nicht jeder gegen jeden.

/** Lage eines Zombies, wie der Client ihn zeigt: Daten-Koordinaten (x Ost, y Nord), Blick atan2(Ost, Nord), Tempo (m/s), Zustand (0…4) */
export interface Lage { id: number; x: number; y: number; blick: number; tempo: number; zustand: number }

/** Gedränge um einen Zombie */
export interface Gedraenge {
  /** 0…1: wie dicht jemand genau vor ihm steht (1 = Brust an Rücken, 0 = niemand im Kegel ±55° bis 1,05 m) */
  vorn: number;
  /** Nachbarn im Umkreis von 1,3 m */
  dichte: number;
  /** −1…1: Druck von der Seite (positiv = Nachbarn rechts, er weicht nach links aus) */
  seite: number;
  /** hängt fest: will vorwärts (sucht, jagt, greift an), kommt kaum voran und vor ihm steht niemand – Tür, Wand, Barrikade oder das Opfer */
  fest: boolean;
}

/** Zellgröße = größter Suchradius, damit die 3×3 Zellen um einen Zombie alle Nachbarn enthalten */
export const ZELLE = 1.3;
const VORN_R = 1.05, VORN_NAH = 0.38, KEGEL = Math.cos((55 * Math.PI) / 180), DICHT_R = 1.3, FEST_TEMPO = 0.3;
const TOT = 4;

// Raster als Streutabelle mit verketteter Liste (Kopf je Fach, Nachfolger je Zombie): feste Größe, keine Arrays je Zelle.
// Zwei Zellen im selben Fach liefern nur zusätzliche Kandidaten, die der Abstand aussortiert.
const FAECHER = 4096;
const kopf = new Int32Array(FAECHER);
let naechster = new Int32Array(256);
const fach = (i: number, j: number) => (Math.imul(i, 73856093) ^ Math.imul(j, 19349663)) & (FAECHER - 1);
let lauf = 0;
type Eintrag = Gedraenge & { lauf: number };

/** Gedränge für alle lebenden Zombies (Tote liegen und zählen nicht als Vordermann). `aus` und seine Einträge werden wiederverwendet. */
export function gedraengeRechnen(lagen: readonly Lage[], aus = new Map<number, Gedraenge>()): Map<number, Gedraenge> {
  lauf++;
  kopf.fill(-1); if (naechster.length < lagen.length) naechster = new Int32Array(lagen.length * 2);
  for (let k = 0; k < lagen.length; k++) {
    const l = lagen[k]!; if (l.zustand === TOT) continue;
    const f = fach(Math.floor(l.x / ZELLE), Math.floor(l.y / ZELLE));
    naechster[k] = kopf[f]!; kopf[f] = k;
  }
  const R2 = DICHT_R * DICHT_R;
  for (const l of lagen) {
    if (l.zustand === TOT) continue;
    const fx = Math.sin(l.blick), fy = Math.cos(l.blick), ci = Math.floor(l.x / ZELLE), cj = Math.floor(l.y / ZELLE);
    let vorn = 0, dichte = 0, seite = 0;
    for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) {
      for (let k = kopf[fach(i, j)]!; k >= 0; k = naechster[k]!) {
        const o = lagen[k]!;
        const dx = o.x - l.x, dy = o.y - l.y, d2 = dx * dx + dy * dy;
        if (d2 > R2 || o.id === l.id || d2 < 1e-8) continue;
        // gleiches Fach, andere Zelle: nur die eigene Zelle zählt (sonst doppelt)
        if (Math.floor(o.x / ZELLE) !== i || Math.floor(o.y / ZELLE) !== j) continue;
        const d = Math.sqrt(d2);
        dichte++;
        const vor = (dx * fx + dy * fy) / d, quer = (dx * fy - dy * fx) / d; // quer > 0: Nachbar rechts
        if (d < VORN_R && vor > KEGEL) vorn = Math.max(vorn, Math.min(1, (VORN_R - d) / (VORN_R - VORN_NAH)) * Math.min(1, ((vor - KEGEL) / (1 - KEGEL)) * 1.6));
        seite += quer * (1 - d / DICHT_R);
      }
    }
    const will = l.zustand >= 1 && l.zustand <= 3;
    let e = aus.get(l.id) as Eintrag | undefined;
    if (!e) { e = { vorn: 0, dichte: 0, seite: 0, fest: false, lauf }; aus.set(l.id, e); }
    e.lauf = lauf; e.vorn = vorn; e.dichte = dichte; e.seite = Math.max(-1, Math.min(1, seite));
    e.fest = will && l.tempo < FEST_TEMPO && vorn < 0.15 && (l.zustand >= 2 || dichte >= 2);
  }
  for (const [id, e] of aus) if ((e as Eintrag).lauf !== lauf) aus.delete(id);
  return aus;
}

/** Fester Zufall je Zombie und Merkmal (0…1), damit Nachbarn sich unterscheiden, aber jeder in jedem Bild gleich bleibt */
export function streuung(id: number, merkmal: number): number {
  let h = Math.imul(id ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(merkmal + 1, 0xc2b2ae35);
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

/** Wie oft ein Zombie bewegt wird: 1 = jedes Bild, 2 = jedes zweite, 3 = jedes dritte. Nah und im Blick immer jedes Bild. */
export function bewegTakt(abstand: number, imBlick: boolean): 1 | 2 | 3 {
  if (abstand < 22) return imBlick ? 1 : abstand < 8 ? 1 : 2; // direkt hinter der Kamera: Schatten und Arme ragen ins Bild
  if (!imBlick) return 3;
  return abstand < 45 ? 2 : 3;
}
