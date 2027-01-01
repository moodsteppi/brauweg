/**
 * Was der Knopf des Menschen gerade tut. Er sagt es immer selbst, und wo nichts zu tun ist, springt er.
 *
 * Was ein Druck bewirkt, sagt der Kern: wirkungVonTun() rechnet mit denselben Prüfungen, nach denen er danach handelt. Hier wird
 * ihm nur die Sicht zurechtgelegt und aus der Antwort eine Beschriftung. Dazu kommt, wer gerade gar nicht drücken kann.
 * tun.test.ts vergleicht die Beschriftung mit echten Runden.
 */
import { DURCHGAENGE, LEITER, umkehrbar, WURMLOCH } from '@brauweg/schuhkarton-kern/jagd/arena';
import { vorFisch } from '@brauweg/schuhkarton-kern/jagd/beckenleben';
import { eimerPause } from '@brauweg/schuhkarton-kern/jagd/eimer';
import { imStadt } from '@brauweg/schuhkarton-kern/jagd/stadt';
import { lageVon } from '@brauweg/schuhkarton-kern/jagd/fliegerlage';
import { aliensIn, alleSchluessel, dachFrei, freigeschaltet, istVersorgt, kannAnsetzen, kannKnacken, streicheAus, streichpause, vorDurchgang, vorEimer, vorStreich, vorTerrarium, werkzeugFuer, wirkungVonTun, type TunLage } from '@brauweg/schuhkarton-kern/jagd/tun';
import type { Ausgangfarbe, MenschSicht, Sicht, WerkzeugArt } from '@brauweg/schuhkarton-kern/jagd/typen';
import { klebelage } from '@brauweg/schuhkarton-kern/jagd/wandkleben';
import { ALIEN, FARBEIMER, TERRARIUMWERTE, WURF } from '@brauweg/schuhkarton-kern/jagd/werte';

import { traegerVon } from './aliens';

export type TatArt =
  | 'zappeln'
  /** Das Alien hat ihn geschleudert: Je schneller er drückt, desto früher steht er. */
  | 'aufstehen'
  /** Er klebt an einer Wand: Kein Druck hilft, der Ring zeigt, wie lange noch. */
  | 'klebt'
  /** Ein Kästchen oder ein Ausgang mit Schlössern. */
  | 'knacken'
  /** Von unten: wegstemmen, was das Alien auf das Loch gelegt hat. */
  | 'stemmen'
  /** Das Werkzeug an seinem Ausgang anbringen: ein Druck, und es sitzt. */
  | 'ansetzen'
  /** Am Damm im Wildgarten: so schnell kurbeln, wie es geht. */
  | 'kurbeln'
  /** Unter einem Loch: wieder hinauf. Durch alles andere, was offen steht, läuft man einfach hindurch (einstieg.ts im Kern), dafür gibt es keinen Knopf. */
  | 'hinauf'
  /** An der Hecke: mit den Armen nachhelfen. */
  | 'ziehen'
  /** Sabotagen: das Aufziehauto in den Lichtschalter, die Dominosteine als Köder, den Laser aufs Wasserrohr, den Fernseher an, den Motor vom Raumschiff an. */
  | 'auto' | 'domino' | 'laser' | 'fernseher' | 'motor'
  /** Im Bad den Wasserhahn auf, bis die Wanne überläuft; im Heizraum das Ventil am Kessel zu weit, bis es in allen Rohren klopft. */
  | 'hahn' | 'heizung' | 'planet'
  /** Der dicke Knopf in der Garage: Er klappt das Dach auf und wieder zu. */
  | 'dach'
  /** Der große Farbeimer oben auf seinem Brett. */
  | 'kippen'
  /** Die Pflanze auf der Fensterbank. */
  | 'giessen'
  /** Der Weg durch die Luft: an die Hakenkanone, abdrücken, ans Seil, daran hinauf im Takt, ins Papierflugzeug. Und im Steigrohr: wieder hinunter. */
  | 'zielen' | 'schiessen' | 'hangeln' | 'seiltakt' | 'abheben' | 'umkehren'
  /** Auf den Blättern der Liane: drücken, wenn das Blatt umkehrt. */
  | 'federn'
  /** Im Lasernetz: drücken, wenn die Lücke am weitesten offen ist. */
  | 'winden'
  /** Vor dem Terrarium: die Kreatur befreien. */
  | 'terrarium'
  /** Der Flitzer: hinein und wieder heraus. */
  | 'einsteigen' | 'aussteigen'
  /** Die Kreatur: aufspringen, absitzen und an der Wand loslassen: Dann segelt sie hinunter. */
  | 'reiten' | 'absitzen' | 'segeln'
  /** Im großen Aquarium. Hier wirkt der Knopf, solange er unten ist: gehalten hinauf, losgelassen sinken. An einem Fisch hält der Druck fest, und dort lässt ein kurzer Tipp wieder los. */
  | 'auftauchen' | 'festhalten' | 'abstossen'
  /** Hier geht gerade nichts: Der Knopf springt, oder es gibt ihn nicht. */
  | 'unterwegs' | 'nichts';
