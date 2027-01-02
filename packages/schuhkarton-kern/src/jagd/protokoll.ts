/**
 * Was über die Leitung /ws/schuhkarton geht. Der Server glaubt dem Gerät nichts außer dem Knopfdruck: `leseAktion` prüft jede
 * Aktion auf Form und Wertebereich, `rolleVon` sagt, wer sie auslösen darf.
 */
import { klemme } from './arena.js';
import { aufsGelaende } from './grund.js';
import { leseKnackMehr } from './knack/leitung.js';
import { STAPELUNGEN } from './knack/latten.js';
import { ROHRE } from './spiele/rohr.js';
import type { Aktion, AlienAktion, KnackZug, Rolle, Seite, Sicht, SkinId, SpielZug } from './typen.js';
import type { Aenderung } from './sichtpost.js';
import { KNACK, KNACKFELD, TERRARIUMFELD, SPIEL, SPIELE, WAFFENSPIELE, aliensFuer } from './werte.js';

export { Sichtsender, sichtErgaenzen } from './sichtpost.js';

/**
 * Bei jeder Änderung hochzählen, die ein altes Gerät nicht versteht. Der Server weist eine andere Version mit einer Meldung
 * ab, statt Unsinn zu rechnen. 1 war das Spiel mit Tag und Nacht, 2 das Bauen im Schuhkarton, 3 das Haus mit fünf Zimmern,
 * 4 das eine offene Haus, 5 das Riesenhaus mit Faust, Pannen und einzelnen Griffen, 6 Horchen, bunte Spuren und die neuen Minispiele,
 * 7 Tunnel zum Laufen, der Garten vor dem Haus und das Spiel im Glas, 8 Klettern, Krachmacher, Streiche und Reparieren vor Ort,
 * 9 sieben Ausgänge, die man erst finden muss, und Werkzeug dafür, 10 der Satz in ein Versteck und heraus, 11 fünf Menschen, ein Loch neben
 * jedem Glas und Ziehen beim Klettern, 12 die Mehrheit entscheidet, 13 vom Riegel ablassen, 14 Klettern im Haus, Kästchen und Werkzeug auch oben,
 * 15 der Schuhkarton statt des kleinen Hauses und der Gläser, der Fangkreis, 16 die Leiter im Schuhkarton, und oben läuft man ohne
 * Knopf hinaus, Zappeln im Takt, 17 drei Farben für die Ausgänge, Werkzeug ansetzen und Schlösser knacken in beliebiger Reihenfolge,
 * 18 Ziehen im Takt auf der Leiter, 19 Zurücklaufen lässt beim Klettern los, und von einer Kante springt man hinunter,
 * 20 das Alien kann Menschen schleudern, und jeder sucht sich seine Figur aus: Skins in Lobby und Sitzen,
 * 21 Deckung hinter Möbeln und das Labyrinth im Kleiderschrank, 22 über einem Loch im Boden ist kein Boden
 * mehr, und durch die Wände führen Rohre, 23 Sabotagen laufen als Maschinen ab: Laser, Dominosteine, Aufziehauto, 24 zum Knacken gibt es
 * Trennen, Entwirren und die Welle, und wer geschleudert wurde, tippt sich auf die Beine, 25 der gegrabene Ausgang mit der Schaufel, und im
 * Garten stehen Bäume und Sträucher, 26 bis zu acht Plätze und ab sechs davon zwei Aliens,
 * 27 der Flitzer, 28 die Dominosteine locken das Alien an, statt etwas kaputt zu machen, 29 die Garage mit dem Raumschiff, seinem Motor, dem
 * vernagelten Loch, der Rutsche und dem Dach zum Aufklappen,
 * 30 fünf weitere Figuren: Wer sie nicht kennt, könnte sie nicht zeichnen,
 * 31 fünf neue Spiele zum Knacken: Kippkasten, Echo, Halbieren, Schatten und Käfer,
 * 32 das Bad mit Wanne, Schwimmen und dem Weg durchs Klo, und unter der Wanne die Tropfstadt,
 * 33 der Garten mit hohem Gras, Büschen und Gängen durch dicke Hecken, in denen das Alien niemanden sieht, und wo jemand ausbricht, weiß es nur noch zwei Sekunden lang,
 * 34 die Pflanze auf der Fensterbank, die man gießt, und die Post in der Haustür,
 * 35 das Labyrinth unter dem Bett, und jeder Takt in der Hand ist anders lang; ein altes Gerät zeigte den Ring im falschen Augenblick,
 * 37 der Weg durch die Luft: Hakenkanone, Seil, Papierflugzeug und Loch im Rolltor, dazu das Steigrohr und der harte Aufprall (36 gab es nie),
 * 38 die Waffen, mit denen das Alien offene Ausgänge wieder zumacht, und das Terrarium mit der Kreatur: Solange sie draußen ist, hört das Alien nur sie,
 * 39 Tropfstadt eng unter dem Becken, und hinein läuft man ohne Durchgang: Ein altes Gerät stieße sich dort an Wänden, die es nicht mehr gibt. Dazu der Tanz des Churros, die Blätter an der Wanne, die Kaugummikanone, das Kleben an der Wand und das Startloch im Schuhkarton,
 * 40 die Kreatur aus dem Terrarium bleibt frei, bis ein Alien sie fängt: Die Lage „müde“ gibt es nicht mehr,
 * 41 mit dem Flitzer durch die Katzenklappe und über die Autostrecke: Ein altes Gerät führe gegen die Haustür und durch die Kiesel hindurch,
 * 41 der Farbeimer in der Garage: ein neuer Durchgang vom Rohr hinauf auf sein Brett, sein Stand in der Sicht, bunte Spuren, und in der Farbe rutscht man: Ein altes Gerät liefe dort anders als der Server,
 * 41 der Wildgarten hinter dem Bad mit Kippfenster, Fluss und Riesenbaum, drei Ausgängen, die gleich ganz hinausführen, dem Damm zum Aufkurbeln und drei neuen Waffen,
 * 41 der offene Gang zwischen Bad und Garage: Ein altes Gerät stieße sich dort an zwei Wänden und ließe jeden vor der Tür zappeln,
 * 41 Reiten auf der Kreatur: eine neue Lage der Figur, ihr Weg an der Wand und eigene Nummern für die Ausgänge zu zweit,
 * 42 die Aufgaben am Terrarium verzeihen mehr, und neben dem Gang zum Bad steht eine Wand: Ein altes Gerät finge nach einem Fehler von vorn an, wo der Server weitermacht.
 * 43 durch alles, was offen steht, läuft man einfach hindurch: Ein altes Gerät bliebe davor stehen und böte einen Knopf an, der nichts mehr bewirkt.
 * 44 der Spinnentunnel zwischen Bad und Garage, der Heizraum mit eigener Tür und der Kessel, der überheizt: Ein altes Gerät liefe durch Wände und stieße sich, wo keine mehr sind,
 * 44 am Damm wird nur noch schnell gekurbelt: Ein altes Gerät wartete auf Wellen, die es nicht mehr gibt, und schickte Züge ohne Stand.
 * 45 das Lasernetz im Spinnentunnel: Ein altes Gerät liefe einfach hindurch, wo der Server ihn vor jeder Ebene anhält.
 * 46 das große Aquarium zum Schwimmen mit Fischen, Quallen und dem Ausgang durch den Filter: Ein altes Gerät ginge darin zu Fuß und kennte weder Ausgang noch Waffe dazu.
 * 47 die Terrarien stehen auf Tischen, und die Kreatur wartet erst darauf: Ein altes Gerät stieße sich am Glas, wo jetzt der Platz unter dem Tisch ist.
 * 48 das Wurmloch am kleinen Planeten, mit Sternring, eigener Farbe und der Waffe dagegen: Ein altes Gerät kennte weder Ausgang noch Farbe und hielte jeden an der Scheibe an, der schon hindurch ist.
 * 49 die Inkursion am kleinen Planeten, eine Sabotage mit eigenem Minispiel am Zeitring: Ein altes Gerät kennte weder den Hebel noch das Spiel.
 */
