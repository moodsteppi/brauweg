// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/zombies.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Zombies zeichnen: Tripo-Modell mit Animationen (Stehen, Schlurfen, Rennen, Schlagen, Fallen),
// zwischen zwei Ständen geglättet. Bis das Modell geladen ist, stehen graue Platzhalter da.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as skelettKlon } from 'three/addons/utils/SkeletonUtils.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import type { ZombieZeile } from '../../../raid-kern/src/protokoll.ts';
import { ZOMBIE_ARTEN, SCHREIER, BLAEHER, POLIZIST, RIESE, STAMPF_R, STAMPF_LAUERN, WURF_R, WURF_AUSHOLEN } from '../../../raid-kern/src/zombies.ts';
import { hauptachsen } from './dinge.ts';
import type { Stand } from './netz.ts';
import { TaktAchse } from './taktachse.ts';
import { sprungAb } from '../../../raid-kern/src/hordenlage.ts';
import { imLaternenlicht, modellImLaternenlicht } from './laternen.ts';
import { knochenSparen, knochenVerbergen, ruhtUnsichtbar, schattenNoetig, weitesFeld, wieHaut } from './sparen.ts';
import { bewegTakt, gedraengeRechnen, streuung, type Gedraenge, type Lage } from './gedraenge.ts';

/** 12.12. Zombiearten im Bild: Größe (Koloss zusätzlich breiter), Farbton des Tripo-Modells je Art und Variante, Tempo der Clips.
 *  Schlurfer in vier Tönen (wie bisher, grünlich, warm, fahl), Läufer heller und schmaler, Axtmann dunkler mit Axt, Koloss
 *  dunkel graugrün, breit und schwer. */
const ART_BILD: { breite: number; toene: [number, number, number][]; clip: number }[] = [
  // Töne deutlicher (12.12. 12:50, v2 kaum unterscheidbar): grünstichig, warm/verdreckt, bläulich-fahl
  { breite: 1, toene: [[1, 1, 1], [0.78, 0.96, 0.7], [1.14, 0.9, 0.74], [0.76, 0.84, 1.04]], clip: 1 },
  { breite: 0.92, toene: [[1.22, 1.16, 1.04], [1.1, 1.18, 1.14]], clip: 1.12 },
  { breite: 1.06, toene: [[0.82, 0.76, 0.68], [0.78, 0.8, 0.72]], clip: 0.92 },
  { breite: 1.18, toene: [[0.62, 0.7, 0.58]], clip: 0.72 },
  // Schreier (13.12.): fahl-rötlich, etwas schmaler; 07:30 nach Bild schreier_v1 (kaum vom Schlurfer zu unterscheiden):
  // deutlich blasser und kräftiger rot, schmaler und hager
  { breite: 0.84, toene: [[1.5, 0.92, 0.88]], clip: 1.05 },
  // Bläher (13.12.): aufgedunsen breit, gelbgrün-fahl, schwerfällig
  { breite: 1.42, toene: [[1.08, 1.22, 0.62]], clip: 0.8 },
  // Polizist (19.12. Abend): kühl-bläulich, dazu Weste mit Schriftzug und Mütze (westeAnziehen)
  { breite: 1.04, toene: [[0.74, 0.82, 1.1]], clip: 0.98 },
  // Riese (19.12. Abend, Boss): dunkel rotbraun-grau, sehr breit, schwerfällig; glühende Augen und Eisenträger (rieseAusstatten)
  { breite: 1.28, toene: [[0.58, 0.44, 0.42]], clip: 0.6 },
];

const VERZUG = 110;
/** 23.12. Bodentempo des Standfußes (m/s) bei Zeitfaktor 1 und Größe 1, im Browser an den Fußknochen gemessen (Fuß < 3,5 cm über seinem tiefsten Punkt);
 *  es wächst mit Größe × Breite der Art. Vorher folgte der Takt nur grob dem Tempo: Suchende liefen 1,9 m/s mit Füßen für 0,9 m/s und glitten. */
export const FUSS_TEMPO = { gehen: 1.15, stapfen: 1.21, rennen: 4 } as const;
/** Schrittmaß der Art: Größe × Breite (das eigene Riesenmodell ist nicht verbreitert) */
export const schrittMass = (art: number) => (ZOMBIE_ARTEN[art]?.groesse ?? 1) * (art === RIESE ? 1 : ART_BILD[art]?.breite ?? 1);
/** 23.12. Gang aus dem Bodentempo: Clip und Zeitfaktor, bei dem der Standfuß am Boden stehen bleibt. `laengs` = Anteil der Bewegung in Blickrichtung
 *  (1 vorwärts, 0 seitlich, −1 rückwärts): rückwärts Geschobene setzen die Füße rückwärts. `ging` = lief schon (geht an ab 0,3, aus unter 0,18 m/s –
 *  ohne den Abstand flackerte es im Gedränge zwischen Stehen und Gehen). Gerannt wird, sobald der Geh-Clip mehr als 1,9-fach liefe. undefined = steht. Der Riese rennt nur beim Ansturm. */
export function gangWahl(art: number, tempo: number, laengs = 1, ging = false, stapfClip = true): { clip: 'gehen' | 'stapfen' | 'rennen'; rate: number } | undefined {
  if (tempo < (ging ? 0.18 : 0.3)) return undefined;
  const mass = schrittMass(art), clip = tempo > 1.9 * FUSS_TEMPO.gehen * mass && art !== RIESE && laengs > 0.3 ? 'rennen' : (art === 3 || art === RIESE) && stapfClip ? 'stapfen' : 'gehen';
  const rate = Math.min(2, Math.max(0.2, tempo / (FUSS_TEMPO[clip] * mass))) * Math.max(0.6, Math.abs(laengs));
  return { clip, rate: laengs < -0.3 ? -rate : rate };
}
/** Vorbeugen des Koloss im Stapf-Gang (rad, um die Querachse der Hüfte) */
/** Wanst des Blähers: Tiefe und Breite der Hüfte, dazu wie weit er nach vorn und unten rückt (Modellmaß, Rumpf ist ±0,13 tief) */
const BAUCH = { tief: 1.6, breit: 1.15, vor: 0.04, runter: 0.02 };
const KOLOSS_BEUGE = -0.3;
const HOEHE = 1.8;
/** Drehung des eigenen Riesenmodells um y, damit es entlang +z schaut (Tripo-Ausgabe; nach dem ersten Bild festgelegt) */
const RIESE_DREH = -Math.PI / 2;
/** Anhebung des liegenden Riesenmodells (Rumpfdicke über dem Drehpunkt an den Füßen) */
/** Höhe der Figurenmitte im Liegen je Art [hinten, vorn] (m, `liegehoehe.cjs`): Startwert, `absetzen` verbessert ihn bei jedem Toten */
const LIEGT: [number, number][] = [[0.16, 0], [0.11, 0.06], [0.15, 0.07], [0.2, 0.03], [0.12, 0.03], [0.47, 0.15], [0.24, 0], [0.89, 0.2]];
/** Dauer des Durchschwungs nach dem Abwurf (s) */
const WURF_DURCH = 0.38;
/** Reihenfolge der Clips im Export */
/** Root Motion entfernen: linearen Trend der Hüftspur (erster → letzter Schlüssel) abziehen, das Wippen bleibt (13.12. Stapfen, 19.12. Gehen/Rennen) */
function ohneWurzel(c: THREE.AnimationClip, mitte = false) {
  for (const tr of c.tracks) {
    if (!/hip\.position$/i.test(tr.name)) continue;
    const v = tr.values, n = tr.times.length, T = tr.times[n - 1] || 1;
    const d = [v[(n - 1) * 3] - v[0], v[(n - 1) * 3 + 1] - v[1], v[(n - 1) * 3 + 2] - v[2]];
    for (let i = 0; i < n; i++) { const f = tr.times[i] / T; for (let k = 0; k < 3; k++) v[i * 3 + k] -= d[k] * f; }
    // mitte: auch den festen Versatz der Hüfte (Mittel über den Clip) abziehen – Rennen stand sonst ~1,5 m vor der Lage
    if (mitte) for (let k = 0; k < 3; k++) { let s = 0; for (let i = 0; i < n; i++) s += v[i * 3 + k]; s /= n; for (let i = 0; i < n; i++) v[i * 3 + k] -= s; }
  }
}
const CLIPS = ['stehen', 'gehen', 'rennen', 'schlagen', 'fallen', 'treffer', 'hacken', 'stapfen'] as const;
type Clip = (typeof CLIPS)[number];

interface Vorlage { szene: THREE.Object3D; clips: Map<Clip, THREE.AnimationClip> }
/** 22.12.: Sturz eines Toten – Richtung (Welt, atan2(Ost, Nord)), Art, Rutschweg und ein paar Würfe, damit keiner liegt wie der andere */
interface Sturz { t: number; w: number; vorn: boolean; sacken: boolean; T: number; weit: number; blick: number; ziel: number; r: number[]; gelandet: boolean; /** Winkel, in dem er liegen bleibt: 1,5 rad auf ebenem Boden, am Hang entsprechend mehr oder weniger */ ende?: number; /** Höhenunterschied des Bodens über den Rutschweg */ hoch?: number; /** Nachsetzen auf den Boden: Ziel und gezeigter Wert (m) */ heb?: number; hebt?: number; /** 23.12.: Liegefläche uneben (Stufen, Möbelkante) */ uneben?: boolean }
interface Untoter {
  sturz?: Sturz;
  /** Zucken nach einem Treffer: Schussrichtung, Stärke, Kopf, getroffene Seite */
  ruck?: { t: number; w: number; stark: number; kopf: boolean; seite: number };
  /** Knochen für Zucken und Sturz; verdreht = im letzten Bild von Hand gedrehte mit ihrer Clip-Lage */
  knochen?: Map<string, THREE.Object3D>; verdreht?: Map<THREE.Object3D, THREE.Quaternion>;
  /** 19.12.: Feuer-Nummer in stimmung, solange er brennt */
  feuer?: number;
  /** 19.12. Abend: Merkmale der letzten Zeile (Bits, siehe ZombieZeile) */
  merk?: number;
  /** 25.12.: Teile, die Schatten werfen, und ob sie es gerade tun */
  wirft?: THREE.Object3D[]; schatten?: boolean;
  obj: THREE.Object3D; mixer?: THREE.AnimationMixer; aktionen: Map<Clip, THREE.AnimationAction>; jetzt?: Clip;
  gesehen: number; phase: number; trefferBis?: number; liegen: number; kipp: number;
  /** 20.12.: Tod vom Server gemeldet (performance.now) – fällt sofort, nicht erst, wenn die um 110 ms verzögerte Zeile „tot“ zeigt */
  totSeit?: number;
  /** 20.12.: Schreier – rechter Arm (Oberarm, Unterarm, Hand) plus Kopf und Hals für das Megafon am Mund; Schreibeginn (s) */
  armKette?: THREE.Object3D[]; schreiT?: number;
  /** Riese: hat glühende Augen bekommen */
  augen?: boolean;
  /** Material der glühenden Augen (verlöscht beim Tod) */
  augMat?: THREE.MeshBasicMaterial;
  /** eigene Vorlage (Riese mit eigenem Modell, 19.12. Abend) – sonst die Zombie-Vorlage */
  vorlage?: { szene: THREE.Object3D; clips: Map<Clip, THREE.AnimationClip>; dreh: number };
  /** Riese: Brocken in der linken Hand, sichtbar nur beim Ausholen zum Wurf (19.12. Abend) */
  handBrocken?: THREE.Object3D;
  /** Zeitpunkt des letzten Wurfs (Handbrocken bleibt danach aus, auch wenn das verzögerte Bild noch ausholt) */
  wurfZeit?: number;
  /** Polizist: Dienstmütze (fällt beim Tod vom Kopf, 19.12. Abend) */
  muetze?: { o: THREE.Object3D; v?: THREE.Vector3; w?: number; boden?: number };
  /** Riese: seit wann (ms) die Stampf-Ankündigung / das Ausholen zum Wurf läuft, 0 = keine */
  stampfSeit?: number; wurfSeit?: number;
  /** Sekunden seit dem letzten Schlag (negativ: holt noch aus), undefined außerhalb des Angriffs */
  seit?: number;
  /** performance.now() des letzten Server-Bisses bzw. des Angriffsbeginns – ohne Biss danach drängelt er statt Luftschläge */
  bissZeit?: number;
  art: number;
  /** Bläher (13.12.): [unterster Rumpfknochen, oberster] – Bauch nach jedem Mixer-Schritt aufblähen, Brust/Arme/Kopf zurückrechnen */
  bauch?: THREE.Object3D[];
  /** Koloss (13.12.): Hüfte/Nacken, um den Stapf-Gang („swagger“ lehnt sich zurück) nach vorn zu beugen */
  beuge?: [THREE.Object3D, THREE.Object3D | undefined];
  /** 23.12. Gedränge (gedraenge.ts): fester Zufall je Zombie (Phase, Armhaltung, Seitneigung, Kratztempo, Clip-Tempo) */
  streu?: number[]; gk?: (THREE.Object3D | undefined)[];
  /** geglättete Anteile: h = steckt hinter einem anderen, f = hängt fest (drückt und kratzt), s = Seitendruck */
  gw?: { h: number; f: number; s: number };
  /** Beine für die Drück-Stellung (Oberschenkel, Unterschenkel, Fuß links/rechts); geglätteter Vorwärtsanteil der Bewegung */
  bk?: (THREE.Object3D | undefined)[]; laengs?: number;
  /** Restzeit eines kleinen Stolperers beim Schieben (s) */
  stolper?: number;
  /** Zeit aus ausgelassenen Bildern (s), die das nächste bewegte Bild nachholt */
  spar?: number;
  /** in diesem Bild unverändert: three rechnet weder seine Matrizen noch lädt es die Knochentextur neu hoch */
  ruht?: boolean;
  /** Lage im letzten Bild – liegt er still, ruht er */
  alt?: { p: THREE.Vector3; q: THREE.Quaternion };
}

// Schlag-Clip „slash“ (6,6 s): Ausholen 1,2–1,9 s, Treffer ~2,05 s, ab 2,6 s nur noch Erholung
const SCHLAG_T = 2.05, SCHLAG_TEMPO = 1.28;
// Hackschlag „chop“ (6,6 s, Probe handbahn.cjs): Hände ab 1,3 s über den Kopf (1,87 m bei 1,9 s), Einschlag ~2,12 s (Hände 0,63 m)
const HACK_T = 2.12; // Schlagpause je Art aus ZOMBIE_ARTEN (Schlurfer 1,25 s)
/** Drehung der Axt im Raum des rechten Handknochens (Euler xyz), per Probe zombiearten.cjs eingestellt */
const AXT_DREHUNG: [number, number, number] = [Math.PI / 2, 0, 0]; // hängt in der Hand nach unten, Blatt am Knie (axt_probe1.png, 2. von links)

const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _ax = new THREE.Vector3(), OBEN = new THREE.Vector3(0, 1, 0);
const _m4 = new THREE.Matrix4(), _kugel = new THREE.Sphere();
/** 23.12.: Schleifen-Clips, die beim Wechsel nicht alle auf Bild 0 springen sollen (sonst laufen Nachbarn im Gleichschritt) */
const SCHLEIFE = new Set(['stehen', 'gehen', 'rennen', 'stapfen']);
/** 23.12.: Möbelquader wie in gemeinsam/haeuser.ts (Mitte, Breitenrichtung, Breite, Tiefe, Unterkante über dem Boden, Höhe) */
interface LiegeKasten { x: number; y: number; ux: number; uy: number; w: number; t: number; z0: number; h: number; art: string }
const weich = (k: number) => k * k * (3 - 2 * k), klemm = (k: number) => Math.max(0, Math.min(1, k));

