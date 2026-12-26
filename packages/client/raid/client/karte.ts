// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/karte.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Karte (23.12., Niklas: „fix noch die map interaktion und pings und UI“) – aus rundebild.ts herausgezogen und neu gebaut.
// Große Karte: Mausrad und zwei Finger zoomen 1–6-fach zum Zeiger hin, Ziehen verschiebt, die Ränder sind begrenzt, „Zu mir“ zentriert.
// Schließen mit M, Esc oder dem Knopf (≥ 44 px); ein Klick in die Karte schließt nicht mehr. Rechtsklick oder langes Drücken setzt einen Ping,
// ein Klick auf den eigenen Ping nimmt ihn weg. Straßennamen und bekannte Orte je nach Zoom und ohne Überlappung; Zeichen, die aufeinander
// liegen, rücken mit einem Führungsstrich auseinander. Schärfe nach devicePixelRatio (höchstens 2).
// Minikarte: Umgebung (250 m um die eigene Figur), Norden oben, Randpfeile zur nächsten Zone, zum Team, zu Pings und zum Ausgang.
import { SPIELGEBIET } from '../../../raid-kern/src/welt.ts';
import { imKreis, type Kreis } from '../../../raid-kern/src/runde.ts';

export interface KartenStrasse { k: string; n: string; p: [number, number][] }
export interface KartenOrt { p: [number, number]; art: string; name?: string }
export interface KartenPing { id: number; x: number; y: number; art: string; farbe: string; eigen: boolean; name: string }
type P = { x: number; y: number };
export interface KartenLage {
  ix: number; iy: number; gier: number;
  team: { x: number; y: number; unten?: boolean; farbe?: string }[];
  kreis: Kreis; ziel: Kreis;
  ausgang: { x: number; y: number; name: string; kurz: string } | undefined; offen: boolean;
  zonen: P[];
  marken: { x: number; y: number; farbe: string; text: string }[];
  autos: { x: number; y: number; kurs: number; besetzt: boolean }[];
  bewacht: P[];
  abwuerfe: { x: number; y: number; faellt: boolean }[];
  flug: { von: P; bis: P; jetzt: { x: number; y: number; gier: number } | null } | null;
  riese: [number, number] | null;
  koffer: P | null;
  faehrte: P[]; faehrteZeit: number;
}

const [X0, Y0, X1, Y1] = SPIELGEBIET;
const BREITE = X1 - X0, HOEHE = Y1 - Y0;
/** Minikarte: Halbmesser der gezeigten Umgebung in Metern */
export const MINI_R = 250;
export const ZOOM_MAX = 6;
const LANG_DRUECKEN = 400;
const GRUND = '#1c2024';
// Straßenklassen: Breite in Metern, Mindestbreite in Pixeln
const KLASSEN: { k: string[]; m: number; min: number; farbe: string }[] = [
  { k: ['footway', 'path', 'steps', 'cycleway', 'track'], m: 1.5, min: 0.45, farbe: '#394046' },
  { k: ['service', 'unclassified'], m: 3, min: 0.6, farbe: '#4d545b' },
  { k: ['residential', 'living_street', 'pedestrian'], m: 5, min: 0.9, farbe: '#6b7178' },
  { k: ['tertiary', 'tertiary_link'], m: 7, min: 1.2, farbe: '#7e858c' },
  { k: ['secondary', 'secondary_link', 'primary', 'primary_link', 'trunk'], m: 9, min: 1.6, farbe: '#9c9483' },
];
/** ab welchem Zoom ein Straßenname erscheint (nach Rang: 0 Hauptstraße … 2 Wohnstraße) */
const NAME_ZOOM = [1.6, 2.6, 3.8];
const NAME_RANG: Record<string, number> = { primary: 0, secondary: 0, trunk: 0, tertiary: 1, pedestrian: 1, residential: 2, living_street: 2 };
// bekannte Orte: [Rang (0 ab Zoom 2, 1 ab Zoom 3,6), Farbe]
const ORT_ARTEN: Record<string, [number, string]> = {
  'amenity:theatre': [0, '#e0a0ff'], 'amenity:cinema': [0, '#e0a0ff'], 'amenity:arts_centre': [0, '#e0a0ff'], 'amenity:marketplace': [0, '#ffd27a'],
  'laden:department_store': [0, '#ffd27a'], 'amenity:police': [0, '#7ab8ff'],
  'laden:supermarket': [1, '#9fe07a'], 'amenity:pharmacy': [1, '#ff8a8a'], 'amenity:library': [1, '#c8c0a8'],
};
const ORT_ZOOM = [2, 3.6];

interface Ansicht { cx: number; cy: number; s: number; W: number; H: number }
type Kasten = [number, number, number, number];
interface Zeichen { x: number; y: number; r: number; malen: (c: CanvasRenderingContext2D, x: number, y: number) => void; text?: string; tf?: string; px?: number; py?: number; ping?: number }

// orte.json: Bahnhof (Carsharing) und Deutsches Theater (Taxistand).
// strassen.json: Markt am mittleren Wegpunkt, Weender Straße beim Eintrag „Zahnarztpraxis am Weender Tor“.
export const ORIENTIERUNG = [
  { n: 'Bahnhof', x: -736.91, y: 858.48 },
  { n: 'Weender Tor', x: -192.65, y: 959.38 },
  { n: 'Markt', x: -143, y: 492.08 },
  { n: 'Deutsches Theater', x: 250.41, y: 881.93 },
];

function frei(k: Kasten, belegt: Kasten[]) {
  return !belegt.some(b => k[0] < b[2] && k[2] > b[0] && k[1] < b[3] && k[3] > b[1]);
}

// Der Zonenrand schneidet den Kasten, wenn der nächste und der fernste Punkt
// auf verschiedenen Seiten des Kreises liegen. Auch die Strichbreite freihalten.
function amRand([l, o, r, u]: Kasten, kreis: Kreis) {
  const { x, y } = kreis;
  const nah = Math.hypot(Math.max(l - x, 0, x - r), Math.max(o - y, 0, y - u));
  const fern = Math.hypot(Math.max(x - l, r - x), Math.max(y - o, u - y));
  return nah <= kreis.r + 2 && fern >= kreis.r - 2;
}

/** CSS-Pixel. Erst nahe am Ort suchen, bei Gedränge etwas weiter außen. */
export function ortsnamePlatz(p: P, breite: number, W: number, H: number, belegt: Kasten[], kreise: Kreis[]): Kasten | undefined {
  const w = breite / 2 + 3, h = 9;
  for (const abstand of [5, 13, 21, 29, 37]) {
    const oben = h + abstand, seite = w + abstand;
    for (const [dx, dy] of [[0, -oben], [0, oben], [seite, 0], [-seite, 0],
      [abstand, -oben], [-abstand, -oben], [abstand, oben], [-abstand, oben],
      [seite, -abstand], [-seite, -abstand], [seite, abstand], [-seite, abstand]]) {
      const x = p.x + dx, y = p.y + dy;
      const k: Kasten = [x - w, y - h, x + w, y + h];
      if (k[0] < 2 || k[1] < 2 || k[2] > W - 2 || k[3] > H - 2) continue;
      if (frei(k, belegt) && !kreise.some(q => amRand(k, q))) return k;
    }
  }
}

