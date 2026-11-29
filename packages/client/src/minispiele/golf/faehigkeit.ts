/**
 * Fähigkeiten zum Einsammeln (Golf neu, Robins Entscheidung vom 28.11.2026:
 * „auf der Bahn einsammeln wie bei Mario Kart").
 *
 * An einer Bahn mit `kisten` ersetzen sie im Fun-Modus die gewürfelten
 * Power-up-Felder (powerup.ts) und die Störschläge (stoerschlag.ts). Die
 * alten Bahnen haben keine Kisten und merken von dieser Datei nichts; im
 * klassischen Modus liegen auch an den neuen keine.
 *
 * **Einsammeln.** Rollt ein Ball durch eine Kiste, hält er eine Fähigkeit in
 * der Hand (`Ball.hand`) — höchstens eine: Mit voller Hand rollt er über die
 * Kiste hinweg, und sie bleibt für die anderen liegen. Die Kiste ist dann für
 * alle weg und liegt `KISTE_TAKTE` später wieder da. WELCHE Fähigkeit in ihr
 * steckt, kommt rein aus Saat, Loch, Kiste, Sitz und der laufenden Nummer des
 * Einsammelns in diesem Loch (`faehigkeitAus`) — kein Zufallsstrom der
 * Partie, damit das Replay und ein neu ladendes Gerät auf dasselbe kommen.
 *
 * **Einsetzen ist ein Zug** — derselbe wie bei den Störschlägen
 * (`Zug.art === 'ausloesen'`, Ereignis `'ausloesen'`), nur bedeutet er an
 * einer Bahn mit Kisten: die Fähigkeit in der Hand einsetzen. Anders als ein
 * Störschlag geht er JEDERZEIT, auch während der eigene Ball rollt. Was er
 * tut, sagt `EINSATZWEISE`:
 *
 *   - `'scharf'` (Turbo, Magnet, Geist) — aus der Hand in den `halt`: Die
 *     Fähigkeit wirkt mit dem nächsten eigenen Schlag. Ab da läuft alles wie
 *     bei den Power-ups (`wendeSchlagAn` macht aus `halt` die `wirkung`).
 *   - `'passiv'` (Schild) — kein Zug: Er liegt in der Hand, bis er etwas
 *     abwehrt (`verbraucheSchild` in powerup.ts), und ist dann weg.
 *   - `'zielen'` (Bombe) — gezielt wie ein Schlag, Zielstelle
 *     `kraft · STOER_REICHWEITE` vor dem Ball; sie zündet im nächsten Takt
 *     (`zuendeBombe` in stoerschlag.ts, dieselbe Bombe wie bisher).
 *   - `'sofort'` (Eisblock) — trifft den Besten unter den anderen, die das
 *     Loch noch spielen: Dessen nächster Schlag zählt, bewegt den Ball aber
 *     nicht (`Ball.eingefroren`, aufgelöst in `wendeSchlagAn`).
 *
 * **Die Fairness-Grenzen der Störschläge gelten weiter** (stoerschlag.ts,
 * dort begründet): Bombe und Eisblock zieht nur, wer nicht führt und seine
 * Störung in diesem Loch noch nicht hatte — im ersten Loch führen alle, dort
 * stecken in den Kisten also nur die vier friedlichen. Getroffen wird kein
 * fertiger Ball und kein Geist. Der Schild wehrt jede Störung einmal ab; die
 * Störung ist dann trotzdem verbraucht.
 *
 * **Determinismus** wie überall in Golf (docs/GOLF-PLAN.md): nur `+ - * /`
 * und `Math.sqrt`, Zufall aus mulberry32. Die Reihenfolge von
 * `FAEHIGKEITEN` ist Teil davon.
 */

import { bodenhoehe } from './hoehe';
import type { Karte } from './karte';
import { type Ball, type Partiezustand, lochLaeuft, meldeEffekt } from './physik';
import { verbraucheSchild } from './powerup';
import { fuehrt, stoerGenutzt, zielstelle } from './stoerschlag';
import { ganzzahl, mulberry32 } from './zufall';

/** Was in einer Kiste stecken kann. */
export type Faehigkeit = 'turbo' | 'magnet' | 'geist' | 'schild' | 'bombe' | 'eisblock';

/** Alle Fähigkeiten. Reihenfolge ist Determinismus — siehe Dateikopf. Die friedlichen stehen vorn. */
export const FAEHIGKEITEN: readonly Faehigkeit[] = ['turbo', 'magnet', 'geist', 'schild', 'bombe', 'eisblock'];

/** So viele vom Anfang der Liste sind friedlich — die zieht auch, wer führt. */
const FRIEDLICHE = 4;

