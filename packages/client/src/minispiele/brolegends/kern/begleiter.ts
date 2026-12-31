/**
 * BroLegends: Begleiter (Tom, 19.12.2026: „Mach andere Fähigkeiten, verrücktere Sachen … kleine Minions bauen:
 * Wurzeln schlagen, und dann kommen kleine Holzkrabben aus dem Boden … dass man Dinge spawnen kann").
 *
 * Ein Begleiter ist eine echte Einheit: Er steht in `w.vasallen` wie die Vasallen der Wellen, hat Leben, lässt
 * sich treffen und töten, zieht Turmschüsse auf sich, gibt wenig Erfahrung und Münzen, gilt für den Nebel wie
 * jeder Vasall — und verschwindet, wenn seine Zeit um ist. Weil er in derselben Liste steht, geht er ohne neue
 * Felder durch den Funk (funk.ts kennt nur seinen Typ).
 *
 * Drei Verhalten:
 *  - `folgt`: läuft seinem Pinguin nach und greift an, was der Pinguin angreift, sonst den nächsten Gegner in der
 *    Nähe; entfernt sich nie weiter als die Leine.
 *  - `kreist`: fliegt um seinen Pinguin und stürzt sich auf Gegner, die ihm nahe kommen.
 *  - `steht`: bleibt als Turm stehen und wirft.
 *  - `schwarm`: fliegt geradeaus, kehrt um und kommt zurück; beißt auf dem Hin- und auf dem Rückweg jeden Gegner
 *    einmal und heilt seinen Pinguin, wenn er heimkommt.
 *
 * Alle Zahlen stehen in `BEGLEITER`. Diese Datei holt aus kern/welt.ts nur Typen: Was sie von der Welt braucht
 * (Schaden, Sicht, Wege), bekommt sie als `Hilfen` hereingereicht — so gibt es keinen Kreis zwischen den Dateien.
 */

import type { Einheit, Held, Vasall, Welt } from './welt';

export type BegleiterArt = 'krabbe' | 'moewe' | 'schneemann' | 'irrlicht' | 'fledermaus';
export type Verhalten = 'folgt' | 'kreist' | 'steht' | 'schwarm';

interface Werte {
  /** Leben, Schaden je Treffer — auf Rang 1; höhere Ränge rechnen mit `RANG_FAKTOR`. */
  readonly hp: number;
  readonly schaden: number;
  /** `folgt` und `steht`: so weit reicht der Angriff. `kreist`: so nah am Pinguin muss ein Gegner sein. */
  readonly reichweite: number;
  /** Sekunden zwischen zwei Angriffen. */
  readonly takt: number;
  readonly tempo: number;
  readonly radius: number;
  /** Erfahrung und Münzen für den, der ihn erschlägt — wenig, damit niemand an Begleitern reich wird. */
  readonly xp: number;
  readonly lohn: number;
  /** Lebenszeit in Sekunden. */
  readonly dauer: number;
  readonly verhalten: Verhalten;
  /** `folgt`: weiter entfernt er sich nicht von seinem Pinguin. `kreist`: Radius der Kreisbahn. */
  readonly leine: number;
  /** `folgt`: so weit sieht er selbst nach Gegnern. */
  readonly sicht: number;
  /** Fliegt über Hindernisse und wird von anderen nicht weggeschoben. */
  readonly fliegt: boolean;
  /** Sekunden, die ein Treffer langsam macht (0 = gar nicht). */
  readonly langsam: number;
  /** Höhe der Lebensleiste über dem Boden. */
  readonly balken: number;
  /** `kreist`: Trifft er, platzt er — Schaden an allen Gegnern in diesem Umkreis, und er ist weg (0 = platzt nicht). */
  readonly platzt: number;
  /** Sekunden, die ein Treffer nachbrennt (0 = gar nicht); der Brand macht in dieser Zeit `BRAND_ANTEIL` des Treffers. */
  readonly brand: number;
}

