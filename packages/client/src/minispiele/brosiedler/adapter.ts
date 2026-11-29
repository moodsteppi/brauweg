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
 * hochzählt — das kostet dort ein Neuaufbauen der Geländekacheln. Darum
 * zählt der Adapter nur hoch, wenn sich an den Feldern wirklich etwas
 * geändert hat, nicht schon, wenn der Kern eine neue Version meldet.
 *
 * Schiffe ziehen zwischen zwei Takten weich weiter (`bewege(anteil)`): Der
 * Kern setzt sie einmal je Spielsekunde, und ein Schiff, das jede Sekunde
 * ein Feld springt, sieht nach Ruckeln aus, nicht nach Segeln.
 */

import { GEBAEUDE, SCHIFFE, type Klima, type Sicht } from './kern';
import { BAUM, BODEN, STRASSE, eckhoehenAusFeldern, ebneFlaeche, type BuehnenGebaeude, type BuehnenSchiff, type WeltDaten } from './buehne/welt';

/** Höhe der flachen Wiese — dieselbe wie in der Testwelt der Bühne, damit Gebäude dort wie dort stehen. */
export const EBENE = Math.fround(0.42);
const STRAND_HOEHE = Math.fround(0.2);
const HUEGEL_HOEHE = 1.1;
const BERG_GRUND = 1.8;
const BERG_STUFE = 1.05;
/** So tief fällt der Meeresgrund je Feld Abstand zur Küste, bis höchstens `MEER_TIEF`. */
const MEER_ABFALL = 0.55;
const MEER_FLACH = -0.35;
const MEER_TIEF = -5.5;
/** So lange (Spielsekunden) steht ein neues Gebäude im Gerüst. Reine Anzeige: Der Kern baut sofort. */
export const BAUZEIT_ANZEIGE = 6;

/** Was der Adapter aus der Sicht braucht — schmal, damit Proben ihn ohne ganzen Spielstand füttern können. */
export type AdapterSicht = Pick<Sicht, 'takt' | 'karte' | 'kartenVersion' | 'gebaeudeVersion' | 'inseln' | 'gebaeude' | 'schiffe'>;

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

export class Weltadapter {
  readonly welt: WeltDaten;
  private kartenVersion = -1;
  private gebaeudeVersion = -1;
  private abstand: Uint8Array | null = null;
  private grundhoehen: Float32Array | null = null;
  /** Je Gebäude-Id der Takt, an dem der Adapter es zuerst sah (für das Gerüst). */
  private erstGesehen = new Map<number, number>();
  private ersteAktualisierung = true;
  private gebaeudeNachId = new Map<number, BuehnenGebaeude>();
  private schiffeNachId = new Map<number, BuehnenSchiff>();
  /** Lage der Schiffe beim vorigen und beim jetzigen Takt. */
  private vorher = new Map<number, { x: number; y: number; kurs: number }>();
  private jetzt = new Map<number, { x: number; y: number; kurs: number }>();
  private takt = 0;

  constructor(breite: number, hoehe: number) {
    this.welt = {
      breite,
      hoehe,
      hoehen: new Float32Array((breite + 1) * (hoehe + 1)),
      boden: new Uint8Array(breite * hoehe),
      baum: new Uint8Array(breite * hoehe),
      strasse: new Uint8Array(breite * hoehe),
      version: 0,
      gebaeude: [],
      schiffe: [],
    };
  }

  /** Nach jedem Takt und jedem Befehl: die neue Sicht übernehmen. */
  aktualisiere(s: AdapterSicht): void {
    const k = s.karte;
    if (k.breite !== this.welt.breite || k.hoehe !== this.welt.hoehe) throw new Error('brosiedler: Kartengröße passt nicht zum Adapter');
    const feldNeu = s.kartenVersion !== this.kartenVersion || s.gebaeudeVersion !== this.gebaeudeVersion;
    if (s.gebaeudeVersion !== this.gebaeudeVersion || this.ersteAktualisierung) this.uebernimmGebaeude(s);
    this.aktivUebernehmen(s);
    if (feldNeu) this.baueFelder(s);
    this.kartenVersion = s.kartenVersion;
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
    for (const g of s.gebaeude) {
      let b = this.gebaeudeNachId.get(g.id);
      if (!b) {
        b = { id: g.id, art: g.art, x: g.x, y: g.y, groesse: g.groesse, drehung: g.drehung, bau: 1, aktiv: false, besitzer: g.besitzer };
        // Beim ersten Bild steht alles schon fertig da — ein geladener Spielstand baut nicht alles neu auf.
        if (!this.ersteAktualisierung) this.erstGesehen.set(g.id, s.takt);
      }
      // Aufstieg (Hütte → Fachwerkhaus) und Eroberung ändern Art und Besitzer am selben Eintrag.
      b.art = g.art;
      b.x = g.x;
      b.y = g.y;
      b.groesse = g.groesse;
      b.drehung = g.drehung;
      b.besitzer = g.besitzer;
      neu.set(g.id, b);
      liste.push(b);
    }
    for (const id of this.erstGesehen.keys()) if (!neu.has(id)) this.erstGesehen.delete(id);
    this.gebaeudeNachId = neu;
    this.welt.gebaeude = liste;
  }

