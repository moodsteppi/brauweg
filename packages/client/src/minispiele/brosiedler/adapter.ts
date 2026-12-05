/**
 * Brosiedler: der Adapter zwischen Kern-Sicht und Bühne.
 *
 * Der Kern kennt Felder (Boden 0–4, Bergstufe, Baum ja/nein, Straße ja/nein),
 * die Bühne will eine Landschaft (Eckhöhen, Bodenarten mit Acker und
 * Waldboden, Baumarten, Feldweg und Pflaster). Diese Übersetzung ist reine
 * Optik und steht deshalb hier und nicht im Kern: Ob unter einem Baum
 * Waldboden liegt oder ob eine Straße gepflastert aussieht, ändert keine
 * Regel. Was eine Regel wäre, kommt nur aus der Sicht.
 *
 * Die Bühne liest Gebäude und Schiffe in jedem Bild neu (`buehne/welt.ts`).
 * Gelände, Boden, Bäume und Straßen baut sie nur neu, wenn `version`
 * hochzählt — und seit dem 29.11.2026 nur die Felder in `welt.aenderungen`.
 * Darum zählt der Adapter nur hoch, wenn sich an den Feldern wirklich etwas
 * geändert hat, und nennt genau diese Felder. Woher er sie kennt: Der Kern
 * liefert in `kartenAenderungen` die Felder seit `kartenStand` (Bäume,
 * Straßen), dazu kommen die Grundflächen neuer, verschwundener und
 * aufgestiegener Gebäude. Vorher baute jeder gefällte Baum die ganze
 * 256er-Karte samt Kacheln und Splat neu — bei einem Holzfäller alle 20 s.
 *
 * Schiffe ziehen zwischen zwei Takten weich weiter (`bewege(anteil)`): Der
 * Kern setzt sie einmal je Spielsekunde, und ein Schiff, das jede Sekunde
 * ein Feld springt, sieht nach Ruckeln aus, nicht nach Segeln.
 */

import { GEBAEUDE, SCHIFFE, type Kartenstand, type Klima, type Sicht } from './kern';
import { BAUM, BODEN, STRASSE, eckhoehenAusFeldern, type BuehnenGebaeude, type BuehnenSchiff, type WeltDaten } from './buehne/welt';
import { BELAG, HAUS_STUFE, stadtplan, type Stadtplan } from './stadtbild';

/** Höhe der flachen Wiese — dieselbe wie in der Testwelt der Bühne, damit Gebäude dort wie dort stehen. */
export const EBENE = Math.fround(0.42);
const STRAND_HOEHE = Math.fround(0.2);
const HUEGEL_HOEHE = Math.fround(1.1);
const BERG_GRUND = 1.8;
const BERG_STUFE = 1.05;
/** So tief fällt der Meeresgrund je Feld Abstand zur Küste, bis höchstens `MEER_TIEF`. */
const MEER_ABFALL = 0.55;
const MEER_FLACH = -0.35;
const MEER_TIEF = -5.5;
/** So lange (Spielsekunden) steht ein neues Gebäude im Gerüst. Reine Anzeige: Der Kern baut sofort. */
export const BAUZEIT_ANZEIGE = 6;

/** Was der Adapter aus der Sicht braucht — schmal, damit Proben ihn ohne ganzen Spielstand füttern können. */
export type AdapterSicht = Pick<Sicht, 'takt' | 'karte' | 'kartenVersion' | 'gebaeudeVersion' | 'inseln' | 'gebaeude' | 'schiffe'> &
  Partial<Pick<Sicht, 'kartenAenderungen' | 'kartenKennung' | 'ich'>>;

/**
 * So viele Takte darf eine eigene Werkstatt ohne Arbeit sein, bevor ihr
 * Schild rot wird. Ein Betrieb meldet zwischen zwei Einheiten einen Takt
 * lang „arbeitet nicht“ (`produziere`: abliefern, dann neu anfangen) — ohne
 * die Schwelle blinkte jedes Schild einmal je Einheit rot.
 */
export const STILL_NACH = 3;

