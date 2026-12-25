/**
 * Die EINZIGE Stelle, an der entschieden wird, was ein Gerät erfährt.
 *
 * Gebaut als Liste des Erlaubten: Jedes Feld wird einzeln hinübergeschrieben. Ein neues Feld in der Welt bleibt deshalb
 * verborgen, bis es hier jemand ausdrücklich freigibt. Nie die Welt oder ein Stück davon mit `...` übernehmen.
 *
 * Was das Alien nicht erfährt:
 *  - wer in einem anderen Raum ist als seine Hand, wer sich unter einem Möbel versteckt und wer unter dem Boden kriecht: Die Figur
 *    fehlt ganz, statt markiert zu sein. Nur Gefangene sieht es immer;
 *  - was in den anderen Räumen geschieht, außer dem, was es hört (geraeusch.ts), und wie weit dort ein Ausgang aufgedrückt ist;
 *  - solange es weg ist (istWeg), nichts aus dem Haus außer, wer entkommt.
 * Was die Menschen nicht erfahren: wie lange seine Pausen dauern, wie lange es noch wegbleibt, wie sein Minispiel steht und dass es
 * sie gehört hat.
 */
import { DURCHGAENGE, HANDSTART, istVerdeckt, raumBei } from './arena.js';
import { lauffigurVon } from './bewegung.js';
import type {
  Alien, AlienGeste, AlienSicht, DurchgangSicht, Ereignis, EreignisInhalt, EreignisSicht, Mensch, MenschSicht, MenschStand, PflichtSicht,
  Punkt3, Rolle, Sicht, Sitz, Spielaufgabe, SpielSicht, Teilsicht, Welt,
} from './typen.js';
import { fliegeOrt } from './spiele/fliege.js';
import { hastJetzt } from './spiele/suppe.js';
import { SPIEL } from './werte.js';

/** alle · nur das Alien · alle, das Alien aber nur, wenn es die Stelle in diesem Augenblick sah. */
type Empfaenger = 'alle' | 'alien' | 'werSieht';
export const EREIGNIS_FUER: Record<EreignisInhalt['art'], Empfaenger> = {
  sprung: 'werSieht', landung: 'werSieht', durchgang: 'werSieht', ausgangOffen: 'werSieht', geraeusch: 'alien',
  griffAnlauf: 'alle', fehlgriff: 'alle', gegriffen: 'alle', entwischt: 'alle', imGlas: 'alle', befreit: 'alle',
  geklopft: 'alle', entkommen: 'alle', endspurt: 'alle', ende: 'alle',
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

/** Das Alien ist nicht im Zimmer: Es sieht nichts vom Haus, und seine Hand tut nichts. Beim Ruf ist es noch da. */
export const istWeg = (welt: Welt): boolean => welt.alien.pflicht !== null && welt.alien.pflicht.stufe !== 'ruf';
/** Hängt die Hand über dem Raum, zu dem diese Stelle gehört? Über dem Schreibtisch sieht es in keinen. */
function siehtRaum(welt: Welt, p: { x: number; z: number }): boolean {
  const raum = raumBei(welt.alien.hand.x, welt.alien.hand.z);
  return !istWeg(welt) && raum !== null && raum === raumBei(p.x, p.z);
}
/** In der Hand und im Glas sieht das Alien jeden, auch wenn sie gerade in einem anderen Raum ist. */
export const siehtMensch = (welt: Welt, f: Mensch): boolean =>
  !istWeg(welt) && (f.imGlas !== null || f.zustand === 'zappelt' || (!f.verdeckt && siehtRaum(welt, f)));

function menschSicht(welt: Welt, f: Mensch, alien: boolean): MenschSicht {
  const sicht: MenschSicht = {
    id: f.id, ...p3(f), winkel: r3(f.winkel), tempo: r3(f.tempo), vy: r3(f.vy), amBoden: f.amBoden, zustand: f.zustand,
    gang: f.gang?.nr ?? null, imGlas: f.imGlas, zappeln: r3(f.zappeln), blinkt: welt.zeit < f.unangreifbarBis,
  };
  if (!alien) sicht.geheim = { verdeckt: f.verdeckt };
  return sicht;
}

export const standVon = (f: Mensch): MenschStand => ({ id: f.id, lage: f.ort === 'frei' ? 'frei' : f.imGlas !== null ? 'glas' : 'haus', faenge: f.faenge });

/** Was das Modell zeigt. Das Dringendste zuerst. */
function gesteVon(welt: Welt): AlienGeste {
  const a = welt.alien;
  if (a.pflicht && istWeg(welt)) return a.pflicht.stufe;
  if (a.klopft) return 'klopfen';
  if (a.traegt) return 'tragen';
  if (a.anlauf) return 'greifen';
  if (welt.zeit < a.fehlgriffBis) return 'fehlgriff';
  return a.pflicht ? 'ruf' : 'ruhig';
}
const traegt = (t: Alien['traegt']): Alien['traegt'] => t && { id: t.id, seit: r3(t.seit) };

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
  const a = welt.alien, pflicht = pflichtSicht(welt, alien), eigen = { griffPause: r3(a.griffPause), klopfPause: r3(a.klopfPause) };
  if (alien && istWeg(welt)) return { hand: { ...HANDSTART }, greift: false, geste: gesteVon(welt), anlauf: null, traegt: null, klopft: null, pflicht, eigen };
  const sicht: AlienSicht = {
    hand: p3(a.hand), greift: a.greift, geste: gesteVon(welt),
    anlauf: a.anlauf && { ...p3(a.anlauf), seit: r3(a.anlauf.seit), dauer: a.anlauf.dauer },
    traegt: traegt(a.traegt), klopft: a.klopft && { ...p3(a.klopft), seit: r3(a.klopft.seit) }, pflicht,
  };
  if (alien) sicht.eigen = eigen;
  return sicht;
}

