/**
 * Kisten — Arten, Inhalt und Chancen als EINE Tabelle, dazu das Würfeln.
 *
 * Seit dem Weihnachtsupdate 2026 lösen Kisten die alten Truhen ab
 * (Robins Entscheidungen vom 07.12.2026, Artefakt „Kisten-Rework
 * Weihnachten"). Eine Kiste bringt Münzen, Skin-Teile, Joker, Emote-Teile,
 * Tisch-Kosmetik, Boost-Karten, selten Edelsteine und sehr selten einen ganzen
 * Skin.
 *
 * Diese Datei kennt keine Datenbank, keine Uhr und keinen Zufall außer dem
 * übergebenen. Deshalb kann der Simulator (`werkzeug/kisten-simulation.mjs`)
 * genau denselben Wurf rechnen wie der Server, und die Tests prüfen ihn mit
 * festem Zufall. Was in der Datenbank passiert, steht in `kisten-dienst.ts`.
 *
 * WARUM die Chancen hier als Zahlen stehen und nicht in der Datenbank: Sie
 * werden an jeder Kiste angezeigt (Apple 3.1.1, Google Play). Stünde in der
 * Anzeige etwas anderes als im Wurf, wäre das genau die Täuschung, die diese
 * Regeln verbieten. Eine Quelle für beides schließt das aus.
 *
 * Kauf-Kisten gegen Edelsteine sind Lootboxen, und das ist bewusst so
 * entschieden. Die Pflichten dazu (Altersangabe, Belgien, Rechtsprüfung)
 * kommen mit dem Echtgeld im Januar-Update. Bis dahin gibt es Edelsteine nur
 * erspielt.
 */

/** Die fünf Arten. `tag` ist die Tageskiste für erledigte Aufgaben. */
export const KISTEN_ARTEN = ['holz', 'silber', 'gold', 'tag', 'diamant'] as const;
export type KistenArt = (typeof KISTEN_ARTEN)[number];

/** Sieges-Kisten — nur diese drei kommen aus Siegen und ins Regal. */
export const SIEGES_ARTEN = ['holz', 'silber', 'gold'] as const;
export type SiegesArt = (typeof SIEGES_ARTEN)[number];

/**
 * Seltenheitsstufen der Teile und Joker.
 *
 * Katalog und Tischware kennen zusätzlich `gewoehnlich`. Für Teile zählt das
 * wie `selten` (siehe `teilStufe`), weil die Teile-Zahlen nur drei Stufen
 * kennen (10/20/40 und 5/10/20). Eine vierte Stufe mit eigenen Zahlen hat
 * niemand entschieden.
 */
export const TEIL_STUFEN = ['selten', 'episch', 'legendaer'] as const;
export type TeilStufe = (typeof TEIL_STUFEN)[number];

export function teilStufe(seltenheit: string): TeilStufe {
  if (seltenheit === 'episch' || seltenheit === 'legendaer') return seltenheit;
  return 'selten';
}

/** Teile je Skin (Robin: 10 / 20 / 40). */
export const TEILE_JE_SKIN: Readonly<Record<TeilStufe, number>> = {
  selten: 10,
  episch: 20,
  legendaer: 40,
};

/** Teile je Emote (Robin: „auch als Teile, aber weniger", 5 / 10 / 20). */
export const TEILE_JE_EMOTE: Readonly<Record<TeilStufe, number>> = {
  selten: 5,
  episch: 10,
  legendaer: 20,
};

/** Welche Stufe ein Skin-Teil oder Joker hat (Vorschlag 60 / 30 / 10). */
export const STUFEN_GEWICHT: Readonly<Record<TeilStufe, number>> = {
  selten: 60,
  episch: 30,
  legendaer: 10,
};

/** Plätze im Regal unter dem Pinguin. */
export const REGAL_PLAETZE = 4;

const STUNDE = 60 * 60 * 1000;

/** Aufschließzeit der Sieges-Kisten (Robin: 3 / 6 / 12 h). */
export const AUFSCHLIESSEN_MS: Readonly<Record<SiegesArt, number>> = {
  holz: 3 * STUNDE,
  silber: 6 * STUNDE,
  gold: 12 * STUNDE,
};

