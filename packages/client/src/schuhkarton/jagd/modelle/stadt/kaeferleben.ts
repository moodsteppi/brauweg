/**
 * Was die Käfer tun: verkaufen, einkaufen, Körbe schleppen, schrauben, am Brunnen schöpfen, schwatzen, den Stein hüten; die Kinder spielen Fangen. Bleibt ein Mensch
 * stehen, schauen sie ihn an und winken. Bleibt er zu lange, tuscheln sie, dann schlagen sie Lärm (`unruhe`, stadtleben.ts im Kern).
 *
 * Nur Bild: Jedes Gerät denkt sich das selbst aus, an niemandem stößt man sich. Damit keiner durch Mauern läuft, stehen Wege und Plätze hier von Hand, und
 * stadt.test.ts hält sie gegen die Körper des Grundrisses. Alles örtlich (stadt.ts).
 */
import { AUFZUG, BAUPLAETZE, BRUNNEN, STADTKOERPER, STEINPLATZ, TERRASSE, THEKE, TORHOEHE, type Bauplatz } from '@brauweg/schuhkarton-kern/jagd/stadt';
import { TUSCHELN } from '@brauweg/schuhkarton-kern/jagd/stadtleben';

import { wuerfel } from '../../../modelle/stil-haus';
import { FARBEN, GELENKE, RASSEN, RUHE, type Haltung, type Kaeferbild, type Rasse } from './kaefer';

export type Tun = 'steht' | 'geht' | 'verkauft' | 'schraubt' | 'schoepft' | 'schwatzt' | 'huetet' | 'spielt' | 'rudert' | 'gruesst';
interface Stelle { x: number; y: number; z: number; dreh: number }
/** Ein Mensch, örtlich. */
export interface Gast { id: number; x: number; y: number; z: number; tempo: number; unruhe: number }

// ---------------------------------------------------------------- Wege

