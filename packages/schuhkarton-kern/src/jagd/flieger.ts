/**
 * Der Weg durch die Luft, in jeder Runde der neunte und schwerste: Käfig auf, mit der Hakenkanone ein Seil an die Decke schießen, daran hinauf, ins Papierflugzeug und
 * durch das Loch im Garagentor davon.
 *
 * Der Käfig ist ein Durchgang (`flieger` in DURCHGAENGE) und geht auf wie jeder Ausgang, nur ohne Werkzeug: Schlüssel und Schlösser machen kasten.ts, knacken.ts und
 *   durchgang.ts. Ab da gilt dieser Teil. Zielen, Hangeln und Fliegen selbst rechnet luftweg.ts in der Bewegung, damit das Gerät es voraussagt; hier steht, was daraus für
 *   die Runde folgt.
 * Das Loch ist im großen Rolltor. Es entsteht erst, wenn der Motor vom Raumschiff in dieser Runde zum zweiten Mal gelaufen ist (fehlstart.ts). Wer vorher losfliegt, kreist
 *   in der Garage, bis er landet oder irgendwo dagegenfliegt. Seil und Loch bleiben bis zum Ende.
 * Das Alien kann das Loch mit Kaugummi verstopfen (Kaugummikanone, waffen.ts). Dann fliegt niemand mehr hindurch, nur wer schon in der Luft ist. Käfig, Seil und Schlüssel bleiben, und
 *   auf geht es wieder mit dem, was da ist: Die Hakenkanone zielt, sobald das Seil hängt, auf den Kaugummi, und ein Treffer lässt ihn platzen.
 * Die beiden Bretter unter dem Dach (fliegerplatz.ts) erreicht das Alien nicht. Damit niemand dort die Runde aussitzt, knarren sie nach einer Weile und kippen ihn dann
 *   hinunter (BRETT). Wer aus dieser Höhe fällt, schlägt auf wie geschleudert (STURZ in bewegung.ts), und das hört das Alien.
 *
 * Aktionen: { art: 'tun' } am offenen Käfig (zielen, auf den Ring oder den Kaugummi), am Seil (hangeln) und am Flugzeug (abheben). Wer auf das Seil zuläuft, greift auch ohne Druck zu,
 *   und ins Flugzeug steigt er so, sobald das Loch im Tor ist.
 * Schreibt: welt.flieger, Mensch.luftweg/lautBis, und wen ein Brett abwirft. Meldet: abflug, knarrt, kippt, laerm, geplatzt. Was unterwegs geschieht (haken, seilkrach, absturz,
 *   gelandet, ausbruch, entkommen), meldet runde.ts aus der Bewegung.
 */
import { FLIEGERWEG } from './arena.js';
import { beginneLuftweg, wirdGefuehrt } from './bewegung.js';
import { BRETTER, DECKENRING, FLUGZEUGPLATZ, LOCH, brettUnter } from './fliegerplatz.js';
import { greiftZu, lageVon, lochFrei, wirkungAmFlieger } from './fliegerlage.js';
import { winkelIn } from './garagenplan.js';
import { laermt } from './krach.js';
import { neuerFlug, neuesSeil, neuesZielen } from './luftweg.js';
import type { Aktion, Ereignis, Kontext, Mensch, MenschId, Punkt, RegelteilFabrik, Teilsicht } from './typen.js';
import { menschAnSitz, menschVon, schleudere } from './welt.js';
import { BRETT, FLIEGER, FLUG, KRACH, STURZ } from './werte.js';

const EPS = 1e-6;

