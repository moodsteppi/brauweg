/**
 * Die Bahnprüfung: Was muss eine Karte erfüllen, damit sie spielbar ist?
 *
 * Vierzig Bahnen von Hand nachzuspielen schafft niemand, und die Fehler, die
 * hier gefunden werden, fallen im Spiel erst auf, wenn ein Mensch feststeckt:
 * ein Loch, das in einer Wand liegt; ein Abschlag außerhalb des Felds; eine
 * Kammer, in die kein Ball hineinrollt. Deshalb prüft das hier — und der
 * Vitest über alle Karten macht daraus eine Bedingung fürs Grünwerden.
 *
 * Zwei Arten von Prüfung stehen nebeneinander:
 *
 *   - `pruefeKarte` prüft Form, Grenzen, Abstände und Erreichbarkeit. Rein
 *     geometrisch, in Millisekunden.
 *   - `botLoestKarte` spielt die Bahn tatsächlich durch. Das findet, was keine
 *     Geometrie findet: eine Bahn, die zwar erreichbar, aber nicht spielbar
 *     ist, weil das Loch nur über einen Schlag geht, den es nicht gibt.
 */

import { erreichbarVon, erreichbarZwischen, grubenVon, wegfeld } from './bot';
import { KISTE_R } from './faehigkeit';
import { gefaelle, hatHoehe, stufenVon } from './hoehe';
import {
  type Hoehenteil,
  type Karte,
  type Wand,
  type Zone,
  abstandQuadrat,
  abstandZuWaenden,
  istInZone,
  istKreis,
  istRechteck,
} from './karte';
import { type Lochmodifikatoren, OHNE_MODIFIKATOR } from './modifikator';
import {
  type Botstufe,
  HAFTGRENZE,
  type Partiezustand,
  SCHWERKRAFT,
  neuePartie,
  physikwerte,
  schritt,
  starteLoch,
} from './physik';
import { punktInWand } from './powerup';

/** Kleinster Abstand eines Abschlags zu einer Wand. */
export const ABSCHLAG_WANDABSTAND = 1.2;
/** Kleinster Abstand zweier Abschläge zueinander. */
export const ABSCHLAG_ABSTAND = 0.9;
/** Kleinster Abstand des Lochs zu einer Wand. */
export const LOCH_WANDABSTAND = 1.5;
/** Deckel der Probesimulation in Takten (150 s). */
export const PROBE_TAKTE = 3000;

/*
 * Golf neu (seit dem 28.11.2026): Grenzen für Höhenteile und Kisten. Geprüft
 * wird nur, was eine Bahn davon hat — eine Bahn ohne `hoehen` und ohne
 * `kisten` geht durch keine dieser Zeilen.
 */
/** Steilste Rampe: 1 auf 2. Steiler rollt kein Schlag mehr hinauf, und die Bühne zeigt eine Wand. */
export const RAMPE_STEIGUNG_MAX = 0.5;
/** Höchster Hügel bzw. tiefste Mulde im Verhältnis zum Radius — die steilste Stelle liegt dann bei 0,46. */
export const HUEGEL_VERHAELTNIS_MAX = 0.3;
/** Kein Bahnteil liegt höher oder tiefer als das, in E. */
export const HOEHE_MAX = 4;
export const HOEHE_MIN = -1.5;
/** So weit bleiben Abschlag und Loch von jeder Stufe, in E. */
export const STUFEN_ABSTAND = 1;
/** So weit bleibt eine Kiste von jeder Wand, in E. */
export const KISTE_WANDABSTAND = 0.9;
/** So weit bleibt eine Kiste von Loch und Abschlag, in E. */
export const KISTE_ABSTAND = 2;
/** Höchstens so viele Kisten je Bahn. */
export const KISTEN_MAX = 6;

/* --------------------------------------------------------------------------
 * Geometrie
 * ----------------------------------------------------------------------- */

function imFeld(karte: Karte, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x <= karte.breite && y <= karte.hoehe;
}

function wandImFeld(karte: Karte, wand: Wand): boolean {
  if (istRechteck(wand)) {
    return (
      wand.w > 0 &&
      wand.h > 0 &&
      imFeld(karte, wand.x, wand.y) &&
      imFeld(karte, wand.x + wand.w, wand.y + wand.h)
    );
  }
  return wand.dicke > 0 && imFeld(karte, wand.ax, wand.ay) && imFeld(karte, wand.bx, wand.by);
}

