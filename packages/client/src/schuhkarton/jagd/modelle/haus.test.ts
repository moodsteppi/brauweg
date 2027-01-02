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
import { kastenschau } from './moebelbau';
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
      // Gibt der Bau ein Gelenk eines anderen Bastlers an, steht hier 65535 (indexOf ergab -1). Das soll auffallen und nicht als „passt nicht“ durchgehen.
      if (nr !== undefined && passt![nr] === undefined) throw new Error(`Ecke ${i} hängt an keinem Gelenk (${nr})`);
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

describe('Das Haus', () => {
  // Rund 16.000 davon sind die Bäume im Garten, 6000 die drei Sabotage-Maschinen, gut 6000 die vier Arten von Gängen unter dem Boden samt ihren Eingängen.
  // Die Garage mit Raumschiff, Treppe und Spuren an den Wänden kostet das Alien rund 45.000, die Menschen dazu noch Wände bis oben, Eckspinnen, das Dach und die Spuren in den Zimmern. Im Bild ist davon immer nur, was man gerade sieht.
  // Unter dem Bett liegt ein Labyrinth. Das Alien sieht durch das Bett hindurch, also zählt es auch bei ihm.
  // Der Weg durch die Luft (Rolltor, Käfig mit Kanone, Rohr, Bretter, Flugzeug) macht davon rund 16.000 aus, beim Alien 12.000. Die kleine Welt im Terrarium noch einmal 25.000 bis 43.000.
  // Die Schüsse, mit denen das Alien Ausgänge verschließt, machen bei den Menschen 15.000 aus: Dort sieht man auch, was hoch oben klebt.
  // Das gekippte Fenster im Bad samt dem Weg hinauf und die Kästchen im Wildgarten sind gut 2000 davon.
  // Die Liane an der Wanne mit ihren sechs Blättern kostet gut 8000: Jedes biegt sich, und man steht mit der Nase davor.
  // Die Wände der Garage sind aus Steinen gebaut statt gemalt: 20.000 für die Menschen, bei wenig Güte 10.000; das Alien sieht nur ihren Fuß. Dazu die gesprühte Spinne, Strich für Strich, 5000 und 2000. Gezeichnet wird davon, was man gerade sieht.
  // Die Autostrecke im Vorgarten kostet gut 6000, das meiste davon Kiesel, Äste und die Schranke; dafür sind die Kiesel nur fünfeckig.
  // Der Gang zwischen Bad und Garage mit Bögen, Decke, Dach und Wäscheleine kostet die Menschen rund 4000.
  // Der Heizraum daneben kostet das Alien rund 5000, den Menschen fast nichts: Kessel, Rohre und Tank sieht nur, wer von oben ins Haus schaut.
  // Der Terrarienraum mit seinen drei Becken kostet bei voller Güte 31.000, bei wenig 13.000 (terrarien/terrarien.test.ts), das große Aquarium höchstens 60.000 und 24.000 (aquarium/aquarium.test.ts). Im Bild ist beides nur, wenn man darin steht oder durch die Tür der Küche schaut; vom übrigen Haus kommt dann höchstens die Küche dazu.
  // Die Konsole unter dem kleinen Planeten mit ihren Knöpfen und Lichtern und der gefaste Silberrahmen kosten rund 20.000, bei wenig Güte 13.000; die Kabel durch den Terrarienraum noch einmal 19.000 und 11.000.
  it.each([['hoch', 'mensch', 604_000], ['hoch', 'alien', 470_000], ['niedrig', 'mensch', 462_000], ['niedrig', 'alien', 352_000]] as const)('kostet bei Güte %s in der Sicht %s je Zimmer drei Zeichenaufrufe und im Ganzen weniger als %i Dreiecke', (guete, rolle, grenze) => {
    const h = hausFuer(rolle, guete);
    // Die Menschen haben dazu das Dach der Garage, den Spiegel im Bad und das Lasernetz im Spinnentunnel. Das Alien hat dafür zwei hauchdünne Netze: die Tischplatten und noch einmal das Dach. Das Wasser in der Wanne ist für beide eines mehr, und Glas und Nebel bei den Terrarien noch eines. Das große Aquarium hat acht: drei für alles Gebastelte, dazu Pflanzen, Schwarm, Quallen, Wasser und das Licht, das nach draußen fällt. Die Scheiben vom kleinen Planeten (nur bei den Menschen) und sein Hebel sind zwei, das Spacarium braucht zwei: sein Weltall und die Wesen darin, beide mit eigenem Programm. Rahmen und Konsole unter dem Planeten (planet/technik.ts) sind noch eines, die Kabel von dort (planet/kabel.ts) noch eines.
    expect(gezeichnet(h)).toHaveLength(rolle === 'alien' ? 47 : 51);
    expect(dreiecke(h)).toBeLessThan(grenze);
    h.entsorgen();
  });

  // Je Sicht eine eigene Probe: Sie ist die erste, die das jeweilige Haus abschreibt, und beide zusammen brauchten auf einem langsamen Rechner länger als die Frist von 30 s.
  it.each(['mensch', 'alien'] as const)('%s: jedes Möbel steht, wo der Kern es hat, und ist so hoch, breit und tief wie dort; für das Alien höchstens so hoch, wie es darüber hinwegsieht', (rolle) => {
    // Der Rahmen um die Scheiben vom kleinen Planeten hat sein eigenes Programm (planet/technik.ts), steht aber wie jedes Möbel dort, wo der Kern das Glas hat.
    const p = [...eckenFuer(rolle), ...technikFuer(rolle)];
    for (const m of MOEBEL) {
      const soll = rolle === 'mensch' ? m.y : sichthoehe(m), hier = p.filter(ueber(m, 0.05));
      expect(hier.some((e) => Math.abs(e.y - soll) < 0.13), `${rolle}: ${m.id} (${m.art})`).toBe(true);
      if (rolle === 'alien') continue;
      const drin = hier.filter((e) => e.y > m.y - m.dicke - 0.05), weit = (a: 'x' | 'z'): number => Math.max(...drin.map((e) => e[a])) - Math.min(...drin.map((e) => e[a]));
      expect(Math.min(weit('x') / m.b, weit('z') / m.t), `${m.id} (${m.art})`).toBeGreaterThan(0.8);
    }
  });

  it('für den Menschen sind Wände und Mauern hoch, für das Alien abgeschnitten', () => {
    const h = hausFuer('mensch'), hoch = ecken(h);
    h.ansicht('alien');
    laufe(h, 1);
    const tief = ecken(h);
    for (const w of KARTONWAENDE) {
      expect(hoechste(hoch.filter(ueber(w, 0.03))), w.id).toBeGreaterThan(PAPPE.hoehe - 0.05);
      // Bis über die Ecken hinaus: Dort hat die abgeschnittene Wand ihre einzigen Eckpunkte.
      expect(hoechste(tief.filter((e) => ueber(w, PAPPE.dicke + 0.05)(e) && !KARTONSACHEN.some((m) => ueber(m, 0.06)(e)))), w.id).toBeCloseTo(KARTONSCHNITT, 1);
    }
    for (const m of MAUERN) {
      // Bilder hängen nur in der Sicht der Menschen; was vor der Mauer steht, zählt nicht mit.
      expect(hoechste(hoch.filter(ueber(m, 0.02))), m.id).toBeCloseTo(MAUER.hoehe, 1);
      expect(hoechste(tief.filter((e) => ueber(m, 0.02)(e) && !MOEBEL.some((f) => ueber(f, 0.03)(e)))), m.id).toBeCloseTo(SCHNITT, 1);
    }
    h.entsorgen();
  });

  it('fliegt das Alien zu etwas Kaputtem, wachsen die Wände mit und senken sich danach wieder; von selbst sinken sie dabei nicht', () => {
    const h = hausFuer('alien'), hoehe = (): number => { const [m] = MAUERN; return hoechste(ecken(h).filter((e) => ueber(m!, 0.02)(e) && !MOEBEL.some((f) => ueber(f, 0.03)(e)))); };
    const stufen = [0, 0.3, 0.6, 1].map((a) => { h.heben(a); laufe(h, 0.5); return hoehe(); });
    expect(stufen[0]).toBeCloseTo(SCHNITT, 1);
    expect(stufen[3]).toBeCloseTo(MAUER.hoehe, 1);
    expect([...stufen].sort((a, b) => a - b)).toEqual(stufen);
    h.heben(0);
    expect(hoehe()).toBeCloseTo(SCHNITT, 1);
    h.entsorgen();
  });

  it('in Türen, Mauselöchern und den Löchern im Schuhkarton steht nichts, wogegen man nicht läuft; nur was Krach macht, liegt dort mit Absicht', () => {
    const h = hausFuer('mensch');
    h.durchgaenge(alle('offen')); h.aktualisieren(0);
    const p = ecken(h).filter(ohneKrach), frei = (was: string, o: Durchbruch, bei: number, dick: number, hoch: number, unten = 0): void => {
      // Was höher liegt als eine Fußmatte und nicht im Rahmen steckt.
      const drin = p.filter((e) => { const [quer, laengs] = o.achse === 'x' ? [e.x, e.z] : [e.z, e.x]; return Math.abs(quer - bei) < dick / 2 + 0.1 && laengs > o.von + 0.16 && laengs < o.bis - 0.16 && e.y > unten + 0.08 && e.y < hoch; });
      expect(drin.map((e) => e.toArray().map((x) => Math.round(x * 100) / 100)), was).toEqual([]);
    };
    for (const { nr, a, b } of KARTONWEGE.filter((d) => d.art === 'wandloch')) { const quer = Math.abs(b.x - a.x) > 1, w = KARTONWAENDE.find((e) => (quer ? e.b < e.t : e.b > e.t) && Math.abs((quer ? e.x - a.x : e.z - a.z)) < 1)!, mitte = quer ? a.z : a.x; frei(`Loch in der Pappe ${nr}`, { achse: quer ? 'x' : 'z', von: mitte - 0.6, bis: mitte + 0.6 }, quer ? w.x : w.z, PAPPE.dicke, a.y + 0.95, a.y); }
    TUEREN.forEach((t, i) => frei(`tuer ${i}`, t, MAUER[t.achse], MAUER.dicke, 6));
    MAUSELOECHER.forEach((l, i) => frei(`mauseloch ${i}`, l, MAUER[l.achse], MAUER.dicke, Math.min(1, LOCHHOEHE)));
    h.entsorgen();
  });

  it('ringsum ist Garten, und an den Stationen liegt, was das Alien repariert', () => {
    // Ohne das Stück Rohr, das der Laser trifft: Es hängt am Rand der Station oben in der Leitung.
    const p = eckenFuer('mensch', /^(?!sabotage-)/).filter(ohneKrach);
    // Die Wiese reicht ringsum genau bis dorthin, wo das Umland anfängt (umgebung.ts): kein Spalt dazwischen, aber auch nicht darunter hindurch.
    for (const [x, y] of WIESENRAND) expect(p.some((e) => Math.hypot(e.x - x, e.z + y) < 0.01), `${x} ${-y}`).toBe(true);
    expect(p.reduce((s, e) => Math.min(s, e.x), 0)).toBeCloseTo(Math.min(...WIESENRAND.map(([x]) => x)), 2);
    // So flach, dass jeder darüberläuft. Die Platte des Riesentischs hängt hoch darüber, und die Rampe des Aufziehautos kennt der Kern.
    const moebel = [...MOEBEL, ...MASCHINENTEILE, ...HOCHPLATTEN].map((m) => ueber(m, 0.55));
    for (const art of ['kabel', 'socken', 'rohr', 'muell', 'katze', 'teller', 'buecher', 'lampe', 'schalter'] as const) {
      const s = STATIONEN[art], da = p.filter((e) => Math.hypot(e.x - s.x, e.z - s.z) < 2.1 && e.y > 0.005 && e.y < 5 && [...KAESTEN, ...LOECHER].every((k) => Math.hypot(e.x - k.x, e.z - k.z) > 1.1) && !moebel.some((m) => m(e)) && !imGlashaus(e));
      expect(da.length, art).toBeGreaterThan(20);
      expect(hoechste(da), art).toBeLessThan(0.2);
    }
  });

  it.each([['rohr', 63.44, 36, 0.3, 2.2], ['muell', 43.8, 23.9, 0.4, 2.2], ['katze', 46, 63.78, 0.3, 2.2], ['teller', 19.45, 23.9, 0.4, 2.2], ['buecher', 40.4, 1.7, 0.6, 2.2], ['lampe', 65.7, 17.2, 0.7, 5.7]] as const)('%s: Auf Augenhöhe des Alien ist es zu erkennen, und zwar nur für die Menschen, sonst verdeckte es ihm den Boden', (art, x, z, rand, ab) => {
    const h = hausFuer('mensch'), hier = (): Vector3[] => ecken(h).filter((e) => Math.abs(e.x - x) < rand && Math.abs(e.z - z) < rand + 0.6 && e.y > ab && !KAESTEN.some((k) => ueber({ x: k.x, z: k.z, b: KASTENMASS.b, t: KASTENMASS.t }, 0.3)(e)));
    // Es steht dort, wohin es an der Station schaut.
    expect(richtungZu(art, x, z)).toBeGreaterThan(0.75);
    const da = hier().length;
    expect(da).toBeGreaterThan(20);
    h.ansicht('alien');
    laufe(h, 1);
    // Küchenzeile und Kommode stehen an der Wand und sind niedrig genug für die Hand: Die sieht es ganz, nur nicht, was darauf hoch aufragt.
    expect(hier().filter((e) => e.y > 5.7 || x < MAUER.x || art === 'katze' || z === 23.9 || z === 1.7).length).toBeLessThan(da / 4);
    h.entsorgen();
  });

  it('zeichnet nur Zimmer, die die Kamera sehen kann', () => {
    const k = new PerspectiveCamera(62, 844 / 390, 0.12, 140), schau = (von: readonly [number, number, number], nach: readonly [number, number, number]): Raum[] => {
      k.position.set(...von); k.lookAt(...nach); k.updateMatrixWorld();
      const feld = new Blickfeld();
      feld.setze(k);
      return ALLE_RAEUME.filter((r) => feld.raum(r));
    };
    // Aus der Ecke des Wohnzimmers in dessen andere Ecke; dann zur Tür der Küche; dann von hoch oben.
    expect(schau([12, 3, 40], [2, 0, 45])).toEqual(['wohnzimmer']);
    expect(schau([24, 3, 35], [34, 1, 35])).toContain('kueche');
    expect(schau([34, 60, 60], [34, 0, 23])).toHaveLength(ALLE_RAEUME.length);
    // Durch den Spinnentunnel vom Bad zu den Terrarien und zurück, und durch seine Luke in den Heizraum; aber nicht, wenn man wegschaut oder neben ihm vor der Wand steht.
    expect(schau([26.9, 1.3, 53.4], [36, 0.3, 53.4])).toEqual(expect.arrayContaining(['badezimmer', 'heizraum', 'terrarien'])); expect(schau([38, 1, 53.4], [32, 0.3, 53.4])).toEqual(expect.arrayContaining(['heizraum', 'terrarien']));
    // Küche und Garage liegen dahinter, aber davor steht der Felsen im großen Terrarium: Erst dicht am Ende des Tunnels sieht man darüber hinweg bis zur Küchentür.
    const hochkant = new PerspectiveCamera(62, 390 / 844, 0.12, 140), durch = (von: [number, number, number], nach: [number, number, number]): Raum[] => { hochkant.position.set(...von); hochkant.lookAt(...nach); hochkant.updateMatrixWorld(); auskunft(hochkant).weg = 0; const f = new Blickfeld(); f.setze(hochkant); return ALLE_RAEUME.filter((r) => f.raum(r)); };
    for (const von of [22, 26.9, 29, 32]) expect(durch([von, 1.3, 53.4], [36, 0.8, 53.4]).filter((r) => r === 'kueche' || r === 'garage'), `${von}`).toEqual([]);
    expect(durch([35.4, 0.8, 53.8], [57, 9, 46])).toContain('kueche');
    expect(schau([26.9, 1.3, 53.4], [18, 0, 53.4])).not.toContain('terrarien'); expect(schau([28, 2.6, 60], [31, 2.6, 63.9])).not.toContain('terrarien');
    for (let x = VERBINDUNG.x0 + 0.3; x < VERBINDUNG.x1; x += 0.25) for (const r of [-1, 1]) expect(schau([x, 1, 53.4], [x + r, 1, 53.4]), `${x} ${r}`).toEqual(expect.arrayContaining(['heizraum', r < 0 ? 'badezimmer' : 'terrarien']));
    // Vom Wohnzimmer aus steht die Tür zum Heizraum auch für sie offen, dort ist ein Loch.
    expect(schau([30.9, 3, 41], [30.9, 0.5, 46])).toEqual(expect.arrayContaining(['wohnzimmer', 'heizraum'])); expect(schau([31, 2.5, 51.5], [31, 0.5, 48])).toContain('wohnzimmer');
    const h = hausFuer('mensch'), zimmer = h.gruppe.children.filter((o) => (o as LOD).isLOD) as LOD[];
    k.position.set(12, 3, 40); k.lookAt(2, 0, 45); k.updateMatrixWorld();
    const vorher = dreiecke(h);
    for (const z of zimmer) z.update(k);
    // Auch im eigenen Zimmer nur, was im Blickfeld liegt.
    expect(dreiecke(h)).toBeLessThan(vorher * 0.8);
    // Durch das Fenster über der Bank sieht man am Rand noch hinaus.
    expect(zimmer.filter((z) => z.name !== 'garten' && !EIGENE.has(z.name) && z.children[0]!.visible).map((z) => z.name)).toEqual(['wohnzimmer']);
    h.entsorgen();
  });

  type Punkt = [number, number, number];
  // Wie groß das ganze Haus ist, spürt niemand; was davon in einem Bild steht, schon. Zwischen Bad und dem Raum hinter dem Tunnel kamen drei Zimmer zusammen, und dort ruckelte es.
  it.each<[string, Punkt, Punkt, number]>([
    ['im Tunnel zu den Terrarien', [29, 1.2, 53.4], [36, 0, 53.4], 124_000], ['im Tunnel zum Bad', [34.5, 1.2, 53.4], [27, 0.5, 53.4], 101_000],
    ['vom Bad aus davor', [22, 2.6, 53.4], [30, 0.4, 53.4], 123_000], ['bei den Terrarien davor', [38.4, 1.4, 53.4], [34, 0.3, 53.4], 142_000],
  ])('zeichnet %s nur einen Teil des Hauses', (_, von, nach, grenze) => {
    const h = hausFuer('mensch'), k = new PerspectiveCamera(62, 390 / 844, 0.12, 140);
    k.position.set(...von); k.lookAt(...nach); k.updateMatrixWorld();
    for (const o of h.gruppe.children) if ((o as LOD).isLOD) (o as LOD).update(k);
    expect(dreiecke(h)).toBeLessThan(grenze);
    h.entsorgen();
  });

  it('eine geschlossene Tür des Alien bleibt zu sehen, auch wenn das Zimmer dahinter fehlt', () => {
    // Die Flügel gehören zu den Zimmern dahinter. Fehlte das ganze Zimmer, stand das Tor scheinbar offen, und dahinter lag Wiese.
    const h = hausFuer('mensch'), k = new PerspectiveCamera(20, 1, 0.12, 140), feld = new Blickfeld();
    h.garagentor(false); h.badtuer(false); h.heiztuer(false); laufe(h, 1);
    for (const [name, raum, { von, bis }] of [['garagentuer', 'garage', GARAGENTOR], ['badtuer', 'badezimmer', BADTUER], ['heiztuer', 'heizraum', HEIZTUER]] as const) {
      // Zur Garage geht es nach Osten, zu den beiden anderen nach Süden: `weg` ist der Abstand quer zur Wand, in der die Tür sitzt.
      const mitte = (von + bis) / 2, teil = h.gruppe.getObjectByName(raum) as LOD, ort = (weg: number, y: number): [number, number, number] => (raum === 'garage' ? [INNEN.x1 + weg, y, mitte] : [mitte, y, INNEN.z1 + weg]);
      // Nur der obere Teil der Tür ist im Bild, weder Bullauge noch Loch.
      k.position.set(...ort(-8, 9)); k.lookAt(...ort(0, 10)); k.updateMatrixWorld(); auskunft(k).weg = 0;
      teil.update(k); feld.setze(k);
      expect(feld.raum(raum), raum).toBe(false);
      expect(teil.children[0]!.visible, raum).toBe(true);
      const da = eckenJe(h, new RegExp(`^${name}-`)).filter(([g]) => g?.startsWith(name));
      expect(new Set(da.map(([g]) => g)).size, raum).toBe(2);
      // Und vom Zimmer selbst so gut wie nichts.
      const netz = dreieckeIn(teil); k.position.set(...ort(6, 3)); k.lookAt(...ort(14, 2)); k.updateMatrixWorld(); teil.update(k);
      expect(netz, raum).toBeLessThan(dreieckeIn(teil) / 2);
    }
    h.entsorgen();
  });

  it('steht die Kamera im Heizraum, verdeckt ihr die Mauer des Hauses nichts: Die endet an der Südwand', () => {
    const k = new PerspectiveCamera(62, 390 / 844, 0.12, 140), feld = new Blickfeld();
    k.position.set(34.66, 2.76, 50.51); k.lookAt(30, 1, 53.4); k.updateMatrixWorld(); auskunft(k).weg = 0; feld.setze(k);
    expect(feld.frei({ x: 30, z: 53.4, weit: 1, oben: 1.8 })).toBe(true);
  });

  it('was die Pappe des Schuhkartons ganz verdeckt, fehlt; was darüber hinausragt oder daneben steht, nicht', () => {
    const x = 22.4, k = new PerspectiveCamera(62, 844 / 390, 0.12, 140), feld = new Blickfeld(), wissen = auskunft(k);
    const frei = (mehr: { x?: number; oben?: number } = {}, y = 2.4): boolean => { k.position.set(x, y, KARTON.z1 + 4); k.lookAt(x, 1, KARTON.z0); k.updateMatrixWorld(); feld.setze(k); return feld.frei({ x, z: KARTON.z0 - 1.6, weit: 0.8, oben: 1.5, ...mehr }); };
    expect(frei()).toBe(false);
    expect(frei({ oben: 9 })).toBe(true);
    expect(frei({ x: KARTON.x0 - 9 })).toBe(true);
    // Von weiter oben schaut man darüber hinweg.
    expect(frei({}, PAPPE.hoehe + 1)).toBe(true);
    // Für das Alien ist sie abgeschnitten, und wer unter den Dielen kriecht, vor dem fallen ganze Wände weg.
    wissen.tief = true; expect(frei()).toBe(true);
    wissen.tief = false; expect(frei()).toBe(false);
    wissen.kriecht = true; expect(frei()).toBe(true);
  });

  it('was sich bewegt, bleibt an seinem Ort: Sonst fehlte es, sobald der nicht im Bild ist', () => {
    const h = hausFuer('mensch');
    for (const zustand of ['verriegelt', 'offen'] as const) {
      h.durchgaenge(alle(zustand, 1));
      h.kaesten(KAESTEN.map(({ nr }) => ({ nr, zustand: zustand === 'offen' ? 'offen' : 'zu', riegel: 2, auf: 1, fortschritt: 0 })));
      for (let i = 0; i < 6; i++) {
        laufe(h, 0.2);
        const alles = eckenJe(h, /^(teil|frei|sperre|balken|schloss|kasten)-/), an = (teil: RegExp): Vector3[] => alles.filter(([gelenk]) => gelenk === null || teil.test(gelenk)).map(([, e]) => e);
        for (const { nr, a, b } of DURCHGAENGE) for (const [ende, p] of [a, b].entries()) {
          const l = an(new RegExp(`^(teil|frei|sperre)-${nr}-${ende}$${ende ? '' : `|^balken-${nr}$|^schloss-ausgang-${nr}-`}`));
          expect(fernste(l, p), `Weg ${nr}`).toBeLessThan(p.y > 1 ? 5.8 : 3.6); expect(hoechste(l), `Weg ${nr}`).toBeLessThan(p.y + 6);
        }
        for (const { nr, x, y, z } of KAESTEN) {
          const l = an(new RegExp(`^kasten-(deckel|schluessel)-${nr}$|^schloss-kasten-${nr}-`));
          expect(fernste(l, { x, z }), `Kästchen ${nr}`).toBeLessThan(1.7); expect(hoechste(l), `Kästchen ${nr}`).toBeLessThan(y + KASTENMASS.h + 2.8);
        }
      }
    }
    h.entsorgen();
  });
});

