/**
 * Der große Farbeimer in der Garage: das zweite Rohr, das über der Öffnung neben der Alientreppe aus der Wand kommt und auf ein Brett führt, der Eimer darauf, die Seilwinde,
 * die nach dem Wurf den nächsten hinaufzieht, und unten die Farbe. Maße und Bahnen stehen im Kern (eimerplatz.ts), was gerade ist, in Sicht.eimer; hier wird nur hingestellt.
 *
 * Das Rohr steht frei vor der Wand und stützt sich mit einem Flansch darauf, das Brett ruht auf zwei Streben: Die Mauer dahinter braucht dafür kein Loch.
 * Das Alien schaut von oben. Vom Brett sieht es nur den Rand, sonst läge die Öffnung am Boden darunter verdeckt; der Eimer steht auch für es ganz da.
 */
import { type Bone, Color, DynamicDrawUsage, Group, InstancedMesh, Matrix4, Mesh, MeshToonMaterial, PlaneGeometry, ShaderMaterial, SphereGeometry, Vector2, Vector4 } from 'three';

import { EIMER_MASS as EIMER, EIMERBRETT_MASS as EIMERBRETT, EIMERFARBEN, EIMERKNALL_MASS as EIMERKNALL, EIMERROHR_MASS as EIMERROHR, KIPPPLATZ_MASS as KIPPPLATZ, KLECKS_MASS as KLECKS, WINDE_MASS as WINDE, eimerlageMass, klecksBei } from '@brauweg/schuhkarton-kern/jagd/eimerplatz';
import { GARAGE_MASS as GARAGE } from '@brauweg/schuhkarton-kern/jagd/garagenplan';
import type { EimerStand } from '@brauweg/schuhkarton-kern/jagd/typen';
import { FARBEIMER } from '@brauweg/schuhkarton-kern/jagd/werte';

import { amBoden, FARBE, FLECK, klemme, lage, wuerfel, type Anstrich, type Bastler, type P2, type Saeule } from '../../modelle/stil-haus';
import { EIMERFARBE, eimerton } from './eimerfarben';
import { mantel, oeffnung } from './fliegerecke';
import { HOLZ, kreis, ROHRFARBE, type Haus } from './formen';
import { GARAGENSTAND } from './garagenlage';
import { istWeg } from './schloesser';

const R = Math.PI / 2, papp = (farbe: string, linie = 1.3): Anstrich => ({ farbe, muster: 'stift', linie });
/** So tief sitzen die Platten von Winde und Streben in der Wand: Lägen sie nur auf, teilten sie sich mit ihr eine Ebene. */
const SITZT = 0.05;
const TUERKIS = papp(ROHRFARBE, 1.5), HELL = papp('#5cc9ba', 1.3), STAHL = papp('#8b95a1', 1.5), GRAU = papp('#a9b3bd', 1.3), DUNKEL = papp('#4b4458', 1.2), GELB = papp('#e9bb3c', 1.5), BLECH = papp('#dcd8cf', 1.7);
const DIELE: Anstrich = { ...HOLZ, farbe: '#c08d57', gross: 1.4, linie: 1.6, quer: true };
const { b: BB, t: BT, dicke: DICKE, y: AUF } = EIMERBRETT, RUND = EIMERROHR.radius, H = EIMER.h;
/** Bis hier ist das Rohr unten aus Blech, darüber aus Glas. */
const GLAS = 2.2;
/** Der Henkel: so weit seine Lager vom Boden des Eimers weg sind, und so hoch steht er darüber, wenn er am Haken hängt. */
const LAGER = H - 0.2, BUEGEL = 0.78;
/** Ruht der Henkel, liegt er vorn über dem Rand. */
const RUHT = 1.72;
/** Wo der Pinsel landet, wenn der Eimer aufschlägt, und wie lange er dorthin fliegt. */
const PINSEL = { x: EIMERKNALL.x + 1.15, z: EIMERKNALL.z + 1.9, dreh: 2.3, fliegt: 0.7 } as const;
const WEG = new Matrix4().makeScale(0, 0, 0);

export class Farbeimermodell {
  readonly gruppe = new Group();
  private readonly rohr: Bone;
  private readonly brett: Bone;
  private readonly geist: Bone;
  private readonly winde: Bone;
  private readonly eimer: Bone;
  private readonly henkel: Bone;
  private readonly pinsel: Bone;
  private readonly katze: Bone;
  private readonly seil: Bone;
  private readonly haken: Bone;
  /** Je Farbe: was außen daran klebt, und was innen steht. */
  private readonly anstrich: readonly Bone[];
  private readonly fuellung: readonly Bone[];
  private readonly klecks: Klecks;
  private stand: EimerStand = { lage: 'steht', seit: null, mal: 0 };
  private zeit = 0;
  private war = '';

