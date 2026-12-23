/**
 * Woher die Bastelteile kommen: vier Klappen in den Wänden, der Zug auf seinem Gleis, der Kaugummiautomat,
 * dazu die Päckchen und Knöpfe, die in der Arena liegen.
 *
 * Alles steckt mit Absicht in EINEM Modell. Einzeln gebaut kostete jedes Päckchen und jeder Knopf drei
 * Zeichenaufrufe (stil-haus.ts), und schon zehn davon fräßen die Hälfte dessen, was am Handy fürs ganze Bild
 * erlaubt ist. So sind es drei für alles zusammen; was sich bewegt, hängt an Gelenken.
 *
 * Das Modell weiß nichts über Regeln und Uhren: Der Aufrufer sagt, was gilt, hier wird es nur gezeigt.
 */
import { Group, Matrix4, Vector3, type Bone } from 'three';

import type { Bauart, Modell } from '../../modelle/schnittstellen';
import { amBoden, Bastler, FARBE, FLECK, klemme, lage, schnitt, wuerfel, type Anstrich, type P2 } from '../../modelle/stil-haus';
import { ARENA, EBENE } from './arena';

// ---------------------------------------------------------------- Maße
// Dieselben Zahlen führt jagd/arena.ts in @brauweg/schuhkarton-kern, siehe den Hinweis in arena.ts.

/** Mitte der Unterkante; `dreh` zeigt in die Arena hinein. */
export const KLAPPEN = [
  { x: 6, y: EBENE.e1, z: 0, dreh: 0 },
  { x: 18, y: EBENE.e1, z: 0, dreh: 0 },
  { x: 0, y: EBENE.e0, z: 6, dreh: Math.PI / 2 },
  { x: ARENA.b, y: EBENE.e0, z: 6, dreh: -Math.PI / 2 },
] as const;
/** `r` rundet die Ecken aus: Um eine scharfe Ecke käme kein Wagen herum. */
export const GLEIS = { x0: 2, x1: 22, z0: 3.5, z1: 9, r: 1.2 } as const;
export const BAHNHOF = { x: 12, z: 9 } as const;
export const AUTOMAT = { x: 23, y: EBENE.e1, z: 4 } as const;
export const WAGEN = 3;
/** Abstand der Mitten im Zug, entlang des Gleises gemessen. */
export const WAGENABSTAND = 1.55;
const OEFFNEN = 0.8;

const { x0: X0, x1: X1, z0: Z0, z1: Z1, r: R } = GLEIS;
const GERADEN = [X1 - X0 - 2 * R, Z1 - Z0 - 2 * R] as const, BOGEN = (Math.PI / 2) * R;
/** Länge einer ganzen Runde. */
export const GLEISLAENGE = 2 * (GERADEN[0] + GERADEN[1] + 2 * BOGEN);

export interface Gleisort { x: number; z: number; /** Drehung um y, unter der eine Figur mit Blick nach +z in Fahrtrichtung schaut. */ dreh: number }
/** Ort auf dem Gleis, `s` Meter ab der hinteren linken Ecke, zuerst nach rechts. Läuft über das Ende hinaus weiter. */
export function gleisort(s: number): Gleisort {
  let rest = ((s % GLEISLAENGE) + GLEISLAENGE) % GLEISLAENGE;
  const ecken = [[X1 - R, Z0 + R], [X1 - R, Z1 - R], [X0 + R, Z1 - R], [X0 + R, Z0 + R]] as const;
  for (let i = 0; i < 4; i++) {
    const w = -i * (Math.PI / 2) + Math.PI / 2, dx = Math.sin(w), dz = Math.cos(w), l = GERADEN[i % 2]!, [mx, mz] = ecken[i]!;
    // Vor der Kurve: Der Kurvenmittelpunkt liegt rechts der Fahrt, die Gerade läuft im Abstand R daran vorbei.
    if (rest < l) return { x: mx + dz * R - dx * (l - rest), z: mz - dx * R - dz * (l - rest), dreh: w };
    rest -= l;
    if (rest < BOGEN || i === 3) {
      const v = w - rest / R;
      return { x: mx + Math.cos(v) * R, z: mz - Math.sin(v) * R, dreh: v };
    }
    rest -= BOGEN;
  }
  throw new Error('nicht erreichbar');
}

// ---------------------------------------------------------------- Bauteile

