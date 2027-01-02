/**
 * Der Weg im großen Aquarium: durch welche Wasserhaut es hinein- und hinausgeht, und drinnen in alle Richtungen um das Riff herum. Der Wegweiser (wegweiser.ts) kennt nur den Boden;
 * hier zählt auch die Höhe, denn die Kiste auf dem Riff liegt genau über der in der Höhle.
 */
import { BECKEN, RIFFHOEHLE, RIFFSIMS, STEGBRETT, WASSERHAUT, WRACK } from '@brauweg/schuhkarton-kern/jagd/aquarium';
import { imWasser } from '@brauweg/schuhkarton-kern/jagd/beckenleben';
import { MOMOTISCH } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';
import type { Punkt, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';
import { MENSCH, TAUCHEN } from '@brauweg/schuhkarton-kern/jagd/werte';

type Ort = Punkt & { y?: number };
export interface Wasserweg { weg: Ort[]; laenge: number }
type Zufuss = (von: Ort, ziele: readonly Punkt[]) => Wasserweg | null;

const weit3 = (a: Punkt3, b: Punkt3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z), dreid = (o: Ort): Punkt3 => ({ x: o.x, y: o.y ?? 0, z: o.z });
export const unterWasser = (o: Ort): boolean => imWasser(dreid(o));
/** Ein Punkt davor, einer gleich dahinter. Immer dieselben Objekte: Der Wegweiser merkt sich Wege je Ziel. */
const HAEUTE = [WASSERHAUT.unten, WASSERHAUT.oben].map(({ x0, x1, y0 }) => ({ hoch: y0, davor: { x: (x0 + x1) / 2, y: y0, z: BECKEN.z0 - 0.6 }, drin: { x: (x0 + x1) / 2, y: y0 + 0.3, z: BECKEN.z0 + BECKEN.glas + 0.6 } }));
const H = RIFFHOEHLE, MUND = (H.mund.z0 + H.mund.z1) / 2, VORM_MUND: Punkt3 = { x: H.x1 + 0.7, y: 0.4, z: MUND }, IM_MUND: Punkt3 = { x: H.x1 - 0.6, y: 0.2, z: MUND };
/** Zwischen dem Mund und dem Streifen vor der oberen Wasserhaut steht die Ecke vom Riff. */
const AN_DER_ECKE: Punkt3 = { x: H.x1 + 0.6, y: 1.4, z: H.z0 - 0.5 }, vorDemRiff = (p: Punkt3): boolean => p.x < H.x1 + 0.3 && p.z <= H.z0;
const hinterDerEcke = (p: Punkt3): boolean => p.x >= H.x1 && p.z > H.z0 && p.y < H.dach;
/** Vom Riff herunter und hinauf geht es außen herum: Mitten hindurch steht Stein. */
const UEBERM_SIMS: Punkt3 = { x: H.x1 + 0.6, y: RIFFSIMS.hoehe + 0.8, z: (RIFFSIMS.z0 + H.z0) / 2 };
const inHoehle = (p: Punkt3): boolean => p.x < H.x1 && p.z > H.z0 && p.y < H.dach, ueberRiff = (p: Punkt3): boolean => p.x < H.x1 && p.z > H.z0 && !inHoehle(p);
/** So nah an einem Zwischenpunkt geht es schon weiter, und so viel zusätzlich kostet es, erst auf den Tisch zu steigen. */
const NAH = 0.8, AUF_DEN_TISCH = 7, OBEN = MOMOTISCH.hoehe - 0.5;
/** Vom Tisch aufs Brett geht es gerade hinüber: Wer schräg läuft, fällt neben ihm hinunter. */
const AM_STEG = { x: (STEGBRETT.x0 + STEGBRETT.x1) / 2, y: STEGBRETT.hoehe, z: STEGBRETT.z0 - 0.3 };
/** So weit (m) hält man Abstand vom Wrack. */
const AM_WRACK = 0.6;
/** In der Scheibe steckt man schon in der Wasserhaut, aber noch nicht im Wasser: Für den Wegweiser draußen ist dort Wand, und das Zeichen verschwände genau dann, wenn man hindurchgeht. */
export const inDerHaut = ({ x, y = 0, z }: Ort): boolean => z > BECKEN.z0 - 0.7 && z <= BECKEN.z0 + BECKEN.glas && Object.values(WASSERHAUT).some((h) => x > h.x0 - 0.4 && x < h.x1 + 0.4 && Math.abs(y - h.y0) < 1.4);
/** Ein Meter im Wasser dauert so viel länger als einer zu Fuß. */
const LANGSAMER = MENSCH.tempo / TAUCHEN.tempo;

/** Wer tief schwimmt, stößt ans Wrack: Der Weg macht einen Bogen darum, auf der Seite, an der er ohnehin vorbeikommt, und nie zwischen ihm und der Wand. */
function umsWrack(von: Punkt3, weg: readonly Punkt3[]): Punkt3[] {
  const { x, z, r, hoehe } = WRACK, aus: Punkt3[] = [];
  weg.forEach((b, i) => {
    const a = i ? weg[i - 1]! : von, dx = b.x - a.x, dz = b.z - a.z, q = dx * dx + dz * dz, s = q > 0 ? Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / q)) : 0;
    const ox = a.x + dx * s - x, oz = a.z + dz * s - z, d = Math.hypot(ox, oz), y = a.y + (b.y - a.y) * s;
    // Liegt das Ziel selbst dicht daran, geht es geradewegs hin.
    if (s > 0.02 && s < 0.98 && d < r + 0.4 && y < hoehe + 0.1) {
      const nx = d > 0.01 ? ox / d : 0, nz = d > 0.01 ? oz / d : -1, wand = z + nz * (r + AM_WRACK) > BECKEN.z1 - 0.4, seite = wand ? -1 : 1;
      aus.push({ x: x + nx * seite * (r + AM_WRACK), y, z: z + nz * seite * (r + AM_WRACK) });
    }
    aus.push(b);
  });
  return aus;
}
/** Im Wasser von hier nach dort. */
export function schwimmweg(von: Punkt3, nach: Punkt3): Wasserweg {
  const zwischen: Punkt3[] = [];
  if (inHoehle(von) && !inHoehle(nach)) zwischen.push(IM_MUND, VORM_MUND, ...(vorDemRiff(nach) ? [AN_DER_ECKE] : []));
  if (ueberRiff(von) && nach.y < RIFFSIMS.hoehe - 0.5 && !ueberRiff(nach)) zwischen.push(UEBERM_SIMS);
  if (inHoehle(nach) && !inHoehle(von)) zwischen.push(...(vorDemRiff(von) ? [AN_DER_ECKE] : []), VORM_MUND, IM_MUND);
  if (ueberRiff(nach) && von.y < RIFFSIMS.hoehe - 0.5 && !ueberRiff(von)) zwischen.push(UEBERM_SIMS);
  // Vom Wrack zur oberen Wasserhaut schnitte der gerade Weg unten die Ecke vom Riff.
  if (!zwischen.length && ((vorDemRiff(nach) && hinterDerEcke(von)) || (vorDemRiff(von) && hinterDerEcke(nach)))) zwischen.push(AN_DER_ECKE);
  // Wer schon weiter ist als ein Zwischenpunkt, soll nicht zu ihm zurück.
  while (zwischen.length && (weit3(von, zwischen[0]!) < NAH || (zwischen[1] && weit3(von, zwischen[1]) < weit3(zwischen[0]!, zwischen[1])))) zwischen.shift();
  const weg = umsWrack(von, [...zwischen, nach]);
  return { weg, laenge: weg.reduce((n, p, i) => n + weit3(p, i ? weg[i - 1]! : von), 0) };
}
const kuerzer = (a: (Wasserweg & { dauert: number }) | null, b: (Wasserweg & { dauert: number }) | null): (Wasserweg & { dauert: number }) | null => (!a || (b && b.dauert < a.dauert) ? b : a);

