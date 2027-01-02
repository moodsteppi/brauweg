/**
 * Was die Anzeige zeigt, als schlichte Werte aus der Sicht gerechnet. Kein React, damit es sich ohne Bildschirm prüfen lässt.
 *
 * Alles hier ist gerundet: Zwanzigmal in der Sekunde kommt eine neue Sicht, gezeichnet wird nur, wenn sich davon etwas
 * Sichtbares geändert hat (useLage vergleicht den Text der Lage).
 */
import { useEffect, useRef, useState } from 'react';

import { ABLAGEN, ausgangOrt, DURCHGAENGE, FLIEGERWEG, GRABUNG, drinnen, HAUSTUERKLAPPE, imKarton, KAESTEN, KARTON, KARTONSACHEN, LEITER, kreisGegen, liegtUeber, PAPPE, STARTLOCH, STATIONEN, WERKZEUG_FUER } from '@brauweg/schuhkarton-kern/jagd/arena';
import { AUTOTOR, FAHRLINIE, STRECKE } from '@brauweg/schuhkarton-kern/jagd/autostrecke';
import { GARTENTORE, tormitte } from '@brauweg/schuhkarton-kern/jagd/grund';
import { kartonweg, startlochOffen } from '@brauweg/schuhkarton-kern/jagd/karton';
import { imRohr, ROHRLOECHER, rohrDavor, rohrweg } from '@brauweg/schuhkarton-kern/jagd/rohre';
import { alleSchluessel, freigeschaltet, istVersorgt, vorDurchgang, vorKasten, vorOffenem, vorPanne, waffePasst, werkzeugFuer } from '@brauweg/schuhkarton-kern/jagd/tun';
import { imStadt, stadtDavor, stadtDrin } from '@brauweg/schuhkarton-kern/jagd/stadt';
import { kannTanzen } from '@brauweg/schuhkarton-kern/jagd/tanz';
import { LOECHER, tunnelBei, untenDrin } from '@brauweg/schuhkarton-kern/jagd/tunnel';
import type { Ausgangfarbe, DurchgangSicht, KartonwegArt, MenschId, MenschSicht, Pannenart, Phase, Punkt, Punkt3, Schluessel, Sicht, SkinId, Stoerung, WaffenArt, WerkzeugArt } from '@brauweg/schuhkarton-kern/jagd/typen';
import { DURCHGANG, KANTE, KARTONWERTE, ROHRWERTE, STOERT, TUNNELWERTE } from '@brauweg/schuhkarton-kern/jagd/werte';

import { skinVon } from '../../skin';
import type { Zug } from '../vorhersage';
import type { Bildkasten } from '../freihalten';
import { SPRUNGHOEHE } from '../kamera';
import { inDerHaut, unterWasser, wegAusDemWasser, wegInsWasser } from './beckenweg';
import { fliegerzeichen } from './flieger';
import { hinweisAlien, hinweisMensch, merke, STILLE, type Gehoert, type Hinweis, type Seit } from './hinweis';
import { horchlage, type Horchlage } from './horchwarnung';
import { wasTutTun, type Tat } from './tun';
import type { Uebungsziel } from './uebungslauf';
import type { ZuschauLage } from './Zuschauen';
import { reitetGerade, rittwege } from './ritt';
import { gartenweiser, wegweiser, type Wegstueck } from './wegweiser';

const SCHRITT = 5;
const hundertstel = (w: number): number => Math.round(w * 100) / 100;
const weitZu = (a: Punkt, b: Punkt): number => Math.hypot(a.x - b.x, a.z - b.z);

/**
 * Wohin es von hier aus geht, in Grad im Uhrzeigersinn, 0 = geradeaus (am Bildschirm: nach oben). `gier` ist die Blickrichtung
 * der Kamera, gezählt wie MenschSicht.winkel: 0 schaut nach +z.
 */
export function richtung(von: Punkt, nach: Punkt, gier: number): number {
  const dx = nach.x - von.x, dz = nach.z - von.z;
  const vorn = dx * Math.sin(gier) + dz * Math.cos(gier), rechts = -dx * Math.cos(gier) + dz * Math.sin(gier);
  return (Math.round((Math.atan2(rechts, vorn) * 180) / Math.PI / SCHRITT) * SCHRITT + 360) % 360;
}

