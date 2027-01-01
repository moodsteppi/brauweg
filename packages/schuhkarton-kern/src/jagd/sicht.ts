/**
 * Die EINZIGE Stelle, an der entschieden wird, was ein Gerät erfährt.
 *
 * Gebaut als Liste des Erlaubten: Jedes Feld wird einzeln hinübergeschrieben. Ein neues Feld in der Welt bleibt deshalb
 * verborgen, bis es hier jemand ausdrücklich freigibt. Nie die Welt oder ein Stück davon mit `...` übernehmen.
 *
 * Was das Alien nicht erfährt:
 *  - wer außerhalb des Lichtkreises um seine Hand, hinter einer Mauer oder dicht hinter einem hohen Möbel ist (deckung.ts), wer sich in oder unter einem Ding versteckt, im Mauseloch
 *    steckt oder unter dem Boden läuft: Die Figur fehlt ganz, statt markiert zu sein. Immer sieht es nur Gefangene. Im Garten ist es hell: Dort sieht es
 *    jeden, der gerade offen läuft, aber keinen in hohem Gras, Busch oder Heckengang (gruen.ts), in einem Strauch oder hinter einem Baum;
 *  - wo jemand ausbricht, außer im ersten Augenblick: Ab der Hauswand steht er GARTENWERTE.meldung Sekunden lang in `ausbrecher`, auch wenn ihn schon etwas deckt;
 *  - wo der Flitzer steht oder fährt, solange es ihn nicht sieht;
 *  - dass ein Ausgang offen ist, wenn es dafür keine Waffe gibt: Liegt eine bereit (waffen.ts), weiß es das;
 *  - dass jemand am Terrarium arbeitet oder es geöffnet hat (terrarium.ts), und wo seine Kreatur steckt, solange es sie nur hört: Es bekommt die Stelle jedes Geräuschs, sonst nichts;
 *  - was im Dunkeln geschieht, außer wen seine Schallwelle findet (horchen.ts) und aus welcher groben Richtung ein Krachmacher zu hören war (krach.ts), welche Spuren dort liegen und wie weit ein Ausgang geknackt ist;
 *  - solange es weg ist (istWeg), nichts aus dem Haus außer, wer ausbricht und wer entkommt, dass jemand im Papierflugzeug abhebt und dass sein Raumschiff ins Garagentor kracht;
 *  - ob in der Garage das Seil hängt, das Papierflugzeug fehlt oder ein Brett knarrt, solange es nicht hinschaut.
 * Was die Menschen nicht erfahren: welcher Ausgang diese Runde aufgeht und wo ein Werkzeug liegt, ehe einer von ihnen dort war (erkunden.ts), wie lange seine Pausen dauern, wie lange es noch wegbleibt und wie sein Minispiel steht.
 */
import { DURCHGAENGE, KAESTEN, KREATURPLATZ, STARTLOCH, STATIONEN, STREICHE, TERRARIUMPLATZ, drinnen, freieSicht, imKarton, istVerdeckt, raumBei, untenDrin } from './arena.js';
import { lauffigurVon } from './bewegung.js';
import { gedeckt } from './deckung.js';
import { GIESSKANNE, imBlattwerk } from './fensterplatz.js';
import { BRETTER, DECKENRING, FLUGZEUGPLATZ } from './fliegerplatz.js';
import { terrariumBereit } from './terrarium.js';
import { alsAlien, nurKreatur } from './welt.js';
import type {
  Dammstand, FischStand, Stelle,
  Alien, AlienGeste, AlienSicht, AusbrecherSicht, DingStand, DurchgangSicht, Ereignis, EreignisInhalt, EreignisSicht, Fliegerstand, FlitzerSicht, KastenSicht, Knackaufgabe, KnackSicht, KreaturSicht, Mensch, MenschSicht, MenschStand, PflanzeSicht, PflichtSicht,
  Punkt, Punkt3, Rolle, Sicht, Sitz, Spielaufgabe, SpielSicht, Spur, StreichSicht, Teilsicht, WaffeStand, TerrariumSicht, Wellenform, Welt, WerkzeugSicht,
} from './typen.js';
import { fliegeOrt } from './spiele/fliege.js';
import { gerundet } from './knack/leitung.js';
import { DAMMWEG } from './damm.js';
import { hastJetzt } from './spiele/suppe.js';
import { ALIEN, GARTENWERTE, SPIEL, STOERT, TERRARIUMWERTE, WURF, lichtWeite } from './werte.js';