  constructor(h: Haus, fein: boolean) {
    const { k, oben } = h.garage, g = (name: string): Bone => k.gelenk(name), zahl = Array.from({ length: EIMERFARBEN }, (_, i) => i);
    this.rohr = g('farbrohr'); this.brett = g('eimerbrett'); this.geist = g('eimerbrett-geist'); this.winde = g('seilwinde'); this.eimer = g('farbeimer'); this.henkel = g('eimerhenkel'); this.pinsel = g('eimerpinsel');
    this.katze = g('windenkatze'); this.seil = g('windenseil'); this.haken = g('windenhaken');
    this.anstrich = zahl.map((i) => g(`eimerfarbe-${i}`)); this.fuellung = zahl.map((i) => g(`eimerfuellung-${i}`));
    k.an(this.rohr, () => baueRohr(k));
    k.an(this.brett, () => baueBrett(k));
    k.an(this.geist, () => k.bei(amBoden(EIMERBRETT.x, AUF, EIMERBRETT.z), () => {
      const rand = (e: number): P2[] => [[-BB / 2 + e, -BT / 2 + e], [BB / 2 - e, -BT / 2 + e], [BB / 2 - e, BT / 2 - e], [-BB / 2 + e, BT / 2 - e]];
      k.blatt(rand(0), { ...DIELE, muster: 'stift' }, [rand(0.18)]);
      k.zug([[-BB / 2, 0], [BB / 2, 0]], '#a86f43', 3);
    }));
    k.an(this.winde, () => baueWinde(k));
    k.an(this.eimer, () => baueEimer(k));
    k.an(this.henkel, () => k.stueck(() => k.schlauch(Array.from({ length: 13 }, (_, i) => { const w = (i / 12) * Math.PI; return [Math.cos(w) * (EIMER.rand + 0.05), Math.sin(w) * BUEGEL, 0] as const; }), 0.045, 6, DUNKEL)));
    k.an(this.pinsel, () => bauePinsel(k));
    k.an(this.katze, () => k.stueck(() => { k.bei(lage(0, -0.34, 0), () => k.quader(0.42, 0.3, 0.5, GELB)); for (const s of [-1, 1]) k.bei(lage(s * 0.2, -0.02, 0.12, 0, 0, R), () => k.drehkoerper([[0, -0.03], [0.1, -0.03], [0.1, 0.03], [0, 0.03]], 10, STAHL)); }));
    k.an(this.seil, () => k.schlauch([[0, 0, 0], [0, -1, 0]], 0.035, 5, papp('#5f5873', 1)));
    k.an(this.haken, () => k.stueck(() => { k.kugel(0.12, 8, GELB, 0.1); k.schlauch([[0, -0.08, 0], [0, -0.2, 0], [0.12, -0.3, 0], [0.1, -0.44, 0], [-0.04, -0.47, 0], [-0.13, -0.38, 0]], 0.04, 6, STAHL); }));
    for (const [i, b] of this.anstrich.entries()) k.an(b, () => baueAnstrich(k, i));
    for (const [i, b] of this.fuellung.entries()) k.an(b, () => k.bei(amBoden(0, 0, 0), () => { k.blatt(kreis(EIMER.rand - 0.06, 20), { farbe: EIMERFARBE[i]!, muster: 'stift', linie: 1.1, licht: [0.12, 0.3] }); k.zug([[-0.34, 0.2], [-0.1, 0.36], [0.16, 0.33]], '#ffffff', 6, 0.01); }));
    // Was von früheren Eimern an der Wand hängen blieb; für das Alien klappt es mit den Bildern weg.
    k.an(oben, () => k.bei(lage(EIMER.x + 0.25, AUF + 1.15, GARAGE.z0 + 0.03), () => k.stueck(() => spritzer(k))));
    this.klecks = new Klecks(fein);
    this.gruppe.add(...this.klecks.netze);
    this.gruppe.applyMatrix4(GARAGENSTAND);
    this.stelle();
  }

  *bereiche(): Generator<readonly [Bone, Saeule]> {
    const hier: Saeule = { x: 52.4, z: 49.6, weit: 4.2, oben: WINDE.y + 1 };
    for (const b of [this.rohr, this.brett, this.geist, this.winde, this.eimer, this.henkel, this.pinsel, this.katze, this.seil, this.haken, ...this.anstrich, ...this.fuellung]) yield [b, hier];
  }
  *verborgen(tief: number): Generator<Bone> {
    yield tief > 0.3 ? this.brett : this.geist;
    if (tief > 0.3) { yield this.winde; yield this.katze; }
    for (const b of [...this.anstrich, ...this.fuellung]) if (istWeg(b)) yield b;
  }
  neu(): void { this.stand = { lage: 'steht', seit: null, mal: 0 }; }
  setze(stand: EimerStand, zeit: number): void { this.stand = stand; this.zeit = zeit; }

