/**
 * Weg 3: in der leeren Lieferkiste hinaustragen lassen.
 *
 * Aufgabe: Steht eine leere 'kiste' im Haus, kann EINE Figur hineinsteigen. Zur Abholzeit räumt das Alien die
 * Kiste weg, und die Figur steht auf dem Tisch. Vorher kann das Alien die Kiste schütteln.
 *
 * Aktionen: { art: 'benutzen', ziel? } an der Kiste (hinein, hinaus), { art: 'schuetteln', moebel } vom Alien.
 * Schreibt: welt.wege.paket, Mensch.zustand 'versteckt' und versteckIn, Moebel.zustand 'offen'/'wackelt';
 *   hinaus mit aufDenTisch(), Kiste weg mit entferneMoebel() (beide welt.ts).
 * Meldet: kisteBestiegen (nur an Menschen), kisteGeschuettelt, kisteAbgeholt, draussen ({ weg: 'paket' }).
 *   Geräusche: rutschen (beim Schütteln). Zahlen: PAKET, PAKET_WEG.
 *
 * Wie es gemeint ist:
 *  - Warum das Alien die Kiste wegräumt: Verpackung ist Müll, und morgens wird aufgeräumt. Der Zeitpunkt steht
 *    ab der Lieferung für alle fest (abholungUm), das Alien kann ihn nicht verschieben. Sonst ließe es die
 *    Kiste einfach stehen, und wer darin sitzt, wartete ewig.
 *  - Je Kiste einmal schütteln. Wann, ist die Entscheidung des Alien: früh geschüttelt kann danach noch jemand
 *    einsteigen, und in den letzten Sekunden vor dem Abholen geht es nicht mehr.
 *  - An der Kiste selbst ist nie zu sehen, ob jemand darin sitzt: Ihr Zustand hängt nur davon ab, ob sie gerade
 *    geschüttelt wird.
 */
import { alienWach } from './bewegung.js';
import { grundflaeche, hausGrenzen, klemme } from './haus.js';
import type { Aktion, Json, Kontext, Mensch, Moebel, RegelteilFabrik, Welt } from './typen.js';
import { abstand, benommen, haendeFrei, hinaus } from './turm.js';
import { entferneMoebel, freierPlatz, menschAnSitz, menschVon, moebelVon } from './welt.js';
import { MENSCH, PAKET, PAKET_WEG, ZEITEN } from './werte.js';

/** Wann diese Kiste hinausgeht: am Morgen nach der Lieferung, am letzten Tag nach einer festen Frist. */
function abholzeit(welt: Welt, kiste: Moebel): number {
  const { uhr, zeit } = welt;
  const morgen = Math.max(kiste.geschenktAm ?? uhr.tag, PAKET.abNacht) + 1;
  // Blieb liegen, weil vorher eine andere an der Reihe war.
  if (uhr.phase === 'tag' && uhr.tag >= morgen) return zeit + PAKET.abholzeit;
  if (uhr.tag >= ZEITEN.tage) return zeit + PAKET_WEG.fristLetzterTag;
  return zeit + (uhr.dauer - uhr.seit) + (uhr.phase === 'tag' ? ZEITEN.nacht : 0) + PAKET.abholzeit;
}

function aussteigen(welt: Welt, f: Mensch): void {
  if (welt.wege.paket.insasse === f.id) welt.wege.paket.insasse = null;
  f.versteckIn = null;
  f.zustand = 'steht';
  f.zustandBis = 0;
  // Hängt die Kiste gerade in der Hand über dem Tisch, geht es trotzdem im Haus weiter.
  const g = hausGrenzen(welt.zimmer);
  Object.assign(f, freierPlatz(welt, 'haus', { x: klemme(f.x, g.x0, g.x1), z: klemme(f.z, g.z0, g.z1) }));
}

