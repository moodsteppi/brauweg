/**
 * Was der Film durch den Filter braucht (beutel.ts): Schlauch und Wasserbeutel aus durchsichtiger Folie, der Kugelfisch, die Haube, die vom Beutel bleibt, der Eiswagen und der Bach hinter der Straße.
 *
 * Aus Papier ist alles in einem Netz wie die anderen Requisiten. Die Folie ist ein Netz je Stück, und sortiert werden muss nichts: Gezeichnet wird zuletzt, und hinter dem Beutel liegt nie ein zweites
 * durchsichtiges Ding. Das Wasser darin ist nur Farbe unterhalb einer Linie; die bleibt waagerecht, wie der Beutel auch rollt, und daran sieht man, dass er voll ist.
 */
import { CatmullRomCurve3, DoubleSide, Group, Matrix4, Mesh, ShaderMaterial, SphereGeometry, TubeGeometry, Vector3, type Bone } from 'three';

import type { Bauart } from '../../../modelle/schnittstellen';
import { amBoden, Bastler, FARBE, FLECK, lage, wuerfel, type Anstrich, type P2 } from '../../../modelle/stil-haus';
import { kreis } from '../formen';
import { BEUTEL, QUERBACH, rolltempo, SCHLAUCH, type Beutelbild } from './beutel';

const R = Math.PI / 2, RUND = Math.PI * 2, papp = (farbe: string, linie = 1.3): Anstrich => ({ farbe, muster: 'stift', linie });
const LEER = new Matrix4().makeScale(0, 0, 0);

/** Dünne Folie: außen die Tintenlinie, zum Rand hin milchig, dazu Lichtstreifen, und unter `uWasser` ist es blau. */
const folie = (): ShaderMaterial => new ShaderMaterial({
  transparent: true, depthWrite: false, side: DoubleSide, uniforms: { uWasser: { value: -99 }, uSchwappt: { value: 0 }, uMitte: { value: new Vector3() }, uGruen: { value: 0 } },
  vertexShader: /* glsl */ `
    varying vec3 vNormale; varying vec3 vBlick; varying vec3 vWelt;
    void main() {
      vec4 welt = modelMatrix * vec4(position, 1.0), ort = viewMatrix * welt;
      vWelt = welt.xyz; vNormale = normalMatrix * normal; vBlick = -ort.xyz;
      gl_Position = projectionMatrix * ort;
    }`,
  fragmentShader: /* glsl */ `
    uniform float uWasser; uniform float uSchwappt; uniform vec3 uMitte; uniform float uGruen;
    varying vec3 vNormale; varying vec3 vBlick; varying vec3 vWelt;
    void main() {
      vec3 n = normalize(vNormale), b = normalize(vBlick);
      float rand = 1.0 - abs(dot(n, b)), vorn = gl_FrontFacing ? 1.0 : 0.0, tinte = smoothstep(0.88, 0.93, rand) * vorn, milch = smoothstep(0.4, 0.9, rand);
      float glanz = vorn * max(step(0.5, -n.x) * step(-n.x, 0.63) * step(-0.25, n.y) * step(n.y, 0.72), step(0.69, -n.x) * step(-n.x, 0.74) * step(-0.1, n.y) * step(n.y, 0.6));
      vec3 farbe = mix(vec3(0.72, 0.9, 0.95), vec3(0.55, 0.86, 0.66), uGruen); float dicht = 0.07 + 0.2 * milch;
      float linie = uWasser + uSchwappt * (vWelt.z - uMitte.z) + 0.03 * sin((vWelt.x + vWelt.z) * 9.0), tief = linie - vWelt.y;
      if (tief > 0.0) { farbe = mix(vec3(0.16, 0.68, 0.86), vec3(0.03, 0.34, 0.66), clamp(tief * 0.5, 0.0, 1.0)); dicht = vorn > 0.5 ? 0.24 + 0.26 * milch : 0.5; }
      if (abs(tief) < 0.035) { farbe = vec3(0.93, 1.0, 1.0); dicht = 0.85; }
      farbe = mix(mix(farbe, vec3(1.0), glanz), vec3(0.026, 0.023, 0.032), tinte);
      gl_FragColor = vec4(farbe, max(max(dicht, glanz * 0.72), tinte * 0.92));
      #include <colorspace_fragment>
    }`,
});

// ---------------------------------------------------------------- Der Kugelfisch

