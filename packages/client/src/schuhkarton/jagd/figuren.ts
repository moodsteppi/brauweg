/** Stellt die Menschen hin: Ort, Haltung, was sie tragen, was sie zeigen. Regeln kennt diese Datei keine. */
import { Group, type Object3D } from 'three';

import { flaecheUnter, hoeheAuf, KLETTERSTELLEN } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { Flaeche, GrossTeil, KletterArt, MenschId, MenschSicht, MenschZustand, Sicht, Zeichen } from '@brauweg/schuhkarton-kern/jagd/typen';
import { KANTE, KLETTERN, MENSCH } from '@brauweg/schuhkarton-kern/jagd/werte';

import { KLETTERABSTAND } from '../modelle/mensch/klettern';
import type { MenschZustandsname, Zeichenname } from '../modelle/mensch';
import type { Guete } from '../modelle/schnittstellen';
import type { Menschfigur } from './modelle/auswahl';
import { GLASINNEN, GLASPLAETZE } from './modelle/glas';
import { baueTeil, type Teilmodell } from './modelle/teile';
import { ortVon, type Ablaufbild } from './spielablauf';

/** Der Regelkern nennt die Zeichen nach ihrer Bedeutung, das Modell nach der Geste. */
const GESTE: Record<Zeichen, Zeichenname> = {
  hierher: 'komm', achtung: 'warte', hilfe: 'hilf', bauen: 'anpacken', teil: 'dort', ja: 'ja', nein: 'nein', danke: 'danke',
};
const KLETTERHALTUNG: Record<KletterArt, MenschZustandsname> = { leiter: 'klettert_leiter', netz: 'klettert_netz', seil: 'klettert_seil' };
const SPRUNG = Math.sqrt(2 * MENSCH.schwerkraft * MENSCH.sprungBallon);
/**
 * Der Kern stellt Kletternde näher an die Sprossen, als das Modell greift; so weit rückt die Figur zurück, dann liegen die
 * Hände auf den Sprossen. Nur im Bild: Reichweite und Treffer rechnet weiter der Kern an seinem eigenen Ort.
 */
const GRIFFVERSATZ = KLETTERABSTAND - KLETTERN.abstand;
/** Sekunden für das Vor- und Zurückrücken, sonst spränge die Figur beim Zugreifen. */
const RUECKDAUER = 0.12;
/** Wohin eine Figur mit dieser Blickrichtung beim Klettern rückt; `anteil` 0 bis 1. */
export const griffversatz = (winkel: number, anteil = 1): { x: number; z: number } => ({ x: -Math.sin(winkel) * GRIFFVERSATZ * anteil, z: -Math.cos(winkel) * GRIFFVERSATZ * anteil });

export interface Haltungslage { zustand: MenschZustand; tempo: number; vy: number; klettertAn: string | null; haende: GrossTeil | null; hoch?: number }

/** Welche Haltung das Modell zeigt und wie schnell. `artVon` kennt auch Leitern, die jemand gebaut hat. */
export function haltungAus(l: Haltungslage, artVon: (id: string) => KletterArt): { name: MenschZustandsname; tempo: number } {
  if (l.zustand === 'klettert') return { name: KLETTERHALTUNG[l.klettertAn === null ? 'leiter' : artVon(l.klettertAn)], tempo: l.tempo };
  if (l.zustand === 'zieht_hoch') return { name: 'zieht_hoch', tempo: (l.hoch ?? 0) / KANTE.dauer };
  // Von der Sprungfeder fliegt man, statt zu hüpfen.
  if (l.zustand === 'springt' && l.vy > SPRUNG * 1.08) return { name: 'fliegt', tempo: l.tempo };
  if (l.haende && (l.zustand === 'traegt' || l.zustand === 'steht' || l.zustand === 'laeuft')) return { name: l.haende === 'brett' ? 'traegt_brett' : 'traegt_ballon', tempo: l.tempo };
  return { name: l.zustand, tempo: l.tempo };
}

interface Figur { modell: Menschfigur; da: boolean; haelt: GrossTeil | null; fasst: Teilmodell | null; gehalten: boolean; /** Wie weit sie zum Klettern zurückgerückt ist, 0 bis 1. */ rueck: number }

export class Figuren {
  readonly gruppe = new Group();
  /** Runde Flecken unter den Füßen: x, y, z, Größe. */
  readonly flecken: [number, number, number, number][] = [];
  private readonly liste = new Map<MenschId, Figur>();
  private readonly lager: Record<GrossTeil, Teilmodell[]> = { brett: [], ballon: [] };
  private readonly gebaut: Teilmodell[] = [];

  constructor(modelle: ReadonlyMap<number, Menschfigur>, private readonly guete: Guete) {
    for (const [id, modell] of modelle) {
      modell.gruppe.visible = false;
      this.gruppe.add(modell.gruppe);
      this.liste.set(id as MenschId, { modell, da: false, haelt: null, fasst: null, gehalten: false, rueck: 0 });
    }
    // Eines je Art gleich bauen; ein zweites Brett im selben Augenblick ist selten.
    for (const art of ['brett', 'ballon'] as const) this.lager[art].push(this.bau(art));
  }

  /** Zum Aufwärmen: was sonst erst mitten im Spiel ins Bild käme. */
  get muster(): Object3D[] { return this.gebaut.map((t) => t.gruppe); }
  gruppeVon(id: number): Group | null { const f = this.liste.get(id as MenschId); return f?.da ? f.modell.gruppe : null; }