/** Ein anderer Mensch, der nicht frei im Haus herumläuft. Von allen anderen steht nichts da. */
export interface Andere { id: MenschId; skin: SkinId; lage: 'karton' | 'frei' | 'raus' }
export interface MenschLage {
  leben: number;
  /** Noch im Haus, auch in der Hand oder im Schuhkarton. */
  drin: boolean;
  /** Steht oder läuft und darf springen. */
  frei: boolean;
  /** Unter etwas, wo das Alien nichts sieht und nicht greifen kann. */
  versteckt: boolean;
  /** Nicht versteckt, aber hinter einem hohen Möbel oder im Kleiderschrank: Von dort, wo die Hand gerade ist, sieht es ihn nicht. */
  gedeckt: boolean;
  /** Im Schuhkarton der Weg hinaus. Sonst der zum nächsten Kästchen; sind alle Schlüssel da, zu einem Ausgang, an dem nichts mehr fehlt, zu einem Werkzeug oder dorthin, wo noch niemand nachgesehen hat; im Garten zum nächsten Tor. */
  ziel: Ziel | null;
  /** Das Alien horcht: stehen bleiben! */
  horcht: Horchlage | null;
  /** Nur beim Churro: Hier könnte er tanzen, dazu müsste er stehen (`wartet`), er kann es jetzt (`geht`), oder er tut es (`laeuft`). */
  tanz: 'wartet' | 'geht' | 'laeuft' | null;
  tat: Tat;
}
export interface Ziel {
  /** `suche`: Hier könnte es hinausgehen, das weiß man erst dort. */
  art: 'schluessel' | 'ausgang' | 'werkzeug' | 'suche' | 'tor' | KartonwegArt | Uebungsziel['art'];
  werkzeug?: WerkzeugArt;
  /** Die des Ausgangs, zu dem es geht oder zu dem das Werkzeug gehört. */
  farbe?: Ausgangfarbe | null;
  /** Wohin der erste Punkt des Wegs liegt. */
  grad: number;
  /** So viele Meter sind es noch, um alle Ecken. */
  weit: number;
  /** Der Weg dorthin; zum ersten Punkt geht es geradeaus, der letzte ist das Ziel. */
  weg: Punkt[];
  /** Man ist unter dem Boden: Der erste Punkt ist das Loch, durch das man hinauf muss. */
  unten: boolean;
  /** So hoch liegt der erste Punkt, etwa auf dem Tisch. */
  hoehe: number;
  /** Das Ziel liegt höher, als man von hier aus springt. */
  hinauf: boolean;
  /** Und zwar im Aquarium: Dann schwimmt man dorthin und klettert nicht. */
  schwimmt?: boolean;
}
/** Wo es hinausgeht, für den Pfeil dorthin (Auswege.tsx), und wo ein Werkzeug liegt; `nr` ist dann seine Ablage. */
/** `easy` und `hard` gibt es nur im Schuhkarton: die Leiter, die dauert, aber immer klappt, und der Weg, zu dem man hinaufspringen muss. */
/** `waffe`: Hier liegt, womit das Alien den Ausgang mit dieser Nummer wieder zumacht. `ruft`: Es trägt sie, und dorthin soll sie. */
/** `tier`: Dort kommt man auf der Kreatur hinaus. */
export interface Ausweg { tier?: true; art: 'ausgang' | 'tor' | 'werkzeug' | 'waffe' | 'easy' | 'hard'; ruft?: true; nr: number; ort: Punkt3; offen: boolean; /** Es fehlen noch Schlüssel oder das Werkzeug. */ zu: boolean; werkzeug?: WerkzeugArt; farbe?: Ausgangfarbe | null }
/** Ein Werkzeug, von dem man weiß, dass man es braucht. `drin`: Es steckt schon in seinem Ausgang. */
export interface Bedarf { art: WerkzeugArt; farbe: Ausgangfarbe | null; stand: 'fehlt' | 'liegt' | 'da' | 'drin' }
export interface AlienLage {
  /** Der Schirm gehört dem Minispiel. */
  weg: boolean;
  uebersicht: boolean;
  /** Die Hand hat jemanden oder ein Ding: Dann stellt der große Knopf ab. */
  voll: boolean;
  /** So viel der Pause nach dem Faustschlag und nach dem Horchen ist um; null: bereit. */
  faust: number | null;
  horchen: number | null;
  /** Diese Panne verhindert den Schlag oder das Horchen ganz, bis sie behoben ist. */
  faustlos: Pannenart | null;
  taub: Pannenart | null;
  /** Was gerade kaputt ist, das Älteste zuerst. Zu jedem führt ein Zeichen (Auswege.tsx). */
  pannen: Pannenart[];
  /** Es trägt jemanden: Dann führt ein Zeichen zum Schuhkarton, und nur dann. */
  karton: boolean;
  /** So weit hat sich der, den es trägt, schon losgezappelt, 0 bis 1; null: Es trägt niemanden. */
  zappelt: number | null;
  /** Es hat jemanden oder den Flitzer: Die Faust wirft dann. */
  wirft: boolean;
  /** Wirft es ihn jetzt, landet er im Schuhkarton. */
  hinein: boolean;
  /** Davor ist die Hand gerade, und sie ist leer: Der große Knopf repariert. */
  davor: Pannenart | null;
  /** Die Waffe in der Hand, die Farbe ihres Ausgangs, und ob die Hand gerade vor einem offenen ist: vor ihrem oder vor einem falschen. */
  waffe: { art: WaffenArt; farbe: Ausgangfarbe | null; vor: 'passt' | 'falsch' | null } | null;
  /** Nur in der Übung. Im Spiel sucht das Alien selbst. */
  ziel: Ziel | null;
}
export interface Lage {
  rolle: 'mensch' | 'alien';
  phase: Phase;
  rest: number;
  schluessel: Schluessel;
  andere: Andere[];
  auswege: Ausweg[];
  /** Nur beim Menschen: höchstens drei, denn mehr Ausgänge gehen nie auf. */
  werkzeuge: Bedarf[];
  hinweis: Hinweis | null;
  mensch: MenschLage | null;
  alien: AlienLage | null;
  /** Nur für Menschen, die nicht mehr mitspielen, solange die Runde läuft. */
  zuschauen: ZuschauLage | null;
  /** Man sieht gerade, wie man im Glas landet oder flieht. */
  ueberspringbar: boolean;
}

