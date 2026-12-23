/**
 * Das Bild: three.js ohne React, ein eigener Bildtakt. Liest in jedem Bild den Spielablauf und schiebt
 * die Modelle; es rechnet keine Regel und schickt nichts.
 *
 * Güte 'niedrig' (Handy): keine Schattenkarte, dafür ein runder Fleck unter allem, gröbere Auflösung.
 */
import {
  ACESFilmicToneMapping, AmbientLight, CircleGeometry, Color, DirectionalLight, DynamicDrawUsage, Group, HemisphereLight,
  InstancedMesh, Matrix4, MeshBasicMaterial, PCFSoftShadowMap, PerspectiveCamera, Plane, Raycaster, Scene, SpotLight,
  Vector2, Vector3, WebGLRenderer,
} from 'three';

import { HAUS, klemme } from '@brauweg/schuhkarton-kern/haus';
import type { MenschId, MoebelArt, Punkt, Sicht } from '@brauweg/schuhkarton-kern/typen';
import { MOEBEL } from '@brauweg/schuhkarton-kern/werte';

import { mische, mischeWinkel } from './abgleich';
import { FARBE } from './farben';
import { alienKamera, gierAufTisch, menschKamera, type Kameralage } from './kamera';
import { MODELLE } from './modelle/auswahl';
import { kipplage } from './modelle/kipplage';
import type { Alienmodell, Guete, Hausmodell, Menschmodell, Moebelmodell, Tischmodell } from './modelle/schnittstellen';
import type { Bild } from './spielablauf';

export type { Guete } from './modelle/schnittstellen';

export interface Messung { aufrufe: number; dreiecke: number; bilderJeSekunde: number }
/** Heller Fleck des Alien in Bruchteilen des Bildes; null = alles dunkel. */
export type Scharf = { x: number; y: number; rx: number; ry: number } | null;

export interface SzeneVorgabe {
  halter: HTMLElement;
  guete: Guete;
  bild: (jetzt: number) => Bild | null;
  /** Einmalig, wenn das Gerät die Güte dauerhaft nicht schafft. */
  zuLangsam?: () => void;
  /** In jedem Bild, nur beim Alien. */
  scharf?: (s: Scharf) => void;
}

/** Weiter als das springt nichts in einem Takt; dann war es ein Ortswechsel und wird nicht gemischt. */
const SPRUNG = 1.5;
const HIMMEL = { tag: new Color(FARBE.papier), nacht: new Color('#1d1b2b') };
const daempfe = (von: number, nach: number, dt: number, tempo: number): number => von + (nach - von) * (1 - Math.exp(-dt * tempo));

interface Moebelstueck { modell: Moebelmodell; art: MoebelArt; traeger: MenschId | null }
interface Figur { modell: Menschmodell; x: number; z: number; da: boolean; haelt: number | null }

export class Szene {
  /** Blickrichtung der Kamera; die Eingabe rechnet damit den Daumen in Weltachsen um. */
  gier = 0;
  private readonly renderer: WebGLRenderer;
  private readonly szene = new Scene();
  private readonly kamera = new PerspectiveCamera(50, 1, 0.1, 80);
  private readonly himmel = new HemisphereLight('#ffffff', '#c9b48c', 1.6);
  private readonly grund = new AmbientLight('#8f93c9', 0);
  private readonly sonne = new DirectionalLight('#fff3da', 2);
  private readonly lampe = new SpotLight('#fff0c0', 0, 40, 0.16, 0.5, 0);
  private readonly bewohner = new Group();
  private readonly alienDreher = new Group();
  private readonly haus: Hausmodell;
  private readonly tisch: Tischmodell;
  private readonly alien: Alienmodell;
  private readonly moebel = new Map<number, Moebelstueck>();
  private readonly figuren = new Map<MenschId, Figur>();
  private readonly flecken: InstancedMesh | null;
  private readonly waechter: ResizeObserver;
  private readonly strahl = new Raycaster();
  private geschenk: { art: MoebelArt; modell: Moebelmodell } | null = null;
  private zimmer = 0;
  private rolle: Sicht['ich']['rolle'] | null = null;
  private tageslicht = 1;
  private lampeAn = false;
  private lage: Kameralage | null = null;
  private laeuft = 0;
  private zuletzt = 0;
  private messzeit = 0;
  private messbilder = 0;
  private langsam = 0;
  private bilderJeSekunde = 0;
  private entsorgt = false;