export { PROTOKOLL } from './fassung.js';
export const PFAD = '/ws/schuhkarton';
/** Raumcode: ohne 0, 1, I, L, O und U, weil Codes vorgelesen und abgetippt werden. */
export const CODE_ZEICHEN = '23456789ABCDEFGHJKMNPQRSTVWXYZ';
export const CODE_LAENGE = 6;
export const CODE_MUSTER = new RegExp(`^[${CODE_ZEICHEN}]{${CODE_LAENGE}}$`);
export const SCHLUESSEL_MUSTER = /^[a-f0-9]{48}$/;
/** Gruppe der Startseite und Nummer ihres Starts: gleiche Kennung, gleicher Raum. Nur die Mitglieder kennen sie. */
export const GRUPPE_MUSTER = /^[a-f0-9-]{36}\.\d{1,9}$/;
export const NAME_LAENGE = 20;

export type Plaetze = 2 | 3 | 4 | 5 | 6 | 7 | 8;
/** So viele Plätze lassen sich einstellen, und so viele hat ein neuer Raum. */
export const PLAETZE: readonly Plaetze[] = [2, 3, 4, 5, 6, 7, 8];
export const PLAETZE_VORGABE: Plaetze = 4;
/** Wer ein Alien spielt: ein Teilnehmer (seine Kennung) oder ein Bot. */
export type AlienWahl = 'bot' | (string & {});
/**
 * Passt diese Wahl in den Raum? Höchstens so viele, wie es Aliens gibt (aliensFuer in werte.ts), niemand zweimal und nicht mehr Bots, als Plätze
 * frei sind. Wer fehlt, wird ausgelost; ganz leer heißt: alle.
 */
