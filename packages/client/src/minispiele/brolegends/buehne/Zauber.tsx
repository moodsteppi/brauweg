/**
 * BroLegends, Bühne: die Regie der Zauber (Tom, 08.12.2026: „dass die wirklich ihre eigenen Effekte haben und
 * nicht alles so gleich ist … coole Animationen, besondere Sachen, die da fliegen, unterschiedliche Farben“).
 *
 * Die Regie liest die Welt — Ereignisse, Geschosse, Felder, Mauern und die Zustände der Einheiten — und setzt
 * dazu Teilchen, Bodenzeichen und Blitze in den Vorrat (buehne/vorrat.ts). Sie rechnet nichts am Spiel: Was hier
 * steht, ist nur Bild. Darum braucht sie auch keinen eigenen Funk; der Gast sieht dieselbe Welt und dieselben
 * Ereignisse und bekommt dieselben Bilder.
 *
 * Jede Fähigkeit hat ihre Farbe und ihre Form:
 *   Zap – gelbe Blitze vom Himmel · Glutfeld – Flammen, Funkenflug, Rauch · Eisloch – Wasser, Tropfen, Strudel ·
 *   Schneeball – Schneefahne · Flossenhieb – goldene Sichel · Blitz – violett-gelber Strahl · Eiswand –
 *   Kristalle brechen aus dem Boden · Frostschock – blauer Eisring mit Schneeflocken · Maulsperre – violette
 *   Schallwellen · Spiegeleis – glitzernde Scherben · Rutscher – Schneegischt · Riesenbrocken – Einschlag mit
 *   Rissen im Eis · Lawine – rollende Schneewand · Kaiserpinguin – goldene Lichtsäule · Eisharpune – türkise
 *   Spur am Seil · Eiswirbel – Schneesturm, der um den Pinguin kreist.
 * Tier (seit 12.12.2026): Kopfnuss – ein bernsteinfarbener Stoß · Halsschwung – ein Bogen aus Staub · Galopp –
 *   Hufstaub · Stampfer – Risse, Staubwand, und alle heben ab (huepfer.ts).
 * Seit dem Draft mit Elementen (Tom, 14.12.2026) dazu:
 *   Feuer: Feuerball – glühende Kugel mit Rauchfahne · Flammensprung – Funken am Absprung, Feuerring bei der
 *   Landung · Meteor – ein glühender Fels stürzt.
 *   Blitz: Blitzsprung – Zap an der Ankunft · Donnerspeer – gelber Speer mit Funkenspur.
 *   Erde: Felsspalt – ein Riss mit Staub · Wurzelgriff – Ranken schnappen zu · Steinhaut – Steinplatten
 *   schließen sich · Treibsand – ein Sandstrudel.
 *   Eis: Frosthand friert ein – ein Frostring. Engel des Lebens – goldenes Licht.
 * Seit der Wirkzeit (Tom, 18.12.2026) holt jede Fähigkeit sichtbar aus, bevor sie wirkt: Das Sammeln der Funken
 *   steht in aufbau.ts, die Ansage am Boden in Ansagen.tsx; hier kommen nur die Ereignisse dazu an.
 */

import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';

import { elementVon } from '../kern/elemente';
import { FAEHIGKEITEN } from '../kern/faehigkeiten';
import { AKTIV_REIHE, E, type Einheit, type Ereignis, type Held, PINGUIN, type Welt, einheit, heldId, wirkStand } from '../kern/welt';
import { AKTIV } from '../kern/laden';
import { TEAMFARBE } from '../zielhilfe';
import { type Teilchen, type Teilchenart, blitzschlag, erschuettere, faellig, teilchen, zeichen, zw } from './vorrat';
import { frostHoehe } from './Eisturm';
import { wirfHoch } from './huepfer';
import { zeige } from './sichtbar';
import { F } from './farben';
import { anheben, aufbau, ausloesen, verpuffen } from './aufbau';
import { funke } from './effektbilder';

type WeltRef = React.RefObject<Welt>;

const TEAM = TEAMFARBE.map((f) => Number.parseInt(f.slice(1), 16));
const GLANZ = [F.weiss, F.eis, 0xffd6f5, 0xd6ffe9, 0xfff6c0] as const;

/** Ein Schwall Teilchen, der von einem Punkt nach allen Seiten fliegt. */
function schwall(art: Teilchenart, n: number, x: number, y: number, z: number, tempo: readonly [number, number], hoch: readonly [number, number], leben: readonly [number, number], t: Partial<Teilchen>): void {
  for (let i = 0; i < n; i += 1) {
    const w = Math.random() * Math.PI * 2;
    const v = zw(tempo[0], tempo[1]);
    teilchen(art, { x, y, z, vx: Math.sin(w) * v, vz: Math.cos(w) * v, vy: zw(hoch[0], hoch[1]), leben: zw(leben[0], leben[1]), dreh: Math.random() * 6.28, ...t });
  }
}

/** Ein Punkt irgendwo in einer Scheibe. */
function inScheibe(x: number, z: number, r: number): [number, number] {
  const w = Math.random() * Math.PI * 2;
  const d = Math.sqrt(Math.random()) * r;
  return [x + Math.sin(w) * d, z + Math.cos(w) * d];
}

interface Merk {
  gefroren: boolean;
}

