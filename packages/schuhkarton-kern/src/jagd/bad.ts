/**
 * Das Bad: Läuft der Hahn, steigt das Wasser, läuft über den Rand und breitet sich auf dem Boden aus; ist er zu, trocknet es langsam wieder. Und wer beim Schwimmen
 * aus dem Takt kommt oder hineinplumpst, den hört das Alien wie einen Krachmacher (krach.ts). Ebenso den, unter dem ein Blatt der Liane klatscht (blattsprung.ts).
 *
 * Aktionen: keine; den Hahn dreht streich.ts auf, zu bekommt ihn nur das Alien (pflicht.ts). Schreibt: welt.wanne, Mensch.lautBis. Meldet: laerm.
 * Andere lesen `welt.wanne.ueber`: 0 heißt trocken, 1 heißt, der halbe Boden steht unter Wasser. Zahlen: UEBERLAUF, SCHWIMMEN.
 */
import { HEIZREGLER, LAERMORT } from './arena.js';
import { laermt } from './krach.js';
import type { Kontext, MenschId, RegelteilFabrik, Teilsicht } from './typen.js';
import { BLATT, KRACH, SCHWIMMEN, STREICH, UEBERLAUF } from './werte.js';
import { menschVon } from './welt.js';

export const bad: RegelteilFabrik = () => {
  let gelesen = 0, geklopft = 0;
  const wiederUm = new Map<MenschId, number>();
  return {
    name: 'bad',
    start(_k: Kontext): void {},
    schritt(k: Kontext, dt: number): void {
      const { welt, welt: { wanne } } = k;
      wanne.auf = welt.pannen.some((p) => p.spiel === 'wanne');
      wanne.ueber = Math.min(1, Math.max(0, wanne.ueber + (wanne.auf ? dt / UEBERLAUF.dauer : -dt / UEBERLAUF.trocknet)));
      // Die Heizung klopft noch zweimal nach (streich.ts meldet den ersten Schlag).
      const heizt = welt.streiche.find((s) => s.nr === HEIZREGLER && s.stufe === 'vorbei');
      if (!heizt) geklopft = 0;
      else if (geklopft < STREICH.heizung.klopft.length && welt.zeit - heizt.seit >= STREICH.ablauf[HEIZREGLER]!.trifft + STREICH.heizung.klopft[geklopft]!) { geklopft++; laermt(k, LAERMORT[HEIZREGLER]!); }
      for (const e of k.ereignisseSeit(gelesen)) {
        gelesen = e.nr;
        if (!(e.art === 'platsch' && e.laut) && !(e.art === 'blatt' && (e.was === 'daneben' || e.was === 'rutscht'))) continue;
        const f = menschVon(welt, e.mensch);
        if (f) f.lautBis = Math.max(f.lautBis, welt.zeit + KRACH.laut);
        if (welt.zeit < (wiederUm.get(e.mensch) ?? 0)) continue;
        wiederUm.set(e.mensch, welt.zeit + (e.art === 'blatt' ? BLATT.krachPause : SCHWIMMEN.pause));
        laermt(k, e);
      }
    },
    handeln: () => false,
    sicht(_k: Kontext): Teilsicht | null { return null; },
  };
};
