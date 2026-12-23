/**
 * Kein Test, sondern eine Messung: node dist/test/mensch-simulation.js [Runden]
 *
 * Wie schnell zieht sich was, was weckt das Alien, und was passiert, wenn drei wilde Spieler eine ganze Runde lang
 * auf alles drücken? Graben wird nur als Geräusch nachgestellt (tunnel.ts gehört nicht hierher), mit denselben
 * Abständen und Stärken wie dort. Die wilden Spieler zeigen Fehler, nicht Spielgefühl.
 */
import { innenwaende, moebelHindernisse } from '../src/haus.js';
import { abstand } from '../src/moebel.js';
import type { Runde } from '../src/runde.js';
import type { Aktion, Moebel, MoebelArt } from '../src/typen.js';
import { stelleMoebel } from '../src/welt.js';
import { DT, MENSCH, TAKT, TUNNEL, ZEITEN } from '../src/werte.js';
import { zufallAus } from '../src/zufall.js';
import { runde, takte } from './hilfe.js';

const zeile = (name: string, wert: string): void => console.log(`  ${name.padEnd(52)}${wert}`);

function leer(menschen: 1 | 2 | 3, nachts: boolean): Runde {
  const r = runde(menschen);
  takte(r, 1);
  r.welt.moebel = [];
  r.welt.zimmer = 3;
  Object.assign(r.welt.uhr, nachts ? { tag: 3, seit: ZEITEN.tag, dauer: ZEITEN.tag } : { tag: 3, dauer: 1000 });
  takte(r, 2);
  // Die Nacht für die Messung verlängern: Gefragt ist, wann etwas weckt, nicht, ob es vorher Morgen wird.
  if (nachts) r.welt.uhr.dauer = 1000;
  return r;
}
const stell = (r: Runde, art: MoebelArt, x: number, z: number): Moebel => stelleMoebel(r.welt, art, x, z);

/** Zieht ein Möbel im Zimmer hin und her. Gibt Tempo und Zeit bis zum Wecken zurück. */
function ziehen(art: MoebelArt, leute: 1 | 2, wie: { teppich?: boolean; kraft?: boolean; tv?: boolean; zimmer?: 1 | 2 }): { tempo: number; geweckt: number | null; weg: number } {
  const r = leer(2, true), mitte = wie.zimmer === 1 ? 3 : 9;
  if (wie.teppich) stell(r, 'teppich', mitte - 1, 1.2);
  const m = stell(r, art, mitte - 1, 1.2);
  if (wie.tv) stell(r, 'fernseher', mitte, 4.7).an = true;
  r.welt.menschen.forEach((f, i) => {
    Object.assign(f, i < leute ? { x: m.x - 0.4 + i * 0.8, z: 2, winkel: Math.PI } : { x: 17, z: 4.5 });
    if (wie.kraft) f.kraftBis = 1e6;
    if (i < leute) r.handeln(i + 1, { art: 'halten', an: true });
  });
  let weg = 0, richtung = 1, tempo = 0;
  for (let t = 1; t <= 60 * TAKT; t++) {
    for (let i = 0; i < leute; i++) r.handeln(i + 1, { art: 'laufen', x: richtung, z: 0 });
    const vorher = m.x;
    r.schritt();
    weg += Math.abs(m.x - vorher);
    if (t === TAKT) tempo = weg;
    if (richtung === 1 ? m.x > mitte + 1 : m.x < mitte - 1) richtung = -richtung;
    if (r.welt.alien.wachBis > r.welt.zeit) return { tempo, geweckt: t * DT, weg };
  }
  return { tempo, geweckt: null, weg };
}

/** Ein gleichbleibender Lärm; Sekunden bis zum Wecken oder null. */
function weckt(menschen: 1 | 2 | 3, je: (r: Runde, t: number) => void, vorher: (r: Runde) => void = () => undefined): number | null {
  const r = leer(menschen, true);
  vorher(r);
  for (let t = 1; t <= 60 * TAKT; t++) {
    je(r, t);
    r.schritt();
    if (r.welt.alien.wachBis > r.welt.zeit) return t * DT;
  }
  return null;
}
const s = (v: number | null): string => (v === null ? 'weckt in 60 s nicht' : `weckt nach ${v.toFixed(1)} s`);

