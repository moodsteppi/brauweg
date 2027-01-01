/**
 * Der Takt des Bodenblicks: wann es blitzt und einschlägt, wie hell es dann ist und wo die Kamera steht. Alles ist eine reine Funktion von `t` (0 bis 1),
 * ohne Gedächtnis und ohne Zufall, damit die Einstellung auch rückwärts laufen kann (die Zeit wird zurückgedreht).
 */
export interface P3 { x: number; y: number; z: number }

/** So lang ist die Einstellung in Sekunden. */
export const DAUER = 5;
/** Weit weg vom Haus: Was hier steht, sieht kein Blick aus dem Spiel zufällig. */
export const ORT: Readonly<P3> = { x: 900, y: 0, z: 900 };

export interface Ereignis { um: number; art: 'blitz' | 'einschlag'; /** Ort in der Kulisse, x nach rechts, −z in die Ferne. */ x: number; z: number; gross: number }
/** Sechs Aufleuchten in fünf Sekunden, nie mehr als drei in einer: Schnellere Wechsel können Anfälle auslösen. */
export const EREIGNISSE: readonly Ereignis[] = [
  { um: 0.45, art: 'einschlag', x: -30, z: -122, gross: 1 },
  { um: 1.15, art: 'blitz', x: 30, z: -130, gross: 1 },
  { um: 1.95, art: 'einschlag', x: 5, z: -68, gross: 1.25 },
  { um: 2.75, art: 'blitz', x: -58, z: -125, gross: 0.85 },
  { um: 3.55, art: 'einschlag', x: 27, z: -120, gross: 1.1 },
  { um: 4.4, art: 'blitz', x: -16, z: -135, gross: 1.1 },
];

export const BLITZE = EREIGNISSE.filter((e) => e.art === 'blitz'), EINSCHLAEGE = EREIGNISSE.filter((e) => e.art === 'einschlag');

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
    const h = huellkurve(s - e.um, sanft) * e.gross, f = e.art === 'blitz' ? VIOLETT : ORANGE;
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
  for (const e of EREIGNISSE) {
    // Der Stoß kommt etwas nach dem Licht; der nahe trifft härter.
    const a = s - e.um - 0.18;
    if (e.art === 'einschlag' && a > 0) ruck += Math.sin(a * 38) * Math.exp(-a * 7) * e.gross * (e.z > -80 ? 1.8 : 1);
  }
  const gier = 0.07 - 0.24 * klemme(t) + wie * (0.006 * Math.sin(s * 2.3) + 0.004 * Math.sin(s * 5.1 + 1));
  const neigung = 0.165 + wie * (0.005 * Math.sin(s * 3.1 + 2) + 0.003 * Math.sin(s * 6.7) + 0.009 * ruck);
  const lage = { x: ORT.x + wie * 0.05 * Math.sin(s * 1.7), y: ORT.y + 12.8 + wie * (0.04 * Math.sin(s * 2.9) + 0.05 * ruck), z: ORT.z };
  return { lage, blick: { x: lage.x + Math.sin(gier) * Math.cos(neigung) * 20, y: lage.y + Math.sin(neigung) * 20, z: lage.z - Math.cos(gier) * Math.cos(neigung) * 20 }, oeffnung: 62 };
}