const STUFE = 0.36, SCHRITT = 0.1;
/** Die höchste Fläche, auf der man hier steht, wenn man von `y` kommt. */
export function boden(x: number, z: number, y: number): number {
  let b = 0;
  for (const f of STADTKOERPER) if (f.y <= y + STUFE && f.y > b && (f.rund ? Math.hypot(x - f.x, z - f.z) <= f.b / 2 : Math.abs(x - f.x) <= f.b / 2 && Math.abs(z - f.z) <= f.t / 2)) b = f.y;
  return b;
}
export interface Weg { rund: boolean; lang: number; punkte: readonly { x: number; y: number; z: number }[] }
/** Aus Ecken ein Weg, alle zehn Zentimeter eine Stelle. Die Höhe ergibt sich aus dem, worauf man läuft; Stufen werden dabei zu Schrägen. */
function weg(ecken: readonly (readonly [number, number])[], y: number, rund = false): Weg {
  const roh: { x: number; y: number; z: number }[] = [];
  let hoch = y;
  for (let i = 0; i + (rund ? 0 : 1) < ecken.length; i++) {
    const a = ecken[i]!, b = ecken[(i + 1) % ecken.length]!, n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / SCHRITT));
    for (let j = 0; j < n; j++) { const x = a[0] + ((b[0] - a[0]) * j) / n, z = a[1] + ((b[1] - a[1]) * j) / n; hoch = boden(x, z, hoch); roh.push({ x, y: hoch, z }); }
  }
  if (!rund) { const [x, z] = ecken[ecken.length - 1]!; roh.push({ x, y: boden(x, z, hoch), z }); }
  const bei = (i: number): number => roh[rund ? (i + roh.length) % roh.length : Math.max(0, Math.min(roh.length - 1, i))]!.y;
  return { rund, lang: (roh.length - (rund ? 0 : 1)) * SCHRITT, punkte: roh.map((p, i) => ({ ...p, y: (bei(i - 2) + bei(i - 1) + bei(i) + bei(i + 1) + bei(i + 2)) / 5 })) };
}
const kreisweg = (x: number, z: number, r: number, n = 24): [number, number][] => Array.from({ length: n }, (_, i) => { const w = (i / n) * 2 * Math.PI; return [x + Math.cos(w) * r, z + Math.sin(w) * r]; });
const P = 0.3;
export const WEGE = {
  /** Die Ladenstraße hinunter zum Markt. */
  nord: weg([[-7.8, -5.55], [6.8, -5.55], [11.8, -5.5], [13.3, -4.4], [13.3, -2.3]], P),
  /** Auf der anderen Seite des Kanals. */
  sued: weg([[-7.9, -2.95], [6.9, -2.95], [8.6, -2.5], [10.2, -1.2], [10.9, 0.4]], P),
  /** Vom Markt die Osttreppe hinauf, die Terrasse entlang und im Westen wieder hinunter. */
  terrasse: weg([[12.4, 1.9], [13.1, 3.2], [13.2, 5.2], [15.8, 6.2], [15.6, 6.85], [12, 6.8], [11.2, 6.05], [1.2, 6.05], [0.18, 5.9], [0.15, 5.15], [-3, 5.15]], P),
  /** Unter der Terrasse vorbei nach Westen. */
  gasse: weg([[10.2, 1.8], [10, 3.3], [8, 3.75], [1.6, 3.8], [1.3, 4.35], [-1.4, 4.35], [-4.6, 4.4], [-5.2, 5.2], [-5, 7.7]], P),
  galerie: weg([[-7.9, 2.15], [-3, 2.15], [-1.9, 1.7]], TORHOEHE),
  /** Die Treppe vom Tor bis zum Markt. */
  treppe: weg([[1.4, 1.7], [2.7, 1.75], [5.8, 1.75], [7.3, 1.75], [10, 1.6]], TORHOEHE),
  fangen: weg(kreisweg(BRUNNEN.x, BRUNNEN.z, 2.15), P, true),
} as const;
export type Wegname = keyof typeof WEGE;
/** Wo man nach `s` Metern ist und wohin man schaut. */
export function aufWeg(w: Weg, s: number, hin: 1 | -1): Stelle {
  const n = w.punkte.length, i = s / SCHRITT, a = Math.floor(i), hole = (j: number) => w.punkte[w.rund ? ((j % n) + n) % n : Math.max(0, Math.min(n - 1, j))]!, p = hole(a), q = hole(a + 1), t = i - a, v = hole(a - 2), r = hole(a + 3);
  return { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, z: p.z + (q.z - p.z) * t, dreh: Math.atan2((r.x - v.x) * hin, (r.z - v.z) * hin) };
}

// ---------------------------------------------------------------- Plätze

/** Vom Haus aus gesehen: `seite` nach rechts, `vor` von der Theke weg nach draußen. */
const anTheke = (p: Bauplatz, seite: number, vor: number, y: number, zu: 1 | -1): Stelle => {
  const [nx, nz] = p.front, o = p.theke ?? p;
  return { x: o.x + nz * seite + nx * vor, y, z: o.z - nx * seite + nz * vor, dreh: Math.atan2(nx * zu, nz * zu) };
};
/** Hinter der Theke, in der Nische dahinter, oder, wo dafür kein Platz ist, daneben. */
export function haendler(p: Bauplatz): Stelle {
  if (p.immer === 'stand') return anTheke(p, 0.1, -0.72, p.y0, 1);
  if (p.theke!.tief) return anTheke(p, 0.12, -0.46, p.y0, 1);
  if (p.form === 'kiste') return anTheke(p, 0, -0.5, p.y0 + 0.42, 1);
  return anTheke(p, p.id === 's1' ? 0.92 : 0.95, -0.02, p.y0, 1);
}
const kunde = (id: string, seite = -0.15): Stelle => { const p = BAUPLAETZE.find((e) => e.id === id)!; return anTheke(p, seite, p.immer === 'stand' ? 0.85 : THEKE.t / 2 + 0.4, p.y0, -1); };
const um = (m: { x: number; z: number }, r: number, w: number, y: number, hinaus = false): Stelle => ({ x: m.x + Math.sin(w) * r, y, z: m.z + Math.cos(w) * r, dreh: hinaus ? w : w + Math.PI });
const paar = (x: number, z: number, y: number, w = 0.6): [Stelle, Stelle] => [{ x, y, z, dreh: w }, { x: x + Math.sin(w) * 0.72, y, z: z + Math.cos(w) * 0.72, dreh: w + Math.PI }];

