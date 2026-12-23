// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/gemeinsam/rammen.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Rammen (22.12., Tom: „andere Autos und Objekte anfahren und damit wegstoßen, danach deformiert, und das Auto selbst bekommt Dellen und Schaden“).
// Autos stoßen sich mit Masse und Drehung an, rutschen weg und schieben weitere mit. Laternen, Bänke, Eimer, Fahrradständer reißen ab.
// Der Fahrer läuft durch die Vorhersage: Server und Client rechnen hier dasselbe, daher kein Zufall und kein Zustand außerhalb von
// `welt` (Stöße) und `k` (Fahrer). Der Client setzt bei jedem Stand auf die Lage des Servers zurück und spielt seine Eingaben erneut ab.
import type { Koerper } from './bewegung.js';
import type { AutoKasten, Grundrisse } from './kollision.js';
import type { Paket } from './kachelformat.js';

/** Kästen ab dieser Nummer sind Gegenstände (Index = Nummer − GEGENSTAND), darunter Autos */
export const GEGENSTAND = 100000;
/** als ohneAuto in schieben(): nur Wände, keine Kästen */
export const NUR_WAENDE = -2;

export const RAMM = {
  /** Rückprall; so viel schwerer wirkt der Wagen am Steuer (er soll durchkommen, nicht hängen bleiben) */
  PRALL: 0.22, SCHUB: 1.9,
  /** Bremsung weggestoßener Wagen: rollend, quer rutschend, auf Felgen; Drehung */
  ROLL: 3.2, QUER: 7.5, FELGE: 7, DREH: 2.0,
  /** unter diesem Tempo hält ein Gegenstand den Wagen auf */
  ABREISSEN: 2.2,
  /** Dellen: Stufen je Richtung, erste Stufe ab diesem Tempo, je Stufe so viele m/s */
  STUFEN: 7, DELLE_AB: 2.5, DELLE_JE: 1.9,
};

/** Bewegung eines weggestoßenen Wagens: m/s in der Ebene, Drehung rad/s (im Uhrzeigersinn wie der Kurs) */
export interface Stoss { vx: number; vy: number; w: number }
/** ein Aufprall: von wem (−1 = Wand), wogegen, Wucht m/s, Ort, Richtung der Kraft auf `id` */
export interface Aufprall { id: number; gegen: number; wucht: number; x: number; y: number }

/** Straßenmöbel zum Umfahren: Mitte, Boden, Längsachse (wie Kurs), halbe Maße, Höhe, Masse in kg */
export interface Gegenstand { x: number; y: number; z: number; kurs: number; hl: number; hb: number; h: number; masse: number; sorte: number }
export const SORTE = { LATERNE: 0, SCHILD: 1, POLLER: 2, EIMER: 3, BANK: 4, RAEDER: 5, KASTEN: 6 } as const;

/** Massen der Karosserieformen in kg, Reihenfolge wie FORMEN (fahrzeuge.ts) */
const MASSE = [1250, 1450, 1500, 1900, 2300, 950];
export const autoMasse = (form: number) => MASSE[form] ?? MASSE[0];