/** An der Hakenkanone, am Seil oder im Papierflugzeug. */
const inDerLuft = ({ zustand }: Pick<MenschSicht, 'zustand'>): boolean => zustand === 'zielt' || zustand === 'hangelt' || zustand === 'fliegt';
/** Der Weg durch die Luft gehört nicht dazu: Er hat seine eigenen Schritte (flieger.ts). */
const AUSGAENGE = DURCHGAENGE.filter((d) => d.hinaus && d !== FLIEGERWEG).map((d) => ({ nr: d.nr, ort: d.a }));
/** Nur mit der Kaugummikanone in der Hand schickt ein Zeichen das Alien dorthin. */
const ROLLTORLOCH = { nr: FLIEGERWEG.nr, ort: ausgangOrt(FLIEGERWEG.nr) };
/** Zum gegrabenen Ausgang geht es nur durch dieses Tunnelnetz: erst zu einem seiner Löcher, dann unten weiter. */
const GRABNETZ = tunnelBei(GRABUNG.a.x, GRABUNG.a.z).tunnel.netz, GRABLOECHER = LOECHER.filter((l) => l.netz === GRABNETZ);
const untenZu = (l: Punkt): number => Math.hypot(l.x - GRABUNG.a.x, l.z - GRABUNG.a.z) / TUNNELWERTE.schnell;
const TORE = GARTENTORE.map((t) => ({ nr: t.nr, ort: { ...tormitte(t), y: 0 } }));
/** Nur für den, der im Flitzer sitzt: die Schranke am Ende der Autostrecke. */
const AUTOTORE = [{ nr: AUTOTOR.nr, ort: { ...tormitte(AUTOTOR), y: 0 } }];
/** Die Ablage, auf der dieses Werkzeug liegt: Für den Wegweiser muss eine Stelle immer dasselbe Objekt sein. */
const ablage = (w: Punkt): number => ABLAGEN.findIndex((a) => Math.hypot(a.x - w.x, a.z - w.z) < 0.01);
const weiter = wegweiser(), imGarten = gartenweiser();

/** So weit voraus zeigt der Pfeil auf der Autostrecke: Zeigte er auf den nächsten Knick, stünde er schon unter der Schnauze. */
const VORAUS = 2.4;
/** Im Flitzer geht es draußen immer über die Autostrecke. Wer daneben im Garten steht, muss erst an ihren Anfang. */
function fahrweg(f: Punkt): Wegstueck | null {
  if (Math.abs(f.x - STRECKE.x) > STRECKE.b / 2 || Math.abs(f.z - STRECKE.z) > STRECKE.t / 2) {
    const hin = imGarten(f, [FAHRLINIE[1]!]);
    return hin && { weg: [...hin.weg, ...FAHRLINIE.slice(2)], laenge: hin.laenge + FAHRLAENGE };
  }
  let nah = Infinity, da = 0;
  for (let i = 1; i < FAHRLINIE.length; i++) {
    const a = FAHRLINIE[i - 1]!, b = FAHRLINIE[i]!, dx = b.x - a.x, dz = b.z - a.z, u = Math.max(0, Math.min(1, ((f.x - a.x) * dx + (f.z - a.z) * dz) / (dx * dx + dz * dz))), d = Math.hypot(f.x - a.x - dx * u, f.z - a.z - dz * u);
    if (d < nah) { nah = d; da = i; }
  }
  const rest = FAHRLINIE.slice(da), weit = rest.findIndex((p, i) => i === rest.length - 1 || weitZu(f, p) > VORAUS), weg = rest.slice(weit);
  return { weg, laenge: weg.reduce((n, p, i) => n + weitZu(p, i ? weg[i - 1]! : f), 0) };
}
const FAHRLAENGE = FAHRLINIE.slice(2).reduce((n, p, i) => n + weitZu(p, FAHRLINIE[i + 1]!), 0);
/** Ist die Katzenklappe offen, führt der Pfeil im Flitzer dorthin und gleich hindurch: Nur dort passt er hinaus, und aussteigen muss dafür niemand. */
const VOR_DER_KLAPPE = 1.6;
function klappenweg(f: Punkt, hin: Wegstueck | null): Wegstueck | null {
  const raus = FAHRLINIE[1]!, { a } = DURCHGAENGE[HAUSTUERKLAPPE]!;
  if (weitZu(f, a) < VOR_DER_KLAPPE || (Math.abs(f.x - a.x) < 1 && f.z < a.z)) return { weg: [raus], laenge: weitZu(f, raus) };
  return hin && { weg: [...hin.weg, raus], laenge: hin.laenge + weitZu(a, raus) };
}

