/**
 * Die Kulisse einer Bahn: `kulisseFuer(karte)` stellt die Teile eines Kurses
 * rund um JEDE Bahngröße auf — ohne eine einzige Koordinate von Hand.
 *
 * **Reine Rechnung, kein three, kein DOM**, und **deterministisch**: Der
 * Zufall kommt aus der Kennung der Bahn. Dieselbe Bahn sieht auf jedem Gerät
 * und bei jedem Öffnen gleich aus, zwei Bahnen desselben Kurses verschieden.
 *
 * Vorbild für Dichte und Aufbau ist die Kulisse, die für die Stilprobe von
 * Hand gesetzt war (Robin, 28.11.2026: „nähere Sachen" und mehr Leben; flache
 * Bilder am Rand hat er zweimal abgelehnt). Von innen nach außen:
 *
 *  - **dicht an der Bande** (1,5 bis 2,8 Einheiten): Beete, Zuschauer,
 *    Laternen, Fahnen mit Wimpelketten;
 *  - **mittlere Reihe** (4 bis 5,6): Kisten, Fässer, Brunnen, Marktstand …;
 *  - **äußere Reihe** (7,4 bis 9,6): Häuser, Zelte, Bäume;
 *  - **hinter dem Loch-Ende** der Blickfang (Torhaus, Schiffswrack, Eistor)
 *    mit Kulissenwand links und rechts;
 *  - **hinter dem Abschlag** Bäume an den Ecken und nur Niedriges in der
 *    Mitte: Dort steht beim ersten Schlag die Kamera.
 *
 * Gerechnet wird in einem **Rahmen**, in dem das Loch-Ende immer „oben"
 * liegt (`t = 0`) und der Abschlag „unten" (`t = L`); `a` läuft quer. Liegt
 * das Loch einer Bahn im Osten, wird der ganze Rahmen gedreht — die Regeln
 * unten kennen nur eine Richtung.
 *
 * **Nichts steht auf der Spielfläche**, und die schöne Seite der Modelle
 * (+Z, die Seite aus dem Konzeptbild) zeigt zur Bahn. Die Physik kennt von
 * alledem nichts.
 */

import { bodenhoehe } from '../hoehe';
import { type Karte, istRechteck } from '../karte';
import { MAUER_HOCH } from '../physik';
import { type Kurs3d, type Vorratsteil, kursVon } from './kurse3d';

/** Wozu ein Teil dasteht — für die Bühne (Leuchten, Ducken) und die Tests. */
export type Kulissenrolle = 'blickfang' | 'wand' | 'gross' | 'mittel' | 'klein' | 'licht';

export interface Kulissenteil {
  rolle: Kulissenrolle;
  /** Name im Vorrat des Kurses; die Bühne löst ihn in die geladene Datei auf. */
  modell: string;
  /** Ort in Bahnkoordinaten. */
  x: number;
  y: number;
  /** Maßstab: bei Modellen auf Höhe 1 die Höhe, bei der Kulissenwand die Breite. */
  mass: number;
  /** Drehung um die Hochachse in Grad; 0 heißt, die schöne Seite schaut nach Süden (+y). */
  dreh: number;
  /** Halbmesser des Platzes, den das Teil am Boden braucht. */
  radius: number;
  /** So hoch ragt es auf — die Kamera prüft damit, ob es den Ball verdeckt. */
  hoch: number;
  /** Halbe Tiefe bei breiten, flachen Teilen (Blickfang, Kulissenwand); sonst ist das Teil rund wie sein Halbmesser. */
  halbtief?: number;
}

export interface Kulisse {
  teile: Kulissenteil[];
  /** Zuschauer: hüpfen, und jubeln, wenn der eigene Ball fällt. */
  zuschauer: { x: number; y: number; dreh: number; mass: number }[];
  /** Fahnenmasten mit wehendem Tuch. */
  fahnen: { x: number; y: number; farbe: string; hoehe: number }[];
  /** Wimpelketten von Mast zu Mast, aufgehängt in `hoch` Einheiten. */
  wimpel: { von: [number, number]; nach: [number, number]; hoch: number }[];
  /** Türme an freien Wandenden IN der Bahn (Mittelpunkt in Bahnkoordinaten). Schmuck: Die Physik kennt nur die Wand. */
  tuerme: { x: number; y: number; mass: number }[];
  /** Laternenköpfe, an denen es am Abend leuchtet. */
  lichter: { x: number; y: number; hoch: number }[];
}

