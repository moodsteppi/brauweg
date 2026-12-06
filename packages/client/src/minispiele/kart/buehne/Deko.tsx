/**
 * Deko am Burghof-Ring (Strecke 2.0): Strohballen, wo man ins Gras rutschen
 * kann, Fachwerkhäuser Wand an Wand entlang der Gasse, Burgmauer um den
 * erhöhten Hof, Laternen, Zuschauer am Start, Türme an Tor und Wendel und
 * weiter draußen Bäume, Häuser und Stände.
 *
 * Alles als `Modellschar` (eine Schar je Modell, CLAUDE.md „Context Lost")
 * und mit `boden`, denn die Fahrbahn liegt jetzt nicht mehr überall auf 0.
 */

import { useMemo } from 'react';

import { Modellschar, type Scharteil, useModelle } from '../../golf/neu/stoffe';
import { WAND } from '../physik';
import { abtastungBei, imWasser, ortAufWeg, randVon, type Strecke } from '../strecke';
import { KURS, STROH_ABSTAND, blumenLuecke, freiVonStrecke, gradAus, zufall } from './gemeinsam';

interface Dekoplan {
  scharen: Record<string, Scharteil[]>;
}

/** Ab dieser Höhe gilt ein Platz als erhöht (Burghof): Dort steht Mauer statt Stroh. */
const ERHOEHT = 1;

