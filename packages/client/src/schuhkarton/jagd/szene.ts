/**
 * Das Bild der Fangjagd: three.js ohne React, ein eigener Bildtakt. Liest in jedem Bild den Spielablauf und schiebt die
 * Modelle; es rechnet keine Regel. Schicken tut es nur eines: wohin der Zeiger des Alien im Haus zeigt, denn das
 * weiß allein, wer die Kamera führt.
 *
 * Güte 'niedrig' (Handy): keine Schattenkarte, dafür ein runder Fleck unter jeder Figur, gröbere Auflösung.
 */
import {
  CircleGeometry, Color, DirectionalLight, DynamicDrawUsage, HemisphereLight, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, PCFShadowMap,
  PerspectiveCamera, RingGeometry, Scene, Vector3, WebGLRenderer, type Material, type Object3D,
} from 'three';

import { festmacher, HANDSTART, INNEN } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { EreignisSicht, Geraeusch, Punkt, Punkt3, Rolle } from '@brauweg/schuhkarton-kern/jagd/typen';
import { ALIEN } from '@brauweg/schuhkarton-kern/jagd/werte';

import { mische } from '../abgleich';
import { FARBE } from '../farben';
import { stosswert, type PflichtStufe } from '../modelle/alien/pflicht';
import type { Guete } from '../modelle/schnittstellen';
import { Alienfuehrung } from './alienfuehrung';
import type { Zeiger } from './eingabe/alien';
import { Figuren } from './figuren';
import { Freiblick } from './freiblick';
import { Alienkamera, hoeheUnter, Menschkamera, strahlAufArena, zeigeflaechen, type Kameralage } from './kamera';
import type { Ohr } from './klang';
import { JAGDMODELLE } from './modelle/auswahl';
import { GLASINNEN } from './modelle/glas';
import { nimmVorrat, type Jagdvorrat } from './modelle/vorrat';
import { Pflichtblende } from './pflichtblende';
import type { Ablaufbild, Spielablauf } from './spielablauf';

export interface Messung { aufrufe: number; dreiecke: number; bilderJeSekunde: number }

export interface SzeneVorgabe {
  halter: HTMLElement;
  guete: Guete;
  rolle: Rolle;
  ablauf: Spielablauf;
  /** Einmalig, wenn das Gerät die Güte dauerhaft nicht schafft. */
  zuLangsam?: () => void;
  /**
   * Löst mitten in der Runde eine laufende Szene ab. Die neue zeichnet dann nicht von selbst: erst `waermeVor` Stück für
   * Stück, dann `uebernimm`.
   */
  abloesung?: { von: Szene; vorrat: Jagdvorrat };
}

const HOECHSTENS_FLECKEN = 4;
/** Setzt das Alien in der Nähe einen Tisch ab, hüpft das Bild um so viele Meter; aus dieser Entfernung spürt man es noch. */
const RUMMS = { hub: 0.08, weit: 9 } as const;
const MITTE = { x: (INNEN.x0 + INNEN.x1) / 2, z: (INNEN.z0 + INNEN.z1) / 2 } as const;
/** So oft fragt das Aufwärmen höchstens nach, ob die Programme übersetzt sind; danach zeichnet es trotzdem. */
const GEDULD = 200;
/** So schnell zieht sich der Arm des Alien zurück und wieder vor (je Sekunde). Vor muss er da sein, ehe die Hand zupackt. */
const ARM_WEG = 4, ARM_DA = 14;
const VORLAUF = 15;
/** Was das Alien hört, breitet sich als Ring auf dem Boden aus: Farbe, Weite in Metern und Dauer in Sekunden. */
const HOERT: Record<Geraeusch, { farbe: string; weit: number; dauer: number }> = {
  schritte: { farbe: FARBE.senf, weit: 1.6, dauer: 0.9 },
  poltern: { farbe: FARBE.senf, weit: 2.4, dauer: 1.1 },
  ruetteln: { farbe: FARBE.terrakotta, weit: 2.6, dauer: 1.6 },
  scheppern: { farbe: FARBE.terrakotta, weit: 3.6, dauer: 1.8 },
  knacken: { farbe: FARBE.terrakotta, weit: 3.6, dauer: 1.8 },
  fluestern: { farbe: FARBE.blaugrau, weit: 3, dauer: 3 },
};
const HOECHSTENS_RINGE = 4;
interface Ring { netz: Mesh; stoff: MeshBasicMaterial; seit: number; quelle: Geraeusch }

