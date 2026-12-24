import { describe, expect, it } from 'vitest';

import { AlienUebung, BRETT, DACH, KESSELTIPPS, MenschUebung, MITTELLEITER, TISCHGLAS, UEBUNGSZEIT, WANDLEITER, type Eingabe } from './uebungslauf';

const DT = 1 / 20, STILL: Eingabe = { x: 0, z: 0, springen: false, tun: false };

/** Ein Anfänger mit einem Daumen: steuert grob, reagiert auf jede neue Aufgabe erst nach `denkt` Sekunden. */
function spieleMensch(denkt: number): { u: MenschUebung; rufe: Set<string> } {
  const u = new MenschUebung(), rufe = new Set<string>();
  let seit = 0, n = -1, tun = false;
  while (!u.ausgang) {
    if (u.n !== n) { n = u.n; seit = 0; }
    seit += DT;
    const f = u.figur, zu = (x: number, z: number): Pick<Eingabe, 'x' | 'z'> => ({ x: Math.abs(x - f.x) < 0.12 ? 0 : Math.sign(x - f.x), z: Math.abs(z - f.z) < 0.12 ? 0 : Math.sign(z - f.z) });
    const drueck = (): boolean => (tun = !tun);
    let e = STILL;
    if (seit > denkt) switch (u.aufgabe) {
      case 'laufen': e = { ...STILL, x: 1 }; break;
      case 'springen': e = { ...STILL, x: 1, springen: f.x > 8 && Math.floor(seit * 4) % 2 === 0 }; break;
      case 'klettern': e = { ...STILL, ...(f.klettertAn || Math.abs(f.x - MITTELLEITER.x) < 0.2 ? { x: 0, z: -1 } : { x: 1, z: 0 }) }; break;
      case 'holen': e = { ...STILL, ...zu(BRETT.x, BRETT.z), tun: u.tat().art === 'nehmen' && drueck() }; break;
      case 'waehlen': u.waehle(); break;
      case 'hinstellen': e = { ...STILL, z: u.geist?.passt ? 0 : -1, tun: u.tat().art === 'hinstellen' && drueck() }; break;
      case 'einlegen': e = { ...STILL, tun: drueck() }; break;
      case 'bauen': e = { ...STILL, tun: true }; break;
      case 'hoch': e = { ...STILL, ...(f.klettertAn ? { x: 0, z: -1 } : { ...zu(u.leiter!, f.z), z: Math.abs(u.leiter! - f.x) < 0.2 ? -1 : 0 }) }; break;
      case 'aussteigen': e = { ...STILL, tun: true }; break;
    }
    u.schritt(DT, e);
    if (u.ruf) rufe.add(u.ruf.text);
  }
  return { u, rufe };
}

