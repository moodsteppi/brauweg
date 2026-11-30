/**
 * Pinguin-Kegeln: Wertung wie beim Bowling (zehn Kegel, Strike und Spare).
 *
 * Rein und deterministisch: Client (allein, Handy weiterreichen, BroRemote)
 * und Server (Online-Tisch) rechnen mit genau diesen Funktionen. Die Physik
 * kennt diese Datei nicht; sie bekommt nur, WIE VIELE und WELCHE Kegel ein
 * Wurf umgeworfen hat.
 */

/** Alle zehn Kegel stehen: Bit i = Kegel i + 1 (1 vorn, 7 bis 10 hinten). */
export const VOLL = 0x3ff;
export type Durchgaenge = 5 | 10;

export function anzahl(maske: number): number {
  let n = 0;
  for (let m = maske & VOLL; m; m &= m - 1) n++;
  return n;
}

export interface Durchgang {
  /** Gefallene Kegel je Wurf dieses Durchgangs. */
  wuerfe: number[];
  /** Anzeige je Wurf: X, /, -, Ziffer. */
  zeichen: string[];
  /** Laufende Summe, sobald alle Zusatzwürfe bekannt sind, sonst null. */
  summe: number | null;
  fertig: boolean;
}

export interface Bogen {
  durchgaenge: Durchgang[];
  /** Summe aller schon feststehenden Durchgänge. */
  gesamt: number;
  /** Höchstens noch erreichbar (für Anzeige und Bots). */
  maximal: number;
  fertig: boolean;
  /** Index des laufenden Durchgangs (= Anzahl fertiger, gedeckelt). */
  laufend: number;
  /** Wievielter Wurf im laufenden Durchgang als Nächstes kommt (0, 1, 2). */
  wurfImDurchgang: number;
  /** Wie viele Kegel vor dem nächsten Wurf stehen (10 = frisch aufgestellt). */
  stehenVorher: number;
}

/**
 * Zerlegt die Wurfliste eines Spielers in Durchgänge. Wirft bei einer
 * unmöglichen Folge (mehr als zehn Kegel in einem Durchgang, zu viele Würfe).
 */
export function bogen(wuerfe: readonly number[], durchgaenge: Durchgaenge): Bogen {
  const b = zerlege(wuerfe, durchgaenge);
  if (b.fertig) return { ...b, maximal: b.gesamt };
  // Bestes noch mögliches Ergebnis: alle restlichen Würfe als Strike gedacht.
  const rest = wuerfe.slice();
  let z = b;
  while (!z.fertig) { rest.push(z.stehenVorher); z = zerlege(rest, durchgaenge); }
  return { ...b, maximal: z.gesamt };
}

