/**
 * Über den Rand steigen und wer gewonnen hat.
 *
 * Aktionen: { art: 'tun', an: true } auf dem Sims (steht am Boden, y = RAND.y): tutAn = { art: 'rand' }, zustand
 *   'steigt_aus'. schritt() zählt `fortschritt`, bei 1 ruft es entkommen() aus welt.ts.
 * Schreibt: Mensch.tutAn/zustand/fortschritt, welt.ergebnis. Sobald ergebnis steht, beendet runde.ts die Runde nach diesem
 *   Takt.
 * - Menschen: zahlEntkommen() >= k.zahlen.muessenEntkommen → { sieger: 'menschen', grund: 'entkommen' }. Das wird zuerst
 *    gefragt: Fällt der letzte Fang in denselben Takt, zählt die Flucht.
 * - Alien: alle noch nicht Entkommenen zugleich im Glas, ab zwei Menschen → 'alleImGlas'; so viele endgültig, dass die
 *    Zahl nicht mehr zu schaffen ist → 'zuWenigUebrig'.
 * - Zeit um setzt runde.ts selbst, wenn hier nichts steht: Wer im letzten Takt entkommt, gewinnt also noch.
 * Meldet: entkommen (über welt.ts); `ende` meldet runde.ts. Zahlen: AUSSTEIGEN.
 *
 * Zusatz für die Anzeige (Sicht.zusatz.wertung): `auszeichnungen`, erst am Ende. Sie beruhen nur auf Gezähltem. Jede gibt es
 * höchstens einmal und jede Person bekommt höchstens eine; hat niemand etwas dafür getan, gibt es sie in dieser Runde nicht.
 */
import { SIMS, liegtUeber } from './arena.js';
import { wirdGefuehrt } from './bewegung.js';
import type { Aktion, BauOrt, BauwerkArt, Ereignis, Kontext, Mensch, MenschId, Punkt3, RegelteilFabrik, Teilsicht, Welt } from './typen.js';
import { entkommen, menschAnSitz, zahlEntkommen } from './welt.js';
import { ALIEN, AUSSTEIGEN, MENSCH } from './werte.js';

/** Gegen die Rundung aufgelaufener Schritte, sonst dauert es manchmal einen Takt länger. */
const EPS = 1e-9;

// ---------------------------------------------------------------- Aussteigen und Sieg

const aufSims = (f: Mensch): boolean => f.amBoden && SIMS.some((s) => Math.abs(s.y - f.y) < 1e-3 && liegtUeber(s, f.x, f.z));

function aussteigen(k: Kontext, dt: number): void {
  for (const f of k.welt.menschen) {
    if (f.ort === 'frei') continue;
    if (f.tutAn?.art === 'rand' && f.zustand === 'steigt_aus' && aufSims(f)) {
      f.fortschritt += dt / AUSSTEIGEN.dauer;
      if (f.fortschritt >= 1 - EPS) entkommen(k, f);
      continue;
    }
    // Losgelassen, losgelaufen oder gepackt: Beim nächsten Mal beginnt es von vorn.
    if (f.tutAn?.art === 'rand') f.tutAn = null;
    if (f.zustand === 'steigt_aus') f.zustand = 'steht';
    f.fortschritt = 0;
  }
}

function entscheiden({ welt, zahlen }: Kontext): void {
  if (welt.ergebnis) return;
  const { menschen } = welt;
  if (zahlEntkommen(welt) >= zahlen.muessenEntkommen) welt.ergebnis = { sieger: 'menschen', grund: 'entkommen' };
  else if (menschen.length > 1 && menschen.every((f) => f.ort === 'frei' || f.imGlas !== null)) welt.ergebnis = { sieger: 'alien', grund: 'alleImGlas' };
  else if (menschen.filter((f) => !f.endgueltig).length < zahlen.muessenEntkommen) welt.ergebnis = { sieger: 'alien', grund: 'zuWenigUebrig' };
}

// ---------------------------------------------------------------- Auszeichnungen

/** Für Menschen in dieser Reihenfolge: Passt jemand auf mehrere, bekommt er eher die obere. */
export const TITEL = {
  meisteBefreiungen: { de: 'Meiste Befreiungen', en: 'Most rescues' },
  meisteBauwerke: { de: 'Meiste Bauwerke', en: 'Most builds' },
  knappsteFlucht: { de: 'Knappste Flucht', en: 'Closest escape' },
  hoechsterSprung: { de: 'Höchster Sprung', en: 'Highest jump' },
  meisteTeile: { de: 'Meiste Teile', en: 'Most parts' },
  laengsteUngefangen: { de: 'Längste Zeit ungefangen', en: 'Longest time uncaught' },
  meisteFaenge: { de: 'Meiste Fänge', en: 'Most catches' },
  schnellsterFang: { de: 'Schnellster Fang', en: 'Fastest catch' },
  meisteAbrisse: { de: 'Meiste Abrisse', en: 'Most demolitions' },
} as const;
export type AuszeichnungArt = keyof typeof TITEL;

