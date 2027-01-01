/**
 * Der Takt des Bodenblicks: wann es blitzt und einschlägt, wie hell es dann ist und wo die Kamera steht. Alles ist eine reine Funktion von `t` (0 bis 1),
 * ohne Gedächtnis und ohne Zufall, damit die Einstellung auch rückwärts laufen kann (die Zeit wird zurückgedreht).
 */
export interface P3 { x: number; y: number; z: number }

/** So lang ist die Einstellung in Sekunden. Kürzer geht auch: Alles hängt an `t`, und die Aufleuchten sind so verteilt, dass noch bei 3 s höchstens drei in eine Sekunde fallen. */
export const DAUER = 4;
/** Weit weg vom Haus: Was hier steht, sieht kein Blick aus dem Spiel zufällig. */
export const ORT: Readonly<P3> = { x: 900, y: 0, z: 900 };

export interface Ereignis { t: number; art: 'blitz' | 'einschlag'; /** Ort in der Kulisse, x nach rechts, −z in die Ferne. */ x: number; z: number; gross: number }
/**
 * Sechs Einschläge und drei Blitze, zum Ende dichter und zuletzt groß und nah. In keinem Drittel von `t` sind es mehr als drei:
 * Schnellere Wechsel können Anfälle auslösen.
 */
export const EREIGNISSE: readonly Ereignis[] = [
  { t: 0.05, art: 'einschlag', x: -30, z: -122, gross: 1 },
  { t: 0.17, art: 'blitz', x: 30, z: -130, gross: 1 },
  { t: 0.28, art: 'einschlag', x: 24, z: -90, gross: 0.8 },
  { t: 0.4, art: 'einschlag', x: 5, z: -68, gross: 1.2 },
  { t: 0.52, art: 'blitz', x: -58, z: -125, gross: 0.85 },
  { t: 0.62, art: 'einschlag', x: 34, z: -118, gross: 1 },
  { t: 0.74, art: 'einschlag', x: -23, z: -82, gross: 1 },
  { t: 0.86, art: 'einschlag', x: -4, z: -46, gross: 1.55 },
  { t: 0.96, art: 'blitz', x: -16, z: -135, gross: 1.1 },
];

export const BLITZE = EREIGNISSE.filter((e) => e.art === 'blitz'), EINSCHLAEGE = EREIGNISSE.filter((e) => e.art === 'einschlag');

/** Wann jede Rakete startet (als `t`), wie lange sie fliegt (als `t`), woher und wohin. Negative Starts: Beim ersten Bild hängt schon etwas am Himmel. */
export const RAKETEN: readonly (readonly [number, number, readonly [number, number, number], readonly [number, number, number]])[] = [
  [-0.32, 0.6, [-34, 2, -92], [-8, 38, -100]],
  [-0.18, 0.52, [46, 42, -96], [20, 3, -110]],
  [0.07, 0.48, [9, 4, -84], [36, 36, -90]],
  [0.18, 0.54, [-54, 40, -110], [-24, 3, -105]],
  [0.4, 0.48, [-16, 3, -74], [-30, 34, -84]],
  [0.56, 0.46, [24, 46, -100], [4, 3, -118]],
  [0.68, 0.4, [15, 3, -56], [-2, 34, -75]],
];

/** 0 ganz nah, 1 am Horizont. */
export const abstand = (x: number, z: number): number => Math.min(1, Math.hypot(x, z) / 140);
const seite = (x: number, z: number): number => Math.max(-1, Math.min(1, Math.atan2(x, -z) / 0.6));
/** So lange nach dem Licht trifft die Druckwelle das Dach, als `t`. */
export const verzug = (x: number, z: number): number => (0.07 + 0.22 * abstand(x, z)) / DAUER;

