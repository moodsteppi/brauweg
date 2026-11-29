/**
 * Brosiedler-Kern: abgeleitete Größen und kleine Hilfen.
 *
 * Einfluss, Straßenanschluss, Dienst-Abdeckung und Lagerplatz hängen nur an
 * Gebäuden und Straßen. Sie werden nie gespeichert, sondern nachgeführt:
 *
 * - Einfluss als Zähler je Feld und Spieler. Ein neues Kontor zählt seinen
 *   Kreis hoch, ein abgerissenes wieder herunter. Ein Neuaufbau der ganzen
 *   256er-Karte bei jedem Bau wäre bei vielen Bots spürbar.
 * - Straßennetz, Dienste und Lagerplatz Insel für Insel: Ein Befehl markiert
 *   seine Insel als „schmutzig“, gerechnet wird beim nächsten Lesen.
 */

import type { Ware } from './katalog';
import { BOEDEN, DIENSTBIT, GEBAEUDE, STUFEN, istLager } from './katalog';
import type { Abgeleitet, Ereignis, Ereignisart, Gebaeude, Spielstand } from './typen';
import { rand } from './raster';

const KARTENLOG_MAX = 50000;
/** Zählt die Aufbauten in dieser Sitzung (siehe `Abgeleitet.kennung`). Kein Zufall, keine Uhr. */
let naechsteKennung = 1;

export function leeresAbgeleitet(stand: Spielstand): Abgeleitet {
  const n = stand.karte.breite * stand.karte.hoehe;
  const a: Abgeleitet = {
    einfluss: stand.spieler.map(() => new Uint16Array(n)),
    schmutzig: new Set(stand.inseln.map((i) => i.id)),
    anschluss: new Map(),
    dienste: new Map(),
    nachId: new Map(),
    lagerMax: stand.inseln.map(() => 0),
    haeuser: stand.inseln.map(() => []),
    wege: new Map(),
    kartenLog: [],
    kartenLogAb: stand.kartenVersion,
    kennung: naechsteKennung++,
  };
  return a;
}

/** Baut alles Abgeleitete aus dem Stand neu auf (nach dem Laden, beim Spielstart). */
export function neuAbleiten(stand: Spielstand): void {
  stand.abgeleitet = leeresAbgeleitet(stand);
  const k = stand.karte;
  k.belegt.fill(0);
  for (const g of stand.gebaeude) {
    stand.abgeleitet.nachId.set(g.id, g);
    belege(stand, g, g.id);
    einflussAendern(stand, g, 1);
  }
}

export function gebaeudeMit(stand: Spielstand, id: number): Gebaeude | undefined {
  return stand.abgeleitet.nachId.get(id);
}

export function groesseVon(g: Gebaeude): number {
  return GEBAEUDE[g.art].groesse;
}

export function belege(stand: Spielstand, g: Gebaeude, wert: number): void {
  const k = stand.karte;
  const n = groesseVon(g);
  for (let dy = 0; dy < n; dy++) for (let dx = 0; dx < n; dx++) k.belegt[(g.y + dy) * k.breite + g.x + dx] = wert;
}

export function mitte(g: Gebaeude): [number, number] {
  const n = groesseVon(g);
  return [g.x + n / 2, g.y + n / 2];
}

/** Zählt den Einflusskreis eines Gebäudes hoch (+1) oder herunter (-1). Nur Felder derselben Insel. */
export function einflussAendern(stand: Spielstand, g: Gebaeude, delta: 1 | -1): void {
  const r = GEBAEUDE[g.art].einfluss;
  if (!r || g.besitzer < 0) return;
  const feld = stand.abgeleitet.einfluss[g.besitzer];
  if (!feld) return;
  const k = stand.karte;
  const [cx, cy] = mitte(g);
  const xa = Math.max(0, Math.floor(cx - r));
  const xb = Math.min(k.breite - 1, Math.ceil(cx + r));
  const ya = Math.max(0, Math.floor(cy - r));
  const yb = Math.min(k.hoehe - 1, Math.ceil(cy + r));
  const r2 = r * r;
  for (let y = ya; y <= yb; y++) {
    for (let x = xa; x <= xb; x++) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      if (dx * dx + dy * dy > r2) continue;
      const i = y * k.breite + x;
      if (k.insel[i] !== g.insel) continue;
      feld[i] = delta > 0 ? feld[i] + 1 : Math.max(0, feld[i] - 1);
    }
  }
}

export function imEinfluss(stand: Spielstand, spieler: number, i: number): boolean {
  const feld = stand.abgeleitet.einfluss[spieler];
  return !!feld && feld[i] > 0;
}

export function markiere(stand: Spielstand, insel: number): void {
  if (insel >= 0) stand.abgeleitet.schmutzig.add(insel);
}

/** Ein Feld hat Straße oder Baum geändert: Version hoch und ins Log, damit die Bühne nur dieses Feld nachzieht. */
export function feldGeaendert(stand: Spielstand, i: number): void {
  stand.kartenVersion += 1;
  const a = stand.abgeleitet;
  a.kartenLog.push({ version: stand.kartenVersion, feld: i });
  if (a.kartenLog.length > KARTENLOG_MAX) {
    const weg = a.kartenLog.splice(0, a.kartenLog.length - KARTENLOG_MAX / 2);
    a.kartenLogAb = weg[weg.length - 1].version;
  }
}