function zoneImFeld(karte: Karte, zone: Zone): boolean {
  if (zone.art === 'drehkreuz') {
    const halb = zone.laenge / 2;
    return imFeld(karte, zone.x - halb, zone.y - halb) && imFeld(karte, zone.x + halb, zone.y + halb);
  }
  if (zone.art === 'portal' || zone.art === 'bumper' || zone.art === 'strudel') {
    return imFeld(karte, zone.x - zone.r, zone.y - zone.r) && imFeld(karte, zone.x + zone.r, zone.y + zone.r);
  }
  if (istKreis(zone)) {
    return imFeld(karte, zone.x - zone.r, zone.y - zone.r) && imFeld(karte, zone.x + zone.r, zone.y + zone.r);
  }
  return imFeld(karte, zone.x, zone.y) && imFeld(karte, zone.x + zone.w, zone.y + zone.h);
}

/* --------------------------------------------------------------------------
 * Höhe und Kisten (Golf neu)
 * ----------------------------------------------------------------------- */

/** Abstand eines Punktes zur nächsten Stufe (jede Kante, an der die Höhe springt — auch die flache Flanke am Fuß einer Rampe). */
function abstandZuStufen(karte: Karte, x: number, y: number): number {
  let besteQ = Infinity;
  for (const stufe of stufenVon(karte)) {
    const q = abstandQuadrat(stufe.seg, x, y);
    if (q < besteQ) besteQ = q;
  }
  return Math.sqrt(besteQ);
}

/** Hangabtrieb an einem Ort in E/s² — dieselbe Rechnung wie in der Physik (`unterschrittHoch`). */
function hangabtrieb(teile: readonly Hoehenteil[] | undefined, x: number, y: number): number {
  const g = gefaelle(teile, x, y, [0, 0]);
  const steigung = Math.sqrt(g[0] * g[0] + g[1] * g[1]);
  return (SCHWERKRAFT * steigung) / (1 + steigung * steigung);
}

/** Liegt ein Ball hier ruhig — fern jeder Stufe und auf einem Hang, an dem er haftet? */
function pruefeRuheplatz(karte: Karte, name: string, x: number, y: number, fehler: string[]): void {
  const stufe = abstandZuStufen(karte, x, y);
  if (stufe < STUFEN_ABSTAND) {
    fehler.push(`${name} liegt an einer Stufe (${stufe.toFixed(2)} E, noetig ${STUFEN_ABSTAND})`);
  }
  const zug = hangabtrieb(karte.hoehen, x, y);
  if (zug > HAFTGRENZE) {
    fehler.push(`${name} liegt an einem Hang, an dem kein Ball liegen bleibt (${zug.toFixed(2)} E/s², erlaubt ${HAFTGRENZE})`);
  }
}

/** Die Höhenteile einer Bahn: im Feld, mit Maß, nicht zu steil, nicht zu hoch. */
function pruefeHoehen(karte: Karte, fehler: string[]): void {
  const teile = karte.hoehen;
  if (teile === undefined) return;
  for (let i = 0; i < teile.length; i += 1) {
    const t = teile[i];
    if (t.art === 'huegel') {
      if (!(t.r > 0) || !imFeld(karte, t.x - t.r, t.y - t.r) || !imFeld(karte, t.x + t.r, t.y + t.r)) {
        fehler.push(`Hoehenteil ${i} (huegel) liegt nicht im Feld`);
        continue;
      }
      const betrag = t.hoch < 0 ? -t.hoch : t.hoch;
      if (!(betrag > 0) || betrag > t.r * HUEGEL_VERHAELTNIS_MAX) {
        fehler.push(`Hoehenteil ${i} (huegel) ist zu steil: ${t.hoch} hoch bei Radius ${t.r} (erlaubt ${HUEGEL_VERHAELTNIS_MAX} je Radius)`);
      }
      continue;
    }
    if (!(t.w > 0) || !(t.h > 0) || !imFeld(karte, t.x, t.y) || !imFeld(karte, t.x + t.w, t.y + t.h)) {
      fehler.push(`Hoehenteil ${i} (${t.art}) liegt nicht im Feld`);
      continue;
    }
    if (t.art === 'plateau') {
      if (!(t.hoch >= HOEHE_MIN && t.hoch <= HOEHE_MAX)) {
        fehler.push(`Hoehenteil ${i} (plateau) liegt mit ${t.hoch} nicht in ${HOEHE_MIN}..${HOEHE_MAX}`);
      }
      continue;
    }
    if (!(t.von >= HOEHE_MIN && t.von <= HOEHE_MAX && t.bis >= HOEHE_MIN && t.bis <= HOEHE_MAX)) {
      fehler.push(`Hoehenteil ${i} (rampe) liegt mit ${t.von}..${t.bis} nicht in ${HOEHE_MIN}..${HOEHE_MAX}`);
    }
    const lang = t.nach === 'n' || t.nach === 's' ? t.h : t.w;
    const steigung = (t.bis - t.von) / lang;
    if (steigung > RAMPE_STEIGUNG_MAX || steigung < -RAMPE_STEIGUNG_MAX) {
      fehler.push(`Hoehenteil ${i} (rampe) ist zu steil: ${(steigung < 0 ? -steigung : steigung).toFixed(2)} (erlaubt ${RAMPE_STEIGUNG_MAX})`);
    }
  }
}