const HAUT = '#4fb8a8', BAUCH = '#fff0c9', TUPFEN = '#e8618c', FLOSSE = '#f2b441';
interface Fischglieder { leib: Bone; stacheln: Bone; schwanz: Bone; flossen: readonly [Bone, Bone] }
/** Vorn ist +z, seine Mitte im Nullpunkt, rund 0,55 lang. Aufgeblasen wird er im Ganzen größer, und die Stacheln, die sonst im Leib stecken, kommen heraus. */
function kugelfisch(k: Bastler, { leib, stacheln, schwanz, flossen }: Fischglieder, n: number): void {
  k.an(leib, () => {
    k.kugel(0.22, n, papp(HAUT, 1.3), 0.2);
    k.bei(lage(0, -0.045, 0.02), () => k.kugel(0.196, n, { farbe: BAUCH, muster: 'stift', linie: 0 }, 0.166));
    // Tupfen auf dem Rücken, keiner gleicht dem anderen.
    for (const [hoch, rum, g] of [[0.9, 0.5, 0.045], [1.15, 2.3, 0.036], [0.75, 3.6, 0.05], [1.1, 5, 0.04], [0.62, 1.6, 0.032]] as const) k.bei(lage(0, 0, 0, rum, -hoch), () => k.bei(lage(0, 0, 0.213), () => k.blatt(kreis(g, 8), { farbe: TUPFEN, linie: 0 })));
    for (const s of [-1, 1]) k.bei(lage(s * 0.115, 0.085, 0.135, s * 0.35), () => {
      k.kugel(0.072, n, { farbe: FARBE.weiss, linie: 1.2 }); k.bei(lage(0, 0.005, 0.062), () => k.kugel(0.036, 7, { farbe: FARBE.tinte, linie: 0 })); k.bei(lage(-0.014, 0.022, 0.09), () => k.kugel(0.011, 5, { farbe: FARBE.weiss, linie: 0, licht: [0.7, 0.9] }));
      // Die Brauen stehen schief: Er hat immer schon eine Idee.
      k.bei(lage(0, 0.095, 0.035, 0, -0.4, s * -0.34), () => k.quader(0.1, 0.022, 0.02, papp('#2c7a70', 0.7)));
    });
    // Ein Kussmund mit einem einzigen Zahn.
    k.bei(lage(0, -0.03, 0.208, 0, R), () => k.drehkoerper([[0, 0.02], [0.03, 0.02], [0.052, 0.03], [0.05, 0], [0.03, -0.01]], 9, papp('#f08a9c', 1))); k.bei(lage(0.014, -0.022, 0.238), () => k.quader(0.024, 0.034, 0.014, { farbe: FARBE.weiss, linie: 0.8 }));
    k.bei(lage(0, 0.18, -0.05, R), () => k.platte([[-0.07, 0], [0.09, 0], [0.05, 0.09], [0, 0.13], [-0.05, 0.1]], 0.02, papp(FLOSSE, 1), papp(FLOSSE, 1), papp(FLOSSE, 0)));
  });
  k.an(stacheln, () => {
    // Gleichmäßig über die Kugel verteilt, nur das Gesicht bleibt frei.
    const zahl = n > 8 ? 46 : 30;
    for (let i = 0; i < zahl; i++) { const y = 1 - (2 * (i + 0.5)) / zahl, w = i * 2.39996, r = Math.sqrt(1 - y * y), z = Math.cos(w) * r; if (z > 0.72) continue; k.bei(lage(0, 0, 0, w, Math.acos(y)), () => k.bei(lage(0, 0.18, 0), () => k.drehkoerper([[0.02, 0], [0.012, 0.07], [0, 0.13]], 4, papp(BAUCH, 0.8)))); }
  });
  k.an(schwanz, () => { const f: P2[] = [[0, -0.02], [0.13, -0.11], [0.17, -0.02], [0.14, 0.02], [0.17, 0.09], [0.12, 0.14], [0, 0.04]]; k.bei(lage(0, 0, 0, R), () => k.platte(f, 0.02, papp(FLOSSE, 1), papp(FLOSSE, 1), papp(FLOSSE, 0))); });
  flossen.forEach((b, i) => k.an(b, () => k.bei(lage(0, 0, 0, i ? -R : R), () => k.platte([[-0.05, -0.02], [0.05, -0.02], [0.07, 0.1], [0, 0.14], [-0.07, 0.1]], 0.016, papp(FLOSSE, 1), papp(FLOSSE, 1), papp(FLOSSE, 0)))));
}

// ---------------------------------------------------------------- Der Rest

