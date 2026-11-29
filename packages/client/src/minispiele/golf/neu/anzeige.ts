/**
 * Was die Oberfläche von „Golf neu" über der Bühne anzeigt — als flacher
 * Stand, aus dem Kernzustand gelesen. Ohne React, damit es sich prüfen lässt.
 *
 * **Hier steht keine Regel.** Jede Zahl kommt aus einer Funktion des Kerns:
 * die Restzeit aus `zeitlimitS`, wer trödelt aus `troedelRest`, die Summen
 * aus `gesamtschlaege`, ob geschlagen werden darf aus `schlagErlaubt`, die
 * Fähigkeit aus `faehigkeit-anbindung.ts`. Diese Datei setzt sie nur
 * nebeneinander. (Bis Golf neu stand dieselbe Zusammenstellung als
 * `baueHud` in screens/Golf.tsx; der alte Bildschirm behält seine.)
 *
 * Gelesen wird fünfmal je Sekunde aus einem Zeitgeber, nicht je Bild: Die
 * Bühne läuft ohne React-Zustand, und ein `setState` je Bild zeichnete das
 * ganze Kopfband sechzigmal je Sekunde neu. `anzeigeSchluessel` sorgt dafür,
 * dass auch von den fünf Lesungen nur die etwas auslöst, die etwas ändert.
 */

import type { Karte } from '../karte';
import { WIND_STAERKEN, modifikatorenFuerLoch } from '../modifikator';
import {
  PAUSE_TAKTE,
  TAKT_MS,
  type Partiezustand,
  gesamtschlaege,
  schlagErlaubt,
  troedelRest,
  zeitlimitS,
} from '../physik';
import {
  type Faehigkeitsstand,
  eingefroren,
  faehigkeitsstand,
  scharfeFaehigkeit,
  standSchluessel,
  wirkendeFaehigkeit,
} from './faehigkeit-anbindung';

export interface Anzeige {
  /** Lochindex 0..loecher-1. */
  loch: number;
  loecher: number;
  /** Stelle der Bahn in den Bahnen der Partie (`Buehnenquelle.karten`). */
  karte: number;
  /** Kennung und Name der Bahn dieses Lochs. */
  bahnId: string;
  bahn: string;
  /** Kurs der Bahn (`Karte.kurs`), '' bei einer alten Bahn. */
  kurs: string;
  par: number;
  restS: number;
  /** Je Sitz: Schläge in diesem Loch. */
  schlaege: number[];
  /** Je Sitz: Schläge über alle Löcher bis jetzt. */
  gesamt: number[];
  fertig: boolean[];
  dabei: boolean[];
  eingelocht: boolean[];
  /** Das Loch ist vorbei, die Scorekarte steht. */
  pause: boolean;
  pauseRest: number;
  /** Sekunden, bis der Trödler abgeräumt wird — 0, wenn niemand trödelt. */
  troedel: number;
  binTroedler: boolean;
  /** Darf der eigene Sitz gerade schlagen? */
  darf: boolean;
  /** Die gehaltene Fähigkeit des eigenen Balls, `null` ohne. */
  faehigkeit: Faehigkeitsstand | null;
  /** Was im laufenden Schlag wirkt (Kennung), '' ohne. */
  wirkung: string;
  /** Was für den nächsten Schlag scharf geschaltet ist, neben dem Gehaltenen (Kennung), '' ohne. */
  scharf: string;
  /** Der eigene Ball steckt im Eisblock. */
  eingefroren: boolean;
  /** Der Loch-Effekt dieses Lochs (Fun-Modus: `wind`, `regen` …), '' ohne. */
  effekt: string;
  /** Windrichtung in Grad für den Pfeil (nur Anzeige), `null` ohne Wind. */
  windGrad: number | null;
  /** Windstufe 0 (leicht) bis 2 (stark), -1 ohne Wind. */
  windStufe: number;
  /** Der Loch-Effekt des NÄCHSTEN Lochs für die Scorekarte, '' ohne oder am letzten Loch. */
  naechsterEffekt: string;
}

export const ANZEIGE_LEER: Anzeige = {
  loch: 0,
  loecher: 0,
  karte: -1,
  bahnId: '',
  bahn: '',
  kurs: '',
  par: 0,
  restS: 0,
  schlaege: [],
  gesamt: [],
  fertig: [],
  dabei: [],
  eingelocht: [],
  pause: false,
  pauseRest: 0,
  troedel: 0,
  binTroedler: false,
  darf: false,
  faehigkeit: null,
  wirkung: '',
  scharf: '',
  eingefroren: false,
  effekt: '',
  windGrad: null,
  windStufe: -1,
  naechsterEffekt: '',
};