export interface Auszeichnung {
  art: AuszeichnungArt;
  sitz: number;
  titel: { de: string; en: string };
  /** Die Zahl dahinter: Anzahl, Meter (Sprung; Abstand der Hand bei der Flucht) oder Sekunden (Zeit ungefangen; vom Griff bis ins Glas). */
  wert: number;
}

/** Was über einen Menschen gezählt wird. null = kam nicht vor. */
interface Zaehler {
  befreiungen: number;
  bauwerke: number;
  teile: number;
  sprung: number;
  /** Laufende und bisher längste Zeit ohne Fang. */
  ungefangen: number;
  laengste: number;
  /** So nah kam die Hand während des Aussteigens. */
  handNah: number;
  flucht: number | null;
}
interface AlienZaehler { faenge: number; abrisse: number; schnellster: number | null }

const rund = (w: number): number => Math.round(w * 100) / 100;

function fuerMenschen(welt: Welt, zaehler: ReadonlyMap<MenschId, Zaehler>): Auszeichnung[] {
  const abEins = (w: number): number | null => (w > 0 ? w : null);
  const wertung: [AuszeichnungArt, (z: Zaehler) => number | null][] = [
    ['meisteBefreiungen', (z) => abEins(z.befreiungen)],
    ['meisteBauwerke', (z) => abEins(z.bauwerke)],
    ['knappsteFlucht', (z) => z.flucht],
    // Aus eigener Kraft springen alle gleich hoch. Erst Ballon oder Feder machen daraus eine Leistung.
    ['hoechsterSprung', (z) => (z.sprung > MENSCH.sprung + EPS ? z.sprung : null)],
    ['meisteTeile', (z) => abEins(z.teile)],
    ['laengsteUngefangen', (z) => abEins(z.laengste)],
  ];
  // Je Auszeichnung alle, die gleichauf an der Spitze liegen. Nur sie kommen in Frage: Der Zweite hat nicht die meisten.
  const spitzen = wertung.map(([art, wert]) => {
    const werte = welt.menschen.flatMap((f) => { const w = wert(zaehler.get(f.id)!); return w === null ? [] : [{ sitz: f.sitz, wert: rund(w) }]; });
    const beste = art === 'knappsteFlucht' ? Math.min(...werte.map((e) => e.wert)) : Math.max(...werte.map((e) => e.wert));
    return werte.filter((e) => e.wert === beste).map((e): Auszeichnung => ({ art, sitz: e.sitz, titel: { ...TITEL[art] }, wert: e.wert }));
  });
  /** Probiert alle Verteilungen (höchstens drei Personen): Möglichst viele gehen nicht leer aus, sonst zählt die Reihenfolge oben. */
  const verteile = (nr: number, vergeben: readonly number[]): Auszeichnung[] => {
    if (nr === spitzen.length) return [];
    let beste: Auszeichnung[] | null = null;
    for (const a of spitzen[nr]!) {
      if (vergeben.includes(a.sitz)) continue;
      const liste = [a, ...verteile(nr + 1, [...vergeben, a.sitz])];
      if (!beste || liste.length > beste.length) beste = liste;
    }
    const ohne = verteile(nr + 1, vergeben);
    return beste && beste.length >= ohne.length ? beste : ohne;
  };
  return verteile(0, []);
}

/** Das Alien ist allein auf seiner Seite, also entscheidet, was seine Runde ausgemacht hat. */
function fuerAlien(welt: Welt, z: AlienZaehler): Auszeichnung[] {
  const ehre = (art: AuszeichnungArt, wert: number): Auszeichnung[] => [{ art, sitz: welt.alien.sitz, titel: { ...TITEL[art] }, wert: rund(wert) }];
  if (z.abrisse > z.faenge) return ehre('meisteAbrisse', z.abrisse);
  // Ein einziger Fang sind nicht „die meisten“.
  if (z.faenge > 1) return ehre('meisteFaenge', z.faenge);
  return z.schnellster === null ? [] : ehre('schnellsterFang', z.schnellster);
}

// ---------------------------------------------------------------- Regelteil