const ROT: Anstrich = { farbe: FARBE.terrakotta, muster: 'stift', linie: 1.2 };
const kreis = (r: number, ecken: number): P2[] => Array.from({ length: ecken }, (_, i): P2 => [Math.cos((i / ecken) * 2 * Math.PI) * r, Math.sin((i / ecken) * 2 * Math.PI) * r]);
const rechteck = (b: number, h: number, y = 0): P2[] => [[-b / 2, y], [b / 2, y], [b / 2, y + h], [-b / 2, y + h]];
const KB = 1.3, KH = 1.25;

/** Rahmen und Schacht einer Klappe, in Wandmaßen. Das Loch ist gemalt: Dahinter ist nur Tisch. */
function klappenrahmen(k: Bastler): void {
  k.bei(lage(0, 0, 0.045), () => {
    k.blatt(rechteck(KB, KH, 0.1), { farbe: FARBE.loch, linie: 1 });
    k.blatt([[-KB / 2, 0.1], [KB / 2, 0.1], [KB / 2 - 0.22, 0.34], [-KB / 2 + 0.22, 0.34]], { farbe: '#6b4a3a', linie: 0.7 }, [], 0.006);
  });
  const holz: Anstrich = { farbe: FARBE.pflaume, muster: 'stift', linie: 1.1 };
  for (const s of [-1, 1]) k.bei(lage(s * (KB / 2 + 0.09), 0, 0.09), () => k.quader(0.18, KH + 0.26, 0.18, holz));
  k.bei(lage(0, KH + 0.1, 0.09), () => k.quader(KB + 0.36, 0.2, 0.2, holz));
  k.bei(lage(0, 0, 0.09), () => k.quader(KB, 0.09, 0.18, holz));
}
/** Die Klappe selbst, Scharnier an der Unterkante bei y = 0; geschlossen steht sie, offen liegt sie als Rampe. */
function klappenblatt(k: Bastler): void {
  k.bei(lage(0, 0, 0.05), () => {
    k.platte(rechteck(KB - 0.04, KH - 0.03), 0.06, { farbe: FARBE.senf, muster: 'stift', linie: 1.2 }, { farbe: FARBE.pappe, muster: 'pappe', linie: 1 }, { muster: 'welle' });
    // Pfeil in die Arena und ein Päckchen: Hier kommt etwas heraus.
    k.zug([[-0.3, 0.3], [0.3, 0.3], [0.3, 0.78], [-0.3, 0.78]], FARBE.tinte, 3, 0.01, true);
    k.zug([[0, 0.3], [0, 0.78]], FARBE.terrakotta, 4, 0.012);
    k.zug([[-0.3, 0.56], [0.3, 0.56]], FARBE.terrakotta, 4, 0.012);
    k.zug([[-0.18, 0.98], [0, 0.8], [0.18, 0.98]], FARBE.terrakotta, 4, 0.012);
    k.bei(lage(0, KH - 0.14, 0.05), () => k.quader(0.3, 0.07, 0.09, { farbe: FARBE.tinte, linie: 0 }));
  });
}
function birne(k: Bastler, an: boolean, kraft = 0): void {
  k.bei(lage(0, KH + 0.3, 0.12), () => {
    k.drehkoerper([[0.13, 0], [0.13, 0.08]], 8, { farbe: FARBE.tinte, linie: 0.6 });
    k.bei(lage(0, 0.2, 0), () => k.kugel(0.17, 8, { farbe: an ? FARBE.lampe : '#cbb58c', licht: an ? [1, 1] : [0, 0], linie: 1 }));
    if (!an) return;
    k.bei(lage(0, 0.2, 0.2), () => k.fleck(FLECK.schein, 1.5, 1.5, '#ffb03a', 0.9, 0.9));
    for (let i = 0; i < 7; i++) {
      const w = (i / 6) * Math.PI;
      k.linie([Math.cos(w) * 0.27, 0.2 + Math.sin(w) * 0.27, 0], [Math.cos(w) * 0.44, 0.2 + Math.sin(w) * 0.44, 0], 3, FARBE.terrakotta);
    }
  });
  // Schein auf dem Boden. Er reicht über die Plattform hinaus, unter der die Klappe liegt: So sieht ihn auch das Alien.
  // Auf dem hellen Gelb von E1 genügt weniger, sonst brennt der Boden aus.
  if (an) k.bei(amBoden(0, 0.035, 1.9), () => k.fleck(FLECK.schein, 1.7, 2.7, '#ffb03a', kraft, kraft));
}