/** alle · nur das Alien · nur die Menschen · alle, das Alien aber nur, wenn es die Stelle in diesem Augenblick sah. */
type Empfaenger = 'alle' | 'alien' | 'menschen' | 'werSieht';
export const EREIGNIS_FUER: Record<EreignisInhalt['art'], Empfaenger> = {
  wasserhaut: 'werSieht', fisch: 'werSieht', stromschlag: 'werSieht', druckwelle: 'alle',
  sprung: 'werSieht', landung: 'werSieht', schlupf: 'werSieht', durchgang: 'werSieht', angesetzt: 'werSieht', ausgangOffen: 'werSieht', zugeklebt: 'werSieht', entdeckt: 'menschen', werkzeugGesehen: 'menschen', werkzeug: 'werSieht', horchen: 'alle', echo: 'alle', aufgestemmt: 'alle', ausbruch: 'alle', scheppern: 'alien', krach: 'werSieht', raschelt: 'menschen', laerm: 'alien',
  waffeDa: 'alien', waffeHoch: 'alle', waffeHin: 'alle', zumachen: 'alle', ausgangZu: 'alle',
  griffAnlauf: 'alle', fehlgriff: 'alle', gegriffen: 'alle', entwischt: 'alle', imKarton: 'alle', behalten: 'alle',
  knackZug: 'werSieht', riegel: 'werSieht', schluessel: 'werSieht', bekleckst: 'werSieht', dingHoch: 'alle', dingHin: 'alle', dingWeg: 'alle', entkommen: 'alle', endspurt: 'alle', verlaengerung: 'alle', ende: 'alle',
  haken: 'werSieht', seilkrach: 'alle', abflug: 'alle', absturz: 'werSieht', gelandet: 'werSieht', fehlstart: 'alle', loch: 'alle', geplatzt: 'werSieht', knarrt: 'werSieht', kippt: 'werSieht',
  einsteigen: 'werSieht', aussteigen: 'werSieht', rumms: 'werSieht', flitzerHoch: 'alle', flitzerWurf: 'alle', flitzerKracht: 'alle', flitzerHeim: 'werSieht',
  schlagAnlauf: 'alle', schlag: 'alle', geworfen: 'alle', geschleudert: 'alle', streich: 'werSieht', dach: 'werSieht', stadt: 'menschen', platsch: 'werSieht', blatt: 'werSieht', netz: 'werSieht', gegossen: 'werSieht', blaetter: 'alle', post: 'werSieht', postfund: 'menschen', panne: 'alle', behoben: 'alle', alienGeht: 'alle', alienKommt: 'alle', alienDa: 'alle', spielZug: 'alien', spielFertig: 'alien',
  // Dass jemand sie befreit hat, erfährt das Alien nie. Es hört sie nur, von da an.
  terrariumLaerm: 'werSieht', befreit: 'menschen', kreaturLos: 'alle', kreaturLaut: 'alle', kreaturGefangen: 'alle', kreaturDaheim: 'alle',
  klebt: 'alle', pelltAb: 'werSieht',
  // Dass er kippt, sieht nur, wer hinschaut. Den Knall hört jeder.
  eimerKippt: 'werSieht', eimerKnallt: 'alle', eimerWinde: 'werSieht', ritt: 'werSieht',
};
/** Nur das erreicht das Alien, solange es weg ist. Ein neues Ereignis bleibt bis zu seiner Rückkehr ungesagt und verfällt. */
const AUCH_WEG: ReadonlySet<EreignisInhalt['art']> = new Set<EreignisInhalt['art']>([
  'panne', 'behoben', 'zumachen', 'ausgangZu', 'alienGeht', 'alienKommt', 'alienDa', 'spielZug', 'spielFertig', 'fehlstart', 'loch', 'abflug', 'ausbruch', 'entkommen', 'endspurt', 'verlaengerung', 'ende', 'kreaturLos', 'kreaturGefangen',
]);

/** Ein Ereignis und, je Alien, ob es die Stelle in diesem Augenblick nicht sah. */
export interface Gemerkt { ereignis: Ereignis; verborgen: readonly boolean[] }

/** Tausendstel reichen dem Auge und halten die Nachricht kurz. */
const r3 = (v: number): number => Math.round(v * 1000) / 1000 || 0;
const p3 = (p: Punkt3): Punkt3 => ({ x: r3(p.x), y: r3(p.y), z: r3(p.z) });

/** Das Alien repariert gerade etwas: Es sieht nichts vom Haus, und seine Hand tut nichts. */
export const istWeg = ({ alien }: Pick<Welt, 'alien'>): boolean => alien.pflicht !== null;
/** Liegt die Stelle im Licht um die Hand, ohne Mauer oder hohes Möbel dazwischen? Im Garten ist es überall hell, dort deckt nur ein Baum oder etwas Grünes. */
export const siehtStelle = ({ alien, alien: { hand }, pannen }: Pick<Welt, 'alien' | 'pannen'>, p: Punkt & { y?: number }): boolean =>
  alien.pflicht === null && (!drinnen(p) || (Math.hypot(p.x - hand.x, p.z - hand.z) <= lichtWeite(pannen) && freieSicht(hand, p))) && !gedeckt(hand, p);
/** In der Hand und im Schuhkarton sieht das Alien jeden, auch im Dunkeln. */
export const siehtMensch = (welt: Welt, f: Mensch): boolean =>
  !istWeg(welt) && (imKarton(f) || f.zustand === 'zappelt' || (!f.verdeckt && siehtStelle(welt, f)));

function menschSicht(welt: Welt, f: Mensch, alien: boolean): MenschSicht {
  const sicht: MenschSicht = {
    id: f.id, ...p3(f), winkel: r3(f.winkel), tempo: r3(f.tempo), vy: r3(f.vy), amBoden: f.amBoden, zustand: f.zustand,
    gang: f.gang?.nr ?? null, schlupf: f.schlupf && { ding: f.schlupf.ding, raus: f.schlupf.raus }, zappeln: r3(f.zappeln), blinkt: welt.zeit < f.unangreifbarBis,
  };
  // Gedeckt sagt nichts darüber, wo die Hand ist, was sie nicht ohnehin sähen: Menschen sehen sie immer.
  if (!alien) sicht.geheim = { verdeckt: f.verdeckt, gedeckt: !f.verdeckt && !imKarton(f) && welt.aliens.every((a) => gedeckt(a.hand, f)) };
  if (f.zustand === 'geworfen') sicht.liegt = r3(f.liegt);
  if (f.tanzt !== null) sicht.tanzt = r3(f.tanzt);
  if (f.blatt) sicht.blatt = { nr: f.blatt.nr, lage: f.blatt.lage, dauer: r3(f.blatt.dauer) };
  if (f.taucht) sicht.taucht = { fisch: f.taucht.fisch, zuckt: f.taucht.zuckt > 0 };
  if (f.netz) { const { platz, hin, lage, dauer, folge } = f.netz; sicht.netz = { platz, hin, lage, dauer, folge }; }
  if (f.ritt) { const { lage, nx, nz, ausgang, nach, rest, dauer } = f.ritt; sicht.ritt = { lage, nx: r3(nx), nz: r3(nz), ausgang, nach: nach && p3(nach), rest: r3(rest), dauer: r3(dauer) }; }
  if (f.klebt) sicht.klebt = { ...f.klebt, ...p3(f.klebt) };
  if (welt.zeit < f.buntBis) sicht.bunt = f.farbe;
  return sicht;
}

/** So lange nach dem Ausbruch darf das Alien wissen, wo. */
const ebenAusgebrochen = (seit: number, zeit: number): boolean => zeit - seit < GARTENWERTE.meldung - 1e-6;
const ausbrecherSicht = (welt: Welt): AusbrecherSicht[] =>
  welt.menschen.flatMap((f) => (f.ort === 'haus' && f.draussenSeit !== null && ebenAusgebrochen(f.draussenSeit, welt.zeit) ? [{ mensch: f.id, ...p3(f), seit: r3(f.draussenSeit) }] : []));

