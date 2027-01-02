/**
 * Was ein Druck auf den großen Knopf bewirkt, für den Kern und für das Gerät.
 *
 * Die Regelteile (kreatur, flieger, kasten, terrarium, durchgang, streich, dach, eimer, flitzer, beim Alien pflicht) entscheiden in handeln() mit genau diesen Prüfungen, und wirkungVonTun() fragt sie in der
 * Reihenfolge von HANDELN aus runde.ts ab. Damit beschriftet das Gerät den Knopf. Ob beides zusammenpasst, prüft jagd-tun.test.ts.
 *
 * Alles hier rechnet nur; Welt und Sicht passen beide darauf. Wer gar nicht drücken darf (in der Hand, schon draußen), den weisen runde.ts und
 * die Regelteile vorher ab.
 */
import { DACHPULT, DOMINO, LAERMORT, DURCHGAENGE, FLIEGERWEG, KAESTEN, KARTON, KARTONMITTE, KARTONWEGE, KASTENMASS, STARTLOCH, STATIONEN, STREICHE, WAFFE_FUER, TERRARIUM, TERRARIUMPLATZ, WERKZEUG_FUER, WURMLOCH, ausgangOrt, bisKarton, freieSicht, imKarton, klemme } from './arena.js';
import { KIPPPLATZ } from './eimerplatz.js';
import { anDerKanne } from './fensterplatz.js';
import { lochFrei, wirkungAmFlieger, type Fliegerlage, type Fliegerwirkung } from './fliegerlage.js';
import { imWasser, type Tauchend } from './beckenleben.js';
import { hinterGlas } from './biosphaere.js';
import { rittSteht } from './ritt.js';
import { imRohr } from './rohre.js';
import { imStadt } from './stadt.js';
import { taktlaengen } from './takt.js';
import { untenDrin } from './tunnel.js';
import type { AlienSicht, AusgangArt, Dachstand, DurchgangArt, DurchgangSicht, Fliegerstand, FlitzerSicht, KastenZustand, KreaturSicht, Lauffigur, Panne, Pannenart, Punkt, Punkt3, Ritt, Schluessel, Sicht, StreichStufe, WaffenArt, WerkzeugArt } from './typen.js';
import { DACH, DURCHGANG, FARBEIMER, FLITZER, KARTONWERTE, KASTEN, MENSCH, PANNE, RITT, STREICH, TAUCHEN, TERRARIUMWERTE, TRAGEN, TUNNELWERTE, WAFFE, WEG, WURF } from './werte.js';

/** Gegen die Rundung aufgelaufener Schritte. */
const EPS = 1e-9;

/** Alle Aliens einer Sicht, das eigene oder erste vorn. */
export const aliensIn = ({ alien, weitere }: Pick<Sicht, 'alien' | 'weitere'>): AlienSicht[] => [alien, ...weitere];

/** `fahrt`, `ritt`: Wer im Flitzer oder auf der Kreatur sitzt, kommt an nichts heran, er steigt erst ab. `luftweg`: Wer zielt, hangelt oder fliegt, erst recht nicht. */
export interface Stehend extends Punkt3 { amBoden: boolean; /** Im Aquarium kommt man auch im Schwimmen an alles heran. */ taucht?: Tauchend | null; fahrt?: Lauffigur['fahrt']; luftweg?: Lauffigur['luftweg']; ritt?: Pick<Ritt, 'lage'> | null }

type Griff = NonNullable<AlienSicht['traegt']>;
/**
 * Wie lang die Takte in der Hand sind, einer nach dem anderen, mit jedem Aufruf der nächste. Gewürfelt wird aus dem Augenblick des Zupackens und der Figur: Beides
 * kennen Server und Gerät, also zeigt der Ring genau das, was zählt, und kein Griff ist wie der vorige. Auf Tausendstel gerundet, denn genauer reist `seit` nicht.
 */
