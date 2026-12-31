/**
 * Die Übung: eine echte Runde im echten Haus, nur ohne Server, ohne Uhr und ohne Gegner, der gewinnen will. Übungsplatz ist das Wohnzimmer mit dem
 * Schuhkarton: ein Kästchen, ein Werkzeug, ein Ausgang, alles mit einem einzigen Schloss. Eine Aufgabe folgt auf die andere, jede mit einem Satz.
 *
 * Gerechnet wird mit der Runde aus dem Kern: Was hier klappt, klappt auch im Spiel. Den anderen (die Hand oder den Menschen) führt ein festes Drehbuch. Es darf
 * die Welt dafür zurechtrücken (Pausen kürzen, jemanden hinsetzen), aber nie an den Regeln drehen. Hängen bleiben kann man nirgends: Was misslingt, beginnt von vorn.
 */
import { ABLAGEN, AUSGAENGE, DINGE, DOMINO, DOMINOKNALL, KAESTEN, KARTON, STREICHE, WERKZEUG_FUER, bisKarton, imKarton } from '@brauweg/schuhkarton-kern/jagd/arena';
import { neueLauffigur } from '@brauweg/schuhkarton-kern/jagd/bewegung';
import { wellenweite } from '@brauweg/schuhkarton-kern/jagd/horchen';
import { neuerWeg } from '@brauweg/schuhkarton-kern/jagd/karton';
import { Runde } from '@brauweg/schuhkarton-kern/jagd/runde';
import { zappellaengen } from '@brauweg/schuhkarton-kern/jagd/tun';
import { untenDrin } from '@brauweg/schuhkarton-kern/jagd/tunnel';
import type { Aktion, AusgangArt, Ausgangfarbe, Mensch, MenschId, Pannenart, Punkt, Rolle, Sicht, SkinId, Welt } from '@brauweg/schuhkarton-kern/jagd/typen';
import { ALIEN } from '@brauweg/schuhkarton-kern/jagd/werte';
import { imGarten, wirfUm } from '@brauweg/schuhkarton-kern/jagd/welt';

import type { Ton } from './hinweis';

export const MENSCH_AUFGABEN = ['hinaus', 'zappeln', 'verstecken', 'stillhalten', 'streich', 'kasten', 'werkzeug', 'ausgang'] as const;
export const ALIEN_AUFGABEN = ['horchen', 'greifen', 'karton', 'schlagen', 'benommen', 'werfen', 'panne'] as const;
export type Aufgabe = (typeof MENSCH_AUFGABEN)[number] | (typeof ALIEN_AUFGABEN)[number];
/** Sätze, die eine Aufgabe zwischendurch verdrängen. */
export type Uebungssatz = Aufgabe | 'ziehen' | 'handKommt' | 'gehoert' | 'weglaufen';

/** Wohin der Wegpunkt zeigt, wenn ihn das Spiel nicht schon von selbst dorthin führt. */
export interface Uebungsziel { art: 'versteck' | 'streich' | 'mensch'; ort: Punkt }
export interface Uebungsstand { n: number; von: number; aufgabe: Aufgabe; satz: Uebungssatz; ton: Ton; ziel: Uebungsziel | null; fertig: boolean }

