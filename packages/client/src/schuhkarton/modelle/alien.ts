/**
 * Das Alien: riesig, sanft und ein bisschen unheimlich, weil es so groß ist und
 * es so gut meint. Es steht im Strickpullover in seinem Haus, stapft seiner
 * Hand hinterher und langt mit langen dünnen Armen nach allem, was sich bewegt.
 *
 * Alle Punkte kommen in Weltmaßen (1 Einheit = 1 m, y nach oben), und die Gruppe
 * steht im Ursprung der Szene.
 *
 * Kosten: zwei Zeichenaufrufe (Farbe, Umriss). Wer Schatten einschaltet, zahlt je
 * Schattenlicht einen weiteren.
 */
import { Color, Group, Object3D, Skeleton, SkinnedMesh, Matrix4, Vector3 } from 'three';

import { freieSicht } from '@brauweg/schuhkarton-kern/jagd/arena';

import { Arm, type Handform, type Handziel } from './alien/arm';
import { FARBE, farbe, inFarben } from './alien/farben';
import { Gangart, type Aufsetzen } from './alien/gangart';
import { Koerperweg } from './alien/koerperweg';
import { Kopf } from './alien/kopf';
import { klemme, mische, Netzbauer, Schlauch, stufe, zieh } from './alien/netz';
import { arbeitsblick, station, werkle, wiegt, type PflichtAngaben } from './alien/pflicht';
import { STAND } from './alien/stand';
import { BILDER, type Haltung, type Stimmung } from './alien/stimmungen';
import { baueFarbstoff, baueUmrissstoff, stufenVerlauf } from './alien/werkstoffe';
import { Bodenzeichen } from './alien/zeichen';

export { baueJagdgesten, type Jagdgeste, type Jagdgesten, type Schweben } from './alien/jagdgesten';
export type { PflichtAngaben } from './alien/pflicht';
export type { Stimmung } from './alien/stimmungen';
export type { Handform } from './alien/arm';

export type Guete = 'hoch' | 'niedrig';

export interface Punkt {
  x: number;
  y: number;
  z: number;
}

export interface Bauart {
  guete: Guete;
}

export interface HandAngaben {
  form?: Handform;
  /** Neigung des Gehaltenen um die z-Achse, Bogenmaß. */
  neigung?: number;
  /** Nachziehen des Greifpunkts je Sekunde, üblich sind 11. */
  tempo?: number;
  /** Höhe der Fläche unter der Hand: Dort liegt der Handschatten. `null` oder keine Angabe = keiner. */
  boden?: number | null;
  /** 0 = schwebt, 1 = packt gleich zu. Der Handschatten wird damit kleiner und dunkler. */
  anlauf?: number;
  /** Die Faust kommt: Der Schatten wächst auf diesen Halbmesser, statt zu schrumpfen. */
  gefahr?: number;
  /** Wie der Körper dabei mitgeht: −1 hat ausgeholt, 1 hängt im Schlag. */
  wucht?: number;
}

export interface Alien {
  gruppe: Group;
  /** Wohin es schaut. Augen folgen nach etwa 0,1 s, der Kopf etwas später. */
  blick(ziel: Punkt): void;
  /**
   * Greifpunkt zwischen den Fingerkuppen; griff 0 = offen, 1 = zu.
   * `null` lässt den Arm hängen, und das Alien bleibt stehen, wo es ist.
   */
  hand(ziel: Punkt | null, griff: number, angaben?: HandAngaben): void;
  /** Druckwelle auf der Fläche, von `ort` bis `radius`. */
  welle(ort: Punkt, radius: number): void;
  /**
   * Objekt zwischen die Finger nehmen; `null` lässt es an Ort und Stelle und
   * hängt es wieder an sein früheres Elternteil. Ein Objekt, das noch
   * nirgends hing, liegt sofort in der Hand.
   */
  halten(objekt: Object3D | null): void;
  /**
   * Etwas ist kaputt: hinlaufen, werkeln, sich umdrehen. `null` beendet es. Ab `geht` lässt die Hand los, und `hand`, `welle` und
   * `halten` bleiben ohne Wirkung, bis es vorbei ist. Eine laufende Jagdgeste bricht das Spiel selbst ab (`Jagdgesten.abbrechen`).
   */
  pflicht(angaben: PflichtAngaben | null): void;
  stimmung(name: Stimmung): void;
  /** Mit seinen eigenen Augen: nur Hand und Unterarm, von der Seite, von der man schaut. Der Körper läuft ungesehen mit. */
  nurHand(an: boolean): void;
  /** Das nächste Bild stellt es sofort hin, statt es von irgendwo herlaufen zu lassen. */
  neu(): void;
  /** Bei jedem Schritt, sobald der Fuß aufstampft. */
  beiAufsetzen: Aufsetzen | null;
  /** Wo es steht, wie hoch im Bild der Boden unter ihm liegt und wohin es schaut. */
  readonly ort: { readonly x: number; readonly z: number; readonly boden: number; readonly winkel: number };
  /** Wie sehr es gerade ein Geist ist, 0 bis 1: solange es selbst durch eine Wand schwebt oder sein Arm in einer steckt. */
  readonly geist: number;
  aktualisieren(dt: number): void;
  entsorgen(): void;
}

