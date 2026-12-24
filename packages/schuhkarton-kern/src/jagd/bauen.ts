/**
 * Baustellen: einen Platz finden, setzen, Teile einlegen, zusammen fertig bauen, abbrechen.
 *
 * 1. sucheBauplatz() und pruefeBauplatz(): reine Funktionen über Welt ODER Sicht. Das Gerät sucht damit in jedem Bild sein
 *   Geistbild, der Server prüft den geschickten Ort mit derselben Prüfung. Er sucht nicht selbst noch einmal: Seine Figur steht
 *   wegen der Laufzeit einen Schritt weiter hinten und fände einen anderen Platz als den, den der Spieler gesehen hat.
 *
 * 2. Der Regelteil. Aktionen:
 *   { art: 'bauen', bauwerk, ort } setzt eine Baustelle. Nennt sie genau eine vorhandene Baustelle, wird die abgebrochen; eine
 *     eigene Aktion dafür kennt das Protokoll nicht.
 *   { art: 'tun', an: true } legt alles ein, was die Baustelle davon braucht. Sind alle Teile da, baut es, solange der Knopf
 *     gehalten wird: tutAn = { art: 'baustelle', id }, zustand 'baut'. Hat beides keine Wirkung, geht der Druck an den nächsten.
 *
 * Schreibt: baustellen, bauwerke (nur anlegen), Mensch.tasche/haende/tutAn/zustand; den Ort nur, wenn sonst jemand im gerade
 *   fertigen Bauwerk steckte. Meldet: baustelle, teilEingelegt, bauwerkFertig, teilAbgelegt. Zahlen: BAUEN, BAUWERK, BAUMASS.
 */
import {
  BAUMASS, FEST, INNEN, KLETTERSTELLEN, PLATTFORMEN, RAND, SIMS, flaecheUnter, grundriss, hoeheAuf, klemme, kreisGegen, passt, richtungVon, stehtImWeg, unterkante,
} from './arena.js';
import { beitragVon, teilliste, wirfHin } from './bauwerke.js';
import { wirdGefuehrt } from './bewegung.js';
import type {
  Aktion, Baustelle, BauOrt, Bauwerk, BauwerkArt, BauwerkLage, Flaeche, Kontext, Mensch, Punkt, Punkt3, Rechteck, RegelteilFabrik, TeilArt, Teilsicht, Viertel,
} from './typen.js';
import { menschAnSitz, versetze } from './welt.js';
import { BAUEN, BAUWERK, KLETTERN, MENSCH, TEIL } from './werte.js';

/** So weit vor der Figur rastet das Geistbild ein. Gehört nach werte.ts, sobald dort jemand BAUEN anfasst. */
const SUCHWEITE = 2.5;
/** Abstand der Plätze, die entlang einer Kante versucht werden. Feiner als die Lücken der Arena: Die engste lässt nur einen Platz. */
const RASTER = 0.05;
/** So lange nach dem Setzen bricht dieselbe Aktion nichts ab, sonst risse ein doppelter Druck die Baustelle gleich wieder weg. */
const DOPPELDRUCK = 1;

const ALLE_VIERTEL: readonly Viertel[] = [0, 1, 2, 3];
const EBENEN = [...PLATTFORMEN, ...SIMS];
/** Auf Millimeter wie leseOrt() im Protokoll, sonst prüfte der Server einen anderen Ort als das Gerät. `|| 0` gegen -0. */
const mm = (v: number): number => Math.round(v * 1000) / 1000 || 0;

// ---------------------------------------------------------------- Passt es hier?

/** Welt und Sicht passen beide darauf. */
export interface Baulage {
  zeit: number;
  bauwerke: readonly BauwerkLage[];
  baustellen: readonly Pick<Baustelle, 'id' | 'art' | 'ort'>[];
}
/**
 * Warum hier nichts gebaut werden kann. zuNah: Ein anderes Bauwerk oder eine Baustelle ist im Weg. keineKante: In Reichweite
 * liegt keine Kante, zu der es hinaufreicht. versperrt: Wand, Gleis, Glas, Möbel, Leiter oder zu wenig Boden. zuViele: Höchstzahl.
 */
