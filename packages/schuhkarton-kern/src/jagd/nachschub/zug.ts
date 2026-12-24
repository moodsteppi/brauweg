/**
 * Der Spielzeugzug: drei Wagen im Kreis, auf jedem ein Teil.
 *
 * Zwei Runden auf dem Gleis, dann ein Halt am Bahnhof, im Endspurt nach jeder Runde. Was er lädt, sagt lager.ts. Hebt das
 * Alien einen Wagen, steht der ganze Zug.
 *
 * In JEDEM Takt gilt: zug.vorher ist die Strecke vor dem Takt. Aus dem Unterschied folgt das Tempo aller, die mitfahren
 * (zugFlaechen() in arena.ts). Das Fahren selbst ist zugSchritt(), eine reine Funktion: Das Gerät sagt damit voraus, wo die
 * Wagen im nächsten Takt sind, und braucht dafür nur Zug, Zeit und Phase aus seiner Sicht.
 *
 * Aktionen: keine eigenen. Zugreifen im Fahren macht lager.ts über Teil.wagen; Figuren zur Seite schieben und mitnehmen macht
 *   bewegung.ts über die Flächen der Wagen.
 * Schreibt: nachschub.zug, x/y/z der Teile mit `wagen`, den Ort dessen, auf den ein Wagen abgesetzt wird. Wagen.gehoben schreibt alien-hand.ts, hier wird es nur gelesen.
 * Meldet: nachschubAngekuendigt am Bahnhof, kurz bevor er ankommt; nachschubDa je beladenem Wagen (weg 'zug').
 * Orte: GLEIS, BAHNHOF, gleisOrt(), WAGENMASS. Zahlen: ZUG.
 */
import { BAHNHOF, EBENE, GLEIS_LAENGE, WAGENMASS, gleisOrt, istFrei, kreisGegen, stehtImWeg } from '../arena.js';
import { wirdGefuehrt } from '../bewegung.js';
import type { Aktion, Kontext, Punkt3, RegelteilFabrik, Teilsicht, Welt, Zug } from '../typen.js';
import { beweglicheFlaechen, entferneTeil, legeTeil, nachschubKam, teilVon, versetze } from '../welt.js';
import { DT, KLAPPE, MENSCH, RUNDE, TEIL, ZUG } from '../werte.js';
import { naechstesTeil } from './lager.js';

/** Spiel für die Rundung beim Vergleichen von Strecken und Zeiten. */
const EPS = 1e-6;
const FAHRZEIT = ZUG.haltAlle - ZUG.haltDauer;
/** So viele ganze Runden passen zwischen zwei Halte. */
const RUNDEN = Math.max(1, Math.floor((FAHRZEIT * ZUG.tempo) / GLEIS_LAENGE));
/**
 * Zwei Runden mit 3 m/s dauern 34 s, zwischen den Halten liegen aber 35. Die übrige Sekunde geht für Anfahren und Bremsen
 * drauf; daraus folgt, wie weich er beides tut (m/s²).
 */
const SCHUB = ZUG.tempo / Math.max(DT, FAHRZEIT - (RUNDEN * GLEIS_LAENGE) / ZUG.tempo);

const aufMs = (zeit: number): number => Math.round(zeit * 1000) / 1000;

/** Ein Takt Fahrt bis höchstens zum nächsten Halt. */
function rolle(zug: Zug, dt: number, endspurt: boolean): Zug {
  const abschnitt = GLEIS_LAENGE * (endspurt ? Math.ceil(RUNDEN / RUNDE.endspurtFaktor) : RUNDEN);
  const ziel = (Math.floor((zug.strecke + EPS) / abschnitt) + 1) * abschnitt, rest = ziel - zug.strecke;
  // So schnell darf er höchstens sein, um mit diesem Schub in ganzen Takten noch am Bahnhof zum Stehen zu kommen.
  const bremsend = SCHUB * (Math.sqrt((dt * dt) / 4 + (2 * rest) / SCHUB) - dt / 2);
  const tempo = Math.min(ZUG.tempo, (zug.strecke - zug.vorher) / dt + SCHUB * dt, bremsend);
  const strecke = zug.strecke + Math.min(rest, tempo * dt);
  // Angekommen wird im selben Takt: Im nächsten sähe es aus, als sei er gerade erst losgefahren.
  return ziel - strecke < EPS ? { ...zug, vorher: zug.strecke, strecke: ziel, zustand: 'haelt' } : { ...zug, vorher: zug.strecke, strecke };
}

/** Durchgespielt statt ausgerechnet: Nach einem Halt auf offener Strecke stimmt sonst jede Formel nur ungefähr. */
function ankunft(zug: Zug, zeit: number, dt: number, endspurt: boolean): number {
  let n = 0;
  for (let z = zug; z.zustand === 'faehrt'; n++) z = rolle(z, dt, endspurt);
  return aufMs(zeit + n * dt);
}

/** Der Zug einen Takt später. `zeit` ist die Zeit NACH diesem Takt, wie in der Welt, wenn die Regelteile laufen. */
export function zugSchritt(alt: Zug, zeit: number, dt: number, endspurt: boolean): Zug {
  const steht: Zug = { ...alt, vorher: alt.strecke };
  if (alt.wagen.some((w) => w.gehoben)) {
    // Ohne den Wagen in der Hand fährt er nicht los, auch wenn die Zeit um ist.
    return alt.zustand === 'gestoppt' ? steht : { ...steht, zustand: 'gestoppt', bis: aufMs(zeit + ZUG.gestoppt) };
  }
  if (alt.zustand === 'faehrt') {
    const neu = rolle(alt, dt, endspurt);
    return neu.zustand === 'haelt' ? { ...neu, bis: aufMs(zeit + ZUG.haltDauer) } : neu;
  }
  if (zeit < alt.bis - EPS) return steht;
  const los: Zug = { ...steht, zustand: 'faehrt' };
  return { ...los, bis: ankunft(los, zeit, dt, endspurt) };
}