describe('Der Schuhkarton', () => {
  it('worauf man hüpft, ist oben eben und so breit wie im Kern; nur in einer offenen Röhre geht es hinunter', () => {
    const p = eckenFuer('mensch', /^(fest|oben)-/);
    for (const m of KARTONSACHEN) {
      const hier = p.filter((e) => ueber(m, 0.02)(e) && e.y > m.y - 0.4), decke = hier.filter((e) => Math.abs(e.y - m.y) < 0.06);
      expect(hoechste(hier), m.id).toBeLessThan(m.y + 0.06);
      expect(Math.max(...decke.map((e) => e.x)) - Math.min(...decke.map((e) => e.x)), m.id).toBeGreaterThan(m.b * 0.85);
      expect(Math.max(...decke.map((e) => e.z)) - Math.min(...decke.map((e) => e.z)), m.id).toBeGreaterThan(m.t * 0.85);
    }
  });
  /** Alle Wege durchlaufen dieselben Schritte; ein Haus reicht für alle. */
  const WEGE = einmal(() => {
    const h = hausFuer('mensch'), nach = (zustand: DurchgangZustand): Eckenschrift => { h.durchgaenge(alle(zustand)); laufe(h, 1); return schreibeEcken(h, /^(frei|sperre)-\d+-0$|^seil-\d+$/); };
    const mensch = { offen: nach('offen'), zu: nach('zu') };
    h.ansicht('alien'); laufe(h, 1);
    const alien = { offen: nach('offen'), zu: nach('zu') };
    h.entsorgen();
    return { mensch, alien };
  });
  it.each(KARTONWEGE.map((d) => [d.art, d.nr, d] as const))('%s %i: Offen leuchtet oben ein Pfeil, und am Boden zeigt einer hin; zu ist er verklebt. Das Alien sieht nichts in der Luft hängen', (art, nr, d) => {
    const { mensch, alien } = WEGE(), teil = (l: Eckenschrift, was: string): Vector3[] => liesEcken(l, new RegExp(`^${was}-${nr}-0$`)), nah = (e: Vector3): boolean => Math.hypot(e.x - d.a.x, e.z - d.a.z) < 1.8;
    expect(teil(mensch.offen, 'frei').some((e) => nah(e) && e.y > d.a.y + 0.3)).toBe(true);
    expect(teil(mensch.offen, 'frei').some((e) => imKarton(e) && !nah(e) && e.y < 0.1)).toBe(true);
    expect(teil(mensch.offen, 'sperre')).toEqual([]);
    expect(teil(mensch.zu, 'frei')).toEqual([]);
    expect(teil(mensch.zu, 'sperre').length > 0).toBe(art !== 'seil');
    // Der Flicken sitzt auf der Höhe, von der es losgeht, nicht unten.
    for (const e of teil(mensch.zu, 'sperre')) expect(Math.abs(e.y - d.a.y)).toBeLessThan(1.6);
    if (art !== 'bodenloch') for (const zustand of ['offen', 'zu'] as const) expect([...teil(alien[zustand], 'frei'), ...teil(alien[zustand], 'sperre'), ...liesEcken(alien[zustand], new RegExp(`^seil-${nr}$`))]).toEqual([]);
  });
  it('die Leiter lehnt innen an der Pappe, vom Boden bis über den Rand; dem Alien ragt sie nicht höher als die Pappe in den Blick', () => {
    const h = hausFuer('mensch'), an = (e: Vector3): boolean => imKarton(e) && Math.abs(e.z - LEITER.a.z) < 0.5 && e.x > KARTON.x0 + 0.1 && e.x < LEITER.a.x - 0.15;
    laufe(h, 1);
    const p = ecken(h, /./).filter(an), hoehen = p.map((e) => e.y);
    expect(Math.min(...hoehen)).toBeLessThan(0.05); expect(Math.max(...hoehen)).toBeGreaterThan(PAPPE.hoehe);
    // Zu jedem Zug eine Sprosse, auf die sie tritt.
    for (let i = 1; i < KARTONWERTE.sprossen; i++) expect(p.some((e) => Math.abs(e.y - (i * PAPPE.hoehe) / KARTONWERTE.sprossen) < 0.06 && Math.abs(e.z - LEITER.a.z) > 0.4), `Sprosse ${i}`).toBe(true);
    h.ansicht('alien'); laufe(h, 1);
    const q = ecken(h, /./).filter(an).map((e) => e.y);
    expect(Math.max(...q)).toBeLessThanOrEqual(KARTONSCHNITT + 0.05); expect(Math.max(...q)).toBeGreaterThan(KARTONSCHNITT - 0.3);
    h.entsorgen();
  });
  it('das Seil hängt innen bis auf die Fläche und außen bis auf den Boden', () => {
    const h = hausFuer('mensch'), { nr, a } = KARTONWEGE.find((d) => d.art === 'seil')!;
    h.durchgaenge(alle('offen')); laufe(h, 1);
    const p = ecken(h, new RegExp(`^seil-${nr}$`)), innen = p.filter((e) => e.z < KARTON.z1), aussen = p.filter((e) => e.z > KARTON.z1 + PAPPE.dicke);
    expect(Math.min(...innen.map((e) => e.y))).toBeCloseTo(a.y, 0); expect(Math.min(...innen.map((e) => e.y))).toBeGreaterThan(a.y - 0.05);
    expect(Math.min(...aussen.map((e) => e.y))).toBeLessThan(0.15); expect(hoechste(p)).toBeLessThan(PAPPE.hoehe);
    h.entsorgen();
  });
});

