/**
 * Der Weg nach oben in der Garage: der Käfig mit der Hakenkanone, der Ring an der Decke und das Seil daran, das Brett mit dem Papierflugzeug, in der anderen Ecke das Steigrohr
 * mit seinem Brett. Dazu das Rolltor (rolltor.ts) und die Pflöcke, an denen draußen das Grundstück aufhört. Alle Maße stehen im Kern (fliegerplatz.ts), was gerade ist, in
 * Sicht.flieger; hier wird nur hingestellt.
 *
 * Das Alien schaut von oben: Der Käfig ist für es so niedrig wie andere hohe Möbel, und von den Brettern unter dem Dach sieht es nur den Rand, sonst läge der Boden darunter
 * verdeckt.
 */
import { Matrix4, type Bone } from 'three';

import { FLIEGERWEG } from '@brauweg/schuhkarton-kern/jagd/arena';
import {
  BRETTER_MASS as BRETTER, DECKENRING_MASS as DECKENRING, FLUGBRETT_MASS as FLUGBRETT, FLUGGRENZE, FLUGZEUGPLATZ_MASS as FLUGZEUGPLATZ, KAEFIG_MASS as KAEFIG, KANONENPLATZ_MASS as KANONENPLATZ, SEILENDE, STEIGROHR_MASS as STEIGROHR, zielstelle,
} from '@brauweg/schuhkarton-kern/jagd/fliegerplatz';
import { flugzeugDa } from '@brauweg/schuhkarton-kern/jagd/fliegerlage';
import { GARAGE_MASS as GARAGE, ortImPlan } from '@brauweg/schuhkarton-kern/jagd/garagenplan';
import type { DurchgangSicht, Fliegerstand, Punkt } from '@brauweg/schuhkarton-kern/jagd/typen';
import { BRETT } from '@brauweg/schuhkarton-kern/jagd/werte';
import { WILDGARTEN } from '@brauweg/schuhkarton-kern/jagd/wildgarten';

import { amBoden, FARBE, FLECK, klemme, lage, mische, type Anstrich, type Bastler, type P2, type Saeule } from '../../modelle/stil-haus';
import { HAKENFLUG } from '../klang/fliegerklaenge';
import { AUSGANGFARBEN, HOLZ, kreis, MOEBELSCHNITT, ROHRFARBE, type Haus } from './formen';
import { warnstreifen } from './garagentuer';
import { baueHaken, baueRohr, HAKENSITZ } from './hakenkanone';
import { bauePapierflieger, FALZ } from './papierflieger';
import { Rolltor } from './rolltor';
import { fluchtmann } from './schilder';
import { istWeg, Schlossreihe } from './schloesser';

const R = Math.PI / 2, LILA = AUSGANGFARBEN[4], papp = (farbe: string, linie = 1.3): Anstrich => ({ farbe, muster: 'stift', linie });
const STAHL = papp('#8b95a1', 1.5), GRAU = papp('#a9b3bd', 1.3), DUNKEL = papp('#4b4458', 1.2), GELB = papp('#e9bb3c', 1.5), DIELE: Anstrich = { ...HOLZ, farbe: '#c08d57', gross: 1.4, linie: 1.6 };
/** So viele Schlösser können es sein: eines mehr als an jedem anderen Ausgang. */
const RIEGEL = 5;
/** Die Vorderseite des Käfigs und die Achse, um die sich die Kanone dreht. */
const VORN = KAEFIG.x + KAEFIG.b / 2, SEITE = KAEFIG.t / 2, ACHSE = { x: 37.35, y: 1.7, z: KAEFIG.z } as const;
/** So ruht sie hinter Gittern; danach schaut sie zur Decke. */
const RUHT = 1.02;
/** Bogenmaß und Sekunden, bis die beiden Türflügel offen stehen; so lange schüttelt sie der Rückstoß. */
const TUER = { auf: 2.6, dauer: 0.7 } as const, RUECKSTOSS = 0.5;
/** Bis ein neues Papierflugzeug aufgefaltet ist. */
const FALTET = 0.6;
/** So weit kippt ein Brett (Bogenmaß), und so schnell hin und wieder zurück (Sekunden). */
const KIPP = { weit: 0.62, hin: 0.28, zurueck: 0.6 } as const;
/** Das Seil hängt am Ring, der Ring am Träger. */
const RINGHOEHE = DECKENRING.y - 0.34;