  /** Liefert, ob etwas dazukam oder wegfiel. */
  aktualisieren(tief: number): boolean {
    this.stelle();
    const jetzt = `${[...this.anstrich, ...this.fuellung].map((b) => (istWeg(b) ? 0 : 1)).join('')} ${tief > 0.3}`, neu = jetzt !== this.war;
    this.war = jetzt;
    return neu;
  }

  private stelle(): void {
    const { stand, zeit } = this, e = eimerlageMass(stand, zeit), seit = stand.seit === null || stand.lage === 'steht' ? Infinity : zeit - stand.seit, amHaken = e.phase === 'winde';
    const da = lage(e.mitte.x, e.mitte.y, e.mitte.z, 0, e.neigung).multiply(lage(0, -H / 2, 0));
    this.eimer.matrix.copy(da);
    // Der Henkel liegt vorn auf dem Rand; nimmt ihn der Haken, stellt er sich auf, und im Fall schlackert er.
    const richtet = amHaken ? klemme((zeit - stand.seit! - (FARBEIMER.pause - FARBEIMER.winde.richtet - FARBEIMER.winde.hebt - FARBEIMER.winde.rollt - FARBEIMER.winde.setzt)) / 0.5) : 0, setzt = seit === Infinity ? 1 : klemme((seit - FARBEIMER.pause + 0.5) / 0.5);
    const winkel = amHaken ? RUHT * (1 - richtet) + RUHT * setzt : e.phase === 'faellt' ? RUHT - 1.9 * e.neigung * 0.5 : RUHT;
    this.henkel.matrix.copy(da).multiply(lage(0, LAGER, 0, 0, winkel));
    for (let i = 0; i < EIMERFARBEN; i++) {
      const dran = i === e.farbe - 1;
      this.anstrich[i]!.matrix.copy(dran ? da : WEG);
      // Leer schaut man auf den blanken Boden. Der nächste ist schon voll, wenn er oben ankommt.
      this.fuellung[i]!.matrix.copy(dran && e.voll > 0.02 && e.phase !== 'liegt' ? da.clone().multiply(lage(0, 0.1 + (H - 0.32) * e.voll, 0)) : WEG);
    }
    this.pinsel.matrix.copy(this.pinselort(da, seit, e.phase));
    const { y, z } = e.haken;
    this.katze.matrix.copy(lage(WINDE.x, WINDE.y, z));
    this.haken.matrix.copy(lage(WINDE.x, y + 0.42, z));
    this.seil.matrix.copy(lage(WINDE.x, WINDE.y - 0.3, z)).multiply(new Matrix4().makeScale(1, Math.max(0.05, WINDE.y - 0.3 - y - 0.5), 1));
    this.klecks.stelle(stand, zeit);
  }
  /** Er steckt im Eimer, fliegt beim Aufprall heraus, liegt in der Farbe und steckt im nächsten wieder darin. */
  private pinselort(da: Matrix4, seit: number, phase: string): Matrix4 {
    const drin = da.clone().multiply(lage(0.2, 0.42, -0.14, 0.5, -0.24, -0.3));
    if (phase !== 'liegt') return drin;
    const t = klemme((seit - KNALL) / PINSEL.fliegt), liegt = lage(PINSEL.x, 0.13, PINSEL.z, PINSEL.dreh, R);
    if (t >= 1) return liegt;
    return lage(EIMERKNALL.x + (PINSEL.x - EIMERKNALL.x) * t, 0.6 + (0.13 - 0.6) * t + 6.4 * t * (1 - t), EIMERKNALL.z + (PINSEL.z - EIMERKNALL.z) * t, PINSEL.dreh * t, R + (1 - t) * 9.4);
  }
  entsorgen(): void { this.klecks.entsorgen(); }
}
const KNALL = FARBEIMER.hin + FARBEIMER.kippt + FARBEIMER.faellt;

// ---------------------------------------------------------------- Rohr und Brett