const AUSGANG = AUSGAENGE.find((d) => d.art === 'gitter')!, WERKZEUG = WERKZEUG_FUER[AUSGANG.art as AusgangArt], FARBE: Ausgangfarbe = 0;
const weit = (a: Punkt, b: Punkt): number => Math.hypot(a.x - b.x, a.z - b.z);
/** Von mehreren das nächste am Ausgang: So bleibt der Übungsplatz ein Zimmer, auch wenn im Haus etwas umzieht. */
const amAusgang = <T extends Punkt>(orte: readonly T[]): T => orte.reduce((a, b) => (weit(b, AUSGANG.a) < weit(a, AUSGANG.a) ? b : a));
const KASTEN = amAusgang(KAESTEN.filter((k) => k.y === 0)), ABLAGE = amAusgang(ABLAGEN.filter((a) => a.y === 0));
const STREICH = STREICHE[DOMINO]!, SCHUH = DINGE.find((d) => d.art === 'schuh')!;
/** Hier wartet die Hand, hier beginnt, wer eine spätere Aufgabe probt, und von hier horcht sie: weit genug weg, dass man die Welle kommen sieht. */
const RUHE: Punkt = { x: 31, z: 26 }, FREI: Punkt = { x: 17.8, z: 35.4 }, HORCHPLATZ: Punkt = { x: 32, z: 44 };
/** So weit neben dem Schuhkarton hält die Hand den, den sie hat. */
const NEBEN_KARTON = 2.6;
/**
 * Wohin sie ihn hebt: gerade weg vom Schuhkarton, nach der Seite, auf der sie ihn gepackt hat. Quer darüber ließe sie ihn hineinfallen, wie im Spiel, und die
 * Aufgabe danach schickte ihn in den Schuh, während er drinnen säße.
 */
function nebenKarton({ x, z }: Punkt, um = NEBEN_KARTON): Punkt {
  const west = KARTON.x0 - x, ost = x - KARTON.x1, nord = KARTON.z0 - z, sued = z - KARTON.z1, am = Math.max(west, ost, nord, sued);
  if (am >= um) return { x, z };
  return am === west ? { x: KARTON.x0 - um, z } : am === nord ? { x, z: KARTON.z0 - um } : am === sued ? { x, z: KARTON.z1 + um } : { x: KARTON.x1 + um, z };
}
/**
 * Hier beginnt die Hand des Alien, und hier dreht der Mensch seine Runden, im Dunkeln, bis es ihn hört. Dort muss rundherum freier Boden sein: Bis 30.12.2026 lief
 * er halb im Sofa und neben einem Loch, und fiel er hinein, bekam ihn die Hand nie zu fassen.
 */
const HANDSTART: Punkt = { x: 11, z: 33 }, RUNDEN: Punkt = { x: 25, z: 24.5 }, LIEGT: Punkt = { x: 17.8, z: 41 };
/** Unter eines davon kriecht er, unter das erste, das noch steht. */
const UNTERSCHLUPF = [DINGE.find((d) => d.art === 'hocker')!, ...DINGE.filter((d) => d.art === 'tablett' || d.art === 'klorolle' || d.art === 'busch')];
/** Beim ersten Mal in der Hand sind so viele Takte mindestens so lang (s): genug, um den Ring zu verstehen, bevor einer schnell kommt. */
const RUHIG = { takte: 3, lang: 0.75 } as const;
/** Wie lang die Takte werden, hängt allein am Zeitpunkt des Zupackens: Sie packt also ein paar Tausendstel früher zu, wenn die ersten dann ruhig sind. */
function ruhigerGriff(griff: { id: MenschId; seit: number }): number {
  for (let i = 0; i < 1000; i++) {
    const seit = griff.seit - i / 1000, naechster = zappellaengen({ ...griff, seit });
    if (Array.from({ length: RUHIG.takte }, naechster).every((lang) => lang >= RUHIG.lang)) return seit;
  }
  return griff.seit;
}
/** Was das Alien am Ende repariert. */
const PANNE: Pannenart = 'teller';

/** Sekunden: so lange liegt man im Versteck, so lange sucht die Hand einen höchstens, so weit zielt sie voraus, so lange steht ein Zuruf, so lange nach dem Aufruf horcht es, so selten muss man auf eine Pause warten. */
const VERSTECKT = 1.2, JAGT_HOECHSTENS = 20, VORHALT = 0.25, ZURUF = 2, VOR_DEM_HORCHEN = 1.8, PAUSE = 1.5;

