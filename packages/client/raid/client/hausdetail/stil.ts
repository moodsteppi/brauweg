// Gemeinsame Farben und Maße der aufgewerteten Häuser. Zahlen sind lineare Albedowerte wie im Fassaden-Shader (stadt.ts) und gehen
// unverändert als Vertexfarbe in Geometrie – nicht noch einmal durch setHex/sRGB schicken.
export type Farbe = [number, number, number];
const fr = (x: number) => x - Math.floor(x);

/** Haustürfarbe je Haus, gleich wie die aufgemalte Tür im Shader */
export const tuerFarbe = (s: number): Farbe => { const t = fr(s * 89.1); return t < 0.35 ? [0.22, 0.15, 0.1] : t < 0.55 ? [0.08, 0.2, 0.13] : t < 0.7 ? [0.2, 0.27, 0.33] : t < 0.85 ? [0.3, 0.08, 0.07] : [0.82, 0.8, 0.74]; };
/** Klappläden, gleich wie im Shader */
export const ladenFarbe = (s: number): Farbe => { const t = fr(s * 61.3); return t < 0.5 ? [0.09, 0.24, 0.15] : t < 0.75 ? [0.36, 0.38, 0.37] : t < 0.9 ? [0.3, 0.17, 0.1] : [0.72, 0.7, 0.64]; };
export const SANDSTEIN: Farbe = [0.68, 0.6, 0.5], BANK: Farbe = [0.72, 0.7, 0.66], ZINK: Farbe = [0.47, 0.48, 0.49], ANTHRAZIT: Farbe = [0.09, 0.095, 0.1],
  EDELSTAHL: Farbe = [0.56, 0.57, 0.58], MESSING: Farbe = [0.72, 0.52, 0.22], GUMMI: Farbe = [0.035, 0.035, 0.038], BETON: Farbe = [0.42, 0.41, 0.39], WEISS: Farbe = [0.86, 0.86, 0.84];
/** Fenster sitzt 0,16 m hinter der Wandfläche (Shader und Geometrie), Haustürblatt 0,10 m */
export const FENSTER_TIEFE = 0.16, TUER_TIEFE = 0.1;
