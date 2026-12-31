/**
 * Der Weg durch die Luft in der Anzeige: wohin sein Zeichen gerade zeigt und welcher Satz zu welchem Schritt gehört, für Menschen und Alien. Käfig, Seil, Flugzeug, Loch, und wenn das Alien es mit Kaugummi verstopft hat, noch einmal die Kanone:
 * Das Zeichen wandert mit, denn mehr als den nächsten Schritt muss niemand wissen.
 *
 * Der große Wegpunkt führt nie hierher: Er zeigt den Weg, den man am ehesten schafft, und das ist dieser nicht.
 */
import { FLIEGERWEG, STEIGWEG } from '@brauweg/schuhkarton-kern/jagd/arena';
import { unterwegs } from '@brauweg/schuhkarton-kern/jagd/fehlstart';
import { flugzeugDa, lochFrei } from '@brauweg/schuhkarton-kern/jagd/fliegerlage';
import { brettUnter, DECKENRING, FLUGZEUGPLATZ, KANONENPLATZ, LOCH } from '@brauweg/schuhkarton-kern/jagd/fliegerplatz';
import { inGarage } from '@brauweg/schuhkarton-kern/jagd/grund';
import { alleSchluessel } from '@brauweg/schuhkarton-kern/jagd/tun';
import type { Lauffigur, MenschSicht, Punkt, Punkt3, Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';
import { FEHLSTART, FLIEGER, FLUG, SEIL } from '@brauweg/schuhkarton-kern/jagd/werte';

import type { Hinweis } from './hinweis';

const weit = (a: Punkt, b: Punkt): number => Math.hypot(a.x - b.x, a.z - b.z);
const SEILFUSS: Punkt3 = { x: DECKENRING.x, y: 0, z: DECKENRING.z }, FLUGBRETT = 0, STEIGBRETT = 1;
/** So lange stehen die Sätze, die von selbst wieder gehen (Sekunden), und so nah am Seil erfährt man, was noch fehlt. */
const KURZ = { gefunden: 5, seil: 4, start: 3, loch: 6, gummi: 6, abflug: 5 } as const, SEILNAH = 4;

/** Wo der Weg gerade weitergeht. `offen`: Dort geht es jetzt hinaus; `zu`: Es fehlt noch etwas. null: Den Käfig kennt noch niemand, oder er ist schon unterwegs. */
export interface Fliegerzeichen { ort: Punkt3; offen: boolean; zu: boolean }
/** Wer beim Verstopfen schon in der Luft war, kommt noch hindurch. */
const kommtDurch = ({ flieger, ich }: Sicht): boolean => { const weg = ich.figur?.luftweg; return weg?.art === 'flug' ? weg.loch : lochFrei(flieger); };
export function fliegerzeichen(sicht: Sicht, f: MenschSicht | null): Fliegerzeichen | null {
  const { flieger, durchgaenge } = sicht, kaefig = durchgaenge[FLIEGERWEG.nr], loch = lochFrei(flieger);
  if (!kaefig || (kaefig.zustand !== 'verriegelt' && kaefig.zustand !== 'offen')) return null;
  if (f?.zustand === 'fliegt') return kommtDurch(sicht) && inGarage(f) ? { ort: LOCH, offen: true, zu: false } : null;
  if (f?.zustand === 'zielt' || f?.zustand === 'hangelt') return null;
  if (f && brettUnter(f) === FLUGBRETT) return flugzeugDa(flieger, sicht.zeit) ? { ort: FLUGZEUGPLATZ, offen: loch, zu: !loch } : null;
  if (flieger.seil !== null && flieger.gummi !== null) return { ort: KANONENPLATZ, offen: false, zu: false };
  if (flieger.seil !== null) return { ort: SEILFUSS, offen: loch, zu: !loch };
  return { ort: KANONENPLATZ, offen: false, zu: kaefig.zustand !== 'offen' && kaefig.auf < kaefig.riegel && !alleSchluessel(sicht.schluessel) };
}

const frisch = (zeit: number, seit: number | null | undefined, dauer: number): boolean => seit !== null && seit !== undefined && zeit >= seit && zeit - seit < dauer;
const ruhig = (text: string): Hinweis => ({ text: `flieger.${text}`, ton: 'ruhig' }), gross = (text: string): Hinweis => ({ text: `flieger.${text}`, ton: 'gross' }), warnung = (text: string): Hinweis => ({ text: `flieger.${text}`, ton: 'warnung' });
const wichtig = (text: string): Hinweis => ({ text: `flieger.${text}`, ton: 'wichtig' });
/** Fehlt das Loch noch, sagt der Satz, wie oft das Raumschiff noch dran ist. */
const ohneLoch = ({ flieger }: Sicht): Hinweis => ruhig(flieger.fehlstarts + 1 >= FLIEGER.fehlstarts ? 'nochEinmal' : 'zweimal');

/** Was jeder Schritt gerade verlangt. `eigen`: die eigene Figur, wie der Kern sie kennt; nur darin steht, ob die Kanone noch lädt. */
function beimSchritt(sicht: Sicht, ich: MenschSicht, eigen: Pick<Lauffigur, 'luftweg'> | undefined): Hinweis | null {
  const { flieger, zeit } = sicht, weg = eigen?.luftweg;
  if (ich.gang === STEIGWEG.nr) return ruhig('steigrohr');
  if (ich.zustand === 'zielt') return weg?.art !== 'zielt' ? gross('schiess') : weg.laedt > 0 ? warnung('daneben') : gross(weg.gummi ? 'schiessGummi' : 'schiess');
  if (ich.zustand === 'hangelt') return weg?.art === 'seil' && weg.patzer === SEIL.patzer - 1 ? warnung('gleichKracht') : ruhig('hangeln');
  if (ich.zustand === 'fliegt') {
    if (!inGarage(ich)) return ich.y < FLUG.greifbar ? warnung('tief') : gross('drueber');
    return kommtDurch(sicht) ? gross('durchsLoch') : ruhig(flieger.gummi === null ? 'ohneLoch' : 'gummiImLoch');
  }
  const brett = ich.gang === null ? brettUnter(ich) : null;
  if (brett !== null && flieger.bretter[brett]!.knarrt !== null) return warnung('knarrt');
  if (brett === STEIGBRETT) return ruhig('oben');
  if (brett === FLUGBRETT) return !flugzeugDa(flieger, zeit) ? ruhig('neues') : flieger.gummi !== null ? warnung('gummiOben') : flieger.loch !== null ? gross('einsteigen') : ohneLoch(sicht);
  return null;
}

/** Für die Menschen, was nur hier gilt. `gefunden`: seit wann man vom Käfig weiß. Was ruhig ist, lässt den Warnungen den Vortritt (hinweis.ts). */
export function fliegersatz(sicht: Sicht, ich: MenschSicht, gefunden: number | null): Hinweis | null {
  const { flieger, zeit } = sicht, hier = inGarage(ich);
  if (hier && flieger.start !== null && unterwegs(flieger, zeit) && zeit - flieger.start < KURZ.start) return warnung('startet');
  const schritt = beimSchritt(sicht, ich, sicht.ich.figur ?? undefined);
  if (schritt) return schritt;
  if (frisch(zeit, flieger.gummi, KURZ.gummi)) return warnung('gummi');
  if (frisch(zeit, flieger.loch, KURZ.loch)) return wichtig('loch');
  if (frisch(zeit, flieger.seil, KURZ.seil)) return wichtig('seil');
  if (frisch(zeit, gefunden, KURZ.gefunden) && flieger.seil === null) return wichtig('gefunden');
  if (hier && flieger.gummi !== null && ich.gang === null && (weit(ich, SEILFUSS) < SEILNAH || weit(ich, KANONENPLATZ) < SEILNAH)) return ruhig('gummi');
  // Am Seil und an der Kanone: Sonst klettert man hinauf und steht oben ohne Ausgang da.
  const amWeg = flieger.seil !== null ? weit(ich, SEILFUSS) < SEILNAH : sicht.durchgaenge[FLIEGERWEG.nr]?.zustand === 'offen' && weit(ich, KANONENPLATZ) < SEILNAH;
  return hier && amWeg && flieger.loch === null && ich.gang === null ? ohneLoch(sicht) : null;
}

/** Fürs Alien: Es hebt jemand ab, und es hat in seiner Garage gekracht. Wo der Flieger danach ist, muss es sehen. */
export function fliegersatzAlien({ flieger, zeit }: Sicht, abflug: number | null | undefined): Hinweis | null {
  if (frisch(zeit, abflug, KURZ.abflug)) return warnung('abflug');
  return flieger.start !== null && frisch(zeit, flieger.start + FEHLSTART.kracht, KURZ.loch) ? wichtig('krach') : null;
}
