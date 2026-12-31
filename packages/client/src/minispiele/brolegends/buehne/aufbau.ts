/**
 * BroLegends, Bühne: das Ausholen (Tom, 18.12.2026: „viele neue Animationen, wo so Funken sind, wo sich alles
 * aufbaut").
 *
 * Solange ein Pinguin eine Fähigkeit wirkt (kern/welt.ts, `WIRK`), sammelt sie sich sichtbar: Funken fliegen auf
 * seine Flosse zu, ein Kern aus Licht wächst, und am Ziel kündigt sich an, was kommt. Jede Fähigkeit hat ihr
 * eigenes Bild in ihrer Farbe — Schnee wirbelt zur Flosse, Glut steigt aus dem Boden, Steinchen heben ab, Seelen
 * ziehen vom Ziel zum Werfer. Ist die Wirkzeit um, blitzt es (`ausloesen`); bricht der Wurf ab, verpufft er
 * (`verpuffen`).
 *
 * Wie die Regie (Zauber.tsx) setzt das hier nur Teilchen, Bodenzeichen und Blitze in den Vorrat: kein eigener
 * Zeichenaufruf, nichts am Spiel.
 */

import { elementVon } from '../kern/elemente';
import type { Faehigkeit } from '../kern/faehigkeiten';
import { type Held, PINGUIN, type Welt, einheit } from '../kern/welt';
import { F } from './farben';
import { type Teilchen, type Teilchenart, blitzschlag, bodenzeichen, erschuettere, faellig, teilchen, zeichen, zw } from './vorrat';

const farbeVon = (f: Faehigkeit): number => Number.parseInt(f.farbe.slice(1), 16);

/** Wo die Wurf-Flosse ist: so weit seitlich vom Pinguin (Meter) und so hoch (Anteil seiner Höhe). */
const FLOSSE_SEITE = 1.35;
const FLOSSE_HOCH = 0.62;

/** Die Wurf-Flosse eines Pinguins, der in seine Blickrichtung wirft. */
function flosse(h: Held): [number, number, number] {
  const dx = Math.sin(h.rich);
  const dz = Math.cos(h.rich);
  return [h.x + dx * 0.6 + dz * FLOSSE_SEITE, PINGUIN.hoehe * FLOSSE_HOCH, h.z + dz * 0.6 - dx * FLOSSE_SEITE];
}

/** Funken, die aus dem Umkreis `r` auf einen Punkt zufliegen und dort nach `leben` Sekunden ankommen: das Sammeln. */
function sog(art: Teilchenart, n: number, x: number, y: number, z: number, r: number, leben: number, t: Partial<Teilchen>): void {
  for (let i = 0; i < n; i += 1) {
    const w = Math.random() * Math.PI * 2;
    const hoch = zw(-0.5, 0.9);
    const flach = Math.sqrt(1 - hoch * hoch * 0.6);
    const dx = Math.sin(w) * flach * r;
    const dy = hoch * r;
    const dz = Math.cos(w) * flach * r;
    teilchen(art, { x: x + dx, y: Math.max(0.2, y + dy), z: z + dz, vx: -dx / leben, vy: -dy / leben, vz: -dz / leben, leben, dreh: Math.random() * 6.28, ...t });
  }
}

/** Der Kern: ein Lichtball, der mit dem Ausholen wächst. Jedes Bild neu gesetzt, darum lebt er nur einen Wimpernschlag. */
function kern(dt: number, x: number, y: number, z: number, gross: number, f0: number, f1: number): void {
  for (let k = faellig(50, dt); k > 0; k -= 1) {
    teilchen('weich', { x, y, z, leben: 0.1, g0: gross, g1: gross * 0.85, f0, f1, deck: 0.85 });
    teilchen('weich', { x, y, z, leben: 0.08, g0: gross * 0.45, g1: gross * 0.4, f0: F.weiss, deck: 0.9 });
  }
}

/** Ein Punkt irgendwo in einer Scheibe. */
function inScheibe(x: number, z: number, r: number): [number, number] {
  const w = Math.random() * Math.PI * 2;
  const d = Math.sqrt(Math.random()) * r;
  return [x + Math.sin(w) * d, z + Math.cos(w) * d];
}

/** Ein Punkt auf einem Ring. */
function aufRing(x: number, z: number, r: number): [number, number] {
  const w = Math.random() * Math.PI * 2;
  return [x + Math.sin(w) * r, z + Math.cos(w) * r];
}

/**
 * Ein Bild des Ausholens: `a` läuft von 0 (eben begonnen) bis 1 (jetzt). Je weiter, desto dichter und größer.
 * Aufgerufen in jedem Bild für jeden Pinguin, der ausholt und zu sehen ist.
 */
