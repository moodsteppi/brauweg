/**
 * Zwei Kletterer aus Gummi kleben hoch über dem Sofa an der Wand: ein blauer, kopfüber, und schräg darunter ein roter. Ihre Haltung ist von einem Foto abgenommen, deshalb stehen
 * die Punkte unten in dessen Bildpunkten. Ab und zu löst sich einer, purzelt zwei Überschläge die Wand hinunter und robbt danach zurück an seinen Platz, als wäre nichts gewesen.
 * Reine Zier: Niemand stößt dagegen, sie machen kein Geräusch, und fürs Alien sind sie mit der Wand weg.
 */
import { Matrix4, type Bone } from 'three';

import { klemme, lage, type Anstrich, type Bastler, type P2, type Saeule } from '../../modelle/stil-haus';
import type { Haus } from './formen';
import { RAUM } from './zimmer';

/** Ein Punkt im Bild und wie dick das Gummi dort ist. */
type Punkt = readonly [x: number, y: number, dick: number];
/** `rauf`: So weit robbt er erst noch hinauf, bevor er sich löst, damit er beim Purzeln nicht hinter dem Sofa landet. */
interface Mann { x: number; y: number; rauf: number; mitte: P2; farbe: string; hell: string; glanz: string; kopf: Punkt; rumpf: readonly Punkt[]; glieder: readonly (readonly Punkt[])[]; versatz: number }
/** So groß wird ein Bildpunkt; damit sind sie gut anderthalb Meter lang, etwas größer als die Menschen. */
const G = 1 / 265;
const MAENNER: readonly Mann[] = [
  {
    x: 14.5, y: 10.15, rauf: 0, mitte: [370, 340], farbe: '#14618c', hell: '#5f9fb8', glanz: '#d8f0f6', kopf: [218, 424, 43], versatz: 0,
    rumpf: [[250, 398, 34], [285, 372, 52], [335, 345, 60], [395, 325, 50], [442, 312, 38]],
    glieder: [
      [[300, 345, 36], [284, 290, 34], [312, 236, 32], [366, 208, 29], [418, 210, 25], [430, 262, 22]], [[312, 392, 38], [316, 462, 37], [306, 520, 32], [250, 548, 29], [176, 556, 27]],
      [[428, 296, 34], [446, 240, 31], [500, 226, 28], [552, 228, 22], [566, 178, 13]], [[428, 344, 38], [506, 376, 33], [556, 336, 28], [586, 286, 22], [640, 290, 14]],
    ],
  },
  {
    x: 17, y: 8.4, rauf: 1.55, mitte: [1290, 290], farbe: '#c32222', hell: '#e8786a', glanz: '#ffe3dc', kopf: [1402, 226, 45], versatz: 14,
    rumpf: [[1372, 216, 30], [1335, 236, 52], [1292, 284, 60], [1246, 312, 48], [1216, 328, 36]],
    glieder: [
      [[1328, 208, 38], [1266, 170, 34], [1208, 172, 31], [1176, 214, 27], [1182, 256, 24], [1222, 252, 18]], [[1352, 264, 38], [1386, 336, 32], [1392, 404, 28], [1346, 430, 25], [1288, 426, 21]],
      [[1230, 312, 40], [1122, 304, 35], [1066, 342, 31], [1026, 424, 25], [970, 384, 15]], [[1226, 336, 38], [1230, 418, 34], [1202, 482, 31], [1096, 504, 25], [1112, 580, 14]],
    ],
  },
];
/** Eine Runde: So lange klebt er, robbt vielleicht ein Stück, macht zwei Überschläge mit einer Pause dazwischen, klebt unten wieder und robbt an seinen Platz zurück. */
const RUNDE = 31, KLEBT = 9, ANLAUF = 4, FALL = 1.15, PAUSE = 1.7, UNTEN = 4, HINAUF = 7;
/** So weit kommt er mit einem Zug. */
const ZUG = 0.36;
/** Beim Kleben rutscht er ganz langsam ab. So weit, bis er sich löst. */
const RUTSCHT = 0.22;
/** So flach ist das Gummi gegen seine Breite, und so weit liegt seine Mitte vor der Wand. */
const FLACH = 0.55, VOR = 0.16;

