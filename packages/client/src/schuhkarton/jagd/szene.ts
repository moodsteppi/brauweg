/**
 * Das Bild der Fangjagd: three.js ohne React, ein eigener Bildtakt. Liest in jedem Bild den Spielablauf und schiebt die
 * Modelle; es rechnet keine Regel. Schicken tut es nur eines: wohin der Zeiger des Alien im Haus zeigt, denn das
 * weiß allein, wer die Kamera führt.
 *
 * Güte 'niedrig' (Handy): keine Schattenkarte, dafür ein runder Fleck unter jeder Figur, gröbere Auflösung.
 */
import {
  CircleGeometry, Color, DirectionalLight, DynamicDrawUsage, HemisphereLight, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, PCFShadowMap,
  PerspectiveCamera, Quaternion, Scene, Vector3, WebGLRenderer, type Bone, type Material, type Object3D,
} from 'three';

import { PEGEL } from '@brauweg/schuhkarton-kern/jagd/badmoebel';
import { AUSGAENGE, DINGE, DINGMASS, DOMINO, DURCHGAENGE, FLIEGERWEG, GRABUNG, HAUSTUERKLAPPE, HEIZREGLER, festmacher, freieSicht, imIrrgang, imKarton, INNEN, klemme, PLANET, STATIONEN, STREICHE } from '@brauweg/schuhkarton-kern/jagd/arena';
import { lochDarunter } from '@brauweg/schuhkarton-kern/jagd/dinge';
import { FUNDPLATZ } from '@brauweg/schuhkarton-kern/jagd/briefschlitz';
import { postding } from '@brauweg/schuhkarton-kern/jagd/post';
import { hinterGlas, inHoehle } from '@brauweg/schuhkarton-kern/jagd/biosphaere';
import { kartonweg } from '@brauweg/schuhkarton-kern/jagd/karton';
import { aliensIn, dachFrei, dachweite, freigeschaltet, streicheAus, vorOffenem, vorPanne, waffePasst } from '@brauweg/schuhkarton-kern/jagd/tun';
import { BADTUER, HEIZTUER } from '@brauweg/schuhkarton-kern/jagd/badezimmer';
import { AUTOTOR, imHolpern, inPfuetze, vorSchranke } from '@brauweg/schuhkarton-kern/jagd/autostrecke';
import { AUSSENWAND, drinnen, GARAGENTOR, GARTENTUEREN, imBad, imHeizraum, inGarage } from '@brauweg/schuhkarton-kern/jagd/grund';
import { wellenankunft, wellenweite } from '@brauweg/schuhkarton-kern/jagd/horchen';
import { rittausgangVon } from '@brauweg/schuhkarton-kern/jagd/ritt';
import { imRohr } from '@brauweg/schuhkarton-kern/jagd/rohre';
import { imStadt, STADTEINGANG } from '@brauweg/schuhkarton-kern/jagd/stadt';
import { stadtAus } from '@brauweg/schuhkarton-kern/jagd/stadtleben';
import { TERRARIENRAUM, PLANETARIUM } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';
import { tunnelBei, untenDrin } from '@brauweg/schuhkarton-kern/jagd/tunnel';
import type { AlienSicht, DurchgangArt, EreignisSicht, Flaeche, MenschId, Punkt, Punkt3, Rolle, Sicht, TerrariumArt } from '@brauweg/schuhkarton-kern/jagd/typen';
import { ALIEN, HORCHEN, KREATUR, lichtWeite, MENSCH, SCHLAG, SITZE, STREICH, TAUCHEN } from '@brauweg/schuhkarton-kern/jagd/werte';
import { imWildgarten, WILDGARTEN } from '@brauweg/schuhkarton-kern/jagd/wildgarten';

import { mische } from '../abgleich';
import { Feder } from '../gleiten';
import { SKINFARBE, TIERFARBE } from '../farben';
import { skinVon } from '../skin';
import { FARBE } from '../modelle/stil-haus';
import type { Guete } from '../modelle/schnittstellen';
import type { Buehne } from './alienfuehrung';
import { Anflug, FLUG, flugziel, type Flugauftrag } from './anflug';
import { Ameisenfuehrung } from './ameisenfuehrung';
import { alienVon, Auftritt } from './auftritt';
import { bildhoehe, bodenhoehe, insBild, tiefe } from './ebene';
import type { Zeiger } from './eingabe/alien';
import type { Fingerzeig } from './eingabe/nachlauf';
import { Figuren, type Autositz, type Tiersitz } from './figuren';
import { Lianenkamera, LIANENBLICK } from './blattbild';
import { baumziel } from './baumblick';
import { eimerblick } from './eimerblick';
import { brettziel, Luftkamera } from './flieger/kamera';
import { Fliegerszene } from './flieger/szene';
import { Laubregung, LAUB } from './laub';
import { Flitzerfuehrung, type Flitzerlage } from './flitzerfuehrung';
import { Kreaturfuehrung } from './kreaturfuehrung';
import { Freiblick, stellenAn, vonObenZuSehen } from './freiblick';
import { WANNENFRONT } from './freiblick-bad';
import { gezeigte, kastenUm, Rahmen, Schilderblick, type Bildkasten, type Leib } from './freihalten';
import { GEISTERRINGE } from './geisterwellen';
import { Alienkamera, ausDerFerne, hoeheUnter, kurz, Menschkamera, rutschziel, sprungziel, strahlAufArena, Wackeln, zeigeflaechen, type Blickfang, type Figurenlage, type Kameralage, richtungAus } from './kamera';
import type { Klangmelder, Ohr } from './klang';
import type { Inkursionsmelder } from './klang/inkursionsklang';
import { Bildklang, bodenAus } from './klang/bildklang';
import { Biosphaerenklang } from './klang/biosphaerenklang';
import { Krachklang } from './klang/krachklang';
import { Stadtklang } from './klang/stadtklang';
import { eimerton } from './modelle/eimerfarben';
import { SCHNITT } from './modelle/formen';
import { glasklaenge, GLASPLATZ } from './modelle/glaslage';
import { hebelStand, inkursionU } from '@brauweg/schuhkarton-kern/jagd/inkursion';
import { AUTO, lichtAus, marken, MOTOR, zeiten } from './modelle/sabotage/ablauf';
import { TUERBLICK } from './modelle/sabotage/badablauf';
import type { Sabotagelage } from './modelle/sabotage/maschinen';
import type { Besucher } from './modelle/stadt';
import { Figurenwache, umFuesse, umGelenke, type Bewacht } from './figurenwache';
import { auskunft, imHaus, Sichtgruppe } from './modelle/raumblick';
import { SCHILDER } from './modelle/schilder';
import { nimmVorrat, type Jagdvorrat } from './modelle/vorrat';
import { VORWELLEN, wellenstart } from './modelle/welle';
import { FLUCHTEN, fluchtmarken, fluchtweg, type Fluchtbild } from './modelle/flucht/ablauf';
import { momoweg } from './modelle/flucht/momo';
import { GEISTERT } from './klang/zuordnung';
import { Ringe } from './modelle/wirkung';
import { FENSTERGLAS } from './modelle/zimmer';
import { Pflichtblende } from './pflichtblende';
import { FARBENDE, FARBFILM, FLUCHTFILM, GLASFILM, KREATURFILM, Sabotagefilm, STARTFILM, type Filmauftrag } from './sabotagefilm';
import type { Ablaufbild, Spielablauf } from './spielablauf';
import { nochOffen, waffenlagen, zielOrt } from './waffenlage';
import { Nahblick } from './terrarium/nahblick';
import type { Spaeteres } from './modelle/planet/fenster';
import { markenaufgabe, ringlage } from './modelle/planet/ringblick';
import { dammbild, kurbelaufgabe, Kurbelblick } from './modelle/wildgarten/kurbelblick';
import { klebende, wandlageVon, zerbroeselt } from './wandkleben';
import { reitwand, Rittkamera } from './rittkamera';
import { Wandkamera } from './wandkamera';
import { istAmTerrarium } from './werkfeld/lage';
import { ausDerStadt, ausStadtbild, imHohlraum } from './stadtblick';
import { Steigblick } from './steigblick';
import { Wasserkamera } from './wasserkamera';
import { Deckelkamera } from './deckelkamera';
import { Werkbild } from './werkfeld/werkbild';
import type { Werkfeld } from './werkfeld/werkfeld';
import { alienNr, Zuschauerkamera, type Folgelage, type Folgeziel } from './zuschauerkamera';

export interface Messung { aufrufe: number; dreiecke: number; bilderJeSekunde: number }

export interface SzeneVorgabe {
  halter: HTMLElement;
  guete: Guete;
  rolle: Rolle;
  ablauf: Spielablauf;
  /** Bei jedem Schritt des Alien, sobald der Fuß aufstampft; `staerke` von 0 bis 1. */
  beiAlienschritt?: (ort: Punkt3, staerke: number) => void;
  /** Jeder andere Klang, der am Bild hängt; `klinge` ruft ihn. */
  beiKlang?: Klangmelder;
  /** Wie weit die Inkursion am kleinen Planeten ist; `inkursion` ruft es. */
  beiInkursion?: Inkursionsmelder;
  /** Einmal je Bild: Diese Uhrzeit des Servers ist gerade zu sehen. */
  beiBild?: (zeit: number) => void;
  /** Die Kamera des Alien steht vor dem Kaputten (anflug.ts), und dort im Bild ist es (siehe `imBild`); `null`, sobald sie wieder fortfliegt. */
  beiAnkunft?: (wo: { x: number; y: number } | null) => void;
  /** Einmalig, wenn das Gerät die Güte dauerhaft nicht schafft. */
  zuLangsam?: () => void;
  /**
   * Löst mitten in der Runde eine laufende Szene ab. Die neue zeichnet dann nicht von selbst: erst `waermeVor` Stück für
   * Stück, dann `uebernimm`.
   */
  abloesung?: { von: Szene; vorrat: Jagdvorrat };
}

const HOECHSTENS_FLECKEN = 4;
/** Wie kräftig das Bild wackelt (0 bis 1), und bis zu welcher Entfernung von der eigenen Figur (Meter). Dem Alien zittert bei jedem Schritt nur eben die Hand. */
const BEBEN = {
  schlag: { kraft: 1, nah: 3, weit: 26 }, schlagSelbst: 0.85,
  // Wen es sucht, der soll seine Schritte in den Knochen spüren, auch durch die Mauer; nach dem Satz darüber hinweg erst recht.
  schritt: { kraft: 0.66, nah: 5, weit: 25 }, schrittSelbst: 0.1,
  ding: { kraft: 0.55, nah: 2, weit: 14 }, dingSelbst: 0.3,
  // Ein Geschleuderter kommt auf: am stärksten für ihn selbst, und das Alien soll spüren, was es angerichtet hat.
  aufprall: { kraft: 1, nah: 1.5, weit: 17 }, aufprallSelbst: 0.78,
  // Das Auto kracht gegen etwas oder schlägt auf.
  rumms: { kraft: 0.6, nah: 1.5, weit: 13 }, rummsSelbst: 0.35,
  // Jemand reißt an der Hand, die ihn trägt.
  riss: 0.45,
  // Eine Sabotage: der Knall am Ende und auf dem Weg dorthin jeder Schuss und jeder Stein.
  sabotage: { kraft: 1, nah: 4, weit: 22 }, sabotageSelbst: 0.35,
  // Die kleine Welle des Horchens klopft nur an; die große spürt man, wenn sie unter einem durchläuft.
  klopf: { kraft: 0.3, nah: 4, weit: 26 }, klopfSelbst: 0.12, welle: 0.6, welleUnten: 0.9,
} as const;
/** So weit (Meter) und so kräftig (1: der Faustschlag) klappert dabei, was im Haus lose steht und hängt. */
const KLIRRT = {
  schlag: { weit: 14, kraft: 1.15 }, ding: { weit: 7, kraft: 0.55 }, klopf: { weit: 34, kraft: 0.75 }, aufprall: { weit: 9, kraft: 0.9 }, rumms: { weit: 5, kraft: 0.6 }, panne: { weit: 6, kraft: 1 }, schritt: { weit: 8, kraft: 0.3 },
} as const;
/** Das alles rüttelt am Auto. */
const KRACHT: ReadonlySet<EreignisSicht['art']> = new Set<EreignisSicht['art']>(['rumms', 'flitzerKracht', 'einsteigen', 'aufgestemmt']);
/** Was vom gestreiften Laserfaden abspringt. */
const LASERFUNKEN = ['#ff7ff0', '#c04bf0', '#fff1ff'] as const;
const WASSERSPRITZER = ['#6fb1d0', '#a9d6ea', '#ffffff'] as const;
const LOECHRIG: ReadonlySet<DurchgangArt | undefined> = new Set<DurchgangArt>(['bodenloch', 'wandloch', 'rohrloch']);
/** Im Augenblick des Einschlags steht alles, was nur Zierde ist, so lange fast still; Orte und Regeln laufen weiter. */
const STEHT = 0.06;
/** Um so viel heller wird es beim Einschlag, und so schnell vergeht das. */
const BLITZ = { hell: 1.1, fall: 16 } as const;
/** Die Mitte des kleinen Planeten in seinem Kasten: Von dort hören ihn die anderen. */
const PLANETORT = { x: PLANETARIUM.x, y: (PLANETARIUM.boden + PLANETARIUM.hoehe) / 2, z: PLANETARIUM.z };
/** Wie hart ein Aufprall aussieht: `sanft` m/s sind noch nichts, ab `hart` ist es das Äußerste. Nach dem Faustschlag sind es sieben bis acht, aus der Hand geschleudert bis zu zwanzig. */
const WUCHT = { sanft: 5, hart: 18 } as const;
/** So hart (m/s) kracht das Auto, wenn es mehr nicht sein kann; und schneller als `fahne` fährt es nur mit einer Staubfahne, alle `takt` Sekunden ein Wölkchen. */
const FLITZT = { hart: 9, fahne: 5, takt: 0.07 } as const;
/** Auf der Autostrecke: In der Pfütze spritzt es, auf den Ästen rumpelt es, alle `takt` Sekunden, solange es schneller fährt als `ab`. */
const STRECKENTAKT = { takt: 0.16, ab: 0.6 } as const;
/** So lange (s) steht im Fluchtfilm die Schranke noch offen: bis zum ersten Schnitt. */
const FLUCHT_DURCH_SCHRANKE = 1.4;
/** Ab `steht` (0 bis 1) hält das Bild einen Augenblick an, und es blitzt. So weit (m) hüpft, was herumsteht, schwach und mit voller Wucht. */
const AUFPRALL = { steht: 0.45, huepft: [1.5, 5] } as const;
/** So viel größer sind die Sterne um einen Benommenen für den, der von oben zuschaut. */
const STERNE_VON_OBEN = 1.75;
/** Fingerbreit (CSS-Pixel): Wer so nah am Finger zu sehen ist, ist gemeint. */
const FINGER = 56;
/** So nah am Kaputten (px) heißt Tippen: reparieren. */
const AM_KAPUTTEN = 64;
/** So durchsichtig ist die eigene Hand, solange sie nur schwebt. Sonst sieht man nicht, wonach man greift. */
const DURCHSICHT = 0.65;
/**
 * Wer umgeworfen daliegt, streckt sich der Kamera entgegen und liegt oft dicht an dem, woran er stieß. So weit hinter ihm (Meter) endet
 * dann der freie Blick; sonst bliebe genau das stehen, was ihn verdeckt.
 */
const LIEGT = 0.35, VOR_DER_WAND = 1.2;
/** So nah (m) an der Tür des Alien geht sie vor einem Reiter auf. */
const REITERTUER = 4.5;
/** Wo sie sich abstößt, aufkommt oder jemanden verliert, staubt es ein wenig. */
const RITTSTAUB: Readonly<Record<string, number>> = { auf: 0.25, wirft: 0.6, springt: 0.12, wand: 0.18, segelt: 0.2, landet: 0.25 };
/** So viel dunkler wird es im Film, wenn das Aufziehauto den Lichtschalter trifft. */
const FILM_DUNKEL = 0.72;
/** So weit (m) vor dem, was der Film zeigt, endet der freie Blick. */
const VOR_FILMZIEL = 1.8;
const HIMMEL = 1.6;
const DECKE = new Color(FARBE.papier), LUFT = new Color('#c9e1e6');
/** Der Abend im Film auf der Kreatur: Himmel, Licht von oben, Sonne. `hell`: so viel vom Licht am Tag bleibt. */
const ABEND = { luft: new Color('#8a7fb8'), oben: new Color('#d9c8ff'), sonne: new Color('#ffb98a'), hell: 0.72 }, WEISS = new Color('#ffffff');
const MITTE = { x: (INNEN.x0 + INNEN.x1) / 2, z: (INNEN.z0 + INNEN.z1) / 2 } as const;
/** Und die vom Wildgarten: Dorthin rückt die Sonne mit ihren Schatten, wenn man hinschaut. */
const WILDMITTE = { x: (WILDGARTEN.x0 + WILDGARTEN.x1) / 2, z: (WILDGARTEN.z0 + WILDGARTEN.z1) / 2 } as const;
/** So oft fragt das Aufwärmen höchstens nach, ob die Programme übersetzt sind; danach zeichnet es trotzdem. */
const GEDULD = 200;
const VORLAUF = 15;
/** So lange (s) löst sich die eigene Hand auf, wenn das Alien zu etwas Kaputtem geht, und wird danach wieder fest. Verschwände sie in einem Bild, sähe schon das nach einem Schnitt aus. */
const HAND_WEG = 0.22;
/** So nah (m) zieht das Alien den Blick der Menschen ganz zu sich, und von so weit an gar nicht mehr. */
const BLICKFANG = { nah: 8, weit: 21 } as const;
/** So lange (s) dauert der Wechsel, bis vom Haus nichts mehr da ist, wenn man in einen Tunnel steigt. */
const HINUNTER = 0.22;
/** Unter dem Fußboden, wo man vom Haus nichts sieht. Tropfstadt zählt nicht dazu. */
const unterDielen = (y: number): boolean => untenDrin(y) && !imStadt(y);
/** Von so weit vor der Wannenfront sieht man durch ihr Loch noch in die Stadt; so nah hört man sie; und so sehr darf die Wanne schon durchscheinen, bis nichts mehr davon gezeigt wird: Sonst stünden Häuser im Badewasser. */
const STADTSICHT = 22, STADTOHR = 13, WANNE_WEG = 0.3, HIER: Punkt3 = { x: 0, y: 0, z: 0 };
/** So viel dunkler ist es dort. */
const UNTEN_DUNKEL = 0.45;
/** So nah (m) muss die Hand einer Gartentür sein, damit sie aufgeht. */
const TUERNAH = 6;
/** Wen das Horchen verraten hat, dort breiten sich Ringe in seiner Farbe aus: Weite in Metern, Dauer in Sekunden. */
const ECHO = { weit: 3, dauer: 3 } as const;
/** Wer unter dem Boden war, den hat es gespürt: Dort zittert die Erde, in so vielen Ringen, und so schnell. */
const ERDBEBEN = { ringe: 4, takt: 0.42 } as const;
/** Im Garten hört es jeden Schritt: ein Ring je Schritt, so weit. */
const SCHRITTRING = { weit: 1.9, takt: 0.55 } as const;
/** So nah (m) an einem verriegelten Ausgang arbeitet jemand an seinem Schloss: Dann soll man auch das sehen. */
const SCHLOSSNAH = 1.3;
/** Der Käfig mit der Hakenkanone hat eines wie die Ausgänge. */
const MIT_SCHLOSS = [...AUSGAENGE, FLIEGERWEG];
const MENSCHEN = 6;
/** Mehr als sechs Menschen gibt es nicht; jeder zeigt höchstens vier Ringe und einen Punkt. Dazu kommen je Mensch ein Ring für seine Schritte und die Ringe für das Ziel. */
const ECHORINGE = MENSCHEN * (ERDBEBEN.ringe + 1);
/** So viele Punkte verbinden die Hand höchstens mit der Stelle, zu der sie danach geht. */
const WEGPUNKTE = 5;
/** Fläche, Füllung, Rand und heller Strich des Fangkreises, seine Mitte, und der kleine Ring um den, den es hätte. Dazu Kreis, Punkt und Weg für danach. */
const ZIELRINGE = 6 + 2 + WEGPUNKTE + 1;
/** Kräftiger als alles im Haus: Auf Holz, Teppich und Fliesen muss man ihn sofort sehen. */
const WARNFARBE = '#e2331c';
/** So hoch über der Fläche liegt der Kreis, . */
const UEBER_BODEN = 0.06;
/** So straff (je Sekunde) gehen Höhe und Weite eines Kreises mit, statt an jeder Kante zu springen. */
const STUFE = 34, WEITET = 24;
/** Der Kreis für danach: ab so viel Abstand (m) von der Hand, so viele Striche, so viele Umläufe je Sekunde, und so schnell (je Sekunde) kommt und geht er. */
/**
 * Wo gerade jemand ausbricht: ein Ring, der sich zusammenzieht, um einen, der dreht. `folgt`: So straff geht er mit, damit er zwischen zwei Paketen nicht springt.
 * Groß genug, dass er auch neben einer Hecke noch zu sehen ist.
 */