/** Oben auf dem Wagen; hebt ihn das Alien, hängt die Ladung mit in seiner Hand. */
function ladeplatz(welt: Welt, nr: number): Punkt3 {
  const { zug } = welt.nachschub, { traegt, hand } = welt.alien;
  if (zug.wagen[nr]?.gehoben && traegt?.art === 'wagen' && traegt.nr === nr) return { x: hand.x, y: hand.y, z: hand.z };
  const { x, z } = gleisOrt(zug.strecke - nr * WAGENMASS.abstand);
  return { x, y: WAGENMASS.h, z };
}

/** Belädt, was leer ist oder was seit einer Ewigkeit niemand haben will; sonst führe der Zug irgendwann nur noch Ladenhüter. */
function belade(k: Kontext, ziehe: typeof naechstesTeil): void {
  const { welt } = k;
  welt.nachschub.zug.wagen.forEach((w, nr) => {
    const alt = teilVon(welt, w.teil);
    if (alt && welt.zeit < alt.seit + TEIL.verschwindetNach) return;
    if (alt) entferneTeil(welt, alt.id);
    const art = ziehe(k, 'zug');
    if (!art) return;
    const ort = ladeplatz(welt, nr);
    w.teil = legeTeil(welt, art, ort, nr).id;
    // Je Wagen gemeldet: Das Lager zieht das nächste Teil erst dann anders, wenn es vom vorigen weiß.
    nachschubKam(k, 'zug', [art], ort);
  });
}

/**
 * Setzt das Alien einen Wagen auf jemanden ab, steht der danach neben dem Gleis. Die Bewegung allein schöbe ihn zwischen diesem
 * und dem Nachbarwagen hin und her, bis er springt.
 */
function raeumeUnter(welt: Welt, nr: number): void {
  const flaechen = beweglicheFlaechen(welt), wagen = flaechen.find((f) => f.id === `wagen-${nr}`)!;
  const { winkel } = gleisOrt(welt.nachschub.zug.strecke - nr * WAGENMASS.abstand), quer = { x: Math.cos(winkel), z: -Math.sin(winkel) };
  for (const f of welt.menschen) {
    if (f.ort !== 'arena' || wirdGefuehrt(f) || !stehtImWeg(wagen, f.x, f.z, f.y, 0) || !kreisGegen(f.x, f.z, MENSCH.radius, wagen)) continue;
    const seite = (f.x - wagen.x) * quer.x + (f.z - wagen.z) * quer.z < 0 ? -1 : 1, weit = WAGENMASS.b / 2 + MENSCH.radius;
    const laengs = { x: f.x * Math.abs(quer.z) + wagen.x * Math.abs(quer.x), z: f.z * Math.abs(quer.x) + wagen.z * Math.abs(quer.z) };
    // Erst zu der Seite, auf der er schon halb steht. In der Ecke steht dort der Nachbarwagen, dann eben gegenüber.
    const ort = [seite, -seite].map((s) => ({ x: laengs.x + quer.x * weit * s, y: f.y, z: laengs.z + quer.z * weit * s })).find((o) => istFrei(o.x, o.y, o.z, flaechen));
    if (ort) versetze(f, ort);
  }
}

/** `ziehe` ist austauschbar, damit die Tests nicht davon abhängen, was das Lager gerade liefert. */
export const zugMit = (ziehe: typeof naechstesTeil): RegelteilFabrik => () => {
  let gepfiffen = false, inDerHand: boolean[] = [];
  return {
    name: 'zug',
    start(k: Kontext): void { belade(k, ziehe); },
    schritt(k: Kontext, dt: number): void {
      const { welt } = k, { zug } = welt.nachschub, fuhr = zug.zustand === 'faehrt', endspurt = welt.uhr.phase === 'endspurt';
      Object.assign(zug, zugSchritt(zug, welt.zeit, dt, endspurt));
      zug.wagen.forEach((w, nr) => { if (inDerHand[nr] && !w.gehoben) raeumeUnter(welt, nr); });
      inDerHand = zug.wagen.map((w) => w.gehoben);
      // Mit dem Endspurt rückt der nächste Halt womöglich eine Runde näher.
      if (zug.zustand === 'faehrt' && endspurt && welt.uhr.frisch) zug.bis = ankunft(zug, welt.zeit, dt, endspurt);
      if (zug.zustand === 'faehrt' && !gepfiffen && welt.zeit >= zug.bis - KLAPPE.ankuendigung - EPS) {
        gepfiffen = true;
        k.melde({ art: 'nachschubAngekuendigt', weg: 'zug', x: BAHNHOF.x, y: EBENE.e0, z: BAHNHOF.z });
      }
      if (fuhr && zug.zustand === 'haelt') { gepfiffen = false; belade(k, ziehe); }
      for (const t of welt.teile) if (t.wagen !== null) Object.assign(t, ladeplatz(welt, t.wagen));
    },
    handeln(_k: Kontext, _sitz: number, _aktion: Aktion): boolean { return false; },
    sicht(_k: Kontext): Teilsicht | null { return null; },
  };
};
export const zug = zugMit(naechstesTeil);