/** Abstand der Fahnenmasten von der Bahnkante. */
const FAHNE_AUSSEN = 2.2;
const LATERNE_AUSSEN = 2.4;
/** So viel Luft bleibt zwischen Bahnkante und dem Rand jedes Teils: die Bande (0,5) und ein Spalt. */
const LUFT = 0.6;
/** Näher als das steht kein Mittelpunkt an der Bahn, auch der eines dünnen Mastes nicht. */
const MINDEST = 1.05;

/* --------------------------------------------------------------------------
 * Zufall aus der Kennung
 * ----------------------------------------------------------------------- */

/** Eine Zahl aus einer Zeichenkette (FNV-1a). */
export function saatAus(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Ein kleiner fester Zufallsgenerator (mulberry32). Eigener, damit die Kulisse nicht am Zufall der Physik hängt. */
function zufallsquelle(saat: number): () => number {
  let a = saat | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* --------------------------------------------------------------------------
 * Der Rahmen
 * ----------------------------------------------------------------------- */

export type Bahnseite = 'n' | 's' | 'o' | 'w';

/** An welcher Seite der Bahn das Loch liegt, vom ersten Abschlag aus gesehen. */
export function lochseite(karte: Pick<Karte, 'abschlaege' | 'loch' | 'breite' | 'hoehe'>): Bahnseite {
  const start = karte.abschlaege[0] ?? [karte.breite / 2, karte.hoehe];
  const dx = karte.loch[0] - start[0];
  const dy = karte.loch[1] - start[1];
  if (Math.abs(dy) >= Math.abs(dx)) return dy <= 0 ? 'n' : 's';
  return dx > 0 ? 'o' : 'w';
}

interface Rahmen {
  /** Breite quer zur Spielrichtung und Länge vom Loch-Ende zum Abschlag-Ende. */
  B: number;
  L: number;
  ort(a: number, t: number): [number, number];
  richtung(da: number, dt: number): [number, number];
}

/** Lauter Drehungen, keine Spiegelung: Was im Rahmen links steht, steht auch gedreht links. */
function rahmenFuer(seite: Bahnseite, breite: number, hoehe: number): Rahmen {
  if (seite === 'n') return { B: breite, L: hoehe, ort: (a, t) => [a, t], richtung: (da, dt) => [da, dt] };
  if (seite === 's') return { B: breite, L: hoehe, ort: (a, t) => [breite - a, hoehe - t], richtung: (da, dt) => [-da, -dt] };
  if (seite === 'o') return { B: hoehe, L: breite, ort: (a, t) => [breite - t, a], richtung: (da, dt) => [-dt, da] };
  return { B: hoehe, L: breite, ort: (a, t) => [t, hoehe - a], richtung: (da, dt) => [dt, -da] };
}

/** Drehung in Grad, bei der die schöne Seite (+Z) in Richtung `(dx, dy)` schaut. */
function drehZu(dx: number, dy: number): number {
  return (Math.atan2(dx, dy) * 180) / Math.PI;
}

/** Abstand eines Orts von der Spielfläche; 0, wenn er darauf liegt. */
export function abstandZurBahn(breite: number, hoehe: number, x: number, y: number): number {
  const dx = x < 0 ? -x : x > breite ? x - breite : 0;
  const dy = y < 0 ? -y : y > hoehe ? y - hoehe : 0;
  return Math.sqrt(dx * dx + dy * dy);
}

/* --------------------------------------------------------------------------
 * Türme an Wandenden
 * ----------------------------------------------------------------------- */

/**
 * Türme für freie Wandenden: Endet eine gerade Mauer mitten in der Bahn
 * (ein Tor, eine Insel), steht dort ein Turm — ohne ihn hört die Mauer im
 * Nichts auf. Enden an der Bande oder an einer anderen Wand bekommen keinen.
 */
export function tuermeFuer(karte: Pick<Karte, 'waende' | 'breite' | 'hoehe' | 'loch' | 'abschlaege'>, mass: number): Kulisse['tuerme'] {
  const tuerme: Kulisse['tuerme'] = [];
  const inAndererWand = (x: number, y: number, selbst: number): boolean =>
    karte.waende.some((w, i) => {
      if (i === selbst) return false;
      if (istRechteck(w)) return x >= w.x - 0.05 && x <= w.x + w.w + 0.05 && y >= w.y - 0.05 && y <= w.y + w.h + 0.05;
      // Schrägwand: Abstand zur Strecke gegen die halbe Dicke.
      const dx = w.bx - w.ax;
      const dy = w.by - w.ay;
      const lq = dx * dx + dy * dy;
      const f = lq > 0 ? Math.min(1, Math.max(0, ((x - w.ax) * dx + (y - w.ay) * dy) / lq)) : 0;
      const px = w.ax + dx * f - x;
      const py = w.ay + dy * f - y;
      return px * px + py * py <= (w.dicke / 2 + 0.05) * (w.dicke / 2 + 0.05);
    });
  karte.waende.forEach((w, i) => {
    if (!istRechteck(w) || tuerme.length >= 4) return;
    const quer = w.w >= w.h;
    const lang = quer ? w.w : w.h;
    const dick = quer ? w.h : w.w;
    if (lang < 2.5 || dick > 1.4 || dick < 0.5) return;
    // Der Turm ist für eine Mauer von einer Einheit Dicke gemacht; auf einer dünneren steht er kleiner.
    const m = mass * Math.min(1, Math.max(0.7, dick));
    const einzug = Math.min(0.8, lang / 2);
    for (const ende of [0, 1]) {
      // Der Punkt knapp HINTER dem Wandende: Liegt er draußen oder in einer Wand, ist das Ende nicht frei.
      const ex = quer ? (ende === 0 ? w.x - 0.3 : w.x + w.w + 0.3) : w.x + w.w / 2;
      const ey = quer ? w.y + w.h / 2 : ende === 0 ? w.y - 0.3 : w.y + w.h + 0.3;
      if (ex < 0.6 || ex > karte.breite - 0.6 || ey < 0.6 || ey > karte.hoehe - 0.6) continue;
      if (inAndererWand(ex, ey, i)) continue;
      const tx = quer ? (ende === 0 ? w.x + einzug : w.x + w.w - einzug) : w.x + w.w / 2;
      const ty = quer ? w.y + w.h / 2 : ende === 0 ? w.y + einzug : w.y + w.h - einzug;
      // Nie so dicht am Loch oder an einem Abschlag, dass der Turm sie überragt.
      const nah = (px: number, py: number): boolean => (px - tx) * (px - tx) + (py - ty) * (py - ty) < 1.7 * 1.7;
      if (nah(karte.loch[0], karte.loch[1]) || karte.abschlaege.some((p) => nah(p[0], p[1]))) continue;
      if (tuerme.length < 4) tuerme.push({ x: tx, y: ty, mass: m });
    }
  });
  return tuerme;
}

/* --------------------------------------------------------------------------
 * Der Generator
 * ----------------------------------------------------------------------- */

export type Kulissenkarte = Pick<Karte, 'id' | 'breite' | 'hoehe' | 'abschlaege' | 'loch' | 'waende' | 'kurs'>;

/**
 * Die Kulisse einer Bahn. `kurs` nur angeben, wenn nicht der Kurs der Bahn
 * gelten soll (Probe).
 */
export function kulisseFuer(karte: Kulissenkarte, kurs: Kurs3d = kursVon(karte.kurs)): Kulisse {
  const zufall = zufallsquelle(saatAus(`${kurs.kennung}|${karte.id}`));
  const zw = (von: number, bis: number): number => von + (bis - von) * zufall();
  const waehle = <T>(liste: readonly T[]): T => liste[Math.min(liste.length - 1, Math.floor(zufall() * liste.length))];
  const rahmen = rahmenFuer(lochseite(karte), karte.breite, karte.hoehe);
  const { B, L } = rahmen;
  const m = kurs.modelle;

  const k: Kulisse = { teile: [], zuschauer: [], fahnen: [], wimpel: [], tuerme: tuermeFuer(karte, m.hindernisturm.mass), lichter: [] };
  /** Was schon steht, als Kreise in Bahnkoordinaten. */
  const belegt: { x: number; y: number; r: number }[] = [];

  /** Frei heißt: weit genug von der Bahn und von allem, was schon steht. */
  const frei = (x: number, y: number, r: number): boolean => {
    if (abstandZurBahn(karte.breite, karte.hoehe, x, y) < Math.max(MINDEST, r + LUFT)) return false;
    for (const b of belegt) {
      const dx = b.x - x;
      const dy = b.y - y;
      const soll = (b.r + r) * 0.92;
      if (dx * dx + dy * dy < soll * soll) return false;
    }
    return true;
  };

  /** Richtung von einem Ort im Rahmen zur Bahn hin (senkrecht auf die nächste Kante). */
  const zurBahn = (a: number, t: number): [number, number] => {
    const na = Math.min(B, Math.max(0, a));
    const nt = Math.min(L, Math.max(0, t));
    const da = na - a;
    const dt = nt - t;
    const lang = Math.sqrt(da * da + dt * dt);
    return lang > 1e-6 ? [da / lang, dt / lang] : [0, 1];
  };

  /**
   * Stellt ein Teil aus dem Vorrat an den Ort `(a, t)` im Rahmen. Passt es
   * dort nicht, rückt es bis zu viermal von der Bahn weg; passt es dann immer
   * noch nicht, bleibt der Platz leer. `streuung` in Grad um den Blick zur Bahn.
   */
  const stelle = (rolle: Kulissenrolle, teil: Vorratsteil, a: number, t: number, streuung: number): Kulissenteil | null => {
    const mass = zw(teil.hoehe[0], teil.hoehe[1]);
    const radius = (teil.breit * mass) / 2;
    const dreh = teil.baum ? zw(0, 360) : zw(-streuung, streuung);
    const [ba, bt] = zurBahn(a, t);
    let la = a;
    let lt = t;
    for (let versuch = 0; versuch < 5; versuch += 1) {
      const [x, y] = rahmen.ort(la, lt);
      if (frei(x, y, radius)) {
        const [dx, dy] = rahmen.richtung(ba, bt);
        const stueck: Kulissenteil = {
          rolle,
          modell: teil.modell,
          x,
          y,
          mass,
          dreh: teil.baum ? dreh : drehZu(dx, dy) + dreh,
          radius,
          hoch: mass,
        };
        k.teile.push(stueck);
        belegt.push({ x, y, r: radius });
        return stueck;
      }
      la -= ba * 0.8;
      lt -= bt * 0.8;
    }
    return null;
  };

  const baeume = m.gross.filter((g) => g.baum === true);
  const haeuser = m.gross.filter((g) => g.baum !== true);
  const flach = m.mittel.filter((g) => g.hoehe[1] <= 1.5);

  /* ---- 1. Blickfang und Kulissenwand hinter dem Loch-Ende ------------- */

  const bf = m.blickfang;
  const bfBreit = bf.breit * bf.mass;
  {
    const [x, y] = rahmen.ort(B / 2, -7.2);
    const [dx, dy] = rahmen.richtung(0, 1);
    k.teile.push({ rolle: 'blickfang', modell: bf.modell, x, y, mass: bf.mass, dreh: drehZu(dx, dy), radius: bfBreit / 2, hoch: bf.mass, halbtief: (bf.tief * bf.mass) / 2 });
    // Als Kette kleiner Kreise belegt: Ein einziger großer Kreis sperrte den halben Platz davor.
    for (let i = -2; i <= 2; i += 1) {
      const [bx, by] = rahmen.ort(B / 2 + (i * bfBreit) / 5, -7.2);
      belegt.push({ x: bx, y: by, r: 1.7 });
    }
  }
  const wand = m.kulissenwand;
  const wandBreit = wand.breit * wand.mass;
  const jeSeite = Math.max(2, Math.ceil((B / 2 + 10 - bfBreit / 2) / wandBreit));
  for (const s of [-1, 1]) {
    for (let i = 0; i < jeSeite; i += 1) {
      const a = B / 2 + s * (bfBreit / 2 + wandBreit / 2 + i * wandBreit);
      const [x, y] = rahmen.ort(a, -9.3);
      const [dx, dy] = rahmen.richtung(0, 1);
      // Die Mauer ist auf Breite 1 genormt und dabei 0,61 hoch.
      k.teile.push({ rolle: 'wand', modell: wand.modell, x, y, mass: wand.mass, dreh: drehZu(dx, dy), radius: wandBreit / 2, hoch: wand.mass * 0.62, halbtief: (wand.tief * wand.mass) / 2 });
      for (let j = -2; j <= 2; j += 1) {
        const [bx, by] = rahmen.ort(a + (j * wandBreit) / 5, -9.3);
        belegt.push({ x: bx, y: by, r: 1.9 });
      }
    }
  }

  /* ---- 2. Fahnen, Wimpel, Laternen ------------------------------------ */

  // Im Advent stehen die Masten doppelt so dicht: An jedem hängt eine Lichterkette quer über die Bahn.
  const felder = Math.max(2, Math.round((L + FAHNE_AUSSEN * 2) / (kurs.advent ? 6.5 : 13)));
  const masten: [number, number][][] = [];
  for (const s of [-1, 1]) {
    const a = s < 0 ? -FAHNE_AUSSEN : B + FAHNE_AUSSEN;
    let vorher: [number, number] | null = null;
    const seite: [number, number][] = [];
    masten.push(seite);
    for (let i = 0; i <= felder; i += 1) {
      const t = -FAHNE_AUSSEN + ((L + FAHNE_AUSSEN * 2) * i) / felder;
      const [x, y] = rahmen.ort(a, t);
      k.fahnen.push({ x, y, farbe: kurs.fahnen[i % kurs.fahnen.length], hoehe: 3.4 });
      belegt.push({ x, y, r: 0.35 });
      if (vorher) k.wimpel.push({ von: vorher, nach: [x, y], hoch: 3.1 });
      vorher = [x, y];
      seite.push([x, y]);
    }
    // Laternen an beiden Enden jeder Seite, bei langen Bahnen auch dazwischen.
    const laternen = [1.2, L - 1.2];
    for (let d = 14; d < L - 12; d += 13) laternen.push(d + 1.4);
    for (const t of laternen) {
      const mass = zw(m.licht.hoehe[0], m.licht.hoehe[1]);
      const la = s < 0 ? -LATERNE_AUSSEN : B + LATERNE_AUSSEN;
      const [x, y] = rahmen.ort(la, t);
      if (!frei(x, y, 0.45)) continue;
      const [dx, dy] = rahmen.richtung(-s, 0);
      k.teile.push({ rolle: 'licht', modell: m.licht.modell, x, y, mass, dreh: drehZu(dx, dy), radius: 0.45, hoch: mass });
      k.lichter.push({ x, y, hoch: mass * 0.84 });
      belegt.push({ x, y, r: 0.45 });
    }
  }

  // Im Advent hängen die Lichterketten auch quer über die Bahn, von Mast zu
  // gegenüberliegendem Mast. Höher als die Ketten längs (3,1), damit die Kamera
  // hinter dem Ball unter dem Durchhang hindurchschaut.
  if (kurs.advent) {
    for (let i = 0; i <= felder; i += 1) k.wimpel.push({ von: masten[0][i], nach: masten[1][i], hoch: 3.4 });
  }

  /* ---- 3. Bäume neben dem Blickfang und hinter dem Abschlag ----------- */

  if (baeume.length > 0) {
    stelle('gross', waehle(baeume), -3.2 - zw(0, 0.8), -4.6 + zw(-0.3, 0.3), 0);
    stelle('gross', waehle(baeume), B + 3.6 + zw(0, 0.8), -4.4 + zw(-0.3, 0.3), 0);
    // Hinter dem Abschlag nur an den Ecken: In der Mitte steht beim ersten Schlag die Kamera.
    stelle('gross', waehle(baeume), 0.5 + zw(-0.6, 0.4), L + 6.5 + zw(-0.3, 0.5), 0);
    stelle('gross', waehle(baeume), B - 0.5 + zw(0.6, 1.4), L + 7.5 + zw(-0.4, 0.4), 0);
  }

  /* ---- 4. Äußere Reihe an den Seiten: Häuser und Bäume im Wechsel ----- */

  for (const s of [-1, 1]) {
    // Die beiden Seiten fangen verschieden an, sonst steht die Bahn in einem Spiegelkabinett.
    let haus = s < 0 ? zufall() < 0.7 : zufall() < 0.3;
    let t = zw(3.2, 5.4);
    while (t < L - 1.5) {
      const vorrat = haus && haeuser.length > 0 ? haeuser : baeume.length > 0 ? baeume : haeuser;
      if (vorrat.length > 0) {
        const aussen = zw(7.4, 9.6);
        stelle('gross', waehle(vorrat), s < 0 ? -aussen : B + aussen, t, 10);
      }
      haus = !haus;
      t += zw(8.5, 12.5);
    }
  }

  /* ---- 5. Mittlere Reihe ------------------------------------------------ */

  if (m.mittel.length > 0) {
    for (const s of [-1, 1]) {
      let t = zw(1.6, 3.4);
      let letztes = '';
      while (t < L - 0.8) {
        if (zufall() < 0.82) {
          let teil = waehle(m.mittel);
          // Nicht zweimal dasselbe nebeneinander.
          if (teil.modell === letztes) teil = waehle(m.mittel);
          letztes = teil.modell;
          const aussen = zw(4, 5.6);
          stelle('mittel', teil, s < 0 ? -aussen : B + aussen, t, 28);
        }
        t += zw(2.9, 4.3);
      }
    }
    // Hinter dem Abschlag: etwas Niedriges in der Mitte und ein Teil an der Ecke.
    if (flach.length > 0) stelle('mittel', waehle(flach), B * 0.47 + zw(-0.6, 0.6), L + 3.6, 25);
    stelle('mittel', waehle(m.mittel), B + 3.2, L + 1.6 + zw(0, 0.6), 35);
  }

  /* ---- 6. Dicht an der Bande: Beete und Zuschauer --------------------- */

  const zuschauer = (a: number, t: number): void => {
    const mass = zw(m.zuschauer.hoehe[0], m.zuschauer.hoehe[1]);
    const radius = 0.5;
    const [x, y] = rahmen.ort(a, t);
    if (!frei(x, y, radius)) return;
    const [ba, bt] = zurBahn(a, t);
    const [dx, dy] = rahmen.richtung(ba, bt);
    k.zuschauer.push({ x, y, dreh: drehZu(dx, dy) + zw(-16, 16), mass });
    belegt.push({ x, y, r: radius });
  };
  const klein = (a: number, t: number): void => {
    if (m.klein.length > 0) stelle('klein', waehle(m.klein), a, t, 180);
  };

  // Hinter dem Loch.
  const querAnzahl = Math.max(2, Math.round(B / 6));
  for (let i = 0; i < querAnzahl; i += 1) {
    const anteil = querAnzahl === 2 ? [0.18, 0.97][i] : (i + 0.5) / querAnzahl;
    klein(B * anteil + zw(-0.3, 0.3), -1.7);
  }
  zuschauer(B * 0.38 + zw(-0.4, 0.4), -1.65);
  zuschauer(B * 0.82 + zw(-0.4, 0.4), -1.6);
  // Hinter dem Abschlag.
  for (let i = 0; i < querAnzahl; i += 1) {
    const anteil = querAnzahl === 2 ? [0.1, 0.9][i] : (i + 0.5) / querAnzahl;
    klein(B * anteil + zw(-0.3, 0.3), L + 1.7);
  }
  klein(B * 0.27 + zw(-0.3, 0.3), L + 2.9);
  klein(B * 0.78 + zw(-0.3, 0.3), L + 3);
  // An den Seiten: im Wechsel ein Beet, ein, zwei Zuschauer, eine Lücke.
  for (const s of [-1, 1]) {
    let t = zw(2.2, 3.6);
    let schritt = s < 0 ? 0 : 1;
    while (t < L - 1.8) {
      const a = (aussen: number): number => (s < 0 ? -aussen : B + aussen);
      if (schritt % 3 === 0) {
        klein(a(1.7), t);
      } else if (schritt % 3 === 1) {
        zuschauer(a(zw(1.5, 1.7)), t);
        if (zufall() < 0.6) zuschauer(a(zw(1.5, 1.75)), t + zw(1.2, 1.4));
      } else if (zufall() < 0.5) {
        zuschauer(a(zw(1.5, 1.7)), t);
      }
      schritt += 1;
      t += zw(2.6, 3.8);
    }
  }

  return k;
}

/* --------------------------------------------------------------------------
 * Was den Ball verdecken kann
 * ----------------------------------------------------------------------- */

/** Ein Kreis mit Höhe, der zwischen Kamera und Ball stehen kann. */
export interface Verdecker {
  x: number;
  y: number;
  radius: number;
  /** Oberkante über Bahnnull. */
  oben: number;
  /** Stelle im Feld der Faktoren: Mehrere Kreise (die Stücke einer Mauer) können zu EINEM Teil gehören. */
  gruppe: number;
}

/**
 * Alles, was sich wegducken kann, wenn es zwischen Kamera und Ball steht:
 * je Teil eine Nummer im Feld der Faktoren und die Kreise, an denen die
 * Kamera es erkennt (`verdeckt` in kamera3d.ts).
 */
export interface Deckungsplan {
  verdecker: Verdecker[];
  /** Nummer je Kulissenteil, je Zuschauer, je Turm und je Wand der Bahn. */
  teil: number[];
  zuschauer: number[];
  turm: number[];
  wand: number[];
  anzahl: number;
}

export function deckungsplan(kulisse: Kulisse, karte: Pick<Karte, 'waende' | 'hoehen'>): Deckungsplan {
  const plan: Deckungsplan = { verdecker: [], teil: [], zuschauer: [], turm: [], wand: [], anzahl: 0 };
  const neu = (): number => {
    plan.anzahl += 1;
    return plan.anzahl - 1;
  };
  for (const t of kulisse.teile) {
    const gruppe = neu();
    plan.teil.push(gruppe);
    if (t.halbtief !== undefined) {
      // Breit und flach: eine Kette kleiner Kreise längs der Breite. Ein einziger großer Kreis duckte die Wand schon weg, wenn die Kamera nur in ihrer Nähe steht.
      const w = (t.dreh * Math.PI) / 180;
      const lx = Math.cos(w);
      const ly = -Math.sin(w);
      const stuecke = Math.max(2, Math.ceil((t.radius * 2) / (t.halbtief * 1.6)));
      for (let i = 0; i < stuecke; i += 1) {
        const lage = -t.radius + ((i + 0.5) * t.radius * 2) / stuecke;
        plan.verdecker.push({ x: t.x + lx * lage, y: t.y + ly * lage, radius: t.halbtief + 0.2, oben: t.hoch, gruppe });
      }
    } else {
      plan.verdecker.push({ x: t.x, y: t.y, radius: t.radius, oben: t.hoch, gruppe });
    }
  }
  for (const z of kulisse.zuschauer) {
    const gruppe = neu();
    plan.zuschauer.push(gruppe);
    plan.verdecker.push({ x: z.x, y: z.y, radius: 0.5, oben: z.mass + 0.3, gruppe });
  }
  for (const t of kulisse.tuerme) {
    const gruppe = neu();
    plan.turm.push(gruppe);
    plan.verdecker.push({ x: t.x, y: t.y, radius: t.mass * 0.32, oben: bodenhoehe(karte.hoehen, t.x, t.y) + t.mass, gruppe });
  }
  for (const w of karte.waende) {
    const gruppe = neu();
    plan.wand.push(gruppe);
    const recht = istRechteck(w);
    const quer = recht && w.w >= w.h;
    const ax = recht ? (quer ? w.x : w.x + w.w / 2) : w.ax;
    const ay = recht ? (quer ? w.y + w.h / 2 : w.y) : w.ay;
    const bx = recht ? (quer ? w.x + w.w : w.x + w.w / 2) : w.bx;
    const by = recht ? (quer ? w.y + w.h / 2 : w.y + w.h) : w.by;
    const dick = recht ? Math.min(w.w, w.h) : w.dicke;
    const lang = Math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay));
    const stuecke = Math.max(1, Math.round(lang / 1.3));
    for (let i = 0; i < stuecke; i += 1) {
      const f = (i + 0.5) / stuecke;
      const x = ax + (bx - ax) * f;
      const y = ay + (by - ay) * f;
      plan.verdecker.push({ x, y, radius: Math.max(0.7, dick / 2 + 0.25), oben: bodenhoehe(karte.hoehen, x, y) + MAUER_HOCH, gruppe });
    }
  }
  return plan;
}
