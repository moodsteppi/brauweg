/**
 * Zustand der Zeigergesten der Bühne — ohne DOM und ohne three, damit sich
 * die heiklen Übergänge prüfen lassen: Wann wird aus einem Finger ein
 * Straßenzug, wann ein Tippen, und was passiert, wenn ein zweiter Finger
 * dazukommt oder der Browser die Geste abbricht?
 *
 * Zwei Fehler, die diese Trennung verhindert:
 * - `pointercancel` lief durch denselben Pfad wie `pointerup`: Ein vom
 *   System abgebrochener Touch (Scrollgeste, Anruf, Palm-Rejection) baute
 *   die gezogene Straße oder löste ein Tippen aus.
 * - Ein zweiter Finger setzte Zug und Bewegung kommentarlos zurück: Die
 *   Straßenvorschau blieb stehen, und beim Loslassen beider Finger rutschte
 *   ein Tippen durch, wenn sich danach keiner mehr weit genug bewegt hatte.
 */

export type Feld = [number, number];

export interface Zeiger {
  /** Letzte Position (clientX/Y). */
  x: number;
  y: number;
  /** Position beim Aufsetzen. */
  sx: number;
  sy: number;
  maus: boolean;
  knopf: number;
}

/** Was die Bühne nach einem Ereignis melden soll. */
export interface Gestenfolge {
  zugStart?: Feld;
  zug?: Feld;
  zugEnde?: Feld;
  /** Der Zug ist verworfen: Vorschau weg, nichts bauen. */
  zugAbbruch?: boolean;
  /** Ein Tippen mit diesem Zeiger (Feld/Gebäude sucht die Bühne selbst). */
  tippen?: Zeiger;
}

/** Ab so vielen Pixeln vom Aufsetzpunkt ist es kein Tippen mehr. */
export const TIPP_WEG = 8;

export class Gesten {
  readonly zeiger = new Map<number, Zeiger>();
  /** Einer der Finger hat sich weiter als `TIPP_WEG` bewegt. */
  bewegt = false;
  /** Ein Finger zieht gerade eine Straße. */
  zieht = false;
  /** Die Geste hatte zeitweise mehrere Finger oder wurde abgebrochen: kein Tippen mehr bis zum Ende. */
  verdorben = false;
  /** Das letzte Feld beim Ziehen: Endet der Finger über dem Himmel, schließt der Zug dort ab. */
  zugFeld: Feld | null = null;

  /**
   * Zeiger setzt auf. `feld` wird nur gefragt, wenn ein Zug beginnen darf
   * (erster Finger, Ziehmodus, linke Taste).
   */
  runter(id: number, x: number, y: number, maus: boolean, knopf: number, ziehModus: boolean, feld: () => Feld | null): Gestenfolge {
    this.zeiger.set(id, { x, y, sx: x, sy: y, maus, knopf });
    const aus: Gestenfolge = {};
    if (this.zeiger.size === 1) {
      // Eine neue Geste beginnt.
      this.bewegt = false;
      this.zieht = false;
      this.verdorben = false;
      this.zugFeld = null;
      if (ziehModus && knopf === 0) {
        const f = feld();
        if (f) {
          this.zieht = true;
          this.zugFeld = f;
          aus.zugStart = f;
        }
      }
      return aus;
    }
    // Weitere Finger: Ab jetzt ist es eine Mehrfingergeste (Zoomen/Drehen) bis zum letzten Loslassen.
    this.verdorben = true;
    if (this.zieht) {
      this.zieht = false;
      this.zugFeld = null;
      aus.zugAbbruch = true;
    }
    return aus;
  }

  /** Zeiger bewegt sich. `feld` wird nur beim Ziehen gefragt. Liefert den Zeiger vor der Bewegung (oder null). */
  bewege(id: number, x: number, y: number, feld: () => Feld | null): { vorher: { x: number; y: number }; zeiger: Zeiger; folge: Gestenfolge } | null {
    const z = this.zeiger.get(id);
    if (!z) return null;
    const vorher = { x: z.x, y: z.y };
    if (Math.hypot(x - z.sx, y - z.sy) > TIPP_WEG) this.bewegt = true;
    const folge: Gestenfolge = {};
    if (this.zieht && this.zeiger.size === 1) {
      const f = feld();
      if (f) {
        this.zugFeld = f;
        folge.zug = f;
      }
    }
    z.x = x;
    z.y = y;
    return { vorher, zeiger: z, folge };
  }

  /** Reguläres Loslassen (`pointerup`). Nur hier wird ein Zug übernommen oder getippt. */
  hoch(id: number, feld: () => Feld | null): Gestenfolge {
    const z = this.zeiger.get(id);
    this.zeiger.delete(id);
    const aus: Gestenfolge = {};
    if (!z || this.zeiger.size > 0) return aus;
    if (this.zieht) {
      const f = feld() ?? this.zugFeld;
      if (f) aus.zugEnde = f;
      this.zieht = false;
      this.zugFeld = null;
    }
    if (!this.bewegt && !this.verdorben && z.knopf === 0) aus.tippen = z;
    return aus;
  }

  /**
   * Abgebrochen (`pointercancel`, `lostpointercapture` ohne `pointerup`): Ein
   * laufender Zug wird verworfen, und die übrige Geste darf nicht mehr tippen.
   */
  abbruch(id: number): Gestenfolge {
    const z = this.zeiger.get(id);
    this.zeiger.delete(id);
    const aus: Gestenfolge = {};
    if (!z) return aus;
    this.verdorben = true;
    if (this.zieht) {
      this.zieht = false;
      this.zugFeld = null;
      aus.zugAbbruch = true;
    }
    return aus;
  }
}
