/**
 * Einer der drei Menschen. Von außen sagt man nur, was er tut; wie er sich dabei bewegt, steht hier:
 *
 *   zustaende.ts → Zielhaltung · gang.ts → Füße · pose.ts → weicher Wechsel · koerper.ts → Knochen
 *   jagdzustaende.ts, klettern.ts, landung.ts, last.ts → was die Fangjagd dazubringt
 *
 * Ursprung zwischen den Füßen auf dem Boden, Blick nach +z, 1 Einheit = 1 Hausmeter.
 *
 *   const m = baueMensch({ farbe: 0, guete: 'hoch' });
 *   szene.add(m.gruppe);
 *   // je Bild: erst Ort und Drehung der Gruppe setzen, dann
 *   m.zustand('laufen', 2.4);
 *   m.aktualisieren(dt);
 */
import { Group, Vector3, type Object3D } from 'three';

import { Blase } from './mensch/blase';
import { FIGUREN, type FigurNummer } from './mensch/figuren';
import { Gang } from './mensch/gang';
import { Koerper, type Guete } from './mensch/koerper';
import { Landung } from './mensch/landung';
import { fasse, Last, LASTARME, type Trageart } from './mensch/last';
import { lege, neuePose, RUHE, Uebergang } from './mensch/pose';
import { stufe, wuerfel, zieh } from './mensch/rechnen';
import { baueWerkstoffe } from './mensch/werkstoffe';
import { alsZeichen, gestikuliere, type MenschZeichenname, type Zeichenname } from './mensch/zeichen';
import { alsZustand, ZUSTAENDE, type MenschZustandsname, type Zustandsart, type Zustandsname } from './mensch/zustaende';

export type { MenschZeichenname, MenschZustandsname, Trageart };

export interface Menschauftrag { farbe: FigurNummer; guete: Guete }

export interface Menschfigur {
  gruppe: Group;
  /** Was die Figur gerade tut. Darf jedes Bild gerufen werden; `tempo` in Hausmetern je Sekunde. */
  zustand: (name: MenschZustandsname, tempo?: number) => void;
  /**
   * Gegenstand nehmen, `null` = loslassen. Zu Großes wird verkleinert. Wie er gehalten wird, sagt `art` oder
   * sonst der Zustand (`traegt_brett`, `traegt_ballon`); das gilt dann auch im Sprung und im Fall weiter.
   */
  tragen: (objekt: Object3D | null, art?: Trageart) => void;
  /** Blinken über jedem Zustand, etwa zwei Sekunden nach der Befreiung. */
  unangreifbar: (an: boolean) => void;
  /** Geste mit Sprechblase. Sie bleibt, solange der Name kommt, und noch kurz danach; `null` beendet sie. */
  zeichen: (name: MenschZeichenname | null) => void;
  aktualisieren: (dt: number) => void;
  entsorgen: () => void;
}

/** So lange steht ein Zeichen nach dem letzten Aufruf. */
const ZEICHENDAUER = 2.5;
/** Mehr Weg in einem Bild ist ein Umsetzen und kein Schritt. */
const SPRUNG = 0.7;
/** So lange nach der letzten echten Bewegung gilt noch, was gemessen wurde. */
const MESSDAUER = 0.3;
/** Falltempo für das Nachfedern, wenn die Szene die Figur gar nicht bewegt hat (Vorschau). */
const FALLTEMPO = 5;
/** Lichtwechsel je Sekunde beim Blinken. Unter drei, damit es niemandem schadet. */
const BLINKTAKT = 2.5;

