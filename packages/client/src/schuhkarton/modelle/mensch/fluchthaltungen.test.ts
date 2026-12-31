/** Die Haltungen der Fluchtfilme an den fertigen Figuren. Was für alle Zustände gilt (Boden, Zahlen, Übergänge), prüft mensch.test.ts. */
import { SKINS } from '@brauweg/schuhkarton-kern/jagd/skins';
import { Vector3 } from 'three';
import { expect, it } from 'vitest';

import { baueMensch } from '../mensch';
import { GRIFFHOEHE } from './fluchthaltungen';

it('wer hängt, hat die Hände am Griff, ob mit langen Armen oder mit kurzen', () => {
  for (const farbe of SKINS) {
    const m = baueMensch({ farbe, guete: 'niedrig' });
    m.zustand('haengt_dran', 0);
    for (let i = 0; i < 6; i++) {
      for (let n = 0; n < 20; n++) m.aktualisieren(1 / 60);
      m.gruppe.updateMatrixWorld(true);
      for (const name of ['handL', 'handR']) expect(Math.abs(new Vector3().setFromMatrixPosition(m.gruppe.getObjectByName(name)!.matrixWorld).y - GRIFFHOEHE), `Figur ${farbe}, ${name}`).toBeLessThan(0.03);
    }
    m.entsorgen();
  }
});