export const zappellaengen = ({ id, seit }: Griff): (() => number) => taktlaengen(Math.round(seit * 1000), `zappeln ${id}`, TRAGEN, (lang) => lang);
/** In der Hand: der wievielte Takt um diese Zeit läuft, wie weit er ist, wie lang er dauert und was ein Druck dann täte. Wer hämmert, trifft jeden Takt zu früh. */
export function zappeltakt(griff: Griff, um: number): { nr: number; im: number; lang: number; druck: 'sitzt' | 'daneben' | 'nichts' } {
  const naechster = zappellaengen(griff);
  let nr = 0, im = klemme(um - griff.seit, 0, TRAGEN.hoechstens), lang = naechster();
  for (; im + EPS >= lang; lang = naechster()) { im = Math.max(0, im - lang); nr++; }
  return { nr, im, lang, druck: im >= lang * (1 - TRAGEN.fenster) - EPS ? 'sitzt' : im < lang * TRAGEN.zuSpaet - EPS ? 'nichts' : 'daneben' };
}

const weit = (a: Punkt, b: Punkt): number => Math.hypot(a.x - b.x, a.z - b.z);
/** Hat er die Hände nicht frei? */
const sitzt = (f: Stehend): boolean => !!f.fahrt || !!f.ritt || (f.taucht ? f.taucht.fisch !== null || Number(f.taucht.zuckt) > 0 : false);
/** Hat er Halt, um sich an etwas zu schaffen zu machen? Im Wasser hält er sich daran fest. */
const steht = (f: Stehend): boolean => f.amBoden || !!f.taucht;

/** Vor welchem Kästchen steht die Figur? Egal, ob etwas darin ist. */
export function vorKasten(f: Stehend): number | null {
  if (!steht(f) || sitzt(f) || untenDrin(f.y)) return null;
  let bester: number | null = null, wert: number = KASTEN.reichweite + EPS;
  for (const k of KAESTEN) {
    // Steht es oben auf dem Tisch, reicht niemand vom Boden aus hin.
    if (f.y < k.y - MENSCH.stufe || f.y > k.y + KASTENMASS.h + (f.taucht ? TAUCHEN.mitte : 0) + EPS || !!f.taucht !== imWasser(k)) continue;
    const w = Math.hypot(Math.max(0, Math.abs(f.x - k.x) - KASTENMASS.b / 2), Math.max(0, Math.abs(f.z - k.z) - KASTENMASS.t / 2));
    if (w <= wert) { wert = w; bester = k.nr; }
  }
  return bester;
}

/** An welcher Stelle für einen Streich steht die Figur? Egal, ob gerade einer geht. */
export const vorStreich = (f: Stehend): number | null => (f.amBoden && !sitzt(f) && !untenDrin(f.y) ? STREICHE.find((s) => Math.abs(f.y - s.y) < 1 && weit(f, s) <= STREICH.reichweite + EPS)?.nr ?? null : null);
/** Steht die Figur in der Höhle vor der Scheibe der Kreatur? Egal, ob es sich gerade öffnen lässt. */
export const vorTerrarium = (f: Stehend): boolean => f.amBoden && !sitzt(f) && Math.abs(f.y - TERRARIUMPLATZ.y) < 0.5 && f.z > TERRARIUM.z && weit(f, TERRARIUMPLATZ) <= TERRARIUMWERTE.reichweite + EPS;
/** So viele Sekunden Pause sind es: bei den Dominosteinen vom Anstoßen, bis alle wieder stehen, sonst ab dem Augenblick, in dem das Alien wieder jagt. */
export const streichpause = (nr: number): number => nr === DOMINO ? STREICH.ablauf[DOMINO]!.trifft + STREICH.domino.liegt + STREICH.domino.stehtAuf : PANNE.ruhe;
/** Unter diesen Namen steht in `zusatz.streich`, wo gerade einer geht, wo in dieser Runde keiner mehr, und um welche Zeit er wieder geht. */
export const bereiteStreiche = 'bereit', vorbeieStreiche = 'vorbei', wiederStreiche = 'wieder';
/** `wieder`: null, solange es noch niemand weiß, weil das Alien beschäftigt ist. */
export interface Streichlage { nr: number; bereit: boolean; vorbei: boolean; wieder: number | null }
export const streicheAus = ({ zusatz }: Pick<Sicht, 'zusatz'>): readonly Streichlage[] => {
  const wert = (name: string, nr: number): unknown => { const roh = zusatz.streich?.[name]; return Array.isArray(roh) ? roh[nr] : undefined; };
  return STREICHE.map(({ nr }) => { const w = wert(wiederStreiche, nr); return { nr, bereit: wert(bereiteStreiche, nr) === true, vorbei: wert(vorbeieStreiche, nr) === true, wieder: typeof w === 'number' ? w : null }; });
};