export const BEGLEITER = {
  /** Holzkrabbe (Wurzelbrut, Krabbennest): klein, flink, schwach — drei davon nerven. */
  krabbe: { hp: 150, schaden: 11, reichweite: 1.5, takt: 0.85, tempo: 6.6, radius: 0.4, xp: 4, lohn: 2, dauer: 9, verhalten: 'folgt', leine: 10, sicht: 7, fliegt: false, langsam: 0, balken: 1.1, platzt: 0, brand: 0 },
  /** Möwe: kreist und stürzt sich auf alles, was dem Pinguin nahe kommt. */
  moewe: { hp: 80, schaden: 22, reichweite: 6, takt: 2.4, tempo: 11, radius: 0.4, xp: 3, lohn: 1, dauer: 10, verhalten: 'kreist', leine: 2.3, sicht: 6, fliegt: true, langsam: 0, balken: 2.6, platzt: 0, brand: 0 },
  /** Schneemann: ein Turm aus Schnee, der Schneebälle wirft. */
  schneemann: { hp: 300, schaden: 24, reichweite: 8, takt: 1.2, tempo: 0, radius: 0.75, xp: 8, lohn: 4, dauer: 14, verhalten: 'steht', leine: 0, sicht: 8, fliegt: false, langsam: 1.2, balken: 2.5, platzt: 0, brand: 0 },
  /** Irrlicht: kreist wie die Möwe, fliegt aber nur einmal — es platzt am ersten Gegner. */
  /** Fledermausschwarm: ein Schwarm als eine Einheit — wer ihn abschießt, nimmt dem Pinguin die Heilung. `reichweite` ist der Biss-Umkreis. */
  fledermaus: { hp: 110, schaden: 70, reichweite: 1.3, takt: 0, tempo: 13, radius: 0.5, xp: 3, lohn: 1, dauer: 4, verhalten: 'schwarm', leine: 9, sicht: 0, fliegt: true, langsam: 0, balken: 2.3, platzt: 0, brand: 0 },
  irrlicht: { hp: 60, schaden: 55, reichweite: 4.5, takt: 0.5, tempo: 10, radius: 0.35, xp: 2, lohn: 1, dauer: 8, verhalten: 'kreist', leine: 1.9, sicht: 5, fliegt: true, langsam: 0, balken: 2.1, platzt: 2.2, brand: 3 },
} as const satisfies Record<BegleiterArt, Werte>;

/** Leben und Schaden je Rang der Fähigkeit (1 bis 3). */
export const RANG_FAKTOR = [1, 1.3, 1.6] as const;
/** So viele ruft eine Fähigkeit auf einmal. */
export const ANZAHL = { wurzelbrut: 3, moewen: 3, krabbennest: 2, irrlichter: 3 } as const;
/** So viel des Treffers brennt ein Irrlicht über seine Brandzeit nach. */
export const BRAND_ANTEIL = 0.4;
/** So viel des Schadens, den der Fledermausschwarm gemacht hat, heilt er seinem Pinguin bei der Heimkehr. */
export const BISS_HEILT = 0.5;
/** So lange brauchen Krabben, bis sie aus dem Boden sind (vorher tun sie nichts). */
export const SCHLUEPFEN = 0.5;

export const istBegleiterTyp = (typ: string): typ is BegleiterArt => Object.prototype.hasOwnProperty.call(BEGLEITER, typ);
export const istBegleiter = (e: Einheit): e is Vasall => e.id >= 100 && istBegleiterTyp((e as Partial<Vasall>).typ ?? '');

/** Wem ein Schaden zugerechnet wird: dem Pinguin, wenn die Quelle sein Begleiter ist. */
export function urheber(w: Pick<Welt, 'vasallen'>, quelle: number): number {
  if (quelle < 100) return quelle;
  for (const v of w.vasallen) if (v.id === quelle) return v.herr !== undefined && istBegleiterTyp(v.typ) ? v.herr : quelle;
  return quelle;
}

/** Was der Begleiter von der Welt braucht — kern/welt.ts reicht es herein. */
export interface Hilfen {
  einheit(w: Welt, id: number): Einheit | null;
  /** Lebende Gegner eines Teams: Pinguine, Vasallen, Monster. */
  feinde(w: Welt, team: 0 | 1 | 2): Iterable<Einheit>;
  sieht(w: Welt, team: 0 | 1, e: Einheit): boolean;
  schade(w: Welt, ziel: Einheit, betrag: number, quelle: number): void;
  /** Ein Brand auf dem Ziel: `dps` Schaden je Sekunde, `dauer` s lang. */
  brenne(w: Welt, ziel: Einheit, dps: number, dauer: number, quelle: number): void;
  heile(w: Welt, h: Held, betrag: number): void;
  /** Der Wurf des Schneemanns. */
  wirf(w: Welt, von: Vasall, ziel: Einheit, schaden: number): void;
  /** Aus Türmen, Nexus und Wänden herausschieben. */
  loese(w: Welt, e: Einheit): void;
  tempo(e: Einheit, grund: number): number;
  /** Der Begleiter verschwindet (Zeit um, Herr tot): ohne Lohn für irgendwen. */
  ende(w: Welt, v: Vasall): void;
}

