import { describe, expect, it } from 'vitest';

import { type Item, ITEMS, REGEN_TEMPO, abschnittVon, itemFuerPlatz } from './items';
import { fertig, neuesRennen, type Rennen, rennenSchritt } from './rennen';
import { baueStrecke, lageAuf, ortAufWeg } from './strecke';
import { BURGHOF_RING } from './strecken';

const strecke = baueStrecke(BURGHOF_RING);
const DT = 1 / 60;
const STILL = { lenken: 0, drift: false };

/** Ein Rennen kurz nach dem Start; alle stehen still (Stotterzeit), bis ein Test jemanden losschickt. */
function aufgestellt(): Rennen {
  const r = neuesRennen(strecke);
  r.zeit = 0.01;
  for (const f of r.fahrer) f.stotter = 999;
  return r;
}

/** Fahrer `i` an die Stelle `s` (Weg) und `quer`, in Fahrtrichtung. */
function setze(r: Rennen, i: number, s: number, quer = 0, tempo = 0): void {
  const k = r.fahrer[i]!.kart;
  const o = ortAufWeg(strecke, s, quer);
  const l = lageAuf(strecke, o.x, o.z, -1, o.y);
  const rich = Math.atan2(o.tz, o.tx);
  Object.assign(k, { x: o.x, z: o.z, y: o.y, boden: o.y, rich, fahrt: rich, tempo, index: l.index, sAlt: l.s, sicherS: l.s, weg: l.s, luft: false });
}

function laufe(r: Rennen, sekunden: number, zuenden = false, bremse = false): void {
  for (let t = 0; t < sekunden; t += DT) rennenSchritt(r, { ...STILL, bremse }, zuenden && t === 0, DT);
}

describe('Platz-Tabelle', () => {
  it('vorne gibt es nie Sturmflosse, Regenwolke oder Dreier-Fisch, ganz hinten nie Ölfleck oder Eisring', () => {
    const vorne = new Set<Item>();
    const letzter = new Set<Item>();
    for (let w = 0; w < 1; w += 0.003) {
      vorne.add(itemFuerPlatz(1, 8, w));
      letzter.add(itemFuerPlatz(8, 8, w));
    }
    for (const i of ['sturm', 'wolke', 'fisch3'] as Item[]) expect(vorne.has(i)).toBe(false);
    for (const i of ['oel', 'eisring'] as Item[]) expect(letzter.has(i)).toBe(false);
    expect(letzter.has('sturm')).toBe(true);
    expect(vorne.has('oel')).toBe(true);
  });

  it('jedes Item kommt irgendwo vor', () => {
    const alle = new Set<Item>();
    for (let p = 1; p <= 8; p += 1) for (let w = 0; w < 1; w += 0.01) alle.add(itemFuerPlatz(p, 8, w));
    expect([...alle].sort()).toEqual([...ITEMS].sort());
  });

  it('Abschnitte: Erster vorn, Letzter ganz hinten, dazwischen Mitte und hinten', () => {
    expect(abschnittVon(1, 4)).toBe(0);
    expect(abschnittVon(2, 4)).toBe(1);
    expect(abschnittVon(3, 4)).toBe(2);
    expect(abschnittVon(4, 4)).toBe(3);
  });
});

