/**
 * Die Bewegung der Menschen: laufen, schleichen, springen, fallen, Kanten greifen, klettern, in Verstecke schlüpfen, durch Klappe und Loch, unten durch die Tunnel, in den Wänden durch die Rohre.
 *
 * menschSchritt() ist eine reine Funktion. Der Server rechnet damit jeden Takt, das Gerät sagt mit genau derselben die eigene
 * Figur voraus. Deshalb steht hier alles, was den Weg einer Figur bestimmt, und nichts davon in einem Regelteil.
 *
 * Körper: ein stehender Zylinder. Worauf er steht, entscheidet seine Mitte; woran er stößt, sein ganzer Umfang.
 * Dazu der Eingabepuffer, der aus unregelmäßig eintreffenden Nachrichten einen Schritt je Takt macht.
 */
import { DURCHGAENGE, ROHRGAENGE, flaecheUnter, flitzerKoerper, gangDauer, gangHaltung, gangOrt, imFall, istFrei, kanteBei, klemme, kreisGegen, liegtUeber, springtAb, stehtImWeg, SPROSSEN_BIS, FARBWEG, STEIGWEG, umkehrbar, unterkante } from './arena.js';
import { imBecken } from './badmoebel.js';
import { anDerKante, aufBrettern, imHolpern, inPfuetze, vorSchranke } from './autostrecke.js';
import { aufsGelaende, imWasser, vorDerWand } from './grund.js';
import { richtungImPlan } from './garagenplan.js';
import { beginneBlattsprung, faengtBlatt, federe, springtInsBlatt } from './blattsprung.js';
import { beginneNetz, verfaengtSich, windeDurch } from './lasernetz.js';
import { fliege, hangle, ziele, type Luftvorfall } from './luftweg.js';
import { gruenBei, gruenTempo } from './gruen.js';
import { STROEMUNG, flussBei } from './wildgarten.js';
import { tauche, tauchtEin } from './tauchen.js';
import { insWasser, schwimmen, treibeMit } from './schwimmen.js';
import { nahWanne, RUHIGES_BAD } from './wanne.js';
import { ROHREBENE, imRohr, rohrVoraus, zwischenBlech } from './rohre.js';
import { aufDemSims, einstiegVoraus, haeltNoch, type Offen } from './einstieg.js';
import { kopieRitt, reite, rittHinaus, type Rittwas } from './ritt.js';
import { ansatz, drinPruefen, schluepfe } from './schluepfen.js';
import { STADTEBENE, STADTFEST, imKanal, imStadt, inDerStadt, stadtwechsel } from './stadt.js';
import { lochBei, TIEFE, untenDrin, zwischenErde } from './tunnel.js';
import type { Armzug, Badlage, Blattwas, DingStand, Eingabe, Fahrt, Flaeche, Fliegerstand, Kletterhalt, Lauffigur, MenschZustand, Netzwas, Punkt, Punkt3, Wandhalt } from './typen.js';
import { BLATT, DURCHGANG, FARBEIMER, FLITZER, GARTENWERTE, KANTE, KARTONWERTE, KLETTERN, MENSCH, ROHRWERTE, STURZ, TUNNELWERTE, WURF } from './werte.js';
import { bleibKleben, haengtAnWand, haltBei, klebeSchritt } from './wandkleben.js';

/** Was in einem Schritt geschah. runde.ts macht daraus Ereignisse, das Gerät Klang und Staub. */
export type Vorfall =
  | { art: 'sprung' }
  /** So tief ging es, gemessen von der Absprungfläche; negativ, wenn es hinaufging. */
  | ({ art: 'landung'; hoehe: number } & Aufprall)
  /** Eben in einen offenen Durchgang oder ein Rohr hineingelaufen oder aus der Luft in ein Loch im Boden gefallen: Das braucht keinen Druck und geschieht darum hier. */
  | { art: 'gang'; nr: number; rueck: boolean }
  /** Am anderen Ende eines Durchgangs angekommen. */
  | { art: 'durch'; nr: number }
  /** Eben losgeschlüpft, in dieses Versteck hinein oder heraus. `aussen`: der Ort davor, egal in welche Richtung. */
  | { art: 'schlupf'; ding: number; raus: boolean; aussen: Punkt }
  /** In die Wanne gefallen (`hinein`) oder beim Schwimmen danebengezogen. `laut`: So hört es das Alien. */
  | { art: 'platsch'; laut: boolean; hinein: boolean }
  /** Durch die Wasserhaut vom Aquarium, und der kurze Druck, mit dem man einen Fisch loslässt. */
  | { art: 'wasserhaut'; hinein: boolean }
  | { art: 'fisch'; fisch: number }
  /** Auf den Blättern der Liane; `nr`: auf welchem. */
  | { art: 'blatt'; was: Blattwas; nr: number; folge: number; genau: boolean }
  /** Im Lasernetz; `nr`: an welcher Ebene, `hin`: in welche Richtung. */
  | { art: 'netz'; was: Netzwas; nr: number; hin: 1 | -1; folge: number; genau: boolean }
  /** Auf der Kreatur: über etwas hinweg, an die Wand, über eine Kante, mit den Flügeln, wieder unten. */
  | { art: 'ritt'; was: Rittwas; wucht: number }
  /** Mit dem Flitzer gegen etwas gefahren. */
  | { art: 'rumms'; wucht: number }
  /** Bleibt an der Wand kleben, und löst sich wieder davon (wandkleben.ts). */
  | { art: 'klebt'; wucht: number; halt: Wandhalt }
  | { art: 'pelltAb'; halt: Wandhalt }
  /** Zielen, Seil und Papierflugzeug. */
  | Luftvorfall;
/** Nur, wenn einer nicht gesprungen ist, sondern flog, weil ihn das Alien schlug oder schleuderte. `wucht`: so schnell war er dabei, in m/s. `wand`: Er prallte im Flug gegen etwas, das dorthin schaut, ein Schritt lang; ohne sie war es der Boden. */
export interface Aufprall { wucht?: number; wand?: Punkt }
const rund = (v: number): number => Math.round(v * 100) / 100 + 0;
/** Was davon über die Leitung geht; bei einem gewöhnlichen Sprung nichts. */
export const aufprallVon = ({ wucht, wand }: Aufprall): Aufprall =>
  ({ ...(wucht !== undefined && { wucht: rund(wucht) }), ...(wand && { wand: { x: rund(wand.x), z: rund(wand.z) } }) });
export interface Schritt { figur: Lauffigur; vorfaelle: Vorfall[] }

/** Diese Figuren führt ein Regelteil, die Bewegung fasst sie nicht an. */
const GEFUEHRT: ReadonlySet<MenschZustand> = new Set(['zappelt', 'jubelt', 'sabotiert']);
/** Diese Zustände bleiben, bis die Figur losläuft oder springt. */
const GEBUNDEN: ReadonlySet<MenschZustand> = new Set(['knackt']);
export const wirdGefuehrt = (f: { zustand: MenschZustand }): boolean => GEFUEHRT.has(f.zustand);
/** In der Hand oder schon entkommen: Den packt und den wirft niemand mehr. Wer an einer Sabotage hängt, wird zwar geführt, ist aber leichte Beute. */
export const unerreichbar = (f: { zustand: MenschZustand }): boolean => wirdGefuehrt(f) && f.zustand !== 'sabotiert';

const EPS = 1e-6;
/** Weiter als das bewegt sich nichts am Stück, sonst springt eine schnelle Figur durch die Wand. */
const STUECK = 0.1;
/** So schnell (m/s) muss einer auf eine Wand zufliegen, damit es ein Aufprall ist und kein Entlangschrammen. */
const PRALLT = 3;
/** So hart (m/s) klatscht auf den Boden, wer von der Wand herunterkippt. Gerechnet wird sein Fall nicht, er ist eine feste Bahn. */
const KLATSCHT = 6.2;
const sprungTempo = (hoehe: number): number => Math.sqrt(2 * MENSCH.schwerkraft * hoehe);
/** Zählt herunter; der Rest einer Rundung gilt als abgelaufen, sonst dauert alles einen Takt zu lang. */
const zaehle = (rest: number, dt: number): number => (rest - dt < EPS ? 0 : rest - dt);

// ---------------------------------------------------------------- Figur

export const neueLauffigur = (ort: Punkt3, winkel = 0): Lauffigur => ({
  x: ort.x, y: ort.y, z: ort.z, vx: 0, vz: 0, vy: 0, winkel, tempo: 0, amBoden: true, zustand: 'steht',
  absprungY: ort.y, kanteBis: ort.y, hochzug: null, klettert: null, gang: null, schlupf: null, drin: null, fahrt: null, ritt: null, sprungWunsch: 0, nachsicht: 0, sprungUnten: false, liegt: 0, aufrappeln: null, schwimmt: null, taucht: null, luftweg: null, blatt: null, netz: null, wurf: false, klebt: null, glatt: 0, drang: 0, haelt: null,
});

