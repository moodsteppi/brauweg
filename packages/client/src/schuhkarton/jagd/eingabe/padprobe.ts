/** Ein nachgestellter Controller für Tests: Er steckt in `navigator.getGamepads`, und das Spiel fragt ihn ab wie einen echten. */
import { PADKNOEPFE, knopfNummer, type Padknopf } from './padwerte';
import { padFamilie } from '../../../eingabe/pads';

export const KENNUNG = {
  xbox: 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)',
  playstation: 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)',
  nintendo: 'Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)',
} as const;
export class Probepad {
  readonly mapping = 'standard';
  readonly connected = true;
  readonly timestamp = 0;
  readonly index = 0;
  axes = [0, 0, 0, 0];
  buttons = PADKNOEPFE.map(() => ({ pressed: false, touched: false, value: 0 }));
  /** Alles, was gerüttelt wurde. */
  readonly geruettelt: { duration: number; strongMagnitude: number; weakMagnitude: number }[] = [];
  readonly vibrationActuator = { playEffect: (_art: string, wie: Record<string, number>): Promise<string> => { this.geruettelt.push(wie as never); return Promise.resolve('complete'); }, reset: (): Promise<string> => Promise.resolve('complete') };
  constructor(public id: string = KENNUNG.xbox) {}

  /** Steckt ihn an; zurück kommt, wie man ihn wieder abzieht. */
  steck(): () => void {
    let da = true;
    Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => (da ? [this] : []) });
    window.dispatchEvent(new Event('gamepadconnected'));
    return () => { da = false; };
  }
  knopf(k: Padknopf, an: boolean | number = true): void { const v = Number(an); this.buttons[knopfNummer(k, padFamilie(this.id))] = { pressed: v > 0.5, touched: v > 0, value: v }; }
  stick(x: number, y: number): void { this.axes[0] = x; this.axes[1] = y; }
  blick(x: number, y: number): void { this.axes[2] = x; this.axes[3] = y; }
  ruhe(): void { this.stick(0, 0); this.blick(0, 0); for (const k of PADKNOEPFE) this.knopf(k, false); }
}
