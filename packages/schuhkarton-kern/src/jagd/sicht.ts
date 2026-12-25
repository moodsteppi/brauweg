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
 *  - solange es geblendet ist, gar keine Figuren;
 *  - solange es weg ist (istWeg), nichts aus der Arena außer, wer entkommt. Auch nichts, was es sich zusammenreimen könnte:
 *    Die eigene Hand schwebt über dem, was unter ihr steht, und die Tasche wird mit jeder Befreiung leerer.
 * Was die Menschen nicht erfahren: welche Teile das Alien noch in der Tasche hat und wie lange seine Pausen dauern,
 * dazu, wie lange es noch wegbleibt und wie sein Minispiel steht.
 * Was niemand erfährt: was in einem geschlossenen Päckchen steckt und wann die nächste Klappe dran ist.
 */
import { HANDSTART, grundriss } from './arena.js';
import { lauffigurVon } from './bewegung.js';
import type {
  Alien, AlienGeste, AlienSicht, BauOrt, BauwerkArt, Ereignis, EreignisInhalt, EreignisSicht, Flaeche, Mensch, MenschSicht, MenschStand, NachschubSicht,
  PflichtSicht, Punkt3, Rolle, Sicht, Sitz, Spielaufgabe, SpielSicht, Teilsicht, Welt, Zahlen,
} from './typen.js';
import { fliegeOrt } from './spiele/fliege.js';
import { hastJetzt } from './spiele/suppe.js';
import { SPIEL, TEIL } from './werte.js';
import { beweglicheFlaechen, verdecktIn, zahlEntkommen } from './welt.js';

/** alle · nur Menschen · nur das Alien · alle, das Alien aber nur, wenn die Stelle in diesem Augenblick von oben zu sehen war. */
type Empfaenger = 'alle' | 'menschen' | 'alien' | 'werFrei';
export const EREIGNIS_FUER: Record<EreignisInhalt['art'], Empfaenger> = {
  nachschubAngekuendigt: 'alle', nachschubDa: 'alle',
  teilGenommen: 'menschen', teilEingelegt: 'menschen',
  teilAbgelegt: 'werFrei', baustelle: 'werFrei', bauwerkFertig: 'werFrei', bauwerkBenutzt: 'werFrei', sprung: 'werFrei', landung: 'werFrei',
  bauwerkWackelt: 'alle', bauwerkAbgerissen: 'alle', griffAnlauf: 'alle', fehlgriff: 'alle', gegriffen: 'alle', entwischt: 'alle',
  imGlas: 'alle', befreit: 'alle', endgueltig: 'alle', geklopft: 'alle', schuettelnAngekuendigt: 'alle', geschuettelt: 'alle',
  geblendet: 'alle', entkommen: 'alle', endspurt: 'alle', ende: 'alle',
  alienRuf: 'alle', alienGeht: 'alle', alienKommt: 'alle', alienDa: 'alle', spielZug: 'alien', spielFertig: 'alien',
};
/** Nur das erreicht das Alien, solange es weg ist. Ein neues Ereignis bleibt bis zu seiner Rückkehr ungesagt und verfällt. */
const AUCH_WEG: ReadonlySet<EreignisInhalt['art']> = new Set<EreignisInhalt['art']>([
  'alienRuf', 'alienGeht', 'alienKommt', 'alienDa', 'spielZug', 'spielFertig', 'entkommen', 'endspurt', 'ende',
]);

/** Ein Ereignis und ob das Alien die Stelle in diesem Augenblick nicht sah. */
export interface Gemerkt { ereignis: Ereignis; verborgen: boolean }

/** Tausendstel reichen dem Auge und halten die Nachricht kurz. */
const r3 = (v: number): number => Math.round(v * 1000) / 1000 || 0;
const p3 = (p: Punkt3): Punkt3 => ({ x: r3(p.x), y: r3(p.y), z: r3(p.z) });
/** Ungerundet wie alles, woran die eigene Figur stößt: Die Vorhersage soll auf denselben Zahlen rechnen wie der Server. */
const bauOrt = (o: BauOrt): BauOrt => ({ x: o.x, y: o.y, z: o.z, viertel: o.viertel, hoehe: o.hoehe });

