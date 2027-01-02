/**
 * Der eine Hinweis, der gerade gilt. Es gibt nie zwei: Was dringender ist, steht weiter oben und verdrängt den Rest. Meistens
 * steht hier nichts, denn was man sieht, muss niemand lesen.
 *
 * Solange das Alien repariert, sagt er nichts über die Zeit. Wie lange es noch dauert, weiß das Gerät nicht, und so zu tun, als
 * wüsste es das, brächte jemanden an einen Ausgang, wenn die Hand schon wieder da ist.
 */
import { DOMINO, DURCHGAENGE, drinnen, FLIEGERWEG, HAUSTUERKLAPPE, imKarton, LEITER, WURMLOCH } from '@brauweg/schuhkarton-kern/jagd/arena';
import { vorSchranke } from '@brauweg/schuhkarton-kern/jagd/autostrecke';
import { lochDarunter } from '@brauweg/schuhkarton-kern/jagd/dinge';
import { GLASHAUS, VERSATZ, hinterGlas } from '@brauweg/schuhkarton-kern/jagd/biosphaere';
import { kartonweg, startlochOffen } from '@brauweg/schuhkarton-kern/jagd/karton';
import { aliensIn, alleSchluessel, ausgangZu, freigeschaltet, istVersorgt, streicheAus, vorDurchgang, vorOffenem, vorPanne, waffePasst, werkzeugFuer } from '@brauweg/schuhkarton-kern/jagd/tun';
import { imRohr } from '@brauweg/schuhkarton-kern/jagd/rohre';
import { imStadt } from '@brauweg/schuhkarton-kern/jagd/stadt';
import { LOECHER, untenDrin } from '@brauweg/schuhkarton-kern/jagd/tunnel';
import type { Ausgangfarbe, DurchgangSicht, MenschId, MenschSicht, Pannenart, PflichtStufe, Phase, Punkt, Sicht, WaffenArt, WerkzeugArt } from '@brauweg/schuhkarton-kern/jagd/typen';
import { DROEHNT, STOERT, STREICH, WURF, istWaffenspiel } from '@brauweg/schuhkarton-kern/jagd/werte';

import { GLASENDE } from '../sabotagefilm';
import { pflichtFuer } from './aliens';
import { beckensatz, beckensatzAlien, beckenseit, handImWasser, type Beckenseit } from './beckenhinweis';
import { eimersatz, eimersatzAlien } from './eimerhinweis';
import { fliegersatz, fliegersatzAlien } from './flieger';
import { stadtsatz, stadtseit, type Stadtseit } from './stadthinweis';
import { handDroht, hatKnopf, inDerHand, wasFehlt, type Tat } from './tun';

/** wichtig: Ab jetzt ist etwas anders. gross: jetzt handeln, kurz und riesig. warnung: du bist in Gefahr. ruhig: alles andere. */
export type Ton = 'wichtig' | 'gross' | 'warnung' | 'ruhig';
export interface Hinweis {
  /** Anhang an schuhkarton.jagd.hinweis. */
  text: string;
  ton: Ton;
  n?: number;
  /** Das Bild zur Panne. */
  spiel?: Pannenart;
  /** Die Waffe des Alien, um die es geht. */
  waffe?: WaffenArt;
  /** Das Werkzeug, um das es geht, als Bild und Wort, und die Farbe des Ausgangs, zu dem es gehört. */
  werkzeug?: WerkzeugArt;
  farbe?: Ausgangfarbe;
}
/** Etwas über die Ausgänge, das bis eben kein Mensch wusste. */
export interface Fund { art: 'moeglich' | 'vernagelt' | 'liegt' | 'geholt' | 'angesetzt'; um: number; farbe: Ausgangfarbe | null; werkzeug: WerkzeugArt }
/** Was die Sicht nicht sagt und das Gerät sich merkt, siehe merke(). Alle Zeiten in Spielzeit, null = noch nicht. */
export interface Seit {
  stufe: PflichtStufe | null; stufeSeit: number; phase: Phase; phaseSeit: number;
  /** Alle Schlüssel sind beisammen. */
  schluesselSeit: number | null;
  /** Die erste Panne der Runde. */
  panneSeit: number | null;
  /** So oft war das Alien schon weg, die laufende Reparatur mitgezählt, und so oft lag die eigene Figur schon auf der Nase. */
  reparaturen: number;
  wuerfe: number;
  liegt: boolean;
  /** Dasselbe, nur wie oft es ihn schleuderte: Davon erholt er sich schneller, wenn er drückt. */
  geschleudert: number;
  rappelt: boolean;
  /** Seit wann man im Schuhkarton sitzt, zum wievielten Mal, und seit wann man zuletzt wieder heraus ist. */
  kartonSeit: number | null;
  kartons: number;
  rausSeit: number | null;
  /** Das erste Mal, dass die Hand ganz in der Nähe zugriff, und beim Alien der erste Griff daneben. */
  kreisSeit: number | null;
  /** Das erste Mal, dass die Hand nah war und ein Loch auch, ohne dass man je unten war. */
  lochSeit: number | null;
  /** Seit wann man zum ersten Mal unter dem Boden und seit wann man im Garten ist. */
  untenSeit: number | null;
  /** Dasselbe für die Rohre. */
  rohrSeit: number | null;
  /** Und für Tropfstadt. */
  stadt: Stadtseit;
  /** Und fürs große Aquarium; beim Alien, seit wann seine Hand zum ersten Mal darin ist. */
  becken: Beckenseit;
  handNassSeit: number | null;
  gartenSeit: number | null;
  /** Seit wann man an einer Hecke hängt, und so oft war das schon. */
  klettertSeit: number | null;
  kletterungen: number;
  /** Dasselbe für die Badewanne. */
  schwimmtSeit: number | null;
  baeder: number;
  /** Seit wann er auf den Blättern der Liane springt, und zum wievielten Mal. */
  federtSeit: number | null;
  federungen: number;
  /** Dasselbe für das Lasernetz im Spinnentunnel. */
  netzSeit: number | null;
  netze: number;
  /** Von so viel läuft die Pause der Faust und die des Horchens gerade herunter; 0, solange sie bereit sind. */
  faustPause: number;
  horchPause: number;
  /** Die letzte Schallwelle: losgelaufen, und durchs ganze Haus durch. */
  horchtVon: number | null;
  horchtBis: number | null;
  /** Was man über die Ausgänge und Werkzeuge weiß, das Neueste daran, und so oft stand man schon vor einem vernagelten. */
  bekannt: { ausgaenge: readonly DurchgangSicht['zustand'][]; drin: readonly boolean[]; werkzeuge: Partial<Record<WerkzeugArt, boolean>> };
  fund: Fund | null;
  /** Seit wann man vom Käfig mit der Hakenkanone weiß. */
  kaefigSeit: number | null;
  vernagelt: number;
  /** Der Ausgang, den das Alien zuletzt wieder zugemacht hat. */
  wiederZu: { nr: number; um: number } | null;
  /** Seit wann es gerade einen zumacht. Und beim Alien: welche Waffen es kennt, und die, die zuletzt dazukam. */
  machtZuSeit: number | null;
  waffen: readonly WaffenArt[];
  neueWaffe: { art: WaffenArt; um: number } | null;
  /** Seit wann man, wieder draußen, zum ersten Mal etwas kaputt machen konnte. Die Dominosteine zählen nicht: Die gehen von Anfang an, und davor steht ihr eigener Satz. */
  streichSeit: number | null;
  /** Seit wann man zum ersten Mal im Flitzer sitzt. */
  flitzerSeit: number | null;
  /** Das erste Mal auf der Kreatur. */
  rittSeit: number | null;
  /** Seit wann die Kreatur frei herumläuft; null, solange nicht. Und so oft lief sie schon. */
  losSeit: number | null;
  /** Seit wann man nur noch zuschaut. */
  zuschautSeit: number | null;
  /** Zeit der letzten Sicht: Springt sie zurück, hat eine neue Runde begonnen. */
  zuletzt: number;
}

