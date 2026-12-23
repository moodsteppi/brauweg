/**
 * Was über die Leitung /ws/schuhkarton geht. Der Server glaubt dem Gerät nichts außer dem Knopfdruck:
 * `leseAktion` prüft jede Aktion auf Form und Wertebereich, `rolleVon` sagt, wer sie auslösen darf.
 */
import { TISCH, klemme } from './haus.js';
import type { Aktion, AlienAktion, GeschenkArt, Rolle, Sicht, Wand, WunschArt, Zeichen } from './typen.js';
import { ALIEN, WUENSCHE } from './werte.js';

/**
 * Bei jeder Änderung hochzählen, die ein altes Gerät nicht versteht. Der Server weist eine andere
 * Version mit einer Meldung ab, statt Unsinn zu rechnen.
 */
export const PROTOKOLL = 1;
export const PFAD = '/ws/schuhkarton';
/** Raumcode: ohne 0, 1, I, L, O und U, weil Codes vorgelesen und abgetippt werden. */
export const CODE_ZEICHEN = '23456789ABCDEFGHJKMNPQRSTVWXYZ';
export const CODE_LAENGE = 6;
export const CODE_MUSTER = new RegExp(`^[${CODE_ZEICHEN}]{${CODE_LAENGE}}$`);
export const SCHLUESSEL_MUSTER = /^[a-f0-9]{48}$/;
export const NAME_LAENGE = 20;

export type Plaetze = 2 | 3 | 4;
/** Wer das Alien spielt: ein Teilnehmer (seine Kennung), ein Bot oder der Zufall. */
export type AlienWahl = 'zufall' | 'bot' | (string & {});

export type AnServer =
  | { t: 'neu'; v: number; name: string; plaetze: Plaetze }
  | { t: 'beitreten'; v: number; name: string; code: string }
  /** Wiederkommen auf den eigenen Platz. */
  | { t: 'weiter'; v: number; code: string; schluessel: string }
  | { t: 'plaetze'; plaetze: Plaetze }
  | { t: 'alien'; wer: AlienWahl }
  | { t: 'start' }
  /** Nach dem Ende zurück in die Lobby, mit denselben Leuten. */
  | { t: 'nochmal' }
  | { t: 'verlassen' }
  | { t: 'tun'; a: Aktion }
  | { t: 'ping'; z: number };

export interface LobbyPlatz { id: string; name: string; da: boolean }
export interface Lobby {
  code: string;
  ich: string;
  gastgeber: string;
  plaetze: Plaetze;
  alien: AlienWahl;
  leute: LobbyPlatz[];
  laeuft: boolean;
}

/** Warum etwas nicht geht. Den Text dazu hat das Gerät, in seiner Sprache. */
export type Fehlergrund =
  | 'version' | 'raumFehlt' | 'voll' | 'laeuftSchon' | 'platzWeg' | 'besetzt' | 'ungueltig'
  | 'geschlossen' | 'nurGastgeber' | 'zuVieleLeute';

export type AnClient =
  | { t: 'zugang'; code: string; schluessel: string; ich: string }
  | { t: 'lobby'; lobby: Lobby }
  /** Nur die Felder, die sich seit der letzten Nachricht dieser Leitung geändert haben; siehe Sichtsender. */
  | { t: 'sicht'; voll: boolean; s: Partial<Sicht> }
  | { t: 'pong'; z: number }
  /** fatal: Der Platz ist weg, das Gerät geht zurück zum Eingang und verbindet nicht neu. */
  | { t: 'fehler'; grund: Fehlergrund; fatal: boolean };

/** Schließgrund, wenn dieselbe Person auf einem anderen Gerät oder Reiter weiterspielt: nicht neu verbinden. */
export const ERSETZT = 4002;

const ZEICHEN: readonly Zeichen[] = ['hierher', 'achtung', 'leise', 'graben', 'ziehen', 'ja', 'nein', 'danke'];
const WAENDE: readonly Wand[] = ['vorn', 'links', 'rechts'];
const DINGE: ReadonlySet<string> = new Set(Object.values(WUENSCHE).flatMap((w) => w.dinge));

const zahl = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const kennung = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 1e6;
const wunsch = (v: unknown): v is WunschArt => typeof v === 'string' && Object.hasOwn(WUENSCHE, v);
const imX = (v: number): number => klemme(v, TISCH.x0, TISCH.x1);
const imZ = (v: number): number => klemme(v, TISCH.z0, TISCH.z1);

const ALIEN_ARTEN: ReadonlySet<string> = new Set<AlienAktion['art']>([
  'hand', 'blick', 'drehen', 'wand', 'regal', 'schenken', 'pruefen', 'schuetteln', 'kippen', 'becher',
]);
export const rolleVon = (aktion: Aktion): Rolle => (ALIEN_ARTEN.has(aktion.art) ? 'alien' : 'mensch');