/** Ein Strang aus Gummi: innen kräftig in der Farbe, zum Ende hin dünner und heller, weil dort das Licht hindurchkommt. `ab`: der Punkt, um den er schlenkert. */
function strang(k: Bastler, p: readonly Punkt[], ab: P2, m: Mann, dick: Anstrich, duenn: Anstrich): void {
  const w = p.map(([x, y]) => [(x - ab[0]) * G, -(y - ab[1]) * G, 0] as const), r = (von: number, bis: number) => (t: number): number => { const i = von + t * (bis - von), a = Math.min(bis - 1, Math.floor(i)); return (p[a]![2] + (p[a + 1]![2] - p[a]![2]) * (i - a)) * G; };
  const teil = Math.max(2, p.length - 2);
  k.bei(new Matrix4().makeScale(1, 1, FLACH), () => {
    k.schlauch(w.slice(0, teil + 1), r(0, teil), 7, dick);
    if (teil < p.length - 1) k.schlauch(w.slice(teil), r(teil, p.length - 1), 7, duenn);
  });
  // Der Glanz sitzt auf beiden Seiten: Nach jedem Überschlag schaut die andere ins Zimmer.
  const [a, b, c] = [p[1]!, p[Math.min(2, p.length - 1)]!, p[Math.min(3, p.length - 1)]!], mitte = (q: Punkt, z: Punkt, t: number): P2 => [(q[0] + (z[0] - q[0]) * t - ab[0]) * G, -(q[1] + (z[1] - q[1]) * t - ab[1]) * G + q[2] * G * 0.3];
  for (const s of [-1, 1]) k.zug([mitte(a, b, 0.1), mitte(a, b, 0.75), mitte(b, c, 0.3)], m.glanz, 2.6, s * (b[2] * G * FLACH + 0.02));
}

interface Glied { bone: Bone; ab: P2 }
interface Figur { mann: Mann; rumpf: Bone; glieder: readonly Glied[]; ueber: number; unter: number }
const weich = (a: number): number => { const s = klemme(a); return s * s * (3 - 2 * s); };

