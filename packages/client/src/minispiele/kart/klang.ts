/**
 * Klang des Kartrennens, gerechnet statt geladen: Motoren mit Gängen und
 * Turbo, Drift-Quietschen und -Funken, Schub, Ampel, Items, Treffer, Wand,
 * Schanze und Landung, Runden, Ziel — dazu Musik und Hintergrund je Welt.
 *
 * Warum WebAudio-Synthese statt Dateien: Es gibt im Klangsatz keine
 * Kart-Töne (docs/KLANG.md), das Klangwerkzeug liegt nur auf dem Mac, und ein
 * selbst ausgedachtes Wandelskript wäre der stille Konventionsbruch, vor dem
 * CLAUDE.md warnt. Robin wollte die Musik ohnehin „selbst komponiert per
 * Code" (06.12.2026). Und das iOS-Bundle bleibt so, wie es ist: kein Byte Audio.
 *
 * Aufteilung (seit dem 08.12.2026):
 * - `klangweg.ts`: der AudioContext, die Regler-Wege, Selbstheilung, `ton`/`rausch`
 * - `klangmotor.ts`: Motorprofile je Fahrer, Getriebe, Lader, Schubflamme
 * - `klangmusik.ts`: Stücke und Besetzungen je Welt, der Sequencer
 * - `klangwelt.ts`: Hintergrund je Welt (Vögel, Wellen, Tropfen …)
 * - hier: die Einzelklänge und die Wache, die das Rennen liest
 *
 * Lautstärke folgt den Reglern der Plattform (`brauweg.klang`): Töne und
 * Hintergrund dem Sound-Regler, die Musik dem Musik-Regler. Steht beides auf
 * 0, entsteht gar kein AudioContext. Die Hintergrundmusik der Plattform
 * schweigt, solange das Rennen läuft (`musikAn(false)`).
 */

import { holeEinstellungen, musikAn } from '../../klang';
import { hupZaehler } from './hupe';
import { rundeVon, stufe } from './physik';
import type { Item } from './items';
import type { Fahrer, Rennen } from './rennen';
import { Motor, MOTOREN, type Motorlage, motorFuer, tempoAnteil } from './klangmotor';
import { MUSIK, type Besetzungsname, besetzungFuer, Spielleute, stueckWaehlen } from './klangmusik';
import { Umgebung, weltGeraeusche } from './klangwelt';
import { gestenWecker, kontext, mitLeihweg, rausch, rauschBett, ton, wachHalten, weg } from './klangweg';

/**
 * Aus einer Nutzergeste heraus aufrufen (Los-/Bereit-Knopf): iOS und Chrome
 * starten einen AudioContext sonst stumm. Seit dem 08.12.2026 nicht mehr der
 * einzige Weg — die Wache weckt ihn auch selbst (klangweg.ts).
 */
export function klangWecken(): void {
  kontext();
}

// ---------------------------------------------------------------------------
// Einzelne Klänge
// ---------------------------------------------------------------------------

type Wandart = 'stroh' | 'fels' | 'holz' | 'wolke';

/**
 * Blech für Ansagen und Fanfaren: Sägezahn durch einen Tiefpass, der beim Anblasen aufgeht — so klingt es nach
 * Trompete statt nach Piepser. Zwei leicht verstimmte Stimmen machen es breiter.
 */
function blech(frequenz: number, dauer: number, laut: number, verz = 0): void {
  const k = weg.ktx;
  if (!k || !weg.sfx || laut <= 0) return;
  const t = k.currentTime + verz;
  const f = k.createBiquadFilter();
  f.type = 'lowpass';
  f.Q.value = 2;
  f.frequency.setValueAtTime(frequenz * 1.2, t);
  f.frequency.exponentialRampToValueAtTime(Math.min(9000, frequenz * 5), t + 0.05);
  f.frequency.exponentialRampToValueAtTime(Math.min(6000, frequenz * 3), t + Math.max(0.08, dauer));
  const g = k.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(laut, t + 0.025);
  g.gain.setValueAtTime(laut * 0.8, t + Math.max(0.03, dauer - 0.06));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dauer + 0.08);
  f.connect(g).connect(weg.sfx);
  for (const v of [0.996, 1.004]) {
    const o = k.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(frequenz * v, t);
    o.connect(f);
    o.start(t);
    o.stop(t + dauer + 0.1);
  }
}

/** Pauke für Fanfaren: tiefer Sinus mit Fall, dazu ein Schlag Rauschen. */
function pauke(frequenz: number, verz: number, laut = 0.3): void {
  ton(frequenz, 0.5, laut, 'sine', verz, frequenz * 0.8);
  rausch(0.08, laut * 0.4, 'lowpass', 900, verz);
}

/** Wie ein Ziel klingt: Sieg, Mittelfeld oder hinten (aber freundlich). */
export type Zielart = 'sieg' | 'mitte' | 'hinten';

/** Platz 1 ist der Sieg, bis zur vorderen Hälfte Mittelfeld, dahinter „hinten“. Allein im Rennen: Sieg. */
export function zielArt(platz: number, fahrer: number): Zielart {
  if (platz <= 1) return 'sieg';
  return platz <= Math.max(2, Math.ceil(fahrer / 2)) ? 'mitte' : 'hinten';
}

/**
 * Hupe je Motor (09.12.2026): Zwei Töne zugleich wie eine echte Autohupe, je Motor andere — der Traktor tief und
 * lang, der Flitzer hell, das Zweitakt-Mofa zweimal kurz, die Turbine gleitet nach oben.
 */