function dekoplan(strecke: Strecke): Dekoplan {
  const r = zufall(2026);
  const scharen: Record<string, Scharteil[]> = {};
  const dazu = (modell: string, t: Scharteil) => (scharen[modell] ??= []).push(t);
  const belegt: { x: number; z: number; r: number }[] = [];
  const frei = (x: number, z: number, rad: number): boolean => belegt.every((b) => (b.x - x) ** 2 + (b.z - z) ** 2 > (b.r + rad) ** 2);
  const merke = (x: number, z: number, rad: number) => belegt.push({ x, z, r: rad });
  const L = strecke.laenge;

  // Gasse: Fachwerkhäuser Wand an Wand, die Front zur Fahrbahn. Sie stehen auf dem Gehsteig-Rand.
  for (let s = 0; s < L; s += 6.2) {
    const q = abtastungBei(strecke, s);
    if (q.art !== 'gasse') continue;
    for (const seite of [-1, 1]) {
      const o = ortAufWeg(strecke, s, seite * (q.halb + 1.6 + 3));
      if (!freiVonStrecke(strecke, o.x, o.z, q.halb + 3.5) || !frei(o.x, o.z, 2.6)) continue;
      merke(o.x, o.z, 2.6);
      dazu('fachwerkhaus', { x: o.x, y: o.z, boden: q.y - 0.3, mass: 6 + r() * 0.5, dreh: gradAus(o.tx, o.tz) - seite * 90 });
    }
  }

  // Ränder: Stroh, wo man ins Gras rutschen kann; auf dem erhöhten Hof Burgmauer.
  for (let s = 0; s < L; s += STROH_ABSTAND) {
    const q = abtastungBei(strecke, s);
    // Auf der Weide steht statt Stroh ein Holzzaun (Weide.tsx).
    if (!randVon(q.art).gras || q.art === 'weide') continue;
    // Hier steht ein Blumenbusch (Rand.tsx).
    if (blumenLuecke(s, L, q.art, q.y)) continue;
    const mauer = q.art === 'platz' && q.y > ERHOEHT;
    for (const seite of [-1, 1]) {
      const wand = q.halb + WAND + 0.6;
      const o = ortAufWeg(strecke, s, seite * wand);
      if (!freiVonStrecke(strecke, o.x, o.z, wand - 0.5)) continue;
      if (mauer) {
        // Mauerstücke sind breiter: nur jedes zweite Mal.
        if (Math.round(s / 2.4) % 2 !== 0 || !frei(o.x, o.z, 1.4)) continue;
        merke(o.x, o.z, 1.4);
        dazu('mauerstueck', { x: o.x, y: o.z, boden: o.y - 0.2, mass: 2.6, dreh: gradAus(o.tx, o.tz) });
        continue;
      }
      if (!frei(o.x, o.z, 0.9)) continue;
      merke(o.x, o.z, 0.9);
      dazu('strohballen', { x: o.x, y: o.z, boden: o.y, mass: 1.15 + r() * 0.1, dreh: gradAus(o.tx, o.tz) + 90 + (r() - 0.5) * 8 });
    }
  }

  // Laternen alle 22 Einheiten gleich hinter der Wand (nur, wo Gras ist).
  for (let s = 5; s < L; s += 22) {
    const q = abtastungBei(strecke, s);
    if (!randVon(q.art).gras) continue;
    const seite = Math.floor(s / 22) % 2 === 0 ? -1 : 1;
    const wand = q.halb + WAND + 0.6;
    const o = ortAufWeg(strecke, s, seite * (wand + 1.3));
    if (!freiVonStrecke(strecke, o.x, o.z, wand + 0.8) || !frei(o.x, o.z, 0.6)) continue;
    merke(o.x, o.z, 0.6);
    dazu('laterne', { x: o.x, y: o.z, boden: q.y > 0.3 ? -0.2 : 0, mass: 2.9 + Math.max(0, q.y), dreh: 0 });
  }

  // Zuschauer rund um Start und Ziel.
  for (let s = -40; s < 40; s += 1.6) {
    const q = abtastungBei(strecke, s);
    for (const seite of [-1, 1]) {
      const wand = q.halb + WAND + 0.6;
      const o = ortAufWeg(strecke, s, seite * (wand + 2.2 + r() * 1.6));
      if (!freiVonStrecke(strecke, o.x, o.z, wand + 1.5) || !frei(o.x, o.z, 0.55)) continue;
      merke(o.x, o.z, 0.55);
      dazu('zuschauer', { x: o.x, y: o.z, boden: 0, mass: 1.2 + r() * 0.12, dreh: gradAus(o.tx, o.tz) - seite * 90 });
    }
  }

  // Weiter draußen: Häuser, Stände, Bäume; dazwischen Kisten und Fässer. Nicht ins Wasser.
  const vorrat = [
    ...KURS.modelle.gross.map((v) => ({ ...v, ring: [12, 30] as const, rad: 3.4 })),
    ...KURS.modelle.mittel.map((v) => ({ ...v, ring: [7, 13] as const, rad: 1.6 })),
  ];
  // Auf der Weide nur Ländliches und lockerer: Marktstände und Fachwerk mitten
  // zwischen den Kühen sahen in der ersten Probe falsch aus, und die Herde braucht Platz.
  const LAENDLICH = new Set(['baum', 'busch', 'strohballen', 'heuwagen']);
  const land = vorrat.filter((v) => LAENDLICH.has(v.modell));

  // Markt: eine Reihe Stände und Zelte gleich hinter der Wand, die Front zur Fahrbahn —
  // im Konzeptbild ist der Platz von Markisen gesäumt, nicht von Wiese.
  for (let s = 0; s < L; s += 7.5) {
    const q = abtastungBei(strecke, s);
    if (q.art !== 'platz' || q.y > ERHOEHT) continue;
    for (const seite of [-1, 1]) {
      const wand = q.halb + WAND + 0.6;
      const o = ortAufWeg(strecke, s, seite * (wand + 3.2));
      if (!freiVonStrecke(strecke, o.x, o.z, wand + 2) || !frei(o.x, o.z, 2.2) || imWasser(strecke, o.x, o.z)) continue;
      merke(o.x, o.z, 2.2);
      const zelt = Math.round(s / 7.5) % 3 === 2;
      dazu(zelt ? 'zelt' : 'marktstand', { x: o.x, y: o.z, boden: 0, mass: zelt ? 3.8 : 3.2, dreh: gradAus(o.tx, o.tz) - seite * 90 });
    }
  }

  for (let s = 0; s < L; s += 4.2) {
    const q = abtastungBei(strecke, s);
    const weide = q.art === 'weide';
    for (const seite of [-1, 1]) {
      if (weide && r() < 0.5) continue;
      const liste = weide ? land : vorrat;
      const v = liste[Math.floor(r() * liste.length)]!;
      const wand = q.halb + WAND + 0.6;
      const quer = seite * (wand + v.ring[0] + r() * (v.ring[1] - v.ring[0]));
      const o = ortAufWeg(strecke, s, quer);
      if (!freiVonStrecke(strecke, o.x, o.z, wand + v.rad + 1) || !frei(o.x, o.z, v.rad)) continue;
      if (imWasser(strecke, o.x, o.z) || imWasser(strecke, o.x + v.rad, o.z) || imWasser(strecke, o.x - v.rad, o.z)) continue;
      merke(o.x, o.z, v.rad);
      const hoehe = v.hoehe[0] + r() * (v.hoehe[1] - v.hoehe[0]);
      const zurStrecke = gradAus(o.tx, o.tz) - seite * 90;
      dazu(v.modell, { x: o.x, y: o.z, boden: 0, mass: hoehe, dreh: 'baum' in v && v.baum ? r() * 360 : zurStrecke + (r() - 0.5) * 20 });
    }
  }
  return { scharen };
}