/** Wie eine Fähigkeit eingesetzt wird — siehe Dateikopf. */
export type Einsatzweise = 'scharf' | 'passiv' | 'zielen' | 'sofort';

export const EINSATZWEISE: Readonly<Record<Faehigkeit, Einsatzweise>> = Object.freeze({
  turbo: 'scharf',
  magnet: 'scharf',
  geist: 'scharf',
  schild: 'passiv',
  bombe: 'zielen',
  eisblock: 'sofort',
});

/** Stört diese Fähigkeit andere? Für sie gelten die Fairness-Grenzen. */
export function istStoerung(art: Faehigkeit): boolean {
  return art === 'bombe' || art === 'eisblock';
}

/* --------------------------------------------------------------------------
 * Zahlen
 * ----------------------------------------------------------------------- */

/** Eingesammelt wird, wenn die Ballmitte so nah an der Kistenmitte ist, in E. */
export const KISTE_R = 0.7;

/** So lange ist eine eingesammelte Kiste weg: 10 Sekunden, in Takten zu 50 ms — Wanduhr, auch in der Zeitlupe. */
export const KISTE_TAKTE = 200;

/** Ein Ball im Flug sammelt nur ein, wenn seine Unterseite tiefer ist als das über dem Boden der Kiste, in E. */
export const KISTE_HOCH = 0.8;

/* --------------------------------------------------------------------------
 * Kisten
 * ----------------------------------------------------------------------- */

/** Hat die Bahn Kisten? */
export function hatKisten(karte: Pick<Karte, 'kisten'>): boolean {
  return karte.kisten !== undefined && karte.kisten.length > 0;
}

/** Gibt es in DIESEM Loch Fähigkeiten zum Einsammeln (Fun-Modus an einer Bahn mit Kisten)? */
export function mitFaehigkeiten(z: Partiezustand): boolean {
  return z.aktuell.kistenBis !== undefined;
}

/** Legt die Kisten eines Lochs hin — gerufen von `starteLoch`, nur im Fun-Modus an einer Bahn mit Kisten. */
export function beginneKisten(z: Partiezustand, karte: Pick<Karte, 'kisten'>): void {
  const anzahl = karte.kisten?.length ?? 0;
  z.aktuell.kistenBis = Object.freeze(new Array<number>(anzahl).fill(0));
  z.aktuell.kistenZaehler = 0;
}

/** Liegt Kiste `i` gerade da? */
export function kisteDa(z: Partiezustand, i: number): boolean {
  const bis = z.aktuell.kistenBis;
  return bis !== undefined && i >= 0 && i < bis.length && z.takt >= bis[i];
}

/** Takte, bis Kiste `i` wieder daliegt; 0, wenn sie daliegt (oder es sie nicht gibt). */
export function kisteRest(z: Partiezustand, i: number): number {
  const bis = z.aktuell.kistenBis;
  if (bis === undefined || i < 0 || i >= bis.length) return 0;
  const rest = bis[i] - z.takt;
  return rest > 0 ? rest : 0;
}

/** Meldet die Kisten, die in diesem Takt wieder daliegen — nur für Bild und Ton. */
export function meldeKistenWieder(z: Partiezustand, karte: Pick<Karte, 'kisten'>): void {
  const bis = z.aktuell.kistenBis;
  const orte = karte.kisten;
  if (bis === undefined || orte === undefined) return;
  for (let i = 0; i < bis.length && i < orte.length; i += 1) {
    if (bis[i] > 0 && bis[i] === z.takt) meldeEffekt(z, { art: 'kisteWieder', kiste: i, x: orte[i][0], y: orte[i][1] });
  }
}

/*
 * Ein eigener Strom je Griff in eine Kiste, getrennt von allem anderen der
 * Partie — wie die Felder in powerup.ts. Die Konstanten sind beliebig, aber fest.
 */
function kistenStrom(saat: number, loch: number, kiste: number, sitz: number, zaehler: number): number {
  return mulberry32(
    saat ^
      Math.imul(loch + 1, 0x3c6ef372) ^
      Math.imul(kiste + 1, 0x7f4a7c15) ^
      Math.imul(sitz + 1, 0x1b873593) ^
      Math.imul(zaehler + 1, 0x4cf5ad43) ^
      0x52dce729,
  );
}

/**
 * Welche Fähigkeit dieser Griff in die Kiste bringt — rein aus Saat, Loch,
 * Kiste, Sitz und der laufenden Nummer des Einsammelns im Loch. `mitStoer`
 * sagt, ob Bombe und Eisblock dabei sein dürfen (Fairness, siehe Dateikopf).
 */
