/** Bauwerke und Baustellen auf der Bühne: hinstellen, wachsen lassen, zerfallen lassen, Modelle wiederverwenden. */
import { Group } from 'three';

import type { BauOrt, BauwerkArt, BauwerkSicht, Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';

import { mische } from '../abgleich';
import type { Bauwerkmodell } from './modelle/auswahl';
import { zerfalldauer } from './modelle/bauwerke';

export interface Bauwerklager {
  nimm(art: BauwerkArt, hoehe?: number): Bauwerkmodell;
  gib(art: BauwerkArt, hoehe: number | undefined, m: Bauwerkmodell): void;
}
interface Stelle { modell: Bauwerkmodell; art: BauwerkArt; ort: BauOrt; hoehe: number | undefined; id: number; hub: number; faellt: number; da: boolean; /** Gerade erst hingestellt, noch ohne Zustand. */ roh: boolean }

/** Diese lehnen an einer Kante und richten sich nach deren Höhe. */
const AN_DER_KANTE: ReadonlySet<BauwerkArt> = new Set(['leiter', 'hakenseil', 'rampe']);
const hoeheVon = (art: BauwerkArt, ort: BauOrt): number | undefined => (AN_DER_KANTE.has(art) && ort.hoehe > 0 ? ort.hoehe : undefined);
/** Der Ort und nicht die Nummer: Aus der Baustelle wird ein Bauwerk mit neuer Nummer, aber dasselbe Modell baut fertig. */
const platz = (art: BauwerkArt, o: BauOrt): string => `${art}/${o.x.toFixed(2)}/${o.y.toFixed(2)}/${o.z.toFixed(2)}`;

/**
 * Wie hoch ein Bauwerk zwischen zwei Sichten schwebt. Fehlt es in beiden, ist es gerade erst fertig und die angezeigte Zeit noch
 * nicht so weit: Dann steht es unten, sonst spränge der Korb erst hoch und gleich wieder hinab.
 */
export function hubIn({ von, bis, t }: { von: Sicht; bis: Sicht; t: number }, { id }: BauwerkSicht): number {
  const nach = bis.bauwerke.find((b) => b.id === id)?.hub ?? 0;
  return mische(von.bauwerke.find((b) => b.id === id)?.hub ?? nach, nach, t);
}

export class Bauplatz {
  readonly gruppe = new Group();
  private readonly stellen = new Map<string, Stelle>();
  private readonly truemmer: Stelle[] = [];
  private geistStelle: (Stelle & { platz: string }) | null = null;

  constructor(private readonly lager: Bauwerklager, private readonly beimHinstellen: (g: Group) => void = () => undefined) {}

  /**
   * Erst der Zustand, dann herrichten: Den Stoff der Vorschau legt ein Modell erst an, wenn es sie zum ersten Mal zeigt. Wer
   * vorher herrichtet, verfehlt ihn, und die Grafikkarte übersetzt ihn mitten im Spiel.
   */
  private zustand(e: Stelle, ...a: Parameters<Bauwerkmodell['zustand']>): void {
    e.modell.zustand(...a);
    if (!e.roh) return;
    e.roh = false;
    this.beimHinstellen(e.modell.gruppe);
  }

  /** `hub`: wie hoch ein Bauwerk im Bild steht. Die Sicht kommt nur zwanzigmal je Sekunde, damit allein stiege der Korb in Stufen. */
  stelle(s: Sicht, dt: number, frisch: boolean, hub: (b: BauwerkSicht) => number = (b) => b.hub): void {
    for (const e of this.stellen.values()) e.da = false;
    for (const b of s.baustellen) this.zustand(this.hole(b.id, b.art, b.ort, 0), b.fortschritt > 0 ? 'im_bau' : 'baustelle', { eingelegt: b.drin, fortschritt: b.fortschritt });
    // Was gleich zerfällt, fehlt hier und behält damit seine letzte Höhe. Von dort fallen die Stücke.
    for (const b of s.bauwerke) this.zustand(this.hole(b.id, b.art, b.ort, hub(b)), b.wackelt > 0 ? 'wackelt' : 'fertig', { fortschritt: b.wackelt });
    for (const [k, e] of this.stellen) {
      if (e.da) { e.modell.aktualisieren(dt); continue; }
      this.stellen.delete(k);
      // Nach einer Lücke im Bild (das Alien war weg) ist es längst zerfallen.
      if (frisch) { this.zurueck(e); continue; }
      // Gerade unter dem Korb ist bis zu seiner Baustelle Platz, sonst hätte er dort nicht gepasst. Was weiter zur Seite fliegt, achtet nicht auf Plattformen.
      e.modell.zustand('zerbricht', { tiefe: e.hub });
      e.faellt = zerfalldauer(e.hub);
      this.truemmer.push(e);
    }
    for (let i = this.truemmer.length - 1; i >= 0; i--) {
      const e = this.truemmer[i]!;
      e.modell.aktualisieren(dt);
      if ((e.faellt -= dt) <= 0) { this.truemmer.splice(i, 1); this.zurueck(e); }
    }
    this.geistStelle?.modell.aktualisieren(dt);
  }

  /** Vorschau beim Bauen. `null` nimmt sie weg. */
  geist(g: { art: BauwerkArt; ort: BauOrt; passt: boolean } | null): void {
    const p = g && `${g.art}/${hoeheVon(g.art, g.ort) ?? ''}`;
    if (this.geistStelle && this.geistStelle.platz !== p) { this.zurueck(this.geistStelle); this.geistStelle = null; }
    if (!g || p === null) return;
    this.geistStelle ??= { ...this.neu(-1, g.art, g.ort), platz: p };
    setze(this.geistStelle.modell.gruppe, g.ort);
    this.zustand(this.geistStelle, g.passt ? 'geist_passt' : 'geist_passt_nicht');
  }

  benutze(id: number): void { for (const e of this.stellen.values()) if (e.id === id) e.modell.benutzen(); }

  private hole(id: number, art: BauwerkArt, ort: BauOrt, hub: number): Stelle {
    const k = platz(art, ort);
    let e = this.stellen.get(k);
    if (!e) this.stellen.set(k, (e = this.neu(id, art, ort)));
    e.id = id;
    e.hub = hub;
    e.modell.gruppe.position.y = ort.y + hub;
    e.da = true;
    return e;
  }
  private neu(id: number, art: BauwerkArt, ort: BauOrt): Stelle {
    const hoehe = hoeheVon(art, ort), modell = this.lager.nimm(art, hoehe);
    this.gruppe.add(modell.gruppe);
    setze(modell.gruppe, ort);
    return { modell, art, ort, hoehe, id, hub: 0, faellt: 0, da: true, roh: true };
  }
  private zurueck(e: Stelle): void {
    e.modell.gruppe.removeFromParent();
    this.lager.gib(e.art, e.hoehe, e.modell);
  }
}

/** Die Modelle stehen mit dem Rücken an der Kante, das Viertel im Kern zeigt auf sie zu. */
function setze(g: Group, o: BauOrt): void {
  g.position.set(o.x, o.y, o.z);
  g.rotation.y = (o.viertel * Math.PI) / 2 + Math.PI;
}
