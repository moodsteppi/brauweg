/**
 * Kopf, Augen, Lider, Mund, Wangen und Fühler.
 *
 * Der Blick ist Spielinhalt, nicht Verzierung: Menschen richten sich danach,
 * wohin das Alien schaut. Darum laufen die Pupillen dem Kopf voraus, sind groß
 * und dunkel auf hellem Grund, übertreiben den Winkel etwas und werden vom
 * schweren Lid nie ganz verdeckt, solange es wach ist.
 */
import { Euler, Matrix4, Quaternion, Vector3, type Bone, type Object3D } from 'three';

import { FARBE, farbe } from './farben';
import { hautInRichtung, hautNormale, hautVorn, KOPF } from './kopfform';
import { klemme, Schlauch, setzeKnochen, starr, stufe, zieh, ziehVektor, type Netzbauer } from './netz';
import type { Haltung } from './stimmungen';

const GRAD = Math.PI / 180;
const AUGE = 0.74;
/** Halber Öffnungswinkel der Pupille. */
const PUPILLE = 31 * GRAD;
const MUND_GELENKE = 7;
const FUEHLER_GELENKE = 6;
const FUEHLER_LAENGE = 2.9;

interface Auge {
  seite: 1 | -1;
  mitte: Vector3;
  pupille: Bone;
  oben: Bone;
  unten: Bone;
}

interface Fuehler {
  seite: 1 | -1;
  wurzel: Vector3;
  schlauch: Schlauch;
  /** Nachschwingen: Auslenkung und Geschwindigkeit (seitlich, vor). */
  aus: [number, number];
  tempo: [number, number];
}

