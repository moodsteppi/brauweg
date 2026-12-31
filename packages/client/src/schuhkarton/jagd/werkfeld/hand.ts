/** Was in jedem Reparaturspiel vorkommt: die Hand des Alien, der Druckring unter ihrem Finger, der Zeiger für Tasten und Controller und die Schnipsel nach einem guten Zug. */
import { FARBE } from '../../farben';
import { FARBE as ALIEN, ZWEITES } from '../../modelle/alien/palette';
import type { Modell, Teil } from './modell';
import { oval } from './pfad';

export type Griff = 'zeigt' | 'greift' | 'flach';
/** Haut des Alien, wie an der Hand über dem Haus: pflaumenfarben mit rosa Fingerspitzen. Das zweite ist grün und trägt Orange. */
const HAUT = [{ ton: '#8a3a63', hell: '#c67d92', aermel: FARBE.blaugrau }, { ton: ZWEITES[ALIEN.pflaume]!, hell: ZWEITES[ALIEN.tupfen]!, aermel: ZWEITES[ALIEN.blaugrau]! }] as const;
/** Finger je Griff: von der Hand zur Spitze. Bei `zeigt` und `greift` liegt die Spitze auf (0, 0). */
const FINGER: Record<Griff, readonly string[]> = {
  // Der Zeigefinger sitzt am Rand, der Daumen steht ab. Mit je einem krummen Finger links und rechts war es ein Mittelfinger.
  zeigt: ['M-24 84Q-44 78 -46 62', 'M4 62Q8 50 9 47', 'M22 68Q29 58 27 53', 'M-15 66L0 11'],
  greift: ['M-22 68Q-42 38 -15 13', 'M22 68Q42 38 15 13', 'M0 66Q3 34 0 14'],
  flach: ['M-20 62Q-32 20 -34 -14', 'M20 62Q32 20 34 -14', 'M0 62V-26'],
};
/** Der Ärmel ist geringelt. So viele Ringel, und so lang ist jeder: Der Arm läuft unten aus dem Bild, auch wenn das Handy hochkant steht und der Finger ganz oben ist. */
const RINGEL = 34, LANG = 42;
export const ARM = 128 + RINGEL * LANG;

/** Der Zeiger liegt im Nullpunkt des Teils. Die Hand liegt obenauf und kommt vom Betrachter her: Je weiter unten, desto näher bei ihm. */
export function baueHand(m: Modell, griff: Griff, dreh = -20, s = 1, alien = 0): Teil {
  const haut = HAUT[alien % HAUT.length]!;
  return m.teil('hand', () => m.bei(0, 0, { dreh, s }, () => {
    for (const d of FINGER[griff]) {
      const flach = griff === 'flach';
      m.schlauch(d, 10.5, haut.ton, { z: (t) => (flach ? 14 : 10 + 14 * (1 - t)), ecken: 10 });
      const [x, y] = d.slice(d.search(/[QLV](?!.*[QLV])/) + 1).trim().split(' ').slice(-2).map(Number) as [number, number | undefined];
      m.kugel(y === undefined ? 0 : x, y ?? x, flach ? 14 : 10, 11.4, { farbe: haut.hell, linie: 1.2 }, { ecken: 12 });
    }
    m.kugel(0, 84, 24, 33, haut.ton, { ry: 36, rz: 19, ecken: 18 });
    for (const [x, y, r] of [[-9, 84, 8], [9, 94, 5]] as const) m.blatt(oval(x, y, r, r * 0.65), { farbe: haut.hell }, 44);
    m.schlauch('M0 114V140', 30, FARBE.creme, { z: 28, ecken: 16 });
    for (let i = 0; i < RINGEL; i++) m.schlauch(`M0 ${128 + i * LANG}V${128 + (i + 1) * LANG}`, 25, { farbe: i % 2 ? FARBE.creme : haut.aermel, linie: i % 2 ? 0 : 1.6 }, { z: (t) => 28 + (i + t) * 5, ecken: 12 });
    // Sie schwebt: Ihr Schatten liegt ein Stück daneben.
    m.schatten(12, 96, -14, 52, 64, 0.26); m.schatten(6, 10, -14, 26, 26, 0.24);
  }));
}
/** Hier liegt beim Vormachen gerade der Finger auf. */
export const baueRing = (m: Modell): Teil => m.teil('ring', () => {
  m.strich(oval(0, 0, 31), FARBE.tinte, 14, 0);
  m.strich(oval(0, 0, 31), { farbe: FARBE.creme, licht: [0.3, 0.3] }, 8, 1);
});
const KREUZ = `${oval(0, 0, 27)}M0 -40V-18M0 40V18M-40 0H-18M40 0H18`;
export const baueZeiger = (m: Modell): Teil => m.teil('zeiger', () => {
  m.strich(KREUZ, FARBE.tinte, 13, 0);
  m.strich(KREUZ, { farbe: '#fff6cf', licht: [0.4, 0.4] }, 6.5, 1);
  m.blatt(oval(0, 0, 7), FARBE.tinte, 0); m.blatt(oval(0, 0, 4.5), { farbe: '#fff6cf', licht: [0.4, 0.4] }, 1);
});

const SCHNIPSEL = [FARBE.senf, FARBE.creme, FARBE.blattgruen, FARBE.terrakotta];
/** So viele Schnipsel fliegen nach einem guten Zug, und so viele Züge fliegen zugleich. */
export const JE_FUNKE = 9, FUNKEN = 4;
export const baueFunken = (m: Modell): Teil[] => m.teile('schnipsel', Array.from({ length: JE_FUNKE * FUNKEN }), (_, i) => m.pappe(i % 2 ? 'M-7 -8L8 -5L5 9L-9 6Z' : 'M0 -10L9 7L-9 7Z', SCHNIPSEL[i % SCHNIPSEL.length]!, { z: 1, dick: 2, linie: 1.4 }));
/** Ein dicker Papierpfeil nach rechts: hierhin geht es. */
export const bauePfeil = (m: Modell): Teil => m.teil('pfeil', () => m.pappe('M-20 -9H2V-22L26 0L2 22V9H-20Z', { farbe: FARBE.creme, licht: [0.2, 0.2] }, { z: 4, dick: 7 }));