function schleife(k: Bastler, y: number, farbe: string): void {
  for (const s of [-1, 1]) k.schlauch([[0, y, 0], [s * 0.1, y + 0.15, 0.02], [s * 0.24, y + 0.13, 0], [s * 0.2, y + 0.03, 0], [0, y, 0]], 0.03, 4, { farbe, linie: 0.8 });
}
const PB = 0.72, PH = 0.5, PT = 0.6;
function paeckchenZu(k: Bastler, farbe: string, band: string): void {
  k.bei(amBoden(0, 0.02, 0), () => k.fleck(FLECK.kasten, PB / 2 + 0.2, PT / 2 + 0.2, FARBE.tinte, 0.55, 0.55));
  const stoff: Anstrich = { farbe: band, muster: 'stoff', linie: 0.6 };
  k.quader(PB, PH, PT, { farbe, muster: 'stift', linie: 1.2 });
  k.quader(0.13, PH + 0.02, PT + 0.03, stoff);
  k.quader(PB + 0.03, PH + 0.02, 0.13, stoff);
  schleife(k, PH + 0.02, band);
}
/** Offen und leer: vier Seiten auseinandergefallen, das Band liegt daneben. Aus jeder Richtung anders als zu. */
function paeckchenOffen(k: Bastler, farbe: string, band: string): void {
  k.bei(amBoden(0, 0.02, 0), () => k.fleck(FLECK.kasten, PB, PT, FARBE.tinte, 0.4, 0.4));
  k.bei(amBoden(0, 0.03, 0), () => k.blatt([[-PB / 2, -PT / 2], [PB / 2, -PT / 2], [PB / 2, PT / 2], [-PB / 2, PT / 2]], { farbe, muster: 'papier', linie: 1 }));
  for (const [dreh, breit, weit] of [[0, PB, PT / 2], [Math.PI, PB, PT / 2], [Math.PI / 2, PT, PB / 2], [-Math.PI / 2, PT, PB / 2]] as const) {
    k.bei(lage(0, 0.03, 0, dreh), () => k.bei(lage(0, 0, weit, 0, 1.12), () => k.platte([[-breit / 2, 0], [breit / 2, 0], [breit * 0.46, PH], [-breit * 0.46, PH]], 0.025, { farbe, muster: 'stift', linie: 1 }, { farbe: FARBE.creme, muster: 'papier', linie: 1 }, { farbe })));
  }
  k.schlauch([[0.1, 0.06, 0.1], [0.5, 0.08, 0.45], [0.8, 0.05, 0.3], [0.95, 0.05, 0.6]], 0.03, 4, { farbe: band, linie: 0.8 });
}

function knopf(k: Bastler, farbe: string, ecken: number): void {
  // Aufrecht, damit ihn auch ein Mensch aus der Entfernung als Knopf erkennt und nicht als Strich am Boden.
  k.bei(lage(0, 0, -0.045), () => k.platte(kreis(0.26, ecken), -0.09, { farbe, muster: 'stift', linie: 1.2 }, { farbe, muster: 'stift', linie: 1.2 }, { farbe }));
  for (const s of [0, Math.PI]) k.bei(lage(0, 0, 0, s), () => k.bei(lage(0, 0, 0.05), () => {
    k.bogen(0, 0, 0.19, FARBE.creme, 1.6, 0, Math.PI * 2, ecken);
    for (const x of [-0.065, 0.065]) for (const y of [-0.065, 0.065]) k.bei(lage(x, y, 0.004), () => k.blatt(kreis(0.035, 6), { farbe: FARBE.loch }));
  }));
}

function gleise(k: Bastler, fein: boolean): void {
  const schwellen = Math.round(GLEISLAENGE / 0.62);
  for (let i = 0; i < schwellen; i++) {
    const o = gleisort((i / schwellen) * GLEISLAENGE);
    // Streichhölzer, jedes mit rotem Kopf, abwechselnd links und rechts.
    k.bei(lage(o.x, 0.012, o.z, o.dreh + (i % 2) * Math.PI), () => {
      if (!fein) {
        // Flach statt als Holz: achtzig Schwellen sparen so über viertausend Dreiecke, und von oben sieht man es nicht.
        k.bei(amBoden(0, 0.02, 0), () => { k.blatt(rechteck(0.92, 0.12, -0.06), { farbe: FARBE.holz, muster: 'dielen', linie: 0.7 }); k.bei(lage(0.5, 0, 0.004), () => k.blatt(rechteck(0.13, 0.15, -0.075), { farbe: FARBE.terrakotta, linie: 0.6 })); });
        return;
      }
      k.quader(0.92, 0.04, 0.12, { farbe: FARBE.holz, muster: 'dielen', linie: 0.7 });
      k.bei(lage(0.5, 0, 0), () => k.quader(0.13, 0.06, 0.15, { farbe: FARBE.terrakotta, linie: 0.6 }));
    });
  }
  const bogen = fein ? 6 : 4, stuecke = 4 * (1 + bogen);
  const punkte: Gleisort[] = [];
  for (let i = 0, s = 0; i < 4; i++) {
    punkte.push(gleisort(s));
    s += GERADEN[i % 2]!;
    for (let j = 0; j < bogen; j++) punkte.push(gleisort(s + (BOGEN * j) / bogen));
    s += BOGEN;
  }
  for (const seite of [-0.3, 0.3]) for (let i = 0; i < stuecke; i++) {
    const a = punkte[i]!, b = punkte[(i + 1) % stuecke]!;
    const [ax, az, bx, bz] = [a.x + Math.cos(a.dreh) * seite, a.z - Math.sin(a.dreh) * seite, b.x + Math.cos(b.dreh) * seite, b.z - Math.sin(b.dreh) * seite];
    k.bei(lage((ax + bx) / 2, 0.05, (az + bz) / 2, Math.atan2(bx - ax, bz - az)), () => k.quader(0.07, 0.06, Math.hypot(bx - ax, bz - az) + 0.02, { farbe: FARBE.blaugrau, linie: 0.8 }));
  }
}

