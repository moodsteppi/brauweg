// @vitest-environment node
/**
 * Die EINE Idee jeder neuen Bahn, als Schlag in der echten Physik.
 *
 * `neue-bahnen.test.ts` prüft, dass eine Bahn spielbar ist. Hier steht, dass
 * sie sich so spielt, wie ihr Kopfkommentar es verspricht: Die Abkürzung
 * geht mit dem dort genannten Schlag, und der halbe Schlag wird bestraft, wo
 * die Bahn das will. Wer an der Physik eine Stellgröße dreht (Schwerkraft,
 * Landung, Eis), sieht hier, welche Bahn dadurch ihre Idee verliert — die
 * Bahnprüfung und der Bot merken das nicht, denn der Bot plant keine Flüge
 * und nimmt immer den rollbaren Weg.
 *
 * Geschlagen wird vom ersten Abschlag, wenn nichts anderes dasteht, ohne
 * Loch-Effekt und ohne Gegner.
 */
import { describe, expect, it } from 'vitest';

import { bodenhoehe } from '../../hoehe';
import type { Karte } from '../../karte';
import { type Ereignis, type Partiezustand, neuePartie, schritt, starteLoch } from '../../physik';
import { neueKarteMitId } from './index';

interface Ende {
  x: number;
  y: number;
  /** Bodenhöhe an der Stelle, an der der Ball liegen blieb. */
  hoch: number;
  eingelocht: boolean;
  nass: boolean;
  /** Takte in der Luft (Stufe, Schanze, Kuppe) oder im Sprung eines Sprungfelds. */
  flug: number;
  liegt: boolean;
}

function bahn(id: string): Karte {
  const karte = neueKarteMitId(id);
  if (karte === undefined) throw new Error(`Bahn ${id} fehlt`);
  return karte;
}

/** Ein einzelner Schlag von `von` (Standard: erster Abschlag), bis der Ball liegt. */
function schlage(karte: Karte, rx: number, ry: number, kraft: number, von?: [number, number]): Ende {
  const z: Partiezustand = neuePartie({ saat: 1, sitze: 1, botSitze: [], loecher: 1, karten: [karte] });
  starteLoch(z, 0, 0, [karte]);
  const b = z.baelle[0];
  const [x, y] = von ?? karte.abschlaege[0];
  b.x = x;
  b.y = y;
  b.letzteRuheX = x;
  b.letzteRuheY = y;
  if (b.z !== undefined) b.z = bodenhoehe(karte.hoehen, x, y);
  const laenge = Math.sqrt(rx * rx + ry * ry);
  const e: Ereignis = { art: 'schlag', takt: 0, sitz: 0, nr: 0, rx: rx / laenge, ry: ry / laenge, kraft };
  const ende: Ende = { x, y, hoch: 0, eingelocht: false, nass: false, flug: 0, liegt: false };
  for (let t = 0; t < 600; t += 1) {
    schritt(z, t === 0 ? [e] : [], [karte]);
    for (const ev of z.letzteEreignisse) if (ev.art === 'wasser') ende.nass = true;
    if (b.luft === true || b.flugTakte > 0) ende.flug += 1;
    if ((b.ruht && t > 1) || b.eingelocht) {
      ende.liegt = true;
      break;
    }
  }
  ende.x = b.x;
  ende.y = b.y;
  ende.hoch = bodenhoehe(karte.hoehen, b.x, b.y);
  ende.eingelocht = b.eingelocht;
  return ende;
}

