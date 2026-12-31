// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/gemeinsam/hordenlage.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// 23.12. (Niklas: „besseres Hordenverhalten bei Zombies, wenn es viele in einem Space gibt“): Lage der Horde um ein Opfer und
// Stau-Wegsuche. Nur Hilfen für zombies.ts (Horde) – greift erst, wenn viele auf engem Raum sind; einzelne Zombies und kleine Gruppen
// bis 5 laufen wie bisher. Kein Zufall (gleiche Zufallsfolge = gleicher Ablauf), nichts je Zombie über alle Zombies: alles aus dem
// 2-m-Raster der Horde.
import type { Grundrisse } from './kollision.js';

/** Hordenverhalten ab so vielen anderen lebenden Zombies im Umkreis HORDE_R (5 → Gruppe ab 6) */
export const HORDE_AB = 5, HORDE_R = 2;
/** Ring um das Opfer: innen greifen sie an (Radius RING_INNEN, Plätze im Abstand RING_ABSTAND), dahinter warten sie (RING_AUSSEN) */
export const RING_INNEN = 1.1, RING_ABSTAND = 0.66, RING_AUSSEN = 1.75;
/** so weit um das Opfer zählt die Lage (Belegung der Sektoren) */
export const LAGE_R = 7, SEKTOREN = 12;
/** Stau: so lange (s) weniger als STAU_WEG m vorangekommen */
export const STAU_ZEIT = 1.5, STAU_WEG = 0.5;
/** Eingang voll: ab so vielen Zombies vor dem Eingang (Umkreis TUER_R) zählt jeder weitere als TUER_STAU m Umweg */
export const TUER_VOLL = 2, TUER_R = 2.2, TUER_STAU = 2.5;
/** Mitreißen: Umkreis, Verzögerung (s, je Zombie aus der Nummer gestreut), wie lange der Ruf gilt, Sperre gegen Ketten */
export const MITREISS_WEITE = 4, MITREISS_VERZUG = 0.3, MITREISS_STREU = 0.4, MITREISS_DAUER = 1.5, MITREISS_SPERRE = 6;

/** 23.12. Festgelaufen (suchend oder dösend, einzeln): so lange (s) weniger als FEST_WEG m vorangekommen, obwohl das Ziel noch weg ist */
export const FEST_ZEIT = 3, FEST_WEG = 1;
/** Horden versetzen nur Zombies, die kein Spieler sehen kann: näher als VERSETZ_NAH nie, bis VERSETZ_SICHT nur ohne freie Sicht */
export const VERSETZ_NAH = 60, VERSETZ_SICHT = 140;
/** so lange (s) liegt ein toter Zombie, bevor er woanders wiederkommt */
export const LIEGEZEIT = 20;
/** 23.12.: weiter (m) kommt kein Zombie zwischen zwei Ständen im Abstand von `takte` Server-Takten – darüber ist er versetzt worden, und der
 *  Client setzt ihn hart, statt ihn gleiten zu lassen. 30 m/s (108 km/h) liegt über jedem Rennen (Ansturm 7,5, Läufer im Sprint 8,6 m/s) und
 *  über der Fahrt eines Autos, das ihn schiebt; die 3 m fangen Rückstoß und Explosion innerhalb eines Takts */
export const sprungAb = (takte: number) => 3 + Math.max(1, takte);

export interface Koerper { id: number; x: number; y: number; z: number; vx: number; vy: number; zustand: number }

/** Lage um ein Opfer in einem Takt */
export class RingLage {
  zeit = -1;
  /** Winkel (0 = Nord, im Uhrzeigersinn) der Zombies im inneren Ring, sortiert, mit Nummer */
  innen: { w: number; id: number }[] = [];
  /** Zombies je Sektor im Umkreis LAGE_R */
  sektor = new Float32Array(SEKTOREN);
  /** gewählte Anlaufsektoren der letzten Zeit (klingt ab) – damit nicht alle denselben leeren Sektor nehmen */
  vorgemerkt = new Float32Array(SEKTOREN);
  vorZeit = 0;
  /** Zombies im Umkreis LAGE_R */
  nah = 0;
}

export const sektorVon = (w: number) => ((Math.floor(((w / (Math.PI * 2)) % 1 + 1) * SEKTOREN) % SEKTOREN) + SEKTOREN) % SEKTOREN;
export const winkelDiff = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