console.log('Ziehen, nachts in der Hausmitte:');
for (const [name, art, leute, wie] of [
  ['Tisch, allein', 'tisch', 1, {}], ['Tisch, allein, auf Teppich', 'tisch', 1, { teppich: true }], ['Tisch, allein, neben Fernseher', 'tisch', 1, { tv: true }],
  ['Tisch, allein, im linken Zimmer', 'tisch', 1, { zimmer: 1 }], ['Tisch, zu zweit', 'tisch', 2, {}], ['Tisch, allein, mit Kraft', 'tisch', 1, { kraft: true }],
  ['Sofa, allein', 'sofa', 1, {}], ['Sofa, allein, auf Teppich', 'sofa', 1, { teppich: true }], ['Sofa, zu zweit', 'sofa', 2, {}],
  ['Sofa, zu zweit, mit Kraft', 'sofa', 2, { kraft: true }], ['Sofa, zu zweit, auf Teppich', 'sofa', 2, { teppich: true }],
] as const) {
  const e = ziehen(art, leute, wie);
  zeile(name, `${e.tempo.toFixed(2)} m/s, ${s(e.geweckt)}${e.geweckt === null ? '' : ` (${e.weg.toFixed(1)} m)`}`);
}

console.log('Anderer Lärm, nachts:');
const rennen = (leute: number, tempo: number) => (r: Runde, t: number): void => {
  for (let i = 0; i < leute; i++) r.handeln(i + 1, { art: 'laufen', x: Math.floor(t / 30) % 2 ? tempo : -tempo, z: 0 });
};
const mitte = (r: Runde): void => r.welt.menschen.forEach((f, i) => Object.assign(f, { x: 9, z: 1 + i }));
for (const n of [1, 2, 3] as const) zeile(`${n} Figur(en) rennen durchgehend`, s(weckt(n, rennen(n, 1), mitte)));
zeile('3 Figuren gehen mit halbem Tempo', s(weckt(3, rennen(3, 0.5), mitte)));
let nr = 1e6;
const graben = (x: number, faktor: number) => (r: Runde, t: number): void => {
  if (t % Math.round(1.5 * TAKT) === 0) r.welt.laerm.geraeusche.push({ id: nr++, art: 'graben', x, z: 1.2, staerke: TUNNEL.lautstaerke * faktor, um: r.welt.zeit, von: 0 });
};
const tv = (r: Runde): void => { stell(r, 'fernseher', 1.5, 4.5).an = true; };
zeile('Graben unter dem Bett (links), allein', s(weckt(1, graben(0.8, 1))));
zeile('Graben unter dem Bett (links), zu zweit', s(weckt(1, graben(0.8, 1.8))));
zeile('Graben unter dem Bett (links), zu zweit, mit Fernseher', s(weckt(1, graben(0.8, 1.8), tv)));
zeile('Graben unter dem Bett (links), zu dritt', s(weckt(1, graben(0.8, 2.6))));
zeile('Graben in der Hausmitte, allein', s(weckt(1, graben(9, 1))));
zeile('Wecker klingelt im linken Zimmer', s(weckt(1, () => undefined, (r) => { stell(r, 'wecker', 3, 2.5).klingeltUm = r.welt.zeit; })));
zeile('Fernseher läuft nur', s(weckt(1, () => undefined, tv)));

