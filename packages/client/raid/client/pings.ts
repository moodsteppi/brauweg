// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/pings.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Pings im Client (23.12., Niklas): V, mittlere Maustaste, Pad Steuerkreuz rechts oder der Handy-Knopf markiert den Punkt unter dem
// Fadenkreuz; trifft der Blick einen Zombie oder Gegner, heißt der Ping „Gegner“, eine Kiste oder ein Ding „Beute“, sonst „Ort“. Zweimal
// schnell = „Gefahr“ (der erste Druck wartet dafür 0,28 s). Auf der großen Karte setzt Rechtsklick/langes Drücken einen Ping (karte.ts).
// Sichtbar nur fürs eigene Team: Marker in der Welt (Abstand, Name, am Bildrand festgehalten), Mini- und große Karte, eine kurze Zeile,
// je Teammitglied eine Farbe, ein kurzer Ton aus klang.ts. Die Regeln prüft der Raum (gemeinsam/pings.ts) – online der Server.
import * as THREE from 'three';
import { PING_ARTEN, PING_NAMEN, PING_ABSTAND, type PingArt, type PingZeile } from '../../../raid-kern/src/pings.ts';
import { TAKT, type AnServer, type Steckbrief } from '../../../raid-kern/src/protokoll.ts';
import type { Raum } from '../../../raid-kern/src/raum.ts';
import type { KartenPing } from './karte.ts';
import { handy, RANG } from './tafelreihe.ts';

/** wie im Esc-Menü (menue.ts): Farbe nach Platz im Team, Plätze nach Kennung */
export const TEAMFARBEN = ['#6cb8ff', '#ffb02e', '#5ccf4a', '#ff6a8a'];
/** Wartezeit auf den zweiten Druck („Gefahr“) */
export const DOPPEL = 0.28;
/** so weit reicht der Ping-Strahl */
const WEITE = 300;

interface PingSitzung { ichId: number; team: number; online: boolean; steckbriefe: Map<number, Steckbrief>; raum?: Raum }
export interface PingHilfen {
  sitzung: PingSitzung;
  kamera: THREE.Camera;
  welt: { strahl(x0: number, y0: number, x1: number, y1: number, z?: number, team?: number, ohneMoebel?: boolean, dz?: number): number };
  hoehe: (x: number, y: number) => number;
  /** Zombies und Gegner dort, wo sie gerade gezeigt werden (Spielkoordinaten) */
  gegner: () => Iterable<{ x: number; y: number; z: number }>;
  /** liegt bei (x, y, z) eine Kiste oder ein Ding? */
  beuteBei: (x: number, y: number, z: number) => boolean;
  klang: { aufheben(): void; kofferFremd(): void };
  /** eigene Figur (für Abstände; sonst die Kamera) */
  ort?: () => { x: number; y: number };
}

export function teamFarbe(s: PingSitzung, id: number) {
  const team = s.steckbriefe.get(id)?.team ?? (id === s.ichId ? s.team : -1);
  const ids = [...s.steckbriefe.values()].filter((t) => t.team === team).map((t) => t.id);
  if (!ids.includes(id)) ids.push(id);
  ids.sort((a, b) => a - b);
  return TEAMFARBEN[Math.max(0, ids.indexOf(id)) % TEAMFARBEN.length];
}

/** Ziel unter dem Fadenkreuz: Punkt und Art. Strahl von der Kamera; Wand (Welt.strahl), Boden in 1-m-Schritten, Gegner auf 1 m neben dem Strahl */
export function pingZiel(h: PingHilfen): { x: number; y: number; z: number; art: PingArt } | null {
  const k = h.kamera, o = new THREE.Vector3(), d = new THREE.Vector3();
  k.getWorldPosition(o); k.getWorldDirection(d);
  const ox = o.x, oy = -o.z, oz = o.y, fx = d.x, fy = -d.z, fz = d.y, fl = Math.hypot(fx, fy);
  if (fl < 1e-4) return null;
  let D = WEITE;
  const wand = h.welt.strahl(ox, oy, ox + fx * WEITE, oy + fy * WEITE, oz, h.sitzung.team, false, fz * WEITE);
  if (wand < 1) D = wand * WEITE;
  for (let t = 1; t < D; t += 1) if (oz + fz * t < h.hoehe(ox + fx * t, oy + fy * t)) { D = Math.max(0.5, t - 0.5); break; }
  let art: PingArt = 'ort', px = ox + fx * D, py = oy + fy * D, pz = oz + fz * D;
  let best = D + 1;
  for (const g of h.gegner()) {
    const dx = g.x - ox, dy = g.y - oy, dz = g.z + 1 - oz, vor = dx * fx + dy * fy + dz * fz;
    if (vor < 1 || vor > D + 1.5 || vor > best) continue;
    const qx = dx - fx * vor, qy = dy - fy * vor, qz = dz - fz * vor;
    if (Math.hypot(qx, qy, qz) < 1.1) { best = vor; art = 'gegner'; px = g.x; py = g.y; pz = g.z; }
  }
  if (art === 'ort' && h.beuteBei(px, py, pz)) art = 'beute';
  return { x: px, y: py, z: pz, art };
}