export function faehigkeitAus(
  saat: number,
  loch: number,
  kiste: number,
  sitz: number,
  zaehler: number,
  mitStoer: boolean,
): Faehigkeit {
  const anzahl = mitStoer ? FAEHIGKEITEN.length : FRIEDLICHE;
  return FAEHIGKEITEN[ganzzahl(kistenStrom(saat, loch, kiste, sitz, zaehler), 0, anzahl - 1).wert];
}

/** Darf dieser Sitz eine Störung ziehen? Nicht, wer führt, und nicht, wer seine schon hatte. */
export function darfStoerungZiehen(z: Partiezustand, sitz: number): boolean {
  return !fuehrt(z, sitz) && !stoerGenutzt(z, sitz);
}

/**
 * Einsammeln: Liegt die Ballmitte in einer Kiste, die daliegt, und ist die
 * Hand leer, hält der Ball danach eine Fähigkeit, und die Kiste ist für
 * `KISTE_TAKTE` weg. Gerufen aus `schritt` je Ball und Unterschritt.
 */
export function sammleKiste(z: Partiezustand, sitz: number, b: Ball, karte: Pick<Karte, 'kisten' | 'hoehen'>): void {
  const bis = z.aktuell.kistenBis;
  const orte = karte.kisten;
  if (bis === undefined || orte === undefined) return;
  // Volle Hand: nichts aufnehmen (`null` ist die leere Hand, `undefined` gäbe es nur an einer Bahn ohne Kisten).
  if (b.hand !== null) return;
  if (b.flugTakte > 0 || b.fertigTakt !== -1) return;
  for (let i = 0; i < bis.length && i < orte.length; i += 1) {
    if (z.takt < bis[i]) continue;
    const kx = orte[i][0];
    const ky = orte[i][1];
    const dx = b.x - kx;
    const dy = b.y - ky;
    if (dx * dx + dy * dy > KISTE_R * KISTE_R) continue;
    // Wer hoch darüber hinwegfliegt, nimmt sie nicht mit.
    if (b.luft === true && (b.z ?? 0) - bodenhoehe(karte.hoehen, kx, ky) > KISTE_HOCH) continue;
    const zaehler = z.aktuell.kistenZaehler ?? 0;
    const art = faehigkeitAus(z.saat, z.aktuell.loch, i, sitz, zaehler, darfStoerungZiehen(z, sitz));
    b.hand = art;
    const neu = [...bis];
    neu[i] = z.takt + KISTE_TAKTE;
    z.aktuell.kistenBis = Object.freeze(neu);
    z.aktuell.kistenZaehler = zaehler + 1;
    meldeEffekt(z, { art: 'kiste', sitz, kiste: i, x: kx, y: ky, faehigkeit: art });
    return;
  }
}

/* --------------------------------------------------------------------------
 * Lesen — für Bühne, Oberfläche und Bots
 * ----------------------------------------------------------------------- */

/** Was der Ball in der Hand hält, sonst `null`. */
export function inDerHand(b: Ball): Faehigkeit | null {
  return b.hand ?? null;
}

/**
 * Was für den nächsten Schlag scharf geschaltet ist (Turbo, Magnet, Geist),
 * sonst `null`. An einer Bahn mit Kisten ist das der `halt`; an den alten
 * Bahnen gibt es kein Scharfschalten, dort `null`.
 */
export function scharf(b: Ball): Faehigkeit | null {
  if (b.hand === undefined) return null;
  return b.halt === 'turbo' || b.halt === 'magnet' || b.halt === 'geist' ? b.halt : null;
}

/** Steckt der Ball im Eisblock? */
export function istEingefroren(b: Ball): boolean {
  return b.eingefroren === true;
}

/* --------------------------------------------------------------------------
 * Einsetzen
 * ----------------------------------------------------------------------- */

/** Spielt dieser Ball das Loch noch? */
function spieltNoch(b: Ball): boolean {
  return b.dabei && !b.eingelocht && b.fertigTakt === -1;
}

/**
 * Wen ein Eisblock von `sitz` trifft: den Besten unter den ANDEREN, die das
 * Loch noch spielen — die wenigsten Schläge über die abgeschlossenen Löcher
 * plus dieses, bei Gleichstand der kleinere Sitz. Kein Geist (wer in diesem
 * Loch noch nicht geschlagen hat) und keiner, der schon im Eis steckt.
 * `-1`, wenn es keinen gibt.
 */
export function eisblockZiel(z: Partiezustand, sitz: number): number {
  let beste = -1;
  let besteSumme = 0;
  for (let s = 0; s < z.baelle.length; s += 1) {
    if (s === sitz) continue;
    const b = z.baelle[s];
    if (!spieltNoch(b) || !b.geschlagen || b.eingefroren === true) continue;
    let summe = b.schlaege;
    for (let i = 0; i < z.aktuell.loch && i < z.ergebnis.length; i += 1) summe += z.ergebnis[i]?.[s] ?? 0;
    if (beste === -1 || summe < besteSumme) {
      beste = s;
      besteSumme = summe;
    }
  }
  return beste;
}

