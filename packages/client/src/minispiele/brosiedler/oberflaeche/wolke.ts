/**
 * Brosiedler: die Spielstände zusätzlich am Server sichern (05.12.2026).
 *
 * Das Gerät bleibt maßgeblich: Gespielt, geladen und nachgerechnet wird aus
 * dem `localStorage` (speicher.ts), auch ohne Netz. Der Server ist die
 * Sicherung dahinter (`/api/brosiedler`, server/src/http/brosiedler-routen.ts)
 * — damit eine Siedlung einen Gerätewechsel, ein gelöschtes Safari oder eine
 * neu installierte App übersteht. Robin, 05.12.: Brosiedler kommt mit dem
 * Update am 07.12., und „nur auf dem Gerät“ war dafür einer der offenen Punkte.
 *
 * - Nach jedem Speichern merkt sich `sichere` den Platz und lädt ihn nach
 *   `WARTEN_MS` hoch — nicht bei jeder Sicherung, die das Spiel alle paar
 *   Minuten und bei jedem Wechsel in den Hintergrund macht.
 * - Geht die Seite in den Hintergrund, wird sofort hochgeladen, mit
 *   `keepalive`, damit die Anfrage das Schließen überlebt (bis 64 kB; die
 *   Demo-Siedlung nach fünf Spielstunden ist gepackt 60 kB).
 * - Beim Öffnen des Menüs gleicht `abgleichen` beide Seiten ab: Der neuere
 *   Stand gewinnt, je Platz. So kommt eine Siedlung auf ein neues Gerät.
 *
 * Fehler bleiben stumm: Ohne Netz, ohne Anmeldung oder mit einem Server, der
 * die Route nicht kennt (Umfang), spielt man einfach weiter wie bisher.
 * Gepackt wird mit gzip (`CompressionStream`); wo es das nicht gibt, bleibt es
 * bei der Sicherung im Gerät.
 */

import { api } from '../../../api';
import { type Ablage, type Kopfzeile, ladePlatz, loesche, PLAETZE, speichere } from './speicher';

/** Wie lange nach einer Sicherung gewartet wird, bevor sie hochgeht. */
export const WARTEN_MS = 20_000;
/** Bis hierher (Zeichen) darf eine Anfrage `keepalive` tragen — die Grenze der Browser ist 64 kB. */
const KEEPALIVE_BIS = 60_000;

/** Was der Server dafür braucht — in Tests ein Ersatz. */
export interface Leitung {
  plaetze: typeof api.brosiedlerPlaetze;
  platz: typeof api.brosiedlerPlatz;
  sichern: typeof api.brosiedlerSichern;
  loeschen: typeof api.brosiedlerLoeschen;
}

const echteLeitung: Leitung = {
  plaetze: () => api.brosiedlerPlaetze(),
  platz: (p) => api.brosiedlerPlatz(p),
  sichern: (p, k, d, keepalive) => api.brosiedlerSichern(p, k, d, keepalive),
  loeschen: (p, g) => api.brosiedlerLoeschen(p, g),
};

let leitung: Leitung = echteLeitung;
/** Nur für Tests. */
export function setzeLeitung(l: Leitung | null): void {
  leitung = l ?? echteLeitung;
  offen.clear();
  if (uhr !== null) clearTimeout(uhr);
  uhr = null;
}

export function kannPacken(): boolean {
  return typeof CompressionStream !== 'undefined' && typeof DecompressionStream !== 'undefined';
}

async function strom(daten: Uint8Array, wandler: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  // Über `Response` statt `Blob.stream()`: Das geht überall, wo es `CompressionStream` gibt (auch in den Tests unter jsdom).
  const quelle = new Response(daten as BodyInit).body;
  if (!quelle) throw new Error('kein Datenstrom');
  const antwort = new Response(quelle.pipeThrough(wandler));
  return new Uint8Array(await antwort.arrayBuffer());
}

/** Text → gzip → Base64. */
export async function packe(text: string): Promise<string> {
  const roh = await strom(new TextEncoder().encode(text), new CompressionStream('gzip'));
  let binaer = '';
  // In Stücken: `String.fromCharCode(...grosserPuffer)` sprengt den Stapel.
  for (let i = 0; i < roh.length; i += 0x8000) binaer += String.fromCharCode(...roh.subarray(i, i + 0x8000));
  return btoa(binaer);
}

/** Base64 → gzip → Text. */
export async function entpacke(daten: string): Promise<string> {
  const binaer = atob(daten);
  const roh = new Uint8Array(binaer.length);
  for (let i = 0; i < binaer.length; i++) roh[i] = binaer.charCodeAt(i);
  return new TextDecoder().decode(await strom(roh, new DecompressionStream('gzip')));
}

