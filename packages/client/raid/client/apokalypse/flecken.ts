// Was der Boden und die Wände erzählen: Risse mit Kraut, Laub- und Staubwehen am Bordstein, Müll, Brandstellen, Ruß, Sprühzeichen.
import * as THREE from 'three';
import { befall } from '../umwelt/befall.ts';
import { h2, rauschen, type UmweltKontext } from '../umwelt/typen.ts';
import { FLACH, LAUB, Packer, type Pack } from './stapel.ts';
import { RISSE, RISS_FELD } from './risse.ts';
import { Wuchs, bodenFlaeche, lageAn, saeulenFlaeche, weinHier, type Gewachsenes, type wandFlaeche } from './ranken.ts';
import { DING, ding, type Ding } from './dinge.ts';
import type { WandBild } from './waende.ts';

/** Orte, die man wiedererkennen muss: Mitte, Umkreis, was dort höchstens stehen darf (0…1) */
const SCHUTZ: [number, number, number, number][] = [[-759, -145, 30, 0.12], [-135, 490, 70, 0.1], [-700, 860, 80, 0.12]];
export const geschuetzt = (x: number, y: number) => { let k = 1; for (const [a, b, r, w] of SCHUTZ) { const d = Math.hypot(x - a, y - b) / r; if (d < 1.3) k = Math.min(k, d < 1 ? w : w + ((d - 1) / 0.3) * (1 - w)); } return k; };

const HART = (k: number) => k === 1 || k === 2 || k === 3 || k === 5 || k === 7 || k === 11 || k === 12 || k === 13 || k === 14;
const LIEGT = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2), OBEN = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), n3 = new THREE.Vector3();