/** Kleine eigene Zufallsfolge: Blinzeln soll in Proben wiederholbar sein. */
function zufallsfolge(start: number): () => number {
  let s = start;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export class Kopf {
  readonly ort = new Vector3();
  readonly dreh = new Quaternion();
  readonly lage = new Matrix4();
  private readonly knochen: Bone;
  private readonly augen: Auge[] = [];
  private readonly wangen: { knochen: Bone; ort: Vector3; dreh: Quaternion }[] = [];
  private readonly fuehler: Fuehler[] = [];
  private readonly lippeOben: Schlauch;
  private readonly rachen: Bone[] = [];
  private readonly zufall = zufallsfolge(4711);

  /** Erste und zweite Stufe des Nachziehens: ergibt die kurze Verzögerung. */
  private readonly blickVor = new Vector3(9, 0.8, 2.5);
  private readonly blickAuge = new Vector3(9, 0.8, 2.5);
  private gier = 0;
  private neige = 0.6;
  private zeit = 0;
  private fuehlerPhase = 0;
  private bisLidschlag = 2.4;
  private lidschlag = -1;
  private seitLidschlag = 9;
  private readonly letzterOrt = new Vector3();
  private readonly letztesTempo = new Vector3();
  private readonly v = new Vector3();
  private readonly w = new Vector3();
  private readonly m = new Vector3(1, 1, 1);
  private readonly q = new Quaternion();
  private readonly q2 = new Quaternion();
  private readonly e = new Euler();
  private readonly inv = new Matrix4();

  /** 0 = sieht normal, 1 = Augen fest zu (geblendet). Schließt weiter als jede Stimmung. */
  blende = 0;

  constructor(netz: Netzbauer, wurzel: Object3D, fein: boolean, private readonly groesse = 1) {
    const kopf = netz.neuerKnochen(wurzel);
    this.knochen = kopf.knochen;
    this.knochen.name = 'kopf';
    this.baueSchaedel(netz, kopf.nummer, fein);
    for (const seite of [1, -1] as const) this.baueAuge(netz, wurzel, kopf.nummer, seite, fein);
    this.lippeOben = this.baueMund(netz, wurzel, fein);
    for (const seite of [1, -1] as const) {
      this.baueWange(netz, wurzel, seite);
      this.baueFuehler(netz, wurzel, seite, fein);
    }
  }

  // ---------------------------------------------------------------- Aufbau

  private baueSchaedel(netz: Netzbauer, nummer: number, fein: boolean): void {
    const [ringe, spalten] = fein ? [34, 56] : [20, 34];
    const haut: Vector3[][] = [];
    for (let i = 1; i < ringe; i++) {
      const w = (i / ringe) * Math.PI;
      haut.push(
        Array.from({ length: spalten }, (_, j) => {
          const a = (j / spalten) * Math.PI * 2;
          return hautInRichtung(new Vector3(Math.sin(w) * Math.sin(a), Math.cos(w), Math.sin(w) * Math.cos(a)));
        }),
      );
    }
    const dunkel = farbe(FARBE.pflaume);
    const hell = farbe(FARBE.pflaumeHell);
    netz.teil(
      haut,
      {
        // Helle Schnauze und Kinn: Die Menschen sehen den Kopf von unten, und
        // eine einzige dunkle Fläche wäre dort nur ein Loch im Himmel.
        farbe: (p) =>
          dunkel
            .clone()
            .lerp(hell, 0.62 * stufe(0.25, -1.0, p.y) * stufe(0.4, 1.6, p.z) * stufe(2.7, 1.5, Math.abs(p.x))),
        gewicht: () => starr(nummer),
        umriss: 1.25,
        eigenlicht: 0.1,
      },
      { anfang: hautInRichtung(new Vector3(0, 1, 0)), ende: hautInRichtung(new Vector3(0, -1, 0)) },
    );

    // Tupfen auf dem Scheitel, unregelmäßig: das Muster macht den Kopf von
    // oben (Alien-Kamera) und beim Schlafen erkennbar.
    const tupfen: [number, number, number][] = [
      [-0.28, 0.16, 0.36],
      [0.16, 0.42, 0.25],
      [0.5, -0.05, 0.42],
      [-0.72, -0.2, 0.3],
      [0.02, -0.42, 0.48],
      [0.92, -0.42, 0.24],
      [-0.42, -0.72, 0.34],
      [0.48, -0.86, 0.28],
      [-1.15, -0.62, 0.22],
    ];
    for (const [x, z, r] of tupfen) this.scheibe(netz, nummer, new Vector3(x, 0.95, z).normalize(), r, FARBE.tupfen);

    // Nasenlöcher
    for (const s of [1, -1]) {
      const p = new Vector3(s * 0.27, -0.42, hautVorn(s * 0.27, -0.42) - 0.02);
      netz.kugel(nummer, p, new Vector3(0.1, 0.075, 0.07), [5, 8], {
        farbe: () => farbe(FARBE.tinte),
        umriss: 0,
      });
    }
  }

  /** Flacher Fleck, der auf der Haut liegt. */
  private scheibe(netz: Netzbauer, nummer: number, richtung: Vector3, r: number, ton: string): void {
    const mitte = hautInRichtung(richtung);
    const n = hautNormale(mitte);
    const u = new Vector3(1, 0, 0).addScaledVector(n, -n.x).normalize();
    const v = new Vector3().crossVectors(n, u);
    const auf = (rr: number, a: number, hoch: number) => {
      const p = mitte
        .clone()
        .addScaledVector(u, Math.cos(a) * rr)
        .addScaledVector(v, Math.sin(a) * rr * 0.82)
        .normalize();
      const h = hautInRichtung(p);
      return h.addScaledVector(hautNormale(h), hoch);
    };
    const ringe = [r, r * 0.5].map((rr) =>
      Array.from({ length: 24 }, (_, j) => auf(rr, (j / 24) * Math.PI * 2, 0.025)),
    );
    netz.teil(
      ringe,
      { farbe: () => farbe(ton), gewicht: () => starr(nummer), umriss: 0, aussen: n, eigenlicht: 0.1 },
      { ende: auf(0, 0, 0.025) },
    );
  }

  private baueAuge(netz: Netzbauer, wurzel: Object3D, kopf: number, seite: 1 | -1, fein: boolean): void {
    const [x, y] = [seite * 2.02, 0.42];
    const mitte = new Vector3(x, y, hautVorn(x, y) - 0.16);
    const kugel: [number, number] = fein ? [16, 24] : [10, 16];
    netz.kugel(kopf, mitte, new Vector3(AUGE, AUGE, AUGE), kugel, {
      farbe: () => farbe(FARBE.creme),
      eigenlicht: 0.55,
    });

    const pupille = netz.neuerKnochen(wurzel);
    const kappe = (r0: number, r1: number, ton: string, hebe: number, dx = 0, dy = 0, spalten = 20) => {
      const z = (rr: number) => Math.sqrt(1 - rr * rr) - Math.cos(PUPILLE) + hebe;
      const rand = Math.sin(PUPILLE);
      const ring = (f: number) =>
        Array.from({ length: spalten }, (_, j) => {
          const a = (j / spalten) * Math.PI * 2;
          const px = dx + Math.cos(a) * f * rand;
          const py = dy + Math.sin(a) * f * rand;
          return new Vector3(px, py, z(Math.min(0.99, Math.hypot(px, py)))).multiplyScalar(AUGE);
        });
      netz.teil(
        [r0, (r0 + r1) / 2, r1].map(ring),
        {
          farbe: () => farbe(ton),
          gewicht: () => starr(pupille.nummer),
          umriss: 0,
          aussen: new Vector3(0, 0, 1),
          eigenlicht: ton === FARBE.tinte ? 0 : 0.7,
        },
        { ende: new Vector3(dx, dy, z(Math.hypot(dx, dy))).multiplyScalar(AUGE) },
      );
    };
    // Senffarbener Ring um eine große dunkle Pupille, zwei Lichtpunkte.
    kappe(1, 0.5, FARBE.senf, 0.012);
    kappe(0.8, 0.4, FARBE.tinte, 0.026);
    kappe(0.27, 0.13, FARBE.creme, 0.044, -0.16, 0.2, 10);
    kappe(0.13, 0.06, FARBE.creme, 0.044, 0.17, -0.17, 8);

    const lid = (oben: boolean) => {
      const k = netz.neuerKnochen(wurzel);
      const R = AUGE * 1.13;
      const spalten = fein ? 26 : 16;
      // Pol zeigt nach +y; die letzten Ringe schlagen als Lidrand nach innen um,
      // sonst wäre die Kante papierdünn und ohne Linie.
      const zeilen: [number, number][] = [
        [18, R],
        [38, R],
        [58, R],
        [76, R],
        [88, R * 1.03],
        [95, R * 1.03],
        [97, R * 0.95],
        [95, R * 0.9],
      ];
      const ringe = zeilen.map(([w, r]) =>
        Array.from({ length: spalten }, (_, j) => {
          const a = (j / spalten) * Math.PI * 2;
          return new Vector3(
            Math.sin(w * GRAD) * Math.cos(a) * r,
            Math.cos(w * GRAD) * r,
            Math.sin(w * GRAD) * Math.sin(a) * r,
          );
        }),
      );
      const haut = farbe(oben ? FARBE.pflaumeTief : FARBE.pflaume);
      netz.teil(
        ringe,
        { farbe: () => haut, gewicht: () => starr(k.nummer), umriss: 0.9, eigenlicht: 0.1 },
        { anfang: new Vector3(0, R, 0) },
      );
      return k.knochen;
    };
    this.augen.push({ seite, mitte, pupille: pupille.knochen, oben: lid(true), unten: lid(false) });
  }

  private baueMund(netz: Netzbauer, wurzel: Object3D, fein: boolean): Schlauch {
    // Rachen: Band zwischen Ober- und Unterlippe, an je einem Knochen pro
    // Stützstelle. So folgt der offene Mund der Wölbung der Schnauze.
    const nummern: number[] = [];
    for (let i = 0; i < MUND_GELENKE * 2; i++) {
      const k = netz.neuerKnochen(wurzel);
      this.rachen.push(k.knochen);
      nummern.push(k.nummer);
    }
    const reihen = 4;
    const spalten = (MUND_GELENKE - 1) * (fein ? 3 : 2) + 1;
    const ringe = Array.from({ length: reihen }, () =>
      Array.from({ length: spalten }, () => new Vector3()),
    );
    // Ruhelage liegt im Ursprung der Knochen; für Normalen braucht es trotzdem
    // eine Ausdehnung. Der Betrag ist winzig und im Bild nicht zu sehen.
    ringe.forEach((ring, i) => ring.forEach((p, j) => p.set(j * 1e-4, -i * 1e-4, 0)));
    netz.teil(
      ringe,
      {
        farbe: (_p, ring, spalte) =>
          farbe(ring === reihen - 1 && Math.abs(spalte / (spalten - 1) - 0.5) < 0.3 ? FARBE.terrakotta : FARBE.rachen),
        gewicht: (ring, spalte) => {
          const s = (spalte / (spalten - 1)) * (MUND_GELENKE - 1);
          const i = Math.min(MUND_GELENKE - 2, Math.floor(s));
          const f = s - i;
          const u = ring / (reihen - 1);
          return {
            knochen: [nummern[i]!, nummern[i + 1]!, nummern[MUND_GELENKE + i]!, nummern[MUND_GELENKE + i + 1]!],
            anteil: [(1 - f) * (1 - u), f * (1 - u), (1 - f) * u, f * u],
          };
        },
        umriss: 0,
        aussen: new Vector3(0, 0, 1),
        eigenlicht: 0.15,
      },
      { geschlossen: false },
    );
    return new Schlauch(netz, wurzel, {
      gelenke: MUND_GELENKE,
      ringe: fein ? 18 : 12,
      spalten: 6,
      laenge: 2,
      radius: (t) => 0.05 + 0.035 * Math.sin(t * Math.PI),
      farbe: () => farbe(FARBE.tinte),
      umriss: 0,
    });
  }

  private baueWange(netz: Netzbauer, wurzel: Object3D, seite: 1 | -1): void {
    const k = netz.neuerKnochen(wurzel);
    const [x, y] = [seite * 1.98, -0.72];
    const ort = new Vector3(x, y, hautVorn(x, y));
    const n = hautNormale(ort);
    const dreh = new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), n);
    const zurueck = dreh.clone().invert();
    const punkt = (r: number, a: number) => {
      const p = new Vector3(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.36, 0).applyQuaternion(dreh).add(ort);
      p.z = hautVorn(p.x, p.y);
      return p.addScaledVector(hautNormale(p), 0.03).sub(ort).applyQuaternion(zurueck);
    };
    netz.teil(
      [1, 0.5].map((r) => Array.from({ length: 16 }, (_, j) => punkt(r, (j / 16) * Math.PI * 2))),
      {
        farbe: () => farbe(FARBE.wange),
        gewicht: () => starr(k.nummer),
        umriss: 0,
        aussen: new Vector3(0, 0, 1),
        eigenlicht: 0.1,
      },
      { ende: punkt(0, 0) },
    );
    this.wangen.push({ knochen: k.knochen, ort, dreh });
  }

  private baueFuehler(netz: Netzbauer, wurzel: Object3D, seite: 1 | -1, fein: boolean): void {
    const ort = hautInRichtung(new Vector3(seite * 0.42, 0.9, 0.02).normalize());
    ort.y -= 0.08;
    const schlauch = new Schlauch(netz, wurzel, {
      gelenke: FUEHLER_GELENKE,
      ringe: fein ? 14 : 9,
      spalten: fein ? 10 : 7,
      laenge: FUEHLER_LAENGE,
      radius: (t) => 0.21 - 0.1 * t,
      farbe: () => farbe(FARBE.pflaumeTief),
    });
    // Knospe an der Spitze: trägt die Stimmungsfarbe und leuchtet leicht. Sie
    // ragt als Erstes über die Wand und ist auch aus dem Haus zu sehen.
    const spitze = netz.knochen.length - 1;
    netz.kugel(
      spitze,
      new Vector3(0, FUEHLER_LAENGE + 0.24, 0),
      new Vector3(0.36, 0.44, 0.36),
      fein ? [10, 16] : [7, 10],
      { farbe: () => farbe(FARBE.senf), stimmung: 1, eigenlicht: 0.6 },
    );
    this.fuehler.push({ seite, wurzel: ort, schlauch, aus: [0, 0], tempo: [0, 0] });
  }

  // ---------------------------------------------------------------- Bewegung

  /** Startlage, von der aus der Kopf zu seinem Platz fährt, und wohin er zuerst schaut. */
  beginnen(ort: Vector3, blick?: Vector3): void {
    this.ort.copy(ort);
    this.letzterOrt.copy(ort);
    if (!blick) return;
    this.blickVor.copy(blick);
    this.blickAuge.copy(blick);
  }

  /** Neues Blickziel; ein weiter Sprung löst einen Lidschlag aus. */
  blickSprung(weite: number): void {
    if (weite > 2.5 && this.seitLidschlag > 1.1) this.lidschlag = 0;
  }

  /** Blickrichtung der Augen (nach der Verzögerung), für Lampe und Proben. */
  get blickpunkt(): Vector3 {
    return this.blickAuge;
  }

  aktualisieren(dt: number, ziel: Vector3, sollOrt: Vector3, h: Haltung, atem: number): void {
    this.zeit += dt;
    // Schlafend wandert der Blick nicht mit: Sonst schnellten die Pupillen beim
    // Aufwachen nicht mehr dorthin, sondern stünden schon da.
    if (h.liegen < 0.5) {
      // Erst die Augen, dann der Vorläufer: So bewegt sich im ersten Bild noch
      // nichts, und der Blick setzt weich ein, statt loszuspringen.
      ziehVektor(this.blickAuge, this.blickVor, 17, dt);
      ziehVektor(this.blickVor, ziel, 17, dt);
    }

    ziehVektor(this.ort, sollOrt, 3, dt);

    // Der Kopf zieht langsamer nach als die Augen und dreht nicht ganz hin.
    this.v.subVectors(this.blickAuge, this.ort);
    const gier = klemme(Math.atan2(this.v.x, -this.v.z), -1.05, 1.05) * 0.8;
    const neige = klemme(Math.atan2(-this.v.y, Math.hypot(this.v.x, this.v.z)), -0.4, 1.1) * 0.72;
    // Beleidigt dreht es sich vom Haus weg, zur jeweils ferneren Seite.
    const weg = h.wegdrehen * (gier > 0.25 ? -1 : 1);
    const wach = 1 - h.liegen;
    this.gier = zieh(this.gier, (gier + weg) * wach - 0.2 * h.liegen, 4.2, dt);
    this.neige = zieh(this.neige, (neige + h.nicken) * wach + 0.3 * h.liegen, 4.2, dt);
    this.e.set(this.neige + atem * 0.05, Math.PI - this.gier, h.neigung + Math.sin(this.zeit * 0.7) * 0.014, 'YXZ');
    this.dreh.setFromEuler(this.e);

    this.v.copy(this.ort);
    // Im Schlaf liegt die Schnauze auf: die tiefste Hautstelle berührt den Tisch.
    if (h.liegen > 0.001) this.v.y += (this.auflage() - this.v.y) * h.liegen;
    this.v.y += atem * (0.5 + h.liegen * 0.4);
    this.lage.compose(this.v, this.dreh, this.m.set(1 + atem * 0.05, 1 - atem * 0.05, 1 + atem * 0.03).multiplyScalar(this.groesse));
    this.knochen.matrix.copy(this.lage);
    this.knochen.matrixWorldNeedsUpdate = true;

    this.bewegeAugen(dt, h);
    this.bewegeMund(h, atem);
    this.wangen.forEach(({ knochen, ort, dreh }) => {
      const g = Math.max(0.001, h.wangen);
      this.amKopf(knochen, ort, dreh, this.m.set(g, g, g));
    });
    this.bewegeFuehler(dt, h);
  }

  private amKopf(k: Bone, ort: Vector3, dreh: Quaternion, mass: Vector3): void {
    setzeKnochen(k, ort, dreh, mass);
    k.matrix.premultiply(this.lage);
  }

  /** Höhe der Kopfmitte, bei der die gedrehte Schnauze gerade aufliegt. */
  private auflage(): number {
    let tief = 0;
    for (let i = 0; i < 60; i++) {
      const w = i * 2.399963;
      const y = 1 - i / 34;
      const r = Math.sqrt(Math.max(0, 1 - Math.min(1, y * y)));
      hautInRichtung(this.w.set(Math.sin(w) * r, Math.max(-1, y), Math.cos(w) * r).normalize(), this.w);
      tief = Math.min(tief, this.w.applyQuaternion(this.dreh).y);
    }
    return -tief * this.groesse - 0.06;
  }

  private bewegeAugen(dt: number, h: Haltung): void {
    this.seitLidschlag += dt;
    this.bisLidschlag -= dt;
    if (this.bisLidschlag < 0) {
      this.lidschlag = 0;
      this.bisLidschlag = 2.6 + this.zufall() * 3.6;
    }
    let zu = 0;
    if (this.lidschlag >= 0) {
      this.lidschlag += dt;
      const t = this.lidschlag;
      zu = t < 0.08 ? t / 0.08 : t < 0.13 ? 1 : 1 - (t - 0.13) / 0.17;
      if (t > 0.3) {
        this.lidschlag = -1;
        this.seitLidschlag = 0;
        zu = 0;
      }
      zu *= 1 - h.liegen;
    }
    zu = Math.max(zu, this.blende);

    this.inv.copy(this.lage).invert();
    const winkel = this.augen.map((a) => {
      this.v.copy(this.blickAuge).applyMatrix4(this.inv).sub(a.mitte);
      return [Math.atan2(this.v.x, Math.max(0.2, this.v.z)), Math.atan2(this.v.y, Math.hypot(this.v.x, this.v.z))];
    });
    // Beide Augen fast parallel: Bei so weit auseinander stehenden Augen sähe
    // echtes Schielen auf ein nahes Ziel albern aus und wäre schlecht lesbar.
    const mitteA = (winkel[0]![0]! + winkel[1]![0]!) / 2;
    this.augen.forEach((a, i) => {
      const [az0, el0] = winkel[i] as [number, number];
      const az = klemme((mitteA + (az0 - mitteA) * 0.3) * 1.35, -0.72, 0.72);
      const el = klemme(el0 * 1.3, -0.62, 0.5);
      const s = Math.max(0.3, h.pupille);
      // Die Kappe rückt so weit vor, dass ihr Rand bei jeder Größe auf der
      // Augenkugel liegt — sonst versänke eine enge Pupille im Weißen.
      const rand = Math.min(0.9, Math.sin(PUPILLE) * s);
      const tiefe = Math.sqrt(1 - rand * rand);
      this.q.setFromEuler(this.e.set(-el, az, 0, 'YXZ'));
      this.v.set(0, 0, AUGE * tiefe).applyQuaternion(this.q).add(a.mitte);
      this.amKopf(a.pupille, this.v, this.q, this.m.set(s, s, (1 - tiefe) / (1 - Math.cos(PUPILLE)) + 0.08));

      // Das Oberlid folgt der Pupille ein Stück, wie bei einem echten Auge.
      const wach = 1 - h.liegen;
      let oben = (h.lidOben + el * 57.3 * 0.55 * wach) * GRAD;
      let unten = (h.lidUnten + el * 57.3 * 0.4 * wach) * GRAD;
      const schluss = Math.max(unten, -16 * GRAD);
      // Wach bleibt immer ein Spalt mit Pupille: Der Blick muss lesbar sein.
      if (wach > 0.5) oben = Math.max(oben, el - 7 * GRAD, unten + 16 * GRAD);
      oben += (schluss - oben) * zu;
      unten += (schluss - unten) * zu;
      this.q2.setFromAxisAngle(this.w.set(0, 0, 1), h.lidNeigung * GRAD * a.seite);
      // Lidkappe: Pol nach +y, ihre Kante liegt 95 Grad davon entfernt.
      const m = this.m.set(1, 1, 1);
      this.q.setFromAxisAngle(this.w.set(1, 0, 0), -oben - 5 * GRAD).premultiply(this.q2);
      this.amKopf(a.oben, a.mitte, this.q, m);
      this.q.setFromAxisAngle(this.w.set(1, 0, 0), Math.PI - unten + 5 * GRAD).premultiply(this.q2);
      this.amKopf(a.unten, a.mitte, this.q, m);
    });
  }

  private bewegeMund(h: Haltung, atem: number): void {
    const punkte = this.lippeOben.punkte;
    const offen = Math.max(0, h.mundOffen + (h.liegen > 0.5 ? 0.12 + atem * 0.8 : 0));
    for (let i = 0; i < MUND_GELENKE; i++) {
      const u = (i / (MUND_GELENKE - 1)) * 2 - 1;
      const x = u * h.mundBreite;
      const y = -1.32 + h.mundBogen * (u * u - 0.4) + h.mundSchief * u;
      const oben = punkte[i]!.set(x, y, hautVorn(x, y) + 0.03);
      const tief = y - offen * 0.72 * Math.sqrt(Math.max(0, 1 - u * u)) * (0.55 + 0.45 * Math.min(1, h.mundBreite));
      this.v.set(x, tief, hautVorn(x, tief) + 0.045);
      setzeKnochen(this.rachen[MUND_GELENKE + i]!, this.v.applyMatrix4(this.lage), this.dreh);
      oben.applyMatrix4(this.lage);
      setzeKnochen(this.rachen[i]!, oben, this.dreh);
    }
    this.lippeOben.legen(this.w.set(0, 1, 0).applyQuaternion(this.dreh), this.groesse);
  }

  private bewegeFuehler(dt: number, h: Haltung): void {
    this.fuehlerPhase += dt * h.fuehlerTakt;
    // Trägheit: Die Fühler bleiben zurück, wenn der Kopf losfährt.
    if (dt > 0) {
      this.v.subVectors(this.ort, this.letzterOrt).divideScalar(dt);
      this.w.subVectors(this.v, this.letztesTempo).divideScalar(dt).clampLength(0, 60);
      this.letztesTempo.copy(this.v);
      this.letzterOrt.copy(this.ort);
      this.w.applyQuaternion(this.q.copy(this.dreh).invert());
    } else this.w.set(0, 0, 0);
    const [bx, bz] = [this.w.x, this.w.z];

    for (const f of this.fuehler) {
      // Feder in Teilschritten: Bei einem langen Bild (Handy, Reiter im
      // Hintergrund) schaukelte sie sich sonst auf.
      const schritte = Math.max(1, Math.ceil(dt / 0.012));
      for (let s = 0; s < schritte; s++) {
        const d = dt / schritte;
        f.tempo[0] += (-90 * f.aus[0] - 7 * f.tempo[0] - bx * 0.9) * d;
        f.tempo[1] += (-90 * f.aus[1] - 7 * f.tempo[1] - bz * 0.9) * d;
        f.aus[0] = klemme(f.aus[0] + f.tempo[0] * d, -0.8, 0.8);
        f.aus[1] = klemme(f.aus[1] + f.tempo[1] * d, -0.8, 0.8);
      }
      const wippe = Math.sin(this.fuehlerPhase + (f.seite > 0 ? 0 : 0.9)) * h.fuehlerWippen;
      const p = f.schlauch.punkte;
      const n = p.length - 1;
      // Einer ist etwas kürzer — zwei gleiche wirken wie Antennen am Gerät.
      const stueck = ((f.seite > 0 ? 1 : 0.9) * FUEHLER_LAENGE) / n;
      p[0]!.copy(f.wurzel);
      for (let i = 1; i <= n; i++) {
        const t = (i - 0.5) / n;
        const a = f.seite * (h.fuehlerAussen + h.fuehlerKringel * t + wippe * (0.4 + t)) + f.aus[0] * t * 1.4;
        const b = h.fuehlerVor * (0.35 + 0.65 * t) + f.aus[1] * t * 1.4 + wippe * 0.4;
        p[i]!.set(Math.sin(a) * Math.cos(b), Math.cos(a) * Math.cos(b), Math.sin(b))
          .multiplyScalar(stueck)
          .add(p[i - 1]!);
      }
      for (const q of p) q.applyMatrix4(this.lage);
      f.schlauch.legen(this.w.set(0, 0, 1).applyQuaternion(this.dreh), this.groesse);
    }
  }

  /** Nasenloch in Gruppenmaßen — dort hängt die Schlafblase. */
  nasenloch(aus: Vector3): Vector3 {
    return aus.set(-0.27, -0.42, hautVorn(0.27, -0.42) + 0.02).applyMatrix4(this.lage);
  }

  /** Punkt zwischen den Fühlern — dort steigen die Herzen auf. */
  scheitel(aus: Vector3): Vector3 {
    return aus.set(0, KOPF.b + 0.5, 0).applyMatrix4(this.lage);
  }

  /** Punkt in Kopfmaßen nach Gruppenmaßen. */
  punkt(aus: Vector3, x: number, y: number, z: number): Vector3 {
    return aus.set(x, y, z).applyMatrix4(this.lage);
  }
}
