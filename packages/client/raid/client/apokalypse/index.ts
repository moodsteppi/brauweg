// Spuren der Apokalypse: Ranken an Häusern, Laternen und Stämmen, aufgebrochener Boden mit Kraut, Müll, Brandspuren, Sprühzeichen und
// zurückgelassene Dinge. Tom (22.12.): „an einzelnen Stellen viel und sonst so fleckig, damit man die Umgebung trotzdem gut erkennen
// kann“ – wie viel wo steht, sagt nur befall(). Alles hier ist flach oder klein, weil nichts davon Kollision hat.
import * as THREE from 'three';
import { befall } from '../umwelt/befall.ts';
import { h2, type UmweltBild, type UmweltKontext, type UmweltTeil } from '../umwelt/typen.ts';
import { LICHT, Packer, Stapel, Strangstapel, blattForm, bremse, flachMaterial, kissenForm, laubMaterial, type Pack, type StrangPack } from './stapel.ts';
import { Wuchs, wandFlaeche, weinHier, type Gewachsenes } from './ranken.ts';
import { imHaus, waendeSammeln, wandBild, type WandBild } from './waende.ts';
import { bodenFeld, geschuetzt, wandDinge, wandZeichen } from './flecken.ts';
import { Dingstapel, LAMPEN, type Ding } from './dinge.ts';
import { bodenSzenen, wandGewollt, wandSzenen } from './szenen.ts';
import { szenenIm } from './fluchtspuren.ts';
import { Luft } from './luft.ts';

/** Kantenlänge eines Bodenfelds und eines Wandstücks (m) */
const FELD = 24, STUECK = 12;
/** Zeit fürs Setzen je Bild (ms): im Lauf knapp, nach Rundenbeginn oder Ortssprung großzügig, da steht ohnehin noch nichts */
const ZEIT = 1.1, ZEIT_EILIG = 5;
interface Stueck { x: number; y: number; laub: Pack[]; blatt: Pack[]; flach: Pack[]; strang: StrangPack[]; dinge: Ding[]; /** gehört zu den Fluchtspuren (fluchtspuren.ts) */ szene?: boolean }
/** zeichen und szene werden nur einmal gerechnet: sie sperren danach selbst ihre Stelle */
interface Wandstueck { b: WandBild; u0: number; u1: number; x: number; y: number; name: string; zeichen?: Pack[]; szene?: Ding[] }
interface Kachel { netz: THREE.Mesh; x: number; y: number; r: number; stuecke: Wandstueck[]; fertig: boolean }

export class Apokalypse implements UmweltTeil {
  readonly gruppe = new THREE.Group();
  private laub: Stapel; private blatt: Stapel; private flach: Stapel; private strang: Strangstapel; private dinge: Dingstapel; private luft: Luft;
  private stuecke = new Map<string, Stueck>(); private kacheln = new Map<string, Kachel>(); private belegt = new Set<string>();
  private arbeit: Generator<void, void> | null = null;
  private suche = 0; private neu = true; private pause = 0; private bilder = 0; private eilig = 300;
  private letzt = new THREE.Vector3(1e9, 0, 0); private blick = new THREE.Vector3(0, 0, -1); private blickAlt = new THREE.Vector3(0, 0, -1);
  private vx = 0; private vy = 0; private ax = 1e9; private ay = 0; private vorlauf = 3;
  private weit: number; private stadt: THREE.Object3D | null = null;

  constructor(private k: UmweltKontext) {
    this.gruppe.name = 'apokalypse'; Packer.sparsam = k.handy;
    const lade = new THREE.TextureLoader(), bild = (n: string, farbe: boolean) => { const t = lade.load(`apokalypse/${n}.webp`); if (farbe) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = k.handy ? 2 : 8; return t; };
    const pf = bild('pflanzen', true), pn = bild('pflanzen-normal', false), nl = bremse(), nb = bremse(), nf = bremse(), h = k.handy; this.weit = h ? 65 : 125;
    this.laub = new Stapel(kissenForm(), laubMaterial(pf, pn, nl), h ? 5000 : 17000, nl); this.blatt = new Stapel(blattForm(), laubMaterial(pf, pn, nb), h ? 700 : 5000, nb);
    this.flach = new Stapel(new THREE.PlaneGeometry(1, 1), flachMaterial(bild('boden', true), nf, nl), h ? 1000 : 3200, nf); this.strang = new Strangstapel(h ? 900 : 5000);
    this.dinge = new Dingstapel(h ? 34 : 120, !h); this.luft = new Luft(pf, h, k); // mehr Dinge: Szenen bestehen aus wenigen großen Formen, Platz für zwei bis drei im Blick
    this.flach.netz.renderOrder = -1; // vor Glas und Rauch
    this.gruppe.add(this.strang.netz, this.laub.netz, this.blatt.netz, this.flach.netz, this.dinge.netz, this.luft.netz);
  }

