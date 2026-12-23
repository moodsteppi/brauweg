/**
 * Draußen auf dem Schreibtisch: rennen, sich decken, gefangen werden.
 *
 * Aufgabe: Wer auf dem Tisch ist (Mensch.ort 'tisch', in JEDER Phase möglich) und die Kante erreicht, ist
 * entkommen. Das Alien fängt mit dem Becher; Gefangene sitzen wieder im Haus, und ihr Weg ist zu.
 *
 * Aktion: { art: 'becher', x, z, unten } vom Alien, nur wach.
 * Schreibt: alien.becher, alien.haelt (nur Art 'becher'), Mensch.ort über entkommen() und insHaus() (welt.ts),
 *   zustand 'gefangen', welt.wege (Turm zurücksetzen, Tunnel.zu) für den benutzten Weg.
 * Hilfen: TISCH und DECKUNG in haus.ts; laufen() hält die Figur um ihren Halbmesser innerhalb der Kante,
 *   die Prüfung muss also bei TISCH.x0 + MENSCH.radius anschlagen.
 * Meldet: gefangen, entkommen, teil 'daneben'/'abgeprallt'. Geräusche: schritte.
 * Zahlen: TISCHFLUCHT, ALIEN.becherRadius, ALIEN.becherPause, ZEITEN.tischflucht.
 * Nicht hier: wann die Phase 'tischflucht' beginnt und endet (phasen.ts).
 *
 * Wie es gemeint ist:
 *  - Der Becher schwebt seinem Ziel nach. `unten` legt das Ziel fest; dort angekommen fällt er mit Anlauf, und
 *    sein Schatten ist für alle zu sehen. Wer dann die Richtung wechselt, entkommt ihm.
 *  - Tasse, Bücher und Lampe (alles, was höher ist als ein Mensch, auch das Haus) lassen den Becher abprallen.
 *    Dicht daran ist man sicher, aber nach ZEITEN.tischflucht Sekunden im Freien ist die Flucht vorbei.
 *  - Lärm aus dem Haus lässt das Alien zusammenzucken; der Becher steht dann kurz still. Neben allem, was
 *    ohnehin Lärm macht, stampft auch, wer ein Zeichen gibt, während der Becher unterwegs ist.
 *  - Der Becher lässt sich immer nehmen, auch wenn niemand draußen ist. Ginge er nur dann, verriete er es.
 */
import { alienWach, darfLaufen } from './bewegung.js';
import { TISCH, beruehrt, umfeldFuer } from './haus.js';
import type { Aktion, Kontext, Mensch, MenschId, Punkt, RegelteilFabrik } from './typen.js';
import { turmFaellt } from './turm.js';
import { entkommen, insHaus, menschAnSitz } from './welt.js';
import { ALIEN, MENSCH, TISCHFLUCHT, ZEITEN } from './werte.js';

/** Gefangen: Der Weg, über den die Figur kam, ist zu. Die Kiste ist mit dem Abholen ohnehin fort. */
function wegSchliessen(k: Kontext, f: Mensch): void {
  const { weg } = f;
  f.weg = null;
  if (weg?.art === 'turm') turmFaellt(k);
  const t = weg?.art === 'tunnel' ? k.welt.wege.tunnel.find((o) => o.id === weg.tunnel) : undefined;
  if (t) { t.entdeckt = true; t.zu = true; }
}

const anDerKante = (p: Punkt): boolean => {
  const r = MENSCH.radius + 1e-6;
  return p.x <= TISCH.x0 + r || p.x >= TISCH.x1 - r || p.z <= TISCH.z0 + r || p.z >= TISCH.z1 - r;
};