const weit = (ax: number, az: number, bx: number, bz: number): number => Math.hypot(bx - ax, bz - az);

/** Der nächste sichtbare Gegner im Umkreis um `mx|mz`; `wunsch` (das Ziel des Pinguins) geht vor, wenn es passt. */
function suche(w: Welt, v: Vasall, mx: number, mz: number, umkreis: number, wunsch: number, hilf: Hilfen): Einheit | null {
  const team = v.team as 0 | 1;
  const passt = (e: Einheit | null): e is Einheit => !!e && !e.tot && e.team !== v.team && e.id !== 3 && e.id !== 4 && !(e.id >= 10 && e.id < 80) && weit(mx, mz, e.x, e.z) - e.r <= umkreis && hilf.sieht(w, team, e);
  const w0 = wunsch >= 0 ? hilf.einheit(w, wunsch) : null;
  if (passt(w0)) return w0;
  let best: Einheit | null = null;
  let bestD = Infinity;
  for (const e of hilf.feinde(w, v.team)) {
    if (!passt(e)) continue;
    const d = weit(v.x, v.z, e.x, e.z) - e.r;
    if (d < bestD) {
      bestD = d;
      best = e;
    }
  }
  return best;
}

function laufeZu(w: Welt, v: Vasall, x: number, z: number, tempo: number, dt: number, hilf: Hilfen, fliegt: boolean): void {
  const d = weit(v.x, v.z, x, z);
  if (d < 0.01) return;
  v.rich = Math.atan2(x - v.x, z - v.z);
  if (v.wurzel > 0) return;
  const t = Math.min(d, hilf.tempo(v, tempo) * dt);
  v.x += Math.sin(v.rich) * t;
  v.z += Math.cos(v.rich) * t;
  if (!fliegt) hilf.loese(w, v);
}