/** ein Bild flach auf den Boden legen, der Neigung nach */
export function aufBoden(p: Packer, H: UmweltKontext['hoehe'], x: number, y: number, gr: number, dreh: number, feld: number, weit: number, hell = 1, breite = 1, hoehe = 1, a = 0.022) {
  const e = gr * 0.35, hx = (H(x + e, y) - H(x - e, y)) / (2 * e), hy = (H(x, y + e) - H(x, y - e)) / (2 * e); if (Math.abs(hx) + Math.abs(hy) > 0.45) return; // Stufen, Mauern
  q.setFromUnitVectors(OBEN, n3.set(-hx, 1, hy).normalize()).multiply(LIEGT); const l = lageAn(q, dreh, 0, 0); p.dazu(x, (H(x + e, y) + H(x - e, y) + H(x, y + e) + H(x, y - e)) / 4 + a, -y, gr, l, hell, hell, hell, weit, feld, 0, breite, hoehe);
}
/** ein Bodenfeld (Ecke x0, y0, Kante g): Generator, damit die Arbeit über Bilder verteilt läuft */
export function* bodenFeld(k: UmweltKontext, x0: number, y0: number, g: number): Generator<void, { gewachsen: Gewachsenes[]; dinge: Ding[] }> {
  const flach = new Packer(), laub = new Packer(), H = k.hoehe, aus: Gewachsenes[] = [], dinge: Ding[] = [];
  const b = (x: number, y: number) => befall(x, y) * geschuetzt(x, y);
  const legen = (x: number, y: number, gr: number, dreh: number, feld: number, weit: number, hell = 1, breite = 1, hoehe = 1, a = 0.022) => aufBoden(flach, H, x, y, gr, dreh, feld, weit, hell, breite, hoehe, a);
  /** Büschel aus zwei gekreuzten Karten, leicht nach hinten gelehnt */
  const kraut = (x: number, y: number, gr: number, feld: number, z: number, weit = 46) => {
    const t = 0.86 + z * 0.26, w = z * 6.28, h = H(x, y); for (let i = 0; i < 2; i++) { q2.setFromAxisAngle(OBEN, w + i * 1.57); laub.dazu(x, h + gr * 0.47, -y, gr, lageAn(q2, 0, -0.16, 0), t * 1.02, t, t * 0.92, i ? weit * 0.45 : weit, feld, 0.16); }
  };
  const M = 2.0;
  for (let j = 0; j < g / M; j++) for (let i = 0; i < g / M; i++) {
    yield;
    const zx = x0 + i * M, zy = y0 + j * M, z = h2(zx * 3 + 5, zy * 3), z2 = h2(zx * 5, zy * 5 + 9), z3 = h2(zx * 11 + 3, zy * 7), x = zx + z2 * M, y = zy + z3 * M, s = b(x, y);
    if (s < 0.03) { // auch in sauberen Straßen hier und da ein Büschel oder ein Blatt Papier
      if (z < 0.006 && HART(k.klasse(x, y)) && !k.frei(x, y)) legen(x, y, 1.6, z2 * 6.28, FLACH.muell, 30); continue; }
    const kl = k.klasse(x, y); if (kl < 0 || k.frei(x, y)) continue;
    const herd = s > 0.5, hart = HART(kl);
    if (hart) {
      // Risse; auf Gehwegplatten folgen sie den Fugen
      if (z < s * 0.28) {
        const platte = kl === 2 && z3 < 0.6 && [[1, 1], [1, -1], [-1, 1], [-1, -1]].every(([a, c]) => k.klasse(x + a * 1.2, y + c * 1.2) === 2), nr = platte ? 3 : Math.floor(z2 * 3), rx = platte ? Math.round(x / 0.4) * 0.4 : x, ry = platte ? Math.round(y / 0.4) * 0.4 : y, dreh = platte ? Math.floor(z3 * 4) * (Math.PI / 2) : z3 * 6.28;
        legen(rx, ry, RISS_FELD, dreh, FLACH.riss0 + nr, 62);
        const co = Math.cos(dreh), si = Math.sin(dreh); let m = 0;
        for (const l of RISSE[nr]) for (let e = 0; e < l.p.length - 1; e++) {
          const [ax, ay] = l.p[e], [bx, by] = l.p[e + 1], lg = Math.hypot(bx - ax, by - ay) * RISS_FELD, tl = Math.max(1, Math.round(lg / 0.22));
          for (let t = 0; t < tl; t++) { const zz = h2(rx * 97 + m * 13, ry * 89 + m * 7); m++; if (zz > 0.1 + s * 0.36) continue; const f = (t + 0.5) / tl, lx = (ax + (bx - ax) * f) * RISS_FELD, ly = (ay + (by - ay) * f) * RISS_FELD, px = rx + lx * co - ly * si, py = ry + lx * si + ly * co, a = h2(px * 41, py * 43);
            if (!HART(k.klasse(px, py))) continue; const feld = a < 0.7 ? LAUB.gras : a < 0.76 ? LAUB.trocken : a < 0.84 ? LAUB.loewenzahn : a < 0.92 ? LAUB.klee : LAUB.ampfer; kraut(px, py, (feld === LAUB.klee ? 0.16 : 0.14 + 0.24 * h2(px * 17, py * 19)) * (0.7 + s * 0.6), feld, h2(px * 23, py * 29), 16 + 60 * zz); }
        }
      }
      if (z2 < s * 0.3) legen(x + 0.5, y - 0.3, 1.6 + z * 2, z * 6.28, z3 < 0.55 ? FLACH.moos : FLACH.kraut, 55);
      if (z3 < s * 0.16) legen(x - 0.4, y + 0.6, 1.8 + z * 1.4, z2 * 6.28, z < 0.6 ? FLACH.muell : FLACH.schotter, 40);
      if (herd && z > 0.955) legen(x, y, 1.6 + z2 * 1.6, z3 * 6.28, z2 < 0.6 ? FLACH.fleck : FLACH.brand, 80);
      if (herd && z > 0.93 && z < 0.94) legen(x, y, 3.4, z3 * 6.28, FLACH.schleif, 50, 1, 1, 0.25);
      if (kl === 1 && z > 0.9 && z < 0.9 + s * 0.02) legen(x, y, 7, z3 * 6.28, FLACH.reifen, 60, 1, 1, 0.25);
      // am Bordstein und an Kanten: Laub- und Staubwehen, Gras in der Rinne
      let kx = 0, ky = 0; for (let w = 0; w < 8; w++) { const cx = Math.cos(w * 0.785), cy = Math.sin(w * 0.785), o = k.klasse(x + cx * 1.1, y + cy * 1.1); if (o !== kl && (kl === 1 || o === 0 || o === 4 || o === 10)) { kx += cx; ky += cy; } }
      const kante = Math.hypot(kx, ky); if (kante > 1.2 && z3 < 0.25 + s * 0.65) {
        kx /= kante; ky /= kante; let d = 0.1; while (d < 1.6 && k.klasse(x + kx * d, y + ky * d) === kl) d += 0.1; const rx = x + kx * (d - 0.42), ry = y + ky * (d - 0.42), w = Math.atan2(ky, kx) - Math.PI / 2;
        legen(rx, ry, 3 + z2, w, z < 0.4 ? FLACH.weheA : z < 0.62 ? FLACH.weheB : FLACH.staub, 60, 1, 1, 0.25, 0.028);
        for (let e = 0; e < 5 * s; e++) { const zz = h2(x * 61 + e, y * 67 - e), t = (e / 5 - 0.5) * 2 + zz * 0.3, px = x + kx * (d - 0.08) - ky * t, py = y + ky * (d - 0.08) + kx * t; if (HART(k.klasse(px, py))) kraut(px, py, 0.2 + zz * 0.28, zz < 0.6 ? LAUB.gras : zz < 0.85 ? LAUB.trocken : LAUB.loewenzahn, zz); }
      }
    }
    // hohes Kraut in Nestern, auch in Wiesen
    const nest = rauschen(x + 13, y + 57, 5); if (s > 0.3 && nest > (hart ? 0.74 : 0.52) && z < 0.75) for (let e = 0; e < (hart ? 2 : 4) * s; e++) { const a = h2(x * 71 + e * 3, y * 73 + e), px = x + (a - 0.5) * 1.6, py = y + (h2(y * 79 + e, x * 83) - 0.5) * 1.6; if (k.frei(px, py) || (hart && kl === 1 && a < 0.6)) continue; kraut(px, py, hart ? 0.3 + a * 0.25 : 0.42 + (1 - a) * 0.4, a < 0.2 ? LAUB.trocken : a < 0.52 ? LAUB.ampfer : a < 0.6 ? LAUB.loewenzahn : LAUB.gras, a, 60); }
    // Ranken quer über den Boden
    if (s > 0.6 && z > 0.86 && z < 0.93 && hart) { const wu = new Wuchs(); yield* wu.pflanze(bodenFlaeche(x, y, H, (a, c) => k.frei(a, c) || k.klasse(a, c) < 0), 0, 0, z2, s * 0.7, 2.2 + z3 * 2.5, weinHier(x, y)); aus.push(yield* wu.fertig()); }
    // zurückgelassene Dinge, nur an Herden
    const zd = h2(zx * 13 + 1, zy * 17 + 4) / s; if (s > 0.45 && zd < 0.12) {
      const h = H(x, y), e = 0.6, n = new THREE.Vector3((H(x - e, y) - H(x + e, y)) / (2 * e), 1, -(H(x, y - e) - H(x, y + e)) / (2 * e)).normalize(), eben = n.y > 0.97, platz = (r: number) => [[r, 0], [-r, 0], [0, r], [0, -r]].every(([a, c]) => HART(k.klasse(x + a, y + c)) && !k.frei(x + a, y + c)), da = (art: number, gr = 1) => dinge.push(ding(art, x, h, -y, z2 * 6.28, n, gr, gr, gr));
      if (!eben) { /* auf Treppen und Böschungen nichts */ } else if (!hart) { if (zd < 0.05) da(DING.pilze, 0.9 + z * 0.8); else if (zd < 0.06) da(DING.dosen); else if (zd < 0.066) da(DING.saecke); }
      else if (zd < 0.006) { if (platz(2)) da(DING.sperre); } else if (zd < 0.012) da(DING.bakeUm); else if (zd < 0.016) da(DING.bake); else if (zd < 0.025) da(DING.kegelUm); else if (zd < 0.029) da(DING.kegel); else if (zd < 0.037) da(DING.koffer); else if (zd < 0.041) { if (platz(1.2)) da(DING.wagen); }
      else if (zd < 0.052) { if (kl !== 1 && platz(1)) da(DING.schutt, 0.8 + z * 0.5); } else if (zd < 0.06) { if (kl !== 1) da(DING.saecke, 0.9 + z * 0.3); } else if (zd < 0.075) da(DING.dosen); else if (zd < 0.085) { if (kl !== 1) da(DING.pilze); }
      else if (kl === 2 && platz(0.9)) dinge.push(ding(DING.platten, Math.round(x / 0.4) * 0.4, h, -Math.round(y / 0.4) * 0.4, z < 0.5 ? 0 : Math.PI / 2, n));
    }
  }
  // Efeu an Laternen und Baumstämmen
  for (const [x, y, r, hoch, dick] of [...laternen(k, x0, y0, g), ...staemme(k, x0, y0, g)]) {
    const s = b(x, y), z = h2(x * 7, y * 7); yield; if (s < 0.3 || z > s * 0.85) continue; const f = saeulenFlaeche(x, y, H(x, y), r, hoch, dick), wu = new Wuchs();
    for (let i = 0; i < 3; i++) yield* wu.pflanze(f, (i / 3) * 6.28 * r, 0, h2(x * 9 + i, y * 9) * 0.98, s * 0.55, hoch * (0.45 + 0.75 * s * h2(x * 3 + i, y * 3)), false); aus.push(yield* wu.fertig());
  }
  aus.push({ laub: yield* laub.fertig(8), blatt: [], flach: yield* flach.fertig(12), strang: [] }); return { gewachsen: aus, dinge };
}
const nah = new Set<number>();
type Saeule = [x: number, y: number, r: number, hoch: number, dick?: (v: number) => number];
/** Laternen stehen in den Grundrissen als kleine Ringe von genau 4,8 m Höhe */
function laternen(k: UmweltKontext, x0: number, y0: number, g: number): Saeule[] {
  const w = k.welt, m = new Map<number, [number, number, number]>(); for (const e of w.kantenIm(x0, y0, x0 + g, y0 + g, nah)) { const q = w.kanteGeb[e]; if (q < w.gebaeude || Math.abs(w.oben[e] - w.boden[e] - 4.8) > 0.06) continue; const a = w.kanten, dx = a[e * 4 + 2] - a[e * 4], dy = a[e * 4 + 3] - a[e * 4 + 1]; if (Math.hypot(dx, dy) > 0.65) continue; const s = m.get(q) ?? [0, 0, 0]; s[0] += a[e * 4] + dx / 2; s[1] += a[e * 4 + 1] + dy / 2; s[2]++; m.set(q, s); }
  return [...m.values()].filter((s) => s[2] > 2).map(([x, y, n]): Saeule => [x / n, y / n, 0.07, 4.3]).filter(([x, y]) => x >= x0 && x < x0 + g && y >= y0 && y < y0 + g);
}
const baumfeld = new WeakMap<object, Map<string, number[][]>>();
function staemme(k: UmweltKontext, x0: number, y0: number, g: number): Saeule[] {
  let m = baumfeld.get(k); if (!m) { m = new Map(); for (const t of k.baeume) { const n = `${Math.floor(t[0] / g)},${Math.floor(t[1] / g)}`, l = m.get(n); if (l) l.push(t); else m.set(n, [t]); } baumfeld.set(k, m); }
  return (m.get(`${Math.round(x0 / g)},${Math.round(y0 / g)}`) ?? []).map((t) => {
    // Größe wie in baeume.ts, Dicke wie stammForm in rinde.ts (Wurzelanlauf bis 0,95 m), sonst verschwinden die Ranken unten im Stamm
    const s = Math.sin(t[0] * 12.9898 + t[1] * 78.233) * 43758.5453, z = Math.abs(s - Math.trunc(s)), gr = t[3] ? t[2] ?? 1 : (0.75 + z * 0.55) * (t[2] ?? 1), hg = gr * (0.9 + z * 0.2);
    const dick = (v: number) => { const h = Math.max(0, (v + 0.1) / hg), f = Math.max(0, 1 - h / 0.95); return gr * (0.27 - 0.1 * Math.min(1, h / 5.2)) * (1 + f * f * 0.85); };
    return [t[0], t[1], 0.24 * gr, Math.min(3.4, 4.2 * hg), dick];
  });
}