/** Abkürzen: 1 Edelstein je angefangene 10 Minuten, mindestens 1. */
export const ABKUERZEN_MS_JE_EDELSTEIN = 10 * 60 * 1000;

export function abkuerzenPreis(restMs: number): number {
  return Math.max(1, Math.ceil(restMs / ABKUERZEN_MS_JE_EDELSTEIN));
}

/**
 * Welche Kiste ein Sieg bringt, in Prozent.
 *
 * `bots` gilt NUR für Bot-Tische (beide „Gegen Bots"-Knöpfe), dieselbe Regel
 * wie bei den Trophäen. Die aufgefüllte Suche ist kein Bot-Tisch: Wer dreißig
 * Sekunden gesucht hat, wollte Menschen und bekommt die volle Verteilung
 * (Robin, 07.12.2026). Schlechter ist die Bot-Verteilung, damit Bot-Partien
 * nicht der schnellste Weg zu Goldkisten sind.
 */
export const SIEG_VERTEILUNG: Readonly<Record<'menschen' | 'bots', Readonly<Record<SiegesArt, number>>>> = {
  menschen: { holz: 65, silber: 27, gold: 8 },
  bots: { holz: 80, silber: 18, gold: 2 },
};

/** Kauf-Kisten gegen Edelsteine, Preise wie die bisherigen Kauftruhen. */
export const KAUF_KISTEN: Readonly<Partial<Record<KistenArt, number>>> = {
  silber: 25,
  gold: 60,
  diamant: 150,
};

/**
 * Boost-Karten. Eingesetzt werden sie erst mit dem Boost-PR. Bis dahin liegen
 * sie im Boost-Fach (`konto_vorrat`), damit nichts verloren geht, was eine
 * Kiste schon gebracht hat.
 */
export const BOOST_ARTEN = [
  'xp',
  'muenzen',
  'manufaktur-schub',
  'manufaktur-ertrag',
  'siedler-eile',
  'startschild',
  'zweites-leben',
] as const;
export type BoostArt = (typeof BOOST_ARTEN)[number];

/**
 * Was ein Skin-Teil wert ist, wenn es keinen Skin mehr zu sammeln gibt.
 *
 * Teile fallen nur für Skins, die man noch nicht hat (keine Doppelten). Wer
 * alle hat, bekommt stattdessen Münzen. Sonst wäre die Kiste leerer als
 * angezeigt. Bewusst klein: Ein Teil ist kein Weg zu Münzen.
 */
export const MUENZEN_JE_UEBRIGEM_TEIL = 5;

export interface Chance {
  /** Wahrscheinlichkeit zwischen 0 und 1. */
  readonly chance: number;
}

export interface KistenRegel {
  readonly muenzen: readonly [von: number, bis: number];
  /** Skin-Teile: so viele, mit dieser Chance (Holz: 1 Teil zu 50 %). */
  readonly teile: { readonly anzahl: number; readonly chance: number; readonly mindestEpisch: number };
  /** Ein Joker zufälliger Stufe. */
  readonly joker: number;
  /** Eine Boost-Karte. */
  readonly boost: number;
  /** Emote-Teile für ein noch fehlendes Emote. */
  readonly emote: { readonly chance: number; readonly teile: number };
  /** Ein ganzes Stück Tisch-Kosmetik (Szene, Blatt, Rücken, Wappen, Klang, Musik). */
  readonly tischware: number;
  /** Edelsteine, falls überhaupt (Chance und Spanne). */
  readonly edelsteine: { readonly chance: number; readonly von: number; readonly bis: number } | null;
  /** Ein ganzer Skin. */
  readonly skin: number;
}

/**
 * DIE Tabelle. Zahlen aus dem Artefakt („Die Kisten und was drin ist").
 *
 * Wie viele Teile ein Emote-Fund bringt, steht dort nicht. Die Zahlen hier
 * sind ein Vorschlag, den der Simulator nachrechnet.
 */
