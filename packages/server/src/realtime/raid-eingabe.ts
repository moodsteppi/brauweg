/**
 * Eingaben des Raids auf ihre Art pruefen, bevor sie in den Raum gehen.
 *
 * Der Raum reiht sie nur ein und rechnet erst im Takt damit. Ein Feld falscher Art wirft deshalb
 * ausserhalb der Nachricht, wo kein Schutz um die Nachricht mehr greift: `{valueOf:1,toString:1}`
 * als `platz` beendete so den ganzen Prozess. Vorlage: goettingen-raid, src/server/sicher.ts.
 */
import type { Eingabe } from '@brauweg/raid-kern/protokoll';

const zahl = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
const ja = (v: unknown) => !!v;
/** Blickrichtung: Riesige Werte werden beim Rechnen Infinity und die Figur NaN. */
const winkel = (v: unknown) => (Math.abs(zahl(v) ?? Infinity) < 1e6 ? v : undefined);
/** Liste aus Zahlen; Unbrauchbares wird undefined, damit die Stellen bleiben. */
const zahlen = (laenge: number) => (v: unknown) => (Array.isArray(v) ? v.slice(0, laenge).map(zahl) : undefined);

/** Alle Felder der Eingabe. Fehlt hier ein neues aus protokoll.ts, meldet es tsc — sonst kaeme es nie an. */
const FELDER: { [K in keyof Eingabe]-?: (v: unknown) => unknown } = {
  seq: zahl, vor: zahl, seit: zahl, blick: winkel, rennen: ja, springen: ja, rutschen: ja, zielen: ja, schuss: ja,
  zielA: zahl, zielS: zahl, zielG: zahl, zielK: zahl, zielSeite: zahl, sicht: zahl, zsicht: zahl,
  nutzen: ja, wechseln: ja, nachladen: ja, heilen: ja, werfen: ja, wurfArt: zahl, platz: zahl, versteck: ja, lager: ja, bauen: zahl,
  ablegen: zahlen(4), umsetzen: zahlen(3), lagern: zahlen(6),
};

/** Eine Eingabe mit nur geprueften Feldern; null, wenn sie ohne `seq` oder `blick` nicht zu rechnen ist. */
export function eingabeLesen(v: unknown): Eingabe | null {
  if (!v || typeof v !== 'object') return null;
  const aus: Record<string, unknown> = {};
  for (const [feld, pruefe] of Object.entries(FELDER)) {
    if (!Object.hasOwn(v, feld)) continue;
    const wert = pruefe((v as Record<string, unknown>)[feld]);
    if (wert !== undefined) aus[feld] = wert;
  }
  return aus.seq === undefined || aus.blick === undefined ? null : (aus as unknown as Eingabe);
}