/** Er steht vor einer Sabotage oder vor dem Terrarium, und es geht gerade nicht. Gedrückt wird dort trotzdem gesprungen. */
export interface Pause {
  art: TatArt;
  /** `zaehlt`: gleich wieder. `spaeter`: wenn das Alien nicht mehr beschäftigt ist oder die Kreatur wieder daheim. `vorbei`: in dieser Runde nicht mehr. */
  lage: 'zaehlt' | 'spaeter' | 'vorbei';
  /** Nur bei `zaehlt`: ganze Sekunden, bis sie wieder geht, und wie viel der Pause um ist, 0 bis 1. */
  rest: number;
  stand: number | null;
}
export interface Tat {
  art: TatArt;
  /** Wie weit es ist, 0 bis 1; null = es dauert nicht. */
  stand: number | null;
  /** Ist schon im Gang: Dann liegt das Knackspiel über dem Knopf. */
  laeuft: boolean;
  /** Beim Ansetzen: was, und die Farbe des Ausgangs. */
  werkzeug?: WerkzeugArt;
  farbe?: Ausgangfarbe | null;
  /** Nur bei `nichts`. */
  pause?: Pause;
}

const tat = (art: TatArt, stand: number | null = null, laeuft = false): Tat => ({ art, stand, laeuft });
/** Hier zählt ein Druck nur im Takt; der Ring um den Knopf zeigt, wann. */
export const brauchtTakt = (art: TatArt): boolean => art === 'zappeln' || art === 'ziehen' || art === 'seiltakt' || art === 'federn' || art === 'winden';
/** Ein kurzer Druck, der im selben Takt wirkt: Er geht als `zieht` mit der Eingabe hinaus und nicht als Aktion. */
export const ziehtSofort = (art: TatArt): boolean => brauchtTakt(art) || art === 'schiessen';
/** Hier lässt ein zweiter Knopf los: die Kanone stehen lassen, vom Seil springen. */
export const kannLoslassen = (art: TatArt): boolean => art === 'schiessen' || art === 'seiltakt';
const GEHALTEN: ReadonlySet<TatArt> = new Set(['auftauchen', 'abstossen']);
/** Hier zählt, wie lange der Knopf unten ist: Er geht wie ein Sprung mit der Eingabe hinaus. Was ein Tipp und was Halten ist, entscheidet der Kern (TAUCHEN.tippt). */
export const wirktGehalten = (art: TatArt): boolean => GEHALTEN.has(art);
const OHNE_KNOPF: ReadonlySet<TatArt> = new Set(['unterwegs', 'nichts']);
/** Hier zählt nur, wie schnell gedrückt wird. */
export const brauchtTempo = (art: TatArt): boolean => art === 'aufstehen';
export const hatKnopf = (art: TatArt): boolean => !OHNE_KNOPF.has(art);

/** Die Hand holt aus, und er hängt an der Wand in ihrem Griff: Weiter hinauf ist er zu langsam, aber abspringen geht noch. */
export const handDroht = (sicht: Sicht, ich: MenschSicht): boolean => ich.zustand === 'klettert' && !imStadt(ich.y) && aliensIn(sicht).some(({ anlauf }) => anlauf !== null && Math.hypot(ich.x - anlauf.x, ich.z - anlauf.z) <= ALIEN.griffWeite);
export const inDerHand = (sicht: Sicht, id: number): boolean => traegerVon(sicht, id) !== undefined;