interface Rolle { tun: Tun; rasse: Rasse; ort?: Stelle; weg?: Wegname; ab?: number; traegt?: boolean; kind?: boolean; geraet?: boolean; boot?: number; /** Bei niedriger Güte dabei? */ immer?: boolean }
const paare = [paar(-6.25, -2.3, P, 0), paar(6.3, -1.7, P, 2), paar(11, 7.75, TERRASSE.y, 1.5), paar(-7.4, 4.2, P, 0.4)] as const;
export const ROLLEN: readonly Rolle[] = [
  // Am Tor grüßt einer, den Stein hüten drei.
  { tun: 'gruesst', rasse: 'glimmer', ort: { x: 1.95, y: TORHOEHE, z: 2.1, dreh: -2.3 }, geraet: true, immer: true },
  ...[-2.35, -0.55, 1.2].map((w): Rolle => ({ tun: 'huetet', rasse: 'glimmer', ort: um(STEINPLATZ, 1.28, w, STEINPLATZ.stufen[1]![1]), geraet: w < 1, immer: w < 0 })),
  ...BAUPLAETZE.filter((p) => p.theke || p.immer === 'stand').map((p, i): Rolle => ({ tun: 'verkauft', rasse: 'falter', ort: haendler(p), immer: i % 2 === 0 || p.immer === 'stand' })),
  // Rad, Dach, Pumpwerk und Aufzug sind Sache der Rüssler.
  { tun: 'schraubt', rasse: 'ruessler', ort: { x: 11.75, y: P, z: -4.45, dreh: -Math.PI / 2 }, geraet: true, immer: true }, { tun: 'schraubt', rasse: 'ruessler', ort: { x: -2.1, y: P + 2.7, z: -7.7, dreh: 0.4 }, geraet: true, immer: true },
  { tun: 'schraubt', rasse: 'ruessler', ort: { x: 9, y: P + 2.8, z: -7.4, dreh: 0.2 }, geraet: true, immer: true }, { tun: 'steht', rasse: 'ruessler', ort: { x: AUFZUG.x - 1.25, y: P, z: AUFZUG.z + 0.1, dreh: 1.2 }, geraet: true, immer: true },
  { tun: 'schraubt', rasse: 'ruessler', ort: { x: 5.1, y: P, z: 1.2, dreh: -1.2 }, geraet: true },
  { tun: 'geht', rasse: 'ruessler', weg: 'nord', ab: 0.15, traegt: true, immer: true }, { tun: 'geht', rasse: 'ruessler', weg: 'gasse', ab: 0.3, traegt: true, immer: true }, { tun: 'geht', rasse: 'ruessler', weg: 'terrasse', ab: 0.7, traegt: true },
  { tun: 'schoepft', rasse: 'glimmer', ort: um(BRUNNEN, 1.68, 2.9, P), immer: true }, { tun: 'schoepft', rasse: 'falter', ort: um(BRUNNEN, 1.68, -1.25, P), immer: true },
  { tun: 'geht', rasse: 'glimmer', weg: 'galerie', ab: 0.6, geraet: true, immer: true }, { tun: 'geht', rasse: 'glimmer', weg: 'sued', ab: 0.55, geraet: true, immer: true }, { tun: 'geht', rasse: 'glimmer', weg: 'terrasse', ab: 0.25, traegt: true, immer: true },
  { tun: 'geht', rasse: 'falter', weg: 'nord', ab: 0.6, immer: true }, { tun: 'geht', rasse: 'falter', weg: 'sued', ab: 0.1 }, { tun: 'geht', rasse: 'falter', weg: 'treppe', ab: 0.75, traegt: true, immer: true }, { tun: 'geht', rasse: 'falter', weg: 'gasse', ab: 0.8 },
  ...paare.flatMap((q, i): Rolle[] => [{ tun: 'schwatzt', rasse: RASSEN[i % 3]!, ort: q[0], immer: i < 2 }, { tun: 'schwatzt', rasse: RASSEN[(i + 1) % 3]!, ort: q[1], immer: i < 2 }]),
  ...(['n1', 'n3', 'n5', 's2', 's5', 'u2', 'm1', 'm3', 'w1'] as const).map((id, i): Rolle => ({ tun: 'schwatzt', rasse: RASSEN[(i + 1) % 3]!, ort: kunde(id), immer: i % 3 === 1 })),
  ...[0, 0.13, 0.26].map((ab, i): Rolle => ({ tun: 'spielt', rasse: RASSEN[i]!, weg: 'fangen', ab, kind: true, immer: i < 2 })),
  { tun: 'steht', rasse: 'falter', ort: { x: -4.25, y: P, z: -2.1, dreh: -0.9 }, kind: true }, { tun: 'steht', rasse: 'ruessler', ort: { x: 13.95, y: P, z: 3.5, dreh: 0.2 }, kind: true, immer: true },
  { tun: 'rudert', rasse: 'falter', boot: 0, immer: true }, { tun: 'rudert', rasse: 'ruessler', boot: 1 },
];