describe('Burghof', () => {
  it('1 Burgtor: gerade durchs Tor bleibt der Ball im Sand stecken, schräg von links kommt er daran vorbei', () => {
    const k = bahn('neu-burghof-1-burgtor');
    const gerade = schlage(k, 0, -1, 0.7);
    expect(gerade.y).toBeGreaterThan(5.7);
    expect(gerade.y).toBeLessThan(8.7);
    // Vom linken Abschlag zeigt die Linie durchs Tor aufs Loch.
    const schraeg = schlage(k, 4, -15, 0.75, k.abschlaege[1]);
    expect(schraeg.y).toBeLessThan(5.5);
    expect(schraeg.x).toBeGreaterThan(6.5);
  });

  it('2 Zugbrücke: gerade hinüber mit gut halber Kraft, schief ins Wasser', () => {
    const k = bahn('neu-burghof-2-zugbruecke');
    const hinueber = schlage(k, 0, -1, 0.6);
    expect(hinueber.nass).toBe(false);
    expect(hinueber.y).toBeLessThan(7.5);
    expect(schlage(k, 0.5, -1, 0.6).nass).toBe(true);
    // Zu zaghaft: Der Ball bleibt vor oder auf der Brücke, nass wird er nicht.
    const zaghaft = schlage(k, 0, -1, 0.3);
    expect(zaghaft.nass).toBe(false);
    expect(zaghaft.y).toBeGreaterThan(9.5);
  });

  it('3 Wehrgang: mit vier Fünfteln Kraft über den Wehrgang hinweg, mit drei Fünfteln bleibt der Ball oben', () => {
    const k = bahn('neu-burghof-3-wehrgang');
    const drueber = schlage(k, 0, -1, 0.8);
    expect(drueber.y).toBeLessThan(9);
    expect(drueber.hoch).toBe(0);
    expect(drueber.flug).toBeGreaterThan(0);
    const oben = schlage(k, 0, -1, 0.6);
    expect(oben.hoch).toBe(1);
  });

  it('4 Burggraben: die Schanze trägt über den Graben, der halbe Schlag fällt hinein', () => {
    const k = bahn('neu-burghof-4-burggraben');
    const sprung = schlage(k, 0, -1, 0.8);
    expect(sprung.nass).toBe(false);
    expect(sprung.y).toBeLessThan(10.5);
    expect(sprung.flug).toBeGreaterThan(4);
    expect(schlage(k, 0, -1, 0.6).nass).toBe(true);
    // Zaghaft rollt der Ball die Schanze nur wieder herunter.
    const zaghaft = schlage(k, 0, -1, 0.4);
    expect(zaghaft.nass).toBe(false);
    expect(zaghaft.y).toBeGreaterThan(17);
  });

  it('5 Turmtreppe: die Stiege gerade hinauf in einem Schlag; die breite Treppe hält den schwachen Ball auf dem Absatz', () => {
    const k = bahn('neu-burghof-5-turmtreppe');
    const stiege = schlage(k, 0, -1, 0.85);
    expect(stiege.hoch).toBeCloseTo(1.6, 5);
    expect(stiege.y).toBeLessThan(9);
    // Zu schwach für die Stiege: zurück in den Hof.
    expect(schlage(k, 0, -1, 0.6).hoch).toBe(0);
    // Vor der breiten Treppe: halbe Kraft endet auf dem Absatz, vier Fünftel oben.
    const absatz = schlage(k, 0, -1, 0.5, [3.5, 20.5]);
    expect(absatz.hoch).toBeCloseTo(0.8, 5);
    expect(schlage(k, 0, -1, 0.8, [3.5, 20.5]).hoch).toBeCloseTo(1.6, 5);
  });

  it('6 Thronsaal: vom Fuß des Hügels gerade hinauf ins Loch; vom Abschlag steht die Mittelsäule im Weg', () => {
    const k = bahn('neu-burghof-6-thronsaal');
    expect(schlage(k, 0, -1, 0.5, [7, 11.5]).eingelocht).toBe(true);
    // Zu schwach: Der Ball rollt den Hang wieder herunter.
    const schwach = schlage(k, 0, -1, 0.25, [7, 11.5]);
    expect(schwach.eingelocht).toBe(false);
    expect(schwach.y).toBeGreaterThan(8.5);
    // Schief: Der Hang drückt ihn weg, die Nische hält ihn in der Nähe.
    const schief = schlage(k, -0.1, -1, 0.5, [7, 11.5]);
    expect(schief.eingelocht).toBe(false);
    expect(schief.y).toBeLessThan(11);
    for (const abschlag of k.abschlaege) {
      const [ax, ay] = abschlag;
      expect(schlage(k, k.loch[0] - ax, k.loch[1] - ay, 0.8, abschlag).eingelocht).toBe(false);
    }
  });
});

