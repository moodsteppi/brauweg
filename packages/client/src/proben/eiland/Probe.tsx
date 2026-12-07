/**
 * Schaukasten von Eiland (`screens/Eiland.tsx`, Bauteil `Karte`).
 *
 * Eine Karte gibt es nur mit Tisch, und den kann die Sichtprobe weder
 * aufmachen noch bespielen. Deshalb zeichnet diese Seite die ECHTE Karte des
 * Bildschirms mit einer festen Sicht: 10 × 10 mit See, Bergen, einem Fluss
 * mit zwei Bruecken (gerade und am Knick), zwei Gebieten und zwei Haeusern, mitten in Runde 7.
 *
 *   sitz    0 · 1 — als Sitz 1 steht die Karte gedreht (eigene Ecke unten links)
 *   frist   Sekunden bis zum Rundenende (Vorgabe 40; 6 zeigt den roten Ring)
 *   bereit  gegner · ich · beide — wer schon abgegeben hat
 *   schau   1 — nach einer Sekunde kommt eine Aufloesung an (E7)
 *   ende    1 — nach einer Sekunde endet die Partie mit Welle (E2)
 *
 * Aufruf: `npx vite --port 5199` in packages/client, dann
 * http://localhost:5199/eiland-schaukasten.html?frist=6
 *
 * Die Namen sind Daten, keine Oberflaechentexte.
 */

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import '../../styles.css';
import { useEffect, useState } from 'react';

import type { EilandSicht } from '../../minispiele/eiland/sicht';
import { Karte } from '../../screens/Eiland';

const suche = new URLSearchParams(location.search);
const sitz = suche.get('sitz') === '1' ? 1 : 0;
const fristS = Number(suche.get('frist') ?? '40');
const bereitWahl = suche.get('bereit') ?? 'gegner';
const mitSchau = suche.get('schau') === '1';
const mitEnde = suche.get('ende') === '1';

const S = 10;
const at = (z: number, s: number): number => z * S + s;
const gelaende = new Array<number>(S * S).fill(0);
const fluss = new Array<number>(S * S).fill(0);
const bruecke = new Array<boolean>(S * S).fill(false);
const besitzer = new Array<number | null>(S * S).fill(null);
const ornament = new Array<number | null>(S * S).fill(null);
const bauwerk = new Array<number | null>(S * S).fill(null);

for (const [z, s] of [[5, 2], [5, 3], [6, 2], [6, 3], [6, 4], [4, 3]] as const) gelaende[at(z, s)] = 1;
for (const [z, s] of [[2, 2], [2, 3], [7, 7], [8, 7], [1, 4]] as const) gelaende[at(z, s)] = 2;
// Ein Fluss vom oberen Rand bis zum rechten Rand, Bits wie im Modul.
const lauf: [number, number, number][] = [
  [0, 6, 1 | 4],
  [1, 6, 1 | 4],
  [2, 6, 1 | 4],
  [3, 6, 1 | 2],
  [3, 7, 8 | 2],
  [3, 8, 8 | 2],
  [3, 9, 8 | 2],
];
for (const [z, s, b] of lauf) {
  gelaende[at(z, s)] = 3;
  fluss[at(z, s)] = b;
}
bruecke[at(2, 6)] = true;
// Und eine am Knick: Sie muss diagonal von Ufer zu Ufer fuehren.
bruecke[at(3, 6)] = true;
for (let z = 6; z < 10; z++) for (let s = 0; s < 4; s++) if (gelaende[at(z, s)] === 0) besitzer[at(z, s)] = 0;
for (let z = 0; z < 3; z++) for (let s = 7; s < 10; s++) if (gelaende[at(z, s)] === 0) besitzer[at(z, s)] = 1;
besitzer[at(2, 6)] = 1;
ornament[at(4, 5)] = 0;
ornament[at(6, 7)] = 1;
bauwerk[at(8, 1)] = 0;
bauwerk[at(1, 8)] = 1;

