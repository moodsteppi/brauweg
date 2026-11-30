/**
 * Eine Partie Pinguin-Kegeln für einen bis acht Spieler, reihum.
 *
 * Wer dran ist, spielt seinen ganzen Durchgang (ein oder zwei Würfe, im
 * letzten bis zu drei), dann der Nächste. Ohne Rapier: Wie viele Kegel ein
 * Wurf umwirft, rechnet der Aufrufer (`umwerfen`), am Server und für Bots
 * mit `wurfRechnen` aus physik.ts. Dieselbe Partie läuft ungeändert in
 * allen drei Spielweisen: allein bzw. Handy weiterreichen, Online-Tisch und
 * BroRemote (dort rechnet der Fernseher).
 */
import { eingabeLesen, KEGEL, type WurfEingabe } from './bahn.js';
import { bogen, frischerSatz, VOLL, anzahl, type Bogen, type Durchgaenge } from './wertung.js';

export interface Regeln { readonly durchgaenge: Durchgaenge }
export const REGELN_VORGABE: Regeln = { durchgaenge: 10 };

export interface WurfEintrag {
  readonly nr: number;
  readonly sitz: number;
  readonly eingabe: WurfEingabe;
  /** Kegel vor dem Wurf (Bitmaske). */
  readonly vorher: number;
  /** Davon gefallen (Bitmaske). */
  readonly gefallen: number;
  /** Vom Bot geworfen (Bot-Sitz oder Vertretung nach der Zugzeit). */
  readonly bot?: true;
  /** Wurf auf einen frisch gestellten Satz: nur dann sind zehn ein Strike. */
  readonly frisch: boolean;
  /** Kennung der Anfrage des Geräts (online): Daran erkennt das Gerät seinen eigenen Wurf wieder. */
  readonly anfrage?: string;
}

export interface Partie {
  readonly sitze: number;
  readonly regeln: Regeln;
  readonly amZug: number;
  /** Kegel, die vor dem nächsten Wurf stehen. */
  readonly stehend: number;
  readonly wuerfe: readonly (readonly number[])[];
  readonly protokoll: readonly WurfEintrag[];
  readonly verlassen: readonly number[];
  readonly fertig: boolean;
}

export type Aktion =
  /**
   * `nr` ist die Nummer, die dieser Wurf bekommen soll (Länge des Protokolls + 1).
   * Ohne sie könnte ein verspäteter oder doppelt geschickter Wurf für den
   * nächsten Wurf desselben Sitzes zählen (codex-Befund). Fehlt sie, gilt der
   * Wurf für den aktuellen Stand (lokales Spiel, ältere Geräte).
   */
  | { readonly art: 'wurf'; readonly eingabe: WurfEingabe; readonly nr?: number; readonly anfrage?: string; readonly bot?: true }
  | { readonly art: 'aufgeben' };

export interface Sicht {
  readonly meinSitz: number | null;
  readonly sitze: number;
  readonly regeln: Regeln;
  readonly amZug: number | null;
  readonly stehend: number;
  readonly boegen: readonly Bogen[];
  /** Würfe ab `abIndex` (die Plattform liefert nur den Zuwachs). */
  readonly protokoll: readonly WurfEintrag[];
  readonly abIndex: number;
  /** Anzahl aller Würfe bisher: zählt jeder Wurf auf jedem Gerät gleich. */
  readonly wurfNr: number;
  readonly verlassen: readonly number[];
  readonly fertig: boolean;
  /** Die Rangliste des Moduls (dieselbe Regel wie `standings`), damit kein Bildschirm sie nachbaut. */
  readonly rangliste: readonly Platz[];
  /** Ist der nächste Wurf auf einen frisch gestellten Satz? */
  readonly frisch: boolean;
}

export function erstellen(sitze: number, regeln: Regeln = REGELN_VORGABE): Partie {
  if (!Number.isInteger(sitze) || sitze < 1 || sitze > 8) throw new Error('Ein bis acht Spieler');
  if (regeln.durchgaenge !== 5 && regeln.durchgaenge !== 10) throw new Error('5 oder 10 Durchgänge');
  return { sitze, regeln: { durchgaenge: regeln.durchgaenge }, amZug: 0, stehend: VOLL, wuerfe: Array.from({ length: sitze }, () => []), protokoll: [], verlassen: [], fertig: false };
}

function offen(p: Partie, sitz: number): boolean {
  return !p.verlassen.includes(sitz) && !bogen(p.wuerfe[sitz]!, p.regeln.durchgaenge).fertig;
}

/** Nächster Sitz reihum, der noch werfen muss; null, wenn alle durch sind. */
function naechster(p: Partie, ab: number): number | null {
  for (let d = 1; d <= p.sitze; d++) {
    const s = (ab + d) % p.sitze;
    if (offen(p, s)) return s;
  }
  return null;
}

/**
 * Ein Wurf. `umwerfen(eingabe, stehend)` liefert die Bitmaske der gefallenen
 * Kegel; sie wird auf die stehenden beschnitten, damit ein fehlerhafter
 * Rechner nie mehr als zehn Kegel in einen Durchgang zählt.
 */
