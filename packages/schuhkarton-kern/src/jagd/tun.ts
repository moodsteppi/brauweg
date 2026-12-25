/**
 * Was ein Druck auf „Tun“ bewirkt, für den Kern und für das Gerät.
 *
 * Zuerst die einzelnen Prüfungen: Die Regelteile (wertung, glas, bauen, klappen, automat, lager) entscheiden in handeln() mit
 * genau diesen. Am Ende wirkungVonTun(): dieselben Prüfungen in der Reihenfolge von HANDELN aus runde.ts. Damit beschriftet das
 * Gerät den Knopf. Ob Vorhersage und Wirkung zusammenpassen, prüfen jagd-tun.test.ts hier und tun.test.ts im Client an echten
 * Runden.
 *
 * Alles hier rechnet nur, nichts wird geschrieben oder gemeldet; Welt und Sicht passen beide darauf. Wer gar nicht drücken darf
 * (in der Hand, im Glas, benommen, schon draußen), den weisen runde.ts und die Regelteile vorher ab.
 */
import { AUTOMAT, GLASMASS, KLAPPEN, SIMS, grundriss, liegtUeber } from './arena.js';
import { fehlendeTeile } from './bauwerke.js';
import type { Baustelle, GlasNr, GrossTeil, Klappe, KleinTeil, Punkt, Punkt3, TeilArt } from './typen.js';
import { AUTOMATWERTE, BAUEN, GLASWERTE, KLAPPE, TEIL, istGross } from './werte.js';

/** Gegen die Rundung aufgelaufener Schritte. */
const EPS = 1e-9;

export interface Stehend extends Punkt3 { amBoden: boolean }
export interface Tragend { haende: GrossTeil | null; tasche: readonly KleinTeil[] }
/** Eine Baustelle, soweit es hier darauf ankommt. */
export type Offen = Pick<Baustelle, 'id' | 'art' | 'ort' | 'drin'>;
export interface Lose extends Punkt3 { art: TeilArt; liegt: boolean }

const weit = (a: Punkt, b: Punkt): number => Math.hypot(a.x - b.x, a.z - b.z);
const nahe = (a: Punkt3, b: Punkt3, reichweite: number): boolean => weit(a, b) <= reichweite && Math.abs(a.y - b.y) <= TEIL.reichweiteHoehe;

// ---------------------------------------------------------------- Die einzelnen Prüfungen

/** Die Höhe allein genügt nicht: Im Ballonkorb und am Ende der Rampe steht man so hoch wie der Sims, aber noch davor. */
export const aufSims = (f: Stehend): boolean => f.amBoden && SIMS.some((s) => Math.abs(s.y - f.y) < 1e-3 && liegtUeber(s, f.x, f.z));

/** Auch von oben auf dem Deckel; auf den Stegen darüber ist man zu hoch. */
export const reichtAnsGlas = (f: Stehend, g: Punkt): boolean =>
  f.amBoden && f.y <= GLASMASS.hoehe + EPS && weit(f, g) - GLASMASS.radius <= GLASWERTE.reichweite;

/** Wie viel Tippen von innen noch bringt, 1 bis 0. Der Vorteil gilt für das ganze Glas, `getippt` sind alle seine Insassen. */
export function tippenOffen(getippt: readonly number[]): number {
  const offen = 1 - getippt.reduce((summe, n) => summe + n, 0);
  return offen > EPS ? offen : 0;
}

/**
 * Abstand zum Rand der Baustelle; Infinity, wenn die Figur nicht herankommt. Zum Grundriss und nicht zum Fußpunkt: Eine Rampe ist
 * 3,6 m lang, und man baut auch von ihrem anderen Ende.
 */
export function weitVonBaustelle(f: Stehend, b: Pick<Baustelle, 'art' | 'ort'>): number {
  if (!f.amBoden || Math.abs(f.y - b.ort.y) > TEIL.reichweiteHoehe) return Infinity;
  const r = grundriss(b.art, b.ort), bis = Math.hypot(Math.max(0, Math.abs(f.x - r.x) - r.b / 2), Math.max(0, Math.abs(f.z - r.z) - r.t / 2));
  return bis <= BAUEN.reichweite ? bis : Infinity;
}
/** Alle in Reichweite, die nächste zuerst. */
export const naheBaustellen = <B extends Offen>(f: Stehend, baustellen: readonly B[]): B[] =>
  baustellen.map((b) => ({ b, bis: weitVonBaustelle(f, b) })).filter((n) => n.bis < Infinity).sort((a, b) => a.bis - b.bis).map((n) => n.b);

