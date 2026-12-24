/**
 * Was über die Leitung /ws/schuhkarton geht. Der Server glaubt dem Gerät nichts außer dem Knopfdruck: `leseAktion` prüft jede
 * Aktion auf Form und Wertebereich, `rolleVon` sagt, wer sie auslösen darf.
 *
 * Raum, Lobby und Sichtsender sind dieselben wie im alten Spiel und stehen hier noch einmal, statt sie von dort zu holen: Der
 * Server tauscht beim Umschalten nur den Import, und danach lässt sich das alte Spiel löschen, ohne dass hier etwas fehlt.
 */
import { INNEN, RAND, TISCH, klemme } from './arena.js';
import type { Aktion, AlienAktion, BauOrt, BauwerkArt, Rolle, Sicht, SpielZug, TeilArt, Zeichen } from './typen.js';
import { BAUWERKE, SPIEL, TEILE } from './werte.js';

/**
 * Bei jeder Änderung hochzählen, die ein altes Gerät nicht versteht. Der Server weist eine andere Version mit einer Meldung
 * ab, statt Unsinn zu rechnen. 1 war das Spiel mit Tag und Nacht.
 */
export const PROTOKOLL = 2;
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

const ZEICHEN: readonly Zeichen[] = ['hierher', 'achtung', 'hilfe', 'bauen', 'teil', 'ja', 'nein', 'danke'];

const zahl = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
/** Auf Millimeter: So steht der Ort in der Welt genau wie in der Sicht. `|| 0` macht aus -0 eine 0. */
const mm = (v: number, a: number, b: number): number => klemme(Math.round(v * 1000) / 1000, a, b) || 0;

const ALIEN_ARTEN: ReadonlySet<string> = new Set<AlienAktion['art']>(['hand', 'klopfen', 'schuetteln', 'spiel']);
export const rolleVon = (aktion: Aktion): Rolle => (ALIEN_ARTEN.has(aktion.art) ? 'alien' : 'mensch');

function leseOrt(roh: unknown): BauOrt | null {
  if (!roh || typeof roh !== 'object' || Array.isArray(roh)) return null;
  const { x, y, z, viertel, hoehe } = roh as Record<string, unknown>;
  if (!zahl(x) || !zahl(y) || !zahl(z) || !zahl(hoehe)) return null;
  if (viertel !== 0 && viertel !== 1 && viertel !== 2 && viertel !== 3) return null;
  // Ob es dort passt, entscheidet passt() in arena.ts; hier geht es nur um brauchbare Zahlen.
  return { x: mm(x, INNEN.x0, INNEN.x1), y: mm(y, 0, RAND.y), z: mm(z, INNEN.z0, INNEN.z1), viertel, hoehe: mm(hoehe, 0, RAND.y) };
}

const stelle = (v: unknown, anzahl: number): v is number => zahl(v) && Number.isInteger(v) && v >= 0 && v < anzahl;

/** Nur Form und Wertebereich; ob der Zug stimmt, entscheidet das Spiel (spiele/). */
function leseZug(roh: unknown): SpielZug | null {
  if (!roh || typeof roh !== 'object' || Array.isArray(roh)) return null;
  const z = roh as Record<string, unknown>;
  switch (z.spiel) {
    case 'kessel': return typeof z.haelt === 'boolean' ? { spiel: 'kessel', haelt: z.haelt } : null;
    case 'fliege': return zahl(z.x) && zahl(z.y) && z.x >= 0 && z.x <= 1 && z.y >= 0 && z.y <= 1 ? { spiel: 'fliege', x: z.x, y: z.y } : null;
    case 'suppe': return zahl(z.winkel) && Math.abs(z.winkel) <= Math.PI ? { spiel: 'suppe', winkel: z.winkel } : null;
    case 'kabel': return stelle(z.kabel, SPIEL.kabel.farben.length) && stelle(z.stecker, SPIEL.kabel.farben.length) ? { spiel: 'kabel', kabel: z.kabel, stecker: z.stecker } : null;
    case 'socken': return stelle(z.a, SPIEL.socken.anzahl) && stelle(z.b, SPIEL.socken.anzahl) && z.a !== z.b ? { spiel: 'socken', a: z.a, b: z.b } : null;
    default: return null;
  }
}

/** Baut aus Unbekanntem eine saubere Aktion oder null. Überzählige Felder fallen dabei weg. */
export function leseAktion(roh: unknown): Aktion | null {
  if (!roh || typeof roh !== 'object' || Array.isArray(roh)) return null;
  const n = roh as Record<string, unknown>;
  switch (n.art) {
    case 'laufen': {
      if (!zahl(n.x) || !zahl(n.z) || typeof n.springen !== 'boolean') return null;
      if (n.folge !== undefined && !(typeof n.folge === 'number' && Number.isSafeInteger(n.folge) && n.folge > 0)) return null;
      const l = Math.max(1, Math.hypot(n.x, n.z));
      // Riesige Zahlen ergeben eine unendliche Länge und damit 0, nie NaN.
      const lauf = { art: 'laufen' as const, x: n.x / l || 0, z: n.z / l || 0, springen: n.springen };
      return n.folge === undefined ? lauf : { ...lauf, folge: n.folge as number };
    }
    case 'tun': return typeof n.an === 'boolean' ? { art: 'tun', an: n.an } : null;
    case 'bauen': {
      const ort = leseOrt(n.ort);
      return ort && BAUWERKE.includes(n.bauwerk as BauwerkArt) ? { art: 'bauen', bauwerk: n.bauwerk as BauwerkArt, ort } : null;
    }
    case 'kaufen': return TEILE.includes(n.teil as TeilArt) ? { art: 'kaufen', teil: n.teil as TeilArt } : null;
    case 'zappeln': return { art: 'zappeln' };
    case 'zeichen': return ZEICHEN.includes(n.zeichen as Zeichen) ? { art: 'zeichen', zeichen: n.zeichen as Zeichen } : null;
    case 'hand':
      if (!zahl(n.x) || !zahl(n.z) || typeof n.greift !== 'boolean') return null;
      return { art: 'hand', x: klemme(n.x, TISCH.x0, TISCH.x1), z: klemme(n.z, TISCH.z0, TISCH.z1), greift: n.greift };
    case 'klopfen': return { art: 'klopfen' };
    case 'schuetteln': return { art: 'schuetteln' };
    case 'spiel': {
      const zug = leseZug(n.zug);
      return zug && typeof n.nr === 'number' && Number.isSafeInteger(n.nr) && n.nr > 0 ? { art: 'spiel', nr: n.nr, zug } : null;
    }
    default: return null;
  }
}

/**
 * Schickt je Leitung nur die obersten Felder der Sicht, die sich geändert haben. Bauwerke, Gläser und Sitze
 * stehen fast immer still, machen aber einen großen Teil einer vollen Sicht aus. WebSocket liefert der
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