export const standVon = (f: Mensch): MenschStand => ({ id: f.id, lage: f.ort !== 'haus' ? f.ort : imKarton(f) ? 'karton' : 'haus', faenge: f.faenge });

/** Was das Modell zeigt. Das Dringendste zuerst. */
function gesteVon(welt: Welt): AlienGeste {
  const a = welt.alien;
  if (a.pflicht) return a.pflicht.stufe;
  if (a.traegt) return 'tragen';
  if (a.haelt || a.flitzer || a.waffe || a.kreatur) return 'heben';
  if (a.schlag || welt.zeit < a.schlagBis) return 'schlagen';
  if (a.anlauf) return 'greifen';
  if (a.wurf && welt.zeit < a.wurf.seit + WURF.geste) return 'werfen';
  if (welt.zeit < a.wehtBis) return 'wehen';
  if (welt.zeit < a.fehlgriffBis) return 'fehlgriff';
  return 'ruhig';
}
const traegt = (t: Alien['traegt']): Alien['traegt'] => t && { id: t.id, seit: r3(t.seit) };

/** Bei den fünf alten Spielen nur, was man zum Spielen sehen muss: kein späterer Becher, keine Flugbahn. Die anderen gehen ganz hinaus (OffeneAufgabe). */
function spielSicht(a: Spielaufgabe, zeit: number): SpielSicht {
  switch (a.art) {
    case 'kessel': {
      const b = a.becher[a.voll];
      return { art: 'kessel', becher: b ? { von: r3(b.von), bis: r3(b.bis), tempo: r3(b.tempo) } : null, voll: a.voll, anzahl: a.becher.length, haeltSeit: a.haeltSeit };
    }
    case 'fliege': {
      const ort = fliegeOrt(a, zeit);
      return { art: 'fliege', x: r3(ort.x), y: r3(ort.y), runde: a.treffer, anzahl: a.fluege.length, umkreis: SPIEL.fliege.umkreis };
    }
    case 'suppe': return { art: 'suppe', runden: r3(Math.min(SPIEL.suppe.runden, Math.abs(a.gedreht))), anzahl: SPIEL.suppe.runden, hast: r3(hastJetzt(a, zeit) / SPIEL.suppe.vorsprung) };
    case 'kabel': return {
      art: 'kabel', kabel: a.kabel.map((k) => ({ farbe: k.farbe, form: k.form })), stecker: a.stecker.map((k) => ({ farbe: k.farbe, form: k.form })), verbunden: [...a.verbunden],
    };
    case 'socken': return { art: 'socken', socken: a.socken.map((s, i) => ({ farbe: s.farbe, muster: s.muster, weg: a.weg[i]! })) };
    case 'rohr': return { art: 'rohr', teile: a.teile.map((t) => ({ spalte: t.spalte, zeile: t.zeile, ein: t.ein, aus: t.aus, dreh: t.dreh })), voll: a.voll };
    case 'muell': return { art: 'muell', stuecke: a.stuecke.map((s) => ({ sorte: s.sorte, form: s.form })), getan: a.getan, glasLinks: a.glasLinks, tauschtBis: r3(a.tauschtBis) };
    case 'katze': return { art: 'katze', naepfe: a.naepfe.map((n) => ({ winkel: r3(n.winkel), weite: r3(n.weite) })), treffer: a.treffer };
    case 'teller': return { art: 'teller', ab: r3(a.ab), stand: r3(a.stand), ziel: r3(a.ziel), faellt: a.faellt.map(r3), schwung: a.schwung.map(r3), gestossen: a.gestossen };
    case 'buecher': return {
      art: 'buecher', plan: a.plan.map((b) => ({ x: r3(b.x), landet: r3(b.landet) })), dran: a.dran, gefangen: a.gefangen, korb: a.korb.map(([um, x]) => [r3(um), r3(x)]), steht: r3(a.steht),
    };
    case 'schalter': return { art: 'schalter', an: [...a.an] };
    case 'fernseher': return { art: 'fernseher', an: a.an };
    case 'motor': return { art: 'motor', ab: r3(a.ab), stecker: a.stecker.map((s) => ({ takt: r3(s.takt), start: r3(s.start) })), raus: [...a.raus] };
    case 'wanne': return { art: 'wanne', ab: r3(a.ab), plan: [...a.plan], dran: a.dran };
    case 'heizung': return { art: 'heizung', rohre: [...a.rohre] };
    case 'planet': return { art: 'planet', weit: r3(a.weit), stand: r3(a.stand), gut: r3(a.gut), winkel: a.winkel, frei: r3(a.frei), um: r3(a.um) };
    case 'lampe': return { art: 'lampe', sicherungen: a.sicherungen.map((s) => ({ lang: r3(s.lang), kurz: r3(s.kurz) })), drin: [...a.drin] };
    case 'magnet': return { art: 'magnet', ab: r3(a.ab), platten: a.platten.map((p) => ({ versatz: r3(p.versatz), takt: r3(p.takt), start: r3(p.start) })), treffer: a.treffer };
    case 'frost': return { art: 'frost', eis: a.eis.map((e) => e && r3(e)), strahl: a.strahl && { x: r3(a.strahl.x), y: r3(a.strahl.y), um: r3(a.strahl.um) } };
    case 'nagler': return { art: 'nagler', ab: r3(a.ab), start: r3(a.start), reihe: [...a.reihe], drin: a.drin };
    case 'schweiss': return { art: 'schweiss', bogen: a.bogen.map(r3), weit: r3(a.weit), um: a.um && r3(a.um) };
    case 'schaum': return { art: 'schaum', ab: r3(a.ab), loecher: a.loecher.map((l) => ({ x: r3(l.x), y: r3(l.y), auf: r3(l.auf), gross: l.gross })), voll: [...a.voll] };
    case 'netz': return { art: 'netz', wind: r3(a.wind), reihe: [...a.reihe], fest: a.fest };
    case 'pfropfen': return { art: 'pfropfen', ab: r3(a.ab), start: r3(a.start), drin: a.drin };
    case 'schwerkraft': return { art: 'schwerkraft', ab: r3(a.ab), start: r3(a.start), weg: [...a.weg], haelt: a.haelt && { nr: a.haelt.nr, um: r3(a.haelt.um) } };
    case 'harpune': return { art: 'harpune', ab: r3(a.ab), takte: a.takte.map(r3), stellen: a.stellen.map((s) => ({ x: r3(s.x), y: r3(s.y) })), fest: a.fest, landet: a.landet && r3(a.landet) };
    case 'harz': return { art: 'harz', ab: r3(a.ab), start: r3(a.start), reihe: [...a.reihe], drin: a.drin };
    case 'dornen': return { art: 'dornen', glut: a.glut.map((g) => ({ x: r3(g.x), y: r3(g.y), r: r3(g.r) })), ranken: a.ranken.map((p) => ({ x: r3(p.x), y: r3(p.y) })) };
    case 'algen': return { art: 'algen', ab: r3(a.ab), saeulen: a.saeulen.map((s) => ({ takt: r3(s.takt), start: r3(s.start) })), strom: r3(a.strom), zu: [...a.zu], landet: a.landet && r3(a.landet) };
    case 'faden': return { art: 'faden', ab: r3(a.ab), takt: r3(a.takt), start: r3(a.start), naht: a.naht, landet: a.landet && r3(a.landet) };
    case 'biber': return { art: 'biber', ab: r3(a.ab), reihen: a.reihen.map((r) => ({ takt: r3(r.takt), start: r3(r.start) })), fest: a.fest, landet: a.landet && r3(a.landet) };
    case 'kaugummi': return {
      art: 'kaugummi', loecher: a.loecher.map((l) => ({ x: r3(l.x), y: r3(l.y), r: r3(l.r) })), voll: [...a.voll], seit: a.seit && r3(a.seit), geplatzt: a.geplatzt,
      letzte: a.letzte && { x: r3(a.letzte.x), y: r3(a.letzte.y), r: r3(a.letzte.r), um: r3(a.letzte.um), wie: a.letzte.wie },
    };
  }
}