const runden = Number(process.argv[2] ?? 8);
const summe = { takte: 0, ms: 0, flackern: 0, takteOhneEingabe: 0, spruenge: 0, tiefste: 0, geweckt: 0, taten: new Map<string, number>() };
for (let startwert = 1; startwert <= runden; startwert++) {
  const r = runde(3, startwert), zufall = zufallAus(startwert + 500);
  for (const [art, x, z] of [['sofa', 3.6, 0.8], ['decke', 1.8, 2.9], ['suppe', 4.6, 3.4], ['ball', 2.4, 4.4], ['wecker', 5.4, 4.4], ['fernseher', 5, 1.6], ['teppich', 3.4, 2.4]] as const) stell(r, art, x, z);
  let wach = 0;
  const letzte: { name: string; takt: number }[][] = [[], [], []];
  const ruhe = [0, 0, 0];
  while (!r.vorbei) {
    for (let nummer = 1; nummer <= 3; nummer++) {
      const w = zufall();
      const aktion: Aktion | null = w < 0.04 ? { art: 'laufen', x: zufall() < 0.3 ? 0 : zufall() * 2 - 1, z: zufall() < 0.3 ? 0 : zufall() * 2 - 1 }
        : w < 0.055 ? { art: 'benutzen' } : w < 0.075 ? { art: 'halten', an: zufall() < 0.7 } : null;
      if (aktion) { r.handeln(nummer, aktion); ruhe[nummer - 1] = 0; } else ruhe[nummer - 1]!++;
    }
    const vorher = r.welt.menschen.map((f) => ({ x: f.x, z: f.z, drin: f.versteckIn, tempo: f.tempo }));
    const seit = performance.now();
    r.schritt();
    for (let sitz = 0; sitz < 4; sitz++) r.sichtFuer(sitz, r.letztesEreignis);
    summe.ms += performance.now() - seit;
    summe.takte++;
    if (r.welt.alien.wachBis > wach) { summe.geweckt++; wach = r.welt.alien.wachBis; }
    const { knopf } = r.sichtFuer(1).teile['handeln-mensch'] as unknown as { knopf: Record<string, { tippen: string | null; zielTippen: number | null; zielHalten: number | null }> };
    const feste = [...moebelHindernisse(r.welt.moebel), ...innenwaende(r.welt.zimmer)];
    r.welt.menschen.forEach((f, i) => {
      const k = knopf[f.id]!, name = `${k.zielTippen}/${k.zielHalten}`;
      if (k.tippen) summe.taten.set(k.tippen, (summe.taten.get(k.tippen) ?? 0) + 1);
      // Flackern heißt: A, B und wieder A binnen einer Sekunde, ohne dass die Figur etwas gedrückt hat. Ein
      // einzelner Wechsel ist richtig, wenn jemand anders das Ziel wegträgt.
      const reihe = letzte[i]!;
      if (ruhe[i]! < 5) reihe.length = 0; else summe.takteOhneEingabe++;
      if (reihe.at(-1)?.name !== name) {
        if (reihe.at(-2)?.name === name && r.welt.takt - reihe.at(-1)!.takt < TAKT) summe.flackern++;
        reihe.push({ name, takt: r.welt.takt });
      }
      if (f.versteckIn === null && vorher[i]!.drin === null && f.ort === 'haus') {
        if (Math.hypot(f.x - vorher[i]!.x, f.z - vorher[i]!.z) > 0.3) summe.spruenge++;
        for (const h of feste) summe.tiefste = Math.max(summe.tiefste, MENSCH.radius - abstand(f, h));
      }
    });
  }
}
console.log(`Drei wilde Spieler, ${runden} ganze Runden (${summe.takte} Takte):`);
zeile('Takt samt vier Sichten', `${(summe.ms / summe.takte).toFixed(3)} ms`);
zeile('Knopf springt hin und wieder zurück (unter 1 s)', `${summe.flackern} in ${summe.takteOhneEingabe} Figurentakten`);
zeile('Tiefste Überlappung einer Figur mit Möbel oder Wand', `${(summe.tiefste * 100).toFixed(1)} cm`);
zeile('Sprünge über 30 cm (Notausgang, Zurechtrücken)', `${summe.spruenge}`);
zeile('Geweckt', `${(summe.geweckt / runden).toFixed(1)}-mal je Runde`);
zeile('Angebote beim Tippen', [...summe.taten].sort((a, b) => b[1] - a[1]).map(([t, n]) => `${t} ${n}`).join(', '));