const RUND = STEIGROHR.radius, OEFFNUNG = 0.86;

export class Fliegerecke {
  private readonly tor: Rolltor;
  private readonly kaefig: Bone;
  private readonly fluegel: readonly [Bone, Bone];
  private readonly kanone: Bone;
  private readonly geladen: Bone;
  private readonly schloesser: Schlossreihe;
  private readonly seil: Bone;
  /** Der Haken im Ring; er sitzt sofort, während das Seil erst herunterfällt. */
  private readonly seilhaken: Bone;
  private readonly flugzeug: Bone;
  private readonly bretter: readonly { bone: Bone; geist: Bone }[];
  private readonly rohr: Bone;
  private stand: Fliegerstand | null = null;
  private zeit = 0;
  private kreuz: (Punkt & { gummi?: boolean }) | null = null;
  private offen = 0;
  private zielOffen = 0;
  private stoss = Infinity;
  private ruck = Infinity;
  private fliegt = Infinity;
  private haengt = false;
  private uhr = 0;
  private tief = 0;
  private erstes = true;
  private war = '';

  constructor(h: Haus, private readonly sanft = false) {
    const { k, fest, oben, boden } = h.garage, g = (name: string): Bone => k.gelenk(name);
    this.tor = new Rolltor(h);
    this.kaefig = g('kaefig'); this.fluegel = [g('kaefigtuer-0'), g('kaefigtuer-1')]; this.kanone = g('hakenkanone'); this.geladen = g('haken-geladen');
    this.seil = g('kletterseil'); this.seilhaken = g('seilhaken'); this.flugzeug = g('papierflieger'); this.rohr = g('steigrohr');
    k.an(this.kaefig, () => baueKaefig(k));
    for (const [i, b] of this.fluegel.entries()) k.an(b, () => baueFluegel(k, i === 0 ? 1 : -1));
    k.an(this.kanone, () => baueRohr(k));
    k.an(this.geladen, () => baueHaken(k));
    this.schloesser = new Schlossreihe(k, 'kaefig', lage(VORN + 0.24, 1.55, KAEFIG.z, R), RIEGEL, 0.46, 1.25);
    k.an(oben, () => baueDecke(k));
    k.an(this.seil, () => baueSeil(k));
    k.an(this.seilhaken, () => k.bei(lage(0, -0.5, 0, 0, -R), () => baueHaken(k)));
    k.an(this.flugzeug, () => bauePapierflieger(k));
    this.bretter = BRETTER.map((b, i) => {
      const bone = g(`luftbrett-${b.name}`), geist = g(`luftbrett-geist-${b.name}`);
      k.an(bone, () => k.stueck(() => baueBrett(k, i)));
      k.an(geist, () => k.bei(amBoden(b.x, b.y, b.z), () => {
        const rand = (e: number): P2[] => [[-b.b / 2 + e, -b.t / 2 + e], [b.b / 2 - e, -b.t / 2 + e], [b.b / 2 - e, b.t / 2 - e], [-b.b / 2 + e, b.t / 2 - e]];
        k.blatt(rand(0), { ...DIELE, muster: 'stift' }, [rand(0.2)]);
        for (let j = 1; j < 4; j++) k.zug([[-b.b / 2, b.t * (j / 4 - 0.5)], [b.b / 2, b.t * (j / 4 - 0.5)]], '#a86f43', 3);
      }));
      return { bone, geist };
    });
    k.an(fest, () => baueRohrfuss(k));
    k.an(this.rohr, () => baueSteigrohr(k));
    k.an(boden, () => {
      // Der Ring in der Farbe des Ausgangs; am Käfig ist er gerade abgeschnitten.
      k.bei(amBoden(KANONENPLATZ.x, 0.036, KANONENPLATZ.z), () => { const ring = (r: number, ab: number): P2[] => kreis(r, 24).map(([a, b]): P2 => [Math.max(a, VORN + ab - KANONENPLATZ.x), b]); k.blatt(ring(1.5, 0.04), { farbe: LILA, muster: 'stift', linie: 1.6, licht: [0.3, 0.5] }, [ring(1.14, 0.3)]); });
      // Unter dem Ring an der Decke: Hier hängt später das Seil.
      k.bei(amBoden(DECKENRING.x, 0.03, DECKENRING.z), () => { for (const r of [0.78, 0.5]) k.zug(kreis(r, 18), LILA, r > 0.6 ? 5 : 3, 0.004, true); });
      k.bei(amBoden(STEIGROHR.unten.x, 0.034, STEIGROHR.unten.z - 0.55), () => { k.fleck(FLECK.schein, 0.9, 0.9, ROHRFARBE, 0.25, 0.5); k.zug([[-0.24, -0.02], [0, -0.24], [0.24, -0.02]], FARBE.creme, 5, 0.006); });
    });
    pfloecke(h);
    this.stelle();
  }

