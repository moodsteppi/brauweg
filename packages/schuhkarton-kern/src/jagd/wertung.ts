/**
 * Wer gewonnen hat und wofür es eine Auszeichnung gibt.
 *
 * Aktionen: keine. Schreibt: welt.ergebnis. Sobald es steht, beendet runde.ts die Runde nach diesem Takt.
 * Gespielt wird, solange noch jemand im Haus oder im Garten ist. Wer zu oft gefangen wurde, ist allein raus (fangen.ts), die anderen
 * machen weiter, auch wenn die Mehrheit schon feststeht: Jeder soll zu Ende spielen dürfen. Danach entscheidet die Mehrheit (`siegerVon`):
 * - Mehr sind draußen als nicht → die Menschen. Das Alien hat mehr behalten → das Alien. Genau die Hälfte → unentschieden.
 * - Der Grund sagt, wie es dazu kam: 'entkommen' (alle draußen), 'dreimalGefangen' (alle behalten) oder 'geteilt'.
 * - Zeit um setzt runde.ts selbst, wenn hier nichts steht: Wer im letzten Takt entkommt, zählt also noch. Wer dann noch drin ist,
 *    bleibt beim Alien.
 *
 * Zusatz für die Anzeige (Sicht.zusatz.wertung), erst am Ende: `entkommen` nennt alle, die draußen sind, den Ersten zuerst; danach stehen sie auf dem Treppchen.
 * Und `auszeichnungen`. Sie beruhen nur auf Gezähltem. Jede gibt es
 * höchstens einmal und jede Person bekommt höchstens eine; hat niemand etwas dafür getan, gibt es sie in dieser Runde nicht.
 */
import { DURCHGAENGE, imKarton } from './arena.js';
import { DARUEBER } from './fliegerlage.js';
import { siehtStelle } from './sicht.js';
import { imGarten } from './welt.js';
import type { Aktion, Ereignis, Kontext, Mensch, MenschId, RegelteilFabrik, Teilsicht, Welt } from './typen.js';
import { ALIEN } from './werte.js';

/** Wer nicht draußen ist, zählt für das Alien. */
export function siegerVon(menschen: readonly Pick<Mensch, 'ort'>[]): 'menschen' | 'alien' | 'unentschieden' {
  const frei = menschen.filter((f) => f.ort === 'frei').length, behalten = menschen.length - frei;
  return frei > behalten ? 'menschen' : frei < behalten ? 'alien' : 'unentschieden';
}

function entscheiden({ welt }: Kontext): void {
  if (welt.ergebnis) return;
  const { menschen } = welt, frei = menschen.filter((f) => f.ort === 'frei').length;
  if (menschen.some((f) => f.ort === 'haus')) return;
  welt.ergebnis = { sieger: siegerVon(menschen), grund: frei === menschen.length ? 'entkommen' : frei === 0 ? 'dreimalGefangen' : 'geteilt' };
}

// ---------------------------------------------------------------- Auszeichnungen

/** Für Menschen in dieser Reihenfolge: Passt jemand auf mehrere, bekommt er eher die obere. */
export const TITEL = {
  tueroeffner: { de: 'Türöffner', en: 'Door opener' },
  knappsteFlucht: { de: 'Knappste Flucht', en: 'Closest escape' },
  schnellsterAusbruch: { de: 'Schnellster Ausbruch', en: 'Fastest breakout' },
  bestesVersteck: { de: 'Bestes Versteck', en: 'Best hiding spot' },
  laengsteUngefangen: { de: 'Längste Zeit ungefangen', en: 'Longest time uncaught' },
  flugkapitaen: { de: 'Flugkapitän', en: 'Flight captain' },
  meisteFaenge: { de: 'Meiste Fänge', en: 'Most catches' },
  schnellsterFang: { de: 'Schnellster Fang', en: 'Fastest catch' },
} as const;
export type AuszeichnungArt = keyof typeof TITEL;

export interface Auszeichnung {
  art: AuszeichnungArt;
  sitz: number;
  titel: { de: string; en: string };
  /** Die Zahl dahinter: Anzahl, Meter (Abstand der Hand bei der Flucht) oder Sekunden (geknackt, versteckt, ungefangen, im Schuhkarton, geflogen; vom Griff bis dort hinein). */
  wert: number;
}

