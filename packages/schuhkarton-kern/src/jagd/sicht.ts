/**
 * Die EINZIGE Stelle, an der entschieden wird, was ein Gerät erfährt.
 *
 * Gebaut als Liste des Erlaubten: Jedes Feld wird einzeln hinübergeschrieben. Ein neues Feld in der Welt bleibt deshalb
 * verborgen, bis es hier jemand ausdrücklich freigibt. Nie die Welt oder ein Stück davon mit `...` übernehmen.
 *
 * Was das Alien nicht erfährt:
 *  - wer unter einer Plattform oder einem Pappdach steht: Die Figur fehlt ganz, statt markiert zu sein;
 *  - Teile, Baustellen und Bauwerke unter einer Plattform, und was dort geschieht;
 *  - Taschen, Knöpfe, wer gerade baut und was der Automat anbietet;
 *  - solange es geblendet ist, gar keine Figuren.
 * Was die Menschen nicht erfahren: welche Teile das Alien noch in der Tasche hat und wie lange seine Pausen dauern.
 * Was niemand erfährt: was in einem geschlossenen Päckchen steckt und wann die nächste Klappe dran ist.
 */
import { lauffigurVon } from './bewegung.js';
import type {
  Alien, AlienGeste, AlienSicht, BauOrt, Ereignis, EreignisInhalt, EreignisSicht, Flaeche, Mensch, MenschSicht, MenschStand, NachschubSicht,
  Punkt3, Rolle, Sicht, Sitz, Teilsicht, Welt, Zahlen,
} from './typen.js';
import { TEIL } from './werte.js';
import { beweglicheFlaechen, verdecktIn, zahlEntkommen } from './welt.js';

/** alle · nur Menschen · alle, das Alien aber nur, wenn die Stelle in diesem Augenblick von oben zu sehen war. */
type Empfaenger = 'alle' | 'menschen' | 'werFrei';
export const EREIGNIS_FUER: Record<EreignisInhalt['art'], Empfaenger> = {
  nachschubAngekuendigt: 'alle', nachschubDa: 'alle',
  teilGenommen: 'menschen', teilEingelegt: 'menschen',
  teilAbgelegt: 'werFrei', baustelle: 'werFrei', bauwerkFertig: 'werFrei', bauwerkBenutzt: 'werFrei', sprung: 'werFrei', landung: 'werFrei',
  bauwerkWackelt: 'alle', bauwerkAbgerissen: 'alle', griffAnlauf: 'alle', fehlgriff: 'alle', gegriffen: 'alle', entwischt: 'alle',
  imGlas: 'alle', befreit: 'alle', endgueltig: 'alle', geklopft: 'alle', schuettelnAngekuendigt: 'alle', geschuettelt: 'alle',
  geblendet: 'alle', entkommen: 'alle', endspurt: 'alle', ende: 'alle',
};

/** Ein Ereignis und ob das Alien die Stelle in diesem Augenblick nicht sah. */
export interface Gemerkt { ereignis: Ereignis; verborgen: boolean }

/** Tausendstel reichen dem Auge und halten die Nachricht kurz. */
const r3 = (v: number): number => Math.round(v * 1000) / 1000 || 0;
const p3 = (p: Punkt3): Punkt3 => ({ x: r3(p.x), y: r3(p.y), z: r3(p.z) });
/** Ungerundet wie alles, woran die eigene Figur stößt: Die Vorhersage soll auf denselben Zahlen rechnen wie der Server. */
const bauOrt = (o: BauOrt): BauOrt => ({ x: o.x, y: o.y, z: o.z, viertel: o.viertel, hoehe: o.hoehe });

export const istGeblendet = (welt: Welt): boolean => welt.zeit < welt.alien.geblendetBis;
/** In der Hand und im Glas sieht das Alien jeden, auch wenn der Weg gerade unter einer Plattform hindurchführt. */
const siehtMensch = (welt: Welt, f: Mensch): boolean => !istGeblendet(welt) && (!f.verdeckt || f.imGlas !== null || f.zustand === 'gehoben' || f.zustand === 'zappelt');

