/**
 * Die Scheiben vom kleinen Planeten: ein einziges Netz aus fünf Flächen mit dem Programm aus shader.ts. Die Bilder holt es erst, wenn es zum ersten Mal gezeichnet wird:
 * Wer nie bei den Terrarien war, lädt nichts davon.
 */
import { BufferAttribute, BufferGeometry, type Camera, LinearFilter, LinearMipmapLinearFilter, Mesh, type Object3D, RepeatWrapping, ShaderMaterial, TextureLoader, Vector2, Vector3, Vector4, type Texture } from 'three';

import { PLANETARIUM } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';

import { Blickwechsel, Sichtgruppe } from '../raumblick';
import { Raketen } from './raketen';
import { Technik } from './technik';
import { Truemmer } from './truemmer';
import { trefferbilder } from './treffer';
import { erden, groesse, klemme, PHASE, portalweite, ringweite, sog, weich } from './verlauf';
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

/** So weit (m) reichen die Scheiben von ihrer Mitte. */
export const REICHT = 2.6;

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

/** Was auf Tisch und Boden fällt: das Portal, die Berührung und der Kern. Sonst bleibt der Raum, wie er ist. */
export function widerschein(u: number): number {
  const um = (wann: number, breit: number): number => (u < wann - 0.008 ? 0 : weich(wann - 0.008, wann, u) * Math.exp(-klemme((u - wann) / 1) / breit));
  return Math.max(0.35 * portalweite(u), 0.7 * um(PHASE.stoss, 0.03), um(PHASE.kern, 0.035), um(PHASE.ring, 0.015));
}

/**
 * Das Programm der kaputten Erde. Das `main` der heilen steht darin hinter `#ifndef INKURSION` und fällt beim Übersetzen weg; der freie Blick (freiblick.ts) hängt sich aber an das
 * erste, das im Text steht. Mit dem alten Namen blieben am Ende zwei `main` übrig, das Programm übersetzte nicht, und der Kasten fehlte.
 */
const BRUCH_PUNKTE = PUNKTE.replace('void main()', 'void heilesBild()') + INKURSION_PUNKTE;

/** Steht als `userData.spaeter` an einem Netz, das im Lauf der Runde etwas anderes trägt: Es ruft `zeige` einmal für jede Gestalt. */
export type Spaeteres = (zeige: () => void, mensch: boolean) => void;

export class Planetenfenster {
  readonly netz: Mesh<BufferGeometry, ShaderMaterial>;
  /** Der Widerschein ringsum, nur während der Inkursion zu sehen. */
  readonly schein = baueSchein();
  readonly hebel: Hebel;
  /** Silberrahmen und Konsole darunter. */
  private readonly technik: Technik;
  /** Echte Körper im Kasten (Trümmer, Raketen): je Datei eine Klasse, gebaut mit (fein, Werte), mit `netze`, `stelle(u)` und `entsorgen()`. Orte aus verlauf.ts, Lage aus rahmen.ts. */
  private readonly koerper: readonly { netze: readonly Object3D[]; stelle: (u: number) => void; entsorgen: () => void }[];
  /**
   * Alles, was ins Haus gehört. Die Scheiben und was dahinter fliegt fragen vor jedem Bild, ob sie jemand sehen kann; die Kabel, sobald jemand irgendwo in den Raum sehen kann, Rahmen, Konsole und Hebel stehen immer da. Raketen und Trümmer rechnet
   * die Grafikkarte sonst Ecke für Ecke mit, auch für den, der im Wohnzimmer sitzt.
   */
  readonly teile: readonly Object3D[];
  private readonly blick = new Blickwechsel();
  /** Sieht die letzte Kamera etwas von den Scheiben? */
  private gesehen = true;
  private readonly heil: ShaderMaterial;
  private readonly bruch: ShaderMaterial;
  /** Dasselbe Programm mit freiem Blick (freiblick.ts). Nötig nur ohne Sparbild: Mit ihm trägt das Netz dessen Anzeige. */
  private readonly bruchFrei: ShaderMaterial;
  /** Nur auf niedriger Güte: das kleine Bild, aus dem die Scheiben vergrößert werden. */
  private readonly spar: Sparbild | null;
  private texturen: Texture[] | null = null;
  private uhr = 0;
  /** Die gebackenen Treffer. */
  private treffer: ReturnType<typeof trefferbilder> | null = null;
  private tief = 0;
  /** Wie weit die Inkursion ist (0: heile Erde). Gesetzt von `stelleInkursion`. */
  private u = 0;

