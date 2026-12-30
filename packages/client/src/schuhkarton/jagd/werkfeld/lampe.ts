/** Drei herausgesprungene Sicherungen an der Wand über dem Schreibtisch, und davor die Nacht mit dem Lichtkegel der Taschenlampe. */
import { Mesh, PlaneGeometry, ShaderMaterial, Vector2 } from 'three';

import { FARBE } from '../../farben';
import { JE, type Modell, type Teil } from './modell';
import type { Werkfeld } from './werkfeld';

/** Das Feld, auf das sich die Anteile beziehen: Es beginnt unter der Kopfleiste. `lang` und `kurz` in Einheiten der Bühne. */
export interface Wandmass { x: number; y: number; lang: number; kurz: number }
export const QUER: Wandmass = { x: 0, y: 38, lang: 720, kurz: 336 }, HOCH: Wandmass = { x: 160, y: -112, lang: 560, kurz: 400 };
/** Vor den Sicherungen liegt die Nacht, davor alles, was selbst leuchtet. */
const NACHT = 28;
export const VORN = NACHT + 4;

export interface Lampenteile { raus: Teil[]; drin: Teil[]; ringe: Teil[]; glut: Teil[] }
export function baueLampe(m: Modell): Lampenteile {
  const je = <T>(f: () => T): T[] => [0, 1, 2].map(f);
  const dose = (): void => { m.kasten(0, 0, 0, 68, 76, 10, FARBE.creme); m.schatten(6, 9, -3, 46, 50, 0.5, 'kasten'); for (const s of [-1, 1]) m.rund(s * 25, s * 29, 9, [[0, 0], [5, 0], [4, 3], [0, 3.5]], '#c9d2d3', { ecken: 8 }); };
  return {
    // Der Knopf steht weit heraus und ist rot: Der will hinein.
    raus: je(() => m.teil('sicherung', () => { dose(); m.rund(0, 0, 9, [[24, 0], [24, 13], [21, 16], [0, 16]], FARBE.terrakotta); m.blatt('M4 -17L-10 1H0L-4 16L11 -3H1Z', { farbe: FARBE.creme, licht: [0.2, 0.2] }, 25.8); })),
    drin: je(() => m.teil('sicherung', () => { dose(); m.rund(0, 0, 9, [[22, 0], [22, 3], [0, 3]], '#6fae4e'); m.strich('M-9 0L-2 8L10 -7', FARBE.creme, 6, 13); })),
    ringe: je(() => m.teil('ruf', () => { for (let i = 0; i < 8; i++) { const w = (i * Math.PI) / 4, v = (d: number, r: number): string => `${(Math.sin(w + d) * r).toFixed(1)} ${(-Math.cos(w + d) * r).toFixed(1)}`; m.strich(`M${v(-0.24, 50)}L${v(0, 51.5)}L${v(0.24, 50)}`, { farbe: FARBE.creme, licht: [0.4, 0.4] }, 6, 12); } })),
    // Was sitzt, leuchtet auch im Dunkeln: So weiß man, wo man schon war.
    glut: je(() => m.teil('glut', () => { m.schein(0, 0, VORN, 96, 96, '#a9e07f', 0.8); m.rund(0, 0, VORN + 1, [[0, 0], [18, 0], [16, 5], [0, 6]], { farbe: '#8fd165', licht: [0.45, 0.45] }); m.strich('M-7 0L-2 6L8 -6', FARBE.creme, 5, VORN + 8); })),
  };
}

/** Ein großes dunkles Blatt mit einem runden Loch. Ein einziges Rechteck; das Loch macht die Grafikkarte. */
export class Nacht {
  private readonly stoff = new ShaderMaterial({
    uniforms: { uWo: { value: new Vector2() }, uWeit: { value: 1 }, uDunkel: { value: 1 } }, transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 vOrt; void main() { vOrt = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec2 uWo; uniform float uWeit; uniform float uDunkel; varying vec2 vOrt;
      void main() {
        float d = distance(vOrt, uWo) / uWeit, aussen = smoothstep(0.9, 1.0, d), saum = smoothstep(0.93, 0.95, d) * (1.0 - smoothstep(0.985, 1.005, d));
        vec4 licht = vec4(1.0, 0.9, 0.62, 0.17 - 0.1 * d), nacht = vec4(0.07, 0.06, 0.1, 0.95);
        gl_FragColor = mix(mix(licht, nacht, aussen), vec4(1.0, 0.85, 0.5, 0.9), saum) * vec4(1.0, 1.0, 1.0, uDunkel);
      }`,
  });
  private readonly blatt = new Mesh(new PlaneGeometry(60, 60), this.stoff);
  constructor(werk: Werkfeld, radius: number) { this.stoff.uniforms.uWeit!.value = radius * JE; this.blatt.position.z = NACHT * JE; this.blatt.renderOrder = 20; this.blatt.name = 'nacht'; werk.gruppe.add(this.blatt); }
  /** `dunkel` 0 bis 1. */
  zeige(x: number, y: number, dunkel: number): void { (this.stoff.uniforms.uWo!.value as Vector2).set(x * JE, -y * JE); this.stoff.uniforms.uDunkel!.value = dunkel; this.blatt.visible = dunkel > 0.01; }
  entsorgen(): void { this.blatt.removeFromParent(); this.blatt.geometry.dispose(); this.stoff.dispose(); }
}
