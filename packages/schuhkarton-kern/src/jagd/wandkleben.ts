/**
 * An der Wand kleben: Wen das Alien aus der Hand gegen eine Wand schleudert, der schlägt eine Delle hinein, hängt darin fest und kippt dann langsam nach vorn herunter.
 *
 * Es steckt in der Bewegung (bewegung.ts), damit das Gerät des Geworfenen dasselbe voraussagt wie der Server. Drei Abschnitte, abzulesen allein an `liegt`:
 *   hängt (`WURF.klebt`) · kippt (`WURF.loest`) · liegt auf dem Bauch (`WURF.danach`, durch Drücken kürzer).
 * Der Zustand heißt die ganze Zeit `geworfen`: Greifen, Bots und Hinweise behandeln ihn also wie jeden anderen Liegenden.
 *
 * Eine Wand ist nur, was vom Boden an glatt und geschlossen ist: Zimmerwände, die der Garage und des Bads und die Pappwände des Schuhkartons von außen.
 * Wo daneben eine Tür, ein Loch oder ein Ausgang sitzt oder wo er davor nicht frei herunterfallen könnte, prallt er ab wie bisher (`haltBei` = null).
 */
import { DURCHGAENGE, KARTONWAENDE, MAUERN, MAUSELOECHER, MAUER, TUEREN, dingFlaeche, imKarton, istFrei, klemme, unterkante } from './arena.js';
import { BADTUER, HEIZRAUM, HEIZTUER } from './badezimmer.js';
import { ROLLTOR } from './fliegerplatz.js';
import { AUSSENWAENDE, GARAGENTOR, GARTENTUEREN, TUNNELLUKE, VERBINDUNG, bereichBei } from './grund.js';
import { imStadt } from './stadt.js';
import { TERRARIENTUER } from './terrarienraum.js';
import { LOECHER, untenDrin } from './tunnel.js';
import type { DingStand, Flaeche, Lauffigur, Punkt, Punkt3, Wandhalt, Welt } from './typen.js';
import { MENSCH, WURF } from './werte.js';

const EPS = 1e-6;
/** So viel Wand (m) braucht er zu jeder Seite, für die Arme und für die Risse. */
const BREIT = 0.8;
/** Und so viel Platz davor: so breit zu jeder Seite, so weit in den Raum, so weit über dem Kopf. Dorthin fällt er, und von dort sieht man ihn. */
const DAVOR = { seite: 0.5, weit: 1.7, ueber: 0.2 } as const;
/** Um eine Öffnung herum sitzt noch ihr Rahmen, der einer Tür ist breiter. */
const RAHMEN = 0.45, TUERRAHMEN = 0.9;
/** Ist es genau dort zu eng, rutscht er beim Einschlag höchstens so weit zur Seite. Im Bild geht das im Aufprall unter. */
const SCHUEBE = [0, 0.2, -0.2, 0.4, -0.4, 0.6, -0.6, 0.8, -0.8] as const;
/** So nah an der Wand muss er sein. Ein schneller Flug endet ein kleines Stück davor. */
const NAH = 0.2;

const WAENDE: readonly Flaeche[] = [...MAUERN, ...AUSSENWAENDE, ...KARTONWAENDE], PAPPIG: ReadonlySet<Flaeche> = new Set(KARTONWAENDE);

interface Luecke { achse: 'x' | 'z'; bei: number; von: number; bis: number; rahmen?: number }
/** Wo etwas durch die Wand führt. Viele davon sind für den Körper im Kern geschlossen (die Glastüren, die Klappen), an ihnen hängt trotzdem niemand. */
const LUECKEN: readonly Luecke[] = [
  ...TUEREN.map((t) => ({ ...t, bei: MAUER[t.achse], rahmen: TUERRAHMEN })), ...MAUSELOECHER.map((t) => ({ ...t, bei: MAUER[t.achse] })), ...GARTENTUEREN, GARAGENTOR, BADTUER, HEIZTUER, TERRARIENTUER, { achse: 'z', bei: ROLLTOR.z, von: ROLLTOR.x0, bis: ROLLTOR.x1 },
  ...[VERBINDUNG.x0, VERBINDUNG.x1].map((bei): Luecke => ({ achse: 'x', bei, von: VERBINDUNG.z0, bis: VERBINDUNG.z1 })), { achse: 'z', bei: HEIZRAUM.z1, ...TUNNELLUKE },
];
/** Was höher sitzt, etwa das Fenster über der Küchenzeile, stört hier unten nicht. */
const DURCHLAESSE: readonly Punkt3[] = DURCHGAENGE.filter((d) => !d.unten || d.art === 'rohrloch').flatMap((d) => [d.a, d.b]).filter((p) => p.y > -0.5 && p.y < 3);
/** So breit ist höchstens, was an so einer Stelle in der Wand sitzt, von der Mitte aus. */
const DURCHLASS = 0.9;