/** So nah an einer Ecke im Rohr zeigt das Zeichen schon um sie herum. */
const UM_DIE_ECKE = 1;
/** Aus den Rohren geht es ebenso: erst um die Ecken zu der Öffnung, von der aus es am kürzesten ist. */
function ausDemRohr(f: Punkt, orte: readonly Punkt[]): Wegstueck | null {
  let bestes: Wegstueck | null = null;
  for (const [nr, l] of ROHRLOECHER.entries()) {
    const drin = rohrweg(f, nr), danach = drin.laenge < Infinity ? weiter(rohrDavor(l), orte) : null;
    if (!danach) continue;
    const laenge = drin.laenge / ROHRWERTE.schnell + danach.laenge;
    if (!bestes || laenge < bestes.laenge) bestes = { weg: [...drin.weg.slice(drin.weg.length > 1 && weitZu(f, drin.weg[0]!) < UM_DIE_ECKE ? 1 : 0), ...danach.weg], laenge };
  }
  return bestes;
}
/** Aus Tropfstadt geht es nur durch das Loch, durch das man kam: Dort steht das Zeichen, auf der Höhe des Torplatzes. */
function ausDerStadt(f: Punkt, orte: readonly Punkt[]): Wegstueck | null {
  const danach = weiter(stadtDavor, orte);
  return danach && { weg: [stadtDrin, ...danach.weg], laenge: weitZu(f, stadtDrin) + danach.laenge };
}
/** Unter dem Boden geht es erst zu dem Loch, von dem aus es am kürzesten ist. Unten läuft man schneller, das zählt mit. */
function vonUnten(f: Punkt, orte: readonly Punkt[]): Wegstueck | null {
  const { netz } = tunnelBei(f.x, f.z).tunnel;
  let bestes: Wegstueck | null = null;
  for (const l of LOECHER) {
    const weg = l.netz === netz ? weiter(l, orte) : null;
    if (!weg) continue;
    const laenge = Math.hypot(l.x - f.x, l.z - f.z) / TUNNELWERTE.schnell + weg.laenge;
    if (!bestes || laenge < bestes.laenge) bestes = { weg: [l, ...weg.weg], laenge };
  }
  return bestes;
}
/** Im Sprung zählt noch die Sache, von der man kommt, bis man fast bei der nächsten ist: Sonst liefe das Zeichen einem davon. */
const ABSPRUNG = 1.2, KNAPP_DARUNTER = 0.3;
/** Auf der wievielten Sache im Schuhkarton steht man? −1: auf dem Boden. */
const sacheUnter = (f: Punkt3): number => KARTONSACHEN.findIndex((m) => m.y <= f.y + KNAPP_DARUNTER && kreisGegen(f.x, f.z, ABSPRUNG, m) !== null);
/** Aus dem Schuhkarton hinaus: das Zeichen steht über der nächsten Sache, auf die man springen muss, und zuletzt am Weg selbst. Am Anfang steht es gleich über dem Startloch. */
function kartonziel(sicht: Sicht, f: MenschSicht, gier: number): Ziel | null {
  const offen = startlochOffen(sicht.durchgaenge) ? STARTLOCH : kartonweg(sicht.durchgaenge);
  if (!offen) return null;
  const { art, a } = DURCHGAENGE[offen.nr]!, letzte = KARTONSACHEN.findIndex((m) => liegtUeber(m, a.x, a.z)), hier = sacheUnter(f);
  // Zum Startloch geht es über den Boden, geradewegs, auch von oben herunter.
  const weg: Punkt3[] = [...(offen.nr === STARTLOCH.nr ? [] : hier > letzte ? KARTONSACHEN.slice(letzte + 1, hier).reverse() : KARTONSACHEN.slice(hier + 1, letzte)), a].map(({ x, y, z }) => ({ x, y, z }));
  const laenge = weg.reduce((n, p, i) => n + weitZu(p, i ? weg[i - 1]! : f), 0);
  return laenge < DURCHGANG.reichweite && Math.abs(a.y - f.y) <= DURCHGANG.hoehe ? null
    : { art: art as KartonwegArt, unten: false, grad: richtung(f, weg[0]!, gier), weit: Math.round(laenge), weg: weg.map(({ x, z }) => ({ x, z })), hoehe: weg[0]!.y, hinauf: a.y - f.y > KANTE.hoehe };
}
/** Wohin als Nächstes und auf welchem Weg. Ist man schon da, zeigt nichts mehr dorthin: Dann steht dort der Knopf, oder man läuft einfach weiter. */
function zielVon(sicht: Sicht, f: MenschSicht, gier: number): Ziel | null {
  // An Kanone und Seil und im Flug zählt nur der nächste Handgriff, und auf der Kreatur sind mehrere Wege gleich gut: Die stehen alle da (ritt.ts).
  if (f.gang !== null || f.zustand === 'zappelt' || inDerLuft(f) || reitetGerade(f)) return null;
  if (imKarton(f)) return kartonziel(sicht, f, gier);
  const unten = untenDrin(f.y), stadt = imStadt(f.y), alle = alleSchluessel(sicht.schluessel);
  const ziel = (art: Ziel['art'], weg: (Wegstueck & { nass?: boolean }) | null, ab: number): Ziel | null => {
    if (!weg) return null;
    const ende: Punkt & Partial<Punkt3> = weg.weg.at(-1)!, zwischendurch: Partial<Punkt3> = weg.weg[0]!, hoehe = ende.y ?? 0, fehlt = hoehe - Math.max(0, f.y), hinauf = fehlt > KANTE.hoehe;
    // Wer genau unter dem Tisch steht, auf dem es liegt, ist noch nicht da.
    // Im Wasser schwebt man leicht knapp darunter: Dort zählt, ob der Knopf angeht.
    if (weg.nass && weg.weg.length === 1 ? KAESTEN[vorKasten(f) ?? -1] === ende || DURCHGAENGE[vorDurchgang(f)?.nr ?? -1]?.a === ende : weg.laenge < ab && !hinauf) return null;
    return { art, unten: unten && !stadt, grad: richtung(f, weg.weg[0]!, gier), weit: Math.round(Math.hypot(weg.laenge, hinauf ? fehlt : 0)), weg: weg.weg.map(({ x, z }) => ({ x, z })), hoehe: stadt ? stadtDrin.y : weg.weg.length === 1 ? hoehe : zwischendurch.y ?? 0, hinauf, ...(weg.nass && { schwimmt: true }) };
  };
  const faehrt = f.zustand === 'faehrt';
  if (!unten && !drinnen(f)) return ziel('tor', faehrt ? fahrweg(f) : imGarten(f, TORE.map((t) => t.ort)), 0);
  const nass = !unten && unterWasser(f), trocken = (orte: readonly Punkt[]): Wegstueck | null => (imRohr(f.y) ? ausDemRohr(f, orte) : stadt ? ausDerStadt(f, orte) : unten ? vonUnten(f, orte) : weiter(f, orte));
  /** Was im großen Aquarium liegt und wer darin schwimmt, für den geht es durch eine Wasserhaut. */
  const zuOben = (orte: readonly Punkt[]): (Wegstueck & { nass?: boolean }) | null => {
    const dort = orte.filter(unterWasser), hier = orte.filter((o) => !unterWasser(o)), rein = dort.length ? wegInsWasser(f, dort, (_, z) => trocken(z)) : null, raus = !hier.length ? null : nass ? wegAusDemWasser(f, hier, weiter) : trocken(hier) ?? (inDerHaut(f) ? wegAusDemWasser(f, hier, weiter) : null);
    return rein && (!raus || rein.laenge < raus.laenge) ? { ...rein, nass: true } : raus;
  },  amGraben = unten && !stadt && !imRohr(f.y) && tunnelBei(f.x, f.z).tunnel.netz === GRABNETZ;
  /** Der gegrabene Ausgang liegt unten: Wer schon in seinem Netz ist, läuft hin, alle anderen erst zu einem Loch, das hineinführt. */
  const zurGrabung = (): Wegstueck | null => {
    if (amGraben) return { weg: [GRABUNG.a], laenge: untenZu(f) };
    let bestes: Wegstueck | null = null;
    for (const l of GRABLOECHER) { const w = zuOben([l]); if (w && (!bestes || w.laenge + untenZu(l) < bestes.laenge)) bestes = { weg: [...w.weg, GRABUNG.a], laenge: w.laenge + untenZu(l) }; }
    return bestes;
  };
  const hin = (orte: readonly Punkt[]): Wegstueck | null => {
    const oben = orte.filter((o) => o !== GRABUNG.a), a = oben.length ? zuOben(oben) : null, b = oben.length < orte.length ? zurGrabung() : null;
    return a && b ? (b.laenge < a.laenge ? b : a) : a ?? b;
  },
    // Erst, wo der Knopf angeht, darf der Wegpunkt weg; an ein Kästchen reicht man weiter heran.
    vorKaestchen = unten ? 0 : 1.2, nah = amGraben ? TUNNELWERTE.reichweite * 0.9 : unten ? 0 : DURCHGANG.reichweite * 0.9;
  const klappe = sicht.durchgaenge[HAUSTUERKLAPPE];
  if (faehrt && klappe?.zustand === 'offen') { const z = ziel('ausgang', klappenweg(f, hin([DURCHGAENGE[HAUSTUERKLAPPE]!.a])), 0); return z && { ...z, farbe: klappe.farbe }; }
  if (!alle) return ziel('schluessel', hin(KAESTEN.filter((k) => sicht.kaesten[k.nr]?.zustand === 'zu')), vorKaestchen);
  const wege = (passt: (d: DurchgangSicht) => boolean): Punkt[] => AUSGAENGE.filter((d) => !sicht.durchgaenge[d.nr]!.gesperrt && passt(sicht.durchgaenge[d.nr]!)).map((d) => d.ort);
  const inFarbe = (z: Ziel | null, ende: Punkt | undefined): Ziel | null => z && { ...z, farbe: sicht.durchgaenge[AUSGAENGE.find((d) => d.ort === ende)!.nr]!.farbe };
  const offen = wege((d) => d.zustand === 'offen'), bereit = offen.length ? offen : wege((d) => freigeschaltet(d, sicht.werkzeuge));
  if (bereit.length) { const weg = hin(bereit); return inFarbe(ziel('ausgang', weg, nah), weg?.weg.at(-1)); }
  const liegen = sicht.werkzeuge.filter((w) => !w.da && ablage(w) >= 0);
  if (liegen.length) {
    const weg = hin(liegen.map((w) => ABLAGEN[ablage(w)]!)), ende = weg?.weg.at(-1), z = ziel('werkzeug', weg, 0);
    const { art: werkzeug, farbe } = liegen.find((w) => ABLAGEN[ablage(w)] === ende) ?? liegen[0]!;
    return z && { ...z, werkzeug, farbe };
  }
  return ziel('suche', hin(wege((d) => d.zustand === 'unbekannt')), nah);
}

