// Nachrichten zwischen Client und Server im Battle Royale (JSON über /ws/royale).
// Spieler, Eingaben und Dinge haben dieselbe Form wie im Raid, damit der Raid-Client sie unverändert zeichnet.
import type { Eingabe, SpielerZeile, Steckbrief } from '@brauweg/raid-kern/protokoll';
import type { DingZeile } from '@brauweg/raid-kern/kampf';
import type { AblaufInfo } from './ablauf.js';
import type { BrInventarSicht } from './inventar.js';

export type AnServer =
  /** gruppe: wer denselben Link öffnet, spielt in derselben Runde (jeder für sich) */
  | { t: 'hallo'; name: string; skin: string; gruppe?: string }
  | { t: 'ein'; e: Eingabe[] }
  /** im Warteraum: nicht auf Freunde warten, sofort los */
  | { t: 'los' }
  /** nach dem eigenen Ausscheiden: gleich die nächste Runde (wenn kein Mensch mehr lebt) */
  | { t: 'nochmal' };

/** Platzierung am Ende: id, Platz, Erledigte */
export type Wertung = [number, number, number][];

export interface RundenStart {
  id: number; spieler: Steckbrief[]; dinge: DingZeile[]; ablauf: AblaufInfo;
  /** Mülleimer (Index in welt/muelleimer.json), die schon durchsucht sind */
  eimer: number[];
}

export type AnClient =
  /** Warteraum: Start in `rest` s (−1: eine Runde läuft noch, man ist in der nächsten dabei), diese Menschen sind schon da */
  | { t: 'warten'; rest: number; menschen: string[] }
  | ({ t: 'start' } & RundenStart)
  | { t: 'dazu'; s: Steckbrief }
  | { t: 'weg'; id: number }
  /** zeit: Rundenzeit in s; flug: wer noch im Flugzeug sitzt; lebend: wie viele noch im Spiel sind */
  | { t: 'stand'; tick: number; ack: number; zeit: number; s: SpielerZeile[]; flug: number[]; lebend: number; ereignisse?: unknown[]; inv?: BrInventarSicht };