function zerlege(wuerfe: readonly number[], durchgaenge: Durchgaenge): Bogen {
  const dg: Durchgang[] = [];
  let i = 0;
  for (let f = 0; f < durchgaenge && i < wuerfe.length; f++) {
    const letzter = f === durchgaenge - 1;
    const w: number[] = [];
    const a = wuerfe[i++]!;
    pruefe(a, 10);
    w.push(a);
    if (!letzter) {
      if (a < 10 && i < wuerfe.length) { const b = wuerfe[i++]!; pruefe(b, 10 - a); w.push(b); }
      dg.push({ wuerfe: w, zeichen: [], summe: null, fertig: a === 10 || w.length === 2 });
    } else {
      if (i < wuerfe.length) {
        const b = wuerfe[i++]!; pruefe(b, a === 10 ? 10 : 10 - a); w.push(b);
        const dritter = a === 10 || a + b === 10;
        if (dritter && i < wuerfe.length) {
          const c = wuerfe[i++]!;
          // Nach Strike + Strike oder nach einem Spare steht wieder alles.
          pruefe(c, a === 10 && b < 10 ? 10 - b : 10);
          w.push(c);
        }
      }
      const noetig = w.length >= 2 && (w[0]! === 10 || w[0]! + w[1]! === 10) ? 3 : 2;
      dg.push({ wuerfe: w, zeichen: [], summe: null, fertig: w.length === noetig });
    }
  }
  if (i < wuerfe.length) throw new Error('Zu viele Würfe');

  // Zeichen
  for (let f = 0; f < dg.length; f++) {
    const d = dg[f]!, letzter = f === durchgaenge - 1;
    d.zeichen = d.wuerfe.map((n, k) => {
      if (!letzter) {
        if (k === 0) return n === 10 ? 'X' : n === 0 ? '-' : String(n);
        return d.wuerfe[0]! + n === 10 ? '/' : n === 0 ? '-' : String(n);
      }
      // Letzter Durchgang: Würfe auf frisch gestellte Kegel können wieder X sein.
      const vorher = k === 0 ? 0 : d.wuerfe[k - 1]!;
      const frisch = k === 0 || (k === 1 && d.wuerfe[0] === 10) || (k === 2 && (d.wuerfe[1] === 10 || (d.wuerfe[0] !== 10 && d.wuerfe[0]! + d.wuerfe[1]! === 10)) );
      if (frisch) return n === 10 ? 'X' : n === 0 ? '-' : String(n);
      return vorher + n === 10 ? '/' : n === 0 ? '-' : String(n);
    });
  }

  // Summen: Strike = 10 + zwei folgende Würfe, Spare = 10 + ein folgender.
  const flach = wuerfe.slice();
  let pos = 0, laufend = 0, gesamt = 0;
  for (let f = 0; f < dg.length; f++) {
    const d = dg[f]!, letzter = f === durchgaenge - 1;
    let wert: number | null = null;
    if (letzter) {
      if (d.fertig) wert = d.wuerfe.reduce((s, n) => s + n, 0);
    } else if (d.wuerfe[0] === 10) {
      if (flach.length > pos + 2) wert = 10 + flach[pos + 1]! + flach[pos + 2]!;
    } else if (d.wuerfe.length === 2) {
      if (d.wuerfe[0]! + d.wuerfe[1]! === 10) { if (flach.length > pos + 2) wert = 10 + flach[pos + 2]!; }
      else wert = d.wuerfe[0]! + d.wuerfe[1]!;
    }
    pos += d.wuerfe.length;
    if (wert !== null && (f === 0 || dg[f - 1]!.summe !== null)) { laufend += wert; d.summe = laufend; gesamt = laufend; }
  }

  const fertig = dg.length === durchgaenge && dg[durchgaenge - 1]!.fertig;
  const offen = dg.length > 0 && !dg[dg.length - 1]!.fertig ? dg.length - 1 : Math.min(dg.length, durchgaenge - 1);
  const lauf = fertig ? durchgaenge - 1 : offen;
  const akt = dg[lauf];
  const wurfImDurchgang = fertig ? 0 : akt && !akt.fertig ? akt.wuerfe.length : 0;
  let stehenVorher = 10;
  if (!fertig && akt && !akt.fertig) {
    const w = akt.wuerfe, letzter = lauf === durchgaenge - 1;
    if (!letzter) stehenVorher = 10 - w[0]!;
    else if (w.length === 1) stehenVorher = w[0] === 10 ? 10 : 10 - w[0]!;
    else if (w.length === 2) stehenVorher = w[0] === 10 && w[1]! < 10 ? 10 - w[1]! : 10;
  }
  return { durchgaenge: dg, gesamt, maximal: 0, fertig, laufend: lauf, wurfImDurchgang, stehenVorher };
}

function pruefe(n: number, max: number): void {
  if (!Number.isInteger(n) || n < 0 || n > max) throw new Error(`Unmöglicher Wurf: ${n} (höchstens ${max})`);
}

/** Wie viele Kegel ein Strike-Durchgang mindestens bringt: für Bots und Anzeige. */
export const PERFEKT: Record<Durchgaenge, number> = { 5: 150, 10: 300 };

/**
 * Steht vor dem nächsten Wurf ein frisch gestellter Satz? Nur dann ist „alle
 * zehn“ ein Strike. Wer im ersten Wurf null trifft, hat danach auch zehn
 * stehen, aber der zweite Wurf darauf ist ein Spare (das zeigte die Bühne
 * erst falsch als STRIKE an).
 */
export function frischerSatz(b: Bogen, durchgaenge: Durchgaenge): boolean {
  if (b.fertig) return false;
  if (b.wurfImDurchgang === 0) return true;
  if (b.laufend !== durchgaenge - 1) return false;
  const w = b.durchgaenge[b.laufend]?.wuerfe ?? [];
  if (w.length === 1) return w[0] === 10;
  return (w[0] === 10 && w[1] === 10) || (w[0] !== 10 && w[0]! + w[1]! === 10);
}