/** Ist eine Sabotage angefangen, aber noch nichts kaputt? So lange geht keine zweite, und von allein geht auch nichts kaputt. Die Dominosteine machen nichts kaputt und halten auch nichts auf. */
export const streichLaeuft = ({ streiche }: { streiche: readonly { nr: number; stufe: StreichStufe }[] }): boolean => streiche.some((s) => LAERMORT[s.nr] === undefined && s.stufe !== 'vorbei');

/** Steht die Figur am Pult für das Dach? Egal, ob sich der Knopf gerade rührt. */
export const vorDach = (f: Stehend): boolean => f.amBoden && !sitzt(f) && Math.abs(f.y) < 1 && weit(f, DACHPULT) <= DACH.reichweite + EPS;
/** Steht die Figur auf der Fensterbank an der Gießkanne oder am großen Topf? Egal, ob die Pflanze noch Durst hat. */
export const vorPflanze = (f: Stehend): boolean => f.amBoden && !sitzt(f) && anDerKanne(f);
/** Steht die Figur auf dem Brett hinter dem großen Farbeimer? Egal, ob gerade einer da ist. */
export const vorEimer = (f: Stehend): boolean => f.amBoden && !f.fahrt && Math.abs(f.y - KIPPPLATZ.y) < 0.3 && weit(f, KIPPPLATZ) <= FARBEIMER.reichweite + EPS;
/** Wie weit das Dach offen ist, von 0 bis 1. */
export const dachweite = ({ auf, seit }: Dachstand, zeit: number): number => { const t = klemme((zeit - seit) / DACH.dauer, 0, 1); return auf ? t : 1 - t; };
/** Erst wenn die Klappen stehen, geht der Knopf wieder. */
export const dachFrei = ({ seit }: Dachstand, zeit: number): boolean => zeit - seit >= DACH.dauer + DACH.sperre - 1e-3;

/** Was das Alien von hier aus reparieren kann: das nächste Kaputte in Reichweite seiner Hand, ohne Mauer dazwischen. */
export function vorPanne({ hand, pannen }: { hand: Punkt; pannen: readonly Panne[] }): Pannenart | null {
  let bestes: Pannenart | null = null, wert: number = WEG.reichweite + EPS;
  for (const { spiel } of pannen) {
    const w = weit(hand, STATIONEN[spiel]);
    if (w > wert || !freieSicht(hand, STATIONEN[spiel])) continue;
    wert = w;
    bestes = spiel;
  }
  return bestes;
}

/** Da läuft man einfach hinein (rohre.ts, flieger.ts, eimerplatz.ts). */
export const OHNE_KNOPF: ReadonlySet<DurchgangArt> = new Set<DurchgangArt>(['rohrloch', 'steigrohr', 'farbrohr']);
/** Passt diese Waffe zu diesem Ausgang? */
export const waffePasst = (waffe: WaffenArt, nr: number): boolean => WAFFE_FUER[DURCHGAENGE[nr]!.art] === waffe;
/** Vor welchem offenen Ausgang ist die Hand? Gemeint ist der Ausgang selbst oder die Stelle, an der das Alien beim Zumachen steht. Ob die Waffe passt, ist eine andere Frage. Beim Weg durch die Luft zählt nicht der Käfig, sondern das Loch im Rolltor. */
export function vorOffenem({ hand, durchgaenge, flieger }: { hand: Punkt; durchgaenge: readonly Pick<DurchgangSicht, 'nr' | 'zustand'>[]; flieger: Pick<Fliegerstand, 'loch' | 'gummi'> }): number | null {
  let bester: number | null = null, wert: number = WAFFE.reichweite + EPS;
  for (const { nr, zustand } of durchgaenge) {
    const waffe = WAFFE_FUER[DURCHGAENGE[nr]!.art];
    if (!waffe || !(nr === FLIEGERWEG.nr ? lochFrei(flieger) : zustand === 'offen')) continue;
    for (const p of [ausgangOrt(nr), STATIONEN[waffe]]) if (weit(hand, p) <= wert && freieSicht(hand, p)) { wert = weit(hand, p); bester = nr; }
  }
  return bester;
}

