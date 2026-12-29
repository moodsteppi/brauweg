/**
 * Der Bot für Menschen.
 *
 * Er bekommt nur, was ein Gerät auch bekäme: k.sichtFuer(sitz) für jeden aus k.botSitze('mensch'), und handelt mit
 *   k.handeln(sitz, aktion). Merker je Sitz stehen in der Fabrik; wechselt der Sitz mitten in der Runde, fangen sie neu an.
 *
 * Ein Takt: hinsehen (lerne), vor einem Griff ausweichen und vor der Hand verschwinden (flucht), vor einer Schallwelle stillhalten (still),
 *   sonst sich etwas vornehmen (vornehmen) und es Schritt für Schritt tun (laufeWeg, tue). Die Knackspiele stehen in knacker.ts.
 * Er weiß nur, was die Menschen herausgefunden haben: Welcher Ausgang geht und wo das Werkzeug liegt, muss auch er erst suchen, zwischen den
 *   Kästchen, die am Weg liegen. Die Stellen, an denen Werkzeug liegen kann, kennt er wie jemand, der das Haus schon öfter gesehen hat.
 *
 * Laufen ohne `folge` gilt bis zur nächsten Aktion, auch der Sprungknopf: Wer noch einmal springen will, lässt ihn
 *   dazwischen los. Zahlen: bots/werte.ts.
 */
import { ABLAGEN, AUSGAENGE, DURCHGAENGE, GLASMASS, KAESTEN, KASTENMASS, STREICHE, flaecheUnter, freieSicht, istFrei, versteckBei } from '../arena.js';
import { wirdGefuehrt } from '../bewegung.js';
import { schlagUm, zeigtStelle } from '../glasspiel.js';
import { GARTENTORE, drinnen, tormitte } from '../grund.js';
import { amWerk, wellenankunft } from '../horchen.js';
import { untenDrin } from '../tunnel.js';
import { alleSchluessel, hatWerkzeug, streicheAus } from '../tun.js';
import type { BotKontext, DurchgangZustand, Flaeche, GlasNr, Lauffigur, MenschSicht, Punkt, Punkt3, RegelteilFabrik, Sicht } from '../typen.js';
import { DT, ERKUNDEN, HORCHEN, MENSCH } from '../werte.js';
import { geradeFrei, handlicht, inSpanne, kennung, knotenBei, lagemacher, netz, pflichtVon, sucheWege, weit, wegNach, type Karte, type Knoten, type Lage, type Wegstueck } from './gemeinsam.js';
import { knackzug, neueKnackhand, type Knackhand } from './knacker.js';
import { BLICK, FLUCHT, MENSCHEN, STILL, VORHABEN, WEGE, type MenschStaerke, type Staerke } from './werte.js';

/** Was er gerade vorhat. `ort` ist die Stelle, an der er es tut; `knoten` der nächste im Wegenetz. */
type Vorhaben = { knoten: number; ort: Punkt3; seit: number } & (
  | { art: 'schluessel'; nr: number }
  | { art: 'hinaus'; nr: number }
  | { art: 'befreien'; glas: GlasNr }
  /** Nachsehen, ob es dort hinausgeht. */
  | { art: 'hinsehen'; nr: number }
  /** Nach Werkzeug suchen, wo welches liegen könnte (Nummer in ABLAGEN), und eines holen, das schon jemand gesehen hat. */
  | { art: 'suchen'; nr: number }
  | { art: 'holen' }
  /** Das Alien ärgern: Licht aus, Teller klirren lassen, Wasser aufdrehen. */
  | { art: 'streich'; nr: number }
  /** Draußen: durch dieses Gartentor. */
  | { art: 'tor'; nr: number }
  /** In Deckung oder ins Dunkle. Danach wartet er dort, bis die Hand weg ist. */
  | { art: 'fort' }
);
interface Merker {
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
  /** Bis dahin wartet er in der Deckung. */
  wartetBis: number;
  /** Seit wann er an dieser Stelle gegen etwas anläuft, siehe steckt(). */
  steckt: Punkt & { seit: number; zuletzt: number };
  springt: boolean;
  /** Die Welle, vor der er gerade überlegt hat, und ob er dabei stillhält. */
  welle: { seit: number; haelt: boolean } | null;
  tippUm: number;
  versatz: Punkt;
  knack: Knackhand;
  /** An der Hecke: So lange nach dem letzten Zug kommt der nächste. */
  zugNach: number;
  /** Im Glas: der nächste Schlag, so genau, wie es ihm gelingt. */
  glas: { seit: number; nr: number; um: number } | null;
}
type Bild = { s: Sicht; ich: MenschSicht; f: Lauffigur; m: Merker; k: BotKontext; sitz: number; lage: Lage };

