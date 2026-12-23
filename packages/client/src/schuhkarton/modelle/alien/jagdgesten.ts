/**
 * Die Handbewegungen der Fangjagd: schweben, zugreifen, daneben greifen, tragen, ins Glas werfen, klopfen,
 * Bauwerke abreißen, die Kiste schütteln und geblendet zurückzucken.
 *
 * Anders als die Gesten des alten Spiels (`gesten.ts`) gibt es hier keine Reihe: Es läuft immer genau eine, und
 * eine neue löst die alte ab. Der Server sagt, was geschieht; jede Geste nimmt deshalb `seit` entgegen und
 * steigt dort ein, statt bei schlechter Verbindung hinterherzulaufen.
 *
 * Die Zeiten sind die der Spielregeln (TEIL B). Wer sie dort ändert, gibt sie als `dauer` mit.
 */
import { Vector3, type Object3D } from 'three';

import type { Alien, HandAngaben, Punkt } from '../alien';
import { RAND_TIEF, type Handform } from './arm';
import { klemme, mische, stufe } from './netz';

export type Jagdgeste = 'greifen' | 'tragen' | 'klopfen' | 'abreissen' | 'schuetteln' | 'geblendet' | 'fehlgriff';

export interface Zeitangaben {
  /** So lange dauert der Abschnitt bis zum Ereignis, Sekunden. */
  dauer?: number;
  /** So viel davon ist schon vergangen. */
  seit?: number;
}

export interface Jagdgesten {
  /** Die Hand schwebt über der Stelle `p` auf der obersten Fläche. Jedes Bild rufen, solange keine Geste läuft. */
  fuehren(p: Punkt): void;
  /** Anlauf mit Schatten, dann Zupacken bei `dauer`. Die Hand bleibt unten, bis Tragen, Fehlgriff oder Führen folgt. */
  greifen(p: Punkt, a?: Zeitangaben & { beiZugriff?: () => void }): void;
  /** Leer zugepackt: Die Hand schüttelt sich, und aus dem Täschchen fällt ein Knopf. */
  fehlgriff(p: Punkt, a?: Zeitangaben): void;
  /** Hält `objekt` und schwebt; wohin, sagt danach `fuehren`. Das Gehaltene zappelt um den Anteil `zappeln`. */
  tragen(objekt: Object3D, zappeln?: number): void;
  /** Vom Tragen aus: über das Glas, loslassen, das Gehaltene fällt auf den Boden des Glases. */
  einwerfen(glas: Punkt, a?: Zeitangaben & { rand?: number; beiEinwurf?: () => void }): void;
  /** Mit den Knöcheln auf die Fläche; die Druckwelle geht beim Aufschlag los. */
  klopfen(p: Punkt, a?: Zeitangaben & { radius?: number; beiSchlag?: () => void }): void;
  /** Packt ein Bauwerk bei `p` und rüttelt, bis `fortschritt(1)` es abreißt oder `loslassen()` abbricht. */
  abreissen(p: Punkt, a?: { boden?: number; beiVersatz?: (x: number, z: number) => void; objekt?: Object3D }): void;
  fortschritt(anteil: number): void;
  loslassen(): void;
  /** Beide Hände auf den Rand: `dauer` Ankündigung, dann `wackeln` Sekunden. `beiVersatz` bewegt die Kiste. */
  schuetteln(a?: Zeitangaben & { wackeln?: number; beiVersatz?: (x: number) => void }): void;
  /** Augen zu, Hand zurück, Gehaltenes fällt sofort. */
  geblendet(a?: Zeitangaben): void;
  /** Alles beenden, Gehaltenes loslassen, Hand auf den Tisch. */
  abbrechen(): void;
  readonly laeuft: Jagdgeste | null;
  /** Vor `alien.aktualisieren` rufen. */
  aktualisieren(dt: number): void;
}

/** Fingerkuppen über der Fläche: schwebend, beim Zufassen (Bauch eines Menschen) und beim Tragen. */
const SCHWEBEN = 3.4;
const FASSEN = 0.75;
const TRAGEN = 2.6;
/** Höher käme der Arm dem eigenen Kinn zu nah. */
const HOECHSTENS = 10.2;
/** Das Zustoßen am Ende des Anlaufs, gleich lang bei kurzem und langem Anlauf. */
const STOSS = 0.15;
const KISTE = { breite: 5.5, y: 7.5 - RAND_TIEF, z: 12.175 } as const;

interface Lauf {
  name: Jagdgeste;
  t: number;
  /** Je Bild; `false` beendet die Geste, die Hand schwebt dann weiter. */
  bild: (t: number, dt: number) => boolean;
  /** Läuft immer, auch wenn eine andere Geste dazwischenkommt: Was verstellt wurde, geht zurück. */
  ende?: () => void;
}

