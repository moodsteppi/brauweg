/**
 * Kartrennen: die Strecke laden, solange noch gesucht wird.
 *
 * Robin, 08.12.2026: „Wenn man in der Lobby auf Ready drückt und die
 * Spielersuche beginnt … sollte Kart schon anfangen, im Hintergrund
 * herunterzuladen. Sonst verpasst man mit schlechterem Internet den Start und
 * alle warten noch mal.“ Bis dahin lud die Bühne alles erst, wenn der Tisch
 * stand, und „Bereit!“ blieb so lange gesperrt (Kartrennen.tsx) — auf dem
 * Handy mit 40 bis 80 Tripo-Modellen je Strecke eine spürbare Weile.
 *
 * **Derselbe Speicher wie die Bühne: `THREE.Cache`.** `useModelle` und
 * `useKacheln` (golf/neu/stoffe.tsx), Kulisse, Himmel, Aufsteller und Karts
 * laden über `GLTFLoader`/`TextureLoader`, und die fragen vor jedem Abruf
 * `Cache` (Schlüssel `file:<url>` bzw. `image:<url>`). Liegt die Datei dort,
 * geht keine Anfrage mehr raus — an keinem der Ladeorte musste dafür etwas
 * geändert werden. Ein eigener Speicher hätte jeden davon umbauen müssen,
 * auch `Bergwelt.tsx` und `Wolkenwelt.tsx`. Der Umweg über den HTTP-Speicher
 * des Browsers reicht nicht: Der Server schickt `.glb` mit `no-cache`
 * (http/app.ts), beim Start käme also je Modell noch eine Rückfrage.
 *
 * **Nur unsere Schlüssel.** `Cache.enabled` gilt für die ganze Seite; ohne
 * Filter hielte er jede Datei jedes Spiels für immer fest (Golf, Kegeln, der
 * Lobby-Pinguin). `Cache.add` nimmt darum nur, was gerade vorgeladen werden
 * soll, und beim Wechsel der Strecke fliegt das Alte raus — im Speicher liegt
 * höchstens eine Strecke (Handy: rund 10 bis 20 MB gepackte Dateien).
 *
 * **Welche Dateien:** `ladeliste.json` je Strecke und Stufe (`normal` = Handy
 * und App-Stufe „hoch“, `hd` = PC-Stufe „ultra“, `qualitaet.ts`), aufgenommen
 * mit dem Mitschnitt unten. Sie veraltet, sobald eine Welt neue Modelle
 * bekommt — deshalb schneidet jede Bühne mit, was sie wirklich lädt, und legt
 * es im Gerät ab (`brauweg.kart.ladeliste`). Ab dem zweiten Rennen auf einer
 * Strecke stimmt die Liste also auch dann, wenn `ladeliste.json` hinterherhinkt.
 * Neu aufnehmen: siehe `docs/KART-PLAN.md`, „Vorladen“.
 *
 * Steht die Strecke noch nicht fest (Zufall vor dem Suchfenster), lädt
 * `kartVorladen(null)` nur, was jede Strecke braucht: Kart, Fahrer, Items —
 * die Schnittmenge aller Listen, ohne dass sie jemand pflegen muss.
 *
 * In den Apps nicht: Dort liegen die Dateien im Bündel auf dem Gerät.
 */

import { useEffect, useState } from 'react';
import { Cache, DefaultLoadingManager, FileLoader, ImageLoader, LoadingManager } from 'three';

import { inApp } from '../../laufzeit';
import { QUALITAET } from './buehne/qualitaet';
import LADELISTE from './ladeliste.json';

/** `normal` für Handy, App und die Stufen darunter; `hd` nur für ultra, das die `_hd`-Fassungen lädt (hd.ts). */
export type Ladestufe = 'normal' | 'hd';
type Liste = Readonly<Record<string, Partial<Record<Ladestufe, readonly string[]>>>>;