export type Bauhindernis = 'zuNah' | 'keineKante' | 'versperrt' | 'zuViele';
/** Bei einem Hindernis ist `ort` der Platz, der es fast geworden wäre, für ein rotes Geistbild. */
export type Geistbild = { ort: BauOrt; grund: null } | { ort: BauOrt | null; grund: Bauhindernis };
export type Bauender = Punkt3 & { winkel: number };

const LEER = { belegt: [], flaechen: [], stellen: [] } as const;
const umgebungVon = (lage: Baulage) => {
  const beitraege = lage.bauwerke.map((b) => beitragVon(b, lage.zeit));
  return { belegt: [...lage.bauwerke, ...lage.baustellen], flaechen: beitraege.flatMap((b) => b.flaechen), stellen: beitraege.flatMap((b) => b.kletterstellen) };
};
type Umgebung = ReturnType<typeof umgebungVon> | typeof LEER;

/** Abstand zweier Rechtecke; 0 oder weniger heißt, sie berühren oder überlappen sich. */
const abstand = (a: Rechteck, b: Rechteck): number => {
  const dx = Math.abs(a.x - b.x) - (a.b + b.b) / 2, dz = Math.abs(a.z - b.z) - (a.t + b.t) / 2;
  return dx > 0 && dz > 0 ? Math.hypot(dx, dz) : Math.max(dx, dz);
};
const MM = 1e-3;
const KOERPER = 2 * MENSCH.radius;

/** Bleibt an jeder Leiter der Platz davor frei und oben der, auf den man aussteigt? */
const leiternFrei = (art: BauwerkArt, ort: BauOrt, { stellen }: Umgebung): boolean => {
  const r = grundriss(art, ort), oben = ort.y + ort.hoehe + BAUMASS[art].h;
  return ![...KLETTERSTELLEN, ...stellen].some((s) => {
    const zu = richtungVon(s.viertel), tief = BAUMASS.leiter.laengs;
    const davor = { x: s.x - (zu.x * tief) / 2, z: s.z - (zu.z * tief) / 2, b: zu.x ? tief : s.breite, t: zu.x ? s.breite : tief };
    const ausstieg = { x: s.x + zu.x * KLETTERN.dahinter, z: s.z + zu.z * KLETTERN.dahinter, b: KOERPER, t: KOERPER };
    return (ort.y < s.y1 - MM && oben > s.y0 - MM && abstand(r, davor) < -MM) || (Math.abs(ort.y - s.y1) < MENSCH.stufe && abstand(r, ausstieg) < -MM);
  });
};

/** Der Teil der Rampe, der zu hoch zum Hinauftreten ist; am flachen Ende hält sie niemanden fest. */
const hoherTeil = (ort: BauOrt): Rechteck => {
  const r = grundriss('rampe', ort), vor = richtungVon(ort.viertel), flach = (BAUMASS.rampe.laengs * MENSCH.stufe) / ort.hoehe;
  return { x: r.x + (vor.x * flach) / 2, z: r.z + (vor.z * flach) / 2, b: r.b - Math.abs(vor.x) * flach, t: r.t - Math.abs(vor.z) * flach };
};
const abstandZu = (r: Rechteck, f: Flaeche): number =>
  (f.rund ? Math.hypot(Math.max(0, Math.abs(f.x - r.x) - r.b / 2), Math.max(0, Math.abs(f.z - r.z) - r.t / 2)) - f.b / 2 : abstand(r, f));

/**
 * Die Rampe ist der einzige hohe Körper unter den Bauwerken. Bliebe neben ihr ein Spalt, schmaler als eine Figur, dann käme,
 * wer von ihr hineinfällt, nie wieder heraus. An der Wand ist auch ein sehr schmaler recht: Dort passt die Mitte nicht hinein.
 */
