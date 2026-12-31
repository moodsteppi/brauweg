import type { Woerterbuch } from '../woerterbuch';

/** Englische Texte, Bereich „hub-laden": Kaufrückfrage und Fehlbeträge (ShopNeu.tsx). Präfix „laden.", weil „shop." schon die Warennamen in ware.ts sind. Gegenstück zu `de/hub-laden.ts`. */
export default {
  'laden.kauf.label': 'Confirm purchase',
  'laden.kauf.muenzenZahlen': 'Pay {n} coins',
  'laden.kauf.edelsteineZahlen': 'Pay {n} gems',
  'laden.spaeter': 'Later',
  'laden.fehltMuenzen': 'You don\'t have enough coins.',
  'laden.fehltEdelsteine': 'You don\'t have enough gems.',
} satisfies Woerterbuch;
