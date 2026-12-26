// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/gemeinsam/zombies.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Zombie-Horde: schläft weit weg von Spielern, wird wach durch Sicht oder Lärm, jagt über Sichtlinie
// oder die Spur des Opfers, greift im Nahbereich an. Läuft auf dem Server (und offline im Client).
import type { Grundrisse } from './kollision.js';
import type { ZombieZeile } from './protokoll.js';
import type { Wegenetz } from './wegnetz.js';
import { HORDE_AB, HORDE_R, RING_INNEN, RING_AUSSEN, STAU_ZEIT, STAU_WEG, TUER_VOLL, TUER_R, TUER_STAU, MITREISS_WEITE, MITREISS_VERZUG, MITREISS_STREU,
  MITREISS_DAUER, MITREISS_SPERRE, FEST_ZEIT, FEST_WEG, VERSETZ_NAH, VERSETZ_SICHT, LIEGEZEIT, RingLage, lageZaehlen, freiePlaetze, anlaufWinkel, vormerken, winkelDiff, sektorVon, stauWeg } from './hordenlage.js';

export const Z = { DOESEN: 0, SUCHEN: 1, JAGEN: 2, ANGRIFF: 3, TOT: 4 } as const;
const RADIUS = 0.36;
const TEMPO = { schlurfen: 0.7, suchen: 1.9, jagen: 3.7 };
// Angriffsweite und Halteabstand passend zur breiten Spielfigur (Kampfschau 11.12.: bei 0,85 m steckten Zombies im Kopf)
const KOERPER = 0.95;
// BISS_LUECKE: Umzingelt von 12 war man nach 2,8 s tot (Probe werkzeug/proben/umzingelt.ts) – jetzt beißen sie abwechselnd
const BISS_LUECKE = 0.7;
const SICHT = 22, ANGRIFF_WEITE = 1.3, SCHADEN = 15, ANGRIFF_PAUSE = 1.25; // 22.12. (Robin: „nur explodierende machen richtig Schaden“): 10 → 15, dafür BISS_LUECKE 0,55 → 0,7, damit ein Pulk nicht in 4 s tötet
/** Ausholen vor dem ersten Schlag: passt zum Schlag-Clip (Arme hoch ab 1,2 s, Treffer bei 2,05 s, im Client 1,28-fach) */
export const AUSHOLEN = 0.6;
/** Mindestabstand lebender Zombies untereinander (zwei Schlurfer; größere halten mehr) */
const ABSTAND = 0.62;
/** Anteil der Überdeckung, den ein Zombie je Durchgang in `trennen` selbst abrückt */
const TRENN = 0.5;
/** m, die `trennen` durchsetzt: Körper stecken nicht mehr ineinander, Schultern dürfen sich berühren (mit 0,62 kamen in Gassen 59 statt 78 von 100 ans Opfer) */
const TRENN_ABSTAND = 0.54;
/** weiter weg wirkt kein Nachbar mehr: die Dichte zählt bis HORDE_R (2 m), abgestoßen wird höchstens bis 1,47 m (zwei Riesen) */
const NAH_R = Math.max(HORDE_R, 1.5);
/** 23.12.: Dämpfen im Gedränge – erlaubtes Auflaufen je m Abstand zum Vordermann über 0,55 m (m/s je m) */
export let DAEMPF = 6, DAEMPF_R = 4;
export const daempfSetzen = (v: number, r = DAEMPF_R) => { DAEMPF = v; DAEMPF_R = r; };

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
  { name: 'laeufer', anteil: 0.12, leben: 40, tempo: 1.32, schaden: 12, weite: 1.3, pause: 1.0, ausholen: 0.5, groesse: 0.96, radius: 0.34, stossFest: 0, stoss: 0, sprint: 1.45 },
  // Axtmann: langsamer, holt weit aus, trifft hart und von weiter weg
  { name: 'axt', anteil: 0.13, leben: 95, tempo: 0.9, schaden: 30, weite: 1.65, pause: 1.7, ausholen: 0.85, groesse: 1.04, radius: 0.38, stossFest: 0.3, stoss: 0.4 },
  // Koloss: selten, ~2,5 m, steckt sehr viel ein, kaum Rückstoß, sein Schlag wirft die Figur zurück
  // 20.12.: Stahlplatten auch im Spiel – Körpertreffer 60 % (Funken/Blechklang wie beim Polizisten), Kopf voll; dafür Leben 450 → 420.
  // Pistole Körper 23 statt 15 Treffer, Kopf 7; Bots zielen auf Gepanzerte zu 75 % auf den Kopf (8 statt 12 Treffer)
  { name: 'koloss', anteil: 0.045, leben: 420, tempo: 0.78, schaden: 40, weite: 1.85, pause: 2.0, ausholen: 1.0, groesse: 1.4, radius: 0.55, stossFest: 0.85, stoss: 1.6, panzer: 0.6 },
  // Schreier (13.12.): schwach, schreit einmal, wenn er jemanden entdeckt – Zombies im Umkreis von SCHREI_WEITE kommen nachsehen
  { name: 'schreier', anteil: 0.04, leben: 45, tempo: 0.95, schaden: 8, weite: ANGRIFF_WEITE, pause: ANGRIFF_PAUSE, ausholen: AUSHOLEN, groesse: 0.98, radius: RADIUS, stossFest: 0, stoss: 0 },
  // Bläher (13.12.): aufgedunsen und langsam, platzt beim Tod – Schaden im Umkreis PLATZ_R für Zombies und Spieler (auch Kette)
  { name: 'blaeher', anteil: 0.03, leben: 110, tempo: 0.8, schaden: 12, weite: ANGRIFF_WEITE, pause: 1.5, ausholen: 0.7, groesse: 1.06, radius: 0.5, stossFest: 0.45, stoss: 0 },
  // Polizist (19.12. Abend, Robin: stärkere Zombies, mit allen Waffen eingerechnet): Schutzweste – Körpertreffer nur 30 %, der Kopf
  // zählt voll (×2). Belohnt Zielen und Jagdgewehr/Revolver, Granate und Molotow wirken voll. Lässt Munition fallen, manchmal eine Dienstwaffe.
  { name: 'polizist', anteil: 0.06, leben: 110, tempo: 0.95, schaden: 20, weite: ANGRIFF_WEITE, pause: ANGRIFF_PAUSE, ausholen: AUSHOLEN, groesse: 1.03, radius: 0.4, stossFest: 0.4, stoss: 0.2, panzer: 0.3 },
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
/** 20.12.: halbe Gassenbreite der Rastersuche (Zombieradius 0,36 minus etwas Spiel) */
const MOEBEL_SPALT = 0.28;
/** 20.12.: Biss-Strahl in Armhöhe – über Theke, Bank, Kübel, Motorhaube greift er hinweg (vorher 1,0 m: hinter einer Theke war man sicher) */
export const BISS_HOEHE = 1.35;
/** 20.12.: Einkreisen – Winkelversatz je Spur (±1, ±2) */
export const EINKREIS_WINKEL = 0.35;
export const BLAEHER = 5, PLATZ_R = 5, PLATZ_Z = 170, PLATZ_S = 55;
export const POLIZIST = 6;
/** 23.12.: so weit sieht ein Zombie einen Umgehauenen als Beute (Stehende: SICHT) */
export const LIEGEND_WEITE = 12;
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
  /** 23.12.: rennt beim Ansturm bis zu dieser Zeit (Horde-Uhr) */
  hetzBis?: number;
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

/** 23.12. Hordenverhalten je Zombie (nur im Server, nicht in der Zeile). Eigene Tabelle in der Horde statt Felder am Zombie: mit sechs
 *  Feldern mehr fielen alle Zombie-Objekte in V8 in den langsamen Wörterbuch-Modus (%HasFastProperties 0 von 600) und die ganze
 *  Runde rechnete 40–60 % länger (Probe hordenzeit.ts) */
export class HordenZustand {
  /** andere lebende Zombies im Umkreis HORDE_R im letzten Takt (nur wach gezählt) */
  dicht = 0;
  /** Ziel ist ein Platz im Ring ums Opfer (hält am Platz statt 1 m davor) */
  ring = false;
  /** gewählter Anlaufwinkel ums Opfer (rad), NaN = keiner */
  anlauf = NaN;
  /** Stau: Prüfpunkt (Ort, Zeit; NaN = keiner) und frühestens wieder Stau-Wegsuche */
  stauX = 0; stauY = 0; stauT = NaN; stauBis = 0;
  /** mitgerissen bis dahin – reißt selbst niemanden mit (keine Ketten) */
  mitBis = 0;
  /** 23.12. Festgelaufen: Prüfpunkt (Ort, Zeit; NaN = keiner), wie oft in Folge schon ein neuer Weg versucht wurde */
  festX = 0; festY = 0; festT = NaN; festMal = 0;
  /** 23.12.: wirklich zurückgelegter Weg je Sekunde (geglättet, 0,2 s) – das meldet die Zeile, nicht das gewollte Tempo */
  tempo = 0;
  /** 23.12.: dieselbe Bewegung als geglätteter Vektor (m/s, 0,3 s): Hin- und Herschieben im Gedränge hebt sich darin auf */
  wegX = 0; wegY = 0;
}

/** Was die Horde von einem Spieler wissen muss */
export interface Beute { id: number; x: number; y: number; z: number; tempo: number; lebt: boolean; spur: { x: number; y: number }[];
  /** 23.12.: umgehauen, aber noch nicht tot (lebt ist dann false) – Zombies fallen darüber her, wenn kein Stehender näher ist */
  unten?: boolean }