function menschSicht(welt: Welt, f: Mensch, alien: boolean): MenschSicht {
  const sicht: MenschSicht = {
    id: f.id, ...p3(f), winkel: r3(f.winkel), tempo: r3(f.tempo), vy: r3(f.vy), amBoden: f.amBoden, zustand: f.zustand,
    klettertAn: f.klettertAn, haende: f.haende, imGlas: f.imGlas, zappeln: r3(f.zappeln), fortschritt: r3(f.fortschritt),
    blinkt: welt.zeit < f.unangreifbarBis, zeichen: f.zeichen && f.zeichen.bis > welt.zeit ? f.zeichen.art : null,
  };
  if (!alien) sicht.geheim = { tasche: [...f.tasche], knoepfe: f.knoepfe, verdeckt: f.verdeckt };
  return sicht;
}

const standVon = (f: Mensch): MenschStand => ({ id: f.id, lage: f.ort === 'frei' ? 'frei' : f.endgueltig ? 'endgueltig' : f.imGlas !== null ? 'glas' : 'arena', faenge: f.faenge });

/** Was das Modell zeigt. Das Dringendste zuerst: Eine geblendete Hand klopft nicht mehr. */
function gesteVon(welt: Welt): AlienGeste {
  const a = welt.alien;
  if (istGeblendet(welt)) return 'geblendet';
  if (a.schuettelt) return 'schuetteln';
  if (a.klopft) return 'klopfen';
  if (a.traegt) return 'tragen';
  if (a.reisst) return 'abreissen';
  if (a.anlauf) return 'greifen';
  return welt.zeit < a.fehlgriffBis ? 'fehlgriff' : 'ruhig';
}
const traegt = (t: Alien['traegt']): Alien['traegt'] =>
  t && (t.art === 'mensch' ? { art: 'mensch', id: t.id, seit: r3(t.seit) } : { art: 'wagen', nr: t.nr, seit: r3(t.seit) });

function alienSicht(welt: Welt, alien: boolean): AlienSicht {
  const a = welt.alien;
  const sicht: AlienSicht = {
    hand: p3(a.hand), greift: a.greift, geste: gesteVon(welt),
    anlauf: a.anlauf && { ...p3(a.anlauf), seit: r3(a.anlauf.seit), dauer: a.anlauf.dauer },
    traegt: traegt(a.traegt),
    reisst: a.reisst && { bauwerk: a.reisst.bauwerk, seit: r3(a.reisst.seit) },
    klopft: a.klopft && { ...p3(a.klopft), seit: r3(a.klopft.seit) },
    schuettelt: a.schuettelt && { stufe: a.schuettelt.stufe, seit: r3(a.schuettelt.seit) },
    geblendet: istGeblendet(welt), tascheZahl: a.tasche.length,
  };
  if (alien) sicht.eigen = { tasche: [...a.tasche], griffPause: r3(a.griffPause), klopfPause: r3(a.klopfPause), schuettelPause: r3(a.schuettelPause) };
  return sicht;
}

function nachschubSicht(welt: Welt, alien: boolean): NachschubSicht {
  const { klappen, zug, automat } = welt.nachschub;
  const sicht: NachschubSicht = {
    klappen: klappen.map((k) => ({ nr: k.nr, zustand: k.zustand, fortschritt: r3(k.fortschritt) })),
    // Ungerundet: Aus den beiden Strecken rechnet das Gerät das Tempo, mit dem die eigene Figur mitfährt.
    zug: { strecke: zug.strecke, vorher: zug.vorher, zustand: zug.zustand, bis: r3(zug.bis), wagen: zug.wagen.map((w) => ({ teil: w.teil, gehoben: w.gehoben })) },
    automat: { arbeitet: automat.arbeitet !== null },
  };
  if (!alien) sicht.automat.angebot = [...automat.angebot];
  return sicht;
}