describe('Die Löcher im Boden', () => {
  it('liegen frei: unter keinem Teppich, keinem Möbel und nicht am Schuhkarton, und über allem, was sonst flach liegt', () => {
    const p = eckenFuer('alien', /^boden-/);
    for (const [nr, l] of LOECHER.entries()) {
      const rand = (r: { x0: number; x1: number; z0: number; z1: number }): number => Math.hypot(Math.max(r.x0 - l.x, 0, l.x - r.x1), Math.max(r.z0 - l.z, 0, l.z - r.z1));
      for (const [was, r] of [['Teppich', TEPPICH], ['Schuhkarton', KARTON], ...MOEBEL.filter((m) => m.dicke === m.y).map((m) => [m.id, { x0: m.x - m.b / 2, x1: m.x + m.b / 2, z0: m.z - m.t / 2, z1: m.z + m.t / 2 }] as const)] as const) expect(rand(r), `Loch ${nr}: ${was}`).toBeGreaterThan(0.95);
      // Der Rand ist rund, zackig oder eckig, aber überall 1,28 m weit und das Unterste vom Loch.
      const hier = p.filter((e) => Math.hypot(e.x - l.x, e.z - l.z) < 1.3), rand128 = p.filter((e) => e.y > 0.05 && e.y < 0.08 && (Math.abs(Math.hypot(e.x - l.x, e.z - l.z) - 1.28) < 0.01 || (Math.abs(Math.abs(e.x - l.x) - 1.28) < 0.01 && Math.abs(Math.abs(e.z - l.z) - 1.28) < 0.01)));
      expect(rand128.length, `Loch ${nr}`).toBeGreaterThanOrEqual(4);
      expect(hoechste(hier) - Math.min(...rand128.map((e) => e.y)), `Loch ${nr}`).toBeLessThan(0.02);
    }
  });
});

