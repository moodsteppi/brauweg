/**
 * Kartrennen online: der Funk zwischen den Geräten (Schnitt 6, 06.12.2026).
 *
 * **Jedes Gerät fährt sein eigenes Kart** und funkt seinen Stand 30-mal je
 * Sekunde (bis zum 08.12.2026: 15-mal) über das Gateway (`kartfunk`, am Modul
 * vorbei). Die Bots fährt der
 * **Gastgeber**: der kleinste menschliche Sitz, von dem gerade Funk kommt.
 * Fällt er aus, übernimmt der nächste, ab dem Stand, den alle zuletzt sahen.
 *
 * **Fremde Karts** zeigt jedes Gerät zu einem gemeinsamen Zeitpunkt: „jetzt
 * in der Uhr des Absenders, minus ein kleiner Puffer", zwischen den zwei
 * gefunkten Ständen davor und danach. Die Rennuhren der Geräte laufen nicht
 * gleich (die Ampel startet mit der Sicht, und die kommt nicht überall
 * zugleich an); deshalb schätzt jedes Gerät den Versatz zu jedem anderen aus
 * den Zeitstempeln des Funks und rechnet in dessen Uhr.
 *
 * **Netz-Ausgleich (08.12.2026).** Bis dahin steckte die ganze Laufzeit
 * Absender → Server (Amsterdam) → Empfänger im geschätzten Versatz, dazu kam
 * ein fester Verzug von 0,15 s: Jeder sah die anderen 0,2–0,35 s alt, und weil
 * auch der Platz aus dieser Sicht kam, zeigte jedes Gerät eine andere
 * Reihenfolge (Robin mit Freunden: „einer scheint vorne, ist es aber nicht").
 * Jetzt misst jedes Gerät seinen Ping per Echo am Server und funkt die halbe
 * Strecke (`l`) mit; der Empfänger rechnet beide Hälften in den Versatz ein.
 * Der Puffer folgt dem gemessenen Zittern (`puffer`), und was über den
 * letzten Funk hinausgeht, rechnet `voraus` entlang der Strecke hoch, nicht
 * geradeaus durch Kurven und Wände. Den Platz rechnet jedes Gerät aus dem
 * Fortschritt, den jedes Kart selbst funkt, hochgerechnet auf den
 * gemeinsamen Zeitpunkt (`rangStand`).
 *
 * **Items:** Wer zündet, funkt ein Ereignis; alle anderen zünden dasselbe
 * Item am fernen Kart nach, und das Geschoss fliegt auf jedem Gerät. Ob es
 * trifft, entscheidet nur das Gerät des Getroffenen (`treffen` lässt ferne
 * Karts in Ruhe) — sein Dreher kommt mit dem nächsten Funk zu allen.
 *
 * **Ziele** meldet jedes Gerät für sein Kart, und für Bots jedes Gerät, das
 * sie ankommen sieht; der Server nimmt die erste Meldung (game-kart).
 */

import { hupen } from './hupe';
import { ITEMS, type Item, beuteGeben, kreiselWerfen, zuenden } from './items';
import { rangfolge } from './physik';
import type { Netzanschluss, Rennen } from './rennen';
import { lageAuf, lageAufNebenweg, ortAufNebenweg, ortAufWeg } from './strecke';

/** Zahlen je Kart im Funk. Das Gateway deckelt bei acht Karts zu je 40. */
export const WERTE = 34;
/** So oft funkt ein Gerät (je Sekunde). Das Gateway lässt bis zu 40 durch (`KARTFUNK_ABSTAND_MS`). */
export const FUNK_HZ = 30;
/**
 * Mindestabstand zweier Funke, auch wenn ein Ereignis drängt (Sekunden). Ein Schneeball soll drüben gleich
 * fliegen, aber an einem 120-Hz-Bildschirm kämen sonst Funke im Abstand von 8 ms, und das Gateway bremst.
 */
const FUNK_MIN = 0.02;
/**
 * Puffer, um den fremde Karts hinter „jetzt“ gezeigt werden (Sekunden): das doppelte gemessene Zittern der
 * Funklaufzeit, in diesen Grenzen. Bis zum 08.12.2026 stand hier fest 0,15 s, und die Laufzeit kam noch dazu.
 */
