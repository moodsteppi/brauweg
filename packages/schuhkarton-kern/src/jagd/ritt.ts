/**
 * Wie man auf der Kreatur reitet, Schritt für Schritt: aufspringen, rennen, über Niedriges hinweg, Wände hinauf, um Ecken, auf Schränke, mit den Flügeln hinunter.
 *
 * Reines Rechnen wie luftweg.ts, bewegung.ts ruft es: Server und Gerät tun damit in jedem Takt dasselbe, sonst ruckelte es unter dem Reiter. Was daraus für die Runde folgt (wer aufsitzt, wer
 * abgeworfen wird, wer entkommt), steht in reiten.ts.
 *
 * Der Ort der Figur ist dabei der von der Kreatur: ein stehender Zylinder, RITT.radius breit und RITT.hoehe hoch, auch an der Wand. Dort schmiegt er sich an die Fläche, und `nx`, `nz` zeigen von ihr weg in den
 * Raum. So ist er nirgends in einer Wand, und jede Frage nach Ort, Sicht und Griff bleibt dieselbe wie bei allen anderen.
 *
 * - Gelenkt wird wie zu Fuß. Wer auf etwas Niedriges zuläuft, springt darüber; ist es höher, geht es hinauf: zur Wand hin heißt hoch, von ihr weg hinunter, längs zur Seite.
 * - Außen herum kommt man um jede Ecke, innen läuft man von einer Wand auf die andere. Oben geht es auf den Schrank, und über dessen Kante gemächlich wieder hinab; wer darüber hinausrennt, segelt.
 * - In Verstecke, Mauselöcher, Schuhkarton und Terrarium passt sie mit Reiter nicht. Was ein Mensch von innen kennt, ist für sie ein Klotz (rittkoerper). Durch die Türen des Alien zu Garage und Bad schon:
 *   Unten steht dort eine Schwelle, über die setzt sie hinweg.
 */
import { BECKEN as AQUARIUM } from './aquarium.js';
import { BAD, BETT, FEST, KARTON, MAUER, MAUSELOECHER, PAPPE, SCHRANK, DINGE, DINGMASS, dingFlaeche, klemme, kreisGegen, liegtUeber, unterkante, INNEN, DURCHGAENGE } from './arena.js';
import { BADTUER, HEIZTUER } from './badezimmer.js';
import { BECKEN, PEGEL } from './badmoebel.js';
import { GLASDECKE, GLASHAUS } from './biosphaere.js';
import { LOCH } from './fliegerplatz.js';
import { MOMOTISCH } from './terrarienraum.js';
import { AUSSENWAENDE, GARAGE, GARAGENTIEFE, GARAGENTOR, insHaus, type Oeffnung } from './grund.js';
import type { DingStand, DurchgangSicht, Fliegerstand, Flaeche, Lauffigur, Punkt, Punkt3, Ritt } from './typen.js';
import { RITT, ROHRWERTE } from './werte.js';

const EPS = 1e-6, { radius: R, hoehe: H } = RITT;
/** Weiter bewegt sie sich nie am Stück. */
const STUECK = 0.08;

// ---------------------------------------------------------------- Woran sie stößt

