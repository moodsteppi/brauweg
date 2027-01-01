/**
 * Schwimmen im großen Aquarium (aquarium.ts), in alle Richtungen. Der Stick lenkt waagerecht wie beim Laufen; der große Knopf gehalten heißt hinauf, losgelassen sinkt man langsam, und auf
 * Kies, Sims oder Höhlenboden geht man zu Fuß. Ertrinken gibt es nicht: Um den Kopf bildet sich beim Hineingehen eine Luftblase.
 *
 * Reine Rechnung wie alles in bewegung.ts und von dort gerufen, also rechnet auch das Gerät damit voraus. Hinein und hinaus geht es durch die beiden Wasserhäute, ohne Knopf: Wer mit der
 * Mitte dahinter ist, schwimmt. An einem großen Fisch hängt man mit `taucht.fisch`; wie er schwimmt, entscheidet dann ganz dieselbe Rechnung, nur schneller. Wer sich wo festhalten darf,
 * Quallen und Druckwellen gehören der Runde (becken.ts).
 */
import { BECKEN, WASSERHAUT, WASSERSPIEGEL } from './aquarium.js';
import { FEST, flaecheUnter, kreisGegen, liegtUeber, unterkante } from './arena.js';
import { freigeschoben, type Vorfall } from './bewegung.js';
import { WASSER, imWasser } from './beckenleben.js';
import type { Flaeche, Lauffigur, Punkt, Punkt3 } from './typen.js';
import { MENSCH, TAUCHEN } from './werte.js';

const EPS = 1e-6, STUECK = 0.1;
/** Nur was im Becken oder an seinem Rand steht: Hier schwimmt man an nichts anderem vorbei, und gefragt wird mehrmals je Takt. */
const KOERPER: readonly Flaeche[] = FEST.filter((f) => f.x + f.b / 2 > BECKEN.x0 - 2 && f.x - f.b / 2 < BECKEN.x1 + 1 && f.z + f.t / 2 > BECKEN.z0 - 2 && f.z - f.t / 2 < BECKEN.z1 + 1);
/** Höher kommen die Füße nicht, dann ist der Kopf am Wasserspiegel. */
export const OBEN = WASSERSPIEGEL - MENSCH.hoehe;

/** Ist sie eben durch die Wasserhaut, hineingeworfen oder dort losgelassen worden? Dann schwimmt sie ab jetzt. Das Wasser fängt jeden auf, auch einen Geschleuderten: Er behält nur seinen Schwung. */
export function tauchtEin(f: Lauffigur, vorfaelle: Vorfall[]): void {
  // Wer durch die Luke springt, fällt erst bis zum Wasserspiegel.
  if (f.taucht || f.gang || f.hochzug || f.klettert || f.schlupf || f.fahrt || f.ritt || !imWasser(f) || f.y > OBEN + EPS) return;
  for (let i = vorfaelle.length - 1; i >= 0; i--) if (vorfaelle[i]!.art === 'landung') vorfaelle.splice(i, 1);
  f.taucht = { blase: 0, fisch: null, druck: f.sprungUnten ? TAUCHEN.tippt : 0, zuckt: 0 };
  Object.assign(f, { liegt: 0, aufrappeln: null, wurf: false, klebt: null, sprungWunsch: 0, nachsicht: 0, glatt: 0, y: Math.max(0, Math.min(OBEN, f.y)) });
  vorfaelle.push({ art: 'wasserhaut', hinein: true });
}

/** Vor welcher Wasserhaut schwimmt sie, und will sie hinaus? Dann zieht die Haut sie auf die richtige Höhe: Sonst stieße man sich an ihrem Rand, ohne zu sehen, woran. */
function hinaus(f: Punkt3, lenkung: Punkt): { y0: number; y1: number } | null {
  if (lenkung.z > -0.3 || f.z > WASSER.z0 + 1.1) return null;
  return Object.values(WASSERHAUT).find((h) => f.x > h.x0 - 0.1 && f.x < h.x1 + 0.1 && f.y > h.y0 - 1.3 && f.y < h.y1 + 0.6) ?? null;
}