/** Wen das Horchen verraten hat. `um` ist Spielzeit. */
export interface Echo extends Punkt { mensch: MenschId; um: number }
/** Was zu hören war. Es steht in keiner Sicht, sondern kommt als Vorfall; das Gerät merkt sich das Letzte davon. */
export interface Gehoert { echos: readonly Echo[]; /** Da hob jemand mit dem Papierflugzeug ab. */ abflug?: number | null; /** Da hat sich jemand beim Knacken vertan. Spielzeit, null = noch nie. */ gescheppert: number | null;
  /** Beim Alien: aller Krach dieser Runde, je mit der groben Richtung (krach.ts). Beim Menschen: wann er selbst welchen gemacht hat. */
  laerm: readonly { um: number; richtung: number }[]; krach: readonly number[];
  /** Beim Alien: wo es seine ausgebüxte Kreatur zuletzt gehört hat. */
  tier: (Punkt & { um: number }) | null }
export const STILLE: Gehoert = { echos: [], gescheppert: null, laerm: [], krach: [], tier: null };

/** Das Wichtigste, was diese Sicht über Ausgänge und Werkzeuge mehr weiß als die vorige. Wer etwas aufhebt, erfährt nebenbei, wo es hinausgeht. */
function fundAus({ bekannt }: Seit, { durchgaenge, werkzeuge, zeit }: Sicht): Fund | null {
  const fund = (art: Fund['art'], nr: number, farbe = durchgaenge[nr]!.farbe): Fund => ({ art, um: zeit, farbe, werkzeug: werkzeugFuer(nr)! });
  // Geht es dabei gleich auf, sagt das schon der offene Ausgang. Legt das Alien etwas auf ein Loch im Boden, ist es auch verriegelt, aber dort sitzt kein Werkzeug.
  const sitzt = durchgaenge.find((d) => d.drin && !bekannt.drin[d.nr] && d.zustand === 'verriegelt' && werkzeugFuer(d.nr) !== null);
  if (sitzt) return fund('angesetzt', sitzt.nr);
  const geholt = werkzeuge.find((w) => w.da && !bekannt.werkzeuge[w.art]);
  if (geholt) return fund('geholt', ausgangZu(geholt.art), geholt.farbe);
  const liegt = werkzeuge.find((w) => bekannt.werkzeuge[w.art] === undefined);
  // Der Weg durch die Luft hat kein Werkzeug und seinen eigenen Satz (flieger.ts).
  const neu = durchgaenge.filter((d) => d.nr !== FLIEGERWEG.nr && bekannt.ausgaenge[d.nr] === 'unbekannt' && d.zustand !== 'unbekannt'), auf = neu.find((d) => d.zustand !== 'zu');
  // Mit dem Werkzeug lernt man auch seinen Ausgang kennen; entdeckt hat man dann aber das Werkzeug.
  if (auf && (!liegt || auf.nr !== ausgangZu(liegt.art))) return fund('moeglich', auf.nr);
  if (liegt) return fund('liegt', ausgangZu(liegt.art), liegt.farbe);
  return neu[0] ? fund('vernagelt', neu[0].nr) : null;
}

