/**
 * Das Alien: riesig, sanft und ein bisschen unheimlich, weil es so groß ist und
 * es so gut meint. Es sitzt hinter der Tischkante im Strickpullover und beugt
 * sich mit dem Kopf über das Puppenhaus.
 *
 * Alle Punkte kommen in Weltmaßen (1 Einheit = 1 Hausmeter, y nach oben). Die
 * Gruppe gehört in den Ursprung der Szene; steht oder dreht der Aufrufer sie
 * anders, wird umgerechnet.
 *
 * Kosten: zwei Zeichenaufrufe (Farbe, Umriss), dazu einer für Schlafblasen
 * oder Herzen und einer für den Lichtkegel, solange es sie gibt. Wer Schatten
 * einschaltet, zahlt je Schattenlicht einen weiteren.
 */
import { Color, Group, Skeleton, SkinnedMesh, Matrix4, Quaternion, Vector3, type Object3D } from 'three';

import { Arm, baueRumpf, setzeRumpf, type Handform, type Handziel } from './alien/arm';
import { Blasen } from './alien/blasen';
import { FARBE, farbe } from './alien/farben';
import { Kopf } from './alien/kopf';
import { Lampe } from './alien/lampe';
import { bezier, klemme, Netzbauer, Schlauch, zieh } from './alien/netz';
import { BILDER, stimmungAus, type Haltung, type Nebenhand, type Stimmung } from './alien/stimmungen';
import { baueFarbstoff, baueUmrissstoff, stufenVerlauf } from './alien/werkstoffe';

export { baueGesten, type Gesten, type KippAngaben } from './alien/gesten';
export { sichtkreis, type Sichtkreis } from './alien/sichtkreis';
export { STIMMUNGEN, type Stimmung } from './alien/stimmungen';
export type { Handform } from './alien/arm';

export type Guete = 'hoch' | 'niedrig';

export interface Punkt {
  x: number;
  y: number;
  z: number;
}

export interface Bauart {
  guete: Guete;
  /** Eigene Lichtquelle in der Taschenlampe. Im Spiel aus: Dort leuchtet die Szene selbst. */
  lampenlicht?: boolean;
}

export interface HandAngaben {
  form?: Handform;
  /** Neigung des Gehaltenen um die z-Achse, Bogenmaß. */
  neigung?: number;
}

export interface Alien {
  gruppe: Group;
  /** Wohin es schaut. Augen folgen nach etwa 0,1 s, der Kopf etwas später. */
  blick(ziel: Punkt): void;
  /**
   * Greifpunkt zwischen den Fingerkuppen; griff 0 = offen, 1 = zu.
   * `null` legt die Hand zurück auf den Tisch.
   */
  hand(ziel: Punkt | null, griff: number, angaben?: HandAngaben): void;
  /**
   * Objekt zwischen die Finger nehmen; `null` lässt es an Ort und Stelle und
   * hängt es wieder an sein früheres Elternteil. Ein Objekt, das noch
   * nirgends hing (Geschenk aus dem Regal), liegt sofort in der Hand.
   */
  halten(objekt: Object3D | null): void;
  stimmung(name: Stimmung | (string & {})): void;
  lampe(an: boolean): void;
  /** 0 = Nacht, 1 = Tag. Nachts leuchten Umriss und Augen schwach, das übrige Gesicht bleibt dunkel. */
  tageslicht(anteil: number): void;
  aktualisieren(dt: number): void;
  entsorgen(): void;
}

/** Ruhelage der Kopfmitte: über der Wand, hinter z = 9. */
const KOPFORT = new Vector3(0, 8.6, 11.95);
const HALS_GELENKE = 6;
/** Umrisslinie und Eigenlicht der Augen bei Nacht. Heller sähe es aus wie eine Lampe. */
const NACHTLINIE = farbe('#9fb4d6');
const NACHTLICHT = 2.1;
/**
 * So weit neben der Sichtlinie verdeckt die Hand kein Auge mehr: ihre halbe Breite und dazu die halbe Kopfbreite,
 * die in der Tiefe der Hand entsprechend kleiner erscheint.
 */
