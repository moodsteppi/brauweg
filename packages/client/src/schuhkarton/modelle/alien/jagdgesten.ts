/**
 * Die Handbewegungen der Fangjagd: schweben, zugreifen, daneben greifen, tragen, in den Schuhkarton werfen, Dinge hochheben, wegwehen und mit der Faust
 * auf den Boden hauen.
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

export type Jagdgeste = 'greifen' | 'tragen' | 'heben' | 'wehen' | 'fehlgriff' | 'werfen' | 'schlagen';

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
  /** Das Gehaltene reißt kräftig an der Hand. Zu sehen, solange getragen wird. */
  reissen(): void;
  /** Vom Tragen aus: über den Schuhkarton, `rand` hoch, loslassen; das Gehaltene fällt bei `platz` auf seinen Boden. */
  einwerfen(platz: Punkt, a?: Zeitangaben & { rand?: number; beiEinwurf?: () => void }): void;
  /** Hält ein Ding an seiner Oberkante, `hoehe` über der Fläche; wohin, sagt danach `fuehren`. Das Ding stellt die Szene selbst dorthin. */
  heben(hoehe: number): void;
  /** Wischt mit der flachen Hand über `p` hinweg in Richtung `nach`; dabei geht eine Druckwelle los. */
  wehen(p: Punkt, nach: { x: number; z: number }, a?: Zeitangaben): void;
  /** Losgelassen ist schon: Die Hand schwingt noch in diese Richtung aus, und die Finger springen auf. */
  werfen(nach: { x: number; z: number }, a?: Zeitangaben): void;
  /** Ausholen, und genau nach `dauer` kracht die Faust auf `p`; sie bleibt kurz liegen. `umkreis`: So weit wächst vorher ihr Schatten. */
  schlagen(p: Punkt, a: Zeitangaben & { dauer: number; umkreis: number; beiAufschlag?: () => void }): void;
  /** Alles beenden, Gehaltenes loslassen, den Arm hängen lassen. */
  abbrechen(): void;
  readonly laeuft: Jagdgeste | null;
  /** Vor `alien.aktualisieren` rufen. */
  aktualisieren(dt: number): void;
}

/**
 * So hoch schweben die Fingerkuppen über der Fläche. Seine eigenen Augen sehen schräg hinab, da stünde die Hand rechts über dem Finger des
 * Spielers; `x` und `z` rücken sie darunter. Beim Zustoß zählt allein das Ziel. `ausholen`: So hoch steigt die Faust vor dem Schlag; höher
 * geriete sie dicht vor die eigene Kamera.
 */
export interface Schweben { hoch: number; x: number; z: number; ausholen: number }
export const SCHWEBEN = { fuerMenschen: { hoch: 2.6, x: 0, z: 0, ausholen: 6.6 }, fuerSich: { hoch: 0.9, x: -0.7, z: 0.9, ausholen: 4.4 } } as const satisfies Record<string, Schweben>;
/** Dasselbe Maß beim Zufassen (Bauch eines Menschen) und beim Tragen. */
const FASSEN = 0.75;
const TRAGEN = 2.6;
/** Höher käme der Arm dem eigenen Gesicht zu nah. */
const HOECHSTENS = 9;
/** So lange braucht die Faust für den Weg hinunter. */
const NIEDER = 0.13;
/** So lange liegt sie danach auf dem Boden, ehe sie wieder steigt. */
const LIEGEN = 0.2;
/** Das Zustoßen am Ende des Anlaufs, gleich lang bei kurzem und langem Anlauf. */
const STOSS = 0.15;

/** Ein Riss an der Hand: wie lange sie davon schwankt, wie schnell, wie weit zur Seite und hinauf, wie schräg, und wie weit die Finger aufgehen. */
const RISS = { dauer: 0.7, takt: 24, weit: 0.55, hoch: 0.35, neigung: 0.6, offen: 0.35 } as const;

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

