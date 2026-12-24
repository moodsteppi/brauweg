/**
 * Wie eine Sicht über die Leitung geht, ohne sie zu füllen.
 *
 * Eine volle Sicht wiegt rund 4 kB, 20-mal je Sekunde wären das 80 kB. Das meiste davon weiß das Gerät schon oder kann es
 * ausrechnen. Beide Seiten halten deshalb dieselbe letzte Sicht und tun dasselbe:
 *
 *  1. `laufeWeiter`: was in einem Takt ohne Zutun passiert (Uhr, Zug, ablaufende Pausen);
 *  2. darauf kommt der erste Teil der Änderungen (`VORNE`);
 *  3. `leiteAb`: was aus diesem ersten Teil folgt (der eigene Eintrag unter den Menschen, die Ladung auf den Wagen);
 *  4. darauf kommt der Rest.
 *
 * Geschickt wird nur, worin die echte Sicht davon abweicht. Rechnet eine Seite einmal anders, etwa weil ein Browser den
 * Sinus in der letzten Stelle anders rundet, steht für einen Takt ein Tausendstel daneben: Alles Gerechnete entsteht in jedem
 * Takt neu aus geschickten Zahlen, nichts läuft auseinander.
 *
 * WebSocket liefert der Reihe nach und lückenlos, deshalb braucht es keine Bestätigung. Eine neue Leitung beginnt mit einem
 * neuen Sichtsender und damit wieder voll.
 *
 * Verborgenes bleibt verborgen: Gerechnet wird nur mit dem, was das Gerät in seiner gefilterten Sicht (sicht.ts) schon hat.
 */
import { WAGENMASS, gleisOrt } from './arena.js';
import { zugSchritt } from './nachschub/zug.js';
import type { Sicht } from './typen.js';
import { DT, RUNDE } from './werte.js';

/**
 * Eine Änderung als JSON: Zahl, Text, Wahrheitswert und null ersetzen. `[x]` ersetzt durch x (Liste oder Objekt). `{…}` ändert
 * die genannten Felder; bei einer Liste sind das die Stellen, `#` ist ihre neue Länge. `-` nennt weggefallene Felder.
 */
export type Aenderung = number | string | boolean | null | [unknown] | { [feld: string]: Aenderung | string[] };
type Behaelter = Record<string, unknown>;

/** Diese Felder zuerst: Aus ihnen folgt, was `leiteAb` für die übrigen vorschlägt. */
const VORNE: ReadonlySet<string> = new Set<keyof Sicht>(['takt', 'zeit', 'uhr', 'ich', 'nachschub', 'alien']);

const r3 = (v: number): number => Math.round(v * 1000) / 1000 || 0;
const istBehaelter = (v: unknown): v is Behaelter => typeof v === 'object' && v !== null;

/** undefined = gleich. */
function unterschied(alt: unknown, neu: unknown): Aenderung | undefined {
  if (alt === neu) return undefined;
  if (!istBehaelter(neu)) return neu as Aenderung;
  if (!istBehaelter(alt) || Array.isArray(alt) !== Array.isArray(neu)) return [neu];
  const aus: { [feld: string]: Aenderung | string[] } = {};
  let anders = false;
  for (const feld in neu) {
    const u = feld in alt ? unterschied(alt[feld], neu[feld]) : istBehaelter(neu[feld]) ? [neu[feld]] as [unknown] : neu[feld] as Aenderung;
    if (u === undefined) continue;
    aus[feld] = u;
    anders = true;
  }
  if (Array.isArray(neu)) {
    if (neu.length !== (alt as unknown as unknown[]).length) { aus['#'] = neu.length; anders = true; }
  } else {
    const weg = Object.keys(alt).filter((feld) => !(feld in neu));
    if (weg.length > 0) { aus['-'] = weg; anders = true; }
  }
  return anders ? aus : undefined;
}

/** Wendet eine Änderung an. Unverändertes wird geteilt, nichts Altes wird beschrieben: Das Bild gleitet noch darin. */
function wende(alt: unknown, u: Aenderung): unknown {
  if (!istBehaelter(u)) return u;
  if (Array.isArray(u)) return u[0];
  if (Array.isArray(alt)) {
    const liste = alt.slice(0, typeof u['#'] === 'number' ? u['#'] : undefined);
    for (const [stelle, wert] of Object.entries(u)) if (stelle !== '#') liste[Number(stelle)] = wende(alt[Number(stelle)], wert as Aenderung);
    return liste;
  }
  const neu: Behaelter = { ...(alt as Behaelter) };
  for (const [feld, wert] of Object.entries(u)) if (feld !== '-') neu[feld] = wende(neu[feld], wert as Aenderung);
  if (Array.isArray(u['-'])) for (const feld of u['-']) delete neu[feld as string];
  return neu;
}

