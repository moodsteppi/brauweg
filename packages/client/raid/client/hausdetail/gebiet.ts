// Aufgewertete Häuser rund um den Brauweg 16: Gebiet und Schalter. Alles unter hausdetail/ ist hier zu Hause und kommt NICHT aus der
// Werkstatt; in stadt.ts und haupt.ts stehen nur kurze Einhängepunkte (Suchwort „hausdetail“), die ein Abgleich mitnehmen muss.

/** Mitte (Brauweg 16) und Umkreis in Metern, Datenkoordinaten (x Ost, y Nord). Größerer Umkreis = mehr Häuser, sonst nichts zu tun */
export const DETAIL_MITTE = { x: -759, y: -145 }, DETAIL_UMKREIS = 500;
export const imDetail = (x: number, y: number) => Math.hypot(x - DETAIL_MITTE.x, y - DETAIL_MITTE.y) < DETAIL_UMKREIS;

const params = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);
/** ?ohnedetail schaltet alles ab (Vergleichsbilder), ?detailohne=wand,fenster,tueren,anbauten einzelne Teile */
const ohne = new Set((params.get('detailohne') ?? '').split(','));
export const DETAIL_AN = !params.has('ohnedetail');
export const teilAn = (t: 'wand' | 'fenster' | 'tueren' | 'anbauten') => DETAIL_AN && !ohne.has(t);
