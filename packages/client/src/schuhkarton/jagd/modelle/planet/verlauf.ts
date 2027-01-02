/**
 * Der Ablauf der Inkursion, von der heilen Erde (`u` = 0) bis zur Implosion und der Leere danach (`u` = 1): Ein flaches rundes Portal geht auf, eine zweite Erde schiebt sich hindurch, beide beschießen
 * sich mit ganzen Salven, ziehen einander an, stoßen zusammen, verschmelzen, und am Ende stürzt alles in einen Punkt.
 *
 * Alles ist eine reine Funktion von `u`: Auslösen läuft sie vorwärts, das Alien dreht sie rückwärts und sieht genau dasselbe. Bild, Trümmer, Raketen und Ton lesen ihre Zeiten und Orte NUR von hier, damit
 * sie aufeinandersitzen, auch wenn jedes für sich gebaut ist. Hier wird nur gerechnet.
 *
 * Alle Orte stehen im Rahmen des Betrachters: x nach rechts, y nach oben, z auf das Auge zu, der Ursprung in der Mitte zwischen beiden Welten.
 */
import { HALBMESSER } from './shader';

export type Ort = readonly [number, number, number];
const R = HALBMESSER;

/** Von der ersten Erde zur zweiten: schräg nach rechts oben, das passt hochkant aufs Handy, und ein Stück auf das Auge zu, sonst sähe man die Naht nur von der Kante. */
export const ACHSE: Ort = [0.359982, 0.879956, 0.3099845];

/** Wann was geschieht. Jede Grenze steht genau einmal hier. */
export const PHASE = {
  /** Aus einem Funken wird ein Ring, die Scheibe geht auf. */
  portal: { auf: 0.01, offen: 0.07 },
  /** Die zweite Erde schiebt sich durch die Scheibe. Davor sieht man sie darin schon kommen. */
  durch: { von: 0.095, bis: 0.19 },
  /** Hinter ihr fällt es zu. */
  zu: { von: 0.195, bis: 0.235 },
  /** Von der ersten Rakete bis zum letzten Treffer. */
  raketen: { von: 0.2, bis: 0.625 },
  /** Beide ziehen sich lang, das Meer steigt zur anderen hin, die Kruste reißt. */
  gezeiten: { von: 0.46, bis: 0.64 },
  /** Sie berühren sich. */
  stoss: 0.64,
  /** Aus der Naht bricht der weiße Kern. */
  kern: 0.77,
  /** Nichts fliegt mehr weg, alles fällt zurück. */
  sog: 0.84,
  /** Alles ist in einem Punkt verschwunden. Danach ist es einen Augenblick dunkel und still. */
  implosion: 0.93,
  /** Aus dem Punkt läuft ein einzelner Ring hinaus, dann treibt nur noch Glut in der Leere. */
  ring: 0.945,
} as const;

/** Im Film: nach so vielen Sekunden steht `u` so weit, dazwischen gerade. Vor dem Stoß wird es langsamer, in den Punkt hinein schneller. */
export const FILMVERLAUF: readonly (readonly [sekunde: number, u: number])[] = [[0, 0], [2.7, 0.235], [7, 0.595], [7.8, 0.64], [10.6, 0.84], [11.8, 0.93], [13.4, 1]];
export const FILMDAUER = 13.4;
/** So lange dreht das Alien im Film die Zeit zurück. */
export const RUECKDAUER = 4;
export function filmU(sekunde: number): number {
  for (let i = 1; i < FILMVERLAUF.length; i++) { const [t, u] = FILMVERLAUF[i]!, [s, v] = FILMVERLAUF[i - 1]!; if (sekunde <= t) return v + (u - v) * klemme((sekunde - s) / (t - s)); }
  return 1;
}

export const klemme = (x: number): number => Math.min(1, Math.max(0, x));
/** 0 bis `a`, 1 ab `b`, dazwischen weich. */
export const weich = (a: number, b: number, u: number): number => { const t = klemme((u - a) / (b - a)); return t * t * (3 - 2 * t); };
export const mal = (a: Ort, s: number): Ort => [a[0] * s, a[1] * s, a[2] * s];
export const plus = (a: Ort, b: Ort): Ort => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const norm = (a: Ort): Ort => mal(a, 1 / Math.hypot(...a));
/** Fester Zufall je Nummer, ohne Gedächtnis. */
const los = (i: number, was: number): number => { const s = Math.sin(i * 127.1 + was * 311.7) * 43758.5453; return s - Math.floor(s); };
/** Quer zur Achse, in der Bildebene. */
export const QUER: Ort = norm([-ACHSE[1], ACHSE[0], 0]);