export interface Treffer { opfer: number; schaden: number; von: number; stoss?: number; vonX?: number; vonY?: number }

export class Horde {
  readonly zombies: Zombie[] = [];
  private raster = new Map<number, Zombie[]>();
  /** wiederverwendete Liste von nachbarn() */
  private readonly nachbarListe: Zombie[] = [];
  private laermQuellen: { x: number; y: number; r: number }[] = [];
  /** Schreie (13.12.): bleiben 1,5 s stehen, weil Zombies nur alle paar Zehntelsekunden denken (Lärmquellen gelten nur einen Takt) */
  private schreie: { x: number; y: number; bis: number }[] = [];
  /** 20.12. (Robin: starke Zombies; bewaffnete Bots erschossen jeden Läufer einzeln): entdeckt ein Läufer jemanden, jagen alle
   *  Läufer im Umkreis RUDEL_WEITE dasselbe Opfer mit – sie kommen von dort, wo sie gerade sind, also aus mehreren Richtungen */
  private rudel: { x: number; y: number; opfer: number; ox: number; oy: number; bis: number }[] = [];
  /** 20.12.: Rastersuchen je Takt (je ~0,8 ms, höchstens 2,4 ms) */
  private rasterFrei = 2;
  static rudelAn = true;
  /** 23.12. (Niklas: „besseres Hordenverhalten, wenn es viele in einem Space gibt“): Eingänge aufteilen, Stau auflösen, Ring nach freien
   *  Plätzen, Mitreißen – nur wo viele auf engem Raum sind (ab HORDE_AB + 1). false = alt (A/B) */
  static hordeAn = true;
  /** einzelne Teile abschalten (Messung): 'daempfen', 'ring', 'anlauf', 'tuer', 'stau', 'mitreissen' */
  static hordeOhne = new Set<string>();
  /** Spieler und Bots aus dem letzten Takt, auch Umgehauene – vor ihren Augen versetzt keine Horde einen Zombie */
  private augen: Beute[] = [];
  /** Lage ums Opfer je Takt (aus dem Raster, nur bei Bedarf gezählt) */
  private lagen = new Map<number, RingLage>();
  /** Mitreißen: ein Zombie in einer dichten Gruppe entdeckt ein Opfer – Nachbarn im Umkreis MITREISS_WEITE folgen nach kurzer Zeit */
  private mitreissen: { x: number; y: number; z: number; opfer: number; ox: number; oy: number; ab: number; bis: number; von: number }[] = [];
  /** Stau-Wegsuchen je Takt */
  private stauFrei = 1;
  /** Hordenzustand je Zombie-id (siehe HordenZustand) */
  private hz = new Map<number, HordenZustand>();
  /** Hordenzustand eines Zombies (legt ihn an) – auch für Tests und Proben */
  hordenZustand(z: Zombie): HordenZustand {
    let h = this.hz.get(z.id);
    if (!h) { h = new HordenZustand(); this.hz.set(z.id, h); }
    return h;
  }
  /** 23.12. (ABHAKLISTE: „Zombies töten kaum noch jemanden (0,4 je Runde)“): Umgehauene sind nicht mehr sicher – ein Zombie, der keinen
   *  Stehenden wahrnimmt, geht auf einen Liegenden in LIEGEND_WEITE m (frei zu sehen oder ganz nah) und beißt ihn; jeder Biss nimmt
   *  Restkraft. Wer hilft, steht und wird vorgezogen. false = alt (A/B) */
  static liegendeFressen = true;
  /** 20.12.: Haus-Zombies lauern (Hinterhalt) */
  static hinterhaltAn = true;
  /** wer schon geschrien hat (je Zombie einmal, bis er das Opfer verliert) */
  private geschrien = new Set<number>();
  /** 13.12.: Umweg über das Straßennetz zur Haustür, wenn weder Tür noch Zwischenpunkt zu sehen sind (mehrere Hausecken) */
  /** 20.12.: herbeigeholte Zombies mit Ziel (Nachthorde) laufen über das Straßennetz – geradeaus blieben 4 von 7 an Häusern hängen */
  private suchWege = new Map<number, { punkte: { x: number; y: number }[]; x: number; y: number; eng?: boolean }>(); // eng: 0,5-m-Rasterweg eines Festgelaufenen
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
    this.hz?.delete(id);
    Object.assign(z, { heimX: undefined, heimY: undefined, heim: undefined, stampf: 0, stampfAb: 0, wurf: 0, wurfAb: 0, wurfZiel: undefined, sturm: 0, sturmAb: 0, getroffen: undefined, lauer: z.lauer ?? false, ausbruchBis: undefined });
    return z;
  }

  /** 23.12.: sieht ein Spieler (auch ein liegender) diese Stelle? Für die Zielorte beim Versetzen – vorher wurde nur geprüft, ob jemand den
   *  Zombie an seinem alten Ort sieht, am neuen tauchte er vor den Augen auf */
  private imBlick(x: number, y: number) {
    const h = this.hoehe(x, y) + 1.2; // Kopf und Brust: über Zäune und Mauern hinweg zu sehen
    return this.augen.some((b) => { const d = Math.hypot(b.x - x, b.y - y); return d < 3 || (d < VERSETZ_SICHT && this.welt.strahl(b.x, b.y, x, y, Math.max(h, b.z + 1.2)) >= 1); });
  }

  private neuOrt(id: number, fern?: { x: number; y: number }[]): Zombie {
    // auf einem zufälligen Wegknoten, nicht in der Nähe von Spielern und (23.12.) nicht in ihrem Blick; findet sich keiner, der am weitesten entfernte
    let x = 0, y = 0;
    // jeder sechste wartet in einem Haus
    if (this.innen.length && this.zufall() < 0.17) {
      for (let v = 0; v < 10; v++) {
        const p = this.innen[Math.floor(this.zufall() * this.innen.length)];
        if (!fern || (fern.every((q) => Math.hypot(q.x - p.x, q.y - p.y) > 50) && !this.imBlick(p.x, p.y))) { x = p.x; y = p.y; break; }
      }
      if (x || y) return { id, x, y, z: this.hoehe(x, y), vx: 0, vy: 0, blick: this.zufall() * 6.28, zustand: Z.DOESEN, leben: 60, lauer: Horde.hinterhaltAn,
        opfer: -1, zielX: x, zielY: y, zuletztGesehen: -99, denken: this.zufall() * 0.5, angriff: 0, wachZeit: 0, totZeit: 0 };
    }
    let rx = 0, ry = 0, rd = -1;
    for (let v = 0; v < 30; v++) {
      const k = Math.floor(this.zufall() * this.wege.anzahl);
      x = this.wege.x[k] + (this.zufall() - 0.5) * 3; y = this.wege.y[k] + (this.zufall() - 0.5) * 3;
      const [x0, y0, x1, y1] = this.gebiet;
      if (x < x0 || x > x1 || y < y0 || y > y1 || !this.wege.nachbarn[k].length) continue;
      if (!fern) { rd = -1; break; }
      let d = Infinity; for (const p of fern) d = Math.min(d, Math.hypot(p.x - x, p.y - y));
      if (d > 70 && !this.imBlick(x, y)) { rd = -1; break; }
      if (d > rd) { rd = d; rx = x; ry = y; }
    }
    if (rd >= 0) { x = rx; y = ry; }
    return { id, x, y, z: this.hoehe(x, y), vx: 0, vy: 0, blick: this.zufall() * 6.28, zustand: Z.DOESEN, leben: 60,
      opfer: -1, zielX: x, zielY: y, zuletztGesehen: -99, denken: this.zufall() * 0.5, angriff: 0, wachZeit: 0, totZeit: 0 };
  }

  /** 23.12. (Online-Test: eine Nachthorde versetzte einen Zombie in Reichweite eines Spielers um 193 m, Leichen standen neben ihm auf): wen eine
   *  Horde nehmen darf, der Reihe nach ab `ab`. Erst alle, die niemand sehen kann; reichen die nicht, die übrigen, am weitesten entfernte
   *  zuerst. Tote erst nach ihrer Liegezeit, Truhenwächter und Riese nie (21.12.). Die Sicht wird erst geprüft, wenn einer gebraucht wird. */
  private *versetzbare(ab: number): Generator<Zombie> {
    const anz = this.zombies.length, rest: { z: Zombie; d: number }[] = [];
    for (let q = 0; q < anz; q++) {
      const z = this.zombies[(ab + q) % anz]!;
      if (z.heimX !== undefined || (z.zustand !== Z.DOESEN && !(z.zustand === Z.TOT && this.zeit - z.totZeit > LIEGEZEIT))) continue;
      let d = Infinity;
      for (const b of this.augen) d = Math.min(d, Math.hypot(b.x - z.x, b.y - z.y));
      if (d < VERSETZ_NAH || (d < VERSETZ_SICHT && this.augen.some((b) => Math.hypot(b.x - z.x, b.y - z.y) < VERSETZ_SICHT && this.welt.strahl(b.x, b.y, z.x, z.y, b.z + 1.6) >= 1))) rest.push({ z, d });
      else yield z;
    }
    rest.sort((p, q) => q.d - p.d);
    for (const r of rest) yield r.z;
  }

  /** Test/Aufnahme: n Zombies im Ring um einen Punkt aufstellen */
  /** n ruhende Zombies (weit weg) in den Ring rMin…rMax um (x, y) holen; mit ziel laufen sie suchend dorthin */
  /** Richtung (rad, 0 = Nord, im Uhrzeigersinn) des letzten herholen – für die Pulk-Warnung */
  letzteRichtung = 0;
  herholen(x: number, y: number, n: number, rMin = 8, rMax = 30, ziel?: { x: number; y: number }, pulk = false) {
    let k = 0, versuche = 0;
    // 20.12.: Pulk – alle aus einer Richtung (±0,35 rad) statt rundum verteilt
    let richtung = this.zufall() * Math.PI * 2;
    // 23.12.: dorthin, wo sie niemand auftauchen sieht – der Pulk aus der Richtung mit den meisten verdeckten Straßenstellen
    if (pulk && ziel) richtung = this.verdeckteRichtung(x, y, rMin, rMax, richtung);
    this.letzteRichtung = richtung;
    let sichtVersuche = 0;
    for (const z of this.versetzbare(Math.floor(this.zufall() * this.zombies.length))) {
      if (k >= n || versuche >= 120) break;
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
        // im Blick eines Spielers: anderswo versuchen (zusammen höchstens 40-mal; ist alles offen, dann doch hier – die Anzahl bleibt)
        if (sichtVersuche < 40 && this.imBlick(px, py)) { sichtVersuche++; versuche--; if (v === 5) v = 4; continue; }
        Object.assign(z, { x: px, y: py, z: this.hoehe(px, py), vx: 0, vy: 0, lauer: false, ausbruchBis: undefined, zustand: ziel ? Z.SUCHEN : Z.DOESEN, leben: artVon(z).leben, opfer: -1, zielX: ziel?.x ?? px, zielY: ziel?.y ?? py, blick: this.zufall() * 6.28, wachZeit: this.zeit });
        if (ziel) { const kz = this.wege.naechster(ziel.x, ziel.y), ks = this.wege.naechster(px, py), r = kz >= 0 && ks >= 0 ? this.wege.route(ks, kz) : null; if (r && r.length) this.suchWege.set(z.id, { punkte: r.map((k) => ({ x: this.wege.x[k]!, y: this.wege.y[k]! })), x: ziel.x, y: ziel.y }); else this.suchWege.delete(z.id); }
        else this.suchWege.delete(z.id);
        k++; break;
      }
    }
    return k;
  }

  /** 25.12.: Kessel – n ruhende Zombies in drei Gruppen: die größte dort, wo die Beute hinläuft (`voraus`), je eine schräg von hinten links und rechts.
   *  Wo es geht, kommen sie aus Haustüren (`haeuser`: Punkt drinnen, Punkt vor der Tür), sonst von der Straße, nie vor jemandes Augen. Zügig
   *  (0,85 × Jagdtempo) auf dem Straßennetz zur Beute. Trägt ihre Kennungen in `ids` ein (für nachsetzen).
   *  Ein Zombie je Schritt des Generators: der Raum verteilt die Wegsuchen auf die Takte (am Stück 25–130 ms) */
  *kessel(x: number, y: number, n: number, voraus: number, haeuser: { innen: { x: number; y: number }; vor: { x: number; y: number } }[], ids: number[]): Generator<void> {
    const wer = this.versetzbare(Math.floor(this.zufall() * this.zombies.length)), jeTuer = new Map<object, number>(), kz = this.wege.naechster(x, y);
    if (kz < 0) return;
    for (let i = 0; i < n; i++) {
      yield;
      const w0 = voraus + [0, 2.2, 0, -2.2][i % 4]!; let platz: { x: number; y: number; von: { x: number; y: number } } | null = null;
      for (const h of haeuser) {
        const d = Math.hypot(h.vor.x - x, h.vor.y - y), k = jeTuer.get(h) ?? 0;
        if (d < 12 || d > 42 || k >= 3 || Math.abs(winkelDiff(Math.atan2(h.vor.x - x, h.vor.y - y), w0)) > 0.6) continue;
        if (this.imBlick(h.innen.x, h.innen.y)) continue;
        jeTuer.set(h, k + 1); platz = { x: h.innen.x + (k - 1) * 0.1, y: h.innen.y + (k - 1) * 0.1, von: h.vor }; break;
      }
      for (let v = 0; v < 8 && !platz; v++) {
        const w = w0 + (this.zufall() - 0.5) * 0.9, r = 24 + this.zufall() * 26, kn = this.wege.naechster(x + Math.sin(w) * r, y + Math.cos(w) * r);
        if (kn < 0) continue;
        const px = this.wege.x[kn]!, py = this.wege.y[kn]!, d = Math.hypot(px - x, py - y);
        if (d > 16 && d < 65 && !this.imBlick(px, py)) platz = { x: px, y: py, von: { x: px, y: py } };
      }
      if (!platz) continue;
      const ks = this.wege.naechster(platz.von.x, platz.von.y), r = ks >= 0 ? this.wege.route(ks, kz) : null;
      if (!r) continue;
      let z = wer.next().value as Zombie | undefined; while (z && z.zustand !== Z.DOESEN && z.zustand !== Z.TOT) z = wer.next().value as Zombie | undefined; // inzwischen aufgewacht
      if (!z) return;
      Object.assign(z, { x: platz.x, y: platz.y, z: this.hoehe(platz.x, platz.y), vx: 0, vy: 0, lauer: false, ausbruchBis: undefined, umweg: undefined, zustand: Z.SUCHEN, leben: artVon(z).leben, opfer: -1, zielX: platz.von.x, zielY: platz.von.y, wachZeit: this.zeit, hetzBis: this.zeit + 30 });
      this.suchWege.set(z.id, { punkte: [platz.von, ...r.map((k) => ({ x: this.wege.x[k]!, y: this.wege.y[k]! }))], x, y });
      ids.push(z.id);
    }
  }
  /** 25.12.: Kessel-Zombies, die noch suchen, zur neuen Stelle der Beute umlenken (sonst kommen sie dort an, wo sie vor 20 s war). Wer liegt oder abgehängt ist, fällt aus `ids`. Eine Wegsuche je Schritt */
  *nachsetzen(ids: number[], x: number, y: number): Generator<void> {
    const kz = this.wege.naechster(x, y);
    for (const id of [...ids]) {
      const z = this.zombies[id - 1]?.id === id ? this.zombies[id - 1]! : this.zombies.find((q) => q.id === id);
      if (!z || z.zustand === Z.TOT || z.zustand === Z.DOESEN && Math.hypot(z.x - x, z.y - y) > 80) { const i = ids.indexOf(id); if (i >= 0) ids.splice(i, 1); continue; }
      if (z.zustand === Z.JAGEN || z.zustand === Z.ANGRIFF || z.opfer >= 0 || kz < 0) continue;
      yield;
      const ks = this.wege.naechster(z.x, z.y), r = ks >= 0 ? this.wege.route(ks, kz) : null;
      if (r) { this.suchWege.set(id, { punkte: r.map((k) => ({ x: this.wege.x[k]!, y: this.wege.y[k]! })), x, y }); z.zustand = Z.SUCHEN; z.wachZeit = this.zeit; z.hetzBis = this.zeit + 12; }
    }
  }

  /** Richtung (rad) unter acht, ab `r0`, in der im Ring die meisten Straßenstellen außer Sicht liegen; ist keine verdeckt, bleibt `r0` */
  private verdeckteRichtung(x: number, y: number, rMin: number, rMax: number, r0: number) {
    let best = r0, bv = 0;
    for (let q = 0; q < 8 && bv < 5; q++) {
      const w = r0 + (q * Math.PI) / 4; let v = 0;
      for (let i = 0; i < 6; i++) {
        const a = w + ((i % 3) - 1) * 0.3, r = rMin + (rMax - rMin) * (i < 3 ? 0.35 : 0.85), kn = this.wege.naechster(x + Math.sin(a) * r, y + Math.cos(a) * r);
        if (kn < 0) continue;
        const px = this.wege.x[kn]!, py = this.wege.y[kn]!, d = Math.hypot(px - x, py - y);
        if (d >= rMin * 0.6 && d <= rMax * 1.6 && !this.imBlick(px, py)) v++;
      }
      if (v > bv) { bv = v; best = w; }
    }
    return best % (Math.PI * 2);
  }

  /** 23.12.: Ansturm auf einen Eingang. Sucht vom Punkt davor den begehbaren Boden ab (0,5-m-Raster, 110 m) und setzt n Zombies als Pulk 26–48 m Laufweg
   *  entfernt hin, jeder mit seinem Weg. Über das Straßennetz kamen sie in Hinterhöfen nie an (Haus 767: nächster Knoten 50 m weg, hinter einer Wand) */
  ansturm(x: number, y: number, n: number): number {
    const G = 0.5, N = 220, x0 = x - (N * G) / 2, y0 = y - (N * G) / 2, bel = this.welt.belegung(x0, y0, G, N, N, 0.42), weit = new Int16Array(N * N).fill(-1), her = new Int32Array(N * N).fill(-1);
    const start = (N / 2) * N + N / 2, reihe = [start], plaetze: number[] = []; weit[start] = 0;
    for (let q = 0; q < reihe.length; q++) {
      const c = reihe[q]!, i = c % N, j = (c - i) / N; if (weit[c]! >= 52) { if (weit[c]! <= 96) plaetze.push(c); else break; }
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) { const u = i + a, v = j + b, d = v * N + u; if (u < 0 || v < 0 || u >= N || v >= N || weit[d]! >= 0 || bel[d]) continue; weit[d] = weit[c]! + 1; her[d] = c; reihe.push(d); }
    }
    // umbauter Hof ohne Zugang: am weitesten entfernte Stellen im Hof (sie steigen über die Mauer), mindestens 5 m weg
    if (!plaetze.length) { const fern = weit[reihe[reihe.length - 1]!]!; if (fern < 10) return 0; for (const c of reihe) if (weit[c]! >= fern * 0.75) plaetze.push(c); }
    const px = (c: number) => x0 + ((c % N) + 0.5) * G, py = (c: number) => y0 + (Math.floor(c / N) + 0.5) * G;
    // 23.12.: die Mitte des Pulks dort, wo ihn niemand auftauchen sieht (bis 16 Versuche, sonst die letzte), ebenso jeder einzelne Platz
    let mitte = plaetze[Math.floor(this.zufall() * plaetze.length)]!;
    for (let v = 0; v < 16 && this.imBlick(px(mitte), py(mitte)); v++) mitte = plaetze[Math.floor(this.zufall() * plaetze.length)]!;
    const nah = plaetze.filter((c) => Math.hypot(px(c) - px(mitte), py(c) - py(mitte)) < 11);
    let sichtVersuche = 0;
    this.letzteRichtung = Math.atan2(px(mitte) - x, py(mitte) - y);
    let k = 0;
    for (const z of this.versetzbare(Math.floor(this.zufall() * this.zombies.length))) {
      if (k >= n) break;
      let c = nah[Math.floor(this.zufall() * nah.length)]!;
      while (sichtVersuche < 40 && this.imBlick(px(c), py(c))) { sichtVersuche++; c = nah[Math.floor(this.zufall() * nah.length)]!; }
      const zx = px(c), zy = py(c), punkte: { x: number; y: number }[] = [];
      for (let i = 0; c >= 0; c = her[c]!, i++) if (i % 4 === 3) punkte.push({ x: px(c), y: py(c) });
      Object.assign(z, { x: zx, y: zy, z: this.hoehe(zx, zy), vx: 0, vy: 0, lauer: false, ausbruchBis: undefined, umweg: undefined, zustand: Z.SUCHEN, leben: artVon(z).leben, opfer: -1, zielX: zx, zielY: zy, blick: this.zufall() * 6, wachZeit: this.zeit, hetzBis: this.zeit + 40 });
      this.suchWege.set(z.id, { punkte, x, y }); k++;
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
    this.rasterFrei = 2; this.stauFrei = 1;
    this.zeit += dt;
    this.routenFrei = 3;
    const treffer: Treffer[] = [];
    this.augen = beute.filter((b) => b.lebt || b.unten);
    const lebende = beute.filter((b) => b.lebt), liegende = Horde.liegendeFressen ? beute.filter((b) => !b.lebt && b.unten) : [];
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
    const nl = lebende.length, lx = new Float64Array(nl), ly = new Float64Array(nl); for (let i = 0; i < nl; i++) { lx[i] = lebende[i]!.x; ly[i] = lebende[i]!.y; }
    for (const z of this.zombies) {
      if (z.zustand === Z.TOT) {
        // Leichen verschwinden nach 20 s, ein neuer Zombie kommt woanders dazu
        if (this.zeit - z.totZeit > LIEGEZEIT) Object.assign(z, this.neu(z.id, lebende));
        continue;
      }
      // 25.12.: Quadrate aus flachen Feldern statt Math.hypot je Paar (600 × 24 je Takt, war ein Viertel der Rechenzeit)
      let nq = Infinity; const zx = z.x, zy = z.y;
      for (let i = 0; i < nl; i++) { const ax = lx[i]! - zx, ay = ly[i]! - zy, q = ax * ax + ay * ay; if (q < nq) nq = q; }
      const naechste = Math.sqrt(nq);
      // weit weg von allen: nur selten und grob rechnen
      const wach = naechste < 90 || z.zustand !== Z.DOESEN;
      if (!wach && (this.zeit * 30 + z.id) % 15 > 1) continue;
      const zdt = wach ? dt : dt * 15;

      z.denken -= zdt;
      if (z.denken <= 0) {
        z.denken = 0.25 + this.zufall() * 0.15;
        this.denken(z, lebende, liegende);
        if (z.heimX !== undefined) this.leine(z, lebende);
        if (z.zustand === Z.JAGEN || z.zustand === Z.SUCHEN) { if (Horde.hordeAn && !Horde.hordeOhne.has('stau')) this.stauPruefen(z, lebende); this.umwegPruefen(z); } else z.umweg = undefined;
        this.festPruefen(z);
      }
      const A = artVon(z);
      // Ziel ansteuern
      let soll = 0;
      if (z.zustand === Z.JAGEN) soll = TEMPO.jagen * (1 + 0.22 * this.wut);
      else if (z.zustand === Z.SUCHEN) soll = (z.hetzBis ?? 0) > this.zeit ? TEMPO.jagen * 0.85 : TEMPO.suchen;
      else if (z.zustand === Z.DOESEN) soll = Math.hypot(z.zielX - z.x, z.zielY - z.y) > 1 ? TEMPO.schlurfen : 0;
      soll *= A.tempo;
      if (z.ausbruchBis !== undefined && this.zeit < z.ausbruchBis && z.zustand === Z.JAGEN) soll = Math.max(soll, TEMPO.jagen * AUSBRUCH_TEMPO);
      if (A.sprint && z.zustand === Z.JAGEN) { const dz = Math.hypot(z.zielX - z.x, z.zielY - z.y); if (dz < 15 && dz > 2.5) soll *= A.sprint; }
      if (z.umweg && (Math.hypot(z.umweg.x - z.x, z.umweg.y - z.y) < 0.6 || this.zeit > z.umweg.bis)) z.umweg = undefined;
      const d = Math.hypot(z.zielX - z.x, z.zielY - z.y);
      const dx = (z.umweg?.x ?? z.zielX) - z.x, dy = (z.umweg?.y ?? z.zielY) - z.y;
      // nicht in das Opfer hineinlaufen
      if (z.zustand === Z.ANGRIFF || (z.zustand === Z.JAGEN && d < (Horde.hordeAn && this.hz.get(z.id)?.ring ? 0.25 : 1.05 + A.radius - RADIUS))) soll = 0;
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
      // 23.12.: dabei die Dichte zählen (Hordenverhalten ab HORDE_AB + 1) und den nächsten Vordermann in Laufrichtung merken
      let dicht = 0, vorn = 0, vornV = 0, hx = 0, hy = 0;
      const zaehlen = Horde.hordeAn && z.zustand !== Z.DOESEN;
      if (zaehlen) { hx = Math.sin(z.blick); hy = Math.cos(z.blick); }
      for (const n of this.nachbarn(z)) {
        const ax = z.x - n.x, ay = z.y - n.y;
        if (ax >= NAH_R || ax <= -NAH_R || ay >= NAH_R || ay <= -NAH_R) continue; // zu weit für Dichte und Abstoßen, Wurzel sparen
        const a = Math.hypot(ax, ay);
        if (zaehlen && a < HORDE_R) {
          dicht++;
          // vor mir (innerhalb ±35°) und nah: dessen Tempo in meiner Laufrichtung
          if (a > 0.01 && a < 0.95 && -(ax * hx + ay * hy) > a * 0.82 && (!vorn || a < vorn)) { vorn = a; vornV = n.vx * hx + n.vy * hy; }
        }
        const ab = 0.75 + A.radius + artVon(n).radius - 2 * RADIUS;
        if (a > 0 && a < ab) { z.vx += (ax / a) * (ab - a) * 8 * zdt * 10; z.vy += (ay / a) * (ab - a) * 8 * zdt * 10; }
      }
      if (zaehlen) this.hordenZustand(z).dicht = dicht; else if (Horde.hordeAn) { const h = this.hz.get(z.id); if (h) h.dicht = 0; }
      // 23.12.: im Gedränge nicht in den Vordermann drücken (sonst zittern und stecken sie ineinander) – in Laufrichtung höchstens so
      // schnell wie er (+0,25 m/s); seitlich bleibt frei, so gleiten sie an ihm vorbei
      // nur am Opfer (bis DAEMPF_R m): in einer Tür oder Gasse schiebt das Nachdrängen die Vorderen durch (Probe hordeneng, haus1: mit
      // Dämpfen überall kamen 45 statt 62 von 100 ans Opfer)
      if (zaehlen && vorn && dicht >= HORDE_AB && !Horde.hordeOhne.has('daempfen') && !flieht && z.sturm !== 2 && z.zustand !== Z.ANGRIFF && z.opfer >= 0
        && lebende.some((b) => b.id === z.opfer && Math.abs(b.x - z.x) < DAEMPF_R && Math.abs(b.y - z.y) < DAEMPF_R)) {
        const along = z.vx * hx + z.vy * hy, max = Math.max(0, vornV) + 0.2 + Math.max(0, vorn - 0.55) * DAEMPF;
        if (along > max) { z.vx -= hx * (along - max); z.vy -= hy * (along - max); }
      }
      const vorX = z.x, vorY = z.y;
      // 20.12.: Hinterhalt-Ausbruch – springt über Möbel bis 1,25 m (Theke, Tisch); vorher saß er hinter der Theke fest
      // (`notizen/lauerbild.cjs`: Ausbruch auf 3,2 m, in 4 s keinen Zentimeter näher). Wände halten weiter.
      const hecht = z.ausbruchBis !== undefined && this.zeit < z.ausbruchBis + 1.5 ? HECHT_HOCH : 0;
      this.welt.schieben(z, z.vx * zdt, z.vy * zdt, A.radius, z.z, -1, hecht);
      if (hecht === 0) this.welt.kistenSchieben(z, A.radius, z.z, 0.05);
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
        const ax = z.x - n.x, ay = z.y - n.y;
        if (ax >= NAH_R || ax <= -NAH_R || ay >= NAH_R || ay <= -NAH_R) continue;
        const a = Math.hypot(ax, ay);
        const ab = ABSTAND + A.radius + artVon(n).radius - 2 * RADIUS;
        if (a >= ab || Math.abs(n.z - z.z) >= 1.5) continue;
        // 23.12.: genau aufeinander (vorher `a > 0.01`: solche Paare trennte nichts mehr, min. 0,00 m in der Probe haus1/100) – Richtung aus der Nummer
        if (a > 0.01) this.welt.schieben(z, (ax / a) * (ab - a) * 0.5, (ay / a) * (ab - a) * 0.5, A.radius, z.z);
        else { const w = z.id * 2.4; this.welt.schieben(z, Math.sin(w) * ab * 0.5, Math.cos(w) * ab * 0.5, A.radius, z.z); }
      }
      // nicht in Spieler hineinstehen
      if (naechste < 8) for (const b of lebende) {
        const ax = z.x - b.x, ay = z.y - b.y, a = Math.hypot(ax, ay);
        const kp = KOERPER + A.radius - RADIUS;
        if (a > 0.01 && a < kp && Math.abs(b.z - z.z) < 1.5) this.welt.schieben(z, (ax / a) * (kp - a), (ay / a) * (kp - a), A.radius, z.z);
      }
      if (wach) {
        const h = this.hordenZustand(z), wx = (z.x - vorX) / zdt, wy = (z.y - vorY) / zdt, k = Math.min(1, zdt * 5), kv = Math.min(1, zdt * 3.3);
        h.tempo += (Math.hypot(wx, wy) - h.tempo) * k; h.wegX += (wx - h.wegX) * kv; h.wegY += (wy - h.wegY) * kv;
      }
      z.z = this.hoehe(z.x, z.y);
      // 20.12.: beim Ausbruch über Möbel sichtbar hochspringen (nur fürs Bild: Zeile meldet z + hub)
      if (hecht || z.hub) { const ziel = hecht ? Math.max(0, this.welt.moebelOben(z.x, z.y, A.radius + 0.15, z.z, HECHT_HOCH) - z.z) : 0; z.hub = (z.hub ?? 0) + (ziel - (z.hub ?? 0)) * Math.min(1, zdt * 14); if (z.hub < 0.02 && !ziel) z.hub = 0; }

      // Angriff
      if (z.opfer >= 0) {
        const b = lebende.find((x) => x.id === z.opfer) ?? (liegende.length && z.heimX === undefined /* Wächter und Riese lassen Liegende liegen, wie in denken() */ ? liegende.find((x) => x.id === z.opfer) : undefined);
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
    if (Horde.hordeAn && !Horde.hordeOhne.has('trennen')) this.trennen(dt, lebende);
    this.laermQuellen.length = 0;
    if (this.schreie.length && this.schreie[0].bis <= this.zeit) this.schreie = this.schreie.filter((s) => s.bis > this.zeit);
    if (this.rudel.length && this.rudel[0].bis <= this.zeit) this.rudel = this.rudel.filter((s) => s.bis > this.zeit);
    if (this.mitreissen.length && this.mitreissen[0].bis <= this.zeit) this.mitreissen = this.mitreissen.filter((s) => s.bis > this.zeit);
    if (this.lagen.size > 16) this.lagen.clear();
    return treffer;
  }

  /** 23.12. (Probe haus1/100: 11,5 Paare unter 0,45 m, engstes 0,00 m): im Gedränge schiebt das Nachdrängen stärker als das halbe Auseinanderschieben
   *  je Zombie in `schritt`. Darum am Ende des Takts zwei Durchgänge nur für die Dichtstehenden (ab HORDE_AB Nachbarn): jedes Paar rückt je zur Hälfte
   *  auseinander, wer an der Wand steht, bleibt dort und der andere gibt im zweiten Durchgang nach. Einzelne und kleine Gruppen bleiben unberührt. */
  private trennen(dt: number, lebende: Beute[]) {
    const eng = this.engListe; eng.length = 0;
    for (const z of this.zombies) if (z.zustand !== Z.TOT && z.zustand !== Z.DOESEN && z.sturm !== 2 && (this.hz.get(z.id)?.dicht ?? 0) >= HORDE_AB) eng.push(z);
    for (let q = 0; q < 2 && eng.length; q++) for (const z of eng) {
      const r = artVon(z).radius; let sx = 0, sy = 0;
      for (const n of this.nachbarn(z)) {
        const ax = z.x - n.x, ay = z.y - n.y, ab = TRENN_ABSTAND + r + artVon(n).radius - 2 * RADIUS;
        if (ax >= ab || ax <= -ab || ay >= ab || ay <= -ab || n.zustand === Z.TOT || Math.abs(n.z - z.z) >= 1.5) continue;
        const a = Math.hypot(ax, ay);
        if (a > ab - 0.02 || a <= 0.01) continue;
        sx += (ax / a) * (ab - a) * TRENN; sy += (ay / a) * (ab - a) * TRENN;
      }
      const s = Math.hypot(sx, sy); if (s < 0.005) continue;
      const k = Math.min(1, 0.12 / s), vx = z.x, vy = z.y;
      this.welt.schieben(z, sx * k, sy * k, r, z.z);
      const kp = KOERPER + r - RADIUS;
      for (const b of lebende) {
        const ax = z.x - b.x, ay = z.y - b.y, a = Math.hypot(ax, ay);
        if (a > 0.01 && a < kp && Math.abs(b.z - z.z) < 1.5) this.welt.schieben(z, (ax / a) * (kp - a), (ay / a) * (kp - a), r, z.z);
      }
      const h = this.hz.get(z.id)!, g = Math.min(1, dt * 3.3) / dt; h.wegX += (z.x - vx) * g; h.wegY += (z.y - vy) * g;
      z.z = this.hoehe(z.x, z.y);
    }
  }
  private engListe: Zombie[] = [];

  /** Opfer im Haus, keine Spur zu sehen (13.12.): offene Tür in der Nähe des Opfers suchen, deren Außenseite der Zombie sieht
   *  und von deren Innenseite das Opfer zu sehen ist – erst vor die Tür, dann hindurch. Liegt die Tür um eine Ecke, erst zu einem
   *  Zwischenpunkt (4 oder 8 m), von dem aus sie zu sehen ist. Keine echte Wegsuche um mehrere Ecken. */
  /** 23.12. horde: im Gedränge zählt jeder, der vor dem Eingang schon näher dran wartet (über TUER_VOLL), als TUER_STAU m Umweg –
   *  die Hinteren nehmen dann einen anderen Eingang (Tür, offenes Fenster). Findet er so keinen, false (kein Straßenweg) */
  private tuerWeg(z: Zombie, b: Beute, horde = false): boolean {
    let ziel: [number, number] | null = null, beste = Infinity;
    const h = z.z + 1.2;
    for (const t of this.welt.tuerenIm(b.x - 20, b.y - 20, b.x + 20, b.y + 20)) {
      const s = (z.x - t.x) * t.nx + (z.y - t.y) * t.ny >= 0 ? 0.7 : -0.7;
      const vx = t.x + t.nx * s, vy = t.y + t.ny * s, hx = t.x - t.nx * s, hy = t.y - t.ny * s;
      const dv = Math.hypot(vx - z.x, vy - z.y), nah = dv < 0.8;
      let weg = dv + Math.hypot(b.x - hx, b.y - hy);
      if (horde && !nah) weg += Math.max(0, this.vorDerTuer(t.x + t.nx * s * 2, t.y + t.ny * s * 2, z, Math.hypot(t.x + t.nx * s * 2 - z.x, t.y + t.ny * s * 2 - z.y)) - TUER_VOLL) * TUER_STAU;
      // horde: auch Eingänge, hinter denen nur Trennwände/Möbel bis zum Opfer stehen (selbes Haus; drinnen führt der Möbelweg weiter)
      let innen = true;
      if (horde && weg + 3 < beste && weg + 3 <= 40 && this.welt.strahl(hx, hy, b.x, b.y, h) < 1) { innen = false; weg += 3; }
      if (weg >= beste || weg > 40) continue;
      if ((innen ? this.welt.strahl(hx, hy, b.x, b.y, h) : this.welt.strahl(hx, hy, b.x, b.y, h, -1, true)) < 1 || this.welt.strahl(vx, vy, hx, hy, h) < 1) continue;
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
    if (ziel) { z.zielX = ziel[0]; z.zielY = ziel[1]; return true; }
    if (!horde) this.strassenWeg(z, b);
    return false;
  }

  /** Zombies (außer z) im Umkreis TUER_R um einen Punkt vor einem Eingang, die näher dran sind als z (d = Abstand von z) */
  private vorDerTuer(x: number, y: number, z: Zombie, d: number) {
    let n = 0;
    for (const q of this.umkreis(x, y, TUER_R)) {
      if (q === z || Math.abs(q.z - z.z) > 1.5) continue;
      const a = Math.hypot(q.x - x, q.y - y);
      if (a < TUER_R && a < d) n++;
    }
    return n;
  }

  /** andere lebende Zombies im Umkreis HORDE_R (aus dem Raster) */
  private dichte(z: Zombie) {
    let n = 0;
    for (const q of this.nachbarn(z)) if (Math.abs(q.x - z.x) < HORDE_R && Math.abs(q.y - z.y) < HORDE_R && Math.hypot(q.x - z.x, q.y - z.y) < HORDE_R) n++;
    return n;
  }

  /** lebende Zombies in den Rasterzellen um (x, y) bis r */
  private *umkreis(x: number, y: number, r: number) {
    const i0 = Math.floor((x - r) / 2), i1 = Math.floor((x + r) / 2), j0 = Math.floor((y - r) / 2), j1 = Math.floor((y + r) / 2);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const c = this.raster.get((i + 4096) * 8192 + j + 4096); if (c) yield* c; }
  }

  /** Lage ums Opfer in diesem Takt (einmal gezählt) */
  private lage(b: Beute): RingLage {
    let l = this.lagen.get(b.id);
    if (!l) { l = new RingLage(); this.lagen.set(b.id, l); }
    if (l.zeit !== this.zeit) lageZaehlen(l, b.x, b.y, b.z, this.umkreis(b.x, b.y, 7), Z.TOT, this.zeit);
    return l;
  }

  /** 23.12. Einkreisen nach freien Plätzen (nur wenn ums Opfer mehr als HORDE_AB stehen oder er selbst im Gedränge ist):
   *  nah dran einen freien Platz im inneren Ring nehmen (außen herum hingehen) oder dahinter warten, bis vorn einer fällt;
   *  weiter weg den wenig belegten Sektor anlaufen. true = Ziel gesetzt */
  private hordeZiel(z: Zombie, b: Beute, bd: number): boolean {
    if (Math.abs(b.z - z.z) > 1.5) return false;
    const l = this.lage(b), hz = this.hordenZustand(z);
    if (l.nah <= HORDE_AB && hz.dicht < HORDE_AB) return false;
    const knie = z.z + 0.45, w0 = Math.atan2(z.x - b.x, z.y - b.y);
    const frei = (fx: number, fy: number) => this.welt.strahl(z.x, z.y, fx, fy, knie) >= 1 && this.welt.strahl(fx, fy, b.x, b.y, knie) >= 1;
    if (bd < (RING_INNEN + RING_AUSSEN) / 2) return false; // schon im inneren Ring: wie bisher aufs Opfer
    if (bd < RING_AUSSEN + 1.2) {
      if (Horde.hordeOhne.has('ring')) return false;
      for (const w of freiePlaetze(l, w0, z.id)) {
        const dw = winkelDiff(w, w0), um = Math.abs(dw) > 0.6;
        const zw = um ? w0 + Math.sign(dw) * 0.6 : w, r = um ? Math.max(bd, RING_AUSSEN) : RING_INNEN;
        const fx = b.x + Math.sin(zw) * r, fy = b.y + Math.cos(zw) * r;
        if (!frei(fx, fy)) continue;
        z.zielX = fx; z.zielY = fy; hz.ring = true;
        l.innen.push({ w, id: z.id }); l.innen.sort((p, q) => p.w - q.w);
        return true;
      }
      // kein Platz frei: dicht dahinter warten statt zu drücken; fällt vorn einer, wird sein Platz frei und der Nächste rückt nach
      if (Horde.hordeOhne.has('warten')) return false;
      const fx = b.x + Math.sin(w0) * RING_AUSSEN, fy = b.y + Math.cos(w0) * RING_AUSSEN;
      if (!frei(fx, fy)) return false;
      z.zielX = fx; z.zielY = fy; hz.ring = true;
      return true;
    }
    if (Horde.hordeOhne.has('anlauf')) return false;
    for (const w of anlaufWinkel(l, w0)) {
      const dw = winkelDiff(w, w0), zw = w0 + Math.max(-0.8, Math.min(0.8, dw)), r = Math.max(RING_AUSSEN, bd * 0.6);
      const fx = b.x + Math.sin(zw) * r, fy = b.y + Math.cos(zw) * r;
      if (!frei(fx, fy)) continue;
      if (Number.isNaN(hz.anlauf) || sektorVon(hz.anlauf) !== sektorVon(w)) vormerken(l, w);
      hz.anlauf = w; z.zielX = fx; z.zielY = fy;
      return true;
    }
    return false;
  }

  /** 23.12. Stau im Gedränge: STAU_ZEIT s kaum vorangekommen, obwohl das Ziel noch weg ist → Wegsuche um Wände, Möbel und die
   *  anderen Zombies herum (Lücke, andere Tür, Umweg); ohne Weg seitlich zur freieren Seite ausweichen */
  private stauPruefen(z: Zombie, lebende: Beute[]) {
    const hz = this.hz.get(z.id);
    if (!hz || hz.dicht < HORDE_AB) { if (hz) hz.stauT = NaN; return; }
    if (Number.isNaN(hz.stauT) || Math.hypot(z.x - hz.stauX, z.y - hz.stauY) >= STAU_WEG) { hz.stauX = z.x; hz.stauY = z.y; hz.stauT = this.zeit; return; }
    if (this.zeit - hz.stauT < STAU_ZEIT) return;
    hz.stauX = z.x; hz.stauY = z.y; hz.stauT = this.zeit;
    const dx = z.zielX - z.x, dy = z.zielY - z.y, d = Math.hypot(dx, dy);
    if (d < 0.6) return; // am Ziel (wartet hinter dem Ring)
    const b = z.opfer >= 0 ? lebende.find((q) => q.id === z.opfer) : undefined;
    // am Opfer (unter 3 m oder frei zu sehen bis 9 m) regeln das Ring und Anlauf: dort staut sich der Pulk ums Opfer, kein Weg hilft
    if (b) { const bd = Math.hypot(b.x - z.x, b.y - z.y); if (bd < 3 || (bd < 9 && Math.abs(b.z - z.z) < 1.5 && this.welt.strahl(z.x, z.y, b.x, b.y, z.z + 0.45) >= 1)) return; }
    if (z.umweg && this.zeit < hz.stauBis) return;
    if (this.stauFrei > 0 && this.zeit >= hz.stauBis) {
      this.stauFrei--; hz.stauBis = this.zeit + 1.5;
      const k = Math.min(1, 12 / d), tx = z.x + dx * k, ty = z.y + dy * k;
      const p = stauWeg(this.welt, z.x, z.y, z.z, tx, ty, (x0, y0, g, w, h, kosten) => {
        for (const q of this.umkreis((x0 + x0 + w * g) / 2, (y0 + y0 + h * g) / 2, Math.max(w, h) * g * 0.75)) {
          if (q === z) continue;
          const i = Math.floor((q.x - x0) / g), j = Math.floor((q.y - y0) / g);
          if (i >= 0 && j >= 0 && i < w && j < h) kosten[j * w + i] += 3;
        }
      });
      if (p && Math.hypot(p[0] - z.x, p[1] - z.y) > 0.4) { z.umweg = { x: p[0], y: p[1], bis: this.zeit + 1.5 }; return; }
    }
    // seitlich zur freieren Seite
    const ux = dx / d, uy = dy / d;
    let seite = 0;
    for (const n of this.nachbarn(z)) seite += (n.x - z.x) * uy - (n.y - z.y) * ux;
    const sg = seite > 0 ? -1 : 1, knie = z.z + 0.45;
    for (const q of [1.2, -1.2]) {
      const px = z.x + uy * q * sg + ux * 0.4, py = z.y - ux * q * sg + uy * 0.4;
      if (this.welt.strahl(z.x, z.y, px, py, knie) >= 1) { z.umweg = { x: px, y: py, bis: this.zeit + 1 }; return; }
    }
  }

  /** 23.12. (Online-Test: nachts liefen 8 von 81 Zombies 35 s auf der Stelle): ein Suchender ohne Opfer kommt FEST_ZEIT s nicht voran, weil sein
   *  Ziel (Lärm hinter einer Hauswand) oder der nächste Punkt seiner Straßenroute verstellt ist. Zweimal sucht er einen Weg auf dem Raster,
   *  hilft das nicht, gibt er auf und döst. Ein Dösender bleibt gleich stehen. Nicht festgelaufen ist, wer am Ziel wartet, an einer
   *  geschlossenen Tür oder Barrikade schlägt oder hinter einem ansteht, der näher am Ziel ist. */
  private festPruefen(z: Zombie) {
    const doest = z.zustand === Z.DOESEN;
    if ((!doest && z.zustand !== Z.SUCHEN) || z.opfer >= 0) { const h = this.hz.get(z.id); if (h) { h.festT = NaN; h.festMal = 0; } return; }
    const h = this.hordenZustand(z), d = Math.hypot(z.zielX - z.x, z.zielY - z.y);
    const neu = () => { h.festX = z.x; h.festY = z.y; h.festT = this.zeit; };
    if (d < 1) { h.festT = NaN; return; }
    if (Number.isNaN(h.festT)) { neu(); return; }
    if (Math.hypot(z.x - h.festX, z.y - h.festY) >= FEST_WEG) { neu(); h.festMal = 0; return; }
    if (this.zeit - h.festT < FEST_ZEIT) return;
    if (doest) { z.zielX = z.x; z.zielY = z.y; h.festT = NaN; return; }
    if (this.welt.tuerenIm(z.x - 2.5, z.y - 2.5, z.x + 2.5, z.y + 2.5).some((t) => t.zu)) { neu(); return; }
    for (const n of this.nachbarn(z)) {
      if (n.zustand === Z.DOESEN || Math.hypot(n.x - z.x, n.y - z.y) > 1.3 + artVon(z).radius) continue;
      if (Math.hypot(n.x - z.zielX, n.y - z.zielY) < d - 0.3 && Math.hypot(n.zielX - z.zielX, n.zielY - z.zielY) < 8) { neu(); return; }
    }
    // Wächter und Riese auf dem Heimweg geben ihren Platz nicht auf, suchen aber einen Weg
    const sw = this.suchWege.get(z.id), tx = z.heimX ?? sw?.x ?? z.zielX, ty = z.heimY ?? sw?.y ?? z.zielY;
    if (h.festMal < 2) {
      if (this.routenFrei <= 0) return; // nächstes Denken
      this.routenFrei = 0; h.festMal++; neu();
      const p = this.rasterWeg(z.x, z.y, tx, ty);
      if (p) { z.umweg = undefined; this.suchWege.set(z.id, { punkte: p.map(([x, y]) => ({ x, y })), x: tx, y: ty, eng: true }); return; }
    }
    if (z.heimX !== undefined) { neu(); h.festMal = 0; return; }
    this.suchWege.delete(z.id); z.umweg = undefined; z.zustand = Z.DOESEN; z.zielX = z.x; z.zielY = z.y; h.festT = NaN; h.festMal = 0;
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
        // 22.12.: Versteck mit mehreren Eingängen – jeder Zombie hat seinen Lieblingseingang (fest aus der Nummer), aufgebrochene ziehen
        const wehr = this.welt.verteidigt(t.haus);
        if (!wehr && this.welt.strahl(hx, hy, b.x, b.y, h) < 1) continue;
        // Türen, deren Vorplatz man vom nächsten Straßenknoten aus sieht, deutlich bevorzugen (sonst liegt die Tür oft in einem Hof)
        const nk = W.naechster(vx, vy), sichtbar = nk >= 0 && this.welt.strahl(W.x[nk], W.y[nk], vx, vy, h) >= 1;
        const d = Math.hypot(b.x - hx, b.y - hy) + 0.3 * Math.hypot(vx - z.x, vy - z.y) + (sichtbar || wehr ? 0 : 25) + (wehr ? 30 * (((z.id * 7 + t.nr * 13) % 17) / 17) - (t.zu ? 0 : 8) : 0);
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

  private denken(z: Zombie, beute: Beute[], liegende: Beute[] = []) {
    // 1. Sieht er jemanden?
    let bester: Beute | null = null, bd = Infinity;
    for (const b of beute) {
      const d = Math.hypot(b.x - z.x, b.y - z.y);
      // Rennen und Springen hört man
      const hoert = d < (b.tempo > 5 ? 16 : b.tempo > 0.5 ? 6 : 2.5);
      if (z.lauer && d > LAUER_NAH) continue; // Hinterhalt: wartet, bis die Beute nah genug ist
      if (d < bd && (hoert || this.sieht(z, b))) { bd = d; bester = b; }
    }
    // 1a. 23.12.: kein Stehender in Sicht – ein Liegender in der Nähe (Blut riecht er bis 3 m auch hinter sich)
    if (!bester && !z.lauer && z.heimX === undefined) for (const b of liegende) {
      const d = Math.hypot(b.x - z.x, b.y - z.y);
      if (d < bd && d < LIEGEND_WEITE && Math.abs(b.z - z.z) < 1.5 && (d < 3 || this.sieht(z, b))) { bd = d; bester = b; }
    }
    if (bester) {
      if (z.lauer) { z.lauer = false; z.ausbruchBis = this.zeit + AUSBRUCH; }
      if (z.art === SCHREIER && !this.geschrien.has(z.id)) { this.geschrien.add(z.id); this.schreie.push({ x: z.x, y: z.y, bis: this.zeit + 1.5 }); }
      if (z.art === LAEUFER && z.opfer !== bester.id && Horde.rudelAn) this.rudel.push({ x: z.x, y: z.y, opfer: bester.id, ox: bester.x, oy: bester.y, bis: this.zeit + 1 });
      // 23.12.: Mitreißen – wer in einer dichten Gruppe etwas entdeckt, zieht die Nachbarn mit (nicht, wer selbst mitgerissen wurde)
      // (Dichte hier frisch aus dem Raster: dösende Zombies zählen sie im Takt nicht mit)
      if (Horde.hordeAn && z.opfer !== bester.id && !((this.hz.get(z.id)?.mitBis ?? 0) > this.zeit) && this.dichte(z) >= HORDE_AB)
        this.mitreissen.push({ x: z.x, y: z.y, z: z.z, opfer: bester.id, ox: bester.x, oy: bester.y, ab: this.zeit, bis: this.zeit + MITREISS_VERZUG + MITREISS_STREU + MITREISS_DAUER, von: z.id });
      if (Horde.hordeAn) this.hordenZustand(z).ring = false;
      z.opfer = bester.id; z.zuletztGesehen = this.zeit; z.zielX = bester.x; z.zielY = bester.y; this.suchWege.delete(z.id);
      // 13.12.: nur gehört, Wand dazwischen (Trennwand, Hauswand) – nicht stur gegen die Wand laufen, sondern zum jüngsten Spurpunkt,
      // den er sehen kann (meist die Türlücke, durch die das Opfer gegangen ist); vorher klebten Zombies an Trennwänden
      // 20.12.: steht nur ein Möbel dazwischen (Regal, Schrank), direkt aufs Opfer zu – der Umweg (umwegPruefen) führt drumherum
      if (bd > 1.2 && this.welt.strahl(z.x, z.y, bester.x, bester.y, z.z + 1.2) < 1 && !this.nurMoebel(z, bester.x, bester.y)) {
        // 23.12.: im Gedränge den Eingang nach Last wählen (der Spur nach gingen alle durch dieselbe Tür)
        let spur = Horde.hordeAn && !Horde.hordeOhne.has('tuer') && this.hordenZustand(z).dicht >= HORDE_AB && this.tuerWeg(z, bester, true);
        for (let i = bester.spur.length - 1, n = 0; i >= 0 && n < 16; i--, n++) {
          const p = bester.spur[i];
          if (Math.hypot(p.x - z.x, p.y - z.y) > 0.6 && this.welt.strahl(z.x, z.y, p.x, p.y, z.z + 1.2) >= 1) { z.zielX = p.x; z.zielY = p.y; spur = true; break; }
        }
        if (!spur) this.tuerWeg(z, bester);
      }
      if (Horde.hordeAn && z.zielX === bester.x && z.zielY === bester.y && bd < 30 && z.art !== RIESE && z.heimX === undefined && this.hordeZiel(z, bester, bd)) {
        // Ziel steht (Ring oder Anlaufsektor)
      } else
      // 20.12. (Probe flanke.ts: ein Pulk aus einer Richtung kam in einer Reihe an, Ankunftswinkel 35° gestreut, 0 % von der Seite):
      // einkreisen – je nach Spur (aus der id) zielt er auf einen Punkt seitlich versetzt; weil der Punkt mit dem Abstand schrumpft,
      // läuft er eine Spirale und kommt von der Seite/schräg hinten an. Nur bei freiem Weg, nicht der Riese/Wächter (heimX)
      if (z.zielX === bester.x && z.zielY === bester.y && bd > 3 && bd < 30 && z.art !== RIESE && z.heimX === undefined) {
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
        if (Horde.hordeAn) this.hordenZustand(z).ring = false;
        let spur = Horde.hordeAn && !Horde.hordeOhne.has('tuer') && this.hordenZustand(z).dicht >= HORDE_AB && this.welt.strahl(z.x, z.y, b.x, b.y, z.z + 1.2) < 1 && !this.nurMoebel(z, b.x, b.y) && this.tuerWeg(z, b, true);
        if (!spur) for (let i = b.spur.length - 1, n = 0; i >= 0 && n < 12; i -= 2, n++) {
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
      // 21.12.: sonst standen sie nach dem Tod des Opfers ewig bei der Leiche. 23.12.: auch aus dem ANGRIFF – ohne Opfer holt ihn sonst
      // nichts mehr heraus (fiel das Opfer genau vor dem Denken um, hing jeder zehnte; Wächter und Riese am Liegenden immer)
      if (z.zustand === Z.JAGEN || z.zustand === Z.ANGRIFF) { z.zustand = Z.SUCHEN; z.wachZeit = this.zeit; }
    }
    if (Horde.hordeAn) { const h = this.hz.get(z.id); if (h) h.ring = false; }
    // 2a0. 23.12.: Mitreißen – ein Nachbar in der dichten Gruppe hat etwas entdeckt; nach kurzer Zeit (je Zombie gestreut) hinterher
    if (Horde.hordeAn && !Horde.hordeOhne.has('mitreissen') && this.mitreissen.length && !z.lauer && z.heimX === undefined) for (const r of this.mitreissen) {
      if (r.von === z.id || r.bis <= this.zeit || this.zeit < r.ab + MITREISS_VERZUG + (((z.id * 37) % 10) / 10) * MITREISS_STREU) continue;
      if (Math.hypot(r.x - z.x, r.y - z.y) > MITREISS_WEITE || Math.abs(r.z - z.z) > 1.5 || this.welt.strahl(z.x, z.y, r.x, r.y, z.z + 1.2) < 1) continue;
      z.opfer = r.opfer; z.zuletztGesehen = this.zeit; z.zielX = r.ox; z.zielY = r.oy; z.zustand = Z.JAGEN; z.wachZeit = this.zeit; this.hordenZustand(z).mitBis = this.zeit + MITREISS_SPERRE; this.suchWege.delete(z.id);
      return;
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
      // Rasterweg: Punkt für Punkt – der Blickstrahl ist dünner als der Körper und geht über Mauern, die Abkürzung führte wieder an dieselbe Ecke
      const h = z.z + (sw.eng ? 0.5 : 1.2), P = sw.punkte;
      if ((!sw.eng || P.length < 3) && this.welt.strahl(z.x, z.y, sw.x, sw.y, h) >= 1 || !P.length) { z.zielX = sw.x; z.zielY = sw.y; this.suchWege.delete(z.id); z.wachZeit = this.zeit; return; }
      let i = Math.min(P.length - 1, sw.eng ? 3 : 12);
      for (; i > 0; i--) if (this.welt.strahl(z.x, z.y, P[i]!.x, P[i]!.y, h) >= 1) break;
      if (i > 0) P.splice(0, i);
      if (Math.hypot(P[0]!.x - z.x, P[0]!.y - z.y) < 1.2) P.shift();
      const k = P[0] ?? sw; z.zielX = k.x; z.zielY = k.y;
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
    return Math.hypot(x - z.x, y - z.y) < 12 && this.welt.strahl(z.x, z.y, x, y, z.z + 0.45, -1, true) >= 1;
  }

  private umwegPruefen(z: Zombie) {
    if (z.umweg) return;
    const dx = z.zielX - z.x, dy = z.zielY - z.y, d = Math.hypot(dx, dy);
    if (d < 1 || d > 25) return;
    const knie = z.z + 0.45, f = this.welt.strahl(z.x, z.y, z.zielX, z.zielY, knie);
    // 20.12. (Probe regal.ts: hinter Regalen/Schränken 1,3–2,6 m kamen nur 30 % in 12 s an): auch wenn die Brust verstellt ist,
    // solange nur Möbel dazwischen stehen (keine Wand/Barrikade)
    if (f >= 1 || f * d > 8) return;
    if (this.welt.strahl(z.x, z.y, z.zielX, z.zielY, z.z + 1.3) < 1 && (this.welt.strahl(z.x, z.y, z.zielX, z.zielY, knie, -1, true) < 1)) return;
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
    if (d < 11 && this.rasterFrei > 0 && this.zeit > (z.rasterBis ?? 0)) {
      z.rasterBis = this.zeit + 1.2; this.rasterFrei--;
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

  /** andere lebende Zombies in den neun Rasterzellen um z. Die Liste gehört der Horde und gilt nur bis zum nächsten Aufruf – nicht
   *  verschachteln. 23.12. (hordenjagd.ts): vorher ein Generator; der kostete bei jagenden Zombies rund ein Fünftel der Rechenzeit */
  private nachbarn(z: Zombie): readonly Zombie[] {
    const aus = this.nachbarListe, cx = Math.floor(z.x / 2), cy = Math.floor(z.y / 2);
    let n = 0;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const c = this.raster.get((cx + i + 4096) * 8192 + cy + j + 4096);
      if (c) for (let k = 0; k < c.length; k++) { const q = c[k]!; if (q !== z) aus[n++] = q; }
    }
    aus.length = n;
    return aus;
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
  /** Tempo fürs Bild (m/s): nie mehr als gewollt und nie mehr als wirklich vorangekommen. 23.12.: in der Horde zählt der geglättete Weg-VEKTOR –
   *  die Strecke je Takt enthält auch das Hin und Her zwischen Vorder- und Hintermann, damit liefen Eingekeilte im Bild auf der Stelle */
  private zeigTempo(z: Zombie) {
    const v = Math.hypot(z.vx, z.vy), h = this.hz.get(z.id);
    if (!h) return v;
    return Math.min(v, h.tempo, h.dicht >= 2 ? Math.hypot(h.wegX, h.wegY) : Infinity);
  }
  /** Zombies im Umkreis als ganze Zahlen (Zeile mal ZOMBIE_STUFEN): Grundlage für zeilenUm und zeilenNeu */
  private *gerundetUm(x: number, y: number, r: number) {
    for (const z of this.zombies) {
      if (Math.abs(z.x - x) > r || Math.abs(z.y - y) > r) continue;
      if (z.zustand === Z.TOT && this.zeit - z.totZeit > 15) continue;
      yield [z.id, Math.round(z.x * 100), Math.round(z.y * 100), Math.round((z.z + (z.hub ?? 0)) * 100), Math.round(z.blick * 100),
        Math.round(this.zeigTempo(z) * 10), z.zustand, z.art ?? 0, this.merkmale(z)];
    }
  }
  zeilenUm(x: number, y: number, r = 140): ZombieZeile[] {
    const aus: ZombieZeile[] = [];
    for (const q of this.gerundetUm(x, y, r)) aus.push(zeileAus(q));
    return aus;
  }
  /** 23.12. (Last, `vollerserver.mjs`): wie zeilenUm, aber je Verbindung nur, was sich seit der letzten Meldung geändert hat.
   *  Neue Zombies (und ein anderer unter derselben Nummer) kommen als ganze Zeile in z, bewegte als Differenz in zd,
   *  weggefallene (aus der Reichweite oder 15 s tot) als Nummer in zr. zb = Takt der Meldung, auf der das aufbaut.
   *  Ohne Gedächtnis (neue Verbindung, Runde, Lücke beim Empfänger) kommt alles in z und zb fehlt.
   *  Verlustfrei: der Empfänger (ZombieEmpfang) hat danach genau die Zeilen von zeilenUm. */
  zeilenNeu(x: number, y: number, g: ZombieGedaechtnis, tick: number, r = 140): ZombieNeues {
    const voll = g.tick < 0, z: ZombieZeile[] = [], zd: number[][] = [], zr: number[] = [];
    if (voll) g.zeilen.clear();
    g.runde++;
    for (const q of this.gerundetUm(x, y, r)) {
      const a = g.zeilen.get(q[0]);
      if (!a || a.q[7] !== q[7]) { z.push(zeileAus(q)); g.zeilen.set(q[0], { q, runde: g.runde }); continue; }
      a.runde = g.runde;
      const d = [q[0], q[1] - a.q[1], q[2] - a.q[2], q[3] - a.q[3], q[4] - a.q[4], q[5] - a.q[5], q[6] - a.q[6], q[8] - a.q[8]];
      let n = d.length; while (n > 1 && d[n - 1] === 0) n--;
      if (n > 1) { d.length = n; zd.push(d); a.q = q; }
    }
    for (const [id, a] of g.zeilen) if (a.runde !== g.runde) { zr.push(id); g.zeilen.delete(id); }
    const zb = g.tick; g.tick = tick;
    return voll ? { z } : { z, ...(zd.length ? { zd } : {}), ...(zr.length ? { zr } : {}), zb };
  }
}

/** 23.12.: was eine Verbindung zuletzt von den Zombies bekommen hat (Server, je Verbindung; tick −1 = nichts, nächste Meldung ganz) */
export class ZombieGedaechtnis {
  tick = -1; runde = 0;
  zeilen = new Map<number, { q: number[]; runde: number }>();
  /** alles neu schicken (Lücke beim Empfänger, neue Runde) */
  vergessen() { this.tick = -1; }
}
/** Zombieteil einer Meldung „stand“ (23.12.): z ganze Zeilen; zd Differenzen [id, dx, dy, dz, dblick, dtempo, dzustand, dmerkmale]
 *  in Hundertstel (Tempo Zehntel), hinten fehlende Felder = 0, Art ändert sich nie per Differenz; zr weggefallene Nummern;
 *  zb Takt der Meldung, auf der zd/zr aufbauen – fehlt zb, ist z der ganze Stand */
export interface ZombieNeues { z: ZombieZeile[]; zd?: number[][]; zr?: number[]; zb?: number }
/** Bitte des Empfängers um den ganzen Stand nach einer Lücke (Client → Server) */
export const ZOMBIE_VOLL = 'zvoll';

const zeileAus = (q: number[]) => [q[0], q[1] / 100, q[2] / 100, q[3] / 100, q[4] / 100, q[5] / 10, q[6], q[7], ...(q[8] ? [q[8]] : [])] as ZombieZeile;
const zeileEin = (z: ZombieZeile) => [z[0], Math.round(z[1] * 100), Math.round(z[2] * 100), Math.round(z[3] * 100), Math.round(z[4] * 100), Math.round(z[5] * 10), z[6], z[7], z[8] ?? 0];

/** 23.12.: Gegenstück zu Horde.zeilenNeu beim Empfänger – setzt die Zeilen wieder zum ganzen Stand zusammen.
 *  Passt zb nicht zum zuletzt angewandten Takt (Meldung verpasst), bleibt der alte Stand stehen, bis der ganze kommt;
 *  bitte() wird dann einmal gerufen (der Client schickt ZOMBIE_VOLL). */
export class ZombieEmpfang {
  private zeilen = new Map<number, number[]>();
  private tick = -1;
  private liste: ZombieZeile[] = [];
  private wartet = false;
  constructor(private bitte: () => void = () => {}) {}
  /** neue Runde / neue Verbindung: bis zum nächsten ganzen Stand nichts annehmen */
  neu() { this.zeilen.clear(); this.liste = []; this.tick = -1; this.wartet = false; }
  stand(tick: number, n: ZombieNeues): ZombieZeile[] {
    if (n.zb === undefined) { this.zeilen.clear(); this.wartet = false; }
    else if (n.zb !== this.tick || this.wartet) {
      if (!this.wartet) { this.wartet = true; this.bitte(); }
      return this.liste;
    }
    for (const z of n.z ?? []) this.zeilen.set(z[0], zeileEin(z));
    for (const d of n.zd ?? []) {
      const q = this.zeilen.get(d[0]); if (!q) continue;
      for (let i = 1; i < d.length; i++) q[i < 7 ? i : 8] += d[i];
    }
    for (const id of n.zr ?? []) this.zeilen.delete(id);
    this.tick = tick;
    this.liste = [...this.zeilen.values()].map(zeileAus);
    return this.liste;
  }
}
const rk = (x: number, y: number) => (Math.floor(x / 2) + 4096) * 8192 + Math.floor(y / 2) + 4096;