export class Gummimaennchen {
  private readonly figuren: readonly Figur[];
  constructor({ wohnzimmer: { k } }: Haus, private readonly sanft: boolean) {
    this.figuren = MAENNER.map((mann, nr) => {
      const dick: Anstrich = { farbe: mann.farbe, muster: 'stift', linie: 1.5, licht: [0.1, 0.16] }, duenn: Anstrich = { farbe: mann.hell, muster: 'stift', linie: 1.3, licht: [0.16, 0.22] };
      const rumpf = k.gelenk(`gummi-${nr}`), alle = [mann.rumpf, ...mann.glieder].flat(), [mx, my] = mann.mitte;
      k.an(rumpf, () => k.stueck(() => {
        strang(k, mann.rumpf, mann.mitte, mann, dick, dick);
        const [x, y, r] = mann.kopf; k.bei(lage((x - mx) * G, -(y - my) * G, 0).multiply(new Matrix4().makeScale(1, 1, FLACH)), () => k.kugel(r * G, 11, dick, r * G * 1.12));
        for (const s of [-1, 1]) k.zug([[(x - mx - 14) * G, -(y - my - 20) * G], [(x - mx + 8) * G, -(y - my - 26) * G]], mann.glanz, 2.6, s * (r * G * FLACH + 0.012));
      }));
      const glieder = mann.glieder.map((p, i): Glied => { const bone = k.gelenk(`gummi-${nr}-${i}`), ab: P2 = [p[0]![0], p[0]![1]]; k.an(bone, () => k.stueck(() => strang(k, p, ab, mann, dick, duenn))); return { bone, ab: [(ab[0] - mx) * G, -(ab[1] - my) * G] }; });
      return { mann, rumpf, glieder, ueber: (my - Math.min(...alle.map((p) => p[1] - p[2]))) * G, unter: (Math.max(...alle.map((p) => p[1] + p[2])) - my) * G };
    });
    this.stelle(0, 1);
  }
  *bereiche(): Generator<readonly [Bone, Saeule]> { const z = RAUM.wohnzimmer.z0; for (const { mann, rumpf, glieder } of this.figuren) for (const b of [rumpf, ...glieder.map((g) => g.bone)]) yield [b, { x: mann.x, z, weit: 2.6, oben: 12 }]; }
  *verborgen(tief: number): Generator<Bone> { if (tief >= 0.9) for (const { rumpf, glieder } of this.figuren) { yield rumpf; for (const g of glieder) yield g.bone; } }
  /** `hoch`: wie weit das, was nur Menschen sehen, aufgeklappt ist. */
  stelle(t: number, hoch: number): void {
    for (const { mann, rumpf, glieder, ueber, unter } of this.figuren) {
      const u = this.sanft ? 0 : (t + mann.versatz) % RUNDE, los = KLEBT + ANLAUF, eins = los + FALL, zwei = eins + PAUSE, drei = zwei + FALL, vier = drei + UNTEN;
      /** Mitte, Drehung um die Querachse, wie weit vor der Wand, wie sehr die Glieder nachhängen (`peitscht`) und wie sehr er rudert. */
      let y = mann.y, dreh = 0, vor = VOR, peitscht = 0, robbt = 0;
      /** Um das untere Ende geschwungen, `l` unter der Mitte: Erst zäh, dann schneller. */
      const schwung = (seit: number, von: number, l: number): void => { const a = klemme(seit / FALL), w = Math.PI * a * a * (1.6 - 0.6 * a); y = von - l + l * Math.cos(w); vor = VOR + l * Math.sin(w); dreh += w; peitscht = -0.75 * Math.sin(w) * a; };
      /** Zug um Zug hinauf: Jeder greift, zieht und hält kurz. */
      const robbe = (von: number, bis: number, s: number): void => { const n = Math.max(1, Math.round((bis - von) / ZUG)), zug = klemme(s) * n, ganz = Math.floor(zug); y = von + (bis - von) * Math.min(1, (ganz + weich((zug - ganz) * 1.6)) / n); robbt = 0.3 * Math.sin(zug * 2 * Math.PI); };
      // Beim Aufschlag federt er nach.
      const nach = (seit: number): number => 0.3 * Math.exp(-seit * 3.2) * Math.cos(seit * 15), abgerutscht = mann.y - RUTSCHT, oben = abgerutscht + mann.rauf, mitten = oben - 2 * unter, unten = mitten - 2 * ueber;
      if (u < KLEBT) { y = mann.y - RUTSCHT * weich(u / KLEBT); robbt = u < 1 && !this.sanft ? 0.3 * nach(u) : 0; }
      else if (u < los) { if (mann.rauf) robbe(abgerutscht, oben, (u - KLEBT) / (ANLAUF - 0.9)); else y = oben; peitscht = 0.12 * weich((u - los + 0.9) / 0.9); }
      else if (u < eins) schwung(u - los, oben, unter);
      else if (u < zwei) { y = mitten; dreh = Math.PI; robbt = nach(u - eins); }
      else if (u < drei) { dreh = Math.PI; schwung(u - zwei, mitten, ueber); }
      // Nach zwei Überschlägen ist er wieder wie am Anfang, nur tiefer.
      else if (u < vier) { y = unten; robbt = nach(u - drei); }
      else robbe(unten, mann.y, (u - vier) / HINAUF);
      const zittert = this.sanft ? 0 : 0.012 * Math.sin(t * 3.1 + mann.versatz);
      m.copy(lage(mann.x, y, RAUM.wohnzimmer.z0 + vor, 0, dreh, zittert + robbt * 0.22)).multiply(gross.makeScale(hoch, hoch, hoch));
      rumpf.matrix.copy(m);
      // Zwei gegenüber greifen zusammen, wie beim Krabbeln.
      for (const [i, g] of glieder.entries()) g.bone.matrix.copy(m).multiply(lage(g.ab[0], g.ab[1], 0, 0, peitscht * (i < 2 ? 1 : 0.6), (i % 3 === 0 ? 1 : -1) * robbt + zittert * (i - 1.5)));
    }
  }
}
const m = new Matrix4(), gross = new Matrix4();
