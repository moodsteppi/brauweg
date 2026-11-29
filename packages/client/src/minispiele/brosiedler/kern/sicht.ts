/**
 * Brosiedler-Kern: was die Oberfläche sieht.
 *
 * Die Oberfläche liest nur hier und schreibt nur über `befehl`
 * (docs/BROSIEDLER-UMSETZUNG.md). Fehlt ihr etwas, kommt ein neues Feld
 * hierher — keine zweite Rechnung im Client (CLAUDE.md).
 *
 * Die Karte (256 × 256) wird nie kopiert. `karte` zeigt auf dieselben
 * typisierten Felder wie der Stand und ist nur zum Lesen da. Wer seit dem
 * letzten Bild nur die Änderungen braucht, gibt `seitKartenVersion` mit und
 * bekommt in `kartenAenderungen` die geänderten Felder (Straße, Baum) — oder
 * `null`, wenn das Log so weit nicht zurückreicht und die Bühne alles neu
 * lesen soll. Dasselbe Spiel für Gebäude: `gebaeudeVersion` zählt hoch,
 * sobald eines dazukommt, wegfällt, aufsteigt oder den Besitzer wechselt.
 *
 * Fremde Siedler sieht man wie auf einer offenen Karte: Gebäude, Inseln,
 * Schiffe. Lager, Ladung, Routen und der Bedarf einzelner Häuser bleiben
 * beim Besitzer.
 */

import type { Baustoff, Dienst, Fruchtbarkeit, GebaeudeId, Inselgroesse, Klima, Schiffsart, Stufe, Ware, ZielId } from './katalog';
import {
  GEBAEUDE,
  SCHIFFE,
  STUFEN,
  STUFENWERTE,
  WAREN,
  WERTE,
  ZIELE,
  kaufpreis,
  sofortKaufpreis,
  sofortVerkaufpreis,
  verkaufpreis,
} from './katalog';
import { sicher } from './abgeleitet';
import { waldfaktor } from './wald';
import type { Ereignis, Handelsauftrag, Karte, Lager, Route, Schiffszustand, Spielstand } from './typen';
import { BEDUERFNISSE, wegfaktor } from './wirtschaft';

export interface InselSicht {
  id: number;
  name: string;
  klima: Klima;
  groesse: Inselgroesse;
  fruchtbarkeiten: Fruchtbarkeit[];
  besitzer: number;
  startinsel: boolean;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  mitteX: number;
  mitteY: number;
  felder: number;
  /** Nur für eigene Inseln. */
  lager: Lager | null;
  lagerMax: number;
  /** Einheiten je Minute bei voller Leistung (eigene Inseln). */
  produktion: Partial<Record<Ware, number>>;
  /** Einheiten je Minute, die Häuser und Betriebe brauchen (eigene Inseln). */
  verbrauch: Partial<Record<Ware, number>>;
  bewohner: Record<Stufe, number>;
}

export interface HausSicht {
  stufe: Stufe;
  bewohner: number;
  zufriedenheit: number;
  versorgung: number;
  /** 0–1 Richtung Aufstieg. */
  aufstieg: number;
  bedarf: { art: 'ware' | 'dienst'; id: Ware | Dienst; erfuellt: boolean }[];
  wartetAufPlatz: boolean;
  /** Was der nächste Aufstieg kostet, `null` auf der höchsten Stufe. */
  aufstiegKosten: Partial<Record<Baustoff, number>> | null;
  /** Taler, die der nächste Aufstieg zusätzlich aus der Kasse nimmt (0 = keine). */
  aufstiegTaler: number;
}

export interface GebaeudeSicht {
  id: number;
  art: GebaeudeId;
  x: number;
  y: number;
  groesse: number;
  drehung: number;
  besitzer: number;
  insel: number;
  stillgelegt: boolean;
  angeschlossen: boolean;
  weglaenge: number;
  /** Arbeitsgeschwindigkeit nach Weglänge (0,5–1). */
  tempo: number;
  arbeitet: boolean;
  /** 0–1 der laufenden Einheit. */
  fortschritt: number;
  /** Kontor: 0–1 bis zur Übernahme. */
  beschuss: number;
  /** Holzfäller: Bäume in Reichweite beim letzten Arbeitsbeginn und das Tempo daraus (0–1). */
  wald: number;
  waldTempo: number;
  bau: { art: Schiffsart; anteil: number } | null;
  haus: HausSicht | null;
}

