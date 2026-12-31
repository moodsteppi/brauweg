/**
 * Der Schwarm: einige hundert Ameisen, jede mit eigenen Regeln, ohne dass irgendwo ein Weg vorgegeben wäre, den sie im Kreis läuft. Reine Rechnung, kein Bild.
 *
 * - **Sammlerinnen** suchen aufs Geratewohl und legen dabei eine Heimspur. Wer Futter hat, legt auf dem Rückweg eine Futterspur, je länger er schon unterwegs ist, desto
 *   dünner. Andere wittern sie mit drei Fühlern (links, vorn, rechts), folgen ihr dorthin, wo sie stärker wird, und legen sie nach; sie verfliegt. Daraus wächst eine
 *   Straße, die kürzere duftet stärker und gewinnt, und wo nichts mehr zu holen ist, verwaist sie. Das steht nirgends, es kommt dabei heraus (schwarm.test.ts).
 * - **Alle anderen** haben einen Beruf mit einem Arbeitsweg durch die Kammern. Bleibt irgendwo Arbeit liegen, wächst der Reiz, und wer dafür empfänglich ist, wechselt hin.
 * - **Lücke:** Wer davor nicht weiterkommt, drängelt; drängeln genug, haken sich welche ein, bis die anderen über sie hinüberlaufen. Kommt niemand mehr, lösen sie sich.
 * - **Alarm** läuft von Zelle zu Zelle durch die Gänge, nicht durch die Erde.
 *
 * Fester Startwert, fester Zeitschritt, kein `Math.random`. Auch `Math.sin` und Ähnliches fehlt im Schritt: Die letzte Stelle davon darf je Browser verschieden sein, und
 * nach zwei Minuten Gedränge wäre daraus auf jedem Gerät eine andere Stadt geworden. Winkel sind deshalb ganze Zahlen von 0 bis 1023, Sinus kommt aus einer gerundeten Tafel.
 */

/** So lang ist ein Schritt in Sekunden. Das Bild blendet dazwischen über. */
export const SCHRITT = 1 / 12;
const VOLL = 1024, HALB = 512, MASKE = 1023;
const SIN = Float32Array.from({ length: VOLL }, (_, i) => Math.sin((i / VOLL) * 2 * Math.PI)), COS = Float32Array.from({ length: VOLL }, (_, i) => Math.cos((i / VOLL) * 2 * Math.PI));
/** Winkel von +z aus zu +x hin, wie überall im Spiel, als Nummer in der Tafel. Auf ein Viertelgrad genau, und nur mit Mal und Geteilt gerechnet. */
export function richtung(dx: number, dz: number): number {
  const ax = Math.abs(dx), az = Math.abs(dz);
  if (ax + az < 1e-9) return 0;
  const t = ax < az ? ax / az : az / ax, a = t * (0.125 + 0.04345 * (1 - t)) * VOLL, w = ax < az ? a : VOLL / 4 - a, h = dz < 0 ? HALB - w : w;
  return Math.round(dx < 0 ? -h : h) & MASKE;
}
/** Von a nach b auf dem kurzen Weg, −512 bis 511. */
const wende = (a: number, b: number): number => ((b - a + HALB) & MASKE) - HALB;
export const alsWinkel = (w: number): number => (w / VOLL) * 2 * Math.PI;

export const BERUFE = ['sammeln', 'brut', 'pilz', 'muell', 'bau', 'wache', 'zofe'] as const;
export type Beruf = (typeof BERUFE)[number];
export const LASTEN = ['nichts', 'honig', 'blatt', 'larve', 'muell', 'erde', 'bluete', 'spore', 'kruemel'] as const;
export type Last = (typeof LASTEN)[number];
const LAST = Object.fromEntries(LASTEN.map((l, i) => [l, i])) as Record<Last, number>;
/** Wo eine Ameise gerade ist, wenn sie nicht einfach am Boden läuft. */
export const LAGE = { boden: 0, aufzug: 1, draussen: 2, rohr: 3, statue: 4, bruecke: 5, brocken: 6 } as const;

export interface Ziel { x: number; z: number; r: number }
export interface Quelle { x: number; z: number; menge: number; /** Ein großes Stück, das nur mehrere zusammen fortbringen. */ schwer: boolean }
export interface Brocken { x: number; z: number; traeger: number[]; w: number; ab: number }
/** Ein Schritt im Arbeitsweg: dorthin, dort so viele Sekunden etwas tun, danach das hier tragen (oder ablegen). */
interface Arbeit { ort: string; tut: number; dann?: Last; art?: 'aufzug' | 'rohr' | 'runde' | 'krone' }
export interface Luecke { x: number; b: number; z0: number; z1: number }

export interface Schwarmwelt {
  /** Zellen je Seite, ihre Größe und wo die erste anfängt. */
  n: number; zelle: number; ab: number;
  /** 0 Wand, 1 frei, 2 Lücke: nur frei, solange dort eine Brücke steht. */
  frei: Uint8Array;
  ziele: Readonly<Record<string, Ziel>>;
  /** Hierhin tragen die Sammlerinnen, von hier ziehen sie los. */
  nest: string;
  luecke?: Luecke;
  /** Wo nach und nach Futter auftaucht. Ohne sie legt nur `lege` welches hin. */
  futterstellen?: readonly { x: number; z: number }[];
  /** Welche Ecken Kundschafterinnen kennen. */
  kundschaft?: readonly string[];
  /** Wie viele je Beruf anfangen; ohne sind alle Sammlerinnen. */
  berufe?: Partial<Record<Beruf, number>>;
  /** Wie der Tautropfen fährt und wie lang das Rohr ist, in Sekunden. */
  aufzug?: { x: number; z: number; halt: number; faehrt: number }; rohr?: { zu: Ziel; dauer: number };
  /** Um die Statue. */
  statue?: Ziel; brutplatz?: Ziel; schutz?: Ziel; /** Wo die Larven liegen, wenn alles ruhig ist. */ larven?: readonly (readonly [number, number])[];
}

