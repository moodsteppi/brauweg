// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/gemeinsam/runde.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Ablauf einer Runde: Tag 1 → Nacht 1 → Tag 2 → Nacht 2 → Evakuierung.
// Die Seuche schluckt ab Tag 2 Viertel für Viertel (8 × 8 Zellen à 250 m), Ausgänge öffnen zu festen Zeiten.
// Läuft gleich auf Server und Client (der Client bekommt nur die Zeit und rechnet den Rest selbst).
import { SPIELGEBIET } from './welt.js';

export interface Phase { name: string; dauer: number; uhrVon: number; uhrBis: number; nacht: boolean }
export const PHASEN: Phase[] = [
  { name: 'Tag 1', dauer: 360, uhrVon: 8, uhrBis: 20, nacht: false },
  { name: 'Nacht 1', dauer: 240, uhrVon: 20, uhrBis: 30, nacht: true },
  { name: 'Tag 2', dauer: 360, uhrVon: 6, uhrBis: 20, nacht: false },
  { name: 'Nacht 2', dauer: 240, uhrVon: 20, uhrBis: 29, nacht: true },
  { name: 'Evakuierung', dauer: 240, uhrVon: 5, uhrBis: 9, nacht: false },
];

export interface Ausgang { name: string; kurz: string; x: number; y: number; r: number }
/** Echte Orte, Lage in Datenkoordinaten (werden im Raum auf den nächsten Wegknoten gesetzt) */
export const AUSGAENGE: Ausgang[] = [
  { name: 'Bahnhof – letzter Zug', kurz: 'Bahnhof', x: -748, y: 895, r: 8 },
  { name: 'Heli am Nordcampus', kurz: 'Heli', x: 250, y: 1440, r: 9 },
  { name: 'Straßensperre Ost (B27)', kurz: 'Sperre Ost', x: 960, y: 520, r: 8 },
  { name: 'Boot am Leinekanal', kurz: 'Boot', x: -560, y: -470, r: 7 },
];

export const ZELLE = 250;
export const ZELLEN_X = Math.round((SPIELGEBIET[2] - SPIELGEBIET[0]) / ZELLE);
export const ZELLEN_Y = Math.round((SPIELGEBIET[3] - SPIELGEBIET[1]) / ZELLE);
export const ZELLEN = ZELLEN_X * ZELLEN_Y;
/** Zeit bis zum Ausziehen (s) */
export const AUSZIEHEN = 8;
/** Schaden je Sekunde in der Seuche */
export const SEUCHE_SCHADEN = 1.2;
/** Impfstoff-Koffer */
export const KOFFER_WERT = 1500;

export const zelleVon = (x: number, y: number) => {
  const i = Math.floor((x - SPIELGEBIET[0]) / ZELLE), j = Math.floor((y - SPIELGEBIET[1]) / ZELLE);
  return i < 0 || j < 0 || i >= ZELLEN_X || j >= ZELLEN_Y ? -1 : j * ZELLEN_X + i;
};
export const zellenMitte = (z: number) => ({ x: SPIELGEBIET[0] + ((z % ZELLEN_X) + 0.5) * ZELLE, y: SPIELGEBIET[1] + (Math.floor(z / ZELLEN_X) + 0.5) * ZELLE });

export class Runde {
  /** Sekunden seit Rundenstart */
  zeit = 0;
  readonly start: number[] = [];
  readonly gesamt: number;
  /** Reihenfolge, in der die Viertel fallen */
  readonly folge: number[];
  /** Zellen, die nie fallen (Ausgänge, letzter Kern) */
  readonly sicher = new Set<number>();
  /** Platz einer Zelle in der Folge (Infinity = fällt nie) */
  private rang: Float64Array;
  /** Anteil (0…1) der Fallreihenfolge, an dem die Zelle fällt; Infinity = fällt nie */
  fallAnteil(x: number, y: number) { const z = zelleVon(x, y); return z < 0 ? 0 : this.rang[z] / Math.max(1, this.folge.length); }

