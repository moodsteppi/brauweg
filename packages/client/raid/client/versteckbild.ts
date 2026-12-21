// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/versteckbild.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Versteck im Client: Bretter vor der Tür (für alle sichtbar), eigenes Versteck auf der Karte,
// Versteck-Fenster mit Lager und Ausbau (Tasten 1–4, G holen), Hinweise an Türen.
import * as THREE from 'three';
import type { Haeuser } from '../../../raid-kern/src/haeuser.ts';
import type { Grundrisse } from '../../../raid-kern/src/kollision.ts';
import type { VersteckZeile } from '../../../raid-kern/src/protokoll.ts';
import { DINGE, type InventarSicht } from '../../../raid-kern/src/kampf.ts';
import { AUSBAU, kostenText } from '../../../raid-kern/src/versteck.ts';

export interface Marke { x: number; y: number; farbe: string; text: string }

export class Versteckbild {
  readonly gruppe = new THREE.Group();
  private bretter = new Map<number, { g: THREE.Group; stufe: number }>();
  private holz = new THREE.MeshStandardMaterial({ color: 0x8a6a48, roughness: 0.92 });
  private holzDunkel = new THREE.MeshStandardMaterial({ color: 0x5e4630, roughness: 0.95 });
  private nagel = new THREE.MeshStandardMaterial({ color: 0x404448, roughness: 0.4, metalness: 0.8 });
  zeilen: VersteckZeile[] = [];
  /** Marken für die Karte */
  marken: Marke[] = [];
  /** eigenes Versteck: Haus */
  eigenHaus = -1;
  /** Ich stehe in meinem Versteck (dann gehen Tasten 1–4 an den Ausbau) */
  drin = false;

  constructor(private haeuser: Haeuser, private welt: Grundrisse, private team: () => number, private panel: HTMLElement) {}

  /** alle Barrikaden: haus, hp, team */
  barrikaden(b: [number, number, number][]) {
    const aktiv = new Set(b.map((x) => x[0]));
    for (const h of [...this.bretter.keys()]) if (!aktiv.has(h)) this.barrikade(h, 0, -1);
    for (const [h, hp, t] of b) this.barrikade(h, hp, t);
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
    const ax = tu.x - tu.nx * 0.08, ay = tu.y - tu.ny * 0.08;
    g.position.set(ax, z0, -ay);
    g.rotation.y = Math.atan2(-tu.nx, -tu.ny) + Math.PI;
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
  hinweis(x: number, y: number, inv: InventarSicht | null, taste: string): string | null {
    const hs = this.haeuser;
    const hier = hs.bei(x, y);
    this.drin = hier >= 0 && hier === this.eigenHaus;
    if (this.eigenHaus >= 0) {
      const tu = hs.tuerVon(this.eigenHaus);
      const anTuer = Math.hypot(tu.x - x, tu.y - y) < 2.4 && (hier === this.eigenHaus || hier < 0);
      const z = this.zeilen.find((r) => r[1] === this.eigenHaus);
      if (this.drin && inv && inv.rucksack.some((a) => a !== 'koffer')) return `<kbd>${taste}</kbd>Beute einlagern`;
      if (anTuer && z && z[2] < z[3]) return `<kbd>${taste}</kbd>Barrikade ${z[2] > 0 ? 'verstärken' : 'bauen'} · 2 Bretter${inv ? ` (du hast ${inv.bretter})` : ''}`;
      if (this.drin) return null;
    }
    // fremde/freie Tür
    let h = hier;
    if (h < 0) for (const k of hs.nahe(x, y, 4)) { const tu = hs.tuerVon(k); if (Math.hypot(tu.x - x, tu.y - y) < 2.5) { h = k; break; } }
    if (h < 0) return null;
    const fremd = this.zeilen.find((r) => r[1] === h && r[0] !== this.team());
    if (fremd) return fremd[4] >= 0 ? `Fremdes Versteck · <kbd>G</kbd>Lager plündern` : null;
    if (this.eigenHaus < 0) return `<kbd>${taste}</kbd>Hier Versteck einrichten`;
    return null;
  }

  /** Zeile des eigenen Verstecks (Lagermenü) */
  get eigeneZeile(): VersteckZeile | null { return this.zeilen.find((r) => r[1] === this.eigenHaus) ?? null; }

  /** Fenster rechts: nur im eigenen Versteck – seit 20.12. abends knapp, alles Weitere im Lagermenü (Tab) */
  panelZeigen(inv: InventarSicht | null) {
    const z = this.zeilen.find((r) => r[1] === this.eigenHaus);
    if (!this.drin || !z) { this.panel.style.display = 'none'; return; }
    const [, , hp, hpMax, n, wert, bits] = z;
    const lager = inv?.lager ?? [];
    const zaehl = new Map<string, number>();
    for (const a of lager) zaehl.set(a, (zaehl.get(a) ?? 0) + 1);
    const liste = [...zaehl].map(([a, k]) => `${k}× ${DINGE[a as keyof typeof DINGE].name}`).join(', ') || 'leer';
    const zeilen = AUSBAU.map((a, i) => {
      const fertig = bits & (1 << i);
      return `<div class="ab${fertig ? ' fertig' : ''}"${fertig ? '' : ` data-bau="${i + 1}"`}><kbd>${i + 1}</kbd><b>${a.name}</b>${fertig ? ' ✓' : ` <span>${kostenText(a)}</span>`}<small>${a.text}</small></div>`;
    }).join('');
    void liste; void zeilen;
    const html = `<h3>Versteck</h3>
      <div class="hp"><i style="width:${Math.round((hp / hpMax) * 100)}%"></i></div><small>Barrikade ${hp}/${hpMax}</small>
      <p>Lager: <b>${n}</b> Sachen · ${wert} Punkte</p>
      <p class="tipp"><kbd>Tab</kbd>Lagermenü · <kbd>E</kbd>einlagern · <kbd>G</kbd>holen</p>
      <div class="ab" data-lagermenue style="cursor:pointer;text-align:center"><b>Lagermenü öffnen</b></div>`;
    if (this.panel.innerHTML !== html) this.panel.innerHTML = html;
    this.panel.style.display = 'block';
  }
}