const zwischen = (id: string, x0: number, x1: number, z0: number, z1: number, unten: number, oben: number): Flaeche => ({ id, x: (x0 + x1) / 2, z: (z0 + z1) / 2, b: x1 - x0, t: z1 - z0, y: oben, dicke: oben - unten });
/** Daran findet sie keinen Halt: so hoch ist sonst nichts. */
const GLATT = 99;
/** Die drei Türen des Alien in der doppelten Mauer. Mit ihr geht sie auf, bis auf die Schwelle. */
const FLUEGELTUEREN: readonly Oeffnung[] = [GARAGENTOR, BADTUER, HEIZTUER], TUERTIEF = GARAGE.x0 - INNEN.x1;
/** Schneidet die Türen aus einer Wand heraus. */
function mitTueren(f: Flaeche): Flaeche[] {
  const x0 = f.x - f.b / 2, x1 = f.x + f.b / 2, z0 = f.z - f.t / 2, z1 = f.z + f.t / 2;
  const t = FLUEGELTUEREN.find(({ achse, bei, von, bis }) => {
    const [q0, q1, l0, l1] = achse === 'x' ? [x0, x1, z0, z1] : [z0, z1, x0, x1];
    return q0 > bei - 0.01 && q1 < bei + TUERTIEF + 0.01 && von < l1 - EPS && bis > l0 + EPS;
  });
  if (!t) return [f];
  // In einem Stück Wand können zwei Türen sitzen.
  const [l0, l1] = t.achse === 'x' ? [z0, z1] : [x0, x1];
  return [[l0, Math.min(l1, t.von)], [Math.max(l0, t.bis), l1]].flatMap(([a, b], i) => (b! - a! > EPS
    ? mitTueren(t.achse === 'x' ? zwischen(`${f.id}-${i}`, x0, x1, a!, b!, unterkante(f), f.y) : zwischen(`${f.id}-${i}`, a!, b!, z0, z1, unterkante(f), f.y)) : []));
}
const klotz = (id: string, r: { x0: number; x1: number; z0: number; z1: number }, oben: number, rand = 0): Flaeche => zwischen(id, r.x0 - rand, r.x1 + rand, r.z0 - rand, r.z1 + rand, 0, oben);
const STATISCH: ReadonlySet<Flaeche> = new Set(FEST), WANDTEILE: ReadonlySet<Flaeche> = new Set(AUSSENWAENDE);
const HAUS: readonly Flaeche[] = [
  ...FEST.flatMap((f) => (WANDTEILE.has(f) || f.id.startsWith('sturz-bad') ? mitTueren(f) : [f])),
  ...FLUEGELTUEREN.map((t, i) => (t.achse === 'x' ? zwischen(`ritt-schwelle-${i}`, t.bei, t.bei + TUERTIEF, t.von, t.bis, 0, RITT.schwelle) : zwischen(`ritt-schwelle-${i}`, t.von, t.bis, t.bei, t.bei + TUERTIEF, 0, RITT.schwelle))),
  // Alles, wo nur ein Mensch hineinpasst.
  ...MAUSELOECHER.map((m, i) => { const a = MAUER[m.achse] - MAUER.dicke / 2, b = a + MAUER.dicke; return m.achse === 'x' ? zwischen(`ritt-maus-${i}`, a, b, m.von, m.bis, 0, MAUER.hoehe) : zwischen(`ritt-maus-${i}`, m.von, m.bis, a, b, 0, MAUER.hoehe); }),
  klotz('ritt-schrank', SCHRANK, SCHRANK.hoehe), klotz('ritt-bett', { ...BETT, x0: INNEN.x0 }, BETT.oben), zwischen('ritt-terrarium', GLASHAUS.x0, GLASHAUS.x1, GLASHAUS.z0, GLASHAUS.z1, MOMOTISCH.hoehe, GLASDECKE), klotz('ritt-aquarium', AQUARIUM, AQUARIUM.hoehe), klotz('ritt-karton', KARTON, GLATT, PAPPE.dicke),
  // Über Wasser läuft sie, wie Spinnen das tun.
  zwischen('ritt-wasser', BECKEN.x0, BECKEN.x1, BECKEN.z0, BECKEN.z1, 0, PEGEL.ruhe),
];
/** So weit (m) schaut sie in einem Takt höchstens. */
const UMKREIS = 4;
/** Woran sie an dieser Stelle stoßen kann. `fest` und `dinge` wie bei der Bewegung zu Fuß: Schuhe und Kartons, in die man sonst hineinschlüpft, sind für sie Klötze. */
export function rittkoerper(fest: readonly Flaeche[], dinge: readonly DingStand[], p: Punkt, umkreis = UMKREIS): readonly Flaeche[] {
  const nah = (f: Flaeche): boolean => Math.abs(p.x - f.x) < f.b / 2 + umkreis && Math.abs(p.z - f.z) < f.t / 2 + umkreis;
  return [
    ...HAUS.filter(nah), ...fest.filter((f) => !STATISCH.has(f) && nah(f)),
    ...dinge.filter((d) => d.lage === 'steht' && !DINGMASS[DINGE[d.nr]!.art].beine).map((d) => dingFlaeche(d.nr, d)).filter(nah),
  ];
}

const imWeg = (k: Flaeche, y: number, stufe: number): boolean => k.y > y + stufe + EPS && unterkante(k) < y + H - EPS;
const steckt = (x: number, y: number, z: number, nah: readonly Flaeche[], r = R - 1e-3): boolean => nah.some((k) => imWeg(k, y, 0) && kreisGegen(x, z, r, k) !== null);
/** Passt sie hierhin, mit den Füßen auf y? */
export const rittFrei = (p: Punkt3, nah: readonly Flaeche[], stufe = 0): boolean => { const q = insHaus(p, R - 1e-3); return Math.abs(q.x - p.x) + Math.abs(q.z - p.z) < EPS && !nah.some((k) => imWeg(k, p.y, stufe) && kreisGegen(p.x, p.z, R - 0.01, k) !== null); };
/** Schiebt sie seitlich aus allem heraus. null = eingeklemmt. */
export function schiebe(x: number, y: number, z: number, stufe: number, nah: readonly Flaeche[]): Punkt | null {
  let p: Punkt = { x, z };
  for (let runde = 0; runde < 6; runde++) {
    let geschoben = false;
    p = insHaus(p, R);
    for (const k of nah) {
      if (!imWeg(k, y, stufe)) continue;
      const q = kreisGegen(p.x, p.z, R, k);
      if (!q) continue;
      geschoben ||= Math.hypot(q.x - p.x, q.z - p.z) > EPS;
      p = q;
    }
    if (!geschoben) return insHaus(p, R);
  }
  return null;
}
/** So weit greifen ihre Beine über eine Kante: Sie steht auch noch, wenn ihre Mitte schon daneben ist, und über eine Ritze, in die sie nicht passt, läuft sie hinweg. */
const BEINE = R - 0.01;
/** So hoch ist, was hier unter ihr liegt und nicht über `y` hinausragt. */
export const bodenUnter = (x: number, y: number, z: number, nah: readonly Flaeche[]): number => nah.reduce((h, k) => (k.y <= y + EPS && k.y > h && (liegtUeber(k, x, z) || kreisGegen(x, z, BEINE, k) !== null) ? k.y : h), 0);

