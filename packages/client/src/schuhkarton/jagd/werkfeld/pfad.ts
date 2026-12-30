/**
 * Vom gezeichneten Umriss zum Zuschnitt: Liest einen SVG-Pfad (M L H V C Q A Z, nur große Buchstaben) als Punktreihen. So lassen sich Formen
 * hinschreiben, wie man sie zeichnen würde, und werden in modell.ts zu Pappe, Schlauch oder Band.
 */
export type Punkt2 = readonly [number, number];
export interface Punktreihe { punkte: Punkt2[]; zu: boolean }

/** So viele Stücke hat eine Kurve. Mehr sieht man bei dieser Größe nicht. */
const STUECKE = 9;
export function linienAus(d: string): Punktreihe[] {
  const alle: Punktreihe[] = [], teile = d.match(/[MLHVCQAZ]|-?(?:\d*\.\d+|\d+)/g) ?? [];
  let i = 0, art = 'M', x = 0, y = 0, jetzt: Punktreihe = { punkte: [], zu: false };
  const zahl = (): number => Number(teile[i++]);
  const hin = (nx: number, ny: number): void => { x = nx; y = ny; jetzt.punkte.push([x, y]); };
  while (i < teile.length) {
    if (/[A-Z]/.test(teile[i]!)) art = teile[i++]!;
    if (art === 'Z') { jetzt.zu = true; [x, y] = jetzt.punkte[0]!; continue; }
    if (art === 'M') { alle.push((jetzt = { punkte: [], zu: false })); hin(zahl(), zahl()); art = 'L'; }
    else if (art === 'L') hin(zahl(), zahl());
    else if (art === 'H') hin(zahl(), y);
    else if (art === 'V') hin(x, zahl());
    else if (art === 'Q') { const [a, b, c, e, x0, y0] = [zahl(), zahl(), zahl(), zahl(), x, y]; for (let k = 1; k <= STUECKE; k++) { const t = k / STUECKE, u = 1 - t; hin(u * u * x0 + 2 * u * t * a + t * t * c, u * u * y0 + 2 * u * t * b + t * t * e); } }
    else if (art === 'C') { const [a, b, c, e, f, g, x0, y0] = [zahl(), zahl(), zahl(), zahl(), zahl(), zahl(), x, y]; for (let k = 1; k <= STUECKE; k++) { const t = k / STUECKE, u = 1 - t; hin(u ** 3 * x0 + 3 * u * u * t * a + 3 * u * t * t * c + t ** 3 * f, u ** 3 * y0 + 3 * u * u * t * b + 3 * u * t * t * e + t ** 3 * g); } }
    else bogen(zahl(), zahl(), zahl(), zahl() === 1, zahl() === 1, zahl(), zahl());
  }
  function bogen(rx: number, ry: number, dreh: number, gross: boolean, uhr: boolean, x1: number, y1: number): void {
    const p = (dreh * Math.PI) / 180, c = Math.cos(p), s = Math.sin(p), [x0, y0] = [x, y], a = (c * (x0 - x1) + s * (y0 - y1)) / 2, b = (-s * (x0 - x1) + c * (y0 - y1)) / 2;
    const zuWeit = Math.max(1, Math.sqrt((a / rx) ** 2 + (b / ry) ** 2)), [r, q] = [rx * zuWeit, ry * zuWeit];
    const k = (gross === uhr ? -1 : 1) * Math.sqrt(Math.max(0, (r * r * q * q) / (r * r * b * b + q * q * a * a) - 1)), mx = (k * r * b) / q, my = (-k * q * a) / r;
    const von = Math.atan2((b - my) / q, (a - mx) / r), bis = Math.atan2((-b - my) / q, (-a - mx) / r);
    let weit = bis - von;
    if (uhr && weit < 0) weit += 2 * Math.PI;
    if (!uhr && weit > 0) weit -= 2 * Math.PI;
    const n = Math.max(2, Math.ceil(Math.abs(weit) / (Math.PI / 9)));
    for (let j = 1; j <= n; j++) { const w = von + (weit * j) / n, u = Math.cos(w) * r + mx, v = Math.sin(w) * q + my; hin(c * u - s * v + (x0 + x1) / 2, s * u + c * v + (y0 + y1) / 2); }
  }
  // Was sich schließt, soll seinen Anfang nicht zweimal nennen, und doppelte Punkte ergäben Kanten ohne Richtung.
  for (const r of alle) {
    r.punkte = r.punkte.filter((q, j) => j === 0 || Math.hypot(q[0] - r.punkte[j - 1]![0], q[1] - r.punkte[j - 1]![1]) > 1e-3);
    const a = r.punkte[0]!, e = r.punkte.at(-1)!;
    if (r.punkte.length > 2 && Math.hypot(a[0] - e[0], a[1] - e[1]) < 1e-3) { r.zu = true; r.punkte.pop(); }
  }
  return alle;
}

