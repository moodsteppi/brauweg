/**
 * Brosiedler-Oberfläche: Wohin führt „beheben“? Aus einer Ursache (fehlende
 * Ware, fehlender Dienst, fehlender Baustoff) wird ein Sprung — das Gebäude,
 * das sie liefert, oder der Händler.
 *
 * Seit dem 29.11.2026. Der Prüfer: „Bei der Kapelle erfährt man, dass fünf
 * Bretter fehlen“ — aber nicht, wo Bretter herkommen. Die Antwort steht im
 * Katalog (wer stellt was her), deshalb ist das hier ein Nachschlagen und
 * keine zweite Regel: Ob gebaut werden darf, entscheidet weiter der Kern.
 */

import { GEBAEUDE, GEBAEUDE_IDS, type BedarfGrund, type Dienst, type GebaeudeId, type Sicht, type Ware } from '../kern';

/** Das Gebäude, das eine Ware herstellt (ohne Kampf- und Aufstiegsgebäude), oder null. */
export function erzeugerVon(ware: Ware): GebaeudeId | null {
  return GEBAEUDE_IDS.find((id) => GEBAEUDE[id].betrieb?.ware === ware && GEBAEUDE[id].baubar) ?? null;
}

/** Das Gebäude, das einen Dienst leistet. */
export function dienstGebaeude(dienst: Dienst): GebaeudeId | null {
  return GEBAEUDE_IDS.find((id) => GEBAEUDE[id].dienst?.dienst === dienst) ?? null;
}

export type Sprung =
  | { art: 'bauen'; gebaeude: GebaeudeId }
  | { art: 'strasse' }
  | { art: 'haendler'; ware: Ware };

/**
 * Was ein offenes Bedürfnis behebt. Fehlt der Markt, hilft ein Markt; fehlt
 * die Ware, ihr Betrieb (oder der Händler, wenn der Betrieb noch gesperrt
 * ist); einem Dienst ohne Straße eine Straße; einem stillgelegten oder zu
 * fernen ein weiterer.
 */
export function behebe(b: { art: 'ware' | 'dienst'; id: Ware | Dienst; grund: BedarfGrund | null }, sicht: Pick<Sicht, 'eigen'>): Sprung[] {
  const frei = new Set(sicht.eigen.freigeschaltet);
  const bau = (g: GebaeudeId | null): Sprung[] => (g && frei.has(g) ? [{ art: 'bauen', gebaeude: g }] : []);
  switch (b.grund) {
    case null:
      return [];
    case 'kein_markt':
      return bau('marktplatz');
    case 'keine_strasse':
      return [{ art: 'strasse' }];
    case 'nicht_hergestellt':
    case 'lager_leer':
      return [...bau(erzeugerVon(b.id as Ware)), { art: 'haendler', ware: b.id as Ware }];
    default:
      return bau(dienstGebaeude(b.id as Dienst));
  }
}
