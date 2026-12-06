/**
 * Brosiedler-Bühne: die schmale Schnittstelle zwischen Regelkern und Grafik.
 *
 * Die Bühne kennt den Kern nicht. Ein Adapter übersetzt den Spielstand in
 * eine `WeltDaten` und zählt `version` hoch, sobald sich Gelände, Boden,
 * Bäume oder Straßen ändern. Gebäude, Schiffe und Leute liest die Bühne in
 * jedem Bild neu: Das sind ein paar hundert Einträge, und so muss der Adapter
 * für einen Baufortschritt nichts melden.
 *
 * Koordinaten: 1 Einheit = 1 Feld. Feld (x, y) liegt in der Welt auf
 * X ∈ [x, x+1], Z ∈ [y, y+1]; seine Mitte ist (x + 0,5, y + 0,5). Der
 * Wasserspiegel liegt bei Y = 0.
 */

import type { Stadtdeko } from '../stadtbild';

/** Bodenarten. 0–4 sind dieselben Nummern wie `BOEDEN` im Kern. */
export const BODEN = {
  wasser: 0,
  strand: 1,
  wiese: 2,
  huegel: 3,
  berg: 4,
  /** Acker: gepflügte Furchen. */
  feld: 5,
  /** Dunkles Gras unter Wald. */
  waldboden: 6,
  /** Nackte Erde (Baustelle, Lehmgrube). */
  erde: 7,
  /** Nackter Fels. */
  fels: 8,
  /** Stadtplatz: Pflaster mit weichem Rand (Stadtbild, reine Optik). */
  platz: 9,
  /** Hof hinter dem Haus: Pflaster und gestampfte Erde. */
  hof: 10,
  /** Hausgarten: Beete und dunkles Gras. */
  garten: 11,
} as const;
export type BodenArt = (typeof BODEN)[keyof typeof BODEN];

/** Baumarten im Feld `baum`. 0 = kein Baum. */
export const BAUM = { keiner: 0, laub: 1, nadel: 2, birke: 3, palme: 4, busch: 5 } as const;

/** Straßen im Feld `strasse`. 0 = keine. */
export const STRASSE = { keine: 0, feldweg: 1, pflaster: 2 } as const;

export type Qualitaet = 'niedrig' | 'mittel' | 'hoch';
export type Wetter = 'klar' | 'wolkig' | 'regen' | 'nebel';

export interface BuehnenGebaeude {
  id: number;
  /** Gebäude-Id aus dem Katalog (`huette`, `kontor` …). Modell: `/brosiedler/modelle/<art>.glb`. */
  art: string;
  /** Linke obere Ecke der Grundfläche (Feld). */
  x: number;
  y: number;
  /** Kantenlänge der quadratischen Grundfläche in Feldern. */
  groesse: number;
  /** Vierteldrehungen 0–3 (0 = Vorderseite zeigt nach +Z). */
  drehung: number;
  /** Baufortschritt 0..1; 1 = fertig. Darunter stehen Gerüst und Baustelle. */
  bau: number;
  /** Arbeitet der Betrieb gerade? Dann raucht der Schornstein, die Mühle dreht sich. */
  aktiv: boolean;
  /** Spieler-Id; färbt Fahnen und Dächer leicht ein. */
  besitzer: number;
  /**
   * Optional: Ware, deren Symbol als Schild über dem Dach schwebt (Werkstätten,
   * `public/brosiedler/ui/<ware>.webp`). Fehlt sie, trägt das Gebäude kein Schild.
   */
  ware?: string;
  /** Optional: Der Betrieb steht still (Schild rot umrandet). */
  still?: boolean;
  /**
   * Optional: Höhe gegenüber dem Modell (Stadtbild: Häuser am Markt höher, Hütten am Rand flach).
   * Fehlt er, gilt 1.
   */
  hoeheFaktor?: number;
}

export interface BuehnenSchiff {
  id: number;
  /** `handelsschiff`, `kriegsschiff`, `piratenschiff`, `haendlerschiff`. Modell: `/brosiedler/modelle/schiff-<art>.glb`. */
  art: string;
  /** Feldkoordinaten, stetig (Feldmitte = x + 0,5). */
  x: number;
  y: number;
  /** Kurs in Grad wie im Kern: 0 = Osten (+X), 90 = Süden (+Z). */
  kurs: number;
  /** Fahrt in Feldern je Sekunde; 0 = liegt. Steuert Kielwasser und Bugwelle. */
  tempo: number;
  besitzer: number;
}

/**
 * Leute, die der Kern kennt (z. B. Träger mit Ware). Fehlt die Liste, lässt
 * die Bühne selbst Leute über die Straßen laufen.
 */
export interface BuehnenPerson {
  id: number;
  x: number;
  y: number;
  /** Laufrichtung in Grad wie bei Schiffen. */
  kurs: number;
  /** Läuft gerade (sonst steht er). */
  geht: boolean;
  /** Trägt eine Kiste. */
  traegt: boolean;
}

