/**
 * Das Dach der Garage: über dem Raumschiff zwei große Klappen mit Warnstreifen, in einen Rahmen aus Trägern geschraubt, und an der Südwand das Pult mit dem dicken Knopf.
 * Solange sich die Klappen bewegen, kreisen die Drehlichter. Offen schaut man in den Himmel, und um das Raumschiff liegt Sonne auf dem Boden.
 *
 * Eine Decke hat sonst kein Zimmer. Diese hier hat ihre eigenen Netze, weil sie auch vom Garten aus zu sehen ist, wenn die Klappen hochstehen. Das Alien schaut von oben:
 * Für es gibt es nur ein hauchdünnes Bild von Rahmen und Klappen, sonst sähe es darunter nichts.
 *
 * Wie weit sie offen ist, sagt der Kern (dachweite in tun.ts). Gerechnet wird hier im Plan der Garage (garagenlage.ts), das Dach aber in Bildhöhen; das Pult gehört zum Zimmer und rückt mit ihm hinunter.
 */
import { Box3, BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Group, Matrix4, Mesh, MeshBasicMaterial, Sphere, Vector3, type Bone, type Camera } from 'three';

import { DACHPULT_MASS as DACHPULT, MAUER, RAUMSCHIFF_MASS as RAUMSCHIFF } from '@brauweg/schuhkarton-kern/jagd/arena';
import { GARAGE_MASS as GARAGE } from '@brauweg/schuhkarton-kern/jagd/garagenplan';

import { amBoden, Bastler, FARBE, FLECK, klemme, lage, type Anstrich, type Fertig, type Guete, type P2, type Saeule, type Stoffsatz } from '../../modelle/stil-haus';
import { kasten, kreis, type Haus } from './formen';
import { AUS_DEM_PLAN, IN_DEN_PLAN } from './garagenlage';
import { warnstreifen } from './garagentuer';
import { auskunft, Blickwechsel, Sichtgruppe } from './raumblick';

/** Die Öffnung im Dach. Durch sie passt das Raumschiff mit etwas Luft ringsum. */
export const DACHOEFFNUNG = { x0: RAUMSCHIFF.x - 5.5, x1: RAUMSCHIFF.x + 5.5, z0: 52.1, z1: 62.7 } as const;
const O = DACHOEFFNUNG, Y = MAUER.hoehe, R = Math.PI / 2, W = (O.x1 - O.x0) / 2, L = O.z1 - O.z0, ZM = (O.z0 + O.z1) / 2;
/** So weit klappen sie auf (Bogenmaß): ein Stück über das Lot hinaus, sonst fielen sie wieder zu. */
const AUF = 1.75;
/** Dicke von Decke und Klappen, und Breite und Höhe der Träger darunter. */
const DICK = 0.2, TRAEGER = { b: 0.5, h: 0.65 } as const;
/** Die Zylinder: unten am Träger und oben an der Klappe, von deren Scharnier aus. */
const KOLBEN = { fuss: [0.35, -0.8], kopf: [3.1, -0.3], rohr: 2.3 } as const;
const papp = (farbe: string, linie = 1.3): Anstrich => ({ farbe, muster: 'stift', linie });
const DECKE = papp('#b9b1cb', 1.2), RIPPE = '#a097b6', STAHL = papp('#8b95a1', 1.4), LACK = papp('#756a9c', 1.5), FELD = papp('#8c81b3', 1.2), TIEF = papp('#4b4458', 1), GELB = '#e9bb3c', ORANGE = '#ff8a2a';
/** Umdrehungen der Drehlichter je Sekunde. */
const DREHT = 0.9;
/** So tief sinkt der Knopf ein, und so schnell (je Sekunde). */
const DRUCK = 0.09, DRUCKZEIT = 9;

/** Winkel der Klappen bei dieser Weite: Sie laufen weich an und setzen weich auf. */
export const klappwinkel = (weite: number): number => AUF * weite * weite * (3 - 2 * weite);

export class Garagendach {
  readonly gruppe = new Group();
  private readonly da: Fertig;
  private readonly teil: Sichtgruppe;
  private readonly glas = new Dachglas();
  private readonly klappen: { bone: Bone; s: -1 | 1; kolben: { rohr: Bone; stange: Bone; z: number }[] }[] = [];
  private readonly drehlichter: { bone: Bone; ort: Matrix4 }[] = [];
  private readonly pultlicht: Bone;
  private readonly knopf: Bone;
  private readonly schein: Bone;
  private readonly sonne: Bone;
  private weite = 0;
  private laeuft = false;
  private frei = true;
  private gedrueckt = 0;
  private uhr = 0;

