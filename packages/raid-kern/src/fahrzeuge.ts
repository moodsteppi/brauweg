// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/gemeinsam/fahrzeuge.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Fahrbare Autos (12.12. abends, Robin nach dem Test mit Tom: „Map ist riesig“).
// Ein Auto ist ein eigenes Ding im Raum; wer am Steuer sitzt, dessen Körper IST das Auto (x, y, Kurs, Tempo) – so laufen
// Vorhersage und Abgleich des Fahrers über denselben Weg wie das Laufen, und der Server kopiert danach nur in den Fuhrpark.
// Mitfahrer sitzen fest auf ihrem Platz und dürfen schießen, der Fahrer nicht.
import type { Absicht, Koerper } from './bewegung.js';
import type { Grundrisse } from './kollision.js';
import type { Wegenetz } from './wegnetz.js';
import type { Autoplatz } from './parkplaetze.js';
import { NUR_WAENDE, rammen, type Stoss } from './rammen.js';

export const FZ = {
  /** Höchsttempo m/s (~80 km/h), im Boost ~130 km/h, rückwärts ~25 km/h */
  VMAX: 22, BOOST: 36, RUECK: 7,
  /** 22.12. (Tom: „nicht nur die Höchstgeschwindigkeit, sondern einen Kick und dann Boost“): Rennen-Taste zündet. Erst der Kick – STOSS m/s
   *  sofort, dann KICK Sekunden lang KICK_GAS m/s² –, danach SCHUB m/s² bis BOOST. Der Vorrat (0–1) reicht für LEER Sekunden und füllt sich
   *  in VOLL Sekunden, solange die Taste los ist; unter ZUENDEN zündet nichts */
  STOSS: 2.5, KICK: 0.45, KICK_GAS: 24, SCHUB: 11, LEER: 3.6, VOLL: 6.5, ZUENDEN: 0.22,
  /** Gas m/s², Bremse, Rollen ohne Gas */
  GAS: 8, BREMSE: 20, ROLL: 2.5,
  /** Lenkung rad/s bei mittlerem Tempo */
  LENK: 1.9,
  /** drei Kreise längs der Achse: Mitte und ±ACHSE, Radius */
  RADIUS: 0.9, ACHSE: 1.3,
  SITZE: 4,
  /** Einsteigen bis zu diesem Abstand zur Wagenmitte */
  REICHWEITE: 3.2,
  /** ab diesem Tempo fallen Zombies um, die das Auto vorn erwischt */
  UMFAHREN: 5,
  /** 12.12. spät (Robin: Video „A city you can blow up“): Lebenspunkte; bei 0 brennt der Wagen BRENNT s, dann explodiert er –
   *  Schaden im Umkreis BUMM_R m (Zombies BUMM_Z, Spieler BUMM_S, linear zur Mitte), danach Wrack */
  LP: 160, BRENNT: 3.5, BUMM_R: 7, BUMM_Z: 260, BUMM_S: 95,
};

/** Driften (22.12., Wunsch Tom): Leertaste (Handbremse) halten und lenken. Das Heck bricht aus, der Wagen rutscht quer weiter; Haftung zieht die
 *  Fahrtrichtung dem Bug nach. Wer losläßt, fängt ihn wieder ein. Der Querlauf steckt allein in vx/vy – die Vorhersage braucht also kein neues Feld.
 *  AB m/s Mindesttempo; GRIFF/FANG m/s² Haftung quer mit und ohne Handbremse; LENK Faktor aufs Lenken; WINKEL größter Driftwinkel (rad);
 *  VERLUST Anteil der Querkraft, der Tempo kostet; HAND m/s² Bremse ohne Gas; LADEN Sekunden, in denen ein satter Drift den Boost füllt */
export const DRIFT = { AB: 5, GRIFF: 17, FANG: 30, LENK: 2.6, WINKEL: 1.0, VERLUST: 0.5, HAND: 6, LADEN: 4.5, RICHTEN: 1.6 };