/**
 * Warum dieser Sitz JETZT nicht einsetzen kann — oder `null`, wenn er kann.
 *
 *   - `'keine'`: nichts in der Hand (oder keine Bahn mit Kisten);
 *   - `'passiv'`: der Schild wirkt von selbst, es gibt nichts einzusetzen;
 *   - `'nichtJetzt'`: das Loch läuft nicht, der Ball ist fertig, oder es
 *     liegt schon eine Bombe;
 *   - `'schonScharf'`: es ist schon etwas für den nächsten Schlag scharf;
 *   - `'fuehrt'`, `'genutzt'`: die Fairness-Grenzen der Störungen;
 *   - `'keinZiel'`: niemand da, den der Eisblock treffen dürfte.
 */
export type Einsatzsperre = 'keine' | 'passiv' | 'nichtJetzt' | 'schonScharf' | 'fuehrt' | 'genutzt' | 'keinZiel';

export function einsatzsperre(z: Partiezustand, sitz: number): Einsatzsperre | null {
  if (!mitFaehigkeiten(z) || sitz < 0 || sitz >= z.baelle.length) return 'keine';
  const b = z.baelle[sitz];
  const art = b.hand ?? null;
  if (art === null) return 'keine';
  const weise = EINSATZWEISE[art];
  if (weise === 'passiv') return 'passiv';
  if (!lochLaeuft(z) || !spieltNoch(b)) return 'nichtJetzt';
  if (weise === 'scharf') return b.halt !== null ? 'schonScharf' : null;
  if (fuehrt(z, sitz)) return 'fuehrt';
  if (stoerGenutzt(z, sitz)) return 'genutzt';
  if (art === 'bombe') return z.aktuell.bombe != null ? 'nichtJetzt' : null;
  return eisblockZiel(z, sitz) < 0 ? 'keinZiel' : null;
}

/**
 * Darf dieser Sitz JETZT einsetzen? Auf allen Geräten gleich beantwortet —
 * ein abgelehnter Einsatz wird überall abgelehnt, und die Fähigkeit bleibt
 * dann in der Hand.
 */
export function einsetzenErlaubt(z: Partiezustand, sitz: number): boolean {
  return einsatzsperre(z, sitz) === null;
}

/**
 * Setzt die Fähigkeit in der Hand dieses Sitzes ein — gerufen aus `schritt`
 * für jedes Ereignis `'ausloesen'` an einer Bahn mit Kisten, und von den
 * Bots. Ist es nicht erlaubt (`einsatzsperre`), passiert nichts.
 */
export function wendeEinsetzenAn(
  z: Partiezustand,
  sitz: number,
  rx: number,
  ry: number,
  kraft: number,
  karte: Pick<Karte, 'breite' | 'hoehe'>,
): void {
  if (einsatzsperre(z, sitz) !== null) return;
  const b = z.baelle[sitz];
  const art = b.hand as Faehigkeit;
  b.hand = null;

  if (art === 'turbo' || art === 'magnet' || art === 'geist') {
    // Scharf: Ab hier ist es ein Power-up im Halt, und der nächste Schlag nimmt es mit.
    b.halt = art;
    meldeEffekt(z, { art: 'einsatz', sitz, faehigkeit: art, x: b.x, y: b.y, ziel: -1 });
    return;
  }

  z.aktuell.stoerGenutzt = (z.aktuell.stoerGenutzt ?? 0) | (1 << sitz);
  if (art === 'bombe') {
    const ort = zielstelle(b, karte, rx, ry, kraft);
    // Sie zündet im NÄCHSTEN Takt, wie die Bombe der Störschläge — sichtbar für einen Augenblick.
    z.aktuell.bombe = Object.freeze({ sitz, x: ort.x, y: ort.y, takt: z.takt + 1 });
    meldeEffekt(z, { art: 'einsatz', sitz, faehigkeit: art, x: ort.x, y: ort.y, ziel: -1 });
    return;
  }

  // Eisblock.
  const ziel = eisblockZiel(z, sitz);
  const t = z.baelle[ziel];
  meldeEffekt(z, { art: 'einsatz', sitz, faehigkeit: 'eisblock', x: t.x, y: t.y, ziel });
  if (verbraucheSchild(t)) {
    meldeEffekt(z, { art: 'schild', sitz: ziel, x: t.x, y: t.y });
    return;
  }
  t.eingefroren = true;
  meldeEffekt(z, { art: 'eingefroren', sitz: ziel, von: sitz, x: t.x, y: t.y });
}
