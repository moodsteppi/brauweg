/**
 * Das Alien muss weg: Beim Anpfiff ist es schon unterwegs, und danach ruft immer wieder etwas. Es steht auf, erledigt ein Minispiel und
 * kommt zurück. So lange sieht es das Haus nicht, und die Menschen haben freie Bahn.
 *
 * Stufen: ruf (es hört, was los ist) → geht (Hände leer, das Haus ist schon dunkel) → weg (Minispiel) → kommt → wieder da.
 * Aktionen: { art: 'spiel', nr, zug }, nur in der Stufe `weg`. true heißt gewertet, auch als Fehler; false heißt ohne Wirkung:
 *   verbrauchte Nummer, gesperrt, zu schnell nach dem letzten guten Zug oder kein möglicher Zug.
 * Schreibt: alien.pflicht; mit `geht` leert es die Hand (alien.handZiel, greift, anlauf, traegt, haelt, die getragene Figur) und
 *   zieht sie aus dem Haus; mit `kommt` hängt sie wieder mitten darüber.
 * Meldet: alienRuf, alienGeht, alienKommt, alienDa, spielZug, spielFertig, entwischt.
 * Dass die Hand so lange nichts tut, steht in runde.ts, was das Alien so lange erfährt, in sicht.ts, und was es nach einem schnellen Spiel
 * beim Zurückkommen hört, in geraeusch.ts.
 * Wann der nächste Ruf kommt, bleibt als Merker hier und steht in keiner Sicht. Zahlen: WEG, SPIEL.
 */
import { HANDSTART, TISCH, WAND } from './arena.js';
import { fallenLassen } from './bewegung.js';
import { stelleAb } from './dinge.js';
import { freieStelle } from './glas.js';
import { standVon } from './sicht.js';
import { neueAufgabe, spielFertig, spielSchritt, spielZug, type Urteil } from './spiele/index.js';
import type { Aktion, Kontext, Pflicht, PflichtStufe, RegelteilFabrik, SpielArt, Teilsicht } from './typen.js';
import { loesen, menschVon } from './welt.js';
import { SPIEL, SPIELE, WEG } from './werte.js';

/** Zeiten laufen in Takten auf; ohne den Spielraum käme mancher Wechsel einen Takt zu spät. */
const EPS = 1e-6;
const zwischen = (k: Kontext, { von, bis }: { von: number; bis: number }): number => von + k.zufall() * (bis - von);

/** Alles aus der Hand. Die Figur fällt dort, wo sie gerade hängt; ist die Hand über einer Wand oder dem Tisch, an der nächsten freien Stelle. */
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
  a.traegt = a.anlauf = null;
  a.greift = false;
  // Weg vom Haus, das Zimmer darunter wird dunkel.
  a.handZiel = { x: HANDSTART.x, z: TISCH.z1 };
}

export const pflicht: RegelteilFabrik = () => {
  let rufUm = Infinity;
  /** So lange bleibt es dieses Mal mindestens weg. */
  let mindestens: number = WEG.mindestens;
  let zuletzt: SpielArt | null = null;

  const stelle = (k: Kontext, p: Pflicht, stufe: PflichtStufe): void => { p.stufe = stufe; p.seit = k.welt.zeit; };

  function neuePflicht(k: Kontext): Pflicht {
    const wahl = SPIELE.filter((s) => s !== zuletzt), spiel = wahl[Math.floor(k.zufall() * wahl.length)]!, { zeit } = k.welt;
    zuletzt = spiel;
    return { stufe: 'ruf', spiel, seit: zeit, aufgabe: null, nr: 0, zugUm: zeit, gesperrtBis: 0, fertigUm: null, stand: [] };
  }
  function beginneSpiel(k: Kontext, p: Pflicht): void {
    stelle(k, p, 'weg');
    p.zugUm = k.welt.zeit;
    p.aufgabe = neueAufgabe(p.spiel, k.zufall, k.welt.zeit);
  }

  function rufen(k: Kontext): void {
    const { welt } = k;
    // Zu spät in der Runde: Dann kommt keiner mehr.
    if (welt.uhr.rest < WEG.keinRufVorEnde) { rufUm = Infinity; return; }
    welt.alien.pflicht = neuePflicht(k);
    k.melde({ art: 'alienRuf', spiel: welt.alien.pflicht.spiel });
  }

  function werten(k: Kontext, p: Pflicht, urteil: Urteil): void {
    const { zeit } = k.welt;
    if (urteil === 'falsch') p.gesperrtBis = zeit + WEG.sperre;
    if (urteil === 'gut') p.zugUm = zeit;
    if (urteil === 'gut' || urteil === 'falsch') k.melde({ art: 'spielZug', gut: urteil === 'gut' });
    if (!p.aufgabe || p.fertigUm !== null || !spielFertig(p.aufgabe)) return;
    p.fertigUm = zeit;
    k.melde({ art: 'spielFertig', schnell: zeit - p.seit < WEG.schnell - EPS });
  }

  return {
    name: 'pflicht',
    start(k: Kontext): void {
      const { welt } = k, a = welt.alien, p = neuePflicht(k);
      a.pflicht = p;
      p.stand = welt.menschen.map(standVon);
      a.handZiel = { x: HANDSTART.x, z: TISCH.z1 };
      a.hand = { x: HANDSTART.x, y: HANDSTART.y, z: TISCH.z1 };
      mindestens = WEG.vorsprung;
      beginneSpiel(k, p);
    },
    schritt(k: Kontext, _dt: number): void {
      const { welt } = k, p = welt.alien.pflicht;
      if (!p) { if (welt.zeit >= rufUm - EPS) rufen(k); return; }
      const vorbei = welt.zeit - p.seit + EPS;
      switch (p.stufe) {
        case 'ruf':
          if (vorbei < WEG.dauer.ruf) return;
          // Erst die Stufe, dann die Hände: Was jetzt herunterfällt, sieht das Alien schon nicht mehr.
          p.stand = welt.menschen.map(standVon);
          stelle(k, p, 'geht');
          k.melde({ art: 'alienGeht' });
          haendeLeeren(k);
          return;
        case 'geht':
          if (vorbei < WEG.dauer.geht) return;
          beginneSpiel(k, p);
          return;
        case 'weg':
          if (p.aufgabe && p.fertigUm === null) werten(k, p, spielSchritt(p.aufgabe, welt.zeit));
          if (vorbei < (p.fertigUm === null ? WEG.hoechstens : mindestens)) return;
          mindestens = WEG.mindestens;
          stelle(k, p, 'kommt');
          p.aufgabe = null;
          welt.alien.handZiel = { x: HANDSTART.x, z: HANDSTART.z };
          k.melde({ art: 'alienKommt' });
          return;
        case 'kommt':
          if (vorbei < WEG.dauer.kommt) return;
          welt.alien.pflicht = null;
          rufUm = welt.zeit + zwischen(k, WEG.naechsterRuf);
          k.melde({ art: 'alienDa' });
      }
    },
    handeln(k: Kontext, _sitz: number, aktion: Aktion): boolean {
      const { zeit, alien: { pflicht: p } } = k.welt;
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
