/**
 * Einer der Menschen; welche Figuren zur Wahl stehen, sagt `FIGUREN`. Von außen sagt man nur, was er tut; wie er sich dabei bewegt, steht hier:
 *
 *   zustaende.ts → Zielhaltung · gang.ts → Füße · pose.ts → weicher Wechsel · koerper.ts → Knochen
 *   jagdzustaende.ts, landung.ts, aufprall.ts, benommen.ts → was die Fangjagd dazubringt
 *
 * Ursprung zwischen den Füßen auf dem Boden, Blick nach +z, 1 Einheit = 1 Hausmeter.
 *
 *   const m = baueMensch({ farbe: 0, guete: 'hoch' });
 *   szene.add(m.gruppe);
 *   // je Bild: erst Ort und Drehung der Gruppe setzen, dann
 *   m.zustand('laufen', 2.4);
 *   m.aktualisieren(dt);
 */
import { Group, Vector3, type Matrix4 } from 'three';

import { Aufrappeln, Quetschung, Taumel } from './mensch/aufprall';
import { FIGUREN, type FigurNummer } from './mensch/figuren';
import { Gang } from './mensch/gang';
import { Koerper, type Guete } from './mensch/koerper';
import { Landung } from './mensch/landung';
import { lege, neuePose, RUHE, Uebergang } from './mensch/pose';
import { klemme, stufe, wuerfel } from './mensch/rechnen';
import { Tritte, type Trittmelder } from './mensch/tritte';
import { baueWerkstoffe } from './mensch/werkstoffe';
import { alsZustand, ZUSTAENDE, type MenschZustandsname, type Zustandsart, type Zustandsname } from './mensch/zustaende';

export type { MenschZustandsname };

export interface Menschauftrag { farbe: FigurNummer; guete: Guete }

export interface Menschfigur {
  gruppe: Group;
  /** Was die Figur gerade tut. Darf jedes Bild gerufen werden; `tempo` in Hausmetern je Sekunde, beim Tanzen die Sekunden seit dessen Beginn. */
  zustand: (name: MenschZustandsname, tempo?: number) => void;
  /** Blinken über jedem Zustand: Wer eben aus dem Schuhkarton kam, durch den greift das Alien eine Weile hindurch. */
  unangreifbar: (an: boolean) => void;
  /** Dicker heller Umriss, auch durch die Hand des Alien zu sehen: Diese Figur ist gemeint. */
  umrande: (an: boolean) => void;
  /** Meldet aus `aktualisieren` jeden Fuß, der aufsetzt, und jede Hand, die zugreift. */
  horche: (f: Trittmelder) => void;
  /** Sie schlägt gerade auf, `wucht` 0 bis 1: am Boden, oder mit `wand` im Flug gegen etwas. */
  pralle: (wucht: number, wand: boolean) => void;
  /** So viel größer kreisen die Sterne, wenn ihr schlecht ist: Von hoch oben wären sie sonst Staubkörner. */
  sterngroesse: (mal: number) => void;
  /** Wo ihr Kopf gerade ist, im Raum von `gruppe`, und seine halbe Breite und Höhe: für das, was ihm jemand aufsetzt. */
  kopf: { ort: Matrix4; breit: number; hoch: number };
  aktualisieren: (dt: number) => void;
  entsorgen: () => void;
}

/** Mehr Weg in einem Bild ist ein Umsetzen und kein Schritt. */
const SPRUNG = 0.7;
/** So lange nach der letzten echten Bewegung gilt noch, was gemessen wurde. */
const MESSDAUER = 0.3;
/** So schnell (1/s) folgt das gemessene Steigen und Drehen. Härter, und jede Unruhe der Leitung schüttelte den Schwimmer. */
const TRAEGE = 7;
/** Falltempo für das Nachfedern, wenn die Szene die Figur gar nicht bewegt hat (Vorschau). */
const FALLTEMPO = 5;
/** Lichtwechsel je Sekunde beim Blinken. Unter drei, damit es niemandem schadet. */
const BLINKTAKT = 2.5;

