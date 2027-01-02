/**
 * Was man von jedem Vorfall der Fangjagd spürt, so wie klang/zuordnung.ts sagt, was man hört. Die Tafel ist vollständig: Kommt im Kern ein
 * Ereignis dazu, bricht hier die Typprüfung, bis jemand entschieden hat. Still bleiben darf eines nur mit Grund.
 *
 * Eigenes ist stark, Fremdes höchstens ein Tick. Wie weit etwas weg ist, zählt nur bei dem, was dieses Gerät ohnehin zeigt oder hören lässt:
 * Die Ereignisse sind schon gefiltert (EREIGNIS_FUER im Kern), und hier kommt nichts hinzu. Wo das Alien nur erfahren darf, DASS etwas war
 * (`laerm`, `scheppern`), ist es immer dasselbe Muster.
 */
import type { EreignisInhalt, MenschId, Punkt3, Rolle } from '@brauweg/schuhkarton-kern/jagd/typen';

import { ausDerFerne } from '../kamera';
import type { Glasklang } from '../modelle/glaslage';
import { FLUEGE, TAKTE, type Taktart } from '../modelle/planet/verlauf';
import type { Filmklang } from '../modelle/sabotage/ablauf';
import type { Gefuehl, Puls, Rang } from './motor';

export type Ereignisart = EreignisInhalt['art'];
export interface Umstand {
  rolle: Rolle;
  /** Die eigene Figur; null beim Alien und bei allen, die nur noch zuschauen. */
  ich: MenschId | null;
  /** Wie weit weg (m) das ist: von der eigenen Figur, beim Zuschauen von der Kamera. */
  weit(ort: Punkt3): number;
}
export interface Stumm { stumm: string }
export type Antwort = Gefuehl | Stumm;
type Tafel = { readonly [A in Ereignisart]: Antwort | ((e: Extract<EreignisInhalt, { art: A }>, u: Umstand) => Antwort) };

/** Kürzer als `{ ms, kraft, pause }`, damit man die Muster untereinander lesen kann. */
export const dumpf = (ms: number, kraft: number, pause = 0): Puls => ({ ms, kraft, pause });
export const fein = (ms: number, kraft: number, pause = 0): Puls => ({ ms, kraft, pause, fein: true });
const g = (rang: Rang, ...pulse: Puls[]): Gefuehl => ({ rang, pulse });

const FREMD: Stumm = { stumm: 'Das ist einem anderen passiert.' };
const WEIT: Stumm = { stumm: 'Zu weit weg, um es zu spüren.' };
const KNOPF: Stumm = { stumm: 'Das hat schon der eigene Knopf gemeldet, sofort und nicht erst nach dem Server.' };
/** Ab hier ist es zu schwach, um noch eines zu sein. */
const MERKLICH = 0.12;
/** Je näher, desto stärker; ab `weit` Metern nichts. */
const nah = (weg: number, von: number, bis: number, bau: (k: number) => Gefuehl): Antwort => { const k = ausDerFerne(weg, von, bis); return k < MERKLICH ? WEIT : bau(k); };
/** Ab so tief (m) spürt man die Beine, und ab `voll` geht es nicht härter. */
const FALL = { ab: 1.2, voll: 3.5 } as const;
/** So schnell (m/s) schlägt auf, wer umgeworfen oder geschleudert wurde: ab `sanft` spürt man mehr als den Sturz, ab `hart` nicht noch mehr. */
const WUCHT = { sanft: 5, hart: 18 } as const;

const RITT: Record<Extract<EreignisInhalt, { art: 'ritt' }>['was'], Antwort> = {
  auf: g(2, fein(25, 0.4, 60), dumpf(45, 0.6, 40), fein(25, 0.5)), ab: g(1, fein(20, 0.4)), wirft: g(3, dumpf(110, 1, 40), fein(50, 0.6)),
  springt: g(1, fein(20, 0.4)), wand: g(1, fein(14, 0.45, 25), fein(14, 0.45, 25), fein(14, 0.35)), kante: g(1, dumpf(25, 0.3)), segelt: g(2, dumpf(35, 0.45, 40), fein(30, 0.3)), landet: g(1, dumpf(35, 0.4)),
};