function pflichtSicht(welt: Welt, alien: boolean): PflichtSicht | null {
  const p = welt.alien.pflicht;
  if (!p) return null;
  const sicht: PflichtSicht = { stufe: p.stufe, spiel: p.spiel };
  if (alien) {
    sicht.eigen = {
      seit: r3(p.seit), nr: p.nr, sperre: r3(Math.max(0, p.gesperrtBis - welt.zeit)), fertig: p.fertigUm !== null,
      aufgabe: p.aufgabe && spielSicht(p.aufgabe, welt.zeit),
    };
  }
  return sicht;
}

const waffeIn = ({ waffe: w }: Alien): AlienSicht['waffe'] => w && { art: w.art, seit: r3(w.seit) };
function alienSicht(welt: Welt, alien: boolean): AlienSicht {
  const a = welt.alien, pflicht = pflichtSicht(welt, alien), eigen = { griffPause: r3(a.griffPause), schlagPause: r3(a.schlagPause), horchPause: r3(a.horchPause), ...(a.bekleckst && { bekleckst: { seit: r3(a.bekleckst.seit), farbe: a.bekleckst.farbe } }) };
  const pannen = welt.pannen.map((p) => ({ spiel: p.spiel, seit: r3(p.seit) }));
  if (alien && a.pflicht) return { nr: a.nr, hand: { ...STATIONEN[a.pflicht.spiel], y: ALIEN.schweben }, geste: gesteVon(welt), greift: false, anlauf: null, traegt: null, haelt: null, flitzer: null, waffe: waffeIn(a), kreatur: null, schlag: null, horcht: null, pannen, pflicht, eigen };
  const sicht: AlienSicht = {
    nr: a.nr, hand: p3(a.hand), geste: gesteVon(welt),
    // Wem der Griff gilt, erfährt nur das Alien: Der Schatten zeigt den anderen genug.
    anlauf: a.anlauf && { ...p3(a.anlauf), seit: r3(a.anlauf.seit), dauer: a.anlauf.dauer, ding: a.anlauf.ding, mensch: alien ? a.anlauf.mensch : null },
    greift: a.anlauf !== null || (a.griff !== null && a.griffPause === 0 && !a.traegt && !a.schlag),
    traegt: traegt(a.traegt), haelt: a.haelt && { nr: a.haelt.nr, seit: r3(a.haelt.seit) }, flitzer: a.flitzer && { seit: r3(a.flitzer.seit) }, waffe: waffeIn(a), kreatur: a.kreatur && { seit: r3(a.kreatur.seit) },
    schlag: a.schlag && { ...p3(a.schlag), seit: r3(a.schlag.seit), dauer: a.schlag.dauer }, horcht: a.horcht && { x: r3(a.horcht.x), z: r3(a.horcht.z), seit: r3(a.horcht.seit) }, pannen, pflicht,
  };
  if (alien) sicht.eigen = eigen;
  if (sicht.geste === 'werfen') sicht.wurf = { x: r3(a.wurf!.x), z: r3(a.wurf!.z) };
  return sicht;
}