const istFort = (s: Sicht): boolean => s.ich.rolle === 'alien' && s.alien.pflicht !== null && s.alien.pflicht.stufe !== 'ruf';
const ablaufend = (pause: number): number => Math.max(0, r3(pause - DT));

function laufeWeiter(alt: Sicht): Sicht {
  const zeit = r3(alt.zeit + DT), rest = Math.max(0, r3(alt.uhr.dauer - zeit)), phase = rest <= RUNDE.endspurt ? 'endspurt' : 'spiel';
  const { eigen } = alt.alien;
  return {
    ...alt, takt: alt.takt + 1, zeit, uhr: { ...alt.uhr, rest, phase }, ereignisse: [],
    nachschub: istFort(alt) ? alt.nachschub : { ...alt.nachschub, zug: zugSchritt(alt.nachschub.zug, zeit, DT, phase === 'endspurt') },
    alien: eigen ? {
      ...alt.alien,
      eigen: { ...eigen, griffPause: ablaufend(eigen.griffPause), klopfPause: ablaufend(eigen.klopfPause), schuettelPause: ablaufend(eigen.schuettelPause) },
    } : alt.alien,
  };
}

function leiteAb(s: Sicht): Sicht {
  const { figur, mensch } = s.ich, { zug } = s.nachschub;
  return {
    ...s,
    menschen: figur ? s.menschen.map((m) => (m.id !== mensch ? m : {
      ...m, x: r3(figur.x), y: r3(figur.y), z: r3(figur.z), winkel: r3(figur.winkel), tempo: r3(figur.tempo), vy: r3(figur.vy),
      amBoden: figur.amBoden, zustand: figur.zustand, klettertAn: figur.klettertAn, haende: figur.haende,
    })) : s.menschen,
    teile: s.teile.some((t) => t.wagen !== null) ? s.teile.map((t) => {
      if (t.wagen === null || zug.wagen[t.wagen]?.gehoben) return t;
      const { x, z } = gleisOrt(zug.strecke - t.wagen * WAGENMASS.abstand);
      return { ...t, x: r3(x), y: WAGENMASS.h, z: r3(z) };
    }) : s.teile,
  };
}

export type Sichtpost = { voll: true; s: Sicht } | { voll: false; s: { [feld: string]: Aenderung } };

export class Sichtsender {
  /** Was das Gerät nach der letzten Nachricht hat. */
  private da: Sicht | null = null;

  nachricht(sicht: Sicht): string {
    const alt = this.da;
    // Eine eigene Fassung: Die Runde darf an ihrer weiterrechnen, ohne dass sich hier mitverschiebt, was das Gerät hat.
    this.da = structuredClone(sicht);
    if (!alt) return JSON.stringify({ t: 'sicht', voll: true, s: sicht });
    const s: { [feld: string]: Aenderung } = {};
    const sammle = (vermutet: Sicht, vorne: boolean): void => {
      for (const feld of Object.keys(sicht) as (keyof Sicht)[]) {
        if (VORNE.has(feld) !== vorne) continue;
        const u = unterschied(vermutet[feld], sicht[feld]);
        if (u !== undefined) s[feld] = u as Aenderung;
      }
    };
    const weiter = laufeWeiter(alt);
    sammle(weiter, true);
    sammle(leiteAb({ ...weiter, uhr: sicht.uhr, ich: sicht.ich, nachschub: sicht.nachschub, alien: sicht.alien }), false);
    return JSON.stringify({ t: 'sicht', voll: false, s });
  }
}

/** Gegenstück im Gerät. null, solange noch keine volle Sicht da war. */
export function sichtErgaenzen(alt: Sicht | null, n: Sichtpost): Sicht | null {
  if (n.voll) return n.s;
  if (!alt) return null;
  const { s } = n;
  const mit = (sicht: Sicht, vorne: boolean): Sicht => {
    const neu = { ...sicht } as unknown as Behaelter;
    for (const [feld, u] of Object.entries(s)) if (VORNE.has(feld) === vorne) neu[feld] = wende(neu[feld], u);
    return neu as unknown as Sicht;
  };
  return mit(leiteAb(mit(laufeWeiter(alt), true)), false);
}