const HUPEN: Record<string, { toene: readonly number[]; dauer: number; welle: OscillatorType; mal?: number; gleit?: number }> = {
  flitzer: { toene: [740, 932], dauer: 0.3, welle: 'square' },
  zweitakt: { toene: [880, 1109], dauer: 0.12, welle: 'square', mal: 2 },
  bollern: { toene: [370, 466], dauer: 0.45, welle: 'sawtooth' },
  renner: { toene: [523, 659], dauer: 0.32, welle: 'sawtooth' },
  traktor: { toene: [233, 294], dauer: 0.6, welle: 'sawtooth' },
  turbine: { toene: [988, 1245], dauer: 0.35, welle: 'triangle', gleit: 1.25 },
};

export const KLANG = {
  /**
   * Countdown: ein Ton je Sekunde, `rest` Sekunden vor dem Start. Wie lang der Countdown ist, entscheidet das Rennen
   * (`COUNTDOWN`, ab 09.12.2026 fünf) — die letzten drei klingen voll, die davor leiser und tiefer, damit man hört,
   * wann es ernst wird.
   */
  zaehlen: (rest: number) => {
    if (rest > 3) {
      ton(392, 0.16, 0.16, 'square');
      return;
    }
    ton(523, 0.22, 0.25, 'square');
    ton(1047, 0.12, 0.05, 'sine');
  },
  ampel: () => KLANG.zaehlen(3),
  los: () => {
    ton(1047, 0.5, 0.25, 'square');
    ton(1568, 0.5, 0.1, 'triangle');
    blech(523, 0.45, 0.06);
  },
  /** Hupen mit dem Klang des Motors; `laut` fällt mit dem Abstand. */
  hupe: (motor: string, laut = 1) => {
    const h = HUPEN[motor] ?? HUPEN.flitzer!;
    for (let m = 0; m < (h.mal ?? 1); m += 1)
      for (const f of h.toene) ton(f, h.dauer, 0.09 * laut, h.welle, m * (h.dauer + 0.06), h.gleit ? f * h.gleit : undefined);
  },
  /** Drift-Stufe erreicht: blau, orange, lila — immer höher. */
  stufe: (s: number) => {
    const f = [880, 1175, 1568][Math.min(2, s)]!;
    ton(f, 0.18, 0.18, 'triangle');
    ton(f * 2, 0.12, 0.06, 'sine', 0.03);
  },
  /** Ein Funke unter dem driftenden Kart: kurzes, sehr helles Knistern, mit der Stufe heller. */
  funke: (s: number) => rausch(0.018, 0.05 + 0.025 * s, 'highpass', 6000 + s * 1200),
  schub: (stark: boolean) => {
    rausch(stark ? 0.7 : 0.45, 0.32, 'bandpass', 500, 0, 3200, 1.2);
    ton(110, stark ? 0.6 : 0.4, 0.18, 'sawtooth', 0, 260);
  },
  /** Hochgeschaltet: das Klacken im Getriebe; mit Lader zischt das Abblasventil. */
  hochschalten: (turbo: boolean) => {
    rausch(0.03, 0.09, 'bandpass', 2600, 0, undefined, 2);
    if (turbo) rausch(0.35, 0.09, 'highpass', 3200, 0.02, 7000, 0.7);
  },
  /** Hart heruntergeschaltet (Bremse, Wand): ein paar Fehlzündungen im Auspuff. */
  fehlzuendung: () => {
    const n = 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < n; i += 1) {
      const v = i * 0.07 + Math.random() * 0.03;
      rausch(0.05, 0.16, 'lowpass', 900, v);
      ton(75, 0.05, 0.1, 'square', v, 50);
    }
  },
  sprung: () => ton(260, 0.18, 0.12, 'triangle', 0, 520),
  /** Landung: nach einem Hüpfer nur ein Tupfer, nach Schanze oder Kante ein Wumms mit Federknarzen. */
  landen: (stark: boolean) => {
    if (!stark) {
      rausch(0.08, 0.1, 'lowpass', 320);
      return;
    }
    rausch(0.3, 0.4, 'lowpass', 240);
    ton(72, 0.22, 0.25, 'sine', 0, 40);
    ton(190, 0.16, 0.035, 'sawtooth', 0.06, 140);
  },
  /** Trick in der Luft: ein Fauchen, das nach oben dreht. */
  trick: () => {
    rausch(0.28, 0.15, 'bandpass', 700, 0, 2600, 2);
    ton(620, 0.16, 0.07, 'triangle', 0.1, 1250);
  },
  schirm: () => {
    for (let i = 0; i < 3; i += 1) rausch(0.08, 0.18, 'bandpass', 900, i * 0.07, undefined, 2);
    ton(392, 0.25, 0.1, 'triangle', 0.18, 587);
  },
  moewe: () => {
    ton(1300, 0.22, 0.12, 'sawtooth', 0, 850);
    ton(1250, 0.26, 0.12, 'sawtooth', 0.28, 800);
  },
  /** Kanone der Wolkeninsel: Donnerschlag, dann pfeift man durch die Luft. */
  kanone: () => {
    ton(62, 0.6, 0.5, 'sine', 0, 30);
    rausch(0.8, 0.45, 'lowpass', 900, 0, 100);
    ton(1800, 1.3, 0.04, 'sine', 0.25, 600);
  },
  /** In die Wand gekracht — je Welt ein anderes Material. */
  krach: (art: Wandart, staerke: number) => {
    const s = Math.max(0.3, Math.min(1, staerke));
    ton(90, 0.25, 0.32 * s, 'sine', 0, 45);
    if (art === 'stroh') {
      rausch(0.3, 0.26 * s, 'lowpass', 1200, 0, 300);
      rausch(0.3, 0.08 * s, 'highpass', 4000, 0.03);
    } else if (art === 'fels') {
      rausch(0.22, 0.3 * s, 'bandpass', 900, 0, 400, 1.5);
      for (let i = 0; i < 4; i += 1) rausch(0.03, 0.08 * s, 'highpass', 3500, 0.05 + i * 0.05 + Math.random() * 0.03);
    } else if (art === 'holz') {
      ton(320, 0.14, 0.22 * s, 'triangle', 0, 220);
      ton(470, 0.1, 0.12 * s, 'triangle', 0.01, 330);
      rausch(0.12, 0.15 * s, 'bandpass', 1500, 0, undefined, 2);
    } else {
      rausch(0.4, 0.22 * s, 'lowpass', 500, 0, 150);
    }
  },
  /** Eiswürfel eingesammelt: helles Glitzern nach oben. */
  wuerfel: () => {
    [988, 1319, 1760].forEach((f, i) => ton(f, 0.14, 0.12, 'triangle', i * 0.05));
  },
  roulette: () => ton(1400 + Math.random() * 400, 0.04, 0.05, 'square'),
  itemDa: () => {
    ton(1568, 0.25, 0.14, 'triangle');
    ton(2093, 0.3, 0.08, 'sine', 0.06);
  },
  werfen: () => rausch(0.18, 0.22, 'bandpass', 1400, 0, 500, 1.5),
  rakete: () => {
    rausch(0.9, 0.28, 'bandpass', 700, 0, 2600, 1);
    ton(196, 0.8, 0.12, 'sawtooth', 0, 392);
  },
  oel: () => {
    rausch(0.3, 0.3, 'lowpass', 600, 0, 150);
    ton(180, 0.2, 0.12, 'sine', 0, 90);
  },
  eisring: () => {
    [1568, 2093, 2637, 3136].forEach((f, i) => ton(f, 0.5, 0.06, 'sine', i * 0.04));
  },
  qualleWurf: () => ton(330, 0.3, 0.12, 'triangle', 0, 660),
  quallePlatzt: (laut: number) => {
    ton(160, 0.25, 0.3 * laut, 'sine', 0, 60);
    rausch(0.25, 0.25 * laut, 'bandpass', 1800, 0, 400, 2);
  },
  wolke: () => ton(220, 0.35, 0.1, 'triangle', 0, 165),
  donner: () => {
    rausch(1.4, 0.4, 'lowpass', 300, 0, 80);
    rausch(0.3, 0.2, 'lowpass', 900, 0.05, 200);
  },
  sturm: () => {
    rausch(1.6, 0.25, 'bandpass', 400, 0, 1800, 3);
    rausch(1.6, 0.18, 'bandpass', 900, 0.1, 300, 4);
  },
  /** Bauchrutscher: ein Wusch übers Eis, darüber ein frohes Quieken nach oben. */
  rutscher: () => {
    rausch(1.2, 0.24, 'bandpass', 2400, 0, 900, 2);
    ton(700, 0.22, 0.12, 'square', 0.05, 1400);
  },
  /** Schneegestöber: hohes Pfeifen mit Glitzern. */
  gestoeber: () => {
    rausch(1.4, 0.22, 'highpass', 3000, 0, 1200, 1);
    [2637, 3136, 3520].forEach((f, i) => ton(f, 0.3, 0.04, 'sine', 0.1 + i * 0.08));
  },
  /** Sprungfeder: Boing. */
  feder: () => {
    ton(160, 0.4, 0.22, 'sine', 0, 640);
    ton(320, 0.3, 0.08, 'triangle', 0.02, 1100);
  },
  /** Getroffen: Pinguin-Quietschen nach unten, dazu ein Plumps. */
  treffer: (laut = 1) => {
    ton(950, 0.3, 0.18 * laut, 'square', 0, 320);
    rausch(0.2, 0.3 * laut, 'lowpass', 400);
  },
  /** In eine Kuh gefahren: ein beleidigtes Muh (Sägezahn durch einen Mundfilter, leicht fallend). */
  muh: () => {
    const k = weg.ktx;
    if (!k || !weg.sfx) return;
    const t = k.currentTime;
    const o = k.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(150, t);
    o.frequency.linearRampToValueAtTime(175, t + 0.25);
    o.frequency.exponentialRampToValueAtTime(105, t + 0.9);
    const f = k.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(400, t);
    f.frequency.linearRampToValueAtTime(900, t + 0.3);
    f.frequency.linearRampToValueAtTime(350, t + 0.9);
    const g = k.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.35, t + 0.12);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1);
    o.connect(f).connect(g).connect(weg.sfx);
    o.start(t);
    o.stop(t + 1.05);
  },
  abwehr: () => {
    ton(2400, 0.2, 0.12, 'sine', 0, 1200);
    rausch(0.15, 0.15, 'highpass', 4000);
  },
  /**
   * „Runde 2“: so viele helle Tupfer, wie die Runde zählt, dann ein Quartsprung nach oben. Eine Sprachansage aus
   * der Sprachausgabe des Geräts klang je Handy anders und blechern (09.12.2026) — die Zahl steht ohnehin groß im Bild.
   */
  runde: (n = 2) => {
    const tupfer = Math.max(1, Math.min(9, n));
    for (let i = 0; i < tupfer; i += 1) ton(1319, 0.07, 0.12, 'triangle', i * 0.1);
    const nach = tupfer * 0.1 + 0.05;
    ton(784, 0.15, 0.16, 'triangle', nach);
    ton(1047, 0.3, 0.16, 'triangle', nach + 0.15);
  },
  /** „Letzte Runde!“: Blechfanfare „ta-ta-ta taaa“ mit Wirbel. Die Musik schweigt so lange (`LETZTE_RUNDE_PAUSE`). */
  letzteRunde: () => {
    const g = 0.15;
    [784, 784, 784].forEach((f, i) => blech(f, 0.1, 0.11, i * g));
    blech(1047, 0.7, 0.12, 3 * g);
    blech(659, 0.7, 0.07, 3 * g);
    blech(523, 0.7, 0.06, 3 * g);
    for (let i = 0; i < 8; i += 1) rausch(0.05, 0.05 + i * 0.008, 'bandpass', 2400, i * 0.055, undefined, 1.2);
    pauke(98, 3 * g, 0.25);
  },
  /** Ziel: Sieg mit großer Fanfare, Mittelfeld kurz und fröhlich, hinten ein freundliches „wah-wah“. */
  ziel: (art: Zielart) => {
    if (art === 'sieg') {
      const g = 0.13;
      [523, 659, 784].forEach((f, i) => blech(f, 0.11, 0.11, i * g));
      blech(1047, 0.35, 0.12, 3 * g);
      blech(784, 0.12, 0.1, 3 * g + 0.4);
      blech(1047, 1.3, 0.13, 3 * g + 0.55);
      blech(659, 1.3, 0.08, 3 * g + 0.55);
      blech(523, 1.3, 0.07, 3 * g + 0.55);
      for (let i = 0; i < 6; i += 1) pauke(i % 2 ? 98 : 131, 3 * g + 0.55 + i * 0.09, 0.18);
      [2093, 2637, 3136].forEach((f, i) => ton(f, 0.6, 0.03, 'sine', 3 * g + 0.6 + i * 0.12));
      return;
    }
    if (art === 'mitte') {
      [784, 1047, 1319, 1175, 1047].forEach((f, i) => blech(f, i === 4 ? 0.5 : 0.11, 0.1, i * 0.12));
      blech(659, 0.5, 0.06, 0.48);
      return;
    }
    // Hinten: vier fallende Töne, der letzte rutscht nach unten — augenzwinkernd, nicht hämisch.
    [392, 370, 349].forEach((f, i) => ton(f, 0.28, 0.1, 'sawtooth', i * 0.3));
    ton(330, 0.9, 0.1, 'sawtooth', 0.9, 247);
    ton(165, 0.9, 0.06, 'triangle', 0.9, 124);
  },
  /** „Neue Bestzeit“ (fürs Zeitfahren): ein funkelnder Lauf nach oben mit Glöckchen. */
  bestzeit: () => {
    [1047, 1319, 1568, 2093].forEach((f, i) => {
      ton(f, 0.25, 0.1, 'triangle', i * 0.08);
      ton(f * 2, 0.4, 0.03, 'sine', i * 0.08 + 0.02);
    });
    blech(1047, 0.6, 0.08, 0.36);
    blech(1568, 0.6, 0.05, 0.36);
    for (let i = 0; i < 6; i += 1) ton(2637 + i * 220, 0.3, 0.025, 'sine', 0.4 + i * 0.07);
  },
  /** Aufs Treppchen gefahren: die Zuschauer jubeln und klatschen. */
  jubel: () => {
    rausch(2.4, 0.1, 'bandpass', 1100, 0.3, 800, 0.6);
    for (let i = 0; i < 14; i += 1) rausch(0.05, 0.06, 'bandpass', 1300 + Math.random() * 600, 0.4 + Math.random() * 2, undefined, 1.5);
  },
} as const;