/** Der Ausgang, den es gerade zumacht: Den hat es vor sich, auch wenn es sonst nichts vom Haus sieht. */
const davor = ({ alien, waffen }: Welt): number | undefined => (alien.pflicht && alien.waffe ? waffen.find((w) => w.art === alien.waffe!.art)?.durchgang : undefined);
/** Was vernagelt ist, weiß das Alien, die Menschen müssen erst nachsehen. Wie weit ein Ausgang geknackt ist, sieht das Alien nur, wenn es hinsieht; welcher Weg aus dem Schuhkarton führt, immer: Die anderen hat es ja selbst zugeklebt. */
const durchgaengeSicht = (welt: Welt, alien: boolean): DurchgangSicht[] => welt.durchgaenge.map((s) => {
  // Unter die Erde sieht es nicht: Dass jemand gräbt, zeigt sich erst, wenn draußen das Loch aufgeht.
  const { a, hinaus } = DURCHGAENGE[s.nr]!, verborgen = alien && hinaus && s.zustand !== 'zu' && s.nr !== davor(welt) && (istWeg(welt) || (!welt.waffen.some((w) => w.durchgang === s.nr) && (untenDrin(a.y) ? s.zustand !== 'offen' : !siehtStelle(welt, a))));
  // An einem zugelegten Loch oder den Brettern zur Garage weiß es, dass sie zu sind; wie weit jemand daran ist, zeigt sich auch dort nur, wenn es hinsieht.
  const ungesehen = alien && !hinaus && (istWeg(welt) || !siehtStelle(welt, a));
  if (!alien && !s.entdeckt) return { nr: s.nr, zustand: 'unbekannt', riegel: s.riegel, auf: 0, fortschritt: 0, farbe: null, drin: false };
  // Ob durch das Loch vom Anfang schon alle hinaus sind, erfährt es erst, wenn es zurück ist.
  if (alien && s.nr === STARTLOCH.nr && istWeg(welt)) return { nr: s.nr, zustand: welt.alien.pflicht!.startloch ? 'offen' : 'zu', riegel: s.riegel, auf: 0, fortschritt: 0, farbe: null, drin: false };
  // Was es selbst geflickt hat, weiß es auch von weitem, und das bleibt so, wenn er heimlich wieder aufgeht: Fehlte es dann, wäre er verraten.
  const geflickt = { ...(s.geflickt && { geflickt: s.geflickt }), ...(s.gesperrt && { gesperrt: s.gesperrt }) };
  return verborgen
    ? { nr: s.nr, zustand: 'verriegelt', riegel: s.riegel, auf: 0, fortschritt: 0, farbe: s.farbe, drin: false, ...geflickt }
    : { nr: s.nr, zustand: s.zustand, riegel: s.riegel, auf: ungesehen ? 0 : s.auf, fortschritt: ungesehen ? 0 : r3(s.fortschritt), farbe: s.farbe, drin: s.drin, ...geflickt };
});

/** Schon die Liste sagt etwas: Welches Werkzeug es gibt, verrät, welche Ausgänge gehen. Darum fehlt ganz, was noch niemand gesehen hat. */
const werkzeugSicht = (welt: Welt, alien: boolean): WerkzeugSicht[] =>
  welt.werkzeuge.filter((w) => w.da || (alien ? siehtStelle(welt, w) : w.gesehen)).map((w) => ({ art: w.art, farbe: w.farbe, x: r3(w.x), y: w.y, z: r3(w.z), da: w.da }));

const kaestenSicht = (welt: Welt, alien: boolean): KastenSicht[] => welt.kaesten.map((s) => {
  const verborgen = alien && s.zustand !== 'leer' && !siehtStelle(welt, KAESTEN[s.nr]!);
  return verborgen
    ? { nr: s.nr, zustand: 'zu', riegel: s.riegel, auf: 0, fortschritt: 0 }
    : { nr: s.nr, zustand: s.zustand, riegel: s.riegel, auf: s.auf, fortschritt: r3(s.fortschritt) };
});

/**
 * Das Alien weiß immer, wo seine Waffen liegen, und damit auch, welcher Ausgang offen ist. Ein Mensch sieht, was in seinem Zimmer liegt; wer nur noch zuschaut, was in
 * einem Zimmer liegt, in dem jemand ist. Aus der Hand hebt sie sich über alles, die sehen alle.
 */
function waffenSicht(welt: Welt, alien: boolean, ich: Mensch | undefined): WaffeStand[] {
  if (alien && istWeg(welt)) return [];
  const augen = (ich ? [ich] : welt.menschen.filter((f) => f.ort === 'haus')).filter((f) => !imKarton(f) && !untenDrin(f.y)).map((f) => raumBei(f.x, f.z));
  return welt.waffen.filter((w) => alien || w.lage === 'hand' || augen.includes(raumBei(w.x, w.z))).map((w) => ({ art: w.art, durchgang: w.durchgang, x: r3(w.x), z: r3(w.z), lage: w.lage, seit: r3(w.seit) }));
}