// ---------------------------------------------------------------- Leben

interface Kaefer extends Kaeferbild { rolle: Rolle; heim: Stelle; s: number; hin: 1 | -1; tempo: number; pause: number; phase: number; gang: number; wx: number; wz: number; winkt: number; naechstes: number; schaut: number; seit: number }
const dreheZu = (von: number, nach: number, k: number): number => { const d = Math.atan2(Math.sin(nach - von), Math.cos(nach - von)); return von + d * k; };
const klemme = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);

export class Kaeferleben {
  readonly alle: Kaefer[];
  private readonly still = new Map<number, number>();
  constructor(wurf: number, fein: boolean) {
    const z = wuerfel(wurf ^ 0x5bd1e995), farben = Object.fromEntries(RASSEN.map((r) => [r, Math.floor(z() * FARBEN[r].length)])) as Record<Rasse, number>;
    this.alle = ROLLEN.filter((r) => fein || r.immer).map((rolle): Kaefer => {
      const w = rolle.weg && WEGE[rolle.weg], s = w ? (rolle.ab ?? 0) * w.lang : 0, hin = z() < 0.5 || rolle.tun === 'spielt' ? 1 : -1, heim = w ? aufWeg(w, s, hin) : rolle.ort ?? { x: 0, y: 0.2, z: -4.5, dreh: 0 };
      // Reihum statt gewürfelt: So hat jedes Volk alle seine Farben, und Nachbarn gleichen sich nicht.
      return { rasse: rolle.rasse, farbe: farben[rolle.rasse]++ % FARBEN[rolle.rasse].length, gross: (rolle.kind ? 0.56 : 0.9 + z() * 0.13) * (rolle.tun === 'verkauft' && heim.y % 1 > 0.6 ? 0.86 : 1), kopf: rolle.kind ? 1.28 : 1, ...heim, h: { ...RUHE }, rolle, heim, s, hin, tempo: rolle.kind ? 1.9 : 0.62 + z() * 0.25, pause: 0, phase: z() * 10, gang: 0, wx: 0, wz: 0, winkt: 0, naechstes: 0, schaut: 0, seit: 9 };
    });
  }