describe('Oben auf den Tischen', () => {
  it('das Alien sieht durch die Platten hindurch, die Menschen sehen die echten', () => {
    const tisch = HOCHPLATTEN.find((p) => p.art === 'esstisch')!, ecke = { x: tisch.x + tisch.b / 2, z: tisch.z - tisch.t / 2, b: 0.8, t: 0.8 }, oben = (h: Hausmodell): number => hoechste(ecken(h).filter(ueber(ecke, 0)));
    const glas = (h: Hausmodell): Mesh => h.gruppe.getObjectByName('tischglas') as Mesh, a = hausFuer('alien'), m = hausFuer('mensch');
    expect(oben(a)).toBeLessThan(SCHNITT + 0.05); expect(oben(m)).toBeGreaterThanOrEqual(tisch.y);
    expect([glas(a).visible, glas(m).visible]).toEqual([true, false]);
    expect(glas(a).material).toMatchObject({ transparent: true, depthWrite: false });
    glas(a).geometry.computeBoundingBox(); const b = glas(a).geometry.boundingBox!;
    for (const p of HOCHPLATTEN) { expect(b.min.x).toBeLessThanOrEqual(p.x - p.b / 2); expect(b.max.y).toBeGreaterThanOrEqual(p.y); }
    a.entsorgen(); m.entsorgen();
  });
});

describe('Was der Schlag anrichtet', () => {
  it('jeder Krater ist eine Delle an seiner Stelle, wächst schnell und bleibt; alle zusammen kosten einen Aufruf', () => {
    const h = hausFuer('mensch'), l: Krater[] = Array.from({ length: 40 }, (_, i) => ({ x: 3 + i * 1.5, y: i % 5 === 0 ? 1.5 : 0, z: 27 + (i % 4), um: i }));
    let risse: InstancedMesh | null = null;
    h.gruppe.traverse((o) => { if (o instanceof InstancedMesh && o.name === 'risse') { expect(risse).toBeNull(); risse = o; } });
    const wo = (i: number): number[] => { const m = new Matrix4(); risse!.getMatrixAt(i, m); return [m.elements[12]!, m.elements[14]!, m.elements[0]!]; };
    h.krater(l, 60);
    expect(risse!.count).toBe(40);
    l.forEach((k, i) => { expect(wo(i)[0]).toBeCloseTo(k.x); expect(wo(i)[1]).toBeCloseTo(k.z); });
    // Jeder ist anders gedreht und wächst ab seinem eigenen Schlag; wie weit er ist, rechnet der Stoff aus der Zeit.
    expect(new Set(l.map((_, i) => wo(i)[2]!.toFixed(3))).size).toBeGreaterThan(30);
    expect(l.map((_, i) => risse!.geometry.getAttribute('aArt').getX(i))).toEqual(l.map((k) => k.um));
    expect((risse!.material as ShaderMaterial).uniforms.uJetzt!.value).toBe(60);
    h.krater([], 0);
    expect(risse!.count === 0 || !risse!.visible).toBe(true);
    h.entsorgen();
  });
});

