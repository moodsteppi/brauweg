import { appendFileSync } from 'node:fs';
/** Das Haus gegen die Listen des Regelkerns: Was man sieht, muss da stehen, wo man dagegenläuft, und umgekehrt. */
import { Color, InstancedMesh, Matrix4, Mesh, PerspectiveCamera, SkinnedMesh, Vector3, type Bone, type LOD, type Object3D, type ShaderMaterial } from 'three';
import { describe, expect, it } from 'vitest';

import { ABLAGEN, DINGE, DINGMASS, DURCHGAENGE, HOCHPLATTEN, imKarton, INNEN, KAESTEN, KARTON, KARTONSACHEN, KARTONWAENDE, KARTONWEGE, KASTENMASS, LEITER, LOCHHOEHE, MAUER, MAUERN, MAUSELOECHER, MASCHINENTEILE, MOEBEL, PAPPE, STATIONEN, TUEREN, type Durchbruch, RAUMSCHIFF, RUMPF, RUTSCHBAHN, RUTSCHE } from '@brauweg/schuhkarton-kern/jagd/arena';
import { imGlashaus } from '@brauweg/schuhkarton-kern/jagd/biosphaere';
import { BADTUER, HEIZTUER } from '@brauweg/schuhkarton-kern/jagd/badezimmer';
import { GARAGE, GARAGENTIEFE, GARAGENTOR, TREPPE, VERBINDUNG } from '@brauweg/schuhkarton-kern/jagd/grund';
import { KRACHMACHER } from '@brauweg/schuhkarton-kern/jagd/krach';
import { SKINS } from '@brauweg/schuhkarton-kern/jagd/skins';
import { ROHRLOECHER, rohrDavor } from '@brauweg/schuhkarton-kern/jagd/rohre';
import { LOECHER } from '@brauweg/schuhkarton-kern/jagd/tunnel';
import { KARTONWERTE } from '@brauweg/schuhkarton-kern/jagd/werte';
import { WILDFLUCHTEN } from '@brauweg/schuhkarton-kern/jagd/wildgarten';
import type { Ausgangfarbe, DingArt, DingStand, DurchgangSicht, DurchgangZustand, KastenSicht, Krater, Raum, SkinId, Pannenart, WerkzeugSicht } from '@brauweg/schuhkarton-kern/jagd/typen';

import { station } from '../../modelle/alien/pflicht';
import { tiefe } from '../ebene';
import { baueDinge, HEBEHOEHE, type Dingmodell } from './dinge';
import { sichthoehe, TEPPICH } from './formen';
import { baueHaus, SCHNITT, type Hausmodell } from './haus';
import { KARTONSCHNITT } from './karton';
import { GLAESER, GLAS, glaslage, GLASPLATZ, GLASZEITEN } from './glaslage';
import { ALLE_RAEUME, auskunft, Blickfeld } from './raumblick';
import { baueSpuren } from './spuren';
import { TRUEMMERHOEHE } from './truemmer';
import { WIESENRAND } from './umgebung';
import { gezeichneteEcken } from '../../modelle/stil-haus';

/** Was gezeichnet wird; das Dach der Garage gibt es nur in der Sicht der Menschen. */
const EIGENE: ReadonlySet<string> = new Set(['umgebung', 'wildwelt', 'wildfluchten']);
/** Steht im Terrarienraum und kostet mit, hat für seine Formen aber eine eigene Probe (aquarium/aquarium.test.ts). */
const BECKEN = 'aquarium';
const gezeichnet = (h: Hausmodell): Mesh[] => { const l: Mesh[] = []; for (const kind of h.gruppe.children) if (!EIGENE.has(kind.name) && h.gruppe.visible) kind.traverseVisible((o) => { if ((o as Mesh).isMesh && !(o instanceof InstancedMesh)) l.push(o as Mesh); }); return l; };
/** Auch, was gerade nicht gezeichnet wird. Ohne das, was hinter dem Zaun steht, ohne den Wildgarten und ohne das Ziegeldach darüber: Sie haben eigene Proben (umgebung.test.ts, wildgarten/wildgarten.test.ts, wildgarten/fluchtorte.test.ts, ziegeldach.test.ts). */
const netze = (h: Hausmodell | Dingmodell): Mesh[] => { const l: Mesh[] = []; for (const kind of h.gruppe.children) if (!EIGENE.has(kind.name) && kind.name !== BECKEN && kind.name !== 'ziegeldach') kind.traverse((o) => { if ((o as Mesh).isMesh && !(o instanceof InstancedMesh)) l.push(o as Mesh); }); return l; };
/**
 * Alle gezeichneten Ecken der Flächen in der Welt, so wie die Grafikkarte sie setzt, je mit dem Namen ihres Gelenks (ohne Gelenk: null);
 * mit `teil` nur die an Gelenken, die so heißen. Die Höhe zählt wie im Kern: In der Garage liegt das Bild tiefer als die Regeln (ebene.ts), und das ist hier wieder herausgerechnet. Ob ein Gelenk passt, wird einmal je Gelenk gefragt, und ein Netz ohne passendes Gelenk kostet nichts; die übrigen geht jeder Aufruf ganz durch. Wer viele Gelenke ansieht, ruft darum trotzdem einmal auf und teilt selbst auf. Jede Ecke kommt einmal, in der Reihenfolge, in der die Dreiecke sie zuerst nennen.
 */
