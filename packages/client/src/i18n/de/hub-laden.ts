import type { Woerterbuch } from '../woerterbuch';

/** Deutsche Texte, Bereich „hub-laden": Kaufrückfrage und Fehlbeträge (ShopNeu.tsx). Präfix „laden.", weil „shop." schon die Warennamen in ware.ts sind. */
export default {
  'laden.kauf.label': 'Kauf bestätigen',
  'laden.kauf.muenzenZahlen': '{n} Münzen zahlen',
  'laden.kauf.edelsteineZahlen': '{n} Edelsteine zahlen',
  'laden.spaeter': 'Später',
  'laden.fehltMuenzen': 'Dafür fehlen dir Münzen.',
  'laden.fehltEdelsteine': 'Dafür fehlen dir Edelsteine.',
} satisfies Woerterbuch;