export const tischflucht: RegelteilFabrik = () => {
  /** schwebt → (festgelegt) → faellt → unten → schwebt. `rest` sind Sekunden bis zum nächsten Schritt. */
  let stand: 'schwebt' | 'faellt' | 'unten' = 'schwebt';
  let rest = 0, festgelegt = false, zuletzt = 0;
  let ziel: Punkt = { x: 0, z: 0 };
  let schreckBis = 0, schreckWieder = 0, gehoert = 0;
  const draussenSeit = new Map<MenschId, number>(), seitSchritt = new Map<MenschId, number>();
  const stampfen = new Set<MenschId>();

  function weglegen(k: Kontext): void {
    const a = k.welt.alien;
    a.becher = null;
    if (a.haelt?.art === 'becher') a.haelt = null;
    stand = 'schwebt';
    festgelegt = false;
  }

  function aufschlagen(k: Kontext, b: Punkt): void {
    const { welt } = k;
    const prallt = umfeldFuer('tisch', welt.zimmer, welt.moebel).hindernisse
      .some((h) => h.h > MENSCH.hoehe && beruehrt(b.x, b.z, TISCHFLUCHT.becherRand, h));
    const darunter = prallt ? [] : welt.menschen.filter((f) => f.ort === 'tisch' && f.zustand !== 'gefangen' && Math.hypot(f.x - b.x, f.z - b.z) <= ALIEN.becherRadius);
    for (const f of darunter) {
      f.zustand = 'gefangen';
      f.zustandBis = 0;
      k.melde({ art: 'gefangen', mensch: f.id });
      wegSchliessen(k, f);
    }
    // Beide Fälle sieht das Alien selbst; verraten wird nichts.
    if (!darunter.length) k.melde({ art: 'teil', teil: 'tischflucht', name: prallt ? 'abgeprallt' : 'daneben', offen: true, x: b.x, z: b.z });
  }

  function becherFuehren(k: Kontext, dt: number): void {
    const { welt } = k, b = welt.alien.becher;
    if (!b) {
      // Hat ein anderer Regelteil den Becher fortgenommen, soll niemand gefangen stehen bleiben.
      for (const f of welt.menschen) if (f.zustand === 'gefangen') insHaus(welt, f);
      return;
    }
    if (stand === 'unten') {
      rest -= dt;
      if (rest > 1e-9) return;
      stand = 'schwebt';
      b.unten = false;
      ziel = { x: b.x, z: b.z };
      zuletzt = welt.zeit;
      for (const f of welt.menschen) if (f.zustand === 'gefangen') insHaus(welt, f);
      return;
    }
    if (!alienWach(welt) || (!festgelegt && welt.zeit - zuletzt > TISCHFLUCHT.weglegen)) return weglegen(k);
    if (welt.zeit < schreckBis) return;
    if (stand === 'schwebt') {
      const dx = ziel.x - b.x, dz = ziel.z - b.z, d = Math.hypot(dx, dz), weg = TISCHFLUCHT.becherTempo * dt;
      const f = d <= weg ? 1 : weg / d;
      b.x += dx * f;
      b.z += dz * f;
      if (!festgelegt || f < 1) return;
      stand = 'faellt';
      rest = TISCHFLUCHT.anlauf;
      return;
    }
    rest -= dt;
    if (rest > 1e-9) return;
    stand = 'unten';
    festgelegt = false;
    rest = ALIEN.becherPause;
    b.unten = true;
    aufschlagen(k, b);
  }

  /** Lautes aus dem Haus. An der Nummer erkannt, nicht an der Zeit: Manches entsteht zwischen zwei Takten. */
  function hinhoeren(k: Kontext): void {
    const { welt } = k;
    for (const f of welt.menschen) if (stampfen.delete(f.id)) k.geraeusch('schritte', f.x, f.z, TISCHFLUCHT.laermStampfen, f.id);
    const laut = welt.laerm.geraeusche.some((g) => g.id > gehoert && g.staerke >= TISCHFLUCHT.ablenkenAb
      && welt.menschen.some((f) => f.id === g.von && f.ort === 'haus'));
    gehoert = welt.laerm.geraeusche.at(-1)?.id ?? gehoert;
    if (!laut || welt.alien.becher === null || welt.zeit < schreckWieder) return;
    schreckBis = welt.zeit + TISCHFLUCHT.schreck;
    schreckWieder = welt.zeit + TISCHFLUCHT.schreckPause;
  }

  function rennen(k: Kontext, f: Mensch, dt: number): void {
    const { welt } = k;
    if (f.ort !== 'tisch') { draussenSeit.delete(f.id); seitSchritt.delete(f.id); return; }
    if (!draussenSeit.has(f.id)) draussenSeit.set(f.id, welt.zeit);
    if (f.zustand === 'gefangen') return;
    if (anDerKante(f)) { f.weg = null; return entkommen(k, f); }
    if (welt.zeit - draussenSeit.get(f.id)! >= ZEITEN.tischflucht) {
      k.melde({ art: 'gefangen', mensch: f.id });
      wegSchliessen(k, f);
      insHaus(welt, f);
      return;
    }
    if (f.tempo < MENSCH.tempoTisch / 2) return;
    const seit = (seitSchritt.get(f.id) ?? 0) + dt;
    seitSchritt.set(f.id, seit >= TISCHFLUCHT.schrittTakt ? seit - TISCHFLUCHT.schrittTakt : seit);
    if (seit >= TISCHFLUCHT.schrittTakt) k.geraeusch('schritte', f.x, f.z, TISCHFLUCHT.laermSchritt, f.id);
  }

  return {
    name: 'tischflucht',
    start() {},
    schritt(k, dt) {
      // Erst die Kante, dann der Becher: Wer im selben Takt drüben ist, ist entkommen.
      for (const f of k.welt.menschen) rennen(k, f, dt);
      hinhoeren(k);
      becherFuehren(k, dt);
    },
    handeln(k, sitz, aktion: Aktion) {
      const { welt } = k, a = welt.alien;
      if (aktion.art === 'zeichen') {
        const f = menschAnSitz(welt, sitz);
        if (f && a.becher && alienWach(welt) && f.ort === 'haus' && f.versteckIn === null && darfLaufen(f)) stampfen.add(f.id);
        // Das Zeichen selbst gibt handeln-mensch.ts, es soll also weitergefragt werden.
        return false;
      }
      if (aktion.art !== 'becher' || !alienWach(welt) || (a.haelt !== null && a.haelt.art !== 'becher')) return false;
      if (!a.becher) {
        a.becher = { x: a.hand.x, z: a.hand.z, unten: false };
        a.haelt = { art: 'becher' };
        stand = 'schwebt';
        festgelegt = false;
      }
      // Ist der Schlag einmal angesetzt, lenkt ihn niemand mehr um. Genau darauf bauen die Haken der Menschen.
      if (stand !== 'schwebt' || festgelegt) return false;
      ziel = { x: aktion.x, z: aktion.z };
      zuletzt = welt.zeit;
      festgelegt = aktion.unten;
      return true;
    },
    sicht(k) {
      const { welt } = k;
      const rest60 = [...draussenSeit].map(([mensch, seit]) => ({ mensch, rest: Math.round((ZEITEN.tischflucht - (welt.zeit - seit)) * 10) / 10 }));
      return {
        // Der Becher ist für alle zu sehen; hier steht nichts über die, die er sucht.
        ...(welt.alien.becher ? { alle: { stand, anlauf: stand === 'faellt' ? Math.round((1 - rest / TISCHFLUCHT.anlauf) * 100) / 100 : 0, schreck: welt.zeit < schreckBis } } : {}),
        nurMenschen: { draussen: rest60 },
      };
    },
  };
};
