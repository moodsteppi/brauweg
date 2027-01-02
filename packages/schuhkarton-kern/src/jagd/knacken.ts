/**
 * Knacken: Wer an einem Kästchen oder einem verriegelten Ausgang arbeitet, spielt dabei kurze Geschicklichkeitsspiele.
 *
 * Aktionen: { art: 'knack', nr, zug }, solange die eigene Figur knackt. true heißt gewertet, auch als Fehler; false heißt
 *   ohne Wirkung: verbrauchte Nummer, gesperrt oder kein möglicher Zug. { art: 'lassen' }: Er nimmt die Finger davon und ist im selben
 *   Augenblick still (horchen.ts). Weiter geht es mit { art: 'tun' }.
 * Schreibt: Mensch.knack (anlegen, austauschen, leeren) und den Fortschritt (Riegelstand.auf, fortschritt). Was daraus folgt, entscheiden kasten.ts
 *   und durchgang.ts. Jede Person hat ihre eigene Aufgabe, was jeder schafft, zählt zusammen. Was geschafft ist, bleibt auch, wenn alle weglaufen.
 * Welches Spiel: am selben Kästchen oder Ausgang für dieselbe Person keines zweimal, und lieber eines, das lange nicht dran war. Wer
 *   weggeht und wiederkommt, bekommt dasselbe noch einmal, sonst würfelte man sich so ein leichtes.
 * Das letzte Schloss am Damm im Wildgarten ist immer die Kurbel. Wird jemand dabei zu langsam, quietscht sie, und das Alien hört es (laerm); verloren geht nichts, und gesperrt ist auch nichts.
 * Am Wurmloch ist es ebenso der Sternring (marken); sitzt er falsch, summt er, und auch das hört das Alien.
 * Schreibt dafür auch welt.damm.quietschUm und Mensch.lautBis.
 * Schreibt auch Mensch.tutAn/zustand (beim Ablassen). Meldet: knackZug, riegel, scheppern; am Terrarium meldet terrarium.ts, was danebengeht. Zahlen: KNACK, KNACKEN, KNACKSPIELE.
 */
import { DURCHGAENGE, klemme } from './arena.js';
import { laermt } from './krach.js';
import { istKurbel, istRing } from './tun.js';
import { anteil, fehlerZeit, knackSchritt, knackZug, neueKnackaufgabe, type Knackurteil } from './knack/index.js';
import { amWerk } from './horchen.js';
import { siehtMensch } from './sicht.js';
import type { Aktion, KnackArt, Kontext, KurbelAufgabe, MarkenAufgabe, Mensch, MenschId, Riegelstand, RegelteilFabrik, Teilsicht, TunZiel, Welt } from './typen.js';
import { danebengegangen } from './terrarium.js';
import { menschAnSitz, nurKreatur } from './welt.js';
import { KNACKEN, KNACKSPIELE, KRACH, TERRARIUMSPIELE } from './werte.js';

/** Gegen die Rundung aufgelaufener Schritte. */
const EPS = 1e-9;
/** Aus so vielen, die am längsten nicht dran waren, wird gelost. */
const AUSWAHL = 3;

const standVon = (welt: Welt, ziel: TunZiel): Riegelstand => (ziel.art === 'pflanze' ? welt.pflanze : ziel.art === 'terrarium' ? welt.terrarium : (ziel.art === 'kasten' ? welt.kaesten : welt.durchgaenge)[ziel.nr]!);
export const amKnacken = (f: Mensch): boolean => f.tutAn !== null && amWerk(f.zustand);

