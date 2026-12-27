/**
 * Pannen und Reparieren: Immer wieder geht im Haus etwas kaputt und stört das Alien, das Licht zum Beispiel. Es darf damit weitermachen;
 * heil wird es erst, wenn es hingeht und das Minispiel schafft. So lange sieht es das Haus nicht, und die Menschen haben freie Bahn.
 *
 * Stufen: geht (Hände leer, das Haus ist schon dunkel) → weg (Minispiel) → kommt → wieder da, mit der Hand dort, wo es repariert hat.
 * Beim Anpfiff ist es schon an der ersten Reparatur, ohne dass etwas stört: Das ist der Vorsprung.
 * Aktionen: { art: 'reparieren', spiel } für eine Panne, die gerade da ist. { art: 'spiel', nr, zug }, nur in der Stufe `weg`. true heißt
 *   gewertet, auch als Fehler; false heißt ohne Wirkung: verbrauchte Nummer, gesperrt, zu schnell nach dem letzten guten Zug oder
 *   kein möglicher Zug.
 * Schreibt: alien.pannen, alien.pflicht; mit `geht` leert es die Hand (alles, was sie vorhat oder hält) und schickt sie zu STATIONEN.
 * Meldet: panne, behoben, alienGeht, alienKommt, alienDa, spielZug, spielFertig, entwischt.
 * Dass die Hand so lange nichts tut, steht in runde.ts, was das Alien so lange erfährt, in sicht.ts, und was es nach einem schnellen Spiel
 * beim Zurückkommen hört, in geraeusch.ts. Was eine Panne kostet, steht dort, wo es wirkt: Licht und Spuren in sicht.ts, Pausen und Tempo in
 * alien-hand.ts, Hören in geraeusch.ts.
 * Wann die nächste Panne kommt, bleibt als Merker hier und steht in keiner Sicht. Zahlen: WEG, PANNE, SPIEL.
 */
import { STATIONEN, WAND } from './arena.js';
import { fallenLassen } from './bewegung.js';
import { stelleAb } from './dinge.js';
import { freieStelle } from './glas.js';
import { standVon } from './sicht.js';
import { neueAufgabe, spielFertig, spielSchritt, spielZug, type Urteil } from './spiele/index.js';
import type { Aktion, Kontext, Pflicht, PflichtStufe, RegelteilFabrik, SpielArt, Teilsicht } from './typen.js';
import { loesen, menschVon } from './welt.js';
import { ALIEN, PANNE, SPIEL, SPIELE, WEG } from './werte.js';

/** Zeiten laufen in Takten auf; ohne den Spielraum käme mancher Wechsel einen Takt zu spät. */
const EPS = 1e-6;
const zwischen = (k: Kontext, { von, bis }: { von: number; bis: number }): number => von + k.zufall() * (bis - von);

/** Alles aus der Hand. Die Figur fällt dort, wo sie gerade hängt; ist die Hand über einer Wand, an der nächsten freien Stelle. */
function haendeLeeren(k: Kontext): void {
  const { welt } = k, a = welt.alien;
  if (a.traegt) {
    const f = menschVon(welt, a.traegt.id);
    if (f) {
      loesen(f);
      Object.assign(f, freieStelle(k.fest, { x: f.x, y: Math.min(f.y, WAND.hoehe - 1), z: f.z }));
      fallenLassen(f);
      f.zappeln = 0;
      k.melde({ art: 'entwischt', mensch: f.id, grund: 'losgelassen', x: f.x, y: f.y, z: f.z });
    }
  }
  stelleAb(k);
  a.traegt = a.anlauf = a.griff = a.ablage = a.schlag = null;
}

