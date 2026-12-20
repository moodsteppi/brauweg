// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/gemeinsam/zombies.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Zombie-Horde: schläft weit weg von Spielern, wird wach durch Sicht oder Lärm, jagt über Sichtlinie
// oder die Spur des Opfers, greift im Nahbereich an. Läuft auf dem Server (und offline im Client).
import type { Grundrisse } from './kollision.js';
import type { ZombieZeile } from './protokoll.js';
import type { Wegenetz } from './wegnetz.js';

export const Z = { DOESEN: 0, SUCHEN: 1, JAGEN: 2, ANGRIFF: 3, TOT: 4 } as const;
const RADIUS = 0.36;
const TEMPO = { schlurfen: 0.7, suchen: 1.9, jagen: 3.7 };
// Angriffsweite und Halteabstand passend zur breiten Spielfigur (Kampfschau 11.12.: bei 0,85 m steckten Zombies im Kopf)
const KOERPER = 0.95;
// BISS_LUECKE: Umzingelt von 12 war man nach 2,8 s tot (Probe werkzeug/proben/umzingelt.ts) – jetzt beißen sie abwechselnd
const BISS_LUECKE = 0.55;
const SICHT = 22, ANGRIFF_WEITE = 1.3, SCHADEN = 10, ANGRIFF_PAUSE = 1.25; // 14 war zu hart: drei Zombies töteten in ~4 s
/** Ausholen vor dem ersten Schlag: passt zum Schlag-Clip (Arme hoch ab 1,2 s, Treffer bei 2,05 s, im Client 1,28-fach) */
export const AUSHOLEN = 0.6;
/** Mindestabstand lebender Zombies untereinander (zwei Schlurfer; größere halten mehr) */
const ABSTAND = 0.62;

/** 12.12. (Robin: „verschiedene Zombies, vielleicht einen sehr viel stärkeren, selteneren, größeren oder einen mit Axt“):
 *  Arten mit eigenen Werten; tempo/groesse sind Faktoren, stossFest 0…1 schluckt Rückstoß, anteil = Wahrscheinlichkeit beim Erscheinen */
/** 19.12.: wie stark der Anteil je Art mit der Härte wächst (Schlurfer, Läufer, Axt, Koloss, Schreier, Bläher) */
export const HAERTE_PLUS = [-0.45, 1.0, 1.2, 2.2, 0.3, 0.8, 1.6, 0];
/** 19.12. Abend: Koloss-Ansturm */
export const STURM_LAUERN = 0.75, STURM_TEMPO = 7.5, STURM_SCHADEN = 35;
export interface ZombieArt { name: string; anteil: number; leben: number; tempo: number; schaden: number; weite: number; pause: number; ausholen: number; groesse: number; radius: number; stossFest: number; stoss: number;
  /** Schutzweste: Faktor für Kugeln in den Körper (Kopf, Explosion, Feuer, Nahkampf voll) */
  panzer?: number;
  /** 20.12.: Sprint – beim Jagen auf den letzten 15 m (über 2,5 m) Tempo × sprint */
  sprint?: number }
// 19.12. Nacht (Truhen mit Waffe, fast alle bewaffnet – Messung rundenausgang.ts): Anteile zu den starken Arten verschoben –
// Schlurfer 0,68 → 0,6, Axt 0,1 → 0,13, Koloss 0,03 → 0,045, Polizist 0,03 → 0,06
export const ZOMBIE_ARTEN: readonly ZombieArt[] = [
  { name: 'schlurfer', anteil: 0.6, leben: 60, tempo: 1, schaden: SCHADEN, weite: ANGRIFF_WEITE, pause: ANGRIFF_PAUSE, ausholen: AUSHOLEN, groesse: 1, radius: RADIUS, stossFest: 0, stoss: 0 },
  // Läufer: rennt los, sobald er etwas sieht, hält aber wenig aus
  // 20.12.: Sprint auf den letzten 15 m (4,9 → 7,1 m/s) – bewaffnete Bots erschossen jeden Läufer, bevor er ankam (rundenausgang)
  { name: 'laeufer', anteil: 0.12, leben: 40, tempo: 1.32, schaden: 8, weite: 1.3, pause: 1.0, ausholen: 0.5, groesse: 0.96, radius: 0.34, stossFest: 0, stoss: 0, sprint: 1.45 },
  // Axtmann: langsamer, holt weit aus, trifft hart und von weiter weg
  { name: 'axt', anteil: 0.13, leben: 95, tempo: 0.9, schaden: 22, weite: 1.65, pause: 1.7, ausholen: 0.85, groesse: 1.04, radius: 0.38, stossFest: 0.3, stoss: 0.4 },
  // Koloss: selten, ~2,5 m, steckt sehr viel ein, kaum Rückstoß, sein Schlag wirft die Figur zurück
  // 20.12.: Stahlplatten auch im Spiel – Körpertreffer 60 % (Funken/Blechklang wie beim Polizisten), Kopf voll; dafür Leben 450 → 420.
  // Pistole Körper 23 statt 15 Treffer, Kopf 7; Bots zielen auf Gepanzerte zu 75 % auf den Kopf (8 statt 12 Treffer)
  { name: 'koloss', anteil: 0.045, leben: 420, tempo: 0.78, schaden: 30, weite: 1.85, pause: 2.0, ausholen: 1.0, groesse: 1.4, radius: 0.55, stossFest: 0.85, stoss: 1.6, panzer: 0.6 },
  // Schreier (13.12.): schwach, schreit einmal, wenn er jemanden entdeckt – Zombies im Umkreis von SCHREI_WEITE kommen nachsehen
  { name: 'schreier', anteil: 0.04, leben: 45, tempo: 0.95, schaden: 8, weite: ANGRIFF_WEITE, pause: ANGRIFF_PAUSE, ausholen: AUSHOLEN, groesse: 0.98, radius: RADIUS, stossFest: 0, stoss: 0 },
  // Bläher (13.12.): aufgedunsen und langsam, platzt beim Tod – Schaden im Umkreis PLATZ_R für Zombies und Spieler (auch Kette)
  { name: 'blaeher', anteil: 0.03, leben: 110, tempo: 0.8, schaden: 12, weite: ANGRIFF_WEITE, pause: 1.5, ausholen: 0.7, groesse: 1.06, radius: 0.5, stossFest: 0.45, stoss: 0 },
  // Polizist (19.12. Abend, Robin: stärkere Zombies, mit allen Waffen eingerechnet): Schutzweste – Körpertreffer nur 30 %, der Kopf
  // zählt voll (×2). Belohnt Zielen und Jagdgewehr/Revolver, Granate und Molotow wirken voll. Lässt Munition fallen, manchmal eine Dienstwaffe.
  { name: 'polizist', anteil: 0.06, leben: 110, tempo: 0.95, schaden: 14, weite: ANGRIFF_WEITE, pause: ANGRIFF_PAUSE, ausholen: AUSHOLEN, groesse: 1.03, radius: 0.4, stossFest: 0.4, stoss: 0.2, panzer: 0.3 },
  // Riese (19.12. Abend, Robin: BR-Gefühl, stärkere Zombies): Boss, genau einer je Runde am Bahnhofsplatz, erscheint nie zufällig.
  // ~3,3 m, Ansturm wie der Koloss, dazu Stampfen (Schockwelle im Umkreis STAMPF_R, angekündigt), unter halbem Leben wütend
  // (schneller, stampft öfter). Bleibt an der Leine um seinen Platz. Lässt legendäre Beute fallen.
  { name: 'riese', anteil: 0, leben: 2200, tempo: 0.95, schaden: 40, weite: 2.4, pause: 2.1, ausholen: 1.05, groesse: 1.85, radius: 0.72, stossFest: 0.97, stoss: 2.4 },
];
export const RIESE = 7;
/** Stampfen: Umkreis, Ankündigung (s), Schaden in der Mitte (außen 40 %), Pause (wütend kürzer); Leine um den Platz */
export const STAMPF_R = 6, STAMPF_LAUERN = 1.1, STAMPF_SCHADEN = 38, STAMPF_PAUSE = 6.5, STAMPF_PAUSE_WUT = 4, RIESE_LEINE = 38;
/** Brockenwurf des Riesen (19.12. Abend, Messung mess_riese: rückwärts gehend nahm man gar keinen Schaden): Opfer in 9–30 m Sicht →
 *  0,9 s ausholen, dann fliegt ein Pflasterbrocken auf die vorausberechnete Stelle (60 % Vorhalt), Einschlag im Umkreis WURF_R */
export const WURF_AUSHOLEN = 0.9, WURF_R = 2.6, WURF_SCHADEN = 32, WURF_PAUSE = 5.5, WURF_PAUSE_WUT = 3.5, WURF_MIN = 6, WURF_MAX = 30;
export const wurfFlug = (d: number) => 0.6 + d / 28;
/** Leine der Koloss-Wächter um den Platz vor ihrer Truhe */
export const WAECHTER_LEINE = 26;
export const SCHREIER = 4, SCHREI_WEITE = 28;
/** 20.12.: Läufer (Index 1) rufen ihr Rudel im Umkreis */
export const LAEUFER = 1, RUDEL_WEITE = 40;
/** 20.12.: Hinterhalt im Haus – erst ab 5 m, dann 1,6 s Ausbruch mit 1,8 × Jagdtempo */
export const LAUER_NAH = 5, AUSBRUCH = 1.6, AUSBRUCH_TEMPO = 1.8;
/** Ausbruch: Möbelkästen bis HECHT_HOCH über den Füßen überspringt er (Theke ~1,1 m); Regale/Schränke halten ihn auf */
export const HECHT_HOCH = 1.25;
/** 20.12.: Rastersuche, wenn der seitliche Umweg nichts findet (A/B: OHNE_RASTER_WEG) */
/** 20.12.: halbe Gassenbreite der Rastersuche (Zombieradius 0,36 minus etwas Spiel) */
const MOEBEL_SPALT = 0.28;
export const RASTER_WEG = typeof process === 'undefined' || !process.env?.OHNE_RASTER_WEG;
/** 20.12.: Biss-Strahl in Armhöhe – über Theke, Bank, Kübel, Motorhaube greift er hinweg (vorher 1,0 m: hinter einer Theke war man sicher) */
export const BISS_HOEHE = typeof process !== 'undefined' && process.env?.BISS_ALT ? 1.0 : 1.35;
/** 20.12.: Einkreisen – Winkelversatz je Spur (±1, ±2) */
export const EINKREIS_WINKEL = 0.35;
/** 20.12.: Umweg auch um hohe Möbel (Schalter für A/B: OHNE_UMWEG_REGAL) */
export const UMWEG_REGAL = typeof process === 'undefined' || !process.env?.OHNE_UMWEG_REGAL;
export const BLAEHER = 5, PLATZ_R = 5, PLATZ_Z = 170, PLATZ_S = 55;
export const POLIZIST = 6;
export const artVon = (z: { art?: number }) => ZOMBIE_ARTEN[z.art ?? 0] ?? ZOMBIE_ARTEN[0];

