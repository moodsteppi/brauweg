/**
 * DIE EINE STELLE, an der die Oberfläche die 3D-Bühne (Paket B) einhängt.
 *
 * Partie und Probe der Oberfläche kennen nur diesen Rahmen. Die Bühne selbst
 * wird ausschließlich über ihre Props benutzt (`quelle karte loch sitz farben
 * namen ziel`, dazu `onBereit` und `onRueckfall`); ändert sich dort etwas,
 * ändert sich diese Datei — und sonst keine.
 *
 * Die Bühne bringt ihre Leinwand selbst mit, baut je Loch nur die Szene neu
 * (nicht die Leinwand — ein neuer WebGL-Kontext je Loch wäre der „Context
 * Lost" aus der CLAUDE.md) und holt Kacheln, Licht und Kulisse aus
 * `karte.kurs`. Ohne WebGL zeigt sie von selbst eine Draufsicht und meldet
 * es über `onRueckfall`.
 *
 * **Diese Datei zieht `three` nach** (rund 900 kB). Sie wird deshalb nur
 * über `lazy` geladen (Partie.tsx) — wer im Einstieg steht, lädt sie nicht,
 * und Tests ersetzen sie durch eine Attrappe.
 */

import type { Karte } from '../karte';
import { Buehne, type Rueckfallgrund, type Zielwissen } from './Buehne';
import type { Buehnenquelle } from './quelle';

export interface BuehnenrahmenProps {
  quelle: Buehnenquelle;
  /** Die Bahn des laufenden Lochs. */
  karte: Karte;
  /** Der Lochindex — wechselt er, baut die Bühne ihre Szene neu auf. */
  loch: number;
  sitz: number;
  farben: readonly string[];
  namen: readonly string[];
  ziel: React.MutableRefObject<Zielwissen>;
  /** Die Modelle des Kurses sind geladen — das Ladebild kann weg. */
  onBereit?: () => void;
  /** Die Bühne zeigt die Draufsicht statt 3D (kein WebGL, Kontext verloren) — `null`: wieder 3D. */
  onRueckfall?: (grund: Rueckfallgrund | null) => void;
}

export default function Buehnenrahmen(props: BuehnenrahmenProps): React.JSX.Element {
  return (
    <Buehne
      quelle={props.quelle}
      karte={props.karte}
      loch={props.loch}
      sitz={props.sitz}
      farben={props.farben}
      namen={props.namen}
      ziel={props.ziel}
      onBereit={props.onBereit}
      onRueckfall={props.onRueckfall}
    />
  );
}