// ---------------------------------------------------------------------------
// Hochladen
// ---------------------------------------------------------------------------

const offen = new Map<number, { kopf: Kopfzeile; text: string }>();
let uhr: ReturnType<typeof setTimeout> | null = null;

/** Wartet etwas hochzuladen? (Für Tests und die Anzeige.) */
export function wartet(): boolean {
  return offen.size > 0;
}

/** Lädt alles Wartende jetzt hoch. Wirft nie. */
export async function leere(keepalive = false): Promise<void> {
  if (uhr !== null) clearTimeout(uhr);
  uhr = null;
  if (!kannPacken()) {
    offen.clear();
    return;
  }
  const liste = [...offen];
  offen.clear();
  for (const [platz, { kopf, text }] of liste) {
    try {
      const daten = await packe(text);
      await leitung.sichern(platz, kopf, daten, keepalive && daten.length <= KEEPALIVE_BIS);
    } catch {
      // Ohne Netz oder Anmeldung: Der Stand liegt im Gerät, der nächste Abgleich holt es nach.
    }
  }
}

function vormerken(platz: number, kopf: Kopfzeile, text: string): void {
  offen.set(platz, { kopf, text });
  if (uhr === null) uhr = setTimeout(() => void leere(), WARTEN_MS);
}

/** Wie `speichere`, und danach (verzögert) auch am Server. */
export function sichere(platz: number, text: string, kopf: Kopfzeile, ablage?: Ablage | null): boolean {
  const ok = speichere(platz, text, kopf, ablage);
  if (ok) vormerken(platz, kopf, text);
  return ok;
}

/** Wie `loesche`, und am Server als gelöscht vermerkt (mit der Zeit des Löschens, damit kein alter Stand zurückkommt). */
export function loescheUeberall(platz: number, ablage?: Ablage | null, jetzt = Date.now()): void {
  loesche(platz, ablage);
  offen.delete(platz);
  void leitung.loeschen(platz, jetzt).catch(() => undefined);
}

if (typeof document !== 'undefined') {
  // Auch wenn die Siedlung gerade nicht offen ist: Was wartet, geht beim Verlassen noch hoch.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && offen.size > 0) void leere(true);
  });
}

// ---------------------------------------------------------------------------
// Abgleich
// ---------------------------------------------------------------------------

/**
 * Beide Seiten abgleichen, je Platz gewinnt der neuere Stand. Gibt zurück, ob
 * sich im Gerät etwas geändert hat (dann muss das Menü neu lesen). Wirft nie.
 *
 * Eine Millisekunde Spiel: Der Server speichert die Zeit ganzzahlig, das Gerät
 * mit Bruchteilen. Ohne die Nachsicht lüde jeder Abgleich denselben Stand
 * einmal hin und her.
 */
let laufend: Promise<boolean> | null = null;

export function abgleichen(ablage?: Ablage | null): Promise<boolean> {
  // Ein Abgleich zur Zeit: Das Menü öffnet sich in der Entwicklung doppelt (StrictMode), und zwei
  // Läufe nebeneinander lüden jeden Platz zweimal hoch.
  if (!laufend) laufend = gleicheAb(ablage).finally(() => (laufend = null));
  return laufend;
}

async function gleicheAb(ablage?: Ablage | null): Promise<boolean> {
  if (!kannPacken()) return false;
  let fern: Awaited<ReturnType<Leitung['plaetze']>>['plaetze'];
  try {
    fern = (await leitung.plaetze()).plaetze;
  } catch {
    return false;
  }
  let geaendert = false;
  for (let platz = 0; platz < PLAETZE; platz++) {
    const lokal = ladePlatz(platz, ablage);
    const lokalZeit = lokal.art === 'belegt' ? lokal.kopf.gespeichert : -Infinity;
    const dort = fern.find((f) => f.platz === platz);
    try {
      if (dort && dort.gespeichert > lokalZeit + 1) {
        if (dort.kopf === null) {
          // Auf einem anderen Gerät gelöscht, nachdem hier zuletzt gespielt wurde.
          if (lokal.art === 'belegt') {
            loesche(platz, ablage);
            geaendert = true;
          }
          continue;
        }
        // Ein kaputter Platz hier wird ersetzt; ein belegter nur, weil der Server neuer ist.
        const { kopf, daten } = await leitung.platz(platz);
        const text = await entpacke(daten);
        if (speichere(platz, text, kopf, ablage)) geaendert = true;
      } else if (lokal.art === 'belegt' && (!dort || lokalZeit > dort.gespeichert + 1)) {
        vormerken(platz, lokal.kopf, lokal.text);
      }
    } catch {
      // Ein Platz, der nicht kam, bleibt wie er ist — die anderen gehen trotzdem.
    }
  }
  if (offen.size > 0) await leere();
  return geaendert;
}
