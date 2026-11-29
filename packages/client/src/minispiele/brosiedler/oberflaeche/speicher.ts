/**
 * Brosiedler-Oberfläche: die drei Spielstände und die Einstellungen im Gerät.
 *
 * Gespeichert wird zuerst nur im Gerät (`localStorage`, docs/BROSIEDLER-
 * UMSETZUNG.md); die Server-Tabelle `siedlung_stand` kommt später. Je Platz
 * liegen ZWEI Einträge: der Spielstand selbst (der Text aus `speichern` des
 * Kerns, bei einer 256er-Karte einige hundert kB) und eine kleine Kopfzeile
 * mit Name, Bewohnern und Zeitpunkt. Das Startmenü liest nur die Kopfzeilen —
 * drei große Stände zu lesen und zu prüfen, nur um drei Kacheln zu zeigen,
 * ließe das Menü am Handy spürbar stocken.
 *
 * Jeder Zugriff steht in try/catch: Im privaten Fenster mancher Browser wirft
 * schon das Lesen, und ein voller Speicher wirft beim Schreiben. Beides darf
 * das Spiel nicht abstürzen lassen; der Aufrufer erfährt es am Rückgabewert.
 */

// OFFEN: Server-Tabelle `siedlung_stand` (Plan, Abschnitt 8) — dann hier zusätzlich hochladen.
export const PLAETZE = 3;
const PRAEFIX = 'brosiedler.platz.';
const EINSTELLUNGEN = 'brosiedler.einstellungen';

/** Was das Menü über einen belegten Platz zeigt. */
export interface Kopfzeile {
  /** Name des Spielers (aus den Einstellungen des Spielstands). */
  name: string;
  /** Gespielte Sekunden (Takt des Kerns). */
  takt: number;
  /** Zeitpunkt des Speicherns in Millisekunden (Uhr des Geräts). */
  gespeichert: number;
  bewohner: number;
  /** Höchste erreichte Stufe (0–3). */
  stufe: number;
  saat: number;
}

export type Speicherplatz = { art: 'leer' } | { art: 'belegt'; kopf: Kopfzeile } | { art: 'kaputt' };

/** Was die Funktionen vom Speicher brauchen — in Proben ein Ersatz statt `localStorage`. */
export type Ablage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function geraeteAblage(): Ablage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    // Safari wirft schon beim Zugriff auf `localStorage`, wenn Cookies gesperrt sind.
    return null;
  }
}

function lies(ablage: Ablage | null, schluessel: string): string | null {
  if (!ablage) return null;
  try {
    return ablage.getItem(schluessel);
  } catch {
    return null;
  }
}

function istKopfzeile(x: unknown): x is Kopfzeile {
  if (!x || typeof x !== 'object') return false;
  const k = x as Record<string, unknown>;
  return (
    typeof k.name === 'string' &&
    typeof k.takt === 'number' &&
    typeof k.gespeichert === 'number' &&
    typeof k.bewohner === 'number' &&
    typeof k.stufe === 'number' &&
    typeof k.saat === 'number'
  );
}

/** Die drei Plätze für das Menü. */
export function plaetze(ablage: Ablage | null = geraeteAblage()): Speicherplatz[] {
  const aus: Speicherplatz[] = [];
  for (let i = 0; i < PLAETZE; i++) {
    const roh = lies(ablage, `${PRAEFIX}${i}.kopf`);
    const stand = lies(ablage, `${PRAEFIX}${i}`);
    if (roh === null && stand === null) {
      aus.push({ art: 'leer' });
      continue;
    }
    try {
      const kopf: unknown = roh === null ? null : JSON.parse(roh);
      // Kopf ohne Stand oder Stand ohne Kopf: halb geschrieben (Speicher lief voll).
      aus.push(istKopfzeile(kopf) && stand !== null ? { art: 'belegt', kopf } : { art: 'kaputt' });
    } catch {
      aus.push({ art: 'kaputt' });
    }
  }
  return aus;
}

