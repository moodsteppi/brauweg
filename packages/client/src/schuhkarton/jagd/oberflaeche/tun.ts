/**
 * Was der Tun-Knopf gerade tut. Er sagt es immer selbst; niemand soll raten, ob ein Druck aufhebt oder ablegt.
 *
 * Was ein Druck bewirkt, sagt der Kern: wirkungVonTun() rechnet mit denselben Prüfungen, nach denen er danach handelt. Hier wird
 * ihm nur die Sicht zurechtgelegt und aus der Antwort eine Beschriftung. Dazu kommt, was dort nicht hingehört: das Geistbild, das
 * es nur auf diesem Gerät gibt, und wer gerade gar nicht drücken kann. tun.test.ts vergleicht die Beschriftung mit echten Runden.
 */
import { tippenOffen, wirkungVonTun, type TunLage } from '@brauweg/schuhkarton-kern/jagd/tun';
import type { BauwerkArt, GlasSicht, MenschSicht, Sicht, TeilArt, Teilzahl } from '@brauweg/schuhkarton-kern/jagd/typen';
import { BAUWERK } from '@brauweg/schuhkarton-kern/jagd/werte';

export type TatArt =
  | 'zappeln' | 'helfen' | 'warten' | 'benommen' | 'aussteigen' | 'befreien' | 'hinstellen' | 'passtNicht' | 'einlegen' | 'bauen'
  | 'oeffnen' | 'automat' | 'automatZu' | 'nehmen' | 'ablegen' | 'nichts';
export interface Tat {
  art: TatArt;
  teil: TeilArt | null;
  /** Nur beim Einlegen: wie viele Teile dieser eine Druck einlegt. `teil` ist das erste davon. */
  zahl?: number;
  /** Halten statt tippen; `stand` ist dann, wie weit es ist (0 bis 1). */
  halten: boolean;
  stand: number;
}
/** Das ausgewählte Bauwerk, das als Geistbild vor der Figur steht. `passt` sagt die Szene, sie rastet es ein. */
export interface Geist { bauwerk: BauwerkArt; passt: boolean }

const tat = (art: TatArt, teil: TeilArt | null = null): Tat => ({ art, teil, halten: false, stand: 0 });
const halte = (art: TatArt, stand: number): Tat => ({ art, teil: null, halten: true, stand });

/** Was einer Baustelle oder einem Bauwerk noch fehlt, je Teil, ohne die Nullen. */
export function fehlendes(art: BauwerkArt, drin: Teilzahl): { art: TeilArt; n: number }[] {
  return (Object.entries(BAUWERK[art].teile) as [TeilArt, number][]).flatMap(([teil, soll]) => {
    const n = soll - (drin[teil] ?? 0);
    return n > 0 ? [{ art: teil, n }] : [];
  });
}

/** Hat dieser Mensch die Auswahl am Automaten offen? */
export function automatOffen(sicht: Sicht, id: number): boolean {
  const offen = sicht.zusatz.automat?.offen;
  return Array.isArray(offen) && offen.includes(id);
}

export const inDerHand = (sicht: Sicht, id: number): boolean => sicht.alien.traegt?.art === 'mensch' && sicht.alien.traegt.id === id;

/** Tippen von innen zählt nur, solange draußen jemand hält und der Vorteil des Glases nicht verbraucht ist. */
const tippenZaehlt = (sicht: Sicht, glas: GlasSicht): boolean =>
  glas.fortschritt > 0 && tippenOffen(glas.insassen.map((id) => sicht.menschen.find((m) => m.id === id)?.zappeln ?? 0)) > 0;

const ringsum = (sicht: Sicht, ich: MenschSicht): TunLage => ({
  figur: {
    x: ich.x, y: ich.y, z: ich.z, amBoden: ich.amBoden, haende: ich.haende, tasche: ich.geheim?.tasche ?? [],
    klettertAn: ich.klettertAn, ziehtHoch: ich.zustand === 'zieht_hoch',
  },
  glaeser: sicht.glaeser.map((g) => ({ nr: g.nr, x: g.x, z: g.z, befreibar: g.insassen.some((id) => sicht.stand.find((s) => s.id === id)?.lage === 'glas') })),
  baustellen: sicht.baustellen,
  klappen: sicht.nachschub.klappen,
  teile: sicht.teile.map((t) => ({ art: t.art, x: t.x, y: t.y, z: t.z, liegt: !t.faellt })),
});

export function wasTutTun(sicht: Sicht, ich: MenschSicht, geist: Geist | null): Tat {
  if (inDerHand(sicht, ich.id) || ich.zustand === 'zappelt') return tat('zappeln');
  if (ich.imGlas !== null) {
    const glas = sicht.glaeser.find((g) => g.nr === ich.imGlas);
    return glas && tippenZaehlt(sicht, glas) ? { ...tat('helfen'), stand: glas.fortschritt } : tat('warten');
  }
  if (ich.zustand === 'benommen') return tat('benommen');

  const wirkung = wirkungVonTun(ringsum(sicht, ich));
  // Ein Geistbild ist eine laufende Handlung: Wer es vor sich hat, will hinstellen und nicht nebenbei etwas aufheben. Auf dem Sims
  // baut dagegen niemand mehr, dort geht es hinaus.
  if (geist && wirkung?.art !== 'aussteigen') return tat(geist.passt ? 'hinstellen' : 'passtNicht');
  if (!wirkung) return tat('nichts');
  switch (wirkung.art) {
    case 'aussteigen': return halte('aussteigen', ich.zustand === 'steigt_aus' ? ich.fortschritt : 0);
    case 'befreien': return halte('befreien', sicht.glaeser.find((g) => g.nr === wirkung.nr)?.fortschritt ?? 0);
    // Fehlt danach nichts mehr, hämmert derselbe Druck gleich weiter, deshalb halten.
    case 'einlegen': return { art: 'einlegen', teil: wirkung.teile[0] ?? null, zahl: wirkung.teile.length, halten: wirkung.fertig, stand: 0 };
    case 'bauen': return halte('bauen', sicht.baustellen.find((b) => b.id === wirkung.id)?.fortschritt ?? 0);
    case 'oeffnen': return halte('oeffnen', sicht.nachschub.klappen.find((k) => k.nr === wirkung.nr)?.fortschritt ?? 0);
    case 'automat': return tat(automatOffen(sicht, ich.id) ? 'automatZu' : 'automat');
    case 'ablegen': return tat('ablegen', wirkung.teil);
    case 'aufheben': return tat('nehmen', wirkung.teil);
  }
}