  constructor(readonly tempo: number, readonly kern: number, readonly ausgaenge: Ausgang[], saat: number) {
    let s = 0;
    for (const p of PHASEN) { this.start.push(s); s += p.dauer * tempo; }
    this.gesamt = s;
    for (const a of ausgaenge) this.sicher.add(zelleVon(a.x, a.y));
    // Kern und seine Nachbarn bleiben bis zum Schluss sauber
    const kx = kern % ZELLEN_X, ky = Math.floor(kern / ZELLEN_X);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (Math.abs(i) + Math.abs(j) <= 1) {
      const x = kx + i, y = ky + j;
      if (x >= 0 && y >= 0 && x < ZELLEN_X && y < ZELLEN_Y) this.sicher.add(y * ZELLEN_X + x);
    }
    // Korridore vom Kern zu jedem Ausgang bleiben frei (Fluchtwege)
    const km = zellenMitte(kern);
    for (const a of ausgaenge) {
      const l = Math.hypot(a.x - km.x, a.y - km.y), n = Math.ceil(l / 60);
      for (let i = 0; i <= n; i++) { const z = zelleVon(km.x + (a.x - km.x) * (i / n), km.y + (a.y - km.y) * (i / n)); if (z >= 0) this.sicher.add(z); }
    }
    let r = saat || 1;
    const zufall = () => ((r = (r * 16807) % 2147483647) / 2147483647);
    const rest: { z: number; d: number }[] = [];
    for (let z = 0; z < ZELLEN; z++) {
      if (this.sicher.has(z)) continue;
      const x = z % ZELLEN_X, y = Math.floor(z / ZELLEN_X);
      rest.push({ z, d: Math.hypot(x - kx, y - ky) + zufall() * 1.6 });
    }
    rest.sort((a, b) => b.d - a.d);
    this.folge = rest.map((r) => r.z);
    this.rang = new Float64Array(ZELLEN).fill(Infinity);
    this.folge.forEach((z, i) => { this.rang[z] = i; });
  }

  /** Phase-Index (0 … 4), 5 = vorbei */
  get phase() { let p = 0; while (p < PHASEN.length && this.zeit >= this.start[p] + PHASEN[p].dauer * this.tempo) p++; return p; }
  get vorbei() { return this.zeit >= this.gesamt; }
  /** Sekunden bis zum Ende der aktuellen Phase */
  get restPhase() { const p = Math.min(this.phase, PHASEN.length - 1); return this.start[p] + PHASEN[p].dauer * this.tempo - this.zeit; }

  /** Uhrzeit 0 … 24 */
  get uhr() {
    const p = Math.min(this.phase, PHASEN.length - 1), ph = PHASEN[p];
    const t = Math.min(1, (this.zeit - this.start[p]) / (ph.dauer * this.tempo));
    return (ph.uhrVon + (ph.uhrBis - ph.uhrVon) * t) % 24;
  }
  /** Dunkelheit 0 (Tag) … 1 (tiefe Nacht), weich in der Dämmerung */
  get dunkel() {
    const u = this.uhr;
    const abend = Math.min(1, Math.max(0, (u - 19) / 2)), morgen = Math.min(1, Math.max(0, (7 - u) / 2));
    return u >= 12 ? abend : morgen;
  }

  /** Wie viele Viertel sind gefallen (Kommazahl, fürs Ankündigen) */
  private gefallen(zeit = this.zeit) {
    const von = this.start[2], bis = this.gesamt - 60 * this.tempo;
    if (zeit < von) return 0;
    return Math.min(1, (zeit - von) / (bis - von)) * this.folge.length;
  }
  /** Zustand je Zelle: 0 sauber, 1 angekündigt (nächste ~45 s), 2 verseucht */
  seuche(): Uint8Array {
    const a = new Uint8Array(ZELLEN);
    const jetzt = Math.floor(this.gefallen()), bald = Math.floor(this.gefallen(this.zeit + 45 * this.tempo));
    for (let i = 0; i < bald; i++) a[this.folge[i]] = i < jetzt ? 2 : 1;
    return a;
  }
  verseucht(x: number, y: number) {
    const z = zelleVon(x, y);
    if (z < 0) return true; // außerhalb des Spielgebiets: Sperrzone
    return this.rang[z] < Math.floor(this.gefallen());
  }

  /** Ausgang offen? Bahnhof auch am Ende von Nacht 1 (Frühzug), Heli nur in den ersten 2 Minuten der Evakuierung */
  offen(i: number): boolean {
    const t = this.zeit, ev = this.start[4];
    if (t >= this.gesamt) return false;
    const a = this.ausgaenge[i];
    if (a.kurz === 'Bahnhof' && t >= this.start[2] - 60 * this.tempo && t < this.start[2]) return true;
    if (t < ev) return false;
    if (a.kurz === 'Heli') return t < ev + 120 * this.tempo;
    return true;
  }
  /** öffnet in den nächsten s Sekunden (Spielzeit) oder ist offen */
  offenBald(i: number, s: number): boolean {
    const alt = this.zeit;
    for (let t = 0; t <= s; t += 10) { this.zeit = alt + t; if (this.offen(i)) { this.zeit = alt; return true; } }
    this.zeit = alt;
    return false;
  }
  offenBits() { let b = 0; for (let i = 0; i < this.ausgaenge.length; i++) if (this.offen(i)) b |= 1 << i; return b; }

  /** Wann der Koffer auftaucht */
  get kofferZeit() { return this.start[1]; }
  /** 19.12. Nacht: Versorgungsabwürfe (Rundenzeit der Ankündigung) – Tag 1 nach 2:30, Tag 2 nach 1:40, Nacht 2 nach 1:00 */
  get abwurfZeiten() { return [this.start[0] + 150 * this.tempo, this.start[2] + 100 * this.tempo, this.start[3] + 60 * this.tempo]; }
}
