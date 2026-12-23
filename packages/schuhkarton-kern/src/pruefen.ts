/**
 * Prüfen: ein Möbel anheben und nachsehen.
 *
 * Aufgabe: k.zahlen.pruefungenJeTag Mal am Tag hebt das Alien ein Möbel an. Darunter ein Tunnel: Er ist
 * entdeckt und zu. Darin eine versteckte Figur: Sie kommt zum Vorschein. Nichts gefunden: ein Herz weniger und
 * die Menschen sind beleidigt.
 *
 * Bluffen: Ob sich die Prüfung lohnt, erfährt das Alien nur durch sie. Aktion und Anlauf laufen mit und ohne
 * Fund gleich ab, und beleidigt sind auch die, die gerade heimlich graben (sonst wären sie die Ausnahme).
 *
 * Aktion: { art: 'pruefen', moebel }; nur tags, wach, mit freier Hand und Rest an Prüfungen.
 * Auslöser: welt.uhr.frisch bei Phase 'tag' setzt pruefungenHeute zurück; Ablauf von ALIEN.pruefenDauer wertet aus.
 * Schreibt: alien.anlauf (Art 'pruefen'), alien.pruefungenHeute, alien.prueft, Moebel.y (und wo es wieder steht),
 *   Tunnel.entdeckt/zu, Mensch.versteckIn, zustand 'beleidigt', Moebel.attrappe.beleidigtBis.
 * Meldet: geprueft, tunnelEntdeckt; Herzen über herzAendern(k, -1). Zahlen: ALIEN.pruefenDauer, PRUEFUNG.
 * Nicht hier: die Kiste schütteln (paket.ts). Material bleibt bei den Menschen.
 */
import { abstandZurFlaeche, anlaufReif, beginneAnlauf, freierStand, handFrei, kommtHervor, menschenFreistellen, stehtImHaus } from './alien-hand.js';
import { alienWach } from './bewegung.js';
import { grundflaeche, klemme } from './haus.js';
import type { Aktion, Kontext, MenschId, MenschZustand, Moebel, RegelteilFabrik, Teilsicht, Tunnel, Welt } from './typen.js';
import { ALIEN, PRUEFUNG } from './werte.js';
import { herzAendern, loslassen, moebelVon, stehendePappe } from './welt.js';

/** Wer hängt, klettert, versteckt ist oder zieht, bleibt dabei: Das sieht das Alien ohnehin oder gar nicht. */
const KANN_SCHMOLLEN: ReadonlySet<MenschZustand> = new Set(['steht', 'laeuft', 'benutzt', 'graebt', 'ruht', 'jubelt', 'beleidigt']);

interface Fund { menschen: Set<MenschId>; tunnel: Set<number> }

function sammle(welt: Welt, m: Moebel, fund: Fund): void {
  // Unter einer Decke versteckt heißt je nach Regelteil: im Möbel oder in der Decke. Beides liegt offen.
  for (const f of welt.menschen) {
    if (f.versteckIn !== null && (f.versteckIn === m.id || f.versteckIn === m.verdecktVon)) fund.menschen.add(f.id);
    if (welt.wege.paket.kiste === m.id && welt.wege.paket.insasse === f.id) fund.menschen.add(f.id);
  }
  const unter = (t: Tunnel): boolean => t.verdecktVon === m.id || abstandZurFlaeche(t, grundflaeche(m)) === 0;
  for (const t of welt.wege.tunnel) if (!t.zu && unter(t)) fund.tunnel.add(t.id);
}

