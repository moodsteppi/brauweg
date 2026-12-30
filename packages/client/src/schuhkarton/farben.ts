/** Die gemeinsame Farbreihe aller Schuhkarton-Teile. */
export const FARBE = {
  papier: '#efe6d2', tinte: '#2d2a32', blaugrau: '#5f97a8', blattgruen: '#a9cf8f',
  terrakotta: '#c2604f', senf: '#dba63c', pflaume: '#7a3358', creme: '#fbf7ec', flieder: '#9385d6', rosa: '#f291b2', schnabel: '#f08a24',
} as const;
/** Leitfarbe je Figur, in der Reihenfolge von SkinId. Welchen Skin ein Mensch trägt, sagt `skinVon`. */
export const SKINFARBE = [FARBE.blaugrau, FARBE.terrakotta, FARBE.blattgruen, FARBE.senf, FARBE.flieder, FARBE.rosa] as const;
