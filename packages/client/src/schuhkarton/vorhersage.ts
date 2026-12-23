/**
 * Was der eigene Finger bewirkt, soll man sofort sehen und nicht erst nach dem Weg zum Server und zurück.
 * Die Figur rechnet mit derselben Bewegung wie der Server (bewegung.ts im Kern) voraus und wird an jeder
 * Sicht abgeglichen; die Hand des Alien läuft ihrem Ziel mit demselben Tempo nach.
 */
import { darfLaufen, laufen, tempoVon, umfeldVon } from '@brauweg/schuhkarton-kern/bewegung';
import type { Umfeld } from '@brauweg/schuhkarton-kern/haus';
import type { Aktion, MenschSicht, Punkt, Punkt3, Sicht } from '@brauweg/schuhkarton-kern/typen';
import { ALIEN, DT } from '@brauweg/schuhkarton-kern/werte';

export type Senden = (aktion: Aktion) => void;
export interface EigeneFigur { x: number; z: number; winkel: number; tempo: number }

/** Nach einer langen Pause (Reiter im Hintergrund) nicht alles nachholen, der Server hat auch nicht gewartet. */
const HOECHSTENS_NACHHOLEN = 0.25;
/** Ab hier war es kein Rechenfehler, sondern ein Ortswechsel (auf den Tisch, zurück ins Haus). */
const SPRUNG = 1.5;

export const eigeneFigur = (s: Sicht): MenschSicht | undefined =>
  s.ich.mensch === null ? undefined : s.menschen.find((m) => m.id === s.ich.mensch);

/** In der Hand oder unter dem Becher des Alien: Dann heißt jeder Knopfdruck Zappeln. */
export const festgehalten = (m: MenschSicht | undefined): boolean =>
  m?.zustand === 'gehoben' || m?.zustand === 'zappelt' || m?.zustand === 'gefangen';

export class Vorhersage {
  private folge = 0;
  /** Gesendet, aber vom Server noch nicht bestätigt. */
  private offen: { folge: number; x: number; z: number }[] = [];
  private ort: Punkt | null = null;
  private vorher: Punkt = { x: 0, z: 0 };
  /** Rest einer Berichtigung, der in Bruchteilen einer Sekunde verschwindet, statt die Figur springen zu lassen. */
  private fehler: Punkt = { x: 0, z: 0 };
  private rest = 0;
  private winkel = 0;
  private tempo = 0;
  private steht = true;
  private umfeld: { s: Sicht; u: Umfeld } | null = null;

  /** Neue Leitung oder neue Runde: Der Server zählt die Schritte dieses Geräts wieder ab 1. */
  neu(): void {
    this.folge = 0;
    this.offen = [];
    this.ort = null;
    this.fehler = { x: 0, z: 0 };
    this.rest = 0;
    this.steht = true;
    this.umfeld = null;
  }

  abgleich(s: Sicht): void {
    const ich = eigeneFigur(s);
    if (!ich) { this.ort = null; return; }
    this.offen = this.offen.filter((o) => o.folge > s.ich.ack);
    let neu: Punkt = { x: ich.x, z: ich.z };
    if (darfLaufen(ich)) for (const o of this.offen) neu = this.rechne(neu, o, s, ich);
    if (!this.ort) { this.setze(neu, ich.winkel); return; }
    const dx = this.ort.x - neu.x, dz = this.ort.z - neu.z;
    if (Math.hypot(dx, dz) > SPRUNG) { this.setze(neu, ich.winkel); return; }
    this.fehler = { x: this.fehler.x + dx, z: this.fehler.z + dz };
    this.vorher = { x: this.vorher.x - dx, z: this.vorher.z - dz };
    this.ort = neu;
    if (!darfLaufen(ich) || ich.zieht !== null) this.winkel = ich.winkel;
  }

  /** Ein Bild. `richtung` in Weltachsen, Länge höchstens 1. */
  bild(dt: number, richtung: Punkt, s: Sicht, senden: Senden): EigeneFigur | null {
    const ich = eigeneFigur(s);
    if (!ich || !this.ort) return null;
    this.rest = Math.min(HOECHSTENS_NACHHOLEN, this.rest + dt);
    while (this.rest >= DT) { this.rest -= DT; this.schritt(richtung, s, ich, senden); }
    const schwund = Math.exp(-dt * 12);
    this.fehler = { x: this.fehler.x * schwund, z: this.fehler.z * schwund };
    const t = this.rest / DT;
    return {
      x: this.vorher.x + (this.ort.x - this.vorher.x) * t + this.fehler.x,
      z: this.vorher.z + (this.ort.z - this.vorher.z) * t + this.fehler.z,
      winkel: this.winkel,
      tempo: this.tempo,
    };
  }

