/**
 * BroLegends: der Bot-Pinguin.
 *
 * Er spielt mit denselben Mitteln wie ein Mensch: Er setzt `held.eingabe`
 * (laufen, angreifen, Ziel) und ruft `wirke` und `lerne`. Er sieht nichts,
 * was ein Mensch nicht sähe, und zielt mit etwas Streuung.
 *
 * Sein Plan, von oben nach unten: aufstehen und Punkte verteilen · bei wenig
 * Leben zum Brunnen · nicht allein unter einem Turm stehen · den Gegner
 * angehen, wenn es sich lohnt · sonst die Lane halten, auf der es brennt ·
 * zwischendurch ein Lager im eigenen Dschungel.
 *
 * Seit dem Draft (14.12.2026) hat er ein Lieblingselement: Im Draft nimmt er meist das, wovon er schon am meisten
 * hat (zuerst sein Lieblingselement), manchmal etwas anderes. Eingekauft wird nach der Bauliste seines
 * Hauptelements (`BAU`).
 *
 * Seit der Wirkzeit (18.12.2026) zielt er vor: Ein Wurf, der erst ausholt, geht dorthin, wo der Gegner dann ist.
 * Und er sieht die Ansagen der Gegner wie ein Mensch — manchmal läuft er aus dem Kreis oder von der Linie
 * (`weicheAus`), manchmal setzt er rechtzeitig die Steinhaut auf, oft bleibt er stehen.
 */

import { PLAETZE, RANG_MAX, faehigkeit, rangAb } from './faehigkeiten';
import { sieht } from './blick';
import { ELEMENT_REIHE, type Element, angebot, elementVon, zaehle } from './elemente';
import { AKTIV, GEGENSTAENDE, PASSIV, POSTEN, gegenstandNr, kaufPlan, meisterPlaetze } from './laden';
import { naechsterSchritt } from './pfad';
import { BRUNNEN, LAGER, type Team, abstand, laneX, mitteBei, naechsteLane, wegVon } from './karte';
import { type Einheit, type Held, type Welt, angreifbar, heldReichweite, heldTempo, istHeld, kaufe, kaufePosten, ladenOffen, lerne, nutze, stellePosten, waehle, weite, wirkStand, waehleAuto, wirke, wurfBereit, zufall } from './welt';

export interface Botkopf {
  /** Sekunden bis zur nächsten Entscheidung. */
  denkUhr: number;
  lane: number;
  /** So lange bleibt er mindestens auf seiner Lane. */
  laneUhr: number;
  /** Auf dem Rückzug, bis er sich erholt hat. */
  flucht: boolean;
  /** Lager, das er gerade angeht, −1 = keins. */
  lager: number;
  /** Sein Lieblingselement: Das nimmt er im Draft, wenn es angeboten wird. */
  element: Element;
  /** Wie oft er im Draft beim Plan bleibt (0–1); sonst nimmt er irgendeins der Angebote. */
  treue: number;
  /**
   * Ausweichen (`weicheAus`): Die Ansage, über die er zuletzt entschieden hat (`gefahr`, −1 = keine) und bis wann sie
   * gilt; läuft er weg, dann so lange (`ausweichUhr`), nach einer Schrecksekunde (`schreck`), in diese Richtung und
   * so weit (Meter, `ausweichWeit`).
   */
  gefahr: number;
  gefahrBis: number;
  ausweichUhr: number;
  schreck: number;
  ausweichX: number;
  ausweichZ: number;
  ausweichWeit: number;
}

/**
 * Ausweichen: So oft reagiert der Bot auf eine Ansage, in der er steht (0–1). Der Rest der Würfe trifft ihn wie
 * einen Menschen, der gerade woanders hinschaut — sonst wäre gegen zwei Bots kein Feld mehr zu treffen.
 */
export const BOT_AUSWEICHEN = 0.4;

/**
 * Startwahl: So oft nimmt der Bot den Auto-Angriff seines Lieblingselements (0–1) — der zählt dann für das Element
 * mit, das er im Draft sammelt. Sonst nimmt er irgendeinen der sechs.
 */
export const BOT_AUTO_TREU = 0.75;

/**
 * Ein neuer Bot. Ohne `element` sucht er sich eins aus und weicht in jeder fünften Wahl davon ab; mit `element`
 * (für die Balance-Messung) bleibt er stur dabei.
 */
export function neuerBot(w: Welt, element?: Element): Botkopf {
  const lane = zufall(w) < 0.5 ? 0 : 1;
  const e = element ?? ELEMENT_REIHE[Math.floor(zufall(w) * ELEMENT_REIHE.length)]!;
  return { denkUhr: 0.5, lane, laneUhr: 0, flucht: false, lager: -1, element: e, treue: element ? 1 : 0.8, gefahr: -1, gefahrBis: 0, ausweichUhr: 0, schreck: 0, ausweichX: 0, ausweichZ: 0, ausweichWeit: 0 };
}