/** Die Kisten einer Bahn: im Feld, frei von Wand, Stufe und Zone, mit Abstand zu Loch, Abschlag und einander. */
function pruefeKisten(karte: Karte, fehler: string[]): void {
  const kisten = karte.kisten;
  if (kisten === undefined) return;
  if (kisten.length > KISTEN_MAX) fehler.push(`${kisten.length} Kisten, erlaubt sind ${KISTEN_MAX}`);
  for (let i = 0; i < kisten.length; i += 1) {
    const [x, y] = kisten[i];
    if (!imFeld(karte, x, y)) {
      fehler.push(`Kiste ${i} liegt ausserhalb des Feldes`);
      continue;
    }
    if (punktInWand(karte, x, y)) {
      fehler.push(`Kiste ${i} liegt in einer Wand`);
      continue;
    }
    const wand = abstandZuWaenden(karte, x, y);
    if (wand < KISTE_WANDABSTAND) {
      fehler.push(`Kiste ${i} liegt zu nah an einer Wand (${wand.toFixed(2)} E, noetig ${KISTE_WANDABSTAND})`);
    }
    // An einer Stufe läge die Kiste halb auf dem Podest und halb davor.
    const stufe = abstandZuStufen(karte, x, y);
    if (stufe < KISTE_R) fehler.push(`Kiste ${i} liegt an einer Stufe (${stufe.toFixed(2)} E, noetig ${KISTE_R})`);
    // Sand und Eis sind Boden; alles andere (Wasser, Portal, Strudel …) nimmt den Ball weg, bevor er sammelt.
    for (const zone of karte.zonen) {
      if (zone.art === 'sand' || zone.art === 'eis') continue;
      if (zone.art === 'drehkreuz') {
        const r = zone.laenge / 2 + KISTE_R;
        if ((x - zone.x) * (x - zone.x) + (y - zone.y) * (y - zone.y) < r * r) {
          fehler.push(`Kiste ${i} liegt im Kreis eines Drehkreuzes`);
        }
        continue;
      }
      if (
        istInZone(zone, x, y) ||
        istInZone(zone, x + KISTE_R, y) ||
        istInZone(zone, x - KISTE_R, y) ||
        istInZone(zone, x, y + KISTE_R) ||
        istInZone(zone, x, y - KISTE_R)
      ) {
        fehler.push(`Kiste ${i} liegt in einer Zone (${zone.art})`);
      }
    }
    const zumLoch = Math.sqrt((x - karte.loch[0]) * (x - karte.loch[0]) + (y - karte.loch[1]) * (y - karte.loch[1]));
    if (zumLoch < KISTE_ABSTAND) fehler.push(`Kiste ${i} liegt zu nah am Loch (${zumLoch.toFixed(2)} E, noetig ${KISTE_ABSTAND})`);
    for (let a = 0; a < karte.abschlaege.length; a += 1) {
      const [ax, ay] = karte.abschlaege[a];
      const d = Math.sqrt((x - ax) * (x - ax) + (y - ay) * (y - ay));
      if (d < KISTE_ABSTAND) fehler.push(`Kiste ${i} liegt zu nah am Abschlag ${a} (${d.toFixed(2)} E, noetig ${KISTE_ABSTAND})`);
    }
    for (let j = i + 1; j < kisten.length; j += 1) {
      const d = Math.sqrt((x - kisten[j][0]) * (x - kisten[j][0]) + (y - kisten[j][1]) * (y - kisten[j][1]));
      if (d < KISTE_ABSTAND) fehler.push(`Kisten ${i} und ${j} liegen ${d.toFixed(2)} E auseinander (noetig ${KISTE_ABSTAND})`);
    }
  }
}

