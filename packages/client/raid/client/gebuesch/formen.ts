// Was in den Büschen steckt: Blattformen, Arten und der Bauplan jeder Pflanze (Äste und Zweige als Liste von Bauteilen).
// Ein Bauteil ist ein ganzer Zweig mit zwölf Blättern oder ein Aststück. Der Shader (stoff.ts) baut daraus erst beim Zeichnen echte
// Blätter – so teilen sich alle Arten eine Geometrie, ein Programm und einen Zeichenaufruf, und die Blattform ist nur ein Zahlensatz.
// Die Bauteile stehen je Plan in zufälliger Reihenfolge: wer weiter weg steht, zeichnet nur den Anfang der Liste und dafür größere
// Blätter. So wird die Pflanze mit der Entfernung gleichmäßig sparsamer, ohne dass je eine Fassung gegen eine andere springt.

/** wie die zwölf Blätter am Zweig sitzen (Zahl steht auch in stoff.ts) */
const EINZELN = 0, GEFIEDERT = 1, KUPPEL = 2, RISPE = 3, BLUETE = 4, BEEREN = 5;

/** Farben linear (nicht sRGB): das Licht rechnet damit unverändert */
export interface Blattform {
  art: number; laenge: number; breite: number;
  /** Umriss u^a · (1−u)^b: kleines a = stumpfer Grund, kleines b = stumpfe Spitze */ a: number; b: number;
  zweig: number; /** erstes Blatt bei diesem Anteil des Zweigs */ ab: number; /** Winkel zum Zweig unten/oben */ winkel: [number, number];
  /** Drehung von Blatt zu Blatt */ dreh: number; /** zwei Blätter gegenüber */ paar?: boolean;
  /** Blatt biegt sich der Länge nach herab, Hälften klappen hoch */ bogen: number; falz: number;
  glanz: number; /** wie viel Licht durchkommt */ durch: number; stiel: number; /** Zweig hängt */ haengen: number; dicke: number;
  farbe: [number, number, number]; /** Austrieb an der Spitze, bei Blüten die Mitte */ jung: [number, number, number];
  /** Lage im Texturstapel: 0 Blatt mit Seitennerven, 1 glattes Blatt */ bild: number; /** Unterseite heller (0…1) */ unten: number;
}
const F = (f: Partial<Blattform>): Blattform => ({
  art: EINZELN, laenge: 0.08, breite: 0.045, a: 0.6, b: 0.8, zweig: 0.24, ab: 0.12, winkel: [1.25, 0.55], dreh: 2.4, bogen: 0.25, falz: 0.22,
  glanz: 0.12, durch: 0.7, stiel: 0.006, haengen: 0.12, dicke: 0.004, farbe: [0.1, 0.22, 0.04], jung: [0.2, 0.36, 0.06], bild: 0, unten: 0.25, ...f,
});