  *bereiche(): Generator<readonly [Bone, Saeule]> {
    yield* this.tor.bereiche();
    const ecke: Saeule = { x: 38.5, z: KAEFIG.z, weit: 4.6, oben: 6 };
    for (const b of [this.kaefig, ...this.fluegel, this.kanone, this.geladen, ...this.schloesser.gelenke]) yield [b, ecke];
    for (const b of [this.seil, this.seilhaken]) yield [b, { x: DECKENRING.x, z: DECKENRING.z, weit: 1.6, oben: 13.5 }];
    yield [this.flugzeug, { x: FLUGZEUGPLATZ.x, z: FLUGZEUGPLATZ.z, weit: 3.4, oben: 13 }];
    for (const [i, { bone, geist }] of this.bretter.entries()) for (const b of [bone, geist]) yield [b, { x: BRETTER[i]!.x, z: BRETTER[i]!.z, weit: 4.4, oben: 13.5 }];
    yield [this.rohr, { x: STEIGROHR.x, z: STEIGROHR.z, weit: 1.2, oben: 13.5 }];
  }
  *verborgen(tief: number): Generator<Bone> {
    yield* this.tor.verborgen(tief);
    for (const b of this.schloesser.gelenke) if (istWeg(b)) yield b;
    if (!this.haengt) { yield this.seil; yield this.seilhaken; }
    if (istWeg(this.geladen)) yield this.geladen;
    if (istWeg(this.flugzeug)) yield this.flugzeug;
    for (const { bone, geist } of this.bretter) yield tief > 0.3 ? bone : geist;
  }
  neu(): void { this.erstes = true; this.schloesser.neu(); this.stoss = this.fliegt = this.ruck = Infinity; }

  setze(alle: readonly DurchgangSicht[]): void {
    const d = alle.find((e) => e.nr === FLIEGERWEG.nr);
    if (!d) return;
    this.schloesser.setze(d.riegel, d.zustand === 'offen' ? d.riegel : d.auf, d.fortschritt);
    this.zielOffen = d.zustand === 'offen' ? 1 : 0;
    if (this.erstes) this.offen = this.zielOffen;
  }
  /** `kreuz`: wohin man selbst gerade zielt, an der Decke gemessen vom Ring, mit `gummi` am verstopften Loch. */
  setzeStand(stand: Fliegerstand, zeit: number, kreuz: (Punkt & { gummi?: boolean }) | null): void {
    this.stand = stand; this.zeit = zeit; this.kreuz = kreuz;
    this.tor.setze(stand.loch !== null && zeit >= stand.loch, stand.gummi !== null && zeit >= stand.gummi);
    this.erstes = false;
  }
  /** Eben hat sie geschossen: Sie stößt zurück, und der Haken ist unterwegs. */
  schiesst(): void { this.stoss = this.fliegt = 0; }
  /** Eben ist einer am Seil abgerutscht: Es peitscht. */
  ruckt(): void { this.ruck = 0; }
  /** Ist das Loch im Rolltor da? */
  get loch(): boolean { return this.tor.offen; }
  /** Wo der Haken losfliegt. */
  get muendung(): Matrix4 { return this.geladen0.clone(); }
  private readonly geladen0 = new Matrix4();

  /** Liefert, ob etwas dazukam oder wegfiel. */
  aktualisieren(dt: number, tief: number): boolean {
    this.uhr += dt; this.stoss += dt; this.ruck += dt; this.fliegt += dt; this.tief = tief;
    this.offen = klemme(this.offen + Math.sign(this.zielOffen - this.offen) * dt / TUER.dauer);
    const tor = this.tor.aktualisieren(tief), schloss = this.schloesser.aktualisieren(dt);
    this.stelle();
    const jetzt = `${this.haengt} ${istWeg(this.geladen)} ${istWeg(this.flugzeug)} ${tief > 0.3}`, neu = jetzt !== this.war;
    this.war = jetzt;
    return neu || tor || schloss;
  }

