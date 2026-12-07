/**
 * Anstand bei frei gewaehlten Namen (Robin, 06.12.2026).
 *
 * Auf staging stand an dem Abend ein Gast mit dem N-Wort als Anzeigenamen in
 * Toms Club — nichts hatte ihn aufgehalten. Auf der Produktion stuende so ein
 * Name in Bestenlisten, Clubs und der Online-Suche, und Apple verlangt fuer
 * Inhalte von Nutzern einen Filter (Richtlinie 1.2).
 *
 * Geprueft wird ueberall, wo jemand einen Namen frei eintippt: Registrierung,
 * Gast, Erstanmeldung mit Apple/Google, Clubname und Club-Motto. Ein
 * Anbieter-VORSCHLAG (Vorname aus dem Apple-Profil) faellt still auf
 * „Spieler" zurueck, statt eine Anmeldung scheitern zu lassen, die der Nutzer
 * gar nicht formuliert hat.
 *
 * Wie: Der Text wird auf Buchstaben eingedampft — klein, ohne Akzente,
 * Leetspeak und kyrillische Doppelgaenger zurueck in lateinische Buchstaben,
 * Wiederholungen zusammengezogen („Niiigga" = „Niga"), Trennzeichen raus
 * („N.i.g.g.a" = „niga"). Danach zwei Listen:
 *
 *   TEIL  — Woerter, die auch MITTEN in einem Namen nicht vorkommen sollen
 *           („xXHitlerXx"). Nur lange, eindeutige Stuecke, sonst trifft es
 *           harmlose Namen (deshalb steht „sex" nicht hier: Essex).
 *   WORT  — kurze Woerter, die nur als ganzes Wort zaehlen („Nazi" ja,
 *           „Nazira" nein; „Rape" ja, „Grape" nein).
 *
 * Die Listen sind bewusst nicht vollstaendig — sie fangen das Grobe ab, und
 * fuer den Rest gibt es Melden (melden-routen.ts). Wer ergaenzt: das Wort so
 * eintragen, wie man es schreibt; es laeuft durch dieselbe Aufbereitung.
 */

const LEET: Record<string, string> = {
  '0': 'o',
  '1': 'i',
  '!': 'i',
  '|': 'i',
  '3': 'e',
  '€': 'e',
  '4': 'a',
  '@': 'a',
  '5': 's',
  $: 's',
  '7': 't',
  '8': 'b',
  '9': 'g',
  // Kyrillische Buchstaben, die wie lateinische aussehen — der klassische Trick.
  а: 'a',
  е: 'e',
  о: 'o',
  р: 'p',
  с: 'c',
  х: 'x',
  у: 'y',
  і: 'i',
  к: 'k',
  н: 'h',
  т: 't',
  м: 'm',
  в: 'b',
  // Nach Klang: „нигга" liest jeder als das Wort.
  и: 'i',
  г: 'g',
};

/** Klein, ohne Akzente, Leetspeak aufgeloest — Trennzeichen bleiben noch stehen. */
function vorbereiten(text: string): string {
  const klein = text.toLowerCase().replace(/ß/g, 'ss');
  let aus = '';
  for (const zeichen of klein.normalize('NFKD').replace(/\p{M}/gu, '')) aus += LEET[zeichen] ?? zeichen;
  return aus;
}

/** Nur noch Buchstaben a–z, Wiederholungen zusammengezogen. */
function eindampfen(text: string): string {
  return text.replace(/[^a-z]/g, '').replace(/(.)\1+/g, '$1');
}

const TEIL_ROH = [
  // Rassismus
  'nigger', 'nigga', 'niggah', 'nigr', 'neger', 'kanake', 'zigeuner', 'kanacke',
  // NS
  'hitler', 'siegheil', 'heilhitler', 'nsdap', 'auschwitz', 'holocaust', 'judensau', 'reichsfuehrer',
  // Beleidigungen
  'hurensohn', 'fotze', 'wichser', 'arschloch', 'missgeburt', 'schwuchtel', 'spasti', 'kinderficker',
  'vergewaltig', 'motherfucker', 'fuck', 'cunt', 'faggot', 'retard', 'whore', 'bitch', 'slut',
  // Sexuelles
  'porno', 'titten', 'pedophil', 'paedophil', 'penis', 'vagina',
];

const WORT_ROH = ['nazi', 'nazis', 'fick', 'ficken', 'hure', 'spast', 'fag', 'rape', 'sex', 'kkk', 'nig', 'niga', 'pedo', 'porn', 'cum', 'dick'];

/** Ganze Namen, die eine TEIL-Regel faelschlich traefe („Niger" = eingedampft „nigger"). */
const AUSNAHMEN_ROH = ['niger'];
/** Harmlose Stuecke, die vor der TEIL-Pruefung herausfallen (das Scunthorpe-Problem). */
const HARMLOS_ROH = ['nigeria', 'scunthorpe'];

const TEIL = TEIL_ROH.map((w) => eindampfen(vorbereiten(w)));
const WORT = new Set(WORT_ROH.map((w) => eindampfen(vorbereiten(w))));
const AUSNAHMEN = new Set(AUSNAHMEN_ROH.map((w) => eindampfen(vorbereiten(w))));
const HARMLOS = HARMLOS_ROH.map((w) => eindampfen(vorbereiten(w)));

/**
 * true, wenn der Text ein Wort aus den Listen enthaelt. Reine Funktion —
 * keine Datenbank, damit sie ueberall gleich urteilt.
 */
export function istAnstoessig(text: string): boolean {
  const vorbereitet = vorbereiten(text);
  const ganz = eindampfen(vorbereitet);
  if (ganz.length === 0) return false;
  const ohneHarmloses = HARMLOS.reduce((rest, w) => rest.split(w).join(' '), ganz);
  if (TEIL.some((w) => ohneHarmloses.includes(w)) && !AUSNAHMEN.has(ganz)) return true;
  // Ganze Woerter: einzeln nach Trennzeichen und als Ganzes („f a g" = „fag").
  const woerter = vorbereitet
    .split(/[^a-z]+/)
    .map(eindampfen)
    .filter((w) => w.length > 0);
  return WORT.has(ganz) || woerter.some((w) => WORT.has(w));
}