const AUSBRUCHRING = { radius: 1.9, weit: 5.5, puls: 0.7, striche: 10, dreht: 0.25, folgt: 14 } as const;
const DANACH = { ab: 0.45, striche: 14, dreht: 0.12, da: 22, fort: 13 } as const;
/** Zeigt der Finger eines Menschen über den Horizont, liegt die Stelle so weit weg (m): Es zählt nur noch die Richtung. */
const FERN = 40;
/** Der Ring dort, wohin die eigene Figur läuft. Weiter weg (m) steht keiner: Er läge als Strich am Horizont. */
const LAUFRING = { radius: 0.42, sichtbar: 14 } as const;
/** Der Ring um einen Mitspieler beim Zuschauen, gemessen an der halben Bildhöhe. */
const RINGWEITE = 0.09;
/** `mensch`: `null` ist die ausgebüxte Kreatur. Sie macht laufend Geräusche, also sind ihre Ringe kleiner und schneller wieder weg. */
interface Echo { x: number; y: number; z: number; seit: number; mensch: MenschId | null; unten: boolean; staubt: number }
const TIERECHO = { weit: 2.2, dauer: 1.3 } as const;

/** Die Netze unter `o`, jedes für sich. Hängt eines an einem anderen, bleibt `o` ganz: Versteckt man das obere, wäre das untere mit weg. */
function netze(o: Object3D): Object3D[] {
  const l: Object3D[] = [];
  o.traverse((n) => { if ((n as Mesh).isMesh) l.push(n); });
  return l.length === 0 || l.some((n) => n.children.length > 0) ? [o] : l;
}

/** Springt die Kamera weiter als so (m), war es ein Schnitt. */
const SCHNITTWEIT = 2;
/** Als schwebte sie noch da. */
const leereHand = (a: AlienSicht): AlienSicht => ({ ...a, geste: 'ruhig', greift: false, anlauf: null, schlag: null, traegt: null, haelt: null, flitzer: null, waffe: null, pflicht: null });

export class Szene {
  readonly kameraMensch: Menschkamera;
  readonly kameraAlien: Alienkamera;
  /** Für Menschen, die nicht mehr mitspielen. */
  readonly zuschauer: Zuschauerkamera;
  readonly blende: Pflichtblende;
  /** Was das Alien gerade repariert, als Modell an seiner Station; liegt über dem Bild vom Haus. */
  private readonly werk = new Werkbild();
  werkfeld(w: Werkfeld | null): void { this.werk.feld = w; }
  private readonly flug: Anflug;
  private readonly film: Sabotagefilm;
  private readonly nahblick: Nahblick;
  private readonly renderer: WebGLRenderer;
  private readonly szene = new Scene();
  private readonly kamera = new PerspectiveCamera(50, 1, 0.12, 460);
  private readonly sonne = new DirectionalLight('#fff3da', 2);
  private readonly sonnenfarbe = this.sonne.color.clone();
  private readonly vorrat: Jagdvorrat;
  private readonly figuren: Figuren;
  /** Je Alien eines, an der Stelle seiner Nummer. Das zweite steht auch dann bereit, wenn nur eines mitspielt: Es ist nur nicht zu sehen. */
  private readonly auftritte: readonly Auftritt[];
  /** Wer davon in dieser Runde mitspielt; vorn das, aus dessen Sicht gemeldet wird: beim Alien das eigene, bei den Menschen das erste. */
  private dabei: readonly Auftritt[];
  private get erstes(): Auftritt { return this.dabei[0]!; }
  private readonly haelt = (id: number): boolean => this.dabei.some((w) => w.fuehrung.haelt(id));
  private readonly auto = new Flitzerfuehrung();
  private autolage: Flitzerlage | null = null;
  private readonly kreatur = new Kreaturfuehrung();
  /** Hat eine Hand diesen Menschen, ihn selbst oder das Auto mit ihm darin? */
  private gegriffen(id: number): boolean { return this.haelt(id) || (this.autolage?.lage === 'hand' && this.autolage.fahrer === id); }
  private readonly frei: Freiblick;
  /** Zeichnet von Alien, Menschen und Kreatur nur, wen diese Kamera sehen kann. Muss als Erstes in der Szene stehen. */
  private readonly wache = new Figurenwache(() => (this.v.rolle === 'alien' ? [] : this.bewacht ??= this.figurennetze()));
  private bewacht: readonly Bewacht[] | null = null;
  private figurennetze(): Bewacht[] {
    const netz = (o: Object3D, ...namen: string[]): Object3D[] => namen.flatMap((n) => o.getObjectByName(n) ?? []), gelenke = (o: Object3D): Object3D[] => { const l: Object3D[] = []; o.traverse((e) => { if ((e as Partial<Bone>).isBone) l.push(e); }); return l; };
    const { menschen, terrarium: { tier } } = this.vorrat;
    return [
      ...[...menschen.values()].map(({ gruppe }) => ({ netze: netz(gruppe, 'mensch', 'umriss'), da: umFuesse(gruppe, 0.8, 1.8) })),
      ...this.auftritte.map(({ modell: { gruppe } }) => ({ netze: netz(gruppe, 'alien-koerper', 'alien-umriss'), da: umGelenke(gelenke(gruppe), 2.6) })),
      { netze: netz(tier, 'flaechen', 'linien', 'flecken'), da: umGelenke(gelenke(tier), 1.2) },
    ];
  }
  /** Der Flitzer für sich: Er wird durchscheinend, wenn er vor der eigenen Figur steht, aber nicht, wenn sie darin sitzt. */
  private readonly autofrei: Freiblick;
  /** Und die Kreatur, solange jemand auf ihr sitzt. */
  private readonly tierfrei: Freiblick;
  private readonly schilder = new Schilderblick(SCHILDER);
  private readonly fest = festmacher();
  private readonly flaechen: ReturnType<typeof zeigeflaechen>;
  /** Worauf Hand und Finger des Alien zeigen können: Möbel, Dinge und Tischplatten, auf denen es jemanden sieht. */
  private zeigbar(s: Pick<Sicht, 'dinge' | 'menschen'> | null): readonly Flaeche[] {
    return this.flaechen(s?.dinge ?? [], (s?.menschen ?? []).filter((m) => m.zustand !== 'zappelt'));
  }
  /** Echos und Zielzeichen des Alien, über allem. */
  private readonly ringe: Ringe | null;
  /** Was die Menschen am Boden sehen: wohin die eigene Figur läuft, wenn sie dem Finger folgt, und wo die Hand gleich zupackt. */
  private readonly bodenringe: Ringe | null;
  /** Beim Zuschauen: um jeden, der noch da ist, ein Ring in seiner Farbe, über allem. */
  private readonly farbringe: Ringe | null;
  /** Setzt die Eingabe. */
  laufziel: (Punkt & { leise: boolean }) | null = null;
  private readonly echos: Echo[] = [];
  private readonly hintergrund = new Color(FARBE.papier);
  private readonly himmel = new HemisphereLight('#ffffff', '#c9b48c', HIMMEL);
  private readonly flecken: InstancedMesh | null;
  private readonly waechter: ResizeObserver;
  private readonly m = new Matrix4();
  private readonly p = new Vector3();
  private zeiger: Zeiger | null = null;
  private lage: Kameralage | null = null;
  /** Am Gerät ist weniger Bewegung eingestellt. */
  private readonly sanft = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  private readonly kurbelblick = new Kurbelblick(this.sanft);
  private readonly ringblick = new Kurbelblick(this.sanft, ringlage);
  private readonly wackeln = new Wackeln(this.sanft);
  /** Hakenkanone, Papierflugzeug und Fehlstart: was davon nicht am Haus hängt, und die Kamera dazu (flieger/). */
  private readonly luft: Fliegerszene;
  private readonly luftkamera = new Luftkamera(this.sanft);
  private readonly wandkamera = new Wandkamera(this.sanft);
  private readonly rittkamera = new Rittkamera(this.sanft);
  private readonly wasserkamera = new Wasserkamera(this.sanft);
  private readonly deckelkamera = new Deckelkamera(this.sanft);
  /** Wie weit der Finger die Kamera bis zum letzten Bild gehoben hatte (`Menschkamera.hub`). */
  private warHub = 0;
  /** So stand der Blick der gewohnten Kamera nach dem letzten Bild; was seither dazukam, hat ein Finger gewischt. `anWand`: Sie hing an einer Wand. */
  private warGier = 0;
  private anWand = false;
  /** Blickrichtung ohne das Wackeln: Gezielt wird mit ruhigem Bild. */
  private readonly ruhig = new Quaternion();
  /** Kommt erst auf das Bild, wenn dessen Zeit so weit ist: Es zeigt das Haus ein wenig später, als die Meldung eintrifft. */
  private wartet: EreignisSicht[] = [];
  private steht = 0;
  private blitz = 0;
  /** Wohin der Finger gerade zeigt, im Haus. */
  private ziel: Punkt | null = null;
  private umrandet: MenschId | null = null;
  private uhr = 0;
  private rand = { left: 0, top: 0, width: 1, height: 1 };
  private laeuft = 0;
  private zuletzt = 0;
  private messzeit = 0;
  private messbilder = 0;
  private langsam = 0;
  private bilderJeSekunde = 0;
  private entsorgt = false;
  /** Im Bild? Eine Szene, die noch entsteht oder schon abgelöst ist, zeichnet nicht und besitzt die Blende nicht. */
  private vorn: boolean;