  aktualisieren(b: UmweltBild) {
    const n = this.k.nacht.value, sprung = Math.hypot(b.kx - this.ax, b.ky - this.ay); LICHT.zeit.value = b.zeit; LICHT.hell.value = 0.16 * (1 - n) + 0.004; LICHT.kamera.value.copy(b.kamera.position); LICHT.nacht.value = n; this.bilder++;
    if (sprung > 30) { this.eilig = 240; this.vx = this.vy = 0; this.suche = 0; } else if (b.dt > 0) { const t = Math.min(1, b.dt * 4); this.vx += ((b.kx - this.ax) / b.dt - this.vx) * t; this.vy += ((b.ky - this.ay) / b.dt - this.vy) * t; }
    this.ax = b.kx; this.ay = b.ky; const tempo = Math.hypot(this.vx, this.vy), voraus = Math.min(70, tempo * 2) / Math.max(0.1, tempo), zx = b.kx + this.vx * voraus, zy = b.ky + this.vy * voraus; // im Auto entsteht zuerst, was gleich kommt
    if ((this.suche -= b.dt) <= 0) { this.suche = 0.5; this.kachelnSuchen(b.kx, b.ky); this.aufraeumen(b.kx, b.ky); const d = !imHaus(this.k.welt, b.kx, b.ky, b.kh); this.drinnen = !d; this.hier = befall(b.kx, b.ky) * geschuetzt(b.kx, b.ky); this.boden = this.k.hoehe(b.kx, b.ky); }
    this.luft.setzen(b.dt, this.hier, !this.drinnen, this.boden);
    // so viele kleine Arbeiten, wie in die Zeit passen
    const bis = performance.now() + (this.eilig > 0 ? ZEIT_EILIG : ZEIT); this.eilig--;
    while (performance.now() < bis) { this.arbeit ??= this.naechste(b.kx, b.ky, zx, zy); if (!this.arbeit) break; if (this.arbeit.next().done) this.arbeit = null; }
    for (const s of [this.laub, this.blatt, this.flach]) s.naeher.value += (s.soll - s.naeher.value) * Math.min(1, b.dt * 3);
    this.pause -= b.dt; b.kamera.getWorldDirection(this.blick);
    if (this.letzt.distanceTo(b.kamera.position) > this.vorlauf || this.blick.dot(this.blickAlt) < 0.95 || (this.neu && this.pause <= 0)) { this.vorlauf = Math.min(9, 3 + tempo * 0.15); this.fuellen(b.kamera.position); }
  }
  /** Fluchtspuren der Innenstadt zeigen; Proben schalten das um und messen beide Stände in derselben Seite */
  mitSzenen = true;
  private drinnen = false; private hier = 0; private boden = 0;

  /** Wandnetze der Stadt in der Szene finden (nur lesen). Einmal ganz durchsuchen, danach nur noch die Kachelgruppen */
  private kachelnSuchen(x: number, y: number) {
    const wand = (o: THREE.Object3D) => { const m = o as THREE.Mesh; return m.isMesh && !!m.geometry.attributes.fass && !!m.geometry.attributes.stil && Array.isArray(m.material); };
    if (!this.stadt) { let o: THREE.Object3D = this.gruppe; while (o.parent) o = o.parent; o.traverse((q) => { if (!this.stadt && wand(q)) this.stadt = q.parent?.parent ?? null; }); if (!this.stadt) return; }
    for (const g of this.stadt.children) for (const o of g.children) {
      if (!wand(o) || this.kacheln.has(o.uuid)) continue; const m = o as THREE.Mesh, s = m.geometry.boundingSphere; if (!s || Math.hypot(s.center.x - x, -s.center.z - y) - s.radius > this.weit + 130) continue;
      this.kacheln.set(m.uuid, { netz: m, x: s.center.x, y: -s.center.z, r: s.radius, stuecke: [], fertig: false });
    }
    for (const [id, k] of this.kacheln) if (!k.netz.parent?.parent || Math.hypot(k.x - x, k.y - y) - k.r > this.weit + 260) this.kacheln.delete(id);
  }
  private aufraeumen(x: number, y: number) { for (const [id, s] of this.stuecke) if (Math.hypot(s.x - x, s.y - y) > this.weit + 110) this.stuecke.delete(id); }

