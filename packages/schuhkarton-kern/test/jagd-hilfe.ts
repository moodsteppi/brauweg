import { FEST, INNEN, TIEFE, flaecheUnter, istFrei } from '../src/jagd/arena.js';
import { menschSchritt, neueLauffigur, type Vorfall } from '../src/jagd/bewegung.js';
import { Runde } from '../src/jagd/runde.js';
import type { Eingabe, Flaeche, Lauffigur, Punkt3, SitzVorgabe } from '../src/jagd/typen.js';
import { DT, MENSCH } from '../src/jagd/werte.js';

export const sitze = (menschen: 1 | 2 | 3, bot = false): SitzVorgabe[] => [
  { rolle: 'alien', name: 'Alien', bot },
  ...Array.from({ length: menschen }, (_, i) => ({ rolle: 'mensch' as const, name: `Mensch ${i + 1}`, bot })),
];
export const runde = (menschen: 1 | 2 | 3 = 2, startwert = 7, bot = false): Runde => new Runde({ startwert, sitze: sitze(menschen, bot) });
export const takte = (r: Runde, n: number): void => { for (let i = 0; i < n; i++) r.schritt(); };

/** Ein Klotz auf dem Boden, zum Dagegenspringen. */
export const klotz = (x: number, z: number, h: number, breite = 2, unten = 0): Flaeche => ({ id: 'klotz', x, z, b: breite, t: breite, y: unten + h, dicke: h, deckt: false });
export const E = (x = 0, z = 0, springen = false): Eingabe => ({ x, z, springen });

/** Spielt eine Figur mit einer Eingabe je Takt durch und sammelt, was geschah. */
export function spiele(start: Punkt3 | Lauffigur, n: number, eingabe: (takt: number, f: Lauffigur) => Eingabe, zusatz: readonly Flaeche[] = []): { f: Lauffigur; vorfaelle: Vorfall[]; verlauf: Lauffigur[] } {
  let f = 'zustand' in start ? start : neueLauffigur(start);
  const vorfaelle: Vorfall[] = [], verlauf: Lauffigur[] = [f], fest = [...FEST, ...zusatz];
  for (let i = 0; i < n; i++) {
    const s = menschSchritt(f, eingabe(i, f), DT, fest);
    f = s.figur;
    vorfaelle.push(...s.vorfaelle);
    verlauf.push(f);
  }
  return { f, vorfaelle, verlauf };
}

/** Steckt die Figur in etwas, steht sie unter dem Boden oder außerhalb? Meldet den Grund oder null. */
export function fehlerhaft(f: Lauffigur, zusatz: readonly Flaeche[] = []): string | null {
  for (const [name, wert] of Object.entries(f)) if (typeof wert === 'number' && !Number.isFinite(wert)) return `${name} ist ${wert}`;
  // Im Durchgang führt ihn der Weg durch Wand und Boden.
  if (f.gang) return f.y < -TIEFE - 1e-6 ? `tiefer als der Kriechgang: ${f.y}` : null;
  if (f.y < -1e-6) return `unter dem Boden: ${f.y}`;
  const r = MENSCH.radius - 1e-6, fest = [...FEST, ...zusatz];
  if (f.x < INNEN.x0 + r || f.x > INNEN.x1 - r || f.z < INNEN.z0 + r || f.z > INNEN.z1 - r) return `außerhalb: ${f.x} ${f.z}`;
  if (f.amBoden) {
    const boden = flaecheUnter(f.x, f.z, f.y + 1e-3, fest);
    if (!boden || Math.abs(boden.y - f.y) > 1e-3) return `steht auf nichts: ${f.x} ${f.y} ${f.z}`;
  }
  // Am Boden darf der Rand der Figur über eine Stufe ragen, die sie hinaufläuft. Beim Hinunterfallen ist ihr Rand noch kurz über
  // der Kante, bis der nächste Schritt sie danebenschiebt: stufeLuft und ein Takt Fall.
  if (!f.hochzug && !istFrei(f.x, f.y + (f.amBoden ? 0.3 : 0.12 + Math.max(0, -f.vy) * DT), f.z, fest) && !istFrei(f.x, f.y, f.z, fest)) return `steckt in etwas: ${f.x} ${f.y} ${f.z}`;
  return null;
}