function eckenJe(h: Hausmodell | Dingmodell, teil = /./): [string | null, Vector3][] {
  h.gruppe.updateMatrixWorld(true);
  const aus: [string | null, Vector3][] = [];
  for (const netz of netze(h).filter((n) => n.name === 'flaechen')) {
    const ort = netz.geometry.getAttribute('position'), haut = netz instanceof SkinnedMesh ? { an: netz.geometry.getAttribute('skinIndex'), namen: netz.skeleton.bones.map((b) => b.name) } : null;
    const passt = haut?.namen.map((name) => teil.test(name));
    if (passt && !passt.includes(true)) continue;
    if (netz instanceof SkinnedMesh) netz.skeleton.update();
    const schon = new Uint8Array(ort.count);
    for (const i of gezeichneteEcken(netz.geometry)) {
      if (schon[i]) continue;
      schon[i] = 1;
      const nr = haut?.an.getX(i), gelenk = nr === undefined ? null : haut!.namen[nr]!;
      if (nr !== undefined && !passt![nr]) continue;
      const v = new Vector3().fromBufferAttribute(ort, i);
      (netz instanceof SkinnedMesh ? netz.applyBoneTransform(i, v) : v).applyMatrix4(netz.matrixWorld);
      v.y += tiefe(v);
      aus.push([gelenk, v]);
    }
  }
  return aus;
}
const ecken = (h: Hausmodell | Dingmodell, teil?: RegExp): Vector3[] => eckenJe(h, teil).map(([, e]) => e);
const dreiecke = (h: Hausmodell): number => gezeichnet(h).reduce((s, n) => s + gezeichneteEcken(n.geometry).length / 3, 0);
const dreieckeIn = (o: Object3D): number => { let n = 0; o.traverseVisible((e) => { if ((e as Mesh).isMesh && !(e instanceof InstancedMesh) && (e as Mesh).geometry.index) n += gezeichneteEcken((e as Mesh).geometry).length / 3; }); return n; };
/** Die Ausgänge mit Schild, Balken und Schlössern. Käfig und Steigrohr haben ihr eigenes Aussehen (fliegerecke.test.ts), ohne Bretter und Zettel. */
const IM_HAUS = DURCHGAENGE.filter((d) => d.hinaus && d.art !== 'grabung' && d.art !== 'flieger' && d.art !== 'filter' && d.art !== 'wurmloch' && !(d.art in WILDFLUCHTEN));
const alle = (zustand: DurchgangZustand, auf = 0, farbe: Ausgangfarbe = 0): DurchgangSicht[] => DURCHGAENGE.map(({ nr, hinaus }) => ({ nr, zustand, riegel: 3, auf, fortschritt: 0, farbe: hinaus && zustand !== 'zu' ? farbe : null, drin: false }));
const laufe = (h: Hausmodell, s: number): void => { for (let t = 0; t < s; t += 1 / 30) h.aktualisieren(1 / 30); };
const knochen = (h: Hausmodell | Dingmodell, name: string): number[] => {
  let k: Bone | null = null;
  h.gruppe.traverse((o: Object3D) => { if (o.name === name) k = o as Bone; });
  return [...k!.matrix.elements];
};
/**
 * Baut beim ersten Gebrauch und merkt sich das Ergebnis. Nicht in `beforeAll`: Dort gilt eine Frist von 10 s, und ein Haus braucht auf einem langsamen Rechner fast so lange.
 * Gemerkt werden nur Abschriften in Zahlen, nie ein Haus: Davon hielte sonst jede Gruppe eines im Speicher. Keine Probe darf sie verändern.
 */
