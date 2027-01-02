/**
 * Übersetzt die Vorfälle der Fangjagd in Klänge.
 *
 * Die Typen kommen aus dem Regelkern und stehen hier absichtlich NICHT noch einmal. Bis zum 23.12.2026 gab es eine
 * Abschrift; sie las `sieger`, wo der Kern `ergebnis` schickt. Der Klang blieb stumm, und keine Prüfung merkte es. Jetzt
 * bricht ein falscher Feldname die Typprüfung, ein Ereignis ohne Eintrag ebenso.
 *
 * Still bleiben darf ein Vorfall nur mit Grund: `{ stumm: '…' }`.
 */
import { DINGE, DURCHGAENGE, STREICHE } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { Blattwas, DingArt, DurchgangArt, EreignisInhalt, Pannenart, Rolle, SpielArt, StreichSicht } from '@brauweg/schuhkarton-kern/jagd/typen';
import { STREICH } from '@brauweg/schuhkarton-kern/jagd/werte';
import type { Stimmung } from '../../klang/stimme';
import { BILDNAMEN } from './bildklaenge';
import type { Klangname } from './rezepte';
import { SCHRITTNAMEN } from './schritte';

export type { Rolle, SpielArt };
/** Als Stärke eines Schritts: Da setzt kein Fuß auf, da geht es durch eine Wand. Ein Schritt selbst hat höchstens 1. */
export const GEISTERT = 2;
/** Für das Alien sind Menschen klein wie Mäuse: Was ihr Körper macht, hört es so viel höher und kürzer. Sie selbst hören sich in Lebensgröße. */
export const KLEIN = 1.35;
export const VON_MENSCHEN: ReadonlySet<Klangname> = new Set<Klangname>([...SCHRITTNAMEN, ...BILDNAMEN.filter((n) => !n.startsWith('tuer_')), 'sprung', 'landung', 'zappeln', 'schwimmzug']);
export type JagdEreignis = EreignisInhalt;
export type Ereignisart = EreignisInhalt['art'];

/** Was zum Klang gehört, aber nicht im Ereignis steht. */
export interface Umstand {
  rolle: Rolle;
  /** Was eine Sabotage eben kaputt gemacht hat (`ebenSabotiert`). */
  sabotiert?: SpielArt | null;
}
export interface Stumm { stumm: string }
export type Antwort = Klangname | readonly Klangname[] | Stumm;
type Zuordnung = { readonly [A in Ereignisart]: Antwort | ((e: Extract<EreignisInhalt, { art: A }>, u: Umstand) => Antwort) };