/** Lage neu zählen: alle lebenden Körper aus dem Raster um (bx, by) */
export function lageZaehlen(l: RingLage, bx: number, by: number, bz: number, um: Iterable<Koerper>, tot: number, zeit: number) {
  l.zeit = zeit; l.innen.length = 0; l.sektor.fill(0); l.nah = 0;
  if (zeit - l.vorZeit > 0.5) { const k = Math.pow(0.5, (zeit - l.vorZeit) / 1.0); for (let i = 0; i < SEKTOREN; i++) l.vorgemerkt[i] *= k; l.vorZeit = zeit; }
  for (const z of um) {
    if (z.zustand === tot || Math.abs(z.z - bz) > 1.5) continue;
    const dx = z.x - bx, dy = z.y - by, d = Math.hypot(dx, dy);
    if (d > LAGE_R) continue;
    const w = Math.atan2(dx, dy);
    l.nah++; l.sektor[sektorVon(w)]++;
    if (d < (RING_INNEN + RING_AUSSEN) / 2) l.innen.push({ w, id: z.id });
  }
  l.innen.sort((a, b) => a.w - b.w);
}

/** Freie Winkel im inneren Ring, nächster zu w0 zuerst (höchstens 4). Lücke = zu beiden Nachbarn mindestens ein Platzwinkel. */
export function freiePlaetze(l: RingLage, w0: number, ich: number): number[] {
  const halb = 2 * Math.asin(Math.min(1, RING_ABSTAND / 2 / RING_INNEN)) /* Winkel eines Platzes: Abstand zum Nachbarn */, andere = l.innen.filter((q) => q.id !== ich);
  if (!andere.length) return [w0];
  const kand: number[] = [];
  for (let i = 0; i < andere.length; i++) {
    const a = andere[i]!.w, b = i + 1 < andere.length ? andere[i + 1]!.w : andere[0]!.w + Math.PI * 2;
    if (b - a < 2 * halb - 1e-6) continue;
    // in der Lücke [a + halb, b - halb] den Punkt, der w0 am nächsten liegt
    const lo = a + halb, hi = b - halb;
    let w = lo + ((((winkelDiff(w0, lo) + Math.PI * 2) % (Math.PI * 2))));
    if (w > hi) w = Math.abs(winkelDiff(w0, lo)) < Math.abs(winkelDiff(w0, hi)) ? lo : hi;
    kand.push(w);
  }
  return kand.sort((p, q) => Math.abs(winkelDiff(p, w0)) - Math.abs(winkelDiff(q, w0))).slice(0, 4);
}

/** Anlaufwinkel: der wenig belegte Sektor nahe der eigenen Richtung (Belegung + Vormerkung + 0,6 je Sektor Umweg); merkt ihn vor */
export function anlaufWinkel(l: RingLage, w0: number): number[] {
  const s0 = sektorVon(w0), aus: { w: number; k: number }[] = [];
  for (let k = -3; k <= 3; k++) {
    const s = (s0 + k + SEKTOREN) % SEKTOREN;
    aus.push({ w: w0 + (k * Math.PI * 2) / SEKTOREN, k: l.sektor[s]! + l.vorgemerkt[s]! + Math.abs(k) * 0.6 });
  }
  aus.sort((a, b) => a.k - b.k);
  return aus.map((a) => a.w);
}
export function vormerken(l: RingLage, w: number) { l.vorgemerkt[sektorVon(w)]++; }

/** Stau-Wegsuche: A* auf einem 0,5-m-Raster um Start und Ziel (3 m Rand, höchstens 40 × 40 Zellen). Wände und Kästen über Kniehöhe
 *  (Möbel, Trennwände, geschlossene Barrikaden) sind gesperrt, Zellen mit anderen Zombies kosten extra (belegt: Zellindex → Kosten).
 *  Rückgabe: der am weitesten entfernte Wegpunkt (höchstens 6 m), den der Zombie in Kniehöhe frei sieht – oder null. */
