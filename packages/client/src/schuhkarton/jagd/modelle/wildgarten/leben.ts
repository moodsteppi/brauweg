/**
 * Wer im Wildgarten wohnt: eine Entenfamilie auf dem Fluss, Fische darunter, Vögel auf der Hecke, ein Frosch auf dem Stein und eine Schnecke auf dem Steg.
 *
 * Die Enten schwimmen gegen die Strömung und lassen sich wieder zurücktreiben. Zwischendurch taucht eine ab, bis nur noch der Bürzel zu sehen ist, oder putzt sich; die Küken
 * kommen in einer Reihe hinterher. Wer ihnen zu nahe kommt, vor dem weichen sie aus, schlagen mit den Flügeln und schnattern (`schnattert`: Wer mag, hört es).
 */
import { Matrix4, type Bone } from 'three';

import type { Punkt, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';
import { FLUSS, STEG, WILDGARTEN, WILDHECKE } from '@brauweg/schuhkarton-kern/jagd/wildgarten';

import { FARBE, lage, type Anstrich, type Bastler, type P2, type Saeule } from '../../../modelle/stil-haus';
import { kreis, type Zufall } from '../formen';
import { klemme, senke, SPIEGEL, uferabstand, weich, WIESE } from './fluss';
import { pegelBei } from './wasser';

const R = Math.PI / 2;
/** Der Lauf der Enten: ein Stück im rechten Arm, weit weg von Steinen und Damm. `x` ist der Weg in Metern. */
interface Bahn { p: readonly Punkt[]; l: readonly number[]; lang: number }
const bahn = (p: readonly Punkt[]): Bahn => { const l = [0]; for (let i = 1; i < p.length; i++) l.push(l[i - 1]! + Math.hypot(p[i]!.x - p[i - 1]!.x, p[i]!.z - p[i - 1]!.z)); return { p, l, lang: l.at(-1)! }; };
function auf({ p, l }: Bahn, weg: number): { x: number; z: number; rx: number; rz: number } {
  const i = Math.max(1, l.findIndex((e) => e >= weg)), k = i < 1 ? p.length - 1 : i, a = p[k - 1]!, b = p[k]!, n = l[k]! - l[k - 1]!, u = klemme((weg - l[k - 1]!) / n);
  return { x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u, rx: (b.x - a.x) / n, rz: (b.z - a.z) / n };
}
/** Rund gemacht, sonst knickten sie an jeder Ecke. */
const rund = (p: readonly Punkt[]): Punkt[] => p.flatMap((b, i) => { const a = p[i - 1], c = p[i + 1]; if (!a || !c) return [b]; return [0.25, 0.5, 0.75].map((t) => ({ x: (1 - t) ** 2 * (a.x + b.x) / 2 + 2 * t * (1 - t) * b.x + t * t * (b.x + c.x) / 2, z: (1 - t) ** 2 * (a.z + b.z) / 2 + 2 * t * (1 - t) * b.z + t * t * (b.z + c.z) / 2 })); });
const ENTENBAHN = bahn(rund(FLUSS.rechts.slice(2, 6))), LINKS = bahn(rund([...FLUSS.zulauf.slice(1), ...FLUSS.links.slice(1, 4)])), RECHTS = bahn(rund([...FLUSS.zulauf.slice(3), ...FLUSS.rechts.slice(1, 6)]));
/** Näher (m) lassen sie niemanden heran. */
const SCHEU = 2.6;

interface Ente { rumpf: Bone; kopf: Bone; fluegel: readonly [Bone, Bone]; g: number; kueken: boolean; phase: number; /** Wohin sie wollte, wo sie ist und wie schnell. */ weg: number; quer: number; x: number; z: number; dreh: number; flattert: number }
interface Fisch { bone: Bone; b: Bahn; ab: number; tempo: number; quer: number; tief: number; g: number }
interface Vogel { rumpf: Bone; ort: Punkt3; dreh: number; phase: number }

export class Gartenleben {
  private readonly enten: Ente[] = [];
  private readonly fische: Fisch[] = [];
  private readonly voegel: Vogel[] = [];
  private readonly frosch: Bone;
  private readonly schnecke: Bone;
  private uhr = 0;
  /** Seit dem letzten Mal hat eine geschnattert; der Ort dazu. Wer es liest, setzt es zurück. */
  schnattert: Punkt3 | null = null;
  private stumm = 0;

  constructor(k: Bastler, z: Zufall, fein: boolean, private readonly sanft: boolean) {
    const ente = (i: number, art: 'erpel' | 'ente' | 'kueken', weg: number, quer: number): void => {
      const n = `wild-ente-${i}`, rumpf = k.gelenk(n), kopf = k.gelenk(`${n}-kopf`), fl = ([1, -1] as const).map((s) => { const b = k.gelenk(`${n}-fl${s}`); k.an(b, () => fluegel(k, s, art)); return b; }) as [Bone, Bone];
      k.an(rumpf, () => entenrumpf(k, art, fein)); k.an(kopf, () => entenkopf(k, art, fein));
      const o = auf(ENTENBAHN, weg);
      this.enten.push({ rumpf, kopf, fluegel: fl, g: art === 'kueken' ? 0.42 : 0.92, kueken: art === 'kueken', phase: z() * 40, weg, quer, x: o.x, z: o.z, dreh: 0, flattert: 0 });
    };
    ente(0, 'ente', 9, 0.1); for (let i = 1; i <= 4; i++) ente(i, 'kueken', 9 + i * 0.62, 0.1);
    ente(5, 'erpel', 5.5, -0.5);
    for (let i = 0; i < (fein ? 16 : 9); i++) {
      const bone = k.gelenk(`wild-fisch-${i}`), farbe = ['#e8843b', '#c9d4cf', '#e8a93a', '#7fa3a8'][i % 4]!, g = 0.2 + z() * 0.16;
      k.an(bone, () => fisch(k, farbe));
      this.fische.push({ bone, b: i % 2 ? RECHTS : LINKS, ab: z() * 30, tempo: 0.35 + z() * 0.4, quer: (z() - 0.5) * 1.3, tief: 0.12 + z() * 0.12, g });
    }
    const oben = WILDHECKE.hoch + 0.32, W = WILDGARTEN;
    for (const [i, [x, y, zz, dreh, farbe]] of ([[W.x0 - 0.6, oben, 63.5, 1.4, '#5f97a8'], [W.x0 - 0.6, oben - 0.1, 64.6, 1.9, '#5f97a8'], [21, oben - 0.05, W.z1 + 0.6, 3.1, '#c2604f'], [W.x1 + 0.6, oben, 72.4, -1.5, '#dba63c'], [-3.4, oben, W.z1 + 0.6, 2.8, '#dba63c']] as const).entries()) {
      const rumpf = k.gelenk(`wild-vogel-${i}`);
      k.an(rumpf, () => singvogel(k, farbe));
      this.voegel.push({ rumpf, ort: { x, y, z: zz }, dreh, phase: i * 1.7 });
    }
    this.frosch = k.gelenk('wild-frosch'); k.an(this.frosch, () => frosch(k, fein));
    this.schnecke = k.gelenk('wild-schnecke'); k.an(this.schnecke, () => schnecke(k, fein));
    this.stelle();
  }
  /** Wer auf der Hecke sitzt. Für das Alien ist sie niedrig, dort schwebten sie. */
  get hoch(): readonly Bone[] { return this.voegel.map((v) => v.rumpf); }
  /** Alles Bewegliche bleibt in einer Säule; was nicht im Bild ist, kostet nichts. */
  *bereiche(): Generator<readonly [Bone, Saeule]> {
    const fluss: Saeule = { x: 12.5, z: 75.5, weit: 9, oben: 2 };
    for (const e of this.enten) for (const b of [e.rumpf, e.kopf, ...e.fluegel]) yield [b, fluss];
    for (const f of this.fische) yield [f.bone, f.b === LINKS ? { x: -8.5, z: 66, weit: 16, oben: 0.5 } : { x: 5, z: 72, weit: 15, oben: 0.5 }];
    for (const v of this.voegel) yield [v.rumpf, { x: v.ort.x, z: v.ort.z, weit: 1, oben: v.ort.y + 1 }];
    yield [this.frosch, { x: -5.5, z: 72, weit: 1.2, oben: 1.2 }]; yield [this.schnecke, { x: STEG.x, z: STEG.z, weit: 1.4, oben: 1 }];
  }

  schritt(dt: number, fuesse: readonly (Punkt3 & { tempo: number })[], damm: number): void {
    this.uhr += dt; this.stumm -= dt;
    const t = this.uhr, [mutter] = this.enten as [Ente];
    for (const [i, e] of this.enten.entries()) {
      const nah = fuesse.reduce<{ d: number; x: number; z: number } | null>((b, f) => { const d = Math.hypot(f.x - e.x, f.z - e.z); return f.y < 1.5 && d < SCHEU && (!b || d < b.d) ? { d, x: f.x, z: f.z } : b; }, null);
      let ziel: { x: number; z: number; rx: number; rz: number };
      if (e.kueken) {
        // In einer Reihe hinter der Mutter, jedes ein wenig neben der Spur.
        const vorn = this.enten[i - 1]!, l = i === 1 ? 0.95 : 0.5;
        ziel = { x: vorn.x - Math.sin(vorn.dreh) * l + Math.sin(t * 1.3 + i * 2) * 0.09, z: vorn.z - Math.cos(vorn.dreh) * l + Math.cos(t * 1.1 + i) * 0.09, rx: 0, rz: 0 };
      } else {
        // Ein Stück hinauf, dann treiben lassen. Kommt jemand, geht es von ihm weg.
        const hin = 0.5 + 0.5 * Math.sin(t * (i ? 0.085 : 0.07) + (i ? 2.4 : 0));
        e.weg += ((1.5 + hin * (ENTENBAHN.lang - 4)) - e.weg) * Math.min(1, dt * 0.35);
        if (nah) { const o = auf(ENTENBAHN, e.weg), s = Math.sign((e.x - nah.x) * o.rx + (e.z - nah.z) * o.rz) || 1; e.weg = klemme(e.weg + s * dt * 3.2, 0.5, ENTENBAHN.lang - 0.5); }
        ziel = auf(ENTENBAHN, e.weg); const q = e.quer + 0.35 * Math.sin(t * 0.23 + e.phase); ziel = { ...ziel, x: ziel.x + ziel.rz * q, z: ziel.z - ziel.rx * q };
      }
      if (nah && !e.kueken) { e.flattert = Math.min(1, e.flattert + dt * 5); if (this.stumm <= 0) { this.schnattert = { x: e.x, y: SPIEGEL, z: e.z }; this.stumm = 1.6; } } else e.flattert = Math.max(0, e.flattert - dt * 0.9);
      const dx = ziel.x - e.x, dz = ziel.z - e.z, weit = Math.hypot(dx, dz), tempo = Math.min(weit * (e.kueken ? 2.4 : 1.6), e.flattert > 0 || (e.kueken && mutter.flattert > 0) ? 3.4 : 1.1), schub = weit > 0.001 ? (tempo * dt) / weit : 0;
      e.x += dx * Math.min(1, schub); e.z += dz * Math.min(1, schub);
      // Aus dem Wasser kommen sie nicht.
      const u = uferabstand(e.x, e.z); if (u > -0.35) { const e2 = 0.1, gx = uferabstand(e.x + e2, e.z) - u, gz = uferabstand(e.x, e.z + e2) - u, l = Math.hypot(gx, gz) || 1; e.x -= (gx / l) * (u + 0.35); e.z -= (gz / l) * (u + 0.35); }
      // Langsam schauen sie gegen die Strömung.
      const wohin = tempo > 0.25 ? Math.atan2(dx, dz) : e.kueken ? this.enten[i - 1]!.dreh : Math.atan2(-ziel.rx, -ziel.rz), rest = Math.atan2(Math.sin(wohin - e.dreh), Math.cos(wohin - e.dreh));
      e.dreh += klemme(rest, -1, 1) * Math.min(1, dt * (tempo > 1 ? 6 : 2));
    }
    this.stelle(damm);
  }

  private stelle(damm = 0): void {
    const t = this.sanft ? this.uhr * 0.4 : this.uhr, m = new Matrix4(), g = new Matrix4();
    for (const [i, e] of this.enten.entries()) {
      // Alle halbe Minute etwas anderes: abtauchen, putzen, schütteln. Wer flattert, lässt das.
      const s = (t * 0.9 + e.phase) % 26, ruhig = 1 - e.flattert, taucht = ruhig * (e.kueken ? 0.55 : 1) * weich(3, 3.7, s) * weich(7.2, 6.5, s), putzt = ruhig * weich(12, 12.6, s) * weich(17, 16.4, s), schuettelt = ruhig * weich(19, 19.2, s) * weich(20.4, 20, s);
      const y = pegelBei(e.x, e.z, damm) + 0.02 * Math.sin(t * 2.1 + i) - taucht * 0.05 * e.g, nick = taucht * 1.32 + 0.05 * Math.sin(t * 1.9 + i * 2), roll = 0.05 * Math.sin(t * 1.7 + i) + schuettelt * 0.16 * Math.sin(t * 34);
      e.rumpf.matrix.copy(lage(e.x, y, e.z, e.dreh, nick, roll)).multiply(g.makeScale(e.g, e.g, e.g));
      e.kopf.matrix.copy(e.rumpf.matrix).multiply(lage(0, 0.34, 0.4, putzt * (2.3 + 0.25 * Math.sin(t * 9)) + ruhig * (1 - putzt) * 0.5 * Math.sin(t * 0.7 + i * 1.3), putzt * (0.75 + 0.18 * Math.sin(t * 13)) + taucht * 0.55 - 0.1 * e.flattert * Math.sin(t * 18), 0));
      for (const [j, f] of e.fluegel.entries()) { const seite = j ? -1 : 1, schlag = e.flattert * (0.75 + 0.7 * Math.sin(t * 26 + j * 0.2)) + schuettelt * 0.3 * Math.abs(Math.sin(t * 30)); f.matrix.copy(e.rumpf.matrix).multiply(lage(seite * 0.3, 0.24, 0.06, 0, 0, seite * schlag)); }
    }
    for (const [i, f] of this.fische.entries()) {
      // Sie stehen eine Weile gegen den Strom, dann schießen sie ein Stück davon.
      const ruck = Math.floor(t * 0.16 + f.ab), u = weich(0.7, 0.92, (t * 0.16 + f.ab) % 1), stelle = (n: number): number => ((Math.sin(n * 12.9898 + i * 78.2) * 43758.5) % 1 + 1) % 1, weg = 1 + (stelle(ruck) + (stelle(ruck + 1) - stelle(ruck)) * u) * (f.b.lang - 2), o = auf(f.b, weg), hin = stelle(ruck + 1) > stelle(ruck) ? 1 : -1, eilt = u > 0.02 && u < 0.98;
      const q = f.quer + 0.12 * Math.sin(t * 0.8 + i), x = o.x + o.rz * q, zz = o.z - o.rx * q, grund = WIESE - senke(uferabstand(x, zz)), wackelt = Math.sin(t * (eilt ? 19 : 6) + i) * (eilt ? 0.34 : 0.16);
      f.bone.matrix.copy(lage(x, Math.min(SPIEGEL - 0.07, grund + f.tief), zz, Math.atan2(o.rx * (eilt ? hin : -1), o.rz * (eilt ? hin : -1)) + wackelt)).multiply(m.makeScale(f.g, f.g, f.g));
    }
    for (const v of this.voegel) {
      const n = Math.floor(t * 0.8 + v.phase * 3), hopst = Math.max(0, Math.sin((t * 0.8 + v.phase * 3 - n) * Math.PI * 4)) * ((n * 7) % 4 === 0 ? 0.2 : 0), pickt = (n * 5) % 7 === 0 ? 0.7 * Math.abs(Math.sin(t * 9)) : 0;
      v.rumpf.matrix.copy(lage(v.ort.x, v.ort.y + 0.2 + hopst, v.ort.z, v.dreh + ((n * 13) % 7) * 0.24 - 0.7, pickt)).multiply(m.makeScale(0.85, 0.85, 0.85));
    }
    const atmet = 1 + 0.05 * Math.sin(t * 5), satz = (t % 11) / 11, springt = satz > 0.9 ? Math.sin(((satz - 0.9) / 0.1) * Math.PI) : 0;
    this.frosch.matrix.copy(lage(-5.45, 0.02 + springt * 0.55, 71.6, 2.2 + Math.floor(t / 11) * 1.9)).multiply(m.makeScale(1, atmet * (1 + springt * 0.2), 1));
    this.schnecke.matrix.copy(lage(STEG.x - 0.62 + 1.2 * (0.5 + 0.5 * Math.sin(t * 0.05)), STEG.y + 0.01, STEG.z + 0.5, Math.cos(t * 0.05) > 0 ? R : -R)).multiply(m.makeScale(0.8, 0.8, 0.8 * (1 + 0.07 * Math.sin(t * 1.6))));
  }
}

// ---------------------------------------------------------------- Wie sie aussehen. Alle schauen nach +z.

const KLEID = { erpel: { rumpf: '#b9b4a6', kopf: '#2f7d5b', brust: '#8a5038', fluegel: '#8d8878', spiegel: '#4a6fc0' }, ente: { rumpf: '#b98e62', kopf: '#a67a50', brust: '#c79a6c', fluegel: '#8e6844', spiegel: '#5a7fd0' }, kueken: { rumpf: '#f6cf4d', kopf: '#f9da66', brust: '#f6cf4d', fluegel: '#e3b437', spiegel: '#e3b437' } } as const;
type Entenart = keyof typeof KLEID;
const auge = (k: Bastler, x: number, y: number, z: number, r: number): void => { for (const s of [-1, 1]) k.bei(lage(s * x, y, z, s * 1.15), () => { k.blatt(kreis(r * 1.5, 9), { farbe: '#fffdf4', linie: 0.8 }, [], 0.008); k.blatt(kreis(r, 8), { farbe: '#1f1b26' }, [], 0.016); k.blatt(kreis(r * 0.36, 5).map(([a, b]): P2 => [a + r * 0.3, b + r * 0.35]), { farbe: '#ffffff' }, [], 0.022); }); };
function entenrumpf(k: Bastler, art: Entenart, fein: boolean): void {
  const c = KLEID[art], n = fein ? 10 : 7, ring = (z: number, b: number, u: number, o: number): [number, number, number][] => Array.from({ length: n }, (_, j) => { const w = -(j / n) * 2 * Math.PI, s = Math.sin(w); return [Math.cos(w) * b, s > 0 ? s * o : s * -u, z]; });
  k.haut([ring(-0.78, 0.02, -0.02, 0.36), ring(-0.62, 0.13, -0.05, 0.34), ring(-0.36, 0.3, -0.14, 0.3), ring(0.02, 0.38, -0.19, 0.32), ring(0.34, 0.31, -0.18, 0.33), ring(0.56, 0.14, -0.08, 0.26), ring(0.62, 0.01, 0.02, 0.12)].reverse(), { farbe: c.rumpf, muster: 'stift', linie: 1.4 }, 0.2);
  k.bei(lage(0, 0.09, 0.4), () => k.kugel(0.26, n, { farbe: c.brust, muster: 'stift', linie: 0 }, 0.22));
  // Der Bürzel steht hoch, beim Erpel mit einer Locke.
  k.bei(lage(0, 0.27, -0.66, Math.PI, -0.75), () => { for (const u of [false, true]) k.blatt([[-0.13, 0], [0.13, 0], [0.08, 0.24], [0, 0.3], [-0.08, 0.24]], { farbe: art === 'erpel' ? '#3a3a44' : c.rumpf, muster: 'stift', linie: u ? 0 : 1.1 }, [], u ? -0.01 : 0, u); });
  if (art === 'erpel') k.schlauch([[0, 0.34, -0.6], [0, 0.48, -0.68], [0, 0.52, -0.56]], 0.03, 5, { farbe: '#3a3a44', linie: 1 });
}
function entenkopf(k: Bastler, art: Entenart, fein: boolean): void {
  const c = KLEID[art], n = fein ? 10 : 7, kopf: Anstrich = { farbe: c.kopf, muster: 'stift', linie: 1.3 }, gross = art === 'kueken' ? 1.35 : 1;
  k.schlauch([[0, -0.2, -0.1], [0, 0.02, -0.02], [0, 0.2, 0.05]], (t) => 0.17 - 0.05 * t, n, kopf);
  if (art === 'erpel') k.bei(lage(0, 0.03, -0.015, 0, 0.12), () => k.drehkoerper([[0.16, 0], [0.165, 0.035], [0.15, 0.07]], n, { farbe: '#fdfbf0', linie: 0.9 }));
  k.bei(lage(0, 0.31, 0.09), () => {
    k.kugel(0.2 * gross, n, kopf, 0.19 * gross);
    // Der Schnabel: breit und vorn ein wenig hochgebogen.
    k.bei(lage(0, -0.045, 0.15 * gross), () => { k.haut([[0.02, 0.12, 0.075, 0.05], [0.12, 0.1, 0.045, 0.035], [0.24, 0.115, 0.03, 0.028], [0.31, 0.02, 0.02, 0.015]].reverse().map(([z, b, o, u]) => Array.from({ length: 8 }, (_, j): [number, number, number] => { const w = -(j / 8) * 2 * Math.PI, s = Math.sin(w); return [Math.cos(w) * b!, (s > 0 ? s * o! : s * u!) + z! * 0.08, z!]; })), { farbe: art === 'ente' ? '#dc8a3c' : '#f0a531', linie: 1.2 }, 0.3); });
    auge(k, 0.155 * gross, 0.05, 0.1 * gross, 0.032 * gross);
    if (art === 'kueken') for (const s of [-1, 0, 1]) k.schlauch([[0, 0.24, -0.02], [s * 0.05, 0.34, -0.05]], 0.014, 4, { farbe: c.kopf, linie: 0.8 });
  });
}
function fluegel(k: Bastler, s: number, art: Entenart): void {
  const c = KLEID[art], um = (p: readonly P2[]): P2[] => (s > 0 ? [...p] : p.map(([x, y]): P2 => [-x, y]).reverse());
  // Er hängt an der Schulter und liegt am Rumpf an, hinten etwas ab. Gebaut wird, wie man von der Seite daraufschaut.
  k.bei(lage(s * 0.09, 0.02, 0, s * (R - 0.1), 0.24), () => { for (const u of [false, true]) {
    k.blatt(um([[-0.3, 0], [-0.24, -0.17], [0.12, -0.24], [0.48, -0.1], [0.72, 0.07], [0.3, 0.1], [-0.18, 0.09]]), { farbe: c.fluegel, muster: 'stift', linie: u ? 0 : 1.2 }, [], u ? -0.012 : 0.012, u);
    if (!u) { k.blatt(um([[0.16, -0.17], [0.4, -0.1], [0.42, -0.02], [0.16, -0.06]]), { farbe: c.spiegel, linie: 0.7 }, [], 0.024); for (const x of [-0.12, 0.02]) k.zug(um([[x, -0.12], [x + 0.08, -0.02], [x + 0.02, 0.05]]), '#4a3a30', 1.2, 0.022); }
  } });
}
function fisch(k: Bastler, farbe: string): void {
  const ring = (z: number, b: number, h: number): [number, number, number][] => Array.from({ length: 7 }, (_, j) => { const w = -(j / 7) * 2 * Math.PI; return [Math.cos(w) * b, Math.sin(w) * h, z]; });
  k.haut([ring(0.95, 0.01, 0.01), ring(0.62, 0.17, 0.2), ring(0.1, 0.25, 0.32), ring(-0.5, 0.11, 0.15), ring(-0.72, 0.05, 0.08)], { farbe, muster: 'stift', linie: 1.2 }, 0.1);
  for (const u of [false, true]) { k.bei(lage(0, 0, -0.66, -R), () => k.blatt([[0, -0.05], [0.42, -0.34], [0.3, 0], [0.42, 0.34], [0, 0.05]], { farbe, muster: 'stift', linie: u ? 0 : 1.1 }, [], u ? -0.01 : 0.01, u)); k.bei(lage(0, 0.2, 0, -R), () => k.blatt([[-0.3, 0], [0.3, 0], [0.22, 0.24], [-0.05, 0.2]], { farbe, linie: u ? 0 : 1 }, [], u ? -0.01 : 0.01, u)); }
  auge(k, 0.15, 0.06, 0.6, 0.045);
}
function singvogel(k: Bastler, farbe: string): void {
  const a: Anstrich = { farbe, muster: 'stift', linie: 1.2 };
  k.bei(lage(0, 0, 0, 0, -0.5), () => {
    k.schlauch([[0, 0, -0.42], [0, 0.03, -0.16], [0, 0.05, 0.12], [0, 0.04, 0.36]], (t) => 0.08 + 0.17 * Math.sin(Math.min(1, t * 1.2) * Math.PI), 7, a);
    k.bei(lage(0, -0.05, 0.13), () => k.kugel(0.18, 7, { farbe: FARBE.creme, linie: 0 }, 0.17));
    for (const u of [false, true]) k.bei(lage(0, 0.02, -0.4, Math.PI, -R - 0.2), () => k.blatt([[-0.07, 0], [0.07, 0], [0.11, 0.42], [0, 0.36], [-0.11, 0.42]], { ...a, linie: u ? 0 : 1 }, [], u ? -0.01 : 0, u));
    for (const s of [-1, 1]) k.bei(lage(s * 0.2, 0.04, 0, s * R), () => k.blatt([[-0.26, -0.14], [0.16, -0.08], [0.16, 0.14], [-0.1, 0.12]].map(([p, q]): P2 => [p! * s, q!])[s > 0 ? 'slice' : 'reverse'](), { farbe: '#4a4550', muster: 'stift', linie: 1 }, [], 0.02));
  });
  k.bei(lage(0, 0.34, 0.24), () => { k.kugel(0.17, 8, a); k.bei(lage(0, -0.02, 0.14, 0, R), () => k.drehkoerper([[0.05, 0], [0, 0.17]], 5, { farbe: FARBE.senf, linie: 0.9 })); auge(k, 0.115, 0.04, 0.09, 0.028); });
  for (const s of [-0.07, 0.07]) k.linie([s, -0.12, 0.02], [s, -0.3, 0.04], 2, '#b9703f');
}
function frosch(k: Bastler, fein: boolean): void {
  const n = fein ? 10 : 7, haut: Anstrich = { farbe: '#7cc04f', muster: 'stift', linie: 1.3 };
  k.bei(lage(0, 0.15, 0, 0, -0.3), () => k.kugel(0.24, n, haut, 0.16)); k.bei(lage(0, 0.13, 0.08), () => k.kugel(0.18, n, { farbe: '#e6efb0', linie: 0 }, 0.12));
  k.bei(lage(0, 0.27, 0.17), () => { k.kugel(0.17, n, haut, 0.11); k.bogen(0, 0, 0.13, '#2d4a2a', 1.6, Math.PI + 0.4, 2 * Math.PI - 0.4, 6); for (const s of [-1, 1]) k.bei(lage(s * 0.1, 0.1, 0.03), () => { k.kugel(0.065, 8, haut); k.bei(lage(s * 0.02, 0.01, 0.045, s * 0.4), () => { k.blatt(kreis(0.045, 9), { farbe: '#ffe27a', linie: 0.8 }, [], 0.012); k.blatt([[-0.03, -0.01], [0.03, -0.01], [0.03, 0.01], [-0.03, 0.01]], { farbe: '#1f1b26' }, [], 0.02); }); }); });
  for (const s of [-1, 1]) { k.schlauch([[s * 0.18, 0.14, -0.1], [s * 0.34, 0.2, 0.02], [s * 0.3, 0.03, -0.12], [s * 0.36, 0.02, 0.08]], (t) => 0.07 - 0.03 * t, 6, haut); k.schlauch([[s * 0.13, 0.14, 0.16], [s * 0.19, 0.03, 0.24]], 0.035, 5, haut); }
}
function schnecke(k: Bastler, fein: boolean): void {
  const n = fein ? 9 : 7, leib: Anstrich = { farbe: '#e8cf9a', muster: 'stift', linie: 1.2 };
  k.schlauch([[0, 0.02, -0.3], [0, 0.05, -0.1], [0, 0.06, 0.12], [0, 0.16, 0.24]], (t) => 0.035 + 0.045 * Math.sin(Math.min(1, 0.2 + t) * 2.2), n, leib);
  for (const s of [-1, 1]) { k.schlauch([[s * 0.03, 0.2, 0.25], [s * 0.07, 0.34, 0.3]], 0.012, 4, leib); k.bei(lage(s * 0.07, 0.35, 0.3), () => k.kugel(0.024, 6, { farbe: '#2d2a32', linie: 0 })); }
  k.bei(lage(-0.07, 0.2, -0.04, R), () => { k.bei(lage(0, 0, 0, 0, R), () => k.drehkoerper([[0, 0], [0.15, 0.01], [0.17, 0.07], [0.15, 0.13], [0, 0.14]], fein ? 12 : 9, { farbe: '#c9694a', muster: 'stift', linie: 1.3 }, 0.4)); for (const zz of [0.147, -0.007]) k.bei(lage(0, 0, zz, zz < 0 ? Math.PI : 0), () => k.zug(Array.from({ length: 16 }, (_, i): P2 => { const w = i * 0.75, r = 0.13 * (1 - i / 17); return [Math.cos(w) * r, Math.sin(w) * r]; }), '#7a3a2c', 2, 0.004)); });
}