const WANDART: Record<Besetzungsname, Wandart> = { burghof: 'stroh', nacht: 'stroh', wolke: 'wolke', bucht: 'holz', berg: 'fels' };

// ---------------------------------------------------------------------------
// Die Wache: liest das Rennen jedes Bild und spielt, was sich geändert hat
// ---------------------------------------------------------------------------

/** Was die Wache je Fahrer am letzten Bild gesehen hat. */
interface Stand {
  tempo: number;
  luft: boolean;
  luftZeit: number;
  huepfer: boolean;
  gleiter: boolean;
  boost: number;
  dreher: number;
  rettung: number;
  kanone: number;
  trick: number;
  wand: number;
  stufe: number;
  item: Item | null;
  vorrat: number;
  itemDreh: number;
  kreisel: number;
  schild: number;
  regen: number;
  runde: number;
  ziel: boolean;
  hupen: number;
}

function standVon(f: Fahrer, r: Rennen): Stand {
  const k = f.kart;
  return {
    tempo: k.tempo,
    luft: k.luft,
    luftZeit: k.luftZeit,
    huepfer: k.huepfer,
    gleiter: k.gleiter,
    boost: k.boost,
    dreher: k.dreher,
    rettung: k.rettung,
    kanone: k.kanone,
    trick: k.trick,
    wand: k.wand ?? 0,
    stufe: k.drift !== 0 ? stufe(k.ladung) : -1,
    item: f.item,
    vorrat: f.vorrat,
    itemDreh: f.itemDreh,
    kreisel: f.kreisel,
    schild: f.schild,
    regen: f.regen,
    runde: rundeVon(k, r.strecke),
    ziel: k.ziel !== null,
    hupen: hupZaehler(f),
  };
}