  private stelle(): void {
    const s = this.stand, flach = mische(1, MOEBELSCHNITT / KAEFIG.hoehe, this.tief), hoehe = new Matrix4().makeScale(1, flach, 1), ruhig = this.sanft ? 0 : 1;
    this.kaefig.matrix.copy(hoehe);
    const u = this.offen, w = TUER.auf * (u < 1 ? u * u * (3 - 2 * u) : 1);
    for (const [i, b] of this.fluegel.entries()) b.matrix.copy(hoehe).multiply(lage(VORN + 0.04, 0, KAEFIG.z + (i ? SEITE : -SEITE), i ? -w : w));

    // Offen folgt das Rohr dem Fadenkreuz; hinter Gittern ruht es.
    const auf = ortImPlan(zielstelle(this.kreuz ?? { x: 0, z: 0 }, this.kreuz?.gummi === true)), zx = auf.x - ACHSE.x, zz = auf.z - ACHSE.z, zy = auf.y - ACHSE.y;
    const steil = mische(RUHT, Math.atan2(zy, Math.hypot(zx, zz)), u), gier = Math.atan2(zx, zz), t = this.stoss, r = t < RUECKSTOSS ? Math.exp(-t * 9) * (1 - t / RUECKSTOSS) : 0, wackelt = r > 0 ? 0.05 * r * Math.sin(t * 60) * ruhig : 0;
    this.kanone.matrix.copy(lage(ACHSE.x, ACHSE.y * flach + (1 - flach) * 0.2, ACHSE.z, gier, -steil - wackelt)).multiply(lage(0, 0, -0.55 * r)).multiply(new Matrix4().makeScale(flach, flach, flach));
    this.geladen0.copy(this.kanone.matrix).multiply(lage(0, 0, HAKENSITZ));
    // Nach einem Fehlschuss spannt sie einen neuen ein, nach einem Treffer hängt er oben.
    const laedt = klemme((this.fliegt - 0.9) / 0.4);
    if ((s?.seil ?? null) !== null || laedt <= 0) this.geladen.matrix.makeScale(0, 0, 0); else this.geladen.matrix.copy(this.geladen0).multiply(lage(0, 0, -0.9 * (1 - laedt)));

    const seit = s?.seil === null || s === null ? -1 : this.zeit - s.seil;
    this.haengt = seit >= HAKENFLUG;
    // Es schwingt aus und hängt danach fast still.
    const schwung = ruhig * (0.05 * Math.exp(-Math.max(0, seit - HAKENFLUG) * 1.2) * Math.sin(this.uhr * 3.1) + (this.ruck < 3 ? 0.045 * Math.exp(-this.ruck * 2.2) * Math.sin(this.ruck * 15) : 0) + 0.006 * Math.sin(this.uhr * 1.3)), faellt = klemme((seit - HAKENFLUG) / 0.35);
    this.seilhaken.matrix.copy(lage(DECKENRING.x, RINGHOEHE, DECKENRING.z, 0, schwung, schwung * 0.7));
    this.seil.matrix.copy(this.seilhaken.matrix).multiply(new Matrix4().makeScale(1, Math.max(0.02, faellt * faellt), 1));

    for (const [i, { bone, geist }] of this.bretter.entries()) { bone.matrix.copy(brettlage(i, s, this.zeit, this.sanft)); geist.matrix.copy(bone.matrix); }
    const da = s === null || flugzeugDa(s, this.zeit), neu = s === null || s.flugzeug === 0 ? 1 : klemme((this.zeit - s.flugzeug) / FALTET), gross = neu * (1 + 0.5 * Math.sin(neu * Math.PI) * (1 - neu));
    if (!da || gross <= 0) this.flugzeug.matrix.makeScale(0, 0, 0);
    else this.flugzeug.matrix.copy(this.bretter[0]!.bone.matrix).multiply(lage(FLUGZEUGPLATZ.x, FLUGZEUGPLATZ.y + FALZ - 0.02, FLUGZEUGPLATZ.z, FLUGZEUGPLATZ.winkel, 0.012 * Math.sin(this.uhr * 1.1) * ruhig, 0.018 * Math.sin(this.uhr * 0.8) * ruhig)).multiply(new Matrix4().makeScale(gross, gross, gross));
  }
}