/** Alle Zonen, in denen der Punkt liegt (Drehkreuze zählen nicht als Fläche). */
export function zonenAmPunkt(karte: Karte, x: number, y: number): Zone[] {
  const treffer: Zone[] = [];
  for (let i = 0; i < karte.zonen.length; i += 1) {
    if (istInZone(karte.zonen[i], x, y)) treffer.push(karte.zonen[i]);
  }
  return treffer;
}

/* --------------------------------------------------------------------------
 * Prüfung
 * ----------------------------------------------------------------------- */

/**
 * Prüft eine Karte. Leere Liste heißt: in Ordnung.
 *
 * `alleKarten` ist optional und nur für die Eindeutigkeit der Kennung da —
 * eine doppelte `id` sieht man einer einzelnen Karte nicht an, und der
 * Segment-Zwischenspeicher würde sie später klaglos hinnehmen.
 */
export function pruefeKarte(karte: Karte, alleKarten?: readonly Karte[]): string[] {
  const fehler: string[] = [];

  if (karte.id.trim() === '') fehler.push('Kennung fehlt');
  if (karte.name.trim() === '') fehler.push('Name fehlt');
  if (alleKarten !== undefined) {
    let gleiche = 0;
    for (const k of alleKarten) if (k.id === karte.id) gleiche += 1;
    if (gleiche > 1) fehler.push(`Kennung ${karte.id} kommt ${gleiche}-mal vor`);
  }
  if (karte.schwierigkeit < 1 || karte.schwierigkeit > 5) {
    fehler.push(`Schwierigkeit ${karte.schwierigkeit} liegt nicht in 1..5`);
  }
  if (karte.breite < 12 || karte.breite > 40) fehler.push(`Breite ${karte.breite} liegt nicht in 12..40`);
  if (karte.hoehe < 16 || karte.hoehe > 64) fehler.push(`Hoehe ${karte.hoehe} liegt nicht in 16..64`);
  if (karte.schlagLimit < 6 || karte.schlagLimit > 12) {
    fehler.push(`Schlaglimit ${karte.schlagLimit} liegt nicht in 6..12`);
  }
  if (karte.zeitLimitS < 45 || karte.zeitLimitS > 120) {
    fehler.push(`Zeitlimit ${karte.zeitLimitS} s liegt nicht in 45..120`);
  }
  if (karte.par < 1 || karte.par > karte.schlagLimit - 2) {
    fehler.push(`Par ${karte.par} liegt nicht in 1..${karte.schlagLimit - 2}`);
  }

  for (let i = 0; i < karte.waende.length; i += 1) {
    if (!wandImFeld(karte, karte.waende[i])) fehler.push(`Wand ${i} liegt nicht im Feld`);
  }
  for (let i = 0; i < karte.zonen.length; i += 1) {
    const zone = karte.zonen[i];
    if (!zoneImFeld(karte, zone)) fehler.push(`Zone ${i} (${zone.art}) liegt nicht im Feld`);
    if (zone.art === 'portal' && !imFeld(karte, zone.ziel.x, zone.ziel.y)) {
      fehler.push(`Zone ${i} (portal) zielt aus dem Feld heraus`);
    }
    if (zone.art === 'strudel' && zone.ziel !== undefined && !imFeld(karte, zone.ziel.x, zone.ziel.y)) {
      fehler.push(`Zone ${i} (strudel) zielt aus dem Feld heraus`);
    }
  }

  // Golf neu: Höhenteile und Kisten — nur an Bahnen, die welche haben.
  pruefeHoehen(karte, fehler);
  pruefeKisten(karte, fehler);

  // Loch
  const [lx, ly] = karte.loch;
  if (!imFeld(karte, lx, ly)) fehler.push('Loch liegt ausserhalb des Feldes');
  else {
    const abstand = abstandZuWaenden(karte, lx, ly);
    if (abstand < LOCH_WANDABSTAND) {
      fehler.push(`Loch liegt in oder zu nah an einer Wand (${abstand.toFixed(2)} E, noetig ${LOCH_WANDABSTAND})`);
    }
    const zonen = zonenAmPunkt(karte, lx, ly);
    if (zonen.length > 0) fehler.push(`Loch liegt in einer Zone (${zonen[0].art})`);
    if (karte.hoehen !== undefined) pruefeRuheplatz(karte, 'Loch', lx, ly, fehler);
  }

  // Abschläge
  if (karte.abschlaege.length < 2) fehler.push('Weniger als zwei Abschlaege');
  for (let i = 0; i < karte.abschlaege.length; i += 1) {
    const [ax, ay] = karte.abschlaege[i];
    if (!imFeld(karte, ax, ay)) {
      fehler.push(`Abschlag ${i} liegt ausserhalb des Feldes`);
      continue;
    }
    const abstand = abstandZuWaenden(karte, ax, ay);
    if (abstand < ABSCHLAG_WANDABSTAND) {
      fehler.push(`Abschlag ${i} liegt zu nah an einer Wand (${abstand.toFixed(2)} E, noetig ${ABSCHLAG_WANDABSTAND})`);
    }
    const zonen = zonenAmPunkt(karte, ax, ay);
    if (zonen.length > 0) fehler.push(`Abschlag ${i} liegt in einer Zone (${zonen[0].art})`);
    if (karte.hoehen !== undefined) pruefeRuheplatz(karte, `Abschlag ${i}`, ax, ay, fehler);
    for (let j = i + 1; j < karte.abschlaege.length; j += 1) {
      const [bx, by] = karte.abschlaege[j];
      const d = Math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay));
      if (d < ABSCHLAG_ABSTAND) {
        fehler.push(`Abschlaege ${i} und ${j} liegen ${d.toFixed(2)} E auseinander (noetig ${ABSCHLAG_ABSTAND})`);
      }
    }
  }

  // Erreichbarkeit. Erst, wenn die Geometrie stimmt — sonst meldet die
  // Wegsuche Folgefehler und verdeckt die Ursache.
  if (fehler.length === 0) {
    const feld = wegfeld(karte);
    if (feld.lochZelle < 0 || feld.entfernung[feld.lochZelle] !== 0) {
      fehler.push('Loch liegt auf keinem befahrbaren Feld');
    } else {
      for (let i = 0; i < karte.abschlaege.length; i += 1) {
        const [ax, ay] = karte.abschlaege[i];
        if (!erreichbarVon(karte, ax, ay)) {
          fehler.push(`Vom Abschlag ${i} ist das Loch nicht erreichbar`);
        }
      }
      // Golf neu: Eine Kiste muss man vom Abschlag aus erreichen UND von ihr
      // aus das Loch — auf einem Podest ohne Rampe läge sie nur zur Zierde.
      // Von JEDEM Abschlag, wie beim Loch: Bis zum 29.11.2026 zählte nur der
      // erste, und wer auf einem anderen Sitz startete, kam unter Umständen
      // nie an die Kiste (Codex-Review). Ein Befund je Kiste — der erste
      // Abschlag, von dem es nicht geht; für Abschlag 0 im alten Wortlaut.
      const kisten = karte.kisten ?? [];
      for (let i = 0; i < kisten.length; i += 1) {
        const [kx, ky] = kisten[i];
        let ohne = -1;
        for (let j = 0; j < karte.abschlaege.length && ohne < 0; j += 1) {
          if (!erreichbarZwischen(karte, karte.abschlaege[j][0], karte.abschlaege[j][1], kx, ky)) ohne = j;
        }
        if (ohne === 0) fehler.push(`Kiste ${i} ist vom Abschlag aus nicht erreichbar`);
        else if (ohne > 0) fehler.push(`Kiste ${i} ist vom Abschlag ${ohne} aus nicht erreichbar`);
        else if (!erreichbarVon(karte, kx, ky)) fehler.push(`Von Kiste ${i} ist das Loch nicht erreichbar`);
      }
      // Golf neu: keine Grube. Von jeder Stelle, an die ein Ball von einem
      // Abschlag aus rollen oder fallen kann, geht es zum Loch — eine Senke
      // ohne Rampe hinaus sehen die Fragen oben nicht (`grubenVon`). Nur,
      // wenn sie nichts gefunden haben: Eine Kiste in der Grube meldet die
      // Grube schon, ein zweiter Befund wäre derselbe Fehler noch einmal.
      if (fehler.length === 0 && hatHoehe(karte)) {
        for (let i = 0; i < karte.abschlaege.length; i += 1) {
          const funde = grubenVon(karte, karte.abschlaege[i][0], karte.abschlaege[i][1]);
          if (funde.length === 0) continue;
          const orte = funde.slice(0, 3).map(([x, y]) => `(${x}, ${y})`).join(', ');
          fehler.push(`Vom Abschlag ${i} aus erreichbare Grube ohne Weg zum Loch: ${funde.length} Stellen, z. B. ${orte}`);
          break;
        }
      }
    }
  }

  return fehler;
}

