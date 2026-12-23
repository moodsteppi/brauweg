/**
 * Einer der drei Menschen. Von außen sagt man nur, was er tut; wie er sich dabei bewegt, steht hier:
 *
 *   zustaende.ts → Zielhaltung · gang.ts → Füße · pose.ts → weicher Wechsel · koerper.ts → Knochen
 *
 * Ursprung zwischen den Füßen auf dem Boden, Blick nach +z, 1 Einheit = 1 Hausmeter.
 *
 *   const m = baueMensch({ farbe: 0, guete: 'hoch' });
 *   szene.add(m.gruppe);
 *   // je Bild: erst Ort und Drehung der Gruppe setzen, dann
 *   m.zustand('laufen', 2.4);
 *   m.aktualisieren(dt);
 */
import { Box3, Group, Vector3, type Object3D } from 'three';

import { Blase } from './mensch/blase';
import { FIGUREN, type FigurNummer } from './mensch/figuren';
import { Gang } from './mensch/gang';
import { Koerper, type Guete } from './mensch/koerper';
import { haende, lege, neuePose, RUHE, Uebergang } from './mensch/pose';
import { klemme, stufe, wuerfel, zieh } from './mensch/rechnen';
import { baueWerkstoffe } from './mensch/werkstoffe';
import { alsZeichen, gestikuliere, type MenschZeichenname, type Zeichenname } from './mensch/zeichen';
import { alsZustand, ZUSTAENDE, type MenschZustandsname, type Zustandsart, type Zustandsname } from './mensch/zustaende';

export type { MenschZeichenname, MenschZustandsname };

export interface Menschauftrag { farbe: FigurNummer; guete: Guete }

export interface Menschfigur {
  gruppe: Group;
  /** Was die Figur gerade tut. Darf jedes Bild gerufen werden; `tempo` in Hausmetern je Sekunde. */
  zustand: (name: MenschZustandsname, tempo?: number) => void;
  /** Gegenstand vor den Bauch nehmen, `null` = loslassen. Zu Großes wird verkleinert. */
  tragen: (objekt: Object3D | null) => void;
  /** Geste mit Sprechblase. Sie bleibt, solange der Name kommt, und noch kurz danach; `null` beendet sie. */
  zeichen: (name: MenschZeichenname | null) => void;
  aktualisieren: (dt: number) => void;
  entsorgen: () => void;
}

/** So lange steht ein Zeichen nach dem letzten Aufruf. */
const ZEICHENDAUER = 2.5;
/** Breiter trägt niemand etwas vor sich her, ohne dass es die Figur verdeckt. */
const TRAGBREITE = 0.52;
/** Mehr Weg in einem Bild ist ein Umsetzen und kein Schritt. */
const SPRUNG = 0.7;
/** So lange nach der letzten echten Bewegung gilt noch, was gemessen wurde. */
const MESSDAUER = 0.3;

export function baueMensch({ farbe, guete }: Menschauftrag): Menschfigur {
  const bau = FIGUREN[farbe], gruppe = new Group(), werkstoffe = baueWerkstoffe();
  gruppe.name = `mensch-${farbe}`;
  const koerper = new Koerper(gruppe, bau, werkstoffe, guete), gang = new Gang(bau), uebergang = new Uebergang(), blase = new Blase();
  gruppe.add(blase.netz);

  const soll = neuePose(), ablage = neuePose();
  let zustand: Zustandsname = 'stehen', art: Zustandsart = ZUSTAENDE.stehen, tempo = 0;
  let t = 0, zeit = 0;
  let geste: Zeichenname | null = null, gesteT = 0, gesteRest = 0, gesteKraft = 0, blasengroesse = 0, blasentempo = 0;
  let last: Object3D | null = null, lastMass = 1, lastKraft = 0;
  /** Eigene Größe der Last; wer sie zurückbekommt, bekommt sie so zurück, wie er sie gab. */
  const lastEigen = new Vector3(1, 1, 1);
  const lastTiefe = new Vector3(), lastMitte = new Vector3();

  const ort = new Vector3(), gier = { ist: 0 };
  let kennt = false, bewegt = Infinity;

  /** Weg seit dem letzten Bild aus Sicht der Figur. Die Szene bestimmt, wohin sie geht; die Füße folgen dem. */
  function schritt(dt: number): void {
    const p = gruppe.position, w = gruppe.rotation.y;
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
    art.haltung(soll, { t, zeit, gang, bau, nummer: farbe });
    if (lastKraft > 0.001) {
      // Die Hände fassen die Last an den Seiten, egal was die Beine tun.
      const seite = klemme((lastTiefe.x / 2 + bau.hand * 0.3 - bau.schulter) / bau.arm, -0.35, 0.75);
      haende(ablage, { x: seite, y: -0.46, z: 0.7, ell: 0.15, kopf: 0, raum: 0, finger: 0, daumen: 0, auf: 0 });
      for (const s of ['L', 'R'] as const) for (const k of ['x', 'y', 'z', 'ell', 'kopf', 'raum', 'finger', 'daumen', 'auf'] as const) {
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

  function legeAb(): void {
    if (!last) return;
    last.removeFromParent();
    last.scale.copy(lastEigen);
    last = null;
  }

  return {
    gruppe,
    zustand(name, neu = 0) {
      const z = alsZustand(name);
      tempo = neu;
      if (z === zustand) return;
      zustand = z;
      art = ZUSTAENDE[z];
      t = 0;
      uebergang.wechsle(art.haerte ?? 14);
    },
    tragen(objekt) {
      if (objekt === last) return;
      legeAb();
      if (!objekt) return;
      last = objekt;
      lastEigen.copy(last.scale);
      last.position.set(0, 0, 0);
      last.rotation.set(0, 0, 0);
      last.removeFromParent();
      const kasten = new Box3().setFromObject(last), g = kasten.getSize(lastTiefe);
      const mass = Math.max(g.x, g.y * 0.9, g.z);
      lastMass = mass > 0 && Number.isFinite(mass) ? Math.min(1, TRAGBREITE / mass) : 1;
      g.multiplyScalar(lastMass);
      // Manche Gegenstände haben ihren Ursprung unten, manche in der Mitte. Gehalten wird immer die Mitte.
      if (kasten.isEmpty()) lastMitte.set(0, 0, 0); else kasten.getCenter(lastMitte).multiplyScalar(lastMass);
      gruppe.add(last);
    },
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
      lastKraft = zieh(lastKraft, last ? 1 : 0, 12, dt);
      if (!last && lastKraft < 0.01) lastKraft = 0;
      zeichenWeiter(dt);
      haltung();
      const p = uebergang.rechne(soll, dt);
      lege(ablage, p);
      if (!art.blind) ablage.auge *= blinzeln();
      gruppe.updateWorldMatrix(true, false);
      koerper.anwenden(ablage, t, dt);
      blase.netz.position.copy(koerper.scheitel);
      if (last) {
        const { L, R } = koerper.haende;
        last.scale.copy(lastEigen).multiplyScalar(lastMass);
        last.position.set((L.x + R.x) / 2, Math.max(0.02 + lastTiefe.y / 2, (L.y + R.y) / 2 + lastTiefe.y * 0.15), Math.max((L.z + R.z) / 2, bau.profil[1]![1] * bau.tiefe + lastTiefe.z / 2 + 0.02)).sub(lastMitte);
      }
    },
    entsorgen() {
      legeAb();
      koerper.entsorgen();
      blase.entsorgen();
      werkstoffe.entsorgen();
      gruppe.removeFromParent();
      gruppe.clear();
    },
  };
}