/** Ein Schritt eines Begleiters. `v.angriffUhr` und die Zustände zählt die Welt wie bei jedem Vasallen herunter. */
export function begleiterSchritt(w: Welt, v: Vasall, dt: number, hilf: Hilfen): void {
  if (!istBegleiterTyp(v.typ)) return;
  const k: Werte = BEGLEITER[v.typ];
  const herr = hilf.einheit(w, v.herr ?? -1) as Held | null;
  v.rest = (v.rest ?? k.dauer) - dt;
  // Krabben und Möwen gehen mit ihrem Pinguin; der Schneemann bleibt stehen, bis seine Zeit um ist.
  if (v.rest <= 0 || (k.verhalten !== 'steht' && (!herr || herr.tot))) {
    hilf.ende(w, v);
    return;
  }
  if (v.betaeubt > 0) return;
  const kraft = v.kraft ?? k.schaden;

  if (k.verhalten === 'kreist' && herr) {
    v.phase = (v.phase ?? 0) + dt * 2.6;
    if (v.ziel >= 0) {
      // Im Sturzflug: auf das Ziel zu, zuschlagen, zurück auf die Bahn.
      const z = hilf.einheit(w, v.ziel);
      if (!z || z.tot || weit(herr.x, herr.z, z.x, z.z) - z.r > k.reichweite + 3) {
        v.ziel = -1;
      } else {
        laufeZu(w, v, z.x, z.z, k.tempo, dt, hilf, true);
        if (weit(v.x, v.z, z.x, z.z) <= z.r + 0.45) {
          v.schlag = 0.25;
          v.angriffUhr = k.takt;
          v.ziel = -1;
          if (k.platzt > 0) {
            // Das Irrlicht platzt: alle Gegner im kleinen Umkreis, dann ist es weg.
            for (const e of [...hilf.feinde(w, v.team)]) {
              if (e.tot || weit(v.x, v.z, e.x, e.z) - e.r > k.platzt) continue;
              hilf.schade(w, e, kraft, v.id);
              if (!e.tot && k.brand > 0) hilf.brenne(w, e, (kraft * BRAND_ANTEIL) / k.brand, k.brand, v.herr ?? v.id);
            }
            hilf.ende(w, v);
            return;
          }
          hilf.schade(w, z, kraft, v.id);
        }
        return;
      }
    }
    laufeZu(w, v, herr.x + Math.sin(v.phase) * k.leine, herr.z + Math.cos(v.phase) * k.leine, k.tempo * 1.3, dt, hilf, true);
    v.rich = v.phase + Math.PI / 2;
    if (v.angriffUhr <= 0) v.ziel = suche(w, v, herr.x, herr.z, k.reichweite, -1, hilf)?.id ?? -1;
    return;
  }

  if (k.verhalten === 'schwarm' && herr) {
    // `phase` ist der Weg, der hinaus noch bleibt; danach geht es heim.
    if ((v.phase ?? 0) > 0) {
      const weg = hilf.tempo(v, k.tempo) * dt;
      v.x += Math.sin(v.rich) * weg;
      v.z += Math.cos(v.rich) * weg;
      v.phase = (v.phase ?? 0) - weg;
      // Umkehr: Auf dem Rückweg beißt er jeden noch einmal.
      if (v.phase <= 0) v.gebissen = [];
    } else {
      laufeZu(w, v, herr.x, herr.z, k.tempo, dt, hilf, true);
      if (weit(v.x, v.z, herr.x, herr.z) <= herr.r + 0.5) {
        hilf.heile(w, herr, (v.beute ?? 0) * BISS_HEILT);
        hilf.ende(w, v);
        return;
      }
    }
    const liste = (v.gebissen ??= []);
    for (const e of [...hilf.feinde(w, v.team)]) {
      if (e.tot || liste.includes(e.id) || weit(v.x, v.z, e.x, e.z) - e.r > k.reichweite) continue;
      liste.push(e.id);
      const vorher = e.hp;
      hilf.schade(w, e, kraft, v.id);
      v.beute = (v.beute ?? 0) + Math.max(0, vorher - Math.max(0, e.hp));
      v.schlag = 0.25;
    }
    return;
  }

  if (k.verhalten === 'steht') {
    v.denkUhr -= dt;
    if (v.denkUhr <= 0) {
      v.denkUhr = 0.3;
      v.ziel = suche(w, v, v.x, v.z, k.reichweite, -1, hilf)?.id ?? -1;
    }
    const z = hilf.einheit(w, v.ziel);
    if (!z || z.tot) return;
    v.rich = Math.atan2(z.x - v.x, z.z - v.z);
    if (v.angriffUhr <= 0 && weit(v.x, v.z, z.x, z.z) - z.r <= k.reichweite) {
      v.angriffUhr = k.takt;
      v.schlag = 0.25;
      hilf.wirf(w, v, z, kraft);
    }
    return;
  }

  // `folgt`
  if (!herr) return;
  // Erst aus dem Boden kommen.
  if ((v.phase ?? 0) > 0) {
    v.phase = (v.phase ?? 0) - dt;
    return;
  }
  v.denkUhr -= dt;
  if (v.denkUhr <= 0) {
    v.denkUhr = 0.3;
    const z = suche(w, v, herr.x, herr.z, k.leine, herr.ziel, hilf);
    v.ziel = z && (z.id === herr.ziel || weit(v.x, v.z, z.x, z.z) - z.r <= k.sicht) ? z.id : -1;
  }
  const z = hilf.einheit(w, v.ziel);
  if (z && !z.tot) {
    const d = weit(v.x, v.z, z.x, z.z) - z.r;
    if (d <= k.reichweite) {
      v.rich = Math.atan2(z.x - v.x, z.z - v.z);
      if (v.angriffUhr <= 0) {
        v.angriffUhr = k.takt;
        v.schlag = 0.25;
        hilf.schade(w, z, kraft, v.id);
      }
      return;
    }
    laufeZu(w, v, z.x, z.z, k.tempo, dt, hilf, false);
    return;
  }
  v.ziel = -1;
  if (weit(v.x, v.z, herr.x, herr.z) > 2.2) laufeZu(w, v, herr.x, herr.z, k.tempo, dt, hilf, false);
}