export const botMenschMit = (staerke: Staerke): RegelteilFabrik<BotKontext> => () => {
  const st: MenschStaerke = MENSCHEN[staerke];
  const merker = new Map<number, Merker>(), lageFuer = lagemacher();
  const neu = (k: BotKontext): Merker => ({
    gesehenUm: k.zeit, kennt: new Map(), laune: DURCHGAENGE.map(() => k.zufall() * VORHABEN.laune), suchlaune: ABLAGEN.map(() => k.zufall() * VORHABEN.laune), abgesucht: new Set(), kastenLaune: KAESTEN.map(() => k.zufall() * VORHABEN.laune), streichAb: k.zeit + inSpanne(VORHABEN.streich, k.zufall()) / 2, vorhaben: null, weg: [], neuUm: 0, gesuchtUm: -Infinity,
    uebergangSeit: null, hobAb: false, gesperrt: new Map(), gefahr: null, flucht: null, wartetBis: 0, ueberlegtBis: 0,
    steckt: { x: 0, z: 0, seit: 0, zuletzt: 0 }, springt: false, welle: null, tippUm: 0, versatz: { x: 0, z: 0 }, knack: neueKnackhand(), zugNach: st.zugtakt[0], glas: null,
  });
  const laufe = ({ k, sitz, m, f }: Bild, x: number, z: number, springen = false): void => {
    const zieht = f.klettert !== null && !springen && f.klettert.seit + DT >= m.zugNach;
    if (zieht) m.zugNach = inSpanne(st.zugtakt, k.zufall());
    k.handeln(sitz, { art: 'laufen', x, z, springen, zieht });
    m.springt = springen;
  };
  const steh = (b: Bild): void => laufe(b, 0, 0);
  const verwerfe = (m: Merker): void => { m.vorhaben = null; m.weg = []; m.uebergangSeit = null; };

  // -------------------------------------------------------------- Was er sieht

  function lerne({ s, ich, m }: Bild): void {
    for (const d of s.durchgaenge) if (d.zustand !== 'unbekannt') m.kennt.set(d.nr, d.zustand);
    if (untenDrin(ich.y)) return;
    for (const [nr, p] of ABLAGEN.entries()) if (!m.abgesucht.has(nr) && weit(p, ich) < ERKUNDEN.werkzeug && freieSicht(ich, p)) m.abgesucht.add(nr);
  }
  /** Ist das Alien da und kann etwas tun? */
  const alienDa = ({ alien }: Sicht): boolean => !pflichtVon(alien);
  /** In seinem Licht, oder kurz davor. Mauern halten es auf, und der Boden auch. */
  const imLicht = ({ s }: Bild, p: Punkt3): boolean => { const h = handlicht(s.alien); return h !== null && !untenDrin(p.y) && weit(h, p) < h.licht + FLUCHT.vorsicht && freieSicht(h, p); };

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
    const { s, ich, f, m, k } = b, { alien } = s;
    if (m.flucht) {
      const dx = m.flucht.ort.x - ich.x, dz = m.flucht.ort.z - ich.z, l = Math.hypot(dx, dz);
      if (k.zeit < m.flucht.bis && l > 0.25) { laufe(b, dx / l, dz / l, steckt(b)); return true; }
      m.flucht = null; m.neuUm = 0;
    }
    if (f.hochzug || (!f.amBoden && !f.klettert) || untenDrin(f.y)) return false;
    // Unter dem Tisch zählt nur, ob die Hand genau diesen Tisch will.
    const schatten = alien.anlauf, unter = ich.geheim?.verdeckt ? versteckBei(ich.x, ich.y, ich.z, s.dinge)?.nr ?? null : null;
    const gilt = schatten && (unter === null ? schatten.ding === null && weit(schatten, ich) < FLUCHT.anlauf : schatten.ding === unter);
    if (!gilt) { m.gefahr = null; return false; }
    m.gefahr ??= { seit: k.zeit, reaktion: inSpanne(st.reaktion, k.zufall()) * (k.zufall() < st.uebersieht ? 2 : 1) };
    if (k.zeit - m.gefahr.seit < m.gefahr.reaktion) return false;
    // An der Hecke kommt er nicht weg, nur hinunter.
    if (f.klettert) { m.gefahr = null; verwerfe(m); m.neuUm = 0; laufe(b, 0, 0, !m.springt); return true; }
    verwerfe(m);
    m.flucht = { ort: ausweichen(b, schatten), bis: k.zeit + inSpanne(FLUCHT.dauer, k.zufall()) };
    m.gefahr = null;
    return true;
  }

  /**
   * Gleich läuft die Schallwelle über ihn hinweg: einen leisen Schritt weg vom Riegel, denn dort hörte sie ihn immer, und stehen bleiben. Im
   * Versteck findet sie ihn ohnehin nicht, unten und im Garten hilft Stillhalten nichts.
   */
  function still(b: Bild): boolean {
    const { s, ich, f, m, k } = b, w = s.alien.horcht;
    if (!w || ich.geheim?.verdeckt || !drinnen(ich) || f.gang || f.hochzug || f.schlupf || !f.amBoden) return false;
    if (m.welle?.seit !== w.seit) m.welle = { seit: w.seit, haelt: k.zufall() < st.haeltStill };
    const da = wellenankunft(w, ich);
    if (!m.welle.haelt || k.zeit < da - STILL.vorher || k.zeit > da + HORCHEN.nachsicht + STILL.nachher) return false;
    if (amWerk(ich.zustand)) laufe(b, -Math.sin(f.winkel) * STILL.schritt, -Math.cos(f.winkel) * STILL.schritt); else steh(b);
    return true;
  }

  /** Das nächste Versteck oder das nächste Dunkel, je nachdem, was schneller geht. */
  function fort(b: Bild, karte: Karte): Vorhaben | null {
    const { k, s, lage } = b, n = netz(), { hand } = s.alien;
    let beste: Knoten | null = null, wert = Infinity;
    for (const x of n.knoten) {
      const verdeckt = lage.deckt[x.nr] === 1, d = karte.dauer[x.nr]! - (verdeckt ? FLUCHT.liebsterTisch : 0) + (verdeckt && weit(x, hand) < FLUCHT.handnah ? FLUCHT.handnahKostet : 0);
      if (d >= wert || !(verdeckt || !imLicht(b, x))) continue;
      wert = d; beste = x;
    }
    return beste && { art: 'fort', knoten: beste.nr, ort: beste, seit: k.zeit };
  }

  // -------------------------------------------------------------- Sich etwas vornehmen

  function karteFuer({ s, ich, m, k, lage }: Bild): Karte {
    for (const [weg, bis] of m.gesperrt) if (bis < k.zeit) m.gesperrt.delete(weg);
    const zu = new Set(DURCHGAENGE.filter((d) => m.kennt.get(d.nr) === 'zu').map((d) => d.nr));
    // Im Garten hängt die Hand ohnehin gleich über ihm und kommt mit. Machte sie dort jeden Weg teuer, liefe er vor ihr hin und her, statt zum Tor.
    const licht = handlicht(s.alien), hand = licht && imGarten(ich) && weit(licht, ich) < FLUCHT.klebt ? null : licht;
    return sucheWege(netz(), { start: knotenBei(netz(), ich), zu, gesperrt: new Set(m.gesperrt.keys()), hand, lage });
  }

  function befreien(b: Bild, karte: Karte): Vorhaben | null {
    const { s, ich, k, lage } = b;
    const frei = s.menschen.filter((x) => x.imGlas === null && !wirdGefuehrt(x));
    const offenUm = (s.zusatz.glas?.offenUm ?? []) as (number | null)[];
    let beste: Vorhaben | null = null, wert = Infinity;
    for (const g of s.glaeser) {
      const um = offenUm[g.nr] ?? null;
      if (um === null || um - s.zeit < VORHABEN.glasGleichAuf || (alienDa(s) && weit(s.alien.hand, g) < VORHABEN.glasBewacht)) continue;
      // Einer genügt. Es geht, wer am nächsten ist.
      if (frei.some((x) => x.id !== ich.id && weit(x, g) < weit(ich, g) - 0.5)) continue;
      const w = Math.atan2(ich.x - g.x, ich.z - g.z), r = GLASMASS.radius + MENSCH.radius + 0.25;
      const plaetze = Array.from({ length: 8 }, (_, i) => w + (i * Math.PI) / 4).map((v) => ({ x: g.x + Math.sin(v) * r, y: 0, z: g.z + Math.cos(v) * r })).filter((p) => istFrei(p.x, 0, p.z, lage.fest));
      for (const ort of plaetze) {
        const knoten = knotenBei(netz(), ort, 1);
        if (knoten < 0 || karte.dauer[knoten]! >= wert) continue;
        wert = karte.dauer[knoten]!;
        beste = { art: 'befreien', glas: g.nr, knoten, ort, seit: k.zeit };
      }
    }
    return beste;
  }

  /** Das Kästchen, das er am schnellsten offen hätte. Jeder nimmt sich ein eigenes, solange es genug gibt. */
  function schluessel({ s, m, k, ich, lage }: Bild, karte: Karte): Vorhaben | null {
    let beste: Vorhaben | null = null, wert = Infinity;
    for (const x of KAESTEN) {
      const stand = s.kaesten[x.nr]!;
      if (stand.zustand !== 'zu') continue;
      const besetzt = s.menschen.some((f) => f.id !== ich.id && f.zustand === 'knackt' && weit(f, x) < 1.6);
      const plaetze = [[0, 1], [0, -1], [1, 0], [-1, 0]].map(([i, j]) => ({ x: x.x + i! * (KASTENMASS.b / 2 + 0.45), y: 0, z: x.z + j! * (KASTENMASS.t / 2 + 0.45) }));
      for (const ort of plaetze) {
        const knoten = knotenBei(netz(), ort, 1);
        if (knoten < 0 || !istFrei(ort.x, 0, ort.z, lage.fest)) continue;
        const w = karte.dauer[knoten]! + (stand.riegel - stand.auf) * VORHABEN.riegel + m.kastenLaune[x.nr]! + (besetzt ? VORHABEN.besetzt : 0) - (m.vorhaben?.art === 'schluessel' && m.vorhaben.nr === x.nr ? VORHABEN.treue : 0);
        if (w < wert) { wert = w; beste = { art: 'schluessel', nr: x.nr, knoten, ort, seit: k.zeit }; }
      }
    }
    return beste;
  }

  /** Liegt eine Stelle für einen Streich in der Nähe und geht dort gerade einer? */
  function streich({ s, m, k }: Bild, karte: Karte): Vorhaben | null {
    if (k.zeit < m.streichAb) return null;
    let beste: Vorhaben | null = null, wert: number = VORHABEN.streichWeit;
    for (const { nr, bereit } of streicheAus(s)) {
      const { x, z } = STREICHE[nr]!, knoten = bereit ? knotenBei(netz(), { x, y: 0, z }, 1) : -1;
      if (knoten < 0 || karte.dauer[knoten]! >= wert) continue;
      wert = karte.dauer[knoten]!;
      beste = { art: 'streich', nr, knoten, ort: { x, y: 0, z }, seit: k.zeit };
    }
    return beste;
  }

  /** Geht es hier hinaus, sobald alle Schlüssel da sind? */
  const bereit = ({ s, m }: Bild, nr: number): boolean => { const weiss = m.kennt.get(nr); return weiss === 'offen' || (weiss === 'verriegelt' && hatWerkzeug(s.werkzeuge, nr)); };
  /**
   * Was vor dem Ausbruch noch fehlt, das Nächste zuerst: Schlüssel, ein Ausgang, der geht, und sein Werkzeug. Mit einem Ausgang, für den es alles
   * hat, sucht niemand weiter.
   */
  function vorbereiten(b: Bild, karte: Karte): Vorhaben | null {
    const { s, m, k } = b;
    let beste = alleSchluessel(s.schluessel) ? null : schluessel(b, karte), wert = beste ? karte.dauer[beste.knoten]! + VORHABEN.schluessel : Infinity;
    if (AUSGAENGE.some((d) => bereit(b, d.nr))) return beste;
    const nimm = (was: { art: 'hinsehen' | 'suchen'; nr: number } | { art: 'holen' }, p: Punkt, y: number, dazu: number): void => {
      const knoten = knotenBei(netz(), { ...p, y }, 1), treu = m.vorhaben?.art === was.art && m.vorhaben.knoten === knoten ? VORHABEN.treue : 0, w = knoten < 0 ? Infinity : karte.dauer[knoten]! + dazu - treu;
      if (w < wert) { wert = w; beste = { ...was, knoten, ort: { x: p.x, y, z: p.z }, seit: k.zeit }; }
    };
    for (const w of s.werkzeuge) if (!w.da) nimm({ art: 'holen' }, w, 0, 0);
    for (const d of AUSGAENGE) if (!m.kennt.has(d.nr)) nimm({ art: 'hinsehen', nr: d.nr }, d.a, d.a.y, VORHABEN.hinsehen + m.laune[d.nr]!);
    // Überall war er schon: Dann hat er etwas übersehen und fängt von vorn an.
    if (m.abgesucht.size === ABLAGEN.length) m.abgesucht.clear();
    for (const [nr, p] of ABLAGEN.entries()) if (!m.abgesucht.has(nr)) nimm({ art: 'suchen', nr }, p, 0, VORHABEN.suchen + m.suchlaune[nr]!);
    return beste;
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

  function vornehmen(b: Bild, karte: Karte): Vorhaben | null {
    const { s, ich, m, k } = b;
    if (imGarten(ich)) return zumTor(b, karte);
    if (imLicht(b, ich)) {
      m.wartetBis = k.zeit + inSpanne(FLUCHT.nachwarten, k.zufall());
      const v = m.vorhaben, d = v?.art === 'hinaus' ? s.durchgaenge[v.nr]! : v?.art === 'schluessel' ? s.kaesten[v.nr]! : null, dran = d !== null && ich.zustand === 'knackt' && d.auf === d.riegel - 1 && d.fortschritt >= VORHABEN.gleichOffen;
      if (dran) return v;
      return ich.geheim?.verdeckt ? { art: 'fort', knoten: knotenBei(netz(), ich), ort: { x: ich.x, y: ich.y, z: ich.z }, seit: k.zeit } : fort(b, karte);
    }
    if (k.zeit < m.wartetBis && m.vorhaben?.art === 'fort') return m.vorhaben;
    return befreien(b, karte) ?? streich(b, karte) ?? (alleSchluessel(s.schluessel) ? hinaus(b, karte) : null) ?? vorbereiten(b, karte);
  }

  // -------------------------------------------------------------- Laufen

  /** Er will laufen und kommt nicht vom Fleck: meist eine Kante, da hilft ein Sprung. Nur wer läuft, fragt das. */
  function steckt({ m, f, k }: Bild): boolean {
    const { steckt: x } = m;
    if (k.zeit - x.zuletzt > 0.15 || weit(x, f) > 0.2) { x.x = f.x; x.z = f.z; x.seit = k.zeit; }
    x.zuletzt = k.zeit;
    return f.amBoden && k.zeit - x.seit > WEGE.steckt && !m.springt;
  }
  /** Ein Schritt auf dem Weg. true, solange noch Weg vor ihm liegt. */
  function laufeWeg(b: Bild): boolean {
    const { m, f, k } = b, n = netz(), stueck = m.weg[0];
    if (!stueck) return false;
    const { kante } = stueck, ziel = n.knoten[kante.nach]!, von = n.knoten[stueck.von]!;
    if (kante.art === 'gehen') {
      // So weit vorausschauen, wie es geradeaus geht. Sonst liefe er im Zickzack über das Raster.
      let bis = 0;
      const hier = { x: f.x, y: f.y, z: f.z };
      while (bis + 1 < m.weg.length && bis < 12 && m.weg[bis + 1]!.kante.art === 'gehen' && geradeFrei(n, b.lage, hier, n.knoten[m.weg[bis + 1]!.kante.nach]!)) bis++;
      const p = n.knoten[m.weg[bis]!.kante.nach]!, danach = m.weg[bis + 1], genau = !danach || danach.kante.art !== 'gehen';
      const dx = p.x + (genau ? 0 : m.versatz.x) - f.x, dz = p.z + (genau ? 0 : m.versatz.z) - f.z, l = Math.hypot(dx, dz);
      if (l < (genau ? 0.14 : 0.35)) { m.weg.splice(0, bis + 1); return m.weg.length > 0 ? laufeWeg(b) : false; }
      if (f.amBoden && Math.abs(f.y - p.y) > 0.5) { m.weg = []; m.neuUm = 0; return true; }
      // Kurz vor einer genauen Stelle langsamer, ein Takt ist 24 cm, unten doppelt so viel.
      const t = genau ? Math.min(1, Math.max(0.2, l / (untenDrin(f.y) ? 0.44 : 0.22))) : 1;
      laufe(b, (dx / l) * t, (dz / l) * t, steckt(b));
      if (k.zeit - m.steckt.seit > WEGE.aufgeben) { m.steckt.seit = k.zeit; m.neuUm = 0; m.versatz = { x: k.zufall() - 0.5, z: k.zufall() - 0.5 }; }
      return true;
    }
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
      if (!f.gang && !k.handeln(b.sitz, { art: 'tun' })) { m.kennt.set(kante.gang!, 'zu'); verwerfe(m); m.neuUm = 0; }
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
    const spiel = s.ich.knack, zug = spiel && knackzug(m.knack, spiel, k.zeit, st, () => k.zufall());
    if (zug) k.handeln(sitz, { art: 'knack', nr: spiel.nr + 1, zug });
  }

  /** Nachsehen und Suchen ist erledigt, sobald er die Stelle sieht: Bis ganz hin muss er nicht. */
  const hatGesehen = ({ s, m }: Bild, v: Vorhaben): boolean =>
    (v.art === 'hinsehen' && m.kennt.has(v.nr)) || (v.art === 'suchen' && m.abgesucht.has(v.nr)) || (v.art === 'holen' && !s.werkzeuge.some((w) => !w.da && weit(w, v.ort) < 0.1));
  /** Er ist da. false, wenn das Vorhaben erledigt oder hinfällig ist. */
  function tue(b: Bild, v: Vorhaben): boolean {
    const { s, ich, m, k, sitz } = b;
    // Die letzten Zentimeter bis zum Zaun: geradeaus weiter.
    if (v.art === 'tor') { const dx = v.ort.x - ich.x, dz = v.ort.z - ich.z, l = Math.hypot(dx, dz) || 1; laufe(b, dx / l, dz / l, steckt(b)); return true; }
    if (v.art === 'fort') { steh(b); return imLicht(b, ich) || k.zeit < m.wartetBis; }
    // Alle Schlüssel sind da, während er noch am letzten Kästchen sitzt: weiter zum Ausgang.
    const vorbei = v.art === 'schluessel' && alleSchluessel(s.schluessel);
    if (!vorbei && amWerk(ich.zustand)) { steh(b); knacke(b); return true; }
    if (v.art === 'hinaus' && m.kennt.get(v.nr) === 'zu') return false;
    if (hatGesehen(b, v)) return false;
    if (v.art === 'schluessel' && (s.kaesten[v.nr]!.zustand !== 'zu' || alleSchluessel(s.schluessel))) return false;
    if (v.art === 'befreien' && s.glaeser[v.glas]!.insassen.length === 0) return false;
    // Der Knoten ist nah, aber nicht genau die Stelle. Erst hinstellen, dann drücken.
    const dx = v.ort.x - ich.x, dz = v.ort.z - ich.z, l = Math.hypot(dx, dz);
    if (l > 0.3 && k.zeit - v.seit < 20) { const t = Math.min(1, Math.max(0.25, l / 0.25)); laufe(b, (dx / l) * t, (dz / l) * t, steckt(b)); return true; }
    steh(b);
    if (v.art === 'streich') m.streichAb = k.zeit + inSpanne(VORHABEN.streich, k.zufall());
    return k.handeln(sitz, { art: 'tun' }) && v.art !== 'streich';
  }

  /** Allein im Glas: auf die Stelle schlagen, die gerade leuchtet, wenn ihr Ring sitzt. Ganz genau trifft er nicht immer. */
  function schlageGlas({ s, m, k, sitz }: Bild): void {
    const g = s.ich.glasspiel, nr = g ? g.schlaege.findIndex((x, i) => x === null && schlagUm(g, i) > k.zeit - st.glas - DT) : -1;
    if (!g || nr < 0) return;
    if (m.glas?.seit !== g.seit || m.glas.nr !== nr) m.glas = { seit: g.seit, nr, um: schlagUm(g, nr) + (k.zufall() * 2 - 1) * st.glas };
    if (k.zeit >= m.glas.um - DT / 2 && zeigtStelle(g, nr, k.zeit)) k.handeln(sitz, { art: 'glasschlag', stelle: nr, um: k.zeit });
  }

  // -------------------------------------------------------------- Ein Takt

  function denke(b: Bild): void {
    const { m, ich, k, s, f } = b;
    lerne(b);
    if (wirdGefuehrt(ich)) {
      verwerfe(m); m.flucht = null; m.gefahr = null;
      // Im Glas bringt Zappeln nur etwas, wenn draußen jemand hilft.
      const lohnt = ich.zustand === 'zappelt' || (ich.imGlas !== null && s.glaeser[ich.imGlas]!.fortschritt > 0);
      if (ich.imGlas !== null && !lohnt) schlageGlas(b);
      if (lohnt && k.zeit >= m.tippUm) { m.tippUm = k.zeit + VORHABEN.tippen * (0.8 + k.zufall() * 0.6); k.handeln(b.sitz, { art: 'zappeln' }); }
      return;
    }
    // Umgeworfen: Danach liegt er woanders und denkt neu nach.
    if (f.liegt > 0) { verwerfe(m); m.flucht = null; m.gefahr = null; m.neuUm = 0; return; }
    if (f.gang && !m.weg.length) { steh(b); return; }
    if (m.vorhaben && hatGesehen(b, m.vorhaben) && m.uebergangSeit === null) { verwerfe(m); m.neuUm = 0; }
    // Draußen zählt nur noch das Tor.
    if (imGarten(ich) && m.vorhaben?.art !== 'tor') { verwerfe(m); m.neuUm = 0; }
    if (flucht(b) || still(b)) return;
    const gebunden = m.uebergangSeit !== null || f.hochzug !== null || f.gang !== null || f.schlupf !== null || !f.amBoden, arbeitet = amWerk(ich.zustand);
    // Kommt das Licht, entscheidet er sofort neu, sonst hin und wieder. Auch, wenn ihm eben das Versteck weggenommen wurde.
    // Mitten im Knacken nur dann, oder wenn es sich erledigt hat: Ohne Vorhaben säße er sonst bis zum Schluss an einem Kästchen, das niemand mehr braucht.
    const hell = imLicht(b, ich), ertappt = hell && k.zeit - m.gesuchtUm > WEGE.bedenken && (m.vorhaben?.art !== 'fort' || (m.weg.length === 0 && !ich.geheim?.verdeckt));
    if (!gebunden && ((k.zeit >= m.neuUm && k.zeit > m.gesuchtUm + DT) || ertappt) && (!arbeitet || hell || !m.vorhaben || (m.vorhaben.art === 'schluessel' && alleSchluessel(s.schluessel)))) {
      m.gesuchtUm = k.zeit;
      const karte = karteFuer(b), alt = m.vorhaben, neues = vornehmen(b, karte), gleich = alt && neues && alt.art === neues.art && alt.knoten === neues.knoten;
      if (!gleich) {
        m.versatz = { x: (k.zufall() * 2 - 1) * st.ungenau, z: (k.zufall() * 2 - 1) * st.ungenau };
        // Ein neues Ziel sucht jeder erst einmal auf der Karte. Wer weg will, überlegt nicht.
        m.ueberlegtBis = hell || neues?.art === 'fort' || neues?.art === 'tor' ? 0 : k.zeit + inSpanne(st.denken, k.zufall());
      }
      m.vorhaben = neues && gleich ? { ...neues, seit: alt.seit } : neues;
      m.weg = neues ? wegNach(karte, neues.knoten) : [];
      m.neuUm = k.zeit + WEGE.neu;
    }
    // Hier hört das Wegenetz auf, etwa auf dem Deckel eines Glases: hinunter, wo er geradeaus hinkommt.
    if (!gebunden && !arbeitet && knotenBei(netz(), ich) < 0) {
      const hin = hinunter(ich, b.lage.fest), l = hin ? weit(hin, ich) || 1 : 1;
      laufe(b, hin ? (hin.x - ich.x) / l : 0, hin ? (hin.z - ich.z) / l : 0, !hin);
      return;
    }
    if (!gebunden && !arbeitet && !hell && k.zeit < m.ueberlegtBis) { steh(b); return; }
    if (laufeWeg(b)) return;
    if (!m.vorhaben) { steh(b); return; }
    if (!tue(b, m.vorhaben)) {
      m.vorhaben = null;
      m.neuUm = Math.min(m.neuUm, k.zeit + inSpanne(st.denken, k.zufall()));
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

/** Die nächste Stelle des Wegenetzes, auf die er fällt, wenn er geradeaus losläuft, ohne unterwegs anzustoßen. */
function hinunter(ich: Punkt3, fest: readonly Flaeche[]): Knoten | null {
  let beste: Knoten | null = null, wert = Infinity;
  for (const n of netz().knoten) {
    const w = weit(n, ich);
    if (w >= wert || n.y > ich.y + 0.1 || Math.abs((flaecheUnter(n.x, n.z, ich.y + 0.1, fest)?.y ?? Infinity) - n.y) > 0.1) continue;
    const schritte = Math.ceil(w / 0.25);
    let frei = true;
    for (let i = 1; i <= schritte && frei; i++) frei = istFrei(ich.x + ((n.x - ich.x) * i) / schritte, ich.y + 0.02, ich.z + ((n.z - ich.z) * i) / schritte, fest);
    if (frei) { wert = w; beste = n; }
  }
  return beste;
}
