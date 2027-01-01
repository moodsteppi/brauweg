/**
 * Pannen und Reparieren: Hin und wieder geht im Haus etwas kaputt und stört das Alien, das Licht zum Beispiel. Es darf damit weitermachen;
 * heil wird es erst, wenn es selbst hinläuft (STATIONEN) und dort das Minispiel schafft oder WEG.hoechstens lang daran sitzt. Dabei steht es mit dem Rücken zum Haus und sieht
 * nichts, und die Menschen haben freie Bahn.
 *
 * Genauso macht es einen offenen Ausgang wieder zu: mit seiner Waffe in der Hand davor (waffen.ts), statt mit einer Panne. Sie bleibt in der Hand, bis er zu ist; bricht es ab,
 * trägt es sie weiter. Aufhören darf es dabei sofort, und wer nach WAFFE.hoechstens Sekunden noch zielt, hat getroffen.
 *
 * Stufen: geht (hockt sich davor, Hände leer) → weg (Minispiel) → kommt (dreht sich um) → wieder da, mit der Hand dort, wo es repariert hat.
 * Beim Anpfiff geht es gleich an die erste Reparatur, ohne dass etwas stört, und ist schon dort: Das ist der Vorsprung.
 * Aktionen: { art: 'reparieren', spiel } für eine Panne, vor der gerade die Hand ist, nicht mit jemandem in der Hand. { art: 'aufhoeren' }: Es
 *   lässt sie kaputt und dreht sich um, zum Beispiel, weil jemand ausbricht. { art: 'spiel', nr, zug }, nur in der Stufe `weg`. true heißt
 *   gewertet, auch als Fehler; false heißt ohne Wirkung: verbrauchte Nummer, gesperrt, zu schnell nach dem letzten guten Zug oder
 *   kein möglicher Zug.
 *   { art: 'zumachen' }: anlegen, mit der passenden Waffe vor ihrem offenen Ausgang.
 * Gibt es zwei Aliens, stört eine Panne beide, und eines repariert sie; vor derselben hocken nie beide. Beim Anpfiff hat jedes seine eigene Reparatur.
 * Schreibt: welt.pannen (auch streich.ts), alien.pflicht; mit `geht` leert es die Hand (alles, was sie vorhat oder hält).
 * Meldet: panne, behoben, zumachen, alienGeht, alienKommt, alienDa, spielZug, spielFertig.
 * Dass die Hand so lange nichts tut, steht in runde.ts, was das Alien so lange erfährt, in sicht.ts, und was es von einem schnellen Spiel
 * hat, in horchen.ts. Wie eine Panne stört (STOERT), wirkt dort, wo es hingehört: Licht und Spuren in sicht.ts, Pausen und Tempo in
 * alien-hand.ts, Horchen in horchen.ts, die Faust in schlag.ts.
 * Wann die nächste Panne kommt, bleibt als Merker hier und steht in keiner Sicht. Zahlen: WEG, PANNE, SPIEL.
 */
import { STATIONEN, ausgangOrt, klemme } from './arena.js';
import { stelleAb } from './dinge.js';
import { unterwegs } from './fehlstart.js';
import { lassFlitzer } from './flitzer.js';
import { startlochOffen } from './karton.js';
import { standVon } from './sicht.js';
import { fehlerUm, istSpaet, neueAufgabe, spielFertig, spielSchritt, spielZug, type Urteil } from './spiele/index.js';
import { streichLaeuft, vorOffenem, vorPanne, waffePasst } from './tun.js';
import type { Aktion, AlienteilFabrik, Kontext, Pannenart, Pflicht, PflichtStufe, Regelteil, SpielArt, Teilsicht } from './typen.js';
import { bisEnde } from './uhr.js';
import { lassWaffe, schliesse } from './waffen.js';
import { ALIEN, KNACKEN, PANNE, SPIEL, STOERT, VON_ALLEIN, WAFFE, WEG, istWaffenspiel } from './werte.js';

/** Zeiten laufen in Takten auf; ohne den Spielraum käme mancher Wechsel einen Takt zu spät. */
const EPS = 1e-6;
const zwischen = (k: Kontext, { von, bis }: { von: number; bis: number }): number => von + k.zufall() * (bis - von);

/** Alles aus der Hand. Mit jemandem darin fängt es gar nicht erst an. */
function haendeLeeren(k: Kontext): void {
  const a = k.welt.alien;
  stelleAb(k);
  lassFlitzer(k);
  if (!a.pflicht || !istWaffenspiel(a.pflicht.spiel)) lassWaffe(k);
  a.anlauf = a.griff = a.ablage = a.schlag = null;
}

