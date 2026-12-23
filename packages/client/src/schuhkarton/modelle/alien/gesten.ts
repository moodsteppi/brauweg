/**
 * Fertige Handbewegungen auf der Schnittstelle des Aliens: tippen, heben,
 * tragen, abstellen, Becher stülpen, Haus kippen.
 *
 * Die Gesten benutzen nur `hand()` und `halten()` — wer die Hand lieber selbst
 * führt (Finger am Handy, Lagen vom Server), braucht diese Datei nicht. Sie
 * lassen sich aneinanderhängen: `g.heben(sofa).abstellen(platz).dann(…)`.
 */
import { Box3, Vector3, type Object3D } from 'three';

import type { Alien, Punkt } from '../alien';
import type { Handform } from './arm';
import { stufe } from './netz';

interface Schritt {
  dauer: number;
  /** Wird beim ersten Bild des Schritts gerufen. */
  anfang?: () => void;
  lauf?: (t: number) => void;
}

export interface KippAngaben {
  /** Oberkante der Wand, an der die Hand drückt. */
  kante: Punkt;
  /** Untere Hauskante, um die sich alles dreht. */
  drehpunkt: Punkt;
  /** Bogenmaß um die z-Achse; + hebt die rechte Seite (größeres x). */
  winkel: number;
  dauer?: number;
  /** Je Bild der aktuelle Winkel — das Haus dreht der Aufrufer. */
  beiWinkel: (winkel: number) => void;
}

export interface Gesten {
  tippen(p: Punkt): Gesten;
  heben(objekt: Object3D): Gesten;
  tragen(p: Punkt, dauer?: number): Gesten;
  /** `p` ist die Stelle, auf der die Unterseite stehen soll. */
  abstellen(p: Punkt): Gesten;
  stuelpen(becher: Object3D, p: Punkt): Gesten;
  kippen(a: KippAngaben): Gesten;
  ruhe(): Gesten;
  dann(was: () => void): Gesten;
  /** Alles vergessen, Gehaltenes loslassen, Hand zurück auf den Tisch. */
  abbrechen(): void;
  readonly laeuft: boolean;
  aktualisieren(dt: number): void;
}