/** Prüft eine ganze Sammlung und liefert nur die Karten mit Befund. */
export function pruefeKarten(karten: readonly Karte[]): { id: string; fehler: string[] }[] {
  const liste: { id: string; fehler: string[] }[] = [];
  for (const karte of karten) {
    const fehler = pruefeKarte(karte, karten);
    if (fehler.length > 0) liste.push({ id: karte.id, fehler });
  }
  return liste;
}

/* --------------------------------------------------------------------------
 * Probesimulation
 * ----------------------------------------------------------------------- */

/**
 * Lässt einen einzelnen Bot die Bahn spielen.
 *
 * Ein Sitz, keine Gegner, keine Netzereignisse — nur der Kern. Das Saatkorn
 * ist fest, damit die Prüfung bei jedem Lauf dieselbe Antwort gibt; eine
 * Prüfung, die manchmal grün und manchmal rot ist, prüft nichts.
 *
 * `mod` setzt einen Fun-Modifikator fest auf das Loch (seit dem 22.09.2026,
 * `golf-botprobe.ts --modifikator`) — so misst man, wie der Bot mit genau
 * diesem spielt, statt mit dem, den die Saat gerade zieht.
 */
export function botLoestKarte(
  karte: Karte,
  stufe: Botstufe = 'genie',
  saat = 0x9017f,
  mod: Lochmodifikatoren = OHNE_MODIFIKATOR,
): { geloest: boolean; schlaege: number; takte: number } {
  const z: Partiezustand = neuePartie({
    saat,
    sitze: 1,
    botSitze: [0],
    loecher: 1,
    botStufe: stufe,
    karten: [karte],
  });
  starteLoch(z, 0, 0, [karte]);
  z.aktuell.mod = mod;
  const leer: never[] = [];
  // In der Zeitlupe ist das Zeitlimit doppelt so lang, der Deckel also auch.
  const deckel = PROBE_TAKTE * physikwerte(mod, karte).zeitlimit;
  while (z.takt < deckel && z.aktuell.endeTakt === -1) {
    schritt(z, leer, [karte]);
  }
  const ball = z.baelle[0];
  return { geloest: ball.eingelocht, schlaege: ball.schlaege, takte: z.takt };
}

/**
 * Prüft eine Karte vollständig: Geometrie plus Probelauf.
 *
 * Getrennt von `pruefeKarte`, weil der Probelauf je Karte einige Millisekunden
 * kostet — wer nur die Geometrie wissen will, soll nicht dafür zahlen.
 */
export function pruefeKarteMitBot(karte: Karte, alleKarten?: readonly Karte[]): string[] {
  const fehler = pruefeKarte(karte, alleKarten);
  if (fehler.length > 0) return fehler;
  const probe = botLoestKarte(karte, 'genie');
  if (!probe.geloest) {
    fehler.push(`Bot (genie) locht nicht ein (${probe.schlaege} Schlaege, ${probe.takte} Takte)`);
  } else if (probe.schlaege > karte.schlagLimit) {
    fehler.push(`Bot (genie) braucht ${probe.schlaege} Schlaege, erlaubt sind ${karte.schlagLimit}`);
  }
  return fehler;
}