export interface Zombie {
  id: number; x: number; y: number; z: number; vx: number; vy: number; blick: number;
  /** 20.12.: seitlicher Zwischenpunkt um ein niedriges Hindernis (Bank, Kübel, Auto) zwischen ihm und dem Ziel */
  umweg?: { x: number; y: number; bis: number };
  /** 20.12.: wartet im Haus auf Beute (Hinterhalt) – sieht/hört erst ab LAUER_NAH; dann Ausbruch bis ausbruchBis */
  lauer?: boolean; ausbruchBis?: number;
  /** sichtbarer Sprung über Möbel (m über dem Boden), nur in der Zeile */
  hub?: number;
  /** 20.12.: frühestens dann wieder Rastersuche */
  rasterBis?: number;
  zustand: number; leben: number;
  /** Index in ZOMBIE_ARTEN (fehlt = Schlurfer) */
  art?: number;
  /** 19.12.: brennt bis zu dieser Zeit (Horde-Uhr, Molotow) */
  brenntBis?: number;
  /** 19.12.: flieht bis zu dieser Zeit weg von (fliehX, fliehY) – Feuer */
  fliehBis?: number; fliehX?: number; fliehY?: number;
  /** 19.12.: Nachbrennen – wer zündete, wann zuletzt im Feuer getroffen */
  brennVon?: number; brandZeit?: number;
  /** 19.12. Abend: Koloss-Ansturm – 1 lauert, 2 rennt, 3 benommen (Wand); Restzeit, Richtung, ab wann wieder, wen schon getroffen */
  sturm?: number; sturmT?: number; sturmW?: number; sturmAb?: number; sturmTraf?: number[];
  /** 19.12. Abend: Riese – Platz (Leine), Stampf-Ankündigung (Restzeit), ab wann wieder, kehrt gerade heim */
  heimX?: number; heimY?: number; stampf?: number; stampfAb?: number; heim?: boolean;
  /** Riese: Ausholen zum Brockenwurf (Restzeit), ab wann wieder */
  wurf?: number; wurfAb?: number; wurfZiel?: number;
  /** Riese: zuletzt getroffen (Horde-Uhr) – erholt sich nur, wenn länger niemand schießt */
  getroffen?: number;
  opfer: number; zielX: number; zielY: number; zuletztGesehen: number;
  denken: number; angriff: number; wachZeit: number; totZeit: number;
}

/** Was die Horde von einem Spieler wissen muss */
export interface Beute { id: number; x: number; y: number; z: number; tempo: number; lebt: boolean; spur: { x: number; y: number }[] }
export interface Treffer { opfer: number; schaden: number; von: number; stoss?: number; vonX?: number; vonY?: number }

export class Horde {
  readonly zombies: Zombie[] = [];
  private raster = new Map<number, Zombie[]>();
  private laermQuellen: { x: number; y: number; r: number }[] = [];
  /** Schreie (13.12.): bleiben 1,5 s stehen, weil Zombies nur alle paar Zehntelsekunden denken (Lärmquellen gelten nur einen Takt) */
  private schreie: { x: number; y: number; bis: number }[] = [];
  /** 20.12. (Robin: starke Zombies; bewaffnete Bots erschossen jeden Läufer einzeln): entdeckt ein Läufer jemanden, jagen alle
   *  Läufer im Umkreis RUDEL_WEITE dasselbe Opfer mit – sie kommen von dort, wo sie gerade sind, also aus mehreren Richtungen */
  private rudel: { x: number; y: number; opfer: number; ox: number; oy: number; bis: number }[] = [];
  /** 20.12.: jagende Zombies kreisen ein (Spuren seitlich versetzt) */
  static einkreisenAn = typeof process === 'undefined' || !process.env?.OHNE_EINKREISEN;
  /** 20.12.: Zähler Rastersuchen (für Proben) */
  rasterZahl = 0;
  /** 20.12.: Rastersuchen je Takt (je ~0,8 ms, höchstens 2,4 ms) */
  private rasterFrei = 2;
  static rudelAn = true;
  /** 20.12.: Haus-Zombies lauern (Hinterhalt) */
  static hinterhaltAn = true;
  /** wer schon geschrien hat (je Zombie einmal, bis er das Opfer verliert) */
  private geschrien = new Set<number>();
  /** 13.12.: Umweg über das Straßennetz zur Haustür, wenn weder Tür noch Zwischenpunkt zu sehen sind (mehrere Hausecken) */
  /** 20.12.: herbeigeholte Zombies mit Ziel (Nachthorde) laufen über das Straßennetz – geradeaus blieben 4 von 7 an Häusern hängen */
  private suchWege = new Map<number, { knoten: number[]; x: number; y: number }>();
  private pfade = new Map<number, { opfer: number; knoten: number[]; vx: number; vy: number; zeit: number; punkte?: [number, number][] }>();
  /** Routensuchen je Schritt begrenzen (A* über das Straßennetz) */
  private routenFrei = 0;
  /** Zeit des letzten Bisses je Opfer: höchstens alle BISS_LUECKE s ein Biss, egal wie viele drumherum stehen */
  private letzterBiss = new Map<number, number>();
  /** Nacht: 0 … 1, Zombies sehen weiter und rennen schneller */
  wut = 0;
  /** Horde-Uhr (s); öffentlich lesbar für Brandzeiten (19.12.) */
  zeit = 0;

  constructor(private welt: Grundrisse, private hoehe: (x: number, y: number) => number, private wege: Wegenetz,
    private zufall: () => number, anzahl: number, private gebiet: readonly [number, number, number, number], private innen: { x: number; y: number }[] = []) {
    for (let i = 0; i < anzahl; i++) this.zombies.push(this.neu(i + 1));
  }

  /** 19.12. Abend (Robin: stärkere Zombies einkalkulieren, Spieler haben alle Waffen): Härte 0…1 steigt mit der Runde (Raum setzt sie
   *  je Phase); Nachrücker sind dann öfter Läufer, Axt und Koloss, seltener Schlurfer. Gewichte je Art: Faktor 1 + HAERTE_PLUS × Härte */
  haerte = 0;
  artWaehlen() {
    let summe = 0;
    for (let i = 0; i < ZOMBIE_ARTEN.length; i++) summe += ZOMBIE_ARTEN[i].anteil * Math.max(0.05, 1 + (HAERTE_PLUS[i] ?? 0) * this.haerte);
    let w = this.zufall() * summe;
    for (let i = 0; i < ZOMBIE_ARTEN.length; i++) { w -= ZOMBIE_ARTEN[i].anteil * Math.max(0.05, 1 + (HAERTE_PLUS[i] ?? 0) * this.haerte); if (w < 0) return i; }
    return 0;
  }

  private neu(id: number, fern?: { x: number; y: number }[]): Zombie {
    const z = this.neuOrt(id, fern), art = this.artWaehlen();
    z.art = art; z.leben = ZOMBIE_ARTEN[art].leben;
    // 19.12. Abend: der Raum setzt den Nachrücker per Object.assign auf den alten – Platz/Leine/Boss-Zustände ausdrücklich leeren,
    // sonst hinge ein nachgerückter Schlurfer an der Leine des gefallenen Wächters/Riesen
    Object.assign(z, { heimX: undefined, heimY: undefined, heim: undefined, stampf: 0, stampfAb: 0, wurf: 0, wurfAb: 0, wurfZiel: undefined, sturm: 0, sturmAb: 0, getroffen: undefined, lauer: z.lauer ?? false, ausbruchBis: undefined });
    return z;
  }

  private neuOrt(id: number, fern?: { x: number; y: number }[]): Zombie {
    // auf einem zufälligen Wegknoten, nicht in der Nähe von Spielern
    let x = 0, y = 0;
    // jeder sechste wartet in einem Haus
    if (this.innen.length && this.zufall() < 0.17) {
      for (let v = 0; v < 10; v++) {
        const p = this.innen[Math.floor(this.zufall() * this.innen.length)];
        if (!fern || fern.every((q) => Math.hypot(q.x - p.x, q.y - p.y) > 50)) { x = p.x; y = p.y; break; }
      }
      if (x || y) return { id, x, y, z: this.hoehe(x, y), vx: 0, vy: 0, blick: this.zufall() * 6.28, zustand: Z.DOESEN, leben: 60, lauer: Horde.hinterhaltAn,
        opfer: -1, zielX: x, zielY: y, zuletztGesehen: -99, denken: this.zufall() * 0.5, angriff: 0, wachZeit: 0, totZeit: 0 };
    }
    for (let v = 0; v < 30; v++) {
      const k = Math.floor(this.zufall() * this.wege.anzahl);
      x = this.wege.x[k] + (this.zufall() - 0.5) * 3; y = this.wege.y[k] + (this.zufall() - 0.5) * 3;
      const [x0, y0, x1, y1] = this.gebiet;
      if (x < x0 || x > x1 || y < y0 || y > y1 || !this.wege.nachbarn[k].length) continue;
      if (!fern || fern.every((p) => Math.hypot(p.x - x, p.y - y) > 70)) break;
    }
    return { id, x, y, z: this.hoehe(x, y), vx: 0, vy: 0, blick: this.zufall() * 6.28, zustand: Z.DOESEN, leben: 60,
      opfer: -1, zielX: x, zielY: y, zuletztGesehen: -99, denken: this.zufall() * 0.5, angriff: 0, wachZeit: 0, totZeit: 0 };
  }

