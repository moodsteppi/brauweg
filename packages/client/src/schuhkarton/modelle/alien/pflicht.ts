/**
 * Die Pflicht: Etwas im Haus ist kaputt, und das Alien geht es reparieren. Es läuft zu seiner Station (`geht`), steht dort mit dem Rücken zum
 * Zimmer und werkelt (`weg`), dann fährt der Kopf herum und der Körper hinterher (`kommt`). Für die Menschen ist das die Zeit, in der
 * niemand hinschaut; deshalb muss von hinten zu sehen sein, dass es beschäftigt ist und wann es sich umdreht.
 *
 * Hier stehen nur Haltungen als Funktion der Zeit; gelaufen wird in koerperweg.ts, gezeichnet in alien.ts.
 */
import type { Vector3 } from 'three';

import { STATIONEN } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { PflichtStufe, SpielArt, WaffenArt } from '@brauweg/schuhkarton-kern/jagd/typen';
import { istWaffenspiel } from '@brauweg/schuhkarton-kern/jagd/werte';
import { winkelIn } from '@brauweg/schuhkarton-kern/jagd/garagenplan';

import type { Handform } from './arm';
import { klemme, stufe } from './netz';

export interface PflichtAngaben {
  stufe: PflichtStufe;
  /** Was kaputt ist. */
  spiel: SpielArt;
}

/** Dorthin schaut es beim Werkeln: Kasten, Schrank und Regal stehen an der hinteren Wand, Zeile und Kommode rechts; Lampe, Tonnen, Tellerbord und Katze stehen schräg dazu neben einer Tür, der Fernseher vorn, und in der Garage steht es vor dem Raumschiff. */
const SCHAUT: Record<SpielArt, number> = {
  kabel: Math.PI, socken: Math.PI, kessel: Math.PI / 2, suppe: Math.PI / 2, fliege: 2.27, rohr: Math.PI / 2, muell: -2.6, katze: 0.65, teller: -2.42, buecher: Math.PI, lampe: Math.PI / 2, schalter: Math.PI, fernseher: 0, motor: winkelIn(-0.464), wanne: 0, heizung: 0, planet: 0,
  // Vor den Ausgängen: die Mauer hinten, das Fenster rechts, das Gitter links, die Luke schräg vorn, das Klo vorn, Abfluss und Rolltor hinten in der Garage; am gegrabenen Gang steht es draußen und schaut zum Haus.
  magnet: Math.PI, schaum: Math.PI, netz: Math.PI, frost: Math.PI / 2, pfropfen: winkelIn(Math.PI / 2), nagler: -0.62, schweiss: -Math.PI / 2, schwerkraft: 0, harpune: 0, kaugummi: winkelIn(Math.PI / 2),
  // Im Wildgarten: schräg hinüber zum Kobel, geradeaus zur Hecke und am Steg vorbei zum Damm. Der Filter hängt an der Südwand vom Terrarienraum.
  harz: 0.87, dornen: 0, biber: -1.2, algen: 0, faden: 0,
};
/**
 * So hält es eine Waffe: der Griff in der Rechten, der Lauf in der Linken. `ruck`: Stöße je Sekunde, 0 bei einem Strahl. `zielt`: So weit wandern beide Hände zusammen
 * nach rechts und nach oben, damit man von weitem sieht, was es dort tut: über die Scheibe fahren, von Ecke zu Ecke springen, der Naht folgen.
 */