interface Schritt {
  beginn?: () => void;
  /** Vor jedem Takt. */
  fuehre?: () => void;
  geschafft: () => boolean;
  /** Es geht nicht weiter, etwa weil er wieder frei ist: die Aufgabe davor noch einmal. */
  zurueck?: () => boolean;
  satz?: () => Uebungssatz;
  ziel?: Uebungsziel | (() => Uebungsziel | null);
  ton?: Ton;
}

export class Uebungsrunde {
  readonly runde: Runde;
  readonly sitz: number;
  private readonly aufgaben: readonly Aufgabe[];
  private readonly schritte: readonly Schritt[];
  private n = 0;
  private fertig = false;
  /** Zeit, seit der die Aufgabe läuft. */
  private seit = 0;
  private zuruf: { satz: Uebungssatz; bis: number } | null = null;
  private gemeldet: Uebungsstand | null = null;
  /** Bis wohin die Ereignisse schon beim Bild sind, und bis wohin das Drehbuch sie gelesen hat. */
  private gezeigt: number;
  private gelesen: number;
  private folge = 0;

  /** `ab`: Für Proben beginnt es gleich mit dieser Aufgabe, gezählt ab 0. */
  constructor(readonly rolle: Rolle, skin?: SkinId, ab = 0) {
    this.runde = new Runde({ startwert: 7, sitze: [{ rolle: 'alien', name: 'Alien', bot: false }, { rolle: 'mensch', name: 'Mensch', bot: false, ...(skin === undefined ? {} : { skin }) }] });
    // Der Flitzer steht jede Runde woanders: Hier läge er nur im Weg.
    this.runde.welt.flitzer = null;
    // Post käme mitten in eine Aufgabe und lockte die Hand weg.
    this.runde.welt.post.wann = [];
    // Durchs Startloch zu laufen muss niemand üben: Hier ist es wie nach einem Fang, mit EASY und HARD.
    neuerWeg({ welt: this.runde.welt, zufall: () => 0.5 });
    this.sitz = rolle === 'alien' ? 0 : 1;
    this.stelleAuf();
    this.gezeigt = this.gelesen = this.runde.letztesEreignis;
    this.aufgaben = rolle === 'alien' ? ALIEN_AUFGABEN : MENSCH_AUFGABEN;
    const drehbuch = rolle === 'alien' ? this.fuerAlien() : this.fuerMensch();
    this.schritte = this.aufgaben.map((a) => drehbuch[a as keyof typeof drehbuch]);
    if (ab > 0) this.setze(FREI);
    this.beginne(ab);
  }

  private get welt(): Welt { return this.runde.welt; }
  private get mensch(): Mensch { return this.welt.menschen[0]!; }
  private get laeuftSeit(): number { return this.welt.zeit - this.seit; }

  /** Immer dasselbe Objekt, solange sich nichts ändert. */
  get stand(): Uebungsstand {
    const schritt = this.schritte[this.n]!, aufgabe = this.aufgaben[this.n]!, { zuruf } = this;
    const neu: Uebungsstand = { n: this.n, von: this.aufgaben.length, aufgabe, satz: zuruf?.satz ?? schritt.satz?.() ?? aufgabe, ton: zuruf ? 'warnung' : schritt.ton ?? 'ruhig', ziel: (typeof schritt.ziel === 'function' ? schritt.ziel() : schritt.ziel) ?? null, fertig: this.fertig };
    const alt = this.gemeldet;
    if (alt && (Object.keys(neu) as (keyof Uebungsstand)[]).every((k) => alt[k] === neu[k])) return alt;
    return (this.gemeldet = neu);
  }

  /** Was dieses Gerät jetzt vom Server bekäme. Über Text wie auf der Leitung, sonst hielte das Bild Verweise auf die lebende Welt. */
  sicht(): Sicht {
    const s = this.runde.sichtFuer(this.sitz, this.gezeigt);
    this.gezeigt = this.runde.letztesEreignis;
    return JSON.parse(JSON.stringify(s)) as Sicht;
  }
  tu(a: Aktion): void { this.runde.handeln(this.sitz, a); }