  /**
   * `haelt`: Das Alien hat sie in der Hand, dann bestimmt dessen Hand den Ort. `schub` ist, wie weit der vorhergesagte Zug
   * vor dem angezeigten steht; wer mitfährt, muss mit. Ob er das tut, sagt sein Ort im Kern, denn die gezeigte Figur hängt
   * zwischen zwei Sichten hinter dem Zug her. Die eigene steht schon richtig, nur biegt der Zug im Bild nicht scharf ab.
   * `gebaut` sind die Flächen der Bauwerke, auf die ein Schatten fallen kann.
   */
  stelle(b: Ablaufbild, dt: number, haelt: (id: number) => boolean, artVon: (id: string) => KletterArt, schub: (m: MenschSicht) => { x: number; z: number } | null, eigeneZeigen: boolean, gebaut: readonly Flaeche[] = []): void {
    this.flecken.length = 0;
    const ich = b.neu.ich.mensch;
    for (const [id, f] of this.liste) {
      const eigen = id === ich ? b.eigen : null, m = (eigen ? b.neu : b.bis).menschen.find((e) => e.id === id), o = eigen ?? ortVon(b.von, b.bis, b.t, id);
      const { gruppe } = f.modell, inHand = haelt(id);
      f.da = m !== undefined && o !== null;
      if (!f.da && !inHand) { gruppe.visible = false; this.haende(f, null); continue; }
      gruppe.visible = id !== ich || eigeneZeigen || inHand;
      if (!m || !o) { f.modell.aktualisieren(dt); continue; }

      if (f.gehalten && !inHand) { gruppe.scale.setScalar(1); gruppe.rotation.set(0, 0, 0); }
      f.gehalten = inHand;
      const l = eigen && !eigen.gefuehrt ? eigen.figur : m, klettert = l.zustand === 'klettert' && !inHand;
      f.rueck = klettert ? Math.min(1, f.rueck + dt / RUECKDAUER) : Math.max(0, f.rueck - dt / RUECKDAUER);
      const glas = m.imGlas === null ? undefined : b.bis.glaeser.find((g) => g.nr === m.imGlas);
      let versatz = { x: 0, z: 0 };
      if (!inHand) {
        if (glas) {
          const [x, z] = GLASPLAETZE[glas.insassen.length]?.[glas.insassen.indexOf(id)] ?? [0, 0];
          gruppe.position.set(glas.x + x, GLASINNEN.boden, glas.z + z);
        } else {
          const s = schub(m);
          versatz = griffversatz(o.winkel, f.rueck);
          gruppe.position.set(o.x + (s?.x ?? 0) + versatz.x, o.y, o.z + (s?.z ?? 0) + versatz.z);
        }
        gruppe.rotation.y = o.winkel;
      }

      const { name, tempo } = haltungAus({ zustand: l.zustand, tempo: l.tempo, vy: l.vy, klettertAn: l.klettertAn, haende: l.haende, hoch: hochVon(l) }, artVon);
      f.modell.zustand(name, tempo);
      f.modell.unangreifbar(m.blinkt);
      f.modell.zeichen(m.zeichen && GESTE[m.zeichen]);
      this.haende(f, m.haende);
      f.modell.aktualisieren(dt);

      if (gruppe.visible && !glas) {
        // Die Fläche gilt am Ort des Kerns: Zurückgerückt hängt man an der mittleren Leiter schon neben der Ebene, auf der sie steht.
        const p = inHand ? null : gruppe.position, x = p ? p.x - versatz.x : 0, z = p ? p.z - versatz.z : 0;
        const unter = p && !l.amBoden ? flaecheUnter(x, z, p.y + 0.1, gebaut) : null;
        const y = p && (l.amBoden ? p.y : unter ? hoeheAuf(unter, x, z) : 0);
        // Je höher der Sprung, desto kleiner der Fleck: Daran sieht man, wie weit es hinabgeht.
        if (p && y !== null) this.flecken.push([p.x, y, p.z, 0.8 * Math.max(0.45, 1 - (p.y - y) * 0.16)]);
      }
    }
  }

  private haende(f: Figur, art: GrossTeil | null): void {
    if (f.haelt === art) return;
    if (f.fasst && f.haelt) { f.modell.tragen(null); f.fasst.gruppe.removeFromParent(); this.lager[f.haelt].push(f.fasst); }
    f.haelt = art;
    f.fasst = art && (this.lager[art].pop() ?? this.bau(art));
    if (f.fasst) f.modell.tragen(f.fasst.gruppe);
  }
  private bau(art: GrossTeil): Teilmodell { const t = baueTeil(art, { guete: this.guete }); this.gebaut.push(t); return t; }

  entsorgen(): void { for (const t of this.gebaut) t.entsorgen(); }
}

const hochVon = (l: MenschSicht | { hochzug: { von: { y: number }; nach: { y: number } } | null }): number =>
  'hochzug' in l && l.hochzug ? l.hochzug.nach.y - l.hochzug.von.y : 0;

/** Fest Eingebautes und Gebautes zusammen; gebaute Stellen heißen `bauwerk-<Nummer>`. */
export function kletterArt(s: Sicht, id: string): KletterArt {
  const fest = KLETTERSTELLEN.find((k) => k.id === id);
  if (fest) return fest.art;
  return s.bauwerke.find((b) => `bauwerk-${b.id}` === id)?.art === 'hakenseil' ? 'seil' : 'leiter';
}