/** Durch die nächste Wasserhaut zu etwas unter Wasser, oder drinnen geradewegs hin. `zufuss`: der Wegweiser draußen. */
export function wegInsWasser(von: Ort, ziele: readonly Ort[], zufuss: Zufuss): Wasserweg | null {
  const hier = dreid(von); let bester: (Wasserweg & { dauert: number }) | null = null;
  for (const o of ziele) {
    const ziel = dreid(o);
    // Das letzte Stück ist das Ziel selbst: Daran erkennt die Anzeige, was es ist.
    const mitZiel = (w: Wasserweg): Ort[] => [...w.weg.slice(0, -1), o];
    if (unterWasser(hier)) { const w = schwimmweg(hier, ziel); bester = kuerzer(bester, { weg: mitZiel(w), laenge: w.laenge, dauert: w.laenge * LANGSAMER }); continue; }
    for (const h of HAEUTE) {
      // Steht man schon davor, zeigt es hindurch: Sonst bliebe das Zeichen auf dem eigenen Kopf stehen.
      // Vom Boden aus nie durch die obere: Dafür müsste man erst auf den Tisch, und durch die untere läuft man einfach hinein.
      if (h.hoch > 0 && hier.y < OBEN) continue;
      const davor = weit3(hier, h.davor) < NAH || (inDerHaut(hier) && weit3(hier, h.davor) < 1.6), hin = davor ? { weg: [], laenge: 0 } : zufuss(von, [h.davor]); if (!hin) continue;
      const w = schwimmweg(h.drin, ziel), steg = h.hoch > 0 && hier.z < STEGBRETT.z0 - NAH ? [AM_STEG] : [];
      bester = kuerzer(bester, { weg: [...steg, ...hin.weg, h.drin, ...mitZiel(w)], laenge: hin.laenge + weit3(h.davor, h.drin) + w.laenge, dauert: hin.laenge + w.laenge * LANGSAMER });
    }
  }
  return bester && { weg: bester.weg, laenge: bester.laenge };
}
/** Aus dem Wasser heraus zu etwas im Haus. Auf den Tisch geht es lieber durch die obere. */
export function wegAusDemWasser(von: Punkt3, ziele: readonly Ort[], zufuss: Zufuss): Wasserweg | null {
  let bester: (Wasserweg & { dauert: number }) | null = null;
  for (const h of HAEUTE) for (const o of ziele) {
    const danach = zufuss(h.davor, [o]); if (!danach) continue;
    const w = schwimmweg(von, h.drin), auf = h.hoch === 0 && (o.y ?? 0) > OBEN ? AUF_DEN_TISCH : 0, hindurch = weit3(von, h.drin) < NAH || (inDerHaut(von) && weit3(von, h.davor) < 1.6);
    bester = kuerzer(bester, { weg: [...(hindurch ? [] : w.weg), h.davor, ...danach.weg], laenge: w.laenge + weit3(h.drin, h.davor) + danach.laenge, dauert: w.laenge * LANGSAMER + danach.laenge + auf });
  }
  return bester && { weg: bester.weg, laenge: bester.laenge };
}
