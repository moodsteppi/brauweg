/**
 * Klaenge der Tafelrunde (Robin, 03.12.2026: „Klaenge einbauen").
 *
 * NUR VORHANDENE TOENE aus `klang.ts`. Eigene Kampfklaenge (Schwert, Feuer,
 * Blitz) stehen auf der Bestellliste in `docs/ASSETS-TAFELRUNDE-NEU.md` —
 * gewandelt wird nur mit dem Klangwerkzeug auf dem Mac (CLAUDE.md, Regel 4),
 * also kommen sie erst mit der Lieferung.
 *
 * AUS DER SICHT, NICHT AUS DEM KNOPF: Ein Kauf klingt erst, wenn die neue
 * Sicht ihn bestaetigt. Am Knopf klaenge auch ein Kauf, den der Server
 * ablehnt — und ein Kauf, der zugleich verschmilzt, kaeme mit dem falschen
 * Ton. Der Vergleich zweier Sichten ist dieselbe Ueberlegung wie
 * `neuVerschmolzen` in zuege.ts: Das Modul aendert still, der Bildschirm
 * sieht nur vorher und nachher.
 *
 * EIN TON JE SICHT, der wichtigste gewinnt. Kauft man die dritte Kopie, ist
 * es ein Verschmelzen und kein Kauf; endet die Partie mit dem Kampf, ist es
 * Sieg oder Niederlage und kein Rundenende. Zwei Toene uebereinander klingen
 * nach Fehler.
 */

import { useEffect, useRef } from 'react';

import { type Klangname, spiele } from '../../../klang';
import type { Kampfereignis } from '../kampfbericht';
import type { Einheit, TafelrundeSicht } from '../sicht';
import { bestandVon, neuVerschmolzen } from '../zuege';

/** Was von einer Sicht fuer den Vergleich gebraucht wird. */
interface Klangstand {
  phase: TafelrundeSicht['phase'];
  fertig: boolean;
  sieger: number | null;
  ich: number | null;
  gold: number | null;
  einheiten: number;
  bestand: Map<string, number>;
  bereit: boolean;
  aus: boolean;
}

function standVon(sicht: TafelrundeSicht): Klangstand {
  const e = sicht.eigenes;
  return {
    phase: sicht.phase,
    fertig: sicht.fertig,
    sieger: sicht.sieger,
    ich: sicht.ich,
    gold: e?.gold ?? null,
    einheiten: e ? [...e.bank, ...e.brett].filter(Boolean).length : 0,
    bestand: e ? bestandVon(e) : new Map(),
    bereit: e?.bereit ?? false,
    aus: e ? e.ausRunde !== null : false,
  };
}

/** Ein Ton mit seiner Lautstaerke (1 = voll). */
export interface Ton {
  name: Klangname;
  lautstaerke: number;
}

/**
 * Welcher Ton zwischen zwei Sichten faellt — oder keiner. Rein, damit der
 * Test ohne Web-Audio auskommt.
 */
export function tonZwischen(vorher: TafelrundeSicht, jetzt: TafelrundeSicht): Ton | null {
  const a = standVon(vorher);
  const b = standVon(jetzt);
  // Zuschauer hoeren nur Phasen, keine fremden Kaeufe (sie haben keine).
  if (b.ich !== null) {
    // Das Ende zuerst: Es ueberstimmt alles, was in derselben Sicht steht.
    if (b.fertig && !a.fertig) {
      if (a.aus) return null; // Schon beim Ausscheiden gehoert.
      return { name: b.sieger === b.ich ? 'sieg' : 'niederlage', lautstaerke: 1 };
    }
    if (b.aus && !a.aus) return { name: 'niederlage', lautstaerke: 1 };
  }
  if (a.phase !== 'kampf' && b.phase === 'kampf') return { name: 'dran', lautstaerke: 0.8 };
  if (a.phase === 'kampf' && b.phase === 'vorbereitung') return { name: 'runde-ende', lautstaerke: 0.8 };
  if (b.ich === null || a.gold === null || b.gold === null) return null;
  if (neuVerschmolzen(a.bestand, b.bestand)) return { name: 'stufe', lautstaerke: 1 };
  // Gekauft: weniger Gold, eine Einheit mehr.
  if (b.gold < a.gold && b.einheiten > a.einheiten) return { name: 'kauf', lautstaerke: 0.8 };
  // Verkauft: mehr Gold, eine Einheit weniger — mitten in der Phase, nicht
  // durch das Einkommen am Rundenanfang (das kam oben als Rundenende).
  if (b.gold > a.gold && b.einheiten < a.einheiten) return { name: 'muenzenregen', lautstaerke: 0.6 };
  if (b.bereit && !a.bereit) return { name: 'schalter', lautstaerke: 0.7 };
  return null;
}

