/**
 * Die Kabel von der Konsole durch den ganzen Terrarienraum, und das dicke Kletterkabel am Aquarium. Die Wege kommen aus dem Kern (jagd/technik.ts); hier werden nur die Ecken rund gezogen,
 * dünne Beikabel darum gedreht, Binder, Schlaufen und Stecker angesetzt. Alles ein Netz mit dem Werkstoff der übrigen Technik (technik.ts), also ein Zeichenaufruf; die Lichtpulse rechnet der Schatter.
 */
import { BoxGeometry, BufferAttribute, BufferGeometry, CatmullRomCurve3, CylinderGeometry, Matrix4, Quaternion, TorusGeometry, Vector3 } from 'three';

import { DECKEL } from '@brauweg/schuhkarton-kern/jagd/aquarium';
import { KABEL, KLETTERKABEL, type Kabelweg } from '@brauweg/schuhkarton-kern/jagd/technik';

import { ART, Teilesammler } from './technik';

/** Darüber nimmt das Bild fürs Alien alles weg: Seine Wände sind abgeschnitten, die Kabel an ihnen stünden in der Luft. */
const ALIENHOEHE = 2.9;
/** So weit auseinander sitzen die Griffringe am Kletterkabel, und ab wo. */
export const RINGE = { je: 0.5, ab: 0.7 } as const;
const GUMMI = ['#16181d', '#c9342f', '#e0a31c', '#2f7fd0', '#2f9e57', '#7b4fb8', '#e26a2c', '#d9d6cc'] as const;
const zufall = (i: number, was: number): number => { const s = Math.sin(i * 127.1 + was * 311.7) * 43758.5453; return s - Math.floor(s); };

/** Der Weg als Punktreihe mit runden Ecken: Gerade bleibt er gerade, nur dicht an jedem Knick biegt er. */
export function gerundet(weg: Kabelweg, bogen = 0.4, stufen = 5): Vector3[] {
  const p = weg.punkte.map((q) => new Vector3(q.x, q.y, q.z)), aus: Vector3[] = [p[0]!.clone()];
  for (let i = 1; i < p.length - 1; i++) {
    const a = p[i - 1]!, b = p[i]!, c = p[i + 1]!;
    const vor = b.clone().lerp(a, Math.min(0.45, bogen / Math.max(1e-6, a.distanceTo(b)))), nach = b.clone().lerp(c, Math.min(0.45, bogen / Math.max(1e-6, b.distanceTo(c))));
    for (let j = 0; j <= stufen; j++) { const t = j / stufen; aus.push(vor.clone().multiplyScalar((1 - t) ** 2).addScaledVector(b, 2 * t * (1 - t)).addScaledVector(nach, t * t)); }
  }
  aus.push(p[p.length - 1]!.clone());
  return aus;
}
/** Auf etwa gleiche Abstände gebracht, damit sich ein Beikabel gleichmäßig darum drehen kann. */
function fein(p: readonly Vector3[], schritt: number): Vector3[] {
  const aus = [p[0]!.clone()];
  for (let i = 1; i < p.length; i++) { const n = Math.max(1, Math.ceil(p[i - 1]!.distanceTo(p[i]!) / schritt)); for (let j = 1; j <= n; j++) aus.push(p[i - 1]!.clone().lerp(p[i]!, j / n)); }
  return aus;
}
/** Ein Schlauch entlang der Punkte. `weg` ist die Länge bis dorthin: daran laufen die Pulse. */
function schlauch(t: Teilesammler, punkte: readonly Vector3[], r: number, ecken: number, farbe: string, art: number, phase: number, duenn = false): void {
  let quer = new Vector3(), vor = new Vector3(), weg = 0;
  const ort: number[] = [], normale: number[] = [], lang: number[] = [], index: number[] = [], dreh = new Quaternion();
  punkte.forEach((q, i) => {
    const neu = punkte[Math.min(punkte.length - 1, i + 1)]!.clone().sub(punkte[Math.max(0, i - 1)]!).normalize();
    if (i === 0) quer = new Vector3(0, 1, 0).cross(neu).lengthSq() > 0.01 ? new Vector3(0, 1, 0).cross(neu).normalize() : new Vector3(1, 0, 0);
    else { quer.applyQuaternion(dreh.setFromUnitVectors(vor, neu)); weg += q.distanceTo(punkte[i - 1]!); }
    vor = neu;
    const hoch = neu.clone().cross(quer).normalize();
    for (let j = 0; j < ecken; j++) {
      const w = (j / ecken) * Math.PI * 2, n = quer.clone().multiplyScalar(Math.cos(w)).addScaledVector(hoch, Math.sin(w));
      ort.push(q.x + n.x * r, q.y + n.y * r, q.z + n.z * r); normale.push(n.x, n.y, n.z); lang.push(weg);
    }
    if (i > 0) for (let j = 0; j < ecken; j++) { const a = (i - 1) * ecken + j, b = (i - 1) * ecken + ((j + 1) % ecken); index.push(a, b, b + ecken, a, b + ecken, a + ecken); }
  });
  // Stückweise nach Höhe, damit fürs Alien nur das Hohe verschwindet.
  for (const oben of [false, true]) {
    const wahl = index.filter((_, i) => { const a = i - (i % 3), y = Math.max(ort[index[a]! * 3 + 1]!, ort[index[a + 1]! * 3 + 1]!, ort[index[a + 2]! * 3 + 1]!); return (!duenn && y > ALIENHOEHE) === oben; });
    if (wahl.length === 0) continue;
    const neu = new Map<number, number>(), o: number[] = [], n: number[] = [], l: number[] = [];
    const g = new BufferGeometry();
    g.setIndex(wahl.map((i) => { let k = neu.get(i); if (k === undefined) { neu.set(i, (k = neu.size)); o.push(ort[i * 3]!, ort[i * 3 + 1]!, ort[i * 3 + 2]!); n.push(normale[i * 3]!, normale[i * 3 + 1]!, normale[i * 3 + 2]!); l.push(lang[i]!); } return k; }));
    g.setAttribute('position', new BufferAttribute(new Float32Array(o), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(n), 3));
    t.nimm(g, new Matrix4(), farbe, art, [0, phase, 0, 0], duenn ? 2 : oben, l);
  }
}
const ausrichten = (ort: Vector3, richtung: Vector3): Matrix4 => new Matrix4().compose(ort, new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), richtung.clone().normalize()), new Vector3(1, 1, 1));