/** Entscheidet beim Melden, ob das Alien die Stelle gerade nicht sehen kann. */
export function istVerborgen(welt: Welt, e: EreignisInhalt): boolean {
  if (EREIGNIS_FUER[e.art] !== 'werFrei') return false;
  return istGeblendet(welt) || ('y' in e && verdecktIn(welt, e));
}
const darfEreignis = (g: Gemerkt, rolle: Rolle): boolean => {
  if (rolle === 'mensch') return true;
  const fuer = EREIGNIS_FUER[g.ereignis.art];
  return fuer === 'alle' || (fuer === 'werFrei' && !g.verborgen);
};
function ereignisSicht(e: Ereignis): EreignisSicht {
  const { nr: _nr, ...rest } = e;
  return { ...rest, um: r3(e.um) } as EreignisSicht;
}

export interface Sichtangaben {
  welt: Welt;
  zahlen: Zahlen;
  sitze: readonly Sitz[];
  sitz: Sitz;
  ack: number;
  ereignisse: readonly Gemerkt[];
  zusaetze: readonly { name: string; sicht: Teilsicht | null }[];
}

export function baueSicht({ welt, zahlen, sitze, sitz, ack, ereignisse, zusaetze }: Sichtangaben): Sicht {
  const alien = sitz.rolle === 'alien';
  const flaechen: readonly Flaeche[] = alien ? beweglicheFlaechen(welt) : [];
  const frei = (p: Punkt3): boolean => !alien || !verdecktIn(welt, p, flaechen);
  const eigene = welt.menschen.find((f) => f.id === sitz.mensch && f.ort !== 'frei');
  const zusatz: Sicht['zusatz'] = {};
  for (const { name, sicht } of zusaetze) {
    if (!sicht) continue;
    const nurHier = alien ? sicht.nurAlien : sicht.nurMenschen;
    if (sicht.alle || nurHier) zusatz[name] = { ...sicht.alle, ...nurHier };
  }
  return {
    takt: welt.takt,
    zeit: welt.zeit,
    uhr: { phase: welt.uhr.phase, rest: r3(welt.uhr.rest), dauer: welt.uhr.dauer },
    ich: { sitz: sitz.nr, rolle: sitz.rolle, mensch: sitz.mensch, ack, figur: eigene ? lauffigurVon(eigene) : null },
    sitze: sitze.map((s) => ({ nr: s.nr, rolle: s.rolle, mensch: s.mensch, name: s.name, bot: s.bot })),
    menschen: welt.menschen.filter((f) => f.ort !== 'frei' && (!alien || siehtMensch(welt, f))).map((f) => menschSicht(welt, f, alien)),
    stand: welt.menschen.map(standVon),
    teile: welt.teile.filter(frei).map((t) => ({ id: t.id, art: t.art, ...p3(t), wagen: t.wagen, blinkt: t.liegt && t.wagen === null && welt.zeit > t.seit + TEIL.verschwindetNach - TEIL.blinken })),
    baustellen: welt.baustellen.filter((b) => frei(b.ort)).map((b) => ({
      id: b.id, art: b.art, ort: bauOrt(b.ort), drin: { ...b.drin }, fortschritt: r3(b.fortschritt), ...(alien ? {} : { baut: [...b.baut] }),
    })),
    // Ein Pappdach verdeckt seinen eigenen Fuß, zu sehen ist es trotzdem.
    bauwerke: welt.bauwerke.filter((b) => b.art === 'pappdach' ? !alien || !verdecktIn(welt, b.ort, flaechen.filter((f) => f.bauwerk !== b.id)) : frei(b.ort))
      .map((b) => ({ id: b.id, art: b.art, ort: bauOrt(b.ort), pauseBis: b.pauseBis, hub: b.hub, wackelt: r3(b.wackelt) })),
    glaeser: welt.glaeser.map((g) => ({ nr: g.nr, x: g.x, z: g.z, insassen: [...g.insassen], fortschritt: r3(g.fortschritt) })),
    alien: alienSicht(welt, alien),
    nachschub: nachschubSicht(welt, alien),
    entkommen: zahlEntkommen(welt),
    muessenEntkommen: zahlen.muessenEntkommen,
    ereignisse: ereignisse.filter((g) => darfEreignis(g, sitz.rolle)).map((g) => ereignisSicht(g.ereignis)),
    ergebnis: welt.ergebnis ? { sieger: welt.ergebnis.sieger, grund: welt.ergebnis.grund } : null,
    zusatz,
  };
}
