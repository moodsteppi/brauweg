/**
 * Was man spürt, und dass es nie zu viel wird. Alles, was im Spiel vibriert, geht hier hindurch: am Handy über `vibriere` (fuehlen.ts), mit
 * dem Controller in der Hand über dessen zwei Motoren. Welches von beiden, sagt eingabe/geraet.ts.
 *
 * Dauerbrummen stumpft ab. Deshalb gibt es je Sekunde nur ein kleines Stück davon, Wichtiges bekommt mehr als Beiwerk und unterbricht es,
 * nie umgekehrt.
 */
import { vibriere } from '../../../fuehlen';
import { holeGeraet } from '../eingabe/geraet';
import { padInDerHand } from '../eingabe/padquelle';

/** 0 das Ticken des eigenen Knopfs, 1 was ringsum geschieht, 2 was einen angeht, 3 was die Runde entscheidet. */
export type Rang = 0 | 1 | 2 | 3;
export interface Puls {
  /** Millisekunden, wie sie sich am Handy anfühlen sollen. Der Controller läuft träger an und bekommt etwas mehr. */
  ms: number;
  /** 0 bis 1. Das Handy kennt keine Stärke; dort wird aus wenig Kraft ein kürzerer Schlag. */
  kraft: number;
  /** Ein helles Klicken statt eines dumpfen Schlags: der kleine Motor im rechten Griff. */
  fein?: boolean;
  /** Stille danach. */
  pause?: number;
}
export interface Gefuehl {
  rang: Rang;
  pulse: readonly Puls[];
  /** Am Handy genau dieses Muster. Für die Knöpfe: Dort ist jedes einzelne auf die Stufen der iOS-App geschnitten. */
  handy?: number | readonly number[];
}

/** So viele Millisekunden darf es in jeder Sekunde höchstens brummen, je Rang. */
const JE_SEKUNDE = [160, 240, 420, 720] as const;
/** So viele Schläge nimmt die iOS-App in fünf Sekunden an, danach keinen mehr. Damit das Wichtige noch durchkommt, hört das andere früher auf. */
const JE_FUENF = [5, 5, 8, 10] as const;

const spanne = (g: Gefuehl): number => g.pulse.reduce((s, p) => s + p.ms + (p.pause ?? 0), 0);
const brummt = (g: Gefuehl): number => g.pulse.reduce((s, p) => s + p.ms, 0);
const wucht = (g: Gefuehl): number => Math.max(0, ...g.pulse.map((p) => p.kraft));

/** Reine Rechnung, Zeit in Millisekunden von außen. */
export class Drossel {
  private laeuft: { rang: Rang; wucht: number; bis: number } | null = null;
  private war: { um: number; ms: number; schlaege: number }[] = [];
  /** `knapp`: in der iOS-App, wo auch die Zahl der Schläge zählt. */
  constructor(private readonly knapp: () => boolean = () => false) {}

  darf(g: Gefuehl, jetzt: number): boolean {
    const l = this.laeuft;
    if (l && jetzt < l.bis && (g.rang < l.rang || (g.rang === l.rang && wucht(g) <= l.wucht))) return false;
    this.war = this.war.filter((w) => jetzt - w.um < 5000);
    const eben = this.war.filter((w) => jetzt - w.um < 1000).reduce((s, w) => s + w.ms, 0);
    // Ein einzelnes langes Gefühl darf sein; es darf nur nicht ins nächste übergehen.
    if (eben > 0 && eben + brummt(g) > JE_SEKUNDE[g.rang]) return false;
    if (this.knapp() && this.war.reduce((s, w) => s + w.schlaege, 0) + g.pulse.length > JE_FUENF[g.rang]) return false;
    this.war.push({ um: jetzt, ms: brummt(g), schlaege: g.pulse.length });
    this.laeuft = { rang: g.rang, wucht: wucht(g), bis: jetzt + spanne(g) };
    return true;
  }
  neu(): void { this.laeuft = null; this.war = []; }
}

