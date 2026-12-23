/**
 * Laufen und Schieben gegen Wände. `laufen` und `verschieben` sind reine Funktionen: Der Client sagt mit
 * genau denselben die eigene Figur voraus.
 *
 * Dazu der Eingabepuffer, der aus unregelmäßig eintreffenden Nachrichten einen Schritt je Takt macht,
 * und das Nachziehen von Hand und Blick des Alien.
 */
import { klemme, kreisGegenRechteck, beruehrt, ueberlappen, umfeldFuer, TISCH, type Koerper, type Umfeld } from './haus.js';
import type { Alien, Aufenthalt, Mensch, MenschZustand, MoebelArt, Punkt, Rechteck, Welt, Zimmer } from './typen.js';
import { ALIEN, MENSCH, MOEBEL } from './werte.js';

/** Ein Schritt eines Kreises. An Wänden gleitet er entlang, statt hängen zu bleiben. */
export function laufen(ort: Punkt, richtung: Punkt, tempo: number, dt: number, umfeld: Umfeld, r: number = MENSCH.radius): Punkt {
  const laenge = Math.hypot(richtung.x, richtung.z);
  // Schräg darf nicht schneller sein als geradeaus, langsamer (Daumen halb ausgelenkt) schon.
  const f = (laenge > 1 ? 1 / laenge : 1) * tempo * dt;
  let x = ort.x + richtung.x * f, z = ort.z + richtung.z * f;
  const g = umfeld.grenzen;
  for (let runde = 0; runde < 4; runde++) {
    let geschoben = false;
    x = klemme(x, g.x0 + r, g.x1 - r);
    z = klemme(z, g.z0 + r, g.z1 - r);
    for (const k of umfeld.hindernisse) {
      const p = kreisGegenRechteck(x, z, r, k);
      if (p) { geschoben = Math.hypot(p.x - x, p.z - z) > 1e-6 || geschoben; x = p.x; z = p.z; }
    }
    if (!geschoben) break;
  }
  const passt = x >= g.x0 + r - 1e-6 && x <= g.x1 - r + 1e-6 && z >= g.z0 + r - 1e-6 && z <= g.z1 - r + 1e-6
    && !umfeld.hindernisse.some((k) => beruehrt(x, z, r, k));
  // Eingeklemmt zwischen zwei Hindernissen: stehen bleiben ist richtig, durchrutschen nicht.
  return passt ? { x, z } : { x: ort.x, z: ort.z };
}

/**
 * Verschiebt ein Möbel, bis es anstößt; je Achse getrennt, damit es an der Wand entlangrutscht.
 * Teppiche und alles, was nicht `fest` ist, übergibt der Aufrufer mit leeren Hindernissen.
 */
export function verschieben(r: Rechteck, dx: number, dz: number, umfeld: Umfeld): Punkt {
  const g = umfeld.grenzen;
  const frei = (x: number, z: number): boolean => !umfeld.hindernisse.some((k) => ueberlappen({ ...r, x, z }, k));
  const klemmX = (x: number): number => klemme(x, g.x0 + r.b / 2, g.x1 - r.b / 2);
  const klemmZ = (z: number): number => klemme(z, g.z0 + r.t / 2, g.z1 - r.t / 2);
  let x = r.x, z = r.z;
  // In kleinen Stücken, sonst springt ein schneller Stoß (Kippen) durch eine Zwischenwand.
  const stuecke = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dz)) / 0.1));
  for (let i = 0; i < stuecke; i++) {
    const nx = klemmX(x + dx / stuecke);
    if (frei(nx, z)) x = nx;
    const nz = klemmZ(z + dz / stuecke);
    if (frei(x, nz)) z = nz;
  }
  return { x, z };
}

/** In diesen Zuständen steuert der Spieler seine Figur nicht selbst. */
const FESTGEHALTEN: ReadonlySet<MenschZustand> = new Set(['gehoben', 'zappelt', 'gefangen', 'versteckt', 'klettert', 'graebt']);
export const darfLaufen = (mensch: { zustand: MenschZustand; ort: Aufenthalt }): boolean =>
  mensch.ort !== 'frei' && !FESTGEHALTEN.has(mensch.zustand);

/** Tempo einer Figur. Der Client ruft es mit der eigenen Sicht auf, deshalb nur einfache Angaben. */
export function tempoVon(f: { ort: Aufenthalt; zieht: MoebelArt | null; traegt: boolean; kraft: boolean }): number {
  if (f.ort === 'tisch') return MENSCH.tempoTisch;
  if (f.zieht) {
    const grund = MOEBEL[f.zieht].gewicht === 'schwer' ? MENSCH.tempoZiehenSchwer : MENSCH.tempoZiehenMittel;
    return grund * (f.kraft ? MENSCH.kraftFaktor : 1);
  }
  return f.traegt ? MENSCH.tempoTragen : MENSCH.tempo;
}

export const umfeldVon = (f: { ort: Aufenthalt; zieht: number | null }, zimmer: Zimmer, moebel: readonly Koerper[]): Umfeld =>
  umfeldFuer(f.ort, zimmer, moebel, f.zieht);

/**
 * Macht aus Nachrichten, die mal gebündelt und mal verspätet kommen, einen Schritt je Takt.
 *
 * Kommt nichts, läuft die Figur höchstens HOECHSTSCHULD Takte mit der letzten Richtung weiter und lässt
 * danach ebenso viele Nachzügler aus; so stimmt die Zahl der Schritte wieder mit der des Geräts überein.
 * Wer schneller sendet als der Takt, gewinnt nichts: Zu viel Aufgestautes wird verworfen.
 */