  constructor(h: Haus, satz: Stoffsatz, guete: Guete, private readonly sanft = false) {
    this.gruppe.name = 'garagendach';
    const k = new Bastler(), fest = k.gelenk('dach-fest');
    k.an(fest, () => decke(k));
    for (const s of [-1, 1] as const) {
      const bone = k.gelenk(`dachklappe-${s}`), kolben = [O.z0 + 0.9, O.z1 - 0.9].map((z, i) => {
        const rohr = k.gelenk(`dachzylinder-${s}-${i}`), stange = k.gelenk(`dachstange-${s}-${i}`);
        k.an(rohr, () => k.drehkoerper([[0, 0], [0.17, 0], [0.17, KOLBEN.rohr], [0.2, KOLBEN.rohr], [0.2, KOLBEN.rohr + 0.16], [0, KOLBEN.rohr + 0.16]], 8, STAHL));
        // Einen Meter lang gebaut und auf ihre Länge gestreckt.
        k.an(stange, () => k.drehkoerper([[0.085, 0], [0.085, 1], [0, 1]], 7, papp('#dfe5ea', 1)));
        return { rohr, stange, z };
      });
      k.an(bone, () => klappe(k, s));
      this.klappen.push({ bone, s, kolben });
      const licht = k.gelenk(`dachlicht-${s}`), ort = lage(s < 0 ? O.x0 + 0.5 : O.x1 - 0.5, Y - TRAEGER.h - 0.24, O.z0 - TRAEGER.b / 2);
      k.an(licht, () => lichtkegel(k, 1.9));
      this.drehlichter.push({ bone: licht, ort });
    }
    this.teil = new Sichtgruppe(this.sicht);
    this.teil.name = 'dach';
    this.da = k.fertig(this.teil.inhalt, guete, guete === 'hoch' ? 0.6 : 0.9, satz, [fest]);
    // Ein Dach, das Schatten wirft, ließe die ganze Garage im Dunkeln.
    this.alleBones = [...k.gelenke];
    this.gruppe.add(this.teil, this.glas.netz);
    this.gruppe.applyMatrix4(AUS_DEM_PLAN);

    const g = h.garage.k, { x, z } = DACHPULT;
    pult(h);
    this.knopf = g.gelenk('dachknopf');
    g.an(this.knopf, () => { g.drehkoerper([[0.33, -0.12], [0.33, 0.07], [0.29, 0.13], [0.16, 0.17], [0, 0.18]], 18, { farbe: '#e0452f', muster: 'stift', linie: 1.4, licht: [0.12, 0.3] }); g.bei(amBoden(-0.09, 0.166, -0.07, 0.5), () => g.blatt(kreis(0.05, 7).map(([a, b]): P2 => [a * 1.7, b]), { farbe: '#ffd9c9', licht: [0.4, 0.6] })); });
    // Er leuchtet, wenn man ihn drücken kann.
    this.schein = g.gelenk('dachknopfschein');
    g.an(this.schein, () => g.bei(amBoden(x, DACHPULT.h + 0.012, z), () => g.fleck(FLECK.schein, 0.62, 0.62, '#ffb199', 0.5, 0.9)));
    this.pultlicht = g.gelenk('dachpultlicht');
    g.an(this.pultlicht, () => lichtkegel(g, 1.5));
    this.sonne = g.gelenk('dachsonne');
    g.an(this.sonne, () => g.bei(amBoden(0, 0, 0), () => g.fleck(FLECK.kasten, W, L / 2, '#ffe7a6', 0.34, 0.12)));
    this.stelle();
    this.ordne();
  }
  private readonly alleBones: readonly Bone[];

  /** Wie weit das Dach offen ist, 0 bis 1. */
  get offen(): number { return this.weite; }

