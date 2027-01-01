/**
 * Szene, Klang und Steuerung zusammen auf einer Fläche. `Spielflaeche` ruft das hier und legt die Anzeige darüber; Knöpfe
 * und Tasten außer Laufen, Umsehen und der Hand gehören dorthin.
 */
import { wirdGefuehrt } from '@brauweg/schuhkarton-kern/jagd/bewegung';
import type { EreignisSicht, Punkt, Punkt3, Rolle } from '@brauweg/schuhkarton-kern/jagd/typen';

import type { Guete } from '../modelle/schnittstellen';
import { alienEingabe, alienStick, type AlienZiele, type Zeiger } from './eingabe/alien';
import { beiGeraet, holeGeraet } from './eingabe/geraet';
import { menschEingabe, menschZeigt } from './eingabe/mensch';
import { Nachlauf } from './eingabe/nachlauf';
import { beiSteuerung, holeSteuerung, type Steuerung } from './eingabe/steuerung';
import { verbindeZusatz } from './eingabe/zusatz';
import { zuschauEingabe } from './eingabe/zuschauer';
import { fingerAlsStick, lenktImBild, stickAmGeraet } from './flieger/bedienung';
import { verbindeGefuehl } from './gefuehl/anschluss';
import { stickZuWelt } from './kamera';
import { reitwand, Rittlenkung } from './rittkamera';
import type { Klangmelder } from './klang';
import { verbindeJagdKlang } from './klang/anschluss';
import type { Inkursionsmelder } from './klang/inkursionsklang';
import { Jagdvorrat } from './modelle/vorrat';
import type { Spielablauf } from './spielablauf';
import { Szene, type SzeneVorgabe } from './szene';
import { wechsle } from './umschalten';

export interface Jagdvorgabe {
  /** Nimmt die Finger an und trägt Bild und Überblendung. */
  flaeche: HTMLElement;
  rolle: Rolle;
  guete: Guete;
  ablauf: Spielablauf;
  /** `false` für stumme Proben. */
  klang?: boolean;
  beiEreignis?: (e: EreignisSicht) => void;
  /** Das Gerät schafft die Güte nicht. Ab hier entsteht nebenher das leichtere Bild. */
  zuLangsam?: () => void;
  /** Die Kamera des Alien steht vor dem Kaputten; siehe `SzeneVorgabe`. */
  beiAnkunft?: (wo: { x: number; y: number } | null) => void;
  /** Das leichtere Bild hat das alte abgelöst. */
  beiWechsel?: (s: Szene) => void;
}
export interface Jagd {
  /** Die Szene im Bild. Wechselt die Güte, ist es danach eine andere. */
  readonly szene: Szene;
  entsorgen(): void;
}

const nichts = (): void => undefined;
const NIRGENDS = { rechts: 0, vor: 0 } as const;