function baueRohr(k: Bastler): void {
  const { x, z, knick, hoehe } = EIMERROHR, haube = hoehe - 0.42;
  // Aus der Wand heraus, mit einem Flansch voller Schrauben: So hoch, dass man unter dem Rohr hindurch in die Öffnung am Boden läuft.
  k.bei(lage(x, knick + 0.55, GARAGE.z0, 0, R), () => k.stueck(() => {
    k.drehkoerper([[0.5, 0.02], [0.84, 0.02], [0.86, 0.06], [0.84, 0.16], [0.64, 0.18], [0.64, z - GARAGE.z0 - 0.22]], 18, TUERKIS, 0.4);
    for (let i = 0; i < 8; i++) { const w = ((i + 0.5) / 8) * 2 * Math.PI; k.bei(lage(Math.cos(w) * 0.74, 0.17, Math.sin(w) * 0.74), () => k.drehkoerper([[0.05, 0], [0.05, 0.04], [0, 0.045]], 6, papp(FARBE.creme, 1))); }
  }));
  k.bei(lage(x, 0, z), () => {
    k.stueck(() => {
      // Unten eine geschlossene Schale, damit niemand herausfällt.
      k.drehkoerper([[0, EIMERROHR.unten - 0.06], [0.34, EIMERROHR.unten - 0.03], [0.6, EIMERROHR.unten + 0.1], [RUND + 0.1, EIMERROHR.unten + 0.3], [RUND + 0.1, GLAS], [RUND, GLAS], [RUND, EIMERROHR.unten + 0.3], [0, EIMERROHR.unten + 0.05]], 18, TUERKIS, 0.4);
      mantel(k, GLAS - 0.02, GLAS + 0.16, 0, HELL, 0.14);
      mantel(k, 3.22, 3.36, 0, TUERKIS, 0.1);
      mantel(k, AUF - DICKE - 0.22, AUF - DICKE - 0.03, 0, HELL, 0.14);
    });
    for (let y = GLAS + 0.2; y < AUF - DICKE - 0.2; y += 0.5) k.schlauch([[-0.32, y, -0.48], [0.32, y, -0.48]], 0.035, 5, GRAU);
    const stuecke = [[GLAS + 0.16, 3.22], [3.36, AUF - DICKE - 0.22]] as const;
    for (const [u, o] of stuecke) {
      const h = o - u;
      for (let j = 0; j < 8; j++) { const w = (j / 8) * 2 * Math.PI; k.bei(lage(Math.cos(w) * RUND, u + h / 2, Math.sin(w) * RUND, R - w), () => k.fleck(FLECK.kasten, 0.27, h / 2, '#bfeee6', 0.2, 0.14)); }
      k.linie([-0.42, u + 0.1, RUND * 0.8], [-0.42, u + h * 0.7, RUND * 0.8], 4, '#ffffff');
      k.linie([-0.29, u + 0.24, RUND * 0.92], [-0.29, u + h * 0.5, RUND * 0.92], 3, '#ffffff');
    }
    // Die Haube auf dem Brett öffnet sich zum Eimer hin.
    k.bei(lage(0, 0, 0, -R), () => k.stueck(() => {
      mantel(k, AUF + 0.012, haube, 0.86, TUERKIS);
      oeffnung(k, AUF + 0.03, haube);
      k.drehkoerper([[RUND + 0.14, haube - 0.04], [RUND + 0.16, haube + 0.08], [RUND * 0.8, haube + 0.3], [RUND * 0.3, hoehe - 0.01], [0, hoehe]], 18, HELL, 0.4);
    }));
  });
}
function baueBrett(k: Bastler): void {
  const { x, z } = EIMERBRETT, unten = AUF - DICKE, n = 5, tief = BT / n;
  for (let i = 0; i < n; i++) k.bei(lage(x + (i % 2 ? 0.035 : -0.025), unten + 0.02, z - BT / 2 + (i + 0.5) * tief), () => k.quader(BB - 0.07, DICKE - 0.02, tief - 0.05, { ...DIELE, farbe: ['#c08d57', '#b27f4b', '#c99a66'][i % 3]! }));
  for (const px of [x - BB / 2 + 0.24, x + BB / 2 - 0.24]) {
    k.bei(lage(px, unten - 0.15, z), () => k.quader(0.2, 0.17, BT - 0.12, { ...HOLZ, farbe: '#8d6a3f', linie: 1.3 }));
    k.schlauch([[px, unten - 1.75, GARAGE.z0 + 0.05], [px, unten - 0.1, GARAGE.z0 + BT * 0.72]], 0.09, 5, STAHL);
    k.bei(lage(px, unten - 1.78, GARAGE.z0 - SITZT), () => k.platte(kreis(0.2, 10), 0.08 + SITZT, STAHL, STAHL, STAHL));
  }
  // Farbe von früheren Eimern: Ringe auf dem Brett und Nasen an der Kante.
  k.bei(amBoden(EIMER.x, AUF + 0.012, EIMER.z), () => { for (const [i, [dx, dy, r]] of ([[0.05, -0.02, 0.58], [-0.42, 0.18, 0.55]] as const).entries()) k.zug(kreis(r, 20).map(([a, b]): P2 => [a + dx, b + dy]), EIMERFARBE[i * 2 + 1]!, 7, i * 0.006, true); });
  const wurf = wuerfel(29);
  for (let i = 0; i < 11; i++) {
    const farbe = EIMERFARBE[i % EIMERFARBEN]!, px = EIMER.x - 0.72 + i * 0.145, lang = 0.16 + wurf() * 0.4, dick = 0.045 + wurf() * 0.03;
    k.schlauch([[px, AUF - 0.03, EIMERBRETT.vorn + 0.0], [px, AUF - 0.1, EIMERBRETT.vorn + 0.03], [px, AUF - 0.1 - lang, EIMERBRETT.vorn + 0.03]], dick, 6, papp(farbe, 1));
    k.bei(lage(px, AUF - 0.1 - lang, EIMERBRETT.vorn + 0.03), () => k.kugel(dick * 1.5, 7, papp(farbe, 1), dick * 1.8));
  }
  // Ein Pfeil sagt, wohin er gehört.
  k.bei(amBoden(KIPPPLATZ.x, AUF + 0.014, KIPPPLATZ.z - 0.05), () => k.zug([[-0.24, 0.1], [0, -0.14], [0.24, 0.1]], FARBE.creme, 7));
}
/** Ein Träger aus der Wand, daran die Trommel mit der Kurbel. */
function baueWinde(k: Bastler): void {
  const { x, y, z0, z1, b, h } = WINDE, lang = z1 - z0;
  k.stueck(() => {
    for (const oben of [0, h - 0.07]) k.bei(lage(x, y + oben, z0 + lang / 2), () => k.quader(b + 0.1, 0.07, lang, GELB));
    k.bei(lage(x, y + 0.06, z0 + lang / 2), () => k.quader(0.09, h - 0.12, lang - 0.03, GELB));
    k.bei(lage(x, y - 0.12, z1), () => k.quader(b + 0.2, h + 0.24, 0.1, STAHL));
    k.schlauch([[x, y + 1.35, z0 + 0.05], [x, y + h, z0 + lang * 0.62]], 0.075, 5, STAHL);
    k.bei(lage(x, y + 1.38, z0 - SITZT), () => k.platte(kreis(0.2, 10), 0.08 + SITZT, STAHL, STAHL, STAHL));
    k.bei(lage(x, y - 0.1, z0 - SITZT), () => k.platte([[-0.36, -0.3], [0.36, -0.3], [0.36, 0.62], [-0.36, 0.62]], 0.1 + SITZT, STAHL, STAHL, STAHL));
    // Die Trommel sitzt über der Schiene an der Wand.
    k.bei(lage(x, y + h + 0.3, z0 + 0.52, 0, 0, R), () => { k.drehkoerper([[0, -0.36], [0.27, -0.36], [0.27, -0.3], [0.16, -0.28], [0.16, 0.28], [0.27, 0.3], [0.27, 0.36], [0, 0.36]], 14, papp('#d9583f', 1.4)); });
    for (const s of [-1, 1]) k.bei(lage(x + s * 0.3, y + h - 0.02, z0 + 0.52), () => k.quader(0.08, 0.36, 0.2, STAHL));
    k.schlauch([[x + 0.36, y + h + 0.3, z0 + 0.52], [x + 0.5, y + h + 0.3, z0 + 0.52], [x + 0.5, y + h + 0.02, z0 + 0.66], [x + 0.72, y + h + 0.02, z0 + 0.66]], 0.035, 5, DUNKEL);
  });
}