/** Karosserieformen (22.12.): Maße in m – Bild, Kollision und Treffer nutzen dieselben. sitzL: so weit sitzen alle weiter vorn als im
 *  Steilheck (Transporter: über der Vorderachse) */
export const FORMEN = [
  { name: 'Steilheck', lang: 4.25, breit: 1.8, hoch: 1.47, radstand: 2.62, spur: 1.54, rad: 0.32, sitzL: 0 },
  { name: 'Kombi', lang: 4.65, breit: 1.82, hoch: 1.49, radstand: 2.7, spur: 1.55, rad: 0.33, sitzL: 0 },
  { name: 'Limousine', lang: 4.7, breit: 1.82, hoch: 1.44, radstand: 2.75, spur: 1.56, rad: 0.33, sitzL: 0 },
  { name: 'Geländewagen', lang: 4.5, breit: 1.88, hoch: 1.68, radstand: 2.68, spur: 1.6, rad: 0.36, sitzL: 0 },
  { name: 'Transporter', lang: 5.3, breit: 2.0, hoch: 2.2, radstand: 3.2, spur: 1.7, rad: 0.35, sitzL: 1.0 },
  { name: 'Kleinstwagen', lang: 3.6, breit: 1.65, hoch: 1.49, radstand: 2.42, spur: 1.43, rad: 0.3, sitzL: 0 },
] as const;
/** Zahl der Lackfarben (Palette im Client, autobild/lack.ts) */
export const FARBEN = 10;

export interface Fahrzeug {
  id: number; x: number; y: number; z: number; kurs: number; tempo: number;
  /** Form (0 Kleinwagen) und Lackfarbe (Index) */
  form: number; farbe: number;
  /** Teilnehmer-Id je Platz, -1 frei; Platz 0 = Fahrer */
  sitze: number[];
  /** Lebenspunkte, Sekunden bis zur Explosion (0 = brennt nicht), Wrack (nicht mehr nutzbar), wer zuletzt getroffen hat */
  lp: number; brennt: number; wrack: boolean; zuletzt?: number;
  /** von Anfang an kaputt (22.12.): steht verrottet da, fährt nicht, brennt nicht */
  kaputt?: boolean;
  /** weicht vom Anfangsstand ab (parkplaetze.ts) – nur solche Wagen gehen durchs Netz */
  bewegt?: boolean;
  /** Boost und Lenkung des Fahrers, für Bild und Vorhersage */
  schub?: Schub; lenk?: number;
  /** Querlauf im Drift in m/s, rechts + (nur mit Fahrer) */
  quer?: number;
  /** Dellen ringsum (rammen.ts: acht Zonen zu je 0–7), weggestoßen (rutscht gerade), Ruhe nach dem letzten Wandkratzer in s */
  dellen?: number; stoss?: Stoss; kratz?: number;
}

/** Boost: Vorrat 0–1, zündet gerade, Rest des Kicks in s */
export interface Schub { v: number; an: boolean; k: number }

/** Zustand fürs Netz: 0 heil, 1 angeschlagen (unter 50 %, raucht), 2 brennt, 3 ausgebrannt, 4 von Anfang an kaputt */
export const fzZustand = (f: Fahrzeug) => f.kaputt ? 4 : f.wrack ? 3 : f.brennt > 0 ? 2 : f.lp < FZ.LP * 0.5 ? 1 : 0;

/** Netz: id, x, y, z, kurs, tempo, form, farbe, sitz0 (Fahrer), sitz1, sitz2, sitz3, zustand (fzZustand),
 *  boost (0 aus, 0,6 Schub, bis 1 im Kick), lenkung −1…1 (rechts +), Boost-Vorrat 0–1,
 *  dellen, lebenspunkte 0–1, stoß vx, vy, drehung (0, solange ihn niemand weggestoßen hat), querlauf im Drift m/s (rechts +) */
