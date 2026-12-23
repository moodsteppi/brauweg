/**
 * Kein Test, sondern eine Messung: node dist/test/wege-simulation.js [Läufe] [becherTempo] [anlauf] [schreck]
 * Die letzten drei setzen die Werte aus werte.ts nur für diese Messung außer Kraft.
 *
 * Wie fair ist der Becher, und was kostet jeder Weg? Beide Seiten spielen über handeln() und kennen nur ihre
 * Sicht, und beide reagieren so träge wie ein Mensch. Die Zahlen gelten für diese einfachen Spieler; sie
 * zeigen, ob sich Ausweichen, Deckung und Ablenken lohnen, nicht, wie gut echte Leute sind.
 */
import { TISCH } from '../src/haus.js';
import type { Runde } from '../src/runde.js';
import type { Punkt, Sicht } from '../src/typen.js';
import { aufDenTisch } from '../src/welt.js';
import { DT, MENSCH, PAKET_WEG, TAKT, TISCHFLUCHT, TUNNEL_WEG } from '../src/werte.js';
import { zufallAus } from '../src/zufall.js';
import { runde, takte } from './hilfe.js';
import { springe } from './wege-hilfe.js';

type Art = 'geradeaus' | 'weicht aus' | 'mit Deckung' | 'mit Ablenkung';
/** Reaktion des Alien; die der Menschen streut je Lauf zwischen 0,25 und 0,5 s, Netzlaufzeit inbegriffen. */
const REAKTION = Math.round(0.25 * TAKT);
const FEHLER = 0.35;

const RICHTUNGEN: Punkt[] = Array.from({ length: 16 }, (_, i) => ({ x: Math.sin((i / 16) * Math.PI * 2), z: Math.cos((i / 16) * Math.PI * 2) }));
const zu = (von: Punkt, nach: Punkt): Punkt => { const d = Math.hypot(nach.x - von.x, nach.z - von.z) || 1; return { x: (nach.x - von.x) / d, z: (nach.z - von.z) / d }; };

/**
 * `bereit`: Das Alien hat Klettern oder Abholzeit gesehen, und die Hand wartet schon über dem Ausgang.
 * Sonst ist sie irgendwo über dem Haus, und es bemerkt die Figur erst nach einem Augenblick (Tunnel).
 */
function lauf(startwert: number, art: Art, start: Punkt, bereit: boolean): { frei: boolean; dauer: number; schlaege: number } {
  const r: Runde = runde(2, startwert), zufall = zufallAus(startwert);
  springe(r, 'tag', 3);
  const f = r.welt.menschen[0]!;
  aufDenTisch(r.welt, f, start);
  const hand = bereit ? { x: start.x, y: 5, z: start.z } : { x: zufall() * 18, y: 5, z: zufall() * 5 };
  Object.assign(r.welt.alien, { hand, handZiel: { ...hand }, blick: { x: hand.x, z: hand.z }, blickZiel: { x: hand.x, z: hand.z } });
  const traege = 5 + Math.floor(zufall() * 6);
  // Wer im Haus hilft, trifft den Augenblick nicht genau, sondern stampft irgendwann in den ersten zwei Sekunden.
  const stampft = 5 + Math.floor(zufall() * 2 * TAKT);
  const bilder: Sicht[] = [];
  const merkt = bereit ? 0 : Math.round((0.4 + zufall() * 0.8) * TAKT);
  // Bei Deckung erst zur Tasse, dort den nächsten Schlag abwarten, dann zur Kante.
  let punkte: Punkt[] = art === 'mit Deckung' ? [{ x: -6.8, z: 5.5 }] : [];
  let schlaege = 0, unten = false, takt = 0;
  for (; takt < 62 * TAKT && f.ort === 'tisch'; takt++) {
    bilder.push(r.sichtFuer(0));
    const alt = bilder.at(-1 - REAKTION), davor = bilder.at(-5 - REAKTION);
    const b = r.welt.alien.becher;
    if (b?.unten && !unten) schlaege++;
    unten = b?.unten ?? false;

    if (takt >= merkt + REAKTION && alt && davor) {
      const p = alt.menschen.find((m) => m.id === f.id), q = davor.menschen.find((m) => m.id === f.id);
      if (p && q) {
        const v = { x: (p.x - q.x) / (4 * DT), z: (p.z - q.z) / (4 * DT) };
        const zeit = REAKTION * DT + TISCHFLUCHT.anlauf + (b ? Math.hypot(b.x - p.x, b.z - p.z) / TISCHFLUCHT.becherTempo : 0.3);
        const ziel = { x: p.x + v.x * zeit + (zufall() - 0.5) * 2 * FEHLER, z: p.z + v.z * zeit + (zufall() - 0.5) * 2 * FEHLER };
        r.handeln(0, { art: 'blick', x: p.x, z: p.z });
        const nah = b !== null && !b.unten && Math.hypot(b.x - ziel.x, b.z - ziel.z) < 0.8 && !p.unscharf;
        r.handeln(0, { art: 'becher', ...ziel, unten: nah });
      }
    }

    const kante = [{ x: TISCH.x0, z: f.z }, { x: f.x, z: TISCH.z0 }, { x: TISCH.x1, z: f.z }]
      .sort((m, n) => Math.hypot(m.x - f.x, m.z - f.z) - Math.hypot(n.x - f.x, n.z - f.z))[0]!;
    if (punkte[0] && Math.hypot(punkte[0].x - f.x, punkte[0].z - f.z) < 0.3 && b?.unten) punkte = [];
    let richtung = zu(f, punkte[0] ?? kante);
    if (punkte[0] && Math.hypot(punkte[0].x - f.x, punkte[0].z - f.z) < 0.15) richtung = { x: 0, z: 0 };
    const gesehen = bilder.at(-1 - traege);
    const teil = gesehen?.teile['tischflucht'] as { stand?: string } | undefined;
    const schatten = teil?.stand === 'faellt' ? gesehen!.alien.becher : null;
    if (art !== 'geradeaus' && schatten && !b?.unten) {
      const rest = 0.3, r2 = MENSCH.tempoTisch * rest;
      const nach = (d: Punkt): number => Math.hypot(f.x + d.x * r2 - schatten.x, f.z + d.z * r2 - schatten.z);
      if (nach(richtung) < 0.9) richtung = [...RICHTUNGEN].sort((m, n) => nach(n) - nach(m))[0]!;
    }
    r.handeln(1, { art: 'laufen', ...richtung });
    if (art === 'mit Ablenkung' && b && takt >= stampft && (takt - stampft) % (TISCHFLUCHT.schreckPause * TAKT + 1) === 0) r.handeln(2, { art: 'zeichen', zeichen: 'hierher' });
    r.schritt();
  }
  return { frei: f.ort === 'frei', dauer: takt * DT, schlaege };
}