export const FORMEN = {
  hasel: F({ laenge: 0.1, breite: 0.088, a: 0.5, b: 0.62, zweig: 0.3, dreh: 3.0, winkel: [1.35, 0.7], bogen: 0.32, falz: 0.16, farbe: [0.085, 0.18, 0.04], jung: [0.16, 0.28, 0.06], durch: 0.85, stiel: 0.012 }),
  holunder: F({ art: GEFIEDERT, laenge: 0.115, breite: 0.052, a: 0.55, b: 0.9, zweig: 0.24, winkel: [0.95, 0.7], bogen: 0.35, falz: 0.2, haengen: 0.22, farbe: [0.07, 0.18, 0.038], jung: [0.13, 0.27, 0.05], glanz: 0.18 }),
  sommerflieder: F({ laenge: 0.17, breite: 0.036, a: 0.7, b: 1.25, zweig: 0.36, dreh: 1.57, paar: true, winkel: [1.15, 0.5], bogen: 0.5, falz: 0.3, haengen: 0.3, farbe: [0.105, 0.175, 0.072], jung: [0.17, 0.25, 0.1], unten: 0.5, durch: 0.4, bild: 1 }),
  lorbeer: F({ laenge: 0.135, breite: 0.056, a: 0.62, b: 0.72, zweig: 0.28, winkel: [1.05, 0.45], bogen: 0.22, falz: 0.28, glanz: 1, durch: 0.28, farbe: [0.028, 0.088, 0.024], jung: [0.095, 0.2, 0.035], bild: 1, dicke: 0.005, haengen: 0.04 }),
  rose: F({ art: GEFIEDERT, laenge: 0.056, breite: 0.036, a: 0.6, b: 0.75, zweig: 0.13, winkel: [1.1, 0.8], falz: 0.18, farbe: [0.085, 0.19, 0.045], jung: [0.2, 0.24, 0.06], haengen: 0.18, dicke: 0.0025 }),
  brombeere: F({ art: GEFIEDERT, laenge: 0.09, breite: 0.07, a: 0.55, b: 0.72, zweig: 0.17, winkel: [1.0, 0.8], falz: 0.2, farbe: [0.06, 0.155, 0.03], jung: [0.14, 0.22, 0.045], unten: 0.8, durch: 0.5, haengen: 0.2, dicke: 0.003 }),
  blasenspiere: F({ laenge: 0.075, breite: 0.066, a: 0.42, b: 0.6, zweig: 0.28, dreh: 2.4, winkel: [1.2, 0.6], falz: 0.2, farbe: [0.07, 0.026, 0.03], jung: [0.16, 0.045, 0.035], durch: 0.55, glanz: 0.25 }),
  buchs: F({ laenge: 0.04, breite: 0.026, a: 0.55, b: 0.55, zweig: 0.1, dreh: 1.57, paar: true, winkel: [1.0, 0.6], bogen: 0.1, falz: 0.15, glanz: 0.55, durch: 0.3, farbe: [0.044, 0.122, 0.028], jung: [0.11, 0.23, 0.04], bild: 1, dicke: 0.0025, haengen: 0 }),
  hainbuche: F({ laenge: 0.075, breite: 0.044, a: 0.55, b: 0.85, zweig: 0.18, dreh: 3.0, winkel: [1.25, 0.6], bogen: 0.25, falz: 0.22, farbe: [0.066, 0.162, 0.036], jung: [0.14, 0.27, 0.05], durch: 0.85, haengen: 0.05, dicke: 0.003 }),
  liguster: F({ laenge: 0.056, breite: 0.023, a: 0.6, b: 0.75, zweig: 0.17, dreh: 1.57, paar: true, winkel: [1.05, 0.5], bogen: 0.12, falz: 0.22, glanz: 0.5, durch: 0.4, farbe: [0.034, 0.1, 0.027], jung: [0.1, 0.21, 0.04], bild: 1, haengen: 0, dicke: 0.003 }),
  // Blüten und Früchte: dieselben zwölf Blattflächen, anders angeordnet
  dolde: F({ art: KUPPEL, laenge: 0.036, breite: 0.036, a: 0.35, b: 0.35, zweig: 0.13, bogen: 0.12, falz: 0.1, glanz: 0, durch: 0.7, haengen: 0, farbe: [0.62, 0.6, 0.44], jung: [0.7, 0.66, 0.4], bild: 1, unten: 0 }),
  holunderbeere: F({ art: BEEREN, laenge: 0.013, breite: 0.013, zweig: 0.12, haengen: 0.55, glanz: 1, durch: 0, farbe: [0.012, 0.006, 0.014], jung: [0.05, 0.008, 0.02], bild: 1, unten: 0, dicke: 0.003 }),
  rispe: F({ art: RISPE, laenge: 0.042, breite: 0.036, a: 0.4, b: 0.45, zweig: 0.25, haengen: 0.12, bogen: 0.5, falz: 0.1, glanz: 0, durch: 0.6, farbe: [0.3, 0.1, 0.46], jung: [0.42, 0.18, 0.6], bild: 1, unten: 0 }),
  rosenbluete: F({ art: BLUETE, laenge: 0.029, breite: 0.031, a: 0.62, b: 0.28, zweig: 0.07, bogen: -0.12, falz: 0.05, glanz: 0, durch: 0.8, haengen: 0, farbe: [0.72, 0.3, 0.38], jung: [0.75, 0.5, 0.06], bild: 1, unten: 0, dicke: 0.002 }),
  hagebutte: F({ art: BEEREN, laenge: 0.019, breite: 0.013, zweig: 0.09, haengen: 0.3, glanz: 1, durch: 0, farbe: [0.42, 0.03, 0.012], jung: [0.5, 0.09, 0.015], bild: 1, unten: 0, dicke: 0.002 }),
  brombeerbluete: F({ art: BLUETE, laenge: 0.019, breite: 0.017, a: 0.6, b: 0.4, zweig: 0.08, bogen: -0.05, falz: 0.05, glanz: 0, durch: 0.8, haengen: 0, farbe: [0.66, 0.6, 0.62], jung: [0.5, 0.52, 0.24], bild: 1, unten: 0, dicke: 0.002 }),
  brombeerfrucht: F({ art: BEEREN, laenge: 0.015, breite: 0.015, zweig: 0.07, haengen: 0.4, glanz: 1, durch: 0, farbe: [0.014, 0.006, 0.013], jung: [0.3, 0.02, 0.02], bild: 1, unten: 0, dicke: 0.002 }),
} satisfies Record<string, Blattform>;
type FormName = keyof typeof FORMEN;
const FORMNAMEN = Object.keys(FORMEN) as FormName[];
export const FORMZAHL = FORMNAMEN.length;
const nr = (f: FormName) => FORMNAMEN.indexOf(f);

/** sechs vec4 je Form für den Shader */
export function formWerte(): Float32Array {
  const w = new Float32Array(FORMZAHL * 24);
  FORMNAMEN.forEach((n, i) => {
    const f: Blattform = FORMEN[n], u = f.a / (f.a + f.b), hoch = Math.pow(u, f.a) * Math.pow(1 - u, f.b);
    // Stiel und Zweigdicke stecken in den Nachkommastellen von „paar“ und „art“ – ein vec4 weniger je Form
    w.set([f.laenge, f.breite / 2 / hoch, f.a, f.b, f.zweig, f.ab, f.winkel[0], f.winkel[1],
      f.dreh, (f.paar ? 1 : 0) + Math.min(0.49, f.stiel * 10), f.art + Math.min(0.49, f.dicke * 40), f.haengen,
      f.bogen, f.falz, f.glanz, f.durch, ...f.farbe, f.bild, ...f.jung, f.unten], i * 24);
  });
  return w;
}