export interface WeltDaten {
  breite: number;
  hoehe: number;
  /**
   * Höhe je Feldecke, (breite + 1) × (hoehe + 1) Werte, Index = y * (breite + 1) + x.
   * Wasserspiegel 0; Land etwa 0,3–0,5, Hügel bis 2, Berge bis 6. Gebaut
   * wird auf ebenen Stellen: Alle vier Ecken eines bebauten Feldes sollen
   * gleich hoch sein (`ebneFlaeche`).
   */
  hoehen: Float32Array;
  /** Bodenart je Feld (`BODEN`), breite × hoehe. */
  boden: Uint8Array;
  /** Baumart je Feld (`BAUM`), breite × hoehe. */
  baum: Uint8Array;
  /** Straßenart je Feld (`STRASSE`), breite × hoehe. */
  strasse: Uint8Array;
  /** Zählt hoch, wenn sich hoehen/boden/baum/strasse geändert haben. */
  version: number;
  /**
   * Teil-Updates: Feldindizes (y * breite + x), die sich seit der letzten
   * Übernahme geändert haben. Der Adapter hängt neue Indizes an und zählt
   * `version` hoch; die Bühne übernimmt die Liste beim nächsten Bild und
   * setzt sie dann auf `[]` zurück. Dann baut sie nur die betroffenen Teile
   * neu (Splat-Ausschnitt, Kacheln, Bäume der Kachel).
   *
   * `null` = alles neu (z. B. neue Karte). Fehlt das Feld ganz (`undefined`),
   * baut die Bühne bei jeder neuen Version alles neu.
   */
  aenderungen?: number[] | null;
  gebaeude: BuehnenGebaeude[];
  schiffe: BuehnenSchiff[];
  /** Optional: Leute aus dem Kern. Ohne Liste erzeugt die Bühne selbst welche. */
  leute?: BuehnenPerson[];
  /**
   * Optional: Mauer, Stege, Boote und Kleinkram des Stadtbilds (`stadtbild.ts`). Die Bühne baut
   * ihre Netze neu, wenn `stadtbildVersion` hochzählt.
   */
  stadtbild?: Stadtdeko;
  stadtbildVersion?: number;
}

/**
 * Bauvorschau: das Modell halb durchsichtig auf einer umrandeten Stellfläche, grün = erlaubt,
 * rot = nicht. Bäume auf der Stellfläche blendet die Bühne dabei aus, das Raster zeigt sie nur
 * im Umfeld von drei Feldern.
 */
export interface Bauvorschau {
  art: string;
  x: number;
  y: number;
  groesse: number;
  drehung: number;
  erlaubt: boolean;
  /**
   * Optional: das Feld des Straßenanschlusses (am Rand der Grundfläche). Es bekommt ein eigenes
   * Zeichen, einen Pfeil zum Eingang. Fehlt die Angabe (`undefined`), sucht die Bühne selbst: eine
   * Straße am Rand der Grundfläche, am liebsten vor dem Eingang, sonst das Feld vor dem Eingang
   * als Vorschlag. `null` = kein Zeichen (z. B. Lager und Kontor, die selbst das Lager sind).
   */
  anschluss?: [number, number] | null;
  /**
   * Optional: Hat das Gebäude an diesem Feld Anschluss ans Lager? Ja = goldenes Zeichen, nein =
   * gestrichelter weißer Rahmen („hier fehlt die Straße“). Fehlt die Angabe, zählt eine Straße auf
   * dem Anschlussfeld als Anschluss.
   */
  angeschlossen?: boolean;
}

/** Straße beim Ziehen: die Felder, die gebaut würden. */
export interface StrassenVorschau {
  /** Feldindizes (y * breite + x). */
  felder: number[];
  erlaubt: boolean;
}

/** Reichweitenkreis (Förster, Dienste, Einfluss): Mitte in Feldkoordinaten (stetig), Radius in Feldern. */
export interface Reichweite {
  x: number;
  y: number;
  radius: number;
  /** CSS-Farbe, Vorgabe Gold. */
  farbe?: string;
}

/** Eingefärbte Felder (Einflussgebiet, Förster-Pflanzfelder …). */
export interface Feldmarkierung {
  felder: number[];
  farbe?: string;
}

/** Was hervorgehoben ist. */
export interface Auswahl {
  feld?: [number, number] | null;
  gebaeude?: number | null;
}

export function eckIndex(w: Pick<WeltDaten, 'breite'>, x: number, y: number): number {
  return y * (w.breite + 1) + x;
}

/**
 * Eckhöhen aus einer Höhe je Feld: jede Ecke ist der Mittelwert der bis zu
 * vier Felder, die sie berühren. Gleich hohe Nachbarn ergeben eine ebene
 * Fläche, Stufen werden zu weichen Böschungen. Für den Adapter gedacht
 * (Kern: Höhe aus `boden` und `stufe`).
 */
export function eckhoehenAusFeldern(breite: number, hoehe: number, feldhoehe: (i: number) => number): Float32Array {
  const aus = new Float32Array((breite + 1) * (hoehe + 1));
  for (let y = 0; y <= hoehe; y++) {
    for (let x = 0; x <= breite; x++) {
      let s = 0;
      let n = 0;
      for (let dy = -1; dy <= 0; dy++) {
        for (let dx = -1; dx <= 0; dx++) {
          const fx = x + dx;
          const fy = y + dy;
          if (fx < 0 || fy < 0 || fx >= breite || fy >= hoehe) continue;
          s += feldhoehe(fy * breite + fx);
          n++;
        }
      }
      aus[y * (breite + 1) + x] = n ? s / n : 0;
    }
  }
  return aus;
}

/** Setzt alle Ecken eines Rechtecks von Feldern auf eine Höhe (Bauplateau). */
export function ebneFlaeche(w: Pick<WeltDaten, 'breite' | 'hoehen'>, x: number, y: number, bx: number, by: number, wert: number): void {
  for (let j = y; j <= y + by; j++) for (let i = x; i <= x + bx; i++) w.hoehen[j * (w.breite + 1) + i] = wert;
}