const WEGE: Readonly<Record<Exclude<Beruf, 'sammeln'>, readonly Arbeit[]>> = {
  brut: [{ ort: 'brut', tut: 2.6 }, { ort: 'brut', tut: 3.4 }, { ort: 'brut', tut: 2 }, { ort: 'reaktor', tut: 1.4, dann: 'honig' }, { ort: 'reaktor', tut: 0.2, art: 'rohr' }, { ort: 'brut', tut: 2.6, dann: 'nichts' }],
  pilz: [{ ort: 'tor', tut: 0.3, art: 'aufzug', dann: 'blatt' }, { ort: 'pilz', tut: 2.4, dann: 'nichts' }, { ort: 'pilz', tut: 3 }, { ort: 'pilz', tut: 1.6, dann: 'spore' }, { ort: 'brut', tut: 1.2, dann: 'nichts' }],
  muell: [{ ort: 'pilz', tut: 1.4, dann: 'muell' }, { ort: 'muell', tut: 2.2, dann: 'nichts' }, { ort: 'brut', tut: 1.4, dann: 'muell' }, { ort: 'muell', tut: 3, dann: 'nichts' }, { ort: 'platz', tut: 1 }],
  bau: [{ ort: 'west', tut: 2.4, dann: 'erde' }, { ort: 'bau', tut: 1.8, dann: 'nichts' }, { ort: 'werkstatt', tut: 3.4 }],
  wache: [{ ort: 'tor', tut: 4.5 }, { ort: 'platz', tut: 1.5 }, { ort: 'thron', tut: 4 }, { ort: 'platz', tut: 1 }],
  zofe: [{ ort: 'wiese', tut: 1.2, dann: 'bluete' }, { ort: 'platz', tut: 0.8, art: 'runde', dann: 'nichts' }, { ort: 'platz', tut: 14, art: 'runde' }, { ort: 'platz', tut: 0, art: 'krone' }, { ort: 'thron', tut: 3 }],
};
/** Wie schnell sich je Beruf Arbeit ansammelt (je Sekunde und Kopf der Stadt) und wie viel davon ein erledigter Schritt wegnimmt. */
const REIZ: Readonly<Record<Beruf, readonly [dazu: number, weg: number]>> = { sammeln: [0.0016, 0.05], brut: [0.0021, 0.045], pilz: [0.0024, 0.05], muell: [0.0019, 0.05], bau: [0.0022, 0.055], wache: [0.001, 0.05], zofe: [0.0024, 0.06] };

const TEMPO = 0.42, WITTERT = 0.26, SPREIZT = 105, FASS = 0.2;
/** Je Schritt bleibt so viel von der Kraft einer Spurlegerin, und so viel vom Duft am Boden. */
const MATTER = 0.993, VERFLIEGT = 0.9972;
/** Fällt der Duft unter diesen Anteil von dem, was sie eben noch roch, geht es in die falsche Richtung. */
const DUENNER = 0.85;
/** Die Lücke: So viele nebeneinander, so viel Gedränge braucht es, so lange (s) hält die Brücke mindestens, und danach, solange im Schnitt mehr als so viele darauf sind. */
const BREIT = 3, DRANG = 3.6, HAELT = 10, WENIG = 0.3;
const TIERLANG = 0.155;
/** Eine Alarmwelle kommt je Schritt so viele Zellen weit, und so lange (s) ist aufgeregt, wen sie erreicht. */
const WELLE = 3, AUFREGUNG = 11;
/** So groß ist ein Bündel, das ein Brocken braucht. */
export const TRAEGER = 5;
const TRAEGER_HOECHSTENS = 8;

export class Schwarm {
  readonly zahl: number;
  // Je Ameise ein Platz in jedem Feld. `v…`: wo sie im Schritt davor war, dazwischen blendet das Bild über.
  readonly x: Float32Array; readonly z: Float32Array; readonly w: Int16Array; readonly vx: Float32Array; readonly vz: Float32Array; readonly vw: Int16Array;
  readonly beruf: Uint8Array; readonly last: Uint8Array; readonly lage: Uint8Array;
  /** Wie weit auf Aufzug, Rohr oder Statue, 0 bis 1, und wo darauf (Nummer des Platzes). */
  readonly t: Float32Array; readonly vt: Float32Array; readonly platz: Uint8Array;
  /** Schritte, die sie noch Fühler an Fühler steht, und wie aufgeregt sie ist (1 frisch, 0 ruhig). */
  readonly kontakt: Uint8Array; readonly alarm: Float32Array;
  /** 1: Sie tut etwas an Ort und Stelle. */ readonly tut: Uint8Array;
  readonly gross: Float32Array;
  readonly futter: Float32Array; readonly heim: Float32Array;
  readonly quellen: Quelle[] = [];
  brocken: Brocken | null = null;
  /** Je Platz in der Brücke, wer dort hängt, sonst −1; Reihe für Reihe vom Ufer z0 an. */
  readonly bruecke: Int16Array; readonly reihen: number; bruecke_steht = false;
  readonly larven: { x: number; z: number; ort: 0 | 1 | 2; bei: number; heim: readonly [number, number] }[] = [];
  /** Wann die letzte Welle hier war (Schritt), 0 nie. Und wie viele gerade aufgeregt sind, 0 bis 1. */
  readonly welle: Int32Array; unruhe = 0;
  /** Was die Stadt geschafft hat: Futter im Lager, Erde am Turm, Müll auf dem Haufen, Blüten vor der Statue. */
  readonly ertrag = { futter: 0, erde: 0, muell: 0, blueten: 0 };
  readonly reiz = new Float32Array(BERUFE.length); readonly koepfe = new Uint16Array(BERUFE.length);
  takt = 0;

  private readonly n: number; private readonly je: number; private readonly wer: Int16Array; private readonly dichte: Uint8Array;
  private readonly felder: Record<string, { weit: Uint16Array; hin: Int16Array }> = {};
  /** Dieselben Wege, als stünde die Brücke immer: So denkt, wer den kurzen Weg kennt. Vor der Lücke merkt sie dann, dass er fehlt. */
  private readonly kurz: Record<string, Int16Array> = {};
  private readonly marke: Float32Array; /** Der stärkste Duft, den sie auf diesem Weg zuletzt hatte. */ private readonly merkt: Float32Array; private readonly warte: Uint16Array; private readonly irrt: Uint16Array; private readonly schritt: Uint8Array; private readonly phase: Uint8Array; private readonly px: Float32Array; private readonly pz: Float32Array; private readonly mission: Uint8Array; private readonly larve: Int8Array; private readonly hemmt: Float32Array;
  private keim: number; private rand: number[] = []; private wellen: { um: number; zelle: number }[] = []; private laeuft = 0;
  private drang = 0; private zuletztHinueber = 0; /** Wie viele in letzter Zeit im Schnitt auf der Brücke sind. */ private verkehr = 0; private quellenNr = 0; private naechste = 30;

