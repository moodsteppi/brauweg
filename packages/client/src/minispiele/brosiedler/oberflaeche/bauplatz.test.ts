// @vitest-environment node
/**
 * Probe der Bauplatzsuche der Oberfläche: „Kontor bauen“ aus der Inseltafel
 * bleibt auf der gewählten Insel, und der Fehlmengen-Hinweis rechnet mit dem
 * Lager, aus dem der Kern am Bauplatz bezahlt.
 */
import { describe, expect, it } from 'vitest';

import { neuesSpiel, pruefeBauen, type Spielstand } from '../kern';
import { erstbesterPlatz, kontorplatzAufFreierInsel } from '../kern/testhilfe';
import { fehlmengen, naechsterPlatz, zahlInselFuer } from './bauplatz';

const ICH = 0;

function spiel(): Spielstand {
  return neuesSpiel({ saat: 11, bots: 1, staerke: 'mittel', kampf: true });
}

/** Alle Felder der Grundfläche eines Platzes (Mitte → linke obere Ecke wie im Spielbildschirm). */
function grundflaeche(stand: Spielstand, mitte: [number, number], n: number): number[] {
  const off = Math.floor((n - 1) / 2);
  const felder: number[] = [];
  for (let dy = 0; dy < n; dy++) for (let dx = 0; dx < n; dx++) felder.push((mitte[1] - off + dy) * stand.karte.breite + mitte[0] - off + dx);
  return felder;
}

describe('Bauplatzsuche', () => {
  it('Kontor mit Zielinsel: der Platz liegt auf genau dieser Insel, auch wenn vom Nachbarn aus gesucht wird', () => {
    const s = spiel();
    const { insel } = kontorplatzAufFreierInsel(s, ICH);
    const heimat = s.inseln[s.spieler[ICH].heimat];
    // Ausgangsfeld mitten auf der HEIMAT — wie ein Tipp, dessen Kamera noch über der falschen Insel steht.
    const platz = naechsterPlatz(s, ICH, 'kontor', heimat.mitteX, heimat.mitteY, 48, insel);
    expect(platz).not.toBeNull();
    for (const f of grundflaeche(s, platz!, 3)) expect(s.karte.insel[f]).toBe(insel);
    const off = 1;
    expect(pruefeBauen(s, ICH, 'kontor', platz![0] - off, platz![1] - off, false).ok).toBe(true);
  });

  it('Kontor mit Zielinsel: nimmt den Platz nahe am angetippten Feld', () => {
    const s = spiel();
    const { insel } = kontorplatzAufFreierInsel(s, ICH);
    const i = s.inseln[insel];
    const a = naechsterPlatz(s, ICH, 'kontor', i.x0, i.y0, 48, insel)!;
    const b = naechsterPlatz(s, ICH, 'kontor', i.x1, i.y1, 48, insel)!;
    const abstand = (p: [number, number], x: number, y: number) => Math.hypot(p[0] - x, p[1] - y);
    expect(abstand(a, i.x0, i.y0)).toBeLessThanOrEqual(abstand(b, i.x0, i.y0));
    expect(abstand(b, i.x1, i.y1)).toBeLessThanOrEqual(abstand(a, i.x1, i.y1));
  });

  it('ohne Zielinsel wie bisher: ein erlaubter Platz im Umkreis', () => {
    const s = spiel();
    const heimat = s.inseln[s.spieler[ICH].heimat];
    const platz = naechsterPlatz(s, ICH, 'huette', heimat.mitteX, heimat.mitteY, 20);
    if (platz) {
      expect(Math.hypot(platz[0] - heimat.mitteX, platz[1] - heimat.mitteY)).toBeLessThanOrEqual(20);
      expect(pruefeBauen(s, ICH, 'huette', platz[0], platz[1], false).ok).toBe(true);
    }
    // Eine unbekannte Insel findet nichts, statt irgendwo zu suchen.
    expect(naechsterPlatz(s, ICH, 'kontor', heimat.mitteX, heimat.mitteY, 48, 999)).toBeNull();
  });
});

describe('Fehlmengen am Bauplatz', () => {
  it('ein Kontor auf neuer Insel bezahlt aus dem Heimatlager, ein Haus daheim aus dem eigenen', () => {
    const s = spiel();
    const heimat = s.spieler[ICH].heimat;
    const k = kontorplatzAufFreierInsel(s, ICH);
    expect(zahlInselFuer(s, ICH, 'kontor', k.x, k.y)).toBe(heimat);
    const h = erstbesterPlatz(s, ICH, 'huette', heimat);
    expect(h).not.toBeNull();
    expect(zahlInselFuer(s, ICH, 'huette', h![0], h![1])).toBe(heimat);
    // Wasser: kein Bauplatz, kein Lager.
    expect(zahlInselFuer(s, ICH, 'huette', 0, 0)).toBe(-1);
  });

  it('rechnet aus dem übergebenen Lager, aufgerundet; ohne Lager fehlt alles', () => {
    const kosten = { taler: 100, holz: 4, bretter: 2.5 };
    expect(fehlmengen(kosten, 40, { holz: 1, bretter: 2 })).toEqual({ taler: 60, baustoffe: [['holz', 3], ['bretter', 1]] });
    expect(fehlmengen(kosten, 500, { holz: 10, bretter: 10 })).toEqual({ taler: 0, baustoffe: [] });
    expect(fehlmengen(kosten, 100, null).baustoffe).toEqual([['holz', 4], ['bretter', 3]]);
  });
});
