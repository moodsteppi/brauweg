/**
 * Eine neue Welt anlegen und die Handgriffe, die mehrere Regelteile brauchen. Was hier steht, soll kein
 * Regelteil noch einmal selbst schreiben.
 */
import { HAUS, beruehrt, umfeldFuer, zimmerMitte, type Hindernis } from './haus.js';
import type { Kontext, Mensch, MenschId, Moebel, MoebelArt, Punkt, Sitz, Tag, Viertel, Welt, Zimmer } from './typen.js';
import { EINRICHTUNG, HERZEN, LIEFERUNG, MENSCH, MOEBEL, STARTPLAETZE, ALIEN, ZEITEN } from './werte.js';

export function neueWelt(sitze: readonly Sitz[]): Welt {
  const mitte = zimmerMitte(1);
  const welt: Welt = {
    takt: 0,
    zeit: 0,
    uhr: { phase: 'tag', tag: 1, seit: 0, dauer: ZEITEN.tag, frisch: false },
    zimmer: 1,
    menschen: [],
    moebel: [],
    naechsteId: 1,
    alien: {
      sitz: sitze.find((s) => s.rolle === 'alien')!.nr,
      hand: { x: mitte.x, y: 5, z: 8 }, handZiel: { x: mitte.x, y: 5, z: 8 }, greift: false, haelt: null,
      blick: { ...mitte }, blickZiel: { ...mitte }, scharfRadius: ALIEN.scharfTag, drehung: 0,
      schlaeft: false, wachBis: 0,
      waende: { vorn: 0, links: 0, rechts: 0 },
      regal: { offen: false, wegBis: 0, auswahl: [] },
      pruefungenHeute: 0, prueft: null, gehobenHeute: [], gekippt: false, kippt: null, neigung: 0,
      becher: null, stimmung: 'ruhig',
    },
    wuensche: { angebot: [], stimmen: {}, gewaehlt: [], erfuellt: [] },
    wege: {
      turm: { stufen: [], ort: null, wand: 'rechts', seil: false, fertig: false },
      tunnel: [],
      paket: { kiste: null, insasse: null, abholungUm: 0, geschuettelt: false },
    },
    laerm: { geraeusche: [], pegel: 0 },
    herzen: HERZEN.start,
    ergebnis: null,
  };
  for (const s of sitze) {
    if (s.mensch === null) continue;
    const platz = STARTPLAETZE[s.mensch];
    welt.menschen.push({
      id: s.mensch, sitz: s.nr, ort: 'haus', x: platz.x, y: 0, z: platz.z, winkel: 0, tempo: 0,
      zustand: 'steht', zustandBis: 0, haelt: false, zieht: null, traegt: null, versteckIn: null, verdeckt: false,
      material: [], kraftBis: 0, zeichen: null, zappeln: 0,
    });
  }
  for (const e of EINRICHTUNG) stelleMoebel(welt, e.art, e.x, e.z, { viertel: e.viertel });
  return welt;
}

/** Stellt ein Möbel auf den Boden und gibt ihm eine Nummer. Ob dort Platz ist, prüft der Aufrufer. */
export function stelleMoebel(
  welt: Welt, art: MoebelArt, x: number, z: number, rest: { viertel?: Viertel; geschenktAm?: Tag } = {},
): Moebel {
  const moebel: Moebel = {
    id: welt.naechsteId++, art, x, y: 0, z, viertel: rest.viertel ?? 0, zustand: 'normal',
    gezogenVon: [], getragenVon: null, inDerHand: false, auf: null, verdecktVon: null,
    material: [...MOEBEL[art].material], an: false, geschenktAm: rest.geschenktAm ?? null,
  };
  welt.moebel.push(moebel);
  return moebel;
}

/** Nimmt ein Möbel aus der Welt und löst alles, was noch darauf zeigt. */
export function entferneMoebel(welt: Welt, id: number): void {
  welt.moebel = welt.moebel.filter((m) => m.id !== id);
  for (const m of welt.moebel) {
    if (m.auf === id) m.auf = null;
    if (m.verdecktVon === id) m.verdecktVon = null;
  }
  for (const f of welt.menschen) {
    if (f.zieht === id) f.zieht = null;
    if (f.traegt === id) f.traegt = null;
    if (f.versteckIn === id) f.versteckIn = null;
  }
}

export const moebelVon = (welt: Welt, id: number | null): Moebel | undefined =>
  id === null ? undefined : welt.moebel.find((m) => m.id === id);
export const menschVon = (welt: Welt, id: MenschId): Mensch | undefined => welt.menschen.find((f) => f.id === id);
export const menschAnSitz = (welt: Welt, sitz: number): Mensch | undefined => welt.menschen.find((f) => f.sitz === sitz);

/** Alles fallen lassen: vor jedem Ortswechsel und wenn das Alien zugreift. */
export function loslassen(welt: Welt, f: Mensch): void {
  for (const m of welt.moebel) {
    m.gezogenVon = m.gezogenVon.filter((id) => id !== f.id);
    if (m.zustand === 'gezogen' && m.gezogenVon.length === 0) m.zustand = 'normal';
    if (m.getragenVon === f.id) { m.getragenVon = null; m.x = f.x; m.y = 0; m.z = f.z; }
  }
  f.zieht = null;
  f.traegt = null;
  f.haelt = false;
}

