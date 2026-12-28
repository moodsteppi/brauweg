/** Stellt die Menschen hin: Ort, Haltung, Schatten. Regeln kennt diese Datei keine. */
import { Group } from 'three';

import { flaecheUnter } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { Flaeche, MenschId, MenschSicht, MenschZustand } from '@brauweg/schuhkarton-kern/jagd/typen';
import { KANTE, SCHLAG } from '@brauweg/schuhkarton-kern/jagd/werte';

import type { MenschZustandsname } from '../modelle/mensch';
import type { Menschfigur } from './modelle/auswahl';
import { GLASINNEN, GLASPLAETZE } from './modelle/glas';
import { KOERBCHEN } from './modelle/koerbchen';
import { ortVon, type Ablaufbild } from './spielablauf';

/** `rest`: Sekunden, bis ein Umgeworfener wieder steht. */
export interface Haltungslage { zustand: MenschZustand; tempo: number; amBoden: boolean; hoch?: number; rest?: number }

/** Welche Haltung das Modell zeigt und wie schnell. */
export function haltungAus(l: Haltungslage): { name: MenschZustandsname; tempo: number } {
  if (l.zustand === 'zieht_hoch') return { name: 'zieht_hoch', tempo: (l.hoch ?? 0) / KANTE.dauer };
  if (l.zustand === 'geworfen') return l.amBoden ? { name: 'liegt', tempo: l.rest ?? SCHLAG.liegen } : { name: 'fliegt', tempo: l.tempo };
  return { name: l.zustand, tempo: l.tempo };
}

interface Figur {
  modell: Menschfigur; da: boolean; gehalten: boolean;
  /** Seit wann umgeworfen; `null` = steht auf eigenen Beinen. */
  geworfen: number | null;
  /** Um so viel ist das Bild gegen den Blick der Regeln gedreht: Wer weggeworfen wird, fliegt rücklings vom Einschlag weg. */
  dreh: number;
}
/** So schnell dreht sich die Figur in die Flugrichtung und nach dem Aufstehen wieder zurück. */
const DREHRATE = 13;

export class Figuren {
  readonly gruppe = new Group();
  /** Runde Flecken unter den Füßen: x, y, z, Größe. */
  readonly flecken: [number, number, number, number][] = [];
  private readonly liste = new Map<MenschId, Figur>();

  constructor(modelle: ReadonlyMap<number, Menschfigur>) {
    for (const [id, modell] of modelle) {
      modell.gruppe.visible = false;
      this.gruppe.add(modell.gruppe);
      this.liste.set(id as MenschId, { modell, da: false, gehalten: false, geworfen: null, dreh: 0 });
    }
  }

  gruppeVon(id: number): Group | null { const f = this.liste.get(id as MenschId); return f?.da ? f.modell.gruppe : null; }

  /** `haelt`: Das Alien hat sie in der Hand, dann bestimmt dessen Hand den Ort. `unten`: Man selbst ist im Tunnel und sieht nur, wer auch dort ist. */
  stelle(b: Ablaufbild, dt: number, haelt: (id: number) => boolean, eigeneZeigen: boolean, fest: readonly Flaeche[], unten = false): void {
    this.flecken.length = 0;
    const ich = b.neu.ich.mensch;
    for (const [id, f] of this.liste) {
      const eigen = id === ich ? b.eigen : null, m = (eigen ? b.neu : b.bis).menschen.find((e) => e.id === id), o = eigen ?? ortVon(b.von, b.bis, b.t, id);
      const { gruppe } = f.modell, inHand = haelt(id);
      f.da = m !== undefined && o !== null;
      if (!f.da && !inHand) {
        // Wer raus ist, sitzt als Haustier im Körbchen.
        gruppe.visible = !unten && b.neu.stand.some((s) => s.id === id && s.lage === 'raus');
        if (!gruppe.visible) continue;
        const korb = KOERBCHEN[id];
        gruppe.position.set(korb.x, korb.y, korb.z);
        gruppe.rotation.set(0, 0, 0);
        gruppe.scale.setScalar(1);
        Object.assign(f, { gehalten: false, geworfen: null, dreh: 0 });
        f.modell.zustand('sitzt');
        f.modell.unangreifbar(false);
        f.modell.aktualisieren(dt);
        continue;
      }
      gruppe.visible = id === ich ? eigeneZeigen || inHand : !unten || (o !== null && o.y < -0.5);
      if (!m || !o) { f.modell.aktualisieren(dt); continue; }

      if (f.gehalten && !inHand) { gruppe.scale.setScalar(1); gruppe.rotation.set(0, 0, 0); }
      f.gehalten = inHand;
      const l = eigen && !eigen.gefuehrt ? eigen.figur : m;
      const glas = m.imGlas === null ? undefined : b.bis.glaeser.find((g) => g.nr === m.imGlas);
      if (!inHand) {
        if (glas) {
          const [x, z] = GLASPLAETZE[glas.insassen.length]?.[glas.insassen.indexOf(id)] ?? [0, 0];
          gruppe.position.set(glas.x + x, GLASINNEN.boden, glas.z + z);
        } else {
          this.drehe(f, l.zustand === 'geworfen', o.x - gruppe.position.x, o.z - gruppe.position.z, o.winkel, dt);
          gruppe.position.set(o.x, o.y, o.z);
        }
        gruppe.rotation.y = o.winkel + f.dreh;
      }

      // Befreien und Knacken kennt nur der Server; die Vorhersage steht dabei bloß still.
      const zustand = l !== m && l.zustand === 'steht' && (m.zustand === 'befreit' || m.zustand === 'knackt') ? m.zustand : l.zustand;
      const { name, tempo } = haltungAus({ zustand, tempo: l.tempo, amBoden: l.amBoden, hoch: hochVon(l), rest: SCHLAG.liegen - (f.geworfen ?? 0) });
      f.modell.zustand(name, tempo);
      f.modell.unangreifbar(m.blinkt);
      f.modell.aktualisieren(dt);

      if (gruppe.visible && !glas && !inHand && l.gang === null) {
        const p = gruppe.position, y = l.amBoden || p.y < -0.5 ? p.y : flaecheUnter(p.x, p.z, p.y + 0.1, fest)?.y ?? 0;
        // Je höher der Sprung, desto kleiner der Fleck: Daran sieht man, wie weit es hinabgeht.
        this.flecken.push([p.x, y, p.z, 0.8 * Math.max(0.45, 1 - (p.y - y) * 0.16)]);
      }
    }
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