describe('Ausgänge und Durchgänge', () => {
  it('jede Öffnung der Rohre steht da, wo man hineinläuft, für Mensch und Alien; und davor ragt nichts auf', () => {
    for (const rolle of ['mensch', 'alien'] as const) {
      const p = eckenFuer(rolle).filter(ohneKrach);
      for (const [nr, l] of ROHRLOECHER.entries()) {
        // Auf ihrer Fläche gemessen: quer zu ihr und wie weit davor.
        const hier = p.map((e) => ({ quer: (e.x - l.x) * l.nz - (e.z - l.z) * l.nx, vorn: (e.x - l.x) * l.nx + (e.z - l.z) * l.nz, y: e.y })), kragen = hier.filter((e) => Math.abs(e.quer) < 0.9 && e.vorn > 0.05 && e.vorn < 0.4 && e.y < 1.6);
        expect(kragen.length, `${rolle} ${nr}`).toBeGreaterThan(40);
        // Für das Alien sind Mauern und Kleiderschrank flach, und die Öffnung darin mit ihnen.
        if (rolle === 'alien') continue;
        expect(Math.max(...kragen.map((e) => e.y)), `${nr}`).toBeGreaterThan(1.3);
        expect(hier.filter((e) => Math.abs(e.quer) < 0.45 && e.vorn > 0.5 && e.vorn < 1.5 && e.y > 0.12 && e.y < 1.2), `${nr}`).toEqual([]);
        expect(Math.hypot(rohrDavor(l).x - l.x, rohrDavor(l).z - l.z)).toBeLessThan(1.5);
      }
    }
  });

  // Jeder Ausgang durchläuft in seiner Gruppe dieselben Schritte. Darum gibt es je Gruppe nur ein Haus; nach jedem Schritt werden die Gelenke aller Ausgänge abgeschrieben, und jede Probe liest ihre eigenen.
  const ZU_UND_OFFEN = einmal(() => {
    const h = baueHaus({ guete: 'niedrig' }), nach = (zustand: DurchgangZustand): Gelenke => { h.durchgaenge(alle(zustand)); return gelenke(h, /^(sperre|frei)-\d+-0$/); };
    const l = { zu: nach('zu'), offen: nach('offen') };
    h.entsorgen();
    return l;
  });
  // Die Öffnungen der Rohre und die Rutsche sind immer offen: An ihnen hängt nichts. Die Luke im Raumschiff ist geheim und verrät sich nicht. Am Loch zur Garage sieht man die Bretter selbst. Und der gegrabene Ausgang ist unten im Tunnel (unten.test.ts).
  it.each(DURCHGAENGE.filter((d) => !['rohrloch', 'grabung', 'bretterloch', 'rutsche', 'schiffsluke', 'flieger', 'steigrohr', 'farbrohr', 'filter', 'wurmloch', ...Object.keys(WILDFLUCHTEN)].includes(d.art)).map((d) => [d.art, d.nr] as const))('%s: zu ist durchkreuzt, offen hat grüne Zettel', (_, nr) => {
    const { zu, offen } = ZU_UND_OFFEN(), bild = (l: Gelenke): boolean[] => [zuSehen(l, `sperre-${nr}-0`), zuSehen(l, `frei-${nr}-0`)];
    expect(bild(zu)).toEqual([true, false]);
    expect(bild(offen)).toEqual([false, true]);
  });

  const NACHGESEHEN = einmal(() => {
    const h = baueHaus({ guete: 'niedrig' }), teile = /^(frei|sperre)-\d+-0$|^balken-\d+$/;
    h.durchgaenge(alle('verriegelt')); const verriegelt = gelenke(h, teile);
    h.neu(); h.durchgaenge(DURCHGAENGE.map((d) => ({ nr: d.nr, zustand: 'unbekannt', riegel: 3, auf: 0, fortschritt: 0, farbe: null, drin: false }))); const unbekannt = gelenke(h, teile);
    h.entsorgen();
    return { verriegelt, unbekannt };
  });
  it.each(IM_HAUS.map((d) => [d.art, d.nr] as const))('%s: Solange niemand nachgesehen hat, hängt nichts da, was verrät, ob es hinausgeht', (_, nr) => {
    const { verriegelt, unbekannt } = NACHGESEHEN(), bild = (l: Gelenke): boolean[] => [`frei-${nr}-0`, `sperre-${nr}-0`, `balken-${nr}`].map((was) => zuSehen(l, was));
    expect(bild(verriegelt)).toEqual([true, false, true]);
    expect(bild(unbekannt)).toEqual([false, false, false]);
  });

  const FARBEN = einmal(() => {
    const h = baueHaus({ guete: 'niedrig' }), schreibe = (teil = /^farbe-\d+-\d$/): Gelenke => gelenke(h, teil);
    const neueRunde = ([0, 1, 2] as const).map((farbe) => { h.neu(); h.durchgaenge(alle('verriegelt', 0, farbe)); return [farbe, schreibe()] as const; });
    // Mitten in der Runde tauscht niemand die Farbe; eine neue Runde ohne neu() soll trotzdem stimmen.
    h.durchgaenge(alle('verriegelt', 0, 0)); const getauscht = schreibe();
    h.durchgaenge(alle('offen', 3, 0)); const offen = schreibe();
    h.durchgaenge(alle('zu')); const zu = schreibe();
    // Die Menschen sehen beides erst, wenn sie ihn freigeschaltet haben. Wer freigeschaltet ist, hängt an der Nummer; vorher steht das Haus jedes Mal wieder wie nach `zu`.
    const frei = new Map(IM_HAUS.map(({ nr }) => {
      const eigene = new RegExp(`^farbe-${nr}-\\d$`);
      h.durchgaenge(alle('zu')); h.neu();
      h.durchgaenge(alle('verriegelt', 0, 1), () => false); const ohne = schreibe(eigene);
      h.durchgaenge(alle('verriegelt', 0, 1), (d) => d.nr === nr); const mit = schreibe(eigene);
      return [nr, { ohne, mit }] as const;
    }));
    h.entsorgen();
    return { neueRunde, getauscht, offen, zu, frei };
  });
  it.each(IM_HAUS.map((d) => [d.art, d.nr] as const))('%s: Schild und Boden haben die Farbe des Ausgangs, immer genau eine; vernagelt oder unbekannt keine', (_, nr) => {
    const { neueRunde, getauscht, offen, zu, frei } = FARBEN(), bunt = (l: Gelenke): number[] => [0, 1, 2].filter((i) => zuSehen(l, `farbe-${nr}-${i}`));
    expect(neueRunde.map(([farbe]) => farbe)).toEqual([0, 1, 2]);
    for (const [farbe, l] of neueRunde) expect(bunt(l)).toEqual([farbe]);
    expect(bunt(getauscht)).toEqual([0]);
    expect(bunt(offen)).toEqual([0]);
    expect(bunt(zu)).toEqual([]);
    expect(bunt(frei.get(nr)!.ohne)).toEqual([]);
    expect(bunt(frei.get(nr)!.mit)).toEqual([1]);
  });

  const GEFLICKT = einmal(() => {
    const h = baueHaus({ guete: 'niedrig' }), geflickt = (z: 'offen' | 'verriegelt') => alle(z).map((d) => ({ ...d, geflickt: true as const })), nach = (d: DurchgangSicht[]): Gelenke => { h.durchgaenge(d); return gelenke(h, /^spur-\d+$/); };
    const l = { verriegelt: nach(alle('verriegelt')), offen: nach(alle('offen')), zugemacht: nach(geflickt('verriegelt')), wiederOffen: nach(geflickt('offen')) };
    h.neu(); const neueRunde = nach(alle('verriegelt'));
    h.entsorgen();
    return { ...l, neueRunde };
  });
  it.each(IM_HAUS.map((d) => [d.art, d.nr] as const))('%s: Was die Waffe des Alien daran geklebt hat, hängt erst nach dem Zumachen da und nur, bis er wieder aufgeht', (_, nr) => {
    const l = GEFLICKT(), da = (s: Gelenke): boolean => zuSehen(s, `spur-${nr}`);
    expect(da(l.verriegelt)).toBe(false);
    expect(da(l.offen)).toBe(false);
    expect(da(l.zugemacht)).toBe(true);
    expect(da(l.wiederOffen)).toBe(false);
    expect(da(l.neueRunde)).toBe(false);
  });

  const SCHLOESSER = einmal(() => {
    const h = baueHaus({ guete: 'niedrig' }), schreibe = (): Gelenke => gelenke(h, /^schloss-ausgang-\d+-\d$|^teil-\d+-0$|^balken-\d+$/);
    h.durchgaenge(alle('verriegelt')); const verriegelt = schreibe();
    h.durchgaenge(alle('verriegelt', 1)); laufe(h, 1.5); const geknackt = schreibe();
    h.durchgaenge(alle('offen', 3)); laufe(h, 1.5); const offen = schreibe();
    h.entsorgen();
    return { verriegelt, geknackt, offen };
  });
  it.each(IM_HAUS.map((d) => [d.art, d.nr] as const))('%s: verriegelt hängen die Schlösser davor, jedes geknackte fällt ab, und offen geht es auf', (_, nr) => {
    const { verriegelt, geknackt, offen } = SCHLOESSER(), haengen = (l: Gelenke): number => [0, 1, 2, 3].map((i) => l.get(`schloss-ausgang-${nr}-${i}`)!).filter((m) => m[0] !== 0 || m[2] !== 0).length;
    const zu = verriegelt.get(`teil-${nr}-0`)!, balken = verriegelt.get(`balken-${nr}`)!;
    expect(haengen(verriegelt)).toBe(3);
    expect(haengen(geknackt)).toBe(2);
    expect(geknackt.get(`teil-${nr}-0`)!).toEqual(zu);
    expect(haengen(offen)).toBe(0);
    expect(Math.hypot(...offen.get(`teil-${nr}-0`)!.map((x, i) => x - zu[i]!))).toBeGreaterThan(0.5);
    expect(offen.get(`balken-${nr}`)!).not.toEqual(balken);
  });

  it('das Erdloch hinter der Außenwand ist erst da, wenn unten jemand durch ist', () => {
    const h = baueHaus({ guete: 'niedrig' }), da = (): boolean[] => ['zu', 'auf'].map((was) => knochen(h, `erdloch-${was}`)[0]! > 0.5);
    for (const zustand of ['unbekannt', 'zu', 'verriegelt'] as const) { h.neu(); h.durchgaenge(alle('zu').map((d) => ({ ...d, zustand }))); expect(da(), zustand).toEqual([true, false]); }
    h.durchgaenge(alle('offen', 3)); laufe(h, 1.5); expect(da()).toEqual([false, true]);
    h.entsorgen();
  });
});

