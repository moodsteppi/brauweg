/**
 * Der Bot für Menschen.
 *
 * Er bekommt nur, was ein Gerät auch bekäme: k.sichtFuer(sitz) für jeden aus k.botSitze('mensch'), und handelt mit
 *   k.handeln(sitz, aktion). Merker je Sitz stehen in der Fabrik; wechselt der Sitz mitten in der Runde, fangen sie neu an.
 *
 * Ein Takt: hinsehen, fliehen (flucht), sonst sich etwas vornehmen (vornehmen) und es Schritt für Schritt tun (laufeWeg, tue).
 *   Was er sich vornimmt, folgt aus einem gemeinsamen Ziel: Alle Menschen sehen dieselben Teile und dieselbe Baustelle und
 *   rechnen gleich, darum bauen Bots ohne Absprache am selben, und ein Mitspieler steuert sie, indem er die Baustelle setzt.
 *
 * Laufen ohne `folge` gilt bis zur nächsten Aktion, auch der Sprungknopf: Wer noch einmal springen will, lässt ihn
 *   dazwischen los. Dasselbe bei { art: 'tun' }: nach `an: true` muss `an: false` kommen. Zahlen: bots/werte.ts.
 */
import { AUTOMAT, GLASMASS, KLAPPEN, RAND, flaecheUnter, istFrei, passt, richtungVon } from '../arena.js';
import { umfeldFuer, wirdGefuehrt } from '../bewegung.js';
import type { BauOrt, BauwerkArt, BotKontext, Flaeche, Lauffigur, MenschSicht, Punkt, Punkt3, RegelteilFabrik, Sicht, TeilArt, TeilSicht } from '../typen.js';
import { ALIEN, AUSSTEIGEN, AUTOMATWERTE, BAUEN, BAUWERK, GLASWERTE, KLAPPE, TEIL, WIRKUNG, istGross } from '../werte.js';
import { HINAUS, bauKanten, bauplaetze, geradeFrei, inSpanne, kennung, knotenBei, netz, pflichtVon, sucheWege, weit, wegNach, type HinausArt, type Karte, type Knoten, type Wegstueck } from './gemeinsam.js';
import { BLICK, FLUCHT, MENSCHEN, SAMMELN, VORHABEN, WEGE, type MenschStaerke, type Staerke } from './werte.js';

/** Was er gerade vorhat. `ort` ist die Stelle, an der er es tut; `knoten` der nächste im Wegenetz. */
type Vorhaben = { knoten: number; ort: Punkt3; seit: number } & (
  | { art: 'aussteigen' }
  | { art: 'befreien'; glas: number }
  | { art: 'bauen'; bauwerk: BauwerkArt; platz: BauOrt }
  | { art: 'holen'; id: number; teil: TeilArt }
  | { art: 'klappe'; nr: number }
  | { art: 'kaufen'; teil: TeilArt }
  | { art: 'warten' }
);
interface Merker {
  s: Sicht;
  gesehenUm: number;
  vorhaben: Vorhaben | null;
  weg: Wegstueck[];
  /** Dann sucht er spätestens neu. */
  neuUm: number;
  /** Seit wann er an einem Übergang (Leiter, Sprung …) ist, null = er läuft. */
  uebergangSeit: number | null;
  /** Bei diesem Übergang war er schon in der Luft oder an den Sprossen. */
  hobAb: boolean;
  gesperrt: Map<string, number>;
  /** Bauplätze und Teile, bei denen es nicht ging, und bis wann er sie auslässt. */
  schlecht: Map<string, number>;
  gefahr: { seit: number; reaktion: number } | null;
  flucht: { bis: number; ort: Punkt } | null;
  duckt: number | null;
  /** Seit wann er an dieser Stelle gegen etwas anläuft, siehe steckt(). */
  steckt: Punkt & { seit: number; zuletzt: number };
  /** Hier steht er seit `um`, ohne etwas zu tun. */
  steht: Punkt & { um: number };
  springt: boolean;
  tut: boolean;
  tutSeit: number;
  tippUm: number;
  versatz: Punkt;
  ziel: HinausArt | null;
  /** Wie viele Wege hinaus von jeder Art er schon stehen sah. Was abgerissen wurde, versucht er lieber anders. */
  gesehen: Map<BauwerkArt, Set<number>>;
}
type Bild = { s: Sicht; ich: MenschSicht; f: Lauffigur; m: Merker; k: BotKontext; sitz: number };

const NETZ_RAND = (): Knoten[] => netz().knoten.filter((k) => k.y === RAND.y);
const schluessel = (o: BauOrt): string => `${o.x} ${o.y} ${o.z}`;
const hoehenweit = (a: Punkt3, b: Punkt3): number => weit(a, b) + Math.abs(a.y - b.y) * 1.5;

// ---------------------------------------------------------------- Das gemeinsame Ziel

/** Alles, was dieser Mensch bei sich hat. Von Mitspielern sieht man es, vom Alien aus nicht. */
const beiSich = (f: MenschSicht): TeilArt[] => [...(f.geheim?.tasche ?? []), ...(f.haende ? [f.haende] : [])];
const nimmWeg = (liste: TeilArt[], teil: TeilArt): boolean => {
  const i = liste.indexOf(teil);
  if (i >= 0) liste.splice(i, 1);
  return i >= 0;
};
const braucht = (art: BauwerkArt, drin: Partial<Record<TeilArt, number>> = {}): TeilArt[] =>
  Object.entries(BAUWERK[art].teile).flatMap(([teil, n]) => Array.from({ length: Math.max(0, n - (drin[teil as TeilArt] ?? 0)) }, () => teil as TeilArt));
/** Führt diese Baustelle oder dieses Bauwerk auf den Rand? */
const fuehrtHinaus = (b: { art: BauwerkArt; ort: BauOrt }): boolean =>
  (b.art === 'sprungfeder' ? b.ort.y === 5 : (HINAUS as readonly BauwerkArt[]).includes(b.art) && b.ort.y + b.ort.hoehe > RAND.y - 0.1);

interface Ziel { art: BauwerkArt; ort: BauOrt; fehlt: TeilArt[]; knoten: number }

