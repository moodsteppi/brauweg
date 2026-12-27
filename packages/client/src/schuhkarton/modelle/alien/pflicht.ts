/**
 * Die Pflicht ruft: Das Alien horcht auf (`ruf`), steht auf und geht (`geht`), ist fort (`weg`) und kommt
 * zurück (`kommt`). Hier stehen nur Zahlen: Wo ist sein Körper, wohin schaut es, was sieht man vom Nebenraum.
 *
 * Alles folgt aus Stufe, Anlass und Zeit seit Stufenbeginn. Ein Gerät, das mitten in `weg` dazukommt, zeigt so
 * dasselbe wie die anderen, und niemand muss Zwischenstände verschicken. Den weichen Übergang, wenn eine Stufe
 * vorzeitig endet, legt `Pflichtlauf` darüber.
 *
 * Alle Wege zählen ab dem Sitzplatz. Fort geht es zur Zimmertür bei großem x: Sie steht außerhalb jedes
 * Menschenbilds, dort kann es verschwinden, ohne dass man es verschwinden sieht.
 */
import { klemme, mische, stufe } from './netz';

export const PFLICHTSTUFEN = ['ruf', 'geht', 'weg', 'kommt'] as const;
export type PflichtStufe = (typeof PFLICHTSTUFEN)[number];
/** Dieselben Namen wie im Regelwerk der Fangjagd, 8a. Der Kern kennt sie noch nicht; sobald doch, gelten seine. */
export const ANLAESSE = ['kessel', 'fliege', 'suppe', 'kabel', 'socken'] as const;
export type SpielArt = (typeof ANLAESSE)[number];

export interface PflichtAngaben {
  stufe: PflichtStufe;
  /** Weshalb es weg muss. */
  spiel: SpielArt;
  /** Sekunden seit Beginn der Stufe. */
  seit: number;
}

/** Sekunden je Stufe. Wie lange `weg` dauert, entscheidet das Spiel. */
export const PFLICHT_DAUER = { ruf: 4, geht: 2, kommt: 2.5 } as const;

export interface Stoss {
  /** Sekunden seit Stufenbeginn. */
  zeit: number;
  /** 0 bis 1. */
  staerke: number;
  art: 'aufstehen' | 'schritt' | 'hinsetzen';
}
/**
 * Wann es rumst. Die Bewegung unten, die Kamera und der Klang lesen dieselbe Liste; eigene Zahlen an einer
 * der drei Stellen, und der Tritt käme neben dem Ton.
 */
export const STOESSE: Readonly<Record<PflichtStufe, readonly Stoss[]>> = {
  ruf: [],
  geht: [
    { zeit: 0.45, staerke: 0.7, art: 'aufstehen' },
    { zeit: 1.05, staerke: 0.8, art: 'schritt' },
    { zeit: 1.4, staerke: 0.6, art: 'schritt' },
    { zeit: 1.75, staerke: 0.45, art: 'schritt' },
  ],
  weg: [
    { zeit: 0.15, staerke: 0.25, art: 'schritt' },
    { zeit: 0.55, staerke: 0.12, art: 'schritt' },
  ],
  kommt: [
    { zeit: 0.1, staerke: 0.2, art: 'schritt' },
    { zeit: 0.45, staerke: 0.35, art: 'schritt' },
    { zeit: 0.8, staerke: 0.5, art: 'schritt' },
    { zeit: 1.15, staerke: 0.7, art: 'schritt' },
    { zeit: 1.5, staerke: 0.85, art: 'schritt' },
    { zeit: 2, staerke: 1, art: 'hinsetzen' },
  ],
};

/** Ausschlag des Wackelns, etwa -1 bis 1: für Kamera und lose Dinge, mal dem gewünschten Weg. */
export function stosswert(stufe_: PflichtStufe, t: number): number {
  let w = 0;
  for (const s of STOESSE[stufe_]) {
    const d = t - s.zeit;
    if (d > 0 && d < 0.6) w += s.staerke * Math.exp(-d * 9) * Math.sin(d * 42);
  }
  return w;
}

