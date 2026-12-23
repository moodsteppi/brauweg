/**
 * Der Lernraum: einmal ziehen, einmal verstecken, einmal schenken. Ein kleiner eigener Ablauf statt einer
 * echten Runde, weil hier nichts schiefgehen darf: kein Alien greift zu, keine Uhr bis zum Abend, keine
 * Wünsche zur Wahl. Bewegung und Kollision kommen aus dem Kern, damit sich die Figur genau so anfühlt wie
 * im Spiel. Heraus kommen dieselben Sichten, die sonst der Server schickt; Szene und Eingabe merken nichts.
 */
import { darfLaufen, Eingabepuffer, laufen, nachziehen, tempoVon, umfeldVon, verschieben } from '@brauweg/schuhkarton-kern/bewegung';
import { grundflaeche, hausGrenzen, HAUS, klemme, kreisGegenRechteck, ueberlappen, umfeldFuer } from '@brauweg/schuhkarton-kern/haus';
import type { Aktion, GeschenkArt, MenschSicht, MoebelSicht, Punkt, Punkt3, Rechteck, Sicht, WunschArt } from '@brauweg/schuhkarton-kern/typen';
import { ALIEN, DT, EINRICHTUNG, MENSCH, MOEBEL, STARTPLAETZE, WUENSCHE, zahlenFuer } from '@brauweg/schuhkarton-kern/werte';

/** Länger dauert der Lernraum nie, in Sekunden. */
export const LERNZEIT = 60;
export const UEBUNGEN = ['ziehen', 'verstecken', 'schenken'] as const;
export type Uebung = (typeof UEBUNGEN)[number];

/** So weit muss ein Möbel rutschen, damit das Ziehen als verstanden gilt (Meter). */
const ZIEHWEG = 0.8;
/** So lange bleibt das Lob stehen, bevor es weitergeht. */
const LOBZEIT = 1.5;
/** So lange sucht das Alien nach der versteckten Figur. */
const SUCHZEIT = 2.2;
/** Aus dieser Höhe fällt das Geschenk. */
const FALLHOEHE = 1.6;
const FALLTEMPO = 5;
const WUNSCH: WunschArt = 'weich';

export interface Lernstand {
  /** Die laufende Übung; `fertig`, wenn alle drei geschafft sind oder die Zeit um ist. */
  uebung: Uebung | 'fertig';
  geschafft: number;
  /** Die Übung ist gelungen, gleich kommt die nächste. */
  lob: boolean;
  /** Ganze Sekunden bis zum Ende. */
  rest: number;
  /** Die Figur steht nah genug, damit der Knopf etwas tut. */
  bereit: boolean;
  zieht: boolean;
  versteckt: boolean;
  regalOffen: boolean;
  haeltGeschenk: boolean;
}

/** Abstand der Figurmitte zum Rand eines Rechtecks. */
const abstand = (p: Punkt, r: Rechteck): number =>
  Math.hypot(Math.max(0, Math.abs(p.x - r.x) - r.b / 2), Math.max(0, Math.abs(p.z - r.z) - r.t / 2));

const figur = (id: 0 | 1, ort: Punkt): MenschSicht => ({
  id, ort: 'haus', x: ort.x, y: 0, z: ort.z, winkel: 0, tempo: 0, zustand: 'steht', zeichen: null, traegt: null, zieht: null,
  zappeln: 0, unscharf: false, geheim: { versteckIn: null, material: [], kraftBis: 0 },
});

function ersteSicht(): Sicht {
  const zahlen = zahlenFuer(2), mitte = { x: HAUS.zimmerBreite / 2, z: HAUS.tiefe / 2 };
  return {
    takt: 0, zeit: 0, uhr: { phase: 'tag', tag: 1, rest: LERNZEIT, dauer: LERNZEIT },
    ich: { sitz: 1, rolle: 'mensch', mensch: 0, ack: 0 },
    sitze: [
      { nr: 0, rolle: 'alien', mensch: null, name: '', bot: true }, { nr: 1, rolle: 'mensch', mensch: 0, name: '', bot: false },
      { nr: 2, rolle: 'mensch', mensch: 1, name: '', bot: true },
    ],
    zimmer: 1,
    menschen: [figur(0, STARTPLAETZE[0])],
    moebel: EINRICHTUNG.filter((e) => e.x < HAUS.zimmerBreite).map((e, i): MoebelSicht => ({
      id: i + 1, art: e.art, x: e.x, y: 0, z: e.z, viertel: e.viertel ?? 0, zustand: 'normal', getragenVon: null,
      inDerHand: false, auf: null, verdecktVon: null, an: false, material: [],
    })),
    alien: {
      hand: { x: mitte.x, y: 5, z: 8 }, greift: false, haelt: null, blick: mitte, scharfRadius: ALIEN.scharfTag, drehung: 0,
      wach: true, lampe: false, schautWeg: false, waende: { vorn: 0, links: 0, rechts: 0 }, prueft: null, neigung: 0, becher: null, stimmung: 'ruhig',
    },
    wuensche: { gewaehlt: [WUNSCH], erfuellt: [false], geheim: { angebot: [WUNSCH], stimmen: {} } },
    wege: { turm: { stufen: [], ort: null, wand: 'rechts', seil: false, fertig: false }, tunnel: [], paket: { kiste: null, abholungUm: 0, insasse: null } },
    laerm: { pegel: 0, grob: [] },
    herzen: 0, brauchtHerzen: zahlen.brauchtHerzen, entkommen: 0, muessenEntkommen: zahlen.muessenEntkommen,
    blind: false, ereignisse: [], ergebnis: null, teile: {},
  };
}

