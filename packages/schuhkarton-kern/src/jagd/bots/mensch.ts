/**
 * Der Bot für Menschen.
 *
 * Er bekommt nur, was ein Gerät auch bekäme: k.sichtFuer(sitz) für jeden aus k.botSitze('mensch'), und handelt mit
 *   k.handeln(sitz, aktion). Merker je Sitz stehen in der Fabrik; wechselt der Sitz mitten in der Runde, fangen sie neu an.
 *
 * Ein Takt: hinsehen (lerne), vor einem Griff ausweichen und vor der Hand verschwinden (flucht), vor einer Schallwelle stillhalten (still),
 *   im Garten im Grünen kurz innehalten (lauert), sonst sich etwas vornehmen (vornehmen) und es Schritt für Schritt tun (laufeWeg, tue). Die Knackspiele stehen in knacker.ts.
 * Er weiß nur, was die Menschen herausgefunden haben: Welcher Ausgang geht und wo das Werkzeug liegt, muss auch er erst suchen, zwischen den
 *   Kästchen, die am Weg liegen. Die Stellen, an denen Werkzeug liegen kann, kennt er wie jemand, der das Haus schon öfter gesehen hat.
 *
 * Laufen ohne `folge` gilt bis zur nächsten Aktion, auch der Sprungknopf: Wer noch einmal springen will, lässt ihn
 *   dazwischen los. Zahlen: bots/werte.ts.
 */
import { ABLAGEN, AUSGAENGE, LAERMORT, DURCHGAENGE, FLIEGERWEG, FARBWEG, ROHRGAENGE, STEIGWEG, KAESTEN, KARTONWEGE, KASTENMASS, LEITER, STREICHE, TERRARIUMPLATZ, WERKZEUG_FUER, flaecheUnter, freieSicht, imKarton, istFrei, versteckBei } from '../arena.js';
import { imWasser, vorFisch } from '../beckenleben.js';
import { wirdGefuehrt } from '../bewegung.js';
import { WARTEPLATZ, hinterGlas } from '../biosphaere.js';
import { gedeckt } from '../deckung.js';
import { richtungImPlan, richtungIn } from '../garagenplan.js';
import { einstiegRichtung } from '../einstieg.js';
import { EIMERKNALL, KIPPPLATZ, aufEimerbrett } from '../eimerplatz.js';
import { DECKENRING } from '../fliegerplatz.js';
import { GARTENTORE, drinnen, inGarage, tormitte } from '../grund.js';
import { gruenBei, gruenRand } from '../gruen.js';
import { amWerk, wellenankunft } from '../horchen.js';
import { kartonweg } from '../karton.js';
import { KRACHMACHER } from '../krach.js';
import { imNetz } from '../lasernetz.js';
import { ROHRLOECHER, imRohr } from '../rohre.js';
import { LOECHER, tunnelBei, untenDrin } from '../tunnel.js';
import { imStadt } from '../stadt.js';
import { heimweg } from '../stadtnetz.js';
import { aliensIn, alleSchluessel, istVersorgt, streicheAus, vorEimer, zappeltakt } from '../tun.js';
import type { BotKontext, DurchgangZustand, Flaeche, Lauffigur, MenschSicht, Punkt, Punkt3, RegelteilFabrik, Sicht } from '../typen.js';
import { ALIEN, DT, ERKUNDEN, HORCHEN, MENSCH, NETZ, RITT, TRAGEN, WURF } from '../werte.js';
import { aufDemBrett, luftstick, neueFliegerhand, type Fliegerhand } from './flieger.js';
import { geradeFrei, handlichter, inSpanne, kennung, knotenBei, offenZu, lagemacher, netz, pflichtVon, sucheWege, weit, wegNach, type Karte, type Knoten, type Lage, type Wegstueck } from './gemeinsam.js';
import { knackzug, neueKnackhand, type Knackhand } from './knacker.js';
import { blattplan } from './blatthand.js';
import { netzplan } from './netzhand.js';
import { WANNE } from '../badezimmer.js';
import { DECKEL } from '../aquarium.js';
import { amDeckelweg } from '../beckenkoerper.js';
import { PLAETZE, TOR, amPlatz, platzBei, schwimmstick, weicheAus } from './schwimmer.js';
import { reitstick, rittLohnt, type Rittplan } from './ritt.js';
import { ausDerWanne } from './wasser.js';
import { BLICK, FLUCHT, MENSCHEN, STILL, VORHABEN, WEGE, WESEN, type MenschStaerke, type Spanne, type Staerke } from './werte.js';
import { eigeneFolge, geschickt, nimmtDenFlieger, springtHinaus, willReiten, zieheMensch, type MenschWesen } from './wesen.js';

/** Was er gerade vorhat. `ort` ist die Stelle, an der er es tut; `knoten` der nächste im Wegenetz. */
type Vorhaben = { knoten: number; ort: Punkt3; seit: number } & (
  | { art: 'schluessel'; nr: number }
  | { art: 'hinaus'; nr: number }
  /** Er sitzt im Tunnel fest, alle Löcher sind zu: Das nächste stemmt er auf. */
  | { art: 'stemmen'; nr: number }
  /** Nachsehen, ob es dort hinausgeht. */
  | { art: 'hinsehen'; nr: number }
  /** Nach Werkzeug suchen, wo welches liegen könnte (Nummer in ABLAGEN), und eines holen, das schon jemand gesehen hat. */
  | { art: 'suchen'; nr: number }
  | { art: 'holen' }
  /** Das Alien ärgern: Licht aus, Teller klirren lassen, Wasser aufdrehen. */
  | { art: 'streich'; nr: number }
  /** Aus Neugier: übers Klavier laufen oder auf eine Quietscheente treten (Nummer in KRACHMACHER). */
  | { art: 'klimpern'; nr: number }
  /** Die Kreatur befreien. */
  | { art: 'terrarium' }
  /** Zu ihr auf den Tisch, solange sie dort noch wartet. */
  | { art: 'aufsteigen' }
  /** Auf das Brett in der Garage und den Farbeimer hinunterkippen, sobald eine Hand darunter ist. */
  | { art: 'eimer' }
  /** Draußen: durch dieses Gartentor. */
  | { art: 'tor'; nr: number }
  /** In Deckung oder ins Dunkle. Danach wartet er dort, bis die Hand weg ist. */
  | { art: 'fort' }
);
interface Merker {
  /** Wie er ist (wesen.ts), seine Stärke damit, und woraus er alles würfelt, was daran hängt. */
  wesen: MenschWesen;
  st: MenschStaerke;
  eigen: () => number;
  /** Im Schuhkarton: ob er diesmal springt oder die Leiter nimmt, und wie lange er darauf besteht. */
  hinaus: { springt: boolean; bis: number } | null;
  gesehenUm: number;
  /** Was er über die Durchgänge weiß. Was fehlt, hat er noch nicht gesehen. */
  kennt: Map<number, DurchgangZustand>;
  /** Vorliebe je Ausgang und je Kästchen, in Sekunden. */
  laune: number[];
  suchlaune: number[];
  /** Hier lag nichts (Nummern in ABLAGEN). */
  abgesucht: Set<number>;
  kastenLaune: number[];
  /** Ab dann hätte er Lust auf einen Streich, wenn einer am Weg liegt. */
  streichAb: number;
  koederAb: number;
  klimpertAb: number;
  /** null: Darüber denkt er erst nach, wenn er aus dem Schuhkarton heraus ist. */
  terrariumAb: number | null;
  /** So oft ging ihm dort eben etwas daneben. */
  terrariumFehler: number;
  /** Ab dann lockt ihn der Farbeimer. Er hat dafür seine eigene Folge, damit alles andere bleibt, wie es war. */
  eimerAb: number;
  eimerwurf: () => number;
  vorhaben: Vorhaben | null;
  weg: Wegstueck[];
  /** Dann sucht er spätestens neu, und so schnell nicht noch einmal. */
  neuUm: number;
  gesuchtUm: number;
  /** Seit wann er an einem Übergang (Sprung, Kriechgang …) ist, null = er läuft. */
  uebergangSeit: number | null;
  /** Bei diesem Übergang war er schon in der Luft oder unterwegs. */
  hobAb: boolean;
  gesperrt: Map<string, number>;
  gefahr: { seit: number; reaktion: number } | null;
  /** So lange sieht er sich um, bevor er zu einem neuen Ziel losläuft. */
  ueberlegtBis: number;
  flucht: { bis: number; ort: Punkt } | null;
  /** Dasselbe im Aquarium: in diese Richtung, und mit dem Knopf hinauf oder ohne ihn hinab. */
  weicht: (Punkt & { springen: boolean; bis: number }) | null;
  /** Ob er sich auf diesem Weg durchs Wasser von einem Fisch ziehen lässt, wenn einer vorbeikommt. Gewürfelt beim Eintauchen; null: gerade nicht im Wasser. */
  fischt: boolean | null;
  /** Bis dahin wartet er in der Deckung. */
  wartetBis: number;
  /** Im Garten in diesem Grün: Bis dahin hält er darin inne, solange die Hand nah ist. */
  lauert: { nr: number; bis: number } | null;
  /** Seit wann er an dieser Stelle gegen etwas anläuft, siehe steckt(). */
  steckt: Punkt & { seit: number; zuletzt: number };
  springt: boolean;
  /** Die Welle, vor der er gerade überlegt hat, und ob er dabei stillhält. */
  welle: { seit: number; haelt: boolean } | null;
  /** In der Hand: der nächste Druck, für welchen Griff, und bis wann der Takt geht, für den er gedacht ist. */
  zappelt: { seit: number; bis: number; um: number } | null;
  /** Geschleudert am Boden: Dann drückt er das nächste Mal. */
  rappelt: number | null;
  versatz: Punkt;
  knack: Knackhand;
  /** An der Hecke und auf der Leiter: Dann kommt der nächste Zug. null, solange er nirgends hängt. */
  zugUm: number | null;
  /** Will er durch die Luft hinaus (bots/flieger.ts)? */
  fliegt: boolean;
  /** Ob er diesmal auf die Kreatur springen will: gewürfelt, sobald sie frei ist (`seit` ist ihr Beginn). `befreite`: Er war es, der sie herausließ. */
  reitet: { seit: number; will: boolean } | null;
  befreite: boolean;
  ritt: Rittplan | null;
  luft: Fliegerhand;
}
type Bild = { s: Sicht; ich: MenschSicht; f: Lauffigur; m: Merker; k: BotKontext; sitz: number; lage: Lage };