const ohneSpalt = (art: BauwerkArt, ort: BauOrt, { belegt }: Umgebung): boolean => {
  if (art !== 'rampe') return true;
  const r = hoherTeil(ort), eng = (weit: number, ab: number): boolean => weit > ab + MM && weit < KOERPER - MM;
  const waende = [r.x - r.b / 2 - INNEN.x0, INNEN.x1 - r.x - r.b / 2, r.z - r.t / 2 - INNEN.z0, INNEN.z1 - r.z - r.t / 2];
  if (waende.some((weit) => eng(weit, MENSCH.radius))) return false;
  const imWeg = (unten: number, oben: number): boolean => unten < ort.y + MENSCH.hoehe && oben > ort.y + MENSCH.stufe;
  return !FEST.some((f) => imWeg(unterkante(f), f.y) && eng(abstandZu(r, f), 0))
    && !belegt.some((b) => b.art === 'rampe' && imWeg(b.ort.y, b.ort.y + b.ort.hoehe) && eng(abstand(r, hoherTeil(b.ort)), 0));
};

/** Nur auf Festem: Was auf einem Pappdach stünde, hinge in der Luft, sobald das Dach abgerissen ist. */
const stehtFest = (art: BauwerkArt, ort: BauOrt): boolean => {
  const r = grundriss(art, ort), f = flaecheUnter(r.x, r.z, ort.y + MM);
  return !!f && Math.abs(f.y - ort.y) <= MM;
};

const geht = (art: BauwerkArt, ort: BauOrt, u: Umgebung): boolean =>
  stehtFest(art, ort) && passt(art, ort, u.belegt, u.flaechen) && leiternFrei(art, ort, u) && ohneSpalt(art, ort, u);

/** Der Boden unter der Figur, auch im Sprung. */
const standVon = (f: Punkt3, u: Umgebung): number => {
  const boden = flaecheUnter(f.x, f.z, f.y + MENSCH.stufe, u.flaechen);
  return boden ? hoeheAuf(boden, f.x, f.z) : f.y;
};
const zuViele = (lage: Baulage): boolean => lage.bauwerke.length + lage.baustellen.length >= BAUEN.hoechstens;

/** null = hier darf diese Figur das bauen. 'zuWeit' nennt die Suche nie; es trifft nur, wer einen fremden Ort schickt. */
export function pruefeBauplatz(figur: Punkt3, art: BauwerkArt, ort: BauOrt, lage: Baulage): Bauhindernis | 'zuWeit' | null {
  if (zuViele(lage)) return 'zuViele';
  const u = umgebungVon(lage);
  // Das Zugeständnis an die Laufzeit: Die Figur läuft auf dem Gerät schon weiter vorn als hier.
  if (Math.hypot(ort.x - figur.x, ort.z - figur.z) > SUCHWEITE + TEIL.reichweiteTun || Math.abs(ort.y - standVon(figur, u)) > TEIL.reichweiteHoehe) return 'zuWeit';
  if (geht(art, ort, u)) return null;
  return geht(art, ort, LEER) ? 'zuNah' : 'versperrt';
}

// ---------------------------------------------------------------- Das Geistbild