export interface VorDurchgang { nr: number; /** Steht am Ende `b`: unten im Tunnel unter einem Loch oder außen am Schuhkarton. */ rueck: boolean }
/** Vor welchem Durchgang steht die Figur, oder unter welchem Loch? Egal, ob er offen ist. Wo man einfach hineinläuft, zählt hier nicht. */
export function vorDurchgang(f: Stehend): VorDurchgang | null {
  if (!steht(f) || sitzt(f) || imRohr(f.y) || imStadt(f.y)) return null;
  const unten = untenDrin(f.y);
  let bester: VorDurchgang | null = null, wert = Infinity;
  for (const d of DURCHGAENGE) for (const rueck of OHNE_KNOPF.has(d.art) ? [] : d.hinaus || d.art === 'rutsche' ? [false] : [false, true]) {
    const ende = rueck ? d.b : d.a, w = weit(f, ende);
    if (w > wert || w > (unten ? TUNNELWERTE.reichweite : d.art === 'brett' ? DURCHGANG.loch.reichweite : DURCHGANG.reichweite) + EPS || Math.abs(f.y - ende.y) > DURCHGANG.hoehe) continue;
    wert = w;
    bester = { nr: d.nr, rueck };
  }
  return bester;
}

/** Steht die Figur neben dem geparkten Flitzer oder darauf? */
export const vorFlitzer = (f: Stehend, fl: Pick<FlitzerSicht, 'x' | 'y' | 'z' | 'lage'> | null): boolean =>
  fl?.lage === 'steht' && f.amBoden && !sitzt(f) && weit(f, fl) <= FLITZER.reichweite + EPS && Math.abs(f.y - fl.y) <= FLITZER.hoch && freieSicht(f, fl);

/** Kann er hier auf die Kreatur springen? Sie muss frei herumlaufen oder auf dem Tisch warten, und es darf noch niemand auf ihr sitzen. */
export const vorKreatur = (f: Stehend, c: Reittier | null): boolean =>
  (c?.lage === 'frei' || c?.lage === 'wartet') && c.reiter === null && f.amBoden && !sitzt(f) && !f.luftweg && !untenDrin(f.y) && !imStadt(f.y) && !imKarton(f) && !hinterGlas(f) && weit(f, c) <= RITT.reichweite + EPS && Math.abs(f.y - c.y) <= RITT.hoch && freieSicht(f, c);
type Reittier = Pick<KreaturSicht, 'x' | 'y' | 'z' | 'lage' | 'reiter'>;
export type Reitwirkung = { art: 'reiten' } | { art: 'absitzen' };
/** Was der große Knopf mit der Kreatur zu tun hat; null: nichts. Wer schon reitet, für den gibt es dann auch sonst nichts. */
export function wirkungBeimReiten({ figur, kreatur }: Pick<TunLage, 'figur' | 'kreatur'>): Reitwirkung | null {
  if (!figur.ritt) return vorKreatur(figur, kreatur) ? { art: 'reiten' } : null;
  return rittSteht(figur.ritt) ? { art: 'absitzen' } : null;
}