const gegnerVon = sitz === 0 ? 1 : 0;
const nachbarn = (p: number): number[] => {
  const z = Math.floor(p / S);
  const s = p % S;
  return [z > 0 ? p - S : -1, z < S - 1 ? p + S : -1, s > 0 ? p - 1 : -1, s < S - 1 ? p + 1 : -1].filter((n) => n >= 0);
};
// Die Startecken sind befestigt (Stufe 2), wie im Modul; der Rest Stufe 1.
const stufe: number[] = besitzer.map((b) => (b === null ? 0 : 1));
for (const p of [at(9, 0), at(9, 1), at(8, 0), at(0, 9), at(0, 8), at(1, 9)]) stufe[p] = 2;
const umkaempft = new Array<boolean>(S * S).fill(false);
umkaempft[at(5, 5)] = true;
umkaempft[at(5, 6)] = true;
// Ein vorgeschobener Posten des Gegners, den man angreifen kann.
besitzer[at(5, 1)] = gegnerVon;
stufe[at(5, 1)] = 1;
const angreifbar: number[] = [];
const verstaerkbar: number[] = [];
for (let p = 0; p < S * S; p++) {
  if (besitzer[p] === sitz && stufe[p] === 1) verstaerkbar.push(p);
  if (besitzer[p] === gegnerVon && stufe[p] === 1 && nachbarn(p).some((n) => besitzer[n] === sitz)) angreifbar.push(p);
}

const waehlbar: number[] = [];
for (let p = 0; p < S * S; p++) {
  if (besitzer[p] !== null || gelaende[p] === 1 || gelaende[p] === 2) continue;
  const z = Math.floor(p / S);
  const s = p % S;
  const nb = [at(z - 1, s), at(z + 1, s), z >= 0 && s > 0 ? at(z, s - 1) : -1, s < S - 1 ? at(z, s + 1) : -1];
  if (nb.some((n) => n >= 0 && n < S * S && besitzer[n] === sitz)) waehlbar.push(p);
}

const preis = new Array<number>(S * S).fill(0);

const sicht: EilandSicht = {
  ich: sitz,
  spalten: S,
  zeilen: S,
  gelaende,
  ornament,
  bauwerk,
  besitzer,
  punkte: { 0: besitzer.filter((b) => b === 0).length, 1: besitzer.filter((b) => b === 1).length },
  gesammelt: { 0: 1, 1: 1 },
  kontingent: { 0: 2, 1: 2 },
  bereit: { 0: bereitWahl !== 'gegner' ? true : false, 1: bereitWahl !== 'ich' },
  wahl: [],
  waehlbar,
  angreifbar,
  verstaerkbar,
  preis,
  stufe,
  umkaempft,
  autoEnde: null,
  autoEndeNeutral: null,
  runde: 7,
  letzte: null,
  fertig: false,
  sieger: null,
  leftSeats: [],
  zuschauer: false,
  flussRichtungen: fluss,
  bruecke,
  bau: new Array<number | null>(S * S).fill(null),
  kette: {},
};
for (const p of waehlbar) preis[p] = gelaende[p] === 3 && !bruecke[p] ? 2 : 1;
for (const p of angreifbar) preis[p] = bruecke[p] ? 1 : 2;
for (const p of verstaerkbar) preis[p] = 2;
if (sitz === 1) {
  sicht.bereit = { 0: bereitWahl !== 'ich', 1: bereitWahl !== 'gegner' };
}

const sitze = [
  { seat: 0, displayName: 'Niklas', avatarUrl: null, isBot: false, skin: 'skin-astronaut' },
  { seat: 1, displayName: 'Robin', avatarUrl: null, isBot: false, skin: null },
];
const frist = Date.now() + fristS * 1000;

/**
 * Reicht nach einer Sekunde eine neue Sicht nach — so wie der Server nach
 * der Aufloesung. Die Werte sind ausgedacht, die Darstellung ist die echte.
 */