const HAELT: Record<WaffenArt, { ruck: number; zielt: (t: number) => readonly [number, number] }> = {
  magnet: { ruck: 0.7, zielt: (t) => [0.65 * Math.sin(t * 2.2), 0.1] },
  frost: { ruck: 0, zielt: (t) => [0.85 * Math.sin(t * 1.5), 0.75 + 0.2 * Math.cos(t * 0.8)] },
  nagler: { ruck: 1.6, zielt: (t) => [[-0.5, 0.5, 0.5, -0.5][Math.floor(t * 1.6) % 4]!, -0.45] },
  schweiss: { ruck: 0, zielt: (t) => [-0.8 + 1.6 * ((t * 0.3) % 1), -0.2 + 0.15 * Math.sin(t * 3)] },
  schaum: { ruck: 1.9, zielt: (t) => [[0, -0.7, 0.6, -0.3, 0.8][Math.floor(t * 1.9) % 5]!, [0.3, 0, 0.1, -0.35, -0.3][Math.floor(t * 1.9) % 5]!] },
  netz: { ruck: 0.9, zielt: (t) => [0.4 * Math.sign(Math.sin(t * 2.83)), 0.95] },
  pfropfen: { ruck: 1.1, zielt: (t) => [0.6 * Math.cos(t * 1.4), 0.5 * Math.sin(t * 1.4)] },
  schwerkraft: { ruck: 0.5, zielt: (t) => [0.3 * Math.sin(t * 1.1), -0.5 + 0.35 * Math.sin(t * 2.3)] },
  harpune: { ruck: 1.1, zielt: (t) => [[0.5, -0.55, 0][Math.floor(t * 0.8) % 3]!, -0.15] },
  // Es wippt im Takt, in dem die Blase wächst: langsam hinauf, und dann ruckt es.
  kaugummi: { ruck: 0.6, zielt: (t) => [-0.35 + 0.2 * Math.sin(t * 1.3), 0.35 + 0.75 * ((t * 0.6) % 1)] },
  // Der Kobel hängt hoch. Von Fuge zu Fuge, und dazwischen lauert es, wo das Eichhörnchen gerade ist.
  harz: { ruck: 1.3, zielt: (t) => [[-0.4, 0, 0.45, 0][Math.floor(t * 1.3) % 4]!, [2.1, 2.5, 2.1, 1.75][Math.floor(t * 1.3) % 4]!] },
  dornen: { ruck: 0.7, zielt: (t) => [-0.8 + 1.6 * Math.min(1, ((t * 0.7) % 1) * 1.3), [-0.4, 0, 0.35][Math.floor(t * 0.7) % 3]!] },
  // Der Filter hängt hoch. Es geht mit der Blase hinauf und ruckt, wenn sie oben ist.
  // Stich für Stich von einer Seite auf die andere.
  faden: { ruck: 1.4, zielt: (t) => [[-0.5, 0.45, -0.3, 0.55, 0][Math.floor(t * 1.4) % 5]!, [0.3, 0.1, -0.35, 0.35, 0.55][Math.floor(t * 1.4) % 5]!] },
  algen: { ruck: 0.7, zielt: (t) => [[-0.35, 0.3, 0][Math.floor(t * 0.7) % 3]!, 0.6 + 0.8 * ((t * 0.7) % 1)] },
  biber: { ruck: 0.8, zielt: (t) => [0.15 * Math.sin(t * 2.4), -0.8 + 0.18 * (Math.floor(t * 0.8) % 4)] },
};
export const station = (spiel: SpielArt): { ort: { x: number; z: number }; winkel: number } => ({ ort: STATIONEN[spiel], winkel: SCHAUT[spiel] });

/** Fliegt vor seiner Nase herum, im Raum des Körpers (Blick nach −z). */
function fliege(aus: Vector3, t: number): Vector3 {
  return aus.set(1.9 * Math.sin(t * 1.7) + 0.5 * Math.sin(t * 5.3), 8 + 1.1 * Math.sin(t * 2.3), -3.8 + 0.7 * Math.cos(t * 1.9));
}

