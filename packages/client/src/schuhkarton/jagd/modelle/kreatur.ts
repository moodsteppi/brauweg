/**
 * Die Kreatur aus dem Terrarium, die Spledermaus: vorn ein runder, flauschiger Kopf mit Fledermausohren, zwei riesigen Augen und zwei Fangzähnchen, hinten ein Spinnenleib mit
 * leuchtenden Tupfen, dazu acht kurze Beine und zwei viel zu kleine Flügel. Dunkel wie die Nacht, aber niemand soll sich vor ihr fürchten: Die Augen sind halb so breit wie der Kopf.
 *
 * Wo sie ist und was sie dort tut, sagt terrarium.ts mit einer `Pose`; hier entsteht daraus die Bewegung: Beine, die so weit ausgreifen, wie sie lief, Ohren, die hinterherhängen, Lider, die
 * blinzeln. Alles hängt an Gelenken eines einzigen Netzes.
 */
import { Matrix4, Quaternion, Vector3, type Bone } from 'three';

import type { Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';
import { RITT } from '@brauweg/schuhkarton-kern/jagd/werte';

import { TIERFARBE } from '../../farben';
import { amBoden, FARBE, FLECK, lage, type Anstrich, type Bastler, type P2 } from '../../modelle/stil-haus';
import { kreis } from './formen';

/**
 * An einer Wand: Sie steht darauf, wie sonst auf dem Boden. `nx`, `nz` zeigen von der Wand weg, `kopf` ist, wohin der Kopf zeigt, in Bogenmaß gegen hinauf, positiv zur Seite (nz, −nx) hin.
 * Rückwärts hinab läuft sie mit negativem Tempo: Kopfüber hinge auch, wer auf ihr sitzt, und niemand sähe mehr, wo oben ist.
 */
export interface Wandstand { nx: number; nz: number; kopf: number }
/** `segelt`: mit weit aufgespannten Flügeln. `duckt`: ganz flach, jemand springt gleich auf. `liegt`: zusammengerollt, sie schläft. `haengt`: kopfüber an ihrem Ast. `fliegt`: mit den Flügeln. `putzt`: Sie sitzt und fährt sich mit den Vorderbeinen übers Gesicht. `zappelt`: in der Hand. */
export type Haltung = 'steht' | 'segelt' | 'duckt' | 'liegt' | 'haengt' | 'fliegt' | 'putzt' | 'zappelt' | 'schwebt';
export interface Pose extends Punkt3 {
  winkel: number;
  haltung: Haltung;
  /** Meter je Sekunde. */
  tempo: number;
  /** Mit aufgerissenen Augen und angelegten Ohren. */
  schreck: boolean;
  film?: Filmhaltung;
  /** Dorthin schaut sie; ohne Ziel sieht sie sich um. */
  schaut: Punkt3 | null;
  /** So hoch liegt, was unter ihr ist; `null`: kein Schatten. */
  boden: number | null;
  wand?: Wandstand | null;
  /** Von oben sind die Wände abgeschnitten: Dort gehört auch an der Wand ihr Schatten auf den Boden, sonst schwebte sie ohne jeden Anhalt. */
  anWand?: boolean;
  /** Jemand sitzt auf ihr: Dafür plustert sie sich auf. */
  traegt?: boolean;
}

/** Ein wenig kleiner als ein Mensch, die Ohren mitgezählt. */
const GROESSE = 0.92;
/** So hoch über den Füßen ist die Mitte des Kopfes. */
const STAND = 0.5;
/** Mit jemandem auf dem Rücken macht sie sich so viel größer. Sonst sähe man unter einem Pinguin nichts von ihr. */
const PLUSTERT = 0.26;
/** So nah an der Wand sind ihre Füße vor der Mitte des Zylinders, mit dem der Kern rechnet, und um so viel rückt sie dort hinauf: Ihr Leib hängt ja nun unter dem Kopf. */
const ANDERWAND = { nah: RITT.radius - 0.02, hinauf: 0.72 } as const;
/** So straff kippt sie an die Wand, um eine Ecke und zurück (je Sekunde). */
const KIPPT = 15;
/** Zum Gleiten spannt sie die Flügel so viel weiter auf. */
const SPANNT = 2.7;
/** Auf ihrem Leib, gleich hinter dem Kopf, in ihrem eigenen Maß. */
const SITZ = { y: 0.27, z: -0.45 } as const;
const FELL = '#4b3760', FELL_HELL = '#6d548a', FELL_TIEF = '#35264a', HAUT = '#e59ab4', FLUG = '#8d5f9e', TUPFEN = TIERFARBE, IRIS = '#ffc93c';
const fell = (farbe: string, linie = 1.6): Anstrich => ({ farbe, muster: 'flausch', linie });
const R = Math.PI / 2;

/** So führt sie der Film (flucht/momo.ts), Bild für Bild und ohne Nachschwingen, denn auf ihr sitzt jemand: Nase nach unten und zur Seite gekippt, beides um ihre Füße, dazu Flügel und Ohren. */
export interface Filmhaltung {
  neigt: number;
  rollt: number;
  /** Flügel: so weit aufgespannt (0 bis 1) und so weit gehoben (Bogenmaß). */
  auf: number;
  schlag: number;
  /** So weit sind die Ohren nach hinten gezogen, 0 bis 1: Daran hält er sich fest. */
  ohren: number;
}

const AUGE = { x: 0.185, y: 0.045, z: 0.265, r: 0.185 } as const;
const OHR: readonly P2[] = [[-0.1, 0], [0.09, 0], [0.17, 0.17], [0.13, 0.36], [0.05, 0.52], [-0.07, 0.37], [-0.14, 0.19]];
const FLUEGEL: readonly P2[] = [[0, -0.05], [0.1, -0.13], [0.2, -0.02], [0.32, -0.12], [0.4, 0.05], [0.56, 0.01], [0.6, 0.3], [0.26, 0.27], [0, 0.06]];
/** Je Seite vier Beine: in diese Richtung (Bogenmaß von vorn aus) steht jedes ab. */
const BEINE = [0.62, 1.22, 1.86, 2.45] as const;
const BEIN: readonly (readonly [number, number, number])[] = [[0, 0, 0], [0.11, 0.13, 0], [0.24, 0.1, 0], [0.32, -0.12, 0], [0.34, -0.36, 0]];

/** Ein Büschel Haare: drei kleine Spitzen nebeneinander, von der Stelle nach oben. */
function bueschel(k: Bastler, a: Anstrich, g = 1): void {
  for (const [x, h, w] of [[-0.05, 0.12, 0.35], [0, 0.17, 0], [0.05, 0.12, -0.35]] as const) k.bei(lage(x * g, -0.02, 0, 0, 0, w), () => k.drehkoerper([[0.045 * g, 0], [0.024 * g, h * 0.55 * g], [0, h * g]], 5, a));
}
function kopf(k: Bastler): void {
  k.kugel(0.42, 16, fell(FELL), 0.385);
  // Ein heller Latz, ein Schopf, und an den Backen steht das Fell ab: So wirkt die Kugel flauschig, auch wenn man nur ihren Umriss sieht.
  k.bei(lage(0, -0.19, 0.2, 0, 0.35), () => k.kugel(0.22, 10, { ...fell(FELL_HELL), linie: 0 }, 0.17));
  k.bei(lage(0, 0.35, 0.06, 0, 0.2), () => bueschel(k, fell(FELL), 1.15));
  for (const s of [-1, 1]) {
    k.bei(lage(s * 0.375, -0.1, 0.06, 0, 0, s * -1.75), () => bueschel(k, fell(FELL)));
    k.bei(lage(s * 0.12, -0.33, 0.24, 0, 0.5, s * 2.8), () => bueschel(k, fell(FELL_HELL, 1.2), 0.8));
    // Noch zwei winzige Augen über jedem großen: Sie ist ja auch eine Spinne.
    for (const [x, y, z, r] of [[0.12, 0.27, 0.265, 0.036], [0.235, 0.245, 0.215, 0.028]] as const) k.bei(lage(s * x, y, z), () => { k.kugel(r, 8, { farbe: '#17111f', linie: 0.8 }); k.bei(lage(r * 0.3, r * 0.4, r * 0.86), () => k.blatt(kreis(r * 0.3, 6), { farbe: FARBE.weiss, linie: 0, licht: [0.6, 0.9] })); });
    k.bei(lage(s * 0.3, -0.135, 0.245, s * 0.8, 0.2), () => k.fleck(FLECK.rund, 0.075, 0.05, '#ff8fae', 0.75, 0.75));
  }
  // Ein kleines Lächeln, aus dem zwei Zähnchen schauen.
  k.bei(lage(0, -0.135, 0.408, 0, 0.32), () => {
    for (const s of [-1, 1]) k.bogen(s * 0.032, 0.02, 0.034, FARBE.tinte, 2.2, Math.PI * 1.05, Math.PI * 1.95, 7);
    for (const s of [-1, 1]) k.bei(lage(s * 0.036, -0.016, 0.006), () => k.platte([[-0.017, 0], [0, -0.05], [0.017, 0]], 0.014, { farbe: FARBE.weiss, linie: 0.9 }, { farbe: FARBE.weiss }, { farbe: FARBE.weiss, linie: 0 }));
  });
  k.bei(lage(0, -0.07, 0.418), () => k.kugel(0.026, 7, { farbe: HAUT, linie: 0.8 }, 0.02));
}
function leib(k: Bastler): void {
  k.kugel(0.33, 14, fell(FELL_TIEF), 0.29);
  k.bei(lage(0, 0.02, -0.33, Math.PI, 0.2), () => bueschel(k, fell(FELL_TIEF), 0.8));
  // Tupfen, die im Dunkeln leuchten wie die Pilze in ihrem Terrarium.
  for (const [x, z, r] of [[0, 0.06, 0.05], [-0.11, -0.03, 0.036], [0.11, -0.03, 0.036], [0, -0.14, 0.042], [-0.14, -0.16, 0.026], [0.14, -0.16, 0.026]] as const) {
    const y = 0.29 * Math.sqrt(Math.max(0, 1 - (x * x + z * z) / (0.33 * 0.33)));
    k.bei(lage(x, y - r * 0.35, z), () => k.kugel(r, 8, { farbe: TUPFEN, linie: 0.8, licht: [0.35, 1] }, r * 0.7));
  }
}
/** Ein Auge ohne Lid und Iris, die bewegen sich für sich. */
const augapfel = (k: Bastler): void => k.kugel(AUGE.r, 24, { farbe: '#fffaf0', linie: 1.7, licht: [0.15, 0.35] });
/** Um den Mittelpunkt des Auges gebaut: Dreht sie sich, wandert die Iris über die Kugel. */
function iris(k: Bastler): void {
  const vorn = (r: number, hoehe: number): P2[] => [[r, 0], [r * 0.86, hoehe * 0.7], [0, hoehe]];
  k.bei(lage(0, 0, AUGE.r * 0.66, 0, R), () => k.drehkoerper(vorn(0.15, 0.052), 24, { farbe: IRIS, linie: 1.1, licht: [0.3, 0.9] }));
  k.bei(lage(0, 0, AUGE.r * 0.9, 0, R), () => k.drehkoerper(vorn(0.118, 0.03), 20, { farbe: '#120c1a', linie: 0 }));
  for (const [x, y, r] of [[0.04, 0.046, 0.05], [-0.046, -0.042, 0.025]] as const) k.bei(lage(x, y, AUGE.r * 0.9 + 0.032), () => k.blatt(kreis(r, 14), { farbe: FARBE.weiss, linie: 0, licht: [0.8, 1] }));
}
/** Eine halbe Schale über dem Auge, mit der Öffnung nach hinten. Zurückgedreht verschwindet sie im Kopf. */
const lid = (k: Bastler): void => { const r = AUGE.r + 0.016; k.bei(lage(0, 0, 0, 0, R), () => k.drehkoerper([[r, -0.02], [r * 0.99, 0.03], [r * 0.87, r * 0.5], [r * 0.5, r * 0.87], [0, r]], 14, { farbe: FELL, muster: 'flausch', linie: 1.5 })); };

function ohr(k: Bastler, s: number): void {
  const form = s > 0 ? OHR : OHR.map(([x, y]): P2 => [-x, y]).reverse();
  k.platte(form, 0.05, fell(FELL, 1.7), fell(FELL, 1.7), { ...fell(FELL_TIEF), linie: 0 });
  k.blatt(form.map(([x, y]): P2 => [x * 0.6, 0.035 + y * 0.72]), { farbe: HAUT, linie: 0.9 }, [], 0.003);
}
function fluegel(k: Bastler, s: number): void {
  const form = s > 0 ? FLUEGEL : FLUEGEL.map(([x, y]): P2 => [-x, y]).reverse(), haut: Anstrich = { farbe: FLUG, muster: 'stift', linie: 1.5 };
  k.platte(form, 0.018, haut, haut, { farbe: '#6b4679', linie: 0 });
  for (const dreh of [0, Math.PI]) k.bei(lage(0, 0, dreh ? -0.012 : 0.012, dreh), () => { const v = dreh ? -s : s; for (const [x, y] of [[0.2, 0], [0.4, 0.06], [0.59, 0.29]] as const) k.zug([[v * 0.03, 0.01], [v * 0.26 * (x > 0.3 ? 1 : 0.7), x > 0.3 ? 0.25 : 0.14], [v * x, y]], '#5c3b69', 1.8, 0.003); });
}
function bein(k: Bastler): void {
  k.schlauch(BEIN, (t) => 0.052 - 0.016 * t, 7, fell(FELL_TIEF, 1.4));
  // Weiße Söckchen.
  k.bei(lage(0.34, -0.36, 0), () => k.kugel(0.052, 8, { farbe: '#cbb8dd', linie: 1.2 }, 0.045));
}

export interface Kreaturteile {
  stelle(p: Pose | null, dt: number, sofort?: boolean): void;
  readonly gelenke: readonly Bone[];
  /** Hier sitzt, wer auf ihr reitet: hinter ihrem Kopf, +y von ihrem Rücken weg, +z nach vorn. Ohne Maßstab, in jedem Bild neu. */
  readonly sitz: Matrix4;
}

const nahe = (von: number, nach: number, rate: number, dt: number): number => von + (nach - von) * (1 - Math.exp(-rate * dt));
const klemme = (w: number, g: number): number => Math.max(-g, Math.min(g, w));
const kurz = (w: number): number => Math.atan2(Math.sin(w), Math.cos(w));
/** Wie der Zufall, aber für dieselbe Zeit immer dasselbe. */
const wuerfel = (n: number): number => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
/** So viel länger werden die Flügel, wenn sie zu zweit durch den Film fliegt: Mit den kleinen glaubte es ihr niemand. */
const SPANNWEITE = 1.9;
const WEG = new Matrix4().makeScale(0, 0, 0);
/** So weit greift ein Schritt aus (Meter), so weit schwingt ein Bein dabei, und so hoch hebt es ab (Bogenmaß). */
const SCHRITT = { weit: 0.72, schwingt: 0.42, hebt: 0.5 } as const;
/** Alle paar Sekunden blinzelt sie, manchmal doppelt. */
const BLINZELT = { alle: 3.1, dauer: 0.17 } as const;

export function baueKreatur(k: Bastler): Kreaturteile {
  const g = (name: string): Bone => k.gelenk(`kreatur-${name}`), schatten = g('schatten'), rumpf = g('kopf'), hinten = g('leib');
  const seiten = [-1, 1].map((s) => ({ s, auge: g('auge'), iris: g('iris'), lid: g('lid'), ohr: g('ohr'), fluegel: g('fluegel') })), beine = seiten.flatMap(({ s }) => BEINE.map((w, i) => ({ s, w, i, bone: g('bein') })));
  k.an(schatten, () => k.bei(amBoden(0, 0, 0), () => k.fleck(FLECK.rund, 0.52, 0.62, FARBE.tinte, 0.5, 0.5)));
  k.an(rumpf, () => k.stueck(() => kopf(k)));
  k.an(hinten, () => k.stueck(() => leib(k)));
  for (const { s, auge, iris: i, lid: l, ohr: o, fluegel: f } of seiten) { k.an(auge, () => augapfel(k)); k.an(i, () => iris(k)); k.an(l, () => lid(k)); k.an(o, () => ohr(k, s)); k.an(f, () => fluegel(k, s)); }
  for (const { bone } of beine) k.an(bone, () => bein(k));
  const alle = [schatten, rumpf, hinten, ...seiten.flatMap((e) => [e.auge, e.iris, e.lid, e.ohr, e.fluegel]), ...beine.map((b) => b.bone)];

  let uhr = 0, schritt = 0, hoehe = STAND, winkel = 0, kippt = 0, ohren = 0, lider = 1, gross = 1, blickQuer = 0, blickHoch = 0, schwingt = 0, haengt = 0, plustert = 0, spannt = 0, putzt = 0, gekippt = false;
  const ort = new Vector3(), dreh = new Quaternion(), mass = new Vector3(), m = new Matrix4(), leibOrt = new Matrix4(), sitz = new Matrix4();
  /** So liegt sie im Raum: Ihr Rücken zeigt nach `oben`, ihr Kopf nach `vorn`. */
  const richtung = new Quaternion(), soll = new Quaternion(), rechts = new Vector3(), oben = new Vector3(), vorn = new Vector3(), fuss = new Vector3(), eins = new Vector3(1, 1, 1);
  const setze = (b: Bone, l: Matrix4, eltern: Matrix4 = rumpf.matrix): void => { b.matrix.copy(eltern).multiply(l); b.matrixWorldNeedsUpdate = true; };

  return {
    gelenke: alle,
    sitz,
    stelle(p, dt, sofort = false) {
      if (!p) { for (const b of alle) { b.matrix.copy(WEG); b.matrixWorldNeedsUpdate = true; } return; }
      uhr += dt;
      if (sofort) { winkel = p.winkel; plustert = p.traegt ? 1 : 0; spannt = 0; gekippt = false; hoehe = STAND; haengt = p.haltung === 'haengt' ? 1 : 0; }
      const { haltung, wand = null } = p, eilt = Math.abs(p.tempo), laeuft = haltung === 'steht' && eilt > 0.2, liegt = haltung === 'liegt', inDerLuft = haltung === 'segelt' || haltung === 'fliegt' || haltung === 'zappelt' || haltung === 'schwebt';
      winkel += kurz(p.winkel - winkel) * (1 - Math.exp(-11 * dt));
      schritt = (schritt + (p.tempo * dt) / (SCHRITT.weit * (1 + plustert * 0.6)) + 1) % 1;
      plustert = nahe(plustert, p.traegt ? 1 : 0, 9, dt);
      spannt = nahe(spannt, haltung === 'segelt' ? 1 : 0, haltung === 'segelt' ? 13 : 9, dt);
      const leibmass = GROESSE * (1 + PLUSTERT * plustert);
      schwingt = nahe(schwingt, laeuft ? 1 : 0, 10, dt);
      haengt = nahe(haengt, haltung === 'haengt' ? 1 : 0, 7, dt);
      const atmet = Math.sin(uhr * (liegt ? 1.7 : 2.6)), sitzt = (haltung === 'steht' && !laeuft && !wand) || haltung === 'putzt';
      putzt = nahe(putzt, haltung === 'putzt' ? 1 : 0, 7, dt);
      hoehe = nahe(hoehe, haltung === 'duckt' ? 0.3 : liegt ? 0.33 : p.traegt ? 0.45 : sitzt ? 0.41 : p.schreck ? 0.43 : STAND, 9, dt);
      // Beim Laufen wippt sie, bei jedem Tritt einmal; auf der Flucht hoppelt sie fast.
      const wippt = schwingt * Math.abs(Math.sin(schritt * Math.PI * 2)) * (p.schreck ? 0.13 : 0.055), zittert = haltung === 'zappelt' ? 1 : 0;
      kippt = nahe(kippt, p.schreck && laeuft ? 0.16 : liegt ? 0.12 : 0, 8, dt);
      const roll = schwingt * Math.sin(schritt * Math.PI * 2) * 0.05 + zittert * Math.sin(uhr * 19) * 0.3 + Math.PI * haengt, nick = kippt + zittert * Math.sin(uhr * 23.7) * 0.22 + (haltung === 'fliegt' ? -0.2 : 0);
      const zuck = haltung === 'schwebt' ? Math.sin(uhr * 2.3) * 0.12 : 0;
      if (wand) {
        const s = Math.sin(wand.kopf), c = Math.cos(wand.kopf);
        oben.set(wand.nx, 0, wand.nz).normalize();
        vorn.set(oben.z * s, c, -oben.x * s);
      } else { oben.set(0, 1, 0); vorn.set(Math.sin(winkel), 0, Math.cos(winkel)); }
      soll.setFromRotationMatrix(m.makeBasis(rechts.crossVectors(oben, vorn), oben, vorn));
      // Am Boden dreht sie sich wie eh und je; nur vom Boden an die Wand, um Ecken und zurück kippt der ganze Körper.
      if (sofort || (!wand && !gekippt)) richtung.copy(soll); else { richtung.slerp(soll, 1 - Math.exp(-KIPPT * dt)); gekippt = wand !== null || richtung.angleTo(soll) > 0.01; }
      if (sofort) gekippt = wand !== null;
      oben.set(0, 1, 0).applyQuaternion(richtung);
      fuss.set(p.x - oben.x * ANDERWAND.nah, p.y + (1 - Math.max(0, oben.y)) * ANDERWAND.hinauf, p.z - oben.z * ANDERWAND.nah);
      dreh.setFromRotationMatrix(lage(0, 0, 0, zittert * Math.sin(uhr * 11) * 0.35, nick, roll + zuck)).premultiply(richtung);
      // Kopfüber hängt der Kopf so weit unter ihren Füßen, wie er sonst darüber ist.
      ort.copy(fuss).addScaledVector(oben, (hoehe + wippt + atmet * 0.008) * leibmass * (1 - 2 * haengt));
      const { y } = ort;
      rumpf.matrix.compose(ort, dreh, mass.set(1 + atmet * 0.008, 1 - atmet * 0.012, 1).multiplyScalar(leibmass));
      rumpf.matrixWorldNeedsUpdate = true;
      if (p.film) rumpf.matrix.copy(lage(p.x, p.y, p.z, p.winkel, p.film.neigt, p.film.rollt)).multiply(lage(0, STAND * GROESSE, 0)).scale(mass.setScalar(GROESSE));
      leibOrt.copy(lage(0, 0.03 + (liegt ? -0.03 : 0) + schwingt * Math.sin(schritt * Math.PI * 2 + 1.2) * 0.025, -0.5, Math.sin(uhr * 1.9) * 0.04 + schwingt * Math.sin(schritt * Math.PI * 2) * 0.09, atmet * 0.03)).multiply(m.makeScale(1 + atmet * 0.02, 1 + atmet * 0.02, 1));
      setze(hinten, leibOrt);
      sitz.compose(ort.set(0, SITZ.y, SITZ.z).applyMatrix4(rumpf.matrix), dreh, eins);

      // Augen: dorthin, wo etwas ist, sonst alle Weile woandershin.
      let quer = 0, hoch = 0;
      if (p.schaut) {
        const x = p.schaut.x - p.x, z = p.schaut.z - p.z, flach = Math.hypot(x, z);
        quer = klemme(kurz(Math.atan2(x, z) - winkel), 1.2);
        hoch = Math.atan2(p.schaut.y - y, Math.max(0.3, flach));
        // An der Wand ist vorn nicht mehr waagerecht: Dann zählt, wo es von ihrem Kopf aus liegt.
        if (wand) { vorn.set(p.schaut.x, p.schaut.y, p.schaut.z).applyMatrix4(m.copy(rumpf.matrix).invert()); quer = klemme(Math.atan2(vorn.x, vorn.z), 1.2); hoch = Math.atan2(vorn.y, Math.max(0.3, Math.hypot(vorn.x, vorn.z))); }
      } else { const n = Math.floor(uhr / 1.35); quer = (wuerfel(n) - 0.5) * 1.1; hoch = (wuerfel(n + 0.5) - 0.45) * 0.7; }
      if (haengt > 0.5) { quer = -quer; hoch = -hoch; }
      blickQuer = nahe(blickQuer, klemme(quer, 0.52), 13, dt);
      blickHoch = nahe(blickHoch, klemme(hoch, 0.42), 13, dt);
      const n = Math.floor(uhr / BLINZELT.alle), t = uhr - n * BLINZELT.alle - wuerfel(n) * 2, zu = (ab: number): number => { const u = (t - ab) / BLINZELT.dauer; return u > 0 && u < 1 ? Math.sin(u * Math.PI) : 0; };
      const blinzelt = p.schreck || inDerLuft ? 0 : Math.max(zu(0), wuerfel(n + 0.3) > 0.6 ? zu(0.24) : 0);
      lider = nahe(lider, liegt ? 0 : haltung === 'putzt' ? 0.35 : 1, liegt ? 4 : 9, dt);
      const offen = Math.min(lider, 1 - blinzelt);
      gross = nahe(gross, p.schreck || haltung === 'zappelt' ? 1.13 : 1, 14, dt);
      ohren = nahe(ohren, p.traegt ? 0.3 : p.schreck ? 1 : liegt ? 0.75 : laeuft ? 0.25 : 0, 9, dt);
      for (const { s, auge, iris: i, lid: l, ohr: o, fluegel: f } of seiten) {
        setze(auge, lage(s * AUGE.x, AUGE.y, AUGE.z, s * 0.16).multiply(m.makeScale(gross, gross, gross)));
        // Ein klein wenig nach innen: Schauten beide genau geradeaus, sähe es aus, als schiele sie nach außen.
        setze(i, lage(0, 0, 0, blickQuer - s * 0.24, -blickHoch), auge.matrix);
        // Offen liegt das Lid hinten oben im Fell, wo es die Iris nicht mehr streift, ganz zu deckt es sie.
        setze(l, lage(0, 0, 0, 0, -2.55 * offen + 0.1), auge.matrix);
        const zuckt = Math.max(0, Math.sin(uhr * 0.9 + s * 1.3) - 0.93) * 4 * Math.sin(uhr * 40);
        setze(o, lage(s * 0.215, 0.28, -0.02, s * (0.18 + ohren * 0.35), -0.05 - ohren * 0.75 + schwingt * Math.sin(schritt * Math.PI * 4) * 0.08, -s * (0.33 + ohren * 0.42 + zuckt * 0.12)));
        const schlaegt = haltung === 'segelt' ? 0.16 + Math.sin(uhr * 5.2) * 0.16 : haltung === 'fliegt' ? Math.sin(uhr * 34) * 0.95 : haltung === 'zappelt' ? Math.sin(uhr * 27 + s) * 0.7 : p.schreck ? Math.sin(uhr * 21) * 0.35 + 0.2 : Math.sin(uhr * 2.1) * 0.06 - (liegt ? 0.5 : 0.12);
        // Zum Gleiten legt sie sie flach und groß neben sich; sonst stehen sie hinter ihr hoch.
        const auf = 1 + (SPANNT - 1) * spannt;
        setze(f, lage(s * (0.2 + 0.08 * spannt), 0.13 + 0.05 * spannt, -0.25, s * 0.45 * (1 - spannt), 0, s * (schlaegt + 0.12 * (1 - spannt))).multiply(lage(0, 0, 0, 0, -1.35 * spannt)).multiply(m.makeScale(auf, auf, 1)));
      }
      if (p.film) for (const { s, ohr: o, fluegel: f } of seiten) {
        const { auf, schlag, ohren: zurueck } = p.film;
        setze(o, lage(s * 0.215, 0.28, -0.02, s * (0.18 + zurueck * 0.35), -0.05 - zurueck * 0.75, -s * (0.33 + zurueck * 0.42)));
        setze(f, lage(s * 0.2, 0.13, -0.25, s * 0.45, 0, s * (schlag + 0.12)).multiply(m.makeScale(1 + SPANNWEITE * auf, 1 + SPANNWEITE * 0.8 * auf, 1)));
      }
      for (const { s, w, i, bone } of beine) {
        // Je zwei gegenüberliegende Paare treten zugleich auf, wie bei jeder Spinne.
        const u = (schritt + ((i + (s > 0 ? 1 : 0)) % 2) * 0.5) % 1, wippe = Math.sin(u * Math.PI * 2), hebt = Math.max(0, Math.cos(u * Math.PI * 2));
        const strampelt = inDerLuft ? Math.sin(uhr * (haltung === 'zappelt' ? 24 : haltung === 'schwebt' ? 5 : 15) + i * 1.7 + s) * (haltung === 'schwebt' ? 0.18 : 0.4) : 0;
        // Beim Putzen wechseln sich die beiden vorderen ab.
        const wischt = i === 0 ? putzt * Math.max(0, klemme(0.5 + 1.6 * s * Math.sin(uhr * 2.1), 1)) : 0;
        // Sitzt sie tiefer, stehen die Füße weiter außen; eingerollt zieht sie sie an.
        const spreizt = Math.max(0, (STAND - hoehe) * 1.9) + (liegt ? 0.12 : 0) - (haltung === 'segelt' ? 0.1 : 0), auf = schwingt * hebt * SCHRITT.hebt + spreizt + (inDerLuft ? 0.25 + strampelt : 0) + zittert * 0.15 + wischt * (1.25 + 0.22 * Math.sin(uhr * 11));
        const richtung = w - wischt * 0.35 + schwingt * wippe * SCHRITT.schwingt * (w < R ? 1 : 1) + strampelt * 0.5;
        // `w` zählt von vorn nach außen; das Bein selbst zeigt nach +x.
        setze(bone, lage(s * Math.sin(w) * 0.27, -0.13, Math.cos(w) * 0.27 - 0.1, s > 0 ? R - (Math.PI - richtung) + 0 : R + (Math.PI - richtung) - 0, 0, auf));
      }
      if (p.boden === null) { schatten.matrix.copy(WEG); schatten.matrixWorldNeedsUpdate = true; return; }
      const luft = Math.max(0, p.y - p.boden), klein = Math.max(0.4, 1 - luft * 0.2) * GROESSE;
      schatten.matrix.copy(lage(p.x - Math.sin(winkel) * 0.2, p.boden + 0.03, p.z - Math.cos(winkel) * 0.2, winkel)).scale(mass.set(klein, 1, klein));
      // An der Wand liegt er dort, wo ihre Füße sind; `boden` ist dann nur noch weit unter ihr.
      if (wand && p.anWand !== false) schatten.matrix.compose(fuss.addScaledVector(oben, 0.03), richtung, mass.setScalar(leibmass));
      schatten.matrixWorldNeedsUpdate = true;
    },
  };
}
