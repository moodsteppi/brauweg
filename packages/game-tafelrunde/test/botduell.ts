/**
 * Sitzduell: Spielt eine geaenderte Fassung des Bots staerker?
 *
 * Ein Sitz spielt mit der NEUEN Fassung, alle uebrigen mit der ALTEN, und der
 * neue Sitz geht reihum. Der Kern steht hier und nicht im Werkzeug, aus
 * demselben Grund wie bei messen.ts und aufstellungsduell.ts:
 * `werkzeug/botduell.mjs` und `test/botduell.test.ts` benutzen beide diese
 * Datei. Die Partieschleife ist die aus messen.ts (`spieleParte`).
 *
 * REGELN UND KAMPF KOMMEN IMMER AUS DER ALTEN FASSUNG, an jedem Sitz. Aus der
 * neuen kommt allein `botZug`. Sonst waere nicht zu sagen, ob der Bot besser
 * entscheidet oder das Spiel ein anderes ist.
 *
 * EINE SITZRUNDE IST EINE SAAT. Dieselbe Partie wird so oft gespielt, wie
 * Sitze am Tisch sind, und jedes Mal sitzt die neue Fassung woanders. Was an
 * der Saat oder am Platz haengt, hebt sich damit heraus: Zwei gleiche
 * Fassungen ergeben nicht ungefaehr, sondern genau die Erwartung.
 */

import {
  type Besetzung,
  type Bot,
  type Regelwerk,
  ACHT_SITZE,
  spieleParte,
} from './messen.js';
import type { TafelrundeAktion } from '../src/index.js';

/** Eine gebaute Fassung: ihr Regelwerk (index.js) und ihr Bot (bot.js). */
export interface Fassung {
  readonly regelwerk: Regelwerk;
  readonly bot: Bot;
}

export interface Duellauftrag {
  readonly alt: Fassung;
  readonly neu: Fassung;
  /** Partien JE Saatbasis, ein Vielfaches der Sitzzahl. */
  readonly partien: number;
  readonly saatBasen: readonly string[];
  readonly sitzzahl: number;
  readonly besetzung: Besetzung;
}

export interface Duellzeile {
  readonly partien: number;
  /** Partien mit eindeutigem ersten Platz. Nur die zaehlen. */
  readonly entschieden: number;
  /** Eindeutige erste Plaetze der neuen Fassung. */
  readonly siege: number;
  /** Siege bei gleicher Staerke: `entschieden` durch die Zahl der Sitze. */
  readonly erwartet: number;
  /**
   * Standardfehler von `siege - erwartet`, aus der Streuung ZWISCHEN den
   * Sitzrunden. Null, solange es nur eine Sitzrunde gibt.
   *
   * Nicht die Binomialformel: Die Partien einer Sitzrunde teilen sich die Saat
   * und sind nicht unabhaengig. Entscheiden beide Fassungen fast immer gleich,
   * ist der wahre Fehler viel kleiner als die Formel sagt.
   */
  readonly standardfehler: number | null;
  /**
   * Die Binomialformel zum Vergleich, als waeren alle Partien unabhaengig. So
   * sind die aelteren Duelle in bot.ts und den Messberichten angegeben.
   */
  readonly standardfehlerUnabhaengig: number;
}

export interface Duellbefund {
  readonly sitzzahl: number;
  readonly gesamt: Duellzeile;
  readonly jeSaatbasis: readonly (Duellzeile & { readonly saatBasis: string })[];
  /** Erste Stelle, an der die Regeln der Fassungen abweichen, sonst null. */
  readonly regelabweichung: string | null;
}

/** Die beiden Fassungen lassen sich nicht an einen Tisch setzen. */
export class Unvereinbar extends Error {}

// ---------------------------------------------------------------------------
// Passen die Fassungen zusammen?
// ---------------------------------------------------------------------------

/**
 * Die Felder jeder Aktion. Die alte Fassung ueberginge ein Feld, das sie nicht
 * kennt, stillschweigend, und der Zug der neuen waere ein anderer als gemeint.
 */
const AKTIONSFELDER: Record<TafelrundeAktion['typ'], readonly string[]> = {
  kaufen: ['platz'],
  neuwuerfeln: [],
  levelAuf: [],
  verschieben: ['nach', 'von'],
  verkaufen: ['ort'],
  bereit: [],
};