/** Plätze an den Kanten der Ebenen darüber, die beste zuerst: nah und in der Mitte des Blicks. */
function plaetzeAnKanten(figur: Punkt3, blick: Punkt, art: BauwerkArt, stand: number): BauOrt[] {
  const mass = BAUMASS[art], gefunden: { ort: BauOrt; wert: number }[] = [];
  for (const ebene of EBENEN) for (const viertel of ALLE_VIERTEL) {
    const vor = richtungVon(viertel);
    if (vor.x * blick.x + vor.z * blick.z < 0.5) continue;
    if (art === 'ballonkorb' && ebene.y !== RAND.y) continue;
    const [tiefe, breite] = vor.x ? [ebene.b, ebene.t] : [ebene.t, ebene.b];
    // So weit vor der Kante steht der Fuß: Wer klettert, streift sie nicht, und auf dem schmalen Sims bleibt hinter ihm Platz.
    const davor = art === 'ballonkorb' ? mass.laengs / 2 : Math.max(art === 'rampe' ? 0 : MENSCH.radius - KLETTERN.abstand, KLETTERN.dahinter + MENSCH.radius - tiefe);
    const fuss = { x: ebene.x - vor.x * (tiefe / 2 + davor), z: ebene.z - vor.z * (tiefe / 2 + davor) };
    if (Math.abs((fuss.x - figur.x) * vor.x + (fuss.z - figur.z) * vor.z) > SUCHWEITE) continue;
    const mitte = vor.x ? ebene.z : ebene.x, hier = vor.x ? figur.z : figur.x, rand = (breite - mass.quer) / 2;
    const bis = Math.min(mitte + rand, hier + SUCHWEITE) + MM;
    for (let i = Math.ceil((Math.max(mitte - rand, hier - SUCHWEITE) - MM) / RASTER); i * RASTER <= bis; i++) {
      const x = mm(vor.x ? fuss.x : i * RASTER), z = mm(vor.x ? i * RASTER : fuss.z), dx = x - figur.x, dz = z - figur.z;
      const weit = Math.hypot(dx, dz), vorn = dx * blick.x + dz * blick.z, seitlich = Math.abs(dx * blick.z - dz * blick.x);
      if (weit > SUCHWEITE || seitlich > vorn + KOERPER) continue;
      const r = grundriss(art, { x, y: 0, z, viertel, hoehe: 0 }), boden = flaecheUnter(r.x, r.z, stand + TEIL.reichweiteHoehe);
      if (!boden || stand - boden.y > TEIL.reichweiteHoehe) continue;
      const hoehe = mm(ebene.y - boden.y);
      if (hoehe <= 0 || hoehe > mass.hoch) continue;
      gefunden.push({ ort: { x, y: mm(boden.y), z, viertel, hoehe }, wert: weit + seitlich });
    }
  }
  return gefunden.sort((a, b) => a.wert - b.wert).map((g) => g.ort);
}

/** Plätze auf dem Boden vor der Figur, von nah nach fern; erst wenn vorn nichts geht, auch näher heran bis unter sie selbst. */
function plaetzeAmBoden(figur: Punkt3, blick: Punkt, art: BauwerkArt, stand: number): BauOrt[] {
  const viertel = ALLE_VIERTEL.reduce((a, b) => {
    const wert = (v: Viertel): number => richtungVon(v).x * blick.x + richtungVon(v).z * blick.z;
    return wert(b) > wert(a) ? b : a;
  });
  const frei = BAUMASS[art].laengs / 2 + MENSCH.radius, weiten: number[] = [];
  for (let weit = frei; weit <= SUCHWEITE; weit += RASTER) weiten.push(weit);
  for (let weit = frei - RASTER; weit > 0; weit -= RASTER) weiten.push(weit);
  return weiten.flatMap((weit) => {
    const x = mm(figur.x + blick.x * weit), z = mm(figur.z + blick.z * weit), boden = flaecheUnter(x, z, stand + TEIL.reichweiteHoehe);
    return boden && stand - boden.y <= TEIL.reichweiteHoehe ? [{ x, y: mm(boden.y), z, viertel, hoehe: 0 }] : [];
  });
}

/** Wo dieses Bauwerk einrastet, wenn diese Figur es jetzt setzt, oder warum nirgends. Ohne Zustand, für jedes Bild neu. */
export function sucheBauplatz(figur: Bauender, art: BauwerkArt, lage: Baulage): Geistbild {
  const u = umgebungVon(lage), blick = { x: Math.sin(figur.winkel), z: Math.cos(figur.winkel) }, stand = standVon(figur, u);
  const plaetze = (BAUMASS[art].hoch > 0 ? plaetzeAnKanten : plaetzeAmBoden)(figur, blick, art, stand);
  const ort = plaetze.find((p) => geht(art, p, u));
  if (zuViele(lage)) return { ort: ort ?? null, grund: 'zuViele' };
  if (ort) return { ort, grund: null };
  const ohneAndere = u.belegt.length > 0 && plaetze.find((p) => geht(art, p, LEER));
  if (ohneAndere) return { ort: ohneAndere, grund: 'zuNah' };
  return { ort: plaetze[0] ?? null, grund: plaetze.length || BAUMASS[art].hoch === 0 ? 'versperrt' : 'keineKante' };
}