function Huelle(): React.JSX.Element {
  const [jetzt, setJetzt] = useState<EilandSicht>(sicht);
  useEffect(() => {
    if (!mitSchau && !mitEnde) return;
    const w = window.setTimeout(() => {
      const neu: EilandSicht = structuredClone(sicht);
      neu.runde = 8;
      if (mitSchau) {
        const [a, b, c] = waehlbar;
        const posten = angreifbar[0] ?? at(5, 1);
        const felder: NonNullable<EilandSicht['letzte']>['felder'] = [];
        if (a !== undefined) {
          felder.push({ platz: a, gebote: { [sitz]: 1 }, ergebnis: 'eingenommen', vorher: { besitzer: null, stufe: 0, umkaempft: false }, nachher: { besitzer: sitz, stufe: 1, umkaempft: false }, kettenbruch: [] });
          neu.besitzer[a] = sitz;
          neu.stufe[a] = 1;
        }
        if (b !== undefined) {
          felder.push({ platz: b, gebote: { [sitz]: 1, [gegnerVon]: 1 }, ergebnis: 'umkaempft', vorher: { besitzer: null, stufe: 0, umkaempft: false }, nachher: { besitzer: null, stufe: 0, umkaempft: true }, kettenbruch: [] });
          neu.umkaempft[b] = true;
        }
        felder.push({ platz: posten, gebote: { [sitz]: 3, [gegnerVon]: 1 }, ergebnis: 'erobert', vorher: { besitzer: gegnerVon, stufe: 1, umkaempft: false }, nachher: { besitzer: sitz, stufe: 1, umkaempft: false }, kettenbruch: [] });
        neu.besitzer[posten] = sitz;
        const v = verstaerkbar[0];
        if (v !== undefined) {
          felder.push({ platz: v, gebote: { [sitz]: 2 }, ergebnis: 'verstaerkt', vorher: { besitzer: sitz, stufe: 1, umkaempft: false }, nachher: { besitzer: sitz, stufe: 2, umkaempft: false }, kettenbruch: [] });
          neu.stufe[v] = 2;
        }
        const w2 = verstaerkbar[3];
        if (w2 !== undefined) {
          felder.push({ platz: w2, gebote: { [sitz]: 2, [gegnerVon]: 1 }, ergebnis: 'gebrochen', vorher: { besitzer: sitz, stufe: 1, umkaempft: false }, nachher: { besitzer: sitz, stufe: 1, umkaempft: false }, kettenbruch: [] });
        }
        void c;
        felder.sort((x, y) => x.platz - y.platz);
        neu.letzte = { runde: 7, felder, kaempfe: [], reserve: {}, genommen: {}, verfallen: {}, ornamente: {} };
      }
      if (mitEnde) {
        neu.fertig = true;
        neu.sieger = sitz;
        const auto: { platz: number; sitz: number; welle: number }[] = [];
        const gesehen = new Set<number>();
        let rand = neu.besitzer.flatMap((b, p) => (b === sitz ? [p] : []));
        for (let welle = 1; rand.length > 0 && welle < 30; welle++) {
          const naechster: number[] = [];
          for (const p of rand) for (const n of nachbarn(p)) {
            if (gesehen.has(n) || neu.besitzer[n] !== null || gelaende[n] === 1 || gelaende[n] === 2) continue;
            if (Math.floor(n / S) < 4) continue;
            gesehen.add(n);
            naechster.push(n);
            auto.push({ platz: n, sitz, welle });
          }
          rand = naechster;
        }
        for (const f of auto) neu.besitzer[f.platz] = f.sitz;
        neu.autoEnde = auto;
        neu.autoEndeNeutral = neu.besitzer.flatMap((b, p) => (b === null && gelaende[p] !== 1 && gelaende[p] !== 2 ? [p] : []));
      }
      setJetzt(neu);
    }, 1000);
    return () => window.clearTimeout(w);
  }, []);
  return (
    <Karte
      sicht={jetzt}
      eigenerSitz={sitz}
      sitze={sitze}
      frist={mitEnde ? null : frist}
      darfPlanen={jetzt.bereit[sitz] !== true && !jetzt.fertig}
      wartet={false}
      onAbgeben={() => {}}
      onVerlassen={() => {}}
    />
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Huelle />
  </StrictMode>,
);