export const flieger: RegelteilFabrik = () => {
  let gelesen = 0;
  /** Seit wann jemand ohne Pause auf einem der Bretter ist. */
  const obenSeit = new Map<MenschId, number>();

  const laut = (k: Kontext, f: Mensch | undefined): void => { if (f) f.lautBis = Math.max(f.lautBis, k.welt.zeit + KRACH.laut); };

  function hoere(k: Kontext, e: Ereignis): void {
    const { welt } = k;
    switch (e.art) {
      case 'haken': {
        laut(k, menschVon(welt, e.mensch));
        if (!e.trifft) laermt(k, e); else if (e.gummi) platzt(k); else welt.flieger.seil ??= welt.zeit;
        break;
      }
      case 'seilkrach': laut(k, menschVon(welt, e.mensch)); break;
      case 'absturz': laut(k, menschVon(welt, e.mensch)); laermt(k, e); break;
      // Dass das Alien selbst jemanden geschleudert hat, weiß es schon.
      case 'landung': if (e.hoehe >= STURZ.ab) { laut(k, menschVon(welt, e.mensch)); laermt(k, e); } break;
    }
  }

  /** Das Loch ist wieder frei, auch für den, der gerade fliegt. */
  function platzt(k: Kontext): void {
    const { flieger: s, menschen } = k.welt;
    if (s.gummi === null) return;
    s.gummi = null;
    k.melde({ art: 'geplatzt', x: LOCH.x, y: LOCH.y, z: LOCH.z });
    for (const f of menschen) if (f.luftweg?.art === 'flug') f.luftweg.loch = true;
  }

  /** Zählt, wie lange auf jedem Brett jemand sitzt, und wirft ab, wer es übertreibt. */
  function bretter(k: Kontext): void {
    const { welt } = k, { zeit } = welt;
    for (const f of welt.menschen) {
      const brett = f.ort === 'haus' && f.amBoden && !wirdGefuehrt(f) ? brettUnter(f) : null;
      if (brett === null) obenSeit.delete(f.id); else if (!obenSeit.has(f.id)) obenSeit.set(f.id, zeit);
    }
    for (const b of BRETTER) {
      const s = welt.flieger.bretter[b.nr]!, darauf = welt.menschen.filter((f) => obenSeit.has(f.id) && brettUnter(f) === b.nr), geduld = BRETT.geduld[b.nr]!;
      if (s.kippt !== null) {
        for (const f of darauf) wirfAb(f, b.weg);
        if (zeit - s.kippt < BRETT.schief - EPS) continue;
        s.kippt = null;
      }
      const lange = Math.max(0, ...darauf.map((f) => zeit - obenSeit.get(f.id)!));
      if (lange < geduld - BRETT.knarrt - EPS) { s.knarrt = null; continue; }
      if (s.knarrt === null) { s.knarrt = zeit; k.melde({ art: 'knarrt', brett: b.nr, x: b.x, y: b.y, z: b.z }); }
      if (lange < geduld - EPS) continue;
      s.knarrt = null;
      s.kippt = zeit;
      k.melde({ art: 'kippt', brett: b.nr, x: b.x, y: b.y, z: b.z });
      for (const f of darauf) wirfAb(f, b.weg);
    }
  }
  /** Der Schwung reicht über den Rand; wie lange er unten liegt, zählt erst der Aufprall. */
  function wirfAb(f: Mensch, weg: Punkt): void {
    obenSeit.delete(f.id);
    schleudere(f, { x: weg.x * BRETT.schubst, y: 2, z: weg.z * BRETT.schubst }, STURZ.liegen);
  }

  /** Ans Seil oder ins Papierflugzeug. */
  function hinauf(k: Kontext, f: Mensch, art: 'hangeln' | 'abheben'): void {
    const { welt } = k, keim = Math.floor(k.zufall() * 0x7fffffff);
    f.tutAn = f.knack = null;
    if (art === 'hangeln') { beginneLuftweg(f, neuesSeil(keim), { x: DECKENRING.x, y: f.y, z: DECKENRING.z }, winkelIn(-Math.PI / 2)); return; }
    welt.flieger.flugzeug = welt.zeit + FLIEGER.neues;
    beginneLuftweg(f, neuerFlug(lochFrei(welt.flieger)), { ...FLUGZEUGPLATZ, y: FLUGZEUGPLATZ.y + FLUG.hebt }, FLUGZEUGPLATZ.winkel);
    k.melde({ art: 'abflug', mensch: f.id, x: f.x, y: f.y, z: f.z });
  }

  return {
    name: 'flieger',
    start(_k: Kontext): void {},
    schritt(k: Kontext, _dt: number): void {
      for (const e of k.ereignisseSeit(gelesen)) hoere(k, e);
      gelesen = k.letztesEreignis;
      // Hat ein anderer getroffen, ist hier nichts mehr zu schießen.
      const { seil, gummi } = k.welt.flieger;
      for (const f of k.welt.menschen) if (f.luftweg?.art === 'zielt' && (f.luftweg.gummi ? gummi === null : seil !== null)) { f.luftweg = null; f.zustand = 'steht'; }
      for (const f of k.welt.menschen) {
        const art = f.ort === 'haus' && !f.fahrt && !f.ritt && !f.tutAn && !f.liegt && !wirdGefuehrt(f) ? greiftZu(f, lageVon(k.welt.flieger, k.welt.zeit)) : null;
        if (art) hinauf(k, f, art);
      }
      bretter(k);
    },
    handeln(k: Kontext, sitz: number, aktion: Aktion): boolean {
      const { welt } = k, f = menschAnSitz(welt, sitz);
      if (aktion.art !== 'tun' || !f || f.fahrt || f.luftweg) return false;
      const wirkung = wirkungAmFlieger(f, lageVon(welt.flieger, welt.zeit), welt.durchgaenge[FLIEGERWEG.nr]!.zustand);
      if (!wirkung) return false;
      if (wirkung.art !== 'zielen') { hinauf(k, f, wirkung.art); return true; }
      const keim = Math.floor(k.zufall() * 0x7fffffff);
      f.tutAn = f.knack = null;
      // Sie ist für einen allein schon zu groß, zwei zielen gegeneinander.
      if (welt.menschen.some((m) => m.luftweg?.art === 'zielt')) return false;
      beginneLuftweg(f, neuesZielen(keim, wirkung.gummi), { x: f.x, y: 0, z: f.z }, f.winkel);
      return true;
    },
    // Der Stand steht in Sicht.flieger, für alle gleich.
    sicht(_k: Kontext): Teilsicht | null { return null; },
  };
};