/**
 * Höhe eines Landfeldes (Wasser: siehe `grundhoehenFuer`). Dieselbe Funktion
 * für das Gelände, die Plateaus unter Gebäuden und die Bauvorschau — vorher
 * zählte ein Bergfeld beim Plateau als Wiese, und ein Gebäude darauf drückte
 * die Berghöhen seiner Grundfläche zu einer künstlichen Senke herunter.
 * In Float32 gerundet, wie `welt.hoehen` speichert (siehe `baueTeile`).
 */
export function feldhoehe(boden: number, stufe = 0): number {
  switch (boden) {
    case BODEN.strand:
      return STRAND_HOEHE;
    case BODEN.wiese:
      return EBENE;
    case BODEN.huegel:
      return HUEGEL_HOEHE;
    default:
      return Math.fround(BERG_GRUND + stufe * BERG_STUFE);
  }
}

function hash(i: number): number {
  let h = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Abstand jedes Wasserfeldes zur nächsten Küste (Breitensuche, 4er-Nachbarschaft), höchstens `grenze`. */
export function kuestenabstand(boden: Uint8Array, breite: number, hoehe: number, grenze = 12): Uint8Array {
  const n = breite * hoehe;
  const d = new Uint8Array(n).fill(255);
  const schlange = new Int32Array(n);
  let kopf = 0;
  let ende = 0;
  for (let i = 0; i < n; i++) {
    if (boden[i] !== BODEN.wasser) {
      d[i] = 0;
      schlange[ende++] = i;
    }
  }
  while (kopf < ende) {
    const i = schlange[kopf++];
    const weiter = d[i] + 1;
    if (weiter > grenze) continue;
    const x = i % breite;
    const y = (i - x) / breite;
    const nachbarn = [x > 0 ? i - 1 : -1, x < breite - 1 ? i + 1 : -1, y > 0 ? i - breite : -1, y < hoehe - 1 ? i + breite : -1];
    for (const j of nachbarn) {
      if (j >= 0 && d[j] > weiter) {
        d[j] = weiter;
        schlange[ende++] = j;
      }
    }
  }
  for (let i = 0; i < n; i++) if (d[i] === 255) d[i] = grenze;
  return d;
}

/** Baumart nach Klima, Boden und einem festen Zufall je Feld — derselbe Baum steht nach jedem Laden gleich da. */
export function baumart(klima: Klima | undefined, boden: number, feld: number): number {
  const z = hash(feld);
  if (boden === BODEN.strand) return klima === 'sued' ? BAUM.palme : BAUM.busch;
  if (klima === 'nord') return z < 0.7 ? BAUM.nadel : BAUM.birke;
  if (klima === 'sued') return z < 0.6 ? BAUM.laub : z < 0.85 ? BAUM.palme : BAUM.busch;
  if (boden === BODEN.huegel || boden === BODEN.berg) return z < 0.6 ? BAUM.nadel : BAUM.laub;
  return z < 0.55 ? BAUM.laub : z < 0.8 ? BAUM.nadel : BAUM.birke;
}

/** Gebäude, deren Grund nach Acker oder Erde aussieht. */
const ACKER = new Set(['weizenfeld', 'hopfengarten', 'weinberg', 'obstgarten']);
const GRUBE = new Set(['lehmgrube', 'sandgrube', 'erzmine', 'goldmine']);
/** Um diese Gebäude herum sind Straßen gepflastert: Dort ist die Stadt, nicht das Dorf. */
const PFLASTER_UM = new Set(['kontor', 'marktplatz', 'lagerhaus', 'kapelle', 'wirtshaus', 'badehaus']);

function gleich(a: ArrayLike<number>, b: ArrayLike<number>): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

/** Was der Adapter je Gebäude für die Felder braucht (Grundfläche, Plateau, Bodenart). */
interface Grundflaeche {
  id: number;
  art: string;
  x: number;
  y: number;
  groesse: number;
  /** Höhe des Plateaus. */
  hoehe: number;
  /** Pflaster rundum (Stadt). */
  stadt: boolean;
  /** Bodenart unter dem Gebäude, oder -1 = der Boden bleibt. */
  boden: number;
}

export class Weltadapter {
  readonly welt: WeltDaten;
  private kartenVersion = -1;
  /** Aufbau des Standes, zu dem `kartenVersion` gehört (-1 = unbekannt). */
  private kartenKennung = -1;
  private gebaeudeVersion = -1;
  private abstand: Uint8Array | null = null;
  private grundhoehen: Float32Array | null = null;
  /** Je Feld der Index in `gruende`, oder -1. */
  private belegung: Int32Array;
  private gruende: Grundflaeche[] = [];
  /** Je Gebäude-Id der Takt, an dem der Adapter es zuerst sah (für das Gerüst). */
  private erstGesehen = new Map<number, number>();
  private ersteAktualisierung = true;
  private gebaeudeNachId = new Map<number, BuehnenGebaeude>();
  /** Drehung laut Kern je Gebäude; `drehung` in der Welt kann das Stadtbild zur Straße hin ändern. */
  private kernDrehung = new Map<number, number>();
  private schiffeNachId = new Map<number, BuehnenSchiff>();
  /** Lage der Schiffe beim vorigen und beim jetzigen Takt. */
  private vorher = new Map<number, { x: number; y: number; kurs: number }>();
  private jetzt = new Map<number, { x: number; y: number; kurs: number }>();
  private takt = 0;
  /** Je eigener Werkstatt der Takt, seit dem sie nicht arbeitet (für das rote Schild). */
  private ruhtSeit = new Map<number, number>();
  /**
   * Das Stadtbild (Plätze, Höfe, Mauer …), neu gerechnet, sobald sich Gebäude oder Straßen ändern.
   * Bäume ändern es nicht: Ein Holzfäller fällt alle paar Sekunden einen, und der Plan kostet
   * auf dem Beispielstand rund 9 ms.
   */
  private plan: Stadtplan | null = null;

  constructor(breite: number, hoehe: number) {
    this.welt = {
      breite,
      hoehe,
      hoehen: new Float32Array((breite + 1) * (hoehe + 1)),
      boden: new Uint8Array(breite * hoehe),
      baum: new Uint8Array(breite * hoehe),
      strasse: new Uint8Array(breite * hoehe),
      version: 0,
      aenderungen: [],
      gebaeude: [],
      schiffe: [],
    };
    this.belegung = new Int32Array(breite * hoehe).fill(-1);
  }

  /**
   * Die Kartenversion, die der Adapter zuletzt übernommen hat — für
   * `sichtFuer(stand, spieler, adapter.kartenStand)`. Dann liefert der Kern
   * in `kartenAenderungen` nur die Felder seither, und der Adapter rechnet
   * nur diese nach. `undefined` vor dem ersten Mal: alles lesen.
   */
  get kartenStand(): Kartenstand | undefined {
    if (this.kartenVersion < 0) return undefined;
    // Mit Kennung: Nach einem Standwechsel liefert der Kern dann „alles neu“
    // statt einer leeren Liste zu einer zufällig gleichen Versionsnummer.
    return this.kartenKennung >= 0 ? { kennung: this.kartenKennung, version: this.kartenVersion } : this.kartenVersion;
  }

  /** Nach jedem Takt und jedem Befehl: die neue Sicht übernehmen. */
  aktualisiere(s: AdapterSicht): void {
    const k = s.karte;
    if (k.breite !== this.welt.breite || k.hoehe !== this.welt.hoehe) throw new Error('brosiedler: Kartengröße passt nicht zum Adapter');
    // Ein anderer Stand (geladen, gewechselt) kann zufällig dieselben
    // Versionsnummern tragen; dann gilt nichts Gemerktes mehr.
    const fremderStand = s.kartenKennung !== undefined && this.kartenKennung >= 0 && s.kartenKennung !== this.kartenKennung;
    const erste = this.ersteAktualisierung || fremderStand;
    // `null` = alles neu; sonst die Felder, die sich geändert haben können.
    let felder: Set<number> | null = erste ? null : new Set<number>();
    let planNeu = erste || !this.plan;
    if (s.gebaeudeVersion !== this.gebaeudeVersion || erste) {
      const alt = this.gruende;
      this.uebernimmGebaeude(s);
      this.baueBelegung(s);
      if (felder) this.markiereGebaeude(alt, this.gruende, felder);
      planNeu = true;
    }
    this.aktivUebernehmen(s);
    if (s.kartenVersion !== this.kartenVersion && felder) {
      // Ohne Liste (Log reicht nicht so weit, oder eine Probe ohne `seit`) wird alles verglichen.
      const liste = s.kartenAenderungen;
      if (!liste) felder = null;
      else {
        for (const f of liste) {
          felder.add(f);
          // Eine neue oder abgerissene Straße verschiebt Höfe, Tore und Hausfronten.
          if (!planNeu && !k.strasse[f] !== !this.welt.strasse[f]) planNeu = true;
          // Ein gefällter oder gewachsener Baum im Feldring macht dort Acker oder Wiese.
          if (!planNeu && this.plan?.feldring[f] && !k.baum[f] !== !this.welt.baum[f]) planNeu = true;
        }
      }
    }
    if (felder === null) planNeu = true;
    if (planNeu) this.planeStadt(s, felder);
    if (felder === null) this.baueAlles(s);
    else if (felder.size) this.baueTeile(s, felder);
    this.kartenVersion = s.kartenVersion;
    this.kartenKennung = s.kartenKennung ?? -1;
    this.gebaeudeVersion = s.gebaeudeVersion;
    this.uebernimmSchiffe(s);
    this.takt = s.takt;
    this.ersteAktualisierung = false;
    this.bewege(0);
  }

  /**
   * In jedem Bild: Zwischenstand der Bewegung (`anteil` 0–1 bis zum nächsten
   * Takt). Schiffe liegen zwischen ihrer vorigen und jetzigen Lage,
   * Gerüste wachsen weiter.
   */
  bewege(anteil: number): void {
    const a = Math.max(0, Math.min(1, anteil));
    for (const [id, b] of this.schiffeNachId) {
      const jetzt = this.jetzt.get(id);
      if (!jetzt) continue;
      const vor = this.vorher.get(id) ?? jetzt;
      b.x = vor.x + (jetzt.x - vor.x) * a;
      b.y = vor.y + (jetzt.y - vor.y) * a;
      // Kürzester Weg um den Kreis: von 350° nach 10° dreht das Schiff 20°, nicht 340°.
      const dk = ((((jetzt.kurs - vor.kurs) % 360) + 540) % 360) - 180;
      b.kurs = (vor.kurs + dk * a + 360) % 360;
    }
    const zeit = this.takt + a;
    for (const [id, g] of this.gebaeudeNachId) {
      const seit = this.erstGesehen.get(id);
      g.bau = seit === undefined ? 1 : Math.max(0, Math.min(1, (zeit - seit) / BAUZEIT_ANZEIGE));
    }
  }

  private uebernimmGebaeude(s: AdapterSicht): void {
    const liste: BuehnenGebaeude[] = [];
    const neu = new Map<number, BuehnenGebaeude>();
    const kern = new Map<number, number>();
    for (const g of s.gebaeude) {
      let b = this.gebaeudeNachId.get(g.id);
      if (!b) {
        b = { id: g.id, art: g.art, x: g.x, y: g.y, groesse: g.groesse, drehung: g.drehung, bau: 1, aktiv: false, besitzer: g.besitzer };
        // Beim ersten Bild steht alles schon fertig da — ein geladener Spielstand baut nicht alles neu auf.
        if (!this.ersteAktualisierung) this.erstGesehen.set(g.id, s.takt);
      }
      // Aufstieg (Hütte → Fachwerkhaus) und Eroberung ändern Art und Besitzer am selben Eintrag.
      // Beim Aufstieg steht das Haus kurz wieder im Gerüst: Die Stadt wächst sichtbar, statt dass
      // ein Haus von einem Bild aufs nächste ein anderes ist.
      if (b.art !== g.art && HAUS_STUFE[b.art] !== undefined && HAUS_STUFE[g.art] !== undefined && !this.ersteAktualisierung) {
        this.erstGesehen.set(g.id, s.takt);
      }
      b.art = g.art;
      b.x = g.x;
      b.y = g.y;
      b.groesse = g.groesse;
      b.drehung = this.plan?.drehung.get(g.id) ?? g.drehung;
      b.besitzer = g.besitzer;
      kern.set(g.id, g.drehung);
      neu.set(g.id, b);
      liste.push(b);
    }
    for (const id of this.erstGesehen.keys()) if (!neu.has(id)) this.erstGesehen.delete(id);
    this.gebaeudeNachId = neu;
    this.kernDrehung = kern;
    this.welt.gebaeude = liste;
  }

  /** „Arbeitet“ ändert sich jeden Takt, ohne dass die Gebäudeversion hochzählt. */
  private aktivUebernehmen(s: AdapterSicht): void {
    for (const g of s.gebaeude) {
      const b = this.gebaeudeNachId.get(g.id);
      if (!b) continue;
      // Häuser rauchen immer (Herdfeuer); Betriebe nur, wenn sie wirklich arbeiten.
      b.aktiv = g.haus ? true : g.arbeitet && !g.stillgelegt;
      // Werkstätten tragen ihr Erzeugnis als Schild über dem Dach (`buehne/warenzeichen.ts`):
      // Bei normalem Zoom sahen sich einige zu ähnlich. Rot nur für eigene — bei fremden ist
      // „steht still“ nicht unsere Sorge.
      const def = GEBAEUDE[g.art];
      if (def.gruppe !== 'werkstatt' || !def.betrieb) continue;
      b.ware = def.betrieb.ware;
      if (s.ich === undefined || g.besitzer !== s.ich || g.arbeitet) {
        this.ruhtSeit.delete(g.id);
        b.still = false;
        continue;
      }
      let seit = this.ruhtSeit.get(g.id);
      if (seit === undefined) this.ruhtSeit.set(g.id, (seit = s.takt));
      b.still = g.stillgelegt || !g.angeschlossen || s.takt - seit >= STILL_NACH;
    }
    if (this.ruhtSeit.size > s.gebaeude.length) for (const id of this.ruhtSeit.keys()) if (!this.gebaeudeNachId.has(id)) this.ruhtSeit.delete(id);
  }

  /**
   * Rechnet das Stadtbild neu: Belag je Feld (geänderte Felder kommen in `felder`), Höhe und
   * Hausfront je Gebäude, die Dinge für die Bühne. Ein Aufstieg zeigt dabei wieder das Gerüst
   * (siehe `uebernimmGebaeude`), so wächst die Stadt sichtbar.
   */
  private planeStadt(s: AdapterSicht, felder: Set<number> | null): void {
    const k = s.karte;
    const neu = stadtplan({ breite: k.breite, hoehe: k.hoehe, boden: k.boden, strasse: k.strasse, baum: k.baum, insel: k.insel }, s.gebaeude);
    const alt = this.plan;
    if (felder && alt) {
      for (let i = 0; i < neu.belag.length; i++) if (neu.belag[i] !== alt.belag[i]) felder.add(i);
    }
    this.plan = neu;
    for (const b of this.welt.gebaeude) {
      const g = this.kernDrehung.get(b.id) ?? b.drehung;
      b.drehung = neu.drehung.get(b.id) ?? g;
      const h = neu.hoehe.get(b.id);
      if (h === undefined) delete b.hoeheFaktor;
      else b.hoeheFaktor = h;
    }
    this.welt.stadtbild = neu.deko;
    this.welt.stadtbildVersion = (this.welt.stadtbildVersion ?? 0) + 1;
  }

  private uebernimmSchiffe(s: AdapterSicht): void {
    const sprung = s.takt !== this.takt;
    const liste: BuehnenSchiff[] = [];
    const neu = new Map<number, BuehnenSchiff>();
    const jetzt = new Map<number, { x: number; y: number; kurs: number }>();
    for (const sch of s.schiffe) {
      let b = this.schiffeNachId.get(sch.id);
      if (!b) b = { id: sch.id, art: sch.art, x: sch.x, y: sch.y, kurs: sch.kurs, tempo: 0, besitzer: sch.besitzer };
      b.art = sch.art;
      b.besitzer = sch.besitzer;
      b.tempo = sch.zustand === 'faehrt' ? SCHIFFE[sch.art].tempo : 0;
      const alt = this.jetzt.get(sch.id);
      const lage = { x: sch.x, y: sch.y, kurs: sch.kurs };
      // Weiter als drei Felder in einem Takt fährt kein Schiff: Das ist ein Sprung (neu gebaut,
      // Spielstand geladen), kein Segeln — dann ohne Gleiten an die neue Stelle. Im Zeitraffer
      // fährt es mehrere Takte je Bild; die Grenze wächst darum mit den Takten.
      const takte = Math.max(1, s.takt - this.takt);
      if (!alt || Math.hypot(alt.x - lage.x, alt.y - lage.y) > 3 * takte) this.vorher.set(sch.id, lage);
      else if (sprung) this.vorher.set(sch.id, alt);
      jetzt.set(sch.id, lage);
      neu.set(sch.id, b);
      liste.push(b);
    }
    for (const id of this.vorher.keys()) if (!jetzt.has(id)) this.vorher.delete(id);
    this.jetzt = jetzt;
    this.schiffeNachId = neu;
    this.welt.schiffe = liste;
  }

  // ---------------------------------------------------------------------------
  // Felder: Boden, Bäume, Straßen, Höhen
  //
  // Jedes Feld und jede Ecke rechnet dieselbe Funktion, ob die ganze Karte
  // neu entsteht oder nur ein paar Felder. So kann ein Teil-Update nie
  // anders aussehen als der volle Aufbau (adapter.test.ts prüft genau das).
  // ---------------------------------------------------------------------------

  private grundhoehenFuer(s: AdapterSicht): Float32Array {
    if (this.grundhoehen) return this.grundhoehen;
    const k = s.karte;
    const B = k.breite;
    const H = k.hoehe;
    if (!this.abstand) this.abstand = kuestenabstand(k.boden, B, H);
    const abstand = this.abstand;
    // Boden und Bergstufen ändern sich nie (nur Bäume und Straßen), also genügt einmal.
    this.grundhoehen = eckhoehenAusFeldern(B, H, (i) => {
      switch (k.boden[i]) {
        case BODEN.wasser:
          return Math.max(MEER_TIEF, MEER_FLACH - (abstand[i] - 1) * MEER_ABFALL);
        default:
          return feldhoehe(k.boden[i], k.stufe[i]);
      }
    });
    return this.grundhoehen;
  }

  /** Gebäude → Grundflächen mit Plateauhöhe und Bodenart, dazu die Belegung je Feld. */
  private baueBelegung(s: AdapterSicht): void {
    const k = s.karte;
    const B = k.breite;
    this.belegung.fill(-1);
    const gruende: Grundflaeche[] = [];
    for (const g of s.gebaeude) {
      const gr = g.groesse;
      // Plateau auf der Höhe des höchsten Feldes der Grundfläche: Ein Haus am Hang soll
      // nicht im Hügel versinken. Wiese und Strand liegen so auf ihrer eigenen Höhe.
      let h = STRAND_HOEHE;
      const j = gruende.length;
      for (let dy = 0; dy < gr; dy++) {
        for (let dx = 0; dx < gr; dx++) {
          const x = g.x + dx;
          const y = g.y + dy;
          if (x < 0 || y < 0 || x >= B || y >= k.hoehe) continue;
          const i = y * B + x;
          // Wasser unter einem Gebäude kennt der Kern nicht; es senkte das Plateau nur unter den Strand.
          if (k.boden[i] !== BODEN.wasser) h = Math.max(h, feldhoehe(k.boden[i], k.stufe[i]));
          this.belegung[i] = j;
        }
      }
      // Die Stufe aus dem Katalog statt aus `g.haus`: Fremde Häuser haben in der Sicht kein `haus`.
      const hausStufe = GEBAEUDE[g.art]?.haus;
      gruende.push({
        id: g.id,
        art: g.art,
        x: g.x,
        y: g.y,
        groesse: gr,
        hoehe: h,
        stadt: PFLASTER_UM.has(g.art) || (hausStufe !== undefined && hausStufe !== 'bauern'),
        boden: ACKER.has(g.art) ? BODEN.feld : GRUBE.has(g.art) ? BODEN.erde : -1,
      });
    }
    this.gruende = gruende;
  }

  /**
   * Felder, die ein neues, verschwundenes oder verwandeltes Gebäude berührt:
   * die Grundfläche (Boden, Plateau) und ein Feld rundum (Pflaster, Ecken).
   */
  private markiereGebaeude(alt: Grundflaeche[], neu: Grundflaeche[], felder: Set<number>): void {
    const schluessel = (g: Grundflaeche) => `${g.art}|${g.x}|${g.y}|${g.groesse}|${g.hoehe}`;
    const altNachId = new Map(alt.map((g) => [g.id, g]));
    const neuNachId = new Map(neu.map((g) => [g.id, g]));
    const B = this.welt.breite;
    const H = this.welt.hoehe;
    const rahmen = (g: Grundflaeche) => {
      for (let y = Math.max(0, g.y - 1); y <= Math.min(H - 1, g.y + g.groesse); y++) {
        for (let x = Math.max(0, g.x - 1); x <= Math.min(B - 1, g.x + g.groesse); x++) felder.add(y * B + x);
      }
    };
    for (const g of neu) {
      const a = altNachId.get(g.id);
      if (!a || schluessel(a) !== schluessel(g)) {
        rahmen(g);
        if (a) rahmen(a);
      }
    }
    for (const a of alt) if (!neuNachId.has(a.id)) rahmen(a);
  }

  /** Bodenart, Baum und Straße eines Feldes. */
  private feld(s: AdapterSicht, i: number): [number, number, number] {
    const k = s.karte;
    const B = k.breite;
    const b = k.boden[i];
    let boden: number = b === BODEN.berg && k.stufe[i] >= 3 ? BODEN.fels : b;
    let baum = 0;
    if (k.baum[i]) {
      const insel = k.insel[i];
      baum = baumart(insel >= 0 ? s.inseln[insel]?.klima : undefined, b, i);
      if (b === BODEN.wiese) boden = BODEN.waldboden;
    }
    const j = this.belegung[i];
    if (j >= 0 && this.gruende[j].boden >= 0) boden = this.gruende[j].boden;
    else if (j < 0 && !k.strasse[i] && this.plan) {
      const belag = this.plan.belag[i];
      if (belag === BELAG.platz) boden = BODEN.platz;
      else if (belag === BELAG.hof) boden = BODEN.hof;
      else if (belag === BELAG.garten) boden = BODEN.garten;
      // Unter einem Baum bleibt Waldboden: Ein Acker mit Baum darauf sähe nach Fehler aus.
      else if (belag === BELAG.acker && !baum) boden = BODEN.feld;
    }
    let strasse = 0;
    if (k.strasse[i]) {
      strasse = STRASSE.feldweg;
      // Pflaster, wenn ein Stadtgebäude im 3×3 um das Feld steht.
      const x = i % B;
      const y = (i - x) / B;
      for (let yy = Math.max(0, y - 1); yy <= Math.min(k.hoehe - 1, y + 1) && strasse !== STRASSE.pflaster; yy++) {
        for (let xx = Math.max(0, x - 1); xx <= Math.min(B - 1, x + 1); xx++) {
          const g = this.belegung[yy * B + xx];
          if (g >= 0 && this.gruende[g].stadt) {
            strasse = STRASSE.pflaster;
            break;
          }
        }
      }
    }
    return [boden, baum, strasse];
  }

  /** Höhe einer Ecke: das Plateau des Gebäudes, das sie berührt (das spätere gewinnt), sonst das Gelände. */
  private ecke(grund: Float32Array, cx: number, cy: number): number {
    const B = this.welt.breite;
    const H = this.welt.hoehe;
    let j = -1;
    for (let y = cy - 1; y <= cy; y++) {
      if (y < 0 || y >= H) continue;
      for (let x = cx - 1; x <= cx; x++) {
        if (x < 0 || x >= B) continue;
        const g = this.belegung[y * B + x];
        if (g > j) j = g;
      }
    }
    return j >= 0 ? this.gruende[j].hoehe : grund[cy * (B + 1) + cx];
  }

  private baueAlles(s: AdapterSicht): void {
    const B = this.welt.breite;
    const H = this.welt.hoehe;
    const n = B * H;
    const grund = this.grundhoehenFuer(s);
    const boden = new Uint8Array(n);
    const baum = new Uint8Array(n);
    const strasse = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const f = this.feld(s, i);
      boden[i] = f[0];
      baum[i] = f[1];
      strasse[i] = f[2];
    }
    const hoehen = new Float32Array((B + 1) * (H + 1));
    for (let cy = 0; cy <= H; cy++) for (let cx = 0; cx <= B; cx++) hoehen[cy * (B + 1) + cx] = this.ecke(grund, cx, cy);

    const w = this.welt;
    const geaendert = !gleich(w.hoehen, hoehen) || !gleich(w.boden, boden) || !gleich(w.baum, baum) || !gleich(w.strasse, strasse);
    if (!geaendert) return;
    w.hoehen = hoehen;
    w.boden = boden;
    w.baum = baum;
    w.strasse = strasse;
    // Vor dem ersten Bild baut die Bühne ohnehin alles; danach heißt `null` „alles neu“.
    w.aenderungen = w.version === 0 ? [] : null;
    w.version += 1;
  }

  /** Nur diese Felder (und ihre vier Ecken) nachrechnen; geänderte kommen in `welt.aenderungen`. */
  private baueTeile(s: AdapterSicht, felder: Set<number>): void {
    const w = this.welt;
    const B = w.breite;
    const grund = this.grundhoehenFuer(s);
    const geaendert: number[] = [];
    for (const i of felder) {
      if (i < 0 || i >= B * w.hoehe) continue;
      let anders = false;
      const f = this.feld(s, i);
      if (w.boden[i] !== f[0] || w.baum[i] !== f[1] || w.strasse[i] !== f[2]) {
        w.boden[i] = f[0];
        w.baum[i] = f[1];
        w.strasse[i] = f[2];
        anders = true;
      }
      const x = i % B;
      const y = (i - x) / B;
      for (let cy = y; cy <= y + 1; cy++) {
        for (let cx = x; cx <= x + 1; cx++) {
          // Auf Float32 gerundet wie der Speicher: Sonst galt eine unveränderte Hügelecke (1.1 gegen
          // gespeichert 1.10000002…) bei jedem Teil-Update als geändert und löste Bühnenupdates aus.
          const h = Math.fround(this.ecke(grund, cx, cy));
          const c = cy * (B + 1) + cx;
          if (w.hoehen[c] !== h) {
            w.hoehen[c] = h;
            anders = true;
          }
        }
      }
      if (anders) geaendert.push(i);
    }
    if (!geaendert.length) return;
    // Hat die Bühne die letzte Liste noch nicht abgeholt, wird angehängt; ein offenes „alles neu“ bleibt.
    if (Array.isArray(w.aenderungen)) for (const i of geaendert) w.aenderungen.push(i);
    else if (w.aenderungen === undefined) w.aenderungen = geaendert;
    w.version += 1;
  }
}

/** Höhe der Bauebene an einem Feld — für den Geist beim Bauen, damit er auf dem Boden steht wie das fertige Gebäude. */
export function bauhoehe(boden: number, stufe = 0): number {
  return feldhoehe(boden, stufe);
}