/** Benommen am Boden, auf dem Rücken oder, wenn er von einer Wand herunterkam, auf dem Bauch: Daraus stemmt er sich hoch und taumelt danach. */
const LIEGT: ReadonlySet<Zustandsname> = new Set<Zustandsname>(['liegt', 'liegt_bauch']);

export function baueMensch({ farbe, guete }: Menschauftrag): Menschfigur {
  const bau = FIGUREN[farbe], gruppe = new Group(), werkstoffe = baueWerkstoffe();
  gruppe.name = `mensch-${farbe}`;
  const koerper = new Koerper(gruppe, bau, werkstoffe, guete), gang = new Gang(bau), uebergang = new Uebergang(), landung = new Landung(), tritte = new Tritte(), quetschung = new Quetschung(), taumel = new Taumel(), aufrappeln = new Aufrappeln();
  let melde: Trittmelder = () => undefined;

  const soll = neuePose(), ablage = neuePose();
  let zustand: Zustandsname = 'stehen', art: Zustandsart = ZUSTAENDE.stehen, tempo = 0, anfang = 0, wucht = 0;
  /** `seit`: Beim Tanzen sagt die Szene, wie lange schon, denn das Lied fragt dieselbe Uhr. Sonst zählt jede Figur selbst. */
  let t = 0, zeit = 0, seit: number | null = null;
  let blinktAn = false, licht = 0, lichtIst = 0, stromIst = 0;

  const ort = new Vector3(), gier = { ist: 0 };
  let kennt = false, bewegt = Infinity;
  /** Wo der Zustand begann, und was seither in der Höhe geschah. */
  const beginn = new Vector3();
  let falltempo = 0;
  /** Gemessenes Steigen und Drehen, geglättet: Unter Wasser richtet sich danach der ganze Leib. */
  let steigt = 0, dreht = 0;

  /** Merkt sich, wie schnell sie zuletzt fiel, für das Nachfedern. */
  function hoehe(dy: number, dt: number): void {
    if (dt > 0) falltempo = Math.max(Math.abs(dy) < SPRUNG ? -dy / dt : 0, falltempo * Math.exp(-9 * dt));
  }

  /** Weg seit dem letzten Bild aus Sicht der Figur. Die Szene bestimmt, wohin sie geht; die Füße folgen dem. */
  function schritt(dt: number): void {
    const p = gruppe.position, w = gruppe.rotation.y;
    const dy = kennt && Math.abs(p.y - ort.y) < SPRUNG ? p.y - ort.y : 0;
    hoehe(kennt ? p.y - ort.y : 0, dt);
    let dx = p.x - ort.x, dz = p.z - ort.z, dreh = Math.atan2(Math.sin(w - gier.ist), Math.cos(w - gier.ist));
    if (!kennt || Math.hypot(dx, dz) > SPRUNG) dx = dz = dreh = 0;
    kennt = true;
    ort.copy(p);
    gier.ist = w;
    if (dt > 0) { const u = 1 - Math.exp(-TRAEGE * dt); steigt += (klemme(art.haengt ? dy / dt : 0, -8, 8) - steigt) * u; dreht += (klemme(dreh / dt, -6, 6) - dreht) * u; }
    if (!art.gangart) { gang.ruhe(dt); bewegt = Infinity; return; }
    if (Math.hypot(dx, dz) > 1e-5) bewegt = 0; else bewegt += dt;
    if (bewegt < MESSDAUER) {
      const s = Math.sin(w), c = Math.cos(w);
      gang.schritt(art.gangart, dx * c - dz * s, dx * s + dz * c, dreh, dt);
    } else gang.schritt(art.gangart, 0, tempo * dt, dreh, dt);
  }

  /** Alle paar Sekunden ein Lidschlag, manchmal ein doppelter. */
  function blinzeln(): number {
    const takt = zeit / (3.1 / bau.takt) + farbe * 0.4, n = Math.floor(takt), s = (takt - n) * (3.1 / bau.takt);
    const start = wuerfel(n + farbe * 31) * 1.6, doppelt = wuerfel(n * 3 + farbe) > 0.7 ? 0.26 : -1;
    const schlag = (x: number): number => stufe(0, 0.05, x) * (1 - stufe(0.08, 0.15, x));
    return 1 - Math.max(schlag(s - start), doppelt > 0 ? schlag(s - start - doppelt) : 0);
  }

  function haltung(): void {
    Object.assign(soll, RUHE);
    const p = gruppe.position, w = gruppe.rotation.y;
    art.haltung(soll, {
      t, zeit, gang, bau, nummer: farbe, tempo, anfang, wucht, muehe: LIEGT.has(zustand) ? aufrappeln.muehe : 0, steigt, dreht,
      hoch: p.y - beginn.y, vor: (p.x - beginn.x) * Math.sin(w) + (p.z - beginn.z) * Math.cos(w),
    });
  }

  function blinke(dt: number): void {
    licht = blinktAn || art.blinkt ? licht + dt : 0;
    const kraft = licht > 0 ? 0.5 - 0.5 * Math.cos(licht * BLINKTAKT * Math.PI * 2) : 0;
    if (kraft !== lichtIst) werkstoffe.leuchte((lichtIst = kraft));
  }

  return {
    gruppe,
    kopf: { ort: koerper.kopfmatrix, breit: bau.kopf[0], hoch: bau.kopf[1] },
    zustand(name, neu = 0) {
      const jubelt = alsZustand(name), z = jubelt === 'jubeln' && bau.schmuck === 'churro' ? 'tanzen' : jubelt;
      tempo = neu;
      seit = name === 'tanzen' && neu > 0 ? neu : null;
      if (z === zustand) return;
      const vorher = art, lag = LIEGT.has(zustand);
      anfang = neu;
      aufrappeln.beginne(neu);
      zustand = z;
      art = ZUSTAENDE[z];
      t = 0;
      beginn.copy(gruppe.position);
      if (lag && !art.haengt) taumel.beginne(); else if (art.haengt || art.luft) taumel.vergiss();
      if (z === 'gehoben' || z === 'zappeln') quetschung.vergiss();
      const landet = vorher.luft && !art.luft && !art.haengt;
      if (landet) landung.lande(falltempo > 0.5 ? falltempo : FALLTEMPO, art.gangart !== undefined && neu > 0.5);
      // Aus der Luft muss der Fuß beim Aufkommen schon unten sein.
      uebergang.wechsle(landet ? Math.max(24, art.haerte ?? 0) : art.haerte ?? 14);
    },
    unangreifbar(an) { blinktAn = an; },
    horche(f) { melde = f; },
    umrande(an) { werkstoffe.umrande(an); koerper.vorn(an); },
    pralle(neu, wand) { wucht = neu; quetschung.pralle(neu, wand); },
    sterngroesse(mal) { koerper.benommen.sterngroesse = mal; },
    aktualisieren(dt) {
      t = seit ?? t + dt;
      zeit += dt;
      schritt(dt);
      tritte.schritt(zustand, t, gruppe.position.y - beginn.y, gang, melde);
      blinke(dt);
      if (LIEGT.has(zustand)) aufrappeln.schritt(tempo, dt);
      haltung();
      const p = uebergang.rechne(soll, dt);
      lege(ablage, p);
      landung.schritt(ablage, dt);
      taumel.schritt(ablage, dt);
      quetschung.schritt(gruppe.scale, dt);
      // Beim Tanzen starrt er: Ein Blinzeln nähme der Sache den Witz.
      if (zustand !== 'tanzen') ablage.auge *= blinzeln();
      // Mal heller, mal dunkler: Das ist Strom und kein Licht.
      const strom = ablage.strom < 0.02 ? 0 : ablage.strom * (0.72 + 0.28 * Math.sin(t * 64));
      if (strom !== stromIst) { werkstoffe.strome((stromIst = strom)); lichtIst = -1; }
      gruppe.updateWorldMatrix(true, false);
      koerper.anwenden(ablage, t, dt);
    },
    entsorgen() {
      koerper.entsorgen();
      werkstoffe.entsorgen();
      gruppe.removeFromParent();
      gruppe.clear();
    },
  };
}