export const istGeblendet = (welt: Welt): boolean => welt.zeit < welt.alien.geblendetBis;
/** Das Alien ist nicht im Zimmer: Es sieht nichts von der Arena, und seine Hand tut nichts. Beim Ruf ist es noch da. */
export const istWeg = (welt: Welt): boolean => welt.alien.pflicht !== null && welt.alien.pflicht.stufe !== 'ruf';
/** In der Hand und im Glas sieht das Alien jeden, auch wenn der Weg gerade unter einer Plattform hindurchführt. */
const siehtMensch = (welt: Welt, f: Mensch): boolean => !istWeg(welt) && !istGeblendet(welt) && (!f.verdeckt || f.imGlas !== null || f.zustand === 'gehoben' || f.zustand === 'zappelt');

function menschSicht(welt: Welt, f: Mensch, alien: boolean): MenschSicht {
  const sicht: MenschSicht = {
    id: f.id, ...p3(f), winkel: r3(f.winkel), tempo: r3(f.tempo), vy: r3(f.vy), amBoden: f.amBoden, zustand: f.zustand,
    klettertAn: f.klettertAn, haende: f.haende, imGlas: f.imGlas, zappeln: r3(f.zappeln), fortschritt: r3(f.fortschritt),
    blinkt: welt.zeit < f.unangreifbarBis, zeichen: f.zeichen && f.zeichen.bis > welt.zeit ? f.zeichen.art : null,
  };
  if (!alien) sicht.geheim = { tasche: [...f.tasche], knoepfe: f.knoepfe, verdeckt: f.verdeckt };
  return sicht;
}

export const standVon = (f: Mensch): MenschStand => ({ id: f.id, lage: f.ort === 'frei' ? 'frei' : f.endgueltig ? 'endgueltig' : f.imGlas !== null ? 'glas' : 'arena', faenge: f.faenge });

/** Was das Modell zeigt. Das Dringendste zuerst: Eine geblendete Hand klopft nicht mehr. */
function gesteVon(welt: Welt): AlienGeste {
  const a = welt.alien;
  if (a.pflicht && istWeg(welt)) return a.pflicht.stufe;
  if (istGeblendet(welt)) return 'geblendet';
  if (a.schuettelt) return 'schuetteln';
  if (a.klopft) return 'klopfen';
  if (a.traegt) return 'tragen';
  if (a.reisst) return 'abreissen';
  if (a.anlauf) return 'greifen';
  if (welt.zeit < a.fehlgriffBis) return 'fehlgriff';
  return a.pflicht ? 'ruf' : 'ruhig';
}
const traegt = (t: Alien['traegt']): Alien['traegt'] =>
  t && (t.art === 'mensch' ? { art: 'mensch', id: t.id, seit: r3(t.seit) } : { art: 'wagen', nr: t.nr, seit: r3(t.seit) });

/** Von der Aufgabe nur, was man zum Spielen sehen muss: kein späterer Becher, keine Flugbahn. */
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

function alienSicht(welt: Welt, alien: boolean): AlienSicht {
  const a = welt.alien, pflicht = pflichtSicht(welt, alien);
  if (alien && istWeg(welt)) {
    return {
      hand: { ...HANDSTART }, greift: false, geste: gesteVon(welt), anlauf: null, traegt: null, reisst: null, klopft: null, schuettelt: null,
      geblendet: false, pflicht, tascheZahl: 0,
      eigen: { tasche: [], griffPause: r3(a.griffPause), klopfPause: r3(a.klopfPause), schuettelPause: r3(a.schuettelPause) },
    };
  }
  const sicht: AlienSicht = {
    hand: p3(a.hand), greift: a.greift, geste: gesteVon(welt),
    anlauf: a.anlauf && { ...p3(a.anlauf), seit: r3(a.anlauf.seit), dauer: a.anlauf.dauer },
    traegt: traegt(a.traegt),
    reisst: a.reisst && { bauwerk: a.reisst.bauwerk, seit: r3(a.reisst.seit) },
    klopft: a.klopft && { ...p3(a.klopft), seit: r3(a.klopft.seit) },
    schuettelt: a.schuettelt && { stufe: a.schuettelt.stufe, seit: r3(a.schuettelt.seit) },
    geblendet: istGeblendet(welt), pflicht, tascheZahl: a.tasche.length,
  };
  if (alien) sicht.eigen = { tasche: [...a.tasche], griffPause: r3(a.griffPause), klopfPause: r3(a.klopfPause), schuettelPause: r3(a.schuettelPause) };
  return sicht;
}