  schritt(): void {
    if (this.fertig) return;
    const { welt } = this;
    // Hier behält das Alien niemanden.
    this.mensch.faenge = 0;
    if (this.zuruf && welt.zeit >= this.zuruf.bis) this.zuruf = null;
    this.schritte[this.n]!.fuehre?.();
    this.runde.schritt();
    const jetzt = this.schritte[this.n]!;
    if (jetzt.geschafft()) this.beginne(this.n + 1);
    else if (jetzt.zurueck?.()) this.beginne(this.n - 1);
  }

  private beginne(n: number): void {
    if (n >= this.schritte.length) { this.fertig = true; return; }
    this.n = n;
    this.seit = this.welt.zeit;
    this.schritte[n]!.beginn?.();
  }

  // ------------------------------------------------------------ Handgriffe

  /** Alles, was von selbst geschähe, ist aus: das Alien ist da, nichts geht kaputt, die Uhr läuft nicht ab, und nur ein Ausgang geht. */
  private stelleAuf(): void {
    const { runde, welt } = this, a = welt.alien;
    // Den Vorsprung überspringen. Danach plant der Kern eine Panne; dicht vor dem Schluss der Runde lässt er sie für immer weg.
    a.pflicht!.seit = -1000;
    while (a.pflicht) runde.schritt();
    a.horchPause = 0;
    welt.zeit += 100;
    Object.assign(welt.uhr, { dauer: welt.zeit + 10, verlaengerung: 0 });
    runde.schritt();
    welt.uhr.dauer = welt.zeit + 1e5;
    for (const d of AUSGAENGE) Object.assign(welt.durchgaenge[d.nr]!, d === AUSGANG ? { zustand: 'verriegelt', farbe: FARBE, riegel: 1, entdeckt: true } : { zustand: 'zu', farbe: null, entdeckt: true });
    for (const k of welt.kaesten) Object.assign(k, { zustand: k.nr === KASTEN.nr ? 'zu' : 'leer', riegel: 1 });
    welt.schluessel.noetig = 1;
    welt.werkzeuge = [{ art: WERKZEUG, farbe: FARBE, x: ABLAGE.x, y: ABLAGE.y, z: ABLAGE.z, gesehen: true, da: false }];
    this.hand(this.rolle === 'alien' ? HANDSTART : RUHE, true);
  }

  /** Dorthin soll die Hand; `sofort`: Sie ist schon dort. */
  private hand({ x, z }: Punkt, sofort = false): void {
    const a = this.welt.alien;
    a.handZiel = { x, z };
    if (sofort) a.hand = { x, y: ALIEN.schweben, z };
  }
  /** Hat das Alien seit dem letzten Mal ein Echo gehört? */
  private echo(): boolean {
    const neu = this.runde.sichtFuer(0, this.gelesen).ereignisse;
    this.gelesen = this.runde.letztesEreignis;
    return neu.some((e) => e.art === 'echo');
  }
  /** Nach zwölf Sekunden ließe die Hand von allein los. Hier hält sie, bis jemand etwas tut. */
  private haeltFest(): void {
    const { alien: { traegt }, zeit } = this.welt;
    if (traegt && zeit - traegt.seit > 8) traegt.seit = zeit;
  }
  private setze({ x, z }: Punkt): void { Object.assign(this.mensch, neueLauffigur({ x, y: 0, z }), { tutAn: null, knack: null }); }
  /** Er läuft kleine Kreise und kommt dorthin zurück, wenn ihn etwas weggetragen hat. */
  private laufeRunden(): void {
    const m = this.mensch, w = this.welt.zeit * 2.4, dx = RUNDEN.x + 1.4 * Math.cos(w) - m.x, dz = RUNDEN.z + 1.4 * Math.sin(w) - m.z, l = Math.hypot(dx, dz) || 1;
    this.runde.handeln(1, { art: 'laufen', x: dx / l, z: dz / l, springen: false, folge: ++this.folge });
    // Steckt er irgendwo fest, wo ihn gerade niemand sieht, ist er eben wieder dort.
    if (this.laeuftSeit > 5 && weit(m, RUNDEN) > 4 && weit(m, this.welt.alien.hand) > ALIEN.licht && !this.welt.alien.traegt && m.liegt <= 0) this.setze(RUNDEN);
  }
  private kuerzePausen(): void {
    const a = this.welt.alien;
    a.schlagPause = Math.min(a.schlagPause, PAUSE);
    a.horchPause = Math.min(a.horchPause, 2 * PAUSE);
  }