/** Wo alles steht, sieht jeder. Wer darunter sitzt, steht nirgends. */
const dingSicht = (d: DingStand): DingStand => ({ nr: d.nr, x: r3(d.x), z: r3(d.z), lage: d.lage, von: { x: r3(d.von.x), z: r3(d.von.z) }, seit: r3(d.seit) });
/** Vom Loch im Rolltor, vom Kaugummi darin und vom Fehlstart wissen alle, auch wer später dazukommt. Ob das Seil hängt, ein Flugzeug fehlt oder oben ein Brett knarrt, sieht das Alien nur, wo es hinschaut. */
function fliegerSicht(welt: Welt, alien: boolean): Fliegerstand {
  const { seil, flugzeug, fehlstarts, start, loch, gummi, bretter } = welt.flieger, sieht = (p: Punkt): boolean => !alien || siehtStelle(welt, p);
  return {
    seil: sieht(DECKENRING) ? seil : null, flugzeug: sieht(FLUGZEUGPLATZ) ? flugzeug : 0, fehlstarts, start, loch, gummi,
    bretter: bretter.map(({ knarrt, kippt }, i) => (sieht(BRETTER[i]!) ? { knarrt, kippt } : { knarrt: null, kippt: null })),
  };
}
/** Wie hoch der Fluss steht, sieht jeder. Dass gerade jemand kurbelt, sieht das Alien nur, wenn es hinschaut; sonst steht dort für es alles still wie beim Anpfiff. */
function dammSicht(welt: Welt, alien: boolean): Dammstand {
  const { lage, seit, weit, quietschUm } = welt.damm;
  if (alien && lage !== 'offen' && (istWeg(welt) || !siehtStelle(welt, DAMMWEG.a))) return { lage: 'zu', seit: 0, weit: 0, quietschUm: null };
  return { lage, seit: r3(seit), weit: r3(weit), quietschUm };
}
/** Es steht nicht fest an seinem Platz wie ein Ding: Wo es im Dunkeln steht und wer damit fährt, muss das Alien selbst sehen. In einer Hand sieht es jeder. */
function flitzerSicht(welt: Welt, alien: boolean): FlitzerSicht | null {
  const fl = welt.flitzer, f = welt.menschen.find((m) => m.id === fl?.fahrer);
  if (!fl || (alien && (istWeg(welt) || !(fl.lage === 'hand' || (f ? siehtMensch(welt, f) : siehtStelle(welt, fl)))))) return null;
  return { ...p3(fl), winkel: r3(fl.winkel), tempo: r3(fl.tempo), lage: fl.lage, fahrer: fl.fahrer };
}
/** Sie ist schon draußen, aber noch hört sie niemand: Davon weiß das Alien nur, wenn es sie auf dem Tisch sitzen sieht. */
const nochLeise = (welt: Welt): boolean => welt.kreatur.lage === 'raus' || (welt.kreatur.lage === 'wartet' && (istWeg(welt) || !siehtStelle(welt, welt.kreatur)));
/** Wie weit jemand am Terrarium ist, sieht das Alien nur, wenn es hinschaut. Wie oft es noch geht und wann wieder, wissen nur die Menschen. */
function terrariumSicht(welt: Welt, alien: boolean): TerrariumSicht {
  const { riegel, auf, fortschritt, male, wieder, offen } = welt.terrarium, bereit = terrariumBereit(welt), besetzt = welt.menschen.some((f) => f.tutAn?.art === 'terrarium');
  // Von der Klappe erfährt es erst, wenn es auch die Kreatur hört.
  if (alien) return { riegel, offen: offen && !nochLeise(welt), ...(siehtStelle(welt, TERRARIUMPLATZ) ? { auf, fortschritt: r3(fortschritt), besetzt } : { auf: 0, fortschritt: 0, besetzt: false }), bereit: true, vorbei: false, wieder: null };
  return { riegel, auf, fortschritt: r3(fortschritt), offen, bereit, besetzt, vorbei: male >= TERRARIUMWERTE.jeRunde, wieder: welt.kreatur.lage === 'drin' && !bereit ? r3(wieder) : null };
}
/** Läuft sie draußen herum, muss das Alien sie selbst sehen. Klettert sie im Dunkeln erst hinaus, glaubt es sie noch in ihrem Terrarium. */
function kreaturSicht(welt: Welt, alien: boolean): KreaturSicht | null {
  const c = welt.kreatur, da = { ...p3(c), lage: c.lage, seit: r3(c.seit), winkel: r3(c.winkel), tempo: r3(c.tempo), von: p3(c.von), dauer: r3(c.dauer), flitzt: c.flitzt, reiter: c.reiter, flattert: c.flattert };
  if (!alien || c.lage === 'drin' || (!istWeg(welt) && (c.lage === 'hand' || c.lage === 'heim' || siehtStelle(welt, c)))) return da;
  return nochLeise(welt) ? { ...da, ...KREATURPLATZ, lage: 'drin', winkel: 0, von: { ...KREATURPLATZ }, dauer: 0 } : null;
}
/** Wo ein Fisch auf seiner Runde ist, rechnet jeder selbst. Dass ihn jemand reitet, erfährt das Alien nur, wenn es den sieht; sonst fehlt der Fisch nirgends, er ist bei dem im Trüben. */
const fischeSicht = (welt: Welt, alien: boolean): FischStand[] => welt.fische.map(({ nr, reiter, los }) => {
  const f = reiter === null ? undefined : welt.menschen.find((m) => m.id === reiter);
  return { nr, reiter: f && (!alien || siehtMensch(welt, f)) ? reiter : null, los: los && { ...p3(los), seit: r3(los.seit), dauer: r3(los.dauer) } };
});
/**
 * Die Ausnahme von der Regel oben: Ein Abdruck geht als dasselbe Objekt hinaus. Er ist schon gerundet, trägt nichts Geheimes und ändert
 * sich nie; bei ein paar Hundert Stück je Sitz und Takt wäre jedes Abschreiben teuer, und der Vergleich in sichtpost.ts ist so umsonst.
 */
function spurenSicht(welt: Welt, alien: boolean): (Spur | null)[] {
  if (!alien) return [...welt.spuren];
  // Im Rauch ist auf dem Boden nichts zu erkennen, und das Wasser spült alles weg.
  if (istWeg(welt) || welt.pannen.some((p) => STOERT[p.spiel] === 'spurlos')) return welt.spuren.map(() => null);
  return welt.spuren.map((s) => (s && siehtStelle(welt, s) ? s : null));
}

/** Wer gerade erst ansetzt, den verrät nur das Licht des Alien. Danach ist die Maschine für jeden zu sehen, aber wer es war, noch immer nicht. */
const streicheSicht = (welt: Welt, alien: boolean): StreichSicht[] => welt.streiche.flatMap((s): StreichSicht[] => {
  const da = { nr: s.nr, stufe: s.stufe, seit: r3(s.seit), mensch: s.mensch };
  if (!alien || (s.stufe !== 'vorbei' && siehtStelle(welt, STREICHE[s.nr]!))) return [da];
  return s.stufe === 'setztAn' ? [] : [{ ...da, mensch: null }];
});

/** Wie bei einem Kästchen: Dass jemand gießt, sieht das Alien nur, wenn es hinsieht. */
function pflanzeSicht(welt: Welt, alien: boolean): PflanzeSicht {
  const { nr, riegel, auf, fortschritt, knackt, stufe, seit, schwanktSeit } = welt.pflanze;
  return { nr, riegel, auf, fortschritt: r3(fortschritt), stufe, seit: r3(seit), schwanktSeit: r3(schwanktSeit), giesst: welt.menschen.some((f) => knackt.includes(f.id) && f.knack?.aufgabe.art === 'giessen' && f.knack.aufgabe.giesst) && (!alien || siehtStelle(welt, { ...GIESSKANNE, y: GIESSKANNE.unten })) };
}