/** Eine Hand bei der Arbeit: Ort und Fingerrichtung im Raum des Körpers. `seite` −1 oder +1. */
export function werkle(spiel: SpielArt, t: number, seite: 1 | -1, ort: Vector3, richtung: Vector3): { griff: number; form: Handform } {
  if (istWaffenspiel(spiel)) {
    // Beide Hände an der Waffe (ANSCHLAG in jagd/modelle/waffen.ts); ein Strahl zittert, ein Schuss stößt zurück.
    const { zielt, ruck } = HAELT[spiel], [quer, hoch] = zielt(t), stoss = ruck > 0 ? Math.exp(-((t * ruck) % 1) * 7) * 0.45 : 0.05 * Math.sin(t * 37);
    if (seite > 0) ort.set(0.75 + quer, 4.75 + hoch, -2.7 + stoss); else ort.set(-0.55 + quer, 4.6 + hoch, -4.1 + stoss * 0.8);
    richtung.set(seite > 0 ? -0.25 : 0.4, 0.15, -1).normalize();
    return { griff: 1, form: 'greifen' };
  }
  const fest = (x: number, y: number, z: number): void => { ort.set(seite * x, y, z); };
  richtung.set(-0.15 * seite, -0.45, -1).normalize();
  switch (spiel) {
    case 'kabel': {
      // Beide Hände drehen gegeneinander am Kasten; alle paar Sekunden zwickt es, und sie fahren zurück.
      const zuckt = Math.exp(-((t % 2.6) * 5));
      fest(1.5 + 0.35 * Math.sin(t * 7 + seite) + 1.1 * zuckt, 5.9 + 0.9 * seite * Math.sin(t * 7) + 1.2 * zuckt, -3.2 + 2 * zuckt);
      return { griff: 0.75 - 0.75 * zuckt, form: 'greifen' };
    }
    case 'kessel': {
      if (seite < 0) { fest(1.9, 5.9, -2.8); return { griff: 0.4, form: 'greifen' }; }
      // Die rechte Hand hebt an und gießt, setzt ab, hebt an.
      const giesst = stufe(-0.3, 0.6, Math.sin(t * 1.9));
      fest(1.9 - 0.6 * giesst, 6.1 + 2 * giesst, -3);
      return { griff: 0.9, form: 'greifen' };
    }
    case 'suppe':
      if (seite < 0) { fest(2, 5.9, -2.7); return { griff: 0, form: 'flach' }; }
      fest(1.1 + 1.1 * Math.cos(t * 5), 6.5, -3.1 + 0.75 * Math.sin(t * 5));
      richtung.set(0, -1, -0.25).normalize();
      return { griff: 1, form: 'greifen' };
    case 'socken': {
      // Abwechselnd in den Korb und mit einer Socke vor die Augen.
      const hoch = stufe(-0.5, 0.5, seite * Math.sin(t * 2.4));
      fest(1.2 - 0.4 * hoch, 2 + 4.6 * hoch, -3.1 + 0.4 * hoch);
      return { griff: 0.4 + 0.6 * hoch, form: 'greifen' };
    }
    case 'fliege': {
      if (seite < 0) { fest(2.6, 4.2, -1.6); return { griff: 0, form: 'flach' }; }
      const schnappt = klemme(Math.sin(t * 3.1) * 3 - 1.6, 0, 1);
      fliege(ort, t - 0.18);
      ort.y -= 0.9;
      richtung.set(0.05, 0.75, -0.65).normalize();
      return { griff: schnappt, form: 'greifen' };
    }
    case 'rohr': {
      // Unter der Spüle: Die Linke hält das Rohr fest, die Rechte zieht mit der Zange an und holt neu aus.
      if (seite < 0) { fest(0.9, 3.5, -3.1); return { griff: 1, form: 'greifen' }; }
      const v = (t % 1.3) / 1.3, w = 1 - 1.5 * (v < 0.7 ? v / 0.7 : (1 - v) / 0.3);
      ort.set(0.4 + 2.1 * Math.cos(w), 3.7 + 2.1 * Math.sin(w), -3);
      return { griff: 1, form: 'faust' };
    }
    case 'muell': {
      // Abwechselnd unten in den Haufen und in hohem Bogen zur Seite.
      const wirft = stufe(-0.4, 0.4, seite * Math.sin(t * 3.4));
      fest(0.5 + 2.4 * wirft, 3 + 2.8 * wirft, -3.2 + 0.5 * wirft);
      return { griff: 1 - wirft, form: 'greifen' };
    }
    case 'katze': {
      // Die Linke hält die Schleuder weit nach vorn, die Rechte zieht auf und lässt los.
      if (seite < 0) { ort.set(-0.3, 4.7, -4); return { griff: 1, form: 'faust' }; }
      const v = t % 1.7, zieht = v < 1.2 ? stufe(0, 1.1, v) : Math.max(0, 1 - (v - 1.2) / 0.08);
      ort.set(0.3 + 1.7 * zieht, 4.7 + 0.5 * zieht, -3.8 + 2.4 * zieht);
      return { griff: v < 1.2 ? 1 : 0, form: 'greifen' };
    }
    case 'teller': {
      // Beide Arme hoch und weit auseinander, und jede Hand quirlt einen Stab.
      const w = t * 9 + seite;
      fest(3.3 + 0.45 * Math.cos(w), 8 + 0.8 * Math.sin(t * 2.2 + 1.5 * seite), -1.5 + 0.45 * Math.sin(w));
      richtung.set(0.1 * seite, 0.9, -0.4).normalize();
      return { griff: 0.9, form: 'greifen' };
    }
    case 'buecher':
      // Mit beiden Händen nebeneinander den Korb hin und her, unter das, was als Nächstes fällt.
      ort.set(1.1 * seite + 1.7 * Math.sin(t * 2.1), 4.4 + 0.3 * Math.sin(t * 6.3), -3.3);
      richtung.set(0, 0.2, -1).normalize();
      return { griff: 0.15, form: 'flach' };
    case 'schalter': {
      // Die Linke stützt sich an die Wand, die Rechte legt einen Hebel nach dem anderen um.
      richtung.set(0, 0.1, -1).normalize();
      if (seite < 0) { fest(2.6, 7.4, -3.4); return { griff: 0.1, form: 'flach' }; }
      const v = t % 0.7, kippt = stufe(0.2, 0.32, v) - stufe(0.45, 0.65, v);
      fest(-0.6 + 0.9 * (Math.floor(t / 0.7) % 4), 5.6 + 0.9 * kippt, -2.9 - 0.7 * Math.max(kippt, stufe(0.1, 0.2, v) - stufe(0.6, 0.7, v)));
      return { griff: 0.6, form: 'faust' };
    }
    case 'lampe': {
      // Die Linke leuchtet, die Rechte drückt eine Sicherung nach der anderen hinein.
      if (seite < 0) { fest(2.8 - 0.5 * Math.sin(t * 1.4), 6.2, -2.6); return { griff: 1, form: 'faust' }; }
      const v = t % 0.9, drueckt = stufe(0.35, 0.5, v) - stufe(0.6, 0.8, v);
      fest(0.4 + 0.8 * (Math.floor(t / 0.9) % 3), 5 + 0.8 * (1 - drueckt), -2.5 - 1.4 * drueckt);
      return { griff: 0.5, form: 'faust' };
    }
    case 'fernseher': {
      // Der Knopf sitzt links von ihm: Die Linke holt aus und drückt, die Rechte hält sich am Gerät fest.
      if (seite > 0) { fest(2.4, 7.2, -3.3); return { griff: 0.2, form: 'flach' }; }
      const v = t % 1.1, drueckt = stufe(0.3, 0.42, v) - stufe(0.6, 0.85, v);
      ort.set(-2.7, 3.9, -2.3 - 0.9 * drueckt);
      return { griff: 0.9, form: 'faust' };
    }
    case 'motor': {
      // Die Rechte lauert vor einem Stecker, reißt ihn heraus und wartet vor dem nächsten; die Linke hält sich die Funken vom Gesicht.
      if (seite < 0) { fest(1.7, 7.6 + 0.3 * Math.sin(t * 5), -2.4); return { griff: 0.1, form: 'flach' }; }
      const v = t % 1.4, zieht = stufe(0.75, 0.88, v) - stufe(1.1, 1.35, v);
      ort.set(-1.5 + 0.75 * (Math.floor(t / 1.4) % 5) + 0.05 * Math.sin(t * 31) * (1 - zieht), 5.4 + 1.1 * zieht, -3.4 + 1.7 * zieht);
      return { griff: v > 0.6 && v < 1.2 ? 1 : 0.3, form: 'greifen' };
    }
    case 'wanne': {
      // An jedem Rad eine Hand, und immer nur eine davon dreht.
      const n = Math.floor(t / 0.9), v = t % 0.9, dran = (n * 5) % 3 === 0 ? -1 : 1, dreht = seite === dran ? stufe(0.15, 0.5, v) - stufe(0.6, 0.85, v) : 0;
      richtung.set(-0.1 * seite, 0.15, -1).normalize();
      ort.set(seite * (1.6 + 0.5 * dreht), 5.6 - 0.7 * dreht, -3.5);
      return { griff: 0.85, form: 'greifen' };
    }
    case 'heizung': {
      // Die Rechte greift ein Handrad nach dem anderen und kurbelt es ein Stück herum, die Linke klopft derweil an ein Rohr und horcht, ob es schon still ist.
      if (seite < 0) { const v = t % 1.15, klopft = stufe(0.05, 0.12, v) - stufe(0.14, 0.3, v) + stufe(0.34, 0.41, v) - stufe(0.43, 0.6, v); richtung.set(0.1, 0.25, -1).normalize(); fest(2.1, 7, -3.1 - 0.5 * klopft); return { griff: 0.9, form: 'faust' }; }
      const n = Math.floor(t / 1.1), v = t % 1.1, packt = stufe(0.1, 0.25, v) - stufe(0.85, 1.05, v), w = 2.4 * stufe(0.25, 0.8, v);
      richtung.set(0, 0.05, -1).normalize();
      ort.set(1.1 * ((n % 3) - 0.6) + 0.55 * Math.sin(w), 4.4 + 0.55 * Math.cos(w), -3 - 0.5 * packt);
      return { griff: 0.25 + 0.7 * packt, form: 'greifen' };
    }
    case 'planet': {
      // Beide Hände am Zeitring: Sie ziehen ihn gegen den Uhrzeigersinn herum.
      const w = -t * 2.6 + (seite > 0 ? 0 : Math.PI);
      richtung.set(0, 0, -1);
      ort.set(1.5 * Math.cos(w), 4.4 - 1.5 * Math.sin(w), -3.4);
      return { griff: 0.9, form: 'greifen' };
    }
  }
}