describe('Die Garage', () => {
  it('das Raumschiff steht auf drei Beinen; sein Boden liegt, wo man läuft, und Rand und Haube sind da, wo man anstößt; darunter kann man hindurch', () => {
    for (const rolle of ['mensch', 'alien'] as const) {
      const p = eckenFuer(rolle).filter((e) => e.x > GARAGE.x0);
      // Über dem Rand stößt man noch bis zum Anfang der Haube an: Dort ist Glas, und das ist kein Netz mit Flächen. Fürs Alien ist die Haube mit den Wänden abgeschnitten.
      for (const f of RUMPF.filter((e) => rolle === 'mensch' || e.id !== 'raumschiff-haube')) { const oben = f.id.startsWith('raumschiff-rand-') ? RAUMSCHIFF.rand.hoehe : f.y; expect(p.some((e) => ueber(f, 0.15)(e) && Math.abs(e.y - oben) < 0.2), `${rolle}: ${f.id}`).toBe(true); }
      const beine = RUMPF.filter((e) => e.id.startsWith('raumschiff-bein')), { x, z, radius, unten } = RAUMSCHIFF;
      expect(beine).toHaveLength(3);
      // Ganz am Rand hängt der dünne Schlauch vom Tank herunter, und am Boden liegt flaches Werkzeug: Beides hält niemanden auf.
      expect(p.filter((e) => Math.hypot(e.x - x, e.z - z) < radius - 0.9 && e.y > 0.25 && e.y < unten - 0.25 && !beine.some((b) => ueber(b, 0.35)(e))).map((e) => e.toArray().map((w) => Math.round(w * 100) / 100)), `${rolle}: darunter`).toEqual([]);
    }
  });
  it('die Rutsche liegt unter dem, der rutscht, von der Klappe bis zum Boden', () => {
    const p = eckenFuer('mensch').filter((e) => e.x > INNEN.x1 - 1);
    for (const o of RUTSCHBAHN) expect(p.some((e) => Math.abs(e.x - o.x) < 0.9 && Math.abs(e.z - o.z) < RUTSCHE.b && Math.abs(e.y - o.y) < 0.6), `${o.y} bei ${o.x}`).toBe(true);
  });
  it('vor dem Loch zur Küche hängen auf beiden Seiten zwei Bretter; je gelöstem Spiel fällt eines, und in der nächsten Runde sind sie wieder da', () => {
    const h = hausFuer('mensch'), haengt = (): boolean[] => ['kueche', 'garage'].flatMap((o) => [0, 1].map((nr) => Math.abs(knochen(h, `bretterloch-${o}-${nr}`)[1]!) < 0.5));
    h.durchgaenge(alle('verriegelt')); expect(haengt()).toEqual([true, true, true, true]);
    h.durchgaenge(alle('verriegelt', 1)); laufe(h, 1.5); expect(haengt()).toEqual([false, true, false, true]);
    h.durchgaenge(alle('offen')); laufe(h, 1.5); expect(haengt()).toEqual([false, false, false, false]);
    h.neu(); h.durchgaenge(alle('verriegelt')); expect(haengt()).toEqual([true, true, true, true]);
    h.entsorgen();
  });
  it('die Flügel der Tür fahren auseinander, sobald das Alien hindurchwill, und danach wieder zu', () => {
    const h = hausFuer('mensch'), spalt = (): number => knochen(h, 'garagentuer-1')[12]! - knochen(h, 'garagentuer--1')[12]!;
    expect(spalt()).toBeCloseTo(0);
    h.garagentor(true); laufe(h, 1); expect(spalt()).toBeGreaterThan(0.9 * (GARAGENTOR.bis - GARAGENTOR.von));
    h.garagentor(false); laufe(h, 1); expect(spalt()).toBeCloseTo(0);
    h.entsorgen();
  });
  it('dahinter führt eine Treppe hinunter: Das Podest liegt auf Höhe der Küche, und jede Stufe ist da, wo der Kern sie hat', () => {
    expect(TREPPE[0]!.y).toBeCloseTo(GARAGENTIEFE);
    for (const rolle of ['mensch', 'alien'] as const) {
      const p = eckenFuer(rolle).filter((e) => e.x > GARAGE.x0 - 0.01);
      for (const f of TREPPE) {
        expect(p.some((e) => ueber(f, 0.02)(e) && Math.abs(e.y - f.y) < 0.02), `${rolle}: ${f.id}`).toBe(true);
        expect(p.filter((e) => ueber(f, -0.05)(e) && e.y > f.y + 0.1 && e.y < 8).map((e) => e.toArray()), `${rolle}: auf ${f.id}`).toEqual([]);
      }
    }
  });
  it('liegt im Bild tiefer als das Haus, ihre Wände reichen bis dort hinunter, und oben schließt sie mit ihm ab', () => {
    const p = eckenFuer('mensch').filter((e) => e.x > GARAGE.x0 - 0.05 && e.x < GARAGE.x1 + 0.05 && e.z > GARAGE.z0 - 0.01 && e.z < GARAGE.z1 + 0.05);
    for (const [was, wand] of [['Westen', (e: Vector3) => Math.abs(e.x - GARAGE.x0) < 0.03], ['Osten', (e: Vector3) => Math.abs(e.x - GARAGE.x1) < 0.03], ['Süden', (e: Vector3) => Math.abs(e.z - GARAGE.z1) < 0.03], ['Norden', (e: Vector3) => Math.abs(e.z - GARAGE.z0) < 0.03]] as const) {
      const w = p.filter(wand).map((e) => e.y);
      expect(Math.min(...w), was).toBeLessThan(0.01);
      expect(Math.max(...w), was).toBeGreaterThan(MAUER.hoehe + GARAGENTIEFE - 0.1);
    }
  });
});

describe('Kästchen', () => {
  it('stehen, wo der Kern sie hat; über den verschlossenen schwebt ein Schlüssel, und offen klappt der Deckel auf', () => {
    const h = baueHaus({ guete: 'niedrig' }), stand = (zustand: KastenSicht['zustand']): KastenSicht[] => KAESTEN.map(({ nr }) => ({ nr, zustand, riegel: 2, auf: 0, fortschritt: 0 }));
    h.kaesten(stand('zu'));
    laufe(h, 0.2);
    for (const { nr, x, z } of KAESTEN) {
      const s = knochen(h, `kasten-schluessel-${nr}`), wo = ortVon(h, `kasten-schluessel-${nr}`);
      expect([wo.x, wo.z]).toEqual([expect.closeTo(x, 5), expect.closeTo(z, 5)]);
      expect(s[13]).toBeGreaterThan(KASTENMASS.h + 0.3);
    }
    const deckel = knochen(h, 'kasten-deckel-0');
    h.kaesten(stand('offen'));
    laufe(h, 3);
    expect(knochen(h, 'kasten-deckel-0')).not.toEqual(deckel);
    expect(knochen(h, 'kasten-schluessel-0')[0]).toBe(0);
    h.entsorgen();
  });
  it('zeigen ihre Schlösser dem, der davorsteht, und nicht der Wand', () => {
    const umgedreht = KAESTEN.filter((k) => kastenschau(k).schau < 0).map((k) => k.nr);
    // Die drei im Aquarium, das hinter dem Klo und das oben auf dem Garagenregal stehen an einer Südwand.
    expect(umgedreht).toEqual([11, 13, 18, 20, 21]);
    // In der Höhle steckte der offene Deckel sonst im Fels.
    expect(KAESTEN.filter((k) => kastenschau(k).weit < 1.5).map((k) => k.nr)).toEqual([18]);
    const h = baueHaus({ guete: 'niedrig' });
    h.kaesten(KAESTEN.map(({ nr }) => ({ nr, zustand: 'offen', riegel: 2, auf: 2, fortschritt: 0 })));
    laufe(h, 3);
    // Der Deckel hängt am Rücken: Bei einem umgedrehten ist das die andere Seite.
    for (const nr of [17, 20]) expect(Math.sign(ortVon(h, `kasten-deckel-${nr}`).z - KAESTEN[nr]!.z), `Kästchen ${nr}`).toBe(nr === 20 ? 1 : -1);
    h.entsorgen();
  });
});

