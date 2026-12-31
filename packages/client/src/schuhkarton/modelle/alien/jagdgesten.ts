/**
 * Die Handbewegungen der Fangjagd: schweben, zugreifen, daneben greifen, tragen, in den Schuhkarton werfen, Dinge hochheben, wegwehen und mit der Faust
 * auf den Boden hauen.
 *
 * Eine Reihe gibt es nicht: Es läuft immer genau eine, und eine neue löst die alte ab. Der Server sagt, was geschieht; jede Geste mit fester Dauer nimmt
 * deshalb `seit` entgegen und steigt dort ein, statt bei schlechter Verbindung hinterherzulaufen.
 *
 * Die Zeiten sind die der Spielregeln. Wer sie dort ändert, gibt sie als `dauer` mit.
 *
 * Damit die Hand nie springt, sagt eine Geste nur, wie weit sie neben und über der Stelle ist, über die sie gerade geführt wird (`fuehren`). Jede beginnt dort, wo die
 * Hand eben war, und lässt sie dort los, wo sie schwebt. Zieht der Spieler währenddessen weiter, geht die Geste mit.
 */
import { Vector3, type Object3D } from 'three';

import { Feder } from '../../gleiten';
import type { Alien, HandAngaben, Punkt } from '../alien';
import { strampeln } from '../strampeln';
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
  /**
   * Die Hand ist über der Stelle `p` auf der obersten Fläche. Jedes Bild rufen, auch während einer Geste. `takt`: So viel des Takts, in dem das Gehaltene strampelt,
   * ist um, 0 bis 1.
   */
  fuehren(p: Punkt, takt?: number): void;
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
  /** Was auch läuft, ist vorbei: Gehaltenes loslassen und weiter schweben. */
  loslassen(): void;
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
/** So lange liegt sie danach auf dem Boden, ehe sie wieder steigt, und so lange steigt sie. Kurz: Der Spieler darf schon weiter, und dann schleifte sie am Boden mit. */
const LIEGEN = 0.09, STEIGT = 0.26;
/** So straff zieht der Arm die Hand dorthin, wo sie sein soll (je Sekunde), und so straff, wenn die Faust fällt. Sonst immer gleich: Mit jedem Wechsel holte sie auf einen Schlag nach, was ihr eben noch fehlte. */
const ZUG = 30, HIEB = 90;
/** So straff geht sie von selbst wieder ins Schweben über. */
const SCHWEBT = 15;
/** So weit (m) langt sie höchstens noch zu dem Platz im Schuhkarton hinüber, ehe sie loslässt. */
const UEBER = 0.9;
/** Das Zustoßen am Ende des Anlaufs, gleich lang bei kurzem und langem Anlauf. */
const STOSS = 0.15;
/** So lange (s) braucht sie bis über ihr Ziel mindestens, wenn der Anlauf das zulässt. */
const HINUEBER = 0.17;

/** Ein Riss an der Hand: wie lange sie davon schwankt, wie schnell, wie weit zur Seite und hinauf, wie schräg, und wie weit die Finger aufgehen. */
const RISS = { dauer: 0.7, takt: 24, weit: 0.55, hoch: 0.35, neigung: 0.6, offen: 0.35 } as const;