/** Nur die Felder der Bewegung, als Kopie. So geht die eigene Figur an das Gerät. */
export const lauffigurVon = (f: Lauffigur): Lauffigur => ({
  x: f.x, y: f.y, z: f.z, vx: f.vx, vz: f.vz, vy: f.vy, winkel: f.winkel, tempo: f.tempo, amBoden: f.amBoden, zustand: f.zustand,
  absprungY: f.absprungY, kanteBis: f.kanteBis,
  hochzug: f.hochzug && { ...f.hochzug, von: { ...f.hochzug.von }, nach: { ...f.hochzug.nach } },
  klettert: f.klettert && { ...f.klettert },
  gang: f.gang && { ...f.gang, von: { ...f.gang.von }, zug: f.gang.zug && { ...f.gang.zug } },
  schlupf: f.schlupf && { ...f.schlupf, von: { ...f.schlupf.von }, nach: { ...f.schlupf.nach } },
  drin: f.drin,
  fahrt: f.fahrt && { ...f.fahrt },
  ritt: f.ritt && kopieRitt(f.ritt),
  sprungWunsch: f.sprungWunsch, nachsicht: f.nachsicht, sprungUnten: f.sprungUnten, liegt: f.liegt, aufrappeln: f.aufrappeln && { ...f.aufrappeln }, schwimmt: f.schwimmt && { ...f.schwimmt }, taucht: f.taucht && { ...f.taucht }, luftweg: f.luftweg && { ...f.luftweg }, blatt: f.blatt && { ...f.blatt, von: { ...f.blatt.von } }, netz: f.netz && { ...f.netz },
  wurf: f.wurf, klebt: f.klebt && { ...f.klebt }, glatt: f.glatt, drang: f.drang, haelt: f.haelt && { ...f.haelt },
});

/** Lässt eine Figur dort fallen, wo sie ist, etwa aus der Hand entwischt. Ändert sie unmittelbar. */
export function fallenLassen(f: Lauffigur): void {
  f.liegt = 0;
  f.aufrappeln = null;
  f.hochzug = null;
  f.klettert = null;
  f.gang = null;
  f.schlupf = null;
  f.fahrt = null;
  f.ritt = null;
  f.schwimmt = null;
  f.taucht = null;
  f.luftweg = null;
  f.blatt = null;
  f.netz = null;
  f.wurf = false;
  f.klebt = null;
  f.vx = f.vz = f.vy = 0;
  f.amBoden = false;
  f.nachsicht = 0;
  f.absprungY = f.y;
  f.kanteBis = f.y;
  f.zustand = 'faellt';
}

/**
 * Ein Druck eines Geschleuderten: Er liegt um einen festen Betrag kürzer, bis nichts mehr zu sparen ist. `um`: wann er drückte, nach der Uhr
 * seines Geräts. Mehrere, die eine stockende Leitung bündelt, zählen so alle, und das Gerät rechnet dasselbe, ohne auf die Antwort zu warten.
 * Wer dabei schwindelt, gewinnt nichts: Früher als `WURF.aufrappeln.schnellstens` steht niemand. `false`: Der Druck zählt nicht. Ändert sie unmittelbar.
 */
export function rappleAuf(f: Lauffigur, um: number): boolean {
  const a = f.aufrappeln, { je, abstand } = WURF.aufrappeln;
  // Geht die Uhr des Geräts einmal zurück, zählen seine Drücke trotzdem weiter: Sonst läge er da, bis sie den letzten wieder eingeholt hat.
  if (!a || a.rest < EPS || f.liegt === 0 || Math.abs(um - a.um) < abstand - EPS) return false;
  const kuerzer = Math.min(je, a.rest);
  a.um = um;
  a.rest = zaehle(a.rest, kuerzer);
  f.liegt = zaehle(f.liegt, kuerzer);
  return true;
}
/** Wie viel davon schon gespart ist, 0 bis 1; `null` = hier hilft kein Drücken. */
export const gerappelt = ({ aufrappeln: a }: Pick<Lauffigur, 'aufrappeln'>): number | null => a && 1 - a.rest / (a.ganz ?? WURF.liegen - WURF.aufrappeln.schnellstens);

// ---------------------------------------------------------------- Ein Schritt

/** Was offen steht: Welt und Sicht haben beides. */
export interface Offenes { durchgaenge: Offen; flieger: Pick<Fliegerstand, 'loch' | 'gummi'> }
/**
 * `fest`: woran sie gerade stößt (festmacher in arena.ts), denn das Alien stellt Tische um. `dinge`: worin man sich verstecken kann; ohne sie läuft sie überall hindurch. `bad`: Wasserstand und
 * Boote (badlage in wanne.ts). `offenes`: wo sie hineinlaufen kann; ohne das kommt sie nur durch die Rohre, und ein Loch im Boden ist dann nur im Sprung offen.
 */
export function menschSchritt(alt: Lauffigur, eingabe: Eingabe, dt: number, fest: readonly Flaeche[], dinge: readonly DingStand[] = [], bad: Badlage = RUHIGES_BAD, offenes: Offenes | null = null): Schritt {
  const f = lauffigurVon(alt), vorfaelle: Vorfall[] = [];
  ueberDieSchwelle(f, eingabe, dt);
  // In Tropfstadt gelten eigene Körper, und verstecken muss man sich dort nicht.
  if (imStadt(f.y)) { fest = STADTFEST; dinge = []; }
  const gedrueckt = eingabe.springen && !f.sprungUnten;
  f.sprungUnten = eingabe.springen;
  if (wirdGefuehrt(f)) { f.tempo = 0; f.sprungWunsch = 0; return { figur: f, vorfaelle }; }
  // Wer umgeworfen ist, kann nichts tun, bis er wieder steht.
  if (gedrueckt && f.liegt === 0) f.sprungWunsch = MENSCH.vorlauf;

  const will = f.liegt > 0 ? { x: 0, z: 0 } : gelesen(eingabe), nass = !f.ritt && nahWanne(f);
  if (f.haelt && !f.gang && !haeltNoch(f.haelt, will)) f.haelt = null;
  // Eben durchs Kippfenster geklettert und den Stick noch gedrückt: Dahinter geht es tief hinunter, da soll er sich erst neu entscheiden.
  const lenkung = f.haelt && aufDemSims(f) ? { x: 0, z: 0 } : will;
  if (nass) { fest = bad.boote.length > 0 ? [...fest, ...bad.boote] : fest; treibeMit(f, bad, dt); }
  // Wer aufsteigt oder einsteigt, ist frei davon.
  if (f.fahrt || f.ritt || f.klebt || f.luftweg || f.gang) f.netz = null;
  // Dort hineingesetzt, etwa aus der Hand gefallen.
  tauchtEin(f, vorfaelle);
  if (f.fahrt) {
    fahren(f, f.fahrt, lenkung, flitzerKoerper(fest, dinge, f), dt, vorfaelle);
    f.sprungWunsch = 0;
  } else if (f.ritt) {
    if (offenes) rittHinaus(f, f.ritt, lenkung, offenes);
    reite(f, f.ritt, lenkung, f.sprungWunsch > 0, fest, dinge, dt, vorfaelle);
    f.sprungWunsch = 0;
    f.amBoden = f.ritt.lage === 'boden';
  } else if (f.klebt && haengtAnWand(f)) klebe(f, f.klebt, dt, fest, vorfaelle);
  else if (f.luftweg) durchDieLuft(f, f.luftweg, lenkung, eingabe.zieht === true, fest, dt, vorfaelle);
  else if (f.gang) hindurch(f, eingabe.zieht === true, fest, dt, vorfaelle);
  else if (insRohr(f, lenkung, vorfaelle) || insSteigrohr(f, lenkung, vorfaelle) || insFarbrohr(f, lenkung, dt, vorfaelle) || (offenes && insOffene(f, lenkung, alt.drang, dt, offenes.durchgaenge, vorfaelle))) hindurch(f, false, fest, dt, vorfaelle);
  else if (f.taucht) tauche(f, lenkung, eingabe.springen, dt, vorfaelle);
  else if (untenDrin(f.y) && !imStadt(f.y)) untenLaufen(f, lenkung, dt, vorfaelle);
  else if (f.hochzug) hochziehen(f, fest, dt);
  else if (f.schwimmt) schwimmen(f, lenkung, eingabe.zieht === true, fest, bad, dt, vorfaelle);
  else if (f.klettert) klettern(f, f.klettert, lenkung, eingabe.zieht === true, fest, dt, vorfaelle);
  else if (f.blatt || insBlatt(f, lenkung, vorfaelle)) aufBlaettern(f, lenkung, eingabe.zieht === true, fest, dt, vorfaelle);
  else if (f.netz || verfaengtSich(f)) imLasernetz(f, lenkung, eingabe.zieht === true, dt, vorfaelle);
  else {
    if (!f.schlupf && f.amBoden && f.liegt === 0 && f.sprungWunsch === 0 && dinge.length > 0) {
      const weg = MENSCH.tempo * dt;
      f.schlupf = ansatz(f, { x: lenkung.x * weg, z: lenkung.z * weg }, dinge, fest);
    }
    const satz = f.schlupf, beginnt = satz !== null && satz.rest === satz.dauer;
    if (!satz || !schluepfe(f, zaehle(satz.rest, dt), dinge, fest)) { gehenUndFallen(f, lenkung, fest, dt, vorfaelle); if (f.wurf) schlaegtEin(f, fest, dinge, vorfaelle); }
    // Erst jetzt: Hängt schon der erste Takt an einer Ecke, gibt es keinen Satz, und dann darf auch niemand davon hören.
    else if (beginnt) { f.vx = f.vz = 0; vorfaelle.push({ art: 'schlupf', ding: satz.ding, raus: satz.raus, aussen: satz.raus ? satz.nach : satz.von }); }
  }
  tauchtEin(f, vorfaelle);
  if (!f.taucht && !f.blatt && !f.fahrt && !f.ritt && !f.gang && !f.hochzug && !f.klettert && !f.schlupf && !f.luftweg) { f.blatt = faengtBlatt(f, alt.y); if (f.blatt) { f.vx = f.vz = 0; vorfaelle.push({ art: 'blatt', was: 'landet', nr: f.blatt.nr, folge: 0, genau: false }); } }
  if (nass && !f.fahrt && !f.blatt) insWasser(f, bad, vorfaelle);
  if (!f.schlupf && !f.fahrt && !f.ritt) drinPruefen(f, dinge);
  if (alt.gang && !f.gang) { const h = { nr: alt.gang.nr, winkel: Math.atan2(lenkung.x, lenkung.z) }; f.haelt = haeltNoch(h, lenkung) ? h : null; }

  // Erst nach dem Prüfen herunterzählen, sonst wäre der Vorlauf um einen Takt kürzer als angegeben.
  f.sprungWunsch = zaehle(f.sprungWunsch, dt);
  f.liegt = zaehle(f.liegt, dt);
  f.glatt = zaehle(f.glatt, dt);
  if (f.liegt === 0) { f.aufrappeln = null; f.klebt = null; }
  f.zustand = zustandVon(f, lenkung);
  // Richtung und Tempo gehen in jeder Kurve 20-mal je Sekunde ans Gerät. Gekürzt wird hier und nicht erst in der Sicht, sonst rechnete die Vorhersage mit anderen Zahlen weiter als der Server.
  f.vx = gekuerzt(f.vx); f.vz = gekuerzt(f.vz); f.winkel = gekuerzt(f.winkel); f.tempo = gekuerzt(f.tempo);
  return { figur: f, vorfaelle };
}

