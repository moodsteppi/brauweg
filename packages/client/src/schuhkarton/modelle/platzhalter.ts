/**
 * Einfache Körper, bis die richtigen Modelle da sind (auswahl.ts). Sie halten Maße, Ursprung und
 * Schnittstelle ein, damit Regeln, Kamera und Steuerung schon stimmen; schön sollen sie nicht sein.
 *
 * Jedes Teil ist ein einziges Netz mit Farben an den Ecken: ein Zeichenaufruf statt zehn.
 */
import {
  BoxGeometry, Color, ConeGeometry, CylinderGeometry, Float32BufferAttribute, Group, Matrix4, Mesh,
  MeshLambertMaterial, SphereGeometry, type BufferGeometry, type Object3D,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

import { DECKUNG, HAUS, TISCH } from '@brauweg/schuhkarton-kern/haus';
import type { MoebelArt, Zimmer } from '@brauweg/schuhkarton-kern/typen';
import { MENSCH, MOEBEL } from '@brauweg/schuhkarton-kern/werte';

import { FARBE, MENSCHFARBE } from '../farben';
import { kipplage } from './kipplage';
import type { Alienmodell, Bauart, BaueAlien, BaueHaus, BaueMensch, BaueMoebel, BaueTisch } from './schnittstellen';

/** Sammelt gefärbte Grundkörper und macht ein Netz daraus. */
class Klotz {
  private readonly teile: BufferGeometry[] = [];
  private lege(g: BufferGeometry, farbe: string, x: number, y: number, z: number): this {
    const c = new Color(farbe), n = g.getAttribute('position').count;
    g.setAttribute('color', new Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]!), 3));
    g.applyMatrix4(new Matrix4().makeTranslation(x, y, z));
    this.teile.push(g);
    return this;
  }
  /** x und z sind die Mitte, y die Unterkante. */
  quader(farbe: string, x: number, y: number, z: number, b: number, h: number, t: number): this {
    return this.lege(new BoxGeometry(b, h, t), farbe, x, y + h / 2, z);
  }
  walze(farbe: string, x: number, y: number, z: number, r: number, h: number, oben = r): this {
    return this.lege(new CylinderGeometry(oben, r, h, 16), farbe, x, y + h / 2, z);
  }
  kegel(farbe: string, x: number, y: number, z: number, r: number, h: number): this {
    return this.lege(new ConeGeometry(r, h, 16), farbe, x, y + h / 2, z);
  }
  /** y ist hier die Mitte. */
  kugel(farbe: string, x: number, y: number, z: number, rx: number, ry = rx, rz = rx): this {
    return this.lege(new SphereGeometry(1, 18, 12).scale(rx, ry, rz), farbe, x, y, z);
  }
  netz(stoff: MeshLambertMaterial): Mesh {
    const g = mergeGeometries(this.teile);
    for (const t of this.teile) t.dispose();
    const m = new Mesh(g, stoff);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }
}

const neuerStoff = (): MeshLambertMaterial => new MeshLambertMaterial({ vertexColors: true });
function entsorge(gruppe: Object3D, stoff: MeshLambertMaterial): void {
  gruppe.traverse((o) => { if (o instanceof Mesh && o.material === stoff) (o.geometry as BufferGeometry).dispose(); });
  stoff.dispose();
}

// ---------------------------------------------------------------- Haus