/** Der Text des Spielstands, oder null. */
export function ladeText(platz: number, ablage: Ablage | null = geraeteAblage()): string | null {
  return lies(ablage, `${PRAEFIX}${platz}`);
}

/**
 * Schreibt Stand und Kopfzeile. Gibt false zurück, wenn der Speicher voll
 * ist oder fehlt. Der Stand geht zuerst: Steht danach die alte Kopfzeile noch
 * da, ist das harmlos (sie zeigt nur alte Zahlen); andersherum zeigte das Menü
 * einen Fortschritt, den es nicht gibt.
 */
export function speichere(platz: number, text: string, kopf: Kopfzeile, ablage: Ablage | null = geraeteAblage()): boolean {
  if (!ablage || platz < 0 || platz >= PLAETZE) return false;
  try {
    ablage.setItem(`${PRAEFIX}${platz}`, text);
    ablage.setItem(`${PRAEFIX}${platz}.kopf`, JSON.stringify(kopf));
    return true;
  } catch {
    return false;
  }
}

export function loesche(platz: number, ablage: Ablage | null = geraeteAblage()): void {
  if (!ablage) return;
  try {
    ablage.removeItem(`${PRAEFIX}${platz}`);
    ablage.removeItem(`${PRAEFIX}${platz}.kopf`);
  } catch {
    // Nichts zu tun: Ein Platz, der sich nicht löschen lässt, bleibt eben stehen.
  }
}

/** Der erste freie Platz, oder -1. */
export function freierPlatz(liste: Speicherplatz[]): number {
  return liste.findIndex((p) => p.art === 'leer');
}

/** Der zuletzt gespeicherte belegte Platz, oder -1 — dorthin führt „Fortsetzen“. */
export function letzterPlatz(liste: Speicherplatz[]): number {
  let best = -1;
  let zeit = -Infinity;
  liste.forEach((p, i) => {
    if (p.art === 'belegt' && p.kopf.gespeichert > zeit) {
      zeit = p.kopf.gespeichert;
      best = i;
    }
  });
  return best;
}

// ---------------------------------------------------------------------------
// Einstellungen
// ---------------------------------------------------------------------------

export type Qualitaetswahl = 'auto' | 'niedrig' | 'mittel' | 'hoch';
export const QUALITAETEN: readonly Qualitaetswahl[] = ['auto', 'niedrig', 'mittel', 'hoch'];

export interface Einstellungen {
  qualitaet: Qualitaetswahl;
  /** Kennungen der Einstiegshinweise, die schon weggetippt sind. */
  hinweiseGesehen: string[];
  /** Alle Hinweise abgeschaltet. */
  hinweiseAus: boolean;
}

export const EINSTELLUNGEN_VORGABE: Einstellungen = { qualitaet: 'auto', hinweiseGesehen: [], hinweiseAus: false };

export function ladeEinstellungen(ablage: Ablage | null = geraeteAblage()): Einstellungen {
  const roh = lies(ablage, EINSTELLUNGEN);
  if (!roh) return { ...EINSTELLUNGEN_VORGABE };
  try {
    const e = JSON.parse(roh) as Partial<Einstellungen>;
    return {
      qualitaet: QUALITAETEN.includes(e.qualitaet as Qualitaetswahl) ? (e.qualitaet as Qualitaetswahl) : 'auto',
      hinweiseGesehen: Array.isArray(e.hinweiseGesehen) ? e.hinweiseGesehen.filter((x) => typeof x === 'string') : [],
      hinweiseAus: e.hinweiseAus === true,
    };
  } catch {
    return { ...EINSTELLUNGEN_VORGABE };
  }
}

export function speichereEinstellungen(e: Einstellungen, ablage: Ablage | null = geraeteAblage()): void {
  if (!ablage) return;
  try {
    ablage.setItem(EINSTELLUNGEN, JSON.stringify(e));
  } catch {
    // Ohne Speicher gelten die Einstellungen bis zum Neuladen.
  }
}