export const passtAlienWahl = (wahl: readonly AlienWahl[], leute: readonly { id: string }[], plaetze: number): boolean => {
  const personen = wahl.filter((w) => w !== 'bot');
  return wahl.length <= aliensFuer(plaetze) && new Set(personen).size === personen.length && personen.every((w) => leute.some((p) => p.id === w))
    && wahl.length - personen.length <= plaetze - leute.length;
};

/** Wer hereinkommt, wünscht sich `skin`; ist die Figur vergeben oder fehlt der Wunsch, gibt es die nächste freie. */
export type AnServer =
  | { t: 'neu'; v: number; name: string; plaetze: Plaetze; skin?: SkinId }
  | { t: 'beitreten'; v: number; name: string; code: string; skin?: SkinId }
  /** Mit der Gruppe von der Startseite: Wer zuerst da ist, macht den Raum auf; `chef` führt die Gruppe und wird Gastgeber. */
  | { t: 'gruppe'; v: number; name: string; gruppe: string; chef: boolean; skin?: SkinId }
  /** Wiederkommen auf den eigenen Platz. */
  | { t: 'weiter'; v: number; code: string; schluessel: string }
  | { t: 'plaetze'; plaetze: Plaetze }
  /** Immer die ganze Wahl, nicht nur, was dazukam. */
  | { t: 'aliens'; wer: readonly AlienWahl[] }
  /** Die eigene Figur, für jeden im Raum und nicht nur den Gastgeber. Nur im Warteraum. */
  | { t: 'skin'; skin: SkinId }
  | { t: 'start' }
  /** Nach dem Ende zurück in die Lobby, mit denselben Leuten. */
  | { t: 'nochmal' }
  | { t: 'verlassen' }
  | { t: 'tun'; a: Aktion }
  | { t: 'ping'; z: number };

/** `skin` gehört der Person, auch solange sie das Alien ist. */
export interface LobbyPlatz { id: string; name: string; da: boolean; skin: SkinId }
export interface Lobby {
  code: string;
  ich: string;
  gastgeber: string;
  plaetze: Plaetze;
  /** Wen der Gastgeber dafür ausgesucht hat, siehe passtAlienWahl. */
  aliens: readonly AlienWahl[];
  leute: LobbyPlatz[];
  /** Was für die Bots übrig bleibt, je freiem Platz eine Figur. */
  bots: SkinId[];
  laeuft: boolean;
}