export class Karte {
  gross = false;
  /** Zoom der großen Karte (1 = ganzes Spielgebiet) und Mitte der Ansicht */
  zoom = 1; cx = (X0 + X1) / 2; cy = (Y0 + Y1) / 2;
  /** neu zeichnen, ohne auf den 12-Hz-Takt zu warten (nach Zoom/Ziehen) */
  bitte = true;
  /** haupt.ts/pings.ts: Pings des eigenen Teams, Ping setzen/entfernen; Rückmeldung beim Öffnen/Schließen */
  pings: () => KartenPing[] = () => [];
  pingSetzen: ((x: number, y: number) => void) | null = null;
  pingWeg: ((id: number) => void) | null = null;
  aufZu: ((offen: boolean) => void) | null = null;
  /** letzte Zeitmessung von malen() in ms (Probe) */
  dauer = 0;
  private c: CanvasRenderingContext2D;
  private grund = document.createElement('canvas'); private grundSchluessel = '';
  private grundBelegt: Kasten[] = [];
  private mini: HTMLCanvasElement | null = null; private miniP = 0.8;
  private pfade: Path2D[] = [];
  private namen: { n: string; rang: number; ax: number; ay: number; bx: number; by: number; l: number; x0: number; y0: number; x1: number; y1: number }[] = [];
  private orte: { x: number; y: number; n: string; rang: number; farbe: string }[] = [];
  private breiten = new Map<string, number>();
  private lage: KartenLage | null = null;
  private legendeText = '';
  private pingOrte: { id: number; x: number; y: number }[] = [];
  /** Mausfang, der beim Öffnen gelöst wurde (beim Schließen wieder fangen) */
  private fang: HTMLElement | null = null; private freigabe = false;
  private zeiger = new Map<number, { x: number; y: number }>();
  private druck: { x0: number; y0: number; bewegt: boolean; lang: boolean; uhr: number } | null = null;
  private zwei: { d0: number; zoom0: number; wx: number; wy: number } | null = null;
  private rafAn = false;

