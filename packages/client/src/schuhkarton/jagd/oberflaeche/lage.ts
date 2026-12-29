/**
 * Was die Anzeige zeigt, als schlichte Werte aus der Sicht gerechnet. Kein React, damit es sich ohne Bildschirm prüfen lässt.
 *
 * Alles hier ist gerundet: Zwanzigmal in der Sekunde kommt eine neue Sicht, gezeichnet wird nur, wenn sich davon etwas
 * Sichtbares geändert hat (useLage vergleicht den Text der Lage).
 */
import { useEffect, useRef, useState } from 'react';

import { ABLAGEN, DURCHGAENGE, drinnen, GLAESER, GLASMASS, KAESTEN, STATIONEN, WERKZEUG_FUER } from '@brauweg/schuhkarton-kern/jagd/arena';
import { GARTENTORE, tormitte } from '@brauweg/schuhkarton-kern/jagd/grund';
import { alleSchluessel, hatWerkzeug, vorPanne, werkzeugFuer } from '@brauweg/schuhkarton-kern/jagd/tun';
import { LOECHER, tunnelBei, untenDrin } from '@brauweg/schuhkarton-kern/jagd/tunnel';
import type { DurchgangSicht, MenschId, MenschSicht, Phase, Punkt, Punkt3, Schluessel, Sicht, SpielArt, Stoerung, WerkzeugArt } from '@brauweg/schuhkarton-kern/jagd/typen';
import { GLASWERTE, STOERT, TUNNELWERTE } from '@brauweg/schuhkarton-kern/jagd/werte';

import type { Zug } from '../vorhersage';
import { hinweisAlien, hinweisMensch, merke, STILLE, type Gehoert, type Hinweis, type Seit } from './hinweis';
import { horchlage, type Horchlage } from './horchwarnung';
import { wasTutTun, type Tat } from './tun';
import { gartenweiser, wegweiser, type Wegstueck } from './wegweiser';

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
export interface Andere { id: MenschId; lage: 'glas' | 'frei' | 'raus'; /** Wohin es zu seinem Glas geht; nur für Menschen, die laufen können. */ grad: number | null }
export interface MenschLage {
  leben: number;
  /** Noch im Haus, auch in der Hand oder im Glas. */
  drin: boolean;
  /** Steht oder läuft und darf springen. */
  frei: boolean;
  /** Unter etwas, wo das Alien nichts sieht und nicht greifen kann. */
  versteckt: boolean;
  /** Der Weg zum nächsten Kästchen; sind alle Schlüssel da, zu einem Ausgang, an dem nichts mehr fehlt, zu einem Werkzeug oder dorthin, wo noch niemand nachgesehen hat; im Garten zum nächsten Tor. */
  ziel: Ziel | null;
  /** Das Alien horcht: stehen bleiben! */
  horcht: Horchlage | null;
  tat: Tat;
}
export interface Ziel {
  /** `suche`: Hier könnte es hinausgehen, das weiß man erst dort. */
  art: 'schluessel' | 'ausgang' | 'werkzeug' | 'suche' | 'tor';
  werkzeug?: WerkzeugArt;
  /** Wohin der erste Punkt des Wegs liegt. */
  grad: number;
  /** So viele Meter sind es noch, um alle Ecken. */
  weit: number;
  /** Der Weg dorthin; zum ersten Punkt geht es geradeaus, der letzte ist das Ziel. */
  weg: Punkt[];
  /** Man ist unter dem Boden: Der erste Punkt ist das Loch, durch das man hinauf muss. */
  unten: boolean;
}
/** Wo es hinausgeht, für den Pfeil dorthin (Auswege.tsx), und wo ein Werkzeug liegt; `nr` ist dann seine Ablage. */
export interface Ausweg { art: 'ausgang' | 'tor' | 'werkzeug'; nr: number; ort: Punkt3; offen: boolean; /** Es fehlen noch Schlüssel oder das Werkzeug. */ zu: boolean; werkzeug?: WerkzeugArt }
/** Ein Werkzeug, von dem man weiß, dass man es braucht. */
export interface Bedarf { art: WerkzeugArt; stand: 'fehlt' | 'liegt' | 'da' }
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
  /** Was gerade kaputt ist, das Älteste zuerst. Zu jedem führt ein Zeichen (Auswege.tsx). */
  pannen: SpielArt[];
  /** Solange es jemanden trägt: alle Gläser, das nächste zuerst. Zu jedem führt ein Zeichen, und nur dann. */
  glaeser: number[];
  /** Davor ist die Hand gerade, und sie ist leer: Der große Knopf repariert. */
  davor: SpielArt | null;
}
export interface Lage {
  rolle: 'mensch' | 'alien';
  phase: Phase;
  rest: number;
  schluessel: Schluessel;
  andere: Andere[];
  auswege: Ausweg[];
  /** Nur beim Menschen: höchstens drei, denn mehr Ausgänge gehen nie auf. */
  werkzeuge: Bedarf[];
  hinweis: Hinweis | null;
  mensch: MenschLage | null;
  alien: AlienLage | null;
}

