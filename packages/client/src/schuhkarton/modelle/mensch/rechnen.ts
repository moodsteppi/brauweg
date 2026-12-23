/** Kleine Rechenhelfer. Alles hängt an dt, nie an der Bildrate. */
export const klemme = (x: number, a: number, b: number): number => (x < a ? a : x > b ? b : x);
export const mische = (a: number, b: number, t: number): number => a + (b - a) * t;
/** Weicher Übergang von 0 nach 1 zwischen a und b. */
export function stufe(a: number, b: number, x: number): number {
  const t = klemme((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}
/** Nähert sich dem Ziel; bei 30 und 120 Bildern gleich schnell. */
export const zieh = (ist: number, soll: number, tempo: number, dt: number): number => soll + (ist - soll) * Math.exp(-tempo * dt);
export const bruch = (x: number): number => x - Math.floor(x);
export const welle = (x: number): number => Math.sin(x * Math.PI * 2);

/** Weiche Kurve durch Stützwerte: `[zeit, wert]`, zeitlich geordnet. */
export function spur(t: number, ...stuetzen: readonly (readonly [number, number])[]): number {
  let vor = stuetzen[0]!;
  if (t <= vor[0]) return vor[1];
  for (const s of stuetzen) {
    if (t < s[0]) return mische(vor[1], s[1], stufe(vor[0], s[0], t));
    vor = s;
  }
  return vor[1];
}

/** Pseudozufall ohne Zustand: gleiche Zahl, gleicher Wert. So ist jedes Prüfbild wiederholbar. */
export function wuerfel(n: number): number {
  return bruch(Math.sin(n * 127.1 + 11.7) * 43758.5453);
}