export type FahrzeugZeile = [number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number];
/** Schub aus einer Zeile zurücklesen (Vorhersage des Fahrers) */
export const schubAus = (z: FahrzeugZeile): Schub => ({ v: z[15] ?? 1, an: (z[13] ?? 0) > 0, k: Math.max(0, ((z[13] ?? 0) - 0.6) / 0.4) * FZ.KICK });
export const schubBild = (s?: Schub) => s?.an ? 0.6 + 0.4 * (s.k / FZ.KICK) : 0;

export function fahrzeugZeile(f: Fahrzeug): FahrzeugZeile {
  const r = (v: number) => Math.round(v * 100) / 100;
  return [f.id, r(f.x), r(f.y), r(f.z), Math.round(f.kurs * 1000) / 1000, r(f.tempo), f.form, f.farbe, f.sitze[0], f.sitze[1], f.sitze[2], f.sitze[3], fzZustand(f), r(schubBild(f.schub)), r(f.lenk ?? 0), r(f.schub?.v ?? 1), f.dellen ?? 0, r(f.lp / FZ.LP), r(f.stoss?.vx ?? 0), r(f.stoss?.vy ?? 0), r(f.stoss?.w ?? 0), r(f.quer ?? 0)];
}

/** Sitzplätze relativ zur Wagenmitte (längs, quer rechts +): Fahrer links vorn (Rechtsverkehr), Beifahrer, zwei hinten */
export const SITZ: [number, number][] = [[0.15, -0.3], [0.15, 0.3], [-0.75, -0.3], [-0.75, 0.3]];

export function sitzPunkt(f: { x: number; y: number; kurs: number; form?: number }, platz: number) {
  const [l0, q] = SITZ[platz] ?? SITZ[0], l = l0 + (FORMEN[f.form ?? 0]?.sitzL ?? 0);
  const nx = Math.sin(f.kurs), ny = Math.cos(f.kurs);
  // rechts von der Fahrtrichtung: (ny, -nx)
  return { x: f.x + nx * l + ny * q, y: f.y + ny * l - nx * q };
}

/** Ein Takt am Steuer: Gas/Bremse aus „vor“, Lenken aus „seit“ (nicht aus dem Blick – die Kamera schaut frei). Gibt die Wucht
 *  eines Aufpralls zurück (m/s verlorenes Tempo), 0 ohne. */
