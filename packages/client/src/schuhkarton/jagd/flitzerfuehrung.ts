/**
 * Wo der Flitzer im Bild steht und wer darin sitzt. Die Regeln kennen für ihn einen Ort. Im Bild hängt er immer an etwas, das seinen eigenen Weg geht: am eigenen
 * Fahrer, der den Meldungen vorausfährt, an der Hand, wie man sie sieht, oder er steht und rollt für sich, ein wenig hinter der Zeit. Hier wird das eine daraus.
 * Zeichnet nichts und kennt keine Regel.
 */
import { flaecheUnter } from '@brauweg/schuhkarton-kern/jagd/arena';
import { aliensIn } from '@brauweg/schuhkarton-kern/jagd/tun';
import type { Flaeche, MenschId, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

import { mische, mischeWinkel } from '../abgleich';
import { taktanteil } from './alienfuehrung';
import { bildhoehe, insBild, tiefe } from './ebene';
import { HEBEHOEHE } from './modelle/dinge';
import type { Flitzerbild } from './modelle/flitzer';
import type { Ablaufbild } from './spielablauf';

export interface Flitzerlage extends Flitzerbild {
  fahrer: MenschId | null;
  /** Eben noch nicht da oder ganz woanders: Dazwischen ist es nicht gefahren. */
  sofort: boolean;
}

/** Weiter (m) auseinander liegen zwei Meldungen nur, wenn es umgesetzt wurde. */
const SPRUNG = 2;
/** Wechselt es, woran es hängt, gleitet es hinüber, so straff (je Sekunde); weiter als so viele Meter springt es. */
const WECHSEL = { rate: 11, weit: 5 } as const;
const kurz = (w: number): number => Math.atan2(Math.sin(w), Math.cos(w));

export class Flitzerfuehrung {
  private hing = '';
  private war: (Punkt3 & { winkel: number }) | null = null;
  /** So weit neben dem, woran es jetzt hängt, ist es noch zu sehen. */
  private rest = { x: 0, y: 0, z: 0, winkel: 0 };

  /** `hand`: wo die Hand des Alien mit dieser Nummer im Bild ist. */
  bild(b: Ablaufbild, dt: number, hand: (nr: number) => Punkt3 | null, fest: readonly Flaeche[]): Flitzerlage | null {
    const l = this.haengt(b, hand);
    if (!l) { this.war = null; return null; }
    const { an, ...ort } = l, { war, rest } = this, sofort = b.frisch || !war;
    if (sofort) this.rest = { x: 0, y: 0, z: 0, winkel: 0 };
    else if (an !== this.hing) {
      const r = { x: war!.x - ort.x, y: war!.y - ort.y, z: war!.z - ort.z, winkel: kurz(war!.winkel - ort.winkel) };
      this.rest = Math.hypot(r.x, r.y, r.z) < WECHSEL.weit ? r : { x: 0, y: 0, z: 0, winkel: 0 };
    } else {
      const k = Math.exp(-WECHSEL.rate * dt);
      this.rest = { x: rest.x * k, y: rest.y * k, z: rest.z * k, winkel: rest.winkel * k };
    }
    this.hing = an;
    const r = this.rest, p = { x: ort.x + r.x, y: ort.y + r.y, z: ort.z + r.z, winkel: kurz(ort.winkel + r.winkel) };
    this.war = p;
    return { ...ort, ...p, boden: bildhoehe({ ...p, y: flaecheUnter(p.x, p.z, p.y + tiefe(p) + 0.1, fest)?.y ?? 0 }), sofort };
  }

  private haengt(b: Ablaufbild, hand: (nr: number) => Punkt3 | null): (Omit<Flitzerlage, 'boden' | 'sofort'> & { an: string }) | null {
    const { von, bis, t, neu, eigen } = b, f = bis.flitzer, ich = neu.ich.mensch;
    // Die eigene Hand ist der Zeit der anderen voraus: Was sie hält, sagt die neueste Meldung.
    const s = b.hand ? neu : bis, halter = aliensIn(s).find((a) => a.flitzer), h = halter && hand(halter.nr);
    if (halter && h && s.flitzer) {
      return { x: h.x, y: h.y + HEBEHOEHE, z: h.z, winkel: s.flitzer.winkel, tempo: 0, lage: 'hand', fahrer: s.flitzer.fahrer, zappelt: halter.traegt && taktanteil(halter.traegt, b.um), an: `hand:${halter.nr}` };
    }
    if (!f) return null;
    if (eigen && !eigen.gefuehrt && eigen.figur.fahrt) {
      return { x: eigen.x, y: bildhoehe(eigen), z: eigen.z, winkel: eigen.winkel, tempo: eigen.figur.fahrt.tempo, lage: 'faehrt', fahrer: ich, zappelt: null, an: 'eigen' };
    }
    // Losgelassen ist es schon, geflogen kommt es erst mit den nächsten Meldungen: So lange bleibt es, wo es zuletzt hing.
    if (f.lage === 'hand' && this.war) return { ...this.war, tempo: 0, lage: 'hand', fahrer: f.fahrer, zappelt: null, an: this.hing };
    // Wer selbst eben ausgestiegen ist, sieht sich schon daneben stehen.
    const fahrer = f.fahrer === ich && eigen && !eigen.gefuehrt ? null : f.fahrer, a = von.flitzer, nah = a && Math.hypot(f.x - a.x, f.y - a.y, f.z - a.z) < SPRUNG ? a : f;
    return {
      ...insBild({ x: mische(nah.x, f.x, t), y: mische(nah.y, f.y, t), z: mische(nah.z, f.z, t) }), winkel: mischeWinkel(nah.winkel, f.winkel, t), tempo: mische(nah.tempo, f.tempo, t),
      lage: f.lage, fahrer, zappelt: null, an: 'lauf',
    };
  }
}
