/**
 * Was ein Druck auf den großen Knopf bewirkt, für den Kern und für das Gerät.
 *
 * Die Regelteile (kasten, durchgang, streich, flitzer, beim Alien pflicht) entscheiden in handeln() mit genau diesen Prüfungen, und wirkungVonTun() fragt sie in der
 * Reihenfolge von HANDELN aus runde.ts ab. Damit beschriftet das Gerät den Knopf. Ob beides zusammenpasst, prüft jagd-tun.test.ts.
 *
 * Alles hier rechnet nur; Welt und Sicht passen beide darauf. Wer gar nicht drücken darf (in der Hand, schon draußen), den weisen runde.ts und
 * die Regelteile vorher ab.
 */
import { DOMINO, DURCHGAENGE, KAESTEN, KARTON, KARTONMITTE, KARTONWEGE, KASTENMASS, STATIONEN, STREICHE, WERKZEUG_FUER, bisKarton, freieSicht, klemme } from './arena.js';
import { imRohr } from './rohre.js';
import { untenDrin } from './tunnel.js';
import type { AlienSicht, AusgangArt, DurchgangSicht, FlitzerSicht, KastenZustand, Lauffigur, Panne, Punkt, Punkt3, Schluessel, Sicht, SpielArt, StreichStufe, WerkzeugArt } from './typen.js';
import { DURCHGANG, FLITZER, KARTONWERTE, KASTEN, MENSCH, PANNE, STREICH, TRAGEN, TUNNELWERTE, WEG, WURF } from './werte.js';

/** Gegen die Rundung aufgelaufener Schritte. */
const EPS = 1e-9;

/** Alle Aliens einer Sicht, das eigene oder erste vorn. */
export const aliensIn = ({ alien, weitere }: Pick<Sicht, 'alien' | 'weitere'>): AlienSicht[] => [alien, ...weitere];

/** `fahrt`: Wer im Flitzer sitzt, kommt an nichts heran, er steigt erst aus. */
export interface Stehend extends Punkt3 { amBoden: boolean; fahrt?: Lauffigur['fahrt'] }

/** In der Hand: der wievielte Takt, wie weit er ist und was ein Druck jetzt täte. Wer hämmert, trifft jeden Takt zu früh. */
export function zappeltakt(seit: number): { nr: number; im: number; druck: 'sitzt' | 'daneben' | 'nichts' } {
  const nr = Math.max(0, Math.floor((seit + EPS) / TRAGEN.takt)), im = Math.max(0, seit - nr * TRAGEN.takt);
  return { nr, im, druck: im >= TRAGEN.takt - TRAGEN.fenster - EPS ? 'sitzt' : im < TRAGEN.zuSpaet - EPS ? 'nichts' : 'daneben' };
}

const weit = (a: Punkt, b: Punkt): number => Math.hypot(a.x - b.x, a.z - b.z);

/** Vor welchem Kästchen steht die Figur? Egal, ob etwas darin ist. */
export function vorKasten(f: Stehend): number | null {
  if (!f.amBoden || f.fahrt || untenDrin(f.y)) return null;
  let bester: number | null = null, wert: number = KASTEN.reichweite + EPS;
  for (const k of KAESTEN) {
    // Steht es oben auf dem Tisch, reicht niemand vom Boden aus hin.
    if (f.y < k.y - MENSCH.stufe || f.y > k.y + KASTENMASS.h + EPS) continue;
    const w = Math.hypot(Math.max(0, Math.abs(f.x - k.x) - KASTENMASS.b / 2), Math.max(0, Math.abs(f.z - k.z) - KASTENMASS.t / 2));
    if (w <= wert) { wert = w; bester = k.nr; }
  }
  return bester;
}

/** An welcher Stelle für einen Streich steht die Figur? Egal, ob gerade einer geht. */
export const vorStreich = (f: Stehend): number | null => (f.amBoden && !f.fahrt && !untenDrin(f.y) ? STREICHE.find((s) => Math.abs(f.y - s.y) < 1 && weit(f, s) <= STREICH.reichweite + EPS)?.nr ?? null : null);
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
export const streichLaeuft = ({ streiche }: { streiche: readonly { nr: number; stufe: StreichStufe }[] }): boolean => streiche.some((s) => s.nr !== DOMINO && s.stufe !== 'vorbei');