export function baueJagdgesten(alien: Pick<Alien, 'hand' | 'halten' | 'welle'>, { hoch: schweben, x: seitlich, z: naeher, ausholen }: Schweben = SCHWEBEN.fuerMenschen): Jagdgesten {
  let lauf: Lauf | null = null;
  let last: Object3D | null = null;
  let zappeln = 0;
  // Nicht −∞: Der Sinus davon ist keine Zahl, und die Hand wäre weg.
  let gerissen = -9;
  let zeit = 0;
  /** Wo die Hand zuletzt war und über welcher Fläche. */
  const ort = new Vector3(27, schweben, 34);
  const flaeche = new Vector3(27, 0, 34);
  let fuehrt = false;

  const v = new Vector3();
  const zahl = (x: number | undefined, ersatz: number) => (x !== undefined && Number.isFinite(x) ? x : ersatz);
  const schwebt = (y: number, hoch = schweben) => Math.min(HOECHSTENS, y + hoch);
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
      if (last) ort.set(p.x, schwebt(p.y, TRAGEN), p.z); else ort.set(p.x + seitlich, schwebt(p.y), p.z + naeher);
      fuehrt = true;
    },

    greifen(p, { dauer = 0.45, seit, beiZugriff } = {}) {
      lasse();
      const von = ort.clone(), ziel = new Vector3(p.x, p.y, p.z);
      const zu = einmal(dauer, () => beiZugriff?.());
      starte({
        name: 'greifen', t: 0,
        bild(t) {
          const anlauf = stosse(t, dauer, von, ziel, FASSEN, schweben);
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
            mische(mische(von.y, unten, stufe(0, 0.08, t)), schwebt(ziel.y), hoch),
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
        // Hat der Server sie inzwischen losgelassen, ist hier nichts mehr zu tragen.
        if (!last) return false;
        ort.y = Math.max(ort.y, schwebt(flaeche.y, TRAGEN));
        // Reißt es an ihr, wirft es die Hand hin und her, und die Finger geben nach.
        const seit = zeit - gerissen, k = seit < RISS.dauer ? (1 - seit / RISS.dauer) ** 1.5 : 0, w = Math.sin(seit * RISS.takt) * k;
        ort.x += w * RISS.weit; ort.y += Math.abs(w) * RISS.hoch;
        zeige(1 - RISS.offen * k, 'greifen', { neigung: zappelt(zeit) + w * RISS.neigung, tempo: k > 0 ? 30 : undefined });
        return true;
      } }, 0);
      if (last !== objekt) alien.halten(objekt);
      last = objekt;
    },

    reissen() { gerissen = zeit; },

    einwerfen(platz, { dauer = 0.16, seit, rand = 4.1, beiEinwurf } = {}) {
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
          flaeche.set(platz.x, platz.y, platz.z);
          ort.set(mische(von.x, platz.x, s), mische(von.y, schwebt(platz.y + rand, 1.5), s), mische(von.z, platz.z, s));
          zeige(t < dauer ? 1 : 0, 'greifen', { neigung: t < dauer ? zappelt(zeit) : 0, tempo: 18 });
          auf(t);
          if (t >= dauer && !liegt && ding && eltern.ist && ding.parent === eltern.ist) {
            tempo += 24 * dt;
            start.y -= tempo * dt;
            const weg = 1 - Math.exp(-14 * dt);
            start.x += (platz.x - start.x) * weg;
            start.z += (platz.z - start.z) * weg;
            if (start.y <= platz.y) {
              start.y = platz.y;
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

    werfen(nach, { dauer = 0.45, seit } = {}) {
      lasse();
      const von = ort.clone(), l = Math.hypot(nach.x, nach.z) || 1, x = nach.x / l, z = nach.z / l;
      starte({
        name: 'werfen', t: 0,
        bild(t) {
          // Weit hinaus und dabei hinauf, dann sinkt sie von selbst zurück.
          const s = stufe(0, dauer * 0.35, t) * (1 - 0.5 * stufe(dauer * 0.5, dauer, t)), weit = 2.8 * s;
          ort.set(von.x + x * weit, Math.min(HOECHSTENS, von.y + 1.1 * s), von.z + z * weit);
          zeige(1 - stufe(0, 0.08, t), s > 0.6 ? 'flach' : 'greifen', { tempo: 36 });
          return t < dauer;
        },
      }, seit);
    },

    schlagen(p, { dauer, umkreis, seit, beiAufschlag }) {
      lasse();
      const von = ort.clone(), ziel = new Vector3(p.x, p.y, p.z), los = Math.max(dauer * 0.55, dauer - NIEDER);
      const auf = einmal(dauer, () => beiAufschlag?.());
      starte({
        name: 'schlagen', t: 0,
        bild(t) {
          const anlauf = klemme(t / dauer, 0, 1), hoch = stufe(0, 0.8, t / los), nieder = klemme((t - los) / (dauer - los), 0, 1) ** 2, wieder = stufe(dauer + LIEGEN, dauer + LIEGEN + 0.3, t);
          flaeche.copy(ziel);
          const oben = Math.min(HOECHSTENS + 1, ziel.y + ausholen);
          ort.set(mische(von.x, ziel.x, hoch), mische(mische(mische(von.y, oben, hoch), ziel.y, nieder), schwebt(ziel.y), wieder), mische(von.z, ziel.z, hoch));
          zeige(1, 'faust', {
            anlauf, tempo: t < los ? 16 : 90, wucht: t < los ? -hoch : 1 - wieder,
            // Unten angekommen, hat der Schatten gesagt, was er sagen sollte.
            ...(t < dauer ? { gefahr: umkreis } : {}),
          });
          auf(t);
          return t < dauer + LIEGEN + 0.3;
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
