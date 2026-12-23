/**
 * Der Gang. Ein aufgesetzter Fuß wird genau um den Weg zurückgeschoben, den die Figur in diesem Bild
 * macht; deshalb rutscht er nicht, auch nicht beim Beschleunigen, in Kurven oder rückwärts beim Ziehen.
 * Schrittlänge und Takt folgen dem Tempo.
 */
import type { Koerperbau } from './figuren';
import { bruch, klemme, mische, stufe } from './rechnen';

export interface Gangart {
  /** Anteil des Schritts am Boden, langsam und schnell. */
  boden: readonly [number, number];
  /** Weg am Boden in Beinlängen: Grundwert, Zuwachs je m/s, Höchstwert. */
  weite: readonly [number, number, number];
  /** Wie hoch der Fuß gehoben wird, in Beinlängen. */
  hub: number;
  /** Abstand der Füße von der Mitte, 1 = Hüftbreite. */
  spur: number;
  /**
   * Schneller als `ab`: mehr Luft zwischen den Schritten statt schnellerer Beine. Ohne das trippelte die Kleine
   * bei 4,2 m/s mit fast sechs Doppelschritten je Sekunde. `voll` ist das Tempo, ab dem es ganz gilt.
   */
  sprint?: { ab: number; voll: number; boden: number; weite: number };
}

export const GANGARTEN = {
  laufen: { boden: [0.6, 0.36], weite: [0.4, 0.4, 1.3], hub: 0.3, spur: 0.8, sprint: { ab: 3, voll: 4, boden: 0.2, weite: 1.4 } },
  schleichen: { boden: [0.66, 0.62], weite: [0.62, 0.35, 1.05], hub: 0.42, spur: 0.75 },
  ziehen: { boden: [0.68, 0.6], weite: [0.42, 0.3, 0.9], hub: 0.16, spur: 1.35 },
  tragen: { boden: [0.62, 0.42], weite: [0.36, 0.34, 1.0], hub: 0.24, spur: 1.1 },
  rennen: { boden: [0.42, 0.3], weite: [0.6, 0.26, 1.4], hub: 0.55, spur: 0.7 },
  brett: { boden: [0.62, 0.42], weite: [0.36, 0.34, 1.0], hub: 0.26, spur: 1, sprint: { ab: 2.4, voll: 3.3, boden: 0.26, weite: 1.25 } },
  ballon: { boden: [0.52, 0.34], weite: [0.42, 0.34, 1.2], hub: 0.42, spur: 0.75, sprint: { ab: 2.4, voll: 3.3, boden: 0.2, weite: 1.35 } },
} as const satisfies Record<string, Gangart>;

export interface Fuss { x: number; z: number; y: number; unten: boolean; abX: number; abZ: number; kipp: number; /** Drehung gegen den Körper: Ein stehender Fuß dreht in der Kurve nicht mit. */ dreh: number; abDreh: number }

export class Gang {
  /** 0 bis 1, ein ganzer Doppelschritt. Bei 0 setzt der linke Fuß auf. */
  phase = 0;
  /** Geglättetes Tempo in m/s. */
  tempo = 0;
  /** 0 = steht, 1 = läuft. */
  anteil = 0;
  /** 0 = geht, 1 = rennt mit Flugphase. */
  flug = 0;
  /** 0 bis 1: lange Sätze statt schneller Schritte, siehe `Gangart.sprint`. */
  sprint = 0;
  /** Weg am Boden in Metern. */
  weite = 0;
  boden = 0.6;
  /** Abstand der Füße von der Mitte, 1 = Hüftbreite. */
  spur = 0.8;
  /** Laufrichtung aus Sicht der Figur. */
  richtungX = 0;
  richtungZ = 1;
  readonly fuesse: [Fuss, Fuss];

  constructor(private readonly bau: Koerperbau) {
    const f = (): Fuss => ({ x: 0, z: 0, y: 0, unten: true, abX: 0, abZ: 0, kipp: 0, dreh: 0, abDreh: 0 });
    this.fuesse = [f(), f()];
  }