/**
 * Was er je Hauptelement kauft, der Reihe nach — vier Meisterstücke, mehr passen nicht (`MEISTER_MAX`). Magier
 * (Eis, Feuer, Dunkel) bauen Zauberstärke, Blitz und Tier schlagen zu, Erde hält aus. Der Engel steht fast überall
 * drin: Er ist das Stück, das einen Kampf am meisten dreht.
 */
export const BAU: Record<Element, readonly string[]> = {
  eis: ['frostzepter', 'eisenstiefel', 'engel', 'glutfoliant'],
  feuer: ['glutfoliant', 'eisenstiefel', 'frostzepter', 'engel'],
  blitz: ['donnerklinge', 'sturmstiefel', 'riesenmorgenstern', 'engel'],
  tier: ['wildherz', 'eisenstiefel', 'riesenmorgenstern', 'engel'],
  erde: ['felsenpanzer', 'eisenstiefel', 'engel', 'wildherz'],
  dunkel: ['ring', 'eisenstiefel', 'engel', 'glutfoliant'],
};

/**
 * Meisterstücke auslösen (Tom, 14.12.2026), wenn es passt: heilen, wenn es eng wird; Erdstoß und Frostnova, wenn
 * der Gegner nah ist; Steinform im Schlagabtausch; Ring und Sternensprung zum Entkommen.
 */
function botNutze(w: Welt, h: Held, feindD: number, anteil: number): void {
  meisterPlaetze(h.tasche).forEach((platz, nr) => {
    const a = GEGENSTAENDE[h.tasche[platz]!]?.aktiv;
    if (!a || (h.aktivAbkling[platz] ?? 0) > 0) return;
    const passt =
      a.art === 'heilung'
        ? anteil < 0.45 && feindD < 12
        : a.art === 'unsichtbar' || a.art === 'sprung'
          ? anteil < 0.3 && feindD < 9
          : a.art === 'beben'
            ? feindD < AKTIV.beben.radius - 0.5
            : a.art === 'frost'
              ? feindD < AKTIV.frost.radius - 1
              : a.art === 'fels'
                ? anteil < 0.6 && feindD < 7
                : a.art === 'brut'
                  ? feindD < 8
                  : false;
    if (passt) nutze(w, h, nr);
  });
}

/** Das Element, wovon er am meisten hat — bei Gleichstand sein Lieblingselement. */
export function hauptElement(h: Held, k: Botkopf): Element {
  const z = zaehle(h.kit, [], h.auto);
  return ELEMENT_REIHE.reduce((best, e) => (z[e] > z[best] || (z[e] === z[best] && e === k.element) ? e : best), k.element);
}

/** Im Draft: das Angebot mit dem Element, wovon er am meisten hat (das Lieblingselement zählt doppelt). */
function draftWahl(w: Welt, h: Held, k: Botkopf, platz: number): string {
  const liste = angebot(w.saat, h.sitz, platz, h.kit);
  if (zufall(w) > k.treue) return liste[Math.floor(zufall(w) * liste.length)]!;
  const z = zaehle(h.kit);
  const wert = (id: string): number => {
    const e = elementVon(id)!;
    return z[e] + (e === k.element ? 1.5 : 0);
  };
  return liste.reduce((best, id) => (wert(id) > wert(best) ? id : best), liste[0]!);
}

/**
 * Einkaufen, wenn der Laden offen hat: das nächste Stück der Bauliste seines Hauptelements. Reicht das Geld noch
 * nicht für das Ganze, nimmt er ein Bauteil davon — so wird er stetig stärker, statt lange zu sparen.
 */
function kaufeEin(w: Welt, h: Held, k: Botkopf): void {
  if (!ladenOffen(h)) return;
  // Ein Wachposten für unterwegs, sobald das Geld auch noch für ein Grundteil reicht.
  if (h.posten === 0 && w.zeit > 45 && h.muenzen >= POSTEN.preis + 250) kaufePosten(w, h);
  const bau = BAU[hauptElement(h, k)].map(gegenstandNr);
  for (let runde = 0; runde < 6; runde += 1) {
    // Was schon fertig in der Tasche liegt, ist abgehakt; das erste Stück, das fehlt, ist dran.
    const frei = [...h.tasche];
    const naechstes = bau.find((nr) => {
      const platz = frei.indexOf(nr);
      if (platz < 0) return true;
      frei[platz] = -1;
      return false;
    });
    if (naechstes === undefined) return;
    if (kaufe(w, h, naechstes)) continue;
    const plan = kaufPlan(h.tasche, naechstes);
    if (!plan?.platz) return;
    // Die Bauteile, die noch fehlen (was schon da ist, hat der Plan verrechnet).
    const da = plan.verbraucht.map((platz) => h.tasche[platz]!);
    const teil = GEGENSTAENDE[naechstes]!.aus.map(gegenstandNr).find((nr) => {
      const i = da.indexOf(nr);
      if (i < 0) return true;
      da.splice(i, 1);
      return false;
    });
    if (teil === undefined || !kaufe(w, h, teil)) return;
  }
}

const TURM_WEIT = 8.5;

