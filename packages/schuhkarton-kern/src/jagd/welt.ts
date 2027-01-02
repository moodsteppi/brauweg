/**
 * Eine neue Welt anlegen und die Handgriffe, die mehrere Regelteile brauchen. Was hier steht, soll kein Regelteil noch einmal
 * selbst schreiben.
 */
import { DINGE, DURCHGAENGE, FLIEGERWEG, GRABUNG, KAESTEN, KREATURPLATZ, STARTLOCH, STARTPLAETZE, STATIONEN, drinnen, istVerdeckt, untenDrin } from './arena.js';
import { neueFische } from './beckenleben.js';
import { fallenLassen, neueLauffigur } from './bewegung.js';
import { keinePost } from './briefschlitz.js';
import { imBlattwerk, neuePflanze } from './fensterplatz.js';
import { BRETTER } from './fliegerplatz.js';
import type { Alien, Kontext, Mensch, Menschenzahl, MenschId, Punkt, Punkt3, Sitz, Welt } from './typen.js';
import { ALIEN, DACH, DURCHGANG, FLIEGER, MENSCH, RUNDE, SCHLAG, SPUR, TERRARIUMSPIELE, WURF, zahlenFuer } from './werte.js';

export function neueWelt(sitze: readonly Sitz[]): Welt {
  const zahl = (rolle: Sitz['rolle']): number => sitze.filter((s) => s.rolle === rolle).length;
  const { riegel, kastenRiegel, schluessel } = zahlenFuer(zahl('mensch') as Menschenzahl, zahl('alien'));
  const aliens = sitze.filter((s) => s.rolle === 'alien').map((s, nr): Alien => ({
    nr, sitz: s.nr,
    // Wo es wirklich beginnt, entscheidet pflicht.ts: Beim Anpfiff ist es am Reparieren.
    hand: { ...STATIONEN.fliege, y: ALIEN.schweben }, handZiel: { ...STATIONEN.fliege }, griff: null, ablage: null, anlauf: null, traegt: null,
    haelt: null, flitzer: null, waffe: null, kreatur: null, schlag: null, griffPause: 0, schlagPause: 0, horchPause: 0, horcht: null, fehlgriffBis: 0, bekleckst: null, wehtBis: 0, wurf: null, schlagBis: 0, pflicht: null,
  }));
  return {
    takt: 0,
    zeit: 0,
    uhr: { phase: 'spiel', rest: RUNDE.dauer, dauer: RUNDE.dauer, verlaengerung: RUNDE.verlaengerung, frisch: false },
    menschen: sitze.flatMap((s): Mensch[] => (s.mensch === null ? [] : [{
      // Jeder schaut schon zum Loch in der Pappe.
      ...neueLauffigur(STARTPLAETZE[s.mensch]!, Math.atan2(STARTLOCH.a.x - STARTPLAETZE[s.mensch]!.x, STARTLOCH.a.z - STARTPLAETZE[s.mensch]!.z)),
      id: s.mensch, sitz: s.nr, ort: 'haus', tutAn: null, knack: null, faenge: 0, zappeln: 0,
      unangreifbarBis: 0, deckungSeit: null, verdeckt: false, sohle: 0, nass: 0, farbtritte: 0, farbe: 0, buntBis: 0, lautBis: 0, draussenSeit: null, tanzt: null,
    }])),
    aliens, alien: aliens[0]!, pannen: [],
    // Welcher Ausgang diese Runde vernagelt ist, würfelt durchgang.ts, und welcher Weg nach einem Fang aus dem Schuhkarton führt, karton.ts. Am Anfang ist es das Startloch, und das von Beginn an:
    // Was ein Alien beim Weggehen wusste, wird schon beim Anpfiff festgehalten.
    durchgaenge: DURCHGAENGE.map((d) => ({ nr: d.nr, zustand: d.hinaus || d.art === 'bretterloch' ? 'verriegelt' : d.karton && d.art !== 'leiter' && d.art !== 'startloch' ? 'zu' : 'offen', riegel: d === GRABUNG ? riegel * DURCHGANG.grabung : d === FLIEGERWEG ? riegel + FLIEGER.riegelMehr : d.hinaus ? riegel : d.art === 'bretterloch' ? DURCHGANG.bretter : 0, auf: 0, fortschritt: 0, knackt: [], entdeckt: !d.hinaus, farbe: null, drin: d.art === 'bretterloch' || d === FLIEGERWEG })),
    // In welchen einer ist, würfelt kasten.ts.
    kaesten: KAESTEN.map((x) => ({ nr: x.nr, zustand: 'zu', riegel: kastenRiegel, auf: 0, fortschritt: 0, knackt: [] })),
    schluessel: { da: 0, noetig: schluessel },
    // Welche es braucht und wo sie liegen, würfelt erkunden.ts.
    werkzeuge: [],
    dinge: DINGE.map((d) => ({ nr: d.nr, x: d.x, z: d.z, lage: d.art === 'poststapel' ? 'fehlt' : 'steht', von: { x: d.x, z: d.z }, seit: 0 })),
    waffen: [],
    // Wo er steht, würfelt flitzer.ts.
    flitzer: null,
    streiche: [],
    // Zu, und das schon lange.
    dach: { auf: false, seit: -(DACH.dauer + DACH.sperre) },
    wanne: { ueber: 0, auf: false },
    eimer: { lage: 'steht', seit: null, mal: 0 },
    pflanze: neuePflanze(),
    // Wann welche kommt, würfelt post.ts.
    post: keinePost(),
    flieger: { seil: null, flugzeug: 0, fehlstarts: 0, start: null, loch: null, gummi: null, bretter: BRETTER.map(() => ({ knarrt: null, kippt: null })) },
    damm: { lage: 'zu', seit: 0, weit: 0, quietschUm: null },
    terrarium: { nr: 0, riegel: TERRARIUMSPIELE.length, auf: 0, fortschritt: 0, knackt: [], male: 0, wieder: 0, offen: false },
    kreatur: { ...KREATURPLATZ, lage: 'drin', seit: 0, winkel: 0, tempo: 0, von: { ...KREATURPLATZ }, dauer: 0, flitzt: false, reiter: null, flattert: false },
    fische: neueFische(),
    krater: [],
    dellen: [],
    spuren: Array.from({ length: SPUR.plaetze }, () => null),
    ergebnis: null,
  };
}