const weit = (a: Punkt, b: Punkt): number => Math.hypot(a.x - b.x, a.z - b.z);
/** Auch wer schon durch das Loch oder am Seil unterwegs ist, zählt noch als im Schuhkarton. */
const nochImKarton = (f: MenschSicht): boolean => (f.gang === null ? imKarton(f) : DURCHGAENGE[f.gang]!.karton);
/** Er steht außen an der Scheibe und schaut hinein. Wo es hineingeht, sieht man nicht von jeder Seite. */
const AM_GLAS = 1.6;
const amGlashaus = ({ x, z }: Punkt): boolean => x > GLASHAUS.x0 - AM_GLAS && x < GLASHAUS.x1 + AM_GLAS && z > GLASHAUS.z0 - AM_GLAS && z < GLASHAUS.z1 + AM_GLAS;
/** Es steht auf einem Tisch: Auf dem Boden davor fehlt erst der Weg hinauf, oben dann der hinein. */
const glashausHinweis = (f: MenschSicht): 'terrariumLoch' | 'terrariumTisch' | null => (!amGlashaus(f) || hinterGlas(f) ? null : Math.abs(f.y - VERSATZ.y) < 1.5 ? 'terrariumLoch' : f.y > -0.3 && f.y < 1 ? 'terrariumTisch' : null);
/** So nah bei ihr sagt es einem jemand, solange sie auf dem Tisch auf einen wartet. */
const WARTET_NAH = 12;
/** Der Kreis der Hand ist so nah, dass man ihn am Boden sieht. */
const KREIS_NAH = 4;
/** Ist die Hand so nah und ein Loch auch, ist es der beste Fluchtweg. */
const HAND_NAH = 8, LOCH_NAH = 5;

/** Schwimmt in der Wanne. Den Strudel im Klo, der aussieht wie Schwimmen, treibt niemand an. */
const badet = (f: { zustand: string; gang: number | null } | undefined): boolean => f?.zustand === 'schwimmt' && f.gang === null;

/** Bei jeder neuen Sicht: seit wann etwas gilt und wie oft es schon war. */
export function merke(vorher: Seit | null, sicht: Sicht): Seit {
  const { zeit, ich, alien } = sicht, alt = vorher && zeit >= vorher.zuletzt ? vorher : null;
  const aliens = aliensIn(sicht), stufe = pflichtFuer(sicht)?.stufe ?? null, { phase } = sicht.uhr, f = ich.mensch === null ? undefined : sicht.menschen.find((m) => m.id === ich.mensch), liegt = f?.zustand === 'geworfen', rappelt = liegt && Boolean(ich.figur?.aufrappeln), klettert = f?.zustand === 'klettert' && f.gang === null, imKasten = f !== undefined && nochImKarton(f);
  const fund = alt && ich.rolle === 'mensch' ? fundAus(alt, sicht) : null, zugemacht = alt && sicht.durchgaenge.find((d) => d.zustand === 'verriegelt' && alt.bekannt.ausgaenge[d.nr] === 'offen'), neu = ich.rolle === 'alien' ? sicht.waffen.find((w) => !alt?.waffen.includes(w.art)) : undefined;
  const { horcht } = alien, liefSchon = alt !== null && alt.horchtVon !== null && alt.horchtBis === null;
  return {
    stufe, stufeSeit: alt?.stufe === stufe ? alt.stufeSeit : zeit,
    phase, phaseSeit: alt?.phase === phase ? alt.phaseSeit : zeit,
    schluesselSeit: alt?.schluesselSeit ?? (alleSchluessel(sicht.schluessel) ? zeit : null),
    panneSeit: alt?.panneSeit ?? (alien.pannen.length ? zeit : null),
    reparaturen: (alt?.reparaturen ?? 0) + (stufe !== null && (alt?.stufe ?? null) === null ? 1 : 0),
    wuerfe: (alt?.wuerfe ?? 0) + (liegt && !alt?.liegt ? 1 : 0),
    liegt,
    geschleudert: (alt?.geschleudert ?? 0) + (rappelt && !alt?.rappelt ? 1 : 0),
    rappelt,
    kartonSeit: imKasten ? alt?.kartonSeit ?? zeit : null,
    kartons: (alt?.kartons ?? 0) + (imKasten && (alt?.kartonSeit ?? null) === null ? 1 : 0),
    rausSeit: f && !imKasten && (alt?.kartonSeit ?? null) !== null ? zeit : alt?.rausSeit ?? null,
    kreisSeit: alt?.kreisSeit ?? ((f ? !imKasten && aliens.some((a) => a.greift && weit(f, a.hand) < KREIS_NAH) : ich.rolle === 'alien' && alien.geste === 'fehlgriff') ? zeit : null),
    lochSeit: alt?.lochSeit ?? (f && !imKasten && (alt?.untenSeit ?? null) === null && !untenDrin(f.y) && aliens.some((a) => a.pflicht === null && weit(f, a.hand) < HAND_NAH) && LOECHER.some((l) => weit(f, l) < LOCH_NAH) ? zeit : null),
    untenSeit: alt?.untenSeit ?? (f && untenDrin(f.y) && !imRohr(f.y) && !imStadt(f.y) ? zeit : null),
    stadt: stadtseit(alt?.stadt ?? null, sicht),
    becken: beckenseit(alt?.becken ?? null, sicht),
    handNassSeit: alt?.handNassSeit ?? (ich.rolle === 'alien' && handImWasser(sicht) ? zeit : null),
    rohrSeit: alt?.rohrSeit ?? (f && imRohr(f.y) ? zeit : null),
    gartenSeit: f && f.gang === null && !untenDrin(f.y) && !drinnen(f) ? alt?.gartenSeit ?? zeit : null,
    klettertSeit: klettert ? alt?.klettertSeit ?? zeit : null,
    kletterungen: (alt?.kletterungen ?? 0) + (klettert && (alt?.klettertSeit ?? null) === null ? 1 : 0),
    schwimmtSeit: badet(f) ? alt?.schwimmtSeit ?? zeit : null,
    baeder: (alt?.baeder ?? 0) + (badet(f) && (alt?.schwimmtSeit ?? null) === null ? 1 : 0),
    federtSeit: f?.blatt ? alt?.federtSeit ?? zeit : null,
    federungen: (alt?.federungen ?? 0) + (f?.blatt && (alt?.federtSeit ?? null) === null ? 1 : 0),
    netzSeit: f?.netz ? alt?.netzSeit ?? zeit : null,
    netze: (alt?.netze ?? 0) + (f?.netz && (alt?.netzSeit ?? null) === null ? 1 : 0),
    faustPause: alien.eigen?.schlagPause ? Math.max(alt?.faustPause ?? 0, alien.eigen.schlagPause) : 0,
    horchPause: alien.eigen?.horchPause ? Math.max(alt?.horchPause ?? 0, alien.eigen.horchPause) : 0,
    horchtVon: horcht?.seit ?? alt?.horchtVon ?? null,
    horchtBis: horcht ? null : liefSchon ? zeit : alt?.horchtBis ?? null,
    bekannt: { ausgaenge: sicht.durchgaenge.map((d) => d.zustand), drin: sicht.durchgaenge.map((d) => d.drin), werkzeuge: Object.fromEntries(sicht.werkzeuge.map((w) => [w.art, w.da])) },
    fund: fund ?? alt?.fund ?? null,
    kaefigSeit: alt?.kaefigSeit ?? (ich.rolle === 'mensch' && sicht.durchgaenge[FLIEGERWEG.nr]?.zustand === 'verriegelt' ? zeit : null),
    vernagelt: (alt?.vernagelt ?? 0) + (fund?.art === 'vernagelt' ? 1 : 0),
    wiederZu: zugemacht ? { nr: zugemacht.nr, um: zeit } : alt?.wiederZu ?? null,
    machtZuSeit: aliens.some(({ pflicht: p }) => p && p.stufe !== 'kommt' && istWaffenspiel(p.spiel)) ? alt?.machtZuSeit ?? zeit : null,
    // Solange es fort ist, sieht es keine; danach sind es trotzdem dieselben.
    waffen: alien.pflicht && alt ? alt.waffen : sicht.waffen.map((w) => w.art),
    neueWaffe: neu ? { art: neu.art, um: zeit } : alt?.neueWaffe ?? null,
    streichSeit: alt?.streichSeit ?? (f && !imKasten && streicheAus(sicht).some((s) => s.bereit && s.nr !== DOMINO) ? zeit : null),
    flitzerSeit: alt?.flitzerSeit ?? (f?.zustand === 'faehrt' ? zeit : null),
    rittSeit: alt?.rittSeit ?? (f?.ritt ? zeit : null),
    losSeit: sicht.nurKreatur ? alt?.losSeit ?? zeit : null,
    zuschautSeit: ich.mensch !== null && !f ? alt?.zuschautSeit ?? zeit : null,
    zuletzt: zeit,
  };
}