/** Straßenmöbel im Grundriss-Paket: eigene Gebäude aus genau einem kleinen Viereck. Autos (parkplaetze.ts) sind schon vergeben */
export function gegenstaendeFinden(p: Paket, vergeben: ReadonlySet<number>): { ringe: Set<number>; liste: Gegenstand[] } {
  const pos = p.felder.rpos as Float32Array, start = p.felder.rstart as Uint32Array, geb = p.felder.rgeb as Uint32Array;
  const dach = p.felder.gdach as Float32Array, boden = p.felder.gboden as Float32Array, je = new Uint16Array(dach.length);
  for (const g of geb) je[g]++;
  const tueren = new Set<number>((p.felder.hring as Uint32Array | undefined) ?? []), ringe = new Set<number>(), liste: Gegenstand[] = [];
  for (let r = 0; r < start.length; r++) {
    const a = start[r], e = r + 1 < start.length ? start[r + 1] : pos.length / 2, g = geb[r];
    if (e - a !== 4 || je[g] !== 1 || vergeben.has(r) || tueren.has(r)) continue;
    const ux = pos[a * 2 + 2] - pos[a * 2], uy = pos[a * 2 + 3] - pos[a * 2 + 1], vx = pos[a * 2 + 4] - pos[a * 2 + 2], vy = pos[a * 2 + 5] - pos[a * 2 + 3];
    const u = Math.hypot(ux, uy), v = Math.hypot(vx, vy), l = Math.max(u, v), b = Math.min(u, v), h = dach[g] - boden[g];
    // höchstens Fahrradständer-groß, höchstens Laternen-hoch, und wirklich rechteckig
    if (l > 3.1 || b < 0.12 || b > 1.9 || h < 0.35 || h > 5 || (h > 2 && l > 0.8) || Math.abs(ux * vx + uy * vy) > 0.1 * u * v) continue;
    let x = 0, y = 0; for (let i = a; i < e; i++) { x += pos[i * 2] / 4; y += pos[i * 2 + 1] / 4; }
    const sorte = h > 3.8 ? SORTE.LATERNE : h > 2 ? SORTE.SCHILD : l < 0.35 ? SORTE.POLLER : l < 0.8 ? SORTE.EIMER : b > 1.5 ? SORTE.RAEDER : l > 1.4 && b < 1 ? SORTE.BANK : SORTE.KASTEN;
    ringe.add(r); liste.push({ x, y, z: boden[g], kurs: u > v ? Math.atan2(ux, uy) : Math.atan2(vx, vy), hl: l / 2, hb: b / 2, h, masse: [90, 35, 45, 40, 75, 150, 110][sorte], sorte });
  }
  return { ringe, liste };
}

const kreuz = (rx: number, ry: number, nx: number, ny: number) => ry * nx - rx * ny;

/** Berühren sich zwei Rechtecke? Normale zeigt von b nach a; Ort = Mitte der ineinander liegenden Ecken */
function beruehrung(a: AutoKasten, b: AutoKasten): { nx: number; ny: number; tief: number; x: number; y: number } | null {
  const dx = a.x - b.x, dy = a.y - b.y, R = Math.hypot(a.hl, a.hb) + Math.hypot(b.hl, b.hb); if (dx * dx + dy * dy > R * R) return null;
  let tief = 1e9, nx = 0, ny = 0;
  for (const [ax, ay] of [[a.nx, a.ny], [a.ny, -a.nx], [b.nx, b.ny], [b.ny, -b.nx]]) {
    const ra = a.hl * Math.abs(a.nx * ax + a.ny * ay) + a.hb * Math.abs(a.ny * ax - a.nx * ay), rb = b.hl * Math.abs(b.nx * ax + b.ny * ay) + b.hb * Math.abs(b.ny * ax - b.nx * ay);
    const d = dx * ax + dy * ay, o = ra + rb - Math.abs(d); if (o <= 0) return null;
    if (o < tief - 1e-9) { tief = o; const s = d < 0 ? -1 : 1; nx = ax * s; ny = ay * s; }
  }
  let sx = 0, sy = 0, n = 0;
  for (const [p, q] of [[a, b], [b, a]]) for (const i of [-1, 1]) for (const j of [-1, 1]) {
    const x = p.x + p.nx * p.hl * i + p.ny * p.hb * j, y = p.y + p.ny * p.hl * i - p.nx * p.hb * j, ex = x - q.x, ey = y - q.y;
    if (Math.abs(ex * q.nx + ey * q.ny) <= q.hl + 1e-6 && Math.abs(ex * q.ny - ey * q.nx) <= q.hb + 1e-6) { sx += x; sy += y; n++; }
  }
  return { nx, ny, tief, x: n ? sx / n : (a.x + b.x) / 2, y: n ? sy / n : (a.y + b.y) / 2 };
}

/** aus Wänden drücken (drei Kreise längs), Verschiebung zurück */
function ausWand(k: { x: number; y: number }, nx: number, ny: number, hl: number, hb: number, fuss: number, welt: Grundrisse): [number, number] {
  const x0 = k.x, y0 = k.y, s = Math.max(0, hl - hb);
  for (const m of s > 0.05 ? [0, s, -s] : [0]) { const q = { x: k.x + nx * m, y: k.y + ny * m }, qx = q.x, qy = q.y; welt.schieben(q, 0, 0, hb, fuss, -1, 0, NUR_WAENDE); k.x += q.x - qx; k.y += q.y - qy; }
  return [k.x - x0, k.y - y0];
}