/** Die Felder, in denen ein `Ort` steht. Fuer ihn gilt dasselbe wie oben. */
const ORTSFELDER = ['von', 'nach', 'ort'];

const hatGenau = (wert: unknown, felder: readonly string[]): boolean =>
  typeof wert === 'object' && wert !== null && Object.keys(wert).sort().join() === felder.join();

function pruefeAktion(aktion: TafelrundeAktion): void {
  const { typ, ...rest } = (aktion ?? {}) as TafelrundeAktion;
  const bekannt = Object.hasOwn(AKTIONSFELDER, typ) ? AKTIONSFELDER[typ] : null;
  if (
    bekannt === null ||
    !hatGenau(rest, bekannt) ||
    Object.entries(rest).some(
      ([feld, wert]) => ORTSFELDER.includes(feld) && !hatGenau(wert, ['bereich', 'platz']),
    )
  ) {
    throw new Unvereinbar(`Unbekannte Aktion eines Bots: ${JSON.stringify(aktion)}`);
  }
}

interface Abweichung {
  /** Andere Felder oder Feldtypen. Damit rechnet der Bot falsch. */
  form: string | null;
  /** Gleiche Form, andere Zahl. */
  wert: string | null;
}

/**
 * Sucht die erste Abweichung in der Form und die erste im Wert.
 *
 * Null gegen etwas und verschieden lange Listen gelten als Wert: Ein leerer
 * Brettplatz neben einem besetzten ist ein anderer Stand, kein anderes Spiel.
 */
function vergleiche(alt: unknown, neu: unknown, pfad: string, fund: Abweichung): void {
  if (Object.is(alt, neu)) return;
  if (alt === null || neu === null) {
    fund.wert ??= pfad;
    return;
  }
  if (typeof alt !== typeof neu || Array.isArray(alt) !== Array.isArray(neu)) {
    fund.form ??= pfad;
    return;
  }
  if (typeof alt !== 'object') {
    fund.wert ??= pfad;
    return;
  }
  // Die Kampfprotokolle sieht kein Bot: In der Vorbereitung ist die Liste leer.
  // Ihre Ereignisse haben je nach Art andere Felder, das ist keine andere Form.
  if (pfad.endsWith('.kaempfe')) {
    if (JSON.stringify(alt) !== JSON.stringify(neu)) fund.wert ??= pfad;
    return;
  }
  const a = alt as Record<string, unknown>;
  const n = neu as Record<string, unknown>;
  // `art` unterscheidet Varianten mit verschiedenen Feldern (Markeneffekte). Eine
  // andere Variante ist ein anderer Wert; ihre Felder zu vergleichen hiesse,
  // jede geaenderte Marke fuer eine andere Form zu halten.
  if (typeof a['art'] === 'string' && typeof n['art'] === 'string' && a['art'] !== n['art']) {
    fund.wert ??= `${pfad}.art`;
    return;
  }
  const liste = Array.isArray(alt);
  for (const feld of new Set([...Object.keys(a), ...Object.keys(n)])) {
    const stelle = `${pfad}.${feld}`;
    if (Object.hasOwn(a, feld) && Object.hasOwn(n, feld)) {
      vergleiche(a[feld], n[feld], stelle, fund);
    } else if (liste) {
      fund.wert ??= stelle;
    } else {
      fund.form ??= stelle;
    }
  }
}

/**
 * Spielt EINE Partie nach beiden Regelwerken zugleich, mit denselben Zuegen,
 * und vergleicht nach jedem Zug Zustand und Sicht.
 *
 * Andere Form (Felder, Einheiten, abgewiesene Zuege): `Unvereinbar`. Der neue
 * Bot laese aus der alten Sicht ein Feld, das dort fehlt, und rechnete mit
 * `undefined` weiter, ohne dass etwas umfaellt. Gleiche Form, andere Werte:
 * messbar, aber der neue Bot rechnet mit Zahlen, die am Tisch nicht gelten —
 * die Stelle kommt zurueck und gehoert in die Ausgabe.
 *
 * NACH DER ERSTEN WERTABWEICHUNG GEHT DER FORMVERGLEICH WEITER: Einheiten auf
 * Bank und Brett gibt es am Partiebeginn noch gar nicht, und ein Feld mehr an
 * ihnen bliebe sonst hinter jeder geaenderten Zahl unbemerkt.
 *
 * LEHNT DIE NEUE ETWAS AB, kommt es darauf an, WO ein Wert abwich. In Partie
 * oder Sicht: Die Partien sind auseinandergelaufen, die Ablehnung sagt nichts
 * mehr ueber die Form, und der Vergleich endet still. Nur in `DEFAULT_REGELN`:
 * Beide spielen trotzdem nach den alten Regeln und stehen gleich, also
 * `Unvereinbar`. Deshalb wird diese Abweichung getrennt gemerkt.
 */