/** Was man für die Ausgänge braucht, die man kennt, und was man schon gesehen oder in der Tasche hat. */
function bedarfAus({ werkzeuge, durchgaenge }: Sicht): Bedarf[] {
  const kennt = durchgaenge.filter((d) => werkzeugFuer(d.nr) !== null && (d.zustand === 'offen' || d.zustand === 'verriegelt'));
  // Nach Farbe sortiert: Dann steht jede immer an derselben Stelle, egal, was man zuerst findet.
  return Object.values(WERKZEUG_FUER).flatMap((art): Bedarf[] => {
    const w = werkzeuge.find((e) => e.art === art), d = kennt.find((e) => werkzeugFuer(e.nr) === art);
    return w || d ? [{ art, farbe: d?.farbe ?? w?.farbe ?? null, stand: d && (d.drin || d.zustand === 'offen') ? 'drin' : !w ? 'fehlt' : w.da ? 'da' : 'liegt' }] : [];
  }).sort((a, b) => (a.farbe ?? 4) - (b.farbe ?? 4));
}

/** Damit sich ihre Zeichen von denen der Ausgänge zu Fuß unterscheiden. */
const AB_HIER_RITT = 100;
/** Ist die Hand so nah, sieht man die Waffe selbst: Ein Zeichen darüber verdeckte sie nur. */
const WAFFE_VOR_AUGEN = 4;
/** Wo die Waffen des Alien liegen und wohin die in seiner Hand gehört. Das bleibt stehen, auch wenn schon jemand im Garten ist: Gerade dann ist der Ausgang ja offen. */
function mitWaffen({ alien, waffen, durchgaenge, flieger }: Sicht, alle: Ausweg[], zeigbar: (ort: Punkt3) => Punkt3): Ausweg[] {
  const farbe = (nr: number): Ausgangfarbe | null => durchgaenge[nr]?.farbe ?? null, nr = waffen.find((w) => w.art === alien.waffe?.art)?.durchgang;
  const ruft = nr === undefined || vorOffenem({ hand: alien.hand, durchgaenge, flieger }) === nr ? [] : [...AUSGAENGE, ROLLTORLOCH].filter((d) => d.nr === nr).map((d): Ausweg => ({ art: 'ausgang', nr, ort: zeigbar(d.ort), farbe: farbe(nr), offen: true, zu: false, ruft: true }));
  return [...ruft, ...alle.filter((a) => a.art !== 'ausgang' || a.nr !== nr), ...waffen.filter((w) => w.lage === 'liegt' && Math.hypot(w.x - alien.hand.x, w.z - alien.hand.z) > WAFFE_VOR_AUGEN).map((w): Ausweg => ({ art: 'waffe', nr: w.durchgang, ort: { x: w.x, y: 0, z: w.z }, farbe: farbe(w.durchgang), offen: false, zu: false }))];
}