export const KISTEN: Readonly<Record<KistenArt, KistenRegel>> = {
  holz: {
    muenzen: [8, 15],
    teile: { anzahl: 1, chance: 0.5, mindestEpisch: 0 },
    joker: 0,
    boost: 0,
    emote: { chance: 0.03, teile: 1 },
    tischware: 0,
    edelsteine: null,
    skin: 0,
  },
  silber: {
    muenzen: [20, 35],
    teile: { anzahl: 2, chance: 1, mindestEpisch: 0 },
    joker: 0,
    boost: 0.25,
    emote: { chance: 0.08, teile: 2 },
    tischware: 0.05,
    edelsteine: null,
    skin: 0,
  },
  gold: {
    muenzen: [50, 90],
    teile: { anzahl: 4, chance: 1, mindestEpisch: 1 },
    joker: 0.3,
    boost: 0.6,
    emote: { chance: 0.15, teile: 3 },
    tischware: 0,
    edelsteine: { chance: 0.25, von: 2, bis: 5 },
    skin: 0.005,
  },
  tag: {
    muenzen: [25, 40],
    teile: { anzahl: 1, chance: 1, mindestEpisch: 0 },
    joker: 0,
    boost: 0.5,
    emote: { chance: 0, teile: 0 },
    tischware: 0,
    edelsteine: null,
    skin: 0,
  },
  diamant: {
    muenzen: [120, 200],
    teile: { anzahl: 8, chance: 1, mindestEpisch: 2 },
    joker: 1,
    boost: 0,
    emote: { chance: 0.3, teile: 5 },
    tischware: 0.2,
    edelsteine: { chance: 0.5, von: 5, bis: 10 },
    skin: 0.02,
  },
};

// ---------------------------------------------------------------------------
// Würfeln
// ---------------------------------------------------------------------------

/** Ein Sammelziel: Skin oder Emote, das man noch nicht hat. */
export interface Sammelziel {
  readonly id: string;
  readonly art: 'skin' | 'emote';
  readonly stufe: TeilStufe;
  /** Teile bis zum Besitz. */
  readonly benoetigt: number;
  /** Teile, die schon da sind. */
  readonly hat: number;
}

/** Was der Wurf über das Konto wissen muss — nur, was noch fehlt. */
export interface Sammelstand {
  readonly skins: readonly Sammelziel[];
  readonly emotes: readonly Sammelziel[];
  /** Tisch-Kosmetik, die man noch nicht hat. */
  readonly tischware: readonly string[];
}

export interface Teilfund {
  readonly ziel: string;
  readonly art: 'skin' | 'emote';
  readonly anzahl: number;
}

/** Der gespeicherte Inhalt einer geöffneten Kiste. */
export interface KistenInhalt {
  readonly muenzen: number;
  readonly edelsteine: number;
  readonly teile: readonly Teilfund[];
  readonly joker: readonly { readonly stufe: TeilStufe; readonly anzahl: number }[];
  readonly boosts: readonly BoostArt[];
  readonly tischware: string | null;
  readonly skin: string | null;
  /** Teile, für die es keinen Skin mehr gab, und die deshalb zu Münzen wurden (in `muenzen` enthalten). */
  readonly uebrigeTeile: number;
}

export type Zufall = () => number;

function ganzzahl(von: number, bis: number, zufall: Zufall): number {
  return von + Math.floor(zufall() * (bis - von + 1));
}

function gewichtet<T extends string>(gewichte: Readonly<Record<T, number>>, zufall: Zufall): T {
  const eintraege = Object.entries(gewichte) as [T, number][];
  const summe = eintraege.reduce((a, [, g]) => a + g, 0);
  let wurf = zufall() * summe;
  for (const [schluessel, gewicht] of eintraege) {
    wurf -= gewicht;
    if (wurf < 0) return schluessel;
  }
  return eintraege[eintraege.length - 1]![0];
}

function eines<T>(liste: readonly T[], zufall: Zufall): T | undefined {
  if (liste.length === 0) return undefined;
  return liste[Math.min(liste.length - 1, Math.floor(zufall() * liste.length))];
}

/** Welche Sieges-Kiste ein Sieg bringt. */
export function siegesKisteWuerfeln(verteilung: 'menschen' | 'bots', zufall: Zufall): SiegesArt {
  return gewichtet(SIEG_VERTEILUNG[verteilung], zufall);
}