const einmal = <T>(bau: () => T): (() => T) => { let w: { t: T } | null = null; return () => (w ??= { t: bau() }).t; };
/** Die Matrizen aller Gelenke, die so heißen, in Zahlen abgeschrieben; was `knochen` liefert, nur für viele auf einmal. */
type Gelenke = ReadonlyMap<string, readonly number[]>;
const gelenke = (h: Hausmodell, teil: RegExp): Gelenke => { const l = new Map<string, readonly number[]>(); h.gruppe.traverse((o) => { if (teil.test(o.name)) l.set(o.name, [...o.matrix.elements]); }); return l; };
/** Ein Gelenk, das auf null geschrumpft ist, sieht man nicht. */
const zuSehen = (l: Gelenke, name: string): boolean => l.get(name)![0] !== 0;
/** Ecken in Zahlen, je drei eine, mit dem Namen ihres Gelenks: Das Haus dazu ist längst entsorgt. */
interface Eckenschrift { namen: readonly (string | null)[]; gelenk: Uint16Array; ort: Float64Array }
function schreibeEcken(h: Hausmodell, teil?: RegExp): Eckenschrift {
  const l = eckenJe(h, teil), nummern = new Map<string | null, number>(), gelenk = new Uint16Array(l.length), ort = new Float64Array(3 * l.length);
  l.forEach(([name, e], i) => { if (!nummern.has(name)) nummern.set(name, nummern.size); gelenk[i] = nummern.get(name)!; e.toArray(ort, 3 * i); });
  return { namen: [...nummern.keys()], gelenk, ort };
}
/** Dasselbe wie `ecken`, nur aus der Abschrift; jeder Aufruf gibt neue Vektoren her. */
function liesEcken({ namen, gelenk, ort }: Eckenschrift, teil = /./): Vector3[] {
  const passt = namen.map((n) => n === null || teil.test(n)), aus: Vector3[] = [];
  for (let i = 0; i < gelenk.length; i++) if (passt[gelenk[i]!]) aus.push(new Vector3().fromArray(ort, 3 * i));
  return aus;
}
/** Wo ein Gelenk im Haus ist. Seine eigene Matrix zählt in der Garage in deren Plan. */
const ortVon = (h: Hausmodell, name: string): Vector3 => { h.gruppe.updateMatrixWorld(true); return new Vector3().setFromMatrixPosition(h.gruppe.getObjectByName(name)!.matrixWorld); };
const hausFuer = (rolle: 'alien' | 'mensch', guete: 'hoch' | 'niedrig' = 'niedrig'): Hausmodell => { const h = baueHaus({ guete }); h.ansicht(rolle); h.aktualisieren(0); return h; };
/** Die Ecken des Hauses, so wie es nach dem Bauen dasteht, je Sicht einmal abgeschrieben. Für Proben, die nur schauen; wer etwas bewegt oder die Sicht wechselt, baut sich sein eigenes. */
const DASTEHEND = { mensch: einmal(() => stehend('mensch')), alien: einmal(() => stehend('alien')) };
const stehend = (rolle: 'alien' | 'mensch'): Eckenschrift & { technik: Float64Array } => {
  const h = hausFuer(rolle), ort = (h.gruppe.getObjectByName('planetentechnik') as Mesh).geometry.getAttribute('position'), technik = new Float64Array(3 * ort.count), e = new Vector3();
  for (let i = 0; i < ort.count; i++) e.fromBufferAttribute(ort, i).toArray(technik, 3 * i);
  const l = { ...schreibeEcken(h), technik };
  h.entsorgen();
  return l;
};
const eckenFuer = (rolle: 'alien' | 'mensch', teil?: RegExp): Vector3[] => liesEcken(DASTEHEND[rolle](), teil);
/** Die Ecken vom Silberrahmen des kleinen Planeten; `ecken` kennt sie nicht, denn sie hängen an keinem Gelenk. */
const technikFuer = (rolle: 'alien' | 'mensch'): Vector3[] => { const { technik } = DASTEHEND[rolle](); return Array.from({ length: technik.length / 3 }, (_, i) => new Vector3().fromArray(technik, 3 * i)); };
const ueber = (r: { x: number; z: number; b: number; t: number }, rand: number) => (e: Vector3): boolean => Math.abs(e.x - r.x) <= r.b / 2 + rand && Math.abs(e.z - r.z) <= r.t / 2 + rand;
/** Wie genau es an seiner Station dorthin schaut: 1 genau, 0 quer dazu. */
const richtungZu = (art: Pannenart, x: number, z: number): number => { const { ort, winkel } = station(art), weit = Math.hypot(x - ort.x, z - ort.z); return ((x - ort.x) * Math.sin(winkel) + (z - ort.z) * Math.cos(winkel)) / weit; };
/** Krachmacher liegen mit Absicht im Weg; man läuft über sie hinweg. */
const ohneKrach = (e: Vector3): boolean => !KRACHMACHER.some((m) => ueber({ x: m.x, z: m.z, b: m.b || 2 * m.r, t: m.t || 2 * m.r }, 0.35)(e));
const hoechste = (l: readonly Vector3[]): number => Math.max(-9, ...l.map((e) => e.y));
/** Wie weit die fernste Ecke waagerecht von einem Ort weg ist. */
const fernste = (l: readonly Vector3[], ort: { x: number; z: number }): number => Math.max(0, ...l.map((e) => Math.hypot(e.x - ort.x, e.z - ort.z)));

