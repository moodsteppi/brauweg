/**
 * Der Bot für das Alien.
 *
 * Er sieht k.sichtFuer(sitz) für den Sitz aus k.botSitze('alien'), also nur den Lichtkreis um seine Hand, niemanden im Versteck, aber jeden, der offen durch den Garten läuft, und
 *   handelt mit k.handeln(sitz, aktion): 'hand' führt, 'greifen' packt zu und legt ab, 'schlag', 'horchen', 'reparieren' und 'aufhoeren', dazu die Züge der Minispiele.
 *
 * Er weiß nur, was er gesehen oder erhorcht hat. Wer verschwindet, steht für ihn dort, wo er zuletzt war (Merker.gesehen), und das wird
 *   nach JAGD.gedaechtnis Sekunden wertlos. Sieht er niemanden, sieht er unter dem Ding nach, bei dem jemand verschwand, horcht, geht einem
 *   Echo, einem Krachmacher oder einer frischen Spur nach, oder er macht seine Runde und hebt unterwegs manches hoch. Ein Umweg über
 *   BotKontext.sichtFuer eines Menschen wirft (runde.ts).
 *
 * Fair bleibt er durch Zahlen, die sich in der Runde nicht ändern: Reaktion, danebengetippte Griffe und Atempause, eine Schonzeit für
 *   Entkommene und eine Grenze fürs Bewachen des Schuhkartons. Zahlen: bots/werte.ts.
 */
import { AUSGAENGE, GRABUNG, INNEN, KARTON, RAUMSCHIFF, STATIONEN, bettfach, bisKarton, drinnen, fachMitte, freieSicht, imKarton, klemme } from '../arena.js';
import { GLASHAUS, hinterGlas } from '../biosphaere.js';
import { GAENGE } from '../deckung.js';
import { BADVERSTECKE } from '../badmoebel.js';
import { GROSSER_TOPF } from '../fensterplatz.js';
import { aufsGelaende, insHaus, insInnere } from '../grund.js';
import { RIESENBAUM, VOR_DEM_BAUM, imWildgarten } from '../wildgarten.js';
import { ortIn } from '../garagenplan.js';
import { GRUEN, gangenden, gruenRand } from '../gruen.js';
import { amWerk } from '../horchen.js';
import { richtungsWinkel } from '../krach.js';
import { ROHRLOECHER, imRohr, rohrDavor, rohrweg } from '../rohre.js';
import { imStadt, stadtDavor } from '../stadt.js';
import { LOECHER, tunnelBei, untenDrin } from '../tunnel.js';
import { alleSchluessel, vorPanne } from '../tun.js';
import type { Aktion, BotKontext, Menschenzahl, MenschId, MenschSicht, Punkt, Punkt3, RegelteilFabrik, Sicht } from '../typen.js';
import { ALIEN, DECKUNG, DROEHNT, DT, SCHLAG, SPIEL, istWaffenspiel, lichtWeite } from '../werte.js';
import { drehungenBis, hilft } from '../spiele/heizung.js';
import { funkt } from '../spiele/motor.js';
import { passt } from '../spiele/rohr.js';
import { schalterLoesung } from '../spiele/schalter.js';
import { wackelt } from '../spiele/teller.js';
import { inSpanne, pflichtVon, weit, type Pflichtblick, type Spielblick } from './gemeinsam.js';
import { ALIENS, BLICK, JAGD, MINISPIEL, WESEN, type AlienStaerke, type Spanne, type Staerke } from './werte.js';
import { eigeneFolge, geuebt, zieheAlien } from './wesen.js';
import { istWaffenaufgabe, kuemmertSichUmWaffe, neuerWaffenplan, waffendauer, waffenstand, zugMitWaffe, type Waffenplan } from './waffen.js';

interface Spielstand { seit: number; ab: number; dauer: number; nr: number; patzerBei: number; winkel: number; haelt: boolean; zuletzt: number }
/**
 * Wohin er gerade geht, wenn er niemanden sieht. `ding`: dort nachsehen; `loch`: Dorthin geht es, weil es darunter gerade jemanden spürte; `blind`: dort auf gut Glück ins Grüne
 * greifen; `stamm`: dort gegen den hohlen Baum hauen; `bis`: so lange höchstens.
 */
interface Gang { ort: Punkt; bis: number; ding: number | null; loch?: boolean; blind?: true; stamm?: boolean }
interface Merker {
  /** Seine Stärke mit dem eigenen Wesen (wesen.ts), und so viel mal so lange bleibt es an einem Opfer oder einer Spur. Ein Echo vergisst keines früher: Dafür hat es ja gehorcht. */
  st: AlienStaerke;
  bleibtDran: number;
  gesehen: Map<MenschId, Punkt & { um: number }>;
  /** Das letzte Echo: Dort hat sich jemand bewegt, oder er steckt darunter in einem Tunnel. */
  /** Seine Kreatur ist weg: Hier hat es sie zuletzt gehört oder gesehen. `ab`: Vorher greift es nicht zu. */
  tier: (Punkt & { ab: number }) | null;
  gehoert: (Punkt3 & { um: number }) | null;
  /** Aus dieser groben Richtung kam eben ein Krachmacher, und es hat sich entschlossen, dort nachzusehen. */
  laerm: { richtung: number; um: number } | null;
  /** Wer ausgebrochen ist und noch nicht durchs Tor war, und wo er zuletzt war. Sieht es ihn nicht mehr, steckt er im Grünen oder in einem Strauch. */
  draussen: Map<MenschId, Punkt>;
  /** Wann es zuletzt in welchem Grün suchte (gruen.ts). */
  durchsucht: Map<number, number>;
  /** Während es repariert, bricht jemand aus: Dann lässt es alles liegen. */
  alarm: boolean;
  /** Dann horcht es, wenn es kann und niemanden sieht; null = darüber hat es noch nicht nachgedacht. */
  horchUm: number | null;
  /** Der jüngste Abdruck, dem er schon nachging. */
  spurUm: number;
  /** Bis dahin lässt es ihn in Ruhe; gesetzt, wenn er nach einem Fang aus dem Schuhkarton kommt. */
  schont: Map<MenschId, number>;
  imKarton: Set<MenschId>;
  /** Den hat es zuletzt geschleudert. Solange er liegt, lässt es ihn liegen und jagt die anderen: Über ihm zu warten, bis die Hand wieder greifen kann, ließe ihm keine Wahl. */
  warf: MenschId | null;
  ziel: MenschId | null;
  zielSeit: number;
  /** Ab hier hat es sich entschlossen; gedrückt wird nach der Reaktion. */
  griffUm: number;
  /** Diesmal tippt es daneben, wenn das Opfer dann noch läuft: so weit und in diese Richtung. */
  daneben: Punkt | null;
  /** Diesmal nimmt es die Faust, wenn sie frei ist. */
  faust: boolean;
  /** Getippt: seit wann, ob die Hand schon ausgeholt hat und ob ein Ding gemeint war. */
  druck: { seit: number; holteAus: boolean; ding: boolean } | null;
  /** Es hat schon getippt, wohin das Ding in der Hand soll. */
  abgelegt: boolean;
  /** Dann geht es reparieren, was gerade nicht geht. */
  repariertUm: number | null;
  ruheBis: number;
  /** Wann es zuletzt an jeder Stelle seiner Runde war und unter jedem Ding nachsah. */
  war: number[];
  geprueft: Map<number, number>;
  suche: Gang | null;
  /** So lange hängt es schon am Schuhkarton, in dem jemand sitzt, und bis wann es davon wegbleibt. */
  amKartonSeit: number | null;
  meidetBis: number;
  spiel: Spielstand | null;
  waffen: Waffenplan;
}

