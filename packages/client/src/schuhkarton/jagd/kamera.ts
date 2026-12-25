/**
 * Die zwei Kameras der Fangjagd. Nur Rechnen: kein three.js, kein Browser, damit jede Regel hier geprüft werden kann.
 *
 * Mensch: schräg von hinten und frei drehbar. Sie schwenkt beim Laufen sanft nach, bleibt vor den Wänden und schaut beim
 * Klettern nach oben. Plattformen halten sie nicht auf; was zwischen ihr und der Figur steht, blendet `freiblick.ts` aus.
 * Alien: folgt der Hand mit rund 15 m Bildbreite, herausgezoomt zeigt sie die ganze Arena.
 */
import { EBENE, FEST, flaecheUnter, hoeheAuf, INNEN, klemme, liegtUeber, TISCH } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { Flaeche, Kletterstelle, Lauffigur, Punkt, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';
import { KLETTERN, MENSCH } from '@brauweg/schuhkarton-kern/jagd/werte';

export interface Kameralage {
  ort: Punkt3;
  /** Blickrichtung wie bei den Figuren: 0 schaut nach +z, positiv nach +x. */
  gier: number;
  /** Bogenmaß, positiv schaut hinab. */
  neigung: number;
  /** Senkrechter Bildwinkel in Grad. */
  oeffnung: number;
}

/** Auf ±π, damit ein Vergleich zweier Richtungen immer den kurzen Weg nimmt. */
export const kurz = (w: number): number => Math.atan2(Math.sin(w), Math.cos(w));
const naehere = (von: number, nach: number, rate: number, dt: number): number => von + (nach - von) * (1 - Math.exp(-rate * dt));
export const richtungAus = (gier: number, neigung: number): Punkt3 =>
  ({ x: Math.sin(gier) * Math.cos(neigung), y: -Math.sin(neigung), z: Math.cos(gier) * Math.cos(neigung) });

/** Stick oder Tasten in Weltrichtung, höchstens Länge 1. Wer nach +z schaut, hat rechts von sich -x. */
export function stickZuWelt(rechts: number, vor: number, gier: number): Punkt {
  const l = Math.max(1, Math.hypot(rechts, vor)), s = Math.sin(gier), c = Math.cos(gier);
  return { x: (vor * s - rechts * c) / l + 0, z: (vor * c + rechts * s) / l + 0 };
}

// ---------------------------------------------------------------- Mensch

/** Was die Kamera von der eigenen Figur wissen muss. */
export interface Figurenlage extends Punkt3 {
  winkel: number;
  tempo: number;
  amBoden: boolean;
  /** Hängt an Leiter, Netz oder Seil oder steigt oben gerade ab. Das Hochziehen an einer Kante zählt nicht, siehe `haltVon`. */
  klettert: boolean;
  /** Richtung der Wand, an der sie klettert; null, wenn es keine gibt. */
  wand: number | null;
  /** Wie hoch es an dieser Leiter geht. Fehlt es, geht es weit genug hinauf, dass sich der Blick nach oben lohnt. */
  bis?: number;
}

/**
 * Woran die Figur für die Kamera hängt. Eine Kante ist in 0,35 s erklommen, und oben steht man, wo man vorher hinschaute: Zählte
 * das als Klettern, kippte der Blick um 27 Grad hinauf und gleich wieder zurück und drehte sich rückwärts gehend zur Kante um.
 * Oben an der Leiter zieht sie sich auch hoch, das gehört aber noch zum Klettern; unterscheiden lässt es sich nur an der Dauer.
 */
export function haltVon(f: Pick<Lauffigur, 'klettertAn' | 'hochzug'>, winkel: number, stellen: readonly Kletterstelle[]): Pick<Figurenlage, 'klettert' | 'wand' | 'bis'> {
  if (f.klettertAn === null) return f.hochzug?.dauer === KLETTERN.aussteigen ? { klettert: true, wand: winkel, bis: f.hochzug.nach.y } : { klettert: false, wand: null };
  const s = stellen.find((e) => e.id === f.klettertAn);
  return { klettert: true, wand: s ? (s.viertel * Math.PI) / 2 : winkel, bis: s?.y1 };
}

const ABSTAND = 3.6;
const AUGE = 1.15;
const NEIGUNG = 0.28;
/** Hinab fast senkrecht, damit man die Kante unter sich sieht; hinauf so weit, dass die nächste Ebene ins Bild kommt. */
const NEIGUNG_VON = -0.75, NEIGUNG_BIS = 1.15;
const NEIGUNG_KLETTERN = -0.42;
/**
 * Erst wenn es beim Zugreifen noch so viele Meter hinaufgeht und sie so weit gestiegen ist, schaut die Kamera nach oben. Wer von
 * einem Dach aus mitten an die Leiter gerät, ist gleich oben oder will hinunter, und wer sie im Rückwärtsgehen nur streift, fällt
 * wieder ab (gemessen nach bis zu 0,42 m): Jedes Mal tauchte der Blick für eine halbe Sekunde ab und kam zurück.
 */
const HINAUF_AB = 1.5, HINAUF_NACH = 0.6;
const JE_PX = 0.0058;
/** Nach dem Wischen bleibt der Blick erst einmal, wo man ihn hingestellt hat. */
const RUHE = 0.9;
/** Bogenmaß je Sekunde. Mehr, und wer nur zur Seite ausweicht, läuft im Kreis. */
const NACHSCHWENKEN = 0.95;
/** So weit bleibt sie vor Wand und Boden; größer als die nahe Bildebene samt Ecken, sonst sähe man hindurch. */
const LUFT = 0.3;
/**
 * Steht die Figur mit dem Rücken zur Wand, ist hinter ihr kein Platz. Bleiben der Kamera waagerecht weniger als `ENG`
 * Meter, schwenkt sie zur Seite, bei `ENG_GANZ` so weit, bis sie `RAUM` Meter Abstand hat. Senkrecht über dem Kopf sähe man
 * nur Haare und vom Weg nichts.
 */
const ENG = 1.2, ENG_GANZ = 0.3, RAUM = 2.4;
/**
 * So weit neben der Bildmitte darf die Figur stehen; erst was darüber liegt, dreht den Blick mit. Der Weg nach vorn bleibt so im
 * Bild. Wer an einer Wand entlangläuft, sieht es deshalb bis zu 57 Grad schräg: Bei höchstens 30 stünde die Kamera statt 3,5 nur
 * noch gut 1 m hinter der Figur, und vom Weg sähe man an der einen Seite gar nichts mehr.
 */
const SEITLICH = 0.65;
/** Rechts im Bild liegen die Knöpfe. Muss die Figur dorthin, bleibt sie näher an der Mitte. */
const SEITLICH_RECHTS = 0.3;
/**
 * Links steht die Figur frei, deshalb beginnt das Ausweichen dort. Die Seite wechselt erst, wenn der Weg auf der anderen um so
 * viel kürzer ist, in beide Richtungen gleich: Zöge es sie von selbst nach links zurück, pendelte sie neben einer Ecke.
 */
const SEITENWECHSEL = 0.5;
/** So viel weiter als nötig schwenkt sie, sonst stünde sie genau an der Grenze, hinter der kein Platz mehr ist. */
const RESERVE = 0.08;
/** Bogenmaß je Sekunde. */
const SCHWENKTEMPO = 7;
/** Dasselbe, solange man wischt: langsamer als ein zügiger Finger, sonst liefe ihm das Bild davon oder gar entgegen. */
const SCHWENKTEMPO_WISCHEN = 2;
/** Schneller als so viele Meter je Sekunde kommt sie nicht vom Fleck, außer man wischt selbst schneller. */
const ORTSTEMPO = 16;
/** Weiter verdreht (Bogenmaß) ist es eine neue Richtung am Stick und kein zitternder Daumen. */
const STICK_NEU = 0.8;
/** Bogenmaß je Sekunde. Auch der weiteste Versatz ist damit nach 0,1 s weg; langsamer liefe man erst ein Stück an der Wand entlang. */
const VERSATZ_WEG = 25;
const OEFFNUNG = 62, OEFFNUNG_ENG = 72;
/** Steiler schaut sie von selbst nie hinab (knapp 60 Grad): Darüber sieht man nur Haare und vom Weg nichts. Wer hinabwischt, darf weiter. */
const STEIL = 1.03;
/** Um so viel schaut man über der Ausgangslage nach oben, bis die Figur an der Wand auch links nahe der Bildmitte bleiben muss. */
const HOCH = 0.4;
/** Ab hier wird das Bild weiter, damit bei steilem Blick auch die Füße hineinpassen. */
const STEIL_AB = 0.6;
/** Beim Gleiten an der Wand: So viele Meter darf die Figur links und rechts neben der Bildmitte stehen, und so weit die Kamera vor ihr. */
const GLEIT_LINKS = 0.5, GLEIT_RECHTS = 0.3, GLEIT_VOR = 0.03;
/** Näher am Kopf füllte die eigene Figur das Bild. */
export const FIGUR_VERBERGEN = 0.8;

export class Menschkamera {
  /** Wohin der Spieler schaut; danach richtet sich auch der Stick. */
  gier = 0;
  private neigung = NEIGUNG;
  private ruhe = 1;
  private klettern = 0;
  /** So hoch hing sie, als sie zugriff; null, solange sie nicht klettert. */
  private griff: number | null = null;
  private hinauf = false;
  /** 1: Sie schaut beim Klettern ganz nach oben. */
  private aufblick = 0;
  private laenge = ABSTAND;
  private boden = 0;
  private blick: Punkt3 | null = null;
  /**
   * Um so viel steht die Kamera gerade neben dem Rücken der Figur, in zwei Teilen: `neben` rückt die Figur nur aus der
   * Bildmitte, `mit` dreht auch den Blick. Das Vorzeichen ist die Seite: Bei 1 steht die Figur links im Bild.
   */
  private neben = 0;
  private mit = 0;
  private seite: 1 | -1 = 1;
  /** Hingewischt: Der Blick bleibt so, bis die Figur woandershin läuft oder hinter ihr Platz ist. */
  private gestellt = false;
  /** 0: hinter der Figur ist Platz, 1: gar keiner. */
  private enge = 0;
  /** Sie gleitet an der Wand und käme nicht weiter zur Seite, ohne dass die Figur aus dem Bild gerät. */
  private amRand = false;
  /** Sie steht am Rand oder so hoch, dass sie steiler schauen müsste, als sie darf (am Deckel): Hinaufwischen hülfe nicht. */
  private anschlag = false;
  /**
   * So hoch schaute der Spieler an dieser Wand schon, mindestens wie in der Ausgangslage: Weiter hinauf zählt am Anschlag nichts.
   * Bleibt, auch wenn sie beim Umsehen oder Laufen kurz freikommt, sonst ginge mit jedem Mal ein Stück Blick verloren. null, sobald
   * man im freien Raum läuft.
   */
  private oben: number | null = null;
  /** Um so viel schaut sie am Deckel steiler als von selbst, weil man hinabwischt. */
  private ueber = 0;
  private gierWar = 0;
  private neigungWar = NEIGUNG;
  private ort: Punkt3 | null = null;

  /** Der gehaltene Stick: wohin er beim Ansetzen zeigte, und um wie viel das Bild da ausgewichen war. */
  private stick: { winkel: number; versatz: number } | null = null;

  /**
   * Worauf sich der Stick bezieht: Beim Ansetzen ist oben am Stick oben im Bild, auch wenn sie ausweicht. Weicht sie erst aus,
   * während man ihn hält, bleibt die Laufrichtung, wie sie war. Sonst liefe die Figur mit dem Bild herum, das Bild wiche wieder
   * der Figur aus, und in einer Ecke hörte das nie auf. Aus demselben Grund baut `bild` den Versatz beim Halten ab.
   */
  stickgier(rechts: number, vor: number): number {
    if (rechts === 0 && vor === 0) { this.stick = null; return this.blickgier; }
    const winkel = Math.atan2(rechts, vor);
    if (!this.stick || Math.abs(kurz(winkel - this.stick.winkel)) > STICK_NEU) this.stick = { winkel, versatz: this.mit };
    return kurz(this.gier + this.stick.versatz);
  }

  /** Wohin das Bild wirklich schaut. */
  get blickgier(): number { return kurz(this.gier + this.mit); }

  /** Neue Runde, oder die Figur steht plötzlich woanders. */
  neu(gier?: number): void {
    this.blick = null;
    this.stick = null;
    this.klettern = this.aufblick = 0;
    this.griff = null;
    this.hinauf = false;
    this.ruhe = 1;
    this.gestellt = false;
    this.neigung = this.neigungWar = NEIGUNG;
    this.oben = null;
    this.ueber = 0;
    this.anschlag = false;
    if (gier !== undefined) this.gier = gier;
  }

  /**
   * Wischen oder ziehen, in Bildpunkten. Es dreht das Bild, das man sieht, auch wenn sie gerade ausweicht: Zählte es ab dem
   * Rücken der Figur, höbe das Ausweichen es an der Wand wieder auf, und das Bild stünde oder kippte auf die andere Seite.
   * Mit gehaltenem Stick bleibt der Rücken, was er ist, sonst liefe die Figur mitten im Wischen woandershin.
   */
  drehe(dx: number, dy: number): void {
    if (!this.stick) {
      this.gier = kurz(this.gier + this.mit);
      this.gierWar = kurz(this.gierWar + this.mit);
      this.mit = 0;
    }
    this.gestellt = true;
    this.gier = kurz(this.gier - dx * JE_PX);
    // Hinab zählt der Finger immer ganz; wie steil sie am Deckel schaut, begrenzt erst `bild`. Hinauf steht das Bild am Deckel, und am
    // Rand rückte die Kamera heran und kippte es hinab. Zählte das Wischen dort weiter, müsste man es erst unsichtbar zurückwischen.
    // Die Grenze gilt vor dem Wischen: Zurückgenommen, zitterte und federte das Bild.
    this.neigung = klemme(this.neigung + dy * JE_PX, (this.anschlag ? this.oben : null) ?? NEIGUNG_VON, NEIGUNG_BIS);
    this.ruhe = 0;
  }

  /** `gebaut`: die Flächen der Bauwerke, siehe `gebaut.ts`. */
  bild(dt: number, f: Figurenlage, gebaut: readonly Flaeche[] = []): Kameralage & { figurZeigen: boolean } {
    this.ruhe += dt;
    // Es fängt weich an, sonst risse es den Blick genau in dem Moment herum, in dem man ihn hingestellt hat.
    const frei = klemme((this.ruhe - RUHE) / 0.6, 0, 1);
    // Wer dahin losläuft, wohin er schaut, behält den Blick: Die Wand ist gleich weg, und bis dahin risse es das Bild einmal hin und her.
    // Es zählt der Stick, nicht die Figur: Die dreht sich im ersten Bild noch dorthin.
    if (f.klettert || (f.tempo > 0.5 && (this.enge === 0 || (this.stick !== null && Math.cos(this.stick.winkel) < 0.5)))) this.gestellt = false;
    if (f.klettert && f.wand !== null) this.gier = kurz(this.gier + kurz(f.wand - this.gier) * (1 - Math.exp(-3.5 * frei * dt)));
    // Der Sinus lässt sie in Ruhe, wenn man auf sie zuläuft: Sonst drehte sie sich mit, und aus Umkehren würde ein Kreis.
    // Solange sie ausweicht, steht sie: Der Stick hängt am ausgewichenen Bild, und wer ihn hält, drehte es sonst immer weiter.
    else if (f.tempo > 0.5) this.gier = kurz(this.gier + Math.sin(f.winkel - this.gier) * klemme(f.tempo / MENSCH.tempo, 0, 1) * NACHSCHWENKEN * frei * (1 - this.enge) * dt);

    this.klettern = naehere(this.klettern, f.klettert ? 1 : 0, 3.5, dt);
    if (!f.klettert) { this.griff = null; this.hinauf = false; } else {
      this.griff ??= f.y;
      this.hinauf ||= (f.bis ?? Infinity) - this.griff >= HINAUF_AB && f.y - this.griff >= HINAUF_NACH;
    }
    this.aufblick = naehere(this.aufblick, this.hinauf ? 1 : 0, 3.5, dt);
    const soll = { x: f.x, y: f.y + AUGE + 0.35 * this.klettern, z: f.z };
    const b = this.blick;
    const sofort = !b || Math.hypot(soll.x - b.x, soll.y - b.y, soll.z - b.z) > 4;
    if (sofort || !b) { this.blick = soll; this.boden = this.bodenUnter(f, soll, gebaut); } else {
      b.x = naehere(b.x, soll.x, 18, dt);
      b.z = naehere(b.z, soll.z, 18, dt);
      // Die Höhe folgt träger: Beim Hüpfen soll die Figur springen und nicht das Zimmer.
      b.y = naehere(b.y, soll.y, 9, dt);
    }
    const auge = this.blick!, k = this.klettern, a = this.aufblick;
    const neigung = klemme(this.neigung * (1 - a) + (NEIGUNG_KLETTERN + (this.neigung - NEIGUNG) * 0.7) * a, NEIGUNG_VON, NEIGUNG_BIS);

    // Auch senkrechtes Wischen bewegt die Kamera; zählte es nicht mit, hinkte das Bild dem Finger hinterher.
    const gewischt = Math.hypot(kurz(this.gier - this.gierWar), this.neigung - this.neigungWar);
    const hinab = this.neigung - this.neigungWar;
    this.gierWar = this.gier;
    this.neigungWar = this.neigung;
    const schwenk = this.ausweichen(auge, neigung) * (1 - k), neben = klemme(schwenk, -SEITLICH_RECHTS, SEITLICH);
    // Beim Seitenwechsel ist der Weg weit; ungebremst risse es das Bild herum.
    const nach = (von: number, ziel: number, rate: number, tempo = SCHWENKTEMPO): number =>
      sofort ? ziel : von + klemme(naehere(von, ziel, rate, dt) - von, -tempo * dt, tempo * dt);
    this.neben = nach(this.neben, neben, 5);
    // Ist hinter der laufenden Figur wieder Platz, geht das Bild auch beim Wischen zurück. Wer links läuft und rechts immer wieder
    // wischt, liefe sonst auf Dauer schräg zum Bild.
    const heraus = this.stick !== null && f.tempo > 0.5 && this.enge === 0;
    this.mit = nach(this.mit, schwenk - neben, this.gestellt ? 0 : heraus ? 5 : 5 * frei, heraus && frei < 1 ? SCHWENKTEMPO_WISCHEN : SCHWENKTEMPO);
    // In der Ecke zeigt das ausgewichene Bild schräg in die Wand. Hielte der Versatz dort an, bliebe die Figur an ihr hängen; ginge
    // er nur so weit zurück wie das Bild, pendelte es. Ganz auf 0 läuft sie dahin, wohin der Spieler schaut, und das Bild kommt nach.
    if (this.stick) { const v = this.stick.versatz; this.stick.versatz = v - klemme(v, -VERSATZ_WEG * dt, VERSATZ_WEG * dt); }
    const h = this.dahinter(auge, neigung), frei3 = Math.hypot(h.x, h.z) / Math.cos(neigung);
    // Heran sofort, sonst steckte sie ein paar Bilder lang in der Wand; zurück langsam, sonst pumpte das Bild an jeder Ecke.
    this.laenge = frei3 < this.laenge ? frei3 : naehere(this.laenge, frei3, 4, dt);
    const l = this.laenge, teil = frei3 > 1e-6 ? l / frei3 : 0, ort = { x: auge.x - h.x * teil, y: auge.y + Math.sin(neigung) * l, z: auge.z - h.z * teil };
    // Mit dem Rücken zur Wand steigt sie, statt der Figur in den Nacken zu kriechen.
    ort.y += (1 - l / ABSTAND) * 0.9;
    this.boden = naehere(this.boden, this.bodenUnter(f, ort, gebaut), 12, dt);
    ort.y = Math.max(ort.y, this.boden + LUFT);
    this.bremse(ort, sofort ? Infinity : ORTSTEMPO * dt + gewischt * ABSTAND);

    const roh = Math.atan2(ort.y - auge.y, Math.max(0.12, Math.hypot(auge.x - ort.x, auge.z - ort.z)));
    // Beim Klettern schaut sie anders; da gilt kein Anschlag.
    const amDeckel = !f.klettert && roh > Math.max(neigung, STEIL);
    this.anschlag = amDeckel || (!f.klettert && this.amRand);
    const weichtAus = Math.abs(this.neben) + Math.abs(this.mit) > 0.05;
    const bleibt = !f.klettert && (this.enge > 0 || (this.oben !== null && (this.gestellt || weichtAus)));
    this.oben = this.anschlag || bleibt ? Math.min(this.oben ?? NEIGUNG, this.neigung) : null;
    // Am Deckel folgt das Bild dem Finger ein Stück, hin wie zurück und sofort. Zählte es ab der Ausgangslage, rührte sich lange
    // nichts, wenn man vom Raum her noch hochschaut; verstellte man die Neigung selbst, stünde der Blick danach im Raum falsch.
    this.ueber = amDeckel ? klemme(this.ueber + hinab, 0, NEIGUNG_BIS - STEIL) : 0;
    const steil = Math.min(roh, Math.max(neigung, STEIL + this.ueber));
    const weiter = Math.max(Math.abs(this.neben) / (this.neben > 0 ? SEITLICH : SEITLICH_RECHTS), klemme((steil - Math.max(neigung, STEIL_AB)) / 0.3, 0, 1));
    return {
      ort, gier: this.blickgier, oeffnung: OEFFNUNG + (OEFFNUNG_ENG - OEFFNUNG) * weiter, neigung: steil,
      figurZeigen: Math.hypot(ort.x - f.x, ort.y - f.y - 0.6, ort.z - f.z) > FIGUR_VERBERGEN,
    };
  }

  /**
   * Führt der Schwenk an der Wand vorbei, ist dort kein Platz, und der Ort spränge über den Kopf der Figur. Der Karton hat keine
   * einspringende Ecke: Auf der geraden Strecke zwischen zwei erlaubten Orten steht nie eine Wand.
   */
  private bremse(ort: Punkt3, weg: number): void {
    const o = this.ort, d = o ? Math.hypot(ort.x - o.x, ort.y - o.y, ort.z - o.z) : 0;
    if (o && d > weg) for (const n of ['x', 'y', 'z'] as const) ort[n] = o[n] + ((ort[n] - o[n]) * weg) / d;
    this.ort = { ...ort };
  }

  /**
   * Der Weg von der Kamera zur Figur, waagerecht. Sonst gerade nach hinten bis zur Wand; je enger es wird, desto mehr zählt
   * stattdessen der Ort, an dem sie ohne Wand stünde, an die Wand gedrückt. So gleitet sie beim Wischen an der Wand entlang um
   * die Figur herum, statt ihr auf den Kopf zu steigen, aber nur so weit, dass die Figur im Bild bleibt. Schaut man nach oben, ist
   * das Bild flacher und unten links weniger Platz; dann gilt dort dieselbe Grenze wie rechts.
   */
  private dahinter(auge: Punkt3, neigung: number): Punkt {
    const waagerecht = ABSTAND * Math.cos(neigung), b = this.blickgier, s = Math.sin(b), c = Math.cos(b);
    const w = b + this.neben, r = richtungAus(w, 0), g = kasten(auge), weg = freierWeg(auge, { x: -r.x, y: 0, z: -r.z }, waagerecht, g);
    const hinten = { x: r.x * weg, z: r.z * weg }, not = engpass(weg, waagerecht);
    this.amRand = false;
    if (not === 0) return hinten;
    const wand = { x: auge.x - klemme(auge.x - r.x * waagerecht, g.x0, g.x1), z: auge.z - klemme(auge.z - r.z * waagerecht, g.z0, g.z1) };
    const rechts = wand.z * s - wand.x * c, tief = wand.x * s + wand.z * c, hoch = klemme((NEIGUNG - neigung) / HOCH, 0, 1);
    const links = GLEIT_LINKS + (GLEIT_RECHTS - GLEIT_LINKS) * hoch, winkel = SEITLICH + (SEITLICH_RECHTS - SEITLICH) * hoch;
    const zuWeit = Math.max((rechts - Math.tan(SEITLICH_RECHTS) * tief) / GLEIT_RECHTS, (-rechts - Math.tan(winkel) * tief) / links, -tief / GLEIT_VOR);
    this.amRand = zuWeit > 1 && not > 0.5;
    const t = not / Math.max(1, zuWeit);
    return { x: hinten.x + (wand.x - hinten.x) * t, z: hinten.z + (wand.z - hinten.z) * t };
  }

  /** Um wie viel die Kamera zur Seite muss, damit sie Platz hat; 0, solange hinter der Figur genug ist. */
  private ausweichen(auge: Punkt3, neigung: number): number {
    const waagerecht = ABSTAND * Math.cos(neigung), g = kasten(auge);
    const platz = (w: number): number => freierWeg(auge, { x: -Math.sin(w), y: 0, z: -Math.cos(w) }, waagerecht, g);
    const not = engpass(platz(this.gier), waagerecht);
    this.enge = not;
    if (not === 0) { if (Math.abs(this.neben) + Math.abs(this.mit) < 0.05) this.seite = 1; return 0; }
    const reicht = (w: number): boolean => platz(this.gier + w) >= Math.min(RAUM, waagerecht * 0.9);
    const suche = (seite: number): number => {
      let w = 0;
      while (w < Math.PI && !reicht(seite * w)) w += 0.05;
      if (w === 0) return 0;
      // Genau und nicht in Schritten, sonst zitterte das Bild beim Wischen.
      for (let h = 0.025, i = 0; i < 6; i++, h /= 2) w += reicht(seite * (w - h)) ? -h : 0;
      return w + RESERVE;
    };
    const links = suche(1), rechts = suche(-1);
    if (this.seite === 1 ? rechts < links - SEITENWECHSEL : links < rechts - SEITENWECHSEL) this.seite = this.seite === 1 ? -1 : 1;
    return this.seite * (this.seite === 1 ? links : rechts) * not;
  }

  /** Worunter sie nicht darf: die Fläche, auf der die Figur steht, sonst schaute sie von unten durch deren Pappe. */
  private bodenUnter(f: Figurenlage, ort: Punkt, gebaut: readonly Flaeche[]): number {
    const grenze = f.amBoden ? f.y + 0.2 : Math.min(f.y, this.boden) + 0.2;
    // Bei einer Rampe zählt die Höhe an dieser Stelle: Ihr `y` ist eine Kante, an ihrem Fuß also womöglich die obere.
    const unter = flaecheUnter(ort.x, ort.z, grenze, gebaut), boden = unter ? hoeheAuf(unter, ort.x, ort.z) : EBENE.e0;
    // Ein Dach ist kleiner als der Abstand der Kamera: Sie hängt neben der Kante und sähe von dort die Pappe von unten.
    const steht = flaecheUnter(f.x, f.z, grenze, gebaut);
    return steht?.bauwerk !== undefined && !steht.schraege ? Math.max(boden, steht.y) : boden;
  }
}

/** 0: `frei` Meter genügen ihr, 1: da ist kein Platz. Wer steil hinabschaut, steht ohnehin fast über der Figur; das ist gewollt. */
function engpass(frei: number, waagerecht: number): number {
  const eng = Math.min(ENG, waagerecht * 0.8);
  return klemme((eng - frei) / (eng - Math.min(ENG_GANZ, eng / 2)), 0, 1);
}

/**
 * Wo sie stehen darf, wenn die Figur bei `von` ist. Vorn hört die Arena auf, aber nicht das Zimmer. Wer dicht an der Wand
 * steht, ist ihr näher als die Kamera darf; dann zählt sein eigener Platz als Grenze.
 */
function kasten(von: Punkt): { x0: number; x1: number; z0: number; z1: number } {
  const g = von.x >= INNEN.x0 && von.x <= INNEN.x1 && von.z >= INNEN.z0 ? INNEN : TISCH;
  return { x0: Math.min(g.x0 + LUFT, von.x), x1: Math.max(g.x1 - LUFT, von.x), z0: Math.min(g.z0 + LUFT, von.z), z1: Math.max(TISCH.z1 - LUFT, von.z) };
}

/** Wie weit es von `von` in Richtung `r` geht, bis eine Wand kommt. */
export function freierWeg(von: Punkt3, r: Punkt3, weit: number, g = kasten(von)): number {
  const grenze = (o: number, d: number, a: number, b: number): number => Math.abs(d) < 1e-6 ? weit : Math.max(0, ((d > 0 ? b : a) - o) / d);
  return Math.min(weit, grenze(von.x, r.x, g.x0, g.x1), grenze(von.z, r.z, g.z0, g.z1));
}

// ---------------------------------------------------------------- Alien

const ALIEN_NEIGUNG = 0.98;
/** Eng und dafür weit weg: Die Hand ist fünf Meter hoch und füllte aus der Nähe das halbe Bild. */
const ALIEN_OEFFNUNG = 22;
export const BILDBREITE = 15;
/** Auf dieser Höhe ist das Bild `BILDBREITE` breit: knapp unter E1, dort wird am meisten gegriffen. */
const ZIELHOEHE = 2.2;
/** In diesem Teil des Bildes zieht die Hand die Kamera nicht mit. Ohne ihn liefe das Bild bei jedem Zucken los. */
const RUHEFELD = 0.42;
/** Senkrecht nach oben enger als nach unten: Die Hand schwebt über der Stelle, auf die sie zeigt, und soll mit ins Bild. */
const RUHE_OBEN = 0.2, RUHE_UNTEN = 0.5;
const HALB = Math.tan((ALIEN_OEFFNUNG * Math.PI) / 360);

export class Alienkamera {
  uebersicht = false;
  private x: number = (INNEN.x0 + INNEN.x1) / 2;
  private z = 6;
  private weite = 0;
  private gestellt = false;

  private haelt = false;

  neu(): void { this.gestellt = this.haelt = false; this.uebersicht = false; this.weite = 0; }
  /**
   * Bleibt stehen, bis die Hand wieder in ihrem Bild ist. Nach der Rückkehr liegt sie auf dem Tisch, geschaut hat man aber
   * zuletzt woandershin.
   */
  halte(): void { this.haelt = this.gestellt; }

  bild(dt: number, hand: Punkt, seiten: number): Kameralage {
    const hoch = BILDBREITE / seiten, s = Math.sin(ALIEN_NEIGUNG), c = Math.cos(ALIEN_NEIGUNG);
    const halbB = (BILDBREITE / 2) * RUHEFELD, halbT = hoch / 2 / s;
    let x = klemme(this.x, hand.x - halbB, hand.x + halbB), z = klemme(this.z, hand.z - halbT * RUHE_UNTEN, hand.z + halbT * RUHE_OBEN);
    if (this.haelt && x === this.x && z === this.z) this.haelt = false;
    if (this.haelt) { x = this.x; z = this.z; }
    // Der Rand hält sie an: Ein Streifen Tisch bleibt sichtbar, mehr nicht. Oben ist es die Rückwand, unten der Fuß der Gläser.
    x = zwischen(x, INNEN.x0 - 0.8 + BILDBREITE / 2, INNEN.x1 + 0.8 - BILDBREITE / 2);
    z = zwischen(z, INNEN.z0 + (hoch / 2 - (EBENE.rand + 2 - ZIELHOEHE) * c) / s, INNEN.z1 + 0.6 - (hoch / 2 - ZIELHOEHE * c) / s);
    const folge = this.gestellt ? 3.2 : Infinity;
    this.x = folge === Infinity ? x : naehere(this.x, x, folge, dt);
    this.z = folge === Infinity ? z : naehere(this.z, z, folge, dt);
    this.gestellt = true;
    this.weite = naehere(this.weite, this.uebersicht ? 1 : 0, 6, dt);

    const w = this.weite, breitAlles = INNEN.x1 + 2.4, hochAlles = (INNEN.z1 + 1.6) * s + EBENE.rand * c;
    const nah = BILDBREITE / (2 * HALB * seiten), fern = Math.max(breitAlles / (2 * HALB * seiten), hochAlles / (2 * HALB)) + 4;
    const d = nah + (fern - nah) * w, y = ZIELHOEHE + 0.8 * w;
    const zx = this.x + (12 - this.x) * w, zz = this.z + (5.6 - this.z) * w;
    return { ort: { x: zx, y: y + d * s, z: zz + d * c }, gier: Math.PI, neigung: ALIEN_NEIGUNG, oeffnung: ALIEN_OEFFNUNG };
  }
}
/** Passt der Bereich nicht hinein, gilt seine Mitte. */
const zwischen = (w: number, a: number, b: number): number => (a > b ? (a + b) / 2 : klemme(w, a, b));

const HOEHEN = [...new Set(FEST.map((f) => f.y))].sort((a, b) => b - a);
/**
 * Worauf ein Sehstrahl zuerst trifft, als Ort für die Hand. Von oben nach unten: Wer auf die Plattform zeigt, meint die
 * Plattform und nicht den Boden dahinter, den eine einzige Ebene bei y = 0 träfe. Aus demselben Grund zählen die Bauwerke mit
 * (`gebaut`): Unter einem Pappdach läge der Boden über einen Meter daneben, und so weit greift die Hand nicht.
 */
export function strahlAufArena(ort: Punkt3, r: Punkt3, gebaut: readonly Flaeche[] = []): Punkt | null {
  if (r.y > -1e-3) return null;
  let nah = Infinity, treffer: Punkt | null = null;
  for (const f of gebaut) {
    const t = wegBis(f, ort, r), x = ort.x + r.x * t, z = ort.z + r.z * t;
    if (t > 0 && t < nah && liegtUeber(f, x, z)) { nah = t; treffer = { x, z }; }
  }
  let boden: Punkt | null = null;
  for (const h of HOEHEN) {
    const t = (h - ort.y) / r.y;
    if (t <= 0) continue;
    // Weiter unten kann nur noch kommen, was hinter dem Bauwerk liegt.
    if (t >= nah) return treffer;
    const x = ort.x + r.x * t, z = ort.z + r.z * t;
    if (h > EBENE.e0 && FEST.some((f) => f.y === h && liegtUeber(f, x, z))) return { x, z };
    boden = { x, z };
  }
  if (treffer) return treffer;
  return boden && { x: klemme(boden.x, TISCH.x0, TISCH.x1), z: klemme(boden.z, TISCH.z0, TISCH.z1) };
}

/** Wie weit es entlang des Strahls bis zur Oberseite ist, auch zu einer schrägen; `Infinity`, wenn er sie nicht von oben trifft. */
function wegBis(f: Flaeche, ort: Punkt3, r: Punkt3): number {
  const s = f.schraege, laengs = s?.achse ?? 'x', m = s ? (s.y1 - f.y) / (s.achse === 'x' ? f.b : f.t) : 0;
  const mitte = s ? (f.y + s.y1) / 2 : f.y, sinkt = r.y - m * r[laengs];
  return sinkt < -1e-3 ? (mitte + m * (ort[laengs] - f[laengs]) - ort.y) / sinkt : Infinity;
}