  constructor(private readonly sanft = false, private readonly lade: (pfad: string, fertig: () => void) => Texture = (pfad, fertig) => new TextureLoader().load(pfad, fertig), fein = true) {
    const drei = (n: number): Vector3[] => Array.from({ length: n }, () => new Vector3());
    // Beide Programme teilen sich die Werte.
    const uniforms: ShaderMaterial['uniforms'] = {
      uMitte: { value: new Vector3(MITTE.x, MITTE.y, MITTE.z) }, uSonne: { value: new Vector3(...SONNE).normalize() }, uZeit: { value: 0 }, uDa: { value: 0 },
      uHalb: { value: new Vector2(SCHEIBE.halb, (SCHEIBE.oben - SCHEIBE.unten) / 2) }, uSchiffe: { value: SCHIFFE.map((s) => new Vector3(...s).normalize()) },
      tFarbe: { value: null }, tHoehe: { value: null }, tWolken: { value: null }, tLichter: { value: null },
      uOben: { value: 0 }, uU: { value: 0 }, uFunk: { value: 0 }, uRuhe: { value: sanft ? 1 : 0 }, uWeite: { value: 0 }, uErde: { value: drei(2) }, uGross: { value: 1 }, uSog: { value: 0 }, uRingweite: { value: 0 },
      tKarte0: { value: null }, tKarte1: { value: null }, tTreffer: { value: null },
    };
    // Am alten Handy weniger Schritte durch die Luft, durch den verschmolzenen Körper und weniger Glut am Ende.
    const schritte: Record<string, number> = fein ? { LUFTSCHRITTE: 8, SCHRITTE: 56, FUNKENGLUT: 40, TREFFER_JE: 8 } : { LUFTSCHRITTE: 4, SCHRITTE: 20, FUNKENGLUT: 16, TREFFER_JE: 4, SPARSAM: 1 };
    this.heil = new ShaderMaterial({ uniforms, vertexShader: ECKEN, fragmentShader: PUNKTE, defines: fein ? { LUFTSCHRITTE: 8 } : { LUFTSCHRITTE: 4, SPARSAM: 1 } });
    this.bruch = new ShaderMaterial({ uniforms, vertexShader: ECKEN, fragmentShader: BRUCH_PUNKTE, defines: { INKURSION: 1, ...schritte } });
    this.bruchFrei = new ShaderMaterial({ uniforms, vertexShader: ECKEN, fragmentShader: BRUCH_PUNKTE, defines: { INKURSION: 1, ...schritte } });
    this.netz = new Mesh(scheiben(), this.heil);
    this.netz.name = 'planetenfenster';
    // Nach allem anderen Undurchsichtigen: Was davor steht, erspart dem teuren Programm seine Bildpunkte.
    this.netz.renderOrder = 1.1;
    this.spar = fein ? null : new Sparbild(this.netz.geometry, this.heil, new Vector3(MITTE.x, MITTE.y, MITTE.z), 3.4);
    if (this.spar) this.netz.material = this.spar.anzeige.heil;
    // Beim Aufbau trägt das Netz nur den heilen Stoff. Den zweiten für die Menschen sähe der freie Blick sonst nie.
    this.netz.userData.weitereStoffe = [this.spar?.anzeige.bruchFrei ?? this.bruchFrei];
    this.netz.onBeforeRender = (maler, _szene, kamera) => {
      // Das Aufwärmen zeichnet die Scheiben auch für den, der nie herkommt: Der soll die Bilder nicht laden.
      if (da(kamera)) this.hole();
      if (this.u > 0) this.spar?.rechne(maler, kamera, this.bruch, 'bruch'); else this.spar?.rechne(maler, kamera, this.heil, 'heil');
    };
    this.hebel = new Hebel(fein, uniforms);
    this.technik = new Technik(fein, uniforms);
    this.koerper = [new Raketen(fein, uniforms), new Truemmer(fein, uniforms)];
    // Beides sieht man nur durch die Scheiben (rahmen.ts), also genügt dieselbe Frage.
    const ort = new Vector3(MITTE.x, MITTE.y, MITTE.z), da = (kamera: Camera): boolean => { if (this.blick.neu(kamera)) this.gesehen = this.blick.sieht(ort, REICHT); return this.gesehen; };
    const kasten = new Sichtgruppe(da), flug = new Sichtgruppe((kamera) => da(kamera) && this.u > 0);
    kasten.inhalt.add(this.netz); flug.inhalt.add(...this.koerper.flatMap((k) => k.netze));
    this.netz.userData.spaeter = ((zeige, mensch) => this.trageSpaeteres(zeige, mensch)) satisfies Spaeteres;
    // Die Kabel liegen durch den ganzen Terrarienraum: dieselbe Frage mit ihrer Reichweite. `da` zuerst, sonst verbrauchte diese Gruppe das „neu" der Scheiben.
    const { center, radius } = this.technik.kabel.geometry.boundingSphere!, raum = new Sichtgruppe((kamera) => { da(kamera); return this.blick.sieht(center, radius); });
    raum.inhalt.add(this.technik.kabel);
    // Rahmen, Konsole und Hebel sind Möbel wie alle anderen und immer da; der Widerschein reicht über den halben Raum und kostet so gut wie nichts.
    this.teile = [this.technik.netz, this.hebel.netz, kasten, flug, raum, this.schein];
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
  private holeTreffer(): void {
    if (this.treffer) return;
    const { uniforms: w } = this.heil;
    this.treffer = trefferbilder();
    w.tKarte0!.value = this.treffer.karte0; w.tKarte1!.value = this.treffer.karte1; w.tTreffer!.value = this.treffer.liste;
  }
  /**
   * Fürs Vorwärmen (szene.ts): Der Kasten trägt nacheinander, was er erst in der Inkursion braucht, und jedes Mal wird gezeigt. Sonst übersetzte die
   * Grafikkarte das teuerste Programm des Spiels erst, wenn der Film anfängt, und das Bild stünde.
   */
  private trageSpaeteres(zeige: () => void, mensch: boolean): void {
    const { u } = this, stoff = this.netz.material, bruch = this.spar?.anzeige.bruch ?? this.bruch, frei = this.spar?.anzeige.bruchFrei ?? this.bruchFrei;
    this.holeTreffer();
    // Auf niedriger Güte hängt an `u`, welches Programm das kleine Bild rechnet.
    this.u = 0.5;
    try { for (const s of mensch ? [bruch, frei] : [bruch]) { this.netz.material = s; zeige(); } } finally { this.u = u; this.netz.material = stoff; }
  }
  /** Die Inkursion an der Stelle `u` (verlauf.ts); `zeit` ist nur fürs Flackern, mit „weniger Bewegung“ steht es. */
  stelleInkursion(u: number, zeit: number, frei = false): void {
    const neu = Math.min(1, Math.max(0, u)), { uniforms: w } = this.heil;
    w.uFunk!.value = this.sanft ? 0 : zeit;
    const anders = neu !== this.u;
    this.u = neu;
    // `frei`: Im Bild der Menschen außerhalb des Films. Im Film bliebe sonst ein Loch zur Figur, und für das Alien würde es im Kasten dunkel.
    const kaputt = frei ? this.spar?.anzeige.bruchFrei ?? this.bruchFrei : this.spar?.anzeige.bruch ?? this.bruch;
    this.netz.material = neu > 0 ? kaputt : this.spar?.anzeige.heil ?? this.heil;
    this.netz.visible = this.sichtbar();
    if (neu > 0) this.holeTreffer();
    for (const k of this.koerper) k.stelle(neu);
    if (anders) {
      w.uU!.value = neu; w.uWeite!.value = portalweite(neu); w.uGross!.value = groesse(neu); w.uSog!.value = sog(neu); w.uRingweite!.value = ringweite(neu);
      erden(neu).forEach((o, i) => (w.uErde!.value as Vector3[])[i]!.set(...o));
      this.licht = widerschein(neu);
    }
    const flackert = this.sanft ? 1 : 0.86 + 0.14 * Math.sin(zeit * 11) * Math.sin(zeit * 6.3 + 1);
    this.schein.visible = this.licht > 0.02;
    this.schein.material.uniforms.uHell!.value = this.licht * flackert;
  }
  private licht = 0;
  /** Für das Alien ist der Kasten weg, damit er ihm nicht die Sicht nimmt; während der Inkursion muss es hineinsehen können. */
  private sichtbar(): boolean { return this.u > 0 || this.tief <= 0.3; }
  stelleHebel(w: number): void { this.hebel.stelle(w); }
  /** Mit „weniger Bewegung“ dreht sich alles sehr langsam. */
  aktualisieren(dt: number, tief: number): void {
    this.tief = tief;
    this.heil.uniforms.uOben!.value = tief > 0.3 ? 1 : 0;
    this.netz.visible = this.sichtbar();
    this.uhr += dt * (this.sanft ? 0.15 : 1);
    this.heil.uniforms.uZeit!.value = this.uhr;
  }
  entsorgen(): void {
    this.netz.geometry.dispose();
    this.heil.dispose();
    this.bruch.dispose();
    this.bruchFrei.dispose();
    this.spar?.entsorgen();
    this.schein.geometry.dispose();
    this.schein.material.dispose();
    this.hebel.entsorgen();
    this.technik.entsorgen();
    this.treffer?.karte0.dispose(); this.treffer?.karte1.dispose(); this.treffer?.liste.dispose();
    for (const k of this.koerper) k.entsorgen();
    for (const t of this.texturen ?? []) t.dispose();
  }
}