/** Die nächste Stelle am Grundriss, von `p` aus. */
function naechste(k: Flaeche, p: Punkt): Punkt {
  if (!k.rund) return { x: klemme(p.x, k.x - k.b / 2, k.x + k.b / 2), z: klemme(p.z, k.z - k.t / 2, k.z + k.t / 2) };
  const d = Math.hypot(p.x - k.x, p.z - k.z) || 1;
  return { x: k.x + ((p.x - k.x) / d) * (k.b / 2), z: k.z + ((p.z - k.z) / d) * (k.b / 2) };
}
/** Hier halten sich ihre Beine fest: So viel von der Wand muss mindestens noch über ihren Füßen sein, und so weit darf es darunter erst anfangen. */
const GREIFT = { ueber: 0.3, unter: 0.6, weit: 0.22, gerade: 0.6 } as const;
/** Die Wand, die sie in Richtung `hin` (Länge 1) greifen kann: ihre Richtung in den Raum und wo sie davorhängt. `ueber`: so weit muss sie noch hinaufreichen. */
export function wandBei(p: Punkt, y: number, hin: Punkt, nah: readonly Flaeche[], ueber: number = GREIFT.ueber): (Punkt & { ort: Punkt }) | null {
  let beste: (Punkt & { ort: Punkt }) | null = null, wert = R + GREIFT.weit;
  for (const k of nah) {
    if (k.y >= GLATT || k.y <= y + ueber || unterkante(k) > y + GREIFT.unter) continue;
    const n = naechste(k, p);
    let dx = n.x - p.x, dz = n.z - p.z;
    // Vor einer Kante zählt die Seite, an der sie wirklich hängt; zwischen beiden fände sie keinen Halt.
    if (!k.rund) { if (Math.abs(dx) >= Math.abs(dz)) { if (Math.abs(dz) > R / 2) continue; dz = 0; } else { if (Math.abs(dx) > R / 2) continue; dx = 0; } }
    const d = Math.hypot(dx, dz);
    if (d < EPS || d > wert || (dx * hin.x + dz * hin.z) / d < GREIFT.gerade) continue;
    wert = d;
    const nx = -dx / d + 0, nz = -dz / d + 0;
    beste = { x: nx, z: nz, ort: { x: p.x + dx + nx * R, z: p.z + dz + nz * R } };
  }
  return beste;
}

// ---------------------------------------------------------------- Die Ausgänge, die nur zu zweit gehen

/**
 * Wo sie mit jemandem hinauskommt. `n` zeigt in den Raum, `ort` ist die Mitte der Öffnung. `durchgang`: Dieser Ausgang ist es. Aufmachen kann sie keinen: Erst brauchen ihn die Menschen offen, mit Schlüsseln und
 * Werkzeug, dann ist sie der schnelle Weg dorthin. In der Reihenfolge der Nummern.
 */
export interface Rittausgang { nr: number; art: 'fenster' | 'torloch' | 'mauerloch' | 'oberlicht'; durchgang: number; ort: Punkt3; n: Punkt; breit: number; unten: number; oben: number }
const durch = (art: string): { nr: number; a: Punkt3 } => DURCHGAENGE.find((d) => d.art === art)!;
export const RITTAUSGAENGE: readonly Rittausgang[] = (() => {
  const f = durch('fenster'), m = durch('mauerloch'), o = durch('oberlicht');
  return ([
    { art: 'fenster', durchgang: f.nr, ort: { x: INNEN.x1, y: 6.45, z: f.a.z }, n: { x: -1, z: 0 }, breit: 2.1, unten: 5.75, oben: 7.15 },
    { art: 'torloch', durchgang: durch('flieger').nr, ort: { x: LOCH.x, y: LOCH.y, z: LOCH.z }, n: { x: 0, z: 1 }, breit: 2 * LOCH.breit, unten: LOCH.y - LOCH.hoch, oben: LOCH.y + LOCH.hoch },
    { art: 'mauerloch', durchgang: m.nr, ort: { x: m.a.x, y: 0.85, z: INNEN.z0 }, n: { x: 0, z: 1 }, breit: 1.8, unten: 0, oben: 1.7 },
    { art: 'oberlicht', durchgang: o.nr, ort: { x: o.a.x, y: 5.05, z: INNEN.z0 }, n: { x: 0, z: 1 }, breit: 2, unten: 4.2, oben: 5.9 },
  ] as const).map((a, nr) => ({ ...a, nr }));
})();
/** Kommt man dort gerade hinaus? Nur, wenn der Ausgang schon offen ist; beim Rolltor genügt das Loch, solange kein Gummi darauf klebt, denn ihr reichen ihre Flügel. */
export function rittOffen({ art, durchgang }: Rittausgang, durchgaenge: readonly Pick<DurchgangSicht, 'nr' | 'zustand'>[], { loch, gummi }: Pick<Fliegerstand, 'loch' | 'gummi'>): boolean {
  return art === 'torloch' ? loch !== null && gummi === null : durchgaenge[durchgang]?.zustand === 'offen';
}
/** Vor welcher dieser Öffnungen ist sie, am Boden, auf einem Möbel oder an der Wand? Egal, ob es dort gerade hinausgeht. */
export function vorRittausgang(f: Punkt3 & { ritt?: Pick<Ritt, 'lage'> | null }): Rittausgang | null {
  if (!f.ritt || (f.ritt.lage !== 'boden' && f.ritt.lage !== 'wand')) return null;
  const { weit, seite, tiefer } = RITT.ausgang;
  return RITTAUSGAENGE.find(({ ort, n, breit, unten, oben }) => {
    const vor = (f.x - ort.x) * n.x + (f.z - ort.z) * n.z, quer = Math.abs((f.x - ort.x) * n.z - (f.z - ort.z) * n.x);
    return vor > 0 && vor <= weit && quer <= breit / 2 + seite && f.y >= unten - tiefer && f.y < oben;
  }) ?? null;
}
/** Wer auf ihr auf eine offene Öffnung zuhält, ist draußen: Sie springt im nächsten Takt hindurch. Das gilt am Boden und an der Wand, die sie gerade hinaufläuft. Wer nur daran vorbeiläuft, bleibt im Haus. */
export function rittHinaus(f: Punkt3, r: Ritt, lenkung: Punkt, { durchgaenge, flieger }: { durchgaenge: Parameters<typeof rittOffen>[1]; flieger: Parameters<typeof rittOffen>[2] }): void {
  const gas = Math.hypot(lenkung.x, lenkung.z), a = gas < ROHRWERTE.will ? null : vorRittausgang({ x: f.x, y: f.y, z: f.z, ritt: r });
  if (!a || -(lenkung.x * a.n.x + lenkung.z * a.n.z) < gas * ROHRWERTE.geradezu || !rittOffen(a, durchgaenge, flieger)) return;
  Object.assign(r, { lage: 'hinaus', ausgang: a.nr, rest: 0, dauer: 0, tempo: 0 });
  Object.assign(f, { vx: 0, vz: 0, vy: 0, tempo: 0 });
}
/** So steht in `entkommen.tor`, dass jemand auf ihr durch diese Öffnung kam. -1 ist schon das Papierflugzeug. */
export const rittTor = (nr: number): number => -2 - nr;
export const rittausgangVon = (tor: number): Rittausgang | null => (tor <= -2 ? RITTAUSGAENGE[-2 - tor] ?? null : null);