/** Was versperrt ist, weiß jeder. Wie weit ein klemmender Ausgang ist, sieht das Alien nur, wenn es hinsieht. */
const durchgaengeSicht = (welt: Welt, alien: boolean): DurchgangSicht[] => welt.durchgaenge.map((s) => {
  const verborgen = alien && DURCHGAENGE[s.nr]!.hinaus && s.zustand !== 'zu' && !siehtRaum(welt, DURCHGAENGE[s.nr]!.a);
  return verborgen ? { nr: s.nr, zustand: 'klemmt', fortschritt: 0 } : { nr: s.nr, zustand: s.zustand, fortschritt: r3(s.fortschritt) };
});

/** Entscheidet beim Melden, ob das Alien die Stelle gerade nicht sehen kann. */
export function istVerborgen(welt: Welt, e: EreignisInhalt): boolean {
  if (istWeg(welt)) return !AUCH_WEG.has(e.art);
  return EREIGNIS_FUER[e.art] === 'werSieht' && 'y' in e && (!siehtRaum(welt, e) || istVerdeckt(e.x, e.y, e.z));
}
/** `weg`: Auch was kurz vor dem Weggehen geschah, kommt dann nicht mehr an, sonst stünde im ersten leeren Bild noch ein Ort. */
const darfEreignis = (g: Gemerkt, rolle: Rolle, weg: boolean): boolean => {
  const { art } = g.ereignis;
  if (rolle === 'mensch') return EREIGNIS_FUER[art] !== 'alien';
  return !g.verborgen && (!weg || AUCH_WEG.has(art));
};
function ereignisSicht(e: Ereignis): EreignisSicht {
  const { nr: _nr, ...rest } = e;
  return { ...rest, um: r3(e.um) } as EreignisSicht;
}

export interface Sichtangaben {
  welt: Welt;
  sitze: readonly Sitz[];
  sitz: Sitz;
  ack: number;
  ereignisse: readonly Gemerkt[];
  zusaetze: readonly { name: string; sicht: Teilsicht | null }[];
}

export function baueSicht({ welt, sitze, sitz, ack, ereignisse, zusaetze }: Sichtangaben): Sicht {
  const alien = sitz.rolle === 'alien', weg = alien && istWeg(welt);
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
    glaeser: welt.glaeser.map((g) => ({ nr: g.nr, x: g.x, z: g.z, insassen: weg ? [] : [...g.insassen], fortschritt: weg ? 0 : r3(g.fortschritt) })),
    durchgaenge: durchgaengeSicht(welt, alien),
    alien: alienSicht(welt, alien),
    ereignisse: ereignisse.filter((g) => darfEreignis(g, sitz.rolle, weg)).map((g) => ereignisSicht(g.ereignis)),
    ergebnis: welt.ergebnis ? { sieger: welt.ergebnis.sieger, grund: welt.ergebnis.grund } : null,
    zusatz,
  };
}