interface Vorher {
  zeit: number;
  fahrer: Stand[];
  platzt: Set<object>;
}

/** Wie weit ein fremdes Ereignis noch zu hören ist. */
const HOERWEITE = 45;
/** Fremde Motoren: so weit, und höchstens so viele zugleich (Handys haben wenig Rechenzeit übrig). */
const MOTOR_WEITE = 38;
const FREMDE_MOTOREN = 2;
/** Funken je Sekunde nach Drift-Stufe. */
const FUNKEN = [9, 16, 26] as const;
/** So lange schweigt die Musik für den Jingle „Letzte Runde!“, dann kommt sie schneller und höher wieder. */
export const LETZTE_RUNDE_PAUSE = 1.5;

interface Dauer {
  quietsch: NonNullable<ReturnType<typeof rauschBett>>;
  schleif: NonNullable<ReturnType<typeof rauschBett>>;
}

export class KartKlang {
  private vorher: Vorher | null = null;
  private eigene = new Map<number, Motor>();
  private fremde = new Map<number, Motor>();
  private dauer: Dauer | null = null;
  private musik: Spielleute | null = null;
  private umgebung: Umgebung | null = null;
  private generation = -1;
  private naechsterTick = 0;
  private funkenUhr = 0;
  private krachSperre = 0;
  private losGehoert = false;
  /** Die zuletzt gezählte Countdown-Zahl (5, 4 … 1); `null` vor dem ersten Ton. */
  private zahl: number | null = null;
  /** Hat die Musik für die letzte Runde schon angezogen? */
  private schlussRunde = false;
  private aus = false;
  private abmelden: (() => void) | null = null;