export function baueGesten(alien: Pick<Alien, 'hand' | 'halten'>): Gesten {
  const reihe: Schritt[] = [];
  let zeit = 0;
  const ort = new Vector3(15, 3, 9);
  const von = new Vector3();
  let griff = 0;
  let form: Handform = 'greifen';
  let neigung = 0;
  /** Abstand Greifstelle — Unterseite des gehaltenen Objekts. */
  let unterkante = 0;

  const zeige = () => alien.hand(ort, griff, { form, neigung });
  const fahre = (dauer: number, ziel: () => Vector3): Schritt => {
    const nach = new Vector3();
    return {
      dauer,
      anfang() {
        von.copy(ort);
        nach.copy(ziel());
      },
      lauf: (t) => void ort.lerpVectors(von, nach, stufe(0, 1, t)),
    };
  };
  const warte = (dauer: number, anfang?: () => void): Schritt => ({ dauer, anfang });
  const punkt = (p: Punkt, hoch = 0) => new Vector3(p.x, p.y + hoch, p.z);

  const greifstelle = (objekt: Object3D) => {
    objekt.updateWorldMatrix(true, true);
    const k = new Box3().setFromObject(objekt);
    const m = k.getCenter(new Vector3());
    const tief = Math.min(0.5, (k.max.y - k.min.y) * 0.4);
    m.y = k.max.y - tief;
    return { stelle: m, unten: m.y - k.min.y };
  };

  const g: Gesten = {
    tippen(p) {
      reihe.push(
        warte(0, () => {
          form = 'tippen';
          griff = 0.4;
        }),
        fahre(0.4, () => punkt(p, 1.3)),
        fahre(0.12, () => punkt(p)),
        warte(0.16),
        fahre(0.22, () => punkt(p, 1.3)),
        warte(0, () => {
          form = 'greifen';
          griff = 0;
        }),
      );
      return g;
    },
    heben(objekt) {
      reihe.push(
        warte(0, () => {
          form = 'greifen';
          griff = 0;
        }),
        fahre(0.5, () => greifstelle(objekt).stelle.add(new Vector3(0, 1.8, 0))),
        // Ziel erst hier bestimmen: Bis dahin kann sich ein Mensch bewegt haben.
        fahre(0.3, () => greifstelle(objekt).stelle),
        warte(0.14),
        warte(0.16, () => {
          unterkante = greifstelle(objekt).unten;
          griff = 1;
          alien.halten(objekt);
        }),
        fahre(0.5, () => ort.clone().add(new Vector3(0, 2.8, 0))),
      );
      return g;
    },
    tragen(p, dauer = 0.7) {
      reihe.push(fahre(dauer, () => punkt(p)));
      return g;
    },
    abstellen(p) {
      reihe.push(
        fahre(0.6, () => punkt(p, unterkante + 1.4)),
        fahre(0.4, () => punkt(p, unterkante)),
        // Kurz stehen: Die Hand läuft weich nach und soll erst ankommen,
        // sonst fiele das Objekt aus der Luft.
        warte(0.4),
        warte(0.16, () => {
          griff = 0;
          alien.halten(null);
        }),
        fahre(0.35, () => punkt(p, unterkante + 2.2)),
      );
      return g;
    },
    stuelpen(becher, p) {
      g.heben(becher);
      reihe.push(
        {
          ...fahre(0.55, () => punkt(p, unterkante + 2.6)),
        },
        // Ausholen mit schräg gehaltenem Becher, dann in einem Zug herunter.
        { dauer: 0.25, lauf: (t) => void (neigung = 0.5 * t) },
        { dauer: 0.12, lauf: (t) => void (neigung = 0.5 * (1 - t)) },
        fahre(0.16, () => punkt(p, unterkante)),
        warte(0.45, () => void (neigung = 0)),
        warte(0.2, () => {
          griff = 0;
          alien.halten(null);
        }),
        fahre(0.4, () => punkt(p, unterkante + 2.4)),
      );
      return g;
    },
    kippen(a) {
      const dx = a.kante.x - a.drehpunkt.x;
      const dy = a.kante.y - a.drehpunkt.y;
      const kante = (w: number) =>
        new Vector3(
          a.drehpunkt.x + dx * Math.cos(w) - dy * Math.sin(w),
          a.drehpunkt.y + dx * Math.sin(w) + dy * Math.cos(w),
          a.kante.z,
        );
      const dauer = a.dauer ?? 1.1;
      const dreh = (von0: number, bis: number, d: number): Schritt => ({
        dauer: d,
        lauf(t) {
          const w = von0 + (bis - von0) * stufe(0, 1, t);
          ort.copy(kante(w));
          a.beiWinkel(w);
        },
      });
      reihe.push(
        warte(0, () => {
          form = 'flach';
          griff = 0;
        }),
        fahre(0.5, () => kante(0).add(new Vector3(0, 1.4, 0))),
        fahre(0.25, () => kante(0)),
        warte(0.2),
        dreh(0, a.winkel, dauer),
        warte(0.45),
        dreh(a.winkel, 0, dauer * 0.8),
        fahre(0.3, () => kante(0).add(new Vector3(0, 1.6, 0))),
        warte(0, () => void (form = 'greifen')),
      );
      return g;
    },
    ruhe() {
      g.dann(() => alien.hand(null, 0));
      return g;
    },
    dann(was) {
      reihe.push({ dauer: -1, anfang: was });
      return g;
    },
    abbrechen() {
      reihe.length = 0;
      zeit = 0;
      griff = 0;
      neigung = 0;
      form = 'greifen';
      alien.halten(null);
      alien.hand(null, 0);
    },
    get laeuft() {
      return reihe.length > 0;
    },
    aktualisieren(dt) {
      let rest = Math.max(0, dt);
      let bewegt = false;
      while (reihe.length > 0) {
        const s = reihe[0]!;
        if (zeit === 0) s.anfang?.();
        // `abbrechen()` aus einem `dann(…)` heraus leert die Reihe.
        if (reihe[0] !== s) continue;
        if (s.dauer >= 0) bewegt = true;
        const uebrig = Math.max(0, s.dauer) - zeit;
        if (rest < uebrig) {
          zeit += rest;
          s.lauf?.(zeit / s.dauer);
          // Ein Bild mit dt 0 darf den Anfang nicht doppelt auslösen.
          if (zeit === 0) zeit = 1e-9;
          break;
        }
        rest -= uebrig;
        s.lauf?.(1);
        reihe.shift();
        zeit = 0;
        if (s.dauer < 0) {
          // Der Aufrufer hat in `dann` das Wort; danach nicht überschreiben.
          bewegt = false;
          continue;
        }
        zeige();
      }
      if (bewegt && reihe.length > 0) zeige();
    },
  };
  return g;
}
