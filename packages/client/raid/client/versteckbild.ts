// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/versteckbild.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Versteck im Client: Bretter vor der Tür (für alle sichtbar), eigenes Versteck auf der Karte,
// Versteck-Fenster mit Lager und Ausbau (Ausbau per Knopf im Lagermenü, G holt die Beute), Hinweise an Türen.
import * as THREE from 'three';
import type { Haeuser } from '../../../raid-kern/src/haeuser.ts';
import type { Grundrisse } from '../../../raid-kern/src/kollision.ts';
import type { BarrikadeZeile, VersteckZeile } from '../../../raid-kern/src/protokoll.ts';
import { FENSTER_HB, FENSTER_HP, FENSTER_OBEN, FENSTER_UNTEN, eingangName } from '../../../raid-kern/src/verteidigung.ts';
import { imKreis, type Kreis } from '../../../raid-kern/src/runde.ts';
import { WANDLOCH } from './stadt.ts';
import { imDetail, teilAn } from './hausdetail/gebiet.ts';
import type { InventarSicht } from '../../../raid-kern/src/kampf.ts';

export interface Marke { x: number; y: number; farbe: string; text: string }

interface FensterBild { haus: number; nr: number; team: number; hp: number; max: number; x: number; y: number; nx: number; ny: number; g: THREE.Group; bretter: THREE.Group; stufe: number }
const HOLZ_H = FENSTER_OBEN - FENSTER_UNTEN;

export class Versteckbild {
  readonly gruppe = new THREE.Group();
  private bretter = new Map<number, { g: THREE.Group; stufe: number }>();
  private holz = new THREE.MeshStandardMaterial({ color: 0x8a6a48, roughness: 0.92 });
  private holzDunkel = new THREE.MeshStandardMaterial({ color: 0x5e4630, roughness: 0.95 });
  private rahmenMat = new THREE.MeshStandardMaterial({ color: 0xcfc8ba, roughness: 0.7 });
  private glas = new THREE.MeshStandardMaterial({ color: 0xbfd6dc, roughness: 0.1, transparent: true, opacity: 0.35, side: THREE.DoubleSide });
  /** 22.12.: Fenster der Verstecke, Schlüssel haus*8+nr */
  private fenster = new Map<number, FensterBild>();
  /** Alarm: Eingang (Schlüssel) → bis wann er blinkt (ms) */
  private alarmBis = new Map<number, number>();
  private zeichen = new Map<number, HTMLElement>();
  private nagel = new THREE.MeshStandardMaterial({ color: 0x404448, roughness: 0.4, metalness: 0.8 });
  zeilen: VersteckZeile[] = [];
  /** Marken für die Karte */
  marken: Marke[] = [];
  /** eigenes Versteck: Haus */
  eigenHaus = -1;
  /** Ich stehe in meinem Versteck (nur dann geht Umlagern und Ausbau) */
  drin = false;

  constructor(private haeuser: Haeuser, private welt: Grundrisse, private team: () => number, private panel: HTMLElement) {}

  /** alle Barrikaden: haus, hp, team */
  barrikaden(alle: BarrikadeZeile[]) {
    this.fensterStand(alle.filter((x) => x.length > 3));
    const b = alle.filter((x) => x.length === 3);
    const aktiv = new Set(b.map((x) => x[0]));
    for (const h of [...this.bretter.keys()]) if (!aktiv.has(h)) this.barrikade(h, 0, -1);
    for (const [h, hp, t] of b) this.barrikade(h, hp, t);
  }