export class Pings {
  private liste: { z: PingZeile; bis: number }[] = [];
  private bekannt = new Set<number>();
  private erstes = true;
  private warte: { x: number; y: number; z: number; art: PingArt; bis: number } | null = null;
  private zuletzt = -1e9;
  private ebene: HTMLElement; private zeile: HTMLElement;
  private marker = new Map<number, HTMLElement>();
  private ws: WebSocket | null = null;
  private stand = -1; private standZeit = 0;
  private v = new THREE.Vector3();

  constructor(private h: PingHilfen) {
    this.ebene = document.getElementById('pings') ?? document.body.appendChild(Object.assign(document.createElement('div'), { id: 'pings' }));
    this.zeile = document.getElementById('pingzeile') ?? document.body.appendChild(Object.assign(document.createElement('div'), { id: 'pingzeile' }));
    if (h.sitzung.online) {
      // netz.ts hat keinen Haken für neue Nachrichten und darf hier nicht geändert werden: die Verbindung der OnlineSitzung direkt anhören
      // (unbekannte Arten übergeht deren onmessage). Sauberer Weg für später: OnlineSitzung.aufPings und OnlineSitzung.ping() in netz.ts
      this.ws = (h.sitzung as unknown as { ws?: WebSocket }).ws ?? null;
      this.ws?.addEventListener('message', (m) => {
        if (typeof m.data !== 'string' || !m.data.startsWith('{"t":"pings"')) return;
        try { this.empfangen((JSON.parse(m.data) as { p: PingZeile[] }).p); } catch { /* kaputt */ }
      });
    }
  }

