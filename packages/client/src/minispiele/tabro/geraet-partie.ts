/**
 * Tabro an einem Handy: die Partie auf dem Gerät, ohne Server.
 *
 * Regeln, Punkte und Karten rechnet das Modul (`@brauweg/game-tabro`), hier
 * steht nur, was der Server sonst tut: die Uhr, das Speichern und wer am Gerät
 * gerade tippt. Es tippt immer der, der das Handy hält — „Verbotenes Wort"
 * geht deshalb im Namen des anderen Teams hinaus.
 *
 * Alles hier ist eine reine Funktion über `Lauf`; Uhr und Speicher bedient der
 * Bildschirm (Geraet.tsx).
 */
import {
  beendeZug, darfSummen, ERKLAER_MS, erzeugePartie, korrigiere as korrigiereZug, lasseAus, menschenIm, revanche as neuGegeneinander,
  RUNDEN_MAX, sichtFuer, verarbeite, type GespielteKarte as ModulKarte, type KartenArt, type TabroPartie, type Team,
} from '@brauweg/game-tabro';

import type { TabroSicht } from './sicht';

export { RUNDEN_MAX };
export const NAME_MAX = 14;
export const LEUTE_MAX = 6;
/** Zeit je Zug zur Wahl, in Sekunden; vorgeschlagen ist die des Moduls. */
export const ZEITEN: readonly number[] = [30, 60, 90, 120];

export interface Aufbau {
  /** Leer heißt: der übliche Name (Team Blau, Team Orange) in der eingestellten Sprache. */
  readonly teams: readonly [string, string];
  /** Spielernamen je Team, freiwillig. */
  readonly leute: readonly [readonly string[], readonly string[]];
  readonly runden: number;
  readonly sekunden: number;
}

export const STANDARD_AUFBAU: Aufbau = { teams: ['', ''], leute: [[], []], runden: 3, sekunden: ERKLAER_MS / 1000 };

export interface Lauf {
  readonly aufbau: Aufbau;
  /** Name je Sitz; null, wenn ein Team ohne Namen spielt (es hat dann einen einzigen Sitz). */
  readonly namen: readonly (string | null)[];
  readonly partie: TabroPartie;
  /** Was von der Uhr übrig ist. */
  readonly restMs: number;
  /** Läuft die Uhr? Nur dann ist die Karte zu sehen. */
  readonly laeuft: boolean;
  /** Der Zugabschluss steht noch offen: Karten ansehen, Fehltipps richtigstellen. */
  readonly abschluss: boolean;
}

export function starte(aufbau: Aufbau, saat: string): Lauf {
  const je = aufbau.leute.map((l): (string | null)[] => (l.length > 0 ? [...l] : [null]));
  const namen = je.flat();
  const teams = je.flatMap((l, team) => l.map(() => team as Team));
  const partie = erzeugePartie({ saat, sitze: namen.length, runden: aufbau.runden, botSitze: [], teams });
  return { aufbau, namen, partie: legeLos(partie), restMs: 0, laeuft: false, abschluss: false };
}

/** Die Aufstellung ist am Handy schon geschehen: gleich zur ersten Übergabe. */
const legeLos = (p: TabroPartie): TabroPartie => verarbeite(p, 0, { art: 'los' });

export function los(l: Lauf): Lauf {
  if (l.partie.phase !== 'bereit' || l.abschluss) return l;
  return { ...l, partie: verarbeite(l.partie, l.partie.erklaerer!, { art: 'los' }), restMs: l.aufbau.sekunden * 1000, laeuft: true };
}

export function tippe(l: Lauf, art: KartenArt): Lauf {
  const p = l.partie;
  if (p.phase !== 'erklaeren' || !l.laeuft) return l;
  const sitz = art === 'verboten' ? p.teams.findIndex((_, s) => darfSummen(p, s)) : p.erklaerer!;
  return { ...l, partie: verarbeite(p, sitz, { art, karte: p.karteNr }) };
}

/** Uhr weiterstellen; bei null ist der Zug vorbei. */
export function stelleUhr(l: Lauf, restMs: number): Lauf {
  if (l.partie.phase !== 'erklaeren' || !l.laeuft) return l;
  if (restMs > 0) return { ...l, restMs };
  return { ...l, partie: beendeZug(l.partie), restMs: 0, laeuft: false, abschluss: true };
}

export const halteAn = (l: Lauf, restMs = l.restMs): Lauf => (l.laeuft ? { ...l, laeuft: false, restMs: Math.max(1, restMs) } : l);
export const machWeiter = (l: Lauf): Lauf => (l.partie.phase === 'erklaeren' ? { ...l, laeuft: true } : l);

export const korrigiere = (l: Lauf, stelle: number, art: ModulKarte['art']): Lauf =>
  (l.abschluss ? { ...l, partie: korrigiereZug(l.partie, stelle, art) } : l);
export const schliesseAb = (l: Lauf): Lauf => ({ ...l, abschluss: false });

/** Kann jemand anders aus dem Team übernehmen? Der Letzte darf nicht abgeben, sonst fiele der Zug des Teams aus. */
export const kannAbgeben = (l: Lauf): boolean =>
  l.partie.phase === 'bereit' && menschenIm(l.partie, l.partie.amTeam).length - l.partie.ausgelassen.length > 1;
export const gibAb = (l: Lauf): Lauf => (kannAbgeben(l) ? { ...l, partie: lasseAus(l.partie) } : l);

export const revanche = (l: Lauf, saat: string): Lauf =>
  ({ ...l, partie: legeLos(neuGegeneinander(l.partie, saat)), restMs: 0, laeuft: false, abschluss: false });

/** Was am Handy zu sehen ist: die Sicht dessen, der erklärt. Ohne laufende Uhr nie mit Karte. */
export function sichtAmGeraet(l: Lauf): TabroSicht {
  const sicht = sichtFuer(l.partie, l.partie.erklaerer) as unknown as TabroSicht;
  return l.laeuft ? sicht : { ...sicht, karte: null };
}

// ---------------------------------------------------------------------------
// Auf dem Gerät behalten
// ---------------------------------------------------------------------------

const SPEICHER = 'brauweg.tabro.geraet';
/** Hochzählen, wenn sich `Lauf` oder `TabroPartie` ändert: Eine Partie von vor dem Update ist dann weg, statt den Schirm zu werfen. */
const FASSUNG = 1;

export interface Gemerkt { readonly aufbau: Aufbau; readonly lauf: Lauf | null }

export function merke(stand: Gemerkt): void {
  try { localStorage.setItem(SPEICHER, JSON.stringify({ fassung: FASSUNG, ...stand })); } catch { /* Voller oder gesperrter Speicher: Es wird trotzdem gespielt. */ }
}

/** Immer angehalten: Wer neu lädt, soll weder Zeit verlieren noch die Karte offen vorfinden. */
export function gemerkt(): Gemerkt {
  try {
    const roh = JSON.parse(localStorage.getItem(SPEICHER) ?? 'null') as ({ fassung: number } & Gemerkt) | null;
    if (roh?.fassung !== FASSUNG) return { aufbau: STANDARD_AUFBAU, lauf: null };
    if (roh.lauf) sichtAmGeraet(roh.lauf); // wirft bei einem kaputten Stand
    return { aufbau: roh.aufbau, lauf: roh.lauf && halteAn(roh.lauf) };
  } catch {
    return { aufbau: STANDARD_AUFBAU, lauf: null };
  }
}