// ---------------------------------------------------------------- Die beiden Welten

/** Abstand jedes Mittelpunkts von der Mitte. Bis zum Stoß fallen sie aufeinander zu, erst kaum, dann immer schneller; danach stecken sie ineinander und werden eins. */
export function halberAbstand(u: number): number {
  const s = PHASE.stoss;
  if (u < s) return 6.4 - 1.4 * klemme((u - 0.2) / (s - 0.2)) ** 2.6;
  return (5 - 3.4 * (1 - (1 - klemme((u - s) / (PHASE.sog - s))) ** 1.7)) * (1 - weich(PHASE.sog, PHASE.implosion - 0.01, u));
}
/** Wie groß sie noch sind: Erst im Sog schrumpft, was von ihnen übrig ist, bis auf nichts. */
export const groesse = (u: number): number => 1 - klemme((u - PHASE.sog) / (PHASE.implosion - PHASE.sog)) ** 1.8;
/** So stark zieht es alles in den Punkt: 0 bis zum Sog, 1 bei der Implosion, danach wieder 0. */
export const sog = (u: number): number => (u >= PHASE.ring ? 0 : klemme((u - PHASE.sog) / (PHASE.implosion - PHASE.sog)) ** 1.5);

/** Das Portal: eine flache Scheibe schräg hinter dem Platz der zweiten Erde, fast ganz zum Betrachter gedreht, damit man den Kreis sieht, und so weit links, dass er hochkant ganz ins Bild passt. `ort` ist ihre Mitte, `hin` zeigt heraus. */
const HIN = norm([0.3, -0.26, 0.9]), ZIEL = mal(ACHSE, 6.4);
export const PORTAL = { hin: HIN, ort: plus(ZIEL, mal(HIN, -6.3)), halb: 1.16 * R } as const;
/** Wie weit es offen ist. Über 1 federt es beim Aufgehen kurz hinaus. */
export function portalweite(u: number): number {
  const { portal: p, zu } = PHASE;
  if (u <= p.auf || u >= zu.bis) return 0;
  const t = klemme((u - p.auf) / (p.offen - p.auf));
  return Math.min(1 + 0.06 * Math.sin(t * Math.PI) * t, 1 - (1 - t) ** 3 + 0.06 * Math.sin(t * Math.PI)) * (1 - weich(zu.von, zu.bis, u) ** 0.8);
}
/** Wo die zweite Erde auf dem Weg durch das Portal steht, gemessen von der Scheibe (davor positiv). Bei ±R berührt sie die Scheibe gerade. */
export function durchweg(u: number): number {
  const { durch: d, portal: p } = PHASE;
  // Sie kommt aus der Ferne, steht einen Lidschlag lang dicht hinter der Scheibe und drückt sich dann hindurch.
  if (u < d.von) return -R - 30 * (1 - klemme((u - p.auf) / (d.von - p.auf))) ** 1.6;
  return -R + (6.3 + R) * weich(d.von, d.bis, u);
}
/** Die Mittelpunkte beider Erden. Was von der zweiten hinter der Scheibe liegt, sieht man nur durch sie hindurch. */
export function erden(u: number): readonly [Ort, Ort] {
  const h = halberAbstand(u), auf = weich(0, 0.14, u);
  return [mal(ACHSE, -h * auf), u < PHASE.zu.von ? plus(PORTAL.ort, mal(HIN, durchweg(u))) : mal(ACHSE, h)];
}

/**
 * Wie weit der Ring nach der Implosion hinausgelaufen ist, im Maß des Bildes. Er liegt in der Ebene der Naht, um die sich vorher alles gedreht hat; das Bild in den Scheiben und
 * der Funkenkranz der Trümmer lesen beide diese Weite. Er wächst bis zum Schluss sichtbar weiter: Eine stehende Linie sähe aus wie ein Strich im Bild.
 */
export const ringweite = (u: number): number => (u <= PHASE.ring ? 0 : 14 * (1 - (1 - klemme((u - PHASE.ring) / (1 - PHASE.ring))) ** 1.5));

// ---------------------------------------------------------------- Die Raketen

