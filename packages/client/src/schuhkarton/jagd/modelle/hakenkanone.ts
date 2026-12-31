/**
 * Die Hakenkanone: riesengroß, mit einem Haken wie von einem Kran. Hier ist nur gebaut, was sich dreht (das Rohr) und was fliegt (der Haken); beide zeigen nach +z, der Ursprung
 * des Rohrs ist seine Achse, der des Hakens sein hinteres Ende. Untergestell und Käfig stehen in fliegerecke.ts.
 */
import { FARBE, FLECK, lage, type Anstrich, type Bastler, type P2 } from '../../modelle/stil-haus';
import { AUSGANGFARBEN, kreis } from './formen';

const R = Math.PI / 2, papp = (farbe: string, linie = 1.4): Anstrich => ({ farbe, muster: 'stift', linie });
const LILA = papp(AUSGANGFARBEN[4], 1.7), GELB = papp('#e9bb3c', 1.5), STAHL = papp('#a9b3bd', 1.4), DUNKEL = papp('#4b4458', 1.2);
/** Von der Achse bis zur Mündung. */
export const ROHRLAENGE = 2.35;
/** So weit schaut der Haken geladen heraus, gemessen von der Achse bis zu seinem hinteren Ende. */
export const HAKENSITZ = 1.7;

/** Drehkörper längs des Rohrs: [Radius, wie weit vorn]. */
const rund = (k: Bastler, profil: readonly P2[], ecken: number, a: Anstrich): void => k.bei(lage(0, 0, 0, 0, R), () => k.drehkoerper(profil, ecken, a));

export function baueRohr(k: Bastler): void {
  k.stueck(() => {
    rund(k, [[0, -1.0], [0.42, -0.94], [0.6, -0.6], [0.6, 0.3], [0.46, 0.44]], 18, LILA);
    rund(k, [[0.46, 0.4], [0.42, 1.2], [0.42, 2.0], [0.62, ROHRLAENGE - 0.18], [0.66, ROHRLAENGE], [0.5, ROHRLAENGE], [0.4, ROHRLAENGE - 0.3]], 18, LILA);
    for (const v of [0.36, 1.14, 1.9]) rund(k, [[0.44, v], [0.56, v + 0.02], [0.56, v + 0.14], [0.44, v + 0.16]], 18, GELB);
    // Innen ist es dunkel; von schräg oben sieht man hinein.
    k.bei(lage(0, 0, ROHRLAENGE - 0.34), () => k.blatt(kreis(0.42, 14), { farbe: '#2f2a3c' }));
    // Ein Federpaket hinten, zwei Griffe, und oben ein Visier wie aus einem Comic.
    for (const s of [-1, 1]) {
      k.schlauch([[s * 0.5, 0.1, -0.7], [s * 0.95, 0.05, -0.95], [s * 0.98, -0.45, -1.0]], 0.075, 6, DUNKEL);
      k.schlauch(Array.from({ length: 19 }, (_, i) => { const w = i * 1.4, t = i / 18; return [s * 0.66 + Math.cos(w) * 0.12, Math.sin(w) * 0.12, 0.5 + t * 1.2] as const; }), 0.028, 4, STAHL);
    }
    k.bei(lage(0, 0.66, 0.1), () => { k.quader(0.1, 0.34, 0.14, STAHL); k.bei(lage(0, 0.52, 0.1), () => { k.bogen(0, 0, 0.24, '#d9483b', 7, 0, 6.4, 18); k.zug([[-0.34, 0], [0.34, 0]], '#d9483b', 5); k.zug([[0, -0.24], [0, 0.3]], '#d9483b', 5); }); });
    k.bei(lage(0.605, 0, -0.16, R), () => { k.blatt(kreis(0.34, 16), { farbe: FARBE.creme, muster: 'stift', linie: 1.4 }, [], 0.01); k.zug([[-0.16, 0.16], [0, 0.22], [0.16, 0.1], [0.12, -0.08], [0, -0.16], [-0.1, -0.06]], AUSGANGFARBEN[4], 7, 0.02); });
    k.bei(lage(-0.605, 0, -0.16, -R), () => { k.blatt(kreis(0.34, 16), { farbe: FARBE.creme, muster: 'stift', linie: 1.4 }, [], 0.01); k.zug([[-0.16, 0.16], [0, 0.22], [0.16, 0.1], [0.12, -0.08], [0, -0.16], [-0.1, -0.06]], AUSGANGFARBEN[4], 7, 0.02); });
  });
}
/** Drei Krallen an einem Schaft, 1,15 m lang. */
export function baueHaken(k: Bastler): void {
  k.stueck(() => {
    rund(k, [[0.1, 0], [0.16, 0.04], [0.13, 0.6], [0.22, 0.68], [0.22, 0.84], [0.1, 0.95], [0, 1.0]], 12, STAHL);
    rund(k, [[0.15, 0.1], [0.2, 0.12], [0.2, 0.22], [0.15, 0.24]], 12, papp('#d9483b', 1.3));
    for (let i = 0; i < 3; i++) k.bei(lage(0, 0, 0, 0, 0, (i / 3) * 2 * Math.PI), () => k.schlauch([[0.1, 0, 0.74], [0.4, 0, 1.12], [0.66, 0, 0.98], [0.74, 0, 0.66], [0.66, 0, 0.44]], (t) => 0.1 * (1 - t * 0.78), 7, STAHL));
    k.bei(lage(0, 0, 0.9), () => k.fleck(FLECK.schein, 0.9, 0.9, '#ffffff', 0.12, 0.3));
  });
}