const DURCHGANG: Record<DurchgangArt, Klangname> = { brett: 'dielen', klappe: 'klappe', fenster: 'klappe', luke: 'dielen', gitter: 'gitter', mauerloch: 'broeckeln', oberlicht: 'seil', abfluss: 'rohr_rutscht', toilette: 'spuelung', kippfenster: 'klappe', eichhorn: 'eichhorn_keckert', maeher: 'motor_an', papierboot: 'platsch_laut', filter: 'platsch_laut', wurmloch: 'weggeweht', grabung: 'broeckeln', rohrloch: 'blech_beult', bretterloch: 'holz_bricht', rutsche: 'rohr_rutscht', schiffsluke: 'klappe', bodenloch: 'rolle_rutscht', wandloch: 'pappe_schlupf', startloch: 'pappe_schlupf', seil: 'seil', leiter: 'diele_knarrt', flieger: 'gitter', steigrohr: 'blech_beult', farbrohr: 'blech_beult' };
const STADT: Record<'warnt' | 'laeutet' | 'gefunden' | 'getauscht', Klangname | readonly Klangname[]> = { warnt: 'gloeckchen', laeutet: ['gloeckchen', 'dose_scheppert'], gefunden: 'schluessel', getauscht: ['schluessel_alle', 'knopf_klackt'] };
/** Auf den Blättern der Liane. */
const BLATT: Record<Blattwas, Klangname | readonly Klangname[]> = { landet: 'versteck_laub', schnellt: 'sprung', hopst: 'sprung', daneben: ['landung', 'knack_fehler'], rutscht: ['ranken_halten', 'knack_fehler'] };
/** Auf der Kreatur. Ihr Trippeln dazu dauert an (`dauerklaenge` in anschluss.ts), und kommt sie hart auf, hört man es auch. */
const RITT: Record<Extract<EreignisInhalt, { art: 'ritt' }>['was'] | 'plumpst', Antwort> = {
  auf: ['sprung', 'kreatur_juchzt'], ab: 'sprung', wirft: 'kreatur_quietscht', springt: 'sprung', wand: 'kreatur_klettert', segelt: ['kreatur_fluegel', 'kreatur_juchzt'], plumpst: 'landung',
  kante: { stumm: 'Über die Kante trippelt sie wie davor und danach.' }, landet: { stumm: 'Mit offenen Flügeln setzt sie ganz sacht auf.' },
};
/** Schneller (m/s) als mit offenen Flügeln. */
const AUFGESETZT = 4;
/** Beim Heben klingt Hohles aus Pappe anders als der Rest. */
const PAPPE: ReadonlySet<DingArt | undefined> = new Set(['karton', 'schachtel', 'klorolle']);
const ausPappe = (ding: number): boolean => PAPPE.has(DINGE[ding]?.art);
const PANNE: Record<Pannenart, Klangname> = {
  kessel: 'panne_kessel', fliege: 'panne_fliege', suppe: 'panne_suppe', kabel: 'panne_kabel', socken: 'panne_socken',
  rohr: 'panne_rohr', teller: 'panne_teller', katze: 'panne_katze', muell: 'panne_muell', buecher: 'panne_buecher', lampe: 'panne_lampe', schalter: 'panne_schalter', fernseher: 'panne_fernseher', motor: 'panne_motor', wanne: 'panne_wanne', heizung: 'panne_heizung', planet: 'panne_planet',
};
/** Woraus die Dinge sind, und wie es klingt: Das erste, wenn die Faust es trifft, das zweite, wenn jemand hineinschlüpft oder heraus. */
const STOFF: Record<DingArt, readonly [bruch: Klangname, versteck: Klangname]> = {
  hocker: ['holz_bricht', 'versteck_moebel'], bank: ['holz_bricht', 'versteck_moebel'], tablett: ['holz_bricht', 'versteck_moebel'],
  karton: ['pappe_reisst', 'versteck_pappe'], schachtel: ['pappe_reisst', 'versteck_pappe'], klorolle: ['pappe_reisst', 'versteck_pappe'],
  papier: ['pappe_reisst', 'versteck_papier'], zeitung: ['pappe_reisst', 'versteck_papier'], buch: ['pappe_reisst', 'versteck_papier'],
  // Das Geflecht knackt wie Holz und raschelt wie der Busch.
  korb: ['holz_bricht', 'versteck_laub'], busch: ['pappe_reisst', 'versteck_laub'], strauch: ['holz_bricht', 'versteck_laub'],
  schuh: ['stoff_platzt', 'versteck_stoff'], stiefel: ['stoff_platzt', 'versteck_stoff'], pantoffel: ['stoff_platzt', 'versteck_stoff'], kissen: ['stoff_platzt', 'versteck_stoff'],
  tasche: ['stoff_platzt', 'versteck_stoff'], socke: ['stoff_platzt', 'versteck_stoff'], muetze: ['stoff_platzt', 'versteck_stoff'],
  tasse: ['tasse_zerspringt', 'versteck_tasse'], topf: ['blech_beult', 'versteck_tasse'],
  poststapel: ['pappe_reisst', 'versteck_papier'],
};
/** Trifft sie vieles auf einmal, klingen davon höchstens so viele Arten: Mehr wäre nur noch Rauschen. */
const BRUECHE = 2;

