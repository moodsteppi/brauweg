/**
 * Die Klaviermatte: Es leuchten immer genau die Tasten, auf denen jemand steht. Sie spielt keine Szene ab wie die anderen Krachmacher
 * (krachbewegung.ts), sie folgt den Füßen: Wer stehen bleibt, hält seine Tasten unten, wer darüberläuft, spielt sie der Reihe nach, und wer
 * darüberspringt, keine. Drückt sich eine Taste, steigt eine Note aus ihr auf, und sie klingt einmal (krachklang.ts).
 *
 * Alles steht im Maß der Matte: der Ursprung ist ihre Mitte am Boden, x läuft längs, Taste 0 liegt links. Gebaut wird sie in krachzeug.ts.
 */
import { Matrix4 } from 'three';

import { klemme, lage, mische, wuerfel } from '../../modelle/stil-haus';

/** So hoch über dem Boden liegt alles, was Krach macht: Teppiche, Schnee und Schwellen bleiben darunter. */
export const LIEGT = 0.045;
export const TASTEN = 8, NOTEN = 4;
/** So lange (s) steigt eine Note. */
export const NOTENZEIT = 1.15;
/** So weit reicht ein Stand nach links und rechts: Meist ist das eine Taste, dazwischen sind es zwei. `haengt`: So viel weiter, bis eine gedrückte loslässt, sonst flackerte sie an der Fuge. */
export const FUSS = { weit: 0.1, haengt: 0.03 } as const;
/** So lange bleibt eine Taste mindestens unten (s). Im vollen Lauf ist man in 70 ms über ihr hinweg, das sähe niemand. */
export const HAELT = 0.12;
/** So lange federt sie nach (s). */
const FEDERT = 0.3;

const groesse = (breit: number, hoch = breit, tief = breit): Matrix4 => new Matrix4().makeScale(breit, hoch, tief);
const breit = (lang: number): number => (lang - 0.24) / TASTEN;
export const tastenort = (lang: number, i: number): number => (i - (TASTEN - 1) / 2) * breit(lang);
/** Die Matte und ihre acht Tasten, wie sie liegen, wenn niemand darauf steht. */
export const klavierruhe = (lang: number): Matrix4[] => [lage(0, LIEGT, 0), ...Array.from({ length: TASTEN }, (_, i) => lage(tastenort(lang, i), LIEGT + 0.012, 0))];

/** Steht jemand, der längs bei `x` steht, auf dieser Taste? Am Rand der Matte ist es die äußerste. */
export function stehtAuf(lang: number, taste: number, x: number, weit: number = FUSS.weit): boolean {
  const rand = tastenort(lang, TASTEN - 1);
  return Math.abs(klemme(x, -rand, rand) - tastenort(lang, taste)) < breit(lang) / 2 + weit;
}

/** Eine Taste, `seit` Sekunden nachdem sie hinunterging oder losgelassen wurde. Gedrückt liegt sie auf dem Rücken, denn der ist bunt und leuchtet. */
export function tastenlage(ruhe: Matrix4, unten: boolean, seit: number): Matrix4 {
  if (unten) return ruhe.clone().multiply(lage(0, 0.004, 0, 0, Math.PI)).multiply(groesse(1, 0.1, 1));
  if (seit >= FEDERT) return ruhe.clone();
  return ruhe.clone().multiply(lage(0, 0.09 * Math.exp(-16 * seit) * Math.abs(Math.sin(30 * seit)) * (1 - seit / FEDERT), 0));
}

const weich = (t: number): number => { const s = klemme(t); return s * s * (3 - 2 * s); };
/** Eine Note aus Papier, `t` Sekunden nachdem ihre Taste hinunterging: Sie wächst vor oder hinter den Füßen aus ihr, schaukelt hoch und ist fort. */
export function note(t: number, taste: number, welche: number, lang: number): Matrix4 {
  const s = (t - 0.03) / (NOTENZEIT - 0.03);
  if (!(s > 0 && s < 1)) return groesse(0);
  const z = wuerfel(taste * 7 + welche), dreh = z() * Math.PI * 2, seite = welche % 2 ? 1 : -1, g = weich(s / 0.12) * (1 - weich((s - 0.8) / 0.2)), schaukelt = Math.sin(s * 9 + dreh);
  return lage(tastenort(lang, taste) + 0.12 * schaukelt * s, LIEGT + 0.1 + 1.25 * (1 - (1 - s) ** 1.7), seite * mische(0.3, 0.42, s), dreh + 1.6 * s, 0, 0.35 * schaukelt).multiply(groesse(g));
}

/** Was auf einer Matte gerade los ist. */
export class Klaviatur {
  private readonly steht = Array.from({ length: TASTEN }, () => false);
  readonly unten = Array.from({ length: TASTEN }, () => false);
  readonly seit = Array.from({ length: TASTEN }, () => Infinity);
  readonly noten = Array.from({ length: NOTEN }, () => ({ taste: 0, seit: Infinity }));

  /** `fluegge`: Es steigen Noten auf. Wer „weniger Bewegung“ eingestellt hat, sieht nur die Tasten. */
  constructor(private readonly lang: number, private readonly fluegge: boolean) {}

  /** Hier (längs) stehen gerade alle, die darauf sind. Liefert die Tasten, die eben hinuntergingen. */
  betritt(orte: readonly number[]): number[] {
    const neu: number[] = [];
    for (let i = 0; i < TASTEN; i++) {
      const war = this.unten[i]!;
      this.steht[i] = orte.some((x) => stehtAuf(this.lang, i, x, war ? FUSS.weit + FUSS.haengt : FUSS.weit));
      if (war || !this.steht[i]) continue;
      this.unten[i] = true; this.seit[i] = 0; neu.push(i);
      // Steigen gerade alle vier, bleibt es bei denen: Eine davon mitten im Flug zu versetzen, sähe man.
      const frei = this.fluegge ? this.noten.find((n) => n.seit === Infinity) : undefined;
      if (frei) { frei.taste = i; frei.seit = 0; }
    }
    return neu;
  }
  /** Rührt sich nichts und steht niemand darauf? */
  get ruht(): boolean { return this.seit.every((s) => s === Infinity) && this.noten.every((n) => n.seit === Infinity); }
  aktualisieren(dt: number): void {
    for (let i = 0; i < TASTEN; i++) {
      this.seit[i]! += dt;
      if (this.unten[i]) { if (!this.steht[i] && this.seit[i]! >= HAELT) { this.unten[i] = false; this.seit[i] = 0; } }
      else if (this.seit[i]! >= FEDERT) this.seit[i] = Infinity;
    }
    for (const n of this.noten) if ((n.seit += dt) >= NOTENZEIT) n.seit = Infinity;
  }
  neu(): void { this.steht.fill(false); this.unten.fill(false); this.seit.fill(Infinity); for (const n of this.noten) n.seit = Infinity; }
}