export const baueHaus: BaueHaus = () => {
  const stoff = neuerStoff();
  const gruppe = new Group(), innen = new Group();
  gruppe.name = 'haus';
  gruppe.add(innen);
  const { zimmerBreite: B, tiefe: T, wandHoehe: H, wandStaerke: W, boden, tuer } = HAUS;
  const tapete = [FARBE.blattgruen, FARBE.senf, FARBE.blaugrau];

  const zimmer = [0, 1, 2].map((i) => {
    const x0 = i * B, k = new Klotz();
    k.quader(FARBE.terrakotta, x0 + B / 2, 0, T / 2, B, boden - 0.02, T + 2 * W);
    // Dielen, damit man beim Laufen sieht, dass sich etwas bewegt.
    for (let d = 0; d < 6; d++) k.quader(d % 2 ? '#e2cfa6' : FARBE.papier, x0 + B / 2, boden - 0.02, (d + 0.5) * (T / 6), B, 0.02, T / 6);
    k.quader(tapete[i]!, x0 + B / 2, boden, -W / 2, B, H, W);
    k.quader(FARBE.creme, x0 + 3, boden + 1.2, 0.02, 1.3, 1.1, 0.05);
    k.quader('#bcd7dd', x0 + 3, boden + 1.3, 0.04, 1.1, 0.9, 0.05);
    if (i > 0) {
      k.quader(FARBE.creme, x0, boden, tuer.von / 2, W, H, tuer.von);
      k.quader(FARBE.creme, x0, boden, (tuer.bis + T) / 2, W, H, T - tuer.bis);
      k.quader(FARBE.creme, x0, boden + tuer.h, (tuer.von + tuer.bis) / 2, W, H - tuer.h, tuer.bis - tuer.von);
    }
    const m = k.netz(stoff);
    innen.add(m);
    return m;
  });
  const vorn = new Klotz().quader(FARBE.creme, 0.5, 0, 0, 1, H, W).quader(FARBE.terrakotta, 0.5, H, 0, 1, 0.08, W + 0.08).netz(stoff);
  const seite = (): Mesh => new Klotz().quader(FARBE.creme, 0, 0, T / 2, W, H, T + 2 * W).quader(FARBE.terrakotta, 0, H, T / 2, W + 0.08, 0.08, T + 2 * W).netz(stoff);
  const links = seite(), rechts = seite();
  innen.add(vorn, links, rechts);
  let offen: Zimmer = 1, neigung = 0, vonOben = false;
  const lege = (): void => {
    const l = kipplage(neigung, offen);
    innen.position.set(l.x, l.y, 0);
    innen.rotation.z = l.winkel;
  };
  const waende = { vorn, links, rechts };
  for (const w of Object.values(waende)) w.position.y = boden;
  vorn.position.z = T + W / 2;
  links.position.x = -W / 2;

  return {
    gruppe,
    zimmerZeigen(n: Zimmer) {
      zimmer.forEach((m, i) => { m.visible = i < n; });
      vorn.scale.x = n * B + 2 * W;
      vorn.position.x = -W;
      rechts.position.x = n * B + W / 2;
      offen = n;
      lege();
    },
    wandHeben(wand, anteil) {
      const m = waende[wand];
      m.position.y = boden + anteil * 6;
      m.visible = anteil < 0.98 && !(wand === 'vorn' && vonOben);
    },
    tageslicht() { /* Das Licht macht die Szene; Lampen und Fenster bringt das richtige Haus mit. */ },
    kippen(n) { neigung = n; lege(); },
    ansicht(rolle) { vonOben = rolle === 'alien'; vorn.visible = !vonOben; },
    aktualisieren() {},
    entsorgen() { entsorge(gruppe, stoff); },
  };
};

// ---------------------------------------------------------------- Tisch

export const baueTisch: BaueTisch = () => {
  const stoff = neuerStoff();
  const gruppe = new Group();
  gruppe.name = 'tisch';
  const k = new Klotz();
  const bx = TISCH.x1 - TISCH.x0, bz = TISCH.z1 - TISCH.z0, mx = (TISCH.x0 + TISCH.x1) / 2, mz = (TISCH.z0 + TISCH.z1) / 2;
  k.quader('#d8b06a', mx, -0.8, mz, bx, 0.8, bz);
  for (let i = 1; i < 6; i++) k.quader('#c99c55', mx, -0.005, TISCH.z0 + (bz * i) / 6, bx, 0.01, 0.08);
  for (const d of DECKUNG) {
    switch (d.art) {
      case 'tasse':
        k.walze(FARBE.blaugrau, d.x, 0, d.z, d.b / 2 - 0.15, d.h, d.b / 2);
        k.walze('#6b4a35', d.x, d.h - 0.1, d.z, d.b / 2 - 0.15, 0.12);
        break;
      case 'buecher':
        k.quader(FARBE.pflaume, d.x, 0, d.z, d.b, d.h * 0.36, d.t);
        k.quader(FARBE.senf, d.x, d.h * 0.36, d.z, d.b * 0.92, d.h * 0.32, d.t * 0.92);
        k.quader(FARBE.terrakotta, d.x, d.h * 0.68, d.z, d.b * 0.85, d.h * 0.32, d.t * 0.85);
        break;
      case 'lampe':
        k.walze(FARBE.tinte, d.x, 0, d.z, d.b / 2, 0.3);
        k.walze(FARBE.tinte, d.x, 0.3, d.z, 0.14, d.h - 1.8);
        k.kegel(FARBE.senf, d.x, d.h - 2, d.z, d.b / 2, 2);
        break;
      default:
        k.quader(d.art === 'radiergummi' ? FARBE.terrakotta : d.art === 'stifte' ? FARBE.blattgruen : FARBE.creme, d.x, 0, d.z, d.b, d.h, d.t);
    }
  }
  const m = k.netz(stoff);
  m.castShadow = false;
  gruppe.add(m);
  return { gruppe, deckung: DECKUNG, tageslicht() {}, aktualisieren() {}, entsorgen() { entsorge(gruppe, stoff); } };
};

