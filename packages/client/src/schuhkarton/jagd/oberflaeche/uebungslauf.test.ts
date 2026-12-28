import { aufBahn } from '@brauweg/schuhkarton-kern/jagd/knack/draht';
import { gruen, zeigerOrt } from '@brauweg/schuhkarton-kern/jagd/knack/schloss';
import type { KnackZug } from '@brauweg/schuhkarton-kern/jagd/typen';
import { SCHLAG } from '@brauweg/schuhkarton-kern/jagd/werte';
import { describe, expect, it } from 'vitest';

import { AlienUebung, ENTE, FUNDPLATZ, HAUSWAND, KASTENPLATZ, LICHTSCHALTER, MAUSWAND, MenschUebung, ALIENTISCH, TISCHGLAS, UEBUNGSPAUSE, UEBUNGSZEIT, type Eingabe } from './uebungslauf';

const DT = 1 / 20, STILL: Eingabe = { x: 0, z: 0, springen: false };
const wuerfel = (n: number) => (): number => (n = (n * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;

/** Der nächste richtige Zug für das, was gerade auf der Karte steht; null: noch warten. */
function zugFuer(u: MenschUebung): KnackZug | null {
  const a = u.stelle!.knack.aufgabe, um = u.zeit;
  switch (a.art) {
    case 'schloss': { const z = zeigerOrt(a, um), { von, bis } = gruen(a); return z > von && z < bis ? { spiel: 'schloss', um } : null; }
    case 'tresor': return { spiel: 'tresor', stand: a.stand + Math.max(-0.1, Math.min(0.1, a.ort - a.stand)), um };
    case 'draht': {
      // Ein Stück weiter die Bahn entlang.
      let rest = aufBahn(a.bahn, a.spitze).entlang + 12;
      for (let i = 1; i < a.bahn.length; i++) {
        const [ax, ay] = a.bahn[i - 1]!, [bx, by] = a.bahn[i]!, d = Math.hypot(bx - ax, by - ay);
        if (rest <= d) return { spiel: 'draht', punkte: [ax + ((bx - ax) * rest) / d, ay + ((by - ay) * rest) / d], um };
        rest -= d;
      }
      return { spiel: 'draht', punkte: [...a.bahn.at(-1)!], um };
    }
    case 'wippe': { const faellt = a.lage + a.schwung * 0.45; return { spiel: 'wippe', druck: Math.abs(faellt) < 0.04 ? null : faellt > 0 ? 'links' : 'rechts', um }; }
    default: throw new Error(`${a.art} kommt in der Übung nicht vor.`);
  }
}

/** Ein Anfänger mit einem Daumen: reagiert auf jede neue Aufgabe erst nach `denkt` Sekunden und tippt auf Schloss höchstens viermal je Sekunde. */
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
      case 'stillhalten': break;
      default:
        if (u.knacktGerade) {
          arten.add(u.stelle!.knack.aufgabe.art);
          const z = u.zeit >= zug ? zugFuer(u) : null;
          if (z) { u.knacke(z); zug = u.zeit + (z.spiel === 'schloss' ? 0.25 : 0); }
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
  it('ist mit den echten Regeln zu schaffen, auch wenn man bei jeder Aufgabe drei Sekunden liest, und zeigt vier Spiele', () => {
    const { u, rufe, arten } = spieleMensch(3);
    expect(u.ausgang).toBe('geschafft');
    expect(u.zeit).toBeLessThan(70);
    expect(u.figur.x).toBeGreaterThan(HAUSWAND);
    // Wer nur nach rechts drückt, tritt auf die Ente.
    expect([...rufe]).toEqual(['gequietscht', 'istWeg', 'schluessel']);
    expect([...arten]).toEqual(['schloss', 'tresor', 'draht', 'wippe']);
  });
  it('die Ente quietscht, wenn man auf sie tritt, und schweigt, wenn man darüberspringt', () => {
    const lauf = (springt: boolean): string[] => {
      const u = new MenschUebung(wuerfel(3)), rufe: string[] = [];
      for (let i = 0; i < 200 && u.figur.x < ENTE.x + 0.9; i++) {
        u.schritt(DT, { ...STILL, x: 1, springen: springt && u.figur.x > ENTE.x - 1 });
        if (u.zuruf && !rufe.includes(u.zuruf.text)) rufe.push(u.zuruf.text);
      }
      expect(u.figur.x).toBeGreaterThan(ENTE.x + 0.5);
      return rufe;
    };
    expect([lauf(false).includes('gequietscht'), lauf(true).includes('gequietscht')]).toEqual([true, false]);
  });
  it('nach dem Kästchen geht es durchs Mauseloch, und erst dahinter kommt die Schallwelle', () => {
    const u = new MenschUebung(wuerfel(3));
    Object.assign(u, { n: 3 }); u.figur.x = MAUSWAND - 1;
    u.schritt(DT, STILL); expect(u.aufgabe).toBe('geheimweg');
    for (let i = 0; i < 40; i++) u.schritt(DT, { ...STILL, x: 1 });
    expect(u.aufgabe).toBe('stillhalten'); expect(u.figur.x).toBeGreaterThan(MAUSWAND);
  });
  it('wer sich rührt, wenn die Welle kommt, ist gehört, und sie kommt noch einmal; wer stillhält, darf weiter', () => {
    const u = new MenschUebung(wuerfel(3)), ueber = (e: Eingabe, huepft = false): void => {
      for (let i = 0; i < 200 && u.welle === null; i++) u.schritt(DT, STILL);
      expect(u.welle).not.toBeNull();
      for (let i = 0; i < 200 && u.welle !== null; i++) u.schritt(DT, { ...e, springen: huepft && i % 2 === 0 });
    };
    Object.assign(u, { n: 4 }); u.figur.x = MAUSWAND + 2;
    ueber({ ...STILL, z: 1 }); expect([u.aufgabe, u.zuruf?.text]).toEqual(['stillhalten', 'gehoert']);
    // Auch wer nur hüpft, ist zu hören.
    ueber(STILL, true); expect([u.aufgabe, u.zuruf?.text]).toEqual(['stillhalten', 'gehoert']);
    ueber(STILL); expect(u.aufgabe).toBe('werkzeug');
  });
  it('vor der Haustür liegt der Schraubenzieher: Erst wer dort war, soll sie aufschrauben', () => {
    const u = new MenschUebung(wuerfel(3));
    Object.assign(u, { n: 5 }); u.figur.x = FUNDPLATZ.x - 1.5;
    u.schritt(DT, STILL); expect(u.aufgabe).toBe('werkzeug');
    for (let i = 0; i < 60 && u.aufgabe === 'werkzeug'; i++) u.schritt(DT, { ...STILL, x: 1 });
    expect(u.aufgabe).toBe('klappe'); expect(u.figur.x).toBeLessThan(HAUSWAND);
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
      if (u.knacktGerade) u.knacke(w % 2 ? { spiel: 'wippe', druck: 'links', um: u.zeit } : { spiel: 'schloss', um: u.zeit });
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
  /** Hat den Ersten schon gehört. */
  function gehoert(): AlienUebung {
    const u = new AlienUebung();
    u.horche();
    for (let i = 0; i < 100 && u.aufgabe === 'horchen'; i++) u.schritt(DT);
    expect(u.aufgabe).toBe('greifen');
    return u;
  }
  /** Alle Tipps bis zum Schlag. */
  function bisZumSchlag(): AlienUebung {
    const u = gehoert();
    tippe(u, u.figuren[0].x, 0.6); expect(u.aufgabe).toBe('glas');
    tippe(u, TISCHGLAS.x, 1); expect([u.aufgabe, u.figuren[0].lage]).toEqual(['heben', 'glas']);
    tippe(u, ALIENTISCH.x, 0.8); expect([u.aufgabe, u.tisch.lage]).toEqual(['abstellen', 'gehoben']);
    tippe(u, 5.4, 0.8, 2.5); expect([u.aufgabe, u.tisch.lage, u.figuren[2].lage]).toEqual(['schlagen', 'steht', 'versteckt']);
    return u;
  }

  it('erst horchen: Bis die Welle ihn erreicht, ist der Erste nicht zu sehen und nicht zu greifen, dann steht sein Echo da', () => {
    const u = new AlienUebung();
    warte(u, 2);
    expect([u.verborgen, u.aufMensch({ x: u.figuren[0].x, y: 0.6 })]).toEqual([true, false]);
    u.greifeNaechsten(); warte(u, 1); expect(u.voll).toBe(false);
    u.horche(); warte(u, 0.1); expect(u.schall).toBeGreaterThan(0);
    warte(u, 1.2);
    expect([u.aufgabe, u.verborgen, u.echo?.id]).toEqual(['greifen', false, u.figuren[0].id]);
    warte(u, 2); expect([u.schall, u.echo]).toEqual([null, null]);
  });
  it('acht Tipps von Anfang bis Ende: horchen, greifen, Glas, Tisch heben, abstellen, zuhauen, den Benommenen greifen, zum Schalter und reparieren', () => {
    const u = bisZumSchlag();
    u.fuehre({ x: u.tisch.x, y: 2 }); warte(u, 0.5);
    expect(u.ueberDemTisch).toBe(true);
    u.schlage(); warte(u, SCHLAG.anlauf + 0.05);
    expect([u.aufgabe, u.tisch.lage, u.figuren[2].lage]).toEqual(['benommen', 'kaputt', 'fliegt']);
    warte(u, 1);
    expect(u.figuren[2].lage).toBe('liegt');
    u.greifeNaechsten(); warte(u, 1);
    expect([u.aufgabe, u.getragen?.id, u.dunkel]).toEqual(['panne', 1, true]);
    // Von weitem geht es nicht: erst mit der Hand zum Schalter.
    u.repariere(); expect([u.davor, u.ausgang]).toEqual([false, null]);
    u.fuehre({ x: LICHTSCHALTER.x, y: LICHTSCHALTER.y }); warte(u, 1);
    if (u.voll) { u.greifeNaechsten(); warte(u, 1); u.fuehre({ x: LICHTSCHALTER.x, y: LICHTSCHALTER.y }); warte(u, 1); }
    expect(u.davor).toBe(true);
    u.repariere();
    expect(u.ausgang).toBe('geschafft');
  });
  it('allein mit dem großen Knopf geht das Greifen auch: Er nimmt den Nächsten und hebt, was gerade dran ist', () => {
    const u = gehoert();
    u.greifeNaechsten(); warte(u, 1); expect(u.aufgabe).toBe('glas');
    tippe(u, TISCHGLAS.x, 2);
    u.greifeNaechsten(); warte(u, 1); expect(u.tisch.lage).toBe('gehoben');
    u.greifeNaechsten(); warte(u, 1); expect(u.tisch.lage).toBe('steht');
  });
  it('neben dem Glas abgesetzt: noch einmal greifen, nicht festhängen', () => {
    const u = gehoert();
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
    const u = gehoert();
    tippe(u, u.figuren[0].x, 0.6);
    u.schlage(); expect(u.schlaegt).toBe(0);
    expect(u.aufMensch({ x: u.figuren[0].x, y: 0.6 })).toBe(false);
  });
  it('Führen allein greift nie, und reparieren geht erst, wenn etwas kaputt ist', () => {
    const u = gehoert();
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