export function Zauber({ welt, ich }: { welt: WeltRef; ich: number }): null {
  const gelesen = useRef(-1);
  const geschosse = useRef(new Map<number, { x: number; z: number; art: string; team: number }>());
  const felder = useRef(new Map<number, { x: number; z: number; r: number; art: string }>());
  const mauern = useRef(new Set<number>());
  const merk = useRef(new Map<number, Merk>());
  const helden = useRef(new Map<number, { x: number; z: number; rutscht: boolean; kaiser: boolean }>());
  /** Bilder, die erst gleich kommen sollen — die Landung nach dem Bambussprung, wenn der Panda unten ist. */
  const spaeter = useRef<{ ab: number; tu: () => void }[]>([]);
  const frostVon = useRef({ x: 0, z: 0, zeit: -9 });
  const wellen = useRef(0);

  useFrame((s, roh) => {
    const dt = Math.min(roh, 0.05);
    const w = welt.current;
    const mein = w.helden[ich]!;
    const jetzt = s.clock.elapsedTime;
    const nah = (x: number, z: number): boolean => Math.abs(x - mein.x) < 26 && Math.abs(z - mein.z) < 34;
    if (spaeter.current.length > 0) {
      for (const p of spaeter.current) if (p.ab <= jetzt) p.tu();
      spaeter.current = spaeter.current.filter((p) => p.ab > jetzt);
    }

    // -----------------------------------------------------------------------
    // Ereignisse
    // -----------------------------------------------------------------------
    // Beim ersten Bild nichts nachholen: Was vor dem Öffnen der Bühne geschah, ist vorbei.
    if (gelesen.current < 0) gelesen.current = w.ereignisNr;
    const neu: Ereignis[] = [];
    for (const e of w.ereignisse) if (e.nr > gelesen.current) neu.push(e);
    if (neu.length > 0) gelesen.current = neu[neu.length - 1]!.nr;
    // Feld-Ereignisse kommen vor dem Wurf desselben Schritts; den Werfer liefert darum der nächste Wurf.
    const werfer = (ab: number): Ereignis | null => {
      for (let i = ab + 1; i < neu.length; i += 1) if (neu[i]!.art === E.wurf) return neu[i]!;
      return null;
    };
    neu.forEach((e, i) => {
      if (!nah(e.x, e.z)) return;
      switch (e.art) {
        case E.wurf: {
          const f = FAEHIGKEITEN[e.b];
          if (!f) break;
          const farbe = Number.parseInt(f.farbe.slice(1), 16);
          const von = w.helden[e.a];
          if (f.wirkzeit > 0 && von) {
            // Die Wirkzeit ist um: Der Kreis unter ihm hat sich geschlossen, jetzt blitzt es.
            ausloesen(von, f);
          } else {
            // Ohne Wirkzeit: der Zauberkreis unter dem Werfer, in der Farbe der Fähigkeit.
            const el = elementVon(f.id);
            if (el) zeichen(`siegel-${el}`, { x: e.x, z: e.z, r0: 0.9, r1: 2.5, dauer: 0.65, drehV: 3, stoss: true, folgt: heldId(e.a), deck: 0.95 });
            else zeichen('runenkreis', { x: e.x, z: e.z, r0: 0.7, r1: 2.1, dauer: 0.5, farbe, drehV: 5, stoss: true, folgt: heldId(e.a), deck: 0.95 });
          }
          schwall('stern', 5, e.x, 1.4, e.z, [0.5, 1.6], [2, 4.5], [0.35, 0.6], { f0: farbe, g0: 0.55, g1: 0.1 });
          if (f.id === 'frostschock') frostVon.current = { x: e.x, z: e.z, zeit: jetzt };
          // Wer Krabben ruft, bekommt das Beschwörungssiegel dazu: Es bleibt etwas länger liegen als der Wurf.
          if (f.id === 'wurzelbrut') zeichen('siegel-beschwoerung', { x: e.x, z: e.z, r0: 1.6, r1: 3.2, dauer: 1.3, drehV: -1.2, deck: 0.9, ein: 0.08 });
          break;
        }
        case E.wirkt: {
          // Ein Pinguin holt aus: Der Zauberkreis unter ihm schließt sich über die Wirkzeit (das Sammeln der
          // Funken läuft unten, Bild für Bild).
          const f = FAEHIGKEITEN[e.b];
          const von = w.helden[e.a];
          if (f && von && zeige(w, von)) anheben(von, f);
          break;
        }
        case E.abbruch: {
          const f = FAEHIGKEITEN[e.b];
          const von = w.helden[e.a];
          if (f && von && zeige(w, von)) verpuffen(von, f);
          break;
        }
        case E.zap: {
          const r = e.a;
          zeichen('blitzkreis', { x: e.x, z: e.z, r0: 0.5, r1: r * 1.1, dauer: 0.5, farbe: F.gelb, stoss: true, ein: 0.02 });
          zeichen('stossring', { x: e.x, z: e.z, r0: 0.3, r1: r, dauer: 0.3, farbe: F.strom, stoss: true });
          for (let k = 0; k < 6; k += 1) {
            const [px, pz] = inScheibe(e.x, e.z, r * 0.85);
            blitzschlag({ x0: px + zw(-1.5, 1.5), y0: 11, z0: pz + zw(-1.5, 1.5), x1: px, y1: 0.2, z1: pz, dauer: zw(0.18, 0.36), farbe: k % 2 === 0 ? F.strom : F.violett, dick: zw(0.1, 0.2), zittern: 0.7, glieder: 7 });
            schwall('stern', 3, px, 0.4, pz, [1, 4], [1, 4], [0.2, 0.45], { f0: F.gelb, f1: F.weiss, g0: 0.7, g1: 0.1, fall: 8 });
          }
          const von = werfer(i);
          if (von) blitzschlag({ x0: von.x, y0: 1.9, z0: von.z, x1: e.x, y1: 0.6, z1: e.z, dauer: 0.22, farbe: F.strom, dick: 0.1, zittern: 0.35, glieder: 6 });
          schwall('weich', 10, e.x, 0.8, e.z, [2, 7], [0.5, 3], [0.2, 0.4], { f0: F.gelb, f1: F.weiss, g0: 0.5, g1: 0.05 });
          break;
        }
        case E.blitz: {
          const dx = Math.sin(e.a);
          const dz = Math.cos(e.a);
          const x1 = e.x + dx * e.b;
          const z1 = e.z + dz * e.b;
          blitzschlag({ x0: e.x, y0: 1.6, z0: e.z, x1, y1: 1.2, z1, dauer: 0.36, farbe: F.violett, dick: 0.34, zittern: 0.55, glieder: 9 });
          blitzschlag({ x0: e.x, y0: 1.6, z0: e.z, x1, y1: 1.2, z1, dauer: 0.3, farbe: F.gelb, dick: 0.18, zittern: 0.9, glieder: 9 });
          blitzschlag({ x0: e.x, y0: 1.6, z0: e.z, x1, y1: 1.2, z1, dauer: 0.24, farbe: F.strom, dick: 0.09, zittern: 1.3, glieder: 9 });
          zeichen('blitzkreis', { x: e.x, z: e.z, r0: 0.4, r1: 2.2, dauer: 0.35, farbe: F.gelb, stoss: true, ein: 0.02 });
          zeichen('blitzkreis', { x: x1, z: z1, r0: 0.4, r1: 2.6, dauer: 0.45, farbe: F.violett, stoss: true, ein: 0.02 });
          for (let d = 1; d < e.b; d += 1.1) {
            const px = e.x + dx * d;
            const pz = e.z + dz * d;
            schwall('stern', 2, px, 1.2, pz, [1, 5], [-1, 4], [0.2, 0.5], { f0: F.gelb, f1: F.violett, g0: 0.6, g1: 0.08, fall: 6 });
            teilchen('weich', { x: px, y: 1.2, z: pz, leben: 0.3, g0: 1.3, g1: 0.2, f0: F.weiss, f1: F.gelb, deck: 0.8 });
          }
          erschuettere(0.15);
          break;
        }
        case E.ring:
          if (e.b === 0) {
            // Flossenhieb: zwei Sicheln fegen einmal im Kreis, Staub fliegt nach außen.
            const r = e.a;
            const von = werfer(i);
            const folgt = von ? heldId(von.a) : -1;
            zeichen('hieb', { x: e.x, z: e.z, y: 1.1, r0: r * 0.95, r1: r * 1.02, dauer: 0.34, farbe: F.gold, drehV: -24, dreh: 0, ein: 0.05, folgt });
            zeichen('hieb', { x: e.x, z: e.z, y: 0.7, r0: r * 0.8, r1: r * 0.9, dauer: 0.34, farbe: F.braun, drehV: -24, dreh: Math.PI, ein: 0.05, folgt });
            zeichen('stossring', { x: e.x, z: e.z, r0: 0.6, r1: r, dauer: 0.3, farbe: F.braun, stoss: true, deck: 0.8 });
            schwall('rauch', 16, e.x, 0.5, e.z, [6, 10], [0.5, 2], [0.35, 0.6], { f0: F.staub, g0: 0.7, g1: 1.6, bremse: 4, deck: 0.7 });
            for (let k = 0; k < 10; k += 1) {
              const a = (k / 10) * Math.PI * 2;
              teilchen('stern', { x: e.x + Math.sin(a) * r * 0.9, y: 1, z: e.z + Math.cos(a) * r * 0.9, vy: zw(1, 3), leben: 0.4, g0: 0.8, g1: 0.1, f0: F.hellgold, f1: F.gold });
            }
          } else if (e.b === 1) {
            // Maulsperre: Schallwellen in Violett, die über das Feld laufen, und ein Siegel am Boden.
            const r = e.a;
            zeichen('wellen', { x: e.x, z: e.z, r0: 0.3, r1: r * 1.05, dauer: 0.5, farbe: F.lila, stoss: true, drehV: 2 });
            zeichen('wellen', { x: e.x, z: e.z, r0: 0.2, r1: r * 0.8, dauer: 0.7, farbe: F.flieder, stoss: true, drehV: -3 });
            zeichen('runenkreis', { x: e.x, z: e.z, r0: r, r1: r, dauer: 1, farbe: F.lila, drehV: -1.5, deck: 0.85 });
            for (let k = 0; k < 12; k += 1) {
              const [px, pz] = inScheibe(e.x, e.z, r);
              teilchen('note', { x: px, y: zw(0.4, 1.2), z: pz, vy: zw(1.8, 3.4), leben: zw(0.6, 1), g0: 0.6, g1: 1.3, f0: k % 2 === 0 ? F.lila : F.flieder });
            }
            const von = werfer(i);
            if (von) {
              // Der Schrei läuft vom Schnabel zum Feld.
              for (let k = 0; k < 6; k += 1) {
                const t = 0.22 + k * 0.03;
                teilchen('note', { x: von.x, y: 2, z: von.z, vx: (e.x - von.x) / t, vz: (e.z - von.z) / t, vy: -1.2 / t, leben: t, g0: 0.6, g1: 1.6 + k * 0.2, f0: F.flieder, f1: F.lila });
              }
            }
          } else if (e.b === 2) {
            // Spiegeleis: Scherben fliegen von außen heran und schließen sich zum Panzer.
            zeichen('stossring', { x: e.x, z: e.z, r0: 4, r1: 1.2, dauer: 0.35, farbe: F.eis, ein: 0.3 });
            for (let k = 0; k < 14; k += 1) {
              const a = (k / 14) * Math.PI * 2;
              const d = zw(3, 4);
              teilchen('splitter', { x: e.x + Math.sin(a) * d, y: zw(0.6, 2.6), z: e.z + Math.cos(a) * d, vx: -Math.sin(a) * d * 3, vz: -Math.cos(a) * d * 3, leben: 0.3, g0: 0.9, g1: 0.5, dreh: a, drehV: 9 });
            }
            schwall('stern', 8, e.x, 1.6, e.z, [1, 3], [0, 2], [0.3, 0.6], { f0: F.weiss, g0: 0.9, g1: 0.1 });
          } else if (e.b === 3) {
            // Rutscher kracht ein: Sterne, Eissplitter, Risse im Eis.
            zeichen('risse', { x: e.x, z: e.z, r0: 2.3, r1: 2.5, dauer: 1.8, farbe: F.weiss, deck: 0.75, ein: 0.02 });
            zeichen('stossring', { x: e.x, z: e.z, r0: 0.4, r1: 3.4, dauer: 0.35, farbe: F.eisblau, stoss: true });
            schwall('stern', 14, e.x, 1.3, e.z, [3, 8], [1, 6], [0.3, 0.6], { f0: F.hellgold, f1: F.weiss, g0: 0.9, g1: 0.1, fall: 9 });
            schwall('splitter', 14, e.x, 0.8, e.z, [3, 8], [3, 8], [0.5, 0.9], { g0: 0.6, g1: 0.3, fall: 16, drehV: 10, boden: true });
            schwall('rauch', 10, e.x, 0.6, e.z, [2, 5], [1, 3], [0.4, 0.7], { f0: F.schnee, g0: 0.8, g1: 1.8, bremse: 3 });
            erschuettere(0.4);
          } else if (e.b === 5) {
            // Galopp: Hufschlag — Staub fliegt auf, ein bernsteinfarbener Ring läuft weg.
            zeichen('stossring', { x: e.x, z: e.z, r0: 0.4, r1: 3.2, dauer: 0.35, farbe: F.bernstein, stoss: true });
            schwall('rauch', 14, e.x, 0.4, e.z, [2, 6], [0.5, 2.5], [0.4, 0.7], { f0: F.staub, g0: 0.7, g1: 1.8, bremse: 3, deck: 0.7 });
            schwall('stern', 6, e.x, 0.6, e.z, [1, 4], [2, 5], [0.3, 0.5], { f0: F.hellgold, f1: F.bernstein, g0: 0.6, g1: 0.1, fall: 8 });
          } else if (e.b === 6) {
            // Bambussnack: grünes Leuchten, das am Panda hochsteigt.
            const von = werfer(i);
            zeichen('runenkreis', { x: e.x, z: e.z, r0: 2.6, r1: 1.2, dauer: 0.7, farbe: F.blatt, drehV: 4, folgt: von ? heldId(von.a) : -1 });
            for (let k = 0; k < 18; k += 1) {
              const [px, pz] = inScheibe(e.x, e.z, 1.1);
              teilchen('weich', { x: px, y: zw(0, 1.2), z: pz, vy: zw(3, 7), leben: zw(0.5, 0.9), g0: 0.5, g1: 0.05, f0: F.hellgruen, f1: F.blatt });
            }
            schwall('stern', 8, e.x, 1.6, e.z, [0.5, 2], [1, 4], [0.4, 0.7], { f0: F.weiss, f1: F.hellgruen, g0: 0.7, g1: 0.1 });
          } else if (e.b === 7) {
            // Riesenpanda: Das Brüllen läuft als Welle über den Boden (die goldene Säule setzt die Regie weiter unten).
            const r = e.a;
            zeichen('wellen', { x: e.x, z: e.z, r0: 0.5, r1: r * 1.1, dauer: 0.6, farbe: F.gold, stoss: true, drehV: 2 });
            zeichen('wellen', { x: e.x, z: e.z, r0: 0.3, r1: r * 0.85, dauer: 0.8, farbe: F.hellgruen, stoss: true, drehV: -3 });
            schwall('rauch', 16, e.x, 0.5, e.z, [5, 9], [0.5, 2], [0.4, 0.7], { f0: F.staub, g0: 0.8, g1: 2, bremse: 4, deck: 0.7 });
            erschuettere(0.45);
          } else if (e.b === 8) {
            // Wurzelgriff: Ranken brechen aus dem Boden und schnappen von zwei Seiten zu.
            zeichen('risse', { x: e.x, z: e.z, r0: 1.6, r1: 1.8, dauer: 1.4, farbe: F.braun, deck: 0.8, ein: 0.02 });
            zeichen('hieb', { x: e.x, z: e.z, y: 1.1, r0: 2.2, r1: 1.0, dauer: 0.3, farbe: F.blatt, drehV: -16, dreh: 0, ein: 0.05 });
            zeichen('hieb', { x: e.x, z: e.z, y: 0.7, r0: 2.2, r1: 1.0, dauer: 0.3, farbe: F.braun, drehV: 16, dreh: Math.PI, ein: 0.05 });
            schwall('rauch', 8, e.x, 0.4, e.z, [1, 3], [1, 3], [0.3, 0.6], { f0: F.staub, g0: 0.6, g1: 1.4, bremse: 3 });
            schwall('stern', 8, e.x, 1, e.z, [1, 3], [1, 4], [0.25, 0.5], { f0: F.hellgruen, f1: F.blatt, g0: 0.7, g1: 0.1, fall: 7 });
          } else if (e.b === 9) {
            // Steinhaut: Steinplatten fliegen von außen heran und schließen sich um den Pinguin.
            zeichen('stossring', { x: e.x, z: e.z, r0: 4, r1: 1.3, dauer: 0.35, farbe: F.staub, ein: 0.3 });
            for (let k = 0; k < 12; k += 1) {
              const a = (k / 12) * Math.PI * 2;
              const d = zw(3, 4);
              teilchen('splitter', { x: e.x + Math.sin(a) * d, y: zw(0.5, 2), z: e.z + Math.cos(a) * d, vx: -Math.sin(a) * d * 3, vz: -Math.cos(a) * d * 3, leben: 0.3, g0: 0.9, g1: 0.5, dreh: a, drehV: 9, f0: F.staub, f1: F.braun });
            }
            schwall('stern', 8, e.x, 1.2, e.z, [1, 3], [0, 2], [0.3, 0.6], { f0: F.staub, g0: 0.9, g1: 0.1 });
          } else if (e.b === 10) {
            // Frosthand: Die Auto-Attacke friert ein — ein Frostring und Flocken.
            zeichen('frostkreis', { x: e.x, z: e.z, r0: 0.4, r1: e.a * 1.2, dauer: 0.6, farbe: F.eis, stoss: true, drehV: 2 });
            schwall('flocke', 12, e.x, 1.4, e.z, [1, 4], [1, 4], [0.5, 0.9], { g0: 0.45, g1: 0.2, fall: 5, drehV: 5 });
          } else if (e.b === 11) {
            // Engel des Lebens: goldenes Licht fällt herab, Sterne steigen auf.
            zeichen('runenkreis', { x: e.x, z: e.z, r0: 0.6, r1: e.a, dauer: 1.2, farbe: F.hellgold, drehV: 2, deck: 0.95 });
            zeichen('stossring', { x: e.x, z: e.z, r0: 0.4, r1: e.a * 1.4, dauer: 0.5, farbe: F.gold, stoss: true });
            for (let k = 0; k < 16; k += 1) teilchen('stern', { x: e.x + zw(-1.2, 1.2), y: zw(0.2, 1.5), z: e.z + zw(-1.2, 1.2), vy: zw(2, 5), leben: zw(0.8, 1.4), g0: 0.6, g1: 0.1, f0: F.hellgold, f1: F.gold });
          } else {
            zeichen('stossring', { x: e.x, z: e.z, r0: 0.4, r1: e.a, dauer: 0.4, farbe: F.gold, stoss: true });
            schwall('stern', 6, e.x, 1, e.z, [1, 3], [1, 4], [0.3, 0.6], { f0: F.gold, g0: 0.6, g1: 0.1 });
          }
          break;
        case E.zug: {
          // Felshaken: Die Kette spannt sich vom alten Platz bis zum Fels, Funken und Steinsplitter am Haken.
          const vor = helden.current.get(heldId(e.a));
          if (vor) {
            const lang = Math.hypot(e.x - vor.x, e.z - vor.z);
            for (let d = 0; d < lang; d += 0.7) {
              const k = d / Math.max(lang, 0.1);
              teilchen('weich', { x: vor.x + (e.x - vor.x) * k, y: 1.3, z: vor.z + (e.z - vor.z) * k, leben: 0.25, g0: 0.5, g1: 0.15, f0: F.staub, f1: F.braun, deck: 0.8 });
            }
          }
          zeichen('stossring', { x: e.x, z: e.z, r0: 0.4, r1: 2.6, dauer: 0.35, farbe: F.bernstein, stoss: true });
          schwall('splitter', 12, e.x, 1.2, e.z, [2, 6], [1, 5], [0.4, 0.8], { g0: 0.6, g1: 0.3, fall: 15, drehV: 9, boden: true });
          schwall('stern', 8, e.x, 1.3, e.z, [1, 4], [1, 4], [0.2, 0.4], { f0: F.hellgold, f1: F.bernstein, g0: 0.6, g1: 0.1, fall: 9 });
          break;
        }
        case E.sturm: {
          // Wirbelsturm: Er reißt auf — alles in der Mitte fliegt hoch, Blitze zucken aus dem Trichter.
          const r = e.a;
          zeichen('strudel', { x: e.x, z: e.z, r0: r * 1.6, r1: 0.4, dauer: 0.5, farbe: F.staub, drehV: 18, deck: 0.9 });
          zeichen('stossring', { x: e.x, z: e.z, r0: 0.5, r1: r * 1.5, dauer: 0.45, farbe: F.gelb, stoss: true });
          schwall('rauch', 22, e.x, 0.6, e.z, [2, 7], [3, 9], [0.5, 0.9], { f0: F.staub, g0: 1, g1: 2.6, bremse: 2, deck: 0.8 });
          schwall('splitter', 16, e.x, 1, e.z, [2, 6], [6, 12], [0.6, 1.1], { g0: 0.6, g1: 0.3, fall: 14, drehV: 12, boden: true });
          for (let k = 0; k < 4; k += 1) {
            const [px, pz] = inScheibe(e.x, e.z, r);
            blitzschlag({ x0: e.x, y0: 7, z0: e.z, x1: px, y1: 0.3, z1: pz, dauer: zw(0.2, 0.35), farbe: k % 2 === 0 ? F.gelb : F.violett, dick: 0.12, zittern: 0.7, glieder: 6 });
          }
          const werfer = w.helden[e.b];
          if (werfer) {
            const hoch = (x: Einheit): void => {
              if (!x.tot && x.team !== werfer.team && Math.hypot(x.x - e.x, x.z - e.z) <= r + x.r) wirfHoch(x.id, jetzt);
            };
            w.helden.forEach(hoch);
            w.vasallen.forEach(hoch);
            w.monster.forEach(hoch);
          }
          erschuettere(0.5);
          break;
        }
        case E.saug: {
          // Seelenstrahl, Seelenernte: Am Ziel reißt etwas Helles heraus; den Strang zeichnet Seelenstrahlen (Wirkungen.tsx).
          const ernte = e.b === 1;
          zeichen('runenkreis', { x: e.x, z: e.z, r0: 0.6, r1: ernte ? 3 : 2, dauer: ernte ? 1.4 : 0.7, farbe: F.violett, drehV: -3, deck: 0.85 });
          schwall('rauch', ernte ? 18 : 10, e.x, 1, e.z, [0.5, 2], [0.5, 2.5], [0.6, 1.1], { f0: F.nacht, g0: 0.8, g1: 2, bremse: 2, deck: 0.8 });
          schwall('weich', ernte ? 20 : 10, e.x, 1.4, e.z, [0.5, 2.5], [2, 6], [0.4, 0.8], { f0: F.seele, f1: F.violett, g0: 0.6, g1: 0.1 });
          if (ernte) {
            // Die Ernte packt zu: Klauen aus Schatten schließen sich um das Ziel.
            zeichen('risse', { x: e.x, z: e.z, r0: 1.6, r1: 2.2, dauer: 1.5, farbe: F.nacht, deck: 0.9, ein: 0.05 });
            erschuettere(0.25);
          }
          break;
        }
        case E.fluch: {
          // Fluch: ein schwarzes Siegel über dem Ziel, das sich zusammenzieht.
          const von = w.helden[e.a];
          if (von) {
            for (let k = 0; k < 8; k += 1) {
              const t = 0.22 + k * 0.02;
              teilchen('rauch', { x: von.x, y: 1.6, z: von.z, vx: (e.x - von.x) / t, vz: (e.z - von.z) / t, vy: 0, leben: t, g0: 0.5, g1: 0.3, f0: F.nacht, deck: 0.8 });
            }
          }
          zeichen('runenkreis', { x: e.x, z: e.z, r0: 2.4, r1: 0.8, dauer: 0.8, farbe: F.lila, drehV: 6, deck: 0.95 });
          schwall('stern', 10, e.x, 2.2, e.z, [0.5, 2], [1, 3], [0.5, 0.9], { f0: F.lila, f1: F.nacht, g0: 0.4, g1: 0.1 });
          break;
        }
        case E.schatten: {
          // Schattenschritt: Er zerfällt zu schwarzem Rauch.
          zeichen('strudel', { x: e.x, z: e.z, r0: 0.6, r1: 2.2, dauer: 0.5, farbe: F.nacht, drehV: -10, deck: 0.85 });
          schwall('rauch', 24, e.x, 1, e.z, [1, 4], [0.5, 3], [0.6, 1.1], { f0: F.nacht, g0: 0.9, g1: 2.4, bremse: 2.5, deck: 0.85 });
          schwall('weich', 10, e.x, 1.4, e.z, [1, 3], [1, 4], [0.3, 0.6], { f0: F.violett, f1: F.nacht, g0: 0.5, g1: 0.05 });
          break;
        }
        case E.nutze: {
          // Ein Meisterstück ausgelöst: jedes mit eigenem Bild.
          const art = AKTIV_REIHE[e.b];
          if (art === 'heilung') {
            zeichen('runenkreis', { x: e.x, z: e.z, r0: 0.6, r1: 2.6, dauer: 0.8, farbe: F.blatt, drehV: 3, deck: 0.8 });
            schwall('weich', 22, e.x, 0.6, e.z, [0.3, 1.5], [3, 7], [0.6, 1.1], { f0: F.hellgruen, f1: F.blatt, g0: 0.6, g1: 0.1 });
          } else if (art === 'unsichtbar') {
            // Der Ring: Ein goldener Schimmer, dann ist er fort.
            zeichen('stossring', { x: e.x, z: e.z, r0: 2.4, r1: 0.3, dauer: 0.45, farbe: F.gold, deck: 0.9 });
            schwall('rauch', 18, e.x, 1, e.z, [0.5, 2.5], [0.5, 2], [0.6, 1], { f0: F.nacht, g0: 0.8, g1: 2, bremse: 2, deck: 0.75 });
            schwall('stern', 8, e.x, 2, e.z, [0.5, 2], [1, 3], [0.4, 0.7], { f0: F.hellgold, f1: F.gold, g0: 0.35, g1: 0.05 });
          } else if (art === 'beben') {
            const r = AKTIV.beben.radius;
            zeichen('risse', { x: e.x, z: e.z, r0: r * 0.9, r1: r, dauer: 1.6, farbe: F.staub, deck: 0.9, ein: 0.02 });
            zeichen('stossring', { x: e.x, z: e.z, r0: 0.5, r1: r * 1.3, dauer: 0.5, farbe: F.bernstein, stoss: true });
            schwall('splitter', 26, e.x, 0.5, e.z, [4, 10], [4, 10], [0.7, 1.2], { g0: 0.8, g1: 0.4, fall: 16, drehV: 9, boden: true });
            schwall('rauch', 16, e.x, 0.4, e.z, [3, 7], [0.5, 2], [0.6, 1], { f0: F.staub, g0: 1.1, g1: 2.8, bremse: 3, deck: 0.8 });
            erschuettere(0.45);
          } else if (art === 'frost') {
            const r = AKTIV.frost.radius;
            zeichen('frostkreis', { x: e.x, z: e.z, r0: 0.8, r1: r, dauer: 1.4, farbe: F.eis, drehV: 1.5, deck: 0.95, ein: 0.04 });
            zeichen('stossring', { x: e.x, z: e.z, r0: 0.5, r1: r * 1.2, dauer: 0.5, farbe: F.eisblau, stoss: true });
            schwall('flocke', 40, e.x, 0.8, e.z, [4, 10], [1, 4], [0.7, 1.3], { g0: 0.5, g1: 0.25, fall: 3, drehV: 4 });
            schwall('splitter', 14, e.x, 0.8, e.z, [5, 11], [2, 6], [0.5, 0.9], { f0: F.eis, g0: 0.6, g1: 0.3, fall: 12, drehV: 10 });
            erschuettere(0.2);
          } else if (art === 'fels') {
            zeichen('risse', { x: e.x, z: e.z, r0: 1.4, r1: 1.8, dauer: 1.2, farbe: F.braun, deck: 0.85, ein: 0.02 });
            schwall('splitter', 16, e.x, 0.6, e.z, [1, 4], [3, 7], [0.5, 0.9], { f0: F.braun, g0: 0.6, g1: 0.3, fall: 14, drehV: 8, boden: true });
          } else if (art === 'sprung') {
            zeichen('stossring', { x: e.x, z: e.z, r0: 0.4, r1: 3.2, dauer: 0.45, farbe: F.flieder, stoss: true });
            schwall('stern', 18, e.x, 1.2, e.z, [1, 5], [2, 6], [0.4, 0.8], { f0: F.hellgold, f1: F.flieder, g0: 0.4, g1: 0.05 });
          }
          break;
        }
        case E.zuenden: {
          // Entzünden: Ein Funke springt vom Werfer, am Ziel schlägt die Flamme hoch.
          const von = w.helden[e.a];
          if (von) {
            for (let k = 0; k < 6; k += 1) {
              const t = 0.16 + k * 0.025;
              teilchen('weich', { x: von.x, y: 1.6, z: von.z, vx: (e.x - von.x) / t, vz: (e.z - von.z) / t, vy: -0.4 / t, leben: t, g0: 0.5, g1: 0.2, f0: F.hellgold, f1: F.feuer });
            }
          }
          zeichen('glutkreis', { x: e.x, z: e.z, r0: 0.4, r1: 1.8, dauer: 0.6, farbe: F.glut, stoss: true });
          schwall('weich', 16, e.x, 0.6, e.z, [0.5, 2], [4, 8], [0.4, 0.8], { f0: F.hellgold, f1: F.feuer, g0: 0.7, g1: 0.05 });
          schwall('rauch', 8, e.x, 1.2, e.z, [0.5, 1.5], [1, 3], [0.5, 0.9], { f0: F.russ, g0: 0.6, g1: 1.4, bremse: 2, deck: 0.6 });
          break;
        }
        case E.beben: {
          // Stampfer: Die Erde reißt auf, eine Staubwand läuft nach außen — und wen es erwischt, der hebt ab.
          const r = e.a;
          zeichen('risse', { x: e.x, z: e.z, r0: r * 0.9, r1: r, dauer: 3, farbe: F.staub, deck: 0.85, ein: 0.01 });
          zeichen('stossring', { x: e.x, z: e.z, r0: 0.6, r1: r * 1.1, dauer: 0.5, farbe: F.bernstein, stoss: true });
          zeichen('stossring', { x: e.x, z: e.z, r0: 0.4, r1: r * 0.75, dauer: 0.4, farbe: F.hellgold, stoss: true });
          schwall('rauch', 26, e.x, 0.4, e.z, [5, 12], [0.5, 2.5], [0.5, 0.9], { f0: F.staub, g0: 1.1, g1: 2.8, bremse: 3, deck: 0.8 });
          schwall('splitter', 22, e.x, 0.4, e.z, [4, 11], [5, 11], [0.7, 1.2], { g0: 0.8, g1: 0.35, fall: 17, drehV: 9, boden: true });
          for (let k = 0; k < 18; k += 1) {
            const a = (k / 18) * Math.PI * 2;
            teilchen('stern', { x: e.x + Math.sin(a) * r * 0.85, y: 0.4, z: e.z + Math.cos(a) * r * 0.85, vy: zw(5, 9), leben: zw(0.4, 0.7), g0: 0.8, g1: 0.1, f0: F.hellgold, f1: F.bernstein, fall: 12 });
          }
          const stampfer = w.helden[e.b];
          if (stampfer) {
            const hoch = (x: Einheit): void => {
              if (!x.tot && x.team !== stampfer.team && Math.hypot(x.x - e.x, x.z - e.z) <= r + x.r) wirfHoch(x.id, jetzt);
            };
            w.helden.forEach(hoch);
            w.vasallen.forEach(hoch);
            w.monster.forEach(hoch);
          }
          erschuettere(0.8);
          break;
        }
        case E.stich: {
          // Kopfnuss (Art 0) und Felsspalt (Art 1): ein Stoß geradeaus, so lang, wie der Kern ihn meldet.
          const lang = Math.floor(e.b / 10) / 10;
          const bambus = e.b % 10 === 1;
          const dx = Math.sin(e.a);
          const dz = Math.cos(e.a);
          const x1 = e.x + dx * lang;
          const z1 = e.z + dz * lang;
          const farbe = bambus ? F.braun : F.bernstein;
          // Die Kopfnuss kommt von oben herab, der Felsspalt läuft am Boden.
          if (bambus) zeichen('risse', { x: (e.x + x1) / 2, z: (e.z + z1) / 2, r0: lang * 0.45, r1: lang * 0.5, dauer: 1.6, farbe: F.braun, deck: 0.75, ein: 0.02 });
          blitzschlag({ x0: e.x, y0: bambus ? 0.3 : 4.4, z0: e.z, x1, y1: bambus ? 0.2 : 1.8, z1, dauer: 0.2, farbe, dick: bambus ? 0.22 : 0.26, zittern: bambus ? 0.3 : 0, glieder: bambus ? 6 : 2 });
          zeichen('stossring', { x: x1, z: z1, r0: 0.3, r1: bambus ? 1.6 : 2.4, dauer: 0.3, farbe, stoss: true });
          schwall('stern', bambus ? 6 : 12, x1, bambus ? 1.3 : 1.8, z1, [2, 6], [1, 5], [0.3, 0.6], { f0: F.hellgold, f1: farbe, g0: 0.8, g1: 0.1, fall: 8 });
          for (let d = 1.2; d < lang; d += 1.1) {
            teilchen('rauch', { x: e.x + dx * d, y: 0.5, z: e.z + dz * d, vx: zw(-1, 1), vy: zw(0.5, 2), vz: zw(-1, 1), leben: zw(0.25, 0.45), g0: 0.6, g1: 1.3, f0: F.staub, f1: F.staub, deck: 0.7 });
            if (bambus) teilchen('splitter', { x: e.x + dx * d, y: 0.3, z: e.z + dz * d, vx: zw(-2, 2), vy: zw(3, 6), vz: zw(-2, 2), leben: zw(0.4, 0.7), g0: 0.5, g1: 0.3, f0: F.braun, fall: 14, drehV: 8, boden: true });
          }
          erschuettere(bambus ? 0.12 : 0.18);
          break;
        }
        case E.schwung: {
          // Halsschwung: Der Hals fegt im Bogen nach vorn; am Rand des Bogens fliegt der Staub nach außen.
          const r = e.b;
          const teile = 8;
          let vx = 0;
          let vz = 0;
          for (let k = 0; k <= teile; k += 1) {
            const a = e.a + (k / teile - 0.5) * 2.1;
            const px = e.x + Math.sin(a) * r;
            const pz = e.z + Math.cos(a) * r;
            if (k > 0) blitzschlag({ x0: vx, y0: 2.6, z0: vz, x1: px, y1: 2.6, z1: pz, dauer: 0.14 + k * 0.015, farbe: F.bernstein, dick: 0.32, zittern: 0, glieder: 2 });
            vx = px;
            vz = pz;
            teilchen('rauch', { x: px, y: 0.6, z: pz, vx: Math.sin(a) * 5, vz: Math.cos(a) * 5, vy: zw(0.5, 2), leben: zw(0.3, 0.55), g0: 0.7, g1: 1.6, f0: F.staub, bremse: 4, deck: 0.7 });
            teilchen('stern', { x: px, y: 2.4, z: pz, vx: Math.sin(a) * 3, vz: Math.cos(a) * 3, vy: zw(0, 2), leben: zw(0.25, 0.45), g0: 0.7, g1: 0.1, f0: F.hellgold, f1: F.bernstein });
          }
          erschuettere(0.12);
          break;
        }
        case E.sprung: {
          // Flammensprung: Funken am Absprung. Die Landung kommt im Bild erst, wenn der Pinguin unten ist —
          // die Figur fliegt ihren Bogen rund eine Drittelsekunde lang (Einheiten.tsx, SPRUNG_DAUER).
          const r = e.b;
          const vor = helden.current.get(heldId(e.a));
          if (vor && Math.hypot(vor.x - e.x, vor.z - e.z) > 1 && nah(vor.x, vor.z)) schwall('weich', 10, vor.x, 0.6, vor.z, [1, 3], [1, 4], [0.3, 0.6], { f0: F.hellgold, f1: F.feuer, g0: 0.6, g1: 0.05 });
          const { x, z } = e;
          spaeter.current.push({
            ab: jetzt + 0.3,
            tu: () => {
              zeichen('risse', { x, z, r0: r * 0.85, r1: r * 0.9, dauer: 2, farbe: F.russ, deck: 0.7, ein: 0.02 });
              zeichen('glutkreis', { x, z, r0: 0.4, r1: r * 1.1, dauer: 0.7, farbe: F.glut, stoss: true });
              zeichen('stossring', { x, z, r0: 0.4, r1: r * 1.15, dauer: 0.4, farbe: F.feuer, stoss: true });
              schwall('rauch', 12, x, 0.5, z, [3, 7], [0.5, 2.5], [0.4, 0.7], { f0: F.russ, g0: 0.9, g1: 2, bremse: 3, deck: 0.6 });
              schwall('weich', 16, x, 0.6, z, [3, 8], [2, 6], [0.3, 0.6], { f0: F.hellgold, f1: F.feuer, g0: 0.7, g1: 0.05, fall: 4 });
              schwall('stern', 8, x, 1, z, [2, 5], [2, 5], [0.3, 0.6], { f0: F.hellgold, f1: F.glut, g0: 0.8, g1: 0.1, fall: 8 });
              erschuettere(0.35);
            },
          });
          break;
        }
        case E.geblockt:
          // Spiegeleis zerspringt: Der Panzer hat gehalten.
          zeichen('blitzkreis', { x: e.x, z: e.z, r0: 0.6, r1: 4.2, dauer: 0.45, farbe: F.eis, stoss: true, ein: 0.02 });
          zeichen('stossring', { x: e.x, z: e.z, r0: 0.6, r1: 5, dauer: 0.4, farbe: F.weiss, stoss: true });
          schwall('splitter', 24, e.x, 1.5, e.z, [5, 11], [1, 7], [0.5, 0.9], { g0: 0.8, g1: 0.3, fall: 14, drehV: 12, boden: true });
          for (let k = 0; k < 14; k += 1) schwall('stern', 1, e.x, 1.6, e.z, [2, 7], [0, 5], [0.3, 0.7], { f0: GLANZ[k % GLANZ.length]!, g0: 1, g1: 0.1 });
          erschuettere(0.25);
          break;
        case E.versetzt: {
          // Eisloch: Er taucht hier auf — und war eben noch woanders.
          const auf = (x: number, z: number, stark: number): void => {
            zeichen('strudel', { x, z, r0: 2.4 * stark, r1: 0.6, dauer: 0.6, farbe: F.wasser, drehV: 14, deck: 0.9 });
            zeichen('stossring', { x, z, r0: 0.5, r1: 4 * stark, dauer: 0.45, farbe: F.eisblau, stoss: true });
            schwall('tropfen', Math.round(22 * stark), x, 0.4, z, [1, 4.5], [5, 10], [0.6, 1], { g0: 0.5, g1: 0.25, fall: 18 });
            schwall('weich', Math.round(12 * stark), x, 0.6, z, [0.5, 2], [3, 8], [0.3, 0.6], { f0: F.eis, f1: F.wasser, g0: 0.7, g1: 0.1, fall: 10 });
          };
          auf(e.x, e.z, 1);
          const vor = helden.current.get(heldId(e.a));
          if (vor && Math.hypot(vor.x - e.x, vor.z - e.z) > 1.5 && nah(vor.x, vor.z)) auf(vor.x, vor.z, 0.7);
          break;
        }
        case E.brocken: {
          const r = e.a;
          zeichen('risse', { x: e.x, z: e.z, r0: r * 1.05, r1: r * 1.1, dauer: 3.6, farbe: F.weiss, deck: 0.9, ein: 0.01 });
          zeichen('stossring', { x: e.x, z: e.z, r0: 0.6, r1: r * 1.7, dauer: 0.55, farbe: F.weiss, stoss: true });
          zeichen('stossring', { x: e.x, z: e.z, r0: 0.4, r1: r * 1.2, dauer: 0.4, farbe: F.bernstein, stoss: true });
          schwall('splitter', 34, e.x, 0.6, e.z, [5, 13], [4, 11], [0.8, 1.4], { g0: 1, g1: 0.45, fall: 17, drehV: 9, boden: true });
          schwall('rauch', 22, e.x, 0.5, e.z, [5, 10], [0.5, 2.5], [0.6, 1], { f0: F.schnee, g0: 1.3, g1: 3.2, bremse: 3, deck: 0.85 });
          schwall('flocke', 20, e.x, 1, e.z, [2, 8], [3, 8], [0.8, 1.5], { g0: 0.5, g1: 0.3, fall: 5, drehV: 4 });
          schwall('weich', 12, e.x, 1, e.z, [2, 6], [3, 9], [0.3, 0.6], { f0: F.bernstein, f1: F.weiss, g0: 0.6, g1: 0.1, fall: 9 });
          erschuettere(0.85);
          break;
        }
        case E.mauerFall:
          schwall('splitter', 22, e.x, 2, e.z, [2, 7], [1, 6], [0.6, 1.1], { g0: 1, g1: 0.4, fall: 15, drehV: 8, boden: true });
          schwall('rauch', 10, e.x, 0.8, e.z, [1, 4], [0.5, 2], [0.5, 0.9], { f0: F.schnee, g0: 1, g1: 2.2, bremse: 2 });
          schwall('flocke', 10, e.x, 2.5, e.z, [1, 4], [1, 3], [0.8, 1.3], { g0: 0.45, g1: 0.25, fall: 3, drehV: 3 });
          break;
        case E.stufe:
          if (e.b > 0) {
            zeichen('kronenkreis', { x: e.x, z: e.z, r0: 0.6, r1: 2.8, dauer: 0.8, farbe: F.gold, stoss: true, drehV: 2, folgt: heldId(e.a) });
            zeichen('siegel-stern', { x: e.x, z: e.z, r0: 1.2, r1: 3.6, dauer: 1.1, farbe: F.hellgold, drehV: -1.4, folgt: heldId(e.a), deck: 0.85 });
            for (let k = 0; k < 6; k += 1) {
              const [px, pz] = inScheibe(e.x, e.z, 1.3);
              teilchen('gemalt', { feld: funke('stern'), x: px, y: zw(0.4, 1.2), z: pz, vy: zw(3, 6), leben: zw(0.6, 1), g0: 1.1, g1: 0.2, f0: F.hellgold, deck: 0.9 });
            }
            for (let k = 0; k < 16; k += 1) {
              const [px, pz] = inScheibe(e.x, e.z, 1.1);
              teilchen('stern', { x: px, y: zw(0.2, 1), z: pz, vy: zw(4, 8), leben: zw(0.5, 0.9), g0: 0.7, g1: 0.1, f0: F.hellgold, f1: F.gold });
            }
          }
          break;
        case E.heldTod: {
          const farbe = TEAM[e.a % 2]!;
          zeichen('stossring', { x: e.x, z: e.z, r0: 0.6, r1: 6, dauer: 0.6, farbe, stoss: true });
          zeichen('risse', { x: e.x, z: e.z, r0: 1.8, r1: 1.9, dauer: 2.5, farbe: F.weiss, deck: 0.6, ein: 0.02 });
          schwall('stern', 14, e.x, 1.4, e.z, [2, 7], [2, 7], [0.5, 0.9], { f0: farbe, f1: F.weiss, g0: 0.9, g1: 0.1, fall: 7 });
          schwall('rauch', 12, e.x, 1, e.z, [1, 3.5], [1, 3], [0.6, 1], { f0: F.schnee, g0: 1, g1: 2.4, bremse: 2 });
          schwall('flocke', 12, e.x, 1.6, e.z, [1, 4], [2, 5], [0.8, 1.4], { g0: 0.5, g1: 0.25, fall: 4, drehV: 3 });
          break;
        }
        case E.aufgestanden:
          zeichen('runenkreis', { x: e.x, z: e.z, r0: 2.4, r1: 1.2, dauer: 0.7, farbe: TEAM[e.a % 2]!, drehV: 4 });
          for (let k = 0; k < 14; k += 1) {
            const [px, pz] = inScheibe(e.x, e.z, 1);
            teilchen('weich', { x: px, y: zw(0, 1), z: pz, vy: zw(4, 9), leben: zw(0.4, 0.8), g0: 0.5, g1: 0.05, f0: F.weiss, f1: TEAM[e.a % 2]! });
          }
          break;
        case E.turmFall:
        case E.nexusFall: {
          const gross = e.art === E.nexusFall ? 1.7 : 1;
          schwall('splitter', Math.round(30 * gross), e.x, 3, e.z, [3, 10 * gross], [3, 12], [0.9, 1.6], { g0: 1.3, g1: 0.5, fall: 16, drehV: 8, boden: true });
          schwall('rauch', Math.round(24 * gross), e.x, 1.5, e.z, [2, 7 * gross], [1, 5], [0.8, 1.5], { f0: F.schnee, f1: 0x9fb4c4, g0: 1.6, g1: 4, bremse: 2, deck: 0.85 });
          schwall('stern', 16, e.x, 4, e.z, [2, 8], [2, 9], [0.5, 1], { f0: F.hellgold, f1: F.glut, g0: 1.1, g1: 0.1, fall: 8 });
          zeichen('risse', { x: e.x, z: e.z, r0: 4 * gross, r1: 4.2 * gross, dauer: 5, farbe: F.weiss, deck: 0.8, ein: 0.01 });
          erschuettere(0.7 * gross);
          break;
        }
        case E.monsterTod:
          schwall('stern', 8, e.x, 1.2, e.z, [1, 4], [2, 6], [0.4, 0.8], { f0: F.hellgold, f1: F.gold, g0: 0.8, g1: 0.1, fall: 6 });
          schwall('rauch', 6, e.x, 0.8, e.z, [1, 3], [1, 2.5], [0.5, 0.8], { f0: F.schnee, g0: 0.9, g1: 2, bremse: 2 });
          teilchen('gemalt', { feld: funke('funkenstern'), x: e.x, y: 1.4, z: e.z, leben: 0.45, g0: 1, g1: 4.2, f0: F.hellgold, deck: 0.9, dreh: zw(0, 6.28) });
          break;
        case E.drache:
          zeichen('runenkreis', { x: e.x, z: e.z, r0: 1, r1: 9, dauer: 1.3, farbe: F.lila, stoss: true, drehV: 1.5 });
          schwall('stern', 20, e.x, 2, e.z, [2, 9], [2, 9], [0.6, 1.2], { f0: F.flieder, f1: F.lila, g0: 1, g1: 0.1, fall: 5 });
          break;
        case E.kauf:
          schwall('stern', 8, e.x, 1.6, e.z, [0.5, 2], [2, 5], [0.4, 0.8], { f0: F.hellgold, f1: F.gold, g0: 0.7, g1: 0.1, fall: 6 });
          break;
        case E.treffer:
          if (e.b >= 25) {
            schwall('weich', 2, e.x, 1.3, e.z, [1, 3], [1, 3], [0.15, 0.3], { f0: F.weiss, g0: 0.4, g1: 0.05, fall: 6 });
            // Der gemalte Funkenstern: je härter der Treffer, desto größer blitzt er auf.
            teilchen('gemalt', { feld: funke('funkenstern'), x: e.x, y: 1.3, z: e.z, leben: 0.22, g0: 0.5, g1: e.b >= 60 ? 2.6 : 1.6, deck: 0.85, dreh: zw(0, 6.28) });
          }
          break;
        case E.vasallTod: {
          // Ein gefallener Ritter löst sich in einem Stern seiner Teamfarbe auf (a = Team).
          const team = TEAM[e.a % 2]!;
          teilchen('gemalt', { feld: funke('funkenstern'), x: e.x, y: 1, z: e.z, leben: 0.34, g0: 0.6, g1: 2.4, f0: F.weiss, f1: team, deck: 0.9, dreh: zw(0, 6.28) });
          schwall('gemalt', 4, e.x, 0.9, e.z, [1, 3], [1.5, 4], [0.35, 0.6], { feld: funke('stern'), f0: team, g0: 0.6, g1: 0.1, fall: 5 });
          schwall('rauch', 3, e.x, 0.5, e.z, [0.5, 1.5], [0.5, 1.5], [0.4, 0.7], { f0: F.schnee, g0: 0.6, g1: 1.4, bremse: 2, deck: 0.6 });
          break;
        }
        default:
          break;
      }
    });

    // -----------------------------------------------------------------------
    // Geschosse: Spur im Flug, Einschlag, wenn sie verschwinden
    // -----------------------------------------------------------------------
    const dabei = new Set<number>();
    for (const g of w.geschosse) {
      dabei.add(g.id);
      const alt = geschosse.current.get(g.id);
      if (alt) {
        alt.x = g.x;
        alt.z = g.z;
      } else geschosse.current.set(g.id, { x: g.x, z: g.z, art: g.art, team: g.team });
      if (!nah(g.x, g.z)) continue;
      switch (g.art) {
        case 'schnee':
          for (let k = faellig(34, dt); k > 0; k -= 1) teilchen('rauch', { x: g.x + zw(-0.2, 0.2), y: 1.3 + zw(-0.2, 0.2), z: g.z + zw(-0.2, 0.2), vx: -g.dx * 2, vz: -g.dz * 2, leben: zw(0.25, 0.45), g0: 0.7, g1: 0.2, f0: F.schnee, dreh: Math.random() * 6 });
          for (let k = faellig(16, dt); k > 0; k -= 1) teilchen('flocke', { x: g.x, y: 1.3, z: g.z, vx: zw(-1.5, 1.5), vy: zw(-0.5, 1.5), vz: zw(-1.5, 1.5), leben: zw(0.4, 0.7), g0: 0.4, g1: 0.15, drehV: zw(-6, 6) });
          break;
        case 'harpune': {
          // Der Donnerspeer: eine Funkenspur, und kleine Blitze zucken um die Spitze.
          for (let k = faellig(70, dt); k > 0; k -= 1) {
            const zurueck = Math.random() * 1.6;
            teilchen('weich', { x: g.x - g.dx * zurueck, y: 1.5 + zw(-0.12, 0.12), z: g.z - g.dz * zurueck, leben: zw(0.2, 0.4), g0: 0.5, g1: 0.05, f0: F.weiss, f1: F.gelb });
          }
          for (let k = faellig(18, dt); k > 0; k -= 1) teilchen('stern', { x: g.x, y: 1.5, z: g.z, vx: zw(-3, 3), vy: zw(0, 3), vz: zw(-3, 3), leben: zw(0.2, 0.4), g0: 0.5, g1: 0.1, f0: F.gelb, f1: F.violett });
          for (let k = faellig(8, dt); k > 0; k -= 1) blitzschlag({ x0: g.x, y0: 1.5, z0: g.z, x1: g.x + zw(-1.5, 1.5), y1: zw(0.4, 2.4), z1: g.z + zw(-1.5, 1.5), dauer: 0.08, farbe: F.strom, dick: 0.05, zittern: 0.4, glieder: 4 });
          break;
        }
        case 'feuer':
          // Der Feuerball: glühender Kern, Flammen und eine Rauchfahne.
          for (let k = faellig(60, dt); k > 0; k -= 1) teilchen('weich', { x: g.x + zw(-0.15, 0.15), y: 1.4 + zw(-0.15, 0.15), z: g.z + zw(-0.15, 0.15), vx: -g.dx * 3, vz: -g.dz * 3, vy: zw(0, 1.5), leben: zw(0.2, 0.4), g0: 0.75, g1: 0.05, f0: F.hellgold, f1: F.feuer });
          for (let k = faellig(18, dt); k > 0; k -= 1) teilchen('rauch', { x: g.x, y: 1.5, z: g.z, vx: -g.dx * 2, vz: -g.dz * 2, vy: zw(0.5, 1.5), leben: zw(0.4, 0.7), g0: 0.4, g1: 1.2, f0: F.russ, deck: 0.5 });
          break;
        case 'lawine': {
          const qx = g.dz;
          const qz = -g.dx;
          for (let k = faellig(110, dt); k > 0; k -= 1) {
            const seite = zw(-2.4, 2.4);
            const vor = zw(-1.6, 0.8);
            teilchen('rauch', { x: g.x + qx * seite + g.dx * vor, y: zw(0.3, 2.2), z: g.z + qz * seite + g.dz * vor, vx: g.dx * g.tempo * 0.45, vz: g.dz * g.tempo * 0.45, vy: zw(0.5, 3.5), leben: zw(0.4, 0.75), g0: zw(1.2, 1.9), g1: zw(2.2, 3.2), f0: F.weiss, f1: F.schnee, bremse: 2, dreh: Math.random() * 6, drehV: zw(-3, 3) });
          }
          for (let k = faellig(30, dt); k > 0; k -= 1) teilchen('flocke', { x: g.x + qx * zw(-2.4, 2.4), y: zw(1, 2.6), z: g.z + qz * zw(-2.4, 2.4), vx: g.dx * 4 + zw(-2, 2), vy: zw(2, 6), vz: g.dz * 4 + zw(-2, 2), leben: zw(0.6, 1.1), g0: 0.5, g1: 0.2, fall: 6, drehV: zw(-5, 5) });
          for (let k = faellig(16, dt); k > 0; k -= 1) teilchen('splitter', { x: g.x + qx * zw(-2.2, 2.2), y: zw(0.5, 1.6), z: g.z + qz * zw(-2.2, 2.2), vx: g.dx * g.tempo * 1.15, vz: g.dz * g.tempo * 1.15, vy: zw(3, 7), leben: zw(0.5, 0.9), g0: 0.8, g1: 0.4, fall: 16, drehV: zw(-12, 12), boden: true });
          erschuettere(0.1);
          break;
        }
        case 'haken': {
          for (let k = faellig(40, dt); k > 0; k -= 1) teilchen('weich', { x: g.x, y: 1.4 + zw(-0.1, 0.1), z: g.z, leben: zw(0.15, 0.3), g0: 0.45, g1: 0.05, f0: F.lachs, f1: F.koralle });
          // Die Kette zurück zur Krabbe (beim Gast kennt die Welt den Werfer nicht immer — dann fliegt die Schere frei).
          const von = einheit(w, g.quelle);
          if (von && !von.tot && zeige(w, von)) blitzschlag({ x0: von.x, y0: 1.3, z0: von.z, x1: g.x, y1: 1.4, z1: g.z, dauer: 0.05, farbe: F.koralle, dick: 0.1, zittern: 0.05, glieder: 4 });
          break;
        }
        case 'ball':
          for (let k = faellig(26, dt); k > 0; k -= 1) teilchen('weich', { x: g.x, y: 1.4, z: g.z, leben: 0.22, g0: 0.42, g1: 0.05, f0: F.weiss, f1: TEAM[g.team % 2]!, deck: 0.8 });
          break;
        case 'kugel':
          for (let k = faellig(34, dt); k > 0; k -= 1) teilchen('weich', { x: g.x + zw(-0.1, 0.1), y: 2.2 + zw(-0.1, 0.1), z: g.z + zw(-0.1, 0.1), vy: zw(0, 1), leben: zw(0.2, 0.4), g0: 0.55, g1: 0.05, f0: F.hellgold, f1: F.feuer });
          break;
        case 'frost': {
          // Der Frostbolzen der Eistürme: eine Spur aus Reif in Teamfarbe, dazu ein paar Flocken.
          const y = frostHoehe(w, g.team, g.x, g.z);
          for (let k = faellig(44, dt); k > 0; k -= 1) teilchen('weich', { x: g.x + zw(-0.1, 0.1), y: y + zw(-0.1, 0.1), z: g.z + zw(-0.1, 0.1), leben: zw(0.2, 0.35), g0: 0.6, g1: 0.05, f0: F.weiss, f1: TEAM[g.team % 2]! });
          for (let k = faellig(10, dt); k > 0; k -= 1) teilchen('flocke', { x: g.x, y, z: g.z, vx: zw(-1, 1), vy: zw(-0.5, 1), vz: zw(-1, 1), leben: zw(0.3, 0.6), g0: 0.3, g1: 0.1, drehV: zw(-6, 6) });
          break;
        }
        default:
          break;
      }
    }
    for (const [id, g] of geschosse.current) {
      if (dabei.has(id)) continue;
      geschosse.current.delete(id);
      if (!nah(g.x, g.z)) continue;
      switch (g.art) {
        case 'schnee':
          zeichen('frostkreis', { x: g.x, z: g.z, r0: 0.5, r1: 1.9, dauer: 0.6, farbe: F.weiss, stoss: true });
          schwall('rauch', 12, g.x, 1.2, g.z, [1, 5], [0.5, 3.5], [0.35, 0.6], { f0: F.weiss, g0: 0.8, g1: 1.7, bremse: 4 });
          schwall('flocke', 12, g.x, 1.2, g.z, [1, 5], [1, 5], [0.5, 0.9], { g0: 0.5, g1: 0.2, fall: 7, drehV: 5 });
          break;
        case 'harpune':
          zeichen('blitzkreis', { x: g.x, z: g.z, r0: 0.5, r1: 2.8, dauer: 0.6, farbe: F.gelb, stoss: true, ein: 0.02 });
          zeichen('stossring', { x: g.x, z: g.z, r0: 0.4, r1: 3.4, dauer: 0.35, farbe: F.strom, stoss: true });
          for (let k = 0; k < 4; k += 1) blitzschlag({ x0: g.x + zw(-1, 1), y0: 9, z0: g.z + zw(-1, 1), x1: g.x, y1: 0.4, z1: g.z, dauer: zw(0.2, 0.35), farbe: k % 2 === 0 ? F.strom : F.violett, dick: zw(0.1, 0.18), zittern: 0.6, glieder: 6 });
          schwall('stern', 14, g.x, 1.3, g.z, [2, 7], [2, 7], [0.3, 0.6], { f0: F.gelb, f1: F.weiss, g0: 0.7, g1: 0.1, fall: 8 });
          erschuettere(0.2);
          break;
        case 'feuer':
          zeichen('glutkreis', { x: g.x, z: g.z, r0: 0.4, r1: 2, dauer: 0.5, farbe: F.glut, stoss: true });
          zeichen('stossring', { x: g.x, z: g.z, r0: 0.3, r1: 2.2, dauer: 0.3, farbe: F.feuer, stoss: true });
          schwall('weich', 14, g.x, 1.4, g.z, [2, 6], [1, 5], [0.25, 0.5], { f0: F.hellgold, f1: F.feuer, g0: 0.7, g1: 0.05, fall: 6 });
          schwall('rauch', 6, g.x, 1.4, g.z, [1, 3], [1, 3], [0.5, 0.8], { f0: F.russ, g0: 0.6, g1: 1.6, deck: 0.5 });
          break;
        case 'lawine':
          schwall('rauch', 28, g.x, 1, g.z, [2, 8], [1, 5], [0.6, 1.1], { f0: F.weiss, f1: F.schnee, g0: 1.6, g1: 3.6, bremse: 2.5 });
          schwall('flocke', 22, g.x, 1.5, g.z, [2, 7], [2, 7], [0.8, 1.4], { g0: 0.5, g1: 0.25, fall: 5, drehV: 4 });
          break;
        case 'haken':
          zeichen('stossring', { x: g.x, z: g.z, r0: 0.3, r1: 2.2, dauer: 0.3, farbe: F.koralle, stoss: true });
          schwall('stern', 8, g.x, 1.4, g.z, [2, 5], [1, 4], [0.25, 0.5], { f0: F.weiss, f1: F.koralle, g0: 0.7, g1: 0.1, fall: 8 });
          break;
        case 'ball':
          schwall('stern', 3, g.x, 1.3, g.z, [1, 3], [0.5, 2.5], [0.15, 0.3], { f0: F.weiss, f1: TEAM[g.team % 2]!, g0: 0.6, g1: 0.05 });
          break;
        case 'frost':
          zeichen('frostkreis', { x: g.x, z: g.z, r0: 0.3, r1: 1.7, dauer: 0.45, farbe: F.eis, stoss: true, drehV: 2 });
          schwall('splitter', 5, g.x, 1.3, g.z, [1, 4], [1, 4], [0.25, 0.45], { g0: 0.35, g1: 0.15, fall: 12, drehV: 8, boden: true });
          schwall('weich', 5, g.x, 1.3, g.z, [1, 3], [0.5, 2], [0.15, 0.3], { f0: F.weiss, f1: TEAM[g.team % 2]!, g0: 0.5, g1: 0.05 });
          break;
        case 'kugel':
          zeichen('stossring', { x: g.x, z: g.z, r0: 0.3, r1: 1.6, dauer: 0.25, farbe: F.glut, stoss: true });
          schwall('weich', 6, g.x, 1.4, g.z, [1, 4], [1, 4], [0.2, 0.4], { f0: F.hellgold, f1: F.feuer, g0: 0.45, g1: 0.05, fall: 8 });
          break;
        // Die Geschosse der Auto-Angriffe (19.12.2026): je Element ein gemalter Einschlag.
        case 'splitter':
          teilchen('gemalt', { feld: funke('froststern'), x: g.x, y: 1.3, z: g.z, leben: 0.3, g0: 0.6, g1: 2.1, deck: 0.9, dreh: zw(0, 6.28) });
          schwall('gemalt', 3, g.x, 1.3, g.z, [1, 3], [1, 3], [0.3, 0.5], { feld: funke('eissplitter'), g0: 0.6, g1: 0.2, fall: 8, drehV: 4 });
          break;
        case 'glut':
          teilchen('gemalt', { feld: funke('flamme'), x: g.x, y: 1.5, z: g.z, vy: 1.6, leben: 0.38, g0: 0.8, g1: 1.9, deck: 0.9 });
          schwall('gemalt', 3, g.x, 1.3, g.z, [0.5, 2], [1, 3], [0.35, 0.6], { feld: funke('glut'), g0: 0.8, g1: 0.3, fall: 3 });
          break;
        case 'funke':
          teilchen('gemalt', { feld: funke('blitzring'), x: g.x, y: 1.3, z: g.z, leben: 0.28, g0: 0.6, g1: 2.3, deck: 0.9, dreh: zw(0, 6.28) });
          teilchen('gemalt', { feld: funke('blitz'), x: g.x, y: 1.7, z: g.z, leben: 0.2, g0: 1.5, g1: 1.1, deck: 0.95, dreh: zw(-0.5, 0.5) });
          break;
        case 'kiesel':
          teilchen('gemalt', { feld: funke('funkenstern'), x: g.x, y: 1.2, z: g.z, leben: 0.24, g0: 0.5, g1: 1.8, f0: 0xffd9a0, deck: 0.85, dreh: zw(0, 6.28) });
          schwall('splitter', 4, g.x, 1.2, g.z, [1, 4], [1, 4], [0.3, 0.5], { f0: F.braun, g0: 0.35, g1: 0.15, fall: 12, drehV: 8, boden: true });
          break;
        case 'schatten':
          teilchen('gemalt', { feld: funke('schattenwisch'), x: g.x, y: 1.5, z: g.z, vy: 1, leben: 0.45, g0: 0.9, g1: 2, deck: 0.9 });
          schwall('gemalt', 2, g.x, 1.3, g.z, [0.5, 2], [0.5, 2], [0.3, 0.5], { feld: funke('seelenkugel'), g0: 0.7, g1: 0.2, drehV: 3 });
          break;
        default:
          break;
      }
    }

    // -----------------------------------------------------------------------
    // Felder: Glutfeld, Eisloch, Riesenbrocken, Eiswirbel, Mahlstrom
    // -----------------------------------------------------------------------
    wellen.current += dt;
    const welle = wellen.current > 0.55;
    if (welle) wellen.current = 0;
    dabei.clear();
    for (const f of w.felder) {
      dabei.add(f.id);
      const frisch = !felder.current.has(f.id);
      felder.current.set(f.id, { x: f.x, z: f.z, r: f.r, art: f.art });
      if (!nah(f.x, f.z)) continue;
      if (f.art === 'feuer') {
        if (frisch) {
          zeichen('stossring', { x: f.x, z: f.z, r0: 0.4, r1: f.r * 1.2, dauer: 0.35, farbe: F.glut, stoss: true });
          for (let k = 0; k < 18; k += 1) {
            const [px, pz] = inScheibe(f.x, f.z, f.r * 0.9);
            teilchen('flamme', { x: px, y: 0.8, z: pz, vy: zw(3, 6), leben: zw(0.35, 0.6), g0: 1.6, g1: 0.5 });
          }
          schwall('weich', 14, f.x, 0.6, f.z, [2, 6], [3, 8], [0.5, 0.9], { f0: F.hellgold, f1: F.feuer, g0: 0.3, g1: 0.05, fall: 7 });
        }
        for (let k = faellig(46, dt); k > 0; k -= 1) {
          const [px, pz] = inScheibe(f.x, f.z, f.r * 0.92);
          teilchen('flamme', { x: px, y: 0.7, z: pz, vy: zw(1.6, 3.6), leben: zw(0.4, 0.75), g0: zw(1.2, 2), g1: 0.4, dreh: zw(-0.25, 0.25) });
        }
        for (let k = faellig(16, dt); k > 0; k -= 1) {
          const [px, pz] = inScheibe(f.x, f.z, f.r);
          teilchen('weich', { x: px, y: 0.4, z: pz, vx: zw(-0.6, 0.6), vy: zw(2, 5.5), vz: zw(-0.6, 0.6), leben: zw(0.8, 1.5), g0: 0.2, g1: 0.04, f0: F.hellgold, f1: F.feuer });
        }
        for (let k = faellig(5, dt); k > 0; k -= 1) {
          const [px, pz] = inScheibe(f.x, f.z, f.r * 0.7);
          teilchen('rauch', { x: px, y: 2, z: pz, vy: zw(1.5, 2.6), leben: zw(1, 1.6), g0: 0.9, g1: 2.4, f0: F.russ, deck: 0.4, drehV: zw(-1, 1) });
        }
      } else if (f.art === 'anker') {
        if (frisch) {
          zeichen('stossring', { x: f.x, z: f.z, r0: 0.4, r1: 2.8, dauer: 0.4, farbe: F.eisblau, stoss: true });
          schwall('tropfen', 14, f.x, 0.3, f.z, [0.8, 3], [4, 8], [0.6, 0.9], { g0: 0.45, g1: 0.2, fall: 18 });
          schwall('splitter', 9, f.x, 0.4, f.z, [2, 5], [3, 6], [0.5, 0.8], { g0: 0.7, g1: 0.3, fall: 16, drehV: 9, boden: true });
        }
        if (welle) zeichen('stossring', { x: f.x, z: f.z, r0: 0.2, r1: 1.15, dauer: 1, farbe: F.eis, deck: 0.8 });
        for (let k = faellig(2.5, dt); k > 0; k -= 1) {
          const [px, pz] = inScheibe(f.x, f.z, 0.8);
          teilchen('tropfen', { x: px, y: 0.2, z: pz, vy: zw(2, 4), leben: 0.5, g0: 0.25, g1: 0.1, fall: 12 });
        }
      } else if (f.art === 'brocken') {
        if (frisch) zeichen('runenkreis', { x: f.x, z: f.z, r0: f.r * 1.15, r1: f.r, dauer: f.dauer, farbe: F.bernstein, drehV: 3, deck: 0.95 });
        // Der Brocken zieht einen Schweif aus Eisstaub hinter sich her.
        const hoch = (f.uhr / f.dauer) * 26 + 0.4;
        for (let k = faellig(50, dt); k > 0; k -= 1) teilchen('weich', { x: f.x + zw(-0.5, 0.5), y: hoch + zw(0.5, 2.5), z: f.z + zw(-0.5, 0.5), vy: 4, leben: zw(0.25, 0.5), g0: 1.4, g1: 0.2, f0: F.weiss, f1: F.eisblau, deck: 0.85 });
        for (let k = faellig(14, dt); k > 0; k -= 1) teilchen('splitter', { x: f.x + zw(-0.8, 0.8), y: hoch + 1, z: f.z + zw(-0.8, 0.8), vx: zw(-2, 2), vy: zw(2, 6), vz: zw(-2, 2), leben: 0.5, g0: 0.6, g1: 0.2, drehV: zw(-9, 9) });
      } else if (f.art === 'wirbel') {
        if (frisch) {
          zeichen('frostkreis', { x: f.x, z: f.z, r0: 0.6, r1: f.r, dauer: 0.7, farbe: F.weiss, stoss: true, drehV: -3 });
          zeichen('stossring', { x: f.x, z: f.z, r0: 0.5, r1: f.r * 1.15, dauer: 0.4, farbe: F.eisblau, stoss: true });
        }
        // Der Schneesturm: Flocken, Splitter und Schneefetzen kreisen und steigen.
        for (let k = faellig(60, dt); k > 0; k -= 1) {
          const a = Math.random() * Math.PI * 2;
          const d = zw(0.25, 1) * f.r;
          teilchen('flocke', { x: f.x + Math.sin(a) * d, y: zw(0.2, 1.5), z: f.z + Math.cos(a) * d, cx: f.x, cz: f.z, kreis: zw(4, 6.5), vy: zw(1.5, 4.5), leben: zw(0.6, 1), g0: zw(0.35, 0.6), g1: 0.2, drehV: zw(-6, 6) });
        }
        for (let k = faellig(18, dt); k > 0; k -= 1) {
          const a = Math.random() * Math.PI * 2;
          const d = zw(0.7, 1) * f.r;
          teilchen('splitter', { x: f.x + Math.sin(a) * d, y: zw(0.4, 2.4), z: f.z + Math.cos(a) * d, cx: f.x, cz: f.z, kreis: zw(6, 8), vy: zw(0, 1.5), leben: zw(0.5, 0.8), g0: 0.7, g1: 0.35, drehV: zw(-10, 10) });
        }
        for (let k = faellig(16, dt); k > 0; k -= 1) {
          const a = Math.random() * Math.PI * 2;
          const d = zw(0.4, 1) * f.r;
          teilchen('rauch', { x: f.x + Math.sin(a) * d, y: zw(0.3, 1), z: f.z + Math.cos(a) * d, cx: f.x, cz: f.z, kreis: zw(3, 5), vy: zw(1, 3), leben: zw(0.5, 0.9), g0: 1, g1: 2.2, f0: F.schnee, deck: 0.55 });
        }
      } else if (f.art === 'strudel') {
        // Mahlstrom: Das Eis bricht auf, das Wasser dreht sich und zieht alles zur Mitte.
        if (frisch) {
          zeichen('stossring', { x: f.x, z: f.z, r0: 0.5, r1: f.r * 1.15, dauer: 0.45, farbe: F.eisblau, stoss: true });
          schwall('tropfen', 24, f.x, 0.3, f.z, [2, 7], [4, 9], [0.6, 1], { g0: 0.5, g1: 0.2, fall: 18 });
          schwall('splitter', 14, f.x, 0.4, f.z, [3, 8], [3, 7], [0.5, 0.9], { g0: 0.7, g1: 0.3, fall: 16, drehV: 9, boden: true });
          erschuettere(0.3);
        }
        if (frisch || welle) {
          zeichen('strudel', { x: f.x, z: f.z, r0: f.r, r1: f.r * 0.55, dauer: 0.9, farbe: F.wasser, drehV: 7, deck: 0.85 });
          zeichen('stossring', { x: f.x, z: f.z, r0: f.r, r1: f.r * 0.3, dauer: 0.8, farbe: F.eis, deck: 0.5 });
        }
        for (let k = faellig(40, dt); k > 0; k -= 1) {
          const a = Math.random() * Math.PI * 2;
          const d = zw(0.3, 1) * f.r;
          teilchen('tropfen', { x: f.x + Math.sin(a) * d, y: zw(0.2, 0.6), z: f.z + Math.cos(a) * d, cx: f.x, cz: f.z, kreis: zw(3.5, 6), vx: -Math.sin(a) * 2, vz: -Math.cos(a) * 2, vy: zw(0.5, 2), leben: zw(0.5, 0.9), g0: 0.35, g1: 0.12, fall: 5 });
        }
        for (let k = faellig(12, dt); k > 0; k -= 1) {
          const a = Math.random() * Math.PI * 2;
          const d = zw(0.5, 1) * f.r;
          teilchen('rauch', { x: f.x + Math.sin(a) * d, y: zw(0.2, 0.7), z: f.z + Math.cos(a) * d, cx: f.x, cz: f.z, kreis: zw(2.5, 4), vy: zw(0.3, 1.2), leben: zw(0.6, 1), g0: 0.8, g1: 1.8, f0: F.eis, deck: 0.4 });
        }
      }
    }
    for (const [id, f] of felder.current) {
      if (dabei.has(id)) continue;
      felder.current.delete(id);
      if (!nah(f.x, f.z)) continue;
      if (f.art === 'feuer') schwall('rauch', 10, f.x, 1, f.z, [0.5, 2.5], [1.5, 3], [0.9, 1.5], { f0: F.russ, g0: 1, g1: 2.6, deck: 0.45 });
      else if (f.art === 'wirbel') schwall('flocke', 26, f.x, 1.5, f.z, [3, 9], [1, 5], [0.7, 1.2], { g0: 0.5, g1: 0.2, fall: 4, drehV: 5 });
      else if (f.art === 'anker') schwall('splitter', 6, f.x, 0.3, f.z, [0.5, 2], [1.5, 3.5], [0.4, 0.7], { g0: 0.5, g1: 0.25, fall: 12, boden: true });
      else if (f.art === 'strudel') schwall('tropfen', 18, f.x, 0.3, f.z, [1, 4], [3, 7], [0.5, 0.9], { g0: 0.45, g1: 0.2, fall: 16 });
    }

    // -----------------------------------------------------------------------
    // Eiswände: Kristalle brechen aus dem Boden
    // -----------------------------------------------------------------------
    dabei.clear();
    for (const m of w.mauern) {
      dabei.add(m.id);
      if (!zeige(w, m) || !nah(m.x, m.z)) continue;
      const ax = Math.cos(m.rich);
      const az = Math.sin(m.rich);
      if (!mauern.current.has(m.id)) {
        mauern.current.add(m.id);
        zeichen('frostkreis', { x: m.x, z: m.z, r0: 0.6, r1: m.halb + 1.4, dauer: 0.8, farbe: F.weiss, stoss: true });
        for (let d = -m.halb; d <= m.halb; d += 0.6) {
          const px = m.x + ax * d;
          const pz = m.z + az * d;
          schwall('splitter', 3, px, 0.4, pz, [0.5, 3], [4, 9], [0.5, 0.9], { g0: 0.8, g1: 0.35, fall: 16, drehV: 9, boden: true });
          schwall('rauch', 2, px, 0.4, pz, [0.5, 2.5], [0.5, 2], [0.5, 0.8], { f0: F.schnee, g0: 0.9, g1: 2, bremse: 2 });
          schwall('flocke', 1, px, 2, pz, [0.5, 2], [2, 5], [0.8, 1.3], { g0: 0.5, g1: 0.2, fall: 4, drehV: 4 });
        }
      }
      // Im Stand glitzert sie, und kalter Dunst kriecht um den Fuß.
      for (let k = faellig(3, dt); k > 0; k -= 1) {
        const d = zw(-m.halb, m.halb);
        teilchen('stern', { x: m.x + ax * d, y: zw(1, 3.4), z: m.z + az * d, leben: zw(0.3, 0.6), g0: 0.1, g1: 0.9, f0: F.weiss, f1: F.eis });
      }
      for (let k = faellig(2, dt); k > 0; k -= 1) {
        const d = zw(-m.halb, m.halb);
        teilchen('rauch', { x: m.x + ax * d, y: 0.3, z: m.z + az * d, vx: zw(-0.6, 0.6), vz: zw(-0.6, 0.6), leben: zw(0.9, 1.5), g0: 0.8, g1: 1.8, f0: F.eis, deck: 0.4 });
      }
    }
    for (const id of mauern.current) if (!dabei.has(id)) mauern.current.delete(id);

    // -----------------------------------------------------------------------
    // Zustände an den Einheiten
    // -----------------------------------------------------------------------
    const zustand = (e: Einheit, kopf: number): void => {
      const m = merk.current.get(e.id) ?? { gefroren: false };
      if (!merk.current.has(e.id)) merk.current.set(e.id, m);
      const gefroren = !e.tot && e.gefroren > 0;
      const eben = gefroren && !m.gefroren;
      m.gefroren = gefroren;
      if (e.tot || !zeige(w, e) || !nah(e.x, e.z)) return;
      if (eben) {
        // Frostschock: der Eisring mit den Schneeflocken, und ein Eisstrahl vom Werfer.
        zeichen('frostkreis', { x: e.x, z: e.z, r0: 0.7, r1: 2.9 + e.r, dauer: 1.7, farbe: F.weiss, stoss: true, drehV: 0.9, folgt: e.id });
        zeichen('stossring', { x: e.x, z: e.z, r0: 0.4, r1: 3.6, dauer: 0.4, farbe: F.frost, stoss: true });
        schwall('flocke', 18, e.x, 1.4, e.z, [1.5, 5], [1, 5], [0.8, 1.4], { g0: 0.6, g1: 0.25, fall: 4, drehV: 5 });
        schwall('splitter', 10, e.x, 0.6, e.z, [1, 4], [3, 7], [0.5, 0.9], { g0: 0.8, g1: 0.3, fall: 15, drehV: 9, boden: true });
        schwall('weich', 10, e.x, 1.4, e.z, [1, 4], [0, 3], [0.3, 0.6], { f0: F.weiss, f1: F.frost, g0: 0.8, g1: 0.1 });
        const von = frostVon.current;
        if (jetzt - von.zeit < 0.5) {
          blitzschlag({ x0: von.x, y0: 1.8, z0: von.z, x1: e.x, y1: 1.4, z1: e.z, dauer: 0.3, farbe: F.frost, dick: 0.22, zittern: 0.22, glieder: 7 });
          const lang = Math.hypot(e.x - von.x, e.z - von.z);
          for (let d = 0.8; d < lang; d += 0.7) {
            const t = d / lang;
            teilchen('flocke', { x: von.x + (e.x - von.x) * t, y: 1.6, z: von.z + (e.z - von.z) * t, vx: zw(-1, 1), vy: zw(0.5, 2), vz: zw(-1, 1), leben: zw(0.4, 0.8), g0: 0.5, g1: 0.2, drehV: zw(-6, 6) });
          }
          von.zeit = -9;
        }
      }
      if (e.betaeubt > 0) {
        if (gefroren) {
          for (let k = faellig(6, dt); k > 0; k -= 1) teilchen('flocke', { x: e.x + zw(-1.2, 1.2), y: kopf + zw(0, 0.8), z: e.z + zw(-1.2, 1.2), vy: -1.2, leben: zw(0.8, 1.2), g0: 0.4, g1: 0.2, drehV: zw(-3, 3) });
        } else {
          // Sterne kreisen um den Kopf.
          for (let k = faellig(9, dt); k > 0; k -= 1) teilchen('stern', { x: e.x + 0.75 + e.r * 0.3, y: kopf + zw(-0.1, 0.1), z: e.z, cx: e.x, cz: e.z, kreis: 8, leben: 0.55, g0: 0.6, g1: 0.25, f0: F.gelb, f1: F.hellgold, drehV: 6 });
        }
      }
      if (e.geladen > 0 && Math.random() < dt * 7) {
        const a = Math.random() * 6.28;
        const b = a + zw(1.5, 3);
        const r = e.r + 0.5;
        blitzschlag({ x0: e.x + Math.sin(a) * r, y0: zw(0.4, kopf), z0: e.z + Math.cos(a) * r, x1: e.x + Math.sin(b) * r, y1: zw(0.4, kopf), z1: e.z + Math.cos(b) * r, dauer: 0.14, farbe: F.strom, dick: 0.05, zittern: 0.3, glieder: 4 });
      }
      if (e.brennt > 0) {
        for (let k = faellig(9, dt); k > 0; k -= 1) teilchen('flamme', { x: e.x + zw(-0.5, 0.5) * (1 + e.r * 0.4), y: zw(0.6, kopf - 0.6), z: e.z + zw(-0.5, 0.5) * (1 + e.r * 0.4), vy: zw(1.5, 3), leben: zw(0.3, 0.5), g0: 0.8, g1: 0.2 });
        for (let k = faellig(5, dt); k > 0; k -= 1) teilchen('weich', { x: e.x + zw(-0.5, 0.5), y: kopf - 0.6, z: e.z + zw(-0.5, 0.5), vy: zw(2, 4), leben: zw(0.5, 0.9), g0: 0.16, g1: 0.04, f0: F.hellgold, f1: F.feuer });
      }
      if (e.wurzel > 0) {
        for (let k = faellig(5, dt); k > 0; k -= 1) teilchen('splitter', { x: e.x + zw(-0.9, 0.9), y: 0.2, z: e.z + zw(-0.9, 0.9), vy: zw(1.5, 3), leben: zw(0.4, 0.7), g0: 0.5, g1: 0.2, drehV: zw(-4, 4) });
      } else if (e.langsam > 0 && !gefroren) {
        for (let k = faellig(4, dt); k > 0; k -= 1) teilchen('flocke', { x: e.x + zw(-0.8, 0.8), y: zw(0.3, 1.2), z: e.z + zw(-0.8, 0.8), vy: zw(-0.6, 0.4), leben: zw(0.6, 1), g0: 0.35, g1: 0.15, drehV: zw(-3, 3) });
      }
      if (e.stumm > 0) for (let k = faellig(3, dt); k > 0; k -= 1) teilchen('note', { x: e.x + zw(-0.5, 0.5), y: kopf, z: e.z, vy: -1.4, leben: 0.6, g0: 0.7, g1: 0.2, f0: F.lila, dreh: Math.PI });
      if (e.schwach > 0) for (let k = faellig(4, dt); k > 0; k -= 1) teilchen('weich', { x: e.x + zw(-0.7, 0.7), y: zw(1, kopf), z: e.z + zw(-0.7, 0.7), vy: -1.6, leben: zw(0.5, 0.8), g0: 0.3, g1: 0.08, f0: F.staub, f1: F.braun, deck: 0.8 });
      if (e.wund > 0) for (let k = faellig(4, dt); k > 0; k -= 1) teilchen('weich', { x: e.x + zw(-0.7, 0.7), y: zw(0.8, kopf - 0.4), z: e.z + zw(-0.7, 0.7), vy: zw(0.5, 1.5), leben: zw(0.4, 0.7), g0: 0.28, g1: 0.06, f0: F.rot, deck: 0.85 });
    };
    for (const m of w.monster) zustand(m, 2.4 + m.r);
    for (const v of w.vasallen) zustand(v, 2.2);
    if (merk.current.size > 160) {
      // Tote Vasallen aus dem Gedächtnis streichen.
      const lebt = new Set<number>([...w.vasallen.map((v) => v.id), ...w.monster.map((m) => m.id), ...w.helden.map((h) => h.id)]);
      for (const id of merk.current.keys()) if (!lebt.has(id)) merk.current.delete(id);
    }

    // -----------------------------------------------------------------------
    // Champions: Zustände, dazu Rutscher, Galopp, Kaiser/Riesenpanda und der Zauberschild
    // -----------------------------------------------------------------------
    for (const h of w.helden as Held[]) {
      const kaiser = !h.tot && h.kaiserUhr > 0;
      const kopf = PINGUIN.hoehe * (kaiser ? 1.33 : 1);
      zustand(h, kopf);
      const alt = helden.current.get(h.id) ?? { x: h.x, z: h.z, rutscht: false, kaiser: false };
      const rutscht = !h.tot && h.rutschUhr > 0;
      const sichtbar = !h.tot && zeige(w, h) && nah(h.x, h.z);
      if (sichtbar) {
        // Wirkzeit: Was er gerade ausholt, baut sich sichtbar auf (aufbau.ts).
        const wirkt = wirkStand(h);
        if (wirkt) aufbau(w, h, wirkt.f, wirkt.anteil, dt);
        if (rutscht) {
          const l = Math.hypot(h.rutschX, h.rutschZ) || 1;
          const dx = h.rutschX / l;
          const dz = h.rutschZ / l;
          if (!alt.rutscht) {
            zeichen('stossring', { x: h.x, z: h.z, r0: 0.5, r1: 2.6, dauer: 0.3, farbe: F.eisblau, stoss: true });
            schwall('rauch', 10, h.x, 0.5, h.z, [1, 4], [1, 3], [0.3, 0.6], { f0: F.schnee, g0: 0.8, g1: 1.8, bremse: 3 });
          }
          // Schneegischt an beiden Seiten, wie ein Boot im Wasser.
          for (const seite of [-1, 1]) {
            for (let k = faellig(26, dt); k > 0; k -= 1) teilchen('rauch', { x: h.x - dx * 0.6 + dz * seite * 0.6, y: 0.4, z: h.z - dz * 0.6 - dx * seite * 0.6, vx: -dx * 2 + dz * seite * zw(2, 4.5), vz: -dz * 2 - dx * seite * zw(2, 4.5), vy: zw(1.5, 3.5), fall: 7, leben: zw(0.35, 0.6), g0: 0.5, g1: 1.3, f0: F.weiss, f1: F.schnee });
            for (let k = faellig(8, dt); k > 0; k -= 1) teilchen('flocke', { x: h.x - dx * 0.8 + dz * seite * 0.7, y: 0.6, z: h.z - dz * 0.8 - dx * seite * 0.7, vx: dz * seite * zw(2, 5), vz: -dx * seite * zw(2, 5), vy: zw(2, 5), fall: 8, leben: zw(0.5, 0.8), g0: 0.4, g1: 0.15, drehV: zw(-6, 6) });
          }
          for (let k = faellig(26, dt); k > 0; k -= 1) teilchen('weich', { x: h.x - dx * zw(0.5, 2), y: zw(0.4, 1), z: h.z - dz * zw(0.5, 2), leben: 0.25, g0: 0.7, g1: 0.1, f0: F.weiss, f1: F.eisblau, deck: 0.6 });
        }
        // Galopp: Hufstaub hinter der Giraffe, solange sie rennt.
        if (h.eile > 0 && h.bewegt) {
          for (let k = faellig(22, dt); k > 0; k -= 1) teilchen('rauch', { x: h.x - Math.sin(h.rich) * 0.9 + zw(-0.4, 0.4), y: 0.3, z: h.z - Math.cos(h.rich) * 0.9 + zw(-0.4, 0.4), vy: zw(0.5, 1.8), leben: zw(0.3, 0.55), g0: 0.5, g1: 1.3, f0: F.staub, deck: 0.6 });
          for (let k = faellig(8, dt); k > 0; k -= 1) teilchen('stern', { x: h.x + zw(-0.6, 0.6), y: 0.3, z: h.z + zw(-0.6, 0.6), vy: zw(1, 3), leben: zw(0.2, 0.4), g0: 0.4, g1: 0.05, f0: F.hellgold, f1: F.bernstein });
        }
        if (kaiser) {
          if (!alt.kaiser) {
            // Die Krönung: eine goldene Lichtsäule.
            zeichen('kronenkreis', { x: h.x, z: h.z, r0: 0.6, r1: 3.8, dauer: 0.7, farbe: F.gold, stoss: true, drehV: 3, folgt: h.id });
            zeichen('stossring', { x: h.x, z: h.z, r0: 0.5, r1: 5.5, dauer: 0.45, farbe: F.hellgold, stoss: true });
            for (let k = 0; k < 40; k += 1) {
              const [px, pz] = inScheibe(h.x, h.z, 1.2);
              teilchen('weich', { x: px, y: zw(0, 2), z: pz, vy: zw(7, 15), leben: zw(0.4, 0.8), g0: 0.7, g1: 0.1, f0: F.hellgold, f1: F.gold });
            }
            schwall('stern', 18, h.x, 2.5, h.z, [2, 6], [1, 6], [0.5, 0.9], { f0: F.hellgold, f1: F.gold, g0: 1, g1: 0.1, fall: 5 });
            erschuettere(0.2);
          }
          for (let k = faellig(9, dt); k > 0; k -= 1) {
            const a = Math.random() * 6.28;
            teilchen('stern', { x: h.x + Math.sin(a) * 1.5, y: zw(0.3, 2), z: h.z + Math.cos(a) * 1.5, cx: h.x, cz: h.z, kreis: 2.5, vy: zw(1.5, 3.2), leben: zw(0.6, 1), g0: 0.5, g1: 0.1, f0: F.hellgold, f1: F.gold });
          }
        } else if (alt.kaiser) schwall('stern', 10, h.x, 2, h.z, [1, 3], [0, 2], [0.4, 0.7], { f0: F.gold, g0: 0.6, g1: 0.1, fall: 4 });
        if (h.bann > 0) {
          for (let k = faellig(7, dt); k > 0; k -= 1) {
            const a = Math.random() * 6.28;
            const b = zw(0.2, 2.8);
            const r = 1.9 * Math.sin(Math.min(Math.PI - 0.3, 0.5 + b));
            // Spiegeleis glitzert in allen Farben, die Steinhaut staubt sandfarben.
            teilchen('stern', { x: h.x + Math.sin(a) * r, y: 0.4 + b, z: h.z + Math.cos(a) * r, leben: zw(0.25, 0.5), g0: 0.15, g1: 0.9, f0: h.kit.includes('steinhaut') ? F.staub : GLANZ[Math.floor(Math.random() * GLANZ.length)]! });
          }
        }
      }
      alt.x = h.x;
      alt.z = h.z;
      alt.rutscht = rutscht;
      alt.kaiser = kaiser;
      helden.current.set(h.id, alt);
    }
  });
  return null;
}
