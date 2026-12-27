import { BODEN, FEST_GANZ as FEST, INNEN, TIEFE, dingFlaeche, festmacher, flaecheUnter, istFrei, obersteFlaeche } from '../src/jagd/arena.js';
import { menschSchritt, neueLauffigur, type Vorfall } from '../src/jagd/bewegung.js';
import { Runde } from '../src/jagd/runde.js';
import { drehung, zeigerOrt } from '../src/jagd/knackspiele.js';
import type { DingStand, Eingabe, Ereignis, Flaeche, Knackaufgabe, KnackZug, Lauffigur, Punkt, Punkt3, Rechteck, SitzVorgabe } from '../src/jagd/typen.js';
import { menschAnSitz } from '../src/jagd/welt.js';
import { ALIEN, DT, KNACK, MENSCH } from '../src/jagd/werte.js';

export const sitze = (menschen: 1 | 2 | 3, bot = false): SitzVorgabe[] => [
  { rolle: 'alien', name: 'Alien', bot },
  ...Array.from({ length: menschen }, (_, i) => ({ rolle: 'mensch' as const, name: `Mensch ${i + 1}`, bot })),
];
export const runde = (menschen: 1 | 2 | 3 = 2, startwert = 7, bot = false): Runde => new Runde({ startwert, sitze: sitze(menschen, bot) });
/** Das Haus, wie es am Anfang der Runde steht: mit allen Tischen. */
export const HAUS: readonly Flaeche[] = festmacher()(runde().welt);
/** Eine Runde, in der das Alien schon da ist und so bald nichts kaputtgeht. */
export function rundeMitAlien(menschen: 1 | 2 | 3 = 2, startwert = 7): Runde {
  const r = runde(menschen, startwert);
  while (r.welt.alien.pflicht) r.schritt();
  return r;
}
/** Räumt alle Dinge aus dem Weg: für Tests, die freien Boden brauchen. */
export const raeumeAus = (r: Runde): void => { for (const d of r.welt.dinge) d.lage = 'fliegt', d.seit = Infinity; };
export const takte = (r: Runde, n: number): void => { for (let i = 0; i < n; i++) r.schritt(); };
/** Alles, was die Runde bisher gemeldet hat, soweit sie es sich noch merkt. */
export const gemeldet = <A extends Ereignis['art']>(r: Runde, art: A): Extract<Ereignis, { art: A }>[] =>
  (r as unknown as { gemerkt: { ereignis: Ereignis }[] }).gemerkt.map((g) => g.ereignis).filter((e): e is Extract<Ereignis, { art: A }> => e.art === art);

/** Zeigt dorthin: Die Hand kommt von selbst und tut nichts. */
export const zeige = (r: Runde, { x, z }: Punkt): boolean => r.handeln(r.welt.alien.sitz, { art: 'hand', x, z });
/** Tippt dorthin: zugreifen, oder mit voller Hand dort loslassen. */
export const greife = (r: Runde, { x, z }: Punkt): boolean => r.handeln(r.welt.alien.sitz, { art: 'greifen', x, z });
export const schlage = (r: Runde): boolean => r.handeln(r.welt.alien.sitz, { art: 'schlag' });
/** Die Hand steht schon still über der Stelle, in Schwebehöhe. */
export function handUeber(r: Runde, { x, z }: Punkt): void {
  r.welt.alien.hand = { x, y: (obersteFlaeche(x, z, HAUS)?.y ?? 0) + ALIEN.schweben, z };
  zeige(r, { x, z });
}

const ineinander = (a: Rechteck, b: Rechteck): boolean => Math.abs(a.x - b.x) < (a.b + b.b) / 2 - 1e-6 && Math.abs(a.z - b.z) < (a.t + b.t) / 2 - 1e-6;
/** Steht etwas ineinander, auf etwas oder draußen? */
export function falschGestellt(dinge: readonly DingStand[]): string | null {
  const da = dinge.filter((d) => d.lage !== 'gehoben' && d.lage !== 'kaputt').map((d) => dingFlaeche(d.nr, d));
  for (const [i, f] of da.entries()) {
    if (f.x - f.b / 2 < INNEN.x0 || f.x + f.b / 2 > INNEN.x1 || f.z - f.t / 2 < INNEN.z0 || f.z + f.t / 2 > INNEN.z1) return `${f.id} ragt hinaus`;
    const fest = FEST.find((k) => k !== BODEN && ineinander(f, k));
    if (fest) return `${f.id} steht in ${fest.id}`;
    const anderes = da.find((g, j) => j > i && ineinander(f, g));
    if (anderes) return `${f.id} steht in ${anderes.id}`;
  }
  return null;
}

// ---------------------------------------------------------------- Knacken

