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
 * oder Herzen, einer für den Lichtkegel und einer für den Nebenraum (nur während
 * der Pflicht), solange es sie gibt. Wer Schatten
 * einschaltet, zahlt je Schattenlicht einen weiteren.
 */
import { Color, Group, Object3D, Skeleton, SkinnedMesh, Matrix4, Quaternion, Vector3 } from 'three';

import { Arm, armArena, baueRumpf, fingerInArena, setzeRumpf, type Handform, type Handziel } from './alien/arm';
import { Blasen } from './alien/blasen';
import { FARBE, farbe } from './alien/farben';
import { Kopf } from './alien/kopf';
import { Lampe } from './alien/lampe';
import { bezier, klemme, Netzbauer, Schlauch, zieh } from './alien/netz';
import { Nebenraum } from './alien/nebenraum';
import { FORT, leeresBild, Pflichtlauf, type PflichtAngaben } from './alien/pflicht';
import { Beine, Stuhl } from './alien/platz';
import { SITZ_HAUS, type Sitz } from './alien/sitz';
import { BILDER, GEBLENDET, stimmungAus, type Haltung, type Nebenhand, type Stimmung } from './alien/stimmungen';
import { baueFarbstoff, baueUmrissstoff, stufenVerlauf } from './alien/werkstoffe';
import { Bodenzeichen, Fundknopf } from './alien/zeichen';

export { baueGesten, type Gesten, type KippAngaben } from './alien/gesten';
export { baueJagdgesten, type Jagdgeste, type Jagdgesten } from './alien/jagdgesten';
export {
  ANLAESSE, PFLICHT_DAUER, PFLICHTSTUFEN, STOESSE, stosswert, type PflichtAngaben, type PflichtStufe, type SpielArt, type Stoss,
} from './alien/pflicht';
export { SITZ_ARENA, SITZ_HAUS, type Sitz } from './alien/sitz';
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
  /**
   * Sitzplatz; ohne Angabe hinter dem Puppenhaus. Mit `SITZ_ARENA` sitzt es hinter der Arena, hat lange dünne
   * Arme, wirft einen Handschatten und bringt keine Taschenlampe mit.
   */
  sitz?: Sitz;
}

export interface HandAngaben {
  form?: Handform;
  /** Neigung des Gehaltenen um die z-Achse, Bogenmaß. */
  neigung?: number;
  /** Richtung der Zange um die Hochachse, Bogenmaß. Ohne Angabe quer zum Arm. */
  achse?: number;
  /** Nachziehen des Greifpunkts je Sekunde, üblich sind 11. */
  tempo?: number;
  /** Höhe der Fläche unter der Hand: Dort liegt der Handschatten. `null` oder keine Angabe = keiner. */
  boden?: number | null;
  /** 0 = schwebt, 1 = packt gleich zu. Der Handschatten wird damit kleiner und dunkler. */
  anlauf?: number;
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
  /** Die andere Hand, wenn beide gebraucht werden (Kiste schütteln). `null` gibt sie der Stimmung zurück. */
  zweite(ziel: Punkt | null, griff: number, angaben?: HandAngaben): void;
  /** Druckwelle auf der Fläche, von `ort` bis `radius`. Nur in der Arena. */
  welle(ort: Punkt, radius: number): void;
  /** Lässt einen Knopf aus dem Täschchen auf die Höhe `boden` fallen. Nur in der Arena. */
  verliere(boden: number): void;
  /** 0 = sieht normal, 1 = Augen fest zu. Über 0 zieht es das geblendete Gesicht, gleich welche Stimmung gilt. */
  blenden(anteil: number): void;
  /**
   * Objekt zwischen die Finger nehmen; `null` lässt es an Ort und Stelle und
   * hängt es wieder an sein früheres Elternteil. Ein Objekt, das noch
   * nirgends hing (Geschenk aus dem Regal), liegt sofort in der Hand.
   */
  halten(objekt: Object3D | null): void;
  /**
   * Die Pflicht ruft (nur in der Arena): horchen, gehen, fort sein, wiederkommen. `null` beendet sie.
   * Es genügt ein Aufruf je Stufenwechsel; wer jedes Bild aufruft, gibt mit `seit` die Zeit vor. Wer mitten in
   * einer Stufe dazukommt, ruft es vor dem ersten `aktualisieren` auf und sieht sofort dasselbe wie alle.
   *
   * Während `ruf` führt das Spiel Hand und Blick weiter. Ab `geht` lässt die Hand los, und `hand`, `zweite`,
   * `welle` und `halten` bleiben ohne Wirkung, bis die Pflicht mit `null` endet. Eine laufende Jagdgeste bricht
   * das Spiel selbst ab (`Jagdgesten.abbrechen`), sonst rüttelte sie ohne Hand weiter. Wann es rumst: `STOESSE`.
   */
  pflicht(angaben: PflichtAngaben | null): void;
  stimmung(name: Stimmung | (string & {})): void;
  lampe(an: boolean): void;
  /** 0 = Nacht, 1 = Tag. Nachts leuchten Umriss und Augen schwach, das übrige Gesicht bleibt dunkel. */
  tageslicht(anteil: number): void;
  aktualisieren(dt: number): void;
  entsorgen(): void;
}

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

