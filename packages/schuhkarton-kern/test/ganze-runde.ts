/**
 * Eine ganze Runde ohne Bild: alle Tage bis zum Ende, vier Sitze, alles zufällig, nur über handeln().
 *
 * Reines Tastenhämmern käme nie auf den Tisch. Darum hat jede Figur ein zufälliges Vorhaben für ein paar Sekunden: zu
 * einem Möbel oder irgendwohin laufen, dort tippen oder halten. Das Alien greift, schenkt, prüft, dreht, kippt und
 * stülpt ebenso zufällig. Bots sind das nicht, sie sehen die Welt direkt.
 *
 * Als Programm: node dist/test/ganze-runde.js [erster Startwert] [wie viele]
 * Letzte Zeile: die Zahlen als JSON. Ausgang 1, sobald eine Runde einen Fehler hat.
 */
import { pathToFileURL } from 'node:url';
import { HAUS } from '../src/haus.js';
import type { Runde } from '../src/runde.js';
import type { Aktion, Ergebnis, Mensch, Punkt, Wand, Zeichen } from '../src/typen.js';
import { TAKT } from '../src/werte.js';
import { zufallAus } from '../src/zufall.js';
import { runde } from './hilfe.js';

/** Länger als zehn Minuten darf keine Runde dauern. */
export const HOECHSTENS = 600;
const ALIEN_SITZ = 0;
const SICHT_ALLE = 10;

/** Der Weg zur ersten Zahl, die keine ist, oder null. */
export function keineZahl(wert: unknown, weg = ''): string | null {
  if (typeof wert === 'number') return Number.isFinite(wert) ? null : `${weg} = ${wert}`;
  if (!wert || typeof wert !== 'object') return null;
  for (const [k, w] of Object.entries(wert)) { const f = keineZahl(w, `${weg}.${k}`); if (f) return f; }
  return null;
}

export interface Bilanz { startwert: number; sekunden: number; ergebnis: Ergebnis | null; fehler: string | null; ereignisse: Record<string, number> }