/** Zwischen den Blättern auf der Fensterbank sieht es nach wie unter einem Ding: Es greift hinein, und sie schwanken auseinander. */
const LAUB = { nr: -1, x: GROSSER_TOPF.x, z: GROSSER_TOPF.z } as const;
/** Wer im Terrarium sitzt, an den kommt es nicht heran: Auf den wartet es nicht. */
const greifbar = (f: MenschSicht): boolean => !imKarton(f) && !hinterGlas(f) && !f.blinkt && f.zustand !== 'zappelt';
/**
 * Seine Runde: vor jedem Ausgang und dazwischen, so dass das Licht dabei überall hinkommt. `nr`: der Ausgang dort.
 * `eng`: hinter den hohen Möbeln, im Kleiderschrank und unter dem Bett. Dorthin sieht es von draußen nicht, es muss die Hand hineinstecken.
 */
const RUNDE: readonly (Punkt & { nr: number | null; eng?: boolean })[] = [
  // Vor der Grabung sieht es nichts, sie liegt unter der Erde.
  ...AUSGAENGE.filter((d) => d !== GRABUNG).map((d) => ({ ...insInnere(d.a, imWildgarten(d.a) ? 1 : 3), nr: d.nr })),
  ...[[18.4, 36.6], [28, 27], [12, 28], [45, 36], [53, 29], [58, 43], [38, 33], [25, 12], [18, 15], [27, 19], [44, 10], [57, 16], [40, 17], [12, 51], [22.4, 54], [14.6, 60.4],
    // Bei den Terrarien: vor den Becken und an der Futterstelle.
    [56, 48.6], [45.6, 57.7],
    // Und mit der Hand im großen Aquarium.
    [55.6, 60.4],
    // Im Wildgarten: oben links am Zulauf, um die Insel herum und vor dem Fenster.
    [-9, 53], [-11, 66], [-10.5, 81], [9.4, 71], [13.6, 68], [22, 71.6]].map(([x, z]) => ({ x: x!, z: z!, nr: null })),
  // In der Garage, in ihrem Bauplan gemessen.
  ...[[44.2, 52.4], [57.4, 51.6], [58, 60.6]].map(([x, z]) => ({ ...ortIn<Punkt>({ x: x!, z: z! }), nr: null })),
  // Hinter den Rand vom Raumschiff sieht es auch erst von oben, und unter das große Terrarium muss es greifen.
  ...[...GAENGE, fachMitte(1, 1), fachMitte(4, 1), RAUMSCHIFF, { x: (GLASHAUS.x0 + GLASHAUS.x1) / 2, z: (GLASHAUS.z0 + GLASHAUS.z1) / 2 }, bettfach(1, 1), bettfach(4, 1), bettfach(1, 4), bettfach(4, 3), ...[0, 3, BADVERSTECKE.length - 1].map((i) => BADVERSTECKE[i]!)].map(({ x, z }) => ({ x, z, nr: null, eng: true })),
];

// ---------------------------------------------------------------- Die Minispiele

/** Wie viele gute Züge das Spiel braucht und wie viele schon getan sind. */
function stand(a: Spielblick): { getan: number; von: number } {
  if (istWaffenaufgabe(a)) return waffenstand(a);
  switch (a.art) {
    case 'kessel': return { getan: a.voll, von: a.anzahl };
    case 'fliege': return { getan: a.runde, von: a.anzahl };
    case 'suppe': return { getan: Math.floor(a.runden), von: a.anzahl };
    case 'kabel': return { getan: a.verbunden.filter((v) => v !== null).length, von: a.kabel.length };
    // Eine Socke bleibt übrig, sie zählt nicht als halbes Paar.
    case 'socken': return { getan: a.socken.filter((x) => x.weg).length / 2, von: Math.floor(a.socken.length / 2) };
    case 'rohr': return { getan: a.voll, von: a.teile.length };
    case 'muell': return { getan: a.getan, von: a.stuecke.length };
    case 'katze': return { getan: a.treffer, von: a.naepfe.length };
    case 'teller': return { getan: a.gestossen, von: MINISPIEL.stoesse };
    case 'buecher': return { getan: a.dran, von: a.plan.length };
    case 'lampe': return { getan: a.drin.filter(Boolean).length, von: a.drin.length };
    // Wie viel fehlt, nicht, was schon getan ist: Ein falscher Zug führt hier ein Stück zurück.
    case 'schalter': return { getan: Math.max(0, 3 - schalterLoesung(a.an).length), von: 3 };
    case 'fernseher': return { getan: a.an ? 0 : 1, von: 1 };
    case 'motor': return { getan: a.raus.filter(Boolean).length, von: a.raus.length };
    case 'wanne': return { getan: a.dran, von: a.plan.length };
    case 'planet': return { getan: Math.floor(a.weit), von: SPIEL.planet.umdrehungen };
    // Auch hier: wie viel noch fehlt.
    case 'heizung': { const von = SPIEL.heizung.drehungen.bis; return { getan: Math.max(0, von - drehungenBis(a.rohre)), von }; }
  }
}
type Zug = Extract<Aktion, { art: 'spiel' }>['zug'];