  /** Test/Aufnahme: n Zombies im Ring um einen Punkt aufstellen */
  /** n ruhende Zombies (weit weg) in den Ring rMin…rMax um (x, y) holen; mit ziel laufen sie suchend dorthin */
  /** Richtung (rad, 0 = Nord, im Uhrzeigersinn) des letzten herholen – für die Pulk-Warnung */
  letzteRichtung = 0;
  herholen(x: number, y: number, n: number, rMin = 8, rMax = 30, ziel?: { x: number; y: number }, pulk = false) {
    let k = 0, versuche = 0;
    // 20.12.: Pulk – alle aus einer Richtung (±0,35 rad) statt rundum verteilt
    const richtung = this.zufall() * Math.PI * 2;
    this.letzteRichtung = richtung;
    const anz = this.zombies.length, start = Math.floor(this.zufall() * anz);
    for (let q = 0; q < anz && versuche < 120; q++) {
      if (k >= n) break;
      const z = this.zombies[(start + q) % anz];
      if (z.zustand !== Z.DOESEN && z.zustand !== Z.TOT) continue;
      for (let v = 0; v < 6 && versuche < 120; v++, versuche++) {
        const w = pulk ? richtung + (this.zufall() - 0.5) * 0.7 : this.zufall() * Math.PI * 2, r = rMin + this.zufall() * (rMax - rMin);
        let px = x + Math.sin(w) * r, py = y + Math.cos(w) * r;
        if (ziel) {
          // mit Ziel: auf die nächste Straße setzen, von dort laufen sie suchend hin
          const kn = this.wege.naechster(px, py);
          if (kn < 0) continue;
          px = this.wege.x[kn]; py = this.wege.y[kn];
          const d = Math.hypot(px - x, py - y);
          if (d < rMin * 0.6 || d > rMax * 1.6) continue;
        } else if (this.welt.strahl(x, y, px, py, this.hoehe(x, y) + 1) < 1) continue;
        Object.assign(z, { x: px, y: py, z: this.hoehe(px, py), vx: 0, vy: 0, lauer: false, ausbruchBis: undefined, zustand: ziel ? Z.SUCHEN : Z.DOESEN, leben: artVon(z).leben, opfer: -1, zielX: ziel?.x ?? px, zielY: ziel?.y ?? py, blick: this.zufall() * 6.28, wachZeit: this.zeit });
        if (ziel) { const kz = this.wege.naechster(ziel.x, ziel.y), ks = this.wege.naechster(px, py), r = kz >= 0 && ks >= 0 ? this.wege.route(ks, kz) : null; if (r && r.length) this.suchWege.set(z.id, { knoten: r, x: ziel.x, y: ziel.y }); else this.suchWege.delete(z.id); }
        else this.suchWege.delete(z.id);
        k++; break;
      }
    }
    return k;
  }

  laerm(x: number, y: number, r: number) { this.laermQuellen.push({ x, y, r }); }

  /** Schaden an einem Zombie; true, wenn er umfällt */
  /** gestorbene Bläher, die der Raum noch platzen lassen muss (Schaden im Umkreis, Ereignis 'platzt') */
  platzer: { x: number; y: number; z: number; von: number }[] = [];
  /** 19.12. Abend: gefallene Kolosse (Raum lässt dort Beute fallen) */
  gefallen: { x: number; y: number; z: number; von: number; art: string }[] = [];
  /** 19.12. Abend: Stampfer des Riesen in diesem Takt (Raum: Ereignis 'stampf') */
  stampfer: { x: number; y: number; z: number; id: number }[] = [];
  /** 19.12. Abend: Brocken im Flug (Start, Ziel, Flugzeit, Zeit seit Wurf), dazu neu geworfene und eingeschlagene für die Ereignisse */
  brocken: { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; T: number; t: number; von: number }[] = [];
  geworfen: (typeof this.brocken)[number][] = [];
  einschlaege: { x: number; y: number; z: number }[] = [];
  /** geschätzte Geschwindigkeit der Spieler (für den Vorhalt beim Wurf) */
  private zuge = new Map<number, { x: number; y: number; vx: number; vy: number }>();

  verletzen(z: Zombie, schaden: number, vonX: number, vonY: number, von = -1): boolean {
    if (z.zustand === Z.TOT) return false;
    z.leben -= schaden; z.getroffen = this.zeit;
    // wer schlägt oder schießt, wird gejagt
    if (von >= 0 && z.lauer) { z.lauer = false; z.ausbruchBis = this.zeit + AUSBRUCH; }
    if (von >= 0) { z.opfer = von; z.zuletztGesehen = this.zeit; z.zielX = vonX; z.zielY = vonY; if (z.zustand !== Z.ANGRIFF) z.zustand = Z.JAGEN; z.denken = 0.15; }
    // Rückstoß
    const d = Math.hypot(z.x - vonX, z.y - vonY) || 1, fest = 1 - artVon(z).stossFest;
    z.vx += ((z.x - vonX) / d) * 3 * fest; z.vy += ((z.y - vonY) / d) * 3 * fest;
    if (z.leben <= 0) { z.zustand = Z.TOT; z.totZeit = this.zeit; if (z.art === BLAEHER) this.platzer.push({ x: z.x, y: z.y, z: z.z, von }); const an = ZOMBIE_ARTEN[z.art ?? 0].name; if (an === 'koloss' || an === 'polizist' || an === 'riese') this.gefallen.push({ x: z.x, y: z.y, z: z.z, von, art: an }); return true; }
    return false;
  }

  private sieht(z: Zombie, b: Beute) {
    const d = Math.hypot(b.x - z.x, b.y - z.y);
    if (d > SICHT * (1 + 0.4 * this.wut)) return false;
    // Blickfeld 220°, ganz nah spürt er immer
    if (d > 3) {
      let w = Math.atan2(b.x - z.x, b.y - z.y) - z.blick;
      w = Math.atan2(Math.sin(w), Math.cos(w));
      if (Math.abs(w) > 1.92) return false;
    }
    return this.welt.strahl(z.x, z.y, b.x, b.y, z.z + 1.5) >= 1;
  }