  /** `boote`: wo sie gerade fahren und wohin sie schauen. */
  schritt(zeit: number, dt: number, gaeste: readonly Gast[], boote: readonly { x: number; y: number; z: number; dreh: number }[]): void {
    for (const g of gaeste) this.still.set(g.id, g.tempo < 0.4 ? (this.still.get(g.id) ?? 0) + dt : 0);
    for (const id of this.still.keys()) if (!gaeste.some((g) => g.id === id)) this.still.delete(id);
    for (const e of this.alle) this.lebe(e, zeit, dt, gaeste, boote);
  }
  private lebe(e: Kaefer, zeit: number, dt: number, gaeste: readonly Gast[], boote: readonly { x: number; y: number; z: number; dreh: number }[]): void {
    let gast: Gast | null = null, weit = 7;
    for (const g of gaeste) if (Math.abs(g.y - e.y) < 2.6) { const d = Math.hypot(g.x - e.x, g.z - e.z); if (d < weit) { weit = d; gast = g; } }
    const { rolle } = e, zu = gast ? Math.atan2(gast.x - e.x, gast.z - e.z) : 0, unruhe = gast?.unruhe ?? 0, steht = gast !== null && this.still.get(gast.id)! > 0.45, tuschelt = unruhe >= TUSCHELN, laermt = unruhe >= 1;
    const imWeg = gast !== null && weit < 1 && Math.cos(zu - e.dreh) > 0.3, sieht = gast !== null && ((steht && weit < 6) || imWeg || tuschelt || (rolle.tun === 'gruesst' && weit < 5));
    e.schaut += ((sieht ? 1 : 0) - e.schaut) * (1 - Math.exp(-5 * dt));
    // Gewinkt wird, wenn man stehen bleibt, und dann nach einer Weile noch einmal.
    if (sieht && !tuschelt && weit < 5.5 && zeit > e.naechstes && (e.seit += dt) > 0.25 + (e.phase % 1) * 1.1) { e.winkt = 1.9; e.naechstes = zeit + 5 + (e.phase % 5); e.seit = 0; }
    if (!sieht) e.seit = 0;
    e.winkt = Math.max(0, e.winkt - dt);

    // Wo er ist.
    let geht = 0, dreh = e.heim.dreh, ort: { x: number; y: number; z: number } = e.heim;
    if (rolle.boot !== undefined) { const b = boote[rolle.boot]; if (b) { ort = b; dreh = b.dreh; } }
    else if (rolle.weg) {
      const w = WEGE[rolle.weg];
      e.pause = Math.max(0, e.pause - dt);
      if (sieht && (weit < 2.6 || rolle.kind) && !(rolle.kind && weit > 3)) e.pause = Math.max(e.pause, 0.4);
      if (e.pause === 0) { geht = e.tempo * (rolle.traegt && e.hin > 0 ? 0.85 : 1); e.s += e.hin * geht * dt; e.gang += geht * dt * (rolle.kind ? 11 : 7.5); }
      if (!w.rund && (e.s <= 0 || e.s >= w.lang)) { e.s = klemme(e.s, 0, w.lang); e.hin = e.s <= 0 ? 1 : -1; e.pause = 1.4 + (e.phase % 2); }
      const o = aufWeg(w, e.s, e.hin); ort = o; dreh = o.dreh;
    }
    // Vor Menschen weicht er zur Seite, ein Stück und nur im Bild.
    const eng = rolle.tun === 'verkauft' || rolle.boot !== undefined ? 0 : Math.max(0, 0.62 - weit), k = 1 - Math.exp(-9 * dt);
    e.wx += (-Math.sin(zu) * eng * (gast ? 1 : 0) + (eng > 0 ? e.wx * 0.8 : 0) - e.wx) * k; e.wz += (-Math.cos(zu) * eng * (gast ? 1 : 0) + (eng > 0 ? e.wz * 0.8 : 0) - e.wz) * k;
    e.x = ort.x + klemme(e.wx, -0.5, 0.5); e.y = ort.y; e.z = ort.z + klemme(e.wz, -0.5, 0.5);
    // Wer hinter einer Theke steht oder arbeitet, dreht sich nur halb um; die anderen ganz.
    const halb = rolle.tun === 'verkauft' || rolle.boot !== undefined ? 0.45 : rolle.tun === 'schraubt' || rolle.tun === 'schoepft' || rolle.tun === 'huetet' ? 0.7 : Math.PI, ab = Math.atan2(Math.sin(zu - dreh), Math.cos(zu - dreh));
    const soll = e.schaut > 0.4 && geht === 0 && (weit < 4.2 || tuschelt) ? dreh + klemme(ab, -halb, halb) : dreh;
    e.dreh = dreheZu(e.dreh, soll, 1 - Math.exp(-(geht ? 9 : 5) * dt));

    const ziel = haltung(e, zeit, geht, laermt ? 'laermt' : tuschelt && sieht ? 'tuschelt' : null);
    if (gast && e.schaut > 0.05) { const kopf = klemme(Math.atan2(Math.sin(zu - e.dreh), Math.cos(zu - e.dreh)), -1.15, 1.15), hoch = klemme(Math.atan2(gast.y + 0.85 - (e.y + 0.85 * e.gross), Math.max(0.6, weit)), -0.6, 0.6); ziel.kopfY += (kopf - ziel.kopfY) * e.schaut; ziel.kopfX += (-hoch - ziel.kopfX) * e.schaut; }
    const schnell = 1 - Math.exp(-15 * dt);
    for (const g of GELENKE) e.h[g] += (ziel[g] - e.h[g]) * schnell;
    e.h.lid = (zeit * 0.24 + e.phase) % 1 < 0.035 ? 1 : 0;
    e.h.geraet = ziel.geraet; 
  }
}