export class Lernlauf {
  readonly s: Sicht = ersteSicht();
  private uebung: Uebung | 'fertig' = 'ziehen';
  private geschafft = 0;
  private lobBis = 0;
  private gezogen = 0;
  private suchtBis = 0;
  private handZiel: Punkt3 | null = null;
  private readonly puffer = new Eingabepuffer();

  get stand(): Lernstand {
    const { uebung, geschafft } = this, eigen = this.s.alien.eigen, ich = this.s.menschen[0]!;
    return {
      uebung, geschafft, lob: this.lobBis > 0, rest: Math.max(0, Math.ceil(LERNZEIT - this.s.zeit)),
      bereit: this.moeglich() !== undefined, zieht: ich.zieht !== null, versteckt: ich.zustand === 'versteckt', regalOffen: eigen?.regal.offen ?? false, haeltGeschenk: this.s.alien.haelt !== null,
    };
  }

  handeln(a: Aktion): void {
    const { s } = this, ich = s.menschen[0]!;
    if (this.uebung === 'fertig') return;
    if (s.ich.rolle === 'mensch') {
      if (a.art === 'laufen') this.puffer.lege(a.x, a.z, a.folge);
      else if (a.art === 'halten') { if (a.an) this.packen(); else this.loslassen(); }
      else if (a.art === 'benutzen' && this.uebung === 'verstecken' && ich.zustand !== 'versteckt') this.verstecken();
      return;
    }
    const { regal } = s.alien.eigen!;
    if (a.art === 'hand') this.handZiel = { x: a.x, y: a.y, z: a.z };
    else if (a.art === 'drehen') s.alien.drehung = a.winkel;
    else if (a.art === 'regal' && !s.alien.haelt && this.lobBis === 0) regal.offen = a.auf;
    else if (a.art === 'schenken' && regal.offen && WUENSCHE[WUNSCH].dinge.includes(a.ding)) {
      regal.offen = false;
      s.alien.haelt = { art: 'geschenk', ding: a.ding, wunsch: a.wunsch };
    }
  }

  /** Finger oder Maustaste losgelassen: Was die Hand hält, fällt ins Haus, wenn sie darüber ist. */
  ablegen(): void {
    const { alien, moebel } = this.s, h = alien.hand;
    if (alien.haelt?.art !== 'geschenk') return;
    if (h.x < -1 || h.x > HAUS.zimmerBreite + 1 || h.z < -1 || h.z > HAUS.tiefe + 1) return;
    const { ding } = alien.haelt;
    alien.haelt = null;
    moebel.push({
      id: Math.max(...moebel.map((m) => m.id)) + 1, art: ding, ...this.platzFuer(ding, h), y: FALLHOEHE, viertel: 0, zustand: 'normal',
      getragenVon: null, inDerHand: false, auf: null, verdecktVon: null, an: false,
    });
    this.s.herzen = 1;
    this.s.wuensche.erfuellt = [true];
    alien.stimmung = 'froh';
    for (const m of this.s.menschen) m.zustand = 'jubelt';
    this.gelungen();
  }

  /** Ein Takt (1/20 Sekunde). */
  schritt(): void {
    const { s } = this;
    if (this.uebung === 'fertig') return;
    s.takt++;
    s.zeit = s.takt * DT;
    s.uhr.rest = Math.max(0, LERNZEIT - s.zeit);
    if (s.ich.rolle === 'mensch') this.bewegeFigur(); else this.bewegeHand();
    for (const m of s.moebel) if (m.y > 0) m.y = Math.max(0, m.y - FALLTEMPO * DT);
    if (this.suchtBis > 0 && s.zeit >= this.suchtBis) { this.suchtBis = 0; s.alien.stimmung = 'traurig'; this.gelungen(); }
    if (this.lobBis > 0 && s.zeit >= this.lobBis) this.naechste();
    if (s.uhr.rest === 0) this.uebung = 'fertig';
    this.zeigeZiel();
  }

