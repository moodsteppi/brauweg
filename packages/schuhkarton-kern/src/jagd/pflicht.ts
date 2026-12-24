/**
 * Das Alien muss weg: Immer wieder ruft etwas im Haus, es steht auf, erledigt ein Minispiel und kommt zurück. So lange sieht es
 * die Arena nicht, und die Menschen haben freie Bahn.
 *
 * Stufen: ruf (es hört, was los ist) → geht (Hände leer, die Arena ist schon weg) → weg (Minispiel) → kommt → wieder da.
 * Aktionen: { art: 'spiel', nr, zug }, nur in der Stufe `weg`. true heißt gewertet, auch als Fehler; false heißt ohne Wirkung:
 *   verbrauchte Nummer, gesperrt, zu schnell nach dem letzten guten Zug oder kein möglicher Zug.
 * Schreibt: alien.pflicht; mit `geht` leert es die Hand (alien.handZiel, greift, anlauf, traegt, reisst, klopft, Wagen.gehoben,
 *   Bauwerk.wackelt, die getragene Figur) und zieht sie aus der Arena; alien.klopfPause, wenn das Spiel schnell fertig war.
 * Meldet: alienRuf, alienGeht, alienKommt, alienDa, spielZug, spielFertig, entwischt.
 * Dass Hand, Klopfen und Schütteln so lange nichts tun, steht in runde.ts, was das Alien so lange erfährt, in sicht.ts.
 * Wann der nächste Ruf kommt, bleibt als Merker hier und steht in keiner Sicht. Zahlen: WEG, SPIEL.
 */
import { HANDSTART, TISCH } from './arena.js';
import { fallenLassen } from './bewegung.js';
import { freieStelle } from './glas.js';
import { standVon } from './sicht.js';
import { neueAufgabe, spielFertig, spielSchritt, spielZug, type Urteil } from './spiele/index.js';
import type { Aktion, Kontext, Pflicht, PflichtStufe, RegelteilFabrik, SpielArt, Teilsicht } from './typen.js';
import { loesen, menschVon } from './welt.js';
import { SPIEL, SPIELE, WEG } from './werte.js';

/** Zeiten laufen in Takten auf; ohne den Spielraum käme mancher Wechsel einen Takt zu spät. */
const EPS = 1e-6;
const zwischen = (k: Kontext, { von, bis }: { von: number; bis: number }): number => von + k.zufall() * (bis - von);

/** Alles aus der Hand. Die Figur fällt dort, wo sie gerade hängt; ist die Hand in einer Wand oder über dem Tisch, an der nächsten freien Stelle. */
function haendeLeeren(k: Kontext): void {
  const { welt } = k, a = welt.alien;
  if (a.traegt?.art === 'mensch') {
    const f = menschVon(welt, a.traegt.id);
    if (f) {
      loesen(f);
      Object.assign(f, freieStelle(welt, f));
      fallenLassen(f);
      f.zappeln = 0;
      k.melde({ art: 'entwischt', mensch: f.id, grund: 'losgelassen', x: f.x, y: f.y, z: f.z });
    }
  } else if (a.traegt) {
    const wagen = welt.nachschub.zug.wagen[a.traegt.nr];
    if (wagen) wagen.gehoben = false;
  }
  const bauwerk = a.reisst && welt.bauwerke.find((b) => b.id === a.reisst!.bauwerk);
  if (bauwerk) bauwerk.wackelt = 0;
  a.traegt = a.reisst = a.anlauf = a.klopft = null;
  a.greift = false;
  // Weg von der Arena: Sonst löste die leere Hand noch eine Blinklampe aus oder lauerte an einem Glas.
  a.handZiel = { x: HANDSTART.x, z: TISCH.z1 };
}

export const pflicht: RegelteilFabrik = () => {
  let rufUm = Infinity;
  let zuletzt: SpielArt | null = null;

  const stelle = (k: Kontext, p: Pflicht, stufe: PflichtStufe): void => { p.stufe = stufe; p.seit = k.welt.zeit; };

  function rufen(k: Kontext): void {
    const { welt } = k;
    // Zu spät in der Runde: Dann kommt keiner mehr, auch nicht nach einem Schütteln, auf das der Ruf warten musste.
    if (welt.uhr.rest < WEG.keinRufVorEnde) { rufUm = Infinity; return; }
    if (welt.alien.schuettelt) return;
    const wahl = SPIELE.filter((s) => s !== zuletzt), spiel = wahl[Math.floor(k.zufall() * wahl.length)]!;
    zuletzt = spiel;
    welt.alien.pflicht = { stufe: 'ruf', spiel, seit: welt.zeit, aufgabe: null, nr: 0, zugUm: welt.zeit, gesperrtBis: 0, fertigUm: null, stand: [] };
    k.melde({ art: 'alienRuf', spiel });
  }

  function werten(k: Kontext, p: Pflicht, urteil: Urteil): void {
    const { zeit, alien } = k.welt;
    if (urteil === 'falsch') p.gesperrtBis = zeit + WEG.sperre;
    if (urteil === 'gut') p.zugUm = zeit;
    if (urteil === 'gut' || urteil === 'falsch') k.melde({ art: 'spielZug', gut: urteil === 'gut' });
    if (!p.aufgabe || p.fertigUm !== null || !spielFertig(p.aufgabe)) return;
    p.fertigUm = zeit;
    const schnell = zeit - p.seit < WEG.schnell - EPS;
    if (schnell) alien.klopfPause = 0;
    k.melde({ art: 'spielFertig', schnell });
  }

  return {
    name: 'pflicht',
    start(k: Kontext): void { rufUm = zwischen(k, WEG.ersterRuf); },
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
          stelle(k, p, 'weg');
          p.zugUm = welt.zeit;
          p.aufgabe = neueAufgabe(p.spiel, k.zufall, welt.zeit);
          return;
        case 'weg':
          if (p.aufgabe && p.fertigUm === null) werten(k, p, spielSchritt(p.aufgabe, welt.zeit));
          if (vorbei < (p.fertigUm === null ? WEG.hoechstens : WEG.mindestens)) return;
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
