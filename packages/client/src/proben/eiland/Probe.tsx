/**
 * Schaukasten von Eiland (`screens/Eiland.tsx`, Bauteil `Karte`).
 *
 * Eine Karte gibt es nur mit Tisch, und den kann die Sichtprobe weder
 * aufmachen noch bespielen. Deshalb zeichnet diese Seite die ECHTE Karte des
 * Bildschirms mit einer festen Sicht: 10 × 10 mit See, Bergen, einem Fluss
 * mit Bruecke, zwei Gebieten und zwei Haeusern, mitten in Runde 7.
 *
 *   sitz    0 · 1 — als Sitz 1 steht die Karte gedreht (eigene Ecke unten links)
 *   frist   Sekunden bis zum Rundenende (Vorgabe 40; 6 zeigt den roten Ring)
 *   bereit  gegner · ich · beide — wer schon abgegeben hat
 *
 * Aufruf: `npx vite --port 5199` in packages/client, dann
 * http://localhost:5199/eiland-schaukasten.html?frist=6
 *
 * Die Namen sind Daten, keine Oberflaechentexte.
 */

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import '../../styles.css';
import type { EilandSicht, EilandSichtNeu } from '../../minispiele/eiland/sicht';
import { Karte } from '../../screens/Eiland';

const suche = new URLSearchParams(location.search);
const sitz = suche.get('sitz') === '1' ? 1 : 0;
const fristS = Number(suche.get('frist') ?? '40');
const bereitWahl = suche.get('bereit') ?? 'gegner';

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
for (let z = 6; z < 10; z++) for (let s = 0; s < 4; s++) if (gelaende[at(z, s)] === 0) besitzer[at(z, s)] = 0;
for (let z = 0; z < 3; z++) for (let s = 7; s < 10; s++) if (gelaende[at(z, s)] === 0) besitzer[at(z, s)] = 1;
besitzer[at(2, 6)] = 1;
ornament[at(4, 5)] = 0;
ornament[at(6, 7)] = 1;
bauwerk[at(8, 1)] = 0;
bauwerk[at(1, 8)] = 1;

const waehlbar: number[] = [];
for (let p = 0; p < S * S; p++) {
  if (besitzer[p] !== null || gelaende[p] === 1 || gelaende[p] === 2) continue;
  const z = Math.floor(p / S);
  const s = p % S;
  const nb = [at(z - 1, s), at(z + 1, s), z >= 0 && s > 0 ? at(z, s - 1) : -1, s < S - 1 ? at(z, s + 1) : -1];
  if (nb.some((n) => n >= 0 && n < S * S && besitzer[n] === sitz)) waehlbar.push(p);
}

const sicht: EilandSicht & EilandSichtNeu = {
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
  runde: 7,
  letzte: null,
  fertig: false,
  sieger: null,
  leftSeats: [],
  zuschauer: false,
  flussRichtungen: fluss,
  bruecke,
};
if (sitz === 1) {
  sicht.bereit = { 0: bereitWahl !== 'ich', 1: bereitWahl !== 'gegner' };
}

const sitze = [
  { seat: 0, displayName: 'Niklas', avatarUrl: null, isBot: false, skin: 'skin-tom' },
  { seat: 1, displayName: 'Robin', avatarUrl: null, isBot: false, skin: null },
];
const frist = Date.now() + fristS * 1000;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Karte
      sicht={sicht}
      eigenerSitz={sitz}
      sitze={sitze}
      frist={frist}
      darfPlanen={sicht.bereit[sitz] !== true}
      wartet={false}
      onAbgeben={() => {}}
      onVerlassen={() => {}}
    />
  </StrictMode>,
);