  private readonly wechsel = new Blickwechsel();
  private readonly hochkant = new Box3(new Vector3(O.x0 - 1.4, Y - 1, O.z0 - 0.6), new Vector3(O.x1 + 1.4, Y + W + 0.4, O.z1 + 0.6)).applyMatrix4(AUS_DEM_PLAN);
  /** Zu sehen aus der Garage, und stehen die Klappen hoch, auch von draußen über die Mauer. */
  private readonly sicht = (kamera: Camera): boolean => {
    const neu = this.wechsel.neu(kamera);
    if (auskunft(kamera).kriecht) return false;
    const da = this.wechsel.raum('garage') || (this.weite > 0 && this.wechsel.blick.intersectsBox(this.hochkant));
    if (da && neu) this.da.siehe(this.wechsel.imPlan(IN_DEN_PLAN));
    return da;
  };

  /** Was am Zimmer hängt und sich bewegt. */
  *bereiche(): Generator<readonly [Bone, Saeule]> {
    const p = { x: DACHPULT.x, z: DACHPULT.z, weit: 1.8, oben: 2.4 };
    for (const b of [this.knopf, this.schein, this.pultlicht]) yield [b, p];
    yield [this.sonne, { x: RAUMSCHIFF.x, z: ZM, weit: 7.8, oben: 0.2 }];
  }
  *verborgen(): Generator<Bone> {
    if (!this.laeuft) yield this.pultlicht;
    if (!this.frei) yield this.schein;
    if (this.weite <= 0) yield this.sonne;
  }

  /** Je Bild. `frei`: Rührt sich der Knopf? */
  setze(weite: number, frei: boolean): void {
    const laeuft = weite !== this.weite && weite > 0 && weite < 1, sichtbar = [this.laeuft, this.frei, this.weite > 0].join();
    this.neuGestellt ||= weite !== this.weite || laeuft !== this.laeuft;
    this.weite = weite; this.laeuft = laeuft; this.frei = frei;
    if (sichtbar !== [laeuft, frei, weite > 0].join()) { this.neuSortiert = true; this.ordne(); }
  }
  private neuGestellt = false;
  private neuSortiert = false;

  /** `tief`: wie weit die Wände für das Alien unten sind, 0 bis 1. `fuerMenschen`: aus ihrer Sicht. Liefert, ob die Liste des Verborgenen neu muss. */
  aktualisieren(dt: number, tief: number, fuerMenschen: boolean): boolean {
    this.uhr += dt;
    // Fliegt das Alien zum Motor, wachsen für es die Wände (haus.ts, heben). Das Dach bleibt dabei weg, die Kamera muss hindurch.
    this.teil.visible = fuerMenschen && tief <= 0;
    this.glas.netz.visible = !fuerMenschen && tief > 0.02;
    this.glas.stoff.opacity = tief;
    const druck = klemme(this.frei ? 0 : 1, this.gedrueckt - dt * DRUCKZEIT, this.gedrueckt + dt * DRUCKZEIT);
    if (this.neuGestellt || this.laeuft || druck !== this.gedrueckt) { this.gedrueckt = druck; this.neuGestellt = false; this.stelle(); }
    const neu = this.neuSortiert;
    this.neuSortiert = false;
    return neu;
  }
  private stelle(): void {
    const w = klappwinkel(this.weite), v = this.sanft ? 0.6 : this.uhr * DREHT * 2 * Math.PI;
    for (const { bone, s, kolben } of this.klappen) {
      const x0 = s > 0 ? O.x0 : O.x1, c = Math.cos(w), n = Math.sin(w), [fx, fy] = KOLBEN.fuss, [kx, ky] = KOLBEN.kopf;
      bone.matrix.copy(lage(x0, Y, ZM, 0, 0, s * w));
      const dx = kx * c - ky * n - fx, dy = kx * n + ky * c - fy, lang = Math.hypot(dx, dy);
      for (const { rohr, stange, z } of kolben) {
        const m = lage(x0 + s * fx, Y + fy, z, 0, 0, -s * Math.atan2(dx, dy));
        rohr.matrix.copy(m);
        stange.matrix.copy(m).multiply(new Matrix4().makeScale(1, lang, 1));
      }
    }
    for (const [i, { bone, ort }] of this.drehlichter.entries()) bone.matrix.copy(ort).multiply(lage(0, 0, 0, v + i * R));
    this.pultlicht.matrix.copy(lage(DACHPULT.x + 0.32, DACHPULT.h + 0.86, DACHPULT.z + 0.3, v));
    this.knopf.matrix.copy(lage(DACHPULT.x, DACHPULT.h + 0.02 - DRUCK * this.gedrueckt, DACHPULT.z));
    // Der Spalt geht in der Mitte auf, und mit ihm wird der Streifen Sonne breiter.
    this.sonne.matrix.copy(lage(RAUMSCHIFF.x, 0.02, ZM)).multiply(new Matrix4().makeScale(Math.max(0.001, 1 - Math.max(0, Math.cos(w))), 1, 1));
    this.glas.stelle(w);
  }
  private ordne(): void { this.da.verstecke(this.laeuft ? [] : this.drehlichter.map((d) => d.bone), this.alleBones); }
  neu(): void { this.gedrueckt = this.frei ? 0 : 1; this.stelle(); }
  entsorgen(): void { this.da.entsorgen(); this.glas.entsorgen(); }
}