export const ZUORDNUNG: Tafel = {
  // -------------------------------------------------------- Die Hand
  griffAnlauf: (e, u) => (u.rolle === 'alien' ? KNOPF : nah(u.weit(e), 1.5, 6, (k) => g(2, dumpf(45, 0.3 + 0.4 * k)))),
  fehlgriff: (e, u) => (u.rolle === 'alien' ? g(2, dumpf(35, 0.45, 50), dumpf(25, 0.35)) : nah(u.weit(e), 1, 6, (k) => g(2, dumpf(50, 0.3 + 0.5 * k)))),
  gegriffen: (e, u) => (u.rolle === 'alien' ? g(3, dumpf(80, 0.85)) : e.mensch === u.ich ? g(3, dumpf(140, 1, 50), dumpf(90, 0.8)) : FREMD),
  entwischt: (e, u) => (u.rolle === 'alien' ? g(3, dumpf(60, 0.7, 40), dumpf(35, 0.4)) : e.mensch === u.ich ? g(3, dumpf(45, 0.7, 40), fein(35, 0.5)) : FREMD),
  imKarton: (e, u) => (e.mensch === u.ich ? g(3, dumpf(110, 0.95, 60), dumpf(50, 0.6)) : u.rolle === 'alien' ? g(2, dumpf(50, 0.6)) : FREMD),
  behalten: (e, u) => (e.mensch === u.ich ? g(3, dumpf(180, 1, 90), dumpf(180, 0.9)) : FREMD),
  geschleudert: (e, u) => (u.rolle === 'alien' ? g(3, dumpf(65, 0.75)) : e.mensch === u.ich ? g(3, dumpf(90, 0.9, 40), fein(40, 0.5)) : FREMD),
  geworfen: (e, u) => (e.mensch === u.ich ? g(3, dumpf(130, 1, 40), dumpf(60, 0.6)) : FREMD),

  // -------------------------------------------------------- Die Faust und was dabei fliegt
  schlagAnlauf: (e, u) => (u.rolle === 'alien' ? KNOPF : nah(u.weit(e), 3, 14, (k) => g(2, dumpf(40, 0.25 + 0.4 * k)))),
  schlag: (e, u) => (u.rolle === 'alien' ? g(3, dumpf(110, 0.95, 30), dumpf(50, 0.5)) : nah(u.weit(e), 3, 26, (k) => g(k > 0.5 ? 3 : 2, dumpf(50 + 130 * k, 0.3 + 0.7 * k, 30), dumpf(30 + 40 * k, 0.2 + 0.4 * k)))),
  dingHoch: (e, u) => (u.rolle === 'alien' ? g(1, dumpf(35, 0.45)) : nah(u.weit(e), 1, 8, (k) => g(1, dumpf(30, 0.4 * k)))),
  dingHin: (e, u) => (u.rolle === 'alien' ? g(2, dumpf(45, 0.5)) : nah(u.weit(e), 1, 12, (k) => g(2, dumpf(30 + 40 * k, 0.2 + 0.5 * k)))),
  dingWeg: (e, u) => (u.rolle === 'alien' ? { stumm: 'Die Bewegung der Hand war schon zu spüren.' } : nah(u.weit(e), 1, 8, (k) => g(1, dumpf(30, 0.5 * k)))),

  // -------------------------------------------------------- Der Flitzer
  einsteigen: (e, u) => (e.mensch === u.ich ? g(2, dumpf(30, 0.5, 40), fein(30, 0.5)) : FREMD),
  aussteigen: (e, u) => (e.mensch === u.ich ? g(1, fein(20, 0.4)) : FREMD),
  // Auf der Kreatur: Aufspringen, Griff in die Wand und Aufkommen spürt man, das Laufen selbst nicht.
  ritt: (e, u) => (e.mensch !== u.ich ? (u.rolle === 'alien' && e.was === 'wirft' ? g(2, dumpf(50, 0.6)) : FREMD) : RITT[e.was]),
  rumms: (e, u) => { const k = Math.min(1, e.wucht / 8); return e.mensch === u.ich ? g(3, dumpf(40 + 70 * k, 0.4 + 0.6 * k, 30), dumpf(35, 0.5 * k)) : nah(u.weit(e), 2, 9, (n) => g(1, dumpf(30, 0.5 * k * n))); },
  flitzerHoch: (e, u) => (e.mensch !== null ? { stumm: 'Dass sie jemanden hat, war schon zu spüren.' } : u.rolle === 'alien' ? g(1, dumpf(35, 0.45)) : nah(u.weit(e), 1, 8, (k) => g(1, dumpf(30, 0.4 * k)))),
  flitzerWurf: (e, u) => (e.mensch !== null ? { stumm: 'Wer darin sitzt, wird mit geschleudert, und das war schon zu spüren.' } : u.rolle === 'alien' ? g(3, dumpf(65, 0.75)) : FREMD),
  flitzerKracht: (e, u) => (e.mensch === u.ich ? g(3, dumpf(130, 1, 40), dumpf(60, 0.6)) : u.rolle === 'alien' ? g(2, dumpf(60, 0.6)) : nah(u.weit(e), 2, 12, (k) => g(2, dumpf(30 + 40 * k, 0.2 + 0.5 * k)))),
  flitzerHeim: { stumm: 'Es steht einfach wieder da, und niemand hat es angefasst.' },

  // -------------------------------------------------------- Das Dach der Garage
  dach: (e, u) => (u.rolle === 'alien' ? (e.mensch === null ? g(1, dumpf(30, 0.4)) : { stumm: 'Davon merkt das Alien nichts.' }) : e.mensch === u.ich ? g(2, dumpf(40, 0.5, 30), fein(25, 0.4)) : FREMD),

  // -------------------------------------------------------- Die Pflanze und die Post
  gegossen: (e, u) => (e.mensch === u.ich ? g(2, fein(30, 0.5, 40), dumpf(60, 0.6)) : FREMD),
  blaetter: (e, u) => (u.rolle === 'alien' ? g(1, fein(25, 0.45, 30), fein(25, 0.35)) : nah(u.weit(e), 1, 8, (k) => g(2, fein(30, 0.3 + 0.4 * k, 30), fein(30, 0.4 * k)))),
  post: (e, u) => (u.rolle === 'alien' ? { stumm: 'Der `laerm` dazu kommt im selben Augenblick.' } : nah(u.weit(e), 1, 10, (k) => g(1, fein(20, 0.25 + 0.3 * k, 40), fein(20, 0.2 + 0.3 * k)))),
  postfund: { stumm: 'Eben hat schon die Klappe geklappert.' },

  // -------------------------------------------------------- Der eigene Weg
  sprung: KNOPF,
  landung: (e, u) => {
    if (e.wucht !== undefined) {
      const k = Math.max(0, Math.min(1, (e.wucht - WUCHT.sanft) / (WUCHT.hart - WUCHT.sanft)));
      return e.mensch === u.ich ? g(3, dumpf(60 + 90 * k, 0.5 + 0.5 * k, 30), dumpf(30 + 40 * k, 0.3 + 0.4 * k))
        : u.rolle === 'alien' ? g(2, dumpf(35 + 45 * k, 0.3 + 0.5 * k)) : nah(u.weit(e), 2, 12, (n) => g(2, dumpf(30 + 50 * k * n, 0.15 + 0.55 * k * n)));
    }
    if (e.mensch !== u.ich) return FREMD;
    const k = Math.min(1, (e.hoehe - FALL.ab) / (FALL.voll - FALL.ab));
    return k <= 0 ? { stumm: 'Ein gewöhnlicher Hüpfer ist kein Aufprall.' } : g(2, dumpf(30 + 80 * k, 0.35 + 0.6 * k));
  },
  // Im Wasser: Der Bauchplatscher sitzt, ein verpatzter Zug auch.
  platsch: (e, u) => (e.mensch !== u.ich ? FREMD : e.laut ? g(2, dumpf(70, 0.75, 40), fein(30, 0.4)) : g(1, dumpf(30, 0.35))),
  // Das Blatt: Es gibt weich nach, wirft einen mit jedem Treffer kräftiger, und daneben klatscht es.
  blatt: (e, u) => (e.mensch !== u.ich ? FREMD : e.was === 'landet' ? g(1, dumpf(30, 0.35)) : e.was === 'schnellt' ? g(2, fein(20, 0.4, 30), dumpf(45, Math.min(0.9, 0.5 + 0.08 * e.folge))) : e.was === 'hopst' ? g(1, fein(20, 0.35)) : g(2, dumpf(60, 0.6, 30), fein(25, 0.4))),
  // Im großen Aquarium: Die Haut drückt weich und ploppt dann, der Fisch zieht an, die Qualle kribbelt durch und durch, und die Faust auf der Scheibe schiebt alle vor sich her.
  wasserhaut: (e, u) => (e.mensch !== u.ich ? FREMD : e.hinein ? g(2, dumpf(60, 0.4, 50), fein(20, 0.5)) : g(1, fein(20, 0.45, 30), fein(14, 0.3))),
  fisch: (e, u) => (e.mensch !== u.ich ? FREMD : e.was === 'auf' ? g(2, fein(20, 0.5, 30), dumpf(60, 0.55)) : e.was === 'ab' ? g(1, fein(20, 0.4)) : { stumm: 'Was ihn wegriss, war schon zu spüren.' }),
  stromschlag: (e, u) => (e.mensch === u.ich ? g(3, fein(30, 0.9, 18), fein(30, 0.9, 18), fein(30, 0.9, 18), fein(30, 0.8, 18), dumpf(70, 0.7)) : u.rolle === 'alien' ? { stumm: 'Der `laerm` dazu kommt im selben Augenblick.' } : FREMD),
  druckwelle: (e, u) => (u.rolle === 'alien' ? { stumm: 'Den Schlag hat schon die Faust gemeldet.' } : nah(u.weit(e), 2, 16, (k) => g(k > 0.5 ? 3 : 2, dumpf(60 + 110 * k, 0.3 + 0.6 * k, 20), dumpf(90 * k + 20, 0.3 * k)))),
  // Am Faden kribbelt es durch den ganzen Körper.
  netz: (e, u) => (e.mensch !== u.ich ? FREMD : e.was === 'huscht' ? g(2, fein(18, 0.4, 30), dumpf(40, Math.min(0.85, 0.45 + 0.08 * e.folge))) : g(3, fein(30, 0.9, 18), fein(30, 0.9, 18), fein(30, 0.8, 18), dumpf(e.was === 'zurueck' ? 90 : 50, 0.8))),
  schlupf: (e, u) => (e.mensch === u.ich ? g(1, fein(18, 0.3)) : FREMD),
  durchgang: (e, u) => (e.mensch === u.ich ? g(1, fein(25, 0.4)) : FREMD),
  zugeklebt: (e, u) => nah(u.weit(e), 1, 9, (k) => g(1, fein(30, 0.2 + 0.3 * k))),
  bekleckst: (e, u) => (e.mensch === u.ich ? g(1, dumpf(25, 0.35)) : FREMD),
  krach: (e, u) => (e.mensch === u.ich ? g(2, fein(30, 0.7, 30), fein(30, 0.7)) : u.rolle === 'alien' ? { stumm: 'Der `laerm` dazu kommt im selben Augenblick.' } : FREMD),

  // -------------------------------------------------------- Horchen
  horchen: (e, u) => (u.rolle === 'alien' ? KNOPF : nah(u.weit(e), 4, 26, (k) => g(1, dumpf(35, 0.2 + 0.35 * k)))),
  echo: (e, u) => (e.mensch === u.ich ? g(3, dumpf(60, 0.75, 40), dumpf(60, 0.75)) : u.rolle === 'alien' ? g(2, fein(45, 0.7)) : FREMD),
  aufgestemmt: (e, u) => (e.mensch === u.ich ? g(3, dumpf(110, 1, 30), dumpf(50, 0.6)) : u.rolle === 'alien' ? g(3, dumpf(70, 0.8, 40), fein(40, 0.7)) : nah(u.weit(e), 2, 18, (k) => g(2, dumpf(30 + 60 * k, 0.2 + 0.6 * k)))),
  laerm: g(2, fein(30, 0.5)),
  scheppern: g(1, fein(20, 0.4, 40), fein(20, 0.4)),

  // -------------------------------------------------------- Das Terrarium und die Kreatur
  terrariumLaerm: (e, u) => (e.mensch === u.ich ? { stumm: 'Den Patzer hat die Fläche schon gemeldet (Patzer.tsx).' } : u.rolle === 'alien' ? { stumm: 'Der `laerm` dazu kommt im selben Augenblick.' } : FREMD),
  befreit: (e, u) => (e.mensch === u.ich ? g(3, fein(30, 0.6, 50), fein(30, 0.6, 50), dumpf(60, 0.7)) : FREMD),
  kreaturLos: (_e, u) => (u.rolle === 'alien' ? g(3, dumpf(60, 0.75, 60), dumpf(60, 0.75)) : g(2, fein(25, 0.5, 40), fein(25, 0.5))),
  // Ihre Füßchen: Das Alien soll sie auch ohne Ton merken.
  kreaturLaut: (e, u) => (u.rolle === 'alien' ? g(1, ...(e.flitzt ? [fein(18, 0.6, 25), fein(18, 0.6, 25), fein(18, 0.6)] : [fein(16, 0.4, 45), fein(16, 0.4)])) : nah(u.weit(e), 1, 7, (k) => g(1, fein(14, 0.4 * k, 40), fein(14, 0.4 * k)))),
  kreaturGefangen: (_e, u) => (u.rolle === 'alien' ? g(3, dumpf(80, 0.85)) : g(1, fein(30, 0.45))),
  kreaturDaheim: { stumm: 'Dass sie gefangen ist, war schon zu spüren.' },

  // -------------------------------------------------------- Schlösser, Schlüssel, Ausgänge
  knackZug: { stumm: 'Die Karte meldet jeden Zug sofort (Knackspiel.tsx, Patzer.tsx).' },
  riegel: (e, u) => (e.mensch === u.ich ? g(2, fein(30, 0.6, 45), dumpf(35, 0.6)) : FREMD),
  schluessel: (e, u) => (e.fehlen === 0 && u.rolle === 'mensch' ? g(3, dumpf(45, 0.7, 45), dumpf(45, 0.7, 45), dumpf(90, 0.9))
    : e.mensch === u.ich ? g(3, dumpf(40, 0.7, 45), dumpf(70, 0.85)) : u.rolle === 'mensch' ? g(1, fein(25, 0.4)) : FREMD),
  angesetzt: (e, u) => (e.mensch === u.ich ? g(2, dumpf(50, 0.8, 40), fein(30, 0.5)) : FREMD),
  ausgangOffen: (_e, u) => (u.rolle === 'mensch' ? g(3, dumpf(50, 0.7, 50), dumpf(50, 0.7, 50), dumpf(110, 0.95)) : g(3, dumpf(60, 0.7, 60), dumpf(60, 0.7))),
  stadt: (e, u) => (e.was === 'laeutet' ? nah(u.weit(e), 4, 30, (k) => g(2, fein(40, 0.3 + 0.4 * k, 40), fein(40, 0.3 + 0.3 * k))) : e.mensch !== u.ich ? FREMD : e.was === 'warnt' ? g(1, dumpf(25, 0.35)) : g(1, fein(25, 0.5, 30), fein(30, 0.6))),
  waffeDa: (_e, u) => (u.rolle === 'alien' ? g(2, fein(25, 0.5, 60), fein(25, 0.5)) : FREMD),
  waffeHoch: (e, u) => (u.rolle === 'alien' ? g(2, dumpf(50, 0.6)) : nah(u.weit(e), 1, 8, (k) => g(1, dumpf(30, 0.4 * k)))),
  waffeHin: (e, u) => (u.rolle === 'alien' ? g(2, dumpf(45, 0.5)) : nah(u.weit(e), 1, 12, (k) => g(2, dumpf(30 + 40 * k, 0.2 + 0.5 * k)))),
  zumachen: (e, u) => (u.rolle === 'alien' ? KNOPF : nah(u.weit(e), 3, 22, (k) => g(2, fein(40, 0.3 + 0.4 * k, 60), fein(40, 0.3 + 0.4 * k)))),
  ausgangZu: (_e, u) => (u.rolle === 'alien' ? g(3, dumpf(110, 0.95, 50), dumpf(50, 0.7)) : g(3, dumpf(110, 0.95, 50), dumpf(50, 0.6))),
  entdeckt: (e, u) => (e.mensch === u.ich ? (e.moeglich ? g(1, fein(25, 0.45)) : g(1, dumpf(25, 0.3))) : FREMD),
  werkzeugGesehen: (e, u) => (e.mensch === u.ich ? g(1, fein(18, 0.35)) : FREMD),
  werkzeug: (e, u) => (e.mensch === u.ich ? g(2, fein(30, 0.6, 40), dumpf(45, 0.7)) : FREMD),
  ausbruch: (e, u) => (e.mensch === u.ich ? g(3, dumpf(50, 0.7, 50), dumpf(80, 0.85)) : u.rolle === 'alien' ? g(3, dumpf(80, 0.85, 60), dumpf(80, 0.85)) : g(1, fein(30, 0.45))),
  raschelt: (e, u) => (e.mensch === u.ich ? g(1, fein(25, 0.4)) : FREMD),
  entkommen: (e, u) => (e.mensch === u.ich ? g(3, dumpf(60, 0.7, 60), dumpf(60, 0.8, 60), dumpf(150, 1)) : u.rolle === 'alien' ? g(3, dumpf(90, 0.8)) : g(1, fein(30, 0.45))),

  // -------------------------------------------------------- Der Weg durch die Luft
  haken: (e, u) => (e.mensch === u.ich ? g(3, dumpf(90, 0.95, 260), e.trifft ? fein(45, 0.8) : dumpf(35, 0.4)) : FREMD),
  seilkrach: (e, u) => (e.mensch === u.ich ? g(3, dumpf(110, 1, 40), dumpf(70, 0.7)) : u.rolle === 'alien' ? g(3, dumpf(60, 0.7)) : FREMD),
  abflug: (e, u) => (e.mensch === u.ich ? g(3, fein(40, 0.6, 30), dumpf(60, 0.7)) : u.rolle === 'alien' ? g(3, dumpf(80, 0.85, 60), dumpf(80, 0.85)) : g(1, fein(30, 0.45))),
  absturz: (e, u) => (e.mensch === u.ich ? g(3, dumpf(150, 1, 50), dumpf(60, 0.6)) : FREMD),
  gelandet: (e, u) => (e.mensch === u.ich ? g(2, dumpf(50, 0.6)) : FREMD),
  // Es stottert, dann hebt es ab. Den Aufprall spürt das ganze Haus.
  fehlstart: (e, u) => nah(u.weit(e), 4, 40, (k) => g(3, dumpf(40, 0.3 + 0.4 * k, 90), dumpf(40, 0.3 + 0.4 * k, 120), dumpf(160, 0.4 + 0.5 * k))),
  loch: (e, u) => nah(u.weit(e), 6, 60, (k) => g(3, dumpf(120 + 80 * k, 0.5 + 0.5 * k, 40), dumpf(70, 0.3 + 0.4 * k))),
  geplatzt: (e, u) => nah(u.weit(e), 6, 40, (k) => g(2, dumpf(60, 0.3 + 0.4 * k, 40), fein(30, 0.3 + 0.3 * k))),
  knarrt: (e, u) => nah(u.weit(e), 1, 5, (k) => g(2, dumpf(40, 0.4 * k, 50), dumpf(40, 0.5 * k))),
  kippt: (e, u) => nah(u.weit(e), 1, 5, (k) => g(3, dumpf(80, 0.8 * k))),

  // -------------------------------------------------------- Sabotage und Reparatur
  streich: (e, u) => (e.mensch === u.ich ? g(2, dumpf(40, 0.7)) : FREMD),
  panne: (_e, u) => (u.rolle === 'alien' ? g(3, dumpf(70, 0.85, 60), dumpf(70, 0.85)) : g(2, dumpf(50, 0.75, 50), dumpf(40, 0.6))),
  behoben: (_e, u) => (u.rolle === 'alien' ? { stumm: 'Sein Minispiel hat im selben Augenblick schon gejubelt.' } : g(1, fein(25, 0.35))),
  alienGeht: (_e, u) => (u.rolle === 'alien' ? { stumm: 'Es ist gerade selbst losgegangen.' } : g(1, fein(25, 0.4))),
  alienKommt: (_e, u) => (u.rolle === 'alien' ? { stumm: 'Es weiß, dass es zurückkommt.' } : g(2, dumpf(40, 0.55, 50), dumpf(40, 0.55))),
  alienDa: (_e, u) => (u.rolle === 'alien' ? g(1, dumpf(30, 0.4)) : g(2, dumpf(70, 0.75))),
  spielZug: { stumm: 'Die Karte meldet jeden Zug sofort (Minispiel.tsx, Patzer.tsx).' },
  spielFertig: { stumm: 'Die Karte jubelt selbst, schon mit dem letzten Zug.' },

  // -------------------------------------------------------- Die Uhr
  endspurt: g(3, dumpf(50, 0.7, 80), dumpf(50, 0.7)),
  verlaengerung: g(3, dumpf(90, 0.8, 70), dumpf(90, 0.8, 70), dumpf(180, 1)),
  ende: (e, u) => {
    const sieger = e.ergebnis?.sieger;
    if (!sieger) return { stumm: 'Abgebrochen: Niemand hat gewonnen oder verloren.' };
    if (sieger === 'unentschieden') return g(3, dumpf(80, 0.7));
    return (sieger === 'alien') === (u.rolle === 'alien') ? g(3, dumpf(60, 0.7, 60), dumpf(60, 0.8, 60), dumpf(170, 1)) : g(3, dumpf(170, 0.7));
  },

  // -------------------------------------------------------- An der Wand
  klebt: (e, u) => (e.mensch === u.ich ? g(3, dumpf(160, 1, 60), dumpf(40, 0.5, 40), fein(30, 0.4)) : u.rolle === 'alien' ? g(3, dumpf(90, 0.8)) : { stumm: 'Der Aufprall war schon zu spüren.' }),
  // Ein Zupfen je Arm, dann gibt es nach.
  pelltAb: (e, u) => (e.mensch === u.ich ? g(2, fein(25, 0.4, 180), fein(25, 0.5, 220), dumpf(40, 0.45)) : FREMD),
  eimerKippt: (e, u) => (e.mensch === u.ich ? g(2, dumpf(45, 0.4, 60), dumpf(90, 0.65)) : FREMD),
  // Wen er trifft, der spürt den Eimer; wer ihn gekippt hat, dass es geklappt hat.
  eimerKnallt: (e, u) => (u.rolle === 'alien' ? (e.hand ? g(3, dumpf(140, 1, 40), fein(60, 0.5, 40), fein(60, 0.4)) : nah(u.weit(e), 3, 26, (k) => g(2, dumpf(40 + 60 * k, 0.3 + 0.5 * k))))
    : u.ich !== null && e.menschen.includes(u.ich) ? g(3, dumpf(150, 1, 40), fein(60, 0.5, 40), fein(60, 0.4)) : e.mensch === u.ich ? g(3, dumpf(120, 0.9)) : nah(u.weit(e), 3, 20, (k) => g(2, dumpf(40 + 60 * k, 0.3 + 0.5 * k)))),
  eimerWinde: (e, u) => (e.oben && u.rolle === 'mensch' ? nah(u.weit(e), 1, 6, (k) => g(1, dumpf(30, 0.5 * k))) : { stumm: 'Die Winde hört man nur.' }),
};
export const EREIGNISARTEN = Object.keys(ZUORDNUNG) as readonly Ereignisart[];