/** Was von einem Augenblick der Pflicht zu sehen ist. Nur Zahlen, damit sich zwei Bilder mischen lassen. */
export interface Pflichtbild {
  /** Versatz des ganzen Körpers und Drehung um die Hochachse. */
  x: number; y: number; z: number; dreh: number;
  /** 0 = sitzt, 1 = steht: schmaler, Kopf über dem Rumpf. */
  steht: number;
  /** Schwung der Beine und Arme beim Gehen, -1 bis 1. */
  schritt: number;
  /** Fühler hoch, Augen auf. */
  lauschen: number;
  /** Kopf: Höhe, Versatz zur Seite, Nicken, Neigung zusätzlich zur Stimmung. */
  kopfHoch: number; kopfSeit: number; nicken: number; neigung: number;
  /** Anteil des eigenen Blicks und sein Ziel, vom Körper aus gesehen. 0 = es schaut, wohin das Spiel will. */
  schau: number; schauX: number; schauY: number; schauZ: number;
  /** Finger zappeln, freie Hand trommelt. */
  unruhe: number;
  /** 1 = Hände auf dem Tisch, 0 = sie hängen an der Seite. Gilt nur, wenn das Spiel die Hände nicht mehr führt. */
  stuetz: number;
  stuhlX: number; stuhlZ: number; stuhlDreh: number;
  /** Lichtschein aus dem Nebenraum an der Wand. */
  licht: number;
  /** Schatten des Alien darin: Deckkraft, Ort, Größe. */
  schatten: number; schattenX: number; schattenGross: number;
  /** Was im Nebenraum los ist, je Anlass 0 bis 1. */
  kessel: number; fliege: number; suppe: number; kabel: number; socken: number;
}

export const leeresBild = (): Pflichtbild => ({
  x: 0, y: 0, z: 0, dreh: 0, steht: 0, schritt: 0, lauschen: 0, kopfHoch: 0, kopfSeit: 0, nicken: 0, neigung: 0,
  schau: 0, schauX: 12, schauY: 0.8, schauZ: 6, unruhe: 0, stuetz: 1, stuhlX: 0, stuhlZ: 0, stuhlDreh: 0,
  licht: 0, schatten: 0, schattenX: 25, schattenGross: 0.6, kessel: 0, fliege: 0, suppe: 0, kabel: 0, socken: 0,
});
const LEER = leeresBild();
const FELDER = Object.keys(LEER) as (keyof Pflichtbild)[];

/** Ab diesem Versatz ist es durch die Tür und wird nicht mehr gezeichnet. */
export const FORT = 58;
/** So weit hebt es sich beim Aufstehen. Höher verschwände der Kopf für jeden im Haus über dem Bildrand. */
const HUB = 8;
/** Weg vom Stuhl zur Tür: erst hinter dem Tisch entlang (Ecke 36 weiter rechts, 7 weiter vorn), dann hinaus. */
const WEG: readonly (readonly [number, number])[] = [[0, 0], [26, 3], [48, -1], [62, -20]];

function aufWeg(b: Pflichtbild, s: number): void {
  const u = 1 - s;
  const [p, q, r, e] = [u * u * u, 3 * u * u * s, 3 * u * s * s, s * s * s];
  b.x = p * WEG[0]![0] + q * WEG[1]![0] + r * WEG[2]![0] + e * WEG[3]![0];
  b.z = p * WEG[0]![1] + q * WEG[1]![1] + r * WEG[2]![1] + e * WEG[3]![1];
}

