/**
 * Drehbuch für ganze Runden: Ein Alien, das Wünsche erfüllt, und Menschen, die abstimmen und umherlaufen. Alles geht
 * über handeln(), also durch dieselben Prüfungen wie bei einem Gerät. Der Zufall kommt aus einem eigenen Startwert.
 */
import { alienWach } from '../src/bewegung.js';
import type { Runde } from '../src/runde.js';
import type { Ereignis, GeschenkArt, Tag } from '../src/typen.js';
import { TAKT, ZEITEN } from '../src/werte.js';
import { zufallAus } from '../src/zufall.js';
import { takte } from './hilfe.js';

export const ALIEN_SITZ = 0;
export const sek = (s: number): number => Math.round(s * TAKT);
/** Alles, was der Kern bisher gemeldet hat, aus Sicht eines Menschen (die bekommen jedes Ereignis). */
export const ereignisse = (r: Runde, art: Ereignis['art'], sitz = 1) => r.sichtFuer(sitz).ereignisse.filter((e) => e.art === art);

/** Springt an den Anfang einer Phase, ohne die Zeit davor zu spielen. */
export function springe(r: Runde, phase: 'tag' | 'nacht', tag: Tag): void {
  if (r.welt.takt === 0) takte(r, 1);
  const davor = phase === 'nacht' ? { phase: 'tag' as const, tag, dauer: ZEITEN.tag } : { phase: 'nacht' as const, tag: (tag - 1) as Tag, dauer: ZEITEN.nacht };
  Object.assign(r.welt.uhr, davor, { seit: davor.dauer });
  takte(r, 1);
}

/** Hand zu einem Punkt führen (drückend) und dort loslassen. */
export function ablegen(r: Runde, x: number, z: number): void {
  r.handeln(ALIEN_SITZ, { art: 'hand', x, y: 2.4, z, greift: true });
  takte(r, 60);
  r.handeln(ALIEN_SITZ, { art: 'hand', x, y: 2.4, z, greift: false });
  takte(r, 1);
}

/** 0 = immer das erste Ding (brav), 2 = immer das letzte (gefährlich), 'zufall' = gemischt. */
export type Vorliebe = 0 | 1 | 2 | 'zufall';
export interface Drehbuch { startwert: number; vorliebe?: Vorliebe; /** Sekunden, die das Alien zwischen zwei Griffen wartet. */ pause?: number }

/** Liefert je Takt das, was die Sitze tun. Erst rufen, dann r.schritt(). */
export function drehbuch(r: Runde, { startwert, vorliebe = 'zufall', pause = 6 }: Drehbuch): () => void {
  const w = zufallAus(startwert), { welt } = r;
  let warteBis = 0, laesstLosUm = 0;
  return () => {
    for (const f of welt.menschen) {
      if (w() < 0.03) r.handeln(f.sitz, { art: 'laufen', x: w() * 2 - 1, z: w() * 2 - 1 });
      const angebot = welt.wuensche.angebot;
      if (angebot.length && w() < 0.01) r.handeln(f.sitz, { art: 'wunsch', wunsch: angebot[Math.floor(w() * angebot.length)]! });
    }
    const a = welt.alien, blind = !alienWach(welt);
    if (w() < 0.02) r.handeln(ALIEN_SITZ, { art: 'blick', x: w() * welt.zimmer * 6, z: w() * 5 });
    if (a.haelt?.art === 'geschenk') {
      if (blind) return;
      if (laesstLosUm === 0) {
        r.handeln(ALIEN_SITZ, { art: 'hand', x: w() * welt.zimmer * 6, y: 2.4, z: w() * 5, greift: true });
        laesstLosUm = welt.zeit + 1 + w() * 3;
      } else if (welt.zeit >= laesstLosUm) {
        r.handeln(ALIEN_SITZ, { art: 'hand', ...a.handZiel, greift: false });
        laesstLosUm = 0; warteBis = welt.zeit + pause * (0.5 + w());
      }
      return;
    }
    laesstLosUm = 0;
    if (a.regal.offen) {
      if (blind) return;
      const fach = a.regal.auswahl[0]!;
      const ding: GeschenkArt = fach.dinge[vorliebe === 'zufall' ? Math.floor(w() * fach.dinge.length) : vorliebe]!;
      r.handeln(ALIEN_SITZ, { art: 'schenken', wunsch: fach.wunsch, ding });
    } else if (welt.zeit >= warteBis) r.handeln(ALIEN_SITZ, { art: 'regal', auf: true });
  };
}