/** Was man von einem Durchgang wissen muss, um dort etwas zu tun. */
type Vorne = Pick<DurchgangSicht, 'nr' | 'zustand' | 'riegel' | 'auf' | 'drin' | 'geflickt' | 'gesperrt'>;
/** Was ringsum ist, aus Welt oder Sicht. */
export interface TunLage {
  figur: Stehend;
  kaesten: readonly { nr: number; zustand: KastenZustand }[];
  durchgaenge: readonly Vorne[];
  schluessel: Schluessel;
  werkzeuge: readonly { art: WerkzeugArt; da: boolean }[];
  /** Wo gerade ein Streich geht (streicheAus). */
  streiche: readonly { nr: number; bereit: boolean }[];
  /** Rührt sich der Knopf für das Dach (dachFrei)? */
  dach: boolean;
  /** Steht oben auf dem Brett ein Farbeimer bereit? */
  eimer: boolean;
  /** Will die Pflanze auf der Fensterbank noch Wasser? */
  durstig: boolean;
  /** `bereit`: Das Terrarium lässt sich gerade öffnen. `besetzt`: Jemand ist schon dabei. */
  terrarium: { bereit: boolean; besetzt: boolean };
  flitzer: Pick<FlitzerSicht, 'x' | 'y' | 'z' | 'lage'> | null;
  /** Wo die Kreatur ist und ob schon jemand auf ihr sitzt. */
  kreatur: Reittier | null;
  /** An welchem großen Fisch er sich gerade festhalten kann (vorFisch in beckenleben.ts). */
  fisch: number | null;
  /** Seil und Papierflugzeug (lageVon in fliegerlage.ts). */
  flieger: Fliegerlage;
}
export const alleSchluessel = ({ da, noetig }: Schluessel): boolean => da >= noetig;
/** Womit dieser Ausgang aufgeht; null bei einem Bodenbrett und im Schuhkarton. */
export const werkzeugFuer = (nr: number): WerkzeugArt | null => { const { art } = DURCHGAENGE[nr]!; return art in WERKZEUG_FUER ? WERKZEUG_FUER[art as AusgangArt] : null; };
/** Zu welchem Ausgang ein Werkzeug gehört. */
export const ausgangZu = (art: WerkzeugArt): number => DURCHGAENGE.find((d) => werkzeugFuer(d.nr) === art)!.nr;
export const hatWerkzeug = (werkzeuge: TunLage['werkzeuge'], nr: number): boolean => { const art = werkzeugFuer(nr); return art === null || werkzeuge.some((w) => w.art === art && w.da); };
/** Geht es hier mit einem Druck hindurch? Nur unter einem offenen Loch, hinauf: Dort läuft man meistens weiter. Überall sonst läuft man einfach hinein (einstieg.ts, im Schuhkarton laeuftHinein). */
export const gehtHindurch = ({ nr, rueck }: VorDurchgang, zustand: DurchgangSicht['zustand']): boolean => zustand === 'offen' && rueck && DURCHGAENGE[nr]!.art === 'brett';
/**
 * In welchen offenen Weg aus dem Schuhkarton läuft die Figur gerade hinein? In die Rolle fällt sie, in der Pappe zählt, ob sie bis an die Wand heran ist. Auch mitten
 * im Sprung: Wer dort weiter auf „Springen“ tippt, steht nie.
 */