  /**
   * @param hoerer Wessen Klang zu hören ist. Allein und online nur das eigene
   *   Kart (`r.ich`); BroRemote am Fernseher alle Menschen im geteilten Bild —
   *   bis zum 08.12.2026 hörte man dort nur den Motor von Fahrer 1.
   */
  constructor(private readonly hoerer?: readonly number[]) {}

  /** Beim Einhängen: Tippen weckt den Ton wieder (klangweg.ts). Darf nach `beenden` erneut kommen (StrictMode). */
  anmelden(): void {
    this.aus = false;
    this.abmelden ??= gestenWecker();
  }

  /** Jedes Bild aufrufen, nachdem das Rennen gerechnet ist. */
  takt(r: Rennen, laeuft: boolean): void {
    const k = wachHalten(typeof performance !== 'undefined' ? performance.now() : Date.now());
    const hoerer = this.hoererVon(r);
    const jetzt: Vorher = {
      zeit: r.zeit,
      fahrer: r.fahrer.map((f) => standVon(f, r)),
      platzt: new Set<object>(r.geschosse.filter((g) => g.platzt > 0)),
    };
    const v = this.vorher;
    this.vorher = jetzt;
    if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).kartKlangStand = () => this.stand();
    if (this.aus || !k) return;
    // Ein neu gebauter Kontext (der alte war geschlossen): Die Knoten gehörten dem alten, also alles neu.
    if (this.generation !== weg.generation) {
      this.knotenAbbauen();
      this.generation = weg.generation;
    }
    if (!v || !laeuft) return;
    const dt = Math.max(0, Math.min(0.1, jetzt.zeit - v.zeit));
    const welt = besetzungFuer(r.strecke.plan.welt, !!r.strecke.plan.nacht);
    const sounds = holeEinstellungen().sounds > 0;

    // Countdown: ein Ton je ganzer Sekunde, so viele, wie das Rennen zählt (`COUNTDOWN`, nicht fest drei), hoch bei
    // LOS. Gezählt wird wie die Einblendung (`Math.ceil(-zeit)` in Rennbild.tsx), damit Ton und Zahl zusammenfallen.
    if (jetzt.zeit < 0) {
      const z = Math.ceil(-jetzt.zeit - 1e-6);
      if (z !== this.zahl && z >= 1) KLANG.zaehlen(z);
      this.zahl = z;
    }
    if (v.zeit < 0 && jetzt.zeit >= 0) KLANG.los();

    // Hintergrund der Welt läuft schon in der Ampelphase.
    if (sounds) {
      this.umgebung ??= new Umgebung(welt);
      this.umgebung.start(k);
      this.umgebung.takt(jetzt.zeit);
    } else if (this.umgebung?.laeuft) this.umgebung.stop();

    // Musik: nicht nur an der Flanke bei 0 — wer später einsteigt (Neuladen, Wiederverbinden), hört sie trotzdem.
    const alleImZiel = hoerer.every((i) => jetzt.fahrer[i]?.ziel);
    if (jetzt.zeit >= 0 && !this.losGehoert) {
      this.losGehoert = true;
      musikAn(false);
      if (!alleImZiel && holeEinstellungen().musik > 0) {
        this.musik ??= new Spielleute(stueckWaehlen(welt), welt);
        this.musik.start();
      }
    }

    this.motoren(r, hoerer, jetzt, v, dt, sounds);
    if (sounds) this.dauerKlaenge(r, hoerer[0]!, jetzt, dt);
    // Hupen geht auch in der Startaufstellung.
    if (sounds) this.hupen(r, hoerer, jetzt, v);
    if (jetzt.zeit < 0) return;

    for (const i of hoerer) this.ereignisse(r, i, jetzt.fahrer[i]!, v.fahrer[i], welt);
    this.krachSperre = Math.max(0, this.krachSperre - dt);

    // Was anderen passiert, nur in Hörweite und leiser mit dem Abstand.
    const ich = r.fahrer[hoerer[0]!]!.kart;
    r.fahrer.forEach((o, i) => {
      if (hoerer.includes(i)) return;
      if ((v.fahrer[i]?.dreher ?? 0) <= 0 && o.kart.dreher > 0) {
        const laut = this.naehe(ich, o.kart.x, o.kart.z);
        if (laut > 0.05) KLANG.treffer(laut * 0.6);
      }
    });
    for (const g of jetzt.platzt) {
      if (v.platzt.has(g)) continue;
      const geschoss = g as { x: number; z: number };
      const laut = this.naehe(ich, geschoss.x, geschoss.z);
      if (laut > 0.05) KLANG.quallePlatzt(laut);
    }

