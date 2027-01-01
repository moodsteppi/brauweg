/**
 * Worauf jemand steht und woran jemand hängt. Hier und nirgends sonst, allein aus den Karten des Kerns: Schritte, Landungen und Griffe
 * fragen dieselbe Stelle, und wer im Haus etwas umstellt, muss hier nichts nachtragen.
 */
import {
  aufFleck, DINGE, drinnen, flaecheUnter, HOCHPLATTEN, imKarton, LACHEN, MOEBEL, raumBei, SCHNEE, STATIONEN, untenDrin, type Hochplatte, type MoebelArt,
} from '@brauweg/schuhkarton-kern/jagd/arena';
import { BECKEN } from '@brauweg/schuhkarton-kern/jagd/aquarium';
import { aufBrettern, inPfuetze as inStreckenpfuetze } from '@brauweg/schuhkarton-kern/jagd/autostrecke';
import { hinterGlas, inHoehle, TUEMPEL } from '@brauweg/schuhkarton-kern/jagd/biosphaere';
import { GRIFFIG, HINDERNISSE, imWasser, type HindernisArt } from '@brauweg/schuhkarton-kern/jagd/grund';
import { imRohr } from '@brauweg/schuhkarton-kern/jagd/rohre';
import { BAUPLAETZE, imKanal, imStadt, STADTFEST } from '@brauweg/schuhkarton-kern/jagd/stadt';
import { aufTeppich, BADTEILE, imBecken, type BadteilArt } from '@brauweg/schuhkarton-kern/jagd/badmoebel';
import { inPfuetze } from '@brauweg/schuhkarton-kern/jagd/wanne';
import { imBaum } from '@brauweg/schuhkarton-kern/jagd/wildgarten';
import { WILDTEILE, type WildteilArt } from '@brauweg/schuhkarton-kern/jagd/wildflaechen';
import type { DingArt, Flaeche, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

import { TEPPICH } from '../modelle/formen';
import type { Bildname } from './bildklaenge';
import type { Untergrund } from './schritte';

export interface Boden {
  /** Alles, worauf man stehen kann, samt den Hockern, die gerade stehen. */
  fest: readonly Flaeche[];
  /** Das Rohr in der Küche ist geplatzt. */
  nass: boolean;
  /** Wie weit die Badewanne übergelaufen ist, 0 bis 1. */
  ueber?: number;
}
/** So weit (m) steht dann das Wasser. */
const PFUETZE = 4;
/** So weit (m) darf eine Fläche über oder unter den Füßen liegen, damit sie zählt. */
const NAH = 0.3;

/** Was nicht hier steht, ist aus Holz. */
const MOEBELGRUND: Partial<Record<MoebelArt | Hochplatte['art'], Untergrund>> = {
  waesche: 'stoff', riesensofa: 'stoff', armlehne: 'stoff', sofalehne: 'stoff', riesenbett: 'stoff', tischtuch: 'stoff', knopfturm: 'stein',
  schuhkartons: 'pappe', pappwand: 'pappe', buecher: 'pappe', briefe: 'pappe', schachtelstapel: 'pappe', papprolle: 'pappe',
  kuehlschrank: 'blech', cremedose: 'blech', topf: 'blech', kessel: 'blech', lampenfuss: 'blech', lampenstange: 'blech', leuchte: 'blech',
  waschmaschine: 'blech', werkzeugkiste: 'blech', roboter: 'blech', schraubstock: 'blech', motor: 'blech', gewitterglas: 'stein', reifen: 'pappe', pilotensitz: 'stoff',
  blumentopf: 'stein', giesskanne: 'blech', fensterbank: 'stein',
  riesenzeile: 'stein', vase: 'stein', schale: 'stein', schneekugel: 'stein',
  // Auf den Becken der Terrarien steht man auf Glas; das klingt hart.
  becken: 'stein', sandsack: 'stoff', futtersack: 'stoff',
  planetenfuss: 'holz', planetenstufe: 'pappe', planetenglas: 'stein', planettisch: 'holz',
  buecherwand: 'pappe', buecherstapel: 'pappe', brueckenbuch: 'pappe', kistenwand: 'pappe', geraetewand: 'blech', bettsaum: 'stoff',
};
const GARTENGRUND: Record<HindernisArt, Untergrund> = { baum: 'holz', hecke: 'gras', rankhecke: 'gras', kasten: 'erde', zaun: 'holz', holzstoss: 'holz', stein: 'stein', topf: 'erde', efeumauer: 'stein', dickhecke: 'gras', heckendach: 'gras', kiesel: 'stein', huetchen: 'pappe', ast: 'holz', schanze: 'holz' };
/** Im Bad ist das meiste aus Email und Kachel; hier steht der Rest. */
const BADGRUND: Partial<Record<BadteilArt, Untergrund>> = {
  schiff: 'holz', waschtisch: 'holz', lade: 'holz', tritt: 'holz', blumentopf: 'erde', stamm: 'holz', ranke: 'gras', badetuch: 'stoff', heiztuch: 'stoff', vorhang: 'stoff', fensterhandtuch: 'stoff', ablage: 'holz',
  heizrippe: 'blech', heizrohr: 'blech', kessel: 'blech', hahn: 'blech', zahnpasta: 'pappe', staebchen: 'holz',
};
/** Was hier fehlt, ist aus Holz. */
const WILDGRUND: Partial<Record<WildteilArt, Untergrund>> = { stein: 'stein', blumenkasten: 'erde', maeher: 'blech', kurbel: 'blech' };
const DINGGRUND: Partial<Record<DingArt, Untergrund>> = { hocker: 'holz', bank: 'holz', tablett: 'holz', poststapel: 'pappe' };

export function untergrundBei(o: Punkt3, { fest, nass, ueber = 0 }: Boden): Untergrund {
  if (imRohr(o.y)) return 'blech';
  if (imStadt(o.y)) return imKanal(o) ? 'wasser' : stadtgrund(o);
  if (untenDrin(o.y)) return 'erde';
  // In der Wanne steht man nur auf einem Boot.
  if (o.y > 3 && imBecken(o.x, o.z)) return 'holz';
  if (inPfuetze(o, ueber)) return 'wasser';
  const f = flaecheUnter(o.x, o.z, o.y + NAH, fest);
  return f && f.y > 0.05 && !(f.id === 'momotisch' && hinterGlas(o)) && f.y > o.y - NAH ? aufFlaeche(f.id) : amBoden(o, nass);
}

const HUETTEN: ReadonlySet<string> = new Set(BAUPLAETZE.filter((p) => p.viertel === 'arm').map((p) => p.id));
/** In Tropfstadt läuft man auf Fliesenscherben, auf Eisstielen und Filmdosen, die Brücke ist eine Nagelfeile, und die Hütten unter dem Bauch sind aus Pappe. */
function stadtgrund(o: Punkt3): Untergrund {
  const id = flaecheUnter(o.x, o.z, o.y + NAH, STADTFEST)?.id ?? '';
  return id === 'feile' || id.startsWith('tonne-') ? 'blech' : HUETTEN.has(id) ? 'pappe' : /^(tor|steg|gassenbrett|tonnenbrett|steinstufe)/.test(id) ? 'holz' : 'stein';
}

function aufFlaeche(id: string): Untergrund {
  const [art, nr] = id.split('-') as [string, string | undefined], i = Number(nr);
  switch (art) {
    case 'moebel': return MOEBELGRUND[MOEBEL[i]!.art] ?? 'holz';
    case 'garten': return GARTENGRUND[HINDERNISSE[i]!.art];
    case 'ding': case 'bein': return DINGGRUND[DINGE[i]!.art] ?? 'holz';
    case 'karton': return 'pappe';
    // Die Kästchen mit den Schlüsseln, und die Mauern selbst.
    case 'kasten': return 'blech';
    case 'mauer': case 'sturz': return 'stein';
    case 'raumschiff': return 'blech';
    case 'bad': return BADGRUND[BADTEILE[i]!.art] ?? 'stein';
    case 'auslass': return 'stein';
    // Vom großen Aquarium: Der Sims am Riff ist Stein, sonst bleibt es beim Holz des Stegs.
    case 'aquarium': return nr === 'sims' ? 'stein' : 'holz';
    case 'wild': return WILDGRUND[WILDTEILE[i]!.art] ?? 'holz';
    // Im großen Aquarium: das Wrack und der Steg davor, sonst Fels und Glas.
    case 'aquarium': return nr === 'wrack' || nr === 'steg' ? 'holz' : 'stein';
    // Im großen Terrarium: der Bonsai und das Totholz, der Ameisenhügel, sonst Fels.
    case 'bio': return nr === 'stamm' || nr === 'totholz' ? 'holz' : nr === 'huegel' ? 'erde' : 'stein';
    // Glas und Riff vom großen Aquarium und das Spacarium; nur der Steg davor ist ein Brett.
    case 'aquarium': case 'spacarium': return nr === 'steg' ? 'holz' : 'stein';
    default: return MOEBELGRUND[art as Hochplatte['art']] ?? 'holz';
  }
}

function amBoden(o: Punkt3, nass: boolean): Untergrund {
  if (!drinnen(o)) return imWasser(o.x, o.z) || inStreckenpfuetze(o) ? 'wasser' : aufBrettern(o) ? 'holz' : 'gras';
  if (imKarton(o)) return 'pappe';
  if (hinterGlas(o)) return Math.hypot((o.x - TUEMPEL.x) / TUEMPEL.rx, (o.z - TUEMPEL.z) / TUEMPEL.rz) < 1 ? 'wasser' : inHoehle(o) ? 'stein' : 'erde';
  // Im großen Aquarium liegt Sand.
  if (o.x > BECKEN.x0 && o.x < BECKEN.x1 && o.z > BECKEN.z0 && o.z < BECKEN.z1) return 'erde';
  if (SCHNEE.some((s) => aufFleck(s, o.x, o.z))) return 'schnee';
  if (nass && Math.hypot(o.x - STATIONEN.rohr.x, o.z - STATIONEN.rohr.z) < PFUETZE) return 'wasser';
  const lache = LACHEN.find((l) => aufFleck(l, o.x, o.z));
  // Die dritte ist Mehl: trocken und stumpf.
  if (lache) return lache.farbe === 3 ? 'teppich' : 'wasser';
  switch (raumBei(o.x, o.z)) {
    case 'schlafzimmer': return 'teppich';
    case 'kueche': case 'garage': return 'stein';
    // Bei den Becken ist gefliest, sonst stünde das Wasser im Holz.
    case 'terrarien': return 'stein';
    // Mit dem Spinnentunnel und seiner Luke: Ziegel und Estrich.
    case 'heizraum': return 'stein';
    case 'wildgarten': return imWasser(o.x, o.z) ? 'wasser' : imBaum(o) ? 'stein' : 'gras';
    case 'badezimmer': return aufTeppich(o) ? 'teppich' : 'stein';
    case 'wohnzimmer': return o.x > TEPPICH.x0 && o.x < TEPPICH.x1 && o.z > TEPPICH.z0 && o.z < TEPPICH.z1 ? 'teppich' : 'holz';
    default: return 'holz';
  }
}

type Griff = Extract<Bildname, `klettern${string}`>;
/** Weiter (m) reicht kein Arm. */
const ARMLAENGE = 0.9;
const RANKEN = HINDERNISSE.filter((h) => GRIFFIG.has(h.art));

/** Woran sich jemand an dieser Stelle hochzieht: Ranken, Polster oder Holz. */
export function griffBei(o: Punkt3): Griff {
  let bestes: Griff = 'klettern_holz', weit = ARMLAENGE;
  const pruefe = (f: Flaeche, griff: Griff): void => {
    if (f.y < o.y - NAH || f.y - f.dicke > o.y + 1.5) return;
    const d = Math.hypot(Math.max(0, Math.abs(o.x - f.x) - f.b / 2), Math.max(0, Math.abs(o.z - f.z) - f.t / 2));
    if (d < weit) { weit = d; bestes = griff; }
  };
  if (untenDrin(o.y)) return bestes;
  if (!drinnen(o)) for (const h of RANKEN) pruefe(h, h.art === 'holzstoss' ? 'klettern_holz' : 'klettern');
  else for (const m of [...MOEBEL, ...HOCHPLATTEN]) pruefe(m, MOEBELGRUND[m.art] === 'stoff' ? 'klettern_stoff' : 'klettern_holz');
  for (const b of BADTEILE) if (b.griffig) pruefe(b, b.art === 'ranke' ? 'klettern' : BADGRUND[b.art] === 'stoff' ? 'klettern_stoff' : 'klettern_holz');
  return bestes;
}