/** Warum etwas nicht geht. Den Text dazu hat das Gerät, in seiner Sprache. */
export type Fehlergrund =
  | 'version' | 'raumFehlt' | 'voll' | 'laeuftSchon' | 'platzWeg' | 'besetzt' | 'ungueltig'
  | 'geschlossen' | 'nurGastgeber' | 'zuVieleLeute' | 'skinVergeben';

export type AnClient =
  | { t: 'zugang'; code: string; schluessel: string; ich: string }
  | { t: 'lobby'; lobby: Lobby }
  /** Die ganze Sicht oder nur, worin sie von der erwarteten abweicht; siehe sichtpost.ts. */
  | { t: 'sicht'; voll: true; s: Sicht }
  | { t: 'sicht'; voll?: false; s: { [feld: string]: Aenderung } }
  | { t: 'pong'; z: number }
  /** fatal: Der Platz ist weg, das Gerät geht zurück zum Eingang und verbindet nicht neu. */
  | { t: 'fehler'; grund: Fehlergrund; fatal: boolean };

/** Schließgrund, wenn dieselbe Person auf einem anderen Gerät oder Reiter weiterspielt: nicht neu verbinden. */
export const ERSETZT = 4002;

const zahl = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

const ALIEN_ARTEN: ReadonlySet<string> = new Set<AlienAktion['art']>(['hand', 'greifen', 'schlag', 'werfen', 'horchen', 'reparieren', 'zumachen', 'aufhoeren', 'spiel']);
export const rolleVon = (aktion: Aktion): Rolle => (ALIEN_ARTEN.has(aktion.art) ? 'alien' : 'mensch');

const stelle = (v: unknown, anzahl: number): v is number => zahl(v) && Number.isInteger(v) && v >= 0 && v < anzahl;
const zwischen = (v: unknown, von: number, bis: number): v is number => zahl(v) && v >= von && v <= bis;
const anteil = (v: unknown): v is number => zwischen(v, 0, 1);
const seite = (v: unknown): v is Seite => v === 'links' || v === 'rechts';
/** So viele Punkte darf ein Zug tragen: Ein Gerät mit 120 Bildern je Sekunde schickt alle 80 ms höchstens zehn. */
export const PUNKTE_HOECHSTENS = 24;
const LATTEN = STAPELUNGEN[0]!.length;

