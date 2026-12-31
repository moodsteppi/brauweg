// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/schilder.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Ladenschilder mit echten Namen (aus OSM, gebacken nach public/welt/schilder.json).
// Je Kachel ein Mesh mit eigenem Textatlas (Zellen im Seitenverhältnis der Tafel, dicht gepackt), nachts leuchtend.
// 23.12.: lange Namen werden umgebrochen statt verkleinert (umbrechen), Farben und Schriftart je Laden (hausstil) – nur Farben und
// gewöhnliche Systemschriften, keine nachgezeichneten Logos.
import * as THREE from 'three';
import { KACHEL, RASTER, kachelName } from '../../../raid-kern/src/welt.ts';

/** f: festes Farbpaar (Index in FARBEN, ohne Rahmenlinie), Text mit 
 zweizeilig */
export interface Schild { x: number; y: number; z: number; ux: number; uy: number; b: number; /** Höhe der Tafel (m), sonst 0,55 */ h?: number; t: string; f?: number }

let jeKachel: Map<string, Schild[]> | null = null;
let laden: Promise<void> | null = null;
export function schilderLaden() {
  laden ??= fetch('welt/schilder.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : [])).then((liste: Schild[]) => {
    jeKachel = new Map();
    for (const s of liste) {
      const k = kachelName(Math.floor((s.x - RASTER.x0) / KACHEL), Math.floor((s.y - RASTER.y0) / KACHEL));
      (jeKachel.get(k) ?? (jeKachel.set(k, []), jeKachel.get(k)!)).push(s);
    }
  }).catch(() => { jeKachel = new Map(); });
  return laden;
}

const FARBEN: [string, string][] = [
  ['#1d3b2a', '#f1e6c8'], ['#f2efe6', '#1b1b1b'], ['#7a1712', '#f6efe0'], ['#16263f', '#f0d58a'],
  ['#2b2b2b', '#ffffff'], ['#e9dcc0', '#5a2a14'], ['#0f4f5a', '#ffffff'], ['#6b4a1e', '#f7e9c6'],
  // 8: nur Schrift (Grund durchsichtig, liegt auf gebauter Schildscheibe), gebrochene Schrift – Wirtshausschilder
  ['transparent', '#1b1712'],
  // 9: Signalrot mit weißer Schrift (DB-Schild am Bahnhof)
  ['#b8080f', '#ffffff'],
  // 10: weiße Einzelbuchstaben auf der Wand, 11: weinrot (Studienkreis)
  ['transparent', '#f4f2ec'], ['#7d0f2b', '#ffffff'],
  // 12: hellblaues Antiquitätenschild, 13: Buchstaben auf dem Banner
  ['#b9cfe4', '#17181c'], ['transparent', '#8d5f74'],
  // 14: dunkle Buchstaben direkt auf der Wand
  ['transparent', '#2a2726'],
  // 15: goldene Leuchtbuchstaben (Handelshof)
  ['transparent', '#9a7a35'],
  // 16: dunkle serifenlose Einzelbuchstaben (Behörden)
  ['transparent', '#23211f'],
];
const OHNE_SERIFEN = new Set([9, 16]);
/** Fraktur, wo vorhanden (Old English Text MT kommt mit Office), sonst Serifenschrift */
const FRAKTUR = '"Old English Text MT", "UnifrakturMaguntia", "Blackadder ITC", Georgia, serif';
function hash(t: string) { let h = 2166136261; for (const c of t) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }

// ---------------------------------------------------------------------------------------------------------------------------
// Hausfarben und Schriftart je Laden. Keine Logos, Zeichen oder Schriftzüge – Farbpaar, Systemschrift und schlichte Tafelform.
// ---------------------------------------------------------------------------------------------------------------------------