export function aufbau(w: Welt, h: Held, f: Faehigkeit, a: number, dt: number): void {
  const farbe = farbeVon(f);
  const opfer = f.zielart === 'einheit' ? einheit(w, h.wirkZiel) : null;
  // Wohin es geht: Zielpunkt (Feld, Einheit) oder ein Punkt in Wurfrichtung.
  let dx = Math.sin(h.rich);
  let dz = Math.cos(h.rich);
  let tx = h.x;
  let tz = h.z;
  if (f.zielart === 'richtung') {
    dx = h.wirkX;
    dz = h.wirkZ;
    tx = h.x + dx * f.reichweite;
    tz = h.z + dz * f.reichweite;
  } else if (f.zielart !== 'sofort') {
    tx = opfer?.x ?? h.wirkX;
    tz = opfer?.z ?? h.wirkZ;
    const d = Math.hypot(tx - h.x, tz - h.z);
    if (d > 0.01) {
      dx = (tx - h.x) / d;
      dz = (tz - h.z) / d;
    }
  }
  // Die Flosse, mit der er wirft: seitlich ausgestreckt und ein Stück nach vorn — so verdeckt sie weder der eigene
  // Rücken (Blick von hinten) noch der Bauch (Blick des Gegners von vorn).
  const fx = h.x + dx * 0.6 + dz * FLOSSE_SEITE;
  const fy = PINGUIN.hoehe * FLOSSE_HOCH;
  const fz = h.z + dz * 0.6 - dx * FLOSSE_SEITE;
  const kopf = PINGUIN.hoehe;
  // Je weiter das Ausholen, desto mehr: von einem Drittel bis zum Vollen.
  const mehr = 0.35 + a * 0.65;
  const je = (n: number): number => faellig(n * mehr, dt);

  switch (f.id) {
    // ---- Eis ----
    case 'schneeball':
      // Schnee wirbelt zur Flosse und ballt sich.
      sog('flocke', je(34), fx, fy, fz, 1.7, 0.26, { g0: 0.5, g1: 0.15, drehV: zw(-8, 8) });
      kern(dt, fx, fy, fz, 0.5 + a * 0.8, F.schnee, F.eisblau);
      break;
    case 'frostschock':
      // Der Frost zieht sich um das Ziel zusammen; an der Flosse sammelt sich Kälte.
      sog('flocke', je(30), tx, 1.3, tz, 2.8, 0.3, { g0: 0.5, g1: 0.2, drehV: zw(-6, 6) });
      for (let k = je(18); k > 0; k -= 1) {
        const [px, pz] = aufRing(tx, tz, 2.6 - a * 1.4);
        teilchen('weich', { x: px, y: 0.3, z: pz, vy: zw(0.5, 1.5), leben: 0.3, g0: 0.5, g1: 0.1, f0: F.weiss, f1: F.frost, deck: 0.9 });
      }
      kern(dt, fx, fy, fz, 0.4 + a * 0.5, F.eis, F.frost);
      break;
    case 'maulsperre':
      // Noten und violetter Schall sammeln sich über dem Feld.
      sog('note', je(9), tx, 1.6, tz, f.radius, 0.45, { g0: 0.8, g1: 0.3, f0: F.lila, f1: F.violett });
      for (let k = je(22); k > 0; k -= 1) {
        const [px, pz] = inScheibe(tx, tz, f.radius * 0.9);
        teilchen('weich', { x: px, y: 0.2, z: pz, vy: zw(1.5, 3.5), leben: zw(0.3, 0.5), g0: 0.32, g1: 0.06, f0: F.flieder, f1: F.violett, deck: 0.9 });
      }
      for (let k = je(6); k > 0; k -= 1) teilchen('note', { x: h.x + dx * 0.9, y: kopf - 0.6, z: h.z + dz * 0.9, vx: dx * 2, vz: dz * 2, vy: 1.2, leben: 0.4, g0: 0.5, g1: 0.2, f0: F.lila });
      break;
    case 'eiswand': {
      // Entlang der Linie, auf der die Wand gleich steht, brechen schon Splitter aus dem Eis.
      for (let k = je(34); k > 0; k -= 1) {
        const s = zw(-1, 1) * f.radius * (0.3 + a * 0.7);
        teilchen('splitter', { x: tx + dz * s + zw(-0.3, 0.3), y: 0.2, z: tz - dx * s + zw(-0.3, 0.3), vy: zw(2, 4 + a * 5), fall: 16, leben: zw(0.3, 0.55), g0: 0.4 + a * 0.5, g1: 0.2, f0: F.eis, f1: F.eisblau, drehV: zw(-8, 8), boden: true });
      }
      for (let k = je(12); k > 0; k -= 1) {
        const s = zw(-1, 1) * f.radius;
        teilchen('flocke', { x: tx + dz * s, y: 0.3, z: tz - dx * s, vy: zw(1, 3), leben: zw(0.4, 0.7), g0: 0.4, g1: 0.15, drehV: zw(-5, 5) });
      }
      kern(dt, fx, fy, fz, 0.35 + a * 0.5, F.eis, F.eisblau);
      break;
    }
    case 'lawine':
      // Vor ihm türmt sich der Schnee: immer größere Ballen, und Flocken stürzen von allen Seiten hinein.
      for (let k = je(26); k > 0; k -= 1) {
        const s = zw(-1.8, 1.8);
        teilchen('rauch', { x: h.x + dx * 1.8 + dz * s, y: zw(0.3, 0.6 + a * 2.2), z: h.z + dz * 1.8 - dx * s, vy: zw(0.2, 1.2), leben: zw(0.25, 0.45), g0: 0.8 + a * 1.6, g1: 1 + a * 2, f0: F.weiss, f1: F.schnee, deck: 0.85 });
      }
      sog('flocke', je(40), h.x + dx * 1.8, 1.2 + a, h.z + dz * 1.8, 3.2, 0.32, { g0: 0.55, g1: 0.2, drehV: zw(-8, 8) });
      if (a > 0.55) erschuettere(0.05);
      break;
    case 'wirbel':
      // Flocken kreisen um ihn, immer weiter hinaus.
      for (let k = je(46); k > 0; k -= 1) {
        const [px, pz] = aufRing(h.x, h.z, 1 + a * (f.radius - 1.4) * Math.random());
        teilchen('flocke', { x: px, y: zw(0.4, 2.6), z: pz, cx: h.x, cz: h.z, kreis: 6 + a * 4, leben: zw(0.3, 0.55), g0: 0.5, g1: 0.2, drehV: zw(-6, 6) });
      }
      for (let k = je(14); k > 0; k -= 1) {
        const [px, pz] = aufRing(h.x, h.z, 1.2);
        teilchen('weich', { x: px, y: zw(0.5, 2), z: pz, cx: h.x, cz: h.z, kreis: 9, leben: 0.3, g0: 0.5, g1: 0.1, f0: F.weiss, f1: F.eisblau, deck: 0.8 });
      }
      break;

    // ---- Feuer ----
    case 'feuerball':
      // Flammen schlagen zur Flosse, die Kugel glüht auf.
      sog('flamme', je(26), fx, fy, fz, 1.4, 0.22, { g0: 0.7, g1: 0.25 });
      for (let k = je(18); k > 0; k -= 1) teilchen('weich', { x: fx + zw(-0.3, 0.3), y: fy, z: fz + zw(-0.3, 0.3), vy: zw(2, 4.5), leben: zw(0.25, 0.45), g0: 0.2, g1: 0.04, f0: F.hellgold, f1: F.feuer });
      kern(dt, fx, fy, fz, 0.5 + a * 0.9, F.glut, F.feuer);
      break;
    case 'feuerfeld':
      // Die Glut kommt aus dem Boden: erst einzelne Funken, dann züngeln kleine Flammen im ganzen Kreis.
      for (let k = je(46); k > 0; k -= 1) {
        const [px, pz] = inScheibe(tx, tz, f.radius * 0.92);
        teilchen('weich', { x: px, y: 0.2, z: pz, vy: zw(1.5, 4.5), leben: zw(0.3, 0.6), g0: 0.22, g1: 0.04, f0: F.hellgold, f1: F.feuer });
      }
      for (let k = faellig(26 * a * a, dt); k > 0; k -= 1) {
        const [px, pz] = inScheibe(tx, tz, f.radius * 0.85);
        teilchen('flamme', { x: px, y: 0.4, z: pz, vy: zw(1, 2.4), leben: zw(0.25, 0.4), g0: 0.5 + a * 0.5, g1: 0.2 });
      }
      for (let k = je(6); k > 0; k -= 1) {
        const [px, pz] = inScheibe(tx, tz, f.radius * 0.7);
        teilchen('rauch', { x: px, y: 0.6, z: pz, vy: zw(1, 2), leben: 0.6, g0: 0.6, g1: 1.3, f0: F.russ, deck: 0.35 });
      }
      kern(dt, fx, fy, fz, 0.35 + a * 0.5, F.glut, F.feuer);
      break;
    case 'entzuenden': {
      // Funken umkreisen die Füße des Ziels immer enger: Gleich fängt es Feuer.
      const r = (opfer?.r ?? 0.8) + 1.5 - a * 1.1;
      for (let k = je(30); k > 0; k -= 1) {
        const [px, pz] = aufRing(tx, tz, r);
        teilchen('stern', { x: px, y: zw(0.2, 0.9), z: pz, cx: tx, cz: tz, kreis: 9, vy: zw(0.5, 2), leben: 0.3, g0: 0.5, g1: 0.1, f0: F.hellgold, f1: F.feuer });
      }
      for (let k = faellig(14 * a, dt); k > 0; k -= 1) teilchen('flamme', { x: tx + zw(-0.5, 0.5), y: 0.4, z: tz + zw(-0.5, 0.5), vy: zw(1, 2), leben: 0.25, g0: 0.5, g1: 0.2 });
      kern(dt, fx, fy, fz, 0.3 + a * 0.4, F.glut, F.feuer);
      break;
    }
    case 'meteor':
      // Er ruft ihn herab: Eine Glutsäule steigt von ihm in den Himmel, und im Feld regnet es erste Funken.
      for (let k = je(44); k > 0; k -= 1) {
        const [px, pz] = aufRing(h.x, h.z, zw(0.3, 1.1));
        teilchen('weich', { x: px, y: zw(0.2, 2), z: pz, cx: h.x, cz: h.z, kreis: 5, vy: zw(9, 18), leben: zw(0.35, 0.6), g0: 0.4, g1: 0.06, f0: F.hellgold, f1: F.feuer });
      }
      for (let k = je(14); k > 0; k -= 1) {
        const [px, pz] = aufRing(h.x, h.z, 1.3);
        teilchen('flamme', { x: px, y: 0.4, z: pz, cx: h.x, cz: h.z, kreis: 4, vy: zw(2, 4), leben: 0.4, g0: 0.7, g1: 0.2 });
      }
      for (let k = je(22); k > 0; k -= 1) {
        const [px, pz] = inScheibe(tx, tz, f.radius * 0.9);
        teilchen('weich', { x: px, y: zw(7, 10), z: pz, vy: zw(-16, -11), leben: 0.55, g0: 0.3, g1: 0.08, f0: F.hellgold, f1: F.feuer });
      }
      break;

    // ---- Blitz ----
    case 'zap': {
      // Über dem Feld zucken schon kurze Blitze in der Luft — sie reichen mit jedem Mal tiefer.
      for (let k = faellig(9 + a * 14, dt); k > 0; k -= 1) {
        const [px, pz] = inScheibe(tx, tz, f.radius * 0.85);
        blitzschlag({ x0: px + zw(-1, 1), y0: 10, z0: pz + zw(-1, 1), x1: px, y1: 9 - a * 6.5 - zw(0, 1.5), z1: pz, dauer: zw(0.07, 0.13), farbe: Math.random() < 0.5 ? F.strom : F.violett, dick: 0.06 + a * 0.06, zittern: 0.5, glieder: 4 });
      }
      for (let k = je(22); k > 0; k -= 1) {
        const [px, pz] = inScheibe(tx, tz, f.radius * 0.9);
        teilchen('stern', { x: px, y: zw(0.2, 0.5), z: pz, vy: zw(1, 4), leben: zw(0.15, 0.3), g0: 0.45, g1: 0.05, f0: F.gelb, f1: F.weiss });
      }
      sog('stern', je(16), fx, fy, fz, 1.3, 0.2, { g0: 0.4, g1: 0.1, f0: F.gelb, f1: F.strom });
      kern(dt, fx, fy, fz, 0.3 + a * 0.4, F.gelb, F.strom);
      break;
    }
    case 'blitz':
      // Es knistert um seine Flosse, und Funken laufen die Linie voraus.
      for (let k = faellig(12 + a * 16, dt); k > 0; k -= 1) {
        const r = 0.5 + a * 0.6;
        blitzschlag({ x0: fx + zw(-r, r), y0: fy + zw(-r, r), z0: fz + zw(-r, r), x1: fx + zw(-r, r), y1: fy + zw(-r, r), z1: fz + zw(-r, r), dauer: 0.08, farbe: Math.random() < 0.5 ? F.violett : F.gelb, dick: 0.05 + a * 0.04, zittern: 0.25, glieder: 4 });
      }
      for (let k = je(26); k > 0; k -= 1) {
        const d = zw(1, 1 + a * (f.reichweite - 1));
        teilchen('stern', { x: h.x + dx * d + zw(-0.3, 0.3), y: zw(0.9, 1.5), z: h.z + dz * d + zw(-0.3, 0.3), vx: dx * 6, vz: dz * 6, leben: 0.18, g0: 0.4, g1: 0.05, f0: F.gelb, f1: F.violett });
      }
      kern(dt, fx, fy, fz, 0.4 + a * 0.6, F.flieder, F.violett);
      break;
    case 'donnerspeer': {
      // Über seiner Schulter wächst der Speer aus Licht, Glied um Glied.
      const lang = 0.8 + a * 3.4;
      const y = kopf * 0.82;
      for (let k = faellig(40, dt); k > 0; k -= 1) {
        blitzschlag({ x0: h.x - dx * 1.2, y0: y, z0: h.z - dz * 1.2, x1: h.x - dx * 1.2 + dx * lang, y1: y, z1: h.z - dz * 1.2 + dz * lang, dauer: 0.07, farbe: F.strom, dick: 0.1 + a * 0.12, zittern: 0.07, glieder: 5 });
      }
      sog('stern', je(26), h.x + dx * (lang - 1.2), y, h.z + dz * (lang - 1.2), 1.5, 0.2, { g0: 0.45, g1: 0.1, f0: F.gelb, f1: F.weiss });
      for (let k = je(14); k > 0; k -= 1) teilchen('weich', { x: h.x - dx * 1.2 + dx * zw(0, lang), y, z: h.z - dz * 1.2 + dz * zw(0, lang), vy: zw(-1, 1), leben: 0.2, g0: 0.4, g1: 0.08, f0: F.weiss, f1: F.gelb, deck: 0.8 });
      break;
    }
    case 'wirbelsturm':
      // Am Ziel dreht sich Staub auf: erst ein kleiner Kreisel am Boden, dann ein Trichter.
      for (let k = je(44); k > 0; k -= 1) {
        const hoch = Math.random();
        const [px, pz] = aufRing(tx, tz, (0.4 + hoch * f.radius * 0.8) * (0.3 + a * 0.7));
        teilchen('rauch', { x: px, y: 0.3 + hoch * (1 + a * 4), z: pz, cx: tx, cz: tz, kreis: 7 + a * 6, vy: zw(0.5, 2), leben: zw(0.25, 0.45), g0: 0.5, g1: 0.9, f0: 0xfff6c8, f1: 0xd9c27a, deck: 0.7 });
      }
      for (let k = je(14); k > 0; k -= 1) {
        const [px, pz] = aufRing(tx, tz, f.radius * (0.3 + a * 0.6));
        teilchen('stern', { x: px, y: zw(0.3, 1.5), z: pz, cx: tx, cz: tz, kreis: 10, leben: 0.3, g0: 0.4, g1: 0.05, f0: F.gelb, f1: F.weiss });
      }
      kern(dt, fx, fy, fz, 0.35 + a * 0.5, F.gelb, F.strom);
      break;

    // ---- Tier ----
    case 'kopfnuss':
      // Er nimmt Anlauf mit dem Kopf: Staub unter den Füßen, und vor der Stirn sammelt sich der Stoß.
      for (let k = je(16); k > 0; k -= 1) teilchen('rauch', { x: h.x - dx * 0.6 + zw(-0.5, 0.5), y: 0.3, z: h.z - dz * 0.6 + zw(-0.5, 0.5), vx: -dx * 2, vz: -dz * 2, vy: zw(0.5, 1.5), leben: 0.35, g0: 0.5, g1: 1.1, f0: F.staub, deck: 0.6 });
      sog('stern', je(22), h.x + dx * 0.9, kopf - 0.5, h.z + dz * 0.9, 1.2, 0.18, { g0: 0.45, g1: 0.1, f0: F.hellgold, f1: F.bernstein });
      for (let k = je(18); k > 0; k -= 1) {
        const d = zw(1, 1 + a * 3);
        teilchen('weich', { x: h.x + dx * d, y: kopf - 0.6, z: h.z + dz * d, leben: 0.12, g0: 0.35, g1: 0.1, f0: F.bernstein, deck: 0.8 });
      }
      break;
    case 'halsschwung': {
      // Der Bogen zeichnet sich im Staub ab: von einer Seite zur anderen, immer weiter.
      const mitte = Math.atan2(dx, dz);
      for (let k = je(40); k > 0; k -= 1) {
        const wi = mitte + zw(-1, 1) * 1.13 * a;
        const r = zw(1.2, 1.2 + a * (f.reichweite - 1.5));
        teilchen('rauch', { x: h.x + Math.sin(wi) * r, y: 0.3, z: h.z + Math.cos(wi) * r, vy: zw(0.4, 1.4), leben: 0.3, g0: 0.45, g1: 0.9, f0: F.staub, f1: F.braun, deck: 0.6 });
      }
      for (let k = je(14); k > 0; k -= 1) {
        const wi = mitte - 1.13 + 2.26 * a + zw(-0.15, 0.15);
        teilchen('stern', { x: h.x + Math.sin(wi) * 2.2, y: kopf * 0.7, z: h.z + Math.cos(wi) * 2.2, leben: 0.2, g0: 0.5, g1: 0.1, f0: F.hellgold, f1: F.bernstein });
      }
      break;
    }
    case 'flossenhieb':
      // Die goldene Sichel nimmt Schwung: Funken kreisen um ihn, immer weiter außen.
      for (let k = je(40); k > 0; k -= 1) {
        const [px, pz] = aufRing(h.x, h.z, 1 + a * (f.radius - 1.6));
        teilchen('stern', { x: px, y: zw(1, 1.8), z: pz, cx: h.x, cz: h.z, kreis: 13, leben: 0.22, g0: 0.5, g1: 0.1, f0: F.hellgold, f1: F.gold });
      }
      for (let k = je(12); k > 0; k -= 1) {
        const [px, pz] = aufRing(h.x, h.z, 1.1);
        teilchen('weich', { x: px, y: 1.4, z: pz, cx: h.x, cz: h.z, kreis: 13, leben: 0.2, g0: 0.5, g1: 0.1, f0: F.weiss, f1: F.gold, deck: 0.8 });
      }
      break;
    case 'stampfer':
      // Der Boden zittert im ganzen Umkreis: Steinchen heben ab, Staub quillt unter den Füßen hervor.
      for (let k = je(60); k > 0; k -= 1) {
        const [px, pz] = inScheibe(h.x, h.z, f.radius * (0.25 + a * 0.75));
        teilchen('splitter', { x: px, y: 0.15, z: pz, vy: zw(1.2, 2.2 + a * 3), fall: 6, leben: zw(0.35, 0.6), g0: 0.25 + a * 0.3, g1: 0.15, f0: F.staub, f1: F.braun, drehV: zw(-7, 7), boden: true });
      }
      for (let k = je(20); k > 0; k -= 1) {
        const [px, pz] = aufRing(h.x, h.z, zw(0.6, 1.4));
        teilchen('rauch', { x: px, y: 0.3, z: pz, vx: (px - h.x) * 2, vz: (pz - h.z) * 2, vy: zw(0.4, 1.2), leben: 0.4, g0: 0.6, g1: 1.4, f0: F.staub, deck: 0.6 });
      }
      for (let k = je(12); k > 0; k -= 1) {
        const [px, pz] = aufRing(h.x, h.z, 1.4);
        teilchen('stern', { x: px, y: zw(0.3, 3), z: pz, cx: h.x, cz: h.z, kreis: 5, vy: 3, leben: 0.4, g0: 0.5, g1: 0.1, f0: F.hellgold, f1: F.bernstein });
      }
      erschuettere(0.03 + a * 0.06);
      break;
    case 'riesenpanda':
      // Grünes Licht schraubt sich an ihm hoch.
      for (let k = je(40); k > 0; k -= 1) {
        const [px, pz] = aufRing(h.x, h.z, 1.4);
        teilchen('stern', { x: px, y: zw(0.2, 1), z: pz, cx: h.x, cz: h.z, kreis: 8, vy: zw(3, 6), leben: 0.5, g0: 0.5, g1: 0.1, f0: F.hellgruen, f1: F.weiss });
      }
      break;

    // ---- Erde ----
    case 'felsspalt':
      // Der Boden reißt schon an: Vor seinen Füßen hüpfen Steinchen, die Linie entlang.
      for (let k = je(34); k > 0; k -= 1) {
        const d = zw(0.8, 0.8 + a * (f.reichweite * 0.6));
        teilchen('splitter', { x: h.x + dx * d + zw(-0.5, 0.5), y: 0.15, z: h.z + dz * d + zw(-0.5, 0.5), vy: zw(2, 4.5), fall: 14, leben: zw(0.25, 0.45), g0: 0.35, g1: 0.2, f0: F.staub, f1: F.braun, drehV: zw(-8, 8), boden: true });
      }
      for (let k = je(12); k > 0; k -= 1) teilchen('rauch', { x: h.x + dx * zw(0.8, 2.5), y: 0.3, z: h.z + dz * zw(0.8, 2.5), vy: zw(0.4, 1.2), leben: 0.35, g0: 0.5, g1: 1, f0: F.staub, deck: 0.55 });
      break;
    case 'haken':
      // Er schwingt den Haken über dem Kopf: ein Kreis, der schneller wird.
      for (let k = je(30); k > 0; k -= 1) {
        const [px, pz] = aufRing(h.x, h.z, 1.5);
        teilchen('splitter', { x: px, y: kopf * 0.8, z: pz, cx: h.x, cz: h.z, kreis: 10 + a * 12, leben: 0.16, g0: 0.5, g1: 0.25, f0: F.staub, f1: F.braun, drehV: 12 });
      }
      for (let k = je(14); k > 0; k -= 1) {
        const [px, pz] = aufRing(h.x, h.z, 1.5);
        teilchen('weich', { x: px, y: kopf * 0.8, z: pz, cx: h.x, cz: h.z, kreis: 10 + a * 12, leben: 0.14, g0: 0.3, g1: 0.08, f0: F.weiss, f1: F.staub, deck: 0.8 });
      }
      break;
    case 'wurzelgriff': {
      // Ranken treiben aus dem Boden und rücken dem Ziel auf die Füße.
      const r = (opfer?.r ?? 0.8) + 1.8 - a * 1.3;
      for (let k = je(30); k > 0; k -= 1) {
        const [px, pz] = aufRing(tx, tz, r + zw(-0.2, 0.2));
        teilchen('splitter', { x: px, y: 0.15, z: pz, vy: zw(1.5, 3 + a * 2), fall: 9, leben: zw(0.3, 0.5), g0: 0.4 + a * 0.3, g1: 0.15, f0: F.hellgruen, f1: F.blatt, drehV: zw(-5, 5), boden: true });
      }
      for (let k = je(10); k > 0; k -= 1) {
        const [px, pz] = aufRing(tx, tz, r);
        teilchen('stern', { x: px, y: 0.4, z: pz, vy: zw(1, 2.5), leben: 0.3, g0: 0.35, g1: 0.05, f0: F.hellgruen, f1: F.weiss });
      }
      kern(dt, fx, fy, fz, 0.3 + a * 0.4, F.hellgruen, F.blatt);
      break;
    }
    case 'treibsand':
      // Sandkörner wandern am Boden im Kreis zur Mitte: Hier gibt der Boden gleich nach.
      for (let k = je(50); k > 0; k -= 1) {
        const wi = Math.random() * 6.28;
        const r = f.radius * zw(0.35, 1);
        const px = tx + Math.sin(wi) * r;
        const pz = tz + Math.cos(wi) * r;
        teilchen('weich', { x: px, y: 0.22, z: pz, cx: tx, cz: tz, kreis: 2 + a * 3, vx: (tx - px) * 0.9, vz: (tz - pz) * 0.9, leben: zw(0.4, 0.7), g0: 0.3, g1: 0.1, f0: 0xf0c987, f1: F.braun, deck: 0.9 });
      }
      for (let k = je(10); k > 0; k -= 1) {
        const [px, pz] = inScheibe(tx, tz, f.radius * 0.8);
        teilchen('rauch', { x: px, y: 0.3, z: pz, vy: zw(0.3, 1), leben: 0.5, g0: 0.5, g1: 1.1, f0: F.staub, deck: 0.45 });
      }
      kern(dt, fx, fy, fz, 0.35 + a * 0.5, 0xf0c987, F.braun);
      break;

    // ---- Dunkel ----
    case 'seelenstrahl':
      // Violette Funken lösen sich vom Ziel, an der Flosse glimmt es dunkel.
      for (let k = je(18); k > 0; k -= 1) teilchen('weich', { x: tx + zw(-0.7, 0.7), y: zw(0.6, 2.4), z: tz + zw(-0.7, 0.7), vy: zw(0.8, 2), leben: 0.3, g0: 0.3, g1: 0.06, f0: F.seele, f1: F.lila, deck: 0.9 });
      sog('weich', je(22), fx, fy, fz, 1.3, 0.2, { g0: 0.3, g1: 0.08, f0: F.seele, f1: F.lila, deck: 0.9 });
      kern(dt, fx, fy, fz, 0.35 + a * 0.5, F.lila, F.nacht);
      break;
    case 'fluch':
      // Über dem Kopf des Ziels zieht sich eine dunkle Wolke zusammen.
      for (let k = je(26); k > 0; k -= 1) {
        const [px, pz] = aufRing(tx, tz, 1.9 - a * 1.2);
        teilchen('rauch', { x: px, y: kopf + 0.6 + zw(-0.3, 0.3), z: pz, cx: tx, cz: tz, kreis: 5, leben: 0.4, g0: 0.6 + a * 0.5, g1: 0.9, f0: F.lila, f1: F.nacht, deck: 0.75 });
      }
      for (let k = je(10); k > 0; k -= 1) teilchen('stern', { x: tx + zw(-0.8, 0.8), y: kopf + 0.6, z: tz + zw(-0.8, 0.8), vy: -2.5, leben: 0.35, g0: 0.35, g1: 0.05, f0: F.flieder, f1: F.lila });
      kern(dt, fx, fy, fz, 0.3 + a * 0.4, F.lila, F.nacht);
      break;
    case 'seelenernte': {
      // Die Ernte beginnt: Helle Seelenfetzen ziehen vom Ziel zu ihm herüber.
      for (let k = je(36); k > 0; k -= 1) {
        const sx = tx + zw(-0.6, 0.6);
        const sy = zw(0.8, 2.6);
        const sz = tz + zw(-0.6, 0.6);
        const leben = zw(0.28, 0.4);
        teilchen('weich', { x: sx, y: sy, z: sz, vx: (fx - sx) / leben, vy: (fy - sy) / leben, vz: (fz - sz) / leben, leben, g0: 0.45, g1: 0.12, f0: F.weiss, f1: F.seele, deck: 0.9 });
      }
      for (let k = je(16); k > 0; k -= 1) {
        const [px, pz] = aufRing(h.x, h.z, 1.3);
        teilchen('stern', { x: px, y: zw(0.4, 2.6), z: pz, cx: h.x, cz: h.z, kreis: -7, leben: 0.3, g0: 0.4, g1: 0.08, f0: F.flieder, f1: F.lila });
      }
      kern(dt, fx, fy, fz, 0.4 + a * 0.7, F.seele, F.nacht);
      break;
    }
    default:
      // Was noch kein eigenes Bild hat: Funken in der Farbe der Fähigkeit sammeln sich an der Flosse.
      sog('stern', je(24), fx, fy, fz, 1.4, 0.22, { g0: 0.45, g1: 0.1, f0: farbe });
      kern(dt, fx, fy, fz, 0.4 + a * 0.6, farbe, farbe);
  }
}