/** Was man von einer aufrechten Gestalt wissen muss, um zu fragen, ob sie zu sehen ist. `moebel`: Sie ist aus Pappe. */
export type Gestalt = Punkt & { y: number; ort: Mensch['ort']; winkel: number; moebel?: number };

/**
 * Die Pappfiguren, die im offenen Haus stehen, als Gestalten. Für das Alien sind das Menschen: Alles, was es erfährt oder
 * greifen kann, behandelt sie wie einen. Getragen oder in seiner Hand ist sie wieder ein Möbel, da sieht man die Pappe.
 */
export const stehendePappe = (welt: Welt): (Gestalt & { moebel: number })[] => welt.moebel
  .filter((m) => m.art === 'pappfigur' && m.getragenVon === null && !m.inDerHand && m.x <= welt.zimmer * HAUS.zimmerBreite)
  .map((m) => {
    const w = (m.viertel * Math.PI) / 2;
    // In dieselbe Spanne gelegt wie der Winkel eines Menschen: 270 Grad gäbe es bei dem nicht.
    return { ort: 'haus', x: m.x, y: m.y, z: m.z, winkel: Math.atan2(Math.sin(w), Math.cos(w)), moebel: m.id };
  });

/**
 * Nächster freier Punkt um den gewünschten herum, erst in wachsenden Ringen gesucht, dann im Raster über alles. Der Wunsch
 * selbst kommt nur dann besetzt zurück, wenn nirgends mehr Platz ist.
 */
export function freierPlatz(welt: Welt, ort: 'haus' | 'tisch', wunsch: Punkt): Punkt {
  const { grenzen: g, hindernisse } = umfeldFuer(ort, welt.zimmer, welt.moebel);
  const r = MENSCH.radius;
  const frei = (x: number, z: number): boolean => x >= g.x0 + r && x <= g.x1 - r && z >= g.z0 + r && z <= g.z1 - r
    && !hindernisse.some((k: Hindernis) => beruehrt(x, z, r, k));
  if (frei(wunsch.x, wunsch.z)) return { ...wunsch };
  for (let ring = 0.25; ring <= 6; ring += 0.25) {
    for (let i = 0; i < 16; i++) {
      const w = (i / 16) * Math.PI * 2;
      const x = wunsch.x + Math.sin(w) * ring, z = wunsch.z + Math.cos(w) * ring;
      if (frei(x, z)) return { x, z };
    }
  }
  let bester = { ...wunsch }, weite = Infinity;
  for (let x = g.x0 + r; x <= g.x1 - r; x += LIEFERUNG.raster) for (let z = g.z0 + r; z <= g.z1 - r; z += LIEFERUNG.raster) {
    const d = Math.hypot(x - wunsch.x, z - wunsch.z);
    if (d < weite && frei(x, z)) { bester = { x, z }; weite = d; }
  }
  return bester;
}

function versetzen(welt: Welt, f: Mensch, ort: 'haus' | 'tisch', wunsch: Punkt): void {
  loslassen(welt, f);
  f.versteckIn = null;
  f.verdeckt = false;
  f.zappeln = 0;
  f.zustand = 'steht';
  f.zustandBis = 0;
  f.ort = ort;
  f.y = 0;
  Object.assign(f, freierPlatz(welt, ort, wunsch));
}

/** Die Figur steht nun auf dem Schreibtisch. Das Ereignis `draussen` meldet der Weg, der sie herausbrachte. */
export const aufDenTisch = (welt: Welt, f: Mensch, wunsch: Punkt = { x: (welt.zimmer * HAUS.zimmerBreite) / 2, z: -1 }): void =>
  versetzen(welt, f, 'tisch', wunsch);
/** Zurück ins Haus, zum Beispiel nach dem Becher. */
export const insHaus = (welt: Welt, f: Mensch, zimmer: Zimmer = 1): void => versetzen(welt, f, 'haus', zimmerMitte(zimmer));

/** Über die Tischkante. Zählt ab jetzt für den Sieg; wertung.ts zieht den Schluss daraus. */
export function entkommen(k: Kontext, f: Mensch): void {
  loslassen(k.welt, f);
  f.ort = 'frei';
  f.zustand = 'jubelt';
  f.zustandBis = 0;
  k.melde({ art: 'entkommen', mensch: f.id });
}

/** Einziger Weg, die Herzen zu ändern. Unter null geht es nicht. */
export function herzAendern(k: Kontext, aenderung: 1 | -1): void {
  const neu = Math.max(0, k.welt.herzen + aenderung);
  if (neu === k.welt.herzen) return;
  k.welt.herzen = neu;
  k.melde({ art: 'herz', aenderung, herzen: neu });
}

export const zahlEntkommen = (welt: Welt): number => welt.menschen.filter((f) => f.ort === 'frei').length;