/**
 * Für Menschen jeder Ausgang, den sie freigeschaltet haben, und jedes Werkzeug, das sie liegen sahen; für das Alien jeder, durch den man hinauskann. Im Schuhkarton stehen dafür die beiden Wege aus ihm heraus da. Ist jemand im Garten, zählen für ihn und
 * für das Alien nur noch die Tore. Wohin der Wegpunkt schon führt, zeigt kein zweiter Pfeil.
 */
function auswegeAus(sicht: Sicht, f: MenschSicht | null, ziel: Ziel | null): Ausweg[] {
  // Mit jemandem in der Hand zählt nur der Schuhkarton.
  if (sicht.ergebnis || sicht.ich.rolle === 'alien' && (sicht.alien.pflicht || sicht.alien.traegt) || sicht.ich.rolle === 'mensch' && (!f || f.zustand === 'zappelt')) return [];
  if (f && reitetGerade(f)) return rittwege(sicht).map(({ nr, ort, farbe }): Ausweg => ({ tier: true, art: 'ausgang', nr: AB_HIER_RITT + nr, ort, farbe, offen: true, zu: false }));
  // In Tropfstadt zeigten sie durch die Decke; hinaus führt erst einmal nur das Loch.
  if (f && imStadt(f.y)) return [];
  if (f && imKarton(f)) {
    // Durchs Startloch läuft man einfach: Da gibt es nichts zu wählen, und der Wegpunkt steht schon davor.
    if (startlochOffen(sicht.durchgaenge)) return [];
    const offen = kartonweg(sicht.durchgaenge);
    // Wer schon oben springt, hat sich entschieden: EASY stünde ihm nur vor der Figur.
    return f.gang !== null ? [] : [...(f.y < SPRUNGHOEHE ? [{ art: 'easy' as const, d: LEITER }] : []), ...(offen ? [{ art: 'hard' as const, d: DURCHGAENGE[offen.nr]! }] : [])].map(({ art, d }) => ({ art, nr: d.nr, ort: d.a, offen: true, zu: false }));
  }
  const zeichen = fliegerzeichen(sicht, f), luft: Ausweg[] = zeichen ? [{ art: 'ausgang', nr: FLIEGERWEG.nr, farbe: 4, ...zeichen }] : [];
  // Wer zielt, am Seil hängt oder fliegt, hat sich entschieden: Alle anderen Zeichen nähmen ihm nur die Sicht.
  if (f && inDerLuft(f)) return luft;
  // Wer fliegt, braucht kein Tor.
  const laeuftDraussen = (m: MenschSicht): boolean => m.gang === null && m.zustand !== 'zappelt' && !inDerLuft(m) && !untenDrin(m.y) && !drinnen(m);
  const tore = f ? laeuftDraussen(f) : sicht.menschen.some(laeuftDraussen), ohneSchluessel = !alleSchluessel(sicht.schluessel), dort = ziel?.weg.at(-1);
  /** Was unter der Erde liegt, zeigt sich von oben an dem Loch, das hineinführt, und dem Alien dort, wo man herauskommt. */
  const zeigbar = (ort: Punkt3): Punkt3 => {
    if (ort !== GRABUNG.a || (f && untenDrin(f.y))) return ort;
    if (!f) return GRABUNG.b;
    const l = GRABLOECHER.reduce((a, b) => (Math.hypot(b.x - f.x, b.z - f.z) < Math.hypot(a.x - f.x, a.z - f.z) ? b : a));
    return { x: l.x, y: 0, z: l.z };
  };
  // Durch die Schranke kommt nur, wer fährt, und wer fährt, soll dorthin. Dem Alien zeigt sie sich, solange es dort ein Auto fahren sieht.
  const draussenTore = f ? (f.zustand === 'faehrt' ? AUTOTORE : TORE) : sicht.flitzer?.lage === 'faehrt' && !drinnen(sicht.flitzer) ? [...TORE, ...AUTOTORE] : TORE;
  const alle = tore ? draussenTore.map(({ nr, ort }): Ausweg => ({ art: 'tor', nr, ort, offen: true, zu: false })) : [...AUSGAENGE.flatMap(({ nr, ort: dort }): Ausweg[] => {
    const ort = zeigbar(dort);
    const d = sicht.durchgaenge[nr];
    if (!d || !(sicht.ich.rolle === 'mensch' ? freigeschaltet(d, sicht.werkzeuge) : d.zustand === 'offen' || d.zustand === 'verriegelt')) return [];
    return [{ art: 'ausgang', nr, ort, farbe: d.farbe, offen: d.zustand === 'offen' && !d.gesperrt, zu: d.gesperrt === true || (d.zustand !== 'offen' && ((ohneSchluessel && d.auf < d.riegel) || !istVersorgt(d, sicht.werkzeuge))) }];
  }), ...(sicht.ich.rolle === 'mensch' ? sicht.werkzeuge.filter((w) => !w.da) : []).map((w): Ausweg => ({ art: 'werkzeug', nr: ablage(w), ort: { x: w.x, y: w.y, z: w.z }, offen: false, zu: false, werkzeug: w.art, farbe: w.farbe })), ...luft];
  if (sicht.ich.rolle === 'alien') return mitWaffen(sicht, alle, zeigbar);
  return alle.filter((a) => !dort || a.ort.x !== dort.x || a.ort.z !== dort.z);
}