/** Nur Form und Wertebereich; ob der Zug stimmt, entscheidet das Spiel (spiele/). */
function leseZug(roh: unknown): SpielZug | null {
  if (!roh || typeof roh !== 'object' || Array.isArray(roh)) return null;
  const z = roh as Record<string, unknown>, waffe = WAFFENSPIELE.find((w) => w === z.spiel);
  if (waffe) return anteil(z.x) && anteil(z.y) && zahl(z.um) ? { spiel: waffe, x: z.x, y: z.y, um: z.um } : null;
  switch (z.spiel) {
    case 'kessel': return typeof z.haelt === 'boolean' ? { spiel: 'kessel', haelt: z.haelt } : null;
    case 'fliege': return anteil(z.x) && anteil(z.y) ? { spiel: 'fliege', x: z.x, y: z.y } : null;
    case 'suppe': return zahl(z.winkel) && Math.abs(z.winkel) <= Math.PI ? { spiel: 'suppe', winkel: z.winkel } : null;
    case 'kabel': return stelle(z.kabel, SPIEL.kabel.farben.length) && stelle(z.stecker, SPIEL.kabel.farben.length) ? { spiel: 'kabel', kabel: z.kabel, stecker: z.stecker } : null;
    case 'socken': return stelle(z.a, SPIEL.socken.anzahl) && stelle(z.b, SPIEL.socken.anzahl) && z.a !== z.b ? { spiel: 'socken', a: z.a, b: z.b } : null;
    case 'rohr': return stelle(z.teil, ROHRE) ? { spiel: 'rohr', teil: z.teil } : null;
    case 'muell': return seite(z.seite) && zahl(z.um) ? { spiel: 'muell', seite: z.seite, um: z.um } : null;
    case 'katze': return zahl(z.winkel) && Math.abs(z.winkel) <= Math.PI ? { spiel: 'katze', winkel: z.winkel } : null;
    case 'teller': return stelle(z.teller, SPIEL.teller.anzahl) && zahl(z.um) ? { spiel: 'teller', teller: z.teller, um: z.um } : null;
    case 'buecher': return anteil(z.x) && zahl(z.um) ? { spiel: 'buecher', x: z.x, um: z.um } : null;
    case 'lampe': return stelle(z.nr, SPIEL.lampe.drittel.length) && anteil(z.lang) && anteil(z.kurz) ? { spiel: 'lampe', nr: z.nr, lang: z.lang, kurz: z.kurz } : null;
    case 'schalter': return stelle(z.nr, SPIEL.schalter.anzahl) ? { spiel: 'schalter', nr: z.nr } : null;
    case 'fernseher': return { spiel: 'fernseher' };
    case 'motor': return stelle(z.stecker, SPIEL.motor.stecker) && zahl(z.um) ? { spiel: 'motor', stecker: z.stecker, um: z.um } : null;
    case 'wanne': return stelle(z.griff, 2) ? { spiel: 'wanne', griff: z.griff } : null;
    case 'heizung': return stelle(z.ventil, SPIEL.heizung.rohre - 1) ? { spiel: 'heizung', ventil: z.ventil } : null;
    case 'planet': return zahl(z.winkel) && Math.abs(z.winkel) <= Math.PI ? { spiel: 'planet', winkel: z.winkel } : null;
    default: return null;
  }
}

/** Der Weg des Fingers seit dem letzten Zug, x und y abwechselnd. Was über die Karte hinausragt, liegt an ihrem Rand. */
function punkte(v: unknown, feld: { b: number; h: number } = KNACKFELD): number[] | null {
  if (!Array.isArray(v) || v.length === 0 || v.length % 2 !== 0 || v.length > 2 * PUNKTE_HOECHSTENS || !v.every(zahl)) return null;
  return v.map((p, i) => klemme(p, 0, i % 2 === 0 ? feld.b : feld.h));
}
/** So oft dreht niemand an einer Aufgabe; darüber ist es kein Stand, sondern Unsinn. */
const KURBELSTAND = 1000;
function leseKnack(roh: unknown): KnackZug | null {
  if (!roh || typeof roh !== 'object' || Array.isArray(roh)) return null;
  const z = roh as Record<string, unknown>, { um } = z;
  if (!zahl(um)) return null;
  switch (z.spiel) {
    case 'schloss': return { spiel: 'schloss', um };
    case 'wischen': { const p = punkte(z.punkte); return p && typeof z.neu === 'boolean' ? { spiel: 'wischen', punkte: p, neu: z.neu, um } : null; }
    case 'latten': return stelle(z.nr, LATTEN) ? { spiel: 'latten', nr: z.nr, um } : null;
    case 'draht': { const p = punkte(z.punkte); return p && { spiel: 'draht', punkte: p, um }; }
    case 'tresor': return anteil(z.stand) ? { spiel: 'tresor', stand: z.stand, um } : null;
    case 'merken': return stelle(z.feld, KNACK.merken.klappen) ? { spiel: 'merken', feld: z.feld, um } : null;
    case 'wippe': return z.druck === null || seite(z.druck) ? { spiel: 'wippe', druck: z.druck, um } : null;
    case 'trennen': { const g = z.gewichte; return Array.isArray(g) && g.length === 3 && g.every((v) => zwischen(v, -1, 1)) ? { spiel: 'trennen', gewichte: [g[0], g[1], g[2]], um } : null; }
    case 'knoten': { const p = punkte(z.ort); return p?.length === 2 && stelle(z.nr, KNACK.knoten.knoepfe) ? { spiel: 'knoten', nr: z.nr, ort: [p[0]!, p[1]!], um } : null; }
    case 'schnitt': { const p = punkte(z.punkte, TERRARIUMFELD); return p && { spiel: 'schnitt', punkte: p, um }; }
    case 'haken': { const p = punkte(z.ziel, TERRARIUMFELD); return p?.length === 2 ? { spiel: 'haken', ziel: [p[0]!, p[1]!], um } : null; }
    case 'gloeckchen': { const { neigung: n } = z; return Array.isArray(n) && n.length === 2 && n.every((v) => zwischen(v, -1, 1)) ? { spiel: 'gloeckchen', neigung: [n[0] as number, n[1] as number], um } : null; }
    case 'welle': {
      const { wellen, hoehe } = KNACK.welle;
      return zwischen(z.wellen, wellen.von, wellen.bis) && zwischen(z.hoehe, hoehe.von, hoehe.bis) ? { spiel: 'welle', wellen: z.wellen, hoehe: z.hoehe, um } : null;
    }
    case 'giessen': return typeof z.giesst === 'boolean' ? { spiel: 'giessen', giesst: z.giesst, um } : null;
    case 'marken': return zwischen(z.winkel, -Math.PI, Math.PI) ? { spiel: 'marken', winkel: z.winkel, um } : null;
    case 'kurbeln': return zwischen(z.stand, 0, KURBELSTAND) ? { spiel: 'kurbeln', stand: z.stand, um } : null;
    default: return leseKnackMehr(z, um, punkte);
  }
}
/** Zugnummern zählt das Gerät ab 1 hoch. */
const nummer = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v > 0;