/** Bahnsteig aus Pappe mit Schild. Flach, damit niemand daran hängen bleibt. */
function bahnhof(k: Bastler, z: () => number): void {
  k.bei(lage(BAHNHOF.x, 0, BAHNHOF.z + 0.85), () => {
    k.quader(3, 0.1, 0.55, { farbe: FARBE.pappeHell, muster: 'pappe', linie: 1.1 }, 0.02, z);
    k.bei(amBoden(0, 0.108, -0.17), () => k.blatt(rechteck(3, 0.12), { farbe: FARBE.creme, linie: 0.6 }));
    k.bei(lage(1.35, 0, 0.05), () => {
      k.drehkoerper([[0.045, 0], [0.045, 1.5], [0, 1.55]], 6, { farbe: FARBE.holz, linie: 0.8 });
      for (const s of [0, Math.PI]) k.bei(lage(0, 1.2, 0, s), () => k.bei(lage(0, 0, 0.05), () => {
        k.blatt(schnitt(-0.46, -0.28, 0.46, 0.28, z, 0.02), { farbe: FARBE.creme, muster: 'papier', linie: 1.2 });
        // Eine kleine Lok als Zeichen, dann braucht das Schild keine Schrift.
        k.zug([[-0.3, -0.1], [0.3, -0.1], [0.3, 0.02], [0.02, 0.02], [0.02, 0.17], [-0.3, 0.17]], FARBE.terrakotta, 2.6, 0.01, true);
        for (const x of [-0.18, 0.16]) k.bogen(x, -0.13, 0.05, FARBE.tinte, 2.4, 0, Math.PI * 2, 7);
      }));
    });
  });
}