/** Der Platz, an dem gebaut würde. Alle rechnen von der Mitte des Kartons aus, damit alle denselben nehmen. Mit `egalWohin` der nächste. */
function platzFuer(art: HinausArt, { m, s, k }: Bild, karte: Karte, egalWohin = false): { ort: BauOrt; knoten: number; wert: number } | null {
  let beste: { ort: BauOrt; knoten: number; wert: number } | null = null;
  for (const p of bauplaetze()) {
    if (p.art !== art || (!egalWohin && !fuehrtHinaus(p)) || karte.dauer[p.knoten] === Infinity || (m.schlecht.get(schluessel(p.ort)) ?? 0) > k.zeit) continue;
    const gestoert = [...s.bauwerke, ...s.baustellen].some((b) => Math.abs(b.ort.y - p.ort.y) < 3 && weit(b.ort, p.ort) < 1.6);
    const wert = (egalWohin ? karte.dauer[p.knoten]! : p.ort.y * SAMMELN.jeHoehe + Math.abs(p.ort.x - 9.3) * 0.3) + (gestoert ? 20 : 0);
    if (!beste || wert < beste.wert - 1e-9) beste = { ort: p.ort, knoten: p.knoten, wert };
  }
  return beste;
}

/** Womit man am schnellsten hinauskommt: Teile, die fehlen, Wege dorthin, Bauzeit, und wie weit eine Baustelle schon ist. */
function gemeinsamesZiel(b: Bild, karte: Karte, laune: ReadonlyMap<BauwerkArt, number>): Ziel | null {
  const { s, m } = b, getragen = s.menschen.flatMap(beiSich);
  let beste: (Ziel & { wert: number }) | null = null;
  const pruefe = (art: BauwerkArt, ort: BauOrt, knoten: number, drin: Partial<Record<TeilArt, number>> | null, weg: number): void => {
    if (knoten < 0 || karte.dauer[knoten] === Infinity) return;
    const fehlt = braucht(art, drin ?? {}), hat = [...getragen], frei = [...s.teile];
    let wert = weg + BAUWERK[art].bauzeit + (drin ? -SAMMELN.treue - 4 * (braucht(art).length - fehlt.length) : 0) - (m.ziel === art ? SAMMELN.treue / 2 : 0)
      + (laune.get(art) ?? 0) + (m.gesehen.get(art)?.size ?? 0) * SAMMELN.schonGehabt;
    for (const teil of fehlt) {
      if (nimmWeg(hat, teil)) { wert += 1; continue; }
      const da = frei.filter((t) => t.art === teil).sort((x, y) => hoehenweit(x, ort) - hoehenweit(y, ort))[0];
      if (da) { frei.splice(frei.indexOf(da), 1); wert += 1 + hoehenweit(da, ort) / (istGross(teil) ? 2.4 : 3.6); } else wert += SAMMELN.unbekannt;
    }
    if (!beste || wert < beste.wert) beste = { art, ort, fehlt, knoten, wert };
  };
  for (const x of s.baustellen) if (fuehrtHinaus(x) && (m.schlecht.get(schluessel(x.ort)) ?? 0) <= b.k.zeit) pruefe(x.art, x.ort, stelleBei(x.ort, karte), x.drin, 0);
  // Sind alle Plätze belegt, geht nur weiter, was schon angefangen ist.
  if (s.bauwerke.length + s.baustellen.length < BAUEN.hoechstens) for (const art of HINAUS) {
    const p = platzFuer(art, b, karte);
    if (p) pruefe(art, p.ort, p.knoten, null, p.wert);
  }
  return beste;
}

/** Der Knoten, an dem man für diesen Bauplatz steht: nah genug, auf derselben Höhe und am schnellsten zu erreichen. */
function stelleBei(ort: BauOrt, karte: Karte): number {
  const r = richtungVon(ort.viertel);
  let beste = -1;
  for (const [w, q] of [[0.8, 0], [0.8, 0.6], [0.8, -0.6], [0.4, 0.9], [0.4, -0.9], [1.2, 0]] as const) {
    const nr = knotenBei(netz(), { x: ort.x - r.x * w + r.z * q, y: ort.y, z: ort.z - r.z * w + r.x * q }, 1);
    if (nr >= 0 && (beste < 0 || karte.dauer[nr]! < karte.dauer[beste]! - 0.3)) beste = nr;
  }
  return beste;
}

/** Kleines steckt er im Vorbeigehen ein, auch was keiner braucht. Ist die Tasche voll, bleibt das Nötige liegen. */
const passtNoch = (ich: MenschSicht, teil: TeilArt): boolean => (istGross(teil) ? ich.haende === null : (ich.geheim?.tasche.length ?? 0) < TEIL.taschenplaetze);

// ---------------------------------------------------------------- Der Bot

