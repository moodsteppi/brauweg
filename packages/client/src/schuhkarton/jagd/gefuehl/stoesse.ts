/**
 * Rütteln auf Zuruf, für Szenen, die einen Augenblick zeigen, den der Server nicht meldet:
 *
 *     ruettle('einschlag');        // volle Kraft
 *     ruettle('beben', 0.5);       // halb so stark, etwa weil es weiter weg ist
 *
 * Der Schalter im Menü, das Gerät (Handy oder Controller) und die Obergrenze gelten auch hier; mehr ist nicht zu tun. Was als Ereignis aus dem Kern
 * kommt, gehört nicht hierher, sondern als Zeile in zuordnung.ts.
 */
import { spuere } from '../../oberflaeche/fuehlbar';
import { gedaempft, STOESSE, type Stossname } from './zuordnung';

export function ruettle(was: Stossname, kraft = 1): void {
  if (kraft > 0.05) spuere(kraft < 1 ? gedaempft(STOESSE[was], kraft) : STOESSE[was]);
}