  constructor(readonly welt: Schwarmwelt, startwert: number, zahl: number) {
    const { n } = welt, f = (): Float32Array => new Float32Array(zahl), i16 = (): Int16Array => new Int16Array(zahl), u8 = (): Uint8Array => new Uint8Array(zahl);
    this.zahl = zahl; this.n = n; this.je = 1 / welt.zelle; this.keim = (startwert ^ 0x5bd1e995) >>> 0;
    this.x = f(); this.z = f(); this.vx = f(); this.vz = f(); this.t = f(); this.vt = f(); this.alarm = f(); this.gross = f(); this.marke = f(); this.merkt = f(); this.px = f(); this.pz = f();
    this.w = i16(); this.vw = i16(); this.beruf = u8(); this.last = u8(); this.lage = u8(); this.platz = u8(); this.kontakt = u8(); this.tut = u8(); this.schritt = u8(); this.phase = u8(); this.mission = u8(); this.larve = new Int8Array(zahl).fill(-1);
    this.warte = new Uint16Array(zahl); this.irrt = new Uint16Array(zahl); this.hemmt = new Float32Array(zahl * BERUFE.length);
    this.futter = new Float32Array(n * n); this.heim = new Float32Array(n * n); this.wer = new Int16Array(n * n).fill(-1); this.dichte = new Uint8Array(n * n); this.welle = new Int32Array(n * n);
    const l = welt.luecke;
    this.reihen = l ? Math.max(2, Math.round((l.z1 - l.z0) / TIERLANG)) : 0; this.bruecke = new Int16Array(this.reihen * BREIT).fill(-1);
    for (const [name, ziel] of Object.entries(welt.ziele)) { this.felder[name] = this.abstand(ziel, 1); if (l && (name === welt.nest || welt.kundschaft?.includes(name))) this.kurz[name] = this.abstand(ziel, 2).hin; }
    const plaetze = Object.keys(welt.ziele), berufe: number[] = [];
    if (welt.berufe) BERUFE.forEach((b, i) => { for (let k = 0; k < (welt.berufe![b] ?? 0); k++) berufe.push(i); });
    for (let i = 0; i < zahl; i++) {
      const b = berufe[i] ?? 0, name = b === 0 ? welt.nest : WEGE[BERUFE[b] as Exclude<Beruf, 'sammeln'>][(this.schritt[i] = this.ganz(WEGE[BERUFE[b] as Exclude<Beruf, 'sammeln'>].length))]!.ort;
      this.beruf[i] = b;
      const ziel = welt.ziele[plaetze.includes(name) ? name : welt.nest]!, [x, z] = this.irgendwo(ziel);
      this.x[i] = this.vx[i] = x; this.z[i] = this.vz[i] = z; this.w[i] = this.vw[i] = this.ganz(VOLL); this.marke[i] = 1; this.gross[i] = (b === 5 ? 1.45 : 1) * (0.86 + this.wurf() * 0.28);
      for (let k = 0; k < BERUFE.length; k++) this.hemmt[i * BERUFE.length + k] = k === b ? 0.15 : 0.35 + this.wurf() * 1.1;
      // Nicht alle auf einmal: Die Straße füllt sich nach und nach.
      this.warte[i] = this.ganz(b === 0 ? 140 : 40);
    }
    this.reiz.fill(0.2);
    for (const [x, z] of welt.larven ?? []) this.larven.push({ x, z, ort: 0, bei: -1, heim: [x, z] });
  }

  // ------------------------------------------------------------ Würfel, Gitter, Wege