/** Wie ein Brett gerade hängt: Es knarrt, zittert und kippt um die Kante an der Wand. */
export function brettlage(nr: number, s: Pick<Fliegerstand, 'bretter'> | null, zeit: number, ruhig = false): Matrix4 {
  const b = BRETTER[nr]!, { knarrt, kippt } = s?.bretter[nr] ?? { knarrt: null, kippt: null }, x = b.x - (b.weg.x * b.b) / 2, y = b.y - b.dicke / 2;
  let w = 0;
  if (kippt !== null) { const t = zeit - kippt, hin = klemme(t / KIPP.hin), her = klemme((t - BRETT.schief) / KIPP.zurueck); w = KIPP.weit * (hin * hin + 0.12 * Math.sin(Math.min(1, t) * 9) * Math.exp(-t * 3) * (ruhig ? 0 : 1)) * (1 - her * her * (3 - 2 * her)); }
  else if (knarrt !== null) { const u = klemme((zeit - knarrt) / BRETT.knarrt); w = 0.05 * u + (ruhig ? 0 : (0.008 + 0.022 * u) * Math.sin(zeit * 21) * (0.5 + 0.5 * Math.sin(zeit * 3.3))); }
  // Nach unten kippt die freie Kante: bei +x um −z, bei −x um +z.
  return lage(x, y, b.z, 0, 0, -b.weg.x * w).multiply(lage(-x, -y, -b.z));
}

// ---------------------------------------------------------------- Käfig und Kanone

function baueKaefig(k: Bastler): void {
  const { x, z, b, t, hoehe: H } = KAEFIG, x0 = x - b / 2, stange = (sx: number, sz: number): void => k.schlauch([[sx, 0.2, sz], [sx, H - 0.2, sz]], 0.045, 5, GRAU);
  k.stueck(() => {
    for (const [px, pz] of [[x0 + 0.1, -SEITE], [x0 + 0.1, SEITE], [VORN - 0.04, -SEITE], [VORN - 0.04, SEITE]] as const) k.bei(lage(px, 0, z + pz), () => k.quader(0.2, H, 0.2, STAHL));
    for (const y of [0.04, H - 0.2]) {
      for (const s of [-1, 1]) k.bei(lage(x, y, z + s * SEITE), () => k.quader(b, 0.18, 0.18, STAHL));
      k.bei(lage(x0 + 0.1, y, z), () => k.quader(0.18, 0.18, t, STAHL));
    }
    for (const s of [-1, 1]) for (let i = 1; i < 5; i++) stange(x0 + (b * i) / 5, z + s * SEITE);
    // Der Sockel mit Warnstreifen; davor steht man.
    k.bei(lage(VORN + 0.085, 0.02, z, R), () => warnstreifen(k, t, 0.26));
    k.bei(lage(VORN - 0.02, H - 0.22, z), () => k.quader(0.2, 0.24, t + 0.26, GELB));
  });
  // Kein `stueck`: Als Schild weicht es jedem, der dahinter steht (freihalten.ts).
  fluchtmann(k, VORN + 0.02, H + 0.1, z, R, 1.55, LILA);
  // Das Gestell der Kanone, eine Trommel Seil und ein Schemel mit Ersatzhaken.
  k.stueck(() => {
    k.bei(lage(ACHSE.x, 0, ACHSE.z), () => {
      k.drehkoerper([[0.95, 0], [1.0, 0.08], [0.94, 0.26], [0.5, 0.4], [0.34, 0.62], [0.34, 0.8]], 18, DUNKEL);
      for (const s of [-1, 1]) { k.bei(lage(0, 0.62, s * 0.74), () => k.quader(0.5, 1.36, 0.14, papp('#756a9c', 1.6))); k.bei(lage(0, 1.7, s * 0.83, s > 0 ? 0 : Math.PI), () => k.blatt(kreis(0.24, 14), GELB, [], 0.01)); }
      k.bei(lage(0, 0.56, 0), () => k.quader(0.6, 0.14, 1.5, papp('#756a9c', 1.6)));
    });
    k.bei(lage(VORN - 0.6, 0.42, KAEFIG.z - 1.0, 0, R), () => { k.bei(lage(0, -0.24, 0), () => k.drehkoerper([[0.42, 0], [0.42, 0.06], [0.24, 0.08], [0.24, 0.4], [0.42, 0.42], [0.42, 0.48]], 14, GELB)); for (let i = 0; i < 4; i++) k.bei(lage(0, -0.13 + i * 0.08, 0), () => k.drehkoerper([[0.3, 0], [0.36, 0.04], [0.3, 0.08]], 14, papp('#d8b98a', 1))); });
  });
}
/** Ein Flügel der Gittertür, um seine Angel gebaut: `s` = 1 wächst nach +z. */
function baueFluegel(k: Bastler, s: -1 | 1): void {
  const b = SEITE - 0.03, H = KAEFIG.hoehe - 0.3;
  k.stueck(() => {
    for (const y of [0.3, H / 2 + 0.1, H - 0.06]) k.bei(lage(0, y, (s * b) / 2), () => k.quader(0.1, 0.14, b, papp('#756a9c', 1.5)));
    for (const z of [0.07, b - 0.05]) k.bei(lage(0, 0.3, s * z), () => k.quader(0.12, H - 0.22, 0.12, papp('#756a9c', 1.5)));
    for (let i = 1; i < 4; i++) k.schlauch([[0, 0.36, (s * b * i) / 4], [0, H, (s * b * i) / 4]], 0.045, 5, GRAU);
  });
}