/** Die Netze unter `o`, jedes für sich. Hängt eines an einem anderen, bleibt `o` ganz: Versteckt man das obere, wäre das untere mit weg. */
function netze(o: Object3D): Object3D[] {
  const l: Object3D[] = [];
  o.traverse((n) => { if ((n as Mesh).isMesh) l.push(n); });
  return l.length === 0 || l.some((n) => n.children.length > 0) ? [o] : l;
}

export class Szene {
  readonly kameraMensch: Menschkamera;
  readonly kameraAlien: Alienkamera;
  readonly blende: Pflichtblende;
  private readonly renderer: WebGLRenderer;
  private readonly szene = new Scene();
  private readonly kamera = new PerspectiveCamera(50, 1, 0.12, 140);
  private readonly sonne = new DirectionalLight('#fff3da', 2);
  private readonly vorrat: Jagdvorrat;
  private readonly figuren: Figuren;
  private readonly alien: Alienfuehrung;
  private readonly gesten: ReturnType<typeof JAGDMODELLE.gesten>;
  private readonly frei: Freiblick;
  /** Für Hand und Arm des Alien. Hält die Hand jemanden, verdeckt ihn der vordere Finger sonst ganz; wer entkommen ist, sieht damit den Arm gekürzt. */
  private readonly freiInHand: Freiblick;
  private readonly fest = festmacher();
  private readonly zeigbar = zeigeflaechen();
  private readonly ringe: Ring[] = [];
  private naechsterRing = 0;
  private readonly flecken: InstancedMesh | null;
  private readonly waechter: ResizeObserver;
  private readonly m = new Matrix4();
  private readonly p = new Vector3();
  private zeiger: Zeiger | null = null;
  private lage: Kameralage | null = null;
  private stoss = 0;
  private uhr = 0;
  private readonly springtBis = [0, 0];
  private rand = { left: 0, top: 0, width: 1, height: 1 };
  private laeuft = 0;
  private zuletzt = 0;
  private messzeit = 0;
  private messbilder = 0;
  private langsam = 0;
  private bilderJeSekunde = 0;
  private entsorgt = false;
  /** Im Bild? Eine Szene, die noch entsteht oder schon abgelöst ist, zeichnet nicht und besitzt die Blende nicht. */
  private vorn: boolean;
  private armRuhe = 0;

