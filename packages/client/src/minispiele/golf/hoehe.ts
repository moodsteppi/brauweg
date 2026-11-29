/**
 * Die Höhe einer Bahn: aus den Höhenteilen der `Karte` wird die Bodenhöhe an
 * jedem Ort und ihr Gefälle (Golf neu, docs/GOLF-NEU-PLAN.md, Abschnitt 2).
 *
 * **Reine Rechnungen, und nur mit den vier Grundrechenarten.** Diese Datei
 * gehört zum Gleichschritt: Alle Geräte müssen an derselben Stelle auf
 * dieselbe Zahl kommen. `+ − × ÷` und `Math.sqrt` sind in IEEE 754 genau
 * festgelegt; `Math.sin`, `Math.exp` und Verwandte sind es nicht und dürfen
 * hier nicht vorkommen. Das Hügelprofil ist deshalb ein Polynom.
 *
 * **Eine Bahn ohne Höhenteile ist überall 0.** Dann rechnet die Physik
 * genau wie vor Golf neu — die alten 60 Bahnen merken von alledem nichts.
 *
 * Das Modell ist ein Höhenfeld (eine Höhe je Ort, keine Überhänge):
 *  - **Plateau** und **Rampe** sind Rechtecke. Liegen mehrere übereinander,
 *    gilt das in der Liste ZULETZT genannte — so setzt man eine Rampe an ein
 *    Plateau, ohne die Kanten auf den Punkt genau rechnen zu müssen.
 *  - **Hügel** und **Mulde** sind runde Beulen, die sich zur Rechteckhöhe
 *    ADDIEREN. Am Rand laufen sie mit Höhe und Gefälle 0 aus, es gibt dort
 *    also keinen Knick.
 *  - Eine **Brücke** ist ein schmales Plateau mit Rampen; darunter ist kein
 *    zweiter Weg. Eine **Schanze** ist eine Rampe, hinter deren hoher Kante
 *    nichts steht: Dort ist eine Stufe, und der Ball fliegt.
 */

import { type Hoehenteil, type Karte, type Rampe, type Segment, segment } from './karte';

/** Einheitsvektor der Steigrichtung einer Rampe (Bahn-y wächst nach Süden). */
function steigrichtung(nach: Rampe['nach']): [number, number] {
  if (nach === 'n') return [0, -1];
  if (nach === 's') return [0, 1];
  if (nach === 'o') return [1, 0];
  return [-1, 0];
}

function imRechteck(t: { x: number; y: number; w: number; h: number }, x: number, y: number): boolean {
  return x >= t.x && x <= t.x + t.w && y >= t.y && y <= t.y + t.h;
}

/** Höhe einer Rampe am Ort: von `von` an der Eintrittskante gerade auf `bis` an der Kante in Richtung `nach`. */
function rampenhoehe(t: Rampe, x: number, y: number): number {
  let anteil: number;
  if (t.nach === 'n') anteil = (t.y + t.h - y) / t.h;
  else if (t.nach === 's') anteil = (y - t.y) / t.h;
  else if (t.nach === 'o') anteil = (x - t.x) / t.w;
  else anteil = (t.x + t.w - x) / t.w;
  return t.von + (t.bis - t.von) * anteil;
}

/**
 * Bodenhöhe am Ort `(x, y)` in Einheiten. Ohne Höhenteile 0.
 *
 * Nimmt die Teile und nicht die Karte, damit die Physik sie einmal je Takt
 * herausgreift und nicht für jeden Ball neu nachschlägt.
 */
export function bodenhoehe(teile: readonly Hoehenteil[] | undefined, x: number, y: number): number {
  if (teile === undefined || teile.length === 0) return 0;
  let grund = 0;
  let beulen = 0;
  for (let i = 0; i < teile.length; i += 1) {
    const t = teile[i];
    if (t.art === 'plateau') {
      if (imRechteck(t, x, y)) grund = t.hoch;
    } else if (t.art === 'rampe') {
      if (imRechteck(t, x, y)) grund = rampenhoehe(t, x, y);
    } else {
      const dx = x - t.x;
      const dy = y - t.y;
      const q = (dx * dx + dy * dy) / (t.r * t.r);
      if (q < 1) {
        const k = 1 - q;
        beulen += t.hoch * k * k;
      }
    }
  }
  return grund + beulen;
}

/**
 * Gefälle am Ort: `[dh/dx, dh/dy]`. Der Ball wird ENTGEGEN diesem Vektor
 * beschleunigt (bergab). Auf einem Plateau und außerhalb aller Teile `[0, 0]`.
 *
 * An der Kante zwischen zwei Rechteckteilen springt die Höhe; das Gefälle
 * dort ist das des Teils, in dem der Ort liegt. Die Stufe selbst ist Sache
 * der Physik (siehe `stufe`).
 */