  schritt(dt: number, beute: Beute[]): Treffer[] {
    this.rasterFrei = 2;
    this.zeit += dt;
    this.routenFrei = 3;
    const treffer: Treffer[] = [];
    const lebende = beute.filter((b) => b.lebt);
    for (const b of lebende) {
      const v = this.zuge.get(b.id);
      if (!v) this.zuge.set(b.id, { x: b.x, y: b.y, vx: 0, vy: 0 });
      else { const k = Math.min(1, dt * 6); v.vx += ((b.x - v.x) / dt - v.vx) * k; v.vy += ((b.y - v.y) / dt - v.vy) * k; v.x = b.x; v.y = b.y; }
    }
    // Brocken im Flug: Einschlag → Schaden im Umkreis (nicht durch Wände), Ereignis für Bild und Klang
    for (const k of this.brocken) {
      k.t += dt; if (k.t < k.T) continue;
      this.einschlaege.push({ x: k.x1, y: k.y1, z: k.z1 });
      for (const q of lebende) {
        const qd = Math.hypot(q.x - k.x1, q.y - k.y1);
        if (qd >= WURF_R || Math.abs(q.z - k.z1) > 2.2 || this.welt.strahl(k.x1, k.y1, q.x, q.y, k.z1 + 0.5) < 1) continue;
        const f = 1 - qd / WURF_R;
        treffer.push({ opfer: q.id, schaden: Math.round(WURF_SCHADEN * (0.5 + 0.5 * f)), von: k.von, stoss: 0.6 + 1.2 * f, vonX: k.x1, vonY: k.y1 });
      }
    }
    if (this.brocken.length) this.brocken = this.brocken.filter((k) => k.t < k.T);
    // Raster für Abstand untereinander
    this.raster.clear();
    for (const z of this.zombies) {
      if (z.zustand === Z.TOT) continue;
      const k = rk(z.x, z.y);
      (this.raster.get(k) ?? (this.raster.set(k, []), this.raster.get(k)!)).push(z);
    }
    for (const z of this.zombies) {
      if (z.zustand === Z.TOT) {
        // Leichen verschwinden nach 20 s, ein neuer Zombie kommt woanders dazu
        if (this.zeit - z.totZeit > 20) Object.assign(z, this.neu(z.id, lebende));
        continue;
      }
      let naechste = Infinity;
      for (const b of lebende) naechste = Math.min(naechste, Math.hypot(b.x - z.x, b.y - z.y));
      // weit weg von allen: nur selten und grob rechnen
      const wach = naechste < 90 || z.zustand !== Z.DOESEN;
      if (!wach && (this.zeit * 30 + z.id) % 15 > 1) continue;
      const zdt = wach ? dt : dt * 15;

      z.denken -= zdt;
      if (z.denken <= 0) {
        z.denken = 0.25 + this.zufall() * 0.15;
        this.denken(z, lebende);
        if (z.heimX !== undefined) this.leine(z, lebende);
        if (z.zustand === Z.JAGEN || z.zustand === Z.SUCHEN) this.umwegPruefen(z); else z.umweg = undefined;
      }
      const A = artVon(z);
      // Ziel ansteuern
      let soll = 0;
      if (z.zustand === Z.JAGEN) soll = TEMPO.jagen * (1 + 0.22 * this.wut);
      else if (z.zustand === Z.SUCHEN) soll = TEMPO.suchen;
      else if (z.zustand === Z.DOESEN) soll = Math.hypot(z.zielX - z.x, z.zielY - z.y) > 1 ? TEMPO.schlurfen : 0;
      soll *= A.tempo;
      if (z.ausbruchBis !== undefined && this.zeit < z.ausbruchBis && z.zustand === Z.JAGEN) soll = Math.max(soll, TEMPO.jagen * AUSBRUCH_TEMPO);
      if (A.sprint && z.zustand === Z.JAGEN) { const dz = Math.hypot(z.zielX - z.x, z.zielY - z.y); if (dz < 15 && dz > 2.5) soll *= A.sprint; }
      if (z.umweg && (Math.hypot(z.umweg.x - z.x, z.umweg.y - z.y) < 0.6 || this.zeit > z.umweg.bis)) z.umweg = undefined;
      const d = Math.hypot(z.zielX - z.x, z.zielY - z.y);
      const dx = (z.umweg?.x ?? z.zielX) - z.x, dy = (z.umweg?.y ?? z.zielY) - z.y;
      // nicht in das Opfer hineinlaufen
      if (z.zustand === Z.ANGRIFF || (z.zustand === Z.JAGEN && d < 1.05 + A.radius - RADIUS)) soll = 0;
      if (d > 0.3 && soll > 0) {
        const w = Math.atan2(dx, dy);
        let dw = w - z.blick; dw = Math.atan2(Math.sin(dw), Math.cos(dw));
        z.blick += Math.max(-4 * zdt, Math.min(4 * zdt, dw));
      }
      // 19.12.: Flucht vor dem Feuer schlägt alles (auch Angriff): schnell wegdrehen, rennen
      const flieht = (z.fliehBis ?? 0) > this.zeit;
      if (flieht) {
        const fx = z.x - z.fliehX!, fy = z.y - z.fliehY!, w = Math.atan2(fx, fy || 1e-6);
        let dw = w - z.blick; dw = Math.atan2(Math.sin(dw), Math.cos(dw));
        z.blick += Math.max(-9 * zdt, Math.min(9 * zdt, dw));
        soll = TEMPO.jagen * A.tempo * 1.15;
      }
      // 19.12. Abend: Koloss-Ansturm (Robin: stärkere Zombies einkalkulieren) – lauert 0,75 s (brüllt, duckt sich, dreht nur langsam
      // nach = Zeit zum Ausweichen), rennt dann 1,3 s geradeaus mit 7,5 m/s. Treffer: 35 + 2,8 m Stoß; Wand: 1 s benommen.
      // Nur mit freier Sicht auf das Opfer in 5–13 m, danach 7 s Pause.
      if ((A.name === 'koloss' || A.name === 'riese') && !flieht && !z.stampf && !z.heim) {
        const b = z.opfer >= 0 ? lebende.find((q) => q.id === z.opfer) : undefined;
        if (!z.sturm && b && z.zustand === Z.JAGEN && this.zeit >= (z.sturmAb ?? 0)) {
          const bd = Math.hypot(b.x - z.x, b.y - z.y);
          if (bd > 5 && bd < 13 && Math.abs(b.z - z.z) < 1 && this.welt.strahl(z.x, z.y, b.x, b.y, z.z + 1) >= 1) { z.sturm = 1; z.sturmT = STURM_LAUERN; }
        }
        if (z.sturm === 1) {
          soll = 0;
          if (b) { let dw = Math.atan2(b.x - z.x, b.y - z.y) - z.blick; dw = Math.atan2(Math.sin(dw), Math.cos(dw)); z.blick += Math.max(-2.5 * zdt, Math.min(2.5 * zdt, dw)); }
          z.sturmT! -= zdt;
          // Laufzeit nach Abstand: 2,5 m über das Ziel hinaus (v1 mit fest 1,3 s blieb bei 12 m Abstand 4 m davor stehen)
          // Riese (Messung mess_riese): wer rückwärts weggeht, war beim Aufprall schon 3 m weiter – er rennt 7 m über das Ziel hinaus;
          // ausweichen geht nur zur Seite (der Warnstreifen zeigt die Richtung)
          if (z.sturmT! <= 0) { const bd = b ? Math.hypot(b.x - z.x, b.y - z.y) : 8, ri = A.name === 'riese'; z.sturm = 2; z.sturmT = Math.max(0.8, Math.min(ri ? 2.9 : 2.2, (bd + (ri ? 7 : 2.5)) / STURM_TEMPO + 0.25)); z.sturmW = z.blick; z.sturmTraf = []; }
        } else if (z.sturm === 2) {
          z.blick = z.sturmW!; soll = STURM_TEMPO;
          z.sturmT! -= zdt;
          if (z.sturmT! <= 0) { z.sturm = 0; z.sturmAb = this.zeit + 7; }
        } else if (z.sturm === 3) {
          soll = 0; z.sturmT! -= zdt;
          if (z.sturmT! <= 0) { z.sturm = 0; z.sturmAb = this.zeit + 7; }
        }
      }
      // 19.12. Abend: Riese stampft – Opfer näher als STAMPF_R - 1: 1,1 s Ankündigung (hebt das Bein, Ring am Boden), dann
      // Schockwelle: Schaden und Stoß nach außen für alle im Umkreis (nicht durch Wände). Unter halbem Leben wütend.
      if (A.name === 'riese' && !flieht) {
        const wut = z.leben < A.leben * 0.5;
        const b = z.opfer >= 0 ? lebende.find((q) => q.id === z.opfer) : undefined;
        if (!z.stampf && !z.sturm && b && this.zeit >= (z.stampfAb ?? 0) && Math.hypot(b.x - z.x, b.y - z.y) < STAMPF_R - 1 && Math.abs(b.z - z.z) < 1.5) z.stampf = STAMPF_LAUERN;
        if (z.stampf) {
          soll = 0; z.stampf -= zdt;
          if (z.stampf <= 0) {
            z.stampf = 0; z.stampfAb = this.zeit + (wut ? STAMPF_PAUSE_WUT : STAMPF_PAUSE); z.angriff = Math.max(z.angriff, 0.7);
            this.stampfer.push({ x: z.x, y: z.y, z: z.z, id: z.id });
            for (const q of lebende) {
              const qd = Math.hypot(q.x - z.x, q.y - z.y);
              if (qd >= STAMPF_R || Math.abs(q.z - z.z) > 2 || this.welt.strahl(z.x, z.y, q.x, q.y, z.z + 0.6) < 1) continue;
              const k = 1 - qd / STAMPF_R;
              treffer.push({ opfer: q.id, schaden: Math.round(STAMPF_SCHADEN * (0.4 + 0.6 * k)), von: z.id, stoss: 1 + 2.4 * k, vonX: z.x, vonY: z.y });
            }
          }
        }
        // Brockenwurf: Opfer in 9–30 m mit freier Sicht, nicht beim Stampfen/Ansturm/Heimweg
        // Auf dem Heimweg (Leine) wirft er nach dem nächsten Spieler in Reichweite – wer ihn aus der Ferne über die Leine lockt,
        // bekommt Brocken (Messung: sonst schoss man ihn gefahrlos ab, während er heimging)
        let wb = b;
        if (z.heim) { wb = undefined; let wd = WURF_MAX; for (const q of lebende) { const qd = Math.hypot(q.x - z.x, q.y - z.y); if (qd < wd && qd > WURF_MIN && this.welt.strahl(z.x, z.y, q.x, q.y, z.z + 2.4) >= 1) { wd = qd; wb = q; } } }
        if (!z.wurf && !z.stampf && !z.sturm && wb && this.zeit >= (z.wurfAb ?? 4)) {
          const bd = Math.hypot(wb.x - z.x, wb.y - z.y);
          if (bd > WURF_MIN && bd < WURF_MAX && Math.abs(wb.z - z.z) < 4 && this.welt.strahl(z.x, z.y, wb.x, wb.y, z.z + 2.4) >= 1) { z.wurf = WURF_AUSHOLEN; z.wurfZiel = wb.id; }
        }
        if (z.wurf) {
          const b = lebende.find((q) => q.id === z.wurfZiel);
          soll = 0; z.wurf -= zdt;
          if (b) { let dw = Math.atan2(b.x - z.x, b.y - z.y) - z.blick; dw = Math.atan2(Math.sin(dw), Math.cos(dw)); z.blick += Math.max(-3 * zdt, Math.min(3 * zdt, dw)); }
          if (z.wurf <= 0) {
            z.wurf = 0; z.wurfAb = this.zeit + (wut ? WURF_PAUSE_WUT : WURF_PAUSE);
            if (b) {
              const v = this.zuge.get(b.id), d0 = Math.hypot(b.x - z.x, b.y - z.y), T = wurfFlug(d0);
              let x1 = b.x + (v?.vx ?? 0) * T * 0.6, y1 = b.y + (v?.vy ?? 0) * T * 0.6;
              // Ziel hinter einer Wand (Vorhalt um die Ecke): auf die Wand kürzen
              const fr = this.welt.strahl(b.x, b.y, x1, y1, b.z + 0.5); x1 = b.x + (x1 - b.x) * fr; y1 = b.y + (y1 - b.y) * fr;
              const k = { x0: z.x + Math.sin(z.blick) * 0.6, y0: z.y + Math.cos(z.blick) * 0.6, z0: z.z + 3.2, x1, y1, z1: this.hoehe(x1, y1), T: wurfFlug(Math.hypot(x1 - z.x, y1 - z.y)), t: 0, von: z.id };
              this.brocken.push(k); this.geworfen.push(k);
            }
          }
        }
        if (wut && !z.stampf && !z.wurf && z.sturm !== 2) soll *= 1.3;
        // erholt sich auf seinem Platz, wenn 6 s niemand getroffen hat und keiner in 30 m ist (40 Leben/s)
        if (!z.heim && this.zeit - (z.getroffen ?? -99) > 6 && !lebende.some((q) => Math.hypot(q.x - z.x, q.y - z.y) < 30)) z.leben = Math.min(A.leben, z.leben + 40 * zdt);
      }
      const geht = d > 0.3 || flieht || z.sturm === 2;
      const tvx = geht ? Math.sin(z.blick) * soll : 0, tvy = geht ? Math.cos(z.blick) * soll : 0;
      const zug = z.sturm === 2 || (z.ausbruchBis !== undefined && this.zeit < z.ausbruchBis) ? 14 : 6; // Ansturm und Hinterhalt-Ausbruch ziehen schneller an
      z.vx += (tvx - z.vx) * Math.min(1, zdt * zug); z.vy += (tvy - z.vy) * Math.min(1, zdt * zug);
      // Abstand zu Nachbarn
      for (const n of this.nachbarn(z)) {
        const ax = z.x - n.x, ay = z.y - n.y, a = Math.hypot(ax, ay);
        const ab = 0.75 + A.radius + artVon(n).radius - 2 * RADIUS;
        if (a > 0 && a < ab) { z.vx += (ax / a) * (ab - a) * 8 * zdt * 10; z.vy += (ay / a) * (ab - a) * 8 * zdt * 10; }
      }
      const vorX = z.x, vorY = z.y;
      // 20.12.: Hinterhalt-Ausbruch – springt über Möbel bis 1,25 m (Theke, Tisch); vorher saß er hinter der Theke fest
      // (`notizen/lauerbild.cjs`: Ausbruch auf 3,2 m, in 4 s keinen Zentimeter näher). Wände halten weiter.
      const hecht = z.ausbruchBis !== undefined && this.zeit < z.ausbruchBis + 1.5 ? HECHT_HOCH : 0;
      this.welt.schieben(z, z.vx * zdt, z.vy * zdt, A.radius, z.z, -1, hecht);
      if (z.sturm === 2) {
        // Wand: kaum vorangekommen, obwohl schon schnell → benommen
        const soll2 = Math.hypot(z.vx, z.vy) * zdt;
        if (soll2 > 0.08 && Math.hypot(z.x - vorX, z.y - vorY) < soll2 * 0.3) { z.sturm = 3; z.sturmT = 1; z.vx = z.vy = 0; }
        for (const b of lebende) {
          if (z.sturm !== 2 || z.sturmTraf!.includes(b.id) || Math.hypot(b.x - z.x, b.y - z.y) > A.radius + 0.75 || Math.abs(b.z - z.z) > 1.5) continue;
          z.sturmTraf!.push(b.id);
          treffer.push({ opfer: b.id, schaden: STURM_SCHADEN, von: z.id, stoss: 2.8, vonX: z.x - Math.sin(z.sturmW!), vonY: z.y - Math.cos(z.sturmW!) });
          z.sturm = 0; z.sturmAb = this.zeit + 7; z.angriff = A.pause;
        }
      }
      // Lebende Zombies hart auseinander (beim Angriff steht die Geschwindigkeit auf null, dann reichte das Abstoßen oben nicht)
      for (const n of this.nachbarn(z)) {
        if (n.zustand === Z.TOT) continue;
        const ax = z.x - n.x, ay = z.y - n.y, a = Math.hypot(ax, ay);
        const ab = ABSTAND + A.radius + artVon(n).radius - 2 * RADIUS;
        if (a > 0.01 && a < ab && Math.abs(n.z - z.z) < 1.5) this.welt.schieben(z, (ax / a) * (ab - a) * 0.5, (ay / a) * (ab - a) * 0.5, A.radius, z.z);
      }
      // nicht in Spieler hineinstehen
      for (const b of lebende) {
        const ax = z.x - b.x, ay = z.y - b.y, a = Math.hypot(ax, ay);
        const kp = KOERPER + A.radius - RADIUS;
        if (a > 0.01 && a < kp && Math.abs(b.z - z.z) < 1.5) this.welt.schieben(z, (ax / a) * (kp - a), (ay / a) * (kp - a), A.radius, z.z);
      }
      z.z = this.hoehe(z.x, z.y);
      // 20.12.: beim Ausbruch über Möbel sichtbar hochspringen (nur fürs Bild: Zeile meldet z + hub)
      if (hecht || z.hub) { const ziel = hecht ? Math.max(0, this.welt.moebelOben(z.x, z.y, A.radius + 0.15, z.z, HECHT_HOCH) - z.z) : 0; z.hub = (z.hub ?? 0) + (ziel - (z.hub ?? 0)) * Math.min(1, zdt * 14); if (z.hub < 0.02 && !ziel) z.hub = 0; }

      // Angriff
      if (z.opfer >= 0) {
        const b = lebende.find((x) => x.id === z.opfer);
        // 13.12.: nicht durch Wände beißen (Probe umweg.ts: Zombie draußen neben der Tür traf das Opfer 1,5 m drinnen durch die Hauswand)
        if (b && !z.stampf && Math.hypot(b.x - z.x, b.y - z.y) < A.weite && Math.abs(b.z - z.z) < 1.5 && this.welt.strahl(z.x, z.y, b.x, b.y, z.z + BISS_HOEHE) >= 1) {
          if (z.zustand !== Z.ANGRIFF) z.angriff = Math.max(z.angriff, A.ausholen);
          z.zustand = Z.ANGRIFF;
          z.blick = Math.atan2(b.x - z.x, b.y - z.y);
          z.angriff -= zdt;
          if (z.angriff <= 0) {
            if (this.zeit - (this.letzterBiss.get(b.id) ?? -99) < BISS_LUECKE) z.angriff = 0.15 + this.zufall() * 0.25; // ein anderer hat gerade gebissen: kurz warten
            else { z.angriff = A.pause; this.letzterBiss.set(b.id, this.zeit); treffer.push({ opfer: b.id, schaden: A.schaden, von: z.id, stoss: A.stoss, vonX: z.x, vonY: z.y }); }
          }
        } else if (z.zustand === Z.ANGRIFF) { z.zustand = Z.JAGEN; z.angriff = 0.35; }
      }
    }
    this.laermQuellen.length = 0;
    if (this.schreie.length && this.schreie[0].bis <= this.zeit) this.schreie = this.schreie.filter((s) => s.bis > this.zeit);
    if (this.rudel.length && this.rudel[0].bis <= this.zeit) this.rudel = this.rudel.filter((s) => s.bis > this.zeit);
    return treffer;
  }