export const ZUORDNUNG: Zuordnung = {
  griffAnlauf: 'griff_anlauf',
  fehlgriff: (e) => (e.ranken ? 'ranken_halten' : 'fehlgriff'),
  gegriffen: 'gegriffen',
  entwischt: 'entwischt',
  imKarton: (e) => (e.zugeklebt ? ['karton_rein', 'klebeband'] : 'karton_rein'),
  behalten: { stumm: 'Den Fall ins Einmachglas und den Deckel darauf lässt die Szene klingen.' },
  dingHoch: (e) => (ausPappe(e.ding) ? 'karton_hoch' : 'moebel_hoch'),
  dingHin: (e) => (ausPappe(e.ding) ? 'karton_hin' : 'moebel_hin'),
  dingWeg: 'weggeweht',
  sprung: 'sprung',
  // Wer durch die Luft flog, fällt auf den Rücken, und das klingt schon im Bild (`ruecken` in bildklang.ts). Hier kommt nur dazu, dass es eingeschlagen hat.
  landung: (e) => (e.wucht === undefined ? 'landung' : e.wucht >= 9 ? 'einschlag' : { stumm: 'Den Sturz auf den Rücken lässt das Bild klingen.' }),
  platsch: (e) => (e.laut ? 'platsch_laut' : 'platsch_leise'),
  // Den Ton dazu, der mit jedem Treffer steigt, gibt anschluss.ts. Daneben klatscht das Blatt.
  blatt: (e) => BLATT[e.was],
  // Auch hier steigt der Ton dazu mit jedem Treffer.
  // Im großen Aquarium.
  wasserhaut: (e) => (e.hinein ? 'wasser_hinein' : 'wasser_hinaus'), fisch: (e) => (e.was === 'auf' ? 'fisch_gepackt' : 'fisch_los'), stromschlag: 'qualle_schlaegt', druckwelle: 'druckwelle',
  netz: (e) => (e.was === 'huscht' ? 'netz_saust' : e.was === 'zurueck' ? ['netz_zischt', 'knack_fehler', 'landung'] : ['netz_zischt', 'knack_fehler']),
  schlupf: (e) => STOFF[DINGE[e.ding]?.art as DingArt]?.[1],
  durchgang: (e) => DURCHGANG[DURCHGAENGE[e.durchgang]?.art as DurchgangArt],
  knackZug: (e) => (e.gut ? 'knack_gut' : 'knack_fehler'),
  riegel: 'riegel',
  schluessel: (e) => (e.fehlen === 0 ? 'schluessel_alle' : 'schluessel'),
  // Es rastet ein, und es war das richtige.
  angesetzt: ['riegel', 'werkzeug_geholt'],
  // Am Klo knarrt dazu der Deckel.
  ausgangOffen: (e) => (DURCHGAENGE[e.durchgang]?.art === 'toilette' ? ['ausgang_offen', 'deckel_knarrt'] : 'ausgang_offen'),
  waffeDa: 'waffe_da',
  waffeHoch: 'moebel_hoch',
  waffeHin: 'moebel_hin',
  // Beide Seiten hören, dass jetzt eine Waffe warmläuft: Wer noch hinauswill, muss sich beeilen.
  zumachen: 'waffe_summt',
  ausgangZu: 'ausgang_zu',
  entdeckt: (e) => (e.moeglich ? 'ausgang_entdeckt' : 'zugenagelt'),
  werkzeugGesehen: 'werkzeug_blinkt',
  werkzeug: 'werkzeug_geholt',
  bekleckst: 'bekleckst',
  horchen: 'horchen',
  // Durch die Erde kommt keine Antwort zurück, sie grollt.
  echo: (e) => (e.unten ? 'echo_unten' : 'echo'),
  aufgestemmt: ['einschlag', 'holz_bricht'],
  zugeklebt: 'klebeband',
  scheppern: 'scheppern',
  krach: { stumm: 'Jeden Aufschlag lässt die Szene klingen, wenn er im Bild ist (krachklang.ts).' },
  laerm: 'laerm',
  // Der Patzer verrät, woran jemand gerade ist: Glas, Blech oder das Glöckchen.
  terrariumLaerm: (e) => (e.was === 'schnitt' ? 'glas_quietscht' : e.was === 'haken' ? 'dose_scheppert' : 'gloeckchen_rasselt'),
  befreit: 'riegel',
  kreaturLos: 'kreatur_los',
  kreaturLaut: (e) => ['kreatur_trippelt', e.flitzt ? 'kreatur_quietscht' : 'kreatur_fiept'],
  kreaturGefangen: 'kreatur_gefangen',
  // Der Deckel fällt wieder zu.
  kreaturDaheim: 'klirren',
  streich: { stumm: 'Vom ersten Handgriff an klingt der Film (marken in modelle/sabotage/ablauf.ts).' },
  // Das Dach verrät niemanden: Nur eine Hand, die selbst gedrückt hat, hört es.
  // Tropfstadt: Erst bimmelt einmal das Glöckchen am Rathaus, dann schlagen sie dazu auf Kronkorken. Was die Hand davon hört, ist der Lärm am Loch.
  stadt: (e) => STADT[e.was],
  dach: (e, u) => (u.rolle === 'alien' && e.mensch !== null ? { stumm: 'Davon hört das Alien nichts.' } : ['knopf_klackt', 'dach_faehrt']),
  // Ein Platscher, und es raschelt vom Topf bis zum Boden.
  gegossen: ['schritt_wasser', 'versteck_laub'],
  blaetter: 'versteck_laub',
  // Die Klappe scheppert, und Papier rutscht hindurch.
  post: ['klappe', 'versteck_papier'],
  postfund: 'werkzeug_blinkt',
  ausbruch: 'ausbruch',
  raschelt: 'versteck_laub',
  entkommen: 'entkommen',
  haken: (e) => (e.trifft ? 'haken_trifft' : 'haken_daneben'),
  seilkrach: 'seil_kracht',
  abflug: 'papier_hebt_ab',
  absturz: 'papier_knallt',
  gelandet: 'papier_landet',
  fehlstart: 'schiff_startet',
  loch: 'tor_reisst',
  // Eine Blase, so groß wie ein Garagenloch: ein Knall, und dann klatscht es.
  geplatzt: ['stoff_platzt', 'bekleckst'],
  knarrt: 'brett_knarrt',
  kippt: 'holz_bricht',
  schlagAnlauf: 'schlag_anlauf',
  schlag: ({ dinge }) => ['einschlag', ...[...new Set(dinge.flatMap((nr) => (DINGE[nr] ? [STOFF[DINGE[nr].art][0]] : [])))].slice(0, BRUECHE)],
  einsteigen: 'auto_springt',
  aussteigen: 'sprung',
  ritt: (e) => RITT[e.was === 'landet' && e.wucht > AUFGESETZT ? 'plumpst' : e.was],
  // Ein Streifer scheppert, erst ein richtiger Aufprall kracht.
  rumms: (e) => (e.wucht >= 6 ? 'auto_kracht' : 'dose_scheppert'),
  flitzerHoch: (e) => (e.mensch === null ? 'moebel_hoch' : { stumm: 'Dass sie jemanden hat, klingt schon.' }),
  flitzerWurf: (e) => (e.mensch === null ? 'weggeweht' : { stumm: 'Wer darin sitzt, wird mit geschleudert, und das klingt schon.' }),
  flitzerKracht: 'auto_kracht',
  flitzerHeim: 'auto_springt',
  geworfen: 'geworfen',
  geschleudert: ['weggeweht', 'geworfen'],
  // Wer die Sabotage hat krachen hören, braucht nicht noch einen Alarm. Das Alien schon: Es soll hin.
  panne: (e, u) => (u.rolle === 'mensch' && u.sabotiert === e.spiel ? { stumm: 'Den Einschlag hat eben der Film hören lassen.' } : PANNE[e.spiel]),
  behoben: (e, u) => (u.rolle === 'alien' ? { stumm: 'Sein Minispiel hat im selben Augenblick schon gejubelt.' } : 'behoben'),
  alienGeht: 'alien_geht',
  alienKommt: 'alien_kommt',
  alienDa: 'alien_da',
  // Ein Schuss ist erst einmal ein Schuss, und danach hört man, ob er saß.
  spielZug: (e) => (e.waffe ? ['waffe_schuss', e.gut ? 'spiel_gut' : 'spiel_fehler'] : e.gut ? 'spiel_gut' : 'spiel_fehler'),
  spielFertig: 'spiel_geschafft',
  endspurt: 'endspurt',
  verlaengerung: 'verlaengerung',
  ende: (e, u) => {
    const sieger = e.ergebnis?.sieger;
    if (!sieger) return { stumm: 'Abgebrochen: Niemand hat gewonnen oder verloren.' };
    if (sieger === 'unentschieden') return 'unentschieden';
    return `${(sieger === 'alien') === (u.rolle === 'alien') ? 'sieg' : 'niederlage'}_${u.rolle}`;
  },
  // Dass er eingeschlagen hat, klingt schon mit der `landung`; hier bröckelt der Putz, oder die Pappe knickt.
  klebt: (e) => (e.pappe ? ['karton_hin', 'pappe_reisst'] : ['aufprall', 'kruemel_knirschen']),
  // Erst zieht es sich wie Klebeband, dann gibt es nach. Den Plumps danach macht der Bauch (`ruecken` in bildklang.ts).
  pelltAb: ['klebeband', 'ranken_halten'],
  // Der große Farbeimer: Das Brett ächzt, er kratzt über die Kante, schlägt auf wie ein Fass, und dann platscht es. Danach zieht das Seil an, und oben setzt der nächste auf.
  eimerKippt: ['brett_knarrt', 'moebel_hoch'],
  eimerKnallt: (e) => ['einschlag', 'blech_beult', 'platsch_laut', ...(e.hand || e.menschen.length ? ['bekleckst' as const] : [])],
  eimerWinde: (e) => (e.oben ? 'moebel_hin' : 'seil'),
};