// ---------------------------------------------------------------- Möbel

const MOEBELFARBE: Record<MoebelArt, string> = {
  bett: FARBE.blaugrau, tisch: FARBE.senf, stuhl: FARBE.terrakotta, schrank: FARBE.pflaume, kommode: FARBE.terrakotta,
  hocker: FARBE.senf, vorhang: FARBE.terrakotta, kiste: '#c9a06a', decke: FARBE.blattgruen, sofa: FARBE.pflaume,
  suppe: FARBE.creme, fernseher: FARBE.tinte, ball: FARBE.terrakotta, teppich: FARBE.pflaume, wecker: FARBE.senf,
  pappfigur: FARBE.blaugrau,
};

export const baueMoebel: BaueMoebel = (art) => {
  const { b, t, h } = MOEBEL[art], farbe = MOEBELFARBE[art];
  const stoff = neuerStoff(), k = new Klotz(), gruppe = new Group();
  gruppe.name = `moebel-${art}`;
  switch (art) {
    case 'bett':
      k.quader(FARBE.terrakotta, 0, 0, 0, b, h * 0.5, t).quader(FARBE.creme, 0, h * 0.5, 0, b * 0.94, h * 0.25, t * 0.96)
        .quader(farbe, 0, h * 0.62, t * 0.14, b, h * 0.2, t * 0.7).quader(FARBE.creme, 0, h * 0.75, -t * 0.36, b * 0.7, h * 0.25, t * 0.2);
      break;
    case 'tisch': case 'hocker':
      k.quader(farbe, 0, h - 0.1, 0, b, 0.1, t);
      for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) k.quader(FARBE.terrakotta, x * (b / 2 - 0.06), 0, z * (t / 2 - 0.06), 0.09, h - 0.1, 0.09);
      break;
    case 'stuhl':
      k.quader(farbe, 0, h * 0.45, 0, b, 0.08, t).quader(farbe, 0, h * 0.5, -t / 2 + 0.04, b, h * 0.5, 0.08);
      for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) k.quader(FARBE.tinte, x * (b / 2 - 0.05), 0, z * (t / 2 - 0.05), 0.07, h * 0.45, 0.07);
      break;
    case 'sofa':
      k.quader(farbe, 0, 0, 0, b, h * 0.5, t).quader(farbe, 0, h * 0.5, -t * 0.36, b, h * 0.5, t * 0.28)
        .quader('#92476e', -b * 0.44, h * 0.5, 0, b * 0.12, h * 0.22, t).quader('#92476e', b * 0.44, h * 0.5, 0, b * 0.12, h * 0.22, t);
      break;
    case 'schrank': case 'kommode':
      k.quader(farbe, 0, 0, 0, b, h, t * 0.94).quader(FARBE.creme, -0.08, h * 0.5, t * 0.47, 0.06, 0.12, t * 0.06).quader(FARBE.creme, 0.08, h * 0.5, t * 0.47, 0.06, 0.12, t * 0.06);
      break;
    case 'suppe': k.walze(farbe, 0, 0, 0, b * 0.35, h, b / 2).walze(FARBE.senf, 0, h - 0.06, 0, b * 0.42, 0.07); break;
    case 'ball': k.kugel(farbe, 0, h / 2, 0, b / 2); break;
    case 'fernseher': k.quader(farbe, 0, 0, 0, b, h, t * 0.9).quader('#bcd7dd', 0, h * 0.2, t * 0.45, b * 0.8, h * 0.62, t * 0.1); break;
    case 'wecker': k.kugel(farbe, 0, h * 0.45, 0, b / 2, h * 0.45, t / 2).kugel(FARBE.creme, 0, h * 0.45, t * 0.28, b * 0.36, h * 0.32, t * 0.26); break;
    case 'pappfigur': k.quader(farbe, 0, 0, 0, b, h * 0.62, t * 0.4).kugel(FARBE.papier, 0, h * 0.8, 0, h * 0.2, h * 0.2, t * 0.2); break;
    default: k.quader(farbe, 0, 0, 0, b, h, t);
  }
  const m = k.netz(stoff);
  gruppe.add(m);
  let wackelt = false, zeit = 0;
  return {
    gruppe, masse: { b, t, h },
    zustand(name) {
      wackelt = name === 'wackelt' || name === 'gezogen';
      m.scale.y = name === 'offen' ? 0.9 : 1;
      stoff.color.set(name === 'verdeckt' ? FARBE.blattgruen : '#ffffff');
    },
    aktualisieren(dt) { zeit += dt; m.rotation.z = wackelt ? Math.sin(zeit * 18) * 0.025 : 0; },
    entsorgen() { entsorge(gruppe, stoff); },
  };
};

