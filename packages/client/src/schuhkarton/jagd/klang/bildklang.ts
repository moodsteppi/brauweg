/**
 * Was allein im Bild geschieht und deshalb von dort aus klingt: Füße, Hände, Rücken (gemeldet von modelle/mensch/tritte.ts) und die
 * Gartentüren. Worauf jemand tritt, sagt untergrund.ts, wie laut, das Tempo. Die Szene reicht nur durch.
 */
import { GARTENTUEREN, tormitte } from '@brauweg/schuhkarton-kern/jagd/grund';
import { gruenBei } from '@brauweg/schuhkarton-kern/jagd/gruen';
import type { Flaeche, Punkt3, Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';
import { MENSCH } from '@brauweg/schuhkarton-kern/jagd/werte';

import type { Tritt } from '../../modelle/mensch/tritte';
import type { Klangmelder } from '../klang';
import type { Klangname } from './rezepte';
import { griffBei, untergrundBei, type Boden } from './untergrund';

export interface Trittklang { name: Klangname; staerke: number }

/** Auch der langsamste Schritt ist noch zu hören: Man soll merken, dass man geht. */
const LEISESTENS = 0.14;
/** Hand und Knie beim Kriechen, eine Hand an der Kante, der Rücken nach dem Wurf: gemessen an einem Schritt im Rennen. */
const STREIFT = 0.35, KNIE = 0.4, GRIFF = 0.8, RUECKEN = 1.2;

/** 1 beim Rennen, beim Schleichen 10 dB weniger: Das hört sich halb so laut an. */
export const gangstaerke = (tempo: number): number => Math.min(1, Math.max(LEISESTENS, (tempo / MENSCH.tempo) ** 2));
/** Aufkommen nach einem Sprung: Aus größerer Höhe rumst es mehr. */
export const landestaerke = (hoehe: number): number => Math.min(1.5, 0.75 + 0.2 * Math.max(0, hoehe));

export const bodenAus = (s: Pick<Sicht, 'alien' | 'wanne'>, fest: readonly Flaeche[]): Boden => ({ fest, nass: s.alien.pannen.some((p) => p.spiel === 'rohr'), ueber: s.wanne.ueber });

export function klaengeZum(t: Tritt, o: Punkt3, boden: Boden): Trittklang[] {
  const schritt = (staerke: number): Trittklang => ({ name: `schritt_${untergrundBei(o, boden)}`, staerke });
  switch (t.art) {
    // Im Gras und im Laub streift man bei jedem Schritt etwas, das raschelt. Wer schleicht, streift nichts.
    case 'fuss': return [schritt(gangstaerke(t.tempo)), ...(t.tempo > MENSCH.leise && gruenBei(o) ? [{ name: 'versteck_laub' as const, staerke: STREIFT }] : [])];
    case 'knie': return [schritt(KNIE)];
    case 'griff': return [{ name: griffBei(o), staerke: GRIFF }];
    case 'zug': return [{ name: 'schwimmzug', staerke: 1 }];
    case 'ruecken': return [{ name: 'aufprall', staerke: 1 }, schritt(RUECKEN)];
  }
}

export class Bildklang {
  boden: Boden = { fest: [], nass: false };
  private tueren: readonly boolean[] | null = null;

  constructor(private readonly klinge: Klangmelder) {}

  /** `ort` in den Maßen der Regeln, `bildhoehe`: so hoch steht die Figur im Bild; unter dem Haus ist das nicht dasselbe. */
  readonly tritt = (t: Tritt, ort: Punkt3, bildhoehe: number): void => {
    for (const k of klaengeZum(t, ort, this.boden)) this.klinge(k.name, { x: ort.x, y: bildhoehe, z: ort.z }, k.staerke);
  };

  /** Je Bild: welche Gartentüren offen stehen sollen. Nach einem Schnitt stehen sie schon, wie sie stehen. */
  gartentueren(auf: readonly boolean[], frisch: boolean): void {
    const vorher = this.tueren;
    this.tueren = auf;
    if (frisch || !vorher) return;
    auf.forEach((a, i) => { if (a !== vorher[i]) this.klinge(a ? 'tuer_auf' : 'tuer_zu', { ...tormitte(GARTENTUEREN[i]!), y: 3 }); });
  }
}