// ---------------------------------------------------------------- Ein Schritt

export type Rittwas = 'springt' | 'wand' | 'kante' | 'segelt' | 'landet';
/** Das alles folgt allein aus dem Weg: Das Gerät weiß es, ehe der Server antwortet. */
export const RITTWAS: ReadonlySet<string> = new Set<Rittwas>(['springt', 'wand', 'kante', 'segelt', 'landet']);
/** Hierhin kommt, was in diesem Schritt geschah. */
export interface Rittbuch { push(v: { art: 'ritt'; was: Rittwas; wucht: number }): unknown }

/** Mit einem Satz von `von` auf ihren Rücken; sie sitzt so lange still bei `nach`. */
export const neuerRitt = (von: Punkt3, nach: Punkt3): Ritt => ({ lage: 'steigt', rest: RITT.steigt, dauer: RITT.steigt, nx: 0, nz: 0, tempo: 0, ausgang: null, von: { x: von.x, y: von.y, z: von.z }, nach: { x: nach.x, y: nach.y, z: nach.z } });
export const kopieRitt = (r: Ritt): Ritt => ({ ...r, von: r.von && { ...r.von }, nach: r.nach && { ...r.nach } });

const winkelweg = (von: number, nach: number): number => Math.atan2(Math.sin(nach - von), Math.cos(nach - von));
const dreheZu = (f: Lauffigur, x: number, z: number, hoechstens: number): void => { f.winkel = Math.atan2(Math.sin(f.winkel + klemme(winkelweg(f.winkel, Math.atan2(x, z)), -hoechstens, hoechstens)), Math.cos(f.winkel + klemme(winkelweg(f.winkel, Math.atan2(x, z)), -hoechstens, hoechstens))); };
const naehere = (ist: number, soll: number, schritt: number): number => (ist < soll ? Math.min(soll, ist + schritt) : Math.max(soll, ist - schritt));
/** In der Tür zur Garage liegt deren Boden im Bild tiefer; für die Regeln springt dort die Zahl, und niemand sieht etwas davon (ebene.ts im Client). */
export const torhub = (von: Punkt, nach: Punkt): number => {
  if (nach.z <= GARAGENTOR.von || nach.z >= GARAGENTOR.bis || (von.x < GARAGE.x0) === (nach.x < GARAGE.x0)) return 0;
  return nach.x >= GARAGE.x0 ? GARAGENTIEFE : -GARAGENTIEFE;
};
function setze(f: Lauffigur, p: Punkt): void { const hub = torhub(f, p); f.x = p.x; f.z = p.z; f.y = Math.max(0, f.y + hub); f.absprungY += hub; }
/** Wohin sie kommt, wenn sie nach x, z will; null: gar nicht. Hinter der Tür zur Garage zählt schon die Höhe dort. */
function wohin(f: Lauffigur, x: number, z: number, stufe: number, nah: readonly Flaeche[]): Punkt | null {
  const hub = torhub(f, { x, z }), p = schiebe(x, f.y + hub, z, stufe, nah);
  // Zwischen zwei Wänden käme sie sonst auf der falschen Seite heraus.
  return p && Math.hypot(p.x - x, p.z - z) < 0.6 && (torhub(f, p) === hub || !nah.some((k) => imWeg(k, f.y + torhub(f, p), stufe) && kreisGegen(p.x, p.z, R - 1e-3, k) !== null)) ? p : null;
}
const passt = (f: Lauffigur, ort: Punkt, nah: readonly Flaeche[]): boolean => !steckt(ort.x, f.y + torhub(f, ort), ort.z, nah);