/** Nach unten gewandt: Die Zeichenebene schaut zum Boden, ihr „oben“ zeigt nach Süden (+z). */
const anDecke = (x: number, y: number, z: number, dreh = 0): Matrix4 => lage(x, y, z, 0, R, dreh);

/** Vier Felder um die Öffnung, darunter die Träger. Zwei laufen von Wand zu Wand, zwei dazwischen: Zusammen sind sie der Rahmen der Klappen. */
function decke(k: Bastler): void {
  const G = GARAGE, { b, h } = TRAEGER;
  // Was von Wand zu Wand reicht, ist länger als das größte Maß eines ganzen Stücks (freiblick.ts); es gilt wie eine Wand.
  const teil = (lang: number, bau: () => void): void => (lang > 25 ? bau() : k.stueck(bau));
  for (const [x0, x1, z0, z1] of [[G.x0, G.x1, G.z0, O.z0], [G.x0, G.x1, O.z1, G.z1], [G.x0, O.x0, O.z0, O.z1], [O.x1, G.x1, O.z0, O.z1]] as const) k.bei(anDecke((x0 + x1) / 2, Y, (z0 + z1) / 2), () => teil(x1 - x0, () => {
    const u = kasten(x1 - x0, z1 - z0), l = (z1 - z0) / 2 - 0.1;
    k.platte(u, DICK, DECKE, LACK, STAHL);
    // Wellblech.
    for (let x = -(x1 - x0) / 2 + 0.7; x < (x1 - x0) / 2 - 0.3; x += 1.15) k.zug([[x, -l], [x, l]], RIPPE, 3.4, 0.004);
  }));
  const balken = (x: number, z: number, lang: number, quer: boolean): void => k.bei(lage(x, Y - h, z, quer ? R : 0), () => teil(lang, () => {
    // Ein Doppel-T: zwei breite Flansche und dazwischen der Steg.
    k.quader(lang, 0.12, b, STAHL); k.bei(lage(0, 0.12, 0), () => k.quader(lang, h - 0.24, 0.16, STAHL)); k.bei(lage(0, h - 0.12, 0), () => k.quader(lang, 0.12, b, STAHL));
    for (let p = -lang / 2 + 0.5; p < lang / 2 - 0.2; p += 1.1) for (const s of [-1, 1]) k.bei(anDecke(p, -0.004, s * 0.16), () => k.blatt(kreis(0.065, 6), TIEF));
  }));
  const gx = (G.x0 + G.x1) / 2, breit = G.x1 - G.x0;
  balken(gx, O.z0 - b / 2, breit, false); balken(gx, O.z1 + b / 2, breit, false); balken(gx, (G.z0 + O.z0) / 2, breit, false);
  balken(O.x0 - b / 2, ZM, L, true); balken(O.x1 + b / 2, ZM, L, true);
  balken((G.x0 + O.x0 - b) / 2, ZM, O.x0 - b - G.x0, false); balken((O.x1 + b + G.x1) / 2, ZM, G.x1 - O.x1 - b, false);
  // Die Innenseite des Rahmens, ringsum gestreift, an den Ecken mit Blechen verschraubt.
  const m = RAUMSCHIFF.x, innen: readonly (readonly [number, number, number, number])[] = [[m, O.z0 + 0.012, 0, 2 * W], [m, O.z1 - 0.012, Math.PI, 2 * W], [O.x0 + 0.012, ZM, R, L], [O.x1 - 0.012, ZM, -R, L]];
  for (const [x, z, d, lang] of innen) k.bei(lage(x, Y - h, z, d), () => warnstreifen(k, lang, h));
  for (const x of [O.x0 - b / 2, O.x1 + b / 2]) for (const z of [O.z0 - b / 2, O.z1 + b / 2]) k.bei(anDecke(x, Y - h - 0.05, z), () => { k.platte(kasten(0.95, 0.95), 0.06, FELD, FELD, STAHL); for (const a of [-1, 1]) for (const c of [-1, 1]) k.bei(lage(a * 0.33, c * 0.33, 0.006), () => { k.blatt(kreis(0.1, 6), TIEF); k.bogen(0, 0, 0.05, '#b9c2cb', 1.6, 0.6, 2.6, 4); }); });
  for (const s of [-1, 1] as const) {
    const x0 = s > 0 ? O.x0 : O.x1;
    // Scharniere und die Böcke, an denen die Zylinder stehen.
    for (const z of [O.z0 + 2.4, ZM, O.z1 - 2.4]) k.bei(lage(x0, Y + 0.02, z, 0, R), () => k.bei(lage(0, -0.55, 0), () => k.drehkoerper([[0.15, 0], [0.15, 1.1], [0, 1.1]], 8, STAHL)));
    for (const z of [O.z0 + 0.9, O.z1 - 0.9]) k.bei(lage(x0 + s * KOLBEN.fuss[0] * 0.5, Y + KOLBEN.fuss[1] - 0.2, z), () => k.quader(KOLBEN.fuss[0] + 0.3, 0.34, 0.5, FELD));
    // Die Sockel der Drehlichter.
    k.bei(lage(s < 0 ? O.x0 + 0.5 : O.x1 - 0.5, Y - h - 0.44, O.z0 - b / 2), () => { k.drehkoerper([[0, 0], [0.13, 0.03], [0.21, 0.14], [0.21, 0.36], [0, 0.36]], 12, { farbe: ORANGE, muster: 'stift', linie: 1.2, licht: [0.3, 0.7] }); k.bei(lage(0, 0.36, 0), () => k.quader(0.5, 0.08, 0.5, TIEF)); });
  }
  // Zwei Leuchtröhren im vorderen Feld.
  for (const x of [m - 3.2, m + 3.2]) k.bei(lage(x, Y - 0.34, (O.z0 - b + (G.z0 + O.z0) / 2) / 2), () => { k.bei(lage(0, 0.14, 0), () => k.quader(3, 0.2, 0.4, TIEF)); k.quader(2.8, 0.14, 0.16, { farbe: '#fff8dc', linie: 1, licht: [0.8, 1] }); });
}