export function antwortAuf(e: EreignisInhalt, u: Umstand): Antwort {
  // Ein neuerer Server darf Vorfälle melden, die dieses Gerät nicht kennt.
  if (!Object.hasOwn(ZUORDNUNG, e.art)) return { stumm: 'unbekannt' };
  const z = ZUORDNUNG[e.art] as Antwort | ((e: EreignisInhalt, u: Umstand) => Antwort);
  return typeof z === 'function' ? z(e, u) : z;
}

// ---------------------------------------------------------------- Was kein Ereignis ist

/** Ein Schritt des Alien, `staerke` 0 bis 1. Wen es sucht, der soll ihn in den Knochen spüren; ab der Nachbarschaft ist Ruhe. */
export function schritt(weg: number, staerke: number): Antwort {
  return nah(weg, 3, 15, (k) => { const s = k * (0.5 + 0.5 * Math.min(1, staerke)); return g(1, dumpf(18 + 32 * s, 0.2 + 0.6 * s)); });
}
/** Die Welle des Horchens läuft gerade unter einem durch; `unten`: im Tunnel bebt die Erde. */
export const welle = (unten: boolean): Gefuehl => (unten ? g(2, dumpf(70, 0.8, 30), dumpf(70, 0.8)) : g(2, dumpf(55, 0.55)));