function hebtAb(f: Lauffigur, r: Ritt, lage: 'springt' | 'segelt', vx: number, vz: number, vy: number): void {
  Object.assign(r, { lage, nx: 0, nz: 0, rest: 0 });
  Object.assign(f, { vx, vz, vy, absprungY: f.y });
}
function andieWand(f: Lauffigur, r: Ritt, w: Punkt & { ort: Punkt }, vorfaelle: Rittbuch): void {
  Object.assign(r, { lage: 'wand', nx: w.x, nz: w.z, rest: 0 });
  Object.assign(f, { x: w.ort.x, z: w.ort.z, vx: 0, vz: 0, vy: 0 });
  vorfaelle.push({ art: 'ritt', was: 'wand', wucht: 0 });
}
/** Über eine Kante, hinauf oder hinab: ein kurzer fester Weg. Danach geht es als `wand` oder `boden` weiter, je nachdem, ob `nx`, `nz` gesetzt sind. */
function ueberKante(f: Lauffigur, r: Ritt, nach: Punkt3, n: Punkt, vorfaelle: Rittbuch): void {
  Object.assign(r, { lage: 'kante', rest: RITT.kante, dauer: RITT.kante, von: { x: f.x, y: f.y, z: f.z }, nach, nx: n.x, nz: n.z });
  Object.assign(f, { vx: 0, vz: 0, vy: 0 });
  vorfaelle.push({ art: 'ritt', was: 'kante', wucht: 0 });
}

/** Liegt vor ihr etwas, worüber sie springen kann? Liefert, wie hoch; 0: nichts, oder es ist zu hoch dafür. */
function huepfhoehe(f: Lauffigur, dx: number, dz: number, weit: number, nah: readonly Flaeche[]): number {
  let oben = 0;
  for (let w = 0.1; w <= weit; w += 0.15) {
    const x = f.x + dx * w, z = f.z + dz * w, y = f.y + torhub(f, { x, z });
    for (const k of nah) if (imWeg(k, y, RITT.stufe) && kreisGegen(x, z, R, k)) {
      // Darüber kann noch etwas hängen.
      let h = k.y - y;
      for (let mal = 0; mal < 3; mal++) { const mehr = nah.find((m) => imWeg(m, y + h, 0) && kreisGegen(x, z, R, m)); if (!mehr) break; h = mehr.y - y; }
      oben = Math.max(oben, h);
      if (oben > RITT.huepft) return 0;
    }
    // Erst kommt, was vorn liegt. Dahinter mag eine Wand sein, die geht sie danach hinauf.
    if (oben > 0) return oben;
  }
  return 0;
}

function rennt(f: Lauffigur, r: Ritt, lenkung: Punkt, nah: readonly Flaeche[], dt: number, vorfaelle: Rittbuch): void {
  const gas = Math.hypot(lenkung.x, lenkung.z);
  r.tempo = naehere(r.tempo, RITT.tempo * gas, (gas > 0 && RITT.tempo * gas > r.tempo ? RITT.gas : RITT.bremse) * dt);
  if (gas > 0) dreheZu(f, lenkung.x, lenkung.z, RITT.dreht * dt);
  const dx = gas > 0 ? lenkung.x / gas : Math.sin(f.winkel), dz = gas > 0 ? lenkung.z / gas : Math.cos(f.winkel);
  if (r.tempo < 0.05) { r.tempo = 0; faelltSie(f, r, dx, dz, gas, nah, vorfaelle); return; }
  if (gas > 0) {
    const h = huepfhoehe(f, dx, dz, Math.max(0.35, r.tempo * RITT.voraus), nah);
    if (h > 0) {
      hebtAb(f, r, 'springt', dx * r.tempo, dz * r.tempo, Math.sqrt(2 * RITT.schwerkraft * (h + RITT.luft)));
      vorfaelle.push({ art: 'ritt', was: 'springt', wucht: 0 });
      return;
    }
  }
  const weg = r.tempo * dt, stuecke = Math.max(1, Math.ceil(weg / STUECK));
  for (let i = 0; i < stuecke; i++) {
    const war = { x: f.x, z: f.z }, p = wohin(f, f.x + (dx * weg) / stuecke, f.z + (dz * weg) / stuecke, RITT.stufe, nah);
    if (p) setze(f, p);
    const kam = ((f.x - war.x) * dx + (f.z - war.z) * dz) / (weg / stuecke);
    if (gas > 0.3 && kam < 0.45) {
      const w = wandBei(f, f.y, { x: dx, z: dz }, nah, RITT.stufe);
      if (w && passt(f, w.ort, nah) && davorFrei(w.ort, f.y, w, nah)) { andieWand(f, r, w, vorfaelle); return; }
      r.tempo = Math.min(r.tempo, 2.5);
    }
    if (faelltSie(f, r, dx, dz, gas, nah, vorfaelle)) return;
  }
}
/** Bleibt auf dem, was unter ihr ist. Ist da nichts mehr, segelt sie oder klettert über die Kante hinab. */
function faelltSie(f: Lauffigur, r: Ritt, dx: number, dz: number, gas: number, nah: readonly Flaeche[], vorfaelle: Rittbuch): boolean {
  const h = bodenUnter(f.x, f.y + RITT.stufe, f.z, nah);
  if (h >= f.y - RITT.stufe - EPS) { f.y = f.absprungY = h; return false; }
  const tief = f.y - h;
  if (gas > 0 && gas < RITT.gemaechlich && tief > RITT.huepft) {
    // Hinten herum: mit dem Gesicht zur Wand hinab.
    const w = wandBei({ x: f.x + dx * 0.03, z: f.z + dz * 0.03 }, f.y - 1, { x: -dx, z: -dz }, nah);
    if (w && rittFrei({ ...w.ort, y: f.y - 1 }, nah)) { ueberKante(f, r, { ...w.ort, y: f.y - 1 }, w, vorfaelle); return true; }
  }
  const segelt = tief > RITT.huepft;
  hebtAb(f, r, segelt ? 'segelt' : 'springt', dx * r.tempo, dz * r.tempo, segelt ? 1.5 : 0);
  if (segelt) vorfaelle.push({ art: 'ritt', was: 'segelt', wucht: 0 });
  return true;
}
/** Der Reiter hängt an der Wand nach hinten hinaus: In eine enge Ritze geht sie mit ihm nicht. */
const davorFrei = (ort: Punkt, y: number, n: Punkt, nah: readonly Flaeche[]): boolean => {
  const x = ort.x + n.x * RITT.davor, z = ort.z + n.z * RITT.davor;
  return !nah.some((k) => k.y > y + 0.7 && unterkante(k) < y + 1.3 && kreisGegen(x, z, 0.12, k) !== null);
};