// ---------------------------------------------------------------- Der Eimer

/** Mit dem Boden bei 0 gebaut. Innen ist er hohl: Liegt er da, schaut man hinein. */
function baueEimer(k: Bastler): void {
  const { radius: u, rand: o } = EIMER, bei = (y: number): number => u + ((o - u) * y) / H;
  k.stueck(() => {
    k.drehkoerper([[0, 0.05], [u - 0.05, 0.05], [u - 0.02, 0], [u, 0.02], [bei(0.16), 0.16], [bei(0.16) + 0.035, 0.2], [bei(0.24), 0.24], [bei(H - 0.34), H - 0.34], [bei(H - 0.3) + 0.035, H - 0.3], [bei(H - 0.26), H - 0.26], [o - 0.01, H - 0.06], [o + 0.04, H - 0.05], [o + 0.05, H - 0.01], [o + 0.02, H], [o - 0.05, H - 0.01]], 22, BLECH, 0.5);
    // Innen, von oben nach unten: So zeigen die Flächen nach innen.
    k.drehkoerper([[o - 0.05, H - 0.01], [bei(0.1) - 0.06, 0.12], [0, 0.1]], 22, papp('#b9b4aa', 1), 0.5);
    for (const s of [-1, 1]) k.bei(lage(s * (bei(LAGER) + 0.01), LAGER, 0, s * R), () => k.platte(kreis(0.12, 10), 0.08, STAHL, STAHL, STAHL));
  });
}
/** Was außen an ihm klebt: ein breites Band in seiner Farbe, das Etikett und vom Rand herunter die Nasen. */
function baueAnstrich(k: Bastler, nr: number): void {
  const { radius: u, rand: o } = EIMER, farbe = EIMERFARBE[nr]!, bei = (y: number): number => u + ((o - u) * y) / H + 0.012, a = papp(farbe, 1.3), wurf = wuerfel(41 + nr * 7);
  k.stueck(() => {
    k.drehkoerper([[bei(0.36), 0.36], [bei(0.36) + 0.012, 0.38], [bei(0.92) + 0.012, 0.9], [bei(0.92), 0.92]], 22, a, 0.5);
    // Der Rand ist ringsum voll Farbe.
    k.drehkoerper([[o - 0.07, H - 0.05], [o - 0.05, H + 0.01], [o + 0.02, H + 0.022], [o + 0.075, H - 0.01], [o + 0.075, H - 0.07], [o + 0.02, H - 0.09]], 22, a, 0.4);
    for (let i = 0; i < 12; i++) {
      const w = ((i + wurf() * 0.6) / 12) * 2 * Math.PI, lang = 0.14 + wurf() * 0.44, dick = 0.04 + wurf() * 0.035, ort = (y: number): [number, number, number] => { const r = bei(y) + 0.015; return [Math.cos(w) * r, y, Math.sin(w) * r]; };
      k.schlauch([ort(H - 0.06), ort(H - 0.12), ort(H - 0.12 - lang)], dick, 6, a);
      k.bei(lage(...ort(H - 0.12 - lang)), () => k.kugel(dick * 1.45, 7, a, dick * 1.8));
    }
    // Vorn und hinten ein Etikett mit einem Klecks darauf.
    for (const s of [0, Math.PI]) k.bei(lage(Math.sin(s) * (bei(0.64) + 0.03), 0.64, Math.cos(s) * (bei(0.64) + 0.03), s, -0.07), () => { k.blatt(kreis(0.23, 16), { farbe: FARBE.creme, linie: 1.2 }); k.blatt(kreis(0.13, 14).map(([x, y], i): P2 => [x * (i % 2 ? 1.25 : 0.85), y * (i % 2 ? 1.25 : 0.85)]), { farbe, linie: 0.8 }, [], 0.012); });
  });
}
/** Ein Malerpinsel, Borsten unten, so lang wie der Eimer hoch. */
function bauePinsel(k: Bastler): void {
  k.stueck(() => {
    k.bei(lage(0, 0, 0), () => k.quader(0.3, 0.42, 0.12, papp('#6b4a34', 1.3)));
    k.bei(lage(0, 0.42, 0), () => k.quader(0.34, 0.24, 0.15, STAHL));
    k.schlauch([[0, 0.64, 0], [0, 0.84, 0], [0, 1.18, 0], [0, 1.62, 0]], (t) => 0.1 - 0.04 * Math.sin(Math.min(1, t * 1.6) * Math.PI) + 0.012 * t, 8, papp('#d9583f', 1.4));
    k.bei(lage(0, 1.6, 0), () => k.kugel(0.115, 8, papp('#d9583f', 1.4), 0.09));
  });
}
/** Verlaufene Spritzer an der Wand hinter dem Brett: runde Kleckse, unten läuft es aus ihnen heraus, und daneben sitzen ein paar Punkte. */
function spritzer(k: Bastler): void {
  const wurf = wuerfel(53);
  for (let i = 0; i < 7; i++) {
    const farbe = EIMERFARBE[(i * 3) % EIMERFARBEN]!, x = -0.6 + (i % 3) * 0.5 + wurf() * 0.2, y = -0.75 + Math.floor(i / 3) * 0.75 + wurf() * 0.35, r = 0.1 + wurf() * 0.12, lang = r * (1.4 + wurf() * 2.2), dick = r * 0.2, dreh = wurf() * 6;
    k.bei(lage(x, y, i * 0.004), () => {
      // Ein Umriss für Klecks und Nase: rundum gewellt, unten zieht er sich zur Nase.
      const rund = kreis(1, 26).filter(([a, b]) => b > 0 || Math.abs(a) > 0.24).map(([a, b]): P2 => { const w = Math.atan2(b, a), g = r * (1 + 0.1 * Math.sin(3 * w + dreh) + 0.08 * Math.sin(5 * w - dreh)); return [a * g, b * g]; }), unten = rund.findIndex(([a, b], n) => { const nach = rund[(n + 1) % rund.length]!; return a < 0 && b < 0 && nach[0] > 0; });
      const nase: P2[] = [[-dick, -r - lang * 0.5], [-dick * 1.35, -r - lang], [-dick * 0.8, -r - lang - dick * 1.5], [dick * 0.8, -r - lang - dick * 1.5], [dick * 1.35, -r - lang], [dick, -r - lang * 0.5]];
      k.blatt([...rund.slice(0, unten + 1), ...nase, ...rund.slice(unten + 1)], { farbe, linie: 0.8 });
      for (let j = 0; j < 3; j++) { const w = wurf() * 2 * Math.PI, d = r * (1.45 + wurf() * 0.8), g = r * (0.12 + wurf() * 0.14); k.blatt(kreis(g, 9).map(([a, b]): P2 => [a + Math.cos(w) * d, b + Math.abs(Math.sin(w)) * d]), { farbe, linie: 0.5 }); }
    });
  }
}

