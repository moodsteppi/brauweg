/**
 * Was vom Nebenraum zu sehen ist, während das Alien seine Pflicht hat: der Lichtschein der offenen Tür an der
 * Wand, darin ein Schatten je Anlass, Dampf, und beim Zurückkommen zuerst der Schatten des Aliens.
 *
 * Alle x zählen ab der Mitte des Sitzplatzes. Alles liegt flach vor dem Regal, das hinter dem Alien steht. Schattenrisse und Licht brauchen Deckkraft
 * unter 1, die das Netz des Aliens nicht hat: deshalb EIN eigenes kleines Netz, ein Zeichenaufruf, und nur
 * solange es etwas zu zeigen gibt.
 *
 * Die Ecken werden je Bild auf dem Prozessor gesetzt. Es sind rund 250, und so lassen sich Schatten am Rand des
 * Lichtscheins abschneiden: Außerhalb gibt es kein Licht, das er wegnehmen könnte.
 */
import { BufferAttribute, BufferGeometry, Color, DoubleSide, DynamicDrawUsage, Mesh, MeshBasicMaterial, ShapeUtils, Vector2, type Object3D } from 'three';

import { FARBE, farbe } from './farben';
import { klemme, stufe } from './netz';
import type { Pflichtbild } from './pflicht';
import { SITZ_ARENA } from './sitz';

type P = readonly [number, number];

/** Wand hinter dem Alien; das Regal des Zimmers beginnt bei z = 51. */
export const WAND_Z = 50.6;
/**
 * Lichtschein der Tür: schräg verzogen, denn das Licht kommt von der Seite. Rechts endet er vor dem Fenster, oben
 * vor der Regalkante; links bleibt Platz, damit der leere Stuhl nicht alles verdeckt.
 */
const SCHEIN: readonly P[] = [[-24, -6], [12, -6], [12, 26], [-20, 21.5]];
const RAND = 1.6;
/** Kessel und Topf: neben dem weggeschobenen Stuhl und so tief, dass auch ihr Dampf noch im Fenster der Vorderwand steht. */
const HERD = { x: 6.5, y: 7.5 } as const;
const WARM = new Color('#ffcf6b'), KALT = new Color('#23304f');
const TINTE = farbe(FARBE.tinte);
const DUNST = new Color('#fffdf6');
const PUFFS = 9, PUFF_ECKEN = 12;

const bogen = (x: number, y: number, rx: number, ry: number, von: number, bis: number, n: number): P[] =>
  Array.from({ length: n + 1 }, (_, i): P => {
    const w = von + ((bis - von) * i) / n;
    return [x + Math.cos(w) * rx, y + Math.sin(w) * ry];
  });
const kreis = (x: number, y: number, rx: number, ry = rx, n = 14): P[] => bogen(x, y, rx, ry, 0, Math.PI * 2 * (1 - 1 / n), n - 1);

/** Umriss des Aliens, Höhe rund 20, Füße bei 0: breiter Kopf auf dünnem Hals, zwei Fühler. Daran erkennt man es. */
function alienriss(): P[] {
  const rechts: P[] = [
    [4.6, 0], [5.6, 4], [5, 7], [3, 8.4], [1.2, 9], [1.1, 10.6],
    ...bogen(0, 13.6, 5.2, 3.4, -1.25, 0.95, 9),
    // Fühler: dünner Stiel, dicke Knospe.
    [3.4, 18.4], ...bogen(3.9, 19.4, 0.95, 0.95, -2.2, 2.6, 7), [2.8, 18.4], [2.2, 16.8],
  ];
  return [...rechts, ...rechts.map(([x, y]): P => [-x, y]).reverse()];
}

interface Teil {
  /** Erste Ecke und die Form, wie sie gezeichnet ist. */
  ab: number;
  form: readonly P[];
}