  /** nächste offene Arbeit: nahe Kacheln lesen, dann Bodenfelder und Wände in der Reihenfolge, in der man an ihnen vorbeikommt */
  private naechste(x: number, y: number, zx: number, zy: number): Generator<void, void> | null {
    let fern: Kachel | null = null; for (const k of this.kacheln.values()) if (!k.fertig) { if (Math.hypot(k.x - zx, k.y - zy) - k.r < this.weit) return this.kachelLesen(k); fern ??= k; }
    const R = Math.min(this.weit, 75), rang = (px: number, py: number) => Math.min(Math.hypot(px - x, py - y), Math.hypot(px - zx, py - zy) + 6); let best = 1e9, was: (() => Generator<void, void>) | null = null;
    for (let j = Math.floor((Math.min(y, zy) - R) / FELD); j <= Math.floor((Math.max(y, zy) + R) / FELD); j++) for (let i = Math.floor((Math.min(x, zx) - R) / FELD); i <= Math.floor((Math.max(x, zx) + R) / FELD); i++) {
      const d = rang((i + 0.5) * FELD, (j + 0.5) * FELD); if (d > R || d > best || this.stuecke.has(`f${i},${j}`) || this.k.klasse((i + 0.5) * FELD, (j + 0.5) * FELD) < 0) continue; best = d; was = () => this.feldBauen(i, j);
    }
    for (const k of this.kacheln.values()) for (const w of k.stuecke) { const d = rang(w.x, w.y) - 5; if (d > this.weit || d > best || this.stuecke.has(w.name)) continue; best = d; was = () => this.wandBauen(w); }
    return was ? was() : fern ? this.kachelLesen(fern) : null;
  }

  private *kachelLesen(k: Kachel): Generator<void, void> {
    const l = yield* waendeSammeln(k.netz.geometry, (x, y) => befall(x, y) > 0.06 || wandGewollt(x, y)); // Szenen und Aushänge auch dort, wo nichts wuchert
    for (const w of l) {
      const b = wandBild(w, this.k.welt), n = Math.max(1, Math.round(w.L / STUECK)), name = `w${w.x0.toFixed(1)},${w.y0.toFixed(1)},${w.z0.toFixed(1)},${w.nx.toFixed(1)},${w.ny.toFixed(1)},${w.L.toFixed(1)},${w.hoch.toFixed(1)}`;
      for (let i = 0; i < n; i++) { const u0 = (w.L * i) / n, u1 = (w.L * (i + 1)) / n, u = (u0 + u1) / 2; k.stuecke.push({ b, u0, u1, x: w.x0 + w.ux * u, y: w.y0 + w.uy * u, name: `${name}#${i}` }); } yield;
    }
    k.fertig = true;
  }
  private leer = (x: number, y: number): Stueck => ({ x, y, laub: [], blatt: [], flach: [], strang: [], dinge: [] });
  private *feldBauen(i: number, j: number): Generator<void, void> {
    const s = this.leer((i + 0.5) * FELD, (j + 0.5) * FELD), f = yield* bodenFeld(this.k, i * FELD, j * FELD, FELD);
    for (const g of f.gewachsen) this.ablegen(s, g); s.dinge = [...f.dinge, ...(yield* bodenSzenen(this.k, i * FELD, j * FELD, FELD))]; this.stuecke.set(`f${i},${j}`, s); this.neu = true;
    const sz = yield* szenenIm(this.k, i * FELD, j * FELD, FELD); if (sz) this.stuecke.set(`s${i},${j}`, { ...this.leer(s.x, s.y), ...sz, szene: true });
  }
  private *wandBauen(ws: Wandstueck): Generator<void, void> {
    const b = ws.b, w = b.w, s = this.leer(ws.x, ws.y), wuchs = new Wuchs();
    const fl = b.flaeche ??= wandFlaeche(b, (u) => imHaus(this.k.welt, w.x0 + w.ux * u + w.nx * 0.45, w.y0 + w.uy * u + w.ny * 0.45, w.z0 + 1.2)); yield;
    // Szenen zuerst (sie belegen Schaufenster und Wandflächen), dann Zeichen und Bretter, die Ranken wachsen darum herum
    const sz = ws.szene ??= wandSzenen(this.k, b, fl, ws.u0, ws.u1, ws.name);
    s.flach.push(...(ws.zeichen ??= yield* wandZeichen(b, fl, this.k.hoehe, ws.u0, ws.u1))); s.dinge = [...sz, ...wandDinge(b, fl, this.k.hoehe, ws.u0, ws.u1)]; yield;
    for (let u = Math.max(0.5, Math.ceil((ws.u0 - 0.5) / 1.15) * 1.15 + 0.5); u < Math.min(ws.u1, w.L - 0.3); u += 1.15) {
      const x = w.x0 + w.ux * u, y = w.y0 + w.uy * u, k = befall(x, y) * geschuetzt(x, y); if (k < 0.08) continue;
      const z = h2(x * 7 + w.nx * 50, y * 7 + w.ny * 50); if (z > (k > 0.55 ? 0.35 + k * 0.6 : k * 0.55)) continue;
      const fuss = this.k.hoehe(x + w.nx * 0.3, y + w.ny * 0.3) - w.z0; if (fuss > w.hoch - 1 || fuss < -2.5) continue;
      let uu = u + (h2(y * 9, x * 9) - 0.5) * 0.7; const va = Math.max(0.2, fuss + 0.2); for (const d of [0, 0.35, -0.35, 0.7, -0.7]) if (!fl.sperre(uu + d, va) && !fl.sperre(uu + d, va + 0.6)) { uu += d; break; } if (fl.sperre(uu, va) > 0) continue; // Pfeiler zwischen Schaufenstern suchen
      const platz = `${Math.round(x)},${Math.round(y)},${Math.round(w.nx * 2)},${Math.round(w.ny * 2)}`; if (!this.belegt.has(platz + ws.name) && this.belegt.has(platz)) continue; this.belegt.add(platz); this.belegt.add(platz + ws.name); // deckungsgleiche Gebäudeteile nur einmal
      const hoehe = Math.min(w.hoch * 1.25, (k > 0.55 ? 3 + 8 * k : 1 + 3.5 * k) * (0.55 + 0.8 * h2(x * 3, y * 5)));
      yield* wuchs.pflanze(fl, uu, fuss - 0.05, z * 0.7 + h2(x * 31, y * 17) * 0.29, k, hoehe, weinHier(x, y)); yield;
    }
    this.ablegen(s, yield* wuchs.fertig()); this.stuecke.set(ws.name, s); this.neu = true;
  }
  private ablegen(s: Stueck, g: Gewachsenes) { s.laub.push(...g.laub); s.blatt.push(...g.blatt); s.flach.push(...g.flach); s.strang.push(...g.strang); }

