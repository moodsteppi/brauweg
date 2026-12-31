/**
 * Der Glaskasten im Terrarium: Darin wohnt das Haustier des Alien (kreatur.ts). Menschen können es befreien, wenn sie leise genug sind. Er steht in der Höhle (biosphaere.ts).
 *
 * Aktionen: { art: 'tun' } vor der Scheibe, in der Höhle: tutAn = { art: 'terrarium' }, zustand 'knackt'. Drei Aufgaben der Reihe nach (TERRARIUMSPIELE), das Spiel dazu
 *   führt knacken.ts. Es arbeitet immer nur einer daran.
 * - Jeder Fehler macht Lärm: Jedes Alien hört sofort, aus welcher Richtung er kam, wie bei einem Krachmacher, und die Schallwelle findet einen noch einen Augenblick lang. Die Aufgabe
 *   fängt von vorn an, geschaffte bleiben geschafft (danebengegangen).
 * - Geht er weg, muss er die angefangene beim nächsten Mal auch wieder von vorn beginnen: Sonst schnitte man in lauter kleinen Häppchen, jedes Mal nur bis zum ersten Schritt der Hand.
 * - Sind alle drei geschafft, geht der Deckel auf, und auf dem Weg hinaus stößt sie die große Klappe auf (kreatur.ts). Das Alien erfährt davon nichts, es hört erst die Kreatur.
 * - Danach ist lange Pause (TERRARIUMWERTE.pause, gerechnet ab ihrer Heimkehr, die trägt kreatur.ts ein), und nach dem zweiten Mal ist Schluss.
 * Schreibt: welt.terrarium, welt.kreatur (los geht es), Mensch.tutAn/zustand/lautBis. Meldet: terrariumLaerm, befreit. Zahlen: TERRARIUMWERTE. Orte: TERRARIUM.
 */
import { KREATURPLATZ, TERRARIUM, TERRARIUMPLATZ } from './arena.js';
import { laermt } from './krach.js';
import { vorTerrarium } from './tun.js';
import type { Aktion, Kontext, Mensch, Punkt3, RegelteilFabrik, Teilsicht, TerrariumArt, Welt } from './typen.js';
import { menschAnSitz } from './welt.js';
import { KREATUR, TERRARIUMWERTE } from './werte.js';

const EPS = 1e-9;
const SCHEIBE: Punkt3 = { x: TERRARIUM.x, y: TERRARIUM.y + TERRARIUM.h / 2, z: TERRARIUM.z + TERRARIUM.t / 2 };

/** Lässt es sich gerade öffnen? Ob schon jemand daran sitzt, ist eine andere Frage. */
export const terrariumBereit = ({ terrarium: t, kreatur, zeit }: Pick<Welt, 'terrarium' | 'kreatur' | 'zeit'>): boolean => kreatur.lage === 'drin' && t.male < TERRARIUMWERTE.jeRunde && zeit >= t.wieder - EPS;

/** Es quietscht, schabt oder klingelt. Den Rest, die Sperre und das neue Spiel, macht knacken.ts. */
export function danebengegangen(k: Kontext, f: Mensch, was: TerrariumArt): void {
  const { welt } = k;
  welt.terrarium.fortschritt = 0;
  f.lautBis = Math.max(f.lautBis, welt.zeit + TERRARIUMWERTE.laut);
  k.melde({ art: 'terrariumLaerm', mensch: f.id, was, ...SCHEIBE });
  laermt(k, SCHEIBE);
}

export const terrarium: RegelteilFabrik = () => ({
  name: 'terrarium',
  start(_k: Kontext): void {},
  schritt(k: Kontext, _dt: number): void {
    const { welt } = k, { terrarium: t, kreatur } = welt, daran = welt.menschen.filter((f) => f.tutAn?.art === 'terrarium'), knackt = terrariumBereit(welt) ? daran.filter((f) => f.zustand === 'knackt') : [];
    for (const f of daran) if (!knackt.includes(f)) f.tutAn = null;
    t.knackt = knackt.map((f) => f.id);
    if (knackt.length === 0) t.fortschritt = 0;
    // Offen bleibt es, bis sie wieder daheim ist.
    if (t.auf < t.riegel || kreatur.lage !== 'drin') return;
    const f = knackt[0] ?? welt.menschen[0]!;
    for (const m of knackt) m.tutAn = null;
    Object.assign(t, { auf: t.riegel, fortschritt: 1, knackt: [], male: t.male + 1 });
    Object.assign(kreatur, { ...KREATURPLATZ, von: { ...KREATURPLATZ }, lage: 'raus', seit: welt.zeit, dauer: KREATUR.raus, winkel: 0, tempo: 0, flitzt: false });
    k.melde({ art: 'befreit', mensch: f.id, ...KREATURPLATZ });
  },
  handeln({ welt }: Kontext, sitz: number, aktion: Aktion): boolean {
    const f = menschAnSitz(welt, sitz);
    if (aktion.art !== 'tun' || !f || !vorTerrarium(f) || !terrariumBereit(welt) || welt.menschen.some((m) => m !== f && m.tutAn?.art === 'terrarium')) return false;
    f.tutAn = { art: 'terrarium', nr: 0 };
    f.zustand = 'knackt';
    f.winkel = TERRARIUMPLATZ.winkel;
    return true;
  },
  sicht(_k: Kontext): Teilsicht | null { return null; },
});