export class Nebenraum {
  readonly netz: Mesh<BufferGeometry, MeshBasicMaterial>;
  private readonly lage: Float32Array;
  private readonly farben: Float32Array;
  private readonly orte: P[] = [];
  private readonly index: number[] = [];
  private readonly licht: Teil;
  private readonly alien: Teil;
  private readonly kessel: Teil;
  private readonly topf: Teil;
  private readonly deckel: Teil;
  private readonly fliege: Teil;
  private readonly fluegel: Teil[];
  private readonly leine: Teil;
  private readonly socken: Teil[];
  private readonly puffs: Teil[];
  private readonly ton = new Color();

  constructor(eltern: Object3D) {
    this.licht = this.schein();
    this.alien = this.riss(alienriss());
    // Teekessel mit Tülle links und Bügel.
    this.kessel = this.riss([
      [-3, -3], [3, -3], [3.7, -1.2], [3.2, 1], [2, 2.3], [3.1, 3.4], [2.9, 5], [1.6, 5.9], [-1.6, 5.9], [-2.9, 5], [-2.6, 3.4],
      [-2.2, 3.5], [-2.3, 4.7], [-1.4, 5.2], [1.4, 5.2], [2.3, 4.7], [2.4, 3.7], [1.4, 2.7], [0.5, 2.9], [0.4, 3.6], [-0.4, 3.6], [-0.5, 2.9], [-2, 2.3], [-3.1, 1.1], [-5.2, 3], [-5.8, 2.4], [-3.7, -1],
    ]);
    this.topf = this.riss([[-3.6, -3], [3.6, -3], [3.9, 0.6], [5.2, 0.8], [5.2, 1.5], [3.9, 1.6], [3.9, 2.2], [-3.9, 2.2], [-3.9, 1.6], [-5.2, 1.5], [-5.2, 0.8], [-3.9, 0.6]]);
    this.deckel = this.riss([[-4.2, 0], [4.2, 0], [3.4, 1], [0.6, 1.4], [0.8, 2.3], [-0.8, 2.3], [-0.6, 1.4], [-3.4, 1]]);
    this.fliege = this.riss([...bogen(0, 0, 0.95, 1.7, -1.9, 1.1, 8), ...bogen(0, 2, 0.8, 0.75, -0.4, Math.PI + 0.4, 6), ...bogen(0, 0, 0.95, 1.7, Math.PI - 1.1, Math.PI + 1.9, 8)]);
    this.fluegel = [1, -1].map((s) => this.riss(kreis(s * 1.7, 0.1, 1.5, 0.75, 10)));
    this.leine = this.riss([[-14, 0], [14, 0], [14, 0.25], [-14, 0.25]]);
    this.socken = Array.from({ length: 4 }, () => this.riss([[-0.9, 0.3], [0.9, 0.3], [0.95, -3.2], [2.6, -4], [3, -4.9], [2.4, -5.6], [-0.3, -5.6], [-1, -4.8]]));
    this.puffs = Array.from({ length: PUFFS }, () => this.puff());

    this.lage = new Float32Array(this.orte.length * 3);
    this.farben = new Float32Array(this.orte.length * 4);
    const g = new BufferGeometry();
    for (const [name, daten, je] of [['position', this.lage, 3], ['color', this.farben, 4]] as const) {
      const a = new BufferAttribute(daten, je);
      a.setUsage(DynamicDrawUsage);
      g.setAttribute(name, a);
    }
    g.setIndex(this.index);
    this.netz = new Mesh(g, new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: DoubleSide }));
    this.netz.name = 'alien-nebenraum';
    // Vor dem Umriss des Aliens (-1) und allem anderen Durchscheinenden: Es liegt am weitesten hinten.
    this.netz.renderOrder = -2;
    this.netz.frustumCulled = false;
    this.netz.raycast = () => {};
    this.netz.visible = false;
    this.netz.position.x = SITZ_ARENA.mitte;
    eltern.add(this.netz);
  }

  private merke(form: readonly P[]): Teil {
    const ab = this.orte.push(...form) - form.length;
    return { ab, form };
  }
  private riss(form: P[]): Teil {
    const t = this.merke(form);
    for (const d of ShapeUtils.triangulateShape(form.map(([x, y]) => new Vector2(x, y)), [])) this.index.push(...d.map((i) => t.ab + i));
    return t;
  }
  /** Viereck mit ausfransendem Rand: innen vier Ecken, außen vier. */
  private schein(): Teil {
    const mx = SCHEIN.reduce((s, p) => s + p[0], 0) / 4, my = SCHEIN.reduce((s, p) => s + p[1], 0) / 4;
    const t = this.merke([...SCHEIN, ...SCHEIN.map(([x, y]): P => [x + Math.sign(x - mx) * RAND, y + Math.sign(y - my) * RAND])]);
    this.index.push(0, 1, 2, 0, 2, 3);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      this.index.push(i, j, i + 4, j, j + 4, i + 4);
    }
    return t;
  }
  private puff(): Teil {
    const t = this.merke([[0, 0], ...kreis(0, 0, 0.86, 0.86, PUFF_ECKEN), ...kreis(0, 0, 1, 1, PUFF_ECKEN)]);
    for (let i = 0; i < PUFF_ECKEN; i++) {
      const [a, b] = [t.ab + 1 + i, t.ab + 1 + ((i + 1) % PUFF_ECKEN)];
      this.index.push(t.ab, a, b, a, a + PUFF_ECKEN, b, b, a + PUFF_ECKEN, b + PUFF_ECKEN);
    }
    return t;
  }

  /** `deckung` je Ecke; im Schein beschnitten, wenn `imLicht`. */
  private setze(t: Teil, x: number, y: number, mx: number, my: number, dreh: number, z: number, ton: Color, deckung: (i: number) => number, imLicht = true): void {
    const [c, s] = [Math.cos(dreh), Math.sin(dreh)];
    t.form.forEach(([px, py], i) => {
      const k = t.ab + i;
      let ex = x + (px * c - py * s) * mx, ey = y + (px * s + py * c) * my;
      if (imLicht) {
        ex = klemme(ex, SCHEIN[0]![0], SCHEIN[1]![0]);
        ey = klemme(ey, SCHEIN[0]![1], scheinOben(ex));
      }
      this.lage.set([ex, ey, z], k * 3);
      this.farben.set([ton.r, ton.g, ton.b, deckung(i)], k * 4);
    });
  }

  aktualisieren(uhr: number, b: Pflichtbild): void {
    const da = Math.max(b.licht, b.schatten, b.kessel, b.suppe) > 0.004;
    this.netz.visible = da;
    if (!da) return;
    const strom = 1 - b.kabel * (1 - flackern(uhr));
    this.ton.copy(KALT).lerp(WARM, klemme(strom, 0, 1));
    const hell = b.licht * 0.72;
    this.setze(this.licht, 0, 0, 1, 1, 0, WAND_Z, this.ton, (i) => (i < 4 ? hell : 0), false);

    const z = WAND_Z - 0.12;
    const riss = (t: Teil, an: number, x: number, y: number, m: number, dreh = 0, my = m) =>
      this.setze(t, x, y, an > 0.004 ? m : 0, an > 0.004 ? my : 0, dreh, z, TINTE, () => klemme(an * 0.62, 0, 1) * b.licht);
    // Der Kessel ruckelt, der Deckel hüpft, die Fliege kurvt, die Socken schwingen auf der Leine.
    riss(this.kessel, b.kessel, HERD.x, HERD.y + 0.12 * Math.sin(uhr * 40), 1.35, 0.04 * Math.sin(uhr * 31));
    riss(this.topf, b.suppe, HERD.x - 0.5, HERD.y, 1.35);
    const hub = Math.abs(Math.sin(uhr * 7.5)) * (0.6 + 0.4 * Math.sin(uhr * 2.3));
    riss(this.deckel, b.suppe, HERD.x - 0.5, HERD.y + 3.2 + 1.5 * hub, 1.35, 0.16 * hub * Math.sin(uhr * 11));
    const fx = 1 + 9 * Math.sin(uhr * 1.9), fy = 12 + 4.6 * Math.sin(uhr * 3.1 + 1);
    const richtung = Math.atan2(4.6 * 3.1 * Math.cos(uhr * 3.1 + 1), 9 * 1.9 * Math.cos(uhr * 1.9)) - Math.PI / 2;
    riss(this.fliege, b.fliege, fx, fy, 1.5, richtung);
    const schlag = 0.55 + 0.45 * Math.sin(uhr * 60);
    for (const f of this.fluegel) riss(f, b.fliege * 0.6, fx, fy, 1.5, richtung, 1.5 * (0.5 + schlag));
    riss(this.leine, b.socken, -2, 19, 1);
    this.socken.forEach((s, i) => riss(s, b.socken, -11 + i * 6.2, 19, 1.35, 0.3 * Math.sin(uhr * 2.6 + i * 0.9)));
    riss(this.alien, b.schatten, b.schattenX, -6, b.schattenGross * 1.35, 0.05 * Math.sin(b.schattenX * 1.1));
    this.dampf(uhr, b);

    this.netz.geometry.getAttribute('position').needsUpdate = true;
    this.netz.geometry.getAttribute('color').needsUpdate = true;
  }

  /** Kessel: ein Strahl aus der Tülle. Suppe: dicke Schwaden, die über den Rand quellen und ins Zimmer ziehen. */
  private dampf(uhr: number, b: Pflichtbild): void {
    const an = Math.max(b.kessel, b.suppe);
    const suppe = b.suppe > b.kessel;
    this.puffs.forEach((t, i) => {
      const p = (uhr * (suppe ? 0.3 : 0.45) + i / PUFFS) % 1;
      const quer = Math.sin(i * 2.4 + uhr * 1.3);
      const x = suppe ? HERD.x - 0.5 + 3.5 * Math.sin(i * 2.4) + quer * 1.4 - 5 * p * p : HERD.x - 7.4 - 8 * p + quer * p;
      const y = suppe ? HERD.y + 4 + 12 * p : HERD.y + 3.8 + 9.5 * p ** 0.8;
      const r = suppe ? 1.6 + 2.6 * p : 0.5 + 2.9 * p;
      const d = an * 0.95 * stufe(0, 0.12, p) * stufe(1, 0.55, p);
      this.setze(t, x, y, r, r, 0, WAND_Z - 0.3 - i * 0.02, DUNST, (e) => (e <= PUFF_ECKEN ? d : 0), false);
    });
  }

  entsorgen(): void {
    this.netz.geometry.dispose();
    this.netz.material.dispose();
    this.netz.removeFromParent();
  }
}

/** Oberkante des Scheins an der Stelle x: Sie steigt zur Tür hin an. */
function scheinOben(x: number): number {
  const [a, b] = [SCHEIN[3]!, SCHEIN[2]!];
  return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]);
}

/**
 * Wackelkontakt: meist dunkel, ein kurzer Blitzer und ein längerer Versuch. 0 = aus, 1 = an. Weniger als ein Blitz
 * je Sekunde: Der Schein ist groß, und schnelles Flackern vertragen nicht alle Augen.
 */
export function flackern(uhr: number): number {
  const p = ((uhr % 2.6) + 2.6) % 2.6;
  const an = (von: number, bis: number) => stufe(von, von + 0.03, p) * stufe(bis + 0.05, bis, p);
  return Math.max(0.6 * an(0.5, 0.62), an(1.25, 1.85) * (0.85 + 0.15 * Math.sin(uhr * 12)));
}