/** Stoß zwischen a (Masse ma, Geschwindigkeit va) und b; ändert beide Geschwindigkeiten, gibt die Wucht zurück */
function stossen(c: { nx: number; ny: number; x: number; y: number }, a: AutoKasten, va: Stoss, ma: number, b: AutoKasten, vb: Stoss, mb: number): number {
  const ax = c.x - a.x, ay = c.y - a.y, bx = c.x - b.x, by = c.y - b.y;
  const relx = va.vx + va.w * ay - vb.vx - vb.w * by, rely = va.vy - va.w * ax - vb.vy + vb.w * bx, vn = -(relx * c.nx + rely * c.ny);
  if (vn <= 0) return 0;
  const ia = ma * (a.hl * a.hl + a.hb * a.hb) / 3.4, ib = mb * (b.hl * b.hl + b.hb * b.hb) / 3.4, ka = kreuz(ax, ay, c.nx, c.ny), kb = kreuz(bx, by, c.nx, c.ny);
  const j = ((1 + (vn > 3 ? RAMM.PRALL : 0)) * vn) / (1 / ma + 1 / mb + (ka * ka) / ia + (kb * kb) / ib);
  // Reibung am Blech nimmt den anderen seitlich mit
  const tx = c.ny, ty = -c.nx, vt = relx * tx + rely * ty, jt = -Math.sign(vt) * Math.min(0.3 * j, (Math.abs(vt) * Math.min(ma, mb)) / 3);
  const jx = c.nx * j + tx * jt, jy = c.ny * j + ty * jt;
  va.vx += jx / ma; va.vy += jy / ma; va.w += kreuz(ax, ay, jx, jy) / ia;
  vb.vx -= jx / mb; vb.vy -= jy / mb; vb.w -= kreuz(bx, by, jx, jy) / ib;
  return vn;
}

/** Der Wagen am Steuer (Lage schon fortbewegt, Wände erledigt) gegen Autos und Gegenstände. v = Tempo längs; gibt das neue zurück und
 *  trägt Aufpralle in k.stoesse ein. quer = Querlauf im Drift (rechts +), kommt als zweiter Wert zurück */