  constructor(private leinwand: HTMLCanvasElement, private legende: HTMLElement, private touch: () => boolean) {
    this.c = leinwand.getContext('2d')!;
    const um = () => (this.gross ? this.schliessen() : this.oeffnen());
    // Fangphase: Esc schließt nur die Karte (das Esc-Menü in menue.ts hört am Fenster in der Blasenphase)
    addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'KeyM' && !e.repeat) um();
      else if (e.code === 'Escape' && this.gross) { e.stopImmediatePropagation(); e.preventDefault(); this.schliessen(); }
    }, true);
    // Maus freigeben beim Öffnen: menue.ts öffnet sonst bei jedem Verlust des Mausfangs das Esc-Menü
    addEventListener('pointerlockchange', (e) => { if (this.freigabe && !document.pointerLockElement) { this.freigabe = false; e.stopImmediatePropagation(); } }, true);
    leinwand.addEventListener('click', () => { if (!this.gross) this.oeffnen(); });
    leinwand.addEventListener('contextmenu', (e) => e.preventDefault());
    leinwand.addEventListener('wheel', (e) => {
      if (!this.gross) return;
      e.preventDefault(); e.stopPropagation();
      const r = leinwand.getBoundingClientRect();
      this.zoomUm(e.clientX - r.left, e.clientY - r.top, Math.exp(-Math.max(-300, Math.min(300, e.deltaY * (e.deltaMode === 1 ? 33 : 1))) * 0.0018));
    }, { passive: false });
    leinwand.addEventListener('pointerdown', (e) => this.runter(e));
    leinwand.addEventListener('pointermove', (e) => this.bewegen(e));
    leinwand.addEventListener('pointerup', (e) => this.hoch(e, true));
    leinwand.addEventListener('pointercancel', (e) => this.hoch(e, false));
    const k = (id: string, f: () => void) => document.getElementById(id)?.addEventListener('click', (e) => { e.stopPropagation(); (e.currentTarget as HTMLElement).blur(); f(); });
    k('karte-zu', () => this.schliessen());
    k('karte-mich', () => this.zuMir());
    k('karte-rein', () => this.zoomUm(this.leinwand.clientWidth / 2, this.leinwand.clientHeight / 2, 1.6));
    k('karte-raus', () => this.zoomUm(this.leinwand.clientWidth / 2, this.leinwand.clientHeight / 2, 1 / 1.6));
  }

  /** Straßen und Orte aus der Stadt (haupt.ts, einmal) */
  stadt(strassen: KartenStrasse[], orte: KartenOrt[]) {
    const pfade = KLASSEN.map(() => new Path2D()), welche = new Map<string, number>();
    KLASSEN.forEach((kl, i) => { for (const k of kl.k) welche.set(k, i); });
    for (const s of strassen) {
      if (s.p.length < 2) continue;
      const p = pfade[welche.get(s.k) ?? 1];
      p.moveTo(s.p[0][0], s.p[0][1]);
      for (let i = 1; i < s.p.length; i++) p.lineTo(s.p[i][0], s.p[i][1]);
      const rang = NAME_RANG[s.k];
      if (!s.n || rang === undefined) continue;
      // längster fast gerader Abschnitt: dort steht der Name
      let best: [number, number, number, number, number] | null = null;
      for (let a = 0; a < s.p.length - 1;) {
        const w0 = Math.atan2(s.p[a + 1][1] - s.p[a][1], s.p[a + 1][0] - s.p[a][0]);
        let b = a + 1;
        while (b + 1 < s.p.length) { const w = Math.atan2(s.p[b + 1][1] - s.p[b][1], s.p[b + 1][0] - s.p[b][0]); if (Math.abs(Math.atan2(Math.sin(w - w0), Math.cos(w - w0))) > 0.3) break; b++; }
        const l = Math.hypot(s.p[b][0] - s.p[a][0], s.p[b][1] - s.p[a][1]);
        if (!best || l > best[4]) best = [s.p[a][0], s.p[a][1], s.p[b][0], s.p[b][1], l];
        a = b;
      }
      if (best && best[4] > 15) this.namen.push({ n: s.n, rang, ax: best[0], ay: best[1], bx: best[2], by: best[3], l: best[4], x0: Math.min(best[0], best[2]), y0: Math.min(best[1], best[3]), x1: Math.max(best[0], best[2]), y1: Math.max(best[1], best[3]) });
    }
    this.namen.sort((a, b) => a.rang - b.rang || b.l - a.l);
    this.pfade = pfade;
    const gesehen = new Set<string>();
    for (const o of orte) {
      const a = ORT_ARTEN[o.art];
      if (!a || !o.name || o.name.length > 26 || gesehen.has(o.name)) continue;
      if (o.p[0] < X0 || o.p[0] > X1 || o.p[1] < Y0 || o.p[1] > Y1) continue;
      gesehen.add(o.name);
      this.orte.push({ x: o.p[0], y: o.p[1], n: o.name, rang: a[0], farbe: a[1] });
    }
    this.orte.sort((a, b) => a.rang - b.rang);
    this.mini = null; this.grundSchluessel = ''; this.bitte = true;
  }
  /** Wegenetz als Ersatz, falls keine Straßen gesetzt werden (alte Karte) */
  wege(w: { anzahl: number; x: ArrayLike<number>; y: ArrayLike<number>; nachbarn: ArrayLike<ArrayLike<number>> }) {
    if (this.pfade.length) return;
    const p = new Path2D();
    for (let a = 0; a < w.anzahl; a++) for (const b of Array.from(w.nachbarn[a])) if (b > a) { p.moveTo(w.x[a], w.y[a]); p.lineTo(w.x[b], w.y[b]); }
    this.pfade = KLASSEN.map((_, i) => (i === 2 ? p : new Path2D()));
  }

  oeffnen() {
    if (this.gross) return;
    this.gross = true; this.umstellen();
    this.fang = document.pointerLockElement as HTMLElement | null;
    if (this.fang) { this.freigabe = true; document.exitPointerLock(); }
    // auf die eigene Figur, im Zoom von zuletzt (anfangs das ganze Gebiet)
    if (this.lage) { this.cx = this.lage.ix; this.cy = this.lage.iy; }
    this.aufZu?.(true);
  }
  schliessen() {
    if (!this.gross) return;
    this.gross = false; this.umstellen(); this.freigabe = false;
    this.zeiger.clear(); this.druckEnde(); this.zwei = null;
    this.aufZu?.(false);
    // Mausfang zurück (M und der Knopf sind Nutzergesten; nach Esc lehnt der Browser ab – dann fängt der nächste Klick wie bisher)
    const f = this.fang; this.fang = null;
    if (f && !document.pointerLockElement) { try { (f.requestPointerLock() as unknown as Promise<void> | undefined)?.catch?.(() => {}); } catch { /* ohne Geste */ } }
  }
  private umstellen() {
    this.leinwand.classList.toggle('gross', this.gross);
    document.body.classList.toggle('karte-offen', this.gross);
    this.legende.classList.toggle('an', this.gross);
    this.grundSchluessel = ''; this.bitte = true;
  }
  zuMir() {
    if (!this.lage) return;
    if (this.zoom < 2.5) this.zoom = 2.5;
    this.cx = this.lage.ix; this.cy = this.lage.iy; this.anstossen();
  }

  private masse() {
    const W = this.leinwand.clientWidth || (this.gross ? 600 : 200), H = this.leinwand.clientHeight || W;
    return { W, H, s0: Math.min(W / BREITE, H / HOEHE) };
  }
  /** Ansicht der großen Karte, Mitte an den Rändern begrenzt */
  private ansicht(): Ansicht {
    const { W, H, s0 } = this.masse(), s = s0 * this.zoom, hw = W / 2 / s, hh = H / 2 / s;
    this.cx = hw * 2 >= BREITE ? (X0 + X1) / 2 : Math.max(X0 + hw, Math.min(X1 - hw, this.cx));
    this.cy = hh * 2 >= HOEHE ? (Y0 + Y1) / 2 : Math.max(Y0 + hh, Math.min(Y1 - hh, this.cy));
    return { cx: this.cx, cy: this.cy, s, W, H };
  }
  /** Bildpunkt (CSS, in der Leinwand) → Spielkoordinaten der großen Karte */
  bildZuWelt(px: number, py: number) { const v = this.ansicht(); return { x: v.cx + (px - v.W / 2) / v.s, y: v.cy - (py - v.H / 2) / v.s }; }
  weltZuBild(x: number, y: number) { const v = this.ansicht(); return { x: (x - v.cx) * v.s + v.W / 2, y: (v.cy - y) * v.s + v.H / 2 }; }
  zoomUm(px: number, py: number, f: number) {
    const w = this.bildZuWelt(px, py);
    this.zoom = Math.max(1, Math.min(ZOOM_MAX, this.zoom * f));
    const { W, H, s0 } = this.masse(), s = s0 * this.zoom;
    this.cx = w.x - (px - W / 2) / s; this.cy = w.y + (py - H / 2) / s;
    this.anstossen();
  }
  private anstossen() {
    this.bitte = true;
    if (this.rafAn || !this.lage) return;
    this.rafAn = true;
    requestAnimationFrame(() => { this.rafAn = false; if (this.bitte && this.lage) this.malen(this.lage); });
  }

  // Zeiger: ein Finger/Maus zieht, zwei Finger zoomen; kurz = Klick (eigenen Ping weg), lang oder Rechtsklick = Ping
  private ort(e: PointerEvent) { const r = this.leinwand.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  private runter(e: PointerEvent) {
    if (!this.gross) return;
    e.preventDefault();
    const p = this.ort(e);
    if (e.pointerType === 'mouse' && e.button === 2) { this.pingAn(p.x, p.y); return; }
    if (e.button !== 0) return;
    try { this.leinwand.setPointerCapture(e.pointerId); } catch { /* egal */ }
    this.zeiger.set(e.pointerId, p);
    if (this.zeiger.size === 1) {
      this.druck = { x0: p.x, y0: p.y, bewegt: false, lang: false, uhr: window.setTimeout(() => { const d = this.druck; if (d && !d.bewegt) { d.lang = true; this.pingAn(d.x0, d.y0); } }, LANG_DRUECKEN) };
    } else {
      this.druckEnde();
      const [a, b] = [...this.zeiger.values()], w = this.bildZuWelt((a.x + b.x) / 2, (a.y + b.y) / 2);
      this.zwei = { d0: Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)), zoom0: this.zoom, wx: w.x, wy: w.y };
    }
  }
  private bewegen(e: PointerEvent) {
    const alt = this.zeiger.get(e.pointerId);
    if (!alt || !this.gross) return;
    const p = this.ort(e);
    this.zeiger.set(e.pointerId, p);
    if (this.zeiger.size >= 2 && this.zwei) {
      const [a, b] = [...this.zeiger.values()], d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      this.zoom = Math.max(1, Math.min(ZOOM_MAX, this.zwei.zoom0 * d / this.zwei.d0));
      const { W, H, s0 } = this.masse(), s = s0 * this.zoom;
      this.cx = this.zwei.wx - (mx - W / 2) / s; this.cy = this.zwei.wy + (my - H / 2) / s;
      this.anstossen(); return;
    }
    const d = this.druck;
    if (d && !d.bewegt && Math.hypot(p.x - d.x0, p.y - d.y0) > 6) { d.bewegt = true; clearTimeout(d.uhr); this.leinwand.classList.add('zieht'); }
    if (d?.bewegt) { const s = this.ansicht().s; this.cx -= (p.x - alt.x) / s; this.cy += (p.y - alt.y) / s; this.anstossen(); }
  }
  private hoch(e: PointerEvent, echt: boolean) {
    if (!this.zeiger.delete(e.pointerId)) return;
    const d = this.druck;
    if (echt && d && !d.bewegt && !d.lang && this.zeiger.size === 0) this.klick(d.x0, d.y0);
    if (this.zeiger.size < 2) this.zwei = null;
    if (this.zeiger.size === 0) this.druckEnde();
  }
  private druckEnde() { if (this.druck) clearTimeout(this.druck.uhr); this.druck = null; this.leinwand.classList.remove('zieht'); }
  private pingAn(px: number, py: number) {
    // Rechtsklick auf den eigenen Ping nimmt ihn ebenfalls weg
    const t = this.pingTreffer(px, py);
    if (t >= 0) { this.pingWeg?.(t); return; }
    const w = this.bildZuWelt(px, py);
    this.pingSetzen?.(w.x, w.y);
  }
  private klick(px: number, py: number) { const t = this.pingTreffer(px, py); if (t >= 0) this.pingWeg?.(t); }
  private pingTreffer(px: number, py: number) {
    let best = -1, bd = this.touch() ? 22 : 15;
    for (const p of this.pingOrte) { const d = Math.hypot(p.x - px, p.y - 8 - py); /* Nadelkopf 8 px über der Spitze */ if (d < bd) { bd = d; best = p.id; } }
    return best;
  }

  // ---------- Zeichnen ----------
  malen(lage: KartenLage) {
    const t0 = performance.now();
    this.lage = lage; this.bitte = false;
    const el = this.leinwand, dpr = Math.min(2, devicePixelRatio || 1);
    let v: Ansicht;
    if (this.gross) v = this.ansicht();
    else { const { W, H } = this.masse(); v = { cx: lage.ix, cy: lage.iy, s: Math.min(W, H) / 2 / MINI_R, W, H }; }
    const bw = Math.round(v.W * dpr), bh = Math.round(v.H * dpr);
    if (el.width !== bw || el.height !== bh) { el.width = bw; el.height = bh; this.grundSchluessel = ''; }
    const c = this.c;
    c.setTransform(1, 0, 0, 1, 0, 0);
    if (this.gross) { this.grundMalen(v, dpr); c.drawImage(this.grund, 0, 0); } else this.miniGrund(c, v, dpr, bw, bh);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.inhalt(c, v, lage);
    if (this.gross) this.legendeZeigen(lage);
    this.dauer = performance.now() - t0;
  }

  private strassenMalen(c: CanvasRenderingContext2D, s: number, a: number, e: number, f: number) {
    // Welt → Bild: x' = a·x + e, y' = −a·y + f; Linienbreite in Weltmetern (Pixel / Maßstab)
    c.setTransform(a, 0, 0, -a, e, f);
    c.lineCap = 'round'; c.lineJoin = 'round';
    KLASSEN.forEach((kl, i) => { if (!this.pfade[i]) return; c.strokeStyle = kl.farbe; c.lineWidth = Math.max(kl.min, kl.m * s) / s; c.stroke(this.pfade[i]); });
  }
  private miniGrund(c: CanvasRenderingContext2D, v: Ansicht, dpr: number, bw: number, bh: number) {
    const P = this.miniP;
    if (!this.mini) {
      const m = this.mini = document.createElement('canvas');
      m.width = Math.round(BREITE * P); m.height = Math.round(HOEHE * P);
      const g = m.getContext('2d')!;
      g.fillStyle = GRUND; g.fillRect(0, 0, m.width, m.height);
      this.strassenMalen(g, P / 2, P, -X0 * P, Y1 * P);
    }
    c.fillStyle = '#111417'; c.fillRect(0, 0, bw, bh);
    const hw = v.W / 2 / v.s, hh = v.H / 2 / v.s;
    let sx = (v.cx - hw - X0) * P, sy = (Y1 - (v.cy + hh)) * P, sw = hw * 2 * P, sh = hh * 2 * P, dx = 0, dy = 0, dw = bw, dh = bh;
    // Quellrechteck auf die Vorlage begrenzen (sonst zeichnen manche Browser nichts)
    const k = bw / sw;
    if (sx < 0) { dx -= sx * k; dw += sx * k; sw += sx; sx = 0; }
    if (sy < 0) { dy -= sy * k; dh += sy * k; sh += sy; sy = 0; }
    if (sx + sw > this.mini.width) { const u = sx + sw - this.mini.width; sw -= u; dw -= u * k; }
    if (sy + sh > this.mini.height) { const u = sy + sh - this.mini.height; sh -= u; dh -= u * k; }
    if (sw > 1 && sh > 1) c.drawImage(this.mini, sx, sy, sw, sh, dx, dy, dw, dh);
    void dpr;
  }
  private textBreite(c: CanvasRenderingContext2D, t: string) {
    const k = c.font + '|' + t; let w = this.breiten.get(k);
    if (w === undefined) { w = c.measureText(t).width; if (this.breiten.size > 4000) this.breiten.clear(); this.breiten.set(k, w); }
    return w;
  }
  /** Hintergrund der großen Karte: Straßen, Orte, Straßennamen – nur neu, wenn sich die Ansicht ändert */
  private grundMalen(v: Ansicht, dpr: number) {
    const sl = `${v.cx.toFixed(2)},${v.cy.toFixed(2)},${v.s.toFixed(5)},${v.W},${v.H},${dpr}`;
    if (sl === this.grundSchluessel) return;
    this.grundSchluessel = sl;
    const g = this.grund;
    if (g.width !== this.leinwand.width || g.height !== this.leinwand.height) { g.width = this.leinwand.width; g.height = this.leinwand.height; }
    const c = g.getContext('2d')!, X = (x: number) => (x - v.cx) * v.s + v.W / 2, Y = (y: number) => (v.cy - y) * v.s + v.H / 2;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = '#111417'; c.fillRect(0, 0, g.width, g.height);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = GRUND; c.fillRect(X(X0), Y(Y1), BREITE * v.s, HOEHE * v.s);
    this.strassenMalen(c, v.s, dpr * v.s, dpr * (v.W / 2 - v.cx * v.s), dpr * (v.H / 2 + v.cy * v.s));
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const belegt: Kasten[] = this.grundBelegt = [];
    const passt = (k: Kasten) => k[0] >= 2 && k[1] >= 2 && k[2] <= v.W - 2 && k[3] <= v.H - 2 && frei(k, belegt);
    const namen = new Set(ORIENTIERUNG.map(o => o.n));
    const z = this.zoom;
    // bekannte Orte: Punkt und Name rechts (oder links)
    c.font = '600 11px system-ui, sans-serif'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    for (const o of this.orte) {
      if (z < ORT_ZOOM[o.rang] || namen.has(o.n)) continue;
      const x = X(o.x), y = Y(o.y);
      if (x < 0 || y < 0 || x > v.W || y > v.H) continue;
      const w = this.textBreite(c, o.n);
      const rechts: Kasten = [x - 4, y - 7, x + 7 + w, y + 7], links: Kasten = [x - 7 - w, y - 7, x + 4, y + 7];
      const k = passt(rechts) ? rechts : passt(links) ? links : null;
      if (!k) continue;
      namen.add(o.n);
      belegt.push(k);
      c.fillStyle = o.farbe; c.strokeStyle = '#000'; c.lineWidth = 1; c.beginPath(); c.arc(x, y, 3, 0, 7); c.fill(); c.stroke();
      c.textAlign = k === rechts ? 'left' : 'right';
      c.strokeStyle = '#111417e6'; c.lineWidth = 3; c.strokeText(o.n, k === rechts ? x + 6 : x - 6, y);
      c.fillStyle = o.farbe; c.fillText(o.n, k === rechts ? x + 6 : x - 6, y);
    }
    // Straßennamen entlang des längsten sichtbaren geraden Abschnitts, je Name einmal.
    c.textAlign = 'center';
    for (const n of this.namen) {
      if (z < NAME_ZOOM[n.rang] || namen.has(n.n)) continue;
      if (X(n.x1) < 0 || X(n.x0) > v.W || Y(n.y0) < 0 || Y(n.y1) > v.H) continue;
      c.font = n.rang === 0 ? '600 12px system-ui, sans-serif' : '500 11px system-ui, sans-serif';
      const w = this.textBreite(c, n.n), l = n.l * v.s;
      if (l < w + 10) continue;
      const mx = X((n.ax + n.bx) / 2), my = Y((n.ay + n.by) / 2);
      if (mx < 0 || my < 0 || mx > v.W || my > v.H) continue;
      let a = Math.atan2(-(n.by - n.ay), n.bx - n.ax);
      if (a > Math.PI / 2) a -= Math.PI; else if (a < -Math.PI / 2) a += Math.PI;
      const ca = Math.abs(Math.cos(a)), sa = Math.abs(Math.sin(a)), hx = ca * (w / 2 + 2) + sa * 7, hy = sa * (w / 2 + 2) + ca * 7;
      const k: Kasten = [mx - hx, my - hy, mx + hx, my + hy];
      // schräge Namen: der achsparallele Kasten wäre zu grob – mit drei Teilkästen entlang der Schrift prüfen
      const teile: Kasten[] = sa > 0.25 && ca > 0.25 ? [-1, 0, 1].map((t) => { const qx = mx + Math.cos(a) * t * w / 3, qy = my + Math.sin(a) * t * w / 3, r = Math.max(7, w / 6 + 2); return [qx - r, qy - r, qx + r, qy + r] as Kasten; }) : [k];
      if (!teile.every(passt)) continue;
      belegt.push(...teile);
      namen.add(n.n);
      c.save(); c.translate(mx, my); c.rotate(a);
      c.strokeStyle = '#1c2024f0'; c.lineWidth = 3.2; c.strokeText(n.n, 0, 0.5);
      c.fillStyle = n.rang === 0 ? '#f0e6cf' : '#d4d9de'; c.fillText(n.n, 0, 0.5);
      c.restore();
    }
    c.textBaseline = 'alphabetic';
  }

  private inhalt(c: CanvasRenderingContext2D, v: Ansicht, L: KartenLage) {
    const g = this.gross, W = v.W, H = v.H, k = v.s;
    const X = (x: number) => (x - v.cx) * k + W / 2, Y = (y: number) => (v.cy - y) * k + H / 2;
    const S = g ? 1.5 : W < 150 ? 0.85 : 1;
    // Seuche außerhalb des Kreises grün, nächster Kreis weiß, vom Spieler eine gestrichelte Linie dorthin, solange er draußen steht
    const zk = L.ziel, q = L.kreis;
    c.fillStyle = 'rgba(110,190,50,0.42)'; c.beginPath(); c.rect(0, 0, W, H); c.arc(X(q.x), Y(q.y), q.r * k, 0, Math.PI * 2, true); c.fill();
    c.strokeStyle = '#a6e04a'; c.lineWidth = g ? 3 : 2; c.beginPath(); c.arc(X(q.x), Y(q.y), q.r * k, 0, 7); c.stroke();
    const zoneDa = Math.abs(zk.r - q.r) > 1, draussen = zoneDa && !imKreis(zk, L.ix, L.iy);
    if (zoneDa) {
      c.strokeStyle = '#fff'; c.lineWidth = g ? 2.5 : 1.6; c.beginPath(); c.arc(X(zk.x), Y(zk.y), zk.r * k, 0, 7); c.stroke();
      if (draussen) { const d = Math.hypot(zk.x - L.ix, zk.y - L.iy), f = (d - zk.r) / d; c.save(); c.setLineDash([5, 4]); c.beginPath(); c.moveTo(X(L.ix), Y(L.iy)); c.lineTo(X(L.ix + (zk.x - L.ix) * f), Y(L.iy + (zk.y - L.iy) * f)); c.stroke(); c.restore(); }
    }
    if (g) { c.strokeStyle = '#ffffff30'; c.lineWidth = 1; c.strokeRect(X(X0), Y(Y1), BREITE * k, HOEHE * k); }
    const sichtbar = (x: number, y: number, r = 12) => x > -r && y > -r && x < W + r && y < H + r;
    // fahrbare Autos (12.12.): rote Kästchen in Fahrtrichtung, besetzte dunkler; nur im Umkreis von 220 m, besetzte immer
    for (const a of L.autos) {
      if (!a.besetzt && Math.hypot(a.x - L.ix, a.y - L.iy) > 220) continue;
      const s = g ? 1.3 : 0.85, x = X(a.x), y = Y(a.y);
      if (!sichtbar(x, y)) continue;
      c.save(); c.translate(x, y); c.rotate(a.kurs);
      c.fillStyle = a.besetzt ? '#7a2420' : '#ff4a3a'; c.strokeStyle = '#000'; c.lineWidth = 1;
      c.fillRect(-2.5 * s, -4 * s, 5 * s, 8 * s); c.strokeRect(-2.5 * s, -4 * s, 5 * s, 8 * s);
      c.restore();
    }
    if (L.faehrteZeit > 0) {
      const puls = 0.5 + 0.5 * Math.sin(L.faehrteZeit * 8);
      c.strokeStyle = `rgba(255,70,60,${0.5 + 0.5 * puls})`; c.fillStyle = 'rgba(255,70,60,0.85)'; c.lineWidth = 2;
      for (const p of L.faehrte) {
        c.beginPath(); c.arc(X(p.x), Y(p.y), 3.5, 0, 7); c.fill();
        c.beginPath(); c.arc(X(p.x), Y(p.y), 6 + puls * (g ? 10 : 5), 0, 7); c.stroke();
      }
    }
    if (L.flug) {
      const f = L.flug, s = g ? 1.7 : 1;
      c.save(); c.setLineDash([6 * s, 5 * s]); c.strokeStyle = '#fff'; c.lineWidth = 2 * s; c.shadowColor = '#000'; c.shadowBlur = 3;
      c.beginPath(); c.moveTo(X(f.von.x), Y(f.von.y)); c.lineTo(X(f.bis.x), Y(f.bis.y)); c.stroke(); c.restore();
      if (f.jetzt) {
        c.save(); c.translate(X(f.jetzt.x), Y(f.jetzt.y)); c.rotate(f.jetzt.gier); c.scale(s, s);
        c.fillStyle = '#ffd040'; c.strokeStyle = '#000'; c.lineWidth = 1;
        c.beginPath(); c.moveTo(0, -8); c.lineTo(2, -2); c.lineTo(9, 1); c.lineTo(9, 3.5); c.lineTo(2, 2); c.lineTo(1.5, 6); c.lineTo(4, 8); c.lineTo(-4, 8); c.lineTo(-1.5, 6); c.lineTo(-2, 2); c.lineTo(-9, 3.5); c.lineTo(-9, 1); c.lineTo(-2, -2); c.closePath(); c.fill(); c.stroke();
        c.restore();
      }
    }
    // Zeichen mit festem Platz in der Reihenfolge ihrer Wichtigkeit; was danach auf einem belegten Platz läge, rückt aus (Führungsstrich)
    const z: Zeichen[] = [], puls = 0.5 + 0.5 * Math.sin(performance.now() / 1000 * 7.2);
    const a = L.ausgang;
    if (a) z.push({ x: X(a.x), y: Y(a.y), r: 7 * S, text: g ? a.name : undefined, tf: '#fff', malen: (c, x, y) => { c.fillStyle = L.offen ? '#50ff90' : '#ffc850'; c.strokeStyle = '#000'; c.lineWidth = 1; c.beginPath(); c.arc(x, y, (g ? 7 : 4) * (g ? 1 : S), 0, 7); c.fill(); c.stroke(); } });
    const pings = this.pings();
    for (const p of pings) z.push({ x: X(p.x), y: Y(p.y), r: 8 * S, ping: p.id, text: g ? p.name : undefined, tf: p.farbe, malen: (c, x, y) => pinMalen(c, x, y, g ? 1.4 : S, p.farbe, p.art, puls) });
    if (L.riese) {
      const [rx, ry] = L.riese, s = g ? 1.6 : S;
      z.push({ x: X(rx), y: Y(ry), r: 6 * s, text: g ? 'Bahnhofsriese' : undefined, tf: '#ff8a7a', malen: (c, x, y) => {
        c.fillStyle = '#ff3a2a'; c.strokeStyle = '#000'; c.lineWidth = 1.5;
        c.beginPath(); c.arc(x, y - 1 * s, 5 * s, 0, 7); c.fill(); c.stroke();
        c.fillRect(x - 3 * s, y + 2 * s, 6 * s, 3.5 * s); c.strokeRect(x - 3 * s, y + 2 * s, 6 * s, 3.5 * s);
        c.fillStyle = '#000'; c.beginPath(); c.arc(x - 2 * s, y - 1.5 * s, 1.4 * s, 0, 7); c.arc(x + 2 * s, y - 1.5 * s, 1.4 * s, 0, 7); c.fill();
      } });
    }
    for (const w of L.abwuerfe) {
      const s = g ? 1.5 : S, p = puls;
      z.push({ x: X(w.x), y: Y(w.y), r: 8 * s, text: g ? 'Abwurf' : undefined, tf: '#ffb0a0', malen: (c, x, y) => {
        c.strokeStyle = `rgba(255,70,50,${0.45 + 0.5 * p})`; c.lineWidth = 2; c.beginPath(); c.arc(x, y, (7 + p * 3) * s, 0, 7); c.stroke();
        c.fillStyle = '#ff4a32'; c.strokeStyle = '#000'; c.lineWidth = 1;
        if (w.faellt) {
          c.beginPath(); c.arc(x, y - 1 * s, 4.5 * s, Math.PI, 0); c.closePath(); c.fill(); c.stroke();
          c.beginPath(); c.moveTo(x - 4 * s, y - 1 * s); c.lineTo(x - 1 * s, y + 3 * s); c.moveTo(x + 4 * s, y - 1 * s); c.lineTo(x + 1 * s, y + 3 * s); c.stroke();
          c.fillStyle = '#c98a3a'; c.fillRect(x - 1.6 * s, y + 2.4 * s, 3.2 * s, 2.4 * s);
        } else {
          c.fillRect(x - 4 * s, y - 2 * s, 8 * s, 5 * s); c.strokeRect(x - 4 * s, y - 2 * s, 8 * s, 5 * s);
          c.fillStyle = '#fff'; c.fillRect(x - 0.8 * s, y - 2 * s, 1.6 * s, 5 * s);
        }
      } });
    }
    if (L.koffer) z.push({ x: X(L.koffer.x), y: Y(L.koffer.y), r: 4 * S, text: g ? 'Koffer' : undefined, tf: '#ffd040', malen: (c, x, y) => { c.fillStyle = '#ffd040'; c.strokeStyle = '#000'; c.lineWidth = 1; c.fillRect(x - 3 * S, y - 3 * S, 6 * S, 6 * S); c.strokeRect(x - 3 * S, y - 3 * S, 6 * S, 6 * S); } });
    // bewachte Truhen (19.12.): Minikarte nur bis 400 m
    for (const w of L.bewacht) {
      if (!g && Math.hypot(w.x - L.ix, w.y - L.iy) > 400) continue;
      const s = g ? 1.4 : S;
      z.push({ x: X(w.x), y: Y(w.y), r: 5.5 * s, malen: (c, x, y) => {
        c.fillStyle = 'rgba(255,200,60,0.22)'; c.beginPath(); c.arc(x, y, 8 * s, 0, 7); c.fill();
        c.fillStyle = '#ffcf3a'; c.strokeStyle = '#2a1a00'; c.lineWidth = 1.3;
        c.beginPath(); c.moveTo(x - 4.5 * s, y + 3 * s); c.lineTo(x - 4.5 * s, y - 1 * s);
        c.quadraticCurveTo(x, y - 5.5 * s, x + 4.5 * s, y - 1 * s); c.lineTo(x + 4.5 * s, y + 3 * s); c.closePath(); c.fill(); c.stroke();
        c.beginPath(); c.moveTo(x - 4.5 * s, y - 0.6 * s); c.lineTo(x + 4.5 * s, y - 0.6 * s); c.stroke();
        c.fillStyle = '#2a1a00'; c.fillRect(x - 0.9 * s, y - 1.2 * s, 1.8 * s, 2.2 * s);
      } });
    }
    for (const m of L.marken) {
      const s = g ? 7 : 4.5 * S;
      z.push({ x: X(m.x), y: Y(m.y), r: s, text: g && m.text ? m.text : undefined, tf: '#fff', malen: (c, x, y) => {
        c.fillStyle = m.farbe; c.strokeStyle = '#000'; c.lineWidth = 1;
        c.beginPath(); c.moveTo(x, y - s * 1.3); c.lineTo(x + s, y - s * 0.3); c.lineTo(x + s, y + s); c.lineTo(x - s, y + s); c.lineTo(x - s, y - s * 0.3); c.closePath(); c.fill(); c.stroke();
      } });
    }
    for (const q of L.zonen) z.push({ x: X(q.x), y: Y(q.y), r: (g ? 9 : 5.5) * (g ? 1 : S), text: g ? 'Zombies' : undefined, tf: '#ff8a70', malen: (c, x, y) => { c.fillStyle = 'rgba(255,58,36,0.35)'; c.strokeStyle = '#ff3a24'; c.lineWidth = 1.5; c.beginPath(); c.arc(x, y, (g ? 9 : 5.5) * (g ? 1 : S), 0, 7); c.fill(); c.stroke(); } });
    // eigene Figur und Team belegen ihren Platz zuerst (rücken nie aus)
    const belegt: Kasten[] = [[X(L.ix) - 7, Y(L.iy) - 7, X(L.ix) + 7, Y(L.iy) + 7]];
    for (const t of L.team) belegt.push([X(t.x) - 4, Y(t.y) - 4, X(t.x) + 4, Y(t.y) + 4]);
    const platz = (q: Kasten) => frei(q, belegt);
    const gezeigt = z.filter((q) => sichtbar(q.x, q.y));
    for (const q of gezeigt) {
      let x = q.x, y = q.y;
      const box = (x: number, y: number): Kasten => [x - q.r, y - q.r, x + q.r, y + q.r];
      if (g && !platz(box(x, y))) {
        suche: for (let ring = 1; ring <= 3; ring++) for (let i = 0; i < 8; i++) {
          const w = (i / 8) * Math.PI * 2 - Math.PI / 2, d = ring * (q.r * 2 + 3), nx = q.x + Math.cos(w) * d, ny = q.y + Math.sin(w) * d;
          if (platz(box(nx, ny))) { x = nx; y = ny; break suche; }
        }
      }
      q.px = x; q.py = y; belegt.push(box(x, y));
    }
    c.strokeStyle = 'rgba(255,255,255,0.75)'; c.fillStyle = '#fff'; c.lineWidth = 1.2;
    for (const q of gezeigt) if (q.px !== q.x || q.py !== q.y) { c.beginPath(); c.moveTo(q.x, q.y); c.lineTo(q.px!, q.py!); c.stroke(); c.beginPath(); c.arc(q.x, q.y, 2, 0, 7); c.fill(); }
    this.pingOrte = [];
    for (const q of gezeigt) { q.malen(c, q.px!, q.py!); if (q.ping !== undefined && pings.find((p) => p.id === q.ping)?.eigen) this.pingOrte.push({ id: q.ping, x: q.px!, y: q.py! }); }
    // Beschriftungen: oben, unten, rechts, links – die erste freie Stelle, sonst keine (statt über anderen Zeichen)
    c.font = `${g ? 13 : 10}px system-ui, sans-serif`; c.textBaseline = 'middle'; c.lineJoin = 'round';
    for (const q of gezeigt) {
      if (!q.text) continue;
      const w = this.textBreite(c, q.text), x = q.px!, y = q.py!, r = q.r, h = 8;
      const stellen: [Kasten, number, number][] = [
        [[x - w / 2, y - r - 2 * h - 2, x + w / 2, y - r - 2], x, y - r - h - 2],
        [[x - w / 2, y + r + 2, x + w / 2, y + r + 2 * h + 2], x, y + r + h + 2],
        [[x + r + 3, y - h, x + r + 3 + w, y + h], x + r + 3 + w / 2, y],
        [[x - r - 3 - w, y - h, x - r - 3, y + h], x - r - 3 - w / 2, y],
      ];
      const st = stellen.find(([b]) => b[0] >= 0 && b[2] <= W && b[1] >= 0 && b[3] <= H && platz(b));
      if (!st) continue;
      belegt.push(st[0]);
      c.textAlign = 'center';
      c.strokeStyle = '#000c'; c.lineWidth = 3; c.strokeText(q.text, st[1], st[2]);
      c.fillStyle = q.tf ?? '#fff'; c.fillText(q.text, st[1], st[2]);
    }
    if (g) {
      // Erst nach den beweglichen Zeichen platzieren. Die Straßen bleiben im zwischengespeicherten Grund.
      const kreise = (zoneDa ? [q, zk] : [q]).map(t => ({ x: X(t.x), y: Y(t.y), r: t.r * k }));
      const sperren: Kasten[] = [...this.grundBelegt, ...belegt];
      for (const t of L.team) sperren.push([X(t.x) - 7, Y(t.y) - 7, X(t.x) + 7, Y(t.y) + 7]);
      for (const t of gezeigt) {
        const r = t.r + 3;
        sperren.push([t.px! - r, t.py! - r, t.px! + r, t.py! + r]);
      }
      const knopf = document.getElementById('menueknopf')?.getBoundingClientRect();
      if (knopf?.width) {
        const rand = this.leinwand.getBoundingClientRect();
        sperren.push([knopf.left - rand.left, knopf.top - rand.top, knopf.right - rand.left, knopf.bottom - rand.top]);
      }
      const punkte = ORIENTIERUNG.map(t => ({ n: t.n, x: X(t.x), y: Y(t.y) })).filter(t => sichtbar(t.x, t.y, 0));
      for (const p of punkte) {
        const punkt: Kasten = [p.x - 4, p.y - 4, p.x + 4, p.y + 4];
        if (!frei(punkt, sperren) || kreise.some(t => amRand(punkt, t))) continue;
        c.fillStyle = '#ffe3a9'; c.strokeStyle = '#111417'; c.lineWidth = 1;
        c.beginPath(); c.arc(p.x, p.y, 3, 0, 7); c.fill(); c.stroke();
        sperren.push(punkt);
      }
      c.font = 'bold 13px system-ui, sans-serif'; c.textAlign = 'center';
      c.strokeStyle = '#111417'; c.lineWidth = 3; c.fillStyle = '#ffe3a9';
      for (const p of punkte) {
        const b = ortsnamePlatz(p, this.textBreite(c, p.n), W, H, sperren, kreise);
        if (!b) continue;
        sperren.push(b);
        const x = (b[0] + b[2]) / 2, y = (b[1] + b[3]) / 2;
        c.strokeText(p.n, x, y); c.fillText(p.n, x, y);
      }
    }
    if (!g && a && sichtbar(X(a.x), Y(a.y))) { c.textAlign = 'center'; c.fillStyle = '#fff'; c.strokeStyle = '#000c'; c.lineWidth = 3; c.strokeText(a.kurz, X(a.x), Y(a.y) - 10); c.fillText(a.kurz, X(a.x), Y(a.y) - 10); }
    c.textBaseline = 'alphabetic';
    for (const t of L.team) { c.fillStyle = t.unten ? '#ff5040' : t.farbe ?? '#6cb8ff'; c.strokeStyle = '#000'; c.lineWidth = 1; c.beginPath(); c.arc(X(t.x), Y(t.y), (t.unten ? 4.5 : 3.5) * (g ? 1.2 : 1), 0, 7); c.fill(); c.stroke(); }
    // ich als Pfeil
    c.save(); c.translate(X(L.ix), Y(L.iy)); c.rotate(L.gier); if (g) c.scale(1.2, 1.2);
    c.fillStyle = '#fff'; c.strokeStyle = '#000'; c.lineWidth = 1.5;
    c.beginPath(); c.moveTo(0, -7); c.lineTo(5, 5); c.lineTo(0, 2); c.lineTo(-5, 5); c.closePath(); c.stroke(); c.fill();
    c.restore();
    // Minikarte: Randpfeile zu allem Wichtigen außerhalb der Ansicht
    if (!g) {
      const pfeil = (x: number, y: number, farbe: string) => {
        const sx = X(x), sy = Y(y);
        if (sx > 4 && sy > 4 && sx < W - 4 && sy < H - 4) return;
        const dx = sx - W / 2, dy = sy - H / 2, m = 7, t = Math.min((W / 2 - m) / Math.max(1e-6, Math.abs(dx)), (H / 2 - m) / Math.max(1e-6, Math.abs(dy)));
        c.save(); c.translate(W / 2 + dx * t, H / 2 + dy * t); c.rotate(Math.atan2(dy, dx));
        c.fillStyle = farbe; c.strokeStyle = '#000'; c.lineWidth = 1.2;
        c.beginPath(); c.moveTo(6, 0); c.lineTo(-4, -5); c.lineTo(-2, 0); c.lineTo(-4, 5); c.closePath(); c.fill(); c.stroke();
        c.restore();
      };
      if (draussen) { const d = Math.hypot(zk.x - L.ix, zk.y - L.iy), f = (d - zk.r) / d; pfeil(L.ix + (zk.x - L.ix) * f, L.iy + (zk.y - L.iy) * f, '#fff'); }
      if (a) pfeil(a.x, a.y, L.offen ? '#50ff90' : '#ffc850');
      for (const t of L.team) pfeil(t.x, t.y, t.unten ? '#ff5040' : t.farbe ?? '#6cb8ff');
      for (const p of pings) pfeil(p.x, p.y, p.farbe);
    }
  }

  /** 22.12. (Robin): Legende neben der großen Karte – dieselben Zeichen und Farben, nur was gerade auf der Karte liegt */
  private legendeZeigen(L: KartenLage) {
    const kreis = (f: string, r = 5, rand = '#000') => `<circle cx="10" cy="10" r="${r}" fill="${f}" stroke="${rand}"/>`, ring = (f: string) => `<circle cx="10" cy="10" r="7.500" fill="none" stroke="${f}" stroke-width="2"/>`;
    const haus = (f: string) => `<path d="M10 3l7 6v8H3V9z" fill="${f}" stroke="#000"/>`, eigen = L.marken.filter((m) => m.text), fremd = L.marken.find((m) => !m.text);
    const pings = this.pings(), team = L.team;
    const z: [boolean, string, string][] = [
      [true, '<path d="M10 2l6 15-6-4-6 4z" fill="#fff" stroke="#000"/>', 'Du'],
      [team.some((t) => !t.unten), kreis(team.find((t) => !t.unten)?.farbe ?? '#6cb8ff', 4, '#000'), 'Dein Team'],
      [team.some((t) => t.unten), kreis('#ff5040', 5, 'none'), 'Kollege am Boden'],
      [pings.length > 0, '<path d="M10 18 4.500 9.500a6 6 0 1 1 11 0z" fill="#ffb02e" stroke="#000"/><circle cx="10" cy="7.500" r="2.200" fill="#000"/>', 'Ping (Team)'],
      [true, '<rect width="20" height="20" fill="#4f7a2c"/>', 'Seuche, kostet Leben'],
      [true, ring('#a6e04a'), 'Sichere Zone jetzt'],
      [Math.abs(L.ziel.r - L.kreis.r) > 1, ring('#fff'), 'Nächste Zone'],
      [!!L.ausgang, kreis(L.offen ? '#50ff90' : '#ffc850'), L.offen ? 'Ausgang, offen' : 'Ausgang, noch zu'],
      [!!L.flug, '<path d="M1 10h18" stroke="#fff" stroke-width="2" stroke-dasharray="5 3"/>', 'Flugroute'],
      ...eigen.slice(0, 1).map((m): [boolean, string, string] => [true, haus(m.farbe), 'Euer Versteck']),
      [!!fremd, haus(fremd?.farbe ?? ''), 'Fremdes Versteck'],
      [L.bewacht.length > 0, '<path d="M3 16V9q7-7 14 0v7z" fill="#ffcf3a" stroke="#2a1a00"/><path d="M3 10h14" stroke="#2a1a00"/><rect x="8.500" y="9" width="3" height="4" fill="#2a1a00"/>', 'Bewachte Truhe'],
      [L.abwuerfe.length > 0, `${ring('#ff4632')}<rect x="5" y="7" width="10" height="6" fill="#ff4a32" stroke="#000"/><path d="M10 7v6" stroke="#fff" stroke-width="2"/>`, 'Versorgungsabwurf'],
      [!!L.koffer, '<rect x="5" y="5" width="10" height="10" fill="#ffd040" stroke="#000"/>', 'Koffer'],
      [L.zonen.length > 0, kreis('#ff3a2459', 7, '#ff3a24'), 'Viele Zombies'],
      [!!L.riese, '<circle cx="10" cy="8" r="6" fill="#ff3a2a" stroke="#000"/><rect x="6" y="12" width="8" height="5" fill="#ff3a2a" stroke="#000"/><circle cx="7.600" cy="8" r="1.700"/><circle cx="12.400" cy="8" r="1.700"/>', 'Bahnhofsriese'],
      [L.autos.length > 0, '<rect x="6.500" y="3" width="7" height="14" fill="#ff4a3a" stroke="#000"/>', 'Auto in der Nähe'],
      [L.faehrteZeit > 0, `${ring('#ff463c')}${kreis('#ff463c', 3, 'none')}`, 'Spieler, per Funk geortet'],
    ];
    const hilfe = this.touch() ? 'Ziehen verschiebt, zwei Finger zoomen, lange drücken setzt einen Ping' : 'Rad zoomt, Ziehen verschiebt, Rechtsklick setzt einen Ping · M oder Esc schließt';
    const neu = `<b>Karte</b>${z.filter((q) => q[0]).map((q) => `<div><svg viewBox="0 0 20 20">${q[1]}</svg>${q[2]}</div>`).join('')}<small>${hilfe}</small>`;
    if (neu !== this.legendeText) { this.legendeText = neu; this.legende.innerHTML = neu; }
  }
}