    // Letzte Runde: Die Musik schweigt für den Jingle, dann kommt sie schneller und höher von vorn. Wer erst in der
    // letzten Runde einsteigt (Neuladen), hört sie gleich so. Alle im Ziel: Sie schweigt.
    if (this.musik) {
      const schluss = hoerer.some((i) => !jetzt.fahrer[i]!.ziel && jetzt.fahrer[i]!.runde >= r.strecke.plan.runden);
      if (schluss && !this.schlussRunde) {
        this.schlussRunde = true;
        const geradeErst = hoerer.some((i) => (v.fahrer[i]?.runde ?? 0) < jetzt.fahrer[i]!.runde);
        this.musik.anziehen(geradeErst ? LETZTE_RUNDE_PAUSE : 0);
      }
      if (alleImZiel) this.musik.stop();
    }
  }

  private hoererVon(r: Rennen): number[] {
    const h = (this.hoerer ?? [r.ich]).filter((i) => i >= 0 && i < r.fahrer.length);
    return h.length ? h : [Math.min(r.ich, r.fahrer.length - 1)];
  }

  private ereignisse(r: Rennen, i: number, j: Stand, v: Stand | undefined, welt: Besetzungsname): void {
    if (!v) return;
    const f = r.fahrer[i]!;
    const k = f.kart;
    if (j.stufe > v.stufe && j.stufe >= 0) KLANG.stufe(j.stufe);
    if (j.boost > 0 && (v.boost <= 0 || j.boost > v.boost + 0.3)) KLANG.schub(j.boost > 1.2);
    // Der flache Hüpfer beim Drift-Tippen ist kein Sprung: Er klänge sonst bei jedem Drift.
    if (!v.luft && j.luft && k.vy > 3 && !j.huepfer && j.kanone < 0) KLANG.sprung();
    if (v.luft && !j.luft && v.kanone < 0) KLANG.landen(!v.huepfer || v.luftZeit > 0.55);
    if (v.trick <= 0 && j.trick > 0) KLANG.trick();
    if (v.kanone < 0 && j.kanone >= 0) KLANG.kanone();
    if (!v.gleiter && j.gleiter) KLANG.schirm();
    if (v.rettung <= 0 && j.rettung > 0) KLANG.moewe();
    if (v.dreher <= 0 && j.dreher > 0) {
      if (f.ansage === 'Muh!') KLANG.muh();
      else KLANG.treffer();
    }
    if (v.schild > 0 && j.schild <= 0 && v.schild > 0.2) KLANG.abwehr();
    // Wand: Krachen einmal je Aufprall; im Stand an der Wand kein Dauerfeuer.
    if (j.wand === 2 && v.wand !== 2 && Math.abs(v.tempo) > 4 && this.krachSperre <= 0) {
      KLANG.krach(WANDART[welt], Math.abs(v.tempo) / 20);
      this.krachSperre = 0.35;
    }

    // Items.
    if (v.itemDreh <= 0 && j.itemDreh > 0) KLANG.wuerfel();
    if (j.itemDreh > 0 && r.zeit >= this.naechsterTick) {
      KLANG.roulette();
      this.naechsterTick = r.zeit + 0.08;
    }
    if (v.itemDreh > 0 && j.itemDreh <= 0 && j.item) KLANG.itemDa();
    const benutzt = v.item !== null && v.itemDreh <= 0 && (j.item !== v.item || j.vorrat < v.vorrat);
    if (benutzt) this.itemKlang(v.item!);
    if (j.kreisel < v.kreisel) KLANG.werfen();
    if (v.regen <= 0 && j.regen > 0) KLANG.donner();

    // Runden und Ziel.
    if (j.runde > v.runde && !j.ziel) {
      if (j.runde === r.strecke.plan.runden) KLANG.letzteRunde();
      else KLANG.runde(j.runde);
    }
    if (!v.ziel && j.ziel) {
      const platz = r.fahrer.filter((o) => o.kart.ziel !== null && o.kart.ziel <= k.ziel!).length;
      KLANG.ziel(zielArt(platz, r.fahrer.length));
      if (platz <= 3) KLANG.jubel();
    }
  }

  /** Eigene Motoren (einer, am Fernseher mehrere) und die der nächsten Gegner. */
  private motoren(r: Rennen, hoerer: readonly number[], j: Vorher, v: Vorher, dt: number, sounds: boolean): void {
    const k = weg.ktx;
    if (!k || !weg.sfx) return;
    if (!sounds) {
      this.motorenAbbauen();
      return;
    }
    const t = k.currentTime;
    const teil = 1 / Math.sqrt(hoerer.length);
    for (const i of hoerer) {
      const f = r.fahrer[i]!;
      let m = this.eigene.get(i);
      if (!m) {
        m = new Motor(k, motorFuer(f.figur), weg.sfx);
        this.eigene.set(i, m);
      }
      const s = j.fahrer[i]!;
      const lage = this.lage(f, s, v.fahrer[i], j.zeit, dt);
      lage.laut *= teil;
      const wechsel = m.stellen(lage, t, dt);
      if (wechsel === 1 && j.zeit >= 0) KLANG.hochschalten(m.profil.turbo);
      // Hart zurück (Wand, Treffer, Vollbremsung): Der Auspuff knallt.
      if (wechsel === -1 && v.fahrer[i] && v.fahrer[i]!.tempo - s.tempo > 6) KLANG.fehlzuendung();
    }

    // Fremde Motoren nur mit einem Hörer: Am Fernseher fahren die Gegner ohnehin im eigenen Bild.
    const ich = r.fahrer[hoerer[0]!]!.kart;
    const nah = hoerer.length > 1 || j.zeit < 0
      ? []
      : r.fahrer
          .map((o, i) => ({ i, d: Math.hypot(o.kart.x - ich.x, o.kart.z - ich.z) }))
          .filter((x) => !hoerer.includes(x.i) && x.d < MOTOR_WEITE)
          .sort((a, b) => a.d - b.d)
          .slice(0, FREMDE_MOTOREN);
    for (const [i, m] of this.fremde)
      if (!nah.some((x) => x.i === i)) {
        m.abbauen();
        this.fremde.delete(i);
      }
    for (const { i, d } of nah) {
      const o = r.fahrer[i]!;
      let m = this.fremde.get(i);
      if (!m) {
        m = new Motor(k, motorFuer(o.figur), weg.sfx, true, false);
        this.fremde.set(i, m);
      }
      const lage = this.lage(o, j.fahrer[i]!, v.fahrer[i], j.zeit, dt);
      const naehe = 1 - d / MOTOR_WEITE;
      lage.laut *= 0.45 * naehe ** 1.5;
      // Links oder rechts vom eigenen Kart (rechts = Blickrichtung × oben).
      const dx = (o.kart.x - ich.x) / Math.max(0.1, d);
      const dz = (o.kart.z - ich.z) / Math.max(0.1, d);
      lage.pan = (dx * -Math.sin(ich.rich) + dz * Math.cos(ich.rich)) * 0.8;
      m.stellen(lage, t, dt);
    }
  }

  private lage(f: Fahrer, s: Stand, v: Stand | undefined, zeit: number, dt: number): Motorlage {
    const k = f.kart;
    // Vor dem Start: Leerlauf; wer für den Raketenstart schon Gas gibt (Drift gedrückt), lässt ihn aufheulen.
    if (zeit < 0) return { anteil: f.startDruck !== null ? 0.5 : 0, last: f.startDruck !== null ? 1 : 0.2, boost: false, luft: false, laut: 0.55 };
    const beschl = v && dt > 0 ? (s.tempo - v.tempo) / dt : 0;
    const last = k.luft ? 0.7 : beschl > 1.5 ? 1 : beschl < -6 ? 0.1 : 0.55;
    return {
      anteil: tempoAnteil(k.tempo),
      last,
      boost: k.boost > 0,
      luft: k.luft && k.kanone < 0,
      // Nach dem Ziel rollt man leise aus.
      laut: s.ziel ? 0.4 : 1,
    };
  }

  /** Quietschen (Drift und Dreher), Schleifen an der Wand, Funken. Nur für den ersten Hörer. */
  private dauerKlaenge(r: Rennen, i: number, j: Vorher, dt: number): void {
    const k = weg.ktx;
    if (!k || !weg.sfx) return;
    if (!this.dauer) {
      const quietsch = rauschBett(k, 'bandpass', 1700, 8, weg.sfx);
      const schleif = rauschBett(k, 'bandpass', 2400, 3, weg.sfx);
      if (!quietsch || !schleif) return;
      this.dauer = { quietsch, schleif };
    }
    const d = this.dauer;
    const kart = r.fahrer[i]!.kart;
    const s = j.fahrer[i]!;
    const t = k.currentTime;
    const an = j.zeit >= 0 && !s.ziel;
    // Quietschen am Boden im Drift (höher mit jeder Stufe) und beim Dreher nach einem Treffer.
    const driftet = an && kart.drift !== 0 && !kart.luft && kart.anlauf > 0.3;
    const dreht = an && kart.dreher > 0 && !kart.luft && Math.abs(kart.tempo) > 2;
    d.quietsch.filter.frequency.setTargetAtTime(dreht ? 1300 : 1500 + Math.max(0, s.stufe) * 350, t, 0.05);
    d.quietsch.laut.gain.setTargetAtTime(driftet ? 0.045 : dreht ? 0.05 : 0, t, 0.05);
    // Schleifen: Rauschen mit zitterndem Filter, lauter mit dem Tempo.
    const schleift = an && s.wand === 1 && Math.abs(kart.tempo) > 2;
    d.schleif.filter.frequency.setTargetAtTime(1900 + Math.random() * 1100, t, 0.02);
    d.schleif.laut.gain.setTargetAtTime(schleift ? 0.04 + 0.05 * tempoAnteil(Math.abs(kart.tempo)) : 0, t, 0.04);
    // Funken: einzelne Knister, dichter mit der Stufe.
    if (driftet && s.stufe >= 0) {
      this.funkenUhr += dt * FUNKEN[Math.min(2, s.stufe)]!;
      while (this.funkenUhr >= 1) {
        this.funkenUhr -= 1;
        KLANG.funke(s.stufe);
      }
    } else this.funkenUhr = 0;
  }

  /** Wer gehupt hat (hupe.ts): eigene Fahrer voll, fremde leiser mit dem Abstand — online kommt es über den Funk. */
  private hupen(r: Rennen, hoerer: readonly number[], j: Vorher, v: Vorher): void {
    const ich = r.fahrer[hoerer[0]!]!.kart;
    r.fahrer.forEach((f, i) => {
      if ((j.fahrer[i]?.hupen ?? 0) <= (v.fahrer[i]?.hupen ?? 0)) return;
      const laut = hoerer.includes(i) ? 1 : this.naehe(ich, f.kart.x, f.kart.z);
      if (laut > 0.05) KLANG.hupe(motorFuer(f.figur).name, laut);
    });
  }

  private naehe(k: { x: number; z: number }, x: number, z: number): number {
    return Math.max(0, 1 - Math.hypot(x - k.x, z - k.z) / HOERWEITE);
  }

  private itemKlang(item: Item): void {
    if (item === 'fisch' || item === 'fisch3') KLANG.rakete();
    else if (item === 'schneeball' || item === 'schneeball3') KLANG.werfen();
    else if (item === 'oel') KLANG.oel();
    else if (item === 'eisring') KLANG.eisring();
    else if (item === 'qualle') KLANG.qualleWurf();
    else if (item === 'wolke') KLANG.wolke();
    else if (item === 'sturm') KLANG.sturm();
    else if (item === 'rutscher') KLANG.rutscher();
    else if (item === 'moewe') KLANG.moewe();
    else if (item === 'gestoeber') KLANG.gestoeber();
    else if (item === 'feder') KLANG.feder();
  }

  private motorenAbbauen(): void {
    for (const m of this.eigene.values()) m.abbauen();
    for (const m of this.fremde.values()) m.abbauen();
    this.eigene.clear();
    this.fremde.clear();
  }

  private knotenAbbauen(): void {
    this.motorenAbbauen();
    if (this.dauer) {
      const t = weg.ktx?.currentTime ?? 0;
      for (const b of [this.dauer.quietsch, this.dauer.schleif]) {
        b.laut.gain.setTargetAtTime(0, t, 0.05);
        try {
          b.quelle.stop(t + 0.3);
        } catch {
          /* schon gestoppt */
        }
      }
    }
    this.dauer = null;
    this.umgebung?.stop();
    this.umgebung = null;
  }

  /** Fenster im Hintergrund: Ton anhalten, statt im Nebentab weiterzududeln. */
  pause(an: boolean): void {
    const k = weg.ktx;
    if (!k) return;
    if (an) void k.suspend().catch(() => undefined);
    else void k.resume().catch(() => undefined);
  }

  /** Beim Verlassen: alles still, Plattformmusik zurück. */
  beenden(): void {
    this.aus = true;
    this.abmelden?.();
    this.abmelden = null;
    this.musik?.stop();
    this.knotenAbbauen();
    musikAn(true);
  }

  /** Was gerade klingt — für die Tests und zum Nachsehen im Browser (nur Entwicklung). */
  stand(): { kontext: string | null; motoren: { fahrer: number; motor: string; laut: number; gang: number }[]; fremde: number[]; musik: string | null; umgebung: boolean } {
    return {
      kontext: weg.ktx?.state ?? null,
      motoren: [...this.eigene].map(([fahrer, m]) => ({ fahrer, motor: m.profil.name, laut: m.lautstaerke, gang: m.getriebe.gang })),
      fremde: [...this.fremde.keys()],
      musik: this.musik?.laeuft ? this.musik.stueck.name : null,
      umgebung: !!this.umgebung?.laeuft,
    };
  }
}