export const paket: RegelteilFabrik = () => {
  /** Ende des Schüttelns, sonst null. */
  let schuetteltBis: number | null = null;
  /** Das Geräusch gehört in den Takt, nicht in handeln(): Sonst übersähe es, wer nur den Takt auswertet. */
  let klappert = false;

  /** Merkt sich die älteste Kiste im Haus und lässt eine verschwundene los. */
  function kisteFinden(k: Kontext): Moebel | undefined {
    const { welt } = k, { paket: p } = welt.wege;
    const alt = moebelVon(welt, p.kiste);
    if (alt) return alt;
    const kiste = welt.moebel.filter((m) => m.art === 'kiste').sort((a, b) => a.id - b.id)[0];
    schuetteltBis = null;
    welt.wege.paket = { kiste: kiste?.id ?? null, insasse: null, abholungUm: kiste ? abholzeit(welt, kiste) : 0, geschuettelt: false };
    return kiste;
  }

  function insasseFuehren(k: Kontext, kiste: Moebel): void {
    const { welt } = k, { paket: p } = welt.wege;
    // Vom Alien herausgeholt oder auf anderem Weg fort.
    if (p.insasse !== null && menschVon(welt, p.insasse)?.versteckIn !== kiste.id) p.insasse = null;
    for (const f of welt.menschen) {
      if (f.versteckIn !== kiste.id) continue;
      // Auch wer über einen anderen Regelteil hineinkam, wird mitgenommen; für zwei ist kein Platz.
      p.insasse ??= f.id;
      if (p.insasse !== f.id) { aussteigen(welt, f); continue; }
      f.x = kiste.x;
      f.z = kiste.z;
      f.zustand = 'versteckt';
      f.zustandBis = 0;
    }
  }

  function schuettelnEnden(k: Kontext, kiste: Moebel): void {
    const { welt } = k;
    schuetteltBis = null;
    const f = welt.wege.paket.insasse === null ? undefined : menschVon(welt, welt.wege.paket.insasse);
    if (f) {
      aussteigen(welt, f);
      benommen(welt, f, PAKET_WEG.benommen);
    }
    k.melde({ art: 'kisteGeschuettelt', moebel: kiste.id, gefunden: f !== undefined });
  }

  function abholen(k: Kontext, kiste: Moebel): void {
    const { welt } = k;
    const f = welt.wege.paket.insasse === null ? undefined : menschVon(welt, welt.wege.paket.insasse);
    entferneMoebel(welt, kiste.id);
    // Hält das Alien sie gerade fest, bleibt nichts in der Hand zurück. Warten hieße: Festhalten sperrt den Weg.
    const a = welt.alien;
    if (a.haelt?.art === 'moebel' && a.haelt.id === kiste.id) a.haelt = null;
    if (a.prueft?.moebel === kiste.id) a.prueft = null;
    k.melde({ art: 'kisteAbgeholt', moebel: kiste.id });
    if (f) hinaus(k, f, { art: 'paket', tunnel: null }, PAKET_WEG.ablage);
    kisteFinden(k);
  }

  const inRuhe = (welt: Welt, m: Moebel): boolean =>
    m.getragenVon === null && !m.inDerHand && m.gezogenVon.length === 0 && m.auf === null && !welt.moebel.some((o) => o.auf === m.id);

  function moeglich(k: Kontext, f: Mensch): 'hinein' | 'heraus' | null {
    const { welt } = k, { paket: p } = welt.wege, kiste = moebelVon(welt, p.kiste);
    if (!kiste || schuetteltBis !== null) return null;
    if (p.insasse === f.id) return kiste.inDerHand ? null : 'heraus';
    return p.insasse === null && haendeFrei(f) && inRuhe(welt, kiste) && abstand(f, grundflaeche(kiste)) <= MENSCH.reichweite ? 'hinein' : null;
  }

  function einsteigen(k: Kontext, f: Mensch, ziel?: number): boolean {
    const { welt } = k, { paket: p } = welt.wege, kiste = moebelVon(welt, p.kiste);
    if (!kiste) return false;
    const tut = moeglich(k, f);
    if (p.insasse === f.id) {
      // Geht es gerade nicht, ist der Druck trotzdem verbraucht: Sonst ließe ihn handeln-mensch.ts heraus.
      if (tut === 'heraus') aussteigen(welt, f);
      return true;
    }
    if (ziel !== undefined && ziel !== kiste.id) return false;
    // Besetzt. Auch das ist eine Antwort: handeln-mensch.ts hält die Kiste sonst für ein freies Versteck.
    if (!tut) return p.insasse !== null && haendeFrei(f) && abstand(f, grundflaeche(kiste)) <= MENSCH.reichweite;
    p.insasse = f.id;
    f.versteckIn = kiste.id;
    f.zustand = 'versteckt';
    f.zustandBis = 0;
    f.x = kiste.x;
    f.z = kiste.z;
    k.melde({ art: 'kisteBestiegen', mensch: f.id });
    return true;
  }

  function schuetteln(k: Kontext, id: number): boolean {
    const { welt } = k, { paket: p } = welt.wege, kiste = moebelVon(welt, p.kiste);
    if (!kiste || kiste.id !== id || p.geschuettelt || welt.alien.haelt !== null || !alienWach(welt)) return false;
    // Nur was das Alien selbst sieht, darf hier entscheiden; ob jemand darin sitzt, gehört nicht dazu.
    if (!inRuhe(welt, kiste) || welt.zeit > p.abholungUm - PAKET_WEG.schuettelSperre) return false;
    p.geschuettelt = true;
    schuetteltBis = welt.zeit + PAKET_WEG.schuettelDauer;
    klappert = true;
    kiste.zustand = 'wackelt';
    return true;
  }

  return {
    name: 'paket',
    start() {},
    schritt(k) {
      const { welt } = k, kiste = kisteFinden(k);
      if (!kiste) return;
      insasseFuehren(k, kiste);
      if (schuetteltBis !== null) {
        if (klappert) k.geraeusch('rutschen', kiste.x, kiste.z, PAKET_WEG.laermSchuetteln);
        klappert = false;
        kiste.zustand = 'wackelt';
        if (welt.zeit < schuetteltBis) return;
        schuettelnEnden(k, kiste);
      }
      if (kiste.zustand === 'normal' || kiste.zustand === 'wackelt') kiste.zustand = 'offen';
      const g = hausGrenzen(welt.zimmer);
      // Trägt das Alien sie selbst über die Wand, ist das dasselbe, nur früher.
      const hinausgestellt = !kiste.inDerHand && kiste.getragenVon === null && (kiste.x < g.x0 || kiste.x > g.x1 || kiste.z < g.z0 || kiste.z > g.z1);
      if (hinausgestellt || welt.zeit >= welt.wege.paket.abholungUm - 1e-6) abholen(k, kiste);
    },
    handeln(k, sitz, aktion: Aktion) {
      if (aktion.art === 'schuetteln') return schuetteln(k, aktion.moebel);
      if (aktion.art !== 'benutzen') return false;
      const f = menschAnSitz(k.welt, sitz);
      return f ? einsteigen(k, f, aktion.ziel) : false;
    },
    sicht(k) {
      const kann: Record<string, Json> = {};
      for (const f of k.welt.menschen) {
        const tut = moeglich(k, f);
        if (tut) kann[f.id] = tut;
      }
      const p = k.welt.wege.paket;
      return { nurMenschen: { kann }, nurAlien: { schuettelnFrei: p.kiste !== null && !p.geschuettelt && k.welt.zeit <= p.abholungUm - PAKET_WEG.schuettelSperre } };
    },
  };
};
