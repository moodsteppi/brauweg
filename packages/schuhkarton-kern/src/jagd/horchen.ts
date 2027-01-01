/**
 * Horchen: Das Alien klopft auf den Boden und lauscht. Eine Schallwelle läuft von seiner Hand durchs ganze Haus; wer sich bewegt, wenn sie bei
 * ihm ankommt, den verrät sie. Alle sehen sie kommen, und dagegen hilft: stillhalten, schleichen, ein Versteck oder ein Mauseloch.
 * Wer gerade an einer Aufgabe sitzt (Kästchen, Ausgang, von außen am Schuhkarton), den hört es immer, auch wenn er den Daumen ruhen lässt: Er muss
 * abbrechen ({ art: 'lassen' }, knacken.ts) oder einen Schritt davon weg und dann stillhalten. Nach einem Streich oder Krachmacher hilft auch
 * das eine Weile nicht. Unter dem Boden hilft gar nichts: Durch die Erde spürt es jeden, auch wer sich nicht rührt. In den Rohren (rohre.ts) dröhnt
 * das Blech unter jedem Schritt, auch unter leisen; wer ganz stillsteht, ist dort sicher.
 *
 * Aktionen: { art: 'horchen' }, wenn horchPause 0 ist, auch mit voller Hand. Pfeift der Kessel (Störung `taub`), geht es nicht.
 * Schreibt: alien.horcht (bis die Welle durch ist), horchPause (ab dem Drücken; sie steht, solange das Alien weg ist). Mensch.lautBis schreiben streich.ts und krach.ts.
 * Meldet: horchen, echo. War das Alien mit seinem Minispiel schnell, darf es beim Zurückkommen sofort horchen. Zahlen: HORCHEN.
 */
import { zaehle, stoert, pause } from './alien-hand.js';
import { imKarton } from './arena.js';
import { imRohr } from './rohre.js';
import { imStadt } from './stadt.js';
import { istWeg } from './sicht.js';
import { untenDrin } from './tunnel.js';
import type { Aktion, Kontext, Mensch, MenschId, MenschZustand, RegelteilFabrik, Teilsicht, Welle } from './typen.js';
import { nurKreatur } from './welt.js';
import { HORCHEN, MENSCH, ROHRWERTE, TAUCHEN } from './werte.js';

/** So weit ist die Welle zu dieser Zeit. Das Gerät zeichnet sie mit derselben Rechnung. */
export const wellenweite = (w: Welle, zeit: number): number => Math.max(0, zeit - w.seit) * HORCHEN.tempo;
/** Wann sie an dieser Stelle ankommt. */
export const wellenankunft = (w: Welle, p: { x: number; z: number }): number => w.seit + Math.hypot(p.x - w.x, p.z - w.z) / HORCHEN.tempo;

/** Sitzt er gerade an einer Aufgabe? Nur die Hände ruhen lassen genügt nicht, er muss abbrechen oder weggehen. */
export const amWerk = (zustand: MenschZustand): boolean => zustand === 'knackt';
/** Bewegt er sich, arbeitet er, oder klingt noch etwas nach? */
/** Im Aquarium verrät einen nur, wer rasch schwimmt oder sich ziehen lässt. */
const lautImWasser = (f: Mensch): boolean => f.taucht!.fisch !== null || Math.hypot(f.tempo, f.vy) > TAUCHEN.leise;
export const istLaut = (f: Mensch, zeit: number): boolean => f.taucht ? lautImWasser(f) || amWerk(f.zustand) || zeit < f.lautBis : (f.tempo > MENSCH.leise && !f.schwimmt) || !f.amBoden || f.hochzug !== null || amWerk(f.zustand) || f.tanzt !== null || zeit < f.lautBis;
/** Im Blech ist auch der leiseste Schritt zu hören. */
export const droehnt = (f: Pick<Mensch, 'tempo' | 'lautBis' | 'tanzt'>, zeit: number): boolean => f.tempo > ROHRWERTE.steht || f.tanzt !== null || zeit < f.lautBis;
/** Findet die Welle ihn? */
const verraten = (f: Mensch, zeit: number): boolean => (imRohr(f.y) || imStadt(f.y) ? f.gang === null && droehnt(f, zeit) : untenDrin(f.y)) || (!f.verdeckt && f.gang === null && istLaut(f, zeit));

export const horchen: RegelteilFabrik = () => {
  /** Über wen die Welle schon hinweg ist. */
  const erreicht = new Set<MenschId>();
  let gehoert = 0;
  let schnell = false;

  return {
    name: 'horchen',
    start(k: Kontext): void { gehoert = k.letztesEreignis; },
    schritt(k: Kontext, dt: number): void {
      const { welt } = k, a = welt.alien;
      for (const e of k.ereignisseSeit(gehoert)) {
        if (e.art === 'spielFertig') schnell = e.schnell;
        if (e.art === 'alienDa' && schnell) { schnell = false; a.horchPause = 0; }
      }
      gehoert = k.letztesEreignis;
      if (istWeg(welt)) { a.horcht = null; return; }
      a.horchPause = zaehle(a.horchPause, dt);
      if (!a.horcht) return;
      const weite = wellenweite(a.horcht, welt.zeit - HORCHEN.nachsicht);
      for (const f of welt.menschen) {
        if (erreicht.has(f.id) || Math.hypot(f.x - a.horcht.x, f.z - a.horcht.z) > weite) continue;
        erreicht.add(f.id);
        // In der Hand und im Schuhkarton weiß es ohnehin, wo er ist. Und läuft sein Haustier frei herum, findet die Welle nur das (kreatur.ts).
        if (f.ort !== 'haus' || imKarton(f) || f.zustand === 'zappelt' || nurKreatur(welt) || !verraten(f, welt.zeit)) continue;
        k.melde({ art: 'echo', mensch: f.id, unten: untenDrin(f.y), x: f.x, y: f.y, z: f.z });
      }
      if (weite >= HORCHEN.weite) a.horcht = null;
    },
    handeln(k: Kontext, _sitz: number, aktion: Aktion): boolean {
      const { welt } = k, a = welt.alien;
      if (aktion.art !== 'horchen' || a.horchPause > 0 || stoert(welt, 'taub')) return false;
      erreicht.clear();
      a.horcht = { x: a.hand.x, z: a.hand.z, seit: welt.zeit + HORCHEN.anlauf };
      a.horchPause = pause(welt, HORCHEN.pause * (welt.aliens.length > 1 ? HORCHEN.zuZweit : 1));
      k.melde({ art: 'horchen', x: a.hand.x, y: 0, z: a.hand.z });
      return true;
    },
    sicht(_k: Kontext): Teilsicht | null { return null; },
  };
};