/** Was das Alien von hier aus reparieren kann: das nächste Kaputte in Reichweite seiner Hand, ohne Mauer dazwischen. */
export function vorPanne({ hand, pannen }: { hand: Punkt; pannen: readonly Panne[] }): SpielArt | null {
  let bestes: SpielArt | null = null, wert: number = WEG.reichweite + EPS;
  for (const { spiel } of pannen) {
    const w = weit(hand, STATIONEN[spiel]);
    if (w > wert || !freieSicht(hand, STATIONEN[spiel])) continue;
    wert = w;
    bestes = spiel;
  }
  return bestes;
}

export interface VorDurchgang { nr: number; /** Steht am Ende `b`: unten im Tunnel unter einem Loch oder außen am Schuhkarton. */ rueck: boolean }
/** Vor welchem Durchgang steht die Figur, oder unter welchem Loch? Egal, ob er offen ist. In die Rohre läuft man einfach hinein (rohre.ts), sie zählen hier nicht. */
export function vorDurchgang(f: Stehend): VorDurchgang | null {
  if (!f.amBoden || f.fahrt || imRohr(f.y)) return null;
  const unten = untenDrin(f.y);
  let bester: VorDurchgang | null = null, wert = Infinity;
  for (const d of DURCHGAENGE) for (const rueck of d.art === 'rohrloch' ? [] : d.hinaus ? [false] : [false, true]) {
    const ende = rueck ? d.b : d.a, w = weit(f, ende);
    if (w > wert || w > (unten ? TUNNELWERTE.reichweite : d.art === 'brett' ? DURCHGANG.loch.reichweite : DURCHGANG.reichweite) + EPS || Math.abs(f.y - ende.y) > DURCHGANG.hoehe) continue;
    wert = w;
    bester = { nr: d.nr, rueck };
  }
  return bester;
}

/** Steht die Figur neben dem geparkten Flitzer oder darauf? */
export const vorFlitzer = (f: Stehend, fl: Pick<FlitzerSicht, 'x' | 'y' | 'z' | 'lage'> | null): boolean =>
  fl?.lage === 'steht' && f.amBoden && !f.fahrt && weit(f, fl) <= FLITZER.reichweite + EPS && Math.abs(f.y - fl.y) <= FLITZER.hoch && freieSicht(f, fl);

/** Was man von einem Durchgang wissen muss, um dort etwas zu tun. */
type Vorne = Pick<DurchgangSicht, 'nr' | 'zustand' | 'riegel' | 'auf' | 'drin'>;
/** Was ringsum ist, aus Welt oder Sicht. */
export interface TunLage {
  figur: Stehend;
  kaesten: readonly { nr: number; zustand: KastenZustand }[];
  durchgaenge: readonly Vorne[];
  schluessel: Schluessel;
  werkzeuge: readonly { art: WerkzeugArt; da: boolean }[];
  /** Wo gerade ein Streich geht (streicheAus). */
  streiche: readonly { nr: number; bereit: boolean }[];
  flitzer: Pick<FlitzerSicht, 'x' | 'y' | 'z' | 'lage'> | null;
}
export const alleSchluessel = ({ da, noetig }: Schluessel): boolean => da >= noetig;
/** Womit dieser Ausgang aufgeht; null bei einem Bodenbrett und im Schuhkarton. */
export const werkzeugFuer = (nr: number): WerkzeugArt | null => { const { art } = DURCHGAENGE[nr]!; return art in WERKZEUG_FUER ? WERKZEUG_FUER[art as AusgangArt] : null; };
/** Zu welchem Ausgang ein Werkzeug gehört. */
export const ausgangZu = (art: WerkzeugArt): number => DURCHGAENGE.find((d) => werkzeugFuer(d.nr) === art)!.nr;
export const hatWerkzeug = (werkzeuge: TunLage['werkzeuge'], nr: number): boolean => { const art = werkzeugFuer(nr); return art === null || werkzeuge.some((w) => w.art === art && w.da); };
/** Aus dem Schuhkarton führt ein Weg nur hinaus, und gedrückt wird dort allein an der Leiter: In Loch, Rolle und Seil läuft man hinein (laeuftHinein). */
export const gehtHindurch = ({ nr, rueck }: VorDurchgang, zustand: DurchgangSicht['zustand']): boolean => zustand === 'offen' && (!DURCHGAENGE[nr]!.karton || (!rueck && DURCHGAENGE[nr]!.art === 'leiter'));
/**
 * In welchen offenen Weg aus dem Schuhkarton läuft die Figur gerade hinein? In die Rolle fällt sie, in der Pappe zählt, ob sie bis an die Wand heran ist. Auch mitten
 * im Sprung: Wer dort weiter auf „Springen“ tippt, steht nie.
 */