const HAND_HALB = 1.4, KOPF_HALB = 3;
const AUSWEICHEN_MAX = 7;
/** Von wo der angeschaute Mensch zusieht: seine Kamera steht hinter ihm und etwas über Kopfhöhe (kamera.ts). */
const ZUSCHAUER = { hinten: 3.1, hoehe: 1.75 } as const;

export function baueAlien({ guete, lampenlicht = false }: Bauart): Alien {
  const fein = guete === 'hoch';
  const gruppe = new Group();
  gruppe.name = 'alien';

  const netz = new Netzbauer();
  const rumpf = baueRumpf(netz, gruppe, fein);
  const hals = new Schlauch(netz, gruppe, {
    gelenke: HALS_GELENKE,
    ringe: fein ? 18 : 12,
    spalten: fein ? 20 : 14,
    laenge: 9,
    // Rollkragen unten, darüber der weiche Hals.
    radius: (t) => (t < 0.2 ? 1.75 : 1.2 + 0.25 * t),
    farbe: (t) => farbe(t < 0.2 ? FARBE.creme : FARBE.pflaume),
  });
  const kopf = new Kopf(netz, gruppe, fein);
  // Die Hand bei größerem x greift, die andere zeigt nur Stimmung und Lampe.
  const greifarm = new Arm(netz, gruppe, 1, fein);
  const nebenarm = new Arm(netz, gruppe, -1, fein);
  const lampe = new Lampe(netz, gruppe, fein, lampenlicht);
  const blasen = new Blasen(gruppe, fein);

  const geometrie = netz.fertig();
  const verlauf = stufenVerlauf();
  const uniformen = { uStimmung: { value: new Color(FARBE.senf) }, uEigenlicht: { value: 1 } };
  const farbstoff = baueFarbstoff(verlauf, uniformen);
  const umrissstoff = baueUmrissstoff();
  const skelett = new Skeleton(netz.knochen, netz.bindelagen);
  const koerper = new SkinnedMesh(geometrie, farbstoff);
  koerper.name = 'alien-koerper';
  koerper.castShadow = true;
  // Es wirft Schatten, fängt aber keine: Lidschatten und Fühlerstriche quer übers
  // Gesicht machten den Blick unruhig, und der Blick muss sofort lesbar sein.
  koerper.receiveShadow = false;
  const umriss = new SkinnedMesh(geometrie, umrissstoff);
  umriss.name = 'alien-umriss';
  for (const m of [koerper, umriss]) {
    m.bind(skelett, new Matrix4());
    // Die Hülle ändert sich mit jeder Armbewegung; ständig neu zu rechnen wäre
    // teurer, als es immer zu zeichnen. Für Strahlen (Fingertipp ins Haus) ist
    // es Luft: Die eigene Hand darf den Tipp nicht abfangen.
    m.frustumCulled = false;
    m.raycast = () => {};
    gruppe.add(m);
  }

  const haltung: Haltung = { ...BILDER.ruhig.haltung };
  let bild = BILDER.ruhig;
  let name: Stimmung = 'ruhig';
  let seitStimmung = 0;
  let zeit = 0;
  let atemPhase = 0;
  let mitteX = 9;
  let ausweichen = 0;

  const blickziel = new Vector3(9, 0.8, 2.5);
  const handort = new Vector3();
  let handAn = false;
  let handGriff = 0;
  let handForm: Handform = 'greifen';

  const v = new Vector3();
  const w = new Vector3();
  const halsAnfang = new Vector3();
  const halsZwei = new Vector3();
  const halsDrei = new Vector3();
  const halsEnde = new Vector3();
  const schulter = new Vector3();
  const nase = new Vector3();
  const scheitel = new Vector3();
  const hilfe = { v: new Vector3(), q: new Quaternion(), m: new Vector3() };
  const rechts: Handziel = { ort: new Vector3(), richtung: new Vector3(), griff: 0, form: 'flach' };
  const links: Handziel = { ort: new Vector3(), richtung: new Vector3(), griff: 0, form: 'flach' };

  const nachInnen = (aus: Vector3, p: Punkt) => {
    aus.set(p.x, p.y, p.z);
    return gruppe.worldToLocal(aus);
  };
  const gueltig = (p: Punkt) => Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z);

  /** Die Finger legen sich nur auf die Rückwand, wenn dort auch ein Haus steht. */
  const blickInsHaus = () => mitteX > 1 && mitteX < 17 && blickziel.z < 7;

  /**
   * So weit rückt der Kopf zur Seite, damit ihm der eigene Greifarm nicht im
   * Weg ist: Schwebt die Hand zwischen Gesicht und Blickziel, sähe der
   * angeschaute Mensch sonst nur Finger, und auf dem Weg zur Schulter liefe der
   * Arm mitten durch den Kopf. Er weicht immer vom Arm weg, also nach -x.
   */
  function platzFuerArm(kopfmitte: Vector3): number {
    if (!handAn || haltung.liegen > 0.5) return 0;
    let schieben = 0;

    const hand = greifarm.greifpunkt;
    const { x: augeX, z: blickZ } = kopf.blickpunkt, augeY = ZUSCHAUER.hoehe, augeZ = blickZ - ZUSCHAUER.hinten;
    // Anteil des Wegs vom Zuschauer zum Kopf, auf dem die Hand schwebt.
    const t = (hand.z - augeZ) / Math.max(1, kopfmitte.z - augeZ);
    if (t > 0.05 && t < 1) {
      // Über dem Greifpunkt sitzen Finger und Teller, etwa drei Einheiten hoch.
      const frei = HAND_HALB + KOPF_HALB * t;
      const hoehe = augeY + (kopfmitte.y - augeY) * t - (hand.y + 1.5);
      const quer = hand.x - (augeX + (kopfmitte.x - augeX) * t);
      const verdeckt =
        klemme((t - 0.05) / 0.1, 0, 1) *
        klemme((4.5 - Math.abs(hoehe)) / 1.5, 0, 1) *
        klemme((quer + frei) / 1.2, 0, 1);
      // Kommt die Hand von der anderen Seite, braucht er den weiteren Weg.
      schieben = verdeckt * klemme((frei - quer) / t, 0, AUSWEICHEN_MAX);
    }

    // Der Arm im Raum des Kopfs: Wie breit ist der Kopf dort, samt Armdicke?
    const p = greifarm.verlauf;
    for (let i = 0; i < (p.length - 1) * 2; i++) {
      const j = i >> 1;
      v.lerpVectors(p[j]!, p[j + 1]!, (i % 2) / 2);
      const platz = 1 - ((v.y - kopfmitte.y) / 3.3) ** 2 - ((v.z - kopfmitte.z) / 3.7) ** 2;
      if (platz <= 0) continue;
      const halb = 4.6 * Math.sqrt(platz);
      const quer = v.x - kopfmitte.x;
      if (Math.abs(quer) < halb) schieben = Math.max(schieben, halb - quer);
    }
    return -Math.min(AUSWEICHEN_MAX, schieben);
  }

  function stelleGreifhand(): void {
    if (handAn && (haltung.liegen < 0.5 || greifarm.haelt)) {
      rechts.ort.copy(handort);
      rechts.griff = handGriff;
      rechts.form = handForm;
      // Finger zeigen nach unten und nur wenig nach vorn: So kommt der Arm
      // auch dicht an der Vorderwand von oben ins Zimmer.
      v.subVectors(handort, schulter).setY(0).normalize();
      const vor = handForm === 'tippen' ? 0.5 : handForm === 'flach' ? 0.7 : 0.2;
      rechts.richtung.copy(v).multiplyScalar(vor).setY(-1).normalize();
      return;
    }
    rechts.form = 'flach';
    rechts.griff = 0;
    if (haltung.liegen > 0.5) {
      rechts.ort.set(kopf.ort.x + 3.7, 0.4, 8.6);
      rechts.richtung.set(-0.65, -0.32, -0.7).normalize();
    } else if (bild.nebenhand === 'wand' && blickInsHaus()) {
      rechts.ort.set(mitteX + 2.5, 3.28, 4.95);
      rechts.richtung.set(-0.08, -0.5, -0.86).normalize();
    } else {
      rechts.ort.set(mitteX + 6.8, 0.4, 10.2);
      rechts.richtung.set(-0.15, -0.36, -0.92).normalize();
    }
  }

  function stelleNebenhand(): void {
    let was: Nebenhand = bild.nebenhand;
    if (lampe.an) was = 'lampe';
    // Winken nur kurz: Dauerndes Winken nimmt der Geste jede Bedeutung.
    if (was === 'winken' && seitStimmung > 2.6) was = 'tisch';
    if (was === 'wand' && !blickInsHaus()) was = 'tisch';
    links.form = 'flach';
    links.griff = 0;
    const { ort, richtung } = links;
    switch (was) {
      case 'winken': {
        const s = Math.sin(zeit * 8);
        ort.set(mitteX - 6.3 + s * 0.8, 12, 12.3);
        richtung.set(s * 0.35, 1, -0.1).normalize();
        break;
      }
      case 'wange':
        kopf.punkt(ort, 2.75, -1.35, 1.5);
        richtung.set(0.45, 0.88, 0.05).normalize();
        break;
      case 'mund':
        kopf.punkt(ort, 1.5, -2.0, 2.9);
        richtung.set(0.5, 0.85, 0.1).normalize();
        break;
      case 'wand':
        ort.set(mitteX - 2.5, 3.28, 4.95);
        richtung.set(0.08, -0.5, -0.86).normalize();
        break;
      case 'schlaf':
        ort.set(kopf.ort.x - 3.7, 0.4, 8.6);
        richtung.set(0.65, -0.32, -0.7).normalize();
        break;
      case 'lampe':
        // Hoch und dicht am Blickziel: Von weiter weg fingen die Zwischenwände
        // das Licht ab, und es landete im Nebenzimmer.
        ort.set((mitteX + kopf.blickpunkt.x) / 2 - 4.4 + ausweichen, 9.2, 7.2);
        richtung.set(0.5, 0.2, -0.85).normalize();
        links.form = 'greifen';
        links.griff = 0.56;
        break;
      default:
        ort.set(mitteX - 6.8, 0.4, 10.2);
        richtung.set(0.15, -0.36, -0.92).normalize();
    }
  }

  function aktualisieren(dtRoh: number): void {
    // Ein Reiter im Hintergrund liefert beim Zurückkommen Sekunden auf einmal.
    const dt = Number.isFinite(dtRoh) ? klemme(dtRoh, 0, 0.1) : 0;
    zeit += dt;
    seitStimmung += dt;

    const tempo = name === 'erschrocken' ? 14 : name === 'schlafend' ? 2.2 : 5;
    for (const k of Object.keys(haltung) as (keyof Haltung)[]) {
      haltung[k] = zieh(haltung[k], bild.haltung[k], tempo, dt);
    }
    uniformen.uStimmung.value.lerp(farbe(bild.farbe), 1 - Math.exp(-6 * dt));

    // Einatmen etwas schneller als ausatmen.
    atemPhase += dt * haltung.atemTakt;
    const atem = Math.sin(atemPhase + 0.35 * Math.sin(atemPhase));
    const hub = atem * haltung.atemTiefe;

    // Der ganze Körper rutscht hinter dem Haus mit, wenn es zur Seite schaut:
    // Kürzerer Arm, und wer im Zimmer steht, hat es immer über sich.
    // Er folgt den Augen, nicht dem Ziel — sonst ruckt der Kopf beim Blickwechsel
    // schon los, bevor sich die Pupillen rühren.
    const blickX = kopf.blickpunkt.x;
    if (haltung.liegen < 0.5) mitteX = zieh(mitteX, 9 + klemme((blickX - 9) * 0.75, -11, 11), 1.8, dt);
    setzeRumpf(rumpf, mitteX, hub, hilfe);

    w.set(mitteX + klemme((blickX - mitteX) * 0.25, -2, 2), KOPFORT.y + haltung.hoehe, KOPFORT.z - haltung.naehe);
    ausweichen = zieh(ausweichen, platzFuerArm(w), 6, dt);
    w.x += ausweichen;
    if (haltung.liegen > 0.001) {
      v.set(mitteX, 2.6, 9.7);
      w.lerp(v, haltung.liegen);
    }
    kopf.aktualisieren(dt, blickziel, w, haltung, hub);

    halsAnfang.set(mitteX, 2.6 + hub, 18.4);
    halsZwei.set(mitteX, 5.4 - haltung.liegen * 1.6, 17.2);
    kopf.punkt(halsDrei, 0, -1.6, -4.2);
    kopf.punkt(halsEnde, 0, -0.7, -1.3);
    // Der liegende Hals bleibt über der Tischplatte.
    halsDrei.y = Math.max(halsDrei.y, 1.7);
    hals.punkte.forEach((p, i) => bezier(p, halsAnfang, halsZwei, halsDrei, halsEnde, i / (HALS_GELENKE - 1)));
    hals.legen(hilfe.v.set(1, 0, 0));

    const unruhe = Math.sin(zeit * (name === 'misstrauisch' ? 9 : 1.7));
    schulter.set(mitteX + 4.5, 2.6 + hub, 18.2);
    stelleGreifhand();
    greifarm.aktualisieren(dt, schulter, rechts, unruhe);
    schulter.set(mitteX - 4.5, 2.6 + hub, 18.2);
    stelleNebenhand();
    nebenarm.aktualisieren(dt, schulter, links, unruhe);

    lampe.aktualisieren(dt, nebenarm.greifpunkt, kopf.blickpunkt);
    blasen.aktualisieren(
      dt,
      haltung.liegen > 0.8,
      name === 'verliebt',
      kopf.nasenloch(nase),
      kopf.scheitel(scheitel),
      atem * 0.5 + 0.5,
    );
  }

  const alien: Alien = {
    gruppe,
    blick(ziel) {
      if (!gueltig(ziel)) return;
      nachInnen(v, ziel);
      kopf.blickSprung(v.distanceTo(kopf.blickpunkt));
      blickziel.copy(v);
    },
    hand(ziel, griff, angaben) {
      if (!ziel || !gueltig(ziel)) {
        // Mit einer Last in der Hand bleibt sie stehen, statt sie auf den
        // Tisch zu schleifen.
        if (!greifarm.haelt) handAn = false;
        return;
      }
      nachInnen(handort, ziel);
      handAn = true;
      handGriff = Number.isFinite(griff) ? klemme(griff, 0, 1) : 0;
      handForm = angaben?.form ?? 'greifen';
      greifarm.neigung = angaben?.neigung ?? 0;
    },
    halten(objekt) {
      greifarm.halten(objekt);
    },
    stimmung(neu) {
      const s = stimmungAus(neu);
      if (s === name) return;
      name = s;
      bild = BILDER[s];
      seitStimmung = 0;
    },
    lampe(an) {
      lampe.an = an;
    },
    tageslicht(anteil) {
      const nacht = 1 - klemme(anteil, 0, 1);
      umrissstoff.color.copy(farbe(FARBE.tinte)).lerp(NACHTLINIE, nacht);
      uniformen.uEigenlicht.value = 1 + (NACHTLICHT - 1) * nacht;
    },
    aktualisieren,
    entsorgen() {
      greifarm.halten(null);
      lampe.entsorgen();
      blasen.entsorgen();
      geometrie.dispose();
      farbstoff.dispose();
      umrissstoff.dispose();
      verlauf.dispose();
      skelett.dispose();
      gruppe.removeFromParent();
      gruppe.clear();
    },
  };

  // Beim ersten Bild liegt es noch unter der Tischkante und taucht dann auf.
  kopf.beginnen(new Vector3(9, -6, 21));
  aktualisieren(0);
  return alien;
}
