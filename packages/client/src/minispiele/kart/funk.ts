/**
 * Kartrennen online: der Funk zwischen den Geräten (Schnitt 6, 06.12.2026).
 *
 * **Jedes Gerät fährt sein eigenes Kart** und funkt seinen Stand 15-mal je
 * Sekunde über das Gateway (`kartfunk`, am Modul vorbei). Die Bots fährt der
 * **Gastgeber**: der kleinste menschliche Sitz, von dem gerade Funk kommt.
 * Fällt er aus, übernimmt der nächste, ab dem Stand, den alle zuletzt sahen.
 *
 * **Fremde Karts** zeigt jedes Gerät mit `VERZUG` Verspätung zwischen den
 * zwei gefunkten Ständen davor und danach — so ruckelt nichts, auch wenn ein
 * Funk später kommt. Die Rennuhren der Geräte laufen nicht gleich (die
 * Ampel startet mit der Sicht, und die kommt nicht überall zugleich an);
 * deshalb schätzt jedes Gerät den Versatz zu jedem anderen aus den
 * Zeitstempeln des Funks und rechnet in dessen Uhr.
 *
 * **Items:** Wer zündet, funkt ein Ereignis; alle anderen zünden dasselbe
 * Item am fernen Kart nach, und das Geschoss fliegt auf jedem Gerät. Ob es
 * trifft, entscheidet nur das Gerät des Getroffenen (`treffen` lässt ferne
 * Karts in Ruhe) — sein Dreher kommt mit dem nächsten Funk zu allen.
 *
 * **Ziele** meldet jedes Gerät für sein Kart, und für Bots jedes Gerät, das
 * sie ankommen sieht; der Server nimmt die erste Meldung (game-kart).
 */

import { ITEMS, type Item, kreiselWerfen, zuenden } from './items';
import { reihenfolge } from './physik';
import type { Netzanschluss, Rennen } from './rennen';

/** Zahlen je Kart im Funk. Das Gateway deckelt bei acht Karts zu je 40. */
export const WERTE = 34;
/** So oft funkt ein Gerät (je Sekunde). */
const FUNK_HZ = 15;
/** Um so viel verspätet zeigt man fremde Karts (Sekunden): ein Funk Puffer plus Laufzeit. */
const VERZUG = 0.15;
/** So weit darf man über den letzten Funk hinaus weiterrechnen, bevor ein Kart stehen bleibt. */
const VORAUS_MAX = 0.3;
/** Ohne Funk so lange gilt ein Mensch als weg — dann fährt ein anderer die Bots. */
const STILLE = 3;
/** So lange hört ein Gerät zu Beginn auf Funk zu den Bots, bevor es sie selbst fährt (Sekunden). */
const LAUSCHEN = 0.5;
/** Kode im Ereignis für „einen Ball aus dem Dreier geworfen". */
const KREISEL = 9;

const LUFT = 1;
const GLEITER = 2;
const HUEPFER = 4;
const TRICKBONUS = 8;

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
    (k.luft ? LUFT : 0) | (k.gleiter ? GLEITER : 0) | (k.huepfer ? HUEPFER : 0) | (k.trickBonus ? TRICKBONUS : 0),
    r2(k.dreher),
    r2(k.trick),
    r2(k.quer),
    r2(k.weg),
    k.ziel === null ? -1 : r3(k.ziel),
    r2(k.rettung),
    r2(f.schild),
    f.kreisel,
    r2(f.sturm),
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
  f.sturm = w[20]!;
  f.regen = w[21]!;
  k.boden = w[22]!;
  k.index = w[23]!;
  k.neben = w[24]!;
  k.nebenIndex = w[25]!;
  k.rettungVon = { x: w[26]!, y: w[27]!, z: w[28]! };
  k.rettungNach = { x: w[29]!, y: w[30]!, z: w[31]!, rich: w[32]! };
  k.vy = 0;
}

export interface FunkUmgebung {
  /** Den Funk absetzen (useTable.sendeFunk). */
  funke(zeit: number, d: number[], e: number[][]): void;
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