/** So lange stehen die kurzen Hinweise (Sekunden). */
export const KURZ = { zuschauen: 9, karton: 5, insLoch: 3, kreis: 4, istWeg: 2.5, endspurt: 4, ziel: 6, panne: 4, wahl: 6, suchen: 5, gehoert: 2.5, unten: 5, garten: 4, laut: 2.5, fund: 4, streich: 6, flitzer: 4, ritt: 5, koeder: 4, verlaengerung: 6, waffe: 5, machtZu: 3.5, los: 5 } as const;
/** Hebt oder pustet die Hand so nah etwas weg, ist es das eigene Versteck. */
const MEIN_VERSTECK = 2.4;
/** So viele Sekunden im Schuhkarton, dann steht da, dass es auch eine Leiter gibt. */
export const LEITERSATZ = [2 * KURZ.karton, 5 * KURZ.karton] as const;
/** Danach weiß man es. */
const ERKLAERT = 2;
/** Ab so vielen Metern vor etwas, das oben steht, steht da, dass man klettern kann. */
const DAVOR = 9;

const ruhig = (text: string, n?: number): Hinweis => (n === undefined ? { text, ton: 'ruhig' } : { text, ton: 'ruhig', n });
const frisch = (zeit: number, seit: number | null, dauer: number): boolean => seit !== null && zeit - seit < dauer;

/** Was gerade gefunden wurde. Vor Brettern zu stehen, erklärt sich nach zwei Malen selbst. */
function fundsatz({ werkzeuge }: Sicht, { fund, vernagelt }: Seit): Hinweis | null {
  if (!fund) return null;
  const { art, werkzeug } = fund, farbe = fund.farbe ?? undefined;
  if (art === 'geholt') return { text: 'geholt', ton: 'wichtig', werkzeug, farbe };
  if (art === 'angesetzt') return { text: 'angesetzt', ton: 'wichtig', werkzeug, farbe };
  if (art === 'moeglich') return werkzeuge.some((w) => w.art === werkzeug && w.da) ? { text: 'gefundenBereit', ton: 'wichtig', farbe } : { text: 'gefunden', ton: 'wichtig', werkzeug, farbe };
  if (art === 'liegt') return { text: 'liegt', ton: 'ruhig', werkzeug, farbe };
  return vernagelt <= ERKLAERT ? ruhig('vernagelt') : null;
}
/** Gibt es etwas, wohin man gerade gehen kann: einen Ausgang, an dem nichts fehlt, ein Werkzeug, das daliegt, oder einen Weg, den noch keiner kennt? */
const wohin = ({ durchgaenge, werkzeuge }: Sicht): boolean =>
  werkzeuge.some((w) => !w.da) || durchgaenge.some((d) => (d.zustand === 'unbekannt' && d.nr !== FLIEGERWEG.nr) || (werkzeugFuer(d.nr) !== null && (d.zustand === 'offen' || (d.zustand === 'verriegelt' && istVersorgt(d, werkzeuge)))));
/** Alle Schlüssel sind beisammen. Was fehlt noch: gar nichts, ein Werkzeug oder überhaupt ein Ausgang? */
function schluesselsatz({ durchgaenge, werkzeuge }: Sicht): string {
  const moeglich = durchgaenge.filter((d) => werkzeugFuer(d.nr) !== null && (d.zustand === 'offen' || d.zustand === 'verriegelt'));
  return moeglich.some((d) => d.zustand === 'offen' || istVersorgt(d, werkzeuge)) ? 'alleSchluessel' : moeglich.length ? 'alleOhneWerkzeug' : 'alleOhneAusgang';
}