export interface Ton { t: number; art: 'start' | 'einschlag' | 'blitz' | 'druckwelle'; /** −1 links bis 1 rechts. */ seite: number; /** 0 nah bis 1 fern. */ abstand: number; staerke: number }
const ton = (t: number, art: Ton['art'], x: number, z: number, staerke: number): Ton => ({ t, art, seite: seite(x, z), abstand: abstand(x, z), staerke: Math.min(1, staerke) });
/** Alles, was man hören soll, nach der Zeit geordnet. Die Druckwelle liegt dort, wo die Kamera ruckt; nach dem letzten Bild fällt nichts mehr. */
export const TONLISTE: readonly Ton[] = [
  ...RAKETEN.filter(([ab]) => ab >= 0).map(([ab, , a]) => ton(ab, 'start', a[0], a[2], 0.5)),
  ...EREIGNISSE.map((e) => ton(e.t, e.art, e.x, e.z, e.gross / 1.55)),
  ...EINSCHLAEGE.map((e) => ton(e.t + verzug(e.x, e.z), 'druckwelle', e.x, e.z, (e.gross / 1.55) * (1 - 0.7 * abstand(e.x, e.z)))),
].filter((x) => x.t <= 1).sort((a, b) => a.t - b.t);

const ORANGE = [1.0, 0.46, 0.36] as const, VIOLETT = [0.46, 0.44, 1.0] as const;

export interface Licht {
  /** Farbe mal Stärke, was die ganze Szene gerade einfärbt. */
  farbe: [number, number, number];
  /** Richtung, aus der es kommt (von der Kamera aus). */
  von: [number, number, number];
}

/** Wie hell ein Aufleuchten `a` Sekunden nach seinem Beginn ist, 0 bis 1. Sanft: langsam an, lange aus, nie ganz so hell. */
export function huellkurve(a: number, sanft: boolean): number {
  if (a <= 0) return 0;
  const an = sanft ? 0.4 : 0.05, aus = sanft ? 0.75 : 0.26;
  if (a < an) { const s = a / an; return s * s * (3 - 2 * s) * (sanft ? 0.55 : 1); }
  return Math.exp(-(a - an) / aus) * (sanft ? 0.55 : 1);
}

export function licht(t: number, sanft = false): Licht {
  const s = klemme(t) * DAUER;
  const farbe: [number, number, number] = [0, 0, 0], von: [number, number, number] = [0, 0.3, -1];
  let staerkste = 0;
  for (const e of EREIGNISSE) {
    const h = huellkurve(s - e.t * DAUER, sanft) * Math.min(1.25, e.gross) * (e.art === 'blitz' ? 1 : 0.68), f = e.art === 'blitz' ? VIOLETT : ORANGE;
    for (let i = 0; i < 3; i++) farbe[i]! += f[i]! * h;
    if (h > staerkste) { staerkste = h; const l = Math.hypot(e.x, 30, e.z); von[0] = e.x / l; von[1] = 30 / l; von[2] = e.z / l; }
  }
  return { farbe, von };
}

const klemme = (x: number): number => Math.min(1, Math.max(0, x));

export interface Kamera { /** Wo das Auge ist. */ lage: P3; /** Der Punkt, auf den es schaut. */ blick: P3; /** Senkrechter Öffnungswinkel in Grad. */ oeffnung: number }

/** Wie aus der Hand: leichtes Schwanken, ein kurzer Ruck bei jedem Einschlag, langsamer Schwenk nach links. */
export function kamera(t: number, sanft = false): Kamera {
  const s = klemme(t) * DAUER, wie = sanft ? 0.35 : 1;
  let ruck = 0;
  for (const e of EINSCHLAEGE) {
    // Erst das Licht, dann der Stoß: später und schwächer, je weiter weg.
    const a = s - (e.t + verzug(e.x, e.z)) * DAUER, nah = 1 - abstand(e.x, e.z);
    if (a > 0) ruck += Math.sin(a * 38) * Math.exp(-a * 7) * e.gross * (0.3 + 2 * nah * nah);
  }
  const gier = 0.07 - 0.24 * klemme(t) + wie * (0.006 * Math.sin(s * 2.3) + 0.004 * Math.sin(s * 5.1 + 1));
  const neigung = 0.165 + wie * (0.005 * Math.sin(s * 3.1 + 2) + 0.003 * Math.sin(s * 6.7) + 0.009 * ruck);
  const lage = { x: ORT.x + wie * 0.05 * Math.sin(s * 1.7), y: ORT.y + 12.8 + wie * (0.04 * Math.sin(s * 2.9) + 0.05 * ruck), z: ORT.z };
  return { lage, blick: { x: lage.x + Math.sin(gier) * Math.cos(neigung) * 20, y: lage.y + Math.sin(neigung) * 20, z: lage.z - Math.cos(gier) * Math.cos(neigung) * 20 }, oeffnung: 62 };
}