  // ------------------------------------------------------------ Die Drehbücher

  private fuerMensch(): Record<(typeof MENSCH_AUFGABEN)[number], Schritt> {
    const { welt, runde } = this, a = welt.alien, m = this.mensch;
    let gehalten: Punkt | null = null, welle: 'wartet' | 'laeuft' = 'wartet', ab = 0, gehoert = false;
    const amKoeder: Uebungsziel = { art: 'streich', ort: STREICH }, angestossen = (): boolean => welt.streiche.some((s) => s.nr === DOMINO && s.stufe !== 'setztAn');
    /** Dort hat es gekracht: Bis die Übung vorbei ist, sucht es nur noch dort, hin und her. */
    const suchtDort = (): void => this.hand({ x: DOMINOKNALL.x + 1.2 * Math.sin(welt.zeit), z: DOMINOKNALL.z + 1.5 + Math.sin(welt.zeit * 0.7) });
    return {
      // Wie im Spiel hängen dort EASY und HARD; welchen Weg man nimmt, ist gleich.
      hinaus: { satz: () => (m.gang?.zug ? 'ziehen' : 'hinaus'), fuehre: () => this.hand(RUHE), geschafft: () => !imKarton(m) && !m.gang && m.amBoden && m.y < 1 },
      zappeln: {
        ton: 'gross',
        beginn: () => { gehalten = null; },
        fuehre: () => {
          if (a.traegt) { if (!gehalten) { gehalten = nebenKarton(a.hand); a.traegt.seit = ruhigerGriff(a.traegt); } this.hand(gehalten); return; }
          if (gehalten) return;
          // Dorthin, wo er gleich ist: Wer wegläuft, liefe sonst immer gerade noch aus dem Kreis. Und nie über den Schuhkarton, dort fiele er gleich wieder hinein; an seiner Wand reicht der Kreis auch von etwas weiter außen.
          const hin = nebenKarton({ x: m.x + m.vx * VORHALT, z: m.z + m.vz * VORHALT }, ALIEN.griffWeite * 0.7);
          this.hand(hin);
          if (weit(a.hand, hin) < ALIEN.griffWeite / 2 && bisKarton(a.hand) > 0 && welt.zeit > m.unangreifbarBis && !a.anlauf) runde.handeln(0, { art: 'greifen', ...hin });
        },
        // Wer sich so gut versteckt, hat hier nichts mehr zu lernen. Jeden anderen packt sie, vorher geht es nicht weiter.
        geschafft: () => (gehalten ? !a.traegt && m.amBoden && !imKarton(m) : this.laeuftSeit > JAGT_HOECHSTENS && (m.verdeckt || untenDrin(m.y))),
        // Saß er am Ende doch wieder drin, klettert er noch einmal hinaus.
        zurueck: () => !a.traegt && m.amBoden && imKarton(m),
        satz: () => (a.traegt ? 'zappeln' : 'handKommt'),
      },
      verstecken: {
        ton: 'gross', ziel: { art: 'versteck', ort: SCHUH },
        fuehre: () => { if (!m.verdeckt) this.hand(m); },
        geschafft: () => m.verdeckt && !untenDrin(m.y) && m.deckungSeit !== null && welt.zeit - m.deckungSeit >= VERSTECKT,
      },
      stillhalten: {
        ton: 'wichtig',
        beginn: () => { welle = 'wartet'; ab = welt.zeit + VOR_DEM_HORCHEN; },
        fuehre: () => {
          this.hand(HORCHPLATZ);
          if (welle === 'laeuft') { gehoert ||= this.echo(); return; }
          if (welt.zeit < ab || weit(a.hand, HORCHPLATZ) > 1) return;
          a.horchPause = 0;
          this.echo();
          gehoert = false;
          if (runde.handeln(0, { art: 'horchen' })) welle = 'laeuft';
        },
        geschafft: () => {
          if (welle !== 'laeuft' || (a.horcht && wellenweite(a.horcht, welt.zeit) < weit(m, a.horcht) + 12)) return false;
          gehoert ||= this.echo();
          if (!gehoert) return true;
          this.zuruf = { satz: 'gehoert', bis: welt.zeit + ZURUF };
          welle = 'wartet';
          ab = welt.zeit + ZURUF + VOR_DEM_HORCHEN;
          return false;
        },
      },
      streich: { ziel: () => (angestossen() ? null : amKoeder), fuehre: () => this.hand(RUHE), satz: () => (angestossen() ? 'weglaufen' : 'streich'), geschafft: () => welt.streiche.some((s) => s.nr === DOMINO && s.stufe === 'vorbei') },
      kasten: { fuehre: suchtDort, geschafft: () => welt.schluessel.da >= welt.schluessel.noetig },
      werkzeug: { fuehre: suchtDort, geschafft: () => welt.werkzeuge[0]!.da },
      ausgang: { fuehre: suchtDort, geschafft: () => m.ort !== 'haus' || imGarten(m) },
    };
  }

