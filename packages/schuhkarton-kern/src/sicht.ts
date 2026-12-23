/**
 * Die EINZIGE Stelle, an der entschieden wird, was ein Gerät erfährt.
 *
 * Gebaut als Liste des Erlaubten: Jedes Feld wird einzeln hinübergeschrieben. Ein neues Feld in der Welt
 * bleibt deshalb verborgen, bis es hier jemand ausdrücklich freigibt. Nie die Welt oder ein Stück davon
 * mit `...` übernehmen.
 *
 * Was das Alien nicht erfährt:
 *  - schläft es oder schaut es weg, gar keine Figuren und Möbel, auch keinen Turm;
 *  - Versteckte, Verdeckte und wer in der Kiste sitzt: Die Figur fehlt ganz, statt markiert zu sein;
 *  - Figuren außerhalb des scharfen Bereichs nur auf ganze Meter gerundet und ohne Zustand;
 *  - eine stehende Pappfigur ist für das Alien ein Mensch: Sie steht unter `menschen` und fehlt unter `moebel`;
 *  - Grabende stehen für das Alien nur da, unentdeckte Tunnel gibt es nicht;
 *  - Geräusche nur als Zimmer und Stufe, Wünsche erst nach der Wahl, Material nie.
 */
import { alienWach } from './bewegung.js';
import { HAUS, zimmerBei } from './haus.js';
import type {
  AlienSicht, Ereignis, EreignisInhalt, EreignisSicht, LaermSicht, Mensch, MenschSicht, Moebel, MoebelSicht,
  Rolle, Sicht, Sitz, Teilsicht, Tunnel, Welt, Zahlen,
} from './typen.js';
import { LAERM, PAPPFIGUR } from './werte.js';
import { stehendePappe, zahlEntkommen } from './welt.js';

/** alle · nur Menschen · alle, das Alien aber nur, wenn es im Augenblick des Geschehens hinsah. */
type Empfaenger = 'alle' | 'menschen' | 'werHinsieht';
export const EREIGNIS_FUER: Record<EreignisInhalt['art'], Empfaenger> = {
  phase: 'alle', zimmerOffen: 'alle', wunschGewaehlt: 'alle', wunschErfuellt: 'alle', geschenk: 'alle',
  regal: 'alle', herz: 'alle', material: 'menschen', versteckt: 'menschen', geraeusch: 'menschen',
  geweckt: 'alle', geprueft: 'alle', gehoben: 'alle', abgesetzt: 'alle', kippen: 'alle',
  turmStufe: 'werHinsieht', turmFertig: 'werHinsieht', turmFaellt: 'alle',
  gegraben: 'menschen', tunnelEntdeckt: 'alle', kisteBestiegen: 'menschen', kisteGeschuettelt: 'alle',
  kisteAbgeholt: 'alle', draussen: 'menschen', gefangen: 'alle', entkommen: 'alle', ende: 'alle',
  teil: 'menschen',
};

/** Ein Ereignis und ob das Alien in diesem Augenblick blind war. */
export interface Gemerkt { ereignis: Ereignis; blind: boolean }

/** Tausendstel reichen dem Auge und halten die Nachricht kurz. */
const r3 = (v: number): number => Math.round(v * 1000) / 1000 || 0;
const p2 = (p: { x: number; z: number }): { x: number; z: number } => ({ x: r3(p.x), z: r3(p.z) });

const imScharfen = (welt: Welt, p: { x: number; z: number }): boolean =>
  Math.hypot(p.x - welt.alien.blick.x, p.z - welt.alien.blick.z) <= welt.alien.scharfRadius;

const unsichtbar = (welt: Welt, f: Mensch): boolean =>
  f.versteckIn !== null || f.verdeckt || welt.wege.paket.insasse === f.id;

/** Alles an einem Menschen, was nach draußen darf. Pappfiguren gehen durch dieselbe Funktion, damit sie gleich aussehen. */
type Aeusseres = Pick<Mensch, 'id' | 'ort' | 'x' | 'y' | 'z' | 'winkel' | 'tempo' | 'zustand' | 'zeichen' | 'traegt' | 'zieht' | 'zappeln'>;

function aeusseres(welt: Welt, f: Aeusseres, alien: boolean): MenschSicht {
  if (alien && !imScharfen(welt, f)) {
    return {
      id: f.id, ort: f.ort, x: Math.round(f.x), y: 0, z: Math.round(f.z), winkel: 0, tempo: 0,
      zustand: 'steht', zeichen: null, traegt: null, zieht: null, zappeln: 0, unscharf: true,
    };
  }
  return {
    id: f.id, ort: f.ort, x: r3(f.x), y: r3(f.y), z: r3(f.z), winkel: r3(f.winkel), tempo: r3(f.tempo),
    zustand: alien && f.zustand === 'graebt' ? 'steht' : f.zustand,
    zeichen: f.zeichen && f.zeichen.bis > welt.zeit ? f.zeichen.art : null,
    traegt: f.traegt, zieht: f.zieht, zappeln: r3(f.zappeln), unscharf: false,
  };
}