describe('Dinge zum Verstecken', () => {
  const da: DingStand[] = DINGE.map((d) => ({ nr: d.nr, x: d.x, z: d.z, lage: 'steht', seit: 0, von: { x: d.x, z: d.z } }));
  const mit = (nr: number, m: Partial<DingStand>): DingStand[] => da.map((d) => (d.nr === nr ? { ...d, ...m } : d));
  const ort = (m: Dingmodell, nr: number): [number, number, number] => knochen(m, `ding-${nr}`).slice(12, 15) as [number, number, number];
  const bank = DINGE.find((d) => d.art === 'bank')!, busch = DINGE.find((d) => d.art === 'busch')!;

  it('jedes steht, wo der Kern es hat, und ist so groß wie dort; jede Art kommt vor', () => {
    expect(new Set(DINGE.map((d) => d.art))).toEqual(new Set(Object.keys(DINGMASS)));
    const m = baueDinge({ guete: 'niedrig' });
    m.stelle({ dinge: da, zeit: 10, hand: () => null, gemeint: [], werkzeuge: [] });
    const p = ecken(m);
    for (const d of DINGE) {
      const { b, t, h } = DINGMASS[d.art], drin = p.filter((e) => Math.abs(e.x - d.x) <= b / 2 + 0.35 && Math.abs(e.z - d.z) <= t / 2 + 0.35);
      const hoch = Math.max(...drin.map((e) => e.y));
      expect(Math.abs(hoch - h), `${d.art} ${d.nr}: ${hoch}`).toBeLessThan(0.45);
      expect(Math.max(...drin.map((e) => e.x)) - Math.min(...drin.map((e) => e.x)), `${d.art} ${d.nr}`).toBeGreaterThan(b * 0.75);
    }
    m.entsorgen();
  });
  it.each(Object.keys(DINGMASS) as DingArt[])('%s: Ein Schlag macht es kaputt, die Trümmer liegen flach an seiner Stelle und kosten keinen weiteren Aufruf', (art) => {
    const m = baueDinge({ guete: 'niedrig' }), d = DINGE.find((e) => e.art === art)!, { b, t } = DINGMASS[art], allein = (l: DingStand[]): DingStand[] => l.map((e) => (e.nr === d.nr ? e : { ...e, x: -500 - e.nr * 10, z: 0 })), hier = (): Vector3[] => ecken(m).filter((e) => e.x > -100);
    m.stelle({ dinge: allein(da), zeit: 10, hand: () => null, gemeint: [], werkzeuge: [] });
    const aufrufe = netze(m).length;
    m.stelle({ dinge: allein(mit(d.nr, { lage: 'kaputt', seit: 10 })), zeit: 10.25, hand: () => null, gemeint: [], werkzeuge: [] });
    expect(hoechste(hier()), 'fliegt noch').toBeGreaterThan(TRUEMMERHOEHE);
    m.stelle({ dinge: allein(mit(d.nr, { lage: 'kaputt', seit: 10 })), zeit: 11, hand: () => null, gemeint: [], werkzeuge: [] });
    const p = hier();
    expect(p.length).toBeGreaterThan(20);
    expect(hoechste(p)).toBeLessThanOrEqual(TRUEMMERHOEHE + 0.02);
    expect(Math.min(...p.map((e) => e.y))).toBeGreaterThan(-0.06);
    expect(Math.max(...p.map((e) => Math.hypot(e.x - d.x, e.z - d.z)))).toBeLessThan(Math.hypot(b, t) / 2 + 1.1);
    expect(netze(m)).toHaveLength(aufrufe);
    m.entsorgen();
  });
  it('die Schockwelle läuft nach außen: Was nah steht, hüpft zuerst, danach steht alles wieder still', () => {
    const m = baueDinge({ guete: 'niedrig' }), hoehen = (): number[] => [bank.nr, naechstes.nr].map((nr) => ort(m, nr)[1]), naechstes = DINGE.filter((d) => d.nr !== bank.nr).sort((a, b) => Math.hypot(a.x - bank.x, a.z - bank.z) - Math.hypot(b.x - bank.x, b.z - bank.z))[0]!;
    const schritt = (dt: number): void => { m.aktualisieren(dt); m.stelle({ dinge: da, zeit: 10, hand: () => null, gemeint: [], werkzeuge: [] }); };
    schritt(0);
    m.huepfe({ x: bank.x, z: bank.z }, 12);
    schritt(0.06);
    const [nah, fern] = hoehen();
    expect(nah).toBeGreaterThan(0.05);
    expect(fern).toBeLessThan(nah!);
    let spaeter = 0;
    for (let i = 0; i < 12; i++) { schritt(0.05); spaeter = Math.max(spaeter, hoehen()[1]!); }
    expect(spaeter).toBeGreaterThan(0.05);
    for (let i = 0; i < 20; i++) schritt(0.05);
    expect(hoehen()).toEqual([0, 0]);
    m.entsorgen();
  });
  it('schlüpft jemand hinein, regt sich nur dieses eine Ding und steht danach wieder wie vorher', () => {
    const m = baueDinge({ guete: 'niedrig' }), schritt = (dt: number): void => { m.aktualisieren(dt); m.stelle({ dinge: da, zeit: 10, hand: () => null, gemeint: [], werkzeuge: [] }); };
    const lage = (nr: number): number[] => [...knochen(m, `ding-${nr}`)];
    schritt(0);
    const [vorher, bankVorher] = [lage(busch.nr), lage(bank.nr)];
    m.rege(busch.nr, false, { x: busch.x - 1, z: busch.z });
    let groesste = 0;
    for (let i = 0; i < 10; i++) { schritt(0.02); groesste = Math.max(groesste, ...lage(busch.nr).map((w, j) => Math.abs(w - vorher[j]!))); expect(lage(bank.nr)).toEqual(bankVorher); }
    expect(groesste).toBeGreaterThan(0.1);
    for (let i = 0; i < 30; i++) schritt(0.02);
    expect(lage(busch.nr)).toEqual(vorher);
    m.entsorgen();
  });
  it('ein Werkzeug schwebt über seiner Ablage, solange es daliegt; aufgehoben ist es weg und kostet keinen weiteren Aufruf', () => {
    const m = baueDinge({ guete: 'niedrig' }), bild = (werkzeuge: WerkzeugSicht[]): void => m.stelle({ dinge: da, zeit: 10, hand: () => null, gemeint: [], werkzeuge });
    bild([]); const aufrufe = netze(m).length;
    const { x, y, z } = ABLAGEN[6]!, art = 'spitzhacke', liegt = (): Vector3[] => ecken(m, /^(werkzeug|fundring)-/);
    expect(y, 'Diese Ablage liegt oben').toBeGreaterThan(3);
    expect(liegt()).toEqual([]);
    bild([{ art, farbe: 1, x, y, z, da: false }]);
    expect([0, 1, 2].filter((i) => ecken(m, new RegExp(`^fundring-${i}`)).length > 0), 'der Ring in seiner Farbe').toEqual([1]);
    expect(hoechste(liegt())).toBeGreaterThan(y + 0.7); expect(Math.min(...liegt().map((e) => e.y))).toBeGreaterThan(y); expect(liegt().every((e) => Math.hypot(e.x - x, e.z - z) < 1.6)).toBe(true);
    expect(netze(m)).toHaveLength(aufrufe);
    bild([{ art, farbe: 1, x, y, z, da: true }]); expect(liegt()).toEqual([]);
    m.entsorgen();
  });
  it('die Bank hängt hoch unter der Hand und steht danach, wo sie sie abgestellt hat', () => {
    const m = baueDinge({ guete: 'niedrig' }), hand = { x: 20, y: 0, z: 15 };
    m.stelle({ dinge: mit(bank.nr, { lage: 'gehoben', seit: 10 }), zeit: 12, hand: () => hand, gemeint: [], werkzeuge: [] });
    expect(ort(m, bank.nr)).toEqual([20, HEBEHOEHE, 15]);
    m.stelle({ dinge: mit(bank.nr, { x: 21, z: 16, seit: 13, von: { x: 20, z: 15 } }), zeit: 14, hand: () => hand, gemeint: [], werkzeuge: [] });
    expect(ort(m, bank.nr)).toEqual([21, 0, 16]);
    m.entsorgen();
  });
  it('der Busch fliegt im Bogen und landet, wo der Kern ihn hat', () => {
    const m = baueDinge({ guete: 'niedrig' }), dinge = mit(busch.nr, { x: busch.x + 4, lage: 'fliegt', seit: 10 });
    const hoehen = [0, 0.2, 0.4, 5].map((t) => { m.stelle({ dinge, zeit: 10 + t, hand: () => null, gemeint: [], werkzeuge: [] }); return ort(m, busch.nr)[1]; });
    expect(Math.max(...hoehen)).toBeGreaterThan(1);
    expect(hoehen.at(-1)).toBeCloseTo(0);
    expect(ort(m, busch.nr)[0]).toBeCloseTo(busch.x + 4);
    m.entsorgen();
  });
});

