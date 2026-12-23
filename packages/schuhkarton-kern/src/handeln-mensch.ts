/**
 * Der eine Knopf der Menschen: Er tut, was zum Gegenstand passt. Tippen benutzt, halten zieht.
 *
 * Aufgabe: Aus Blick, Nähe und Lage bestimmen, was der Knopf meint, es anzeigen und es tun: verstecken und wieder
 * heraus, Feder, Löffel und Seil gewinnen, Suppe essen, ausruhen, tragen, ziehen, stapeln, zudecken, schalten.
 * Dazu die Zeichen an das Team.
 *
 * Aktionen: { art: 'benutzen', ziel? }, { art: 'halten', an, ziel? }, { art: 'zeichen', zeichen }. Losgelassen wird
 *   das Ziehen in moebel.ts; { art: 'zappeln' } zählt hochheben.ts, hier steht nur, wie weit es ist.
 * Schreibt: Mensch.versteckIn, zustand/zustandBis ('versteckt', 'benutzt', 'ruht'), material, kraftBis, zeichen;
 *   Moebel.material. Alles, was Möbel bewegt, sind Handgriffe aus moebel.ts.
 * Meldet: versteckt, material (beide gehen nur an Menschen). Zahlen: MENSCH, MOEBEL, KNOPF, TUN.
 * Anzeige: sicht().nurMenschen.knopf[Figur] = { tippen, halten, stand, zielTippen, zielHalten, hilfe }. tippen und
 *   halten nennen die Tat oder null, stand den Fortschritt (0 bis 1), hilfe, ob beim Ziehen noch jemand fehlt.
 * Nicht hier: Laufen (runde.ts), Graben, Klettern, Kiste (tunnel.ts, turm.ts, paket.ts). Die werden vorher gefragt;
 *   angezeigt werden sie trotzdem hier, denn es gibt nur einen Knopf (fremdeWege).
 *
 * Wie es gemeint ist:
 *  - Anzeige und Handlung fragen dieselbe Funktion (knopfFuer). Was auf dem Knopf steht, geschieht auch.
 *  - Angeschautes geht vor Nahem. Das bisherige Ziel bekommt einen kleinen Vorsprung, sonst spränge die
 *    Beschriftung zwischen zwei gleich guten Zielen hin und her.
 *  - Ein besetztes Versteck sieht im Zustand des Möbels aus wie ein leeres; alles andere verriete es dem Alien.
 */
import { darfLaufen } from './bewegung.js';
import { HAUS, grundflaeche, klemme } from './haus.js';
import {
  abstand, deckeZu, fehltHilfe, flach, freierFleck, kannTragen, kannZiehen, kannZudecken, laeuft, legeAb, liegtUeber, nimm,
  obenauf, packAn, randpunkt, rolleLos, schalte, stapelt, stehtFrei, wandDazwischen,
} from './moebel.js';
import type { Json, Kontext, Material, Mensch, MenschId, Moebel, Punkt, RegelteilFabrik, Tunnel, Welt } from './typen.js';
import { entferneMoebel, loslassen, menschAnSitz, moebelVon } from './welt.js';
import { DT, KNOPF, MENSCH, MOEBEL, TUN, TUNNEL, TURM } from './werte.js';

/** Was auf dem Knopf stehen kann. Der Client kennt dieselben Wörter. */
export type Tat =
  | 'verstecken' | 'herauskommen' | 'ziehen' | 'tragen' | 'ablegen' | 'benutzen' | 'seil' | 'feder' | 'essen' | 'ausruhen'
  | 'zudecken' | 'anschalten' | 'ausschalten' | 'graben' | 'klettern' | 'stapeln' | 'einsteigen' | 'aussteigen' | 'zappeln';

/** `fremd`: Das tut ein anderer Regelteil, der vor diesem gefragt wird. */
interface Wahl { tat: Tat; ziel: number | null; fremd?: true }
interface Knopf { tippen: Wahl | null; halten: Wahl | null; stand: number | null }
/** Das Ziel vom vorigen Takt, je Druckart. */
interface Treue { tippen: number | null; halten: number | null }
/** Etwas, das eine Weile dauert. `halten`: nur, solange der Knopf gedrückt bleibt. */
interface Laufend { tat: 'essen' | 'ausruhen' | 'feder' | 'seil'; ziel: number; von: Punkt; seit: number; halten: boolean }

const NICHTS: Knopf = { tippen: null, halten: null, stand: null };
const weit = (a: Punkt, b: Punkt): number => Math.hypot(a.x - b.x, a.z - b.z);

// ---------------------------------------------------------------- Das Ziel aussuchen