/**
 * Den Inhalt einer Kiste würfeln.
 *
 * Teile werden einzeln verteilt, damit sie nie über den Bedarf hinausgehen:
 * Ein Skin, der mit diesem Wurf voll wird, nimmt danach keine Teile mehr. Gibt
 * es in der gewürfelten Stufe keinen fehlenden Skin, fällt das Teil auf eine
 * Stufe, in der noch etwas fehlt. Fehlt gar nichts mehr, wird es zu Münzen.
 * Heute (07.12.2026) gibt es nur zwei kaufbare Skins und keinen legendären.
 * Ohne diesen Rückfall wäre jedes zehnte Teil ein Loch.
 */
export function inhaltWuerfeln(art: KistenArt, stand: Sammelstand, zufall: Zufall): KistenInhalt {
  const regel = KISTEN[art];
  let muenzen = ganzzahl(regel.muenzen[0], regel.muenzen[1], zufall);

  // --- Skin-Teile ---------------------------------------------------------
  const offen = new Map(stand.skins.map((z) => [z.id, z.benoetigt - z.hat] as const));
  const teile = new Map<string, number>();
  let uebrig = 0;
  let ganzerSkin: string | null = null;

  const anzahlTeile = zufall() < regel.teile.chance ? regel.teile.anzahl : 0;
  for (let i = 0; i < anzahlTeile; i++) {
    const nurAbEpisch = i < regel.teile.mindestEpisch;
    const gewollt = nurAbEpisch
      ? gewichtet({ episch: STUFEN_GEWICHT.episch, legendaer: STUFEN_GEWICHT.legendaer }, zufall)
      : gewichtet(STUFEN_GEWICHT, zufall);
    const fehlend = (stufe: TeilStufe | null) =>
      stand.skins.filter((z) => (stufe === null || z.stufe === stufe) && (offen.get(z.id) ?? 0) > 0);
    // Rueckfall: erst eine andere Stufe ab episch, wenn das Teil episch sein
    // muss (Gold, Diamant), dann irgendein fehlender Skin.
    const abEpisch = stand.skins.filter((z) => z.stufe !== 'selten' && (offen.get(z.id) ?? 0) > 0);
    const kandidaten =
      fehlend(gewollt).length > 0 ? fehlend(gewollt) : nurAbEpisch && abEpisch.length > 0 ? abEpisch : fehlend(null);
    const ziel = eines(kandidaten, zufall);
    if (!ziel) {
      uebrig += 1;
      continue;
    }
    offen.set(ziel.id, (offen.get(ziel.id) ?? 0) - 1);
    teile.set(ziel.id, (teile.get(ziel.id) ?? 0) + 1);
  }
  muenzen += uebrig * MUENZEN_JE_UEBRIGEM_TEIL;

  const teilfunde: Teilfund[] = [...teile].map(([ziel, anzahl]) => ({ ziel, art: 'skin', anzahl }));

  // --- Emote-Teile --------------------------------------------------------
  if (regel.emote.chance > 0 && zufall() < regel.emote.chance) {
    const emote = eines(stand.emotes.filter((z) => z.benoetigt - z.hat > 0), zufall);
    if (emote) {
      teilfunde.push({ ziel: emote.id, art: 'emote', anzahl: Math.min(regel.emote.teile, emote.benoetigt - emote.hat) });
    }
  }

  // --- Joker --------------------------------------------------------------
  const joker = regel.joker > 0 && zufall() < regel.joker ? [{ stufe: gewichtet(STUFEN_GEWICHT, zufall), anzahl: 1 }] : [];

  // --- Boost --------------------------------------------------------------
  const boosts: BoostArt[] = [];
  if (regel.boost > 0 && zufall() < regel.boost) boosts.push(eines(BOOST_ARTEN, zufall)!);

  // --- Tisch-Kosmetik -----------------------------------------------------
  let tischware: string | null = null;
  if (regel.tischware > 0 && zufall() < regel.tischware) tischware = eines(stand.tischware, zufall) ?? null;

  // --- Edelsteine ---------------------------------------------------------
  let edelsteine = 0;
  if (regel.edelsteine && zufall() < regel.edelsteine.chance) {
    edelsteine = ganzzahl(regel.edelsteine.von, regel.edelsteine.bis, zufall);
  }

  // --- Ganzer Skin --------------------------------------------------------
  // Nur unter Skins, die nach diesem Wurf noch fehlen. Teile, die schon für
  // ihn gefallen sind, gehen zurück an die Münzen: Doppelt bekommt man nichts.
  if (regel.skin > 0 && zufall() < regel.skin) {
    const skin = eines(stand.skins.filter((z) => (offen.get(z.id) ?? 0) > 0), zufall);
    if (skin) {
      ganzerSkin = skin.id;
      const schonGefallen = teile.get(skin.id) ?? 0;
      if (schonGefallen > 0) {
        const index = teilfunde.findIndex((f) => f.ziel === skin.id);
        teilfunde.splice(index, 1);
        muenzen += schonGefallen * MUENZEN_JE_UEBRIGEM_TEIL;
        uebrig += schonGefallen;
      }
    }
  }

  return { muenzen, edelsteine, teile: teilfunde, joker, boosts, tischware, skin: ganzerSkin, uebrigeTeile: uebrig };
}