/** Steht der Pinguin im Schussfeld eines gegnerischen Turms, ohne dass eigene Vasallen davor stehen? */
function turmGefahr(w: Welt, h: Held, x: number, z: number): boolean {
  for (const t of w.tuerme) {
    if (t.team === h.team || t.tot) continue;
    if (abstand(x, z, t.x, t.z) > TURM_WEIT + 1.5) continue;
    const schirm = w.vasallen.some((v) => v.team === h.team && abstand(v.x, v.z, t.x, t.z) < TURM_WEIT);
    if (!schirm || t.ziel === h.id) return true;
  }
  return false;
}

/** Auf ein Ziel zulaufen — um die Felsen des Dschungels herum (kern/pfad.ts). */
function laufe(h: Held, x: number, z: number): void {
  if (Math.hypot(x - h.x, z - h.z) < 0.6) {
    h.eingabe.bx = 0;
    h.eingabe.bz = 0;
    return;
  }
  const p = naechsterSchritt(h.x, h.z, x, z);
  const dx = p.x - h.x;
  const dz = p.z - h.z;
  const d = Math.hypot(dx, dz) || 1;
  h.eingabe.bx = dx / d;
  h.eingabe.bz = dz / d;
}

/** Wie sehr brennt es auf einer Lane? Gegnerische Vasallen nahe den eigenen Bauten zählen am meisten. */
function laneDruck(w: Welt, h: Held, lane: number): number {
  const vor = h.team === 0 ? 1 : -1;
  let druck = 0;
  for (const v of w.vasallen) {
    if (v.lane !== lane) continue;
    // Wie weit ist der Vasall in die eigene Hälfte vorgedrungen (0 = Mitte, 1 = am Nexus)?
    const tief = Math.max(0, -v.z * vor) / 50;
    if (v.team !== h.team) druck += 1 + tief * 4;
    else druck += 0.3;
  }
  // Ein Gegner zählt für die Lane, auf der er steht (die Lanes schwingen — maßgeblich ist der Abstand zur Mitte der Lane).
  for (const feind of w.helden) {
    if (feind.team === h.team || feind.tot) continue;
    const n = naechsteLane(feind.x, feind.z);
    if (n.lane === lane && n.quer < 8) druck += 2;
  }
  return druck;
}

/**
 * Wo sich der Bot auf seiner Lane hinstellt: kurz hinter dem vordersten eigenen Vasallen, sonst am vordersten eigenen
 * Turm — immer auf der Mitte der Lane, auch wo sie schräg läuft.
 */
function lanePlatz(w: Welt, h: Held, lane: number): { x: number; z: number } {
  const vor = h.team === 0 ? 1 : -1;
  let best: Einheit | null = null;
  for (const v of w.vasallen) {
    if (v.team !== h.team || v.lane !== lane) continue;
    if (!best || v.z * vor > best.z * vor) best = v;
  }
  if (best) {
    const z = best.z - vor * 2.5;
    return { x: laneX(lane, z), z };
  }
  const tuerme = w.tuerme.filter((t) => t.team === h.team && t.lane === lane && !t.tot).sort((a, b) => b.z * vor - a.z * vor);
  if (tuerme[0]) {
    const z = tuerme[0].z - vor * 2;
    return { x: laneX(lane, z), z };
  }
  const weg = wegVon(h.team as Team, lane);
  return { x: weg[0]!.x, z: weg[0]!.z };
}

/** Die Reihenfolge, in der er Punkte setzt: die Ult, sobald es sie gibt, sonst Q vor E vor F. */
const LERN_REIHE = [3, 0, 1, 2] as const;

function punkteVerteilen(w: Welt, h: Held, k: Botkopf): void {
  const kann = (p: number): boolean => h.rang[p]! < RANG_MAX && h.stufe >= rangAb(p, h.rang[p]!);
  while (h.punkte > 0) {
    // Erst jeden Platz einmal belegen (Draft), dann ausbauen.
    const platz = LERN_REIHE.find((p) => h.rang[p] === 0 && kann(p)) ?? LERN_REIHE.find(kann);
    if (platz === undefined) return;
    const ok = h.kit[platz] === '' ? waehle(w, h, platz, draftWahl(w, h, k, platz)) : lerne(w, h, platz);
    if (!ok) return;
  }
}

/** Sprünge und Rutscher, mit denen man hinein-, aber auch hinauskommt. */
const SPRUENGE = ['rutscher', 'flammensprung', 'blitzsprung'];

/** Auf der Flucht: mit Sprung oder Rutscher weg vom Gegner, Richtung Brunnen. */
function entkomme(w: Welt, h: Held, x: number, z: number): boolean {
  for (let platz = 0; platz < PLAETZE; platz += 1) {
    if (SPRUENGE.includes(h.kit[platz] ?? '') && wurfBereit(h, platz) && wirke(w, h, platz, { x, z, id: -1 })) return true;
  }
  return false;
}