// ---------------------------------------------------------------- Mensch

export const baueMensch: BaueMensch = ({ farbe }) => {
  const stoff = neuerStoff(), gruppe = new Group(), leib = new Group();
  gruppe.name = `mensch-${farbe}`;
  const H = MENSCH.hoehe, hemd = MENSCHFARBE[farbe];
  const rumpf = new Klotz()
    .kugel(hemd, 0, H * 0.42, 0, 0.2, 0.24, 0.16)
    .kugel(hemd, -0.21, H * 0.42, 0, 0.06, 0.17, 0.06).kugel(hemd, 0.21, H * 0.42, 0, 0.06, 0.17, 0.06)
    .kugel('#f0c9a4', 0, H * 0.76, 0, 0.21).kugel(FARBE.tinte, 0, H * 0.82, -0.04, 0.22, 0.2, 0.21)
    .kugel(FARBE.tinte, -0.07, H * 0.75, 0.2, 0.022).kugel(FARBE.tinte, 0.07, H * 0.75, 0.2, 0.022)
    .netz(stoff);
  const bein = (): Mesh => new Klotz().quader(FARBE.tinte, 0, -0.26, 0, 0.11, 0.26, 0.13).netz(stoff);
  const l = bein(), r = bein();
  l.position.set(-0.09, 0.26, 0);
  r.position.set(0.09, 0.26, 0);
  const marke = new Klotz().kugel(FARBE.senf, 0, 0, 0, 0.1).netz(stoff);
  marke.position.y = H + 0.3;
  marke.visible = false;
  leib.add(rumpf, l, r);
  gruppe.add(leib, marke);
  let zeit = 0, tempo = 0, zappelt = false, getragen: Object3D | null = null;
  return {
    gruppe,
    zustand(name, t) { tempo = t; zappelt = name === 'zappelt' || name === 'gehoben'; leib.rotation.x = name === 'zieht' ? -0.25 : 0; },
    tragen(o) {
      if (getragen && getragen !== o) getragen.removeFromParent();
      getragen = o;
      if (o) { o.position.set(0, H * 0.35, 0.42); o.rotation.set(0, 0, 0); leib.add(o); }
    },
    zeichen(name) { marke.visible = name !== null; },
    aktualisieren(dt) {
      zeit += dt * (zappelt ? 14 : tempo * 5);
      const s = zappelt ? 0.7 : Math.min(1, tempo) * 0.6;
      l.rotation.x = Math.sin(zeit) * s;
      r.rotation.x = -l.rotation.x;
      leib.position.y = Math.abs(Math.cos(zeit)) * 0.04 * Math.min(1, tempo);
    },
    entsorgen() { getragen?.removeFromParent(); entsorge(gruppe, stoff); },
  };
};

// ---------------------------------------------------------------- Alien