/**
 * Stöße, die zu einem Augenblick in einer Szene gehören und nicht zu einem Ereignis: Ein Strahl trifft, etwas zerspringt. Wer so etwas zeigt, ruft
 * `ruettle('einschlag')` (stoesse.ts) genau dann, wenn es im Bild geschieht.
 */
export const STOESSE = {
  /** Ein Hebel, ein Abzug, ein Schalter rastet ein. */
  klick: g(1, fein(22, 0.6)),
  /** Etwas geht los und stößt zurück. */
  schuss: g(2, dumpf(55, 0.75, 25), fein(35, 0.5)),
  /** Es trifft und geht kaputt: mehr als die Faust neben einem, und es bebt nach. */
  einschlag: g(3, dumpf(150, 1, 35), dumpf(90, 0.8, 45), dumpf(60, 0.5, 60), dumpf(35, 0.3)),
  /** Alles zittert, aber nichts trifft einen. */
  beben: g(2, dumpf(60, 0.6, 45), dumpf(60, 0.5, 45), dumpf(45, 0.35)),
} as const satisfies Record<string, Gefuehl>;
export type Stossname = keyof typeof STOESSE;
/** Derselbe Stoß, schwächer. */
export const gedaempft = (s: Gefuehl, kraft: number): Gefuehl => ({ ...s, pulse: s.pulse.map((p) => ({ ...p, ms: Math.max(12, p.ms * (0.4 + 0.6 * kraft)), kraft: p.kraft * kraft })) });