export function pruefePassung(
  alt: Fassung,
  neu: Fassung,
  sitze: readonly number[],
  besetzung: Besetzung,
  saat: string,
): string | null {
  const a = alt.regelwerk;
  const n = neu.regelwerk;
  const regelfund: Abweichung = { form: null, wert: null };
  const spielfund: Abweichung = { form: null, wert: null };
  const pruefe = (links: unknown, rechts: unknown, wo: string, fund = spielfund): void => {
    vergleiche(links, rechts, wo, fund);
    if (fund.form !== null) {
      throw new Unvereinbar(`Zustand oder Sicht haben eine andere Form: ${fund.form}`);
    }
  };

  pruefe(a.DEFAULT_REGELN, n.DEFAULT_REGELN, 'DEFAULT_REGELN', regelfund);

  // `spieleParte` fuehrt die alte Partie, die neue bekommt dieselben Zuege.
  // Null heisst: Sie konnte nicht mehr folgen.
  let mit: ReturnType<Regelwerk['erstellePartie']> | null = null;
  const schritt = <T extends ReturnType<Regelwerk['erstellePartie']>>(
    stand: T,
    weiter: () => T,
    was: string,
  ): T => {
    const sitzeAmZug = stand.phase === 'vorbereitung' ? a.lebendeSitze(stand) : [];
    let sichten: unknown[];
    try {
      const neuerStand = weiter();
      sichten = sitzeAmZug.map((sitz) => n.sichtFuer(neuerStand, sitz));
      mit = neuerStand;
    } catch (fehler) {
      if (spielfund.wert === null) {
        throw new Unvereinbar(`Die neue Fassung nimmt nicht an: ${was} (${String(fehler)})`);
      }
      mit = null;
      return stand;
    }
    pruefe(stand, mit, 'partie');
    sitzeAmZug.forEach((sitz, i) => pruefe(a.sichtFuer(stand, sitz), sichten[i], 'sicht'));
    return stand;
  };

  const gleichschritt: Regelwerk = {
    ...a,
    erstellePartie: (...werte) =>
      schritt(a.erstellePartie(...werte), () => n.erstellePartie(...werte), 'Partiebeginn'),
    fuehreAus: (partie, sitz, aktion) => {
      const stand = a.fuehreAus(partie, sitz, aktion);
      const vorher = mit;
      if (vorher === null) return stand;
      return schritt(stand, () => n.fuehreAus(vorher, sitz, aktion), JSON.stringify(aktion));
    },
    loeseKampfAuf: (partie) => {
      const stand = a.loeseKampfAuf(partie);
      const vorher = mit;
      if (vorher === null) return stand;
      return schritt(stand, () => n.loeseKampfAuf(vorher), 'Kampfabrechnung');
    },
  };
  spieleParte(saat, sitze, besetzung, a.DEFAULT_REGELN, undefined, false, {
    regelwerk: gleichschritt,
    bots: [alt.bot],
  });
  return regelfund.wert ?? spielfund.wert;
}

// ---------------------------------------------------------------------------
// Das Duell
// ---------------------------------------------------------------------------

/** Was eine Sitzrunde ergeben hat. */
export interface Sitzrunde {
  readonly siege: number;
  readonly entschieden: number;
}

export function werteAus(runden: readonly Sitzrunde[], sitzzahl: number): Duellzeile {
  const siege = runden.reduce((s, r) => s + r.siege, 0);
  const entschieden = runden.reduce((s, r) => s + r.entschieden, 0);
  const abstaende = runden.map((r) => r.siege - r.entschieden / sitzzahl);
  const mittel = abstaende.reduce((s, d) => s + d, 0) / runden.length;
  const quadrate = abstaende.reduce((s, d) => s + (d - mittel) ** 2, 0);
  const anteil = 1 / sitzzahl;
  return {
    partien: runden.length * sitzzahl,
    entschieden,
    siege,
    erwartet: entschieden / sitzzahl,
    standardfehler:
      runden.length < 2 ? null : Math.sqrt((runden.length * quadrate) / (runden.length - 1)),
    standardfehlerUnabhaengig: Math.sqrt(entschieden * anteil * (1 - anteil)),
  };
}