/** Sechs Nachkommastellen: genauer als jedes Bild, halb so lang in der Nachricht. Das || 0 macht aus -0 eine 0. */
const gekuerzt = (v: number): number => Math.round(v * 1e6) / 1e6 || 0;

/** Totzone und höchstens Länge 1: Schräg darf nicht schneller sein als geradeaus, langsamer schon. */
function gelesen(e: Punkt): Punkt {
  const l = Math.hypot(e.x, e.z);
  // + 0 macht aus -0 eine 0: Über die Leitung kommt -0 als 0 an, und die Vorhersage soll dasselbe rechnen.
  return l < MENSCH.eingabeTot ? { x: 0, z: 0 } : { x: e.x / Math.max(1, l) + 0, z: e.z / Math.max(1, l) + 0 };
}

function zustandVon(f: Lauffigur, lenkung: Punkt): MenschZustand {
  if (f.liegt > 0) return 'geworfen';
  if (f.fahrt) return 'faehrt';
  if (f.ritt) return 'reitet';
  if (f.luftweg) return f.luftweg.art === 'zielt' ? 'zielt' : f.luftweg.art === 'seil' ? 'hangelt' : 'fliegt';
  if (f.gang) return gangHaltung(f.gang);
  if (f.hochzug) return 'zieht_hoch';
  if (f.klettert) return 'klettert';
  if (f.schlupf) return 'schluepft';
  if (f.schwimmt) return 'schwimmt';
  if (f.taucht && f.taucht.zuckt > 0) return 'elektrisiert';
  if (f.taucht && f.taucht.fisch !== null) return 'haengt_am_fisch';
  // Auch wer im Wasser schwebt, kann knacken, bis er lenkt oder den Knopf drückt.
  if (f.taucht && !f.amBoden) return GEBUNDEN.has(f.zustand) && lenkung.x === 0 && lenkung.z === 0 && !f.sprungUnten ? f.zustand : 'taucht';
  if (f.netz) return f.netz.lage === 'steht' ? 'duckt' : f.netz.lage === 'huscht' ? 'huscht' : 'zuckt';
  if (f.blatt) return f.blatt.lage === 'fliegt' ? 'schnellt' : f.blatt.lage === 'rutscht' ? 'faellt' : 'federt';
  if (!f.amBoden) return f.vy > 0 ? 'springt' : 'faellt';
  if (GEBUNDEN.has(f.zustand) && lenkung.x === 0 && lenkung.z === 0) return f.zustand;
  return f.tempo > 0.1 ? 'laeuft' : 'steht';
}

function hochziehen(f: Lauffigur, fest: readonly Flaeche[], dt: number): void {
  const h = f.hochzug!;
  h.rest = zaehle(h.rest, dt);
  // Erst hinauf, dann hinüber, sonst ginge die Figur durch die Kante.
  const weit = 1 - h.rest / h.dauer, hinauf = Math.min(1, weit / 0.7), hinueber = Math.max(0, (weit - 0.5) / 0.5);
  f.x = h.von.x + (h.nach.x - h.von.x) * hinueber;
  f.y = h.von.y + (h.nach.y - h.von.y) * hinauf;
  f.z = h.von.z + (h.nach.z - h.von.z) * hinueber;
  f.tempo = 0;
  if (h.rest > 0) return;
  f.x = h.nach.x; f.y = h.nach.y; f.z = h.nach.z;
  f.hochzug = null;
  aufBoden(f);
  // Den Tisch kann das Alien inzwischen weggenommen haben.
  bleibeAmBoden(f, fest);
}

/** Steht wieder. Ab hier zählen Fall und Kante von dieser Höhe. */
function aufBoden(f: Lauffigur): void {
  f.amBoden = true;
  f.vy = 0;
  f.nachsicht = MENSCH.nachsicht;
  f.absprungY = f.y;
  f.kanteBis = f.y + KANTE.hoehe;
}

export function beginneHochzug(f: Lauffigur, nach: Punkt3): void {
  f.amBoden = false;
  f.klettert = null;
  f.vx = f.vz = f.vy = 0;
  f.nachsicht = 0;
  f.hochzug = { von: { x: f.x, y: f.y, z: f.z }, nach: { ...nach }, rest: KANTE.dauer, dauer: KANTE.dauer };
}

// ---------------------------------------------------------------- Klettern

/** Hängt hier etwas über ihr, bevor `bis` erreicht ist, etwa die Tischplatte über der Innenseite eines Tischbeins? */
const unterDach = (f: Punkt3, bis: number, fest: readonly Flaeche[]): boolean =>
  fest.some((d) => { const u = unterkante(d); return u >= f.y + MENSCH.hoehe - EPS && u < bis - EPS && kreisGegen(f.x, f.z, MENSCH.radius - 1e-3, d) !== null; });
/** Die griffige Wand, auf die sie zuläuft und die höher reicht, als ihre Arme kommen: die Richtung dorthin, und wievielmal so schnell wie an der Hecke es hinaufgeht. */
export function griffBei(f: Lauffigur, richtung: Punkt, fest: readonly Flaeche[]): (Punkt & { flink: number }) | null {
  const r = MENSCH.radius + KANTE.naehe;
  for (const k of fest) {
    if (!k.griffig || k.y <= f.y + KANTE.arme || unterkante(k) > f.y + EPS) continue;
    const dx = klemme(f.x, k.x - k.b / 2, k.x + k.b / 2) - f.x, dz = klemme(f.z, k.z - k.t / 2, k.z + k.t / 2) - f.z, d = Math.hypot(dx, dz);
    // Nur vor einer Seite, nicht um die Ecke herum: Dort fände sie oben keinen Platz.
    if (d < EPS || d > r || (Math.abs(dx) > EPS && Math.abs(dz) > EPS) || (dx * richtung.x + dz * richtung.z) / d < (k.griffig > 1 ? KLETTERN.geradeImHaus : KLETTERN.gerade)) continue;
    if (unterDach(f, k.y, fest)) continue;
    return { x: dx / d + 0, z: dz / d + 0, flink: k.griffig };
  }
  return null;
}

/** Ab hier hängt sie daran. */
export function greife(f: Lauffigur, wand: Punkt): void {
  f.klettert = { x: wand.x, z: wand.z, ...neuerZug() };
  f.amBoden = false;
  f.vx = f.vz = f.vy = 0;
  f.nachsicht = 0;
  f.tempo = 0;
}

/** Sitzt ein Zug so viele Sekunden nach dem letzten? Danach färbt auch das Gerät seinen Ring. */
export const imTakt = (seit: number): boolean => seit >= KLETTERN.zug.takt.von - EPS && seit <= KLETTERN.zug.takt.bis + EPS;

