/**
 * Das automatische Ende als Welle abspielen (Wunsch Niklas, 21.11.2026).
 *
 * Ist kein Feld mehr umkaempft, beendet das Modul die Partie in einem
 * Schritt und schickt die verteilten Felder als Liste mit (`autoEnde`). Ohne
 * Abspielen sprang das Brett vom letzten Zug direkt auf den Endstand — ein
 * halbes Brett wechselte auf einmal die Farbe, und niemand sah, warum. Hier
 * wird die Liste Feld fuer Feld nachgezeichnet.
 *
 * Gespielt wird NUR die Liste des Servers: Welche Felder, in welcher
 * Reihenfolge, mit welcher Farbe davor und wie viele Punkte sie bringen,
 * steht alles darin. Gerechnet wird hier nichts, was eine Regel waere —
 * `zurueckgespult` zieht nur ab, was die Liste selbst als Zuwachs nennt.
 */
import { useEffect, useState } from 'react';

import type { AutoEndeFeld, FillerSicht } from './sicht';

/** So lange steht ein Feld, bevor das naechste kommt — bei kurzen Listen. */
export const ABSPIEL_JE_FELD_MS = 40;
/** Laenger dauert die Welle nie; lange Listen laufen schneller. */
export const ABSPIEL_HOECHSTENS_MS = 3000;
/**
 * Nach dem letzten Feld bleibt das Brett noch so lange ohne Ergebnis stehen:
 * Das Aufleuchten des letzten Feldes (styles.css, `fl-geholt`) soll zu Ende
 * laufen, bevor die Ergebnisanzeige den Blick nach unten zieht.
 */
export const ABSPIEL_NACHLAUF_MS = 450;

/**
 * Laesst sich die Liste abspielen?
 *
 * Nein, wenn ein Eintrag `vorher` oder `punkte` nicht kennt — eine Partie,
 * die am 23.11.2026 endete, bevor das Modul beides mitschrieb. Dann lieber
 * gleich der Endstand als eine Welle mit geratenen Farben.
 */
export function abspielbar(liste: readonly AutoEndeFeld[] | undefined): liste is readonly AutoEndeFeld[] {
  return (
    liste !== undefined &&
    liste.length > 0 &&
    liste.every((e) => e.vorher !== undefined && e.punkte !== undefined)
  );
}

/** Abstand zweier Felder: 40 ms, bei langen Listen so knapp, dass alles in 3 s passt. */
export function abstandJeFeld(anzahl: number): number {
  return Math.min(ABSPIEL_JE_FELD_MS, ABSPIEL_HOECHSTENS_MS / Math.max(1, anzahl));
}

/**
 * Die Sicht, wie sie aussah, als erst `gezeigt` Felder der Liste verteilt
 * waren: Die uebrigen tragen wieder ihre alte Farbe, gehoeren niemandem, und
 * ihre Punkte stehen noch nicht auf dem Zaehler. Alles andere — auch
 * `fertig` — bleibt, wie der Server es geschickt hat.
 */
export function zurueckgespult(sicht: FillerSicht, gezeigt: number): FillerSicht {
  const liste = sicht.autoEnde;
  if (!abspielbar(liste) || gezeigt >= liste.length) return sicht;
  const feld = [...sicht.feld];
  const besitzer = [...sicht.besitzer];
  const punkte = { ...sicht.punkte };
  for (const eintrag of liste.slice(Math.max(0, gezeigt))) {
    feld[eintrag.platz] = eintrag.vorher!;
    besitzer[eintrag.platz] = null;
    punkte[eintrag.sitz] = (punkte[eintrag.sitz] ?? 0) - eintrag.punkte!;
  }
  return { ...sicht, feld, besitzer, punkte };
}