export function kabelteile(feinheit: boolean): BufferGeometry {
  const t = new Teilesammler(), ecken = feinheit ? 6 : 5;
  KABEL.forEach((weg, nr) => {
    const r = weg.radius, mitte = gerundet(weg, 0.4, feinheit ? 4 : 3), farbe = GUMMI[(nr * 3) % GUMMI.length]!;
    schlauch(t, mitte, r, ecken, farbe, ART.kabel, zufall(nr, 1));
    // Dünne bunte Beikabel, locker darum gedreht; auf dem Boden bleiben sie oben auf.
    const dicht = fein(mitte, feinheit ? 0.34 : 0.5);
    for (let k = 0; k < (feinheit ? 2 : 1); k++) {
      const d = 0.022 + 0.012 * zufall(nr, 5 + k), ton = GUMMI[(nr * 3 + 2 + k * 3) % GUMMI.length]!;
      let lang = 0;
      const um = dicht.map((q, i) => {
        if (i > 0) lang += q.distanceTo(dicht[i - 1]!);
        const vor = dicht[Math.min(dicht.length - 1, i + 1)]!.clone().sub(dicht[Math.max(0, i - 1)]!).normalize();
        const a = Math.abs(vor.y) < 0.9 ? new Vector3(0, 1, 0).cross(vor).normalize() : new Vector3(1, 0, 0), b = vor.clone().cross(a).normalize(), w = lang * (2.1 + k * 0.7) + k * 2.6 + nr;
        const p = q.clone().addScaledVector(a, Math.cos(w) * (r + d)).addScaledVector(b, Math.sin(w) * (r + d));
        // Eine Spur über dem Boden: Genau aufliegend stritte es mit dem, was dort sonst liegt.
        p.y = Math.max(p.y, d + 0.012);
        return p;
      });
      schlauch(t, um, d, 3, ton, ART.kabel, zufall(nr, 9 + k));
    }
    // Binder alle zwei Meter auf den geraden Stücken.
    const p = weg.punkte.map((q) => new Vector3(q.x, q.y, q.z));
    for (let i = 1; i < p.length; i++) {
      const a = p[i - 1]!, b = p[i]!, l = a.distanceTo(b), vor = b.clone().sub(a).normalize();
      for (let s = 1.1; s < l - 0.6; s += feinheit ? 1.8 : 3.4) {
        const q = a.clone().addScaledVector(vor, s);
        t.nimm(new TorusGeometry(r + 0.03, 0.022, 4, feinheit ? 8 : 6), ausrichten(q, vor), '#e9e6dc', ART.lack, undefined, q.y > ALIENHOEHE);
      }
    }
    // Stecker an beiden Enden, und an der Konsole eine lose Schlaufe.
    for (const [ende, davor] of [[p[0]!, p[1]!], [p[p.length - 1]!, p[p.length - 2]!]] as const) {
      const vor = davor.clone().sub(ende).normalize(), oben = ende.y > ALIENHOEHE;
      t.nimm(new CylinderGeometry(r * 1.5, r * 1.5, 0.16, ecken + 1).rotateX(Math.PI / 2), ausrichten(ende.clone().addScaledVector(vor, 0.09), vor), '#cfd6df', ART.silber, undefined, oben);
      t.nimm(new BoxGeometry(r * 2.44, r * 2.44, 0.09), ausrichten(ende.clone().addScaledVector(vor, 0.2), vor), farbe, ART.lack, undefined, oben);
    }
    if (nr % 3 === 0) {
      const fuss = p[1]!, vor = p[2]!.clone().sub(p[1]!).normalize(), seit = new Vector3(0, 1, 0).cross(vor).normalize(), wie = 0.2;
      const um = Array.from({ length: 15 }, (_, i) => { const w = (i / 14) * Math.PI * 2; return fuss.clone().addScaledVector(vor, 0.55 + Math.sin(w) * wie).addScaledVector(seit, (1 - Math.cos(w)) * wie * 0.8); });
      schlauch(t, um.map((q) => q.setY(0.03 + 0.02 * zufall(nr, 3))), 0.028, 4, GUMMI[(nr + 1) % GUMMI.length]!, ART.kabel, zufall(nr, 4));
    }
  });
  kletterkabel(t, feinheit);
  return t.geometrie();
}

