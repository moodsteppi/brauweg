// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/gemeinsam/fahrzeuge.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Fahrbare Autos (12.12. abends, Robin nach dem Test mit Tom: „Map ist riesig“).
// Ein Auto ist ein eigenes Ding im Raum; wer am Steuer sitzt, dessen Körper IST das Auto (x, y, Kurs, Tempo) – so laufen
// Vorhersage und Abgleich des Fahrers über denselben Weg wie das Laufen, und der Server kopiert danach nur in den Fuhrpark.
// Mitfahrer sitzen fest auf ihrem Platz und dürfen schießen, der Fahrer nicht.
import type { Absicht, Koerper } from './bewegung.js';
import type { Grundrisse } from './kollision.js';
import type { Wegenetz } from './wegnetz.js';

export const FZ = {
  /** Höchsttempo m/s (~80 km/h), mit Rennen-Taste ~97 km/h, rückwärts ~25 km/h */
  VMAX: 22, BOOST: 27, RUECK: 7,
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

export interface Fahrzeug {
  id: number; x: number; y: number; z: number; kurs: number; tempo: number;
  /** Form (0 Kleinwagen) und Lackfarbe (Index) */
  form: number; farbe: number;
  /** Teilnehmer-Id je Platz, -1 frei; Platz 0 = Fahrer */
  sitze: number[];
  /** Lebenspunkte, Sekunden bis zur Explosion (0 = brennt nicht), Wrack (nicht mehr nutzbar), wer zuletzt getroffen hat */
  lp: number; brennt: number; wrack: boolean; zuletzt?: number;
}

/** Zustand fürs Netz: 0 heil, 1 angeschlagen (unter 50 %, raucht), 2 brennt, 3 Wrack */
export const fzZustand = (f: Fahrzeug) => f.wrack ? 3 : f.brennt > 0 ? 2 : f.lp < FZ.LP * 0.5 ? 1 : 0;

/** Netz: id, x, y, z, kurs, tempo, form, farbe, sitz0 (Fahrer), sitz1, sitz2, sitz3, zustand (fzZustand) */
export type FahrzeugZeile = [number, number, number, number, number, number, number, number, number, number, number, number, number];

export function fahrzeugZeile(f: Fahrzeug): FahrzeugZeile {
  const r = (v: number) => Math.round(v * 100) / 100;
  return [f.id, r(f.x), r(f.y), r(f.z), Math.round(f.kurs * 1000) / 1000, r(f.tempo), f.form, f.farbe, f.sitze[0], f.sitze[1], f.sitze[2], f.sitze[3], fzZustand(f)];
}

/** Sitzplätze relativ zur Wagenmitte (längs, quer rechts +): Fahrer links vorn (Rechtsverkehr), Beifahrer, zwei hinten */
export const SITZ: [number, number][] = [[0.15, -0.3], [0.15, 0.3], [-0.75, -0.3], [-0.75, 0.3]];

export function sitzPunkt(f: { x: number; y: number; kurs: number }, platz: number) {
  const [l, q] = SITZ[platz] ?? SITZ[0];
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
  let v = k.vx * nx + k.vy * ny;
  const gas = Math.max(-1, Math.min(1, a.vor));
  const vmax = a.rennen ? FZ.BOOST : FZ.VMAX;
  if (gas > 0.05) {
    if (v < -0.3) v = Math.min(0, v + FZ.BREMSE * gas * dt);
    else v = Math.min(Math.max(v, vmax), v + FZ.GAS * gas * dt * (1 - 0.6 * Math.max(0, v) / vmax));
  } else if (gas < -0.05) {
    if (v > 0.3) v = Math.max(0, v + FZ.BREMSE * gas * dt);
    else v = Math.max(-FZ.RUECK, v + 5 * gas * dt);
  } else {
    const r = FZ.ROLL * dt; v = Math.abs(v) <= r ? 0 : v - Math.sign(v) * r;
  }
  if (v > vmax) v = Math.max(vmax, v - FZ.BREMSE * 0.5 * dt); // Rennen losgelassen: sanft herunter
  // Lenken: im Stand nichts, bis ~4 m/s zunehmend, bei hohem Tempo weniger (sonst kippt man um die Ecke); rückwärts umgekehrt
  const seit = Math.max(-1, Math.min(1, a.seit));
  kurs += seit * FZ.LENK * Math.min(1, Math.abs(v) / 4) / (1 + Math.abs(v) / 28) * Math.sign(v) * dt;
  kurs = Math.atan2(Math.sin(kurs), Math.cos(kurs));
  nx = Math.sin(kurs); ny = Math.cos(kurs);
  const sx = nx * v * dt, sy = ny * v * dt, x0 = k.x, y0 = k.y;
  const fuss = k.z + 0.1;
  welt.schieben(k, sx, sy, FZ.RADIUS, fuss, team);
  // Bug und Heck: herausdrücken und die Korrektur auf die Mitte übertragen (starrer Wagen aus drei Kreisen)
  for (let n = 0; n < 2; n++) for (const s of [FZ.ACHSE, -FZ.ACHSE]) {
    const q = { x: k.x + nx * s, y: k.y + ny * s }, qx = q.x, qy = q.y;
    welt.schieben(q, 0, 0, FZ.RADIUS, fuss, team);
    k.x += q.x - qx; k.y += q.y - qy;
  }
  const gefahren = ((k.x - x0) * nx + (k.y - y0) * ny);
  const soll = v * dt;
  let rumms = 0;
  if (Math.abs(soll) > 1e-4) {
    // an der Wand: Tempo nach dem tatsächlich zurückgelegten Weg längs; harter Aufprall, wenn mehr als ein Drittel fehlt
    const anteil = Math.max(0, Math.min(1, gefahren / soll));
    if (anteil < 0.67 && Math.abs(v) > 3) rumms = Math.abs(v) * (1 - anteil);
    v *= anteil < 0.67 ? Math.max(0.15, anteil * 0.6) : anteil;
  }
  k.vx = nx * v; k.vy = ny * v; k.vz = 0;
  k.kurs = kurs;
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