const HALS_GELENKE = 5, RUMPF_GELENKE = 5;
/** Von hier kommt der Unterarm ins Bild, wenn es sich selbst zusieht: von unten rechts, dort liegt auch der Daumen. */
const EIGENER_ARM = { x: 2.6, y: 4.6, z: 9 } as const;
/** Dann stehen die Finger ein wenig vom Betrachter weg, damit die Hand über ihrem Ziel zu sehen ist und nicht ein gutes Stück darüber. */
const EIGENE_FINGER = { x: -0.1, y: -0.9, z: -0.42 } as const;
/** Aufgeschreckt: Augen weit, Fühler steil nach oben. */
const WACH = { lidOben: 62, lidUnten: -62, fuehlerAussen: 0.12, fuehlerKringel: 0, fuehlerWippen: 0.07, fuehlerTakt: 22 } as const;
/** So viele Bilder spielt es nach `neu` im Stillen ab, damit Kopf und Arme schon da sind, wo sie hingehören. */
const EINSCHWINGEN = 24;

/** `nr`: das wievielte Alien es ist; das zweite hat andere Farben. */
export function baueAlien({ guete, nr = 0 }: Bauart & { nr?: number }): Alien { return inFarben(nr, () => baue(guete)); }

function baue(guete: Guete): Alien {
  const fein = guete === 'hoch';
  const { groesse } = STAND;
  const gruppe = new Group();
  gruppe.name = 'alien';
  // Rumpf und Kopf hängen am Leib; Arme und Beine rechnen im Haus, denn Füße stehen, und Hände greifen, wo der Körper nicht ist.
  const leib = new Object3D(), glieder = new Object3D(), eigen = new Object3D();
  leib.name = 'alien-leib';
  for (const o of [leib, glieder, eigen]) { o.matrixAutoUpdate = false; gruppe.add(o); }

  const netz = new Netzbauer();
  // Die Rechte greift, die Linke zeigt die Stimmung. Was das Alien von sich selbst sieht, steht vorn im Netz: Mehr zeichnet seine Sicht nicht.
  const greifarm = new Arm(netz, eigen, 1, fein);
  const zeichen = new Bodenzeichen(netz, gruppe, fein);
  const vonSich = netz.bisher;
  const rumpf = new Schlauch(netz, leib, {
    gelenke: RUMPF_GELENKE, ringe: fein ? 12 : 10, spalten: fein ? 20 : 16, laenge: STAND.rumpf, oval: [1.08, 0.88], kappe: 0.3,
    // Unten weit und umgeschlagen, am Bauch am dicksten, oben schmale Schultern.
    radius: (t) => (t < 0.1 ? 2.12 : 2.3 - 1.1 * stufe(0.45, 1, t) + 0.1 * Math.sin(t * Math.PI)),
    farbe: (t) => farbe(t < 0.1 || (t > 0.44 && t < 0.56) || (t > 0.62 && t < 0.66) ? FARBE.creme : FARBE.blaugrau),
  });
  const hals = new Schlauch(netz, leib, {
    gelenke: HALS_GELENKE,
    ringe: fein ? 7 : 6,
    spalten: fein ? 15 : 12,
    laenge: STAND.hals,
    // Rollkragen unten, darüber der weiche Hals.
    radius: (t) => (t < 0.42 ? 1.46 : 1.05),
    farbe: (t) => farbe(t < 0.42 ? FARBE.creme : FARBE.pflaume),
  });
  const kopf = new Kopf(netz, leib, fein, groesse);
  const nebenarm = new Arm(netz, glieder, -1, fein);
  const gangart = new Gangart(netz, glieder, fein);
  const weg = new Koerperweg();

  const geometrie = netz.fertig();
  const verlauf = stufenVerlauf();
  const uniformen = { uStimmung: { value: new Color(FARBE.senf) } };
  const farbstoff = baueFarbstoff(verlauf, uniformen);
  const umrissstoff = baueUmrissstoff(zeichen.uniformen);
  const umrissgeometrie = netz.umrissGeometrie(geometrie);
  const skelett = new Skeleton(netz.knochen, netz.bindelagen);
  const koerper = new SkinnedMesh(geometrie, farbstoff);
  koerper.name = 'alien-koerper';
  koerper.castShadow = true;
  // Es wirft Schatten, fängt aber keine: Lidschatten und Fühlerstriche quer übers
  // Gesicht machten den Blick unruhig, und der Blick muss sofort lesbar sein.
  koerper.receiveShadow = false;
  const umriss = new SkinnedMesh(umrissgeometrie, umrissstoff);
  umriss.name = 'alien-umriss';
  // Die Bodenzeichen machen ihn durchscheinend: vor Tischglas und Glut malen, damit die nicht verschwinden.
  umriss.renderOrder = -1;
  for (const m of [koerper, umriss]) {
    m.bind(skelett, new Matrix4());
    // Die Hülle ändert sich mit jeder Armbewegung; ständig neu zu rechnen wäre
    // teurer, als es immer zu zeichnen. Für Strahlen (Fingertipp ins Haus)
    // ist es Luft: Die eigene Hand darf den Tipp nicht abfangen.
    m.frustumCulled = false;
    m.raycast = () => {};
    gruppe.add(m);
  }

  const haltung: Haltung = { ...BILDER.ruhig.haltung };
  /** Haltung samt dem, was der Augenblick dazutut. Getrennt, damit davon nichts in der Stimmung hängen bleibt. */
  const gezeigt: Haltung = { ...haltung };
  let bild = BILDER.ruhig;
  let name: Stimmung = 'ruhig';
  let seitStimmung = 0;
  let zeit = 0;
  let atemPhase = 0;
  /** Wie weit es sich hinabbeugt (Bogenmaß), in die Knie geht und zur Seite wiegt (Meter). */
  let beuge = 0.1, hocke = 0, wiege = 0;
  /** 0 bis 1: Zwischen Schulter und Hand steht eine Mauer, der Arm langt darüber. */
  let armDrin = 0;
  let nur = false;
  let frisch = true;

  let pflicht: PflichtAngaben | null = null;
  let arbeitszeit = 0;
  /** 0 bis 1: Es hat etwas gehört. */
  let wach = 0;

  const blickziel = new Vector3(27, 0.8, 34);
  const handort = new Vector3();
  let handAn = false;
  let handGriff = 0;
  let handAngaben: HandAngaben = {};

  const v = new Vector3(), w = new Vector3(), schulter = new Vector3(), aussen = new Vector3(), blickort = new Vector3();
  const wirbel = Array.from({ length: 3 }, () => new Vector3());
  const zurueck = new Matrix4();
  const ziele: Record<1 | -1, Handziel> = {
    1: { ort: new Vector3(), richtung: new Vector3(), griff: 0, form: 'flach' },
    [-1]: { ort: new Vector3(), richtung: new Vector3(), griff: 0, form: 'flach' },
  };
  const gueltig = (p: Punkt) => Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z);

  /** Ein Arm ohne Aufgabe: Er hängt und schwingt gegen das Bein derselben Seite. */
  function haenge(z: Handziel, seite: 1 | -1): void {
    const { x, y, z: vorn } = STAND.ruhe, schwingt = gangart.voraus(seite, weg.x, weg.z, weg.winkel);
    z.form = 'flach';
    z.griff = 0;
    z.tempo = 12;
    z.ort.set(seite * x, y + Math.abs(schwingt) * 0.25, vorn + schwingt * 0.9 - beuge * 1.2).applyMatrix4(leib.matrix);
    z.richtung.set(-0.1 * seite, -1, -0.15 - schwingt * 0.12).transformDirection(leib.matrix);
  }

  function stelleHand(z: Handziel, seite: 1 | -1): void {
    if (pflicht && pflicht.stufe !== 'kommt' && angekommen()) {
      const { griff, form } = werkle(pflicht.spiel, arbeitszeit, seite, z.ort, z.richtung);
      Object.assign(z, { griff, form, tempo: 12 });
      z.ort.applyMatrix4(leib.matrix);
      z.richtung.transformDirection(leib.matrix);
      return;
    }
    if (seite > 0 && handAn) {
      z.tempo = handAngaben.tempo;
      z.griff = handGriff;
      z.form = handAngaben.form ?? 'greifen';
      z.ort.copy(handort);
      // Die Finger zeigen hinab und ein wenig vom Körper weg; flach wischt sie fast waagerecht.
      const flach = z.form === 'flach';
      if (nur && !flach) { z.richtung.set(EIGENE_FINGER.x, EIGENE_FINGER.y, EIGENE_FINGER.z); return; }
      v.subVectors(handort, schulter).setY(0);
      v.multiplyScalar(1 / Math.max(3, v.length()));
      z.richtung.set(v.x * (flach ? 0.9 : 0.25), flach ? -0.5 : -1, v.z * (flach ? 0.9 : 0.25)).normalize();
      return;
    }
    // Kurz jubeln, danach hängt die Hand wieder: Dauernder Jubel nimmt der Geste jede Bedeutung.
    if (seite < 0 && bild.nebenhand === 'jubel' && seitStimmung < 2.4) {
      const s = Math.abs(Math.sin(seitStimmung * 6.5)) * Math.max(0, 1 - seitStimmung / 2.4);
      Object.assign(z, { form: 'faust', griff: 0, tempo: undefined });
      z.ort.set(-4.2, 10.2 + 1.4 * s, -0.6).applyMatrix4(leib.matrix);
      z.richtung.set(-0.12, 1, -0.12).transformDirection(leib.matrix);
      return;
    }
    if (seite < 0 && bild.nebenhand === 'huefte') {
      Object.assign(z, { form: 'faust', griff: 0, tempo: undefined });
      z.ort.set(-2.7, 3.6, -0.5).applyMatrix4(leib.matrix);
      z.richtung.set(0.8, -0.6, 0).transformDirection(leib.matrix);
      return;
    }
    haenge(z, seite);
  }

  const angekommen = (): boolean => pflicht !== null && Math.hypot(station(pflicht.spiel).ort.x - weg.x, station(pflicht.spiel).ort.z - weg.z) < 1.2;

  function rechne(dt: number): void {
    zeit += dt;
    seitStimmung += dt;
    // Es geht zur Station und werkelt; kommt es zurück, dreht es sich dort schon zu seiner Hand um.
    const dort = pflicht && pflicht.stufe !== 'kommt' ? station(pflicht.spiel) : null;
    weg.schritt(dt, dort ?? (pflicht ? { ort: { x: weg.x, z: weg.z }, winkel: station(pflicht.spiel).winkel + Math.PI } : handAn ? { ort: handort } : null));
    gangart.schritt(dt, weg);
    const { tempo } = weg, werkelt = dort !== null && angekommen();
    arbeitszeit = werkelt ? arbeitszeit + dt : 0;

    for (const k of Object.keys(haltung) as (keyof Haltung)[]) haltung[k] = zieh(haltung[k], bild.haltung[k], 5, dt);
    Object.assign(gezeigt, haltung);
    // Beim Hinlaufen und beim Umdrehen sind die Fühler hoch und die Augen weit: Es hat etwas gehört.
    wach = zieh(wach, pflicht && !werkelt ? 1 : 0, 14, dt);
    if (wach > 0.001) for (const k of Object.keys(WACH) as (keyof typeof WACH)[]) gezeigt[k] = mische(gezeigt[k], WACH[k], wach);
    uniformen.uStimmung.value.lerp(farbe(bild.farbe), 1 - Math.exp(-6 * dt));

    // Einatmen etwas schneller als ausatmen.
    atemPhase += dt * haltung.atemTakt;
    const atem = Math.sin(atemPhase + 0.35 * Math.sin(atemPhase)), hub = atem * haltung.atemTiefe;

    // Über der Beute beugt es sich hinab, im Lauf richtet es sich auf und legt sich nach vorn.
    const wucht = klemme(handAngaben.wucht ?? 0, -1, 1) * (handAn ? 1 : 0), lauf = klemme(tempo / 12, 0, 1);
    let beugeSoll = 0.08 + 0.16 * lauf, hockeSoll = 0;
    if (handAn && !pflicht) {
      const nah = stufe(11, 5, Math.hypot(handort.x - weg.x, handort.z - weg.z)) * (1 - 0.7 * lauf), tief = stufe(4.5, 0.8, handort.y - weg.boden);
      beugeSoll += nah * (0.26 + 0.3 * tief + 0.12 * klemme(handAngaben.anlauf ?? 0, 0, 1));
      hockeSoll = nah * (0.15 + 0.4 * tief);
    }
    if (werkelt) { beugeSoll = 0.2 + 0.05 * Math.sin(zeit * 2.1); hockeSoll = 0.15 + (pflicht!.spiel === 'socken' ? 0.5 + 0.3 * Math.sin(arbeitszeit * 4.8) : 0); }
    if (wucht < 0) { beugeSoll = mische(beugeSoll, -0.16, -wucht); hockeSoll *= 1 + wucht; }
    if (wucht > 0) { beugeSoll = mische(beugeSoll, 0.85, wucht); hockeSoll = mische(hockeSoll, 1.1, wucht); }
    // Als Geist streckt es sich und legt sich nach vorn.
    if (weg.geist > 0) { beugeSoll = 0.34; hockeSoll = 0; }
    const straff = weg.geist > 0 ? 12 : wucht === 0 ? 4.5 : wucht > 0 ? 26 : 10;
    beuge = zieh(beuge, beugeSoll, straff, dt);
    hocke = zieh(hocke, hockeSoll, straff, dt);
    wiege = zieh(wiege, gangart.gewicht * 0.42 + (werkelt ? wiegt(pflicht!.spiel, arbeitszeit) : 0), 9, dt);

    leib.matrix.makeRotationY(weg.winkel + Math.PI).setPosition(weg.x, weg.boden + weg.hoehe, weg.z);
    zurueck.copy(leib.matrix).invert();
    const hueft = STAND.huefte.y - hocke + gangart.federung;
    stelleRumpf(hueft, hub, atem);
    stelleKopf(dt, hub);
    gangart.lege(leib, wiege, hueft + 0.35, 0);
    armDrin = zieh(armDrin, handAn && !freieSicht(weg, handort) ? 1 : 0, 12, dt);

    for (const seite of [1, -1] as const) {
      schulter.copy(wirbel[1]!).lerp(wirbel[2]!, (STAND.schulter.hoch - 0.5) * 2);
      schulter.x += seite * STAND.schulter.x;
      schulter.applyMatrix4(leib.matrix);
      aussen.set(seite, 0, 0.35).transformDirection(leib.matrix);
      const arm = seite > 0 ? greifarm : nebenarm, z = ziele[seite];
      stelleHand(z, seite);
      if (seite > 0 && nur) {
        schulter.copy(arm.greifpunkt).add(v.set(EIGENER_ARM.x, EIGENER_ARM.y, EIGENER_ARM.z));
        aussen.set(1, 0, 0);
      }
      arm.aktualisieren(dt, schulter, z, Math.sin(zeit * 1.7), aussen);
    }

    // Unsichtbar heißt: auf einen Punkt geschrumpft. Alles steckt in einem Netz.
    if (nur) leib.matrix.makeScale(0, 0, 0);
    if (nur) glieder.matrix.makeScale(0, 0, 0); else glieder.matrix.identity();
    // Repariert es, gehört auch die Hand zum Körper.
    if (nur && !handAn) eigen.matrix.makeScale(0, 0, 0); else eigen.matrix.identity();
    for (const o of [leib, glieder, eigen]) o.matrixWorldNeedsUpdate = true;

    zeichen.aktualisieren(dt, greifarm.greifpunkt, handort, handAn ? (handAngaben.boden ?? null) : null, klemme(handAngaben.anlauf ?? 0, 0, 1), handAngaben.gefahr);
  }

  /** Vom Becken zum Halsansatz; je höher, desto weiter nach vorn gekrümmt. */
  function stelleRumpf(hueft: number, hub: number, atem: number): void {
    const [a, b, c] = wirbel as [Vector3, Vector3, Vector3], halb = STAND.rumpf / 2, unten = beuge * 0.45;
    a.set(wiege, hueft - 0.35, 0.1);
    b.set(wiege * 0.7, a.y + halb * Math.cos(unten), a.z - halb * Math.sin(unten));
    c.set(wiege * 0.25, b.y + halb * Math.cos(beuge) + hub, b.z - halb * Math.sin(beuge));
    rumpf.punkte.forEach((p, i) => {
      const t = i / (RUMPF_GELENKE - 1), u = 1 - t;
      // Durch alle drei Punkte statt nur an der Mitte vorbei.
      p.copy(a).multiplyScalar(u * (1 - 2 * t)).addScaledVector(b, 4 * u * t).addScaledVector(c, t * (2 * t - 1));
    });
    rumpf.legen(v.set(1, 0, 0), 1 + atem * 0.012);
  }

  function stelleKopf(dt: number, hub: number): void {
    const c = wirbel[2]!, lang = STAND.hals + gezeigt.hoehe * 0.5, vor = beuge * 1.1;
    w.set(c.x + 0.25 * wiege, c.y + lang * Math.cos(vor), c.z - lang * Math.sin(vor) - 0.45 - gezeigt.naehe * 0.35);
    // Beim Jagen schaut es seiner Hand nach: So verrät der Blick, wo sie hinwill.
    if (pflicht && pflicht.stufe !== 'kommt' && angekommen()) arbeitsblick(pflicht.spiel, arbeitszeit, blickort);
    else blickort.copy(name === 'jagt' && handAn ? handort : blickziel).applyMatrix4(zurueck);
    kopf.aktualisieren(dt, blickort, w, gezeigt, hub);
    const p = hals.punkte, n = p.length - 1;
    kopf.punkt(v, 0, -0.9, -0.6);
    for (let i = 0; i <= n; i++) p[i]!.lerpVectors(c, v, i / n);
    p[0]!.y -= 0.25;
    hals.legen(v.set(1, 0, 0));
  }

  const alien: Alien = {
    gruppe,
    beiAufsetzen: null,
    get ort() { return weg; },
    get geist() { return Math.max(weg.geist, armDrin); },
    blick(ziel) {
      if (!gueltig(ziel)) return;
      kopf.blickSprung(blickziel.distanceTo(v.set(ziel.x, ziel.y, ziel.z)));
      blickziel.copy(v);
    },
    hand(ziel, griff, angaben) {
      if (pflicht) return;
      if (!ziel || !gueltig(ziel)) {
        // Mit einer Last in der Hand bleibt sie stehen, statt sie über den Boden zu schleifen.
        if (!greifarm.haelt) handAn = false;
        return;
      }
      handort.set(ziel.x, ziel.y, ziel.z);
      handAn = true;
      handGriff = Number.isFinite(griff) ? klemme(griff, 0, 1) : 0;
      handAngaben = angaben ?? {};
      greifarm.neigung = angaben?.neigung ?? 0;
    },
    welle(ort, radius) {
      if (gueltig(ort) && !pflicht) zeichen.welle(v.set(ort.x, ort.y, ort.z), radius);
    },
    halten(objekt) {
      if (objekt && pflicht) return;
      greifarm.halten(objekt);
    },
    pflicht(angaben) {
      pflicht = angaben;
      if (!pflicht) return;
      greifarm.halten(null);
      greifarm.neigung = 0;
      handAn = false;
      handAngaben = {};
    },
    stimmung(neu) {
      if (neu === name) return;
      name = neu;
      bild = BILDER[neu];
      seitStimmung = 0;
    },
    nurHand(an) {
      if (nur === an) return;
      nur = an;
      geometrie.setDrawRange(0, an ? vonSich.haut : Infinity);
      umrissgeometrie.setDrawRange(0, an ? vonSich.umriss : Infinity);
    },
    neu() { frisch = true; },
    aktualisieren(dtRoh) {
      // Ein Reiter im Hintergrund liefert beim Zurückkommen Sekunden auf einmal; für die Bewegung zählt davon wenig.
      const dt = Number.isFinite(dtRoh) ? klemme(dtRoh, 0, 0.1) : 0;
      if (frisch && (handAn || pflicht)) {
        frisch = false;
        weg.neu();
        gangart.neu();
        for (const a of [greifarm, nebenarm]) a.neu();
        gangart.beiAufsetzen = null;
        for (let i = 0; i < EINSCHWINGEN; i++) rechne(1 / 30);
      }
      gangart.beiAufsetzen = alien.beiAufsetzen;
      rechne(dt);
    },
    entsorgen() {
      greifarm.halten(null);
      geometrie.dispose();
      umrissgeometrie.dispose();
      farbstoff.dispose();
      umrissstoff.dispose();
      verlauf.dispose();
      skelett.dispose();
      gruppe.removeFromParent();
      gruppe.clear();
    },
  };

  kopf.beginnen(v.set(0, 8.6, -0.6), w.set(0, 1, -8));
  rechne(0);
  return alien;
}