const r5 = (v: number): number => Math.round(v * 1e5) / 1e5 || 0;
const s3 = ([x, y]: Stelle): Stelle => [r3(x), r3(y)], form = ({ wellen, hoehe }: Wellenform): Wellenform => ({ wellen: r3(wellen), hoehe: r3(hoehe) });
const s6 = ([x, y]: Stelle): Stelle => [Math.round(x * 1e6) / 1e6 || 0, Math.round(y * 1e6) / 1e6 || 0], laeuft = ({ ab, schritt, patzerUm }: { ab: number | null; schritt: number; patzerUm: number }): { ab: number | null; schritt: number; patzerUm: number } => ({ ab: ab === null ? null : r3(ab), schritt, patzerUm: r3(patzerUm) });
const seit = ({ drinSeit, offen }: { drinSeit: number | null; offen: boolean }): { drinSeit: number | null; offen: boolean } => ({ drinSeit: drinSeit === null ? null : r3(drinSeit), offen });
/** Die Aufgabe geht ganz ans Gerät, es rechnet damit voraus. Sie zu verbergen brächte nur dem etwas, der sein eigenes Spiel verdirbt. */
function knackaufgabe(a: Knackaufgabe): Knackaufgabe {
  switch (a.art) {
    case 'schloss': return { art: 'schloss', seit: r3(a.seit), tempo: r3(a.tempo), felder: a.felder.map(r3), treffer: a.treffer };
    case 'wischen': return { art: 'wischen', staub: [...a.staub], letzte: a.letzte && s3(a.letzte) };
    case 'latten': return { art: 'latten', bretter: a.bretter.map((l) => ({ x: r3(l.x), y: r3(l.y), winkel: r3(l.winkel), lang: r3(l.lang) })), weg: [...a.weg] };
    case 'draht': return { art: 'draht', bahn: a.bahn.map(s3), spitze: s3(a.spitze), weit: r3(a.weit), bogen: a.bogen };
    case 'tresor': return { art: 'tresor', ort: r3(a.ort), stand: r3(a.stand), ...seit(a) };
    case 'merken': return { art: 'merken', ziele: [...a.ziele], gefunden: [...a.gefunden], zeigtBis: r3(a.zeigtBis) };
    case 'wippe': return {
      art: 'wippe', seit: r3(a.seit), schritt: a.schritt, lage: r3(a.lage), schwung: r3(a.schwung), druck: a.druck, gehalten: r3(a.gehalten), hin: a.hin,
      stoesse: a.stoesse.map((s) => ({ schritt: s.schritt, kraft: s.kraft })),
    };
    case 'trennen': return { art: 'trennen', punkte: a.punkte.map((p) => ({ x: r3(p.x), y: r3(p.y), stern: p.stern })), gewichte: [r3(a.gewichte[0]), r3(a.gewichte[1]), r3(a.gewichte[2])], ...seit(a) };
    case 'knoten': return { art: 'knoten', knoepfe: a.knoepfe.map(s3), ...seit(a) };
    case 'schnitt': return { art: 'schnitt', linie: a.linie.map(s3), spitze: s3(a.spitze), weit: r3(a.weit), hast: r3(a.hast), hastUm: r3(a.hastUm) };
    // Ort und Schwung auf Millionstel: Das Gerät rechnet damit weiter, und bei mehr Rundung läuft es dem Server davon.
    case 'haken': return { art: 'haken', bahn: a.bahn.map(s3), ort: s6(a.ort), schwung: s6(a.schwung), ziel: s3(a.ziel), weit: r3(a.weit), ...laeuft(a) };
    case 'gloeckchen': return { art: 'gloeckchen', ort: s6(a.ort), schwung: s6(a.schwung), neigung: s6(a.neigung), gehalten: r3(a.gehalten), stoesse: a.stoesse.map((s) => ({ schritt: s.schritt, stoss: s3(s.stoss) })), ...laeuft(a) };
    case 'welle': return { art: 'welle', ziel: form(a.ziel), hier: form(a.hier), ...seit(a) };
    case 'kippkasten': case 'echo': case 'halbieren': case 'schatten': case 'kaefer': return gerundet(a, r3);
    case 'kurbeln': return { ...a };
    case 'marken': return { ...a, ab: r3(a.ab), winkel: r3(a.winkel) };
    // Der Pegel genauer als der Rest: Das Gerät rechnet Schritt für Schritt weiter, und knapp am Rand entscheidet das letzte Stück.
    case 'giessen': return { art: 'giessen', seit: r3(a.seit), schritt: a.schritt, pegel: r5(a.pegel), strahl: r5(a.strahl), giesst: a.giesst, gehalten: r3(a.gehalten), durst: [...a.durst] };
  }
}
const knackSicht = (f: Mensch): KnackSicht | null =>
  f.knack && f.tutAn && { ziel: { ...f.tutAn }, aufgabe: knackaufgabe(f.knack.aufgabe), nr: f.knack.nr, gesperrtBis: r3(f.knack.gesperrtBis) };


/** Entscheidet beim Melden, ob das Alien (welt.alien) die Stelle gerade nicht sehen kann. */
export function istVerborgen(welt: Welt, e: EreignisInhalt): boolean {
  if (istWeg(welt)) return !AUCH_WEG.has(e.art);
  if (EREIGNIS_FUER[e.art] === 'menschen') return true;
  // Einen Deckel, der auffliegt, und ein Seil, das quietscht, hört es im ganzen Haus. Hört es nur seine Kreatur, muss es auch dafür hinsehen.
  const gesehen = EREIGNIS_FUER[e.art] === 'werSieht' || ((e.art === 'aufgestemmt' || e.art === 'seilkrach') && nurKreatur(welt));
  return gesehen && 'y' in e && (!siehtStelle(welt, e) || istVerdeckt(e.x, e.y, e.z, welt.dinge) || imBlattwerk(e, welt.pflanze, welt.zeit));
}
/** `weg`: Auch was kurz vor dem Weggehen geschah, kommt dann nicht mehr an, sonst stünde im ersten leeren Bild noch ein Ort. */
const darfEreignis = ({ ereignis: { art, alien, um }, verborgen }: Gemerkt, rolle: Rolle, weg: boolean, ich: number, zeit: number): boolean => {
  if (rolle === 'mensch') return EREIGNIS_FUER[art] !== 'alien';
  // Was nur ein Alien angeht, geht auch nur an dieses: sein Zug, sein Krach.
  if (EREIGNIS_FUER[art] === 'alien' && alien !== undefined && alien !== ich) return false;
  // Wer erst später dazukommt, soll nicht nachlesen können, wo jemand war.
  if (art === 'ausbruch' && !ebenAusgebrochen(um, zeit)) return false;
  return !verborgen[ich] && (!weg || AUCH_WEG.has(art));
};
/** Vom anderen Alien, während es selbst repariert: nur, wo es ist. Was es dort tut, stünde sonst im Bild, obwohl es dem Haus den Rücken kehrt. */
const nurOrt = (a: AlienSicht): AlienSicht => ({ ...a, geste: a.pflicht?.stufe ?? 'ruhig', anlauf: null, greift: false, traegt: null, haelt: null, flitzer: null, waffe: null, kreatur: null, schlag: null, horcht: null });
/** Wo etwas war, sieht und hört auf den Millimeter niemand: Die vollen Nachkommastellen wären die halbe Nachricht. */
function ereignisSicht(e: Ereignis): EreignisSicht {
  const { nr: _nr, ...rest } = e, aus = { ...rest, um: r3(e.um) } as Record<string, unknown>;
  for (const a of ['x', 'y', 'z']) if (typeof aus[a] === 'number') aus[a] = r3(aus[a]);
  return aus as unknown as EreignisSicht;
}

