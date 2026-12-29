import { aufBahn } from '@brauweg/schuhkarton-kern/jagd/knack/draht';
import type { Eingabe, KnackZug } from '@brauweg/schuhkarton-kern/jagd/typen';
import { ALIEN, SCHLAG } from '@brauweg/schuhkarton-kern/jagd/werte';
import { describe, expect, it } from 'vitest';

import { AlienUebung, ENTE, FUNDPLATZ, HAUSWAND, HOCKERPLATZ, KARTONKISTE, KARTONPLATZ, KASTENPLATZ, KREISPLATZ, LICHTSCHALTER, MAUSWAND, MENSCH_AUFGABEN, MenschUebung, SCHUHPLATZ, SEIL, TISCHPLATZ, UEBUNGSFARBE, UEBUNGSPAUSE, UEBUNGSZEIT, type Aufgabe } from './uebungslauf';

const DT = 1 / 20, STILL: Eingabe = { x: 0, z: 0, springen: false };
/** Bei dieser Aufgabe, an dieser Stelle. */
function bei(aufgabe: Aufgabe, ort: { x: number; y?: number }): MenschUebung {
  const u = new MenschUebung(wuerfel(3));
  Object.assign(u, { n: MENSCH_AUFGABEN.indexOf(aufgabe as (typeof MENSCH_AUFGABEN)[number]) }); Object.assign(u.figur, ort);
  return u;
}
const wuerfel = (n: number) => (): number => (n = (n * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;

/** Der nächste richtige Zug für das, was gerade auf der Karte steht; null: noch warten. */
function zugFuer(u: MenschUebung): KnackZug | null {
  const a = u.stelle!.knack.aufgabe, um = u.zeit;
  switch (a.art) {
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

/** Ein Anfänger mit einem Daumen: reagiert auf jede neue Aufgabe erst nach `denkt` Sekunden, springt zweimal je Sekunde und achtet beim Klettern nicht auf den Takt. */
function spieleMensch(denkt: number): { u: MenschUebung; rufe: Set<string>; arten: Set<string> } {
  const u = new MenschUebung(wuerfel(3)), rufe = new Set<string>(), arten = new Set<string>();
  let seit = 0, n = -1, druck = 0;
  while (!u.ausgang) {
    if (u.n !== n) { n = u.n; seit = 0; }
    seit += DT;
    let e = STILL;
    if (seit > denkt) switch (u.aufgabe) {
      case 'hinaus': { const springt = u.zeit >= druck; if (springt) druck = u.zeit + 0.5; e = { ...STILL, x: 1, springen: springt }; break; }
      case 'verstecken': if (!u.imSchuh) e = { ...STILL, x: 1 }; break;
      case 'klettern': if (u.klettert && u.zeit >= druck) { u.tun(); druck = u.zeit + 0.5; } e = { ...STILL, x: 1 }; break;
      case 'geheimweg': e = { ...STILL, x: 1 }; break;
      case 'stillhalten': break;
      default:
        if (u.knacktGerade) {
          arten.add(u.stelle!.knack.aufgabe.art);
          const z = zugFuer(u);
          if (z) u.knacke(z);
        } else if (u.tat().art === 'nichts') e = { ...STILL, x: 1 }; else u.tun();
    }
    u.schritt(DT, e);
    if (u.zuruf) rufe.add(u.zuruf.text);
  }
  return { u, rufe, arten };
}

describe('Übung Mensch', () => {
  it('ist mit den echten Regeln zu schaffen, auch wenn man bei jeder Aufgabe drei Sekunden liest, und zeigt drei Spiele', () => {
    const { u, rufe, arten } = spieleMensch(3);
    expect(u.ausgang).toBe('geschafft');
    expect(u.zeit).toBeLessThan(70);
    expect(u.figur.x).toBeGreaterThan(HAUSWAND);
    // Wer nur nach rechts drückt, tritt auf die Ente.
    expect([...rufe]).toEqual(['versteckt', 'oben', 'schluessel', 'gequietscht']);
    expect([...arten]).toEqual(['tresor', 'draht', 'wippe']);
  });
  it('die Ente quietscht, wenn man auf sie tritt, und schweigt, wenn man darüberspringt', () => {
    const lauf = (springt: boolean): string[] => {
      const u = bei('werkzeug', { x: ENTE.x - 1.6 }), rufe: string[] = [];
      for (let i = 0; i < 200 && u.figur.x < ENTE.x + 0.9; i++) {
        u.schritt(DT, { ...STILL, x: 1, springen: springt && u.figur.x > ENTE.x - 1 });
        if (u.zuruf && !rufe.includes(u.zuruf.text)) rufe.push(u.zuruf.text);
      }
      expect(u.figur.x).toBeGreaterThan(ENTE.x + 0.5);
      return rufe;
    };
    expect([lauf(false).includes('gequietscht'), lauf(true).includes('gequietscht')]).toEqual([true, false]);
  });
  it('aus dem Schuhkarton geht es nur von oben: Unten hält die Pappe, vom Stapel führt das Seil hinaus, und man landet mitten im Kreis', () => {
    const u = new MenschUebung(wuerfel(3)), druecke = (sekunden: number, e: Eingabe): void => { for (let i = 0; i < sekunden / DT; i++) u.schritt(DT, e); };
    // Ohne Springen kommt niemand über den Würfel.
    druecke(4, { ...STILL, x: 1 }); expect([u.figur.x < KARTONPLATZ.x1 / 2, u.tat().art]).toEqual([true, 'nichts']);
    u.tun(); expect(u.gang).toBeNull();
    // Oben braucht es keinen Knopf: Wer ans Seil läuft, ist unterwegs.
    for (let i = 0; i < 400 && !u.gang; i++) u.schritt(DT, { ...STILL, x: 1, springen: i % 10 === 0 });
    expect(u.gang?.art).toBe('seil'); expect(u.figur.y).toBeGreaterThanOrEqual(SEIL.h - 0.05);
    let hoch = 0;
    while (u.gang) { u.schritt(DT, STILL); hoch = Math.max(hoch, u.figur.y); }
    expect(hoch).toBeCloseTo(KARTONPLATZ.h, 0); expect(u.figur.y).toBe(0);
    expect(u.aufgabe).toBe('verstecken'); expect(Math.abs(u.figur.x - KREISPLATZ.x)).toBeLessThan(KREISPLATZ.r);
    // Wer einmal draußen ist, kommt nicht wieder hinein.
    druecke(1, { ...STILL, x: -1 }); expect(u.figur.x).toBeGreaterThan(KARTONPLATZ.x1);
  });
  it('versteckt ist, wer im Schuh steckt, und der liegt außerhalb des Kreises', () => {
    expect(SCHUHPLATZ.x - SCHUHPLATZ.b / 2).toBeGreaterThan(KREISPLATZ.x + KREISPLATZ.r);
    const u = bei('verstecken', { x: KREISPLATZ.x });
    for (let i = 0; i < 40; i++) u.schritt(DT, STILL);
    expect([u.aufgabe, u.imSchuh]).toEqual(['verstecken', false]);
    for (let i = 0; i < 100 && !u.imSchuh; i++) u.schritt(DT, { ...STILL, x: 1 });
    expect(u.imSchuh).toBe(true);
    for (let i = 0; i < 40; i++) u.schritt(DT, STILL);
    expect([u.aufgabe, u.zuruf?.text]).toEqual(['klettern', 'versteckt']);
  });
  it('auf den Tisch kommt man nur am Bein hinauf, und dabei zeigt der große Knopf das Ziehen', () => {
    const u = bei('klettern', { x: TISCHPLATZ.x - TISCHPLATZ.b / 2 - 1.5 });
    for (let i = 0; i < 40 && !u.klettert; i++) u.schritt(DT, { ...STILL, x: 1, springen: i % 6 === 0 });
    expect([u.klettert, u.tat().art]).toEqual([true, 'ziehen']); expect(u.zug()).toMatchObject({ folge: 0 });
    for (let i = 0; i < 200 && u.aufgabe === 'klettern'; i++) { if (u.zug()?.sitzt) u.tun(); u.schritt(DT, { ...STILL, x: 1 }); }
    expect([u.aufgabe, u.zuruf?.text]).toEqual(['kasten', 'oben']); expect(u.figur.y).toBeCloseTo(TISCHPLATZ.h, 1);
  });
  it('das Kästchen knackt nur, wer oben auf dem Tisch davorsteht', () => {
    expect([bei('kasten', { x: KASTENPLATZ.x - 0.9, y: 0 }).tat().art, bei('kasten', { x: KASTENPLATZ.x - 0.9, y: TISCHPLATZ.h }).tat().art]).toEqual(['nichts', 'knacken']);
  });
  it('nach dem Kästchen geht es durchs Mauseloch, und erst dahinter kommt die Schallwelle', () => {
    const u = bei('geheimweg', { x: MAUSWAND - 1 });
    u.schritt(DT, STILL); expect(u.aufgabe).toBe('geheimweg');
    for (let i = 0; i < 40; i++) u.schritt(DT, { ...STILL, x: 1 });
    expect(u.aufgabe).toBe('stillhalten'); expect(u.figur.x).toBeGreaterThan(MAUSWAND);
  });
  it('wer sich rührt, wenn die Welle kommt, ist gehört, und sie kommt noch einmal; wer stillhält, darf weiter', () => {
    const u = bei('stillhalten', { x: MAUSWAND + 1.5 }), ueber = (e: Eingabe, huepft = false): void => {
      for (let i = 0; i < 200 && u.welle === null; i++) u.schritt(DT, STILL);
      expect(u.welle).not.toBeNull();
      for (let i = 0; i < 200 && u.welle !== null; i++) u.schritt(DT, { ...e, springen: huepft && i % 2 === 0 });
    };
    ueber({ ...STILL, z: 1 }); expect([u.aufgabe, u.zuruf?.text]).toEqual(['stillhalten', 'gehoert']);
    // Auch wer nur hüpft, ist zu hören.
    ueber(STILL, true); expect([u.aufgabe, u.zuruf?.text]).toEqual(['stillhalten', 'gehoert']);
    ueber(STILL); expect(u.aufgabe).toBe('werkzeug');
  });
  it('vor der Klappe liegt der Schraubenzieher: Erst wer ihn hat, kann sie öffnen', () => {
    const u = bei('werkzeug', { x: FUNDPLATZ.x - 1.5 });
    u.schritt(DT, STILL); expect(u.aufgabe).toBe('werkzeug');
    for (let i = 0; i < 60 && u.aufgabe === 'werkzeug'; i++) u.schritt(DT, { ...STILL, x: 1 });
    expect(u.aufgabe).toBe('klappe'); expect(u.figur.x).toBeLessThan(HAUSWAND);
  });
  it('wer beim Knacken losläuft, hört auf; was geschafft ist, bleibt', () => {
    const u = bei('klappe', { x: HAUSWAND - 0.9 });
    // Wie in der Runde: Der erste Druck setzt den Schraubenzieher an, der zweite fängt an zu knacken.
    expect(u.tat()).toMatchObject({ art: 'ansetzen', werkzeug: 'schraubenzieher', farbe: UEBUNGSFARBE });
    u.tun(); expect([u.knacktGerade, u.angesetzt, u.tat().art]).toEqual([false, true, 'knacken']);
    u.tun();
    for (let i = 0; i < 400 && u.schloesser.klappe.fortschritt < 0.3; i++) { const z = zugFuer(u); if (z) u.knacke(z); u.schritt(DT, STILL); }
    const weit = { ...u.schloesser.klappe };
    expect(weit.fortschritt).toBeGreaterThan(0.2);
    u.schritt(DT, { ...STILL, x: -1 });
    expect([u.knacktGerade, u.stelle, u.schloesser.klappe]).toEqual([false, null, weit]);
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
      if (u.knacktGerade) u.knacke(w % 2 ? { spiel: 'wippe', druck: 'links', um: u.zeit } : { spiel: 'tresor', stand: zufall(), um: u.zeit });
      drueben ||= u.gang?.art === 'klappe';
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
    tippe(u, u.figuren[0].x, 0.6); expect(u.aufgabe).toBe('karton');
    tippe(u, KARTONKISTE.x, 1); expect([u.aufgabe, u.figuren[0].lage]).toEqual(['heben', 'karton']);
    tippe(u, HOCKERPLATZ.x, 0.8); expect([u.aufgabe, u.hocker.lage]).toEqual(['abstellen', 'gehoben']);
    tippe(u, 5.4, 0.8, 2.5); expect([u.aufgabe, u.hocker.lage, u.figuren[2].lage]).toEqual(['schlagen', 'steht', 'versteckt']);
    return u;
  }

  it('erst horchen: Bis die Welle ihn erreicht, ist der Erste nicht zu sehen und nicht zu greifen, dann steht sein Echo da', () => {
    const u = new AlienUebung();
    warte(u, 2);
    expect([u.verborgen, u.aufMensch({ x: u.figuren[0].x, y: 0.6 })]).toEqual([true, false]);
    u.fuehre({ x: u.figuren[0].x, y: 2 }); warte(u, 0.3); u.greifeHier(); warte(u, 1); expect(u.voll).toBe(false);
    u.horche(); warte(u, 0.1); expect(u.schall).toBeGreaterThan(0);
    warte(u, 1.2);
    expect([u.aufgabe, u.verborgen, u.echo?.id]).toEqual(['greifen', false, u.figuren[0].id]);
    warte(u, 2); expect([u.schall, u.echo]).toEqual([null, null]);
  });
  it('von Anfang bis Ende: horchen, greifen, Schuhkarton, Hocker heben, abstellen, zuhauen, auch den Benommenen in den Schuhkarton, zum Schalter und reparieren', () => {
    const u = bisZumSchlag();
    u.fuehre({ x: u.hocker.x, y: 2 }); warte(u, 0.5);
    expect(u.ueberDemHocker).toBe(true);
    u.schlage(); warte(u, SCHLAG.anlauf + 0.05);
    expect([u.aufgabe, u.hocker.lage, u.figuren[2].lage]).toEqual(['benommen', 'kaputt', 'fliegt']);
    warte(u, 1);
    expect(u.figuren[2].lage).toBe('liegt');
    u.fuehre({ x: u.figuren[2].x, y: 2 }); warte(u, 0.3); u.greifeHier(); warte(u, 1);
    // Erst wenn auch er im Karton sitzt, geht das Licht aus: Mit voller Hand repariert niemand.
    expect([u.aufgabe, u.satz, u.getragen?.id, u.dunkel]).toEqual(['benommen', 'karton', 1, false]);
    tippe(u, KARTONKISTE.x, 1.5);
    expect([u.aufgabe, u.satz, u.voll, u.dunkel, u.figuren[2].lage]).toEqual(['panne', 'panne', false, true, 'karton']);
    // Von weitem geht es nicht: erst mit der Hand zum Schalter.
    u.repariere(); expect([u.davor, u.ausgang]).toEqual([false, null]);
    u.fuehre({ x: LICHTSCHALTER.x, y: LICHTSCHALTER.y }); warte(u, 1);
    expect(u.davor).toBe(true);
    u.repariere();
    expect(u.ausgang).toBe('geschafft');
  });
  it('der große Knopf packt, wen der Kreis unter der Hand erreicht, und niemanden daneben', () => {
    const griff = (weg: number): boolean => { const u = gehoert(), [f] = u.figuren; u.fuehre({ x: f.x + weg, y: 2 }); for (let i = 0; i < 20 && u.hand.x !== f.x + weg; i++) { f.sinn = 1; u.fuehre({ x: f.x + weg, y: 2 }); u.schritt(DT); } u.greifeHier(); warte(u, 0.6); return u.voll; };
    expect([griff(0), griff(ALIEN.griffWeite - 0.4), griff(ALIEN.griffWeite + 0.4)]).toEqual([true, true, false]);
  });
  it('mit dem Knopf allein geht auch das Ding unter der Hand und das Abstellen', () => {
    const u = gehoert();
    tippe(u, u.figuren[0].x, 0.6); tippe(u, KARTONKISTE.x, 2); expect(u.aufgabe).toBe('heben');
    u.greifeHier(); warte(u, 1); expect(u.hocker.lage).toBe('steht');
    u.fuehre({ x: HOCKERPLATZ.x, y: 2 }); warte(u, 0.5);
    u.greifeHier(); warte(u, 1); expect(u.hocker.lage).toBe('gehoben');
    u.greifeHier(); warte(u, 1); expect(u.hocker.lage).toBe('steht');
  });
  it('neben dem Schuhkarton abgesetzt: noch einmal greifen, nicht festhängen', () => {
    const u = gehoert();
    tippe(u, u.figuren[0].x, 0.6); tippe(u, 4.6, 1);
    expect([u.aufgabe, u.figuren[0].lage]).toEqual(['greifen', 'laeuft']);
  });
  it('auch den Benommenen kann man daneben absetzen: Dann läuft er wieder, und man greift noch einmal', () => {
    const u = bisZumSchlag();
    u.fuehre({ x: u.hocker.x, y: 2 }); warte(u, 0.5); u.schlage(); warte(u, SCHLAG.anlauf + 1.1);
    tippe(u, u.figuren[2].x, 1); expect(u.satz).toBe('karton');
    tippe(u, 4.6, 1); expect([u.aufgabe, u.satz, u.figuren[2].lage]).toEqual(['benommen', 'greifen', 'laeuft']);
    tippe(u, u.figuren[2].x, 0.6); tippe(u, KARTONKISTE.x, 2); expect(u.aufgabe).toBe('panne');
  });
  it('daneben gehauen macht nichts kaputt, und die Faust braucht eine Pause', () => {
    const u = bisZumSchlag();
    u.fuehre({ x: 3, y: 2 }); warte(u, 0.5); u.schlage(); warte(u, SCHLAG.anlauf + 0.05);
    expect([u.aufgabe, u.hocker.lage]).toEqual(['schlagen', 'steht']); expect(u.pause).toBeGreaterThan(0);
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
    expect(u.aufMensch({ x: u.figuren[0].x, y: 0.6 })).toBe(true); expect(u.aufMensch({ x: HOCKERPLATZ.x, y: 0.6 })).toBe(false);
  });
  it('hört nach 90 Sekunden auf', () => {
    const u = new AlienUebung();
    warte(u, UEBUNGSZEIT + 1);
    expect(u.ausgang).toBe('zeitUm');
  });
});