// ---------------------------------------------------------------------------
// Hörprobe (nur Entwicklung)
// ---------------------------------------------------------------------------

/**
 * Nimmt alles offline auf — zum Anhören außerhalb des Spiels (Hörprobe für
 * Robin), ohne dass der Testbrowser laut wird: je Welt ein Stück Musik
 * (`musikSekunden` je Stück), jeden Motor beim Hochbeschleunigen durch die
 * Gänge, dann alle Einzelklänge und die Geräusche der Welten.
 */
export async function hoerprobe(musikSekunden = 8): Promise<AudioBuffer> {
  const rate = 32000;
  const stuecke = (Object.keys(MUSIK) as Besetzungsname[]).flatMap((b) => MUSIK[b].map((s) => ({ b, s })));
  const motoren = Object.values(MOTOREN);
  const einzeln: (() => void)[] = [
    () => KLANG.zaehlen(5), () => KLANG.zaehlen(4), () => KLANG.zaehlen(3), () => KLANG.zaehlen(2), () => KLANG.zaehlen(1), KLANG.los,
    () => KLANG.stufe(0), () => KLANG.stufe(1), () => KLANG.stufe(2),
    () => { for (let i = 0; i < 12; i += 1) rausch(0.018, 0.08, 'highpass', 7000, i * 0.06); },
    () => KLANG.schub(true), () => KLANG.hochschalten(true), KLANG.fehlzuendung,
    KLANG.sprung, KLANG.trick, () => KLANG.landen(true), () => KLANG.landen(false), KLANG.kanone,
    () => KLANG.krach('stroh', 1), () => KLANG.krach('fels', 1), () => KLANG.krach('holz', 1), () => KLANG.krach('wolke', 1),
    KLANG.wuerfel, KLANG.itemDa, KLANG.rakete, KLANG.werfen, KLANG.oel, KLANG.eisring, KLANG.qualleWurf, () => KLANG.quallePlatzt(1),
    KLANG.wolke, KLANG.donner, KLANG.sturm, () => KLANG.treffer(1), KLANG.muh, KLANG.abwehr, KLANG.schirm, KLANG.moewe,
    () => KLANG.runde(2), KLANG.letzteRunde, () => KLANG.ziel('sieg'), () => KLANG.ziel('mitte'), () => KLANG.ziel('hinten'), KLANG.jubel, KLANG.bestzeit,
    ...Object.keys(HUPEN).map((m) => () => KLANG.hupe(m)),
    ...(Object.keys(MUSIK) as Besetzungsname[]).flatMap((b) => weltGeraeusche(b)),
  ];
  const MOTOR_DAUER = 6;
  const gesamt = stuecke.length * musikSekunden + motoren.length * MOTOR_DAUER + einzeln.length * 1.2 + 3;
  const off = new OfflineAudioContext(1, Math.ceil(gesamt * rate), rate);
  mitLeihweg(off, 0.3, () => {
    const uhr = (wann: number): void => {
      Object.defineProperty(off, 'currentTime', { value: wann, configurable: true });
    };
    let t = 0;
    for (const { b, s } of stuecke) {
      const leute = new Spielleute(s, b);
      const achtel = 60 / s.bpm / 2;
      for (let i = 0; i * achtel < musikSekunden - 0.3; i += 1) leute.achtelSpielen(i, t + i * achtel, achtel);
      t += musikSekunden;
    }
    // Motoren: zwei Sekunden Leerlauf und Gasstoß, dann voll durch die Gänge mit einem Schub am Ende.
    for (const p of motoren) {
      uhr(t);
      const m = new Motor(off as unknown as AudioContext, p, weg.sfx!);
      const dt = 1 / 30;
      for (let s = 0; s < MOTOR_DAUER - 0.5; s += dt) {
        const anteil = s < 1.5 ? 0 : Math.min(1.25, (s - 1.5) * 0.3);
        const wechsel = m.stellen({ anteil, last: s < 1.5 ? (s > 0.8 && s < 1.2 ? 1 : 0.2) : 1, boost: s > 5, luft: false, laut: 1 }, t + s, dt);
        if (wechsel === 1) {
          uhr(t + s);
          KLANG.hochschalten(p.turbo);
        }
      }
      uhr(t + MOTOR_DAUER - 0.5);
      m.abbauen();
      t += MOTOR_DAUER;
    }
    for (const f of einzeln) {
      uhr(t);
      f();
      t += 1.2;
    }
    uhr(0);
  });
  return off.startRendering();
}