const PUFFER_MIN = 0.015;
const PUFFER_MAX = 0.1;
/** So weit rechnet man über den letzten Funk hinaus entlang der Strecke weiter, dann bleibt das Kart stehen. */
const VORAUS_MAX = 0.25;
/** Abseits jeder Fahrbahn (quer über die Wiese) nur so weit: Dort weiß man nicht, wohin das Kart lenkt. */
const VORAUS_FREI = 0.1;
/** Für den Platz darf der Fortschritt so weit hochgerechnet werden (Sekunden über den letzten Funk). */
const RANG_VORAUS_MAX = 0.5;
/** So oft bittet ein Gerät den Server um ein Echo (Ping-Messung), in Sekunden. */
const ECHO_ABSTAND = 0.5;
/** Kommt zwischen zwei Funken eines Geräts mehr Zeit als diese, zählt das als Aussetzer (Sekunden). */
const LUECKE = 0.15;
/** Der Sprung beim Eintreffen eines neuen Funks klingt so schnell ab (Zeitkonstante, Sekunden). */
const GLATT = 0.1;
/** Größere Sprünge (Meter) werden nicht geglättet, sondern gesetzt: Dann stimmt etwas Grundsätzliches nicht. */
const GLATT_MAX = 3;
/** Ohne Funk so lange gilt ein Mensch als weg — dann fährt ein anderer die Bots. */
const STILLE = 3;
/** So lange hört ein Gerät zu Beginn auf Funk zu den Bots, bevor es sie selbst fährt (Sekunden). */
const LAUSCHEN = 0.5;
/** Kode im Ereignis für „einen Ball aus dem Dreier geworfen". */
const KREISEL = 9;
/** Kode im Ereignis für „gehupt" (hupe.ts). Ältere Geräte finden dazu kein Item und überspringen es. */
const HUPE = 10;
/** Kode im Ereignis für „die Möwe hat geklaut": `[dieb, KLAU, itemKode, vorrat]`, vom Gerät des Opfers. */
const KLAU = 11;
/**
 * Item ↔ Kode im Ereignis. Die ersten neun sind ihr Platz in `ITEMS` (so funken es auch ältere Geräte); die
 * Items vom 09.12.2026 bekommen 20 aufwärts, weil 9 bis 11 schon Kreisel, Hupe und Klau sind.
 */
export function itemKode(item: Item): number {
  const n = ITEMS.indexOf(item);
  return n < 9 ? n : 20 + n - 9;
}
export function itemAusKode(kode: number): Item | undefined {
  if (kode >= 0 && kode < 9) return ITEMS[kode];
  return kode >= 20 ? ITEMS[kode - 20 + 9] : undefined;
}

const LUFT = 1;
const GLEITER = 2;
const HUEPFER = 4;
const TRICKBONUS = 8;
/** Bauchrutscher: Die Restzeit steht im Sturm-Feld (ältere Geräte sehen ihn so als unverwundbar), dies sagt, welches. */
const RUTSCH = 16;
/** Wasserstrecke (09.12.2026): Das Kart taucht — die anderen sehen den Propeller. */
const TAUCHEN = 32;

const r2 = (v: number): number => Math.round(v * 100) / 100;
const r3 = (v: number): number => Math.round(v * 1000) / 1000;

/** Packt ein Kart (Sitz `i`) in `WERTE` Zahlen. */
export function packe(r: Rennen, i: number, aus: number[]): void {
  const f = r.fahrer[i]!;
  const k = f.kart;
  aus.push(
    i,
    r2(k.x),
    r2(k.y),
    r2(k.z),
    r3(k.rich),
    r3(k.fahrt),
    r2(k.tempo),
    k.drift,
    r2(k.ladung),
    r2(k.anlauf),
    r2(k.boost),
    (k.luft ? LUFT : 0) | (k.gleiter ? GLEITER : 0) | (k.huepfer ? HUEPFER : 0) | (k.trickBonus ? TRICKBONUS : 0) | (f.rutsch > 0 ? RUTSCH : 0) | (k.tauchen ? TAUCHEN : 0),
    r2(k.dreher),
    r2(k.trick),
    r2(k.quer),
    r2(k.weg),
    k.ziel === null ? -1 : r3(k.ziel),
    r2(k.rettung),
    r2(f.schild),
    f.kreisel,
    r2(Math.max(f.sturm, f.rutsch)),
    r2(f.regen),
    r2(k.boden),
    k.index,
    k.neben,
    k.nebenIndex,
    r2(k.rettungVon.x),
    r2(k.rettungVon.y),
    r2(k.rettungVon.z),
    r2(k.rettungNach.x),
    r2(k.rettungNach.y),
    r2(k.rettungNach.z),
    r3(k.rettungNach.rich),
    f.ansageUhr > 1.3 ? 1 : 0,
  );
}

/** Ein gefunkter Stand: Absenderzeit und die Zahlen eines Karts. */
interface Probe {
  zeit: number;
  w: number[];
}