/** Rechnet mit diesem Alien als `welt.alien` und stellt danach wieder ein, was vorher galt. */
export function alsAlien<T>(welt: Welt, alien: Alien, tu: () => T): T {
  const vorher = welt.alien;
  welt.alien = alien;
  try { return tu(); } finally { welt.alien = vorher; }
}
/** Welches ihn in der Hand hat. */
export const haelterVon = (welt: Pick<Welt, 'aliens'>, id: MenschId): Alien | undefined => welt.aliens.find((a) => a.traegt?.id === id);

/** Ist sie frei, hört das Alien nur noch sie: kein Krachen, kein Dröhnen, kein Scheppern, und die Schallwelle findet auch nur sie. */
export const nurKreatur = ({ kreatur }: Pick<Welt, 'kreatur'>): boolean => kreatur.lage === 'frei';

export const menschVon = (welt: Welt, id: MenschId): Mensch | undefined => welt.menschen.find((f) => f.id === id);
export const menschAnSitz = (welt: Welt, sitz: number): Mensch | undefined => welt.menschen.find((f) => f.sitz === sitz);

/** Stellt fest, ob den Menschen gerade ein Ding oder der Boden verbirgt. Dann sieht ihn das Alien nicht und greift ihn nicht. */
export function deckungPruefen(welt: Welt, f: Mensch): void {
  // Wer von der Schockwelle umgeworfen daliegt, den verbirgt nichts, auch wenn er unter einen Tisch rutscht. Auf der Kreatur auch nichts, die ist nicht zu übersehen. Und wer eben herausklettert, ist schon zu sehen.
  if (f.liegt > 0 || f.ritt || f.schlupf?.raus || !(istVerdeckt(f.x, f.y, f.z, welt.dinge) || imBlattwerk(f, welt.pflanze, welt.zeit))) f.deckungSeit = null;
  else f.deckungSeit ??= welt.zeit;
  f.verdeckt = f.deckungSeit !== null && (untenDrin(f.y) || welt.zeit - f.deckungSeit >= MENSCH.untertauchen - 1e-6);
}