/** Je Zeile einmal: ruft `was`, sobald die Zeit `wann` erreicht ist. */
function einmal(wann: number, was: () => void): (t: number) => void {
  let schon = false;
  return (t) => {
    if (schon || t < wann) return;
    schon = true;
    was();
  };
}

export function baueJagdgesten(
  alien: Pick<Alien, 'hand' | 'zweite' | 'halten' | 'welle' | 'verliere' | 'blenden'>,
  { mitte = 12, breite = KISTE.breite, y: randY = KISTE.y, z: randZ = KISTE.z }: { mitte?: number; breite?: number; y?: number; z?: number } = {},
): Jagdgesten {
  let lauf: Lauf | null = null;
  let last: Object3D | null = null;
  let zappeln = 0;
  let zeit = 0;
  /** Wo die Hand zuletzt war und über welcher Fläche. */
  const ort = new Vector3(mitte, SCHWEBEN, 9);
  const flaeche = new Vector3(mitte, 0, 9);
  let fuehrt = false;
  let fort = 0;
  let lose = false;

  const v = new Vector3();
  const zahl = (x: number | undefined, ersatz: number) => (x !== undefined && Number.isFinite(x) ? x : ersatz);
  const schwebt = (y: number, hoch = SCHWEBEN) => Math.min(HOECHSTENS, y + hoch);
  const zeige = (griff: number, form: Handform = 'greifen', mehr: Partial<HandAngaben> = {}) =>
    alien.hand(ort, griff, { form, boden: flaeche.y, ...mehr });

  function starte(neu: Lauf, seit: number | undefined): void {
    const alt = lauf;
    lauf = null;
    alt?.ende?.();
    fuehrt = false;
    neu.t = Math.max(0, zahl(seit, 0));
    lauf = neu;
  }

  function lasse(): void {
    if (!last) return;
    last = null;
    alien.halten(null);
  }

  /** Anlauf und Zustoß; für Greifen und Klopfen gleich. Liefert den Anteil des Anlaufs. */
  function stosse(t: number, dauer: number, von: Vector3, ziel: Vector3, tief: number, hoch: number): number {
    const los = Math.max(dauer * 0.4, dauer - STOSS);
    const anlauf = klemme(t / los, 0, 1);
    // Erst über das Ziel und ein Stück höher, wie ein Ausholen; dann in einem Zug hinunter.
    const oben = Math.min(HOECHSTENS, ziel.y + hoch + 0.5);
    const s = stufe(0, 0.75, anlauf);
    const runter = klemme((t - los) / Math.max(0.01, dauer - los), 0, 1) ** 1.6;
    ort.set(mische(von.x, ziel.x, s), mische(mische(von.y, oben, s), ziel.y + tief, runter), mische(von.z, ziel.z, s));
    flaeche.copy(ziel);
    return anlauf;
  }

  const g: Jagdgesten = {
    fuehren(p) {
      flaeche.set(p.x, p.y, p.z);
      ort.set(p.x, schwebt(p.y, last ? TRAGEN : SCHWEBEN), p.z);
      fuehrt = true;
    },

    greifen(p, { dauer = 0.45, seit, beiZugriff } = {}) {
      lasse();
      const von = ort.clone(), ziel = new Vector3(p.x, p.y, p.z);
      const zu = einmal(dauer, () => beiZugriff?.());
      starte({
        name: 'greifen', t: 0,
        bild(t) {
          const anlauf = stosse(t, dauer, von, ziel, FASSEN, SCHWEBEN);
          const griff = 0.25 * (1 - anlauf) + stufe(dauer - 0.03, dauer + 0.07, t);
          zeige(griff, 'greifen', { anlauf, tempo: t > dauer - STOSS ? 34 : 14 });
          zu(t);
          return t < dauer + 0.5;
        },
      }, seit);
    },

    fehlgriff(p, { seit, dauer = 1.2 } = {}) {
      lasse();
      const ziel = new Vector3(p.x, p.y, p.z);
      const von = ort.clone();
      const faellt = einmal(0.32, () => alien.verliere(ziel.y));
      starte({
        name: 'fehlgriff', t: 0,
        bild(t) {
          flaeche.copy(ziel);
          const unten = ziel.y + FASSEN;
          const hoch = stufe(0.16, 0.5, t);
          const klingt = stufe(0.2, 0.34, t) * stufe(dauer - 0.1, dauer * 0.55, t);
          ort.set(
            mische(von.x, ziel.x, stufe(0, 0.1, t)) + Math.sin(t * 34) * 0.42 * klingt,
            mische(mische(von.y, unten, stufe(0, 0.08, t)), schwebt(ziel.y, 2.7), hoch),
            mische(von.z, ziel.z, stufe(0, 0.1, t)),
          );
          // Die Finger schnappen zu, bleiben kurz leer geschlossen und gehen beim Schütteln wieder auf.
          zeige(1 - 0.9 * stufe(0.45, 0.8, t), 'greifen', { tempo: 26 });
          faellt(t);
          return t < dauer;
        },
      }, seit);
    },

    tragen(objekt, wieviel = 1) {
      zappeln = klemme(zahl(wieviel, 1), 0, 1);
      starte({ name: 'tragen', t: 0, bild: () => {
        // Hat der Server sie inzwischen befreit, ist hier nichts mehr zu tragen.
        if (!last) return false;
        ort.y = Math.max(ort.y, schwebt(flaeche.y, TRAGEN));
        zeige(1, 'greifen', { neigung: zappelt(zeit) });
        return true;
      } }, 0);
      if (last !== objekt) alien.halten(objekt);
      last = objekt;
    },

    einwerfen(glas, { dauer = 0.35, seit, rand = 2.2, beiEinwurf } = {}) {
      const von = ort.clone();
      const ding = last;
      const eltern = { ist: null as Object3D | null };
      const start = new Vector3();
      let tempo = 0;
      let liegt = ding === null;
      const auf = einmal(dauer, () => {
        lasse();
        if (ding) {
          eltern.ist = ding.parent;
          ding.getWorldPosition(start);
        }
        beiEinwurf?.();
      });
      starte({
        name: 'tragen', t: 0,
        bild(t, dt) {
          const s = stufe(0, dauer * 0.8, t);
          flaeche.set(glas.x, glas.y, glas.z);
          ort.set(mische(von.x, glas.x, s), mische(von.y, schwebt(glas.y + rand, 1.5), s), mische(von.z, glas.z, s));
          zeige(t < dauer ? 1 : 0, 'greifen', { neigung: t < dauer ? zappelt(zeit) : 0, tempo: 18 });
          auf(t);
          if (t >= dauer && !liegt && ding && eltern.ist && ding.parent === eltern.ist) {
            tempo += 24 * dt;
            start.y -= tempo * dt;
            const weg = 1 - Math.exp(-14 * dt);
            start.x += (glas.x - start.x) * weg;
            start.z += (glas.z - start.z) * weg;
            if (start.y <= glas.y) {
              start.y = glas.y;
              liegt = true;
            }
            ding.position.copy(eltern.ist.worldToLocal(v.copy(start)));
          }
          return t < dauer + 0.7;
        },
      }, seit);
    },

    klopfen(p, { dauer = 0.4, seit, radius = 2.5, beiSchlag } = {}) {
      lasse();
      const von = ort.clone(), ziel = new Vector3(p.x, p.y, p.z);
      const schlag = einmal(dauer, () => {
        alien.welle(ziel, radius);
        beiSchlag?.();
      });
      starte({
        name: 'klopfen', t: 0,
        bild(t) {
          const anlauf = stosse(t, dauer, von, ziel, 0.08, 2.4);
          // Nach dem Aufschlag prallt die Faust ein Stück zurück.
          if (t > dauer) ort.y += 1.3 * stufe(dauer + 0.08, dauer + 0.35, t);
          zeige(1, 'klopfen', { anlauf: t > dauer + 0.1 ? 0 : anlauf, tempo: t > dauer - STOSS && t < dauer + 0.1 ? 36 : 14 });
          schlag(t);
          return t < dauer + 0.45;
        },
      }, seit);
    },

    abreissen(p, { boden = 0, beiVersatz, objekt } = {}) {
      lasse();
      const von = ort.clone(), ziel = new Vector3(p.x, p.y, p.z);
      fort = 0;
      lose = false;
      let ab = -1, los = -1;
      starte({
        name: 'abreissen', t: 0,
        bild(t) {
          flaeche.set(ziel.x, boden, ziel.z);
          const da = stufe(0, 0.22, t);
          ort.lerpVectors(von, ziel, da);
          if (fort >= 1 && ab < 0 && !lose) {
            ab = t;
            beiVersatz?.(0, 0);
            if (objekt) {
              last = objekt;
              alien.halten(objekt);
            }
          }
          if (lose && los < 0 && ab < 0) {
            los = t;
            beiVersatz?.(0, 0);
          }
          if (ab >= 0) {
            // Der Ruck: nach oben und zu sich heran, dann lässt sie den Fang fallen.
            const r = stufe(0, 0.22, t - ab);
            ort.y = Math.min(HOECHSTENS, ort.y + 2.6 * r);
            ort.z += 0.9 * r;
            if (t - ab > 0.4) lasse();
            zeige(t - ab > 0.4 ? 0 : 1, 'greifen', { tempo: 24, neigung: 0.35 * r });
            return t - ab < 0.8;
          }
          if (los >= 0) {
            ort.y = Math.min(HOECHSTENS, ort.y + 1.6 * stufe(0, 0.3, t - los));
            zeige(0);
            return t - los < 0.35;
          }
          // Mit dem Fortschritt weiter und schneller: Man sieht der Hand an, wie viel noch hält.
          const weit = da * (0.12 + 0.36 * fort);
          const takt = t * (17 + 13 * fort);
          const [dx, dz] = [Math.sin(takt) * weit, Math.sin(takt * 0.63 + 1) * weit * 0.35];
          ort.x += dx;
          ort.z += dz;
          beiVersatz?.(dx, dz);
          zeige(da, 'greifen', { tempo: 30 });
          return true;
        },
        ende() {
          // Loslassen mitten im Rütteln: Das Bauwerk darf nicht schief stehen bleiben.
          if (ab < 0) beiVersatz?.(0, 0);
          if (objekt && last === objekt) lasse();
        },
      }, 0);
    },
    fortschritt(anteil) {
      fort = klemme(zahl(anteil, 0), 0, 1);
    },
    loslassen() {
      lose = true;
    },

    schuetteln({ dauer = 1.5, wackeln = 2, seit, beiVersatz } = {}) {
      lasse();
      const von = ort.clone();
      const links = new Vector3();
      starte({
        name: 'schuetteln', t: 0,
        bild(t) {
          // Erst über den Rand, dann klatschen beide Hände zugleich darauf: Das ist das Erste, was man unten sieht.
          const da = stufe(0, 0.42, t), drauf = klemme((t - 0.42) / 0.13, 0, 1) ** 2;
          // Ankündigung: erst hinlegen, dann mit wachsendem Zittern Kraft sammeln.
          const zittern = 0.09 * stufe(0.55, dauer, t) * Math.sin(t * 46);
          const an = stufe(dauer, dauer + 0.15, t) * stufe(dauer + wackeln, dauer + wackeln - 0.3, t);
          const x = zittern + an * 0.55 * Math.sin((t - dauer) * 15);
          ort.set(mische(von.x, mitte + breite, da) + x, mische(von.y, randY + 2.4, da) - 2.4 * drauf, mische(von.z, randZ, da));
          links.set(mitte - breite + x, ort.y, randZ);
          alien.hand(ort, 0, { form: 'rand', tempo: 26 });
          alien.zweite(links, 0, { form: 'rand', tempo: 26 });
          beiVersatz?.(drauf < 1 ? 0 : x);
          return t < dauer + wackeln;
        },
        ende() {
          beiVersatz?.(0);
          alien.zweite(null, 0);
          ort.set(mitte + breite, HOECHSTENS, 9);
          flaeche.set(ort.x, 0, 9);
        },
      }, seit);
    },

    geblendet({ dauer = 2.5, seit } = {}) {
      lasse();
      starte({
        name: 'geblendet', t: 0,
        bild(t) {
          alien.hand(null, 0);
          // Gut die Hälfte fest zu, dann blinzelt es dreimal, jedes Mal länger offen.
          const rest = klemme((t - dauer * 0.56) / (dauer * 0.44), 0, 1);
          const blinzelt = rest <= 0 ? 1 : 0.5 + 0.5 * Math.cos(rest * Math.PI * 6);
          alien.blenden(Math.max(0.02, blinzelt * (1 - 0.35 * rest)));
          return t < dauer;
        },
        ende() {
          alien.blenden(0);
        },
      }, seit);
    },

    abbrechen() {
      const alt = lauf;
      lauf = null;
      alt?.ende?.();
      lasse();
      fuehrt = false;
      alien.hand(null, 0);
    },

    get laeuft() {
      return lauf?.name ?? null;
    },

    aktualisieren(dtRoh) {
      const dt = Number.isFinite(dtRoh) ? klemme(dtRoh, 0, 0.25) : 0;
      zeit += dt;
      if (lauf) {
        const jetzt = lauf;
        jetzt.t += dt;
        const weiter = jetzt.bild(jetzt.t, dt);
        // Ein Rückruf darf die nächste Geste schon gestartet haben; dann gehört das Wort ihr.
        if (weiter || lauf !== jetzt) return;
        lauf = null;
        jetzt.ende?.();
        return;
      }
      if (fuehrt) zeige(0.2);
    },
  };

  function zappelt(t: number): number {
    return zappeln * (0.26 * Math.sin(t * 13) + 0.12 * Math.sin(t * 21 + 1));
  }

  return g;
}
