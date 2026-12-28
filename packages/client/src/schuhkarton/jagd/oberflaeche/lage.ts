/**
 * Was die Anzeige zeigt, als schlichte Werte aus der Sicht gerechnet. Kein React, damit es sich ohne Bildschirm prüfen lässt.
 *
 * Alles hier ist gerundet: Zwanzigmal in der Sekunde kommt eine neue Sicht, gezeichnet wird nur, wenn sich davon etwas
 * Sichtbares geändert hat (useLage vergleicht den Text der Lage).
 */
import { useEffect, useRef, useState } from 'react';

import { DURCHGAENGE, KAESTEN } from '@brauweg/schuhkarton-kern/jagd/arena';
import { alleSchluessel } from '@brauweg/schuhkarton-kern/jagd/tun';
import type { MenschId, MenschSicht, Phase, Punkt, Punkt3, Schluessel, Sicht, SpielArt, Stoerung } from '@brauweg/schuhkarton-kern/jagd/typen';
import { GLASWERTE, STOERT } from '@brauweg/schuhkarton-kern/jagd/werte';

import { hinweisAlien, hinweisMensch, merke, STILLE, type Gehoert, type Hinweis, type Seit } from './hinweis';
import { wasTutTun, type Tat } from './tun';
import { wegweiser } from './wegweiser';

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
export interface Ziel {
  art: 'schluessel' | 'ausgang';
  /** Wohin der erste Punkt des Wegs liegt. */
  grad: number;
  /** So viele Meter sind es noch, um alle Ecken. */
  weit: number;
  /** Der Weg dorthin; zum ersten Punkt geht es geradeaus, der letzte ist das Ziel. */
  weg: Punkt[];
}
export interface AlienLage {
  /** Der Schirm gehört dem Minispiel. */
  weg: boolean;
  uebersicht: boolean;
  /** Die Hand hat jemanden oder ein Ding: Dann stellt der große Knopf ab. */
  voll: boolean;
  /** So viel der Pause nach dem Faustschlag und nach dem Horchen ist um; null: bereit. */
  faust: number | null;
  horchen: number | null;
  /** Diese Panne verhindert den Schlag oder das Horchen ganz, bis sie behoben ist. */
  faustlos: SpielArt | null;
  taub: SpielArt | null;
  /** Was gerade kaputt ist, das Älteste zuerst. */
  pannen: SpielArt[];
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

const AUSGAENGE = DURCHGAENGE.filter((d) => d.hinaus).map((d) => ({ nr: d.nr, ort: d.a }));
const weiter = wegweiser();

/** Wohin als Nächstes und auf welchem Weg. Ist man schon da, zeigt nichts mehr dorthin: Dann steht dort der Knopf. */
function zielVon(sicht: Sicht, f: MenschSicht, gier: number): Ziel | null {
  if (f.imGlas !== null || f.gang !== null || f.zustand === 'zappelt') return null;
  const alle = alleSchluessel(sicht.schluessel);
  let orte: readonly Punkt[] = alle ? [] : KAESTEN.filter((k) => sicht.kaesten[k.nr]?.zustand === 'zu');
  if (alle) for (const zustand of ['offen', 'verriegelt'] as const) if (!orte.length) orte = AUSGAENGE.filter((d) => sicht.durchgaenge[d.nr]?.zustand === zustand).map((d) => d.ort);
  const weg = weiter(f, orte, sicht.waende);
  return !weg || weg.laenge < 1.2 ? null : { art: alle ? 'ausgang' : 'schluessel', grad: richtung(f, weg.weg[0]!, gier), weit: Math.round(weg.laenge), weg: weg.weg.map(({ x, z }) => ({ x, z })) };
}

/** In so vielen Schritten läuft der Ring um einen Knopf; dazwischen gleitet er von selbst (jagd.css). */
const RINGSCHRITTE = 20;
const ring = (rest: number, von: number): number | null => (rest > 0 ? Math.floor((1 - rest / Math.max(rest, von)) * RINGSCHRITTE) / RINGSCHRITTE : null);
function alienLage({ alien }: Sicht, { faustPause, horchPause }: Seit, uebersicht: boolean): AlienLage {
  const schuld = (was: Stoerung): SpielArt | null => alien.pannen.find((p) => STOERT[p.spiel] === was)?.spiel ?? null;
  return {
    weg: alien.pflicht !== null, uebersicht, voll: alien.traegt !== null || alien.haelt !== null,
    faust: ring(alien.eigen?.schlagPause ?? 0, faustPause), horchen: ring(alien.eigen?.horchPause ?? 0, horchPause),
    faustlos: schuld('faustlos'), taub: schuld('taub'),
    pannen: alien.pannen.map((p) => p.spiel),
  };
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

export function lageAus(sicht: Sicht, seit: Seit, blick: Blick = { gier: Math.PI, uebersicht: false }, gehoert: Gehoert = STILLE): Lage {
  const { ich } = sicht, istAlien = ich.rolle === 'alien';
  const f = ich.mensch === null ? null : sicht.menschen.find((m) => m.id === ich.mensch) ?? null;
  const mensch = ich.mensch === null ? null : menschLage(sicht, ich.mensch, f, blick.gier);
  return {
    rolle: ich.rolle, phase: sicht.uhr.phase, rest: Math.ceil(sicht.uhr.rest), schluessel: { ...sicht.schluessel },
    andere: sicht.stand.flatMap((s): Andere[] => {
      if (s.id === ich.mensch || s.lage === 'haus') return [];
      const glas = s.lage === 'glas' ? sicht.glaeser.find((g) => g.insassen.includes(s.id)) : undefined;
      return [{ id: s.id, lage: s.lage, grad: glas && f && f.imGlas === null ? richtung(f, glas, blick.gier) : null }];
    }),
    hinweis: istAlien ? hinweisAlien(sicht, seit, gehoert) : hinweisMensch(sicht, f, mensch?.tat ?? null, seit, gehoert),
    mensch,
    alien: istAlien ? alienLage(sicht, seit, blick.uebersicht) : null,
  };
}

/** Wo die Anzeige ihre Werte herbekommt. Alles sind Abfragen, keine Werte: Gefragt wird, wenn gezeichnet wird. */
export interface Spielquelle {
  sicht(): Sicht | null;
  blick(): Blick;
  gehoert(): Gehoert;
  /** Wo diese Stelle im Bild liegt, von links oben (0) bis rechts unten (1), auch daneben; `null` hinter der Kamera. */
  imBild(ort: Punkt3): { x: number; y: number } | null;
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
      const neu = lageAus(s, seit.current, quelle.blick(), quelle.gehoert()), text = JSON.stringify(neu);
      if (text !== zuletzt) { zuletzt = text; setLage(neu); }
    };
    lies();
    const uhr = setInterval(lies, 50);
    return () => clearInterval(uhr);
  }, [quelle]);
  return lage;
}