/** Zeichen von Menschen an einer Wand: Sprühschrift zwischen den Öffnungen, Ruß über Fenstern */
export function* wandZeichen(b: WandBild, f: ReturnType<typeof wandFlaeche>, hoehe: (x: number, y: number) => number, u0: number, u1: number): Generator<void, Pack[]> {
  const w = b.w, p = new Packer(), an = (u: number, v: number, gr: number, feld: number, br: number, ho: number, hell = 1) => { const s = f.punkt(u, v, 0.03); p.dazu(s[0], s[1], s[2], gr, lageAn(f.basis, 0, 0, 0), hell, hell, hell, 95, feld, 0, br, ho); };
  for (const l of [...b.loecher]) { const u = (l.u0 + l.u1) / 2; if (l.tuer || l.zeichen || l.v0 > 9 || u < u0 || u >= u1) continue; const x = w.x0 + w.ux * u, y = w.y0 + w.uy * u, s = befall(x, y) * geschuetzt(x, y), z = h2(x * 13 + l.v0 * 7, y * 13); if (z < (s - 0.45) * 0.22 && l.v1 + 1.9 < w.hoch) an(u, l.v1 + 0.86, 2.1, FLACH.russ, Math.min(1.4, (l.u1 - l.u0) / 1.1), 1); }
  let letzt = -9;
  for (let u = Math.max(1.4, u0); u < Math.min(u1, w.L - 1.4); u += 0.6) {
    if (u - letzt < 9) continue; const x = w.x0 + w.ux * u, y = w.y0 + w.uy * u, s = befall(x, y) * geschuetzt(x, y), z = h2(x * 5 + 3, y * 5 + 1); if (z > s * 0.3) continue;
    const fuss = hoehe(x + w.nx * 0.4, y + w.ny * 0.4) - w.z0; if (Math.abs(fuss) > 1.5) continue; const a = h2(x * 19, y * 23), kreuz = a < 0.35, hb = kreuz ? 0.62 : 1.15, v = fuss + 1.55;
    if (v + 0.7 > w.hoch || [-1, -0.5, 0, 0.5, 1].some((e) => [-0.45, 0, 0.45].some((t) => f.sperre(u + e * hb, v + t) > 0))) continue;
    if (kreuz) an(u, v, 1.25, a < 0.18 ? FLACH.kreuz : a < 0.27 ? FLACH.striche : FLACH.kreis, 1, 1); else an(u, v, 2.3, FLACH.schrift + Math.floor(((a - 0.35) / 0.65) * 7.99), 1, 0.5); letzt = u;
    b.loecher.push({ u0: u - hb - 0.15, u1: u + hb + 0.15, v0: v - (kreuz ? 0.75 : 0.65), v1: v + (kreuz ? 0.75 : 0.65), tuer: false, zeichen: true });
  }
  return yield* p.fertig(1000);
}