export function stauWeg(welt: Grundrisse, sx: number, sy: number, fuss: number, tx: number, ty: number,
  belegen: (x0: number, y0: number, g: number, w: number, h: number, kosten: Float32Array) => void): [number, number] | null {
  const G = 0.5, R = 3, x0 = Math.min(sx, tx) - R, y0 = Math.min(sy, ty) - R;
  const w = Math.ceil((Math.max(sx, tx) + R - x0) / G), h = Math.ceil((Math.max(sy, ty) + R - y0) / G);
  if (w > 40 || h > 40) return null;
  const n = w * h, bel = welt.belegung(x0, y0, G, w, h, 0.42);
  // Kästen (Möbel, Trennwände, Barrikaden) über Kniehöhe: belegung zählt nur Hauswände
  const k = welt.kanten, r = 0.42, tmp = new Set<number>();
  for (const e of welt.kantenIm(x0 - r, y0 - r, x0 + w * G + r, y0 + h * G + r, tmp)) {
    const g = welt.kanteGeb[e]!; if (g < welt.gebaeude) continue;
    const th = welt.tuerHaus[e]!; if (th >= 0 && welt.sperre[th] === -2) continue;
    if (welt.oben[g]! < fuss + 0.6 || welt.boden[g]! > fuss + 1.8) continue;
    const x1 = k[e * 4]!, y1 = k[e * 4 + 1]!, dx = k[e * 4 + 2]! - x1, dy = k[e * 4 + 3]! - y1, l2 = dx * dx + dy * dy;
    const i0 = Math.max(0, Math.floor((Math.min(x1, x1 + dx) - r - x0) / G)), i1 = Math.min(w - 1, Math.floor((Math.max(x1, x1 + dx) + r - x0) / G));
    const j0 = Math.max(0, Math.floor((Math.min(y1, y1 + dy) - r - y0) / G)), j1 = Math.min(h - 1, Math.floor((Math.max(y1, y1 + dy) + r - y0) / G));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const c = j * w + i; if (bel[c]) continue;
      const px = x0 + (i + 0.5) * G - x1, py = y0 + (j + 0.5) * G - y1, t = l2 > 1e-9 ? Math.max(0, Math.min(1, (px * dx + py * dy) / l2)) : 0;
      if ((px - dx * t) ** 2 + (py - dy * t) ** 2 < r * r) bel[c] = 1;
    }
  }
  const zelle = (x: number, y: number) => Math.min(h - 1, Math.max(0, Math.floor((y - y0) / G))) * w + Math.min(w - 1, Math.max(0, Math.floor((x - x0) / G)));
  const s = zelle(sx, sy), ziel = zelle(tx, ty);
  bel[s] = 0; bel[ziel] = 0;
  const kosten = new Float32Array(n); belegen(x0, y0, G, w, h, kosten); kosten[s] = 0;
  const g = new Float32Array(n).fill(Infinity), von = new Int32Array(n).fill(-1), f = new Float32Array(n), zu = new Uint8Array(n), heap: number[] = [];
  const zi = ziel % w, zj = (ziel - zi) / w;
  const rein = (c: number) => {
    f[c] = g[c]! + Math.hypot((c % w) - zi, Math.floor(c / w) - zj); heap.push(c);
    for (let i = heap.length - 1; i > 0;) { const p = (i - 1) >> 1; if (f[heap[p]!]! <= f[heap[i]!]!) break; [heap[p], heap[i]] = [heap[i]!, heap[p]!]; i = p; }
  };
  const raus = () => {
    const top = heap[0]!, last = heap.pop()!;
    if (heap.length) { heap[0] = last; for (let i = 0; ;) { const l = 2 * i + 1, rr = l + 1; let m = i; if (l < heap.length && f[heap[l]!]! < f[heap[m]!]!) m = l; if (rr < heap.length && f[heap[rr]!]! < f[heap[m]!]!) m = rr; if (m === i) break; [heap[m], heap[i]] = [heap[i]!, heap[m]!]; i = m; } }
    return top;
  };
  g[s] = 0; rein(s);
  while (heap.length) {
    const c = raus(); if (c === ziel) break; if (zu[c]) continue; zu[c] = 1;
    const ci = c % w, cj = (c - ci) / w;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const ni = ci + di, nj = cj + dj; if (ni < 0 || nj < 0 || ni >= w || nj >= h) continue;
      const nc = nj * w + ni; if (bel[nc] || zu[nc]) continue;
      if (di && dj && (bel[cj * w + ni] || bel[nj * w + ci])) continue;
      const ng = g[c]! + (di && dj ? 1.414 : 1) + kosten[nc]!;
      if (ng < g[nc]!) { g[nc] = ng; von[nc] = c; rein(nc); }
    }
  }
  if (von[ziel]! < 0) return null;
  const weg: number[] = []; for (let c = ziel; c >= 0 && c !== s; c = von[c]!) weg.push(c);
  weg.reverse();
  const knie = fuss + 0.45, mx = (c: number) => x0 + ((c % w) + 0.5) * G, my = (c: number) => y0 + (Math.floor(c / w) + 0.5) * G;
  let ende = weg.length - 1; while (ende > 0 && Math.hypot(mx(weg[ende]!) - sx, my(weg[ende]!) - sy) > 6) ende--;
  for (let q = ende; q >= 0; q--) { const px = mx(weg[q]!), py = my(weg[q]!); if (welt.strahl(sx, sy, px, py, knie) >= 1) return [px, py]; }
  return weg.length ? [mx(weg[0]!), my(weg[0]!)] : null;
}
