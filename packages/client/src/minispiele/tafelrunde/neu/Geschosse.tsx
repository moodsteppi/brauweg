/**
 * Geschosse im Kampf — Pfeil, Zauberkugel, Heilfunke (Robin, 28.11.2026:
 * „Projektile, die fliegen, fehlen. Dadurch sehen Kaempfe teils komisch aus").
 *
 * Bis dahin schlugen Fernkaempfer ins Leere: Das Protokoll kennt nur den
 * TREFFER, und der erschien am Ziel, ohne dass vom Schuetzen etwas kam.
 *
 * DAS GESCHOSS LANDET GENAU MIT DEM TREFFER. Weil der Bildschirm den ganzen
 * Bericht kennt, sieht er einen Treffer kommen, bevor er faellt: Jedes
 * Geschoss startet `FLUG_MS` vor seinem Treffer und kommt in dem Augenblick
 * an, in dem die Zahl aufspringt. Ein Geschoss, das erst MIT dem Treffer
 * losflöge, kaeme hinter dem Schaden an — das saehe nach Ursache nach Wirkung
 * aus.
 *
 * NUR ANZEIGE, KEINE REGEL: Wer schiesst, liest sich an der Reichweite der
 * Einheit aus dem Katalog ab (mehr als ein Feld = Fernkampf), die Art des
 * Geschosses an ihrer Rolle. Faehigkeiten haben ihre eigenen Effekte und
 * bekommen kein Geschoss dazu.
 */

import { useState } from 'react';

import type { Kampfbericht } from '../kampfbericht';
import type { Einheit } from '../sicht';
import { FLIEGENDE_FAEHIGKEIT, type FigurNeu } from './abspielen';
import { effektBild } from '../../../figuren3d/grafik-neu';
import stil from './neu.module.css';

/** Wie lange ein Geschoss fliegt, bis es trifft. */
export const FLUG_MS = 320;

export type Geschossart = 'pfeil' | 'kugel' | 'funke' | 'feuer';


export interface Geschoss {
  /** Stelle im Protokoll — mit dem Ziel der Schluessel fuer React. */
  readonly nr: number;
  readonly art: Geschossart;
  readonly wer: number;
  readonly ziel: number;
  /** Wann es trifft. */
  readonly trifftMs: number;
}

/**
 * Welche Geschosse zur Zeit `zeitMs` in der Luft sind oder gleich starten.
 *
 * `vorlauf` ist der Zeichentakt: Gezeichnet wird nur alle paar hundert
 * Millisekunden, also nimmt die Liste ein Geschoss schon auf, bevor es
 * startet. Es wartet dann selbst bis zu seinem Start (`animation-delay`).
 */
export function geschosseIm(
  bericht: Kampfbericht,
  figuren: readonly FigurNeu[],
  katalog: Record<string, Einheit>,
  zeitMs: number,
  vorlauf: number,
): Geschoss[] {
  const einheitVon = (id: number): Einheit | undefined => {
    const f = figuren.find((x) => x.id === id);
    return f ? katalog[f.einheitId] : undefined;
  };
  const liste: Geschoss[] = [];
  // Faellig ist, was zwischen jetzt und Flugdauer plus Zeichentakt trifft.
  const faellig = (trifftMs: number) => trifftMs > zeitMs && trifftMs <= zeitMs + FLUG_MS + vorlauf;
  bericht.ereignisse.forEach((e, nr) => {
    if (e.art === 'faehigkeit') {
      // Startet beim Wirken und trifft eine Flugdauer spaeter.
      const art = FLIEGENDE_FAEHIGKEIT[e.faehigkeit];
      if (!art || !faellig(e.zeitMs + FLUG_MS)) return;
      for (const ziel of e.ziele) {
        if (ziel !== e.wer) liste.push({ nr, art, wer: e.wer, ziel, trifftMs: e.zeitMs + FLUG_MS });
      }
      return;
    }
    if (!faellig(e.zeitMs)) return;
    if (e.art === 'treffer') {
      // Kein Brand, keine Faehigkeit, kein Treffer an sich selbst.
      if (e.quelle !== undefined || e.wer === e.ziel) return;
      const einheit = einheitVon(e.wer);
      if (!einheit || einheit.reichweite <= 1) return;
      const art: Geschossart = einheit.rolle === 'schuetze' ? 'pfeil' : 'kugel';
      liste.push({ nr, art, wer: e.wer, ziel: e.ziel, trifftMs: e.zeitMs });
    } else if (e.art === 'heilung') {
      // Das gewoehnliche Heilen des Beistands; Wachstum und Faehigkeit haben
      // eigene Effekte.
      if (e.quelle !== undefined || e.wer === e.ziel) return;
      liste.push({ nr, art: 'funke', wer: e.wer, ziel: e.ziel, trifftMs: e.zeitMs });
    }
  });
  return liste;
}

/** Ein Punkt in der Arena, in Prozent ihrer Breite und Hoehe. */
export interface Punkt {
  readonly x: number;
  readonly y: number;
}

/**
 * Ein fliegendes Geschoss. Start, Ziel und Zeitplan werden beim ersten
 * Zeichnen festgehalten: Die Arena zeichnet alle paar hundert Millisekunden
 * neu, und ein Geschoss, das dabei jedes Mal seinen Weg neu berechnete,
 * sprange.
 *
 * `verhaeltnis` ist Breite durch Hoehe der Arena — ohne es zeigte der Pfeil
 * in einer schmalen Arena in die falsche Richtung, weil ein Prozent quer
 * kuerzer ist als ein Prozent hoch.
 */
