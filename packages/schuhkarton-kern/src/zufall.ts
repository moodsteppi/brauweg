/** Zufall aus einem Startwert (mulberry32). Math.random ist im Kern verboten: Gleicher Startwert, gleiche Runde. */
export function zufallAus(startwert: number): () => number {
  let a = startwert >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Eigener Startwert je Regelteil (FNV-1a über den Namen), damit sich die Folgen nicht gegenseitig verschieben. */
export function startwertFuer(startwert: number, name: string): number {
  let h = (2166136261 ^ startwert) >>> 0;
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 16777619) >>> 0;
  return h;
}

/** Zieht `anzahl` verschiedene Stücke. */
export function ziehe<T>(aus: readonly T[], anzahl: number, zufall: () => number): T[] {
  const rest = [...aus], weg: T[] = [];
  while (weg.length < anzahl && rest.length) weg.push(...rest.splice(Math.floor(zufall() * rest.length), 1));
  return weg;
}
