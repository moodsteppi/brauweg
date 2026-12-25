/**
 * Der Bot für Menschen.
 *
 * Er bekommt nur, was ein Gerät auch bekäme: k.sichtFuer(sitz) für jeden aus k.botSitze('mensch'), und handelt mit
 *   k.handeln(sitz, aktion). Merker je Sitz stehen in der Fabrik; wechselt der Sitz mitten in der Runde, fangen sie neu an.
 *
 * Ein Takt: hinsehen (lerne), vor einem Griff ausweichen und vor der Hand verschwinden (flucht), sonst sich etwas vornehmen
 *   (vornehmen) und es Schritt für Schritt tun (laufeWeg, tue).
 * Er weiß nur, was er gesehen hat: Ob ein Ausgang versperrt ist, steht zwar in der Sicht, aber er schaut erst nach, wenn er im
 *   selben Raum ist. Sonst liefen Bots nie vergeblich, und Menschen schon.
 *
 * Laufen ohne `folge` gilt bis zur nächsten Aktion, auch der Sprungknopf: Wer noch einmal springen will, lässt ihn
 *   dazwischen los. Zahlen: bots/werte.ts.
 */
import { DURCHGAENGE, GLASMASS, flaecheUnter, istFrei, raumBei } from '../arena.js';
import { wirdGefuehrt } from '../bewegung.js';
import type { BotKontext, DurchgangZustand, GlasNr, Lauffigur, MenschSicht, Punkt, Punkt3, RegelteilFabrik, Sicht } from '../typen.js';
import { DURCHGANG, MENSCH } from '../werte.js';
import { geradeFrei, inSpanne, kennung, knotenBei, netz, pflichtVon, sucheWege, weit, wegNach, type Karte, type Knoten, type Wegstueck } from './gemeinsam.js';
import { BLICK, FLUCHT, MENSCHEN, VORHABEN, WEGE, type MenschStaerke, type Staerke } from './werte.js';

/** Was er gerade vorhat. `ort` ist die Stelle, an der er es tut; `knoten` der nächste im Wegenetz. */
type Vorhaben = { knoten: number; ort: Punkt3; seit: number } & (
  | { art: 'hinaus'; nr: number }
  | { art: 'befreien'; glas: GlasNr }
  /** In Deckung oder aus dem Raum. Danach wartet er dort, bis die Hand weg ist. */
  | { art: 'fort' }
);
interface Merker {
  gesehenUm: number;
  /** Was er über die Durchgänge weiß. Was fehlt, hat er noch nicht gesehen. */
  kennt: Map<number, DurchgangZustand>;
  /** Vorliebe je Ausgang, in Sekunden. */
  laune: number[];
  vorhaben: Vorhaben | null;
  weg: Wegstueck[];
  /** Dann sucht er spätestens neu. */
  neuUm: number;
  /** Seit wann er an einem Übergang (Sprung, Loch …) ist, null = er läuft. */
  uebergangSeit: number | null;
  /** Bei diesem Übergang war er schon in der Luft oder unterwegs. */
  hobAb: boolean;
  gesperrt: Map<string, number>;
  gefahr: { seit: number; reaktion: number } | null;
  flucht: { bis: number; ort: Punkt } | null;
  /** Bis dahin wartet er in der Deckung. */
  wartetBis: number;
  /** Seit wann er an dieser Stelle gegen etwas anläuft, siehe steckt(). */
  steckt: Punkt & { seit: number; zuletzt: number };
  springt: boolean;
  schleicht: boolean;
  tippUm: number;
  versatz: Punkt;
  /** Neben sich hat es geklopft: Bis dahin hilft kein Versteck. */
  aufgescheuchtBis: number;
}
type Bild = { s: Sicht; ich: MenschSicht; f: Lauffigur; m: Merker; k: BotKontext; sitz: number };

const AUSGAENGE = DURCHGAENGE.filter((d) => d.hinaus);