function nachschubSicht(welt: Welt, alien: boolean): NachschubSicht {
  const { klappen, zug, automat } = welt.nachschub;
  if (alien && istWeg(welt)) {
    return {
      klappen: klappen.map((k) => ({ nr: k.nr, zustand: 'zu', fortschritt: 0 })),
      zug: { strecke: 0, vorher: 0, zustand: 'haelt', bis: 0, wagen: zug.wagen.map(() => ({ teil: null, gehoben: false })) },
      automat: { arbeitet: false },
    };
  }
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
  if (istWeg(welt)) return !AUCH_WEG.has(e.art);
  if (EREIGNIS_FUER[e.art] !== 'werFrei') return false;
  return istGeblendet(welt) || ('y' in e && verdecktIn(welt, e));
}
/** `weg`: Auch was kurz vor dem Weggehen geschah, kommt dann nicht mehr an, sonst stünde im ersten leeren Bild noch ein Ort. */
const darfEreignis = (g: Gemerkt, rolle: Rolle, weg: boolean): boolean => {
  const { art } = g.ereignis, fuer = EREIGNIS_FUER[art];
  if (rolle === 'mensch') return fuer !== 'alien';
  return fuer !== 'menschen' && !g.verborgen && (!weg || AUCH_WEG.has(art));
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
  const alien = sitz.rolle === 'alien', weg = alien && istWeg(welt);
  const flaechen: readonly Flaeche[] = alien && !weg ? beweglicheFlaechen(welt) : [];
  const frei = (p: Punkt3): boolean => !alien || (!weg && !verdecktIn(welt, p, flaechen));
  /**
   * Sieht das Alien, was hier steht? Ein Pappdach verdeckt seinen eigenen Fuß, zu sehen ist es trotzdem. Der Fuß einer Rampe liegt
   * genau auf der Kante der Plattform und gilt damit als verdeckt; frei liegt sie aber davor, deshalb zählt bei ihr die Mitte.
   * Sonst liefe für das Alien jemand durch die Luft, und seine Hand sänke durch die Rampe auf den Boden.
   */
  const siehtBau = (b: { id: number; art: BauwerkArt; ort: BauOrt }): boolean => {
    if (!alien || weg) return !weg;
    const { x, z } = b.art === 'rampe' ? grundriss(b.art, b.ort) : b.ort;
    return !verdecktIn(welt, { x, y: b.ort.y, z }, flaechen.filter((f) => f.bauwerk !== b.id));
  };
  const eigene = welt.menschen.find((f) => f.id === sitz.mensch && f.ort !== 'frei');
  const zusatz: Sicht['zusatz'] = {};
  for (const { name, sicht } of zusaetze) {
    if (!sicht || weg) continue;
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
    // Wer entkommt, meldet sich auch beim Alien, das gerade weg ist. Alles andere steht dort wie beim Weggehen.
    stand: welt.menschen.map((f) => (weg && f.ort !== 'frei' && welt.alien.pflicht!.stand.find((s) => s.id === f.id)) || standVon(f)).map((s) => ({ ...s })),
    teile: welt.teile.filter(frei).map((t) => ({
      id: t.id, art: t.art, ...p3(t), wagen: t.wagen, blinkt: t.liegt && t.wagen === null && welt.zeit > t.seit + TEIL.verschwindetNach - TEIL.blinken,
      ...(alien || t.liegt ? {} : { faellt: true as const }),
    })),
    baustellen: welt.baustellen.filter(siehtBau).map((b) => ({
      id: b.id, art: b.art, ort: bauOrt(b.ort), drin: { ...b.drin }, fortschritt: r3(b.fortschritt), ...(alien ? {} : { baut: [...b.baut] }),
    })),
    bauwerke: welt.bauwerke.filter(siehtBau)
      .map((b) => ({ id: b.id, art: b.art, ort: bauOrt(b.ort), pauseBis: b.pauseBis, hub: b.hub, wackelt: r3(b.wackelt) })),
    glaeser: welt.glaeser.map((g) => ({ nr: g.nr, x: g.x, z: g.z, insassen: weg ? [] : [...g.insassen], fortschritt: weg ? 0 : r3(g.fortschritt) })),
    alien: alienSicht(welt, alien),
    nachschub: nachschubSicht(welt, alien),
    entkommen: zahlEntkommen(welt),
    muessenEntkommen: zahlen.muessenEntkommen,
    ereignisse: ereignisse.filter((g) => darfEreignis(g, sitz.rolle, weg)).map((g) => ereignisSicht(g.ereignis)),
    ergebnis: welt.ergebnis ? { sieger: welt.ergebnis.sieger, grund: welt.ergebnis.grund } : null,
    zusatz,
  };
}
