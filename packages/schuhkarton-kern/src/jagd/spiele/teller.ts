/** Vier Teller drehen sich auf Stäben: Wer wackelt, braucht neuen Schwung, wer ruhig läuft, darf nicht angefasst werden. Bei jedem Fehler steht alles kurz still. */
import type { SpielZug, TellerAufgabe } from '../typen.js';
import { SPIEL, WEG } from '../werte.js';
import type { Spiel } from './index.js';

const { teller: Z } = SPIEL;
const EPS = 1e-6;

/** Die Spielzeit zu dieser Serverzeit. Nach einem Fehler steht sie bis `ab`. */
export const spielzeit = (a: TellerAufgabe, zeit: number): number => a.stand + Math.max(0, zeit - a.ab);
/** Wie sehr dieser Teller wackelt: 0 läuft ruhig, bei 1 fällt er. */
export const wackelt = (a: TellerAufgabe, nr: number, zeit: number): number => Math.min(1, Math.max(0, 1 - (a.faellt[nr]! - spielzeit(a, zeit)) / Z.wackelt));

const schwung = (a: TellerAufgabe): number => a.schwung[a.gestossen++ % a.schwung.length]!;
const steh = (a: TellerAufgabe, bei: number, um: number): void => { a.stand = bei; a.ab = um + WEG.sperre; };

export const teller: Spiel<TellerAufgabe, Extract<SpielZug, { spiel: 'teller' }>> = {
  neu(zufall, zeit) {
    const rest = Array.from({ length: Z.anzahl }, (_, i) => Z.erster + Z.wackelt + i * Z.danach), faellt = rest.map(() => 0);
    faellt.forEach((_, i) => { faellt[i] = rest.splice(Math.floor(zufall() * rest.length), 1)[0]!; });
    return { art: 'teller', ab: zeit, stand: 0, ziel: Z.halten, faellt, schwung: Array.from({ length: 12 }, () => Z.schwung.von + zufall() * (Z.schwung.bis - Z.schwung.von)), gestossen: 0 };
  },
  zug(a, { teller: nr }, um) {
    // Fiel vorher schon einer, gilt das zuerst.
    const urteil = teller.schritt(a, um);
    if (urteil !== 'nichts') return urteil;
    if (um < a.ab || a.faellt[nr] === undefined) return 'nichts';
    const jetzt = spielzeit(a, um);
    if (wackelt(a, nr, um) <= 0) { steh(a, jetzt, um); return 'falsch'; }
    a.faellt[nr] = jetzt + schwung(a);
    return 'gut';
  },
  schritt(a, zeit) {
    const jetzt = spielzeit(a, zeit), erster = Math.min(...a.faellt);
    if (erster <= Math.min(jetzt, a.ziel) - EPS) {
      a.faellt[a.faellt.indexOf(erster)] = erster + schwung(a);
      a.ziel += Z.dazu;
      steh(a, erster, a.ab + erster - a.stand);
      return 'falsch';
    }
    if (jetzt < a.ziel - EPS || teller.fertig(a)) return 'nichts';
    a.stand = a.ziel;
    a.ab = zeit;
    return 'gut';
  },
  fertig: (a) => a.stand >= a.ziel,
  spaet: true,
};