const AUSGAENGE = DURCHGAENGE.filter((d) => d.hinaus).map((d) => ({ nr: d.nr, ort: d.a }));
const TORE = GARTENTORE.map((t) => ({ nr: t.nr, ort: { ...tormitte(t), y: 0 } }));
/** Die Ablage, auf der dieses Werkzeug liegt: Für den Wegweiser muss eine Stelle immer dasselbe Objekt sein. */
const ablage = (w: Punkt): number => ABLAGEN.findIndex((a) => Math.hypot(a.x - w.x, a.z - w.z) < 0.01);
const weiter = wegweiser(), imGarten = gartenweiser();

/** Unter dem Boden geht es erst zu dem Loch, von dem aus es am kürzesten ist. Unten läuft man schneller, das zählt mit. */
function vonUnten(f: Punkt, orte: readonly Punkt[], waende: readonly number[]): Wegstueck | null {
  const { netz } = tunnelBei(f.x, f.z).tunnel;
  let bestes: Wegstueck | null = null;
  for (const l of LOECHER) {
    const weg = l.netz === netz ? weiter(l, orte, waende) : null;
    if (!weg) continue;
    const laenge = Math.hypot(l.x - f.x, l.z - f.z) / TUNNELWERTE.schnell + weg.laenge;
    if (!bestes || laenge < bestes.laenge) bestes = { weg: [l, ...weg.weg], laenge };
  }
  return bestes;
}
/** Wohin als Nächstes und auf welchem Weg. Ist man schon da, zeigt nichts mehr dorthin: Dann steht dort der Knopf. */
function zielVon(sicht: Sicht, f: MenschSicht, gier: number): Ziel | null {
  if (f.imGlas !== null || f.gang !== null || f.zustand === 'zappelt') return null;
  const unten = untenDrin(f.y), alle = alleSchluessel(sicht.schluessel);
  const ziel = (art: Ziel['art'], weg: Wegstueck | null, ab: number): Ziel | null =>
    (!weg || weg.laenge < ab ? null : { art, unten, grad: richtung(f, weg.weg[0]!, gier), weit: Math.round(weg.laenge), weg: weg.weg.map(({ x, z }) => ({ x, z })) });
  if (!unten && !drinnen(f)) return ziel('tor', imGarten(f, TORE.map((t) => t.ort), []), 0);
  const hin = (orte: readonly Punkt[]): Wegstueck | null => (unten ? vonUnten(f, orte, sicht.waende) : weiter(f, orte, sicht.waende)), nah = unten ? 0 : 1.2;
  if (!alle) return ziel('schluessel', hin(KAESTEN.filter((k) => sicht.kaesten[k.nr]?.zustand === 'zu')), nah);
  const wege = (passt: (d: DurchgangSicht) => boolean): Punkt[] => AUSGAENGE.filter((d) => passt(sicht.durchgaenge[d.nr]!)).map((d) => d.ort);
  const offen = wege((d) => d.zustand === 'offen'), bereit = offen.length ? offen : wege((d) => d.zustand === 'verriegelt' && hatWerkzeug(sicht.werkzeuge, d.nr));
  if (bereit.length) return ziel('ausgang', hin(bereit), nah);
  const liegen = sicht.werkzeuge.filter((w) => !w.da && ablage(w) >= 0);
  if (liegen.length) {
    const weg = hin(liegen.map((w) => ABLAGEN[ablage(w)]!)), ende = weg?.weg.at(-1), z = ziel('werkzeug', weg, 0);
    return z && { ...z, werkzeug: liegen.find((w) => ABLAGEN[ablage(w)] === ende)!.art };
  }
  return ziel('suche', hin(wege((d) => d.zustand === 'unbekannt')), nah);
}