function menschSicht(welt: Welt, f: Mensch, rolle: Rolle): MenschSicht | null {
  const alien = rolle === 'alien';
  if (alien && unsichtbar(welt, f)) return null;
  const sicht = aeusseres(welt, f, alien);
  if (!alien) sicht.geheim = { versteckIn: f.versteckIn, material: [...f.material], kraftBis: r3(f.kraftBis) };
  return sicht;
}

/**
 * Wen das Alien sieht: Menschen und Pappfiguren in einer Liste. Es können also zwei mit derselben `id` darin stehen.
 * Geordnet nach Kennung und Ort, denn die Reihenfolge sagte sonst, wer davon aus Pappe ist.
 */
function gestaltenFuerAlien(welt: Welt): MenschSicht[] {
  const pappe = stehendePappe(welt).flatMap((g) => {
    const attrappe = welt.moebel.find((m) => m.id === g.moebel)?.attrappe;
    if (!attrappe || attrappe.verdeckt) return [];
    const { ort, x, y, z, winkel } = g;
    return [aeusseres(welt, {
      id: PAPPFIGUR.gleicht, ort, x, y, z, winkel, tempo: 0, zustand: attrappe.beleidigtBis > welt.zeit ? 'beleidigt' : 'steht',
      zeichen: null, traegt: null, zieht: null, zappeln: 0,
    }, true)];
  });
  const menschen = welt.menschen.flatMap((f) => menschSicht(welt, f, 'alien') ?? []);
  return [...menschen, ...pappe].sort((a, b) => a.id - b.id || a.x - b.x || a.z - b.z);
}

function moebelSicht(welt: Welt, m: Moebel, rolle: Rolle): MoebelSicht | null {
  const alien = rolle === 'alien';
  const traeger = m.getragenVon === null ? undefined : welt.menschen.find((f) => f.id === m.getragenVon);
  // Was eine unsichtbare Figur trägt, würde sie verraten.
  if (alien && traeger && unsichtbar(welt, traeger)) return null;
  // Noch geschlossene Zimmer kennt niemand; Getragenes und Gegriffenes gehört nicht zum Zimmer.
  if (!traeger && !m.inDerHand && m.x > welt.zimmer * HAUS.zimmerBreite) return null;
  if (alien && m.art === 'pappfigur' && !traeger && !m.inDerHand) return null;
  const unscharf = alien && !imScharfen(welt, m);
  const grob = unscharf && traeger !== undefined;
  const sicht: MoebelSicht = {
    id: m.id, art: m.art,
    x: grob ? Math.round(m.x) : r3(m.x), y: grob ? 0 : r3(m.y), z: grob ? Math.round(m.z) : r3(m.z),
    viertel: m.viertel, zustand: unscharf && m.zustand === 'gezogen' ? 'normal' : m.zustand,
    getragenVon: grob ? null : m.getragenVon, inDerHand: m.inDerHand, auf: m.auf, verdecktVon: m.verdecktVon, an: m.an,
  };
  if (!alien) sicht.material = [...m.material];
  return sicht;
}

function alienSicht(welt: Welt, zahlen: Zahlen, rolle: Rolle): AlienSicht {
  const a = welt.alien;
  const geweckt = a.schlaeft && welt.zeit < a.wachBis;
  const sicht: AlienSicht = {
    hand: { x: r3(a.hand.x), y: r3(a.hand.y), z: r3(a.hand.z) }, greift: a.greift,
    haelt: a.haelt ? { ...a.haelt } : null,
    blick: p2(a.blick), scharfRadius: r3(a.scharfRadius), drehung: r3(a.drehung),
    wach: !a.schlaeft || geweckt, lampe: geweckt, schautWeg: welt.zeit < a.regal.wegBis,
    waende: { vorn: r3(a.waende.vorn), links: r3(a.waende.links), rechts: r3(a.waende.rechts) },
    prueft: a.prueft?.moebel ?? null, neigung: r3(a.neigung),
    becher: a.becher ? { x: r3(a.becher.x), z: r3(a.becher.z), unten: a.becher.unten } : null,
    stimmung: a.schlaeft && !geweckt ? 'schlaeft' : a.stimmung,
  };
  if (rolle === 'alien') {
    sicht.eigen = {
      regal: { offen: a.regal.offen, wegBis: r3(a.regal.wegBis), auswahl: a.regal.auswahl.map((w) => ({ wunsch: w.wunsch, dinge: [...w.dinge] })) },
      pruefungenRest: Math.max(0, zahlen.pruefungenJeTag - a.pruefungenHeute),
      gehobenHeute: [...a.gehobenHeute], kippenFrei: !a.gekippt,
    };
  }
  return sicht;
}

