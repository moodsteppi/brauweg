/**
 * Bewegung eines Möbels: alles läuft über gedämpfte Federn, damit jeder
 * Zustandswechsel weich ist, auch wenn er mitten in den vorigen fällt.
 * Bewegt werden nur ein innerer Knoten und Knochen — die Gruppe selbst gehört
 * der Szene, die sie verschiebt, dreht und dem Alien in die Hand gibt.
 */
import type { Bone, Object3D } from 'three';

import type { MoebelArt } from './masse';
import type { Gelenk, Haltung } from './werkbank';

export type MoebelZustand = 'normal' | 'gezogen' | 'verdeckt' | 'offen' | 'wackelt';

/** Liegt flach auf oder hängt fest: Als starres Ganzes zu kippen sähe nach Brett aus. */
const NICHT_KIPPEN: ReadonlySet<MoebelArt> = new Set(['teppich', 'decke', 'bodenloch', 'turmseil']);
/** Unter diese passt keine Decke: Das Loch bekommt lose Bretter, das Seil hängt frei. */
export const OHNE_HAUBE: ReadonlySet<MoebelArt> = new Set(['bodenloch', 'turmseil']);
/** So lange dauert das Nachbeben, bis nur noch ein Zittern bleibt. */
const BEBEN_DAUER = 2.4;
const RESTBEBEN = 0.14;

class Feder {
  wert = 0;
  ziel = 0;
  private tempo = 0;
  constructor(private readonly kraft: number, private readonly daempfung: number, private readonly anschlag = false) {}
  schritt(dt: number): void {
    this.tempo += ((this.ziel - this.wert) * this.kraft - this.tempo * this.daempfung) * dt;
    this.wert += this.tempo * dt;
    // Eine zufallende Tür schlägt an und federt zurück, statt durch den Schrank zu schwingen.
    if (this.anschlag && this.wert < 0) { this.wert = 0; this.tempo *= -0.25; }
  }
  springe(): void { this.wert = this.ziel; this.tempo = 0; }
  get ruht(): boolean { return Math.abs(this.ziel - this.wert) < 0.0008 && Math.abs(this.tempo) < 0.004; }
}

export interface Glieder {
  traeger: Object3D;
  gelenke: readonly Gelenk[];
  /** Je Gelenk ein Knochen, gleiche Reihenfolge. */
  knochen: readonly Bone[];
  /** Holt die Decke beim ersten Verdecken; vorher kostet sie nichts. */
  haube: () => { sichtbar: (ja: boolean) => void; oben: Bone; saum: Bone } | null;
}

export class Bewegung {
  private name: MoebelZustand = 'normal';
  private readonly auf = new Feder(75, 11.5, true);
  private readonly zug = new Feder(110, 12);
  private readonly decke = new Feder(60, 11, true);
  private beben = 0;
  private zeit = 0;
  private begonnen = false;
  private still = false;
  private haube: ReturnType<Glieder['haube']> = null;
  private readonly winkel: number;

  constructor(private readonly art: MoebelArt, private readonly masse: readonly [b: number, t: number, h: number], private readonly g: Glieder) {
    // Schmale Möbel dürfen schiefer stehen; die gehobene Kante bleibt überall etwa gleich hoch.
    this.winkel = Math.min(0.16, Math.max(0.05, 0.12 / masse[0]));
    this.zeige();
  }

  zustand(name: MoebelZustand): void {
    // Die Szene meldet den Zustand in jedem Bild; nur ein Wechsel darf etwas auslösen.
    if (name === this.name) return;
    this.name = name;
    this.still = false;
    this.auf.ziel = name === 'offen' ? 1 : 0;
    this.zug.ziel = name === 'gezogen' ? 1 : 0;
    this.decke.ziel = name === 'verdeckt' && !OHNE_HAUBE.has(this.art) ? 1 : 0;
    if (this.decke.ziel) this.haube ??= this.g.haube();
    this.beben = name === 'wackelt' ? 1 : 0;
    // Wer später dazukommt, soll offene Schränke offen vorfinden und nicht alle zugleich aufgehen sehen.
    if (!this.begonnen) {
      for (const f of [this.auf, this.zug, this.decke]) f.springe();
      this.zeige();
    }
  }