/**
 * Was man in den Filmen spürt (sabotagefilm.ts), im selben Augenblick, in dem es zu hören ist (`beiKlang` in szene.ts). Auch diese Tafel ist vollständig: Kommt
 * dort ein Geräusch dazu, gehört hier eine Zeile dazu.
 */
export const FILMSTOESSE: Readonly<Record<Filmklang | Glasklang, Antwort>> = {
  abzug_knarzt: STOESSE.klick,
  laser_laedt: { stumm: 'Es summt nur, und gleich kommt der Schuss.' },
  laser_schuss: STOESSE.schuss,
  laser_treffer: gedaempft(STOESSE.beben, 0.7),
  rohr_platzt: STOESSE.einschlag,
  stein_schabt: STOESSE.klick,
  domino_kippt: g(1, dumpf(30, 0.5)),
  regal_rumst: STOESSE.einschlag,
  teller_scherben: { stumm: 'Das geht im Einschlag des Regals unter.' },
  schluessel_ratscht: STOESSE.klick,
  auto_faehrt: gedaempft(STOESSE.schuss, 0.6),
  auto_springt: STOESSE.klick,
  auto_kracht: STOESSE.einschlag,
  strom_knistert: { stumm: 'Das geht im Einschlag des Autos unter.' },
  dose_scheppert: { stumm: 'Das Blechauto fällt erst, wenn der Einschlag noch nachbebt.' },
  blech_beult: { stumm: 'Das Rohrstück fällt erst, wenn der Einschlag noch nachbebt.' },
  knopf_klackt: STOESSE.klick,
  fernseher_an: gedaempft(STOESSE.beben, 0.6),
  seil_ratscht: STOESSE.klick,
  motor_hustet: gedaempft(STOESSE.beben, 0.5),
  motor_an: STOESSE.beben,
  hahn_quietscht: STOESSE.klick,
  wasser_schiesst: gedaempft(STOESSE.beben, 0.7),
  heizung_gluckert: { stumm: 'Es gluckert nur, gleich fliegt das Ventil auf.' },
  heizung_klopft: gedaempft(STOESSE.einschlag, 0.6),
  glas_rein: g(3, dumpf(110, 0.9)),
  deckel_schraubt: g(3, fein(35, 0.5, 200), fein(35, 0.5, 200), dumpf(45, 0.7)),
  glas_klopft: { stumm: 'Das geht noch die ganze Runde so weiter.' },
};
/** Voll spürt man nur die Treffer, die auch voll aufblitzen: Über hundert Raketen wären sonst ein einziges Summen. */
const NAHE_TREFFER: ReadonlySet<number> = new Set(FLUEGE.filter((f) => f.hell === 1).map((f) => f.nr));
const WELTENSTOESSE: Partial<Record<Taktart, Gefuehl>> = {
  zuschlag: g(2, dumpf(70, 0.7, 30), fein(25, 0.5)), beruehrung: g(3, dumpf(160, 1, 40), dumpf(110, 0.8, 50), dumpf(70, 0.5)), stosswelle: g(2, dumpf(90, 0.55)), kern: g(3, dumpf(150, 0.95, 50), dumpf(90, 0.5)),
  ring: g(3, dumpf(260, 1, 60), dumpf(140, 0.6, 80), dumpf(80, 0.3)),
};
/**
 * Was man von der Inkursion spürt, nach derselben Zeittafel wie Bild und Ton. Mit der Implosion ist auch hier nichts, erst der Nachschlag mit dem Ring kommt an. Rückwärts nur das Einrasten, wenn wieder alles
 * heil ist. `von` bis `bis`: so weit ist sie in diesem Bild gekommen. Von mehreren zählt das Stärkste.
 */
