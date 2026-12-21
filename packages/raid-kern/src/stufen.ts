// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/gemeinsam/stufen.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Begehbare Stufen und Podeste außerhalb der Häuser (Freitreppen vor Rathaus und Aula).
// Gedrehte Rechtecke mit fester Oberkante; die Höhe nimmt die höchste Stufe unter dem Punkt.

/** Mitte (mx,my), Richtung der Länge (ux,uy), Länge, Breite quer dazu, Oberkante z (absolut) */
export interface Stufe { mx: number; my: number; ux: number; uy: number; lang: number; breit: number; z: number }

/** Oberkante der höchsten Stufe unter (x,y), sonst NaN */
export function stufenHoehe(stufen: Stufe[]) {
  const raster = new Map<number, Stufe[]>();
  const schl = (cx: number, cy: number) => (cx + 4096) * 8192 + cy + 4096;
  for (const s of stufen) {
    const r = Math.hypot(s.lang, s.breit) / 2;
    for (let cx = Math.floor((s.mx - r) / 8); cx <= Math.floor((s.mx + r) / 8); cx++)
      for (let cy = Math.floor((s.my - r) / 8); cy <= Math.floor((s.my + r) / 8); cy++)
        (raster.get(schl(cx, cy)) ?? (raster.set(schl(cx, cy), []), raster.get(schl(cx, cy))!)).push(s);
  }
  return (x: number, y: number): number => {
    let best = NaN;
    for (const s of raster.get(schl(Math.floor(x / 8), Math.floor(y / 8))) ?? []) {
      const dx = x - s.mx, dy = y - s.my;
      if (Math.abs(dx * s.ux + dy * s.uy) <= s.lang / 2 && Math.abs(-dx * s.uy + dy * s.ux) <= s.breit / 2 && !(s.z <= best)) best = s.z;
    }
    return best;
  };
}