export function fahren(k: Koerper, a: Absicht, dt: number, welt: Grundrisse, hoehe: (x: number, y: number) => number, team = -1): number {
  k.blick = a.blick;
  let kurs = k.kurs ?? 0;
  let nx = Math.sin(kurs), ny = Math.cos(kurs);
  let v = k.vx * nx + k.vy * ny, quer = k.vx * ny - k.vy * nx;
  // Handbremse oder noch quer unterwegs? Unter 0,4 m/s gilt wieder: der Wagen fährt, wohin der Bug zeigt
  const hand = (a.springen || !!a.rutschen) && v > DRIFT.AB, driftet = hand || Math.abs(quer) > 0.4; if (!driftet) quer = 0;
  const gas = Math.max(-1, Math.min(1, a.vor));
  // Boost: zündet beim Drücken, solange genug Vorrat da ist; Loslassen oder leer beendet ihn
  const b = k.schub ?? (k.schub = { v: 1, an: false, k: 0 });
  if (!a.rennen || gas < -0.05) { b.an = false; b.k = 0; if (!a.rennen) b.v = Math.min(1, b.v + dt / FZ.VOLL); }
  else if (!b.an && b.v >= FZ.ZUENDEN && gas > 0.05 && v > -0.5) { b.an = true; b.k = FZ.KICK; b.v -= 0.1; v = Math.max(0, v) + FZ.STOSS; }
  if (b.an) { b.v -= dt / FZ.LEER; if (b.v <= 0) { b.v = 0; b.an = false; b.k = 0; } }
  const motor = k.motor ?? 1, vmax = (b.an ? FZ.BOOST : FZ.VMAX) * motor; // angeschlagen läuft er schlechter
  if (gas > 0.05) {
    // im Kick volle Kraft bis fast zum Ende, sonst weniger, je schneller er schon ist
    const kraft = b.an ? (b.k > 0 ? FZ.KICK_GAS : FZ.SCHUB) * motor : FZ.GAS * motor, abnahme = b.k > 0 ? 0.35 : 0.6;
    if (v < -0.3) v = Math.min(0, v + FZ.BREMSE * gas * dt);
    else v = Math.min(Math.max(v, vmax), v + kraft * gas * dt * (1 - abnahme * Math.max(0, v) / vmax));
  } else if (gas < -0.05) {
    if (v > 0.3) v = Math.max(0, v + FZ.BREMSE * gas * dt);
    else v = Math.max(-FZ.RUECK, v + 5 * gas * dt);
  } else {
    const r = FZ.ROLL * dt; v = Math.abs(v) <= r ? 0 : v - Math.sign(v) * r;
  }
  b.k = Math.max(0, b.k - dt);
  if (v > vmax) v = Math.max(vmax, v - 5 * dt); // Boost zu Ende: Schwung mitnehmen, sanft herunter
  if (hand && gas <= 0.05) v = Math.max(0, v - DRIFT.HAND * dt);
  // Lenken: im Stand nichts, bis ~4 m/s zunehmend, bei hohem Tempo weniger (sonst kippt man um die Ecke); rückwärts umgekehrt
  const seit = Math.max(-1, Math.min(1, a.seit));
  let dreh = seit * FZ.LENK * Math.min(1, Math.abs(v) / 4) / (1 + Math.abs(v) / 28) * Math.sign(v);
  if (driftet && v > 0) {
    // Driftwinkel: + heißt, der Bug zeigt weiter rechts als die Fahrt. Weiter eindrehen geht nur bis WINKEL, Gegenlenken immer
    const winkel = Math.atan2(-quer, v);
    dreh *= DRIFT.LENK; if (dreh * winkel > 0) dreh *= Math.max(0, 1 - Math.abs(winkel) / DRIFT.WINKEL);
    if (!hand) dreh -= winkel * DRIFT.RICHTEN; // losgelassen richtet er sich von selbst wieder auf
    if (!b.an) b.v = Math.min(1, b.v + dt / DRIFT.LADEN * Math.min(1, Math.abs(winkel) / 0.5));
  }
  if (driftet) {
    // der Bug dreht, die Fahrt läuft weiter: Geschwindigkeit ins neue Wagenkreuz umrechnen, dann zieht die Haftung sie nach
    const c = Math.cos(dreh * dt), s = Math.sin(dreh * dt), v0 = v; v = v0 * c + quer * s; quer = quer * c - v0 * s;
    const t0 = Math.hypot(v, quer), weg = Math.min(Math.abs(quer), (hand ? DRIFT.GRIFF : DRIFT.FANG) * dt);
    if (t0 > 1e-3) { const t1 = Math.max(0, t0 - weg * DRIFT.VERLUST * Math.abs(quer) / t0); quer -= Math.sign(quer) * weg; if (Math.abs(quer) > t1) quer = Math.sign(quer) * t1; v = (v < 0 ? -1 : 1) * Math.sqrt(Math.max(0, t1 * t1 - quer * quer)); }
  }
  kurs += dreh * dt;
  kurs = Math.atan2(Math.sin(kurs), Math.cos(kurs));
  nx = Math.sin(kurs); ny = Math.cos(kurs);
  const sx = (nx * v + ny * quer) * dt, sy = (ny * v - nx * quer) * dt, x0 = k.x, y0 = k.y;
  const fuss = k.z + 0.1, form = FORMEN[k.form ?? 0] ?? FORMEN[0], radius = form.breit / 2, achse = form.lang / 2 - radius, ich = k.fz ?? -1;
  welt.schieben(k, sx, sy, radius, fuss, team, 0, NUR_WAENDE); // Wände halten auf; Autos und Gegenstände rechnet rammen()
  // Bug und Heck: herausdrücken und die Korrektur auf die Mitte übertragen (starrer Wagen aus drei Kreisen)
  for (let n = 0; n < 2; n++) for (const s of [achse, -achse]) {
    const q = { x: k.x + nx * s, y: k.y + ny * s }, qx = q.x, qy = q.y;
    welt.schieben(q, 0, 0, radius, fuss, team, 0, NUR_WAENDE);
    k.x += q.x - qx; k.y += q.y - qy;
  }
  const soll = Math.hypot(sx, sy), gefahren = soll > 0 ? ((k.x - x0) * sx + (k.y - y0) * sy) / soll : 0;
  let rumms = 0;
  if (soll > 1e-4) {
    // an der Wand: Tempo nach dem tatsächlich zurückgelegten Weg; harter Aufprall, wenn mehr als ein Drittel fehlt
    const anteil = Math.max(0, Math.min(1, gefahren / soll));
    if (anteil < 0.67 && soll / dt > 3) rumms = (soll / dt) * (1 - anteil);
    const bleibt = anteil < 0.67 ? Math.max(0.15, anteil * 0.6) : anteil; v *= bleibt; quer *= bleibt;
  }
  // Wand: Ort des Aufpralls für die Delle; schräg an der Wand entlang dreht sie ihn in ihre Richtung
  const hx = k.x - x0 - sx, hy = k.y - y0 - sy, h = Math.hypot(hx, hy);
  if (h > 1e-3) {
    const wx = hx / h, wy = hy / h, vorn = driftet ? (nx * wx + ny * wy > 0 ? -1 : 1) : v < 0 ? -1 : 1; // im Drift schlägt meist das Heck an
    if (rumms > 0) (k.stoesse ??= []).push({ id: ich, gegen: -1, wucht: rumms, x: k.x + nx * achse * vorn - wx * radius, y: k.y + ny * achse * vorn - wy * radius });
    else if (Math.abs(v) > 2) {
      const q = (nx * wx + ny * wy) * vorn, seite = Math.sign(ny * wx - nx * wy) * vorn; // q < 0: er zieht noch in die Wand
      if (q < 0) { kurs += seite * Math.min(0.09, -q * 0.35); if (-q * Math.abs(v) > 2.2) (k.stoesse ??= []).push({ id: ich, gegen: -2, wucht: -q * Math.abs(v), x: k.x + nx * achse * 0.6 * vorn - wx * radius, y: k.y + ny * achse * 0.6 * vorn - wy * radius }); }
    }
  }
  k.kurs = kurs; k.vz = 0;
  [v, quer] = rammen(k, v, driftet ? quer : 0, x0, y0, form.lang / 2, form.breit / 2, form.hoch, welt, hoehe); if (!driftet) quer = 0;
  kurs = k.kurs = Math.atan2(Math.sin(k.kurs), Math.cos(k.kurs)); nx = Math.sin(kurs); ny = Math.cos(kurs);
  k.vx = nx * v + ny * quer; k.vy = ny * v - nx * quer;
  k.z = hoehe(k.x, k.y); k.amBoden = true;
  return rumms;
}