// ---------------------------------------------------------------- Teile

/** Was noch fehlt, einzeln aufgezählt. Auch für die Anzeige an der Baustelle. */
export function fehlendeTeile(b: Pick<Baustelle, 'art' | 'drin'>): TeilArt[] {
  const drin = teilliste(b.drin);
  return teilliste(BAUWERK[b.art].teile).filter((teil) => {
    const i = drin.indexOf(teil);
    if (i >= 0) drin.splice(i, 1);
    return i < 0;
  });
}

/** Legt alles Passende ein, die Tasche vor den Händen. Wie viele Teile es waren. */
function legeEin(k: Kontext, f: Mensch, b: Baustelle): number {
  let zahl = 0;
  for (const teil of fehlendeTeile(b)) {
    const i = (f.tasche as TeilArt[]).indexOf(teil);
    if (i >= 0) f.tasche.splice(i, 1);
    else if (f.haende === teil) f.haende = null;
    else continue;
    b.drin[teil] = (b.drin[teil] ?? 0) + 1;
    zahl++;
    k.melde({ art: 'teilEingelegt', id: b.id, mensch: f.id, teil, x: b.ort.x, y: b.ort.y, z: b.ort.z });
  }
  return zahl;
}

// ---------------------------------------------------------------- Der Regelteil

/** Abstand der Figur zum Grundriss; Infinity, wenn sie nicht herankommt. */
const weitVon = (f: Mensch, b: Baustelle): number => {
  if (!f.amBoden || f.ort !== 'arena' || Math.abs(f.y - b.ort.y) > TEIL.reichweiteHoehe) return Infinity;
  const weit = Math.max(0, abstand(grundriss(b.art, b.ort), { x: f.x, z: f.z, b: 0, t: 0 }));
  return weit <= BAUEN.reichweite ? weit : Infinity;
};
const hoertAuf = (f: Mensch): void => {
  if (f.tutAn?.art === 'baustelle') f.tutAn = null;
  if (f.zustand === 'baut') f.zustand = 'steht';
};

/** Nimmt eine Baustelle zurück; alle eingelegten Teile fallen an Ort und Stelle hin. false = gibt es nicht. */
export function abbrechen(k: Kontext, id: number): boolean {
  const b = k.welt.baustellen.find((s) => s.id === id);
  if (!b) return false;
  k.welt.baustellen = k.welt.baustellen.filter((s) => s !== b);
  for (const f of k.welt.menschen) if (f.tutAn?.art === 'baustelle' && f.tutAn.id === id) hoertAuf(f);
  wirfHin(k, teilliste(b.drin), b.art, b.ort);
  return true;
}

/** Wer beim Fertigwerden im Bauwerk stünde, kommt auf die Rampe oder unter das Dach; die Bewegung schöbe ihn sonst quer hinaus. */
function schaffePlatz(k: Kontext, b: Bauwerk): void {
  for (const f of k.welt.menschen) {
    if (f.ort !== 'arena' || wirdGefuehrt(f) || f.klettertAn !== null || f.hochzug) continue;
    for (const fl of beitragVon(b, k.welt.zeit).flaechen) {
      if (!stehtImWeg(fl, f.x, f.z, f.y, MENSCH.stufe) || !kreisGegen(f.x, f.z, MENSCH.radius, fl)) continue;
      if (b.art === 'pappdach') { f.y = Math.min(f.y, unterkante(fl) - MENSCH.hoehe); f.vy = Math.min(0, f.vy); continue; }
      const r = grundriss(b.art, b.ort), nach = (v: number, mitte: number, weite: number): number => klemme(v, mitte - weite / 2 + MENSCH.radius, mitte + weite / 2 - MENSCH.radius);
      const x = nach(f.x, r.x, r.b), z = nach(f.z, r.z, r.t);
      versetze(f, { x, y: hoeheAuf(fl, x, z), z });
      break;
    }
  }
}