/** Rechnet die schmutzigen Inseln neu. Wird vor jedem Lesen der Netz-Größen aufgerufen. */
export function sicher(stand: Spielstand): void {
  const a = stand.abgeleitet;
  if (a.schmutzig.size === 0) return;
  const inseln = [...a.schmutzig].sort((x, y) => x - y);
  a.schmutzig.clear();
  const jeInsel = new Map<number, Gebaeude[]>();
  for (const id of inseln) jeInsel.set(id, []);
  for (const g of stand.gebaeude) jeInsel.get(g.insel)?.push(g);
  for (const id of inseln) rechneInsel(stand, id, jeInsel.get(id)!);
}

let abstandPuffer: Int32Array | null = null;

function rechneInsel(stand: Spielstand, inselId: number, liste: Gebaeude[]): void {
  const a = stand.abgeleitet;
  const k = stand.karte;
  const insel = stand.inseln[inselId];
  const besitzer = insel.besitzer;
  for (const g of liste) {
    a.anschluss.delete(g.id);
    a.dienste.delete(g.id);
  }

  // Lagerplatz: die Summe der Lager-Gebäude des Besitzers.
  let platz = 0;
  for (const g of liste) if (g.besitzer === besitzer && istLager(g.art)) platz += GEBAEUDE[g.art].lager ?? 0;
  a.lagerMax[inselId] = platz;

  // Straßennetz: Breitensuche von den Straßen, die an ein Lager grenzen.
  const n = k.breite * k.hoehe;
  if (!abstandPuffer || abstandPuffer.length !== n) abstandPuffer = new Int32Array(n);
  const abstand = abstandPuffer;
  for (let y = insel.y0 - 1; y <= insel.y1 + 1; y++) {
    if (y < 0 || y >= k.hoehe) continue;
    abstand.fill(-1, y * k.breite + Math.max(0, insel.x0 - 1), y * k.breite + Math.min(k.breite, insel.x1 + 2));
  }
  const schlange: number[] = [];
  for (const g of liste) {
    if (g.besitzer !== besitzer || !istLager(g.art)) continue;
    for (const r of rand(k, g.x, g.y, groesseVon(g))) {
      if (k.strasse[r] && k.insel[r] === inselId && abstand[r] < 0) {
        abstand[r] = 0;
        schlange.push(r);
      }
    }
  }
  for (let kopf = 0; kopf < schlange.length; kopf++) {
    const i = schlange[kopf];
    const x = i % k.breite;
    const nb = [x > 0 ? i - 1 : -1, x < k.breite - 1 ? i + 1 : -1, i - k.breite, i + k.breite];
    for (const j of nb) {
      if (j < 0 || j >= n || !k.strasse[j] || abstand[j] >= 0 || k.insel[j] !== inselId) continue;
      abstand[j] = abstand[i] + 1;
      schlange.push(j);
    }
  }
  for (const g of liste) {
    if (g.besitzer !== besitzer) {
      a.anschluss.set(g.id, -1);
      continue;
    }
    if (istLager(g.art)) {
      a.anschluss.set(g.id, 0);
      continue;
    }
    let best = -1;
    for (const r of rand(k, g.x, g.y, groesseVon(g))) {
      const nachbar = k.belegt[r];
      if (nachbar) {
        const ng = a.nachId.get(nachbar);
        if (ng && ng.besitzer === besitzer && istLager(ng.art)) {
          best = 0;
          break;
        }
      }
      if (k.strasse[r] && abstand[r] >= 0 && (best < 0 || abstand[r] < best)) best = abstand[r];
    }
    a.anschluss.set(g.id, best);
  }

  // Dienste: Jedes Haus merkt sich, welche Dienste es erreichen.
  const haeuser = liste.filter((g) => g.haus !== null && g.besitzer === besitzer);
  for (const h of haeuser) a.dienste.set(h.id, 0);
  for (const d of liste) {
    const def = GEBAEUDE[d.art].dienst;
    if (!def || d.besitzer !== besitzer || d.stillgelegt || (a.anschluss.get(d.id) ?? -1) < 0) continue;
    const [dx, dy] = mitte(d);
    const r2 = def.reichweite * def.reichweite;
    const bit = DIENSTBIT[def.dienst];
    for (const h of haeuser) {
      const [hx, hy] = mitte(h);
      if ((hx - dx) * (hx - dx) + (hy - dy) * (hy - dy) <= r2) a.dienste.set(h.id, a.dienste.get(h.id)! | bit);
    }
  }
  haeuser.sort((x, y) => STUFEN.indexOf(y.haus!.stufe) - STUFEN.indexOf(x.haus!.stufe) || x.id - y.id);
  a.haeuser[inselId] = haeuser;
}

export function anschlussVon(stand: Spielstand, g: Gebaeude): number {
  sicher(stand);
  return stand.abgeleitet.anschluss.get(g.id) ?? -1;
}

export function lagerMaxVon(stand: Spielstand, insel: number): number {
  sicher(stand);
  return stand.abgeleitet.lagerMax[insel] ?? 0;
}

/** Freier Platz für eine Ware im Lager einer Insel. */
export function freiImLager(stand: Spielstand, insel: number, ware: Ware): number {
  return Math.max(0, lagerMaxVon(stand, insel) - stand.inseln[insel].lager[ware]);
}

export function melde(stand: Spielstand, spieler: number, art: Ereignisart, daten: Ereignis['daten'] = {}): void {
  stand.ereignisse.push({ nr: stand.naechsteEreignisNr++, takt: stand.takt, spieler, art, daten });
  // Nur die jüngsten behalten: Die Oberfläche zeigt Meldungen, kein Archiv.
  if (stand.ereignisse.length > 200) stand.ereignisse.splice(0, stand.ereignisse.length - 200);
}

export function bodenName(code: number): string {
  return BOEDEN[code] ?? 'wasser';
}