function anDerWand(f: Lauffigur, r: Ritt, lenkung: Punkt, nah: readonly Flaeche[], dt: number, vorfaelle: Rittbuch): void {
  const von = { x: f.x, y: f.y, z: f.z }, l = Math.hypot(lenkung.x, lenkung.z);
  r.tempo = naehere(r.tempo, RITT.wand * l, RITT.gas * dt);
  const stuecke = Math.max(1, Math.ceil((r.tempo * dt) / STUECK)), weg = l > 0 ? (r.tempo * dt) / stuecke / l : 0;
  for (let i = 0; i < stuecke && weg > 0; i++) {
    const tx = r.nz, tz = -r.nx, hin = -(lenkung.x * r.nx + lenkung.z * r.nz) * weg, quer = (lenkung.x * tx + lenkung.z * tz) * weg;
    if (hin > 0) {
      let y = Math.min(f.y + hin, RITT.decke);
      for (const k of nah) { const u = unterkante(k) - H; if (u >= f.y - EPS && u < y && kreisGegen(f.x, f.z, R - 1e-3, k)) y = Math.max(f.y, u); }
      if (y > f.y + EPS) f.y = y; else if (untenHerum(f, r, nah)) return;
      if (!wandBei(f, f.y, { x: -r.nx, z: -r.nz }, nah)) {
        // Oben: Sie zieht sich über die Kante, wenn dort Platz ist, sonst hängt sie eben darunter.
        const vor = { x: f.x - r.nx * (R + RITT.dahinter), z: f.z - r.nz * (R + RITT.dahinter) }, oben = bodenUnter(vor.x, f.y + GREIFT.ueber + 0.1, vor.z, nah), nach = { ...vor, y: oben };
        if (oben > f.y - 0.6 && rittFrei(nach, nah)) { ueberKante(f, r, nach, { x: 0, z: 0 }, vorfaelle); return; }
        f.y -= hin;
      }
    } else if (hin < 0) {
      const boden = bodenUnter(f.x, f.y, f.z, nah), y = f.y + hin, stoert = nah.reduce((h, k) => (k.y <= f.y + EPS && k.y > h && kreisGegen(f.x, f.z, R - 1e-3, k) ? k.y : h), boden);
      if (y <= stoert) {
        // Unten angekommen, oder auf etwas, das an der Wand steht.
        const p = stoert > boden ? schiebe(f.x + r.nx * 0.05, f.y, f.z + r.nz * 0.05, RITT.stufe, nah) : f;
        f.y = stoert;
        if (p) { f.x = p.x; f.z = p.z; }
        if (bodenUnter(f.x, f.y, f.z, nah) < f.y - RITT.stufe) hebtAb(f, r, 'springt', r.nx * 2, r.nz * 2, 0); else Object.assign(r, { lage: 'boden', nx: 0, nz: 0, tempo: RITT.wand });
        f.absprungY = f.y;
        vorfaelle.push({ art: 'ritt', was: 'landet', wucht: 0 });
        return;
      }
      f.y = y;
      // Unter ihr hört die Wand auf, etwa an der Kante einer Tischplatte: Weiter hinab geht es nicht.
      if (!wandBei(f, f.y, { x: -r.nx, z: -r.nz }, nah)) f.y -= hin;
    }
    if (Math.abs(quer) > EPS) zurSeite(f, r, tx * Math.sign(quer), tz * Math.sign(quer), Math.abs(quer), nah);
    if (r.lage !== 'wand') return;
  }
  dreheZu(f, -r.nx, -r.nz, RITT.dreht * dt);
  f.absprungY = f.y;
  f.tempo = Math.hypot(f.x - von.x, f.y - von.y, f.z - von.z) / dt;
}
/** Über ihr ragt ein Brett aus der Wand, etwa eine Fensterbank: Kopfüber läuft sie darunter nach vorn und an seiner Kante weiter hinauf. Unter eine ganze Tischplatte nicht. */
function untenHerum(f: Lauffigur, r: Ritt, nah: readonly Flaeche[]): boolean {
  const k = nah.find((m) => !m.rund && Math.abs(unterkante(m) - H - f.y) < 0.1 && kreisGegen(f.x, f.z, R - 1e-3, m));
  if (!k) return false;
  const vorn = r.nx ? k.x + (r.nx * k.b) / 2 : k.z + (r.nz * k.t) / 2, weit = r.nx ? (vorn - f.x) * r.nx : (vorn - f.z) * r.nz, y = unterkante(k) - 0.3;
  if (Math.min(Math.abs(r.nx), Math.abs(r.nz)) > EPS || weit < 0 || weit > RITT.ueberhang) return false;
  const nach = { x: f.x + r.nx * (weit + R), y, z: f.z + r.nz * (weit + R) };
  for (let w = 0.3; w < weit + R; w += 0.3) if (steckt(f.x + r.nx * w, f.y, f.z + r.nz * w, nah)) return false;
  if (steckt(nach.x, f.y, nach.z, nah) || steckt(nach.x, y, nach.z, nah) || !wandBei(nach, y, { x: -r.nx, z: -r.nz }, nah, 0.3)) return false;
  const dauer = (weit + R + y - f.y) / RITT.wand;
  Object.assign(r, { lage: 'kante', rest: dauer, dauer, von: { x: f.x, y: f.y, z: f.z }, nach });
  return true;
}
/** An der Wand entlang, in eine Innenecke hinein auf die nächste und um eine Außenecke herum. */
function zurSeite(f: Lauffigur, r: Ritt, sx: number, sz: number, weg: number, nah: readonly Flaeche[]): void {
  const war = { x: f.x, z: f.z }, y0 = f.y, p = wohin(f, f.x + sx * weg, f.z + sz * weg, 0, nah);
  const kam = p ? (p.x - war.x) * sx + (p.z - war.z) * sz : 0;
  if (kam < weg * 0.5) {
    const w = wandBei(f, f.y, { x: sx, z: sz }, nah);
    if (w && passt(f, w.ort, nah) && davorFrei(w.ort, f.y, w, nah)) { r.nx = w.x; r.nz = w.z; setze(f, w.ort); return; }
  }
  if (!p) return;
  const halt = wandBei(p, f.y, { x: -r.nx, z: -r.nz }, nah);
  if (halt) {
    if (!passt(f, halt.ort, nah) || !davorFrei(halt.ort, f.y, halt, nah)) return;
    r.nx = halt.x; r.nz = halt.z;
    setze(f, halt.ort);
    return;
  }
  // Außen um die Ecke: ein Stück weiter und dann an die Seite, die vorher quer lag.
  const ecke = { x: p.x + sx * R * 0.6 - r.nx * (R + 0.12), z: p.z + sz * R * 0.6 - r.nz * (R + 0.12) }, w = wandBei(ecke, f.y, { x: -sx, z: -sz }, nah);
  if (w && passt(f, w.ort, nah) && davorFrei(w.ort, f.y, w, nah)) {
    // So schnell wie sonst auch: Um die Ecke ist es ein ganzes Stück.
    const d = Math.hypot(w.ort.x - war.x, w.ort.z - war.z), dauer = Math.max(0.05, d / RITT.wand);
    if (torhub(war, w.ort) !== 0) { r.nx = w.x; r.nz = w.z; setze(f, w.ort); return; }
    Object.assign(r, { lage: 'kante', rest: dauer, dauer, von: { ...war, y: f.y }, nach: { ...w.ort, y: f.y }, nx: w.x, nz: w.z });
    return;
  }
  Object.assign(f, war, { y: y0 });
}