export function laeuftHinein(f: Punkt3, durchgaenge: readonly Pick<DurchgangSicht, 'nr' | 'zustand'>[]): number | null {
  return [STARTLOCH, ...KARTONWEGE].find(({ nr, art, a, b }) => {
    if (durchgaenge[nr]?.zustand !== 'offen' || f.y < a.y - 0.05 || f.y > a.y + DURCHGANG.hoehe) return false;
    if (art === 'bodenloch') return weit(f, a) <= KARTONWERTE.hinein;
    const l = weit(a, b), x = (b.x - a.x) / l, z = (b.z - a.z) / l, dx = f.x - a.x, dz = f.z - a.z;
    return dx * x + dz * z >= -KARTONWERTE.davor && Math.abs(dx * z - dz * x) <= KARTONWERTE.hinein;
  })?.nr ?? null;
}
/** Hier braucht niemand Schlüssel. */
const MIT_HAENDEN: ReadonlySet<DurchgangArt> = new Set<DurchgangArt>(['bretterloch', 'brett']);
/** Das Werkzeug für diesen Ausgang steckt schon oder ist wenigstens in der Tasche. */
export const istVersorgt = ({ nr, drin }: Pick<DurchgangSicht, 'nr' | 'drin'>, werkzeuge: TunLage['werkzeuge']): boolean => drin || hatWerkzeug(werkzeuge, nr);
/** Diesen Ausgang haben die Menschen freigeschaltet: Sein Werkzeug ist eingesammelt, oder er steht schon offen. Vorher zeigt ihn ihnen nichts, weder Pfeil noch Karte noch Schild: Sonst stünden lauter Ziele da, an denen sie noch nichts ausrichten können. */
export const freigeschaltet = (d: Pick<DurchgangSicht, 'nr' | 'drin' | 'zustand'> | undefined, werkzeuge: TunLage['werkzeuge']): boolean => d?.zustand === 'offen' || (d?.zustand === 'verriegelt' && istVersorgt(d, werkzeuge));
/**
 * Ein Ausgang braucht zweierlei: Seine Schlösser gehen mit allen Schlüsseln auf, und sein Werkzeug muss angesetzt sein. Was zuerst kommt, ist gleich; auch
 * wer noch Schlüssel sucht, kann das Werkzeug schon anbringen. Die Bretter vor dem Loch zur Garage reißt man mit bloßen Händen ab, und auch was auf einem
 * Loch im Boden liegt, stemmt man so weg.
 */
/** Das letzte Schloss am Damm ist das Aufkurbeln. */
export const istKurbel = ({ nr, auf, riegel }: Pick<Vorne, 'nr' | 'auf' | 'riegel'>): boolean => DURCHGAENGE[nr]!.art === 'papierboot' && auf === riegel - 1;
/** Und am Wurmloch das Stellen des Rings. */
export const istRing = ({ nr, auf, riegel }: Pick<Vorne, 'nr' | 'auf' | 'riegel'>): boolean => nr === WURMLOCH.nr && auf === riegel - 1;
/** Für beides muss das Werkzeug erst einmal daran sein. */
export const wartetAufWerkzeug = (d: Pick<Vorne, 'nr' | 'auf' | 'riegel' | 'drin'>): boolean => (istKurbel(d) || istRing(d)) && !d.drin;
export const kannKnacken = ({ nr, zustand, auf, riegel, drin, gesperrt }: Vorne, { schluessel }: Pick<TunLage, 'schluessel'>): boolean => zustand === 'verriegelt' && !gesperrt && auf < riegel && !wartetAufWerkzeug({ nr, auf, riegel, drin }) && (MIT_HAENDEN.has(DURCHGAENGE[nr]!.art) || alleSchluessel(schluessel));
export const kannAnsetzen = ({ nr, zustand, drin, gesperrt }: Vorne, { werkzeuge }: Pick<TunLage, 'werkzeuge'>): boolean => zustand === 'verriegelt' && !gesperrt && !drin && hatWerkzeug(werkzeuge, nr);
export type TunWirkung =
  | { art: 'kasten'; nr: number }
  | { art: 'ansetzen'; nr: number }
  | { art: 'knacken'; nr: number }
  | { art: 'hindurch'; nr: number; rueck: boolean }
  | { art: 'streich'; nr: number }
  | { art: 'dach' }
  | { art: 'kippen' }
  | { art: 'giessen' }
  | { art: 'terrarium' }
  /** An einem großen Fisch festhalten. */
  | { art: 'fisch'; nr: number }
  | { art: 'einsteigen' }
  | { art: 'aussteigen' }
  | Reitwirkung
  | Fliegerwirkung;