describe('Was Krach macht, was man anstellen kann und wer behalten wurde', () => {
  it('jeder Krachmacher liegt, wo der Kern ihn hat, und wackelt nur, wenn jemand auf ihn getreten ist', () => {
    const h = hausFuer('mensch'), wo = (nr: number): number[] => knochen(h, `krach-${nr}`), vorher = KRACHMACHER.map(({ nr }) => wo(nr));
    for (const m of KRACHMACHER) { const o = ortVon(h, `krach-${m.nr}`); expect(o.x, m.art).toBeCloseTo(m.x, 5); expect(o.z, m.art).toBeCloseTo(m.z, 5); }
    for (const art of new Set(KRACHMACHER.map((m) => m.art))) {
      if (art === 'klavier') continue;
      const { nr } = KRACHMACHER.find((m) => m.art === art)!;
      h.krach(nr); laufe(h, 0.1);
      expect(wo(nr), art).not.toEqual(vorher[nr]);
      expect(KRACHMACHER.filter((m) => m.nr !== nr && wo(m.nr).some((x, i) => Math.abs(x - vorher[m.nr]![i]!) > 1e-6)).map((m) => m.art), art).toEqual([]);
      laufe(h, 25);
      wo(nr).forEach((x, i) => expect(x, `${art} ${i}`).toBeCloseTo(vorher[nr]![i]!, 5));
    }
    h.entsorgen();
  });
  it('auf der Klaviermatte leuchten genau die Tasten unter den Füßen, solange jemand darauf steht; wer daneben steht oder darüberspringt, drückt keine', () => {
    const h = hausFuer('mensch'), matten = KRACHMACHER.filter((m) => m.art === 'klavier'), m = matten[1]!;
    // Umgedreht liegt eine Taste auf dem Rücken.
    const unten = (nr: number): number[] => Array.from({ length: 8 }, (_, i) => i).filter((i) => knochen(h, `krach-${nr}-${i + 1}`)[5]! < 0);
    h.krach(m.nr, m); laufe(h, 0.2); expect(unten(m.nr), 'der Krach allein drückt nichts').toEqual([]);
    const fuss = (taste: number, y = 0): { x: number; y: number; z: number } => ({ x: m.x + (taste - 3.5) * 0.295, y, z: m.z + 0.1 });
    expect(h.betritt([fuss(2), fuss(6)])).toEqual([{ stelle: m.nr, taste: 2 }, { stelle: m.nr, taste: 6 }]);
    for (let i = 0; i < 90; i++) { laufe(h, 1 / 60); expect(h.betritt([fuss(2), fuss(6)])).toEqual([]); }
    expect(unten(m.nr)).toEqual([2, 6]);
    for (const andere of matten) if (andere !== m) expect(unten(andere.nr)).toEqual([]);
    h.betritt([fuss(2, 0.6), { x: m.x, y: 0, z: m.z + 1.2 }]); laufe(h, 0.4); expect(unten(m.nr)).toEqual([]);
    h.entsorgen();
  });
  it('ein Dosenturm fällt um, liegt eine Weile da und steht dann wieder', () => {
    const h = hausFuer('mensch'), m = KRACHMACHER.find((e) => e.art === 'dosen')!, dosen = (): Vector3[] => ecken(h, new RegExp(`^krach-${m.nr}(-\\d)?$`)), breit = (): number => Math.max(...dosen().map((e) => Math.hypot(e.x - m.x, e.z - m.z)));
    const hoch = hoechste(dosen()), schmal = breit();
    expect(hoch).toBeGreaterThan(0.85);
    h.krach(m.nr, { x: m.x, z: m.z + 0.3 }); laufe(h, 1.8);
    expect(hoechste(dosen())).toBeLessThan(0.5);
    expect(breit()).toBeGreaterThan(schmal + 0.3);
    laufe(h, 4);
    expect(hoechste(dosen())).toBeCloseTo(hoch, 5);
    expect(breit()).toBeCloseTo(schmal, 5);
    h.entsorgen();
  });
  it('der Faustschlag schüttelt, was daneben steht und hängt; ein Schritt nur, was lose auf den Möbeln steht. Das Alien sieht über dem Schnitt weiter nichts', () => {
    const h = hausFuer('mensch'), topf = MOEBEL.find((m) => m.art === 'topf')!, glocke = KRACHMACHER.filter((m) => m.art === 'glocke').sort((a, b) => Math.hypot(a.x - topf.x, a.z - topf.z) - Math.hypot(b.x - topf.x, b.z - topf.z))[0]!;
    const lose = (): string => ecken(h, /-lose-\d+$/).filter((e) => Math.hypot(e.x - topf.x, e.z - topf.z) < 1.8).map((e) => e.y.toFixed(5)).join(), klang = (): string => ecken(h, new RegExp(`^krach-${glocke.nr}(-\\d+)?$`)).map((e) => `${e.x.toFixed(5)} ${e.y.toFixed(5)}`).join(), [a, b] = [lose(), klang()];
    h.beben(topf, 60, 0.3); laufe(h, 0.2);
    expect(lose()).not.toBe(a); expect(klang()).toBe(b);
    h.beben(glocke, 60, 1); laufe(h, 0.2);
    expect(klang()).not.toBe(b);
    laufe(h, 4);
    expect([lose(), klang()]).toEqual([a, b]);
    h.ansicht('alien'); laufe(h, 1); h.beben(topf, 60, 1); laufe(h, 0.2);
    expect(ecken(h, /^(oben|wand)-.*-lose-/)).toEqual([]);
    h.entsorgen();
  });
  it('wer durch die Klappe geht, lässt sie schwingen; am Seil und an der Leiter ebenso', () => {
    const h = hausFuer('mensch');
    h.durchgaenge(alle('offen')); laufe(h, 1.5);
    for (const d of DURCHGAENGE.filter((e) => !['bodenloch', 'wandloch', 'rohrloch', 'grabung', 'bretterloch', 'flieger', 'steigrohr', 'farbrohr', 'startloch', 'filter', 'wurmloch', ...Object.keys(WILDFLUCHTEN)].includes(e.art))) {
      const da = (): string => ecken(h, d.art === 'leiter' ? /^(fest|wand)-wohnzimmer-lose-/ : d.art === 'rutsche' ? /^rutschklappe$/ : d.art === 'schiffsluke' ? /^schiffsluke-/ : new RegExp(`^(teil|seil)-${d.nr}(-0)?$`)).map((e) => `${e.x.toFixed(5)} ${e.y.toFixed(5)} ${e.z.toFixed(5)}`).join(), still = da();
      h.durch(d.nr); laufe(h, 0.15);
      expect(da(), d.art).not.toBe(still);
      laufe(h, 2);
      expect(da(), d.art).toBe(still);
    }
    h.entsorgen();
  });
  it('über einer Sabotage schwebt ein Pfeil, solange sie geht, und nur für die Menschen', () => {
    for (const rolle of ['mensch', 'alien'] as const) {
      const h = hausFuer(rolle), pfeil = (nr: number): number => ecken(h, new RegExp(`^streich-pfeil-${nr}$`)).length;
      expect([0, 1, 2].map(pfeil)).toEqual([0, 0, 0]);
      h.sabotagen([{ nr: 0, bereit: true, t: null }, { nr: 1, bereit: false, t: null }, { nr: 2, bereit: true, t: null }], new Set(), 0.1); laufe(h, 0.1);
      expect([0, 1, 2].map((nr) => pfeil(nr) > 0), rolle).toEqual(rolle === 'mensch' ? [true, false, true] : [false, false, false]);
      h.entsorgen();
    }
  });
  it('ein Einmachglas steht auf dem Couchtisch, sobald jemand behalten wurde, seines und kein anderes, für beide Seiten', () => {
    for (const rolle of ['mensch', 'alien'] as const) {
      const h = hausFuer(rolle), glas = (id: number): number => ecken(h, new RegExp(`^glas-${id}$`)).length, durchsichtig = h.gruppe.getObjectByName('haustierglas') as InstancedMesh;
      expect([GLAESER.map(glas), durchsichtig.visible]).toEqual([[0, 0, 0, 0, 0, 0], false]);
      h.glaeser([1], false); laufe(h, 0.1);
      expect(GLAESER.map((id) => glas(id) > 0), rolle).toEqual([false, true, false, false, false, false]);
      expect([durchsichtig.visible, durchsichtig.count]).toEqual([true, 1]);
      h.neu(); laufe(h, 0.1);
      expect([glas(1), durchsichtig.visible]).toEqual([0, false]);
      h.entsorgen();
    }
  });
  it('erst fällt er hinein, dann kommt der Deckel und dreht sich fest', () => {
    const h = hausFuer('mensch'), deckel = (): number => Math.min(...ecken(h, /^glasdeckel-2$/).map((e) => e.y)), zu = GLASPLATZ[2].y + GLAS.hoch - 0.06;
    h.glaeser([2], false); laufe(h, GLASZEITEN.faellt);
    expect(deckel()).toBeGreaterThan(zu + 2);
    laufe(h, GLASZEITEN.zu);
    expect(deckel()).toBeCloseTo(zu, 1);
    expect(glaslage(GLASZEITEN.zu)).toMatchObject({ figur: 0 });
    expect(glaslage(GLASZEITEN.zu).deckel).toBeCloseTo(0, 5);
    // Wer erst dazukommt, sieht das fertige Glas.
    const g = hausFuer('mensch');
    g.glaeser([2], true); laufe(g, 0.02);
    expect(Math.min(...ecken(g, /^glasdeckel-2$/).map((e) => e.y))).toBeCloseTo(zu, 1);
    h.entsorgen(); g.entsorgen();
  });
  it('alle sechs Gläser passen nebeneinander auf den Tisch, und keines steht in den Büchern', () => {
    const h = hausFuer('mensch'), tisch = HOCHPLATTEN.find((p) => p.art === 'couchtisch')!, buecher = MOEBEL.find((m) => m.art === 'buecher' && m.y > 3)!, alle = GLAESER;
    h.glaeser(alle, true); laufe(h, 0.1);
    for (const a of alle) {
      const p = GLASPLATZ[a], weit = Math.max(...ecken(h, new RegExp(`^glas-${a}$`)).map(({ x, z }) => Math.hypot(x - p.x, z - p.z)));
      expect(Math.abs(p.x - tisch.x) + weit, `Glas ${a}`).toBeLessThan(tisch.b / 2);
      expect(Math.abs(p.z - tisch.z) + weit, `Glas ${a}`).toBeLessThan(tisch.t / 2);
      expect(p.z + weit, `Glas ${a} und die Bücher`).toBeLessThan(buecher.z - buecher.t / 2);
      for (const b of alle) if (b > a) expect(Math.hypot(p.x - GLASPLATZ[b].x, p.z - GLASPLATZ[b].z), `${a} und ${b}`).toBeGreaterThan(2 * weit);
    }
    h.entsorgen();
  });
});

describe('Spuren', () => {
  it('zeigen, was die Sicht meldet, und verschwinden mit ihr', () => {
    const m = baueSpuren(), spur = { x: 41, z: 5, winkel: 1, um: 3, wer: 0, satt: false, links: true } as const;
    const da = (i: number): number[] | null => { const l = new Matrix4(); m.netz.getMatrixAt(i, l); return l.determinant() === 0 ? null : [l.elements[12]!, l.elements[14]!]; };
    m.stelle([spur, null, { ...spur, x: 42, wer: 1, satt: true }], 4, []);
    expect([da(0), da(1), da(2)]).toEqual([[41, 5], null, [42, 5]]);
    // Nach ihrer Zeit sind sie weg, auch wenn die Sicht sie noch nennt.
    m.stelle([spur], 900, []);
    expect([da(0), da(2)]).toEqual([null, null]);
    m.entsorgen();
  });
  it('haben die Farbe der Figur, nicht die der Nummer', () => {
    const m = baueSpuren(), spur = { x: 41, z: 5, winkel: 1, um: 3, wer: 0, satt: true, links: true } as const, farbe = new Color();
    const mit = (skin: SkinId): string => { m.stelle([spur], 3, [{ nr: 1, rolle: 'mensch', mensch: 0, skin, name: 'A', bot: false }]); m.netz.getColorAt(0, farbe); return farbe.getHexString(); };
    expect(new Set(SKINS.map(mit)).size).toBe(SKINS.length);
    m.entsorgen();
  });
});
