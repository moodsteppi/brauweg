/**
 * Wann die Figur etwas berührt: Der Fuß setzt auf, die Hand greift zu, der Rücken schlägt auf. Gelesen wird es aus derselben Phase, die
 * auch die Haltung zeichnet. So kommt der Klang in genau dem Bild, in dem man es sieht, bei jedem Tempo und jeder Bildrate.
 */
import type { Gang } from './gang';
import { GRIFFWEG, KRIECHTAKT, QUETSCHTAKT, ZIEHDAUER } from './jagdzustaende';
import { ARMKREIS } from './schwimmen';

export interface Tritt {
  /** `knie`: Hand und Knie beim Kriechen. `ruecken`: Wer weggeworfen wurde, schlägt auf. `zug`: Beim Schwimmen taucht ein Arm ein. */
  art: 'fuss' | 'griff' | 'knie' | 'ruecken' | 'zug';
  /** Meter je Sekunde, bei `fuss`: Wer rennt, tritt fester auf. */
  tempo: number;
}
export type Trittmelder = (t: Tritt) => void;

/** Bei diesem Anteil des Hochziehens steht das Knie auf der Kante. */
const KNIE_OBEN = 0.62;
/** Seitlich durch den Spalt: Das sind kleine Schritte. */
const QUETSCHTEMPO = 1.2;

export class Tritte {
  private zustand = '';
  /** Wie viele Berührungen dieser Zustand schon hatte. */
  private zahl = 0;

  /** `t`: Sekunden im Zustand, `hoch`: Meter seit seinem Beginn, `aufgesetzt`: Füße, die in diesem Bild aufkamen. */
  schritt(zustand: string, t: number, hoch: number, gang: Pick<Gang, 'aufgesetzt' | 'tempo'>, melde: Trittmelder): void {
    const vorher = this.zustand, neu = zustand !== vorher;
    this.zustand = zustand;
    if (neu) this.zahl = 0;
    for (let i = 0; i < gang.aufgesetzt; i += 1) melde({ art: 'fuss', tempo: gang.tempo });
    switch (zustand) {
      case 'liegt_bauch': if (neu && vorher === 'klebt') melde({ art: 'ruecken', tempo: 0 }); break;
      case 'liegt': if (neu && vorher === 'fliegt') melde({ art: 'ruecken', tempo: 0 }); break;
      case 'zieht_hoch':
        if (neu) melde({ art: 'griff', tempo: 0 });
        if (this.zahl === 0 && t >= ZIEHDAUER * KNIE_OBEN) { this.zahl = 1; melde({ art: 'knie', tempo: 0 }); }
        break;
      // Links greift bei jeder ganzen Runde nach, rechts bei jeder halben; beim Hinunterklettern genauso.
      case 'klettert': this.zaehle(Math.floor((hoch / GRIFFWEG) * 2), neu, { art: 'griff', tempo: 0 }, melde); break;
      // Eine Hand und das Knie gegenüber kommen zusammen auf, zweimal je Runde.
      case 'kriecht': this.zaehle(Math.floor(t * KRIECHTAKT * 2 + 0.5), false, { art: 'knie', tempo: 0 }, melde); break;
      case 'schwimmt': this.zaehle(Math.floor(t * ARMKREIS * 2 + 0.5), false, { art: 'zug', tempo: 0 }, melde); break;
      case 'quetscht': this.zaehle(Math.floor(t * QUETSCHTAKT * 2 + 0.5), false, { art: 'fuss', tempo: QUETSCHTEMPO }, melde); break;
      default:
    }
  }

  private zaehle(n: number, sofort: boolean, tritt: Tritt, melde: Trittmelder): void {
    if (n === this.zahl && !sofort) return;
    this.zahl = n;
    melde(tritt);
  }
}