const MITGELIEFERT: Liste = LADELISTE as Liste;
const SPEICHER = 'brauweg.kart.ladeliste';
/** Gleichzeitige Abrufe: genug, um die Leitung zu füllen, ohne der Suche (Abruf im Sekundentakt) den Weg zu verstopfen. */
const GLEICHZEITIG = 4;
/** So lange nach dem Aufbau der Bühne schneidet sie mit. Alle Ladeorte fangen beim Aufbau an; was später kommt, ist nicht von der Strecke. */
const MITSCHNITT_MS = 20_000;

export const ladestufe = (): Ladestufe => (QUALITAET.hd ? 'hd' : 'normal');

/** Nur Dateien, die über Cache laufen; `blob:` (Bilder in einem GLB) und `data:` nimmt Cache ohnehin nicht. */
function vorladbar(url: string): boolean {
  return url.startsWith('/') && !url.startsWith('//') && /\.(glb|webp|png|jpe?g)$/i.test(url);
}

function gelernt(): Record<string, string[]> {
  try {
    const roh = localStorage.getItem(SPEICHER);
    const wert: unknown = roh ? JSON.parse(roh) : {};
    return wert && typeof wert === 'object' ? (wert as Record<string, string[]>) : {};
  } catch {
    return {};
  }
}

/** Die Dateien einer Strecke: mitgeliefert und im Gerät gelernt, in Ladereihenfolge, jede einmal. */
export function streckenDateien(strecke: string, stufe: Ladestufe = ladestufe()): string[] {
  const eigen = gelernt()[`${strecke}|${stufe}`];
  return [...new Set([...(MITGELIEFERT[strecke]?.[stufe] ?? []), ...(Array.isArray(eigen) ? eigen : [])])].filter(vorladbar);
}

/** Was jede Strecke lädt (Kart, Fahrer, Items): die Schnittmenge aller bekannten Listen. */
export function gemeinsameDateien(stufe: Ladestufe = ladestufe()): string[] {
  const strecken = Object.keys(MITGELIEFERT);
  if (strecken.length === 0) return [];
  const [erste, ...rest] = strecken.map((s) => streckenDateien(s, stufe));
  const andere = rest.map((l) => new Set(l));
  return erste!.filter((url) => andere.every((l) => l.has(url)));
}

/** Gemeinsames zuerst — das braucht das Rennen sicher, auch wenn die Strecke sich noch ändert —, dann die Strecke. */
export function vorladeliste(strecke: string | null, stufe: Ladestufe = ladestufe()): string[] {
  const gemeinsam = gemeinsameDateien(stufe);
  if (!strecke) return gemeinsam;
  return [...new Set([...gemeinsam, ...streckenDateien(strecke, stufe)])];
}

// ---------------------------------------------------------------------------
// Speicher und Mitschnitt — einmal je Seite eingerichtet
// ---------------------------------------------------------------------------

/** Schlüssel, die Cache gerade behalten darf (`file:<url>` und `image:<url>`). */
const vorrat = new Set<string>();
/**
 * Jede angemeldete Datei mit Zeitpunkt, die letzten paar Hundert. Ein Protokoll statt eines Mitschnitts, der mit
 * dem Effekt der Bühne beginnt: Die Welten in der Leinwand fangen in ihren eigenen Effekten an zu laden, und die
 * laufen VOR dem Effekt der Bühne — der Mitschnitt sah so nur die Fahrer (gemessen 08.12.2026).
 */
const protokoll: { url: string; zeit: number }[] = [];
const PROTOKOLL_MAX = 600;
let eingerichtet = false;

function einrichten(): void {
  if (eingerichtet) return;
  eingerichtet = true;
  const hinzu = Cache.add.bind(Cache);
  Cache.add = (key: string, file: unknown): void => {
    if (vorrat.has(key)) hinzu(key, file);
  };
  Cache.enabled = true;
  // Jeder Lader ohne eigenen Manager meldet hier jede Datei an — auch aus Cache (FileLoader, ImageLoader).
  const anmelden = DefaultLoadingManager.itemStart.bind(DefaultLoadingManager);
  DefaultLoadingManager.itemStart = (url: string): void => {
    if (vorladbar(url)) {
      protokoll.push({ url, zeit: performance.now() });
      if (protokoll.length > PROTOKOLL_MAX) protokoll.splice(0, protokoll.length - PROTOKOLL_MAX);
    }
    anmelden(url);
  };
}