/**
 * Der Zug, der jetzt dran ist, oder null. Gespielt wird nach einem Plan: Der i-te gute Zug fällt frühestens, wenn der i-te Teil
 * der geplanten Dauer um ist. `patzt`: Diesen Zug verpatzt es, wie ein Mensch, der zu früh loslässt oder danebenschlägt.
 */
function zugFuer(a: Spielblick, sp: Spielstand, zeit: number, patzt: boolean, zufall: () => number): Zug | null {
  if (istWaffenaufgabe(a)) return zugMitWaffe(a, sp, zeit, patzt, zufall);
  const { getan, von } = stand(a), faellig = sp.ab + (sp.dauer * (getan + 1)) / von, dran = zeit >= faellig && zeit - sp.zuletzt >= 0.35;
  switch (a.art) {
    case 'kessel': {
      if (!a.becher) return null;
      const { von: gruen, bis, tempo } = a.becher, halten = (((gruen + bis) / 2) * (patzt ? 0.6 : 1)) / tempo;
      if (!sp.haelt) return zeit >= faellig - halten && zeit - sp.zuletzt >= 0.2 ? { spiel: 'kessel', haelt: true } : null;
      return a.haeltSeit !== null && zeit - a.haeltSeit >= halten ? { spiel: 'kessel', haelt: false } : null;
    }
    case 'fliege': {
      if (!dran) return null;
      const w = zufall() * 2 * Math.PI, daneben = patzt ? a.umkreis * 2 : a.umkreis * 0.4 * zufall();
      return { spiel: 'fliege', x: a.x + Math.cos(w) * daneben, y: a.y + Math.sin(w) * daneben };
    }
    case 'suppe': {
      const tempo = Math.min(MINISPIEL.ruehren, a.anzahl / sp.dauer);
      sp.winkel += 2 * Math.PI * (patzt ? 0.3 : tempo * DT * BLICK.alien);
      if (sp.winkel > Math.PI) sp.winkel -= 2 * Math.PI;
      return { spiel: 'suppe', winkel: sp.winkel };
    }
    case 'kabel': {
      if (!dran) return null;
      const kabel = a.verbunden.indexOf(null), k = a.kabel[kabel], passt = a.stecker.findIndex((s) => s.farbe === k?.farbe && s.form === k.form);
      if (!k) return null;
      const falsch = a.stecker.findIndex((_, i) => i !== passt && !a.verbunden.includes(i));
      return { spiel: 'kabel', kabel, stecker: patzt && falsch >= 0 ? falsch : passt };
    }
    case 'socken': {
      if (!dran) return null;
      const da = a.socken.flatMap((s, i) => (s.weg ? [] : [i]));
      const passt = (i: number, j: number): boolean => i !== j && a.socken[i]!.farbe === a.socken[j]!.farbe && a.socken[i]!.muster === a.socken[j]!.muster;
      // Die einzelne Socke liegt oft vorn; nach ihrem Partner suchte er sonst bis zum Schluss.
      const eins = da.find((i) => da.some((j) => passt(i, j)));
      if (eins === undefined) return null;
      const zwei = da.find((i) => i !== eins && passt(i, eins) !== patzt) ?? da.find((i) => passt(i, eins))!;
      return { spiel: 'socken', a: eins, b: zwei };
    }
    // Alle Drehungen gleich schnell nacheinander, immer am ersten Stück, das noch nicht passt.
    case 'rohr': return zeit - sp.zuletzt >= sp.dauer / SPIEL.rohr.drehungen.bis ? { spiel: 'rohr', teil: a.teile.findIndex((t, i) => i >= a.voll && !passt(t)) } : null;
    case 'muell': {
      const s = a.stuecke[a.getan];
      return dran && s && zeit >= a.tauschtBis ? { spiel: 'muell', seite: ((s.sorte === 'glas') === a.glasLinks) !== patzt ? 'links' : 'rechts', um: zeit } : null;
    }
    case 'katze': return dran ? { spiel: 'katze', winkel: a.naepfe[a.treffer]!.winkel + (patzt ? 0.25 : (zufall() - 0.5) * SPIEL.katze.trifft) } : null;
    case 'teller': {
      if (zeit < a.ab || zeit - sp.zuletzt < 0.25) return null;
      const ruhig = a.faellt.findIndex((_, i) => wackelt(a, i, zeit) === 0), wer = a.faellt.findIndex((_, i) => wackelt(a, i, zeit) > MINISPIEL.merkt);
      return patzt && ruhig >= 0 ? { spiel: 'teller', teller: ruhig, um: zeit } : wer >= 0 ? { spiel: 'teller', teller: wer, um: zeit } : null;
    }
    case 'buecher': {
      const buch = a.plan[a.dran], ort = a.korb.at(-1)?.[1] ?? 0.5;
      if (!buch) return null;
      const ziel = patzt ? (buch.x > 0.5 ? 0 : 1) : buch.x, weg = ziel - ort;
      return { spiel: 'buecher', x: klemme(ort + Math.sign(weg) * Math.min(Math.abs(weg), MINISPIEL.korb * DT * BLICK.alien), 0, 1), um: zeit };
    }
    case 'lampe': {
      const nr = a.drin.indexOf(false), s = a.sicherungen[nr];
      return dran && s ? { spiel: 'lampe', nr, lang: s.lang, kurz: s.kurz } : null;
    }
    case 'schalter': {
      const [nr] = schalterLoesung(a.an);
      return dran && nr !== undefined ? { spiel: 'schalter', nr: patzt ? (nr + 2) % a.an.length : nr } : null;
    }
    // Den Knopf hat es gleich gefunden.
    case 'fernseher': return a.an ? { spiel: 'fernseher' } : null;
    // Sieht hin, welcher gerade Ruhe gibt. Beim Patzen nimmt es einen, der noch funkt.
    case 'motor': {
      const stecker = a.raus.findIndex((raus, i) => !raus && funkt(a, i, zeit) === patzt && funkt(a, i, zeit + MINISPIEL.stecker) === patzt);
      return dran && stecker >= 0 ? { spiel: 'motor', stecker, um: zeit } : null;
    }
    case 'wanne': { const griff = a.plan[a.dran]; return dran && griff !== undefined ? { spiel: 'wanne', griff: patzt ? 1 - griff : griff } : null; }
    // Den Finger gleichmäßig gegen den Uhrzeigersinn im Kreis, im geplanten Tempo. Beim Patzen rutscht er ab und hält still.
    case 'planet': {
      const tempo = Math.min(MINISPIEL.zeitring, SPIEL.planet.umdrehungen / sp.dauer);
      if (!patzt) sp.winkel -= 2 * Math.PI * tempo * DT * BLICK.alien;
      if (sp.winkel < -Math.PI) sp.winkel += 2 * Math.PI;
      return { spiel: 'planet', winkel: sp.winkel };
    }
    // Beim Patzen dreht es an irgendeinem daneben; dort fließt dann nichts oder das Falsche.
    case 'heizung': { const [ventil] = hilft(a.rohre); return dran && ventil !== undefined ? { spiel: 'heizung', ventil: patzt ? (ventil + 1) % (a.rohre.length - 1) : ventil } : null; }
  }
}