/** Baut aus Unbekanntem eine saubere Aktion oder null. Überzählige Felder fallen dabei weg. */
export function leseAktion(roh: unknown): Aktion | null {
  if (!roh || typeof roh !== 'object' || Array.isArray(roh)) return null;
  const n = roh as Record<string, unknown>;
  switch (n.art) {
    case 'laufen': {
      if (!zahl(n.x) || !zahl(n.z) || typeof n.springen !== 'boolean') return null;
      if (n.folge !== undefined && !(typeof n.folge === 'number' && Number.isSafeInteger(n.folge) && n.folge > 0)) return null;
      const l = Math.max(1, Math.hypot(n.x, n.z));
      // Riesige Zahlen ergeben eine unendliche Länge und damit 0, nie NaN.
      if (n.zieht !== undefined && typeof n.zieht !== 'boolean') return null;
      const lauf = { art: 'laufen' as const, x: n.x / l || 0, z: n.z / l || 0, springen: n.springen, ...(n.zieht ? { zieht: true } : {}) };
      return n.folge === undefined ? lauf : { ...lauf, folge: n.folge as number };
    }
    case 'tun': return { art: 'tun' };
    case 'lassen': return { art: 'lassen' };
    case 'zappeln': return zahl(n.um) ? { art: 'zappeln', um: n.um } : null;
    case 'tanzen': return zahl(n.winkel) ? { art: 'tanzen', winkel: Math.atan2(Math.sin(n.winkel), Math.cos(n.winkel)) } : null;
    case 'hand':
    case 'greifen':
      if (!zahl(n.x) || !zahl(n.z)) return null;
      return { art: n.art, ...aufsGelaende({ x: n.x, z: n.z }) };
    case 'schlag': return { art: 'schlag' };
    case 'werfen': return { art: 'werfen' };
    case 'horchen': return { art: 'horchen' };
    case 'zumachen': return { art: 'zumachen' };
    case 'aufhoeren': return { art: 'aufhoeren' };
    case 'reparieren': {
      const spiel = SPIELE.find((s) => s === n.spiel);
      return spiel ? { art: 'reparieren', spiel } : null;
    }
    case 'spiel': {
      const zug = leseZug(n.zug);
      return zug && nummer(n.nr) ? { art: 'spiel', nr: n.nr, zug } : null;
    }
    case 'knack': {
      const zug = leseKnack(n.zug);
      return zug && nummer(n.nr) ? { art: 'knack', nr: n.nr, zug } : null;
    }
    default: return null;
  }
}