export function laeuftHinein(f: Punkt3, durchgaenge: readonly Pick<DurchgangSicht, 'nr' | 'zustand'>[]): number | null {
  return KARTONWEGE.find(({ nr, art, a, b }) => {
    if (durchgaenge[nr]?.zustand !== 'offen' || f.y < a.y - 0.05 || f.y > a.y + DURCHGANG.hoehe) return false;
    if (art === 'bodenloch') return weit(f, a) <= KARTONWERTE.hinein;
    const l = weit(a, b), x = (b.x - a.x) / l, z = (b.z - a.z) / l, dx = f.x - a.x, dz = f.z - a.z;
    return dx * x + dz * z >= -KARTONWERTE.davor && Math.abs(dx * z - dz * x) <= KARTONWERTE.hinein;
  })?.nr ?? null;
}
/** Das Werkzeug für diesen Ausgang steckt schon oder ist wenigstens in der Tasche. */
export const istVersorgt = ({ nr, drin }: Pick<DurchgangSicht, 'nr' | 'drin'>, werkzeuge: TunLage['werkzeuge']): boolean => drin || hatWerkzeug(werkzeuge, nr);
/**
 * Ein Ausgang braucht zweierlei: Seine Schlösser gehen mit allen Schlüsseln auf, und sein Werkzeug muss angesetzt sein. Was zuerst kommt, ist gleich; auch
 * wer noch Schlüssel sucht, kann das Werkzeug schon anbringen.
 */
export const kannKnacken = ({ zustand, auf, riegel }: Vorne, { schluessel }: Pick<TunLage, 'schluessel'>): boolean => zustand === 'verriegelt' && auf < riegel && alleSchluessel(schluessel);
export const kannAnsetzen = ({ nr, zustand, drin }: Vorne, { werkzeuge }: Pick<TunLage, 'werkzeuge'>): boolean => zustand === 'verriegelt' && !drin && hatWerkzeug(werkzeuge, nr);
export type TunWirkung =
  | { art: 'kasten'; nr: number }
  | { art: 'ansetzen'; nr: number }
  | { art: 'knacken'; nr: number }
  | { art: 'hindurch'; nr: number; rueck: boolean }
  | { art: 'streich'; nr: number }
  | { art: 'einsteigen' }
  | { art: 'aussteigen' };

/** null = der Druck bewirkt nichts. */
export function wirkungVonTun(lage: TunLage): TunWirkung | null {
  const { figur, flitzer } = lage;
  if (figur.fahrt) return figur.amBoden ? { art: 'aussteigen' } : null;
  return wirkungAmOrt(lage) ?? (vorFlitzer(figur, flitzer) ? { art: 'einsteigen' } : null);
}
/** Alles, was seinen festen Platz hat, geht dem Flitzer vor: Der lässt sich wegfahren. */
function wirkungAmOrt({ figur, kaesten, durchgaenge, schluessel, werkzeuge, streiche }: TunLage): TunWirkung | null {
  const kasten = vorKasten(figur);
  if (kasten !== null && kaesten[kasten]?.zustand === 'zu') return { art: 'kasten', nr: kasten };
  const vor = vorDurchgang(figur), zustand = vor && durchgaenge[vor.nr]?.zustand;
  if (!vor || !zustand || zustand === 'zu' || zustand === 'unbekannt') {
    const streich = vorStreich(figur);
    return streich !== null && streiche[streich]?.bereit ? { art: 'streich', nr: streich } : null;
  }
  if (gehtHindurch(vor, zustand)) return { art: 'hindurch', ...vor };
  // Das Werkzeug zuerst: Es ist mit einem Druck getan.
  const d = durchgaenge[vor.nr]!;
  return kannAnsetzen(d, { werkzeuge }) ? { art: 'ansetzen', nr: vor.nr } : kannKnacken(d, { schluessel }) ? { art: 'knacken', nr: vor.nr } : null;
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
