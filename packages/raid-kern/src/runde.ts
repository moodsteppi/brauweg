// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/gemeinsam/runde.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Ablauf einer Runde: Tag 1 → Nacht 1 → Tag 2 → Nacht 2 → Evakuierung.
// 22.12. (Robin: „Zone muss schneller und kleiner werden, man sieht praktisch andere Spieler nie; zufällige Zonen-Szenarien, nur ein Ausgang;
// morgens muss man sich bewegen, nachts kann man die Base halten, die neue Zone wird auf der Karte angekündigt“): ein Kreis statt 64 Viertel.
// Tagsüber zieht er sich zum nächsten Kreis zusammen, nachts steht er; der nächste Kreis steht ab Einbruch der Nacht auf der Karte.
import { SPIELGEBIET } from './welt.js';

export interface Phase { name: string; dauer: number; uhrVon: number; uhrBis: number; nacht: boolean }
export const PHASEN: Phase[] = [
  { name: 'Tag 1', dauer: 240, uhrVon: 8, uhrBis: 20, nacht: false },
  { name: 'Nacht 1', dauer: 150, uhrVon: 20, uhrBis: 30, nacht: true },
  { name: 'Tag 2', dauer: 180, uhrVon: 6, uhrBis: 20, nacht: false },
  { name: 'Nacht 2', dauer: 120, uhrVon: 20, uhrBis: 29, nacht: true },
  { name: 'Evakuierung', dauer: 150, uhrVon: 5, uhrBis: 9, nacht: false },
];

export interface Ausgang { name: string; kurz: string; x: number; y: number; r: number }
/** Echte Orte in Datenkoordinaten (der Raum setzt sie auf den nächsten Wegknoten). Je Runde öffnet genau einer.
 *  Nur Orte, zu denen man von allen Seiten kommt (werkzeug/proben/ausgangwege.ts) – B27 und Leinekanal Süd fielen dabei heraus. */
export const AUSGAENGE: Ausgang[] = [
  { name: 'Bahnhof – letzter Zug', kurz: 'Bahnhof', x: -665, y: 908, r: 9 },
  { name: 'Heli am Nordcampus', kurz: 'Heli Nord', x: 250, y: 1400, r: 9 },
  { name: 'Straßensperre am Albaniplatz', kurz: 'Sperre', x: 337, y: 626, r: 8 },
  { name: 'Lkw am Nikolaikirchhof', kurz: 'Lkw', x: -221, y: 324, r: 8 },
  { name: 'Heli am Wilhelmsplatz', kurz: 'Heli', x: 61, y: 596, r: 9 },
  { name: 'Konvoi am Theaterplatz', kurz: 'Konvoi', x: 266, y: 833, r: 8 },
  { name: 'Boot am Waageplatz', kurz: 'Boot', x: -364, y: 893, r: 7 },
  { name: 'Heli am Markt', kurz: 'Heli', x: -153, y: 494, r: 9 },
];
/** Zeit bis zum Ausziehen (s) */
export const AUSZIEHEN = 8;
/** Schaden je Sekunde in der Seuche, je Phase */
export const SEUCHE_SCHADEN = [1.5, 2, 3, 4, 6];
/** So viele Sekunden nach Beginn der Evakuierung öffnet der Ausgang */
export const AUSGANG_AUF = 40;

export interface Kreis { x: number; y: number; r: number }
export const imKreis = (k: Kreis, x: number, y: number, rand = 0) => Math.hypot(x - k.x, y - k.y) < k.r - rand;

