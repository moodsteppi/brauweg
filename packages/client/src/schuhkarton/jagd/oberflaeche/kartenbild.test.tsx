/** Die Karte gezeichnet: Was man immer darauf sehen soll, darf in keiner Lage fehlen. */
import { LOECHER, TUNNEL } from '@brauweg/schuhkarton-kern/jagd/tunnel';
import { render } from '@testing-library/react';
import { expect, it } from 'vitest';

import { frischeSicht, stelle } from '../proben/spielbilder';
import { Kartenbild, kartenlage } from './Minikarte';

it.each([
  ['im Haus', { x: 14, y: 0, z: 17 }], ['unter dem Boden', { x: 14, y: -2.2, z: 17 }], ['im Garten', { x: 30, y: 0, z: -4 }],
])('die Tunnel stehen immer darauf, klein wie groß: %s', (_, ort) => {
  const s = frischeSicht('mensch');
  stelle(s, ort);
  for (const gross of [false, true]) {
    const { container, unmount } = render(<Kartenbild lage={kartenlage(s, 0)!} weg={[]} kaputt="" gross={gross} />), plan = container.querySelector('[data-tunnel]')!;
    // Jeder Gang zweimal: ein dunkler Rand und darauf die Farbe seines Netzes.
    expect(plan.querySelectorAll('path')).toHaveLength(TUNNEL.length * 2);
    expect(plan.querySelectorAll('circle')).toHaveLength(LOECHER.length);
    unmount();
  }
});