/** Was man für die Ausgänge braucht, die man kennt, und was man schon gesehen oder in der Tasche hat. */
function bedarfAus({ werkzeuge, durchgaenge }: Sicht): Bedarf[] {
  const kennt = new Set(durchgaenge.flatMap((d) => (d.zustand === 'offen' || d.zustand === 'verriegelt' ? [werkzeugFuer(d.nr)] : [])));
  return Object.values(WERKZEUG_FUER).flatMap((art): Bedarf[] => { const w = werkzeuge.find((e) => e.art === art); return w ? [{ art, stand: w.da ? 'da' : 'liegt' }] : kennt.has(art) ? [{ art, stand: 'fehlt' }] : []; });
}

/**
 * Jeder Ausgang, durch den man hinauskann, soweit man es weiß, und jedes Werkzeug, das man liegen sah. Ist jemand im Garten, zählen für ihn und
 * für das Alien nur noch die Tore. Wohin der Wegpunkt schon führt, zeigt kein zweiter Pfeil.
 */
function auswegeAus(sicht: Sicht, f: MenschSicht | null, ziel: Ziel | null): Ausweg[] {
  // Mit jemandem in der Hand zählen nur die Gläser.
  if (sicht.ergebnis || sicht.ich.rolle === 'alien' && (sicht.alien.pflicht || sicht.alien.traegt) || sicht.ich.rolle === 'mensch' && (!f || f.imGlas !== null || f.zustand === 'zappelt')) return [];
  const laeuftDraussen = (m: MenschSicht): boolean => m.imGlas === null && m.gang === null && m.zustand !== 'zappelt' && !untenDrin(m.y) && !drinnen(m);
  const tore = f ? laeuftDraussen(f) : sicht.menschen.some(laeuftDraussen), ohneSchluessel = !alleSchluessel(sicht.schluessel), dort = ziel?.weg.at(-1);
  const alle = tore ? TORE.map(({ nr, ort }): Ausweg => ({ art: 'tor', nr, ort, offen: true, zu: false })) : [...AUSGAENGE.flatMap(({ nr, ort }): Ausweg[] => {
    const zustand = sicht.durchgaenge[nr]?.zustand;
    return zustand === 'offen' || zustand === 'verriegelt' ? [{ art: 'ausgang', nr, ort, offen: zustand === 'offen', zu: zustand !== 'offen' && (ohneSchluessel || !hatWerkzeug(sicht.werkzeuge, nr)) }] : [];
  }), ...(sicht.ich.rolle === 'mensch' ? sicht.werkzeuge.filter((w) => !w.da) : []).map((w): Ausweg => ({ art: 'werkzeug', nr: ablage(w), ort: { x: w.x, y: 0, z: w.z }, offen: false, zu: false, werkzeug: w.art }))];
  return alle.filter((a) => !dort || a.ort.x !== dort.x || a.ort.z !== dort.z);
}

/** Hier schwebt das Zeichen zu etwas Kaputtem: über dem Ding, nicht davor auf dem Boden. */
export const pannenort = (spiel: SpielArt): Punkt3 => ({ ...STATIONEN[spiel], y: 4 });
/** Und das zu einem Glas über dem Deckel. */
export const glasort = (nr: number): Punkt3 => ({ x: GLAESER[nr]!.x, y: GLASMASS.hoehe + 1, z: GLAESER[nr]!.z });