  constructor(private readonly v: SzeneVorgabe) {
    const { guete, halter } = v, fein = guete === 'hoch';
    this.renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, fein ? 2 : 1.5));
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.shadowMap.enabled = fein;
    this.renderer.shadowMap.type = PCFSoftShadowMap;
    halter.append(this.renderer.domElement);

    this.szene.background = HIMMEL.tag.clone();
    this.sonne.castShadow = fein;
    this.sonne.shadow.mapSize.set(2048, 2048);
    this.sonne.shadow.radius = 5;
    this.sonne.shadow.bias = -0.0006;
    this.sonne.shadow.normalBias = 0.03;
    this.szene.add(this.himmel, this.grund, this.sonne, this.sonne.target, this.lampe, this.lampe.target, this.bewohner, this.alienDreher);

    this.haus = MODELLE.haus({ guete });
    this.tisch = MODELLE.tisch({ guete });
    this.alien = MODELLE.alien({ guete });
    this.szene.add(this.haus.gruppe, this.tisch.gruppe);
    this.alienDreher.add(this.alien.gruppe);

    this.flecken = fein ? null : new InstancedMesh(
      new CircleGeometry(0.5, 20).rotateX(-Math.PI / 2),
      new MeshBasicMaterial({ color: FARBE.tinte, transparent: true, opacity: 0.22, depthWrite: false }), 64);
    if (this.flecken) {
      this.flecken.instanceMatrix.setUsage(DynamicDrawUsage);
      this.flecken.frustumCulled = false;
      this.bewohner.add(this.flecken);
    }

    this.waechter = new ResizeObserver(() => this.groesse());
    this.waechter.observe(halter);
    this.groesse();
    this.laeuft = requestAnimationFrame(this.zeichne);
  }

  get messung(): Messung {
    const { calls, triangles } = this.renderer.info.render;
    return { aufrufe: calls, dreiecke: triangles, bilderJeSekunde: this.bilderJeSekunde };
  }

  /** Punkt auf Höhe `hoehe` unter einer Stelle des Bildschirms; null, wenn der Strahl darüber hinausgeht. */
  bodenpunkt(clientX: number, clientY: number, hoehe: number): Punkt | null {
    const r = this.renderer.domElement.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return null;
    this.strahl.setFromCamera(new Vector2(((clientX - r.left) / r.width) * 2 - 1, 1 - ((clientY - r.top) / r.height) * 2), this.kamera);
    const p = this.strahl.ray.intersectPlane(new Plane(new Vector3(0, 1, 0), -hoehe), new Vector3());
    return p && { x: p.x, z: p.z };
  }

  entsorgen(): void {
    if (this.entsorgt) return;
    this.entsorgt = true;
    cancelAnimationFrame(this.laeuft);
    this.waechter.disconnect();
    for (const m of this.moebel.values()) m.modell.entsorgen();
    for (const f of this.figuren.values()) f.modell.entsorgen();
    this.geschenk?.modell.entsorgen();
    this.haus.entsorgen();
    this.tisch.entsorgen();
    this.alien.entsorgen();
    if (this.flecken) { this.flecken.geometry.dispose(); (this.flecken.material as MeshBasicMaterial).dispose(); this.flecken.dispose(); }
    this.sonne.dispose();
    this.lampe.dispose();
    this.renderer.dispose();
    // Browser erlauben nur wenige Zeichenflächen zugleich; ohne das hier bliebe diese bis zum Aufräumen belegt.
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }

  // ------------------------------------------------------------ Bildtakt

  private readonly zeichne = (ms: number): void => {
    if (this.entsorgt) return;
    this.laeuft = requestAnimationFrame(this.zeichne);
    const jetzt = performance.now() / 1000;
    const dt = this.zuletzt === 0 ? 0 : Math.min(0.1, (ms - this.zuletzt) / 1000);
    this.miss((ms - this.zuletzt) / 1000);
    this.zuletzt = ms;
    const b = this.v.bild(jetzt);
    if (!b) return;
    this.stelle(b, Math.max(0, dt));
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
  }

  // ------------------------------------------------------------ Stellen

  private stelle(b: Bild, dt: number): void {
    const { bis: s, von, t } = b;
    if (this.rolle !== s.ich.rolle) { this.rolle = s.ich.rolle; this.haus.ansicht?.(s.ich.rolle); this.lage = null; }
    if (this.zimmer !== s.zimmer) { this.zimmer = s.zimmer; this.haus.zimmerZeigen(s.zimmer); this.richteSonne(s); }
    for (const w of ['vorn', 'links', 'rechts'] as const) this.haus.wandHeben(w, mische(von.alien.waende[w], s.alien.waende[w], t));
    const neigung = mische(von.alien.neigung, s.alien.neigung, t), kipp = kipplage(neigung, s.zimmer);
    this.haus.kippen(neigung);
    this.bewohner.position.set(kipp.x, kipp.y, 0);
    this.bewohner.rotation.z = kipp.winkel;

    // Ist das Alien blind, kommen keine Figuren und Möbel: Der letzte Stand bleibt dunkel stehen.
    if (!s.blind) {
      if (!von.blind || s === von) { this.stelleMenschen(b, dt); this.stelleMoebel(b); } else { this.stelleMenschen({ ...b, von: s, t: 1 }, dt); this.stelleMoebel({ ...b, von: s, t: 1 }); }
      this.stelleFlecken();
    }
    this.stelleAlien(b, dt);
    this.stelleLicht(s, dt);
    this.stelleKamera(b, dt);
    this.haus.aktualisieren(dt);
    this.tisch.aktualisieren(dt);
    this.alien.aktualisieren(dt);
    for (const m of this.moebel.values()) m.modell.aktualisieren(dt);
    for (const f of this.figuren.values()) f.modell.aktualisieren(dt);
  }

  private stelleMoebel({ von, bis, t }: Bild): void {
    const da = new Set<number>();
    for (const m of bis.moebel) {
      da.add(m.id);
      let stueck = this.moebel.get(m.id);
      if (!stueck) {
        stueck = { modell: MODELLE.moebel(m.art, { guete: this.v.guete }), art: m.art, traeger: null };
        this.moebel.set(m.id, stueck);
        this.bewohner.add(stueck.modell.gruppe);
      }
      const { gruppe } = stueck.modell;
      stueck.modell.zustand(m.zustand);
      const traeger = m.getragenVon !== null && this.figuren.get(m.getragenVon)?.da ? m.getragenVon : null;
      if (traeger !== stueck.traeger) {
        if (stueck.traeger !== null) this.figuren.get(stueck.traeger)?.modell.tragen(null);
        if (traeger === null) { this.bewohner.add(gruppe); gruppe.scale.setScalar(1); gruppe.rotation.set(0, 0, 0); }
        else this.figuren.get(traeger)!.modell.tragen(gruppe);
        stueck.traeger = traeger;
      }
      if (traeger !== null) continue;
      const alt = von === bis ? m : von.moebel.find((k) => k.id === m.id) ?? m;
      const f = Math.hypot(m.x - alt.x, m.z - alt.z) > SPRUNG ? 1 : t;
      gruppe.position.set(mische(alt.x, m.x, f), HAUS.boden + mische(alt.y, m.y, f), mische(alt.z, m.z, f));
      gruppe.rotation.y = m.viertel * (Math.PI / 2);
    }
    for (const [id, m] of this.moebel) {
      if (da.has(id)) continue;
      if (m.traeger !== null) this.figuren.get(m.traeger)?.modell.tragen(null);
      m.modell.gruppe.removeFromParent();
      m.modell.entsorgen();
      this.moebel.delete(id);
    }
  }

  private stelleMenschen({ von, bis, t, eigen }: Bild, dt: number): void {
    const da = new Set<MenschId>();
    for (const m of bis.menschen) {
      if (m.ort === 'frei') continue;
      da.add(m.id);
      let f = this.figuren.get(m.id);
      const neu = !f || !f.da;
      if (!f) {
        f = { modell: MODELLE.mensch({ farbe: m.id, guete: this.v.guete }), x: m.x, z: m.z, da: true, haelt: null };
        this.figuren.set(m.id, f);
        this.bewohner.add(f.modell.gruppe);
      }
      f.da = true;
      const ich = eigen !== null && m.id === bis.ich.mensch;
      const alt = von === bis ? m : von.menschen.find((k) => k.id === m.id && k.ort === m.ort) ?? m;
      const mischen = Math.hypot(m.x - alt.x, m.z - alt.z) > SPRUNG ? 1 : t;
      const x = ich ? eigen.x : mische(alt.x, m.x, mischen), z = ich ? eigen.z : mische(alt.z, m.z, mischen);
      // Unscharfe Figuren kennt das Gerät nur auf den Meter genau; sie gleiten, statt zu springen.
      if (m.unscharf && !neu) { f.x = daempfe(f.x, x, dt, 4); f.z = daempfe(f.z, z, dt, 4); } else { f.x = x; f.z = z; }
      const { gruppe } = f.modell;
      gruppe.visible = m.zustand !== 'versteckt' || ich;
      gruppe.position.set(f.x, (m.ort === 'haus' ? HAUS.boden : 0) + mische(alt.y, m.y, mischen), f.z);
      gruppe.rotation.y = neu ? m.winkel : mischeWinkel(gruppe.rotation.y, ich ? eigen.winkel : m.winkel, 1 - Math.exp(-dt * 14));
      f.modell.zustand(ich && m.zustand === 'steht' && eigen.tempo > 0.1 ? 'laeuft' : m.zustand, ich ? eigen.tempo : m.tempo);
      f.modell.zeichen(m.zeichen);
    }
    for (const [id, f] of this.figuren) if (!da.has(id)) { f.da = false; f.modell.gruppe.visible = false; }
  }

  private stelleFlecken(): void {
    const netz = this.flecken;
    if (!netz) return;
    const m = new Matrix4();
    let n = 0;
    const lege = (x: number, y: number, z: number, b: number, t: number): void => {
      if (n < 64) netz.setMatrixAt(n++, m.makeScale(b, 1, t).setPosition(x, y + 0.012 + n * 0.0002, z));
    };
    for (const f of this.figuren.values()) if (f.modell.gruppe.visible) lege(f.x, f.modell.gruppe.position.y, f.z, 0.62, 0.62);
    for (const k of this.moebel.values()) {
      const p = k.modell.gruppe.position, w = MOEBEL[k.art];
      if (k.traeger !== null || p.y > HAUS.boden + 0.05 || !w.fest) continue;
      const quer = Math.abs(Math.sin(k.modell.gruppe.rotation.y)) > 0.5;
      lege(p.x, HAUS.boden, p.z, (quer ? w.t : w.b) * 1.3, (quer ? w.b : w.t) * 1.3);
    }
    netz.count = n;
    netz.instanceMatrix.needsUpdate = true;
  }

  private stelleAlien({ von, bis: s, t, alien }: Bild, dt: number): void {
    const a = s.alien, alt = von.alien;
    const hand = alien?.hand ?? { x: mische(alt.hand.x, a.hand.x, t), y: mische(alt.hand.y, a.hand.y, t), z: mische(alt.hand.z, a.hand.z, t) };
    const blick = alien?.blick ?? { x: mische(alt.blick.x, a.blick.x, t), z: mische(alt.blick.z, a.blick.z, t) };
    // Das Alien „dreht das Haus“: Die Welt bleibt stehen, es selbst wandert um das Haus herum.
    const mx = (s.zimmer * HAUS.zimmerBreite) / 2, mz = HAUS.tiefe / 2, d = this.alienDreher;
    const drehung = alien?.drehung ?? mischeWinkel(alt.drehung, a.drehung, t);
    d.rotation.y = drehung;
    d.position.set(mx - Math.cos(drehung) * mx - Math.sin(drehung) * mz, 0, mz + Math.sin(drehung) * mx - Math.cos(drehung) * mz);
    d.updateMatrixWorld();
    this.alien.stimmung(a.wach ? a.stimmung : 'schlaeft');
    this.alien.blick({ x: blick.x, y: HAUS.boden + 0.6, z: blick.z });
    this.alien.hand(a.wach && !a.schautWeg ? hand : null, a.haelt ? 1 : a.greift ? 0.8 : 0);
    if (a.lampe !== this.lampeAn) { this.lampeAn = a.lampe; this.alien.lampe(a.lampe); }
    const ding = a.haelt?.art === 'geschenk' ? a.haelt.ding : null;
    if (ding !== (this.geschenk?.art ?? null)) {
      this.alien.halten(null);
      this.geschenk?.modell.gruppe.removeFromParent();
      this.geschenk?.modell.entsorgen();
      this.geschenk = ding ? { art: ding, modell: MODELLE.moebel(ding, { guete: this.v.guete }) } : null;
      if (this.geschenk) this.alien.halten(this.geschenk.modell.gruppe);
    }
    // Der Lichtkegel kommt aus Kopfhöhe, von der Seite, an der das Alien gerade sitzt.
    const lx = mx + Math.sin(drehung) * 8.5, lz = mz + Math.cos(drehung) * 8.5;
    this.lampe.position.set(lx, 9, lz);
    this.lampe.target.position.set(blick.x, HAUS.boden, blick.z);
    this.lampe.angle = Math.atan(a.scharfRadius / Math.hypot(9, lx - blick.x, lz - blick.z));
    this.lampe.intensity = daempfe(this.lampe.intensity, a.lampe ? 6 : 0, dt, 14);
  }

  private richteSonne(s: Sicht): void {
    const mx = (s.zimmer * HAUS.zimmerBreite) / 2, halb = mx + 4;
    this.sonne.position.set(mx - 9, 18, 10);
    this.sonne.target.position.set(mx, 0, 2.5);
    const k = this.sonne.shadow.camera;
    k.left = -halb; k.right = halb; k.top = 10; k.bottom = -10; k.near = 1; k.far = 45;
    k.updateProjectionMatrix();
  }

  private stelleLicht(s: Sicht, dt: number): void {
    this.tageslicht = daempfe(this.tageslicht, s.uhr.phase === 'nacht' ? 0 : 1, dt, 1.6);
    const l = this.tageslicht;
    this.haus.tageslicht(l);
    this.tisch.tageslicht(l);
    this.himmel.intensity = mische(0.12, 1.5, l);
    this.grund.intensity = mische(1.1, 0, l);
    this.sonne.intensity = mische(0.18, 2.1, l);
    (this.szene.background as Color).lerpColors(HIMMEL.nacht, HIMMEL.tag, l);
  }

  private stelleKamera(b: Bild, dt: number): void {
    const { bis: s } = b;
    let soll: Kameralage;
    if (s.ich.rolle === 'alien') {
      soll = alienKamera(s.zimmer, b.alien?.drehung ?? s.alien.drehung, this.kamera.aspect);
    } else {
      const ich = s.menschen.find((m) => m.id === s.ich.mensch);
      // Schon entkommen: von oben zusehen, wie es den anderen ergeht.
      if (!ich || ich.ort === 'frei') soll = alienKamera(s.zimmer, 0, this.kamera.aspect);
      else {
        const p = { x: b.eigen?.x ?? ich.x, y: ich.y, z: b.eigen?.z ?? ich.z, ort: ich.ort };
        const gier = ich.ort === 'haus' ? 0 : gierAufTisch(p, s.zimmer);
        this.gier = ich.ort === 'haus' && Math.abs(this.gier) < 0.01 ? 0 : mischeWinkel(this.gier, gier, 1 - Math.exp(-dt * 2.5));
        soll = menschKamera(p, s.zimmer, this.gier);
      }
    }
    const alt = this.lage;
    // Kleine Wege weich, große (Tisch, zurück ins Haus) als Schnitt: Ein Flug durch die Wand verwirrt nur.
    const weich = alt && Math.hypot(alt.ort.x - soll.ort.x, alt.ort.z - soll.ort.z) < 8 ? 1 - Math.exp(-dt * (s.ich.rolle === 'alien' ? 6 : 12)) : 1;
    const l: Kameralage = !alt || weich === 1 ? soll : {
      ort: { x: mische(alt.ort.x, soll.ort.x, weich), y: mische(alt.ort.y, soll.ort.y, weich), z: mische(alt.ort.z, soll.ort.z, weich) },
      gier: soll.gier, neigung: soll.neigung, hebung: soll.hebung,
      oeffnung: mische(alt.oeffnung, soll.oeffnung, weich), nah: soll.nah,
    };
    // Die Nahebene gehört zum Ort: Hinkt die Kamera nach, darf sie weder die Figur noch die Wand treffen.
    if (s.ich.rolle === 'mensch' && l.gier === 0 && l.ort.z < 0) l.nah = Math.max(0.1, -l.ort.z + 0.06);
    this.lage = l;
    const k = this.kamera;
    k.position.set(l.ort.x, l.ort.y, l.ort.z);
    k.rotation.set(l.neigung, l.gier + Math.PI, 0, 'YXZ');
    k.fov = l.oeffnung;
    k.near = l.nah;
    // setViewOffset rechnet die Projektion mit; bei Hebung 0 bleibt sie mittig.
    k.setViewOffset(1000 * k.aspect, 1000, 0, -1000 * l.hebung, 1000 * k.aspect, 1000);
    k.updateMatrixWorld();
    if (this.v.scharf) this.v.scharf(s.ich.rolle === 'alien' && !s.blind ? this.fleck(b) : null);
  }

  /** Wo der scharfe Bereich auf dem Bildschirm liegt. */
  private fleck(b: Bild): Scharf {
    const blick = b.alien?.blick ?? b.bis.alien.blick, r = b.bis.alien.scharfRadius, gier = this.lage!.gier;
    const auf = (x: number, z: number): Vector3 => new Vector3(x, HAUS.boden, z).project(this.kamera);
    const m = auf(blick.x, blick.z);
    const q = auf(blick.x - Math.cos(gier) * r, blick.z + Math.sin(gier) * r), l = auf(blick.x + Math.sin(gier) * r, blick.z + Math.cos(gier) * r);
    return { x: klemme((m.x + 1) / 2, -1, 2), y: klemme((1 - m.y) / 2, -1, 2), rx: Math.abs(q.x - m.x) / 2, ry: Math.abs(l.y - m.y) / 2 };
  }
}
