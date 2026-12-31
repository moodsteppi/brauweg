/** Die gemeinsame Farbreihe aller Schuhkarton-Teile. */
export const FARBE = {
  papier: '#efe6d2', tinte: '#2d2a32', blaugrau: '#5f97a8', blattgruen: '#a9cf8f',
  terrakotta: '#c2604f', senf: '#dba63c', pflaume: '#7a3358', creme: '#fbf7ec', flieder: '#9385d6', rosa: '#f291b2', schnabel: '#f08a24',
  tuerkis: '#34c3ae', koenigsblau: '#3651c4', weiss: '#ffffff', rennrot: '#a4001c', leder: '#6e4a12', gelb: '#ffee3d', himmelblau: '#93d2ff', orange: '#ff6a00',
} as const;
/** Alles, was die ausgebüxte Kreatur angeht: ihre Tupfen, ihre Geräuschringe, ihr Zeichen auf der Karte. */
export const TIERFARBE = '#7ff0cf';
/**
 * Leitfarbe je Figur, in der Reihenfolge von SkinId. Welchen Skin ein Mensch trägt, sagt `skinVon`. Karte, Echos und Pfeile kennen nur sie, also
 * muss jede von jeder anderen etwa so weit weg sein wie Blaugrau von Flieder. Deshalb ist die achte Königsblau: Ein gewöhnliches Orange läge zwischen
 * Terrakotta und Senf. Die fünf dahinter gehören Astronaut, Rennfahrer, Pilot, Kuh und Ritter und sind heller oder dunkler, als es die Figur ist: Ein
 * mittleres Rot läse sich wie Terrakotta, ein mittleres Blau wie Königsblau oder Blaugrau. Die Kuh hat das Gelb ihrer Glocke, denn Weiß ist schon vergeben.
 * Der Churro leuchtet deshalb so grell: Karamell, wie er aussieht, wäre von Senf, Leder und Terrakotta kaum zu unterscheiden, erst dieses Orange ist es.
 */
export const SKINFARBE = [FARBE.blaugrau, FARBE.terrakotta, FARBE.blattgruen, FARBE.senf, FARBE.flieder, FARBE.rosa, FARBE.tuerkis, FARBE.koenigsblau, FARBE.weiss, FARBE.rennrot, FARBE.leder, FARBE.gelb, FARBE.himmelblau, FARBE.orange] as const;