  // ---------- Fenster (22.12.) ----------
  private fensterStand(zeilen: BarrikadeZeile[]) {
    const da = new Set<number>();
    for (const [haus, hp, team, nr, x, y, nx, ny, max] of zeilen) {
      const k = haus * 8 + nr; da.add(k);
      let f = this.fenster.get(k);
      if (!f) { f = { haus, nr, team, hp, max, x, y, nx, ny, g: this.rahmen(haus, x, y, nx, ny), bretter: new THREE.Group(), stufe: -1 }; f.g.add(f.bretter); this.gruppe.add(f.g); this.fenster.set(k, f); }
      f.max = max; f.team = team; this.fensterHp(f, hp);
    }
    for (const [k, f] of this.fenster) if (!da.has(k)) {
      this.welt.fensterWeg(f.haus); this.gruppe.remove(f.g); f.g.traverse((o) => (o as THREE.Mesh).geometry?.dispose()); this.fenster.delete(k);
      for (const [k2, f2] of this.fenster) if (f2.haus === f.haus && da.has(k2)) this.welt.fensterSetzen(f2.haus, f2.nr, f2.team, f2.hp <= 0, { ...f2, hb: FENSTER_HB });
    }
  }
  /** Laibung und Rahmen: Mitte in der Wand, Boden = Hausboden, örtliches z zeigt nach draußen */
  private rahmen(haus: number, x: number, y: number, nx: number, ny: number) {
    const g = new THREE.Group(), b = FENSTER_HB * 2, t = 0.34, ym = (FENSTER_OBEN + FENSTER_UNTEN) / 2;
    const teil = (w: number, h: number, d: number, px: number, py: number, pz: number) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), this.rahmenMat); m.position.set(px, py, pz); m.castShadow = m.receiveShadow = true; g.add(m); };
    teil(b + 0.16, 0.08, t, 0, FENSTER_OBEN + 0.02, 0); teil(b + 0.24, 0.07, t + 0.14, 0, FENSTER_UNTEN - 0.02, 0.02);
    for (const s of [-1, 1]) teil(0.08, HOLZ_H + 0.06, t, s * (FENSTER_HB + 0.02), ym, 0);
    g.position.set(x, this.haeuser.boden[haus], -y);
    g.rotation.y = Math.atan2(-nx, ny);
    return g;
  }
  private fensterHp(f: FensterBild, hp: number) {
    f.hp = hp;
    this.welt.fensterSetzen(f.haus, f.nr, f.team, hp <= 0, { ...f, hb: FENSTER_HB });
    // 0 aufgebrochen, 1 Laden angeschlagen, 2 Laden heil, 3–5 mit Brettern darüber
    const stufe = hp <= 0 ? 0 : hp <= FENSTER_HP * 0.5 ? 1 : hp <= FENSTER_HP ? 2 : Math.min(5, 3 + Math.floor((hp - FENSTER_HP) / 110));
    if (stufe === f.stufe) return;
    f.stufe = stufe;
    for (const c of [...f.bretter.children]) { (c as THREE.Mesh).geometry.dispose(); f.bretter.remove(c); }
    const b = FENSTER_HB * 2, dazu = (geo: THREE.BufferGeometry, m: THREE.Material, px: number, py: number, pz: number, rz = 0) => { const q = new THREE.Mesh(geo, m); q.position.set(px, py, pz); q.rotation.z = rz; q.castShadow = m !== this.glas; f.bretter.add(q); };
    if (stufe === 0) {
      // Scherben im Rahmen, ein abgerissenes Brett hängt schräg
      for (const [px, py, r, s] of [[-0.44, FENSTER_UNTEN + 0.1, 0.3, 0.16], [0.35, FENSTER_UNTEN + 0.08, -0.2, 0.13], [0.46, FENSTER_OBEN - 0.14, 2.6, 0.18]]) dazu(new THREE.CircleGeometry(s, 3), this.glas, px, py, 0.02, r);
      dazu(new THREE.BoxGeometry(0.1, 0.7, 0.03), this.holzDunkel, -0.5, FENSTER_UNTEN + 0.1, 0.16, 0.35);
      return;
    }
    // Latten mit Schießspalten: man sieht und schießt hindurch
    const latten = [[0.12, 0.04], [0.98, -0.05], [0.56, 0.02], [0.34, -0.03], [0.77, 0.05]], n = stufe === 1 ? 1 : stufe;
    for (let i = 0; i < n; i++) {
      const y = FENSTER_UNTEN + 0.06 + latten[i][0] * (HOLZ_H - 0.1);
      dazu(new THREE.BoxGeometry(b + 0.22, 0.14, 0.035), i % 2 ? this.holzDunkel : this.holz, 0, y, 0.2, latten[i][1] + (stufe === 1 ? 0.12 : 0));
      for (const s of [-1, 1]) { const na = new THREE.CylinderGeometry(0.014, 0.014, 0.03, 5); na.rotateX(Math.PI / 2); dazu(na, this.nagel, s * (b / 2 + 0.05), y, 0.225); }
    }
  }
  /** Ereignis „barrikade“: Tür oder Fenster nr */
  treffer(haus: number, hp: number, team: number, nr: number) {
    if (!nr) { this.barrikade(haus, hp, team); return; }
    const f = this.fenster.get(haus * 8 + nr); if (f) this.fensterHp(f, hp);
  }
  alarm(haus: number, nr: number) { this.alarmBis.set(haus * 8 + nr, performance.now() + 6000); }
  /** Eingänge meines Verstecks (Nr. 0 Tür) mit Haltbarkeit */
  eingaenge(): { nr: number; x: number; y: number; nx: number; ny: number; hp: number; max: number }[] {
    const z = this.eigeneZeile; if (!z) return [];
    const tu = this.haeuser.tuerVon(z[1]);
    return [{ nr: 0, x: tu.x, y: tu.y, nx: tu.nx, ny: tu.ny, hp: z[2], max: z[3] }, ...[...this.fenster.values()].filter((f) => f.haus === z[1]).sort((a, b) => a.nr - b.nr)];
  }
  /** „Fenster West“, bei zweien auf derselben Seite mit Nummer */
  name(o: { nr: number; nx: number; ny: number }) {
    const n = eingangName(o, o.nr); if (!o.nr) return n;
    const gleich = this.eingaenge().filter((q) => q.nr && eingangName(q, q.nr) === n);
    return gleich.length > 1 ? `${n} ${gleich.findIndex((q) => q.nr === o.nr) + 1}` : n;
  }
  /** je Bild: die nächsten Fenster als Löcher in die Wände, Zeichen an den eigenen Eingängen */
  private rand = { links: 0, unten: 0, von: 0, bis: 0, mitte: 0 }; private randSeit = -1e9;
  zeichnen(kamera: THREE.PerspectiveCamera, x: number, y: number, zeigen: boolean) {
    const nah = [...this.fenster.values()].map((f) => ({ f, d: Math.hypot(f.x - x, f.y - y) })).filter((q) => q.d < 90).sort((a, b) => a.d - b.d).slice(0, 6);
    WANDLOCH.zahl.value = nah.length;
    nah.forEach(({ f }, i) => { WANDLOCH.a.value[i].set(f.x, this.haeuser.boden[f.haus] + (FENSTER_OBEN + FENSTER_UNTEN) / 2, -f.y, FENSTER_HB); WANDLOCH.b.value[i].set(f.nx, -f.ny, HOLZ_H / 2, 0); });
    const jetzt = performance.now(), da = new Set<number>(), belegt: [number, number][] = [], handy = document.body.classList.contains('touch');
    if (jetzt - this.randSeit > 250) { // Tafelkanten nur viermal je Sekunde messen, jedes Bild wäre ein erzwungenes Layout
      const l = document.getElementById('links')?.getBoundingClientRect(), m = document.getElementById('mitte-oben')?.getBoundingClientRect();
      this.randSeit = jetzt; this.rand = { links: l?.right ?? 0, unten: l?.bottom ?? 0, von: m?.left ?? 0, bis: m?.right ?? 0, mitte: Math.min(m?.bottom ?? 0, innerHeight * 0.45) };
    }
    const rand = this.rand;
    if (zeigen && this.eigenHaus >= 0) for (const o of this.eingaenge()) {
      const k = this.eigenHaus * 8 + o.nr, alarm = (this.alarmBis.get(k) ?? 0) > jetzt;
      if (!this.drin && !alarm) continue;
      const p = new THREE.Vector3(o.x + o.nx * 0.15, this.haeuser.boden[this.eigenHaus] + 2.35, -(o.y + o.ny * 0.15)).project(kamera), hinten = p.z > 1;
      let px = hinten ? -p.x : p.x, py = hinten ? -p.y : p.y;
      const m = Math.max(Math.abs(px) / 0.93, Math.abs(py) / 0.8);
      if (m > 1 || hinten) { if (!alarm && o.hp > o.max * 0.3) continue; px /= Math.max(m, 1e-3); py /= Math.max(m, 1e-3); } // außerhalb des Bildes nur, wenn es dort brennt
      // nicht über Karte (oben rechts) und Tafeln (links); brennt es, rückt das Zeichen daneben statt darunter zu verschwinden
      let sx = ((px + 1) / 2) * innerWidth, sy = ((1 - py) / 2) * innerHeight; const wichtig = alarm || o.hp <= 0;
      const karteL = innerWidth - (handy ? 180 : 265), karteU = handy ? 185 : 285, tafelR = rand.links + 58, tafelU = rand.unten + 34;
      if ((sx > karteL && sy < karteU) || (sx < tafelR && sy < tafelU)) { if (!wichtig) continue; sx = Math.min(Math.max(sx, tafelR), karteL - 58); }
      if (sx > rand.von - 50 && sx < rand.bis + 50) sy = Math.max(sy, rand.mitte + 36); // unter Uhr und Zonenansage
      for (let n = 0; n < 4 && belegt.some((q) => Math.abs(q[0] - sx) < 104 && Math.abs(q[1] - sy) < 32); n++) sy += 34; // zwei Fenster in einer Blickrichtung
      belegt.push([sx, sy]);
      da.add(k);
      let e = this.zeichen.get(k);
      if (!e) { e = document.createElement('div'); e.innerHTML = '<b></b><i><s></s></i>'; document.body.appendChild(e); this.zeichen.set(k, e); }
      const anteil = Math.min(1, o.hp / o.max), text = o.hp <= 0 ? `${this.name(o)} offen!` : this.name(o);
      e.className = `eingang${alarm ? ' alarm' : ''}${o.hp <= 0 ? ' offen' : ''}`;
      if (e.firstChild!.textContent !== text) e.firstChild!.textContent = text;
      (e.lastChild!.firstChild as HTMLElement).style.width = `${Math.round(anteil * 100)}%`;
      e.style.transform = `translate(${sx.toFixed(0)}px,${sy.toFixed(0)}px) translate(-50%,-100%)`;
    }
    for (const [k, e] of this.zeichen) if (!da.has(k)) { e.remove(); this.zeichen.delete(k); }
  }

  barrikade(haus: number, hp: number, team: number) {
    this.welt.sperre[haus] = hp > 0 ? team : -2;
    const stufe = hp <= 0 ? 0 : Math.min(5, Math.ceil(hp / 120));
    const alt = this.bretter.get(haus);
    if (alt && alt.stufe === stufe) return;
    if (alt) { this.gruppe.remove(alt.g); alt.g.traverse((o) => (o as THREE.Mesh).geometry?.dispose()); this.bretter.delete(haus); }
    if (!stufe) return;
    const tu = this.haeuser.tuerVon(haus), z0 = this.haeuser.boden[haus];
    const g = new THREE.Group();
    const breite = tu.hb * 2 + 0.3;
    // quer genagelte Bretter, leicht schief, je Stufe mehr
    const lagen = [0.35, 1.55, 0.95, 0.65, 1.25];
    for (let i = 0; i < stufe; i++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(breite, 0.2, 0.05), i % 2 ? this.holzDunkel : this.holz);
      b.position.set(0, lagen[i], 0);
      b.rotation.z = (i % 2 ? -1 : 1) * (0.06 + 0.05 * i);
      b.castShadow = true;
      g.add(b);
      for (const s of [-1, 1]) { const n = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.04, 5), this.nagel); n.rotation.x = Math.PI / 2; n.position.set(s * (breite / 2 - 0.08), lagen[i], 0.03); g.add(n); }
    }
    if (stufe >= 3) {
      // Diagonale Strebe
      const d = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.2, 0.06), this.holzDunkel);
      d.position.set(0, 1.0, -0.04); d.rotation.z = 0.5; g.add(d);
    }
    // Außenseite der Tür, Blick nach draußen
    const vor = teilAn('tueren') && imDetail(tu.x, tu.y) ? 0.21 : 0.08; // vor dem Türgewände der aufgewerteten Häuser (hausdetail/tueren.ts)
    const ax = tu.x - tu.nx * vor, ay = tu.y - tu.ny * vor;
    g.position.set(ax, z0, -ay);
    g.rotation.y = Math.atan2(-tu.nx, tu.ny); // nach draußen = (−nx, ny) in Weltachsen; vorher an schrägen Wänden um den doppelten Winkel verdreht
    this.gruppe.add(g);
    this.bretter.set(haus, { g, stufe });
  }

  verstecke(v: VersteckZeile[]) {
    this.zeilen = v;
    const t = this.team();
    this.eigenHaus = v.find((z) => z[0] === t)?.[1] ?? -1;
    this.marken = v.map((z) => {
      const tu = this.haeuser.tuerVon(z[1]);
      return { x: tu.x, y: tu.y, farbe: z[0] === t ? '#6cb8ff' : '#ff6a50', text: z[0] === t ? 'Versteck' : '' };
    });
  }

  /** Hinweis für die Stelle, an der ich stehe (oder null) */
  /** angekündigter nächster Kreis */
  zone: Kreis | null = null;
  hinweis(x: number, y: number, inv: InventarSicht | null, taste: string, lagerTaste = 'G'): string | null {
    const hs = this.haeuser;
    const hier = hs.bei(x, y);
    this.drin = hier >= 0 && hier === this.eigenHaus;
    if (this.eigenHaus >= 0) {
      let nah: ReturnType<Versteckbild['eingaenge']>[0] | null = null, bd = 1;
      for (const o of this.eingaenge()) { const d = Math.hypot(o.x - x, o.y - y) / (o.nr ? 2 : 2.4); if (d < bd) { bd = d; nah = o; } }
      const kaputt = !!nah && nah.hp < nah.max, bauen = nah ? `<kbd>${taste}</kbd>${this.name(nah)} ${inv && inv.bretter < 2 ? (nah.hp > 0 && nah.hp < nah.max / 2 ? 'notdürftig flicken' : 'braucht 2 Bretter') : `${nah.hp > 0 ? 'verstärken' : 'zunageln'} · 2 Bretter${inv ? ` (du hast ${inv.bretter})` : ''}`}` : '';
      if (kaputt && (inv?.bretter ?? 0) >= 2) return bauen;
      if (this.drin && inv && inv.rucksack.some((a) => a !== 'koffer')) return `<kbd>${taste}</kbd>Beute einlagern`;
      if (kaputt) return bauen;
      if (this.drin) return null;
    }
    // fremde/freie Tür
    let h = hier;
    if (h < 0) for (const k of hs.nahe(x, y, 4)) { const tu = hs.tuerVon(k); if (Math.hypot(tu.x - x, tu.y - y) < 2.5) { h = k; break; } }
    if (h < 0) return null;
    const fremd = this.zeilen.find((r) => r[1] === h && r[0] !== this.team());
    if (fremd) return fremd[4] >= 0 ? `Fremdes Versteck · <kbd>${lagerTaste}</kbd>Lager plündern` : null;
    if (this.eigenHaus < 0) return `<kbd>${taste}</kbd>Versteck hier wählen`;
    // 22.12.: das alte liegt nicht mehr in der nächsten Zone
    const alt = hs.tuerVon(this.eigenHaus), neu = hs.tuerVon(h);
    if (this.zone && h !== this.eigenHaus && !imKreis(this.zone, alt.x, alt.y)) return `<kbd>${taste}</kbd>Hierher umziehen${imKreis(this.zone, neu.x, neu.y) ? '' : ' (auch nicht in der nächsten Zone!)'}`;
    return null;
  }

  /** Zeile des eigenen Verstecks (Lagermenü) */
  get eigeneZeile(): VersteckZeile | null { return this.zeilen.find((r) => r[1] === this.eigenHaus) ?? null; }

  /** Fenster rechts: nur im eigenen Versteck – seit 20.12. abends knapp, alles Weitere im Lagermenü (Tab) */
  private html = '';
  panelZeigen() {
    const z = this.zeilen.find((r) => r[1] === this.eigenHaus);
    if (!this.drin || !z) { this.panel.style.display = 'none'; return; }
    const [, , , , n, wert] = z, touch = document.body.classList.contains('touch');
    // Handy: nur 100–130 px Platz unter Lebens- und Teamtafel – Lagerstand in der Kopfzeile, schwächster Eingang zuerst, das Lagermenü hat dort einen Knopf
    const oeffnungen = this.eingaenge(); if (touch) oeffnungen.sort((p, q) => p.hp / p.max - q.hp / q.max);
    const html = `<h3${touch ? ' data-lagermenue' : ''}>Versteck${touch ? `<small>Lager <b>${n}</b></small>` : ''}</h3>
      ${oeffnungen.map((o) => `<div class="ein${o.hp <= 0 ? ' offen' : ''}"><span>${this.name(o)}</span><div class="hp"><i style="width:${Math.round(Math.min(1, o.hp / o.max) * 100)}%"></i></div><small>${o.hp > 0 ? Math.round(o.hp) : 'offen'}</small></div>`).join('')}
      ${touch ? '' : `<p>Lager: <b>${n}</b> Sachen · ${wert} Punkte</p><p class="tipp"><kbd>Tab</kbd>Lagermenü · <kbd>X</kbd>einlagern · <kbd>G</kbd>holen</p>
      <div class="ab" data-lagermenue style="cursor:pointer;text-align:center"><b>Lagermenü öffnen</b></div>`}`;
    if (this.html !== html) { this.html = html; this.panel.innerHTML = html; }
    this.panel.style.display = 'block';
  }
}