export const pruefen: RegelteilFabrik = () => {
  let fund: Fund = { menschen: new Set(), tunnel: new Set() };
  /** Was mit nach oben geht (Gestapeltes, Decke), mit der Höhe davor. */
  let hoehen = new Map<number, number>();

  function anheben(k: Kontext): void {
    const { welt } = k, a = welt.alien, m = moebelVon(welt, a.anlauf!.id);
    a.anlauf = null;
    // Inzwischen weg oder weggezogen: Die Prüfung ist nicht verbraucht.
    if (!m || !stehtImHaus(welt, m) || abstandZurFlaeche(a.hand, grundflaeche(m)) > PRUEFUNG.reichweite) return;
    for (const f of welt.menschen) if (f.zieht === m.id) loslassen(welt, f);
    a.pruefungenHeute++;
    a.prueft = { moebel: m.id, seit: welt.zeit };
    hoehen = new Map([[m.id, m.y]]);
    if (m.verdecktVon !== null) hoehen.set(m.verdecktVon, moebelVon(welt, m.verdecktVon)?.y ?? 0);
    for (let neu = true; neu;) {
      neu = false;
      for (const n of welt.moebel) if (n.auf !== null && hoehen.has(n.auf) && !hoehen.has(n.id)) { hoehen.set(n.id, n.y); neu = true; }
    }
    // Schon jetzt merken: Wer beim Anheben noch schnell hinausschlüpft, ist trotzdem gesehen worden.
    fund = { menschen: new Set(), tunnel: new Set() };
    sammle(welt, m, fund);
  }

  function absetzen(welt: Welt, m: Moebel): void {
    const alt = { x: m.x, z: m.z };
    for (const [id, y] of hoehen) { const n = moebelVon(welt, id); if (n && !n.inDerHand && n.getragenVon === null) n.y = y; }
    // Unter das angehobene Möbel kann jemand etwas geschoben haben.
    const platz = m.auf === null ? freierStand(welt, m, m) : null;
    if (platz) for (const id of hoehen.keys()) {
      const n = moebelVon(welt, id);
      if (n) { n.x += platz.x - alt.x; n.z += platz.z - alt.z; }
    }
    hoehen = new Map();
  }

  function auswerten(k: Kontext, m: Moebel): void {
    const { welt } = k;
    sammle(welt, m, fund);
    absetzen(welt, m);
    const gefunden = fund.menschen.size > 0 || fund.tunnel.size > 0;
    k.melde({ art: 'geprueft', moebel: m.id, gefunden });
    for (const f of welt.menschen) if (fund.menschen.has(f.id) && (f.versteckIn !== null || welt.wege.paket.insasse === f.id)) kommtHervor(welt, f);
    for (const t of welt.wege.tunnel) {
      if (!fund.tunnel.has(t.id)) continue;
      t.entdeckt = true;
      t.zu = true;
      k.melde({ art: 'tunnelEntdeckt', tunnel: t.id, x: t.x, z: t.z });
    }
    menschenFreistellen(welt);
    if (gefunden) return;
    herzAendern(k, -1);
    for (const f of welt.menschen) {
      if (f.ort !== 'haus' || f.versteckIn !== null || welt.wege.paket.insasse === f.id || f.zieht !== null || f.traegt !== null) continue;
      if (!KANN_SCHMOLLEN.has(f.zustand)) continue;
      f.zustand = 'beleidigt';
      f.zustandBis = welt.zeit + PRUEFUNG.beleidigt;
    }
    // Schmollte sie nicht mit, stünde sie als Einzige ungerührt da.
    for (const { moebel } of stehendePappe(welt)) moebelVon(welt, moebel)!.attrappe = { verdeckt: true, ...moebelVon(welt, moebel)!.attrappe, beleidigtBis: welt.zeit + PRUEFUNG.beleidigt };
  }

  return {
    name: 'pruefen',
    start(_k: Kontext): void {},
    schritt(k: Kontext, _dt: number): void {
      const { welt } = k, a = welt.alien;
      if (welt.uhr.frisch && welt.uhr.phase === 'tag') a.pruefungenHeute = 0;
      if (a.anlauf?.art === 'pruefen') {
        if (!alienWach(welt) || welt.uhr.phase !== 'tag') a.anlauf = null;
        else if (anlaufReif(welt, 'pruefen')) anheben(k);
      }
      if (!a.prueft) return;
      const m = moebelVon(welt, a.prueft.moebel);
      if (!m) { a.prueft = null; hoehen = new Map(); return; }
      const um = welt.zeit - a.prueft.seit;
      // Auch wenn mittendrin die Nacht beginnt: Angehoben ist angehoben, das Ergebnis zählt.
      if (um >= ALIEN.pruefenDauer - 1e-9) { a.prueft = null; auswerten(k, m); return; }
      const auf = PRUEFUNG.hub * klemme(Math.min(um, ALIEN.pruefenDauer - um) / (ALIEN.pruefenDauer / 4), 0, 1);
      for (const [id, y] of hoehen) { const n = moebelVon(welt, id); if (n) n.y = y + auf; }
    },
    handeln({ welt, zahlen }: Kontext, _sitz: number, aktion: Aktion): boolean {
      if (aktion.art !== 'pruefen' || welt.uhr.phase !== 'tag' || !handFrei(welt)) return false;
      const a = welt.alien, m = moebelVon(welt, aktion.moebel);
      if (a.pruefungenHeute >= zahlen.pruefungenJeTag || !m || !stehtImHaus(welt, m)) return false;
      // Für das Alien ist sie ein Mensch, und Menschen prüft es nicht. Ein Ja verriete ihm, dass sie aus Pappe ist.
      if (m.art === 'pappfigur') return false;
      if (abstandZurFlaeche(a.hand, grundflaeche(m)) > PRUEFUNG.reichweite) return false;
      beginneAnlauf(welt, 'pruefen', m.id, m);
      return true;
    },
    sicht(_k: Kontext): Teilsicht | null { return null; },
  };
};