describe('Items', () => {
  it('ein Schneeball nach vorn findet das Kart vor einem und dreht es', () => {
    const r = aufgestellt();
    const ich = r.fahrer[r.ich]!;
    ich.stotter = 0;
    setze(r, r.ich, 40, 0, 15);
    setze(r, 0, 62, 1.5);
    ich.item = 'schneeball';
    ich.vorrat = 1;
    laufe(r, 1.2, true);
    expect(r.fahrer[0]!.kart.dreher).toBeGreaterThan(0);
    expect(r.geschosse.filter((g) => g.art === 'schneeball')).toHaveLength(0);
  });

  it('der Eisring fängt den Schneeball ab', () => {
    const r = aufgestellt();
    const ich = r.fahrer[r.ich]!;
    ich.stotter = 0;
    setze(r, r.ich, 40, 0, 15);
    setze(r, 0, 62, 0);
    r.fahrer[0]!.schild = 5;
    ich.item = 'schneeball';
    ich.vorrat = 1;
    laufe(r, 1.2, true);
    expect(r.fahrer[0]!.kart.dreher).toBe(0);
    expect(r.fahrer[0]!.schild).toBe(0);
  });

  it('Ölfleck nach hinten: wer drüberfährt, rutscht', () => {
    const r = aufgestellt();
    const ich = r.fahrer[r.ich]!;
    // Auf dem Burghof: dort steht kein Fallgitter im Weg.
    const B = strecke.sPunkte[4]!;
    setze(r, r.ich, B + 20, 0, 0);
    ich.stotter = 0;
    ich.item = 'oel';
    ich.vorrat = 1;
    laufe(r, DT, true);
    expect(r.geschosse.some((g) => g.art === 'oel')).toBe(true);
    // Das eigene Kart weg, sonst steht es im Weg; Kalle kommt von hinten genau auf der Linie.
    setze(r, r.ich, B + 200, 0, 0);
    const kalle = r.fahrer[0]!;
    kalle.stotter = 0;
    kalle.linie = 0;
    setze(r, 0, B, 0, 20);
    laufe(r, 1.6);
    expect(kalle.kart.dreher > 0 || kalle.trefferPause > 0).toBe(true);
    expect(r.geschosse.some((g) => g.art === 'oel')).toBe(false);
  });

  it('die Regenwolke findet den Ersten und deckelt sein Tempo', () => {
    const r = aufgestellt();
    const ich = r.fahrer[r.ich]!;
    setze(r, r.ich, 10, 0);
    const ida = r.fahrer[2]!;
    ida.stotter = 0;
    setze(r, 2, 90, 0, 22);
    ida.kart.weg = 500;
    ich.stotter = 0;
    ich.item = 'wolke';
    ich.vorrat = 1;
    laufe(r, 3, true);
    expect(ida.regen).toBeGreaterThan(0);
    expect(ida.kart.tempo).toBeLessThanOrEqual(REGEN_TEMPO + 0.01);
  });

  it('die Quallenbombe fliegt voraus, liegt und platzt, wenn jemand kommt', () => {
    const r = aufgestellt();
    const ich = r.fahrer[r.ich]!;
    setze(r, r.ich, 40, 0);
    ich.stotter = 0;
    ich.item = 'qualle';
    ich.vorrat = 1;
    laufe(r, 1.2, true);
    expect(r.geschosse.find((g) => g.art === 'qualle')).toBeDefined();
    // Der Werfer bleibt stehen, sonst fährt er selbst in seine Qualle.
    ich.stotter = 999;
    const fiete = r.fahrer[1]!;
    fiete.stotter = 0;
    fiete.linie = 0;
    setze(r, 1, 50, 0, 20);
    let getroffen = false;
    for (let t = 0; t < 2; t += DT) {
      rennenSchritt(r, STILL, false, DT);
      if (fiete.kart.dreher > 0) getroffen = true;
    }
    expect(getroffen).toBe(true);
    expect(r.geschosse.some((g) => g.art === 'qualle')).toBe(false);
  });

  it('Sturmflosse: unverwundbar, und wer berührt wird, fliegt zur Seite', () => {
    const r = aufgestellt();
    const ich = r.fahrer[r.ich]!;
    ich.stotter = 0;
    setze(r, r.ich, 40, 0, 20);
    setze(r, 0, 46, 0.4);
    ich.item = 'sturm';
    ich.vorrat = 1;
    laufe(r, 0.8, true);
    expect(ich.sturm).toBeGreaterThan(0);
    expect(r.fahrer[0]!.kart.dreher > 0 || r.fahrer[0]!.trefferPause > 0).toBe(true);
    expect(ich.kart.dreher).toBe(0);
  });

  it('Schneeball-Dreier: kreist erst, dann wirft jeder Druck einen', () => {
    const r = aufgestellt();
    const ich = r.fahrer[r.ich]!;
    setze(r, r.ich, 40, 0);
    ich.stotter = 0;
    ich.item = 'schneeball3';
    ich.vorrat = 3;
    laufe(r, DT, true);
    expect(ich.kreisel).toBe(3);
    expect(ich.item).toBeNull();
    laufe(r, DT, true);
    expect(ich.kreisel).toBe(2);
    expect(r.geschosse.filter((g) => g.art === 'schneeball')).toHaveLength(1);
  });

  /*
   * Eigenes Zeitlimit statt der üblichen 5 s: Der Test fährt ein volles Rennen, gut 13.000 Takte mit vier Karts.
   * Das sind 2 bis 4 s reine Rechenzeit, das Zählen hier kostet davon nur Millisekunden. Kürzen hieße also Takte,
   * Karts oder die Strecke streichen. Unter Last riss er die 5 s (CI vom 23.12.2026, 8 s auf einem vollen Rechner),
   * ohne dass am Kart etwas falsch war. Hängenbleiben kann er nicht: Bei 260 s Rennzeit ist Schluss, und wer dann
   * nicht im Ziel ist, fällt an den Erwartungen durch, nicht am Zeitlimit.
   */
  it('ein ganzes Rennen mit Items: alle im Ziel, und die Bots haben Items benutzt', () => {
    const r = neuesRennen(strecke, 'Du', '#3d9a4a', true);
    const benutzt = r.fahrer.map(() => 0);
    let vorher = r.fahrer.map((f) => f.item);
    for (let t = 0; t < 260 && !r.fahrer.every((f) => f.kart.ziel !== null); t += DT) {
      rennenSchritt(r, STILL, false, DT);
      r.fahrer.forEach((f, i) => {
        if (vorher[i] !== null && f.item === null) benutzt[i] += 1;
      });
      vorher = r.fahrer.map((f) => f.item);
    }
    expect(fertig(r)).toBe(true);
    for (const f of r.fahrer) expect(f.kart.ziel).not.toBeNull();
    for (let i = 0; i < 3; i += 1) expect(benutzt[i]).toBeGreaterThan(0);
  }, 30_000);
});