/** So lange (s) nach dem Einschlag gilt eine Panne noch als seine. */
const EBEN = 0.5;
/** Was hat eine Sabotage gerade eben kaputt gemacht? */
export function ebenSabotiert({ zeit, streiche }: { zeit?: number; streiche?: readonly Pick<StreichSicht, 'nr' | 'stufe' | 'seit'>[] }): SpielArt | null {
  if (zeit === undefined || !streiche) return null;
  const s = streiche.find(({ nr, stufe, seit }) => stufe === 'vorbei' && STREICHE[nr]?.spiel && zeit - seit - (STREICH.ablauf[nr]?.trifft ?? -Infinity) <= EBEN);
  return (s && STREICHE[s.nr]?.spiel) ?? null;
}

export const EREIGNISARTEN = Object.keys(ZUORDNUNG) as readonly Ereignisart[];

export function antwortAuf(e: JagdEreignis, u: Umstand): Antwort {
  // Ein neuerer Server darf Vorfälle melden, die dieses Gerät nicht kennt.
  if (!Object.hasOwn(ZUORDNUNG, e.art)) return { stumm: 'unbekannt' };
  // Dass Eintrag und Ereignis zusammengehören, sieht der Übersetzer in der Tafel oben, hier nicht mehr.
  const z = ZUORDNUNG[e.art] as Antwort | ((e: JagdEreignis, u: Umstand) => Antwort);
  return typeof z === 'function' ? z(e, u) : z;
}

export function klaengeZu(e: JagdEreignis, u: Umstand): readonly Klangname[] {
  // Leer bei einem Durchgang oder Spiel, das erst ein neuerer Server kennt.
  const a = antwortAuf(e, u) as Antwort | undefined;
  return !a ? [] : typeof a === 'string' ? [a] : 'stumm' in a ? [] : a;
}

/** Das Alien kommentiert, was seiner Hand widerfährt. Beim Anlauf schweigt es (siehe klang.ts). */
export const STIMME_ZU: Partial<Record<Ereignisart, Stimmung>> = {
  fehlgriff: 'beleidigt', gegriffen: 'froh', kreaturGefangen: 'froh', geschleudert: 'froh', entwischt: 'neugierig',
};