/** null = der Druck bewirkt nichts. */
export function wirkungVonTun(lage: TunLage): TunWirkung | null {
  const { figur, flitzer } = lage;
  if (figur.fahrt) return figur.amBoden ? { art: 'aussteigen' } : null;
  if (figur.luftweg) return null;
  // Sie vor allem anderen: Alles andere läuft nicht weg.
  const ritt = wirkungBeimReiten(lage);
  if (ritt || figur.ritt) return ritt;
  if (lage.fisch !== null) return { art: 'fisch', nr: lage.fisch };
  if (figur.taucht && figur.taucht.fisch !== null) return null;
  return wirkungAmFlieger(figur, lage.flieger, lage.durchgaenge[FLIEGERWEG.nr]?.zustand) ?? wirkungAmOrt(lage) ?? (vorFlitzer(figur, flitzer) ? { art: 'einsteigen' } : null);
}
/** Alles, was seinen festen Platz hat, geht dem Flitzer vor: Der lässt sich wegfahren. */
function wirkungAmOrt({ figur, kaesten, durchgaenge, schluessel, werkzeuge, streiche, dach, eimer, durstig, terrarium }: TunLage): TunWirkung | null {
  const kasten = vorKasten(figur);
  if (kasten !== null && kaesten[kasten]?.zustand === 'zu') return { art: 'kasten', nr: kasten };
  if (vorTerrarium(figur)) return terrarium.bereit && !terrarium.besetzt ? { art: 'terrarium' } : null;
  const vor = vorDurchgang(figur), zustand = vor && durchgaenge[vor.nr]?.zustand;
  const sonst = (): TunWirkung | null => { const streich = vorStreich(figur); return streich !== null && streiche[streich]?.bereit ? { art: 'streich', nr: streich } : null; };
  // Auch ein offener Durchgang steht nichts anderem im Weg.
  if (!vor || !zustand || zustand === 'zu' || zustand === 'unbekannt' || (zustand === 'offen' && !gehtHindurch(vor, zustand))) {
    return sonst() ?? (dach && vorDach(figur) ? { art: 'dach' } : eimer && vorEimer(figur) ? { art: 'kippen' } : durstig && vorPflanze(figur) ? { art: 'giessen' } : null);
  }
  if (gehtHindurch(vor, zustand)) return { art: 'hindurch', ...vor };
  // Das Werkzeug zuerst: Es ist mit einem Druck getan.
  // Lässt sich hier noch nichts tun, steht es auch nichts anderem im Weg: Gleich neben dem Wurmloch sitzt der Hebel der Inkursion.
  const d = durchgaenge[vor.nr]!;
  return kannAnsetzen(d, { werkzeuge }) ? { art: 'ansetzen', nr: vor.nr } : kannKnacken(d, { schluessel }) ? { art: 'knacken', nr: vor.nr } : sonst();
}

// ---------------------------------------------------------------- In den Schuhkarton werfen

/**
 * Wo im Schuhkarton er landet, wenn er von `von` in Richtung `hin` (Länge 1) geworfen wird. null: zu weit weg, daran vorbei, eine Mauer dazwischen.
 * Auch das Gerät fragt danach: Der Knopf sagt vorher, dass es passt.
 */
export function wurfplatz(von: Punkt, hin: Punkt): Punkt | null {
  const { weite, daneben } = WURF.karton, { x0, x1, z0, z1 } = KARTONMITTE, weit = bisKarton(von);
  if (weit === 0 || weit > weite) return null;
  // Wo der Strahl der Mitte am nächsten kommt; von dort die nächste Stelle, an der auch die Hand ablegen würde.
  const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, l = (mx - von.x) * hin.x + (mz - von.z) * hin.z;
  if (l <= 0) return null;
  const x = von.x + hin.x * l, z = von.z + hin.z * l, platz = { x: klemme(x, x0, x1), z: klemme(z, z0, z1) };
  if (x < KARTON.x0 - daneben || x > KARTON.x1 + daneben || z < KARTON.z0 - daneben || z > KARTON.z1 + daneben) return null;
  return freieSicht(von, platz) ? platz : null;
}