export class Eingabepuffer {
  private static readonly HOECHSTSCHULD = 3;
  private static readonly HOECHSTSTAU = 6;
  private reihe: { x: number; z: number; folge: number }[] = [];
  private letzte: Punkt = { x: 0, z: 0 };
  private schuld = 0;
  private dauernd = true;
  /** Letzte verarbeitete Folgenummer, geht als Sicht.ich.ack zurück. */
  ack = 0;

  lege(x: number, z: number, folge?: number): void {
    if (folge === undefined) { this.dauernd = true; this.reihe = []; this.letzte = { x, z }; return; }
    this.dauernd = false;
    const juengste = this.reihe.at(-1)?.folge ?? this.ack;
    if (folge <= juengste) return;
    if (this.schuld > 0) { this.schuld--; this.ack = folge; this.letzte = { x, z }; return; }
    this.reihe.push({ x, z, folge });
    if (this.reihe.length > Eingabepuffer.HOECHSTSTAU) this.reihe.shift();
  }

  naechste(): Punkt {
    if (this.dauernd) return this.letzte;
    const n = this.reihe.shift();
    if (n) { this.ack = n.folge; this.letzte = { x: n.x, z: n.z }; return this.letzte; }
    if ((this.letzte.x !== 0 || this.letzte.z !== 0) && this.schuld < Eingabepuffer.HOECHSTSCHULD) { this.schuld++; return this.letzte; }
    return { x: 0, z: 0 };
  }

  /**
   * Neue Leitung oder Wechsel zwischen Mensch und Bot: Das Gerät zählt wieder von vorn, eine alte
   * Nummer würde sonst alle seine Schritte als veraltet verwerfen.
   */
  leeren(): void { this.reihe = []; this.letzte = { x: 0, z: 0 }; this.schuld = 0; this.ack = 0; this.dauernd = true; }
}

/** Bewegt eine Figur um einen Takt und pflegt Winkel, Tempo und die Grundzustände. */
export function menschBewegen(welt: Welt, mensch: Mensch, eingabe: Punkt, dt: number): void {
  if (!darfLaufen(mensch)) { mensch.tempo = 0; return; }
  const zieht = mensch.zieht === null ? null : welt.moebel.find((k) => k.id === mensch.zieht)?.art ?? null;
  const tempo = tempoVon({ ort: mensch.ort, zieht, traegt: mensch.traegt !== null, kraft: mensch.kraftBis > welt.zeit });
  const neu = laufen(mensch, eingabe, tempo, dt, umfeldVon(mensch, welt.zimmer, welt.moebel));
  mensch.tempo = Math.hypot(neu.x - mensch.x, neu.z - mensch.z) / dt;
  mensch.x = neu.x;
  mensch.z = neu.z;
  // Beim Ziehen geht die Figur rückwärts und schaut weiter auf das Möbel.
  if (Math.hypot(eingabe.x, eingabe.z) > 0.05 && mensch.zieht === null) mensch.winkel = Math.atan2(eingabe.x, eingabe.z);
  // Nur die Laufzustände anfassen: 'ruht', 'jubelt' und andere gehören den Regelteilen, bis sie ablaufen.
  const laeuftVonSelbst = mensch.zustandBis > 0 && mensch.zustandBis > welt.zeit;
  if (!laeuftVonSelbst) {
    mensch.zustandBis = 0;
    mensch.zustand = mensch.zieht !== null ? 'zieht' : mensch.traegt !== null ? 'traegt' : mensch.tempo > 0.1 ? 'laeuft' : 'steht';
  }
}

/** Zieht einen Wert mit festem Weg je Takt nach, zum Beispiel eine Wand. */
export const nachziehen = (von: number, nach: number, weg: number): number => (Math.abs(nach - von) <= weg ? nach : von + Math.sign(nach - von) * weg);

/** Hand und Blick folgen ihrem Ziel. Schlafend oder wegschauend steht beides still. */
export function alienBewegen(welt: Welt, dt: number): void {
  const a: Alien = welt.alien;
  if (!alienWach(welt)) { a.greift = false; return; }
  const dx = a.handZiel.x - a.hand.x, dy = a.handZiel.y - a.hand.y, dz = a.handZiel.z - a.hand.z;
  const d = Math.hypot(dx, dy, dz), f = d > 0 ? Math.min(1, (ALIEN.handTempo * dt) / d) : 0;
  a.hand = { x: a.hand.x + dx * f, y: a.hand.y + dy * f, z: a.hand.z + dz * f };
  const bx = a.blickZiel.x - a.blick.x, bz = a.blickZiel.z - a.blick.z;
  const b = Math.hypot(bx, bz), g = b > 0 ? Math.min(1, (ALIEN.blickTempo * dt) / b) : 0;
  a.blick = { x: a.blick.x + bx * g, z: a.blick.z + bz * g };
}

/** Wach und schaut hin. Der Griff ins Regal zählt als Wegschauen. */
export const alienWach = (welt: Welt): boolean =>
  (!welt.alien.schlaeft || welt.zeit < welt.alien.wachBis) && welt.zeit >= welt.alien.regal.wegBis;

export const aufTisch = (p: Punkt): Punkt => ({ x: klemme(p.x, TISCH.x0, TISCH.x1), z: klemme(p.z, TISCH.z0, TISCH.z1) });