// ---------------------------------------------------------------- Unter der Decke

/** Ein Träger quer unter dem Dach; daran der eiserne Ring in seiner Zielscheibe, und zwei Seile halten das Brett. */
function baueDecke(k: Bastler): void {
  const { x, y, z } = DECKENRING;
  k.stueck(() => {
    k.bei(lage((GARAGE.x0 + x + 1.4) / 2, y + 0.16, z), () => k.quader(x + 1.4 - GARAGE.x0, 0.42, 0.5, STAHL));
    // Von unten sieht man eine Scheibe wie auf dem Jahrmarkt.
    k.bei(lage(x, y + 0.13, z, 0, R), () => { for (const [i, r] of [1.15, 0.88, 0.6, 0.32].entries()) k.blatt(kreis(r, 24), { farbe: i % 2 ? FARBE.creme : '#d9483b', muster: 'stift', linie: 1.5, licht: [0.3, 0.45] }, [], i * 0.012); });
    k.bei(lage(x, y + 0.14, z), () => k.drehkoerper([[1.16, 0], [1.22, 0.04], [1.16, 0.08]], 24, GELB));
    k.bei(lage(x, RINGHOEHE + 0.2, z), () => k.schlauch([...kreis(0.24, 14), [0.24, 0] as P2].map(([a, b]) => [a, b, 0] as const), 0.06, 7, papp('#5f5873', 1.4)));
  });
  const { x: bx, b, z: bz, t, y: by } = FLUGBRETT;
  // Das eine hängt hinten an der Wand: Vorn hätte es vor der Kamera, wer am Seil daneben oben ankommt.
  for (const [sx, sz] of [[bx - 0.75, bz - t / 2 + 0.3], [bx + b / 2 - 0.16, bz + t / 2 - 0.3]] as const) k.bei(lage(sx, 0, sz), () => { k.schlauch([[0, by - 0.1, 0], [0, 13.3, 0]], 0.05, 5, papp('#d8b98a', 1)); k.bei(lage(0, by + 0.06, 0), () => k.kugel(0.11, 6, papp('#d8b98a', 1))); });
}
function baueSeil(k: Bastler): void {
  const lang = RINGHOEHE - SEILENDE, seil = papp('#d8b98a', 1.3);
  k.stueck(() => {
    k.schlauch(Array.from({ length: 9 }, (_, i) => [0, -(lang * i) / 8, 0] as const), 0.075, 7, seil);
    for (let y = 1.1; y < lang; y += 1.05) k.bei(lage(0, -y, 0), () => k.kugel(0.15, 8, papp('#c9a26a', 1.3), 0.13));
    k.bei(lage(0, -lang, 0), () => { k.kugel(0.17, 8, papp('#c9a26a', 1.3), 0.15); for (const w of [0, 2, 4]) k.schlauch([[0, -0.1, 0], [Math.cos(w) * 0.1, -0.26, Math.sin(w) * 0.1]], 0.03, 4, seil); });
  });
}
function baueBrett(k: Bastler, nr: number): void {
  const b = BRETTER[nr]!, wand = b.x - (b.weg.x * b.b) / 2, n = nr ? 3 : 5, breit = b.t / n;
  for (let i = 0; i < n; i++) k.bei(lage(b.x + (i % 2 ? 0.04 : -0.02) * -b.weg.x, b.y - b.dicke + 0.02, b.z - b.t / 2 + (i + 0.5) * breit), () => k.quader(b.b - 0.06, b.dicke - 0.02, breit - 0.05, { ...DIELE, farbe: ['#c08d57', '#b27f4b', '#c99a66'][i % 3]!, quer: true }));
  for (const s of [-1, 1]) {
    const z = b.z + s * (b.t / 2 - 0.55);
    k.bei(lage(b.x, b.y - b.dicke - 0.14, z), () => k.quader(b.b - 0.1, 0.16, 0.2, { ...HOLZ, farbe: '#8d6a3f', linie: 1.3 }));
    // Eine Strebe zur Wand hinunter.
    k.schlauch([[wand, b.y - 1.7, z], [wand + b.weg.x * b.b * 0.62, b.y - b.dicke - 0.06, z]], 0.09, 5, STAHL);
  }
  if (nr) { k.bei(lage(b.x - b.b / 2 + 0.03, b.y - 0.26, b.z, -R), () => warnstreifen(k, b.t, 0.24)); return; }
  k.bei(lage(b.x + b.b / 2 - 0.03, b.y - 0.26, b.z, R), () => warnstreifen(k, b.t, 0.24));
  // Zwei Klötze halten das Flugzeug, und auf dem Brett steht, wohin es geht.
  for (const s of [-1, 1]) for (const x of [-0.85, 0.35]) k.bei(lage(FLUGZEUGPLATZ.x + x, b.y, FLUGZEUGPLATZ.z + s * 0.28), () => k.quader(0.3, 0.26, 0.2, papp('#d98f3f', 1.3)));
  k.bei(amBoden(b.x + 1.1, b.y + 0.006, FLUGZEUGPLATZ.z), () => { for (const x of [-0.1, 0.24]) k.zug([[x, -0.4], [x + 0.32, 0], [x, 0.4]], LILA, 7); });
}