  /** `dx`, `dz`: Weg der Figur in diesem Bild aus ihrer eigenen Sicht; `drehung`: wie weit sie sich dabei drehte. */
  schritt(art: Gangart, dx: number, dz: number, drehung: number, dt: number): void {
    if (dt <= 0) return;
    const v = Math.hypot(dx, dz) / dt, B = this.bau.bein;
    const los = this.anteil < 0.02 && v > 0.05;
    this.tempo = los ? v : mische(v, this.tempo, Math.exp(-12 * dt));
    this.anteil = mische(stufe(0.03, 0.3, v), this.anteil, Math.exp(-16 * dt));
    if (v > 0.05) {
      const w = los ? 1 : 1 - Math.exp(-14 * dt);
      this.richtungX = mische(this.richtungX, dx / dt / v, w);
      this.richtungZ = mische(this.richtungZ, dz / dt / v, w);
      const l = Math.hypot(this.richtungX, this.richtungZ) || 1;
      this.richtungX /= l;
      this.richtungZ /= l;
    }
    this.spur = art.spur;
    this.flug = stufe(0.9, 2.1, this.tempo);
    this.boden = mische(art.boden[0], art.boden[1], this.flug);
    this.weite = B * Math.min(art.weite[2], art.weite[0] + art.weite[1] * this.tempo);
    this.sprint = art.sprint ? stufe(art.sprint.ab, art.sprint.voll, this.tempo) : 0;
    if (art.sprint && this.sprint > 0) {
      this.boden = mische(this.boden, art.sprint.boden, this.sprint);
      this.weite = mische(this.weite, B * art.sprint.weite, this.sprint);
    }
    if (los) {
      // Losgehen aus dem Stand: links steht unter der Hüfte, rechts schwingt gerade vorbei.
      this.phase = this.boden / 2;
      for (const f of this.fuesse) { f.x = f.z = f.y = f.abX = f.abZ = f.dreh = f.abDreh = 0; f.unten = f === this.fuesse[0]; }
    }
    const dauer = this.weite / Math.max(0.05, this.boden * this.tempo);
    if (v > 0.05) this.phase = bruch(this.phase + dt / dauer);

    // Schiebt einen stehenden Fuß um den Anteil `a` dieses Bildes weiter: Am Ort bleiben heißt, sich aus Sicht
    // der Figur zurückzubewegen und zurückzudrehen. Erst drehen, dann schieben: Der Weg gilt in der neuen Blickrichtung.
    const steht = (f: Fuss, seite: number, a: number): void => {
      const s = Math.sin(-drehung * a), c = Math.cos(drehung * a), x = f.x + seite, z = f.z;
      f.x = x * c + z * s - seite - dx * a;
      f.z = z * c - x * s - dz * a;
      f.dreh -= drehung * a;
    };
    this.fuesse.forEach((f, i) => {
      const seite = (i === 0 ? 1 : -1) * this.bau.huefte * art.spur;
      const ph = bruch(this.phase + i * 0.5), zielX = this.richtungX * this.weite * 0.5, zielZ = this.richtungZ * this.weite * 0.5;
      if (ph < this.boden) {
        if (!f.unten) {
          f.unten = true;
          // Der Rest des Bildes nach dem Aufsetzen zählt schon als Stand.
          f.x = zielX;
          f.z = zielZ;
          f.dreh = 0;
          steht(f, seite, Math.min(dt, ph * dauer) / dt);
        } else steht(f, seite, 1);
        f.y = 0;
        const u = ph / this.boden;
        // Ferse hebt am Ende ab, beim Gehen setzt sie zuerst auf.
        f.kipp = stufe(0.72, 1, u) * 0.55 * this.richtungZ - (1 - stufe(0, 0.2, u)) * 0.3 * this.richtungZ * (1 - this.flug);
      } else {
        if (f.unten) {
          f.unten = false;
          // Bis zum Abheben stand er noch, also zählt dieser Teil des Bildes als Weg am Boden.
          steht(f, seite, klemme(1 - ((ph - this.boden) * dauer) / dt, 0, 1));
          f.abX = f.x;
          f.abZ = f.z;
          f.abDreh = f.dreh;
        }
        // Er löst sich und landet mit dem Tempo des Bodens; sonst schleift er im ersten und letzten Bild mit.
        const u = (ph - this.boden) / (1 - this.boden), w = stufe(0, 1, u), lang = (v * dauer * (1 - this.boden));
        const mit = -Math.min(lang, this.weite * 1.3) * u * (1 - u) * (1 - u) + Math.min(lang, this.weite) * u * u * (1 - u);
        f.x = mische(f.abX, zielX, w) + this.richtungX * mit;
        f.z = mische(f.abZ, zielZ, w) + this.richtungZ * mit;
        f.dreh = mische(f.abDreh, 0, w);
        f.y = Math.sin(Math.PI * u) * art.hub * B * klemme(0.45 + this.tempo * 0.4, 0.45, 1);
        f.kipp = (mische(0.75, -0.3, stufe(0, 0.85, u)) * (0.6 + 0.4 * this.flug)) * this.richtungZ;
      }
    });
  }

  /** In Zuständen ohne Gang: ausklingen, damit der nächste Schritt wieder sauber aus dem Stand kommt. */
  ruhe(dt: number): void {
    this.anteil *= Math.exp(-16 * dt);
    this.tempo *= Math.exp(-12 * dt);
    this.sprint = 0;
  }
}
