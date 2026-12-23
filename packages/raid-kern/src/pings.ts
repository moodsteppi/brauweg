// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/gemeinsam/pings.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Pings (23.12.): Markierungen, die ein Spieler für sein Team setzt. Regeln hier, gleich für Server und Übungsspiel (Raum.ping).
// Ein Ping bleibt immer am gesetzten Punkt – er hängt an keinem Ziel und verrät deshalb nie, wo ein Gegner gerade läuft.
import { SPIELGEBIET } from './welt.js';

export const PING_ARTEN = ['ort', 'gegner', 'beute', 'gefahr'] as const;
export type PingArt = (typeof PING_ARTEN)[number];
export const PING_NAMEN: Record<PingArt, string> = { ort: 'Ort', gegner: 'Gegner', beute: 'Beute', gefahr: 'Gefahr' };
/** kürzester Abstand zwischen zwei Pings eines Spielers in s */
export const PING_ABSTAND = 0.5;
/** so viele Pings hat ein Spieler höchstens gleichzeitig; der vierte ersetzt den ältesten */
export const PING_MAX = 3;
/** Lebensdauer in s: Gegner verlieren schnell an Wert, alles andere bleibt länger */
export const PING_DAUER = 20;
export const PING_DAUER_GEGNER = 8;

export interface Ping { id: number; von: number; team: number; x: number; y: number; z: number; art: number; bis: number }
/** an den Client: id, von, x, y, z, Art-Nr. (Index in PING_ARTEN), Restzeit in Zehntelsekunden */
export type PingZeile = [number, number, number, number, number, number, number];

/** Was der Client schickt: neuer Ping oder einen eigenen wegnehmen */
export interface PingAnfrage { x?: unknown; y?: unknown; z?: unknown; art?: unknown; weg?: unknown }
/** Wer fragt: vom Raum, nie vom Client */
export interface PingSetzer { von: number; team: number; lebt: boolean; jetzt: number; /** Bodenhöhe am Punkt (Raum.hoehe), z wird darum begrenzt */ boden: (x: number, y: number) => number }

export type PingErgebnis = { ok: true; ping?: Ping; weg?: number } | { ok: false; grund: string };

export class Pingbuch {
  private liste: Ping[] = [];
  private zuletzt = new Map<number, number>();
  private naechste = 1;
  /** zählt je Team hoch, wenn sich dessen Pings ändern (Senden nur dann) */
  private versionen = new Map<number, number>();
  constructor(private gebiet: readonly [number, number, number, number] = SPIELGEBIET) {}

  version(team: number) { return this.versionen.get(team) ?? 0; }
  private geaendert(team: number) { this.versionen.set(team, this.version(team) + 1); }

  anfrage(a: PingAnfrage, s: PingSetzer): PingErgebnis {
    if (!a || typeof a !== 'object') return { ok: false, grund: 'leer' };
    if (a.weg !== undefined) return this.entfernen(s.von, a.weg);
    return this.setzen(a, s);
  }

  setzen(a: PingAnfrage, s: PingSetzer): PingErgebnis {
    if (!s.lebt) return { ok: false, grund: 'tot' };
    const x = a.x, y = a.y, art = a.art;
    if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) return { ok: false, grund: 'punkt' };
    const [x0, y0, x1, y1] = this.gebiet;
    if (x < x0 || x > x1 || y < y0 || y > y1) return { ok: false, grund: 'gebiet' };
    const nr = typeof art === 'string' ? PING_ARTEN.indexOf(art as PingArt) : typeof art === 'number' && Number.isInteger(art) ? art : -1;
    if (nr < 0 || nr >= PING_ARTEN.length) return { ok: false, grund: 'art' };
    const vorher = this.zuletzt.get(s.von);
    if (vorher !== undefined && s.jetzt - vorher < PING_ABSTAND - 1e-6) return { ok: false, grund: 'zu schnell' };
    this.ablaufen(s.jetzt);
    const boden = s.boden(x, y);
    const zRoh = typeof a.z === 'number' && Number.isFinite(a.z) ? a.z : boden;
    const z = Math.max(boden - 3, Math.min(boden + 60, zRoh));
    const eigene = this.liste.filter((p) => p.von === s.von);
    if (eigene.length >= PING_MAX) { const alt = eigene.reduce((m, p) => (p.id < m.id ? p : m)); this.liste = this.liste.filter((p) => p !== alt); }
    const r = (v: number) => Math.round(v * 10) / 10;
    const ping: Ping = { id: this.naechste++, von: s.von, team: s.team, x: r(x), y: r(y), z: r(z), art: nr, bis: s.jetzt + (PING_ARTEN[nr] === 'gegner' ? PING_DAUER_GEGNER : PING_DAUER) };
    this.liste.push(ping);
    this.zuletzt.set(s.von, s.jetzt);
    this.geaendert(s.team);
    return { ok: true, ping };
  }

  /** nur eigene Pings lassen sich wegnehmen */
  entfernen(von: number, id: unknown): PingErgebnis {
    const p = this.liste.find((q) => q.id === id);
    if (!p) return { ok: false, grund: 'unbekannt' };
    if (p.von !== von) return { ok: false, grund: 'fremd' };
    this.liste = this.liste.filter((q) => q !== p);
    this.geaendert(p.team);
    return { ok: true, weg: p.id };
  }

  /** abgelaufene weg; true, wenn sich etwas geändert hat */
  ablaufen(jetzt: number): boolean {
    const weg = this.liste.filter((p) => p.bis <= jetzt);
    if (!weg.length) return false;
    this.liste = this.liste.filter((p) => p.bis > jetzt);
    for (const t of new Set(weg.map((p) => p.team))) this.geaendert(t);
    return true;
  }

  /** alle Pings eines Spielers weg (er hat die Runde verlassen) */
  vergessen(von: number) {
    const weg = this.liste.filter((p) => p.von === von);
    if (!weg.length) return;
    this.liste = this.liste.filter((p) => p.von !== von);
    for (const t of new Set(weg.map((p) => p.team))) this.geaendert(t);
  }

  /** was ein Team sehen darf – nie Pings anderer Teams */
  fuerTeam(team: number, jetzt: number): PingZeile[] {
    return this.liste.filter((p) => p.team === team && p.bis > jetzt).map((p) => [p.id, p.von, p.x, p.y, p.z, p.art, Math.max(1, Math.round((p.bis - jetzt) * 10))]);
  }

  /** Teams, die gerade Pings haben (Server: regelmäßig nachsenden) */
  teams(): Set<number> { return new Set(this.liste.map((p) => p.team)); }
}
