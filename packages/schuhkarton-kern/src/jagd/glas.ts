/**
 * Die zwei Gläser: von außen aufmachen, von innen mithelfen, irgendwann von selbst aufgehen.
 *
 * NOCH LEER (Aufgabe Fangen). Aktionen: { art: 'tun', an: true } neben einem besetzten Glas: tutAn = { art: 'glas', nr },
 *   zustand 'befreit'. { art: 'zappeln' } von innen verkürzt das Befreien.
 * Schreibt: glaeser (befreier, fortschritt, insassen), Mensch.imGlas/zappeln/unangreifbarBis. Hinaus mit versetze() aus
 *   welt.ts, neben das Glas an eine Stelle, die istFrei() bestätigt. Endgültig Gefangene bleiben drin.
 * Meldet: befreit; `von` ist leer, wenn es nach k.zahlen.glasDauer von selbst aufging. Zahlen: GLASWERTE,
 *   MENSCH.unangreifbar.
 */
import type { Aktion, Kontext, RegelteilFabrik, Teilsicht } from './typen.js';

export const glas: RegelteilFabrik = () => {
  return {
    name: 'glas',
    start(_k: Kontext): void {},
    schritt(_k: Kontext, _dt: number): void {},
    handeln(_k: Kontext, _sitz: number, _aktion: Aktion): boolean { return false; },
    sicht(_k: Kontext): Teilsicht | null { return null; },
  };
};
