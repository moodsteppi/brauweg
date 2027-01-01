/**
 * Sterne und Kugeln mit einer geraden Linie trennen. Gedreht wird an den drei Zahlen eines Perzeptrons: Wie sehr zählt rechts, wie sehr zählt
 * oben, und wie viel kommt immer dazu. Ist die Summe mehr als 0, gehört die Stelle den Sternen, sonst den Kugeln; genau dazwischen läuft die
 * Linie. Es zählt also nicht nur, wo sie liegt, sondern auch, auf welcher Seite die Sterne sind.
 */
import type { Gewichte, KnackZug, TrennAufgabe, Trennpunkt } from '../typen.js';
import { KNACK } from '../werte.js';
import { einstellen } from './einstellen.js';
import type { Knackspiel } from './index.js';

const { trennen: Z } = KNACK;
const rund = (v: number): number => Math.round(v * 1000) / 1000;

/** So weit liegt diese Stelle von der Linie, auf der Seite der Sterne mehr als 0. Zählt fast keine Richtung mehr, gibt es kaum noch eine Linie: Dann entscheidet der Schub, und das ganze Feld gehört einer Sorte. */
export const abstand = ([gx, gy, schub]: Gewichte, { x, y }: { x: number; y: number }): number => (gx * x + gy * y + schub) / Math.max(Z.flach, Math.sqrt(gx * gx + gy * gy));
/** Liegt dieser Punkt auf seiner Seite? Auf der Linie zählt nicht: Sonst stünde sie mitten durch einen Stern, und es wäre gelöst. */
export function liegtRichtig(g: Gewichte, p: Trennpunkt): boolean {
  return (p.stern ? abstand(g, p) : -abstand(g, p)) >= Z.nah;
}
const getrennt = (g: Gewichte, punkte: readonly Trennpunkt[]): boolean => punkte.every((p) => liegtRichtig(g, p));

/** Dreht jemand nur an einem einzigen Regler: Käme er damit durch? Dann wäre es ein Schieberegler mit zwei Attrappen. */
export const einerGenuegt = (g: Gewichte, punkte: readonly Trennpunkt[]): boolean => g.some((_, nr) =>
  Array.from({ length: 2 / Z.probe + 1 }, (_, i) => g.map((v, k) => (k === nr ? i * Z.probe - 1 : v)) as Gewichte).some((h) => getrennt(h, punkte)));

/** Die Linie mit dem meisten Platz zu beiden Seiten. So stellt sie ein Bot ein; er sieht nur die Punkte. */
export function besteLinie(punkte: readonly Trennpunkt[]): Gewichte {
  let beste: Gewichte = [Z.lang, 0, 0], platz = -Infinity;
  for (let i = 0; i < 48; i++) {
    const w = (i * Math.PI) / 24, x = Math.cos(w), y = Math.sin(w);
    // In diese Richtung gesehen: der hinterste Stern und die vorderste Kugel. Mitten dazwischen ist am meisten Platz.
    let stern = Infinity, kugel = -Infinity;
    for (const p of punkte) { const weit = p.x * x + p.y * y; if (p.stern) stern = Math.min(stern, weit); else kugel = Math.max(kugel, weit); }
    if (stern - kugel > platz) { platz = stern - kugel; beste = [x * Z.lang, y * Z.lang, (-(stern + kugel) / 2) * Z.lang]; }
  }
  return beste.map(rund) as Gewichte;
}

export const trennen: Knackspiel<TrennAufgabe, Extract<KnackZug, { spiel: 'trennen' }>> = {
  neu(zufall) {
    const streut = (v: number): number => (zufall() * 2 - 1) * v, w = zufall() * 2 * Math.PI, ziel: Gewichte = [Math.cos(w) * Z.lang, Math.sin(w) * Z.lang, streut(Z.schub) * Z.lang];
    // Erst die Linie, dann die Punkte zu beiden Seiten: So gibt es immer eine Lösung, und links und rechts von ihr bleibt Platz.
    const seiten = Array.from({ length: Z.raster ** 2 }, (_, i) => {
      const auf = (n: number): number => rund(((2 * n) / (Z.raster - 1) - 1) * Z.rand + streut(Z.streut));
      return { x: auf(i % Z.raster), y: auf(Math.floor(i / Z.raster)) };
    });
    const punkte: Trennpunkt[] = [];
    for (let i = 0; i < 2 * Z.jeSorte; i++) {
      const stern = i % 2 === 0, hier = seiten.filter((p) => { const weit = abstand(ziel, p); return (stern ? weit : -weit) >= Z.luft; });
      const platz = (p: { x: number; y: number }): number => Math.min(...punkte.map((q) => Math.hypot(p.x - q.x, p.y - q.y))), meist = Math.max(...hier.map(platz));
      // Ist es irgendwo eng, dann dorthin, wo noch am meisten Platz ist.
      const frei = hier.filter((p) => platz(p) >= Math.min(meist, Z.auseinander));
      // Der erste jeder Sorte liegt nah an der Linie, sonst träfe man sie im Vorbeidrehen.
      const nah = frei.filter((p) => i < 2 && Math.abs(abstand(ziel, p)) < Z.luft + Z.davor), aus = nah.length > 0 ? nah : frei;
      punkte.push({ ...aus[Math.floor(zufall() * aus.length)]!, stern });
    }
    // Falsch herum ist sicher falsch; meist findet sich etwas, das näher daran ist und trotzdem zwei Regler braucht.
    let gewichte = ziel.map((v) => rund(-v)) as Gewichte;
    for (let versuch = 0; versuch < Z.versuche; versuch++) {
      const dreh = w + (zufall() < 0.5 ? -1 : 1) * (Z.verdreht.von + zufall() * (Z.verdreht.bis - Z.verdreht.von));
      const g = [Math.cos(dreh) * Z.lang, Math.sin(dreh) * Z.lang, streut(Z.anfang)].map(rund) as Gewichte;
      if (punkte.filter((p) => !liegtRichtig(g, p)).length < 2 || einerGenuegt(g, punkte)) continue;
      gewichte = g;
      break;
    }
    return { art: 'trennen', punkte, gewichte, drinSeit: null, offen: false };
  },
  ...einstellen(Z.halten, (a, { gewichte }) => { const bewegt = gewichte.some((v, i) => v !== a.gewichte[i]); a.gewichte = [...gewichte]; return bewegt; }, (a) => getrennt(a.gewichte, a.punkte)),
};
