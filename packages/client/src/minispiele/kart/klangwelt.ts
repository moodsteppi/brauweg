/**
 * Hintergrund je Welt (08.12.2026): ein leises Rauschbett plus Einzelgeräusche
 * zu zufälligen Zeiten — Vögel am Burghof, Grillen und Eule bei Nacht, Wind
 * und Windspiel auf der Wolkeninsel, Wellen und Möwen in der Bucht, Tropfen,
 * Grollen und ferne Hämmer im Bergwerk. Läuft über den Sound-Regler, aber
 * deutlich unter dem Motor (`UMGEBUNG_ANTEIL`).
 */

import { amboss, type Besetzungsname } from './klangmusik';
import { rausch, rauschBett, ton, weg } from './klangweg';

interface Bett {
  filter: BiquadFilterType;
  frequenz: number;
  q: number;
  laut: number;
  /** Langsames An- und Abschwellen (Wellen, Böen): Frequenz in Hz und Tiefe. */
  wogen?: { hz: number; tiefe: number };
}

interface Weltklang {
  bett: Bett;
  /** Einzelgeräusche: Wie oft je Sekunde im Mittel, und was dann klingt. */
  ereignisse: { jeSekunde: number; spielen: () => void }[];
}

const um = (): AudioNode | null => weg.umgebung;

const vogel = (): void => {
  const n = 2 + Math.floor(Math.random() * 3);
  const grund = 2600 + Math.random() * 1400;
  for (let i = 0; i < n; i += 1) ton(grund, 0.07, 0.05, 'sine', i * 0.11, grund * 1.35, um());
};

const grillen = (): void => {
  const hz = 4300 + Math.random() * 500;
  for (let i = 0; i < 4; i += 1) ton(hz, 0.025, 0.03, 'sine', i * 0.045, undefined, um());
};

const eule = (): void => {
  ton(390, 0.35, 0.06, 'sine', 0, 360, um());
  ton(380, 0.55, 0.06, 'sine', 0.5, 340, um());
};

const windspiel = (): void => {
  const toene = [1568, 1760, 2093, 2349, 2637];
  for (let i = 0; i < 3; i += 1) ton(toene[Math.floor(Math.random() * toene.length)]!, 0.9, 0.03, 'sine', i * 0.13 + Math.random() * 0.05, undefined, um());
};

const moewe = (): void => {
  ton(1300, 0.22, 0.04, 'sawtooth', 0, 850, um());
  ton(1250, 0.26, 0.04, 'sawtooth', 0.28, 800, um());
};

const schiffsglocke = (): void => {
  for (const v of [0, 0.4]) {
    ton(880, 1.4, 0.04, 'sine', v, undefined, um());
    ton(880 * 2.76, 0.6, 0.012, 'sine', v, undefined, um());
  }
};

const tropfen = (): void => {
  const hz = 900 + Math.random() * 700;
  ton(hz, 0.05, 0.05, 'sine', 0, hz * 2, um());
  // Das Echo der Kaverne.
  ton(hz, 0.05, 0.015, 'sine', 0.19, hz * 2, um());
};

const grollen = (): void => rausch(2.2, 0.12, 'lowpass', 120, 0, 60, 1, um());

const hammer = (): void => {
  for (let i = 0; i < 3; i += 1) amboss(i * 0.55, 0.012, um());
};

const WELTEN: Record<Besetzungsname, Weltklang> = {
  burghof: { bett: { filter: 'lowpass', frequenz: 500, q: 0.5, laut: 0.06, wogen: { hz: 0.13, tiefe: 0.03 } }, ereignisse: [{ jeSekunde: 0.45, spielen: vogel }] },
  nacht: {
    bett: { filter: 'lowpass', frequenz: 380, q: 0.5, laut: 0.045 },
    ereignisse: [
      { jeSekunde: 1.4, spielen: grillen },
      { jeSekunde: 0.05, spielen: eule },
    ],
  },
  wolke: { bett: { filter: 'bandpass', frequenz: 700, q: 0.7, laut: 0.1, wogen: { hz: 0.09, tiefe: 0.06 } }, ereignisse: [{ jeSekunde: 0.12, spielen: windspiel }] },
  bucht: {
    bett: { filter: 'lowpass', frequenz: 650, q: 0.4, laut: 0.09, wogen: { hz: 0.11, tiefe: 0.07 } },
    ereignisse: [
      { jeSekunde: 0.08, spielen: moewe },
      { jeSekunde: 0.015, spielen: schiffsglocke },
    ],
  },
  berg: {
    bett: { filter: 'lowpass', frequenz: 160, q: 0.6, laut: 0.1 },
    ereignisse: [
      { jeSekunde: 0.6, spielen: tropfen },
      { jeSekunde: 0.03, spielen: grollen },
      { jeSekunde: 0.07, spielen: hammer },
    ],
  },
};

export class Umgebung {
  private bett: ReturnType<typeof rauschBett> = null;
  private wogen: OscillatorNode | null = null;
  private zuletzt = -1;

  constructor(readonly welt: Besetzungsname) {}

  get laeuft(): boolean {
    return this.bett !== null;
  }

  start(k: AudioContext): void {
    if (this.bett || !weg.umgebung) return;
    const w = WELTEN[this.welt].bett;
    this.bett = rauschBett(k, w.filter, w.frequenz, w.q, weg.umgebung);
    if (!this.bett) return;
    this.bett.laut.gain.setTargetAtTime(w.laut, k.currentTime, 0.8);
    if (w.wogen) {
      this.wogen = k.createOscillator();
      this.wogen.frequency.value = w.wogen.hz;
      const tiefe = k.createGain();
      tiefe.gain.value = w.wogen.tiefe;
      this.wogen.connect(tiefe).connect(this.bett.laut.gain);
      this.wogen.start();
    }
  }

  /** Jedes Bild: zufällige Einzelgeräusche, unabhängig von der Bildrate. */
  takt(sekunden: number, zufall: () => number = Math.random): void {
    if (!this.bett) return;
    const dt = this.zuletzt < 0 ? 0 : Math.min(0.25, Math.max(0, sekunden - this.zuletzt));
    this.zuletzt = sekunden;
    for (const e of WELTEN[this.welt].ereignisse) if (zufall() < e.jeSekunde * dt) e.spielen();
  }

  stop(): void {
    const k = weg.ktx;
    const t = k?.currentTime ?? 0;
    if (this.bett) {
      this.bett.laut.gain.setTargetAtTime(0, t, 0.2);
      try {
        this.bett.quelle.stop(t + 1);
      } catch {
        /* schon gestoppt */
      }
    }
    try {
      this.wogen?.stop(t + 1);
    } catch {
      /* schon gestoppt */
    }
    this.bett = null;
    this.wogen = null;
  }
}

/** Für die Hörprobe: die Einzelgeräusche einer Welt der Reihe nach. */
export const weltGeraeusche = (w: Besetzungsname): (() => void)[] => WELTEN[w].ereignisse.map((e) => e.spielen);