/** Dick, schwarz, mit leuchtenden Griffringen und Schellen an der Scheibe: Daran sieht man, dass man hier hinaufkommt. */
function kletterkabel(t: Teilesammler, feinheit: boolean): void {
  const weg = KLETTERKABEL, r = weg.radius, mitte = gerundet(weg, 0.35, feinheit ? 6 : 4);
  // In voller Höhe auch fürs Alien, wie die Zahnseide, und für es so dünn (technik.ts): Fehlte es oben, schwebte für es in der Luft, wer daran hängt.
  schlauch(t, mitte, r, feinheit ? 9 : 7, '#1b1e24', ART.kabel, 0.5, true);
  // Ein gelbes Band, das sich hinaufwindet.
  const dicht = fein(mitte, feinheit ? 0.2 : 0.3);
  let lang = 0;
  schlauch(t, dicht.map((q, i) => {
    if (i > 0) lang += q.distanceTo(dicht[i - 1]!);
    const vor = dicht[Math.min(dicht.length - 1, i + 1)]!.clone().sub(dicht[Math.max(0, i - 1)]!).normalize();
    const a = Math.abs(vor.y) < 0.9 ? new Vector3(0, 1, 0).cross(vor).normalize() : new Vector3(1, 0, 0), b = vor.clone().cross(a).normalize(), w = lang * 5;
    const p = q.clone().addScaledVector(a, Math.cos(w) * r).addScaledVector(b, Math.sin(w) * r); p.y = Math.max(p.y, 0.03); return p;
  }), 0.028, 3, '#f2c230', ART.kabel, 0.2);
  // Das senkrechte Stück: das längste, das nur steigt.
  const p = weg.punkte, i = p.findIndex((q, j) => j > 0 && Math.abs(q.x - p[j - 1]!.x) < 0.01 && Math.abs(q.z - p[j - 1]!.z) < 0.01 && q.y - p[j - 1]!.y > 2);
  const unten = p[i - 1]!, oben = p[i]!;
  for (let y = RINGE.ab; y < Math.min(oben.y, DECKEL.hoehe) - 0.2; y += RINGE.je) {
    // Vorn offen zur Scheibe hin, damit nichts im Glas steckt.
    const ring = new TorusGeometry(r + 0.025, 0.03, 5, feinheit ? 14 : 9, Math.PI * 1.4).rotateZ(Math.PI * 0.8).rotateX(Math.PI / 2);
    t.nimm(ring, new Matrix4().makeTranslation(unten.x, y, unten.z), '#7dffb0', ART.griff, [0, y * 0.17, 0, 0]);
    if (Math.round((y - RINGE.ab) / RINGE.je) % 4 === 2) t.nimm(new BoxGeometry(0.62, 0.09, 0.05), new Matrix4().makeTranslation(unten.x, y + 0.25, unten.z + r - 0.03), '#cfd6df', ART.silber);
  }
}