/** So weit wiegt der Rumpf mit (m): Von hinten verdeckt er die Hände, und an ihm sieht man, dass sie zu tun haben. */
const WIEGT: Record<SpielArt, { weit: number; tempo: number }> = {
  kabel: { weit: 0.16, tempo: 7 }, kessel: { weit: 0.3, tempo: 1.9 }, suppe: { weit: 0.24, tempo: 5 }, socken: { weit: 0.4, tempo: 2.4 }, fliege: { weit: 0.55, tempo: 1.7 },
  rohr: { weit: 0.34, tempo: 4.83 }, muell: { weit: 0.45, tempo: 3.4 }, katze: { weit: 0.3, tempo: 3.7 }, teller: { weit: 0.36, tempo: 2.2 }, buecher: { weit: 0.7, tempo: 2.1 }, lampe: { weit: 0.34, tempo: 1.4 }, schalter: { weit: 0.3, tempo: 4.5 }, fernseher: { weit: 0.2, tempo: 2.8 }, motor: { weit: 0.26, tempo: 2.2 }, wanne: { weit: 0.3, tempo: 2.6 }, heizung: { weit: 0.38, tempo: 2.9 }, planet: { weit: 0.3, tempo: 2.6 },
  algen: { weit: 0.24, tempo: 2 }, faden: { weit: 0.22, tempo: 2.8 }, magnet: { weit: 0.26, tempo: 2.4 }, frost: { weit: 0.4, tempo: 1.6 }, nagler: { weit: 0.22, tempo: 3.2 }, schweiss: { weit: 0.3, tempo: 1.3 }, schaum: { weit: 0.3, tempo: 3.8 }, netz: { weit: 0.24, tempo: 1.8 }, pfropfen: { weit: 0.28, tempo: 2.4 }, schwerkraft: { weit: 0.4, tempo: 1.1 }, harpune: { weit: 0.24, tempo: 2.1 }, kaugummi: { weit: 0.26, tempo: 1.9 }, harz: { weit: 0.24, tempo: 2.6 }, dornen: { weit: 0.4, tempo: 1.5 }, biber: { weit: 0.3, tempo: 2 },
};
export const wiegt = (spiel: SpielArt, t: number): number => WIEGT[spiel].weit * Math.sin(t * WIEGT[spiel].tempo);