/** Wie weit etwas neben der Blickrichtung liegt (Bogenmaß). Worauf man steht, zählt mit seiner Mitte. */
function nebenBlick(f: Mensch, m: Moebel): number {
  const r = grundflaeche(m), p = abstand(f, r) > 0 ? randpunkt(f, r) : r;
  if (weit(f, p) === 0) return 0;
  const w = Math.atan2(p.x - f.x, p.z - f.z) - f.winkel;
  return Math.abs(Math.atan2(Math.sin(w), Math.cos(w)));
}

/** Das beste Möbel in Reichweite, für das `tat` etwas weiß: erst Angeschautes, dann Nahes; Teppiche nach allem anderen. */
function bestes(welt: Welt, f: Mensch, bisher: number | null, tat: (m: Moebel) => Tat | null): Wahl | null {
  let beste: { wahl: Wahl; rang: number; weg: number } | null = null;
  for (const m of welt.moebel) {
    if (m.id === f.traegt || !stehtFrei(welt, m)) continue;
    const treu = m.id === bisher, r = grundflaeche(m), weg = abstand(f, r) - (treu ? KNOPF.treueWeg : 0);
    if (weg > MENSCH.reichweite || wandDazwischen(welt, f, randpunkt(f, r))) continue;
    const was = tat(m);
    if (!was) continue;
    const rang = (nebenBlick(f, m) <= KNOPF.blick + (treu ? KNOPF.treueBlick : 0) ? 0 : 2) + (flach(m) ? 1 : 0);
    if (!beste || rang < beste.rang || (rang === beste.rang && weg < beste.weg)) beste = { wahl: { tat: was, ziel: m.id }, rang, weg };
  }
  return beste?.wahl ?? null;
}

// ---------------------------------------------------------------- Was mit welchem Möbel geht

const istVersteck = (m: Moebel): boolean => MOEBEL[m.art].versteck || m.verdecktVon !== null;
const hatPlatzDrin = (welt: Welt, m: Moebel): boolean => m.art !== 'kiste' && istVersteck(m) && m.auf === null
  && m.gezogenVon.length === 0 && welt.menschen.filter((f) => f.versteckIn === m.id).length < KNOPF.jeVersteck;
/** Oben und unbelegt. Eine Decke über einem Möbel holt nur, wer darunter steckt; außen gehört der Knopf dem Möbel. */
const zuNehmen = (welt: Welt, m: Moebel): boolean => MOEBEL[m.art].gewicht === 'klein' && !obenauf(welt, m) && !liegtUeber(welt, m);

function getippt(welt: Welt, m: Moebel): Tat | null {
  if (hatPlatzDrin(welt, m)) return 'verstecken';
  if (istVersteck(m)) return null;
  if (m.art === 'sofa') return m.gezogenVon.length || obenauf(welt, m) ? null : m.material.includes('feder') ? 'feder' : 'ausruhen';
  if (m.art === 'suppe' && m.material.includes('loeffel')) return 'essen';
  if (m.art === 'fernseher' || m.art === 'wecker') return laeuft(m) ? 'ausschalten' : 'anschalten';
  return zuNehmen(welt, m) ? 'tragen' : null;
}
function gehalten(welt: Welt, m: Moebel): Tat | null {
  if (kannZiehen(welt, m)) return 'ziehen';
  if (!zuNehmen(welt, m)) return null;
  return m.art === 'decke' ? 'seil' : m.art === 'suppe' || m.art === 'wecker' ? 'tragen' : null;
}

/** Steht es an einer Wand, über die ein Turm führen kann? Woanders gestapelt käme man nirgendwohin. */
function anTurmwand(welt: Welt, m: Moebel): boolean {
  const r = grundflaeche(m);
  return Math.min(r.x - r.b / 2, welt.zimmer * HAUS.zimmerBreite - r.x - r.b / 2, HAUS.tiefe - r.z - r.t / 2) <= TURM.wandAbstand;
}

function mitGetragenem(welt: Welt, f: Mensch, m: Moebel, treue: Treue): Knopf {
  const ablegen: Wahl = { tat: 'ablegen', ziel: m.id };
  if (m.art === 'decke') {
    const ueber = bestes(welt, f, treue.tippen, (n) => (kannZudecken(welt, n) ? 'zudecken' : null));
    return { tippen: ueber ?? ablegen, halten: { tat: 'seil', ziel: m.id }, stand: null };
  }
  if (m.art === 'suppe' && m.material.includes('loeffel')) return { tippen: ablegen, halten: { tat: 'essen', ziel: m.id }, stand: null };
  if (m.art === 'ball') return { tippen: { tat: 'benutzen', ziel: m.id }, halten: ablegen, stand: null };
  const { stufen } = welt.wege.turm;
  const auf = !MOEBEL[m.art].stufe ? null : bestes(welt, f, treue.tippen, (n) =>
    (kannTragen(welt, n) && (stufen.length ? stufen[0] === n.id : anTurmwand(welt, n)) ? 'stapeln' : null));
  return { tippen: auf ?? ablegen, halten: auf ? ablegen : null, stand: null };
}