/**
 * Im Schuhkarton: am Anfang, dass man einfach durchs Loch läuft. Nach einem Fang erst, was der Weg hinaus ist, beim ersten Mal danach, wie man hinaufkommt. Wohin, zeigt das Zeichen. Wer dann immer noch
 * darin sitzt, kommt mit dem Springen nicht zurecht: Der erfährt von der Leiter, und nach einer Weile noch einmal.
 */
function kartonsatz({ zeit, durchgaenge }: Sicht, ich: MenschSicht, tat: Tat, { kartonSeit, kartons }: Seit): Hinweis | null {
  if (startlochOffen(durchgaenge)) return ich.gang === null && !hatKnopf(tat.art) && frisch(zeit, kartonSeit, 2 * KURZ.karton) ? { text: 'karton.startloch', ton: 'gross' } : null;
  const offen = kartonweg(durchgaenge);
  if (!offen || hatKnopf(tat.art) || tat.art === 'unterwegs') return null;
  // Oben angekommen oder vor der Leiter: Einen Knopf sucht man dort vergeblich.
  const vor = vorDurchgang(ich)?.nr;
  if (vor === offen.nr || vor === LEITER.nr) return kartons <= ERKLAERT ? ruhig('hinein') : null;
  if (frisch(zeit, kartonSeit, KURZ.karton)) return { text: `karton.${DURCHGAENGE[offen.nr]!.art}`, ton: 'gross' };
  if (kartons <= ERKLAERT && frisch(zeit, kartonSeit, 2 * KURZ.karton)) return ruhig('huepfen');
  return kartonSeit !== null && LEITERSATZ.some((ab) => zeit >= kartonSeit + ab && zeit < kartonSeit + ab + KURZ.karton) ? ruhig('leiter') : null;
}
/** Hat er eben selbst die Dominosteine angestoßen? Erst soll er weg, und wenn es kracht, erfährt er, wozu das gut war. Ist niemand da, der es hört, sagt es auch keiner. */
function koedersatz({ zeit, streiche, alien }: Sicht, ich: MenschSicht, stufe: PflichtStufe | null): Hinweis | null {
  const s = streiche.find((e) => e.nr === DOMINO && e.mensch === ich.id && e.stufe !== 'setztAn');
  if (!s) return null;
  const { los, trifft } = STREICH.ablauf[s.nr]!;
  if (zeit - s.seit < los + KURZ.koeder) return { text: 'koeder', ton: 'gross' };
  return s.stufe === 'vorbei' && zeit - s.seit < trifft + KURZ.laut && stufe === null && !alien.pannen.some((p) => DROEHNT.has(p.spiel)) ? { text: 'koederKracht', ton: 'wichtig' } : null;
}
/**
 * Neben dem Schuhkarton liegt an jeder Seite ein Loch. Wer eben wieder heraus ist, soll dorthin, bevor das Alien ihn gleich noch einmal holt; und
 * wer noch nie unten war, erfährt davon, wenn die Hand kommt.
 */
const fluchtInsLoch = ({ zeit }: Sicht, ich: MenschSicht, { stufe, kartons, rausSeit, lochSeit }: Seit): boolean =>
  !untenDrin(ich.y) && !ich.geheim?.verdeckt && stufe === null && ((kartons > 1 && frisch(zeit, rausSeit, KURZ.insLoch)) || frisch(zeit, lochSeit, KURZ.insLoch));

/** Der Ausgang hoch oben im Aquarium. */
const FILTER = DURCHGAENGE.find((d) => d.art === 'filter')?.nr;
/** So nah (m) am offenen Wurmloch erfährt, wer auf Momo sitzt, dass sie nicht mitkann. */
const KAPSELNAH = 2;
/** So nah (m) an der offenen Katzenklappe erfährt, wer im Flitzer sitzt, dass er hindurchpasst. */
const KLAPPENNAH = 7;

/** So viele Sekunden vor der Verlängerung heißt es für alle im Schuhkarton noch einmal: raus da. */
const RAUSDA = 15;