export interface Sichtangaben {
  welt: Welt;
  sitze: readonly Sitz[];
  sitz: Sitz;
  ack: number;
  ereignisse: readonly Gemerkt[];
  zusaetze: readonly { name: string; sicht: Teilsicht | null }[];
}

/** Wie weit ein Alien die Zeit am Planeten schon zurückgedreht hat, 0 bis 1. */
const zurueckgedreht = ({ aliens }: Welt): number => aliens.reduce((w, { pflicht: p }) => (p?.aufgabe?.art === 'planet' ? r3(p.aufgabe.weit / SPIEL.planet.umdrehungen) : w), 0);

/** Gebaut wird aus der Sicht von `welt.alien`: beim Alien es selbst, bei den Menschen das erste. */
export function baueSicht({ welt, sitze, sitz, ack, ereignisse, zusaetze }: Sichtangaben): Sicht {
  const alien = sitz.rolle === 'alien', weg = alien && istWeg(welt);
  const eigene = welt.menschen.find((f) => f.id === sitz.mensch && f.ort === 'haus');
  const zusatz: Sicht['zusatz'] = {};
  for (const { name, sicht } of zusaetze) {
    if (!sicht || weg) continue;
    const nurHier = alien ? sicht.nurAlien : sicht.nurMenschen;
    if (sicht.alle || nurHier) zusatz[name] = { ...sicht.alle, ...nurHier };
  }
  return {
    takt: welt.takt,
    zeit: welt.zeit,
    uhr: { phase: welt.uhr.phase, rest: r3(welt.uhr.rest), dauer: welt.uhr.dauer, verlaengerung: welt.uhr.verlaengerung },
    ich: { sitz: sitz.nr, rolle: sitz.rolle, mensch: sitz.mensch, ack, figur: eigene ? lauffigurVon(eigene) : null, knack: eigene ? knackSicht(eigene) : null },
    sitze: sitze.map((s) => ({ nr: s.nr, rolle: s.rolle, mensch: s.mensch, skin: s.skin, name: s.name, bot: s.bot })),
    menschen: welt.menschen.filter((f) => f.ort === 'haus' && (!alien || siehtMensch(welt, f))).map((f) => menschSicht(welt, f, alien)),
    ausbrecher: alien ? ausbrecherSicht(welt) : [],
    // Wer entkommt, meldet sich auch beim Alien, das gerade weg ist. Alles andere steht dort wie beim Weggehen.
    stand: welt.menschen.map((f) => (weg && f.ort !== 'frei' && welt.alien.pflicht!.stand.find((s) => s.id === f.id)) || standVon(f)).map((s) => ({ ...s })),
    durchgaenge: durchgaengeSicht(welt, alien),
    kaesten: kaestenSicht(welt, alien),
    schluessel: { da: welt.schluessel.da, noetig: welt.schluessel.noetig },
    werkzeuge: werkzeugSicht(welt, alien),
    dinge: welt.dinge.map(dingSicht),
    waffen: waffenSicht(welt, alien, eigene),
    flitzer: flitzerSicht(welt, alien),
    streiche: streicheSicht(welt, alien),
    dach: { auf: welt.dach.auf, seit: r3(welt.dach.seit) },
    wanne: { ueber: r3(welt.wanne.ueber), auf: welt.wanne.auf },
    planet: { zurueck: zurueckgedreht(welt) },
    eimer: { lage: welt.eimer.lage, seit: welt.eimer.seit, mal: welt.eimer.mal },
    pflanze: pflanzeSicht(welt, alien),
    post: { lieferung: welt.post.lieferung, seit: r3(welt.post.seit), faellt: welt.post.faellt },
    flieger: fliegerSicht(welt, alien),
    damm: dammSicht(welt, alien),
    terrarium: terrariumSicht(welt, alien),
    kreatur: kreaturSicht(welt, alien),
    fische: fischeSicht(welt, alien),
    nurKreatur: nurKreatur(welt),
    krater: welt.krater.map((e) => ({ ...p3(e), um: r3(e.um) })),
    dellen: welt.dellen.map((e) => ({ ...e, ...p3(e), um: r3(e.um) })),
    spuren: spurenSicht(welt, alien),
    alien: alienSicht(welt, alien),
    weitere: welt.aliens.filter((a) => a !== welt.alien).map((a) => { const s = alsAlien(welt, a, () => alienSicht(welt, false)); return weg ? nurOrt(s) : s; }),
    ereignisse: ereignisse.filter((g) => darfEreignis(g, sitz.rolle, weg, welt.alien.nr, welt.zeit)).map((g) => ereignisSicht(g.ereignis)),
    ergebnis: welt.ergebnis ? { sieger: welt.ergebnis.sieger, grund: welt.ergebnis.grund } : null,
    zusatz,
  };
}
