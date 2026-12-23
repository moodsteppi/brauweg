/**
 * Was der Tun-Knopf gerade tut. Er sagt es immer selbst; niemand soll raten, ob ein Druck aufhebt oder ablegt.
 *
 * Die Sicht liefert das nicht, sie zeigt nur, was ringsum ist. Deshalb steht hier dieselbe Reihenfolge wie in runde.ts
 * (HANDELN) mit den Reichweiten aus werte.ts. Das ist nur Beschriftung: Was wirklich geschieht, entscheidet der Server, und
 * eine falsche Zeile hier könnte höchstens falsch beraten. Käme das Ziel einmal als Feld in der Sicht, fiele diese Datei weg.
 */
import { AUTOMAT, GLASMASS, KLAPPEN, RAND } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { BaustelleSicht, BauwerkArt, MenschSicht, Punkt3, Sicht, TeilArt, Teilzahl } from '@brauweg/schuhkarton-kern/jagd/typen';
import { AUTOMATWERTE, BAUEN, BAUWERK, GLASWERTE, KLAPPE, TEIL, istGross } from '@brauweg/schuhkarton-kern/jagd/werte';

export type TatArt =
  | 'zappeln' | 'helfen' | 'warten' | 'benommen' | 'aussteigen' | 'befreien' | 'hinstellen' | 'passtNicht' | 'einlegen' | 'bauen'
  | 'oeffnen' | 'automat' | 'automatZu' | 'nehmen' | 'ablegen' | 'nichts';
export interface Tat {
  art: TatArt;
  teil: TeilArt | null;
  /** Halten statt tippen; `stand` ist dann, wie weit es ist (0 bis 1). */
  halten: boolean;
  stand: number;
}
/** Das ausgewählte Bauwerk, das als Geistbild vor der Figur steht. `passt` sagt die Szene, sie rastet es ein. */
export interface Geist { bauwerk: BauwerkArt; passt: boolean }

const tat = (art: TatArt, teil: TeilArt | null = null): Tat => ({ art, teil, halten: false, stand: 0 });
const halte = (art: TatArt, stand: number): Tat => ({ art, teil: null, halten: true, stand });
const HOEHE = TEIL.reichweiteHoehe;
const weit = (a: Punkt3, b: { x: number; z: number }): number => Math.hypot(a.x - b.x, a.z - b.z);
const nah = (a: Punkt3, b: Punkt3, reichweite: number): boolean => weit(a, b) <= reichweite && Math.abs(a.y - b.y) <= HOEHE;

/** Was einer Baustelle oder einem Bauwerk noch fehlt, je Teil, ohne die Nullen. */
export function fehlendes(art: BauwerkArt, drin: Teilzahl): { art: TeilArt; n: number }[] {
  return (Object.entries(BAUWERK[art].teile) as [TeilArt, number][]).flatMap(([teil, soll]) => {
    const n = soll - (drin[teil] ?? 0);
    return n > 0 ? [{ art: teil, n }] : [];
  });
}

const dabei = (ich: MenschSicht): readonly TeilArt[] => [...(ich.haende ? [ich.haende] : []), ...(ich.geheim?.tasche ?? [])];

function anBaustelle(ich: MenschSicht, baustellen: readonly BaustelleSicht[]): Tat | null {
  const nahe = baustellen.filter((b) => nah(ich, b.ort, BAUEN.reichweite)).sort((a, b) => weit(ich, a.ort) - weit(ich, b.ort));
  for (const b of nahe) {
    const fehlt = fehlendes(b.art, b.drin);
    if (!fehlt.length) return halte('bauen', b.fortschritt);
    const teil = dabei(ich).find((t) => fehlt.some((f) => f.art === t));
    if (teil) return tat('einlegen', teil);
  }
  return null;
}

/** Hat dieser Mensch die Auswahl am Automaten offen? */
export function automatOffen(sicht: Sicht, id: number): boolean {
  const offen = sicht.zusatz.automat?.offen;
  return Array.isArray(offen) && offen.includes(id);
}

export const inDerHand = (sicht: Sicht, id: number): boolean => sicht.alien.traegt?.art === 'mensch' && sicht.alien.traegt.id === id;

export function wasTutTun(sicht: Sicht, ich: MenschSicht, geist: Geist | null): Tat {
  if (inDerHand(sicht, ich.id) || ich.zustand === 'zappelt') return tat('zappeln');
  if (ich.imGlas !== null) {
    const glas = sicht.glaeser.find((g) => g.nr === ich.imGlas), endgueltig = sicht.stand.find((s) => s.id === ich.id)?.lage === 'endgueltig';
    // Tippen von innen zählt nur, solange draußen jemand hält; vorher wäre „Mithelfen“ gelogen.
    return glas && glas.fortschritt > 0 && !endgueltig ? { ...tat('helfen'), stand: glas.fortschritt } : tat('warten');
  }
  if (ich.zustand === 'benommen') return tat('benommen');
  if (ich.amBoden && ich.y >= RAND.y - 0.1) return halte('aussteigen', ich.zustand === 'steigt_aus' ? ich.fortschritt : 0);
  // Ein Geistbild ist eine laufende Handlung: Wer es vor sich hat, will hinstellen und nicht nebenbei etwas aufheben.
  if (geist) return tat(geist.passt ? 'hinstellen' : 'passtNicht');

  const glas = sicht.glaeser.find((g) => ich.amBoden && ich.y <= GLASMASS.hoehe && weit(ich, g) - GLASMASS.radius <= GLASWERTE.reichweite
    && g.insassen.some((id) => sicht.stand.find((s) => s.id === id)?.lage === 'glas'));
  if (glas) return halte('befreien', glas.fortschritt);
  const bau = anBaustelle(ich, sicht.baustellen);
  if (bau) return bau;
  const klappe = sicht.nachschub.klappen.find((k) => k.zustand === 'voll' && nah(ich, KLAPPEN[k.nr]!, KLAPPE.reichweite));
  if (klappe) return halte('oeffnen', klappe.fortschritt);

  const grosses = sicht.teile.filter((t) => istGross(t.art) && nah(ich, t, TEIL.reichweiteTun)).sort((a, b) => weit(ich, a) - weit(ich, b))[0];
  // Liegt ein Brett vor dem Automaten, geht das Brett vor (automat.ts, willAufheben).
  if (nah(ich, AUTOMAT, AUTOMATWERTE.reichweite) && (ich.haende || !grosses)) return tat(automatOffen(sicht, ich.id) ? 'automatZu' : 'automat');
  if (ich.haende) return tat('ablegen', ich.haende);
  return grosses ? tat('nehmen', grosses.art) : tat('nichts');
}
