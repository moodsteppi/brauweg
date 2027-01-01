/**
 * Was auf der Karte vor dem Spiel steht (Kartenschau.tsx) und sich antippen lässt: jedes Zeichen mit seinem Ort, seinem Namen und zwei Sätzen, was es damit auf sich hat.
 * Nur Dinge, die in jeder Runde am selben Ort sind.
 */
import { AUSGAENGE, DACHPULT, FLIEGERWEG, KAESTEN, KARTON, STEIGWEG, STREICHE, WAFFE_FUER, TERRARIUM, WERKZEUG_FUER } from '@brauweg/schuhkarton-kern/jagd/arena';
import { AUTOTOR } from '@brauweg/schuhkarton-kern/jagd/autostrecke';
import { AUSSENWAENDE, GARTENTORE, GRUND, tormitte } from '@brauweg/schuhkarton-kern/jagd/grund';
import { EIMER } from '@brauweg/schuhkarton-kern/jagd/eimerplatz';
import { ROHRLOECHER } from '@brauweg/schuhkarton-kern/jagd/rohre';
import { BECKEN, RIFFSIMS } from '@brauweg/schuhkarton-kern/jagd/aquarium';
import { PLANETARIUM, SPACARIUM } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';
import { LOECHER } from '@brauweg/schuhkarton-kern/jagd/tunnel';
import type { AusgangArt, Punkt, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';
import { WILDGARTEN } from '@brauweg/schuhkarton-kern/jagd/wildgarten';

import { t } from '../../../i18n';
import { umAlle } from './kartenzoom';

export type Zeichen = 'karton' | 'kasten' | 'streich' | 'dach' | 'ausgang' | 'tunnel' | 'rohr' | 'tor' | 'terrarium' | 'ort';
/**
 * Die Legende unter der Karte. Was für jemanden, der nur schnell nachsieht, dasselbe ist, steht in einem Eintrag. Mehr als fünf sollen es nicht werden: Eine neue Sorte
 * gehört in einen davon, und die Einzelheiten stehen da, wenn man ihr Zeichen auf der Karte antippt.
 */
export const LEGENDE = { orte: ['karton', 'ort'], schluessel: ['kasten'], ausgaenge: ['ausgang', 'tor'], sabotage: ['streich', 'dach', 'terrarium'], wege: ['tunnel', 'rohr'] } as const satisfies Record<string, readonly Zeichen[]>;
export type Eintrag = keyof typeof LEGENDE;
const gehoert = (e: Eintrag, sorte: Zeichen): boolean => (LEGENDE[e] as readonly Zeichen[]).includes(sorte);
/** `art`: Gibt es von einer Sorte Verschiedenes, hat jedes seinen eigenen Namen. */
export interface Kartending extends Punkt { id: string; sorte: Zeichen; art?: string }

/** Haus und Garten bis zum Zaun und der Wildgarten bis zur Hecke, was auch immer noch angebaut wird. Der Rand lässt Platz für die Zeichen an den Toren. */
export const PLAN = umAlle([GRUND, WILDGARTEN, ...AUSSENWAENDE.map((w) => ({ x0: w.x - w.b / 2, x1: w.x + w.b / 2, z0: w.z - w.t / 2, z1: w.z + w.t / 2 }))], 4);
/** Nummern wie in STREICHE und in TUNNELNETZE. */
const SABOTAGEN = ['auto', 'domino', 'laser', 'fernseher', 'motor', 'hahn', 'heizung', 'planet'] as const, NETZE = ['schacht', 'stollen', 'loch', 'kanal'] as const;

/** Wo ein Kästchen auf der Karte steht. Das auf dem Riff liegt genau über dem in der Höhle und rückt deshalb zur Seite, sonst sähe man nur eines. */
export const kastenplatz = ({ x, y, z }: Punkt3): Punkt => (y >= RIFFSIMS.hoehe && x < BECKEN.x0 + 5 && x > BECKEN.x0 && z > BECKEN.z0 ? { x: x + 3, z: z - 2.6 } : { x, z });

const DINGE: readonly Kartending[] = [
  { id: 'karton', sorte: 'karton', x: (KARTON.x0 + KARTON.x1) / 2, z: (KARTON.z0 + KARTON.z1) / 2 },
  ...AUSGAENGE.map((d): Kartending => ({ id: `ausgang-${d.nr}`, sorte: 'ausgang', art: d.art, x: d.a.x, z: d.a.z })),
  { id: 'flieger', sorte: 'ausgang', art: 'flieger', x: FLIEGERWEG.a.x, z: FLIEGERWEG.a.z },
  ...KAESTEN.map((k): Kartending => { const { x, z } = kastenplatz(k); return { id: `kasten-${k.nr}`, sorte: 'kasten', x, z: z - 1 }; }),
  ...STREICHE.map((s): Kartending => ({ id: `streich-${s.nr}`, sorte: 'streich', art: SABOTAGEN[s.nr]!, x: s.x, z: s.z })),
  { id: 'eimer', sorte: 'streich', art: 'eimer', x: EIMER.x + 1, z: EIMER.z - 1 },
  { id: 'dach', sorte: 'dach', x: DACHPULT.x - 1, z: DACHPULT.z - 2.4 },
  { id: 'terrarium', sorte: 'terrarium', x: TERRARIUM.x, z: TERRARIUM.z },
  // Was man sich im Raum mit den Terrarien ansehen kann. Die Zeichen stehen am Rand ihrer Gläser: In der Mitte lägen sie auf den Kisten.
  { id: 'aquarium', sorte: 'ort', art: 'aquarium', x: (BECKEN.x0 + BECKEN.x1) / 2 + 1.9, z: BECKEN.z0 + 1 },
  { id: 'spacarium', sorte: 'ort', art: 'spacarium', x: SPACARIUM.x0 + 1, z: SPACARIUM.z1 },
  { id: 'planet', sorte: 'ort', art: 'planet', x: PLANETARIUM.x, z: PLANETARIUM.z },
  ...GARTENTORE.map((tor): Kartending => ({ id: `tor-${tor.nr}`, sorte: 'tor', ...tormitte(tor) })),
  { id: `tor-${AUTOTOR.nr}`, sorte: 'tor', art: 'auto', ...tormitte(AUTOTOR) },
  ...LOECHER.map((l, i): Kartending => ({ id: `tunnel-${i}`, sorte: 'tunnel', art: NETZE[l.netz]!, x: l.x, z: l.z })),
  ...ROHRLOECHER.map((l, i): Kartending => ({ id: `rohr-${i}`, sorte: 'rohr', x: l.x + l.nx * 0.5, z: l.z + l.nz * 0.5 })),
  { id: 'steigrohr', sorte: 'rohr', art: 'steigrohr', x: STEIGWEG.a.x, z: STEIGWEG.a.z },
];
/** Alles zugleich, dann aber ohne die Löcher und Öffnungen der Geheimwege: Mit denen läge alles übereinander. Oder nur, was zu einem Eintrag der Legende gehört. */
export const kartendinge = (nur: Eintrag | null): readonly Kartending[] => DINGE.filter((d) => (nur === null ? !gehoert('wege', d.sorte) : gehoert(nur, d.sorte)));
export const kartending = (id: string | null): Kartending | null => DINGE.find((d) => d.id === id) ?? null;

export const dingtitel = ({ sorte, art }: Kartending): string => t(art ? `schuhkarton.karte.${sorte}.${art}` : `schuhkarton.karte.sorte.${sorte}`);
/** Zu den Sabotagen gehört je ein eigener Satz, zu den Ausgängen das Werkzeug und, wo es eine gibt, die Waffe, mit der das Alien sie wieder zumacht. Der gegrabene geht immer, der durch die Luft auch, und der braucht kein Werkzeug. */
export function dingtext({ sorte, art }: Kartending): string {
  if (art === 'flieger' || art === 'steigrohr' || (sorte === 'tor' && art)) return t(`schuhkarton.karte.${sorte}.${art}.text`);
  if (sorte === 'ort') return t(`schuhkarton.karte.ort.${art}.text`);
  if (sorte === 'streich') return t(`schuhkarton.karte.streich.${art}.text`);
  if (sorte === 'ausgang') {
    const auf = t(art === 'grabung' ? 'schuhkarton.karte.ausgang.grabung.text' : art === 'wurmloch' ? 'schuhkarton.karte.ausgang.wurmloch.text' : 'schuhkarton.karte.ausgang.text').replace('{werkzeug}', t(`schuhkarton.jagd.werkzeug.${WERKZEUG_FUER[art as AusgangArt]}`)), waffe = WAFFE_FUER[art as AusgangArt];
    return waffe ? `${auf} ${t('schuhkarton.karte.ausgang.waffe').replace('{waffe}', t(`schuhkarton.minispiel.panne.${waffe}`))}` : auf;
  }
  return t(`schuhkarton.karte.${sorte}`);
}

/** So nah (Meter im Haus) muss der Finger an ein Zeichen, solange es so groß ist wie auf dem ganzen Plan. */
export const TIPPNAH = 5;
/** So nah aneinander liegen zwei Zeichen halb übereinander. */
const VERDECKT = 3.4;
/**
 * Welches Zeichen ist gemeint? Das nächste. Ist es schon gewählt, kommt das dran, das halb darunter liegt, und sonst nichts mehr: So erreicht man jedes, auch wo sich
 * zwei verdecken, und derselbe Tipp noch einmal hebt die Wahl wieder auf. `mass`: Hineingezoomt sind die Zeichen in der Welt kleiner, und sie stehen freier.
 */
export function angetippt(dinge: readonly Kartending[], { x, z }: Punkt, gewaehlt: string | null, mass = 1): string | null {
  const weit = (d: Punkt): number => Math.hypot(d.x - x, d.z - z), nah = dinge.filter((d) => weit(d) <= TIPPNAH * mass).sort((a, b) => weit(a) - weit(b)), erstes = nah[0];
  if (!erstes) return null;
  const stapel = nah.filter((d) => Math.hypot(d.x - erstes.x, d.z - erstes.z) <= VERDECKT * mass), i = stapel.findIndex((d) => d.id === gewaehlt);
  return i < 0 ? erstes.id : stapel[i + 1]?.id ?? (stapel.length > 1 ? erstes.id : null);
}