// ---------------------------------------------------------------- Turm, Tunnel und Kiste

/** Der nächste Tunnel in Reichweite; ein offener vor einem geschlossenen. */
const tunnelBei = (welt: Welt, f: Mensch): Tunnel | undefined => welt.wege.tunnel
  .filter((t) => weit(t, f) <= TUNNEL.reichweite)
  .sort((a, b) => Number(a.zu) - Number(b.zu) || weit(a, f) - weit(b, f) || a.id - b.id)[0];

function grabstelle(welt: Welt, f: Mensch): boolean {
  if (!f.material.includes('loeffel') && !f.material.includes('feder')) return false;
  return welt.moebel.some((m) => {
    if ((m.art !== 'bett' && m.art !== 'teppich') || m.y !== 0 || m.gezogenVon.length || !stehtFrei(welt, m)) return false;
    const r = grundflaeche(m), rand = 2 * KNOPF.grabRand;
    return abstand(f, { ...r, b: r.b - rand, t: r.t - rand }) <= TUNNEL.reichweite;
  });
}

/** Was turm.ts, tunnel.ts und paket.ts aus dem Knopf machen, bevor er hier ankommt. `undefined`: nichts, null: verbraucht. */
function fremdeWege(welt: Welt, f: Mensch, grabenGesperrt: boolean): { tippen?: Wahl | null; halten?: Wahl } {
  const { turm, paket } = welt.wege, weg: { tippen?: Wahl | null; halten?: Wahl } = {};
  const unten = moebelVon(welt, turm.stufen[0] ?? null);
  if (unten && abstand(f, grundflaeche(unten)) <= MENSCH.reichweite) {
    if (turm.fertig) { if (!welt.menschen.some((g) => g.zustand === 'klettert')) weg.halten = { tat: 'klettern', ziel: unten.id, fremd: true }; }
    else if (turm.stufen.length === TURM.stufen && !turm.seil && f.material.includes('seil')) weg.tippen = { tat: 'seil', ziel: unten.id, fremd: true };
  }
  const t = tunnelBei(welt, f);
  if (t?.fertig && !t.zu) weg.tippen ??= { tat: 'einsteigen', ziel: t.verdecktVon, fremd: true };
  else if (!t?.zu && welt.uhr.phase === 'nacht' && !grabenGesperrt && grabstelle(welt, f)) weg.halten ??= { tat: 'graben', ziel: t?.verdecktVon ?? null, fremd: true };
  const kiste = moebelVon(welt, paket.kiste);
  if (weg.tippen === undefined && kiste && abstand(f, grundflaeche(kiste)) <= MENSCH.reichweite) {
    const ruhig = stehtFrei(welt, kiste) && kiste.gezogenVon.length === 0 && kiste.auf === null && !obenauf(welt, kiste);
    if (paket.insasse !== null) weg.tippen = null;
    else if (ruhig) weg.tippen = { tat: 'einsteigen', ziel: kiste.id, fremd: true };
  }
  return weg;
}

// ---------------------------------------------------------------- Regelteil