/** Eigener Manager fürs Vorladen: Sonst nähme der Mitschnitt einer laufenden Bühne (Cup) die nächste Strecke mit auf. */
const STILL = new LoadingManager();
let ziel = '';
let schlange: string[] = [];
let unterwegs = 0;

function holeNaechste(): void {
  while (unterwegs < GLEICHZEITIG && schlange.length > 0) {
    const url = schlange.shift()!;
    // Schon da (oder unterwegs, dann bündelt der Lader beide Abrufe): nichts zu tun.
    if (Cache.get(`file:${url}`) !== undefined || Cache.get(`image:${url}`) !== undefined) continue;
    unterwegs += 1;
    const fertig = (): void => {
      unterwegs -= 1;
      holeNaechste();
    };
    if (url.toLowerCase().endsWith('.glb')) {
      // `arraybuffer` wie im GLTFLoader: Cache hält die Antwort in genau der Form, in der sie abgerufen wurde.
      new FileLoader(STILL).setResponseType('arraybuffer').load(url, fertig, undefined, fertig);
    } else {
      new ImageLoader(STILL).load(url, fertig, undefined, fertig);
    }
  }
}

/**
 * Lädt die Dateien der Strecke in den Speicher, aus dem die Bühne gleich liest.
 * `null`: Die Strecke steht noch nicht fest — dann das, was jede braucht.
 * Mehrfach mit derselben Strecke rufen schadet nicht; eine andere ersetzt die
 * vorige (Gruppenleiter wählt um, nächstes Cup-Rennen).
 */
export function kartVorladen(strecke: string | null): void {
  if (inApp || typeof window === 'undefined') return;
  einrichten();
  const stufe = ladestufe();
  const schluessel = `${strecke ?? '*'}|${stufe}`;
  if (schluessel === ziel) return;
  ziel = schluessel;
  const urls = vorladeliste(strecke, stufe);
  const neu = new Set(urls.flatMap((u) => [`file:${u}`, `image:${u}`]));
  for (const k of vorrat) {
    if (neu.has(k)) continue;
    vorrat.delete(k);
    Cache.remove(k);
  }
  for (const k of neu) vorrat.add(k);
  schlange = urls;
  holeNaechste();
}

/** Für die Prüfung im Browser (DEV): Was liegt schon im Speicher? */
export function vorratStand(): { ziel: string; da: number; offen: number; unterwegs: number } {
  let da = 0;
  for (const k of vorrat) if (Cache.get(k) !== undefined) da += 1;
  return { ziel, da, offen: schlange.length, unterwegs };
}

// Gleich beim Laden des Moduls: Die Bühne importiert es, also steht das Protokoll, bevor sie zum ersten Mal zeichnet.
if (typeof window !== 'undefined') einrichten();

/**
 * Die Bühne schneidet mit, was sie in den ersten Sekunden lädt, und legt es
 * unter Strecke und Stufe im Gerät ab. Die nächste Suche auf dieser Strecke lädt
 * dann genau das vor, auch wenn `ladeliste.json` älter ist als die Welt.
 */
export function useLademitschnitt(strecke: string): void {
  // Beim ersten Zeichnen, nicht im Effekt (siehe `protokoll`). Nur die Uhr lesen ist im Zeichnen unbedenklich.
  const [ab] = useState(() => (typeof performance === 'undefined' ? 0 : performance.now()));
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const t = window.setTimeout(() => {
      const eigen = [...new Set(protokoll.filter((p) => p.zeit >= ab).map((p) => p.url))];
      if (eigen.length === 0) return;
      // Ersetzen statt anhängen: Was die Welt nicht mehr lädt, soll auch nicht mehr vorgeladen werden.
      const alle = gelernt();
      alle[`${strecke}|${ladestufe()}`] = eigen;
      try {
        localStorage.setItem(SPEICHER, JSON.stringify(alle));
      } catch {
        /* Voller Speicher: dann eben nur die mitgelieferte Liste. */
      }
    }, MITSCHNITT_MS);
    return () => window.clearTimeout(t);
  }, [strecke, ab]);
}
