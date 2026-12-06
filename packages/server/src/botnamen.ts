/**
 * Namen für Bots am Tisch (Robin, 04.12.2026): Statt „Bot 1, 2, 3“ heißt ein
 * Bot wie ein Mensch, damit sich eine Runde nicht anfühlt, als spiele man die
 * ganze Zeit gegen Maschinen. Die Bots spielen ohnehin auf der starken Stufe
 * (`vorgabeBotStufe` in tables/service.ts), also wie gute Spieler.
 *
 * Der Name hängt nur an Tisch und Platz: Jedes Gerät am Tisch sieht für
 * denselben Bot denselben Namen, und er bleibt über Neuladen und
 * Wiederverbinden gleich, ohne dass er irgendwo gespeichert werden muss.
 * `isBot` bleibt am Sitz unverändert. Was ein Bildschirm daraus macht
 * (Abzeichen, Entfernen-Knopf), entscheidet weiter dieses Merkmal, nicht der
 * Name.
 *
 * Seit dem 05.12.2026 sind es Benutzernamen und keine Vornamen mehr (Robin:
 * „mach da mal mehr wirklich Usernames raus, damit es nicht so sus ist").
 * Vier Leute namens Linda, Erik und Doris an einem Tisch sahen genau nach
 * dem aus, was sie waren. Die Liste mischt deshalb wie echte Konten: klein
 * geschrieben, mit Zahl, Punkt oder Unterstrich, Spitznamen und Wörter.
 * Höchstens 12 Zeichen, damit sie in die Namensschilder passen. Keine echten
 * Prominenten, keine bekannten Figuren und keine Namen aus dem Team, damit
 * niemand glaubt, ein Kollege sitze mit am Tisch.
 */

export const BOTNAMEN: readonly string[] = [
  'kartenhai', 'Schnitzel99', 'mxrie', 'tobi_zockt', 'Kekskrümel', 'nachteule', 'jxnas',
  'Fabi1909', 'xMiaX', 'sunny.l', 'derbaer', 'Hasenfuss', 'Krabbe23', 'ninja_paula', 'joshixd',
  'Brezelbub', 'lilli.k', 'Wolke7', 'mo_rtz', 'Pixelpanda', 'Seppl04', 'Taco_Tim', 'eisfee',
  'Grummel', 'Nudelholz', 'flinkefinn', 'JayJay92', 'Kaffeetante', 'smilla', 'Blitzbirne',
  'leo_hb', 'Muffinmann', 'zockerjule', 'Rabauke', 'Knuddelbär', 'sven.o', 'GoldGans', 'Fuchsbau',
  'lara2k', 'Spätzle', 'nordlicht', 'MrMoe', 'kiwi_kai', 'Sternchen', 'hansdampf', 'Waldmeister',
  'emmi_b', 'Zwiebel88', 'Funkelstern', 'dachs_dani', 'Keksdose', 'mats.ok', 'Schoko_Lina',
  'Bergziege', 'turbotorsten', 'Holzwurm', 'paulinchen', 'Igelchen', 'Ostfriese', 'Glückspilz',
  'GG_Gerd', 'afk_anna', 'lowkey_leni', 'Brotbox', 'Sockenschuss', 'Tischkante', 'Pommesgabel',
  'Seeigel', 'ShadowFox', 'xXDracheXx', 'Gamer2010', 'nici.w', 'Lumpi', 'Knolle', 'Schlafmütze',
  'Wusel', 'Toastbrot', 'der_juli', 'Mausezahn', 'henni_k', 'Ackerkönig', 'Quarki', 'Kipferl',
  'elfi_b', 'Rotkehlchen', 'Baggerfahrer', 'lukas_lgnd', 'SuperSandra', 'Tollpatsch', 'neo_92',
  'Frostbeule', 'marlex', 'Kuschelkatz', 'Wildfang', 'jojo.mp3', 'Bratwurst_B', 'Pustekuchen',
  'Wetterhexe', 'timbo', 'fluffy_fee', 'Hafermilch', 'ricky_r', 'Gummibär', 'Kometenkind',
  'nala_x', 'Schneckerl', 'Sandkorn', 'Polarfuchs', 'mika.zockt', 'Lakritz', 'Matjes',
  'Schlitzohr', 'Herzbube', 'Pikdame', 'Kreuzbube', 'Stichkönig', 'Trumpfass', 'Joker_J',
  'SkatSusi', 'Mischmeister', 'Hosenmatz', 'Rennmaus', 'Blaubeere', 'Zitrone', 'Kurbel',
  'Dino_Dirk', 'Speedy_S', 'Wirbelwind', 'Morgenmuffel', 'Kichererbse', 'Sonnenkind', 'Spassvogel',
  'Plüschi', 'Glitzer_Gabi', 'Socke77', 'Kröte', 'Nebelkrähe', 'Krawallo', 'Zuckerfee',
  'Murmeltier', 'Tintenklecks', 'Bauklotz', 'Eichhörnchen', 'Pfeffernuss', 'Lebkuchen_L',
  'Schneeflocke', 'Kaminfeuer', 'Bratapfel', 'Nordwind', 'Kompass_K',
];

/** Kleiner, stabiler Streuwert aus der Tisch-Kennung (FNV-1a). */
function streuwert(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * Namen für die Bot-Plätze eines Tisches, je Platz.
 *
 * Ein Tisch bekommt einen Startpunkt in der Liste und einen Schritt, beides
 * aus seiner Kennung. So sitzen an zwei Tischen selten dieselben Namen
 * nebeneinander, und an einem Tisch heißt nie ein Bot wie ein anderer oder
 * wie ein Mensch, der schon dort sitzt (ohne Rücksicht auf Groß/Klein).
 */
export function botNamenFuer(
  tischId: string,
  botPlaetze: readonly number[],
  belegteNamen: readonly string[],
): Map<number, string> {
  const n = BOTNAMEN.length;
  const h = streuwert(tischId);
  const start = h % n;
  // Ein Schritt, der zur Listenlänge teilerfremd ist, besucht jeden Namen
  // genau einmal, bevor er sich wiederholt.
  const schritte = [7, 11, 13, 17, 19, 23, 29, 31].filter((s) => n % s !== 0);
  const schritt = schritte[(h >>> 8) % schritte.length] ?? 1;

  const vergeben = new Set(belegteNamen.map((name) => name.toLocaleLowerCase('de')));
  const namen = new Map<number, string>();
  let i = 0;
  for (const platz of [...botPlaetze].sort((a, b) => a - b)) {
    let name: string | undefined;
    for (let versuch = 0; versuch < n; versuch += 1) {
      const kandidat = BOTNAMEN[(start + (i + versuch) * schritt) % n]!;
      if (!vergeben.has(kandidat.toLocaleLowerCase('de'))) {
        name = kandidat;
        i += versuch + 1;
        break;
      }
    }
    if (name === undefined) continue;
    vergeben.add(name.toLocaleLowerCase('de'));
    namen.set(platz, name);
  }
  return namen;
}
