// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/amboden.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// 22.12.: Umgehauene aus dem eigenen Team – Zeichen im Bild, Hinweis „hochholen“, eigene Lage (Restkraft, wer kommt).
import * as THREE from 'three';
import { BIT } from '../../../raid-kern/src/protokoll.ts';

/** Reichweite wie im Raum (HILFE_WEIT) – hier knapper, damit der Hinweis nie zu früh kommt */
const WEIT = 1.8;

export class AmBoden {
  private liste = new Map<number, { x: number; y: number; z: number; kraft: number; hilfe: number; el: HTMLElement; wo?: string; wie?: string }>();
  private meineHilfe = 0;
  private naechster = Infinity;
  private feld = document.getElementById('unten')!;
  private text = '';
  /** Kollege, den ich gerade hochholen kann */
  ziel: { id: number; name: string; hilfe: number } | null = null;

  constructor(private sitzung: { ichId: number; team: number; steckbriefe: Map<number, { name: string; team: number }> }, private ich: () => { x: number; y: number; z: number }) {}

  liegt(id: number) { return this.liste.has(id); }
  private name(id: number) { return (this.sitzung.steckbriefe.get(id)?.name ?? 'Kollege').replace(/[<>&"]/g, ''); }

  stand(zeilen: readonly (readonly number[])[]) {
    const da = new Set<number>(), o = this.ich();
    this.naechster = Infinity;
    for (const z of zeilen) {
      const unten = (z[8] & BIT.UNTEN) !== 0 && !(z[8] & (BIT.TOT | BIT.RAUS));
      if (z[0] === this.sitzung.ichId) { this.meineHilfe = unten ? z[11] ?? 0 : 0; continue; }
      if (this.sitzung.steckbriefe.get(z[0])?.team !== this.sitzung.team) continue;
      if (!unten) { if (!(z[8] & (BIT.TOT | BIT.RAUS))) this.naechster = Math.min(this.naechster, Math.hypot(z[1] - o.x, z[2] - o.y)); continue; }
      da.add(z[0]);
      let e = this.liste.get(z[0]);
      if (!e) { const el = document.createElement('div'); el.className = 'hilfe'; el.innerHTML = '<i></i><span></span>'; document.body.appendChild(el); this.liste.set(z[0], e = { x: 0, y: 0, z: 0, kraft: 0, hilfe: 0, el }); }
      Object.assign(e, { x: z[1], y: z[2], z: z[3], kraft: z[9], hilfe: z[11] ?? 0 });
    }
    for (const [id, e] of this.liste) if (!da.has(id)) { e.el.remove(); this.liste.delete(id); }
  }

  private v = new THREE.Vector3();
  zeichnen(kamera: THREE.PerspectiveCamera, kann: boolean, ichUnten: boolean, kraft: number) {
    const o = this.ich();
    let best = WEIT; this.ziel = null;
    for (const [id, e] of this.liste) {
      const d = Math.hypot(e.x - o.x, e.y - o.y);
      if (kann && d < best && Math.abs(e.z - o.z) < 1.5) { best = d; this.ziel = { id, name: this.name(id), hilfe: e.hilfe }; }
      // Zeichen am Bildrand festhalten, wenn der Kollege nicht im Bild ist
      const v = this.v.set(e.x, e.z + 1.1, -e.y).project(kamera), hinten = v.z > 1;
      let x = hinten ? -v.x : v.x, y = hinten ? -v.y : v.y;
      const m = Math.max(Math.abs(x) / 0.9, Math.abs(y) / 0.78);
      if (m > 1 || hinten) { const k = Math.max(m, 1e-3); x /= k; y /= k; }
      const wo = `translate(${(((x + 1) / 2) * innerWidth).toFixed(0)}px,${(((1 - y) / 2) * innerHeight).toFixed(0)}px)`, hilft = e.hilfe > 0;
      const wie = `--p:${hilft ? e.hilfe : Math.round(e.kraft)}%;--f:${hilft ? '#6fd36f' : '#ff5040'}`;
      if (e.wo !== wo) { e.wo = wo; e.el.style.transform = wo; } // nur schreiben, was sich ändert
      if (e.wie !== wie) { e.wie = wie; (e.el.firstChild as HTMLElement).style.cssText = wie; }
      const t = d < 3 ? '' : `${Math.round(d)} m`; const s = e.el.lastChild as HTMLElement; if (s.textContent !== t) s.textContent = t;
    }
    document.body.classList.toggle('umgehauen', ichUnten);
    const hilft = this.meineHilfe > 0;
    const t = !ichUnten ? '' : `<b>${hilft ? 'Du wirst hochgeholt' : 'Du liegst am Boden'}</b>${hilft ? 'Bleib in der Nähe' : Number.isFinite(this.naechster) ? `Kriech zu deinem Team · ${Math.round(this.naechster)} m` : 'Dein Team kann dich hochholen'}<i><s style="width:${hilft ? this.meineHilfe : Math.round(kraft)}%"></s></i>`;
    if (t === this.text) return;
    this.text = t; this.feld.innerHTML = t; this.feld.style.display = t ? 'block' : 'none'; this.feld.className = hilft ? 'hilft' : '';
  }
}
