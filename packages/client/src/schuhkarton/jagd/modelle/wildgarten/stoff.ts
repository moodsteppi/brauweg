/** Was die Programme des Wildgartens teilen: Uhr, Wind, Füße, der Zustand des Damms und ein paar Zeilen Rechnung. */
import { Color, Vector4, type DataTexture } from 'three';

import { FLAECHE } from './feld';

/** Für so viele Füße zugleich weicht das Grün aus, und so viele ziehen Ringe im Wasser. */
export const FUESSE = 6;
export function gartenuniformen(feld: DataTexture, sanft: boolean) {
  return {
    uFeld: { value: feld }, uUhr: { value: 0 }, uWind: { value: sanft ? 0.25 : 1 },
    /** x, z, wie sehr es dort wackelt, und 1, wenn dort jemand ist. */
    uFuesse: { value: Array.from({ length: FUESSE }, () => new Vector4(0, 0, 0, 0)) },
    /** 0: Der Damm ist zu, das Wasser davor steht. 1: Es schießt hindurch. */
    uDamm: { value: 0 },
    /** 0: aus Augenhöhe. 1: Für das Alien sind Hecke und Krone weg. */
    uTief: { value: 0 },
    /** 1: Der Boden im hohlen Baum ist ausgeschnitten, dort liegt das Harz mit der Ameisenstadt darunter. */
    uHarz: { value: 0 },
  };
}
export type Gartenuniformen = ReturnType<typeof gartenuniformen>;

export const zahl = (n: number): string => { const s = n.toFixed(4); return n < 0 ? `(${s})` : s; };
/** Eine Farbe, wie die Grafikkarte sie zum Rechnen braucht. */
export const ton = (hex: string): string => { const c = new Color(hex); return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`; };

export const RAUSCH_GLSL = /* glsl */ `
float w2(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
vec2 w22(vec2 p) { return vec2(w2(p + 17.3), w2(p * 1.31 + 61.7)); }
float rausch(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(w2(i), w2(i + vec2(1.0, 0.0)), f.x), mix(w2(i + vec2(0.0, 1.0)), w2(i + vec2(1.0, 1.0)), f.x), f.y); }`;
export const FELD_GLSL = /* glsl */ `
uniform sampler2D uFeld;
vec4 feld(vec2 p) { return texture2D(uFeld, vec2((p.x - ${zahl(FLAECHE.x0)}) / ${zahl(FLAECHE.x1 - FLAECHE.x0)}, (p.y - ${zahl(FLAECHE.z0)}) / ${zahl(FLAECHE.z1 - FLAECHE.z0)})); }`;
/** Schwimmendes steigt und fällt mit dem Spiegel. Seerosen stehen nur vor dem Damm, wo es sich staut; anderswo ändert er sich nicht. */
export const MASS_GLSL = /* glsl */ `
float pegelgleich(vec2 wo) { return wo.x > 9.0 ? mix(0.05, -0.15, uDamm) * smoothstep(75.0, 81.0, wo.y) : 0.0; }`;
