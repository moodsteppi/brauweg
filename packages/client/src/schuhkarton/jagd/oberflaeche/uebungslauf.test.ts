import { RICHTUNGEN, drehung, zeigerOrt } from '@brauweg/schuhkarton-kern/jagd/knackspiele';
import type { KnackZug } from '@brauweg/schuhkarton-kern/jagd/typen';
import { SCHLAG } from '@brauweg/schuhkarton-kern/jagd/werte';
import { describe, expect, it } from 'vitest';

import { AlienUebung, HAUSWAND, KASTENPLATZ, MAUSWAND, MenschUebung, ALIENTISCH, TISCHGLAS, UEBUNGSPAUSE, UEBUNGSZEIT, type Eingabe } from './uebungslauf';

const DT = 1 / 20, STILL: Eingabe = { x: 0, z: 0, springen: false };
const wuerfel = (n: number) => (): number => (n = (n * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;

/** Der nächste richtige Zug für das, was gerade auf der Karte steht; null: noch warten. */
function zugFuer(u: MenschUebung): KnackZug | null {
  const a = u.stelle!.knack.aufgabe, um = u.zeit;
  switch (a.art) {
    case 'schloss': { const z = zeigerOrt(a, um); return z > a.von && z < a.bis ? { spiel: 'schloss', um } : null; }
    case 'hebel': return { spiel: 'hebel', seite: a.dran ?? 'links' };
    case 'pfeile': return { spiel: 'pfeile', richtung: a.folge[a.stelle]! };
    case 'schraube': {
      if (a.haeltSeit === null) return { spiel: 'schraube', haelt: true, um };
      const w = drehung(a, um);
      return w > a.von && w < a.bis ? { spiel: 'schraube', haelt: false, um } : null;
    }
  }
}

/** Ein Anfänger mit einem Daumen: reagiert auf jede neue Aufgabe erst nach `denkt` Sekunden und knackt mit vier Zügen je Sekunde. */
function spieleMensch(denkt: number): { u: MenschUebung; rufe: Set<string>; arten: Set<string> } {
  const u = new MenschUebung(wuerfel(3)), rufe = new Set<string>(), arten = new Set<string>();
  let seit = 0, n = -1, zug = 0;
  while (!u.ausgang) {
    if (u.n !== n) { n = u.n; seit = 0; }
    seit += DT;
    let e = STILL;
    if (seit > denkt) switch (u.aufgabe) {
      case 'laufen': e = { ...STILL, x: 1 }; break;
      case 'verstecken': if (!u.unterDemTisch) e = { ...STILL, x: 1 }; break;
      case 'geheimweg': e = { ...STILL, x: 1 }; break;
      default:
        if (u.knacktGerade) {
          arten.add(u.stelle!.knack.aufgabe.art);
          const z = u.zeit >= zug ? zugFuer(u) : null;
          if (z) { u.knacke(z); zug = u.zeit + 0.25; }
        } else if (u.tat().art === 'nichts') e = { ...STILL, x: 1 }; else u.tun();
    }
    u.schritt(DT, e);
    if (u.zuruf) rufe.add(u.zuruf.text);
  }
  return { u, rufe, arten };
}
/** Steht vor dem Kästchen und hat angefangen. */
function amKasten(): MenschUebung {
  const u = new MenschUebung(wuerfel(5));
  Object.assign(u, { n: 2 }); u.figur.x = KASTENPLATZ.x - 0.9;
  u.tun();
  return u;
}

describe('Übung Mensch', () => {
  it('ist mit den echten Regeln zu schaffen, auch wenn man bei jeder Aufgabe drei Sekunden liest, und zeigt alle vier Spiele', () => {
    const { u, rufe, arten } = spieleMensch(3);
    expect(u.ausgang).toBe('geschafft');
    expect(u.zeit).toBeLessThan(70);
    expect(u.figur.x).toBeGreaterThan(HAUSWAND);
    expect([...rufe]).toEqual(['istWeg', 'schluessel']);
    expect([...arten]).toEqual(['schloss', 'schraube', 'pfeile', 'hebel']);
  });
  it('nach dem Kästchen geht es durchs Mauseloch, und erst dahinter zur Klappe', () => {
    const u = new MenschUebung(wuerfel(3));
    Object.assign(u, { n: 3 }); u.figur.x = MAUSWAND - 1;
    u.schritt(DT, STILL); expect(u.aufgabe).toBe('geheimweg');
    for (let i = 0; i < 40; i++) u.schritt(DT, { ...STILL, x: 1 });
    expect(u.aufgabe).toBe('klappe'); expect(u.figur.x).toBeGreaterThan(MAUSWAND);
  });
  it('wer beim Knacken losläuft, hört auf; was geschafft ist, bleibt', () => {
    const u = amKasten();
    for (let i = 0; i < 400 && u.schloesser.kasten.fortschritt === 0; i++) { const z = zugFuer(u); if (z) u.knacke(z); u.schritt(DT, STILL); }
    const weit = { ...u.schloesser.kasten };
    expect(weit.fortschritt).toBeGreaterThan(0.2);
    u.schritt(DT, { ...STILL, x: -1 });
    expect([u.knacktGerade, u.stelle, u.schloesser.kasten]).toEqual([false, null, weit]);
  });
  it('ein Fehler sperrt kurz wie in der Runde, und danach geht es weiter', () => {
    const u = amKasten(), a = u.stelle!.knack.aufgabe;
    if (a.art !== 'schloss') throw new Error('Zuerst kommt das Schloss.');
    while (zugFuer(u)) u.schritt(DT, STILL);
    u.knacke({ spiel: 'schloss', um: u.zeit });
    expect(u.stelle!.knack.gesperrtBis).toBeGreaterThan(u.zeit);
    expect(u.stelle!.knack.nr).toBe(1);
    while (u.zeit < u.stelle!.knack.gesperrtBis || !zugFuer(u)) u.schritt(DT, STILL);
    u.knacke(zugFuer(u)!);
    expect(u.stelle!.fortschritt).toBeGreaterThan(0);
  });
  it('hört nach 90 Sekunden auf, egal wo man steht', () => {
    const u = new MenschUebung();
    for (let i = 0; i < 100 / DT; i++) u.schritt(DT, STILL);
    expect(u.ausgang).toBe('zeitUm');
    expect(u.zeit).toBeCloseTo(UEBUNGSZEIT, 0);
  });
  it('wer blind herumrennt, springt und auf der Karte tippt, fällt nirgends hinunter und läuft durch keine Wand', () => {
    const zufall = wuerfel(7), u = new MenschUebung(zufall);
    let drueben = false;
    for (let i = 0; i < 89 / DT && !u.ausgang; i++) {
      const w = Math.floor(zufall() * 2 ** 20);
      if (w % 5 === 0) u.tun();
      if (u.knacktGerade) u.knacke(w % 2 ? { spiel: 'pfeile', richtung: RICHTUNGEN[w % 4]! } : { spiel: 'schloss', um: u.zeit });
      drueben ||= u.gang !== null;
      u.schritt(DT, { x: (w % 3) - 0.6, z: ((w >> 4) % 3) - 1, springen: w % 7 === 0 });
      expect(u.figur.y).toBeGreaterThan(-0.01);
      if (!drueben) expect(u.figur.x).toBeLessThan(HAUSWAND);
    }
  });
});

describe('Übung Alien', () => {
  const warte = (u: AlienUebung, sekunden: number): void => { for (let i = 0; i < sekunden / DT; i++) u.schritt(DT); };
  /** Tippt und lässt der Hand Zeit. */
  const tippe = (u: AlienUebung, x: number, y: number, sekunden = 1): void => { u.greife({ x, y }); warte(u, sekunden); };
  /** Alle Tipps bis zum Schlag. */
  function bisZumSchlag(): AlienUebung {
    const u = new AlienUebung();
    tippe(u, u.figuren[0].x, 0.6); expect(u.aufgabe).toBe('glas');
    tippe(u, TISCHGLAS.x, 1); expect([u.aufgabe, u.figuren[0].lage]).toEqual(['heben', 'glas']);
    tippe(u, ALIENTISCH.x, 0.8); expect([u.aufgabe, u.tisch.lage]).toEqual(['abstellen', 'gehoben']);
    tippe(u, 5.4, 0.8, 2.5); expect([u.aufgabe, u.tisch.lage, u.figuren[2].lage]).toEqual(['schlagen', 'steht', 'versteckt']);
    return u;
  }

  it('sieben Tipps von Anfang bis Ende: greifen, Glas, Tisch heben, abstellen, zuhauen, den Benommenen greifen, reparieren', () => {
    const u = bisZumSchlag();
    u.fuehre({ x: u.tisch.x, y: 2 }); warte(u, 0.5);
    expect(u.ueberDemTisch).toBe(true);
    u.schlage(); warte(u, SCHLAG.anlauf + 0.05);
    expect([u.aufgabe, u.tisch.lage, u.figuren[2].lage]).toEqual(['benommen', 'kaputt', 'fliegt']);
    warte(u, 1);
    expect(u.figuren[2].lage).toBe('liegt');
    u.greifeNaechsten(); warte(u, 1);
    expect([u.aufgabe, u.getragen?.id, u.dunkel]).toEqual(['panne', 1, true]);
    u.repariere();
    expect(u.ausgang).toBe('geschafft');
  });
  it('allein mit dem großen Knopf geht das Greifen auch: Er nimmt den Nächsten und hebt, was gerade dran ist', () => {
    const u = new AlienUebung();
    u.greifeNaechsten(); warte(u, 1); expect(u.aufgabe).toBe('glas');
    tippe(u, TISCHGLAS.x, 2);
    u.greifeNaechsten(); warte(u, 1); expect(u.tisch.lage).toBe('gehoben');
    u.greifeNaechsten(); warte(u, 1); expect(u.tisch.lage).toBe('steht');
  });
  it('neben dem Glas abgesetzt: noch einmal greifen, nicht festhängen', () => {
    const u = new AlienUebung();
    tippe(u, u.figuren[0].x, 0.6); tippe(u, 4.6, 1);
    expect([u.aufgabe, u.figuren[0].lage]).toEqual(['greifen', 'laeuft']);
  });
  it('daneben gehauen macht nichts kaputt, und die Faust braucht eine Pause', () => {
    const u = bisZumSchlag();
    u.fuehre({ x: 3, y: 2 }); warte(u, 0.5); u.schlage(); warte(u, SCHLAG.anlauf + 0.05);
    expect([u.aufgabe, u.tisch.lage]).toEqual(['schlagen', 'steht']); expect(u.pause).toBeGreaterThan(0);
    u.schlage(); warte(u, 0.1); expect(u.schlaegt).toBe(0);
    warte(u, UEBUNGSPAUSE); u.schlage(); expect(u.schlaegt).toBeGreaterThan(0);
  });
  it('mit voller Hand gibt es keinen Schlag, und die Hand greift nichts Zweites', () => {
    const u = new AlienUebung();
    tippe(u, u.figuren[0].x, 0.6);
    u.schlage(); expect(u.schlaegt).toBe(0);
    expect(u.aufMensch({ x: u.figuren[0].x, y: 0.6 })).toBe(false);
  });
  it('Führen allein greift nie, und reparieren geht erst, wenn etwas kaputt ist', () => {
    const u = new AlienUebung();
    for (let i = 0; i < 60; i++) { u.fuehre({ x: u.figuren[0].x, y: 0.6 }); u.schritt(DT); }
    u.repariere();
    expect([u.aufgabe, u.voll]).toEqual(['greifen', false]);
    expect(u.aufMensch({ x: u.figuren[0].x, y: 0.6 })).toBe(true); expect(u.aufMensch({ x: ALIENTISCH.x, y: 0.6 })).toBe(false);
  });
  it('hört nach 90 Sekunden auf', () => {
    const u = new AlienUebung();
    warte(u, UEBUNGSZEIT + 1);
    expect(u.ausgang).toBe('zeitUm');
  });
});
