/**
 * Was rund um den Terrarienraum gebaut ist: seine Fassaden, die Schnittflächen für das Alien und der offene Durchgang aus der Küche. Die Wände innen sind von zimmer.ts, was
 * darin steht, aus dem Ordner `terrarien`.
 */
import { INNEN } from '@brauweg/schuhkarton-kern/jagd/arena';
import { HEIZRAUM } from '@brauweg/schuhkarton-kern/jagd/badezimmer';
import { AUSSENWAND, VERBINDUNG } from '@brauweg/schuhkarton-kern/jagd/grund';
import { TERRARIENRAUM, TERRARIENTUER } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';

import { amBoden, FARBE, lage } from '../../modelle/stil-haus';
import { alsUmriss, HOLZ, kasten, LEISTE, SCHNITT, SCHNITTKANTE, SOCKELFUELLUNG, type Haus } from './formen';
import { BADKERBE, fassade, feld, TUERHOEHE } from './zimmer';

const T = TERRARIENRAUM, D = AUSSENWAND, R = Math.PI / 2, SUED = T.z1 + D, HAUSKANTE = INNEN.z1 + D, V = VERBINDUNG;

export function baueTerrarienhuelle(h: Haus): void {
  const a = h.garten, { k, krone, fest } = a;
  // Nach Westen nur hinter dem Spinnentunnel, zur Rohrgasse hin: Davor steht hier schon die Wand vom Heizraum, und zwei in einer Ebene flackern.
  fassade(a, lage(T.x0 - D, 0, BADKERBE.z, -R), SUED - BADKERBE.z);
  fassade(a, lage(T.x0 - D, 0, SUED), T.x1 - T.x0 + 2 * D);
  fassade(a, lage(T.x1 + D, 0, SUED, R), SUED - HAUSKANTE);
  // Was zwischen Wand und Fassade liegt: oben die Schnittkante für das Alien, tief unten die Füllung für den Sockel einer weggeblendeten Wand. Die Tür bleibt frei.
  const ringe = [
    { x0: T.x0 - D, x1: TERRARIENTUER.von, z0: HAUSKANTE, z1: T.z0 }, { x0: TERRARIENTUER.bis, x1: T.x1 + D, z0: HAUSKANTE, z1: T.z0 },
    { x0: T.x1, x1: T.x1 + D, z0: T.z0, z1: SUED }, { x0: T.x0, x1: T.x1, z0: T.z1, z1: SUED },
  ], west = { x0: T.x0 - D, x1: T.x0 };
  // Neben dem Heizraum und über dem Tunnel legt die andere Seite die Schnittkante.
  k.an(krone, () => { for (const r of [...ringe, { ...west, z0: BADKERBE.z, z1: SUED }]) k.bei(amBoden(0, SCHNITT, 0), () => k.blatt(alsUmriss(r), SCHNITTKANTE)); });
  k.an(fest, () => { for (const r of [...ringe, { ...west, z0: HEIZRAUM.z0, z1: V.z0 }, { ...west, z0: V.z1, z1: SUED }]) k.bei(amBoden(0, SOCKELFUELLUNG, 0), () => k.blatt(alsUmriss({ x0: r.x0 + 0.05, x1: r.x1 - 0.05, z0: r.z0 + 0.05, z1: r.z1 - 0.05 }), SCHNITTKANTE)); });
  durchgang(h);
}

/** Laibung und Schwelle gehen durch beide Mauern. Gerahmt ist die Öffnung auf jeder Seite wie jede Tür im Haus (zimmer.ts). */
function durchgang(h: Haus): void {
  const a = h.terrarien, { k, wand, boden } = a, { von, bis, bei } = TERRARIENTUER, tief = T.z0 - bei, mitte = (von + bis) / 2, z = (T.z0 + bei) / 2, lack = { ...LEISTE, linie: 1.2 };
  for (const [x, zz, dreh] of [[von, T.z0, R], [bis, bei, -R]] as const) k.bei(lage(x, 0, zz, dreh), () => feld(a, 0, tief, 0, TUERHOEHE, lack));
  // Einen Zentimeter höher als die Unterkante der Rahmen auf beiden Seiten, sonst lägen sie mit ihr in einer Ebene.
  k.an(wand, () => k.bei(lage(mitte, TUERHOEHE + 0.01, z, 0, R), () => k.blatt(kasten(bis - von, tief), lack)));
  k.an(boden, () => k.bei(amBoden(mitte, 0.013, z), () => {
    k.blatt(kasten(bis - von, tief + 0.1), { ...HOLZ, farbe: '#a86f43', gross: 3, linie: 1.3 });
    for (const s of [-1, 1]) k.zug([[(von - bis) / 2, s * (tief / 2 - 0.1)], [(bis - von) / 2, s * (tief / 2 - 0.1)]], FARBE.senf, 5, 0.006);
  }));
}
