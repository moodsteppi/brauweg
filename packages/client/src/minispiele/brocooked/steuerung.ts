/**
 * Die Steuerung eines Kochs: aus Tasten und Daumen werden Eingaben.
 *
 * Ohne DOM — der Bildschirm reicht nur hinein, was gerade gedrückt ist, und
 * bekommt heraus, was gesendet werden muss. Der Grund ist derselbe wie bei
 * `netz.ts`: Flankenerkennung („war eben noch nicht gedrückt") sieht man am
 * Bildschirm nicht, und ein verschlucktes Loslassen lässt einen Koch für den
 * Rest der Runde schneiden.
 */

import { STEHT, gleich, normiere, type Richtung } from './eingabe';

export interface Knopfstand {
  readonly richtung: Richtung;
  readonly greifen: boolean;
  readonly werken: boolean;
  readonly spurt: boolean;
}

export const RUHE: Knopfstand = { richtung: STEHT, greifen: false, werken: false, spurt: false };

export type Sendung =
  | { art: 'richtung'; dx: number; dy: number }
  | { art: 'greifen' }
  | { art: 'werken'; an: boolean }
  | { art: 'spurt' };

/**
 * Was sich gegenüber dem letzten Stand geändert hat — und nur das.
 *
 * Jede Eingabe geht über die Leitung und in die Eingabeliste der Partie. Wer
 * 60-mal je Sekunde „Richtung rechts" schickt, füllt sie in einer Minute mit
 * 3600 Einträgen, die alle dasselbe sagen; das Rückspulen wird dann teuer und
 * der Server schleppt die Liste in jedem Schnappschuss mit.
 */
export function aenderungen(vorher: Knopfstand, jetzt: Knopfstand): Sendung[] {
  const raus: Sendung[] = [];
  if (!gleich(vorher.richtung, jetzt.richtung)) {
    raus.push({ art: 'richtung', dx: jetzt.richtung.dx, dy: jetzt.richtung.dy });
  }
  // Greifen ist ein Augenblick: nur die steigende Flanke zählt.
  if (jetzt.greifen && !vorher.greifen) raus.push({ art: 'greifen' });
  if (jetzt.werken !== vorher.werken) raus.push({ art: 'werken', an: jetzt.werken });
  if (jetzt.spurt && !vorher.spurt) raus.push({ art: 'spurt' });
  return raus;
}

/**
 * So viel Zeit liegt am Tisch zwischen zwei Richtungswechseln des Daumens.
 *
 * Ein gezogener Daumen liefert sonst mit jedem Bild eine neue Richtung, und
 * der Server trennt die Verbindung ab 120 Nachrichten in zehn Sekunden.
 */
export const RICHTUNG_ABSTAND_MS = 150;

/** Sechzehn Richtungen reichen dem Daumen; feinere kosten nur Nachrichten. */
const WINKELSCHRITT = Math.PI / 8;

/** Die nächste der sechzehn Richtungen. */
export function raste(r: Richtung): Richtung {
  if (r.dx === 0 && r.dy === 0) return STEHT;
  const winkel = Math.round(Math.atan2(r.dy, r.dx) / WINKELSCHRITT) * WINKELSCHRITT;
  const e = normiere(Math.cos(winkel), Math.sin(winkel), 0);
  // `+ 0` macht aus der negativen Null, die das Runden liefern kann, eine gewöhnliche.
  return { dx: e.dx + 0, dy: e.dy + 0 };
}

/** Die neue Richtung, sobald der letzte Wechsel lange genug her ist; bis dahin die alte. */
export function gebremst(alt: Richtung, neu: Richtung, seitMs: number): Richtung {
  return gleich(alt, neu) || seitMs >= RICHTUNG_ABSTAND_MS ? neu : alt;
}

/**
 * Was der Koch nicht weiß, obwohl es gehalten wird.
 *
 * Im Vorlauf und in der Schaupause verfallen Eingaben, und jede Runde beginnt
 * mit frischen Köchen. `aenderungen` sieht das nicht: Für sie ist die Taste
 * längst gemeldet.
 *
 * `vonHier`: Kam die jüngste Eingabe des Sitzes von diesem Gerät? Wenn nicht,
 * lenkt ihn ein zweites Gerät desselben Kontos, und dass hier niemand etwas
 * hält, ist kein Grund, ihn anzuhalten.
 */
export function fehlendes(
  gehalten: Knopfstand,
  koch: { readonly dx: number; readonly dy: number; readonly werkt: boolean },
  vonHier = true,
): Sendung[] {
  const raus: Sendung[] = [];
  if (!gleich(gehalten.richtung, koch) && (vonHier || !gleich(gehalten.richtung, STEHT))) {
    raus.push({ art: 'richtung', dx: gehalten.richtung.dx, dy: gehalten.richtung.dy });
  }
  if (gehalten.werken !== koch.werkt && (vonHier || gehalten.werken)) {
    raus.push({ art: 'werken', an: gehalten.werken });
  }
  return raus;
}

/** Alles loslassen — beim Verlassen des Bildschirms oder wenn das Fenster den Fokus verliert. */
export function losgelassen(vorher: Knopfstand): Sendung[] {
  return aenderungen(vorher, RUHE);
}