/** Eine Rakete. `a` und `b` sind Start und Ziel, `auf` und `ab` die Griffe ihrer Bahn: Sie steigt senkrecht, legt sich in den Bogen und stürzt fast senkrecht. `hell`: 1, wenn ihr Treffer voll blitzt. */
export interface Flug {
  nr: number; salve: number; von: 0 | 1; start: number; ende: number; art: 'treffer' | 'abgefangen'; staerke: number; hell: number;
  a: Ort; auf: Ort; ab: Ort; b: Ort;
  /** Richtung vom Mittelpunkt der getroffenen Erde zum Treffer; bei einer abgefangenen die, auf die sie zielte. */
  ziel: Ort;
}
export const RAKETEN = 192;
const SALVEN = 16;
/** Auf der Seite zur anderen und zum Auge hin, sonst sähe man davon nichts. */
const stelle = (erde: 0 | 1, l: readonly [number, number, number], streu: readonly [number, number, number], weite: number): Ort =>
  norm([0, 1, 2].map((k) => mal(ACHSE, (erde === 0 ? 1 : -1) * (0.1 + 0.6 * l[0]))[k]! + QUER[k]! * (l[1] - 0.5) * 1.7 + (k === 2 ? 0.45 + 0.5 * l[2] : 0) + (streu[k]! - 0.5) * weite) as unknown as Ort);
/** Wo sie nach dem Anteil `t` ihrer ganzen Bahn ist. Eine abgefangene kommt nur bis 0,55. */
export const aufBahn = (f: Pick<Flug, 'a' | 'auf' | 'ab' | 'b'>, t: number): Ort => { const s = 1 - t, w = [s * s * s, 3 * s * s * t, 3 * s * t * t, t * t * t]; return [0, 1, 2].map((k) => w[0]! * f.a[k]! + w[1]! * f.auf[k]! + w[2]! * f.ab[k]! + w[3]! * f.b[k]!) as unknown as Ort; };
const frei = (bahn: Pick<Flug, 'a' | 'auf' | 'ab' | 'b'>, mitten: readonly Ort[]): boolean => { for (let t = 0.03; t < 0.98; t += 0.03) { const p = aufBahn(bahn, t); if (mitten.some((m) => Math.hypot(p[0] - m[0], p[1] - m[1], p[2] - m[2]) < R * 1.005)) return false; } return true; };
export const FLUEGE: readonly Flug[] = (() => {
  const liste: Omit<Flug, 'hell'>[] = [], { von: v, bis } = PHASE.raketen, je = RAKETEN / SALVEN;
  for (let s = 0; s < SALVEN; s++) {
    // Jede Salve steigt aus einer Gegend auf und regnet auf eine andere herab. Zum Stoß hin folgen sie dichter.
    const erde = (s % 2) as 0 | 1, nach = (1 - erde) as 0 | 1, x = s / (SALVEN - 1), los3 = (was: number): [number, number, number] => [los(s, was), los(s, was + 1), los(s, was + 2)];
    const ab = v + (bis - v - 0.085) * (1 - (1 - x) ** 1.3), flug = 0.1 - 0.035 * x;
    for (let i = 0; i < je; i++) {
      const nr = s * je + i, streu = (was: number): [number, number, number] => [los(nr, was), los(nr, was + 1), los(nr, was + 2)];
      const start = ab + 0.02 * (i / je) + 0.004 * los(nr, 3), abgefangen = los(nr, 4) < 0.2, ganz = flug * (0.9 + 0.25 * los(nr, 5)), ende = Math.min(bis, start + ganz * (abgefangen ? 0.55 : 1));
      const auf = stelle(erde, los3(10), streu(20), 0.22), ziel = stelle(nach, los3(30), streu(40), 0.5), h = halberAbstand(ende), mitte = (e: 0 | 1): Ort => mal(ACHSE, e === 0 ? -h : h);
      const a = plus(mitte(erde), mal(auf, R)), b = plus(mitte(nach), mal(ziel, R)), quer: Ort = mal(QUER, (los(nr, 7) - 0.5) * 3);
      // Steht eine Erde im Weg, holt sie weiter aus.
      let weit = 2.4 + 2.2 * los(nr, 6), bahn = { a, auf: a, ab: b, b };
      do { bahn = { a, auf: plus(plus(a, mal(auf, weit)), mal(quer, weit / 4)), ab: plus(plus(b, mal(ziel, weit)), mal(quer, weit / 4)), b }; weit += 0.7; } while (weit < 14 && !frei(bahn, [mitte(0), mitte(1)]));
      liste.push({ nr, salve: s, von: erde, start, ende, art: abgefangen ? 'abgefangen' : 'treffer', staerke: 0.35 + 0.65 * los(nr, 8) * (0.5 + 0.5 * x), ...bahn, ziel });
    }
  }
  // Nie mehr als drei grelle Blitze je Sekunde (im Film gut 0,08 `u` je Sekunde): Nur wer genug Abstand zum letzten hat, blitzt voll.
  let zuletzt = -1; const grell = new Set<number>();
  for (const f of [...liste].filter((g) => g.art === 'treffer' && g.staerke > 0.5).sort((p, q) => p.ende - q.ende)) if (f.ende - zuletzt >= 0.03) { zuletzt = f.ende; grell.add(f.nr); }
  return liste.map((f) => ({ ...f, hell: grell.has(f.nr) ? 1 : 0.25 }));
})();
export const ABGEFANGEN = 0.55;