/** Hängt oder kippt er noch? Danach liegt er am Boden wie jeder andere. */
export const haengtAnWand = (f: Pick<Lauffigur, 'klebt' | 'liegt'>): boolean => f.klebt !== null && f.liegt > WURF.danach + EPS;

/** Wo er in den drei Abschnitten gerade ist, aus der Zeit, die er noch liegt. `haengt` und `kippt` laufen von 0 bis 1. */
export function klebelage(liegt: number): { haengt: number; kippt: number; seit: number } {
  const { klebt, loest, danach } = WURF, seit = klebt + loest + danach - liegt;
  return { seit: Math.max(0, seit), haengt: klemme(seit / klebt, 0, 1), kippt: seit - klebt < EPS ? 0 : klemme((seit - klebt) / loest + EPS, 0, 1) };
}

/** Wo seine Füße dabei sind. Erst hängen sie noch in der Delle, dann kippt er im Bogen nach vorn hinunter. */
export function kippOrt(k: Wandhalt, kippt: number): Punkt3 {
  // Bis hierher löst sich nur der Oberkörper, das ist allein im Bild zu sehen.
  const weg = klemme((kippt - 0.35) / 0.65, 0, 1), aus = MENSCH.radius + (WURF.faellt - MENSCH.radius) * Math.sin((weg * Math.PI) / 2);
  return { x: k.x + k.nx * aus, y: k.y * (1 - weg ** 2.2), z: k.z + k.nz * aus };
}

/** Steht an dieser Stelle der Wandlinie eine geschlossene Wand, bis zu beiden Seiten? */
function geschlossen(waende: readonly Flaeche[], quer: 'x' | 'z', ebene: number, laengs: number): boolean {
  const [tief, breit] = quer === 'x' ? ['b', 't'] as const : ['t', 'b'] as const, entlang = quer === 'x' ? 'z' : 'x';
  const eben = waende.filter((w) => Math.abs(Math.abs(w[quer] - ebene) - w[tief] / 2) < 0.01);
  for (let s = laengs - BREIT; s < laengs + BREIT + EPS; s += BREIT / 4) if (!eben.some((w) => Math.abs(w[entlang] - s) <= w[breit] / 2 + EPS)) return false;
  return true;
}

/**
 * Wo er hängen bleibt, wenn er bei `f` gegen etwas prallt, das nach `wand` schaut (ein Schritt lang); null = er prallt ab. `fest`: woran man gerade stößt, `dinge`: worauf er
 * herunterfallen könnte. In die Wand hinein oder an ihre andere Seite kommt er nie: Die Stelle liegt immer vor der Fläche, gegen die er flog.
 */