export function rammen(k: Koerper, v: number, quer: number, vonX: number, vonY: number, hl: number, hb: number, hoch: number, welt: Grundrisse, hoehe: (x: number, y: number) => number): [number, number] {
  const ich = k.fz ?? -1, ma = autoMasse(k.form ?? 0) * RAMM.SCHUB, zx = k.x, zy = k.y, teile = Math.max(1, Math.ceil(Math.hypot(zx - vonX, zy - vonY) / 0.45));
  for (let t = 1; t <= teile; t++) {
    k.x = vonX + ((zx - vonX) * t) / teile; k.y = vonY + ((zy - vonY) * t) / teile;
    let getroffen = false;
    for (const b of welt.autosUm(k.x, k.y, hl + 0.3)) {
      if (b.id === ich || k.z > b.z + b.h - 0.3 || k.z + hoch < b.z) continue;
      const nx = Math.sin(k.kurs ?? 0), ny = Math.cos(k.kurs ?? 0), a: AutoKasten = { id: ich, x: k.x, y: k.y, z: k.z, nx, ny, hl, hb, h: hoch }, c = beruehrung(a, b);
      if (!c) continue;
      if (b.id >= GEGENSTAND) {
        const g = welt.gegenstaende[b.id - GEGENSTAND], schnell = Math.hypot(v, quer);
        if (schnell > RAMM.ABREISSEN) { // reißt ab und kostet Schwung nach seiner Masse
          welt.kastenWeg(b.id); (k.stoesse ??= []).push({ id: b.id, gegen: ich, wucht: schnell, x: c.x, y: c.y }); const f = ma / (ma + g.masse * 3.2); v *= f; quer *= f; continue;
        }
        k.x += c.nx * c.tief; k.y += c.ny * c.tief; v = quer = 0; continue;
      }
      const va: Stoss = { vx: nx * v + ny * quer, vy: ny * v - nx * quer, w: 0 }, vb: Stoss = { ...(welt.autoStoss.get(b.id) ?? { vx: 0, vy: 0, w: 0 }) }, mb = welt.autoMassen.get(b.id) ?? 1400;
      const wucht = stossen(c, a, va, ma, b, vb, mb);
      // Überlappung aufteilen: der andere weicht aus, so weit ihn die Wand hinter ihm lässt; den Rest nimmt der Fahrer
      const n = { x: b.x - c.nx * c.tief, y: b.y - c.ny * c.tief }; ausWand(n, b.nx, b.ny, b.hl, b.hb, b.z + 0.1, welt);
      const weg = Math.max(0, Math.min(c.tief, -((n.x - b.x) * c.nx + (n.y - b.y) * c.ny))), klemmt = weg < c.tief * 0.4;
      welt.autoFest(b.id, n.x, n.y, hoehe(n.x, n.y), Math.atan2(b.nx, b.ny), b.hl * 2, b.hb * 2, b.h);
      if (klemmt) { // eingeklemmt zwischen Wagen und Wand: wie gegen die Wand
        k.x += c.nx * (c.tief - weg); k.y += c.ny * (c.tief - weg); const gegen = Math.min(0, va.vx * c.nx + va.vy * c.ny); va.vx -= c.nx * gegen; va.vy -= c.ny * gegen; vb.vx *= 0.2; vb.vy *= 0.2; vb.w *= 0.3;
      }
      welt.autoStoss.set(b.id, vb); welt.beruehrt.add(b.id);
      v = va.vx * nx + va.vy * ny; quer = va.vx * ny - va.vy * nx; k.kurs = (k.kurs ?? 0) + Math.max(-0.16, Math.min(0.16, va.w * 0.09));
      if (wucht > 1.2) { (k.stoesse ??= []).push({ id: ich, gegen: b.id, wucht: wucht * (klemmt ? 1 : (mb / (ma + mb)) * 1.6), x: c.x, y: c.y }, { id: b.id, gegen: ich, wucht: wucht * (ma / (ma + mb)) * 1.25, x: c.x, y: c.y }); getroffen = true; }
    }
    if (getroffen) return [v, quer]; // der Rest des Wegs entfällt, die nächste Rechnung läuft mit dem neuen Tempo
  }
  return [v, quer];
}

/** Ein Takt aller weggestoßenen Wagen: rutschen, bremsen, an Wänden abprallen, andere mitnehmen. ohne: Wagen am Steuer (fahren selbst) */
export function autosRollen(welt: Grundrisse, hoehe: (x: number, y: number) => number, dt: number, ohne: (id: number) => boolean = () => false): Aufprall[] {
  const aus: Aufprall[] = [];
  for (const [id, s] of [...welt.autoStoss]) {
    const alt = welt.autoVon(id); if (!alt) { welt.autoStoss.delete(id); continue; }
    if (ohne(id)) continue;
    const felge = welt.autoFelge.has(id), ma = welt.autoMassen.get(id) ?? 1400;
    let laengs = s.vx * alt.nx + s.vy * alt.ny, quer = s.vx * alt.ny - s.vy * alt.nx;
    const brems = (v: number, a: number) => Math.abs(v) <= a * dt ? 0 : v - Math.sign(v) * a * dt;
    laengs = brems(laengs, felge ? RAMM.FELGE : RAMM.ROLL); quer = brems(quer, felge ? RAMM.FELGE : RAMM.QUER); s.w = brems(s.w * Math.exp(-0.9 * dt), RAMM.DREH);
    s.vx = alt.nx * laengs + alt.ny * quer; s.vy = alt.ny * laengs - alt.nx * quer;
    if (Math.hypot(s.vx, s.vy) < 0.12 && Math.abs(s.w) < 0.08) { welt.autoStoss.delete(id); continue; }
    const kurs = Math.atan2(alt.nx, alt.ny) + s.w * dt, nx = Math.sin(kurs), ny = Math.cos(kurs), p = { x: alt.x + s.vx * dt, y: alt.y + s.vy * dt };
    const [cx, cy] = ausWand(p, nx, ny, alt.hl, alt.hb, alt.z + 0.1, welt), c = Math.hypot(cx, cy);
    if (c > 1e-5) {
      const wx = cx / c, wy = cy / c, vn = -(s.vx * wx + s.vy * wy);
      if (vn > 0) { s.vx += wx * vn * 1.2; s.vy += wy * vn * 1.2; s.vx *= 0.85; s.vy *= 0.85; s.w *= 0.6; if (vn > 2) aus.push({ id, gegen: -1, wucht: vn, x: p.x - wx * alt.hb, y: p.y - wy * alt.hb }); }
    }
    const a: AutoKasten = { ...alt, x: p.x, y: p.y, nx, ny };
    for (const b of welt.autosUm(a.x, a.y, a.hl + 0.3)) {
      if (b.id === id || Math.abs(b.z - a.z) > 1.6) continue;
      const q = beruehrung(a, b); if (!q) continue;
      if (b.id >= GEGENSTAND) { const t = Math.hypot(s.vx, s.vy), g = welt.gegenstaende[b.id - GEGENSTAND]; if (t > 1.2) { welt.kastenWeg(b.id); aus.push({ id: b.id, gegen: id, wucht: t, x: q.x, y: q.y }); const f = ma / (ma + g.masse * 3); s.vx *= f; s.vy *= f; } else { a.x += q.nx * q.tief; a.y += q.ny * q.tief; } continue; }
      const sb: Stoss = { ...(welt.autoStoss.get(b.id) ?? { vx: 0, vy: 0, w: 0 }) }, w = stossen(q, a, s, ma, b, sb, welt.autoMassen.get(b.id) ?? 1400);
      a.x += q.nx * q.tief; a.y += q.ny * q.tief;
      if (w > 0.4) { welt.autoStoss.set(b.id, sb); welt.beruehrt.add(b.id); if (w > 1.5) aus.push({ id, gegen: b.id, wucht: w * 0.6, x: q.x, y: q.y }, { id: b.id, gegen: id, wucht: w * 0.6, x: q.x, y: q.y }); }
    }
    welt.autoFest(id, a.x, a.y, hoehe(a.x, a.y), kurs, a.hl * 2, a.hb * 2, a.h); welt.beruehrt.add(id);
  }
  return aus;
}