export function baueMensch({ farbe, guete }: Menschauftrag): Menschfigur {
  const bau = FIGUREN[farbe], gruppe = new Group(), werkstoffe = baueWerkstoffe();
  gruppe.name = `mensch-${farbe}`;
  const koerper = new Koerper(gruppe, bau, werkstoffe, guete), gang = new Gang(bau), uebergang = new Uebergang(), blase = new Blase();
  gruppe.add(blase.netz);

  const soll = neuePose(), ablage = neuePose();
  let zustand: Zustandsname = 'stehen', art: Zustandsart = ZUSTAENDE.stehen, tempo = 0;
  let t = 0, zeit = 0;
  let geste: Zeichenname | null = null, gesteT = 0, gesteRest = 0, gesteKraft = 0, blasengroesse = 0, blasentempo = 0;
  const last = new Last(bau), landung = new Landung();
  let lastWunsch: Trageart | undefined, lastKraft = 0;
  let blinktAn = false, licht = 0, lichtIst = 0;

  const ort = new Vector3(), gier = { ist: 0 };
  let kennt = false, bewegt = Infinity;
  /** Wo der Zustand begann, und was seither in der Höhe geschah. */
  const beginn = new Vector3();
  let versatz = 0, still = 0, falltempo = 0;

  /** Merkt sich das Falltempo und wie hoch geklettert wurde; bewegt niemand die Figur, klettert sie auf der Stelle. */
  function hoehe(dy: number, dt: number): void {
    if (dt <= 0) return;
    if (Math.abs(dy) > 1e-5) still = 0; else still += dt;
    if (still >= MESSDAUER) versatz += tempo * dt;
    falltempo = Math.max(Math.abs(dy) < SPRUNG ? -dy / dt : 0, falltempo * Math.exp(-9 * dt));
  }

  /** Weg seit dem letzten Bild aus Sicht der Figur. Die Szene bestimmt, wohin sie geht; die Füße folgen dem. */
  function schritt(dt: number): void {
    const p = gruppe.position, w = gruppe.rotation.y;
    hoehe(kennt ? p.y - ort.y : 0, dt);
    let dx = p.x - ort.x, dz = p.z - ort.z, dreh = Math.atan2(Math.sin(w - gier.ist), Math.cos(w - gier.ist));
    if (!kennt || Math.hypot(dx, dz) > SPRUNG) dx = dz = dreh = 0;
    kennt = true;
    ort.copy(p);
    gier.ist = w;
    if (!art.gangart) { gang.ruhe(dt); bewegt = Infinity; return; }
    if (Math.hypot(dx, dz) > 1e-5) bewegt = 0; else bewegt += dt;
    if (bewegt < MESSDAUER) {
      const s = Math.sin(w), c = Math.cos(w);
      gang.schritt(art.gangart, dx * c - dz * s, dx * s + dz * c, dreh, dt);
    } else gang.schritt(art.gangart, 0, tempo * (art.vorzeichen ?? 1) * dt, dreh, dt);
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
      t, zeit, gang, bau, nummer: farbe, tempo, hoehe: p.y + versatz, last: last.objekt ? last.art : null,
      hoch: p.y - beginn.y, vor: (p.x - beginn.x) * Math.sin(w) + (p.z - beginn.z) * Math.cos(w),
    });
    if (lastKraft > 0.001) {
      // Die Hände fassen die Last an den Seiten, egal was die Beine tun.
      fasse(ablage, last.art, bau, last.groesse.x);
      for (const s of LASTARME[last.art]) for (const k of ['x', 'y', 'z', 'ell', 'kopf', 'raum', 'finger', 'daumen', 'auf'] as const) {
        const f = `hand${s}${k}` as const;
        soll[f] += (ablage[f] - soll[f]) * lastKraft;
      }
    }
    if (geste && gesteKraft > 0.001) {
      gestikuliere(soll, geste, gesteT, gesteKraft, (art.geste ?? 1) * (1 - lastKraft), ablage);
    }
  }

  function zeichenWeiter(dt: number): void {
    gesteT += dt;
    gesteRest -= dt;
    const da = geste !== null && gesteRest > 0;
    gesteKraft = zieh(gesteKraft, da ? 1 : 0, da ? 14 : 10, dt);
    // Die Blase federt beim Aufgehen etwas über, das zieht den Blick.
    if (da) {
      for (let rest = Math.min(dt, 0.1); rest > 1e-6; rest -= 1 / 120) {
        const h = Math.min(rest, 1 / 120);
        blasentempo += (1 - blasengroesse) * 420 * h;
        blasentempo *= Math.exp(-22 * h);
        blasengroesse += blasentempo * h;
      }
    } else { blasentempo = 0; blasengroesse = zieh(blasengroesse, 0, 18, dt); }
    if (!da && gesteKraft < 0.01 && blasengroesse < 0.01) geste = null;
    blase.groesse(Math.max(0, blasengroesse));
  }

  function blinke(dt: number): void {
    licht = blinktAn || art.blinkt ? licht + dt : 0;
    const kraft = licht > 0 ? 0.5 - 0.5 * Math.cos(licht * BLINKTAKT * Math.PI * 2) : 0;
    if (kraft !== lichtIst) werkstoffe.leuchte((lichtIst = kraft));
  }

  return {
    gruppe,
    zustand(name, neu = 0) {
      const z = alsZustand(name);
      tempo = neu;
      if (z === zustand) return;
      const vorher = art;
      zustand = z;
      art = ZUSTAENDE[z];
      t = 0;
      beginn.copy(gruppe.position);
      // Sonst brächte sie vom Laufen einen Versatz mit und griffe an der Leiter neben jede Sprosse.
      versatz = still = 0;
      const landet = vorher.luft && !art.luft && !art.haengt;
      if (landet) landung.lande(falltempo > 0.5 ? falltempo : FALLTEMPO, art.gangart !== undefined && neu > 0.5);
      // Aus der Luft muss der Fuß beim Aufkommen schon unten sein.
      uebergang.wechsle(landet ? Math.max(24, art.haerte ?? 0) : art.haerte ?? 14);
    },
    tragen(objekt, wunsch) {
      lastWunsch = wunsch;
      if (objekt === last.objekt) return;
      last.gibAb();
      if (objekt) last.nimm(objekt, wunsch ?? art.traegt ?? 'bauch', gruppe);
    },
    unangreifbar(an) { blinktAn = an; },
    zeichen(name) {
      if (name === null) { gesteRest = 0; return; }
      const z = alsZeichen(name);
      if (z !== geste || gesteRest <= 0) {
        if (z !== geste) { gesteT = 0; uebergang.wechsle(16); blasengroesse *= 0.4; }
        geste = z;
        blase.zeige(z);
      }
      gesteRest = ZEICHENDAUER;
    },
    aktualisieren(dt) {
      t += dt;
      zeit += dt;
      schritt(dt);
      // Die Szene darf den Gegenstand auch vor dem Zustand melden; dann wird hier umgegriffen.
      const griff = lastWunsch ?? art.traegt ?? last.art, was = last.objekt;
      if (was && griff !== last.art) { last.gibAb(); last.nimm(was, griff, gruppe); }
      lastKraft = zieh(lastKraft, was ? 1 : 0, 12, dt);
      if (!was && lastKraft < 0.01) lastKraft = 0;
      blinke(dt);
      zeichenWeiter(dt);
      haltung();
      const p = uebergang.rechne(soll, dt);
      lege(ablage, p);
      landung.schritt(ablage, dt);
      if (!art.blind) ablage.auge *= blinzeln();
      gruppe.updateWorldMatrix(true, false);
      koerper.anwenden(ablage, t, dt);
      blase.netz.position.copy(koerper.scheitel);
      last.setze(koerper, gang.tempo * gang.richtungZ, Math.cos(gang.phase * Math.PI * 4) * gang.anteil, dt);
    },
    entsorgen() {
      last.gibAb();
      koerper.entsorgen();
      blase.entsorgen();
      werkstoffe.entsorgen();
      gruppe.removeFromParent();
      gruppe.clear();
    },
  };
}
