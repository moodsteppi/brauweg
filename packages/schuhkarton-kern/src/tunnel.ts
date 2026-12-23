/**
 * Weg 2: Tunnel mit Löffel oder Feder, unter Bett oder Teppich.
 *
 * Aufgabe: Graben, solange die Figur hält und ein Werkzeug hat; mehrere graben gemeinsam schneller. Nach
 * k.zahlen.grabzeit Sekunden ist er fertig, dann führt `benutzen` hinaus.
 *
 * Aktionen: { art: 'halten', an } und { art: 'benutzen' }, beide nur an einer Grabstelle; wird vor moebel.ts gefragt.
 * Schreibt: welt.wege.tunnel (id eigene Zählung, siehe typen.ts), verdecktVon in jedem Takt nach der Lage der
 *   Möbel, Mensch.zustand 'graebt'; hinaus mit aufDenTisch() aus welt.ts.
 * Meldet: gegraben (nur an Menschen), tunnelEntdeckt, draussen ({ weg: 'tunnel' }), teil 'zu'. Geräusche: graben.
 * Zahlen: TUNNEL, TUNNEL_WEG, k.zahlen.grabzeit. Entdeckt wird er offen liegend im scharfen Bereich oder durch
 *   pruefen.ts.
 * Nichts über einen unentdeckten Tunnel unter sicht().alle ablegen, nur unter nurMenschen.
 *
 * Wie es gemeint ist:
 *  - Gegraben wird nur nachts, und je Nacht höchstens TUNNEL_WEG.jeNacht der Grabzeit: Ein Tunnel braucht so
 *    immer zwei Nächte. Tagsüber zieht derselbe Knopf am Bett oder Teppich (moebel.ts).
 *  - Entdeckt heißt noch nicht zu. Ein offenes Loch muss das Alien mit der Hand zudrücken; bis dahin kann man
 *    hindurch oder etwas darüberziehen.
 *  - Heraus kommt man neben dem Haus, an der näheren Seite. Hinter dem Haus wäre die Kante so nah, dass die
 *    Tischflucht vorbei wäre, bevor jemand sie bemerkt.
 */
import { alienWach } from './bewegung.js';
import { HAUS, grundflaeche, klemme } from './haus.js';
import type { Aktion, Json, Kontext, Mensch, MenschId, Moebel, Punkt, RegelteilFabrik, Tunnel, Welt } from './typen.js';
import { haendeFrei, hinaus } from './turm.js';
import { menschAnSitz } from './welt.js';
import { TUNNEL, TUNNEL_WEG } from './werte.js';

const hatWerkzeug = (f: Mensch): boolean => f.material.includes('loeffel') || f.material.includes('feder');
const weit = (a: Punkt, b: Punkt): number => Math.hypot(a.x - b.x, a.z - b.z);

/** Bett oder Teppich, das niemand in der Hand hat. */
const deckel = (m: Moebel): boolean => (m.art === 'bett' || m.art === 'teppich') && !m.inDerHand && m.getragenVon === null;
/** Und so, wie es auf dem Boden liegt. */
const verdeckt = (m: Moebel): boolean => deckel(m) && m.y === 0;

/** Der Punkt darunter, der der Figur am nächsten ist. */
function stelleUnter(m: Moebel, f: Punkt): Punkt {
  const r = grundflaeche(m), rand = TUNNEL_WEG.einrueckung;
  return {
    x: klemme(f.x, r.x - r.b / 2 + rand, r.x + r.b / 2 - rand),
    z: klemme(f.z, r.z - r.t / 2 + rand, r.z + r.t / 2 - rand),
  };
}

/**
 * Was den Tunnel gerade verdeckt. Beim Prüfen wackelt das Möbel in der Luft und verdeckt trotzdem weiter: Sonst stünde
 * das Loch schon im ersten Takt in der Sicht des Alien, vor dem Ergebnis und ohne dass die Prüfung noch etwas fände.
 */
const darueber = (welt: Welt, t: Punkt): number | null => welt.moebel.find((m) => {
  const r = grundflaeche(m);
  return (verdeckt(m) || (deckel(m) && welt.alien.prueft?.moebel === m.id)) && Math.abs(t.x - r.x) <= r.b / 2 && Math.abs(t.z - r.z) <= r.t / 2;
})?.id ?? null;

