/**
 * Die Scheiben vom kleinen Planeten: ein einziges Netz aus fünf Flächen mit dem Programm aus shader.ts. Die Bilder holt es erst, wenn es zum ersten Mal gezeichnet wird:
 * Wer nie bei den Terrarien war, lädt nichts davon.
 */
import { BufferAttribute, BufferGeometry, LinearFilter, LinearMipmapLinearFilter, Mesh, RepeatWrapping, ShaderMaterial, TextureLoader, Vector2, Vector3, type Texture } from 'three';

import { PLANETARIUM } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';

import { ECKEN, PUNKTE, SONNE } from './shader';
import { LEISTE, SOCKEL } from './tisch';

const P = PLANETARIUM;
/** Innen zwischen Fassung, Pfosten und Deckelrahmen. */
export const SCHEIBE = { halb: P.glas - LEISTE / 2, unten: P.boden + SOCKEL, oben: P.hoehe - LEISTE / 2 } as const;
export const MITTE = { x: P.x, y: (SCHEIBE.unten + SCHEIBE.oben) / 2, z: P.z } as const;
export const BILDER = ['farbe', 'hoehe', 'wolken', 'lichter'] as const;
/** Liegeplätze auf offener See, aus scripts/fangjagd-planet-bauen.py. */
const SCHIFFE: readonly (readonly [number, number, number])[] = [[0.736, 0.539, 0.41], [-0.705, -0.518, -0.485], [-0.886, -0.169, 0.431], [0.637, 0.585, -0.502], [0.647, -0.746, 0.159]];

/** Vier Seiten und der Deckel, jede nur von außen zu sehen. */
function scheiben(): BufferGeometry {
  const { halb: h, unten: u, oben: o } = SCHEIBE, ort: number[] = [], normale: number[] = [], mitte: number[] = [], index: number[] = [];
  const flaeche = (n: readonly [number, number, number], ecken: readonly (readonly [number, number, number])[]): void => {
    const ab = ort.length / 3, m = [0, 1, 2].map((i) => ecken.reduce((s, e) => s + e[i]!, 0) / 4);
    for (const e of ecken) { ort.push(e[0] + P.x, e[1], e[2] + P.z); normale.push(...n); mitte.push(m[0]! + P.x, m[1]!, m[2]! + P.z); }
    index.push(ab, ab + 1, ab + 2, ab, ab + 2, ab + 3);
  };
  flaeche([0, 0, 1], [[-h, u, h], [h, u, h], [h, o, h], [-h, o, h]]);
  flaeche([0, 0, -1], [[h, u, -h], [-h, u, -h], [-h, o, -h], [h, o, -h]]);
  flaeche([1, 0, 0], [[h, u, h], [h, u, -h], [h, o, -h], [h, o, h]]);
  flaeche([-1, 0, 0], [[-h, u, -h], [-h, u, h], [-h, o, h], [-h, o, -h]]);
  flaeche([0, 1, 0], [[-h, o, h], [h, o, h], [h, o, -h], [-h, o, -h]]);
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(ort), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(normale), 3));
  g.setAttribute('aMitte', new BufferAttribute(new Float32Array(mitte), 3));
  g.setIndex(index);
  g.computeBoundingSphere();
  return g;
}

export class Planetenfenster {
  readonly netz: Mesh<BufferGeometry, ShaderMaterial>;
  private texturen: Texture[] | null = null;
  private uhr = 0;

  /** Wie weit die Inkursion ist (0: heile Erde). Gesetzt von `stelleInkursion`. */
  private u = 0;
  /** Stellung des Messinghebels am Sockel, 0 bis 1. */
  private hebel = 0;

  constructor(private readonly sanft = false, private readonly lade: (pfad: string, fertig: () => void) => Texture = (pfad, fertig) => new TextureLoader().load(pfad, fertig)) {
    const uniforms: ShaderMaterial['uniforms'] = {
      uMitte: { value: new Vector3(MITTE.x, MITTE.y, MITTE.z) }, uSonne: { value: new Vector3(...SONNE).normalize() }, uZeit: { value: 0 }, uDa: { value: 0 },
      uHalb: { value: new Vector2(SCHEIBE.halb, (SCHEIBE.oben - SCHEIBE.unten) / 2) }, uSchiffe: { value: SCHIFFE.map((s) => new Vector3(...s).normalize()) },
      tFarbe: { value: null }, tHoehe: { value: null }, tWolken: { value: null }, tLichter: { value: null },
    };
    this.netz = new Mesh(scheiben(), new ShaderMaterial({ uniforms, vertexShader: ECKEN, fragmentShader: PUNKTE }));
    this.netz.name = 'planetenfenster';
    this.netz.onBeforeRender = () => this.hole();
  }
  /** Holt die Bilder, einmal. Bis alle da sind, steht an ihrer Stelle eine dunkelblaue Kugel. */
  private hole(): void {
    if (this.texturen) return;
    let fehlt = BILDER.length;
    const { uniforms: u } = this.netz.material;
    this.texturen = BILDER.map((name) => {
      const t = this.lade(`${import.meta.env.BASE_URL}spiele/schuhkarton/planet/${name}.webp`, () => { if (--fehlt === 0) u.uDa!.value = 1; });
      t.wrapS = RepeatWrapping; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.anisotropy = 4;
      u[`t${name[0]!.toUpperCase()}${name.slice(1)}`]!.value = t;
      return t;
    });
  }
  /** Die Inkursion an der Stelle `u` (inkursion.ts); `zeit` ist nur fürs Flackern. */
  stelleInkursion(u: number, zeit: number): void {
    this.u = Math.min(1, Math.max(0, u));
    void zeit;
  }
  stelleHebel(w: number): void { this.hebel = Math.min(1, Math.max(0, w)); }
  /** Für das Alien ist der Kasten weg, damit er ihm nicht die Sicht nimmt. Mit „weniger Bewegung“ dreht sich alles sehr langsam. */
  aktualisieren(dt: number, tief: number): void {
    this.netz.visible = tief <= 0.3;
    this.uhr += dt * (this.sanft ? 0.15 : 1);
    this.netz.material.uniforms.uZeit!.value = this.uhr;
  }
  entsorgen(): void {
    this.netz.geometry.dispose();
    this.netz.material.dispose();
    for (const t of this.texturen ?? []) t.dispose();
  }
}
