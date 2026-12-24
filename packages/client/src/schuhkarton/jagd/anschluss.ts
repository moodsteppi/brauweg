/**
 * Szene, Klang und Steuerung zusammen auf einer Fläche. `Spielflaeche` ruft das hier und legt die Anzeige darüber; Knöpfe
 * und Tasten außer Laufen, Umsehen und der Hand gehören dorthin.
 */
import type { EreignisSicht, Rolle } from '@brauweg/schuhkarton-kern/jagd/typen';

import type { Guete } from '../modelle/schnittstellen';
import { alienEingabe } from './eingabe/alien';
import { menschEingabe } from './eingabe/mensch';
import { stickZuWelt } from './kamera';
import { verbindeJagdKlang } from './klang/anschluss';
import type { Spielablauf } from './spielablauf';
import { Szene } from './szene';

export interface Jagdvorgabe {
  /** Nimmt die Finger an und trägt Bild und Überblendung. */
  flaeche: HTMLElement;
  rolle: Rolle;
  guete: Guete;
  ablauf: Spielablauf;
  /** `false` für stumme Proben. */
  klang?: boolean;
  beiEreignis?: (e: EreignisSicht) => void;
  zuLangsam?: () => void;
}
export interface Jagd { szene: Szene; entsorgen(): void }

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

  let ende: () => void;
  if (v.rolle === 'mensch') {
    const e = menschEingabe(flaeche, { drehen: (dx, dy) => szene.kameraMensch.drehe(dx, dy) });
    ablauf.richtung = () => { const r = e.richtung(); return stickZuWelt(r.rechts, r.vor, szene.kameraMensch.gier); };
    ende = () => e.entsorgen();
  } else {
    const e = alienEingabe(flaeche, { zeiger: (z) => szene.zeige(z), uebersicht: (an) => { szene.kameraAlien.uebersicht = an; } });
    sperre = (an) => e.sperren(an);
    ende = () => e.entsorgen();
  }

  // Muss das Alien weg, gehören Finger und Maus dem Minispiel. Vor dem ersten Bild der Rückkehr ist die Hand wieder frei.
  const wache = v.rolle === 'alien' ? setInterval(() => {
    const fort = !ablauf.handFrei;
    if (fort !== gesperrt) { gesperrt = fort; sperre(fort); }
  }, 30) : undefined;

  return {
    szene,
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