  private wurf(): number { let t = (this.keim = (this.keim + 0x6d2b79f5) >>> 0); t = Math.imul(t ^ (t >>> 15), 1 | t); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  private ganz(n: number): number { return Math.floor(this.wurf() * n); }
  zelleBei(x: number, z: number): number { const n = this.n, i = Math.floor((x - this.welt.ab) * this.je), k = Math.floor((z - this.welt.ab) * this.je); return i < 0 || k < 0 || i >= n || k >= n ? 0 : k * n + i; }
  private offen(c: number): boolean { const f = this.welt.frei[c]!; return f === 1 || (f === 2 && this.bruecke_steht); }
  private irgendwo(ziel: Ziel): [number, number] {
    for (let mal = 0; mal < 12; mal++) { const w = this.ganz(VOLL), r = ziel.r * 0.85 * Math.sqrt(this.wurf()), x = ziel.x + SIN[w]! * r, z = ziel.z + COS[w]! * r; const c = this.zelleBei(x, z); if (this.welt.frei[c] === 1 && (mal > 6 || this.dichte[c] === 0)) return [x, z]; }
    return [ziel.x, ziel.z];
  }
  /** Von jeder Zelle der kürzeste Weg zu einem Ziel: wie weit, und wohin man dafür schaut. An der Wand entlang zählt mehr, sonst schrammten alle daran. */
  private abstand(ziel: Ziel, bis: 1 | 2): { weit: Uint16Array; hin: Int16Array } {
    const { n, welt: { ab, zelle } } = this, frei = this.welt.frei.map((f) => (f > 0 && f <= bis ? 1 : 0)), weit = new Uint16Array(n * n).fill(65535), hin = new Int16Array(n * n).fill(-1), eimer: number[][] = [[]];
    const eng = (c: number): number => (frei[c - 1] !== 1 || frei[c + 1] !== 1 || frei[c - n] !== 1 || frei[c + n] !== 1 ? 6 : 0);
    for (let c = 0; c < n * n; c++) { const x = ab + ((c % n) + 0.5) * zelle, z = ab + (Math.floor(c / n) + 0.5) * zelle; if (frei[c] === 1 && Math.hypot(x - ziel.x, z - ziel.z) < Math.max(zelle, ziel.r * 0.6)) { weit[c] = 0; eimer[0]!.push(c); } }
    const um = [[1, 5], [-1, 5], [n, 5], [-n, 5], [n + 1, 7], [n - 1, 7], [1 - n, 7], [-1 - n, 7]] as const, her = new Int32Array(n * n).fill(-1);
    for (let d = 0; d < eimer.length; d++) for (const c of eimer[d] ?? []) {
      if (weit[c] !== d) continue;
      for (const [o, w] of um) {
        const q = c + o, neu = d + w + eng(q);
        if (frei[q] !== 1 || neu >= weit[q]! || (w === 7 && (frei[c + (o > 0 ? n : -n)] !== 1 || frei[q - (o > 0 ? n : -n)] !== 1))) continue;
        weit[q] = neu; her[q] = c; (eimer[neu] ??= []).push(q);
      }
    }
    // Sie schauen fünf Zellen voraus: Dann laufen sie Bögen und keine Treppen.
    for (let c = 0; c < n * n; c++) if (her[c]! >= 0) { let q = c; for (let i = 0; i < 5 && her[q]! >= 0; i++) q = her[q]!; hin[c] = richtung((q % n) - (c % n), Math.floor(q / n) - Math.floor(c / n)); }
    return { weit, hin };
  }

  // ------------------------------------------------------------ Von außen

  lege(q: Quelle): void {
    this.quellen.push(q);
    if (q.schwer) this.brocken = { x: q.x, z: q.z, traeger: [], w: 0, ab: this.takt };
  }
  nimmWeg(q: Quelle): void { const i = this.quellen.indexOf(q); if (i >= 0) this.quellen.splice(i, 1); }
  /** Dort bebt es, zur Zeit `um` in Sekunden (oder jetzt). Von da aus läuft der Alarm durch die Gänge. */
  schrecke(x: number, z: number, um = this.takt * SCHRITT): void {
    // Über der Erde trifft es die nächste offene Zelle.
    const { n, welt } = this; let best = -1, weit = Infinity;
    for (let c = 0; c < n * n; c++) if (welt.frei[c] === 1) { const dx = welt.ab + ((c % n) + 0.5) * welt.zelle - x, dz = welt.ab + (Math.floor(c / n) + 0.5) * welt.zelle - z, d = dx * dx + dz * dz; if (d < weit) { weit = d; best = c; } }
    if (best >= 0) this.wellen.push({ um: Math.max(this.takt + 1, Math.round(um / SCHRITT)), zelle: best });
  }
  /** Wo der Tautropfen gerade ist, 0 unten bis 1 oben. */
  kabine(zeit: number): number {
    const a = this.welt.aufzug; if (!a) return 0;
    const t = zeit % (2 * (a.halt + a.faehrt)), weich = (s: number): number => s * s * (3 - 2 * s);
    return t < a.halt ? 0 : t < a.halt + a.faehrt ? weich((t - a.halt) / a.faehrt) : t < 2 * a.halt + a.faehrt ? 1 : 1 - weich((t - 2 * a.halt - a.faehrt) / a.faehrt);
  }

  // ------------------------------------------------------------ Ein Schritt

  tick(): void {
    const { n, zahl, x, z, wer, dichte, futter, heim } = this;
    this.takt++;
    this.vx.set(x); this.vz.set(z); this.vw.set(this.w); this.vt.set(this.t);
    wer.fill(-1); dichte.fill(0);
    for (let i = 0; i < zahl; i++) if (this.lage[i] === 0) { const c = this.zelleBei(x[i]!, z[i]!); wer[c] = i; dichte[c]!++; }
    // Der Duft verfliegt; viermal seltener und dafür viermal so viel ist billiger und sieht niemand.
    if (this.takt % 4 === 0) { const v = VERFLIEGT ** 4; for (let c = n * n - 1; c >= 0; c--) { if (futter[c]! > 0) futter[c] = futter[c]! < 0.004 ? 0 : futter[c]! * v; if (heim[c]! > 0) heim[c] = heim[c]! < 0.004 ? 0 : heim[c]! * v; } }
    this.sorgeFuerFutter(); this.breiteAus(); this.haltBruecke();
    let wach = 0;
    this.koepfe.fill(0);
    for (let i = 0; i < zahl; i++) { this.koepfe[this.beruf[i]!]!++; if (this.alarm[i]! > 0) { this.alarm[i] = Math.max(0, this.alarm[i]! - SCHRITT / AUFREGUNG); if (this.alarm[i]! > 0.35) wach++; } this.ziehe(i); }
    this.unruhe += (wach / zahl - this.unruhe) * 0.25;
    for (let b = 0; b < BERUFE.length; b++) this.reiz[b] = Math.min(2, this.reiz[b]! + REIZ[BERUFE[b]!][0] * zahl * SCHRITT * 0.1);
    this.trageBrocken();
  }

  private sorgeFuerFutter(): void {
    const s = this.welt.futterstellen;
    for (let i = this.quellen.length - 1; i >= 0; i--) if (this.quellen[i]!.menge <= 0) this.quellen.splice(i, 1);
    if (!s || this.quellen.length >= 2 || this.takt < this.naechste) return;
    const nr = this.quellenNr++, wo = s[nr % s.length]!;
    this.naechste = this.takt + Math.round((7 + this.wurf() * 9) / SCHRITT);
    if (this.quellen.some((q) => Math.hypot(q.x - wo.x, q.z - wo.z) < 0.5)) return;
    this.lege({ x: wo.x, z: wo.z, menge: nr % 4 === 3 && !this.brocken ? 1 : 110 + this.ganz(80), schwer: nr % 4 === 3 && !this.brocken });
  }
  /** Die Alarmwelle: Was sie eben erreicht hat, steckt seine Nachbarn an. */
  private breiteAus(): void {
    for (let i = this.wellen.length - 1; i >= 0; i--) { const e = this.wellen[i]!; if (e.um > this.takt) continue; this.wellen.splice(i, 1); this.laeuft = this.takt; this.rand.push(e.zelle); this.welle[e.zelle] = this.takt; }
    if (!this.rand.length) return;
    const { n, welle, takt, welt: { frei } } = this;
    for (let mal = 0; mal < WELLE; mal++) {
      const neu: number[] = [];
      for (const c of this.rand) for (const o of [1, -1, n, -n]) { const q = c + o; if (frei[q]! > 0 && welle[q]! < this.laeuft) { welle[q] = takt; neu.push(q); } }
      this.rand = neu;
    }
  }

  private haltBruecke(): void {
    const l = this.welt.luecke; if (!l) return;
    const b = this.bruecke, still = (this.takt - this.zuletztHinueber) * SCHRITT;
    this.drang *= 0.985; this.verkehr *= 0.98;
    let voll = true; for (let i = 0; i < b.length; i++) if (b[i]! < 0 || this.tut[b[i]!] === 0) { voll = false; break; }
    if (voll && !this.bruecke_steht) this.zuletztHinueber = this.takt;
    this.bruecke_steht = voll;
    // Zu lange hat sie keiner gebraucht: Von der Mitte her lassen sie los, eine nach der anderen.
    if (still < HAELT || this.verkehr > WENIG || this.drang > DRANG * 0.6 || this.takt % 4) return;
    let best = -1, weit = Infinity;
    for (let i = 0; i < b.length; i++) if (b[i]! >= 0) { const d = Math.abs(Math.floor(i / BREIT) - (this.reihen - 1) / 2); if (d < weit) { weit = d; best = i; } }
    if (best >= 0) { const i = b[best]!; b[best] = -1; this.bruecke_steht = false; this.phase[i] = 21; this.tut[i] = 0; this.pz[i] = Math.floor(best / BREIT) < this.reihen / 2 ? l.z0 - 0.12 : l.z1 + 0.12; this.px[i] = this.x[i]!; }
  }
  /** Von diesem Ufer aus der nächste freie Platz, wenn alle davor besetzt sind. */
  private haken(oben: boolean): number {
    const b = this.bruecke;
    for (let r = 0; r < this.reihen; r++) { const reihe = oben ? r : this.reihen - 1 - r; for (let k = 0; k < BREIT; k++) if (b[reihe * BREIT + k]! < 0) return reihe * BREIT + k; }
    return -1;
  }
  hakenOrt(nr: number): readonly [number, number] { const l = this.welt.luecke!; return [l.x + ((nr % BREIT) - (BREIT - 1) / 2) * (l.b / BREIT), l.z0 + ((Math.floor(nr / BREIT) + 0.5) / this.reihen) * (l.z1 - l.z0)]; }

  private trageBrocken(): void {
    const b = this.brocken; if (!b) return;
    // Wer daran zieht, ruft mit Duft um Hilfe.
    if (this.takt % 6 === 0) this.dufte(this.futter, b.x, b.z, 1);
    const n = b.traeger.length;
    if (n >= TRAEGER) {
      const f = this.felder[this.welt.nest]!, c = this.zelleBei(b.x, b.z), v = (0.05 + 0.016 * n) * SCHRITT;
      const zu = f.hin[c]! >= 0 ? f.hin[c]! : richtung(this.welt.ziele[this.welt.nest]!.x - b.x, this.welt.ziele[this.welt.nest]!.z - b.z);
      b.w = (b.w + Math.max(-40, Math.min(40, wende(b.w, zu)))) & MASKE;
      // Sie ziehen nicht alle gleich: Das Stück eiert.
      const w = b.w + Math.round(60 * SIN[(this.takt * 23) & MASKE]!);
      for (const k of [0, 60, -60, 140, -140, 230, -230, 330, -330]) { const r = (w + k) & MASKE, nx = b.x + SIN[r]! * v, nz = b.z + COS[r]! * v; if (f.hin[this.zelleBei(nx, nz)]! < 0) continue; b.x = nx; b.z = nz; break; }
      const nest = this.welt.ziele[this.welt.nest]!;
      if (f.weit[c]! < 8 || Math.hypot(b.x - nest.x, b.z - nest.z) < nest.r * 0.75) {
        for (const i of b.traeger) { this.lage[i] = 0; this.last[i] = 0; this.marke[i] = 1; this.warte[i] = this.ganz(20); }
        this.ertrag.futter += 12; this.brocken = null; for (const q of this.quellen) if (q.schwer) q.menge = 0;
        return;
      }
    }
    b.traeger.forEach((i, k) => { const w = (b.w + Math.round((k / Math.max(TRAEGER, n)) * VOLL)) & MASKE, r = 0.17; this.x[i] = b.x + SIN[w]! * r; this.z[i] = b.z + COS[w]! * r; this.w[i] = (w + HALB) & MASKE; });
  }

  private dufte(feld: Float32Array, x: number, z: number, kraft: number): void {
    const c = this.zelleBei(x, z), war = feld[c]!;
    // Frischer Duft zählt, wenn er stärker ist; schwächerer frischt den alten nur auf. So bleibt an jeder Stelle ablesbar, wie nah das Ziel ist.
    feld[c] = kraft > war ? war + (kraft - war) * 0.6 : war + (1 - war) * kraft * 0.004;
  }
  private wittere(feld: Float32Array, i: number, w: number): number {
    const x = this.x[i]! + SIN[w & MASKE]! * WITTERT, z = this.z[i]! + COS[w & MASKE]! * WITTERT, c = this.zelleBei(x, z), n = this.n;
    if (this.welt.frei[c] === 0) return -1;
    // Wo es voll ist, zieht es sie weniger hin: So weicht der Verkehr aus.
    return Math.max(feld[c]!, feld[c + 1]! * 0.96, feld[c - 1]! * 0.96, feld[c + n]! * 0.96, feld[c - n]! * 0.96) * (1 - 0.1 * Math.min(4, this.dichte[c]!));
  }

  /** Am Futter und im Nest dreht sie sich einmal im Kreis und schnuppert, wo es am stärksten weitergeht. Ohne das liefe jede den Weg zurück, den sie kam, auch wenn der andere kürzer ist. */
  private schnuppere(feld: Float32Array, i: number): number {
    const zurueck = (this.w[i]! + HALB) & MASKE; let best = 0.05, w = zurueck;
    for (let k = 0; k < 16; k++) for (const weit of [0.3, 0.55]) {
      const r = (zurueck + k * 64) & MASKE, x = this.x[i]! + SIN[r]! * weit, z = this.z[i]! + COS[r]! * weit, c = this.zelleBei(x, z);
      if (this.welt.frei[c] !== 0 && this.welt.frei[this.zelleBei((x + this.x[i]!) / 2, (z + this.z[i]!) / 2)] !== 0 && feld[c]! > best * 1.03) { best = feld[c]!; w = r; }
    }
    this.merkt[i] = best;
    return w;
  }

  private ziehe(i: number): void {
    const { x, z, w, lage, phase, warte, kontakt } = this;
    if (lage[i]! !== 0) { this.reise(i); return; }
    const c = this.zelleBei(x[i]!, z[i]!);
    if (this.welle[c] === this.takt && this.takt > 1 && this.alarm[i]! < 0.9) { this.alarm[i] = 1; warte[i] = 0; kontakt[i] = 0; if (this.beruf[i] === 1 && phase[i]! < 3) { this.tut[i] = 0; this.uebernimm(i); } }
    if (kontakt[i]! > 0) { kontakt[i]!--; return; }
    if (warte[i]! > 0) { warte[i]!--; if (warte[i] === 0 && this.tut[i]) { this.tut[i] = 0; this.fertig(i); } return; }
    let zu = w[i]!, tempo = TEMPO * (0.9 + 0.2 * ((i * 37) % 17) / 17) * (1 + 0.9 * this.alarm[i]!);
    if (this.last[i]! > 0) tempo *= 0.86;
    if (this.beruf[i] === 0) { const r = this.sammle(i); if (r < 0) return; zu = r; } else { const r = this.arbeite(i, c); if (r < 0) return; zu = r; }
    this.laufe(i, zu, tempo);
  }

  /** Dorthin, mit Rücksicht: ausweichen nach rechts, Fühler an Fühler, hinter Langsameren bremsen, an der Wand entlang. */
  private laufe(i: number, zu: number, tempo: number): void {
    const { x, z, w, wer } = this, vorn = this.zelleBei(x[i]! + SIN[w[i]!]! * 0.14, z[i]! + COS[w[i]!]! * 0.14), j = wer[vorn]!;
    if (j >= 0 && j !== i) {
      const gegen = Math.abs(wende(w[i]!, w[j]!));
      if (gegen > 320) {
        if (this.kontakt[j] === 0 && this.warte[j] === 0 && this.alarm[i] === 0 && this.wurf() < 0.16) this.begegne(i, j);
        zu = (zu + 130) & MASKE;
      } else if (gegen < 180) { tempo *= this.warte[j]! > 0 ? 0.35 : 0.55; zu = (zu + (((i ^ this.takt) & 8) ? 60 : -60)) & MASKE; }
      else zu = (zu + 90) & MASKE;
    }
    const d = wende(w[i]!, zu), hier = this.zelleBei(x[i]!, z[i]!);
    w[i] = (w[i]! + Math.max(-95, Math.min(95, d))) & MASKE;
    // Wer sich weit drehen muss, wird dabei langsamer.
    const v = tempo * SCHRITT * (Math.abs(d) > 200 ? 0.45 : 1);
    for (const k of [0, 90, -90, 190, -190, 300, -300]) {
      const r = (w[i]! + k) & MASKE, nx = x[i]! + SIN[r]! * v, nz = z[i]! + COS[r]! * v, q = this.zelleBei(nx, nz);
      // Wo schon eine steht, geht sie nur selten darüber: So entsteht Abstand, und an Engstellen ein Stau.
      if (q !== hier && this.dichte[q]! > 0 && this.offen(q) && this.wurf() < 0.86) continue;
      if (!this.offen(q)) { if (k === 0 && this.welt.frei[q] === 2 && this.beruf[i] === 0 && this.draenge(i)) return; continue; }
      if (this.welt.frei[q] === 2 && (this.last[i]! > 0 || this.futter[q]! > 0.08)) this.verkehr += 0.02;
      if (q !== hier) { this.dichte[hier] = Math.max(0, this.dichte[hier]! - 1); this.dichte[q]!++; }
      x[i] = nx; z[i] = nz; if (k) w[i] = (w[i]! + k * 0.5) & MASKE;
      return;
    }
    // Kein Platz: einen Schritt warten. Steht sie an einer Wand, dreht sie um.
    if (!this.offen(this.zelleBei(x[i]! + SIN[w[i]!]! * 0.09, z[i]! + COS[w[i]!]! * 0.09))) w[i] = (w[i]! + 400 + this.ganz(220)) & MASKE;
  }
  /** Sie stehen sich gegenüber und betasten sich. Wer satt ist, füttert; wer weiß, wo es etwas gibt, steckt an. */
  private begegne(i: number, j: number): void {
    const dauer = 4 + this.ganz(5);
    this.kontakt[i] = this.kontakt[j] = dauer;
    this.w[i] = richtung(this.x[j]! - this.x[i]!, this.z[j]! - this.z[i]!); this.w[j] = (this.w[i]! + HALB) & MASKE;
    for (const [a, b] of [[i, j], [j, i]] as const) {
      if (this.last[a] === LAST.honig && this.beruf[a] === 0 && this.beruf[b] === 1 && this.last[b] === 0) { this.last[b] = LAST.honig!; this.last[a] = 0; this.marke[a] = 1; return; }
      if (this.alarm[a]! > 0.3 && this.alarm[b] === 0) this.alarm[b] = this.alarm[a]! * 0.8;
    }
  }

  // ------------------------------------------------------------ Sammeln

  /** Wohin eine Sammlerin will; −1: Sie bleibt diesmal stehen. */
  private sammle(i: number): number {
    const { x, z, w, last, phase, marke } = this;
    if (phase[i] === 21) {
      // Sie kommt von der Brücke zurück ans Ufer.
      const dz = this.pz[i]! - z[i]!; if (Math.abs(dz) < 0.06) { phase[i] = 0; return w[i]!; }
      z[i] = z[i]! + Math.sign(dz) * Math.min(Math.abs(dz), 0.03); w[i] = dz > 0 ? 0 : HALB; return -1;
    }
    const traegt = last[i]! > 0, nest = this.welt.ziele[this.welt.nest]!, feld = traegt ? this.heim : this.futter;
    marke[i]! *= MATTER;
    this.dufte(traegt ? this.futter : this.heim, x[i]!, z[i]!, marke[i]!);
    if (traegt) {
      if (Math.hypot(x[i]! - nest.x, z[i]! - nest.z) < nest.r) { last[i] = 0; marke[i] = 1; w[i] = this.schnuppere(this.futter, i); this.irrt[i] = 0; this.ertrag.futter++; this.tut[i] = 1; this.warte[i] = 5 + this.ganz(8); this.reiz[0] = Math.max(0, this.reiz[0]! - REIZ.sammeln[1]); if (this.ganz(5) === 0) this.waehle(i); return -1; }
    } else {
      if (Math.hypot(x[i]! - nest.x, z[i]! - nest.z) < nest.r) marke[i] = 1;
      for (const q of this.quellen) {
        const dx = q.x - x[i]!, dz = q.z - z[i]!, d = Math.hypot(dx, dz), wo = q.schwer ? this.brocken : null;
        if (wo) {
          const bx = wo.x - x[i]!, bz = wo.z - z[i]!, e = Math.hypot(bx, bz);
          if (e < 0.24 && wo.traeger.length < TRAEGER_HOECHSTENS) { this.lage[i] = LAGE.brocken; this.platz[i] = wo.traeger.length; wo.traeger.push(i); return -1; }
          if (e < 0.55 && wo.traeger.length < TRAEGER_HOECHSTENS) return richtung(bx, bz);
        } else if (d < FASS) { q.menge--; last[i] = LAST.honig!; marke[i] = 1; this.irrt[i] = 0; this.px[i] = 0; w[i] = this.schnuppere(this.heim, i); this.tut[i] = 1; this.warte[i] = 6 + this.ganz(6); return -1; }
        else if (d < 0.6) return richtung(dx, dz);
      }
    }
    if (!traegt && i % 8 === 0 && this.welt.kundschaft) { const k = this.erkunde(i); if (k >= 0) return k; }
    const l = this.wittere(feld, i, w[i]! - SPREIZT), v = this.wittere(feld, i, w[i]!), r = this.wittere(feld, i, w[i]! + SPREIZT), best = Math.max(l, v, r);
    const irr = Math.round((this.wurf() - 0.5) * 110);
    // Wer mit Last zu lange keine Heimspur riecht, erinnert sich an den Weg.
    if (traegt) {
      const kennt = i % 4 === 0 && !!this.welt.kundschaft;
      if (best >= 0.02) this.irrt[i] = 0; else this.irrt[i]!++;
      // Jede vierte kennt den kurzen Heimweg. Steht sie damit zu lange vor der Lücke, nimmt sie den anderen.
      if (kennt || this.irrt[i]! > 40) { const h = (this.px[i]! < 50 ? this.kurz[this.welt.nest] ?? this.felder[this.welt.nest]!.hin : this.felder[this.welt.nest]!.hin)[this.zelleBei(x[i]!, z[i]!)]!; return h >= 0 ? (h + irr * 0.5) & MASKE : richtung(nest.x - x[i]!, nest.z - z[i]!); }
    }
    // Wer lange nichts findet, hört sich um, ob anderswo Hände fehlen.
    if (!traegt && ++this.irrt[i]! > 500) { this.irrt[i] = 0; if (this.welt.berufe) { this.waehle(i); if (this.beruf[i] !== 0) return w[i]!; } }
    if (best < 0) return (w[i]! + 300 + this.ganz(420)) & MASKE;
    // Unter ihrer Schwelle riecht sie nichts und sucht. Ein paar Kundschafterinnen lassen sich ohnehin nicht führen.
    if (best < 0.02 || (!traegt && i % 8 === 0)) { const frei = (v < 0 ? (l >= r ? -140 : 140) : 0); return (w[i]! + frei + irr * 1.6) & MASKE; }
    // Wird der Duft unter ihr dünner statt dicker, läuft sie verkehrt herum und dreht um. So finden sie an jeder Gabelung den stärkeren Ast, und das ist der kürzere.
    const n = this.n, c = this.zelleBei(x[i]!, z[i]!), hier = Math.max(feld[c]!, feld[c + 1]!, feld[c - 1]!, feld[c + n]!, feld[c - n]!), merkt = Math.max(hier, this.merkt[i]! * 0.992);
    this.merkt[i] = merkt;
    if (hier < merkt * DUENNER && this.wurf() < 0.3) { this.merkt[i] = hier; return (w[i]! + HALB + irr) & MASKE; }
    if (v >= l && v >= r) return (w[i]! + irr * 0.35) & MASKE;
    return (w[i]! + (l > r ? -SPREIZT : SPREIZT) + irr * 0.35) & MASKE;
  }
  /** Jede achte ist Kundschafterin: Sie kennt die Stadt, sucht sich eine Ecke aus und sieht dort nach. −1: Sie ist da und stöbert. */
  private erkunde(i: number): number {
    const orte = this.welt.kundschaft!, { px, pz } = this;
    // `px` zählt ab, wie lange sie noch stöbert, `pz` ist die Ecke.
    if (px[i]! <= 0) { px[i] = 110 + this.ganz(90); pz[i] = this.ganz(orte.length); }
    const name = orte[Math.abs(pz[i]! | 0) % orte.length]!, ziel = this.welt.ziele[name]!, h = (this.kurz[name] ?? this.felder[name]!.hin)[this.zelleBei(this.x[i]!, this.z[i]!)]!;
    if (h < 0 || Math.hypot(this.x[i]! - ziel.x, this.z[i]! - ziel.z) < ziel.r) { px[i]!--; return -1; }
    return (h + this.ganz(81) - 40) & MASKE;
  }
  /** Vor der Lücke. Es wird gedrängelt, und wenn genug da sind, hakt sich eine ein. */
  private draenge(i: number): boolean {
    const l = this.welt.luecke; if (!l) return false;
    // Wer trägt oder einer Spur folgt, drängelt; wer nur stöbert, geht wieder. Sonst risse die Brücke nie ab.
    this.drang += this.last[i]! > 0 || this.futter[this.zelleBei(this.x[i]!, this.z[i]!)]! > 0.1 ? 0.34 : i % 8 === 0 ? 0.04 : 0; if (this.last[i]! > 0) this.px[i]!++;
    const oben = this.z[i]! < (l.z0 + l.z1) / 2;
    if (this.drang > DRANG && this.wurf() < 0.3) {
      const nr = this.haken(oben);
      if (nr >= 0) { this.bruecke[nr] = i; this.lage[i] = LAGE.bruecke; this.platz[i] = nr; this.tut[i] = 0; this.zuletztHinueber = this.takt; /* Wer eine Weile dort hing, weiß nicht mehr, wie weit das Futter weg ist, und legt keine Spur mehr. */ this.marke[i] = 0; return true; }
    }
    if (this.wurf() < 0.82) { this.warte[i] = 2 + this.ganz(5); return true; }
    return false;
  }

  // ------------------------------------------------------------ Berufe

  /** Larven in Sicherheit bringen, solange Alarm ist, und danach wieder zurück. */
  private uebernimm(i: number): boolean {
    const { welt } = this; if (!welt.brutplatz || !welt.schutz) return false;
    const rettet = this.alarm[i]! > 0.25, holt = !rettet && this.unruhe < 0.03;
    if (!rettet && !holt) return false;
    let best = -1, weit = Infinity;
    for (let k = 0; k < this.larven.length; k++) { const l = this.larven[k]!; if (l.bei >= 0 || l.ort !== (rettet ? 0 : 2)) continue; const d = Math.hypot(l.x - this.x[i]!, l.z - this.z[i]!); if (d < weit) { weit = d; best = k; } }
    if (best < 0) return false;
    if (this.last[i] === LAST.larve) return false;
    this.larven[best]!.bei = i; this.larve[i] = best; this.mission[i] = rettet ? 1 : 2; this.phase[i] = 5; this.last[i] = 0; this.irrt[i] = 0;
    return true;
  }
  private arbeite(i: number, c: number): number {
    const { x, z, phase, welt } = this;
    if (phase[i]! >= 5) {
      const l = this.larven[this.larve[i]!]!, dx = l.x - x[i]!, dz = l.z - z[i]!, ziel = this.mission[i] === 1 ? welt.schutz! : welt.brutplatz!, name = this.mission[i] === 1 ? 'thron' : 'brut';
      if (phase[i] === 5) {
        if (Math.hypot(dx, dz) < 0.16 || ++this.irrt[i]! > 160) { l.ort = 1; this.last[i] = LAST.larve!; phase[i] = 6; return this.w[i]!; }
        const h = this.felder[this.mission[i] === 1 ? 'brut' : 'thron']!.hin[c]!; return Math.hypot(dx, dz) < 1 || h < 0 ? richtung(dx, dz) : h;
      }
      const h = this.felder[name]!.hin[c]!;
      const [zx, zz] = this.mission[i] === 1 ? [ziel.x + (l.heim[0] - welt.brutplatz!.x) * 0.8, ziel.z + (l.heim[1] - welt.brutplatz!.z) * 0.5 + 0.2] : l.heim, ex = zx - x[i]!, ez = zz - z[i]!, e = Math.hypot(ex, ez);
      l.x = x[i]!; l.z = z[i]!;
      if (e < 0.1 || (e < 0.6 && ++this.irrt[i]! > 200)) { l.x = zx; l.z = zz; l.ort = this.mission[i] === 1 ? 2 : 0; l.bei = -1; this.last[i] = 0; this.larve[i] = -1; phase[i] = 0; this.mission[i] = 0; this.uebernimm(i); return this.w[i]!; }
      return h < 0 || e < 0.7 ? richtung(ex, ez) : h;
    }
    const weg = WEGE[BERUFE[this.beruf[i]!] as Exclude<Beruf, 'sammeln'>], a = weg[this.schritt[i]!]!, wache = this.beruf[i] === 5 && this.alarm[i]! > 0.2, name = wache ? (i % 3 ? 'platz' : 'tor') : a.ort, ziel = welt.ziele[name]!, f = this.felder[name]!;
    if (phase[i] === 0) {
      if (f.hin[c]! >= 0 && Math.hypot(x[i]! - ziel.x, z[i]! - ziel.z) > ziel.r * 0.8) return (f.hin[c]! + Math.round((this.wurf() - 0.5) * 70)) & MASKE;
      const [px, pz] = a.art === 'aufzug' && !wache ? [welt.aufzug!.x - 0.27, welt.aufzug!.z - 0.05] : a.art === 'rohr' ? [welt.rohr!.zu.x, welt.rohr!.zu.z] : this.irgendwo(ziel);
      this.px[i] = px; this.pz[i] = pz; phase[i] = a.art === 'runde' && !wache ? 2 : 1; this.irrt[i] = 0;
    }
    if (phase[i] === 2) {
      // Im Bogen um den Sockel, alle gegen den Uhrzeiger, die Bahn schwankt ein wenig.
      const s = welt.statue!, dx = x[i]! - s.x, dz = z[i]! - s.z, d = Math.hypot(dx, dz), bahn = s.r + 0.2 + ((i * 7) % 5) * 0.055, um = richtung(dx, dz);
      if (++this.irrt[i]! > Math.max(24, a.tut / SCHRITT)) { phase[i] = 0; this.fertig(i); return this.w[i]!; }
      return (um + 256 + Math.max(-150, Math.min(150, Math.round((d - bahn) * 700)))) & MASKE;
    }
    const dx = this.px[i]! - x[i]!, dz = this.pz[i]! - z[i]!;
    if (Math.hypot(dx, dz) > 0.07 && ++this.irrt[i]! < 70) return richtung(dx, dz);
    phase[i] = 0;
    if (wache) { this.w[i] = richtung(-x[i]!, 1.5 - z[i]!); this.warte[i] = 10 + this.ganz(14); return -1; }
    if (a.art === 'aufzug') { this.lage[i] = LAGE.aufzug; this.phase[i] = 10; this.t[i] = 0; return -1; }
    if (a.art === 'rohr') { this.lage[i] = LAGE.rohr; this.t[i] = 0; return -1; }
    if (a.art === 'krone') { this.lage[i] = LAGE.statue; this.t[i] = 0; this.platz[i] = this.ganz(5); return -1; }
    this.tut[i] = 1; this.warte[i] = Math.max(2, Math.round((a.tut * (0.7 + this.wurf() * 0.6)) / SCHRITT));
    return -1;
  }
  /** Ein Arbeitsschritt ist getan. Am Ende des Wegs schaut sie, ob anderswo mehr liegen bleibt. */
  private fertig(i: number): void {
    const b = this.beruf[i]!; if (b === 0) return;
    const weg = WEGE[BERUFE[b] as Exclude<Beruf, 'sammeln'>], a = weg[this.schritt[i]!]!;
    if (a.dann) {
      if (a.dann === 'nichts') { const l = this.last[i]; if (l === LAST.erde) this.ertrag.erde++; else if (l === LAST.muell) this.ertrag.muell++; else if (l === LAST.bluete) this.ertrag.blueten++; }
      this.last[i] = LAST[a.dann];
    }
    this.reiz[b] = Math.max(0, this.reiz[b]! - REIZ[BERUFE[b]!][1]);
    if (b === 1 && this.uebernimm(i)) return;
    this.schritt[i] = (this.schritt[i]! + 1) % weg.length;
    if (this.schritt[i] === 0 && this.last[i] === 0 && b !== 5) this.waehle(i);
  }
  /** Reiz gegen eigene Schwelle, wie man es bei echten Ameisen beschreibt: Wen es wenig braucht, der geht zuerst. */
  private waehle(i: number): void {
    const n = BERUFE.length, b = this.beruf[i]!;
    let best = b, viel = 0;
    for (let k = 0; k < n; k++) { const da = this.welt.berufe?.[BERUFE[k]!] ?? 0; if (k === b || k === 5 || this.koepfe[k]! >= da * 1.5) continue; const s = this.reiz[k]!, h = this.hemmt[i * n + k]!, p = (s * s) / (s * s + h * h) - this.reiz[b]! * 0.2; if (p > viel) { viel = p; best = k; } }
    if (best !== b && this.koepfe[b]! > (this.welt.berufe?.[BERUFE[b]!] ?? 0) * 0.62 && this.wurf() < viel * 0.5) this.werde(i, best);
  }
  private werde(i: number, b: number): void {
    const n = BERUFE.length;
    // Was man tut, fällt einem danach leichter, das andere verlernt man.
    this.hemmt[i * n + this.beruf[i]!] = Math.min(1.5, this.hemmt[i * n + this.beruf[i]!]! + 0.2); this.hemmt[i * n + b] = Math.max(0.1, this.hemmt[i * n + b]! - 0.2);
    this.koepfe[this.beruf[i]!]!--; this.koepfe[b]!++; this.beruf[i] = b; this.schritt[i] = 0; this.phase[i] = 0; this.irrt[i] = 0; this.marke[i] = 0;
  }

  // ------------------------------------------------------------ Aufzug, Rohr, Statue, Brücke

  private reise(i: number): void {
    const { lage, t, welt, phase } = this;
    switch (lage[i]) {
      case LAGE.bruecke: {
        // Über die anderen hinweg an ihren Platz, dort hakt sie sich ein.
        const [zx, zz] = this.hakenOrt(this.platz[i]!), dx = zx - this.x[i]!, dz = zz - this.z[i]!, d = Math.hypot(dx, dz), s = Math.min(d, TEMPO * SCHRITT);
        if (this.phase[i] === 21) { lage[i] = 0; return; }
        if (d > 0.01) { this.x[i] = this.x[i]! + (dx / d) * s; this.z[i] = this.z[i]! + (dz / d) * s; this.w[i] = richtung(dx, dz); } else { this.tut[i] = 1; this.w[i] = Math.floor(this.platz[i]! / BREIT) < this.reihen / 2 ? 0 : HALB; }
        return;
      }
      case LAGE.brocken: { if (!this.brocken) lage[i] = 0; return; }
      case LAGE.rohr: {
        t[i] = t[i]! + SCHRITT / welt.rohr!.dauer;
        if (t[i]! >= 1) { const b = welt.ziele.brut!; lage[i] = 0; t[i] = 0; this.x[i] = this.vx[i] = b.x - 0.34; this.z[i] = this.vz[i] = b.z; this.fertig(i); }
        return;
      }
      case LAGE.statue: {
        // Neun Sekunden hinauf, oben polieren, wieder hinunter. Der Weg selbst gehört dem Bild.
        t[i] = t[i]! + SCHRITT / 34;
        if (t[i]! >= 1) { lage[i] = 0; t[i] = 0; this.fertig(i); }
        return;
      }
      default: {
        const a = welt.aufzug!, um = this.takt * SCHRITT, periode = 2 * (a.halt + a.faehrt), p = um % periode;
        if (phase[i] === 10) { if (p < a.halt * 0.8 && this.imTropfen() < 4) { phase[i] = 11; } }
        else if (phase[i] === 11) { t[i] = this.kabine(um); if (t[i] === 1) { lage[i] = LAGE.draussen; phase[i] = 12; this.warte[i] = Math.round((2 + this.wurf() * 5) / SCHRITT); this.last[i] = LAST.blatt!; } }
        else if (phase[i] === 12) { if (this.warte[i]! > 0) this.warte[i]!--; else if (p > a.halt + a.faehrt && p < 1.8 * a.halt + a.faehrt && this.imTropfen() < 4) { lage[i] = LAGE.aufzug; phase[i] = 13; t[i] = this.vt[i] = 1; } }
        else { t[i] = this.kabine(um); if (t[i] === 0) { lage[i] = 0; phase[i] = 0; this.fertig(i); } }
      }
    }
  }
  private imTropfen(): number { let n = 0; for (let i = 0; i < this.zahl; i++) if (this.lage[i] === LAGE.aufzug && (this.phase[i] === 11 || this.phase[i] === 13)) n++; return n; }
  /** Klettert sie gerade von der sich lösenden Brücke zurück ans Ufer? */
  kehrtUm(i: number): boolean { return this.phase[i] === 21; }
  /** Wartet sie noch vor dem Aufzug? */
  wartet(i: number): boolean { return this.lage[i] === LAGE.aufzug && this.phase[i] === 10; }
}