export const neuerZug = (): Armzug => ({ seit: 0, schwung: 0, folge: 0, patzer: 0, spaet: false });
/** Ein Zug mit den Armen. Wer hämmert, fängt mit jedem Druck wieder von vorn an und kommt so nie in den Takt. */
function ziehe(g: Armzug, wert: { gut: number; sonst: number }): void {
  if (g.seit < KLETTERN.zug.pause - EPS) return;
  const gut = imTakt(g.seit);
  g.schwung = gut ? wert.gut : Math.max(g.schwung, wert.sonst);
  g.folge = gut ? g.folge + 1 : 0;
  if (!gut) { g.patzer++; g.spaet = g.seit > KLETTERN.zug.takt.bis; }
  g.seit = 0;
}
/** Ein Takt mit den Armen: zählt weiter, zieht, wenn gedrückt wurde, und sagt, wie viel vom Schwung dieser Takt voranbringt. */
export function schwinge(g: Armzug, zieht: boolean, dt: number, wert: { gut: number; sonst: number; tempo: number }): number {
  g.seit = Math.round((g.seit + dt) * 1000) / 1000;
  if (zieht) ziehe(g, wert);
  else if (g.seit > KLETTERN.zug.takt.bis + KLETTERN.zug.nach + EPS) {
    // Verpasst hat den Takt nur, wer schon mitmachte; wer gar nicht drückt, dem ruft niemand etwas zu.
    if (g.folge > 0) { g.patzer++; g.spaet = true; }
    g.folge = g.seit = 0;
  }
  const mehr = Math.min(g.schwung, wert.tempo * dt);
  g.schwung = g.schwung - mehr < EPS ? 0 : g.schwung - mehr;
  return mehr;
}

/**
 * Es geht nur hinauf: langsam, solange man zur Wand hin drückt, und mit jedem Zug (`zieht`) ein Stück dazu; sonst hängt sie da. Springen
 * heißt loslassen, dann war alles umsonst. Dasselbe tut, wer von der Wand weg läuft: Der eine Knopf des Menschen zieht hier und ist nicht frei zum Springen.
 */
function klettern(f: Lauffigur, wand: Kletterhalt, lenkung: Punkt, zieht: boolean, fest: readonly Flaeche[], dt: number, vorfaelle: Vorfall[]): void {
  const vonY = f.y, vonX = f.x, vonZ = f.z;
  f.winkel = Math.atan2(wand.x, wand.z);
  f.vx = f.vz = f.vy = 0;
  // Wer im Laufen zu spät springt, hängt schon ganz unten: Gemeint war der Sprung hinauf, nicht das Loslassen.
  if (f.sprungWunsch > 0 && f.y - f.absprungY < KLETTERN.ganzUnten) {
    f.klettert = null;
    f.kanteBis = f.y + KANTE.hoehe;
    springe(f, vorfaelle);
    return;
  }
  const hin = lenkung.x * wand.x + lenkung.z * wand.z, quer = lenkung.x * wand.z - lenkung.z * wand.x, will = f.sprungWunsch > 0 || hin < -KLETTERN.weg;
  const griff = will ? null : griffBei(f, wand, fest);
  if (!griff) {
    const ab = will ? KLETTERN.abstoss : 0;
    fallenLassen(f);
    f.vx = -wand.x * ab;
    f.vz = -wand.z * ab;
    // Bis sie unten steht, greift sie nichts mehr: Sonst hinge sie im nächsten Takt wieder da.
    f.kanteBis = -1;
    f.sprungWunsch = 0;
    f.tempo = 0;
    return;
  }
  const mehr = schwinge(wand, zieht, dt, KLETTERN.zug);
  f.y += Math.max(0, hin) * KLETTERN.hinauf * griff.flink * dt + mehr;
  const p = freigeschoben(f.x + wand.z * quer * KLETTERN.seite * dt, f.y, f.z - wand.x * quer * KLETTERN.seite * dt, MENSCH.stufeLuft, fest);
  // Zur Seite nur, solange dort noch Wand ist.
  if (p && griffBei({ ...f, ...p }, wand, fest)) { f.x = p.x; f.z = p.z; }
  f.kanteBis = f.y;
  f.tempo = Math.hypot(f.x - vonX, f.y - vonY, f.z - vonZ) / dt;
  // Dicht an einem Zaun wäre oben kein Platz: Dann zieht sie sich ein Stück daneben hinauf, statt kurz vor dem Ziel hinunterzufallen.
  for (const seite of KLETTERN.daneben) {
    const kante = kanteBei({ ...f, x: f.x + wand.z * seite, z: f.z - wand.x * seite }, wand, f.y + MENSCH.stufeLuft, f.y + KANTE.arme, fest);
    if (kante) { beginneHochzug(f, kante.nach); return; }
  }
}

// ---------------------------------------------------------------- Von Blatt zu Blatt

/** Vom Boden ins unterste Blatt der Liane: ein gewöhnlicher Sprung, nur weiß er, wohin. */
function insBlatt(f: Lauffigur, lenkung: Punkt, vorfaelle: Vorfall[]): boolean {
  if (f.sprungWunsch === 0 || !f.amBoden || f.liegt > 0 || f.schlupf || !springtInsBlatt(f, lenkung)) return false;
  f.blatt = beginneBlattsprung(f);
  f.absprungY = f.y;
  f.vx = f.vz = 0;
  f.nachsicht = f.sprungWunsch = 0;
  vorfaelle.push({ art: 'sprung' });
  return true;
}
/** Wie das Blatt schwingt und wohin es ihn wirft, rechnet blattsprung.ts. Hier steht nur, wie es danach weitergeht. */
function aufBlaettern(f: Lauffigur, lenkung: Punkt, zieht: boolean, fest: readonly Flaeche[], dt: number, vorfaelle: Vorfall[]): void {
  const drueckt = zieht || f.sprungWunsch > 0;
  f.sprungWunsch = f.nachsicht = 0;
  f.amBoden = false;
  const ende = federe(f, f.blatt!, lenkung, drueckt, dt, vorfaelle);
  f.kanteBis = f.y;
  if (ende === 'oben') {
    vorfaelle.push({ art: 'landung', hoehe: 0 });
    fallenLassen(f);
    aufBoden(f);
    bleibeAmBoden(f, fest);
    return;
  }
  // Hat das Alien etwas mitten hineingestellt, ist hier kein Platz mehr.
  const platz = ende === null ? freigeschoben(f.x, f.y, f.z, MENSCH.stufeLuft, fest) : null;
  if (platz && Math.hypot(platz.x - f.x, platz.z - f.z) < MENSCH.radius) {
    // Wer dicht an der Liane vorbeifliegt, streift sie nur.
    f.x = platz.x; f.z = platz.z;
    if (f.blatt!.lage === 'federt') f.absprungY = f.y;
    return;
  }
  fallenLassen(f);
  if (ende !== null) f.vx = ende === 'ab' ? BLATT.ab : BLATT.hinunter;
  // Bis sie unten steht, fängt sie kein Blatt mehr auf.
  f.kanteBis = -1;
  f.tempo = 0;
}

// ---------------------------------------------------------------- Durch das Lasernetz

/** Wann die Lücke offen ist und wohin es geht, rechnet lasernetz.ts. Hier steht nur, wie es beginnt und danach weitergeht. */
function imLasernetz(f: Lauffigur, lenkung: Punkt, zieht: boolean, dt: number, vorfaelle: Vorfall[]): void {
  f.netz ??= beginneNetz(f, lenkung);
  const drueckt = zieht || f.sprungWunsch > 0;
  f.sprungWunsch = 0;
  f.wurf = false;
  const fertig = windeDurch(f, f.netz, lenkung, drueckt, dt, vorfaelle);
  aufBoden(f);
  f.nachsicht = 0;
  // Wer hineinfällt, ist erst unten, wenn er unten ist.
  f.amBoden = f.y === 0;
  if (fertig) f.netz = null;
}

// ---------------------------------------------------------------- Durch Klappe, Gitter und Boden

/** Ob das gerade geht, prüft durchgang.ts. Ab hier läuft der Weg von allein, und niemand kehrt darin um. */
export function beginneGang(f: Lauffigur, nr: number, rueck: boolean): void {
  const d = DURCHGAENGE[nr]!, dauer = !rueck && imFall(d, f) ? DURCHGANG.loch.fall : gangDauer(d, rueck);
  f.hochzug = f.klettert = f.schlupf = f.schwimmt = f.taucht = f.blatt = f.netz = null;
  f.amBoden = false;
  f.vx = f.vz = f.vy = 0;
  f.nachsicht = 0;
  f.sprungWunsch = 0;
  f.gang = { nr, rueck, von: { x: f.x, y: f.y, z: f.z }, rest: dauer, dauer, zug: d.art === 'leiter' ? neuerZug() : null };
  f.zustand = zustandVon(f, { x: 0, z: 0 });
}