export function botduell(auftrag: Duellauftrag): Duellbefund {
  const { alt, neu, partien, saatBasen, sitzzahl, besetzung } = auftrag;
  if (!Number.isInteger(sitzzahl) || sitzzahl < 2 || sitzzahl > ACHT_SITZE.length) {
    throw new Error(`Sitze: eine ganze Zahl von 2 bis ${ACHT_SITZE.length}`);
  }
  // Eine angefangene Sitzrunde gaebe der neuen Fassung manche Plaetze oefter.
  if (!Number.isInteger(partien) || partien < sitzzahl || partien % sitzzahl !== 0) {
    throw new Error(`Partien: ein Vielfaches der Sitzzahl ${sitzzahl}, nicht ${partien}`);
  }
  // Dieselbe Basis zweimal waeren dieselben Partien, als unabhaengig gezaehlt.
  if (saatBasen.length === 0 || new Set(saatBasen).size !== saatBasen.length) {
    throw new Error('Saatbasen: mindestens eine, und jede nur einmal');
  }

  const sitze = ACHT_SITZE.slice(0, sitzzahl);
  const regelabweichung = pruefePassung(alt, neu, sitze, besetzung, `${saatBasen[0]}-0`);

  const regelwerk: Regelwerk = {
    ...alt.regelwerk,
    fuehreAus: (partie, sitz, aktion) => {
      pruefeAktion(aktion);
      try {
        return alt.regelwerk.fuehreAus(partie, sitz, aktion);
      } catch (fehler) {
        throw new Unvereinbar(
          `Die Regeln der alten Fassung weisen einen Zug ab: ${JSON.stringify(aktion)} (${String(fehler)})`,
        );
      }
    },
  };

  const sitzrunde = (saat: string): Sitzrunde => {
    let siege = 0;
    let entschieden = 0;
    for (const neuerSitz of sitze) {
      const { sieger } = spieleParte(
        saat,
        sitze,
        besetzung,
        regelwerk.DEFAULT_REGELN,
        undefined,
        false,
        { regelwerk, bots: sitze.map((sitz) => (sitz === neuerSitz ? neu.bot : alt.bot)) },
      );
      if (sieger !== null) entschieden++;
      if (sieger === neuerSitz) siege++;
    }
    return { siege, entschieden };
  };

  const jeBasis = saatBasen.map((saatBasis) => ({
    saatBasis,
    runden: Array.from({ length: partien / sitzzahl }, (_, i) => sitzrunde(`${saatBasis}-${i}`)),
  }));
  return {
    sitzzahl,
    gesamt: werteAus(
      jeBasis.flatMap((b) => b.runden),
      sitzzahl,
    ),
    jeSaatbasis: jeBasis.map((b) => ({
      saatBasis: b.saatBasis,
      ...werteAus(b.runden, sitzzahl),
    })),
    regelabweichung,
  };
}

/** Darunter ist die Streuung zwischen den Sitzrunden selbst nur geraten. */
const MINDEST_SITZRUNDEN = 30;

/** Ein Satz, wie die Zahl zu lesen ist. */
export function lesehilfe({ gesamt, sitzzahl }: Duellbefund): string {
  const abstand = gesamt.siege - gesamt.erwartet;
  const fehler = gesamt.standardfehler;
  if (fehler === null || gesamt.partien / sitzzahl < MINDEST_SITZRUNDEN) {
    return `Zu wenige Partien fuer ein Urteil: Es braucht mindestens ${MINDEST_SITZRUNDEN} Sitzrunden (${MINDEST_SITZRUNDEN * sitzzahl} Partien).`;
  }
  if (abstand === 0 && fehler === 0) {
    return 'In jeder Sitzrunde genau die Erwartung: Die Fassungen spielen hier gleich.';
  }
  if (Math.abs(abstand) < 2 * fehler) {
    return 'Der Abstand liegt unter zwei Standardfehlern: kein Unterschied nachgewiesen (das heisst nicht, dass es keinen gibt).';
  }
  return `Der Abstand betraegt mindestens zwei Standardfehler: Die neue Fassung spielt ${abstand > 0 ? 'STAERKER' : 'SCHWAECHER'} als die alte. Mit einer zweiten Saatbasis bestaetigen.`;
}