export interface SchiffSicht {
  id: number;
  art: Schiffsart;
  besitzer: number;
  name: string;
  x: number;
  y: number;
  kurs: number;
  zustand: Schiffszustand;
  lebenspunkte: number;
  lebenspunkteMax: number;
  angriff: number;
  /** Nur eigene Schiffe. */
  ladung: Partial<Record<Ware, number>> | null;
  route: Route | null;
  laderaum: number;
}

export interface SpielerSicht {
  id: number;
  name: string;
  farbe: number;
  bot: boolean;
  bewohner: number;
  inseln: number;
  hoechsteStufe: Stufe;
}

export interface Sicht {
  takt: number;
  ich: number;
  kampf: boolean;
  karte: Readonly<Karte>;
  kartenVersion: number;
  /** Zu welchem Aufbau des Standes `kartenVersion` gehört (für den Cursor `Kartenstand`). */
  kartenKennung: number;
  /** Geänderte Felder seit `seitKartenVersion`; `null` = alles neu lesen. */
  kartenAenderungen: number[] | null;
  /** Je Feld: > 0, wenn es im eigenen Einflussgebiet liegt (nur lesen). */
  einfluss: Readonly<Uint16Array> | null;
  gebaeudeVersion: number;
  inseln: InselSicht[];
  gebaeude: GebaeudeSicht[];
  schiffe: SchiffSicht[];
  spieler: SpielerSicht[];
  eigen: {
    taler: number;
    /** Taler je Minute. */
    steuer: number;
    unterhalt: number;
    bilanz: number;
    bewohner: Record<Stufe, number>;
    bewohnerGesamt: number;
    hoechsteStufe: Stufe;
    heimat: number;
    freigeschaltet: GebaeudeId[];
    aufstiegSperre: Record<Stufe, boolean>;
    /** Die drei knappsten Endwaren (Vorrat in Minuten Verbrauch, aufsteigend). */
    knappsteWaren: { ware: Ware; minuten: number }[];
    /** Stehende Aufträge an den fahrenden Händler. */
    handelsauftraege: Handelsauftrag[];
  };
  ziele: { id: ZielId; name: string; erreicht: number | null }[];
  ereignisse: Ereignis[];
  /**
   * Preise je Ware: `kauf`/`verkauf`, wenn das Händlerschiff anlegt und die
   * Aufträge abarbeitet; `sofortKauf`/`sofortVerkauf` beim teureren
   * Sofort-Handel (Befehl `handel`).
   */
  haendler: { ware: Ware; kauf: number; verkauf: number; sofortKauf: number; sofortVerkauf: number; vorrat: number; nachfrage: number }[];
  /** Wohin der Händler gerade fährt (Kontor-Id) oder -1. */
  haendlerZiel: number;
}

function stufenNull(): Record<Stufe, number> {
  return { bauern: 0, buerger: 0, kaufleute: 0, adel: 0 };
}

/**
 * Wo eine Bühne mit der Karte steht. Mit Kennung gilt der Cursor nur für
 * denselben Aufbau des Standes; eine bloße Zahl prüft nur die Version.
 */
export type Kartenstand = number | { kennung: number; version: number };