/**
 * Was das Auffüllen fehlender Teile kostet: anteilig vom Direktpreis,
 * aufgerundet. Lea (250, 10 Teile) mit 7/10 kostet 75. Sammeln macht einen
 * Skin also immer billiger und nie teurer.
 */
export function auffuellenPreis(direktpreisEdelsteine: number, benoetigt: number, hat: number): number {
  const fehlt = Math.max(0, benoetigt - hat);
  return Math.ceil((fehlt * direktpreisEdelsteine) / benoetigt);
}

// ---------------------------------------------------------------------------
// Anzeige der Chancen
// ---------------------------------------------------------------------------

export interface KistenChancen {
  readonly art: KistenArt;
  readonly muenzen: readonly [number, number];
  readonly teile: { readonly anzahl: number; readonly chance: number; readonly mindestEpisch: number };
  readonly stufen: Readonly<Record<TeilStufe, number>>;
  readonly joker: number;
  readonly boost: number;
  readonly emote: number;
  readonly tischware: number;
  readonly edelsteine: KistenRegel['edelsteine'];
  readonly skin: number;
  readonly aufschliessenMs: number;
  readonly preisEdelsteine: number | null;
}

/**
 * Stufen als Anteil (0..1) wie jede andere Chance der Liste. Die Tabelle des
 * Wurfs sind Gewichte (60/30/10); roh weitergereicht stand am Bildschirm
 * „6000 % selten".
 */
const STUFEN_ANTEIL: Readonly<Record<TeilStufe, number>> = (() => {
  const summe = STUFEN_GEWICHT.selten + STUFEN_GEWICHT.episch + STUFEN_GEWICHT.legendaer;
  return {
    selten: STUFEN_GEWICHT.selten / summe,
    episch: STUFEN_GEWICHT.episch / summe,
    legendaer: STUFEN_GEWICHT.legendaer / summe,
  };
})();

/** Die Chancen, wie sie an jeder Kiste angezeigt werden — aus derselben Tabelle wie der Wurf. */
export function chancenListe(): KistenChancen[] {
  return KISTEN_ARTEN.map((art) => {
    const regel = KISTEN[art];
    return {
      art,
      muenzen: regel.muenzen,
      teile: regel.teile,
      stufen: STUFEN_ANTEIL,
      joker: regel.joker,
      boost: regel.boost,
      emote: regel.emote.chance,
      tischware: regel.tischware,
      edelsteine: regel.edelsteine,
      skin: regel.skin,
      aufschliessenMs: (AUFSCHLIESSEN_MS as Partial<Record<KistenArt, number>>)[art] ?? 0,
      preisEdelsteine: KAUF_KISTEN[art] ?? null,
    };
  });
}

/**
 * Von der alten Truhen-Stufe zur Kiste: Stufen- und Weg-Truhen bleiben an
 * ihrer Stelle, bekommen aber den neuen Inhalt. Bronze gibt es als Kiste
 * nicht. Es wird Silber: Die Station soll sich nicht schlechter anfühlen als
 * die Holzkiste eines einzelnen Siegs.
 */
export function kisteFuerGrad(grad: 'holz' | 'bronze' | 'silber' | 'gold' | 'diamant'): KistenArt {
  return grad === 'bronze' ? 'silber' : grad;
}
