/** Teil „Ameisen“ des Wildgartens, zusammen für Vorrat und Szene. */
import { Group } from 'three';

import type { Bauart } from '../../../modelle/schnittstellen';
import { baueAmeisenstadt, type Ameisenstadt } from './ameisenstadt';
import { baueStrassen, type Ameisenstrassen } from './ameisenstrasse';

export interface Ameisenmodell { gruppe: Group; stadt: Ameisenstadt; strassen: Ameisenstrassen; entsorgen: () => void }
export function baueAmeisen(a: Bauart): Ameisenmodell {
  const gruppe = new Group(), stadt = baueAmeisenstadt(a), strassen = baueStrassen(a);
  gruppe.name = 'ameisen'; gruppe.add(stadt.gruppe, strassen.gruppe);
  return { gruppe, stadt, strassen, entsorgen() { stadt.entsorgen(); strassen.entsorgen(); } };
}