export function sichtFuer(stand: Spielstand, spieler: number, seit?: Kartenstand): Sicht {
  sicher(stand);
  const a = stand.abgeleitet;
  const ich = stand.spieler[spieler];

  // Nur ein Cursor, der zu diesem Stand passt, bekommt eine Änderungsliste.
  // Nach einem Laden oder Standwechsel kann dieselbe oder eine niedrigere
  // Version für ganz andere Felder stehen; eine leere Liste ließe dann alte
  // Straßen und Bäume stehen. Eine Version über der aktuellen ist ebenso fremd.
  const fremd = seit !== undefined && typeof seit === 'object' && seit.kennung !== a.kennung;
  const seitKartenVersion = seit === undefined ? undefined : typeof seit === 'object' ? seit.version : seit;
  let kartenAenderungen: number[] | null = null;
  if (!fremd && seitKartenVersion !== undefined && seitKartenVersion >= a.kartenLogAb && seitKartenVersion <= stand.kartenVersion) {
    const felder = new Set<number>();
    for (let i = a.kartenLog.length - 1; i >= 0 && a.kartenLog[i].version > seitKartenVersion; i--) felder.add(a.kartenLog[i].feld);
    kartenAenderungen = [...felder].sort((x, y) => x - y);
  }

  const inseln: InselSicht[] = stand.inseln.map((i) => ({
    id: i.id,
    name: i.name,
    klima: i.klima,
    groesse: i.groesse,
    fruchtbarkeiten: i.fruchtbarkeiten.slice(),
    besitzer: i.besitzer,
    startinsel: i.startinsel,
    x0: i.x0,
    y0: i.y0,
    x1: i.x1,
    y1: i.y1,
    mitteX: i.mitteX,
    mitteY: i.mitteY,
    felder: i.felder,
    lager: i.besitzer === spieler ? { ...i.lager } : null,
    lagerMax: i.besitzer === spieler ? a.lagerMax[i.id] : 0,
    produktion: {},
    verbrauch: {},
    bewohner: stufenNull(),
  }));

  const gebaeude: GebaeudeSicht[] = [];
  const bewohner = stufenNull();
  for (const g of stand.gebaeude) {
    const def = GEBAEUDE[g.art];
    const weg = a.anschluss.get(g.id) ?? -1;
    const eigen = g.besitzer === spieler;
    const insel = inseln[g.insel];
    let haus: HausSicht | null = null;
    if (g.haus) {
      const st = STUFENWERTE[g.haus.stufe];
      insel.bewohner[g.haus.stufe] += st.bewohner;
      if (eigen) {
        bewohner[g.haus.stufe] += st.bewohner;
        for (const [w, rate] of Object.entries(st.verbrauch) as [Ware, number][]) {
          insel.verbrauch[w] = (insel.verbrauch[w] ?? 0) + rate * st.bewohner;
        }
        const idx = STUFEN.indexOf(g.haus.stufe);
        haus = {
          stufe: g.haus.stufe,
          bewohner: st.bewohner,
          zufriedenheit: g.haus.zufriedenheit,
          versorgung: g.haus.versorgung,
          aufstieg: idx < 3 ? g.haus.zaehler / WERTE.aufstieg.dauer : 0,
          bedarf: BEDUERFNISSE[g.haus.stufe].map((b, i) => ({ art: b.art, id: b.id, erfuellt: (g.haus!.mangel & (1 << i)) === 0 })),
          wartetAufPlatz: g.haus.wartetAufPlatz,
          aufstiegKosten: idx < 3 ? { ...STUFENWERTE[STUFEN[idx + 1]].aufstieg } : null,
          aufstiegTaler: idx < 3 ? STUFENWERTE[STUFEN[idx + 1]].aufstiegTaler : 0,
        };
      }
    }
    if (eigen && def.betrieb && !g.stillgelegt && weg >= 0) {
      const rate = (60 / def.betrieb.takte) * wegfaktor(weg) * (def.lage.wald ? waldfaktor(g.wald) : 1);
      insel.produktion[def.betrieb.ware] = (insel.produktion[def.betrieb.ware] ?? 0) + rate;
      for (const r of def.betrieb.rohstoffe) insel.verbrauch[r] = (insel.verbrauch[r] ?? 0) + rate;
    }
    gebaeude.push({
      id: g.id,
      art: g.art,
      x: g.x,
      y: g.y,
      groesse: def.groesse,
      drehung: g.drehung,
      besitzer: g.besitzer,
      insel: g.insel,
      stillgelegt: g.stillgelegt,
      angeschlossen: weg >= 0,
      weglaenge: weg,
      tempo: weg >= 0 ? wegfaktor(weg) : 0,
      arbeitet: g.laeuft,
      fortschritt: def.betrieb && g.laeuft ? Math.min(1, g.fortschritt / def.betrieb.takte) : 0,
      beschuss: g.art === 'kontor' ? Math.min(1, g.beschuss / WERTE.kampf.kontorWiderstand) : 0,
      wald: def.lage.wald ? g.wald : 0,
      waldTempo: def.lage.wald ? waldfaktor(g.wald) : 1,
      bau: g.bau ? { art: g.bau.art, anteil: 1 - g.bau.rest / SCHIFFE[g.bau.art].bauzeit } : null,
      haus,
    });
  }

  const schiffe: SchiffSicht[] = stand.schiffe.map((s) => ({
    id: s.id,
    art: s.art,
    besitzer: s.besitzer,
    name: s.name,
    x: s.x,
    y: s.y,
    kurs: s.kurs,
    zustand: s.zustand,
    lebenspunkte: s.lebenspunkte,
    lebenspunkteMax: SCHIFFE[s.art].lebenspunkte,
    angriff: s.angriff,
    ladung: s.besitzer === spieler ? { ...s.ladung } : null,
    route: s.besitzer === spieler && s.route ? JSON.parse(JSON.stringify(s.route)) : null,
    laderaum: SCHIFFE[s.art].laderaum,
  }));

  const spielerSicht: SpielerSicht[] = stand.spieler.map((s) => {
    let zahl = 0;
    for (const g of stand.gebaeude) if (g.besitzer === s.id && g.haus) zahl += STUFENWERTE[g.haus.stufe].bewohner;
    return {
      id: s.id,
      name: s.name,
      farbe: s.farbe,
      bot: !!s.bot,
      bewohner: zahl,
      inseln: stand.inseln.filter((i) => i.besitzer === s.id).length,
      hoechsteStufe: STUFEN[s.hoechsteStufe],
    };
  });

  // Knappheit je Insel: Vorrat geteilt durch Nettoverbrauch, und die Ware zählt mit ihrer knappsten
  // Insel. Bis zum 29.11.2026 wurde über alle Inseln summiert — ein Fischer auf der Kolonie ließ die
  // Heimat „versorgt“ aussehen, obwohl dort der Fisch ausging und keine Route ihn brachte.
  const knapp: { ware: Ware; minuten: number }[] = [];
  for (const w of WAREN) {
    if (!STUFEN.some((st) => (STUFENWERTE[st].verbrauch[w] ?? 0) > 0)) continue;
    let minuten = Infinity;
    let gebraucht = false;
    for (const i of inseln) {
      if (i.besitzer !== spieler || !i.lager) continue;
      const v = i.verbrauch[w] ?? 0;
      if (v <= 0) continue;
      gebraucht = true;
      const netto = v - (i.produktion[w] ?? 0);
      if (netto > 1e-9) minuten = Math.min(minuten, i.lager[w] / netto);
    }
    if (!gebraucht) continue;
    knapp.push({ ware: w, minuten });
  }
  knapp.sort((x, y) => x.minuten - y.minuten || WAREN.indexOf(x.ware) - WAREN.indexOf(y.ware));

  const sperre = {} as Record<Stufe, boolean>;
  STUFEN.forEach((st, i) => (sperre[st] = !!ich?.aufstiegSperre[i]));

  return {
    takt: stand.takt,
    ich: spieler,
    kampf: stand.einstellungen.kampf,
    karte: stand.karte,
    kartenVersion: stand.kartenVersion,
    kartenKennung: a.kennung,
    kartenAenderungen,
    einfluss: a.einfluss[spieler] ?? null,
    gebaeudeVersion: stand.gebaeudeVersion,
    inseln,
    gebaeude,
    schiffe,
    spieler: spielerSicht,
    eigen: {
      taler: ich?.taler ?? 0,
      steuer: ich?.steuer ?? 0,
      unterhalt: ich?.unterhalt ?? 0,
      bilanz: (ich?.steuer ?? 0) - (ich?.unterhalt ?? 0),
      bewohner,
      bewohnerGesamt: STUFEN.reduce((summe, st) => summe + bewohner[st], 0),
      hoechsteStufe: STUFEN[ich?.hoechsteStufe ?? 0],
      heimat: ich?.heimat ?? -1,
      freigeschaltet: (Object.keys(GEBAEUDE) as GebaeudeId[]).filter(
        (id) => GEBAEUDE[id].baubar && STUFEN.indexOf(GEBAEUDE[id].stufe) <= (ich?.hoechsteStufe ?? 0) && (!GEBAEUDE[id].kampf || stand.einstellungen.kampf),
      ),
      aufstiegSperre: sperre,
      knappsteWaren: knapp.slice(0, 3),
      handelsauftraege: (ich?.handelsauftraege ?? []).map((a) => ({ ...a })),
    },
    ziele: ZIELE.map((z) => ({ id: z.id, name: z.name, erreicht: ich?.ziele[z.id] ?? null })),
    ereignisse: stand.ereignisse.filter((e) => e.spieler === spieler || e.spieler === -1),
    haendler: WAREN.map((w) => ({
      ware: w,
      kauf: kaufpreis(w),
      verkauf: verkaufpreis(w),
      sofortKauf: sofortKaufpreis(w),
      sofortVerkauf: sofortVerkaufpreis(w),
      vorrat: Math.floor(stand.haendler.vorrat[w]),
      nachfrage: Math.floor(stand.haendler.nachfrage[w]),
    })),
    haendlerZiel: stand.schiffe.find((x) => x.art === 'haendlerschiff')?.merker ?? -1,
  };
}