/** Eine Klappe, vom Scharnier aus gebaut: `s` = 1 reicht nach Osten. Unten und oben gestreift; das Zeichen darauf, eine fliegende Untertasse im Kreis, teilt sich in der Mitte. */
function klappe(k: Bastler, s: -1 | 1): void {
  const rippen = [0.24, 0.52, 0.8].map((a) => a * W);
  k.bei(anDecke((s * W) / 2, -DICK / 2, 0), () => k.platte(kasten(W - 0.03, L - 0.06), DICK, FELD, LACK, STAHL));
  for (const [i, x] of rippen.entries()) if (i !== 1) k.bei(anDecke(s * x, -DICK / 2 - 0.08, -(L - 1) / 2), () => k.brett(0.2, L - 1, 0.16, STAHL));
  // Hier greifen die Zylinder an.
  for (const z of [O.z0 + 0.9 - ZM, O.z1 - 0.9 - ZM]) k.bei(lage(s * KOLBEN.kopf[0], KOLBEN.kopf[1] - 0.12, z), () => k.quader(0.5, 0.24, 0.46, FELD));
  for (const unten of [true, false]) {
    const seite = (x: number, z: number, dreh: number, hoch: number): Matrix4 => (unten ? anDecke(x, -DICK / 2 - hoch, z, dreh) : amBoden(x, DICK / 2 + hoch, z).multiply(lage(0, 0, 0, 0, 0, dreh)));
    // Von oben gesehen läuft die Zeichenebene andersherum nach Süden, die Streifen liegen in beiden Fällen innen an der Kante.
    k.bei(seite(s * (W - 0.02), 0, s * R, 0.004), () => warnstreifen(k, L - 0.1, 0.6));
    const halb = (r: number, flach: number, n = 14): P2[] => { const p = Array.from({ length: n + 1 }, (_, i): P2 => { const w = R + (i / n) * Math.PI; return [Math.cos(w) * r, Math.sin(w) * r * flach]; }); return s > 0 ? p : p.map(([x, y]): P2 => [-x, y]).reverse(); };
    k.bei(seite(s * (W - 0.66), 0, 0, 0.004), () => {
      const ring = halb(2.7, 1), innen = [...halb(2.35, 1)].reverse();
      k.blatt([...ring, ...innen], { farbe: FARBE.creme, muster: 'stift' });
      k.bei(lage(0, unten ? 0.1 : -0.1, 0.004), () => { k.blatt(halb(1.75, 0.3), { farbe: GELB, muster: 'stift', linie: 1.2 }); k.bei(lage(0, unten ? -0.32 : 0.32, 0.004), () => k.blatt(halb(0.8, 0.8, 10), { farbe: '#7df0d2', muster: 'stift', linie: 1.2 })); });
    });
  }
}