/** Der Wurf beginnt: der Zauberkreis unter dem Pinguin, der sich über die Wirkzeit schließt. */
export function anheben(h: Held, f: Faehigkeit): void {
  const farbe = farbeVon(f);
  // Seit dem 19.12.2026 das gemalte Runensiegel seines Elements; nur was kein Element hat, behält den gezeichneten Kreis.
  const el = elementVon(f.id);
  if (el) zeichen(`siegel-${el}`, { x: h.x, z: h.z, r0: 3, r1: 1.9, dauer: f.wirkzeit + 0.12, drehV: 1.6 + 1.2 / f.wirkzeit, folgt: h.id, deck: 0.95, ein: 0.12 });
  else zeichen('runenkreis', { x: h.x, z: h.z, r0: 2.6, r1: 1.5, dauer: f.wirkzeit + 0.12, farbe, drehV: 2.5 + 2 / f.wirkzeit, folgt: h.id, deck: 0.95, ein: 0.12 });
  if (f.id === 'stampfer') zeichen('risse', { x: h.x, z: h.z, r0: 0.6, r1: f.radius * 0.45, dauer: f.wirkzeit + 0.3, farbe: 0x5a4632, deck: 0.8, ein: 0.1 });
}

/** Die Wirkzeit ist um: ein kurzer, heller Blitz am Pinguin — jetzt geht es los. */
export function ausloesen(h: Held, f: Faehigkeit): void {
  const farbe = farbeVon(f);
  const [fx, fy, fz] = flosse(h);
  const gross = f.wirkzeit >= 0.5 ? 1.5 : 1;
  zeichen('stossring', { x: h.x, z: h.z, r0: 0.5, r1: 2.4 * gross, dauer: 0.28, farbe, stoss: true, deck: 0.95 });
  teilchen('weich', { x: fx, y: fy, z: fz, leben: 0.16, g0: 1.1 * gross, g1: 2.6 * gross, f0: F.weiss, f1: farbe, deck: 0.85 });
  for (let i = 0; i < 12 * gross; i += 1) {
    const w = Math.random() * 6.28;
    const v = zw(3, 8);
    teilchen('stern', { x: fx, y: fy, z: fz, vx: Math.sin(w) * v, vz: Math.cos(w) * v, vy: zw(0, 4), leben: zw(0.2, 0.4), g0: 0.55, g1: 0.05, f0: F.weiss, f1: farbe, bremse: 3 });
  }
}

