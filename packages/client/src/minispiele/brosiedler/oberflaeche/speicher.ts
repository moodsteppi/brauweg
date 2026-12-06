/**
 * Brosiedler-Oberfläche: die drei Spielstände und die Einstellungen im Gerät.
 *
 * Gespeichert wird zuerst nur im Gerät (`localStorage`, docs/BROSIEDLER-
 * UMSETZUNG.md); seit dem 05.12.2026 sichert wolke.ts zusätzlich am Server. Je Platz
 * liegt EIN Eintrag: vorn eine Kennung, dann die Kopfzeile (Name, Bewohner,
 * Zeitpunkt) als eine Zeile JSON, dann der Text aus `speichern` des Kerns.
 *
 * Bis zum 29.11.2026 waren das zwei Einträge (Stand und `.kopf`). Schlug nur
 * der zweite Schreibvorgang fehl, sperrte das Menü einen neuen Platz als
 * kaputt — oder paarte bei einem alten Platz den neuen Stand mit dem alten
 * Zeitstempel, und das Nachrechnen schrieb dieselbe Zeit ein zweites Mal gut.
 * Ein `setItem` gelingt ganz oder gar nicht; Stand und Kopf gehören jetzt
 * immer zur selben Sicherung. Alte Plätze werden weiter gelesen und beim
 * nächsten Speichern umgeschrieben.
 *
 * Das Menü schneidet nur die Kopfzeile ab und parst den Stand nicht — drei
 * große Stände zu prüfen, nur um drei Kacheln zu zeigen, ließe das Menü am
 * Handy spürbar stocken.
 *
 * Jeder Zugriff steht in try/catch: Im privaten Fenster mancher Browser wirft
 * schon das Lesen, und ein voller Speicher wirft beim Schreiben. Beides darf
 * das Spiel nicht abstürzen lassen; der Aufrufer erfährt es am Rückgabewert.
 */

// Am Server gesichert wird über wolke.ts (seit 05.12.2026, Tabelle `siedlung_stand`); diese Datei bleibt das Gerät.
export const PLAETZE = 3;
const PRAEFIX = 'brosiedler.platz.';
const EINSTELLUNGEN = 'brosiedler.einstellungen';
/** Kennung des Formats mit Kopf und Stand in einem Eintrag. Ein Stand des Kerns beginnt mit `{`, nie hiermit. */
const KENNUNG = 'BS2\n';

/** Was das Menü über einen belegten Platz zeigt. */
export interface Kopfzeile {
  /** Name des Spielers (aus den Einstellungen des Spielstands). */
  name: string;
  /** Gespielte Sekunden (Takt des Kerns). */
  takt: number;
  /**
   * Bis zu diesem Zeitpunkt (Millisekunden, Uhr des Geräts) steckt die
   * verstrichene Zeit im Stand — ab hier rechnet das Laden nach. 0 heißt
   * unbekannt (alter Platz ohne Kopfzeile): Dann wird nichts nachgerechnet.
   */
  gespeichert: number;
  bewohner: number;
  /** Höchste erreichte Stufe (0–3). */
  stufe: number;
  saat: number;
}

export type Speicherplatz = { art: 'leer' } | { art: 'belegt'; kopf: Kopfzeile } | { art: 'kaputt' };
/** Ein Platz mit dem Text des Stands — Kopf und Text stammen immer aus derselben Sicherung. */
export type Platzinhalt = { art: 'leer' } | { art: 'belegt'; kopf: Kopfzeile; text: string } | { art: 'kaputt' };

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

/** Kopf und Stand als ein Eintrag. `JSON.stringify` schreibt keinen Zeilenumbruch, die erste Zeile ist also der Kopf. */
export function packe(kopf: Kopfzeile, text: string): string {
  return `${KENNUNG}${JSON.stringify(kopf)}\n${text}`;
}

function kopfAus(roh: string | null): Kopfzeile | null {
  if (roh === null) return null;
  try {
    const k: unknown = JSON.parse(roh);
    return istKopfzeile(k) ? k : null;
  } catch {
    return null;
  }
}

