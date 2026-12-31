/**
 * Die Kamera dessen, der auf der Kreatur eine Wand hinaufläuft, und was sein Stick dort heißt.
 *
 * Hinter ihm wäre im Zimmer, und von dort sähe man nur seinen Rücken vor einer Tapete. Sie geht deshalb ein Stück weiter weg und schräg neben ihn: So ragt die Wand ins Bild hinein, man sieht, wie hoch man ist und wo es weiter
 * hinaufgeht, und auf der Seite, zu der sie schaut, ist das Alien. Kommt sie irgendwo nicht hin, rückt sie näher heran.
 *
 * Nur Rechnen, wie kamera.ts. Am Boden und in der Luft zeigt sie, was die gewohnte zeigt, und dazwischen gleitet sie.
 */
import type { Lauffigur, Punkt, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

import { tiefe } from './ebene';
import { hochkant, kurz, stickZuWelt, type Kameralage } from './kamera';
import { freierArm, HAELT_AUF, NUR_WAENDE } from './kameraarm';
import { zwischen } from './wandkamera';

/** `weit`: so viele Meter weg, quer und hochkant. `seite`: so weit neben der Geraden aus der Wand heraus (Bogenmaß), und so weit, wenn ein Alien nah ist. `tiefer`: so viel unter ihm steht sie, `hinauf`: so viel über ihn schaut sie. */
const BLICK = { weit: [5.4, 6.6], offen: [58, 66], seite: 0.62, beimAlien: 1.02, tiefer: 0.5, hinauf: [0.5, 0.35], luft: 0.7, decke: 9.6 } as const;
/** Mitte von Tier und Reiter: über den Füßen und vor der Wand. */
const MITTE = { hoch: 0.85, davor: 0.35 } as const;
/** So nah (m) zählt ein Alien, und erst wenn es so viel (m) weiter drüben ist, wechselt sie dafür die Seite. */
const ALIEN = { nah: 16, drueben: 2.5 } as const;
/** So straff (je Sekunde) folgt sie ihm, schwenkt um eine Ecke, rückt heran und wieder weg. */
const FOLGT = 11, SCHWENKT = 3.6, HERAN = 12, WEG = 2.4;
/** So lange (s) braucht sie hinüber und zurück. */
const HIN = 0.5, ZURUECK = 0.55;
/** Kommt sie von ihrem Platz aus nicht so weit weg (Anteil des Wegs), versucht sie es woanders: fast von vorn, von der anderen Seite, und zuletzt höher, über das hinweg, was im Weg steht. Bleibt es dort nur wenig besser, bleibt sie, wo sie ist. */
const ENG = 0.72, BESSER = 0.16, ANDERS = [[1, 0], [0.35, 0], [-0.35, 0], [-1, 0], [1, 2.2], [0.35, 2.2], [-0.35, 2.2], [-1, 2.2]] as const;
/** In einer Ritze zwischen Wand und Schrank ist nirgends Platz: Dann schaut sie durch den Schrank hindurch, der löst sich vor ihr ja auf. So eng muss es dafür sein, und so frei, damit es damit wieder vorbei ist. */
const RITZE = { ab: 0.42, bis: 0.62 } as const;
/** Liegt die Wand so weit (Bogenmaß) neben dem, wohin man eben noch schaute, gilt der Stick weiter wie vorher, bis man ihn loslässt oder um so viel dreht. */
const UMGEWOEHNEN = { ab: 0.8, dreht: 0.6 } as const;

const klemme = (w: number, a: number, b: number): number => Math.max(a, Math.min(b, w));
const naehere = (von: number, nach: number, rate: number, dt: number): number => von + (nach - von) * (1 - Math.exp(-rate * dt));
const mische = (a: number, b: number, u: number): number => a + (b - a) * u;
const weich = (u: number): number => u * u * (3 - 2 * u);

/** An welcher Wand sie hängt: die Richtung in den Raum. `null`: Sie steht, springt oder gleitet. */
export function reitwand(f: Pick<Lauffigur, 'ritt'>): Punkt | null { const r = f.ritt; return r && (r.nx !== 0 || r.nz !== 0) ? { x: r.nx, z: r.nz } : null; }

export class Rittkamera {
  /** 0: die gewohnte Kamera, 1: ihr eigener Blick. */
  private da = 0;
  private auge: Punkt3 | null = null;
  private um = 0;
  private seite = 1;
  private weite: number = BLICK.seite;
  private arm = 1;
  private gewischt = 0;
  /** Welcher der Plätze in `ANDERS` gerade gilt, und wie viel höher sie dort steht, geglättet. */
  private platzNr = 0;
  private hoeher = 0;
  private inRitze = false;
  private zuletzt: Kameralage | null = null;
  /** `ruhig`: weniger Bewegung. */
  constructor(private readonly ruhig = false) {}

  neu(): void { this.da = 0; this.auge = this.zuletzt = null; this.gewischt = 0; this.platzNr = 0; }
  get an(): boolean { return this.da > 0.5; }

  /** `f`: im Maß des Kerns. `wand`: siehe `reitwand`. `dreht`: um so viel hat ein Finger seit dem letzten Bild gewischt. */
  bild(dt: number, f: Punkt3, wand: Punkt | null, alien: Punkt | null, sonst: Kameralage, seiten: number, dreht = 0): Kameralage {
    if (!wand && this.da === 0) return sonst;
    this.da = klemme(this.da + (wand ? dt / HIN : -dt / ZURUECK), 0, 1);
    if (this.ruhig) this.da = wand ? 1 : 0;
    if (this.da === 0) { this.auge = this.zuletzt = null; return sonst; }
    if (wand) this.zuletzt = this.blick(dt, f, wand, alien, sonst, seiten, dreht);
    else if (this.zuletzt) {
      // Zurück gleitet sie mit ihm mit, sonst bliebe sie an der Wand stehen, von der er gerade fortsegelt.
      const { ort } = this.zuletzt, a = this.auge!, ziel = { x: f.x, y: f.y + MITTE.hoch, z: f.z }, d = { x: ziel.x - a.x, y: ziel.y - a.y, z: ziel.z - a.z };
      this.auge = ziel;
      this.zuletzt = { ...this.zuletzt, ort: { x: ort.x + d.x * 0.7, y: Math.max(BLICK.luft, ort.y + d.y * 0.7), z: ort.z + d.z * 0.7 } };
    }
    return this.zuletzt ? zwischen(sonst, this.zuletzt, weich(this.da)) : sonst;
  }

  private blick(dt: number, f: Punkt3, n: Punkt, alien: Punkt | null, sonst: Kameralage, seiten: number, dreht: number): Kameralage {
    const hoch = hochkant(seiten), soll = { x: f.x + n.x * MITTE.davor, y: f.y + MITTE.hoch, z: f.z + n.z * MITTE.davor }, frisch = this.auge === null, gerade = Math.atan2(n.x, n.z);
    const a = this.auge ??= { ...soll };
    a.x = naehere(a.x, soll.x, FOLGT, dt); a.y = naehere(a.y, soll.y, FOLGT, dt); a.z = naehere(a.z, soll.z, FOLGT, dt);
    // Von ihr aus gesehen steht das Alien auf der anderen Seite von ihm: Dann hat sie beide im Bild.
    const nah = alien !== null && Math.hypot(alien.x - f.x, alien.z - f.z) < ALIEN.nah, drueben = nah ? (alien.x - f.x) * n.z - (alien.z - f.z) * n.x : 0;
    if (frisch) this.seite = nah && Math.abs(drueben) > 0.5 ? -Math.sign(drueben) : kurz(Math.atan2(sonst.ort.x - f.x, sonst.ort.z - f.z) - gerade) < 0 ? -1 : 1;
    else if (Math.abs(drueben) > ALIEN.drueben) this.seite = -Math.sign(drueben);
    this.weite = frisch ? (nah ? BLICK.beimAlien : BLICK.seite) : naehere(this.weite, nah ? BLICK.beimAlien : BLICK.seite, SCHWENKT, dt);
    this.gewischt = klemme(naehere(this.gewischt + dreht, 0, 0.35, dt), -1.4, 1.4);
    const frei = (nr: number, was = this.inRitze ? NUR_WAENDE : HAELT_AUF): number => { const [s, mehr] = ANDERS[nr]!, { ort, auge } = this.platz(a, gerade + s * this.seite * this.weite, 1, hoch, mehr); return freierArm(auge, ort, was); };
    const bester = Math.max(...ANDERS.map((_, nr) => frei(nr, HAELT_AUF)));
    this.inRitze = bester < (this.inRitze ? RITZE.bis : RITZE.ab);
    if (this.platzNr !== 0 && frei(0) > ENG + BESSER) this.platzNr = 0;
    let platz = frei(this.platzNr);
    if (platz < ENG) ANDERS.forEach((_, nr) => { const f = frei(nr); if (f > platz + BESSER) { platz = f; this.platzNr = nr; } });
    const [s, mehr] = ANDERS[this.platzNr]!, um = gerade + s * this.seite * this.weite + this.gewischt;
    this.hoeher = frisch ? mehr : naehere(this.hoeher, mehr, SCHWENKT, dt);
    this.um = frisch ? um : kurz(this.um + kurz(um - this.um) * (1 - Math.exp(-SCHWENKT * dt)));
    // Um die Ecke herum schwenkt sie außen: In die Wand hinein darf sie auch auf dem Weg dorthin nicht.
    const neben = klemme(kurz(this.um - gerade), -1.35, 1.35), da = this.platz(a, gerade + neben, 1, hoch, this.hoeher), arm = Math.max(0.3, freierArm(da.auge, da.ort, this.inRitze ? NUR_WAENDE : HAELT_AUF));
    this.arm = frisch ? arm : naehere(this.arm, arm, arm < this.arm ? HERAN : WEG, dt);
    const { ort } = this.platz(a, gerade + neben, this.arm, hoch, this.hoeher), dx = a.x - ort.x, dy = a.y + mische(BLICK.hinauf[0], BLICK.hinauf[1], hoch) - ort.y, dz = a.z - ort.z;
    return { ort: { ...ort, y: ort.y - tiefe({ x: f.x + n.x, z: f.z + n.z }) }, gier: Math.atan2(dx, dz), neigung: -Math.atan2(dy, Math.hypot(dx, dz)), oeffnung: Math.min(80, mische(BLICK.offen[0], BLICK.offen[1], hoch) + 14 * (1 - this.arm)) };
  }
  private platz(auge: Punkt3, um: number, arm: number, hoch: number, hoeher: number): { auge: Punkt3; ort: Punkt3 } {
    const weit = mische(BLICK.weit[0], BLICK.weit[1], hoch) * arm;
    return { auge, ort: { x: auge.x + Math.sin(um) * weit, y: klemme(auge.y + (hoeher - BLICK.tiefer) * arm, BLICK.luft, BLICK.decke), z: auge.z + Math.cos(um) * weit } };
  }
}

/** Wie der Stick gerade zählt: an der Wand heißt oben hinauf und zur Seite zur Seite, gleich, von wo die Kamera schaut. */
export class Rittlenkung {
  private fest: { gier: number; wand: Punkt; stick: number } | null = null;
  private war: Punkt | null = null;
  /** Dorthin schaute die Kamera, bevor sie die Wand griff; danach stellt die Szene sie um. */
  private schaute = 0;

  /** Einmal je Takt: die Richtung (`gier`), nach der dieser Stick zählt. `schaut`: die der Kamera, solange es keine Wand gibt. */
  gier(wand: Punkt | null, schaut: number, rechts: number, vor: number): number {
    const war = this.war;
    this.war = wand;
    if (!wand) { this.fest = null; return this.schaute = schaut; }
    const zur = Math.atan2(-wand.x, -wand.z), gedrueckt = Math.hypot(rechts, vor) > 0.15, w = Math.atan2(rechts, vor);
    if (!war && gedrueckt && Math.abs(kurz(zur - this.schaute)) >= UMGEWOEHNEN.ab) this.fest = { gier: this.schaute, wand, stick: w };
    const f = this.fest;
    // Wer noch drückt wie eben am Boden, meint noch dieselbe Richtung im Zimmer. Sonst liefe er im Augenblick des Greifens woandershin.
    if (f && gedrueckt && Math.abs(kurz(w - f.stick)) < UMGEWOEHNEN.dreht && f.wand.x * wand.x + f.wand.z * wand.z > 0.9) return f.gier;
    this.fest = null;
    return zur;
  }
  richtung(wand: Punkt | null, schaut: number, rechts: number, vor: number): Punkt { return stickZuWelt(rechts, vor, this.gier(wand, schaut, rechts, vor)); }
}