export type SzenarioId = 'ring' | 'wander' | 'flut' | 'blitz';
/** radien der drei Kreise */
export const SZENARIEN: Record<SzenarioId, { name: string; text: string; radien: [number, number, number] }> = {
  ring: { name: 'Der Ring zieht sich zu', text: 'Die Seuche kommt von allen Seiten.', radien: [430, 180, 45] },
  wander: { name: 'Die Zone wandert', text: 'Kein Ort bleibt sicher. Rechnet mit weiten Wegen.', radien: [380, 170, 45] },
  flut: { name: 'Die Flut', text: 'Die Seuche rollt aus einer Richtung über die Stadt.', radien: [520, 230, 45] },
  blitz: { name: 'Blitzausbruch', text: 'Die Zone ist sofort klein. Sucht euch schnell eine Waffe.', radien: [260, 130, 40] },
};
const IDS = Object.keys(SZENARIEN) as SzenarioId[];
export const HIMMEL = ['Norden', 'Nordosten', 'Osten', 'Südosten', 'Süden', 'Südwesten', 'Westen', 'Nordwesten'];

/** Nur die Uhr der Runde – mehr weiß der Client nicht (die künftigen Kreise bleiben beim Server) */
export class Ablauf {
  /** Sekunden seit Rundenstart */
  zeit = 0;
  readonly start: number[] = [];
  readonly gesamt: number;
  constructor(readonly tempo: number) {
    let s = 0;
    for (const p of PHASEN) { this.start.push(s); s += p.dauer * tempo; }
    this.gesamt = s;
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
}

export class Runde extends Ablauf {
  readonly szenario: SzenarioId;
  /** Himmelsrichtung, aus der die Flut kommt (0 = Norden, im Uhrzeigersinn, 8 Stufen) */
  readonly aus: number;
  /** Start (ganze Stadt), Nacht 1, Nacht 2, Ende (um den Ausgang) */
  readonly kreise: Kreis[];
  /** Nummer des einen Ausgangs */
  readonly ausgangNr: number;
  /** je Kreiswechsel: von, bis (Rundenzeit) */
  readonly wechsel: [number, number][];

  constructor(tempo: number, readonly ausgaenge: Ausgang[], saat: number, wahl?: SzenarioId) {
    super(tempo);
    let s = saat || 1;
    const zufall = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    zufall();
    const sz = this.szenario = wahl ?? IDS[Math.floor(zufall() * IDS.length)], S = SZENARIEN[sz], [r1, r2, r3] = S.radien;
    this.ausgangNr = Math.floor(zufall() * ausgaenge.length);
    const a = ausgaenge[this.ausgangNr], [gx0, gy0, gx1, gy1] = SPIELGEBIET, mx = (gx0 + gx1) / 2, my = (gy0 + gy1) / 2;
    // rückwärts vom Ausgang: jeder frühere Kreis liegt so weit daneben, wie es das Szenario will. Bis zu 60 Versuche, damit er in der Stadt bleibt
    const davor = (k: Kreis, r: number, von: number, bis: number, richtung?: number): Kreis => {
      let best: Kreis = { x: k.x, y: k.y, r }, bw = -Infinity;
      for (let v = 0; v < 60; v++) {
        const w = richtung === undefined ? zufall() * Math.PI * 2 : richtung + (zufall() - 0.5) * 0.7, d = (von + (bis - von) * zufall()) * r;
        const q = { x: k.x + Math.sin(w) * d, y: k.y + Math.cos(w) * d, r }, rand = r * 0.55;
        // wie weit ragt er aus dem Gebiet, danach lieber nahe der Innenstadt (dort stehen die Häuser)
        const raus = Math.max(0, gx0 + rand - q.x) + Math.max(0, q.x - gx1 + rand) + Math.max(0, gy0 + rand - q.y) + Math.max(0, q.y - gy1 + rand);
        const wert = -raus * 10 - Math.hypot(q.x - mx, q.y - my) * 0.3 * zufall();
        if (wert > bw) { bw = wert; best = q; }
      }
      return best;
    };
    // Flut: die Kreise wandern immer in dieselbe Richtung, also liegen die früheren alle auf der Seite, von der die Seuche kommt
    const vonW = Math.atan2(mx - a.x, my - a.y) + (zufall() - 0.5), spanne: [number, number] = sz === 'ring' ? [0.2, 0.6] : sz === 'flut' ? [0.75, 0.95] : sz === 'wander' ? [1.0, 1.3] : [0.7, 1.0];
    const k3: Kreis = { x: a.x, y: a.y, r: r3 };
    const k2 = davor(k3, r2, ...spanne, sz === 'flut' ? vonW : undefined), k1 = davor(k2, r1, ...(spanne.map((q) => q * 0.6) as [number, number]), sz === 'flut' ? vonW : undefined);
    const k0: Kreis = { x: k1.x, y: k1.y, r: Math.min(k1.r + 1150, Math.max(...[[gx0, gy0], [gx1, gy0], [gx0, gy1], [gx1, gy1]].map(([x, y]) => Math.hypot(x - k1.x, y - k1.y)))) }; // höchstens so weit, wie die Wand am ersten Tag schafft
    this.kreise = [k0, k1, k2, k3];
    this.aus = ((Math.round(Math.atan2(k1.x - k3.x, k1.y - k3.y) / (Math.PI / 4)) % 8) + 8) % 8;
    const st = this.start, t = tempo;
    // erster Kreis: die Wand kommt vom Stadtrand mit 5 m/s (Rennen 6,8) und steht pünktlich zur Nacht
    this.wechsel = [[Math.max(st[0] + 10 * t, st[1] - ((k0.r - k1.r) / 5) * t), st[1]], [st[2] + 15 * t, st[3] - 15 * t], [st[4], st[4] + 85 * t]];
  }

