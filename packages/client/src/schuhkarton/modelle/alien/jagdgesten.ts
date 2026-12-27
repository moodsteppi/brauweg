/**
 * Die Handbewegungen der Fangjagd: schweben, zugreifen, daneben greifen, tragen, ins Glas werfen, Dinge hochheben und wegwehen.
 *
 * Eine Reihe gibt es nicht: Es läuft immer genau eine, und eine neue löst die alte ab. Der Server sagt, was geschieht; jede Geste mit fester Dauer nimmt
 * deshalb `seit` entgegen und steigt dort ein, statt bei schlechter Verbindung hinterherzulaufen.
 *
 * Die Zeiten sind die der Spielregeln. Wer sie dort ändert, gibt sie als `dauer` mit.
 */
import { Vector3, type Object3D } from 'three';

import type { Alien, HandAngaben, Punkt } from '../alien';
import type { Handform } from './arm';
import { klemme, mische, stufe } from './netz';
import { SITZ_ARENA } from './sitz';

export type Jagdgeste = 'greifen' | 'tragen' | 'heben' | 'wehen' | 'fehlgriff';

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
  /** Leer zugepackt: Die Hand schüttelt sich. */
  fehlgriff(p: Punkt, a?: Zeitangaben): void;
  /** Hält `objekt` und schwebt; wohin, sagt danach `fuehren`. Das Gehaltene zappelt um den Anteil `zappeln`. */
  tragen(objekt: Object3D, zappeln?: number): void;
  /** Vom Tragen aus: über das Glas, loslassen, das Gehaltene fällt auf den Boden des Glases. */
  einwerfen(glas: Punkt, a?: Zeitangaben & { rand?: number; beiEinwurf?: () => void }): void;
  /** Hält ein Ding an seiner Oberkante, `hoehe` über der Fläche; wohin, sagt danach `fuehren`. Das Ding stellt die Szene selbst dorthin. */
  heben(hoehe: number): void;
  /** Wischt mit der flachen Hand über `p` hinweg in Richtung `nach`; dabei geht eine Druckwelle los. */
  wehen(p: Punkt, nach: { x: number; z: number }, a?: Zeitangaben): void;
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

interface Lauf {
  name: Jagdgeste;
  t: number;
  /** Je Bild; `false` beendet die Geste, die Hand schwebt dann weiter. */
  bild: (t: number, dt: number) => boolean;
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

export function baueJagdgesten(alien: Pick<Alien, 'hand' | 'halten' | 'welle'>): Jagdgesten {
  let lauf: Lauf | null = null;
  let last: Object3D | null = null;
  let zappeln = 0;
  let zeit = 0;
  /** Wo die Hand zuletzt war und über welcher Fläche. */
  const ort = new Vector3(SITZ_ARENA.blick.x, SCHWEBEN, SITZ_ARENA.blick.z);
  const flaeche = new Vector3(SITZ_ARENA.blick.x, 0, SITZ_ARENA.blick.z);
  let fuehrt = false;

  const v = new Vector3();
  const zahl = (x: number | undefined, ersatz: number) => (x !== undefined && Number.isFinite(x) ? x : ersatz);
  const schwebt = (y: number, hoch = SCHWEBEN) => Math.min(HOECHSTENS, y + hoch);
  const zeige = (griff: number, form: Handform = 'greifen', mehr: Partial<HandAngaben> = {}) =>
    alien.hand(ort, griff, { form, boden: flaeche.y, ...mehr });

  function starte(neu: Lauf, seit: number | undefined): void {
    fuehrt = false;
    neu.t = Math.max(0, zahl(seit, 0));
    lauf = neu;
  }

  function lasse(): void {
    if (!last) return;
    last = null;
    alien.halten(null);
  }

  /** Anlauf und Zustoß. Liefert den Anteil des Anlaufs. */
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

    heben(hoehe) {
      lasse();
      starte({ name: 'heben', t: 0, bild: () => {
        ort.y = schwebt(flaeche.y, hoehe);
        // Schwer: Die Hand zittert ein wenig mit, die Finger stehen weit um die Kante.
        zeige(0.45, 'greifen', { neigung: 0.05 * Math.sin(zeit * 5.2) });
        return true;
      } }, 0);
    },

    wehen(p, nach, { dauer = 0.5, seit } = {}) {
      lasse();
      const l = Math.hypot(nach.x, nach.z) || 1, x = nach.x / l, z = nach.z / l;
      alien.welle(p, 2.4);
      starte({
        name: 'wehen', t: 0,
        bild(t) {
          const s = stufe(0, dauer * 0.6, t), hoch = stufe(dauer * 0.5, dauer, t);
          flaeche.set(p.x, p.y, p.z);
          ort.set(p.x + x * mische(-1.2, 2.2, s), mische(p.y + 1.1, schwebt(p.y), hoch), p.z + z * mische(-1.2, 2.2, s));
          zeige(0, 'flach', { tempo: 24 });
          return t < dauer;
        },
      }, seit);
    },

    abbrechen() {
      lauf = null;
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