/** Was ein Druck an dieser Baustelle einlegt: alles Passende auf einmal, die Tasche vor den Händen. */
export function passendeTeile({ tasche, haende }: Tragend, b: Pick<Baustelle, 'art' | 'drin'>): TeilArt[] {
  const inTasche: TeilArt[] = [...tasche];
  let inHand: TeilArt | null = haende;
  return fehlendeTeile(b).filter((teil) => {
    const i = inTasche.indexOf(teil);
    if (i >= 0) { inTasche.splice(i, 1); return true; }
    if (inHand !== teil) return false;
    inHand = null;
    return true;
  });
}

/** An der Leiter sind beide Hände beschäftigt: Öffnen geht dort nicht. */
export const stehtVorKlappe = (f: Punkt3 & { klettertAn: string | null }, nr: number): boolean => f.klettertAn === null && nahe(f, KLAPPEN[nr]!, KLAPPE.reichweite);

export const reichtAnAutomat = (f: Punkt3): boolean => nahe(f, AUTOMAT, AUTOMATWERTE.reichweite);

/** Das nächste große Teil, das man aufheben könnte. Was noch fällt, bekommt niemand zu fassen. */
export function griffbereit<T extends Lose>(f: Punkt3, teile: readonly T[]): T | undefined {
  let bestes: T | undefined;
  for (const t of teile) if (t.liegt && istGross(t.art) && nahe(f, t, TEIL.reichweiteTun) && (!bestes || weit(f, t) < weit(f, bestes))) bestes = t;
  return bestes;
}

// ---------------------------------------------------------------- Alles zusammen

/** Was ringsum ist, aus Welt oder Sicht. */
export interface TunLage {
  figur: Stehend & Tragend & { klettertAn: string | null; ziehtHoch: boolean };
  /** `befreibar`: Es sitzt jemand darin, der noch herausdarf. */
  glaeser: readonly (Punkt & { nr: GlasNr; befreibar: boolean })[];
  baustellen: readonly Offen[];
  klappen: readonly { nr: number; zustand: Klappe['zustand'] }[];
  teile: readonly Lose[];
}
export type TunWirkung =
  | { art: 'aussteigen' }
  | { art: 'befreien'; nr: GlasNr }
  /** `fertig`: Danach fehlt nichts mehr, und derselbe Druck baut gleich weiter, solange er gehalten wird. */
  | { art: 'einlegen'; id: number; teile: TeilArt[]; fertig: boolean }
  | { art: 'bauen'; id: number }
  | { art: 'oeffnen'; nr: number }
  /** Klappt die Auswahl auf oder zu. */
  | { art: 'automat' }
  | { art: 'ablegen' | 'aufheben'; teil: TeilArt };

/** null = der Druck bewirkt nichts. */
export function wirkungVonTun({ figur: f, glaeser, baustellen, klappen, teile }: TunLage): TunWirkung | null {
  if (aufSims(f)) return { art: 'aussteigen' };
  const glas = glaeser.find((g) => g.befreibar && reichtAnsGlas(f, g));
  if (glas) return { art: 'befreien', nr: glas.nr };
  for (const b of naheBaustellen(f, baustellen)) {
    const rein = passendeTeile(f, b), fertig = rein.length === fehlendeTeile(b).length;
    if (rein.length > 0) return { art: 'einlegen', id: b.id, teile: rein, fertig };
    if (fertig) return { art: 'bauen', id: b.id };
  }
  const klappe = klappen.find((k) => k.zustand === 'voll' && stehtVorKlappe(f, k.nr));
  if (klappe) return { art: 'oeffnen', nr: klappe.nr };
  // Liegt ein Brett vor dem Automaten, meint Tun das Brett.
  const teil = f.haende === null ? griffbereit(f, teile) : undefined;
  if (reichtAnAutomat(f) && !teil) return { art: 'automat' };
  // Ablegen geht auch beim Klettern, Aufheben nicht.
  if (f.haende !== null) return { art: 'ablegen', teil: f.haende };
  return teil && f.klettertAn === null && !f.ziehtHoch ? { art: 'aufheben', teil: teil.art } : null;
}