/** Bauplan: Abschnitte in der Bauteil-Textur (je Bauteil vier Texel) */
export interface Plan {
  /** Zweige, sortiert nach Rang (fester Zufall) */ zweige: number; zweigZahl: number;
  /** lange Triebe, nur wo es zuwuchert */ wild: number; wildZahl: number;
  bluete: number; blueteZahl: number;
  /** Äste und Kern */ holz: number; holzZahl: number; wildholz: number; wildholzZahl: number;
  hoehe: number; radius: number;
}
type V = [number, number, number];
interface Zweig { p: V; d: V; n: V; gr: number; form: number; ao: number; rang: number }
interface Holz { a: V; b: V; c: V; r0: number; r1: number; rang: number; /** 0 Ast, 1 Laubkern, 2 Heckenkern */ art: number; ao: number; form: number }

export const ZEILE = 64; // Bauteile je Texturzeile

/** alle Baupläne in einer Liste von Texeln */
class Lager {
  daten: number[] = [];
  get zahl() { return this.daten.length / 16; }
  zweig(z: Zweig, klasse: number, keim: number) {
    this.daten.push(z.p[0], z.p[1], z.p[2], z.gr, z.d[0], z.d[1], z.d[2], keim * 6.283, z.form, z.ao, z.rang + klasse, keim, z.n[0], z.n[1], z.n[2], 0);
  }
  holz(h: Holz, klasse: number, keim: number) { this.daten.push(...h.a, h.r0, ...h.b, h.r1, ...h.c, h.rang + klasse, h.art, h.ao, h.form, keim); }
}

const wuerfel = (s: number) => () => ((s = (s * 16807) % 2147483647) / 2147483647);
const lang = (v: V) => Math.hypot(v[0], v[1], v[2]) || 1;
const norm = (v: V): V => { const l = lang(v); return [v[0] / l, v[1] / l, v[2] / l]; };
const biege = (a: V, b: V, c: V, t: number): V => { const s = 1 - t, p = s * s, q = 2 * s * t, r = t * t; return [p * a[0] + q * b[0] + r * c[0], p * a[1] + q * b[1] + r * c[1], p * a[2] + q * b[2] + r * c[2]]; };
const tangente = (a: V, b: V, c: V, t: number): V => { const s = 1 - t; return norm([s * (b[0] - a[0]) + t * (c[0] - b[0]), s * (b[1] - a[1]) + t * (c[1] - b[1]), s * (b[2] - a[2]) + t * (c[2] - b[2])]); };
/** mischen und den Rang eintragen */
const mischen = <T extends { rang: number }>(q: T[], z: () => number): T[] => {
  const m = q.map((v) => [z(), v] as const).sort((a, b) => a[0] - b[0]).map((v) => v[1]);
  m.forEach((v, i) => { v.rang = (i + 0.5) / m.length; });
  return m;
};

/** Wuchs einer Art */
interface Wuchs {
  form: FormName; hoehe: number; radius: number;
  staemme: number; /** Radius der Stelle, aus der die Stämme kommen */ fuss: number; /** 0 senkrecht … 1 weit auseinander */ auslage: number;
  /** Äste biegen sich wieder herab */ ueberhang: number; seiten: number; /** unterster Seitenast (Anteil am Stamm) */ tief: number; zweige: number; /** Höhe, unter der kaum Laub sitzt (Anteil) */ kahl: number;
  /** Umriss: Radius (0…1) über der Höhe (0…1) */ umriss(h: number): number;
  /** dichter Kern (0 = man sieht hinein) */ kern: number; /** Zweige auf dem Umriss statt an den Ästen (Formschnitt) */ geschnitten?: boolean; stammDicke: number; bluete?: { form: FormName; zahl: number; gr: number }[];
}
const kugel = (h: number) => Math.sqrt(Math.max(0, 1 - (h * 2 - 1) ** 2)), huegel = (h: number) => Math.sqrt(Math.max(0, 1 - h * h));
const vase = (h: number) => (0.45 + 0.55 * Math.pow(h, 0.75)) * Math.sqrt(Math.max(0, 1 - Math.pow(h, 5)));