// ---------- Dellen: acht Richtungen um den Wagen (0 Bug, 2 rechts, 4 Heck, 6 links), je 0–7, zusammen eine Zahl fürs Netz ----------
export const delleVon = (dellen: number, zone: number) => Math.floor(dellen / 8 ** zone) % 8;
/** Zone eines Punkts am Wagen */
export function zoneVon(f: { x: number; y: number; kurs: number }, hl: number, hb: number, x: number, y: number): number {
  const nx = Math.sin(f.kurs), ny = Math.cos(f.kurs), dx = x - f.x, dy = y - f.y;
  return (Math.round(Math.atan2((dx * ny - dy * nx) / hb, (dx * nx + dy * ny) / hl) / (Math.PI / 4)) + 8) % 8;
}
/** Delle eintragen: am Ort voll, daneben schwächer; mehrere Treffer an derselben Stelle drücken weiter ein */
export function eindellen(dellen: number, zone: number, wucht: number): number {
  const s = (wucht - RAMM.DELLE_AB) / RAMM.DELLE_JE; if (s <= 0) return dellen;
  let aus = 0;
  for (let z = 0; z < 8; z++) {
    const d = Math.min((z - zone + 8) % 8, (zone - z + 8) % 8), alt = delleVon(dellen, z), dazu = d === 0 ? Math.max(1, Math.round(s)) : d === 1 ? Math.round(s * 0.55) : 0;
    // die Tiefe wächst wie die Energie, nicht wie die Zahl der Rempler
    aus += Math.min(RAMM.STUFEN, dazu > alt ? dazu + (alt > 1 ? 1 : 0) : alt + (dazu >= 2 ? 1 : 0)) * 8 ** z;
  }
  return aus;
}
/** Lebenspunkte, die ein Aufprall kostet: Parkrempler nichts, 80 km/h gegen die Wand gut die Hälfte, nie alles auf einmal */
export const prallSchaden = (wucht: number) => wucht < 4 ? 0 : Math.min(95, 1.15 * (wucht - 4) ** 1.55);
/** Motorkraft nach Schaden: ab der Hälfte lässt er nach */
export const motorKraft = (anteil: number) => anteil >= 0.5 ? 1 : 0.55 + 0.9 * Math.max(0, anteil);
