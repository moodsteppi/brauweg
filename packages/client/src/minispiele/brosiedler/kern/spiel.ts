/**
 * Brosiedler-Kern: ein neues Spiel.
 *
 * Jeder Siedler beginnt mit einem Kontor am Ufer seiner Startinsel (dort, wo
 * die Küste der Inselmitte am nächsten kommt), einem Straßenring darum, einem
 * Handelsschiff und dem Startvorrat der Probe. Das erste Kontor setzt der
 * Kern selbst: Auf einer Insel ohne Kontor dürfte man sonst gar nichts bauen,
 * und die erste Handlung wäre eine Pflicht ohne Entscheidung.
 */

import type { Botstaerke } from './katalog';
import { BOTSTAERKEN, HUEGEL, STRAND, WAREN, WASSER, WERTE, WIESE } from './katalog';
import { feldGeaendert, leeresAbgeleitet, neuAbleiten } from './abgeleitet';
import { neuesGebaeude } from './bauen';
import { rand, xorshift, zufall } from './raster';
import { neuesSchiff } from './schiffe';
import type { Einstellungen, Spieler, Spielstand } from './typen';
import { erzeugeWelt, leeresLager } from './welt';

/**
 * 2 seit dem 29.11.2026: Wald, Händleraufträge, Eroberungssperren.
 * 3 seit dem 29.11.2026 (nachts): Die Welt garantiert jede Fruchtbarkeit auf
 * zwei Inseln und würfelt dafür notfalls neu (`welt.ts`). Stände der
 * Version 2 lädt `laden` weiter, mit dem Gelände ihres ersten Wurfs.
 */
export const SPIELSTAND_VERSION = 3;

const BOTNAMEN = ['Siedlerin Amsel', 'Siedler Fink', 'Siedlerin Lerche'];

function startplatz(stand: Spielstand, inselId: number): [number, number] | null {
  const k = stand.karte;
  const insel = stand.inseln[inselId];
  let best: { d: number; x: number; y: number } | null = null;
  for (let y = insel.y0; y <= insel.y1 - 2; y++) {
    for (let x = insel.x0; x <= insel.x1 - 2; x++) {
      const d = Math.hypot(x + 1.5 - insel.mitteX, y + 1.5 - insel.mitteY);
      if (best && d >= best.d) continue;
      let passt = true;
      for (let dy = 0; dy < 3 && passt; dy++) {
        for (let dx = 0; dx < 3 && passt; dx++) {
          const i = (y + dy) * k.breite + x + dx;
          const b = k.boden[i];
          if (k.insel[i] !== inselId || (b !== STRAND && b !== WIESE) || k.belegt[i]) passt = false;
        }
      }
      if (!passt || !rand(k, x, y, 3).some((i) => k.boden[i] === WASSER)) continue;
      best = { d, x, y };
    }
  }
  return best ? [best.x, best.y] : null;
}