/** Blickfänge: Türme an Tor und Hof, der Bergfried mitten in der Wendel. */
function blickfaenge(strecke: Strecke): Record<string, Scharteil[]> {
  const turm: Scharteil[] = [];
  const sTor = torS(strecke);
  if (sTor !== null) {
    const q = abtastungBei(strecke, sTor);
    for (const seite of [-1, 1]) {
      const o = ortAufWeg(strecke, sTor - 1.5, seite * (q.halb + 3.2));
      turm.push({ x: o.x, y: o.z, boden: 0, mass: q.y + 9, dreh: 0 });
    }
  }
  // Der Bergfried: Mitte der Wendel, so hoch, dass er über den Wehrgang ragt.
  const wendel = wendelMitte(strecke);
  if (wendel) turm.push({ x: wendel.x, y: wendel.z, boden: 0, mass: wendel.oben + 12, dreh: 15 });
  return { turm };
}

/** Wo der erste Tunnel der Runde beginnt — das Torhaus (seit dem 06.12. gleich hinter dem Start). */
function torS(strecke: Strecke): number | null {
  const p = strecke.proben;
  for (let i = 1; i < p.length; i += 1) {
    if (p[i]!.art === 'tunnel' && p[i - 1]!.art !== 'tunnel') return p[i]!.s;
  }
  return null;
}

/** Mitte der Brücken-Wendel: Schwerpunkt aller Brückenstücke, die höher als 5 liegen. */
function wendelMitte(strecke: Strecke): { x: number; z: number; oben: number } | null {
  let x = 0;
  let z = 0;
  let n = 0;
  let oben = 0;
  for (const q of strecke.proben) {
    if (q.art !== 'bruecke' || q.y < 5) continue;
    x += q.x;
    z += q.z;
    n += 1;
    oben = Math.max(oben, q.y);
  }
  return n > 10 ? { x: x / n, z: z / n, oben } : null;
}

export function Deko({ strecke }: { strecke: Strecke }): React.JSX.Element {
  const plan = useMemo(() => dekoplan(strecke), [strecke]);
  const fang = useMemo(() => blickfaenge(strecke), [strecke]);
  const alle = useMemo(() => {
    const out: Record<string, Scharteil[]> = { ...plan.scharen };
    for (const [m, t] of Object.entries(fang)) out[m] = [...(out[m] ?? []), ...t];
    return out;
  }, [plan, fang]);
  const wuensche = useMemo(() => Object.keys(alle).map((modell) => ({ modell })), [alle]);
  const { modelle } = useModelle(wuensche, '');
  return (
    <group>
      {Object.entries(alle).map(([name, teile]) => {
        const m = modelle[name];
        return m ? <Modellschar key={name} modell={m} teile={teile} /> : null;
      })}
    </group>
  );
}