export const handelnMensch: RegelteilFabrik = () => {
  const treue = new Map<MenschId, Treue>();
  const laufend = new Map<MenschId, Laufend>();
  /** Wo jemand in sein Versteck stieg; dort kommt er wieder heraus. */
  const eingang = new Map<MenschId, Punkt>();
  /** Hier hat tunnel.ts in dieser Nacht abgelehnt (genug gegraben); dann zieht der Knopf wieder. */
  const grabenGesperrt = new Set<MenschId>();

  /** Was der Knopf gerade täte. Verändert nichts. `ziel`: Der Spieler meint ausdrücklich dieses Möbel. */
  function knopfFuer({ welt, zahlen }: Kontext, f: Mensch, ziel?: number): Knopf {
    if (f.zustand === 'gehoben' || f.zustand === 'zappelt') return { ...NICHTS, tippen: { tat: 'zappeln', ziel: null, fremd: true }, stand: f.zappeln };
    if (f.ort !== 'haus') return NICHTS;
    const l = laufend.get(f.id);
    if (l) {
      const wahl: Wahl = { tat: l.tat, ziel: l.ziel, fremd: true };
      return { tippen: l.halten ? null : wahl, halten: l.halten ? wahl : null, stand: klemme((welt.zeit - l.seit) / TUN[l.tat], 0, 1) };
    }
    if (f.zustand === 'klettert') return { ...NICHTS, halten: { tat: 'klettern', ziel: null, fremd: true }, stand: klemme(f.y / HAUS.wandHoehe, 0, 1) };
    if (f.zustand === 'graebt') {
      const t = tunnelBei(welt, f);
      return { ...NICHTS, halten: { tat: 'graben', ziel: t?.verdecktVon ?? null, fremd: true }, stand: t ? klemme(t.gegraben / zahlen.grabzeit, 0, 1) : null };
    }
    if (f.versteckIn !== null) {
      const decke = moebelVon(welt, moebelVon(welt, f.versteckIn)?.verdecktVon ?? null);
      return {
        tippen: { tat: welt.wege.paket.insasse === f.id ? 'aussteigen' : 'herauskommen', ziel: f.versteckIn },
        halten: decke ? { tat: 'tragen', ziel: decke.id } : null, stand: null,
      };
    }
    if (!darfLaufen(f)) return NICHTS;
    if (f.zieht !== null) return { ...NICHTS, halten: { tat: 'ziehen', ziel: f.zieht, fremd: true } };
    const bisher = treue.get(f.id) ?? { tippen: null, halten: null };
    const traegt = moebelVon(welt, f.traegt);
    if (traegt) return mitGetragenem(welt, f, traegt, bisher);
    const nur = (tat: (w: Welt, m: Moebel) => Tat | null) => (m: Moebel): Tat | null => (ziel === undefined || ziel === m.id ? tat(welt, m) : null);
    const fremd = fremdeWege(welt, f, grabenGesperrt.has(f.id));
    return {
      tippen: fremd.tippen === undefined ? bestes(welt, f, bisher.tippen, nur(getippt)) : fremd.tippen,
      halten: fremd.halten ?? bestes(welt, f, bisher.halten, nur(gehalten)),
      stand: null,
    };
  }

  const aufhoeren = (f: Mensch): void => {
    if (!laufend.delete(f.id) || (f.zustand !== 'benutzt' && f.zustand !== 'ruht')) return;
    f.zustand = f.traegt === null ? 'steht' : 'traegt';
    f.zustandBis = 0;
  };

  function anfangen(welt: Welt, f: Mensch, tat: Laufend['tat'], ziel: number, halten: boolean): void {
    laufend.set(f.id, { tat, ziel, von: { x: f.x, z: f.z }, seit: welt.zeit, halten });
    f.zustand = tat === 'ausruhen' ? 'ruht' : 'benutzt';
    // Einen Takt länger, sonst räumte menschBewegen den Zustand ab, bevor hier das Ende bemerkt wird.
    f.zustandBis = welt.zeit + TUN[tat] + DT;
  }

  function gewinnen(k: Kontext, f: Mensch, m: Moebel, material: Material): void {
    const stelle = m.material.indexOf(material);
    if (stelle < 0) return;
    m.material.splice(stelle, 1);
    f.material.push(material);
    k.melde({ art: 'material', mensch: f.id, material });
  }

  function weitermachen(k: Kontext, f: Mensch, l: Laufend): void {
    const { welt } = k, m = moebelVon(welt, l.ziel);
    const nochDa = m !== undefined && (f.traegt === m.id || (stehtFrei(welt, m) && m.gezogenVon.length === 0 && abstand(f, grundflaeche(m)) <= MENSCH.reichweite + KNOPF.abbruch));
    // Zwei am selben Topf: Wer zuerst fertig ist, hat den Löffel, der andere hört auf.
    const nochDrin = m !== undefined && (l.tat === 'ausruhen' || m.material.includes(l.tat === 'essen' ? 'loeffel' : l.tat));
    const dabei = (f.zustand === 'benutzt' || f.zustand === 'ruht') && weit(f, l.von) <= KNOPF.abbruch && (!l.halten || f.haelt);
    if (!nochDa || !nochDrin || !dabei) return aufhoeren(f);
    if (welt.zeit < l.seit + TUN[l.tat] - 1e-9) return;
    if (l.tat === 'essen') gewinnen(k, f, m, 'loeffel');
    else if (l.tat !== 'ausruhen') gewinnen(k, f, m, l.tat);
    if (l.tat === 'essen' || l.tat === 'ausruhen') f.kraftBis = welt.zeit + MENSCH.kraftDauer;
    if (l.tat === 'seil') entferneMoebel(welt, m.id);
    aufhoeren(f);
  }

  /** false: Rundherum ist alles zugestellt, die Figur bleibt vorerst drin. */
  function hervor(welt: Welt, f: Mensch): boolean {
    const m = moebelVon(welt, f.versteckIn), stieg = eingang.get(f.id);
    const platz = freierFleck(welt, stieg && m && abstand(stieg, grundflaeche(m)) <= MENSCH.reichweite ? stieg : f);
    if (!platz) return false;
    Object.assign(f, platz, { versteckIn: null, zustand: 'steht', zustandBis: 0 });
    eingang.delete(f.id);
    return true;
  }

  function tun(k: Kontext, f: Mensch, { tat, ziel }: Wahl, halten: boolean): boolean {
    const { welt } = k, m = moebelVon(welt, ziel);
    if (!m) return false;
    switch (tat) {
      case 'herauskommen': case 'aussteigen': return hervor(welt, f);
      case 'verstecken':
        loslassen(welt, f);
        eingang.set(f.id, { x: f.x, z: f.z });
        Object.assign(f, { versteckIn: m.id, zustand: 'versteckt', zustandBis: 0, x: m.x, z: m.z, tempo: 0 });
        k.melde({ art: 'versteckt', mensch: f.id, moebel: m.id });
        return true;
      case 'tragen':
        if (f.versteckIn !== null && !hervor(welt, f)) return false;
        nimm(welt, f, m);
        return true;
      case 'ziehen': packAn(f, m); return true;
      case 'ablegen': return legeAb(welt, f);
      case 'benutzen': return rolleLos(welt, f);
      case 'stapeln': stapelt(welt, f, m); return true;
      case 'zudecken': deckeZu(welt, f, m); return true;
      case 'anschalten': case 'ausschalten': schalte(welt, m); return true;
      case 'essen': case 'ausruhen': case 'feder': case 'seil': anfangen(welt, f, tat, m.id, halten); return true;
      default: return false;
    }
  }

  return {
    name: 'handeln-mensch',
    start() {},
    schritt(k) {
      const { welt } = k;
      if (welt.uhr.frisch) grabenGesperrt.clear();
      for (const f of welt.menschen) {
        if (f.zeichen && f.zeichen.bis <= welt.zeit) f.zeichen = null;
        const l = laufend.get(f.id);
        if (l) weitermachen(k, f, l);
        if (f.zustand === 'versteckt' && f.ort === 'haus') {
          const m = moebelVon(welt, f.versteckIn);
          // Versteck weg, Decke fort. Ohne versteckIn, aber mit Ende: benommen, darum kümmert sich turm.ts.
          if (m ? !istVersteck(m) : f.versteckIn !== null || f.zustandBis === 0) hervor(welt, f);
        }
        const { tippen, halten } = knopfFuer(k, f);
        treue.set(f.id, { tippen: tippen?.ziel ?? null, halten: halten?.ziel ?? null });
      }
    },
    handeln(k, sitz, aktion) {
      const { welt } = k, f = menschAnSitz(welt, sitz);
      if (!f) return false;
      if (aktion.art === 'zeichen') {
        f.zeichen = { art: aktion.zeichen, bis: welt.zeit + MENSCH.zeichenDauer };
        return true;
      }
      if (aktion.art !== 'benutzen' && aktion.art !== 'halten') return false;
      if (aktion.art === 'halten' && !aktion.an) {
        if (!laufend.get(f.id)?.halten) return false;
        aufhoeren(f);
        return true;
      }
      const halten = aktion.art === 'halten', knopf = knopfFuer(k, f, aktion.ziel), wahl = halten ? knopf.halten : knopf.tippen;
      if (!wahl) return false;
      if (wahl.fremd) {
        // tunnel.ts wurde zuerst gefragt und wollte nicht: Für diese Nacht ist hier genug gegraben.
        if (wahl.tat === 'graben' && f.zustand !== 'graebt') grabenGesperrt.add(f.id);
        return false;
      }
      return tun(k, f, wahl, halten);
    },
    sicht(k) {
      const knopf: Record<string, Json> = {};
      for (const f of k.welt.menschen) {
        const { tippen, halten, stand } = knopfFuer(k, f), gezogen = moebelVon(k.welt, f.zieht);
        knopf[f.id] = {
          tippen: tippen?.tat ?? null, halten: halten?.tat ?? null, stand: stand === null ? null : Math.round(stand * 100) / 100,
          zielTippen: tippen?.ziel ?? null, zielHalten: halten?.ziel ?? null, hilfe: gezogen !== undefined && fehltHilfe(k.welt, gezogen),
        };
      }
      return { nurMenschen: { knopf } };
    },
  };
};
