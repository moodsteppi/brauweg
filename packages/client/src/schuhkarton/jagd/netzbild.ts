/**
 * Das Lasernetz im Bild: welche Haltung zu welcher Ebene gehört, und was der Taktring am Knopf zeigt. Wo jemand steht und wann die Lücke offen ist, sagt allein der Kern (lasernetz.ts);
 * wie die Lücken aussehen, steht in netzform.ts. Nur Rechnen, kein three.js.
 */
import { ebeneVor, netzabstand, netzdruck, netzoffen, netztakt } from '@brauweg/schuhkarton-kern/jagd/lasernetz';
import type { Lauffigur, Netzgang } from '@brauweg/schuhkarton-kern/jagd/typen';
import { DT, NETZ } from '@brauweg/schuhkarton-kern/jagd/werte';

import type { MenschZustandsname } from '../modelle/mensch';
import { NETZSPRUENGE } from '../modelle/mensch/netzhaltungen';
import { LUECKENSEITE } from './netzform';
import type { Zug } from './vorhersage';

/** Was man von jemandem im Netz weiß: von sich selbst alles, von den anderen nicht, seit wann. */
export type Netzstand = Pick<Netzgang, 'platz' | 'hin' | 'lage' | 'dauer' | 'folge'> & { seit?: number };
/** `seit`: so lange (s) schon, im Bild. */
export type Netzlage = Netzstand & { seit: number };

/** Weicht die eigene Uhr so weit (s) ab, gilt die des Kerns: Dann hat der Server berichtigt. */
const SPRUNG = 0.12;
/** Zählt im Bild mit, seit wann jemand auf seinem Platz steht oder unterwegs ist. Die Regeln rechnen nur zwanzigmal je Sekunde. */
export class Netzuhr {
  private da = '';
  private seit = 0;
  bild(n: Netzstand | null, dt: number): Netzlage | null {
    const jetzt = n ? `${n.platz} ${n.hin} ${n.lage}` : '';
    this.seit = jetzt === this.da ? this.seit + dt : 0;
    this.da = jetzt;
    if (!n) return null;
    if (n.seit !== undefined && Math.abs(n.seit + DT / 2 - this.seit) > SPRUNG) this.seit = n.seit;
    return { ...n, seit: this.seit };
  }
}

/** Die Lücke der dritten Ebene liegt für jeden auf derselben Seite des Gangs: Wer von drüben kommt, dreht sich andersherum. */
export const netzseite = (hin: number): number => -hin * LUECKENSEITE;
export function netzhaltung(n: Netzlage): { name: MenschZustandsname; tempo: number } {
  if (n.lage === 'huscht') return { name: NETZSPRUENGE[ebeneVor(n) ?? 0]!, tempo: netzseite(n.hin) * n.dauer };
  if (n.lage === 'zuckt') return { name: 'netz_zuckt', tempo: n.dauer };
  if (n.lage === 'zurueck') return { name: 'netz_wirft', tempo: n.dauer };
  return { name: 'netz_lauert', tempo: netzoffen(n.seit, n.folge) };
}

/** Im Ring nimmt das Fenster den letzten Teil ein, und er beginnt danach gleich wieder von außen (`TAKTE.winden`). `rest`: So viel ist seit dem letzten gerechneten Takt vergangen. */
export function netzzug(f: Pick<Lauffigur, 'netz'>, rest: number): Zug | null {
  const n = f.netz;
  if (!n) return null;
  const fest = { folge: n.folge, patzer: n.patzer, spaet: n.spaet, lang: NETZ.takt };
  // Am Ende kommt keine Ebene mehr, und unterwegs zählt kein Druck.
  if (n.lage !== 'steht' || ebeneVor(n) === null) return { ...fest, seit: 0, sitzt: false, schon: 'gut' };
  const seit = n.seit + rest, d = netzabstand(seit, n.folge), nach = d - NETZ.fenster.gut;
  // Nach dem Fenster zählt schon der nächste Augenblick.
  const fehlt = nach > 0 ? nach - netztakt(n.folge).takt : nach;
  // Grün ist er wie an der Liane nur, solange ein Druck auch im nächsten Takt noch trifft.
  const trifft = (t: number): boolean => { const wie = netzdruck(t, n.folge); return wie === 'gut' || wie === 'genau'; };
  return { ...fest, seit: Math.max(0, NETZ.takt + fehlt), sitzt: trifft(n.seit) && trifft(n.seit + DT), schon: null };
}
