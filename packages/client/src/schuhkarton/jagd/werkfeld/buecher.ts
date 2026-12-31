/** Das Regalbrett hängt schief, und die Bücher rutschen herunter. Darunter der Wäschekorb, den die Hand des Alien trägt. */
import { SPIEL } from '@brauweg/schuhkarton-kern/jagd/werte';

import { FARBE } from '../../farben';
import { bauePfeil } from './hand';
import type { Modell, Teil } from './modell';

/** Von wo bis wo Bücher fallen können, das Brett, von dem sie rutschen, und der Rand des Korbs. */
export interface Zimmer { x0: number; b: number; brett: number; rand: number; boden: number }
export const QUER: Zimmer = { x0: 60, b: 600, brett: 96, rand: 268, boden: 340 };
export const HOCH: Zimmer = { x0: 168, b: 384, brett: -22, rand: 316, boden: 396 };
/** So viele Farben gibt es; so viele sind höchstens zugleich in der Luft, und keine zweimal. */
const EINBAND = [FARBE.terrakotta, '#4f86a8', FARBE.senf, FARBE.pflaume, '#5f9460'] as const;
export const FARBEN = EINBAND.length;
/** So tief ist der Korb. */
const TIEF = 74;

/** Ein liegendes Buch von vorn, Mitte bei (0, 0). */
function buch(m: Modell, nr: number): void {
  const ton = EINBAND[nr % FARBEN]!;
  m.kasten(1, 1, -15, 50, 36, 28, FARBE.creme); m.pappe('M-27 -20H25V22H-27Z', ton, { z: 19, dick: 5 }); m.pappe('M-27 -20H25V22H-27Z', ton, { z: -15, dick: 5 }); m.kasten(-27, 1, -20, 7, 42, 39, ton);
  m.strich(nr % 3 === 0 ? 'M-13 -8H15M-13 2H6' : nr % 3 === 1 ? 'M0 -11L10 1L0 13L-10 1Z' : 'M-13 -9H15V9H-13Z', FARBE.creme, 4.5, 20);
}

export interface Buchteile { brett: Teil; faellt: Teil[]; korb: Teil; drin: Teil[]; stern: Teil; liegt: Teil[]; pfeile: Teil[] }
export function baueBuecher(m: Modell, hoch: boolean): Buchteile {
  const { b } = hoch ? HOCH : QUER, h = (SPIEL.buecher.korb * b) / 2, lang = b / 2 + 40;
  const brett = m.teil('brett', () => {
    m.kasten(0, 11, -78, 2 * lang, 22, 116, '#b98650');
    // Was noch steht, lehnt aneinander.
    let x = -lang + 16;
    for (let i = 0; x < lang - 26; i++) {
      const breit = 17 + ((i * 13) % 11), hoehe = 46 + ((i * 37) % 26), ton = EINBAND[(i * 3) % FARBEN]!;
      if (i % 7 === 5) { x += 26; continue; }
      m.bei(x + breit / 2, 0, { dreh: i % 7 === 4 ? 13 : 0 }, () => { m.kasten(0, -hoehe / 2, -52, breit, hoehe, 62, ton); m.strich(`M${-breit / 2 + 4} ${-hoehe * 0.72}H${breit / 2 - 4}`, FARBE.creme, 3.4, 10.8); });
      x += breit + 2.5;
    }
    for (const s of [-1, 1]) m.pappe(`M${s * (lang - 60)} 22V54L${s * (lang - 96)} 22Z`, '#8a5c32', { z: 20, dick: 10 });
  });
  const korb = m.teil('korb', () => {
    const vorn = `M${-h + 5} 4H${h - 5}L${h - 20} ${TIEF}H${-h + 20}Z`;
    m.pappe(vorn, '#a97b43', { z: -34, dick: 6 });
    m.pappe(vorn, '#e2b878', { z: 46, dick: 7 });
    for (const s of [-1, 1]) m.bei(s * (h - 10), TIEF / 2, { dreh: s * 12 }, () => m.kasten(0, 0, -36, 7, TIEF + 2, 78, '#d0a263'));
    m.kasten(0, TIEF - 4, -34, 2 * h - 40, 8, 76, '#b08244');
    m.strich([0.32, 0.58, 0.84].map((k) => `M${-h + 9 + k * 14} ${6 + k * (TIEF - 6)}H${h - 9 - k * 14}`).join('') + Array.from({ length: 7 }, (_, i) => `M${(-0.42 + i * 0.14) * 2 * h} 6L${(-0.36 + i * 0.12) * 2 * h} ${TIEF - 2}`).join(''), '#b08244', 4, 47);
    // Der Rand: vier Wülste, oben offen.
    for (const z of [-38, 46]) m.schlauch(`M${-h} 0H${h}`, 9, '#c99a5f', { z, ecken: 10 });
    for (const s of [-1, 1]) m.schlauch(`M${s * h} 0L${s * h} 0.1`, 9, '#c99a5f', { z: (t) => -38 + 84 * t, ecken: 10 });
  });
  const reihe = Array.from({ length: SPIEL.buecher.anzahl }, (_, i) => i);
  return {
    brett, korb,
    faellt: Array.from({ length: FARBEN }, (_, i) => m.teil('buch', () => buch(m, i))),
    drin: reihe.map((i) => m.teil('drin', () => m.bei((-0.33 + (i % 4) * 0.22) * 2 * h, i < 4 ? 8 : -12, { dreh: ((i * 47) % 50) - 25, wende: ((i * 31) % 40) - 20, z: i < 4 ? 14 : -6, s: 0.72 }, () => buch(m, i)))),
    stern: m.teil('stern', () => m.pappe('M0 -44L10 -24L32 -30L25 -10L46 0H-46L-25 -10L-32 -30L-10 -24Z', FARBE.terrakotta, { z: 4, dick: 6 })),
    liegt: Array.from({ length: FARBEN }, (_, i) => m.teil('daneben', () => buch(m, i))),
    pfeile: [0, 1].map(() => bauePfeil(m)),
  };
}
