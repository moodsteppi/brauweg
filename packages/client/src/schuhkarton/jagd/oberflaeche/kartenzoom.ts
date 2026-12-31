/**
 * Hineinzoomen und Verschieben auf der Karte vor dem Spiel, als reine Rechnung: ohne DOM, ohne Uhr. Die Finger liest kartengriff.ts.
 *
 * Gemeint ist immer ein Stück Welt in Metern. Der gezeichnete Plan nimmt es als `viewBox`, die Kamera über der echten Welt (../kartenwelt.ts) schaut genau darauf, und die
 * Zeichen liegen in beiden Fällen in derselben Zeichnung. So steht alles an derselben Stelle, ganz gleich, was darunter zu sehen ist.
 */
/** Ein Rechteck am Boden: Ecke oben links, Breite und Tiefe in Metern. */
export interface Flaeche { x: number; z: number; b: number; t: number }
/** Der Kasten auf dem Bildschirm und eine Stelle darin, in CSS-Pixeln von oben links. */
export interface Kasten { b: number; h: number }
export interface Stelle { x: number; y: number }
/** Wohin man schaut: die Mitte in Metern, und wievielmal größer als ganz. */
export interface Kartenblick { x: number; z: number; zoom: number }

export const ZOOM = {
  /** So weit geht es hinein; bei 1 ist alles zu sehen. */
  bis: 6,
  /** Doppeltipp, und ab wann er schon wieder hinausführt. */
  doppelt: 2.8, wiederRaus: 1.2,
  /** Ein Druck auf + oder −, und so viel vom Kasten rückt eine Pfeiltaste weiter. */
  knopf: 1.6, schritt: 0.25,
  /** Je Bildpunkt am Mausrad und beim Kneifen auf dem Trackpad, das der Browser als Rad mit Strg meldet. */
  rad: 0.0025, kneifen: 0.012,
} as const;
/** Sekunden, in denen Doppeltipp, Knöpfe und Tasten ankommen. */
export const DAUER = 0.28;
/** Der Schwung nach dem Loslassen: wie schnell er vergeht (je Sekunde), und ab und bis zu welchem Tempo (Bildpunkte je Sekunde) es ihn gibt. */
const SCHWUNG = { reibung: 5, ab: 90, aus: 14, hoechstens: 3000, spur: 0.09 } as const;
/** So viel wachsen die Zeichen beim Hineinzoomen mit: 0 bliebe gleich groß, 1 wüchse mit dem Haus. Gezeichnet sind sie für `je` Bildpunkte je Meter; auf einer großen Karte stehen sie kleiner, dann ist mehr vom Haus zu sehen. */
const ZEICHEN = { waechst: 0.35, je: 5, von: 0.72, bis: 1 } as const;

const klemme = (w: number, von: number, bis: number): number => Math.max(von, Math.min(bis, w));

/** Das kleinste Rechteck um alle, mit `rand` ringsum. */
export function umAlle(felder: readonly { x0: number; x1: number; z0: number; z1: number }[], rand: number): Flaeche {
  const x = Math.min(...felder.map((f) => f.x0)) - rand, z = Math.min(...felder.map((f) => f.z0)) - rand;
  return { x, z, b: Math.max(...felder.map((f) => f.x1)) + rand - x, t: Math.max(...felder.map((f) => f.z1)) + rand - z };
}
export const ganz = (plan: Flaeche): Kartenblick => ({ x: plan.x + plan.b / 2, z: plan.z + plan.t / 2, zoom: 1 });
/** Bildpunkte je Meter. */
export const massstab = (plan: Flaeche, kasten: Kasten, zoom = 1): number => Math.min(kasten.b / plan.b, kasten.h / plan.t) * zoom;

/** Nie weiter als bis zur Kante. Passt der ganze Plan in eine Richtung hinein, steht er dort in der Mitte. */
export function begrenze({ x, z, zoom }: Kartenblick, plan: Flaeche, kasten: Kasten): Kartenblick {
  const nah = klemme(zoom, 1, ZOOM.bis), m = massstab(plan, kasten, nah);
  const laengs = (w: number, von: number, lang: number, sichtbar: number): number => (sichtbar >= lang ? von + lang / 2 : klemme(w, von + sichtbar / 2, von + lang - sichtbar / 2));
  return { x: laengs(x, plan.x, plan.b, kasten.b / m), z: laengs(z, plan.z, plan.t, kasten.h / m), zoom: nah };
}
/** Was gerade im Kasten zu sehen ist. */
export function ausschnitt({ x, z, zoom }: Kartenblick, plan: Flaeche, kasten: Kasten): Flaeche {
  const m = massstab(plan, kasten, zoom), b = kasten.b / m, t = kasten.h / m;
  return { x: x - b / 2, z: z - t / 2, b, t };
}
export function zurWelt(blick: Kartenblick, plan: Flaeche, kasten: Kasten, { x, y }: Stelle): { x: number; z: number } {
  const a = ausschnitt(blick, plan, kasten);
  return { x: a.x + (x / kasten.b) * a.b, z: a.z + (y / kasten.h) * a.t };
}

