/**
 * Die Scheiben vom kleinen Planeten: ein einziges Netz aus fünf Flächen mit dem Programm aus shader.ts. Die Bilder holt es erst, wenn es zum ersten Mal gezeichnet wird:
 * Wer nie bei den Terrarien war, lädt nichts davon.
 */
import { BufferAttribute, BufferGeometry, LinearFilter, LinearMipmapLinearFilter, Mesh, type Object3D, RepeatWrapping, ShaderMaterial, TextureLoader, Vector2, Vector3, Vector4, type Texture } from 'three';

import { PLANETARIUM } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';

import { GEWITTER, inkursion, RAKETEN } from './inkursion';
import { Raketen } from './raketen';
import { Truemmer } from './truemmer';
import { erden, groesse, sog } from './verlauf';
import { INKURSION_PUNKTE } from './inkursion-shader';
import { Hebel } from './hebel';
import { Sparbild } from './sparbild';
import { baueSchein } from './schein';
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
  /** Der Widerschein ringsum, nur während der Inkursion zu sehen. */
  readonly schein = baueSchein();
  readonly hebel: Hebel;
  /** Echte Körper im Kasten (Trümmer, Raketen): je Datei eine Klasse, gebaut mit (fein, Werte), mit `netze`, `stelle(u)` und `entsorgen()`. Orte aus verlauf.ts, Lage aus rahmen.ts. */
  private readonly koerper: readonly { netze: readonly Object3D[]; stelle: (u: number) => void; entsorgen: () => void }[];
  /** Alles, was ins Haus gehört. */
  readonly teile: readonly Object3D[];
  private readonly heil: ShaderMaterial;
  private readonly bruch: ShaderMaterial;
  /** Nur auf niedriger Güte: das kleine Bild während der Inkursion. */
  private readonly spar: Sparbild | null;
  private texturen: Texture[] | null = null;
  private uhr = 0;
  private tief = 0;
  /** Wie weit die Inkursion ist (0: heile Erde). Gesetzt von `stelleInkursion`. */
  private u = 0;

  constructor(private readonly sanft = false, private readonly lade: (pfad: string, fertig: () => void) => Texture = (pfad, fertig) => new TextureLoader().load(pfad, fertig), fein = true) {
    const drei = (n: number): Vector3[] => Array.from({ length: n }, () => new Vector3()), vier = (n: number): Vector4[] => Array.from({ length: n }, () => new Vector4());
    // Beide Programme teilen sich die Werte.
    const uniforms: ShaderMaterial['uniforms'] = {
      uMitte: { value: new Vector3(MITTE.x, MITTE.y, MITTE.z) }, uSonne: { value: new Vector3(...SONNE).normalize() }, uZeit: { value: 0 }, uDa: { value: 0 },
      uHalb: { value: new Vector2(SCHEIBE.halb, (SCHEIBE.oben - SCHEIBE.unten) / 2) }, uSchiffe: { value: SCHIFFE.map((s) => new Vector3(...s).normalize()) },
      tFarbe: { value: null }, tHoehe: { value: null }, tWolken: { value: null }, tLichter: { value: null },
      uU: { value: 0 }, uFunk: { value: 0 }, uRuhe: { value: sanft ? 1 : 0 }, uZweite: { value: 0 }, uRiss: { value: 0 }, uNaht: { value: 0 }, uKern: { value: 0 }, uSpalt: { value: 0 }, uRing: { value: 0 },
      uErde: { value: drei(2) }, uGross: { value: 1 }, uSog: { value: 0 }, uBahnA: { value: drei(RAKETEN) }, uBahnM: { value: drei(RAKETEN) }, uBahnB: { value: drei(RAKETEN) }, uFlug: { value: drei(RAKETEN) },
      uTreffer: { value: vier(RAKETEN) }, uGewitter: { value: vier(GEWITTER) },
    };
    this.heil = new ShaderMaterial({ uniforms, vertexShader: ECKEN, fragmentShader: PUNKTE });
    // Am alten Handy keine Feuerwolken Schritt für Schritt (das Teuerste): Dort tragen Schollen, Glutfugen und Trümmer das Bild.
    this.bruch = new ShaderMaterial({ uniforms, vertexShader: ECKEN, fragmentShader: PUNKTE + INKURSION_PUNKTE, defines: { INKURSION: 1, STUFEN: fein ? 44 : 0, RIESELN: fein ? '0.08' : '0.5', ...(fein ? {} : { SPARSAM: 1 }) } });
    this.netz = new Mesh(scheiben(), this.heil);
    this.netz.name = 'planetenfenster';
    this.spar = fein ? null : new Sparbild(this.netz.geometry, this.bruch);
    this.netz.onBeforeRender = (maler, _szene, kamera) => {
      this.hole();
      if (this.u > 0) this.spar?.rechne(maler, kamera);
    };
    this.hebel = new Hebel(fein);
    this.koerper = [new Raketen(fein, uniforms), new Truemmer(fein, uniforms)];
    this.teile = [this.netz, this.hebel.netz, this.schein, ...this.koerper.flatMap((k) => k.netze)];
  }
  /** Holt die Bilder, einmal. Bis alle da sind, steht an ihrer Stelle eine dunkelblaue Kugel. */
  private hole(): void {
    if (this.texturen) return;
    let fehlt = BILDER.length;
    const { uniforms: u } = this.heil;
    this.texturen = BILDER.map((name) => {
      const t = this.lade(`${import.meta.env.BASE_URL}spiele/schuhkarton/planet/${name}.webp`, () => { if (--fehlt === 0) u.uDa!.value = 1; });
      t.wrapS = RepeatWrapping; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.anisotropy = 4;
      u[`t${name[0]!.toUpperCase()}${name.slice(1)}`]!.value = t;
      return t;
    });
  }
  /** Die Inkursion an der Stelle `u` (verlauf.ts); `zeit` ist nur fürs Flackern, mit „weniger Bewegung“ steht es. */
  stelleInkursion(u: number, zeit: number): void {
    const neu = Math.min(1, Math.max(0, u)), { uniforms: w } = this.heil;
    w.uFunk!.value = this.sanft ? 0 : zeit;
    // Der Widerschein flackert, auch wenn u steht.
    const b = neu === this.u ? null : inkursion(neu);
    this.u = neu;
    this.netz.material = neu > 0 ? this.spar?.anzeige ?? this.bruch : this.heil;
    this.netz.visible = this.sichtbar();
    for (const k of this.koerper) k.stelle(neu);
    erden(neu).forEach((o, i) => (w.uErde!.value as Vector3[])[i]!.set(...o));
    w.uGross!.value = groesse(neu); w.uSog!.value = sog(neu);
    if (b) {
      w.uU!.value = neu; w.uZweite!.value = b.zweite; w.uRiss!.value = b.riss; w.uNaht!.value = b.naht; w.uKern!.value = b.kern; w.uSpalt!.value = b.spalt; w.uRing!.value = b.ring;
      const v = (name: string): Vector3[] => w[name]!.value as Vector3[];
      b.raketen.forEach((r, i) => {
        const e = b.einschlaege[i]!;
        v('uBahnA')[i]!.set(...r.a); v('uBahnM')[i]!.set(...r.bauch); v('uBahnB')[i]!.set(...r.b); v('uFlug')[i]!.set(r.flug, e.alter, e.hell);
        (w.uTreffer!.value as Vector4[])[i]!.set(...e.ort, e.alter);
      });
      (w.uGewitter!.value as Vector4[]).forEach((x, i) => { const g = b.gewitter[i]; if (g) x.set(...g.ort, g.erde === 0 ? g.staerke : -g.staerke); else x.set(0, 0, 0, 0); });
      this.licht = b.licht;
    }
    const flackert = this.sanft ? 1 : 0.86 + 0.14 * Math.sin(zeit * 11) * Math.sin(zeit * 6.3 + 1);
    this.schein.visible = this.licht > 0;
    this.schein.material.uniforms.uHell!.value = this.licht * flackert;
  }
  private licht = 0;
  /** Für das Alien ist der Kasten weg, damit er ihm nicht die Sicht nimmt; während der Inkursion muss es hineinsehen können. */
  private sichtbar(): boolean { return this.u > 0 || this.tief <= 0.3; }
  stelleHebel(w: number): void { this.hebel.stelle(w); }
  /** Mit „weniger Bewegung“ dreht sich alles sehr langsam. */
  aktualisieren(dt: number, tief: number): void {
    this.tief = tief;
    this.netz.visible = this.sichtbar();
    this.uhr += dt * (this.sanft ? 0.15 : 1);
    this.heil.uniforms.uZeit!.value = this.uhr;
  }
  entsorgen(): void {
    this.netz.geometry.dispose();
    this.heil.dispose();
    this.bruch.dispose();
    this.spar?.entsorgen();
    this.schein.geometry.dispose();
    this.schein.material.dispose();
    this.hebel.entsorgen();
    for (const k of this.koerper) k.entsorgen();
    for (const t of this.texturen ?? []) t.dispose();
  }
}