const laeufe = Number(process.argv[2] ?? 200);
Object.assign(TISCHFLUCHT, { becherTempo: Number(process.argv[3] ?? TISCHFLUCHT.becherTempo), anlauf: Number(process.argv[4] ?? TISCHFLUCHT.anlauf), schreck: Number(process.argv[5] ?? TISCHFLUCHT.schreck) });
const breite = 18;
const orte: [string, Punkt][] = [
  ['links (Turm, Tunnel)', { x: -TUNNEL_WEG.hinaus, z: 2.5 }], ['rechts (Turm, Tunnel)', { x: breite + TUNNEL_WEG.hinaus, z: 0.5 }], ['Kiste', { ...PAKET_WEG.ablage }],
];
console.log(`Tischflucht, ${laeufe} Läufe je Zeile, Becher ${TISCHFLUCHT.becherTempo} m/s, Anlauf ${TISCHFLUCHT.anlauf} s, Reaktion Alien ${REAKTION * DT} s, Menschen 0.25 bis 0.5 s, Zielfehler ±${FEHLER} m, Tag 3`);
for (const bereit of [false, true]) for (const [name, start] of orte) {
  console.log(`  ${name}, Alien ${bereit ? 'vorbereitet' : 'überrascht'}`);
  for (const art of ['geradeaus', 'weicht aus', 'mit Deckung', 'mit Ablenkung'] as const) {
    if (art === 'mit Deckung' && start.x > 0) continue;
    const e = Array.from({ length: laeufe }, (_, i) => lauf(1000 + i, art, start, bereit));
    const mittel = (w: (x: (typeof e)[number]) => number): string => (e.reduce((s, x) => s + w(x), 0) / e.length).toFixed(1);
    console.log(`    ${art.padEnd(14)} entkommen ${String(Math.round((e.filter((x) => x.frei).length / e.length) * 100)).padStart(3)} %  draußen ${mittel((x) => x.dauer)} s  Schläge ${mittel((x) => x.schlaege)}`);
  }
}

console.log('Tunnel: gegrabene Nachtsekunden bis fertig, lautestes Geräusch, Nächte');
for (const menschen of [1, 2, 3] as const) {
  for (let graeber = 1; graeber <= menschen; graeber++) {
    const r = runde(menschen);
    takte(r, 1);
    let sekunden = 0, naechte = 0, laut = 0;
    for (const tag of [1, 2, 3] as const) {
      if (r.welt.wege.tunnel[0]?.fertig) break;
      springe(r, 'nacht', tag);
      naechte++;
      for (let i = 0; i < graeber; i++) {
        const f = r.welt.menschen[i]!;
        Object.assign(f, { x: 1.7, z: 1.1 + [0, 0.3, -0.3][i]!, material: ['loeffel'] });
        r.handeln(f.sitz, { art: 'halten', an: true });
      }
      for (let t = 0; t < 39 * TAKT && r.welt.menschen.some((f) => f.zustand === 'graebt'); t++) {
        r.schritt();
        sekunden += DT;
        laut = Math.max(laut, ...r.welt.laerm.geraeusche.filter((g) => g.art === 'graben').map((g) => g.staerke));
      }
    }
    console.log(`  Runde mit ${menschen}, ${graeber} graben: ${sekunden.toFixed(1)} s in ${naechte} Nächten, Stärke ${laut.toFixed(2)}${r.welt.wege.tunnel[0]?.fertig ? '' : '  NICHT FERTIG'}`);
  }
}