/** Fuhrpark verteilen: Wegknoten mit Platz für ein Auto (3,2 m quer beidseitig, 6 m längs frei), mindestens `abstand` auseinander.
 *  Deterministisch aus dem Zufall des Raums, damit Server und Offline gleich verteilen. */
export function fuhrparkVerteilen(welt: Grundrisse, wege: Wegenetz, hoehe: (x: number, y: number) => number, zufall: () => number,
  gebiet: readonly [number, number, number, number], anzahl: number, abstand: number, start?: { x: number; y: number }): Fahrzeug[] {
  const aus: Fahrzeug[] = [];
  const n = wege.x.length;
  const [gx0, gy0, gx1, gy1] = gebiet;
  // zwei Autos in Startnähe (40–90 m), damit man eins findet; dann übers Gebiet
  const kandidaten: number[] = [];
  for (let i = 0; i < n * 3 && kandidaten.length < n; i++) kandidaten.push(Math.floor(zufall() * n));
  if (start) kandidaten.sort((a, b) => {
    const da = Math.hypot(wege.x[a] - start.x, wege.y[a] - start.y), db = Math.hypot(wege.x[b] - start.x, wege.y[b] - start.y);
    const na = da > 40 && da < 90 ? 0 : 1, nb = db > 40 && db < 90 ? 0 : 1;
    return na - nb;
  });
  let nahe = 0;
  for (const i of kandidaten) {
    if (aus.length >= anzahl) break;
    const x = wege.x[i], y = wege.y[i];
    if (x < gx0 + 20 || x > gx1 - 20 || y < gy0 + 20 || y > gy1 - 20) continue;
    if (start && nahe < 2) { const d = Math.hypot(x - start.x, y - start.y); if (d < 40 || d > 90) continue; }
    if (aus.some((f) => Math.hypot(f.x - x, f.y - y) < (start && nahe < 2 ? 25 : abstand))) continue;
    const nb = wege.nachbarn[i];
    if (!nb?.length) continue;
    const j = nb[Math.floor(zufall() * nb.length)];
    const dx = wege.x[j] - x, dy = wege.y[j] - y, l = Math.hypot(dx, dy);
    if (l < 3) continue;
    const ux = dx / l, uy = dy / l, z = hoehe(x, y) + 0.5;
    // längs der Straße ein Stück weiter (nicht mitten auf der Kreuzung), dann prüfen
    const cx = x + ux * Math.min(4, l / 2), cy = y + uy * Math.min(4, l / 2);
    const frei = (ax: number, ay: number) => welt.strahl(cx, cy, cx + ax, cy + ay, z) >= 0.999;
    if (!frei(-uy * 3.2, ux * 3.2) || !frei(uy * 3.2, -ux * 3.2) || !frei(ux * 6, uy * 6) || !frei(-ux * 6, -uy * 6)) continue;
    // am rechten Rand abstellen (1,4 m neben der Mitte), leicht schräg
    const sx = cx + uy * 1.4, sy = cy - ux * 1.4;
    aus.push({ id: aus.length, x: sx, y: sy, z: hoehe(sx, sy), kurs: Math.atan2(ux, uy) + (zufall() - 0.5) * 0.25, tempo: 0, form: 0, farbe: Math.floor(zufall() * 6), sitze: [-1, -1, -1, -1], lp: FZ.LP, brennt: 0, wrack: false });
    if (start && nahe < 2) nahe++;
  }
  return aus;
}