/**
 * Spielt bei jeder neuen Sicht den passenden Ton. Am Sichtobjekt gehaengt
 * ist hier richtig: Jede neue Sicht IST das Ereignis, und es gibt keinen
 * Timer, den ein Rundruf abraeumen koennte.
 */
export function useTafelklang(sicht: TafelrundeSicht): void {
  const vorher = useRef<TafelrundeSicht | null>(null);
  useEffect(() => {
    const alt = vorher.current;
    vorher.current = sicht;
    if (!alt) return;
    const ton = tonZwischen(alt, sicht);
    if (ton) spiele(ton.name, ton.lautstaerke);
  }, [sicht]);
}

// ---------------------------------------------------------------------------
// Im Kampf
// ---------------------------------------------------------------------------

/*
 * Kampfklaenge (Robin, 03.12.2026: „Kriegen wir nicht mehr Klaenge auf
 * meinem PC?"): Kenney „Impact Sounds" und „RPG Audio", beide CC0, am PC mit
 * ffmpeg nach dem Profil `sfx` gewandelt (docs/KLANG.md). Feuer, Blitz,
 * Frost und Heilung sind in keinem der beiden Pakete — die stehen weiter auf
 * der Bestellliste und klingen bis dahin mit dem allgemeinen Faehigkeitston.
 */

const KLINGE = new Set(['axtwirbel', 'klingentanz', 'speerstoss']);
const WUCHT = new Set(['stampfer', 'kopfnuss']);
const SCHILD = new Set(['schildwall', 'panzer', 'runenschild']);

/** Zwischen zwei Kampfklaengen mindestens so lange — sonst prasselt es. */
export const KAMPFTON_ABSTAND_MS = 90;

/**
 * Welcher Ton zu den Ereignissen gehoert, die seit dem letzten Bild gefallen
 * sind — der wichtigste, nicht alle: ein Tod vor einer Faehigkeit vor einem
 * Treffer. Treffer AUS einer Faehigkeit und Brand klingen nicht noch einmal,
 * die Faehigkeit hatte ihren Ton schon beim Wirken.
 */
export function kampfton(
  ereignisse: readonly Kampfereignis[],
  einheitVon: (id: number) => Einheit | undefined,
): Ton | null {
  let treffer: Ton | null = null;
  let faehigkeit: Ton | null = null;
  for (const e of ereignisse) {
    if (e.art === 'tod') return { name: 'kampf-fall', lautstaerke: 0.6 };
    if (e.art === 'faehigkeit' && !faehigkeit) {
      const name = KLINGE.has(e.faehigkeit)
        ? 'kampf-klinge'
        : WUCHT.has(e.faehigkeit)
          ? 'kampf-wucht'
          : SCHILD.has(e.faehigkeit)
            ? 'kampf-schild'
            : 'kampf-faehigkeit';
      faehigkeit = { name, lautstaerke: 0.55 };
    } else if (e.art === 'treffer' && !treffer && e.quelle === undefined && e.wer !== e.ziel) {
      const fern = (einheitVon(e.wer)?.reichweite ?? 1) > 1;
      treffer = { name: fern ? 'kampf-fern' : 'kampf-hieb', lautstaerke: 0.35 };
    }
  }
  return faehigkeit ?? treffer;
}