export function Geschossbild({
  geschoss,
  von,
  nach,
  zeitMs,
  verhaeltnis,
}: {
  geschoss: Geschoss;
  von: Punkt;
  nach: Punkt;
  zeitMs: number;
  verhaeltnis: number;
}): React.JSX.Element {
  const [plan] = useState(() => {
    const startMs = geschoss.trifftMs - FLUG_MS;
    const winkel = (Math.atan2(nach.y - von.y, (nach.x - von.x) * verhaeltnis) * 180) / Math.PI;
    return {
      von,
      nach,
      winkel,
      // Positiv: wartet noch. Negativ: ist schon unterwegs (spaet gezeichnet).
      verzoegerung: startMs - zeitMs,
    };
  });
  return (
    <span
      className={stil.geschoss}
      data-art={geschoss.art}
      aria-hidden="true"
      style={
        {
          '--x0': `${plan.von.x}%`,
          '--y0': `${plan.von.y}%`,
          '--x1': `${plan.nach.x}%`,
          '--y1': `${plan.nach.y}%`,
          '--winkel': `${plan.winkel}deg`,
          animationDuration: `${FLUG_MS}ms`,
          animationDelay: `${plan.verzoegerung}ms`,
        } as React.CSSProperties
      }
    >
      {geschoss.art === 'feuer' ? <img src={effektBild('feuer') ?? undefined} alt="" /> : <i />}
    </span>
  );
}

/**
 * Schadens- und Heilzahlen (Robin, 05.12.2026: „die Schadensanzeigen, wo sie
 * ankommen, sind noch komisch").
 *
 * Bis dahin hing die Zahl an der Figur und kam mit dem naechsten Zeichentakt:
 * bis zu 250 ms NACH dem Einschlag des Geschosses, und von zwei Treffern
 * innerhalb eines Takts sah man nur den zweiten (die Zahl ersetzte sich
 * selbst). Weil die Figur in ihrer Reihe liegt, deckte ausserdem jede Figur
 * davor die Zahl zu. Jetzt plant die Arena jede Zahl wie ein Geschoss aus dem
 * Bericht voraus: Sie springt GENAU zur Trefferzeit auf (`animation-delay`),
 * jede Zahl ist ihr eigenes Element, und alle liegen ueber allen Figuren.
 */
export const ZAHL_MS = 750;

export interface Trefferzahl {
  readonly nr: number;
  readonly ziel: number;
  readonly art: 'schaden' | 'heilung' | 'schild';
  readonly wert: number;
  readonly abMs: number;
  /** Brand: tickt oft und wenig, wird kleiner gezeichnet. */
  readonly klein?: boolean;
}

export function zahlenIm(bericht: Kampfbericht, zeitMs: number, vorlauf: number): Trefferzahl[] {
  const liste: Trefferzahl[] = [];
  bericht.ereignisse.forEach((e, nr) => {
    if (e.zeitMs <= zeitMs - ZAHL_MS || e.zeitMs > zeitMs + vorlauf) return;
    if (e.art === 'treffer') {
      if (e.schaden > 0) {
        liste.push({ nr, ziel: e.ziel, art: 'schaden', wert: e.schaden, abMs: e.zeitMs, klein: e.quelle === 'brand' });
      }
      else if ((e.abgefangen ?? 0) > 0) {
        liste.push({ nr, ziel: e.ziel, art: 'schild', wert: e.abgefangen!, abMs: e.zeitMs });
      }
    } else if (e.art === 'heilung' && e.menge > 0) {
      liste.push({ nr, ziel: e.ziel, art: 'heilung', wert: e.menge, abMs: e.zeitMs });
    }
  });
  return liste;
}

/**
 * Eine Zahl ueber dem Getroffenen. Ort und Zeitplan werden beim ersten
 * Zeichnen festgehalten, wie beim Geschoss: Laeuft die Figur weiter, bleibt
 * die Zahl, wo der Treffer war. Leicht seitlich versetzt nach der Stelle im
 * Bericht, damit schnelle Treffer hintereinander nicht aufeinander liegen.
 */
export function Trefferzahlbild({
  zahl,
  ort,
  zeitMs,
}: {
  zahl: Trefferzahl;
  ort: Punkt;
  zeitMs: number;
}): React.JSX.Element {
  const [plan] = useState(() => ({ ort, verzoegerung: zahl.abMs - zeitMs }));
  const versatz = ((zahl.nr * 7) % 5) - 2;
  // Senkrecht ebenso ein wenig, damit zwei Zahlen am selben Ziel nicht deckungsgleich liegen.
  const hoehe = (zahl.nr * 3) % 3;
  return (
    <span
      className={stil.zahl}
      data-art={zahl.art}
      data-klein={zahl.klein ? '' : undefined}
      aria-hidden="true"
      style={
        {
          left: `${plan.ort.x}%`,
          top: `${plan.ort.y}%`,
          '--versatz': `${versatz * 6}px`,
          marginTop: `${-hoehe * 8}px`,
          animationDuration: `${ZAHL_MS}ms`,
          animationDelay: `${plan.verzoegerung}ms`,
        } as React.CSSProperties
      }
    >
      {zahl.art === 'heilung' ? '+' : '−'}
      {zahl.wert}
    </span>
  );
}