/** Von allein geht es immer. Auf der Leiter bringt jeder Zug im Takt sie ein Stück weiter, bis sie oben ist; danebenliegen kostet nichts. */
function hindurch(f: Lauffigur, zieht: boolean, fest: readonly Flaeche[], dt: number, vorfaelle: Vorfall[]): void {
  const g = f.gang!, vorher = { x: f.x, y: f.y, z: f.z }, flog = springtAb(g);
  if (umkehrbar(g.nr) && f.sprungWunsch > 0) kehreUm(g);
  g.rest = zaehle(g.rest, dt + (g.zug ? schwinge(g.zug, zieht, dt, KARTONWERTE.zug) : 0));
  if (g.zug && 1 - g.rest / g.dauer >= SPROSSEN_BIS) g.zug = null;
  const { winkel, ...ort } = gangOrt(g), fliegt = springtAb(g);
  Object.assign(f, ort);
  if (fliegt && !flog) { f.absprungY = vorher.y; vorfaelle.push({ art: 'sprung' }); }
  if (winkel !== null) f.winkel = winkel;
  f.tempo = Math.hypot(f.x - vorher.x, f.z - vorher.z) / dt;
  f.sprungWunsch = 0;
  if (g.rest > 0) return;
  f.gang = null;
  f.tempo = 0;
  if (fliegt) vorfaelle.push({ art: 'landung', hoehe: f.absprungY - f.y });
  // Hat das Alien inzwischen etwas vor das Loch gestellt, kommt sie daneben heraus statt mitten in einem Tischbein.
  if (f.y >= 0 && !istFrei(f.x, f.y, f.z, fest)) Object.assign(f, freiDaneben(f, fest));
  aufBoden(f);
  vorfaelle.push({ art: 'durch', nr: g.nr });
}

/** Läuft er gerade in eine Öffnung hinein oder von innen wieder heraus? Dann ist er ab jetzt unterwegs. Von hier und nicht aus einem Regelteil, damit auch das Gerät es voraussagt. */
function insRohr(f: Lauffigur, lenkung: Punkt, vorfaelle: Vorfall[]): boolean {
  const drin = imRohr(f.y);
  if (!f.amBoden || f.liegt > 0 || f.hochzug || f.klettert || f.schlupf || (!drin && Math.abs(f.y) > MENSCH.stufe)) return false;
  const loch = rohrVoraus(f, lenkung, drin);
  if (loch === null) return false;
  const { nr } = ROHRGAENGE[loch]!;
  beginneGang(f, nr, drin);
  vorfaelle.push({ art: 'gang', nr, rueck: drin });
  return true;
}

/**
 * Durch das Loch in der Wannenfront führt niemanden etwas: Er läuft oder springt einfach weiter, und auf der Schwelle zählt seine Höhe von da an für die andere Ebene
 * (stadt.ts). Alles andere an ihm bleibt, wie es ist. Wen die Faust getroffen hat, der rutscht nicht hinein, das rettete ihn vor dem Alien; hinaus schon.
 */
function ueberDieSchwelle(f: Lauffigur, eingabe: Eingabe, dt: number): void {
  if (wirdGefuehrt(f) || f.gang || f.fahrt || f.ritt || f.hochzug || f.klettert || f.schlupf || f.schwimmt || f.drin !== null || (f.liegt > 0 && !imStadt(f.y))) return;
  const vor = f.liegt > 0 ? 0 : gelesen(eingabe).z * MENSCH.tempo, hub = stadtwechsel(f, (f.amBoden && f.liegt === 0 ? vor : f.vz + vor * MENSCH.luftSteuerung) * dt);
  f.y += hub;
  f.absprungY += hub;
  f.kanteBis += hub;
}

/** Vom selben Ort in die andere Richtung. Beide Wege gehen durch dieselben Punkte (gangpunkte in arena.ts), nur verschieden schnell. */
function kehreUm(g: NonNullable<Lauffigur['gang']>): void {
  const d = DURCHGAENGE[g.nr]!, rueck = !g.rueck, dauer = gangDauer(d, rueck);
  Object.assign(g, { rueck, dauer, rest: dauer * (1 - g.rest / g.dauer), von: { ...(rueck ? d.b : d.a) } });
}
/** Ins Steigrohr läuft man hinein wie in die anderen, unten wie oben. Beide Öffnungen zeigen im Bauplan der Garage nach oben, hinein geht es dort also immer nach +z. */
function insSteigrohr(f: Lauffigur, lenkung: Punkt, vorfaelle: Vorfall[]): boolean {
  const will = richtungImPlan(lenkung).z;
  if (!f.amBoden || f.liegt > 0 || f.hochzug || f.klettert || f.schlupf || will < ROHRWERTE.will || will < Math.hypot(lenkung.x, lenkung.z) * ROHRWERTE.geradezu) return false;
  const { a, b, nr } = STEIGWEG, rueck = Math.abs(f.y - b.y) < 0.3, ende = rueck ? b : a, weg = richtungImPlan({ x: f.x - ende.x, z: f.z - ende.z });
  if (Math.abs(f.y - ende.y) > MENSCH.stufe || Math.abs(weg.x) > ROHRWERTE.daneben || Math.abs(weg.z) > ROHRWERTE.heran) return false;
  beginneGang(f, nr, rueck);
  vorfaelle.push({ art: 'gang', nr, rueck });
  return true;
}

/**
 * Hinauf zum Farbeimer: Im Rohr zweigt es an der Wand zur Küche ab, dort läuft man einfach weiter. Es zählt erst dicht an diesem Blech, sonst stiege aus Versehen hinauf, wer nur daran vorbeiwill.
 * Gerechnet wird im Bauplan der Garage: Dort geht es unten nach -z hinein, und oben zeigt die Haube nach +x, wieder hinein geht es also nach -x.
 */
function insFarbrohr(f: Lauffigur, lenkung: Punkt, dt: number, vorfaelle: Vorfall[]): boolean {
  const drang = f.drang;
  f.drang = 0;
  if (!f.amBoden || f.liegt > 0 || f.hochzug || f.klettert || f.schlupf || f.drin !== null) return false;
  const { a, b, nr } = FARBWEG, rueck = !imRohr(f.y), l = Math.hypot(lenkung.x, lenkung.z), will = richtungImPlan(lenkung), hin = rueck ? -will.x : -will.z;
  if (hin < ROHRWERTE.will || hin < l * ROHRWERTE.geradezu) return false;
  const ende = rueck ? b : a, weg = richtungImPlan({ x: f.x - ende.x, z: f.z - ende.z });
  if (rueck ? Math.abs(f.y - b.y) > 0.3 || Math.abs(weg.z) > ROHRWERTE.daneben || Math.abs(weg.x) > ROHRWERTE.heran : Math.abs(weg.x) > ROHRWERTE.daneben || -weg.z < ROHRWERTE.halb - 0.07 || -weg.z > ROHRWERTE.halb + 0.1) return false;
  // Wer eben erst zur Öffnung hereinkam, hält den Stick noch in dieselbe Richtung. Er soll sich erst entscheiden können: links, rechts oder weiter und hinauf.
  if (!rueck && drang + dt < FARBEIMER.drang) { f.drang = drang + dt; return false; }
  beginneGang(f, nr, rueck);
  vorfaelle.push({ art: 'gang', nr, rueck });
  return true;
}

/** Alles andere, was offen steht (einstieg.ts). `drang`: So lange lief er schon bis zum letzten Takt dagegen. */
function insOffene(f: Lauffigur, lenkung: Punkt, drang: number, dt: number, offen: Offen, vorfaelle: Vorfall[]): boolean {
  if ((!f.amBoden && !f.taucht) || (f.taucht?.zuckt ?? 0) > 0 || f.liegt > 0 || f.hochzug || f.klettert || f.schlupf || f.schwimmt || f.blatt || f.netz) return false;
  const vor = einstiegVoraus(f, lenkung, offen);
  if (!vor || f.haelt?.nr === vor.nr) return false;
  if (drang + dt < vor.drang - EPS) { f.drang = drang + dt; return false; }
  beginneGang(f, vor.nr, vor.rueck);
  vorfaelle.push({ art: 'gang', nr: vor.nr, rueck: vor.rueck });
  return true;
}