describe('Piratenbucht', () => {
  it('1 Strand: gerade über die Düne bleibt der Ball im Sand dahinter; zu schwach rollt er zurück', () => {
    const k = bahn('neu-piratenbucht-1-strand');
    const drueber = schlage(k, 0, -1, 0.7);
    expect(drueber.y).toBeGreaterThan(3);
    expect(drueber.y).toBeLessThan(8.5);
    expect(schlage(k, 0, -1, 0.45).y).toBeGreaterThan(17);
    // Neben der Kuppe lenkt der Hang ab.
    expect(schlage(k, 0.2, -1, 0.6).x).toBeGreaterThan(11);
  });

  it('2 Steg: gerade hinüber in einem Schlag, schief ins Wasser', () => {
    const k = bahn('neu-piratenbucht-2-steg');
    const hinueber = schlage(k, 0, -1, 0.8);
    expect(hinueber.nass).toBe(false);
    expect(hinueber.y).toBeLessThan(5);
    expect(schlage(k, 0.2, -1, 0.8).nass).toBe(true);
    // Mit halber Kraft bleibt der Ball auf dem Steg liegen.
    const auf = schlage(k, 0, -1, 0.5);
    expect(auf.nass).toBe(false);
    expect(auf.hoch).toBe(0.5);
  });

  it('3 Fasslager: durch die Lücke hindurch; wer ein Fass trifft, liegt wieder vor dem Podest', () => {
    const k = bahn('neu-piratenbucht-3-fasslager');
    const durch = schlage(k, 0, -1, 0.6);
    expect(durch.y).toBeLessThan(8.5);
    const fass = schlage(k, 0.2, -1, 0.6);
    expect(fass.y).toBeGreaterThan(15.5);
  });

  it('4 Wrack: auf dem schiefen Deck driftet der Ball nach Backbord und bleibt trotzdem liegen', () => {
    const k = bahn('neu-piratenbucht-4-wrack');
    const putt = schlage(k, 0, -1, 0.3, [7, 12.5]);
    expect(putt.nass).toBe(false);
    expect(putt.liegt).toBe(true);
    expect(putt.x).toBeGreaterThan(8);
    expect(putt.y).toBeLessThan(8);
    // Zur offenen Seite hin geschlagen, fällt er ins Wasser.
    expect(schlage(k, 0.6, -1, 0.6, [7, 12.5]).nass).toBe(true);
    // Vom Strand den Laufsteg hinauf.
    const hinauf = schlage(k, 0, -1, 0.7);
    expect(hinauf.hoch).toBeGreaterThan(0.7);
  });

  it('5 Kanonendeck: Wer in die Kuhle rollt, fliegt über die Bordwand in den Sand', () => {
    const k = bahn('neu-piratenbucht-5-kanonendeck');
    const schuss = schlage(k, 0.4, -1, 0.7);
    expect(schuss.flug).toBeGreaterThanOrEqual(10);
    expect(schuss.y).toBeLessThan(10);
    expect(schuss.x).toBeGreaterThan(8.5);
    expect(schuss.eingelocht).toBe(false);
    // Gerade auf die Bordwand: Der Ball prallt ab und bleibt davor.
    expect(schlage(k, 0, -1, 0.6).y).toBeGreaterThan(12);
  });

  it('6 Schatzinsel: Der Mahlstrom legt den Ball auf der Insel ab; wer zu fest schlägt, wird nass', () => {
    const k = bahn('neu-piratenbucht-6-schatzinsel');
    const strudel = schlage(k, 0, -1, 0.5);
    expect(strudel.nass).toBe(false);
    expect(strudel.x).toBeCloseTo(8.2, 5);
    expect(strudel.y).toBeCloseTo(6.5, 5);
    expect(schlage(k, 0, -1, 0.8).nass).toBe(true);
    // Der Damm: von seinem Fuß aus gerade hinauf, ohne nass zu werden.
    const damm = schlage(k, 0, -1, 0.8, [12.5, 16.5]);
    expect(damm.nass).toBe(false);
    expect(damm.y).toBeLessThan(8);
  });
});