/** Zwei Lichtstreifen, die einander gegenüberliegen; gedreht wird das Ganze. Einmal flach und einmal hochkant: So sieht man sie von oben und von der Seite. */
function lichtkegel(k: Bastler, weit: number): void {
  for (const s of [-1, 1]) for (const m of [lage(s * weit * 0.5, 0, 0, 0, -R), lage(s * weit * 0.5, 0, 0)]) k.bei(m, () => k.fleck(FLECK.schein, weit * 0.62, weit * 0.2, ORANGE, 0.75, 1));
  k.bei(lage(0, 0, 0, 0, -R), () => k.fleck(FLECK.schein, weit * 0.4, weit * 0.4, '#ffc46b', 0.5, 0.8));
}

/** Das Pult mit dem Knopf: für einen Menschen ein Tisch, für das Alien ein Klingelknopf. */
function pult(h: Haus): void {
  const { k, fest, oben } = h.garage, { x, z, b, t, h: hoch } = DACHPULT, kabel = papp('#3b3444', 0.8);
  k.an(fest, () => k.bei(lage(x, 0, z), () => k.stueck(() => {
    k.quader(b, 0.08, t, TIEF);
    k.bei(lage(0, 0.08, 0), () => k.quader(b - 0.12, hoch - 0.2, t - 0.12, LACK));
    k.bei(lage(0, hoch - 0.12, 0), () => k.quader(b, 0.12, t, STAHL));
    k.bei(lage(0, hoch - 0.115, -t / 2 - 0.004, Math.PI), () => warnstreifen(k, b, 0.11));
    // Der Kragen um den Knopf.
    k.bei(lage(0, hoch, 0), () => k.drehkoerper([[0.42, 0], [0.42, 0.05], [0.35, 0.07], [0.35, 0]], 18, papp(GELB, 1.2)));
    // Vorn, zum Zimmer hin: zwei Klappen, die aufgehen, und ein Pfeil nach oben.
    k.bei(lage(0, 0.44, -t / 2 + 0.056, Math.PI), () => {
      k.blatt(kasten(0.6, 0.5), { farbe: FARBE.creme, muster: 'stift', linie: 1.1 });
      for (const s of [-1, 1]) { const p: P2[] = [[s * 0.24, -0.16], [s * 0.18, -0.16], [s * 0.13, 0.14], [s * 0.19, 0.15]]; k.blatt(s > 0 ? [...p].reverse() : p, { farbe: '#e0452f', muster: 'stift', linie: 0.8 }, [], 0.004); }
      k.zug([[0, -0.16], [0, 0.14]], FARBE.tinte, 3.4, 0.005); k.zug([[-0.08, 0.05], [0, 0.15], [0.08, 0.05]], FARBE.tinte, 3.4, 0.005);
    });
    // Ein Kabel läuft an die Wand.
    k.schlauch([[-0.3, 0.3, t / 2 - 0.02], [-0.3, 0.42, 0.62], [-0.3, 1.6, 0.64]], 0.05, 5, kabel);
    // Und hinten am Pult der Mast mit dem Drehlicht.
    k.bei(lage(0.32, hoch, 0.3), () => { k.drehkoerper([[0.045, 0], [0.045, 0.7], [0, 0.7]], 7, STAHL); k.bei(lage(0, 0.7, 0), () => k.drehkoerper([[0.13, 0], [0.13, 0.2], [0.08, 0.29], [0, 0.31]], 12, { farbe: ORANGE, muster: 'stift', linie: 1.2, licht: [0.3, 0.7] })); });
  })));
  // Und an ihr hinauf bis unters Dach; für das Alien ist sie abgeschnitten, und das Kabel mit ihr. Sonst stünde es ihm allein im Bild. Hinter der gesprühten Spinne (steinspinne.ts)
  // verschwindet es in der Wand: Mitten durch das Bild soll keines hängen.
  k.an(oben, () => k.bei(lage(x, 0, z), () => k.stueck(() => {
    k.schlauch([[-0.3, 1.6, 0.64], [-0.3, 5.5, 0.64], [-0.3, 5.72, 0.7], [-0.3, 5.76, 0.98]], 0.05, 5, kabel);
    k.schlauch([[-0.3, 12.16, 0.98], [-0.3, 12.2, 0.7], [-0.3, 12.42, 0.64], [-0.3, 13.2, 0.64]], 0.05, 5, kabel);
  })));
}