  /** „Arbeitet“ ändert sich jeden Takt, ohne dass die Gebäudeversion hochzählt. */
  private aktivUebernehmen(s: AdapterSicht): void {
    for (const g of s.gebaeude) {
      const b = this.gebaeudeNachId.get(g.id);
      if (!b) continue;
      // Häuser rauchen immer (Herdfeuer); Betriebe nur, wenn sie wirklich arbeiten.
      b.aktiv = g.haus ? true : g.arbeitet && !g.stillgelegt;
    }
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
      // Spielstand geladen), kein Segeln — dann ohne Gleiten an die neue Stelle.
      if (!alt || Math.hypot(alt.x - lage.x, alt.y - lage.y) > 3) this.vorher.set(sch.id, lage);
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

  private baueFelder(s: AdapterSicht): void {
    const k = s.karte;
    const B = k.breite;
    const H = k.hoehe;
    const n = B * H;
    if (!this.abstand) this.abstand = kuestenabstand(k.boden, B, H);
    const abstand = this.abstand;
    if (!this.grundhoehen) {
      // Boden und Bergstufen ändern sich nie (nur Bäume und Straßen), also genügt einmal.
      this.grundhoehen = eckhoehenAusFeldern(B, H, (i) => {
        switch (k.boden[i]) {
          case BODEN.wasser:
            return Math.max(MEER_TIEF, MEER_FLACH - (abstand[i] - 1) * MEER_ABFALL);
          case BODEN.strand:
            return STRAND_HOEHE;
          case BODEN.wiese:
            return EBENE;
          case BODEN.huegel:
            return HUEGEL_HOEHE;
          default:
            return BERG_GRUND + k.stufe[i] * BERG_STUFE;
        }
      });
    }

    const boden = new Uint8Array(n);
    const baum = new Uint8Array(n);
    const strasse = new Uint8Array(n);
    const pflaster = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const b = k.boden[i];
      boden[i] = b === BODEN.berg && k.stufe[i] >= 3 ? BODEN.fels : b;
      if (k.baum[i]) {
        const insel = k.insel[i];
        baum[i] = baumart(insel >= 0 ? s.inseln[insel]?.klima : undefined, b, i);
        if (b === BODEN.wiese) boden[i] = BODEN.waldboden;
      }
    }

    const hoehen = this.grundhoehen.slice();
    const welt = { breite: B, hoehen };
    for (const g of s.gebaeude) {
      const gr = g.groesse;
      // Plateau auf der Höhe des höchsten Feldes der Grundfläche: Ein Haus am Hang soll
      // nicht im Hügel versinken. Wiese und Strand liegen so auf ihrer eigenen Höhe.
      let h = STRAND_HOEHE;
      for (let dy = 0; dy < gr; dy++) {
        for (let dx = 0; dx < gr; dx++) {
          const i = (g.y + dy) * B + g.x + dx;
          const fb = k.boden[i];
          h = Math.max(h, fb === BODEN.strand ? STRAND_HOEHE : fb === BODEN.huegel ? HUEGEL_HOEHE : EBENE);
          if (ACKER.has(g.art)) boden[i] = BODEN.feld;
          else if (GRUBE.has(g.art)) boden[i] = BODEN.erde;
        }
      }
      ebneFlaeche(welt, g.x, g.y, gr, gr, h);
      // Die Stufe aus dem Katalog statt aus `g.haus`: Fremde Häuser haben in der Sicht kein `haus`.
      const hausStufe = GEBAEUDE[g.art]?.haus;
      const stadt = PFLASTER_UM.has(g.art) || (hausStufe !== undefined && hausStufe !== 'bauern');
      if (stadt) {
        for (let y = Math.max(0, g.y - 1); y <= Math.min(H - 1, g.y + gr); y++) {
          for (let x = Math.max(0, g.x - 1); x <= Math.min(B - 1, g.x + gr); x++) pflaster[y * B + x] = 1;
        }
      }
    }
    for (let i = 0; i < n; i++) if (k.strasse[i]) strasse[i] = pflaster[i] ? STRASSE.pflaster : STRASSE.feldweg;

    const w = this.welt;
    const geaendert = !gleich(w.hoehen, hoehen) || !gleich(w.boden, boden) || !gleich(w.baum, baum) || !gleich(w.strasse, strasse);
    if (!geaendert) return;
    w.hoehen = hoehen;
    w.boden = boden;
    w.baum = baum;
    w.strasse = strasse;
    w.version += 1;
  }
}

/** Höhe der Bauebene an einem Feld — für den Geist beim Bauen, damit er auf dem Boden steht. */
export function bauhoehe(boden: number): number {
  return boden === BODEN.strand ? STRAND_HOEHE : boden === BODEN.huegel ? HUEGEL_HOEHE : EBENE;
}