/** Ob das gerade geht, prüft flieger.ts. */
export function beginneLuftweg(f: Lauffigur, weg: NonNullable<Lauffigur['luftweg']>, ort: Punkt3, winkel: number): void {
  fallenLassen(f);
  Object.assign(f, ort, { winkel, absprungY: ort.y, kanteBis: ort.y, sprungWunsch: 0, tempo: 0, amBoden: weg.art === 'zielt', luftweg: weg });
  f.zustand = zustandVon(f, { x: 0, z: 0 });
}
/** An der Hakenkanone, am Seil und im Papierflugzeug rechnet luftweg.ts. Hier steht nur, wie es danach zu Fuß, im Fall oder an der Kante weitergeht. */
function durchDieLuft(f: Lauffigur, weg: NonNullable<Lauffigur['luftweg']>, lenkung: Punkt, zieht: boolean, fest: readonly Flaeche[], dt: number, vorfaelle: Vorfall[]): void {
  const los = f.sprungWunsch > 0;
  f.sprungWunsch = 0;
  if (weg.art === 'zielt') f.tempo = 0;
  const danach = weg.art === 'zielt' ? ziele(weg, lenkung, zieht, los, dt, vorfaelle) : weg.art === 'seil' ? hangle(f, weg, zieht, los, dt, vorfaelle) : fliege(f, weg, lenkung, dt, fest, vorfaelle);
  if (!danach) return;
  if (danach.art === 'steht') { f.luftweg = null; aufBoden(f); return; }
  const { tempo } = f;
  fallenLassen(f);
  // Beim Fallen greift sie nach nichts: Das Brett ist gleich nebenan.
  f.kanteBis = -1;
  if (danach.art === 'hinauf') beginneHochzug(f, danach.nach);
  else if (danach.art === 'landet') { f.tempo = 0; aufBoden(f); bleibeAmBoden(f, fest); }
  else if (danach.art === 'stuerzt') {
    Object.assign(f, { vx: danach.wand.x * STURZ.prallt, vz: danach.wand.z * STURZ.prallt, vy: STURZ.hoch, tempo });
    liegeNachSturz(f);
  }
}

/** Unter dem Boden und in den Rohren: schneller als oben, ohne Springen, und Erde oder Blech halten einen in der Bahn. Wen die Faust durch ein Loch traf, der rutscht und prallt dagegen. */
function untenLaufen(f: Lauffigur, lenkung: Punkt, dt: number, vorfaelle: Vorfall[]): void {
  const rohr = imRohr(f.y), zwischen = rohr ? zwischenBlech : zwischenErde, tempo = MENSCH.tempo * (rohr ? ROHRWERTE : TUNNELWERTE).schnell, liegt = f.liegt > 0, von = { x: f.x, z: f.z };
  const rest = Math.exp(-MENSCH.reibung * dt), war = f.tempo * rest, vx = liegt ? f.vx : lenkung.x * tempo, vz = liegt ? f.vz : lenkung.z * tempo;
  if (lenkung.x || lenkung.z) f.winkel = Math.atan2(lenkung.x, lenkung.z);
  const stuecke = Math.max(1, Math.ceil((Math.hypot(vx, vz) * dt) / STUECK));
  for (let i = 0; i < stuecke; i++) Object.assign(f, zwischen(f.x + (vx * dt) / stuecke, f.z + (vz * dt) / stuecke));
  f.y = rohr ? ROHREBENE : -TIEFE;
  f.vx = liegt ? vx * rest : 0;
  f.vz = liegt ? vz * rest : 0;
  f.sprungWunsch = 0;
  f.hochzug = null;
  aufBoden(f);
  f.tempo = Math.hypot(f.x - von.x, f.z - von.z) / dt;
  if (liegt) pralle(war, { x: vx, z: vz }, { x: (f.x - von.x) / dt, z: (f.z - von.z) / dt }, vorfaelle);
}

// ---------------------------------------------------------------- Laufen, springen, fallen

/** So breit ist, wer gerade läuft oder im Flitzer sitzt. */
const breite = (f: Pick<Lauffigur, 'fahrt'>): number => (f.fahrt ? FLITZER.radius : MENSCH.radius);

/** Schiebt den Körper aus allem heraus, was seitlich im Weg steht. null = eingeklemmt. */
export function freigeschoben(x: number, y: number, z: number, stufe: number, fest: readonly Flaeche[], r: number = MENSCH.radius): Punkt | null {
  const halte = imStadt(y) ? inDerStadt : aufsGelaende;
  for (let runde = 0; runde < 5; runde++) {
    let geschoben = false;
    ({ x, z } = halte({ x, z }, r));
    for (const k of fest) {
      if (!stehtImWeg(k, y, stufe)) continue;
      const p = kreisGegen(x, z, r, k);
      if (!p) continue;
      geschoben ||= Math.hypot(p.x - x, p.z - z) > EPS;
      x = p.x; z = p.z;
    }
    if (!geschoben) return halte({ x, z }, r);
  }
  return null;
}

/**
 * Über einem Loch ist kein Boden: Wer zu Fuß kommt, läuft am Rand entlang daran vorbei, und zwar fast so schnell wie sonst. Mit dem ganzen Umfang wie an
 * einer Mauer hinge er davor fest, sobald er genau darauf zuläuft. Wer schon darin liegt oder steht, etwa umgeworfen, rutscht Stück für Stück heraus.
 */
function amLochVorbei(f: Lauffigur, x: number, z: number): Punkt {
  // Ein Flitzer soll auch mit den Rädern nicht hineingeraten.
  const rand = DURCHGANG.loch.rand + breite(f) - MENSCH.radius, l = f.amBoden && Math.abs(f.y) < 0.05 ? lochBei(x, z, rand) : null;
  if (!l) return { x, z };
  const dx = x - l.x, dz = z - l.z, d = Math.hypot(dx, dz), nx = d < EPS ? 1 : dx / d, nz = d < EPS ? 0 : dz / d;
  const fehlt = rand - d, weit = Math.min(fehlt, STUECK), wx = x - f.x, wz = z - f.z, seite = wx * nz - wz * nx < 0 ? -1 : 1;
  // Was nach innen verloren geht, kommt am Rand entlang wieder dazu.
  const entlang = fehlt <= STUECK && (wx || wz) ? weit * 0.8 * seite : 0;
  return { x: x + nx * weit + nz * entlang, z: z + nz * weit - nx * entlang };
}

/**
 * Die nächste freie Stelle im Umkreis von einem Meter. In der Wanne von zweien: Wen ein Boot an die Wand drückt, neben Badetuch oder Stäbchen, der kommt erst auf der
 * anderen Seite des Boots wieder hoch.
 */
export function freiDaneben(f: Punkt3, fest: readonly Flaeche[]): Punkt | null {
  const bis = imBecken(f.x, f.z) ? 2.05 : 1.05;
  for (let weit = 0.1; weit < bis; weit += 0.1) for (let i = 0; i < 16; i++) {
    const x = f.x + Math.sin((i * Math.PI) / 8) * weit, z = f.z + Math.cos((i * Math.PI) / 8) * weit;
    // Weiter als einen Meter nur innerhalb der Wanne: Sonst käme er durch ihren Rand hinaus.
    if ((weit < 1.05 || imBecken(x, z)) && istFrei(x, f.y, z, fest)) return { x, z };
  }
  return null;
}

function springe(f: Lauffigur, vorfaelle: Vorfall[]): void {
  f.vy = sprungTempo(MENSCH.sprung);
  f.amBoden = false;
  f.sprungWunsch = 0;
  f.nachsicht = 0;
  vorfaelle.push({ art: 'sprung' });
}

/** Bringt sie mit diesem Tempo einen Takt weiter, in so kleinen Stücken, dass sie durch nichts hindurchspringt. Liefert, wie weit sie im letzten davon noch kam. */
function trage(f: Lauffigur, vx: number, vz: number, fest: readonly Flaeche[], dt: number, vorfaelle: Vorfall[]): Punkt {
  const senkrecht = f.amBoden ? 0 : (Math.abs(f.vy) + MENSCH.schwerkraft * dt) * dt, r = breite(f);
  const stuecke = Math.max(1, Math.ceil(Math.max(Math.hypot(vx, vz) * dt, senkrecht) / STUECK)), h = dt / stuecke, zuletzt = { x: 0, z: 0 };
  for (let i = 0; i < stuecke; i++) {
    const { x, z } = f, stufe = f.amBoden ? MENSCH.stufe : MENSCH.stufeLuft;
    // Geht der eigene Schritt nicht, bleibt sie; klemmt sie zwischen zwei Körpern, rutscht sie ins Freie.
    const hin = amLochVorbei(f, f.x + vx * h, f.z + vz * h), p = freigeschoben(hin.x, f.y, hin.z, stufe, fest, r) ?? freigeschoben(f.x, f.y, f.z, stufe, fest, r) ?? freiDaneben(f, fest);
    if (p) { f.x = p.x; f.z = p.z; }
    if (f.amBoden) bleibeAmBoden(f, fest);
    else fallen(f, fest, h, vorfaelle);
    zuletzt.x = (f.x - x) / h;
    zuletzt.z = (f.z - z) / h;
    if (f.gang) break;
  }
  return zuletzt;
}

/** So viel vom Tempo lässt der Boden einem Flitzer im Garten, 1 ist alles. */
const fahrgrund = (f: Punkt3): number => (!vorDerWand(f) || aufBrettern(f) ? 1 : imHolpern(f) ? FLITZER.holpern : f.y > 0.05 ? 1 : inPfuetze(f) ? FLITZER.matsch : gruenBei(f)?.art === 'busch' ? FLITZER.busch
  : Math.min(FLITZER.rasen, imWasser(f.x, f.z) ? GARTENWERTE.waten : gruenTempo(f)));
/** So schnell geht es nach oben, wenn der Boden zu Ende ist: über die Kante der Schanze mit Schwung, sonst gar nicht. */
const abflug = (f: Lauffigur): number => (f.fahrt && f.liegt === 0 && f.vx > 0 && anDerKante(f) ? f.vx * FLITZER.schanze : 0);