export type Strauchart = 'hasel' | 'holunder' | 'sommerflieder' | 'lorbeer' | 'rose' | 'brombeere' | 'blasenspiere' | 'buchs';
export const STRAEUCHER: Record<Strauchart, Wuchs> = {
  hasel: { form: 'hasel', hoehe: 2.5, radius: 1.25, staemme: 9, fuss: 0.16, auslage: 0.75, ueberhang: 0.12, seiten: 6, tief: 0.2, zweige: 235, kahl: 0.1, umriss: vase, kern: 0, stammDicke: 0.02 },
  holunder: { form: 'holunder', hoehe: 2.4, radius: 1.3, staemme: 6, fuss: 0.14, auslage: 0.85, ueberhang: 0.3, seiten: 7, tief: 0.22, zweige: 250, kahl: 0.1, umriss: vase, kern: 0, stammDicke: 0.028, bluete: [{ form: 'dolde', zahl: 26, gr: 1 }, { form: 'holunderbeere', zahl: 16, gr: 1 }] },
  sommerflieder: { form: 'sommerflieder', hoehe: 2.1, radius: 1.25, staemme: 9, fuss: 0.12, auslage: 0.95, ueberhang: 0.35, seiten: 5, tief: 0.18, zweige: 190, kahl: 0.06, umriss: vase, kern: 0, stammDicke: 0.015, bluete: [{ form: 'rispe', zahl: 24, gr: 1 }] },
  lorbeer: { form: 'lorbeer', hoehe: 1.6, radius: 1.0, staemme: 11, fuss: 0.3, auslage: 0.7, ueberhang: 0.0, seiten: 7, tief: 0.03, zweige: 260, kahl: 0.02, umriss: (h) => Math.pow(kugel(0.3 + h * 0.7), 0.7), kern: 0.46, stammDicke: 0.014 },
  rose: { form: 'rose', hoehe: 1.55, radius: 1.35, staemme: 13, fuss: 0.18, auslage: 1.05, ueberhang: 0.75, seiten: 4, tief: 0.1, zweige: 270, kahl: 0.04, umriss: (h) => Math.sqrt(Math.max(0, 1 - Math.pow(h, 3))), kern: 0, stammDicke: 0.009, bluete: [{ form: 'rosenbluete', zahl: 30, gr: 1 }, { form: 'hagebutte', zahl: 20, gr: 1 }] },
  brombeere: { form: 'brombeere', hoehe: 1.05, radius: 1.5, staemme: 15, fuss: 0.3, auslage: 1.0, ueberhang: 1, seiten: 5, tief: 0.12, zweige: 290, kahl: 0, umriss: huegel, kern: 0, stammDicke: 0.008, bluete: [{ form: 'brombeerbluete', zahl: 18, gr: 1 }, { form: 'brombeerfrucht', zahl: 22, gr: 1 }] },
  blasenspiere: { form: 'blasenspiere', hoehe: 1.75, radius: 1.05, staemme: 12, fuss: 0.16, auslage: 0.8, ueberhang: 0.3, seiten: 5, tief: 0.12, zweige: 230, kahl: 0.05, umriss: vase, kern: 0, stammDicke: 0.012 },
  buchs: { form: 'buchs', hoehe: 0.95, radius: 0.55, staemme: 5, fuss: 0.08, auslage: 0.5, ueberhang: 0, seiten: 4, tief: 0.2, zweige: 560, kahl: 0, umriss: (h) => Math.pow(kugel(0.12 + h * 0.88), 0.85), kern: 0.72, stammDicke: 0.012, geschnitten: true },
};
export const SORTEN = Object.keys(STRAEUCHER) as Strauchart[];
export type Heckenart = 'hainbuche' | 'liguster' | 'lorbeer';
export const HECKEN: Heckenart[] = ['hainbuche', 'liguster', 'lorbeer'];

/** Verdeckung je Zweig: wie viel Laub liegt in zehn Richtungen bis zum freien Himmel davor? (0 dunkel … 1 frei) */
function verdecken(z: Zweig[], weite: number, dichte: number) {
  const n = z.length, X = new Float32Array(n), Y = new Float32Array(n), Z = new Float32Array(n), w2 = weite * weite;
  z.forEach((q, i) => { X[i] = q.p[0] + q.d[0] * 0.08; Y[i] = q.p[1] + q.d[1] * 0.08; Z[i] = q.p[2] + q.d[2] * 0.08; });
  const summe = new Float32Array(n);
  for (let k = 0; k < 10; k++) {
    const ry = 1 - (k + 0.5) * 0.13, r = Math.sqrt(1 - ry * ry), rx = Math.cos(k * 2.4) * r, rz = Math.sin(k * 2.4) * r;
    for (let i = 0; i < n; i++) {
      let davor = 0;
      const ax = X[i], ay = Y[i], az = Z[i];
      for (let j = 0; j < n; j++) {
        const dx = X[j] - ax, dy = Y[j] - ay, dz = Z[j] - az, t = dx * rx + dy * ry + dz * rz;
        if (t > 0.05 && dx * dx + dy * dy + dz * dz - t * t < w2) davor++;
      }
      summe[i] += Math.exp(-davor * dichte);
    }
  }
  for (let i = 0; i < n; i++) z[i].ao = Math.min(1, 0.1 + (summe[i] / 10) * 1.25);
}