export function werfen(p: Partie, sitz: number, roh: unknown, umwerfen: (e: WurfEingabe, stehend: number) => number, bot = false, nr?: unknown, anfrage?: unknown): Partie {
  if (p.fertig || sitz !== p.amZug) throw new Error('Du bist nicht am Zug');
  if (nr !== undefined && nr !== p.protokoll.length + 1) throw new Error('Dieser Wurf gehört zu einem älteren Stand');
  const eingabe = eingabeLesen(roh);
  if (!eingabe) throw new Error('Ungültiger Wurf');
  const vorher = p.stehend;
  const gefallen = umwerfen(eingabe, vorher) & vorher;
  const n = anzahl(gefallen);
  const wuerfe = p.wuerfe.map((w, i) => i === sitz ? [...w, n] : w);
  const frisch = frischerSatz(bogen(p.wuerfe[sitz]!, p.regeln.durchgaenge), p.regeln.durchgaenge);
  const kennung = typeof anfrage === 'string' && /^[A-Za-z0-9_-]{1,32}$/.test(anfrage) ? anfrage : undefined;
  const eintrag: WurfEintrag = { nr: p.protokoll.length + 1, sitz, eingabe, vorher, gefallen, frisch, ...(bot ? { bot: true as const } : {}), ...(kennung && !bot ? { anfrage: kennung } : {}) };
  const b = bogen(wuerfe[sitz]!, p.regeln.durchgaenge);
  const zwischen: Partie = { ...p, wuerfe, protokoll: [...p.protokoll, eintrag] };
  // Durchgang noch nicht vorbei: derselbe wirft weiter. Stehen danach
  // weniger als zehn, bleiben genau die übrigen stehen; sonst frisch.
  if (!b.fertig && b.wurfImDurchgang > 0 && b.laufend === bogen(p.wuerfe[sitz]!, p.regeln.durchgaenge).laufend) {
    return { ...zwischen, stehend: b.stehenVorher === 10 ? VOLL : vorher & ~gefallen };
  }
  const weiter = naechster(zwischen, sitz);
  if (weiter === null) return { ...zwischen, fertig: true, stehend: VOLL };
  return { ...zwischen, amZug: weiter, stehend: VOLL };
}

export function verlassen(p: Partie, sitz: number): Partie {
  if (p.verlassen.includes(sitz)) return p;
  const neu: Partie = { ...p, verlassen: [...p.verlassen, sitz] };
  if (p.fertig || sitz !== p.amZug) {
    // Ging der Letzte, der noch werfen musste, ist die Partie vorbei.
    return !p.fertig && naechster(neu, p.amZug) === null && !offen(neu, p.amZug) ? { ...neu, fertig: true } : neu;
  }
  const weiter = naechster(neu, sitz);
  return weiter === null ? { ...neu, fertig: true, stehend: VOLL } : { ...neu, amZug: weiter, stehend: VOLL };
}

export function sichtFuer(p: Partie, sitz: number | null, seit = 0): Sicht {
  const ab = Math.max(0, Math.min(seit, p.protokoll.length));
  return {
    meinSitz: sitz, sitze: p.sitze, regeln: p.regeln, amZug: p.fertig ? null : p.amZug, stehend: p.stehend,
    boegen: p.wuerfe.map(w => bogen(w, p.regeln.durchgaenge)), protokoll: p.protokoll.slice(ab), abIndex: ab,
    wurfNr: p.protokoll.length, verlassen: p.verlassen, fertig: p.fertig, rangliste: rangliste(p),
    frisch: !p.fertig && frischerSatz(bogen(p.wuerfe[p.amZug]!, p.regeln.durchgaenge), p.regeln.durchgaenge),
  };
}

export interface Platz { readonly sitz: number; readonly punkte: number; readonly platz: number; readonly verlassen: boolean }
/** Rangliste: Punkte, Gleichstand teilt den Platz; wer gegangen ist, steht hinten. */
export function rangliste(p: Partie): Platz[] {
  const pkt = p.wuerfe.map(w => bogen(w, p.regeln.durchgaenge).gesamt);
  return pkt.map((punkte, sitz) => {
    const weg = p.verlassen.includes(sitz);
    const besser = pkt.filter((q, s) => {
      const w2 = p.verlassen.includes(s);
      if (w2 !== weg) return !w2;
      return q > punkte;
    }).length;
    return { sitz, punkte, platz: besser + 1, verlassen: weg };
  });
}

/** Mittelpunkt der stehenden Kegel, nach vorn gewichtet: Ziel für einen Spare. */
export function spareZiel(stehend: number): { x: number; z: number } | null {
  let sx = 0, sz = 0, g = 0, vorn = -Infinity;
  KEGEL.forEach((k, i) => { if (stehend & (1 << i)) vorn = Math.max(vorn, k.z); });
  KEGEL.forEach((k, i) => {
    if (!(stehend & (1 << i))) return;
    const w = k.z === vorn ? 3 : 1;
    sx += k.x * w; sz += k.z * w; g += w;
  });
  return g ? { x: sx / g, z: sz / g } : null;
}