  get ausgang() { return this.ausgaenge[this.ausgangNr]; }
  get lagebericht() { const S = SZENARIEN[this.szenario]; return { name: S.name, text: this.szenario === 'flut' ? `Die Seuche rollt aus ${HIMMEL[this.aus]} über die Stadt.` : S.text }; }
  /** sicherer Kreis zur Zeit zeit */
  kreis(zeit = this.zeit): Kreis {
    let k = this.kreise[0];
    this.wechsel.forEach(([von, bis], i) => {
      if (zeit <= von) return;
      const f = Math.min(1, (zeit - von) / (bis - von)), a = this.kreise[i], b = this.kreise[i + 1];
      k = { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, r: a.r + (b.r - a.r) * f };
    });
    return k;
  }
  /** angekündigter nächster Kreis: Tag 1 → Nacht 1, ab Nacht 1 → Nacht 2, ab Nacht 2 → Ausgang */
  get ziel(): Kreis { return this.kreise[[1, 2, 2, 3, 3, 3][this.phase]]; }
  /** zieht sich der Kreis gerade zu? */
  get zieht() { return this.wechsel.some(([a, b]) => this.zeit > a && this.zeit < b); }
  verseucht(x: number, y: number) {
    if (x < SPIELGEBIET[0] || y < SPIELGEBIET[1] || x > SPIELGEBIET[2] || y > SPIELGEBIET[3]) return true; // Sperrzone um das Spielgebiet
    return !imKreis(this.kreis(), x, y);
  }
  /** bleibt der Ort auch nach dem nächsten Zusammenziehen sicher? */
  bleibt(x: number, y: number) { return !this.verseucht(x, y) && imKreis(this.ziel, x, y); }

  /** Welcher Ausgang ist es? Erst ab Nacht 2 verraten, sonst -1 */
  get bekannt() { return this.zeit >= this.start[3] ? this.ausgangNr : -1; }
  get ausgangZeit() { return this.start[4] + AUSGANG_AUF * this.tempo; }
  get offen() { return this.zeit >= this.ausgangZeit && this.zeit < this.gesamt; }

  /** Wann der Koffer auftaucht */
  get kofferZeit() { return this.start[1]; }
  /** Versorgungsabwürfe (Rundenzeit der Ankündigung) */
  get abwurfZeiten() { return [this.start[0] + 115 * this.tempo, this.start[2] + 60 * this.tempo, this.start[3] + 30 * this.tempo]; }
}