export function hinweisMensch(sicht: Sicht, ich: MenschSicht | null, tat: Tat | null, seit: Seit, { echos, krach }: Gehoert = STILLE, ziel: { hinauf: boolean; weit: number; schwimmt?: boolean } | null = null): Hinweis | null {
  if (sicht.ergebnis || sicht.uhr.phase === 'ende') return null;
  const { zeit, alien: { pannen } } = sicht, { stufe } = seit;
  // Wer raus ist, sieht erst den Film dazu (lage.ts lässt den Satz so lange weg).
  const raus = sicht.stand.some((s) => s.id === sicht.ich.mensch && s.lage === 'raus');
  // Dreimal gefangen hat sie ihn nicht: Er muss erfahren, warum es trotzdem vorbei ist.
  if (!ich && raus && seit.phase === 'verlaengerung' && seit.zuschautSeit !== null && seit.zuschautSeit - seit.phaseSeit < 1 && frisch(zeit, seit.phaseSeit, KURZ.zuschauen + GLASENDE)) return { text: 'nichtFrei', ton: 'wichtig' };
  if (!ich || !tat) return !frisch(zeit, seit.zuschautSeit, KURZ.zuschauen + (raus ? GLASENDE : 0)) ? null : ruhig(raus ? 'haustier' : sicht.stand.some((s) => s.lage === 'haus' || s.lage === 'karton') ? 'freiWarten' : 'frei');
  if (inDerHand(sicht, ich.id)) return { text: 'inHand', ton: 'warnung' };
  // Das ist selten und erklärt sich nicht von selbst: Der Satz kommt jedes Mal.
  if (tat.art === 'klebt') return { text: 'klebt', ton: 'gross' };
  if (tat.art === 'aufstehen') return seit.geschleudert === 1 ? { text: 'aufstehen', ton: 'gross' } : null;
  // Beim zweiten Mal weiß man es, und die Zeit im Liegen reicht kaum zum Lesen.
  if (ich.zustand === 'geworfen' && seit.wuerfe === 1) return { text: 'geworfen', ton: 'warnung' };

  // Gleich ist es zu spät: einmal, wenn der Endspurt beginnt, und in den letzten Sekunden noch einmal.
  if (nochImKarton(ich) && seit.phase === 'endspurt' && sicht.uhr.verlaengerung > 0 && (frisch(zeit, seit.phaseSeit, KURZ.karton) || sicht.uhr.rest <= RAUSDA)) return { text: 'rausDa', ton: 'gross' };
  // Dort holt einen niemand; was das Alien gerade tut, zählt erst draußen wieder.
  if (nochImKarton(ich)) return tat.art === 'ziehen' ? (seit.kartons <= ERKLAERT ? ruhig('sprossen') : null) : kartonsatz(sicht, ich, tat, seit);

  if (!imStadt(ich.y) && aliensIn(sicht).some(({ geste, hand, flitzer }) => ((geste === 'heben' && !flitzer) || geste === 'wehen') && weit(ich, hand) < MEIN_VERSTECK)) return { text: 'aufgedeckt', ton: 'warnung' };
  if (handDroht(sicht, ich)) return { text: 'loslassen', ton: 'gross' };
  const luft = fliegersatz(sicht, ich, seit.kaefigSeit);
  if (luft && luft.ton !== 'ruhig') return luft;
  if (seit.phase === 'verlaengerung' && frisch(zeit, seit.phaseSeit, KURZ.verlaengerung)) return { text: 'verlaengerung', ton: 'gross' };
  // Solange es daran arbeitet, ist der Ausgang noch offen: Wer nah ist, kann es schaffen. Danach fehlt nichts, was man schon hatte.
  if (frisch(zeit, seit.machtZuSeit, KURZ.machtZu)) return { text: 'machtZu', ton: 'gross' };
  if (seit.wiederZu && frisch(zeit, seit.wiederZu.um, KURZ.waffe)) return { text: 'wiederZu', ton: 'warnung', werkzeug: werkzeugFuer(seit.wiederZu.nr) ?? undefined, farbe: sicht.durchgaenge[seit.wiederZu.nr]!.farbe ?? undefined };
  if (stufe === 'kommt') return { text: 'kommt', ton: 'gross' };
  if (stufe === 'geht' || (stufe === 'weg' && frisch(zeit, seit.stufeSeit, KURZ.istWeg))) return { text: 'istWeg', ton: 'gross' };
  if (echos.some((e) => e.mensch === ich.id && frisch(zeit, e.um, KURZ.gehoert) && zeit >= e.um)) return { text: 'gehoert', ton: 'warnung' };
  const stadt = stadtsatz(sicht, ich, seit.stadt);
  if (stadt) return stadt;
  const filter = FILTER === undefined ? undefined : sicht.durchgaenge[FILTER], becken = beckensatz(sicht, ich, seit.becken, filter?.zustand === 'offen');
  if (becken && becken.ton !== 'ruhig') return becken;
  const eimer = eimersatz(sicht, ich, (nah, ort) => aliensIn(sicht).some((a) => a.pflicht === null && weit(ort, a.hand) < nah));
  if (eimer) return eimer;
  const koeder = koedersatz(sicht, ich, stufe);
  if (koeder) return koeder;
  if (frisch(zeit, seit.losSeit, KURZ.los)) return { text: 'befreit', ton: 'gross' };
  if (stufe === null && !sicht.nurKreatur && krach.length <= ERKLAERT && frisch(zeit, krach.at(-1) ?? null, KURZ.laut)) return { text: 'laut', ton: 'warnung' };
  if (frisch(zeit, seit.kreisSeit, KURZ.kreis)) return { text: 'kreis', ton: 'warnung' };
  // Mit dem Flitzer passt niemand hinein.
  if (ich.zustand !== 'klettert' && ich.zustand !== 'faehrt' && fluchtInsLoch(sicht, ich, seit)) return { text: 'insLoch', ton: 'gross' };
  // Was beim Horchen zu tun ist, sagt die Horchwarnung (horchwarnung.ts), viel größer als jede Zeile hier.
  if (ich.zustand === 'klettert') return seit.kletterungen <= ERKLAERT ? ruhig('klettern') : null;
  if (ich.blatt) return seit.federungen <= ERKLAERT ? ruhig('federn') : null;
  if (ich.netz) return seit.netze <= ERKLAERT ? ruhig('winden') : null;
  if (badet(ich)) return seit.baeder <= ERKLAERT ? ruhig('schwimmen') : null;
  const faehrt = ich.zustand === 'faehrt';
  // Erst hier merkt man, dass die Schranke wartet, bis jemand davorsteht: Der Satz kommt jedes Mal.
  if (faehrt && vorSchranke(ich)) return { text: 'schranke', ton: 'gross' };
  if (frisch(zeit, seit.gartenSeit, KURZ.garten)) return { text: faehrt ? 'autostrecke' : 'garten', ton: 'gross' };

  if (faehrt && frisch(zeit, seit.flitzerSeit, KURZ.flitzer)) return { text: 'flitzer', ton: 'gross' };
  // Der Knopf zeigt das Aussteigen. Dass man hier sitzen bleiben kann, sagt sonst nichts.
  if (faehrt && drinnen(ich) && sicht.durchgaenge[HAUSTUERKLAPPE]?.zustand === 'offen' && weit(ich, DURCHGAENGE[HAUSTUERKLAPPE]!.a) < KLAPPENNAH) return { text: 'durchfahren', ton: 'wichtig' };

  // Auf ihr geht es durch andere Öffnungen hinaus, und hier rührt sich sonst einfach nichts. Der Knopf daneben heißt schon „Absitzen“.
  if (ich.ritt && sicht.durchgaenge[WURMLOCH.nr]?.zustand === 'offen' && Math.abs(ich.y - WURMLOCH.a.y) < 1 && weit(ich, WURMLOCH.a) < KAPSELNAH) return { text: 'wurmloch.ritt', ton: 'wichtig' };
  // Dass es auch die Wände hinaufgeht, errät niemand. Hängt er schon an einer, weiß er es.
  if (ich.ritt) return ich.ritt.lage === 'boden' && tat.art === 'absitzen' && frisch(zeit, seit.rittSeit, KURZ.ritt) ? { text: 'ritt', ton: 'gross' } : null;

  if (luft) return luft;
  if (becken) return becken;

  // Über das Knacken selbst sagt die Karte alles.
  if (!tat.laeuft && seit.phase === 'endspurt' && frisch(zeit, seit.phaseSeit, KURZ.endspurt)) return { text: 'endspurt', ton: 'wichtig' };
  const fund = !tat.laeuft && frisch(zeit, seit.fund?.um ?? null, KURZ.fund) ? fundsatz(sicht, seit) : null;
  if (fund) return fund;
  if (!tat.laeuft && frisch(zeit, seit.schluesselSeit, KURZ.ziel)) return { text: schluesselsatz(sicht), ton: 'wichtig' };
  if (imRohr(ich.y)) return frisch(zeit, seit.rohrSeit, KURZ.unten) ? ruhig('rohr') : null;
  if (tat.art === 'stemmen') return tat.laeuft ? null : { text: 'stemmen', ton: 'wichtig' };
  if (untenDrin(ich.y)) return frisch(zeit, seit.untenSeit, KURZ.unten) ? ruhig('unten') : null;
  const panne = pannen.find((p) => frisch(zeit, p.seit, KURZ.panne));
  if (panne && stufe === null) return { text: `panne.${panne.spiel}`, ton: 'ruhig', spiel: panne.spiel };
  if (tat.laeuft) return null;
  const vor = ich.zustand === 'steht' ? vorDurchgang(ich) : null;
  // Der Ring ist da, und trotzdem rührt sich nichts: Das muss einem jemand sagen.
  if (vor?.nr === WURMLOCH.nr && sicht.durchgaenge[vor.nr]?.gesperrt && freigeschaltet(sicht.durchgaenge[vor.nr], sicht.werkzeuge)) return { text: 'wurmloch.zu', ton: 'wichtig' };
  const { da, noetig } = sicht.schluessel, fehlen = Math.max(0, noetig - da);
  const fehlt = wasFehlt(sicht, ich);
  if (fehlt === 'schluessel') return ruhig(fehlen === 1 ? 'fehltEiner' : 'fehlen', fehlen);
  if (fehlt) return { text: 'fehltWerkzeug', ton: 'ruhig', werkzeug: fehlt };
  // Als einzige Sabotage macht sie nichts kaputt. Wozu sie dann gut ist, sieht man ihr nicht an.
  if (tat.art === 'domino') return ruhig(tat.art);
  // Das Dach ist nur schön. Ob man dafür etwas riskiert, will man vorher wissen.
  if (tat.art === 'dach') return ruhig('dach');
  // Wozu eine welke Pflanze gut sein soll, sieht man ihr nicht an.
  if (tat.art === 'giessen') return ruhig('giessen');
  // Dass es hier auf Stille ankommt und wozu das gut ist, sieht man dem Glas auch nicht an.
  if (tat.art === 'terrarium') return ruhig('terrarium');
  // Nur ein paar Sekunden lang, und dass man auf ihr reiten kann, sieht man ihr nicht an.
  if (sicht.kreatur?.lage === 'wartet' && weit(ich, sicht.kreatur) < WARTET_NAH) return { text: 'kreaturSteigAuf', ton: 'wichtig' };
  // Zählt der Knopf herunter, sagt er alles selbst. Sonst fragt man sich, warum hier nichts geht.
  if (tat.pause?.art === 'terrarium' && tat.pause.lage === 'spaeter') return ruhig('terrariumLeer');
  const glashaus = sicht.terrarium.bereit && !sicht.terrarium.vorbei ? glashausHinweis(ich) : null;
  if (glashaus) return ruhig(glashaus);
  // Wer davor stehen bleibt, sucht einen Knopf.
  if (vor?.nr === WURMLOCH.nr && sicht.durchgaenge[vor.nr]?.zustand === 'offen') return { text: 'wurmloch.hinein', ton: 'gross' };
  if (vor && DURCHGAENGE[vor.nr]!.art !== 'brett' && sicht.durchgaenge[vor.nr]?.zustand === 'offen' && vor.nr !== FLIEGERWEG.nr) return ruhig('hinein');
  if (tat.pause && tat.pause.lage !== 'zaehlt') return ruhig(tat.pause.lage === 'vorbei' ? 'pauseVorbei' : 'pauseSpaeter');
  // Im Wasser klettert niemand: Da hält man den Knopf.
  if (ich.taucht) return ziel?.hinauf && ziel.schwimmt && ziel.weit <= DAVOR && seit.becken.tauchgaenge <= ERKLAERT ? ruhig('becken.oben') : null;
  if (ziel?.hinauf && !ziel.schwimmt && ziel.weit <= DAVOR && seit.kletterungen < ERKLAERT && ich.zustand !== 'faehrt') return ruhig('hinauf');
  // Zum ersten Mal draußen: erst, was zu suchen ist, dann, was noch.
  if (seit.kartons === 1 && da === 0 && frisch(zeit, seit.rausSeit, KURZ.ziel)) return ruhig('sucht', noetig);
  if (seit.kartons === 1 && !frisch(zeit, seit.rausSeit, KURZ.ziel) && frisch(zeit, seit.rausSeit, 2 * KURZ.ziel)) return ruhig('erkunden');
  // Einmal je Runde, was der Blitz auf der Karte heißt.
  if (frisch(zeit, seit.streichSeit, KURZ.streich)) return ruhig('sabotage');
  // Jetzt führt kein Zeichen mehr irgendwohin: Wo ein Werkzeug liegt, das noch niemand gesehen hat, sagt einem keiner.
  return alleSchluessel(sicht.schluessel) && !wohin(sicht) ? ruhig('suchtWerkzeug') : null;
}

