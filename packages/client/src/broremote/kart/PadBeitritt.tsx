import { useRef, useState } from 'react';

import { usePadSchleife } from '../../eingabe/pads';

/**
 * Controller am Fernseher treten dem Kartrennen bei wie an der Konsole
 * (Robin, 07.12.2026): A drücken = mitfahren, B = wieder raus. Sie brauchen
 * keinen Platz im Raum — gelesen werden sie direkt am Fernseher (KartArena).
 */
export function PadBeitritt({ pads, setzen, frei }: { pads: readonly number[]; setzen(p: number[]): void; frei: number }): React.JSX.Element {
  const vorher = useRef(new Map<number, { a: boolean; b: boolean }>());
  const [verbunden, setVerbunden] = useState(0);
  const stand = useRef({ pads, frei });
  stand.current = { pads, frei };

  usePadSchleife(true, (liste) => {
    if (liste.length !== verbunden) setVerbunden(liste.length);
    for (const p of liste) {
      const a = !!p.buttons[0]?.pressed;
      const b = !!p.buttons[1]?.pressed;
      const alt = vorher.current.get(p.index) ?? { a: false, b: false };
      const { pads: dabei, frei: platz } = stand.current;
      if (a && !alt.a && !dabei.includes(p.index) && platz > 0) setzen([...dabei, p.index]);
      if (b && !alt.b && dabei.includes(p.index)) setzen(dabei.filter((i) => i !== p.index));
      vorher.current.set(p.index, { a, b });
    }
  });

  return (
    <div className="bb-moduswahl br-padbeitritt">
      <span className="br-kicker">CONTROLLER AM FERNSEHER</span>
      {pads.length > 0 && (
        <ul className="br-padliste">
          {pads.map((p, n) => (
            <li key={p}>🎮 Controller {n + 1} fährt mit</li>
          ))}
        </ul>
      )}
      <p className="br-leise">
        {frei <= 0 && !pads.length
          ? 'Alle vier Plätze sind belegt.'
          : verbunden > pads.length
            ? 'Drück A auf dem Controller, um mitzufahren (B = wieder raus).'
            : 'Xbox- oder PlayStation-Controller per Bluetooth oder USB verbinden und A drücken.'}
      </p>
    </div>
  );
}