const GUMMI = '#e5484f', FOLIENTON: Anstrich = { farbe: '#d3eef2', muster: 'papier', linie: 1.2 };
/** Zusammengedrehter Zipfel mit Gummiring, +y ist oben, unten schließt der Beutel an. */
function zipfel(k: Bastler, n: number): void {
  k.drehkoerper([[BEUTEL.hals + 0.1, -0.1], [BEUTEL.hals * 0.7, 0.05], [0.12, 0.14], [0.13, 0.2], [0.24, 0.34], [0.34, 0.46], [0.3, 0.46], [0.1, 0.24]], n, FOLIENTON, 0.3);
  for (const y of [0.14, 0.185]) k.bei(lage(0, y, 0), () => k.drehkoerper([[0.115, -0.03], [0.16, 0], [0.115, 0.03]], n, papp(GUMMI, 1)));
}
/** Was er danach aufhat: eine Badekappe aus Folie, oben der Zipfel. */
function haube(k: Bastler, n: number): void {
  const falten = (r: number, y: number): [number, number, number][] => Array.from({ length: n * 2 }, (_, i) => { const w = (-i / (n * 2)) * RUND, g = r * (i % 2 ? 1.13 : 0.97); return [Math.cos(w) * g, y - (i % 2 ? 0.05 : 0), Math.sin(w) * g]; });
  k.haut([falten(0.46, -0.05), falten(0.4, 0.12), falten(0.24, 0.3), falten(0.08, 0.36)], FOLIENTON, 0.3);
  k.bei(lage(0, 0.26, 0), () => k.bei(new Matrix4().makeScale(0.7, 0.7, 0.7), () => zipfel(k, n)));
}
/** Der Eiswagen, mit den Rädern auf 0 und der Nase nach +z. Seine Räder sind so hoch wie ein Mensch, sonst wäre es nicht knapp. */
function eiswagen(k: Bastler, n: number): void {
  const mint = papp('#9fd9c6', 1.5), creme: Anstrich = { farbe: FARBE.creme, muster: 'pappe', linie: 1.5 };
  k.bei(lage(0, 0.75, -0.5), () => k.quader(2.3, 2.5, 3.9, creme)); k.bei(lage(0, 0.75, 2.1), () => k.quader(2.2, 1.35, 1.5, mint)); k.bei(lage(0, 2.08, 1.72, 0, -0.18), () => k.quader(2.1, 1.05, 0.8, { farbe: '#cfe8ee', muster: 'papier', linie: 1.4 }));
  k.bei(lage(0, 0.62, 0.15), () => k.quader(2.42, 0.34, 5.5, mint)); k.bei(lage(0, 3.25, -0.5), () => k.quader(2.55, 0.18, 4.15, mint));
  for (const s of [-1, 1]) {
    k.bei(lage(s * 1.16, 2.1, -0.6, s * R), () => { k.blatt([[-1.1, -0.5], [1.1, -0.5], [1.1, 0.5], [-1.1, 0.5]], { farbe: '#5b4a63', linie: 1.3 }, [], 0.01); for (const [x, f] of [[-0.66, '#f08a9c'], [0, '#f5d88a'], [0.66, '#9a6a4a']] as const) { k.bei(lage(x, 0, 0.03), () => { k.blatt(kreis(0.22, 9), papp(f, 1)); k.blatt([[-0.17, -0.06], [0, -0.44], [0.17, -0.06]], papp('#dca45f', 1), [], 0.01); }); } });
    // Die Markise, in Streifen.
    k.bei(lage(s * 1.2, 2.72, -0.6, s * R, 0.6), () => { for (let i = 0; i < 6; i++) k.bei(lage(-1.1 + (i + 0.5) * 0.37, 0, 0.3), () => k.quader(0.37, 0.05, 0.62, papp(i % 2 ? FARBE.creme : GUMMI, 0.9))); });
    for (const z of [-1.55, 1.8]) k.bei(lage(s * 1.06, 0.68, z, 0, 0, -s * R), () => { k.drehkoerper([[0.5, -0.16], [0.68, -0.14], [0.68, 0.16], [0.46, 0.2], [0.4, 0.14], [0, 0.14]], n + 4, papp('#4a4550', 1.5), 0.4); k.bei(lage(0, 0.15, 0), () => k.drehkoerper([[0.32, 0], [0.24, 0.08], [0, 0.1]], n, papp('#f5d88a', 1.1))); });
    k.bei(lage(s * 0.72, 1.35, 2.86), () => { k.blatt(kreis(0.22, 10), { farbe: '#fff2c4', licht: [0.6, 1], linie: 1.3 }); });
  }
  // Die Tüte auf dem Dach ist schon ein wenig geschmolzen.
  k.bei(lage(0, 3.4, 0.5, 0, 0.1), () => { k.drehkoerper([[0, 0], [0.5, 1.15], [0, 1.15]], n, papp('#dca45f', 1.5)); k.bei(lage(0, 1.4, 0), () => k.kugel(0.62, n, papp('#f08a9c', 1.5))); k.bei(lage(0.1, 2.05, 0), () => k.kugel(0.45, n, papp(FARBE.creme, 1.4))); k.bei(lage(0.16, 2.52, 0), () => k.kugel(0.14, 7, papp(GUMMI, 1.1))); });
  k.bei(amBoden(0, 0.07, 0), () => k.fleck(FLECK.rund, 1.6, 3.2, FARBE.tinte, 0.34, 0.34));
}
/** Ein gerades Stück Bach quer zur Kamera, mit Ufer, Strichen und ein paar Steinen. */
function querbach(k: Bastler, fein: boolean): void {
  const z = wuerfel(613), { x, z: mitte, halb, lang } = QUERBACH, n = fein ? 26 : 14, rand = (um: number, weit: number): P2[] => Array.from({ length: n + 1 }, (_, i): P2 => [x - lang + (2 * lang * i) / n, -(mitte + um * (weit + 0.28 * Math.sin(i * 1.7) + z() * 0.16))]);
  k.bei(amBoden(0, 0, 0), () => {
    for (const [weit, a, hoch] of [[halb + 0.6, { farbe: '#d9c998', muster: 'stift', gross: 2, linie: 1 }, 0.016], [halb, { farbe: '#86bfd0', muster: 'stift', gross: 3, linie: 1.4, licht: [0.12, 0.12] }, 0.034]] as const) k.blatt([...rand(1, weit), ...rand(-1, weit).reverse()], a as Anstrich, [], hoch);
    for (let i = 0; i < (fein ? 46 : 24); i++) { const a = x - lang + z() * 2 * lang, q = -(mitte + (z() - 0.5) * 2 * (halb - 0.4)), l = 0.5 + z() * 0.9; k.zug([[a, q], [a + l / 2, q + 0.06], [a + l, q]], i % 3 ? '#e9f5f4' : '#5f9fb4', 2.2, 0.05); }
  });
  for (const [dx, s, g] of [[-6.5, 1, 0.7], [-3.1, 1, 0.42], [5.4, 1, 0.85], [9, -1, 0.6], [-9.4, -1, 0.8]] as const) k.bei(lage(x + dx, 0, mitte + s * (halb + 0.35), dx), () => k.stueck(() => k.drehkoerper([[0.9 * g, -0.1], [0.8 * g, 0.4 * g], [0.4 * g, 0.7 * g], [0, 0.72 * g]], 7, papp('#b0b4ac'), 0.5)));
}
/** Manschette an der Wand, zwei Schellen und der Haken, der gleich nachgibt. */
function halter(k: Bastler, n: number): void {
  const blech = papp('#8fa5ab'), r = BEUTEL.schlauch;
  const [x, y, z] = SCHLAUCH[0]!, [mx, my, mz] = SCHLAUCH.at(-1)!;
  k.bei(lage(x, y, z + 0.28, 0, R), () => { k.drehkoerper([[r - 0.02, 0], [r + 0.3, 0], [r + 0.3, 0.12], [r + 0.1, 0.16], [r + 0.08, 0.4], [r - 0.02, 0.4]], n + 6, blech, 0.4); for (let i = 0; i < 6; i++) { const w = (i / 6) * RUND; k.bei(lage(Math.cos(w) * (r + 0.2), 0.12, Math.sin(w) * (r + 0.2)), () => k.kugel(0.05, 6, papp('#d3dde0', 0.9))); } });
  k.bei(lage(mx, my, mz), () => k.drehkoerper([[r - 0.02, 0.06], [r + 0.08, 0.06], [r + 0.1, -0.02], [BEUTEL.hals + 0.14, -0.2], [BEUTEL.hals + 0.06, -0.2], [r - 0.06, 0]], n + 6, blech, 0.4));
  k.schlauch([[62.6, 7.95, z + 0.3], [62.6, 7.95, mz - 0.2], [62.6, 7.9, mz + 0.06]], 0.06, 5, blech);
}