/** Wohin es dabei schaut, im Raum des Körpers. */
export function arbeitsblick(spiel: SpielArt, t: number, aus: Vector3): Vector3 {
  switch (spiel) {
    case 'fliege': return fliege(aus, t);
    case 'rohr': return aus.set(0.6 * Math.sin(t * 1.3), 3.6, -4);
    case 'muell': return aus.set(2.2 * Math.sin(t * 3.4), 4.2, -4);
    case 'katze': return aus.set(0.4 * Math.sin(t * 0.9), 3.4, -7);
    // Von einem Teller zum anderen und wieder zurück.
    case 'teller': return aus.set(2.4 * Math.sin(t * 2.2), 9.4, -3.6);
    case 'buecher': return aus.set(1.9 * Math.sin(t * 2.1 + 0.4), 8 + 1.6 * Math.cos(t * 4.2), -4);
    case 'lampe': return aus.set(1.6 * Math.sin(t * 1.4), 5.4, -4);
    case 'schalter': return aus.set(1.4 * Math.sin(t * 2.2), 6, -4);
    // Es bleibt doch am Film hängen und schielt nur zum Knopf.
    case 'fernseher': return aus.set(-1.2 + 1.4 * Math.sin(t * 1.1), 5 + 0.6 * Math.sin(t * 1.1), -4);
    case 'motor': return aus.set(1.4 * Math.sin(t * 0.9), 5.2 + 0.3 * Math.sin(t * 2.7), -4);
    // Von einem Rad zum anderen, und dazwischen auf das Wasser am Boden.
    case 'wanne': return aus.set(1.6 * Math.sin(t * 1.9), 4.6 + 0.9 * Math.sin(t * 0.8), -4);
    // An den Rohren entlang und wieder zurück: Steht es schon überall gleich hoch?
    case 'heizung': return aus.set(1.7 * Math.sin(t * 1.4), 5.9 + 0.4 * Math.sin(t * 2.8), -4);
    // Es sieht den beiden Erden zu.
    case 'planet': return aus.set(0.6 * Math.sin(t * 1.2), 4.4 + 0.3 * Math.sin(t * 2.1), -4);
    // Dorthin, wohin es schießt: in den Boden, unter die Decke, sonst geradeaus.
    case 'nagler': return aus.set(0.3 * Math.sin(t * 1.9), 1.2, -3.1);
    case 'schwerkraft': return aus.set(0.3 * Math.sin(t * 1.9), 1.4, -4.4);
    case 'netz': return aus.set(0.4 * Math.sin(t * 1.5), 8.6, -4.4);
    case 'frost': return aus.set(0.9 * Math.sin(t * 1.6), 6.4, -4.4);
    case 'kaugummi': return aus.set(0.3 * Math.sin(t * 1.3), 7.6, -4.4);
    case 'harpune': return aus.set(0.4 * Math.sin(t * 1.7), 2.6 + 0.5 * Math.abs(Math.sin(t * 3.2)), -4.6);
    case 'harz': return aus.set(0.3 * Math.sin(t * 2.1), 9.4, -4.4);
    case 'dornen': return aus.set(1.1 * Math.sin(t * 1.5), 2.6, -4.6);
    case 'faden': return aus.set(0.6 * Math.sin(t * 1.9), 3.8 + 0.5 * Math.cos(t * 1.9), -4.4);
    case 'algen': return aus.set(0.5 * Math.sin(t * 1.5), 7.4 + 0.5 * Math.sin(t * 2.2), -4.4);
    case 'biber': return aus.set(0.2 * Math.sin(t * 1.7), 1.6, -4.4);
    case 'magnet': case 'schweiss': case 'schaum': case 'pfropfen': return aus.set(0.4 * Math.sin(t * 1.7), 3, -4.6);
  }
  return aus.set(0.5 * Math.sin(t * 1.3), spiel === 'socken' ? 4.4 + 1.2 * Math.sin(t * 2.4) : 5.6, -4.2);
}