  // ------------------------------------------------------------ Ablauf

  private gelungen(): void {
    this.geschafft++;
    this.lobBis = this.s.zeit + LOBZEIT;
  }

  private naechste(): void {
    this.lobBis = 0;
    if (this.uebung === 'ziehen') { this.loslassen(); this.uebung = 'verstecken'; } else if (this.uebung === 'verstecken') this.wirdAlien(); else this.uebung = 'fertig';
  }

  private wirdAlien(): void {
    const { s } = this;
    this.uebung = 'schenken';
    s.ich = { sitz: 0, rolle: 'alien', mensch: null, ack: 0 };
    s.menschen = [figur(0, STARTPLAETZE[0]), figur(1, STARTPLAETZE[1])];
    // Was die Menschen für sich behalten, bekommt das Alien auch in einer echten Runde nicht zu sehen.
    for (const m of s.menschen) delete m.geheim;
    delete s.wuensche.geheim;
    s.alien.stimmung = 'ruhig';
    // Von Anfang an über dem Haus: Die Vorhersage übernimmt nur diesen Ort, danach führt sie die Hand selbst.
    // Sonst sähe man das Geschenk erst, wenn Maus oder Finger über dem Haus sind.
    s.alien.hand = { x: HAUS.zimmerBreite / 2, y: 2.4, z: HAUS.tiefe - 1 };
    s.alien.eigen = {
      regal: { offen: false, wegBis: 0, auswahl: [{ wunsch: WUNSCH, dinge: [...WUENSCHE[WUNSCH].dinge] }] },
      pruefungenRest: 0, gehobenHeute: [], kippenFrei: false,
    };
    // Der Tisch kann gerade dort stehen, wo die beiden auftauchen; dann rücken sie zur Seite.
    for (const m of s.menschen) Object.assign(m, this.danebenstellen(m));
  }

  private danebenstellen(p: Punkt): Punkt {
    let { x, z } = p;
    const { grenzen: g, hindernisse } = umfeldFuer('haus', 1, this.s.moebel);
    for (let i = 0; i < 6; i++) for (const k of hindernisse) {
      const frei = kreisGegenRechteck(x, z, MENSCH.radius, k);
      if (frei) { x = klemme(frei.x, g.x0 + MENSCH.radius, g.x1 - MENSCH.radius); z = klemme(frei.z, g.z0 + MENSCH.radius, g.z1 - MENSCH.radius); }
    }
    return { x, z };
  }

  // ------------------------------------------------------------ Mensch

  /** Das Möbel, mit dem die laufende Übung hier etwas anfangen kann. */
  private moeglich(): MoebelSicht | undefined {
    const ich = this.s.menschen[0]!;
    if (this.s.ich.rolle !== 'mensch' || ich.zieht !== null || ich.zustand === 'versteckt') return undefined;
    const taugt = this.taugt();
    return this.s.moebel.filter(taugt).map((m) => ({ m, d: abstand(ich, grundflaeche(m)) }))
      .filter(({ d }) => d <= MENSCH.reichweite).sort((a, b) => a.d - b.d)[0]?.m;
  }
  private taugt(): (m: MoebelSicht) => boolean {
    return this.uebung === 'verstecken'
      ? (m) => MOEBEL[m.art].versteck
      : (m) => MOEBEL[m.art].fest && MOEBEL[m.art].gewicht !== 'schwer';
  }

  private packen(): void {
    const ich = this.s.menschen[0]!, m = this.uebung === 'ziehen' ? this.moeglich() : undefined;
    if (!m) return;
    ich.zieht = m.id;
    ich.zustand = 'zieht';
    ich.winkel = Math.atan2(m.x - ich.x, m.z - ich.z);
    m.zustand = 'gezogen';
  }
  private loslassen(): void {
    const ich = this.s.menschen[0]!;
    if (ich.zieht === null) return;
    ich.zieht = null;
    ich.zustand = 'steht';
  }
  private verstecken(): void {
    const { s } = this, ich = s.menschen[0]!, m = this.moeglich();
    if (!m) return;
    Object.assign(ich, { zustand: 'versteckt', x: m.x, z: m.z, tempo: 0 });
    ich.geheim!.versteckIn = m.id;
    this.suchtBis = s.zeit + SUCHZEIT;
    s.alien.stimmung = 'suchend';
  }