  /** Stapel neu füllen: Nahes zuerst, damit bei vollem Stapel nur in der Ferne etwas fehlt */
  private fuellen(p: THREE.Vector3) {
    this.neu = false; this.pause = 0.25; this.letzt.copy(p); const v = this.blickAlt.copy(this.blick), vor = this.vorlauf;
    const st = [...this.stuecke.values()].map((s) => ({ s, d: Math.hypot(s.x - p.x, s.y + p.z) })).sort((a, b) => a.d - b.d);
    // Entfernung mit Vorlauf bis zum nächsten Füllen; was hinter der Kamera liegt (Kegel mit gut 25° Reserve), zählt als unendlich weit
    const ab = (q: { x: number; y: number; z: number; r: number }) => { const dx = q.x - p.x, dy = q.y - p.y, dz = q.z - p.z, d = Math.hypot(dx, dy, dz); return d > q.r + vor * 2 && dx * v.x + dy * v.y + dz * v.z < d * 0.26 - q.r * 1.05 ? 1e9 : Math.max(0, d - q.r - vor); };
    const la: { p: Pack; d: number }[] = [], bl: { p: Pack; d: number }[] = [], fl: { p: Pack; d: number }[] = [], di: { q: Ding; d: number }[] = [], so = this.eilig > 0; this.strang.leeren();
    for (const { s, d: ds } of st) {
      if (ds > this.weit + 30) break; if (s.szene && !this.mitSzenen) continue;
      for (const q of s.laub) { const d = ab(q); if (d < q.weit) la.push({ p: q, d }); } for (const q of s.blatt) { const d = ab(q); if (d < q.weit) bl.push({ p: q, d }); } for (const q of s.flach) { const d = ab(q); if (d < q.weit) fl.push({ p: q, d }); }
      for (const q of s.strang) { const d = ab(q); if (d < 42) this.strang.dazu(q, d); } for (const q of s.dinge) { const d = Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z); if (d < q.weit) di.push({ q, d }); }
    }
    this.laub.fuellen(la, so); this.blatt.fuellen(bl, so); this.flach.fuellen(fl, so); this.strang.fertig(); const dl = di.sort((a, b) => a.d - b.d).map((q) => q.q); this.dinge.setzen(dl);
    // die nächsten Lampen der Szenen fürs Licht (Dinge) und den Schein (Luft); auf dem Handy die Hälfte
    let nl = 0; const max = this.k.handy ? LAMPEN / 2 : LAMPEN; for (const q of dl) { if (!q.licht) continue; for (let i = 0; i < q.licht.length && nl < max; i += 5, nl++) { LICHT.lampen.value[nl].set(q.licht[i], q.licht[i + 1], q.licht[i + 2], q.licht[i + 3]); LICHT.lampenBoden.value[nl] = q.licht[i + 4]; } if (nl >= max) break; }
    for (let i = nl; i < LAMPEN; i++) LICHT.lampen.value[i].w = 0;
    if (this.bilder < 300) for (const q of [this.laub, this.blatt, this.flach, this.strang, this.dinge]) q.netz.visible = true; // beim Laden alles einmal zeichnen, sonst übersetzt der erste Herd
  }
}