export const botMenschMit = (staerke: Staerke): RegelteilFabrik<BotKontext> => () => {
  const st: MenschStaerke = MENSCHEN[staerke];
  const merker = new Map<number, Merker>();
  /** Worauf die Bots in dieser Runde Lust haben. Für alle dieselbe, sonst sammelte jeder für etwas anderes. */
  const laune = new Map<BauwerkArt, number>();

  const neu = (k: BotKontext, s: Sicht): Merker => ({
    s, gesehenUm: k.takt, vorhaben: null, weg: [], neuUm: 0, uebergangSeit: null, hobAb: false, gesperrt: new Map(), schlecht: new Map(), gefahr: null, flucht: null,
    duckt: null, steckt: { x: 0, z: 0, seit: 0, zuletzt: -1 }, steht: { x: 0, z: 0, um: k.zeit }, springt: false, tut: false, tutSeit: 0, tippUm: 0, versatz: { x: 0, z: 0 }, ziel: null, gesehen: new Map(),
  });
  const laufe = ({ k, sitz, m }: Bild, x: number, z: number, springen = false): void => {
    k.handeln(sitz, { art: 'laufen', x, z, springen });
    m.springt = springen;
  };
  /** Drückt oder löst „Tun“, nur wenn sich etwas ändert. Liefert, ob das Drücken etwas bewirkt hat. */
  const tun = ({ k, sitz, m }: Bild, an: boolean): boolean => {
    if (m.tut === an) return an;
    m.tut = an;
    m.tutSeit = k.zeit;
    const ging = k.handeln(sitz, { art: 'tun', an });
    // Bewirkt hat es nichts, dann gleich wieder los: Gehalten zählte der nächste Druck nicht als neuer.
    if (an && !ging) { k.handeln(sitz, { art: 'tun', an: false }); m.tut = false; }
    return ging;
  };
  const verwerfe = (m: Merker): void => { m.vorhaben = null; m.weg = []; m.uebergangSeit = null; };

  // -------------------------------------------------------------- Gefahr

  const alienKann = ({ alien }: Sicht): boolean => {
    const stufe = pflichtVon(alien)?.stufe;
    return stufe !== 'geht' && stufe !== 'weg' && stufe !== 'kommt' && !alien.geblendet && !alien.traegt && !alien.reisst && alien.geste !== 'fehlgriff';
  };
  /** Er steht schon so lange herum, dass es auffällt. Ducken und Warten zählen zusammen. */
  const zuLange = ({ m, k }: Bild): boolean => k.zeit - m.steht.um > VORHABEN.stehen;
  /** 2 = es greift gerade hierher, 1 = die Hand hängt über ihm, 0 = nichts. */
  function gefahrFuer({ s, ich }: Bild): 0 | 1 | 2 {
    if (ich.geheim?.verdeckt || ich.blinkt || !alienKann(s)) return 0;
    const { anlauf, hand } = s.alien;
    if (anlauf) return weit(anlauf, ich) < FLUCHT.anlauf && Math.abs(anlauf.y - ich.y) < 3 ? 2 : 0;
    return weit(hand, ich) < st.angst ? 1 : 0;
  }
  /** Lohnt es sich, stehen zu bleiben, weil er gleich fertig ist? */
  const gleichFertig = ({ ich, s }: Bild): boolean => {
    const { anlauf } = s.alien, rest = anlauf ? anlauf.seit + anlauf.dauer - s.zeit : ALIEN.anlauf + 0.3;
    if (ich.zustand === 'steigt_aus') return (1 - ich.fortschritt) * AUSSTEIGEN.dauer < rest;
    if (ich.zustand === 'befreit') return s.glaeser.some((g) => g.insassen.length > 0 && weit(g, ich) < 2 && (1 - g.fortschritt) * GLASWERTE.befreien < rest);
    if (ich.zustand === 'baut') return s.baustellen.some((b) => b.baut?.includes(ich.id) && (1 - b.fortschritt) * BAUWERK[b.art].bauzeit < rest);
    return false;
  };

  /** Wohin er rennt: in nahe Deckung, sonst quer zur Hand, dorthin, wo Platz ist. */
  function fluchtweg(b: Bild): Punkt {
    const { s, ich, k } = b, n = netz(), woher: Punkt = s.alien.anlauf ?? s.alien.hand, hier = { x: ich.x, y: ich.y, z: ich.z };
    let beste: Punkt = { x: ich.x + (ich.x - woher.x), z: ich.z + (ich.z - woher.z) }, wert = -Infinity;
    const ab = Math.atan2(ich.x - woher.x, ich.z - woher.z), dreh = k.zufall() * 0.6 - 0.3;
    for (let i = 0; i < 12; i++) {
      const w = (i * Math.PI) / 6 + dreh, p = { x: ich.x + Math.sin(w) * 2.6, y: ich.y, z: ich.z + Math.cos(w) * 2.6 }, nr = knotenBei(n, p, 0);
      if (nr < 0) continue;
      const ziel = n.knoten[nr]!;
      if (!geradeFrei(n, hier, ziel, KEINE)) continue;
      // Quer oder weg vom Schatten ist gleich gut, darauf zu nicht. Deckung schlägt beides.
      const v = Math.cos(w - ab), wertung = Math.min(v, 0.3) * 2 + weit(ziel, woher) * 0.4 + (ziel.verdeckt ? 3 : 0) + k.zufall();
      if (wertung > wert) { wert = wertung; beste = ziel; }
    }
    for (const nr of n.zellen.length ? deckungen(ich) : []) {
      const d = n.knoten[nr]!, w = weit(d, ich);
      if (w > FLUCHT.deckung || !geradeFrei(n, hier, d, KEINE)) continue;
      const wertung = 4 - w * 0.6 + weit(d, woher) * 0.3;
      if (wertung > wert) { wert = wertung; beste = d; }
    }
    return beste;
  }

  /** true, wenn er gerade flieht oder sich duckt und sonst nichts tut. */
  function flucht(b: Bild): boolean {
    const { m, k, ich, f, s } = b, stufe = gefahrFuer(b);
    if (m.flucht) {
      if (k.zeit < m.flucht.bis && !f.hochzug) {
        const dx = m.flucht.ort.x - ich.x, dz = m.flucht.ort.z - ich.z, l = Math.hypot(dx, dz);
        if (l > 0.25) { laufe(b, dx / l, dz / l, steckt(b)); return true; }
      }
      m.flucht = null;
      if (ich.geheim?.verdeckt) m.duckt = k.zeit;
      verwerfe(m);
    }
    if (m.duckt !== null) {
      // Er wartet unter der Pappe, bis die Hand weiterzieht, aber nicht ewig: Davon wird kein Bauwerk fertig.
      const bleibt = ich.geheim?.verdeckt && alienKann(s) && weit(s.alien.hand, ich) < FLUCHT.wartet && k.zeit - m.duckt < FLUCHT.hoechstens && !zuLange(b);
      if (bleibt) { laufe(b, 0, 0); return true; }
      m.duckt = null;
    }
    if (stufe === 0) { m.gefahr = null; return false; }
    m.gefahr ??= { seit: k.zeit, reaktion: inSpanne(st.reaktion, k.zufall()) * (k.zufall() < st.uebersieht ? 2 : 1) };
    if (k.zeit < m.gefahr.seit + m.gefahr.reaktion || f.hochzug || gleichFertig(b)) return false;
    // Hängt die Hand nur in der Nähe, arbeitet er weiter; das macht erst den Griff zur Mutprobe.
    if (stufe === 1 && (ich.klettertAn !== null || m.uebergangSeit !== null || ['baut', 'befreit', 'steigt_aus'].includes(ich.zustand))) return false;
    tun(b, false);
    if (ich.klettertAn !== null) { laufe(b, 0, 0, !m.springt); m.gefahr = null; verwerfe(m); return true; }
    m.flucht = { bis: k.zeit + inSpanne(FLUCHT.dauer, k.zufall()), ort: fluchtweg(b) };
    m.gefahr = null;
    return true;
  }

  // -------------------------------------------------------------- Vornehmen

  /** Kommt ein anderer schneller hin, soll der es tun. */
  const binNaechster = ({ s, ich }: Bild, ort: Punkt3, auch: (f: MenschSicht) => boolean = () => true): boolean =>
    s.menschen.every((f) => f.id === ich.id || f.imGlas !== null || f.zustand === 'zappelt' || !auch(f)
      || hoehenweit(f, ort) > hoehenweit(ich, ort) - 0.01 || (Math.abs(hoehenweit(f, ort) - hoehenweit(ich, ort)) < 0.5 && f.id > ich.id));

  function karteFuer(b: Bild): Karte {
    const { s, ich, m, k } = b;
    for (const [weg, bis] of m.gesperrt) if (bis <= k.zeit) m.gesperrt.delete(weg);
    return sucheWege(netz(), {
      start: knotenBei(netz(), ich), traegt: ich.haende !== null, bau: bauKanten(netz(), s.bauwerke, s.zeit), voll: umfeldFuer(s, ich.id).voll,
      gesperrt: new Set(m.gesperrt.keys()), hand: alienKann(s) ? s.alien.hand : null,
    });
  }

  /** Der nächste Knoten, für den `wann` gilt. */
  const naechster = (karte: Karte, wann: (k: Knoten) => boolean): Knoten | null => {
    let beste: Knoten | null = null;
    for (const k of netz().knoten) if (karte.dauer[k.nr]! < (beste ? karte.dauer[beste.nr]! : Infinity) && wann(k)) beste = k;
    return beste;
  };

  function befreien(b: Bild, karte: Karte): Vorhaben | null {
    const { s, k } = b, auf = (s.zusatz.glas?.offenUm ?? []) as (number | null)[];
    for (const g of s.glaeser) {
      if (!g.insassen.some((id) => s.stand.find((x) => x.id === id)?.lage === 'glas')) continue;
      const wo = naechster(karte, (x) => x.y === 0 && weit(x, g) > GLASMASS.radius + 0.3 && weit(x, g) < GLASMASS.radius + GLASWERTE.reichweite - 0.15);
      if (!wo) continue;
      const dauer = karte.dauer[wo.nr]!, rest = (auf[g.nr] ?? Infinity) - s.zeit;
      if (rest < dauer + VORHABEN.glasGleichAuf || !binNaechster(b, { ...g, y: 0 })) continue;
      if (alienKann(s) && !s.alien.anlauf && weit(s.alien.hand, g) < VORHABEN.glasBewacht) continue;
      return { art: 'befreien', glas: g.nr, knoten: wo.nr, ort: wo, seit: k.zeit };
    }
    return null;
  }

  const stelleVon = (t: Punkt3): number => knotenBei(netz(), t, 2);
  function holen(b: Bild, karte: Karte, teile: readonly TeilSicht[], nurIch: boolean): Vorhaben | null {
    let beste: Vorhaben | null = null, wert = Infinity;
    for (const t of teile) {
      // Auf dem fahrenden Wagen holt er es nur, wenn er gerade danebensteht.
      if ((b.m.schlecht.get(`teil ${t.id}`) ?? 0) > b.k.zeit) continue;
      if (t.wagen !== null && b.s.nachschub.zug.zustand === 'faehrt' && weit(t, b.ich) > 3) continue;
      const nr = stelleVon(t), d = nr < 0 ? Infinity : karte.dauer[nr]!;
      if (d >= wert || (nurIch && !binNaechster(b, t, (f) => !istGross(t.art) || f.haende === null))) continue;
      wert = d;
      beste = { art: 'holen', id: t.id, teil: t.art, knoten: nr, ort: t, seit: b.k.zeit };
    }
    return beste;
  }

  /** Eine Stelle in Deckung, möglichst nah an dem, was er als Nächstes braucht. */
  function deckung(b: Bild, karte: Karte, bei: Punkt3, hoechstens = Infinity): Vorhaben | null {
    let beste: Knoten | null = null, wert = Infinity;
    for (const n of netz().knoten) {
      if (!n.verdeckt || karte.dauer[n.nr]! > hoechstens) continue;
      const w = karte.dauer[n.nr]! * 0.7 + hoehenweit(n, bei) * 0.35 + b.k.zufall() * 2.5 + (weit(n, b.ich) < 1.5 ? (zuLange(b) ? 50 : 3) : 0);
      if (w < wert) { wert = w; beste = n; }
    }
    return beste && { art: 'warten', knoten: beste.nr, ort: beste, seit: b.k.zeit };
  }

  function vornehmen(b: Bild, karte: Karte): Vorhaben | null {
    const { s, ich, m, k } = b, stufe = pflichtVon(s.alien)?.stufe, da = karte.dauer, seit = k.zeit;
    const rand = NETZ_RAND().reduce<Knoten | null>((x, y) => (da[y.nr]! < (x ? da[x.nr]! : Infinity) ? y : x), null);
    // Kommt es zurück, reicht es nur noch für das, was in drei Sekunden getan ist.
    if (stufe === 'kommt' && !(rand && da[rand.nr]! < 3)) { const d = deckung(b, karte, ich, 3); if (d) return d; }
    if (rand && ich.y === RAND.y) return { art: 'aussteigen', knoten: rand.nr, ort: weit(rand, ich) < 0.5 ? { x: ich.x, y: ich.y, z: ich.z } : rand, seit };
    const frei = befreien(b, karte);
    if (rand && !(frei && da[frei.knoten]! < 4 && s.muessenEntkommen - s.entkommen > 1)) return { art: 'aussteigen', knoten: rand.nr, ort: rand, seit };
    if (frei) return frei;

    const ziel = gemeinsamesZiel(b, karte, laune), habe = beiSich(ich);
    m.ziel = ziel && (HINAUS as readonly BauwerkArt[]).includes(ziel.art) ? (ziel.art as HinausArt) : null;
    if (ziel) {
      const offen = [...ziel.fehlt], meins = habe.filter((t) => nimmWeg(offen, t));
      for (const f of s.menschen) if (f.id !== ich.id && f.imGlas === null) for (const t of beiSich(f)) nimmWeg(offen, t);
      const baue: Vorhaben = { art: 'bauen', bauwerk: ziel.art, platz: ziel.ort, knoten: ziel.knoten, ort: netz().knoten[ziel.knoten]!, seit };
      const passende = s.teile.filter((t) => offen.includes(t.art) && passtNoch(ich, t.art));
      const naechstes = holen(b, karte, passende, true) ?? (meins.length ? null : holen(b, karte, passende, false));
      // Liegt noch etwas auf dem Weg, nimmt er es mit; mit vollen Händen bringt er erst, was er hat.
      const umweg = naechstes ? da[naechstes.knoten]! : Infinity;
      const traegtGross = ich.haende !== null && meins.includes(ich.haende);
      if (ziel.fehlt.length === 0 || (meins.length > 0 && (traegtGross ? umweg > 2 : umweg > 9))) {
        // Es ruft: unter Pappe in Stellung gehen, damit das Bauen beginnt, sobald es weg ist.
        if (stufe === 'ruf' && !netz().knoten[ziel.knoten]!.verdeckt && ich.zustand !== 'baut') return deckung(b, karte, ziel.ort, 4) ?? baue;
        return baue;
      }
      if (naechstes) return naechstes;
    }
    return leere(b, karte, ziel) ?? nachschub(b, karte, ziel) ?? nebenbei(b, ziel) ?? deckung(b, karte, ziel?.ort ?? { x: 12, y: 2.5, z: 6 });
  }

  /** Es fehlt etwas, das nirgends liegt: Klappen, Zug, Automat, Knöpfe. */
  function nachschub(b: Bild, karte: Karte, ziel: Ziel | null): Vorhaben | null {
    const { s, ich, k } = b, da = karte.dauer, seit = k.zeit;
    const amAutomaten = knotenBei(netz(), { x: AUTOMAT.x - 1, y: AUTOMAT.y, z: AUTOMAT.z }, 2), angebot = s.nachschub.automat.angebot ?? [];
    const kauf = (ziel?.fehlt ?? []).find((t) => angebot.includes(t));
    if (kauf && (ich.geheim?.knoepfe ?? 0) >= AUTOMATWERTE.preis && !s.nachschub.automat.arbeitet && da[amAutomaten]! < 20) {
      return { art: 'kaufen', teil: kauf, knoten: amAutomaten, ort: netz().knoten[amAutomaten]!, seit };
    }
    let klappe: Vorhaben | null = null;
    for (const x of s.nachschub.klappen) {
      const o = KLAPPEN[x.nr]!, r = richtungVon(o.viertel), nr = knotenBei(netz(), { x: o.x + r.x * 0.6, y: o.y, z: o.z + r.z * 0.6 }, 1);
      if (x.zustand === 'zu' || nr < 0 || da[nr]! > (klappe ? da[klappe.knoten]! : 12) || !binNaechster(b, o)) continue;
      klappe = { art: 'klappe', nr: x.nr, knoten: nr, ort: netz().knoten[nr]!, seit };
    }
    if (klappe) return klappe;
    return holen(b, karte, s.teile.filter((t) => (t.art === 'knopf' ? (ich.geheim?.knoepfe ?? 0) < AUTOMATWERTE.preis : !istGross(t.art) && (ich.geheim?.tasche.length ?? 0) < TEIL.taschenplaetze - 1)), true);
  }

  /** Was er bei sich hat und das gemeinsame Ziel nicht braucht. */
  const uebrigVon = (ich: MenschSicht, ziel: Ziel | null): TeilArt[] => {
    const uebrig = beiSich(ich);
    for (const t of ziel?.fehlt ?? []) nimmWeg(uebrig, t);
    return uebrig;
  };
  /** Ein freier Platz für dieses Bauwerk dort, wo er steht. */
  function platzHier({ s, ich, m, k }: Bild, art: BauwerkArt): Vorhaben | null {
    const nr = knotenBei(netz(), ich), hier = netz().knoten[nr], bau = [...s.bauwerke, ...s.baustellen];
    if (!hier) return null;
    for (const viertel of [0, 1, 2, 3] as const) {
      const r = richtungVon(viertel), ort: BauOrt = { x: hier.x + r.x, y: hier.y, z: hier.z + r.z, viertel, hoehe: 0 };
      if ((m.schlecht.get(schluessel(ort)) ?? 0) < k.zeit && passt(art, ort, bau, umfeldFuer(s).flaechen)) return { art: 'bauen', bauwerk: art, platz: ort, knoten: nr, ort: hier, seit: k.zeit };
    }
    return null;
  }
  const NEBENBEI = ['blinklampe', 'pappdach'] as const;

  /** Lampe oder Dach aus dem, was für das Ziel keiner braucht, dort wo er gerade steht. */
  function nebenbei(b: Bild, ziel: Ziel | null): Vorhaben | null {
    const { s, ich } = b;
    if (!ziel || hoehenweit(ich, ziel.ort) > 9 || s.bauwerke.length + s.baustellen.length >= BAUEN.hoechstens - 2) return null;
    for (const art of NEBENBEI) {
      const rest = uebrigVon(ich, ziel);
      if (s.bauwerke.some((x) => x.art === art) || !braucht(art).every((t) => nimmWeg(rest, t))) continue;
      const v = platzHier(b, art);
      if (v) return v;
    }
    return null;
  }

  /** Mit voller Tasche hebt er nichts mehr auf. Also trägt er Überschuss in eine andere Baustelle oder fängt eine an. */
  function leere(b: Bild, karte: Karte, ziel: Ziel | null): Vorhaben | null {
    const { s, ich, k } = b, uebrig = uebrigVon(ich, ziel);
    if (passtNoch(ich, 'schnur') || uebrig.length === 0) return null;
    for (const x of s.baustellen) {
      if ((ziel && x.ort.x === ziel.ort.x && x.ort.z === ziel.ort.z) || (b.m.schlecht.get(schluessel(x.ort)) ?? 0) > k.zeit || !braucht(x.art, x.drin).some((t) => uebrig.includes(t))) continue;
      const nr = stelleBei(x.ort, karte);
      if (nr >= 0 && karte.dauer[nr]! < SAMMELN.leeren) return { art: 'bauen', bauwerk: x.art, platz: x.ort, knoten: nr, ort: netz().knoten[nr]!, seit: k.zeit };
    }
    // Ein Platz bleibt frei für das, was hinausführt, solange dafür noch keine Baustelle steht.
    const begonnen = ziel !== null && s.baustellen.some((x) => x.ort.x === ziel.ort.x && x.ort.z === ziel.ort.z);
    if (s.bauwerke.length + s.baustellen.length >= BAUEN.hoechstens - (begonnen ? 0 : 1)) return null;
    const lohnt = (art: BauwerkArt): boolean => s.baustellen.filter((x) => x.art === art).length < SAMMELN.jeArt && braucht(art).some((t) => uebrig.includes(t));
    for (const art of [...NEBENBEI, 'sprungfeder'] as const) {
      const v = lohnt(art) ? platzHier(b, art) : null;
      if (v) return v;
    }
    for (const art of ['rampe', 'leiter', 'ballonkorb'] as const) {
      const p = lohnt(art) ? platzFuer(art, b, karte, true) : null;
      if (p && karte.dauer[p.knoten]! < SAMMELN.leeren) return { art: 'bauen', bauwerk: art, platz: p.ort, knoten: p.knoten, ort: netz().knoten[p.knoten]!, seit: k.zeit };
    }
    return null;
  }

  // -------------------------------------------------------------- Laufen

  /** Er will laufen und kommt nicht vom Fleck: meist ein Wagen oder eine Kante, da hilft ein Sprung. Nur wer läuft, fragt das. */
  function steckt({ m, f, k }: Bild): boolean {
    const { steckt: x } = m;
    // `f.tempo` taugt dafür nicht: Es bleibt hoch, während er gegen den Wagen drückt.
    if (k.zeit - x.zuletzt > 0.15 || weit(x, f) > 0.2) { x.x = f.x; x.z = f.z; x.seit = k.zeit; }
    x.zuletzt = k.zeit;
    return f.amBoden && k.zeit - x.seit > WEGE.steckt && !m.springt;
  }

  /** Ein Schritt auf dem Weg. true, solange noch Weg vor ihm liegt. */
  function laufeWeg(b: Bild): boolean {
    const { m, f, k, s } = b, n = netz(), stueck = m.weg[0];
    if (!stueck) return false;
    if (f.hochzug) { laufe(b, 0, 0); return true; }
    const { kante } = stueck, ziel = n.knoten[kante.nach]!, von = n.knoten[stueck.von]!;
    if (kante.art === 'gehen') {
      // So weit vorausschauen, wie es geradeaus geht. Sonst liefe er im Zickzack über das Raster.
      let bis = 0;
      const hier = { x: f.x, y: f.y, z: f.z };
      while (bis + 1 < m.weg.length && bis < 9 && m.weg[bis + 1]!.kante.art === 'gehen' && geradeFrei(n, hier, n.knoten[m.weg[bis + 1]!.kante.nach]!, KEINE)) bis++;
      const p = n.knoten[m.weg[bis]!.kante.nach]!, danach = m.weg[bis + 1], genau = !danach || danach.kante.art !== 'gehen';
      const dx = p.x + (genau ? 0 : m.versatz.x) - f.x, dz = p.z + (genau ? 0 : m.versatz.z) - f.z, l = Math.hypot(dx, dz);
      if (l < (genau ? 0.14 : 0.35)) { m.weg.splice(0, bis + 1); return m.weg.length > 0 ? laufeWeg(b) : false; }
      if (f.amBoden && Math.abs(f.y - p.y) > 0.5) { m.weg = []; m.neuUm = 0; return true; }
      // Kurz vor einer genauen Stelle langsamer, ein Takt ist 21 cm.
      const tempo = genau ? Math.min(1, Math.max(0.2, l / 0.22)) : 1;
      laufe(b, (dx / l) * tempo, (dz / l) * tempo, steckt(b));
      if (k.zeit - m.steckt.seit > WEGE.aufgeben) { m.steckt.seit = k.zeit; m.neuUm = 0; m.versatz = { x: k.zufall() - 0.5, z: k.zufall() - 0.5 }; }
      return true;
    }
    // Ein Übergang. Angekommen ist er, wenn er auf der Höhe des Ziels steht.
    const r = kante.richtung ?? { x: 0, z: 0 };
    const besetzt = kante.stelle !== undefined && b.ich.klettertAn === null && f.amBoden && umfeldFuer(s, b.ich.id).voll.includes(kante.stelle);
    if (m.uebergangSeit === null) {
      const feder = kante.art === 'feder' && s.bauwerke.some((x) => x.id === kante.bauwerk && x.pauseBis > s.zeit);
      const wartet = (kante.stelle !== undefined && s.alien.schuettelt !== null) || feder || besetzt;
      if (wartet) { laufe(b, 0, 0); return true; }
      m.uebergangSeit = k.zeit;
      m.hobAb = false;
    } else if (f.amBoden && Math.abs(f.y - ziel.y) < 0.35 && Math.abs(ziel.y - von.y) > 0.35 && (kante.art !== 'korb' || weit(f, ziel) < 0.4) && k.zeit - m.uebergangSeit > 0.1) {
      m.uebergangSeit = null; m.weg.shift(); return laufeWeg(b);
    } else if (f.amBoden && Math.abs(ziel.y - von.y) <= 0.35 && weit(f, ziel) < 0.5) { m.uebergangSeit = null; m.weg.shift(); return laufeWeg(b); }
    // Ein anderer war schneller am Seil. Liefe er weiter, stünde er dahinter und bekäme es auch nicht zu fassen, wenn es frei wird.
    if (besetzt) { verwerfe(m); m.neuUm = 0; return true; }
    // Das Alien hat es ihm unter den Händen abgerissen. Ohne das drückte er noch Sekunden gegen die Wand, genau unter der Hand.
    if (kante.bauwerk !== undefined && kante.art !== 'korb' && f.amBoden && !s.bauwerke.some((x) => x.id === kante.bauwerk)) { verwerfe(m); m.neuUm = 0; return true; }
    // Abgehoben und wieder dort, wo er losging, obwohl er hinaufwollte: daneben. Dann neu suchen, statt die Zeit abzuwarten.
    const daneben = m.hobAb && f.amBoden && ziel.y - von.y > 0.6 && Math.abs(f.y - von.y) < 0.35 && kante.art !== 'rampe' && kante.art !== 'korb';
    m.hobAb ||= !f.amBoden;
    if (daneben || k.zeit - m.uebergangSeit > kante.kosten + 2.2 || (f.amBoden && f.y < von.y - 0.6)) {
      m.gesperrt.set(kennung(stueck.von, kante.nach), k.zeit + WEGE.sperre);
      verwerfe(m); m.neuUm = 0;
      return true;
    }
    if (kante.art === 'korb') {
      const korb = s.bauwerke.find((x) => x.id === kante.bauwerk);
      // Weg, oder ohne ihn losgeflogen: Darunter wartet er umsonst.
      if (f.y < ziel.y - 0.5 && (!korb || korb.ort.y + korb.hub - f.y > 0.6)) { verwerfe(m); m.neuUm = 0; return true; }
      // Zu dritt hebt er nicht ab. Wer zu viel ist, steigt wieder aus und sucht sich etwas anderes.
      const boden = korb ? korb.ort.y + korb.hub : 0, drin = korb && f.y < ziel.y - 0.5 ? s.menschen.filter((x) => x.imGlas === null && Math.abs(x.y - boden) < 0.6 && weit(x, korb.ort) < 0.8) : [];
      const selbstDrin = drin.some((x) => x.id === b.ich.id), vorIhm = drin.filter((x) => x.id !== b.ich.id && (!selbstDrin || x.id < b.ich.id)).length;
      if (vorIhm >= WIRKUNG.ballonkorb.platz) {
        if (selbstDrin && korb!.hub > 0.05) { laufe(b, -r.x, -r.z); return true; }
        m.gesperrt.set(kennung(stueck.von, kante.nach), k.zeit + WEGE.sperre);
        verwerfe(m); m.neuUm = 0;
        return true;
      }
      const mitte = korb?.ort ?? von, dx = mitte.x - f.x, dz = mitte.z - f.z, l = Math.hypot(dx, dz);
      if (f.y > ziel.y - 0.35) laufe(b, r.x, r.z);
      else if (l > 0.3) laufe(b, dx / l, dz / l);
      else laufe(b, 0, 0);
      return true;
    }
    const sprung = kante.art === 'springen' && k.zeit - m.uebergangSeit < 0.18;
    // Beim Fallen steuert er zur Landestelle, aber nie zurück zur Kante: Dort zöge er sich gleich wieder hoch.
    if (kante.art === 'fallen' && !f.amBoden) { const vor = Math.min(1, Math.max(0, ((ziel.x - f.x) * r.x + (ziel.z - f.z) * r.z) * 3)); laufe(b, r.x * vor, r.z * vor); return true; }
    laufe(b, r.x, r.z, sprung);
    return true;
  }

  // -------------------------------------------------------------- Tun

  /** Er ist da. false, wenn das Vorhaben erledigt oder hinfällig ist. */
  function tue(b: Bild, v: Vorhaben): boolean {
    const { s, ich, k, sitz, m } = b, wartetSchon = k.zeit - v.seit;
    const hin = (ort: Punkt, bis: number): boolean => {
      const dx = ort.x - ich.x, dz = ort.z - ich.z, l = Math.hypot(dx, dz);
      if (l <= bis) { laufe(b, 0, 0); return true; }
      const t = Math.min(1, Math.max(0.25, l / 0.25));
      laufe(b, (dx / l) * t, (dz / l) * t, steckt(b));
      return false;
    };
    // Der Knoten ist nah, aber nicht genau die Stelle, und die Reichweiten sind knapp. Erst hinstellen, dann drücken.
    if (v.art !== 'holen' && v.art !== 'warten' && !m.tut && !hin(v.ort, 0.15) && wartetSchon < 20) return true;
    switch (v.art) {
      case 'aussteigen':
        if (ich.y !== RAND.y) return false;
        laufe(b, 0, 0);
        return tun(b, true);
      case 'befreien':
        laufe(b, 0, 0);
        return s.glaeser[v.glas]!.insassen.length > 0 && tun(b, true) && (ich.zustand === 'befreit' || wartetSchon < 12);
      case 'warten':
        laufe(b, 0, 0);
        return false;
      case 'holen': {
        const t = s.teile.find((x) => x.id === v.id);
        if (!t || Math.abs(t.y - ich.y) > 1.2) return false;
        // Er steht davor und bekommt es nicht. Dann ein anderes, sonst nähme er sich dasselbe immer wieder vor.
        if (weit(t, ich) < 0.9 && k.zeit - m.steht.um > VORHABEN.greifen) { m.schlecht.set(`teil ${t.id}`, k.zeit + 15); return false; }
        if (!istGross(t.art)) { hin(t, 0.15); return weit(t, ich) > 0.3; }
        if (!hin(t, 0.7)) return true;
        // Neben einer vollständigen Baustelle oder einer vollen Klappe gilt der Knopf ihr. Also macht er erst das, statt das Teil
        // daneben anzustarren.
        const fertig = s.baustellen.find((x) => braucht(x.art, x.drin).length === 0 && Math.abs(x.ort.y - ich.y) < 1 && weit(x.ort, ich) < BAUEN.reichweite + 0.5);
        if (fertig) {
          m.vorhaben = { art: 'bauen', bauwerk: fertig.art, platz: fertig.ort, knoten: v.knoten, ort: { x: ich.x, y: ich.y, z: ich.z }, seit: k.zeit };
          m.neuUm = k.zeit + WEGE.neu;
          return tun(b, true);
        }
        const klappe = s.nachschub.klappen.find((x) => x.zustand === 'voll' && Math.abs(KLAPPEN[x.nr]!.y - ich.y) < 1 && weit(KLAPPEN[x.nr]!, ich) < KLAPPE.reichweite + 0.1);
        if (klappe) {
          m.vorhaben = { art: 'klappe', nr: klappe.nr, knoten: v.knoten, ort: { x: ich.x, y: ich.y, z: ich.z }, seit: k.zeit };
          m.neuUm = k.zeit + KLAPPE.oeffnen + 0.3;
          return tun(b, true);
        }
        // Erst ablegen, was keiner braucht. Der zweite Druck hebt dann auf.
        tun(b, false);
        const ging = tun(b, true);
        tun(b, false);
        return ging && ich.haende !== null;
      }
      case 'klappe': {
        laufe(b, 0, 0);
        const x = s.nachschub.klappen[v.nr]!;
        if (x.zustand === 'voll') return tun(b, true);
        return x.zustand === 'angekuendigt' && wartetSchon < KLAPPE.ankuendigung + 10;
      }
      case 'kaufen': {
        laufe(b, 0, 0);
        k.handeln(sitz, { art: 'kaufen', teil: v.teil });
        return false;
      }
      case 'bauen': {
        laufe(b, 0, 0);
        const stelle = s.baustellen.find((x) => x.art === v.bauwerk && weit(x.ort, v.platz) < 0.01 && x.ort.y === v.platz.y);
        if (!stelle) {
          if (m.tut) tun(b, false);
          if (!k.handeln(sitz, { art: 'bauen', bauwerk: v.bauwerk, ort: v.platz })) { m.schlecht.set(schluessel(v.platz), k.zeit + 15); return false; }
          return true;
        }
        const fehlt = braucht(stelle.art, stelle.drin);
        if (fehlt.length === 0) return tun(b, true);
        if (!beiSich(ich).some((t) => fehlt.includes(t))) { tun(b, false); return false; }
        // Der Knopf gilt der nächsten Baustelle. Liegt eine andere näher, kommt hier nie etwas an.
        if (wartetSchon > VORHABEN.einlegen) { tun(b, false); m.schlecht.set(schluessel(v.platz), k.zeit + 15); return false; }
        tun(b, false);
        const ging = tun(b, true);
        // Fehlt danach noch etwas, war es nur das Einlegen; dann ist die Hand wieder frei.
        if (beiSich(ich).filter((t) => fehlt.includes(t)).length < fehlt.length) tun(b, false);
        return ging;
      }
    }
  }

  // -------------------------------------------------------------- Ein Takt

  function denke(b: Bild): void {
    const { m, ich, k, s, f } = b;
    if (wirdGefuehrt(ich)) {
      verwerfe(m); m.flucht = null; m.gefahr = null; m.duckt = null; m.steht = { x: ich.x, z: ich.z, um: k.zeit };
      if (m.tut) tun(b, false);
      // Im Glas bringt Zappeln nur etwas, wenn draußen jemand hilft.
      const lohnt = ich.zustand === 'zappelt' || (ich.imGlas !== null && s.glaeser[ich.imGlas]!.fortschritt > 0);
      if (lohnt && k.zeit >= m.tippUm) { m.tippUm = k.zeit + VORHABEN.tippen * (0.8 + k.zufall() * 0.6); k.handeln(b.sitz, { art: 'zappeln' }); }
      return;
    }
    if (weit(m.steht, ich) > 0.3 || m.tut) m.steht = { x: ich.x, z: ich.z, um: k.zeit };
    if (flucht(b)) return;
    if (f.benommen > 0) { if (m.tut) tun(b, false); return; }
    // Umgeworfen oder abgelöst: Der Knopf ist unten, aber es geschieht nichts mehr. Neu drücken.
    if (m.tut && k.zeit - m.tutSeit > (m.vorhaben?.art === 'klappe' ? KLAPPE.oeffnen + 0.3 : 0.3) && !['baut', 'befreit', 'steigt_aus'].includes(ich.zustand)) tun(b, false);
    const gebunden = m.uebergangSeit !== null || f.hochzug || ich.klettertAn !== null || !f.amBoden, arbeitet = m.tut && ['baut', 'befreit', 'steigt_aus'].includes(ich.zustand);
    if (!gebunden && !arbeitet && k.zeit >= m.neuUm) {
      const karte = karteFuer(b), alt = m.vorhaben, neues = vornehmen(b, karte);
      const gleich = alt && neues && alt.art === neues.art && alt.knoten === neues.knoten;
      // Wer wartet, wartet eine Weile an derselben Stelle.
      if (!(alt?.art === 'warten' && neues?.art === 'warten' && k.zeit - alt.seit < VORHABEN.warten && !zuLange(b))) {
        if (!gleich) { if (m.tut) tun(b, false); m.versatz = { x: (k.zufall() * 2 - 1) * st.ungenau, z: (k.zufall() * 2 - 1) * st.ungenau }; }
        m.vorhaben = neues && gleich ? { ...neues, seit: alt.seit } : neues;
        m.weg = neues ? wegNach(karte, neues.knoten) : [];
      }
      m.neuUm = k.zeit + WEGE.neu;
    }
    // Hier hört das Wegenetz auf, etwa auf dem Deckel eines Glases oder auf einem Pappdach: hinunter, wo er geradeaus hinkommt.
    if (!gebunden && !arbeitet && knotenBei(netz(), ich) < 0) {
      const hin = hinunter(ich, umfeldFuer(s, ich.id).flaechen), l = hin ? weit(hin, ich) || 1 : 1;
      laufe(b, hin ? (hin.x - ich.x) / l : 0, hin ? (hin.z - ich.z) / l : 0, !hin);
      return;
    }
    // Im Vorbeilaufen an Sprossen geraten, die er gar nicht hinaufwollte: abspringen und neu suchen.
    if (ich.klettertAn !== null && m.weg[0]?.kante.art !== 'klettern') { laufe(b, 0, 0, !m.springt); verwerfe(m); m.neuUm = 0; return; }
    if (laufeWeg(b)) return;
    if (!m.vorhaben) { laufe(b, 0, 0); return; }
    if (m.vorhaben.art === 'warten') { laufe(b, 0, 0); return; }
    if (!tue(b, m.vorhaben)) {
      if (m.tut) tun(b, false);
      m.vorhaben = null;
      m.neuUm = Math.min(m.neuUm, k.zeit + inSpanne(st.denken, k.zufall()));
    }
  }

  return {
    name: 'bot-mensch',
    start(k: BotKontext): void {
      // Das Wegenetz kostet einmal je Prozess rund 0.3 s. Lieber beim Anlegen der Runde als im ersten Takt.
      if (k.botSitze('mensch').length > 0) bauplaetze();
    },
    schritt(k: BotKontext, _dt: number): void {
      const sitze = k.botSitze('mensch');
      if (laune.size === 0) for (const art of HINAUS) laune.set(art, k.zufall() * SAMMELN.laune);
      for (const sitz of merker.keys()) if (!sitze.includes(sitz)) merker.delete(sitz);
      for (const sitz of sitze) {
        if ((k.takt + sitz) % BLICK.mensch !== 0) continue;
        const s = k.sichtFuer(sitz), ich = s.menschen.find((f) => f.id === s.ich.mensch), f = s.ich.figur;
        // Der Bot übernimmt, was die Hand vorher gedrückt hielt, nicht: runde.ts lässt beim Wechsel alles los.
        let m = merker.get(sitz);
        if (!m) merker.set(sitz, m = neu(k, s));
        for (const x of s.bauwerke) if (fuehrtHinaus(x)) { const da = m.gesehen.get(x.art); if (da) da.add(x.id); else m.gesehen.set(x.art, new Set([x.id])); }
        if (ich && f) denke({ s, ich, f, m, k, sitz });
      }
    },
    handeln: () => false,
    sicht: () => null,
  };
};
export const botMensch = botMenschMit('mittel');