  constructor(private readonly v: SzeneVorgabe) {
    const { guete, halter, rolle, abloesung } = v, fein = guete === 'hoch';
    this.vorn = !abloesung;
    // Dieselben Kameras und nicht deren Abschrift: Der Spieler dreht sie weiter, während die neue Szene entsteht.
    this.kameraMensch = abloesung?.von.kameraMensch ?? new Menschkamera();
    this.kameraAlien = abloesung?.von.kameraAlien ?? new Alienkamera();
    this.renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.frei = new Freiblick(this.renderer);
    this.freiInHand = new Freiblick(this.renderer);
    this.renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, fein ? 2 : 1.5));
    this.renderer.shadowMap.enabled = fein;
    this.renderer.shadowMap.type = PCFShadowMap;
    halter.append(this.renderer.domElement);
    this.blende = abloesung?.von.blende ?? new Pflichtblende(halter);

    this.szene.background = new Color(FARBE.papier);
    this.sonne.position.set(MITTE.x - 9, 26, MITTE.z + 14);
    this.sonne.target.position.set(MITTE.x, 0, MITTE.z);
    this.sonne.castShadow = fein;
    this.sonne.shadow.mapSize.setScalar(2048);
    Object.assign(this.sonne.shadow, { bias: -0.0006, normalBias: 0.03 });
    Object.assign(this.sonne.shadow.camera, { left: -31, right: 31, top: 23, bottom: -23, near: 1, far: 80 });
    this.szene.add(new HemisphereLight('#ffffff', '#c9b48c', 1.6), this.sonne, this.sonne.target);

    const vorrat = (this.vorrat = abloesung?.vorrat ?? nimmVorrat(guete));
    this.figuren = new Figuren(vorrat.menschen);
    const mensch = rolle === 'mensch';
    this.szene.add(vorrat.haus.gruppe, vorrat.dinge.gruppe, vorrat.spuren.netz, vorrat.tisch.gruppe, vorrat.alien.gruppe, this.figuren.gruppe, ...vorrat.glaeser.map((g) => g.gruppe));
    vorrat.haus.ansicht(rolle);
    // Der Handschatten schreibt Tiefe und käme sonst vor allem, was auf den Boden gemalt ist: Unter ihm fehlten dann die
    // Schatten der Möbel, und er sähe heller aus als seine Umgebung.
    for (const g of [vorrat.haus, vorrat.dinge, vorrat.tisch]) g.gruppe.traverse((o) => {
      const m = (o as Mesh).material as Material | undefined;
      if (m?.transparent && !m.depthWrite) o.renderOrder = -2;
    });
    // `frei` gehört dem Haus und den Dingen, `freiInHand` dem Alien. Gläser und Spuren brauchen nur beim Alien etwas davon: das Licht.
    this.freiInHand.anwenden(vorrat.alien.gruppe);
    for (const g of [vorrat.haus.gruppe, vorrat.dinge.gruppe]) this.frei.anwenden(g);
    if (!mensch) for (const g of [vorrat.spuren.netz, ...vorrat.glaeser.map((e) => e.gruppe)]) this.frei.anwenden(g);

    this.gesten = JAGDMODELLE.gesten(vorrat.alien);
    this.alien = new Alienfuehrung(vorrat.alien, this.gesten, {
      figur: (id) => this.figuren.gruppeVon(id),
      glasVon: (id) => { const s = v.ablauf.sicht; return s?.glaeser.find((g) => (g.insassen as number[]).includes(id)) ?? null; },
      hoeheUnter: (p) => hoeheUnter(p, this.zeigbar(v.ablauf.sicht?.dinge ?? [])),
    });

    this.flecken = fein ? null : new InstancedMesh(
      new CircleGeometry(0.5, 20).rotateX(-Math.PI / 2),
      new MeshBasicMaterial({ color: FARBE.tinte, transparent: true, opacity: 0.22, depthWrite: false }), HOECHSTENS_FLECKEN);
    if (this.flecken) {
      this.flecken.instanceMatrix.setUsage(DynamicDrawUsage);
      this.flecken.frustumCulled = false;
      this.flecken.renderOrder = -2;
      this.szene.add(this.flecken);
    }
    if (!mensch) for (let i = 0; i < HOECHSTENS_RINGE; i++) this.ringe.push(this.baueRing());

    this.waechter = new ResizeObserver(() => this.groesse());
    this.waechter.observe(halter);
    this.groesse();
    if (abloesung) return;
    // Vor dem ersten Bild wartet ohnehin jeder; hier zählt nur, wann es da ist.
    for (const _ of this.waermeVor(false));
    this.laeuft = requestAnimationFrame(this.zeichne);
  }

  /**
   * Löst `alt` ab, zwischen zwei Bildern: übernimmt, was in keiner Sicht steht, und zeichnet sofort, damit nie eine leere
   * Fläche zu sehen ist. `alt` steht danach still und muss noch entsorgt werden.
   */
  uebernimm(alt: Szene): void {
    if (this.renderer.getContext().isContextLost()) throw new Error('Zeichenfläche verloren');
    cancelAnimationFrame(alt.laeuft);
    alt.vorn = false;
    this.vorn = true;
    this.zeiger = alt.zeiger;
    this.lage = alt.lage;
    this.uhr = alt.uhr;
    this.stoss = alt.stoss;
    this.armRuhe = alt.armRuhe;
    this.eigeneZeigen = alt.eigeneZeigen;
    alt.springtBis.forEach((t, i) => { this.springtBis[i] = t; });
    this.v.halter.append(this.blende.platz);
    this.groesse();
    // Hier steht noch die Probekamera vom Aufwärmen, und die Hand zielt, bevor das Bild seine Kamera stellt.
    this.kamera.position.copy(alt.kamera.position);
    this.kamera.quaternion.copy(alt.kamera.quaternion);
    Object.assign(this.kamera, { fov: alt.kamera.fov, near: alt.kamera.near });
    this.kamera.updateProjectionMatrix();
    this.kamera.updateMatrixWorld();
    this.vorlauf = VORLAUF;
    this.zeichne(performance.now());
  }
  /** So viele Schritte holt das Alien vor dem ersten Bild nach; sonst glitte seine Hand sichtbar vom Tisch an ihren Ort. */
  private vorlauf = 0;

  // ------------------------------------------------------------ Von außen

  get messung(): Messung {
    const { calls, triangles } = this.renderer.info.render;
    return { aufrufe: calls, dreiecke: triangles, bilderJeSekunde: this.bilderJeSekunde };
  }
  /** Wo man hinhört: die Kamera. */
  ohr(): Ohr {
    const l = this.lage;
    return l ? { ...l.ort, blick: { x: Math.sin(l.gier), z: Math.cos(l.gier) } } : { x: MITTE.x, y: 8, z: INNEN.z1, blick: { x: 0, z: -1 } };
  }
  /** Zeiger des Alien in CSS-Pixeln; `null`, wenn kein Finger liegt. Bleibt er stehen, wandert die Hand mit dem Bild weiter. */
  zeige(z: Zeiger | null): void {
    this.zeiger = z;
    if (!z) this.v.ablauf.loslassen();
  }
  /** Ort im Haus auf der Zeichenfläche, in CSS-Pixeln ab ihrer linken oberen Ecke; `null` hinter der Kamera. */
  aufSchirm(ort: Punkt3): { x: number; y: number } | null {
    this.p.set(ort.x, ort.y, ort.z).project(this.kamera);
    return this.p.z > 1 ? null : { x: ((this.p.x + 1) / 2) * this.rand.width, y: ((1 - this.p.y) / 2) * this.rand.height };
  }
  /** Ist diese Stelle am Boden gerade zu sehen? */
  imBild({ x, z }: Punkt): boolean {
    const p = this.aufSchirm({ x, y: 0, z });
    return p !== null && p.x >= 0 && p.x <= this.rand.width && p.y >= 0 && p.y <= this.rand.height;
  }

  /** Was einmal geschieht und in keiner Sicht als Zustand steht. */
  ereignis(e: EreignisSicht): void {
    if (e.art === 'geraeusch') this.zeigeGeraeusch(e.quelle, e.x, e.z);
    if (e.art === 'dingHin') {
      const l = this.lage?.ort;
      if (l && this.v.rolle === 'mensch') this.stoss = Math.max(0, 1 - Math.hypot(e.x - l.x, e.y - l.y, e.z - l.z) / RUMMS.weit);
    }
    if (e.art === 'befreit') this.springtBis[e.glas] = this.uhr + 1.2;
  }

  entsorgen(): void {
    if (this.entsorgt) return;
    this.entsorgt = true;
    cancelAnimationFrame(this.laeuft);
    this.waechter.disconnect();
    if (this.vorn) this.blende.entsorgen();
    this.vorrat.entsorgen();
    if (this.flecken) { this.flecken.geometry.dispose(); (this.flecken.material as MeshBasicMaterial).dispose(); this.flecken.dispose(); }
    for (const g of this.ringe) { g.netz.geometry.dispose(); g.stoff.dispose(); }
    this.sonne.dispose();
    this.renderer.dispose();
    // Browser erlauben nur wenige Zeichenflächen zugleich; ohne das hier bliebe diese bis zum Aufräumen belegt.
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }

  // ------------------------------------------------------------ Bildtakt

  /**
   * Zeichnet jedes Modell einmal auf einen einzigen Bildpunkt. Danach liegen alle Formen und Programme schon auf der
   * Grafikkarte; sonst stockt das Bild genau dann, wenn das erste Mal jemand im Glas landet.
   *
   * `einzeln`: ein Netz je Schritt, damit daneben eine Runde weiterläuft. Zuerst übersetzt die Grafikkarte alle Programme
   * nebenher, und erst wenn sie steht, wird gezeichnet; andersherum hielte das erste Zeichnen das Bild an.
   */
  *waermeVor(einzeln = true): Generator<void, void> {
    const { haus, dinge, spuren, tisch, alien, glaeser } = this.vorrat;
    const stuecke = [haus.gruppe, dinge.gruppe, spuren.netz, tisch.gruppe, alien.gruppe, ...glaeser.map((g) => g.gruppe), ...this.figuren.gruppe.children, ...this.ringe.map((g) => g.netz), ...(this.flecken ? [this.flecken] : [])]
      .flatMap((o) => (einzeln && o.parent !== this.figuren.gruppe ? netze(o) : [o]));
    this.kamera.position.set(MITTE.x, 16, INNEN.z1 + 12);
    this.kamera.lookAt(MITTE.x, 0, MITTE.z);
    if (einzeln) {
      for (const o of stuecke) { this.renderer.compile(o, this.kamera, this.szene); yield; }
      // `isReady` fragt nur nach, statt zu warten; die Typen von three kennen es nicht.
      const uebersetzt = (): boolean => (this.renderer.info.programs as unknown as { isReady(): boolean }[] | null ?? []).every((p) => p.isReady());
      for (let i = 0; i < GEDULD && !uebersetzt(); i++) yield;
    }
    this.renderer.setViewport(0, 0, 1, 1);
    if (!einzeln) this.zeichneProbe(); else for (const o of stuecke) { this.zeichneProbe(stuecke, o); yield; }
    this.groesse();
  }
  /** Alles zeigen, auch Verstecktes; mit `nur` von allen Stücken bloß dieses eine. */
  private zeichneProbe(stuecke: readonly Object3D[] = [], nur?: Object3D): void {
    const verborgen: Object3D[] = [], lose: Object3D[] = [];
    this.szene.traverse((o) => {
      if (!o.visible) { o.visible = true; verborgen.push(o); }
      if (o.frustumCulled) { o.frustumCulled = false; lose.push(o); }
    });
    for (const o of stuecke) if (o !== nur) o.visible = false;
    this.renderer.render(this.szene, this.kamera);
    for (const o of stuecke) o.visible = true;
    for (const o of lose) o.frustumCulled = true;
    for (const o of verborgen) o.visible = false;
  }

  private readonly zeichne = (ms: number): void => {
    if (this.entsorgt || !this.vorn) return;
    this.laeuft = requestAnimationFrame(this.zeichne);
    const dt = this.zuletzt === 0 ? 0 : Math.max(0, Math.min(0.1, (ms - this.zuletzt) / 1000));
    this.miss((ms - this.zuletzt) / 1000);
    this.zuletzt = ms;
    this.uhr += dt;
    this.fuehreHand();
    const b = this.v.ablauf.bild(performance.now() / 1000);
    if (!b) return;
    if (!this.blende.bild(dt, b.fort, b.neu.alien.pflicht?.stufe ?? null)) return;
    this.stelle(b, dt);
    this.renderer.render(this.szene, this.kamera);
  };

  private miss(dt: number): void {
    // Ein Reiter im Hintergrund zeichnet nicht; die Pause danach sagt nichts über das Gerät.
    if (dt <= 0 || dt > 0.5) { this.messzeit = this.messbilder = 0; return; }
    this.messzeit += dt;
    this.messbilder++;
    if (this.messzeit < 1) return;
    this.bilderJeSekunde = Math.round(this.messbilder / this.messzeit);
    this.messzeit = this.messbilder = 0;
    this.langsam = this.bilderJeSekunde < 36 ? this.langsam + 1 : 0;
    if (this.langsam === 4) this.v.zuLangsam?.();
  }

  private groesse(): void {
    const r = this.v.halter.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return;
    this.renderer.setSize(r.width, r.height, false);
    this.kamera.aspect = r.width / r.height;
    this.rand = r;
  }

  /** Vom Bildschirm ins Haus. Je Bild neu: Schiebt sich das Bild unter einem ruhenden Finger weiter, zeigt er woandershin. */
  private fuehreHand(): void {
    const z = this.zeiger, r = this.rand;
    if (!z || !this.lage || !this.v.ablauf.handFrei) return;
    this.p.set(((z.x - r.left) / r.width) * 2 - 1, 1 - ((z.y - r.top) / r.height) * 2, 0.5).unproject(this.kamera).sub(this.kamera.position).normalize();
    const p = strahlAufArena(this.kamera.position, this.p, this.zeigbar(this.v.ablauf.sicht?.dinge ?? []));
    if (p) this.v.ablauf.fuehre(p, z.greift);
  }

  // ------------------------------------------------------------ Stellen

  private stelle(b: Ablaufbild, dt: number): void {
    const { vorrat } = this;
    if (b.frisch) { this.alien.neu(); vorrat.haus.neu(); for (const g of this.ringe) g.netz.visible = false; }
    this.stelleAlien(b, dt);
    for (; this.vorlauf > 0; this.vorlauf--) this.stelleAlien(b, 0.1);
    vorrat.haus.durchgaenge(b.bis.durchgaenge);
    vorrat.haus.kaesten(b.bis.kaesten);
    vorrat.spuren.stelle(b.bis.spuren, b.bis.zeit);
    this.stelleGlaeser(b, dt);
    this.stelleMenschen(b, dt);
    this.stelleKamera(b, dt);
    this.stelleRinge(dt);
    vorrat.haus.aktualisieren(dt);
    vorrat.dinge.aktualisieren(dt);
    vorrat.tisch.aktualisieren(dt);
  }

  private stelleAlien(b: Ablaufbild, dt: number): void {
    // Die eigene Hand folgt dem Neuesten, die fremde dem, was man auch von den Figuren sieht.
    const s = b.hand ? b.neu : b.bis, a = s.alien;
    const hand = b.hand ?? { x: mische(b.von.alien.hand.x, a.hand.x, b.t), z: mische(b.von.alien.hand.z, a.hand.z, b.t) };
    const zeit = b.hand ? s.zeit : mische(b.von.zeit, s.zeit, b.t);
    this.alien.stelle(a, s.dinge, zeit, hand, dt);
    this.vorrat.dinge.stelle({ dinge: s.dinge, zeit, hand: this.alien.ort, gemeint: a.anlauf?.ding ?? null });
    this.gesten.aktualisieren(dt);
    this.vorrat.alien.aktualisieren(dt);
  }

  private stelleGlaeser(b: Ablaufbild, dt: number): void {
    b.bis.glaeser.forEach((g, i) => {
      const m = this.vorrat.glaeser[i];
      if (!m) return;
      m.gruppe.position.set(g.x, 0, g.z);
      if (g.fortschritt > 0) m.zustand('aufschrauben', { fortschritt: g.fortschritt });
      else m.zustand(g.insassen.length > 0 ? 'besetzt' : this.uhr < this.springtBis[g.nr]! ? 'springt_auf' : 'leer');
      m.aktualisieren(dt);
    });
  }

  private stelleMenschen(b: Ablaufbild, dt: number): void {
    this.figuren.stelle(b, dt, (id) => this.alien.haelt(id), this.eigeneZeigen, this.fest(b.bis.dinge));
    if (!this.flecken) return;
    const l = this.figuren.flecken;
    // Der Abstand hängt an der Entfernung: Aus der Übersicht flimmerte ein Fleck einen Zentimeter über dem Boden.
    const luft = 0.012 + 0.0012 * (this.lage ? Math.max(0, this.lage.ort.y) : 0);
    l.forEach(([x, y, z, g], i) => this.flecken!.setMatrixAt(i, this.m.makeScale(g, 1, g).setPosition(x, y + luft, z)));
    this.flecken.count = l.length;
    this.flecken.visible = l.length > 0;
    this.flecken.instanceMatrix.needsUpdate = true;
  }
  private eigeneZeigen = true;

  private stelleKamera(b: Ablaufbild, dt: number): void {
    const { kamera } = this, { eigen: e } = b, { ich, alien, menschen } = b.neu;
    const g = e ? this.figuren.gruppeVon(ich.mensch!) : null, inHand = e !== null && this.alien.haelt(ich.mensch!);
    let l: Kameralage;
    if (e) {
      const ort = inHand && g ? g.getWorldPosition(this.p) : e;
      if (b.frisch) this.kameraMensch.neu(e.winkel);
      const k = this.kameraMensch.bild(dt, { x: ort.x, y: ort.y, z: ort.z, winkel: e.winkel, tempo: e.gefuehrt ? 0 : e.tempo }, kamera.aspect);
      this.eigeneZeigen = k.figurZeigen;
      l = k;
    } else {
      if (b.frisch) this.kameraAlien.halte();
      l = this.kameraAlien.bild(dt, b.hand ?? alien.hand, kamera.aspect);
    }

    this.lage = l;
    const pf = this.alien.pflicht, beben = this.v.rolle === 'mensch' && pf ? stosswert(pf.stufe as PflichtStufe, pf.t) * 0.06 : 0;
    this.stoss = Math.max(0, this.stoss - dt * 3);
    kamera.position.set(l.ort.x, l.ort.y + beben + Math.sin(this.uhr * 60) * this.stoss * RUMMS.hub, l.ort.z);
    kamera.rotation.set(-l.neigung, l.gier + Math.PI, 0, 'YXZ');
    const nah = e ? 0.12 : 1;
    if (kamera.fov !== l.oeffnung || kamera.near !== nah || this.seitenAlt !== kamera.aspect) {
      Object.assign(kamera, { fov: l.oeffnung, near: nah });
      this.seitenAlt = kamera.aspect;
      kamera.updateProjectionMatrix();
    }
    const { width, height } = this.renderer.domElement, sofort = b.frisch ? 0 : dt;
    // Wer entkommen ist, schaut mit den Augen des Alien zu, aber ohne dessen Dunkelheit: Verraten kann er nichts mehr.
    const zuschauer = this.v.rolle === 'mensch' && !e;
    this.vorrat.haus.ansicht(this.v.rolle === 'alien' || zuschauer ? 'alien' : 'mensch');
    this.frei.licht(this.v.rolle === 'alien' && b.neu.uhr.phase !== 'ende' ? b.hand ?? alien.hand : null, ALIEN.licht, sofort);
    if (e) {
      const o = inHand && g ? g.getWorldPosition(this.p) : e;
      const fuss = { x: o.x, y: menschen.find((m) => m.id === ich.mensch)?.imGlas == null ? o.y : GLASINNEN.boden, z: o.z };
      this.frei.stelle(kamera, fuss, width, height, false, sofort);
      this.freiInHand.stelle(kamera, fuss, width, height, true);
      this.freiInHand.vorDerKamera(kamera, fuss);
    } else {
      const t = this.v.rolle === 'alien' ? alien.traegt : null, f = t && this.alien.haelt(t.id) ? this.figuren.gruppeVon(t.id) : null;
      this.frei.stelle(kamera, null, width, height);
      this.kuerzeArm(this.freiInHand, b, dt);
      this.freiInHand.stelle(kamera, f ? f.getWorldPosition(this.p) : null, width, height, true);
    }
  }
  private seitenAlt = 0;

  /** Durch die Kamera des Alien schaut auch, wer entkommen ist: Auch dem läge der Arm sonst quer über dem halben Haus. */
  private kuerzeArm(frei: Freiblick, b: Ablaufbild, dt: number): void {
    const { alien } = b.hand ? b.neu : b.bis, ruht = this.alien.ruht ? 1 : 0;
    this.armRuhe += (ruht - this.armRuhe) * (1 - Math.exp(-(ruht ? ARM_WEG : ARM_DA) * dt));
    frei.naehe(this.kamera, this.alien.ort ?? { ...HANDSTART, y: 0 }, alien.geste === 'wehen', this.armRuhe);
  }

  // ------------------------------------------------------------ Geräusche

  private baueRing(): Ring {
    const stoff = new MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false }), netz = new Mesh(new RingGeometry(0.84, 1, 36).rotateX(-Math.PI / 2), stoff);
    netz.visible = false;
    // Über Wänden und Möbeln: Man hört ja nicht, was dazwischensteht.
    netz.renderOrder = 5;
    this.szene.add(netz);
    return { netz, stoff, seit: 0, quelle: 'schritte' };
  }
  private zeigeGeraeusch(quelle: Geraeusch, x: number, z: number): void {
    const g = this.ringe[this.naechsterRing++ % Math.max(1, this.ringe.length)];
    if (!g) return;
    Object.assign(g, { seit: 0, quelle });
    g.stoff.color.set(HOERT[quelle].farbe);
    g.netz.position.set(x, 0.12, z);
    g.netz.visible = true;
  }
  private stelleRinge(dt: number): void {
    for (const g of this.ringe) {
      if (!g.netz.visible) continue;
      g.seit += dt;
      const { weit, dauer } = HOERT[g.quelle], t = g.seit / dauer;
      if (t >= 1) { g.netz.visible = false; continue; }
      // Zwei Wellen je Geräusch: Eine allein übersieht man, wenn die Hand gerade davor ist.
      const u = (t * 2) % 1;
      g.netz.scale.setScalar(0.3 + weit * Math.sqrt(u));
      g.stoff.opacity = 0.95 * (1 - u) * (1 - t * 0.4);
    }
  }
}