/** Von einem Winkel zum anderen auf dem kürzeren Weg, -PI bis PI. */
const winkelweg = (von: number, nach: number): number => { const w = nach - von; return Math.atan2(Math.sin(w), Math.cos(w)); };
/**
 * Im Flitzer: Der Stick sagt, wohin es gehen soll, die Schnauze dreht sich dorthin, und gefahren wird immer dahin, wohin sie zeigt. Fällt er über eine Kante,
 * behält er seinen Schwung und lenkt erst unten wieder. Wer damit durch die Luft geschleudert wird, fliegt wie jeder andere.
 *
 * Draußen auf der Autostrecke bremsen Äste und Pfütze, über die Schanze fliegt er (abflug), und wer dort anstößt, schlingert kurz: Die Schnauze schwenkt einmal hin und her und zeigt
 * danach wieder dorthin, wo sie war.
 */
function fahren(f: Lauffigur, fahrt: Fahrt, lenkung: Punkt, fest: readonly Flaeche[], dt: number, vorfaelle: Vorfall[]): void {
  if (f.liegt > 0) { gehenUndFallen(f, lenkung, fest, dt, vorfaelle); return; }
  if (f.amBoden) {
    const gas = Math.hypot(lenkung.x, lenkung.z), { dauer, weit, tempo: langsam } = FLITZER.schlingern, rest = fahrt.schlingert ?? 0;
    let soll = 0;
    if (rest !== 0) {
      f.winkel = winkelweg(0, f.winkel + Math.sign(rest) * Math.cos((1 - Math.abs(rest) / dauer) * 2 * Math.PI) * weit * dt);
      if (Math.abs(rest) <= dt) delete fahrt.schlingert; else fahrt.schlingert = rest - Math.sign(rest) * dt;
    }
    if (gas > 0) {
      const weg = winkelweg(f.winkel, Math.atan2(lenkung.x, lenkung.z));
      f.winkel = winkelweg(0, f.winkel + klemme(weg, -FLITZER.dreh * dt, FLITZER.dreh * dt));
      soll = FLITZER.tempo * gas * Math.max(FLITZER.eng, Math.cos(weg)) * fahrgrund(f) * (rest !== 0 ? langsam : 1);
    }
    fahrt.tempo = fahrt.tempo < soll ? Math.min(soll, fahrt.tempo + FLITZER.gas * dt) : Math.max(soll, fahrt.tempo - (gas > 0 ? FLITZER.bremse : FLITZER.rollt) * dt);
    f.vx = Math.sin(f.winkel) * fahrt.tempo;
    f.vz = Math.cos(f.winkel) * fahrt.tempo;
  }
  if (vorSchranke(f)) fahrt.wartet = Math.min(FLITZER.schranke, (fahrt.wartet ?? 0) + dt); else delete fahrt.wartet;
  const { x, z, vx, vz } = f, wollte = Math.hypot(vx, vz), v = trage(f, vx, vz, fest, dt, vorfaelle), noch = Math.min(Math.hypot(v.x, v.z), wollte);
  f.tempo = Math.min(Math.hypot(f.x - x, f.z - z) / dt, wollte);
  if (wollte - noch >= FLITZER.rumms) {
    vorfaelle.push({ art: 'rumms', wucht: wollte - noch });
    // Zuerst weg von dem, woran er stieß.
    if (vorDerWand(f)) fahrt.schlingert = FLITZER.schlingern.dauer * (vx * v.z - vz * v.x > 0 ? 1 : -1);
  }
  // Vor einer Wand dreht der Motor nicht weiter hoch, schiebt aber kräftig genug, um an einem Tischbein vorbeizurutschen, und in der Luft ist der Schwung weg, den sie gekostet hat.
  if (wollte - noch > EPS) {
    fahrt.tempo = Math.min(fahrt.tempo, Math.max(noch, FLITZER.schiebt));
    f.vx = v.x;
    f.vz = v.z;
  }
}

function gehenUndFallen(f: Lauffigur, lenkung: Punkt, fest: readonly Flaeche[], dt: number, vorfaelle: Vorfall[]): void {
  const tempo = MENSCH.tempo * (f.amBoden && f.y < 0.05 ? (imStadt(f.y) ? imKanal(f) : imWasser(f.x, f.z)) ? GARTENWERTE.waten : gruenTempo(f) : 1), eigen = { x: lenkung.x * tempo, z: lenkung.z * tempo };
  let vx = eigen.x, vz = eigen.z, war = f.tempo;
  if (f.amBoden && f.liegt > 0) {
    const rest = Math.exp(-(f.fahrt ? FLITZER : MENSCH).reibung * dt);
    war *= rest;
    vx = f.vx; vz = f.vz;
    f.vx *= rest; f.vz *= rest;
  } else if (f.amBoden) {
    if (f.glatt > 0) {
      // Mit Farbe unter den Sohlen gibt der alte Schwung nur langsam nach. Gemerkt ist davon der Teil, der auch in der Luft bliebe.
      const bleibt = Math.exp(-FARBEIMER.griff * dt), rest = 1 - MENSCH.luftSteuerung;
      vx += (f.vx / rest - vx) * bleibt;
      vz += (f.vz / rest - vz) * bleibt;
    }
    f.vx = vx * (1 - MENSCH.luftSteuerung);
    f.vz = vz * (1 - MENSCH.luftSteuerung);
  } else {
    vx = f.vx + eigen.x * MENSCH.luftSteuerung;
    vz = f.vz + eigen.z * MENSCH.luftSteuerung;
  }
  if (lenkung.x || lenkung.z) f.winkel = Math.atan2(lenkung.x, lenkung.z);
  const vonX = f.x, vonZ = f.z;

  const stand = f.amBoden;
  if (f.sprungWunsch > 0 && f.nachsicht > 0) {
    springe(f, vorfaelle);
  }

  // Im Fluss trägt das Wasser mit, auch wer darin steht. Sein Tempo zählt trotzdem nur, was er selbst läuft: Treiben ist leise.
  const treibt = f.amBoden && f.liegt === 0 && Math.abs(f.y) < 0.05 ? flussBei(f.x, f.z) : null;
  trage(f, vx + (treibt?.x ?? 0) * STROEMUNG, vz + (treibt?.z ?? 0) * STROEMUNG, fest, dt, vorfaelle);
  if (f.gang) { f.tempo = 0; return; }
  f.tempo = Math.min(Math.hypot(f.x - vonX, f.z - vonZ) / dt, Math.hypot(vx, vz));
  if (!f.amBoden && !stand) f.nachsicht = zaehle(f.nachsicht, dt);
  if (f.liegt > 0) pralle(war, { x: vx, z: vz }, { x: (f.x - vonX) / dt, z: (f.z - vonZ) / dt }, vorfaelle);

  const l = Math.hypot(lenkung.x, lenkung.z);
  if (l === 0) return;
  const richtung = { x: lenkung.x / l, z: lenkung.z / l };
  // An der Hecke hält man sich einfach fest, indem man dagegenläuft; im Sprung erst, wenn es nicht mehr hinaufgeht, sonst verschenkte man das Stück.
  // Vor einem Rohr klettert niemand das Regal hinauf: Er ist im nächsten Takt darin.
  const wand = f.liegt === 0 && f.vy <= 0 && rohrVoraus(f, lenkung, false) === null && (f.amBoden || f.kanteBis >= f.y) ? griffBei(f, richtung, fest) : null;
  if (wand) { greife(f, wand); return; }
  if (f.amBoden) return;
  const kante = kanteBei(f, richtung, f.y + MENSCH.stufeLuft, Math.min(f.kanteBis, f.y + KANTE.arme), fest);
  // Wer noch genug Schwung hat, springt einfach hinauf; das ist schneller als hochziehen.
  if (kante && !(f.vy > 0 && f.y + (f.vy * f.vy) / (2 * MENSCH.schwerkraft) >= kante.y)) beginneHochzug(f, kante.nach);
}

/**
 * Was einem Geschleuderten an Tempo fehlt, nimmt ihm eine Wand. Er drückt weiter dagegen, bis er daran heruntergefallen ist; gemeldet wird nur der
 * eine Takt, in dem er den größeren Teil davon verlor. `war`: Tempo im Takt davor, `wollte` und `kam`: Weg in diesem, alles in m/s.
 */
function pralle(war: number, wollte: Punkt, kam: Punkt, vorfaelle: Vorfall[]): void {
  const fx = kam.x - wollte.x, fz = kam.z - wollte.z, l = Math.hypot(fx, fz);
  if (l < EPS) return;
  const wand = { x: fx / l, z: fz / l }, wucht = -(wollte.x * wand.x + wollte.z * wand.z), schnell = Math.hypot(wollte.x, wollte.z);
  // So schnell gleitet er an ihr entlang weiter.
  const entlang = Math.sqrt(Math.max(0, schnell ** 2 - wucht ** 2)), halb = (schnell - entlang) / 2;
  if (wucht >= PRALLT && war - Math.hypot(kam.x, kam.z) >= halb && war > entlang + halb) vorfaelle.push({ art: 'landung', hoehe: 0, wucht, wand });
}