// ---------------------------------------------------------------- Die Farbe unten

/** So viele Spritzer landen neben dem großen Klecks, und so viele fallen in ihn zurück. */
const DANEBEN = 20, DRIN = 18, WEITE = 5.4;
interface Tropfen { x: number; z: number; r: number; dauer: number; hoch: number }
/** Wohin jeder Tropfen fliegt: immer dieselben, damit alle dasselbe sehen. Auf die Treppe und unter den Wäschekorb fällt keiner. */
const TROPFEN: readonly Tropfen[] = (() => {
  const z = wuerfel(67), alle: Tropfen[] = [];
  for (let i = 0; alle.length < DANEBEN + DRIN && i < 4000; i++) {
    const daneben = alle.length < DANEBEN, w = z() * 2 * Math.PI, weit = daneben ? 2.4 + z() * 2.1 : 0.7 + z() * 1.2, x = EIMERKNALL.x + Math.sin(w) * weit, zz = EIMERKNALL.z + Math.cos(w) * weit;
    if (zz < GARAGE.z0 + 0.3 || (x > 54.1 && zz < 52.4) || (x > 48.2 && x < 52.6 && zz < 52.3 && daneben)) continue;
    if (daneben && ((x - KLECKS.x) / KLECKS.rx) ** 2 + ((zz - KLECKS.z) / KLECKS.rz) ** 2 < 1.35) continue;
    alle.push({ x, z: zz, r: daneben ? 0.09 + z() * 0.2 * (1 - (weit - 2.4) / 3.4) : 0.1 + z() * 0.08, dauer: 0.4 + weit * 0.11 + z() * 0.14, hoch: 1.2 + z() * 2.2 });
  }
  return alle;
})();