/** Sich selbst helfen, wenn es brennt: der Bambussnack (Reserve), sobald Leben fehlt und gerade etwas trifft. */
function staerkeDich(w: Welt, h: Held): void {
  if (h.hp / h.maxHp > 0.65 || h.ruhe > 4) return;
  for (let platz = 0; platz < PLAETZE; platz += 1) {
    if (h.kit[platz] === 'bambussnack' && wurfBereit(h, platz)) wirke(w, h, platz, { x: h.x, z: h.z, id: -1 });
  }
}

/** Die Rundumschläge: Sie treffen um den Bot herum, er muss dafür nah heran. */
const RUNDUM = ['flossenhieb', 'wirbel', 'stampfer', 'riesenpanda'];

/**
 * Wie nah der Bot für einen Rundumschlag heran muss. Holt der Schlag im Stehen aus (Stampfer: 0,9 s), läuft ein
 * Pinguin in der Zeit ein Stück weg — also um so viel näher, dass er auch dann noch im Kreis steht.
 */
function rundumNah(f: { radius: number; wirkzeit: number; imLauf?: boolean }, ziel: Einheit): number {
  return f.radius - 0.5 - (istHeld(ziel) && !f.imLauf ? f.wirkzeit * 3 : 0);
}

/** Schilde, die eine Fähigkeit abprallen lassen — die Antwort auf eine Ansage, aus der man nicht herauskommt. */
const SCHILDE = ['steinhaut', 'spiegeleis'];

/** Eine Ansage, in der der Bot steht: wie lange noch, wohin es hinausgeht (Richtung, Länge 1) und wie weit. */
interface Gefahr {
  kennung: number;
  zeit: number;
  nx: number;
  nz: number;
  weit: number;
}

/**
 * Steht der Bot in einer Ansage, die er sieht? Kreise am Boden (Zap, Maulsperre, Treibsand, Meteor …), Linien
 * (Feuerball, Kopfnuss, Lawine …), Schläge um den Gegner herum (Stampfer) und Würfe, die ihn anvisieren (dann gibt
 * es kein Hinauslaufen: `weit` ist unendlich). Die nächste, die einschlägt, zählt.
 */
function gefahrFuer(w: Welt, h: Held): Gefahr | null {
  let best: Gefahr | null = null;
  const nimm = (g: Gefahr): void => {
    if (!best || g.zeit < best.zeit) best = g;
  };
  const kreis = (kennung: number, zeit: number, x: number, z: number, r: number): void => {
    const d = abstand(h.x, h.z, x, z);
    if (d >= r + h.r) return;
    // Aus der Mitte heraus geht es in jede Richtung gleich weit: dann nach hinten, zum eigenen Brunnen.
    const nx = d > 0.2 ? (h.x - x) / d : 0;
    const nz = d > 0.2 ? (h.z - z) / d : h.team === 0 ? -1 : 1;
    nimm({ kennung, zeit, nx, nz, weit: r + h.r - d + 0.4 });
  };
  for (const feind of w.helden) {
    if (feind.team === h.team || feind.tot || !sieht(w, h.team, feind)) continue;
    const stand = wirkStand(feind);
    if (!stand) continue;
    const f = stand.f;
    const kennung = feind.sitz * 10 + feind.wirkPlatz;
    // Der Meteor fällt nach dem Ausholen noch (das Feld `brocken` unten übernimmt dann).
    const zeit = feind.wirkUhr + (f.id === 'meteor' ? 0.9 : 0);
    if (f.zielart === 'einheit') {
      if (feind.wirkZiel === h.id) nimm({ kennung, zeit, nx: 0, nz: 0, weit: Infinity });
    } else if (f.zielart === 'sofort') {
      if (f.radius > 0) kreis(kennung, zeit, feind.x, feind.z, f.radius);
    } else if (f.zielart === 'punkt') {
      // Die Eiswand tut nicht weh.
      if (f.radius > 0 && f.id !== 'eiswand') kreis(kennung, zeit, feind.wirkX, feind.wirkZ, f.radius);
    } else {
      // Eine Linie vom Gegner aus: Wie weit steht der Bot seitlich daneben?
      const lang = (h.x - feind.x) * feind.wirkX + (h.z - feind.z) * feind.wirkZ;
      if (lang < -0.5 || lang > f.reichweite + 1) continue;
      const quer = (h.x - feind.x) * feind.wirkZ - (h.z - feind.z) * feind.wirkX;
      const breit = (f.id === 'halsschwung' ? 3 : f.id === 'lawine' ? 2.2 : 1.1) + h.r;
      if (Math.abs(quer) >= breit) continue;
      const seite = quer >= 0 ? 1 : -1;
      nimm({ kennung, zeit, nx: feind.wirkZ * seite, nz: -feind.wirkX * seite, weit: breit - Math.abs(quer) + 0.4 });
    }
  }
  for (const feld of w.felder) {
    if (feld.art === 'brocken' && feld.team !== h.team) kreis(1000 + feld.id, feld.uhr, feld.x, feld.z, feld.r);
  }
  return best;
}