const ringsum = (sicht: Sicht, ich: MenschSicht): TunLage => ({
  // Wer fährt, steigt nur aus: Das Auto steht zwischen ihm und allem anderen.
  figur: { ...ich, fahrt: ich.zustand === 'faehrt' ? { tempo: 0 } : null },
  kreatur: sicht.kreatur,
  fisch: vorFisch(ich, sicht.fische, sicht.zeit),
  kaesten: sicht.kaesten,
  durchgaenge: sicht.durchgaenge,
  schluessel: sicht.schluessel,
  werkzeuge: sicht.werkzeuge,
  streiche: streicheAus(sicht),
  // Sitzt er selbst daran, ist es für ihn nicht besetzt.
  terrarium: { bereit: sicht.terrarium.bereit, besetzt: sicht.terrarium.besetzt && sicht.ich.knack?.ziel.art !== 'terrarium' },
  flitzer: sicht.flitzer,
  dach: dachFrei(sicht.dach, sicht.zeit),
  eimer: sicht.eimer.lage === 'steht',
  durstig: sicht.pflanze.stufe === 'trocken',
  flieger: lageVon(sicht.flieger, sicht.zeit),
});
/** Nummern wie in STREICHE. */
const STREICHTAT: readonly TatArt[] = ['auto', 'domino', 'laser', 'fernseher', 'motor', 'hahn', 'heizung', 'planet'];
/** Eine Null stünde da, als ginge es schon. */
const zaehlt = (art: TatArt, bis: number, dauer: number): Pause => { const rest = Math.max(1, Math.ceil(bis)); return { art, lage: 'zaehlt', rest, stand: Math.max(0, 1 - rest / dauer) }; };
/** Vor welcher Sabotage steht er, die gerade Pause hat, und wie lange noch? Oder steht er vor dem Terrarium? */
function pauseHier(sicht: Sicht, { figur, streiche, terrarium }: TunLage): Pause | null {
  if (vorTerrarium(figur) && !terrarium.bereit) {
    const { vorbei, wieder } = sicht.terrarium;
    return vorbei || wieder === null || sicht.kreatur?.lage !== 'drin' ? { art: 'terrarium', lage: vorbei ? 'vorbei' : 'spaeter', rest: 0, stand: null } : zaehlt('terrarium', wieder - sicht.zeit, TERRARIUMWERTE.pause);
  }
  const eimer = vorEimer(figur) ? eimerPause(sicht.eimer, sicht.zeit) : null;
  if (eimer !== null) return zaehlt('kippen', eimer - sicht.zeit, FARBEIMER.hin + FARBEIMER.kippt + FARBEIMER.faellt + FARBEIMER.pause);
  // In der Übung gibt es keine.
  const nr = sicht.zusatz.streich ? vorStreich(figur) : null;
  // Während der Inkursion ist das Wurmloch zu: Wer davorsteht, sieht „Später“ statt nur einen springenden Knopf.
  const vor = vorDurchgang(figur), d = vor?.nr === WURMLOCH.nr ? sicht.durchgaenge[vor.nr] : undefined;
  if (d?.gesperrt && freigeschaltet(d, sicht.werkzeuge)) return { art: d.drin ? 'knacken' : 'ansetzen', lage: 'spaeter', rest: 0, stand: null };
  if (nr === null || streiche[nr]!.bereit) return null;
  const { vorbei, wieder } = streicheAus(sicht)[nr]!, art = STREICHTAT[nr]!;
  if (vorbei || wieder === null) return { art, lage: vorbei ? 'vorbei' : 'spaeter', rest: 0, stand: null };
  return zaehlt(art, wieder - sicht.zeit, streichpause(nr));
}
/** Auf der Kreatur gibt es nur, was sie kann. */
function rittTat(ritt: NonNullable<MenschSicht['ritt']>, hier: TunLage): Tat {
  const stand = ritt.dauer > 0 ? 1 - ritt.rest / ritt.dauer : 1;
  if (ritt.lage === 'steigt') return tat('reiten', stand);
  if (wirkungVonTun(hier)?.art === 'absitzen') return tat('absitzen');
  return tat(ritt.lage === 'wand' ? 'segeln' : 'unterwegs');
}
/** Wie weit es an diesen Schlössern insgesamt ist. */
const riegelStand = ({ riegel, auf, fortschritt }: { riegel: number; auf: number; fortschritt: number }): number => Math.min(1, (auf + fortschritt) / Math.max(1, riegel));

/**
 * Steht vor einem Ausgang, an dem man gerade nichts tun kann, weil etwas fehlt: erst das Werkzeug, denn das muss jemand finden, dann die Schlüssel.
 * Dort gibt es keinen Knopf, und das soll niemand für einen Fehler halten.
 */