/** Holt das Gehaltene aus, sinkt sie ein wenig mit; streckt es sich, zieht es sie zur Seite und hinauf. So viel (m) und so schräg. */
const STRAMPELT = { sinkt: 0.12, hoch: 0.22, neigung: 0.34 } as const;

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
  let zappeln = 0, takt = 0;
  // Nicht −∞: Der Sinus davon ist keine Zahl, und die Hand wäre weg.
  let gerissen = -9;
  let zeit = 0;
  /** Wo die Hand zuletzt war und über welcher Stelle. */
  const ort = new Vector3(27, schweben, 34);
  const flaeche = new Vector3(27, 0, 34);
  let fuehrt = false;
  /** Bringt die Hand ins Schweben zurück, wo immer eine Geste sie ließ. */
  const federn = [new Feder(), new Feder(), new Feder()] as const;

  const v = new Vector3();
  const zahl = (x: number | undefined, ersatz: number) => (x !== undefined && Number.isFinite(x) ? x : ersatz);
  const schwebt = (y: number, hoch = schweben) => Math.min(HOECHSTENS, y + hoch);
  const zeige = (griff: number, form: Handform = 'greifen', mehr: Partial<HandAngaben> = {}) =>
    alien.hand(ort, griff, { form, boden: flaeche.y, tempo: ZUG, ...mehr });
  /** So weit neben und über der Stelle, über die sie geführt wird. */
  const setze = (x: number, y: number, z: number): void => { ort.set(flaeche.x + x, flaeche.y + y, flaeche.z + z); };
  /** Der Abstand, bei dem eine Geste beginnt. */
  const abstand = (): Vector3 => ort.clone().sub(flaeche);
  /** Schwebt auf diesen Abstand zu, `y` über der Fläche. */
  function schwebe(dt: number, x: number, y: number, z: number): void {
    setze(federn[0].bild(x, dt, SCHWEBT), federn[1].bild(schwebt(flaeche.y, y) - flaeche.y, dt, SCHWEBT), federn[2].bild(z, dt, SCHWEBT));
  }

  function starte(neu: Lauf, seit: number | undefined): void {
    neu.t = Math.max(0, zahl(seit, 0));
    lauf = neu;
    ab();
  }
  /** Ab hier federt sie von dort, wo sie jetzt ist. */
  function ab(): void {
    v.copy(ort).sub(flaeche);
    federn.forEach((f, i) => { f.neu(); f.wert = v.getComponent(i); });
  }

  function lasse(): void {
    if (!last) return;
    last = null;
    alien.halten(null);
  }

  /** Anlauf und Zustoß. Liefert den Anteil des Anlaufs. */
  function stosse(t: number, dauer: number, von: Vector3, tief: number, hoch: number): number {
    const los = Math.max(dauer * 0.4, dauer - STOSS);
    const anlauf = klemme(t / los, 0, 1);
    // Erst über das Ziel und ein Stück höher, wie ein Ausholen; dann in einem Zug hinunter.
    const oben = schwebt(flaeche.y, hoch + 0.5) - flaeche.y;
    const s = stufe(0, 0.75, anlauf);
    // Zur Seite darf sie sich länger Zeit lassen: War sie noch unterwegs, schösse sie im kürzesten Anlauf sonst hinüber.
    const hin = stufe(0, Math.max(0.75 * los, Math.min(HINUEBER, dauer * 0.85)), t);
    const runter = klemme((t - los) / Math.max(0.01, dauer - los), 0, 1) ** 1.6;
    setze(mische(von.x, 0, hin), mische(mische(von.y, oben, s), tief, runter), mische(von.z, 0, hin));
    return anlauf;
  }

  const g: Jagdgesten = {
    fuehren(p, um = 0) {
      const erst = !fuehrt;
      takt = um;
      flaeche.set(p.x, p.y, p.z);
      fuehrt = true;
      // Kommt sie von nirgendwo, schwebt sie sofort dort.
      if (erst && !lauf) { setze(seitlich, schwebt(p.y) - p.y, naeher); ab(); }
    },

    greifen(p, { dauer = 0.45, seit, beiZugriff } = {}) {
      lasse();
      flaeche.set(p.x, p.y, p.z);
      const von = abstand();
      const zu = einmal(dauer, () => beiZugriff?.());
      starte({
        name: 'greifen', t: 0,
        bild(t) {
          const anlauf = stosse(t, dauer, von, FASSEN, schweben);
          const griff = 0.25 * (1 - anlauf) + stufe(dauer - 0.03, dauer + 0.07, t);
          zeige(griff, 'greifen', { anlauf });
          zu(t);
          return t < dauer + 0.5;
        },
      }, seit);
    },

    fehlgriff(p, { seit, dauer = 1.2 } = {}) {
      lasse();
      flaeche.set(p.x, p.y, p.z);
      const von = abstand();
      starte({
        name: 'fehlgriff', t: 0,
        bild(t) {
          const hoch = stufe(0.12, 0.42, t);
          const klingt = stufe(0.2, 0.34, t) * stufe(dauer - 0.1, dauer * 0.55, t);
          setze(
            mische(von.x, seitlich, hoch) + Math.sin(t * 34) * 0.42 * klingt,
            mische(mische(von.y, FASSEN, stufe(0, 0.1, t)), schwebt(flaeche.y) - flaeche.y, hoch),
            mische(von.z, naeher, hoch),
          );
          // Die Finger schnappen zu, bleiben kurz leer geschlossen und gehen beim Schütteln wieder auf.
          zeige(1 - 0.9 * stufe(0.45, 0.8, t));
          return t < dauer;
        },
      }, seit);
    },

    tragen(objekt, wieviel = 1) {
      zappeln = klemme(zahl(wieviel, 1), 0, 1);
      starte({ name: 'tragen', t: 0, bild: (_t, dt) => {
        // Hat der Server sie inzwischen losgelassen, ist hier nichts mehr zu tragen.
        if (!last) return false;
        schwebe(dt, 0, TRAGEN, 0);
        // Reißt es an ihr, wirft es die Hand hin und her, und die Finger geben nach.
        const seit = zeit - gerissen, k = seit < RISS.dauer ? (1 - seit / RISS.dauer) ** 1.5 : 0, w = Math.sin(seit * RISS.takt) * k;
        const { holtAus, ruck } = strampeln(takt);
        ort.x += w * RISS.weit; ort.y += Math.abs(w) * RISS.hoch + zappeln * (ruck * STRAMPELT.hoch - holtAus * STRAMPELT.sinkt);
        zeige(1 - RISS.offen * k, 'greifen', { neigung: zappelt(zeit) * (1 - 0.6 * holtAus) + zappeln * (ruck - 0.4 * holtAus) * STRAMPELT.neigung + w * RISS.neigung });
        return true;
      } }, 0);
      if (last !== objekt) alien.halten(objekt);
      last = objekt;
    },

    reissen() { gerissen = zeit; },

    einwerfen(platz, { dauer = 0.16, seit, rand = 4.1, beiEinwurf } = {}) {
      const von = ort.clone();
      // Fällt er weiter weg hinein, wirft sie ihn das letzte Stück, statt selbst hinüberzuschießen.
      const ueber = v.set(platz.x - von.x, 0, platz.z - von.z).clampLength(0, UEBER).clone();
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
          // Zum Platz hin, loslassen, und gleich wieder dorthin, wohin sie geführt wird.
          const s = stufe(0, dauer * 0.8, t), weg = stufe(dauer * 0.8, dauer + 0.42, t);
          ort.set(
            mische(von.x + ueber.x * s, flaeche.x + seitlich, weg),
            mische(mische(von.y, schwebt(platz.y + rand, 1.5), s), schwebt(flaeche.y), weg),
            mische(von.z + ueber.z * s, flaeche.z + naeher, weg),
          );
          zeige(t < dauer ? 1 : 0, 'greifen', { neigung: t < dauer ? zappelt(zeit) : 0 });
          auf(t);
          if (t >= dauer && !liegt && ding && eltern.ist && ding.parent === eltern.ist) {
            tempo += 24 * dt;
            start.y -= tempo * dt;
            const zu = 1 - Math.exp(-14 * dt);
            start.x += (platz.x - start.x) * zu;
            start.z += (platz.z - start.z) * zu;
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
      starte({ name: 'heben', t: 0, bild: (_t, dt) => {
        schwebe(dt, seitlich, hoehe, naeher);
        // Schwer: Die Hand zittert ein wenig mit, die Finger stehen weit um die Kante.
        zeige(0.45, 'greifen', { neigung: 0.05 * Math.sin(zeit * 5.2) });
        return true;
      } }, 0);
    },

    wehen(p, nach, { dauer = 0.5, seit } = {}) {
      lasse();
      const l = Math.hypot(nach.x, nach.z) || 1, x = nach.x / l, z = nach.z / l, von = ort.clone();
      alien.welle(p, 2.4);
      starte({
        name: 'wehen', t: 0,
        bild(t) {
          // Von dort, wo sie zugepackt hat, über die Stelle hinweg, und im selben Zug hinauf und dorthin, wohin sie geführt wird.
          const s = 2.4 * stufe(0, dauer * 0.6, t), weg = stufe(dauer * 0.25, dauer * 1.1, t);
          ort.set(
            mische(von.x + x * s, flaeche.x + seitlich, weg),
            mische(mische(von.y, p.y + 1.1, stufe(0, 0.1, t)), schwebt(flaeche.y), weg),
            mische(von.z + z * s, flaeche.z + naeher, weg),
          );
          zeige(0.2 * weg, weg < 0.4 ? 'flach' : 'greifen');
          return t < dauer * 1.1;
        },
      }, seit);
    },

    werfen(nach, { dauer = 0.45, seit } = {}) {
      lasse();
      const von = abstand(), l = Math.hypot(nach.x, nach.z) || 1, x = nach.x / l, z = nach.z / l;
      starte({
        name: 'werfen', t: 0,
        bild(t) {
          // Weit hinaus und dabei hinauf, dann sinkt sie von selbst zurück.
          const s = stufe(0, dauer * 0.4, t) * stufe(dauer * 1.2, dauer * 0.5, t), zu = stufe(0, dauer * 1.2, t);
          setze(mische(von.x, seitlich, zu) + x * 2.8 * s, mische(von.y, schwebt(flaeche.y) - flaeche.y, zu) + 1.1 * s, mische(von.z, naeher, zu) + z * 2.8 * s);
          zeige(1 - stufe(0, 0.08, t), t > dauer * 0.2 && t < dauer * 0.9 ? 'flach' : 'greifen');
          return t < dauer * 1.2;
        },
      }, seit);
    },

    schlagen(p, { dauer, umkreis, seit, beiAufschlag }) {
      lasse();
      flaeche.set(p.x, p.y, p.z);
      const von = abstand(), los = Math.max(dauer * 0.55, dauer - NIEDER);
      const auf = einmal(dauer, () => beiAufschlag?.());
      starte({
        name: 'schlagen', t: 0,
        bild(t) {
          const anlauf = klemme(t / dauer, 0, 1), hoch = stufe(0, 0.8, t / los), nieder = klemme((t - los) / (dauer - los), 0, 1) ** 2, wieder = stufe(dauer + LIEGEN, dauer + LIEGEN + STEIGT, t);
          const oben = Math.min(HOECHSTENS + 1, flaeche.y + ausholen) - flaeche.y;
          setze(mische(mische(von.x, 0, hoch), seitlich, wieder), mische(mische(mische(von.y, oben, hoch), 0, nieder), schwebt(flaeche.y) - flaeche.y, wieder), mische(mische(von.z, 0, hoch), naeher, wieder));
          zeige(1 - 0.8 * wieder, wieder < 0.5 ? 'faust' : 'greifen', {
            anlauf, tempo: t < los || t > dauer + LIEGEN ? ZUG : HIEB, wucht: t < los ? -hoch : 1 - wieder,
            // Unten angekommen, hat der Schatten gesagt, was er sagen sollte.
            ...(t < dauer ? { gefahr: umkreis } : {}),
          });
          auf(t);
          return t < dauer + LIEGEN + STEIGT;
        },
      }, seit);
    },

    loslassen() {
      lauf = null;
      lasse();
      ab();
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
        ab();
        return;
      }
      if (!fuehrt) return;
      schwebe(dt, seitlich, schweben, naeher);
      zeige(0.2);
    },
  };

  function zappelt(t: number): number {
    return zappeln * (0.26 * Math.sin(t * 13) + 0.12 * Math.sin(t * 21 + 1));
  }

  return g;
}