/** Fahrzeuge aus den festen Plätzen der Welt (parkplaetze.ts); Index = Id */
export function fuhrparkAus(plaetze: readonly Autoplatz[]): Fahrzeug[] {
  return plaetze.map((a, id) => ({ id, x: a.x, y: a.y, z: a.z, kurs: a.kurs, tempo: 0, form: a.form, farbe: a.farbe, sitze: [-1, -1, -1, -1], lp: a.kaputt ? 0 : FZ.LP, brennt: 0, wrack: a.kaputt, kaputt: a.kaputt }));
}

/** Aussteigen: Tür auf der Seite des Platzes, sonst andere Seite, sonst hinten, sonst vorn – der erste freie Punkt */
export function ausstiegsPunkt(f: Fahrzeug, platz: number, welt: Grundrisse, hoehe: (x: number, y: number) => number) {
  const nx = Math.sin(f.kurs), ny = Math.cos(f.kurs);
  const rechts = (SITZ[platz] ?? SITZ[0])[1] > 0 ? 1 : -1;
  const z = hoehe(f.x, f.y) + 0.5;
  for (const [l, q] of [[0, 1.8 * rechts], [0, -1.8 * rechts], [-3.2, 0], [3.2, 0]]) {
    const px = f.x + nx * l + ny * q, py = f.y + ny * l - nx * q;
    if (welt.strahl(f.x, f.y, px, py, z) >= 0.999) return { x: px, y: py };
  }
  return { x: f.x, y: f.y };
}