export function inkursionsstoss(von: number, bis: number): Antwort {
  if (bis < von) return bis <= 0.004 && von > 0.004 ? g(3, fein(18, 0.6, 70), dumpf(45, 0.5)) : { stumm: 'Zurück läuft die Zeit weich.' };
  const starke = TAKTE.filter((t) => t.u > von && t.u <= bis).map((t) => (t.art === 'einschlag' && NAHE_TREFFER.has(t.nr!) ? gedaempft(STOESSE.einschlag, 0.25 + 0.45 * t.staerke) : WELTENSTOESSE[t.art])).filter((x) => x !== undefined);
  return starke.sort((a, b) => b.rang * 10 + b.pulse[0]!.ms * b.pulse[0]!.kraft - a.rang * 10 - a.pulse[0]!.ms * a.pulse[0]!.kraft)[0] ?? { stumm: 'Hier schlägt nichts ein.' };
}
/** So weit (m) weg spürt man die Sabotage eines anderen. */
const SABOTAGE = { nah: 3, weit: 18 } as const;
/** `eigen`: Es ist der eigene Film, dann ist man mittendrin, egal, wo die Figur steht. */
export function filmstoss(name: string, ort: Punkt3, staerke: number, eigen: boolean, u: Umstand): Antwort {
  if (!Object.hasOwn(FILMSTOESSE, name)) return { stumm: 'unbekannt' };
  const a = FILMSTOESSE[name as keyof typeof FILMSTOESSE];
  if ('stumm' in a) return a;
  if (eigen) return staerke < 1 ? gedaempft(a, staerke) : a;
  // Von fremden Sabotagen spürt man nur, was wirklich kracht. Das Alien erfährt durch die Panne davon, und wo es war, sagt ihm sein Controller nicht.
  if (u.rolle === 'alien' || a !== STOESSE.einschlag) return FREMD;
  return nah(u.weit(ort), SABOTAGE.nah, SABOTAGE.weit, (k) => ({ ...gedaempft(a, 0.7 * k), rang: 2 }));
}