// ---------------------------------------------------------------- Menschen

/** Bricht alles ab, woran die Figur gerade ist: Hochziehen, Durchgang, Knacken, Fahren. */
export function loesen(f: Mensch): void {
  f.tutAn = null;
  f.knack = null;
  if (f.hochzug || f.klettert || f.gang || f.schwimmt || f.taucht || f.blatt || f.netz || (f.luftweg && f.luftweg.art !== 'zielt')) fallenLassen(f);
  else if (f.zustand === 'knackt' || f.zustand === 'sabotiert' || f.zustand === 'faehrt' || f.zustand === 'reitet' || f.zustand === 'zielt' || f.schlupf) f.zustand = 'steht';
  f.schlupf = null;
  f.fahrt = null;
  f.ritt = null;
  f.luftweg = null;
  f.wurf = false;
  f.klebt = null;
}

/** Setzt eine Figur stehend an einen Ort, zum Beispiel in den Schuhkarton. Ob dort Platz ist, prüft der Aufrufer. */
export function versetze(f: Mensch, ort: Punkt3): void {
  loesen(f);
  const { sprungUnten } = f;
  Object.assign(f, neueLauffigur(ort, f.winkel), { sprungUnten });
}

/** Sie fliegt mit diesem Schwung davon und kann `liegen` Sekunden lang nichts tun. Lag sie schon und wäre später aufgestanden, bleibt es dabei: Ein Schlag obendrauf hilft niemandem auf. */
export function schleudere(f: Mensch, schwung: Punkt3, liegen: number): void {
  // Von der Wand gerissen: Die Zeit, die er noch gehangen hätte, liegt er nicht auch noch ab.
  if (f.klebt) f.liegt = Math.min(f.liegt, WURF.danach);
  loesen(f);
  if (f.liegt < liegen) Object.assign(f, { liegt: liegen, aufrappeln: null });
  Object.assign(f, { vx: schwung.x, vz: schwung.z, vy: schwung.y, amBoden: false, nachsicht: 0, sprungWunsch: 0, absprungY: f.y, kanteBis: f.y, zustand: 'geworfen', tempo: Math.hypot(schwung.x, schwung.z) });
}

/** Eine Schockwelle von `ort`: Sie fliegt davon weg und bleibt einen Augenblick liegen. `naehe`: 1 dicht daran, 0 am Rand. */
export function wirfUm(f: Mensch, ort: Punkt, naehe: number): void {
  const dx = f.x - ort.x, dz = f.z - ort.z, d = Math.hypot(dx, dz), { nah, fern, hoch } = SCHLAG.wurf, tempo = fern + (nah - fern) * naehe;
  // Genau darunter gibt es kein Weg-davon; dann nach vorn.
  schleudere(f, { x: d > 1e-3 ? (dx / d) * tempo : 0, y: hoch, z: d > 1e-3 ? (dz / d) * tempo : tempo }, SCHLAG.liegen);
}

/** Aus dem Haus, aber noch nicht hinter dem Zaun: Hier hört das Alien jeden. */
export const imGarten = (f: Mensch): boolean => f.ort === 'haus' && !f.gang && !untenDrin(f.y) && !drinnen(f);

/** Durch ein Gartentor. Zählt ab jetzt für den Sieg; den Schluss daraus zieht wertung.ts. */
export function entkommen(k: Pick<Kontext, 'melde'>, f: Mensch, tor: number): void {
  if (f.ort !== 'haus') return;
  loesen(f);
  f.ort = 'frei';
  f.zustand = 'jubelt';
  k.melde({ art: 'entkommen', mensch: f.id, tor });
}