/** So viel mal so oft wie einen anderen reizt ihn das Terrarium: den Neugierigen, und den, der sich das leise Arbeiten zutraut. */
const reizt = ({ neugier, geschick }: MenschWesen): number => WESEN.unfug ** neugier * WESEN.zutrauen ** geschick;

/** `wesen`: nur für Proben, für den Ersten, Zweiten, Dritten, der mitspielt. Im Spiel zieht jeder sein eigenes. */
export const botMenschMit = (staerke: Staerke, wesen?: (nr: number) => Partial<MenschWesen>): RegelteilFabrik<BotKontext> => () => {
  const merker = new Map<number, Merker>(), lageFuer = lagemacher();
  const neu = (k: BotKontext): Merker => {
    // Zum Käfig und in die Rohre nach oben zieht ihn keine Laune; gewürfelt wird dafür auch nichts, damit alles andere bleibt, wie es war.
    const laune = DURCHGAENGE.map((d) => (d === FLIEGERWEG || d === STEIGWEG || d === FARBWEG ? 0 : k.zufall() * VORHABEN.laune));
    // Der erste Durchgang ist kein Ausgang, nach dieser Laune fragt niemand.
    const eigen = eigeneFolge(laune[0]! / VORHABEN.laune), w: MenschWesen = { ...zieheMensch(eigen), ...wesen?.(merker.size) };
    const eimerwurf = eigeneFolge(laune[1]! / VORHABEN.laune);
    return {
      eimerwurf, eimerAb: k.zeit + inSpanne(VORHABEN.eimer, eimerwurf()) / 2,
      wesen: w, st: geschickt(MENSCHEN[staerke], w), eigen, hinaus: null,
      gesehenUm: k.zeit, kennt: new Map(), laune, suchlaune: ABLAGEN.map(() => k.zufall() * VORHABEN.laune), abgesucht: new Set(), kastenLaune: KAESTEN.map(() => k.zufall() * VORHABEN.laune), streichAb: k.zeit + inSpanne(VORHABEN.streich, k.zufall()) / 2, koederAb: k.zeit + (k.zufall() * VORHABEN.koeder[0]) / 2,
      klimpertAb: w.neugier < WESEN.klimpertAb ? Infinity : k.zeit + inSpanne(VORHABEN.streich, eigen()) / 2, terrariumAb: null, terrariumFehler: 0, vorhaben: null, weg: [], neuUm: 0, gesuchtUm: -Infinity,
      uebergangSeit: null, hobAb: false, gesperrt: new Map(), gefahr: null, flucht: null, weicht: null, fischt: null, wartetBis: 0, lauert: null, ueberlegtBis: 0,
      steckt: { x: 0, z: 0, seit: 0, zuletzt: 0 }, springt: false, welle: null, zappelt: null, rappelt: null, versatz: { x: 0, z: 0 }, knack: neueKnackhand(), zugUm: null,
      fliegt: nimmtDenFlieger(w, eigeneFolge(1 - laune[0]! / VORHABEN.laune)()), luft: neueFliegerhand(), reitet: null, befreite: false, ritt: null,
    };
  };
  /** So viel mal mehr oder weniger als sonst, je nachdem, wie neugierig er ist. */
  const jeNeugier = ({ wesen: { neugier } }: Merker, mal: number): number => mal ** neugier;
  /** So viele Meter vor dem Rand des Lichts lässt er alles fallen. */
  const vorsicht = ({ wesen: { mut } }: Merker): number => FLUCHT.vorsicht - WESEN.vorsicht * mut;
  const laufe = ({ k, sitz, m, f }: Bild, x: number, z: number, springen = false): void => {
    if (f.blatt) {
      // Auf dem Blatt drückt er einmal je Landung.
      const wartet = f.blatt.lage === 'federt' && f.blatt.hin === null;
      if (!wartet) m.zugUm = null; else m.zugUm ??= k.zeit - f.blatt.seit + blattplan(f.blatt, m.st.zugtakt, k.zufall());
      k.handeln(sitz, { art: 'laufen', x, z, springen: false, zieht: m.zugUm !== null && k.zeit + DT >= m.zugUm });
      m.springt = false;
      return;
    }
    if (f.netz) {
      // Ebenso vor jeder Ebene des Lasernetzes, aber nur, wenn er auch weiterwill. Dreht er erst um, fängt der Takt neu an.
      const wartet = f.netz.lage === 'steht' && Math.sign(x) === f.netz.hin;
      if (!wartet) m.zugUm = null; else m.zugUm ??= k.zeit - f.netz.seit + netzplan(f.netz, m.st.zugtakt, k.zufall());
      k.handeln(sitz, { art: 'laufen', x, z, springen: false, zieht: m.zugUm !== null && k.zeit + DT >= m.zugUm });
      m.springt = false;
      return;
    }
    const haengt = Boolean(f.klettert ?? f.schwimmt ?? f.gang?.zug), zieht = haengt && !springen && m.zugUm !== null && k.zeit + DT >= m.zugUm;
    if (!haengt) m.zugUm = null; else if (zieht || m.zugUm === null) m.zugUm = k.zeit + inSpanne(m.st.zugtakt, k.zufall());
    k.handeln(sitz, { art: 'laufen', x, z, springen, zieht });
    m.springt = springen;
  };
  const steh = (b: Bild): void => laufe(b, 0, 0);
  const verwerfe = (m: Merker): void => { m.vorhaben = null; m.weg = []; m.uebergangSeit = null; };

  // -------------------------------------------------------------- Was er sieht

  function lerne({ s, ich, m }: Bild): void {
    for (const d of s.durchgaenge) if (d.zustand !== 'unbekannt') m.kennt.set(d.nr, d.zustand);
    if (untenDrin(ich.y)) return;
    for (const [nr, p] of ABLAGEN.entries()) if (!m.abgesucht.has(nr) && weit(p, ich) < ERKUNDEN.werkzeug) m.abgesucht.add(nr);
  }
  /** Ist das Alien da und kann etwas tun? */
  const alienDa = (s: Sicht): boolean => aliensIn(s).some((a) => !pflichtVon(a));
  /** In seinem Licht, oder kurz davor. Mauern und hohe Möbel halten es auf, und der Boden auch; im Schuhkarton und im Terrarium greift es niemanden. */
  const imLicht = ({ s, m }: Bild, p: Punkt3): boolean => !untenDrin(p.y) && !imKarton(p) && !hinterGlas(p) && handlichter(s).some((h) => weit(h, p) < h.licht + vorsicht(m) && freieSicht(h, p) && !gedeckt(h, p));

  // -------------------------------------------------------------- Fliehen

  /** Von der Hand weg, wohin am meisten Platz ist. */
  function ausweichen(b: Bild, vor: Punkt): Punkt {
    const { ich, k, lage } = b, dreh = k.zufall() * 0.5;
    let beste: Punkt = ich, wert = -Infinity;
    for (let i = 0; i < 12; i++) {
      const w = (i * Math.PI) / 6 + dreh;
      for (const l of [2.6, 1.4]) {
        const p = { x: ich.x + Math.sin(w) * l, y: ich.y, z: ich.z + Math.cos(w) * l };
        if (!geradeFrei(netz(), lage, ich, p) || !istFrei(p.x, p.y, p.z, lage.fest)) continue;
        const gut = weit(p, vor) * 1.4 + l * 0.3;
        if (gut > wert) { wert = gut; beste = p; }
        break;
      }
    }
    return beste;
  }

  /** true, wenn er gerade flieht oder sich versteckt und sonst nichts tut. */
  function flucht(b: Bild): boolean {
    const { s, ich, f, m, k } = b;
    if (m.weicht && f.taucht && k.zeit < m.weicht.bis) { laufe(b, m.weicht.x, m.weicht.z, m.weicht.springen); return true; }
    m.weicht = null;
    if (m.flucht) {
      const dx = m.flucht.ort.x - ich.x, dz = m.flucht.ort.z - ich.z, l = Math.hypot(dx, dz);
      if (k.zeit < m.flucht.bis && l > 0.25) { laufe(b, dx / l, dz / l, steckt(b)); return true; }
      m.flucht = null; m.neuUm = 0;
    }
    if (f.hochzug || (!f.amBoden && !f.klettert && !f.blatt && !f.taucht) || untenDrin(f.y) || imKarton(f) || hinterGlas(f)) return false;
    // Unter dem Tisch zählt nur, ob die Hand genau diesen Tisch will.
    // Im Grünen sieht es ihn nicht: Da schreckt ihn erst, wenn es zugreift, und im Heckengang nicht einmal das.
    const gruen = gruenBei(ich)?.art;
    if (gruen === 'heckengang') { m.gefahr = null; return false; }
    const unter = ich.geheim?.verdeckt ? versteckBei(ich.x, ich.y, ich.z, s.dinge)?.nr ?? null : null;
    const schatten = aliensIn(s).map(({ anlauf, greift, hand }) => {
      const p = anlauf ?? (greift && !gruen ? { ...hand, ding: null } : null), nah = anlauf ? ALIEN.griffWeite + FLUCHT.daneben : FLUCHT.heran;
      return p && (unter === null ? p.ding === null && weit(p, ich) < nah : p.ding === unter) ? p : null;
    }).find((p) => p !== null);
    if (!schatten) { m.gefahr = null; return false; }
    m.gefahr ??= { seit: k.zeit, reaktion: inSpanne(m.st.reaktion, k.zufall()) * (k.zufall() < m.st.uebersieht ? 2 : 1) };
    if (k.zeit - m.gefahr.seit < m.gefahr.reaktion) return false;
    // An der Hecke kommt er nicht weg, nur hinunter. Von der Liane springt er ab.
    if (f.blatt) { m.gefahr = null; verwerfe(m); m.neuUm = 0; laufe(b, 1, 0); return true; }
    if (f.klettert) { m.gefahr = null; verwerfe(m); m.neuUm = 0; laufe(b, 0, 0, !m.springt); return true; }
    if (f.taucht) { m.weicht = { ...weicheAus(f, schatten), bis: k.zeit + inSpanne(FLUCHT.dauer, k.zufall()) }; m.gefahr = null; verwerfe(m); m.neuUm = 0; return true; }
    verwerfe(m);
    m.flucht = { ort: ausweichen(b, schatten), bis: k.zeit + inSpanne(FLUCHT.dauer, k.zufall()) };
    m.gefahr = null;
    return true;
  }

  /** Mitten im Grünen, und die Hand sucht in der Nähe: kurz innehalten, bis sie anderswo nachsieht. In jeder Deckung nur einmal. */
  function lauert({ s, ich, m, k }: Bild): boolean {
    const g = gruenBei(ich);
    if (!g) { m.lauert = null; return false; }
    if (gruenRand(g, ich) < FLUCHT.lauertTief || !aliensIn(s).some((a) => !pflichtVon(a) && !a.traegt && weit(a.hand, ich) < FLUCHT.lauert)) return false;
    if (m.lauert?.nr !== g.nr) m.lauert = { nr: g.nr, bis: k.zeit + inSpanne(FLUCHT.lauertBis, k.zufall()) };
    return k.zeit < m.lauert!.bis;
  }

  /**
   * Gleich läuft die Schallwelle über ihn hinweg: vom Riegel ablassen, denn dort hörte sie ihn immer, und stehen bleiben. Danach macht er weiter. Im
   * Versteck findet sie ihn ohnehin nicht, unten und offen im Garten hilft Stillhalten nichts (in den Rohren und im Grünen schon), und im Schuhkarton sieht es ihn sowieso.
   */
  function still(b: Bild): boolean {
    const { s, ich, f, m, k } = b, w = aliensIn(s).map((a) => a.horcht).filter((x) => x !== null).sort((x, y) => wellenankunft(x, ich) - wellenankunft(y, ich)).find((x) => k.zeit <= wellenankunft(x, ich) + HORCHEN.nachsicht + STILL.nachher);
    if (!w || (imRohr(ich.y) ? false : ich.geheim?.verdeckt || (!drinnen(ich) && !gruenBei(ich))) || imKarton(ich) || f.gang || f.hochzug || f.schlupf || (!f.amBoden && !f.taucht)) return false;
    if (m.welle?.seit !== w.seit) m.welle = { seit: w.seit, haelt: k.zufall() < m.st.haeltStill };
    const da = wellenankunft(w, ich);
    if (!m.welle!.haelt || k.zeit < da - STILL.vorher || k.zeit > da + HORCHEN.nachsicht + STILL.nachher) return false;
    if (amWerk(ich.zustand)) k.handeln(b.sitz, { art: 'lassen' });
    steh(b);
    return true;
  }

  /** Das nächste Versteck oder das nächste Dunkel, je nachdem, was schneller geht. */
  function fort(b: Bild, karte: Karte): Vorhaben | null {
    const { k, s, lage } = b, n = netz(), haende = aliensIn(s).map((a) => a.hand);
    let beste: Knoten | null = null, wert = Infinity;
    for (const x of n.knoten) {
      const verdeckt = lage.deckt[x.nr] === 1, d = karte.dauer[x.nr]! - (verdeckt ? FLUCHT.liebsterTisch : 0) + (verdeckt && haende.some((hand) => weit(x, hand) < FLUCHT.handnah) ? FLUCHT.handnahKostet : 0);
      if (d >= wert || !(verdeckt || !imLicht(b, x))) continue;
      wert = d; beste = x;
    }
    return beste && { art: 'fort', knoten: beste.nr, ort: beste, seit: k.zeit };
  }

  // -------------------------------------------------------------- Sich etwas vornehmen

  /** Von hier plant er los: am nächsten Knoten, zu dem nichts dazwischensteht, sonst am nächsten überhaupt. */
  function startBei(ich: Punkt3, fest: readonly Flaeche[]): number {
    if (imWasser(ich)) { const p = PLAETZE[platzBei(ich)] ?? TOR; return knotenBei(netz(), p, 1); }
    const frei = knotenBei(netz(), ich, 3, (n) => offenZu(ich, n, fest));
    return frei >= 0 ? frei : knotenBei(netz(), ich);
  }

  function karteFuer({ s, ich, m, k, lage }: Bild): Karte {
    for (const [weg, bis] of m.gesperrt) if (bis < k.zeit) m.gesperrt.delete(weg);
    const zu = new Set(DURCHGAENGE.filter((d) => (d.karton ? s.durchgaenge[d.nr]!.zustand !== 'offen' : m.kennt.get(d.nr) === 'zu' || (d.art === 'bretterloch' && m.kennt.get(d.nr) !== 'offen') || (d.art === 'brett' && s.durchgaenge[d.nr]!.zustand !== 'offen'))).map((d) => d.nr));
    // Aus dem Schuhkarton nimmt er den Weg, auf den er sich festgelegt hat, sofern es ihn gibt.
    if (m.hinaus && k.zeit < m.hinaus.bis && kartonweg(s.durchgaenge)) for (const d of m.hinaus.springt ? [LEITER] : KARTONWEGE) zu.add(d.nr);
    // Im Garten hängt die Hand ohnehin gleich über ihm und kommt mit. Machte sie dort jeden Weg teuer, liefe er vor ihr hin und her, statt zum Tor. Sonst zählt ihr Licht bis dorthin, wo er alles
    // fallen lässt: Der Weg führte ihn sonst immer wieder hinein.
    const haende = handlichter(s).filter((h) => !imGarten(ich) || weit(h, ich) >= FLUCHT.klebt).map((h) => ({ ...h, licht: h.licht + vorsicht(m) - FLUCHT.vorsicht }));
    return sucheWege(netz(), { start: startBei(ich, lage.fest), zu, gesperrt: new Set(m.gesperrt.keys()), haende, lage });
  }

  /** Das Kästchen, das er am schnellsten offen hätte. Jeder nimmt sich ein eigenes, solange es genug gibt. */
  function schluessel({ s, m, k, ich, lage }: Bild, karte: Karte): Vorhaben | null {
    let beste: Vorhaben | null = null, wert = Infinity;
    for (const x of KAESTEN) {
      const stand = s.kaesten[x.nr]!;
      if (stand.zustand !== 'zu') continue;
      const besetzt = s.menschen.some((f) => f.id !== ich.id && f.zustand === 'knackt' && weit(f, x) < 1.6);
      const plaetze = [[0, 1], [0, -1], [1, 0], [-1, 0]].map(([i, j]) => ({ x: x.x + i! * (KASTENMASS.b / 2 + 0.45), y: x.y, z: x.z + j! * (KASTENMASS.t / 2 + 0.45) }));
      for (const ort of plaetze) {
        const knoten = knotenBei(netz(), ort, 1);
        if (knoten < 0) continue;
        const w = karte.dauer[knoten]! + (stand.riegel - stand.auf) * VORHABEN.riegel + m.kastenLaune[x.nr]! * jeNeugier(m, WESEN.laune) + (besetzt ? VORHABEN.besetzt - WESEN.dazu * m.wesen.teamgeist : 0) - (m.vorhaben?.art === 'schluessel' && m.vorhaben.nr === x.nr ? VORHABEN.treue : 0);
        // Ob dort Platz ist, zuletzt: Das fragt nach allem, was im Haus steht.
        if (w < wert && istFrei(ort.x, ort.y, ort.z, lage.fest)) { wert = w; beste = { art: 'schluessel', nr: x.nr, knoten, ort, seit: k.zeit }; }
      }
    }
    return beste;
  }

  /** Liegt eine Stelle für einen Streich in der Nähe und geht dort gerade einer? */
  function streich({ s, m, k }: Bild, karte: Karte): Vorhaben | null {
    // Ist niemand da, den der Köder lockt, lässt er ihn stehen.
    const da = aliensIn(s).some((a) => a.pflicht === null);
    let beste: Vorhaben | null = null, wert = Infinity;
    for (const { nr, bereit } of streicheAus(s)) {
      const koeder = LAERMORT[nr] !== undefined, geht = bereit && k.zeit >= (koeder ? m.koederAb : m.streichAb) && (da || !koeder);
      const { x, y, z } = STREICHE[nr]!, knoten = geht ? knotenBei(netz(), { x, y, z }, 1) : -1;
      if (knoten < 0 || karte.dauer[knoten]! >= Math.min(wert, (koeder ? VORHABEN.koederWeit : VORHABEN.streichWeit) * jeNeugier(m, WESEN.umweg))) continue;
      wert = karte.dauer[knoten]!;
      beste = { art: 'streich', nr, knoten, ort: { x, y, z }, seit: k.zeit };
    }
    if (beste || k.zeit < m.klimpertAb) return beste;
    wert = WESEN.klimpertWeit;
    for (const { nr, art, x, z } of KRACHMACHER) {
      const knoten = art === 'klavier' || art === 'ente' ? knotenBei(netz(), { x, y: 0, z }, 1) : -1;
      if (knoten >= 0 && karte.dauer[knoten]! < wert) { wert = karte.dauer[knoten]!; beste = { art: 'klimpern', nr, knoten, ort: { x, y: 0, z }, seit: k.zeit }; }
    }
    return beste;
  }

  /**
   * Steht das Terrarium in der Nähe, ist frei, und hat er Lust darauf? Ohne Alien im Haus wäre es verschenkt. Ein näheres Kästchen geht vor, dem
   * Geschickten auch ein weiteres (sonst säße gerade der dort, der die meisten Schlüssel holt); der Neugierige lässt es eher stehen.
   */
  function befreien(b: Bild, karte: Karte): Vorhaben | null {
    const { s, ich, m, k } = b;
    const dabei = m.vorhaben?.art === 'terrarium' && amWerk(ich.zustand);
    m.terrariumAb ??= k.zeit + inSpanne(VORHABEN.terrarium, m.eigen()) / reizt(m.wesen) / 2;
    if (!dabei && (!s.terrarium.bereit || s.terrarium.besetzt || k.zeit < m.terrariumAb || !aliensIn(s).some((a) => a.pflicht === null))) return null;
    // Kann er schon hinaus, hält er sich damit nicht mehr auf.
    if (!dabei && alleSchluessel(s.schluessel) && AUSGAENGE.some((d) => bereit(b, d.nr))) return null;
    const { x, y, z } = TERRARIUMPLATZ, knoten = knotenBei(netz(), { x, y, z }, 1);
    if (knoten < 0 || (!dabei && karte.dauer[knoten]! >= VORHABEN.terrariumWeit * jeNeugier(m, WESEN.umweg))) return null;
    const kasten = dabei || alleSchluessel(s.schluessel) ? null : schluessel(b, karte);
    return kasten && karte.dauer[kasten.knoten]! + VORHABEN.schluessel - WESEN.kasten * (m.wesen.geschick - m.wesen.neugier) < karte.dauer[knoten]! ? null : { art: 'terrarium', knoten, ort: { x, y, z }, seit: k.zeit };
  }

  /** Die Kreatur sitzt eben frei auf ihrem Tisch: Will er reiten, und kommt er noch rechtzeitig, läuft er hin. Den Rest macht `reiten`. */
  function aufsteigen({ s, m, k }: Bild, karte: Karte): Vorhaben | null {
    const c = s.kreatur;
    if (c?.lage !== 'wartet' || c.reiter !== null || !m.reitet?.will || !rittLohnt(s)) return null;
    const { x, y, z } = WARTEPLATZ, knoten = knotenBei(netz(), { x, y, z }, 1);
    return knoten < 0 || k.zeit + karte.dauer[knoten]! > c.seit + c.dauer ? null : { art: 'aufsteigen', knoten, ort: { x, y, z }, seit: k.zeit };
  }

  /** Wie weit ist die nächste Hand von der Stelle weg, an der der Farbeimer aufschlägt? */
  const handAmEimer = ({ s }: Bild): number => Math.min(...aliensIn(s).filter((a) => !pflichtVon(a)).map(({ hand }) => (inGarage(hand) ? weit(hand, EIMERKNALL) : Infinity)));
  /** Sucht das Alien in der Garage, ist der Eimer da und der Weg hinauf kurz: Dann reizt es ihn. Kann er schon hinaus, hält er sich damit nicht mehr auf. */
  function eimer(b: Bild, karte: Karte): Vorhaben | null {
    const { s, m, k } = b, dabei = m.vorhaben?.art === 'eimer';
    if (s.eimer.lage !== 'steht' || handAmEimer(b) > VORHABEN.eimerHand || (dabei ? k.zeit - m.vorhaben!.seit > VORHABEN.eimerWartet : k.zeit < m.eimerAb)) return null;
    if (!dabei && alleSchluessel(s.schluessel) && AUSGAENGE.some((d) => bereit(b, d.nr))) return null;
    const { x, y, z } = KIPPPLATZ, knoten = knotenBei(netz(), { x, y, z }, 1);
    if (knoten < 0 || (!dabei && karte.dauer[knoten]! >= VORHABEN.eimerWeit * jeNeugier(m, WESEN.umweg))) return null;
    if (!dabei) m.eimerAb = k.zeit + inSpanne(VORHABEN.eimer, m.eimerwurf()) / jeNeugier(m, WESEN.unfug);
    return { art: 'eimer', knoten, ort: { x, y, z }, seit: k.zeit };
  }

  /** Geht es hier hinaus, sobald alle Schlüssel da sind? */
  // Gesperrt (das Wurmloch während der Inkursion) zählt nicht: Sonst stünden sie davor und warteten auf eine Scheibe, durch die nichts geht.
  const bereit = ({ s, m }: Bild, nr: number): boolean => { const weiss = m.kennt.get(nr); return !s.durchgaenge[nr]!.gesperrt && (weiss === 'offen' || (weiss === 'verriegelt' && istVersorgt(s.durchgaenge[nr]!, s.werkzeuge))); };
  /**
   * Was vor dem Ausbruch noch fehlt, das Nächste zuerst: Schlüssel, ein Ausgang, der geht, und sein Werkzeug. Mit einem Ausgang, für den es alles
   * hat, sucht niemand weiter.
   */
  function vorbereiten(b: Bild, karte: Karte): Vorhaben | null {
    const { s, m, k } = b;
    let beste = alleSchluessel(s.schluessel) ? null : schluessel(b, karte), wert = beste ? karte.dauer[beste.knoten]! + VORHABEN.schluessel - WESEN.kasten * m.wesen.geschick : Infinity;
    if (AUSGAENGE.some((d) => bereit(b, d.nr))) return beste;
    const nimm = (was: { art: 'hinsehen' | 'suchen'; nr: number } | { art: 'holen' }, p: Punkt, y: number, dazu: number): void => {
      const knoten = knotenBei(netz(), { ...p, y }, 1), treu = m.vorhaben?.art === was.art && m.vorhaben.knoten === knoten ? VORHABEN.treue : 0, w = knoten < 0 ? Infinity : karte.dauer[knoten]! + dazu - treu;
      if (w < wert) { wert = w; beste = { ...was, knoten, ort: { x: p.x, y, z: p.z }, seit: k.zeit }; }
    };
    for (const w of s.werkzeuge) if (!w.da) nimm({ art: 'holen' }, w, w.y, w.art === WERKZEUG_FUER.wurmloch ? -VORHABEN.ring : 0);
    for (const d of AUSGAENGE) if (!m.kennt.has(d.nr)) nimm({ art: 'hinsehen', nr: d.nr }, d.a, d.a.y, VORHABEN.hinsehen + m.laune[d.nr]!);
    // Überall war er schon: Dann hat er etwas übersehen und fängt von vorn an.
    if (m.abgesucht.size === ABLAGEN.length) m.abgesucht.clear();
    for (const [nr, p] of ABLAGEN.entries()) if (!m.abgesucht.has(nr)) nimm({ art: 'suchen', nr }, p, p.y, VORHABEN.suchen + m.suchlaune[nr]! * jeNeugier(m, WESEN.laune));
    return beste;
  }

  /** Zum Käfig mit der Hakenkanone, und hängt das Seil, dorthin. Ist das Loch verstopft, schießt er zuerst den Kaugummi weg. Von da an führt ihn luft(). Hinsehen muss er vorher nicht: Der Käfig steht jede Runde da und ist nie vernagelt. */
  function zumFlieger({ s, m, k }: Bild, karte: Karte): Vorhaben | null {
    if (!m.fliegt || (s.flieger.seil === null && !alleSchluessel(s.schluessel))) return null;
    // Einmal versucht er es. Wird nichts daraus, nimmt er einen Ausgang wie alle anderen.
    m.luft.seit ??= k.zeit;
    if (k.zeit - m.luft.seit > VORHABEN.fliegerVersucht) { m.fliegt = false; return null; }
    const ort = s.flieger.seil === null || s.flieger.gummi !== null ? FLIEGERWEG.a : { ...DECKENRING, y: 0 }, knoten = knotenBei(netz(), ort, 1);
    // Kommt er dort nicht hin, geht er wie alle anderen.
    if (knoten < 0 || !Number.isFinite(karte.dauer[knoten]!)) return null;
    return { art: 'hinaus', nr: FLIEGERWEG.nr, knoten, ort, seit: k.zeit };
  }
  /** Der Ausgang, durch den er am schnellsten draußen wäre. */
  function hinaus(b: Bild, karte: Karte): Vorhaben | null {
    const { s, m, k } = b;
    let beste: Vorhaben | null = null, wert = Infinity;
    for (const d of AUSGAENGE) {
      const knoten = knotenBei(netz(), d.a, 1);
      if (knoten < 0 || !bereit(b, d.nr)) continue;
      const { riegel, auf, zustand } = s.durchgaenge[d.nr]!, rest = zustand === 'offen' ? 0 : (riegel - auf) * VORHABEN.riegel;
      const w = karte.dauer[knoten]! + rest + m.laune[d.nr]! - (m.vorhaben?.art === 'hinaus' && m.vorhaben.nr === d.nr ? VORHABEN.treue : 0);
      if (w >= wert) continue;
      wert = w;
      beste = { art: 'hinaus', nr: d.nr, knoten, ort: d.a, seit: k.zeit };
    }
    return beste;
  }

  /** Das Gartentor, bei dem er am schnellsten ist. Hängt die Hand davor, ist es ein anderes. */
  function zumTor({ m, k }: Bild, karte: Karte): Vorhaben | null {
    let beste: Vorhaben | null = null, wert = Infinity;
    for (const t of GARTENTORE) {
      const ort = { ...tormitte(t), y: 0 }, knoten = knotenBei(netz(), ort, 2), w = knoten < 0 ? Infinity : karte.dauer[knoten]! - (m.vorhaben?.art === 'tor' && m.vorhaben.nr === t.nr ? VORHABEN.tortreue : 0);
      if (w < wert) { wert = w; beste = { art: 'tor', nr: t.nr, knoten, ort, seit: k.zeit }; }
    }
    return beste;
  }

  function stemmen({ s, ich, k }: Bild, karte: Karte): Vorhaben | null {
    if (!untenDrin(ich.y) || imRohr(ich.y) || imStadt(ich.y)) return null;
    const { netz: hier } = tunnelBei(ich.x, ich.z).tunnel, loecher = [...LOECHER.entries()].filter(([, l]) => l.netz === hier);
    if (loecher.some(([nr]) => s.durchgaenge[nr]!.zustand === 'offen')) return null;
    let beste: Vorhaben | null = null, wert = Infinity;
    for (const [nr] of loecher) {
      const ort = DURCHGAENGE[nr]!.b, knoten = knotenBei(netz(), ort, 1);
      if (knoten < 0 || karte.dauer[knoten]! >= wert) continue;
      wert = karte.dauer[knoten]!;
      beste = { art: 'stemmen', nr, knoten, ort, seit: k.zeit };
    }
    return beste;
  }

  function vornehmen(b: Bild, karte: Karte): Vorhaben | null {
    const { s, ich, m, k } = b, fest = stemmen(b, karte);
    if (fest) return fest;
    if (imGarten(ich)) return zumTor(b, karte);
    // Oben hinter dem Eimer wartet er ja gerade auf das Licht.
    const oben = m.vorhaben?.art === 'eimer' && aufEimerbrett(ich) ? eimer(b, karte) : null;
    if (oben) return oben;
    if (imLicht(b, ich)) {
      m.wartetBis = k.zeit + inSpanne(FLUCHT.nachwarten, k.zufall()) / WESEN.nachwarten ** m.wesen.mut;
      const v = m.vorhaben, d = v?.art === 'hinaus' ? s.durchgaenge[v.nr]! : v?.art === 'schluessel' ? s.kaesten[v.nr]! : null, dran = d !== null && ich.zustand === 'knackt' && d.auf === d.riegel - 1 && d.fortschritt >= VORHABEN.gleichOffen - WESEN.gleichOffen * m.wesen.mut;
      if (dran) return v;
      return ich.geheim?.verdeckt ? { art: 'fort', knoten: knotenBei(netz(), ich), ort: { x: ich.x, y: ich.y, z: ich.z }, seit: k.zeit } : fort(b, karte);
    }
    if (k.zeit < m.wartetBis && m.vorhaben?.art === 'fort') return m.vorhaben;
    return aufsteigen(b, karte) ?? streich(b, karte) ?? zumFlieger(b, karte) ?? befreien(b, karte) ?? eimer(b, karte) ?? (alleSchluessel(s.schluessel) ? hinaus(b, karte) : null) ?? vorbereiten(b, karte);
  }

  // -------------------------------------------------------------- Laufen

  /** Er will laufen und kommt nicht vom Fleck: meist eine Kante, da hilft ein Sprung. Nur wer läuft, fragt das. */
  function steckt({ m, f, k }: Bild): boolean {
    const { steckt: x } = m;
    if (k.zeit - x.zuletzt > 0.15 || weit(x, f) > 0.2) { x.x = f.x; x.z = f.z; x.seit = k.zeit; }
    x.zuletzt = k.zeit;
    return f.amBoden && k.zeit - x.seit > WEGE.steckt && !m.springt;
  }
  /** Dort drückt man nichts, man läuft geradeaus hinein und gleicht dabei aus, was man daneben steht. */
  function insRohr(b: Bild, gang: number): void {
    const l = ROHRLOECHER[gang - ROHRGAENGE[0]!.nr]!, { f } = b, seite = imRohr(f.y) ? 1 : -1, quer = 1.5 * ((f.x - l.x) * l.nz - (f.z - l.z) * l.nx);
    laufe(b, l.nx * seite - l.nz * quer, l.nz * seite + l.nx * quer);
  }

  /** Genauso das zweite Rohr: im Bauplan der Garage unten weiter gegen die Wand nach -z, oben nach -x unter die Haube. */
  function insFarbrohr(b: Bild): void {
    const { f } = b, { a, b: oben } = FARBWEG, quer = (d: number): number => Math.max(-0.5, Math.min(0.5, 1.5 * d));
    const ziel = imRohr(f.y) ? a : oben, weg = richtungImPlan({ x: ziel.x - f.x, z: ziel.z - f.z }), r = richtungIn(imRohr(f.y) ? { x: quer(weg.x), z: -1 } : { x: -1, z: quer(weg.z) });
    laufe(b, r.x, r.z);
  }

  /** Und durch jeden anderen offenen Durchgang. */
  function hinein(b: Bild, nr: number): void { const r = einstiegRichtung(b.f, nr); laufe(b, r?.x ?? 0, r?.z ?? 0); }

  /** Im Aquarium: zum Platz, den er sich vorgenommen hat, oder zur unteren Wasserhaut und dort zu Fuß hinaus. Hängt er an einem Fisch, lenkt er den genauso und lässt am Ziel los. */
  function schwimmeWeg(b: Bild, { kante }: Wegstueck): boolean {
    const { m, f, k, s, sitz } = b, n = netz(), nach = n.knoten[kante.nach]!, ziel = kante.art === 'schwimmen' ? PLAETZE.find((p) => p.x === nach.x && p.z === nach.z) ?? TOR : TOR;
    if (amPlatz(f, ziel) || (ziel === TOR && f.y < 0.6 && weit(f, TOR) < 1)) {
      if (kante.art === 'schwimmen') { m.weg.shift(); if (m.weg.length === 0) return false; }
      // Durch die Haut: geradeaus hinaus, bis ihn das Netz wieder hat.
      if (ziel === TOR) { m.weg = m.weg.filter((w) => !imWasser(n.knoten[w.kante.nach]!)); laufe(b, Math.max(-0.5, Math.min(0.5, TOR.x - f.x)), -1); return true; }
      return laufeWeg(b);
    }
    const { x, z, springen } = schwimmstick(f, ziel, k.zeit), rest = Math.hypot(ziel.x - f.x, ziel.y - f.y, ziel.z - f.z);
    if (f.taucht!.fisch !== null && rest < VORHABEN.fischLos) { laufe(b, x, z, !m.springt && f.taucht!.druck === 0); return true; }
    m.fischt ??= k.zufall() < VORHABEN.fischt * jeNeugier(m, WESEN.unfug);
    if (m.fischt && f.taucht!.fisch === null && rest > VORHABEN.fischWeit && vorFisch(f, s.fische, k.zeit) !== null) { m.fischt = false; k.handeln(sitz, { art: 'tun' }); }
    laufe(b, x, z, springen);
    return true;
  }

  /** Ein Schritt auf dem Weg. true, solange noch Weg vor ihm liegt. */
  function laufeWeg(b: Bild): boolean {
    const { m, f, k } = b, n = netz(), stueck = m.weg[0];
    if (!stueck) return false;
    if (f.taucht) return schwimmeWeg(b, stueck);
    const { kante } = stueck, ziel = n.knoten[kante.nach]!, von = n.knoten[stueck.von]!;
    if (f.netz) {
      // Im Lasernetz zählt nur die Richtung: dorthin, wo sein Weg es wieder verlässt. Endet er darin, bleibt er auf dem Platz, der am nächsten liegt.
      const raus = m.weg.findIndex((w) => !imNetz(n.knoten[w.kante.nach]!)), p = n.knoten[m.weg[raus < 0 ? m.weg.length - 1 : raus]!.kante.nach]!;
      if (raus < 0 && Math.abs(p.x - f.x) <= NETZ.abstand / 2 + 0.01) { m.weg = []; return false; }
      laufe(b, Math.sign(p.x - f.x), 0);
      if (raus > 0) m.weg.splice(0, raus);
      return true;
    }
    if (kante.art === 'gehen') {
      // So weit vorausschauen, wie es geradeaus geht. Sonst liefe er im Zickzack über das Raster.
      let bis = 0;
      const hier = { x: f.x, y: f.y, z: f.z }, lage = m.weg.length > 1 ? { ...b.lage, fest: amWeg(hier, m.weg.slice(1, 13).map((w) => n.knoten[w.kante.nach]!), b.lage.fest) } : b.lage;
      while (bis + 1 < m.weg.length && bis < 12 && m.weg[bis + 1]!.kante.art === 'gehen' && geradeFrei(n, lage, hier, n.knoten[m.weg[bis + 1]!.kante.nach]!)) bis++;
      const p = n.knoten[m.weg[bis]!.kante.nach]!, danach = m.weg[bis + 1], genau = !danach || danach.kante.art !== 'gehen';
      // Reicht der Blick nur bis zur nächsten Stelle, ist es eng: Dort zielt er ohne Versatz. Sonst schöbe der ihn an einer Türöffnung genau gegen die Mauerecke, und er hüpfte dort auf der Stelle.
      const v = genau || bis === 0 ? 0 : 1, dx = p.x + v * m.versatz.x - f.x, dz = p.z + v * m.versatz.z - f.z, l = Math.hypot(dx, dz);
      if (l < (genau ? 0.14 : 0.35)) { m.weg.splice(0, bis + 1); return m.weg.length > 0 ? laufeWeg(b) : false; }
      if (f.amBoden && Math.abs(f.y - p.y) > 0.5) { m.weg = []; m.neuUm = 0; return true; }
      // Kurz vor einer genauen Stelle langsamer, ein Takt ist 24 cm, unten doppelt so viel.
      const t = genau ? Math.min(1, Math.max(0.2, l / (untenDrin(f.y) ? 0.44 : 0.22))) : 1;
      laufe(b, (dx / l) * t, (dz / l) * t, steckt(b));
      if (k.zeit - m.steckt.seit > WEGE.aufgeben) { m.steckt.seit = k.zeit; m.neuUm = 0; m.versatz = { x: k.zufall() - 0.5, z: k.zufall() - 0.5 }; }
      return true;
    }
    // Will er schwimmen und steht noch in der Wasserhaut, geht er erst ganz hinein. Ein Absprung ist das nicht: Sonst hielte er den Weg für versperrt und stünde dort herum.
    if (kante.art === 'schwimmen' && weit(f, TOR) < 2) { laufe(b, Math.max(-0.5, Math.min(0.5, TOR.x - f.x)), 1); return true; }
    if (m.uebergangSeit === null) { m.uebergangSeit = k.zeit; m.hobAb = false; }
    const vorbei = k.zeit - m.uebergangSeit, da = f.amBoden && m.hobAb && Math.abs(f.y - ziel.y) < 0.35 && weit(f, ziel) < (kante.art === 'gang' ? 0.9 : 1.2);
    if (da) { m.uebergangSeit = null; m.weg.shift(); return laufeWeg(b); }
    // Wieder dort, wo er losging: daneben. Dann neu suchen, statt die Zeit abzuwarten.
    if ((m.hobAb && f.amBoden && vorbei > 0.3) || vorbei > kante.kosten + 2.2) {
      m.gesperrt.set(kennung(stueck.von, kante.nach), k.zeit + WEGE.sperre);
      verwerfe(m); m.neuUm = 0;
      return true;
    }
    m.hobAb ||= !f.amBoden;
    if (kante.art === 'gang') {
      steh(b);
      // Noch halb im Versteck daneben: Da ginge er nicht hindurch und hielte es für versperrt.
      if (f.schlupf) return true;
      if (DURCHGAENGE[kante.gang!]!.art === 'rohrloch') { if (!f.gang) insRohr(b, kante.gang!); return true; }
      if (kante.gang === FARBWEG.nr) { if (!f.gang) insFarbrohr(b); return true; }
      // Aus dem Schuhkarton geht es oben von selbst, wenn man hineinläuft; nur zur Leiter drückt man. Der Sprung davor gilt schon gut einen Meter daneben als
      // geschafft: Wer zu kurz gelandet ist, läuft deshalb weiter auf das Loch zu, statt davor zu stehen, bis er den Weg verwirft.
      const { karton, art } = DURCHGAENGE[kante.gang!]!;
      if (karton && art !== 'leiter' && !f.gang && f.amBoden) {
        const dx = ziel.x - f.x, dz = ziel.z - f.z, l = Math.hypot(dx, dz) || 1;
        laufe(b, dx / l, dz / l, steckt(b));
        return true;
      }
      if (f.gang || (karton && art !== 'leiter')) return true;
      if (b.s.durchgaenge[kante.gang!]!.zustand === 'offen' && !untenDrin(f.y)) { hinein(b, kante.gang!); return true; }
      if (!k.handeln(b.sitz, { art: 'tun' })) { if (!karton) m.kennt.set(kante.gang!, 'zu'); verwerfe(m); m.neuUm = 0; }
      return true;
    }
    const r = kante.richtung ?? { x: 0, z: 0 };
    // Beim Fallen steuert er zur Landestelle, aber nie zurück zur Kante: Dort zöge er sich gleich wieder hoch.
    if (kante.art === 'fallen' && !f.amBoden) { const vor = Math.min(1, Math.max(0, ((ziel.x - f.x) * r.x + (ziel.z - f.z) * r.z) * 3)); laufe(b, r.x * vor, r.z * vor); return true; }
    laufe(b, r.x, r.z, kante.art === 'springen' && Math.abs(von.y - f.y) < 0.35 && vorbei < 0.18);
    return true;
  }

  // -------------------------------------------------------------- Tun

  function knacke({ s, m, k, sitz }: Bild): void {
    const spiel = s.ich.knack, zug = spiel && knackzug(m.knack, spiel, k.zeit, m.st, () => k.zufall());
    if (zug) k.handeln(sitz, { art: 'knack', nr: spiel.nr + 1, zug });
  }

  /** Nachsehen und Suchen ist erledigt, sobald er die Stelle sieht: Bis ganz hin muss er nicht. */
  const hatGesehen = ({ s, m }: Bild, v: Vorhaben): boolean =>
    (v.art === 'hinsehen' && m.kennt.has(v.nr)) || (v.art === 'suchen' && m.abgesucht.has(v.nr)) || (v.art === 'holen' && !s.werkzeuge.some((w) => !w.da && weit(w, v.ort) < 0.1));
  /** Er ist da. false, wenn das Vorhaben erledigt oder hinfällig ist. */
  function tue(b: Bild, v: Vorhaben): boolean {
    const { s, ich, f, m, k, sitz } = b;
    // Die letzten Zentimeter bis zum Zaun: geradeaus weiter.
    if (v.art === 'tor') { const dx = v.ort.x - ich.x, dz = v.ort.z - ich.z, l = Math.hypot(dx, dz) || 1; laufe(b, dx / l, dz / l, steckt(b)); return true; }
    if (v.art === 'fort') { steh(b); return imLicht(b, ich) || k.zeit < m.wartetBis; }
    // Alle Schlüssel sind da, während er noch am letzten Kästchen sitzt: weiter zum Ausgang.
    const vorbei = v.art === 'schluessel' && alleSchluessel(s.schluessel);
    if (v.art === 'terrarium' && amWerk(ich.zustand)) {
      m.terrariumFehler += s.ereignisse.filter((e) => e.art === 'terrariumLaerm' && e.mensch === ich.id).length;
      if (m.terrariumFehler >= VORHABEN.terrariumFehler && k.handeln(sitz, { art: 'lassen' })) return false;
    }
    if (!vorbei && amWerk(ich.zustand)) { steh(b); knacke(b); return true; }
    if (v.art === 'hinaus' && (m.kennt.get(v.nr) === 'zu' || s.durchgaenge[v.nr]?.gesperrt)) return false;
    if (hatGesehen(b, v)) return false;
    if (v.art === 'stemmen' && s.durchgaenge[v.nr]!.zustand === 'offen') return false;
    if (v.art === 'schluessel' && (s.kaesten[v.nr]!.zustand !== 'zu' || alleSchluessel(s.schluessel))) return false;
    const dx = v.ort.x - ich.x, dz = v.ort.z - ich.z, l = Math.hypot(dx, dz);
    if (v.art === 'hinaus' && l < 1.2 && s.durchgaenge[v.nr]!.zustand === 'offen' && einstiegRichtung(ich, v.nr)) { hinein(b, v.nr); return k.zeit - v.seit < 20; }
    // Im Wasser sinkt er, sobald er nichts tut: Erst auf die richtige Höhe.
    if (f.taucht && !(l <= 0.3 && Math.abs(f.y - v.ort.y) < 0.4) && k.zeit - v.seit < 60) { const p = PLAETZE.find((q) => weit(q, v.ort) < 0.3); if (p) { const t = schwimmstick(f, p, k.zeit); laufe(b, t.x, t.z, t.springen); return true; } }
    // Der Knoten ist nah, aber nicht genau die Stelle. Erst hinstellen, dann drücken.
    if (l > 0.3 && k.zeit - v.seit < 20) { const t = Math.min(1, Math.max(0.25, l / 0.25)); laufe(b, (dx / l) * t, (dz / l) * t, steckt(b)); return true; }
    steh(b);
    // Gedrückt wird in kippt(), sobald eine Hand darunter ist.
    if (v.art === 'aufsteigen') return s.kreatur?.lage === 'wartet' && s.kreatur.reiter === null;
    if (v.art === 'eimer') return s.eimer.lage === 'steht' && k.zeit - v.seit < VORHABEN.eimerWartet;
    if (v.art === 'klimpern') { m.klimpertAb = k.zeit + inSpanne(VORHABEN.streich, m.eigen()) / jeNeugier(m, WESEN.unfug); return false; }
    if (v.art === 'streich') { const bis = (s: Spanne): number => k.zeit + inSpanne(s, k.zufall()) / jeNeugier(m, WESEN.unfug); if (LAERMORT[v.nr] !== undefined) m.koederAb = bis(VORHABEN.koeder); else m.streichAb = bis(VORHABEN.streich); }
    if (v.art === 'terrarium') { m.terrariumAb = k.zeit + inSpanne(VORHABEN.terrarium, m.eigen()) / reizt(m.wesen); m.terrariumFehler = 0; }
    return k.handeln(sitz, { art: 'tun' }) && v.art !== 'streich';
  }

  /** Er steht hinter dem Farbeimer, und darunter ist eine Hand: weg damit. */
  function kippt(b: Bild): boolean {
    const { s, f, m, k, sitz } = b;
    if (s.eimer.lage !== 'steht' || !vorEimer(f) || handAmEimer(b) > VORHABEN.eimerNah || !k.handeln(sitz, { art: 'tun' })) return false;
    verwerfe(m); m.neuUm = 0; m.flucht = null; m.gefahr = null; m.springt = false;
    return true;
  }

  /** An der Kanone, am Seil, im Flugzeug und oben auf dem Brett: Dort gibt es kein Wegenetz und nichts zu überlegen. */
  function luft({ s, f, m, k, sitz }: Bild): boolean {
    const wurf = (): number => k.zufall();
    const stick = f.luftweg ? luftstick(f, f.luftweg, m.luft, { trifft: m.st.zappelt, schief: VORHABEN.fliegerSchief }, wurf) : aufDemBrett(f, s.flieger, m.luft, k.zeit, VORHABEN.fliegerWartet);
    if (!stick) return false;
    // Wer oben war, geht nicht noch einmal, gleich wie es ausging.
    if ('ein' in stick) m.fliegt = false;
    verwerfe(m); m.neuUm = 0; m.flucht = null; m.gefahr = null; m.springt = false;
    k.handeln(sitz, { art: 'laufen', x: stick.x, z: stick.z, springen: false, zieht: stick.zieht === true });
    if ('ein' in stick && stick.ein) k.handeln(sitz, { art: 'tun' });
    return true;
  }

  /** Auf der Kreatur, und wenn sie nahe ist und er will, zu ihr hin. */
  function reiten(b: Bild): boolean {
    const { s, ich, f, m, k, sitz } = b, c = s.kreatur;
    for (const e of s.ereignisse) if (e.art === 'befreit') m.befreite = e.mensch === ich.id;
    if (f.ritt) {
      const { x, z, tun, plan } = reitstick(f, s, m.ritt, k.zeit);
      m.ritt = plan;
      verwerfe(m); m.neuUm = 0; m.flucht = null; m.gefahr = null; m.springt = false;
      k.handeln(sitz, { art: 'laufen', x, z, springen: false });
      // Ein zweites Mal steigt er auf dasselbe Tier nicht: Wäre er hinausgekommen, wäre er ja weg.
      if (tun && k.handeln(sitz, { art: 'tun' }) && m.reitet) m.reitet.will = false;
      return true;
    }
    m.ritt = null;
    if (c?.lage !== 'frei' && c?.lage !== 'wartet') { m.reitet = null; return false; }
    // Ob er will, entscheidet sich einmal, wenn sie sich auf den Tisch setzt: Läuft sie dann los, ist es noch dasselbe Tier.
    const los = c.lage === 'wartet' ? c.seit + c.dauer : c.seit;
    if (!m.reitet || los > m.reitet.seit + 0.5) m.reitet = { seit: los, will: willReiten(m.wesen, m.befreite, m.eigen()) };
    if (!m.reitet!.will || c.reiter !== null || !f.amBoden || f.gang || f.schlupf || imKarton(ich) || hinterGlas(ich) || untenDrin(ich.y) || !drinnen(ich) || Math.abs(ich.y - c.y) > 1 || weit(c, ich) > VORHABEN.reitenNah || !freieSicht(ich, c) || !rittLohnt(s)) return false;
    if (weit(c, ich) <= RITT.reichweite) { steh(b); if (k.handeln(sitz, { art: 'tun' })) { verwerfe(m); return true; } }
    if (!geradeFrei(netz(), b.lage, ich, c)) return false;
    const l = weit(c, ich) || 1;
    verwerfe(m); m.neuUm = 0;
    laufe(b, (c.x - ich.x) / l, (c.z - ich.z) / l, steckt(b));
    return true;
  }

  /** Auf den Blättern der Liane bleibt nur, wer hinaufwill. Wen eines auffing, weil er vom Rand fiel, der springt wieder ab. */
  function aufDemBlatt(b: Bild): boolean {
    const { f, m, k } = b, kante = m.weg[0]?.kante;
    if (!f.blatt) return false;
    const will = kante?.art === 'springen' && netz().knoten[kante.nach]!.y >= WANNE.rand - MENSCH.stufe && m.uebergangSeit !== null;
    if (will && k.zeit - m.uebergangSeit! < WEGE.blaetter) { m.hobAb = true; laufe(b, 0, 0); return true; }
    if (will) m.gesperrt.set(kennung(m.weg[0]!.von, kante.nach), k.zeit + WEGE.sperre);
    verwerfe(m); m.neuUm = 0;
    laufe(b, 1, 0);
    return true;
  }

  // -------------------------------------------------------------- Ein Takt

  function denke(b: Bild): void {
    const { m, ich, k, s, f } = b;
    lerne(b);
    if (wirdGefuehrt(ich)) {
      verwerfe(m); m.flucht = null; m.gefahr = null;
      const griff = aliensIn(s).find((a) => a.traegt?.id === ich.id)?.traegt;
      if (ich.zustand === 'zappelt' && griff) {
        // Je schneller der Takt, desto öfter geht es daneben: mal drückt er zu früh, mal erst, wenn der Takt schon um ist.
        const plan = (ab: number): NonNullable<typeof m.zappelt> => {
          const { takt: { sonst, schnell }, fenster, zuSpaet } = TRAGEN, { im, lang } = zappeltakt(griff, ab), gruen = lang * (1 - fenster), beginn = ab - im;
          const trifft = k.zufall() < inSpanne(m.st.zappelt, (lang - schnell.von) / (sonst.bis - schnell.von));
          const [von, bis] = trifft ? [gruen, lang] : k.zufall() < 0.5 ? [lang * zuSpaet, gruen] : [lang, lang + schnell.von * zuSpaet];
          // Er drückt, wenn er das nächste Mal hinsieht, also bis zu DT später.
          return { seit: griff.seit, bis: beginn + lang, um: beginn + von + (bis - von - DT) * k.zufall() };
        };
        if (m.zappelt?.seit !== griff.seit) m.zappelt = plan(k.zeit);
        if (k.zeit >= m.zappelt!.um) { k.handeln(b.sitz, { art: 'zappeln', um: k.zeit }); m.zappelt = plan(m.zappelt!.bis); }
      }
      return;
    }
    // Umgeworfen: Danach liegt er woanders und denkt neu nach. Wer geschleudert wurde, drückt sich hoch, sobald er begriffen hat, wo er liegt.
    if (f.aufrappeln && f.amBoden) {
      const { liegen, aufrappeln: { schnellstens, je } } = WURF, takt = (schnellstens * je) / (liegen - schnellstens);
      m.rappelt ??= k.zeit + inSpanne(m.st.reaktion, k.zufall());
      if (k.zeit >= m.rappelt) { if (k.zufall() < m.st.rappelt) k.handeln(b.sitz, { art: 'zappeln', um: k.zeit }); m.rappelt += takt; }
    } else m.rappelt = null;
    if (f.liegt > 0) { verwerfe(m); m.flucht = null; m.gefahr = null; m.neuUm = 0; return; }
    // Fahren hat er nie gelernt: Er sitzt nur darin, wenn er eben für jemanden einsprang.
    if (f.fahrt) { steh(b); k.handeln(b.sitz, { art: 'tun' }); return; }
    // Nach Tropfstadt gerät er nur aus Versehen: auf dem kürzesten Weg wieder hinaus.
    if (imStadt(ich.y)) { verwerfe(m); m.neuUm = 0; const hin = f.gang ? null : heimweg(f); laufe(b, hin?.x ?? 0, hin?.z ?? 0, steckt(b) || (f.klettert !== null && !m.springt)); return; }
    if (reiten(b)) return;
    if (luft(b) || kippt(b)) return;
    if (f.gang && !m.weg.length) { steh(b); return; }
    if (m.vorhaben && hatGesehen(b, m.vorhaben) && m.uebergangSeit === null) { verwerfe(m); m.neuUm = 0; }
    if (!imKarton(ich)) m.hinaus = null; else m.hinaus ??= { springt: springtHinaus(m.wesen, m.eigen()), bis: k.zeit + WESEN.springtBis };
    // Draußen zählt nur noch das Tor.
    if (imGarten(ich) && m.vorhaben?.art !== 'tor') { verwerfe(m); m.neuUm = 0; }
    // In der Badewanne gibt es kein Wegenetz: Wer hineinfiel, will erst einmal heraus.
    const heraus = ausDerWanne(f);
    if (heraus) { verwerfe(m); m.flucht = null; m.neuUm = 0; if (!still(b)) laufe(b, heraus.x, heraus.z, steckt(b)); return; }
    if (!f.taucht) m.fischt = null;
    if (flucht(b) || aufDemBlatt(b) || still(b)) return;
    if (f.amBoden && !f.gang && lauert(b)) { steh(b); return; }
    const gebunden = m.uebergangSeit !== null || f.hochzug !== null || f.gang !== null || f.schlupf !== null || (!f.amBoden && !f.taucht), arbeitet = amWerk(ich.zustand);
    // Kommt das Licht, entscheidet er sofort neu, sonst hin und wieder. Auch, wenn ihm eben das Versteck weggenommen wurde.
    // Mitten im Knacken nur dann, oder wenn es sich erledigt hat: Ohne Vorhaben säße er sonst bis zum Schluss an einem Kästchen, das niemand mehr braucht.
    const hell = imLicht(b, ich), ertappt = hell && k.zeit - m.gesuchtUm > WEGE.bedenken && (m.vorhaben?.art !== 'fort' || (m.weg.length === 0 && !ich.geheim?.verdeckt));
    if (!gebunden && ((k.zeit >= m.neuUm && k.zeit > m.gesuchtUm + DT) || ertappt) && (!arbeitet || hell || !m.vorhaben || (m.vorhaben.art === 'schluessel' && alleSchluessel(s.schluessel)))) {
      m.gesuchtUm = k.zeit;
      const karte = karteFuer(b), alt = m.vorhaben, neues = vornehmen(b, karte), gleich = alt && neues && alt.art === neues.art && alt.knoten === neues.knoten;
      if (!gleich) {
        m.versatz = { x: (k.zufall() * 2 - 1) * m.st.ungenau, z: (k.zufall() * 2 - 1) * m.st.ungenau };
        // Ein neues Ziel sucht jeder erst einmal auf der Karte. Wer weg will, überlegt nicht, und wer am selben Kästchen nur einen anderen Platz nimmt, auch nicht: Machen sich zwei
        // die Plätze streitig, wechselt das jede Sekunde, und er käme vor lauter Überlegen nicht vom Fleck.
        m.ueberlegtBis = hell || neues?.art === 'fort' || neues?.art === 'tor' || (alt && neues && 'nr' in alt && 'nr' in neues && alt.art === neues.art && alt.nr === neues.nr) ? 0 : k.zeit + inSpanne(m.st.denken, k.zufall());
      }
      m.vorhaben = neues && gleich ? { ...neues, seit: alt.seit } : neues;
      m.weg = neues ? wegNach(karte, neues.knoten) : [];
      m.neuUm = k.zeit + WEGE.neu;
    }
    // Oben auf dem Aquarium kennt er keinen Weg: durch die Luke ins Wasser, von dort schon.
    if (!gebunden && !arbeitet && !f.taucht && f.y > DECKEL.hoehe - 0.05 && amDeckelweg(ich)) {
      const { x0, x1, z0, z1 } = DECKEL.luke, dx = (x0 + x1) / 2 - ich.x, dz = (z0 + z1) / 2 - ich.z, l = Math.hypot(dx, dz) || 1;
      laufe(b, dx / l, dz / l);
      return;
    }
    // Hier hört das Wegenetz auf, etwa oben auf einem Topf: hinunter, wo er geradeaus hinkommt.
    if (!gebunden && !arbeitet && !f.taucht && knotenBei(netz(), ich) < 0) {
      const hin = hinunter(ich, b.lage.fest), l = hin ? weit(hin, ich) || 1 : 1;
      laufe(b, hin ? (hin.x - ich.x) / l : 0, hin ? (hin.z - ich.z) / l : 0, !hin);
      return;
    }
    if (!gebunden && !arbeitet && !hell && k.zeit < m.ueberlegtBis) { steh(b); return; }
    if (laufeWeg(b)) return;
    if (!m.vorhaben) { steh(b); return; }
    if (!tue(b, m.vorhaben)) {
      m.vorhaben = null;
      m.neuUm = Math.min(m.neuUm, k.zeit + inSpanne(m.st.denken, k.zufall()));
    }
  }

  return {
    name: 'bot-mensch',
    start(k: BotKontext): void {
      // Das Wegenetz kostet einmal je Prozess einen Augenblick. Lieber beim Anlegen der Runde als im ersten Takt.
      if (k.botSitze('mensch').length > 0) netz();
    },
    schritt(k: BotKontext, _dt: number): void {
      const sitze = k.botSitze('mensch');
      for (const sitz of merker.keys()) if (!sitze.includes(sitz)) merker.delete(sitz);
      for (const sitz of sitze) {
        if ((k.takt + sitz) % BLICK.mensch !== 0) continue;
        const s = k.sichtFuer(sitz), ich = s.menschen.find((f) => f.id === s.ich.mensch), f = s.ich.figur;
        let m = merker.get(sitz);
        if (!m) merker.set(sitz, m = neu(k));
        if (ich && f) denke({ s, ich, f, m, k, sitz, lage: lageFuer(s) });
      }
    },
    handeln: () => false,
    sicht: () => null,
  };
};
export const botMensch = botMenschMit('mittel');