export const botMenschMit = (staerke: Staerke): RegelteilFabrik<BotKontext> => () => {
  const st: MenschStaerke = MENSCHEN[staerke];
  const merker = new Map<number, Merker>();
  const neu = (k: BotKontext): Merker => ({
    gesehenUm: k.zeit, kennt: new Map(), laune: DURCHGAENGE.map(() => k.zufall() * VORHABEN.laune), vorhaben: null, weg: [], neuUm: 0,
    uebergangSeit: null, hobAb: false, gesperrt: new Map(), gefahr: null, flucht: null, wartetBis: 0,
    steckt: { x: 0, z: 0, seit: 0, zuletzt: 0 }, springt: false, schleicht: true, tippUm: 0, versatz: { x: 0, z: 0 }, aufgescheuchtBis: 0,
  });
  const laufe = ({ k, sitz, m }: Bild, x: number, z: number, springen = false): void => {
    k.handeln(sitz, { art: 'laufen', x, z, springen });
    m.springt = springen;
  };
  const steh = (b: Bild): void => laufe(b, 0, 0);
  const verwerfe = (m: Merker): void => { m.vorhaben = null; m.weg = []; m.uebergangSeit = null; };

  // -------------------------------------------------------------- Was er sieht

  function lerne({ s, ich, m, k }: Bild): void {
    const raum = raumBei(ich.x, ich.z);
    for (const d of DURCHGAENGE) if (raumBei(d.a.x, d.a.z) === raum || (!d.hinaus && raumBei(d.b.x, d.b.z) === raum)) m.kennt.set(d.nr, s.durchgaenge[d.nr]!.zustand);
    for (const e of s.ereignisse) {
      // Das hören alle Menschen: Einer hat einen Ausgang aufbekommen.
      if (e.art === 'ausgangOffen') m.kennt.set(e.durchgang, 'offen');
      if (e.art === 'geklopft' && weit(e, ich) < FLUCHT.klopfen) m.aufgescheuchtBis = k.zeit + 2;
    }
  }
  /** Ist das Alien da und kann etwas tun? */
  const alienDa = ({ alien }: Sicht): boolean => { const p = pflichtVon(alien); return !p || p.stufe === 'ruf'; };
  const imSelbenRaum = ({ s, ich }: Bild): boolean => alienDa(s) && raumBei(s.alien.hand.x, s.alien.hand.z) === raumBei(ich.x, ich.z);

  // -------------------------------------------------------------- Fliehen

  /** Von der Hand weg, wohin am meisten Platz ist. */
  function ausweichen(b: Bild, vor: Punkt): Punkt {
    const { ich, k } = b, dreh = k.zufall() * 0.5;
    let beste: Punkt = ich, wert = -Infinity;
    for (let i = 0; i < 12; i++) {
      const w = (i * Math.PI) / 6 + dreh;
      for (const l of [2.6, 1.4]) {
        const p = { x: ich.x + Math.sin(w) * l, y: ich.y, z: ich.z + Math.cos(w) * l };
        if (!geradeFrei(netz(), ich, p) || !istFrei(p.x, p.y, p.z)) continue;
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
    if (f.benommen > 0 || f.hochzug || !f.amBoden) return false;
    const schatten = alien.anlauf ?? alien.klopft, gilt = schatten && !(alien.anlauf && ich.geheim?.verdeckt) && raumBei(schatten.x, schatten.z) === raumBei(ich.x, ich.z)
      && weit(schatten, ich) < (alien.anlauf ? FLUCHT.anlauf : FLUCHT.klopfen);
    if (!gilt) { m.gefahr = null; return false; }
    m.gefahr ??= { seit: k.zeit, reaktion: inSpanne(st.reaktion, k.zufall()) * (k.zufall() < st.uebersieht ? 2 : 1) };
    if (k.zeit - m.gefahr.seit < m.gefahr.reaktion) return false;
    verwerfe(m);
    m.flucht = { ort: ausweichen(b, schatten), bis: k.zeit + inSpanne(FLUCHT.dauer, k.zufall()) };
    m.gefahr = null;
    return true;
  }

  /** Das nächste Versteck oder die nächste Tür hinaus, je nachdem, was schneller geht. */
  function fort(b: Bild, karte: Karte): Vorhaben | null {
    const { ich, k, m } = b, raum = raumBei(ich.x, ich.z), n = netz(), versteckt = k.zeit >= m.aufgescheuchtBis;
    let beste: Knoten | null = null, wert = Infinity;
    for (const x of n.knoten) {
      const d = karte.dauer[x.nr]! - (x.verdeckt ? FLUCHT.liebsterTisch : 0);
      if (d >= wert || !((x.verdeckt && versteckt) || x.raum !== raum)) continue;
      wert = d; beste = x;
    }
    return beste && { art: 'fort', knoten: beste.nr, ort: beste, seit: k.zeit };
  }

  // -------------------------------------------------------------- Sich etwas vornehmen

  function karteFuer({ s, ich, m, k }: Bild): Karte {
    for (const [weg, bis] of m.gesperrt) if (bis < k.zeit) m.gesperrt.delete(weg);
    const zu = new Set(DURCHGAENGE.filter((d) => m.kennt.get(d.nr) === 'zu').map((d) => d.nr));
    return sucheWege(netz(), { start: knotenBei(netz(), ich), zu, gesperrt: new Set(m.gesperrt.keys()), hand: alienDa(s) ? s.alien.hand : null });
  }

  function befreien(b: Bild, karte: Karte): Vorhaben | null {
    const { s, ich, k } = b;
    if (alienDa(s) && raumBei(s.alien.hand.x, s.alien.hand.z) === 'start') return null;
    const frei = s.menschen.filter((x) => x.imGlas === null && !wirdGefuehrt(x));
    const offenUm = (s.zusatz.glas?.offenUm ?? []) as (number | null)[];
    let beste: Vorhaben | null = null, wert = Infinity;
    for (const g of s.glaeser) {
      const um = offenUm[g.nr] ?? null;
      if (um === null || um - s.zeit < VORHABEN.glasGleichAuf) continue;
      // Einer genügt. Es geht, wer am nächsten ist.
      if (frei.some((x) => x.id !== ich.id && weit(x, g) < weit(ich, g) - 0.5)) continue;
      const w = Math.atan2(ich.x - g.x, ich.z - g.z), r = GLASMASS.radius + MENSCH.radius + 0.25;
      const plaetze = Array.from({ length: 8 }, (_, i) => w + (i * Math.PI) / 4).map((v) => ({ x: g.x + Math.sin(v) * r, y: 0, z: g.z + Math.cos(v) * r })).filter((p) => istFrei(p.x, 0, p.z));
      for (const ort of plaetze) {
        const knoten = knotenBei(netz(), ort, 1);
        if (knoten < 0 || karte.dauer[knoten]! >= wert) continue;
        wert = karte.dauer[knoten]!;
        beste = { art: 'befreien', glas: g.nr, knoten, ort, seit: k.zeit };
      }
    }
    return beste;
  }

  /** Der Ausgang, durch den er am schnellsten draußen wäre, soweit er das weiß. */
  function hinaus({ s, m, k }: Bild, karte: Karte): Vorhaben | null {
    let beste: Vorhaben | null = null, wert = Infinity;
    for (const d of AUSGAENGE) {
      const weiss = m.kennt.get(d.nr), knoten = knotenBei(netz(), d.a, 1);
      if (weiss === 'zu' || knoten < 0) continue;
      const rest = weiss === undefined ? VORHABEN.ungewiss : weiss === 'offen' ? 0 : (1 - s.durchgaenge[d.nr]!.fortschritt) * DURCHGANG.aufdruecken[d.art] * 0.5;
      const w = karte.dauer[knoten]! + rest + m.laune[d.nr]! - (m.vorhaben?.art === 'hinaus' && m.vorhaben.nr === d.nr ? VORHABEN.treue : 0);
      if (w >= wert) continue;
      wert = w;
      beste = { art: 'hinaus', nr: d.nr, knoten, ort: d.a, seit: k.zeit };
    }
    return beste;
  }

  function vornehmen(b: Bild, karte: Karte): Vorhaben | null {
    const { s, ich, m, k } = b;
    if (imSelbenRaum(b)) {
      m.wartetBis = k.zeit + inSpanne(FLUCHT.nachwarten, k.zufall());
      const v = m.vorhaben, dran = v?.art === 'hinaus' && ich.zustand === 'drueckt' && s.durchgaenge[v.nr]!.fortschritt > VORHABEN.gleichOffen;
      if (dran) return v;
      return ich.geheim?.verdeckt && k.zeit >= m.aufgescheuchtBis ? { art: 'fort', knoten: knotenBei(netz(), ich), ort: { x: ich.x, y: ich.y, z: ich.z }, seit: k.zeit } : fort(b, karte);
    }
    if (k.zeit < m.wartetBis && m.vorhaben?.art === 'fort') return m.vorhaben;
    return befreien(b, karte) ?? hinaus(b, karte);
  }

  // -------------------------------------------------------------- Laufen

  /** Er will laufen und kommt nicht vom Fleck: meist eine Kante, da hilft ein Sprung. Nur wer läuft, fragt das. */
  function steckt({ m, f, k }: Bild): boolean {
    const { steckt: x } = m;
    if (k.zeit - x.zuletzt > 0.15 || weit(x, f) > 0.2) { x.x = f.x; x.z = f.z; x.seit = k.zeit; }
    x.zuletzt = k.zeit;
    return f.amBoden && k.zeit - x.seit > WEGE.steckt && !m.springt;
  }
  /** Schleichen, wenn die Hand nah genug ist, um Schritte zu hören, ihn aber nicht sieht. Sonst rennen. */
  function tempo(b: Bild): number {
    return b.m.schleicht && alienDa(b.s) && !imSelbenRaum(b) && weit(b.s.alien.hand, b.ich) < 10 ? (MENSCH.leise / MENSCH.tempo) * 0.96 : 1;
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
      while (bis + 1 < m.weg.length && bis < 12 && m.weg[bis + 1]!.kante.art === 'gehen' && geradeFrei(n, hier, n.knoten[m.weg[bis + 1]!.kante.nach]!)) bis++;
      const p = n.knoten[m.weg[bis]!.kante.nach]!, danach = m.weg[bis + 1], genau = !danach || danach.kante.art !== 'gehen';
      const dx = p.x + (genau ? 0 : m.versatz.x) - f.x, dz = p.z + (genau ? 0 : m.versatz.z) - f.z, l = Math.hypot(dx, dz);
      if (l < (genau ? 0.14 : 0.35)) { m.weg.splice(0, bis + 1); return m.weg.length > 0 ? laufeWeg(b) : false; }
      if (f.amBoden && Math.abs(f.y - p.y) > 0.5) { m.weg = []; m.neuUm = 0; return true; }
      // Kurz vor einer genauen Stelle langsamer, ein Takt ist 21 cm.
      const t = Math.min(tempo(b), genau ? Math.max(0.2, l / 0.22) : 1);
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

  /** Er ist da. false, wenn das Vorhaben erledigt oder hinfällig ist. */
  function tue(b: Bild, v: Vorhaben): boolean {
    const { s, ich, m, k, sitz } = b;
    if (v.art === 'fort') { steh(b); return imSelbenRaum(b) || k.zeit < m.wartetBis; }
    if (ich.zustand === 'drueckt' || ich.zustand === 'befreit') { steh(b); return true; }
    if (v.art === 'hinaus' && m.kennt.get(v.nr) === 'zu') return false;
    if (v.art === 'befreien' && s.glaeser[v.glas]!.insassen.length === 0) return false;
    // Der Knoten ist nah, aber nicht genau die Stelle. Erst hinstellen, dann drücken.
    const dx = v.ort.x - ich.x, dz = v.ort.z - ich.z, l = Math.hypot(dx, dz);
    if (l > 0.3 && k.zeit - v.seit < 20) { const t = Math.min(1, Math.max(0.25, l / 0.25)); laufe(b, (dx / l) * t, (dz / l) * t, steckt(b)); return true; }
    steh(b);
    return k.handeln(sitz, { art: 'tun' });
  }

  // -------------------------------------------------------------- Ein Takt

  function denke(b: Bild): void {
    const { m, ich, k, s, f } = b;
    lerne(b);
    if (wirdGefuehrt(ich)) {
      verwerfe(m); m.flucht = null; m.gefahr = null;
      // Im Glas bringt Zappeln nur etwas, wenn draußen jemand hilft.
      const lohnt = ich.zustand === 'zappelt' || (ich.imGlas !== null && s.glaeser[ich.imGlas]!.fortschritt > 0);
      if (lohnt && k.zeit >= m.tippUm) { m.tippUm = k.zeit + VORHABEN.tippen * (0.8 + k.zufall() * 0.6); k.handeln(b.sitz, { art: 'zappeln' }); }
      return;
    }
    if (f.gang && !m.weg.length) { steh(b); return; }
    if (flucht(b)) return;
    if (f.benommen > 0) return;
    const gebunden = m.uebergangSeit !== null || f.hochzug !== null || f.gang !== null || !f.amBoden, arbeitet = ich.zustand === 'drueckt' || ich.zustand === 'befreit';
    // Kommt die Hand in den Raum, entscheidet er sofort neu, sonst hin und wieder.
    const ertappt = imSelbenRaum(b) && m.vorhaben?.art !== 'fort';
    if (!gebunden && (k.zeit >= m.neuUm || ertappt) && (!arbeitet || imSelbenRaum(b))) {
      const karte = karteFuer(b), alt = m.vorhaben, neues = vornehmen(b, karte), gleich = alt && neues && alt.art === neues.art && alt.knoten === neues.knoten;
      if (!gleich) {
        m.versatz = { x: (k.zufall() * 2 - 1) * st.ungenau, z: (k.zufall() * 2 - 1) * st.ungenau };
        m.schleicht = k.zufall() < st.schleicht;
      }
      m.vorhaben = neues && gleich ? { ...neues, seit: alt.seit } : neues;
      m.weg = neues ? wegNach(karte, neues.knoten) : [];
      m.neuUm = k.zeit + WEGE.neu;
    }
    // Hier hört das Wegenetz auf, etwa auf dem Deckel eines Glases: hinunter, wo er geradeaus hinkommt.
    if (!gebunden && !arbeitet && knotenBei(netz(), ich) < 0) {
      const hin = hinunter(ich), l = hin ? weit(hin, ich) || 1 : 1;
      laufe(b, hin ? (hin.x - ich.x) / l : 0, hin ? (hin.z - ich.z) / l : 0, !hin);
      return;
    }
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
        if (ich && f) denke({ s, ich, f, m, k, sitz });
      }
    },
    handeln: () => false,
    sicht: () => null,
  };
};
export const botMensch = botMenschMit('mittel');

/** Die nächste Stelle des Wegenetzes, auf die er fällt, wenn er geradeaus losläuft, ohne unterwegs anzustoßen. */
function hinunter(ich: Punkt3): Knoten | null {
  let beste: Knoten | null = null, wert = Infinity;
  for (const n of netz().knoten) {
    const w = weit(n, ich);
    if (w >= wert || n.y > ich.y + 0.1 || Math.abs((flaecheUnter(n.x, n.z, ich.y + 0.1)?.y ?? Infinity) - n.y) > 0.1) continue;
    const schritte = Math.ceil(w / 0.25);
    let frei = true;
    for (let i = 1; i <= schritte && frei; i++) frei = istFrei(ich.x + ((n.x - ich.x) * i) / schritte, ich.y + 0.02, ich.z + ((n.z - ich.z) * i) / schritte);
    if (frei) { wert = w; beste = n; }
  }
  return beste;
}