/** Ein Kreis oder Oval als Pfad. */
export const oval = (x: number, y: number, rx: number, ry = rx): string => `M${x + rx} ${y}A${rx} ${ry} 0 1 1 ${x - rx} ${y}A${rx} ${ry} 0 1 1 ${x + rx} ${y}Z`;
/** Ein Rechteck mit runden Ecken als Pfad. */
export const eckig = (x: number, y: number, b: number, h: number, r = 0): string => (r === 0 ? `M${x} ${y}H${x + b}V${y + h}H${x}Z`
  : `M${x + r} ${y}H${x + b - r}Q${x + b} ${y} ${x + b} ${y + r}V${y + h - r}Q${x + b} ${y + h} ${x + b - r} ${y + h}H${x + r}Q${x} ${y + h} ${x} ${y + h - r}V${y + r}Q${x} ${y} ${x + r} ${y}Z`);

/** Ein Band entlang einer Reihe: `aussen`, und bei geschlossenen das Loch darin. Offene Enden sind rund, außer es soll `stumpf` enden. */
export function bandUm({ punkte: p, zu }: Punktreihe, breite: number, stumpf = false): { aussen: Punkt2[]; loch: Punkt2[] | null } {
  const n = p.length, h = breite / 2, links: Punkt2[] = [], rechts: Punkt2[] = [];
  const richtung = (i: number): Punkt2 => { const a = p[(i + n) % n]!, b = p[(i + 1 + n) % n]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  for (let i = 0; i < n; i++) {
    const vor = !zu && i === n - 1 ? richtung(i - 1) : richtung(i), nach = !zu && i === 0 ? vor : richtung(i - 1), sx = -(vor[1] + nach[1]), sy = vor[0] + nach[0], l = Math.hypot(sx, sy) || 1, eng = Math.max(0.5, (sx * -vor[1] + sy * vor[0]) / l), k = h / eng / l;
    links.push([p[i]![0] + sx * k, p[i]![1] + sy * k]); rechts.push([p[i]![0] - sx * k, p[i]![1] - sy * k]);
  }
  if (zu) { const flaeche = (r: Punkt2[]): number => Math.abs(r.reduce((s, a, i) => { const b = r[(i + 1) % r.length]!; return s + a[0] * b[1] - b[0] * a[1]; }, 0)); return flaeche(links) > flaeche(rechts) ? { aussen: links, loch: rechts } : { aussen: rechts, loch: links }; }
  if (stumpf) return { aussen: [...links, ...rechts.reverse()], loch: null };
  const kappe = (um: Punkt2, von: Punkt2): Punkt2[] => [1, 2, 3].map((j) => { const w = (-j * Math.PI) / 4, x = von[0] - um[0], y = von[1] - um[1]; return [um[0] + x * Math.cos(w) - y * Math.sin(w), um[1] + x * Math.sin(w) + y * Math.cos(w)]; });
  return { aussen: [...links, ...kappe(p[n - 1]!, links[n - 1]!), ...rechts.reverse(), ...kappe(p[0]!, rechts[n - 1]!)], loch: null };
}

/** Schneidet eine Fläche auf einen geraden Streifen zu: alles, wovon die Koordinate `achse` (0 waagrecht, 1 senkrecht) zwischen `von` und `bis` liegt. */
export function streifenVon(p: readonly Punkt2[], achse: 0 | 1, von: number, bis: number): Punkt2[] {
  const seite = (q: readonly Punkt2[], grenze: number, r: 1 | -1): Punkt2[] => q.flatMap((a, i) => {
    const b = q[(i + 1) % q.length]!, da = (a[achse] - grenze) * r, db = (b[achse] - grenze) * r, k = da / (da - db);
    return [...(da >= 0 ? [a] : []), ...(da >= 0 !== db >= 0 ? [[a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k] as const] : [])];
  });
  return seite(seite(p, von, 1), bis, -1);
}
/** Liegt der Punkt in der Fläche? */
export function istIn(p: readonly Punkt2[], x: number, y: number): boolean {
  let drin = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [ax, ay] = p[i]!, [bx, by] = p[j]!; if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) drin = !drin; }
  return drin;
}
export const alsPfad = (p: readonly Punkt2[]): string => (p.length > 2 ? `M${p.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join('L')}Z` : '');
