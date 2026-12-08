import { useRef, useState } from 'react';

import { padName } from '../../eingabe/belegung';
import { FAMILIEN_NAME, beitrittsKnoepfe, padFamilie, usePadSchleife, type PadFamilie } from '../../eingabe/pads';

/**
 * Controller am Fernseher treten dem Kartrennen bei wie an der Konsole
 * (Robin, 07.12.2026): A drücken = mitfahren, B = wieder raus. Sie brauchen
 * keinen Platz im Raum — gelesen werden sie direkt am Fernseher (KartArena).
 *
 * Jeder verbundene Controller steht als eigene Zeile da (Robin, 07.12.: mit
 * zwei Controllern an einem PC kam nur einer rein, und niemand sah, ob der
 * Browser den zweiten überhaupt kennt). Ein Controller taucht erst nach dem
 * ersten Tastendruck auf — das ist Absicht des Browsers.
 */
type Verbunden = { index: number; familie: PadFamilie };

export function PadBeitritt({ pads, setzen, frei }: { pads: readonly number[]; setzen(p: number[]): void; frei: number }): React.JSX.Element {
  const vorher = useRef(new Map<number, { a: boolean; b: boolean }>());
  const [verbunden, setVerbunden] = useState<Verbunden[]>([]);
  const verbundenSchluessel = useRef('');
  // Der Stand für die Schleife: Ein zweiter Controller, der im selben Bild drückt wie der erste,
  // darf dessen Beitritt nicht mit einer veralteten Liste überschreiben — darum wird hier
  // weitergezählt, statt bis zum nächsten Rendern auf die Eigenschaften zu warten.
  const stand = useRef({ pads, frei });
  stand.current = { pads, frei };

  usePadSchleife(true, (liste) => {
    const jetzt = liste.map((p) => ({ index: p.index, familie: padFamilie(p.id) }));
    const schluessel = jetzt.map((v) => `${v.index}:${v.familie}`).join(',');
    if (schluessel !== verbundenSchluessel.current) {
      verbundenSchluessel.current = schluessel;
      setVerbunden(jetzt);
    }
    let dabei = [...stand.current.pads];
    let platz = stand.current.frei;
    let geaendert = false;
    // Wer die Verbindung verliert, fährt nicht mit — sonst zählte der Start einen leeren Platz mit.
    const weg = dabei.filter((i) => !liste.some((p) => p.index === i));
    if (weg.length) {
      dabei = dabei.filter((i) => !weg.includes(i));
      platz += weg.length;
      geaendert = true;
    }
    for (const p of liste) {
      const k = beitrittsKnoepfe(padFamilie(p.id));
      const a = k.rein.some((n) => !!p.buttons[n]?.pressed);
      const b = k.raus.some((n) => !!p.buttons[n]?.pressed);
      const alt = vorher.current.get(p.index) ?? { a: false, b: false };
      if (a && !alt.a && !dabei.includes(p.index) && platz > 0) {
        dabei = [...dabei, p.index];
        platz -= 1;
        geaendert = true;
      }
      if (b && !alt.b && dabei.includes(p.index)) {
        dabei = dabei.filter((i) => i !== p.index);
        platz += 1;
        geaendert = true;
      }
      vorher.current.set(p.index, { a, b });
    }
    if (geaendert) {
      stand.current = { pads: dabei, frei: platz };
      setzen(dabei);
    }
  });

  const zeilen = [
    ...pads.map((i) => verbunden.find((v) => v.index === i) ?? { index: i, familie: 'andere' as PadFamilie }),
    ...verbunden.filter((v) => !pads.includes(v.index)),
  ];

  // Die Hinweise mit den Knöpfen des ersten Controllers: Switch hat A rechts und X oben, PlayStation ✕ und △.
  const erste = verbunden[0]?.familie ?? 'xbox';
  const reinName = beitrittsKnoepfe(erste).reinName;
  const startName = padName({ knopf: 3 }, erste);

  return (
    <div className="bb-moduswahl br-padbeitritt" data-pad-spiel="beitritt">
      <span className="br-kicker">CONTROLLER AM FERNSEHER</span>
      {zeilen.length > 0 && (
        <ul className="br-padliste">
          {zeilen.map((v) => {
            const nr = pads.indexOf(v.index);
            const k = beitrittsKnoepfe(v.familie);
            return (
              <li key={v.index} data-dabei={nr >= 0 || undefined}>
                <span>
                  🎮 {nr >= 0 ? `Controller ${nr + 1}` : FAMILIEN_NAME[v.familie]}
                  {nr >= 0 && v.familie !== 'andere' && <small> · {FAMILIEN_NAME[v.familie]}</small>}
                </span>
                <b>{nr >= 0 ? `fährt mit (${k.rausName} = raus)` : frei > 0 ? `${k.reinName} drücken` : 'kein Platz frei'}</b>
              </li>
            );
          })}
        </ul>
      )}
      <p className="br-leise">
        {frei <= 0 && !pads.length
          ? 'Alle vier Plätze sind belegt.'
          : verbunden.length > pads.length
            ? `Drück ${reinName} auf jedem Controller, der mitfahren soll. Jeder Controller fährt ein eigenes Kart.`
            : pads.length > 0
              ? `Alle dabei? ${startName} startet das Rennen.`
            : 'Xbox-, PlayStation- oder Switch-Controller per Bluetooth oder USB verbinden und auf jedem eine Taste drücken — erst dann zeigt der Browser ihn.'}
      </p>
    </div>
  );
}