export function wasFehlt(sicht: Sicht, ich: MenschSicht): WerkzeugArt | 'schluessel' | null {
  const vor = ich.gang === null ? vorDurchgang(ich) : null;
  const d = vor && sicht.durchgaenge[vor.nr];
  if (!d || d.zustand !== 'verriegelt' || kannAnsetzen(d, sicht) || kannKnacken(d, sicht)) return null;
  if (!istVersorgt(d, sicht.werkzeuge)) return werkzeugFuer(d.nr);
  return alleSchluessel(sicht.schluessel) ? null : 'schluessel';
}

export function wasTutTun(sicht: Sicht, ich: MenschSicht): Tat {
  if (inDerHand(sicht, ich.id) || ich.zustand === 'zappelt') return tat('zappeln', ich.zappeln);
  // Auf den Sprossen zieht man wie an einer Hecke: Sie bringen einen auch so hinauf, im Takt nur schneller. Oben am Rand fällt man nur noch hinunter.
  if (ich.gang === LEITER.nr && (ich.zustand === 'laeuft' || ich.zustand === 'klettert')) return tat('ziehen');
  if (ich.gang !== null && umkehrbar(ich.gang)) return tat('umkehren');
  if (ich.zustand === 'elektrisiert') return tat('unterwegs');
  if (ich.zustand === 'haengt_am_fisch') return tat('abstossen');
  if (ich.zustand === 'zielt') return tat('schiessen');
  if (ich.zustand === 'hangelt') return tat('seiltakt');
  if (ich.ritt) return rittTat(ich.ritt, ringsum(sicht, ich));
  if (ich.zustand === 'fliegt') return tat('unterwegs');
  if (ich.zustand === 'geworfen' && ich.klebt && (ich.liegt ?? 0) > WURF.danach) return tat('klebt', Math.min(1, klebelage(ich.liegt!).seit / WURF.klebt));
  if (ich.zustand === 'geworfen' && sicht.ich.mensch === ich.id && sicht.ich.figur?.aufrappeln) return tat('aufstehen');
  // Durch die Luft geflogen und noch nicht wieder auf den Beinen, mitten im Satz ins Versteck oder mit beiden Händen an einer Maschine: Da bewirkt kein Knopf etwas.
  if (ich.gang !== null || ich.zustand === 'geworfen' || ich.zustand === 'schluepft' || ich.zustand === 'sabotiert') return tat('unterwegs');

  // In der Luft bleibt der Knopf stehen: Der Ring läuft schon auf die Landung zu.
  if (ich.blatt && ich.zustand !== 'steht' && ich.zustand !== 'laeuft') return tat('federn');
  if (ich.netz && (ich.zustand === 'duckt' || ich.zustand === 'huscht' || ich.zustand === 'zuckt')) return tat('winden');
  if (ich.zustand === 'klettert') return tat(handDroht(sicht, ich) ? 'nichts' : 'ziehen');
  // Im Wasser derselbe Takt wie an der Wand: Ein Druck ist ein Schwimmzug.
  if (ich.zustand === 'schwimmt') return tat('ziehen');
  const hier = ringsum(sicht, ich), wirkung = wirkungVonTun(hier);
  // Eine Kiste oder der Filter in Reichweite gehen vor, wie überall.
  if (!wirkung && ich.taucht) return tat('auftauchen');
  if (!wirkung) { const pause = pauseHier(sicht, hier); return pause ? { ...tat('nichts'), pause } : tat('nichts'); }
  switch (wirkung.art) {
    case 'kasten': return tat('knacken', riegelStand(sicht.kaesten[wirkung.nr]!), ich.zustand === 'knackt');
    case 'knacken': return tat(DURCHGAENGE[wirkung.nr]!.art === 'brett' ? 'stemmen' : 'knacken', riegelStand(sicht.durchgaenge[wirkung.nr]!), ich.zustand === 'knackt');
    case 'ansetzen': return { ...tat('ansetzen'), werkzeug: werkzeugFuer(wirkung.nr)!, farbe: sicht.durchgaenge[wirkung.nr]!.farbe };
    case 'terrarium': return tat('terrarium', riegelStand(sicht.terrarium), ich.zustand === 'knackt');
    case 'streich': return tat(STREICHTAT[wirkung.nr]!);
    case 'einsteigen': case 'aussteigen': case 'dach': case 'kippen': case 'zielen': case 'hangeln': case 'abheben': return tat(wirkung.art);
    case 'reiten': case 'absitzen': return tat(wirkung.art);
    case 'fisch': return tat('festhalten');
    case 'giessen': return tat('giessen', null, ich.zustand === 'knackt');
    case 'hindurch': return tat('hinauf');
  }
}