export function gefaelle(teile: readonly Hoehenteil[] | undefined, x: number, y: number, ziel: [number, number]): [number, number] {
  ziel[0] = 0;
  ziel[1] = 0;
  if (teile === undefined || teile.length === 0) return ziel;
  let gx = 0;
  let gy = 0;
  let bx = 0;
  let by = 0;
  for (let i = 0; i < teile.length; i += 1) {
    const t = teile[i];
    if (t.art === 'plateau') {
      if (imRechteck(t, x, y)) {
        gx = 0;
        gy = 0;
      }
    } else if (t.art === 'rampe') {
      if (imRechteck(t, x, y)) {
        const [rx, ry] = steigrichtung(t.nach);
        const lang = t.nach === 'n' || t.nach === 's' ? t.h : t.w;
        const steigung = (t.bis - t.von) / lang;
        gx = rx * steigung;
        gy = ry * steigung;
      }
    } else {
      const dx = x - t.x;
      const dy = y - t.y;
      const r2 = t.r * t.r;
      const q = (dx * dx + dy * dy) / r2;
      if (q < 1) {
        // h = hoch·(1 − q)², q = d²/r²  →  dh/dx = −4·hoch·(1 − q)·dx/r²
        const f = (-4 * t.hoch * (1 - q)) / r2;
        bx += f * dx;
        by += f * dy;
      }
    }
  }
  ziel[0] = gx + bx;
  ziel[1] = gy + by;
  return ziel;
}

/** Hat die Bahn überhaupt Höhe? Ohne sie rechnet die Physik den alten, flachen Weg. */
export function hatHoehe(karte: Pick<Karte, 'hoehen'>): boolean {
  return karte.hoehen !== undefined && karte.hoehen.length > 0;
}

/**
 * Höhe nur aus Plateaus und Rampen, ohne Hügel und Mulden.
 *
 * Springen kann die Bodenhöhe allein an den Kanten der Rechteckteile — die
 * Beulen laufen glatt aus. Wer wissen will, OB an einer Kante eine Stufe ist,
 * fragt deshalb hier und nicht `bodenhoehe`: So fällt die Beule heraus, die
 * links und rechts der Kante fast, aber nicht genau gleich hoch ist.
 */
export function grundhoehe(teile: readonly Hoehenteil[] | undefined, x: number, y: number): number {
  if (teile === undefined) return 0;
  let grund = 0;
  for (let i = 0; i < teile.length; i += 1) {
    const t = teile[i];
    if (t.art === 'plateau') {
      if (imRechteck(t, x, y)) grund = t.hoch;
    } else if (t.art === 'rampe') {
      if (imRechteck(t, x, y)) grund = rampenhoehe(t, x, y);
    }
  }
  return grund;
}

/* --------------------------------------------------------------------------
 * Stufen
 * ----------------------------------------------------------------------- */

/**
 * Ein Stück Kante, an dem die Bodenhöhe springt.
 *
 * Immer achsenparallel, weil nur Rechteckteile Kanten haben. `quer` ist die
 * Achse, ÜBER die man die Stufe hinauf- oder hinuntergeht (eine Kante, die
 * von Nord nach Süd läuft, hat `quer: 'x'`). Wie hoch die Stufe an einer
 * Stelle ist und welche Seite oben liegt, steht nicht hier: An der Flanke
 * einer Rampe wächst sie von 0 bis zur vollen Höhe, und neben einem Plateau
 * auf halber Höhe wechselt sogar die Seite. Das sagt `bodenhoehe` einen
 * Hauch links und rechts der Kante — Physik, Bots und Bühne fragen dort.
 */
export interface Stufe {
  seg: Segment;
  quer: 'x' | 'y';
}

/** So weit neben der Kante wird die Höhe beider Seiten gemessen. */
const KANTEN_ABSTAND = 1e-4;
/** Kleiner als das ist kein Sprung, sondern Rundung (Rampe trifft Plateau auf gleicher Höhe). */
const SPRUNG_MIN = 1e-3;

const KEINE_STUFEN: readonly Stufe[] = Object.freeze([]);

/*
 * Zwischenspeicher je Karte — wie die Segmente in karte.ts kein Spielzustand:
 * eine reine Funktion der Bahn. Eine `WeakMap`, damit die Bahnwerkstatt, die
 * bei jedem Handgriff ein neues Kartenobjekt baut, ihn nicht leeren muss.
 */
const stufenSpeicher = new WeakMap<object, readonly Stufe[]>();

function sortiertEindeutig(werte: number[]): number[] {
  werte.sort((a, b) => a - b);
  const ergebnis: number[] = [];
  for (let i = 0; i < werte.length; i += 1) {
    if (i === 0 || werte[i] !== werte[i - 1]) ergebnis.push(werte[i]);
  }
  return ergebnis;
}