export const pflicht: AlienteilFabrik = () => {
  // Wann und was als Nächstes kaputtgeht, gilt für alle zugleich.
  let panneUm = Infinity;
  /** Was zuletzt kaputtging, das Jüngste hinten. */
  let zuletzt: Pannenart[] = [];
  /** Das Licht geht in jeder Runde als Erstes oder Zweites aus: Daran versteht man die Pannen am schnellsten. So viele kommen noch davor. */
  let vorDemLicht = 0;

  function waehle(k: Kontext, aus: readonly Pannenart[]): Pannenart {
    const spiel = aus[Math.floor(k.zufall() * aus.length)]!;
    zuletzt = [...zuletzt, spiel].slice(-PANNE.andereDazwischen);
    return spiel;
  }
  function naechstePanne(k: Kontext): Pannenart | null {
    const frei = VON_ALLEIN.filter((s) => !zuletzt.includes(s));
    const licht = frei.filter((s) => STOERT[s] === 'dunkel'), aus = vorDemLicht-- === 0 && licht.length > 0 ? licht : frei;
    return aus.length === 0 ? null : waehle(k, aus);
  }
  /** Geht wieder etwas kaputt? Nur, wenn gerade alles heil ist und niemand repariert. */
  function pannen(k: Kontext): void {
    const { welt } = k;
    // Auch nicht, solange eine Sabotage läuft: Gleich ist ohnehin etwas kaputt.
    if (welt.zeit < panneUm - EPS || welt.aliens.some((a) => a.pflicht) || welt.pannen.length > 0 || streichLaeuft(welt)) return;
    panneUm = Infinity;
    // Zu spät in der Runde: Dann lohnt kein Weg mehr.
    const spiel = bisEnde(welt) < PANNE.keineVorEnde ? null : naechstePanne(k);
    if (!spiel) return;
    welt.pannen.push({ spiel, seit: welt.zeit });
    k.melde({ art: 'panne', spiel });
  }

  return (): Regelteil => {
    /** Der Vorsprung ist vorbei: Es war schon einmal zu Hause. */
    let warDa = false;
    /** So lange bleibt es dieses Mal mindestens weg. */
    let mindestens: number = WEG.mindestens;
    /** Und so lange höchstens: Wer bis dahin nicht fertig ist, hat es trotzdem geschafft. */
    let hoechstens: number = WEG.hoechstens;

    const stelle = (k: Kontext, p: Pflicht, stufe: PflichtStufe): void => { p.stufe = stufe; p.seit = k.welt.zeit; };

    /** `sofort`: Es ist schon dort, wie beim Anpfiff. Hinhocken muss es sich auch dann erst: So lange fliegt seine Kamera hin. */
    function losgehen(k: Kontext, spiel: SpielArt, sofort: boolean, durchgang?: number): void {
      const { welt } = k, a = welt.alien, ort = STATIONEN[spiel];
      // Erst die Stufe, dann die Hände: Was jetzt herunterfällt, sieht das Alien schon nicht mehr.
      const p: Pflicht = { stufe: 'geht', spiel, seit: welt.zeit, aufgabe: null, nr: 0, zugUm: welt.zeit, gesperrtBis: 0, fertigUm: null, stand: welt.menschen.map(standVon), startloch: startlochOffen(welt.durchgaenge) };
      a.pflicht = p;
      haendeLeeren(k);
      a.handZiel = { ...ort };
      if (sofort) a.hand = { ...ort, y: ALIEN.schweben }; else k.melde(durchgang === undefined ? { art: 'alienGeht' } : { art: 'zumachen', durchgang, ...ausgangOrt(durchgang) });
    }
    function beginneSpiel(k: Kontext, p: Pflicht): void {
      stelle(k, p, 'weg');
      p.zugUm = k.welt.zeit;
      p.aufgabe = neueAufgabe(p.spiel, k.zufall, k.welt.zeit);
    }

    function umdrehen(k: Kontext, p: Pflicht): void {
      mindestens = WEG.mindestens;
      hoechstens = WEG.hoechstens;
      stelle(k, p, 'kommt');
      p.aufgabe = null;
      k.melde({ art: 'alienKommt' });
    }

    /** `um`: bis zu dieser Zeit ist gerechnet. */
    function werten(k: Kontext, p: Pflicht, urteil: Urteil, um: number): void {
      const { welt } = k, { zeit } = welt;
      // Ab dem Fehler, nicht ab jetzt: Teller und Bücher laufen sonst schon weiter, während noch kein Finger zählt.
      if (urteil === 'falsch') p.gesperrtBis = fehlerUm(p.aufgabe!, um) + WEG.sperre;
      if (urteil === 'gut') p.zugUm = zeit;
      if (urteil === 'gut' || urteil === 'falsch') k.melde({ art: 'spielZug', gut: urteil === 'gut', ...(istWaffenspiel(p.spiel) && { waffe: true as const }) });
      // Ein Druck auf den Ausknopf ist schnell getan, und sonst nichts: Dafür gibt es auch kein Horchen zur Belohnung.
      const knopf = p.spiel === 'fernseher';
      if (!p.aufgabe || p.fertigUm !== null || !spielFertig(p.aufgabe) || (!knopf && zeit - p.seit < WEG.schnellstens)) return;
      geschafft(k, p, !knopf && !istWaffenspiel(p.spiel) && zeit - p.seit < WEG.schnell - EPS);
    }
    function geschafft(k: Kontext, p: Pflicht, schnell: boolean): void {
      const { welt } = k;
      p.fertigUm = welt.zeit;
      k.melde({ art: 'spielFertig', schnell });
      // Zu ist der Ausgang im nächsten Takt, siehe schritt().
      if (istWaffenspiel(p.spiel)) return;
      if (!welt.pannen.some((e) => e.spiel === p.spiel)) return;
      welt.pannen = welt.pannen.filter((e) => e.spiel !== p.spiel);
      k.melde({ art: 'behoben', spiel: p.spiel });
    }

    return {
      name: 'pflicht',
      start(k: Kontext): void {
        const beginn = waehle(k, VON_ALLEIN.filter((s) => STOERT[s] !== 'dunkel' && !zuletzt.includes(s)));
        vorDemLicht = k.zufall() < 0.6 ? 0 : 1;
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
            if (p.aufgabe && p.fertigUm === null) { const bis = welt.zeit - (istSpaet(p.spiel) ? KNACKEN.leitung : 0); werten(k, p, spielSchritt(p.aufgabe, bis), bis); }
            if (p.fertigUm === null && vorbei >= (istWaffenspiel(p.spiel) ? WAFFE.hoechstens : hoechstens)) geschafft(k, p, false);
            if (istWaffenspiel(p.spiel)) {
              if (p.fertigUm === null || vorbei < WAFFE.mindestens) return;
              // Solange sie noch in der Hand ist, ist er offen.
              if (a.waffe) { p.fertigUm = welt.zeit; schliesse(k); } else if (welt.zeit - p.fertigUm >= WAFFE.danach - EPS) umdrehen(k, p);
              return;
            }
            if (p.fertigUm === null || (p.spiel === 'fernseher' ? welt.zeit - p.fertigUm < WEG.knopf - EPS : vorbei < mindestens)) return;
            umdrehen(k, p);
            return;
          case 'kommt':
            if (vorbei < WEG.dauer.kommt) return;
            a.pflicht = null;
            k.melde({ art: 'alienDa' });
            // Einen Ausgang hat es zugemacht oder nicht: Wann wieder etwas kaputtgeht, ändert das nicht.
            if (istWaffenspiel(p.spiel)) return;
            // Immer neu ab jetzt: Hat es eben den Streich eines Menschen behoben, hat es genauso lange Ruhe wie nach einer eigenen Panne.
            panneUm = welt.zeit + zwischen(k, warDa ? PANNE.naechste : PANNE.erste);
            warDa = true;
        }
      },
      handeln(k: Kontext, _sitz: number, aktion: Aktion): boolean {
        const { zeit, alien: { pflicht: p } } = k.welt;
        if (aktion.art === 'reparieren') {
          const { alien, aliens, pannen: da } = k.welt, panne = da.find((e) => e.spiel === aktion.spiel);
          if (p || alien.traegt || !panne || aliens.some((a) => a.pflicht?.spiel === aktion.spiel) || vorPanne({ hand: alien.hand, pannen: [panne] }) === null) return false;
          // Solange das Schiff herumfliegt, ist sein Motor nicht zu fassen.
          if (aktion.spiel === 'motor' && unterwegs(k.welt.flieger, zeit)) return false;
          losgehen(k, aktion.spiel, false);
          return true;
        }
        if (aktion.art === 'zumachen') {
          const { alien, durchgaenge, flieger } = k.welt, nr = p || !alien.waffe ? null : vorOffenem({ hand: alien.hand, durchgaenge, flieger });
          if (nr === null || !waffePasst(alien.waffe!.art, nr)) return false;
          losgehen(k, alien.waffe!.art, false, nr);
          return true;
        }
        if (aktion.art === 'aufhoeren') {
          if (p?.stufe !== 'weg' || p.fertigUm !== null || mindestens === WEG.vorsprung || (!istWaffenspiel(p.spiel) && zeit - p.seit < WEG.aufhoeren - EPS)) return false;
          umdrehen(k, p);
          return true;
        }
        if (aktion.art !== 'spiel' || !p?.aufgabe || p.fertigUm !== null || aktion.nr <= p.nr) return false;
        // Auch ein abgewiesener Zug verbraucht seine Nummer: Das Gerät zählt einfach weiter und muss nichts nachfragen.
        p.nr = aktion.nr;
        if (zeit < p.gesperrtBis - EPS || zeit - p.zugUm < SPIEL[p.spiel].abstand - EPS) return false;
        const { zug } = aktion, um = 'um' in zug ? klemme(zug.um, zeit - KNACKEN.leitung, zeit) : zeit, urteil = spielZug(p.aufgabe, zug, um);
        werten(k, p, urteil, um);
        return urteil !== 'nichts';
      },
      sicht(_k: Kontext): Teilsicht | null { return null; },
    };
  };
};