  private fuerAlien(): Record<(typeof ALIEN_AUFGABEN)[number], Schritt> {
    const { welt } = this, a = welt.alien, m = this.mensch, laeuft = (): void => { this.kuerzePausen(); if (m.liegt <= 0) this.laufeRunden(); };
    const entwischt = (): boolean => !a.traegt && m.zustand !== 'zappelt' && !imKarton(m);
    return {
      horchen: { ton: 'wichtig', beginn: () => { this.setze(RUNDEN); }, fuehre: laeuft, geschafft: () => this.echo() || a.traegt !== null },
      greifen: { ziel: { art: 'mensch', ort: RUNDEN }, fuehre: laeuft, geschafft: () => a.traegt !== null || imKarton(m) },
      karton: { fuehre: () => this.haeltFest(), geschafft: () => !a.traegt && imKarton(m), zurueck: entwischt },
      schlagen: {
        ton: 'wichtig', ziel: { art: 'versteck', ort: UNTERSCHLUPF[0]! },
        beginn: () => { this.setze(UNTERSCHLUPF.find((d) => welt.dinge[d.nr]!.lage === 'steht') ?? LIEGT); },
        fuehre: () => this.kuerzePausen(),
        geschafft: () => m.liegt > 0 || a.traegt !== null,
      },
      benommen: {
        ton: 'gross',
        beginn: () => { if (imKarton(m)) this.setze(LIEGT); if (m.liegt <= 0 && !a.traegt) wirfUm(m, { x: m.x - 1, z: m.z }, 0.3); },
        // Fiel er ihr gleich wieder in den Schuhkarton, liegt er eben noch einmal hier.
        fuehre: () => { if (a.traegt) return; if (imKarton(m)) this.setze(LIEGT); m.liegt = Math.max(m.liegt, 1); },
        geschafft: () => a.traegt !== null,
      },
      werfen: { ton: 'wichtig', fuehre: () => this.haeltFest(), geschafft: () => !a.traegt && m.zustand === 'geworfen', zurueck: () => !a.traegt && m.zustand !== 'zappelt' },
      panne: { ton: 'wichtig', beginn: () => { welt.pannen = [{ spiel: PANNE, seit: welt.zeit }]; }, geschafft: () => welt.pannen.length === 0 && !a.pflicht },
    };
  }
}