export function baueAlien({ guete, lampenlicht = false, sitz = SITZ_HAUS }: Bauart): Alien {
  const fein = guete === 'hoch';
  const { groesse, kante, feld } = sitz;
  const arena = kante !== null;
  const gruppe = new Group();
  gruppe.name = 'alien';

  // Alles, was aufsteht und geht, hängt an einem Zwischenstück. So wandert der Körper als Ganzes; zöge man nur die
  // Ziele, hinkten Kopf und Hände ihrem Rumpf durchs halbe Zimmer nach. Am Puppenhaus gibt es das nicht.
  const leib = arena ? new Object3D() : gruppe;
  if (arena) {
    leib.name = 'alien-leib';
    leib.matrixAutoUpdate = false;
    gruppe.add(leib);
  }

  const netz = new Netzbauer();
  const rumpf = baueRumpf(netz, leib, fein, groesse);
  const hals = new Schlauch(netz, leib, {
    gelenke: HALS_GELENKE,
    ringe: fein ? 18 : 12,
    spalten: fein ? 20 : 14,
    laenge: sitz.hals.laenge,
    // Rollkragen unten, darüber der weiche Hals.
    radius: (t) => groesse * (t < 0.2 ? 1.75 : 1.2 + 0.25 * t),
    farbe: (t) => farbe(t < 0.2 ? FARBE.creme : FARBE.pflaume),
  });
  const kopf = new Kopf(netz, leib, fein, groesse);
  // Die Hand bei größerem x greift, die andere zeigt nur Stimmung und Lampe.
  const armbau = kante ? armArena(kante) : undefined;
  const greifarm = new Arm(netz, leib, 1, fein, armbau);
  const nebenarm = new Arm(netz, leib, -1, fein, armbau && { ...armbau, tasche: false });
  const lampe = arena ? null : new Lampe(netz, gruppe, fein, lampenlicht);
  const zeichen = arena ? new Bodenzeichen(netz, gruppe, fein) : null;
  const knopf = arena ? new Fundknopf(netz, gruppe) : null;
  const beine = arena ? new Beine(netz, leib) : null;
  const stuhl = arena ? new Stuhl(netz, gruppe) : null;
  const nebenraum = arena ? new Nebenraum(gruppe) : null;
  const pflicht = new Pflichtlauf();
  const blasen = new Blasen(leib, fein);

  const geometrie = netz.fertig();
  const verlauf = stufenVerlauf();
  const uniformen = { uStimmung: { value: new Color(FARBE.senf) }, uEigenlicht: { value: 1 } };
  const farbstoff = baueFarbstoff(verlauf, uniformen);
  const umrissstoff = baueUmrissstoff(zeichen?.uniformen);
  const umrissgeometrie = arena ? netz.umrissGeometrie(geometrie) : geometrie;
  const skelett = new Skeleton(netz.knochen, netz.bindelagen);
  const koerper = new SkinnedMesh(geometrie, farbstoff);
  koerper.name = 'alien-koerper';
  koerper.castShadow = true;
  // Es wirft Schatten, fängt aber keine: Lidschatten und Fühlerstriche quer übers
  // Gesicht machten den Blick unruhig, und der Blick muss sofort lesbar sein.
  koerper.receiveShadow = false;
  const umriss = new SkinnedMesh(umrissgeometrie, umrissstoff);
  umriss.name = 'alien-umriss';
  // Die Bodenzeichen machen ihn durchscheinend: vor Gläsern und Glut malen, damit die nicht verschwinden.
  if (arena) umriss.renderOrder = -1;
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
  /** Haltung samt dem, was die Pflicht dazutut. Getrennt, damit davon nichts in der Stimmung hängen bleibt. */
  const gezeigt: Haltung = { ...haltung };
  let gelaufen = false;
  let bild = BILDER.ruhig;
  let name: Stimmung = 'ruhig';
  let seitStimmung = 0;
  let zeit = 0;
  let atemPhase = 0;
  let mitteX = sitz.mitte;
  let ausweichen = 0;

  const blickziel = new Vector3(sitz.blick.x, sitz.blick.y, sitz.blick.z);
  const handort = new Vector3();
  let handAn = false;
  let handGriff = 0;
  let handForm: Handform = 'greifen';
  let handAngaben: HandAngaben = {};
  const zweitort = new Vector3();
  let zweitAn = false;
  let zweitGriff = 0;
  let zweitAngaben: HandAngaben = {};
  let geblendet = false;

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
  /** Blickziel im Raum des Körpers; geht er, bleibt der angeschaute Punkt trotzdem, wo er ist. */
  const blickort = new Vector3();
  const leibZurueck = new Matrix4();
  const gueltig = (p: Punkt) => Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z);

  /** Die Finger legen sich nur auf die Rückwand, wenn dort auch ein Haus steht. */
  const blickInsHaus = () => mitteX > 1 && mitteX < 2 * sitz.mitte - 1 && blickziel.z < (kante ? kante.innen : 7);
  /** Eine Hand liegt außen auf dem Rand oder dem Tisch, wenn sie flach ist; sonst entscheidet der Ort in der Arena. */
  const richteArena = (z: Handziel, ort: Vector3, form: Handform, seite: 1 | -1) => {
    if (form === 'flach') z.richtung.set(-0.08 * seite, -0.5, -0.86).normalize();
    else if (form === 'rand') z.richtung.set(0, -1, 0);
    else fingerInArena(z.richtung, ort, feld!, kante!, form);
  };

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
    const { x: augeX, z: blickZ } = kopf.blickpunkt, augeZ = blickZ - ZUSCHAUER.hinten;
    // In der Arena steht der Angeschaute auch auf den Ebenen darüber.
    const augeY = arena ? kopf.blickpunkt.y + 1 : ZUSCHAUER.hoehe;
    // Anteil des Wegs vom Zuschauer zum Kopf, auf dem die Hand schwebt.
    const t = (hand.z - augeZ) / Math.max(1, kopfmitte.z - augeZ);
    if (t > 0.05 && t < 1) {
      // Über dem Greifpunkt sitzen Finger und Teller, etwa drei Einheiten hoch.
      const frei = HAND_HALB + KOPF_HALB * groesse * t;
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
      const platz = 1 - ((v.y - kopfmitte.y) / (3.3 * groesse)) ** 2 - ((v.z - kopfmitte.z) / (3.7 * groesse)) ** 2;
      if (platz <= 0) continue;
      const halb = 4.6 * groesse * Math.sqrt(platz);
      const quer = v.x - kopfmitte.x;
      if (Math.abs(quer) < halb) schieben = Math.max(schieben, halb - quer);
    }
    return -Math.min(AUSWEICHEN_MAX, schieben);
  }

  /** Aufstehen und Gehen: Der Körper dreht sich um seine Sitzmitte, nicht um den Ursprung der Welt. */
  function stelleLeib(b: typeof pflicht.bild): void {
    if (!arena) return;
    if (b.x > FORT) leib.matrix.makeScale(0, 0, 0);
    else {
      hilfe.q.setFromAxisAngle(hilfe.v.set(0, 1, 0), b.dreh);
      leib.matrix.compose(v.set(mitteX + b.x, b.y, sitz.rumpf + b.z), hilfe.q, hilfe.m.set(1, 1, 1));
      leib.matrix.multiply(leibZurueck.makeTranslation(-mitteX, 0, -sitz.rumpf));
      leibZurueck.copy(leib.matrix).invert();
    }
    leib.matrixWorldNeedsUpdate = true;
  }

  /** Ziel aus der Arena in den Raum des Körpers. Nur wenn eine abgebrochene Pflicht ausklingt, ist das nicht dasselbe. */
  const zumLeib = (ort: Vector3) => (pflicht.laeuft && pflicht.bild.x <= FORT ? ort.applyMatrix4(leibZurueck) : ort);

  /** Auf dem Weg gehören die Hände der Pflicht: erst abstützen, dann schwingen sie an der Seite mit. */
  function stellePflichthand(z: Handziel, seite: 1 | -1): void {
    const { stuetz, schritt } = pflicht.bild;
    z.achse = undefined;
    z.tempo = 14;
    z.form = 'flach';
    z.griff = 0;
    z.ort.set(mitteX + seite * sitz.ruhe.x, sitz.ruhe.y, sitz.ruhe.z + 1.5).applyMatrix4(leibZurueck);
    z.ort.lerp(v.set(mitteX + seite * 10, -7, 24.5 - seite * schritt * 5), 1 - stuetz);
    z.richtung.set(-0.12 * seite, -0.4 - 0.6 * (1 - stuetz), -0.9 * stuetz - 0.15).normalize();
  }

  function stelleGreifhand(): void {
    if (pflicht.fort) return stellePflichthand(rechts, 1);
    rechts.achse = handAn ? handAngaben.achse : undefined;
    rechts.tempo = handAn ? handAngaben.tempo : undefined;
    if (handAn && (haltung.liegen < 0.5 || greifarm.haelt)) {
      rechts.ort.copy(handort);
      // Nur die schwebende Hand wird fahrig. Beim Zupacken muss sie treffen, und ihr Schatten darf nicht lügen.
      const fahrig = greifarm.haelt || handGriff > 0 || handAngaben.anlauf ? 0 : pflicht.bild.unruhe;
      if (fahrig > 0) rechts.ort.addScaledVector(v.set(Math.sin(pflicht.uhr * 11), Math.sin(pflicht.uhr * 17), 0), 0.22 * fahrig);
      rechts.griff = handGriff;
      rechts.form = handForm;
      if (arena) {
        richteArena(rechts, handort, handForm, 1);
        zumLeib(rechts.ort);
        return;
      }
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
      rechts.ort.set(kopf.ort.x + sitz.schlafhand.x, 0.4, sitz.schlafhand.z);
      rechts.richtung.set(-0.65, -0.32, -0.7).normalize();
    } else if (bild.nebenhand === 'wand' && !geblendet && blickInsHaus()) {
      rechts.ort.set(mitteX + 2.5 * groesse, sitz.wand.y, sitz.wand.z);
      rechts.richtung.set(-0.08, -0.5, -0.86).normalize();
    } else {
      rechts.ort.set(mitteX + sitz.ruhe.x, sitz.ruhe.y, sitz.ruhe.z);
      rechts.richtung.set(-0.15, -0.36, -0.92).normalize();
    }
  }

  function stelleNebenhand(): void {
    if (pflicht.fort) return stellePflichthand(links, -1);
    let was: Nebenhand = geblendet ? GEBLENDET.nebenhand : bild.nebenhand;
    links.achse = undefined;
    links.tempo = undefined;
    if (zweitAn && !geblendet && haltung.liegen < 0.5) {
      links.ort.copy(zweitort);
      links.griff = zweitGriff;
      links.form = zweitAngaben.form ?? 'greifen';
      links.achse = zweitAngaben.achse;
      links.tempo = zweitAngaben.tempo;
      if (arena) {
        richteArena(links, zweitort, links.form, -1);
        zumLeib(links.ort);
      } else links.richtung.set(0, -1, -0.2).normalize();
      return;
    }
    if (lampe?.an) was = 'lampe';
    // Winken nur kurz: Dauerndes Winken nimmt der Geste jede Bedeutung.
    if (was === 'winken' && seitStimmung > 2.6) was = 'tisch';
    if (was === 'jubel' && seitStimmung > 2.4) was = 'tisch';
    if (was === 'wand' && !blickInsHaus()) was = 'tisch';
    if (pflicht.stufe === 'ruf' && !geblendet && haltung.liegen < 0.5) was = 'trommeln';
    links.form = 'flach';
    links.griff = 0;
    const { ort, richtung } = links;
    switch (was) {
      case 'winken': {
        const s = Math.sin(zeit * 8);
        ort.set(mitteX - sitz.winken.x + s * 0.8, sitz.winken.y, sitz.winken.z);
        richtung.set(s * 0.35, 1, -0.1).normalize();
        break;
      }
      case 'jubel': {
        // Faust hoch und zweimal kräftig in die Luft.
        const s = Math.abs(Math.sin(seitStimmung * 6.5)) * Math.max(0, 1 - seitStimmung / 2.4);
        ort.set(mitteX - sitz.winken.x, sitz.winken.y - 1.6 + 2.2 * s, sitz.winken.z);
        richtung.set(0.12, 1, -0.12).normalize();
        links.form = 'klopfen';
        break;
      }
      case 'trommeln':
        // Dieselbe Stelle wie die ruhende Hand; der Handballen hebt sich im Takt.
        ort.set(mitteX - sitz.ruhe.x, sitz.ruhe.y + 0.5 * Math.max(0, Math.sin(zeit * 11)) ** 2, sitz.ruhe.z);
        richtung.set(0.15, -0.5, -0.85).normalize();
        break;
      case 'augen':
        // Handrücken vor den Augen, nicht darauf: Die zugekniffenen Lider bleiben zu sehen.
        kopf.punkt(ort, 0.9, 1.5, 3.3);
        richtung.set(0.86, 0.5, 0.05).normalize();
        break;
      case 'wange':
        kopf.punkt(ort, 2.75, -1.35, 1.5);
        richtung.set(0.45, 0.88, 0.05).normalize();
        break;
      case 'mund':
        kopf.punkt(ort, 1.5, -2.0, 2.9);
        richtung.set(0.5, 0.85, 0.1).normalize();
        break;
      case 'wand':
        ort.set(mitteX - 2.5 * groesse, sitz.wand.y, sitz.wand.z);
        richtung.set(0.08, -0.5, -0.86).normalize();
        break;
      case 'schlaf':
        ort.set(kopf.ort.x - sitz.schlafhand.x, 0.4, sitz.schlafhand.z);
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
        ort.set(mitteX - sitz.ruhe.x, sitz.ruhe.y, sitz.ruhe.z);
        richtung.set(0.15, -0.36, -0.92).normalize();
    }
  }

  function aktualisieren(dtRoh: number): void {
    gelaufen = true;
    const roh = Number.isFinite(dtRoh) ? Math.max(0, dtRoh) : 0;
    // Ein Reiter im Hintergrund liefert beim Zurückkommen Sekunden auf einmal. Für die Bewegung zählt davon wenig;
    // die Pflicht aber hat eine Uhr, und die ist weitergelaufen.
    const dt = klemme(roh, 0, 0.1);
    const pf = pflicht.schritt(roh);
    zeit += dt;
    seitStimmung += dt;

    const gesicht = geblendet ? GEBLENDET : bild;
    const tempo = geblendet || name === 'erschrocken' ? 14 : name === 'schlafend' ? 2.2 : 5;
    for (const k of Object.keys(haltung) as (keyof Haltung)[]) {
      haltung[k] = zieh(haltung[k], gesicht.haltung[k], tempo, dt);
    }
    Object.assign(gezeigt, haltung);
    if (pflicht.laeuft) {
      const wach = pf.lauschen;
      gezeigt.lidOben += (70 - gezeigt.lidOben) * 0.75 * wach;
      gezeigt.lidUnten += (-72 - gezeigt.lidUnten) * 0.6 * wach;
      gezeigt.fuehlerAussen += (0.12 - gezeigt.fuehlerAussen) * wach;
      gezeigt.fuehlerKringel *= 1 - wach;
      gezeigt.fuehlerWippen += (0.07 - gezeigt.fuehlerWippen) * wach;
      gezeigt.fuehlerTakt += (22 - gezeigt.fuehlerTakt) * wach;
      gezeigt.liegen *= 1 - wach;
      gezeigt.neigung += pf.neigung;
      gezeigt.nicken += pf.nicken;
      gezeigt.hoehe += pf.kopfHoch;
    }
    uniformen.uStimmung.value.lerp(farbe(gesicht.farbe), 1 - Math.exp(-6 * dt));

    // Einatmen etwas schneller als ausatmen.
    atemPhase += dt * haltung.atemTakt;
    const atem = Math.sin(atemPhase + 0.35 * Math.sin(atemPhase));
    const hub = atem * haltung.atemTiefe;

    // Der ganze Körper rutscht hinter dem Haus mit, wenn es zur Seite schaut:
    // Kürzerer Arm, und wer im Zimmer steht, hat es immer über sich.
    // Er folgt den Augen, nicht dem Ziel — sonst ruckt der Kopf beim Blickwechsel
    // schon los, bevor sich die Pupillen rühren.
    const blickX = kopf.blickpunkt.x;
    // Die Arena ist breiter, als der Arm schön lang ist: Dort zählt die Hand und nicht der Blick.
    let bezug = blickX;
    if (arena && handAn) bezug = zweitAn ? (handort.x + zweitort.x) / 2 : handort.x;
    if (pflicht.fort) mitteX = zieh(mitteX, sitz.mitte, 5, dt);
    else if (haltung.liegen < 0.5) {
      const zurSeite = klemme((bezug - sitz.mitte) * sitz.folgen, -sitz.rutschen, sitz.rutschen);
      mitteX = zieh(mitteX, sitz.mitte + zurSeite, sitz.tempo, dt);
    }
    stelleLeib(pf);
    setzeRumpf(rumpf, mitteX, sitz.rumpf, hub, hilfe);
    // Sitzend ist es ein breiter Hügel. Stehend streckt es sich, sonst liefe eine Kugel durchs Zimmer.
    if (pf.steht) rumpf.matrix.scale(hilfe.m.set(1 - 0.22 * pf.steht, 1 + 0.06 * pf.steht, 1 - 0.08 * pf.steht));
    beine?.aktualisieren(mitteX, sitz.rumpf, pf);
    stuhl?.aktualisieren(mitteX, sitz.rumpf, pf);
    nebenraum?.aktualisieren(pflicht.uhr, pf);

    w.set(
      mitteX + klemme((blickX - mitteX) * 0.25, -2, 2),
      sitz.kopf.y + gezeigt.hoehe * groesse + 0.6 * pf.steht,
      sitz.kopf.z - gezeigt.naehe * groesse + 4.6 * pf.steht,
    );
    ausweichen = zieh(ausweichen, platzFuerArm(w), 6, dt);
    w.x += ausweichen + pf.kopfSeit;
    if (gezeigt.liegen > 0.001) {
      v.set(mitteX, sitz.liegen.y, sitz.liegen.z);
      w.lerp(v, gezeigt.liegen);
    }
    // Beim Jagen schaut es seiner Hand nach: So verrät der Blick, wo sie hinwill.
    blickort.copy(name === 'jagt' && handAn ? handort : blickziel);
    if (pflicht.laeuft) {
      zumLeib(blickort);
      blickort.lerp(v.set(pf.schauX, pf.schauY, pf.schauZ), pf.schau);
    }
    kopf.aktualisieren(dt, blickort, w, gezeigt, hub);

    const { unten: kragen, mitte: halsmitte } = sitz.hals;
    halsAnfang.set(mitteX, kragen.y + hub, kragen.z);
    halsZwei.set(mitteX, halsmitte.y - gezeigt.liegen * 1.6 * groesse, halsmitte.z);
    kopf.punkt(halsDrei, 0, -1.6, -4.2);
    kopf.punkt(halsEnde, 0, -0.7, -1.3);
    // Der liegende Hals bleibt über der Tischplatte.
    halsDrei.y = Math.max(halsDrei.y, 1.7 * groesse);
    hals.punkte.forEach((p, i) => bezier(p, halsAnfang, halsZwei, halsDrei, halsEnde, i / (HALS_GELENKE - 1)));
    hals.legen(hilfe.v.set(1, 0, 0));

    const unruhe = Math.sin(zeit * (name === 'misstrauisch' ? 9 : 1.7)) + 2.4 * pf.unruhe * Math.sin(pflicht.uhr * 14);
    const schulterX = sitz.schulter.x * (1 - 0.18 * pf.steht);
    schulter.set(mitteX + schulterX, sitz.schulter.y + hub, sitz.schulter.z);
    stelleGreifhand();
    greifarm.aktualisieren(dt, schulter, rechts, unruhe);
    schulter.set(mitteX - schulterX, sitz.schulter.y + hub, sitz.schulter.z);
    stelleNebenhand();
    nebenarm.aktualisieren(dt, schulter, links, unruhe);

    zeichen?.aktualisieren(
      dt,
      arena ? v.copy(greifarm.greifpunkt).applyMatrix4(leib.matrix) : greifarm.greifpunkt,
      handort,
      handAn ? (handAngaben.boden ?? null) : null,
      klemme(handAngaben.anlauf ?? 0, 0, 1),
    );
    knopf?.aktualisieren(dt);
    lampe?.aktualisieren(dt, nebenarm.greifpunkt, kopf.blickpunkt);
    blasen.aktualisieren(
      dt,
      gezeigt.liegen > 0.8,
      name === 'verliebt' && !pflicht.fort,
      kopf.nasenloch(nase),
      kopf.scheitel(scheitel),
      atem * 0.5 + 0.5,
    );
  }

  /**
   * Ein Gerät, das mitten hineinkommt. Kopf und Hände ziehen ihren Zielen nach; wo sie gerade sind, hängt also am
   * Weg dorthin. Den spielt es im Zeitraffer ab, statt vom Sitz aus hinterherzufliegen.
   */
  function steigeEin(p: PflichtAngaben): void {
    // Zuerst: Sonst riefe `pflicht` unten wieder hierher, für jede 2,5 s einmal.
    gelaufen = true;
    kopf.beginnen(v.set(sitz.mitte, sitz.kopf.y, sitz.kopf.z), blickziel);
    const seit = Math.min(p.seit, 600), ab = Math.max(0, seit - 2.5);
    if (ab === 0) for (let i = 0; i < 30; i++) aktualisieren(1 / 30);
    alien.pflicht({ ...p, seit: ab });
    pflicht.sofort();
    const n = Math.ceil((seit - ab) * 30);
    for (let i = 0; i < n; i++) aktualisieren((seit - ab) / n);
    alien.pflicht({ ...p, seit });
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
      if (pflicht.fort) return;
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
      handAngaben = angaben ?? {};
      greifarm.neigung = angaben?.neigung ?? 0;
    },
    zweite(ziel, griff, angaben) {
      zweitAn = ziel !== null && gueltig(ziel) && !pflicht.fort;
      if (!ziel || !zweitAn) return;
      nachInnen(zweitort, ziel);
      zweitGriff = Number.isFinite(griff) ? klemme(griff, 0, 1) : 0;
      zweitAngaben = angaben ?? {};
    },
    welle(ort, radius) {
      if (zeichen && gueltig(ort) && !pflicht.fort) zeichen.welle(nachInnen(v, ort), radius);
    },
    verliere(boden) {
      if (knopf && Number.isFinite(boden)) knopf.fallen(greifarm.taschenort(v).applyMatrix4(leib.matrix), boden);
    },
    blenden(anteil) {
      kopf.blende = Number.isFinite(anteil) ? klemme(anteil, 0, 1) : 0;
      geblendet = kopf.blende > 0;
    },
    halten(objekt) {
      if (objekt && pflicht.fort) return;
      greifarm.halten(objekt);
    },
    pflicht(angaben) {
      if (!arena) return;
      if (!gelaufen && angaben && angaben.seit > 0) return steigeEin(angaben);
      pflicht.setze(angaben);
      if (!pflicht.fort) return;
      greifarm.halten(null);
      greifarm.neigung = 0;
      handAn = zweitAn = false;
    },
    stimmung(neu) {
      const s = stimmungAus(neu);
      if (s === name) return;
      name = s;
      bild = BILDER[s];
      seitStimmung = 0;
    },
    lampe(an) {
      if (lampe) lampe.an = an;
    },
    tageslicht(anteil) {
      const nacht = 1 - klemme(anteil, 0, 1);
      umrissstoff.color.copy(farbe(FARBE.tinte)).lerp(NACHTLINIE, nacht);
      uniformen.uEigenlicht.value = 1 + (NACHTLICHT - 1) * nacht;
    },
    aktualisieren,
    entsorgen() {
      greifarm.halten(null);
      lampe?.entsorgen();
      nebenraum?.entsorgen();
      blasen.entsorgen();
      geometrie.dispose();
      if (umrissgeometrie !== geometrie) umrissgeometrie.dispose();
      farbstoff.dispose();
      umrissstoff.dispose();
      verlauf.dispose();
      skelett.dispose();
      gruppe.removeFromParent();
      gruppe.clear();
    },
  };

  // Beim ersten Bild liegt es noch unter der Tischkante und taucht dann auf.
  kopf.beginnen(new Vector3(sitz.mitte, sitz.beginn.y, sitz.beginn.z), blickziel);
  aktualisieren(0);
  gelaufen = false;
  return alien;
}
