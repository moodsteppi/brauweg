/**
 * Die Brücke zur Hülle: EIN Weg, die native App um etwas zu bitten.
 *
 * Bis zum 05.12.2026 fragte jede Stelle selbst `window.BrauwegNativ?.x?.()`
 * und schluckte stumm, wenn es x nicht gab. Das ging gut, solange es eine
 * Hülle gab. Mit zweien (iOS, Android) und einem möglichen dritten Weg
 * (Capacitor-Spike, Paket 6) braucht es eine Liste, an der alle drei Seiten
 * geprüft werden: `vertrag.json` in diesem Ordner. Die Hüllen lesen dieselbe
 * Datei in ihren Tests (BrueckeVertragTests.swift, BrueckeVertragTest.kt) und
 * werden rot, wenn ein Pflichtbefehl fehlt.
 *
 * - `hat(name)`: Kann die Hülle das? Sagt die Hülle es selbst
 *   (`BRAUWEG_APP.faehigkeiten`), gilt ihre Liste — sonst (ältere Hüllen) der
 *   Blick, ob der Weg da ist.
 * - `rufe(name, daten)`: ein Versprechen statt eines stummen Aufrufs. Es
 *   scheitert mit festem Code (`nicht_unterstuetzt`, `fehlgeschlagen`), damit
 *   der Bildschirm entscheiden kann, statt zu raten.
 * - `setzeAdapter()`: Wer die Hülle austauscht (Tests, später Capacitor),
 *   tauscht nur den Adapter; die Aufrufer bleiben.
 *
 * Antworten (Push-Token, Apple-Anmeldung, BroRemote) kommen weiter als
 * Ereignisse am `window` — der Vertrag nennt je Befehl ihren Namen. `rufe`
 * wartet nicht darauf; das bleibt Sache der Stelle, die die Antwort braucht
 * (push/bruecke.ts, anmeldung/apple-nativ.ts, broremote/transport.ts).
 */

import vertragDatei from './vertrag.json';

export interface Befehl {
  readonly name: string;
  /** Wo der Aufruf in der Seite landet, oder null (die Hülle handelt selbst). */
  readonly weg: string | null;
  readonly daten: string | null;
  /** Ereignis am `window`, mit dem die Hülle antwortet, oder null. */
  readonly antwort: string | null;
  /** Muss jede Hülle es können? */
  readonly pflicht: boolean;
  /** Nur diese Hüllen; fehlt es, alle. */
  readonly plattformen?: readonly ('ios' | 'android')[];
  readonly bedingung?: string;
}

export const VERTRAG: readonly Befehl[] = (vertragDatei as { befehle: Befehl[] }).befehle;

export type BefehlName =
  | 'teilen'
  | 'wachHalten'
  | 'summen'
  | 'pushErlauben'
  | 'appleAnmelden'
  | 'broremote'
  | 'pflichtUpdate';

export type FehlerCode = 'nicht_unterstuetzt' | 'fehlgeschlagen';

export class BrueckenFehler extends Error {
  constructor(
    readonly code: FehlerCode,
    readonly befehl: BefehlName,
    ursache?: unknown,
  ) {
    super(`${befehl}: ${code}`, ursache === undefined ? undefined : { cause: ursache });
    this.name = 'BrueckenFehler';
  }
}

/** Was eine Hülle können muss, damit `rufe` sie benutzen kann. */
export interface Adapter {
  /** Ist der Weg für diesen Befehl da? */
  hat(name: BefehlName): boolean;
  /** Führt den Befehl aus; wirft, wenn es schiefgeht. */
  sende(name: BefehlName, daten: unknown): void | Promise<void>;
}

type NativFenster = Window & {
  BroRemoteNativ?: (daten: unknown) => void;
};

/** Der Adapter für beide heutigen Hüllen: die Objekte, die ihr Vorspann anlegt. */
export const nativerAdapter: Adapter = {
  hat(name) {
    if (typeof window === 'undefined') return false;
    const nativ = window.BrauwegNativ;
    switch (name) {
      case 'teilen':
        return typeof nativ?.teilen === 'function';
      case 'wachHalten':
        return typeof nativ?.wachHalten === 'function';
      case 'summen':
        // iOS ersetzt navigator.vibrate im Vorspann, Android hat es im WebView.
        return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
      case 'pushErlauben':
        return typeof nativ?.pushErlauben === 'function';
      case 'appleAnmelden':
        return typeof nativ?.appleAnmelden === 'function';
      case 'broremote':
        return typeof (window as NativFenster).BroRemoteNativ === 'function';
      case 'pflichtUpdate':
        // Kein Aufruf — ob die Hülle es kann, sagt nur ihre Fähigkeitenliste.
        return false;
    }
  },
  sende(name, daten) {
    const nativ = window.BrauwegNativ;
    switch (name) {
      case 'teilen':
        nativ!.teilen!(typeof daten === 'string' ? daten : JSON.stringify(daten ?? {}));
        return;
      case 'wachHalten':
        nativ!.wachHalten!(daten === true);
        return;
      case 'summen':
        navigator.vibrate(daten as number | number[]);
        return;
      case 'pushErlauben':
        nativ!.pushErlauben!();
        return;
      case 'appleAnmelden':
        nativ!.appleAnmelden!(String(daten));
        return;
      case 'broremote':
        (window as NativFenster).BroRemoteNativ!(daten);
        return;
      case 'pflichtUpdate':
        throw new BrueckenFehler('nicht_unterstuetzt', name);
    }
  },
};

let adapter: Adapter = nativerAdapter;

/** Tauscht den Weg zur Hülle (Tests, später Capacitor). Liefert den alten zurück. */
export function setzeAdapter(neu: Adapter): Adapter {
  const alt = adapter;
  adapter = neu;
  return alt;
}

/** Was die Hülle selbst über sich sagt, oder null (ältere Hülle, Browser). */
export function angesagteFaehigkeiten(): readonly string[] | null {
  if (typeof window === 'undefined') return null;
  const liste = window.BRAUWEG_APP?.faehigkeiten;
  return Array.isArray(liste) ? liste.filter((f): f is string => typeof f === 'string') : null;
}

/**
 * Kann die Hülle diesen Befehl?
 *
 * Im Browser nie. Sagt die Hülle ihre Fähigkeiten an, muss der Befehl darin
 * stehen UND der Weg da sein — nur eins von beiden hieße, einen Knopf zu
 * zeigen, auf den nichts folgt. Ohne Ansage zählt der Weg allein.
 */
export function hat(name: BefehlName): boolean {
  if (typeof window === 'undefined' || window.BRAUWEG_APP === undefined) return false;
  const angesagt = angesagteFaehigkeiten();
  if (name === 'pflichtUpdate') return angesagt?.includes(name) ?? false;
  if (angesagt && !angesagt.includes(name)) return false;
  return adapter.hat(name);
}

/** Bittet die Hülle um einen Befehl. Scheitert mit `BrueckenFehler`. */
export async function rufe(name: BefehlName, daten?: unknown): Promise<void> {
  if (!hat(name)) throw new BrueckenFehler('nicht_unterstuetzt', name);
  try {
    await adapter.sende(name, daten);
  } catch (e) {
    if (e instanceof BrueckenFehler) throw e;
    throw new BrueckenFehler('fehlgeschlagen', name, e);
  }
}