/**
 * Ein alter Stand, dessen Kopfzeile fehlt oder unlesbar ist: Name, Takt und
 * Saat stehen im Stand selbst. Nur in diesem seltenen Fall wird der Stand
 * fürs Menü geparst — sonst sperrte ein einziger verlorener Schreibvorgang
 * eine ganze Siedlung als „kaputt“.
 */
function ersatzkopf(text: string): Kopfzeile | null {
  try {
    const d = JSON.parse(text) as { saat?: unknown; takt?: unknown; einstellungen?: { spielerName?: unknown } } | null;
    if (!d || typeof d !== 'object' || typeof d.saat !== 'number' || typeof d.takt !== 'number') return null;
    const name = typeof d.einstellungen?.spielerName === 'string' ? d.einstellungen.spielerName : '';
    return { name, takt: d.takt, gespeichert: 0, bewohner: 0, stufe: 0, saat: d.saat };
  } catch {
    return null;
  }
}

/** Ein Platz samt Text. Kopf und Text kommen aus demselben Lesevorgang — nie Kopf von gestern zu Stand von heute. */
export function ladePlatz(platz: number, ablage: Ablage | null = geraeteAblage()): Platzinhalt {
  const roh = lies(ablage, `${PRAEFIX}${platz}`);
  if (roh !== null && roh.startsWith(KENNUNG)) {
    const umbruch = roh.indexOf('\n', KENNUNG.length);
    const kopf = umbruch < 0 ? null : kopfAus(roh.slice(KENNUNG.length, umbruch));
    return kopf ? { art: 'belegt', kopf, text: roh.slice(umbruch + 1) } : { art: 'kaputt' };
  }
  // Altformat: Stand und Kopf in zwei Einträgen.
  const altKopf = lies(ablage, `${PRAEFIX}${platz}.kopf`);
  // Kopf ohne Stand: Der Stand ist weg, da hilft nichts mehr.
  if (roh === null) return altKopf === null ? { art: 'leer' } : { art: 'kaputt' };
  const kopf = kopfAus(altKopf) ?? ersatzkopf(roh);
  return kopf ? { art: 'belegt', kopf, text: roh } : { art: 'kaputt' };
}

/** Die drei Plätze für das Menü (ohne den großen Text). */
export function plaetze(ablage: Ablage | null = geraeteAblage()): Speicherplatz[] {
  const aus: Speicherplatz[] = [];
  for (let i = 0; i < PLAETZE; i++) {
    const p = ladePlatz(i, ablage);
    aus.push(p.art === 'belegt' ? { art: 'belegt', kopf: p.kopf } : p);
  }
  return aus;
}

/** Der Text des Spielstands, oder null. */
export function ladeText(platz: number, ablage: Ablage | null = geraeteAblage()): string | null {
  const p = ladePlatz(platz, ablage);
  return p.art === 'belegt' ? p.text : null;
}

/**
 * Schreibt Stand und Kopfzeile in EINEM Eintrag. Gibt false zurück, wenn der
 * Speicher voll ist oder fehlt — dann steht der vorige Eintrag unverändert da.
 */
export function speichere(platz: number, text: string, kopf: Kopfzeile, ablage: Ablage | null = geraeteAblage()): boolean {
  if (!ablage || platz < 0 || platz >= PLAETZE) return false;
  try {
    ablage.setItem(`${PRAEFIX}${platz}`, packe(kopf, text));
  } catch {
    return false;
  }
  try {
    // Der Kopf des Altformats gilt nicht mehr. Bleibt er liegen, ist das harmlos: Das neue Format liest ihn nicht.
    ablage.removeItem(`${PRAEFIX}${platz}.kopf`);
  } catch {
    // Siehe oben.
  }
  return true;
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

/**
 * Wie viele Sekunden beim Laden nachzurechnen sind. Null, wenn der Zeitpunkt
 * unbekannt ist (alter Platz ohne Kopf) oder der Kopf nicht zum Stand passt
 * (anderer Takt): Lieber eine Abwesenheit verschenken, als dieselbe Zeit
 * doppelt gutzuschreiben.
 */
export function abwesenheit(kopf: Kopfzeile, standTakt: number, jetzt: number): number {
  if (kopf.gespeichert <= 0 || kopf.takt !== standTakt) return 0;
  return Math.max(0, (jetzt - kopf.gespeichert) / 1000);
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