/** Der nächste Tunnel in Reichweite, auch ein geschlossener: Gleich daneben fängt man keinen neuen an. */
const tunnelBei = (welt: Welt, f: Mensch): Tunnel | undefined => welt.wege.tunnel
  .filter((t) => weit(t, f) <= TUNNEL.reichweite)
  .sort((a, b) => Number(a.zu) - Number(b.zu) || weit(a, f) - weit(b, f) || a.id - b.id)[0];

/** Wo eine Figur einen neuen Tunnel anfangen könnte. */
function neueStelle(welt: Welt, f: Mensch, ziel?: number): Punkt | null {
  return welt.moebel
    .filter((m) => verdeckt(m) && m.gezogenVon.length === 0 && (ziel === undefined || ziel === m.id))
    .map((m) => stelleUnter(m, f))
    .filter((p) => weit(p, f) <= TUNNEL.reichweite && !welt.wege.tunnel.some((t) => weit(t, p) < TUNNEL.reichweite))
    .sort((a, b) => weit(a, f) - weit(b, f))[0] ?? null;
}

export const tunnel: RegelteilFabrik = () => {
  const grabende = new Map<MenschId, number>();
  /** Stand je Tunnel bei Einbruch dieser Nacht; daran hängt, wie viel heute noch geht. */
  const abends = new Map<number, number>();
  /** Grabzeit seit dem letzten Geräusch. Bleibt über Pausen stehen, sonst grübe man in kurzen Tippern lautlos. */
  const seitLaerm = new Map<number, number>();
  const gedrueckt = new Map<number, number>();

  const heuteNoch = (k: Kontext, t: Tunnel): number =>
    Math.max(0, (abends.get(t.id) ?? 0) + TUNNEL_WEG.jeNacht * k.zahlen.grabzeit - t.gegraben);
  const graebtHier = (k: Kontext, t: Tunnel): boolean =>
    k.welt.uhr.phase === 'nacht' && !t.zu && !t.fertig && heuteNoch(k, t) > 1e-9;

  function moeglich(k: Kontext, f: Mensch): 'hinaus' | 'graben' | 'genug' | null {
    if (!haendeFrei(f)) return null;
    const t = tunnelBei(k.welt, f);
    if (t?.zu) return null;
    if (t?.fertig) return 'hinaus';
    if (!hatWerkzeug(f) || k.welt.uhr.phase !== 'nacht') return null;
    if (t) return graebtHier(k, t) ? 'graben' : 'genug';
    return neueStelle(k.welt, f) ? 'graben' : null;
  }

  function graben(k: Kontext, t: Tunnel, wer: Mensch[], dt: number): void {
    const helfer = wer.length - 1;
    t.gegraben = Math.min(k.zahlen.grabzeit, t.gegraben + Math.min(heuteNoch(k, t), dt * (1 + TUNNEL_WEG.helferTempo * helfer)));
    const seit = (seitLaerm.get(t.id) ?? 0) + dt;
    seitLaerm.set(t.id, seit >= TUNNEL_WEG.laermTakt ? seit - TUNNEL_WEG.laermTakt : seit);
    if (seit >= TUNNEL_WEG.laermTakt) k.geraeusch('graben', t.x, t.z, TUNNEL.lautstaerke * (1 + TUNNEL_WEG.helferLaerm * helfer), wer[0]!.id);
    if (t.gegraben >= k.zahlen.grabzeit - 1e-6) t.fertig = true;
    if (t.fertig || !graebtHier(k, t)) k.melde({ art: 'gegraben', tunnel: t.id, fertig: t.fertig });
  }

  /** Offen und im scharfen Bereich: Das Alien sieht das Loch. Mit der Hand darauf drückt es das Brett wieder fest. */
  function entdecken(k: Kontext, t: Tunnel, dt: number): void {
    const { welt } = k, a = welt.alien;
    const offen = t.verdecktVon === null && !t.zu;
    if (offen && !t.entdeckt && alienWach(welt) && weit(t, a.blick) <= a.scharfRadius) {
      t.entdeckt = true;
      k.melde({ art: 'tunnelEntdeckt', tunnel: t.id, x: t.x, z: t.z });
    }
    const drueckt = offen && t.entdeckt && a.greift && a.haelt === null && a.hand.y <= TUNNEL_WEG.handHoehe && weit(t, a.hand) <= TUNNEL_WEG.handAbstand;
    const dauer = drueckt ? (gedrueckt.get(t.id) ?? 0) + dt : 0;
    gedrueckt.set(t.id, dauer);
    if (dauer < TUNNEL_WEG.zudruecken) return;
    t.zu = true;
    k.melde({ art: 'teil', teil: 'tunnel', name: 'zu', offen: true, x: t.x, z: t.z });
  }

  return {
    name: 'tunnel',
    start() {},
    schritt(k, dt) {
      const { welt } = k, { uhr } = welt;
      if (uhr.frisch && uhr.phase === 'nacht') for (const t of welt.wege.tunnel) abends.set(t.id, t.gegraben);
      for (const f of welt.menschen) {
        const id = grabende.get(f.id);
        if (id === undefined) continue;
        const t = welt.wege.tunnel.find((o) => o.id === id);
        if (f.zustand === 'graebt' && f.haelt && t && graebtHier(k, t)) continue;
        grabende.delete(f.id);
        // Hat das Alien sie gepackt, gehört der Zustand schon hochheben.ts.
        if (f.zustand === 'graebt') f.zustand = 'steht';
      }
      for (const t of welt.wege.tunnel) {
        const wer = welt.menschen.filter((f) => grabende.get(f.id) === t.id);
        if (wer.length) graben(k, t, wer, dt);
        t.verdecktVon = darueber(welt, t);
        entdecken(k, t, dt);
      }
    },
    handeln(k, sitz, aktion: Aktion) {
      const { welt } = k, f = menschAnSitz(welt, sitz);
      if (!f || (aktion.art !== 'benutzen' && aktion.art !== 'halten')) return false;
      if (aktion.art === 'halten' && !aktion.an) {
        if (!grabende.delete(f.id)) return false;
        if (f.zustand === 'graebt') f.zustand = 'steht';
        return true;
      }
      const tut = moeglich(k, f);
      if (aktion.art === 'benutzen') {
        const t = tunnelBei(welt, f);
        // Wer ausdrücklich ein anderes Möbel meint, will nicht versehentlich verschwinden.
        if (tut !== 'hinaus' || !t || (aktion.ziel !== undefined && aktion.ziel !== t.verdecktVon)) return false;
        const breite = welt.zimmer * HAUS.zimmerBreite;
        hinaus(k, f, { art: 'tunnel', tunnel: t.id }, { x: t.x <= breite / 2 ? -TUNNEL_WEG.hinaus : breite + TUNNEL_WEG.hinaus, z: t.z });
        return true;
      }
      if (tut !== 'graben') return false;
      let t = tunnelBei(welt, f);
      if (t && aktion.ziel !== undefined && aktion.ziel !== t.verdecktVon) return false;
      if (!t) {
        const ort = neueStelle(welt, f, aktion.ziel);
        if (!ort) return false;
        t = { id: welt.wege.tunnel.length, ...ort, gegraben: 0, fertig: false, verdecktVon: darueber(welt, ort), entdeckt: false, zu: false };
        welt.wege.tunnel.push(t);
      }
      grabende.set(f.id, t.id);
      f.zustand = 'graebt';
      f.zustandBis = 0;
      f.winkel = Math.atan2(t.x - f.x, t.z - f.z);
      return true;
    },
    sicht(k) {
      const kann: Record<string, Json> = {};
      for (const f of k.welt.menschen) {
        const tut = moeglich(k, f);
        if (tut) kann[f.id] = tut;
      }
      const nacht = k.welt.uhr.phase === 'nacht';
      return { nurMenschen: { kann, heuteNoch: k.welt.wege.tunnel.map((t) => (nacht && !t.zu && !t.fertig ? Math.round(heuteNoch(k, t) * 10) / 10 : 0)) } };
    },
  };
};