export function starteJagd(v: Jagdvorgabe): Jagd {
  const { flaeche, ablauf, rolle } = v;
  const baueHalter = (): HTMLDivElement => {
    const h = document.createElement('div');
    h.className = 'sk-szene';
    flaeche.prepend(h);
    return h;
  };
  let halter = baueHalter(), brichAb = nichts, gesperrt = false;
  const tritte = new Set<(ort: Punkt3, staerke: number) => void>(), tritt = (ort: Punkt3, staerke: number): void => { for (const h of tritte) h(ort, staerke); };
  const klinger = new Set<Klangmelder>(), klinge: Klangmelder = (...k) => { for (const h of klinger) h(...k); };
  const welten = new Set<Inkursionsmelder>(), inkursion: Inkursionsmelder = (...i) => { for (const h of welten) h(...i); };
  const bilder = new Set<(zeit: number) => void>(), bild = (zeit: number): void => { for (const h of bilder) h(zeit); };

  // Eingabe, Klang und Vorfälle fragen immer nach `szene`; beim Wechsel der Güte bleiben sie deshalb, wie sie sind, und kein
  // gehaltener Finger und keine gedrückte Taste geht verloren.
  let szene = new Szene({
    halter, guete: v.guete, rolle, ablauf, beiAlienschritt: tritt, beiKlang: klinge, beiInkursion: inkursion, beiBild: bild, beiAnkunft: (wo) => v.beiAnkunft?.(wo),
    zuLangsam: () => {
      if (v.guete === 'niedrig' || brichAb !== nichts) return;
      v.zuLangsam?.();
      const alt = szene, altHalter = halter, neuHalter = baueHalter();
      neuHalter.style.visibility = 'hidden';
      const ab = wechsle({
        vorrat: new Jagdvorrat('niedrig'),
        szene: (vorrat) => new Szene({
          halter: neuHalter, guete: 'niedrig', rolle, ablauf, abloesung: { von: alt, vorrat },
          // Läuft die neue noch verdeckt neben der alten mit, setzte sonst jeder Fuß zweimal auf.
          beiAlienschritt: (ort, staerke) => { if (szene !== alt) tritt(ort, staerke); },
          beiKlang: (...k) => { if (szene !== alt) klinge(...k); },
          beiInkursion: (...i) => { if (szene !== alt) inkursion(...i); },
          beiBild: (zeit) => { if (szene !== alt) bild(zeit); },
          beiAnkunft: (wo) => v.beiAnkunft?.(wo),
        }),
        waerme: (s) => s.waermeVor(),
        tausche: (s) => {
          s.uebernimm(alt);
          szene = s;
          halter = neuHalter;
          neuHalter.style.visibility = '';
          altHalter.style.visibility = 'hidden';
          v.beiWechsel?.(s);
        },
        danach: () => { alt.entsorgen(); altHalter.remove(); },
      });
      // Schlägt der Bau fehl, bleibt der leere Halter unsichtbar liegen, bis die Runde endet.
      brichAb = () => { ab(); if (halter !== neuHalter) neuHalter.remove(); };
    },
  });

  const hoerer = new Set<(e: EreignisSicht) => void>([(e) => szene.ereignis(e)]);
  if (v.beiEreignis) hoerer.add(v.beiEreignis);
  ablauf.beiEreignis = (e) => { for (const h of hoerer) h(e); };
  // Der Klang hört auf den Spielablauf und nicht auf das Netz: Nur dort steht der eigene Sprung schon, bevor der Server
  // geantwortet hat, und nur einmal.
  const quelle = {
    ablauf,
    beiEreignis: (f: (e: EreignisSicht) => void) => { hoerer.add(f); return () => { hoerer.delete(f); }; },
    beiAlienschritt: (f: (ort: Punkt3, staerke: number) => void) => { tritte.add(f); return () => { tritte.delete(f); }; },
    beiKlang: (f: Klangmelder) => { klinger.add(f); return () => { klinger.delete(f); }; },
    beiInkursion: (f: Inkursionsmelder) => { welten.add(f); return () => { welten.delete(f); }; },
    beiBild: (f: (zeit: number) => void) => { bilder.add(f); return () => { bilder.delete(f); }; },
  };
  const still = v.klang === false ? nichts : verbindeJagdKlang(quelle, v.rolle, { ohr: () => szene.ohr() });
  const taub = verbindeGefuehl(quelle, v.rolle, { ohr: () => szene.ohr() });

  /** Was gerade steuert. Der Schalter im Menü darf mitten in der Runde umgelegt werden. */
  interface Griff { sperren(an: boolean): void; entsorgen(): void }
  /** Man spielt nicht mehr mit und fliegt nur noch umher. */
  let schaut = false;
  // Im Film gehört die Kamera dem Film. Wer dabei die Maus bewegt, soll danach nicht woandershin schauen als vorher.
  const zusatz = verbindeZusatz(flaeche, rolle, { drehen: (dx, dy) => { if (!szene.filmt) (schaut ? szene.zuschauer : szene.kameraMensch).drehe(dx, dy); }, haelt: (an) => (schaut ? szene.zuschauer : szene.kameraMensch).halte(an) }), { umsehen } = zusatz;
  const ritt = new Rittlenkung();
  /** An der Hakenkanone und im Papierflugzeug lenkt man vom Bild aus, sonst läuft man, wohin die Kamera schaut. An der Wand heißt nach oben hinauf (rittkamera.ts). */
  const alsWeg = (rechts: number, vor: number): Punkt => { const f = ablauf.vorhersage.stand; return f && lenktImBild(f) ? stickAmGeraet(f, rechts, vor) : ritt.richtung(f && reitwand(f), szene.kameraMensch.blickgier, rechts, vor); };
  const mitStick = (): Griff => {
    const e = menschEingabe(flaeche, umsehen);
    ablauf.richtung = () => { const r = e.richtung(), z = zusatz.richtung(); return alsWeg(r.rechts + z.rechts, r.vor + z.vor); };
    return { sperren: nichts, entsorgen: () => e.entsorgen() };
  };
  const demFingerNach = (): Griff => {
    const lauf = new Nachlauf();
    let finger: Zeiger | null = null;
    const e = menschZeigt(flaeche, {
      ...umsehen,
      zeiger: (z) => { finger = z; },
      geheZu: (z) => { const f = ablauf.vorhersage.stand, p = f && szene.zeigtAuf(z, f); if (p) lauf.geheZu(p); },
    });
    ablauf.richtung = () => {
      const f = ablauf.vorhersage.stand, { rechts, vor } = e.richtung(), tasten = rechts !== 0 || vor !== 0;
      // In der Hand führt der Server. Wer danach wieder steht, läuft nicht dem Tipp von vorhin nach.
      if (!f || wirdGefuehrt(f) || tasten || lenktImBild(f)) lauf.halt();
      if (f && lenktImBild(f)) {
        const kasten = flaeche.getBoundingClientRect(), z = finger ? fingerAlsStick({ x: finger.x - kasten.left, y: finger.y - kasten.top }, kasten.width, kasten.height) : { rechts: 0, vor: 0 };
        szene.laufziel = null;
        return tasten ? alsWeg(rechts, vor) : alsWeg(z.rechts, z.vor);
      }
      const wand = f && reitwand(f);
      if (f && wand && !tasten) {
        // Am Boden hinter der Wand gibt es nichts, worauf der Finger zeigen könnte.
        lauf.halt();
        szene.laufziel = null;
        const z = finger ? szene.zeigtDaneben(finger, f) : { rechts: 0, vor: 0 };
        return ritt.richtung(wand, szene.kameraMensch.blickgier, z.rechts, z.vor);
      }
      const r = !f || wirdGefuehrt(f) ? { x: 0, z: 0 } : tasten ? alsWeg(rechts, vor) : lauf.richtung(f, finger && szene.zeigtAuf(finger, f), e.langsam());
      szene.laufziel = lauf.ziel;
      return r;
    };
    return { sperren: nichts, entsorgen: () => { e.entsorgen(); szene.laufziel = null; } };
  };
  const hand = (art: Steuerung): Griff => {
    // Tasten und Controller schieben die Hand auch dann, wenn sonst die Maus sie führt. Die übernimmt wieder, sobald sie sich danach bewegt.
    let schiebt = false, zuletzt = false;
    const ziele: AlienZiele = {
      zeiger: (z) => { if (schiebt) return; if (z && zuletzt) { zuletzt = false; szene.kameraAlien.eng = art === 'stick'; } szene.zeige(z); },
      greife: (z) => szene.greifeBei(z),
      schlage: () => ablauf.schlage(),
      // Mit voller Hand hieße greifen abstellen: Wer den Gefangenen unter dem Finger zum Schuhkarton ziehen will, ließe ihn sofort fallen.
      aufMensch: (z) => !ablauf.haeltEtwas && szene.aufMensch(z),
      uebersicht: (an) => { szene.kameraAlien.uebersicht = an; },
    };
    const e = (art === 'stick' ? alienStick : alienEingabe)(flaeche, ziele);
    // Das Alien schaut immer nach −z.
    ablauf.richtung = () => {
      if (gesperrt) return { x: 0, z: 0 };
      const r = e.richtung(), z = art === 'stick' ? NIRGENDS : zusatz.richtung(), an = z.rechts !== 0 || z.vor !== 0;
      if (an && !schiebt) { szene.zeige(null); szene.kameraAlien.eng = zuletzt = true; }
      schiebt = an;
      return stickZuWelt(r.rechts + z.rechts, r.vor + z.vor, Math.PI);
    };
    szene.kameraAlien.eng = art === 'stick';
    return e;
  };
  // Stick oder Finger ist eine Frage am Touchscreen. Mit Tastatur, Maus oder Controller läuft der Mensch wie mit dem Stick, und die Hand folgt der Maus.
  const gilt = (): Steuerung => (holeGeraet() === 'finger' ? holeSteuerung(rolle) : rolle === 'mensch' ? 'stick' : 'finger');
  let art = gilt();
  const nimm = (): Griff => schaut ? fliege() : rolle === 'alien' ? hand(art) : art === 'stick' ? mitStick() : demFingerNach();
  let griff = nimm();
  const wechsleArt = (): void => {
    if (gilt() === art || schaut) return;
    art = gilt();
    // Erst loslassen, dann neu: Sonst liefe die Figur mit dem Daumen weiter, den es nicht mehr gibt.
    griff.entsorgen();
    griff = nimm();
    griff.sperren(gesperrt);
  };
  // Wer nicht mehr mitspielt, fliegt: Dann gehören Finger, Tasten und Controller der Kamera, bis er wieder eine Figur hat.
  const fliege = (): Griff => {
    const e = zuschauEingabe(flaeche, { drehen: umsehen.drehen, haelt: umsehen.haelt, zoomen: (s) => szene.zuschauer.zoome(s) });
    ablauf.richtung = () => ({ x: 0, z: 0 });
    // Die Szene darf dazwischen wechseln; ihre Kamera bleibt dieselbe.
    szene.zuschauer.lenkung = () => e.lenkung();
    return { sperren: nichts, entsorgen: () => { szene.zuschauer.lenkung = () => ({ rechts: 0, vor: 0, hoch: 0 }); e.entsorgen(); } };
  };
  const abSteuerung = beiSteuerung(wechsleArt), abGeraet = beiGeraet(wechsleArt);

  // Repariert das Alien etwas, gehören Finger und Maus dem Minispiel. Vor dem ersten Bild danach ist die Hand wieder frei.
  const wache = setInterval(rolle === 'alien' ? () => {
    const fort = !ablauf.handFrei;
    if (fort !== gesperrt) { gesperrt = fort; griff.sperren(fort); zusatz.loslassen(); }
  } : () => {
    const fort = ablauf.sicht !== null && ablauf.sicht.ich.figur === null;
    if (fort === schaut) return;
    griff.entsorgen();
    schaut = fort;
    art = gilt();
    griff = nimm();
  }, 30);

  return {
    get szene() { return szene; },
    entsorgen() {
      brichAb();
      clearInterval(wache);
      still();
      taub();
      abSteuerung();
      abGeraet();
      griff.entsorgen();
      zusatz.entsorgen();
      ablauf.beiEreignis = null;
      ablauf.richtung = () => ({ x: 0, z: 0 });
      szene.entsorgen();
      halter.remove();
    },
  };
}