function strauchPlan(l: Lager, art: Strauchart, keim: number): Plan {
  const w = STRAEUCHER[art], z = wuerfel(keim * 7919 + 17), form = nr(w.form), zweig = FORMEN[w.form].zweig;
  const zweige: Zweig[] = [], holz: Holz[] = [], strecken: { a: V; b: V; c: V; ab: number; g: number; l: number }[] = [];
  const grenze = (p: V): V => { // in den Umriss holen, der Umriss selbst ist unregelmäßig
    const h = Math.min(1, Math.max(0.02, p[1] / w.hoehe)), wi = Math.atan2(p[2], p[0]);
    const r = Math.hypot(p[0], p[2]), max = w.radius * w.umriss(h) * (0.86 + 0.16 * Math.sin(wi * 3 + keim) + 0.1 * Math.sin(wi * 5 - keim * 2 + h * 4));
    return r > max ? [p[0] * (max / r), Math.min(p[1], w.hoehe), p[2] * (max / r)] : [p[0], Math.min(p[1], w.hoehe * 1.04), p[2]];
  };
  const strecke = (a: V, b: V, c: V, ab: number, g: number) => strecken.push({ a, b, c, ab, g, l: g * lang([c[0] - a[0], c[1] - a[1], c[2] - a[2]]) });
  for (let s = 0; s < w.staemme; s++) {
    const wi = s * 2.4 + z() * 0.9, mitte = s < w.staemme * 0.3 ? 0.25 : 0.55 + z() * 0.45, aus = w.auslage * mitte;
    const c = Math.cos(wi), sn = Math.sin(wi), a: V = [c * w.fuss * (0.3 + z()), -0.04, sn * w.fuss * (0.3 + z())];
    const hoch = w.hoehe * (0.78 + z() * 0.24) * (1 - w.ueberhang * 0.75 * mitte), r = w.radius * aus * (0.85 + z() * 0.25);
    const roh: V = [c * r, Math.max(0.08, hoch), sn * r], e = w.ueberhang > 0.5 ? roh : grenze(roh), q = 0.3 + w.ueberhang * 0.35;
    const b: V = [a[0] + (e[0] - a[0]) * q, Math.max(hoch * 0.62, w.hoehe * (0.6 + w.ueberhang * 0.72) * (0.85 + z() * 0.2)), a[2] + (e[2] - a[2]) * q];
    holz.push({ a, b, c: e, r0: w.stammDicke * (0.8 + z() * 0.5), r1: w.stammDicke * 0.28, rang: z() * 0.5, art: 0, ao: 0.55, form });
    strecke(a, b, e, 0.45, 0.55);
    for (let k = 0; k < w.seiten; k++) {
      const t = w.tief + ((k + z() * 0.8) / w.seiten) * (0.92 - w.tief), p = biege(a, b, e, t), tg = tangente(a, b, e, t), w2 = wi + (z() - 0.5) * 3.6;
      const lg = w.radius * (0.62 - t * 0.28) * (0.7 + z() * 0.5), dir = norm([Math.cos(w2) + tg[0] * 0.6, 0.35 + tg[1] * 0.55 - w.ueberhang * 0.25, Math.sin(w2) + tg[2] * 0.6]);
      const ee = grenze([p[0] + dir[0] * lg, Math.max(0.06, p[1] + dir[1] * lg - w.ueberhang * lg * 0.35), p[2] + dir[2] * lg]);
      const bb: V = [p[0] + (ee[0] - p[0]) * 0.5, p[1] + (ee[1] - p[1]) * 0.5 + lg * (0.08 + w.ueberhang * 0.2), p[2] + (ee[2] - p[2]) * 0.5];
      holz.push({ a: p, b: bb, c: ee, r0: w.stammDicke * (0.55 - t * 0.25), r1: w.stammDicke * 0.16, rang: 0.35 + z() * 0.65, art: 0, ao: 0.62, form });
      strecke(p, bb, ee, 0.3, 1);
    }
  }
  const summe = strecken.reduce((q, s) => q + s.l, 0), my = w.hoehe * 0.42;
  if (w.geschnitten) for (let k = 0; k < w.zweige; k++) {
    const tief = k % 5 === 4 ? 0.8 : k % 5 === 3 ? 0.4 : 0, h = 1 - Math.pow((k + 0.5) / w.zweige, 0.8) * 0.97, wi = k * 2.39996, no = norm([Math.cos(wi), (h - 0.45) * 2.1, Math.sin(wi)]);
    const r = w.radius * w.umriss(h) * (h > 0.97 ? Math.sqrt(z()) : 1), p: V = [Math.cos(wi) * r, w.hoehe * h, Math.sin(wi) * r], zur = zweig * 0.75 + tief * 0.07;
    zweige.push({ p: [p[0] - no[0] * zur, p[1] - no[1] * zur, p[2] - no[2] * zur], d: norm([no[0] + (z() - 0.5) * 1.3, no[1] + 0.35 + (z() - 0.5) * 0.8, no[2] + (z() - 0.5) * 1.3]), n: no, gr: 0.85 + z() * 0.4, form, ao: (1 - tief * 0.55) * (0.55 + 0.45 * Math.min(1, h * 2.2)), rang: 0 });
  }
  else for (const s of strecken) {
    const n = Math.max(1, Math.round((w.zweige * s.l) / summe));
    for (let k = 0; k < n; k++) {
      const spitze = k === 0, t = spitze ? 0.97 : s.ab + (1 - s.ab) * ((k + z() * 0.7) / n), p = biege(s.a, s.b, s.c, t), tg = tangente(s.a, s.b, s.c, t);
      if (p[1] < w.hoehe * w.kahl * (0.6 + z())) continue;
      const wi = z() * 6.283, aus = norm([p[0], (p[1] - my) * 0.8, p[2]]), quer = spitze ? 0.25 : 1;
      const d = norm([tg[0] * 0.55 + (Math.cos(wi) * 0.75 + aus[0] * 0.6) * quer, tg[1] * 0.55 + (0.28 + z() * 0.35 + aus[1] * 0.3) * quer, tg[2] * 0.55 + (Math.sin(wi) * 0.75 + aus[2] * 0.6) * quer]);
      const nah = lang([p[0], (p[1] - my) * 1.1, p[2]]) / w.radius;
      const no = norm([p[0] + d[0] * zweig, (p[1] - my) * 0.9 + 0.12 + d[1] * zweig, p[2] + d[2] * zweig]);
      // Kernblätter: innen etwas größer, dort ist es dunkel genug, dass man die Größe nicht sieht
      zweige.push({ p, d, n: no, gr: (0.8 + z() * 0.4) * (nah < 0.45 ? 1.35 : 1), form, ao: 1, rang: 0 });
    }
  }
  if (!w.geschnitten) verdecken(zweige, 0.17, w.kern ? 0.5 : 0.3);
  const plan = { hoehe: w.hoehe, radius: w.radius } as Plan;
  plan.zweige = l.zahl; for (const q of mischen(zweige, z)) l.zweig(q, 0, z()); plan.zweigZahl = l.zahl - plan.zweige;
  // lange Triebe weit über den Umriss hinaus (verwildert)
  const triebe: Zweig[] = [], wildholz: Holz[] = [], zahl = w.geschnitten ? 0 : 9;
  for (let k = 0; k < zahl; k++) {
    const wi = k * 2.4 + z(), c = Math.cos(wi), sn = Math.sin(wi), rang = (k + 0.5) / zahl, h0 = w.hoehe * (0.45 + z() * 0.3), r0 = w.radius * 0.3, hoch = 0.55 + z() * 0.75, weit = 0.35 + z() * 0.75;
    const a: V = [c * r0, h0, sn * r0], b: V = [c * (r0 + weit * 0.35), w.hoehe + hoch, sn * (r0 + weit * 0.35)], e: V = [c * (r0 + weit * 1.5), w.hoehe + hoch * (0.75 - w.ueberhang * 0.9), sn * (r0 + weit * 1.5)];
    wildholz.push({ a, b, c: e, r0: w.stammDicke * 0.6, r1: w.stammDicke * 0.14, rang, art: 0, ao: 0.85, form });
    for (let q = 0; q < 7; q++) {
      const t = 0.42 + (q / 6) * 0.56, p = biege(a, b, e, t), tg = tangente(a, b, e, t), v = q * 2.4 + z();
      triebe.push({ p, d: norm([tg[0] * 0.8 + Math.cos(v) * 0.6, tg[1] * 0.8 + 0.3, tg[2] * 0.8 + Math.sin(v) * 0.6]), n: norm([c * 0.5 + Math.cos(v) * 0.4, 0.8, sn * 0.5 + Math.sin(v) * 0.4]), gr: 0.95 - q * 0.05, form, ao: 0.95, rang });
    }
  }
  plan.wild = l.zahl; for (const q of triebe) l.zweig(q, 2, z()); plan.wildZahl = l.zahl - plan.wild;
  // Blüten und Früchte sitzen außen an hellen Zweigen
  const aussen = zweige.filter((q) => q.ao > 0.6 && q.p[1] > w.hoehe * 0.35), bl: Zweig[] = [], sorten = w.bluete ?? [], welche = sorten[keim % 3 === 2 ? sorten.length - 1 : 0];
  if (welche) for (let k = 0; k < welche.zahl && aussen.length; k++) {
    const q = aussen[Math.floor(z() * aussen.length)], zw = zweig * q.gr, offen = welche.form === 'dolde' || welche.form === 'rosenbluete' || welche.form === 'brombeerbluete';
    bl.push({ ...q, p: [q.p[0] + q.d[0] * zw * 0.75, q.p[1] + q.d[1] * zw * 0.75 + 0.02, q.p[2] + q.d[2] * zw * 0.75], form: nr(welche.form), gr: welche.gr * (0.8 + z() * 0.4), ao: 1,
      d: norm(welche.form === 'dolde' ? [q.d[0] * 0.3 + q.n[0] * 0.35, 1, q.d[2] * 0.3 + q.n[2] * 0.35] : [q.d[0] + q.n[0] * 0.5, q.d[1] + (offen ? 0.4 : 0.25), q.d[2] + q.n[2] * 0.5]) });
  }
  plan.bluete = l.zahl; for (const q of mischen(bl, z)) l.zweig(q, 4, z()); plan.blueteZahl = l.zahl - plan.bluete;
  if (w.kern) holz.push({ a: [0, w.hoehe * (w.geschnitten ? 0.05 : 0.12), 0], b: [0, w.hoehe * 0.5, 0], c: [0, w.hoehe * (0.3 + w.kern * 0.75), 0], r0: w.radius * w.kern, r1: w.radius * w.kern, rang: 0, art: 1, ao: 0.3, form });
  holz.sort((a, b) => a.rang - b.rang);
  plan.holz = l.zahl; for (const q of holz) l.holz(q, 0, z()); plan.holzZahl = l.zahl - plan.holz;
  plan.wildholz = l.zahl; for (const q of wildholz) l.holz(q, 2, z()); plan.wildholzZahl = l.zahl - plan.wildholz;
  return plan;
}