/** Abgebrochen oder verpufft: Der Zauberkreis erlischt, das Gesammelte fällt als graue Wolke und müde Funken zu Boden. */
export function verpuffen(h: Held, f: Faehigkeit): void {
  const farbe = farbeVon(f);
  for (const z of bodenzeichen) {
    if (z.folgt === h.id && (z.bild === 'runenkreis' || z.bild.startsWith('siegel-') || z.bild === 'risse')) z.dauer = Math.min(z.dauer, z.alter + 0.12);
  }
  const [fx, fy, fz] = flosse(h);
  for (let i = 0; i < 9; i += 1) teilchen('rauch', { x: fx + zw(-0.4, 0.4), y: fy + zw(-0.3, 0.3), z: fz + zw(-0.4, 0.4), vx: zw(-1, 1), vz: zw(-1, 1), vy: zw(0.3, 1.2), leben: zw(0.4, 0.7), g0: 0.6, g1: 1.4, f0: 0xb8c0cc, f1: 0x6a7280, deck: 0.7 });
  for (let i = 0; i < 10; i += 1) teilchen('stern', { x: fx + zw(-0.5, 0.5), y: fy + zw(-0.2, 0.4), z: fz + zw(-0.5, 0.5), vx: zw(-1.5, 1.5), vz: zw(-1.5, 1.5), vy: zw(0.5, 2), fall: 12, leben: zw(0.4, 0.7), g0: 0.4, g1: 0.05, f0: farbe, f1: 0x6a7280, boden: true });
}
