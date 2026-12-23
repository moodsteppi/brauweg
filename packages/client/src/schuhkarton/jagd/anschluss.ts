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
import { verbindeJagdKlang } from './klang/anschluss';
import type { Spielablauf } from './spielablauf';
import { Szene } from './szene';

export interface Jagdvorgabe {
  /** Nimmt die Finger an und trägt alles: Bild, Knöpfe, Überblendung. */
  flaeche: HTMLElement;
  rolle: Rolle;
  guete: Guete;
  ablauf: Spielablauf;
  worte: MenschWorte & AlienWorte;
  /** `false` für stumme Proben. */
  klang?: boolean;
  /** Baurad, Ziffern und Zeichenwahl gehören der Oberfläche. */
  mensch?: Partial<Pick<MenschZiele, 'baurad' | 'ziffer' | 'zeichen'>>;
  beiEreignis?: (e: EreignisSicht) => void;
  zuLangsam?: () => void;
  knoepfeZeigen?: boolean;
}
export interface Jagd { szene: Szene; knoepfe: Record<string, HTMLButtonElement>; entsorgen(): void }

const nichts = (): void => undefined;

export function starteJagd(v: Jagdvorgabe): Jagd {
  const { flaeche, ablauf } = v, halter = document.createElement('div');
  halter.className = 'sk-szene';
  flaeche.prepend(halter);
  let gesperrt = false, sperre: (an: boolean) => void = nichts;
  const szene = new Szene({ halter, guete: v.guete, rolle: v.rolle, ablauf, ...(v.zuLangsam ? { zuLangsam: v.zuLangsam } : {}) });

  const hoerer = new Set<(e: EreignisSicht) => void>([(e) => szene.ereignis(e)]);
  if (v.beiEreignis) hoerer.add(v.beiEreignis);
  ablauf.beiEreignis = (e) => { for (const h of hoerer) h(e); };
  // Der Klang hört auf den Spielablauf und nicht auf das Netz: Nur dort steht der eigene Sprung schon, bevor der Server
  // geantwortet hat, und nur einmal.
  const still = v.klang === false ? nichts : verbindeJagdKlang(
    { ablauf, beiEreignis: (f) => { hoerer.add(f); return () => hoerer.delete(f); } }, v.rolle, { ohr: () => szene.ohr() },
  );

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
      still();
      ende();
      ablauf.beiEreignis = null;
      ablauf.richtung = () => ({ x: 0, z: 0 });
      szene.entsorgen();
      halter.remove();
    },
  };
}