export const knacken: RegelteilFabrik = () => {
  /** Welches Spiel jemand an welchem Riegel hatte, und wann welches zuletzt dran war (laufende Nummer). */
  const hatte = new Map<string, KnackArt>(), zuletzt = new Map<string, number>();
  let laufend = 0;

  function artFuer(k: Kontext, wer: MenschId, ziel: TunZiel): KnackArt {
    if (ziel.art === 'pflanze') return 'giessen';
    const { auf } = standVon(k.welt, ziel);
    // Am Terrarium steht die Reihenfolge fest: Durch das Loch in der Scheibe kommt man erst an den Riegel und dann an den Deckel.
    if (ziel.art === 'terrarium') return TERRARIUMSPIELE[auf]!;
    if (ziel.art === 'ausgang' && istKurbel(k.welt.durchgaenge[ziel.nr]!)) return 'kurbeln';
    if (ziel.art === 'ausgang' && istRing(k.welt.durchgaenge[ziel.nr]!)) return 'marken';
    const bretter = ziel.art === 'ausgang' && DURCHGAENGE[ziel.nr]!.art === 'bretterloch';
    const hier = `${wer} ${ziel.art} ${ziel.nr} `, riegel = `${hier}${auf}`, schon = hatte.get(riegel);
    if (schon) return schon;
    const war = new Set([...hatte].filter(([r]) => r.startsWith(hier)).map(([, art]) => art)), um = (art: KnackArt): number => zuletzt.get(`${wer} ${art}`) ?? 0;
    // An der Grabung sind es mehr Schlösser als Spiele: Waren alle dran, geht es von vorn los, nur nicht gleich mit dem letzten.
    const neue = KNACKSPIELE.filter((art) => !war.has(art)), lange = (neue.length > 0 ? neue : KNACKSPIELE.filter((art) => art !== hatte.get(`${hier}${auf - 1}`))).sort((a, b) => um(a) - um(b));
    // Erst alles, was noch nie dran war: So hat jeder alle Spiele gesehen, bevor sich eines wiederholt.
    const nie = lange.filter((art) => um(art) === 0), aus = nie.length > 0 ? nie : lange.slice(0, AUSWAHL), gelost = aus[Math.floor(k.zufall() * aus.length)]!;
    // An den Brettern vor der Garage wird zuerst abgerissen, was man sieht.
    const art: KnackArt = bretter && auf === 0 ? 'latten' : gelost;
    hatte.set(riegel, art);
    zuletzt.set(`${wer} ${art}`, ++laufend);
    return art;
  }

  /** Rechnet dem Riegel an, was seit dem letzten Mal dazukam. */
  function verbuche(k: Kontext, f: Mensch): void {
    const { welt } = k, knack = f.knack!, ziel = f.tutAn!, soll = Math.min(anteil(knack.aufgabe), (welt.zeit - knack.seit) / KNACKEN.mindestens), dazu = soll - knack.gezaehlt;
    if (dazu <= 0) return;
    knack.gezaehlt = soll;
    const s = standVon(welt, ziel);
    // Hat eben jemand anders diesen Riegel geöffnet, gehört die Arbeit nicht zum nächsten.
    if (s.auf !== knack.riegel) return;
    s.fortschritt += dazu;
    if (s.fortschritt < 1 - EPS) return;
    s.auf++;
    s.fortschritt = 0;
    k.melde({ art: 'riegel', mensch: f.id, rest: s.riegel - s.auf, x: f.x, y: f.y, z: f.z });
  }

  /** Ein Stück der Aufgabe ist wieder verloren, also zählt es auch am Riegel nicht mehr. */
  function verliere(k: Kontext, f: Mensch): void {
    const knack = f.knack!, s = standVon(k.welt, f.tutAn!), noch = anteil(knack.aufgabe);
    if (s.auf === knack.riegel) s.fortschritt = Math.max(0, s.fortschritt - Math.max(0, knack.gezaehlt - noch));
    knack.gezaehlt = Math.min(knack.gezaehlt, noch);
  }
  /** Die Kurbel quietscht durch den ganzen Garten. Ob es ein Alien hörte, erfährt, wer dreht: am Ohr auf seinem Bildschirm. */
  function quietsche(k: Kontext, f: Mensch, a: KurbelAufgabe): void {
    k.welt.damm.quietschUm = a.quietschUm;
    f.lautBis = Math.max(f.lautBis, k.welt.zeit + KRACH.laut);
    if (laermt(k, f)) a.gehoertUm = a.quietschUm;
  }

  /** Der Sternring summt auf seiner Scheibe, und die Scheibe summt mit. */
  function summe(k: Kontext, f: Mensch, a: MarkenAufgabe): void {
    f.lautBis = Math.max(f.lautBis, k.welt.zeit + KRACH.laut);
    if (laermt(k, f)) a.gehoertUm = a.summtUm;
  }

  /** `um`: bis zu dieser Zeit ist gerechnet. */
  function werten(k: Kontext, f: Mensch, urteil: Knackurteil, um: number): void {
    if (urteil === 'gut' || urteil === 'falsch') k.melde({ art: 'knackZug', mensch: f.id, gut: urteil === 'gut', x: f.x, y: f.y, z: f.z });
    if (urteil === 'falsch') {
      // Ab dem Fehler, nicht ab jetzt: Der Server erfährt ihn später, und an der Wippe rutschte der Schlüssel dann schon wieder, während noch kein Daumen zählt.
      const knack = f.knack!, { aufgabe } = knack;
      knack.gesperrtBis = fehlerZeit(aufgabe, um) + KNACKEN.sperre;
      if (aufgabe.art === 'schnitt' || aufgabe.art === 'haken' || aufgabe.art === 'gloeckchen') {
        verliere(k, f);
        danebengegangen(k, f, aufgabe.art);
      } else if (!nurKreatur(k.welt) && !siehtMensch(k.welt, f)) k.melde({ art: 'scheppern' });
    }
    if (urteil === 'laut' && f.knack!.aufgabe.art === 'kurbeln') quietsche(k, f, f.knack!.aufgabe);
    if (urteil === 'laut' && f.knack!.aufgabe.art === 'marken') summe(k, f, f.knack!.aufgabe);
    verbuche(k, f);
  }

  return {
    name: 'knacken',
    start(_k: Kontext): void {},
    schritt(k: Kontext, _dt: number): void {
      const { welt } = k;
      for (const f of welt.menschen) {
        if (!amKnacken(f)) { f.knack = null; continue; }
        const ziel = f.tutAn!, { auf: riegel, riegel: alle } = standVon(welt, ziel);
        // Der letzte ist auf, gleich danach springt alles auf: Dafür kommt kein Spiel mehr.
        if (riegel >= alle) { f.knack = null; continue; }
        if (!f.knack || f.knack.riegel !== riegel) {
          // Die Nummer zählt weiter: Ein Zug für die alte Aufgabe, der noch unterwegs war, ist damit verbraucht.
          f.knack = {
            aufgabe: neueKnackaufgabe(artFuer(k, f.id, ziel), k.zufall, welt.zeit), nr: f.knack?.nr ?? 0, gesperrtBis: f.knack?.gesperrtBis ?? 0, riegel, seit: welt.zeit, gezaehlt: 0,
          };
        }
        const bis = welt.zeit - KNACKEN.leitung;
        werten(k, f, knackSchritt(f.knack.aufgabe, bis), bis);
      }
    },
    handeln(k: Kontext, sitz: number, aktion: Aktion): boolean {
      const { welt } = k, f = menschAnSitz(welt, sitz);
      if (aktion.art === 'lassen') {
        if (!f || !amKnacken(f)) return false;
        f.tutAn = f.knack = null;
        f.zustand = 'steht';
        return true;
      }
      if (aktion.art !== 'knack' || !f?.knack || !amKnacken(f) || aktion.nr <= f.knack.nr) return false;
      const { zug } = aktion;
      // Auch ein abgewiesener Zug verbraucht seine Nummer: Das Gerät zählt einfach weiter und muss nichts nachfragen.
      f.knack.nr = aktion.nr;
      if (welt.zeit < f.knack.gesperrtBis - EPS) return false;
      const um = klemme(zug.um, welt.zeit - KNACKEN.leitung, welt.zeit), urteil = knackZug(f.knack.aufgabe, zug, um);
      werten(k, f, urteil, um);
      return urteil !== 'nichts';
    },
    sicht(_k: Kontext): Teilsicht | null { return null; },
  };
};