export const baueAlien: BaueAlien = (_: Bauart): Alienmodell => {
  const stoff = neuerStoff(), gruppe = new Group(), kopf = new Group(), hand = new Group();
  gruppe.name = 'alien';
  const rumpf = new Klotz().kugel(FARBE.senf, 0, -3.5, 18, 7, 7, 3.5).walze(FARBE.pflaume, 0, 2.5, 17, 1.3, 5).netz(stoff);
  kopf.add(new Klotz().kugel(FARBE.pflaume, 0, 0, 0, 3.5, 3.1, 2.9).walze(FARBE.pflaume, -1.6, 2.6, 0, 0.12, 1.6).kugel(FARBE.senf, -1.6, 4.3, 0, 0.35)
    .walze(FARBE.pflaume, 1.6, 2.6, 0, 0.12, 1.6).kugel(FARBE.senf, 1.6, 4.3, 0, 0.35).kugel('#5a2340', 0, -1.5, -2.45, 0.9, 0.14, 0.2).netz(stoff));
  const augen = [-1.35, 1.35].map((x) => {
    const a = new Group();
    const weiss = new Klotz().kugel(FARBE.creme, 0, 0, 0, 1, 1.1, 0.6).netz(stoff), pupille = new Klotz().kugel(FARBE.tinte, 0, 0, 0, 0.42, 0.5, 0.2).netz(stoff);
    a.position.set(x, 0.35, -2.4);
    a.add(weiss, pupille);
    kopf.add(a);
    return { a, pupille };
  });
  const finger = [-1, 0, 1].map((i) => {
    const m = new Klotz().kugel('#92476e', 0, -0.42, 0, 0.17, 0.5, 0.17).netz(stoff);
    m.position.set(i * 0.36, 0.25, i === 0 ? 0.25 : -0.25);
    hand.add(m);
    return m;
  });
  hand.add(new Klotz().kugel(FARBE.pflaume, 0, 0.55, 0.05, 0.62, 0.42, 0.55).netz(stoff));
  const arm = new Klotz().walze(FARBE.senf, 0, 0, 0, 0.45, 1, 0.7).netz(stoff);
  gruppe.add(rumpf, kopf, hand, arm);
  const ziel = { x: 9, y: 1, z: 2.5 }, ruhe = { x: 15, y: 0.6, z: 10 };
  let griff = 0, schlaeft = false, handort = { ...ruhe }, gehalten: Object3D | null = null, zeit = 0, mitte = 9;
  kopf.position.set(9, 8.6, 12.6);
  return {
    gruppe,
    blick(p) { Object.assign(ziel, p); },
    hand(p, g) { handort = p ? { ...p } : { ...ruhe }; griff = g; },
    halten(o) {
      if (gehalten && gehalten !== o) gehalten.removeFromParent();
      gehalten = o;
      if (o) { o.position.set(0, -0.6, 0); o.rotation.set(0, 0, 0); hand.add(o); }
    },
    stimmung(name) { schlaeft = name === 'schlaeft'; },
    lampe() { /* Das Licht der Lampe setzt die Szene, der Lichtkegel kommt mit dem richtigen Modell. */ },
    aktualisieren(dt) {
      zeit += dt;
      const f = 1 - Math.exp(-dt * 5);
      mitte += (Math.max(2, Math.min(16, ziel.x)) - mitte) * f;
      const tief = schlaeft ? 4.4 : 8.6;
      kopf.position.x = mitte;
      kopf.position.y += (tief + Math.sin(zeit * 1.4) * 0.12 - kopf.position.y) * f;
      kopf.rotation.x += ((schlaeft ? 0.5 : -0.32) - kopf.rotation.x) * f;
      rumpf.position.x = mitte;
      for (const { a, pupille } of augen) {
        a.scale.y += ((schlaeft ? 0.12 : 1) - a.scale.y) * f;
        pupille.position.set(Math.max(-0.45, Math.min(0.45, (ziel.x - mitte) * 0.12)), -0.35, -0.5);
      }
      hand.position.set(handort.x, handort.y, handort.z);
      finger.forEach((m, i) => { m.rotation.z = (i - 1) * (0.5 - griff * 0.45); });
      // Der Arm ist eine Walze von der Hand zur Schulter.
      const sx = mitte + 5.5, sy = 5, sz = 16, dx = sx - handort.x, dy = sy - handort.y - 0.8, dz = sz - handort.z, d = Math.hypot(dx, dy, dz);
      arm.position.set(handort.x + dx / 2, handort.y + 0.8 + dy / 2, handort.z + dz / 2);
      arm.scale.y = d;
      arm.quaternion.setFromUnitVectors(arm.up, arm.position.clone().set(dx / d, dy / d, dz / d));
    },
    entsorgen() { gehalten?.removeFromParent(); entsorge(gruppe, stoff); },
  };
};