// ---------------------------------------------------------------- Das Steigrohr

/** Ein Stück Mantel um das Rohr; `offen`: Vorn (−z) fehlt so viel (Bogenmaß zu jeder Seite). */
export function mantel(k: Bastler, y0: number, y1: number, offen: number, a: Anstrich, dick = 0.08): void {
  const n = offen > 0 ? 14 : 18, w = (i: number): number => -R + offen + ((2 * Math.PI - 2 * offen) * i) / n;
  if (offen <= 0) { k.drehkoerper([[RUND, y0], [RUND + dick, y0], [RUND + dick, y1], [RUND, y1]], 18, a, 0.5); return; }
  k.haut(Array.from({ length: n + 1 }, (_, i) => ([[RUND - 0.02, y0], [RUND + dick, y0], [RUND + dick, y1], [RUND - 0.02, y1]] as const).map(([r, y]) => [Math.cos(w(i)) * r, y, Math.sin(w(i)) * r] as const)), a, 0.5);
}
const TUERKIS = papp(ROHRFARBE, 1.5), TUERKISHELL = papp('#5cc9ba', 1.3);
/** Unten der Fuß mit der Öffnung: Den braucht auch das Alien ganz. */
function baueRohrfuss(k: Bastler): void {
  k.bei(lage(STEIGROHR.x, 0, STEIGROHR.z), () => k.stueck(() => {
    mantel(k, 0, 1.5, OEFFNUNG, TUERKIS);
    mantel(k, 1.5, 1.86, 0, TUERKISHELL, 0.14);
    oeffnung(k, 0.03, 1.5);
    k.bei(lage(0, 1.68, -RUND - 0.15, Math.PI), () => { k.zug([[-0.16, -0.06], [0, 0.1], [0.16, -0.06]], FARBE.creme, 6); });
  }));
}
/** Der Rahmen um eine Öffnung und das Dunkel dahinter. */
export function oeffnung(k: Bastler, y0: number, y1: number): void {
  const b = Math.sin(OEFFNUNG) * (RUND + 0.04), vor = Math.cos(OEFFNUNG) * (RUND + 0.04);
  for (const s of [-1, 1]) k.bei(lage(s * b, y0, -vor), () => k.quader(0.13, y1 - y0 + 0.02, 0.16, GELB));
  k.bei(lage(0, y0, -vor), () => k.quader(2 * b, 0.06, 0.2, GELB));
  // Eine Rückwand, damit man nicht in etwas Hohles schaut.
  k.haut(Array.from({ length: 9 }, (_, i) => { const w = -0.3 + ((Math.PI + 0.6) * i) / 8; return ([[RUND - 0.1, y0], [RUND - 0.05, y0], [RUND - 0.05, y1], [RUND - 0.1, y1]] as const).map(([r, y]) => [Math.cos(w) * r, y, Math.sin(w) * r] as const); }), papp('#24584f', 0));
}
/** Darüber ist es aus Glas: Man sieht, wer darin klettert. Oben kommt man vor einer Haube heraus. */
function baueSteigrohr(k: Bastler): void {
  const auf = STEIGROHR.oben.y, ringe = [3.55, 5.25, 6.95, 8.65];
  k.bei(lage(STEIGROHR.x, 0, STEIGROHR.z), () => {
    k.stueck(() => { for (const y of ringe) mantel(k, y, y + 0.16, 0, TUERKIS, 0.1); mantel(k, auf - 0.32, auf - 0.02, 0, TUERKISHELL, 0.12); for (const w of [0.4, 1.57, 2.74]) k.schlauch([[Math.cos(w) * (RUND + 0.03), 1.8, Math.sin(w) * (RUND + 0.03)], [Math.cos(w) * (RUND + 0.03), auf - 0.2, Math.sin(w) * (RUND + 0.03)]], 0.05, 5, TUERKIS); });
    // Sprossen an der Rückseite.
    for (let y = 0.5; y < auf; y += 0.55) k.schlauch([[-0.3, y, 0.5], [0.3, y, 0.5]], 0.035, 5, GRAU);
    const stuecke = [1.86, ...ringe, auf - 0.32];
    for (let i = 0; i + 1 < stuecke.length; i++) {
      const u = stuecke[i]! + (i ? 0.16 : 0), h = stuecke[i + 1]! - u;
      for (let j = 0; j < 8; j++) { const w = (j / 8) * 2 * Math.PI; k.bei(lage(Math.cos(w) * RUND, u + h / 2, Math.sin(w) * RUND, R - w), () => k.fleck(FLECK.kasten, 0.27, h / 2, '#bfeee6', 0.2, 0.14)); }
      k.linie([-0.4, u + 0.12, -RUND * 0.8], [-0.4, u + h * 0.62, -RUND * 0.8], 4, '#ffffff');
      k.linie([-0.27, u + 0.3, -RUND * 0.92], [-0.27, u + h * 0.42, -RUND * 0.92], 3, '#ffffff');
    }
    k.stueck(() => {
      // Der helle Ring darunter endet unter dem Brett, nicht auf seiner Höhe: Sonst flackerten beide.
      mantel(k, auf - 0.02, auf + 1.5, OEFFNUNG, TUERKIS);
      oeffnung(k, auf + 0.03, auf + 1.5);
      k.drehkoerper([[RUND + 0.14, auf + 1.46], [RUND + 0.16, auf + 1.6], [RUND * 0.8, auf + 1.86], [RUND * 0.3, auf + 1.99], [0, auf + 2.0]], 18, TUERKISHELL, 0.4);
    });
  });
}

