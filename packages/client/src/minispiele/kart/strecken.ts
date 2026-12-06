/**
 * Die Strecken des Pinguin-Kartrennens.
 *
 * Bauregeln (Recherche zu Kart-Strecken, 06.12.2026, siehe docs/KART-PLAN.md):
 * - Lesbar: Man sieht immer, wo es weitergeht. Was nach Straße aussieht, ist Straße.
 * - Rhythmus: Gerade, Kurve, Ereignis im Wechsel. Kurze Kurven für Stufe 1, lange Kehren und die Wendel für Stufe 3.
 * - Abkürzungen sparen etwa 1 s und sind schwerer als der Normalweg.
 * - Hindernisse laufen im festen Takt und kündigen sich an. Ein Treffer kostet etwas, wirft aber nie ganz raus.
 * - Pflichtsprünge schafft jeder; wer gut fliegt, holt im Gleitflug über den Aufwind Zeit heraus.
 */

import type { Streckenplan, Stuetze } from './strecke';

/** Punkte einer Wendel: Mittelpunkt, Halbmesser, Winkel von/bis in Grad, Höhe von/bis. */
function wendel(cx: number, cz: number, r: number, von: number, bis: number, y0: number, y1: number, schritt: number, extra: Partial<Stuetze> = {}): Stuetze[] {
  const out: Stuetze[] = [];
  const n = Math.round(Math.abs(bis - von) / schritt);
  for (let i = 0; i <= n; i += 1) {
    const w = ((von + ((bis - von) * i) / n) * Math.PI) / 180;
    out.push({ x: cx + r * Math.cos(w), z: cz + r * Math.sin(w), y: y0 + ((y1 - y0) * i) / n, ...(i === 0 ? extra : {}) });
  }
  return out;
}

/*
 * Burghof-Ring (Neubau, 06.12.2026). Rund 1.450 Einheiten, bei Höchstfahrt gut
 * 55–60 Sekunden je Runde (Robin: 3 Runden à ~60 s).
 *
 * Marktplatz (Start) → Gassen-Schikane → bergauf zum Torhaus (Fallgitter,
 * rollende Fässer) → Burghof (lange Linkskehre) → Halle (Tunnel) → Turm-Wendel
 * hinauf (360°, steil geneigt — die Drift-Stelle für Lila) → Wehrgang → über
 * die Gleitrampe hinaus über den Burgsee → Felder mit Haarnadel und der
 * Abkürzung durch die Scheune, Heuwagen kreuzen → Zugbrücke → Ziel.
 */
const SPIRALE = wendel(105, -285, 30, 90, 450, 6.5, 18, 30, { art: 'bruecke', breite: 11, neigung: 0.14 });

// Indizes, damit Orte unten lesbar bleiben.
const I = {
  start: 0,
  gasse: 2,
  hang: 6,
  tor: 8,
  hof: 10,
  halle: 13,
  wendel: 15,
  wehrgang: 15 + SPIRALE.length,
} as const;
const W = I.wehrgang;

