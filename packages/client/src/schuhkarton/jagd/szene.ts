/**
 * Das Bild der Fangjagd: three.js ohne React, ein eigener Bildtakt. Liest in jedem Bild den Spielablauf und schiebt die
 * Modelle; es rechnet keine Regel. Schicken tut es nur eines: wohin der Zeiger des Alien in der Arena zeigt, denn das
 * weiß allein, wer die Kamera führt.
 *
 * Güte 'niedrig' (Handy): keine Schattenkarte, dafür ein runder Fleck unter jeder Figur, gröbere Auflösung.
 */
import {
  CircleGeometry, Color, DirectionalLight, DynamicDrawUsage, Group, HemisphereLight, InstancedMesh, Matrix4,
  type Material, type Mesh, MeshBasicMaterial, Object3D, PCFShadowMap, PerspectiveCamera, Scene, Vector3, WebGLRenderer,
} from 'three';

import { gleisOrt, HANDSTART, INNEN, KLAPPEN, LOKMASS, richtungVon, WAGENMASS, zugFlaechen } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { BauOrt, BauwerkArt, EreignisSicht, Flaeche, MenschZustand, Punkt, Punkt3, Rolle, Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';
import { ZUG } from '@brauweg/schuhkarton-kern/jagd/werte';

import { mische } from '../abgleich';
import type { Zeiger } from './eingabe/alien';
import { FARBE } from '../farben';
import { stosswert, type PflichtStufe } from '../modelle/alien/pflicht';
import type { Guete } from '../modelle/schnittstellen';
import { Alienfuehrung } from './alienfuehrung';
import { Bauplatz, hubIn } from './bauplatz';
import { Figuren, kletterArt } from './figuren';
import { Freiblick } from './freiblick';
import { gebautIn } from './gebaut';
import { Alienkamera, Menschkamera, strahlAufArena, type Kameralage } from './kamera';
import type { Ohr } from './klang';
import { JAGDMODELLE } from './modelle/auswahl';
import { GLASINNEN } from './modelle/glas';
import { BLINKDAUER } from './modelle/teile';
import { zugorte } from './modelle/nachschub';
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
/** Hüpft bei einem Klopfen in der Nähe das Bild, dann um so viele Meter. */
const KLOPFSTOSS = 0.09;
/** So oft fragt das Aufwärmen höchstens nach, ob die Programme übersetzt sind; danach zeichnet es trotzdem. */
const GEDULD = 200;
/** So schnell zieht sich der Arm des Alien zurück und wieder vor (je Sekunde). Vor muss er da sein, ehe die Hand zupackt. */
const ARM_WEG = 4, ARM_DA = 14;
const VORLAUF = 15;
/** Die Orte der anderen kommen auf Millimeter gerundet: Wer auf der Kante steht, steht trotzdem noch auf der Lok oder dem Wagen. */
const AUF_KANTE = 0.01;
/** Die eigene Figur gleitet zwischen zwei Takten. In dem Takt, in dem ein Wagen um die Ecke fährt, ist sie bis zu 4 cm neben ihm. */
const AUF_KANTE_EIGEN = 0.06;
/** Sekunden, in denen eine Figur beim Auf- und Absteigen zum Zug im Bild und wieder weg gleitet. */
const AUFSTEIGEN = 0.1;
/** So viele Meter vor der Mitte des ersten Wagens fährt Nummer `nr` aus zugorte(). */
const vorDemErsten = (nr: number): number => (nr === 0 ? LOKMASS.abstand : (1 - nr) * WAGENMASS.abstand);
/** `nr` wie in zugorte(), nichts neben dem Zug. Beim letzten Wechsel fehlten `rest` Meter bis zum neuen Platz, `anteil` davon noch. */
interface Mitfahrt { nr: number | undefined; rest: Punkt; anteil: number; gezeigt: Punkt }
/** Beide Stoffe der Bauwerke: Vorschau und fertig. */
const LAGEN = ['geist_passt', 'fertig'] as const;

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
  /** Alles, was wackelt, wenn das Alien die Kiste schüttelt. */
  private readonly kiste = new Group();
  private readonly vorrat: Jagdvorrat;
  private readonly figuren: Figuren;
  private readonly bauplatz: Bauplatz;
  private readonly alien: Alienfuehrung;
  private readonly gesten: ReturnType<typeof JAGDMODELLE.gesten>;
  private readonly frei: Freiblick;
  /** Für Hand und Arm des Alien. Hält die Hand jemanden, verdeckt ihn der vordere Finger sonst ganz; wer entkommen ist, sieht damit den Arm gekürzt. */
  private readonly freiInHand: Freiblick;
  private readonly flecken: InstancedMesh | null;
  /** Stellvertreter für einen Wagen in der Hand; das Zugmodell selbst bleibt, wo es ist, und stellt den Wagen dorthin. */
  private readonly wagen: Object3D[] = [];
  private readonly blinktSeit = new Map<number, number>();
  private readonly waechter: ResizeObserver;
  private readonly m = new Matrix4();
  private readonly p = new Vector3();
  private zeiger: Zeiger | null = null;
  private lage: Kameralage | null = null;
  private automatBis = 0;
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
  private geistbild: Parameters<Bauplatz['geist']>[0] = null;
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
    this.sonne.position.set(3, 26, 20);
    this.sonne.target.position.set((INNEN.x0 + INNEN.x1) / 2, 0, (INNEN.z0 + INNEN.z1) / 2);
    this.sonne.castShadow = fein;
    this.sonne.shadow.mapSize.setScalar(2048);
    Object.assign(this.sonne.shadow, { bias: -0.0006, normalBias: 0.03 });
    Object.assign(this.sonne.shadow.camera, { left: -18, right: 18, top: 14, bottom: -14, near: 1, far: 60 });
    this.szene.add(new HemisphereLight('#ffffff', '#c9b48c', 1.6), this.sonne, this.sonne.target, this.kiste);

    const vorrat = (this.vorrat = abloesung?.vorrat ?? nimmVorrat(guete));
    this.figuren = new Figuren(vorrat.menschen, guete);
    // Ausgeblendet wird nur beim Menschen. Das Alien schaut von oben, und der Zusatz kostet jeden Bildpunkt etwas.
    const mensch = rolle === 'mensch';
    this.bauplatz = new Bauplatz(vorrat, (g) => { if (mensch) this.frei.anwenden(g); });
    this.kiste.add(vorrat.arena.gruppe, vorrat.nachschub.gruppe, vorrat.teile.gruppe, this.figuren.gruppe, this.bauplatz.gruppe);
    vorrat.glaeser.forEach((g) => this.kiste.add(g.gruppe));
    for (let i = 0; i < ZUG.wagen; i++) { const w = new Object3D(); this.wagen.push(w); this.kiste.add(w); }
    this.szene.add(vorrat.tisch.gruppe, vorrat.alien.gruppe);
    vorrat.arena.ansicht(rolle);
    // Der Handschatten schreibt Tiefe und käme sonst vor allem, was auf den Boden gemalt ist: Unter ihm fehlten dann die
    // Schatten der Plattformen, und er sähe heller aus als seine Umgebung.
    for (const g of [vorrat.arena, vorrat.tisch, vorrat.nachschub, vorrat.teile]) g.gruppe.traverse((o) => {
      const m = (o as Mesh).material as Material | undefined;
      if (m?.transparent && !m.depthWrite) o.renderOrder = -2;
    });
    (mensch ? this.freiInHand : this.frei).anwenden(vorrat.alien.gruppe);
    if (mensch) for (const g of [vorrat.arena.gruppe, vorrat.nachschub.gruppe, ...vorrat.bauwerkmuster.map((b) => b.gruppe)]) this.frei.anwenden(g);

    this.gesten = JAGDMODELLE.gesten(vorrat.alien);
    this.alien = new Alienfuehrung(vorrat.alien, this.gesten, {
      figur: (id) => this.figuren.gruppeVon(id),
      wagen: (nr) => this.wagen[nr]!,
      glasVon: (id) => { const s = v.ablauf.sicht; return s?.glaeser.find((g) => (g.insassen as number[]).includes(id)) ?? null; },
      bauwerk: (id) => { const b = v.ablauf.sicht?.bauwerke.find((e) => e.id === id); return b ? { ...b.ort, y: b.ort.y + b.hub } : null; },
      wackle: (x) => { this.kiste.position.x = x; },
    });

    this.flecken = fein ? null : new InstancedMesh(
      new CircleGeometry(0.5, 20).rotateX(-Math.PI / 2),
      new MeshBasicMaterial({ color: FARBE.tinte, transparent: true, opacity: 0.22, depthWrite: false }), HOECHSTENS_FLECKEN);
    if (this.flecken) {
      this.flecken.instanceMatrix.setUsage(DynamicDrawUsage);
      this.flecken.frustumCulled = false;
      this.flecken.renderOrder = -2;
      this.kiste.add(this.flecken);
    }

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
    this.automatBis = alt.automatBis;
    this.stoss = alt.stoss;
    this.armRuhe = alt.armRuhe;
    this.mitfahrer = alt.mitfahrer;
    this.eigeneZeigen = alt.eigeneZeigen;
    alt.springtBis.forEach((t, i) => { this.springtBis[i] = t; });
    for (const [id, seit] of alt.blinktSeit) this.blinktSeit.set(id, seit);
    this.geist(alt.geistbild);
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
    return l ? { ...l.ort, blick: { x: Math.sin(l.gier), z: Math.cos(l.gier) } } : { x: 12, y: 8, z: 12, blick: { x: 0, z: -1 } };
  }
  /** Zeiger des Alien in CSS-Pixeln; `null`, wenn kein Finger liegt. Bleibt er stehen, wandert die Hand mit dem Bild weiter. */
  zeige(z: Zeiger | null): void {
    this.zeiger = z;
    if (!z) this.v.ablauf.loslassen();
  }
  /** Ort in der Arena auf der Zeichenfläche, in CSS-Pixeln ab ihrer linken oberen Ecke; `null` hinter der Kamera. */
  aufSchirm(ort: Punkt3): { x: number; y: number } | null {
    this.p.set(ort.x, ort.y, ort.z).project(this.kamera);
    return this.p.z > 1 ? null : { x: ((this.p.x + 1) / 2) * this.rand.width, y: ((1 - this.p.y) / 2) * this.rand.height };
  }
  /** Vorschau beim Bauen, `null` nimmt sie weg. */
  geist(g: { art: BauwerkArt; ort: BauOrt; passt: boolean } | null): void { this.geistbild = g; this.bauplatz.geist(g); }

  /** Was einmal geschieht und in keiner Sicht als Zustand steht. */
  ereignis(e: EreignisSicht): void {
    if (e.art === 'bauwerkBenutzt') this.bauplatz.benutze(e.id);
    if (e.art === 'nachschubDa' && e.weg === 'automat') this.automatBis = this.uhr + 1.2;
    if (e.art === 'geklopft') {
      const l = this.lage?.ort;
      if (l && this.v.rolle === 'mensch') this.stoss = Math.max(0, 1 - Math.hypot(e.x - l.x, e.y - l.y, e.z - l.z) / 9);
    }
    if (e.art === 'befreit') this.springtBis[e.glas] = this.uhr + 1.2;
  }

  entsorgen(): void {
    if (this.entsorgt) return;
    this.entsorgt = true;
    cancelAnimationFrame(this.laeuft);
    this.waechter.disconnect();
    if (this.vorn) this.blende.entsorgen();
    this.figuren.entsorgen();
    this.vorrat.entsorgen();
    if (this.flecken) { this.flecken.geometry.dispose(); (this.flecken.material as MeshBasicMaterial).dispose(); this.flecken.dispose(); }
    this.sonne.dispose();
    this.renderer.dispose();
    // Browser erlauben nur wenige Zeichenflächen zugleich; ohne das hier bliebe diese bis zum Aufräumen belegt.
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }

  // ------------------------------------------------------------ Bildtakt

  /**
   * Zeichnet jedes Modell einmal auf einen einzigen Bildpunkt. Danach liegen alle Formen und Programme schon auf der
   * Grafikkarte; sonst stockt das Bild genau dann, wenn die erste Leiter steht oder das erste Mal jemand etwas ruft.
   *
   * `einzeln`: ein Netz je Schritt, damit daneben eine Runde weiterläuft. Zuerst übersetzt die Grafikkarte alle Programme
   * nebenher, und erst wenn sie steht, wird gezeichnet; andersherum hielte das erste Zeichnen das Bild an.
   */
  *waermeVor(einzeln = true): Generator<void, void> {
    const probe = new Group(), muster = this.vorrat.bauwerkmuster;
    probe.add(...muster.map((m) => m.gruppe), ...this.figuren.muster);
    this.szene.add(probe);
    const stuecke = [...this.kiste.children, this.vorrat.tisch.gruppe, this.vorrat.alien.gruppe, ...probe.children]
      .flatMap((o) => (o === this.figuren.gruppe ? [...o.children] : einzeln ? netze(o) : [o]));
    // Nur die Bauwerke wechseln zwischen den Lagen den Stoff; alles andere steht nach der ersten Runde bereit.
    const jeLage = { geist_passt: stuecke, fertig: muster.flatMap((m) => netze(m.gruppe)) };
    const stelle = (lage: 'geist_passt' | 'fertig'): void => {
      for (const m of muster) {
        m.zustand(lage);
        m.aktualisieren(0.05);
        // Den Stoff der Vorschau gibt es erst jetzt. Ohne den Freiblick wäre er für das Spiel umsonst übersetzt.
        if (this.v.rolle === 'mensch') this.frei.anwenden(m.gruppe);
      }
    };
    // Von jeder Art ein Teil: Leere Reihen zeichnet three nicht, und ihr Programm fehlte dann.
    this.vorrat.teile.zustand([{ id: 0, art: 'brett', x: 12, y: 0, z: 6, rest: 1 }, { id: 1, art: 'knopf', x: 12, y: 0, z: 6 }]);
    this.kamera.position.set(12, 9, 16);
    this.kamera.lookAt(12, 0, 4);
    if (einzeln) {
      for (const lage of LAGEN) {
        stelle(lage);
        for (const o of jeLage[lage]) { this.renderer.compile(o, this.kamera, this.szene); yield; }
      }
      // `isReady` fragt nur nach, statt zu warten; die Typen von three kennen es nicht.
      const uebersetzt = (): boolean => (this.renderer.info.programs as unknown as { isReady(): boolean }[] | null ?? []).every((p) => p.isReady());
      for (let i = 0; i < GEDULD && !uebersetzt(); i++) yield;
    }
    this.renderer.setViewport(0, 0, 1, 1);
    for (const lage of LAGEN) {
      stelle(lage);
      if (!einzeln) this.zeichneProbe(); else for (const o of jeLage[lage]) { this.zeichneProbe(stuecke, o); yield; }
    }
    for (const m of muster) m.gruppe.removeFromParent();
    for (const o of this.figuren.muster) o.removeFromParent();
    this.szene.remove(probe);
    this.vorrat.teile.zustand([]);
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

  /** Vom Bildschirm in die Arena. Je Bild neu: Schiebt sich das Bild unter einem ruhenden Finger weiter, zeigt er woandershin. */
  private fuehreHand(): void {
    const z = this.zeiger, r = this.rand, s = this.v.ablauf.sicht;
    if (!z || !this.lage || !this.v.ablauf.handFrei) return;
    this.p.set(((z.x - r.left) / r.width) * 2 - 1, 1 - ((z.y - r.top) / r.height) * 2, 0.5).unproject(this.kamera).sub(this.kamera.position).normalize();
    const p = strahlAufArena(this.kamera.position, this.p, s ? gebautIn(s).flaechen : []);
    if (p) this.v.ablauf.fuehre(p, z.greift);
  }

  // ------------------------------------------------------------ Stellen

  private stelle(b: Ablaufbild, dt: number): void {
    const { vorrat } = this;
    if (b.frisch) { this.alien.neu(); this.blinktSeit.clear(); this.mitfahrer.clear(); this.kiste.position.x = 0; }
    this.stelleAlien(b, dt);
    for (; this.vorlauf > 0; this.vorlauf--) this.stelleAlien(b, 0.1);
    this.stelleNachschub(b);
    this.stelleTeile(b);
    this.bauplatz.stelle(b.neu, dt, b.frisch, (w) => hubIn(b, w));
    this.stelleGlaeser(b, dt);
    this.stelleMenschen(b, dt);
    this.stelleKamera(b, dt);
    vorrat.arena.aktualisieren(dt);
    vorrat.nachschub.aktualisieren(dt);
    vorrat.teile.aktualisieren(dt);
    vorrat.tisch.aktualisieren(dt);
  }

  private stelleAlien(b: Ablaufbild, dt: number): void {
    // Die eigene Hand folgt dem Neuesten, die fremde dem, was man auch von den Figuren sieht.
    const s = b.hand ? b.neu : b.bis, a = s.alien;
    const hand = b.hand ?? { x: mische(b.von.alien.hand.x, a.hand.x, b.t), z: mische(b.von.alien.hand.z, a.hand.z, b.t) };
    this.alien.reissAnteil = a.reisst ? s.bauwerke.find((e) => e.id === a.reisst!.bauwerk)?.wackelt ?? 0 : 0;
    this.alien.stelle(a, b.hand ? s.zeit : mische(b.von.zeit, s.zeit, b.t), hand, dt, gebautIn(s).flaechen);
    this.gesten.aktualisieren(dt);
    this.vorrat.alien.aktualisieren(dt);
  }

  private stelleNachschub(b: Ablaufbild): void {
    const { nachschub } = this.vorrat, n = b.neu.nachschub;
    for (const k of n.klappen) {
      nachschub.klappe(k.nr, k.zustand === 'voll' ? 'auf' : k.zustand === 'angekuendigt' ? 'klappert' : 'zu');
      const ort = KLAPPEN[k.nr], hinein = ort && richtungVon(ort.viertel);
      nachschub.paeckchen(k.nr, k.zustand === 'voll' && hinein ? { x: ort.x + hinein.x * 0.25, y: ort.y, z: ort.z + hinein.z * 0.25, dreh: Math.atan2(hinein.x, hinein.z) } : null);
    }
    const teile: { x: number; z: number; dreh: number; y?: number }[] = zugorte(b.zugStrecke);
    this.wagen.forEach((w, i) => {
      const t = teile[i + 1]!;
      if (this.alien.haeltWagen(i)) { this.kiste.worldToLocal(w.getWorldPosition(this.p)); teile[i + 1] = { ...t, x: this.p.x, z: this.p.z, y: this.p.y }; } else w.position.set(t.x, 0, t.z);
    });
    nachschub.zug(teile);
    nachschub.automat(this.uhr < this.automatBis ? 'wirft' : n.automat.arbeitet ? 'rattert' : 'steht');
  }

  /**
   * Fährt der Zug im Bild weiter vorn als in der angezeigten Sicht, muss alles mit, was darauf liegt. Außerdem fährt er im Bild
   * einen Bogen um die Ecke, der Kern führt ihn und alles darauf scharf herum. `nr` wie in zugorte(), 0 ist die Lok. `eigen`: Die
   * eigene Figur ist vorhergesagt wie der Zug, ihr fehlt nur der Bogen.
   */
  private zugversatz(b: Ablaufbild, nr: number, eigen = false): Punkt {
    const vor = vorDemErsten(nr), o = eigen ? b.zugStrecke : b.von.nachschub.zug.strecke, n = eigen ? b.zugStrecke : b.bis.nachschub.zug.strecke;
    // Beide Orte und dann dazwischen, wie bei allem, was darauf liegt: In dem Takt um die Ecke geht das quer über sie hinweg.
    const da = zugorte(b.zugStrecke)[nr]!, nach = gleisOrt(n + vor), von = Math.abs(n - o) > 2 ? nach : gleisOrt(o + vor);
    return { x: da.x - mische(von.x, nach.x, b.t), z: da.z - mische(von.z, nach.z, b.t) };
  }

  private stelleTeile(b: Ablaufbild): void {
    const da = new Set<number>();
    this.vorrat.teile.zustand(b.bis.teile.map((t) => {
      const alt = b.von === b.bis ? undefined : b.von.teile.find((e) => e.id === t.id);
      const f = !alt || Math.hypot(t.x - alt.x, t.y - alt.y, t.z - alt.z) > 1.5 ? 1 : b.t, a = alt ?? t;
      const s = t.wagen === null ? { x: 0, z: 0 } : this.zugversatz(b, t.wagen + 1);
      const ort = { id: t.id, art: t.art, x: mische(a.x, t.x, f) + s.x, y: mische(a.y, t.y, f), z: mische(a.z, t.z, f) + s.z };
      if (!t.blinkt) return ort;
      // Der Server sagt nur, DASS es bald verschwindet; wie weit das Blinken ist, zählt jedes Gerät ab da selbst.
      da.add(t.id);
      const seit = this.blinktSeit.get(t.id) ?? this.uhr;
      this.blinktSeit.set(t.id, seit);
      return { ...ort, rest: Math.max(0.1, BLINKDAUER - (this.uhr - seit)) };
    }));
    for (const id of this.blinktSeit.keys()) if (!da.has(id)) this.blinktSeit.delete(id);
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

  /** Alle, die im letzten Bild frei standen. Wer neu dazukommt, steht sofort richtig. */
  private mitfahrer = new Map<number, Mitfahrt>();
  /** So weit steht die eigene Figur im Bild neben ihrem Ort in der Vorhersage; die Kamera geht mit. */
  private eigenversatz: Punkt = { x: 0, z: 0 };
  private stelleMenschen(b: Ablaufbild, dt: number): void {
    const bisher = this.mitfahrer, jetzt = this.mitfahrer = new Map<number, Mitfahrt>(), { eigen } = b, ich = b.neu.ich.mensch;
    const mitfahrt = (id: number, { x, y, z }: Punkt3, zustand: MenschZustand, zug: readonly Flaeche[], luft: number, versatz: (nr: number) => Punkt): Punkt => {
      const war = bisher.get(id), k = zug.find((e) => Math.abs(y - e.y) <= 0.15 && Math.abs(x - e.x) <= e.b / 2 + luft && Math.abs(z - e.z) <= e.t / 2 + luft);
      // Wer auf dem Zug hochspringt, fliegt mit dessen Tempo weiter und bleibt über ihm.
      const nr = k ? (k.id === 'lok' ? 0 : Number(k.id.slice('wagen-'.length)) + 1) : zustand === 'springt' || zustand === 'faellt' ? war?.nr : undefined;
      const ziel = nr === undefined ? { x: 0, z: 0 } : versatz(nr), neu = war && war.nr !== nr ? war.gezeigt : null;
      const rest = neu ? { x: neu.x - ziel.x, z: neu.z - ziel.z } : war?.rest ?? ziel, anteil = Math.max(0, (neu ? 1 : war?.anteil ?? 0) - dt / AUFSTEIGEN);
      const gezeigt = { x: ziel.x + rest.x * anteil, z: ziel.z + rest.z * anteil };
      jetzt.set(id, { nr, rest, anteil, gezeigt });
      return gezeigt;
    };
    // Gepackt ist sie ein paar Bilder früher, als die Hand im Bild zugreift. Bis dahin gleitet sie vom Zug weg wie beim Absteigen.
    const eigenerZug = eigen?.gefuehrt ? [] : zugFlaechen({ ...b.neu.nachschub.zug, strecke: b.zugStrecke, vorher: b.zugStrecke });
    this.eigenversatz = eigen && ich !== null && !this.alien.haelt(ich)
      ? mitfahrt(ich, eigen, eigen.figur.zustand, eigenerZug, AUF_KANTE_EIGEN, (nr) => this.zugversatz(b, nr, true))
      : { x: 0, z: 0 };
    const zug = zugFlaechen(b.bis.nachschub.zug);
    this.figuren.stelle(b, dt, (id) => this.alien.haelt(id), (id) => kletterArt(b.bis, id),
      (m) => (eigen && m.id === ich ? this.eigenversatz : mitfahrt(m.id, m, m.zustand, zug, AUF_KANTE, (nr) => this.zugversatz(b, nr))),
      this.eigeneZeigen, gebautIn(b.bis).flaechen);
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
    const { kamera } = this, s = this.eigenversatz, e = b.eigen && { ...b.eigen, x: b.eigen.x + s.x, z: b.eigen.z + s.z };
    let l: Kameralage;
    if (e) {
      const inHand = this.alien.haelt(b.neu.ich.mensch!), g = this.figuren.gruppeVon(b.neu.ich.mensch!);
      const f = e.figur, haengt = !e.gefuehrt && (f.klettertAn !== null || f.hochzug !== null);
      const ort = inHand && g ? this.kiste.worldToLocal(g.getWorldPosition(this.p)) : e;
      if (b.frisch) this.kameraMensch.neu(e.winkel);
      const k = this.kameraMensch.bild(dt, {
        x: ort.x, y: ort.y, z: ort.z, winkel: e.winkel, tempo: e.gefuehrt ? 0 : e.tempo, amBoden: f.amBoden && !inHand, klettert: haengt,
        wand: haengt ? this.wandVon(b.neu, f.klettertAn) ?? e.winkel : null,
        // Die angezeigte Sicht und nicht die neueste: Dort steht der Korb höher als die Füße im Bild und zählte nicht als Boden.
      }, gebautIn(b.bis).flaechen);
      this.eigeneZeigen = k.figurZeigen;
      l = k;
    } else {
      if (b.frisch) this.kameraAlien.halte();
      l = this.kameraAlien.bild(dt, b.hand ?? b.neu.alien.hand, kamera.aspect);
    }

    this.lage = l;
    const pf = this.alien.pflicht, beben = this.v.rolle === 'mensch' && pf ? stosswert(pf.stufe as PflichtStufe, pf.t) * 0.06 : 0;
    this.stoss = Math.max(0, this.stoss - dt * 3);
    const y = beben + Math.sin(this.uhr * 60) * this.stoss * KLOPFSTOSS;
    kamera.position.set(l.ort.x + this.kiste.position.x * (e ? 0.6 : 0), l.ort.y + y, l.ort.z);
    kamera.rotation.set(-l.neigung, l.gier + Math.PI, 0, 'YXZ');
    const nah = e ? 0.12 : 1;
    if (kamera.fov !== l.oeffnung || kamera.near !== nah || this.seitenAlt !== kamera.aspect) {
      Object.assign(kamera, { fov: l.oeffnung, near: nah });
      this.seitenAlt = kamera.aspect;
      kamera.updateProjectionMatrix();
    }
    const { width, height } = this.renderer.domElement, { ich, menschen } = b.neu;
    if (e) {
      const inHand = this.alien.haelt(ich.mensch!), g = this.figuren.gruppeVon(ich.mensch!), o = inHand && g ? g.getWorldPosition(this.p) : e;
      const fuss = { x: o.x, y: menschen.find((m) => m.id === ich.mensch)?.imGlas == null ? o.y : GLASINNEN.boden, z: o.z };
      this.frei.stelle(kamera, fuss, width, height);
      this.freiInHand.stelle(kamera, inHand ? fuss : null, width, height, true);
      this.freiInHand.ganz();
    } else if (this.v.rolle === 'mensch') {
      // Wer entkommen ist, schaut nur noch zu, und zwar auf den ganzen Karton. `frei` hängt hier an der Arena; der Arm ist der andere.
      this.frei.stelle(kamera, null, width, height);
      this.kuerzeArm(this.freiInHand, b, dt);
      this.freiInHand.stelle(kamera, null, width, height);
    } else {
      const t = b.neu.alien.traegt, g = t?.art === 'mensch' ? this.figuren.gruppeVon(t.id) : null;
      this.kuerzeArm(this.frei, b, dt);
      this.frei.stelle(kamera, g && t?.art === 'mensch' && this.alien.haelt(t.id) ? g.getWorldPosition(this.p) : null, width, height, true);
    }
  }
  private seitenAlt = 0;

  /** Durch die Kamera des Alien schaut auch, wer entkommen ist: Auch dem läge der Arm sonst quer über der halben Arena. */
  private kuerzeArm(frei: Freiblick, b: Ablaufbild, dt: number): void {
    // Dieselbe Sicht wie in `stelleAlien`: Sonst fehlten die Hände am Rand, solange die Kiste im Bild noch wackelt.
    const { alien } = b.hand ? b.neu : b.bis;
    const ruht = this.alien.ruht ? 1 : 0;
    this.armRuhe += (ruht - this.armRuhe) * (1 - Math.exp(-(ruht ? ARM_WEG : ARM_DA) * dt));
    frei.naehe(this.kamera, this.alien.ort ?? { ...HANDSTART, y: 0 }, alien.schuettelt !== null || alien.klopft !== null, this.armRuhe);
  }

  /** Richtung der Wand, an der eine Leiter lehnt. Auch gebaute Leitern zählen. */
  private wandVon(s: Sicht, id: string | null): number | null {
    if (id === null) return null;
    const k = gebautIn(s).kletterstellen.find((e) => e.id === id);
    return k ? (k.viertel * Math.PI) / 2 : null;
  }
}