export function tauche(f: Lauffigur, lenkung: Punkt, gedrueckt: boolean, dt: number, vorfaelle: Vorfall[]): void {
  const t = f.taucht!, hilflos = t.zuckt > 0 || f.liegt > 0, reitet = t.fisch !== null;
  t.blase = Math.min(1, Math.round((t.blase + dt / TAUCHEN.blase) * 1000) / 1000);
  t.zuckt = t.zuckt - dt < EPS ? 0 : t.zuckt - dt;
  // Kurz angetippt lässt den Fisch los. Der Druck, mit dem man sich festhielt, zählt nicht mehr: Er gilt schon als lang.
  if (gedrueckt) t.druck = Math.min(TAUCHEN.tippt, t.druck + dt);
  else {
    if (reitet && t.druck > 0 && t.druck < TAUCHEN.tippt - EPS) { vorfaelle.push({ art: 'fisch', fisch: t.fisch! }); t.fisch = null; }
    t.druck = 0;
  }
  const w = t.fisch !== null ? TAUCHEN.fisch : TAUCHEN, l = Math.hypot(lenkung.x, lenkung.z), haut = hilflos ? null : hinaus(f, lenkung);
  // Wer knackt, hält sich dort fest, wo er gerade ist, auch hoch oben am Filter.
  const haelt = f.zustand === 'knackt' && l === 0 && !gedrueckt && !hilflos, hoch = gedrueckt && !hilflos && !haelt, geht = f.amBoden && !hoch && t.fisch === null;
  const tempo = hilflos || haelt ? 0 : geht ? TAUCHEN.geht : w.tempo, bleibt = geht || haelt ? 0 : (hilflos ? TAUCHEN.traege : w.traege) ** dt;
  // Ein Fisch steht nie ganz: Ohne Stick gleitet er langsam weiter, wohin er schaut.
  const will = l > 0 || t.fisch === null || hilflos ? lenkung : { x: Math.sin(f.winkel) * TAUCHEN.fisch.gleitet, z: Math.cos(f.winkel) * TAUCHEN.fisch.gleitet };
  const auf = haelt ? 0 : haut ? Math.sign(haut.y0 + 0.02 - f.y) * Math.min(TAUCHEN.steigt, Math.abs(haut.y0 + 0.02 - f.y) / dt) : hoch ? w.steigt : -w.sinkt;
  f.vx = will.x * tempo + (f.vx - will.x * tempo) * bleibt;
  f.vz = will.z * tempo + (f.vz - will.z * tempo) * bleibt;
  f.vy = haut || haelt ? auf : auf + (f.vy - auf) * (hilflos ? TAUCHEN.traege : w.traege) ** dt;
  if (l > 0 && !hilflos) f.winkel = Math.atan2(lenkung.x, lenkung.z);

  const von = { x: f.x, z: f.z }, n = Math.max(1, Math.ceil((Math.max(Math.hypot(f.vx, f.vz), Math.abs(f.vy)) * dt) / STUECK)), h = dt / n;
  for (let i = 0; i < n; i++) {
    // Schwebend zählt wie in der Luft nur die kleine Stufe: Sonst sinkt er mit dem halben Körper in den Rand vom Wrack.
    const stufe = f.amBoden ? MENSCH.stufe : MENSCH.stufeLuft, p = freigeschoben(f.x + f.vx * h, f.y, f.z + f.vz * h, stufe, KOERPER) ?? freigeschoben(f.x, f.y, f.z, stufe, KOERPER);
    if (p) { f.x = p.x; f.z = p.z; }
    senkrecht(f, h);
    if (!imWasser(f)) break;
  }
  f.tempo = Math.hypot(f.x - von.x, f.z - von.z) / dt;
  // An einer Scheibe bleibt kein Schwung, der einen gleich wieder dagegendrückt.
  if (!hilflos && f.tempo < Math.hypot(f.vx, f.vz)) { f.vx = (f.x - von.x) / dt; f.vz = (f.z - von.z) / dt; }
  f.sprungWunsch = f.nachsicht = 0;
  f.absprungY = f.y;
  f.kanteBis = f.y;
  f.vy = Math.round(f.vy * 1e6) / 1e6 || 0;
  if (!imWasser(f)) komme(f, vorfaelle);
}

/** Hinauf bis unter die Decke, hinab bis auf den Boden. Kleine Absätze unter den Füßen zählen wie beim Laufen. */
function senkrecht(f: Lauffigur, h: number): void {
  const will = f.y + f.vy * h, boden = flaecheUnter(f.x, f.z, f.y + (f.amBoden ? MENSCH.stufe : MENSCH.stufeLuft), KOERPER)?.y ?? 0;
  if (f.vy > 0) {
    const decke = KOERPER.reduce((y, k) => { const u = unterkante(k) - MENSCH.hoehe; return u >= f.y - EPS && u < y && (liegtUeber(k, f.x, f.z) || kreisGegen(f.x, f.z, MENSCH.radius - 1e-3, k) !== null) ? u : y; }, OBEN);
    if (will >= decke) f.vy = 0;
    f.y = Math.max(f.y, Math.min(decke, will));
    f.amBoden = false;
    return;
  }
  f.amBoden = will <= boden + EPS;
  f.y = f.amBoden ? boden : will;
  if (f.amBoden) f.vy = 0;
}

/** Wieder draußen: Die Blase platzt, und ab hier zählt jeder Schritt wie sonst. Am Fisch geht niemand hinaus, der bleibt im Wasser. */
function komme(f: Lauffigur, vorfaelle: Vorfall[]): void {
  if (f.taucht!.fisch !== null) vorfaelle.push({ art: 'fisch', fisch: f.taucht!.fisch });
  f.taucht = null;
  const boden = flaecheUnter(f.x, f.z, f.y + MENSCH.stufe, KOERPER)?.y ?? 0;
  f.amBoden = f.y - boden < 0.05;
  if (f.amBoden) f.y = boden;
  f.vy = 0;
  f.absprungY = f.y;
  f.kanteBis = f.y;
  vorfaelle.push({ art: 'wasserhaut', hinein: false });
}