export function haltBei(f: Punkt3, wand: Punkt, fest: readonly Flaeche[], dinge: readonly DingStand[]): Wandhalt | null {
  const quer = Math.abs(wand.x) > 0.9 ? 'x' : Math.abs(wand.z) > 0.9 ? 'z' : null;
  if (!quer || f.y < 0 || untenDrin(f.y) || imStadt(f.y) || imKarton(f) || bereichBei(f) === 'garten' || bereichBei(f) === 'wildgarten') return null;
  const entlang = quer === 'x' ? 'z' : 'x', s = Math.sign(wand[quer]), [tief, breit] = quer === 'x' ? ['b', 't'] as const : ['t', 'b'] as const;
  const getroffen = WAENDE.find((w) => { const luft = s * (f[quer] - w[quer]) - w[tief] / 2; return luft > 0 && luft < MENSCH.radius + NAH && Math.abs(f[entlang] - w[entlang]) <= w[breit] / 2 + EPS; });
  if (!getroffen) return null;
  const ebene = getroffen[quer] + (s * getroffen[tief]) / 2, pappe = PAPPIG.has(getroffen), waende = pappe ? KARTONWAENDE : WAENDE.filter((w) => !PAPPIG.has(w)), y = klemme(f.y, WURF.haengt.von, WURF.haengt.bis);
  for (const schub of SCHUEBE) {
    const l = f[entlang] + schub, ort = quer === 'x' ? { x: ebene, z: l } : { x: l, z: ebene };
    if (!geschlossen(waende, quer, ebene, l)) continue;
    if (!pappe && LUECKEN.some((o) => o.achse === quer && Math.abs(o.bei - ebene) < 1.7 && l > o.von - (o.rahmen ?? RAHMEN) - BREIT && l < o.bis + (o.rahmen ?? RAHMEN) + BREIT)) continue;
    if (DURCHLAESSE.some((d) => Math.abs(d[quer] - ebene) < 1.8 && Math.abs(d[entlang] - l) < DURCHLASS + BREIT)) continue;
    // Der freie Streifen davor, vom Boden bis über den Kopf.
    const mitte = ebene + (s * DAVOR.weit) / 2, m = quer === 'x' ? { x: mitte, z: l } : { x: l, z: mitte }, hoch = y + MENSCH.hoehe + DAVOR.ueber;
    const ragtHinein = (k: Flaeche, weit: number): boolean => Math.abs(k[quer] - (ebene + (s * weit) / 2)) < (weit + k[tief]) / 2 - 0.02 && Math.abs(k[entlang] - l) < DAVOR.seite + k[breit] / 2;
    if (fest.some((k) => k.y > 0.05 && unterkante(k) < hoch && ragtHinein(k, DAVOR.weit))) continue;
    // Auf einem Loch bliebe er nicht liegen, und auf einem Schuh oder unter einem Hut soll er nicht landen.
    if (LOECHER.some((o) => Math.abs(o[quer] - m[quer]) < DAVOR.weit / 2 + 0.5 && Math.abs(o[entlang] - l) < 1.2)) continue;
    if (dinge.some((d) => d.lage === 'steht' && ragtHinein(dingFlaeche(d.nr, d), WURF.faellt + 0.35))) continue;
    return { ...ort, y, nx: quer === 'x' ? s : 0, nz: quer === 'z' ? s : 0, ...(pappe && { pappe }) };
  }
  return null;
}

/** Ab jetzt hängt er. Ändert die Figur unmittelbar. */
export function bleibKleben(f: Lauffigur, halt: Wandhalt): void {
  const { klebt, loest, danach } = WURF, ort = kippOrt(halt, 0);
  Object.assign(f, ort, { klebt: halt, wurf: false, liegt: klebt + loest + danach, aufrappeln: null, vx: 0, vz: 0, vy: 0, tempo: 0, amBoden: false, nachsicht: 0, absprungY: ort.y, kanteBis: ort.y, winkel: Math.atan2(halt.nx, halt.nz) });
}

/** Ein Takt an der Wand; `rest`: So lange liegt er danach noch. Nur solange haengtAnWand() gilt. `unten`: Damit ist er auf dem Boden angekommen. */
export function klebeSchritt(f: Lauffigur, k: Wandhalt, rest: number, fest: readonly Flaeche[]): { loest: boolean; unten: boolean } {
  const vorher = klebelage(f.liegt).kippt, { kippt } = klebelage(rest), ort = kippOrt(k, kippt), unten = !(rest > WURF.danach + EPS);
  Object.assign(f, { vx: 0, vz: 0, vy: 0, tempo: 0, sprungWunsch: 0, y: unten ? 0 : ort.y, absprungY: f.y, kanteBis: f.y });
  // Hat die Hand ihm inzwischen etwas in den Weg gestellt, fällt er dicht davor herunter.
  if (istFrei(ort.x, f.y, ort.z, fest)) { f.x = ort.x; f.z = ort.z; }
  return { loest: vorher === 0 && kippt > 0, unten };
}

/** Der Einschlag hinterlässt eine Delle, die bis zum Ende der Runde bleibt. Zwei übereinander wären keine zwei mehr: Die alte verschwindet unter der neuen. */
export function merkeDelle(welt: Pick<Welt, 'dellen' | 'zeit'>, halt: Wandhalt): void {
  const alt = welt.dellen.filter((d) => d.nx !== halt.nx || d.nz !== halt.nz || Math.hypot(d.x - halt.x, d.y - halt.y, d.z - halt.z) >= WURF.eigen);
  welt.dellen = [...alt, { ...halt, um: welt.zeit }].slice(-WURF.dellen);
}
