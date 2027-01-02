/**
 * Wie eine Sicht über die Leitung geht, ohne sie zu füllen.
 *
 * Eine volle Sicht wiegt rund 8 kB, 20-mal je Sekunde wären das 160 kB. Das meiste davon weiß das Gerät schon oder kann es
 * ausrechnen. Beide Seiten halten deshalb dieselbe letzte Sicht und tun dasselbe:
 *
 *  1. `laufeWeiter`: was in einem Takt ohne Zutun passiert (Uhr, ablaufende Pausen);
 *  2. darauf kommt der erste Teil der Änderungen (`VORNE`);
 *  3. `leiteAb`: was aus diesem ersten Teil folgt (der eigene Eintrag unter den Menschen);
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
import type { Sicht } from './typen.js';
import { uhrstand } from './uhr.js';
import { DT } from './werte.js';

/**
 * Eine Änderung als JSON: Zahl, Text, Wahrheitswert und null ersetzen. `[x]` ersetzt durch x (Liste oder Objekt). `{…}` ändert
 * die genannten Felder; bei einer Liste sind das die Stellen, `#` ist ihre neue Länge. `-` nennt weggefallene Felder.
 */
export type Aenderung = number | string | boolean | null | [unknown] | { [feld: string]: Aenderung | string[] };
type Behaelter = Record<string, unknown>;

/** Diese Felder zuerst: Aus ihnen folgt, was `leiteAb` für die übrigen vorschlägt. */
const VORNE: ReadonlySet<string> = new Set<keyof Sicht>(['takt', 'zeit', 'uhr', 'ich', 'alien']);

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

const ablaufend = (pause: number): number => Math.max(0, r3(pause - DT));

function laufeWeiter(alt: Sicht): Sicht {
  const zeit = r3(alt.zeit + DT);
  const { eigen } = alt.alien;
  return {
    ...alt, takt: alt.takt + 1, zeit, uhr: { ...alt.uhr, ...uhrstand(alt.uhr, zeit) }, ereignisse: [],
    alien: eigen ? { ...alt.alien, eigen: { griffPause: ablaufend(eigen.griffPause), schlagPause: ablaufend(eigen.schlagPause), horchPause: ablaufend(eigen.horchPause) } } : alt.alien,
  };
}

function leiteAb(s: Sicht): Sicht {
  const { figur, mensch } = s.ich;
  if (!figur) return s;
  const { flitzer: fl } = s;
  return {
    ...s,
    // Er macht seinem Fahrer alles nach.
    flitzer: fl && figur.fahrt && fl.fahrer === mensch ? { ...fl, x: r3(figur.x), y: r3(figur.y), z: r3(figur.z), winkel: r3(figur.winkel), tempo: r3(figur.tempo) } : fl,
    menschen: s.menschen.map((m) => (m.id !== mensch ? m : {
      ...m, x: r3(figur.x), y: r3(figur.y), z: r3(figur.z), winkel: r3(figur.winkel), tempo: r3(figur.tempo), vy: r3(figur.vy),
      amBoden: figur.amBoden, zustand: figur.zustand, gang: figur.gang?.nr ?? null,
    })),
  };
}

/** Dass eine nur die Änderungen trägt, steht nicht eigens dabei: 20-mal je Sekunde wären das 260 Byte für nichts. */
export type Sichtpost = { voll: true; s: Sicht } | { voll?: false; s: { [feld: string]: Aenderung } };

export class Sichtsender {
  /** Was das Gerät nach der letzten Nachricht hat. */
  private da: Sicht | null = null;

  nachricht(sicht: Sicht): string {
    const alt = this.da;
    // Eine eigene Fassung: Die Runde darf an ihrer weiterrechnen, ohne dass sich hier mitverschiebt, was das Gerät hat.
    // Nur die Abdrücke nicht: Die ändern sich nie, und dasselbe Objekt ist beim Vergleichen sofort gleich.
    this.da = { ...structuredClone({ ...sicht, spuren: [] }), spuren: [...sicht.spuren] };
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
    sammle(leiteAb({ ...weiter, uhr: sicht.uhr, ich: sicht.ich, alien: sicht.alien }), false);
    return JSON.stringify({ t: 'sicht', s });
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
