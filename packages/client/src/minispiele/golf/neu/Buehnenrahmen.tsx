/**
 * DIE EINE STELLE, an der die Oberfläche die 3D-Bühne (Paket B) einhängt.
 *
 * Partie und Probe der Oberfläche kennen nur diesen Rahmen. Die Bühne selbst
 * wird ausschließlich über ihre Props benutzt (`quelle karte sitz farben
 * namen ziel`); ändert sich dort etwas, ändert sich diese Datei — und sonst
 * keine.
 *
 * **Kulisse und Türme** reicht heute noch der Aufrufer in die Bühne. Künftig
 * holt sie sich beides selbst aus `karte.kurs` (docs/GOLF-NEU-UMSETZUNG.md,
 * Paket B, `kulisseFuer`). Bis dahin bekommt die Probebahn „Das Burgtor"
 * ihre gebaute Kulisse und jede andere Bahn eine leere: Die Bühne bleibt
 * spielbar, nur steht außen herum nichts.
 *
 * **Diese Datei zieht `three` nach** (rund 900 kB). Sie wird deshalb nur
 * über `lazy` geladen (Partie.tsx) — wer im Einstieg steht, lädt sie nicht,
 * und Tests ersetzen sie durch eine Attrappe.
 */

import { Canvas } from '@react-three/fiber';

import type { Karte } from '../karte';
import { Buehne, type Zielwissen } from './Buehne';
import { BURGTOR, BURGTOR_KULISSE, BURGTOR_TUERME } from './probe-bahn';
import type { Buehnenquelle } from './quelle';
import type { Kulisse } from './Umgebung';

const LEERE_KULISSE: Kulisse = { teile: [], zuschauer: [], fahnen: [], wimpel: [] };
const KEINE_TUERME: readonly { x: number; y: number }[] = [];

export interface BuehnenrahmenProps {
  quelle: Buehnenquelle;
  /** Die Bahn des laufenden Lochs. */
  karte: Karte;
  /**
   * Der Lochindex. Je Loch baut die Bühne neu auf (sie verlangt dafür einen
   * neuen `key`) — aber nur die Bühne: Die Leinwand bleibt dieselbe. Eine
   * neue Leinwand je Loch wäre je Loch ein neuer WebGL-Kontext, und davon
   * verträgt ein Handy nur wenige („Context Lost", CLAUDE.md).
   */
  loch: number;
  sitz: number;
  farben: readonly string[];
  namen: readonly string[];
  ziel: React.MutableRefObject<Zielwissen>;
}

export default function Buehnenrahmen({ quelle, karte, loch, sitz, farben, namen, ziel }: BuehnenrahmenProps): React.JSX.Element {
  const eigeneKulisse = karte.id === BURGTOR.id;

  // Das `resize` nach dem Aufbau (CLAUDE.md, WebGL-Leinwand) feuert die Bühne selbst.
  return (
    <Canvas shadows dpr={[1, 2]} camera={{ fov: 68, near: 0.1, far: 260, position: [karte.breite / 2, 9, karte.hoehe + 8] }}>
      <Buehne
        key={`${loch}:${karte.id}`}
        quelle={quelle}
        karte={karte}
        kulisse={eigeneKulisse ? BURGTOR_KULISSE : LEERE_KULISSE}
        tuerme={eigeneKulisse ? BURGTOR_TUERME : KEINE_TUERME}
        sitz={sitz}
        farben={farben}
        namen={namen}
        ziel={ziel}
      />
    </Canvas>
  );
}