const RAD = 0.2;
function lok(k: Bastler, ecken: number): void {
  // Blick nach +z. Kessel aus einer Garnrolle, Führerhaus aus einer Streichholzschachtel, Schlot ein Fingerhut.
  k.bei(lage(0, 0.26, 0), () => k.quader(0.66, 0.12, 1.4, { farbe: FARBE.pflaume, muster: 'stift', linie: 1.1 }));
  k.bei(lage(0, 0.66, -0.14, 0, Math.PI / 2), () => {
    k.drehkoerper([[0, 0], [0.3, 0], [0.3, 0.74], [0.34, 0.76], [0.34, 0.86], [0, 0.86]], ecken, ROT);
    for (const y of [0.22, 0.5]) k.bei(amBoden(0, y, 0), () => k.bogen(0, 0, 0.31, FARBE.creme, 2.4, 0, Math.PI * 2, ecken));
  });
  k.bei(lage(0, 0.66, 0.725), () => { k.blatt(kreis(0.19, 10), { farbe: FARBE.lampe, licht: [0.5, 1], linie: 1.1 }); });
  k.bei(lage(0, 0.38, -0.44), () => k.quader(0.7, 0.8, 0.5, { farbe: FARBE.blaugrau, muster: 'stift', linie: 1.2 }));
  k.bei(lage(0, 1.18, -0.44), () => k.quader(0.84, 0.07, 0.66, { farbe: FARBE.senf, muster: 'stift', linie: 1.1 }));
  for (const s of [-1, 1]) k.bei(lage(s * 0.352, 0.92, -0.44, s * Math.PI / 2), () => k.blatt(kreis(0.13, 8), { farbe: FARBE.creme, linie: 1 }));
  k.bei(lage(0, 0.94, 0.42), () => {
    k.drehkoerper([[0.1, 0], [0.11, 0.2], [0.19, 0.38], [0.14, 0.38], [0, 0.3]], 8, { farbe: FARBE.senf, linie: 1.1 });
    for (const dreh of [0, Math.PI / 2]) k.bei(lage(0, 0.95, 0, dreh), () => k.fleck(FLECK.dampf, 0.4, 0.62, FARBE.creme, 0.75, 0.5));
  });
}
function wagen(k: Bastler, farbe: string): void {
  k.bei(lage(0, 0.26, 0), () => {
    k.quader(0.72, 0.06, 1.2, { farbe: FARBE.pappeHell, muster: 'pappe', linie: 1 });
    const wand: Anstrich = { farbe, muster: 'stift', linie: 1.1 };
    for (const s of [-1, 1]) {
      k.bei(lage(s * 0.35, 0, 0), () => k.quader(0.05, 0.42, 1.2, wand));
      k.bei(lage(0, 0, s * 0.58), () => k.quader(0.66, 0.42, 0.05, wand));
      k.bei(lage(s * 0.378, 0.21, 0, s * Math.PI / 2), () => k.zug([[-0.5, 0], [0.5, 0]], FARBE.creme, 3.4));
    }
    k.linie([0, 0.04, 0.6], [0, 0.04, 0.95], 4, FARBE.tinte);
  });
}
function achse(k: Bastler): void {
  for (const s of [-1, 1]) k.bei(lage(s * 0.31, 0, 0, 0, 0, s * -Math.PI / 2), () => {
    k.drehkoerper([[RAD, 0], [RAD, 0.07], [0, 0.07]], 10, { farbe: FARBE.tinte, linie: 0 });
    k.bei(amBoden(0, 0.075, 0), () => { k.blatt(kreis(RAD * 0.72, 8), { farbe: FARBE.senf }); k.zug([[-0.13, 0], [0.13, 0]], FARBE.tinte, 2.4); k.zug([[0, -0.13], [0, 0.13]], FARBE.tinte, 2.4); });
  });
}
/** Ein Teil als Fracht: Bündel unter einem Tuch mit Schleife. Welches Teil es ist, zeigt erst das Päckchen. */
function fracht(k: Bastler, farbe: string, ecken: number): void {
  k.bei(lage(0, 0.34, 0), () => {
    k.drehkoerper([[0.26, 0], [0.31, 0.2], [0.24, 0.42], [0.07, 0.52], [0.15, 0.66], [0, 0.6]], Math.max(8, ecken - 4), { farbe, muster: 'stoff', linie: 1.1 });
    schleife(k, 0.5, FARBE.senf);
  });
}

const KUGELFARBEN = [FARBE.terrakotta, FARBE.senf, FARBE.blaugrau, FARBE.pflaume, FARBE.blattgruen] as const;
function automatFest(k: Bastler, ecken: number): void {
  k.drehkoerper([[0, 0], [0.55, 0], [0.55, 0.1], [0.36, 0.2], [0.36, 0.34], [0.44, 0.4], [0.5, 1], [0.42, 1.06], [0, 1.06]], ecken, ROT);
  k.bei(lage(0, 1.5, 0), () => {
    k.kugel(0.54, ecken, { farbe: '#dbe8e4', muster: 'papier', linie: 1.3 });
    // Kaugummis als Punkte auf dem Glas: echte Kugeln dahinter kosteten Durchsicht und damit einen Aufruf mehr.
    for (let i = 0; i < 46; i++) {
      const y = -0.9 + (i / 46) * 1.35, w = i * 2.4, r = Math.sqrt(1 - y * y);
      k.bei(lage(Math.sin(w) * r * 0.552, y * 0.552, Math.cos(w) * r * 0.552, w, -Math.asin(y)), () => k.blatt(kreis(0.1, 7), { farbe: KUGELFARBEN[i % 5]!, linie: 0.7 }));
    }
    for (const w of [-0.5, 1.2, 2.9]) k.bei(lage(0, 0, 0, w), () => k.zug([[-0.2, 0.47], [-0.33, 0.38], [-0.42, 0.24]].map(([x, y]): P2 => [x!, y!]), FARBE.weiss, 4, 0.2));
  });
  k.bei(lage(0, 1.98, 0), () => k.drehkoerper([[0.32, 0], [0.32, 0.08], [0.18, 0.17], [0.07, 0.19], [0.09, 0.28], [0, 0.31]], ecken, ROT));
  // Vorn: Schild mit drei Knöpfen als Preis, darunter die Schale.
  k.bei(lage(0, 0.8, 0.49), () => {
    k.blatt(rechteck(0.66, 0.2, -0.02), { farbe: FARBE.creme, muster: 'papier', linie: 1 });
    for (const x of [-0.2, 0, 0.2]) { k.bogen(x, 0.08, 0.065, FARBE.terrakotta, 2.6, 0, Math.PI * 2, 8); k.zug([[x - 0.02, 0.08], [x + 0.02, 0.08]], FARBE.tinte, 2.6); }
  });
  k.bei(lage(0, 0.18, 0.46), () => {
    k.quader(0.42, 0.06, 0.4, { farbe: FARBE.senf, muster: 'stift', linie: 1 });
    for (const s of [-1, 1]) k.bei(lage(s * 0.2, 0.04, 0), () => k.quader(0.04, 0.12, 0.4, { farbe: FARBE.senf, linie: 0.8 }));
    k.bei(lage(0, 0.04, 0.19), () => k.quader(0.42, 0.12, 0.04, { farbe: FARBE.senf, linie: 0.8 }));
    k.bei(lage(0, 0.1, -0.055), () => k.blatt(rechteck(0.3, 0.24), { farbe: FARBE.loch, linie: 1 }));
  });
}
function automatLichter(k: Bastler, gerade: boolean): void {
  for (let i = 0; i < 8; i++) if ((i % 2 === 0) === gerade) {
    const w = (i / 8) * Math.PI * 2;
    k.bei(lage(Math.sin(w) * 0.48, 1.09, Math.cos(w) * 0.48), () => k.kugel(0.075, 6, { farbe: FARBE.lampe, licht: [1, 1], linie: 0.7 }));
  }
  k.bei(lage(0, 1.3, 0.75), () => k.fleck(FLECK.schein, 1.3, 1.3, gerade ? '#ffb03a' : '#ff7a5a', 0.3, 0.3));
}

