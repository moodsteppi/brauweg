/**
 * Wo welche Rakete einschlägt, vorab in eine Karte je Erde gebacken: für jeden Punkt der Oberfläche die nächsten Treffer. So fragt das Bild je Bildpunkt nur nach diesen,
 * und jedes `u` kostet gleich viel, gleich wie viele Raketen unterwegs sind. Dazu eine kleine Liste mit Ort, Zeit und Stärke je Treffer.
 */
import { DataTexture, FloatType, NearestFilter, RGBAFormat, UnsignedByteType } from 'three';

import { FLUEGE, type Flug } from './verlauf';

export const BREIT = 256, HOCH = 128;
/** Weiter weg (Bogenmaß) merkt sich die Karte nichts: So weit reicht kein Krater samt Druckring. */
export const REICHT = 0.5;

/** Die Treffer auf der Erde `erde`, in fester Reihenfolge. */
export const trefferAuf = (erde: 0 | 1): readonly Flug[] => FLUEGE.filter((f) => f.art === 'treffer' && f.von !== erde);
export const ALLE: readonly Flug[] = [...trefferAuf(0), ...trefferAuf(1)];

/**
 * So viele Treffer merkt sich jeder Punkt, in zwei Bildpunkten nebeneinander: Eine Salve regnet auf eine Gegend. Das Bild blendet jeden vor dem fernsten der Liste weich aus,
 * so wechselt die Liste von Punkt zu Punkt, ohne dass man eine Kante sieht.
 */
export const JE_PUNKT = 8;
/** Je Punkt: in den vier Farben die Nummern (ab 1, 0 heißt keiner) der nächsten Treffer in `ALLE`, der nächste zuerst. */
export function backeKarte(erde: 0 | 1): Uint8Array {
  const liste = ALLE.map((f, i) => ({ f, i })).filter(({ f }) => f.von !== erde), feld = new Uint8Array(JE_PUNKT * BREIT * HOCH), grenze = Math.cos(REICHT);
  const wer = new Array<number>(JE_PUNKT).fill(0), nah = new Array<number>(JE_PUNKT).fill(0);
  for (let y = 0; y < HOCH; y++) {
    // Dieselbe Abwicklung wie `karte()` im Programm.
    const breite = ((y + 0.5) / HOCH - 0.5) * Math.PI, cb = Math.cos(breite), py = Math.sin(breite);
    for (let x = 0; x < BREIT; x++) {
      const laenge = ((x + 0.5) / BREIT - 0.5) * 2 * Math.PI, px = cb * Math.cos(laenge), pz = cb * Math.sin(laenge);
      wer.fill(0); nah.fill(grenze);
      for (const { f, i } of liste) {
        const n = px * f.ziel[0] + py * f.ziel[1] + pz * f.ziel[2];
        let k = JE_PUNKT;
        while (k > 0 && n > nah[k - 1]!) k--;
        if (k === JE_PUNKT) continue;
        for (let j = JE_PUNKT - 1; j > k; j--) { nah[j] = nah[j - 1]!; wer[j] = wer[j - 1]!; }
        nah[k] = n; wer[k] = i + 1;
      }
      feld.set(wer, JE_PUNKT * (y * BREIT + x));
    }
  }
  return feld;
}

/** Zeile 0: Richtung und Zeit des Treffers; Zeile 1: Stärke und wie grell er blitzt. */
export function liste(): Float32Array {
  const werte = new Float32Array(ALLE.length * 8);
  ALLE.forEach((f, i) => { werte.set([...f.ziel, f.ende], 4 * i); werte.set([f.staerke, f.hell, 0, 0], 4 * (ALLE.length + i)); });
  return werte;
}

const fertig = <T extends DataTexture>(t: T): T => { t.magFilter = t.minFilter = NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; return t; };

/** Die drei Bilder für die Grafikkarte. Das Backen dauert einen Wimpernschlag und geschieht erst, wenn die erste Inkursion beginnt. */
export function trefferbilder(): { karte0: DataTexture; karte1: DataTexture; liste: DataTexture } {
  return {
    karte0: fertig(new DataTexture(backeKarte(0), (BREIT * JE_PUNKT) / 4, HOCH, RGBAFormat, UnsignedByteType)),
    karte1: fertig(new DataTexture(backeKarte(1), (BREIT * JE_PUNKT) / 4, HOCH, RGBAFormat, UnsignedByteType)),
    liste: fertig(new DataTexture(liste(), ALLE.length, 2, RGBAFormat, FloatType)),
  };
}