/**
 * Ansagen sehen und reagieren — läuft in jedem Bild, nicht nur beim Nachdenken: Über jede Ansage entscheidet der
 * Bot genau einmal (`BOT_AUSWEICHEN`). Reagiert er, läuft er nach einer Schrecksekunde auf dem kürzesten Weg aus
 * dem Feld, wenn die Zeit dafür reicht und es nicht unter einen Turm führt; sonst setzt er einen Schild auf, wenn
 * er einen hat. Gibt zurück, ob er gerade ausweicht (dann ruht der übrige Plan).
 */
function weicheAus(w: Welt, h: Held, k: Botkopf, dt: number): boolean {
  if (h.tot || h.engelUhr > 0 || h.rutschUhr > 0) {
    k.ausweichUhr = 0;
    return false;
  }
  if (k.ausweichUhr > 0) {
    k.ausweichUhr -= dt;
    k.schreck -= dt;
    if (k.schreck > 0) return false;
    const e = h.eingabe;
    e.angriff = false;
    e.zielId = -1;
    const geht = k.ausweichWeit > 0.05;
    e.bx = geht ? k.ausweichX : 0;
    e.bz = geht ? k.ausweichZ : 0;
    if (geht && h.bewegt) k.ausweichWeit -= heldTempo(h) * dt;
    return true;
  }
  const g = gefahrFuer(w, h);
  if (!g) return false;
  if (g.kennung === k.gefahr && w.zeit < k.gefahrBis) return false;
  k.gefahr = g.kennung;
  k.gefahrBis = w.zeit + g.zeit + 0.1;
  if (zufall(w) > BOT_AUSWEICHEN) return false;
  const schreck = 0.12 + zufall(w) * 0.12;
  // Reicht die Zeit, um hinauszulaufen? Wer selbst im Stehen ausholt oder festgehalten wird, kommt nicht weg.
  const steht = h.wurzel > 0 || h.betaeubt > 0 || (h.wirkPlatz >= 0 && !faehigkeit(h, h.wirkPlatz)?.imLauf);
  const schafft = !steht && g.weit <= heldTempo(h) * (g.zeit - schreck) * 0.9;
  if (schafft && !turmGefahr(w, h, h.x + g.nx * g.weit, h.z + g.nz * g.weit)) {
    k.ausweichUhr = g.zeit + 0.1;
    k.schreck = schreck;
    k.ausweichX = g.nx;
    k.ausweichZ = g.nz;
    k.ausweichWeit = g.weit;
    return false;
  }
  // Kein Weg hinaus: der Schild, wenn einer bereit ist (er wirkt sofort).
  if (h.bann <= 0) {
    for (let platz = 0; platz < PLAETZE; platz += 1) {
      if (SCHILDE.includes(h.kit[platz] ?? '') && wurfBereit(h, platz) && wirke(w, h, platz, { x: h.x, z: h.z, id: -1 })) break;
    }
  }
  return false;
}

/**
 * Fähigkeiten auf ein Ziel werfen. Gibt zurück, ob etwas geworfen wurde. `flucht`: Er ist auf dem Rückzug — dann
 * nichts, was ihn zum Gegner bringt oder den Gegner zu ihm, und nichts, wofür er lange stehen bleiben müsste.
 */