/** Was unter `von` lag, liegt danach unter `nach`, und alles ist `mal` so groß. Damit ist Verschieben, Kneifen und Zoomen um einen Punkt dieselbe Rechnung. */
export function ziehe(blick: Kartenblick, plan: Flaeche, kasten: Kasten, von: Stelle, nach: Stelle, mal = 1): Kartenblick {
  const w = zurWelt(blick, plan, kasten, von), zoom = klemme(blick.zoom * mal, 1, ZOOM.bis), m = massstab(plan, kasten, zoom);
  return begrenze({ x: w.x - (nach.x - kasten.b / 2) / m, z: w.z - (nach.y - kasten.h / 2) / m, zoom }, plan, kasten);
}
/** Hinein, dorthin, wo man tippt; ist man schon drin, wieder ganz hinaus. */
export const doppeltipp = (blick: Kartenblick, plan: Flaeche, kasten: Kasten, ort: Stelle): Kartenblick => (blick.zoom > ZOOM.wiederRaus ? ganz(plan) : ziehe(blick, plan, kasten, ort, ort, ZOOM.doppelt / blick.zoom));
/** Mausrad, Trackpad oder Kneifen auf dem Trackpad: Hinauf heißt näher. Ein einzelner Ruck geht höchstens gut doppelt so nah. */
export function radfaktor({ deltaY, deltaMode, ctrlKey }: Pick<WheelEvent, 'deltaY' | 'deltaMode' | 'ctrlKey'>): number {
  const punkte = klemme(deltaY * (deltaMode === 1 ? 33 : deltaMode === 2 ? 300 : 1), -300, 300);
  return Math.exp(-punkte * (ctrlKey ? ZOOM.kneifen : ZOOM.rad));
}

/** Auf dem Weg von einem Blick zum anderen, `f` von 0 bis 1. Der Punkt, um den gezoomt wird, bleibt dabei liegen: Die Mitte wandert mit dem Kehrwert des Zooms. */
export function zwischen(von: Kartenblick, nach: Kartenblick, f: number): Kartenblick {
  if (f >= 1) return nach;
  const s = 1 - (1 - Math.max(0, f)) ** 3, zoom = von.zoom * (nach.zoom / von.zoom) ** s, spanne = 1 / von.zoom - 1 / nach.zoom, weg = Math.abs(spanne) < 1e-6 ? s : (1 / von.zoom - 1 / zoom) / spanne;
  return { x: von.x + (nach.x - von.x) * weg, z: von.z + (nach.z - von.z) * weg, zoom };
}

/** Wo der Finger zuletzt war, `um` in Sekunden. */
export interface Spurpunkt extends Stelle { um: number }
/** Wie schnell er beim Loslassen war (Bildpunkte je Sekunde). Wer vorher stillhält, will keinen Schwung. */
export function schwungAus(spur: readonly Spurpunkt[], jetzt: number): Stelle | null {
  const da = spur.filter((p) => jetzt - p.um <= SCHWUNG.spur), a = da[0], b = da.at(-1);
  if (!a || !b || b.um - a.um < 0.008) return null;
  const x = (b.x - a.x) / (b.um - a.um), y = (b.y - a.y) / (b.um - a.um), tempo = Math.hypot(x, y), f = Math.min(1, SCHWUNG.hoechstens / tempo);
  return tempo < SCHWUNG.ab ? null : { x: x * f, y: y * f };
}
/** Ein Stück Nachlauf: wie weit es noch rutscht, und was danach vom Schwung übrig ist. */
export function gleite({ x, y }: Stelle, dt: number): { weg: Stelle; schwung: Stelle | null } {
  const bleibt = Math.exp(-SCHWUNG.reibung * dt), f = (1 - bleibt) / SCHWUNG.reibung;
  return { weg: { x: x * f, y: y * f }, schwung: Math.hypot(x, y) * bleibt < SCHWUNG.aus ? null : { x: x * bleibt, y: y * bleibt } };
}

/** Wievielmal so groß, wie es gezeichnet ist, ein Zeichen in der Welt steht. `je`: Bildpunkte je Meter, wenn alles zu sehen ist. */
export const zeichenmass = (zoom: number, je: number): number => klemme(ZEICHEN.je / je, ZEICHEN.von, ZEICHEN.bis) * zoom ** (ZEICHEN.waechst - 1);