export const BURGHOF_RING: Streckenplan = {
  kennung: 'burghof',
  name: 'Burghof-Ring',
  breite: 16,
  runden: 3,
  wasser: 0.05,
  seen: [
    // Burgsee westlich der Burg: Unter dem Gleitflug ist überall Wasser.
    [
      { x: 34, z: -335 },
      { x: 34, z: -205 },
      { x: -10, z: -184 },
      { x: -50, z: -188 },
      { x: -86, z: -206 },
      { x: -92, z: -245 },
      { x: -70, z: -305 },
      { x: -20, z: -340 },
    ],
    // Der Fluss vom See nach Süden, unter der Zugbrücke durch.
    [
      { x: -66, z: -196 },
      { x: -32, z: -192 },
      { x: -30, z: 90 },
      { x: -64, z: 90 },
    ],
  ],
  punkte: [
    // Marktplatz mit Start/Ziel
    { x: 0, z: 0, y: 0, breite: 16, art: 'platz' },
    { x: 68, z: 0 },
    // Gassen-Schikane zwischen den Fachwerkhäusern
    { x: 120, z: -5, breite: 12, art: 'gasse' },
    { x: 150, z: 10 },
    { x: 183, z: 9, y: 0.5 },
    { x: 213, z: -12, y: 1 },
    // Bergauf zum Tor (rollende Fässer kommen entgegen)
    { x: 237, z: -52, y: 3, breite: 13, art: 'feld' },
    { x: 247, z: -93, y: 5.5, breite: 12 },
    // Torhaus mit Fallgitter
    { x: 249, z: -120, y: 6, breite: 11, art: 'tunnel' },
    { x: 249, z: -147, y: 6 },
    // Burghof: weite Linkskehre um den Brunnen
    { x: 243, z: -183, breite: 18, art: 'platz' },
    { x: 222, z: -213 },
    { x: 189, z: -228 },
    // Rittersaal
    { x: 158, z: -237, breite: 12, art: 'tunnel' },
    { x: 132, z: -243 },
    // Turm-Wendel, 360° hinauf
    ...SPIRALE,
    // Wehrgang auf der Burgmauer
    { x: 75, z: -255, y: 18, breite: 10, art: 'mauer', neigung: 0 },
    { x: 35, z: -255, y: 18 },
    // Gleitflug über den Burgsee
    { x: 20, z: -254, y: 17, breite: 22, art: 'gleiter' },
    { x: -20, z: -245, y: 12 },
    { x: -65, z: -232, y: 6 },
    // Landung auf den Feldern, Kehre links (die Abkürzung zweigt geradeaus ab)
    { x: -95, z: -222, y: 2, breite: 14, art: 'weg' },
    { x: -122, z: -200, y: 1 },
    { x: -143, z: -182, y: 0.6 },
    { x: -150, z: -158, y: 0.4 },
    { x: -132, z: -138, y: 0 },
    { x: -104, z: -128 },
    { x: -80, z: -118 },
    { x: -78, z: -94 },
    { x: -108, z: -74 },
    { x: -138, z: -60 },
    { x: -143, z: -36 },
    { x: -124, z: -14 },
    // Zugbrücke über den Fluss
    { x: -92, z: -8, y: 1.6, breite: 11, art: 'bruecke' },
    { x: -55, z: -4, y: 2.2 },
    { x: -20, z: -1, y: 0.6, breite: 16, art: 'platz' },
  ],
  turbos: [
    { bei: 0.55, quer: 0 },
    { bei: I.hof + 2.4, quer: -3 },
    { bei: W + 0.5, quer: 0 },
    { bei: W + 9.5, quer: 2.5 },
    { bei: W + 16.4, quer: 0 },
  ],
  wuerfel: [{ bei: 2.6 }, { bei: I.hof + 0.6 }, { bei: W + 6.3 }, { bei: W + 10.5 }, { bei: W + 18.3 }],
  schanzen: [
    // Die Gleitrampe am Ende des Wehrgangs.
    { bei: W + 1.85, quer: 0, kraft: 1.5 },
    // Kleine Kuppe auf dem Feldweg.
    { bei: W + 12.5, quer: 0, kraft: 0.9 },
  ],
  aufwinde: [{ bei: W + 3.3, quer: 0, radius: 7 }],
  nebenwege: [
    {
      // Geradeaus durch die Scheune statt durch die Haarnadel — schmal und dunkel.
      punkte: [
        { x: -150, z: -158, y: 0.4 },
        { x: -156, z: -125, y: 0, art: 'scheune' },
        { x: -158, z: -95, art: 'weg' },
        { x: -157, z: -62 },
        { x: -143, z: -36 },
      ],
      breite: 8,
      art: 'weg',
      von: W + 8,
      bis: W + 15,
      // Heu auf dem Boden: Drinnen geht es langsamer, so spart die Abkürzung nur gut eine Sekunde.
      tempo: 0.8,
    },
  ],
  hindernisse: [
    // Fallgitter im Torhaus: linke und rechte Hälfte abwechselnd.
    { art: 'fallgitter', bei: I.tor + 0.5, quer: -1, takt: 5, versatz: 0 },
    { art: 'fallgitter', bei: I.tor + 0.5, quer: 1, takt: 5, versatz: 2.5 },
    // Fässer rollen den Hang hinunter, den Fahrern entgegen.
    { art: 'fass', bei: I.hang + 0.9, quer: -3, takt: 5, versatz: 0 },
    { art: 'fass', bei: I.hang + 0.9, quer: 3, takt: 5, versatz: 2.5 },
    // Heuwagen kreuzen den Feldweg.
    { art: 'heuwagen', bei: W + 9.6, quer: 0, takt: 9, versatz: 0 },
  ],
};

export const STRECKEN: Record<string, Streckenplan> = { burghof: BURGHOF_RING };