/** Gleitend zwischen zwei Winkeln, über die kurze Seite. */
function winkelMisch(a: number, b: number, t: number): number {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

/** Felder, die zwischen zwei Ständen gemischt werden (Index im Funk). */
const GEMISCHT = [1, 2, 3, 6, 8, 9, 10, 12, 13, 14, 15, 17, 18, 20, 21, 22];

/** Setzt ein fernes Kart auf die Zahlen `w` (schon gemischt). */
function setze(r: Rennen, w: readonly number[]): void {
  const f = r.fahrer[w[0]!];
  if (!f) return;
  const k = f.kart;
  k.x = w[1]!;
  k.y = w[2]!;
  k.z = w[3]!;
  k.rich = w[4]!;
  k.fahrt = w[5]!;
  k.tempo = w[6]!;
  k.drift = Math.sign(w[7]!) as -1 | 0 | 1;
  k.ladung = w[8]!;
  k.anlauf = w[9]!;
  k.boost = w[10]!;
  const flags = w[11]!;
  k.luft = (flags & LUFT) !== 0;
  k.gleiter = (flags & GLEITER) !== 0;
  k.tauchen = (flags & TAUCHEN) !== 0;
  k.huepfer = (flags & HUEPFER) !== 0;
  k.trickBonus = (flags & TRICKBONUS) !== 0;
  k.dreher = w[12]!;
  k.trick = w[13]!;
  k.quer = w[14]!;
  k.weg = w[15]!;
  k.ziel = w[16]! < 0 ? null : w[16]!;
  k.rettung = w[17]!;
  f.schild = w[18]!;
  f.kreisel = w[19]!;
  f.sturm = (flags & RUTSCH) !== 0 ? 0 : w[20]!;
  f.rutsch = (flags & RUTSCH) !== 0 ? w[20]! : 0;
  f.regen = w[21]!;
  k.boden = w[22]!;
  k.index = w[23]!;
  k.neben = w[24]!;
  k.nebenIndex = w[25]!;
  k.rettungVon = { x: w[26]!, y: w[27]!, z: w[28]! };
  k.rettungNach = { x: w[29]!, y: w[30]!, z: w[31]!, rich: w[32]! };
  k.vy = 0;
}

/**
 * Ein gefunkter Stand `vor` Sekunden weitergerechnet. Bis zum 08.12.2026 ging das geradeaus in Fahrtrichtung,
 * 0,3 s lang. Bei 25 m/s sind das 7,5 m, und in einer Kurve stand das ferne Kart dann in der Wand. Jetzt
 * folgt es auf der Hauptstrecke der Fahrbahn: Der Weg längs wächst mit dem Tempo längs, der Abstand zur
 * Mitte mit dem Tempo quer, aber nicht über den Rand hinaus, und Richtung und Höhe drehen mit der Strecke.
 * Auf einem Nebenweg genauso, an seinem Ende weiter auf der Hauptstrecke. In der Luft geradeaus (dort
 * lenkt niemand), quer über eine Wiese nur kurz.
 */
export function voraus(r: Rennen, w0: readonly number[], vorRoh: number): number[] {
  const w = [...w0];
  const vor = Math.min(VORAUS_MAX, vorRoh);
  // In der Rettung (Möwe) bewegt sich nichts von selbst.
  if (!(vor > 0) || w[17]! > 0) return w;
  const tempo = w[6]!;
  const vx = Math.cos(w[5]!) * tempo;
  const vz = Math.sin(w[5]!) * tempo;
  const inLuft = (w[11]! & (LUFT | GLEITER)) !== 0;
  const nw = w[24]! >= 0 ? r.strecke.nebenwege[w[24]!] : undefined;
  if (!inLuft) {
    const l = nw ? lageAufNebenweg(nw, w[1]!, w[3]!, w[25]!, w[2]!) : lageAuf(r.strecke, w[1]!, w[3]!, w[23]!, w[2]!);
    // Nur nahe der Fahrbahn: Wer quer über eine Wiese abkürzt, dem folgt die Strecke nicht.
    if (Math.abs(l.quer) <= l.halb + 2) {
      const laengs = vx * l.tx + vz * l.tz;
      const quer = vx * -l.tz + vz * l.tx;
      const rand = Math.max(Math.abs(l.quer), l.halb - 0.8);
      const q = Math.max(-rand, Math.min(rand, l.quer + quer * vor));
      const ss = l.s + laengs * vor;
      const o = !nw ? ortAufWeg(r.strecke, ss, q) : ss <= nw.laenge ? ortAufNebenweg(nw, ss, q) : ortAufWeg(r.strecke, nw.sBis + (ss - nw.laenge), q);
      let dreh = Math.atan2(o.tz, o.tx) - Math.atan2(l.tz, l.tx);
      while (dreh > Math.PI) dreh -= Math.PI * 2;
      while (dreh < -Math.PI) dreh += Math.PI * 2;
      w[1] = o.x;
      w[2] = w[2]! + (o.y - l.y);
      w[3] = o.z;
      w[4] = w[4]! + dreh;
      w[5] = w[5]! + dreh;
      w[15] = w[15]! + laengs * vor;
      return w;
    }
  }
  const kurz = inLuft ? vor : Math.min(vor, VORAUS_FREI);
  w[1] = w[1]! + vx * kurz;
  w[3] = w[3]! + vz * kurz;
  w[15] = w[15]! + tempo * kurz;
  return w;
}

/** Stand der Verbindung für die Netz-Anzeige; alle Zeiten in ms. */
export interface NetzStand {
  ping: number | null;
  pingRoh: number | null;
  mitspieler: { sitz: number; alter: number | null; zittern: number; puffer: number; laufzeit: number | null; aussetzer: number }[];
}

export interface FunkUmgebung {
  /** Den Funk absetzen (useTable.sendeFunk); `extra` trägt die Bitte um ein Echo und die eigene Laufzeit (ms). */
  funke(zeit: number, d: number[], e: number[][], extra?: { echo?: number; l?: number }): void;
  /** Eine Aktion an das Modul (Ziel melden). */
  melde(aktion: { art: 'ziel'; zeit: number; runden: number[]; fuer?: number; rest: number[] }): void;
}

/**
 * Der Netzanschluss eines Online-Rennens. Der Bildschirm reicht eingehenden
 * Funk an `empfange` und hält `menschen`/`weg` aus der Sicht aktuell.
 */
export class Funk implements Netzanschluss {
  /** Menschliche Sitze laut Tisch (die übrigen sind Bots). */
  menschen: number[] = [];
  /** Sitze, die ausgestiegen sind — ihr Kart fährt dann der Gastgeber weiter. */
  weg = new Set<number>();
  /** Ziele, die der Server schon hat (aus der Sicht) — die meldet niemand mehr. */
  bekannt = new Set<number>();
  /** Bot-Sitze laut Tisch. Nur für sie nimmt der Server fremde Zielmeldungen an (ein Ausgestiegener zählt nicht). */
  bots = new Set<number>();

  private proben = new Map<number, Probe[]>();
  /** Absenderzeit minus eigene Zeit, je Sitz des Absenders. */
  private versatz = new Map<number, number>();
  /** Derselbe Versatz ungeglättet, aus dem jeweils letzten Funk: Maß für `uhrAngleichen`. */
  private versatzRoh = new Map<number, number>();
  /** Sitz eines Karts → Sitz des Geräts, das es zuletzt funkte. */
  private quelle = new Map<number, number>();
  /** Wann (eigene Uhr, performance.now) zuletzt Funk von diesem Gerät kam. */
  private gehoert = new Map<number, number>();
  private ereignisse: number[][] = [];
  private eingang: { von: number; e: number[] }[] = [];
  private letzterFunk = -Infinity;
  /** Je Sitz die Zeitpunkte, an denen er eine Runde vollendet hat (eigene Uhr). */
  private runden = new Map<number, number[]>();
  private gemeldet = new Set<number>();
  /** Stehen die Bots hier schon einmal auf einem gefunkten Stand (siehe `botsUebernehmbar`)? */
  private botsAufStand = false;
  /** Wann dieses Gerät zum ersten Mal fragte, wer Gastgeber ist. */
  private beginn: number | undefined;
  /** Gemessener Ping zum Server (hin und zurück, Sekunden), geglättet; null, solange kein Echo kam. */
  private ping: number | null = null;
  /** Der zuletzt gemessene Ping, ungeglättet (nur für die Netz-Anzeige). */
  private pingRoh: number | null = null;
  private letztesEcho = -Infinity;
  /** Laufzeit Absender → Server (Sekunden), wie der Absender sie mitfunkt. */
  private laufzeitVon = new Map<number, number>();
  /** Zittern der Funklaufzeit je Absender (mittlere Abweichung vom geglätteten Versatz, Sekunden). */
  private zittern = new Map<number, number>();
  /** Aussetzer je Absender: Lücken über `LUECKE` zwischen zwei Funken. */
  private aussetzer = new Map<number, number>();
  /** Rennuhr und Gerätezeit beim letzten Bild, damit ein Funk zwischen zwei Bildern die genaue Uhr bekommt. */
  private rahmen: { zeit: number; t: number } | null = null;
  /** Je fernem Kart: wo es zuletzt stand (ohne Glättung), wie schnell, der Glättungsrest und sein neuester Funk. */
  private gezeigt = new Map<number, { x: number; z: number; vx: number; vz: number; rz: number; kx: number; kz: number; neueste: number }>();

  constructor(
    private readonly ich: number,
    private readonly umg: FunkUmgebung,
    private readonly jetzt: () => number = () => performance.now() / 1000,
  ) {}

  /** Bin ich gerade der Gastgeber (fahre die Bots)? */
  gastgeber(): boolean {
    const t = this.jetzt();
    this.beginn ??= t;
    for (const s of this.menschen) {
      if (this.weg.has(s)) continue;
      if (s === this.ich) return this.botsUebernehmbar(t);
      const g = this.gehoert.get(s);
      // Ein kleinerer Sitz, von dem gerade Funk kommt, fährt die Bots. Hat man noch
      // nie von ihm gehört, gilt er anfangs als da — sonst führen in den ersten
      // Augenblicken zwei Geräte dieselben Bots.
      if (g === undefined ? t - this.beginn < STILLE : t - g < STILLE) return false;
    }
    return true;
  }

  /**
   * Darf dieses Gerät die Bots jetzt fahren? Lädt der kleinste Sitz spät
   * (06.12.2026), fährt längst ein anderes Gerät die Bots. Würde er sofort
   * übernehmen, schickte er sie aus seiner Startaufstellung neu los, und auf
   * allen Geräten sprängen sie zurück an den Start. Darum erst zuhören: Kommt
   * Funk zu den Bots, übernimmt er sie, sobald sie einmal auf dem gefunkten
   * Stand stehen; kommt keiner, nach `LAUSCHEN` (dann ist sonst niemand da).
   */
  private botsUebernehmbar(t: number): boolean {
    if (this.botsAufStand) return true;
    for (const b of this.bots) if (this.proben.has(b)) return false;
    return t - (this.beginn ?? t) >= LAUSCHEN;
  }

  /**
   * Eingehender Funk eines anderen Geräts (Sitz `von`); `l` ist dessen Laufzeit zum Server in ms, wenn er sie
   * mitfunkt.
   */
  empfange(r: Rennen, von: number, zeit: number, d: readonly number[], e: readonly (readonly number[])[] | undefined, l?: number): void {
    const t = this.jetzt();
    const zuletzt = this.gehoert.get(von);
    if (zuletzt !== undefined && t - zuletzt > LUECKE) this.aussetzer.set(von, (this.aussetzer.get(von) ?? 0) + 1);
    this.gehoert.set(von, t);
    if (l !== undefined) this.laufzeitVon.set(von, l / 1000);
    // Der Funk ist unterwegs gealtert, um die Strecke Absender → Server → hier. Ohne diesen Ausgleich steckte sie
    // im Versatz, und jedes Gerät sah die anderen um seine eigene Laufzeit verspätet: jedes ein anderes Bild.
    const neu = zeit - this.uhrJetzt(r) + this.laufzeit(von);
    this.versatzRoh.set(von, neu);
    const alt = this.versatz.get(von);
    // Gleitend schätzen; ein großer Sprung (verdeckter Tab, neue Ampel) setzt neu.
    if (alt === undefined || Math.abs(neu - alt) > 1) {
      this.versatz.set(von, neu);
    } else {
      this.versatz.set(von, alt + (neu - alt) * 0.05);
      const z = this.zittern.get(von) ?? 0.01;
      this.zittern.set(von, z + (Math.abs(neu - alt) - z) * 0.1);
    }
    for (let o = 0; o + WERTE <= d.length; o += WERTE) {
      const w = d.slice(o, o + WERTE);
      const sitz = w[0]!;
      if (sitz === this.ich || !r.fahrer[sitz]) continue;
      this.quelle.set(sitz, von);
      const liste = this.proben.get(sitz) ?? [];
      // Nur vorwärts: Ein älterer Stand nach einem neueren (zwei Quellen beim Gastgeberwechsel) zählt nicht.
      if (liste.length > 0 && liste[liste.length - 1]!.zeit >= zeit) continue;
      liste.push({ zeit, w });
      if (liste.length > 12) liste.shift();
      this.proben.set(sitz, liste);
    }
    for (const x of e ?? []) this.eingang.push({ von, e: [...x] });
  }

  /**
   * Holt die eigene Rennuhr nach, wenn sie hinter den anderen liegt.
   *
   * Jedes Gerät zählt seine Uhr selbst, ab der Ampel in seiner Sicht, und nur,
   * solange es zeichnet. Wer spät lädt, den Tab kurz verdeckt oder neu
   * verbindet, fuhr deshalb in einer eigenen, späteren Uhr und meldete eine
   * zu kleine Zielzeit (06.12.2026: Niklas lud spät und gewann). Jetzt
   * springt seine Uhr auf die der anderen: Er startet mit Rückstand, wie im
   * echten Rennen. Vorstellen geht nur vorwärts, und maßgeblich ist der
   * Median der anderen, damit ein einzelnes Gerät mit falscher Uhr nicht alle
   * mitzieht.
   */
  private uhrAngleichen(r: Rennen): void {
    const t = this.jetzt();
    const werte: number[] = [];
    // Ungeglättet: Der gleitende Versatz läuft einem großen Rückstand nur langsam nach,
    // und unter der Schwelle bliebe ein Rest von einer halben Sekunde stehen.
    for (const [von, v] of this.versatzRoh) {
      const g = this.gehoert.get(von);
      if (von === this.ich || this.weg.has(von) || g === undefined || t - g > STILLE) continue;
      werte.push(v);
    }
    if (werte.length === 0) return;
    werte.sort((a, b) => a - b);
    const mitte = werte[Math.floor(werte.length / 2)]!;
    // Unter einer halben Sekunde ist es Funklaufzeit und Bildtakt, kein Rückstand.
    if (mitte < 0.5) return;
    r.zeit += mitte;
    for (const [von, v] of this.versatz) this.versatz.set(von, v - mitte);
    for (const [von, v] of this.versatzRoh) this.versatzRoh.set(von, v - mitte);
  }

  /** Die Rennuhr dieses Geräts genau jetzt, auch zwischen zwei Bildern (höchstens 50 ms über das letzte hinaus). */
  private uhrJetzt(r: Rennen): number {
    if (!this.rahmen) return r.zeit;
    return this.rahmen.zeit + Math.max(0, Math.min(0.05, this.jetzt() - this.rahmen.t));
  }

  /** Laufzeit eines Funks von `von` bis hierher (Sekunden): seine Strecke zum Server plus meine. */
  private laufzeit(von: number): number {
    const meine = this.ping === null ? 0 : this.ping / 2;
    return (this.laufzeitVon.get(von) ?? meine) + meine;
  }

  /** Die Rennuhr des Geräts `von` jetzt (geschätzt). */
  private uhrVon(r: Rennen, von: number): number {
    return r.zeit + (this.versatz.get(von) ?? 0);
  }

  /** Um so viel hinter „jetzt“ zeigt man die Karts von `von` (Sekunden): genug, um sein Zittern aufzufangen. */
  private puffer(von: number): number {
    return Math.max(PUFFER_MIN, Math.min(PUFFER_MAX, 2 * (this.zittern.get(von) ?? PUFFER_MAX / 2)));
  }

  /** Das Echo des Servers auf einen eigenen Funk ist da (`wert` = Gerätezeit beim Absenden, ms). */
  echo(wert: number): void {
    const rtt = this.jetzt() - wert / 1000;
    // Ein Echo aus einer anderen Zeit (Seite neu geladen, neues Rennen) misst nichts.
    if (!(rtt >= 0 && rtt < 5)) return;
    this.pingRoh = rtt;
    this.ping = this.ping === null ? rtt : this.ping + (rtt - this.ping) * 0.2;
  }

  /**
   * Fortschritt eines Karts für die Rangfolge: ferne Karts aus ihrem eigenen neuesten Funk, auf „jetzt“ in der
   * Uhr ihres Geräts hochgerechnet, nicht aus der gezeigten Lage, die um den Puffer zurückliegt. So kommen alle
   * Geräte auf dieselbe Reihenfolge.
   */
  rangStand(r: Rennen, i: number): { weg: number; ziel: number | null } {
    const f = r.fahrer[i]!;
    const liste = f.fern ? this.proben.get(i) : undefined;
    const b = liste?.[liste.length - 1];
    if (!b) return f.kart;
    const ziel = b.w[16]! < 0 ? null : b.w[16]!;
    if (ziel !== null || b.w[17]! > 0) return { weg: b.w[15]!, ziel };
    const vor = Math.max(0, Math.min(RANG_VORAUS_MAX, this.uhrVon(r, this.quelle.get(i) ?? i) - b.zeit));
    return { weg: b.w[15]! + Math.max(0, b.w[6]!) * vor, ziel: null };
  }

  /** Was die Netz-Anzeige (nur staging) zeigt: Ping und je Mitspieler Alter, Zittern, Puffer, Laufzeit, Aussetzer (ms). */
  netzStand(): NetzStand {
    const t = this.jetzt();
    const ms = (v: number): number => Math.round(v * 1000);
    return {
      ping: this.ping === null ? null : ms(this.ping),
      pingRoh: this.pingRoh === null ? null : ms(this.pingRoh),
      mitspieler: this.menschen
        .filter((s) => s !== this.ich && !this.weg.has(s))
        .map((sitz) => {
          const g = this.gehoert.get(sitz);
          const lv = this.laufzeitVon.get(sitz);
          return {
            sitz,
            alter: g === undefined ? null : ms(t - g),
            zittern: ms(this.zittern.get(sitz) ?? 0),
            puffer: ms(this.puffer(sitz)),
            laufzeit: lv === undefined ? null : ms(lv),
            aussetzer: this.aussetzer.get(sitz) ?? 0,
          };
        }),
    };
  }

  vorher(r: Rennen): void {
    this.rahmen = { zeit: r.zeit, t: this.jetzt() };
    this.uhrAngleichen(r);
    const gast = this.gastgeber();
    r.fahrer.forEach((f, i) => {
      if (i === this.ich) {
        f.fern = false;
        return;
      }
      // Wer ausgestiegen ist, fährt als Bot weiter — beim Gastgeber.
      if (this.weg.has(i)) f.bot = true;
      f.fern = !(f.bot && gast);
      if (f.fern) this.mische(r, i);
      if (f.fern && this.bots.has(i) && this.proben.has(i)) this.botsAufStand = true;
    });
    // Nachgezündete Items der anderen.
    for (const { e } of this.eingang.splice(0)) {
      const [sitz, kode, rueck, ziel] = e;
      const f = sitz === undefined ? undefined : r.fahrer[sitz];
      // Die Beute der Möwe: Nur das Gerät, das den Dieb fährt, legt sie ihm ins Fach.
      if (kode === KLAU) {
        const beute = rueck === undefined ? undefined : itemAusKode(rueck);
        if (f && !f.fern && beute) beuteGeben(r, sitz!, beute, ziel ?? 1);
        continue;
      }
      if (!f || !f.fern || kode === undefined) continue;
      if (kode === HUPE) {
        hupen(r, sitz!, false);
        continue;
      }
      if (kode === KREISEL) {
        f.kreisel = Math.max(1, f.kreisel);
        kreiselWerfen(r, sitz!, rueck === 1);
        continue;
      }
      const item = itemAusKode(kode);
      if (!item) continue;
      f.item = item;
      f.vorrat = item === 'schneeball3' ? 3 : 1;
      f.itemDreh = 0;
      zuenden(r, sitz!, rueck === 1);
      const g = r.geschosse[r.geschosse.length - 1];
      // Regenwolke und Möwe nehmen dasselbe Ziel wie beim Werfer.
      if ((item === 'wolke' || item === 'moewe') && g?.art === item && g.von === sitz && ziel !== undefined && ziel >= 0 && r.fahrer[ziel]) g.ziel = ziel;
      // Was beim Zünden am fernen Fahrer hängen blieb, überschreibt der nächste Funk.
      f.item = null;
      f.vorrat = 0;
    }
  }

  /** Setzt ein fernes Kart auf seinen Stand zur Zeit „jetzt minus Puffer“ in der Uhr seines Geräts. */
  private mische(r: Rennen, i: number): void {
    const liste = this.proben.get(i);
    if (!liste || liste.length === 0) return;
    const von = this.quelle.get(i) ?? i;
    const t = this.uhrVon(r, von) - this.puffer(von);
    let a = liste[0]!;
    let b = a;
    for (const p of liste) {
      if (p.zeit <= t) a = p;
      if (p.zeit >= t) {
        b = p;
        break;
      }
      b = p;
    }
    const neueste = liste[liste.length - 1]!.zeit;
    if (b === a || b.zeit <= a.zeit) {
      // Über den letzten Stand hinaus: entlang der Strecke weiterrechnen, dann stehen bleiben.
      const w = voraus(r, b.w, t - b.zeit);
      this.glaette(r, i, w, neueste, false);
      setze(r, w);
      return;
    }
    const u = Math.max(0, Math.min(1, (t - a.zeit) / (b.zeit - a.zeit)));
    // Sprünge (Rettung, Möwe, Startaufstellung) nicht mischen, sonst fliegt das Kart quer über die Karte.
    const sprung = (a.w[1]! - b.w[1]!) ** 2 + (a.w[3]! - b.w[3]!) ** 2 > 20 ** 2;
    const w = [...(u < 0.5 || sprung ? a.w : b.w)];
    if (!sprung) {
      for (const j of GEMISCHT) w[j] = a.w[j]! + (b.w[j]! - a.w[j]!) * u;
      w[4] = winkelMisch(a.w[4]!, b.w[4]!, u);
      w[5] = winkelMisch(a.w[5]!, b.w[5]!, u);
    }
    this.glaette(r, i, w, neueste, sprung);
    setze(r, w);
  }

  /**
   * Kommt ein neuer Funk, springt das hochgerechnete Kart ein Stück (es hat anders gelenkt als vermutet). Statt
   * zu springen, behält es den Rest als Versatz, der in `GLATT` abklingt. Geglättet wird nur dieser Sprung,
   * nicht die Fahrt selbst: sonst liefe das Kart wieder hinterher.
   */
  private glaette(r: Rennen, i: number, w: number[], neueste: number, sprung: boolean): void {
    const g = this.gezeigt.get(i);
    let kx = 0;
    let kz = 0;
    if (g && !sprung && w[17]! <= 0) {
      const dt = Math.max(0, Math.min(0.1, r.zeit - g.rz));
      const abkling = Math.exp(-dt / GLATT);
      kx = g.kx * abkling;
      kz = g.kz * abkling;
      if (neueste !== g.neueste) {
        // Wo es ohne den neuen Funk jetzt stünde, minus wo es mit ihm steht.
        kx += g.x + g.vx * dt - w[1]!;
        kz += g.z + g.vz * dt - w[3]!;
      }
      if (kx * kx + kz * kz > GLATT_MAX * GLATT_MAX) {
        kx = 0;
        kz = 0;
      }
    }
    this.gezeigt.set(i, { x: w[1]!, z: w[3]!, vx: Math.cos(w[5]!) * w[6]!, vz: Math.sin(w[5]!) * w[6]!, rz: r.zeit, kx, kz, neueste });
    w[1] = w[1]! + kx;
    w[3] = w[3]! + kz;
  }

  gezuendet(r: Rennen, i: number, item: Item | 'kreisel', rueck: boolean): void {
    const kode = item === 'kreisel' ? KREISEL : itemKode(item);
    if (kode < 0) return;
    // Regenwolke und Möwe nehmen drüben dasselbe Ziel: Wer vorn liegt, kann auf zwei Geräten verschieden aussehen.
    const g = r.geschosse[r.geschosse.length - 1];
    const ziel = (item === 'wolke' || item === 'moewe') && g?.art === item && g.von === i ? g.ziel : -1;
    this.ereignisse.push([i, kode, rueck ? 1 : 0, ziel]);
  }

  gehupt(_r: Rennen, i: number): void {
    this.ereignisse.push([i, HUPE, 0, -1]);
  }

  geklaut(_r: Rennen, dieb: number, item: Item, vorrat: number): void {
    this.ereignisse.push([dieb, KLAU, itemKode(item), vorrat]);
  }

  nachher(r: Rennen): void {
    this.rundenZaehlen(r);
    this.zieleMelden(r);
    const t = this.jetzt();
    // Ereignisse warten nicht auf den nächsten Takt des Funks: Ein Schneeball soll drüben gleich fliegen.
    // Eine Spur Nachsicht (3 ms): Bei 60 Bildern je Sekunde liegt das zweite Bild um Rundungsbreite vor 1/30 s,
    // und ohne sie käme der Funk erst mit dem dritten, also nur 20-mal je Sekunde.
    const seit = t - this.letzterFunk;
    if (seit < 1 / FUNK_HZ - 0.003 && (this.ereignisse.length === 0 || seit < FUNK_MIN)) return;
    // Im festen Takt weiterzählen statt ab jetzt: Bei 35 Bildern je Sekunde käme sonst nur jedes zweite Bild
    // dran (17-mal je Sekunde, im Test gemessen). Nach einer langen Pause und nach einem vorgezogenen Funk
    // (Ereignis) beginnt der Takt neu.
    this.letzterFunk = seit > 2 / FUNK_HZ || seit < 1 / FUNK_HZ - 0.003 ? t : this.letzterFunk + 1 / FUNK_HZ;
    const d: number[] = [];
    packe(r, this.ich, d);
    if (this.gastgeber()) r.fahrer.forEach((f, i) => i !== this.ich && f.bot && !f.fern && packe(r, i, d));
    const extra: { echo?: number; l?: number } = {};
    if (this.ping !== null) extra.l = Math.round(this.ping * 500);
    if (t - this.letztesEcho >= ECHO_ABSTAND) {
      this.letztesEcho = t;
      extra.echo = Math.round(t * 10_000) / 10;
    }
    this.umg.funke(r3(r.zeit), d, this.ereignisse.splice(0, 8), extra);
  }

  private rundenZaehlen(r: Rennen): void {
    const L = r.strecke.laenge;
    r.fahrer.forEach((f, i) => {
      const liste = this.runden.get(i) ?? [];
      const voll = Math.floor(f.kart.weg / L);
      // Jede vollendete Runde einmal, mit der Zeit, zu der sie hier gesehen wurde.
      while (liste.length < voll && liste.length < r.strecke.plan.runden) liste.push(r.zeit);
      this.runden.set(i, liste);
    });
  }

  private zieleMelden(r: Rennen): void {
    r.fahrer.forEach((f, i) => {
      const ziel = f.kart.ziel;
      if (ziel === null || this.gemeldet.has(i) || this.bekannt.has(i)) return;
      // Menschen meldet nur ihr eigenes Gerät, Bots jeder, der sie ankommen sieht.
      if (i !== this.ich && !this.bots.has(i)) return;
      this.gemeldet.add(i);
      const n = r.strecke.plan.runden;
      const marken = (this.runden.get(i) ?? []).slice(0, n - 1);
      // Rundenzeiten aus den gesehenen Marken; die letzte schließt auf die gemeldete Zielzeit,
      // damit die Summe stimmt (der Server prüft sie). Fehlt eine Marke (spät zugeschaltet), gleichmäßig.
      const runden: number[] = [];
      if (marken.length === n - 1) {
        let vorher = 0;
        for (const m of marken) {
          runden.push(r3(m - vorher));
          vorher = m;
        }
      } else for (let k = 0; k < n - 1; k += 1) runden.push(r3(ziel / n));
      runden.push(r3(ziel - runden.reduce((a, b) => a + b, 0)));
      const folge = rangfolge(r).filter((j) => r.fahrer[j]!.kart.ziel === null);
      this.umg.melde({ art: 'ziel', zeit: r3(ziel), runden, ...(i !== this.ich ? { fuer: i } : {}), rest: folge });
    });
  }
}
