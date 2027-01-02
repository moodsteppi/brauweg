import type { BufferGeometry, Group, Mesh } from 'three';
/**
 * Die Mühle ist EIN Netz, die Flügel sind mit dem Turm verwachsen. Hier kommen sie ab: alles, was in einem der vier Streifen vor der
 * Flügelebene liegt. Die Löcher, die dabei vorn in Dach und Holz entstehen, füllt ihre eigene, umgedrehte Rückseite, denn die hat keine Flügel.
 */
export const FLUEGEL = { nabe: [0.012, 0.602, 0.234], quer: [1, 0, -0.089], hoch: [0, 1, 0], weit: 0.6 } as const;
const WINKEL = [44, 142, 216.5, 323.5].map((g) => (g * Math.PI) / 180), LANG = 0.62;

/** Gibt die abgeschnittenen Flügel zurück, an derselben Stelle wie vorher. */
export function ohneFluegel(muehle: Group): Group {
  let netz!: Mesh; muehle.traverse((o) => { if ((o as Mesh).isMesh) netz = o as Mesh; });
  const g = netz.geometry as BufferGeometry, p = g.attributes.position!, alle = g.index!.array, bleibt: number[] = [], weg: number[] = [], [nx, ny, nz] = FLUEGEL.nabe;
  for (let k = 0; k < alle.length; k += 3) {
    const d = [alle[k]!, alle[k + 1]!, alle[k + 2]!];
    const ab = d.some((i) => {
      const x = p.getX(i) - nx, y = p.getY(i) - ny, vor = p.getZ(i) - (nz - 0.089 * x);
      // Nah an der Nabe liegen Dach und Fenster dicht dahinter, weit draußen ist nur Luft.
      const l = Math.hypot(x, y); if (vor < (l < 0.2 ? -0.03 : l < 0.3 ? -0.06 : -0.16)) return false;
      return l < 0.06 || WINKEL.some((w) => { const r = x * Math.cos(w) + y * Math.sin(w), q = Math.abs(-x * Math.sin(w) + y * Math.cos(w)); return r > 0 && r < LANG && q < 0.05 + (l < 0.28 ? 0.18 : 0.3) * r; });
    });
    (ab ? weg : bleibt).push(...d);
  }
  const mit = (x: number[]): BufferGeometry => { const n = g.clone(); n.setIndex(x); return n; };
  const fluegel = muehle.clone(); fluegel.traverse((o) => { if ((o as Mesh).isMesh) (o as Mesh).geometry = mit(weg); });
  // Die Rückseite dreht sich um die Dachspitze, und ihre eigene Spitze bleibt weg: Sonst stünden zwei nebeneinander.
  let sx = 0, sz = 0, sy = 0; for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i)) < 0.12 && p.getZ(i) < 0.12 && p.getY(i) > sy) { sx = p.getX(i); sy = p.getY(i); sz = p.getZ(i); }
  const hinten = muehle.children[0]!.clone(), nur: number[] = []; for (let k = 0; k < bleibt.length; k += 3) if (bleibt.slice(k, k + 3).every((i) => p.getY(i) < sy - 0.06 && p.getY(i) > 0.3 && p.getZ(i) < 0.1)) nur.push(...bleibt.slice(k, k + 3));
  netz.geometry = mit(bleibt);
  hinten.traverse((o) => { o.castShadow = false; if ((o as Mesh).isMesh) (o as Mesh).geometry = mit(nur); });
  hinten.rotation.y += Math.PI; hinten.position.x += 2 * sx; hinten.position.z += 2 * sz - 0.004; muehle.add(hinten);
  return fluegel;
}