  private bewegeFigur(): void {
    const { s } = this, ich = s.menschen[0]!, e = this.puffer.naechste();
    s.ich.ack = this.puffer.ack;
    // Die Suche ist nur Schauspiel: Blick und Hand ziehen durchs Zimmer, greifen aber nie zu.
    const sucht = this.suchtBis > 0 ? Math.sin((this.suchtBis - s.zeit) * 3) : 0;
    s.alien.blick = { x: 3 + sucht * 2, z: 2.5 };
    s.alien.hand = { x: 3 + sucht * 2, y: nachziehen(s.alien.hand.y, this.suchtBis > 0 ? 3.4 : 5, 4 * DT), z: nachziehen(s.alien.hand.z, this.suchtBis > 0 ? 4 : 8, 6 * DT) };
    if (!darfLaufen(ich)) { ich.tempo = 0; return; }
    const m = ich.zieht === null ? undefined : s.moebel.find((k) => k.id === ich.zieht);
    const umfeld = umfeldVon(ich, 1, s.moebel);
    const tempo = tempoVon({ ort: 'haus', zieht: m?.art ?? null, traegt: false, kraft: false });
    let neu = laufen(ich, e, tempo, DT, umfeld);
    if (m) {
      const ziel = verschieben(grundflaeche(m), neu.x - ich.x, neu.z - ich.z, umfeld);
      const weg = { x: ziel.x - m.x, z: ziel.z - m.z };
      // Hängt das Möbel fest, bleibt auch die Figur stehen: Sie hält es ja.
      neu = laufen(ich, { x: weg.x / (tempo * DT), z: weg.z / (tempo * DT) }, tempo, DT, umfeld);
      m.x = ziel.x;
      m.z = ziel.z;
      this.gezogen += Math.hypot(weg.x, weg.z);
      if (this.gezogen >= ZIEHWEG && this.lobBis === 0 && this.uebung === 'ziehen') this.gelungen();
    } else if (Math.hypot(e.x, e.z) > 0.05) ich.winkel = Math.atan2(e.x, e.z);
    ich.tempo = Math.hypot(neu.x - ich.x, neu.z - ich.z) / DT;
    ich.x = neu.x;
    ich.z = neu.z;
    ich.zustand = m ? 'zieht' : ich.tempo > 0.1 ? 'laeuft' : 'steht';
  }

  // ------------------------------------------------------------ Alien

  private bewegeHand(): void {
    const { alien } = this.s, z = this.handZiel;
    if (!z) return;
    const h = alien.hand, d = Math.hypot(z.x - h.x, z.y - h.y, z.z - h.z), f = d > 0 ? Math.min(1, (ALIEN.handTempo * DT) / d) : 0;
    alien.hand = { x: h.x + (z.x - h.x) * f, y: h.y + (z.y - h.y) * f, z: h.z + (z.z - h.z) * f };
    alien.blick = { x: alien.hand.x, z: alien.hand.z };
  }

  /** Nächste freie Stelle; ein Sofa darf weder in einem anderen Möbel noch auf einer Figur landen. */
  private platzFuer(art: GeschenkArt, p: Punkt): Punkt {
    const { b, t, fest } = MOEBEL[art], g = hausGrenzen(1), r = 2 * MENSCH.radius;
    const drin = (x: number, z: number): Punkt => ({ x: klemme(x, g.x0 + b / 2, g.x1 - b / 2), z: klemme(z, g.z0 + t / 2, g.z1 - t / 2) });
    const wunsch = drin(p.x, p.z);
    if (!fest) return wunsch;
    const voll: Rechteck[] = [...umfeldFuer('haus', 1, this.s.moebel).hindernisse, ...this.s.menschen.map((m) => ({ x: m.x, z: m.z, b: r, t: r }))];
    for (let ring = 0; ring <= 6; ring += 0.25) for (let i = 0; i < 16; i++) {
      const w = (i / 16) * 2 * Math.PI, o = drin(p.x + Math.sin(w) * ring, p.z + Math.cos(w) * ring);
      if (!voll.some((k) => ueberlappen({ ...o, b, t }, k))) return o;
    }
    return wunsch;
  }

  /** Was man als Nächstes anfassen soll, wackelt. */
  private zeigeZiel(): void {
    const mensch = this.s.ich.rolle === 'mensch' && this.uebung !== 'fertig' && this.lobBis === 0 && this.suchtBis === 0;
    const ziel = this.uebung === 'ziehen' ? (m: MoebelSicht) => m.art === 'tisch' : this.taugt();
    for (const m of this.s.moebel) {
      m.zustand = m.id === this.s.menschen[0]!.zieht && this.s.ich.rolle === 'mensch' ? 'gezogen' : mensch && ziel(m) ? 'wackelt' : 'normal';
    }
  }
}
