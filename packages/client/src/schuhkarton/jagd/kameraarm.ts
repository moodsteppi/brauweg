/**
 * Wie weit die Kamera hinter dem Menschen stehen kann, ohne in etwas zu stecken: Steht er dicht an einem Möbel oder einer Wand, rückt sie an ihn heran und
 * hält davor. Mitten in einem Schrank sähe man sonst nur, dass er hohl ist.
 *
 * Nur Rechnen, wie kamera.ts. Ganz an den Nacken kommt sie nicht (`HERAN` in kamera.ts); was dann noch im Weg ist, nimmt freiblick.ts im Ganzen weg. Kleines
 * hält sie gar nicht auf, sonst ruckte sie an jedem Stuhlbein.
 */
import { BETT, FEST, HANDMAUERN, HOCHPLATTEN, KARTONWAENDE, MASCHINENTEILE, MOEBEL, SCHRANK, unterkante } from '@brauweg/schuhkarton-kern/jagd/arena';
import { BADTEILE } from '@brauweg/schuhkarton-kern/jagd/badmoebel';
import { BETTARTEN } from '@brauweg/schuhkarton-kern/jagd/bett';
import { FELS } from '@brauweg/schuhkarton-kern/jagd/biosphaere';
import { AUSSENWAENDE, HINDERNISSE, KRONE, VERBINDUNG } from '@brauweg/schuhkarton-kern/jagd/grund';
import type { Flaeche, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

import { TUNNELKNICK, tunneltiefe } from './ebene';

/** So viel Luft bleibt zwischen ihr und dem Möbel. Das ist mehr als die nahe Schnittebene des Bilds, auch in dessen Ecken. */
export const ARMLUFT = 0.25;
/** Schmaleres und Niedrigeres hält sie nicht auf. */
const BREIT = 1, HOCH = 0.9;
/** Von außen ist der Kleiderschrank ein Klotz; darin schaut die Kamera von oben hinein und fragt hier nicht. */
const SCHRANKKLOTZ: Flaeche = { id: 'schrank', x: (SCHRANK.x0 + SCHRANK.x1) / 2, z: (SCHRANK.z0 + SCHRANK.z1) / 2, b: SCHRANK.x1 - SCHRANK.x0, t: SCHRANK.z1 - SCHRANK.z0, y: SCHRANK.hoehe, dicke: SCHRANK.hoehe };
/** Das Riesenbett ebenso. */
const BETTKLOTZ: Flaeche = { id: 'bett', x: (BETT.x0 + BETT.x1) / 2, z: (BETT.z0 + BETT.z1) / 2, b: BETT.x1 - BETT.x0, t: BETT.z1 - BETT.z0, y: BETT.oben, dicke: BETT.oben };
/** Mitten im Laub sähe man nichts. Etwas schmaler als die Krone, weil sie rund ist. */
const KRONEN: readonly Flaeche[] = HINDERNISSE.filter((h) => h.art === 'baum').map((h) => ({ id: `krone-${h.id}`, x: h.x, z: h.z, b: 1.7 * KRONE.radius, t: 1.7 * KRONE.radius, y: KRONE.oben, dicke: KRONE.oben - KRONE.unten }));
/** Durch das Glas vom Terrarium schaut sie hindurch, nur am Felsen darin ist Schluss. In der Höhle steckt man selbst in diesem Klotz, dann schaut sie von oben hinein. */
const FELSKLOTZ: Flaeche = { id: 'fels', x: (FELS.x0 + FELS.x1) / 2, z: (FELS.z0 + FELS.z1) / 2, b: FELS.x1 - FELS.x0, t: FELS.z1 - FELS.z0, y: FELS.dach, dicke: FELS.dach };
/** Woran man im Bad klettert oder wohinter man kriecht, hält sie nicht auf: Hinter den Rippen der Heizung fängt der Spinnentunnel an. */
const BADLUFTIG: ReadonlySet<string> = new Set(['ranke', 'badetuch', 'vorhang', 'staebchen', 'zahnseide', 'heiztuch', 'heizrippe', 'heizrohr', 'fensterhandtuch', 'schiff', 'wannengrund']);
/** Dazu einzelne Brocken, mitten in denen man nichts mehr sähe: der Riesenbaum, das kaputte Gerät mit der Rutsche, der Käfig in der Garage. */
const BROCKEN = FEST.filter((f) => f.id === 'rutsche-spule' || f.id === 'kaefig' || (f as { art?: string }).art === 'stamm' && f.b > 3);
/** Nur das Haus selbst: Dahinter ist ein anderes Zimmer oder gar nichts. */
export const NUR_WAENDE: readonly Flaeche[] = [...HANDMAUERN, ...AUSSENWAENDE, ...KARTONWAENDE];
export const HAELT_AUF: readonly Flaeche[] = [
  ...KRONEN,
  // Ein Mauseloch ist auch für sie keine Lücke.
  ...HANDMAUERN, ...AUSSENWAENDE, ...KARTONWAENDE, ...HOCHPLATTEN, SCHRANKKLOTZ, BETTKLOTZ, FELSKLOTZ,
  ...[...MOEBEL.filter((m) => m.art !== 'schrankwand' && m.art !== 'waesche' && m.art !== 'schuhkartons' && m.art !== 'pappwand' && m.art !== 'riesenbett' && !BETTARTEN.has(m.art) && m.art !== 'terrarium'), ...BADTEILE.filter((b) => !BADLUFTIG.has(b.art)), ...BROCKEN, ...HINDERNISSE, ...MASCHINENTEILE].filter((f) => Math.max(f.b, f.t) >= BREIT && f.dicke >= HOCH),
];

/** Über dem Spinnentunnel, in Bildhöhen: erst eben, dann fällt seine Decke mit dem Boden, hier in Stufen. Jede ist so tief wie an ihrem tieferen Ende, und es sind viele, sonst bliebe der Kamera auf der Rampe kein Platz hinter dem Kopf. */
export const GANGDECKE: readonly Flaeche[] = [[VERBINDUNG.x0, TUNNELKNICK] as const, ...Array.from({ length: 16 }, (_, i) => [0, 1].map((e) => TUNNELKNICK + ((VERBINDUNG.x1 - TUNNELKNICK) * (i + e)) / 16) as [number, number])].map(([a, b], i): Flaeche => {
  const { z0, z1, hoch } = VERBINDUNG, y = 12;
  return { id: `gangdecke-${i}`, x: (a + b) / 2, z: (z0 + z1) / 2, b: b - a, t: z1 - z0, y, dicke: y - hoch + tunneltiefe(b) };
});

/** Der Anteil der Strecke von `auge` nach `nach`, den die Kamera nach hinten kommt, bevor etwas sie aufhält; 1 ist alles. */
export function freierArm(auge: Punkt3, nach: Punkt3, was: readonly Flaeche[] = HAELT_AUF): number {
  const d = [nach.x - auge.x, nach.y - auge.y, nach.z - auge.z] as const;
  let frei = 1;
  for (const f of was) {
    const abstand = [Math.abs(auge.x - f.x) - f.b / 2, Math.max(auge.y - f.y, unterkante(f) - auge.y), Math.abs(auge.z - f.z) - f.t / 2] as const, neben = Math.max(...abstand);
    // Steckt er selbst darin (im Mauseloch, unter der Leiter), hält es niemanden auf. Lehnt er daran, zählt nur, was dahinterliegt.
    if (neben <= 0) continue;
    const luft = Math.min(ARMLUFT, neben * 0.98), mitte = [f.x, (f.y + unterkante(f)) / 2, f.z] as const, halb = [f.b / 2, f.dicke / 2, f.t / 2] as const, von = [auge.x, auge.y, auge.z] as const;
    let ab = 0, bis = frei;
    for (let e = 0; e < 3 && ab < bis; e++) {
      const s = von[e]! - mitte[e]!, w = halb[e]! + luft;
      if (Math.abs(d[e]!) < 1e-9) { if (Math.abs(s) >= w) bis = -1; continue; }
      const a = (-w - s) / d[e]!, b = (w - s) / d[e]!;
      ab = Math.max(ab, Math.min(a, b)); bis = Math.min(bis, Math.max(a, b));
    }
    if (ab < bis) frei = ab;
  }
  return frei;
}