/** Der Klecks ist gemalt statt gebaut: ein einziges Blatt am Boden, das spritzt, eine Weile glänzt und dann fleckig trocknet. Darüber fliegen beim Aufprall die Tropfen. */
class Klecks {
  readonly netze: readonly [Mesh, InstancedMesh];
  private readonly u = { uFarbe: { value: new Color() }, uSeit: { value: 0 }, uFrisch: { value: 1 }, uForm: { value: 0 }, uTropfen: { value: TROPFEN.slice(0, DANEBEN).map((t) => new Vector4(t.x, t.z, t.r, t.dauer)) }, uKnall: { value: new Vector2(EIMERKNALL.x, EIMERKNALL.z) }, uMitte: { value: new Vector2(EIMERKNALL.x, EIMERKNALL.z + 0.4) } };
  private readonly farbe = new Color();

  constructor(fein: boolean) {
    const blatt = new Mesh(new PlaneGeometry(2 * WEITE, 2 * WEITE).rotateX(-R), new ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: this.u,
      vertexShader: 'varying vec2 vOrt; uniform vec2 uMitte;\nvoid main() { vOrt = position.xz + uMitte; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        varying vec2 vOrt; uniform vec3 uFarbe; uniform float uSeit; uniform float uFrisch; uniform float uForm; uniform vec4 uTropfen[${DANEBEN}]; uniform vec2 uKnall;
        float wuerfel(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float korn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(wuerfel(i), wuerfel(i + vec2(1.0, 0.0)), f.x), mix(wuerfel(i + vec2(0.0, 1.0)), wuerfel(i + 1.0), f.x), f.y); }
        void main() {
          // Wie weit es bis zum Rand ist, in Metern; unter 0 liegt Farbe.
          float auf = 1.0 - pow(1.0 - clamp(uSeit / 0.42, 0.0, 1.0), 3.0);
          vec2 q = (vOrt - mix(uKnall, vec2(${KLECKS.x.toFixed(3)}, ${KLECKS.z.toFixed(3)}), auf)) / vec2(${KLECKS.rx.toFixed(3)}, ${KLECKS.rz.toFixed(3)}) / max(auf, 0.05);
          float w = atan(q.x, q.y), r = length(q);
          float rand = 0.97 + 0.055 * sin(w * 3.0 + uForm) + 0.05 * sin(w * 7.0 - uForm * 2.0) + 0.035 * sin(w * 13.0 + uForm * 3.0);
          // Schmale Zungen, wo es am weitesten spritzte.
          rand += 0.13 * pow(max(0.0, sin(w * 5.5 + uForm * 1.7)), 9.0);
          float d = (r - rand) * ${KLECKS.rz.toFixed(3)} * auf;
          for (int i = 0; i < ${DANEBEN}; i++) {
            vec4 t = uTropfen[i];
            vec2 v = vOrt - t.xy, hin = normalize(t.xy - uKnall);
            // In Flugrichtung länger als breit.
            float laengs = dot(v, hin), quer = dot(v, vec2(-hin.y, hin.x)), gross = t.z * smoothstep(t.w - 0.02, t.w + 0.1, uSeit);
            if (gross > 0.01) d = min(d, length(vec2(laengs * 0.68, quer)) - gross);
          }
          float k = fwidth(d) + 1e-4;
          if (d > k) discard;
          vec3 farbe = uFarbe * mix(0.9, 1.04, step(0.5, korn(vOrt * 1.6 + uForm)));
          // Nasser Glanz: helle Bögen kurz vor dem Rand und ein paar Lichter in der Mitte.
          float nass = smoothstep(0.35, 0.75, uFrisch);
          float glanz = step(abs(d + 0.17), 0.035) * step(0.52, korn(vec2(w * 2.3 + uForm, 3.0))) + step(0.8, korn(vOrt * vec2(2.4, 4.2) + 9.0)) * step(d, -0.4);
          farbe = mix(farbe, vec3(1.0), clamp(glanz, 0.0, 1.0) * 0.75 * nass);
          farbe = mix(farbe, uFarbe * 0.62, step(-0.075, d));
          farbe = mix(farbe, vec3(0.026, 0.023, 0.032), step(-max(0.03, 1.6 * k), d));
          // Zuletzt trocknet sie fleckig weg.
          float weg = smoothstep(0.0, 0.22, uFrisch), da = smoothstep(0.0, 0.08, weg * 1.15 - korn(vOrt * 2.2 + uForm) * 0.95) * smoothstep(k, 0.0, d);
          if (da < 0.01) discard;
          gl_FragColor = vec4(farbe * 0.92, da * 0.97);
          #include <colorspace_fragment>
        }`,
    }));
    // Zwei Zentimeter über den Schatten und Scheinen, die in der Garage auf dem Boden liegen: Wer hier steht, steht darin.
    blatt.position.set(EIMERKNALL.x, 0.074, EIMERKNALL.z + 0.4);
    blatt.renderOrder = -2;
    blatt.name = 'farbklecks';
    const tropfen = new InstancedMesh(new SphereGeometry(1, fein ? 10 : 7, fein ? 7 : 5), new MeshToonMaterial(), TROPFEN.length);
    tropfen.instanceMatrix.setUsage(DynamicDrawUsage);
    tropfen.frustumCulled = false;
    tropfen.name = 'farbtropfen';
    (tropfen.material as MeshToonMaterial).userData.bleibtFest = true;
    this.netze = [blatt, tropfen];
    for (const n of this.netze) n.visible = false;
  }
  stelle(stand: EimerStand, zeit: number): void {
    const [blatt, tropfen] = this.netze, da = klecksBei(stand, zeit), seit = da ? zeit - da.seit : Infinity;
    blatt.visible = da !== null;
    tropfen.visible = seit < 1.2;
    if (!da) return;
    this.farbe.set(eimerton(da.farbe));
    this.u.uFarbe.value.copy(this.farbe);
    this.u.uSeit.value = seit; this.u.uFrisch.value = da.frisch; this.u.uForm.value = (stand.mal * 1.7) % 6.28;
    if (!tropfen.visible) return;
    (tropfen.material as MeshToonMaterial).color.copy(this.farbe);
    const m = new Matrix4();
    for (const [i, t] of TROPFEN.entries()) {
      const n = seit / t.dauer;
      if (n >= 1) { tropfen.setMatrixAt(i, WEG); continue; }
      const r = t.r * 1.05, hin = Math.atan2(t.x - EIMERKNALL.x, t.z - EIMERKNALL.z), steigt = Math.atan2(4 * t.hoch * (1 - 2 * n), Math.hypot(t.x - EIMERKNALL.x, t.z - EIMERKNALL.z));
      m.copy(lage(EIMERKNALL.x + (t.x - EIMERKNALL.x) * n, 0.4 * (1 - n) + 4 * t.hoch * n * (1 - n) + 0.06, EIMERKNALL.z + (t.z - EIMERKNALL.z) * n, hin, -steigt)).multiply(new Matrix4().makeScale(r * 0.85, r * 0.85, r * 1.5));
      tropfen.setMatrixAt(i, m);
    }
    tropfen.instanceMatrix.needsUpdate = true;
  }
  entsorgen(): void { for (const n of this.netze) { n.geometry.dispose(); (n.material as ShaderMaterial).dispose(); } this.netze[1].dispose(); }
}
