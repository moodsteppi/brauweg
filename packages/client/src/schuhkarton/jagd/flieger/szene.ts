/**
 * Was am Weg durch die Luft im Bild geschieht und nicht am Haus hängt: der Haken auf seinem Flug, das Fadenkreuz, das fliegende Papierflugzeug, das Knäuel nach einem Absturz,
 * sein Schatten, Wind, und die Augenblicke, in denen das Raumschiff zündet, ins Rolltor kracht und wieder aufschlägt, oder in denen der Kaugummi im Loch platzt. Die Szene (szene.ts) reicht nur Ereignisse und jedes Bild herein.
 */
import { DoubleSide, Group, InstancedMesh, BoxGeometry, Matrix4, Mesh, MeshBasicMaterial, Quaternion, RingGeometry, PlaneGeometry, Shape, ShapeGeometry, Vector2, Vector3, type Object3D } from 'three';

import { RAUMSCHIFF } from '@brauweg/schuhkarton-kern/jagd/arena';
import { LOCH, zielstelle } from '@brauweg/schuhkarton-kern/jagd/fliegerplatz';
import type { EreignisSicht, MenschId, Punkt, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';
import { FEHLSTART, KANONE } from '@brauweg/schuhkarton-kern/jagd/werte';

import type { Guete } from '../../modelle/schnittstellen';
import { Bastler, FARBE, lage, wuerfel } from '../../modelle/stil-haus';
import { bodenhoehe, insBild } from '../ebene';
import { HAKENFLUG } from '../klang/fliegerklaenge';
import { baueHaken } from '../modelle/hakenkanone';
import type { Hausmodell } from '../modelle/haus';
import { baueKnaeuel, bauePapierflieger } from '../modelle/papierflieger';
import type { Wirkungsmodell } from '../modelle/wirkung';
import type { Ablaufbild } from '../spielablauf';
import { SCHLAEGT_AUF } from './schiffslage';

export interface Luftbuehne {
  haus: Pick<Hausmodell, 'flieger' | 'hakenschuss' | 'seilruck'>;
  wirkung: Pick<Wirkungsmodell, 'aufprall' | 'staub' | 'spritzt'>;
  bebe(ort: Punkt3, beben: { kraft: number; nah: number; weit: number }, selbst: number): void;
  klappere(ort: Punkt, was: { weit: number; kraft: number }): void;
  /** So hell wird es dem, der dicht dabeisteht. */
  blitze(ort: Punkt3, hell: number): void;
  gruppeVon(id: MenschId): Group | null;
  mensch: boolean;
  sanft: boolean;
}
type Haken = Extract<EreignisSicht, { art: 'haken' }>;
const ROSA = ['#ff8fbe', '#ffc4dd', '#e0609a'];
const LAMELLE = ['#6f8fc4', '#86a4d4', '#e9bb3c', '#8b95a1', FARBE.weiss], PAPIER = ['#faf5e8', '#f1ead8', FARBE.weiss];
/**
 * Nach einem Fehlschuss fällt der Haken so lange herunter; so lange liegt ein Knäuel da. Ein Treffer hält noch kurz im Ring, bis dort der Haken mit dem Kletterseil sitzt:
 * Die Lage der Runde kommt einen Augenblick nach der Meldung.
 */
const FAELLT = 1.25, HAELT = 0.3, LIEGT = 7, STRICHE = 18;
/** Der Staub quillt nach, wenn das Schiff durch das Tor schlägt: wann (s danach), wie weit über und neben der Mitte des Lochs, und auf welcher Seite. */
const QUILLT = [[0, 1.2, -1.4, -1], [0, -1.4, 1.3, -1], [0.1, 0.4, 0.2, 1], [0.22, -1, -1.2, -1], [0.38, 0.8, 1, -1], [0.6, -1.8, 0, -1]] as const;
const oben = new Vector3(0, 1, 0), vorn = new Vector3(0, 0, 1);

export class Fliegerszene {
  readonly gruppe = new Group();
  private readonly k = new Bastler();
  private readonly flugzeug = this.k.gelenk('flug-papier');
  private readonly knaeuel = this.k.gelenk('flug-knaeuel');
  private readonly haken = this.k.gelenk('flug-haken');
  private readonly seil = this.k.gelenk('flug-seil');
  private readonly entsorge: () => void;
  private readonly kreuz = new Group();
  private readonly kreuzstoff = new MeshBasicMaterial({ color: FARBE.weiss, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false, side: DoubleSide });
  /** Unter dem Flugzeug, so breit wie es selbst und etwas mehr: Der Pilot sieht daran, wie tief er ist, und das Alien, wo er fliegt; über ihm endet sein Bild. */
  private readonly schatten = new Mesh(new ShapeGeometry(new Shape([[0, 1.75], [-1.42, -1.3], [0, -1], [1.42, -1.3]].map(([x, y]) => new Vector2(x, y)))), new MeshBasicMaterial({ color: FARBE.tinte, transparent: true, opacity: 0.3, depthWrite: false, side: DoubleSide }));
  private readonly wind: InstancedMesh<BoxGeometry, MeshBasicMaterial>;
  private readonly luft: { p: Vector3; dick: number }[] = Array.from({ length: STRICHE }, () => ({ p: new Vector3(0, -99, 0), dick: 1 }));
  private readonly zufall = wuerfel(77);
  private wartet: EreignisSicht[] = [];
  private schuss: { von: Vector3; nach: Vector3; trifft: boolean; seit: number } | null = null;
  private liegt: { p: Vector3; v: Vector3; seit: number; dreht: number } | null = null;
  private schiff: number | null = null;
  private readonly m = new Matrix4();
  private readonly p = new Vector3();
  private readonly q = new Quaternion();
  private readonly g = new Vector3();

  constructor(private readonly b: Luftbuehne, guete: Guete) {
    const { k } = this;
    k.an(this.flugzeug, () => bauePapierflieger(k));
    k.an(this.knaeuel, () => baueKnaeuel(k));
    k.an(this.haken, () => baueHaken(k));
    k.an(this.seil, () => k.schlauch([[0, 0, 0], [0, 0, 1]], 0.06, 6, { farbe: '#d8b98a', linie: 1 }));
    const fertig = k.fertig(this.gruppe, guete, guete === 'niedrig' ? 0.9 : 0.6);
    this.entsorge = () => fertig.entsorgen();
    this.gruppe.name = 'luft';
    this.gruppe.traverse((o) => { o.frustumCulled = false; });
    // Das Fadenkreuz liegt über allem und zeigt nach unten.
    for (const [innen, aussen] of [[KANONE.trifft - 0.09, KANONE.trifft], [0.05, 0.1]] as const) this.kreuz.add(new Mesh(new RingGeometry(innen, aussen, 32), this.kreuzstoff));
    for (let i = 0; i < 4; i++) { const s = new Mesh(new PlaneGeometry(0.34, 0.08), this.kreuzstoff), w = (i * Math.PI) / 2; s.position.set(Math.cos(w) * 0.66, Math.sin(w) * 0.66, 0); s.rotation.z = w; this.kreuz.add(s); }
    this.kreuz.rotation.x = Math.PI / 2;
    this.kreuz.traverse((o) => { o.renderOrder = 60; o.frustumCulled = false; });
    this.wind = new InstancedMesh(new BoxGeometry(0.016, 0.016, 1), new MeshBasicMaterial({ color: FARBE.weiss, transparent: true, opacity: 0.5, depthWrite: false }), STRICHE);
    this.wind.frustumCulled = false;
    this.schatten.rotation.order = 'YXZ';
    this.schatten.rotation.x = Math.PI / 2;
    this.schatten.scale.setScalar(1.25);
    this.gruppe.add(this.kreuz, this.wind, this.schatten);
    this.neu();
  }

  ereignis(e: EreignisSicht): void { if (e.art === 'haken' || e.art === 'absturz' || e.art === 'gelandet' || e.art === 'geplatzt') this.wartet.push(e); if (e.art === 'seilkrach') this.b.haus.seilruck(); }
  neu(): void { this.wartet = []; this.schuss = this.liegt = this.schiff = null; this.stelleTeile(0); this.kreuz.visible = this.wind.visible = this.schatten.visible = false; }

  stelle(b: Ablaufbild, zeit: number, dt: number): void {
    if (b.frisch) this.neu();
    const { haus } = this.b, stand = b.bis.flieger, weg = b.eigen && !b.eigen.gefuehrt ? b.eigen.figur.luftweg : null, ich = b.neu.ich.mensch;
    haus.flieger(stand, zeit, weg?.art === 'zielt' ? weg : null);
    // Was man selbst tut, sieht man sofort, alles andere zu seiner Zeit.
    const reif = this.wartet.filter((e) => ('mensch' in e && e.mensch === ich) || e.um <= zeit);
    if (reif.length) this.wartet = this.wartet.filter((e) => !reif.includes(e));
    for (const e of reif) if (e.art === 'haken') this.schiesse(e); else if (e.art === 'absturz') this.zerknuelle(e); else if (e.art === 'geplatzt') this.zerplatze(e); else this.b.wirkung.staub(insBild(e as EreignisSicht & Punkt3), 0.4, 0.6);
    this.schiffsmarken(stand.start === null ? null : zeit - stand.start, b.frisch);

    // Mehr als eines ist nie in der Luft: Das nächste hängt erst, wenn dieses längst unten ist.
    const eigen = b.eigen?.figur.zustand === 'fliegt', pilot = eigen ? ich : b.bis.menschen.find((m) => m.zustand === 'fliegt' && m.id !== ich)?.id ?? null, g = pilot === null ? null : this.b.gruppeVon(pilot);
    if (g) { g.updateMatrix(); this.flugzeug.matrix.compose(g.position, g.quaternion, this.g.setScalar(1)); } else this.flugzeug.matrix.makeScale(0, 0, 0);
    this.wirfSchatten(g);
    this.blase(g, dt);
    this.zeigeKreuz(weg);
    this.stelleTeile(dt);
  }

  private wirfSchatten(g: Object3D | null): void {
    this.schatten.visible = g !== null;
    if (!g) return;
    const { x, z } = g.position, hin = this.g.copy(vorn).applyQuaternion(g.quaternion);
    this.schatten.position.set(x, bodenhoehe({ x, z }) + 0.06, z);
    this.schatten.rotation.y = Math.atan2(hin.x, hin.z);
  }

  private zeigeKreuz(weg: { art: string; x?: number; z?: number; laedt?: number; gummi?: boolean } | null): void {
    this.kreuz.visible = weg?.art === 'zielt';
    if (weg?.art !== 'zielt') return;
    const { x = 0, z = 0, laedt = 0, gummi = false } = weg, trifft = Math.hypot(x, z) <= KANONE.trifft, o = insBild(zielstelle({ x, z }, gummi));
    // An der Decke liegt es unter dem Ring, am Rolltor steht es davor.
    this.kreuz.position.set(o.x, o.y - (gummi ? 0 : 0.35), o.z);
    this.kreuz.rotation.set(gummi ? 0 : Math.PI / 2, gummi ? -Math.PI / 2 : 0, 0);
    this.kreuz.scale.setScalar((laedt > 0 ? 0.6 + 0.4 * (1 - laedt / KANONE.laedt) : 1) * (gummi ? KANONE.gummi : 1));
    this.kreuzstoff.color.set(laedt > 0 ? '#8b95a1' : trifft ? '#ffd23f' : FARBE.weiss);
  }

  private schiesse(e: Haken): void {
    const { haus, wirkung } = this.b, von = new Vector3().setFromMatrixPosition(haus.hakenschuss()), nach = insBild(e);
    this.schuss = { von, nach: new Vector3(nach.x, nach.y - (e.trifft && !e.gummi ? 0.34 : 0), nach.z), trifft: e.trifft, seit: 0 };
    wirkung.staub({ x: von.x, y: von.y, z: von.z }, 0.35, 0.5);
    this.b.bebe(insBild(e), { kraft: 0.45, nah: 4, weit: 16 }, 0.2);
  }
  /** Rosa Fetzen nach beiden Seiten. */
  private zerplatze(e: EreignisSicht & Punkt3): void {
    const { wirkung, bebe } = this.b, drinnen = insBild({ x: e.x - 0.6, y: e.y, z: e.z });
    wirkung.spritzt(drinnen, { zahl: 30, farben: ROSA, wucht: 0.9, gross: 0.5 });
    wirkung.spritzt({ x: e.x + 1.2, y: e.y, z: e.z }, { zahl: 14, farben: ROSA, wucht: 0.7, gross: 0.45 });
    wirkung.staub(drinnen, 0.6, 1);
    bebe(drinnen, { kraft: 0.5, nah: 6, weit: 30 }, 0.25);
  }
  private zerknuelle(e: Extract<EreignisSicht, { art: 'absturz' }>): void {
    const o = insBild(e);
    this.liegt = { p: new Vector3(o.x + e.wand.x * 0.4, o.y + 0.6, o.z + e.wand.z * 0.4), v: new Vector3(e.wand.x * 3 + 0.6, 2.2, e.wand.z * 3 - 0.4), seit: 0, dreht: 0 };
    this.b.wirkung.spritzt({ x: o.x, y: o.y + 0.6, z: o.z }, { zahl: 14, farben: PAPIER, wucht: 0.5, gross: 0.22 });
  }

  /** Zündet, kracht ins Tor, schlägt auf: jeder Augenblick einmal, aus der Zeit und nicht aus der Meldung, damit es zum Schiff im Bild passt. */
  private schiffsmarken(seit: number | null, frisch: boolean): void {
    const war = frisch ? seit : this.schiff ?? (seit !== null && seit < 0.5 ? -1 : seit);
    this.schiff = seit;
    if (seit === null || war === null) return;
    const { wirkung, bebe, klappere, blitze, sanft } = this.b, eben = (t: number): boolean => war < t && seit >= t, unten = insBild({ x: RAUMSCHIFF.x, y: 0, z: RAUMSCHIFF.z });
    if (eben(FEHLSTART.zuendet)) { wirkung.aufprall({ ort: unten, wucht: 0.6, ruhig: sanft }); bebe(unten, { kraft: 0.55, nah: 6, weit: 24 }, 0.25); }
    if (eben(FEHLSTART.schiesst)) { wirkung.staub(unten, 1, 1.5); bebe(unten, { kraft: 0.6, nah: 6, weit: 24 }, 0.25); }
    if (eben(FEHLSTART.kracht)) {
      const loch = insBild({ x: LOCH.x - 0.4, y: LOCH.y - 0.5, z: LOCH.z }), draussen = { x: LOCH.x + 1.2, y: LOCH.y - 1, z: LOCH.z };
      wirkung.aufprall({ ort: loch, wucht: 1, wand: { x: -1, z: 0 }, ruhig: sanft });
      wirkung.spritzt(loch, { zahl: 34, farben: LAMELLE, wucht: 1, gross: 0.55 });
      wirkung.spritzt(draussen, { zahl: 18, farben: LAMELLE, wucht: 0.8, gross: 0.5 });
      wirkung.staub(draussen, 1, 1.4);
      bebe(loch, { kraft: 1, nah: 12, weit: 60 }, 0.8);
      klappere(loch, { weit: 40, kraft: 1.2 });
      blitze(loch, 1);
    }
    for (const [t, hoch, quer, seite] of QUILLT) if (eben(FEHLSTART.kracht + t)) {
      const o = { x: LOCH.x + seite * 0.9, y: LOCH.y + hoch, z: LOCH.z + quer };
      wirkung.staub(seite < 0 ? insBild(o) : o, 1, 2);
    }
    if (eben(SCHLAEGT_AUF)) {
      wirkung.aufprall({ ort: unten, wucht: 1, ruhig: sanft });
      wirkung.spritzt({ ...unten, y: unten.y + 1 }, { zahl: 16, farben: LAMELLE, wucht: 0.6, gross: 0.4 });
      bebe(unten, { kraft: 0.9, nah: 8, weit: 40 }, 0.5);
      klappere(unten, { weit: 20, kraft: 1 });
    }
  }

  private stelleTeile(dt: number): void {
    const s = this.schuss, weg = (o: { matrix: Matrix4 }): void => { o.matrix.makeScale(0, 0, 0); };
    if (s) s.seit += dt;
    if (!s || s.seit > HAKENFLUG + (s.trifft ? HAELT : FAELLT)) { this.schuss = null; weg(this.haken); weg(this.seil); }
    else {
      const u = Math.min(1, s.seit / HAKENFLUG), t = s.trifft ? 0 : Math.max(0, s.seit - HAKENFLUG), p = this.p.lerpVectors(s.von, s.nach, 1 - (1 - u) ** 1.5);
      if (t > 0) p.set(s.nach.x + 0.9 * t, s.nach.y - 5.5 * t * t, s.nach.z + 0.5 * t);
      const hin = this.g.subVectors(s.nach, s.von).normalize();
      this.haken.matrix.copy(this.m.makeRotationFromQuaternion(this.q.setFromUnitVectors(vorn, hin))).multiply(lage(0, 0, 0, 0, t * 5, t * 3)).setPosition(p);
      // Das Seil hinterher, straff im Flug und lose im Fallen.
      const lang = p.distanceTo(s.von), r = this.g.subVectors(p, s.von).normalize();
      this.seil.matrix.makeRotationFromQuaternion(this.q.setFromUnitVectors(vorn, r)).multiply(this.m.makeScale(1, 1, lang)).setPosition(s.von);
    }
    const l = this.liegt;
    if (l) {
      l.seit += dt; l.v.y -= 16 * dt; l.p.addScaledVector(l.v, dt); l.dreht += dt * Math.hypot(l.v.x, l.v.z) * 2;
      const boden = insBild({ x: l.p.x, y: 0, z: l.p.z }).y;
      if (l.p.y < boden) { l.p.y = boden; l.v.set(l.v.x * 0.45, l.v.y < -1.5 ? -l.v.y * 0.35 : 0, l.v.z * 0.45); }
      if (l.seit > LIEGT) this.liegt = null;
    }
    if (this.liegt) { const k = Math.min(1, (LIEGT - this.liegt.seit) / 0.4, this.liegt.seit / 0.12 + 0.2); this.knaeuel.matrix.copy(lage(this.liegt.p.x, this.liegt.p.y, this.liegt.p.z, this.liegt.dreht)).multiply(this.m.makeScale(k, k, k)); } else weg(this.knaeuel);
  }

  /** Striche in der Luft, an denen man vorbeizieht: Daran sieht man, wie schnell es geht. Sie stehen still, nur das Flugzeug bewegt sich. */
  private readonly war = new Vector3();
  private blase(g: Object3D | null, dt: number): void {
    const an = g !== null && this.b.mensch && !this.b.sanft;
    if (!an || dt <= 0) { if (!an) { this.wind.visible = false; for (const s of this.luft) s.p.y = -99; } if (g) this.war.copy(g.position); return; }
    const tempo = this.wind.visible ? Math.min(12, this.war.distanceTo(g.position) / dt) : 5, z = this.zufall, hin = this.g.copy(vorn).applyQuaternion(g.quaternion);
    this.war.copy(g.position);
    this.wind.visible = true;
    this.q.setFromUnitVectors(vorn, hin);
    const m = new Matrix4(), mass = new Vector3(), quer = new Vector3().crossVectors(oben, hin).normalize(), hoch = new Vector3().crossVectors(hin, quer);
    for (const [i, s] of this.luft.entries()) {
      const neben = this.p.subVectors(s.p, g.position), vor = neben.dot(hin);
      if (vor < -4 || vor > 16 || neben.length() > 18) {
        const w = z() * 6.283, r = 1.7 + z() * 3.2;
        s.p.copy(g.position).addScaledVector(hin, 3 + z() * 11).addScaledVector(quer, Math.cos(w) * r).addScaledVector(hoch, Math.sin(w) * r);
        s.dick = 0.5 + z() * 0.9;
      }
      this.wind.setMatrixAt(i, m.compose(s.p, this.q, mass.set(s.dick, s.dick, Math.max(0.05, (tempo - 2) * 0.16))));
    }
    this.wind.instanceMatrix.needsUpdate = true;
  }

  entsorgen(): void {
    this.entsorge();
    this.kreuz.traverse((o) => { (o as Partial<Mesh>).geometry?.dispose(); });
    this.kreuzstoff.dispose();
    this.schatten.geometry.dispose(); this.schatten.material.dispose();
    this.wind.geometry.dispose(); this.wind.material.dispose(); this.wind.dispose();
    this.gruppe.removeFromParent();
  }
}