export const bauen: RegelteilFabrik = () => {
  const setze = (k: Kontext, f: Mensch, art: BauwerkArt, ort: BauOrt): boolean => {
    const { welt } = k;
    const da = welt.baustellen.find((b) => b.art === art && b.ort.viertel === ort.viertel && Math.hypot(b.ort.x - ort.x, b.ort.y - ort.y, b.ort.z - ort.z) < MM);
    if (da) return welt.zeit - da.seit >= DOPPELDRUCK && weitVon(f, da) < Infinity && abbrechen(k, da.id);
    if (pruefeBauplatz(f, art, ort, welt) !== null) return false;
    const id = welt.naechsteId++;
    welt.baustellen.push({ id, art, ort: { ...ort }, von: f.id, drin: {}, baut: [], fortschritt: 0, seit: welt.zeit });
    k.melde({ art: 'baustelle', id, bauwerk: art, x: ort.x, y: ort.y, z: ort.z });
    return true;
  };

  const arbeite = (k: Kontext, f: Mensch): boolean => {
    const nahe = k.welt.baustellen.map((b) => ({ b, weit: weitVon(f, b) })).filter((n) => n.weit < Infinity).sort((a, b) => a.weit - b.weit);
    for (const { b } of nahe) {
      const eingelegt = legeEin(k, f, b) > 0;
      if (fehlendeTeile(b).length === 0) { f.tutAn = { art: 'baustelle', id: b.id }; f.zustand = 'baut'; return true; }
      if (eingelegt) return true;
    }
    return false;
  };

  const stelleFertig = (k: Kontext, b: Baustelle): void => {
    const { welt } = k, { id, art, ort } = b;
    welt.baustellen = welt.baustellen.filter((s) => s !== b);
    // Dieselbe Nummer: Für das Gerät wird aus der Baustelle das Bauwerk, statt dass eins verschwindet und eins erscheint.
    const fertig: Bauwerk = { id, art, ort, seit: welt.zeit, wackelt: 0, pauseBis: 0, hub: 0 };
    welt.bauwerke.push(fertig);
    k.melde({ art: 'bauwerkFertig', id, bauwerk: art, x: ort.x, y: ort.y, z: ort.z });
    schaffePlatz(k, fertig);
  };

  return {
    name: 'bauen',
    start(_k: Kontext): void {},
    schritt(k: Kontext, dt: number): void {
      const { welt } = k;
      for (const b of [...welt.baustellen]) {
        b.baut = welt.menschen.filter((f) => f.tutAn?.art === 'baustelle' && f.tutAn.id === b.id && f.zustand === 'baut' && weitVon(f, b) < Infinity).map((f) => f.id);
        if (b.baut.length === 0) continue;
        b.fortschritt += (dt / BAUWERK[b.art].bauzeit) * (1 + BAUEN.helfer * (b.baut.length - 1));
        // Der Rest einer Rundung gilt als fertig, sonst dauert es einen Takt zu lang.
        if (b.fortschritt >= 1 - 1e-6) stelleFertig(k, b);
      }
      // Losgelassen, weggelaufen, fertig oder abgebrochen: Es baut nur, wer eben gezählt wurde.
      const bauende = new Set(welt.baustellen.flatMap((b) => b.baut));
      for (const f of welt.menschen) if (!bauende.has(f.id)) hoertAuf(f);
    },
    handeln(k: Kontext, sitz: number, aktion: Aktion): boolean {
      const f = menschAnSitz(k.welt, sitz);
      if (!f) return false;
      if (aktion.art === 'bauen') return setze(k, f, aktion.bauwerk, aktion.ort);
      return aktion.art === 'tun' && aktion.an && arbeite(k, f);
    },
    sicht(_k: Kontext): Teilsicht | null { return null; },
  };
};