  private schritt(richtung: Punkt, s: Sicht, ich: MenschSicht, senden: Senden): void {
    const alt = this.ort!;
    this.vorher = alt;
    const still = Math.hypot(richtung.x, richtung.z) < 0.05;
    // Ein einziges „steht“ genügt; danach muss niemand zwanzigmal je Sekunde nichts melden.
    if (still && this.steht) { this.tempo = 0; return; }
    this.steht = still;
    const o = { folge: ++this.folge, x: still ? 0 : richtung.x, z: still ? 0 : richtung.z };
    senden({ art: 'laufen', x: o.x, z: o.z, folge: o.folge });
    this.offen.push(o);
    // Ohne Antwort vom Server wächst die Liste sonst, bis die Leitung als tot gilt.
    if (this.offen.length > 60) this.offen.shift();
    if (!darfLaufen(ich)) { this.tempo = 0; return; }
    this.ort = this.rechne(alt, o, s, ich);
    this.tempo = Math.hypot(this.ort.x - alt.x, this.ort.z - alt.z) / DT;
    if (!still && ich.zieht === null) this.winkel = Math.atan2(o.x, o.z);
  }

  private rechne(ort: Punkt, richtung: Punkt, s: Sicht, ich: MenschSicht): Punkt {
    if (this.umfeld?.s !== s) this.umfeld = { s, u: umfeldVon(ich, s.zimmer, s.moebel) };
    const zieht = ich.zieht === null ? null : s.moebel.find((m) => m.id === ich.zieht)?.art ?? null;
    const tempo = tempoVon({ ort: ich.ort, zieht, traegt: ich.traegt !== null, kraft: (ich.geheim?.kraftBis ?? 0) > s.zeit });
    return laufen(ort, richtung, tempo, DT, this.umfeld.u);
  }

  private setze(p: Punkt, winkel: number): void {
    this.ort = p;
    this.vorher = p;
    this.fehler = { x: 0, z: 0 };
    this.winkel = winkel;
  }
}

/** Hand und Blick des eigenen Alien. */
export class Handfuehrung {
  hand: Punkt3 | null = null;
  blick: Punkt | null = null;
  private ziel: Punkt3 | null = null;
  private greift = false;
  private rest = 0;
  private gesendet = '';

  neu(): void { this.hand = null; this.blick = null; this.ziel = null; this.greift = false; this.gesendet = ''; }

  fuehre(ziel: Punkt3, greift: boolean): void { this.ziel = ziel; this.greift = greift; }
  /** Finger weg: Die Hand öffnet sich und bleibt, wo sie ist. */
  loslassen(): void { this.greift = false; }

  bild(dt: number, s: Sicht, senden: Senden): void {
    const a = s.alien;
    // Schlafend oder abgewandt steht die Hand auch auf dem Server still.
    if (!a.wach || a.schautWeg || !this.hand || !this.blick) { this.hand = { ...a.hand }; this.blick = { ...a.blick }; }
    const { ziel } = this;
    if (!ziel) return;
    this.rest += dt;
    if (this.rest >= DT) {
      this.rest = 0;
      const stand = `${ziel.x.toFixed(2)} ${ziel.y.toFixed(2)} ${ziel.z.toFixed(2)} ${this.greift}`;
      if (stand !== this.gesendet) {
        this.gesendet = stand;
        senden({ art: 'hand', ...ziel, greift: this.greift });
        senden({ art: 'blick', x: ziel.x, z: ziel.z });
      }
    }
    if (!a.wach || a.schautWeg) return;
    const h = this.hand, d = Math.hypot(ziel.x - h.x, ziel.y - h.y, ziel.z - h.z);
    const f = d > 0 ? Math.min(1, (ALIEN.handTempo * dt) / d) : 0;
    this.hand = { x: h.x + (ziel.x - h.x) * f, y: h.y + (ziel.y - h.y) * f, z: h.z + (ziel.z - h.z) * f };
    const b = this.blick, e = Math.hypot(ziel.x - b.x, ziel.z - b.z);
    const g = e > 0 ? Math.min(1, (ALIEN.blickTempo * dt) / e) : 0;
    this.blick = { x: b.x + (ziel.x - b.x) * g, z: b.z + (ziel.z - b.z) * g };
  }
}