const KEINE: ReadonlySet<number> = new Set();
/** Die nächste Stelle des Wegenetzes, auf die er fällt, wenn er geradeaus losläuft, ohne unterwegs anzustoßen. */
function hinunter(ich: Punkt3, flaechen: readonly Flaeche[]): Knoten | null {
  let beste: Knoten | null = null, wert = Infinity;
  for (const n of netz().knoten) {
    const w = weit(n, ich);
    if (w >= wert || n.y > ich.y + 0.1 || Math.abs((flaecheUnter(n.x, n.z, ich.y + 0.1, flaechen)?.y ?? Infinity) - n.y) > 0.1) continue;
    const schritte = Math.ceil(w / 0.25);
    let frei = true;
    for (let i = 1; i <= schritte && frei; i++) frei = istFrei(ich.x + ((n.x - ich.x) * i) / schritte, ich.y + 0.02, ich.z + ((n.z - ich.z) * i) / schritte, flaechen);
    if (frei) { wert = w; beste = n; }
  }
  return beste;
}

/** Verdeckte Knoten auf der Höhe dieser Figur, in Reichweite einer Flucht. */
function deckungen(ich: Punkt3): number[] {
  return netz().knoten.filter((k) => k.verdeckt && Math.abs(k.y - ich.y) < 0.4 && weit(k, ich) <= FLUCHT.deckung).map((k) => k.nr);
}