function werfe(w: Welt, h: Held, ziel: Einheit, nurKlein: boolean, flucht = false): boolean {
  const d = abstand(h.x, h.z, ziel.x, ziel.z);
  const vor = h.team === 0 ? 1 : -1;
  // Vorhalten: Läuft der Gegner, ist er nach der Wirkzeit ein Stück weiter (nicht ganz — er kann auch abdrehen).
  const laeuft = istHeld(ziel) && ziel.bewegt && ziel.betaeubt <= 0 && ziel.wurzel <= 0;
  const vx = laeuft ? Math.sin(ziel.rich) * heldTempo(ziel) * 0.8 : 0;
  const vz = laeuft ? Math.cos(ziel.rich) * heldTempo(ziel) * 0.8 : 0;
  // Q zuerst (sie klingt am schnellsten ab), dann E und F, zuletzt die Ult.
  for (let platz = 0; platz < PLAETZE; platz += 1) {
    if (nurKlein && platz !== 0) continue;
    if (!wurfBereit(h, platz)) continue;
    const f = faehigkeit(h, platz);
    if (!f) continue;
    if (flucht && (SPRUENGE.includes(f.id) || f.id === 'haken')) continue;
    // Auf der Flucht bleibt er nicht lange stehen: nur, was schnell geht oder im Lauf wirkt.
    if (flucht && f.wirkzeit > 0.4 && !f.imLauf) continue;
    switch (f.id) {
      case 'kaiser':
        if (d < 8 && wirke(w, h, platz, { x: h.x, z: h.z, id: -1 })) return true;
        continue;
      case 'galopp':
        // Zum Nachsetzen und zum Weglaufen gleich gut.
        if (istHeld(ziel) && d < 12 && wirke(w, h, platz, { x: h.x, z: h.z, id: -1 })) return true;
        continue;
      case 'bambussnack':
        // Entscheidet `staerkeDich` — nicht an ein Ziel gebunden.
        continue;
      case 'halsschwung':
        // Nur, wenn der Gegner wirklich im Bogen steht.
        if (d > f.reichweite - 0.5) continue;
        break;
      case 'flammensprung':
      case 'blitzsprung':
        // Auf den Gegner springen — aber nicht unter seinen Turm.
        if (!istHeld(ziel) || d > f.reichweite + 1 || d < 2.5 || turmGefahr(w, h, ziel.x, ziel.z)) continue;
        break;
      case 'haken':
        if (!istHeld(ziel) || d > f.reichweite - 1.5 || d < 3) continue;
        break;
      case 'eisloch':
        // Vor dem Kampf ein Loch hinter sich: der Rückweg, wenn es eng wird (zurückgesprungen wird in botSchritt).
        if (h.ankerUhr <= 0 && istHeld(ziel) && d < 10 && wirke(w, h, platz, { x: h.x, z: h.z - vor * 6, id: -1 })) return true;
        continue;
      case 'eiswand':
        // Die Wand hinter den Gegner: schneidet ihm den Rückweg ab.
        if (istHeld(ziel) && d < f.reichweite - 2.5 && wirke(w, h, platz, { x: ziel.x, z: ziel.z + vor * 2.5, id: -1 })) return true;
        continue;
      case 'feuerfeld':
        // Zwischen sich und den Gegner: Er brennt, der Bot heilt.
        if (d < f.reichweite + 2 && wirke(w, h, platz, { x: (h.x + ziel.x * 2) / 3, z: (h.z + ziel.z * 2) / 3, id: -1 })) return true;
        continue;
      case 'flossenhieb':
      case 'wirbel':
      case 'stampfer':
      case 'riesenpanda':
        // Nur aus der Nähe: Der Schlag geht um den Bot herum.
        if (d < rundumNah(f, ziel) && wirke(w, h, platz, { x: h.x, z: h.z, id: -1 })) return true;
        continue;
      case 'spiegeleis':
      case 'schattenschritt':
        // Hinein in den Kampf, um aus dem Schatten zuzuschlagen — oder hinaus, wenn das Leben knapp wird.
        if (((istHeld(ziel) && d < 9) || h.hp < h.maxHp * 0.35) && wirke(w, h, platz, { x: h.x, z: h.z, id: -1 })) return true;
        continue;
      case 'irrlichter':
      case 'moewen':
        // Möwen und Irrlichter lohnen sich, wenn ein Pinguin gleich in ihre Reichweite kommt.
        if (istHeld(ziel) && d < 8 && wirke(w, h, platz, { x: h.x, z: h.z, id: -1 })) return true;
        continue;
      case 'schneemann':
        // Zwischen sich und den Gegner, etwas näher bei sich: Wer herankommt, läuft durch die Schneebälle.
        if (istHeld(ziel) && d < 11 && wirke(w, h, platz, { x: h.x + (ziel.x - h.x) * 0.35, z: h.z + (ziel.z - h.z) * 0.35, id: -1 })) return true;
        continue;
      case 'steinhaut':
        // Vor dem Schlagabtausch aufsetzen, wenn der Gegner etwas zu werfen hat.
        if (istHeld(ziel) && d < 11 && ziel.abkling.some((a, p) => ziel.rang[p]! > 0 && a <= 0.5) && wirke(w, h, platz, { x: h.x, z: h.z, id: -1 })) return true;
        continue;
      case 'donnerspeer':
        if (!istHeld(ziel) || d > f.reichweite - 2) continue;
        break;
      case 'lawine':
        // Die Lawine rollt nach dem Ausholen noch: am Ende ihrer Bahn läuft jeder heraus.
        if (d > f.reichweite - 4) continue;
        break;
      case 'rutscher':
        // Auf den Gegner zu schlittern, wenn er in Rutschweite ist und der Weg sich lohnt.
        if (!istHeld(ziel) || d > 16 || d < 3) continue;
        break;
      case 'blitz':
        // Auf Aufgeladene sofort; sonst nur, wenn der Zap nicht gleich wieder da ist.
        if (d > f.reichweite) continue;
        if (ziel.geladen <= 0 && h.kit[0] === 'zap' && h.abkling[0]! < 1.5 && d < 8) continue;
        break;
      default:
        if (d > f.reichweite + (f.zielart === 'punkt' ? f.radius * 0.6 : 0)) continue;
    }
    // Etwas Streuung: Der Bot trifft Zap, Blitz und Meteor nicht immer.
    const streu = f.zielart === 'einheit' ? 0 : (zufall(w) - 0.5) * 3;
    // Wohin der Gegner läuft, während der Wurf ausholt (der Meteor fällt danach noch).
    const vorhalt = f.zielart === 'einheit' ? 0 : f.wirkzeit + (f.id === 'meteor' ? 0.5 : 0);
    if (wirke(w, h, platz, { x: ziel.x + vx * vorhalt + streu, z: ziel.z + vz * vorhalt + streu * 0.5, id: ziel.id })) return true;
  }
  return false;
}