/** Hier schwebt das Zeichen zu etwas Kaputtem: über dem Ding, nicht davor auf dem Boden. */
export const pannenort = (spiel: Pannenart): Punkt3 => ({ ...STATIONEN[spiel], y: 4 });
/** Und das zum Schuhkarton über seiner Mitte: Dort lässt die Hand los. */
export const KARTONORT: Punkt3 = { x: (KARTON.x0 + KARTON.x1) / 2, y: PAPPE.hoehe, z: (KARTON.z0 + KARTON.z1) / 2 };

/** In so vielen Schritten läuft der Ring um einen Knopf; dazwischen gleitet er von selbst (jagd.css). */
const RINGSCHRITTE = 20;
const ring = (rest: number, von: number): number | null => (rest > 0 ? Math.floor((1 - rest / Math.max(rest, von)) * RINGSCHRITTE) / RINGSCHRITTE : null);
function alienLage({ alien, menschen, waffen, durchgaenge, flieger }: Sicht, { faustPause, horchPause }: Seit, uebersicht: boolean): AlienLage {
  const schuld = (was: Stoerung): Pannenart | null => alien.pannen.find((p) => STOERT[p.spiel] === was)?.spiel ?? null;
  const wirft = alien.traegt !== null || alien.flitzer !== null, voll = wirft || alien.haelt !== null || alien.waffe !== null;
  const { waffe } = alien, vor = waffe && !alien.pflicht ? vorOffenem({ hand: alien.hand, durchgaenge, flieger }) : null;
  return {
    weg: alien.pflicht !== null, uebersicht, voll,
    faust: ring(alien.eigen?.schlagPause ?? 0, faustPause), horchen: ring(alien.eigen?.horchPause ?? 0, horchPause),
    faustlos: schuld('faustlos'), taub: schuld('taub'),
    karton: alien.traegt !== null && !alien.pflicht,
    ziel: null, wirft, hinein: false,
    zappelt: alien.traegt && (menschen.find((m) => m.id === alien.traegt!.id)?.zappeln ?? 0),
    pannen: alien.pannen.map((p) => p.spiel), davor: voll || alien.pflicht ? null : vorPanne(alien),
    waffe: waffe && { art: waffe.art, farbe: durchgaenge[waffen.find((w) => w.art === waffe.art)?.durchgang ?? -1]?.farbe ?? null, vor: vor === null ? null : waffePasst(waffe.art, vor) ? 'passt' : 'falsch' },
  };
}

/** Der Churro ist der einzige, der tanzt: Sein Skin hat diese Nummer. */
export const CHURRO = 13;
/** Beim Klettern und Schwimmen ist vom Tanzen keine Rede. */
const AUF_FUESSEN: ReadonlySet<MenschSicht['zustand']> = new Set(['steht', 'laeuft', 'springt']);
function menschLage(sicht: Sicht, id: MenschId, f: MenschSicht | null, gier: number, { echos }: Gehoert): MenschLage {
  const tat: Tat = f ? wasTutTun(sicht, f) : { art: 'nichts', stand: null, laeuft: false };
  const frei = f !== null && tat.art !== 'zappeln' && tat.art !== 'aufstehen' && tat.art !== 'klebt' && tat.art !== 'unterwegs' && f.gang === null, verdeckt = f?.geheim?.verdeckt === true;
  return {
    // In der Verlängerung ist jedes das letzte.
    leben: Math.min(sicht.uhr.phase === 'verlaengerung' ? 1 : Infinity, KARTONWERTE.leben - (sicht.stand.find((s) => s.id === id)?.faenge ?? 0)),
    drin: f !== null,
    frei,
    // Unter der Erde sieht es niemanden, aber es spürt jeden: „Versteckt“ wäre dort ein falsches Versprechen.
    // In den Rohren stimmt es, solange man stillsteht.
    versteckt: f?.geheim?.verdeckt === true && (imRohr(f.y) || imStadt(f.y) ? f.tempo <= ROHRWERTE.steht : !untenDrin(f.y)),
    // Wer an der Wand klebt, soll die Delle sehen und kein Lob fürs Verstecken lesen.
    gedeckt: f?.geheim?.gedeckt === true && tat.art !== 'klebt',
    ziel: f && zielVon(sicht, f, gier),
    horcht: horchlage(sicht, f, echos),
    tanz: !f || !frei || !AUF_FUESSEN.has(f.zustand) || skinVon(sicht.sitze, id) !== CHURRO || (verdeckt && !untenDrin(f.y)) ? null : f.tanzt !== undefined ? 'laeuft' : kannTanzen(f, verdeckt) ? 'geht' : 'wartet',
    tat: { ...tat, stand: tat.stand === null ? null : hundertstel(tat.stand) },
  };
}

/**
 * In der Übung zeigt der Wegpunkt auch auf Dinge, die er im Spiel verschweigt, und zwar geradewegs: Der Übungsplatz ist ein Zimmer. `da`: Näher schweigt er.
 */