  /** Opfer im Haus, keine Spur zu sehen (13.12.): offene Tür in der Nähe des Opfers suchen, deren Außenseite der Zombie sieht
   *  und von deren Innenseite das Opfer zu sehen ist – erst vor die Tür, dann hindurch. Liegt die Tür um eine Ecke, erst zu einem
   *  Zwischenpunkt (4 oder 8 m), von dem aus sie zu sehen ist. Keine echte Wegsuche um mehrere Ecken. */
  private tuerWeg(z: Zombie, b: Beute) {
    let ziel: [number, number] | null = null, beste = Infinity;
    const h = z.z + 1.2;
    for (const t of this.welt.tuerenIm(b.x - 20, b.y - 20, b.x + 20, b.y + 20)) {
      const s = (z.x - t.x) * t.nx + (z.y - t.y) * t.ny >= 0 ? 0.7 : -0.7;
      const vx = t.x + t.nx * s, vy = t.y + t.ny * s, hx = t.x - t.nx * s, hy = t.y - t.ny * s;
      const nah = Math.hypot(vx - z.x, vy - z.y) < 0.8, weg = Math.hypot(vx - z.x, vy - z.y) + Math.hypot(b.x - hx, b.y - hy);
      if (weg >= beste || weg > 40) continue;
      if (this.welt.strahl(hx, hy, b.x, b.y, h) < 1 || this.welt.strahl(vx, vy, hx, hy, h) < 1) continue;
      if (!nah && this.welt.strahl(z.x, z.y, vx, vy, h) < 1) {
        // 13.12.: Tür um die Ecke – Zwischenpunkt im Kreis um den Zombie, von dem aus die Tür zu sehen ist (eine Hausecke weit)
        let um: [number, number] | null = null, ub = Infinity;
        for (const r of [4, 8]) for (let k = 0; k < 12; k++) {
          const w = (k / 12) * Math.PI * 2, px = z.x + Math.sin(w) * r, py = z.y + Math.cos(w) * r;
          const d = r + Math.hypot(vx - px, vy - py) + Math.hypot(b.x - hx, b.y - hy);
          if (d >= ub || d >= beste || d > 40) continue;
          if (this.welt.strahl(z.x, z.y, px, py, h) < 1 || this.welt.strahl(px, py, vx, vy, h) < 1) continue;
          um = [px, py]; ub = d;
        }
        if (um) { ziel = um; beste = ub; }
        continue;
      }
      ziel = nah ? [hx, hy] : [vx, vy]; beste = weg;
    }
    if (ziel) { z.zielX = ziel[0]; z.zielY = ziel[1]; } else this.strassenWeg(z, b);
  }