function laermSicht(welt: Welt, rolle: Rolle): LaermSicht {
  const [leise, laut] = LAERM.stufen;
  const grob = welt.laerm.geraeusche.filter((g) => g.staerke >= LAERM.hoerbar).map((g) => ({
    zimmer: zimmerBei(g.x), stufe: (g.staerke < leise ? 1 : g.staerke < laut ? 2 : 3) as 1 | 2 | 3, um: Math.round(g.um * 10) / 10,
  }));
  // Der feine Verlauf des Pegels verriete auch, was unter der Hörschwelle geschieht.
  return { pegel: rolle === 'alien' ? Math.round(welt.laerm.pegel * 10) / 10 : r3(welt.laerm.pegel), grob };
}

/** Beim Alien ohne Grabstand: Ein entdecktes Loch ist ein Loch. */
const tunnelSicht = (t: Tunnel, alien: boolean): Tunnel => ({
  id: t.id, x: r3(t.x), z: r3(t.z), gegraben: alien ? 0 : r3(t.gegraben), fertig: alien ? false : t.fertig,
  verdecktVon: t.verdecktVon, entdeckt: t.entdeckt, zu: t.zu,
});

function darfEreignis(g: Gemerkt, rolle: Rolle): boolean {
  if (rolle === 'mensch') return true;
  if (g.ereignis.art === 'teil') return g.ereignis.offen;
  const fuer = EREIGNIS_FUER[g.ereignis.art];
  return fuer === 'alle' || (fuer === 'werHinsieht' && !g.blind);
}
function ohneNummer(e: Ereignis): EreignisSicht {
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
  teile: readonly { name: string; sicht: Teilsicht | null }[];
}

export function baueSicht({ welt, zahlen, sitze, sitz, ack, ereignisse, teile }: Sichtangaben): Sicht {
  const alien = sitz.rolle === 'alien';
  const blind = alien && !alienWach(welt);
  const { turm, tunnel, paket } = welt.wege;
  const zusatz: Sicht['teile'] = {};
  for (const { name, sicht } of teile) {
    if (!sicht) continue;
    const eigene = alien ? sicht.nurAlien : sicht.nurMenschen;
    if (sicht.alle || eigene) zusatz[name] = { ...sicht.alle, ...eigene };
  }
  const gewaehlt = { gewaehlt: [...welt.wuensche.gewaehlt], erfuellt: [...welt.wuensche.erfuellt] };
  return {
    takt: welt.takt,
    zeit: r3(welt.zeit),
    uhr: { phase: welt.uhr.phase, tag: welt.uhr.tag, rest: r3(Math.max(0, welt.uhr.dauer - welt.uhr.seit)), dauer: welt.uhr.dauer },
    ich: { sitz: sitz.nr, rolle: sitz.rolle, mensch: sitz.mensch, ack },
    sitze: sitze.map((s) => ({ nr: s.nr, rolle: s.rolle, mensch: s.mensch, name: s.name, bot: s.bot })),
    zimmer: welt.zimmer,
    menschen: blind ? [] : alien ? gestaltenFuerAlien(welt) : welt.menschen.flatMap((f) => menschSicht(welt, f, sitz.rolle) ?? []),
    moebel: blind ? [] : welt.moebel.map((m) => moebelSicht(welt, m, sitz.rolle)).filter((m) => m !== null),
    alien: alienSicht(welt, zahlen, sitz.rolle),
    wuensche: alien ? gewaehlt : { ...gewaehlt, geheim: { angebot: [...welt.wuensche.angebot], stimmen: structuredClone(welt.wuensche.stimmen) } },
    wege: {
      turm: blind ? null : { stufen: [...turm.stufen], ort: turm.ort ? p2(turm.ort) : null, wand: turm.wand, seil: turm.seil, fertig: turm.fertig },
      tunnel: tunnel.filter((t) => !alien || t.entdeckt).map((t) => tunnelSicht(t, alien)),
      paket: alien ? { kiste: paket.kiste, abholungUm: r3(paket.abholungUm) } : { kiste: paket.kiste, abholungUm: r3(paket.abholungUm), insasse: paket.insasse },
    },
    laerm: laermSicht(welt, sitz.rolle),
    herzen: welt.herzen,
    brauchtHerzen: zahlen.brauchtHerzen,
    entkommen: zahlEntkommen(welt),
    muessenEntkommen: zahlen.muessenEntkommen,
    blind,
    ereignisse: ereignisse.filter((g) => darfEreignis(g, sitz.rolle)).map((g) => ohneNummer(g.ereignis)),
    ergebnis: welt.ergebnis ? { ...welt.ergebnis } : null,
    teile: zusatz,
  };
}