/** Bretter vor Fenstern, Planen, Grablichter an der Wand */
export function wandDinge(b: WandBild, f: ReturnType<typeof wandFlaeche>, hoehe: (x: number, y: number) => number, u0: number, u1: number): Ding[] {
  const w = b.w, aus: Ding[] = [], dreh = Math.atan2(w.nx, -w.ny);
  for (const l of b.loecher) {
    const um = (l.u0 + l.u1) / 2, breit = l.u1 - l.u0, ho = l.v1 - l.v0, vm = (l.v0 + l.v1) / 2; if (l.tuer || l.zeichen || um < u0 || um >= u1 || breit < 0.6 || ho > 3.6 || l.v0 > 10) continue;
    const x = w.x0 + w.ux * um, y = w.y0 + w.uy * um, s = befall(x, y) * geschuetzt(x, y), z = h2(x * 17 + l.v0 * 5, y * 17 + 3), unten = l.v0 < 2.4; if (s < 0.4 || f.sperre(um, vm) === 2) continue;
    // breite Schaufenster in Feldern vernageln, hier und da fehlt eines
    const n = Math.max(1, Math.round(breit / 1.7)), br = breit / n;
    if (z < s * (unten ? 0.42 : 0.05)) for (let i = 0; i < n; i++) { const zi = (z * 97 + i * 0.37) % 1; if (n > 1 && zi > 0.72) continue; const p = f.punkt(l.u0 + br * (i + 0.5), vm, 0.05); aus.push(ding(zi < 0.42 ? DING.bretter : DING.bretter2, p[0], p[1], p[2], dreh, undefined, br, ho, 1)); }
    else if (z > 1 - s * 0.05 && breit < 2.6) { const p = f.punkt(um, vm, 0.05); aus.push(ding((z * 89) % 1 < 0.5 ? DING.plane : DING.planeBlau, p[0], p[1], p[2], dreh, undefined, breit + 0.25, ho + 0.3, 1)); }
  }
  for (let u = Math.max(1, u0); u < Math.min(u1, w.L - 1); u += 1.5) { const x = w.x0 + w.ux * u, y = w.y0 + w.uy * u, s = befall(x, y) * geschuetzt(x, y); if (s < 0.4 || h2(x * 29, y * 31) > s * 0.03) continue; const fx = x + w.nx * 0.45, fy = y + w.ny * 0.45, h = hoehe(fx, fy); if (Math.abs(h - w.z0) < 1.5) aus.push(ding(DING.lichter, fx, h, -fy, dreh)); }
  return aus;
}