export class Zombies {
  readonly gruppe = new THREE.Group();
  private vorlage: Vorlage | null = null;
  private platzhalter: THREE.Mesh;
  private liste = new Map<number, Untoter>();
  /** 19.12.: Feuer an brennenden Zombies (haupt hängt stimmung.feuer/feuerWeg/feuerSetzen an) */
  feuerAn?: (pos: THREE.Vector3) => number; feuerWeg?: (id: number) => void; feuerSetzen?: (id: number, pos: THREE.Vector3) => void;
  private brennende = 0; private feuerPos = new THREE.Vector3();
  /** 19.12. Abend: Warnstreifen am Boden in Ansturm-Richtung (während des Lauerns), höchstens 4 gleichzeitig */
  private warnung = (() => {
    const geo = new THREE.PlaneGeometry(1.3, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5); // Länge entlang +z (= Blick vorwärts wie das Modell)
    const mat = new THREE.MeshBasicMaterial({ color: 0xff2a1a, transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    return Array.from({ length: 4 }, () => { const m = new THREE.Mesh(geo, mat.clone()); m.visible = false; m.renderOrder = 3; return m; });
  })();
  private warnN = 0;
  /** 19.12. Abend: Riese – roter Ring am Boden während der Stampf-Ankündigung (Radius = Schadenskreis), Schockwellen, Lebensbalken */
  private stampfRing = (() => {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 64).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xff2a1a, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    const f = new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xff3010, transparent: true, opacity: 0.12, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    m.add(f); m.visible = false; m.renderOrder = 3; return m;
  })();
  private wellen: { o: THREE.Mesh; t: number }[] = [];
  /** zuletzt gesehener Riese: Leben in Prozent, Lage (Welt x/y) */
  boss: { pct: number; x: number; y: number; zeit: number } | null = null;
  /** Brocken im Flug (19.12. Abend): Pflasterklumpen auf einer Wurfparabel, darunter ein roter Zielkreis am Einschlagort */
  private flug: { o: THREE.Mesh; ziel: THREE.Mesh; a: THREE.Vector3; b: THREE.Vector3; T: number; t: number; ab?: THREE.Vector3 }[] = [];
  // 19.12. Abend: Brocken aus der Pflasterung – Versatz nach der Lage (vorher nach Eckenindex: die Ecken des nicht indizierten
  // Ikosaeders gehören je drei Flächen, die dann auseinanderliefen → Spalten), feiner unterteilt, Flächen einzeln getönt
  // (Grauwacke, Sandstein, ein paar Erdreste unten); Farben als Eckfarben, ein Material
  private brockenGeo = (() => {
    const g = new THREE.IcosahedronGeometry(0.42, 1), p = g.attributes.position, farbe = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), f = 1 + 0.16 * Math.sin(x * 9 + y * 5) * Math.cos(z * 7 - y * 3) + 0.08 * Math.sin(x * 23 - z * 17);
      p.setXYZ(i, x * f * 1.05, y * f * 0.74, z * f * 0.95);
    }
    const toene = [[0.47, 0.45, 0.42], [0.55, 0.52, 0.47], [0.6, 0.5, 0.38], [0.4, 0.39, 0.38], [0.52, 0.44, 0.36]];
    for (let f = 0; f < p.count / 3; f++) {
      const ym = (p.getY(f * 3) + p.getY(f * 3 + 1) + p.getY(f * 3 + 2)) / 3;
      const h = Math.abs(Math.sin(f * 12.9898) * 43758.5453) % 1, k = 0.85 + (h * 7 % 1) * 0.3;
      const c = ym < -0.18 && h < 0.6 ? [0.3, 0.24, 0.18] : toene[Math.floor(h * toene.length)];
      // Töne sind sRGB-Werte, Eckfarben rechnet three linear – sonst wirkte der Stein hell wie Brot (Bild riese_wurf_v4)
      for (let j = 0; j < 3; j++) farbe.set([(c[0] * k) ** 2.2, (c[1] * k) ** 2.2, (c[2] * k) ** 2.2], (f * 3 + j) * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(farbe, 3)); g.computeVertexNormals(); return g;
  })();
  private brockenMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true });
  brockenWurf(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, T: number) {
    const o = new THREE.Mesh(this.brockenGeo, this.brockenMat); o.castShadow = true;
    const ziel = new THREE.Mesh(new THREE.CircleGeometry(WURF_R, 40).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xff3018, transparent: true, opacity: 0.25, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    ziel.position.set(x1, z1 + 0.06, -y1); ziel.renderOrder = 3;
    this.gruppe.add(o, ziel);
    const a = new THREE.Vector3(x0, z0, -y0);
    // 19.12. Abend: Der Brocken sprang beim Loslassen von der Hand zum Startpunkt des Servers. Jetzt startet er an der Hand,
    // und der Versatz klingt im ersten Drittel des Flugs aus (quadratisch). Die Hand-Kopie geht sofort aus.
    let ab: THREE.Vector3 | undefined, best = 36;
    for (const u of this.liste.values()) {
      if (!u.handBrocken) continue;
      const p = u.handBrocken.getWorldPosition(new THREE.Vector3()), d = p.distanceToSquared(a);
      if (d < best) { best = d; ab = p.sub(a); u.wurfZeit = performance.now(); u.handBrocken.visible = false; }
    }
    if (ab) o.position.copy(a).add(ab);
    this.flug.push({ o, ziel, a, b: new THREE.Vector3(x1, z1, -y1), T, t: 0, ab });
  }
  /** Schockwelle beim Stampfen: heller Ring läuft bis STAMPF_R + 1 aus, Staubscheibe darunter */
  stampfWelle(x: number, y: number, z: number) {
    const o = new THREE.Mesh(new THREE.RingGeometry(0.75, 1, 64).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xf0d8b0, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }));
    o.position.set(x, z + 0.08, -y); o.renderOrder = 3; this.gruppe.add(o); this.wellen.push({ o, t: 0 });
  }
  /** 19.12. Abend: Koloss setzt zum Ansturm an (haupt: Brüllen) */
  ansturm?: (x: number, y: number) => void;
  private loeschen(u: Untoter) {
    if (u.muetze) { u.muetze.o.removeFromParent(); this.muetzen = this.muetzen.filter((m) => m !== u.muetze); u.muetze = undefined; } if (u.feuer !== undefined) { this.feuerWeg?.(u.feuer); u.feuer = undefined; this.brennende--; } }
  /** Materialklone je Art und Ton (Original → Klon), damit nicht jeder Zombie eigene Materialien hat */
  private toene = new Map<string, Map<THREE.Material, THREE.Material>>();
  private rieseVorlage: NonNullable<Untoter['vorlage']> | null = null;
  private axt: THREE.Object3D | null = null;
  private verlauf: Stand[] = [];
  /** Modell und Axt da (13.12.: die Axt kam sonst erst mit dem ersten Axtmann, ihr Programm übersetzte dann im Spiel – 200 ms) */
  get geladen() { return this.modellDa && this.axtDa && this.rieseDa; }
  private modellDa = false; private axtDa = false; private rieseDa = false;

  constructor() {
    const g = new THREE.CapsuleGeometry(0.25, 1.2, 4, 8); g.translate(0, 0.85, 0);
    this.platzhalter = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x6a7560, roughness: 0.9 }));
    this.platzhalter.castShadow = true;
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('modelle/zombie.glb').then((g) => {
      const box = new THREE.Box3().setFromObject(g.scene);
      const s = HOEHE / (box.max.y - box.min.y);
      g.scene.scale.setScalar(s);
      g.scene.position.y = -box.min.y * s;
      // 13.12.: statt frustumCulled = false (jeder Zombie wurde gezeichnet, auch hinter der Kamera – am Markt 176 Tsd. Dreiecke am Handy)
      // eine feste Hüllkugel je Skinned-Mesh: Bindepose-Kugel doppelt so groß, deckt Ausholen, Fallen und Liegen ab; SkeletonUtils.clone übernimmt sie
      g.scene.traverse((o) => {
        const me = o as THREE.SkinnedMesh; if (!me.isMesh) return;
        me.castShadow = true; me.receiveShadow = true;
        if (me.isSkinnedMesh) { me.geometry.computeBoundingSphere(); const k = me.geometry.boundingSphere!.clone(); k.radius *= 2; me.boundingSphere = k; me.frustumCulled = true; }
        else me.frustumCulled = false;
      });
      modellImLaternenlicht(g.scene);
      const wurzel = new THREE.Group(); wurzel.add(g.scene);
      const clips = new Map<Clip, THREE.AnimationClip>();
      g.animations.forEach((c, i) => {
        const n = c.name.toLowerCase();
        const name: Clip | undefined = /idle|wait/.test(n) ? 'stehen' : /walk/.test(n) ? 'gehen' : /run/.test(n) ? 'rennen' : /slash|attack/.test(n) ? 'schlagen'
          : /fall|death|die/.test(n) ? 'fallen' : /hit|hurt/.test(n) ? 'treffer' : CLIPS[i];
        if (name) clips.set(name, c);
      });
      // 19.12. Abend: auch Gehen und Rennen tragen Root Motion (Hüfte wandert je Schleife, gemessen 1,4/0,4/0,8 bzw. 2,7/0,6/1,6 Einheiten) –
      // das Modell lief seiner Lage voraus und sprang je Schleife zurück (beim Koloss-Ansturm bis 10 m sichtbar). Trend abziehen wie beim Stapfen.
      for (const n of ['gehen', 'rennen'] as const) { const c = clips.get(n); if (c) ohneWurzel(c, n === 'rennen'); }
      this.vorlage = { szene: wurzel, clips };
      // 19.12. Abend: eigenes Riesenmodell (Tripo, eigenes Rig, eigene Clips); fehlende Clips nimmt neu() von den Zombies,
      // falls das Skelett dieselben Knochennamen trägt. Ohne Datei bleibt der Riese der vergrößerte Zombie.
      new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('modelle/riese.glb').then((r) => {
        const rb = new THREE.Box3().setFromObject(r.scene), rs = HOEHE / (rb.max.y - rb.min.y);
        r.scene.scale.setScalar(rs); r.scene.position.y = -rb.min.y * rs;
        r.scene.traverse((o) => {
          const me = o as THREE.SkinnedMesh; if (!me.isMesh) return;
          me.castShadow = true; me.receiveShadow = true;
          if (me.isSkinnedMesh) { me.geometry.computeBoundingSphere(); const k = me.geometry.boundingSphere!.clone(); k.radius *= 2; me.boundingSphere = k; me.frustumCulled = true; }
          else me.frustumCulled = false;
        });
        modellImLaternenlicht(r.scene);
        const rw = new THREE.Group(); rw.add(r.scene);
        const rc = new Map<Clip, THREE.AnimationClip>();
        for (const c of r.animations) {
          const n = c.name.toLowerCase();
          const name: Clip | undefined = /idle|wait/.test(n) ? 'stehen' : /swagger/.test(n) ? 'stapfen' : /walk/.test(n) ? 'gehen' : /run/.test(n) ? 'rennen'
            : /chop|shovel/.test(n) ? 'hacken' : /slash|attack/.test(n) ? 'schlagen' : /fall|death|die/.test(n) ? 'fallen' : /hit|hurt/.test(n) ? 'treffer' : undefined;
          if (name && !rc.has(name)) rc.set(name, c);
        }
        for (const n of ['gehen', 'rennen', 'stapfen'] as const) { const c = rc.get(n); if (c) ohneWurzel(c, n === 'rennen'); }
        this.rieseVorlage = { szene: rw, clips: rc, dreh: RIESE_DREH };
        // wie bei der Axt: unsichtbare Kopie in der Szene, damit Material und Textur hinter dem Ladebildschirm übersetzt werden
        const warm = skelettKlon(rw); warm.visible = false; warm.position.set(0, -500, 0); this.gruppe.add(ruhtUnsichtbar(warm));
        this.rieseDa = true;
      }).catch(() => { this.rieseDa = true; /* kein eigenes Modell */ });
      // eigener Hackschlag für den Axtmann (Tripo-Vorlage „chop“ auf dasselbe Skelett, 12.12. abends) – kommt getrennt, nur Knochenspuren
      new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('modelle/zombie_hacken.glb').then((h) => {
        if (h.animations[0]) clips.set('hacken', h.animations[0]);
      }).catch(() => { /* ohne: Axtmann schlägt wie die anderen */ });
      // 13.12.: eigener Gang für den Koloss – Tripo-Vorlage „swagger“ auf dasselbe Skelett (breitbeinig, schwer). Der Clip trägt
      // Root Motion (Hüfte wandert ~2,3 m): linearen Trend der Hüftspur abziehen, das Wippen bleibt
      new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('modelle/zombie_stapfen.glb').then((h) => {
        const c = h.animations[0];
        if (!c) return;
        ohneWurzel(c);
        clips.set('stapfen', c);
      }).catch(() => { /* ohne: Koloss geht wie die anderen */ });
      // vorhandene Platzhalter ersetzen
      for (const [id, u] of this.liste) { this.loeschen(u); this.gruppe.remove(u.obj); this.liste.delete(id); }
      this.modellDa = true;
    }).catch((e) => { console.error('Zombie-Modell', e); this.modellDa = true; this.rieseDa = true; });
    // Axt für den Axtmann (Tripo, 12.12.): längste Achse nach z, Stielende = Griff, 0,95 m lang
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('modelle/zombie_axt.glb').then((g) => {
      const m = g.scene, h = new THREE.Group();
      m.quaternion.copy(hauptachsen(m)); h.add(m); h.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(h), gr = box.getSize(new THREE.Vector3());
      // dickes Ende (Blatt) liegt bei −z; gegriffen wird kurz vor dem Stielende (+z)
      m.position.set(-(box.min.x + gr.x * 0.5), -(box.min.y + gr.y * 0.5), -(box.min.z + gr.z * 0.88));
      h.scale.setScalar(0.95 / Math.max(gr.x, gr.y, gr.z));
      m.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
      this.axt = h;
      for (const u of this.liste.values()) if (u.art === 2) this.axtAnhaengen(u);
      // unsichtbare Vorlage in der Szene: das Vorwärmen am Ladebildschirm schaltet Verstecktes kurz sichtbar und übersetzt sie mit
      const vorlage = h.clone(); vorlage.visible = false; vorlage.position.set(0, -500, 0); this.gruppe.add(ruhtUnsichtbar(vorlage));
      this.axtDa = true;
    }).catch(() => { this.axtDa = true; /* ohne Axt: Axtmann nur dunkler */ });
  }

  /** Axt an den rechten Handknochen; die Knochen erben die Modellskalierung, daher hier gegenrechnen */
  /** 19.12. Abend: Schutzweste (Kasten am oberen Rücken-Knochen, vorn/hinten „POLIZEI“) und Dienstmütze am Kopf – einmal gebaute Teile, geteilt */
  private westeTeile?: { weste: THREE.BufferGeometry; mats: THREE.Material[]; muetze: THREE.Object3D; haut: THREE.Material };
  /** Hautweste je Modell nur einmal bauen (alle Polizisten teilen Skelett-Aufbau und Bindung) */
  private westeGeo = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry | null>();
  /** Rumpf-Dreiecke der Haut (Hauptknochen Wirbelsäule/Hüfte/Schlüsselbein, Höhe y0…y1 in Welt, ohne Arme) entlang der Normalen
   *  um ~2,5 cm aufgeblasen, mit eigener Planprojektion als UV (vorn linke, hinten rechte Texturhälfte). Je Hautgeometrie einmal. */
  private hautWeste(haut: THREE.SkinnedMesh, y0: number, y1: number, speicher = this.westeGeo, dicke = 0.025, arme = false): THREE.BufferGeometry | null {
    const alt = speicher.get(haut.geometry); if (alt !== undefined) return alt;
    const g = haut.geometry, pos = g.attributes.position, nor = g.attributes.normal, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
    if (!pos || !nor || !si || !sw) { speicher.set(g, null); return null; }
    haut.updateMatrixWorld(true);
    const namen = haut.skeleton.bones.map((b) => b.name), rumpf = /spine|waist|pelvis|hip|clavicle|neck/i, arm = /arm|hand|elbow|shoulder|finger|thumb/i;
    const n = pos.count, welt: THREE.Vector3[] = [], ok = new Uint8Array(n), v = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      haut.getVertexPosition(i, v); v.applyMatrix4(haut.matrixWorld); welt.push(v.clone());
      let best = 0, bi = 0, armAnteil = 0;
      for (let k = 0; k < 4; k++) { const wk = sw.getComponent(i, k), nm = namen[si.getComponent(i, k)] ?? ''; if (wk > best) { best = wk; bi = k; } if (arm.test(nm)) armAnteil += wk; }
      // arme (20.12., Koloss-Schulterplatten): Haut, die vor allem an Oberarm/Schlüsselbein hängt, statt Rumpf
      const haupt = namen[si.getComponent(i, bi)] ?? '';
      ok[i] = v.y >= y0 && v.y <= y1 && (arme ? /upperarm|clavicle/i.test(haupt) : rumpf.test(haupt) && armAnteil < 0.25) ? 1 : 0;
    }
    const idx = g.index, tri: number[] = [];
    const anz = idx ? idx.count : n;
    for (let t = 0; t < anz; t += 3) { const a = idx ? idx.getX(t) : t, b = idx ? idx.getX(t + 1) : t + 1, c = idx ? idx.getX(t + 2) : t + 2; if (ok[a] && ok[b] && ok[c]) tri.push(a, b, c); }
    if (tri.length < 300) { speicher.set(g, null); return null; }
    // Planprojektion im Raum des Zombies (Weltbox der Auswahl): u nach x (hinten gespiegelt, damit lesbar), v nach Höhe
    let xmin = 9, xmax = -9, mx = 0, mz = 0, k = 0;
    for (let i = 0; i < n; i++) if (ok[i]) { const w = welt[i]; xmin = Math.min(xmin, w.x); xmax = Math.max(xmax, w.x); mx += w.x; mz += w.z; k++; }
    mz /= k; mx = (xmin + xmax) / 2; const halb = Math.max(0.05, (xmax - xmin) / 2); // Mitte der Breite (Mittelwert lag links: Arme/Schultern ungleich verteilt)
    const neu = new THREE.BufferGeometry(), p2 = new Float32Array(n * 3), uv = new Float32Array(n * 2);
    const s = haut.matrixWorld.getMaxScaleOnAxis() || 1, auf = dicke / s; // 2,5 cm (Koloss-Panzer 4 cm) in Weltmaß
    const nl = new THREE.Vector3(), nw = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(haut.matrixWorld);
    for (let i = 0; i < n; i++) {
      nl.fromBufferAttribute(nor, i);
      p2[i * 3] = pos.getX(i) + nl.x * auf; p2[i * 3 + 1] = pos.getY(i) + nl.y * auf; p2[i * 3 + 2] = pos.getZ(i) + nl.z * auf;
      const w = welt[i]; nw.copy(nl).applyMatrix3(nm);
      const hinten = w.z - mz < 0 || nw.z < -0.3; // Modell schaut nach +z
      const ux = Math.max(-1, Math.min(1, (w.x - mx) / halb)) * 0.5; // −0,5 … 0,5
      uv[i * 2] = hinten ? 0.75 - ux * 0.5 : 0.25 + ux * 0.5;
      uv[i * 2 + 1] = Math.max(0, Math.min(1, (w.y - y0) / (y1 - y0)));
    }
    neu.setAttribute('position', new THREE.BufferAttribute(p2, 3));
    neu.setAttribute('normal', nor.clone()); neu.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    neu.setAttribute('skinIndex', si.clone()); neu.setAttribute('skinWeight', sw.clone());
    neu.setIndex(tri);
    speicher.set(g, neu);
    return neu;
  }
  private westeAnziehen(u: Untoter, innen: THREE.Object3D) {
    if (!this.westeTeile) {
      // 19.12. Abend: Textur für die Hautweste – linke Hälfte vorn, rechte hinten (u nach Planprojektion, v = Höhe von unten);
      // Schrift im oberen Drittel, Reflexstreifen darunter, unten Taschen angedeutet
      const c = document.createElement('canvas'); c.width = 512; c.height = 256;
      const x = c.getContext('2d')!; x.fillStyle = '#1b2433'; x.fillRect(0, 0, 512, 256);
      for (const [mx, gross] of [[128, 34], [384, 46]] as const) {
        x.fillStyle = '#e8ecf2'; x.font = `bold ${gross}px system-ui, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('POLIZEI', mx, 62);
        x.fillStyle = '#c9d63a'; x.fillRect(mx - 128, 104, 256, 12); // Reflexstreifen rundum
      }
      x.fillStyle = '#141a25'; for (const tx of [40, 150]) x.fillRect(tx, 160, 62, 52); // Taschen vorn unten
      x.strokeStyle = '#0e131b'; x.lineWidth = 3; x.beginPath(); x.moveTo(128, 0); x.lineTo(128, 256); x.stroke(); // Reißverschluss vorn
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      const stoff = new THREE.MeshStandardMaterial({ color: 0x1b2433, roughness: 0.85 }), schrift = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 });
      const m = new THREE.Group();
      const kappe = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.1, 0.075, 14), stoff); kappe.position.y = 0.0375; // reicht bis zum Boden des Bands
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.102, 0.102, 0.022, 14, 1, true), new THREE.MeshStandardMaterial({ color: 0xc9d63a, roughness: 0.6, side: THREE.DoubleSide })); // offener Ring: umgedreht sieht man innen den dunklen Stoff
      band.position.y = 0.012;
      const schirm = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.01, 0.07), new THREE.MeshStandardMaterial({ color: 0x0c0f14, roughness: 0.4 })); schirm.position.set(0, 0.002, 0.1);
      m.add(kappe, band, schirm);
      // Kastenflächen: +x, -x, +y, -y, +z (vorn), -z (hinten)
      this.westeTeile = { weste: new RoundedBoxGeometry(1, 1, 1, 2, 0.08), mats: [stoff, stoff, stoff, stoff, schrift, schrift], muetze: m, haut: new THREE.MeshStandardMaterial({ map: tex, roughness: 0.82 }) };
    }
    innen.updateMatrixWorld(true);
    let wa: THREE.Object3D | undefined, ne: THREE.Object3D | undefined, kopf: THREE.Object3D | undefined; const sp: THREE.Object3D[] = [];
    innen.traverse((b) => { if (!(b as THREE.Bone).isBone) return; if (b.name === 'Waist') wa = b; if (b.name === 'NeckTwist01') ne = b; if (/head$/i.test(b.name) && !kopf) kopf = b; if (/spine/i.test(b.name)) sp.push(b); });
    // zweiteilig (Probe polizist.cjs): oben mit Schrift an Spine02, unten an Spine01 – eine starre Weste bis zur Hüfte stand beim Rennen
    // (Rumpf vorgebeugt) wie ein Rucksack vom Rücken ab
    const oben = sp.find((b) => b.name === 'Spine02') ?? sp[sp.length - 1], unten = sp.find((b) => b.name === 'Spine01') ?? oben;
    if (!wa || !ne || !oben) return;
    const pw = wa.getWorldPosition(new THREE.Vector3()), pn = ne.getWorldPosition(new THREE.Vector3()), po = oben.getWorldPosition(new THREE.Vector3());
    const g = (ZOMBIE_ARTEN[POLIZIST]?.groesse ?? 1) * (ART_BILD[POLIZIST]?.breite ?? 1);
    // gemessen: Rumpf z −0,24…0,05 in Ruhelage
    const teil = (y0: number, y1: number, mats: THREE.Material | THREE.Material[], knochen: THREE.Object3D) => {
      const w = new THREE.Mesh(this.westeTeile!.weste, mats);
      w.scale.set(0.42 * g, Math.max(0.08, y1 - y0), 0.32 * g); w.position.set((pw.x + pn.x) / 2, (y0 + y1) / 2, (pw.z + pn.z) / 2 + 0.015); w.castShadow = true;
      innen.parent!.add(w); w.updateMatrixWorld(true); knochen.attach(w);
    };
    // 19.12. Abend: Weste als aufgeblasene Kopie der Rumpfhaut am selben Skelett – biegt sich mit (die Kästen standen beim Gehen
    // wie ein Rucksack ab, Probe polizist.cjs RENNEN=1). Rückfall auf die zwei Kästen, falls keine Haut gefunden wird.
    let haut: THREE.SkinnedMesh | undefined;
    innen.traverse((o) => { const s = o as THREE.SkinnedMesh; if (s.isSkinnedMesh && (!haut || s.geometry.attributes.position.count > haut.geometry.attributes.position.count)) haut = s; });
    const hg = haut && this.hautWeste(haut, pw.y - 0.07, pn.y - 0.05);
    if (haut && hg) {
      const w = new THREE.SkinnedMesh(hg, this.westeTeile.haut); wieHaut(w, haut);
      haut.parent!.add(w); w.bind(haut.skeleton, haut.bindMatrix);
    } else {
      const mitte = po.y - 0.06;
      teil(mitte, pn.y - 0.04, this.westeTeile.mats, oben);
      teil(pw.y - 0.06, mitte + 0.01, this.westeTeile.mats[0], unten);
    }
    if (kopf) {
      const k = this.westeTeile.muetze.clone(); k.scale.setScalar(g);
      k.position.set(pn.x, pn.y + 0.2 * g, pn.z + 0.01);
      innen.parent!.add(k); k.updateMatrixWorld(true); kopf.attach(k);
      u.muetze = { o: k };
    }
  }

  /** 20.12.: Koloss sah im Bild aus wie ein aufgeblasener Schlurfer (`runde27/zombiehoehe.png`). Jetzt: Panzer aus vernieteten
   *  Rostblechen über dem Rumpf (aufgeblasene Rumpfhaut wie die Polizeiweste, biegt sich mit) und glühende Augen. */
  private kolossTeile?: { haut: THREE.Material; auge: THREE.Mesh };
  private kolossGeo = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry | null>();
  private kolossSchulter = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry | null>();
  private kolossRuesten(innen: THREE.Object3D) {
    if (!this.kolossTeile) {
      const c = document.createElement('canvas'); c.width = 512; c.height = 256;
      const x = c.getContext('2d')!;
      let s = 11; const z = () => ((s = (s * 16807) % 2147483647) / 2147483647);
      x.fillStyle = '#26211c'; x.fillRect(0, 0, 512, 256);
      // Bleche: je Hälfte (vorn/hinten) ein Raster schiefer Platten, Rost fleckig, Kanten dunkel, Nieten hell
      for (const h0 of [0, 256]) for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) {
        const bx = h0 + 6 + k * 82 + (z() - 0.5) * 10, by = 8 + r * 80 + (z() - 0.5) * 10, bw = 78 + z() * 12, bh = 72 + z() * 10;
        // v2 (Bild blatt_v1: las sich als orange Schwimmweste): Grundton graues Stahlblech, Rost nur fleckig, Schrammen hell
        const ton = 62 + z() * 26;
        x.fillStyle = `rgb(${ton + 6},${ton + 2},${ton - 4})`; x.fillRect(bx, by, bw, bh);
        for (let f = 0; f < 7; f++) { x.fillStyle = `rgba(${95 + z() * 40},${48 + z() * 22},${22 + z() * 10},${0.35 + z() * 0.35})`; x.beginPath(); x.ellipse(bx + z() * bw, by + z() * bh, 4 + z() * 16, 3 + z() * 10, z() * 3, 0, 6.3); x.fill(); }
        x.strokeStyle = 'rgba(170,165,155,0.5)'; x.lineWidth = 1.2; for (let f = 0; f < 4; f++) { const sx = bx + z() * bw, sy = by + z() * bh; x.beginPath(); x.moveTo(sx, sy); x.lineTo(sx + (z() - 0.5) * 30, sy + (z() - 0.5) * 14); x.stroke(); }
        x.strokeStyle = '#1c130e'; x.lineWidth = 4; x.strokeRect(bx, by, bw, bh);
        x.fillStyle = '#8f8a80'; for (const [nx, ny] of [[6, 6], [bw - 6, 6], [6, bh - 6], [bw - 6, bh - 6]]) { x.beginPath(); x.arc(bx + nx, by + ny, 3.2, 0, 6.3); x.fill(); }
      }
      // Gurt quer über die Brust (vorn) und Schweißnaht
      x.strokeStyle = '#3b2616'; x.lineWidth = 18; x.beginPath(); x.moveTo(10, 30); x.lineTo(246, 220); x.stroke();
      x.strokeStyle = '#6b5a48'; x.lineWidth = 3; x.beginPath(); x.moveTo(10, 30); x.lineTo(246, 220); x.stroke();
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      const auge = new THREE.Mesh(new THREE.SphereGeometry(0.0115, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.12, 0.04).multiplyScalar(3), toneMapped: false }));
      this.kolossTeile = { haut: new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, metalness: 0.6 }), auge };
    }
    innen.updateMatrixWorld(true);
    let wa: THREE.Object3D | undefined, ne: THREE.Object3D | undefined, kopf: THREE.Object3D | undefined;
    innen.traverse((b) => { if (!(b as THREE.Bone).isBone) return; if (b.name === 'Waist') wa = b; if (b.name === 'NeckTwist01') ne = b; if (/head$/i.test(b.name) && !kopf) kopf = b; });
    if (!wa || !ne) return;
    const pw = wa.getWorldPosition(new THREE.Vector3()), pn = ne.getWorldPosition(new THREE.Vector3());
    let haut: THREE.SkinnedMesh | undefined;
    innen.traverse((o) => { const s = o as THREE.SkinnedMesh; if (s.isSkinnedMesh && (!haut || s.geometry.attributes.position.count > haut.geometry.attributes.position.count)) haut = s; });
    const hg = haut && this.hautWeste(haut, pw.y - 0.02, pn.y - 0.02, this.kolossGeo, 0.04);
    if (haut && hg) {
      const w = new THREE.SkinnedMesh(hg, this.kolossTeile.haut); wieHaut(w, haut);
      haut.parent!.add(w); w.bind(haut.skeleton, haut.bindMatrix);
    }
    // Augen an den Augenknochen (L_Eye/R_Eye), etwas vor die Augenhöhle; Rückfall: geschätzt vom Kopfknochen aus (Probe koloss/b_kopf_mark.png)
    const g = ZOMBIE_ARTEN[3]?.groesse ?? 1;
    const augen: THREE.Object3D[] = []; innen.traverse((b) => { if ((b as THREE.Bone).isBone && /^[LR]_Eye$/.test(b.name)) augen.push(b); });
    const pk = kopf?.getWorldPosition(new THREE.Vector3());
    const lagen = augen.length === 2 ? augen.map((b) => b.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0, Number((globalThis as any).__augeZ ?? 0.018) * g)))
      : pk ? [-1, 1].map((sx) => new THREE.Vector3(pk.x + sx * 0.03 * g, pk.y + 0.05 * g, pk.z + 0.14 * g)) : [];
    lagen.forEach((p, i) => {
      const a = this.kolossTeile!.auge.clone(); a.scale.setScalar(g); a.position.copy(p);
      innen.parent!.add(a); a.updateMatrixWorld(true); (augen[i] ?? kopf)!.attach(a);
    });
    // Schulterplatten: Haut an Oberarm/Schlüsselbein oberhalb der Achsel, 5 cm aufgedickt
    if (haut) {
      const sg = this.hautWeste(haut, pn.y - 0.2 * g, pn.y + 0.06 * g, this.kolossSchulter, 0.05, true);
      if (sg) { const w = new THREE.SkinnedMesh(sg, this.kolossTeile.haut); wieHaut(w, haut); haut.parent!.add(w); w.bind(haut.skeleton, haut.bindMatrix); }
    }
  }

  /** 20.12.: Bläher war in der Reihe nur „breiter, gelbgrüner Schlurfer“ (`runde27/arten_reihe.png`) – jetzt Beulen und Adern über
   *  Bauch und Brust, die giftig gelbgrün leuchten und pulsieren (er platzt beim Tod). Dünne Hautschicht (1,2 cm), sonst durchsichtig. */
  private beulenMat?: THREE.MeshStandardMaterial;
  private beulenGeo = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry | null>();
  private beulenZeit = 0;
  private beulenSetzen(innen: THREE.Object3D) {
    if (!this.beulenMat) {
      const c = document.createElement('canvas'); c.width = 512; c.height = 256;
      const x = c.getContext('2d')!; let s = 23; const z = () => ((s = (s * 16807) % 2147483647) / 2147483647);
      x.clearRect(0, 0, 512, 256);
      // Adern: dunkelgrüne verzweigte Linien
      x.strokeStyle = 'rgba(40,70,20,0.75)'; x.lineCap = 'round';
      for (let k = 0; k < 26; k++) { let px = z() * 512, py = z() * 256; x.lineWidth = 1.5 + z() * 2.5; x.beginPath(); x.moveTo(px, py); for (let j = 0; j < 5; j++) { px += (z() - 0.5) * 50; py += (z() - 0.5) * 40; x.lineTo(px, py); } x.stroke(); }
      // Beulen: runde Blasen, innen hell gelbgrün, Rand dunkler; vorn (linke Hälfte) mehr, um den Bauch (unten) dichter
      for (let k = 0; k < 46; k++) {
        const vorn = k < 30, bx = (vorn ? 0 : 256) + 20 + z() * 216, by = 30 + Math.pow(z(), 0.6) * 210, r = 5 + z() * 13;
        const gr = x.createRadialGradient(bx - r * 0.3, by - r * 0.3, 1, bx, by, r);
        gr.addColorStop(0, 'rgba(235,255,140,1)'); gr.addColorStop(0.55, 'rgba(170,215,60,0.95)'); gr.addColorStop(1, 'rgba(70,95,25,0.0)');
        x.fillStyle = gr; x.beginPath(); x.arc(bx, by, r, 0, 6.3); x.fill();
      }
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      this.beulenMat = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: new THREE.Color(0.75, 1.0, 0.2), emissiveIntensity: 0.8, transparent: true, alphaTest: 0.05, depthWrite: false, roughness: 0.35 });
    }
    innen.updateMatrixWorld(true);
    let wa: THREE.Object3D | undefined, ne: THREE.Object3D | undefined, haut: THREE.SkinnedMesh | undefined;
    innen.traverse((o) => { if (o.name === 'Waist') wa = o; if (o.name === 'NeckTwist01') ne = o; const sk = o as THREE.SkinnedMesh; if (sk.isSkinnedMesh && (!haut || sk.geometry.attributes.position.count > haut.geometry.attributes.position.count)) haut = sk; });
    if (!wa || !ne || !haut) return;
    const pw = wa.getWorldPosition(new THREE.Vector3()), pn = ne.getWorldPosition(new THREE.Vector3());
    const hg = this.hautWeste(haut, pw.y - 0.12, pn.y - 0.06, this.beulenGeo, 0.012);
    if (!hg) return;
    const w = new THREE.SkinnedMesh(hg, this.beulenMat); wieHaut(w, haut); w.renderOrder = 2;
    haut.parent!.add(w); w.bind(haut.skeleton, haut.bindMatrix);
  }

  /** 20.12.: Läufer (schnell) war nur am blassen Ton zu erkennen – jetzt zerrissenes Neon-Laufshirt mit Startnummer vom Stadtlauf,
   *  über dem Hemd (aufgedickte Rumpfhaut wie die Polizeiweste), Ränder ausgefranst (Alpha) */
  private laufMat?: THREE.MeshStandardMaterial;
  private laufGeo = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry | null>();
  private laufshirtAnziehen(innen: THREE.Object3D) {
    if (!this.laufMat) {
      const c = document.createElement('canvas'); c.width = 512; c.height = 256;
      const x = c.getContext('2d')!; let s = 41; const z = () => ((s = (s * 16807) % 2147483647) / 2147483647);
      x.clearRect(0, 0, 512, 256);
      for (const h0 of [0, 256]) {
        // Shirt: Neongelb mit dunklen Schmutzflecken, unten ausgefranst (Zacken), Seitenstreifen
        x.fillStyle = '#c8e62a'; x.beginPath(); x.moveTo(h0, 256); for (let k = 0; k <= 16; k++) x.lineTo(h0 + k * 16, 34 + z() * 26); x.lineTo(h0 + 256, 256); x.closePath(); x.fill();
        x.globalCompositeOperation = 'source-atop';
        for (let f = 0; f < 14; f++) { x.fillStyle = `rgba(${60 + z() * 50},${40 + z() * 30},20,${0.25 + z() * 0.35})`; x.beginPath(); x.ellipse(h0 + z() * 256, 60 + z() * 196, 6 + z() * 22, 4 + z() * 14, z() * 3, 0, 6.3); x.fill(); }
        x.fillStyle = 'rgba(110,20,15,0.55)'; for (let f = 0; f < 5; f++) { x.beginPath(); x.ellipse(h0 + z() * 256, 120 + z() * 130, 4 + z() * 10, 3 + z() * 16, 0, 0, 6.3); x.fill(); }
        x.fillStyle = '#1d2a6a'; x.fillRect(h0, 60, 14, 196); x.fillRect(h0 + 242, 60, 14, 196);
        // Startnummer: weißes Feld, schief, eine Ecke abgerissen
        x.save(); x.translate(h0 + 128, 150); x.rotate((z() - 0.5) * 0.15);
        x.fillStyle = '#f1efe8'; x.beginPath(); x.moveTo(-62, -40); x.lineTo(62, -40); x.lineTo(62, 22); x.lineTo(44, 40); x.lineTo(-62, 40); x.closePath(); x.fill();
        x.fillStyle = '#c0281e'; x.fillRect(-62, -40, 124, 14);
        x.fillStyle = '#f1efe8'; x.font = 'bold 10px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('STADTLAUF GÖTTINGEN', 0, -33);
        x.fillStyle = '#16181c'; x.font = 'bold 44px system-ui, sans-serif'; x.fillText(h0 ? '742' : '742', 0, 8);
        x.restore();
        x.globalCompositeOperation = 'source-over';
      }
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      this.laufMat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.4, roughness: 0.75 });
    }
    innen.updateMatrixWorld(true);
    let wa: THREE.Object3D | undefined, ne: THREE.Object3D | undefined, haut: THREE.SkinnedMesh | undefined;
    innen.traverse((o) => { if (o.name === 'Waist') wa = o; if (o.name === 'NeckTwist01') ne = o; const sk = o as THREE.SkinnedMesh; if (sk.isSkinnedMesh && (!haut || sk.geometry.attributes.position.count > haut.geometry.attributes.position.count)) haut = sk; });
    if (!wa || !ne || !haut) return;
    const pw = wa.getWorldPosition(new THREE.Vector3()), pn = ne.getWorldPosition(new THREE.Vector3());
    const hg = this.hautWeste(haut, pw.y - 0.1, pn.y - 0.03, this.laufGeo, 0.014);
    if (!hg) return;
    const w = new THREE.SkinnedMesh(hg, this.laufMat); wieHaut(w, haut);
    haut.parent!.add(w); w.bind(haut.skeleton, haut.bindMatrix);
  }

  /** 20.12.: Schreier war still nur am Rotton zu erkennen – jetzt ein zerschrammtes Megafon (weiß-rot) in der rechten Hand.
   *  Lage in der Bindepose in Weltrichtungen gebaut (Trichter nach vorn, Griff in der Faust), dann an den Handknochen gehängt. */
  /** 20.12.: beim Schrei (1,6 s) den rechten Arm per zweigliedriger CCD-IK zum Mund führen – Knochenachsen der Tripo-Skelette sind
   *  beliebig, deshalb alles in Weltrichtungen; Ergebnis mit dem Clip überblendet (rein 0,25 s, raus 0,4 s) */
  private ikA = new THREE.Vector3(); private ikB = new THREE.Vector3(); private ikC = new THREE.Vector3(); private ikZiel = new THREE.Vector3();
  private ikQ = new THREE.Quaternion(); private ikQ2 = new THREE.Quaternion(); private ikAlt = [new THREE.Quaternion(), new THREE.Quaternion()];
  private megafonAnMund(u: Untoter, blick: number) {
    const a = this.uhr - u.schreiT!;
    if (a > 1.6 || u.jetzt === 'schlagen') { u.schreiT = undefined; return; } // beim Schlag sofort aus, sonst hält er das Megafon statt zuzuschlagen
    const w = Math.min(1, a / 0.25, (1.6 - a) / 0.4);
    const [ober, unter, hand, kopf, hals] = u.armKette!;
    u.obj.updateMatrixWorld(true);
    const pk = kopf.getWorldPosition(this.ikA), ph = hals.getWorldPosition(this.ikB), e = pk.distanceTo(ph) || 0.12;
    this.ikZiel.set(Math.sin(blick), 0, -Math.cos(blick)).multiplyScalar(e * 1.5).add(pk); this.ikZiel.y -= e * 0.45;
    this.ikAlt[0].copy(ober.quaternion); this.ikAlt[1].copy(unter.quaternion);
    for (let it = 0; it < 3; it++) for (const b of [unter, ober]) {
      hand.updateWorldMatrix(true, false);
      const pj = b.getWorldPosition(this.ikA), pe = hand.getWorldPosition(this.ikB);
      const v1 = pe.sub(pj).normalize(), v2 = this.ikC.copy(this.ikZiel).sub(pj).normalize();
      this.ikQ.setFromUnitVectors(v1, v2);
      b.getWorldQuaternion(this.ikQ2); this.ikQ.multiply(this.ikQ2);           // neue Weltdrehung
      b.parent!.getWorldQuaternion(this.ikQ2).invert(); b.quaternion.copy(this.ikQ2.multiply(this.ikQ));
    }
    // Hand drehen, bis der Trichter (+z des Megafons) nach vorn und leicht nach oben zeigt
    const m = u.obj.userData.megafon as THREE.Object3D | undefined;
    const handAlt = this.ikQ2.copy(hand.quaternion).clone();
    if (m) {
      m.updateWorldMatrix(true, false);
      const achse = m.getWorldDirection(this.ikA), vorn = this.ikC.set(Math.sin(blick), 0.25, -Math.cos(blick)).normalize();
      this.ikQ.setFromUnitVectors(achse, vorn);
      const hw = hand.getWorldQuaternion(new THREE.Quaternion());
      this.ikQ.multiply(hw);
      hand.quaternion.copy(hand.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(this.ikQ));
    }
    ober.quaternion.slerpQuaternions(this.ikAlt[0], ober.quaternion.clone(), w);
    unter.quaternion.slerpQuaternions(this.ikAlt[1], unter.quaternion.clone(), w);
    hand.quaternion.slerpQuaternions(handAlt, hand.quaternion.clone(), w);
  }

  /** 20.12.: Spielzeit für die Schrei-Pose (nicht performance.now: Proben laufen schneller als echt) */
  private uhr = 0;
  private megafon?: THREE.Group;
  private megafonAnhaengen(u: Untoter, innen: THREE.Object3D) {
    if (!this.megafon) {
      const g = new THREE.Group();
      const weiss = new THREE.MeshStandardMaterial({ color: 0xd8d4c8, roughness: 0.55 }), rot = new THREE.MeshStandardMaterial({ color: 0xb8261c, roughness: 0.5 }), dunkel = new THREE.MeshStandardMaterial({ color: 0x1c1c1e, roughness: 0.7 });
      const trichter = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.035, 0.2, 16, 1, true), weiss); trichter.material.side = THREE.DoubleSide; trichter.rotation.x = Math.PI / 2; trichter.position.z = 0.1;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.008, 6, 16), rot); ring.position.z = 0.2;
      const koerper = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.12, 12), rot); koerper.rotation.x = Math.PI / 2; koerper.position.z = -0.05;
      const griff = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.1, 0.035), dunkel); griff.position.set(0, -0.06, -0.04); griff.rotation.x = 0.25;
      g.add(trichter, ring, koerper, griff);
      this.megafon = g;
    }
    let hand: THREE.Object3D | undefined;
    innen.traverse((b) => { if ((b as THREE.Bone).isBone && b.name === 'R_Hand') hand = b; });
    if (!hand) return;
    const kette: THREE.Object3D[] = [];
    for (const n of ['R_Upperarm', 'R_Forearm', 'R_Hand', 'Head', 'NeckTwist01']) { let b: THREE.Object3D | undefined; innen.traverse((o) => { if (o.name === n && !b) b = o; }); if (b) kette.push(b); }
    if (kette.length === 5) u.armKette = kette;
    innen.updateMatrixWorld(true);
    const ph = hand.getWorldPosition(new THREE.Vector3());
    const gr = (ZOMBIE_ARTEN[SCHREIER]?.groesse ?? 1);
    const m = this.megafon.clone(); m.scale.setScalar(gr);
    // Griff in der Faust: Gruppe so verschieben, dass der Griff auf dem Handknochen sitzt; Trichter zeigt nach vorn (+z des Modells)
    const dreh = Number((globalThis as any).__megaDreh ?? 0);
    m.rotation.set(dreh, 0, 0);
    m.position.set(ph.x, ph.y + 0.06 * gr, ph.z + 0.04 * gr);
    innen.parent!.add(m); m.updateMatrixWorld(true); hand.attach(m);
    u.obj.userData.megafon = m;
  }

  private axtAnhaengen(u: Untoter) {
    if (!this.axt || u.obj.userData.axt) return;
    let hand: THREE.Object3D | null = null, notfall: THREE.Object3D | null = null;
    u.obj.traverse((b) => {
      if (!(b as THREE.Bone).isBone) return;
      if (/right.*hand$|hand.*r$|r.?hand$/i.test(b.name) && !hand) hand = b;
      else if (/hand$/i.test(b.name)) notfall = b;
    });
    const knochen = (hand ?? notfall) as THREE.Object3D | null;
    if (!knochen) return;
    u.obj.updateMatrixWorld(true);
    const ws = knochen.getWorldScale(new THREE.Vector3()), os = u.obj.getWorldScale(new THREE.Vector3());
    const a = this.axt.clone();
    a.scale.multiplyScalar(os.y / ws.y);
    a.rotation.set(AXT_DREHUNG[0], AXT_DREHUNG[1], AXT_DREHUNG[2]);
    knochen.add(a); u.obj.userData.axt = a;
  }

  /** Riese (19.12. Abend): zwei glühende Augen am Kopf und ein verbogener Eisenträger (Doppel-T, rostig) in der rechten Hand */
  private rieseAusstatten(u: Untoter, innen: THREE.Object3D) {
    let kopf: THREE.Object3D | null = null, hand: THREE.Object3D | null = null, links: THREE.Object3D | null = null;
    innen.traverse((b) => {
      if (!(b as THREE.Bone).isBone) return;
      if (/head$/i.test(b.name) && !kopf) kopf = b;
      if (/right.*hand$|hand.*r$|r.?hand$/i.test(b.name) && !hand) hand = b;
      if (/left.*hand$|hand.*l$|l.?hand$/i.test(b.name) && !links) links = b;
    });
    innen.updateMatrixWorld(true);
    // Lagen in der Ruhepose aus Weltrichtungen bestimmen (Knochen-Achsen des Tripo-Skeletts sind beliebig gedreht):
    // vorn = +x der Modellgruppe innen, oben = +y; danach in Knochen-Koordinaten umrechnen, damit alles mitläuft
    const vorn = new THREE.Vector3(1, 0, 0).transformDirection(innen.matrixWorld), oben = new THREE.Vector3(0, 1, 0), seite = new THREE.Vector3().crossVectors(vorn, oben).normalize();
    const g = innen.getWorldScale(new THREE.Vector3()).y;
    const aug = new THREE.MeshBasicMaterial({ color: 0xff4a18 }); u.augMat = aug;
    // eigenes Modell (19.12. Abend): glühende Augen an den Augenknochen des Skeletts, leicht vor die Augenhöhle gesetzt –
    // die festen Versätze unten passen nur zum Zombiekopf (am Riesenmodell saßen die Kugeln auf der Stirn)
    const augenKn: THREE.Object3D[] = [];
    if (u.vorlage) innen.traverse((b) => { if ((b as THREE.Bone).isBone && /^[LR]_Eye$/.test(b.name)) augenKn.push(b); });
    if (augenKn.length === 2) {
      for (const b of augenKn) {
        const bs = b.getWorldScale(new THREE.Vector3()).y, m = new THREE.Mesh(new THREE.SphereGeometry(0.02 * g / bs, 8, 6), aug);
        const p = b.getWorldPosition(new THREE.Vector3()).addScaledVector(vorn, 0.018 * g);
        m.position.copy(b.worldToLocal(p)); b.add(m);
      }
      u.augen = true;
    } else if (kopf) {
      const k = kopf as THREE.Object3D, kw = k.getWorldPosition(new THREE.Vector3()), ks = k.getWorldScale(new THREE.Vector3()).y;
      for (const q of [-1, 1]) {
        const m = new THREE.Mesh(new THREE.SphereGeometry(0.021 * g / ks, 8, 6), aug);
        const p = kw.clone().addScaledVector(vorn, 0.142 * g).addScaledVector(oben, 0.07 * g).addScaledVector(seite, q * 0.033 * g);
        m.position.copy(k.worldToLocal(p)); k.add(m);
      }
      u.augen = true;
    }
    if (hand) {
      const h = hand as THREE.Object3D, hs = h.getWorldScale(new THREE.Vector3()).y, s = g / hs;
      const mat = new THREE.MeshStandardMaterial({ color: 0x4a3a32, roughness: 0.85, metalness: 0.55 });
      const tr = new THREE.Group();
      // Doppel-T entlang y: zwei Flansche (breit in x, dünn in z) und der Steg dazwischen (dünn in x, tief in z); Griff am oberen Ende
      const L = 1.15, b = 0.1, st = 0.018, hoch = 0.12;
      for (const [w, d, z] of [[b, st, hoch / 2], [b, st, -hoch / 2], [st, hoch, 0]] as const) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w * s, L * s, d * s), mat);
        m.position.set(0, -L * 0.42 * s, z * s); tr.add(m);
      }
      // Weltlage in der Ruhepose: hängt nach unten, leicht nach vorn gekippt, Profil quer zur Laufrichtung
      const qw = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(seite, oben, vorn.clone().negate()))
        .premultiply(new THREE.Quaternion().setFromAxisAngle(seite, -0.25));
      tr.quaternion.copy(h.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(qw));
      h.add(tr);
    }
    if (links) {
      // derselbe Brocken wie im Flug (Maß in Weltmetern: Knochenmaß herausrechnen), etwas vor der Handfläche
      const h = links as THREE.Object3D, s = 1 / h.getWorldScale(new THREE.Vector3()).y;
      const b = new THREE.Mesh(this.brockenGeo, this.brockenMat); b.castShadow = true; b.scale.setScalar(s);
      const p = h.getWorldPosition(new THREE.Vector3()).addScaledVector(vorn, 0.12 * g).addScaledVector(oben, -0.05 * g);
      b.position.copy(h.worldToLocal(p)); b.visible = false; h.add(b); u.handBrocken = b;
    }
  }

  private toenen(obj: THREE.Object3D, art: number, id: number) {
    const tn = ART_BILD[art]?.toene ?? [[1, 1, 1]];
    const ti = id % tn.length, schl = `${art}:${ti}`;
    if (art === 0 && ti === 0) return;
    let karte = this.toene.get(schl);
    if (!karte) { karte = new Map(); this.toene.set(schl, karte); }
    obj.traverse((o) => {
      const me = o as THREE.Mesh;
      if (!me.isMesh) return;
      const alt = me.material as THREE.Material;
      let neu = karte!.get(alt);
      if (!neu) {
        neu = imLaternenlicht(alt.clone());
        if ((neu as THREE.MeshStandardMaterial).color) (neu as THREE.MeshStandardMaterial).color.multiply(new THREE.Color(...tn[ti]));
        karte!.set(alt, neu);
      }
      me.material = neu;
    });
  }

  /** Probe: Handbahn eines Clips abtasten (Zeit, je Hand x/y/z in Modellmetern) – für den Trefferzeitpunkt des Schlags */
  handbahn(c: Clip, n = 60, riese = false) {
    const v = riese ? this.rieseVorlage : this.vorlage;
    const clip = v?.clips.get(c);
    if (!v || !clip) return null;
    const o = skelettKlon(v.szene), m = new THREE.AnimationMixer(o);
    m.clipAction(clip).play();
    const haende: THREE.Object3D[] = [];
    o.traverse((b) => { if ((b as THREE.Bone).isBone && /hand$/i.test(b.name)) haende.push(b); });
    const p = new THREE.Vector3(), aus: number[][] = [];
    for (let i = 0; i <= n; i++) {
      m.setTime((clip.duration * i) / n); o.updateMatrixWorld(true);
      aus.push([+((clip.duration * i) / n).toFixed(2), ...haende.flatMap((h) => { h.getWorldPosition(p); return [+p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2)]; })]);
    }
    return { namen: haende.map((h) => h.name), dauer: clip.duration, aus };
  }

  /** Server meldet einen Biss dieses Zombies: Clip auf den Trefferzeitpunkt ziehen (Bild läuft 110 ms hinterher) */
  biss(id: number) {
    const u = this.liste.get(id);
    if (u) { u.seit = -this.achse.verzug / 1000; u.bissZeit = performance.now(); }
  }

  /** 20.12.: Server-Takt, in dem die Zombies gerade gezeigt werden */
  sichtTick = 0;
  /** 20.12. (`notizen/zombieuebersetzen.cjs`: eine Art, die zum ersten Mal nah auftauchte, übersetzte 0–3 Programme, alle Arten zusammen 11 –
   *  mitten im Spiel, meist im Kampf): beim Einlaufen hinter dem Ladebildschirm je Art einen Zombie vor die Kamera stellen. Danach aus der
   *  Gruppe, aber nicht entsorgen (sonst gibt three die Programme wieder frei). false, solange das Modell noch nicht geladen ist. */
  private warm: Untoter[] = [];
  vorwaermen(kamera: THREE.Camera): boolean {
    if (!this.vorlage) return false;
    if (this.warm.length) return true;
    const n = ZOMBIE_ARTEN.length;
    for (let art = 0; art < n; art++) {
      const u = this.neu(art, 900000 + art);
      u.obj.position.copy(new THREE.Vector3((art - n / 2) * 1.2, -1.6, -7).applyQuaternion(kamera.quaternion).add(kamera.position));
      this.spielen(u, 'gehen'); u.mixer?.update(0.016);
      this.gruppe.add(u.obj); this.warm.push(u);
    }
    return true;
  }
  vorwaermenEnde() { for (const u of this.warm) this.gruppe.remove(u.obj); }

  /** 20.12. abends: Zeitachse aus dem Server-Takt; ohne Schwankung wie bisher 110 ms, bei Schwankung bis 260 ms (taktachse.ts) */
  private achse = new TaktAchse(VERZUG, 260, 1.65, VERZUG, 66);
  private letzteAnkunft?: number;
  get verzug() { return this.achse.verzug; }
  stand(s: Stand) {
    let vor: Stand | undefined = this.verlauf[this.verlauf.length - 1];
    if (vor && s.tick < vor.tick) { this.achse.neu(); vor = undefined; this.letzteAnkunft = undefined; } // neue Runde
    const ankunft = s.zeit;
    this.verlauf.push({ ...s, zeit: this.achse.einordnen(s.tick, ankunft, vor?.zeit, this.letzteAnkunft) });
    this.letzteAnkunft = ankunft;
    if (this.verlauf.length > 30) this.verlauf.shift();
  }

  private neu(art: number, id: number): Untoter {
    if (!this.vorlage) {
      const p = this.platzhalter.clone(); const g = ZOMBIE_ARTEN[art]?.groesse ?? 1; p.scale.set(g * (ART_BILD[art]?.breite ?? 1), g, g * (ART_BILD[art]?.breite ?? 1));
      return { obj: p, aktionen: new Map(), gesehen: 0, phase: Math.random() * 6, liegen: 0, kipp: 0, art };
    }
    const eigen = art === RIESE && this.rieseVorlage ? this.rieseVorlage : null;
    const innen = skelettKlon((eigen ?? this.vorlage).szene);
    // Größe und Breite der Art in einer eigenen Gruppe (obj selbst wird gedreht/gekippt)
    const g = ZOMBIE_ARTEN[art]?.groesse ?? 1, br = eigen ? 1 : ART_BILD[art]?.breite ?? 1;
    innen.scale.set(g * br, g, g * br);
    // Das Tripo-Modell schaut in Ruhelage entlang +x (Rumpf x ±0,13, Arme z ±0,5), alles andere hier nimmt +z als vorn an –
    // ohne diese Drehung liefen alle Zombies seit dem 9.12. um 90° verdreht seitwärts (13.12. aufgefallen, `runde24/ichblick`)
    innen.rotation.y = eigen ? eigen.dreh : -Math.PI / 2;
    if (!eigen) this.toenen(innen, art, id);
    const obj = ruhtUnsichtbar(new THREE.Group()); obj.add(innen);
    const mixer = new THREE.AnimationMixer(obj);
    const aktionen = new Map<Clip, THREE.AnimationAction>();
    const clipsHier = eigen ? new Map([...this.vorlage.clips, ...eigen.clips]) : this.vorlage.clips;
    for (const [n, c] of clipsHier) {
      const a = mixer.clipAction(c);
      if (n === 'fallen') { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
      aktionen.set(n, a);
    }
    const u: Untoter = { obj, mixer, aktionen, gesehen: 0, phase: Math.random() * 6, liegen: 0, kipp: Math.random() < 0.5 ? 1 : -1, art, ...(eigen ? { vorlage: eigen } : {}) };
    if (art === RIESE) this.rieseAusstatten(u, innen);
    if (art === 3 || art === RIESE) {
      let wa: THREE.Object3D | undefined, ne: THREE.Object3D | undefined;
      innen.traverse((b) => { if (b.name === 'Waist') wa = b; if (b.name === 'NeckTwist01') ne = b; });
      if (wa) u.beuge = [wa, ne];
    }
    if (art === BLAEHER) {
      const sp: THREE.Object3D[] = [];
      // 13.12.: Hüfte „Waist“ aufblähen (Bauch unter dem Brustkorb), Spine01 gleicht aus, damit Brust/Arme normal bleiben
      let wa: THREE.Object3D | undefined;
      innen.traverse((b) => { if (b.name === 'Waist') wa = b; if ((b as THREE.Bone).isBone && /spine/i.test(b.name)) sp.push(b); });
      if (wa && sp.length) {
        u.bauch = [wa, sp[0]];
        // 23.12.: Skalieren allein wölbt vorn und hinten gleich → Hüftknochen nach vorn und unten rücken (der Wanst hängt), der Knochen darüber gleicht aus,
        // damit Brust und Arme bleiben. Einmal beim Aufbau genügt: kein Clip verschiebt diese beiden Knochen (nur Hip hat eine Positionsspur)
        wa.position.x += BAUCH.vor; wa.position.y -= BAUCH.runter; sp[0].position.x -= BAUCH.vor / BAUCH.tief; sp[0].position.y += BAUCH.runter;
      }
      else if (sp.length) u.bauch = sp.length > 1 ? [sp[0], sp[sp.length - 1]] : [sp[0]];
    }
    if (art === BLAEHER) this.beulenSetzen(innen);
    if (art === 1) this.laufshirtAnziehen(innen);
    if (art === SCHREIER) this.megafonAnhaengen(u, innen);
    if (art === 2) this.axtAnhaengen(u);
    if (art === POLIZIST) this.westeAnziehen(u, innen);
    if (art === 3) this.kolossRuesten(innen);
    this.sparsam(u, id);
    return u;
  }

  /** 23.12. (Messung a156fc57: Knochentexturen 2 % der Bildzeit, dazu der Szenen-Durchlauf): solange `ruht` gesetzt ist, überspringt three
   *  Matrizen und Knochen dieses Zombies – die Textur auf der Grafikkarte bleibt, wie sie ist. Weste, Panzer, Shirt teilen das Skelett der Haut. */
  private sparsam(u: Untoter, id: number) {
    u.streu = [0, 1, 2, 3, 4].map((k) => streuung(id, k));
    const alt = u.obj.updateMatrixWorld;
    u.obj.updateMatrixWorld = function (erzwingen?: boolean) { if (!u.ruht) alt.call(this, erzwingen); };
    // Knochen: Mixer und Haltungen schreiben nur die Quaternion; den Euler-Abgleich dazu (`setFromRotationMatrix` je Knochen und Bild)
    // liest hier niemand – abgeschaltet, das bezahlt die Gedränge-Haltung (CPU-Profil 23.12., werkzeug/proben/gedraenge.cjs PROFIL=1)
    const still = () => {};
    u.obj.traverse((o) => { if ((o as THREE.Bone).isBone) o.quaternion._onChange(still); });
    // 25.12.: Knochen ohne Haut nicht rechnen, und der Zeichner läuft die Knochen gar nicht erst ab (`sparen.ts`)
    knochenSparen(u.obj, () => u.ruht === true); knochenVerbergen(u.obj);
    u.obj.traverse((o) => { if (o.castShadow) (u.wirft ??= []).push(o); });
  }

  /** 23.12. Gedränge: Lagen des neuesten Server-Stands bis 50 m um die Kamera, Ergebnis je Zombie-Nummer in `gd` */
  private gdTick = -1; private gdLagen: Lage[] = []; private gd = new Map<number, Gedraenge>();
  private bildNr = 0; private blickFeld = new THREE.Frustum();
  /** 25.12.: Schatten nur, wo er zu sehen ist (`schattenNoetig`): Richtung zur Sonne setzt haupt je Bild, `schattenWeit` je Gerät */
  readonly licht = new THREE.Vector3(0, 1, 0); schattenWeit = Infinity; private schattenFeld = new THREE.Frustum();
  private schattenSetzen(u: Untoter, d: number) {
    const an = schattenNoetig(u.obj.position, 2 * (ZOMBIE_ARTEN[u.art]?.groesse ?? 1), this.licht, this.schattenFeld, d, this.schattenWeit);
    if (an !== (u.schatten ?? true)) { u.schatten = an; for (const o of u.wirft ?? []) o.castShadow = an; }
  }
  private gedraengeNeu(z: readonly ZombieZeile[], kx: number, kz: number) {
    let n = 0;
    for (const zb of z) {
      if ((zb[1] - kx) ** 2 + (-zb[2] - kz) ** 2 > 2500) continue;
      const l = (this.gdLagen[n] ??= { id: 0, x: 0, y: 0, blick: 0, tempo: 0, zustand: 0 });
      l.id = zb[0]; l.x = zb[1]; l.y = zb[2]; l.blick = zb[4]; l.tempo = zb[5]; l.zustand = zb[6]; n++;
    }
    this.gdLagen.length = n;
    gedraengeRechnen(this.gdLagen, this.gd);
  }

  /** darf dieses Bild ausgelassen werden? Nicht bei allem, was zeitlich genau sitzen muss: Treffer, Sturz, Zucken, Riese, Feuer, Ansturm, Stampfen, Wurf */
  private darfSparen(u: Untoter, zb: ZombieZeile, jetzt: number) {
    if (!u.mixer || u.art === RIESE || u.ruck || u.totSeit !== undefined || u.schreiT !== undefined) return false;
    if ((u.trefferBis ?? 0) > jetzt - 100 || (u.wurfZeit && jetzt - u.wurfZeit < WURF_DURCH * 1000)) return false;
    if ((zb[8] ?? 0) & (1 | 2 | 16 | 4096)) return false;
    if (zb[6] === 4 ? !u.sturz || u.sturz.t < u.sturz.T * 1.25 + 0.5 : !!u.sturz) return false;
    return true;
  }

  /** 23.12. Haltung im Gedränge, auf die Knochen über dem Clip (nur direkt nach dem Mixer):
   *  h = jemand dicht vor ihm: Arme hoch über den Vordermann oder angewinkelt vor die Brust statt durch ihn hindurch, Kopf reckt sich;
   *  f = hängt fest (Tür, Wand, Barrikade, Opfer): Oberkörper drückt nach vorn, Arme stemmen und kratzen;
   *  dazu je Zombie eine leichte Seitenneigung, Ausweichen vor dem Seitendruck und ab und zu ein Stolpern. Gewichte gleiten (0,2 s). */
  /** wie `drehe`, aber die Welt-Drehung des Elternknochens nur aus der Kette der Quaternionen (ohne Matrizen hochzurechnen und zu
   *  zerlegen: `getWorldQuaternion` je Aufruf kostete bei 60 Zombies im Gedränge ein Mehrfaches des ganzen übrigen Zeichnens) */
  private dreheLeicht(u: Untoter, b: THREE.Object3D | undefined, x: number, y: number, z: number, w: number) {
    if (!b?.parent || Math.abs(w) < 1e-4) return;
    u.verdreht ??= new Map(); if (!u.verdreht.has(b)) u.verdreht.set(b, b.quaternion.clone());
    // Kette bis zur Figur, darüber die Figur selbst (ihre Eltern drehen nicht: Gruppe und Szene)
    _q1.identity(); for (let p: THREE.Object3D | null = b.parent; p && p !== u.obj; p = p.parent) _q1.premultiply(p.quaternion);
    _q1.premultiply(u.obj.quaternion);
    _ax.set(x, y, z).normalize().applyQuaternion(u.obj.quaternion).applyQuaternion(_q1.invert());
    b.quaternion.premultiply(_q2.setFromAxisAngle(_ax, w));
  }

  private gedraengeHaltung(u: Untoter, g: Gedraenge | undefined, dt: number, aktiv: boolean, draengelt: boolean) {
    const st = u.streu; if (!st) return;
    const kn = (u.gk ??= ['Spine01', 'Spine02', 'NeckTwist01', 'L_Upperarm', 'L_Forearm', 'L_Hand', 'R_Upperarm', 'R_Forearm', 'R_Hand'].map((n) => this.knochenVon(u, n)));
    const gw = (u.gw ??= { h: 0, f: 0, s: 0 }), k = 1 - Math.exp(-dt * 5);
    const zh = aktiv && g ? g.vorn : 0, zf = aktiv && (draengelt || g?.fest) ? 1 : 0, zs = aktiv && g ? g.seite : 0;
    gw.h += (zh - gw.h) * k; gw.f += (zf - gw.f) * k; gw.s += (zs - gw.s) * k;
    if (!u.jetzt || !SCHLEIFE.has(u.jetzt)) { u.stolper = undefined; return; }
    const h = gw.h, f = gw.f * (1 - h * 0.5);
    // Stolpern: kurz nach vorn eingeknickt und geschubst, ein Arm fliegt hoch
    if (u.stolper === undefined && h > 0.45 && (g?.dichte ?? 0) >= 2 && Math.random() < dt * 0.35) u.stolper = 0;
    let sp = 0;
    if (u.stolper !== undefined) { u.stolper += dt; if (u.stolper > 0.45) u.stolper = undefined; else sp = Math.sin((Math.PI * u.stolper) / 0.45); }
    if (sp > 0) {
      const b = Math.PI - u.obj.rotation.y;
      u.obj.position.y -= 0.05 * sp; u.obj.position.x += Math.sin(b) * 0.06 * sp; u.obj.position.z -= Math.cos(b) * 0.06 * sp;
    }
    this.dreheLeicht(u, kn[0], 0, 0, 1, (st[2]! - 0.5) * 0.14 - gw.s * 0.1);
    this.dreheLeicht(u, kn[0], 1, 0, 0, 0.1 * h + 0.2 * f + 0.22 * sp);
    this.dreheLeicht(u, kn[1], 1, 0, 0, 0.06 * h + 0.12 * f);
    this.dreheLeicht(u, kn[2], 1, 0, 0, -0.3 * h - 0.1 * f - 0.15 * sp);
    if (f > 0.02) this.stemmen(u, f);
    if (h < 0.02 && f < 0.02 && sp === 0) return;
    const heben = st[1]! < 0.5, wild = st[3]! < 0.5 ? 'L' : 'R';
    for (const [S, v, ph, o] of [['L', 1, 0, 3], ['R', -1, Math.PI, 6]] as const) {
      const kr = Math.sin(this.uhr * (5.5 + st[3]! * 2.5) + st[0]! * 6.28 + ph);
      this.dreheLeicht(u, kn[o], -1, 0, 0, h * (heben ? 0.7 : -0.45) + f * (0.3 + 0.18 * kr) + (S === wild ? 0.5 * sp : 0));
      this.dreheLeicht(u, kn[o], 0, 0, 1, v * h * (heben ? 0.15 : 0.25));
      this.dreheLeicht(u, kn[o + 1], -1, 0, 0, h * (heben ? 0.3 : 1.25) + f * (0.55 - 0.3 * kr));
      this.dreheLeicht(u, kn[o + 2], -1, 0, 0, 0.4 * kr * f);
    }
  }

  /** 23.12. (ABHAKLISTE 279: „kein eigener Drück-Clip“): Schrittstellung zum Drücken – ein Bein vorn gebeugt, das andere hinten gestreckt, der Körper
   *  etwas tiefer und in langsamen Stößen nach vorn. Nur Knochen über dem Stand-Clip, die Füße bleiben an ihrer Stelle. */
  private stemmen(u: Untoter, f: number) {
    const st = u.streu!, b = (u.bk ??= ['L_Thigh', 'L_Calf', 'L_Foot', 'R_Thigh', 'R_Calf', 'R_Foot'].map((n) => this.knochenVon(u, n)));
    const stoss = f * Math.max(0, Math.sin(this.uhr * (1.6 + st[3]! * 0.9) + st[0]! * 6.28)), v = st[2]! < 0.5 ? 0 : 3, r = 3 - v;
    this.dreheLeicht(u, b[v], -1, 0, 0, 0.42 * f); this.dreheLeicht(u, b[v + 1], 1, 0, 0, 0.5 * f); this.dreheLeicht(u, b[v + 2], 1, 0, 0, -0.08 * f);
    this.dreheLeicht(u, b[r], 1, 0, 0, 0.38 * f); this.dreheLeicht(u, b[r + 1], 1, 0, 0, 0.08 * f); this.dreheLeicht(u, b[r + 2], -1, 0, 0, 0.3 * f);
    u.obj.position.y -= 0.055 * f * schrittMass(u.art);
    this.dreheLeicht(u, u.gk![0], 1, 0, 0, 0.12 * stoss); this.dreheLeicht(u, u.gk![2], 1, 0, 0, 0.1 * stoss);
  }

  private spielen(u: Untoter, c: Clip, tempo = 1) {
    let a = u.aktionen.get(c);
    // später geladene Clips (Hackschlag) erst bei Bedarf anlegen
    const nach = !a && u.mixer ? (u.vorlage?.clips.get(c) ?? this.vorlage?.clips.get(c)) : undefined;
    if (nach) { a = u.mixer!.clipAction(nach); u.aktionen.set(c, a); }
    a ??= u.aktionen.get('gehen');
    if (!a) return;
    // 23.12.: Stand-Schleife je Zombie ±8 % schneller oder langsamer, alle Schleifen mit eigener Phase – Nachbarn liefen sonst im Gleichschritt
    const schleife = SCHLEIFE.has(c) && !!u.streu;
    // Laufclips streuen nur in der Phase: ihr Tempo gehört zum Boden (gangWahl), jede Abweichung wäre Gleiten
    a.timeScale = schleife && c === 'stehen' ? tempo * (0.92 + u.streu![4]! * 0.16) : tempo;
    if (u.jetzt === c) return;
    const alt = u.jetzt ? u.aktionen.get(u.jetzt) : undefined;
    a.reset().play();
    if (alt) { a.crossFadeFrom(alt, 0.25, false); if (schleife) a.time = u.streu![0]! * a.getClip().duration; }
    else a.time = Math.random() * a.getClip().duration;
    u.jetzt = c;
  }

  /** fallende Mützen: Wurf, Schwerkraft, Drall, bleiben am Boden liegen */
  private muetzen: NonNullable<Untoter['muetze']>[] = [];
  zeichnen(dt: number, kamera: THREE.Camera) {
    this.uhr += dt;
    if (this.beulenMat) { this.beulenZeit += dt; this.beulenMat.emissiveIntensity = 0.55 + 0.45 * Math.max(0, Math.sin(this.beulenZeit * 3.2)); } // Beulen pulsieren
    for (const m of this.muetzen) {
      if (!m.v) continue;
      m.v.y -= 9.8 * dt; m.o.position.addScaledVector(m.v, dt); m.o.rotation.x += m.w! * dt; m.o.rotation.z += m.w! * 0.6 * dt;
      // liegt: aufrecht oder umgedreht (dann ragt die Krone 7,8 cm unter den Bezugspunkt → um so viel anheben)
      if (m.o.position.y <= m.boden!) { const um = m.w! < 0; m.o.position.y = m.boden! + (um ? 0.078 * m.o.scale.y : 0); m.o.rotation.set(um ? Math.PI - 0.08 : 0.08, m.o.rotation.y, 0); m.v = undefined; }
    }
    if (!this.verlauf.length) return;
    const ziel = performance.now() - this.achse.verzug;
    let a = this.verlauf[0], b = this.verlauf[this.verlauf.length - 1];
    for (let i = 0; i + 1 < this.verlauf.length; i++) {
      if (this.verlauf[i].zeit <= ziel && this.verlauf[i + 1].zeit >= ziel) { a = this.verlauf[i]; b = this.verlauf[i + 1]; break; }
    }
    const t = b.zeit > a.zeit ? Math.min(1, Math.max(0, (ziel - a.zeit) / (b.zeit - a.zeit))) : 1;
    this.sichtTick = a.tick + (b.tick - a.tick) * t; // 20.12.: gezeigter Server-Takt der Zombies (Verzögerungsausgleich)
    const ia = new Map<number, ZombieZeile>(a.z.map((z) => [z[0], z]));
    const jetzt = performance.now();
    const kx = kamera.position.x, kz = kamera.position.z;
    for (const w of this.warnung) w.visible = false; this.warnN = 0;
    this.stampfRing.visible = false;
    for (const w of this.wellen) {
      w.t += dt; const k = Math.min(1, w.t / 0.45);
      w.o.scale.setScalar(0.5 + (STAMPF_R + 0.5) * (1 - (1 - k) ** 2)); (w.o.material as THREE.MeshBasicMaterial).opacity = 0.85 * (1 - k);
      if (k >= 1) { this.gruppe.remove(w.o); w.o.geometry.dispose(); (w.o.material as THREE.Material).dispose(); }
    }
    this.wellen = this.wellen.filter((w) => w.t < 0.45);
    for (const f of this.flug) {
      f.t += dt; const k = Math.min(1, f.t / f.T);
      // Parabel: Scheitel ~ 1/4 der Wurfweite über der höheren Stelle
      const scheitel = Math.max(f.a.y, f.b.y) + 2 + f.a.distanceTo(f.b) * 0.22;
      f.o.position.lerpVectors(f.a, f.b, k); f.o.position.y = (1 - k) * (1 - k) * f.a.y + 2 * (1 - k) * k * (2 * scheitel - (f.a.y + f.b.y) / 2) + k * k * f.b.y;
      if (f.ab) { const r = Math.max(0, 1 - k * 3); f.o.position.addScaledVector(f.ab, r * r); }
      f.o.rotation.set(f.t * 7, f.t * 4, 0);
      (f.ziel.material as THREE.MeshBasicMaterial).opacity = 0.18 + 0.3 * k + 0.1 * Math.sin(f.t * 30);
      if (k >= 1) { this.gruppe.remove(f.o, f.ziel); f.ziel.geometry.dispose(); (f.ziel.material as THREE.Material).dispose(); }
    }
    this.flug = this.flug.filter((f) => f.t < f.T);
    // 23.12. Gedränge: Nachbarn je neuem Server-Stand (nur bis 50 m um die Kamera); Blickfeld für das seltenere Bewegen
    if (b.tick !== this.gdTick) { this.gdTick = b.tick; this.gedraengeNeu(b.z, kx, kz); }
    this.bildNr++;
    this.blickFeld.setFromProjectionMatrix(_m4.multiplyMatrices(kamera.projectionMatrix, kamera.matrixWorldInverse));
    weitesFeld(this.schattenFeld, kamera.projectionMatrix, kamera.matrixWorldInverse, _m4);
    for (const zb of b.z) {
      let u = this.liste.get(zb[0]); const frisch = !u;
      const art = zb[7] ?? 0;
      // nach dem Tod kommt dieselbe Nummer woanders als andere Art wieder
      if (u && u.art !== art) { this.loeschen(u); this.gruppe.remove(u.obj); this.liste.delete(zb[0]); u = undefined; }
      if (!u) { u = this.neu(art, zb[0]); u.obj.rotation.order = 'YXZ'; this.liste.set(zb[0], u); this.gruppe.add(u.obj); }
      // 23.12.: fern oder außer Sicht nur jedes zweite bis dritte Bild bewegen; die ausgelassene Zeit holt das nächste Bild nach
      u.spar = (u.spar ?? 0) + dt;
      if (!frisch) this.schattenSetzen(u, Math.hypot(u.obj.position.x - kx, u.obj.position.z - kz));
      if (!frisch && this.darfSparen(u, zb, jetzt)) {
        const p = u.obj.position; _kugel.center.set(p.x, p.y + 0.9, p.z); _kugel.radius = 1.6;
        const takt = bewegTakt(Math.hypot(p.x - kx, p.z - kz), this.blickFeld.intersectsSphere(_kugel));
        if (takt > 1 && (this.bildNr + zb[0]) % takt !== 0 && u.spar < 0.15) { u.gesehen = jetzt; u.ruht = true; continue; }
      }
      const dtU = u.spar; u.spar = 0; u.ruht = false;
      let gemischt = false, draengelt = false;
      const A = ZOMBIE_ARTEN[art] ?? ZOMBIE_ARTEN[0], cf = ART_BILD[art]?.clip ?? 1, pause = A.pause;
      u.gesehen = jetzt;
      // 23.12.: zwischen zwei Ständen versetzt (Horde, neuer Zombie unter alter Nummer) – hart setzen, nicht über die Straße gleiten lassen
      let za = ia.get(zb[0]) ?? zb;
      if (Math.hypot(zb[1] - za[1], zb[2] - za[2]) > sprungAb(b.tick - a.tick)) za = zb;
      const l = (i: number) => za[i]! + (zb[i]! - za[i]!) * t;
      let w = zb[4] - za[4]; w = Math.atan2(Math.sin(w), Math.cos(w));
      const blick = za[4] + w * t;
      u.obj.position.set(l(1), l(3), -l(2));
      u.obj.rotation.y = Math.PI - blick;
      // tot: stürzt vom Schuss weg (22.12., vorher kippte jeder steif nach hinten – `runde35/kampf/v_seite.jpg`); Ablauf in `sturzLage`
      if (zb[6] === 4) u.totSeit = undefined;
      const totBild = zb[6] === 4 || (u.totSeit !== undefined && jetzt - u.totSeit < 700);
      if (totBild && !u.sturz) { u.sturz = this.sturzNeu(blick, blick + Math.PI, 0.6, Math.random() < 0.35, 0); if (frisch) { u.sturz.t = 9; u.sturz.gelandet = true; } } // lag schon da, als er ins Bild kam
      if (!totBild && u.sturz) { u.sturz = undefined; u.liegen = 0; }
      if (u.sturz) { u.sturz.t += dtU; u.liegen = Math.min(1, Math.max(0.01, u.sturz.t / u.sturz.T)); }
      // Mütze fliegt beim Umkippen vom Kopf (einmal), nach hinten-oben mit Drall
      if (u.muetze && !u.muetze.boden && u.liegen > 0.2) {
        const m = u.muetze; this.gruppe.attach(m.o); m.o.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; if (u.wirft) u.wirft = u.wirft.filter((w) => w !== o); } });
        const bw = Math.PI - u.obj.rotation.y; // Blick (Welt): Mütze fliegt nach hinten
        // zur Seite (1,6–2,2 m/s) und etwas nach hinten – genau nach hinten landete sie unter dem Kopf des Liegenden (Probe polizist.cjs TOD)
        const sd = (Math.random() < 0.5 ? -1 : 1) * (1.6 + Math.random() * 0.6), cx = Math.cos(bw), sx = Math.sin(bw);
        m.v = new THREE.Vector3(-sx * 0.9 + cx * sd, 2.4, cx * 0.9 + sx * sd);
        m.w = (Math.random() < 0.5 ? -1 : 1) * (6 + Math.random() * 4); m.boden = u.obj.position.y + 0.035; this.muetzen.push(m);
      }
      if (u.sturz) this.sturzLage(u, u.sturz); else { u.obj.rotation.x = 0; u.obj.rotation.z = 0; }
      // Augen verlöschen beim Fallen (glühten im Liegen weiter, `riese_tod_v2.jpg`)
      if (u.augMat) u.augMat.color.setHex(0xff4a18).multiplyScalar(1 - 0.85 * u.liegen);
      // 19.12.: brennt (Molotow) – Flamme folgt dem Zombie, ein Feuer je Brennendem, höchstens 10
      const merk = zb[8] ?? 0, brennt = (merk & 1) !== 0;
      // Ansturm beginnt: Brüllen (einmal je Lauern)
      if ((merk & 2) && !((u.merk ?? 0) & 2)) this.ansturm?.(l(1), l(2));
      u.merk = merk;
      if (art === RIESE && zb[6] !== 4) this.boss = { pct: Math.max(0, ((merk >> 5) & 127) - 1), x: l(1), y: l(2), zeit: jetzt };
      // Stampf-Ankündigung: Ring in Schadensgröße, füllt sich bis zum Stampfen (Zeit zum Wegspringen)
      if (merk & 16) {
        if (!(u.stampfSeit)) u.stampfSeit = jetzt;
        const k = Math.min(1, (jetzt - u.stampfSeit) / (STAMPF_LAUERN * 1000));
        if (!this.stampfRing.parent) this.gruppe.add(this.stampfRing);
        this.stampfRing.visible = true; this.stampfRing.position.set(l(1), l(3) + 0.07, -l(2)); this.stampfRing.scale.setScalar(STAMPF_R);
        (this.stampfRing.material as THREE.MeshBasicMaterial).opacity = 0.35 + 0.35 * Math.abs(Math.sin(jetzt / 90));
        const f = this.stampfRing.children[0] as THREE.Mesh; f.scale.setScalar(Math.max(0.02, k)); (f.material as THREE.MeshBasicMaterial).opacity = 0.1 + 0.18 * k;
      } else u.stampfSeit = 0;
      if (!(merk & 4096)) u.wurfSeit = 0;
      if (u.handBrocken) u.handBrocken.visible = (merk & 4096) !== 0 && jetzt - (u.wurfZeit ?? -1e9) > 600;
      if (brennt && u.feuer === undefined && this.feuerAn && this.brennende < 10) { u.feuer = this.feuerAn(u.obj.position); this.brennende++; }
      if (u.feuer !== undefined) {
        if (!brennt) { this.feuerWeg?.(u.feuer); u.feuer = undefined; this.brennende--; }
        else this.feuerSetzen?.(u.feuer, this.feuerPos.copy(u.obj.position).setY(u.obj.position.y + 0.9));
      }
      const tempo = zb[5];
      // Anteil der Bewegung in Blickrichtung (nur wenn er sich merklich bewegt), geglättet
      const wx = zb[1] - za[1], wy = zb[2] - za[2], wl = Math.hypot(wx, wy);
      u.laengs ??= 1; if (wl > 0.02) u.laengs += ((wx * Math.sin(blick) + wy * Math.cos(blick)) / wl - u.laengs) * Math.min(1, dtU * 8);
      const gang = gangWahl(art, tempo, u.laengs, u.jetzt === 'gehen' || u.jetzt === 'stapfen' || u.jetzt === 'rennen', this.vorlage?.clips.has('stapfen') ?? false);
      const zustand = u.totSeit !== undefined && jetzt - u.totSeit < 700 ? 4 : zb[6];
      // weit weg: Animation seltener rechnen
      const fern = Math.hypot(u.obj.position.x - kx, u.obj.position.z - kz) > 60;
      if (zustand !== 3) u.seit = undefined;
      if (u.mixer) {
        // Riesenmodell: sein Treffer-Clip kauert (Beine und Arme ragten beim Liegen in die Luft) – gestreckter Stand liegt sauber
        if (zustand === 4) this.spielen(u, 'stehen', 0.001); // schlaff: Haltung kommt aus `sturzGlieder`
        else if ((u.trefferBis ?? 0) > jetzt) this.spielen(u, 'treffer', 1.6);
        // 19.12. Abend: Koloss-Ansturm – lauert (geduckt, stampft auf der Stelle), rennt (schneller Rennclip, vorgebeugt), benommen (wankt)
        else if (merk & 2) {
          this.spielen(u, this.vorlage?.clips.has('stapfen') ? 'stapfen' : 'stehen', 1.5 * cf); u.obj.rotation.x = 0.25; u.obj.position.y -= 0.1;
          // Warnstreifen: 11 m in Blickrichtung, wächst und pulsiert
          if (this.warnN < this.warnung.length) {
            const w = this.warnung[this.warnN++]; if (!w.parent) this.gruppe.add(w);
            w.visible = true; w.position.set(l(1), l(3) + 0.06, -l(2)); w.rotation.y = Math.PI - blick;
            w.scale.set(1, 1, 11); (w.material as THREE.MeshBasicMaterial).opacity = 0.28 + 0.22 * Math.sin(jetzt / 70);
          }
        }
        else if (merk & 8192) {
          // 20.12.: Hinterhalt im Haus – kauert vornübergebeugt und sackt etwas ein, atmet langsam (Stand-Clip 0,35-fach)
          this.spielen(u, 'stehen', 0.35); u.obj.rotation.x = 0.42; u.obj.position.y -= 0.22;
        }
        else if (merk & 16) {
          // Riese holt zum Stampfen aus: richtet sich auf, lehnt zurück, hebt sich (Bein hoch) – im letzten Fünftel kracht er herunter
          const k = Math.min(1, (jetzt - (u.stampfSeit || jetzt)) / (STAMPF_LAUERN * 1000));
          this.spielen(u, 'stehen', 0.4); const hub = k < 0.8 ? k / 0.8 : 1 - (k - 0.8) / 0.2;
          u.obj.rotation.x = -0.22 * hub; u.obj.position.y += 0.35 * hub; u.obj.rotation.z = 0.08 * hub * u.kipp;
        }
        else if (u.wurfZeit && jetzt - u.wurfZeit < WURF_DURCH * 1000) {
          // 19.12. Abend: Abwurf – Hacken-Clip vom Scheitel (1,95 s) bis Brusthöhe (2,11 s; bis 2,3 s hackte er fast in den Boden), Oberkörper nach vorn;
          // vorher blieb er mit erhobenen Armen stehen und der Brocken flog ohne Bewegung los (Handbahn gemessen, `notizen/hackbahn.cjs`)
          const k = (jetzt - u.wurfZeit) / (WURF_DURCH * 1000);
          this.spielen(u, 'hacken', 0);
          const a = u.aktionen.get('hacken'); if (a) a.time = 1.95 + k * 0.16;
          u.obj.rotation.x = -0.18 + 0.32 * Math.sin(Math.min(1, k * 1.4) * Math.PI * 0.5) * (1 - k * 0.6);
        }
        else if (merk & 4096) {
          // Riese holt zum Wurf aus: Schlag-Clip bis zu den erhobenen Armen ziehen, Oberkörper nach hinten
          if (!u.wurfSeit) u.wurfSeit = jetzt;
          const k = Math.min(1, (jetzt - u.wurfSeit) / (WURF_AUSHOLEN * 1000));
          const sc: Clip = this.vorlage?.clips.has('hacken') ? 'hacken' : 'schlagen'; this.spielen(u, sc, 0);
          const a = u.aktionen.get(sc); if (a) a.time = 1.0 + k * 0.9;
          u.obj.rotation.x = -0.18 * k;
        }
        else if (merk & 4) { this.spielen(u, 'rennen', 1.25 * cf); u.obj.rotation.x = 0.22; }
        else if (merk & 8) { this.spielen(u, 'treffer', 0.5); u.obj.rotation.z = Math.sin(jetzt / 140) * 0.12; }
        else if (zustand === 3) {
          // Schlag aus dem Clip-Abschnitt Ausholen → Treffer → Nachschwung, zeitlich am Server-Biss ausgerichtet
          if (u.seit === undefined) { u.seit = -A.ausholen; u.bissZeit = jetzt; }
          else u.seit += dtU;
          if (u.seit > pause) u.seit -= pause;
          // Im Gedränge beißt nur einer je 0,55 s (Server BISS_LUECKE): wer seit 1,6 s nicht gebissen hat, schlägt nicht mehr
          // ins Leere, sondern drängelt; der nächste Biss setzt den Schlag. Abends: Stand-Clip mit eigener Drück-Haltung (Schrittstellung, stemmt und
          // kratzt, `gedraengeHaltung`) statt Geh-Clip – der lief sichtbar auf der Stelle, und das Wanken schob die Füße mit hin und her
          if (jetzt - (u.bissZeit ?? jetzt) > 1600 && u.seit > 0.42) {
            u.seit = 0.42; draengelt = true;
            this.spielen(u, 'stehen', 0.7 * cf);
          } else {
          // Ausholen länger als 0,6 s (Axt, Koloss): Clip langsamer durch das Ausholen ziehen
          const s = u.seit, ah = Math.min(1, 0.6 / A.ausholen);
          const hack = (art === 2 || art === 3 || art === RIESE) && !!this.vorlage?.clips.has('hacken'), T = hack ? HACK_T : SCHLAG_T, sc: Clip = hack ? 'hacken' : 'schlagen';
          const ct = s < 0 ? T + s * SCHLAG_TEMPO * ah : s < 0.42 ? T + s * SCHLAG_TEMPO : T - (pause - s) * SCHLAG_TEMPO;
          this.spielen(u, sc, 0);
          const a = u.aktionen.get(sc); if (a) a.time = Math.max(0.9, ct);
          // Ausfallschritt zum Treffer hin
          const vor = Math.exp(-((s - 0.02) ** 2) / 0.02) * 0.28;
          u.obj.position.x += Math.sin(blick) * vor; u.obj.position.z -= Math.cos(blick) * vor;
          }
        }
        // Riese rennt nur beim Ansturm (Bit 4); beim Jagen stapft er schneller – im Renn-Clip lief er in Zeitlupe tief gebeugt (19.12. Abend)
        else if (gang) this.spielen(u, gang.clip, gang.rate);
        else this.spielen(u, 'stehen', 0.7 * cf);
        u.phase += dtU;
        // wer liegt, bewegt sich nicht mehr: Knochen bleiben, wie sie sind
        if (u.sturz && u.sturz.t > u.sturz.T + 1.2 && u.verdreht) { /* ruht */ }
        else if (!fern || u.phase > 0.1) {
          // von Hand gedrehte Knochen erst auf ihre Clip-Lage zurück (der Mixer schreibt nur, was sich geändert hat – sonst summierte sich die Drehung)
          if (u.verdreht) for (const [b, q] of u.verdreht) b.quaternion.copy(q);
          u.verdreht?.clear();
          u.mixer.update(fern ? u.phase : dtU); u.phase = 0; gemischt = true;
          // nur direkt nach dem Mixer (der setzt die Knochen neu), sonst summiert sich die Drehung
          if (u.beuge && u.jetzt === 'stapfen') { u.beuge[0].rotateZ(KOLOSS_BEUGE); u.beuge[1]?.rotateZ(-KOLOSS_BEUGE * 0.6); }
          if (u.armKette && u.schreiT !== undefined) this.megafonAnMund(u, blick);
          else if (!u.sturz && art !== RIESE) this.gedraengeHaltung(u, this.gd.get(zb[0]), dtU, zustand !== 4 && !(merk & (2 | 8 | 16 | 4096 | 8192)), draengelt);
          if (u.sturz) { this.sturzGlieder(u, u.sturz); this.absetzen(u, u.sturz, dtU); }
          else if (u.ruck) { u.ruck.t += dtU; if (u.ruck.t > 0.45) u.ruck = undefined; else this.zucken(u, u.ruck); }
        }
        // Bläher-Bauch: Spine01 lokal x = vorn (13.12. per Seitenbild bestimmt: z 1,7 → schmal von der Seite, x 1,7 → tief), Spine02 hebt es wieder auf
        if (u.bauch) { const sx = BAUCH.tief, sz = BAUCH.breit; u.bauch[0].scale.set(sx, 1, sz); if (u.bauch[1]) u.bauch[1].scale.set(1 / sx, 1, 1 / sz); }
      } else {
        // Platzhalter wanken lassen
        u.phase += dtU * (2 + tempo * 2);
        u.obj.rotation.z = Math.sin(u.phase) * 0.12;
        u.obj.rotation.x = zustand === 4 ? -1.5 : 0.15;
      }
      // liegt still (Tote nach dem Absetzen): ruht, solange sich nichts merklich ändert (Matrizen und Knochen bleiben vom letzten Bild)
      const vor = u.alt ??= { p: new THREE.Vector3(NaN), q: new THREE.Quaternion() };
      if (!gemischt && u.mixer && vor.p.distanceToSquared(u.obj.position) < 1e-8 && 1 - Math.abs(vor.q.dot(u.obj.quaternion)) < 1e-9) u.ruht = true; // Nachfedern des Sturzes klingt nur asymptotisch ab
      vor.p.copy(u.obj.position); vor.q.copy(u.obj.quaternion);
    }
    for (const [id, u] of this.liste) {
      // Leichen sinken ein, statt plötzlich weg zu sein
      if (u.sturz && jetzt - u.gesehen > 200) { u.obj.position.y -= dt * 0.45; u.ruht = false; }
      if (jetzt - u.gesehen > 1500) { this.loeschen(u); this.gruppe.remove(u.obj); this.liste.delete(id); }
    }
  }

  /** Körper schlägt auf dem Boden auf (Daten x, y, z) – haupt: Staub */
  aufschlag?: (x: number, y: number, z: number, schwer: number) => void;
  private sturzNeu(blick: number, w: number, stark: number, sacken: boolean, weit: number, traege = 1): Sturz {
    const r = Array.from({ length: 8 }, Math.random), vorn = sacken ? r[7] < 0.7 : Math.cos(w - blick) > 0.15;
    if (sacken) w = vorn ? blick + (r[6] - 0.5) * 0.7 : blick + Math.PI + (r[6] - 0.5) * 0.7; // sackt zusammen: fällt dahin, wo er gerade hinschaut
    // Körper dreht sich im Fallen so, dass er längs zur Fallrichtung liegt, mit etwas Schräge
    let z = (vorn ? w : w + Math.PI) + (r[5] - 0.5) * 0.9 - blick; z = Math.atan2(Math.sin(z), Math.cos(z));
    return { t: 0, w, vorn, sacken, T: (sacken ? 0.85 : 0.66 - 0.2 * klemm((stark - 0.6) / 1.2)) * traege, weit, blick, ziel: blick + z, r, gelandet: false };
  }
  /** Bodenhöhe (Daten x, y) – haupt hängt weltHoehe an */
  boden?: (x: number, y: number) => number;
  /** 23.12.: Häuser mit Einrichtung, damit Tote auf Möbeln liegen statt durch sie hindurch (haupt: `zombies.haeuser = haeuser`) */
  haeuser?: { bei(x: number, y: number): number; boden: ArrayLike<number>; einrichtung(h: number): { kaesten: readonly LiegeKasten[] } };
  private gesperrt = false;
  /** 23.12. (Mangel „Tote liegen auf Möbeln und Treppenstufen durch die Kanten“): Liegefläche an (x, y) – Boden oder Oberkante eines Möbels,
   *  wenn es höchstens 1,3 m über den Füßen endet. `gesperrt`: Innenwand, hohes Möbel oder ein anderes Haus als unter den Füßen */
  private untergrund(x: number, y: number, fuss: number, haus: number): number {
    const b = this.boden!(x, y), H = this.haeuser; this.gesperrt = false;
    if (!H) return b;
    const h = H.bei(x, y); if (h !== haus) { this.gesperrt = true; return b; }
    if (h < 0) return b;
    let oben = b;
    for (const k of H.einrichtung(h).kaesten) {
      const dx = x - k.x, dy = y - k.y, a = dx * k.ux + dy * k.uy, q = dy * k.ux - dx * k.uy;
      if (Math.abs(a) > k.w / 2 || Math.abs(q) > k.t / 2) continue;
      const top = H.boden[h]! + k.z0 + k.h;
      if (k.art === 'wand' || top - fuss > 1.3) { this.gesperrt = true; continue; }
      oben = Math.max(oben, top);
    }
    return oben;
  }
  /** 23.12.: Einmal vor dem Aufprall – fällt er gegen eine Wand, ein hohes Möbel oder quer über Stufenkanten/eine Tischkante, dreht sich die
   *  Fallrichtung (bis ±1,4 rad, notfalls ganz herum) zur Lage, unter der die Liegefläche am ehesten eine schiefe Ebene ist */
  private liegePlatz(u: Untoter, s: Sturz, g: number) {
    const p = u.obj.position, haus = this.haeuser ? this.haeuser.bei(p.x, -p.z) : -1, L = 1.6 * g, N = 8, QUER = [-0.45 * g, -0.2 * g, 0, 0.2 * g, 0.45 * g]; // Arme liegen weit ausgebreitet
    if (!this.boden || Math.abs(this.boden(p.x, -p.z) - p.y) > 0.5) return;
    const hs = new Array<number>(N + 1);
    let best = 0, bestK = Infinity, bestUneben = false;
    for (const d of [0, 0.45, -0.45, 0.9, -0.9, 1.4, -1.4, Math.PI]) {
      const w = s.w + d, sx = Math.sin(w), sy = Math.cos(w), weit = d === 0 ? s.weit : s.weit * 0.3, x0 = p.x + sx * weit, y0 = -p.z + sy * weit;
      let zu = 0;
      for (let i = 0; i <= N; i++) {
        const t = (i / N) * (L + 0.3 * g) - 0.2 * g, x = x0 + sx * t, y = y0 + sy * t;
        let m = -Infinity;
        for (const o of QUER) { m = Math.max(m, this.untergrund(x - sy * o, y + sx * o, p.y, haus)); if (this.gesperrt) zu++; }
        hs[i] = m;
      }
      // Ausgleichsgerade durch die Höhen; Abstand darüber (Kanten, die durch den Körper stechen) zählt doppelt
      let st = 0, sh = 0, stt = 0, sth = 0; for (let i = 0; i <= N; i++) { const t = i / N; st += t; sh += hs[i]!; stt += t * t; sth += t * hs[i]!; }
      const n = N + 1, a = (n * sth - st * sh) / (n * stt - st * st), c = (sh - a * st) / n;
      let rest = 0; for (let i = 0; i <= N; i++) { const r = hs[i]! - (c + a * (i / N)); rest += r > 0 ? 2 * r : -r; }
      const kosten = zu / (QUER.length * n) * 4 + rest / n * 6 + Math.max(0, Math.abs(Math.atan(a / L)) - 0.55) * 3 + Math.abs(d) * 0.12;
      if (kosten < bestK) { bestK = kosten; best = d; bestUneben = Math.max(...hs) - Math.min(...hs) > 0.06; }
    }
    s.uneben = bestUneben;
    if (best) { s.w += best; s.ziel += best; s.weit *= 0.3; }
  }
  /** Hang und Treppen: Boden unter den Füßen gegen Boden dort, wo der Kopf landet; im Obergeschoss (Boden weit unter den Füßen) bleibt es eben */
  private liegeWinkel(u: Untoter, s: Sturz, g: number) {
    if (!this.boden) return 1.5;
    const hier = this.boden(u.obj.position.x, -u.obj.position.z); if (Math.abs(hier - u.obj.position.y) > 0.5) return 1.5;
    this.liegePlatz(u, s, g);
    const p = u.obj.position, L = 1.6 * g, x = p.x + Math.sin(s.w) * s.weit, y = -p.z + Math.cos(s.w) * s.weit, haus = this.haeuser ? this.haeuser.bei(p.x, -p.z) : -1;
    const h0 = this.untergrund(x, y, p.y, haus), h1 = this.untergrund(x + Math.sin(s.w) * L, y + Math.cos(s.w) * L, p.y, haus); s.hoch = Math.max(-1.2, Math.min(1.2, h0 - hier));
    return 1.5 - Math.max(-0.55, Math.min(0.55, Math.atan((h1 - h0) / L)));
  }
  /** Lage des ganzen Körpers im Sturz: kippt immer schneller, prallt einmal kurz ab, rutscht vom Schuss weg */
  private sturzLage(u: Untoter, s: Sturz) {
    const g = ZOMBIE_ARTEN[u.art]?.groesse ?? 1, k = klemm(s.t / s.T), kipp = s.sacken ? klemm((k - 0.38) / 0.62) : k;
    s.ende ??= this.liegeWinkel(u, s, g);
    let winkel = s.ende * kipp ** 2.1 + (s.sacken ? (s.vorn ? 0.12 : -0.1) * klemm(k / 0.3) * (1 - kipp) : 0);
    const nach = s.t - s.T; if (nach > 0) winkel -= 0.13 * Math.abs(Math.sin(nach * 13)) * Math.exp(-nach * 9);
    // Drehung um die Hochachse zuerst fertig, sonst dreht er sich noch am Boden
    const b = s.blick + (s.ziel - s.blick) * weich(klemm(k * 1.15));
    u.obj.quaternion.setFromAxisAngle(_ax.set(-Math.cos(s.w), 0, -Math.sin(s.w)), winkel).multiply(_q1.setFromAxisAngle(OBEN, Math.PI - b));
    const weg = s.weit * (1 - (1 - klemm(s.t / (s.T * 1.25))) ** 2);
    u.obj.position.x += Math.sin(s.w) * weg; u.obj.position.z -= Math.cos(s.w) * weg;
    if (s.hoch && s.weit > 0) u.obj.position.y += s.hoch * (weg / s.weit); // rutscht am Hang mit dem Boden
    // Knie knicken ein: Hüfte sackt um die Wadenlänge ab, solange er noch aufrecht ist; im Liegen hebt die Körperdicke an
    const tief = (s.sacken ? 0.4 * weich(klemm(k / 0.34)) : 0.16 * Math.sin(Math.PI * klemm(k * 1.2))) * (1 - kipp ** 2);
    u.obj.position.y += (LIEGT[u.art] ?? LIEGT[0])[s.vorn ? 1 : 0] * kipp * kipp - tief * g + (s.hebt ?? 0);
    if (k >= 1 && !s.gelandet) { s.gelandet = true; const L = 0.9 * g; this.aufschlag?.(u.obj.position.x + Math.sin(s.w) * L, -u.obj.position.z + Math.cos(s.w) * L, u.obj.position.y, g); }
  }
  /** Einmal nach dem Aufprall: die untersten Körperpunkte auf den Boden setzen – Arten und Arme liegen verschieden hoch (0,6 m im Boden bis 0,3 m darüber) */
  private absetzen(u: Untoter, s: Sturz, dt: number) {
    if (s.heb === undefined && s.t > s.T * 1.25 && this.boden) {
      const hs: number[] = [], p = u.obj.position; if (Math.abs(this.boden(p.x, -p.z) - p.y) >= 1.2) { s.heb = 0; return; }
      const haus = this.haeuser ? this.haeuser.bei(p.x, -p.z) : -1, fuss = p.y, eben = (x: number, y: number) => this.untergrund(x, y, fuss, haus);
      u.obj.updateMatrixWorld(true);
      u.obj.traverse((o) => { const m = o as THREE.SkinnedMesh, a = m.isMesh && m.visible ? m.geometry.attributes.position : undefined; if (!a || a.count < 200) return;
        for (let i = 0, d = Math.ceil(a.count / 220); i < a.count; i += d) { m.getVertexPosition(i, _ax); m.localToWorld(_ax); hs.push(_ax.y - eben(_ax.x, -_ax.z)); } });
      if (!hs.length) { s.heb = 0; return; }
      const ab = -hs.sort((a, b) => a - b)[Math.floor(hs.length * (u.vorlage ? 0.13 : s.uneben ? 0.01 : 0.05))]!, l = LIEGT[u.art];
      s.heb = Math.max(-0.7, Math.min(0.7, ab)); if (l && !s.hoch) l[s.vorn ? 1 : 0] += s.heb * 0.25; // der nächste dieser Art fällt gleich richtig
      if (s.t > 5) s.hebt = s.heb;
    }
    if (s.heb !== undefined && s.hebt !== s.heb) { const alt = s.hebt ?? 0; s.hebt = Math.abs(s.heb - alt) < 0.003 ? s.heb : alt + (s.heb - alt) * Math.min(1, dt * 14); }
  }
  private knochenVon(u: Untoter, n: string) {
    if (!u.knochen) { u.knochen = new Map(); u.obj.traverse((b) => { if ((b as THREE.Bone).isBone && !u.knochen!.has(b.name)) u.knochen!.set(b.name, b); }); }
    return u.knochen.get(n);
  }
  /** Knochen um eine Achse im Raum der Figur drehen (x = links, y = oben, z = vorn); nur zwischen Mixer und Zeichnen, von der Hüfte nach außen */
  private drehe(u: Untoter, n: string, x: number, y: number, z: number, w: number, welt = false) {
    const b = this.knochenVon(u, n); if (!b?.parent || Math.abs(w) < 1e-4) return;
    u.verdreht ??= new Map(); if (!u.verdreht.has(b)) u.verdreht.set(b, b.quaternion.clone());
    _ax.set(x, y, z).normalize(); if (!welt) _ax.applyQuaternion(u.obj.quaternion);
    b.parent.getWorldQuaternion(_q1);
    b.quaternion.premultiply(_q2.setFromAxisAngle(_ax.applyQuaternion(_q1.invert()), w));
  }
  /** Knochen so drehen, dass er zu seinem Kind in Richtung (x, y) der Figurenebene zeigt; faellt = Neigung zum Boden */
  private richten(u: Untoter, n: string, kind: string, x: number, y: number, anteil: number, faellt: number) {
    const b = this.knochenVon(u, n), k = this.knochenVon(u, kind); if (!b || !k || anteil < 0.01) return;
    const von = k.getWorldPosition(new THREE.Vector3()).sub(b.getWorldPosition(_ax)).normalize(), nach = new THREE.Vector3(x, y, 0).applyQuaternion(u.obj.quaternion); nach.y = nach.y * 0.2 - faellt; nach.normalize();
    const w = von.angleTo(nach), achse = von.cross(nach); if (achse.lengthSq() < 1e-6) return;
    this.drehe(u, n, achse.x, achse.y, achse.z, w * anteil, true);
  }
  /** Arme, Beine, Rücken und Kopf im Sturz: Knie geben nach, Arme bleiben zurück und fallen dann lose zur Seite */
  private sturzGlieder(u: Untoter, s: Sturz) {
    const k = klemm(s.t / s.T), r = s.r, lose = weich(klemm((s.t - s.T * 0.45) / (s.T * 0.75))), flug = Math.sin(Math.PI * klemm(k * 0.95)), nach = Math.max(0, s.t - s.T), wipp = nach > 0 ? Math.sin(nach * 16) * Math.exp(-nach * 7) : 0;
    const knie = s.sacken ? weich(klemm(k / 0.34)) * (1 - weich(klemm((k - 0.55) / 0.45))) : 0.55 * flug;
    // Rücken: krümmt sich beim Treffer weg, liegt danach flach mit leichter Verdrehung
    const bieg = s.vorn ? 0.35 * flug : (s.sacken ? 0.25 : 0.45) * flug;
    this.drehe(u, 'Waist', 1, 0, 0, bieg * 0.5); this.drehe(u, 'Spine01', 1, 0, 0, bieg * 0.6 + wipp * 0.1);
    this.drehe(u, 'Spine02', 0, 1, 0, (r[0] - 0.5) * 0.5 * lose);
    this.drehe(u, 'NeckTwist01', 1, 0, 0, (s.vorn ? -0.25 : 0.4) * flug - wipp * 0.35 + (s.vorn ? -0.15 : -0.12) * lose);
    this.drehe(u, 'Head', 0, 1, 0, (r[1] < 0.5 ? -1 : 1) * (0.35 + r[1] * 0.5) * lose);
    for (const [S, v, a, c, e] of [['L', 1, r[2], r[3], r[4]], ['R', -1, r[3], r[4], r[2]]] as [string, number, number, number, number][]) {
      // Beine: Oberschenkel nach vorn, Wade nach hinten; im Liegen bleibt eins leicht angezogen
      const rest = lose * (e > 0.55 ? 0.55 : 0.12);
      this.drehe(u, S + '_Thigh', -1, 0, 0, s.sacken ? knie * 0.25 + (s.vorn ? 0 : rest * 0.9) : knie * 0.9 + (s.vorn ? 0 : rest * 0.9));
      this.drehe(u, S + '_Thigh', 0, 0, 1, v * (0.08 + a * 0.22) * lose);
      this.drehe(u, S + '_Calf', 1, 0, 0, s.sacken ? knie * 1.5 + rest * 1.4 : knie * 1.3 + rest * 1.5);
      // Arme: bleiben beim Fallen zurück (nach oben/vorn), landen gespreizt neben dem Körper
      this.drehe(u, S + '_Upperarm', -1, 0, 0, (s.vorn ? 0.5 : 1.0) * flug * (0.7 + a * 0.6));
      this.drehe(u, S + '_Upperarm', 0, 0, 1, v * 0.35 * flug);
      if (!s.vorn) this.drehe(u, S + '_Forearm', -1, 0, 0, (0.15 + c * 0.7) * 0.6 * flug);
      // gelandet: Ober- und Unterarm flach am Boden, je Toter anders weit abgespreizt (der Stand-Clip hält einen Arm nach vorn – im Liegen ragte er in die Luft)
      const w1 = 0.35 + a * 1.35, w2 = w1 + (c - 0.35) * 1.1;
      this.richten(u, S + '_Upperarm', S + '_Forearm', v * Math.sin(w1), -Math.cos(w1), lose, 0.05); this.richten(u, S + '_Forearm', S + '_Hand', v * Math.sin(w2), -Math.cos(w2), lose, 0.1);
    }
  }
  /** Treffer im Lauf: Oberkörper wird von der Kugel weggedrückt und verdreht, schnellt zurück; Kopftreffer reißt den Kopf mit */
  private zucken(u: Untoter, z: NonNullable<Untoter['ruck']>) {
    const h = z.stark * (z.t < 0.045 ? z.t / 0.045 : Math.exp(-(z.t - 0.045) / 0.12)), ax = -Math.cos(z.w), az = -Math.sin(z.w);
    this.drehe(u, 'Spine01', ax, 0, az, 0.3 * h, true); this.drehe(u, 'Spine01', 0, 1, 0, z.seite * 0.4 * h);
    this.drehe(u, 'Spine02', ax, 0, az, 0.22 * h, true);
    this.drehe(u, 'NeckTwist01', ax, 0, az, (z.kopf ? 0.75 : -0.25) * h, true);
    if (z.kopf) this.drehe(u, 'Head', 0, 1, 0, z.seite * 0.5 * h);
    for (const [S, v] of [['L', 1], ['R', -1]] as [string, number][]) this.drehe(u, S + '_Upperarm', 0, 0, 1, v * (z.seite === v ? 0.7 : 0.3) * h);
  }
  /** Mitte der Brust bzw. des Kopfes, wie sie gerade gezeigt wird (Daten x, y, z) – das Bild hinkt dem Server ~0,1 s nach */
  punkt(id: number, kopf: boolean): [number, number, number] | null {
    const u = this.liste.get(id), b = u && this.knochenVon(u, kopf ? 'Head' : 'Spine02'); if (!u || !b) return null;
    b.getWorldPosition(_ax); return [_ax.x, -_ax.z, _ax.y + (kopf ? 0.08 : 0)];
  }
  /** w = Schussrichtung (Welt), stark ~ Schaden/35, wucht = Rutschweg im Tod (m, haupt prüft die Wand) */
  getroffen(id: number, tot = false, w?: number, stark = 1, kopf = false, wucht = 0) {
    const u = this.liste.get(id); if (!u || u.sturz) return;
    const jetzt = performance.now(), blick = Math.PI - u.obj.rotation.y, richt = w ?? blick + Math.PI;
    if (stark > 0.7) u.trefferBis = jetzt + 350; // leichte Treffer (MP) bremsen den Lauf nicht sichtbar, nur der Oberkörper zuckt
    u.ruck = { t: 0, w: richt, stark: Math.min(1.5, 0.5 + stark * 0.55), kopf, seite: Math.random() < 0.5 ? 1 : -1 };
    if (tot) { u.totSeit = jetzt; u.sturz = this.sturzNeu(blick, richt, stark, wucht < 0.35 && (kopf ? Math.random() < 0.75 : Math.random() < 0.3), u.vorlage ? 0 : wucht, u.vorlage ? 2 : u.art === 3 ? 1.35 : 1); } // Riese und Koloss fallen träge
  }
  /** für Geräusche: Zombies in der Nähe, die gerade jagen */
  /** 20.12.: alle nicht toten Zombies der letzten Zeile (für das Ziel unter dem Fadenkreuz) */
  *lebende() {
    const s = this.verlauf[this.verlauf.length - 1];
    if (!s) return;
    for (const z of s.z) if (z[6] !== 4) yield { x: z[1], y: z[2] };
  }

  /** 20.12.: lebende Zombies dort, wo sie gerade gezeigt werden (Fadenkreuz rot – passt zum Verzögerungsausgleich) */
  *gezeigte() { for (const u of this.liste.values()) if (u.obj.visible && u.liegen === 0) { const p = u.obj.position; yield { x: p.x, y: -p.z, z: p.y }; } }

  /** 20.12.: für die Geräusch-Anzeige – jagende/angreifende (stark 1) und suchende (stark 0,55) Zombies im Umkreis */
  *naheUnruhige(x: number, y: number, r: number) {
    const s = this.verlauf[this.verlauf.length - 1];
    if (!s) return;
    for (const z of s.z) if (z[6] === 1 || z[6] === 2 || z[6] === 3) { const d = Math.hypot(z[1] - x, z[2] - y); if (d < r) yield { x: z[1], y: z[2], d, stark: z[6] === 1 ? 0.55 : 1 }; }
  }

  *naheJaeger(x: number, y: number, r: number) {
    const s = this.verlauf[this.verlauf.length - 1];
    if (!s) return;
    for (const z of s.z) if (z[6] === 2 || z[6] === 3) { const d = Math.hypot(z[1] - x, z[2] - y); if (d < r) yield { x: z[1], y: z[2], d }; }
  }

  /** Schreier, die seit dem letzten Aufruf zu jagen begonnen haben (13.12., für den Schrei-Klang; der Server schickt kein Ereignis,
   *  der Wechsel in Jagen/Angriff reicht) */
  private schrieen = new Set<number>();
  /** 20.12.: Läufer, die gerade losjagen (Rudel) – je Läufer einmal je Jagd */
  private jagtL = new Set<number>();
  *neueLaeufer(x: number, y: number, r: number) {
    const s = this.verlauf[this.verlauf.length - 1];
    if (!s) return;
    for (const z of s.z) {
      if ((z[7] ?? 0) !== 1) continue;
      if (!(z[6] === 2 || z[6] === 3)) { this.jagtL.delete(z[0]); continue; }
      if (this.jagtL.has(z[0])) continue;
      this.jagtL.add(z[0]);
      const d = Math.hypot(z[1] - x, z[2] - y); if (d < r) yield { x: z[1], y: z[2], d };
    }
  }
  /** 20.12.: lauernde Haus-Zombies im Umkreis (Bit 8192) – leises Knurren als faire Vorwarnung */
  *lauernde(x: number, y: number, r: number) {
    const s = this.verlauf[this.verlauf.length - 1];
    if (!s) return;
    for (const z of s.z) if (((z[8] ?? 0) & 8192) !== 0) { const d = Math.hypot(z[1] - x, z[2] - y); if (d < r) yield { x: z[1], y: z[2], d }; }
  }
  *neueSchreie(x: number, y: number, r: number) {
    const s = this.verlauf[this.verlauf.length - 1];
    if (!s) return;
    for (const z of s.z) {
      if ((z[7] ?? 0) !== SCHREIER) continue;
      const jagt = z[6] === 2 || z[6] === 3;
      if (!jagt) { this.schrieen.delete(z[0]); continue; }
      if (this.schrieen.has(z[0])) continue;
      this.schrieen.add(z[0]);
      const su = this.liste.get(z[0]); if (su) su.schreiT = this.uhr;
      const d = Math.hypot(z[1] - x, z[2] - y); if (d < r) yield { x: z[1], y: z[2], d };
    }
  }

  /** steht ein Zombie (letzter Stand) näher als r am Punkt? – Einschlagstaub nur an Wand/Boden, nicht im Zombie */
  istNah(x: number, y: number, r: number) {
    const s = this.verlauf[this.verlauf.length - 1];
    if (!s) return false;
    for (const z of s.z) if (Math.abs(z[1] - x) < r && Math.abs(z[2] - y) < r && Math.hypot(z[1] - x, z[2] - y) < r) return true;
    return false;
  }

  get anzahl() { return this.liste.size; }
}