/** Deckung für das Alien: die Klappen selbst, ihre Kanten und der Rahmen. Durch die Klappen muss man eine Hand und einen Menschen sehen. */
const HAUCH = { klappe: 0.09, kante: 0.5, rahmen: 0.34 } as const;
/** Rahmen und Klappen als ein einziges Netz, für das Alien. Die Ecken der Klappen werden neu gerechnet, wenn sie sich bewegen. */
class Dachglas {
  readonly netz: Mesh;
  readonly stoff = new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true });
  private readonly form = new BufferGeometry();
  private readonly beweglich: { nr: number; s: -1 | 1; u: number; z: number }[] = [];
  private winkel = NaN;
  constructor() {
    const ort: number[] = [], farbe: number[] = [], index: number[] = [], c = new Color();
    const viereck = (x0: number, x1: number, z0: number, z1: number, a: number, s?: -1 | 1): void => {
      const n = ort.length / 3;
      for (const [x, z] of [[x0, z1], [x1, z1], [x1, z0], [x0, z0]] as const) { if (s) this.beweglich.push({ nr: ort.length / 3, s, u: x, z }); ort.push(x, Y, z); farbe.push(c.r, c.g, c.b, a); }
      index.push(n, n + 1, n + 2, n, n + 2, n + 3);
    };
    const r = 0.26;
    c.set('#5d5470');
    viereck(O.x0 - r, O.x1 + r, O.z0 - r, O.z0, HAUCH.rahmen); viereck(O.x0 - r, O.x1 + r, O.z1, O.z1 + r, HAUCH.rahmen);
    viereck(O.x0 - r, O.x0, O.z0, O.z1, HAUCH.rahmen); viereck(O.x1, O.x1 + r, O.z0, O.z1, HAUCH.rahmen);
    // Je Klappe die Fläche und am freien Rand Streifen, gelb und dunkel im Wechsel; `u` zählt vom Scharnier aus.
    for (const s of [-1, 1] as const) {
      c.set('#8c81b3'); viereck(0, W, O.z0, O.z1, HAUCH.klappe, s);
      const n = 13;
      for (let i = 0; i < n; i++) { c.set(i % 2 ? '#3b3444' : GELB); viereck(W - 0.3, W - 0.02, O.z0 + (L * i) / n, O.z0 + (L * (i + 1)) / n, HAUCH.kante, s); }
    }
    this.form.setAttribute('position', new Float32BufferAttribute(ort, 3));
    this.form.setAttribute('color', new Float32BufferAttribute(farbe, 4));
    this.form.setIndex(index);
    this.form.boundingSphere = new Sphere(new Vector3(RAUMSCHIFF.x, Y + 2, ZM), 12);
    this.netz = new Mesh(this.form, this.stoff);
    this.netz.name = 'dachglas';
    this.netz.raycast = () => {};
    this.netz.visible = false;
  }
  stelle(w: number): void {
    if (w === this.winkel) return;
    this.winkel = w;
    const p = this.form.getAttribute('position');
    for (const { nr, s, u, z } of this.beweglich) p.setXYZ(nr, (s > 0 ? O.x0 : O.x1) + s * u * Math.cos(w), Y + u * Math.sin(w), z);
    p.needsUpdate = true;
  }
  entsorgen(): void { this.form.dispose(); this.stoff.dispose(); }
}