  constructor(private readonly v: SzeneVorgabe) {
    const { guete, halter, rolle, abloesung } = v, fein = guete === 'hoch';
    this.vorn = !abloesung;
    this.flaechen = zeigeflaechen(rolle === 'mensch');
    // Dieselben Kameras und nicht deren Abschrift: Der Spieler dreht sie weiter, während die neue Szene entsteht.
    this.kameraMensch = abloesung?.von.kameraMensch ?? new Menschkamera(this.sanft);
    this.kameraAlien = abloesung?.von.kameraAlien ?? new Alienkamera();
    this.flug = abloesung?.von.flug ?? new Anflug(this.sanft);
    this.film = abloesung?.von.film ?? new Sabotagefilm(this.sanft);
    this.nahblick = abloesung?.von.nahblick ?? new Nahblick(this.sanft);
    this.zuschauer = abloesung?.von.zuschauer ?? new Zuschauerkamera(this.sanft);
    this.renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.frei = new Freiblick(this.renderer);
    this.autofrei = new Freiblick(this.renderer);
    this.tierfrei = new Freiblick(this.renderer);
    this.renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, fein ? 2 : 1.5));
    this.renderer.shadowMap.enabled = fein;
    this.renderer.shadowMap.type = PCFShadowMap;
    halter.append(this.renderer.domElement);
    this.blende = new Pflichtblende();

    this.szene.background = this.hintergrund;
    // Steil: Die Mauern sind zwölf Meter hoch und legten sonst das halbe Zimmer in den Schatten.
    this.sonne.position.set(MITTE.x - 10, 52, MITTE.z + 15);
    this.sonne.target.position.set(MITTE.x, 0, MITTE.z);
    this.sonne.castShadow = fein;
    this.sonne.shadow.mapSize.setScalar(2048);
    Object.assign(this.sonne.shadow, { bias: -0.0006, normalBias: 0.03 });
    Object.assign(this.sonne.shadow.camera, { left: -37, right: 37, top: 30, bottom: -30, near: 1, far: 90 });
    this.szene.add(this.wache, this.himmel, this.sonne, this.sonne.target);

    const vorrat = (this.vorrat = abloesung?.vorrat ?? nimmVorrat(guete));
    this.figuren = new Figuren(vorrat.menschen, (nr, raus, ort) => { vorrat.dinge.rege(nr, raus, ort); vorrat.wirkung.geraschel(ort, DINGE[nr]!.art); }, this.bildklang.tritt);
    this.laub = new Laubregung((f, dt) => vorrat.haus.gras(f, dt), vorrat.wirkung);
    const mensch = rolle === 'mensch', buehne: Buehne = {
      figur: (id) => this.figuren.gruppeVon(id),
      imKarton: (id) => { const m = v.ablauf.sicht?.menschen.find((e) => e.id === id); return m && imKarton(m) ? m : null; },
      hoeheUnter: (p) => hoeheUnter(p, this.zeigbar(v.ablauf.sicht)),
    };
    this.auftritte = vorrat.aliens.map((modell, nr) => new Auftritt(nr, modell, this.renderer, buehne, mensch));
    this.dabei = this.auftritte.slice(0, 1);
    for (const { modell } of this.auftritte) modell.beiAufsetzen = (ort, staerke) => this.tritt(ort, staerke);
    this.szene.add(vorrat.haus.gruppe, vorrat.dinge.gruppe, vorrat.flitzer.gruppe, vorrat.requisiten.gruppe, vorrat.waffen.gruppe, vorrat.terrarium.gruppe, vorrat.spuren.netz, ...this.auftritte.flatMap((w) => w.netze), vorrat.wirkung.gruppe, vorrat.tunnel.gruppe, vorrat.rohre.gruppe, vorrat.stadt.gruppe, vorrat.ameisen.gruppe, this.figuren.gruppe);
    this.ameisen = new Ameisenfuehrung(vorrat.ameisen, this.klinge);
    this.luft = new Fliegerszene({
      haus: vorrat.haus, wirkung: vorrat.wirkung, mensch, sanft: this.sanft, gruppeVon: (id) => this.figuren.gruppeVon(id),
      bebe: (ort, beben, selbst) => this.bebe(ort, beben, selbst), klappere: (ort, was) => this.klappere(ort, was),
      blitze: (ort, hell) => { if (!this.sanft) this.blitz = Math.max(this.blitz, hell * (mensch ? ausDerFerne(this.weitWeg(ort), 14, 34) : 0.5)); },
    }, guete);
    this.szene.add(this.luft.gruppe);
    vorrat.haus.ansicht(rolle);
    // Der Handschatten schreibt Tiefe und käme sonst vor allem, was auf den Boden gemalt ist: Unter ihm fehlten dann die
    // Schatten der Möbel, und er sähe heller aus als seine Umgebung.
    for (const g of [vorrat.haus, vorrat.dinge, vorrat.flitzer, vorrat.waffen, vorrat.terrarium]) g.gruppe.traverse((o) => {
      const m = (o as Mesh).material as Material | undefined;
      // Glas und Blase gehören dagegen vor alles, was dahinter liegt. Raketen und Trümmer der Inkursion ordnen sich untereinander selbst:
      // Alle auf -2, und der Rauch der Raketen läge grau auf der glühenden Naht.
      if (m?.transparent && !m.depthWrite && !m.userData.ohneFreiblick && !o.name.startsWith('terrarium')) o.renderOrder = -2;
    });
    // `frei` gehört dem Haus und den Dingen, Arm und Hand eines Aliens haben ihr eigenes (auftritt.ts). Die Spuren brauchen nur beim Alien etwas davon: das Licht.
    for (const g of [vorrat.haus.gruppe, vorrat.dinge.gruppe, vorrat.waffen.gruppe, vorrat.terrarium.gruppe]) this.frei.anwenden(g);
    this.autofrei.anwenden(vorrat.flitzer.gruppe);
    // Nach `frei`: Zuletzt gewinnt.
    this.tierfrei.anwenden(vorrat.terrarium.tier);
    if (!mensch) this.frei.anwenden(vorrat.spuren.netz);


    this.flecken = fein ? null : new InstancedMesh(
      new CircleGeometry(0.5, 20).rotateX(-Math.PI / 2),
      new MeshBasicMaterial({ color: FARBE.tinte, transparent: true, opacity: 0.22, depthWrite: false }), HOECHSTENS_FLECKEN);
    if (this.flecken) {
      this.flecken.instanceMatrix.setUsage(DynamicDrawUsage);
      this.flecken.frustumCulled = false;
      this.flecken.renderOrder = -2;
      this.szene.add(this.flecken);
    }
    this.ringe = mensch ? null : new Ringe(ECHORINGE + MENSCHEN * 4 + ZIELRINGE + 2 + GEISTERRINGE * SITZE.aliens, true);
    this.bodenringe = mensch ? new Ringe(2 + (ZIELRINGE + GEISTERRINGE) * SITZE.aliens, false) : null;
    this.farbringe = mensch ? new Ringe(MENSCHEN * 2, true) : null;
    for (const r of [this.ringe, this.bodenringe, this.farbringe]) if (r) this.szene.add(r.netz);

    this.waechter = new ResizeObserver(() => this.groesse());
    this.waechter.observe(halter);
    this.groesse();
    if (abloesung) return;
    // Vor dem ersten Bild wartet ohnehin jeder; hier zählt nur, wann es da ist.
    for (const _ of this.waermeVor(false));
    this.laeuft = requestAnimationFrame(this.zeichne);
  }

  /**
   * Löst `alt` ab, zwischen zwei Bildern: übernimmt, was in keiner Sicht steht, und zeichnet sofort, damit nie eine leere
   * Fläche zu sehen ist. `alt` steht danach still und muss noch entsorgt werden.
   */
  uebernimm(alt: Szene): void {
    if (this.renderer.getContext().isContextLost()) throw new Error('Zeichenfläche verloren');
    cancelAnimationFrame(alt.laeuft);
    alt.vorn = false;
    this.vorn = true;
    this.zeiger = alt.zeiger;
    this.lage = alt.lage;
    this.uhr = alt.uhr;
    this.wartet = alt.wartet;
    this.ziel = alt.ziel;
    this.laufziel = alt.laufziel;
    this.dabei = alt.dabei.map((w) => this.auftritte[w.nr]!);
    for (const w of this.auftritte) w.uebernimm(alt.auftritte[w.nr]!);
    this.handOrt = alt.handOrt;
    this.handWeg = alt.handWeg;
    this.angekommen = alt.angekommen;
    this.eigeneZeigen = alt.eigeneZeigen;
    this.spielte = alt.spielte;
    this.unten = alt.unten;
    this.imBlech = alt.imBlech;
    this.schilder.uebernimm(alt.schilder);
    this.befreit = alt.befreit;
    this.gekippt = alt.gekippt;
    this.groesse();
    // Hier steht noch die Probekamera vom Aufwärmen, und die Hand zielt, bevor das Bild seine Kamera stellt.
    this.kamera.position.copy(alt.kamera.position);
    this.kamera.quaternion.copy(alt.ruhig);
    this.ruhig.copy(alt.ruhig);
    Object.assign(this.kamera, { fov: alt.kamera.fov, near: alt.kamera.near });
    this.kamera.updateProjectionMatrix();
    this.kamera.updateMatrixWorld();
    this.vorlauf = VORLAUF;
    this.werk.feld = alt.werk.feld;
    this.zeichne(performance.now());
  }
  /** So viele Schritte holt das Alien vor dem ersten Bild nach; sonst glitte seine Hand sichtbar quer durchs Haus an ihren Ort. */
  private vorlauf = 0;

  // ------------------------------------------------------------ Von außen

  get messung(): Messung {
    const { calls, triangles } = this.renderer.info.render;
    return { aufrufe: calls, dreiecke: triangles, bilderJeSekunde: this.bilderJeSekunde };
  }
  /** Wo man hinhört: die Kamera. */
  ohr(): Ohr {
    const l = this.lage, zu = this.v.rolle === 'mensch' && !this.v.ablauf.sicht?.ich.figur ? this.zuschauer.ohr() : null;
    return l ? { ...(zu ?? l.ort), blick: { x: Math.sin(l.gier), z: Math.cos(l.gier) } } : { x: MITTE.x, y: 8, z: INNEN.z1, blick: { x: 0, z: -1 } };
  }
  /** Zeiger des Alien in CSS-Pixeln; `null`, wenn kein Finger liegt. Bleibt er stehen, wandert die Hand mit dem Bild weiter. */
  zeige(z: Zeiger | null): void {
    this.zeiger = z;
    if (z) return;
    this.ziel = null;
    this.v.ablauf.loslassen();
  }
  /** Auf das Kaputte getippt, vor dem die Hand gerade ist: Das heißt reparieren, nicht danach greifen. */
  private repariereBei(z: Zeiger): boolean {
    const a = this.v.ablauf.sicht?.alien, spiel = a && !this.v.ablauf.haeltEtwas ? vorPanne(a) : null;
    if (!spiel) return false;
    const nah = [1, 2.5, 4].some((y) => { const p = this.aufSchirm(insBild({ ...STATIONEN[spiel], y })); return p && Math.hypot(p.x + this.rand.left - z.x, p.y + this.rand.top - z.y) < AM_KAPUTTEN; });
    if (nah) this.v.ablauf.repariere(spiel);
    return nah;
  }
  /** Mit der passenden Waffe auf den offenen Ausgang getippt, vor dem die Hand ist: Das heißt zumachen, nicht dort ablegen. */
  private macheZuBei(z: Zeiger): boolean {
    const s = this.v.ablauf.sicht, waffe = s?.alien.waffe, nr = waffe ? vorOffenem({ hand: s.alien.hand, durchgaenge: s.durchgaenge, flieger: s.flieger }) : null;
    if (!waffe || nr === null || !waffePasst(waffe.art, nr)) return false;
    const p = this.aufSchirm(zielOrt({ art: waffe.art, durchgang: nr })), nah = p !== null && Math.hypot(p.x + this.rand.left - z.x, p.y + this.rand.top - z.y) < AM_KAPUTTEN;
    if (nah) this.v.ablauf.macheZu();
    return nah;
  }
  /** Getippt: Liegt ein Mensch am Finger, gilt er, dann die Kreatur, dann etwas Kaputtes, sonst die Stelle darunter. */
  greifeBei(z: Zeiger): void {
    if (this.flug.vor !== null) return;
    const m = this.menschBei(z), tier = m === null ? this.tierBei(z) : null;
    if (m === null && (!tier && this.repariereBei(z) || this.macheZuBei(z))) return;
    const p = tier ?? (m === null ? this.strahl(z) : this.ortVon(m));
    if (p) this.v.ablauf.greife(p);
  }
  /** Liegt an dieser Stelle des Bildschirms, großzügig gemessen, ein sichtbarer Mensch oder die ausgebüxte Kreatur? */
  aufMensch(z: Zeiger): boolean { return this.menschBei(z) !== null || this.tierBei(z) !== null; }
  /** Ort im Bild (ebene.ts) auf der Zeichenfläche, in CSS-Pixeln ab ihrer linken oberen Ecke; `null` hinter der Kamera. */
  aufSchirm(ort: Punkt3): { x: number; y: number } | null {
    this.p.set(ort.x, ort.y, ort.z).project(this.kamera);
    return this.p.z > 1 ? null : { x: ((this.p.x + 1) / 2) * this.rand.width, y: ((1 - this.p.y) / 2) * this.rand.height };
  }
  /** Dasselbe als Anteil des Bildes, 0 bis 1; darüber und darunter liegt es daneben. */
  imBild(ort: Punkt3): { x: number; y: number } | null {
    const p = this.aufSchirm(ort);
    return p && { x: p.x / this.rand.width, y: p.y / this.rand.height };
  }

  /** Lässt im selben Bild etwas klingen. Lässt sich einzeln weiterreichen, etwa an einen Sabotagefilm. */
  readonly klinge: Klangmelder = (...k) => this.v.beiKlang?.(...k);
  /** Je Bild, solange sie läuft oder zurückgedreht wird, und einmal mit `null`, wenn sie vorbei ist (klang/inkursionsklang.ts). */
  readonly inkursion: Inkursionsmelder = (...i) => this.v.beiInkursion?.(...i);

  private readonly bildklang = new Bildklang(this.klinge);
  private readonly laub: Laubregung;
  private readonly krachklang = new Krachklang(this.klinge);
  private readonly stadtklang = new Stadtklang(this.klinge);
  private readonly biosphaerenklang = new Biosphaerenklang(this.klinge);
  private readonly ameisen: Ameisenfuehrung;

  /** Was einmal geschieht und in keiner Sicht als Zustand steht. */
  ereignis(e: EreignisSicht): void {
    // In einem Rohr dröhnt die Wand: Der Ring liegt auf ihrer Schnittfläche, und aus dem Boden bricht nichts.
    // Das hört das Alien nicht nur, es weiß auch sofort, wo: derselbe Ring wie beim Horchen.
    if (e.art === 'aufgestemmt' && this.ringe) this.echos.push({ x: e.x, y: 0, z: e.z, seit: 0, mensch: e.mensch, unten: false, staubt: 0 });
    if (e.art === 'echo' && this.ringe) this.echos.push({ x: e.x, y: (imRohr(e.y) ? SCHNITT : Math.max(0, e.y)) - tiefe(e), z: e.z, seit: 0, mensch: e.mensch, unten: e.unten && !imRohr(e.y), staubt: 0 });
    // Quietscht das Seil, sieht das Alien, wo.
    if (e.art === 'seilkrach' && this.ringe) this.echos.push({ ...insBild(e), seit: 0, mensch: e.mensch, unten: false, staubt: 0 });
    this.luft.ereignis(e);
    this.ameisen.ereignis(e, e.um);
    if (e.art === 'kreaturLaut' && this.ringe) this.echos.push({ x: e.x, y: Math.max(0, e.y), z: e.z, seit: 0, mensch: null, unten: false, staubt: 0 });
    // Eine Panne von allein hat kein Bild, auf das sie warten könnte. Hat eine Sabotage sie ausgelöst, bebt es erst mit dem Einschlag.
    const imFilm = e.art === 'panne' && STREICHE.some((s) => s.spiel === e.spiel && this.sabotageWar.has(s.nr));
    if (e.art === 'schlag' || e.art === 'dingHin' || (e.art === 'landung' && e.wucht !== undefined) || e.art === 'platsch' || e.art === 'absturz' || e.art === 'eimerKnallt' || KRACHT.has(e.art) || imFilm) this.wartet.push(e);
    if (e.art === 'befreit') this.befreit = e.mensch;
    if (e.art === 'eimerKippt') this.gekippt = e.mensch;
    if (e.art === 'stromschlag') this.vorrat.haus.aquarium.stromschlag(e.qualle);
    if (e.art === 'wasserhaut') this.vorrat.haus.aquarium.hindurch(e);
    if (e.art === 'druckwelle') this.vorrat.haus.aquarium.druckwelle(e);
    if (e.art === 'krach') { this.vorrat.haus.krach(e.stelle, e); this.krachklang.krach(e.stelle, this.sanft); }
    if (e.art === 'ausbruch' && this.selbst(e.mensch)) { this.ausgang = e.durchgang; this.hinausDurch = e.mitMomo ? momoweg(DURCHGAENGE[e.durchgang]?.art) : fluchtweg(e.durchgang, null); }
    // Der Film fängt an dem Tor an, durch das man lief. Auf der Kreatur geht es auch ohne den Weg durch den Garten hinaus: Dann ist das hier die einzige Meldung.
    if (e.art === 'entkommen' && this.selbst(e.mensch)) {
      const ritt = rittausgangVon(e.tor);
      if (ritt) this.hinausDurch = momoweg(ritt.art);
      // Wer über die Autostrecke flieht, sitzt auch im Film im Auto, egal, durch welchen Ausgang er vorher einmal hinauskam.
      else if (e.tor === AUTOTOR.nr) this.hinausDurch = HAUSTUERKLAPPE;
      else if (e.mitMomo) this.hinausDurch = momoweg(`tor${e.tor}`);
      else if (this.ausgang !== null) this.hinausDurch = fluchtweg(this.ausgang, e.tor);
    }
    if (e.art === 'ritt') this.vorrat.wirkung.staub(insBild(e), RITTSTAUB[e.was] ?? 0.1, 0.6);
    if (e.art === 'durchgang') {
      this.vorrat.haus.durch(e.durchgang);
      // An einem bloßen Loch hängt nichts, was schwingen könnte.
      if (LOECHRIG.has(DURCHGAENGE[e.durchgang]?.art)) this.vorrat.wirkung.staub(insBild(e), 0.3);
    }
    // Womit es Ärger gibt, das klappert auch.
    if (e.art === 'panne' && !imFilm) this.klappere(STATIONEN[e.spiel], KLIRRT.panne);
    if (e.art === 'fehlgriff' && e.ranken) this.vorrat.wirkung.geraschel(insBild(e), 'busch');
    if (e.art === 'blatt') this.stiebe(e);
    if (e.art === 'netz') this.funke(e);
    if (e.art === 'raschelt') this.vorrat.wirkung.geraschel(insBild(e), 'busch');
    // Eine Waffe erscheint oder wird abgelegt, und ein Ausgang schlägt wieder zu.
    if (e.art === 'waffeDa' || e.art === 'waffeHin') this.vorrat.wirkung.staub(insBild(e), 0.35);
    if (e.art === 'ausgangZu') { this.vorrat.wirkung.staub(insBild(e), 1); this.klappere(e, KLIRRT.panne); }
  }

  /** Ein guter Schwung wirft ein paar Tropfen und Fetzen vom Blatt, je mehr Treffer hintereinander, desto mehr. Klatscht es, raschelt nur das Laub. */
  private stiebe(e: Extract<EreignisSicht, { art: 'blatt' }>): void {
    const { wirkung } = this.vorrat, ort = { x: e.x, y: e.y + 0.7, z: e.z }, mehr = Math.min(e.folge, 5);
    if (e.was === 'schnellt') {
      wirkung.spritzt(ort, { zahl: 2 + mehr + (e.genau ? 4 : 0), farben: WASSERSPRITZER, wucht: 0.26 + 0.03 * mehr, gross: 0.07 });
      if (mehr > 1 || e.genau) wirkung.spritzt(ort, { ...LAUB, zahl: 1 + mehr, gross: 0.09 });
    } else if (e.was === 'daneben' || e.was === 'rutscht') wirkung.spritzt(ort, { ...LAUB, zahl: 4, gross: 0.11 });
  }

  /** Am Faden sprühen Funken, wo er einen erwischt. Ein Treffer bleibt sauber: Da schwingt nur das Netz nach. */
  private funke(e: Extract<EreignisSicht, { art: 'netz' }>): void {
    const { wirkung } = this.vorrat, ort = insBild(e);
    if (e.was !== 'huscht') wirkung.spritzt({ x: ort.x + 0.3 * e.hin, y: ort.y + 0.62, z: ort.z }, { zahl: e.was === 'zurueck' ? 14 : 9, farben: LASERFUNKEN, wucht: 0.42, gross: 0.06 });
  }

  entsorgen(): void {
    if (this.entsorgt) return;
    this.entsorgt = true;
    cancelAnimationFrame(this.laeuft);
    this.waechter.disconnect();
    // Nur den eigenen Rückruf: Löst eine andere Szene diese ab, hat sie ihren schon gesetzt.
    if (this.v.ablauf.beiAufbruch === this.filmAus) this.v.ablauf.beiAufbruch = null;
    this.vorrat.entsorgen();
    this.figuren.entsorgen();
    this.luft.entsorgen();
    if (this.flecken) { this.flecken.geometry.dispose(); (this.flecken.material as MeshBasicMaterial).dispose(); this.flecken.dispose(); }
    this.ringe?.entsorgen();
    this.bodenringe?.entsorgen();
    this.farbringe?.entsorgen();
    for (const w of this.auftritte) w.entsorgen();
    this.sonne.dispose();
    this.werk.entsorgen();
    this.renderer.dispose();
    // Browser erlauben nur wenige Zeichenflächen zugleich; ohne das hier bliebe diese bis zum Aufräumen belegt.
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }

  // ------------------------------------------------------------ Bildtakt

  /**
   * Zeichnet jedes Modell einmal auf einen einzigen Bildpunkt. Danach liegen alle Formen und Programme schon auf der
   * Grafikkarte; sonst stockt das Bild genau dann, wenn das erste Mal etwas zu Bruch geht.
   *
   * `einzeln`: ein Netz je Schritt, damit daneben eine Runde weiterläuft. Zuerst übersetzt die Grafikkarte alle Programme
   * nebenher, und erst wenn sie steht, wird gezeichnet; andersherum hielte das erste Zeichnen das Bild an.
   */
  *waermeVor(einzeln = true): Generator<void, void> {
    const { haus, dinge, flitzer, requisiten, waffen, terrarium, spuren, wirkung, tunnel, rohre, stadt, ameisen } = this.vorrat;
    const stuecke = [haus.gruppe, dinge.gruppe, flitzer.gruppe, ...(this.v.rolle === 'mensch' ? [requisiten.gruppe] : []), waffen.gruppe, terrarium.gruppe, spuren.netz, ...this.auftritte.flatMap((w) => w.netze), wirkung.gruppe, this.luft.gruppe, ...(this.v.rolle === 'mensch' ? [tunnel.gruppe, rohre.gruppe, stadt.gruppe, ameisen.gruppe] : []), ...this.figuren.gruppe.children, ...[this.ringe, this.bodenringe, this.farbringe].flatMap((r) => (r ? [r.netz] : [])), ...(this.flecken ? [this.flecken] : [])]
      .flatMap((o) => (einzeln && o.parent !== this.figuren.gruppe ? netze(o) : [o]));
    this.kamera.position.set(MITTE.x, 22, TERRARIENRAUM.z1 + 12);
    this.kamera.lookAt(MITTE.x, 0, MITTE.z);
    const wandelbar: Object3D[] = [], je = (o: Object3D, zeige: () => void): void => (o.userData.spaeter as Spaeteres)(zeige, this.v.rolle === 'mensch');
    this.szene.traverse((o) => { if (o.userData.spaeter) wandelbar.push(o); });
    // Erst alle anstoßen, dann zeichnen: So übersetzt die Grafikkarte sie nebeneinander statt eines nach dem anderen.
    for (const o of stuecke) { this.renderer.compile(o, this.kamera, this.szene); yield; }
    for (const o of wandelbar) { je(o, () => this.renderer.compile(o, this.kamera, this.szene)); yield; }
    if (einzeln) {
      // `isReady` fragt nur nach, statt zu warten; die Typen von three kennen es nicht.
      const uebersetzt = (): boolean => (this.renderer.info.programs as unknown as { isReady(): boolean }[] | null ?? []).every((p) => p.isReady());
      for (let i = 0; i < GEDULD && !uebersetzt(); i++) yield;
    }
    this.renderer.setViewport(0, 0, 1, 1);
    if (!einzeln) this.zeichneProbe(); else for (const o of stuecke) { this.zeichneProbe(stuecke, o); yield; }
    for (const o of wandelbar) { je(o, () => this.zeichneProbe(stuecke, o)); yield; }
    this.groesse();
  }
  /**
   * Alles zeigen, auch Verstecktes; mit `nur` von allen Stücken bloß das, zu dem es gehört. Die Sichtgruppen werden nicht gefragt: Von hier oben sähe
   * man weder das Aquarium noch den Wildgarten, und beide stockten dann, sobald jemand zum ersten Mal hinkommt.
   */
  private zeichneProbe(stuecke: readonly Object3D[] = [], nur?: Object3D): void {
    const verborgen: Object3D[] = [], lose: Object3D[] = [], gefragt: Sichtgruppe[] = [];
    this.szene.traverse((o) => {
      if (o instanceof Sichtgruppe && o.autoUpdate) { o.autoUpdate = false; gefragt.push(o); }
      if (!o.visible) { o.visible = true; verborgen.push(o); }
      if (o.frustumCulled) { o.frustumCulled = false; lose.push(o); }
    });
    const dran = new Set<Object3D>();
    for (let o: Object3D | null = nur ?? null; o; o = o.parent) dran.add(o);
    for (const o of stuecke) if (!dran.has(o)) o.visible = false;
    this.wache.an = false;
    this.renderer.render(this.szene, this.kamera);
    this.wache.an = true;
    for (const o of stuecke) o.visible = true;
    for (const o of gefragt) o.autoUpdate = true;
    for (const o of lose) o.frustumCulled = true;
    for (const o of verborgen) o.visible = false;
  }

  /** Wer während des Films weglaufen will, bekommt die Kamera zurück. */
  private readonly filmAus = (): void => this.film.abbrechen();
  /** Wer genug gesehen hat, wie er im Glas landet oder flieht. */
  ueberspringeFilm(): void { this.film.abbrechen(); }

  private readonly zeichne = (ms: number): void => {
    if (this.entsorgt || !this.vorn) return;
    this.laeuft = requestAnimationFrame(this.zeichne);
    const dt = this.zuletzt === 0 ? 0 : Math.max(0, Math.min(0.1, (ms - this.zuletzt) / 1000));
    this.miss((ms - this.zuletzt) / 1000);
    this.zuletzt = ms;
    this.uhr += dt;
    this.fuehreHand();
    const b = this.v.ablauf.bild(performance.now() / 1000);
    if (!b) return;
    // Ohne Haus im Bild steht auch niemand im Weg; `stelle` rechnet sie gleich neu.
    this.leiber = [];
    // Der Planet läuft beim Drehen sichtbar zurück: Dabei steht das Haus nicht als Bild fest, sondern wird weiter gezeichnet.
    const lebt = b.neu.alien.pflicht?.spiel === 'planet';
    if (!this.blende.bild(dt, b.fort, b.neu.alien.pflicht?.stufe ?? null, this.flug.unterwegs || lebt)) { this.werk.allein(this.renderer, this.kamera, dt, this.zeichneHaus); return; }
    this.fuehreFlucht(b, dt);
    if (this.lage && this.springt(b)) this.blendeUeber();
    this.stelle(b, dt);
    this.spiegle();
    this.zeichneHaus();
    this.werk.dazu(this.renderer, this.kamera, dt, this.flug.da || this.nahblick.nah);
    // Bis zum nächsten Bild zählt wieder die ruhige Kamera: für den Finger und für alles, was über einer Figur steht.
    this.kamera.quaternion.copy(this.ruhig);
    this.kamera.updateMatrixWorld();
    const { da, vor } = this.flug;
    if (da === this.angekommen) return;
    this.angekommen = da;
    this.v.beiAnkunft?.(da ? this.imBild(flugziel(vor!, this.kamera.aspect)) : null);
  };
  /** Der Spiegel im Bad: Menschen, Aliens und das Zimmer, sonst nichts. Bei niedriger Güte bleibt er ruhig. */
  private spiegle(): void {
    if (this.v.guete !== 'hoch' || this.v.rolle !== 'mensch') return;
    const { haus } = this.vorrat, { glas, zimmer } = haus.spiegel, alle = [this.frei, this.autofrei, this.tierfrei, ...this.dabei.map((w) => w.frei)];
    glas.spiegle(this.renderer, this.szene, haus.gruppe, new Set([zimmer, this.figuren.gruppe, ...this.dabei.map((w) => w.modell.gruppe)]), this.kamera, this.uhr, (k, b, h) => {
      alle.reduceRight<() => void>((zeichne, f) => () => f.fremd(k, b, h, zeichne), () => this.renderer.render(this.szene, k))();
    });
  }
  private readonly zeichneHaus = (): void => {
    // three.js rechnet Figuren sonst erst beim Schattenwurf neu. Nach einem Schnitt ist, wer eben noch im Schatten der Sonne lag, dort nicht mehr dabei und fehlte ein Bild lang: Er stand noch am alten Ort.
    if (this.kamera.position.distanceTo(this.zeichnete) > SCHNITTWEIT) this.renderer.info.render.frame++;
    this.zeichnete.copy(this.kamera.position);
    this.werk.ohneErsetztes(this.vorrat.haus.gruppe, () => this.renderer.render(this.szene, this.kamera));
  };
  /** Von hier aus entstand das letzte Bild. */
  private readonly zeichnete = new Vector3();
  private angekommen = false;
  private schautZu(b: Ablaufbild): boolean { return this.v.rolle === 'mensch' && b.eigen === null; }
  /** Gehört die Kamera gerade einem Film oder gleich? */
  get filmt(): boolean { return this.film.an || this.vorDemGlas; }
  /** Im letzten Bild war man selbst noch dabei. */
  private spielte = false;
  /** Man ist raus oder entkommen, aber im Bild, das die anderen einen Wimpernschlag später zeigt, ist man noch da. So lange bleibt die Kamera, wo sie ist. */
  private get vorDemGlas(): boolean {
    const s = this.v.ablauf.sicht;
    return this.spielte && s !== null && s.ich.figur === null && s.stand.some((e) => e.id === s.ich.mensch && (e.lage === 'raus' || (e.lage === 'frei' && this.hinausDurch !== null)));
  }
  /** Durch welchen Ausgang man zuletzt aus dem Haus kam, welcher Film dazu läuft (`fluchtweg`, `momoweg`) und seit wann (s). */
  private ausgang: number | null = null;
  private hinausDurch: number | null = null;
  private fluchtzeit: number | null = null;
  /** Einmal je Bild, vor allem anderen: Von hier an steht fest, welcher Augenblick des Films gerade gilt. Wer erst später dazukommt, sieht ihn nicht. */
  private fuehreFlucht({ neu, bis, eigen, frisch }: Ablaufbild, dt: number): void {
    const ich = neu.ich.mensch, frei = ich !== null && !eigen && bis.stand.some((e) => e.id === ich && e.lage === 'frei');
    if (frei && frisch) this.hinausDurch = null;
    const vorher = this.fluchtzeit;
    this.fluchtzeit = !frei || this.hinausDurch === null ? null : vorher === null ? 0 : vorher + dt;
    if (this.fluchtzeit === null || !this.film.soll({ nr: FLUCHTFILM + this.hinausDurch!, t: this.fluchtzeit })) return;
    for (const m of fluchtmarken(this.hinausDurch!, vorher ?? -1e-6, this.fluchtzeit)) {
      if (m.klang) this.klinge(m.klang, m.ort, m.staerke, m.hoehe);
      if (m.staub) this.vorrat.wirkung.staub(m.ort, m.staub);
      if (m.teile) this.vorrat.wirkung.spritzt(m.ort, m.teile);
      if (m.beben && !this.sanft) this.wackeln.stoss(m.beben);
    }
  }
  /** Was der Film der Flucht in diesem Bild zeigt; `null`: Es läuft keiner. */
  private fluchtbild(): Fluchtbild | null {
    const t = this.fluchtzeit, weg = this.hinausDurch;
    return t !== null && weg !== null && this.film.soll({ nr: FLUCHTFILM + weg, t }) ? FLUCHTEN[weg]!.bild(t) : null;
  }
  /** Springt die Kamera im nächsten Bild? */
  private springt(b: Ablaufbild): boolean {
    const film = b.frisch ? null : this.filmauftrag(b);
    // Aus dem Film ins Glas springt sie nicht zurück: Von dort, wo er aufhört, fliegt, wer zuschaut, gleich weiter.
    // Eine Flucht endet weit draußen: Von dort zurückzufliegen dauerte zu lange, also wird übergeblendet.
    if (this.schautZu(b) && !this.film.soll(film)) return this.film.weitDraussen || (!this.vorDemGlas && this.zuschauer.blendet);
    return this.flug.blendet(this.auftrag(b)) || (!b.frisch && (this.film.blendet(film) || this.nahblick.blendet(this.amTerrarium(b))));
  }

  /** Wohin die Kamera des Alien soll, wenn es repariert. Wer nur zuschaut, bleibt über dem Haus. */
  private auftrag({ neu }: Ablaufbild): Flugauftrag | null {
    const p = this.v.rolle === 'alien' ? neu.alien.pflicht : null;
    return p && { stufe: p.stufe, spiel: p.spiel, seit: p.eigen ? Math.max(0, neu.zeit - p.eigen.seit) : 0 };
  }
  /** An welcher Aufgabe am Terrarium die eigene Figur gerade sitzt. */
  private amTerrarium({ neu, eigen }: Ablaufbild): TerrariumArt | null {
    const art = eigen ? neu.ich.knack?.aufgabe.art : undefined;
    return art !== undefined && istAmTerrarium(art) ? art : null;
  }
  /** Platzt am Kessel das Ventil, schaut der Film zuletzt durch die große Tür ins Wohnzimmer. Sie braucht einen Moment, bis sie offen ist. */
  private filmZeigtHeiztuer(b: Ablaufbild): boolean { const f = this.film.an ? this.filmauftrag(b) : null; return f?.nr === HEIZREGLER && f.t >= TUERBLICK - 0.5; }
  /** Wer die Kreatur zuletzt befreit hat. */
  private befreit: MenschId | null = null;
  /** Und wer zuletzt den Farbeimer gekippt hat. */
  private gekippt: MenschId | null = null;
  /** Die letzte eigene Sabotage (drei darf es in einer Runde geben), solange man dabeisteht. Wen die Hand packt oder die Faust umwirft, der muss wieder sehen, wo er ist. Und wer raus ist, sieht einmal, wie er im Glas landet. */
  private filmauftrag({ von, bis, t, neu, eigen }: Ablaufbild): Filmauftrag | null {
    const ich = neu.ich.mensch;
    if (ich !== null && !eigen && bis.stand.some((e) => e.id === ich && e.lage === 'raus')) return { nr: GLASFILM + ich, t: this.figuren.imGlas(ich)?.seit ?? 0 };
    if (this.fluchtzeit !== null && this.hinausDurch !== null) return { nr: FLUCHTFILM + this.hinausDurch, t: this.fluchtzeit };
    const s = ich === null ? undefined : bis.streiche.filter((e) => e.mensch === ich).at(-1), zeit = mische(von.zeit, bis.zeit, t), m = neu.menschen.find((e) => e.id === ich);
    // Der zweite Streich am Motor geht weiter: Das Schiff wirft einen ab und startet. Das sieht man zu Ende, auch wenn man dabei am Boden liegt.
    const start = bis.flieger.start, startet = s?.nr === MOTOR && start !== null && start >= s.seit;
    if (ich === null || !eigen || !m || neu.uhr.phase === 'ende' || m.zustand === 'zappelt' || (m.zustand === 'geworfen' && !(startet && zeit >= start))) return null;
    // Steht der Eimer wieder, war nichts: Jemand hat ihn vorher weggeholt.
    if (this.gekippt === ich && bis.eimer.lage !== 'steht' && zeit >= bis.eimer.seit! && zeit < bis.eimer.seit! + FARBENDE) return { nr: FARBFILM, t: zeit - bis.eimer.seit! };
    const k = bis.kreatur, los = this.befreit === ich && k && (k.lage === 'raus' || k.lage === 'wartet' || k.lage === 'frei') ? k.seit - (k.lage === 'raus' ? 0 : KREATUR.raus) - (k.lage === 'frei' ? KREATUR.wartet : 0) : null;
    // Zwei zugleich gibt es nicht, aber nacheinander: Es zählt, was zuletzt begann.
    if (los !== null && zeit >= los && (!s || s.seit < los)) return { nr: KREATURFILM, t: zeit - los };
    return s && zeit >= s.seit ? { nr: startet ? STARTFILM : s.nr, t: zeit - s.seit } : null;
  }
  /** Wer schon wie lange im Einmachglas ist, im letzten Bild. */
  private readonly glasWar = new Map<MenschId, number>();
  /** Plumps, Deckel, Klopfen: was man aus den Gläsern hört, im selben Augenblick, in dem man es sieht. */
  private hoereGlaeser({ neu, frisch }: Ablaufbild): void {
    if (frisch) this.glasWar.clear();
    for (const { id } of neu.stand) {
      const g = this.figuren.imGlas(id), ort = GLASPLATZ[id];
      if (!g) { this.glasWar.delete(id); continue; }
      for (const klang of glasklaenge(g.nummer, this.glasWar.get(id) ?? g.seit, g.seit)) {
        this.klinge(klang, ort);
        if (klang === 'glas_rein' && id === neu.ich.mensch) this.wackeln.stoss(0.35);
      }
      this.glasWar.set(id, g.seit);
    }
  }
  /** Wie weit jede Sabotage im letzten Bild war. */
  private readonly sabotageWar = new Map<number, number>();
  /** `u` im letzten Bild, solange die Inkursion zu hören ist; sonst `null`. */
  private inkursionWar: number | null = null;
  /** Der Klang bekommt je Bild, wie weit sie ist und wohin sie läuft. Wer den Film sieht oder selbst zurückdreht, hört sie ringsum, alle anderen aus dem Kasten. */
  private hoereInkursion(b: Ablaufbild, u: number): void {
    const laeuft = u > 0 || b.bis.streiche.some((s) => s.nr === PLANET);
    if (!laeuft) {
      if (this.inkursionWar !== null) this.inkursion(null, 0);
      this.inkursionWar = null;
      return;
    }
    const war = this.inkursionWar ?? u, film = this.film.an ? this.filmauftrag(b) : null, imFilm = film?.nr === PLANET;
    this.inkursionWar = u;
    const dreht = this.v.rolle === 'alien' && b.bis.alien.pflicht?.spiel === 'planet';
    this.inkursion(u, u > war + 1e-5 ? 1 : u < war - 1e-5 ? -1 : 0, imFilm || dreht ? undefined : PLANETORT);
  }
  private stelleSabotagen(b: Ablaufbild, zeit: number, dt: number): void {
    const { haus, wirkung } = this.vorrat, lagen = streicheAus(b.bis).map(({ nr, bereit }): Sabotagelage => {
      const s = b.bis.streiche.find((e) => e.nr === nr);
      return { nr, bereit, t: s && zeit >= s.seit ? zeit - s.seit : null };
    });
    haus.sabotagen(lagen, new Set(b.bis.alien.pannen.map((p) => p.spiel)), dt);
    // Der kleine Planet: eine Zahl, fertig gerechnet im Kern. Zwischen zwei Nachrichten läuft sie weich weiter.
    const planet = { ...b.bis, zeit, planet: { zurueck: mische(b.von.planet.zurueck, b.bis.planet.zurueck, b.t) } };
    const u = inkursionU(planet);
    const auftrag = this.filmauftrag(b);
    haus.inkursion(u, hebelStand(planet), zeit, this.v.rolle === 'mensch' && !(auftrag?.nr === PLANET && this.film.soll(auftrag)));
    this.hoereInkursion(b, u);
    if (b.frisch) this.sabotageWar.clear();
    for (const { nr, t } of lagen) {
      const vorher = this.sabotageWar.get(nr);
      if (t === null) { this.sabotageWar.delete(nr); continue; }
      this.sabotageWar.set(nr, t);
      if (b.frisch || (vorher === undefined && t > zeiten(nr).los)) continue;
      for (const m of marken(nr, vorher ?? 0, t)) {
        const da = insBild(m.ort);
        if (m.klang) this.klinge(m.klang, da, m.staerke, m.hoehe);
        if (m.staub) wirkung.staub(insBild({ ...m.ort, y: Math.max(0, m.ort.y - 0.3) }), m.staub, 0.42);
        if (m.teile) wirkung.spritzt(da, m.teile);
        // Im Film ist man mittendrin, auch wenn die Figur am anderen Ende des Zimmers steht.
        const dabei = this.film.an;
        if (m.beben) { if (dabei) this.wackeln.stoss(m.beben); else this.bebe(m.ort, { ...BEBEN.sabotage, kraft: m.beben }, BEBEN.sabotageSelbst * m.beben); }
        if (m.blitz && !this.sanft && (dabei || this.weitWeg(m.ort) < BEBEN.sabotage.weit)) this.blitz = Math.max(this.blitz, m.blitz * (dabei ? 1 : 0.6));
      }
    }
  }
  /** Statt des Flugs, wenn weniger Bewegung eingestellt ist: Die alte Ansicht bleibt als Bild liegen und vergeht über der neuen. */
  private blendeUeber(): void {
    const { domElement: von } = this.renderer, bild = document.createElement('canvas');
    Object.assign(bild, { className: 'sk-ueber', width: von.width, height: von.height });
    bild.style.animationDuration = `${FLUG.blende}s`;
    bild.addEventListener('animationend', () => bild.remove());
    // Die Zeichenfläche ist nach jedem Bild leer. Es muss im selben Zug noch einmal entstehen.
    this.renderer.render(this.szene, this.kamera);
    bild.getContext('2d')?.drawImage(von, 0, 0);
    this.v.halter.append(bild);
  }

  private miss(dt: number): void {
    // Ein Reiter im Hintergrund zeichnet nicht; die Pause danach sagt nichts über das Gerät.
    if (dt <= 0 || dt > 0.5) { this.messzeit = this.messbilder = 0; return; }
    this.messzeit += dt;
    this.messbilder++;
    if (this.messzeit < 1) return;
    this.bilderJeSekunde = Math.round(this.messbilder / this.messzeit);
    this.messzeit = this.messbilder = 0;
    this.langsam = this.bilderJeSekunde < 36 ? this.langsam + 1 : 0;
    if (this.langsam === 4) this.v.zuLangsam?.();
  }

  private groesse(): void {
    const r = this.v.halter.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return;
    this.renderer.setSize(r.width, r.height, false);
    this.kamera.aspect = r.width / r.height;
    this.rand = r;
    this.blende.nochmal();
  }

  /** Vom Bildschirm ins Haus. Je Bild neu: Schiebt sich das Bild unter einem ruhenden Finger weiter, zeigt er woandershin. */
  private fuehreHand(): void {
    if (!this.zeiger || !this.v.ablauf.handFrei || this.flug.vor !== null) return;
    this.ziel = this.strahl(this.zeiger);
    if (this.ziel) this.v.ablauf.fuehre(this.ziel);
  }
  /** Blickrichtung durch diese Stelle des Bildschirms, in `p`. */
  private sehstrahl(z: Zeiger): Vector3 {
    const r = this.rand;
    return this.p.set(((z.x - r.left) / r.width) * 2 - 1, 1 - ((z.y - r.top) / r.height) * 2, 0.5).unproject(this.kamera).sub(this.kamera.position).normalize();
  }
  private strahl(z: Zeiger): Punkt | null {
    return this.lage ? strahlAufArena(this.kamera.position, this.sehstrahl(z), this.zeigbar(this.v.ablauf.sicht)) : null;
  }
  /** Worauf ein Finger für die eigene Figur zeigt: auf den Boden in Höhe ihrer Füße. */
  zeigtAuf(z: Zeiger, figur: Punkt3): Fingerzeig | null {
    if (!this.lage) return null;
    const f = insBild(figur);
    const o = this.kamera.position, { x, y, z: tief } = this.sehstrahl(z), flach = Math.hypot(x, tief) || 1, fuss = this.aufSchirm(f);
    const weg = y < -1e-3 && o.y > f.y ? Math.min(FERN, ((f.y - o.y) / y) * flach) : FERN;
    // So viele Bildpunkte ist ein Meter groß, der bei der Figur aufrecht steht.
    const jeMeter = this.rand.height / (2 * Math.tan((this.kamera.fov * Math.PI) / 360) * Math.hypot(o.x - f.x, o.y - f.y, o.z - f.z));
    return {
      boden: { x: o.x + (x / flach) * weg, z: o.z + (tief / flach) * weg },
      weit: fuss ? Math.hypot(fuss.x + this.rand.left - z.x, fuss.y + this.rand.top - z.y) / jeMeter : Infinity,
    };
  }

  /** Dasselbe an der Wand: Dort zählt nicht der Boden, sondern wo der Finger im Bild neben ihr liegt. So weit weg (Anteil der kürzeren Seite) läuft sie voll. */
  zeigtDaneben(z: Zeiger, figur: Punkt3): { rechts: number; vor: number } {
    const o = insBild(figur), p = this.aufSchirm({ x: o.x, y: o.y + 0.8, z: o.z });
    if (!p) return { rechts: 0, vor: 0 };
    const s = Math.min(this.rand.width, this.rand.height), x = (z.x - p.x - this.rand.left) / s, y = (p.y + this.rand.top - z.y) / s, weit = Math.hypot(x, y);
    if (weit < 0.06) return { rechts: 0, vor: 0 };
    const k = Math.min(1, weit / 0.2) / weit;
    return { rechts: x * k, vor: y * k };
  }

  /** Wen das Alien greifen kann, so wie er gerade zu sehen ist. In den Schuhkarton langt es nicht. */
  private greifbare(): MenschId[] {
    return (this.v.ablauf.sicht?.menschen ?? []).filter((m) => !imKarton(m) && !m.blinkt && !this.gegriffen(m.id) && this.figuren.gruppeVon(m.id)).map((m) => m.id);
  }
  private ortVon(id: MenschId): Punkt3 | null { const g = this.figuren.gruppeVon(id); return g && { x: g.position.x, y: g.position.y, z: g.position.z }; }
  private menschBei(z: Zeiger): MenschId | null {
    let bester: MenschId | null = null, weit: number = FINGER;
    for (const id of this.greifbare()) {
      const o = this.ortVon(id)!;
      // Von den Füßen bis zum Scheitel: Wer auf den Kopf tippt, meint ihn auch.
      for (const hoch of [0.1, 0.6, 1.1]) {
        const p = this.aufSchirm({ x: o.x, y: o.y + hoch, z: o.z }), d = p ? Math.hypot(p.x + this.rand.left - z.x, p.y + this.rand.top - z.y) : Infinity;
        if (d < weit) { weit = d; bester = id; }
      }
    }
    return bester;
  }
  /** Seine Kreatur, wenn sie draußen herumläuft und es sie sieht. */
  private tierDa(): Punkt3 | null { const k = this.v.ablauf.sicht?.kreatur; return this.v.rolle === 'alien' && k?.lage === 'frei' ? this.kreatur.pose : null; }
  private tierBei(z: Zeiger): Punkt3 | null {
    const o = this.tierDa(), p = o && this.aufSchirm({ x: o.x, y: o.y + 0.4, z: o.z });
    return p && Math.hypot(p.x + this.rand.left - z.x, p.y + this.rand.top - z.y) < FINGER ? o : null;
  }
  /** `y`: Nur wer ungefähr so hoch steht; ein Griff auf den Boden holt niemanden vom Tisch. */
  private naechster(p: Punkt, weit: number, y: number | null = null): MenschId | null {
    let bester: MenschId | null = null;
    for (const id of this.greifbare()) {
      const o = this.ortVon(id)!, d = Math.hypot(o.x - p.x, o.z - p.z);
      if (d <= weit && (y === null || Math.abs(o.y - y) <= ALIEN.griffHoehe) && freieSicht(p, o)) { weit = d; bester = id; }
    }
    return bester;
  }

  // ------------------------------------------------------------ Stellen

  private stelle(b: Ablaufbild, dt: number): void {
    this.dabei = aliensIn(b.neu).map((a) => this.auftritte[a.nr]!);
    const { vorrat } = this, zeit = mische(b.von.zeit, b.bis.zeit, b.t);
    // Die Hand darf sich erst noch auflösen; danach kommt sie frisch wieder.
    const loestSichAuf = this.stelleHandWeg(b, dt);
    if (b.frisch) {
      for (const w of this.auftritte) { w.klopfte = null; if (!loestSichAuf || w !== this.erstes) w.neu(); }
      vorrat.haus.neu();
      this.krachklang.neu();
      vorrat.wirkung.neu();
      this.wackeln.neu();
      this.echos.length = 0;
      this.wartet.length = 0;
    }
    const netz = this.netzUnten(b);
    this.unten = b.frisch ? (netz === null ? 0 : 1) : Math.max(0, Math.min(1, this.unten + (netz === null ? -dt : dt) / HINUNTER));
    this.trage(b.hand ? b.neu.zeit : zeit, zeit);
    this.v.beiBild?.(zeit);
    this.steht = Math.max(0, this.steht - dt);
    const zier = this.steht > 0 ? dt * 0.08 : dt;
    this.stelleAliens(b, dt, zier);
    for (; this.vorlauf > 0; this.vorlauf--) this.stelleAliens(b, 0.1);
    vorrat.haus.durchgaenge(nochOffen(b.bis), b.bis.ich.rolle === 'mensch' ? (d) => freigeschaltet(d, b.bis.werkzeuge) : undefined);
    vorrat.haus.kaesten(b.bis.kaesten);
    this.stelleSabotagen(b, zeit, dt);
    vorrat.haus.glaeser(b.bis.stand.filter((s) => s.lage === 'raus').map((s) => s.id), b.frisch);
    vorrat.haus.krater(b.bis.krater, zeit);
    vorrat.haus.dellen(b.bis.dellen, klebende(b.neu, b.eigen), zeit, this.vonOben);
    const tueren = this.offeneTueren(b);
    vorrat.haus.gartentueren(tueren);
    vorrat.haus.garagentor(this.torOffen(b));
    vorrat.haus.badtuer(this.torOffen(b, BADTUER, imBad));
    vorrat.haus.heiztuer(this.torOffen(b, HEIZTUER, imHeizraum) || aliensIn(b.bis).some((a) => a.pflicht?.spiel === 'heizung') || this.filmZeigtHeiztuer(b));
    vorrat.haus.wanne(b.bis.wanne, zeit, b.bis.menschen);
    vorrat.haus.dach(dachweite(b.bis.dach, zeit), dachFrei(b.bis.dach, zeit));
    vorrat.haus.eimer(b.bis.eimer, zeit);
    vorrat.haus.pflanze(b.bis.pflanze, zeit);
    vorrat.haus.post(b.bis.post, b.bis.dinge[postding(b.bis.post.lieferung)]?.lage !== 'fehlt', b.bis.werkzeuge.some((w) => !w.da && w.x === FUNDPLATZ.x && w.z === FUNDPLATZ.z), zeit);
    // Das Alien sieht über dem Schnitt keine Flügel; hörte es sie, verriete ihm der Klang mehr als sein Bild.
    if (this.v.rolle === 'mensch') this.bildklang.gartentueren(tueren, b.frisch);
    vorrat.spuren.stelle(b.bis.spuren, b.bis.zeit, b.bis.sitze);
    for (const w of this.dabei) this.stelleWelle(w, b, zeit);
    this.stelleFlitzer(b, zier);
    this.stelleTerrarium(b, zier);
    this.figuren.fischsteil = vorrat.haus.aquarium.steil;
    this.figuren.kurbel = vorrat.haus.kurbel(dammbild(b.neu), dt);
    this.stelleMenschen(b, zier);
    this.laub.bild(this.figuren.fuesse, zier);
    this.stelleAquarium(b, zeit);
    vorrat.haus.liane(this.figuren.fuesse);
    vorrat.haus.lasernetz(this.figuren.fuesse, [this.kreatur.pose, this.autolage].filter((p) => p !== null), b.neu.ich.mensch);
    // Das Alien hört davon nichts: Wo gerade gekurbelt wird oder das Eichhörnchen schimpft, soll es selbst sehen.
    for (const l of vorrat.haus.wildfluchten(this.figuren.fuesse)) if (this.v.rolle === 'mensch') this.klinge(l.name, l.ort, 1, l.hoehe);
    this.luft.stelle(b, zeit, zier);
    for (const a of vorrat.haus.betritt(this.figuren.fuesse)) this.krachklang.taste(a.stelle, a.taste);
    this.stelleKamera(b, dt);
    this.stelleSonne();
    this.stelleSchilder(b, dt);
    this.stelleTunnel(b, netz, zeit);
    this.stelleStadt(b, zeit, dt);
    // Das Alien sieht sie nicht: Erschreckte Ameisen oder eine Lücke in ihrer Straße verrieten ihm, wo jemand steht.
    this.ameisen.stelle(this.unten < 0.5 && this.v.rolle === 'mensch' ? { zeit, startwert: stadtAus(b.bis)?.wurf ?? 0, kamera: this.kamera, eigen: b.eigen, menschen: b.bis.menschen.flatMap((m) => this.figuren.gruppeVon(m.id)?.position ?? []) } : null, dt);
    this.stelleZeichen(b, dt);
    this.blitz *= Math.exp(-BLITZ.fall * dt);
    // Wer dem Auto zusieht, sieht auch, wie das Licht ausgeht.
    const film = this.film.an ? this.filmauftrag(b) : null, hell = (1 - UNTEN_DUNKEL * this.unten) * (1 - FILM_DUNKEL * (film?.nr === AUTO ? lichtAus(film.t) : 0)) * (1 + (vorrat.stadt.helligkeit() - 1) * (b.eigen ? this.kameraMensch.stadtnaehe : this.zuschauer.stadtnaehe));
    this.himmel.intensity = HIMMEL * hell + BLITZ.hell * this.blitz;
    this.sonne.intensity = 2 * hell;
    vorrat.haus.aktualisieren(dt);
    // Drinnen ist über den Mauern Papier wie eine Zimmerdecke, draußen Himmel.
    this.hintergrund.lerpColors(DECKE, LUFT, vorrat.haus.himmel());
    const abend = this.flucht?.abend ?? 0;
    if (abend > 0 || this.warAbend) {
      this.warAbend = abend > 0;
      this.hintergrund.lerp(ABEND.luft, abend);
      this.himmel.color.lerpColors(WEISS, ABEND.oben, abend);
      this.sonne.color.lerpColors(this.sonnenfarbe, ABEND.sonne, abend);
      for (const l of [this.himmel, this.sonne]) l.intensity *= mische(1, ABEND.hell, abend);
    }
    // Enten hört nur, wer sie sieht oder daneben steht: Dem Alien verrieten sie sonst, dass dort jemand ist.
    const quakt = vorrat.haus.wildwelt.schnattert();
    if (quakt && this.v.rolle === 'mensch') this.klinge('ente_schnattert', quakt);
    this.krachklang.aktualisieren(dt);
    vorrat.dinge.aktualisieren(dt);
    vorrat.waffen.aktualisieren(dt);
    vorrat.wirkung.aktualisieren(zier);
    if (this.unten > 0) vorrat.tunnel.aktualisieren(dt);
  }

  /** Ihre Schatten reichen nur über das Haus. Schaut die Kamera in den Wildgarten, rückt sie dorthin; an seiner Hecke sieht man davon nichts. */
  private stelleSonne(): void {
    const l = this.lage;
    if (!l) return;
    const r = richtungAus(l.gier, l.neigung), t = r.y < -0.05 ? Math.min(-l.ort.y / r.y, 200) : 5, wild = imWildgarten({ x: l.ort.x + r.x * Math.max(0, t), z: l.ort.z + r.z * Math.max(0, t) });
    if (wild === this.sonneWild) return;
    this.sonneWild = wild;
    const m = wild ? WILDMITTE : MITTE;
    this.sonne.position.set(m.x - 10, 52, m.z + 15);
    this.sonne.target.position.set(m.x, 0, m.z);
    this.sonne.target.updateMatrixWorld();
  }
  private sonneWild = false;

  /** Was inzwischen auf dem Bild geschehen ist: Einschläge, abgestellte Möbel und wer eben aufschlägt. `zeit`: So weit ist die Hand, `figuren`: so weit sind die anderen. */
  private trage(zeit: number, figuren: number): void {
    if (this.wartet.length === 0) return;
    // Der eigene Sturz kommt aus der Vorhersage und ist schon auf dem Bild.
    const reif = (e: EreignisSicht): boolean => (e.art === 'landung' || e.art === 'rumms' || e.art === 'platsch' || e.art === 'absturz' || e.art === 'klebt' || e.art === 'pelltAb' ? this.selbst(e.mensch) || e.um <= figuren : e.um <= (KRACHT.has(e.art) ? figuren : zeit));
    const jetzt = this.wartet.filter(reif);
    this.wartet = this.wartet.filter((e) => !jetzt.includes(e));
    const { wirkung, dinge } = this.vorrat;
    for (const e of jetzt) {
      if (e.art === 'schlag') {
        wirkung.einschlag({ ort: insBild(e), umkreis: SCHLAG.umkreis, bruch: e.dinge.map((nr) => DINGE[nr]!.art) });
        dinge.huepfe(e, SCHLAG.umkreis);
        this.klappere(e, KLIRRT.schlag);
        this.bebe(e, BEBEN.schlag, BEBEN.schlagSelbst);
        const nah = this.v.rolle === 'alien' ? 0.7 : ausDerFerne(this.weitWeg(e), 3, 18);
        this.blitz = this.sanft ? 0 : nah;
        if (nah > 0) this.steht = STEHT;
      } else if (e.art === 'dingHin') {
        const { b, t } = DINGMASS[DINGE[e.ding]!.art], schwer = Math.min(1, (b * t) / 3);
        wirkung.staub(insBild(e), 0.4 + 0.6 * schwer);
        this.klappere(e, KLIRRT.ding, 0.4 + 0.6 * schwer);
        this.bebe(e, { ...BEBEN.ding, kraft: BEBEN.ding.kraft * (0.4 + 0.6 * schwer) }, BEBEN.dingSelbst * schwer);
      } else if (e.art === 'landung' || e.art === 'absturz') this.pralle(e);
      else if (e.art === 'klebt' || e.art === 'pelltAb') zerbroeselt(wirkung, e);
      // Es spritzt über dem Wasser, nicht an den Füßen.
      else if (e.art === 'platsch') wirkung.spritzt({ x: e.x, y: e.y + PEGEL.tief, z: e.z }, { zahl: e.laut ? 18 : 6, farben: WASSERSPRITZER, wucht: e.laut ? 0.62 : 0.28, gross: e.laut ? 0.16 : 0.1 });
      else if (e.art === 'eimerKnallt') {
        const da = insBild({ ...e, y: 0.2 });
        wirkung.aufprall({ ort: da, wucht: 1, ruhig: this.sanft });
        wirkung.spritzt({ ...da, y: da.y + 0.5 }, { zahl: 26, farben: [eimerton(e.farbe)], wucht: 1, gross: 0.2 });
        dinge.huepfe(e, 5);
        this.klappere(e, KLIRRT.schlag, 0.8);
        this.bebe(e, { ...BEBEN.ding, kraft: BEBEN.ding.kraft * 1.8 }, BEBEN.dingSelbst * 1.4);
      } else if (e.art === 'aufgestemmt') {
        wirkung.staub(e, 1, 1.2);
        dinge.huepfe(e, 3);
        this.klappere(e, KLIRRT.schlag, 0.7);
        this.bebe(e, { ...BEBEN.ding, kraft: BEBEN.ding.kraft * 1.6 }, BEBEN.dingSelbst);
      } else if (e.art === 'einsteigen') this.vorrat.flitzer.ruettle(0.35);
      else if (e.art === 'rumms' || e.art === 'flitzerKracht') this.krache(e, e.wucht);
      else if (e.art === 'panne') this.klappere(STATIONEN[e.spiel], KLIRRT.panne);
    }
  }
  private selbst(mensch: number): boolean { return this.v.ablauf.sicht?.ich.mensch === mensch; }
  /** Ein Umgeworfener schlägt auf, am Boden oder an einer Wand. Je weiter er flog, desto mehr geht dabei hoch. */
  private pralle({ mensch, wucht = 0, wand, ...ort }: Extract<EreignisSicht, { art: 'landung' | 'absturz' }>): void {
    const { wirkung, dinge } = this.vorrat, selbst = this.selbst(mensch), k = Math.max(0, Math.min(1, (wucht - WUCHT.sanft) / (WUCHT.hart - WUCHT.sanft)));
    this.figuren.pralle(mensch, k, wand);
    if (k <= 0) return;
    const stelle = insBild(ort);
    wirkung.aufprall({ ort: stelle, wucht: k, wand, ruhig: this.sanft });
    dinge.huepfe(ort, mische(AUFPRALL.huepft[0], AUFPRALL.huepft[1], k));
    this.klappere(stelle, KLIRRT.aufprall, k);
    // Wer gerade einem Film zusieht, dem wackelt niemand anders das Bild. Und wer Ruhe eingestellt hat, dem gar nichts.
    if (this.sanft || (this.film.an && !selbst)) return;
    this.bebe(ort, { ...BEBEN.aufprall, kraft: BEBEN.aufprall.kraft * Math.sqrt(k) }, BEBEN.aufprallSelbst * Math.sqrt(k));
    const nah = this.v.rolle === 'alien' ? 0.5 : selbst ? 0.8 : 0.6 * ausDerFerne(this.weitWeg(ort), 2, 12);
    if (k < AUFPRALL.steht || nah <= 0) return;
    this.blitz = Math.max(this.blitz, nah * k);
    this.steht = STEHT;
  }
  /** Das Auto ist gegen etwas gekracht oder aufgeschlagen. */
  private krache(ort: Punkt3, wucht: number): void {
    const { flitzer, wirkung, dinge } = this.vorrat, k = klemme(wucht / FLITZT.hart, 0.3, 1);
    flitzer.ruettle(k);
    wirkung.staub(insBild(ort), k, 0.8);
    dinge.huepfe(ort, 1.5 * k);
    this.klappere(ort, KLIRRT.rumms, k);
    if (!this.sanft && !this.film.an) this.bebe(ort, { ...BEBEN.rumms, kraft: BEBEN.rumms.kraft * Math.sqrt(k) }, BEBEN.rummsSelbst * k);
  }
  /** Was dort lose steht oder hängt, klappert, und Geschirr hört man auch. */
  private klappere(ort: Punkt, { weit, kraft }: { weit: number; kraft: number }, anteil = 1): void { this.krachklang.klirre(this.vorrat.haus.beben(ort, weit, kraft * anteil)); }
  /** Wie weit ist das von dem weg, dem man zusieht? */
  private weitWeg(ort: Punkt3): number {
    const f = this.v.ablauf.sicht?.ich.figur ?? this.lage?.ort;
    return f ? Math.hypot(ort.x - f.x, ort.z - f.z) : Infinity;
  }
  private bebe(ort: Punkt3, { kraft, nah, weit }: { kraft: number; nah: number; weit: number }, selbst: number): void {
    // Wer von oben zuschaut, spürt es wie das Alien.
    if (this.v.rolle === 'alien' || (!this.v.ablauf.sicht?.ich.figur && !this.zuschauer.nah && !this.filmt)) this.wackeln.stoss(selbst);
    else this.wackeln.stoss(kraft * ausDerFerne(this.weitWeg(ort), nah, weit));
  }
  private tritt(ort: Punkt3, staerke: number): void {
    this.bebe(ort, { ...BEBEN.schritt, kraft: BEBEN.schritt.kraft * (0.55 + 0.45 * staerke) }, BEBEN.schrittSelbst * staerke);
    // Seine eigenen Füße sieht es nicht; Staub aus dem Nichts verstünde niemand.
    if (this.v.rolle === 'mensch' && this.weitWeg(ort) < 24) this.vorrat.wirkung.staub(ort, Math.min(1, staerke));
    this.klappere(ort, KLIRRT.schritt, staerke);
    this.v.beiAlienschritt?.(ort, staerke);
  }

  /** 0 da, 1 aufgelöst: die eigene Hand, während das Alien repariert. */
  private handWeg = 0;
  /** Wo die eigene Hand zuletzt schwebte. */
  private handOrt: Punkt | null = null;
  /** Gibt zurück, ob sie gerade dabei ist, sich aufzulösen. */
  private stelleHandWeg(b: Ablaufbild, dt: number): boolean {
    if (this.v.rolle !== 'alien') return false;
    if (b.hand) this.handOrt = { ...b.hand };
    this.handWeg = !b.fort ? Math.max(0, this.handWeg - dt / HAND_WEG) : this.handOrt ? Math.min(1, this.handWeg + dt / HAND_WEG) : 1;
    return b.fort && this.handWeg < 1;
  }

  /** `zier`: Im Augenblick des Einschlags hält die Geste an, der Weg der Hand nicht: Sie holte ihn sonst auf einen Schlag nach. */
  private stelleAliens(b: Ablaufbild, dt: number, zier = dt): void {
    for (const w of this.dabei) this.stelleAlien(w, b, dt, zier);
    const s = b.hand ? b.neu : b.bis, alle = aliensIn(s), zeit = b.hand ? s.zeit : mische(b.von.zeit, s.zeit, b.t);
    this.vorrat.dinge.stelle({
      dinge: s.dinge, werkzeuge: s.werkzeuge, zeit, gemeint: alle.flatMap((a) => a.anlauf?.ding ?? []),
      hand: (ding) => { const a = alle.find((e) => e.haelt?.nr === ding); return a ? this.auftritte[a.nr]!.ort : null; },
    });
    this.vorrat.waffen.stelle(waffenlagen({ waffen: s.waffen, durchgaenge: s.durchgaenge, aliens: alle, zeit, hand: (nr) => this.auftritte[nr]!.ort, koerper: (nr) => this.auftritte[nr]!.modell.ort }));
  }
  private stelleAlien(w: Auftritt, b: Ablaufbild, dt: number, zier: number): void {
    // Die eigene Hand folgt dem Neuesten, jede fremde dem, was man auch von den Figuren sieht.
    const selbst = this.v.rolle === 'alien' && w === this.erstes, neu = selbst && b.hand !== null, s = neu ? b.neu : b.bis;
    const da = alienVon(s, w.nr), loestSichAuf = selbst && b.fort && this.handWeg < 1, a = loestSichAuf ? leereHand(da) : da, war = alienVon(b.von, w.nr).hand;
    const hand = (selbst ? b.hand ?? (loestSichAuf ? this.handOrt : null) : null) ?? { x: mische(war.x, a.hand.x, b.t), z: mische(war.z, a.hand.z, b.t) };
    const zeit = neu ? s.zeit : mische(b.von.zeit, s.zeit, b.t);
    const nurHand = this.v.rolle === 'alien' || (this.schautZu(b) && !this.vorDemGlas && (this.film.an || !this.zuschauer.nah));
    // Wer sich ein Stück losreißt, reißt an der Hand. Das Alien spürt es, und der in der Hand auch.
    const riss = w.fuehrung.stelle(a, s.dinge, zeit, hand, dt, s.menschen.find((m) => m.id === a.traegt?.id)?.zappeln ?? 0, b.um);
    if (riss && (selbst || a.traegt!.id === b.neu.ich.mensch)) this.wackeln.stoss(BEBEN.riss);
    w.gesten.aktualisieren(zier);
    // Wer mit seinen Augen schaut, sieht nur Hand und Unterarm, auch vom anderen: Zwölf Meter Körper stünden ihm vor dem halben Zimmer.
    w.modell.nurHand(nurHand);
    w.modell.aktualisieren(dt);
    this.geistere(w, b.frisch);
  }

  /** Die eigene Hand richtet sich nur nach sich selbst, denn vom Körper sieht das Alien nichts. */
  private geistere(w: Auftritt, frisch: boolean): void {
    const { modell, fuehrung } = w, vorher = w.geist, hand = w.ort, koerper = this.v.rolle === 'mensch' ? modell.geist : 0;
    w.geist = Math.max(fuehrung.geist, koerper);
    // Man hört es, sobald es anfängt: So weiß auch das Zimmer dahinter Bescheid.
    if (!frisch && vorher < 0.4 && w.geist >= 0.4) this.v.beiAlienschritt?.(koerper > fuehrung.geist || !hand ? { x: modell.ort.x, y: modell.ort.boden, z: modell.ort.z } : hand, GEISTERT);
  }

  private staubfahne = 0;
  private flucht: Fluchtbild | null = null;
  /** War im letzten Bild Abend? Dann muss das Licht noch einmal zurück. */
  private warAbend = false;
  private faehrtDavon = false;
  private stelleFlitzer(b: Ablaufbild, dt: number): void {
    const f = (this.flucht = this.fluchtbild()), { flitzer, haus, requisiten } = this.vorrat;
    haus.nachbar(f?.wagen ?? null);
    requisiten.stelle(f, this.fluchtzeit ?? 0);
    if (f) {
      this.autolage = null;
      // Sie steht noch offen, solange er hinausfährt.
      if (this.hinausDurch === HAUSTUERKLAPPE) haus.schranke(this.fluchtzeit! < FLUCHT_DURCH_SCHRANKE, true);
      flitzer.stelle(f.flitzer ? { ...f.flitzer, lage: 'faehrt', boden: f.flitzer.y, zappelt: null } : null, dt, !this.faehrtDavon);
      this.faehrtDavon = f.flitzer !== undefined;
      return;
    }
    const l = (this.autolage = this.auto.bild(b, dt, (nr) => this.auftritte[nr]!.ort, this.fest(b.bis)));
    this.vorrat.flitzer.stelle(l, dt, l?.sofort);
    haus.schranke(l !== null && l.lage === 'faehrt' && vorSchranke(l));
    this.rumpelt(l, dt);
    if (!l || l.lage === 'hand' || l.tempo < FLITZT.fahne || l.y - l.boden > 0.15 || (this.staubfahne += dt) < FLITZT.takt) return;
    this.staubfahne = 0;
    this.vorrat.wirkung.fahne({ x: l.x - Math.sin(l.winkel) * 0.6, y: l.y + 0.05, z: l.z - Math.cos(l.winkel) * 0.6 }, 0);
  }
  private streckentakt = 0;
  private rumpelt(l: Flitzerlage | null, dt: number): void {
    const nass = l !== null && inPfuetze(l), wo = l && l.lage === 'faehrt' && l.y - l.boden < 0.1 && (nass || imHolpern(l));
    this.streckentakt = wo ? this.streckentakt + dt : STRECKENTAKT.takt;
    if (!l || !wo || l.tempo < STRECKENTAKT.ab || this.streckentakt < STRECKENTAKT.takt) return;
    this.streckentakt = 0;
    if (nass) this.vorrat.wirkung.spritzt({ x: l.x, y: 0.9, z: l.z }, { zahl: 5, farben: WASSERSPRITZER, wucht: 0.34, gross: 0.09 });
    else this.vorrat.flitzer.ruettle(0.3);
    this.klinge(nass ? 'platsch_leise' : 'schritt_holz', l, 0.6);
  }
  /** Das große Aquarium: Wen ein Fisch trägt, bei dem ist er, und die Hand schiebt Wasser vor sich her. */
  private stelleAquarium(b: Ablaufbild, zeit: number): void {
    const { fuesse } = this.figuren;
    this.vorrat.haus.aquarium.stelle({
      zeit, fische: b.bis.fische, meiner: b.eigen?.figur.taucht?.fisch ?? null, leute: fuesse, hand: this.dabei.map((w) => w.ort).find((o) => o !== null) ?? null,
      geritten: (f) => { const p = fuesse.find((e) => e.mensch === f.reiter); return p ? { x: p.x, y: p.y + TAUCHEN.mitte, z: p.z, winkel: p.winkel ?? 0, neigung: 0 } : null; },
    });
  }
  private stelleTerrarium(b: Ablaufbild, dt: number): void {
    const l = this.kreatur.bild(b, dt, (nr) => this.auftritte[nr]!.ort, this.fest(b.bis), this.werk.feld?.spiel === 'gloeckchen', this.vonOben);
    // Um ihre Füße zieht das Wasser Ringe, und die Ameisen machen einen Bogen.
    this.biosphaerenklang.stelle(mische(b.von.zeit, b.bis.zeit, b.t), this.v.rolle === 'mensch' && !this.filmt ? b.eigen : null);
    const fuesse = b.bis.menschen.map((m) => (b.eigen && m.id === b.neu.ich.mensch ? b.eigen : m)).filter(hinterGlas).map((m) => ({ x: m.x, z: m.z, tempo: Math.min(1, m.tempo / MENSCH.tempo) }));
    this.vorrat.terrarium.stelle(this.flucht?.momo ? { ...l, kreatur: this.flucht.momo, blase: 0 } : l, { zeit: mische(b.von.zeit, b.bis.zeit, b.t), kamera: this.kamera.position, fuesse }, dt, l.sofort || this.flucht?.momo !== undefined);
  }
  private get autositz(): Autositz | null { const l = this.autolage; return l && l.fahrer !== null ? { mensch: l.fahrer, ort: this.vorrat.flitzer.sitz } : null; }

  private get tiersitz(): Tiersitz | null { const r = this.kreatur.reiter; return r && { mensch: r.mensch, ort: this.vorrat.terrarium.sitz, lage: r.ritt.lage, rest: r.ritt.rest }; }

  private stelleMenschen(b: Ablaufbild, dt: number): void {
    this.bildklang.boden = bodenAus(b.bis, this.fest(b.bis));
    this.figuren.stelle(b, dt, this.haelt, this.eigeneZeigen, this.bildklang.boden.fest, this.unten > 0.5 ? (this.imBlech ? 'rohr' : 'tunnel') : 'oben', this.autositz, this.flucht && { mensch: b.neu.ich.mensch!, bild: this.flucht.figur, sitz: this.flucht.flitzer && !this.flucht.flitzer.leer ? this.vorrat.flitzer.sitz : null }, this.tiersitz);
    this.hoereGlaeser(b);
    this.figuren.sterngroesse(b.eigen ? 1 : STERNE_VON_OBEN);
    for (const { ort, tempo } of this.figuren.rutscher) this.vorrat.wirkung.fahne(ort, tempo);
    if (!this.flecken) return;
    const l = this.figuren.flecken;
    // Der Abstand hängt an der Entfernung: Aus der Übersicht flimmerte ein Fleck einen Zentimeter über dem Boden.
    const luft = 0.012 + 0.0012 * (this.lage ? Math.max(0, this.lage.ort.y) : 0);
    l.forEach(([x, y, z, g], i) => this.flecken!.setMatrixAt(i, this.m.makeScale(g, 1, g).setPosition(x, y + luft, z)));
    this.flecken.count = l.length;
    this.flecken.visible = l.length > 0;
    this.flecken.instanceMatrix.needsUpdate = true;
  }
  private eigeneZeigen = true;
  private readonly lianenkamera = new Lianenkamera();
  private readonly steigblick = new Steigblick();

  private stelleKamera(b: Ablaufbild, dt: number): void {
    const { kamera } = this, { eigen: e } = b, { ich, alien, menschen } = b.neu;
    const g = e ? this.figuren.gruppeVon(ich.mensch!) : null, inHand = e !== null && this.gegriffen(ich.mensch!);
    let l: Kameralage;
    if (e) {
      this.spielte = true;
      this.zuschauer.neu();
      const ort = inHand && g ? g.getWorldPosition(this.p) : { x: e.x, y: bildhoehe(e), z: e.z };
      if (b.frisch) { this.kameraMensch.neu(e.winkel); this.lianenkamera.neu(); }
      const imBlatt = !inHand && !e.gefuehrt && e.figur.blatt !== null, um = this.lianenkamera.bild(dt, ort, imBlatt ? e.figur : null);
      const wischt = this.anWand ? kurz(this.kameraMensch.gier - this.warGier) : 0;
      // Wer fährt, reitet, schwimmt oder durch ein Rohr kommt, springt nicht von Brett zu Brett.
      const unterwegs = inHand || e.gefuehrt || imBlatt || e.figur.fahrt !== null || e.figur.ritt !== null || e.figur.schwimmt !== null || e.figur.taucht !== null || e.figur.gang !== null;
      if (b.frisch || unterwegs) this.steigblick.neu();
      const hinauf = unterwegs ? null : this.steigblick.ziel(dt, e, (nr) => b.neu.kaesten[nr]?.zustand === 'zu');
      const { x: sx, z: sz } = this.v.ablauf.richtung(), stick = Math.hypot(sx, sz);
      const k = this.kameraMensch.bild(dt, { x: um.x, y: um.y, z: um.z, winkel: e.winkel, tempo: e.gefuehrt ? 0 : e.tempo, faehrt: !e.gefuehrt && (e.figur.fahrt !== null || e.figur.ritt !== null), stadt: !inHand && imStadt(e.y), netz: !inHand && !e.gefuehrt && e.figur.netz ? { hin: e.figur.netz.hin, los: stick < 0.15 } : null }, kamera.aspect, this.netzUnten(b) !== null, inHand ? null : this.blickfang(e), inHand || e.gefuehrt ? null : imBlatt ? LIANENBLICK : brettziel(e) ?? eimerblick(e) ?? rutschziel(DURCHGAENGE[e.figur.gang?.nr ?? -1]?.art, e.figur.gang?.rueck) ?? sprungziel(e, DURCHGAENGE[kartonweg(b.neu.durchgaenge)?.nr ?? -1]) ?? baumziel(e) ?? hinauf, !inHand && !untenDrin(e.y) && (imIrrgang(ort) || inHoehle(ort)));
      if (b.frisch) this.nahblick.neu();
      const weg = e.gefuehrt || inHand ? null : e.figur.luftweg;
      if (b.frisch) { this.luftkamera.neu(); this.wandkamera.neu(); this.rittkamera.neu(); this.wasserkamera.neu(); this.deckelkamera.neu(); }
      // Beim Fliegen schaut man dorthin, wohin es geht; so steht der Stick nach der Landung richtig.
      if (weg?.art === 'flug') this.kameraMensch.gier = e.winkel;
      // Von der Wand zurück bleibt sie auf seiner Seite: Aus der alten Richtung flöge sie mitten durch ihn hindurch.
      if (this.wandkamera.an && this.lage) this.kameraMensch.gier = this.lage.gier;
      // Im Aquarium hat sie ihren eigenen Platz. Der Stick richtet sich dort nach dem, was man sieht.
      const taucht = e.gefuehrt || inHand ? null : e.figur.taucht, hub = this.kameraMensch.hub - this.warHub;
      // Am Kabel und auf seinem Deckel bleibt sie unter der Zimmerdecke. Springt er durch die Luke, geht es von dort weiter ins Wasser.
      const oben = this.deckelkamera.bild(dt, e.gefuehrt || inHand ? null : e, this.kameraMensch.gier, k, kamera.aspect, hub), nass = this.wasserkamera.bild(dt, e, taucht !== null, taucht?.fisch != null, this.kameraMensch.gier, oben.lage, kamera.aspect, hub);
      this.kameraMensch.vorbei = nass.dreht || oben.dreht;
      this.warHub = this.kameraMensch.hub;
      const wand = e.gefuehrt || inHand ? null : reitwand(e.figur), geritten = this.rittkamera.bild(dt, e, wand, this.naechsteHand(e), nass.lage, kamera.aspect, wischt);
      if (wand) this.kameraMensch.gier = Math.atan2(-wand.x, -wand.z);
      // Lässt sie los, geht es von der Wand fort in den Raum: Dorthin schaut man dann, und dorthin zeigt der Stick.
      else if (this.anWand && e.figur.ritt?.lage === 'segelt') this.kameraMensch.gier = e.figur.winkel;
      this.anWand = wand !== null;
      this.warGier = this.kameraMensch.gier;
      const sonst = this.wandkamera.bild(dt, e.gefuehrt || inHand ? null : wandlageVon(e.figur), this.luftkamera.bild(dt, weg, e, geritten, this.lage, kamera.aspect), this.lage, kamera.aspect, b.neu.dinge), nah = this.nahblick.bild(dt, this.amTerrarium(b), k, kamera.aspect) ?? this.kurbelblick.bild(b.frisch ? 1 : dt, kurbelaufgabe(b.neu) !== null, k, kamera.aspect) ?? this.ringblick.bild(b.frisch ? 1 : dt, markenaufgabe(b.neu) !== null, k, kamera.aspect), film = this.film.bild(b.frisch ? null : this.filmauftrag(b), sonst, this.lage, kamera.aspect);
      this.eigeneZeigen = film !== null || this.luftkamera.an || this.wandkamera.an || this.rittkamera.an || this.wasserkamera.an || this.deckelkamera.an || (k.figurZeigen && !this.nahblick.nah);
      this.filmziel = film?.ziel ?? null;
      l = film?.lage ?? nah ?? sonst;
    } else if (this.schautZu(b)) {
      // Wer im Glas landet, sieht das erst zu Ende; von dort fliegt die Kamera dann weiter.
      const auftrag = b.frisch ? null : this.filmauftrag(b), springt = this.film.weitDraussen && !this.film.soll(auftrag), war = this.lage, film = war && this.film.bild(auftrag, war, war, kamera.aspect);
      if (film || b.frisch || !this.vorDemGlas) this.spielte = false;
      l = film?.lage ?? (war && this.spielte ? war : this.zuschauer.bild(dt, { zuletzt: springt ? null : war, seiten: kamera.aspect, wo: (z) => this.woIst(z, b) }));
    } else {
      if (b.frisch) this.kameraAlien.springe();
      l = this.flug.bild(dt, this.auftrag(b), this.kameraAlien.bild(dt, (b.hand && this.erstes.ort) ?? b.hand ?? alien.hand, kamera.aspect), this.lage, kamera.aspect);
    }
    const fliegt = this.flug.vor !== null, imFilm = e !== null && this.film.an;
    this.v.ablauf.beiAufbruch = this.filmAus;
    // Wer die Dominosteine angestoßen hat, läuft sofort los, noch während die Kamera zu ihm zurückkommt.
    const film = imFilm ? this.filmauftrag(b) : null;
    this.v.ablauf.filmt = film !== null && film.nr !== DOMINO && film.t >= STREICH.ablauf[0]!.los;
    const flieht = this.flucht !== null, balken = imFilm || flieht;
    if (this.v.ablauf.flieht && !flieht) this.v.ablauf.gesehen = true;
    if (e) this.v.ablauf.gesehen = false;
    this.v.ablauf.flieht = flieht;
    if (this.v.halter.classList.contains('sk-film') !== balken) this.v.halter.classList.toggle('sk-film', balken);

    this.lage = l;
    kamera.position.set(l.ort.x, l.ort.y, l.ort.z);
    kamera.rotation.set(-l.neigung, l.gier + Math.PI, 0, 'YXZ');
    this.ruhig.copy(kamera.quaternion);
    const w = this.wackeln.bild(dt), auf = (l.oeffnung * Math.PI) / 180;
    kamera.rotation.set(-l.neigung + w.neigung * auf, l.gier + Math.PI + w.gier * auf, w.kippen + (l.kippen ?? 0), 'YXZ');
    const zuschauer = this.schautZu(b), dicht = zuschauer && (this.filmt || this.zuschauer.nah), nah = e || dicht ? 0.12 : fliegt ? 0.3 : 1;
    if (kamera.fov !== l.oeffnung || kamera.near !== nah || this.seitenAlt !== kamera.aspect) {
      Object.assign(kamera, { fov: l.oeffnung, near: nah });
      this.seitenAlt = kamera.aspect;
      kamera.updateProjectionMatrix();
    }
    const { width, height } = this.renderer.domElement, sofort = b.frisch ? 0 : dt;
    // Von oben sieht man beim Zuschauen wie das Alien ins Haus, aber ohne dessen Dunkelheit: Verraten kann man nichts mehr.
    this.vonOben = this.v.rolle === 'alien' || (zuschauer && !dicht);
    this.vorrat.haus.ansicht(this.vonOben ? 'alien' : 'mensch');
    this.vorrat.haus.heben(this.flug.waende);
    const licht = this.flug.licht({ ...(b.hand ?? alien.hand), weit: lichtWeite(alien.pannen) }, kamera.aspect);
    for (const f of [this.frei, this.autofrei, this.tierfrei]) f.licht(this.v.rolle === 'alien' && b.neu.uhr.phase !== 'ende' ? licht : null, licht.weit, sofort);
    for (const f of [this.frei, this.autofrei, this.tierfrei, ...this.dabei.map((w) => w.frei)]) f.oberwelt(this.unten, l.ort.y);
    if (e) {
      const o = inHand && g ? g.getWorldPosition(this.p) : insBild(e), fuss = { x: o.x, y: o.y, z: o.z };
      // Vor der Wandkamera endet er weit vor ihm: Sonst löste sich die Wand auf, an der er klebt.
      const liegt = this.wandkamera.an || this.rittkamera.an ? -VOR_DER_WAND : !inHand && (e.gefuehrt ? menschen.find((m) => m.id === ich.mensch) : e.figur)?.zustand === 'geworfen' ? LIEGT : 0;
      this.liegt = b.frisch ? liegt : this.liegt + (liegt - this.liegt) * (1 - Math.exp(-9 * dt));
      // Im Film soll frei sein, worauf sie schaut, aber nur bis kurz davor: Sonst löste sich die Maschine selbst auf.
      if (imFilm && this.filmziel) { const w = l.ort, r = this.filmziel, d = Math.hypot(r.x - w.x, r.y - w.y, r.z - w.z), k = Math.max(0, 1 - VOR_FILMZIEL / d); Object.assign(fuss, { x: w.x + (r.x - w.x) * k, y: w.y + (r.y - w.y) * k - 0.6, z: w.z + (r.z - w.z) * k }); }
      // Im Film der Inkursion steht die Kamera dicht vor der Scheibe: Löste sich dort etwas auf, wäre der Rahmen gerastert.
      const vorDemPlaneten = imFilm && film?.nr === PLANET;
      this.gibFrei(vorDemPlaneten ? null : { x: fuss.x + Math.sin(l.gier) * this.liegt, y: fuss.y, z: fuss.z + Math.cos(l.gier) * this.liegt }, vorDemPlaneten ? null : ich.mensch, vorDemPlaneten ? 0 : sofort);
      this.stelleHaende(fuss, fuss, width, height);
    } else if (dicht) {
      // Was zwischen ihr und dem steht, dem sie folgt, löst sich auf wie sonst vor der eigenen Figur. Im freien Flug bleibt alles stehen.
      const { ziel, art } = this.zuschauer, f = art === 'folgen' && ziel !== null && alienNr(ziel) === null ? this.woIst(ziel, b) : null, auge = f && { x: f.x, y: f.y, z: f.z };
      this.gibFrei(auge, typeof ziel === 'number' ? ziel : null, sofort);
      // Wer dicht an etwas vorbei- oder hindurchfliegt, hat nicht das ganze Bild davon voll.
      if (!auge) this.frei.vorDerKamera(kamera, l.ort);
      this.stelleHaende(auge, auge ?? l.ort, width, height);
    } else {
      this.gibFrei(null, null, 0);
      for (const w of this.dabei) {
        // Durch die Kamera des Alien schaut auch, wer entkommen ist: Auch dem läge der Arm sonst quer über dem halben Haus.
        const selbst = this.v.rolle === 'alien' && w === this.erstes, { geste, traegt, kreatur } = alienVon(b.hand ? b.neu : b.bis, w.nr), f = !zuschauer && traegt && this.gegriffen(traegt.id) ? this.figuren.gruppeVon(traegt.id) : null;
        w.kuerze(kamera, { ...MITTE, y: 0 }, geste === 'wehen', dt);
        // Wer zuschaut, greift nach nichts: Für ihn ist sie fest, sonst fände er sie im ganzen Haus nicht. Das gilt auch für die Hand des anderen.
        w.frei.durchsicht(selbst ? Math.max(DURCHSICHT * w.armRuhe, this.handWeg) : 0);
        w.frei.geistere(w.geist, this.uhr);
        // Vor der Kreatur öffnet sie sich ebenso: Dass sie zappelt, soll man sehen.
        w.frei.stelle(kamera, f ? f.getWorldPosition(this.p) : !zuschauer && kreatur ? this.kreatur.pose : null, width, height, true);
      }
    }
  }
  /** Die Wände sind abgeschnitten, und man schaut von oben hinein. */
  private vonOben = false;
  /** Wen dieses Bild zeigt, und beim Alien der Kreis, in dem es zupackt: Davor steht weder ein Schild noch ein Zeichen. */
  private leiber: Leib[] = [];
  private stelleSchilder(b: Ablaufbild, dt: number): void {
    const { menschen, durchgaenge } = b.bis, ich = b.neu.ich.mensch, unten = this.unten > 0.5;
    const figuren = menschen.flatMap(({ id }) => { const g = this.figuren.gruppeVon(id); if (!g) return []; const { x, y, z } = g.getWorldPosition(this.p); return [{ id, x, y, z, sichtbar: g.visible }]; });
    // Von oben sind die Wände weg, nur Möbel verdecken noch jemanden. Von unten kann auch eine Mauer oder der Fußboden dazwischen sein.
    this.leiber = gezeigte(figuren, new Set(menschen.map((m) => m.id)), (f) => f.id === ich || (this.rahmen.zeigt(f.id, stellenAn(this.kamera.position, f).map((o) => this.imBild(o))) && (this.vonOben ? vonObenZuSehen(this.kamera.position, f) : unterDielen(f.y) === unten && this.frei.siehtBis(this.kamera.position, f, FENSTERGLAS))),
      (f) => MIT_SCHLOSS.some(({ nr, a }) => durchgaenge[nr]?.zustand === 'verriegelt' && Math.hypot(a.x - f.x, a.z - f.z) < SCHLOSSNAH && Math.abs(bildhoehe(a) - f.y) < 1));
    const p = this.v.rolle === 'alien' && b.neu.uhr.phase !== 'ende' ? this.erstes.ort : null, { traegt, haelt, flitzer, pflicht } = b.neu.alien;
    if (p && !traegt && haelt === null && flitzer === null && !pflicht) this.leiber.push({ x: p.x, y: p.y, z: p.z, halb: ALIEN.griffWeite, hoch: 0.1 });
    this.frei.schilder(this.schilder.stelle(this.kamera.position, this.leiber, b.frisch ? 0 : dt));
  }
  /** Die Rechtecke im Bild, in denen gerade kein Zeichen stehen soll. Gerechnet wird höchstens einmal je Bild, gefragt von mehreren. */
  leute(): readonly Bildkasten[] {
    if (this.kaestenVon !== this.leiber) { this.kaestenVon = this.leiber; this.kaesten = this.leiber.flatMap((l) => kastenUm(l, (p) => this.imBild(p)) ?? []); }
    return this.kaesten;
  }
  private readonly rahmen = new Rahmen();
  private kaesten: readonly Bildkasten[] = [];
  private kaestenVon: Leib[] | null = null;
  /** Haus, Dinge und Flitzer machen den Blick auf `fuss` frei. `wer` dort steht: Sitzt er im Flitzer, bleibt der ganz. */
  private gibFrei(fuss: Punkt3 | null, wer: number | null, dt: number): void {
    const { width, height } = this.renderer.domElement, darin = wer !== null && this.autolage?.fahrer === wer;
    // Dann gibt es kein Dach, auch wenn die Kamera schon vor der Wand schwebt (ziegeldach.ts).
    auskunft(this.kamera).drin = fuss !== null && imHaus(fuss);
    // Ohne Figur löst sich nichts auf, aber die Kamera schwebt irgendwo, auch einmal in einer Wand: Dann wird geschätzt.
    if (!fuss) auskunft(this.kamera).weg = undefined;
    this.frei.stelle(this.kamera, fuss, width, height, false, dt);
    this.autofrei.stelle(this.kamera, darin ? null : fuss, width, height, false, dt);
    if (darin || !fuss) this.autofrei.ganz();
    const reitet = wer !== null && this.kreatur.reiter?.mensch === wer;
    this.tierfrei.stelle(this.kamera, reitet ? null : fuss, width, height, false, dt);
    if (reitet || !fuss) this.tierfrei.ganz();
  }
  /** Die Hände vor einer Kamera, die unten im Haus steht: `auge` ist, wen sie zeigt, `fuss` begrenzt, was dicht vor ihr schwebt. */
  private stelleHaende(auge: Punkt3 | null, fuss: Punkt3, breite: number, hoehe: number): void {
    for (const { frei, geist } of this.dabei) {
      frei.stelle(this.kamera, auge, breite, hoehe, true);
      frei.vorDerKamera(this.kamera, fuss);
      frei.durchsicht(0);
      frei.geistere(geist, this.uhr);
    }
  }
  private seitenAlt = 0;
  private filmziel: Punkt3 | null = null;
  /** Wo der ist, dem man zuschaut, und wohin er schaut. */
  private woIst(z: Folgeziel, b: Ablaufbild): Folgelage | null {
    const nr = alienNr(z);
    if (nr !== null) {
      const w = this.dabei.find((e) => e.nr === nr);
      if (!w) return null;
      const k = w.modell.ort, h = w.ort ?? alienVon(b.bis, nr).hand;
      return { x: k.x, y: k.boden, z: k.z, winkel: Math.atan2(h.x - k.x, h.z - k.z), tempo: 0 };
    }
    const m = b.bis.menschen.find((f) => f.id === z), g = m && this.figuren.gruppeVon(m.id);
    if (!m || !g) return null;
    const o = g.getWorldPosition(this.p);
    const frei = !this.gegriffen(m.id), ort = { x: o.x, y: o.y, z: o.z }, stadt = frei && imStadt(m.y);
    return { ...ort, winkel: m.winkel, tempo: m.gang === null && m.zustand !== 'zappelt' ? m.tempo : 0, faehrt: this.autolage?.fahrer === m.id || this.kreatur.reiter?.mensch === m.id, stadt, unten: frei && !stadt && this.netzBei(m) !== null, irrt: frei && !untenDrin(m.y) && (imIrrgang(ort) || inHoehle(ort)) };
  }
  /** Wo die nächste Hand gerade ist: Nach ihr richtet sich die Kamera an der Wand. */
  private naechsteHand(f: Punkt): Punkt | null { return this.dabei.map((w) => w.ort ?? w.modell.ort).sort((p, q) => Math.hypot(p.x - f.x, p.z - f.z) - Math.hypot(q.x - f.x, q.z - f.z))[0] ?? null; }
  /** Das nächste Alien, solange es nah ist und man es sehen kann. Hinter einer Mauer zieht es niemanden. */
  private blickfang(f: Punkt3): Blickfang | null {
    if (this.sanft || untenDrin(f.y)) return null;
    return this.dabei.map(({ modell: { ort: { x, z } } }): Blickfang => ({ x, z, kraft: ausDerFerne(Math.hypot(x - f.x, z - f.z), BLICKFANG.nah, BLICKFANG.weit) }))
      .filter((o) => o.kraft > 0 && freieSicht(f, o)).sort((a, c) => c.kraft - a.kraft)[0] ?? null;
  }
  private liegt = 0;

  // ------------------------------------------------------------ Unter dem Boden und im Garten

  /** Wie weit man schon unten ist: 0 oben, 1 im Tunnel oder im Rohr, dann ist vom Haus nichts mehr zu sehen. `imBlech`: ob man zuletzt in einem Rohr war. */
  private unten = 0;
  private imBlech = false;
  /** Um wen es im Bild geht: die eigene Figur, oder beim Zuschauen die, hinter der die Kamera hängt. Nur mit ihr geht es unter die Dielen. */
  private hauptfigur(b: Ablaufbild): (Punkt3 & { id: number }) | null {
    if (b.eigen) return { x: b.eigen.x, y: b.eigen.y, z: b.eigen.z, id: b.neu.ich.mensch! };
    const id = this.schautZu(b) && !this.filmt ? this.zuschauer.dahinter : null, m = id === null ? undefined : b.bis.menschen.find((f) => f.id === id), g = m && this.figuren.gruppeVon(m.id)?.position;
    // Zwischen zwei Takten gleitet sie im Bild; welche Ebene es ist, sagt der Takt.
    return m && g ? { x: g.x, y: m.y, z: g.z, id: m.id } : null;
  }
  /** In welchem Tunnelnetz die Figur steckt, um die es geht, oder in den Rohren. Der kurze Gang unter der Kellerluke ist keins, und Tropfstadt gehört zum Bad. */
  private netzUnten(b: Ablaufbild): number | 'rohr' | null {
    const e = this.hauptfigur(b);
    return !e || this.gegriffen(e.id) ? null : this.netzBei(e);
  }
  private netzBei(e: Punkt3): number | 'rohr' | null {
    if (!unterDielen(e.y)) return null;
    if (imRohr(e.y)) return 'rohr';
    const { tunnel, daneben } = tunnelBei(e.x, e.z);
    return daneben < 1.2 ? tunnel.netz : null;
  }
  private stelleTunnel(b: Ablaufbild, netz: number | 'rohr' | null, zeit: number): void {
    const { haus, dinge, flitzer, terrarium, wirkung, spuren, tunnel, rohre } = this.vorrat, e = this.hauptfigur(b);
    for (const g of [haus.gruppe, dinge.gruppe, terrarium.gruppe, wirkung.gruppe]) g.visible = this.unten < 1;
    flitzer.gruppe.visible &&= this.unten < 1;
    this.vorrat.waffen.gruppe.visible &&= this.unten < 1;
    for (const w of this.auftritte) { w.modell.gruppe.visible = this.unten < 1 && this.dabei.includes(w); if (this.unten > 0 || !this.dabei.includes(w)) w.welle.netz.visible = false; }
    spuren.netz.visible = this.unten <= 0;
    if (this.unten === 0 || !e) { tunnel.stelle(null); rohre.stelle(null); return; }
    if (netz !== null) this.imBlech = netz === 'rohr';
    // Dort unten zählt die Hand, die einem am nächsten ist, und die Welle, die gerade läuft.
    const oben = aliensIn(b.bis), horcht = oben.find((a) => a.horcht)?.horcht ?? null;
    const hand = oben.filter((a) => !a.pflicht).map((a) => a.hand).sort((p, q) => Math.hypot(p.x - e.x, p.z - e.z) - Math.hypot(q.x - e.x, q.z - e.z))[0] ?? null;
    const bild = { figur: e, zeit, hand, welle: horcht && { x: horcht.x, z: horcht.z, weite: wellenweite(horcht, zeit) }, grabung: b.bis.durchgaenge[GRABUNG.nr]!, zu: new Set(b.bis.durchgaenge.filter((d) => DURCHGAENGE[d.nr]!.art === 'brett' && d.zustand !== 'offen').map((d) => d.nr)) };
    // Die Rohre liegen auf Höhe der Zimmer und deckten sie zu, bevor die sich aufgelöst haben: Also kommen und gehen sie mit ihnen.
    if (this.imBlech) { tunnel.stelle(null); rohre.stelle({ ...bild, da: this.unten, auge: this.kamera.position }); }
    else { rohre.stelle(null); if (typeof netz === 'number') tunnel.stelle({ ...bild, netz }); }
  }
  /**
   * Tropfstadt liegt im Bad und wird mit ihm gezeichnet, sobald man durch das Loch in der Wannenfront hineinsehen kann: Kein Schnitt trennt drinnen und draußen. Gebaut wird
   * sie von der ersten Sekunde der Runde an, in kleinen Stücken. Das Alien sieht von oben nie hinein, für seine Runde entsteht nichts.
   */
  private stelleStadt(b: Ablaufbild, zeit: number, dt: number): void {
    const { stadt, haus } = this.vorrat, lage = stadtAus(b.bis), o = this.kamera.position, e = this.hauptfigur(b), weit = STADTEINGANG.z - o.z;
    if (!lage) { stadt.stelle(null, dt); haus.stadt(false); return; }
    const figur = e ? this.figuren.gruppeVon(e.id)?.position ?? insBild(e) : o, drin = ausDerStadt(o, figur);
    stadt.bereite(lage.wurf, drin);
    const zuSehen = this.unten < 1 && !this.vonOben && (drin || imHohlraum(figur) || (weit > 0 && weit < STADTSICHT && this.frei.anteil('wanne') < WANNE_WEG));
    stadt.stelle(zuSehen ? { zeit, lage, figur, kamera: this.kamera, menschen: this.besucher(b), frontWeg: this.frei.anteil(WANNENFRONT) } : null, dt);
    haus.stadt(zuSehen);
    if (this.unten < 0.5 && Math.hypot(o.x - STADTEINGANG.x, weit) < STADTOHR) this.stadtklang.aktualisieren(dt, lage.wurf, lage.druck, ausStadtbild(figur));
  }
  private besucher(b: Ablaufbild): Besucher[] {
    return b.bis.menschen.flatMap((m): Besucher[] => { const g = imStadt(m.y) || (m.id === b.neu.ich.mensch && b.eigen && imStadt(b.eigen.y)) ? this.figuren.gruppeVon(m.id) : null, { x, y, z } = g?.position ?? HIER; return g ? [{ id: m.id, ort: { x, y, z }, tempo: m.gang ? 0 : m.tempo }] : []; });
  }
  /** Die Tür zur Garage geht auf, sobald eine Hand dorthin will, und bleibt offen, solange sie drüben ist. Die zum Bad und zum Heizraum ebenso; die zweite steht auch offen, während es am Kessel etwas richtet. */
  private torOffen({ bis, eigen }: Ablaufbild, { achse, von, bis: ende, bei }: { achse: 'x' | 'z'; von: number; bis: number; bei: number } = GARAGENTOR, drueben: (p: Punkt) => boolean = inGarage): boolean {
    // `vor`: noch so weit bis zur Tür, drüben negativ. Die zur Garage steht in der rechten Wand, die anderen in der vorderen.
    const vor = (o: Punkt): number => bei - (achse === 'x' ? o.x : o.z), neben = (o: Punkt): number => { const l = achse === 'x' ? o.z : o.x; return Math.max(0, von - l, l - ende); };
    const nah = (o: Punkt, weit: number): boolean => Math.hypot(Math.abs(vor(o)), neben(o)) < weit, r = this.kreatur.reiter;
    // Auf der Kreatur kommt auch ein Mensch hindurch: Sie stupst die Tür auf.
    if (r && nah(eigen && r.mensch === this.v.ablauf.sicht?.ich.mensch ? eigen : r.ort, REITERTUER)) return true;
    return aliensIn(bis).some((a) => !a.pflicht && (drueben(a.hand) || Math.hypot(Math.max(0, vor(a.hand)), neben(a.hand)) < TUERNAH));
  }
  /** Von seinen Gartentüren steht nur die offen, durch die gerade eine Hand hinauswill oder hinausgreift. Stünden sie schon auf, sobald jemand draußen ist, sähe man lauter Löcher im Haus. */
  private offeneTueren({ bis }: Ablaufbild): boolean[] {
    const haende = aliensIn(bis).filter((a) => !a.pflicht).map(({ hand }) => {
      const weg = GARTENTUEREN.map((t) => { const [quer, laengs] = t.achse === 'x' ? [hand.x, hand.z] : [hand.z, hand.x]; return Math.hypot(Math.max(0, Math.abs(quer - t.bei) - AUSSENWAND), Math.max(0, t.von - laengs, laengs - t.bis)); });
      return { weg, draussen: !drinnen(hand) && !imWildgarten(hand), naechste: Math.min(...weg) };
    });
    return GARTENTUEREN.map((_, i) => haende.some(({ weg, draussen, naechste }) => weg[i]! < TUERNAH || (draussen && weg[i] === naechste)));
  }


  // ------------------------------------------------------------ Zeichen für das Alien

  /** Die eigene Welle läuft nach der Serverzeit los, sobald sie da ist; bei den Menschen passend zu dem, was sie sonst sehen. */
  private stelleWelle(wer: Auftritt, b: Ablaufbild, spielzeit: number): void {
    const w = alienVon(b.neu, wer.nr).horcht, zeit = b.hand ? this.v.ablauf.serverzeit() : spielzeit;
    wer.welle.stelle(w, zeit);
    if (!w) return;
    // Wer mitten hinein zuschaltet, hört nicht alles nach, was schon war.
    if (wer.klopfte?.seit !== w.seit) wer.klopfte = { seit: w.seit, nr: zeit > w.seit + 0.3 ? VORWELLEN + 1 : 0, da: zeit > w.seit + 0.3 };
    const k = wer.klopfte;
    for (; k.nr <= VORWELLEN && zeit >= wellenstart(w, k.nr); k.nr++) this.klopfe({ x: w.x, y: bodenhoehe(w), z: w.z }, k.nr === VORWELLEN);
    const e = b.eigen;
    if (k.da || !e || zeit < wellenankunft(w, e)) return;
    k.da = true;
    this.wackeln.stoss(this.unten > 0.5 ? BEBEN.welleUnten : BEBEN.welle);
    if (this.unten < 0.5 && e.figur.zustand !== 'schwimmt') this.vorrat.wirkung.staub(insBild({ x: e.x, y: Math.max(0, e.y), z: e.z }), 0.4, 0.55);
  }
  /** Es klopft auf den Boden: einmal leicht, dann mit Wucht. Dabei hüpft im ganzen Haus alles, worunter die große Welle gerade durchläuft. */
  private klopfe(ort: Punkt3, stark: boolean): void {
    this.bebe(ort, stark ? BEBEN.ding : BEBEN.klopf, stark ? BEBEN.dingSelbst : BEBEN.klopfSelbst);
    this.vorrat.wirkung.staub(ort, stark ? 0.8 : 0.2);
    if (stark) { this.vorrat.dinge.huepfe(ort, HORCHEN.weite); this.klappere(ort, KLIRRT.klopf); }
  }
  /** Ringe über allem: wen es gehört hat, wohin es zielt und wen es gleich hätte. */
  private stelleZeichen(b: Ablaufbild, dt: number): void {
    this.stelleBodenringe(b, dt);
    this.stelleFarbringe(b);
    const { ringe } = this;
    if (!ringe) return;
    ringe.beginne();
    for (const e of this.echos) {
      e.seit += dt;
      if (e.mensch === null) {
        const t = e.seit / TIERECHO.dauer, ort = { x: e.x, y: e.y + 0.12, z: e.z };
        for (const u of [t, t - 0.25]) if (u >= 0 && t < 1) ringe.ring({ ...ort, radius: 0.35 + TIERECHO.weit * Math.sqrt(u), dick: 0.2, farbe: TIERFARBE, deckung: 0.95 * (1 - u) });
        continue;
      }
      const t = e.seit / ECHO.dauer, farbe = SKINFARBE[skinVon(b.neu.sitze, e.mensch)];
      if (t >= 1) continue;
      if (e.unten) this.bebtDort(ringe, e, t, farbe);
      // Zwei Wellen im Wechsel: Eine allein übersieht man, wenn die Hand gerade davor ist. Der Punkt bleibt stehen: Hier war er.
      else for (const u of [(t * 3) % 1, (t * 3 + 0.5) % 1]) ringe.ring({ x: e.x, y: e.y + 0.12, z: e.z, radius: 0.4 + ECHO.weit * Math.sqrt(u), dick: 0.2, farbe, deckung: 0.95 * (1 - u) * (1 - t * 0.4) });
      ringe.ring({ x: e.x, y: e.y + 0.13, z: e.z, radius: 0.55, dick: 1, farbe, deckung: 1 - t * t });
    }
    if (this.echos.some((e) => e.seit >= ECHO.dauer)) this.echos.splice(0, this.echos.length, ...this.echos.filter((e) => e.seit < ECHO.dauer));
    // Solange sie unterwegs ist, hört es sonst niemanden.
    if (!b.neu.nurKreatur) this.stelleAusbrecher(ringe, b, dt);
    this.stelleSchritte(ringe, b);
    this.stelleZiel(ringe, b, dt);
    this.stelleMithand(ringe, b);
    for (const w of this.dabei) w.geisterringe(ringe, this.v.rolle === 'mensch', this.uhr);
    ringe.fertig();
  }
  private readonly bricht = new Map<number, Punkt>();
  /** Wer eben zum Haus hinaus ist, den zeigt der Server zwei Sekunden lang, auch im Gras. Danach steht er nicht mehr in der Sicht, und mit ihm geht der Ring. */
  private stelleAusbrecher(ringe: Ringe, { neu }: Ablaufbild, dt: number): void {
    for (const id of this.bricht.keys()) if (!neu.ausbrecher.some((a) => a.mensch === id)) this.bricht.delete(id);
    for (const { mensch, x, y, z } of neu.ausbrecher) {
      const o = this.bricht.get(mensch) ?? { x, z }, nach = 1 - Math.exp(-AUSBRUCHRING.folgt * dt), farbe = SKINFARBE[skinVon(neu.sitze, mensch)], { radius, weit, puls, striche, dreht } = AUSBRUCHRING;
      this.bricht.set(mensch, { x: o.x += (x - o.x) * nach, z: o.z += (z - o.z) * nach });
      const ort = { x: o.x, y: Math.max(0, bildhoehe({ x, y, z })) + 0.14, z: o.z }, t = this.sanft ? 0 : (this.uhr / puls) % 1;
      if (!this.sanft) ringe.ring({ ...ort, radius: radius + (weit - radius) * (1 - t), dick: 0.12, farbe: WARNFARBE, deckung: t });
      // Innen hell: Rot auf Gras gäbe Braun, und das sähe aus wie ein Loch im Boden.
      ringe.ring({ ...ort, radius, dick: 1, farbe: FARBE.creme, deckung: 0.4 });
      ringe.ring({ ...ort, radius, dick: 0.3, striche, anteil: this.sanft ? 0 : this.uhr * dreht * striche, farbe, deckung: 1 });
    }
  }
  /** Von weit oben ist jeder nur ein Punkt: Je weiter weg, desto größer ist sein Ring, und dicht davor wird er kleiner als die Figur. Wer unter dem Boden ist, hat ihn über sich, außer die Kamera ist selbst dort unten. */
  private stelleFarbringe(b: Ablaufbild): void {
    const { farbringe: ringe, lage } = this;
    if (!ringe) return;
    ringe.beginne();
    if (this.schautZu(b) && lage && !this.filmt) for (const { id } of b.neu.menschen) {
      const o = this.woIst(id, b);
      // Ist die Kamera selbst unter den Dielen, zählt nur, wer auch dort ist.
      if (!o || (this.unten > 0.5 && !o.unten)) continue;
      const weit = Math.hypot(o.x - lage.ort.x, o.y - lage.ort.y, o.z - lage.ort.z) * Math.tan((lage.oeffnung * Math.PI) / 360), radius = klemme(weit * RINGWEITE, Math.min(0.6, weit * 0.2), 2.6), ort = { x: o.x, y: (this.unten > 0.5 || o.stadt ? o.y : Math.max(bodenhoehe(o), o.y)) + 0.05, z: o.z };
      const farbe = SKINFARBE[skinVon(b.neu.sitze, id)], fern = klemme((radius - 0.6) / 1.2, 0, 1);
      // Von weit weg ist er dicker und innen getönt, sonst bliebe zwischen seinen Rändern keine Farbe übrig. Von nahem soll man die Füße sehen.
      ringe.ring({ ...ort, radius, dick: 0.24 + 0.2 * fern, farbe, deckung: 1 });
      ringe.ring({ ...ort, radius, dick: 1, farbe, deckung: 0.32 * fern });
    }
    ringe.fertig();
  }
  private stelleBodenringe(b: Ablaufbild, dt: number): void {
    const ringe = this.bodenringe;
    if (!ringe) return;
    ringe.beginne();
    this.stelleWarnung(ringe, b, dt);
    this.stelleLaufziel(ringe, b);
    for (const w of this.dabei) w.geisterringe(ringe, this.v.rolle === 'mensch', this.uhr);
    ringe.fertig();
  }
  /**
   * Der Fangkreis, wie ihn alle sehen, die kein Alien sind: Er ist da, sobald eines zugreift. Erst schießt er mit der Hand heran, dann liegt er fest
   * und läuft voll; ist er voll, packt sie zu (auftritt.ts).
   */
  private stelleWarnung(ringe: Ringe, { neu }: Ablaufbild, dt: number): void {
    if (neu.uhr.phase === 'ende') return;
    for (const w of this.dabei) {
      const a = alienVon(neu, w.nr), p = w.warnung(a, neu.takt, dt, (o) => hoeheUnter(o, this.zeigbar(neu)));
      if (p) this.fangkreis(ringe, { ...p, y: p.y + UEBER_BODEN }, WARNFARBE, a.anlauf);
    }
  }
  /** Wo das andere Alien gerade ist: ein Ring in dessen Farbe unter seiner Hand, damit sich zwei nicht auf denselben stürzen. */
  private stelleMithand(ringe: Ringe, { neu }: Ablaufbild): void {
    if (neu.uhr.phase === 'ende') return;
    for (const w of this.dabei.slice(1)) {
      const p = w.ort;
      if (!p) continue;
      ringe.ring({ x: p.x, y: p.y + UEBER_BODEN, z: p.z, radius: ALIEN.griffWeite, dick: 0.2, farbe: w.farbe, deckung: 1 });
      ringe.ring({ x: p.x, y: p.y + UEBER_BODEN, z: p.z, radius: ALIEN.griffWeite, dick: 1, farbe: w.farbe, deckung: 0.18 });
    }
  }
  /** Genau so groß wie im Kern: Wer mit der Mitte darin steht, wird gepackt. Im Anlauf füllt sich die Fläche von innen bis an den Rand. */
  private fangkreis(ringe: Ringe, ort: Punkt3, farbe: string, anlauf: { seit: number; dauer: number } | null): void {
    ringe.ring({ ...ort, radius: ALIEN.griffWeite, dick: 1, farbe, deckung: 0.3 });
    const voll = anlauf ? klemme((this.v.ablauf.serverzeit() - anlauf.seit) / anlauf.dauer, 0, 1) : 0;
    ringe.ring({ ...ort, radius: ALIEN.griffWeite * voll, dick: 1, farbe, deckung: 0.6 });
    ringe.ring({ ...ort, radius: ALIEN.griffWeite, dick: 0.11, farbe, deckung: 1 });
    // Der helle Strich hebt den Rand auch von einem Boden ab, der selbst rötlich ist.
    ringe.ring({ ...ort, radius: ALIEN.griffWeite * 0.89, dick: 0.06, farbe: FARBE.creme, deckung: 1 });
  }
  /** Grün wie der Knauf am Stick: So schleicht man dorthin. */
  private stelleLaufziel(ringe: Ringe, { eigen: e }: Ablaufbild): void {
    const l = this.laufziel;
    if (l && e && !e.gefuehrt && Math.hypot(l.x - e.x, l.z - e.z) < LAUFRING.sichtbar) {
      const ort = { x: l.x, y: Math.max(bodenhoehe(l), bildhoehe(e)) + 0.05, z: l.z }, farbe = l.leise ? FARBE.blattgruen : FARBE.creme;
      ringe.ring({ ...ort, radius: LAUFRING.radius + 0.05 * Math.sin(this.uhr * 8), dick: 0.24, farbe, deckung: 0.95 });
      ringe.ring({ ...ort, radius: 0.1, dick: 1, farbe, deckung: 0.95 });
    }
  }
  /** Wen es durch die Erde gespürt hat: zitternde Ringe wie um einen Kiesel, und dreimal bricht Staub aus dem Boden. */
  private bebtDort(ringe: Ringe, e: Echo, t: number, farbe: string): void {
    for (let i = 0; i < ERDBEBEN.ringe; i++) {
      const zittern = this.sanft ? 0 : 0.09 * (1 - t), w = this.uhr * 47 + i * 2.1;
      ringe.ring({ x: e.x + Math.sin(w) * zittern, y: e.y + 0.12, z: e.z + Math.cos(w * 1.3) * zittern, radius: 0.75 + i * 0.7 + 0.12 * Math.sin(this.uhr * 31 + i), dick: 0.16 - i * 0.02, farbe: i % 2 ? '#8a5a34' : farbe, deckung: (0.95 - i * 0.18) * (1 - t * t) });
    }
    if (e.staubt < 3 && e.seit >= e.staubt * ERDBEBEN.takt) { e.staubt++; this.vorrat.wirkung.staub(e, 0.7 - 0.2 * e.staubt); }
  }
  /** Im Garten hört es jeden Schritt. Deshalb läuft von jedem dort draußen ein Ring nach dem anderen weg. */
  private stelleSchritte(ringe: Ringe, { neu }: Ablaufbild): void {
    for (const m of neu.menschen) {
      if (untenDrin(m.y) || drinnen(m) || this.gegriffen(m.id)) continue;
      const o = this.ortVon(m.id), u = ((this.uhr + m.id * 0.2) / SCHRITTRING.takt) % 1;
      if (o) ringe.ring({ x: o.x, y: Math.max(bodenhoehe(o), o.y) + 0.06, z: o.z, radius: 0.5 + SCHRITTRING.weit * Math.sqrt(u), dick: 0.16, farbe: SKINFARBE[skinVon(neu.sitze, m.id)], deckung: 0.9 * (1 - u) });
    }
  }
  /**
   * Der Kreis unter der Hand zeigt dem Alien, in welchem Bereich es Menschen fangen kann, solange die Hand leer ist: hell, wenn einer darin steht, den es sieht.
   * Mit voller Hand zeigt er, wo sie abstellt. Er liegt immer unter der Hand, die man sieht.
   */
  private stelleZiel(ringe: Ringe, { neu, danach }: Ablaufbild, dt: number): void {
    const { alien } = neu, p = this.erstes.ort, { anlauf } = alien, voll = alien.traegt !== null || alien.haelt !== null || alien.flitzer !== null || alien.waffe !== null || alien.kreatur !== null;
    let wen: MenschId | null = null;
    if (p && neu.uhr.phase !== 'ende') {
      const ort = { x: p.x, y: p.y + UEBER_BODEN, z: p.z }, pause = alien.eigen?.griffPause ?? 0, frei = pause <= 0;
      if (pause > 0) this.pauseVon = Math.max(this.pauseVon, pause); else this.pauseVon = 0;
      const ding = anlauf && anlauf.ding !== null ? DINGMASS[DINGE[anlauf.ding]!.art] : null, sucht = !voll && !ding && alien.schlag === null, drin = sucht ? this.naechster(p, ALIEN.griffWeite, p.y) : null;
      // Tippt der Finger auf einen, der weiter weg steht, schießt die Hand zu ihm hin: Auch das soll man vorher sehen.
      if (sucht) wen = anlauf?.mensch ?? drin ?? (this.zeiger ? this.menschBei(this.zeiger) : null);
      // Ein Buch oder ein Karton über einem Loch: Losgelassen liegt es genau darauf. Das zeigt ein zweiter Ring um das Loch, der langsam zugeht.
      const loch = alien.haelt ? lochDarunter(alien.haelt.nr, alien.hand, neu.dinge, neu.menschen.map((m) => m.gang)) : null;
      if (loch) for (const i of [0, 1]) { const zu = this.sanft ? 0.3 : (this.uhr * 0.7 + i / 2) % 1; ringe.ring({ x: loch.x, y: UEBER_BODEN, z: loch.z, radius: 1.9 - 1.1 * zu, dick: 0.16, farbe: FARBE.lampe, deckung: 0.95 * Math.sin(Math.PI * (0.15 + 0.7 * zu)) }); }
      // Ist sonst niemand gemeint, dann vielleicht seine Kreatur.
      const tier = sucht && wen === null ? this.tierDa() : null, imKreis = tier !== null && Math.hypot(tier.x - p.x, tier.z - p.z) <= ALIEN.griffWeite, amFinger = tier !== null && (imKreis || (this.zeiger !== null && this.tierBei(this.zeiger) !== null));
      const radius = this.zielweite.bild(voll ? 0.9 : ding ? Math.hypot(ding.b, ding.t) / 2 + 0.2 : ALIEN.griffWeite, dt, WEITET);
      if (sucht && anlauf) this.fangkreis(ringe, ort, FARBE.senf, anlauf);
      // Ist sie gesperrt, läuft der Kreis wie eine Uhr wieder voll.
      else ringe.ring({
        ...ort, radius, dick: 0.12, farbe: frei ? (drin !== null || imKreis || anlauf ? FARBE.senf : FARBE.creme) : FARBE.terrakotta,
        deckung: frei ? 0.9 : 0.8, anteil: frei ? 1 : 1 - pause / this.pauseVon,
      });
      ringe.ring({ ...ort, radius: 0.14, dick: 1, farbe: frei ? FARBE.creme : FARBE.terrakotta, deckung: 0.9 });
      // Mit voller Hand heißt Tippen abstellen: Dann zeigt der zweite Kreis, wo der Finger ist.
      this.stelleDanach(ringe, danach ?? (voll ? this.ziel : null), p, radius, dt);
      const m = wen === null ? null : this.ortVon(wen);
      if (amFinger && tier) ringe.ring({ x: tier.x, y: tier.y + 0.05, z: tier.z, radius: 0.85 + 0.07 * Math.sin(this.uhr * 9), dick: 0.24, farbe: TIERFARBE, deckung: 1 });
      if (m) ringe.ring({ x: m.x, y: m.y + 0.05, z: m.z, radius: 0.78 + 0.07 * Math.sin(this.uhr * 9), dick: 0.24, farbe: FARBE.lampe, deckung: 1 });
    }
    if (wen === this.umrandet) return;
    if (this.umrandet !== null) this.figuren.umrande(this.umrandet, false);
    if (wen !== null) this.figuren.umrande(wen, true);
    this.umrandet = wen;
  }
  private readonly zielweite = new Feder();
  /**
   * Der zweite Kreis: Holt die Hand gerade aus oder packt sie zu, liegt sie fest, der Spieler lenkt aber schon weiter. Dünn und gestrichelt, damit ihn niemand mit
   * dem Bereich verwechselt, der gleich getroffen wird; eine Spur aus Punkten führt von der Hand dorthin. Ist die Hand unterwegs, vergeht er.
   */
  private stelleDanach(ringe: Ringe, wohin: Punkt | null, hand: Punkt, radius: number, dt: number): void {
    const d = this.danach, da = wohin !== null && Math.hypot(wohin.x - hand.x, wohin.z - hand.z) > DANACH.ab;
    if (da) {
      d.y.wert = d.deckung < 0.02 ? null : d.y.wert;
      Object.assign(d, { x: wohin.x, z: wohin.z, hoehe: d.y.bild(hoeheUnter(wohin, this.zeigbar(this.v.ablauf.sicht)), dt, STUFE) });
    }
    d.deckung += ((da ? 1 : 0) - d.deckung) * (1 - Math.exp(-(da ? DANACH.da : DANACH.fort) * dt));
    if (d.deckung < 0.02) return;
    const ort = { x: d.x, y: d.hoehe + UEBER_BODEN, z: d.z }, x = ort.x - hand.x, z = ort.z - hand.z, weit = Math.hypot(x, z), farbe = FARBE.creme;
    ringe.ring({ ...ort, radius, dick: 0.1, striche: DANACH.striche, anteil: this.sanft ? 0 : this.uhr * DANACH.dreht * DANACH.striche, farbe, deckung: d.deckung });
    ringe.ring({ ...ort, radius: 0.28, dick: 1, farbe: FARBE.lampe, deckung: d.deckung });
    const n = Math.min(WEGPUNKTE, Math.floor((weit - 0.5) / 0.4));
    for (let i = 1; i <= n; i++) ringe.ring({ x: hand.x + (x * i) / (n + 1), y: ort.y, z: hand.z + (z * i) / (n + 1), radius: 0.12, dick: 1, farbe, deckung: 0.9 * d.deckung });
  }
  private readonly danach = { x: 0, z: 0, hoehe: 0, y: new Feder(), deckung: 0 };
  /** Länge der laufenden Pause, damit die Uhr im Zielkreis bei null beginnt. */
  private pauseVon = 0;
}