/** Aus der Hand geschleudert: Trifft er eine Wand fest genug, bleibt er daran kleben. Wer vorher aufkam, prallt nur noch ab. */
function schlaegtEin(f: Lauffigur, fest: readonly Flaeche[], dinge: readonly DingStand[], vorfaelle: Vorfall[]): void {
  const prall = vorfaelle.find((v) => v.art === 'landung');
  if (f.amBoden || prall) f.wurf = false;
  if (prall?.art !== 'landung' || !prall.wand || prall.wucht! < WURF.klebtAb || f.amBoden || f.drin !== null) return;
  const halt = haltBei(f, prall.wand, fest, dinge);
  if (!halt) return;
  bleibKleben(f, halt);
  // Der Takt läuft noch: Herunterzählen kommt erst danach.
  vorfaelle.push({ art: 'klebt', wucht: prall.wucht!, halt });
}
function klebe(f: Lauffigur, k: Wandhalt, dt: number, fest: readonly Flaeche[], vorfaelle: Vorfall[]): void {
  const { loest, unten } = klebeSchritt(f, k, zaehle(f.liegt, dt), fest);
  if (loest) vorfaelle.push({ art: 'pelltAb', halt: k });
  if (!unten) return;
  f.aufrappeln = { rest: WURF.spart, um: 0, ganz: WURF.spart };
  aufBoden(f);
  bleibeAmBoden(f, fest);
  vorfaelle.push({ art: 'landung', hoehe: 0, wucht: KLATSCHT });
}

function bleibeAmBoden(f: Lauffigur, fest: readonly Flaeche[]): void {
  const boden = flaecheUnter(f.x, f.z, f.y + MENSCH.stufe, fest);
  // Kleine Absätze geht man auch hinunter, ohne abzuheben.
  const bleibt = boden !== null && boden.y >= f.y - MENSCH.stufe - EPS, hinunter = !bleibt || boden.y < f.y - EPS;
  if (bleibt) { f.y = boden.y; aufBoden(f); } else { f.amBoden = false; f.vy = abflug(f); }
  // Seitlich von einer Treppe herunter: Die Stufe daneben, über die eben noch der Rand der Figur ragte, ist von hier unten eine Mauer. Sonst steckte er einen Takt lang darin.
  const p = hinunter ? freigeschoben(f.x, f.y, f.z, bleibt ? MENSCH.stufe : MENSCH.stufeLuft, fest, breite(f)) : null;
  if (p) { f.x = p.x; f.z = p.z; }
}

function fallen(f: Lauffigur, fest: readonly Flaeche[], h: number, vorfaelle: Vorfall[]): void {
  const von = f.y;
  let y = von + f.vy * h - (MENSCH.schwerkraft * h * h) / 2;
  f.vy -= MENSCH.schwerkraft * h;
  if (y > von) {
    for (const k of fest) {
      const decke = unterkante(k) - MENSCH.hoehe;
      if (decke >= von - EPS && decke < y && liegtUeber(k, f.x, f.z)) { y = Math.max(von, decke); f.vy = 0; }
    }
    f.y = y;
    // Unter der Wanne springt man neben dem Bauch des Beckens hoch: Nur wer mit der Mitte darunter steht, stößt mit dem Kopf an; der Rand der Figur weicht ihm hier aus.
    const p = imStadt(von) ? freigeschoben(f.x, y, f.z, MENSCH.stufeLuft, fest, breite(f)) : null;
    if (p) { f.x = p.x; f.z = p.z; }
    return;
  }
  const hoehe = flaecheUnter(f.x, f.z, von + MENSCH.stufeLuft, fest)?.y ?? (imStadt(von) ? STADTEBENE : 0);
  if (y > hoehe) { f.y = y; return; }
  f.y = hoehe;
  // Über einem Loch geht es einfach weiter hinunter. Wer umgeworfen wurde, bleibt oben und rutscht an den Rand: Ein Schlag soll niemanden vor dem Alien retten.
  const loch = Math.abs(hoehe) < 0.05 && f.liegt === 0 && !f.fahrt ? lochBei(f.x, f.z, DURCHGANG.loch.faellt) : null;
  if (loch) { beginneGang(f, loch.nr, false); vorfaelle.push({ art: 'gang', nr: loch.nr, rueck: false }); return; }
  if (f.absprungY - hoehe >= STURZ.ab && !f.fahrt) liegeNachSturz(f);
  // `tempo` ist noch das vom Takt davor: Wer an der Wand hinunterrutscht, kommt nicht mit der vollen Wucht des Wurfs an.
  vorfaelle.push({ art: 'landung', hoehe: f.absprungY - hoehe, ...(f.liegt > 0 && { wucht: Math.hypot(f.tempo, f.vy) }) });
  aufBoden(f);
}

/** Liegt da wie einer, den das Alien geschleudert hat, nur kürzer. Wer ohnehin länger liegt, bleibt dabei. */
function liegeNachSturz(f: Lauffigur): void {
  if (f.liegt >= STURZ.liegen) return;
  const ganz = STURZ.liegen - STURZ.schnellstens;
  f.liegt = STURZ.liegen;
  f.aufrappeln = { rest: ganz, um: 0, ganz };
}

// ---------------------------------------------------------------- Eingabepuffer

/**
 * Macht aus Nachrichten, die mal gebündelt und mal verspätet kommen, einen Schritt je Takt.
 *
 * Kommt nichts, läuft die Figur höchstens HOECHSTSCHULD Takte mit der letzten Richtung weiter und lässt danach ebenso viele
 * Nachzügler aus; so stimmt die Zahl der Schritte wieder mit der des Geräts überein. Wer schneller sendet als der Takt,
 * gewinnt nichts: Zu viel Aufgestautes wird verworfen. Ein Sprung in einer verworfenen Nachricht geht nicht verloren, er
 * wandert in die nächste; sonst drückte man manchmal vergeblich.
 */
export class Eingabepuffer {
  private static readonly HOECHSTSCHULD = 3;
  private static readonly HOECHSTSTAU = 6;
  private reihe: (Eingabe & { folge: number })[] = [];
  private letzte: Eingabe = { x: 0, z: 0, springen: false };
  /** Ein Druck auf den großen Knopf gilt für genau einen Takt. Wie ein Sprung geht er in einer verworfenen Nachricht nicht verloren. */
  private zugOffen = false;
  private schuld = 0;
  private dauernd = true;
  private sprungOffen = false;
  /** Letzte verarbeitete Folgenummer, geht als Sicht.ich.ack zurück. */
  ack = 0;

  lege(eingabe: Eingabe, folge?: number): void {
    const e: Eingabe = { x: eingabe.x, z: eingabe.z, springen: eingabe.springen };
    if (folge === undefined) { this.zugOffen ||= eingabe.zieht === true; this.dauernd = true; this.reihe = []; this.letzte = e; return; }
    this.dauernd = false;
    const juengste = this.reihe.at(-1)?.folge ?? this.ack;
    if (folge <= juengste) return;
    if (this.schuld > 0) {
      this.schuld--;
      this.ack = folge;
      if (e.springen && !this.letzte.springen) this.sprungOffen = true;
      this.zugOffen ||= eingabe.zieht === true;
      this.letzte = e;
      return;
    }
    this.reihe.push({ ...e, ...(eingabe.zieht ? { zieht: true } : {}), folge });
    if (this.reihe.length <= Eingabepuffer.HOECHSTSTAU) return;
    const weg = this.reihe.shift()!;
    if (weg.springen && !this.letzte.springen) this.sprungOffen = true;
    this.zugOffen ||= weg.zieht === true;
  }

  naechste(): Eingabe {
    const zieht = this.zugOffen;
    this.zugOffen = false;
    const mitZug = (e: Eingabe, z = zieht): Eingabe => (z ? { ...e, zieht: true } : e);
    if (this.dauernd) return mitZug(this.letzte);
    const n = this.reihe.shift();
    if (n) {
      this.ack = n.folge;
      this.letzte = { x: n.x, z: n.z, springen: n.springen || this.sprungOffen };
      this.sprungOffen = false;
      return mitZug(this.letzte, zieht || n.zieht === true);
    }
    if ((this.letzte.x !== 0 || this.letzte.z !== 0) && this.schuld < Eingabepuffer.HOECHSTSCHULD) { this.schuld++; return mitZug(this.letzte); }
    // Der Sprungknopf bleibt, wie er war: Losgelassen und wieder gedrückt wäre ein zweiter Sprung.
    return mitZug({ x: 0, z: 0, springen: this.letzte.springen });
  }

  /**
   * Neue Leitung oder Wechsel zwischen Mensch und Bot: Das Gerät zählt wieder von vorn, eine alte Nummer würde sonst alle
   * seine Schritte als veraltet verwerfen.
   */
  leeren(): void {
    this.reihe = [];
    this.letzte = { x: 0, z: 0, springen: false };
    this.schuld = 0;
    this.ack = 0;
    this.dauernd = true;
    this.sprungOffen = false;
    this.zugOffen = false;
  }
}
