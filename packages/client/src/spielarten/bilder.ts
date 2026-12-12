/**
 * Die Bilder der Spielart-Karten — WELCHE es gibt und wo sie liegen.
 *
 * Eine Liste und keine Vermutung (wie `figuren3d/grafik-neu.ts`): CLAUDE.md
 * verbietet ein `<img>` auf eine Datei, die es noch nicht gibt. Die Bilder
 * entstehen in einer eigenen Strecke (codex, 256 × 256, freigestellt) und
 * kommen Stueck fuer Stueck unter `public/hub/spielarten/<spiel>-<id>.webp`.
 * Wer eine Datei ablegt, traegt sie HIER ein; fehlt sie hier, zeichnet die
 * Karte das Banner des Spiels (`bannerFuer`).
 *
 * `<spiel>` ist der Name in der Oberflaeche, nicht die Kennung des Servers:
 * Zauberer heisst `wizard`, Poker `easypoker` — die Dateien heissen wie das
 * Spiel, das man sieht. `BILD_NAME` uebersetzt.
 *
 * Farbduell (Vorschaubrett) und Golf (Bahnminiatur) bekommen keine Bilder:
 * Ihre Karte zeigt das echte Spielfeld, gezeichnet aus dem Regelsatz.
 */

/** Wurzel aller Spielart-Bilder, relativ zur Seite. */
export const SPIELART_BILD_WURZEL = '/hub/spielarten';

/** Dateiname-Vorsilbe je Spielkennung, wo sie von der Kennung abweicht. */
const BILD_NAME: Readonly<Record<string, string>> = {
  wizard: 'zauberer',
  easypoker: 'poker',
};

/**
 * Die Dateien, die schon unter `public/hub/spielarten/` liegen — ohne Endung.
 * Gepflegt von der Bildstrecke; die Probe `bilder.test.ts` haelt die Liste
 * gegen den Ordner.
 */
export const SPIELART_BILDER_VORHANDEN: ReadonlySet<string> = new Set<string>([
  // 28.11.2026: alle 25 bestellten, 256 × 256, zusammen 672 kB. 06.12.2026:
  // eiland-nebel entfernt — die Spielart gibt es nicht mehr (Original im Archiv).
  'doppelkopf-anfaenger',
  'doppelkopf-normal',
  'doppelkopf-standard',
  'doppelkopf-hart',
  'skat-normal',
  'skat-klassisch',
  'skat-hart',
  'zauberer-normal',
  'zauberer-profi',
  'zauberer-chaos',
  'cambio-normal',
  'cambio-hart',
  'poker-locker',
  'poker-abend',
  'poker-hoch',
  'eiland-klar',
  'brochess-bullet',
  'brochess-blitz',
  'brochess-schnell',
  'brochess-spezial',
  'partykiste-turnier',
  'partykiste-eskalation',
  'partykiste-themenabend',
  'partykiste-team',
  // 06.12.2026: Kartrennen-Strecken, gemalte Symbole wie die übrigen Spielarten (ChatGPT über codex exec,
  // Originale: entwuerfe/kartrennen/spielarten/chatgpt). Die ersten Spielausschnitte passten nicht zum Rest.
  'kart-zufall',
  'kart-burghof',
  'kart-wolkeninsel',
  // 07.12.2026: Piratenbucht, im selben Stil gemalt (Original: entwuerfe/kartrennen/roh/spielart-piratenbucht.png).
  'kart-piratenbucht',
  // 07.12.2026: Bergwerk, ebenso (Original: entwuerfe/kartrennen/roh/spielart-bergwerk.png).
  'kart-bergwerk',
  'kart-burgnacht',
  'kart-cup-bro',
  // 08.12.2026: Sofies Bauernhof, im selben Stil gemalt (Original: entwuerfe/kartrennen/roh/spielart-sofie2.png, Ferkel statt Fußballtor).
  'kart-sofie',
  // 09.12.2026: Weihnachtsmarkt (Cup 2), im selben Stil gemalt (Original: entwuerfe/kartrennen/roh/markt-spielart.png).
  'kart-weihnachtsmarkt',
  // 09.12.2026: Stern-Cup, Geschwister des Bro-Cup-Wappens (Original: entwuerfe/kartrennen/roh/cup-stern.png).
  'kart-cup-stern',
  // 12.12.2026: Zufallscup, das Bro-Cup-Wappen in Lila mit dem Fragewürfel aus „Zufall“ — abgeleitet, nicht neu gemalt.
  'kart-cup-zufall',
  // 09.12.2026: Eisberg-Gletscher (dritte Strecke im Stern-Cup), im selben Stil gemalt
  // (Original: entwuerfe/kartrennen/roh/eis/eis-spielart.png).
  'kart-eisberg',
  // 09.12.2026: Göttingen (vierte Strecke im Stern-Cup), Gänseliesel am Markt im selben Stil (Original: entwuerfe/kartrennen/goettingen/bild/spielart.png).
  'kart-goettingen',
]);

/** Das Bild einer Spielart, oder null — dann zeichnet die Karte das Banner. */
export function spielartBild(gameId: string, spielartId: string): string | null {
  // Poker „5 Karten“ (04.12.2026) hat noch keine eigenen Bilder: Der Einsatz
  // ist derselbe wie bei Hold'em, also zeigt die Karte dessen Bild.
  // Nebelschach und Secret Dame (05.12.2026) zeigen das Bild von „Spezial“, bis eigene kommen.
  const id =
    gameId === 'easypoker'
      ? spielartId.replace(/^(fuenf|blackjack|ghost|shuffle)-/, '')
      : gameId === 'brochess' && (spielartId === 'nebel' || spielartId === 'secretdame')
        ? 'spezial'
        : gameId === 'brochess' && spielartId === 'fuenf'
          ? 'blitz' // 5 Minuten (06.12.2026) zeigt das Blitz-Bild, bis ein eigenes kommt.
        : spielartId;
  const name = `${BILD_NAME[gameId] ?? gameId}-${id}`;
  return SPIELART_BILDER_VORHANDEN.has(name) ? `${SPIELART_BILD_WURZEL}/${name}.webp` : null;
}
