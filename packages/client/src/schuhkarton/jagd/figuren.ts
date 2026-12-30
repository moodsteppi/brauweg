/** Stellt die Menschen hin: Ort, Haltung, Schatten. Regeln kennt diese Datei keine. */
import { Group } from 'three';

import { flaecheUnter } from '@brauweg/schuhkarton-kern/jagd/arena';
import { verteileSkins } from '@brauweg/schuhkarton-kern/jagd/skins';
import type { Flaeche, MenschId, MenschSicht, MenschZustand, Punkt, Schlupf, Sitz } from '@brauweg/schuhkarton-kern/jagd/typen';
import { KANTE, SCHLAG } from '@brauweg/schuhkarton-kern/jagd/werte';

import { bildhoehe, ebeneVon, type Ebene } from './ebene';
import type { MenschZustandsname } from '../modelle/mensch';
import type { Menschfigur } from './modelle/auswahl';
import { KOERBCHEN } from './modelle/koerbchen';
import { hub, schlupfhaltung, weiseVon } from './schlupf';
import { ortVon, type Ablaufbild } from './spielablauf';

/** `rest`: Sekunden, bis ein Umgeworfener wieder steht. `schlupf`: in welches Versteck er gerade schlüpft oder aus welchem heraus. */
export interface Haltungslage { zustand: MenschZustand; tempo: number; amBoden: boolean; hoch?: number; rest?: number; schlupf?: Pick<Schlupf, 'ding' | 'raus'> | null }

/** Welche Haltung das Modell zeigt und wie schnell. */
export function haltungAus(l: Haltungslage): { name: MenschZustandsname; tempo: number } {
  if (l.zustand === 'zieht_hoch') return { name: 'zieht_hoch', tempo: (l.hoch ?? 0) / KANTE.dauer };
  if (l.zustand === 'geworfen') return l.amBoden ? { name: 'liegt', tempo: l.rest ?? SCHLAG.liegen } : { name: 'fliegt', tempo: l.tempo };
  if (l.zustand === 'schluepft') return { name: l.schlupf ? schlupfhaltung(l.schlupf.ding, l.schlupf.raus) : 'laeuft', tempo: l.tempo };
  return { name: l.zustand, tempo: l.tempo };
}

interface Figur {
  modell: Menschfigur; da: boolean; gehalten: boolean;
  /** Seit wann umgeworfen; `null` = steht auf eigenen Beinen. */
  geworfen: number | null;
  /** Um so viel ist das Bild gegen den Blick der Regeln gedreht: Wer weggeworfen wird, fliegt rücklings vom Einschlag weg. */
  dreh: number;
  /** Unterwegs in ein Versteck oder heraus, und wie lange schon. */
  schlupf: { ding: number; raus: boolean; seit: number } | null;
}
/** So schnell dreht sich die Figur in die Flugrichtung und nach dem Aufstehen wieder zurück. */
const DREHRATE = 13;

export class Figuren {
  readonly gruppe = new Group();
  /** Runde Flecken unter den Füßen: x, y, z, Größe. */
  readonly flecken: [number, number, number, number][] = [];
  private readonly liste = new Map<MenschId, Figur>();

  /** `modelle`: je Skin eines. `beiSchlupf`: Eben beginnt jemand, in dieses Versteck zu schlüpfen oder heraus. Das Versteck soll sich im selben Bild rühren. */
  constructor(private readonly modelle: ReadonlyMap<number, Menschfigur>, private readonly beiSchlupf?: (ding: number, raus: boolean, ort: Punkt) => void) {
    for (const { gruppe } of modelle.values()) { gruppe.visible = false; this.gruppe.add(gruppe); }
    for (const id of [0, 1, 2, 3, 4] as const) this.liste.set(id, { modell: modelle.get(id)!, da: false, gehalten: false, geworfen: null, dreh: 0, schlupf: null });
  }

  /**
   * Gibt jedem das Modell seines Skins. In der Runde steht der fest; erst mit der nächsten tauschen sie, und dann fängt jedes von vorn an.
   * Nummern ohne Sitz nehmen, was übrig bleibt: Teilten sie sich ein Modell mit jemandem, versteckten sie ihn.
   */
  private besetze(sitze: readonly Sitz[]): void {
    const skins = verteileSkins([...this.liste.keys()].map((id) => sitze.find((s) => s.mensch === id)?.skin ?? null));
    for (const [id, f] of this.liste) {
      const modell = this.modelle.get(skins[id]!)!;
      if (modell === f.modell) continue;
      f.modell.gruppe.visible = false;
      f.modell.umrande(false);
      modell.gruppe.scale.setScalar(1);
      modell.gruppe.rotation.set(0, 0, 0);
      Object.assign(f, { modell, da: false, gehalten: false, geworfen: null, dreh: 0, schlupf: null });
    }
  }

  umrande(id: MenschId, an: boolean): void { this.liste.get(id)?.modell.umrande(an); }
  gruppeVon(id: number): Group | null { const f = this.liste.get(id as MenschId); return f?.da ? f.modell.gruppe : null; }