/**
 * Ein Puls am Handy. Die iOS-App macht aus höchstens 20 ms einen Tick, aus weniger als 60 einen leichten und aus mehr einen starken Schlag; auf
 * Android ist länger auch stärker. Beides trifft dieselbe Zahl.
 */
export function amHandy({ ms, kraft }: Puls): number {
  const n = ms * (0.45 + 0.55 * kraft);
  return Math.round(kraft < 0.34 ? Math.min(20, Math.max(8, n)) : kraft < 0.67 ? Math.min(55, Math.max(22, n)) : Math.max(60, n));
}
export const handymuster = (g: Gefuehl): number | readonly number[] =>
  g.handy ?? (g.pulse.length === 1 ? amHandy(g.pulse[0]!) : g.pulse.flatMap((p, i) => (i < g.pulse.length - 1 ? [amHandy(p), Math.max(25, p.pause ?? 0)] : [amHandy(p)])));

/** Ein Puls am Controller: links der schwere Motor, rechts der feine. Unter 45 ms kommt keiner davon in Schwung. */
export function amPad({ ms, kraft, fein }: Puls): { duration: number; strongMagnitude: number; weakMagnitude: number } {
  const k = Math.min(1, Math.max(0, kraft)), rund = (n: number): number => Math.round(n * 100) / 100;
  return { duration: Math.round(Math.max(45, ms * 1.25)), strongMagnitude: rund(fein ? k * 0.15 : k), weakMagnitude: rund(fein ? k : k * 0.4) };
}

interface Motor { playEffect?(art: 'dual-rumble', wie: Record<string, number>): Promise<unknown>; reset?(): Promise<unknown>; pulse?(kraft: number, ms: number): Promise<unknown> }
/** Chrome, Edge und Safari kennen zwei Motoren, Firefox nur einen. */
const motorVon = (p: Gamepad | null): Motor | null => {
  const g = p as (Omit<Gamepad, 'vibrationActuator'> & { vibrationActuator?: Motor | null; hapticActuators?: readonly Motor[] }) | null;
  return g?.vibrationActuator ?? g?.hapticActuators?.[0] ?? null;
};
export const padRuettelt = (): boolean => motorVon(padInDerHand()) !== null;

const inDerApp = (): boolean => typeof (globalThis as { BrauwegNativ?: unknown }).BrauwegNativ === 'object';
const drossel = new Drossel(inDerApp);
let folge = 0;
function ruettlePad(g: Gefuehl): void {
  const motor = motorVon(padInDerHand()), nr = ++folge;
  if (!motor) return;
  let ab = 0;
  for (const p of g.pulse) {
    const wie = amPad(p), los = (): void => {
      // Inzwischen kam etwas Wichtigeres.
      if (nr !== folge) return;
      try { void (motor.playEffect?.('dual-rumble', { startDelay: 0, ...wie }) ?? motor.pulse?.(Math.max(wie.strongMagnitude, wie.weakMagnitude), wie.duration))?.catch(() => undefined); } catch { /* Beiwerk. */ }
    };
    if (ab === 0) los(); else setTimeout(los, ab);
    ab += wie.duration + (p.pause ?? 0);
  }
}

/** Gibt es weiter, wenn gerade Platz dafür ist. Den Schalter im Menü fragt fuehlbar.ts vorher. */
export function gib(g: Gefuehl): boolean {
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return false;
  const pad = holeGeraet() === 'pad';
  // Ein Tastendruck am Controller fühlt sich schon wie einer an.
  if (pad && g.rang === 0) return false;
  if (!drossel.darf(g, performance.now())) return false;
  if (pad) ruettlePad(g); else vibriere(handymuster(g));
  return true;
}
/** Sofort still: Der Schalter wurde umgelegt, oder die Runde ist vorbei. */
export function ruhig(): void {
  folge++;
  drossel.neu();
  void motorVon(padInDerHand())?.reset?.().catch(() => undefined);
}