const imGarten = (p: Punkt3): boolean => !untenDrin(p.y) && !drinnen(p);

/** Was um ihn und diese Stellen herum steht, in derselben Reihenfolge. Auf dem Weg fragt er bis zu zwölfmal je Takt, ob es geradeaus geht, und müsste sonst jedes Mal alles im Haus durchsehen. */
function amWeg(ich: Punkt, stellen: readonly Punkt[], fest: readonly Flaeche[]): readonly Flaeche[] {
  const rand = MENSCH.radius + 0.01;
  let x0 = ich.x, x1 = ich.x, z0 = ich.z, z1 = ich.z;
  for (const { x, z } of stellen) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, rx = (x1 - x0) / 2 + rand, rz = (z1 - z0) / 2 + rand;
  return fest.filter((f) => Math.abs(f.x - mx) < f.b / 2 + rx && Math.abs(f.z - mz) < f.t / 2 + rz);
}

/** Die nächste Stelle des Wegenetzes, auf die er fällt, wenn er geradeaus losläuft, ohne unterwegs anzustoßen. */
function hinunter(ich: Punkt3, fest: readonly Flaeche[]): Knoten | null {
  // Erst in der Nähe, dann weiter: Meist ist sie gleich nebenan, und für das ganze Netz fragte er sonst am Anfang nach Stellen quer durchs Haus. Der kleinste Abstand gewinnt so oder so.
  for (const grenze of [4, 12, Infinity]) {
    let beste: Knoten | null = null, wert = grenze;
    for (const n of netz().knoten) {
      const w = weit(n, ich);
      if (w >= wert || n.y > ich.y + 0.1 || Math.abs((flaecheUnter(n.x, n.z, ich.y + 0.1, fest)?.y ?? Infinity) - n.y) > 0.1) continue;
      const schritte = Math.ceil(w / 0.25);
      let frei = true;
      for (let i = 1; i <= schritte && frei; i++) frei = istFrei(ich.x + ((n.x - ich.x) * i) / schritte, ich.y + 0.02, ich.z + ((n.z - ich.z) * i) / schritte, fest);
      if (frei) { wert = w; beste = n; }
    }
    if (beste) return beste;
  }
  return null;
}
