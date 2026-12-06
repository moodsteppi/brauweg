/**
 * Zufall für das Geben, wie bei Mau-Mau und Bauernskat (Begründung dort):
 * mit der geheimen Hex-Basis des Tisches sfc32, sonst ein Zahlen-Seed für Tests.
 */


function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sfc32(a: number, b: number, c: number, d: number): () => number {
  return () => {
    a >>>= 0; b >>>= 0; c >>>= 0; d >>>= 0;
    let t = (a + b) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    d = (d + 1) | 0;
    t = (t + d) | 0;
    c = (c + t) | 0;
    return (t >>> 0) / 4294967296;
  };
}

function worte(hex: string): [number, number, number, number] {
  const s = hex.replace(/[^0-9a-f]/gi, '').padEnd(32, '0').slice(0, 32);
  return [0, 8, 16, 24].map((i) => Number.parseInt(s.slice(i, i + 8), 16) >>> 0) as [number, number, number, number];
}

/** Zufallsquelle für die Gabe Nummer `zaehler` einer Partie. */
export function gabeRng(seed: number, seedHex: string | null, zaehler: number): () => number {
  if (!seedHex) return mulberry32((seed + zaehler * 0x9e3779b1) >>> 0);
  const [a, b, c, d] = worte(seedHex);
  const rng = sfc32(a ^ (zaehler + 1), b ^ Math.imul(zaehler + 1, 0x9e3779b1), c, d);
  for (let i = 0; i < 20; i++) rng();
  return rng;
}

export function mische<T>(feld: readonly T[], rng: () => number): T[] {
  const out = [...feld];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}