export const wertung: RegelteilFabrik = () => {
  const zaehler = new Map<MenschId, Zaehler>();
  const alien: AlienZaehler = { faenge: 0, abrisse: 0, schnellster: null };
  /** Wer an welcher Stelle gebaut hat. Nach dem Ort, denn die fertige Baustelle ist schon weg, wenn das Bauwerk gemeldet wird. */
  const gebaut = new Map<string, Set<MenschId>>();
  const gegriffenUm = new Map<MenschId, number>();
  let letztesEreignis = 0;
  let auszeichnungen: Auszeichnung[] | null = null;

  const stelle = (art: BauwerkArt, o: Punkt3 | BauOrt): string => [art, o.x, o.y, o.z].join('/');

  function ereignisZaehlen(e: Ereignis): void {
    switch (e.art) {
      case 'befreit': for (const id of e.von) zaehler.get(id)!.befreiungen++; break;
      // Knöpfe sind Geld, keine Teile.
      case 'teilGenommen': if (e.teil !== 'knopf') zaehler.get(e.mensch)!.teile++; break;
      case 'bauwerkFertig': {
        const ort = stelle(e.bauwerk, e);
        for (const id of gebaut.get(ort) ?? []) zaehler.get(id)!.bauwerke++;
        gebaut.delete(ort);
        break;
      }
      case 'gegriffen': gegriffenUm.set(e.mensch, e.um); break;
      case 'imGlas': {
        alien.faenge++;
        zaehler.get(e.mensch)!.ungefangen = 0;
        const um = gegriffenUm.get(e.mensch);
        if (um !== undefined) alien.schnellster = Math.min(alien.schnellster ?? Infinity, e.um - um);
        break;
      }
      case 'entkommen': {
        // Weiter weg war es keine knappe Flucht.
        const z = zaehler.get(e.mensch)!;
        if (z.handNah <= ALIEN.lauerNaehe) z.flucht = z.handNah;
        break;
      }
      case 'bauwerkAbgerissen': alien.abrisse++; break;
    }
  }

  function zaehlen(k: Kontext, dt: number): void {
    const { welt } = k, { hand } = welt.alien;
    for (const f of welt.menschen) {
      const z = zaehler.get(f.id)!;
      if (f.ort === 'frei') continue;
      if (f.imGlas === null) z.laengste = Math.max(z.laengste, z.ungefangen += dt);
      if (!f.amBoden && f.klettertAn === null && !f.hochzug && !wirdGefuehrt(f)) z.sprung = Math.max(z.sprung, f.y - f.absprungY);
      z.handNah = f.zustand === 'steigt_aus' ? Math.min(z.handNah, Math.hypot(hand.x - f.x, hand.z - f.z)) : Infinity;
    }
    for (const b of welt.baustellen) {
      const ort = stelle(b.art, b.ort), wer = gebaut.get(ort) ?? new Set();
      for (const id of b.baut) wer.add(id);
      gebaut.set(ort, wer);
    }
  }

  return {
    name: 'wertung',
    start(k: Kontext): void {
      for (const f of k.welt.menschen) {
        zaehler.set(f.id, { befreiungen: 0, bauwerke: 0, teile: 0, sprung: 0, ungefangen: 0, laengste: 0, handNah: Infinity, flucht: null });
      }
    },
    schritt(k: Kontext, dt: number): void {
      // Vor dem Aussteigen: Danach jubelt die Figur schon, und der letzte Blick auf die Hand fehlte.
      zaehlen(k, dt);
      aussteigen(k, dt);
      for (const e of k.ereignisseSeit(letztesEreignis)) ereignisZaehlen(e);
      letztesEreignis = k.letztesEreignis;
      entscheiden(k);
      // „Zeit um“ setzt runde.ts erst nach diesem Aufruf.
      if (k.welt.ergebnis || k.welt.uhr.rest <= 0) auszeichnungen = [...fuerMenschen(k.welt, zaehler), ...fuerAlien(k.welt, alien)];
    },
    handeln({ welt }: Kontext, sitz: number, aktion: Aktion): boolean {
      const f = menschAnSitz(welt, sitz);
      if (aktion.art !== 'tun' || !aktion.an || !f || !aufSims(f)) return false;
      f.tutAn = { art: 'rand' };
      f.zustand = 'steigt_aus';
      f.fortschritt = 0;
      return true;
    },
    sicht(_k: Kontext): Teilsicht | null {
      return auszeichnungen && { alle: { auszeichnungen: auszeichnungen.map((a) => ({ ...a, titel: { ...a.titel } })) } };
    },
  };
};
