// Aufgewertete Häuser rund um den Brauweg 16 und den Markt: Gebiete und Schalter. Alles unter hausdetail/ ist hier zu Hause und kommt NICHT aus
// der Werkstatt; in stadt.ts und haupt.ts stehen nur kurze Einhängepunkte (Suchwort „hausdetail“), die ein Abgleich mitnehmen muss.

/** Kreise in Datenkoordinaten (x Ost, y Nord), r in Metern. Mehr oder größere Kreise = mehr Häuser, sonst nichts zu tun. nah = so weit um die
 *  Kamera stehen die festen Teile (Bänke, Rinnen, Gesimse). Am Markt zeichnet das Handy schon ohne sie fast dreimal so viele Wanddreiecke wie am
 *  Brauweg (gemessen 911.000 gegen 349.000), deshalb dort 30 statt 45 m: im Mittel 56.000 statt 93.000 Dreiecke */
export const GEBIETE = [
  { name: 'Brauweg 16', x: -759, y: -145, r: 500, nah: { pc: 95, handy: 45 } },
  { name: 'Markt', x: -127, y: 498, r: 250, nah: { pc: 95, handy: 30 } }, // Rundenbeginn (START_STANDARD in raum.ts)
] as const;
/** rand = so viele Meter über den Kreis hinaus gilt es noch */
export const imDetail = (x: number, y: number, rand = 0) => GEBIETE.some((g) => Math.hypot(x - g.x, y - g.y) < g.r + rand);
/** Nahbereich des Gebiets, zu dessen Mitte es (gemessen am Radius) am nächsten liegt */
export function nahRadius(x: number, y: number, handy: boolean): number {
  let best: (typeof GEBIETE)[number] = GEBIETE[0], bd = Infinity;
  for (const g of GEBIETE) { const d = Math.hypot(x - g.x, y - g.y) / g.r; if (d < bd) { bd = d; best = g; } }
  return handy ? best.nah.handy : best.nah.pc;
}

const params = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);
/** ?ohnedetail schaltet alles ab (Vergleichsbilder), ?detailohne=wand,fenster,tueren,anbauten einzelne Teile */
const ohne = new Set((params.get('detailohne') ?? '').split(','));
export const DETAIL_AN = !params.has('ohnedetail');
export const teilAn = (t: 'wand' | 'fenster' | 'tueren' | 'anbauten') => DETAIL_AN && !ohne.has(t);