/** Schnitthecke: ein Meter. x = Anteil am Abschnitt, y = Anteil der Höhe (über 1: Meter darüber), z = quer in m (halbe Breite 0,4).
 *  Zweige dürfen über das Ende hinausragen – der nächste Abschnitt übernimmt dort, deshalb sieht man keine Kachelgrenze. */
function heckenPlan(l: Lager, art: Heckenart, keim: number, ende: boolean): Plan {
  const z = wuerfel(keim * 104729 + 5), form = nr(art), dichte = art === 'lorbeer' ? 0.62 : art === 'liguster' ? 1.25 : 1, zweig = FORMEN[art].zweig;
  const zweige: Zweig[] = [], holz: Holz[] = [], triebe: Zweig[] = [], wildholz: Holz[] = [];
  const setz = (p: V, n: V, tief: number) => {
    // tief: 0 Schnittfläche … 1 innen. Zweige zeigen nach außen und oben, die äußersten enden an der Schnittfläche
    const d = norm([n[0] * 0.75 + (z() - 0.5) * 1.5, n[1] * 0.75 + 0.35 + (z() - 0.5) * 0.9, n[2] * 0.75 + (z() - 0.5) * 1.5]);
    const zur = zweig * 0.55 + tief * 0.13; // so weit hinter der Fläche setzt der Zweig an
    const licht = 1 - tief * 0.62, unten = n[1] > 0.5 ? 1 : 0.62 + 0.38 * Math.min(1, p[1] * 1.6);
    zweige.push({ p: [p[0] - n[0] * zur, p[1] - (n[1] * zur) / 1.25, p[2] - n[2] * zur], d, n: norm([n[0] + (z() - 0.5) * 0.35, n[1] + 0.25, n[2] + (z() - 0.5) * 0.35]), gr: 0.82 + z() * 0.4, form, ao: licht * unten, rang: 0 });
  };
  const lagen = [[0, 0.62], [0.55, 0.26], [1, 0.12]] as const;
  if (!ende) {
    for (const seite of [-1, 1]) for (const [tief, teil] of lagen) { // eine Seite: 1 m × 1,25 m
      const nx = Math.round(13 * Math.sqrt(teil * dichte)), ny = Math.round(9 * Math.sqrt(teil * dichte));
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
        const h = 0.09 + ((j + z()) / ny) * 0.9, rund = Math.max(0, h - 0.86) / 0.14;
        setz([(i + z()) / nx, h, seite * (0.4 - rund * rund * 0.07)], norm([0, rund * 0.8, seite]), tief);
      }
    }
    for (const [tief, teil] of lagen) {
      const nx = Math.round(12 * Math.sqrt(teil * dichte)), nz = Math.round(9 * Math.sqrt(teil * dichte));
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) setz([(i + z()) / nx, 1, (((j + z()) / nz) * 2 - 1) * 0.36], [0, 1, 0], tief);
    }
    holz.push({ a: [0, 0, 0], b: [0.5, 0, 0], c: [1, 0, 0], r0: 1, r1: 1, rang: 0, art: 2, ao: 0.4, form });
    // Stämmchen: unten schaut man zwischen Boden und Laub hindurch
    for (let k = 0; k < 4; k++) { const s = (k + z()) / 4, q = (z() - 0.5) * 0.35, o = (z() - 0.5) * 0.3; holz.push({ a: [s, -0.03, q * 0.4], b: [s + o * 0.3, 0.12, q * 0.6], c: [s + o, 0.42, q * 1.4], r0: 0.013 + z() * 0.012, r1: 0.006, rang: 0.2 + z() * 0.6, art: 0, ao: 0.4, form }); }
  } else {
    // Kopfende: halbrunde Kappe, x in m über das Ende hinaus
    for (const [tief, teil] of lagen) {
      const nw = Math.round(21 * Math.sqrt(teil * dichte)), ny = Math.round(12 * Math.sqrt(teil * dichte));
      for (let i = 0; i < nw; i++) for (let j = 0; j < ny; j++) {
        const w = ((i + z()) / nw - 0.5) * Math.PI, h = 0.09 + ((j + z()) / ny) * 0.9, rund = Math.max(0, h - 0.84) / 0.16;
        setz([Math.cos(w) * 0.27 * (1 - rund * 0.3), h, Math.sin(w) * 0.4 * (1 - rund * 0.2)], norm([Math.cos(w), rund, Math.sin(w)]), tief);
      }
      const no = Math.round(16 * teil * dichte); for (let i = 0; i < no; i++) { const w = (z() - 0.5) * Math.PI, r = Math.sqrt(z()) * 0.85; setz([Math.cos(w) * 0.27 * r, 1, Math.sin(w) * 0.4 * r], [0, 1, 0], tief); }
    }
    holz.push({ a: [-0.02, 0, 0], b: [0.05, 0, 0], c: [0.1, 0, 0], r0: 1, r1: 0.55, rang: 0, art: 2, ao: 0.4, form });
  }
  // Laub im Innern, dunkel und groß: füllt die Hecke aus der Nähe, wo der glatte Kern verschwindet (stoff.ts). Steht hinten in der
  // Liste und fällt deshalb schon ab wenigen Metern als Erstes weg
  const innen: Zweig[] = [], drin = Math.round((ende ? 16 : 84) * Math.sqrt(dichte));
  for (let i = 0; i < drin; i++) {
    const w = z() * 6.283, d = norm([Math.cos(w), (z() - 0.35) * 1.2, Math.sin(w)]), h = 0.14 + ((i + z()) / drin) * 0.72;
    innen.push({ p: ende ? [z() * 0.12, h, (z() - 0.5) * 0.4] : [z(), h, (z() - 0.5) * 0.42], d, n: norm([d[0] * 0.4, 0.6, d[2] * 0.4 + (z() - 0.5)]), gr: 1.1 + z() * 0.45, form, ao: 0.2 + z() * 0.16, rang: 0 });
  }
  // verwildert: lange Triebe aus der Oberkante und aus der Seite
  const zahl = ende ? 3 : 8;
  for (let k = 0; k < zahl; k++) {
    const rang = (k + 0.5) / zahl, oben = k % 3 !== 2, seite = z() < 0.5 ? -1 : 1, s = ende ? z() * 0.15 : (k * 0.618 + z() * 0.3) % 1, hoch = 0.3 + z() * z() * 0.9, neig = (z() - 0.5) * 0.7;
    const a: V = oben ? [s, 0.8, (z() - 0.5) * 0.5] : [s, 0.4 + z() * 0.4, seite * 0.25];
    const b: V = oben ? [s + neig * 0.25, 1 + hoch * 0.65, a[2] + (z() - 0.5) * 0.25] : [s + neig * 0.3, a[1] + 0.35, seite * 0.62];
    const c: V = oben ? [s + neig, 1 + hoch * (0.85 + z() * 0.25), a[2] + (z() - 0.5) * 0.8] : [s + neig * 0.8, a[1] + 0.12, seite * (0.72 + z() * 0.25)];
    wildholz.push({ a, b, c, r0: 0.006, r1: 0.002, rang, art: 0, ao: 0.85, form });
    const n = oben ? Math.round(4 + hoch * 5) : 4;
    for (let q = 0; q < n; q++) {
      const t = 0.35 + (q / (n - 1)) * 0.63, p = biege(a, b, c, t), v = q * 2.4 + z(), tg = tangente(a, b, c, t);
      triebe.push({ p, d: norm([tg[0] * 0.8 + Math.cos(v) * 0.6, tg[1] * 0.9 + 0.25, tg[2] * 0.8 + Math.sin(v) * 0.6]), n: norm([Math.cos(v) * 0.4, 0.8, Math.sin(v) * 0.4 + (oben ? 0 : seite * 0.8)]), gr: 1.05 - (q / n) * 0.35, form, ao: 0.95, rang });
    }
  }
  const plan = { hoehe: 1.25, radius: 0.75 } as Plan;
  plan.zweige = l.zahl; { const alle = [...mischen(zweige, z), ...innen]; alle.forEach((q, i) => { q.rang = (i + 0.5) / alle.length; l.zweig(q, 0, z()); }); } plan.zweigZahl = l.zahl - plan.zweige;
  plan.wild = l.zahl; for (const q of triebe) l.zweig(q, 2, z()); plan.wildZahl = l.zahl - plan.wild;
  plan.bluete = l.zahl; plan.blueteZahl = 0;
  plan.holz = l.zahl; for (const q of holz) l.holz(q, 0, z()); plan.holzZahl = l.zahl - plan.holz;
  plan.wildholz = l.zahl; for (const q of wildholz) l.holz(q, 2, z()); plan.wildholzZahl = l.zahl - plan.wildholz;
  return plan;
}

export interface Bauplaene { texel: Float32Array; zeilen: number; strauch: Record<Strauchart, Plan[]>; hecke: Record<Heckenart, Plan[]>; ende: Record<Heckenart, Plan[]> }

/** alle Pläne einmal beim Laden (fassungen je Art) */
export function bauplaene(fassungen: number): Bauplaene {
  const l = new Lager(), strauch = {} as Bauplaene['strauch'], hecke = {} as Bauplaene['hecke'], ende = {} as Bauplaene['ende'];
  for (const a of SORTEN) strauch[a] = Array.from({ length: fassungen }, (_, i) => strauchPlan(l, a, i + 1));
  for (const a of HECKEN) { hecke[a] = Array.from({ length: fassungen }, (_, i) => heckenPlan(l, a, i + 1, false)); ende[a] = [heckenPlan(l, a, 9, true)]; }
  const zeilen = Math.ceil(l.zahl / ZEILE), texel = new Float32Array(ZEILE * 16 * zeilen); texel.set(l.daten);
  return { texel, zeilen, strauch, hecke, ende };
}