// ---------------------------------------------------------------- Modell

export type Klappenzustand = 'zu' | 'klappert' | 'auf';
export type Automatzustand = 'steht' | 'rattert' | 'wirft';
/** Ort auf dem Grund, `dreh` um y. Beim Knopf ist y die Fläche, über der er schwebt. */
export interface Ort { x: number; y: number; z: number; dreh?: number }
export interface Zugteil { x: number; z: number; dreh: number }

export interface Nachschubmodell extends Modell {
  /** Reihenfolge wie `KLAPPEN`. Auf und zu gehen sie sichtbar, in 0,8 s. */
  klappe: (nr: number, zustand: Klappenzustand) => void;
  /** `null` nimmt es weg. */
  paeckchen: (nr: number, ort: Ort | null, offen?: boolean) => void;
  /** Lok und drei Wagen in dieser Reihenfolge, jedes mit eigenem Ort (siehe `gleisort`); `null`: kein Zug da. */
  zug: (teile: readonly Zugteil[] | null) => void;
  ladung: (wagen: number, voll: boolean) => void;
  /** `wirft` lässt eine Kapsel in die Schale rollen; dort bleibt sie bis zum nächsten Zustand. */
  automat: (zustand: Automatzustand) => void;
  knopf: (nr: number, ort: Ort | null) => void;
}
export interface Nachschubbauart extends Bauart {
  /** Wie viele davon zugleich in der Arena sein können. */
  paeckchen?: number;
  knoepfe?: number;
}

const WEG = new Matrix4().makeScale(0, 0, 0);