  /** `haelt`: Das Alien hat sie in der Hand, dann bestimmt dessen Hand den Ort. `ebene`: Wer selbst im Tunnel oder im Rohr ist, sieht nur, wer auch dort ist. */
  stelle(b: Ablaufbild, dt: number, haelt: (id: number) => boolean, eigeneZeigen: boolean, fest: readonly Flaeche[], ebene: Ebene = 'oben'): void {
    this.flecken.length = 0;
    this.besetze(b.neu.sitze);
    const ich = b.neu.ich.mensch;
    for (const [id, f] of this.liste) {
      const eigen = id === ich ? b.eigen : null, m = (eigen ? b.neu : b.bis).menschen.find((e) => e.id === id), o = eigen ?? ortVon(b.von, b.bis, b.t, id);
      const { gruppe } = f.modell, inHand = haelt(id);
      f.da = m !== undefined && o !== null;
      if (!f.da && !inHand) {
        // Wer raus ist, sitzt als Haustier im Körbchen.
        gruppe.visible = ebene === 'oben' && b.neu.stand.some((s) => s.id === id && s.lage === 'raus');
        if (!gruppe.visible) continue;
        const korb = KOERBCHEN[id];
        gruppe.position.set(korb.x, korb.y, korb.z);
        gruppe.rotation.set(0, 0, 0);
        gruppe.scale.setScalar(1);
        Object.assign(f, { gehalten: false, geworfen: null, dreh: 0, schlupf: null });
        f.modell.zustand('sitzt');
        f.modell.unangreifbar(false);
        f.modell.aktualisieren(dt);
        continue;
      }
      gruppe.visible = id === ich ? eigeneZeigen || inHand : o === null ? ebene === 'oben' : ebene === 'oben' ? ebeneVon(o.y) !== 'rohr' : ebeneVon(o.y) === ebene;
      if (!m || !o) { f.modell.aktualisieren(dt); continue; }

      if (f.gehalten && !inHand) { gruppe.scale.setScalar(1); gruppe.rotation.set(0, 0, 0); }
      f.gehalten = inHand;
      const l = eigen && !eigen.gefuehrt ? eigen.figur : m;
      const hoch = inHand ? 0 : this.schluepfe(f, l.schlupf, o, dt);
      if (!inHand) {
        this.drehe(f, l.zustand === 'geworfen', o.x - gruppe.position.x, o.z - gruppe.position.z, o.winkel, dt);
        gruppe.position.set(o.x, bildhoehe(o.y) + hoch, o.z);
        gruppe.rotation.y = o.winkel + f.dreh;
      }

      // Das Knacken kennt nur der Server; die Vorhersage steht dabei bloß still.
      const zustand = l !== m && l.zustand === 'steht' && m.zustand === 'knackt' ? m.zustand : l.zustand;
      const { name, tempo } = haltungAus({ zustand, tempo: l.tempo, amBoden: l.amBoden, hoch: hochVon(l), rest: l.liegt ?? SCHLAG.liegen - (f.geworfen ?? 0), schlupf: l.schlupf });
      f.modell.zustand(name, tempo);
      f.modell.unangreifbar(m.blinkt);
      f.modell.aktualisieren(dt);

      if (gruppe.visible && !inHand && l.gang === null) {
        const p = gruppe.position, y = l.amBoden || p.y < -0.5 ? p.y - hoch : flaecheUnter(p.x, p.z, p.y + 0.1, fest)?.y ?? 0;
        // Je höher der Sprung, desto kleiner der Fleck: Daran sieht man, wie weit es hinabgeht.
        this.flecken.push([p.x, y, p.z, 0.8 * Math.max(0.45, 1 - (p.y - y) * 0.16)]);
      }
    }
  }

  /** Merkt sich, seit wann, und liefert, wie hoch über dem Boden sie dabei ist. */
  private schluepfe(f: Figur, s: Pick<Schlupf, 'ding' | 'raus'> | null, ort: Punkt, dt: number): number {
    if (!s) { f.schlupf = null; return 0; }
    if (f.schlupf?.ding === s.ding && f.schlupf.raus === s.raus) f.schlupf.seit += dt;
    else { f.schlupf = { ding: s.ding, raus: s.raus, seit: 0 }; this.beiSchlupf?.(s.ding, s.raus, ort); }
    return hub(weiseVon(s.ding), f.schlupf.seit);
  }

  /** `dx`, `dz`: Weg seit dem letzten Bild. */
  private drehe(f: Figur, geworfen: boolean, dx: number, dz: number, winkel: number, dt: number): void {
    f.geworfen = geworfen ? (f.geworfen ?? 0) + dt : null;
    let ziel = 0;
    if (geworfen) {
      ziel = f.dreh;
      const weit = Math.hypot(dx, dz);
      // Mehr als einen Meter in einem Bild fliegt niemand: Dann wurde die Figur umgesetzt.
      if (weit > 0.02 && weit < 1) { const w = Math.atan2(-dx, -dz) - winkel; ziel = f.dreh + Math.atan2(Math.sin(w - f.dreh), Math.cos(w - f.dreh)); }
    }
    f.dreh += (ziel - f.dreh) * (1 - Math.exp(-DREHRATE * dt));
    if (!geworfen) f.dreh = Math.atan2(Math.sin(f.dreh), Math.cos(f.dreh));
  }
}

const hochVon = (l: MenschSicht | { hochzug: { von: { y: number }; nach: { y: number } } | null }): number =>
  'hochzug' in l && l.hochzug ? l.hochzug.nach.y - l.hochzug.von.y : 0;