  /** Weg über das Straßennetz bis vor die Tür, hinter der das Opfer steht; läuft den am weitesten sichtbaren Knoten an */
  private strassenWeg(z: Zombie, b: Beute) {
    const h = z.z + 1.2, W = this.wege;
    let p = this.pfade.get(z.id);
    if (!p || p.opfer !== b.id || this.zeit - p.zeit > 6) {
      if (this.routenFrei <= 0) return;
      this.routenFrei--;
      let tuer: [number, number] | null = null, td = Infinity;
      const kandidaten: { d: number; v: [number, number] }[] = [];
      for (const t of this.welt.tuerenIm(b.x - 20, b.y - 20, b.x + 20, b.y + 20)) {
        const s = (b.x - t.x) * t.nx + (b.y - t.y) * t.ny >= 0 ? 0.7 : -0.7; // Seite des Opfers
        const hx = t.x + t.nx * s, hy = t.y + t.ny * s, vx = t.x - t.nx * s * 1.5, vy = t.y - t.ny * s * 1.5;
        if (this.welt.strahl(hx, hy, b.x, b.y, h) < 1) continue;
        // Türen, deren Vorplatz man vom nächsten Straßenknoten aus sieht, deutlich bevorzugen (sonst liegt die Tür oft in einem Hof)
        const nk = W.naechster(vx, vy), sichtbar = nk >= 0 && this.welt.strahl(W.x[nk], W.y[nk], vx, vy, h) >= 1;
        const d = Math.hypot(b.x - hx, b.y - hy) + 0.3 * Math.hypot(vx - z.x, vy - z.y) + (sichtbar ? 0 : 25);
        kandidaten.push({ d, v: [vx, vy] });
        if (d < td) { td = d; tuer = [vx, vy]; }
      }
      // die besten drei Türen der Reihe nach: die erste, zu der ein Rasterweg führt (Hoftüren hinter langen Blöcken fallen so raus)
      kandidaten.sort((p1, p2) => p1.d - p2.d);
      let punkte: [number, number][] | null = null;
      for (const c of kandidaten.slice(0, 3)) {
        if (Math.hypot(c.v[0] - z.x, c.v[1] - z.y) >= 45) continue;
        punkte = this.rasterWeg(z.x, z.y, c.v[0], c.v[1]);
        if (punkte) { tuer = c.v; break; }
      }
      // 13.12.: erst örtlich auf einem Raster um Zombie und Tür suchen (Türen in Höfen liegen oft 20 m vom nächsten
      // Straßenknoten, die Straßenroute endete dann vor einer Wand); nur wenn das nichts findet, über das Straßennetz
      const knoten = tuer && !punkte ? W.route(W.naechster(z.x, z.y), W.naechster(tuer[0], tuer[1])) : [];
      if (!tuer || !knoten) { this.pfade.delete(z.id); return; }
      // Neuberechnung scheitert (Zombie steht ungünstig im Raster): gefundenen Rasterweg zur selben Tür behalten
      if (!punkte && p?.punkte && p.opfer === b.id && Math.hypot(p.vx - tuer![0], p.vy - tuer![1]) < 0.5) { p.zeit = this.zeit; }
      else p = { opfer: b.id, knoten, vx: tuer![0], vy: tuer![1], zeit: this.zeit, punkte: punkte ?? undefined };
      this.pfade.set(z.id, p);
    }
    if (this.welt.strahl(z.x, z.y, p.vx, p.vy, h) >= 1) { z.zielX = p.vx; z.zielY = p.vy; return; }
    if (p.punkte) {
      // Rasterweg: den am weitesten vorn liegenden sichtbaren Punkt anlaufen (höchstens 14 voraus), erreichte vorn abwerfen
      const q = p.punkte;
      let i = Math.min(q.length - 1, 14);
      for (; i > 0; i--) if (this.welt.strahl(z.x, z.y, q[i][0], q[i][1], h) >= 1) break;
      if (i > 0) q.splice(0, i);
      while (q.length > 1 && Math.hypot(q[0][0] - z.x, q[0][1] - z.y) < 1.0) q.shift();
      z.zielX = q[0][0]; z.zielY = q[0][1];
      return;
    }
    // abkürzen: den am weitesten vorn liegenden sichtbaren Knoten (höchstens 12 voraus)
    let i = Math.min(p.knoten.length - 1, 12);
    for (; i > 0; i--) { const k = p.knoten[i]; if (this.welt.strahl(z.x, z.y, W.x[k], W.y[k], h) >= 1) break; }
    if (i > 0) p.knoten = p.knoten.slice(i);
    const k = p.knoten[0];
    if (Math.hypot(W.x[k] - z.x, W.y[k] - z.y) < 1.2) {
      if (p.knoten.length > 1) p.knoten = p.knoten.slice(1);
      else {
        // letzter Knoten erreicht: Richtung Tür – sieht er sie nicht (Tür im Hof, um die Hausecke), erst zu einem Punkt mit
        // Türsicht (13.12.: vorher lief er hier geradeaus gegen die Wand, 26 von 40 blieben so hängen)
        const um = this.sichtPunkt(z, p.vx, p.vy);
        z.zielX = um ? um[0] : p.vx; z.zielY = um ? um[1] : p.vy; return;
      }
    }
    const zk = p.knoten[0];
    if (this.welt.strahl(z.x, z.y, W.x[zk], W.y[zk], h) >= 1) { z.zielX = W.x[zk]; z.zielY = W.y[zk]; return; }
    // Knoten hinter einer Wand (der nächste Knoten liegt oft auf der anderen Seite eines Hauses): Zwischenpunkt mit Sicht auf ihn
    const um = this.sichtPunkt(z, W.x[zk], W.y[zk]);
    z.zielX = um ? um[0] : W.x[zk]; z.zielY = um ? um[1] : W.y[zk];
  }

  /** A* auf einem 0,5-m-Raster (belegt: Wand näher als Zombieradius + 6 cm) im Rechteck um Start und Ziel plus Rand; Weg als Punktliste
   *  (Zellmitten, Ziel zuletzt) oder null; erst mit 12 m Rand, dann 24, dann 42 m. 0,5-m-Zellen, höchstens 264×264. */
  private rasterWeg(sx: number, sy: number, tx: number, ty: number): [number, number][] | null {
    return this.rasterWegRand(sx, sy, tx, ty, 12) ?? this.rasterWegRand(sx, sy, tx, ty, 24) ?? this.rasterWegRand(sx, sy, tx, ty, 42); // 13.12.: eine Grobstufe (1 m, 80 m Rand) fand 140-m-Umwege, half aber nicht – nach 25 s ohne Sicht vergisst er das Opfer
  }