export function baueAnzeige(z: Partiezustand, karte: Karte, eigenerSitz: number): Anzeige {
  const schlaege: number[] = [];
  const fertig: boolean[] = [];
  const dabei: boolean[] = [];
  const eingelocht: boolean[] = [];
  for (let s = 0; s < z.sitze; s += 1) {
    const b = z.baelle[s];
    schlaege.push(b?.schlaege ?? 0);
    fertig.push(b !== undefined && b.fertigTakt !== -1);
    dabei.push(b?.dabei ?? false);
    eingelocht.push(b?.eingelocht ?? false);
  }
  const verstrichen = ((z.takt - z.aktuell.startTakt) * TAKT_MS) / 1000;
  const troedel = troedelRest(z);
  const pause = z.aktuell.endeTakt !== -1;
  /*
   * `gesamtschlaege` zählt die ABGESCHLOSSENEN Löcher. Solange das Loch
   * läuft, steht sein Stand nur an den Bällen und kommt dazu — sobald es
   * vorbei ist, steht er in `ergebnis` und wäre sonst doppelt drin. Genau
   * dieser Übergang passiert, während die Scorekarte aufgeht.
   */
  const abgeschlossen = gesamtschlaege(z);
  const gesamt = abgeschlossen.map((wert, s) => wert + (pause ? 0 : (schlaege[s] ?? 0)));
  /*
   * Der Loch-Effekt steht im Zustand (`aktuell.mod`, gezogen in `starteLoch`).
   * Für das nächste Loch gibt es noch keinen Zustand — dort fragt die Anzeige
   * dieselbe Funktion, die `starteLoch` dann ruft, mit derselben Saat. Der
   * Winkel ist nur für den Pfeil; die Physik bekommt den Wind als Vektor.
   */
  const mod = z.aktuell.mod;
  const wind = mod?.wind ?? null;
  const naechster =
    z.aktuell.loch + 1 < z.loecher ? modifikatorenFuerLoch(z.modus, z.saat, z.aktuell.loch + 1).roulette : null;
  return {
    loch: z.aktuell.loch,
    loecher: z.loecher,
    karte: z.aktuell.karte,
    bahnId: karte.id,
    bahn: karte.name,
    kurs: karte.kurs ?? '',
    par: karte.par,
    // In der Zeitlupe (Fun-Modus) ist das Limit länger — dieselbe Zahl wie in der Physik.
    restS: Math.max(0, Math.ceil(zeitlimitS(z, karte) - verstrichen)),
    schlaege,
    gesamt,
    fertig,
    dabei,
    eingelocht,
    pause,
    pauseRest: pause
      ? Math.max(0, Math.ceil(((z.aktuell.pauseBis - z.takt) * TAKT_MS) / 1000))
      : Math.ceil((PAUSE_TAKTE * TAKT_MS) / 1000),
    troedel: troedel === null ? 0 : Math.ceil((troedel.rest * TAKT_MS) / 1000),
    binTroedler: troedel !== null && troedel.sitz === eigenerSitz,
    darf: eigenerSitz >= 0 && !z.fertig && schlagErlaubt(z, eigenerSitz),
    faehigkeit: faehigkeitsstand(z, eigenerSitz),
    wirkung: wirkendeFaehigkeit(z, eigenerSitz) ?? '',
    scharf: scharfeFaehigkeit(z, eigenerSitz) ?? '',
    eingefroren: eingefroren(z, eigenerSitz),
    effekt: mod?.roulette ?? '',
    windGrad: wind === null ? null : Math.round((Math.atan2(wind.ry, wind.rx) * 180) / Math.PI),
    windStufe: wind === null ? -1 : Math.max(0, WIND_STAERKEN.indexOf(wind.staerke)),
    naechsterEffekt: naechster ?? '',
  };
}

/** Vergleichsschlüssel: React zeichnet nur, wenn sich am Gezeigten etwas ändert. */
export function anzeigeSchluessel(a: Anzeige): string {
  return [
    a.loch,
    a.loecher,
    a.karte,
    a.bahnId,
    a.par,
    a.restS,
    a.schlaege.join(','),
    a.gesamt.join(','),
    a.fertig.join(','),
    a.dabei.join(','),
    a.eingelocht.join(','),
    a.pause ? 1 : 0,
    a.pauseRest,
    a.troedel,
    a.binTroedler ? 1 : 0,
    a.darf ? 1 : 0,
    standSchluessel(a.faehigkeit),
    a.wirkung,
    a.scharf,
    a.eingefroren ? 1 : 0,
    a.effekt,
    a.windGrad ?? '',
    a.windStufe,
    a.naechsterEffekt,
  ].join('|');
}

/** „1:05" aus Sekunden. */
export function zeitText(sekunden: number): string {
  const m = Math.floor(sekunden / 60);
  const s = sekunden % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}