describe('Eisberg', () => {
  it('1 Eisscholle: über das Eis und die Rampe hinauf; zu schwach gleitet der Ball über die ganze Scholle zurück', () => {
    const k = bahn('neu-eisberg-1-eisscholle');
    const hinauf = schlage(k, 0, -1, 0.75);
    expect(hinauf.hoch).toBe(0.75);
    const zurueck = schlage(k, 0, -1, 0.55);
    expect(zurueck.hoch).toBe(0);
    expect(zurueck.y).toBeGreaterThan(9.5);
  });

  it('2 Iglu: durch die Tür rollt der Ball von selbst ins Loch; zu fest läuft er hinten wieder hinaus', () => {
    const k = bahn('neu-eisberg-2-iglu');
    const [ax, ay] = k.abschlaege[0];
    expect(schlage(k, 7 - ax, 12.3 - ay, 0.5).eingelocht).toBe(true);
    const durch = schlage(k, 7 - ax, 12.3 - ay, 0.9);
    expect(durch.eingelocht).toBe(false);
    expect(durch.y).toBeLessThan(5);
    // Von hinten durch die breite Öffnung.
    expect(schlage(k, 0, 1, 0.25, [7, 2.5]).eingelocht).toBe(true);
  });

  it('3 Gletscherspalte: Antippen trägt bis in die Höhle, Anschieben in den Tümpel', () => {
    const k = bahn('neu-eisberg-3-gletscherspalte');
    const tipp = schlage(k, 0, -1, 0.25);
    expect(tipp.nass).toBe(false);
    expect(tipp.hoch).toBe(-1.2);
    expect(tipp.y).toBeLessThan(9.5);
    expect(schlage(k, 0, -1, 0.8).nass).toBe(true);
    // Oben am Rand entlang und über die Kante neben das Loch.
    const rand = schlage(k, -1.7, -15, 0.8, [5.2, 24.6]);
    expect(rand.hoch).toBe(-1.2);
    const dx = rand.x - k.loch[0];
    const dy = rand.y - k.loch[1];
    expect(Math.sqrt(dx * dx + dy * dy)).toBeLessThan(1.5);
  });

  it('4 Schanze: mit halber Kraft über den Teich, angetippt hinein', () => {
    const k = bahn('neu-eisberg-4-schanze');
    const sprung = schlage(k, 0, -1, 0.5);
    expect(sprung.nass).toBe(false);
    expect(sprung.y).toBeLessThan(7.5);
    expect(sprung.flug).toBeGreaterThan(8);
    expect(schlage(k, 0, -1, 0.2).nass).toBe(true);
    // Die Treppe rechts: hinunter ohne Sprung und ohne Wasser.
    const treppe = schlage(k, 0, -1, 0.3, [12.5, 23.5]);
    expect(treppe.nass).toBe(false);
    expect(treppe.hoch).toBe(0);
  });

  it('5 Kolonie: durchs Eisloch taucht der Ball oben auf dem Felsen auf; daneben ist Wasser', () => {
    const k = bahn('neu-eisberg-5-kolonie');
    const tauchen = schlage(k, 0.4, -1, 0.5);
    expect(tauchen.nass).toBe(false);
    expect(tauchen.hoch).toBe(1.5);
    expect(schlage(k, 0.5, -1, 0.5).nass).toBe(true);
  });

  it('6 Gipfel: die Bande in der Kehre lenkt den Ball quer über die Terrasse bis vor die zweite Rampe', () => {
    const k = bahn('neu-eisberg-6-gipfel');
    const kehre = schlage(k, 0, -1, 0.8);
    expect(kehre.hoch).toBe(1.2);
    expect(kehre.x).toBeLessThan(5);
    // Mit gut halber Kraft bleibt er rechts auf der Terrasse liegen.
    const sicher = schlage(k, 0, -1, 0.6);
    expect(sicher.hoch).toBe(1.2);
    expect(sicher.x).toBeGreaterThan(8);
    // Von der Terrasse die zweite Rampe hinauf auf den Gipfel.
    expect(schlage(k, 0, -1, 0.6, [2, 10.5]).hoch).toBe(2.4);
  });
});