export const pflicht: RegelteilFabrik = () => {
  let panneUm = Infinity;
  /** So lange bleibt es dieses Mal mindestens weg. */
  let mindestens: number = WEG.mindestens;
  /** Und so lange höchstens, wenn es nicht fertig wird. */
  let hoechstens: number = WEG.hoechstens;
  /** Was als Nächstes kaputtgeht. Ist die Liste leer, wird neu gemischt. */
  let folge: SpielArt[] = [];

  const stelle = (k: Kontext, p: Pflicht, stufe: PflichtStufe): void => { p.stufe = stufe; p.seit = k.welt.zeit; };

  function mische(k: Kontext, liste: readonly SpielArt[]): SpielArt[] {
    const rest = [...liste], aus: SpielArt[] = [];
    while (rest.length) aus.push(...rest.splice(Math.floor(k.zufall() * rest.length), 1));
    return aus;
  }
  function naechstePanne(k: Kontext): SpielArt | null {
    if (folge.length === 0) folge = mische(k, SPIELE);
    const i = folge.findIndex((s) => !k.welt.alien.pannen.some((p) => p.spiel === s));
    return i < 0 ? null : folge.splice(i, 1)[0]!;
  }

  /** `sofort`: Es ist schon dort, wie beim Anpfiff. */
  function losgehen(k: Kontext, spiel: SpielArt, sofort: boolean): void {
    const { welt } = k, a = welt.alien, ort = STATIONEN[spiel];
    // Erst die Stufe, dann die Hände: Was jetzt herunterfällt, sieht das Alien schon nicht mehr.
    const p: Pflicht = { stufe: 'geht', spiel, seit: welt.zeit, aufgabe: null, nr: 0, zugUm: welt.zeit, gesperrtBis: 0, fertigUm: null, stand: welt.menschen.map(standVon) };
    a.pflicht = p;
    haendeLeeren(k);
    a.handZiel = { ...ort };
    if (!sofort) { k.melde({ art: 'alienGeht' }); return; }
    a.hand = { ...ort, y: ALIEN.schweben };
    beginneSpiel(k, p);
  }
  function beginneSpiel(k: Kontext, p: Pflicht): void {
    stelle(k, p, 'weg');
    p.zugUm = k.welt.zeit;
    p.aufgabe = neueAufgabe(p.spiel, k.zufall, k.welt.zeit);
  }

  function werten(k: Kontext, p: Pflicht, urteil: Urteil): void {
    const { zeit, alien } = k.welt;
    if (urteil === 'falsch') p.gesperrtBis = zeit + WEG.sperre;
    if (urteil === 'gut') p.zugUm = zeit;
    if (urteil === 'gut' || urteil === 'falsch') k.melde({ art: 'spielZug', gut: urteil === 'gut' });
    if (!p.aufgabe || p.fertigUm !== null || !spielFertig(p.aufgabe)) return;
    p.fertigUm = zeit;
    k.melde({ art: 'spielFertig', schnell: zeit - p.seit < WEG.schnell - EPS });
    if (!alien.pannen.some((e) => e.spiel === p.spiel)) return;
    alien.pannen = alien.pannen.filter((e) => e.spiel !== p.spiel);
    k.melde({ art: 'behoben', spiel: p.spiel });
  }

  /** Geht wieder etwas kaputt? Auch, während es woanders repariert: Dann ist die Freude kurz. */
  function pannen(k: Kontext): void {
    const { welt } = k, { alien } = welt;
    if (welt.zeit < panneUm - EPS || alien.pflicht || alien.pannen.length >= PANNE.hoechstens) return;
    panneUm = welt.zeit + zwischen(k, PANNE.naechste);
    // Zu spät in der Runde: Dann lohnt kein Weg mehr.
    const spiel = welt.uhr.rest < PANNE.keineVorEnde ? null : naechstePanne(k);
    if (!spiel) return;
    alien.pannen.push({ spiel, seit: welt.zeit });
    k.melde({ art: 'panne', spiel });
  }

  return {
    name: 'pflicht',
    start(k: Kontext): void {
      // Das Licht geht in jeder Runde als Erstes oder Zweites aus: Daran versteht man die Pannen am schnellsten.
      const ohne = mische(k, SPIELE.filter((s) => s !== 'kabel')), beginn = ohne.pop()!;
      folge = [...ohne, beginn];
      folge.splice(k.zufall() < 0.6 ? 0 : 1, 0, 'kabel');
      mindestens = WEG.vorsprung;
      hoechstens = WEG.vorsprungHoechstens;
      losgehen(k, beginn, true);
    },
    schritt(k: Kontext, _dt: number): void {
      const { welt } = k, a = welt.alien, p = a.pflicht;
      if (!p) { pannen(k); return; }
      const vorbei = welt.zeit - p.seit + EPS;
      switch (p.stufe) {
        case 'geht':
          if (vorbei < WEG.dauer.geht) return;
          beginneSpiel(k, p);
          return;
        case 'weg':
          if (p.aufgabe && p.fertigUm === null) werten(k, p, spielSchritt(p.aufgabe, welt.zeit));
          if (vorbei < (p.fertigUm === null ? hoechstens : mindestens)) return;
          mindestens = WEG.mindestens;
          hoechstens = WEG.hoechstens;
          stelle(k, p, 'kommt');
          p.aufgabe = null;
          k.melde({ art: 'alienKommt' });
          return;
        case 'kommt':
          if (vorbei < WEG.dauer.kommt) return;
          a.pflicht = null;
          // Kaum da, geht nicht gleich das Nächste kaputt.
          panneUm = panneUm === Infinity ? welt.zeit + zwischen(k, PANNE.erste) : Math.max(panneUm, welt.zeit + PANNE.erste.von);
          k.melde({ art: 'alienDa' });
      }
    },
    handeln(k: Kontext, _sitz: number, aktion: Aktion): boolean {
      const { zeit, alien: { pflicht: p, pannen: da } } = k.welt;
      if (aktion.art === 'reparieren') {
        if (p || !da.some((e) => e.spiel === aktion.spiel)) return false;
        losgehen(k, aktion.spiel, false);
        return true;
      }
      if (aktion.art !== 'spiel' || !p?.aufgabe || p.fertigUm !== null || aktion.nr <= p.nr) return false;
      // Auch ein abgewiesener Zug verbraucht seine Nummer: Das Gerät zählt einfach weiter und muss nichts nachfragen.
      p.nr = aktion.nr;
      if (zeit < p.gesperrtBis - EPS || zeit - p.zugUm < SPIEL[p.spiel].abstand - EPS) return false;
      const urteil = spielZug(p.aufgabe, aktion.zug, zeit);
      werten(k, p, urteil);
      return urteil !== 'nichts';
    },
    sicht(_k: Kontext): Teilsicht | null { return null; },
  };
};