function uebungsziel({ art, ort }: Uebungsziel, von: Punkt, gier: number, da = 1): Ziel | null {
  const weit = weitZu(von, ort);
  return weit < da ? null : { art, unten: false, grad: richtung(von, ort, gier), weit: Math.round(weit), weg: [{ x: ort.x, z: ort.z }], hoehe: 0, hinauf: false };
}

/** Wie das eigene Bild gerade steht. */
export interface Blick { gier: number; uebersicht: boolean; /** Nur beim Alien: AlienLage.hinein. */ hinein?: boolean; zuschauer?: Pick<ZuschauLage, 'art' | 'ziel' | 'filmt'> }

export function lageAus(sicht: Sicht, seit: Seit, blick: Blick = { gier: Math.PI, uebersicht: false }, gehoert: Gehoert = STILLE, uebung: Uebungsziel | null = null): Lage {
  const { ich } = sicht, istAlien = ich.rolle === 'alien';
  const f = ich.mensch === null ? null : sicht.menschen.find((m) => m.id === ich.mensch) ?? null;
  const mensch = ich.mensch === null ? null : menschLage(sicht, ich.mensch, f, blick.gier, gehoert);
  const schaut = mensch !== null && !mensch.drin && !sicht.ergebnis, { art, ziel: gefolgt, filmt } = blick.zuschauer ?? { art: 'haus' as const, ziel: null, filmt: false };
  // Zum Versteck führt er, bis man wirklich darin ist: Einen Schritt davor stand man sonst ratlos da.
  if (uebung && mensch?.frei && f && !untenDrin(f.y)) mensch.ziel = uebung.art === 'versteck' && mensch.versteckt ? null : uebungsziel(uebung, f, blick.gier, uebung.art === 'versteck' ? 0.2 : undefined);
  return {
    rolle: ich.rolle, phase: sicht.uhr.phase, rest: Math.ceil(sicht.uhr.rest), schluessel: { ...sicht.schluessel },
    // Wer selbst im Schuhkarton sitzt, sieht die anderen darin neben sich.
    // Beim Zuschauen hat jeder, der noch da ist, seinen eigenen Knopf.
    andere: sicht.stand.flatMap(({ id, lage }): Andere[] => (id === ich.mensch || lage === 'haus' || (schaut && lage === 'karton') || (lage === 'karton' && f && imKarton(f)) ? [] : [{ id, skin: skinVon(sicht.sitze, id), lage }])),
    auswege: auswegeAus(sicht, f, mensch?.ziel ?? null),
    werkzeuge: istAlien ? [] : bedarfAus(sicht),
    hinweis: istAlien ? hinweisAlien(sicht, seit, gehoert) : schaut && filmt ? null : hinweisMensch(sicht, f, mensch?.tat ?? null, seit, gehoert, mensch?.ziel ?? null),
    mensch,
    // Oben im Bild ist beim Alien immer hinten im Haus.
    alien: istAlien ? { ...alienLage(sicht, seit, blick.uebersicht), hinein: sicht.alien.traegt !== null && blick.hinein === true, ziel: uebung && uebungsziel(uebung, sicht.alien.hand, Math.PI) } : null,
    ueberspringbar: mensch !== null && !mensch.drin && (blick.zuschauer?.filmt ?? false),
    zuschauen: schaut ? { art, filmt, ziel: art === 'folgen' ? gefolgt : null, aliens: 1 + sicht.weitere.length, da: sicht.menschen.map(({ id }) => ({ id, skin: skinVon(sicht.sitze, id) })) } : null,
  };
}

/** Wo die Anzeige ihre Werte herbekommt. Alles sind Abfragen, keine Werte: Gefragt wird, wenn gezeichnet wird. */
export interface Spielquelle {
  sicht(): Sicht | null;
  blick(): Blick;
  gehoert(): Gehoert;
  /** Wo diese Stelle im Bild liegt, von links oben (0) bis rechts unten (1), auch daneben; `null` hinter der Kamera. */
  imBild(ort: Punkt3): { x: number; y: number } | null;
  /** Beim Klettern und in der Hand: wie es mit dem nächsten Druck im Takt steht. */
  zug(): Zug | null;
  /** Geschleudert am Boden: wie weit er sich schon hochgedrückt hat, 0 bis 1; `null` = hier hilft kein Drücken. */
  gerappelt(): number | null;
  /** Wo im Bild gerade jemand steht, den man sehen soll, und beim Alien der Kreis, in dem es zupackt: Dort weicht alles, was über dem Bild liegt (platzmachen.ts). Es ist nur drin, wen das Bild auch zeigt. */
  leute?(): readonly Bildkasten[];
  /** Wohin die Übung gerade schickt. */
  ziel?(): Uebungsziel | null;
}

/** Schaut alle 50 ms nach und zeichnet nur neu, wenn sich etwas Sichtbares geändert hat. */
export function useLage(quelle: Spielquelle): Lage | null {
  const [lage, setLage] = useState<Lage | null>(null), seit = useRef<Seit | null>(null);
  useEffect(() => {
    let zuletzt = '';
    const lies = (): void => {
      const s = quelle.sicht();
      if (!s) return;
      seit.current = merke(seit.current, s);
      const neu = lageAus(s, seit.current, quelle.blick(), quelle.gehoert(), quelle.ziel?.() ?? null), text = JSON.stringify(neu);
      if (text !== zuletzt) { zuletzt = text; setLage(neu); }
    };
    lies();
    const uhr = setInterval(lies, 50);
    return () => clearInterval(uhr);
  }, [quelle]);
  return lage;
}