  /** Eingehender Funk eines anderen Geräts (Sitz `von`). */
  empfange(r: Rennen, von: number, zeit: number, d: readonly number[], e: readonly (readonly number[])[] | undefined): void {
    this.gehoert.set(von, this.jetzt());
    const neu = zeit - r.zeit;
    this.versatzRoh.set(von, neu);
    const alt = this.versatz.get(von);
    // Gleitend schätzen; ein großer Sprung (verdeckter Tab, neue Ampel) setzt neu.
    this.versatz.set(von, alt === undefined || Math.abs(neu - alt) > 1 ? neu : alt + (neu - alt) * 0.05);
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

  vorher(r: Rennen): void {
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
      if (!f || !f.fern || kode === undefined) continue;
      if (kode === KREISEL) {
        f.kreisel = Math.max(1, f.kreisel);
        kreiselWerfen(r, sitz!, rueck === 1);
        continue;
      }
      const item = ITEMS[kode] as Item | undefined;
      if (!item) continue;
      f.item = item;
      f.vorrat = item === 'schneeball3' ? 3 : 1;
      f.itemDreh = 0;
      zuenden(r, sitz!, rueck === 1);
      const g = r.geschosse[r.geschosse.length - 1];
      if (item === 'wolke' && g?.art === 'wolke' && g.von === sitz && ziel !== undefined && ziel >= 0 && r.fahrer[ziel]) g.ziel = ziel;
      // Was beim Zünden am fernen Fahrer hängen blieb, überschreibt der nächste Funk.
      f.item = null;
      f.vorrat = 0;
    }
  }

  /** Setzt ein fernes Kart auf seinen Stand zur Zeit „jetzt minus VERZUG" in der Uhr seines Geräts. */
  private mische(r: Rennen, i: number): void {
    const liste = this.proben.get(i);
    if (!liste || liste.length === 0) return;
    const von = this.quelle.get(i) ?? i;
    const t = r.zeit + (this.versatz.get(von) ?? 0) - VERZUG;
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
    if (b === a || b.zeit <= a.zeit) {
      // Über den letzten Stand hinaus: kurz geradeaus weiterrechnen, dann stehen bleiben.
      const w = [...b.w];
      const vor = Math.max(0, Math.min(VORAUS_MAX, t - b.zeit));
      if (w[17]! <= 0) {
        w[1] = w[1]! + Math.cos(w[5]!) * w[6]! * vor;
        w[3] = w[3]! + Math.sin(w[5]!) * w[6]! * vor;
        w[15] = w[15]! + w[6]! * vor;
      }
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
    setze(r, w);
  }

  gezuendet(r: Rennen, i: number, item: Item | 'kreisel', rueck: boolean): void {
    const kode = item === 'kreisel' ? KREISEL : ITEMS.indexOf(item);
    if (kode < 0) return;
    // Die Regenwolke nimmt drüben dasselbe Ziel: Wer vorn liegt, kann auf zwei Geräten verschieden aussehen.
    const g = r.geschosse[r.geschosse.length - 1];
    const ziel = item === 'wolke' && g?.art === 'wolke' && g.von === i ? g.ziel : -1;
    this.ereignisse.push([i, kode, rueck ? 1 : 0, ziel]);
  }

  nachher(r: Rennen): void {
    this.rundenZaehlen(r);
    this.zieleMelden(r);
    const t = this.jetzt();
    // Ereignisse warten nicht auf den nächsten Takt des Funks: Ein Schneeball soll drüben gleich fliegen.
    if (t - this.letzterFunk < 1 / FUNK_HZ && this.ereignisse.length === 0) return;
    this.letzterFunk = t;
    const d: number[] = [];
    packe(r, this.ich, d);
    if (this.gastgeber()) r.fahrer.forEach((f, i) => i !== this.ich && f.bot && !f.fern && packe(r, i, d));
    this.umg.funke(r3(r.zeit), d, this.ereignisse.splice(0, 8));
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
      const folge = reihenfolge(r.fahrer.map((x) => x.kart)).filter((j) => r.fahrer[j]!.kart.ziel === null);
      this.umg.melde({ art: 'ziel', zeit: r3(ziel), runden, ...(i !== this.ich ? { fuer: i } : {}), rest: folge });
    });
  }
}