/** Gehen nach der Stoßliste: Auf jedem Stoß setzt ein Fuß auf, dazwischen federt der Körper hoch. */
function gehen(b: Pflichtbild, stufe_: 'geht' | 'kommt', t: number, anteil: number): void {
  const fuesse = STOESSE[stufe_].filter((s) => s.art === 'schritt');
  const takt = fuesse[1]!.zeit - fuesse[0]!.zeit;
  const phase = ((t - fuesse[0]!.zeit) / takt) * Math.PI;
  b.schritt = Math.cos(phase) * anteil;
  b.y += Math.abs(Math.sin(phase)) * 1.3 * anteil;
  b.neigung += Math.cos(phase) * 0.07 * anteil;
}

/** Ein kurzer Ausschlag um `mitte`, 0 bis 1 bis 0. */
const huepfer = (t: number, mitte: number, breite: number) => Math.max(0, 1 - Math.abs(t - mitte) / breite) ** 2 * (3 - 2 * Math.max(0, 1 - Math.abs(t - mitte) / breite));

/** Hier regt sich nur der Kopf: Rückte der Körper, nähme er die Greifhand mit, und die gehört noch dem Spiel. */
function ruf(b: Pflichtbild, spiel: SpielArt, t: number): void {
  // Es horcht, schaut noch einmal zurück zu den Menschen, und dann zieht es den Blick endgültig hinüber.
  const erst = stufe(0.12, 0.4, t) * stufe(1.75, 1.35, t);
  const dann = stufe(1.95, 2.35, t);
  b.lauschen = stufe(0, 0.25, t);
  b.kopfHoch = 1.1 * huepfer(t, 0.3, 0.3) + 0.8 * dann;
  b.schau = Math.max(erst, dann);
  Object.assign(b, { schauX: 60, schauY: 15, schauZ: 9 });
  b.neigung = 0.14 * erst + 0.1 * dann;
  b.unruhe = mische(0.35, 1, dann) * stufe(0.2, 0.7, t);
  b.licht = 0.75 * stufe(0.5, 1.6, t);
  b[spiel] = stufe(0.6, 1.8, t);
  switch (spiel) {
    case 'kessel':
      // Das Pfeifen geht durch und durch: Es wird immer länger und zittert.
      b.kopfHoch += 1.2 * stufe(2, 4, t);
      b.neigung += 0.05 * Math.sin(t * 34) * stufe(1.6, 3, t);
      break;
    case 'fliege': {
      // Der Kopf fährt der Fliege nach.
      const w = t * 5.2;
      b.schauX += -22 * (0.5 + 0.5 * Math.sin(w)) * dann;
      b.schauY += 9 * Math.sin(w * 1.7) * dann;
      b.neigung += 0.2 * Math.sin(w) * dann;
      break;
    }
    case 'suppe':
      // Es schnuppert dreimal, Nase hoch, und lehnt sich zum Geruch hin.
      for (const m of [2.3, 2.85, 3.4]) b.nicken -= 0.55 * huepfer(t, m, 0.26);
      b.kopfSeit = 2.2 * dann;
      break;
    case 'kabel':
      // Es duckt sich und sucht oben die Lampe.
      b.kopfHoch -= 2.6 * dann;
      b.schauY += 30 * dann;
      b.neigung += 0.12 * Math.sin(t * 3.4) * dann;
      break;
    case 'socken':
      // Piep, piep, piep: Bei jedem Ton zuckt es zusammen.
      for (const m of [2.2, 2.8, 3.4]) {
        const p = huepfer(t, m, 0.2);
        b.kopfHoch += 1.4 * p;
        b.neigung += 0.22 * p;
      }
  }
}

/** Der Stuhl bleibt weggeschoben und schräg stehen; nach dem Aufstehen pendelt er kurz aus. */
function stuhlFort(b: Pflichtbild, anteil: number, seit: number): void {
  b.stuhlX = -5.5 * anteil;
  b.stuhlZ = 1.2 * anteil;
  b.stuhlDreh = 0.42 * anteil + (seit > 0 ? 0.16 * Math.sin(seit * 7) * Math.exp(-seit * 1.8) : 0);
}

