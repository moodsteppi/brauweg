// @vitest-environment node
/**
 * Die Vorhersage gegen den echten Regelkern, mit einer Leitung dazwischen: 120 ms hin und zurück, 5 % der Pakete gehen
 * verloren. Die Leitung ist eine WebSocket, also TCP: Verlorenes kommt später noch einmal, und alles dahinter wartet so lange.
 * Eine zweite Leitung verschluckt Nachrichten wirklich; so schlecht ist keine echte, aber auch sie darf nichts umwerfen.
 */
import { describe, expect, it } from 'vitest';

import { amHohenVorbei, DINGE, DURCHGAENGE, festmacher, GRUND, HANDSPERREN, LEITER, MAUER, TUEREN } from '@brauweg/schuhkarton-kern/jagd/arena';
import { beginneLuftweg, neueLauffigur } from '@brauweg/schuhkarton-kern/jagd/bewegung';
import { einstiegRichtung } from '@brauweg/schuhkarton-kern/jagd/einstieg';
import { EIMER, EIMERBRETT, EIMERROHR } from '@brauweg/schuhkarton-kern/jagd/eimerplatz';
import { DECKENRING, FLUGZEUGPLATZ, STEIGROHR } from '@brauweg/schuhkarton-kern/jagd/fliegerplatz';
import { vorlauf } from '@brauweg/schuhkarton-kern/jagd/handlauf';
import { neuerFlug, neuesSeil } from '@brauweg/schuhkarton-kern/jagd/luftweg';
import { Runde } from '@brauweg/schuhkarton-kern/jagd/runde';
import { imRohr, ROHREBENE, ROHRLOECHER, rohrBei, rohrDavor } from '@brauweg/schuhkarton-kern/jagd/rohre';
import { imStadt, stadtDavor, stadtOrt, TORHOEHE } from '@brauweg/schuhkarton-kern/jagd/stadt';
import { taktdruck } from '@brauweg/schuhkarton-kern/jagd/takt';
import { TIEFE, TUNNEL, tunnelBei } from '@brauweg/schuhkarton-kern/jagd/tunnel';
import type { Aktion, Eingabe, Lauffigur, Punkt, Punkt3, Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';
import { ALIEN, DT, DURCHGANG, MENSCH, ROHRWERTE, SCHLAG, SEIL, TUNNELWERTE } from '@brauweg/schuhkarton-kern/jagd/werte';

import { Handfuehrung, Vorhersage, type Handstand } from './vorhersage';

interface Fahrt {
  start: Punkt3;
  winkel?: number;
  sekunden: number;
  eingabe: (t: number, ort: Punkt3, figur: Lauffigur) => Partial<Eingabe>;
  /** Zu dieser Zeit drückt der Daumen einmal den großen Knopf. */
  tun?: number;
  vorbereiten?: (r: Runde) => void;
  /** Vor jedem Takt des Servers. */
  dabei?: (r: Runde, t: number) => void;
  /** Sekunden je Richtung. */
  weg?: number;
  verlust?: number;
  verschluckt?: boolean;
  bilder?: number;
  saat?: number;
}

const wuerfel = (saat: number) => (): number => { saat = (saat * 1664525 + 1013904223) % 4294967296; return saat / 4294967296; };

/** Eine Richtung der Leitung. Nichts überholt: Was hinter einem verlorenen Paket kommt, wartet mit. */
class Leitung<T> {
  private schlange: { an: number; was: T }[] = [];
  private zuletzt = 0;
  constructor(private readonly weg: number, private readonly verlust: number, private readonly zufall: () => number, private readonly verschluckt: boolean) {}
  schicke(jetzt: number, was: T): void {
    let an = jetzt + this.weg + (this.verlust > 0 ? this.zufall() * 0.008 : 0);
    if (this.zufall() < this.verlust) { if (this.verschluckt) return; an += 2 * this.weg + 0.03; }
    this.zuletzt = Math.max(this.zuletzt, an);
    this.schlange.push({ an: this.zuletzt, was });
  }
  hole(jetzt: number): T[] { const da = this.schlange.filter((s) => s.an <= jetzt); this.schlange.splice(0, da.length); return da.map((s) => s.was); }
}

function fahre(f: Fahrt) {
  const { weg = 0.06, verlust = 0.05, verschluckt = false, bilder = 60 } = f, zufall = wuerfel(f.saat ?? 5);
  const r = new Runde({ startwert: 7, sitze: [{ rolle: 'alien', name: 'A', bot: false }, { rolle: 'mensch', name: 'M', bot: false }] });
  f.vorbereiten?.(r);
  Object.assign(r.welt.menschen[0]!, neueLauffigur(f.start, f.winkel ?? 0));
  const hin = new Leitung<Aktion>(weg, verlust, zufall, verschluckt), her = new Leitung<string>(weg, verlust, zufall, verschluckt);
  const v = new Vorhersage();
  let serverzeit = 0, gesendet = 0;
  const dt = 1 / bilder, verlauf: (Punkt3 & { t: number; amBoden: boolean; gang: boolean })[] = [];
  for (let t = 0; t < f.sekunden; t += dt) {
    // Bis die erste Bestätigung da war, kennt das Gerät die Länge der Leitung nicht; dieser eine Satz zählt nicht mit.
    if (t < 0.4) Object.assign(v.messung, { groesster: 0, anzahl: 0, ueber5cm: 0 });
    for (const a of hin.hole(t)) r.handeln(1, JSON.parse(JSON.stringify(a)) as Aktion);
    while (serverzeit <= t) { serverzeit += DT; f.dabei?.(r, t); r.schritt(); her.schicke(t, JSON.stringify(r.sichtFuer(1, r.letztesEreignis))); }
    for (const s of her.hole(t)) v.abgleich(JSON.parse(s) as Sicht);
    if (f.tun !== undefined && t >= f.tun && t - dt < f.tun) hin.schicke(t, { art: 'tun' });
    const ort = verlauf.at(-1) ?? f.start;
    const b = v.bild(dt, () => ({ x: 0, z: 0, springen: false, ...f.eingabe(t, ort, v.stand!) }), null, (a) => { gesendet++; hin.schicke(t, a); });
    if (b) verlauf.push({ t, x: b.x, y: b.y, z: b.z, amBoden: b.figur.amBoden, gang: b.figur.gang !== null });
  }
  /** Größter Unterschied zwischen zwei aufeinanderfolgenden Bildwegen: Das ist, was man als Ruckeln sieht. */
  let ruck = 0;
  for (let i = 2; i < verlauf.length; i++) {
    const [a, b, c] = [verlauf[i - 2]!, verlauf[i - 1]!, verlauf[i]!];
    ruck = Math.max(ruck, Math.hypot(c.x - 2 * b.x + a.x, c.y - 2 * b.y + a.y, c.z - 2 * b.z + a.z));
  }
  return { r, v, verlauf, ruck, gesendet, server: r.welt.menschen[0]!, messung: v.messung };
}
const cm = (m: number): string => `${(m * 100).toFixed(1)} cm`;

/**
 * Dieselbe Fahrt mit sechs verschiedenen Leitungen und einmal ohne Verlust. Ohne Verlust stimmt alles auf den Millimeter,
 * bis auf den einen Takt, nach dem das Gerät sich einen Vorrat anlegt. Mit Verlust bleibt ein Rest: Kommt eine Richtungsänderung beim Server zu spät an, ist er schon in die alte
 * weitergelaufen, und das kann kein Gerät vorher wissen. Zählt, wie oft das ist und ob man es sieht (`ruck` gegen die Fahrt
 * ohne Verlust; Anlaufen und Umkehren sind dort schon enthalten).
 */
function pruefe(was: string, f: Fahrt) {
  const glatt = fahre({ ...f, verlust: 0 }), fahrten = [1, 2, 3, 4, 5, 6].map((saat) => fahre({ ...f, saat }));
  const groesster = Math.max(...fahrten.map((x) => x.messung.groesster)), ruck = Math.max(...fahrten.map((x) => x.ruck));
  const daneben = fahrten.reduce((n, x) => n + x.messung.ueber5cm, 0) / fahrten.reduce((n, x) => n + x.messung.anzahl, 0);
  console.info(`${was}: größter Versatz ${cm(groesster)} (ohne Verlust ${cm(glatt.messung.groesster)}), über 5 cm nach ${(daneben * 100).toFixed(1)} % der Bestätigungen, Ruck je Bild ${cm(ruck)} (ohne Verlust ${cm(glatt.ruck)})`);
  expect(glatt.messung.ueber5cm).toBeLessThan(3);
  return { fahrten, groesster, daneben, mehrRuck: ruck - glatt.ruck, glatt: glatt.ruck };
}

/** Kreuz und quer mit Sprüngen, wie jemand, der flieht. Neue Richtung alle halbe Sekunde. */
const flucht = (t: number): Partial<Eingabe> => {
  const w = [0.3, 2.2, 1.1, 3.9, 5.2, 0.8, 2.9, 4.4][Math.floor(t * 2) % 8]!;
  return { x: Math.sin(w), z: Math.cos(w), springen: t % 1.3 < 0.12 };
};

/** Läuft in diesen Durchgang hinein und lässt los, sobald er unterwegs ist: Drücken muss man dort nichts. */
function hinein(nr: number): Fahrt['eingabe'] {
  let zuletzt = -1, drin = false;
  return (t, ort, figur) => {
    if (t < zuletzt) drin = false;
    zuletzt = t; drin ||= t > 0.2 && !!figur?.gang;
    return t < 0.6 || drin ? {} : einstiegRichtung(ort, nr)!;
  };
}

describe('eigene Figur bei 120 ms und 5 % Verlust', () => {
  it('läuft und springt am Boden', () => {
    const f = pruefe('Boden', { start: { x: 22, y: 0, z: 13 }, sekunden: 20, eingabe: flucht });
    // Der größte Wert hängt an einer Hausecke: Auf dem Gerät stieß die Figur an, beim Server kam sie vorbei.
    expect(f.groesster).toBeLessThan(2.8);
    expect(f.daneben).toBeLessThan(0.025);
  });

  it('springt auf die Kommode am Fenster und wieder herunter', () => {
    const f = pruefe('Möbel', { start: { x: 64, y: 0, z: 26 }, sekunden: 14, eingabe: (t) => ({ x: t % 3 < 1.6 ? 1 : -1, springen: t % 0.8 < 0.1 }) });
    for (const x of f.fahrten) expect(Math.max(...x.verlauf.map((b) => b.y))).toBeGreaterThan(1);
    expect(f.groesster).toBeLessThan(2.8);
    expect(f.daneben).toBeLessThan(0.03);
  });

  // Durch alle Löcher im Boden geht es gleich tief hinunter: Eines steht für alle.
  it.each(DURCHGAENGE.filter((d, i, alle) => !d.hinaus && d.art !== 'rohrloch' && d.art !== 'steigrohr' && d.art !== 'farbrohr' && alle.findIndex((e) => e.art === d.art) === i))('durch: $art', ({ nr, a, b }) => {
    const f = pruefe('Durchgang', {
      start: a, sekunden: 7 + DURCHGANG.dauer[DURCHGAENGE[nr]!.art], eingabe: hinein(nr),
      vorbereiten: (r) => { r.welt.durchgaenge[nr]!.zustand = 'offen'; },
    });
    for (const x of f.fahrten) {
      expect(x.verlauf.some((v) => v.gang)).toBe(true);
      const ende = x.verlauf.at(-1)!;
      expect(Math.hypot(ende.x - b.x, ende.z - b.z)).toBeLessThan(0.05);
    }
    // Hinein läuft das Gerät im selben Augenblick wie der Finger, es wartet nicht auf den Server.
    expect(f.mehrRuck).toBeLessThan(Math.max(0.05, f.glatt * 0.75));
  });

  it('läuft in vollem Lauf nach Tropfstadt hinein und wieder hinaus, rennt und springt dort durch die Gassen, ohne dass es ruckelt', () => {
    const hinein = pruefe('Stadtloch', { start: { ...stadtDavor, z: stadtDavor.z - 2 }, sekunden: 3, eingabe: () => ({ z: 1 }) }), hinaus = pruefe('hinaus', { start: stadtOrt(0, TORHOEHE, 1.2), sekunden: 3, eingabe: () => ({ z: -1 }) });
    // Niemand wird geführt: Es ist ein Schritt wie jeder andere, auf dem Gerät wie beim Server.
    for (const { verlauf } of [...hinein.fahrten, ...hinaus.fahrten]) expect(verlauf.some((v) => v.gang)).toBe(false);
    for (const { verlauf } of hinein.fahrten) expect(imStadt(verlauf.at(-1)!.y)).toBe(true);
    for (const { verlauf } of hinaus.fahrten) expect(imStadt(verlauf.at(-1)!.y)).toBe(false);
    const markt = pruefe('Gassen', { start: stadtOrt(10.9, 0.3, 3.5), sekunden: 14, eingabe: flucht });
    expect(markt.fahrten.every((f) => f.verlauf.every((v) => imStadt(v.y)))).toBe(true);
    expect(markt.groesster).toBeLessThan(2.8);
    // Im Loch wechselt die Ebene der Regeln: In deren Maßen ist das ein Satz von 35 m, im Bild geht es glatt hindurch (ebene.ts, stadtgang.test.ts).
    for (const f of [hinein, hinaus, markt]) expect(f.daneben).toBeLessThan(0.04);
  });

  it('schlüpft durch Busch und Karton hin und her', () => {
    for (const nr of [13, 12]) {
      const d = DINGE[nr]!;
      const f = pruefe(d.art, { start: { x: d.x - 2.6, y: 0, z: d.z }, sekunden: 14, eingabe: (t) => ({ x: t % 2.4 < 1.2 ? 1 : -1 }) });
      // Kommt die Umkehr beim Server zu spät an, ist er schon im Satz; der ist nach 0,2 s vorbei, und dann stimmt es wieder.
      expect(f.groesster).toBeLessThan(2.8);
      expect(f.daneben).toBeLessThan(0.06);
    }
  });

  it('rennt unter der Erde doppelt so schnell und bleibt dabei auf der Bahn des Servers', () => {
    const lange = (t: (typeof TUNNEL)[number]): number => Math.hypot(t.b.x - t.a.x, t.b.z - t.a.z), { a, b } = [...TUNNEL].sort((x, y) => lange(y) - lange(x))[0]!, lang = Math.hypot(b.x - a.x, b.z - a.z), x = (b.x - a.x) / lang, z = (b.z - a.z) / lang;
    const schnell = MENSCH.tempo * TUNNELWERTE.schnell, hin = lang / schnell, f = pruefe('Tunnel', { start: { x: a.x, y: -TIEFE, z: a.z }, sekunden: 12, eingabe: (t) => (Math.floor(t / hin) % 2 ? { x: -x, z: -z } : { x, z }) });
    for (const { verlauf } of f.fahrten) {
      expect(verlauf.every((v) => tunnelBei(v.x, v.z).daneben < TUNNELWERTE.halb + 0.05 && v.y < -1)).toBe(true);
      const nach = verlauf.filter((v) => v.t > 0.6 && v.t < hin * 0.8), von = nach[0]!, bis = nach.at(-1)!;
      expect(Math.hypot(bis.x - von.x, bis.z - von.z) / (bis.t - von.t)).toBeGreaterThan(schnell * 0.9);
    }
    expect(f.daneben).toBeLessThan(0.05);
  });

  it('läuft ohne Knopf in ein Rohr, darin um die Ecke und zurück heraus: Die Figur ist sofort drin, wechselt die Ebene in einem Satz und bleibt auf der Bahn des Servers', () => {
    // Hinter ihm steht gleich das Glashaus: Mehr Anlauf als einen halben Meter gibt es dort nicht.
    const l = ROHRLOECHER[1]!, f = pruefe('Rohr', { start: { ...rohrDavor(l), z: rohrDavor(l).z - 0.5, y: 0 }, sekunden: 12, eingabe: (t) => (t < 2.4 ? { z: 1 } : t < 5 ? { x: 1 } : t < 8 ? { x: -1, z: 0 } : { x: -1 }) });
    for (const { verlauf, server } of f.fahrten) {
      const drin = verlauf.filter((v) => imRohr(v.y));
      expect(drin.length).toBeGreaterThan(300);
      expect(drin.filter((v) => !v.gang).every((v) => rohrBei(v.x, v.z).daneben < ROHRWERTE.halb + 0.05)).toBe(true);
      // Nie dazwischen: Die Ebene der Rohre liegt tief unter dem Haus, und dorthin gleitet niemand.
      expect(verlauf.filter((v) => v.y < -0.05 && Math.abs(v.y - ROHREBENE) > 0.05)).toEqual([]);
      expect(imRohr(server.y)).toBe(true);
      // Um die Ecke: Sie kam weit nach Osten und dann wieder zurück.
      expect(Math.max(...drin.map((v) => v.x))).toBeGreaterThan(l.x + 8);
    }
    expect(f.daneben).toBeLessThan(0.05);
  });

  it('flieht durch den Garten über Hecke und Steine', () => {
    const f = pruefe('Garten', { start: { x: 50, y: 0, z: -4 }, sekunden: 12, eingabe: (t) => ({ x: t < 6 ? -1 : 1, z: Math.sin(t) * 0.4, springen: t % 0.9 < 0.12 }) });
    expect(f.groesster).toBeLessThan(2.8);
    expect(f.daneben).toBeLessThan(0.04);
  });

  it('zieht sich an der Hecke im Takt hinauf: Jeder Druck kommt an, genau einmal, und die Figur ist schneller oben', () => {
    // Gedrückt wird nach dem, was das Gerät zeigt; ob es saß, entscheidet der Server. Beide müssen dieselben Züge zählen.
    const hecke = { x: -7.7, y: 0, z: 40.4 }, dauer = (alle: number): { f: ReturnType<typeof pruefe>; oben: number[] } => {
      let zuletzt = -1;
      const f = pruefe(`Klettern ${alle}`, { start: hecke, sekunden: 5, eingabe: (t, _ort, figur) => {
        if (t < zuletzt) zuletzt = -1;
        const zieht = alle > 0 && figur.klettert !== null && figur.klettert.seit >= alle && t - zuletzt > 0.1;
        if (zieht) zuletzt = t;
        return { x: -1, zieht };
      } });
      return { f, oben: f.fahrten.map(({ verlauf }) => verlauf.find((v) => v.y > 2 && v.amBoden)!.t) };
    };
    const ohne = dauer(0), mit = dauer(0.45);
    mit.oben.forEach((t, i) => expect(t).toBeLessThan(ohne.oben[i]! - 0.6));
    expect(mit.f.groesster).toBeLessThan(2.8);
    expect(mit.f.daneben).toBeLessThan(0.05);
  });

  it('zieht sich auf der Leiter im Takt hinauf: Gerät und Server zählen dieselben Züge', () => {
    const dauer = (alle: number): { f: ReturnType<typeof pruefe>; oben: number[] } => {
      let zuletzt = -1;
      const rein = hinein(LEITER.nr), f = pruefe(`Leiter ${alle}`, { start: { ...LEITER.a }, sekunden: 17, eingabe: (t, ort, figur) => {
        if (t < zuletzt) zuletzt = -1;
        const arm = figur.gang?.zug, zieht = alle > 0 && !!arm && arm.seit >= alle && t - zuletzt > 0.1;
        if (zieht) zuletzt = t;
        return { ...rein(t, ort, figur), zieht };
      } });
      return { f, oben: f.fahrten.map(({ verlauf }) => verlauf.find((v) => v.y > 4)!.t) };
    };
    const ohne = dauer(0), mit = dauer(0.45);
    mit.oben.forEach((t, i) => expect(t).toBeLessThan(ohne.oben[i]! - 4));
    expect(mit.f.groesster).toBeLessThan(1);
    expect(mit.f.daneben).toBeLessThan(0.05);
  });

  it('läuft ohne Knopf ins Steigrohr und kommt oben auf dem Brett heraus', () => {
    const f = pruefe('Steigrohr', { start: { x: STEIGROHR.unten.x - 1.5, y: 0, z: STEIGROHR.unten.z }, sekunden: 9, eingabe: (_t, ort) => ({ x: ort.y > 1 ? 0 : 1 }) });
    for (const { server, verlauf } of f.fahrten) { expect(server.y).toBeCloseTo(STEIGROHR.oben.y, 1); expect(verlauf.at(-1)!.y).toBeCloseTo(STEIGROHR.oben.y, 1); }
    expect(f.groesster).toBeLessThan(1);
  });

  it('steigt im Rohr am Abzweig hinauf zum Farbeimer, stößt sich oben an ihm und läuft um ihn herum', () => {
    const f = pruefe('Farbrohr', { start: { ...EIMERROHR.innen }, sekunden: 11, eingabe: (t, ort) => {
      if (ort.y < EIMERBRETT.y - 0.05) return { x: t < 1 ? -1 : 0 };
      // Erst geradewegs gegen den Eimer, dann an der Wand entlang dahinter.
      const ziel = t < 6 ? EIMER : ort.z > EIMER.z + 1 && ort.x > 70.2 ? { x: 70, z: ort.z } : { x: 70, z: EIMER.z }, weit = Math.hypot(ziel.x - ort.x, ziel.z - ort.z);
      return weit < 0.3 ? {} : { x: (ziel.x - ort.x) / weit, z: (ziel.z - ort.z) / weit };
    } });
    for (const { server, verlauf } of f.fahrten) { expect(server.y).toBeCloseTo(EIMERBRETT.y, 1); expect(verlauf.at(-1)!.y).toBeCloseTo(EIMERBRETT.y, 1); expect(Math.min(...verlauf.filter((v) => v.y > EIMERBRETT.y - 0.05).map((v) => Math.hypot(v.x - EIMER.x, v.z - EIMER.z)))).toBeGreaterThan(EIMER.rand); }
    // Einen Takt früher oder später oben: Das misst die Höhe zwischen den beiden Ebenen mit. Zu sehen ist davon nichts, denn dazwischen steht nie jemand.
    expect(f.fahrten.flatMap(({ verlauf }) => verlauf.filter((v) => v.y > ROHREBENE + EIMERROHR.sprossen + 0.05 && v.y < EIMERROHR.knick - 0.05))).toEqual([]);
    expect(f.daneben).toBeLessThan(0.05);
  });

  it('hangelt sich am Seil im Takt hinauf und fliegt im Papierflugzeug: Gerät und Server rechnen dieselbe Bahn', () => {
    const seil = pruefe('Seil', { start: { x: DECKENRING.x, y: 2, z: DECKENRING.z }, sekunden: 8, vorbereiten: (r) => { r.welt.flieger.seil = 0; }, dabei: (r, t) => {
      // Der Keim kommt sonst vom Server, wenn er hinaufspringt. Hier hängt er gleich am Anfang.
      if (t < 0.02) beginneLuftweg(r.welt.menschen[0]!, neuesSeil(5), { x: DECKENRING.x, y: 2, z: DECKENRING.z }, 0);
    }, eingabe: (_t, _ort, f) => { const s = f?.luftweg; return { zieht: s?.art === 'seil' && s.druck === null && taktdruck(s.im + DT, s.lang, SEIL) === 'sitzt' }; } });
    for (const { server } of seil.fahrten) expect(server.y).toBeGreaterThan(4);
    expect(seil.groesster).toBeLessThan(1);
    expect(seil.daneben).toBeLessThan(0.08);
    const flug = pruefe('Papierflugzeug', { start: { ...FLUGZEUGPLATZ }, sekunden: 3.6, dabei: (r, t) => { if (t < 0.02) beginneLuftweg(r.welt.menschen[0]!, neuerFlug(false), { ...FLUGZEUGPLATZ, y: FLUGZEUGPLATZ.y + 0.4 }, FLUGZEUGPLATZ.winkel); },
      eingabe: (t) => ({ x: t < 1 ? 0 : t < 2.2 ? 0.8 : -0.5, z: t < 1.6 ? 0.3 : -0.4 }) });
    expect(flug.groesster).toBeLessThan(1);
    expect(flug.daneben).toBeLessThan(0.35);
    expect(flug.mehrRuck).toBeLessThan(0.12);
  });

  it('vom Faustschlag umgeworfen: fliegt mit dem Server, bleibt liegen, solange er es sagt, und läuft dann weiter', () => {
    let getroffen = 0;
    const fahrt: Fahrt = {
      start: { x: 40, y: 0, z: 36.5 }, sekunden: 7, eingabe: (t) => (t < 2.6 ? {} : { z: t % 2 < 1 ? -1 : 1 }),
      vorbereiten: (r) => { while (r.welt.alien.pflicht) r.schritt(); getroffen = 0; },
      dabei: (r, t) => {
        const f = r.welt.menschen[0]!, { alien } = r.welt;
        // Die Faust kommt von links, knapp daneben.
        if (Math.abs(t - 2) < DT / 2) { Object.assign(alien.hand, { x: f.x - 2, z: f.z }); alien.handZiel = { x: f.x - 2, z: f.z }; r.handeln(0, { art: 'schlag' }); }
        if (f.liegt > 0) getroffen++;
      },
    };
    const { fahrten, daneben } = pruefe('Faustschlag', fahrt);
    expect(getroffen * DT).toBeGreaterThan(SCHLAG.liegen * 0.8);
    // Geflogen ist sie, und am Ende sind sich beide wieder einig.
    for (const x of fahrten) {
      expect(Math.max(...x.verlauf.map((b) => b.y))).toBeGreaterThan(0.3); expect(Math.max(...x.verlauf.map((b) => b.x))).toBeGreaterThan(41);
      expect(Math.hypot(x.v.stand!.x - x.server.x, x.v.stand!.y - x.server.y)).toBeLessThan(0.3);
    }
    expect(daneben).toBeLessThan(0.05);
  });
  it('kommt auch bei wirklich verschluckten Nachrichten wieder zusammen', () => {
    const f = fahre({ start: { x: 22, y: 0, z: 13 }, sekunden: 20, eingabe: (t) => (t < 17 ? flucht(t) : {}), verschluckt: true });
    console.info(`Verschluckt: größter Versatz ${cm(f.messung.groesster)}`);
    const b = f.verlauf.at(-1)!;
    expect(Math.hypot(b.x - f.server.x, b.y - f.server.y, b.z - f.server.z)).toBeLessThan(0.05);
  });
});

describe('Hand des Alien', () => {
  const RUHT: Handstand = { anlauf: null, schlag: null, traegt: null, haelt: null, waffe: null, flitzer: null, pannen: [] }, /** Mitten im Wohnzimmer über dem Schuhkarton: Die Hand schwebt darüber hinweg. */ HIER = { x: 27, z: 34 };
  /** Lässt so viele Sekunden vergehen, 60 Bilder je Sekunde; `server` steht, wo er steht. */
  const lass = (h: Handfuehrung, sekunden: number, server: Punkt, stand: Handstand = RUHT, senden: (a: Aktion) => void = () => undefined): Punkt => {
    let p = server;
    for (let i = 0; i < sekunden * 60; i++) p = h.bild(1 / 60, server, stand, senden);
    return p;
  };
  const weit = (a: Punkt, b: Punkt): number => Math.hypot(a.x - b.x, a.z - b.z);

  it('folgt dem Finger sofort, sendet nur Änderungen und höchstens einmal je Takt', () => {
    const h = new Handfuehrung(), gesendet: Aktion[] = [];
    h.bild(1 / 60, HIER, RUHT, () => undefined);
    h.fuehre({ x: 30, z: 34 });
    const p = lass(h, 0.3, HIER, RUHT, (a) => gesendet.push(a));
    expect(gesendet).toEqual([{ art: 'hand', x: 30, z: 34 }]);
    expect(p.x).toBeGreaterThan(28.7);
  });
  it('gibt nach, wenn der Server sie auf Dauer woanders sieht, und folgt ihm beim Zupacken', () => {
    const h = new Handfuehrung();
    h.fuehre({ x: 30, z: 34 });
    expect(weit(lass(h, 4, { x: 28, z: 34 }), { x: 28, z: 34 })).toBeLessThan(0.05);
    const dort = { x: 25, z: 32 };
    expect(weit(lass(h, 0.44, dort, { ...RUHT, anlauf: { ...dort, y: 0, seit: 0, dauer: 0.45, ding: null, mensch: 0 } }), dort)).toBeLessThan(0.05);
  });
  it('ein Tipp schießt hin, schneller als Ziehen, und lässt sich vom Finger nicht mehr umlenken, bis der Server geantwortet hat', () => {
    const zieht = new Handfuehrung(), tippt = new Handfuehrung(), ziel = { x: 31, z: 42 };
    for (const h of [zieht, tippt]) h.bild(1 / 60, HIER, RUHT, () => undefined);
    zieht.fuehre(ziel);
    expect(tippt.greife(ziel, false)).toEqual(ziel);
    tippt.fuehre({ x: 24, z: 30 });
    expect(weit(lass(tippt, 0.12, HIER), ziel)).toBeLessThan(weit(lass(zieht, 0.12, HIER), ziel) - 0.3);
  });
  it('beim Zuschlagen bleibt sie, wo sie ist, auch wenn der Finger weiterzieht', () => {
    const h = new Handfuehrung();
    h.bild(1 / 60, HIER, RUHT, () => undefined);
    h.halte(); h.fuehre({ x: 31, z: 42 });
    expect(weit(lass(h, 0.3, HIER), HIER)).toBeLessThan(0.05);
    // Kommt keine Antwort, gilt der Finger wieder.
    expect(weit(lass(h, 1, HIER), HIER)).toBeGreaterThan(1);
  });
  it('geht durch die Tür ins andere Zimmer, nicht durch die Mauer, und mit kalten Füßen langsamer', () => {
    const drueben = { x: 40, z: 42 }, durch = (stand: Handstand): number => {
      const h = new Handfuehrung();
      h.bild(1 / 60, HIER, stand, () => undefined);
      h.fuehre(drueben);
      for (let i = 1; i < 600; i++) {
        const p = h.bild(1 / 60, h.wohin!, stand, () => undefined);
        if (Math.abs(p.x - MAUER.x) < MAUER.dicke / 2) expect(TUEREN.some((t) => t.achse === 'x' && p.z > t.von && p.z < t.bis), `${p.x} ${p.z}`).toBe(true);
        if (weit(p, drueben) < 0.1) return i;
      }
      return Infinity;
    };
    const warm = durch(RUHT), kalt = durch({ ...RUHT, pannen: [{ spiel: 'socken', seit: 0 }] });
    expect(warm).toBeLessThan(200); expect(kalt).toBeGreaterThan(warm * 1.2);
    // Eine Waffe des Alien ist schwer. Das Gerät weiß es, sonst liefe die Hand voraus und müsste zurück.
    expect(durch({ ...RUHT, waffe: { art: 'netz', seit: 0 } })).toBeGreaterThan(warm * 1.1);
  });

  /** Der Stick zeigt so lange in eine Richtung; der Server ist überall einverstanden. */
  const schieb = (h: Handfuehrung, r: Punkt, sekunden: number, senden: (a: Aktion) => void = () => undefined, stand: Handstand = RUHT): Punkt => {
    let p = h.wohin ?? HIER;
    for (let i = 0; i < sekunden * 60; i++) { h.schiebe(r, 1 / 60); p = h.bild(1 / 60, p, stand, senden); }
    return p;
  };
  it('geworfen wird, wohin die Hand läuft, und steht sie, wohin sie zuletzt lief', () => {
    const h = new Handfuehrung();
    h.bild(1 / 60, HIER, RUHT, () => undefined);
    const da = schieb(h, { x: 1, z: 0 }, 0.4);
    expect(h.wurfrichtung.x).toBeGreaterThan(0.95);
    lass(h, 1, { x: da.x + 1.5, z: da.z });
    expect(h.wurfrichtung.x).toBeGreaterThan(0.95);
    schieb(h, { x: 0, z: 1 }, 0.6);
    expect(h.wurfrichtung.z).toBeGreaterThan(0.9);
  });
  const ab = (von: Punkt): Handfuehrung => { const h = new Handfuehrung(); h.bild(1 / 60, von, RUHT, () => undefined); return h; };
  it('der Stick schiebt sie, halb gezogen halb so schnell, und nach dem Loslassen gleitet sie auf kürzestem Weg aus', () => {
    // Erst kommt sie in Fahrt, dann zählt das Tempo.
    const tempo = (ausschlag: number): number => { const h = ab(HIER), r = { x: 0, z: ausschlag }, a = schieb(h, r, 0.3); let b = a; for (let i = 0; i < 18; i++) { h.schiebe(r, 1 / 60); b = h.bild(1 / 60, b, RUHT, () => undefined); } return (b.z - a.z) / 0.3; };
    expect(tempo(1)).toBeCloseTo(ALIEN.handTempo, 0);
    expect(tempo(0.5) / tempo(1)).toBeCloseTo(0.5, 1);
    const h = ab(HIER), da = schieb(h, { x: 0, z: 1 }, 0.4), gesendet: Aktion[] = [];
    let p = da, weitester = da.z;
    for (let i = 0; i < 60; i++) { h.schiebe({ x: 0, z: 0 }, 1 / 60); p = h.bild(1 / 60, p, RUHT, (a) => gesendet.push(a)); expect(p.z).toBeGreaterThanOrEqual(weitester - 0.02); weitester = Math.max(weitester, p.z); }
    // So weit rutscht sie beim härtesten Bremsen, dazu die zwei schon berechneten Takte.
    expect(weit(da, p)).toBeLessThan(vorlauf(ALIEN.handTempo) + 2 * ALIEN.handTempo * DT);
    // Der Server erfährt noch genau, wo sie stehen blieb, und dann ist Ruhe.
    expect(gesendet.length).toBeLessThanOrEqual(1);
  });
  it('mit dem Stick kommt sie an jedem Schrank vorbei, statt für immer davor zu hängen', () => {
    for (const s of HANDSPERREN.filter((f) => f.x - f.b / 2 > GRUND.x0 + 6 && f.x + f.b / 2 < GRUND.x1 - 6)) {
      const von = amHohenVorbei({ x: s.x - s.b / 2 - 1, z: s.z }), p = schieb(ab(von), { x: 1, z: 0 }, (s.b + 5) / ALIEN.handTempo + 0.6);
      expect(p.x, s.id).toBeGreaterThan(s.x);
    }
  });
  it('am Rand des Grundstücks bleibt sie und kommt sofort zurück, wenn man umlenkt', () => {
    const h = ab(HIER), p = schieb(h, { x: -1, z: 0 }, 6);
    expect(p.x).toBeGreaterThan(GRUND.x0); expect(p.x).toBeLessThan(GRUND.x0 + 1);
    expect(schieb(h, { x: 1, z: 0 }, 0.3).x).toBeGreaterThan(p.x + 1.8);
  });
  it('ein Tipp geht vor: Bis er beantwortet ist, lenkt der Stick sie nicht um', () => {
    const h = ab(HIER); h.greife({ x: 27, z: 38 }, false);
    expect(schieb(h, { x: -1, z: 0 }, 0.1).x).toBeCloseTo(27, 1);
  });
  it('fährt auf wenige Zentimeter denselben Weg wie die Hand im Kern, über Möbel und durch die Mauer', () => {
    const r = new Runde({ startwert: 7, sitze: [{ rolle: 'alien', name: 'A', bot: false }, { rolle: 'mensch', name: 'M', bot: false }] });
    while (r.welt.alien.pflicht) r.schritt();
    Object.assign(r.welt.alien, { naechstePanne: Infinity, hand: { x: 13, y: ALIEN.schweben, z: 38 }, handZiel: { x: 13, z: 38 } });
    for (let i = 0; i < 20; i++) r.schritt();
    const h = new Handfuehrung(), fest = festmacher(), hier: Punkt[] = [], dort: Punkt[] = [];
    for (let i = 0; i < 80; i++) {
      const a = r.welt.alien, { x, y, z } = a.hand;
      dort.push({ x, z });
      h.schiebe(i < 50 ? { x: 0.8, z: -0.6 } : { x: 0.8, z: 0.6 }, DT);
      hier.push(h.bild(DT, i === 0 ? { x, y, z } : hier.at(-1)!, RUHT, (e) => r.handeln(0, e), { fest: fest(r.welt), sucht: 0 }));
      r.schritt();
    }
    // Am Anfang jedes Takts sind beide an derselben Stelle.
    for (let i = 1; i < 80; i++) expect(weit(dort[i]!, hier[i]!), `Takt ${i}`).toBeLessThan(0.05);
  });
});