  private jetzt() { return performance.now() / 1000; }
  private schicken(n: Extract<AnServer, { t: 'ping' }>) {
    const s = this.h.sitzung;
    if (s.raum) { s.raum.ping(s.ichId, n); this.offlineHolen(true); return; }
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(n));
  }
  /** Übungsspiel: Pings direkt aus dem Raum (gleiche Regeln wie der Server) */
  private offlineHolen(sofort = false) {
    const r = this.h.sitzung.raum; if (!r) return;
    const v = r.pings.version(this.h.sitzung.team), t = this.jetzt();
    if (!sofort && v === this.stand && t - this.standZeit < 1) return;
    this.stand = v; this.standZeit = t;
    this.empfangen(r.pings.fuerTeam(this.h.sitzung.team, r.tick / TAKT));
  }
  private empfangen(p: PingZeile[]) {
    const t = this.jetzt();
    this.liste = p.map((z) => ({ z, bis: t + z[6] / 10 }));
    const neu = p.filter((z) => !this.bekannt.has(z[0]));
    for (const z of p) this.bekannt.add(z[0]);
    if (this.erstes) { this.erstes = false; return; } // beim Beitreten keine Tonfolge für alte Pings
    for (const z of neu) this.ansagen(z);
  }
  private name(id: number) { const s = this.h.sitzung; return id === s.ichId ? 'Du' : s.steckbriefe.get(id)?.name ?? 'Team'; }
  private ich() { if (this.h.ort) return this.h.ort(); const k = new THREE.Vector3(); this.h.kamera.getWorldPosition(k); return { x: k.x, y: -k.z }; }
  private ansagen(z: PingZeile) {
    const art = PING_ARTEN[z[5]] ?? 'ort', i = this.ich(), m = Math.round(Math.hypot(z[2] - i.x, z[3] - i.y));
    if (art === 'gefahr') this.h.klang.kofferFremd(); else this.h.klang.aufheben();
    const e = document.createElement('div');
    e.style.color = teamFarbe(this.h.sitzung, z[1]);
    e.textContent = `${this.name(z[1])}: ${PING_NAMEN[art]}, ${m} m`;
    if (handy.tafeln) { handy.tafeln.melden(this.zeile, e.textContent, art === 'gefahr' ? RANG.runde : RANG.info, 2, () => this.zeile.replaceChildren(e)); return; } // Handy: eine Tafel nach der anderen
    this.zeile.prepend(e);
    while (this.zeile.children.length > 3) this.zeile.lastElementChild!.remove();
    setTimeout(() => e.classList.add('weg'), 3600); setTimeout(() => e.remove(), 4200);
  }

  /** Ping auf der großen Karte (Punkt aus der Karte, Höhe vom Boden) */
  aufKarte(x: number, y: number) {
    const t = this.jetzt();
    if (t - this.zuletzt < PING_ABSTAND) return;
    this.zuletzt = t;
    this.schicken({ t: 'ping', x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, art: 'ort' });
  }
  weg(id: number) { this.schicken({ t: 'ping', weg: id }); }

  /** für karte.ts */
  fuerKarte(): KartenPing[] {
    const s = this.h.sitzung, t = this.jetzt();
    return this.liste.filter((p) => p.bis > t).map(({ z }) => ({ id: z[0], x: z[2], y: z[3], art: PING_ARTEN[z[5]] ?? 'ort', farbe: teamFarbe(s, z[1]), eigen: z[1] === s.ichId, name: this.name(z[1]) }));
  }
  get anzahl() { return this.fuerKarte().length; }

  /** jedes Bild: Taste gedrückt? (eingabe.pingAbholen), darf gepingt werden (lebt, nicht im Menü)? */
  zeichnen(gedrueckt: boolean, darf: boolean) {
    const t = this.jetzt();
    this.offlineHolen();
    if (gedrueckt && darf) {
      if (this.warte) { this.warte.art = 'gefahr'; this.warte.bis = t; }
      else if (t - this.zuletzt >= PING_ABSTAND) {
        const z = pingZiel(this.h);
        if (z) this.warte = { ...z, bis: t + DOPPEL };
      }
    }
    if (this.warte && t >= this.warte.bis) {
      const w = this.warte; this.warte = null; this.zuletzt = t;
      this.schicken({ t: 'ping', x: Math.round(w.x * 10) / 10, y: Math.round(w.y * 10) / 10, z: Math.round(w.z * 10) / 10, art: w.art });
    }
    this.markerZeigen(t);
  }

  /** Marker in der Welt: Abstand und Name; außerhalb des Bildes am Rand festgehalten, mit Pfeil */
  private markerZeigen(t: number) {
    const k = this.h.kamera, i = this.ich(), W = innerWidth, H = innerHeight, rand = 34, da = new Set<number>();
    for (const { z, bis } of this.liste) {
      if (bis <= t) continue;
      const id = z[0]; da.add(id);
      let e = this.marker.get(id);
      const art = PING_ARTEN[z[5]] ?? 'ort';
      if (!e) {
        e = document.createElement('div'); e.className = `ping ${art}`;
        e.innerHTML = '<div><span></span><b></b><i></i></div>';
        e.style.setProperty('--f', teamFarbe(this.h.sitzung, z[1]));
        e.querySelector('span')!.textContent = `${this.name(z[1])} · ${PING_NAMEN[art]}`;
        this.ebene.appendChild(e); this.marker.set(id, e);
      }
      this.v.set(z[2], z[4] + 1.6, -z[3]).project(k);
      let x = (this.v.x + 1) / 2 * W, y = (1 - this.v.y) / 2 * H;
      const hinten = this.v.z > 1;
      const am = hinten || x < rand || x > W - rand || y < rand + 20 || y > H - rand;
      if (am) {
        // vom Bildmitte aus auf den Rand schieben (hinter der Kamera gespiegelt)
        let dx = x - W / 2, dy = y - H / 2;
        if (hinten) { dx = -dx; dy = -dy; if (Math.abs(dy) < 1 && Math.abs(dx) < 1) dy = 1; }
        const f = Math.min((W / 2 - rand) / Math.max(1e-6, Math.abs(dx)), (H / 2 - rand - 10) / Math.max(1e-6, Math.abs(dy)));
        x = W / 2 + dx * f; y = H / 2 + dy * f;
        e.style.setProperty('--w', `${Math.atan2(dy, dx)}rad`);
      }
      e.classList.toggle('rand', am);
      e.style.transform = `translate(${x.toFixed(0)}px,${y.toFixed(0)}px)`;
      e.querySelector('b')!.textContent = `${Math.round(Math.hypot(z[2] - i.x, z[3] - i.y))} m`;
      e.classList.toggle('bald', bis - t < 2);
    }
    for (const [id, e] of this.marker) if (!da.has(id)) { e.remove(); this.marker.delete(id); }
  }
}