// ---------------------------------------------------------------- Draußen

/** Wo neben und hinter der Garage kein Zaun steht, zeigen kleine Pflöcke mit Wimpeln, wie weit das Grundstück reicht. */
function pfloecke({ garten: { k, fest } }: Haus): void {
  const { x0, z1, hinten } = FLUGGRENZE, stellen: (readonly [number, number])[] = [];
  for (let z = hinten.z0 + 1; z < z1; z += 7.8) stellen.push([hinten.x1, z]);
  for (let x = x0; x <= hinten.x1; x += 7) stellen.push([x, z1]);
  // Der Wildgarten hat seine Hecke.
  const frei = ([x, z]: readonly [number, number]): boolean => x < WILDGARTEN.x0 - 2 || x > WILDGARTEN.x1 + 2 || z > WILDGARTEN.z1 + 2;
  k.an(fest, () => { for (const [i, [x, z]] of stellen.entries()) if (frei([x, z])) k.bei(lage(x, 0, z, i * 2.1, 0, (i % 3 - 1) * 0.06), () => k.stueck(() => {
    k.quader(0.14, 1.5, 0.14, { ...HOLZ, linie: 1.2 });
    for (const s of [0, Math.PI]) k.bei(lage(0, 1.2, 0, s), () => k.blatt(s ? [[-0.7, 0], [-0.05, -0.2], [-0.05, 0.2]] : [[0.05, -0.2], [0.7, 0], [0.05, 0.2]], { farbe: i % 2 ? LILA : FARBE.senf, muster: 'stoff', linie: 1.2 }));
  })); });
}