function bewegungReduziert(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Der Takt einer Welle: wie viele ihrer Schritte gerade schon zu sehen sind,
 * oder `null`, wenn nichts (mehr) laeuft und der Endstand gilt. Dieselbe Uhr
 * fuer das automatische Ende (ein Schritt = ein Feld) und fuer den
 * Farbwechsel (ein Schritt = ein Ring um die Startecke, farbwelle.ts), damit
 * sich beides gleich anfuehlt.
 *
 * Der Effekt haengt an einem SCHLUESSEL und nicht an der Sicht (CLAUDE.md):
 * Jeder Serverfunk bringt ein neues Sichtobjekt, und ein daran gehaengter
 * Effekt finge die Welle bei jedem Funk von vorn an. Ein leerer Schluessel
 * heisst: keine Welle.
 *
 * Unter `prefers-reduced-motion` laeuft nichts: sofort der Endstand.
 */
export function useWellenTakt(
  schluesselRoh: string,
  schritte: number,
  abstand: number,
  nachlauf: number,
): number | null {
  const schluessel = schritte > 0 && !bewegungReduziert() ? schluesselRoh : '';
  const [lauf, setLauf] = useState<{ schluessel: string; gezeigt: number }>({ schluessel: '', gezeigt: 0 });
  const [fertigFuer, setFertigFuer] = useState('');

  useEffect(() => {
    if (schluessel === '') return;
    const beginn = Date.now();
    const uhr = window.setInterval(() => {
      const vergangen = Date.now() - beginn;
      // Der erste Schritt sofort, dann einer je Abstand — aus der Uhr gerechnet
      // und nicht gezaehlt, damit ein gedrosselter Takt (Hintergrund-Tab)
      // die Welle nicht in die Laenge zieht, sondern Schritte zusammenfasst.
      const gezeigt = Math.min(schritte, Math.floor(vergangen / abstand) + 1);
      setLauf({ schluessel, gezeigt });
      if (vergangen >= abstand * schritte + nachlauf) {
        window.clearInterval(uhr);
        setFertigFuer(schluessel);
      }
    }, 16);
    return () => window.clearInterval(uhr);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schluessel]);

  if (schluessel === '' || fertigFuer === schluessel) return null;
  // Vor dem ersten Takt (und beim Wechsel auf eine andere Welle) steht das
  // Brett von davor — sonst blitzte fuer einen Takt der Endstand auf.
  return lauf.schluessel === schluessel ? lauf.gezeigt : 0;
}

/** Wie viele Felder der Liste des automatischen Endes gerade schon zu sehen sind. */
export function useAutoEndeAbspiel(liste: readonly AutoEndeFeld[] | undefined): number | null {
  const spielbar = abspielbar(liste);
  const schluessel = spielbar ? liste.map((e) => `${e.platz}:${e.sitz}`).join(',') : '';
  const anzahl = spielbar ? liste.length : 0;
  return useWellenTakt(schluessel, anzahl, abstandJeFeld(anzahl), ABSPIEL_NACHLAUF_MS);
}

/**
 * Die Welle laeuft von MEINEM Gebiet aus nach aussen (Punkt 23 der
 * Ueberarbeitung vom 06.12.2026): Die Liste des Servers wird dafuer nur
 * UMSORTIERT, nach dem Abstand jedes Feldes zum eigenen Gebiet vor der
 * Verteilung — welche Felder an wen gehen, bleibt allein ihre Sache. Gleich
 * weite Felder behalten die Reihenfolge des Servers.
 *
 * Ein Zuschauer (oder wer gar kein Gebiet hat) sieht die Liste, wie sie kam.
 */
export function welleVonMir(
  liste: readonly AutoEndeFeld[],
  besitzerNachher: readonly (number | null)[],
  eigenerSitz: number,
  spalten: number,
  zeilen: number,
): AutoEndeFeld[] {
  const verteilt = new Set(liste.map((e) => e.platz));
  const start: number[] = [];
  besitzerNachher.forEach((b, p) => {
    if (b === eigenerSitz && !verteilt.has(p)) start.push(p);
  });
  if (eigenerSitz < 0 || start.length === 0) return [...liste];
  // Breitensuche ueber das Raster: Abstand in Feldschritten, ohne Mauern —
  // es ist Zeichnung, kein Weg, den jemand gehen muesste.
  const abstand = new Array<number>(spalten * zeilen).fill(Number.POSITIVE_INFINITY);
  const schlange = [...start];
  for (const p of start) abstand[p] = 0;
  for (let i = 0; i < schlange.length; i++) {
    const p = schlange[i]!;
    const x = p % spalten;
    const nachbarn = [p - spalten, p + spalten, x > 0 ? p - 1 : -1, x < spalten - 1 ? p + 1 : -1];
    for (const n of nachbarn) {
      if (n < 0 || n >= spalten * zeilen || abstand[n]! <= abstand[p]! + 1) continue;
      abstand[n] = abstand[p]! + 1;
      schlange.push(n);
    }
  }
  return liste
    .map((e, nr) => ({ e, nr }))
    .sort((a, b) => abstand[a.e.platz]! - abstand[b.e.platz]! || a.nr - b.nr)
    .map(({ e }) => e);
}