  private rasterWegRand(sx: number, sy: number, tx: number, ty: number, R: number, G = 0.5): [number, number][] | null {
    const x0 = Math.min(sx, tx) - R, y0 = Math.min(sy, ty) - R;
    const w = Math.ceil((Math.max(sx, tx) + R - x0) / G), hh = Math.ceil((Math.max(sy, ty) + R - y0) / G);
    if (w > 264 || hh > 264) return null;
    // Radius mindestens halbe Zelldiagonale, sonst schlüpft eine dünne Wand zwischen den Zellmitten durch
    const bel = this.welt.belegung(x0, y0, G, w, hh, Math.max(RADIUS + 0.06, G * 0.72));
    const zelle = (x: number, y: number) => Math.min(hh - 1, Math.max(0, Math.floor((y - y0) / G))) * w + Math.min(w - 1, Math.max(0, Math.floor((x - x0) / G)));
    const s = zelle(sx, sy), ziel = zelle(tx, ty);
    bel[s] = 0; bel[ziel] = 0;
    const n = w * hh, g = new Float32Array(n).fill(Infinity), von = new Int32Array(n).fill(-1), zu = new Uint8Array(n);
    const hz = (c: number) => Math.hypot((c % w) - (ziel % w), Math.floor(c / w) - Math.floor(ziel / w));
    // Binärheap nach f = g + h
    const heap: number[] = [], f = new Float32Array(n);
    const rein = (c: number) => {
      f[c] = g[c] + hz(c); heap.push(c);
      for (let i = heap.length - 1; i > 0;) { const pi = (i - 1) >> 1; if (f[heap[pi]] <= f[heap[i]]) break; [heap[pi], heap[i]] = [heap[i], heap[pi]]; i = pi; }
    };
    const raus = () => {
      const top = heap[0], last = heap.pop()!;
      if (heap.length) {
        heap[0] = last;
        for (let i = 0; ;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && f[heap[l]] < f[heap[m]]) m = l; if (r < heap.length && f[heap[r]] < f[heap[m]]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; }
      }
      return top;
    };
    g[s] = 0; rein(s);
    while (heap.length) {
      const c = raus();
      if (c === ziel) break;
      if (zu[c]) continue;
      zu[c] = 1;
      const ci = c % w, cj = Math.floor(c / w);
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const ni = ci + di, nj = cj + dj;
        if (ni < 0 || nj < 0 || ni >= w || nj >= hh) continue;
        const nc = nj * w + ni;
        if (bel[nc] || zu[nc]) continue;
        if (di && dj && bel[cj * w + ni] && bel[nj * w + ci]) continue; // nicht zwischen zwei belegten Ecken durch (Belegung enthält schon den Radius)
        const ng = g[c] + (di && dj ? 1.414 : 1);
        if (ng < g[nc]) { g[nc] = ng; von[nc] = c; rein(nc); }
      }
    }
    if (von[ziel] < 0 && ziel !== s) return null;
    const weg: [number, number][] = [[tx, ty]];
    for (let c = von[ziel]; c >= 0 && c !== s; c = von[c]) weg.unshift([x0 + ((c % w) + 0.5) * G, y0 + (Math.floor(c / w) + 0.5) * G]);
    return weg;
  }

  /** Punkt im Umkreis (3/6/10 m), den der Zombie sieht und von dem aus das Ziel zu sehen ist – kürzester Umweg zuerst */
  private sichtPunkt(z: Zombie, tx: number, ty: number): [number, number] | null {
    const h = z.z + 1.2;
    let beste: [number, number] | null = null, bd = Infinity;
    for (const r of [3, 6, 10]) {
      for (let k = 0; k < 16; k++) {
        const w = (k / 16) * Math.PI * 2, px = z.x + Math.sin(w) * r, py = z.y + Math.cos(w) * r;
        const d = r + Math.hypot(tx - px, ty - py);
        if (d >= bd) continue;
        if (this.welt.strahl(z.x, z.y, px, py, h) < 1 || this.welt.strahl(px, py, tx, ty, h) < 1) continue;
        beste = [px, py]; bd = d;
      }
      if (beste) break;
    }
    return beste;
  }

  private denken(z: Zombie, beute: Beute[]) {
    // 1. Sieht er jemanden?
    let bester: Beute | null = null, bd = Infinity;
    for (const b of beute) {
      const d = Math.hypot(b.x - z.x, b.y - z.y);
      // Rennen und Springen hört man
      const hoert = d < (b.tempo > 5 ? 16 : b.tempo > 0.5 ? 6 : 2.5);
      if (z.lauer && d > LAUER_NAH) continue; // Hinterhalt: wartet, bis die Beute nah genug ist
      if (d < bd && (hoert || this.sieht(z, b))) { bd = d; bester = b; }
    }
    if (bester) {
      if (z.lauer) { z.lauer = false; z.ausbruchBis = this.zeit + AUSBRUCH; }
      if (z.art === SCHREIER && !this.geschrien.has(z.id)) { this.geschrien.add(z.id); this.schreie.push({ x: z.x, y: z.y, bis: this.zeit + 1.5 }); }
      if (z.art === LAEUFER && z.opfer !== bester.id && Horde.rudelAn) this.rudel.push({ x: z.x, y: z.y, opfer: bester.id, ox: bester.x, oy: bester.y, bis: this.zeit + 1 });
      z.opfer = bester.id; z.zuletztGesehen = this.zeit; z.zielX = bester.x; z.zielY = bester.y; this.suchWege.delete(z.id);
      // 13.12.: nur gehört, Wand dazwischen (Trennwand, Hauswand) – nicht stur gegen die Wand laufen, sondern zum jüngsten Spurpunkt,
      // den er sehen kann (meist die Türlücke, durch die das Opfer gegangen ist); vorher klebten Zombies an Trennwänden
      // 20.12.: steht nur ein Möbel dazwischen (Regal, Schrank), direkt aufs Opfer zu – der Umweg (umwegPruefen) führt drumherum
      if (bd > 1.2 && this.welt.strahl(z.x, z.y, bester.x, bester.y, z.z + 1.2) < 1 && !this.nurMoebel(z, bester.x, bester.y)) {
        let spur = false;
        for (let i = bester.spur.length - 1, n = 0; i >= 0 && n < 16; i--, n++) {
          const p = bester.spur[i];
          if (Math.hypot(p.x - z.x, p.y - z.y) > 0.6 && this.welt.strahl(z.x, z.y, p.x, p.y, z.z + 1.2) >= 1) { z.zielX = p.x; z.zielY = p.y; spur = true; break; }
        }
        if (!spur) this.tuerWeg(z, bester);
      }
      // 20.12. (Probe flanke.ts: ein Pulk aus einer Richtung kam in einer Reihe an, Ankunftswinkel 35° gestreut, 0 % von der Seite):
      // einkreisen – je nach Spur (aus der id) zielt er auf einen Punkt seitlich versetzt; weil der Punkt mit dem Abstand schrumpft,
      // läuft er eine Spirale und kommt von der Seite/schräg hinten an. Nur bei freiem Weg, nicht der Riese/Wächter (heimX)
      if (Horde.einkreisenAn && z.zielX === bester.x && z.zielY === bester.y && bd > 3 && bd < 30 && z.art !== RIESE && z.heimX === undefined) {
        const spur = ((z.id * 7) % 5) - 2;
        if (spur) {
          const w = Math.atan2(z.x - bester.x, z.y - bester.y) + spur * EINKREIS_WINKEL, r = bd * 0.6, knie = z.z + 0.45;
          const fx = bester.x + Math.sin(w) * r, fy = bester.y + Math.cos(w) * r;
          if (this.welt.strahl(z.x, z.y, fx, fy, knie) >= 1 && this.welt.strahl(fx, fy, bester.x, bester.y, knie) >= 1) { z.zielX = fx; z.zielY = fy; }
        }
      }
      if (z.zustand !== Z.ANGRIFF) z.zustand = Z.JAGEN;
      return;
    }
    // 2. Opfer aus den Augen: der Spur folgen, solange sie frisch ist
    if (z.opfer >= 0) {
      const b = beute.find((x) => x.id === z.opfer);
      // auf einem Straßen-Umweg (mehrere Ecken) länger dranbleiben, sonst vergisst er das Opfer kurz vor der Tür
      if (b && this.zeit - z.zuletztGesehen < (this.pfade.has(z.id) ? 25 : 12)) {
        let spur = false;
        for (let i = b.spur.length - 1, n = 0; i >= 0 && n < 12; i -= 2, n++) {
          const p = b.spur[i];
          if (this.welt.strahl(z.x, z.y, p.x, p.y, z.z + 1.2) >= 1) { z.zielX = p.x; z.zielY = p.y; spur = true; break; }
        }
        // 13.12.: keine Spur zu sehen (Opfer steht im Haus) – weiter Richtung Tür, statt am Umweg-Punkt stehen zu bleiben
        // 20.12.: nur Möbel dazwischen (Opfer hinter dem Regal): dorthin, nicht zur Tür
        if (!spur && this.welt.strahl(z.x, z.y, b.x, b.y, z.z + 1.2) < 1) { if (this.nurMoebel(z, b.x, b.y)) { z.zielX = b.x; z.zielY = b.y; } else this.tuerWeg(z, b); }
        z.zustand = Z.SUCHEN;
        return;
      }
      z.opfer = -1; this.geschrien.delete(z.id); this.pfade.delete(z.id);
    }
    // 2a. 20.12.: Rudelruf eines Läufers – andere Läufer jagen mit (kennen die Lage des Opfers, folgen dann seiner Spur)
    if (z.art === LAEUFER) for (const r of this.rudel) {
      if (r.bis > this.zeit && Math.hypot(r.x - z.x, r.y - z.y) < RUDEL_WEITE) { z.opfer = r.opfer; z.zuletztGesehen = this.zeit; z.zielX = r.ox; z.zielY = r.oy; z.zustand = Z.JAGEN; z.wachZeit = this.zeit; z.lauer = false; return; }
    }
    // 2b. Schrei eines Schreiers in der Nähe: hinlaufen, wo er stand (etwas gestreut)
    for (const s of this.schreie) {
      if (s.bis > this.zeit && Math.hypot(s.x - z.x, s.y - z.y) < SCHREI_WEITE) { z.zielX = s.x + (this.zufall() - 0.5) * 5; z.zielY = s.y + (this.zufall() - 0.5) * 5; z.zustand = Z.SUCHEN; z.wachZeit = this.zeit; z.lauer = false; return; }
    }
    // 3. Lärm
    for (const l of this.laermQuellen) {
      if (Math.hypot(l.x - z.x, l.y - z.y) < l.r) { z.zielX = l.x + (this.zufall() - 0.5) * 6; z.zielY = l.y + (this.zufall() - 0.5) * 6; z.zustand = Z.SUCHEN; z.wachZeit = this.zeit; z.lauer = false; return; }
    }
    // 3b. 20.12.: Straßenroute zum Herholziel (Nachthorde): den am weitesten vorn sichtbaren Knoten (höchstens 12 voraus), am Ende das Ziel
    const sw = z.zustand === Z.SUCHEN ? this.suchWege.get(z.id) : undefined;
    if (sw) {
      const W = this.wege, h = z.z + 1.2;
      if (this.welt.strahl(z.x, z.y, sw.x, sw.y, h) >= 1 || !sw.knoten.length) { z.zielX = sw.x; z.zielY = sw.y; this.suchWege.delete(z.id); z.wachZeit = this.zeit; return; }
      let i = Math.min(sw.knoten.length - 1, 12);
      for (; i > 0; i--) { const k = sw.knoten[i]; if (this.welt.strahl(z.x, z.y, W.x[k], W.y[k], h) >= 1) break; }
      if (i > 0) sw.knoten.splice(0, i);
      if (Math.hypot(W.x[sw.knoten[0]] - z.x, W.y[sw.knoten[0]] - z.y) < 1.2) sw.knoten.shift();
      const k = sw.knoten[0] ?? -1;
      if (k >= 0) { z.zielX = W.x[k]; z.zielY = W.y[k]; } else { z.zielX = sw.x; z.zielY = sw.y; }
      z.wachZeit = this.zeit; return;
    }
    if (z.zustand === Z.SUCHEN && (this.zeit - z.wachZeit > 15 && Math.hypot(z.zielX - z.x, z.zielY - z.y) < 2)) z.zustand = Z.DOESEN;
    // 4. Dösen: ab und zu ein paar Schritte
    if (z.zustand === Z.DOESEN && !z.lauer && this.zufall() < 0.08) { // 20.12.: Lauerer halten still (sonst liefen sie aus dem Haus)
      z.zielX = z.x + (this.zufall() - 0.5) * 8; z.zielY = z.y + (this.zufall() - 0.5) * 8;
    }
  }

  /** 20.12. (Probe zombiekuebel.ts: hinter Bank/Kübel/Auto kamen nur 33 % der Zombies in 12 s ans Opfer – sie schoben ~2 m davor
   *  geradeaus dagegen): ist der Weg zum Ziel in Kniehöhe verstellt, in Brusthöhe aber frei, ein Zwischenpunkt seitlich daneben */
  /** 20.12.: zwischen Zombie und Punkt (bis 12 m) stehen in Kniehöhe nur Möbel/Kästen, keine Wand oder Barrikade */
  private nurMoebel(z: Zombie, x: number, y: number) {
    return UMWEG_REGAL && Math.hypot(x - z.x, y - z.y) < 12 && this.welt.strahl(z.x, z.y, x, y, z.z + 0.45, -1, true) >= 1;
  }

  private umwegPruefen(z: Zombie) {
    if (z.umweg) return;
    const dx = z.zielX - z.x, dy = z.zielY - z.y, d = Math.hypot(dx, dy);
    if (d < 1 || d > 25) return;
    const knie = z.z + 0.45, f = this.welt.strahl(z.x, z.y, z.zielX, z.zielY, knie);
    // 20.12. (Probe regal.ts: hinter Regalen/Schränken 1,3–2,6 m kamen nur 30 % in 12 s an): auch wenn die Brust verstellt ist,
    // solange nur Möbel dazwischen stehen (keine Wand/Barrikade)
    if (f >= 1 || f * d > 8) return;
    if (this.welt.strahl(z.x, z.y, z.zielX, z.zielY, z.z + 1.3) < 1 && (!UMWEG_REGAL || this.welt.strahl(z.x, z.y, z.zielX, z.zielY, knie, -1, true) < 1)) return;
    // Punkte erst hinter der Vorderkante, dann davor (seitlich entlang – bei tiefen Hindernissen wie Autos lagen die hinteren im Blech)
    const ux = dx / d, uy = dy / d, seite = this.zufall() < 0.5 ? 1 : -1;
    // Ganz freie Punkte sofort; sonst der Punkt, von dem aus der Kniestrahl am weitesten zum Ziel kommt (Reihen von Tischen/Autos:
    // Schritt für Schritt, beim nächsten Denken neu), wenn er mindestens 0,5 m näher an das Ziel heranreicht als jetzt
    let best: [number, number] | null = null, rest = d * (1 - f) - 0.5;
    for (const h of [Math.min(d, f * d + 1.2), Math.max(0, f * d - 0.7)]) for (const q of [1.2, -1.2, 2.4, -2.4, 3.6, -3.6, 5, -5, 7, -7]) {
      const s = q * seite, px = z.x + ux * h + uy * s, py = z.y + uy * h - ux * s;
      if (this.welt.strahl(z.x, z.y, px, py, knie) < 1) continue;
      const f2 = this.welt.strahl(px, py, z.zielX, z.zielY, knie);
      if (f2 >= 1) { z.umweg = { x: px, y: py, bis: this.zeit + 4 }; return; }
      const r2 = Math.hypot(z.zielX - px, z.zielY - py) * (1 - f2);
      if (r2 < rest) { rest = r2; best = [px, py]; }
    }
    // 20.12.: seitlich kein ganz freier Punkt (Nischen, Regalreihen, Raum hinter Ecken) – erst kleine Rastersuche um Zombie und Ziel,
    // dann der Teil-Umweg von oben
    if (RASTER_WEG && d < 11 && this.rasterFrei > 0 && this.zeit > (z.rasterBis ?? 0)) {
      z.rasterBis = this.zeit + 1.2; this.rasterZahl++; this.rasterFrei--;
      const p = this.moebelWeg(z.x, z.y, z.zielX, z.zielY, knie);
      if (p) { z.umweg = { x: p[0], y: p[1], bis: this.zeit + 2.5 }; return; }
    }
    if (best) z.umweg = { x: best[0], y: best[1], bis: this.zeit + 3 };
  }

  /** 20.12.: A* auf einem 0,5-m-Raster (Kasten um Start und Ziel, höchstens 32 × 32 Zellen). Kanten werden erst beim Ausdehnen geprüft
   *  (drei Kniestrahlen: Mitte und ±0,28 m seitlich, damit er nicht an Ecken hängt). Rückgabe: der am weitesten entfernte Wegpunkt,
   *  den er von hier aus in Kniehöhe frei sieht – oder null. Pro Aufruf höchstens 900 ausgedehnte Zellen. */
  private moebelWeg(x0: number, y0: number, x1: number, y1: number, h: number): [number, number] | null {
    const Z_ = 0.5, rand = 3;
    const ax = Math.min(x0, x1) - rand, ay = Math.min(y0, y1) - rand;
    const nx = Math.min(32, Math.ceil((Math.max(x0, x1) + rand - ax) / Z_)), ny = Math.min(32, Math.ceil((Math.max(y0, y1) + rand - ay) / Z_));
    const zelle = (x: number, y: number) => { const i = Math.floor((x - ax) / Z_), j = Math.floor((y - ay) / Z_); return i < 0 || j < 0 || i >= nx || j >= ny ? -1 : j * nx + i; };
    const s = zelle(x0, y0), e = zelle(x1, y1);
    if (s < 0 || e < 0) return null;
    const mx = (c: number) => ax + ((c % nx) + 0.5) * Z_, my = (c: number) => ay + (Math.floor(c / nx) + 0.5) * Z_;
    const frei = (xa: number, ya: number, xb: number, yb: number) => {
      const dx = xb - xa, dy = yb - ya, l = Math.hypot(dx, dy) || 1, ox = (-dy / l) * MOEBEL_SPALT, oy = (dx / l) * MOEBEL_SPALT;
      return this.welt.strahl(xa, ya, xb, yb, h) >= 1 && this.welt.strahl(xa + ox, ya + oy, xb + ox, yb + oy, h) >= 1 && this.welt.strahl(xa - ox, ya - oy, xb - ox, yb - oy, h) >= 1;
    };
    const g = new Float32Array(nx * ny).fill(Infinity), von = new Int32Array(nx * ny).fill(-1), zu = new Uint8Array(nx * ny);
    const offen: number[] = [s]; g[s] = 0;
    const hz = (c: number) => Math.hypot(mx(c) - x1, my(c) - y1);
    let n = 0, fund = -1;
    while (offen.length && n++ < 900) {
      let bi = 0, bf = Infinity;
      for (let i = 0; i < offen.length; i++) { const f = g[offen[i]] + hz(offen[i]); if (f < bf) { bf = f; bi = i; } }
      const c = offen[bi]; offen[bi] = offen[offen.length - 1]; offen.pop();
      if (zu[c]) continue; zu[c] = 1;
      if (c === e) { fund = c; break; }
      const ci = c % nx, cj = Math.floor(c / nx), cx = c === s ? x0 : mx(c), cy = c === s ? y0 : my(c);
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const i = ci + di, j = cj + dj; if (i < 0 || j < 0 || i >= nx || j >= ny) continue;
        const q = j * nx + i; if (zu[q]) continue;
        const ng = g[c] + (di && dj ? 1.414 : 1) * Z_;
        if (ng >= g[q]) continue;
        const qx = q === e ? x1 : mx(q), qy = q === e ? y1 : my(q);
        if (!frei(cx, cy, qx, qy)) continue;
        g[q] = ng; von[q] = c; offen.push(q);
      }
    }
    if (fund < 0) return null;
    const weg: number[] = []; for (let c = fund; c >= 0 && c !== s; c = von[c]) weg.push(c);
    weg.reverse();
    // am weitesten entfernter frei sichtbarer Wegpunkt (Glättung)
    for (let k = weg.length - 1; k >= 0; k--) { const px = weg[k] === e ? x1 : mx(weg[k]), py = weg[k] === e ? y1 : my(weg[k]); if (frei(x0, y0, px, py)) return [px, py]; }
    return weg.length ? [mx(weg[0]), my(weg[0])] : null;
  }

  private *nachbarn(z: Zombie) {
    const cx = Math.floor(z.x / 2), cy = Math.floor(z.y / 2);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const n of this.raster.get((cx + i + 4096) * 8192 + cy + j + 4096) ?? []) if (n !== z) yield n;
  }

  /** Zombies im Umkreis für einen Spieler (Sichtbereich) */
  /** 9. Feld der Zeile: Bits 1 brennt, 2 lauert (Ansturm), 4 rennt (Ansturm), 8 benommen, 16 stampft gleich, 8192 Hinterhalt im Haus; 0 = Feld fehlt */
  private merkmale(z: Zombie) {
    if (z.zustand === Z.TOT) return 0;
    // 19.12. Abend: 16 = Riese stampft gleich, 4096 = holt zum Wurf aus; Bits 5–11 beim Riesen: Leben in Prozent + 1 (Lebensbalken im Client)
    const riese = z.art === RIESE ? (Math.max(0, Math.min(100, Math.round((z.leben / ZOMBIE_ARTEN[RIESE].leben) * 100))) + 1) << 5 : 0;
    return ((z.brenntBis ?? 0) > this.zeit ? 1 : 0) | (z.sturm === 1 ? 2 : 0) | (z.sturm === 2 ? 4 : 0) | (z.sturm === 3 ? 8 : 0) | ((z.stampf ?? 0) > 0 ? 16 : 0) | ((z.wurf ?? 0) > 0 ? 4096 : 0) | (z.lauer ? 8192 : 0) | riese;
  }

  /** Riese an der Leine (19.12. Abend): weiter als RIESE_LEINE vom Platz → lässt das Opfer los und geht heim, bis er wieder
   *  nah am Platz ist; jagt auf dem Heimweg nur, wer ihm näher als 7 m kommt. Ohne Opfer steht er auf seinem Platz. */
  private leine(z: Zombie, beute: Beute[]) {
    // 19.12. Abend: auch Koloss-Wächter (Platz vor ihrer Truhe) – kürzere Leine, danach stehen sie wieder vor der Truhe
    const h = Math.hypot(z.x - z.heimX!, z.y - z.heimY!), leine = z.art === RIESE ? RIESE_LEINE : WAECHTER_LEINE;
    if (h > leine) z.heim = true;
    if (z.heim && h < (z.art === RIESE ? 6 : 2.5)) z.heim = false;
    const b = z.opfer >= 0 ? beute.find((q) => q.id === z.opfer) : undefined;
    if (z.heim && !(b && Math.hypot(b.x - z.x, b.y - z.y) < 7)) {
      z.opfer = -1; z.zustand = Z.SUCHEN; z.zielX = z.heimX!; z.zielY = z.heimY!; z.sturm = 0; this.pfade.delete(z.id);
    } else if (z.opfer < 0 && (z.zustand === Z.DOESEN || z.zustand === Z.SUCHEN)) { z.zielX = z.heimX!; z.zielY = z.heimY!; if (h < 1.5) z.zustand = Z.DOESEN; }
  }
  zeilenUm(x: number, y: number, r = 140): ZombieZeile[] {
    const aus: ZombieZeile[] = [];
    for (const z of this.zombies) {
      if (Math.abs(z.x - x) > r || Math.abs(z.y - y) > r) continue;
      if (z.zustand === Z.TOT && this.zeit - z.totZeit > 15) continue;
      aus.push([z.id, Math.round(z.x * 100) / 100, Math.round(z.y * 100) / 100, Math.round((z.z + (z.hub ?? 0)) * 100) / 100, Math.round(z.blick * 100) / 100,
        Math.round(Math.hypot(z.vx, z.vy) * 10) / 10, z.zustand, z.art ?? 0, ...(this.merkmale(z) ? [this.merkmale(z)] : [])] as ZombieZeile);
    }
    return aus;
  }
}
const rk = (x: number, y: number) => (Math.floor(x / 2) + 4096) * 8192 + Math.floor(y / 2) + 4096;