/** In so vielen Schritten läuft der Ring um einen Knopf; dazwischen gleitet er von selbst (jagd.css). */
const RINGSCHRITTE = 20;
const ring = (rest: number, von: number): number | null => (rest > 0 ? Math.floor((1 - rest / Math.max(rest, von)) * RINGSCHRITTE) / RINGSCHRITTE : null);
const weitZu = (a: Punkt, b: Punkt): number => Math.hypot(a.x - b.x, a.z - b.z);
function alienLage({ alien, glaeser }: Sicht, { faustPause, horchPause }: Seit, uebersicht: boolean): AlienLage {
  const schuld = (was: Stoerung): SpielArt | null => alien.pannen.find((p) => STOERT[p.spiel] === was)?.spiel ?? null;
  const voll = alien.traegt !== null || alien.haelt !== null;
  return {
    weg: alien.pflicht !== null, uebersicht, voll,
    faust: ring(alien.eigen?.schlagPause ?? 0, faustPause), horchen: ring(alien.eigen?.horchPause ?? 0, horchPause),
    faustlos: schuld('faustlos'), taub: schuld('taub'),
    glaeser: alien.traegt && !alien.pflicht ? [...glaeser].sort((a, b) => weitZu(a, alien.hand) - weitZu(b, alien.hand)).map((g) => g.nr) : [],
    pannen: alien.pannen.map((p) => p.spiel), davor: voll || alien.pflicht ? null : vorPanne(alien),
  };
}

function menschLage(sicht: Sicht, id: MenschId, f: MenschSicht | null, gier: number, { echos }: Gehoert): MenschLage {
  const tat: Tat = f ? wasTutTun(sicht, f) : { art: 'nichts', stand: null, laeuft: false };
  return {
    leben: GLASWERTE.leben - (sicht.stand.find((s) => s.id === id)?.faenge ?? 0),
    drin: f !== null,
    frei: f !== null && !['zappeln', 'helfen', 'warten', 'unterwegs'].includes(tat.art),
    // Unter der Erde sieht es niemanden, aber es spürt jeden: „Versteckt“ wäre dort ein falsches Versprechen.
    versteckt: f?.geheim?.verdeckt === true && f.imGlas === null && !untenDrin(f.y),
    ziel: f && zielVon(sicht, f, gier),
    horcht: horchlage(sicht, f, echos),
    tat: { ...tat, stand: tat.stand === null ? null : hundertstel(tat.stand) },
  };
}

/** Wie das eigene Bild gerade steht. */
export interface Blick { gier: number; uebersicht: boolean }

export function lageAus(sicht: Sicht, seit: Seit, blick: Blick = { gier: Math.PI, uebersicht: false }, gehoert: Gehoert = STILLE): Lage {
  const { ich } = sicht, istAlien = ich.rolle === 'alien';
  const f = ich.mensch === null ? null : sicht.menschen.find((m) => m.id === ich.mensch) ?? null;
  const mensch = ich.mensch === null ? null : menschLage(sicht, ich.mensch, f, blick.gier, gehoert);
  return {
    rolle: ich.rolle, phase: sicht.uhr.phase, rest: Math.ceil(sicht.uhr.rest), schluessel: { ...sicht.schluessel },
    andere: sicht.stand.flatMap((s): Andere[] => {
      if (s.id === ich.mensch || s.lage === 'haus') return [];
      const glas = s.lage === 'glas' ? sicht.glaeser.find((g) => g.insassen.includes(s.id)) : undefined;
      return [{ id: s.id, lage: s.lage, grad: glas && f && f.imGlas === null ? richtung(f, glas, blick.gier) : null }];
    }),
    auswege: auswegeAus(sicht, f, mensch?.ziel ?? null),
    werkzeuge: istAlien ? [] : bedarfAus(sicht),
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
  /** Beim Klettern: wie es mit dem nächsten Zug steht. */
  zug(): Zug | null;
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