function altEckenJe(h: Hausmodell | Dingmodell, teil = /./): [string | null, Vector3][] {
  h.gruppe.updateMatrixWorld(true);
  const aus: [string | null, Vector3][] = [];
  for (const netz of netze(h).filter((n) => n.name === 'flaechen')) {
    const ort = netz.geometry.getAttribute('position');
    if (netz instanceof SkinnedMesh) netz.skeleton.update();
    for (const i of new Set(gezeichneteEcken(netz.geometry))) {
      const gelenk = netz instanceof SkinnedMesh ? netz.skeleton.bones[netz.geometry.getAttribute('skinIndex').getX(i)]!.name : null;
      if (gelenk !== null && !teil.test(gelenk)) continue;
      const v = new Vector3().fromBufferAttribute(ort, i);
      (netz instanceof SkinnedMesh ? netz.applyBoneTransform(i, v) : v).applyMatrix4(netz.matrixWorld);
      v.y += tiefe(v);
      aus.push([gelenk, v]);
    }
  }
  return aus;
}

const FILTER = [/./, /^(?!sabotage-)/, /^(fest|oben)-/, /^boden-/, /^(oben|wand)-/, /^(frei|sperre)-\d+-0$|^seil-\d+$/, /^glasdeckel-2$/, /^streich-pfeil-3$/, /^gibtesnicht$/];
const gleich = (x: [string | null, Vector3][], y: [string | null, Vector3][]): number => { if (x.length !== y.length) return -1; for (let i = 0; i < x.length; i++) { const [n, v] = x[i]!, [m, w] = y[i]!; if (n !== m || !Object.is(v.x, w.x) || !Object.is(v.y, w.y) || !Object.is(v.z, w.z)) return i; } return -2; };
const melde = (o: object): void => appendFileSync(process.env.MESSDATEI!, JSON.stringify(o) + '\n');
describe('Vergleich', () => {
  it.each([['mensch', 'niedrig'], ['alien', 'niedrig'], ['mensch', 'hoch'], ['alien', 'hoch']] as const)('%s %s', (rolle, guete) => {
    const h = hausFuer(rolle, guete);
    for (const bewegt of [false, true]) {
      if (bewegt) { h.durchgaenge(alle('offen')); laufe(h, 1); }
      for (const f of FILTER) { const x = altEckenJe(h, f), y = eckenJe(h, f), erg = gleich(x, y); melde({ was: 'eckenJe', rolle, guete, bewegt, f: String(f), ecken: x.length, erg }); expect(erg).toBe(-2); }
    }
    h.entsorgen();
  }, 1_000_000);
  it('Dinge', () => { const m = baueDinge({ guete: 'niedrig' }), x = altEckenJe(m), erg = gleich(x, eckenJe(m)); melde({ was: 'Dinge', ecken: x.length, erg }); expect(erg).toBe(-2); });
  it.each(['mensch', 'alien'] as const)('Abschrift %s', (rolle) => {
    for (const f of FILTER) { const h = hausFuer(rolle), x = altEckenJe(h, f).map(([, e]): [null, Vector3] => [null, e]), y = eckenFuer(rolle, f).map((e): [null, Vector3] => [null, e]), erg = gleich(x, y); h.entsorgen(); melde({ was: 'Abschrift', rolle, f: String(f), ecken: x.length, erg }); expect(erg).toBe(-2); }
    expect(eckenFuer(rolle)[0]).not.toBe(eckenFuer(rolle)[0]);
  }, 1_000_000);
});
describe('Technik', () => { it.each(['mensch', 'alien'] as const)('Rahmen %s', (rolle) => { const h = hausFuer(rolle), t = (h.gruppe.getObjectByName('planetentechnik') as Mesh).geometry.getAttribute('position'), x: [null, Vector3][] = []; for (let i = 0; i < t.count; i++) x.push([null, new Vector3().fromBufferAttribute(t, i)]); const erg = gleich(x, technikFuer(rolle).map((e): [null, Vector3] => [null, e])); h.entsorgen(); melde({ was: 'Technik', rolle, ecken: x.length, erg }); expect(erg).toBe(-2); }, 1_000_000); });
