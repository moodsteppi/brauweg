/**
 * Was die Anzeige zeigt, als schlichte Werte aus der Sicht gerechnet. Kein React, damit es sich ohne Bildschirm prüfen lässt.
 *
 * Alles hier ist gerundet: Zwanzigmal in der Sekunde kommt eine neue Sicht, gezeichnet wird nur, wenn sich davon etwas
 * Sichtbares geändert hat (useLage vergleicht den Text der Lage).
 */
import { useEffect, useRef, useState } from 'react';

import { DURCHGAENGE, KAESTEN, KARTON, OEFFNUNG } from '@brauweg/schuhkarton-kern/jagd/arena';
import { alleSchluessel } from '@brauweg/schuhkarton-kern/jagd/tun';
import type { MenschId, MenschSicht, Phase, Punkt, Schluessel, Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';
import { GLASWERTE } from '@brauweg/schuhkarton-kern/jagd/werte';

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
  return {
    stufe, stufeSeit: alt?.stufe === stufe ? alt.stufeSeit : zeit,
    phase, phaseSeit: alt?.phase === phase ? alt.phaseSeit : zeit,
    schluesselSeit: alt?.schluesselSeit ?? (alleSchluessel(sicht.schluessel) ? zeit : null),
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
  /** Unter etwas, wo das Alien nichts sieht und nicht greifen kann. */
  versteckt: boolean;
  /** Der Weg zum nächsten Kästchen oder, sind alle Schlüssel da, zum nächsten Ausgang. */
  ziel: Ziel | null;
  tat: Tat;
}
export interface Ziel { art: 'schluessel' | 'ausgang'; grad: number }
export interface AlienLage {
  /** Der Schirm gehört dem Minispiel. */
  weg: boolean;
  uebersicht: boolean;
}
export interface Lage {
  rolle: 'mensch' | 'alien';
  phase: Phase;
  rest: number;
  schluessel: Schluessel;
  andere: Andere[];
  hinweis: Hinweis | null;
  mensch: MenschLage | null;
  alien: AlienLage | null;
}

const weit = (a: Punkt, b: Punkt): number => Math.hypot(a.x - b.x, a.z - b.z);
/** Aus dem Startraum geht es nur durch die Tür oder das Mauseloch; der Pfeil zeigt dann dorthin statt durch die Wand. */
const AUS_DEM_KARTON: readonly Punkt[] = [{ x: KARTON.x1, z: (OEFFNUNG.tuer.von + OEFFNUNG.tuer.bis) / 2 }, { x: (OEFFNUNG.loch.von + OEFFNUNG.loch.bis) / 2, z: KARTON.z0 }];

/** Wohin als Nächstes. Ist man schon da, zeigt nichts mehr dorthin: Dann steht dort der Knopf. */
function zielVon(sicht: Sicht, f: MenschSicht, gier: number): Ziel | null {
  if (f.imGlas !== null || f.gang !== null || f.zustand === 'zappelt') return null;
  const alle = alleSchluessel(sicht.schluessel);
  let orte: readonly Punkt[] = alle ? [] : KAESTEN.filter((k) => sicht.kaesten[k.nr]?.zustand === 'zu');
  if (alle) for (const zustand of ['offen', 'verriegelt'] as const) if (!orte.length) orte = DURCHGAENGE.filter((d) => d.hinaus && sicht.durchgaenge[d.nr]?.zustand === zustand).map((d) => d.a);
  if (!orte.length) return null;
  const wege = imStartraum(f)
    ? orte.flatMap((o) => AUS_DEM_KARTON.map((t) => ({ hin: t, laenge: weit(f, t) + weit(t, o) })))
    : orte.map((o) => ({ hin: o, laenge: weit(f, o) }));
  const { hin } = wege.reduce((a, b) => (b.laenge < a.laenge ? b : a));
  return weit(f, hin) < 1.2 ? null : { art: alle ? 'ausgang' : 'schluessel', grad: richtung(f, hin, gier) };
}

function menschLage(sicht: Sicht, id: MenschId, f: MenschSicht | null, gier: number): MenschLage {
  const tat: Tat = f ? wasTutTun(sicht, f) : { art: 'nichts', stand: null, laeuft: false };
  return {
    leben: GLASWERTE.leben - (sicht.stand.find((s) => s.id === id)?.faenge ?? 0),
    drin: f !== null,
    frei: f !== null && !['zappeln', 'helfen', 'warten', 'unterwegs'].includes(tat.art),
    versteckt: f?.geheim?.verdeckt === true && f.imGlas === null,
    ziel: f && zielVon(sicht, f, gier),
    tat: { ...tat, stand: tat.stand === null ? null : hundertstel(tat.stand) },
  };
}

/** Wie das eigene Bild gerade steht. */
export interface Blick { gier: number; uebersicht: boolean }

export function lageAus(sicht: Sicht, seit: Seit, blick: Blick = { gier: Math.PI, uebersicht: false }): Lage {
  const { ich, alien } = sicht, stufe = alien.pflicht?.stufe ?? null, istAlien = ich.rolle === 'alien';
  const f = ich.mensch === null ? null : sicht.menschen.find((m) => m.id === ich.mensch) ?? null;
  const mensch = ich.mensch === null ? null : menschLage(sicht, ich.mensch, f, blick.gier);
  return {
    rolle: ich.rolle, phase: sicht.uhr.phase, rest: Math.ceil(sicht.uhr.rest), schluessel: { ...sicht.schluessel },
    andere: sicht.stand.flatMap((s): Andere[] => {
      if (s.id === ich.mensch || s.lage === 'haus') return [];
      const glas = s.lage === 'glas' ? sicht.glaeser.find((g) => g.insassen.includes(s.id)) : undefined;
      return [{ id: s.id, lage: s.lage, grad: glas && f && f.imGlas === null ? richtung(f, glas, blick.gier) : null }];
    }),
    hinweis: istAlien ? hinweisAlien(sicht, seit) : hinweisMensch(sicht, f, mensch?.tat ?? null, seit),
    mensch,
    alien: istAlien ? { weg: stufe !== null && stufe !== 'ruf', uebersicht: blick.uebersicht } : null,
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