function geht(b: Pflichtbild, spiel: SpielArt, t: number): void {
  const auf = stufe(0.4, 0.85, t);
  // Erst ein kleines Einsacken: Schwung holen.
  b.y = HUB * auf - 0.9 * huepfer(t, 0.34, 0.18);
  b.steht = auf;
  b.stuetz = stufe(0.98, 0.72, t);
  b.lauschen = 1;
  aufWeg(b, klemme((t - 0.78) / 1.22, 0, 1) ** 1.15);
  b.dreh = -0.95 * stufe(0.6, 1.15, t);
  gehen(b, 'geht', t, stufe(0.8, 1.05, t));
  // Von sich aus geradeaus, also dorthin, wo es hingeht.
  b.schau = 1;
  Object.assign(b, { schauX: mische(60, 14, stufe(0.5, 1, t)), schauY: 14, schauZ: 0 });
  b.neigung += 0.1 * (1 - auf);
  stuhlFort(b, stufe(0.45, 0.95, t), t - 0.95);
  b.licht = 0.75 + 0.25 * auf;
  b[spiel] = 1;
}

function weg(b: Pflichtbild, spiel: SpielArt, t: number): void {
  aufWeg(b, 1);
  Object.assign(b, { y: HUB, steht: 1, dreh: -0.95, stuetz: 0, lauschen: 1, schau: 1, schauX: 14, schauY: 14, schauZ: 0 });
  stuhlFort(b, 1, t + PFLICHT_DAUER.geht - 0.95);
  b.licht = 1;
  b[spiel] = 1;
}

function kommt(b: Pflichtbild, t: number): void {
  // Erst nur der Schatten: Er schiebt sich in den Lichtschein und wächst mit jedem Schritt.
  b.licht = stufe(2.3, 1.7, t);
  b.schatten = stufe(0, 0.2, t) * stufe(1.65, 1.2, t);
  b.schattenX = mische(14, -7, stufe(0.05, 1.15, t));
  b.schattenGross = mische(0.7, 1.12, stufe(0.05, 1.2, t));
  aufWeg(b, 1 - stufe(0.55, 1.62, t));
  const ab = stufe(1.6, 2, t);
  // Es plumpst: kurz tiefer als der Sitz, dann federt es zurück.
  b.y = HUB * (1 - ab) - 1.1 * huepfer(t, 2.07, 0.16);
  b.steht = 1 - ab;
  // Beim Hereinkommen sieht man schon sein Gesicht, zuletzt dreht es sich ganz zum Haus.
  b.dreh = 1.15 * stufe(1.75, 1.3, t);
  gehen(b, 'kommt', t, stufe(1.65, 1.45, t));
  b.stuetz = stufe(1.5, 1.85, t);
  b.lauschen = stufe(2.4, 1.6, t);
  stuhlFort(b, stufe(1.95, 1.45, t), 0);
  // Im Sitzen fährt der erste Blick einmal quer durch das Haus.
  b.schau = stufe(2.5, 2.38, t);
  Object.assign(b, { schauX: 12 + 9 * Math.sin((t - 1.6) * 3.6), schauY: mische(14, 0.8, stufe(1.45, 1.75, t)), schauZ: mische(0, 5, ab) });
}

/** Das Bild zur Stufe. `null` heißt: keine Pflicht, alles wie sonst. */
export function pflichtbild(aus: Pflichtbild, p: PflichtAngaben | null): Pflichtbild {
  Object.assign(aus, LEER);
  if (!p) return aus;
  if (p.stufe === 'ruf') ruf(aus, p.spiel, Math.min(p.seit, PFLICHT_DAUER.ruf));
  else if (p.stufe === 'geht') geht(aus, p.spiel, Math.min(p.seit, PFLICHT_DAUER.geht));
  else if (p.stufe === 'weg') weg(aus, p.spiel, p.seit);
  else kommt(aus, Math.min(p.seit, PFLICHT_DAUER.kommt));
  return aus;
}

