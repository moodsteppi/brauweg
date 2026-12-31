/**
 * Die eine Stelle, an der das Spiel Controller abfragt, und die Verteilung: Es hört immer nur einer zu. Ein Fenster geht vor dem kleinen
 * Spiel, das vor der Runde, die vor der Seite. Sonst wäre A im Menü zugleich ein Sprung.
 *
 * Wechselt der Empfänger, gilt nichts, was noch von eben unten ist: Der Druck, der ein Schloss öffnet, spielt nicht schon darin mit.
 * Gefragt wird je Bild, und nur solange ein Controller da ist. Anstecken geht jederzeit; der Browser meldet ihn mit dem ersten Knopf.
 */
import { controllerFrei } from '../../../eingabe/belegung';
import { padFamilie, padsJetzt } from '../../../eingabe/pads';
import { holeGeraet, setzeGeraet } from './geraet';
import { liesPad, NULL, ruehrtSich, type Padknopf, type Padstand, type Rohpad } from './padwerte';
import { mitMaus } from './steuerung';

export const RANG = { seite: 0, spiel: 1, kleinesSpiel: 2, fenster: 3 } as const;
export interface Padempfaenger {
  rang: number;
  /** Fehlt: immer dran. */
  dran?(): boolean;
  /** Einmal je Bild, solange er dran ist. `dt` in Sekunden. */
  bild(p: Padstand, dt: number): void;
  /** Ein anderer übernimmt, oder der Controller ist weg: loslassen, was gehalten wird. */
  lass?(): void;
  /** Der rechte Stick bleibt bei der Runde darunter: Wer ein Schloss knackt, will sich trotzdem umsehen. */
  blickFrei?: boolean;
  /** Ein Stick, der beim Übernehmen schon liegt, zählt sofort. Sonst muss er erst einmal in die Mitte. */
  stickSofort?: boolean;
}
interface Pad extends Rohpad { index: number }

/** So nah an der Mitte gilt ein Stick als losgelassen. */
const MITTE = 0.25;

export class Padquelle {
  private readonly alle = new Set<Padempfaenger>();
  private vorn: ReadonlySet<Padempfaenger> = new Set();
  private rang: number | null = null;
  private unten: ReadonlySet<Padknopf> = new Set();
  private readonly stumm = new Set<Padknopf>();
  private stickStumm = false;
  private aktiv: number | null = null;
  private readonly ruhte = new Map<number, boolean>();

  /** Der Controller, mit dem zuletzt jemand etwas getan hat. */
  get index(): number | null { return this.aktiv; }

  empfange(e: Padempfaenger): () => void {
    this.alle.add(e);
    return () => { this.alle.delete(e); if (this.vorn.has(e)) { e.lass?.(); this.vorn = new Set([...this.vorn].filter((x) => x !== e)); } };
  }

  /** `benutzt`: Dieser Controller hat sich eben gerührt. */
  bild(pads: readonly Pad[], dt: number, benutzt: (p: Pad) => void = () => undefined): void {
    for (const p of pads) {
      const da = ruehrtSich(p);
      if (da && this.ruhte.get(p.index) !== false) { this.aktiv = p.index; benutzt(p); }
      this.ruhte.set(p.index, !da);
    }
    const pad = pads.find((p) => p.index === this.aktiv) ?? pads[0];
    if (!pad) { this.weg(); return; }
    const dran = [...this.alle].filter((e) => e.dran?.() ?? true), rang = dran.length ? Math.max(...dran.map((e) => e.rang)) : null;
    if (rang !== this.rang) {
      this.rang = rang;
      const jetzt = new Set(dran.filter((e) => e.rang === rang));
      for (const e of this.vorn) if (!jetzt.has(e)) e.lass?.();
      // Was jetzt noch unten ist, gehört zu eben.
      for (const k of liesPad(pad, new Set()).unten) this.stumm.add(k);
      this.stickStumm = ![...jetzt].some((e) => e.stickSofort);
      this.unten = new Set();
    }
    this.vorn = new Set(dran.filter((e) => e.rang === rang));
    const roh = liesPad(pad, this.unten, this.stumm);
    this.unten = roh.unten;
    if (this.stickStumm && Math.hypot(pad.axes[0] ?? 0, pad.axes[1] ?? 0) < MITTE) this.stickStumm = false;
    const p = this.stickStumm ? { ...roh, links: NULL } : roh;
    for (const e of this.vorn) e.bild(p, dt);
    if (rang !== RANG.kleinesSpiel) return;
    // Menü und Überspringen gehen immer; der Rest gehört dem kleinen Spiel.
    const blickFrei = [...this.vorn].some((e) => e.blickFrei), auch = (s: ReadonlySet<Padknopf>): ReadonlySet<Padknopf> => new Set([...s].filter((k) => k === 'start' || k === 'wahl'));
    const rest: Padstand = { ...p, links: NULL, rechts: blickFrei ? p.rechts : NULL, lt: 0, rt: 0, unten: auch(p.unten), neu: auch(p.neu), los: auch(p.los) };
    for (const e of dran) if (e.rang === RANG.spiel) e.bild(rest, dt);
  }
  /** Kein Controller mehr da. */
  weg(): void {
    for (const e of this.vorn) e.lass?.();
    this.vorn = new Set();
    this.rang = this.aktiv = null;
    this.unten = new Set();
    this.stumm.clear();
    this.ruhte.clear();
  }
}

const quelle = new Padquelle();
export const empfangePad = (e: Padempfaenger): (() => void) => quelle.empfange(e);
/** Der Controller in der Hand, zum Rütteln; null ohne einen. */
export const padInDerHand = (): Gamepad | null => { const da = padsJetzt(); return da.find((p) => p.index === quelle.index) ?? da[0] ?? null; };

let laeufe = 0, nr = 0, zuletzt = 0;
function bild(um: number): void {
  // Der Umfang kommt erst mit dem Konto. Bis dahin ist alles frei.
  const pads = controllerFrei() ? padsJetzt() : [];
  if (!pads.length) {
    nr = 0;
    quelle.weg();
    // Akku leer oder Kabel heraus: Dann stehen sofort wieder die Zeichen da, die jetzt gelten.
    if (holeGeraet() === 'pad') setzeGeraet(mitMaus() ? 'tasten' : 'finger');
    return;
  }
  quelle.bild(pads, zuletzt === 0 ? 0 : Math.min(0.1, (um - zuletzt) / 1000), (p) => setzeGeraet('pad', padFamilie(p.id)));
  zuletzt = um;
  nr = requestAnimationFrame(bild);
}
const starte = (): void => { if (!nr && laeufe > 0) { zuletzt = 0; nr = requestAnimationFrame(bild); } };
/** Läuft, solange jemand es braucht. Hinter dem Schalter `controller` im Umfang, wie alles mit Controllern auf der Seite. */
export function horchePads(): () => void {
  if (typeof navigator === 'undefined' || !navigator.getGamepads) return () => undefined;
  if (laeufe++ === 0) window.addEventListener('gamepadconnected', starte);
  starte();
  return () => {
    if (--laeufe > 0) return;
    window.removeEventListener('gamepadconnected', starte);
    cancelAnimationFrame(nr);
    nr = 0;
    quelle.weg();
  };
}