function inDerLuft(f: Lauffigur, r: Ritt, lenkung: Punkt, nah: readonly Flaeche[], dt: number, vorfaelle: Rittbuch): void {
  const gas = Math.hypot(lenkung.x, lenkung.z);
  if (r.lage === 'springt' && f.vy < 0 && f.absprungY - f.y > RITT.flattertAb) { r.lage = 'segelt'; vorfaelle.push({ art: 'ritt', was: 'segelt', wucht: 0 }); }
  const segelt = r.lage === 'segelt';
  if (segelt) {
    // Mit offenen Flügeln: Sie sinkt langsam und lässt sich lenken, ganz stehen bleibt sie nie.
    f.vy = f.vy < -RITT.sinkt ? naehere(f.vy, -RITT.sinkt, 40 * dt) : Math.max(-RITT.sinkt, f.vy - RITT.schwerkraft * 0.6 * dt);
    if (gas > 0) dreheZu(f, lenkung.x, lenkung.z, RITT.kurve * dt);
    r.tempo = naehere(r.tempo, RITT.segelt * (gas > 0 ? 0.55 + 0.45 * gas : 0.4), 12 * dt);
    f.vx = Math.sin(f.winkel) * r.tempo;
    f.vz = Math.cos(f.winkel) * r.tempo;
  } else {
    f.vy -= RITT.schwerkraft * dt;
    if (gas > 0) { dreheZu(f, lenkung.x, lenkung.z, RITT.dreht * dt); f.vx = naehere(f.vx, lenkung.x * RITT.tempo, 25 * dt); f.vz = naehere(f.vz, lenkung.z * RITT.tempo, 25 * dt); }
    r.tempo = Math.min(RITT.tempo, Math.hypot(f.vx, f.vz));
  }
  const stuecke = Math.max(1, Math.ceil((Math.max(Math.hypot(f.vx, f.vz), Math.abs(f.vy)) * dt) / STUECK)), h = dt / stuecke;
  for (let i = 0; i < stuecke; i++) {
    const war = { x: f.x, z: f.z }, p = wohin(f, f.x + f.vx * h, f.z + f.vz * h, 0.05, nah);
    if (p) setze(f, p);
    const wollte = Math.hypot(f.vx, f.vz) * h, kam = Math.hypot(f.x - war.x, f.z - war.z);
    if (wollte > EPS && kam < wollte * 0.5 && gas > 0.3 && (segelt || f.vy < 1)) {
      const w = wandBei(f, f.y, { x: lenkung.x / gas, z: lenkung.z / gas }, nah, 1);
      if (w && davorFrei(w.ort, f.y, w, nah) && passt(f, w.ort, nah)) { andieWand(f, r, w, vorfaelle); f.absprungY = f.y; return; }
    }
    let y = f.y + f.vy * h;
    if (y > f.y) {
      for (const k of nah) { const u = unterkante(k) - H; if (u >= f.y - EPS && u < y && kreisGegen(f.x, f.z, R - 1e-3, k)) { y = Math.max(f.y, u); f.vy = 0; } }
      f.y = Math.min(y, RITT.decke);
      continue;
    }
    const boden = bodenUnter(f.x, f.y + 0.05, f.z, nah);
    if (y > boden) {
      f.y = y;
      continue;
    }
    const wucht = -f.vy;
    f.y = f.absprungY = boden;
    // Ragt sie noch in etwas hinein, rutscht sie davon herunter.
    const q = schiebe(f.x, f.y, f.z, RITT.stufe, nah);
    if (q) setze(f, q);
    Object.assign(f, { vx: 0, vz: 0, vy: 0 });
    Object.assign(r, { lage: 'boden', nx: 0, nz: 0 });
    vorfaelle.push({ art: 'ritt', was: 'landet', wucht });
    return;
  }
}