/** Ping-Nadel: Spitze am Punkt; Art als Zeichen im Kopf (Gegner ×, Beute Kästchen, Gefahr ! mit rotem Puls) */
export function pinMalen(c: CanvasRenderingContext2D, x: number, y: number, s: number, farbe: string, art: string, puls: number) {
  if (art === 'gefahr') { c.strokeStyle = `rgba(255,60,40,${0.4 + 0.5 * puls})`; c.lineWidth = 2; c.beginPath(); c.arc(x, y, (6 + puls * 5) * s, 0, 7); c.stroke(); }
  const kx = x, ky = y - 9 * s, r = 5.2 * s;
  c.fillStyle = farbe; c.strokeStyle = '#000'; c.lineWidth = 1.3;
  c.beginPath(); c.moveTo(x, y); c.lineTo(kx - r * 0.82, ky + r * 0.57); c.arc(kx, ky, r, Math.PI * 0.81, Math.PI * 0.19); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = '#000'; c.strokeStyle = '#000'; c.lineWidth = 1.4 * s;
  if (art === 'gegner') { c.beginPath(); c.moveTo(kx - 2.3 * s, ky - 2.3 * s); c.lineTo(kx + 2.3 * s, ky + 2.3 * s); c.moveTo(kx + 2.3 * s, ky - 2.3 * s); c.lineTo(kx - 2.3 * s, ky + 2.3 * s); c.stroke(); }
  else if (art === 'beute') c.fillRect(kx - 2.2 * s, ky - 2.2 * s, 4.4 * s, 4.4 * s);
  else if (art === 'gefahr') { c.fillRect(kx - 0.8 * s, ky - 3.2 * s, 1.6 * s, 4 * s); c.fillRect(kx - 0.8 * s, ky + 1.6 * s, 1.6 * s, 1.5 * s); }
  else { c.beginPath(); c.arc(kx, ky, 2 * s, 0, 7); c.fill(); }
}
