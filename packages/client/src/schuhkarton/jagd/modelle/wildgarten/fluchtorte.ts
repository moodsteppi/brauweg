/**
 * Die drei Wege aus dem Wildgarten, wie sie im Garten stehen: der Kobel am Ende des Asts mit dem Eichhörnchen davor, der Mäher vor seinem Stück Hecke, der Damm mit der leeren
 * Welle und das Papierboot am Steg. Hier steht, was davon wann zu sehen ist: zu, verriegelt, Werkzeug drin, offen und von einer Waffe des Alien wieder zugemacht.
 *
 * Alles hängt an einem eigenen Skelett, drei Zeichenaufrufe, und jeder Ort fällt für sich weg, wenn er nicht im Bild ist. Maße kommen aus dem Grundriss im Kern (wildgarten.ts).
 */
import { Box3, Matrix4, Vector3, type Bone } from 'three';

import { DURCHGAENGE } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { Ausgangfarbe, DurchgangSicht, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';
import { DAMM, EICHHORNAST, MAEHER, SCHNEISE, STEG, WILDFLUCHTEN, WILDGARTEN } from '@brauweg/schuhkarton-kern/jagd/wildgarten';

import { amBoden, Bastler, FARBE, FLECK, klemme, lage, mische, wuerfel, type Anstrich, type Fertig, type Guete, type P2, type Stoffsatz } from '../../../modelle/stil-haus';
import type { Wildklangname } from '../../klang/wildklaenge';
import { HAUSFARBEN, HOLZ, kreis } from '../formen';
import { Blickwechsel, Sichtgruppe } from '../raumblick';
import { fluchtmann, tafelrahmen, werkzeugtafel } from '../schilder';
import { istWeg, Schlossreihe } from '../schloesser';
import { bauePapierboot } from './boot';
import { baueDamm, dammknochen, kurbelstand, stelleDamm } from './damm';
import { baueEichhorn, eichhornknochen, stelleEichhorn } from './eichhorn';
import { ASTRICHTUNG, KOBEL, KOBELTOR } from './kobelmass';
import { BOCK } from './kurbelmass';
import { baueMaeher, maeherknochen, stelleMaeher } from './maeher';
import { HECKE_TIEF } from './index';
import { amUmriss, baueSchneise, schneisenknochen, stelleSchneise } from './schneise';
import { baueBiber, biberknochen, stelleBiber } from './tiere';
import { HARZGOLD } from './waffen';

const ORTE = ['eichhorn', 'maeher', 'papierboot'] as const;
export type Fluchtort = (typeof ORTE)[number];
const NR = Object.fromEntries(ORTE.map((o) => [o, DURCHGAENGE.find((d) => d.art === o)?.nr ?? -1])) as Record<Fluchtort, number>;
const papp = (farbe: string, linie = 1.3): Anstrich => ({ farbe, muster: 'stift', linie }), RIEGEL = 4;
/** Sekunden: bis das Törchen offen ist, bis die Laser einmal herum sind, bis der Pfropf liegt, bis die Dornen dicht sind, bis Harz oder Stämme sitzen. */
const DAUER = { tor: 0.45, brennt: 1.5, kippt: 0.6, dornen: 1.4, flickt: 0.8, schieber: 1.6 } as const;
/** Näher als so schaut das Eichhörnchen einem nach, und so nah steht es auf und wittert. */
const SCHAUT = 9, WITTERT = 3.4;
/** Nach so viel von einer Umdrehung ratscht es wieder: Je schneller jemand dreht, desto dichter kommt es. */
const RATSCHT = 1 / 3;
/** Es quietschte, und gleich darauf meldet es der Server noch einmal: Liegt beides so nah beieinander (s), ist es dasselbe. */
const DASSELBE = 0.6;
/** So schnell (je Sekunde) kommt die Kurbel dem Finger nach, und so weich dem Stand eines anderen: Der rückt nur etwa sechsmal je Sekunde vor, und sonst ruckte sie mitsamt den Händen daran. */
const FOLGT = { eigen: 24, fern: 9 } as const;
/** Zum Aussortieren: Mitte und halbes Maß jedes Orts. */
const KASTEN: Record<Fluchtort, Box3> = {
  eichhorn: new Box3(new Vector3(KOBEL.x - 5, 9.5, KOBEL.z - 4), new Vector3(KOBEL.x + 4, 16.5, KOBEL.z + 4)),
  maeher: new Box3(new Vector3(MAEHER.x - 4, 0, MAEHER.z - 5), new Vector3(MAEHER.x + 4, 6, WILDGARTEN.z1 + 6)),
  papierboot: new Box3(new Vector3(DAMM.x - 4, 0, STEG.z - 4), new Vector3(STEG.x + 4, 5, WILDGARTEN.z1 + 5)),
};

/** Was die Regeln über den Damm sagen, schon als Zahlen fürs Bild. */
export interface Dammbild { /** 0 zu, 1 ganz offen. */ weit: number; /** So steht die Kurbel, und so weit wurde insgesamt gedreht, beides in Umdrehungen. */ kurbel: number; gedreht: number; /** Wann sie zuletzt quietschte. */ quietschUm: number | null; /** Jemand anderes dreht: Von dem kommt nur alle paar Bilder ein Stand, dazwischen läuft sie gleichmäßig weiter. */ fern?: boolean }

/** Was in diesem Bild zu hören ist. */
export interface Laut { name: Wildklangname | 'hahn_quietscht'; ort: Punkt3; hoehe?: number }
interface Weg { zustand: DurchgangSicht['zustand'] | null; drin: boolean; geflickt: boolean; farbe: Ausgangfarbe | null; offen: number; brennt: number; flick: number }
const LEER = new Matrix4().makeScale(0, 0, 0);

export class Wildfluchten {
  readonly gruppe: Sichtgruppe;
  private readonly k = new Bastler();
  private readonly fertig: Fertig;
  private readonly wege: Record<Fluchtort, Weg> = Object.fromEntries(ORTE.map((o) => [o, { zustand: null, drin: false, geflickt: false, farbe: null, offen: 0, brennt: 0, flick: 0 }])) as Record<Fluchtort, Weg>;
  private readonly fest: Record<Fluchtort, Bone>;
  private readonly frei: Record<Fluchtort, Bone>;
  private readonly farben: Record<Fluchtort, readonly Bone[]>;
  private readonly reihen: Record<Fluchtort, Schlossreihe>;
  private readonly tor: Bone;
  private readonly harz: Bone;
  private readonly boot: Bone;
  private readonly leine: Bone;
  private readonly eich; private readonly maeher; private readonly schneise; private readonly damm; private readonly biber;
  private readonly teile: Record<Fluchtort, readonly Bone[]>;
  private readonly da: Record<Fluchtort, boolean> = { eichhorn: true, maeher: true, papierboot: true };
  private uhr = 0;
  private tief = 0;
  private readonly laute: Laut[] = [];
  /** Erst ab dann meldet sich das Eichhörnchen wieder, und der Mäher tuckert weiter. */
  private still = { eichhorn: 0, maeher: 0 };
  private dammbild: Dammbild | null = null;
  /** Wie weit der Schieber zu sehen ist: Er kommt weich nach, die Kurbel auch. `kracht`: Eben hat es gequietscht, 1 bis 0. */
  private schieber = { weit: 0, kurbel: 0, schwung: 0, kracht: 0 };
  /** Sie ist in diesem Bild schon weiter; `aktualisieren` dreht dann nicht noch einmal. */
  private gedreht = false;
  private fuesse: readonly Punkt3[] = [];
  private blick = 0;
  private nah = 0;

  constructor(guete: Guete, satz: Stoffsatz, private readonly sanft = false) {
    const { k } = this, fein = guete === 'hoch', n = fein ? 10 : 7, neu = (art: string) => (name: string): Bone => k.gelenk(`wild-${art}-${name}`), je = <T>(bau: (o: Fluchtort) => T): Record<Fluchtort, T> => Object.fromEntries(ORTE.map((o) => [o, bau(o)])) as Record<Fluchtort, T>;
    this.fest = je((o) => neu(o)('fest')); this.frei = je((o) => neu(o)('frei')); this.farben = je((o) => HAUSFARBEN.map((_, i) => neu(o)(`farbe${i}`)));
    this.tor = neu('kobel')('tor'); this.harz = neu('kobel')('harz'); this.boot = neu('boot')('rumpf'); this.leine = neu('boot')('leine');
    this.eich = baueEichhorn(k, neu('eichhorn'), n); this.maeher = baueMaeher(k, neu('maeher'), n); this.schneise = baueSchneise(k, neu('schneise'), fein); this.damm = baueDamm(k, neu('damm'), fein); this.biber = baueBiber(k, neu('biber'), n);
    k.an(this.fest.eichhorn, () => this.baueKobel(n)); k.an(this.tor, () => k.stueck(() => baueTor(k))); k.an(this.harz, () => baueHarz(k, n));
    k.an(this.fest.papierboot, () => baueSteg(k)); k.an(this.boot, () => k.stueck(() => bauePapierboot(k, fein))); k.an(this.leine, () => k.schlauch(Array.from({ length: 7 }, (_, i) => { const u = i / 6; return [u, -0.35 * 4 * u * (1 - u), 0] as const; }), 0.035, 5, papp('#e0c48c', 0.9)));
    // Schlösser: am Törchen, quer über dem Zellenfach und am Bock vor der Welle.
    this.reihen = {
      eichhorn: new Schlossreihe(k, 'wild-eichhorn', TORLAGE.clone().multiply(lage(0, -0.12, 0.3)), RIEGEL, 0.34, 0.9),
      maeher: new Schlossreihe(k, 'wild-maeher', lage(MAEHER.x, 1.12, MAEHER.z - 1.96, Math.PI), RIEGEL, 0.34, 0.95),
      // Über den Köpfen: Davor kurbelt jemand, und tiefer hingen sie ihm in den Händen.
      papierboot: new Schlossreihe(k, 'wild-damm', lage(DAMM.x + BOCK.x, 1.3, DAMM.z + BOCK.z - 0.27, Math.PI), RIEGEL, 0.36, 0.95),
    };
    this.schilder();
    this.teile = {
      eichhorn: [this.tor, this.harz, ...eichhornknochen(this.eich)], maeher: [...maeherknochen(this.maeher), ...schneisenknochen(this.schneise)], papierboot: [this.boot, this.leine, ...dammknochen(this.damm), ...biberknochen(this.biber)],
    };
    const wechsel = new Blickwechsel();
    const teil = new Sichtgruppe((kamera) => {
      if (wechsel.neu(kamera)) for (const o of ORTE) this.da[o] = wechsel.blick.intersectsBox(KASTEN[o]);
      const irgend = ORTE.some((o) => this.da[o]);
      if (irgend) this.sortiere();
      return irgend;
    });
    teil.name = 'wildfluchten';
    this.gruppe = teil;
    this.fertig = k.fertig(teil.inhalt, guete, fein ? 0.6 : 0.9, satz);
    this.stelle();
  }

  neu(): void { for (const w of Object.values(this.wege)) w.zustand = null; for (const r of Object.values(this.reihen)) r.neu(); this.dammbild = null; }
  /** `frei`: ob die Menschen ihn schon freigeschaltet haben (tun.ts); erst dann hängen Schild und Farbe dort. */
  setze(alle: readonly DurchgangSicht[], frei: (d: DurchgangSicht) => boolean = () => true): void {
    for (const o of ORTE) {
      const d = alle.find((e) => e.nr === NR[o]), w = this.wege[o];
      if (!d) continue;
      this.reihen[o].setze(d.zustand === 'zu' || d.zustand === 'unbekannt' ? 0 : d.riegel, d.zustand === 'offen' ? d.riegel : d.auf, d.fortschritt);
      const erstes = w.zustand === null;
      Object.assign(w, { zustand: d.zustand, drin: d.drin || d.zustand === 'offen', geflickt: d.geflickt === true && d.zustand !== 'offen', farbe: frei(d) && d.zustand !== 'zu' && d.zustand !== 'unbekannt' ? d.farbe : null });
      if (erstes) { w.offen = w.brennt = d.zustand === 'offen' ? 1 : 0; w.flick = w.geflickt ? 1 : 0; }
    }
  }
  /** `null`: Die Regeln sagen nichts über ihn; dann steht er so weit offen wie sein Ausgang. */
  setzeDamm(b: Dammbild | null): void {
    const war = this.dammbild;
    // Wechselt, wer dreht, zählt der die Umdrehungen anders: Gleich werden soll nur die Stellung, sonst wirbelte sie erst herum.
    if (b && war && !b.fern !== !war.fern) this.schieber.kurbel += Math.round(b.kurbel - this.schieber.kurbel);
    if (b && war === null) Object.assign(this.schieber, { weit: b.weit, kurbel: b.kurbel, schwung: 0 });
    else if (b && war) {
      if (b.weit >= 1 && war.weit < 1) this.laute.push({ name: 'damm_schwall', ort: KLINGT.damm });
      else if (b.weit < 1 && Math.floor(b.gedreht / RATSCHT) > Math.floor(war.gedreht / RATSCHT)) this.laute.push({ name: 'kurbel_ratscht', ort: KLINGT.kurbel, hoehe: 1 + 0.25 * b.weit });
      if (b.quietschUm !== null && b.quietschUm > (war.quietschUm ?? -Infinity) + DASSELBE) { this.schieber.kracht = 1; this.laute.push({ name: 'hahn_quietscht', ort: KLINGT.kurbel }); }
    }
    this.dammbild = b;
  }
  /** Holt ab, was seit dem letzten Mal zu hören war. */
  hole(): Laut[] { return this.laute.splice(0); }
  /** Wen das Eichhörnchen gerade sehen kann. */
  schaue(fuesse: readonly Punkt3[]): void { this.fuesse = fuesse; }

  /**
   * Dreht die Kurbel ein Bild weiter und sagt, wie sie jetzt steht, in Umdrehungen; `null`: Es steckt keine. Gefragt wird, bevor die Figuren sich aufstellen: So sind die Hände daran im
   * selben Bild, wo der Griff ist.
   */
  drehe(dt: number): number | null {
    const s = this.schieber, { drin, geflickt } = this.wege.papierboot;
    if (!this.gedreht) {
      this.gedreht = true; this.uhr += dt; s.kracht = Math.max(0, s.kracht - dt / 0.6);
      const soll = this.dammbild?.kurbel ?? s.kurbel, h = FOLGT.fern;
      if (this.dammbild?.fern) { const fall = Math.exp(-h * dt), rest = s.kurbel - soll, v = (s.schwung + h * rest) * dt; s.kurbel = soll + (rest + v) * fall; s.schwung = (s.schwung - h * v) * fall; }
      else { s.kurbel += (soll - s.kurbel) * Math.min(1, dt * FOLGT.eigen); s.schwung = 0; }
    }
    return drin && !geflickt ? kurbelstand(s.kurbel, this.zeit, s.kracht) : null;
  }
  private get zeit(): number { return this.sanft ? 1.3 : this.uhr; }

  /** `tief`: Für das Alien sinkt die Hecke, dann auch dieses Stück. */
  aktualisieren(dt: number, tief = 0): void {
    this.drehe(dt); this.gedreht = false; this.tief = tief;
    for (const o of ORTE) {
      const w = this.wege[o], auf = w.zustand === 'offen' ? 1 : 0, geh = (v: number, ziel: number, dauer: number): number => (Math.abs(ziel - v) <= dt / dauer ? ziel : v + (Math.sign(ziel - v) * dt) / dauer);
      if (o === 'maeher') { if (auf && w.brennt === 0) this.laute.push({ name: 'laser_brennt', ort: KLINGT.schneise }); const war = w.brennt; w.brennt = auf ? geh(w.brennt, 1, DAUER.brennt) : 0; if (war < 1 && w.brennt === 1) this.laute.push({ name: 'hecke_faellt', ort: KLINGT.schneise }); w.offen = auf ? (w.brennt >= 1 ? geh(w.offen, 1, DAUER.kippt) : w.offen) : w.geflickt ? 1 : 0; } else w.offen = geh(w.offen, auf, o === 'eichhorn' ? DAUER.tor : DAUER.schieber);
      w.flick = w.geflickt ? geh(w.flick, 1, o === 'maeher' ? DAUER.dornen : DAUER.flickt) : 0;
      this.reihen[o].aktualisieren(dt);
    }
    const s = this.schieber, soll = this.dammbild?.weit ?? this.wege.papierboot.offen;
    s.weit = Math.abs(soll - s.weit) < 0.004 ? soll : s.weit + (soll - s.weit) * Math.min(1, dt * (soll > s.weit ? 7 : 14));
    // Es dreht den Kopf nach dem, der ihm am nächsten ist.
    const wo = EICHPLATZ, naechster = this.fuesse.map((p) => ({ p, weit: Math.hypot(p.x - wo.x, p.z - wo.z) + Math.abs(p.y - wo.y) * 0.4 })).sort((a, b) => a.weit - b.weit)[0];
    let ziel = Math.sin(this.uhr * 0.6) * 0.5;
    if (naechster && naechster.weit < SCHAUT) { const roh = Math.atan2(naechster.p.x - wo.x, naechster.p.z - wo.z) - EICHGIER; ziel = klemme(Math.atan2(Math.sin(roh), Math.cos(roh)), -1.15, 1.15); }
    this.blick += (ziel - this.blick) * Math.min(1, dt * 5); this.nah += ((naechster && naechster.weit < WITTERT ? 1 : 0) - this.nah) * Math.min(1, dt * 4);
    const { eichhorn, maeher } = this.wege, hoert = (p: Punkt3, weit: number): boolean => this.fuesse.some((f) => Math.hypot(f.x - p.x, f.z - p.z) + Math.abs(f.y - p.y) < weit);
    if (!eichhorn.geflickt && this.uhr >= this.still.eichhorn && this.nah > 0.5) { const nagt = eichhorn.drin && eichhorn.zustand !== 'offen'; this.laute.push({ name: nagt ? 'eichhorn_nagt' : 'eichhorn_keckert', ort: EICHPLATZ, hoehe: eichhorn.zustand === 'offen' ? 1.12 : 1 }); this.still.eichhorn = this.uhr + (nagt ? 1.6 : 6); }
    if (maeher.zustand === 'offen' && this.uhr >= this.still.maeher && hoert(KLINGT.maeher, 13)) { this.laute.push({ name: 'maeher_tuckert', ort: KLINGT.maeher }); this.still.maeher = this.uhr + 1.08; }
    this.stelle();
  }
  /** Wie weit das Wasser hindurchschießt und das Stück Hecke gefallen ist, 0 bis 1. */
  get stroemt(): number { return this.wege.papierboot.geflickt ? 0 : this.schieber.weit; }
  get gebrannt(): number { return this.wege.maeher.offen; }
  /** Zum Aufräumen mit dem übrigen Haus. */
  get netz(): Fertig { return this.fertig; }

  private sortiere(): void {
    const weg: Bone[] = [];
    for (const o of ORTE) for (const b of [this.fest[o], this.frei[o], ...this.farben[o], ...this.reihen[o].gelenke, ...this.teile[o]]) if (!this.da[o] || istWeg(b)) weg.push(b);
    this.fertig.verstecke(weg);
  }
  private stelle(): void {
    const { eichhorn: e, maeher: m, papierboot: p } = this.wege, t = this.zeit;
    for (const o of ORTE) { const w = this.wege[o]; this.fest[o].matrix.identity(); if (w.farbe !== null) this.frei[o].matrix.identity(); else this.frei[o].matrix.copy(LEER); this.farben[o].forEach((b, i) => { if (i === w.farbe) b.matrix.identity(); else b.matrix.copy(LEER); }); }
    // Das Törchen schwingt auf; zugeklebt rüttelt es nur noch.
    const auf = e.offen * e.offen * (3 - 2 * e.offen), ruettelt = e.flick >= 1 ? Math.max(0, Math.sin(t * 1.7)) * Math.sin(t * 43) * 0.02 : 0;
    this.tor.matrix.copy(TORLAGE).multiply(lage(-KOBEL.tor, 0, 0.06, -2.1 * auf + ruettelt)).multiply(lage(KOBEL.tor, 0, 0));
    if (e.flick > 0) this.harz.matrix.copy(TORLAGE).multiply(new Matrix4().makeScale(1, 0.4 + 0.6 * e.flick, e.flick)); else this.harz.matrix.copy(LEER);
    if (e.geflickt) for (const b of eichhornknochen(this.eich)) b.matrix.copy(LEER);
    else {
      // Zu: Es sitzt vor seinem Kobel und wittert nach Nüssen. Hat es eine, nagt es. Offen: Brille auf, geduckt, bereit.
      const los = e.zustand === 'offen' ? auf : 0, schnuppert = Math.max(0, Math.sin(t * 0.9)) * Math.sin(t * 15) * 0.05;
      stelleEichhorn(this.eich, lage(EICHPLATZ.x, EICHPLATZ.y + Math.abs(Math.sin(t * 5)) * 0.06 * los, EICHPLATZ.z, EICHGIER), { sitzt: 1 - los, t, frisst: e.drin && los < 0.5 ? 1 : 0, brille: los, kopfGier: this.blick * (1 - 0.5 * los), kopfNick: schnuppert - 0.12 * this.nah, streckt: -0.25 * los * (0.6 + 0.4 * Math.sin(t * 5)), blinzelt: t % 3.7 < 0.13 });
    }
    // Der Mäher: Die Laser fahren den Umriss nach, bis der Pfropf fällt.
    const brennt = m.zustand === 'offen' && m.brennt < 1, weit = SCHNEISE.z - (MAEHER.z + 1.95), [ux, uy] = amUmriss(m.brennt);
    stelleMaeher(this.maeher, lage(MAEHER.x, 0, MAEHER.z), { t, zelle: m.drin, laeuft: m.zustand === 'offen', strahl: brennt ? Math.hypot(weit, ux) : 0, ...(brennt ? { ziel: [0.92, -0.92].map((x) => [Math.atan2(ux - x, weit), Math.atan2(1.02 - uy, weit)] as const) } : {}) });
    stelleSchneise(this.schneise, lage(SCHNEISE.x, 0, SCHNEISE.z).multiply(new Matrix4().makeScale(1, mische(1, HECKE_TIEF, this.tief), 1)), { t, brennt: m.brennt, offen: m.offen, dornen: m.flick });
    // Der Damm, das Boot an seiner Leine und der Biber, dem er gehört.
    const { weit: hoch, kurbel, kracht } = this.schieber, strom = klemme(hoch * 1.15 - 0.15);
    stelleDamm(this.damm, lage(DAMM.x, 0, DAMM.z), { t, weit: p.geflickt ? 1 - p.flick : hoch, kurbel: p.drin && !p.geflickt ? kurbel : null, strom: p.geflickt ? 1 - p.flick : strom, staemme: p.flick * 4, kracht });
    stelleBiber(this.biber, lage(DAMM.x - 1.42, DAMM.h - 0.08, DAMM.z, 2.6), t, Math.max(kracht, strom > 0.05 && !p.geflickt ? 1 : 0));
    const zieht = p.geflickt ? 0 : strom, bx = STEG.x - STEG.b / 2 - 1.05, bz = STEG.z + 0.2 + 0.35 * zieht;
    this.boot.matrix.copy(lage(bx + 0.05 * Math.sin(t * 0.9), 0.34 + 0.05 * Math.sin(t * 1.9) * (1 + zieht), bz, 0.12 * Math.sin(t * 0.7) + 0.1 * zieht, 0.03 * Math.sin(t * 1.6), 0.06 * Math.sin(t * 1.3 + 1) * (1 + zieht)));
    // Von ihrem Pfahl bis an den Rand vom Boot; zerrt der Strom, wird sie straff.
    const von = { x: STEG.x - STEG.b / 2 - 0.02, y: 0.84, z: STEG.z - STEG.t / 2 - 0.03 }, hin = { x: bx + 0.66, y: 0.88, z: bz - 0.5 }, dx = hin.x - von.x, dy = hin.y - von.y, dz = hin.z - von.z;
    this.leine.matrix.copy(lage(von.x, von.y, von.z, Math.atan2(-dz, dx), 0, Math.atan2(dy, Math.hypot(dx, dz)))).multiply(new Matrix4().makeScale(Math.hypot(dx, dy, dz), mische(1, 0.1, zieht), 1));
  }

  /** Über jedem Ort das Fluchtschild in der Farbe des Ausgangs und daneben, was man dafür braucht. */
  private schilder(): void {
    const { k } = this, pfahl = (x: number, z: number, y0: number, hoch: number): void => k.bei(lage(x, y0, z), () => k.quader(0.14, hoch, 0.14, { ...HOLZ, linie: 1.2 }));
    const orte: Record<Fluchtort, { x: number; y: number; z: number; dreh: number; tafel: { x: number; y: number; z: number }; ring: Punkt3; boden: boolean }> = {
      eichhorn: { x: KOBEL.x, y: KOBEL.y + 1.5, z: KOBEL.z, dreh: KOBELTOR.gier + Math.PI, tafel: { x: KOBEL.x - 0.1, y: KOBEL.y + 3.05, z: KOBEL.z }, ring: WILDFLUCHTEN.eichhorn.davor, boden: false },
      maeher: { x: MAEHER.x + 2.7, y: 2.3, z: MAEHER.z - 1.2, dreh: Math.PI, tafel: { x: MAEHER.x + 2.7, y: 1.55, z: MAEHER.z - 1.2 }, ring: WILDFLUCHTEN.maeher.davor, boden: true },
      papierboot: { x: STEG.x + 2.5, y: 2.5, z: DAMM.z - 0.1, dreh: Math.PI, tafel: { x: STEG.x + 2.5, y: 1.75, z: DAMM.z - 0.1 }, ring: WILDFLUCHTEN.papierboot.davor, boden: true },
    };
    for (const o of ORTE) {
      const s = orte[o], { tafel: q } = s;
      k.an(this.frei[o], () => { for (const d of [-0.48, 0.48]) pfahl(s.x + d * Math.cos(s.dreh) - 0.17 * Math.sin(s.dreh), s.z - d * Math.sin(s.dreh) - 0.17 * Math.cos(s.dreh), s.boden ? 0 : KOBEL.y + 0.9, s.boden ? s.y + 0.1 : 2.3); werkzeugtafel(k, WILDFLUCHTEN[o].werkzeug, q.x, q.y, q.z, s.dreh); });
      for (const [i, farbe] of HAUSFARBEN.entries()) k.an(this.farben[o][i]!, () => {
        fluchtmann(k, s.x, s.y, s.z, s.dreh, 1.3, farbe); tafelrahmen(k, q.x, q.y, q.z, s.dreh, farbe);
        // Auf dem Ast ist nur für einen schmalen Ring Platz.
        const r = s.boden ? 1.1 : 0.62; k.bei(amBoden(s.ring.x, s.ring.y + 0.075, s.ring.z), () => k.blatt(kreis(r, 24), { farbe, muster: 'stift', linie: 1.6, licht: [0.3, 0.5] }, [kreis(r * 0.74, 20)]));
      });
    }
  }
  private baueKobel(n: number): void {
    const { k } = this, z = wuerfel(271), { r } = KOBEL;
    k.bei(lage(KOBEL.x, KOBEL.y, KOBEL.z), () => k.stueck(() => {
      k.kugel(r, n + 5, { farbe: '#a17d55', muster: 'dielen', linie: 1.6 }, r * 0.94);
      for (let i = 0; i < n * 3; i++) {
        const w = i * 2.4, h = -0.8 * r + ((i + 0.5) / (n * 3)) * 1.7 * r, q = r * Math.sqrt(Math.max(0.05, 1 - (h / (r * 0.94)) ** 2)), nahTor = Math.abs(Math.atan2(Math.sin(w - TORWINKEL), Math.cos(w - TORWINKEL))) < 0.95 && Math.abs(h) < 0.72;
        if (nahTor) continue;
        const u = (d: number, hoch: number, weit: number): readonly [number, number, number] => [Math.cos(w + d) * q * weit, h + hoch, Math.sin(w + d) * q * weit];
        k.schlauch([u(-0.45, -0.12 - z() * 0.1, 1.1), u(0, 0, 1.03), u(0.45, 0.1 + z() * 0.12, 1.12)], 0.045 + z() * 0.03, 4, papp(['#7d5f43', '#b08d61', '#c7a877', '#93714d'][i % 4]!, 0.9));
      }
      for (const [w, g] of [[1.2, 1], [2.6, 0.8], [4.6, 1.1], [5.6, 0.8]] as const) k.bei(lage(Math.cos(w) * r * 0.8, r * 0.62, Math.sin(w) * r * 0.8, w, -0.5), () => { const b: P2[] = [[0, 0], [0.14 * g, 0.18 * g], [0.1 * g, 0.4 * g], [0, 0.54 * g], [-0.1 * g, 0.4 * g], [-0.14 * g, 0.18 * g]]; k.blatt(b, papp('#8dbb78', 1)); k.blatt(b, papp('#8dbb78', 0), [], -0.008, true); });
    }));
    // Die Öffnung: ein Ring aus gebogenem Holz, dahinter Dunkel und ein Kissen.
    k.bei(TORLAGE, () => k.stueck(() => { k.blatt(kreis(KOBEL.tor + 0.02, 18), { farbe: '#33241f' }, [], 0.02); k.schlauch([...kreis(KOBEL.tor + 0.06, 16), [KOBEL.tor + 0.06, 0] as P2].map(([a, b]) => [a, b, 0.03] as const), 0.085, 6, { farbe: '#c49a68', muster: 'dielen', linie: 1.3 }); }));
    // Drei krumme Äste halten ihn fest, und vor der Tür liegen Schalen.
    for (const [a, b] of [[-0.8, -0.5], [0.75, -0.4], [0.1, 0.9]] as const) k.schlauch([[KOBEL.x + a * 1.1, KOBEL.y - 1.5, KOBEL.z + b * 1.1], [KOBEL.x + a, KOBEL.y - 0.9, KOBEL.z + b], [KOBEL.x + a * 1.2, KOBEL.y - 0.2, KOBEL.z + b * 1.2]], (t) => 0.12 - t * 0.06, 6, { farbe: '#8d6748', muster: 'dielen', linie: 1.2 });
    for (const [vor, seit, w] of [[-0.9, 0.42, 0.4], [-1.3, -0.46, 2], [-1.9, 0.4, 4]] as const) k.bei(lage(EICHHORNAST.bis.x + ASTRICHTUNG.x * vor - ASTRICHTUNG.z * seit, EICHHORNAST.bis.y + 0.05, EICHHORNAST.bis.z + ASTRICHTUNG.z * vor + ASTRICHTUNG.x * seit, w, 0.5), () => k.drehkoerper([[0, -0.05], [0.09, -0.03], [0.13, 0.05], [0.12, 0.06], [0.08, 0], [0, -0.02]], 8, { farbe: '#b8763a', muster: 'dielen', linie: 1 }));
  }
}

/** Das Törchen: x nach rechts, wenn man davorsteht, z zu dem hin, der davorsteht. */
const TORLAGE = lage(KOBELTOR.x, KOBELTOR.y, KOBELTOR.z, KOBELTOR.gier + Math.PI), TORWINKEL = Math.atan2(KOBELTOR.z - KOBEL.z, KOBELTOR.x - KOBEL.x);
/** Hier sitzt es, ein Stück vor dem Kobel, und schaut den Ast entlang zum Stamm. */
const EICHPLATZ: Punkt3 = { x: EICHHORNAST.bis.x - ASTRICHTUNG.x * 0.35, y: EICHHORNAST.bis.y, z: EICHHORNAST.bis.z - ASTRICHTUNG.z * 0.35 + 0.1 }, EICHGIER = Math.atan2(-ASTRICHTUNG.x, -ASTRICHTUNG.z);

const KLINGT = { kurbel: { x: DAMM.kurbel.x, y: 1, z: DAMM.kurbel.z }, damm: { x: DAMM.x, y: 0.8, z: DAMM.z }, schneise: { x: SCHNEISE.x, y: 1.5, z: SCHNEISE.z }, maeher: { x: MAEHER.x, y: 0.9, z: MAEHER.z } } as const;

function baueTor(k: Bastler): void {
  const r = KOBEL.tor;
  k.bei(lage(0, 0, 0.07), () => { k.platte(kreis(r, 18), 0.09, { farbe: '#d14a3a', muster: 'dielen', linie: 1.6 }, papp('#a3352a', 1.3), papp('#a3352a', 1)); const s = r * 0.42; k.blatt([[0, -0.1], [-s * 0.72, s * 0.5], [-s * 0.6, s * 0.9], [-s * 0.26, s * 0.94], [0, s * 0.62], [s * 0.26, s * 0.94], [s * 0.6, s * 0.9], [s * 0.72, s * 0.5]], papp('#33241f', 1.2), [], 0.01); k.bei(lage(r * 0.68, 0.02, 0.05), () => k.kugel(0.055, 7, papp('#f0c04a', 1))); });
}
/** Vier Kleckse Harz über den Fugen, mit Nasen, die schon wieder hart sind. */
function baueHarz(k: Bastler, n: number): void {
  const a: Anstrich = { farbe: HARZGOLD, linie: 1.4, licht: [0.3, 0.4] }, r = KOBEL.tor;
  for (const [x, y, g] of [[-r, 0.05, 0.25], [r, -0.04, 0.24], [0.04, r, 0.25], [-0.03, -r, 0.24]] as const) {
    k.bei(lage(x, y, 0.17), () => k.bei(new Matrix4().makeScale(y > 0.3 || y < -0.3 ? 1.5 : 0.85, y > 0.3 || y < -0.3 ? 0.8 : 1.35, 0.5), () => k.kugel(g, n, a)));
    for (const [dx, l] of [[-0.1, 0.34], [0.08, 0.22]] as const) k.bei(lage(x + dx, y - 0.12, 0.22), () => k.drehkoerper([[0, -l - 0.05], [0.055, -l], [0.035, -l * 0.4], [0.05, 0]], 7, a, 0));
  }
}
/** Der Steg: Bohlen auf vier Pfählen, am höchsten ist das Boot vertäut, und eine Laterne für die Nachtfahrt. Oben liegt er genau, wo der Kern ihn hat.
 * Bohlen, Pfähle und Laterne sind je ein Stück: Wäre der Steg eines, löste er sich unter den Füßen auf, weil die Laterne über die Figur ragt. */
function baueSteg(k: Bastler): void {
  const { x, z, b, t, y } = STEG, n = 5, w = wuerfel(91);
  k.bei(amBoden(x, 0.02, z), () => k.fleck(FLECK.kasten, b / 2 + 0.35, t / 2 + 0.35, FARBE.loch, 0.4, 0.4));
  k.stueck(() => {
    for (let i = 0; i < n; i++) k.bei(lage(x - b / 2 + ((i + 0.5) * b) / n, y - 0.09, z + (w() - 0.5) * 0.1, (w() - 0.5) * 0.05), () => k.quader(b / n - 0.04, 0.09, t + w() * 0.2, { farbe: ['#b98a55', '#c79a64', '#a87b4e'][i % 3]!, muster: 'dielen', linie: 1.3, quer: true }));
    for (const s of [-1, 1]) k.bei(lage(x, y - 0.24, z + s * t * 0.32), () => k.quader(b - 0.1, 0.13, 0.14, { farbe: '#8d6748', muster: 'dielen', linie: 1.2 }));
  });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.bei(lage(x + sx * (b / 2 + 0.02), -0.3, z + sz * (t / 2 + 0.03)), () => k.stueck(() => { const hoch = sx < 0 && sz < 0 ? 1.3 : sx < 0 ? 0.95 : 0.78; k.drehkoerper([[0.11, 0], [0.105, hoch], [0, hoch + 0.05]], 7, { farbe: '#8d6748', muster: 'dielen', linie: 1.3 }); if (sx < 0 && sz < 0) for (const h of [1.04, 1.11, 1.18]) k.bei(lage(0, h, 0), () => k.drehkoerper([[0.11, 0], [0.145, 0.03], [0.11, 0.06]], 7, papp('#e0c48c', 0.9))); }));
  k.bei(lage(x + b / 2 - 0.16, y - 0.03, z - t / 2 + 0.2), () => k.stueck(() => { k.schlauch([[0, 0, 0], [0, 1.26, 0], [-0.1, 1.42, 0], [-0.3, 1.4, 0]], 0.04, 6, papp('#5f6d71', 1.1)); k.bei(lage(-0.3, 1.04, 0), () => k.drehkoerper([[0.1, 0], [0.12, 0.03], [0.12, 0.26], [0.05, 0.34], [0, 0.35]], 8, { farbe: FARBE.lampe, linie: 1.3, licht: [0.55, 0.95] })); }));
}