/**
 * Alle Stufen einer Bahn — einmal je Karte gerechnet.
 *
 * Jede Kante jedes Rechteckteils wird an den Kanten aller anderen zerlegt:
 * Zwischen zwei solchen Schnittstellen liegt auf jeder Seite durchgehend
 * dasselbe Teil, die Höhe beider Seiten läuft dort also gerade. Ein Stück
 * zählt als Stufe, wenn die Seiten an einem seiner Enden verschieden hoch
 * sind. Kanten auf dem Bahnrand fallen weg (dort steht der Rahmen), doppelte
 * (zwei Teile Kante an Kante) ebenso.
 */
export function stufenVon(karte: Pick<Karte, 'hoehen' | 'breite' | 'hoehe'>): readonly Stufe[] {
  const fertig = stufenSpeicher.get(karte);
  if (fertig !== undefined) return fertig;
  const teile = karte.hoehen;
  const rechtecke: { x: number; y: number; w: number; h: number }[] = [];
  if (teile !== undefined) {
    for (const t of teile) if (t.art !== 'huegel') rechtecke.push(t);
  }
  if (rechtecke.length === 0) {
    stufenSpeicher.set(karte, KEINE_STUFEN);
    return KEINE_STUFEN;
  }
  const xs = sortiertEindeutig(rechtecke.flatMap((t) => [t.x, t.x + t.w]));
  const ys = sortiertEindeutig(rechtecke.flatMap((t) => [t.y, t.y + t.h]));
  const stufen: Stufe[] = [];
  const bekannt = new Set<string>();
  const d = KANTEN_ABSTAND;

  /** Springt die Höhe an der Kante bei (x, y) quer zur Achse `quer`? */
  const springt = (quer: 'x' | 'y', x: number, y: number): boolean => {
    const a = quer === 'x' ? grundhoehe(teile, x - d, y) : grundhoehe(teile, x, y - d);
    const b = quer === 'x' ? grundhoehe(teile, x + d, y) : grundhoehe(teile, x, y + d);
    const sprung = a - b;
    return sprung > SPRUNG_MIN || sprung < -SPRUNG_MIN;
  };

  for (const t of rechtecke) {
    // Kanten, die von Nord nach Süd laufen (x fest): quer ist x.
    for (const x of [t.x, t.x + t.w]) {
      if (x <= 0 || x >= karte.breite) continue;
      let von = t.y;
      for (let i = 0; i <= ys.length; i += 1) {
        const bis = i < ys.length ? ys[i] : t.y + t.h;
        if (bis <= von) continue;
        const ende = bis < t.y + t.h ? bis : t.y + t.h;
        if (ende > von) {
          const schluessel = `x:${x}:${von}:${ende}`;
          if (!bekannt.has(schluessel) && (springt('x', x, von + d) || springt('x', x, ende - d))) {
            bekannt.add(schluessel);
            stufen.push({ seg: segment(x, von, x, ende), quer: 'x' });
          }
          von = ende;
        }
        if (ende >= t.y + t.h) break;
      }
    }
    // Kanten, die von West nach Ost laufen (y fest): quer ist y.
    for (const y of [t.y, t.y + t.h]) {
      if (y <= 0 || y >= karte.hoehe) continue;
      let von = t.x;
      for (let i = 0; i <= xs.length; i += 1) {
        const bis = i < xs.length ? xs[i] : t.x + t.w;
        if (bis <= von) continue;
        const ende = bis < t.x + t.w ? bis : t.x + t.w;
        if (ende > von) {
          const schluessel = `y:${y}:${von}:${ende}`;
          if (!bekannt.has(schluessel) && (springt('y', von + d, y) || springt('y', ende - d, y))) {
            bekannt.add(schluessel);
            stufen.push({ seg: segment(von, y, ende, y), quer: 'y' });
          }
          von = ende;
        }
        if (ende >= t.x + t.w) break;
      }
    }
  }
  const ergebnis: readonly Stufe[] = Object.freeze(stufen);
  stufenSpeicher.set(karte, ergebnis);
  return ergebnis;
}

/** Größte und kleinste Bodenhöhe der Bahn, grob abgetastet — für Kamera und Bühne, nicht für die Physik. */
export function hoehenspanne(karte: Pick<Karte, 'hoehen' | 'breite' | 'hoehe'>): { tief: number; hoch: number } {
  let tief = 0;
  let hoch = 0;
  if (!hatHoehe(karte)) return { tief, hoch };
  const schritt = 0.5;
  for (let y = 0; y <= karte.hoehe; y += schritt) {
    for (let x = 0; x <= karte.breite; x += schritt) {
      const h = bodenhoehe(karte.hoehen, x, y);
      if (h < tief) tief = h;
      if (h > hoch) hoch = h;
    }
  }
  return { tief, hoch };
}
