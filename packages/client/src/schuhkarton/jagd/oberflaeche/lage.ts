/**
 * Was die Anzeige zeigt, als schlichte Werte aus der Sicht gerechnet. Kein React, damit es sich ohne Bildschirm prüfen lässt.
 *
 * Alles hier ist gerundet: Zwanzigmal in der Sekunde kommt eine neue Sicht, gezeichnet wird nur, wenn sich davon etwas
 * Sichtbares geändert hat (useLage vergleicht den Text der Lage).
 */
import { useEffect, useRef, useState } from 'react';

import type { MenschId, MenschSicht, Phase, Punkt, Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';
import { GLASWERTE, KLOPFEN } from '@brauweg/schuhkarton-kern/jagd/werte';

import { hinweisAlien, hinweisMensch, imStartraum, type Hinweis, type Seit } from './hinweis';
import { wasTutTun, type Tat } from './tun';

const SCHRITT = 5;
const hundertstel = (w: number): number => Math.round(w * 100) / 100;

/**
 * Wohin es von hier aus geht, in Grad im Uhrzeigersinn, 0 = geradeaus (am Bildschirm: nach oben). `gier` ist die Blickrichtung
 * der Kamera, gezählt wie MenschSicht.winkel: 0 schaut nach +z.
 */
export function richtung(von: Punkt, nach: Punkt, gier: number): number {
  const dx = nach.x - von.x, dz = nach.z - von.z;
  const vorn = dx * Math.sin(gier) + dz * Math.cos(gier), rechts = -dx * Math.cos(gier) + dz * Math.sin(gier);
  return (Math.round((Math.atan2(rechts, vorn) * 180) / Math.PI / SCHRITT) * SCHRITT + 360) % 360;
}

/** Was die Sicht nicht sagt und das Gerät sich deshalb merkt: seit wann etwas gilt. */
export function merke(vorher: Seit | null, sicht: Sicht): Seit {
  const { zeit } = sicht, alt = vorher && zeit >= vorher.zuletzt ? vorher : null;
  const stufe = sicht.alien.pflicht?.stufe ?? null, { phase } = sicht.uhr;
  const ich = sicht.menschen.find((m) => m.id === sicht.ich.mensch);
  // Im Durchgang noch nicht: Der Satz soll nicht stehen, während man im Spalt steckt und nichts tun kann.
  const imHaus = ich !== undefined && ich.gang === null && ich.imGlas === null && !imStartraum(ich);
  return {
    stufe, stufeSeit: alt?.stufe === stufe ? alt.stufeSeit : zeit,
    phase, phaseSeit: alt?.phase === phase ? alt.phaseSeit : zeit,
    hausSeit: alt?.hausSeit ?? (imHaus ? zeit : null),
    zuletzt: zeit,
  };
}

/** Ein anderer Mensch, der nicht mehr frei im Haus herumläuft. Von allen anderen steht nichts da. */
export interface Andere { id: MenschId; lage: 'glas' | 'frei'; /** Wohin es zu seinem Glas geht; nur für Menschen, die laufen können. */ grad: number | null }
export interface MenschLage {
  leben: number;
  /** Noch im Haus, auch in der Hand oder im Glas. */
  drin: boolean;
  /** Steht oder läuft und darf springen. */
  frei: boolean;
  tat: Tat;
}
export interface Pausenring { /** Restsekunden, 0 = bereit. */ rest: number; /** 0 bis 1, wie weit die Pause um ist. */ stand: number }
export interface AlienLage {
  /** Der Schirm gehört dem Minispiel. */
  weg: boolean;
  klopfen: Pausenring;
  uebersicht: boolean;
}
export interface Lage {
  rolle: 'mensch' | 'alien';
  phase: Phase;
  rest: number;
  andere: Andere[];
  hinweis: Hinweis | null;
  mensch: MenschLage | null;
  alien: AlienLage | null;
}

function menschLage(sicht: Sicht, id: MenschId, f: MenschSicht | null): MenschLage {
  const tat: Tat = f ? wasTutTun(sicht, f) : { art: 'nichts', stand: null, laeuft: false };
  return {
    leben: GLASWERTE.leben - (sicht.stand.find((s) => s.id === id)?.faenge ?? 0),
    drin: f !== null,
    frei: f !== null && !['zappeln', 'helfen', 'warten', 'benommen', 'unterwegs'].includes(tat.art),
    tat: { ...tat, stand: tat.stand === null ? null : hundertstel(tat.stand) },
  };
}

const ring = (rest: number, ganz: number): Pausenring => ({ rest: Math.ceil(rest), stand: hundertstel(1 - Math.min(1, rest / ganz)) });

/** Am Anfang ist die Pause länger als sonst, siehe KLOPFEN.anfangs. Der Ring läuft trotzdem gleichmäßig zu. */
const klopfring = (rest: number, zeit: number): Pausenring => ring(rest, zeit < KLOPFEN.anfangs ? KLOPFEN.anfangs : KLOPFEN.pause);

/** Wie das eigene Bild gerade steht. */
export interface Blick { gier: number; uebersicht: boolean }

export function lageAus(sicht: Sicht, seit: Seit, blick: Blick = { gier: Math.PI, uebersicht: false }): Lage {
  const { ich, alien } = sicht, stufe = alien.pflicht?.stufe ?? null, istAlien = ich.rolle === 'alien';
  const f = ich.mensch === null ? null : sicht.menschen.find((m) => m.id === ich.mensch) ?? null;
  const mensch = ich.mensch === null ? null : menschLage(sicht, ich.mensch, f);
  return {
    rolle: ich.rolle, phase: sicht.uhr.phase, rest: Math.ceil(sicht.uhr.rest),
    andere: sicht.stand.flatMap((s): Andere[] => {
      if (s.id === ich.mensch || s.lage === 'haus') return [];
      const glas = s.lage === 'glas' ? sicht.glaeser.find((g) => g.insassen.includes(s.id)) : undefined;
      return [{ id: s.id, lage: s.lage, grad: glas && f && f.imGlas === null ? richtung(f, glas, blick.gier) : null }];
    }),
    hinweis: istAlien ? hinweisAlien(sicht, seit) : hinweisMensch(sicht, f, mensch?.tat ?? null, seit),
    mensch,
    alien: istAlien ? { weg: stufe !== null && stufe !== 'ruf', klopfen: klopfring(alien.eigen?.klopfPause ?? 0, sicht.zeit), uebersicht: blick.uebersicht } : null,
  };
}

/** Ein Geräusch, das das Alien gerade gehört hat. */
export interface Laut extends Punkt { /** `performance.now()`, als es kam. */ um: number }

/** Wo die Anzeige ihre Werte herbekommt. Alles sind Abfragen, keine Werte: Gefragt wird, wenn gezeichnet wird. */
export interface Spielquelle {
  sicht(): Sicht | null;
  blick(): Blick;
  /** Die letzten Geräusche, das jüngste zuletzt. */
  laute(): readonly Laut[];
  /** Liegt diese Stelle am Boden gerade im Bild? */
  imBild(ort: Punkt): boolean;
}

/** Schaut alle 50 ms nach und zeichnet nur neu, wenn sich etwas Sichtbares geändert hat. */
export function useLage(quelle: Spielquelle): Lage | null {
  const [lage, setLage] = useState<Lage | null>(null), seit = useRef<Seit | null>(null);
  useEffect(() => {
    let zuletzt = '';
    const lies = (): void => {
      const s = quelle.sicht();
      if (!s) return;
      seit.current = merke(seit.current, s);
      const neu = lageAus(s, seit.current, quelle.blick()), text = JSON.stringify(neu);
      if (text !== zuletzt) { zuletzt = text; setLage(neu); }
    };
    lies();
    const uhr = setInterval(lies, 50);
    return () => clearInterval(uhr);
  }, [quelle]);
  return lage;
}