export function spiele(startwert: number): Bilanz {
  const r = runde(3, startwert), { welt } = r, w = zufallAus(startwert * 7919 + 1);
  const eins = <T>(liste: readonly T[]): T => liste[Math.floor(w() * liste.length)]!;
  const irgendwo = (): Punkt => ({ x: w() * welt.zimmer * HAUS.zimmerBreite, z: w() * HAUS.tiefe });
  const zaehler: Record<string, number> = {};
  const vorhaben = welt.menschen.map(() => ({ ziel: irgendwo(), bis: 0, haelt: false }));
  let gelesen = 0, handBis = 0;
  const bilanz = (fehler: string | null): Bilanz => ({ startwert, sekunden: welt.zeit, ergebnis: welt.ergebnis, fehler, ereignisse: zaehler });

  function mensch(f: Mensch, i: number): void {
    const tu = (a: Aktion): boolean => r.handeln(f.sitz, a), v = vorhaben[i]!;
    if (f.zustand === 'gehoben' || f.zustand === 'zappelt') { if (w() < 0.4) tu({ art: 'zappeln' }); return; }
    if (welt.zeit >= v.bis) {
      if (v.haelt) tu({ art: 'halten', an: false });
      const m = eins(welt.moebel);
      // Draußen meist geradewegs vom Haus weg, sonst käme nie jemand über die Kante.
      v.ziel = f.ort === 'tisch' && w() < 0.8 ? { x: (f.x < 9 ? -1 : 1) * 60, z: f.z + (w() - 0.5) * 20 } : w() < 0.7 ? { x: m.x + (w() - 0.5) * 2, z: m.z + (w() - 0.5) * 2 } : irgendwo();
      v.haelt = false;
      v.bis = welt.zeit + 1 + w() * 5;
    }
    if (w() < 0.15) {
      const dx = v.ziel.x - f.x, dz = v.ziel.z - f.z, d = Math.hypot(dx, dz) || 1, da = d < 0.4 || w() < 0.05;
      tu({ art: 'laufen', x: da ? 0 : dx / d, z: da ? 0 : dz / d });
      if (da && !v.haelt && w() < 0.3) { v.haelt = tu({ art: 'halten', an: true }); v.bis = welt.zeit + 1 + w() * 25; }
    }
    if (w() < 0.02) tu({ art: 'benutzen', ...(w() < 0.3 ? { ziel: eins(welt.moebel).id } : {}) });
    if (w() < 0.004) tu({ art: 'zeichen', zeichen: eins(['hierher', 'achtung', 'leise', 'graben', 'ziehen', 'ja', 'nein', 'danke'] as const satisfies readonly Zeichen[]) });
    if (welt.wuensche.angebot.length && w() < 0.02) tu({ art: 'wunsch', wunsch: eins(welt.wuensche.angebot) });
  }

  function alien(): void {
    const tu = (a: Aktion): boolean => r.handeln(ALIEN_SITZ, a), a = welt.alien;
    if (w() < 0.03) tu({ art: 'blick', ...(w() < 0.6 ? { x: eins(welt.menschen).x, z: eins(welt.menschen).z } : irgendwo()) });
    if (w() < 0.003) tu({ art: 'drehen', winkel: (w() * 2 - 1) * Math.PI });
    if (w() < 0.004) tu({ art: 'wand', wand: eins(['vorn', 'links', 'rechts'] as const satisfies readonly Wand[]), hoch: w() < 0.6 });
    if (welt.zeit >= handBis) {
      const m = eins(welt.moebel), f = eins(welt.menschen), p = w() < 0.4 ? { x: m.x, z: m.z } : w() < 0.6 ? { x: f.x, z: f.z } : irgendwo();
      tu({ art: 'blick', ...p });
      tu({ art: 'hand', ...p, y: w() * 3, greift: a.haelt ? w() < 0.4 : w() < 0.5 });
      handBis = welt.zeit + 0.5 + w() * 3;
      if (w() < 0.3) tu({ art: 'pruefen', moebel: m.id });
      if (w() < 0.2) tu({ art: 'schuetteln', moebel: m.id });
      if (w() < 0.01) tu({ art: 'kippen', richtung: w() < 0.5 ? -1 : 1 });
    }
    if (welt.menschen.some((f) => f.ort === 'tisch') && w() < 0.02) tu({ art: 'becher', x: eins(welt.menschen).x, z: eins(welt.menschen).z, unten: w() < 0.6 });
    if (w() < 0.01) tu({ art: 'regal', auf: w() < 0.8 });
    if (a.regal.offen && w() < 0.05) { const fach = eins(a.regal.auswahl); if (fach) tu({ art: 'schenken', wunsch: fach.wunsch, ding: eins(fach.dinge) }); }
  }

  while (!r.vorbei) {
    if (welt.zeit > HOECHSTENS) return bilanz(`läuft nach ${HOECHSTENS} s noch`);
    try {
      welt.menschen.forEach(mensch);
      alien();
      r.schritt();
      // Eine Zahl, die keine ist, bleibt in der Welt stehen. Alle paar Takte nachzusehen genügt.
      if (welt.takt % SICHT_ALLE === 0 || r.vorbei) {
        const s = pruefeSichten(r, gelesen);
        gelesen = r.letztesEreignis;
        for (const art of s.arten) zaehler[art] = (zaehler[art] ?? 0) + 1;
        if (s.fehler) return bilanz(`Takt ${welt.takt}: ${s.fehler}`);
      }
    } catch (e) { return bilanz(`Takt ${welt.takt}: Absturz ${(e as Error).stack}`); }
  }
  return bilanz(welt.ergebnis ? null : 'endet ohne Ergebnis');
}

function pruefeSichten(r: Runde, seit: number): { fehler: string | null; arten: string[] } {
  const sichten = r.sitze.map((s) => r.sichtFuer(s.nr, seit));
  let fehler = keineZahl(r.welt, 'welt') ?? keineZahl(sichten, 'sicht');
  if (sichten[ALIEN_SITZ]!.moebel.some((m) => m.art === 'pappfigur' && !m.inDerHand && m.getragenVon === null && !r.welt.moebel.some((n) => n.id === m.id && n.getragenVon !== null))) fehler ??= 'Alien sieht eine stehende Pappfigur als Möbel';
  return { fehler, arten: sichten[1]!.ereignisse.map((e) => (e.art === 'draussen' ? `draussen:${e.weg}` : e.art)) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const erster = Number(process.argv[2] ?? 1), zahl = Number(process.argv[3] ?? 50), von = performance.now();
  const alle = Array.from({ length: zahl }, (_, i) => spiele(erster + i));
  const gruende: Record<string, number> = {}, summe: Record<string, number> = {};
  for (const b of alle) {
    const grund = b.fehler ? 'FEHLER' : b.ergebnis!.grund;
    gruende[grund] = (gruende[grund] ?? 0) + 1;
    for (const [art, n] of Object.entries(b.ereignisse)) summe[art] = (summe[art] ?? 0) + n;
    if (b.fehler) console.log(`Startwert ${b.startwert}: ${b.fehler}`);
  }
  const zeiten = alle.map((b) => b.sekunden);
  if (gruende.FEHLER) process.exitCode = 1;
  console.log(JSON.stringify({ runden: zahl, fehler: gruende.FEHLER ?? 0, kuerzeste: Math.min(...zeiten), laengste: Math.max(...zeiten), takte: Math.round(zeiten.reduce((a, b) => a + b, 0) * TAKT), gruende, summe, rechenzeit: Math.round((performance.now() - von) / 1000) }));
}