// ---------------------------------------------------------------- Zusammen

export interface Beutelzeug { gruppe: Group; stelle: (b: Beutelbild | null, t: number) => void; entsorgen: () => void }
export function baueBeutelzeug({ guete }: Bauart): Beutelzeug {
  const k = new Bastler(), gruppe = new Group(), fein = guete !== 'niedrig', n = fein ? 12 : 8, neu = (name: string): Bone => k.gelenk(`beutel-${name}`);
  gruppe.name = 'beutelfilm';
  const f: Fischglieder = { leib: neu('fisch'), stacheln: neu('stacheln'), schwanz: neu('schwanz'), flossen: [neu('flosse-l'), neu('flosse-r')] }, hut = neu('haube'), ende = neu('zipfel'), wagen = neu('laster'), wasser = neu('bach'), haelt = neu('halter');
  kugelfisch(k, f, n);
  for (const [b, bau] of [[hut, () => haube(k, n)], [ende, () => zipfel(k, n)], [wagen, () => eiswagen(k, n)], [wasser, () => querbach(k, fein)], [haelt, () => halter(k, n)]] as const) k.an(b, () => k.stueck(bau));
  const fertig = k.fertig(gruppe, guete, fein ? 0.6 : 0.9), stoffe = [folie(), folie()] as const, [haut, schlauchhaut] = stoffe;
  const beutel = new Mesh(new SphereGeometry(BEUTEL.r, fein ? 30 : 20, fein ? 20 : 14), haut), rohr = new Mesh(new TubeGeometry(new CatmullRomCurve3(SCHLAUCH.map((p) => new Vector3(...p))), fein ? 34 : 20, BEUTEL.schlauch, fein ? 18 : 12), schlauchhaut);
  schlauchhaut.uniforms.uGruen!.value = 1;
  beutel.matrixAutoUpdate = false; beutel.frustumCulled = false; rohr.renderOrder = 5; beutel.renderOrder = 6;
  gruppe.add(rohr, beutel);
  gruppe.visible = false;
  const s = new Matrix4(), dreh = new Matrix4(), fest = [[hut, 'haube'], [wagen, 'laster']] as const;
  return {
    gruppe,
    stelle(b, t) {
      gruppe.visible = b !== null;
      if (!b) return;
      const weg: Bone[] = [], setze = (bone: Bone, da: boolean): void => { if (da) bone.matrix.identity(); else { bone.matrix.copy(LEER); weg.push(bone); } };
      setze(wasser, b.bach); setze(haelt, b.amHaus); rohr.visible = b.amHaus;
      for (const [bone, name] of fest) { const e = b[name]; setze(bone, e !== null); if (e) bone.matrix.copy(lage(e.x, e.y, e.z, e.gier ?? 0, e.neigt ?? 0, e.rollt ?? 0)); }
      const q = b.beutel;
      beutel.visible = q !== null; setze(ende, q !== null);
      if (q) {
        // Erst rollt er um die Querachse, dann wird er gedrückt: Platt ist er immer unten und nicht dort, wo gerade der Zipfel ist.
        const breit = q.gross / Math.sqrt(q.platt), g = lage(q.x, q.y, q.z, q.gier).multiply(s.makeScale(breit, q.gross * q.platt, breit)).multiply(dreh.makeRotationX(q.rollt));
        beutel.matrix.copy(g); ende.matrix.copy(g).multiply(lage(0, BEUTEL.r - 0.02, 0));
        haut.uniforms.uWasser!.value = q.y + 0.42 * q.platt; haut.uniforms.uMitte!.value.set(q.x, q.y, q.z);
        haut.uniforms.uSchwappt!.value = Math.sin(t * 15) * 0.02 * Math.min(12, rolltempo(t)) + 0.05 * Math.sin(t * 6);
      }
      // Ein Viertel bleibt der Leib hinter den Stacheln zurück, sonst sähe man sie schon vorher.
      const p = b.fisch, g = (p.gross ?? 1) * (1 + 0.95 * p.dick), leib = lage(p.x, p.y, p.z, p.gier ?? 0, p.neigt ?? 0, p.rollt ?? 0).multiply(s.makeScale(g, g, g)), auf = 0.45 + 0.6 * p.dick;
      f.leib.matrix.copy(leib); f.stacheln.matrix.copy(leib).multiply(s.makeScale(auf, auf, auf));
      f.schwanz.matrix.copy(leib).multiply(lage(0, 0, -0.2, p.flosse * 0.5)); f.flossen.forEach((e, i) => e.matrix.copy(leib).multiply(lage((i ? 1 : -1) * 0.2, -0.03, 0.02, 0, 0, (i ? -1 : 1) * (1 + p.flosse * 0.35))));
      fertig.uniformen.uZeit.value = t;
      fertig.verstecke(weg);
    },
    entsorgen() { fertig.entsorgen(); beutel.geometry.dispose(); rohr.geometry.dispose(); for (const m of stoffe) m.dispose(); gruppe.removeFromParent(); },
  };
}