/** Was über einen Menschen gezählt wird. null = kam nicht vor. */
interface Zaehler {
  /** So lange sitzt er schon im Schuhkarton, und so schnell war er bisher einmal wieder draußen. */
  drin: number;
  ausbruch: number | null;
  /** Sekunden an Kästchen und Ausgängen. */
  geknackt: number;
  /** Sekunden im Versteck, während das Licht der Hand darauf lag. */
  versteckt: number;
  /** Laufende und bisher längste Zeit ohne Fang. */
  ungefangen: number;
  laengste: number;
  /** So nah kam die Hand auf dem Weg durch den letzten Ausgang und den Garten. */
  handNah: number;
  flucht: number | null;
  /** So lange war er im Papierflugzeug in der Luft, und so lange, wenn er damit entkam. */
  geflogen: number;
  davon: number | null;
}
interface AlienZaehler { faenge: number; schnellster: number | null }

const rund = (w: number): number => Math.round(w * 100) / 100;

function fuerMenschen(welt: Welt, zaehler: ReadonlyMap<MenschId, Zaehler>): Auszeichnung[] {
  const abEins = (w: number): number | null => (w > 0 ? w : null);
  const wertung: [AuszeichnungArt, (z: Zaehler) => number | null][] = [
    ['tueroeffner', (z) => abEins(z.geknackt)],
    // Zuerst: Schwerer kommt niemand hinaus.
    ['flugkapitaen', (z) => z.davon],
    ['knappsteFlucht', (z) => z.flucht],
    ['schnellsterAusbruch', (z) => z.ausbruch],
    ['bestesVersteck', (z) => abEins(z.versteckt)],
    ['laengsteUngefangen', (z) => abEins(z.laengste)],
  ];
  // Je Auszeichnung alle, die gleichauf an der Spitze liegen. Nur sie kommen in Frage: Der Zweite hat nicht die meisten.
  const spitzen = wertung.map(([art, wert]) => {
    const werte = welt.menschen.flatMap((f) => { const w = wert(zaehler.get(f.id)!); return w === null ? [] : [{ sitz: f.sitz, wert: rund(w) }]; });
    const beste = art === 'knappsteFlucht' || art === 'schnellsterAusbruch' ? Math.min(...werte.map((e) => e.wert)) : Math.max(...werte.map((e) => e.wert));
    return werte.filter((e) => e.wert === beste).map((e): Auszeichnung => ({ art, sitz: e.sitz, titel: { ...TITEL[art] }, wert: e.wert }));
  });
  /** Probiert alle Verteilungen: Möglichst viele gehen nicht leer aus, sonst zählt die Reihenfolge oben. */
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

/** Allein entscheidet, was seine Runde ausgemacht hat. Zu zweit bekommt das eine den Titel für die meisten Fänge, das andere den für den schnellsten; bei Gleichstand das erste. */
function fuerAliens(welt: Welt, zaehler: readonly AlienZaehler[]): Auszeichnung[] {
  const ehre = (art: AuszeichnungArt, nr: number, wert: number): Auszeichnung => ({ art, sitz: welt.aliens[nr]!.sitz, titel: { ...TITEL[art] }, wert: rund(wert) });
  const meiste = zaehler.reduce((a, z, i) => (z.faenge > (zaehler[a]?.faenge ?? 1) ? i : a), -1);
  const schnell = zaehler.reduce((a, z, i) => (i !== meiste && z.schnellster !== null && z.schnellster < (zaehler[a]?.schnellster ?? Infinity) ? i : a), -1);
  // Ein einziger Fang sind nicht „die meisten“.
  return [...(meiste < 0 ? [] : [ehre('meisteFaenge', meiste, zaehler[meiste]!.faenge)]), ...(schnell < 0 ? [] : [ehre('schnellsterFang', schnell, zaehler[schnell]!.schnellster!)])];
}

// ---------------------------------------------------------------- Regelteil

export const wertung: RegelteilFabrik = () => {
  const zaehler = new Map<MenschId, Zaehler>();
  let aliens: AlienZaehler[] = [];
  const gegriffenUm = new Map<MenschId, number>();
  let letztesEreignis = 0;
  /** Wer draußen ist, in der Reihenfolge, in der sie es schafften. */
  const draussen: MenschId[] = [];
  let auszeichnungen: Auszeichnung[] | null = null;

  function ereignisZaehlen(e: Ereignis): void {
    switch (e.art) {
      case 'gegriffen': gegriffenUm.set(e.mensch, e.um); break;
      case 'imKarton': {
        const alien = aliens[e.alien ?? 0]!;
        alien.faenge++;
        zaehler.get(e.mensch)!.ungefangen = zaehler.get(e.mensch)!.drin = 0;
        const um = gegriffenUm.get(e.mensch);
        if (um !== undefined) alien.schnellster = Math.min(alien.schnellster ?? Infinity, e.um - um);
        break;
      }
      case 'durchgang': {
        const z = zaehler.get(e.mensch)!;
        // Über die Leiter ist keine Leistung, und gemeldet wird sie schon am Fuß. Durchs Startloch läuft jeder.
        const { karton, art } = DURCHGAENGE[e.durchgang]!;
        if (art === 'startloch') z.drin = 0;
        else if (karton && art !== 'leiter') { z.ausbruch = Math.min(z.ausbruch ?? Infinity, z.drin); z.drin = 0; }
        break;
      }
      case 'entkommen': {
        draussen.push(e.mensch);
        // Weiter weg war es keine knappe Flucht.
        const z = zaehler.get(e.mensch)!;
        if (z.handNah <= ALIEN.knapp) z.flucht = z.handNah;
        if (e.tor === DARUEBER) z.davon = z.geflogen;
        break;
      }
    }
  }

  function zaehlen({ welt }: Kontext, dt: number): void {
    for (const f of welt.menschen) {
      const z = zaehler.get(f.id)!;
      if (f.ort !== 'haus') continue;
      if (imKarton(f)) z.drin += dt;
      else {
        z.laengste = Math.max(z.laengste, z.ungefangen += dt);
      }
      if (f.zustand === 'knackt') z.geknackt += dt;
      if (f.zustand === 'fliegt') z.geflogen += dt; else z.geflogen = 0;
      if (f.verdeckt && !imKarton(f) && !f.gang && welt.aliens.some((alien) => siehtStelle({ alien, pannen: welt.pannen }, f))) z.versteckt += dt;
      z.handNah = (f.gang && DURCHGAENGE[f.gang.nr]!.hinaus) || imGarten(f) ? Math.min(z.handNah, ...welt.aliens.map(({ hand }) => Math.hypot(hand.x - f.x, hand.z - f.z, f.luftweg ? f.y : 0))) : Infinity;
    }
  }

  return {
    name: 'wertung',
    start(k: Kontext): void {
      aliens = k.welt.aliens.map(() => ({ faenge: 0, schnellster: null }));
      for (const f of k.welt.menschen) zaehler.set(f.id, { drin: 0, ausbruch: null, geknackt: 0, versteckt: 0, ungefangen: 0, laengste: 0, handNah: Infinity, flucht: null, geflogen: 0, davon: null });
    },
    schritt(k: Kontext, dt: number): void {
      // Erst die Ereignisse: Wer in diesem Takt durchs Tor lief, dessen letzter Abstand zur Hand steht noch vom Takt davor.
      for (const e of k.ereignisseSeit(letztesEreignis)) ereignisZaehlen(e);
      letztesEreignis = k.letztesEreignis;
      zaehlen(k, dt);
      entscheiden(k);
      // „Zeit um“ setzt runde.ts erst nach diesem Aufruf.
      if (k.welt.ergebnis || k.welt.uhr.rest <= 0) auszeichnungen = [...fuerMenschen(k.welt, zaehler), ...fuerAliens(k.welt, aliens)];
    },
    handeln(_k: Kontext, _sitz: number, _aktion: Aktion): boolean { return false; },
    sicht(_k: Kontext): Teilsicht | null {
      return auszeichnungen && { alle: { entkommen: [...draussen], auszeichnungen: auszeichnungen.map((a) => ({ ...a, titel: { ...a.titel } })) } };
    },
  };
};