/** Baut aus Unbekanntem eine saubere Aktion oder null. Überzählige Felder fallen dabei weg. */
export function leseAktion(roh: unknown): Aktion | null {
  if (!roh || typeof roh !== 'object' || Array.isArray(roh)) return null;
  const n = roh as Record<string, unknown>;
  switch (n.art) {
    case 'laufen': {
      if (!zahl(n.x) || !zahl(n.z)) return null;
      if (n.folge !== undefined && !(typeof n.folge === 'number' && Number.isSafeInteger(n.folge) && n.folge > 0)) return null;
      const l = Math.max(1, Math.hypot(n.x, n.z));
      const lauf = { art: 'laufen' as const, x: n.x / l, z: n.z / l };
      return n.folge === undefined ? lauf : { ...lauf, folge: n.folge as number };
    }
    case 'benutzen':
      if (n.ziel !== undefined && !kennung(n.ziel)) return null;
      return n.ziel === undefined ? { art: 'benutzen' } : { art: 'benutzen', ziel: n.ziel as number };
    case 'halten':
      if (typeof n.an !== 'boolean' || (n.ziel !== undefined && !kennung(n.ziel))) return null;
      return n.ziel === undefined ? { art: 'halten', an: n.an } : { art: 'halten', an: n.an, ziel: n.ziel as number };
    case 'zappeln': return { art: 'zappeln' };
    case 'zeichen': return ZEICHEN.includes(n.zeichen as Zeichen) ? { art: 'zeichen', zeichen: n.zeichen as Zeichen } : null;
    case 'wunsch': return wunsch(n.wunsch) ? { art: 'wunsch', wunsch: n.wunsch } : null;
    case 'hand':
      if (!zahl(n.x) || !zahl(n.y) || !zahl(n.z) || typeof n.greift !== 'boolean') return null;
      return { art: 'hand', x: imX(n.x), y: klemme(n.y, 0, ALIEN.handHoeheMax), z: imZ(n.z), greift: n.greift };
    case 'blick': return zahl(n.x) && zahl(n.z) ? { art: 'blick', x: imX(n.x), z: imZ(n.z) } : null;
    case 'drehen': return zahl(n.winkel) ? { art: 'drehen', winkel: klemme(n.winkel, -Math.PI, Math.PI) } : null;
    case 'wand': return WAENDE.includes(n.wand as Wand) && typeof n.hoch === 'boolean' ? { art: 'wand', wand: n.wand as Wand, hoch: n.hoch } : null;
    case 'regal': return typeof n.auf === 'boolean' ? { art: 'regal', auf: n.auf } : null;
    case 'schenken': return wunsch(n.wunsch) && typeof n.ding === 'string' && DINGE.has(n.ding) ? { art: 'schenken', wunsch: n.wunsch, ding: n.ding as GeschenkArt } : null;
    case 'pruefen': return kennung(n.moebel) ? { art: 'pruefen', moebel: n.moebel } : null;
    case 'schuetteln': return kennung(n.moebel) ? { art: 'schuetteln', moebel: n.moebel } : null;
    case 'kippen': return n.richtung === 1 || n.richtung === -1 ? { art: 'kippen', richtung: n.richtung } : null;
    case 'becher': return zahl(n.x) && zahl(n.z) && typeof n.unten === 'boolean' ? { art: 'becher', x: imX(n.x), z: imZ(n.z), unten: n.unten } : null;
    default: return null;
  }
}

/**
 * Schickt je Leitung nur die obersten Felder der Sicht, die sich geändert haben. Möbel, Wünsche und Sitze
 * stehen fast immer still, machen aber den größten Teil einer vollen Sicht aus. WebSocket liefert der
 * Reihe nach und lückenlos, deshalb braucht es keine Bestätigung; eine neue Leitung beginnt mit einem
 * neuen Sichtsender und damit wieder voll.
 */
export class Sichtsender {
  private readonly zuletzt = new Map<string, string>();
  nachricht(sicht: Sicht): string {
    const voll = this.zuletzt.size === 0;
    const teile: string[] = [];
    for (const [feld, wert] of Object.entries(sicht)) {
      const text = JSON.stringify(wert);
      // Ereignisse sind keine Zustände: Zweimal derselbe Vorfall sind zwei Vorfälle.
      if (this.zuletzt.get(feld) === text && !(feld === 'ereignisse' && text !== '[]')) continue;
      this.zuletzt.set(feld, text);
      teile.push(`${JSON.stringify(feld)}:${text}`);
    }
    return `{"t":"sicht","voll":${voll},"s":{${teile.join(',')}}}`;
  }
}

/** Gegenstück im Gerät. null, solange noch keine volle Sicht da war. */
export function sichtErgaenzen(alt: Sicht | null, n: { voll: boolean; s: Partial<Sicht> }): Sicht | null {
  if (n.voll) return n.s as Sicht;
  return alt ? { ...alt, ...n.s } : null;
}