// ---------------------------------------------------------------- Der Bot

export const botAlienMit = (staerke: Staerke): RegelteilFabrik<BotKontext> => () => {
  const merker = new Map<number, Merker>();
  const neu = (k: BotKontext): Merker => {
    const w = zieheAlien(eigeneFolge(k.zufall())), st = geuebt(ALIENS[staerke], w);
    return {
      st, bleibtDran: WESEN.zaeh ** w.zaeh,
      gesehen: new Map(), draussen: new Map(), durchsucht: new Map(), tier: null, gehoert: null, laerm: null, alarm: false, horchUm: null, spurUm: 0, schont: new Map(), imKarton: new Set(), warf: null, ziel: null, zielSeit: 0, griffUm: 0, daneben: null, faust: false,
      druck: null, abgelegt: false, repariertUm: null, ruheBis: k.zeit + st.reaktion[1], war: RUNDE.map(() => 0), geprueft: new Map(), suche: null, amKartonSeit: null, meidetBis: 0, spiel: null, waffen: neuerWaffenplan(w),
    };
  };

  function spiele(k: BotKontext, sitz: number, m: Merker, p: Pflichtblick): void {
    const e = p.eigen, a = e?.aufgabe;
    if (!e || !a || e.fertig) return;
    const seit = e.seit;
    if (m.spiel?.seit !== seit) {
      const ansehen = inSpanne(MINISPIEL.ansehen, k.zufall());
      m.spiel = { seit, ab: seit + ansehen, dauer: inSpanne(istWaffenaufgabe(a) ? waffendauer(staerke) : m.st.minispiel, k.zufall()) - ansehen, nr: e.nr, winkel: 0, haelt: false, zuletzt: seit,
        patzerBei: k.zufall() < m.st.patzer ? Math.floor(k.zufall() * stand(a).von) : -1 };
    }
    const sp = m.spiel;
    if (k.zeit < sp.ab) return;
    // Der Fehler ist passiert, einmal reicht.
    if (e.sperre > 0) { sp.patzerBei = -1; sp.haelt = false; sp.zuletzt = Math.max(sp.zuletzt, k.zeit + e.sperre + MINISPIEL.schreck - 0.2); return; }
    const patzt = stand(a).getan === sp.patzerBei, zug = zugFuer(a, sp, k.zeit, patzt, () => k.zufall());
    if (!zug) return;
    // An den Schaltern und mit der Schwerkraftkanone gibt es keine Sperre, an der es den Fehler merkt: Sonst machte es denselben immer wieder.
    if (patzt && (zug.spiel === 'schalter' || zug.spiel === 'schwerkraft')) sp.patzerBei = -1;
    k.handeln(sitz, { art: 'spiel', nr: ++sp.nr, zug });
    if (zug.spiel === 'kessel') sp.haelt = zug.haelt;
    sp.zuletzt = k.zeit;
  }

  // -------------------------------------------------------------- Merken und wählen

  function merke(k: BotKontext, m: Merker, s: Sicht): void {
    const { hand } = s.alien, licht = lichtWeite(s.alien.pannen);
    RUNDE.forEach((p, i) => { if (weit(p, hand) < (p.eng ? DECKUNG.nah : licht * 0.5)) m.war[i] = k.zeit; });
    if (m.warf !== null && s.menschen.some((f) => f.id === m.warf && f.zustand !== 'geworfen' && f.zustand !== 'zappelt')) m.warf = null;
    for (const { mensch, x, z } of s.ausbrecher) { m.draussen.set(mensch, { x, z }); m.gesehen.set(mensch, { x, z, um: k.zeit }); }
    for (const f of s.menschen) {
      if (greifbar(f)) m.gesehen.set(f.id, { x: f.x, z: f.z, um: k.zeit });
      if (drinnen(f)) m.draussen.delete(f.id); else m.draussen.set(f.id, { x: f.x, z: f.z });
    }
    if (m.warf !== null) m.gesehen.delete(m.warf);
    for (const e of s.ereignisse) {
      // Von mehreren Echos geht es dem nächsten nach.
      // Das kracht so, dass es sofort hinwill, was immer es sonst gehört hat.
      if (e.art === 'aufgestemmt') m.gehoert = { x: e.x, y: e.y, z: e.z, um: k.zeit };
      if (e.art === 'echo' && (!m.gehoert || k.zeit - m.gehoert.um > JAGD.echoFolge || weit(e, hand) < weit(m.gehoert, hand))) m.gehoert = { x: e.x, y: e.y, z: e.z, um: k.zeit };
      // Fernseher und Motor muss es nicht nachgehen: Dass sie laufen, sieht es an der Panne.
      if (e.art === 'laerm' && !s.alien.pannen.some((p) => DROEHNT.has(p.spiel)) && k.zufall() < m.st.hoertHin) m.laerm = { richtung: e.richtung, um: k.zeit };
      if ((e.art === 'scheppern' || e.art === 'laerm') && m.horchUm !== null) m.horchUm = Math.min(m.horchUm, k.zeit + m.st.reaktion[1]);
    }
    if (!s.nurKreatur) m.tier = null;
    else {
      const laut = s.ereignisse.filter((e) => e.art === 'kreaturLaut').at(-1), da = s.kreatur ?? laut;
      if (da) m.tier = { x: da.x, z: da.z, ab: m.tier?.ab ?? k.zeit + inSpanne(m.st.reaktion, k.zufall()) };
    }
    for (const { id, lage, faenge } of s.stand) {
      // Am Anfang sind alle darin, das zählt nicht.
      if (lage === 'karton') { if (faenge > 0) m.imKarton.add(id); } else if (m.imKarton.delete(id)) m.schont.set(id, k.zeit + JAGD.schonzeit);
      if (lage !== 'haus') { m.gesehen.delete(id); m.draussen.delete(id); }
    }
    for (const [id, p] of m.gesehen) if (k.zeit - p.um > JAGD.gedaechtnis * m.bleibtDran) m.gesehen.delete(id);
    if (m.gehoert && k.zeit - m.gehoert.um > JAGD.gehoert) m.gehoert = null;
    if (m.laerm && k.zeit - m.laerm.um > JAGD.laerm) m.laerm = null;
    // Vor dem Schuhkarton zu warten lohnt sich nicht und macht keinem Spaß.
    if (!amVollenKarton(s, hand)) m.amKartonSeit = null;
    else if ((m.amKartonSeit ??= k.zeit) < k.zeit - JAGD.bewachen) { m.meidetBis = k.zeit + JAGD.abstandDanach; m.amKartonSeit = k.zeit; m.suche = null; m.ziel = null; }
  }
  const amVollenKarton = (s: Sicht, p: Punkt): boolean => bisKarton(p) < JAGD.kartonnah && s.stand.some((x) => x.lage === 'karton');

  /** Wen es sich vornimmt: den Nächsten, und näher zählt, wer im Garten rennt oder an einem Ausgang knackt. */
  function waehle(k: BotKontext, m: Merker, s: Sicht): MenschSicht | null {
    let bester: MenschSicht | null = null, wert = Infinity;
    for (const f of s.menschen) {
      if (!greifbar(f) || f.id === m.warf || (m.schont.get(f.id) ?? 0) > k.zeit || (k.zeit < m.meidetBis && amVollenKarton(s, f))) continue;
      const w = weit(f, s.alien.hand) - (drinnen(f) ? 0 : JAGD.draussen) - (amWerk(f.zustand) ? JAGD.knackt : 0)
        + (s.weitere.some((a) => !pflichtVon(a) && !a.traegt && weit(f, a.hand) < weit(f, s.alien.hand)) ? JAGD.ueberlaesst : 0)
        + (m.ziel !== f.id ? 0 : k.zeit - m.zielSeit > JAGD.geduld * m.bleibtDran ? 5 : -1.5);
      if (w < wert) { wert = w; bester = f; }
    }
    return bester;
  }

  /** Daneben getippt, aber auf derselben Seite der Wand. */
  const neben = (p: Punkt, um: Punkt): Punkt => (imWildgarten(um) ? insInnere(p, 0.1) : drinnen(um) ? imHaus(p) : aufsGelaende(p));
  const imHaus = (p: Punkt): Punkt => insHaus(p, 0.1);

  /** Er verschwand im Garten: in dem Grün, das dort am nächsten ist. In einen Heckengang kommt es nicht hinein, also wartet es am anderen Ende; sonst sieht es nach und greift manchmal hinein. */
  function imGruenen(k: BotKontext, m: Merker, s: Sicht, p: Punkt, weite: number): Gang | null {
    const g = GRUEN.filter((x) => (x.wild !== undefined) === imWildgarten(p) && -gruenRand(x, p) < weite && (m.durchsucht.get(x.nr) ?? -Infinity) < k.zeit - JAGD.wieder).sort((a, b) => gruenRand(b, p) - gruenRand(a, p))[0], { hand } = s.alien;
    if (!g) return null;
    m.durchsucht.set(g.nr, k.zeit);
    // Am hohlen Baum haut es gegen den Stamm (jage): Dort muss es nur hin.
    if (g.art === 'baumloch') return { ort: VOR_DEM_BAUM, ding: null, bis: k.zeit + weit(hand, VOR_DEM_BAUM) / ALIEN.handTempo + inSpanne(JAGD.amGang, k.zufall()), stamm: true };
    if (g.art === 'heckengang') {
      const ort = gangenden(g).sort((a, b) => weit(b, p) - weit(a, p))[0]!;
      return { ort, ding: null, bis: k.zeit + weit(hand, ort) / ALIEN.handTempo + inSpanne(JAGD.amGang, k.zufall()) };
    }
    const ort = { x: g.x + (k.zufall() - 0.5) * g.b * 0.6, z: g.z + (k.zufall() - 0.5) * g.t * 0.6 };
    return { ort, ding: null, bis: k.zeit + weit(hand, ort) / ALIEN.handTempo + inSpanne(JAGD.umsehen, k.zufall()), ...(k.zufall() < JAGD.greiftInsGruene ? { blind: true as const } : {}) };
  }

  /** Niemand zu sehen. Verschwundene zuerst, dann Gras, Büsche und Sträucher, wenn jemand im Garten fehlt, dann das letzte Echo, dann Spuren, sonst seine Runde; und überall vielleicht ein Blick unter ein Ding. */
  function suche(k: BotKontext, m: Merker, s: Sicht): Gang {
    const { hand } = s.alien, licht = lichtWeite(s.alien.pannen), zufall = (): number => k.zufall(), bis = (): number => k.zeit + inSpanne(JAGD.umsehen, zufall());
    const frei = (p: Punkt): boolean => k.zeit >= m.meidetBis || !amVollenKarton(s, p);
    /** Das nächste Ding um diese Stelle, unter dem es nicht eben erst nachsah. `seit`: Da verschwand hier jemand; was davor war, zählt nicht. */
    const dingBei = (p: Punkt, seit = k.zeit - JAGD.wieder): Gang | null => {
      const d = [...s.dinge.filter((x) => x.lage === 'steht'), ...(s.pflanze.stufe === 'gewachsen' ? [LAUB] : [])].filter((x) => weit(x, p) < JAGD.umkreis && freieSicht(x, p) && frei(x) && (m.geprueft.get(x.nr) ?? -Infinity) < seit).sort((a, b) => weit(a, p) - weit(b, p))[0];
      return d ? { ort: { x: d.x, z: d.z }, ding: d.nr, bis: k.zeit + 3 } : null;
    };
    const hin = (p: Punkt): Gang => ({ ort: neben(p, p), ding: null, bis: bis() + weit(hand, p) / ALIEN.handTempo });

    const letzter = [...m.gesehen.values()].filter(frei).sort((a, b) => b.um - a.um)[0];
    if (letzter) {
      const gruen = drinnen(letzter) && !imWildgarten(letzter) ? null : imGruenen(k, m, s, letzter, JAGD.imGruenen);
      if (gruen) { m.gesehen.clear(); return gruen; }
      const versteck = zufall() < JAGD.schautSicher ? dingBei(letzter, letzter.um) : null;
      // Unter dem ersten war niemand: Dann sieht es noch unter dem nächsten nach, bis es ihn vergisst.
      if (!versteck) m.gesehen.clear();
      return versteck ?? hin(letzter);
    }
    const fort = [...m.draussen.values()][0];
    if (fort) {
      const strauch = s.dinge.filter((d) => d.lage === 'steht' && !drinnen(d) && (m.geprueft.get(d.nr) ?? -Infinity) < k.zeit - JAGD.wieder).sort((a, b) => weit(a, fort) - weit(b, fort))[0];
      const gruen = imGruenen(k, m, s, fort, strauch ? weit(strauch, fort) : Infinity);
      if (gruen) return gruen;
      if (strauch) return { ort: { x: strauch.x, z: strauch.z }, ding: strauch.nr, bis: k.zeit + weit(hand, strauch) / ALIEN.handTempo + 3 };
    }
    if (m.gehoert && frei(m.gehoert)) {
      if (untenDrin(m.gehoert.y)) {
        // Hinunter und in die Rohre kommt es nicht. Es lauert dort, wo er am ehesten wieder herauskommt.
        const p = m.gehoert, rohr = imRohr(p.y), { netz } = tunnelBei(p.x, p.z).tunnel, loch = (imStadt(p.y) ? [stadtDavor] : rohr ? ROHRLOECHER.filter((_, nr) => rohrweg(p, nr).laenge < Infinity).map(rohrDavor) : LOECHER.filter((l) => l.netz === netz)).filter(frei).sort((a, b) => weit(a, p) - weit(b, p))[0];
        m.gehoert = null;
        if (loch) return { ort: { x: loch.x, z: loch.z }, ding: null, bis: k.zeit + weit(hand, loch) / ALIEN.handTempo + inSpanne(JAGD.amLoch, zufall()), loch: !rohr && weit(p, loch) < SCHLAG.loch.nah };
      }
    }
    if (m.gehoert && frei(m.gehoert)) {
      const p = m.gehoert, nah = weit(p, hand) < licht * 0.6 && freieSicht(p, hand);
      m.gehoert = null;
      return (nah && zufall() < JAGD.schautGehoert ? dingBei(p) : null) ?? hin(p);
    }
    if (m.laerm) {
      // Wie weit weg es war, weiß es nicht. Im eigenen Licht wäre es ihm aufgefallen, also dahinter.
      const w = richtungsWinkel(m.laerm.richtung), r = licht + inSpanne(JAGD.laermWeit, zufall());
      m.laerm = null;
      // Im Wildgarten raschelt es fast immer im Grünen: Es sieht im nächsten nach, das in dieser Richtung liegt, und am hohlen Baum haut es gegen den Stamm.
      if (imWildgarten(hand)) {
        const dort = GRUEN.filter((g) => g.wild && Math.abs(Math.atan2(Math.sin(Math.atan2(g.x - hand.x, g.z - hand.z) - w), Math.cos(Math.atan2(g.x - hand.x, g.z - hand.z) - w))) < JAGD.raschelwinkel && (m.durchsucht.get(g.nr) ?? -Infinity) < k.zeit - JAGD.wieder).sort((a, b) => weit(a, hand) - weit(b, hand))[0];
        const gruen = dort && imGruenen(k, m, s, dort, 1);
        if (gruen) return gruen;
      }
      return hin(insInnere({ x: hand.x + Math.sin(w) * r, z: hand.z + Math.cos(w) * r }, 0.1));
    }
    const spur = s.spuren.reduce((a, b) => (b && b.um > (a?.um ?? m.spurUm) ? b : a), null);
    if (spur && k.zeit - spur.um < JAGD.spur * m.bleibtDran) {
      m.spurUm = spur.um;
      const p = { x: spur.x + Math.sin(spur.winkel) * 2, z: spur.z + Math.cos(spur.winkel) * 2 };
      return (weit(p, hand) < 3 ? dingBei(p) : null) ?? hin(p);
    }
    if (zufall() < JAGD.schautVerdacht) { const d = dingBei(hand); if (d) return d; }
    // Sind alle Schlüssel da, sieht es an den Ausgängen öfter nach; vorher ist dort niemand. Und wo es lange nicht war.
    let ziel: Punkt & { eng?: boolean } = hand, wert = -Infinity;
    RUNDE.forEach((p, i) => {
      if (weit(p, hand) < (p.eng ? DECKUNG.nah : licht * 0.5) || !frei(p)) return;
      const w = Math.min(JAGD.lange, k.zeit - m.war[i]!) - (p.eng ? JAGD.eng : 0) + (p.nr === null ? 0 : s.durchgaenge[p.nr]!.zustand === 'zu' ? -15 : alleSchluessel(s.schluessel) ? 14 : -6) + zufall() * 12 - weit(hand, p) * 0.5
        - Math.max(0, ...s.weitere.filter((a) => !pflichtVon(a)).map((a) => JAGD.verteilt - weit(a.hand, p)));
      if (w > wert) { wert = w; ziel = p; }
    });
    return hin(ziel.eng ? ziel : { x: ziel.x + zufall() * 4 - 2, z: ziel.z + zufall() * 4 - 2 });
  }

  // -------------------------------------------------------------- Ein Takt

  /** Es hat etwas Kaputtes lange genug ertragen, und gerade ist niemand zu sehen: hinlaufen und davor loslegen. */
  function repariere(k: BotKontext, sitz: number, m: Merker, s: Sicht, jemandDa: boolean): boolean {
    const { hand, pannen } = s.alien;
    if (pannen.length === 0) { m.repariertUm = null; return false; }
    m.repariertUm ??= k.zeit + inSpanne(m.st.repariert, k.zufall());
    if (k.zeit < m.repariertUm || jemandDa) return false;
    // Zu zweit geht nur eines: das nähere, oder das, das schon dabei ist.
    const naechste = (a: Punkt): number => Math.min(...pannen.map((p) => weit(a, STATIONEN[p.spiel])));
    if (s.weitere.some((a) => pflichtVon(a) || (!a.traegt && naechste(a.hand) < naechste(hand) && k.zeit < m.repariertUm! + JAGD.wartetAufAnderes))) return false;
    const spiel = vorPanne({ hand, pannen });
    if (spiel && k.handeln(sitz, { art: 'reparieren', spiel })) { m.repariertUm = null; return true; }
    const { x, z } = pannen.map((p) => STATIONEN[p.spiel]).reduce((a, b) => (weit(hand, a) <= weit(hand, b) ? a : b));
    k.handeln(sitz, { art: 'hand', x, z });
    horche(k, sitz, m, s);
    m.ziel = null; m.suche = null;
    return true;
  }

  /** Niemand da: klopfen und lauschen, sobald es wieder geht. Ob es gerade zu laut dafür ist, sagt ihm die Absage. */
  function horche(k: BotKontext, sitz: number, m: Merker, s: Sicht): void {
    if ((s.alien.eigen?.horchPause ?? 1) > 0) { m.horchUm = null; return; }
    m.horchUm ??= k.zeit + inSpanne(m.st.horcht, k.zufall());
    if (k.zeit >= m.horchUm) k.handeln(sitz, { art: 'horchen' });
  }

  /** Seine Kreatur läuft frei herum: Solange es nur sie hört, geht es ihr nach, außer jemand ist näher. Zu zweit macht das nur das nähere Alien. */
  function fange(k: BotKontext, sitz: number, m: Merker, s: Sicht, f: MenschSicht | null): boolean {
    const { tier } = m, { hand, eigen } = s.alien;
    if (!tier || (f && weit(f, hand) < weit(tier, hand)) || s.weitere.some((a) => !pflichtVon(a) && !a.traegt && weit(a.hand, tier) < weit(hand, tier) - 1)) return false;
    m.ziel = null; m.suche = null;
    if (s.kreatur && weit(s.kreatur, hand) < JAGD.greifnah && k.zeit >= Math.max(tier.ab, m.ruheBis) && (eigen?.griffPause ?? 0) === 0) {
      m.druck = { seit: k.zeit, holteAus: false, ding: false };
      tier.ab = k.zeit + inSpanne(m.st.reaktion, k.zufall()) + JAGD.tierPause;
      k.handeln(sitz, { art: 'greifen', x: s.kreatur.x, z: s.kreatur.z });
      return true;
    }
    k.handeln(sitz, { art: 'hand', x: tier.x, z: tier.z });
    return true;
  }

  function jage(k: BotKontext, sitz: number, m: Merker, s: Sicht): void {
    const { alien } = s, { hand } = alien, zufall = (sp: Spanne): number => inSpanne(sp, k.zufall());
    const fuehre = ({ x, z }: Punkt): void => { k.handeln(sitz, { art: 'hand', x, z }); };
    const greife = ({ x, z }: Punkt, ding: boolean): void => { m.druck = { seit: k.zeit, holteAus: false, ding }; k.handeln(sitz, { art: 'greifen', x, z }); };
    const verschnaufen = (): number => zufall(m.st.verschnaufen) * JAGD.atem[Math.max(1, s.stand.filter((x) => x.lage !== 'raus').length) as Menschenzahl] * (s.weitere.length > 0 ? JAGD.atemZuZweit : 1);
    const fertig = (ruhe: number): void => { m.druck = null; m.ziel = null; m.abgelegt = false; m.ruheBis = k.zeit + ruhe; };

    if (alien.traegt) {
      const flieht = s.menschen.filter((f) => f.id !== alien.traegt!.id && greifbar(f) && f.zustand !== 'geworfen' && !drinnen(f)).sort((a, b) => weit(a, hand) - weit(b, hand))[0];
      if (flieht && weit(flieht, hand) < JAGD.wirftBis && k.handeln(sitz, { art: 'werfen' })) { m.warf = alien.traegt.id; fertig(0); return; }
      // Über dem Schuhkarton lässt die Hand von allein los.
      fuehre({ x: klemme(hand.x, KARTON.x0 + 1, KARTON.x1 - 1), z: klemme(hand.z, KARTON.z0 + 1, KARTON.z1 - 1) });
      m.druck = { seit: k.zeit, holteAus: true, ding: false };
      return;
    }
    // Das Auto hat es nur mitgenommen, weil jemand darin saß, oder aus Versehen: weg damit.
    if (alien.kreatur) return;
    if (alien.flitzer) { if (k.handeln(sitz, { art: 'werfen' })) fertig(0); return; }
    if (alien.haelt) {
      if (m.abgelegt) return;
      const opfer = s.menschen.filter((f) => greifbar(f) && f.id !== m.warf).sort((a, b) => weit(a, hand) - weit(b, hand))[0], w = k.zufall() * 2 * Math.PI;
      // Saß jemand darunter, tippt es auf ihn: Die Hand stellt das Ding daneben ab und greift gleich nach ihm.
      greife(opfer ?? imHaus({ x: hand.x + Math.sin(w) * JAGD.wegstellen, z: hand.z + Math.cos(w) * JAGD.wegstellen }), !opfer);
      m.abgelegt = true;
      return;
    }
    if (m.abgelegt) fertig(0);
    if (alien.schlag) return;
    if (m.druck) {
      if (alien.anlauf) { m.druck.holteAus = true; return; }
      // Ausgeholt und nichts in der Hand, oder sie kommt gar nicht hin: Luft holen.
      if (m.druck.holteAus || k.zeit - m.druck.seit > 1.2) fertig(m.druck.ding ? 0 : verschnaufen());
      return;
    }

    const eigen = alien.eigen ?? { griffPause: 0, schlagPause: 0, horchPause: 0 }, f = waehle(k, m, s);
    if (kuemmertSichUmWaffe(k, sitz, m.waffen, s, f, staerke, { fuehre, greife: (p) => greife(p, true), frei: k.zeit >= m.ruheBis && eigen.griffPause === 0 })) { m.suche = null; return; }
    if (repariere(k, sitz, m, s, f !== null)) return;
    if (!f && fange(k, sitz, m, s, null)) return;
    if (!f) {
      horche(k, sitz, m, s);
      m.ziel = null;
      // Eben bricht jemand aus, und noch zeigt es ihm, wo: hin.
      const bricht = s.ausbrecher[0];
      if (bricht) { m.suche = null; fuehre(bricht); return; }
      if (!m.suche || k.zeit >= m.suche.bis || (m.suche.ding === null && (m.gehoert || m.laerm))) { m.suche = suche(k, m, s); m.faust = k.zufall() < m.st.faustVersteck; }
      const { ding, ort, blind } = m.suche;
      // Eben hat es hier unten jemanden gespürt: Ein Schlag auf das Loch wirft ihn heraus, wenn er noch darunter steht.
      if (m.suche.loch && eigen.schlagPause === 0 && k.zeit >= m.ruheBis && weit(ort, hand) < SCHLAG.loch.trifft / 2) {
        m.suche.loch = false;
        if (m.faust) { k.handeln(sitz, { art: 'schlag' }); return; }
      }
      if (m.suche.stamm && eigen.schlagPause === 0 && k.zeit >= m.ruheBis && weit(RIESENBAUM, hand) < RIESENBAUM.r + SCHLAG.loch.trifft) {
        // Anders bekommt es dort niemanden heraus, also haut es immer.
        m.suche.stamm = false;
        k.handeln(sitz, { art: 'schlag' });
        return;
      }
      if (blind && k.zeit >= m.ruheBis && eigen.griffPause === 0 && weit(ort, hand) < ALIEN.angekommen) { m.suche = { ort, ding: null, bis: k.zeit + 0.9 }; greife(ort, false); return; }
      if (ding !== null && k.zeit >= m.ruheBis && weit(ort, hand) < ALIEN.angekommen) {
        // Verschwand hier eben jemand, haut es drauf: Das räumt auch die Verstecke daneben aus.
        if (m.faust && eigen.schlagPause === 0 && m.gesehen.size > 0) { m.geprueft.set(ding, k.zeit); m.suche = null; k.handeln(sitz, { art: 'schlag' }); return; }
        if (eigen.griffPause === 0) {
          m.geprueft.set(ding, k.zeit);
          // Danach schaut es noch hin, wer darunter war, und holt Luft vor dem nächsten.
          m.suche = { ort, ding: null, bis: k.zeit + 0.9 + zufall(JAGD.dingRuhe) };
          greife(ort, true);
          return;
        }
      }
      fuehre(ort);
      return;
    }
    m.suche = null;
    if (fange(k, sitz, m, s, f)) return;
    if (m.ziel !== f.id) {
      const w = k.zufall() * 2 * Math.PI, r = ALIEN.griffWeite + 0.8 + k.zufall();
      m.ziel = f.id;
      m.zielSeit = k.zeit;
      m.griffUm = k.zeit + zufall(m.st.reaktion);
      m.daneben = k.zufall() < m.st.daneben ? { x: Math.cos(w) * r, z: Math.sin(w) * r } : null;
      m.faust = k.zufall() < m.st.faust;
    }
    // Durch die Gartentür hinterher; gegriffen wird erst, wenn die Hand in der Nähe ist.
    if (!drinnen(f) && weit(hand, f) > JAGD.greifnah) { fuehre(f); return; }
    // Wen die Faust umwarf, der wird sofort gepackt.
    const liegt = f.zustand === 'geworfen';
    if (!liegt && (k.zeit < m.griffUm || k.zeit < m.ruheBis)) { fuehre(f); return; }
    if (!liegt && m.faust && eigen.schlagPause === 0) {
      fuehre(f);
      if (weit(f, hand) < Math.min(JAGD.faustNah, SCHLAG.umkreis)) k.handeln(sitz, { art: 'schlag' });
      return;
    }
    if (eigen.griffPause > 0) { fuehre(f); return; }
    greife(m.daneben && f.tempo > 1 ? neben({ x: f.x + m.daneben.x, z: f.z + m.daneben.z }, f) : f, false);
  }

  return {
    name: 'bot-alien',
    start(_k: BotKontext): void {},
    schritt(k: BotKontext, _dt: number): void {
      const sitze = k.botSitze('alien');
      for (const sitz of merker.keys()) if (!sitze.includes(sitz)) merker.delete(sitz);
      for (const sitz of sitze) {
        if ((k.takt + sitz) % BLICK.alien !== 0) continue;
        let m = merker.get(sitz);
        if (!m) merker.set(sitz, m = neu(k));
        const s = k.sichtFuer(sitz), p = pflichtVon(s.alien);
        if (p) {
          // Es ist nicht da. Danach fängt es von vorn an zu suchen.
          m.druck = null; m.abgelegt = false; m.ziel = null; m.suche = null; m.gehoert = null; m.laerm = null;
          m.gesehen.clear();
          m.ruheBis = k.zeit + m.st.reaktion[1];
          if (s.ereignisse.some((e) => e.art === 'ausbruch')) m.alarm = true;
          if (p.stufe !== 'weg' || (m.alarm && !istWaffenspiel(p.spiel) && k.handeln(sitz, { art: 'aufhoeren' }))) continue;
          spiele(k, sitz, m, p);
          continue;
        }
        m.alarm = false;
        merke(k, m, s);
        jage(k, sitz, m, s);
      }
    },
    handeln: () => false,
    sicht: () => null,
  };
};
export const botAlien = botAlienMit('mittel');