/** Der nächste richtige Zug, sobald er richtig ist; null = noch warten. */
export function guterZug(a: Knackaufgabe, zeit: number): KnackZug | null {
  switch (a.art) {
    case 'schloss': { const z = zeigerOrt(a, zeit); return z >= a.von && z <= a.bis ? { spiel: 'schloss', um: zeit } : null; }
    case 'hebel': return { spiel: 'hebel', seite: a.dran ?? 'links' };
    case 'pfeile': return { spiel: 'pfeile', richtung: a.folge[a.stelle]! };
    case 'schraube': {
      if (a.haeltSeit === null) return { spiel: 'schraube', haelt: true, um: zeit };
      const w = drehung(a, zeit);
      return w >= a.von && w <= a.bis ? { spiel: 'schraube', haelt: false, um: zeit } : null;
    }
  }
}
/** Ein Zug, der sicher danebengeht. */
export function falscherZug(a: Knackaufgabe, zeit: number): KnackZug {
  switch (a.art) {
    // Hier zählt der Zeitpunkt: Der Aufrufer wartet, bis der Zeiger draußen ist.
    case 'schloss': return { spiel: 'schloss', um: zeit };
    case 'hebel': return { spiel: 'hebel', seite: a.dran === 'links' ? 'rechts' : 'links' };
    case 'pfeile': return { spiel: 'pfeile', richtung: a.folge[a.stelle] === 'hoch' ? 'runter' : 'hoch' };
    case 'schraube': return { spiel: 'schraube', haelt: a.haeltSeit === null, um: zeit };
  }
}
/** Jeder dieser Sitze zieht richtig, sobald er darf, bis `fertig` gilt. Liefert die Takte, die es gedauert hat. */
export function knackeBis(r: Runde, wer: readonly number[], fertig: () => boolean, hoechstens = 1200): number {
  const zuletzt = new Map<number, number>();
  for (let n = 0; n < hoechstens; n++) {
    if (fertig()) return n;
    for (const sitz of wer) {
      const f = menschAnSitz(r.welt, sitz)!, zug = f.knack && guterZug(f.knack.aufgabe, r.welt.zeit);
      if (!f.knack || !zug || r.welt.zeit - (zuletzt.get(sitz) ?? -9) < KNACK[f.knack.aufgabe.art].abstand) continue;
      if (r.handeln(sitz, { art: 'knack', nr: f.knack.nr + 1, zug })) zuletzt.set(sitz, r.welt.zeit);
    }
    r.schritt();
  }
  throw new Error(`Nach ${hoechstens} Takten noch nicht so weit.`);
}

/** Ein Klotz auf dem Boden, zum Dagegenspringen. */
export const klotz = (x: number, z: number, h: number, breite = 2, unten = 0): Flaeche => ({ id: 'klotz', x, z, b: breite, t: breite, y: unten + h, dicke: h });
export const E = (x = 0, z = 0, springen = false): Eingabe => ({ x, z, springen });

/** Spielt eine Figur mit einer Eingabe je Takt durch und sammelt, was geschah. Ohne Tische; wer sie braucht, gibt sie als `zusatz`. */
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
export function fehlerhaft(f: Lauffigur, zusatz: readonly Flaeche[] = [], fest: readonly Flaeche[] = [...FEST, ...zusatz]): string | null {
  for (const [name, wert] of Object.entries(f)) if (typeof wert === 'number' && !Number.isFinite(wert)) return `${name} ist ${wert}`;
  // Im Durchgang führt ihn der Weg durch Wand und Boden.
  if (f.gang) return f.y < -TIEFE - 1e-6 ? `tiefer als der Kriechgang: ${f.y}` : null;
  if (f.y < -1e-6) return `unter dem Boden: ${f.y}`;
  const r = MENSCH.radius - 1e-6;
  if (f.x < INNEN.x0 + r || f.x > INNEN.x1 - r || f.z < INNEN.z0 + r || f.z > INNEN.z1 - r) return `außerhalb: ${f.x} ${f.z}`;
  if (f.amBoden) {
    const boden = flaecheUnter(f.x, f.z, f.y + 1e-3, fest);
    if (!boden || Math.abs(boden.y - f.y) > 1e-3) return `steht auf nichts: ${f.x} ${f.y} ${f.z}`;
  }
  // Am Boden darf der Rand der Figur über eine Stufe ragen, die sie hinaufläuft. Beim Hinunterfallen ist ihr Rand noch kurz über
  // der Kante, bis der nächste Schritt sie danebenschiebt: stufeLuft und ein Takt Fall. Beim Hochfliegen stößt der Rand des Kopfs
  // genauso kurz von unten an eine Tischkante.
  if (!f.hochzug && !(f.vy > 0 && istFrei(f.x, f.y - (f.vy + (MENSCH.schwerkraft * DT) / 2) * DT + 1e-6, f.z, fest)) && !istFrei(f.x, f.y + (f.amBoden ? 0.3 : 0.12 + Math.max(0, -f.vy) * DT), f.z, fest) && !istFrei(f.x, f.y, f.z, fest)) return `steckt in etwas: ${f.x} ${f.y} ${f.z}`;
  return null;
}