  aktualisieren(dt: number): void {
    this.begonnen = true;
    if (this.still || !(dt > 0)) return;
    // Nach einem Ruckler oder Tabwechsel in kleinen Schritten, sonst schießen die Federn über; mehr als eine halbe Sekunde holt niemand nach.
    let rest = Math.min(dt, 0.5);
    while (rest > 1e-6) {
      const d = Math.min(rest, 1 / 60);
      rest -= d;
      this.zeit += d;
      this.auf.schritt(d);
      this.zug.schritt(d);
      this.decke.schritt(d);
      if (this.beben > 0) this.beben = Math.max(this.name === 'wackelt' ? RESTBEBEN : 0, this.beben - (d / BEBEN_DAUER) * (0.35 + this.beben));
    }
    this.still = this.beben === 0 && this.name !== 'gezogen' && this.art !== 'turmseil' && this.auf.ruht && this.zug.ruht && this.decke.ruht;
    if (this.still) for (const f of [this.auf, this.zug, this.decke]) f.springe();
    this.zeige();
  }

  private zeige(): void {
    this.kippe();
    this.g.gelenke.forEach((g, k) => this.stelle(g, this.g.knochen[k]!));
    this.legeDecke();
  }

  private kippe(): void {
    const { traeger } = this.g, [b, t, h] = this.masse, z = this.zug.wert, w = this.beben, s = this.zeit;
    if (NICHT_KIPPEN.has(this.art)) {
      traeger.rotation.y = w * 0.03 * Math.sin(s * 17);
      return;
    }
    if (this.art === 'ball') {
      // Ein Ball kippelt nicht, er rollt: Weg und Drehung hängen über den Radius zusammen.
      const weg = z * (0.06 + 0.05 * Math.sin(s * 5)) + w * 0.1 * Math.sin(s * 8), r = h / 2, dreh = -weg / r;
      traeger.rotation.z = dreh;
      traeger.position.set(weg + r * Math.sin(dreh), r - r * Math.cos(dreh), 0);
      return;
    }
    const quer = z * (this.winkel + 0.018 * Math.sin(s * 13) + 0.008 * Math.sin(s * 21)) + w * this.winkel * 0.62 * Math.sin(s * 15);
    const laengs = z * 0.012 * Math.sin(s * 9.3) + w * Math.min(0.08, 0.035 / t) * Math.sin(s * 11.7 + 0.8);
    traeger.rotation.set(laengs, z * 0.05 + w * 0.015 * Math.sin(s * 7), quer);
    // Um die untere Kante kippen statt um die Mitte: Kein Bein taucht in den Boden.
    traeger.position.y = (b / 2) * Math.abs(Math.sin(quer)) + (t / 2) * Math.abs(Math.sin(laengs));
  }

  private stelle(g: Gelenk, knochen: Bone): void {
    const ab = g.ab ?? 0;
    const auf = Math.max(0, (this.auf.wert - ab) / (1 - ab)), zug = this.zug.wert;
    const teil = (feld: keyof Haltung, k: 0 | 1 | 2, ruhe: number): number =>
      ruhe + ((g.offen?.[feld]?.[k] ?? ruhe) - ruhe) * auf + ((g.gezogen?.[feld]?.[k] ?? ruhe) - ruhe) * zug;
    knochen.position.set(g.ort[0] + teil('schub', 0, 0), g.ort[1] + teil('schub', 1, 0), g.ort[2] + teil('schub', 2, 0));
    // Beim Nachbeben klappert alles Bewegliche ein wenig mit, aber nur nach außen.
    const klappern = this.beben * 0.05 * Math.abs(Math.sin(this.zeit * 19 + g.ort[0] * 3));
    const pendel = (g.pendelt ?? 0) * Math.sin(this.zeit * 1.7 + g.ort[2]) * (1 + 4 * this.beben + 2 * zug);
    knochen.rotation.set(teil('dreh', 0, 0) + (g.offen?.dreh?.[0] ?? 0) * klappern, teil('dreh', 1, 0) + (g.offen?.dreh?.[1] ?? 0) * klappern, teil('dreh', 2, 0) + (g.offen?.dreh?.[2] ?? 0) * klappern + pendel);
    if (g.waechst) knochen.scale.setScalar(Math.max(0.0001, auf));
    else knochen.scale.set(teil('mass', 0, 1), teil('mass', 1, 1), teil('mass', 2, 1));
  }

  private legeDecke(): void {
    if (!this.haube) return;
    const d = this.decke.wert, da = d > 0.02 || this.decke.ziel > 0;
    this.haube.sichtbar(da);
    if (!da) return;
    // Die Oberseite landet zuerst, der Saum schwebt noch und legt sich danach an.
    const oben = Math.min(1, d * 1.5), hoch = (1 - oben) * 0.5, weit = 0.25 + 0.75 * Math.min(1, d * 2.2);
    this.haube.oben.position.y = hoch;
    this.haube.oben.scale.set(weit, weit, weit);
    const luft = 1 - d;
    this.haube.saum.position.y = hoch + Math.max(0, luft) * 0.42;
    const breit = weit * (1 + luft * 0.22);
    this.haube.saum.scale.set(breit, weit, breit);
  }
}