/** `los`: Der Sprungknopf kam eben herunter. An der Wand lässt sie damit los und segelt. */
export function reite(f: Lauffigur, r: Ritt, lenkung: Punkt, los: boolean, fest: readonly Flaeche[], dinge: readonly DingStand[], dt: number, vorfaelle: Rittbuch): void {
  const von = { x: f.x, y: f.y, z: f.z }, nah = rittkoerper(fest, dinge, f), zaehle = (): void => { r.rest = r.rest - dt < EPS ? 0 : r.rest - dt; };
  switch (r.lage) {
    case 'steigt': {
      zaehle();
      const t = klemme((1 - r.rest / r.dauer - RITT.duckt) / (1 - RITT.duckt), 0, 1), a = r.von!, b = r.nach!;
      Object.assign(f, { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, y: a.y + (b.y - a.y) * t, absprungY: b.y });
      if (r.rest > 0) return;
      const p = schiebe(b.x, b.y, b.z, RITT.stufe, nah);
      if (p) Object.assign(f, p);
      Object.assign(r, { lage: 'boden', von: null, nach: null, tempo: 0 });
      f.tempo = 0;
      return;
    }
    case 'kante': {
      zaehle();
      const t = 1 - r.rest / r.dauer, a = r.von!, b = r.nach!, eben = Math.abs(b.y - a.y) < 0.01, /** Auf etwas hinauf geht es erst hoch und dann hinüber, an eine Wand umgekehrt. */ hinauf = !r.nx && !r.nz, hoch = eben ? 1 : hinauf ? Math.min(1, t / 0.65) : Math.max(0, (t - 0.35) / 0.65), quer = eben ? t : hinauf ? Math.max(0, (t - 0.35) / 0.65) : Math.min(1, t / 0.65);
      Object.assign(f, { x: a.x + (b.x - a.x) * quer, y: a.y + (b.y - a.y) * hoch, z: a.z + (b.z - a.z) * quer, tempo: RITT.wand });
      if (r.nx || r.nz) dreheZu(f, -r.nx, -r.nz, 2 * RITT.dreht * dt);
      f.absprungY = f.y;
      if (r.rest > 0) return;
      Object.assign(r, { lage: r.nx || r.nz ? 'wand' : 'boden', von: null, nach: null, tempo: RITT.wand });
      return;
    }
    case 'hinaus': {
      f.tempo = r.tempo = 0;
      const { n } = RITTAUSGAENGE[r.ausgang!]!;
      dreheZu(f, -n.x, -n.z, RITT.dreht * dt);
      return;
    }
    case 'boden': rennt(f, r, lenkung, nah, dt, vorfaelle); f.tempo = Math.hypot(f.x - von.x, f.z - von.z) / dt; return;
    case 'wand': {
      // Das Möbel, an dem sie hing, kann eben weggenommen worden sein.
      if (los || !wandBei(f, f.y, { x: -r.nx, z: -r.nz }, nah)) {
        f.winkel = Math.atan2(r.nx, r.nz);
        r.tempo = RITT.stoesst;
        hebtAb(f, r, 'segelt', r.nx * RITT.stoesst, r.nz * RITT.stoesst, RITT.hochAb);
        vorfaelle.push({ art: 'ritt', was: 'segelt', wucht: 0 });
        return;
      }
      anDerWand(f, r, lenkung, nah, dt, vorfaelle);
      return;
    }
    default: inDerLuft(f, r, lenkung, nah, dt, vorfaelle); f.tempo = Math.hypot(f.x - von.x, f.z - von.z) / dt;
  }
}
/** Fest auf etwas, am Boden oder auf einem Schrank: Nur dann steigt man ab. */
export const rittSteht = (r: Pick<Ritt, 'lage'>): boolean => r.lage === 'boden';
/** Dort läuft sie, in dem ihr Reiter gerade erst springt. */
export const tierort = (f: Punkt3 & { ritt: Ritt | null }): Punkt3 => (f.ritt?.lage === 'steigt' ? f.ritt.nach! : f);
