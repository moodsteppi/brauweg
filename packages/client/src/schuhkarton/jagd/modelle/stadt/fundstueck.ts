/**
 * Das Glänzende, das irgendwo in der Stadt liegt (stadtleben.ts im Kern): ein Knopf, eine Murmel oder eine Münze. Hat es jemand, schwebt es über ihm, und über jeder
 * Theke, an der man es haben will, steht eine Blase mit einem Stern. Hängt am selben Bastler wie das Getriebe und kostet darum keinen Zeichenaufruf.
 */
import { FUNDORTE } from '@brauweg/schuhkarton-kern/jagd/stadt';
import { abnehmer, type Fund, type Fundart } from '@brauweg/schuhkarton-kern/jagd/stadtleben';
import type { Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';
import { Matrix4, type Bone } from 'three';

import { FLECK, lage, type Bastler, type P2 } from '../../../modelle/stil-haus';
import { kreis } from '../formen';
import { knopf, papp, STEINLICHT } from './bau';
import { tropfen } from './grund';

const GOLD = '#f7c948', WEG = new Matrix4().makeScale(1e-4, 1e-4, 1e-4).setPosition(0, -9, 0);
export const stern = (r: number): P2[] => Array.from({ length: 10 }, (_, i): P2 => { const w = Math.PI / 2 + (i / 10) * 2 * Math.PI, q = i % 2 ? r * 0.45 : r; return [Math.cos(w) * q, Math.sin(w) * q]; });
/** So viele Theken können denselben Fund haben wollen. */
const BLASEN = 3;

export class Fundstueck {
  private readonly teile: Record<Fundart, Bone>;
  private readonly blasen: Bone[];
  constructor(k: Bastler) {
    const teil = (name: string, bau: () => void): Bone => { const b = k.gelenk(name); k.an(b, () => { bau(); for (const d of [0, Math.PI / 2]) k.bei(lage(0, 0, 0, d), () => k.fleck(FLECK.schein, 0.62, 0.62, '#ffe9a8', 0.55, 0)); }); b.matrix.copy(WEG); return b; };
    this.teile = {
      knopf: teil('fund-knopf', () => k.stueck(() => { k.bei(lage(0, 0, -0.035, 0, Math.PI / 2), () => k.drehkoerper([[0.2, 0], [0.22, 0.035], [0.2, 0.07]], 14, { ...papp('#ff7a5c', 1.2), licht: [0.35, 0] })); for (const d of [0, Math.PI]) k.bei(lage(0, 0, 0, d), () => k.bei(lage(0, 0, 0.037), () => knopf(k, 0.19, '#ff9a6c', 12))); })),
      murmel: teil('fund-murmel', () => k.stueck(() => { k.kugel(0.17, 10, { farbe: '#9be7ff', linie: 1.1, licht: [0.5, 0] }); for (const d of [0, Math.PI]) k.bei(lage(0, 0, 0, d), () => { k.bogen(0, 0, 0.1, '#e2694f', 5, -0.6, 2.2, 7); k.bei(lage(0, 0, 0.165), () => k.blatt(kreis(0.03, 6).map(([x, y]): P2 => [x + 0.05, y + 0.07]), { farbe: '#ffffff', licht: [0.6, 0] })); }); })),
      muenze: teil('fund-muenze', () => k.stueck(() => { k.bei(lage(0, 0, -0.025, 0, Math.PI / 2), () => k.drehkoerper([[0, 0], [0.2, 0], [0.21, 0.025], [0.2, 0.05], [0, 0.05]], 14, { ...papp(GOLD, 1.2), licht: [0.4, 0] })); for (const d of [0, Math.PI]) k.bei(lage(0, 0, 0, d), () => k.blatt(tropfen(0.11), papp('#c98f2c', 1), [], 0.03)); })),
    };
    this.blasen = Array.from({ length: BLASEN }, (_, i) => { const b = k.gelenk(`fund-blase${i}`); k.an(b, () => k.stueck(() => { k.blatt([...kreis(0.23, 14).slice(0, 10), [-0.06, -0.24], [0, -0.36], [0.06, -0.24], ...kreis(0.23, 14).slice(11)], { farbe: '#fffaf0', linie: 1.4, licht: [0.3, 0] }); k.blatt(stern(0.15), { farbe: GOLD, linie: 1, licht: [0.35, 0] }, [], 0.012); k.fleck(FLECK.schein, 0.5, 0.5, STEINLICHT, 0.2, 0); })); b.matrix.copy(WEG); return b; });
  }
  /** `traeger`: wo der steht, der es hat, wenn er zu sehen ist; `auge`: Die Blasen drehen sich dorthin. Alles örtlich. */
  stelle({ zeit, wurf, fund, traeger, auge }: { zeit: number; wurf: number; fund: Fund | null; traeger: Punkt3 | null; auge: Punkt3 }): void {
    const setze = (b: Bone, m: Matrix4): void => { b.matrix.copy(m); b.matrixWorldNeedsUpdate = true; }, liegt = fund && !fund.fertig && fund.mensch === null ? FUNDORTE[fund.ort]! : null, wo = fund && !fund.fertig ? liegt ?? (traeger && { ...traeger, y: traeger.y + 1.12 }) : null;
    for (const [art, b] of Object.entries(this.teile) as [Fundart, Bone][]) setze(b, wo && fund!.art === art ? lage(wo.x, wo.y + 0.36 + Math.sin(zeit * 2.2) * 0.07, wo.z, zeit * 1.6) : WEG);
    const theken = fund && !fund.fertig && fund.mensch !== null ? abnehmer(wurf, fund.art) : [];
    this.blasen.forEach((b, i) => { const t = theken[i]; setze(b, t ? lage(t.x, t.y + 1.42 + Math.sin(zeit * 3 + i) * 0.05, t.z, Math.atan2(auge.x - t.x, auge.z - t.z)) : WEG); });
  }
}