export function baueNachschub({ guete, paeckchen: paeckchenzahl = 8, knoepfe: knopfzahl = 12 }: Nachschubbauart): Nachschubmodell {
  const fein = guete === 'hoch', ecken = fein ? 18 : 10, z = wuerfel(77), gruppe = new Group(), k = new Bastler();
  gruppe.name = 'nachschub';
  const teil = (name: string, bau: () => void, sichtbar = false): Bone => {
    const b = k.gelenk(name);
    if (!sichtbar) b.matrix.copy(WEG);
    k.an(b, bau);
    return b;
  };

  teil('fest', () => {
    gleise(k, fein);
    bahnhof(k, z);
    for (const p of KLAPPEN) k.bei(lage(p.x, p.y, p.z, p.dreh), () => { klappenrahmen(k); birne(k, false); });
    k.bei(amBoden(AUTOMAT.x, AUTOMAT.y + 0.03, AUTOMAT.z), () => k.fleck(FLECK.rund, 0.85, 0.85, FARBE.tinte, 0.6, 0.6));
  }, true);

  const klappen = KLAPPEN.map((p, i) => ({
    ort: lage(p.x, p.y + 0.1, p.z + 0, p.dreh), grund: lage(p.x, p.y, p.z, p.dreh),
    blatt: teil(`klappe${i}`, () => klappenblatt(k), true), licht: teil(`licht${i}`, () => birne(k, true, p.y > 0 ? 0.32 : 0.8)),
    zustand: 'zu' as Klappenzustand, offen: 0, seit: 0,
  }));
  const papiere = [[FARBE.blaugrau, FARBE.creme], [FARBE.terrakotta, FARBE.senf], [FARBE.blattgruen, FARBE.pflaume], [FARBE.pflaume, FARBE.blattgruen]] as const;
  const paeckchen = Array.from({ length: paeckchenzahl }, (_, i) => {
    const [farbe, band] = papiere[i % papiere.length]!;
    return { zu: teil(`paeckchen${i}`, () => paeckchenZu(k, farbe, band)), offen: teil(`leer${i}`, () => paeckchenOffen(k, farbe, band)) };
  });
  const wagenfarben = [FARBE.blaugrau, FARBE.blattgruen, FARBE.senf], tuecher = [FARBE.terrakotta, FARBE.pflaume, FARBE.creme];
  const zug = Array.from({ length: WAGEN + 1 }, (_, i) => ({
    kasten: teil(`zug${i}`, () => {
      if (i === 0) lok(k, ecken); else wagen(k, wagenfarben[i - 1]!);
      k.bei(amBoden(0, 0.09, 0), () => k.fleck(FLECK.kasten, 0.6, 0.85, FARBE.tinte, 0.55, 0.55));
    }),
    achsen: [0.42, -0.42].map((vor) => ({ vor, bone: teil(`achse${i}`, () => achse(k)) })),
    fracht: i === 0 ? null : teil(`fracht${i}`, () => fracht(k, tuecher[i - 1]!, ecken)),
    voll: false, ort: null as Zugteil | null, rollt: 0,
  }));
  const automat = teil('automat', () => automatFest(k, ecken), true), kurbel = teil('kurbel', () => {
    k.drehkoerper([[0.13, 0], [0.13, 0.05], [0, 0.06]], 8, { farbe: FARBE.senf, linie: 0.9 });
    k.bei(lage(0, 0.05, 0), () => k.quader(0.34, 0.06, 0.07, { farbe: FARBE.creme, linie: 0.9 }));
  }, true);
  const blinker = [teil('blink0', () => automatLichter(k, true)), teil('blink1', () => automatLichter(k, false))];
  const kapsel = teil('kapsel', () => k.kugel(0.13, 8, { farbe: FARBE.pflaume, muster: 'stift', linie: 1 }));
  const knoepfe = Array.from({ length: knopfzahl }, (_, i) => ({
    bone: teil(`knopf${i}`, () => knopf(k, KUGELFARBEN[i % 5]!, fein ? 14 : 10)), ort: null as Ort | null,
  }));
  const knopfschatten = knoepfe.map((_, i) => teil(`knopfschatten${i}`, () => k.bei(amBoden(0, 0.03, 0), () => k.fleck(FLECK.rund, 0.32, 0.22, FARBE.tinte, 0.55, 0.55))));
  const { uniformen, entsorgen } = k.fertig(gruppe, guete);

  let zeit = 0, stand: Automatzustand = 'steht', seit = 0;
  const m = new Matrix4(), v = new Vector3();
  // Nach vorn und zur Stegmitte gedreht: So sehen ihn das Alien und wer über den Steg kommt.
  const sockel = lage(AUTOMAT.x, AUTOMAT.y, AUTOMAT.z, -0.75);

  function stelleKlappe(p: (typeof klappen)[number]): void {
    const weich = p.offen * p.offen * (3 - 2 * p.offen);
    // Zwei Schläge je Sekunde mit Pause dazwischen: Dauerzittern liest man als Bildfehler, Klopfen als „da kommt etwas“.
    const takt = (p.seit * 2) % 1, klopfen = p.zustand === 'klappert' ? Math.abs(Math.sin(p.seit * 38)) * 0.2 * Math.max(0, 1 - takt * 1.7) : 0;
    p.blatt.matrix.copy(p.ort).multiply(m.makeRotationX(weich * 1.5 + klopfen));
    const an = p.zustand === 'auf' || (p.zustand === 'klappert' && takt < 0.6);
    p.licht.matrix.copy(an ? p.grund : WEG);
  }
  function stelleAutomat(): void {
    const an = stand !== 'steht', wackel = stand === 'rattert' ? 1 : 0;
    automat.matrix.copy(sockel).multiply(m.makeRotationZ(Math.sin(zeit * 47) * 0.035 * wackel)).multiply(m.makeTranslation(0, Math.abs(Math.sin(zeit * 31)) * 0.05 * wackel, 0));
    kurbel.matrix.copy(automat.matrix).multiply(m.makeTranslation(0, 0.62, 0.46)).multiply(m.makeRotationX(Math.PI / 2)).multiply(m.makeRotationY(stand === 'rattert' ? -seit * Math.PI : 0));
    const gerade = Math.floor(zeit * 7) % 2 === 0;
    blinker.forEach((b, i) => b.matrix.copy(an && gerade === (i === 0) ? automat.matrix : WEG));
    if (stand !== 'wirft') { kapsel.matrix.copy(WEG); return; }
    const t = klemme(seit / 0.45), hops = Math.abs(Math.sin(t * Math.PI * 2)) * 0.12 * (1 - t);
    kapsel.matrix.copy(sockel).multiply(m.makeTranslation(0, 0.37 + (1 - t) * 0.08 + hops, 0.36 + t * 0.13)).multiply(m.makeRotationX(t * 5));
  }
  function stelleKnopf(i: number): void {
    const { bone, ort } = knoepfe[i]!;
    if (!ort) { bone.matrix.copy(WEG); knopfschatten[i]!.matrix.copy(WEG); return; }
    bone.matrix.makeRotationY((ort.dreh ?? 0) + zeit * 1.6 + i).setPosition(ort.x, ort.y + 0.42 + Math.sin(zeit * 2.2 + i) * 0.05, ort.z);
    knopfschatten[i]!.matrix.makeTranslation(ort.x, ort.y, ort.z);
  }
  function stelleZugteil(t: (typeof zug)[number]): void {
    if (!t.ort) { for (const b of [t.kasten, t.fracht, ...t.achsen.map((a) => a.bone)]) b?.matrix.copy(WEG); return; }
    t.kasten.matrix.makeRotationY(t.ort.dreh).setPosition(t.ort.x, 0, t.ort.z);
    t.fracht?.matrix.copy(t.voll ? t.kasten.matrix : WEG);
    for (const a of t.achsen) a.bone.matrix.copy(t.kasten.matrix).multiply(m.makeTranslation(0, 0.08 + RAD, a.vor)).multiply(m.makeRotationX(t.rollt / RAD));
  }
  klappen.forEach(stelleKlappe);
  stelleAutomat();

  return {
    gruppe,
    klappe(nr, zustand) {
      const p = klappen[nr];
      if (!p || p.zustand === zustand) return;
      p.zustand = zustand; p.seit = 0;
      stelleKlappe(p);
    },
    paeckchen(nr, ort, offen = false) {
      const p = paeckchen[nr];
      if (!p) return;
      if (ort) m.makeRotationY(ort.dreh ?? 0).setPosition(ort.x, ort.y, ort.z); else m.copy(WEG);
      p.zu.matrix.copy(offen ? WEG : m);
      p.offen.matrix.copy(offen ? m : WEG);
    },
    zug(teile) {
      zug.forEach((t, i) => {
        const neu = teile?.[i] ?? null;
        // Die Räder drehen sich so weit, wie das Teil gefahren ist. Ein Sprung, etwa beim Beitreten, dreht nichts.
        if (neu && t.ort) { const weg = Math.hypot(neu.x - t.ort.x, neu.z - t.ort.z); if (weg < 1) t.rollt = (t.rollt + weg) % (Math.PI * 2 * RAD); }
        t.ort = neu && { x: neu.x, z: neu.z, dreh: neu.dreh };
        stelleZugteil(t);
      });
    },
    ladung(nr, voll) {
      const t = zug[nr + 1];
      if (!t) return;
      t.voll = voll;
      stelleZugteil(t);
    },
    automat(zustand) {
      if (zustand === stand) return;
      stand = zustand; seit = 0;
      stelleAutomat();
    },
    knopf(nr, ort) {
      const p = knoepfe[nr];
      if (!p) return;
      p.ort = ort && { ...ort };
      stelleKnopf(nr);
    },
    aktualisieren(dt) {
      zeit += dt; seit += dt;
      uniformen.uZeit.value += dt;
      for (const p of klappen) {
        p.seit += dt;
        p.offen = klemme(p.offen + ((p.zustand === 'auf' ? 1 : -1) * dt) / OEFFNEN);
        stelleKlappe(p);
      }
      stelleAutomat();
      knoepfe.forEach((p, i) => { if (p.ort) stelleKnopf(i); });
    },
    entsorgen,
  };
}