/** Aus Angaben von außen wird entweder eine brauchbare Pflicht oder keine. */
function geprueft(p: PflichtAngaben | null): PflichtAngaben | null {
  if (!p || !PFLICHTSTUFEN.includes(p.stufe)) return null;
  return {
    stufe: p.stufe,
    spiel: ANLAESSE.includes(p.spiel) ? p.spiel : 'kessel',
    seit: Number.isFinite(p.seit) ? Math.max(0, p.seit) : 0,
  };
}

/** Von hier an zählt die Uhr des Nebenraums; so läuft der Dampf über Stufenwechsel hinweg weiter. */
const UHR_AB = { ruf: 0, geht: PFLICHT_DAUER.ruf, weg: PFLICHT_DAUER.ruf + PFLICHT_DAUER.geht } as const;

/** Lässt die Zeit laufen und zieht beim Stufenwechsel den Unterschied zum gezeigten Bild weich heraus. */
export class Pflichtlauf {
  readonly bild = leeresBild();
  /** Uhr für Dampf, Fliege und Flackern. */
  uhr = 0;
  private jetzt: PflichtAngaben | null = null;
  private readonly rest = Object.fromEntries(FELDER.map((k) => [k, 0])) as unknown as Pflichtbild;
  private uhrRest = 0;
  private restZeit = 0;
  private restDauer = 1;
  /** Wurde die Zeit gerade von außen gesetzt? Dann zählt sie, und das nächste Bild rechnet nichts dazu. */
  private gesetzt = false;

  get stufe(): PflichtStufe | null {
    return this.jetzt?.stufe ?? null;
  }
  /** Das Spiel führt Hand und Blick erst wieder, wenn es sitzt. */
  get fort(): boolean {
    return this.jetzt !== null && this.jetzt.stufe !== 'ruf';
  }
  /** Es gibt etwas zu zeigen, und sei es nur das Ausklingen. */
  get laeuft(): boolean {
    return this.jetzt !== null || this.restZeit > 0;
  }

  setze(roh: PflichtAngaben | null): void {
    const p = geprueft(roh);
    const alt = this.jetzt;
    this.jetzt = p;
    this.gesetzt = p !== null;
    if (alt?.stufe === p?.stufe && alt?.spiel === p?.spiel) return;
    // Differenz merken: Das nächste Bild ist genau das letzte, danach läuft sie auf null.
    const neu = pflichtbild(leeresBild(), p);
    for (const k of FELDER) this.rest[k] = this.bild[k] - neu[k];
    this.uhrRest = p && p.stufe !== 'kommt' ? this.uhr - UHR_AB[p.stufe] - p.seit : 0;
    // Ein weiter Weg braucht länger, sonst schösse es durchs Zimmer.
    this.restDauer = 0.3 + 0.6 * klemme(Math.hypot(this.rest.x, this.rest.z) / 40, 0, 1);
    this.restZeit = this.restDauer;
  }

  /** Ohne Übergang: für ein Gerät, das mitten hineinkommt. */
  sofort(): void {
    this.restZeit = 0;
    this.uhrRest = 0;
  }

  schritt(dt: number): Pflichtbild {
    const p = this.jetzt;
    if (p && !this.gesetzt) p.seit += dt;
    this.gesetzt = false;
    pflichtbild(this.bild, p);
    const anteil = this.restZeit / this.restDauer;
    if (p && p.stufe !== 'kommt') this.uhr = UHR_AB[p.stufe] + p.seit + this.uhrRest * weich(anteil);
    else this.uhr += dt;
    if (this.restZeit > 0) {
      const w = weich(anteil);
      for (const k of FELDER) this.bild[k] += this.rest[k] * w;
      this.restZeit = Math.max(0, this.restZeit - dt);
    }
    return this.bild;
  }
}

const weich = (x: number) => (x > 0 ? x * x * (3 - 2 * x) : 0);