describe('Übung Mensch', () => {
  it('ist mit den echten Bewegungsregeln zu schaffen, auch wenn man bei jeder Aufgabe zwei Sekunden liest', () => {
    const { u } = spieleMensch(2);
    expect(u.ausgang).toBe('geschafft');
    expect(u.zeit).toBeLessThan(50);
  });
  it('lässt das Alien einmal gehen und wiederkommen', () => {
    expect([...spieleMensch(0.5).rufe]).toEqual(['gleichWeg', 'istWeg', 'kommt']);
  });
  it('hört nach 60 Sekunden auf, egal wo man steht', () => {
    const u = new MenschUebung();
    for (let i = 0; i < 70 / DT; i++) u.schritt(DT, STILL);
    expect(u.ausgang).toBe('zeitUm');
    expect(u.zeit).toBeCloseTo(UEBUNGSZEIT, 0);
  });
  it('zeigt beim Wählen genau ein Bauwerk als baubar: die Leiter', () => {
    const u = new MenschUebung();
    u.figur.haende = 'brett';
    expect(u.plaene().filter((p) => p.baubar).map((p) => p.art)).toEqual(['leiter']);
  });
  it('niemand strandet hinter der Leiter: Wer herumirrt und dann nach hinten drückt, kommt immer hinauf', () => {
    let zufall = 7;
    const z = (): number => (zufall = (zufall * 16807) % 2147483647) / 2147483647;
    const gestrandet: string[] = [];
    for (let lauf = 0; lauf < 150; lauf++) {
      const u = new MenschUebung();
      let e = STILL, geirrt = 0;
      while (!u.ausgang && u.n <= 2) {
        const f = u.figur, irrt = u.aufgabe === 'klettern' && geirrt++ < 6 / DT;
        if (irrt) { if (geirrt % 8 === 1) e = { ...STILL, x: z() * 2 - 1, z: z() * 2 - 1, springen: z() < 0.3 }; }
        else if (f.klettertAn || Math.abs(MITTELLEITER.x - f.x) < 0.2) e = { ...STILL, z: -1 };
        // Links von der Kiste muss man noch einmal springen; das hat die Übung gerade erst gezeigt.
        else e = { ...STILL, x: Math.sign(MITTELLEITER.x - f.x), springen: f.x < 10 && Math.floor(u.zeit * 4) % 2 === 0 };
        u.schritt(DT, e);
      }
      if (u.n <= 2) gestrandet.push(`${u.figur.x.toFixed(2)} ${u.figur.y.toFixed(2)} ${u.figur.z.toFixed(2)}`);
    }
    expect(gestrandet).toEqual([]);
  });
  it('niemand strandet hinter der eigenen Leiter: Wer beim Hinstellen und Bauen weiter nach hinten drückt, kommt trotzdem hinauf', () => {
    // Genau so ist es beim Durchspielen passiert: Die Figur lief bis an die Wand, und die fertige Leiter stand vor ihr.
    const gestrandet: string[] = [];
    for (const irrt of [0, 1, 2, 3, 4]) {
      const u = new MenschUebung();
      let i = 0, zufall = 11 + irrt;
      while (!u.ausgang && u.n < 9) {
        const f = u.figur, zu = (x: number): number => (Math.abs(x - f.x) < 0.2 ? 0 : Math.sign(x - f.x)), tippt = i++ % 4 < 2;
        zufall = (zufall * 16807) % 2147483647;
        let e: Eingabe = { ...STILL, z: -1, tun: tippt };
        if (u.n < 2) e = { ...STILL, x: 1, springen: f.x > 8 && tippt };
        else if (u.aufgabe === 'klettern') e = f.klettertAn || zu(MITTELLEITER.x) === 0 ? { ...STILL, z: -1 } : { ...STILL, x: zu(MITTELLEITER.x) };
        else if (u.aufgabe === 'holen') e = { ...STILL, x: zu(BRETT.x), z: -1, tun: tippt };
        else if (u.aufgabe === 'waehlen') u.waehle();
        else if (u.aufgabe === 'bauen') e = { ...STILL, z: -1, tun: true };
        else if (u.aufgabe === 'hoch') e = f.klettertAn || zu(u.leiter!) === 0 ? { ...STILL, z: -1 } : { ...STILL, x: zu(u.leiter!) };
        // Ab und zu springt jemand mitten im Bauen gegen die Wand.
        if (irrt && u.n > 4 && !f.klettertAn && zufall % (irrt * 9) === 0) e = { ...e, springen: true };
        u.schritt(DT, e);
      }
      if (u.n < 9) gestrandet.push(`${irrt}: ${u.aufgabe} ${u.figur.x.toFixed(2)} ${u.figur.y.toFixed(2)} ${u.figur.z.toFixed(2)}`);
    }
    expect(gestrandet).toEqual([]);
  });
  it('wer blind herumrennt und springt, fällt nirgends hinunter', () => {
    const u = new MenschUebung();
    let zufall = 7;
    for (let i = 0; i < 59 / DT; i++) {
      zufall = (zufall * 1103515245 + 12345) % 2 ** 31;
      u.schritt(DT, { x: (zufall % 3) - 1, z: ((zufall >> 4) % 3) - 1, springen: zufall % 7 === 0, tun: zufall % 5 === 0 });
      expect(u.figur.y).toBeGreaterThan(2.4);
    }
  });
});

describe('Übung Alien', () => {
  const halte = (u: AlienUebung, x: number, y: number, sekunden: number): void => { for (let i = 0; i < sekunden / DT; i++) u.schritt(DT, { hand: { x, y }, greift: true }); };
  const lass = (u: AlienUebung, sekunden: number): void => { for (let i = 0; i < sekunden / DT; i++) u.schritt(DT, { hand: null, greift: false }); };

  it('geht von Greifen bis Kessel durch', () => {
    const u = new AlienUebung();
    halte(u, u.opfer.x, 0.8, 0.6);
    expect(u.aufgabe).toBe('glas');
    halte(u, TISCHGLAS.x, 3, 0.3); lass(u, 1);
    expect(u.opfer.lage).toBe('glas');
    halte(u, 1, 3, 0.1);
    expect(u.klopfe()).toBe(false);
    halte(u, DACH.x, 2, 0.1);
    expect(u.klopfe()).toBe(true);
    halte(u, WANDLEITER.x, 1.5, 1.6);
    expect(u.leiterDa).toBe(false);
    expect(u.amKessel).toBe(false);
    lass(u, 3);
    expect(u.amKessel).toBe(true);
    for (let i = 0; i < KESSELTIPPS; i++) u.tippeKessel();
    expect(u.ausgang).toBe('geschafft');
  });
  it('neben dem Glas losgelassen: noch einmal greifen, nicht festhängen', () => {
    const u = new AlienUebung();
    halte(u, u.opfer.x, 0.8, 0.6); halte(u, 8, 3, 0.2); lass(u, 1);
    expect(u.aufgabe).toBe('greifen');
    expect(u.opfer.lage).toBe('laeuft');
  });
  it('hört nach 60 Sekunden auf', () => {
    const u = new AlienUebung();
    lass(u, 61);
    expect(u.ausgang).toBe('zeitUm');
  });
});
