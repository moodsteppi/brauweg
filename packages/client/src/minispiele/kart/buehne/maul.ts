/**
 * Das Totenkopfmaul der Piratenbucht: wo der Schädel steht und welches Stück
 * Fahrbahn seine Zunge ist.
 *
 * Robin, 07.12.2026: „stell dir vor, wie viel cooler es wäre, wenn du statt
 * durch diesen stumpfen Burgtunnel wieder durch das Maul von dem Schädel
 * fährst und so auf der Zunge lang“. Der Schädel (`schaedel`) streckt seine
 * Zunge als Rampe heraus; sie steigt wie die Fahrbahn davor. Auf der Zunge
 * und im Rachen zeichnet Strassenbau keinen Belag — dort ist das Modell
 * selbst der Boden. Ab dem Rachenende (`ANKER`) ist der Fels ausgeschnitten
 * (Werkstatt bucht/schnitt2.py), und die Höhle (`gangstueck`, mehrfach hintereinander) schließt an.
 *
 * Buchtwelt (Aufstellung, Inselboden) und Strassenbau lesen beide hier, damit
 * Schädel und Fahrbahnlücke nie auseinanderlaufen.
 */
import { type Strecke, abtastungBei } from '../strecke';

/** Höhe des Schädels in Einheiten. Bei 36 ist die Zunge ~16 breit (Fahrbahn 12) und steigt um 3,6. */
export const SCHAEDEL_MASS = 36;

/*
 * Maße des Modells (Höhe 1, Front bei +Z, Zunge vorn), gemessen in der
 * Werkstatt mit bucht/boden.py (Strahl von oben entlang der Maulmitte):
 * Zungenspitze bei z 0,757 (Oberkante 0,061), Rachenboden bei z −0,38 auf
 * 0,163, dazwischen steigt die Zunge gleichmäßig wie eine Rampe.
 */
const ZUNGE_SPITZE = 0.757;
const ANKER = -0.38;
const BODEN_ANKER = 0.163;
/** Die Maulmitte liegt nicht genau auf der Modellachse. */
const MAUL_X = -0.03;
/** Das Rachenende liegt so weit hinter der Einfahrt in den Höhlentunnel (Planpunkt `art: 'tunnel'`).
 * Ausprobiert gegen die Planhöhen der Zunge (Werkstatt bucht/zunge2.ts): So liegt die Fahrbahn
 * überall höchstens 0,17 neben der Zungenoberkante. */
const ANKER_NACH_EINFAHRT = 7;

export interface Maul {
  /** Fahrbahn ohne Belag (Zunge und Rachen), als Weg auf der Hauptstrecke. */
  von: number;
  bis: number;
  /** Stelle des Schädels (Modellmitte) und seine Bodenhöhe. */
  x: number;
  z: number;
  boden: number;
  /** Drehung (Grad) wie `zu`: Das Maul schaut gegen die Fahrtrichtung. */
  dreh: number;
  mass: number;
  /** Höhlenrichtung (Einheitsvektor) und -strecke. */
  tx: number;
  tz: number;
  hoehleVon: number;
  hoehleBis: number;
}

const LAGER = new WeakMap<Strecke, Maul | null>();

/** Das Maul der Bucht-Strecke; null für alle anderen Welten oder ohne Höhle. */
export function maulVon(strecke: Strecke): Maul | null {
  if (LAGER.has(strecke)) return LAGER.get(strecke)!;
  let ergebnis: Maul | null = null;
  if (strecke.plan.welt === 'bucht') {
    let hoehleVon = -1;
    let hoehleBis = -1;
    for (let s = 0; s < strecke.laenge; s += 1) {
      const q = abtastungBei(strecke, s);
      // Hoch oben im Fels; das Hafentor unten ist auch ein Tunnel.
      if (q.art === 'tunnel' && q.y > 8) {
        if (hoehleVon < 0) hoehleVon = s;
        hoehleBis = s;
      }
    }
    if (hoehleVon >= 0) {
      const a = abtastungBei(strecke, hoehleVon);
      const b = abtastungBei(strecke, hoehleBis);
      const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const tx = (b.x - a.x) / l;
      const tz = (b.z - a.z) / l;
      const m = SCHAEDEL_MASS;
      const sAnker = hoehleVon + ANKER_NACH_EINFAHRT;
      const anker = abtastungBei(strecke, sAnker);
      // Modell-z zeigt gegen die Fahrtrichtung: Ein Punkt bei z liegt um −t·z·m neben der Mitte.
      // Quer: Modell-x zeigt nach (−tz, tx); die Maulmitte soll auf die Fahrbahnmitte.
      const x = anker.x + tx * ANKER * m + tz * MAUL_X * m;
      const z = anker.z + tz * ANKER * m - tx * MAUL_X * m;
      ergebnis = {
        // Ein Stück unter der Zungenspitze anfangen, sonst bliebe vor ihr ein Spalt ohne Boden.
        von: sAnker - (ZUNGE_SPITZE - ANKER) * m + 0.6,
        bis: sAnker,
        x,
        z,
        boden: anker.y - BODEN_ANKER * m,
        dreh: (Math.atan2(-tx, -tz) * 180) / Math.PI,
        mass: m,
        tx,
        tz,
        hoehleVon,
        hoehleBis,
      };
    }
  }
  LAGER.set(strecke, ergebnis);
  return ergebnis;
}

/** Liegt (x, z) unter dem Schädel (Grundriss etwas eingezogen, damit der Fels die Ränder verdeckt)? */
export function unterSchaedel(maul: Maul, x: number, z: number): boolean {
  const dx = x - maul.x;
  const dz = z - maul.z;
  // In Modellachsen: vorn = −t, quer = (−tz, tx).
  const vorn = -(dx * maul.tx + dz * maul.tz) / maul.mass;
  const quer = (-dx * maul.tz + dz * maul.tx) / maul.mass;
  // Grundriss ±0,67 quer, ±0,8 längs (ohne Zunge, die vorn ab 0,45 schmal herausragt). Nur bis zum
  // Rachenende: Dahinter ist der Fels ausgeschnitten, und neben der Fahrbahn sah man sonst hinab
  // auf den abgesenkten Boden (grüner Fleck im Rundgang, 07.12.2026).
  return Math.abs(quer) < 0.55 && vorn > ANKER + 0.02 && vorn < 0.42;
}