export function neuesSpiel(einstellungen: Partial<Einstellungen> = {}): Spielstand {
  const saat = (Number.isFinite(einstellungen.saat) ? Math.floor(einstellungen.saat!) : 1) >>> 0;
  const bots = Math.max(0, Math.min(3, Math.floor(einstellungen.bots ?? 1)));
  const staerke: Botstaerke = BOTSTAERKEN.includes(einstellungen.staerke as Botstaerke) ? (einstellungen.staerke as Botstaerke) : 'mittel';
  const kampf = einstellungen.kampf !== false;
  const welt = erzeugeWelt(saat);
  const vorrat = leeresLager();
  const nachfrage = leeresLager();
  for (const w of WAREN) {
    vorrat[w] = WERTE.haendler.menge;
    nachfrage[w] = WERTE.haendler.menge;
  }
  const stand: Spielstand = {
    version: SPIELSTAND_VERSION,
    saat,
    takt: 0,
    zufall: xorshift(saat ^ 0x5bd1e995) || 1,
    einstellungen: { saat, bots, staerke, kampf, spielerName: einstellungen.spielerName ?? 'Du' },
    karte: welt.karte,
    inseln: welt.inseln,
    spieler: [],
    gebaeude: [],
    schiffe: [],
    naechsteId: 1,
    haendler: { vorrat, nachfrage },
    naechsterPirat: WERTE.kampf.piratenAb,
    ereignisse: [],
    naechsteEreignisNr: 1,
    kartenVersion: 0,
    gebaeudeVersion: 0,
    abgeleitet: null as never,
  };
  for (let p = 0; p <= bots; p++) {
    const s: Spieler = {
      id: p,
      name: p === 0 ? stand.einstellungen.spielerName ?? 'Du' : BOTNAMEN[p - 1],
      farbe: p,
      bot: p === 0 ? null : { staerke, naechsteHandlung: 1 + p, naechsterAngriff: 0 },
      taler: WERTE.start.taler,
      heimat: welt.startinseln[p],
      hoechsteStufe: 0,
      aufstiegSperre: [false, false, false, false],
      ziele: {},
      steuer: 0,
      unterhalt: 0,
      eroberungen: 0,
      piratenVersenkt: 0,
      handelsauftraege: [],
    };
    stand.spieler.push(s);
  }
  stand.abgeleitet = leeresAbgeleitet(stand);

  const k = stand.karte;
  for (const s of stand.spieler) {
    const inselId = s.heimat;
    const insel = stand.inseln[inselId];
    const platz = startplatz(stand, inselId);
    if (!platz) throw new Error('brosiedler: Startinsel ohne Kontorplatz');
    insel.besitzer = s.id;
    const kontor = neuesGebaeude(stand, s.id, 'kontor', platz[0], platz[1], 0, inselId, -1);
    kontor.hafen = rand(k, platz[0], platz[1], 3).find((i) => k.boden[i] === WASSER)!;
    for (const [w, menge] of Object.entries(WERTE.start.lager)) insel.lager[w as keyof typeof insel.lager] = menge ?? 0;

    // Straßenring ums Kontor, geschenkt: Ohne ihn wäre der erste Betrieb
    // erst nach einem Straßenbau angeschlossen, was neue Spieler verwirrt.
    for (let dy = -1; dy <= 3; dy++) {
      for (let dx = -1; dx <= 3; dx++) {
        if (dx >= 0 && dx < 3 && dy >= 0 && dy < 3) continue;
        const x = platz[0] + dx;
        const y = platz[1] + dy;
        if (x < 0 || y < 0 || x >= k.breite || y >= k.hoehe) continue;
        const i = y * k.breite + x;
        const b = k.boden[i];
        if (k.insel[i] !== inselId || (b !== STRAND && b !== WIESE && b !== HUEGEL) || k.belegt[i]) continue;
        k.strasse[i] = 1;
        k.baum[i] = 0;
        feldGeaendert(stand, i);
      }
    }

    // Ein Waldgürtel im Einflussgebiet, damit jeder Siedler gleich gut an Holz
    // kommt — das Waldrauschen allein ließ manche Startinsel kahl.
    const cx = platz[0] + 1.5;
    const cy = platz[1] + 1.5;
    for (let y = Math.floor(cy - 13); y <= Math.ceil(cy + 13); y++) {
      for (let x = Math.floor(cx - 13); x <= Math.ceil(cx + 13); x++) {
        if (x < 0 || y < 0 || x >= k.breite || y >= k.hoehe) continue;
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        if (d < 8 || d > 13) continue;
        const i = y * k.breite + x;
        if (k.insel[i] !== inselId || k.boden[i] !== WIESE || k.belegt[i] || k.strasse[i] || k.baum[i]) continue;
        if (zufall(stand) < 0.5) k.baum[i] = 1;
      }
    }
    neuesSchiff(stand, s.id, 'handelsschiff', kontor.hafen);
  }
  neuesSchiff(stand, -2, 'haendlerschiff', 0);
  stand.kartenVersion = 0;
  neuAbleiten(stand);
  return stand;
}
