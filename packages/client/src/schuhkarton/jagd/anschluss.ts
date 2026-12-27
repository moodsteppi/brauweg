/**
 * Szene, Klang und Steuerung zusammen auf einer Fläche. `Spielflaeche` ruft das hier und legt die Anzeige darüber; Knöpfe
 * und Tasten außer Laufen, Umsehen und der Hand gehören dorthin.
 */
import type { EreignisSicht, Punkt3, Rolle } from '@brauweg/schuhkarton-kern/jagd/typen';

import type { Guete } from '../modelle/schnittstellen';
import { alienEingabe } from './eingabe/alien';
import { menschEingabe } from './eingabe/mensch';
import { stickZuWelt } from './kamera';
import { verbindeJagdKlang } from './klang/anschluss';
import { Jagdvorrat } from './modelle/vorrat';
import type { Spielablauf } from './spielablauf';
import { Szene } from './szene';
import { wechsle } from './umschalten';

export interface Jagdvorgabe {
  /** Nimmt die Finger an und trägt Bild und Überblendung. */
  flaeche: HTMLElement;
  rolle: Rolle;
  guete: Guete;
  ablauf: Spielablauf;
  /** `false` für stumme Proben. */
  klang?: boolean;
  beiEreignis?: (e: EreignisSicht) => void;
  /** Das Gerät schafft die Güte nicht. Ab hier entsteht nebenher das leichtere Bild. */
  zuLangsam?: () => void;
  /** Das leichtere Bild hat das alte abgelöst. */
  beiWechsel?: (s: Szene) => void;
}
export interface Jagd {
  /** Die Szene im Bild. Wechselt die Güte, ist es danach eine andere. */
  readonly szene: Szene;
  entsorgen(): void;
}

const nichts = (): void => undefined;

export function starteJagd(v: Jagdvorgabe): Jagd {
  const { flaeche, ablauf, rolle } = v;
  const baueHalter = (): HTMLDivElement => {
    const h = document.createElement('div');
    h.className = 'sk-szene';
    flaeche.prepend(h);
    return h;
  };
  let halter = baueHalter(), brichAb = nichts, gesperrt = false, sperre: (an: boolean) => void = nichts;
  const tritte = new Set<(ort: Punkt3, staerke: number) => void>(), tritt = (ort: Punkt3, staerke: number): void => { for (const h of tritte) h(ort, staerke); };

  // Eingabe, Klang und Vorfälle fragen immer nach `szene`; beim Wechsel der Güte bleiben sie deshalb, wie sie sind, und kein
  // gehaltener Finger und keine gedrückte Taste geht verloren.
  let szene = new Szene({
    halter, guete: v.guete, rolle, ablauf, beiAlienschritt: tritt,
    zuLangsam: () => {
      if (v.guete === 'niedrig' || brichAb !== nichts) return;
      v.zuLangsam?.();
      const alt = szene, altHalter = halter, neuHalter = baueHalter();
      neuHalter.style.visibility = 'hidden';
      const ab = wechsle({
        vorrat: new Jagdvorrat('niedrig'),
        szene: (vorrat) => new Szene({
          halter: neuHalter, guete: 'niedrig', rolle, ablauf, abloesung: { von: alt, vorrat },
          // Läuft die neue noch verdeckt neben der alten mit, setzte sonst jeder Fuß zweimal auf.
          beiAlienschritt: (ort, staerke) => { if (szene !== alt) tritt(ort, staerke); },
        }),
        waerme: (s) => s.waermeVor(),
        tausche: (s) => {
          s.uebernimm(alt);
          szene = s;
          halter = neuHalter;
          neuHalter.style.visibility = '';
          altHalter.style.visibility = 'hidden';
          v.beiWechsel?.(s);
        },
        danach: () => { alt.entsorgen(); altHalter.remove(); },
      });
      // Schlägt der Bau fehl, bleibt der leere Halter unsichtbar liegen, bis die Runde endet.
      brichAb = () => { ab(); if (halter !== neuHalter) neuHalter.remove(); };
    },
  });

  const hoerer = new Set<(e: EreignisSicht) => void>([(e) => szene.ereignis(e)]);
  if (v.beiEreignis) hoerer.add(v.beiEreignis);
  ablauf.beiEreignis = (e) => { for (const h of hoerer) h(e); };
  // Der Klang hört auf den Spielablauf und nicht auf das Netz: Nur dort steht der eigene Sprung schon, bevor der Server
  // geantwortet hat, und nur einmal.
  const still = v.klang === false ? nichts : verbindeJagdKlang(
    {
      ablauf,
      beiEreignis: (f) => { hoerer.add(f); return () => hoerer.delete(f); },
      beiAlienschritt: (f) => { tritte.add(f); return () => tritte.delete(f); },
    }, v.rolle, { ohr: () => szene.ohr() },
  );

  let ende: () => void;
  if (v.rolle === 'mensch') {
    const e = menschEingabe(flaeche, { drehen: (dx, dy) => szene.kameraMensch.drehe(dx, dy) });
    ablauf.richtung = () => { const r = e.richtung(); return stickZuWelt(r.rechts, r.vor, szene.kameraMensch.gier); };
    ende = () => e.entsorgen();
  } else {
    const e = alienEingabe(flaeche, {
      zeiger: (z) => szene.zeige(z),
      greife: (z) => szene.greifeBei(z),
      schlage: () => ablauf.schlage(),
      // Mit voller Hand hieße greifen abstellen: Wer den Gefangenen unter dem Finger zum Glas ziehen will, ließe ihn sofort fallen.
      aufMensch: (z) => !ablauf.haeltEtwas && szene.aufMensch(z),
      uebersicht: (an) => { szene.kameraAlien.uebersicht = an; },
    });
    sperre = (an) => e.sperren(an);
    ende = () => e.entsorgen();
  }

  // Repariert das Alien etwas, gehören Finger und Maus dem Minispiel. Vor dem ersten Bild danach ist die Hand wieder frei.
  const wache = v.rolle === 'alien' ? setInterval(() => {
    const fort = !ablauf.handFrei;
    if (fort !== gesperrt) { gesperrt = fort; sperre(fort); }
  }, 30) : undefined;

  return {
    get szene() { return szene; },
    entsorgen() {
      brichAb();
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