// ---------------------------------------------------------------- Was man hört

export type Taktart = 'heil' | 'funke' | 'portal' | 'durchbruch' | 'zuschlag' | 'salve' | 'einschlag' | 'abgefangen' | 'gezeiten' | 'beruehrung' | 'stosswelle' | 'brocken' | 'kern' | 'sog' | 'implosion' | 'ring';
/** Ein Ereignis. `erde`: wo es geschieht (bei der Salve die, von der sie aufsteigt); `seite`: −1 links bis 1 rechts vom Betrachter; `nr` gehört Flug bzw. Salve. */
export interface Takt { u: number; art: Taktart; erde: 0 | 1; seite: number; staerke: number; nr?: number }
const rund = (v: number): number => Math.round(v * 1e4) / 1e4, zurSeite = (o: Ort): number => rund(Math.max(-1, Math.min(1, o[0] / 8)));
/** Alles, was geschieht, der Reihe nach. Von den Treffern stehen alle darin, die Lautstärke sagt `staerke`; wer nicht jeden einzeln spielen will, nimmt die mit `hell` 1 aus FLUEGE und fasst den Rest zusammen. */
export const TAKTE: readonly Takt[] = [
  { u: 0, art: 'heil', erde: 0, seite: 0, staerke: 0 } as Takt,
  { u: PHASE.portal.auf, art: 'funke', erde: 1, seite: zurSeite(PORTAL.ort), staerke: 0.5 } as Takt, { u: 0.02, art: 'portal', erde: 1, seite: zurSeite(PORTAL.ort), staerke: 0.9 } as Takt,
  { u: PHASE.durch.von, art: 'durchbruch', erde: 1, seite: zurSeite(ZIEL), staerke: 1 } as Takt, { u: rund(PHASE.zu.bis - 0.006), art: 'zuschlag', erde: 1, seite: zurSeite(PORTAL.ort), staerke: 0.8 } as Takt,
  ...Array.from({ length: SALVEN }, (_, s): Takt => { const f = FLUEGE.find((g) => g.salve === s)!; return { u: rund(f.start), art: 'salve', erde: f.von, seite: zurSeite(f.a), staerke: rund(0.5 + (0.5 * s) / (SALVEN - 1)), nr: s }; }),
  ...FLUEGE.map((f): Takt => ({ u: rund(f.ende), art: f.art === 'treffer' ? 'einschlag' : 'abgefangen', erde: (1 - f.von) as 0 | 1, seite: zurSeite(f.art === 'treffer' ? f.b : aufBahn(f, ABGEFANGEN)), staerke: rund(f.staerke), nr: f.nr })),
  { u: PHASE.gezeiten.von, art: 'gezeiten', erde: 0, seite: 0, staerke: 0.6 } as Takt,
  { u: PHASE.stoss, art: 'beruehrung', erde: 0, seite: 0, staerke: 1 } as Takt, { u: 0.655, art: 'stosswelle', erde: 0, seite: -0.3, staerke: 0.9 } as Takt, { u: 0.668, art: 'stosswelle', erde: 1, seite: 0.3, staerke: 0.9 } as Takt,
  ...([[0.675, -0.5], [0.695, 0.5], [0.72, -0.2], [0.745, 0.7], [0.8, -0.7], [0.825, 0.3]] as const).map(([u, seite]): Takt => ({ u, art: 'brocken', erde: seite < 0 ? 0 : 1, seite, staerke: 0.7 })),
  { u: PHASE.kern, art: 'kern', erde: 1, seite: 0.1, staerke: 1 } as Takt, { u: PHASE.sog, art: 'sog', erde: 0, seite: 0, staerke: 0.9 } as Takt,
  { u: PHASE.implosion, art: 'implosion', erde: 0, seite: 0, staerke: 1 } as Takt, { u: PHASE.ring, art: 'ring', erde: 0, seite: 0, staerke: 1 } as Takt,
].sort((a, b) => a.u - b.u);
