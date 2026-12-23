/**
 * Szene, Steuerung und Spielablauf zusammen auf einer Fläche. Die Oberfläche (Aufgabe 13) ruft nur das hier und legt ihre
 * Anzeigen darüber:
 *
 *     const jagd = starteJagd({ flaeche, rolle, guete, ablauf, worte });
 *     jagd.szene.blende.platz    // dort läuft das Minispiel, solange das Alien weg ist
 *     jagd.entsorgen();
 */
import type { EreignisSicht, Rolle } from '@brauweg/schuhkarton-kern/jagd/typen';

import type { Guete } from '../modelle/schnittstellen';
import { alienEingabe, type AlienWorte } from './eingabe/alien';
import { menschEingabe, type MenschWorte, type MenschZiele } from './eingabe/mensch';
import { stickZuWelt } from './kamera';
import type { JagdEreignis, JagdKlang } from './klang';
import type { Ablaufbild, Spielablauf } from './spielablauf';
import { Szene } from './szene';

export interface Jagdvorgabe {
  /** Nimmt die Finger an und trägt alles: Bild, Knöpfe, Überblendung. */
  flaeche: HTMLElement;
  rolle: Rolle;
  guete: Guete;
  ablauf: Spielablauf;
  worte: MenschWorte & AlienWorte;
  klang?: JagdKlang;
  /** Baurad, Ziffern und Zeichenwahl gehören der Oberfläche. */
  mensch?: Partial<Pick<MenschZiele, 'baurad' | 'ziffer' | 'zeichen'>>;
  beiEreignis?: (e: EreignisSicht) => void;
  zuLangsam?: () => void;
  knoepfeZeigen?: boolean;
}
export interface Jagd { szene: Szene; knoepfe: Record<string, HTMLButtonElement>; entsorgen(): void }

const nichts = (): void => undefined;

export function starteJagd(v: Jagdvorgabe): Jagd {
  const { flaeche, ablauf, klang } = v, halter = document.createElement('div');
  halter.className = 'sk-szene';
  flaeche.prepend(halter);
  let gesperrt = false, sperre: (an: boolean) => void = nichts, klangUm = 0;
  const beiBild = (b: Ablaufbild): void => {
    if (!klang || performance.now() < klangUm) return;
    klangUm = performance.now() + 100;
    klang.lage({ ...klanglage(b), ohr: szene.ohr() });
  };
  const szene = new Szene({ halter, guete: v.guete, rolle: v.rolle, ablauf, beiBild, ...(v.zuLangsam ? { zuLangsam: v.zuLangsam } : {}) });

  ablauf.beiEreignis = (e) => {
    szene.ereignis(e);
    // Der Klang kennt nicht jeden Vorfall des Kerns; was ihm fremd ist, überhört er.
    klang?.ereignis(e as JagdEreignis, 'x' in e ? { x: e.x, y: e.y, z: e.z } : undefined);
    v.beiEreignis?.(e);
  };

  let ende: () => void, knoepfe: Record<string, HTMLButtonElement>;
  if (v.rolle === 'mensch') {
    const e = menschEingabe(flaeche, {
      drehen: (dx, dy) => szene.kameraMensch.drehe(dx, dy),
      springen: (an) => ablauf.springen(an),
      tun: (an) => ablauf.tun(an),
      baurad: v.mensch?.baurad ?? nichts, ziffer: v.mensch?.ziffer ?? nichts,
      zeichen: v.mensch?.zeichen ?? (() => ablauf.zeichen('hierher')),
    }, v.worte, v.knoepfeZeigen);
    ablauf.richtung = () => { const r = e.richtung(); return stickZuWelt(r.rechts, r.vor, szene.kameraMensch.gier); };
    knoepfe = e.knoepfe;
    ende = () => e.entsorgen();
  } else {
    const e = alienEingabe(flaeche, {
      zeiger: (z) => szene.zeige(z),
      uebersicht: (an) => { szene.kameraAlien.uebersicht = an; },
      klopfen: () => ablauf.klopfen(),
      schuetteln: () => ablauf.schuetteln(),
    }, v.worte, v.knoepfeZeigen);
    sperre = (an) => e.sperren(an);
    knoepfe = e.knoepfe;
    ende = () => e.entsorgen();
  }

  // Muss das Alien weg, gehören Finger und Maus dem Minispiel. Vor dem ersten Bild der Rückkehr ist die Hand wieder frei.
  const wache = v.rolle === 'alien' ? setInterval(() => {
    const fort = !ablauf.handFrei;
    if (fort !== gesperrt) { gesperrt = fort; sperre(fort); }
  }, 30) : undefined;

  return {
    szene, knoepfe,
    entsorgen() {
      clearInterval(wache);
      ende();
      ablauf.beiEreignis = null;
      ablauf.richtung = () => ({ x: 0, z: 0 });
      szene.entsorgen();
      halter.remove();
    },
  };
}

/** Wie nah die Gefahr ist. Für Menschen zählt die eigene Figur, für das Alien die nächste, die es sieht. */
export function klanglage(b: Ablaufbild): { naehe: number; imGlas: number; endspurt: boolean } {
  const s = b.neu, hand = b.hand ?? s.alien.hand, stufe = s.alien.pflicht?.stufe ?? 'ruf';
  const weit = Math.min(...(b.eigen ? [b.eigen] : s.menschen).map((m) => Math.hypot(m.x - hand.x, m.z - hand.z)));
  return {
    // Ist es aufgestanden, droht nichts, auch wenn seine Hand zuletzt genau hier war.
    naehe: stufe === 'ruf' ? Math.min(1, Math.max(0, (8 - weit) / 6.5)) : 0,
    imGlas: s.menschen.filter((m) => m.imGlas !== null).length, endspurt: s.uhr.phase === 'endspurt',
  };
}