const Z: Haltung = { ...RUHE };
/** Die Haltung zu dem, was er gerade tut. Schreibt immer in dasselbe Blatt. */
export function haltung(e: Pick<Kaefer, 'rolle' | 'phase' | 'gang' | 'winkt' | 'hin' | 'rasse'>, zeit: number, geht: number, laune: 'tuschelt' | 'laermt' | null): Haltung {
  Object.assign(Z, RUHE);
  const t = zeit + e.phase, { rolle } = e, s = Math.sin, nick = s(t * 2.1), kraeftig = e.rasse === 'ruessler';
  Z.hoch = 0; Z.wieg = s(t * 1.1) * 0.018; Z.kopfZ = s(t * 0.8) * 0.06; Z.kopfY = s(t * 0.45) * 0.35 * Math.max(0, s(t * 0.23)); Z.fuehler = s(t * 1.7) * 0.09 + s(t * 5.1) * 0.03; Z.fluegel = 0.05 + s(t * 1.3) * 0.04;
  Z.armLx = s(t * 1.2) * 0.05; Z.armRx = -Z.armLx; Z.geraet = rolle.geraet ? 1 : 0;
  // Den Stab trägt man vor sich, den Schlüssel lässig.
  if (rolle.geraet) { Z.armRx = kraeftig ? -0.5 : -0.95; Z.armRz = 0.2; }
  if (geht > 0) {
    const w = s(e.gang), eil = rolle.kind ? 0.95 : 0.55;
    Z.beinL = w * eil; Z.beinR = -w * eil; Z.armLx = -w * eil * 0.8; if (!rolle.geraet) Z.armRx = w * eil * 0.8;
    Z.hoch = Math.abs(Math.cos(e.gang)) * (rolle.kind ? 0.12 : 0.025); Z.wieg = w * 0.05; Z.neig = rolle.kind ? 0.16 : 0.05; Z.kopfY = 0; Z.fluegel = 0.12 + Math.abs(w) * 0.06;
  }
  if (rolle.traegt && e.hin > 0) { Z.trage = 1; Z.armLx = Z.armRx = -1.02; Z.armLz = Z.armRz = -0.18; Z.neig += 0.03; Z.geraet = 0; }
  switch (rolle.tun) {
    case 'verkauft': { // Zeigt mal links, mal rechts etwas her.
      const zeigt = s(t * 0.7), auf = Math.max(0, Math.abs(zeigt) * 1.6 - 0.6);
      if (zeigt > 0) { Z.armRx = -1.1 * auf; Z.armRz = 0.2 + 0.35 * auf; } else { Z.armLx = -1.1 * auf; Z.armLz = 0.2 + 0.35 * auf; }
      Z.kopfX = 0.05 + nick * 0.05; Z.kopfY = zeigt * 0.3; Z.fluegel = 0.18 + s(t * 1.5) * 0.08; break;
    }
    case 'schraubt': Z.neig = 0.32; Z.armRx = -1.25 + s(t * 5) * 0.32; Z.armRz = 0.1 + Math.cos(t * 5) * 0.22; Z.armLx = -0.95; Z.kopfX = 0.2; Z.kopfY = 0; Z.hoch = Math.abs(s(t * 5)) * 0.012; break;
    case 'schoepft': { const q = 0.5 + 0.5 * s(t * 1.15); Z.trage = 1; Z.neig = 0.12 + 0.42 * q; Z.armLx = Z.armRx = -1.02 + 0.25 * q; Z.armLz = Z.armRz = -0.18; Z.kopfX = 0.12; Z.kopfY = 0; break; }
    case 'schwatzt': { const dran = s(t * 0.6) > -0.1; if (dran) { Z.armRx = -0.9 + s(t * 4.3) * 0.3; Z.armLx = -0.65 + s(t * 3.7 + 1) * 0.3; Z.armLz = Z.armRz = 0.35; Z.kopfX = s(t * 4) * 0.07; } else { Z.kopfX = 0.06 + Math.max(0, s(t * 5)) * 0.12; Z.armLx = Z.armRx = -0.2; } Z.kopfY *= 0.4; break; }
    case 'huetet': Z.armLx = -1.75 + s(t * 0.9) * 0.18; Z.armLz = 0.3; if (!rolle.geraet) { Z.armRx = Z.armLx; Z.armRz = 0.3; } Z.kopfX = -0.2; Z.kopfY *= 0.4; Z.fluegel = 0.35 + s(t * 1.8) * 0.15; break;
    case 'rudert': Z.armLx = -0.9 + s(t * 2) * 0.45; Z.armRx = -0.9 + s(t * 2) * 0.45; Z.neig = 0.1 + s(t * 2) * 0.12; Z.beinL = Z.beinR = -1.4; Z.hoch = -0.14; break;
    case 'steht': if (rolle.kind) { const h = Math.abs(s(t * 4.6)); Z.hoch = h * 0.14; Z.armLz = Z.armRz = 0.5 + h * 0.8; } break;
    default:
  }
  if (e.winkt > 0) { Z.armLx = 0; Z.armLz = 2.45 + s(t * 9) * 0.34; Z.kopfZ = s(t * 4.5) * 0.1; Z.fuehler += 0.12; if (rolle.kind) Z.hoch = Math.abs(s(t * 6)) * 0.16; if (rolle.traegt || rolle.tun === 'schoepft') Z.trage = 0; }
  if (laune === 'tuschelt') { Z.trage = 0; Z.armLx = -2.05; Z.armLz = -0.25 + s(t * 6) * 0.04; Z.kopfZ = 0.16 + s(t * 2) * 0.04; Z.neig = 0.06; Z.fuehler = -0.25 + s(t * 11) * 0.06; }
  if (laune === 'laermt') { const h = Math.abs(s(t * 7.5)); Z.trage = 0; Z.armLx = -2.3 + h * 0.7; Z.armRx = -2.3 + h * 0.7; Z.armLz = Z.armRz = -0.15; Z.hoch = h * 0.06; Z.kopfZ = s(t * 7.5) * 0.1; Z.fuehler = s(t * 17) * 0.2; Z.fluegel = 0.5 + h * 0.3; }
  return Z;
}