/** Zurück ins Eisloch, wenn eins offen ist und es sich lohnt (weit genug weg). */
function springeZurueck(w: Welt, h: Held): boolean {
  if (h.ankerUhr <= 0 || abstand(h.x, h.z, h.ankerX, h.ankerZ) < 4) return false;
  for (let platz = 0; platz < PLAETZE; platz += 1) {
    if (h.kit[platz] === 'eisloch' && wurfBereit(h, platz)) return wirke(w, h, platz, { x: h.x, z: h.z, id: -1 });
  }
  return false;
}

export function botSchritt(w: Welt, h: Held, k: Botkopf, dt: number): void {
  if (w.ausgang) return;
  // Startwahl: Der Bot wählt sofort und wartet dann wie alle, bis es losgeht.
  if (w.startUhr > 0) {
    if (h.auto === null) waehleAuto(w, h, zufall(w) < BOT_AUTO_TREU ? k.element : ELEMENT_REIHE[Math.floor(zufall(w) * ELEMENT_REIHE.length)]!);
    return;
  }
  k.laneUhr -= dt;
  k.denkUhr -= dt;
  // Ansagen der Gegner: Wer gerade aus einem Kreis läuft, plant so lange nichts anderes.
  if (weicheAus(w, h, k, dt)) return;
  if (k.denkUhr > 0) return;
  // Rund drei Entscheidungen je Sekunde, leicht versetzt — ein Mensch reagiert auch nicht in jedem Bild.
  k.denkUhr = 0.28 + zufall(w) * 0.14;
  const e = h.eingabe;
  e.angriff = false;
  e.zielId = -1;
  punkteVerteilen(w, h, k);
  kaufeEin(w, h, k);
  // Vom Engel aufgefangen: nach einer Schrecksekunde aufstehen.
  if (h.engelUhr > 0) {
    if (h.engelUhr < PASSIV.zweitesLeben.dauer - 0.6 - zufall(w) * 0.8) nutze(w, h, meisterPlaetze(h.tasche).findIndex((p) => GEGENSTAENDE[h.tasche[p]!]?.aktiv?.art === 'engel'));
    return;
  }
  if (h.tot) {
    e.bx = 0;
    e.bz = 0;
    k.flucht = false;
    k.lager = -1;
    return;
  }
  const anteil = h.hp / h.maxHp;
  staerkeDich(w, h);
  // Der Gegner, um den es geht: der nächste lebende gegnerische Pinguin, den das Team sieht. Wen er nicht sieht
  // (hinter Felsen, im Busch), für den gibt es keinen Plan — wie bei einem Menschen.
  const feinde = w.helden.filter((x) => x.team !== h.team);
  const feind = feinde.filter((x) => !x.tot && sieht(w, h.team, x)).sort((a, b) => abstand(h.x, h.z, a.x, a.z) - abstand(h.x, h.z, b.x, b.z))[0] ?? feinde[0]!;
  const feindD = feind.tot || !sieht(w, h.team, feind) ? Infinity : abstand(h.x, h.z, feind.x, feind.z);
  botNutze(w, h, feindD, anteil);
  // Wachposten stellen: vor den eigenen Türmen, wo noch keiner des Teams steht — am Rand zum Dschungel, also ein
  // Stück zur Mitte zwischen den Lanes hin.
  if (h.posten > 0 && Math.abs(h.z) < 16 && !w.posten.some((p) => p.team === h.team && abstand(p.x, p.z, h.x, h.z) < 18)) stellePosten(w, h, h.x + (mitteBei(h.z) - h.x) * 0.4, h.z);
  const brunnen = BRUNNEN[h.team as Team];

  // 1. Rückzug
  if (anteil < 0.28) k.flucht = true;
  if (k.flucht) {
    if (anteil > 0.8) k.flucht = false;
    else {
      // Auf der Flucht: erst ins Eisloch zurück oder davonspringen, dann werfen, was den Verfolger aufhält.
      if (feindD < 10 && (springeZurueck(w, h) || entkomme(w, h, brunnen.x, brunnen.z))) return;
      if (feindD < 8) werfe(w, h, feind, false, true);
      laufe(h, brunnen.x, brunnen.z);
      return;
    }
  }

  // 2. Nicht allein unter dem Turm: zurück, auf der Lane die Lane entlang.
  if (turmGefahr(w, h, h.x, h.z)) {
    const vor = h.team === 0 ? 1 : -1;
    const z = h.z - vor * 6;
    const n = naechsteLane(h.x, h.z);
    laufe(h, n.quer < 6 ? laneX(n.lane, z) : h.x, z);
    return;
  }

  // 3. Den Gegner angehen
  const weit = heldReichweite(h);
  if (feindD < 11) {
    const feindAnteil = feind.hp / feind.maxHp;
    const lohnt = anteil >= feindAnteil - 0.15 || feindAnteil < 0.3;
    if (lohnt && !turmGefahr(w, h, feind.x, feind.z)) {
      werfe(w, h, feind, false);
      e.angriff = true;
      e.zielId = feind.id;
      // Wer einen Rundumschlag bereit hat (Stampfer, Riesenpanda, Flossenhieb, Eiswirbel), geht dafür so nah heran, dass er trifft.
      let nah = Infinity;
      for (let p = 0; p < PLAETZE; p += 1) {
        const f = faehigkeit(h, p);
        if (f && wurfBereit(h, p) && RUNDUM.includes(f.id)) nah = Math.min(nah, rundumNah(f, feind) - 1);
      }
      if (feindD > Math.min(nah, weit - 0.5)) laufe(h, feind.x, feind.z);
      else {
        e.bx = 0;
        e.bz = 0;
      }
      return;
    }
    // Lohnt nicht: Abstand halten und aus der Ferne werfen.
    if (feindD < weit + 1 && wurfBereit(h, 0)) werfe(w, h, feind, true);
  }

  // 4. Lane wählen (mit Trägheit, sonst pendelt er)
  if (k.laneUhr <= 0) {
    const a = laneDruck(w, h, 0);
    const b = laneDruck(w, h, 1);
    // Zu zweit teilt man sich auf: Der Bot nimmt die Lane, auf der sein Partner nicht steht (zwei Bots: fest nach Sitz).
    const partner = w.helden.find((x) => x.team === h.team && x !== h);
    const beiPartner = partner ? naechsteLane(partner.x, partner.z) : null;
    const geteilt = !partner ? -1 : partner.bot ? (h.sitz < partner.sitz ? 0 : 1) : partner.tot || !beiPartner || beiPartner.quer > 8 ? -1 : 1 - beiPartner.lane;
    const neu = geteilt >= 0 ? geteilt : a > b + 1.5 ? 0 : b > a + 1.5 ? 1 : k.lane;
    if (neu !== k.lane) k.lager = -1;
    k.lane = neu;
    k.laneUhr = 10;
  }

  // 5. Was in Reichweite ist, angreifen: schwächster Vasall zuerst, Bauten nur mit Vasallen davor
  let ziel: Einheit | null = null;
  // Eine gegnerische Eiswand direkt vor der Nase: kaputt schlagen, sonst steht er 30 Sekunden davor.
  for (const m of w.mauern) if (m.team !== h.team && weite(h.x, h.z, m) < 2.5) ziel = m;
  if (!ziel) {
    for (const v of w.vasallen) {
      if (v.team === h.team) continue;
      if (abstand(h.x, h.z, v.x, v.z) > weit + 2) continue;
      if (!ziel || v.hp < ziel.hp) ziel = v;
    }
  }
  if (!ziel) {
    for (const t of [...w.tuerme, w.nexus[1 - h.team]!]) {
      if (t.team === h.team || !angreifbar(w, t)) continue;
      if (abstand(h.x, h.z, t.x, t.z) - t.r <= weit + 3 && !turmGefahr(w, h, t.x, t.z - (h.team === 0 ? 1 : -1) * (weit - 1))) ziel = t;
    }
  }
  if (ziel) {
    e.angriff = true;
    e.zielId = ziel.id;
    // Den normalen Wurf auch auf Vasallen — er klingt schnell ab und räumt die Welle.
    if (!istHeld(ziel) && ziel.id >= 100 && zufall(w) < 0.12) werfe(w, h, ziel, true);
    const d = weite(h.x, h.z, ziel);
    if (d > weit - 0.3) laufe(h, ziel.x, ziel.z);
    else {
      e.bx = 0;
      e.bz = 0;
    }
    return;
  }

  // 6. Ruhige Lane: ein Lager im eigenen Dschungel (der Drache ab Stufe 5)
  const ruhig = !w.vasallen.some((v) => v.team !== h.team && v.lane === k.lane && abstand(v.x, v.z, h.x, h.z) < 22);
  if (k.lager < 0 && ruhig && anteil > 0.6) {
    const vor = h.team === 0 ? 1 : -1;
    let bestD = Infinity;
    w.monster.forEach((m, i) => {
      if (m.tot) return;
      const l = LAGER[i]!;
      if (l.typ === 'drache' ? h.stufe < 5 || anteil < 0.75 : l.z * vor > 0) return;
      const d = abstand(h.x, h.z, l.x, l.z);
      if (d < bestD && d < 30) {
        bestD = d;
        k.lager = i;
      }
    });
  }
  if (k.lager >= 0) {
    const m = w.monster[k.lager]!;
    if (m.tot || anteil < 0.4 || !ruhig) k.lager = -1;
    else {
      e.angriff = true;
      e.zielId = m.id;
      if (abstand(h.x, h.z, m.x, m.z) - m.r > weit - 0.5) laufe(h, m.x, m.z);
      else {
        e.bx = 0;
        e.bz = 0;
        if (zufall(w) < 0.3) werfe(w, h, m, m.typ !== 'drache');
      }
      return;
    }
  }

  // 7. Auf die Lane stellen
  const p = lanePlatz(w, h, k.lane);
  laufe(h, p.x, p.z);
}
