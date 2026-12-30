/** Die Farben der Aliens als bloße Angaben: Auch die Knöpfe und die Plakette am Warteraum brauchen sie, und die laden kein three.js. */
export const FARBE = {
  papier: '#efe6d2',
  tinte: '#2d2a32',
  blaugrau: '#5f97a8',
  blattgruen: '#a9cf8f',
  terrakotta: '#c2604f',
  senf: '#dba63c',
  pflaume: '#7a3358',
  creme: '#fbf7ec',
  pflaumeHell: '#a65c80',
  pflaumeTief: '#5d2545',
  tupfen: '#bb7d99',
  wange: '#d0707a',
  rachen: '#3b1830',
} as const;

/** Spielen zwei, ist das zweite grün und trägt einen orangen Pullover: So weiß man auch im Halbdunkel und von weitem, welches da kommt. */
export const ZWEITES: Readonly<Record<string, string>> = {
  [FARBE.pflaume]: '#3d7f55', [FARBE.pflaumeHell]: '#6fb37a', [FARBE.pflaumeTief]: '#2a5b3e', [FARBE.tupfen]: '#a9cf8f', [FARBE.wange]: '#d9925f', [FARBE.rachen]: '#1c3a2a', [FARBE.blaugrau]: '#d08a34',
};
/** Woran man jedes auf der Karte und an den Knöpfen erkennt. */
export const ALIENFARBEN = [FARBE.pflaume, ZWEITES[FARBE.pflaume]!] as const;