const farbeVon = ({ waffen, durchgaenge }: Sicht, art: WaffenArt): Ausgangfarbe | undefined => durchgaenge[waffen.find((w) => w.art === art)?.durchgang ?? -1]?.farbe ?? undefined;
export function hinweisAlien(sicht: Sicht, seit: Seit, { echos, gescheppert, abflug, laerm }: Gehoert = STILLE): Hinweis | null {
  if (sicht.ergebnis || sicht.uhr.phase === 'ende') return null;
  const { zeit, alien } = sicht;
  // Solange es repariert, gehört der Schirm dem Minispiel.
  if (alien.pflicht) return null;
  if (alien.kreatur) return ruhig('kreaturHand');
  // Der andere ist gleich weg, und die Hand ist voll.
  if (alien.traegt && sicht.menschen.some((m) => m.id !== alien.traegt!.id && m.zustand !== 'geworfen' && !m.blinkt && !drinnen(m) && weit(m, alien.hand) < WURF.weite)) return { text: 'wirf', ton: 'gross' };
  const farbe = eimersatzAlien(sicht) ?? beckensatzAlien(sicht, seit.handNassSeit);
  if (farbe) return farbe;
  const luft = alien.traegt ? null : fliegersatzAlien(sicht, abflug);
  if (luft?.ton === 'warnung') return luft;
  // Genau so lange, wie der Server auch den Ort dazu schickt.
  if (sicht.ausbrecher.length) return { text: 'ausbruch', ton: 'warnung' };
  if (luft) return luft;
  // Es sieht sie auf dem Tisch sitzen, und jeder Griff geht an der Hülle vorbei: Ohne den Satz hält es das für einen Fehler.
  if (sicht.kreatur?.lage === 'wartet') return { text: 'kreaturHuelle', ton: 'wichtig' };
  // Ab jetzt hört es nichts anderes mehr: Ohne den Satz sucht es den Fehler bei sich.
  if (frisch(zeit, seit.losSeit, KURZ.los)) return { text: 'kreaturLos', ton: 'warnung' };
  // Ab der Hälfte eilt es.
  if (alien.traegt) return (sicht.menschen.find((m) => m.id === alien.traegt!.id)?.zappeln ?? 0) >= 0.5 ? { text: 'reisstSichLos', ton: 'warnung' } : ruhig('inKarton');
  if (alien.haelt) return lochDarunter(alien.haelt.nr, alien.hand, sicht.dinge) ? { text: 'zudecken', ton: 'wichtig' } : ruhig('abstellen');
  if (alien.waffe) {
    const { art } = alien.waffe, vor = vorOffenem({ hand: alien.hand, durchgaenge: sicht.durchgaenge, flieger: sicht.flieger }), farbe = farbeVon(sicht, art);
    return vor === null ? { text: 'waffeHin', ton: 'ruhig', waffe: art, farbe } : waffePasst(art, vor) ? null : { text: 'waffeFalsch', ton: 'warnung', waffe: art, farbe };
  }
  if (alien.flitzer) return ruhig('flitzerHand');
  const { neueWaffe } = seit;
  if (neueWaffe && frisch(zeit, neueWaffe.um, KURZ.waffe) && sicht.waffen.some((w) => w.art === neueWaffe.art && w.lage === 'liegt')) return { text: 'waffeDa', ton: 'wichtig', waffe: neueWaffe.art, farbe: farbeVon(sicht, neueWaffe.art) };
  if (seit.phase === 'verlaengerung' && frisch(zeit, seit.phaseSeit, KURZ.verlaengerung)) return { text: 'verlaengerungAlien', ton: 'gross' };
  if (seit.phase === 'endspurt' && frisch(zeit, seit.phaseSeit, KURZ.endspurt)) return { text: 'endspurtAlien', ton: 'wichtig' };
  if (sicht.nurKreatur) return ruhig('kreaturFang');
  if (seit.reparaturen === 1 && frisch(zeit, seit.stufeSeit, KURZ.suchen)) return { text: 'suchen', ton: 'wichtig' };
  if (seit.reparaturen === 1 && frisch(zeit, seit.stufeSeit, 2 * KURZ.suchen)) return ruhig('waende');
  // Wer danebengreift, lernt daran, was der Kreis bedeutet.
  if (frisch(zeit, seit.kreisSeit, KURZ.kreis)) return ruhig('kreisAlien');
  // Steht die Hand schon davor, sagt der große Knopf, was zu tun ist.
  const davor = vorPanne(alien) !== null;
  if (!davor && alien.pannen.length && frisch(zeit, seit.panneSeit, KURZ.wahl)) return ruhig('wahl');
  // Danach reicht, was es ist und was es kostet. Wo es ist, zeigt das Zeichen.
  const neu = alien.pannen.filter((p) => frisch(zeit, p.seit, KURZ.panne)).at(-1);
  if (neu && !davor) return { text: 'kaputt', ton: 'ruhig', spiel: neu.spiel };
  if (laerm.length <= ERKLAERT && frisch(zeit, laerm.at(-1)?.um ?? null, KURZ.laut)) return ruhig('laerm');
  const { horchtVon, horchtBis } = seit;
  if (horchtVon !== null && frisch(zeit, horchtBis, KURZ.gehoert) && !echos.some((e) => e.um >= horchtVon && e.um <= zeit)) return ruhig('nichtsGehoert');
  const kannHorchen = !alien.horcht && !alien.eigen?.horchPause && !alien.pannen.some((p) => STOERT[p.spiel] === 'taub');
  if (kannHorchen && frisch(zeit, gescheppert, KURZ.gehoert)) return ruhig('gescheppert');
  return null;
}
