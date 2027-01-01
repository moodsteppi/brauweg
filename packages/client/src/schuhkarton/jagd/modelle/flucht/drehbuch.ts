/**
 * Woraus jeder Fluchtfilm gemacht ist: was in einem Bild steht, wie Einstellungen aneinandergereiht werden und wie die Kamera neben etwas herfährt. Nur Rechnen, ohne three.js.
 * Die Filme selbst stehen in ablauf.ts und, für die drei Wege aus dem Wildgarten, in wild.ts; der auf der Kreatur in momo.ts.
 */
import type { Punkt, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

import type { MenschZustandsname } from '../../../modelle/mensch';
import { GRIFFHOEHE } from '../../../modelle/mensch/fluchthaltungen';
import { klemme, mische } from '../../../modelle/stil-haus';
import type { Stelle, Stuetze } from '../../filmweg';
import type { Klangname } from '../../klang/rezepte';
import type { Pose } from '../kreatur';
import { bodenhoehe } from '../umgebung';
import type { Beutelbild } from './beutel';
import type { Wildbild } from './wild';
import type { Wurmbild } from './wurm';

/** Was nur in den Filmen vorkommt. Von manchem gibt es mehrere. */
export const MENGE = { samen: 6, huegel: 13, gans: 3, blase: 9, kueken: 3, herz: 4 } as const;
export type Requisit = 'maus' | 'schirm' | 'pusteblume' | 'buegel' | 'leine' | 'deckel' | 'gully' | 'boot' | 'seife' | 'schwall' | 'schaufel' | 'laub' | 'gras' | 'flieger' | 'nest' | 'mond' | `herz${number}` | `gans${number}` | `samen${number}` | `huegel${number}` | `blase${number}` | `kueken${number}`;
export interface Teil extends Punkt3 { gier?: number; neigt?: number; rollt?: number; /** 1 = so groß wie gebaut. */ gross?: number; /** Nur längs z gestreckt. */ lang?: number }
export interface Fluchtbild {
  /** Der Entkommene; `null`: gerade nicht zu sehen. `neigt` und `rollt` um die Hüfte. */
  figur: (Punkt3 & { gier: number; neigt?: number; rollt?: number; haltung: MenschZustandsname; tempo: number; /** 1 = so groß wie sonst. */ gross?: number; /** Der Länge nach gezogen: Im Sog des Wurmlochs wird er wie Kaugummi. */ lang?: number }) | null;
  /** Das Spielzeugauto; dann sitzt er darin. */
  flitzer?: (Punkt3 & { winkel: number; tempo: number; /** Er sitzt noch nicht darin. */ leer?: boolean }) | undefined;
  /** Das Auto der Nachbarn; ohne das fährt es, wie es immer fährt. */
  wagen?: Punkt | undefined;
  teile: Partial<Record<Requisit, Teil>>;
  /** Die Kulisse der drei Fluchten aus dem Wildgarten (wild.ts). */
  wild?: Wildbild;
  /** Was nur im Film durch den Filter vorkommt (beutel.ts). */
  beutel?: Beutelbild;
  /** Der Weg durch das Wurmloch und die Kapsel danach (wurm.ts). */
  wurm?: Wurmbild;
  /** Die Kreatur, wenn sie mitspielt; ohne das ist sie dort, wo sie nach den Regeln ist. */
  momo?: Pose | undefined;
  /** 0 = Tag wie sonst, 1 = der Himmel und das Licht am Abend. */
  abend?: number | undefined;
  /** Durch das hohe Gras läuft etwas: wo es jetzt ist und wo es eben war. Die Halme weichen aus und schwingen nach. */
  streift?: readonly Punkt[] | undefined;
}
/** Ein Augenblick, in dem etwas zu hören oder zu spüren ist. `staub` und `beben` von 0 bis 1; `teile`: So viele Fetzen in diesen Farben fliegen. */
export interface Fluchtmarke { um: number; ort: Punkt3; klang?: Klangname; staerke?: number; hoehe?: number; staub?: number; beben?: number; teile?: { zahl: number; farben: readonly string[]; wucht: number; gross: number } }
export interface Flucht {
  dauer: number;
  /** Zu diesen Zeiten springt die Kamera in die nächste Einstellung. */
  schnitte: readonly number[];
  stuetzen: readonly Stuetze[];
  /** Je Einstellung die Stütze, die als stehendes Bild gilt, wenn weniger Bewegung eingestellt ist. */
  steht: readonly number[];
  bild: (t: number) => Fluchtbild;
  marken: readonly Fluchtmarke[];
}

export const RUND = Math.PI * 2, R = Math.PI / 2;
/** Eine Einstellung. `steht` (s): So sieht sie als stehendes Bild aus, wenn weniger Bewegung eingestellt ist. */
export interface Einstellung { stuetzen: readonly Stuetze[]; steht: number }
/** Setzt den Film aus seinen Einstellungen zusammen; geschnitten wird dort, wo die nächste anfängt. */
export function film(dauer: number, szenen: readonly Einstellung[], bild: Flucht['bild'], marken: readonly Fluchtmarke[]): Flucht {
  const stuetzen = szenen.flatMap((e) => e.stuetzen);
  return { dauer, schnitte: szenen.slice(1).map((e) => e.stuetzen[0]!.t), stuetzen, steht: szenen.map((e) => stuetzen.findIndex((s) => s.t >= e.steht - 1e-9)), bild, marken };
}
/** Die Kamera fährt neben etwas her: `ort` sagt, wo sie gerade ist, `offen` geht vom ersten zum zweiten Wert. Alle Stützen teilen sich ein Ziel, gerechnet wird es je Bild einmal. */
export function mitfahrt(von: number, bis: number, [offen, zuletzt]: readonly [number, number], ort: (t: number, u: number) => Stelle, ziel: (t: number) => Stelle): Stuetze[] {
  const n = Math.ceil((bis - von) / 0.12);
  let wann = NaN, wo: Stelle = [0, 0, 0];
  const einmal = (t: number): Stelle => { if (t !== wann) { wann = t; wo = ziel(t); } return wo; };
  return Array.from({ length: n + 1 }, (_, i) => { const u = i / n, t = von + (bis - 0.01 - von) * u; return { t, ort: ort(t, u), ziel: einmal, offen: mische(offen, zuletzt, u) }; });
}
export const stufe = (a: number, b: number, t: number): number => { const u = klemme((t - a) / (b - a)); return u * u * (3 - 2 * u); };
export const stelle = ({ x, y, z }: Punkt3, hoch = 0): Stelle => [x, y + hoch, z];
/** Ein Satz von `a` nach `b`, `hoch` Meter über die gerade Linie. */
export const satz = (a: Punkt3, b: Punkt3, hoch: number, u: number): Punkt3 => ({ x: mische(a.x, b.x, u), y: mische(a.y, b.y, u) + hoch * 4 * u * (1 - u), z: mische(a.z, b.z, u) });
/** Geneigt wird eine Figur um die Hüfte, so hoch über den Füßen (figuren.ts); ein Reittier dagegen um seinen eigenen Ort. */
export const HUEFTE = 0.55;
/** Wo die Füße dessen sind, der aufsitzt: `y` hoch und `z` hinter der Mitte. Er geht jede Bewegung mit, als wäre er angewachsen, sonst rutschte er bei jedem Satz über den Rücken. */
export function aufgesessen(auf: Teil, y: number, z: number): Punkt3 {
  const { gier = 0, neigt = 0, rollt = 0 } = auf, seit = -y * Math.sin(rollt), hoch = y * Math.cos(rollt) + HUEFTE, vor = hoch * Math.sin(neigt) - z * Math.cos(neigt);
  return { x: auf.x + Math.cos(gier) * seit + Math.sin(gier) * vor, y: auf.y + hoch * Math.cos(neigt) + z * Math.sin(neigt) - HUEFTE, z: auf.z - Math.sin(gier) * seit + Math.cos(gier) * vor };
}
/** Wer an etwas hängt, das bei `an` an der Leine sitzt, ist mit dem Bügel ein einziges Pendel, sonst rutschten die Hände von der Stange. Gedreht wird die Figur um die Hüfte (figuren.ts). */
export const pendel = (an: Punkt3, neigt: number, gier: number): Punkt3 => { const lang = STANGE + GRIFFHOEHE - HUEFTE; return { x: an.x - Math.sin(gier) * Math.sin(neigt) * lang, y: an.y - Math.cos(neigt) * lang - HUEFTE, z: an.z - Math.cos(gier) * Math.sin(neigt) * lang }; };
/** So weit hängt die Stange des Kleiderbügels unter der Leine. */
export const STANGE = 0.6;
/** Stellt es auf die Wiese: Hinten steigt sie an. */
export const amBoden = (p: Punkt3): Punkt3 => ({ ...p, y: p.y + Math.max(0, bodenhoehe(p.x, p.z)) });