type Schrift = 'sans' | 'fett' | 'schmal' | 'rund' | 'modern' | 'serif' | 'klassisch' | 'schreib' | 'maschine';
/** Schriftfamilien mit Ersatz für Handys (dort gibt es meist nur Roboto und Noto) */
const SCHRIFTEN: Record<Schrift, (px: number) => string> = {
  sans: (p) => `bold ${p}px Arial, "Helvetica Neue", Roboto, sans-serif`,
  fett: (p) => `900 ${p}px "Arial Black", "Helvetica Neue", Roboto, sans-serif`,
  schmal: (p) => `bold ${p}px "Arial Narrow", "Roboto Condensed", "Helvetica Neue", Arial, sans-serif`,
  rund: (p) => `bold ${p}px "Trebuchet MS", Verdana, Roboto, sans-serif`,
  modern: (p) => `${p}px "Century Gothic", Futura, "Avenir Next", "Segoe UI", Roboto, sans-serif`,
  serif: (p) => `bold ${p}px Georgia, "Noto Serif", serif`,
  klassisch: (p) => `${p}px "Palatino Linotype", Palatino, "Book Antiqua", "Noto Serif", Georgia, serif`,
  schreib: (p) => `bold ${p}px "Segoe Script", "Snell Roundhand", "Dancing Script", cursive`,
  maschine: (p) => `bold ${p}px "Courier New", "Droid Sans Mono", monospace`,
};
export interface Hausstil {
  /** Grund, Schrift, Zierfarbe */
  g: string; s: string; z?: string;
  k: Schrift;
  /** Großbuchstaben */
  gross?: boolean;
  /** Tafelform: Rahmenlinie, glatt, Farbstreifen unten, Farbbalken links */
  form?: 'rahmen' | 'glatt' | 'streifen' | 'balken';
}
const h = (g: string, s: string, k: Schrift, form: Hausstil['form'] = 'glatt', z?: string, gross = false): Hausstil => ({ g, s, k, form, z, gross });
/** Ketten und bekannte Häuser: Hausfarbe aus dem Straßenbild (Farbton ungefähr) */
export const KETTEN: [RegExp, Hausstil][] = [
  [/^vodafone/i, h('#d3090f', '#ffffff', 'sans')],
  [/^o2$/i, h('#0b1f63', '#ffffff', 'rund')],
  [/^(freenet|mobilcom)/i, h('#4c8a10', '#ffffff', 'rund')],
  [/^subway/i, h('#0a6b3b', '#ffd23a', 'fett', 'glatt')],
  [/^deutsche post/i, h('#f7c600', '#1b1b1b', 'sans')],
  [/^(rewe|nahkauf)/i, h('#c4101c', '#ffffff', 'fett')],
  [/^aldi/i, h('#12245c', '#ffffff', 'fett', 'streifen', '#e2571c', true)],
  [/^dm$/i, h('#f3f2ee', '#1d2f7a', 'fett', 'streifen', '#d3202f')],
  [/^rossmann/i, h('#c8102e', '#ffffff', 'serif')],
  [/^douglas/i, h('#101010', '#f3f0e8', 'modern', 'glatt', undefined, true)],
  [/^(thalia|sb-cafe thalia)/i, h('#0f5a3c', '#ffffff', 'serif')],
  [/^hugendubel/i, h('#a3142a', '#ffffff', 'sans')],
  [/^h&m/i, h('#f1efea', '#c8102e', 'schmal')],
  [/^fielmann/i, h('#0c4a35', '#ffffff', 'serif')],
  [/^apollo/i, h('#0b3f8c', '#ffffff', 'rund')],
  [/^mister spex/i, h('#12333f', '#ffffff', 'rund')],
  [/^christ$/i, h('#5d1023', '#f1e3c4', 'klassisch', 'glatt', undefined, true)],
  [/^rituals/i, h('#2a2622', '#e9dfcb', 'klassisch', 'glatt', undefined, true)],
  [/^mcpaper/i, h('#f3c614', '#c4161c', 'fett')],
  [/^kik$/i, h('#d1121b', '#ffffff', 'fett')],
  [/^nkd$/i, h('#d1121b', '#ffffff', 'sans', 'streifen', '#f3d03a')],
  [/^deichmann/i, h('#0a6a3a', '#ffffff', 'sans', 'glatt', undefined, true)],
  [/^tamaris/i, h('#efeae2', '#7a1f3d', 'modern')],
  [/^santander/i, h('#cf0a13', '#ffffff', 'rund')],
  [/^targobank/i, h('#123a6b', '#ffffff', 'sans', 'streifen', '#c9252d')],
  [/^(volksbank|sparda)/i, h('#0c4a94', '#ffffff', 'sans', 'streifen', '#ee7d1a')],
  [/^deutsche bank/i, h('#f0efec', '#14247a', 'sans')],
  [/^sparkasse/i, h('#cf0a13', '#ffffff', 'sans')],
  [/^backwerk/i, h('#e9e1cf', '#c1271d', 'fett', 'streifen', '#c1271d')],
  [/^nordsee/i, h('#0f4c91', '#ffffff', 'fett', 'streifen', '#d3202f', true)],
  [/^domino/i, h('#0b5c94', '#ffffff', 'fett', 'balken', '#d3202f')],
  [/^woolworth/i, h('#c8102e', '#ffffff', 'fett', 'glatt', undefined, true)],
  [/^ernsting/i, h('#f0eee8', '#b5123e', 'rund')],
  [/^nanu/i, h('#e2001a', '#ffe14d', 'rund')],
  [/^blume 2000/i, h('#2f7d32', '#ffffff', 'rund')],
  [/^jack wolfskin/i, h('#141414', '#f4c414', 'fett')],
  [/^snipes/i, h('#111111', '#ffffff', 'fett', 'balken', '#ee6a1f', true)],
  [/^(vero moda|only|only & sons|zero|name it|jack jones|new yorker)$/i, h('#151515', '#f5f3ee', 'modern', 'glatt', undefined, true)],
  [/^street one/i, h('#ece8e0', '#8d1d2f', 'modern')],
  [/^(marc o'polo|betty barclay|ecco|ulla popken)/i, h('#f0ede6', '#1b1b1b', 'klassisch', 'glatt', undefined, true)],
  [/^the body shop/i, h('#17513b', '#f0ede4', 'klassisch')],
  [/^pandora/i, h('#efe9e6', '#2a2a2a', 'klassisch', 'glatt', undefined, true)],
  [/^bijou/i, h('#efe9ee', '#7b2d7c', 'modern')],
  [/^oxfam/i, h('#4f9a2a', '#ffffff', 'rund')],
  [/^swapfiets/i, h('#1377c4', '#ffffff', 'fett', 'glatt', undefined, true)],
  [/^tipico/i, h('#b5121b', '#ffffff', 'fett')],
  [/^tipwin/i, h('#1c1c1c', '#f0b51c', 'fett')],
  [/^gls$/i, h('#12266b', '#f7c91f', 'fett')],
  [/^hermes/i, h('#0b84c6', '#ffffff', 'sans')],
  [/^e\.on/i, h('#d9200f', '#ffffff', 'rund')],
  [/^l'tur/i, h('#d1006c', '#ffffff', 'rund')],
  [/^alltours/i, h('#f3c614', '#134a94', 'rund')],
  [/^db /i, h('#c4070f', '#ffffff', 'sans')],
  [/^galeria/i, h('#0c6b45', '#ffffff', 'sans')],
  [/^cinemaxx/i, h('#1b1140', '#ffffff', 'fett', 'streifen', '#d62a7a')],
  [/^burgerme/i, h('#1d1d1d', '#f28a1c', 'fett')],
  [/^vapiano/i, h('#b3121d', '#ffffff', 'modern', 'glatt', undefined, true)],
  [/^hans im glück/i, h('#3f5f3a', '#f3eeda', 'schmal', 'glatt', undefined, true)],
  [/^l'osteria/i, h('#8e1b1b', '#f7ecd2', 'klassisch', 'glatt', undefined, true)],
  [/^kamps/i, h('#b9141f', '#ffffff', 'serif')],
  [/^amplifon/i, h('#c40d2e', '#ffffff', 'rund')],
  [/^(geers|kind hörger)/i, h('#c40d1c', '#ffffff', 'sans')],
  [/^teegschwendner/i, h('#7a1220', '#f5ead0', 'serif')],
  [/^arko/i, h('#6d1a22', '#f7edd6', 'serif')],
  [/^vomfass/i, h('#4a1722', '#efe2c4', 'klassisch')],
  [/^(wolsdorff|tobacco)/i, h('#4a2413', '#e9c987', 'klassisch', 'rahmen')],
  [/^søstrene/i, h('#e9e6df', '#3b3f3a', 'klassisch')],
  [/^espresso house/i, h('#22201d', '#efe6d6', 'modern', 'glatt', undefined, true)],
  [/^dean&david/i, h('#f1efe6', '#4f7f1f', 'modern')],
  [/^leguano/i, h('#3a3a38', '#9fc53a', 'rund')],
  [/^cron & lanz/i, h('#173c2c', '#e7cf8f', 'klassisch', 'rahmen')],
];
/** sonst nach Branche, erkannt am Namen; mehrere Fassungen, der Name würfelt */
const BRANCHEN: [RegExp, Hausstil[]][] = [
  [/apotheke/i, [h('#f3f1ea', '#b80f1a', 'serif', 'streifen', '#b80f1a'), h('#a80f18', '#ffffff', 'klassisch')]],
  [/buch|antiquariat|papeterie|antiquitariat/i, [h('#16324a', '#f0e4c4', 'serif'), h('#5a1c22', '#f3e6c9', 'klassisch', 'rahmen'), h('#e9dfc6', '#2d2a24', 'maschine')]],
  [/bestattung/i, [h('#26282b', '#d8d6cf', 'klassisch')]],
  [/fris(eur|ör)|friseur|salon|hair|haar|coiff|barber|schnitt|frisur|cut\b/i, [h('#1c1c1e', '#e8c9d2', 'schreib'), h('#ece6e0', '#3a2a35', 'modern', 'glatt', undefined, true), h('#6f2147', '#ffffff', 'rund'), h('#22343c', '#cfe6e4', 'schmal', 'balken', '#c8a04a')]],
  [/döner|kebab|grill|imbiss|shawarma|falafel|efes|antalya|urfa|damas|habesha/i, [h('#b8160f', '#ffe45c', 'fett', 'streifen', '#f3f0e8'), h('#f1c21b', '#a11210', 'fett'), h('#14623a', '#ffffff', 'fett', 'streifen', '#c4161c'), h('#1a1a1a', '#ff9a2a', 'schmal', 'glatt', undefined, true)]],
  [/pizza|ristorante|trattoria|osteria|milano|rialto|locanda|roccia|salvatore|claudio|piccolo|alfredo/i, [h('#14593a', '#f6efdc', 'schreib', 'streifen', '#b8161c'), h('#7f1518', '#f7ecd0', 'klassisch', 'rahmen')]],
  [/\beis|gelat|helados/i, [h('#f3d7dc', '#8f2150', 'schreib'), h('#bfe0e2', '#1b4a66', 'rund')]],
  [/asia|viet|peking|bambus|siam|thai|ramen|hotpot|sumi|ginza|phuong|hànôi|anam|malatang|poorana/i, [h('#8f1013', '#f4d27a', 'fett'), h('#15302a', '#f1c65a', 'klassisch', 'rahmen'), h('#f0e7d3', '#a3161a', 'schmal')]],
  [/india|goa|maharadscha|madras|himalaya|singh|rani/i, [h('#b3480d', '#fff0c4', 'schreib'), h('#5a1546', '#f4c95a', 'klassisch', 'rahmen')]],
  [/bäcker|backst|conditorei|kondit|brot|torte/i, [h('#5b3517', '#f6e5bf', 'serif'), h('#efdfb8', '#6a3310', 'schreib', 'streifen', '#a8581c')]],
  [/blume|blüte|tulpe|flor|garden/i, [h('#e4ecd6', '#2d5a2a', 'schreib'), h('#2c5a35', '#f3f0dc', 'rund')]],
  [/caf[eé]|kaffee|coffee|caféte|espresso|barista|\btee|\btea|matcha/i, [h('#3b2417', '#f0dcb4', 'schreib'), h('#e8dcc4', '#4a2c18', 'klassisch', 'rahmen'), h('#21423f', '#f3e8cf', 'modern'), h('#7a3b1d', '#fff3dc', 'rund')]],
  [/pub|irish|bier|kneipe|ratskeller|wirtschaft|schänke|bismarck/i, [h('#16301f', '#e8c56a', 'klassisch', 'rahmen'), h('#2c1a10', '#eec983', 'serif', 'rahmen'), h('#6e4312', '#fbe9b8', 'serif')]],
  [/\bbar\b|lounge|club|nachti/i, [h('#17131f', '#ef4f9a', 'schreib'), h('#101820', '#5fd0dc', 'modern', 'glatt', undefined, true)]],
  [/kiosk|späti|getränke|market|markt|trink/i, [h('#e6b80f', '#1a1a1a', 'fett'), h('#0e4f9e', '#ffe867', 'fett'), h('#c2161c', '#ffffff', 'schmal', 'glatt', undefined, true)]],
  [/handy|gsm|mobile|computer|copy|druck|print/i, [h('#0f3d86', '#ffffff', 'sans', 'streifen', '#f08a1c'), h('#f0c80e', '#16161a', 'fett'), h('#1b1d22', '#57d06a', 'rund')]],
  [/schneiderei|atelier|lieblingsfaden|woll/i, [h('#e9e0d2', '#5a2340', 'schreib'), h('#304a63', '#f5efdf', 'serif')]],
  [/optik|brille/i, [h('#12454f', '#ffffff', 'modern'), h('#eceae3', '#173a63', 'rund')]],
  [/juwel|schmuck|goldschmied|uhren|gold/i, [h('#1a1a1c', '#d9b65c', 'klassisch', 'rahmen'), h('#3a1320', '#ecd49a', 'klassisch')]],
  [/rad(haus|sport)?\b|bike|velo|pedal|cycle/i, [h('#e25a12', '#ffffff', 'fett'), h('#1f4a34', '#f4e04a', 'schmal', 'balken', '#f4e04a')]],
  [/nails|beauty|kosmetik|cosmetic|parfum|wellness|sundar/i, [h('#f0dbe2', '#7d1c4c', 'schreib'), h('#8c2a63', '#ffffff', 'modern')]],
  [/tattoo|\bink\b|vintage|second/i, [h('#141414', '#e9e4d8', 'maschine'), h('#5b1a1a', '#f0dfba', 'serif', 'rahmen')]],
  [/reise|travel|traum/i, [h('#0b6fa8', '#ffffff', 'rund', 'streifen', '#f3c614'), h('#f2b90f', '#0e3f77', 'rund')]],
];
/** Rest: unauffällige Tafeln, Farbe und Schrift nach Namen gewürfelt */
const SONST: [string, string][] = [
  ['#1d3b2a', '#f1e6c8'], ['#efece2', '#1b1b1b'], ['#7a1712', '#f6efe0'], ['#16263f', '#f0d58a'], ['#2b2b2b', '#ffffff'], ['#e9dcc0', '#5a2a14'],
  ['#0f4f5a', '#ffffff'], ['#6b4a1e', '#f7e9c6'], ['#43325c', '#efe6f4'], ['#c9d6c4', '#22402c'], ['#8a3a12', '#fdebcf'], ['#dfe3e6', '#23364a'],
];
const SONST_SCHRIFT: Schrift[] = ['serif', 'sans', 'modern', 'klassisch', 'rund', 'schmal', 'schreib', 'sans'];
const SONST_FORM: NonNullable<Hausstil['form']>[] = ['rahmen', 'glatt', 'streifen', 'glatt', 'balken'];

/** Farben und Schrift eines Ladens – fest je Name, damit alle Schilder desselben Ladens zusammenpassen */
export function hausstil(t: string): Hausstil {
  for (const [r, s] of KETTEN) if (r.test(t)) return s;
  for (const [r, l] of BRANCHEN) if (r.test(t)) return l[hash(t + 'b') % l.length];
  const [g, s] = SONST[hash(t) % SONST.length];
  return { g, s, z: s, k: SONST_SCHRIFT[hash(t + 'k') % SONST_SCHRIFT.length], form: SONST_FORM[hash(t + 'r') % SONST_FORM.length], gross: hash(t + 'g') % 4 === 0 };
}

// ---------------------------------------------------------------------------------------------------------------------------
// Umbruch: lange Namen auf mehrere Zeilen statt kleiner Schrift
// ---------------------------------------------------------------------------------------------------------------------------

/** Tafelhöhe in Gestaltungseinheiten; alle Schriftgrößen unten beziehen sich darauf (0,55 m = 48) */
export const EINHEIT = 48;
/** größte Schrift bei 1, 2, 3, 4 Zeilen (Einheiten) */
const GROESSTE = [30, 21, 14.5, 11];
/** Schrift darf bis hierher schmaler laufen, bevor sie kleiner wird */
export const STAUCH = 0.82;
/** Wortfugen, an denen deutsche Zusammensetzungen getrennt werden dürfen (Trennung davor) */
const FUGE = /(?<=\p{L}{3})(?=(?:schneiderei|atelier|technik|stübchen|büro|manufaktur|ausstatter|laden|handlung|design|kosmetik|wirtschaft|kellerei|kantine|zentrum|haus|salon|werkstatt|schachtel|akustik|geräte|buch|coiffeuere|blümchen|beratung|schützen|friseur|massage)\p{Ll}*)/iu;

interface Stueck { t: string; /** ohne Leerzeichen an das vorige anschließen */ klebt: boolean; /** am Zeilenende Trennstrich nötig */ strich: boolean }
function stuecke(t: string, trennen: boolean): Stueck[] {
  const aus: Stueck[] = [];
  const worte = t.split(/\s+/).filter(Boolean);
  for (let i = 0; i < worte.length; i++) {
    let w = worte[i];
    // „&“ und „+“ gehören zum folgenden Wort, ein alleinstehender Strich oder Schrägstrich zum vorigen
    if (/^[&+]$/.test(w) && i + 1 < worte.length) w += ' ' + worte[++i];
    if (/^[–\-/]$/.test(w) && aus.length) { aus[aus.length - 1].t += ' ' + w; continue; }
    const teile = w.split(/(?<=\p{L}[-–/])(?=\p{L})/u); // vorhandener Strich im Wort: dort ohne neuen Trennstrich
    teile.forEach((q, k) => {
      const silben = trennen && q.length > 8 ? q.split(new RegExp(FUGE, 'giu')) : [q];
      silben.forEach((z, m) => aus.push({ t: z, klebt: k + m > 0, strich: m < silben.length - 1 }));
    });
  }
  return aus;
}
function zeile(s: Stueck[], a: number, b: number) {
  let t = '';
  for (let i = a; i < b; i++) t += (i > a && !s[i].klebt ? ' ' : '') + s[i].t;
  if (s[b - 1].strich) t += '-';
  return b < s.length ? t.replace(/ [–\-/]$/, '') : t; // Gedankenstrich am Zeilenende entfällt
}

export interface Satz { zeilen: string[]; /** Schriftgröße in Einheiten */ px: number }
/** Zeilen und größte Schrift, die in b Einheiten Breite passt. breite(t): Textbreite je 1 Einheit Schriftgröße.
 *  Feste Zeilen (mit \n) bleiben, sonst gewinnt die Aufteilung mit der größten Schrift; Trennen im Wort nur, wenn es deutlich hilft. */
export function umbrechen(t: string, b: number, breite: (t: string) => number): Satz {
  const passt = (zeilen: string[]) => Math.min(GROESSTE[Math.min(zeilen.length, GROESSTE.length) - 1], b / (STAUCH * Math.max(...zeilen.map(breite), 1e-6)));
  if (t.includes('\n')) { const zeilen = t.split('\n'); return { zeilen, px: passt(zeilen) }; }
  let best: Satz = { zeilen: [t], px: passt([t]) }, wert = best.px;
  for (const trennen of [false, true]) {
    const s = stuecke(t, trennen);
    if (trennen && !s.some((x) => x.strich)) break;
    const probe = (ab: number, zeilen: string[]) => {
      if (ab === s.length) {
        const px = passt(zeilen), getrennt = zeilen.some((z, i) => i < zeilen.length - 1 && z.endsWith('-') && !t.includes(z)), w = px * (getrennt ? 0.85 : 1) * (1 - 0.04 * (zeilen.length - 1));
        if (w > wert + 1e-6) { wert = w; best = { zeilen, px }; }
        return;
      }
      if (zeilen.length === GROESSTE.length) return;
      for (let e = ab + 1; e <= s.length; e++) probe(e, [...zeilen, zeile(s, ab, e)]);
    };
    if (s.length <= 9) probe(0, []);
  }
  return best;
}

// ---------------------------------------------------------------------------------------------------------------------------
// Atlas
// ---------------------------------------------------------------------------------------------------------------------------

/** Höhe der Tafel (m) */
const tafelH = (s: Schild) => s.h ?? (s.f === 9 ? 0.86 : 0.55);
/** Pixel je Meter: Nasenschilder hängen tief in der Gasse und tragen lange Namen auf 0,95 m – die bekommen am meisten */
const dichteVon = (s: Schild) => (s.f !== undefined ? Math.max(100, Math.min(140, 48 / tafelH(s))) : s.b < 1.2 ? 184 : 78);
export interface Zelle { x: number; y: number; w: number; h: number; s: Schild }
/** Platz je verschiedenes Schild (Vorder- und Rückseite eines Nasenschilds teilen sich die Zelle), Zeilen gleicher Höhe */
export function schilderAtlas(liste: Schild[]): { breite: number; hoehe: number; zellen: Zelle[]; zelleVon: number[] } {
  const LUFT = 4, je = new Map<string, number>(), zellen: Zelle[] = [];
  const zelleVon = liste.map((s) => {
    const key = `${s.t}|${s.b.toFixed(2)}|${tafelH(s)}|${s.f}`;
    let n = je.get(key);
    if (n === undefined) { n = zellen.length; je.set(key, n); const d = dichteVon(s); zellen.push({ x: 0, y: 0, w: Math.max(8, Math.round(s.b * d)), h: Math.max(8, Math.round(tafelH(s) * d)), s }); }
    return n;
  });
  const flaeche = zellen.reduce((a, z) => a + (z.w + LUFT) * (z.h + LUFT), 0);
  const breite = Math.max(flaeche > 1.2e6 ? 2048 : flaeche > 1.5e5 ? 1024 : 512, ...zellen.map((z) => z.w + LUFT));
  let x = 0, y = 0, hoch = 0;
  for (const z of [...zellen].sort((a, b) => b.h - a.h || b.w - a.w)) {
    if (x + z.w + LUFT > breite) { x = 0; y += hoch; hoch = 0; }
    z.x = x + LUFT / 2; z.y = y + LUFT / 2; x += z.w + LUFT; hoch = Math.max(hoch, z.h + LUFT);
  }
  return { breite, hoehe: y + hoch, zellen, zelleVon };
}

const breiten = new Map<string, number>();
/** Textbreite je Pixel Schriftgröße, einmal in 100 px gemessen und gemerkt (jede neue Schriftgröße kostet beim Messen rund 1 ms) */
function messer(g: CanvasRenderingContext2D, font: (px: number) => string) {
  const f = font(100);
  return (t: string) => {
    const key = `${f}|${t}`;
    let b = breiten.get(key);
    if (b === undefined) { g.font = f; b = g.measureText(t).width / 100; breiten.set(key, b); }
    return b;
  };
}

/** ein Schild in seine Zelle malen */
function malen(g: CanvasRenderingContext2D, z: Zelle) {
  const s = z.s, m = z.h / EINHEIT, B = z.w / m, H = EINHEIT;
  g.save(); g.setTransform(m, 0, 0, m, z.x, z.y);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  let font: (px: number) => string, satz: Satz, farbe: string, mitteX = B / 2, mitteY = H / 2 + 1, platz: number;
  const rand = 2 / m; // Grund bis in die Lücke zum Nachbarn, damit ferne Mipmaps keinen fremden Rand ziehen
  if (s.f !== undefined) {
    // festes Farbpaar (nach Foto gebaute Schilder): Zeilen wie angegeben
    const [bg, fg] = FARBEN[s.f]; farbe = fg;
    if (bg !== 'transparent') { g.fillStyle = bg; g.fillRect(-rand, -rand, B + 2 * rand, H + 2 * rand); }
    font = s.f === 8 ? (p) => `${p}px ${FRAKTUR}` : OHNE_SERIFEN.has(s.f) ? SCHRIFTEN.sans : SCHRIFTEN.serif;
    platz = B - (s.f === 8 ? 2 : s.h ? 6 : 16); // Wirtshausschild: Schrift bis an den Rand der (größeren) Scheibe
    const zeilen = s.t.split('\n'), messen = messer(g, font);
    // DB-Schild: große Blockschrift, Fläche 0,86 m hoch (Foto bahnhof_front.jpg)
    const groesste = s.f === 9 ? 40 : (zeilen.length > 1 ? 21 : 30) + (s.f === 8 ? 3 : 0);
    satz = { zeilen, px: Math.min(groesste, platz / Math.max(...zeilen.map(messen))) };
  } else {
    const st = hausstil(s.t), zier = st.z ?? st.s; farbe = st.s;
    g.fillStyle = st.g; g.fillRect(-rand, -rand, B + 2 * rand, H + 2 * rand);
    platz = B - (B > 140 ? 18 : 7);
    if (st.form === 'rahmen') { g.strokeStyle = zier; g.globalAlpha = 0.55; g.lineWidth = 1.4; g.strokeRect(2.2, 2.2, B - 4.4, H - 4.4); g.globalAlpha = 1; platz -= 3; }
    if (st.form === 'streifen') { g.fillStyle = zier; g.fillRect(-rand, H - 3.2, B + 2 * rand, 3.2 + rand); mitteY -= 1.8; }
    if (st.form === 'balken') { g.fillStyle = zier; g.fillRect(-rand, -rand, 4 + rand, H + 2 * rand); mitteX += 2; platz -= 4; }
    font = SCHRIFTEN[st.k];
    satz = umbrechen(st.gross ? s.t.toUpperCase() : s.t, platz, messer(g, font));
  }
  g.fillStyle = farbe; g.font = font(satz.px);
  const messen = messer(g, font); g.font = font(satz.px);
  const breit = satz.zeilen.map((t) => messen(t) * satz.px); g.font = font(satz.px);
  satz.zeilen.forEach((t, k) => {
    const y = mitteY + (k - (satz.zeilen.length - 1) / 2) * satz.px * (satz.zeilen.length > 2 ? 1.02 : 0.97), q = Math.min(1, platz / breit[k]);
    g.save(); g.translate(mitteX, y); g.scale(q, 1); g.fillText(t, 0, 0); g.restore();
  });
  g.restore();
}

/** Mesh für alle Schilder einer Kachel, oder null */
export function schilderMesh(name: string): THREE.Mesh | null {
  const liste = jeKachel?.get(name);
  if (!liste || !liste.length) return null;
  const atlas = schilderAtlas(liste);
  const c = document.createElement('canvas'); c.width = atlas.breite; c.height = atlas.hoehe;
  const g = c.getContext('2d')!;
  for (const z of atlas.zellen) malen(g, z);
  const pos: number[] = [], uv: number[] = [], nor: number[] = [], idx: number[] = [];
  liste.forEach((s, n) => {
    const z = atlas.zellen[atlas.zelleVon[n]];
    // Quad: von außen gesehen links → rechts entlang (ux, uy)
    const h = tafelH(s), x0 = s.x - s.ux * s.b / 2, y0 = s.y - s.uy * s.b / 2, x1 = s.x + s.ux * s.b / 2, y1 = s.y + s.uy * s.b / 2;
    const b = pos.length / 3;
    pos.push(x0, s.z, -y0, x1, s.z, -y1, x1, s.z + h, -y1, x0, s.z + h, -y0);
    const u0 = z.x / c.width, u1 = (z.x + z.w) / c.width, v0 = 1 - (z.y + z.h) / c.height, v1 = 1 - z.y / c.height;
    uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
    const nx = s.uy, ny = -s.ux; // nach außen
    for (let q = 0; q < 4; q++) nor.push(nx, 0, -ny);
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  });
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeBoundingSphere();
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.6, alphaTest: 0.4 }));
  m.name = 'schilder';
  return m;
}
