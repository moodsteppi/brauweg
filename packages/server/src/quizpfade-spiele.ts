/**
 * Tutorials über Nacht (Robin, 06.12.2026): Quizpfade für Spiele, deren
 * Lektionen nicht im Modul stehen. Gebaut wie Bauernskat und Poker
 * (`quizpfade.ts`): Erklärung, dann Fragen mit drei Antworten, die letzte
 * Lektion ist das Abschlussquiz.
 *
 * Jede Zahl hier ist aus dem Code des Spiels gelesen, nicht aus allgemein
 * bekannten Regeln — wer eine Regel im Modul ändert, prüft die Frage dazu
 * (Zauberer: game-wizard/src/scoring.ts, trick.ts, round.ts; Cambio:
 * game-cambio/src/cards.ts, scoring.ts, ruleset.ts).
 *
 * Zauberer- und Cambio-Karten kann der Lerntisch nicht zeichnen (er kennt nur
 * das 32er-Blatt), darum stehen sie als Zeichenzeile (`zeichen`) da.
 */

import { type Schritt, frage, kapitel, karten, legen, quizpfad } from './quizpfade.js';

/** Dieselbe Frage mit Karten aus dem 32er-Blatt zur Anschauung (Mau-Mau, Schwimmen). */
function karte(schritt: Schritt, ...werte: string[]): Schritt {
  return { ...schritt, karten: karten(...werte) } as Schritt;
}

/** Eine Frage ohne Lernkarten, wahlweise mit einer Zeile großer Zeichen. */
function q(titel: string, text: string, antworten: string[], richtig: number, hinweis: string, merke: string, zeichen?: string): Schritt {
  const schritt: Schritt = frage(titel, text, antworten, richtig, hinweis, merke);
  return zeichen ? { ...schritt, zeichen } : schritt;
}

/** Eine Erklärung mitten in der Lektion. */
function e(titel: string, text: string, zeichen?: string, bild?: string): Schritt {
  return { art: 'erklaerung', titel, text, ...(zeichen ? { zeichen } : {}), ...(bild ? { bild } : {}) };
}

// ---------------------------------------------------------------------------
// Zauberer (game-wizard)
// ---------------------------------------------------------------------------

export const wizard = quizpfad(
  kapitel('blatt', 'Das Blatt', '60 Karten, Zauberer und Narren',
    { text: 'Zauberer spielt ihr zu dritt bis zu sechst. Das Blatt hat 60 Karten: Kreuz, Pik, Herz und Karo jeweils von 1 bis 13, dazu vier Zauberer und vier Narren. In Runde 1 bekommt jeder eine Karte, in Runde 2 zwei und so weiter.', bild: '/hub/banner-zauberer.webp', zeichen: '♣️ ♠️ ♥️ ♦️ 🧙 🃏' },
    q('Runde fünf', 'Wie viele Karten bekommt jeder in der fünften Runde?', ['Eine', 'Fünf', 'Zehn'], 1, 'Die Rundennummer verrät es.', 'In Runde n hat jeder n Karten auf der Hand.'),
    q('Zauberer Nummer 4', 'Auf den Zauberern stehen die Nummern 1 bis 4. Was bedeutet die Nummer?', ['Je höher, desto stärker', 'Sie zählt als Punkte', 'Nichts, sie gehört nur zum Bild'], 2, 'Alle vier Zauberer sind gleich stark.', 'Bei Zauberern und Narren unterscheidet die Nummer nur das Bild.', '🧙1 🧙4'),
    q('Wie lange?', 'Ihr spielt zu viert eine volle Partie. Wie viele Runden sind das?', ['15', '13', '60'], 0, 'Teile die 60 Karten durch die Zahl der Spieler.', '60 ÷ 4 = 15 Runden. Zu dritt wären es 20, zu sechst 10.')),
  kapitel('trumpf', 'Der Trumpf', 'Die aufgedeckte Karte entscheidet',
    { text: 'Nach dem Geben wird die nächste Karte vom Stapel aufgedeckt. Ist es eine Farbkarte, ist ihre Farbe Trumpf. Ein Zauberer heißt: Der Geber bestimmt den Trumpf. Ein Narr heißt: Diese Runde gibt es keinen Trumpf.', zeichen: '♥️7 → ♥️ ist Trumpf' },
    q('Ein Narr liegt oben', 'Aufgedeckt wird ein Narr. Was gilt in dieser Runde?', ['Narren sind Trumpf', 'Es gibt keinen Trumpf', 'Der Geber wählt'], 1, 'Der Narr ist die schwächste Karte.', 'Bei einem aufgedeckten Narren wird ohne Trumpf gespielt.', '🃏'),
    q('Ein Zauberer liegt oben', 'Aufgedeckt wird ein Zauberer. Wer legt den Trumpf fest?', ['Der Geber', 'Wer links vom Geber sitzt', 'Niemand, es gibt keinen'], 0, 'Am Tisch steht dann „Du bestimmst den Trumpf“.', 'Der Geber sieht seine Hand und sucht sich eine Trumpffarbe aus.', '🧙'),
    q('Die letzte Runde', 'In der letzten Runde einer vollen Partie sind alle Karten verteilt. Was wird aufgedeckt?', ['Die oberste Karte des Gebers', 'Nichts, es gibt keinen Trumpf', 'Ein Zauberer'], 1, 'Es bleibt keine Karte übrig.', 'Ohne übrige Karte wird die letzte Runde ohne Trumpf gespielt.')),
  kapitel('ansagen', 'Stiche ansagen', 'Genau treffen bringt Punkte',
    { text: 'Bevor gespielt wird, sagt jeder an, wie viele Stiche er macht, von 0 bis zur Zahl seiner Karten. Wer links vom Geber sitzt, beginnt. Triffst du genau, bekommst du 20 Punkte plus 10 je Stich. Liegst du daneben, verlierst du 10 Punkte je Stich Abstand.', zeichen: '🎯 20 + 10 × Stiche' },
    q('Getroffen', 'Du sagst 2 an und machst genau 2 Stiche. Wie viele Punkte bekommst du?', ['20', '40', '22'], 1, '20 für das Treffen, dazu 10 je Stich.', '20 + 2 × 10 = 40 Punkte.'),
    q('Daneben', 'Du sagst 1 an, machst aber 3 Stiche. Was bekommst du?', ['−20 Punkte', '+30 Punkte', '−30 Punkte'], 0, 'Zu viele Stiche sind genauso falsch wie zu wenige.', 'Zwei Stiche Abstand kosten 2 × 10 = 20 Punkte.'),
    q('Die Null', 'Du sagst 0 an und machst keinen einzigen Stich. Was bekommst du?', ['Nichts', '−10 Punkte', '20 Punkte'], 2, 'Auch eine Null ist eine Ansage.', 'Eine gehaltene Null bringt 20 Punkte, denn 0 Stiche geben keinen Zuschlag.')),
  kapitel('bedienen', 'Bedienen', 'Was du legen darfst',
    { text: 'Die erste Farbkarte im Stich bestimmt die Farbe. Hast du diese Farbe, musst du sie legen. Einen Zauberer oder Narren darfst du aber immer spielen. Trumpf musst du nie legen, auch wenn dir die Farbe fehlt.', zeichen: '♥️5 → ♥️ bedienen · 🧙 🃏 immer erlaubt' },
    q('Herz ist angespielt', 'Herz wird angespielt. Du hast Herz 4, Pik 13 und einen Narren. Was darfst du legen?', ['Nur Herz 4', 'Herz 4 oder den Narren', 'Jede Karte'], 1, 'Narren und Zauberer darf man immer spielen.', 'Pik geht nicht, solange du Herz hast. Der Narr geht immer.', '♥️4 ♠️13 🃏'),
    q('Ein Zauberer vorn', 'Der erste Spieler legt einen Zauberer. Was müssen die anderen legen?', ['Auch einen Zauberer', 'Trumpf', 'Was sie wollen'], 2, 'Ein Zauberer hat keine Farbe.', 'Liegt ein Zauberer vorn, ist nichts mehr zu bedienen.', '🧙'),
    q('Erst ein Narr', 'Ausgespielt wird ein Narr, danach legt jemand Karo 5. Welche Farbe muss jetzt bedient werden?', ['Karo', 'Keine', 'Die Trumpffarbe'], 0, 'Narren bestimmen keine Farbe.', 'Die erste Farbkarte zählt, hier also Karo.', '🃏 ♦️5')),
  kapitel('stich', 'Wer sticht?', 'Zauberer, Trumpf, Farbe, Narr',
    { text: 'Den Stich gewinnt der erste Zauberer. Liegt keiner, gewinnt der höchste Trumpf. Ohne Trumpf im Stich gewinnt die höchste Karte der ausgespielten Farbe. Liegen nur Narren, gewinnt der erste Narr. Wer den Stich gewinnt, spielt den nächsten aus.', zeichen: '🧙 > Trumpf > Farbe > 🃏' },
    q('Ein kleiner Trumpf', 'Pik ist Trumpf. Im Stich liegen Herz 12, Pik 2 und Herz 13. Welche Karte gewinnt?', ['Herz 13', 'Pik 2', 'Herz 12'], 1, 'Jeder Trumpf schlägt jede andere Farbe.', 'Die Pik 2 ist Trumpf und schlägt beide Herzen.', '♥️12 ♠️2 ♥️13'),
    q('Zwei Zauberer', 'Im Stich liegen zwei Zauberer. Wer gewinnt?', ['Wer den ersten gelegt hat', 'Wer den letzten gelegt hat', 'Keiner von beiden'], 0, 'Ohne Hausregel zählt die Reihenfolge.', 'Der erste Zauberer gewinnt. Mit der Hausregel „Der letzte sticht“ wäre es umgekehrt.', '🧙 🧙'),
    q('Nur Narren', 'Alle legen einen Narren. Wer bekommt den Stich?', ['Niemand', 'Wer den ersten Narren gelegt hat', 'Der Geber'], 1, 'Auch dieser Stich gehört jemandem.', 'Bei lauter Narren gewinnt der erste Narr.', '🃏 🃏 🃏')),
  kapitel('finale', 'Abschlussquiz', 'Hausregeln und alles zusammen',
    'Zum Schluss alles gemischt. Bei der Spielart „Profi“ gilt „Es darf nicht aufgehen“: Wer zuletzt ansagt, darf keine Zahl wählen, mit der die Summe aller Ansagen genau der Zahl der Stiche entspricht. „Chaos“ mischt „Der letzte sticht“, „Narr: Geber wählt“ und eine blinde erste Runde dazu.',
    q('Es darf nicht aufgehen', 'Runde 3, „Profi“. Vor dir wurden 1 und 1 angesagt, du sagst als Letzter an. Welche Zahl ist verboten?', ['0', '1', '3'], 1, 'Die Ansagen dürfen zusammen nicht 3 ergeben.', '1 + 1 + 1 = 3, also darfst du nicht 1 ansagen.'),
    q('Nach dem Stich', 'Du hast gerade einen Stich gewonnen. Wer spielt den nächsten Stich aus?', ['Wer links vom Geber sitzt', 'Du', 'Der Geber'], 1, 'Nur der erste Stich beginnt links vom Geber.', 'Wer den Stich gewinnt, spielt aus.'),
    q('Daneben mit Null', 'Du sagst 0 an und machst 2 Stiche. Was bekommst du?', ['−20 Punkte', '0 Punkte', '+20 Punkte'], 0, 'Zwei Stiche Abstand zur Ansage.', '2 × 10 = 20 Punkte Abzug.'),
    q('Trumpf aufgedeckt', 'Aufgedeckt ist Karo 9. Im Stich liegen Kreuz 13 (ausgespielt), Karo 1 und ein Narr. Wer gewinnt?', ['Kreuz 13', 'Der Narr', 'Karo 1'], 2, 'Karo ist Trumpf.', 'Auch die kleinste Karo schlägt als Trumpf die Kreuz 13.', '♣️13 ♦️1 🃏')),
);

// ---------------------------------------------------------------------------
// Cambio (game-cambio)
// ---------------------------------------------------------------------------

export const cambio = quizpfad(
  kapitel('ziel', 'Wenig ist gut', 'Vier verdeckte Karten, möglichst wenig Punkte',
    { text: 'Bei Cambio hat jeder vier verdeckte Karten vor sich. Am Ende zählen deren Werte, und wenig ist gut. Ass zählt 1, Zwei bis Zehn ihre Zahl, Bube 11, Dame 12, König 13. Ein roter König (Herz oder Karo) zählt sogar 0. Zu Beginn darfst du dir deine ersten zwei Karten kurz ansehen.', bild: '/hub/banner-cambio.webp', zeichen: '🂠 🂠 🂠 🂠' },
    q('Die beste Karte', 'Welche dieser Karten möchtest du am liebsten vor dir liegen haben?', ['Kreuz-König', 'Pik-Ass', 'Herz-König'], 2, 'Rote Könige sind besonders.', 'Der Herz-König zählt 0, das Pik-Ass 1, der Kreuz-König 13.', '♣️K ♠️A ♥️K'),
    q('Der Startblick', 'Wie viele deiner Karten kennst du am Anfang der Runde?', ['Zwei', 'Keine', 'Alle vier'], 0, 'Du hast 15 Sekunden zum Merken.', 'Merke dir deine ersten zwei Karten gut, die anderen zwei kennst du nicht.'),
    q('Zusammenzählen', 'Vor dir liegen Ass, Fünf, Bube und Karo-König. Wie viele Punkte sind das?', ['17', '30', '29'], 0, 'Der Karo-König ist rot.', '1 + 5 + 11 + 0 = 17.', 'A 5 B ♦️K')),
  kapitel('zug', 'Dein Zug', 'Ziehen, nehmen oder Cambio rufen',
    { text: 'Bist du dran, tust du genau eins: Du ziehst vom Nachziehstapel und behältst die Karte (dann tauschst du sie gegen eine eigene) oder wirfst sie ab. Oder du nimmst die oberste Karte vom Ablagestapel, dann musst du tauschen. Oder du rufst Cambio.', zeichen: '🂠 Nachziehstapel · Ablagestapel 🂡' },
    q('Vom Ablagestapel', 'Du nimmst die offene Karte vom Ablagestapel. Was passiert dann?', ['Du darfst sie gleich wieder abwerfen', 'Du tauschst sie gegen eine deiner Karten', 'Du nutzt ihre Fähigkeit'], 1, 'Vom Ablagestapel geht es nur im Tausch.', 'Die genommene Karte kommt in deine Reihe, eine deiner Karten geht dafür weg.'),
    q('Die alte Karte', 'Du tauschst eine gezogene Karte gegen eine deiner Karten. Wohin kommt die alte?', ['Unter den Nachziehstapel', 'Zu deinem Nachbarn', 'Offen auf den Ablagestapel'], 2, 'Alle sehen, was du abgibst.', 'Die ersetzte Karte liegt danach offen oben auf dem Ablagestapel.'),
    q('Stapel leer', 'Der Nachziehstapel ist leer. Was passiert?', ['Der Ablagestapel wird bis auf die oberste Karte neu gemischt', 'Die Runde endet sofort', 'Es wird automatisch Cambio gerufen'], 0, 'Gespielt wird weiter.', 'Die oberste Ablagekarte bleibt liegen, der Rest wird zum neuen Nachziehstapel.')),
  kapitel('faehigkeiten', 'Fähigkeiten', 'Sieben bis Bube',
    { text: 'Ziehst du vom Nachziehstapel eine Sieben bis Dame und wirfst sie gleich wieder ab, darfst du ihre Fähigkeit nutzen. 7 und 8: eine eigene Karte ansehen. 9 und 10: eine fremde Karte ansehen. Bube: zwei Plätze tauschen, ohne hinzusehen. Die Dame kommt in der nächsten Lektion.', zeichen: '7 8 👁️ · 9 10 🔍 · B 🔀' },
    q('Eine Neun', 'Du ziehst eine Neun vom Nachziehstapel und wirfst sie ab. Was darfst du?', ['Eine eigene Karte ansehen', 'Eine fremde Karte ansehen', 'Zwei Karten tauschen'], 1, '9 und 10 schauen über den Tisch.', 'Mit 9 oder 10 siehst du dir eine Karte eines Mitspielers an.', '9 🔍'),
    q('Sieben vom Ablagestapel', 'Du nimmst eine Sieben vom Ablagestapel. Welche Fähigkeit bekommst du?', ['Keine', 'Eine eigene Karte ansehen', 'Eine fremde Karte ansehen'], 0, 'Fähigkeiten gibt es nur vom Nachziehstapel.', 'Wer vom Ablagestapel nimmt, tauscht nur, ohne Fähigkeit.'),
    q('Der Bube', 'Du wirfst einen gezogenen Buben ab. Was darfst du tun?', ['Nochmal ziehen', 'Eine Karte ansehen und behalten', 'Zwei beliebige Plätze tauschen, ohne hinzusehen'], 2, 'Der Bube heißt „Blindtausch“.', 'Du darfst sogar zwei eigene oder zwei fremde Plätze tauschen.', 'B 🔀')),
  kapitel('dame', 'Die Dame', 'Ansehen und tauschen',
    { text: 'Wirfst du eine gezogene Dame ab, siehst du dir zuerst eine fremde Karte an. Danach darfst du sie tauschen, aber nur gegen deine eigene Karte auf demselben Platz. Gefällt sie dir nicht, wählst du „Nicht tauschen“.', zeichen: 'D 👁️🔀' },
    q('Welcher Platz?', 'Mit der Dame siehst du Annas dritte Karte an. Gegen welche eigene Karte kannst du sie tauschen?', ['Gegen jede', 'Nur gegen deine dritte', 'Gegen gar keine'], 1, 'Getauscht wird Platz gegen gleichen Platz.', 'Die Dame tauscht nur mit dem eigenen Platz, der dieselbe Nummer hat.'),
    q('Eine teure Karte', 'Annas Karte ist ein Kreuz-König, deine auf diesem Platz eine Zwei. Was tust du?', ['Tauschen', 'Nicht tauschen', 'Cambio rufen'], 1, 'Der Kreuz-König zählt 13.', 'Mit „Nicht tauschen“ behältst du deine billige Zwei.', '♣️K ↔ 2'),
    q('Wie lange sichtbar?', 'Wie lange bleibt eine angesehene Karte offen?', ['Drei Sekunden', 'Bis zum Rundenende', 'Bis du tauschst'], 0, 'Es ist nur ein kurzer Blick.', 'Nach drei Sekunden ist die Karte wieder verdeckt, also gut merken.')),
  kapitel('cambio', 'Cambio rufen', 'Den richtigen Moment treffen',
    { text: 'Glaubst du, die wenigsten Punkte zu haben, rufst du zu Beginn deines Zuges „Cambio“. Das ist dann dein ganzer Zug. Danach ist jeder andere noch genau einmal dran, dann werden alle Karten aufgedeckt. Hast du allein die niedrigste Summe, bekommst du 0 Punkte. Sonst bekommst du deine Summe plus 5 Strafpunkte.', zeichen: '📣 Cambio!' },
    q('Geschafft', 'Du rufst mit 6 Punkten. Am Ende hat Ole 9, Anna 14. Wie viele Punkte bekommst du?', ['0', '6', '11'], 0, 'Du hast allein die niedrigste Summe.', 'Ein gelungener Ruf bringt dir 0 Punkte.'),
    q('Gleichstand', 'Du rufst mit 6 Punkten, Ole hat am Ende auch 6. Was bekommst du?', ['0 Punkte', '11 Punkte', '6 Punkte'], 1, 'Bei Gleichstand misslingt der Ruf.', '6 + 5 Strafpunkte = 11.'),
    q('Wann rufen?', 'Wann darfst du Cambio rufen?', ['Nach dem Ziehen', 'Jederzeit, auch im Zug der anderen', 'Zu Beginn deines Zuges'], 2, 'Der Ruf ersetzt deinen Zug.', 'Rufen geht nur zu Beginn des eigenen Zuges, und nur, wenn noch niemand gerufen hat.')),
  kapitel('finale', 'Abschlussquiz', 'Alles zusammen',
    'Zum Schluss gemischt. Bei der Spielart „Hart“ kostet ein misslungener Ruf 10 Strafpunkte statt 5, und am Anfang siehst du keine Karte. Die Partie gewinnt, wer nach allen Runden die wenigsten Punkte hat.',
    q('Hart daneben', 'Spielart „Hart“: Du rufst mit 8 Punkten, Anna hat am Ende 5. Was bekommst du?', ['13', '8', '18'], 2, 'In „Hart“ gibt es 10 Strafpunkte.', '8 + 10 = 18.'),
    q('Der Sieger', 'Wer gewinnt die Partie?', ['Wer am häufigsten Cambio gerufen hat', 'Wer die wenigsten Punkte hat', 'Wer die meisten Punkte hat'], 1, 'Bei Cambio ist wenig gut.', 'Platz 1 hat am Ende die wenigsten Punkte.'),
    q('Eine Acht gezogen', 'Du ziehst eine Acht und weißt nicht, was auf deinem vierten Platz liegt. Was ist klug?', ['Abwerfen und den vierten Platz ansehen', 'Gegen Annas Karte tauschen', 'Cambio rufen'], 0, '7 und 8 zeigen dir eine eigene Karte.', 'So erfährst du, ob dein vierter Platz teuer ist.'),
    q('Rote Könige', 'Welche Karte zählt 0 Punkte?', ['Pik-König', 'Karo-König', 'Herz-Dame'], 1, 'Nur die roten Könige.', 'Herz- und Karo-König zählen 0, solange „Roter König zählt null“ an ist.')),
);

// ---------------------------------------------------------------------------
// Mau-Mau (game-maumau) — Karten aus dem 32er-Blatt, der Lerntisch zeichnet sie
// ---------------------------------------------------------------------------

export const maumau = quizpfad(
  kapitel('legen', 'Farbe oder Wert', 'Was auf den Stapel passt',
    { text: 'Mau-Mau spielt ihr zu zweit bis zu fünft mit 32 Karten, jeder bekommt fünf. Auf die offene Karte legst du eine Karte derselben Farbe oder desselben Werts. Passt nichts, ziehst du eine Karte. Wer zuerst keine Karte mehr hat, gewinnt die Runde.', bild: '/hub/bald-maumau.webp' },
    legen('Was passt?', 'Oben liegt die Herz-Neun. Welche deiner Karten darfst du legen?', 'H9', ['SK', 'S9', 'CA'], 'S9', 'Gleiche Farbe oder gleicher Wert.', 'Die Pik-Neun passt über den Wert, Herz hast du keins.'),
    q('Nichts passt', 'Keine deiner Karten passt auf den Stapel. Was tust du?', ['Du setzt eine Runde aus', 'Du ziehst eine Karte', 'Du ziehst zwei Karten'], 1, 'Ziehen ist der Ausweg.', 'Passt die gezogene Karte, darfst du sie sofort legen. Sonst sagst du „Passen“.'),
    q('Die Runde', 'Wann endet eine Runde?', ['Wenn jemand keine Karte mehr hat', 'Wenn der Stapel leer ist', 'Nach zehn Zügen'], 0, 'Der Stapel wird neu gemischt, wenn er leer ist.', 'Wer zuerst alle Karten los ist, gewinnt die Runde.')),
  kapitel('sieben', 'Die Sieben', 'Zwei ziehen oder weitergeben',
    'Legt jemand eine Sieben, muss der Nächste zwei Karten ziehen. Hat er selbst eine Sieben, darf er sie drauflegen und gibt die Strafe weiter: Dann muss der Nächste vier ziehen, und so weiter.',
    karte(q('Sieben vor dir', 'Anna legt die Kreuz-Sieben. Du hast die gezeigten Karten. Was darfst du legen?', ['Nur die Herz-Sieben', 'Das Kreuz-Ass oder die Herz-Sieben', 'Jede Karte'], 0, 'Solange die Strafe offen ist, hilft nur eine Sieben.', 'Mit der Herz-Sieben gibst du weiter, sonst ziehst du zwei.'), 'H7', 'CA', 'ST'),
    q('Zwei Siebenen', 'Vor dir wurden zwei Siebenen gelegt. Du hast keine Sieben. Wie viele Karten ziehst du?', ['Zwei', 'Vier', 'Eine'], 1, 'Jede Sieben legt zwei drauf.', '2 + 2 = 4 Karten.'),
    q('Bube gegen Sieben', 'Oben liegt eine Sieben, die Strafe ist offen. Du hast einen Buben. Darfst du ihn legen?', ['Ja, ein Bube geht immer', 'Nur, wenn er dieselbe Farbe hat', 'Nein, du musst ziehen'], 2, 'Gegen die offene Strafe hilft nur eine Sieben.', 'Bei einer offenen Sieben kannst du keinen Buben legen.')),
  kapitel('acht', 'Die Acht', 'Aussetzen',
    'Legt jemand eine Acht, setzt der Nächste aus. Zu zweit heißt das: Wer die Acht legt, ist gleich noch einmal dran.',
    q('Acht vor dir', 'Ole legt eine Acht, du bist der Nächste. Was passiert?', ['Du ziehst zwei Karten', 'Du setzt aus', 'Du musst eine Acht legen'], 1, 'Die Acht überspringt.', 'Du bist diesmal nicht dran, es geht beim Übernächsten weiter.'),
    q('Zu zweit', 'Ihr spielt zu zweit, und du legst eine Acht. Wer ist jetzt dran?', ['Dein Gegenüber', 'Niemand, die Runde endet', 'Du gleich noch einmal'], 2, 'Wer setzt aus?', 'Dein Gegenüber setzt aus, also bist du wieder dran.'),
    legen('Acht auf Karo', 'Oben liegt die Karo-Acht. Welche Karte passt?', 'D8', ['HK', 'C8', 'SA'], 'C8', 'Farbe Karo oder Wert Acht.', 'Die Kreuz-Acht passt über den Wert, und dein Nachbar setzt aus.')),
  kapitel('bube', 'Der Bube', 'Eine Farbe wünschen',
    'Den Buben darfst du auf jede Karte legen, nur nicht auf einen anderen Buben. Dann wünschst du dir eine Farbe. Der Nächste muss diese Farbe legen oder ziehen.',
    legen('Herz gewünscht', 'Ole legt den Pik-Buben und wünscht sich Herz. Welche Karte darfst du legen?', 'SJ', ['SA', 'HT', 'CJ'], 'HT', 'Nach dem Wunsch zählt nur noch die Farbe.', 'Pik passt nicht mehr, und Bube auf Bube ist ohne Hausregel nicht erlaubt.'),
    karte(q('Nur ein Bube', 'Oben liegt die Karo-Zehn. Du hast nur den Kreuz-Buben und die Pik-Sieben. Was tust du?', ['Den Buben legen und dir eine Farbe wünschen', 'Ziehen, nichts passt', 'Die Pik-Sieben legen'], 0, 'Der Bube passt fast überall.', 'Mit dem Buben bestimmst du, welche Farbe als Nächstes kommt.'), 'CJ', 'S7'),
    q('Was wünschen?', 'Du legst einen Buben und hältst danach noch Herz-Ass und Herz-Acht. Was wünschst du dir klug?', ['Pik', 'Herz', 'Kreuz'], 1, 'Wünsch dir, was du selbst hast.', 'Mit Herz kannst du beim nächsten Zug sicher legen.')),
  kapitel('punkte', 'Strafpunkte', 'Was übrig bleibt, kostet',
    'Endet die Runde, zählen die Karten, die du noch hältst, als Strafpunkte: Bube 20, Ass 11, Zehn 10, König 4, Dame 3, Neun, Acht und Sieben ihre Zahl. Wer die Runde gewinnt, bekommt 0. Am Ende der Partie liegen die wenigsten Strafpunkte vorn.',
    karte(q('Zwei Karten übrig', 'Die Runde ist vorbei, du hältst den Kreuz-Buben und die Herz-Sieben. Wie viele Strafpunkte sind das?', ['27', '17', '9'], 0, 'Der Bube ist teuer.', '20 + 7 = 27 Strafpunkte.'), 'CJ', 'H7'),
    karte(q('Zuerst loswerden', 'Welche dieser Karten wirst du am besten zuerst los?', ['Pik-Dame', 'Herz-Sieben', 'Kreuz-Bube'], 2, 'Schau auf die Strafpunkte.', 'Der Bube kostet 20, die Sieben 7, die Dame nur 3.'), 'SQ', 'H7', 'CJ'),
    q('Wer liegt vorn?', 'Wer gewinnt am Ende die Partie?', ['Wer die meisten Runden gewonnen hat', 'Wer die wenigsten Strafpunkte hat', 'Wer zuletzt Mau gesagt hat'], 1, 'Strafpunkte sind schlecht.', 'Die wenigsten Strafpunkte liegen vorn.')),
  kapitel('finale', 'Abschlussquiz', 'Hausregeln und alles zusammen',
    'Unter „Hausregeln“ kannst du mehr einschalten, zum Beispiel: Ass heißt noch einmal dran, die Neun dreht die Richtung, Acht auf Acht gibt das Aussetzen weiter, und „Mau“ musst du selbst sagen, wenn du fast keine Karten mehr hast.',
    q('Mau vergessen', 'Die Mau-Pflicht ist an. Du legst deine vorletzte Karte und vergisst „Mau“. Was passiert?', ['Nichts', 'Du verlierst die Runde', 'Du ziehst eine Strafkarte'], 2, 'Vergessen kostet.', 'Wer „Mau“ vergisst, zieht eine Strafkarte.'),
    q('Ass mit Hausregel', '„Ass: noch einmal dran“ ist an. Du legst ein Ass. Was passiert?', ['Du bist noch einmal dran', 'Der Nächste zieht eine Karte', 'Die Richtung wechselt'], 0, 'Der Name verrät es.', 'Mit dem Ass legst du gleich noch eine Karte nach.'),
    legen('Kreuz auf Kreuz', 'Oben liegt der Kreuz-König, keine Strafe ist offen. Welche Karte passt?', 'CK', ['HA', 'C9', 'SQ'], 'C9', 'Gleiche Farbe oder gleicher Wert.', 'Die Kreuz-Neun passt über die Farbe.'),
    q('Leerer Stapel', 'Der Nachziehstapel ist leer. Was passiert?', ['Die Runde endet', 'Die Ablage wird bis auf die oberste Karte neu gemischt', 'Wer dran ist, gewinnt'], 1, 'Gespielt wird weiter.', 'Die oberste Karte bleibt liegen, der Rest wird zum neuen Stapel.')),
);

// ---------------------------------------------------------------------------
// Schwimmen (game-schwimmen)
// ---------------------------------------------------------------------------

export const schwimmen = quizpfad(
  kapitel('wert', 'Was eine Hand wert ist', 'Eine Farbe zählt, 31 ist das Ziel',
    { text: 'Jeder hat drei Karten, drei liegen offen in der Mitte. Gezählt wird nur deine beste Farbe: Ass 11, Bube, Dame und König 10, die anderen ihre Zahl. Drei gleiche Werte zählen 30½. Das Höchste ist 31.', bild: '/kartentisch/schwimmen/abend-am-see.webp' },
    karte(q('Zwei Herzen', 'Was ist diese Hand wert?', ['21', '30', '9'], 0, 'Die Pik-Neun ist eine andere Farbe.', 'Herz-Ass und Herz-König: 11 + 10 = 21.'), 'HA', 'HK', 'S9'),
    karte(q('Drei Siebenen', 'Was ist diese Hand wert?', ['21', '30½', '7'], 1, 'Drei gleiche Werte sind besonders.', 'Ein Drilling zählt 30½, egal welcher Wert.'), 'H7', 'S7', 'C7'),
    karte(q('Alles Herz', 'Was ist diese Hand wert?', ['30½', '21', '31'], 2, 'Ass, König und Zehn in einer Farbe.', '11 + 10 + 10 = 31, das Höchste.'), 'HA', 'HK', 'HT')),
  kapitel('zug', 'Dein Zug', 'Tauschen, schieben oder zumachen',
    'Bist du dran, tauschst du eine Karte mit der Mitte, tauschst alle drei, schiebst (du lässt alles, wie es ist) oder machst zu (auch „Klopfen“ genannt). Schieben alle hintereinander, wird die Mitte abgeräumt und es kommen drei neue Karten.',
    karte(q('Eine fehlt', 'Du hast Kreuz-König, Kreuz-Zehn und Pik-Sieben. In der Mitte liegt ein Kreuz-Ass. Was tust du?', ['Pik-Sieben gegen Kreuz-Ass tauschen', 'Alle drei tauschen', 'Schieben'], 0, 'Du brauchst nur eine Karte.', 'Eine Karte tauschen genügt: Kreuz-Ass, König und Zehn sind 31.'), 'CK', 'CT', 'S7'),
    q('Alle schieben', 'Alle schieben hintereinander. Was passiert?', ['Die Runde ist vorbei', 'Die Mitte wird abgeräumt, drei neue Karten kommen', 'Wer zuletzt schob, verliert ein Leben'], 1, 'Niemand wollte die Mitte.', 'Die Mitte wandert weg, und drei frische Karten liegen da.'),
    q('Wie oft zumachen?', 'Wie oft kann in einer Runde zugemacht werden?', ['Beliebig oft', 'Einmal je Spieler', 'Einmal, dann nicht mehr'], 2, 'Nach dem Zumachen läuft die Runde aus.', 'Zumachen geht nur, solange noch niemand zugemacht hat.')),
  kapitel('leben', 'Leben und Schwimmen', 'Drei Leben, dann schwimmst du',
    'Jeder startet mit drei Leben. Hast du keins mehr, schwimmst du: Du bist noch dabei. Verlierst du dann noch einmal, bist du raus. Gewonnen hat, wer als Letzter im Boot ist.',
    q('Null Leben', 'Du hast kein Leben mehr. Was heißt das?', ['Du schwimmst und spielst weiter', 'Du bist sofort raus', 'Du bekommst ein Leben zurück'], 0, 'Einmal darfst du noch untergehen.', 'Mit null Leben schwimmst du. Erst der nächste Verlust wirft dich raus.'),
    q('Noch einmal verloren', 'Du schwimmst und verlierst wieder ein Leben. Was passiert?', ['Nichts', 'Du bist raus', 'Du schwimmst weiter'], 1, 'Schwimmen ist die letzte Chance.', 'Wer schwimmt und noch einmal verliert, ist raus.'),
    q('Der Sieger', 'Wer gewinnt die Partie?', ['Wer zuerst 31 hat', 'Wer die meisten Runden gewinnt', 'Wer als Letzter im Boot ist'], 2, 'Gespielt wird, bis höchstens einer übrig ist.', 'Wer zuletzt noch im Boot sitzt, gewinnt.')),
  kapitel('zumachen', 'Zumachen', 'Wer am wenigsten hat, verliert',
    'Glaubst du, eine gute Hand zu haben, machst du zu. Jeder andere ist dann noch genau einmal dran, danach wird aufgedeckt. Wer den niedrigsten Wert hat, verliert ein Leben. Hast du zugemacht und allein den niedrigsten Wert, verlierst du sogar zwei.',
    q('Aufgedeckt', 'Du machst mit 25 zu. Anna hat 28, Ole 22. Wer verliert ein Leben?', ['Du', 'Ole', 'Anna'], 1, 'Der niedrigste Wert verliert.', 'Ole hat mit 22 am wenigsten.'),
    q('Verzockt', 'Du machst mit 22 zu und hast allein den niedrigsten Wert. Wie viele Leben verlierst du?', ['Zwei', 'Eins', 'Keins'], 0, 'Wer zumacht, trägt ein Risiko.', 'Ein Zumacher, der allein verliert, verliert zwei Leben.'),
    q('Gleichstand', 'Du machst mit 22 zu, Ole hat auch 22, und das ist der niedrigste Wert. Was passiert?', ['Nur du verlierst zwei Leben', 'Niemand verliert', 'Ihr verliert beide ein Leben'], 2, 'Du bist nicht allein der Schlechteste.', 'Bei Gleichstand verliert jeder mit dem niedrigsten Wert ein Leben.')),
  kapitel('einunddreissig', '31 und drei Asse', 'Die Runde sofort beenden',
    'Hat irgendwer 31, endet die Runde sofort, und alle anderen verlieren ein Leben. Drei Asse zählen in der Vorgabe („Andere verlieren ein Leben“) genauso wie 31.',
    karte(q('Volltreffer', 'Nach deinem Tausch hältst du Herz-Ass, Herz-König und Herz-Zehn. Was passiert?', ['Die Runde endet, alle anderen verlieren ein Leben', 'Du musst noch zumachen', 'Du bekommst ein Leben dazu'], 0, '31 ist das Höchste.', 'Mit 31 endet die Runde sofort.'), 'HA', 'HK', 'HT'),
    karte(q('Drei Asse', 'Du hältst drei Asse, es gilt die Vorgabe. Was passiert?', ['Sie zählen nur 11', 'Sie zählen wie 31, alle anderen verlieren ein Leben', 'Sie zählen 30½'], 1, 'Die Vorgabe heißt „Andere verlieren ein Leben“.', 'Drei Asse beenden die Runde wie 31.'), 'HA', 'SA', 'CA'),
    q('Nicht nur du', 'Anna tauscht und hat danach 31. Was passiert?', ['Erst muss jemand zumachen', 'Nichts, es geht normal weiter', 'Die Runde endet, alle außer Anna verlieren ein Leben'], 2, 'Geprüft wird nach jedem Zug.', 'Wer 31 hat, beendet die Runde sofort.')),
  kapitel('finale', 'Abschlussquiz', 'Hausregeln und alles zusammen',
    'Zum Schluss gemischt. Unter „Bei drei Assen“ kannst du auch „Eigener Lebensverlust“ (der Besitzer verliert sofort ein Leben) oder „30½ Punkte“ wählen. Mit „Geber wählt zwischen zwei Händen“ sieht der Geber seine Hand und behält sie oder nimmt blind die drei verdeckten.',
    karte(q('Eine starke Farbe', 'Was ist diese Hand wert?', ['30', '21', '9'], 1, 'Nur Kreuz zählt zusammen.', 'Kreuz-Ass und Kreuz-König: 21. Die Karo-Neun zählt nicht mit.'), 'CA', 'CK', 'D9'),
    q('Asse als Verlust', '„Bei drei Assen: Eigener Lebensverlust“ ist an. Du hast drei Asse. Was passiert?', ['Du verlierst sofort ein Leben', 'Alle anderen verlieren eins', 'Sie zählen 31'], 0, 'Der Name sagt, wen es trifft.', 'Mit dieser Hausregel verliert der Besitzer der drei Asse ein Leben.'),
    q('Die Geberwahl', 'Mit Geberwahl gefällt dem Geber seine erste Hand nicht. Was kann er tun?', ['Neu mischen', 'Blind die drei verdeckten Karten nehmen', 'Zwei Karten tauschen'], 1, 'Er hat genau zwei Hände zur Wahl.', 'Dann liegt seine erste Hand offen in der Mitte.'),
    q('Zumachen mit 30', 'Du hast 30 und machst zu. Die anderen haben 21 und 26. Wer verliert?', ['Du', 'Wer 26 hat', 'Wer 21 hat'], 2, 'Der niedrigste Wert verliert.', '21 ist am wenigsten, dein Zumachen hat sich gelohnt.')),
);

// ---------------------------------------------------------------------------
// Golf (das neue 3D-Golf, game-golf + client/minispiele/golf/neu)
// ---------------------------------------------------------------------------

export const golf = quizpfad(
  kapitel('schlagen', 'Zielen und schlagen', 'Ziehen, ausholen, loslassen',
    { text: 'Leg den Finger auf die Bahn. Seitlich ziehen dreht die Richtung, nach unten ziehen holt aus, Loslassen schlägt. Punkte auf dem Boden zeigen, wohin der Ball rollt. Rechts zeigt ein Rohr die Kraft von 0 bis 100, ganz oben steht „MAX“.', bild: '/golf/neu/titel.webp', zeichen: '👆 ↔️ zielen · ⬇️ ausholen' },
    q('Ausholen', 'Wie holst du für einen kräftigen Schlag aus?', ['Doppelt tippen', 'Nach unten ziehen', 'Nach oben wischen'], 1, 'Je weiter, desto kräftiger.', 'Weit nach unten ziehen gibt volle Kraft.'),
    q('Die Punkte', 'Was zeigen die Punkte auf dem Boden, während du zielst?', ['Wohin der Ball rollt', 'Woher der Wind kommt', 'Wo die anderen Bälle liegen'], 0, 'Sie erscheinen beim Ziehen.', 'Die Punkte sind deine Vorschau für den Schlag.'),
    q('Doch nicht', 'Du hast dich verzielt und willst den Schlag abbrechen. Was tust du?', ['Ganz schnell loslassen', 'Das Handy schütteln', 'Einen zweiten Finger auflegen'], 2, 'Mit zwei Fingern drehst du sonst die Kamera.', 'Ein zweiter Finger bricht das Zielen ab.')),
  kapitel('ablauf', 'Alle zugleich', 'Sechs Bahnen, Schlag- und Zeitlimit',
    'Beim Golf wartet niemand: Alle schlagen gleichzeitig, und Bälle können sich anstoßen. Ein Kurs hat sechs Bahnen. Jede Bahn hat ein Schlaglimit und ein Zeitlimit. Wer nicht einlocht, bekommt das Schlaglimit plus einen Schlag angeschrieben.',
    q('Warten?', 'Musst du warten, bis die anderen geschlagen haben?', ['Ja, reihum', 'Nein, alle schlagen gleichzeitig', 'Nur auf den Führenden'], 1, 'Golf läuft hier in Echtzeit.', 'Jeder spielt sofort, Bälle können sich sogar treffen.'),
    q('Nicht eingelocht', 'Das Schlaglimit ist 7, und du bekommst den Ball nicht ins Loch. Was steht auf der Karte?', ['8 Schläge', '7 Schläge', '10 Schläge'], 0, 'Schlaglimit plus eins.', 'Wer nicht einlocht, bekommt 7 + 1 = 8 angeschrieben.'),
    q('Die Uhr läuft ab', 'Die Zeit ist um, während dein Ball noch rollt. Was passiert?', ['Der Ball darf noch ausrollen', 'Du bekommst 30 Sekunden mehr', 'Das Loch endet trotzdem'], 2, 'Das Zeitlimit gilt für alle.', 'Ist die Zeit um, endet das Loch, auch für einen rollenden Ball.')),
  kapitel('wasser', 'Wasser und Par', 'Strafschläge und Golfwörter',
    'Landet dein Ball im Wasser, kostet das einen Strafschlag, und der Ball liegt wieder dort, wo er zuletzt lag. Auf Wolkeninseln und Vulkangipfel zählen Wolken und Lava wie Wasser. Fliegt der Ball darüber, passiert nichts. Par ist die Zahl der Schläge, die eine Bahn verlangt: einer weniger ist ein Birdie, einer mehr ein Bogey.',
    q('Platsch', 'Dein Ball rollt ins Wasser. Was passiert?', ['Ein Strafschlag, der Ball liegt wieder, wo er zuletzt lag', 'Das Loch ist für dich vorbei', 'Nichts, der Ball schwimmt weiter'], 0, 'Wasser kostet etwas.', 'Ein Schlag Strafe, dann geht es von der alten Stelle weiter.'),
    q('Birdie', 'Die Bahn hat Par 3, du brauchst 2 Schläge. Wie heißt das?', ['Bogey', 'Birdie', 'Eagle'], 1, 'Einer unter Par.', 'Zwei Schläge auf Par 3 sind ein Birdie.'),
    q('Lava', 'Auf dem Vulkangipfel rollt dein Ball in die Lava. Was passiert?', ['Der Ball schmilzt, du bist raus', 'Nichts, Lava ist Boden', 'Wie im Wasser: ein Strafschlag'], 2, 'Lava ist dort das Wasser.', 'Wolken und Lava zählen wie Wasser.')),
  kapitel('faehigkeiten', 'Kisten und Fähigkeiten', 'Turbo, Magnet, Geist und mehr',
    { text: 'Rollt dein Ball durch eine Kiste, bekommst du eine Fähigkeit, du hältst höchstens eine. Turbo: mehr Kraft. Magnet: das Loch zieht den Ball an. Geist: rollt durch Mauern. Schild: wehrt eine Störung ab. Bombe und Eisblock stören die anderen, die bekommt aber nur, wer nicht führt. Den Knopf dafür findest du unten rechts.', zeichen: '🚀 🧲 👻 🛡️ 💣 🧊' },
    q('Durch die Mauer', 'Welche Fähigkeit lässt deinen nächsten Schlag durch Bahnmauern rollen?', ['Magnet', 'Geist', 'Schild'], 1, 'Wie ein Gespenst.', 'Mit dem Geist rollt der Ball durch Mauern.'),
    q('Eine oder mehr?', 'Wie viele Fähigkeiten kannst du gleichzeitig halten?', ['Eine', 'Drei', 'So viele du findest'], 0, 'Erst einsetzen, dann die nächste.', 'Du hältst höchstens eine Fähigkeit.'),
    q('Der Führende', 'Du führst und rollst durch eine Kiste. Was bekommst du nicht?', ['Turbo', 'Schild', 'Bombe oder Eisblock'], 2, 'Störungen sind für die Aufholer.', 'Wer führt, bekommt nur friedliche Fähigkeiten.')),
  kapitel('effekte', 'Loch-Effekte', 'Jedes Loch ist anders',
    { text: 'Zu Beginn jedes Lochs wird ein Effekt angesagt, der für alle gilt: Wind, Regen, Riesenball, Miniball, Gummiwände, Zeitlupe oder Schwerelos. Auf der Scorekarte siehst du schon, was als Nächstes kommt.', zeichen: '💨 🌧️ ⚪ • 🏓 🐢 🪐' },
    q('Für wen?', 'Für wen gilt der Effekt eines Lochs?', ['Nur für den Letzten', 'Für alle', 'Nur für dich'], 1, 'Es bleibt fair.', 'Der Loch-Effekt gilt für alle gleich.'),
    q('Zeitlupe', 'Was bringt dir die Zeitlupe?', ['Doppelte Zeit für das Loch', 'Einen Schlag weniger', 'Einen langsameren Gegner'], 0, 'Alles läuft langsamer.', 'Mit Zeitlupe habt ihr doppelt so viel Zeit.'),
    q('Regen', 'Es regnet. Was ändert sich?', ['Der Ball wird schwerer', 'Das Loch wird größer', 'Der Ball rollt weiter, die Bahn ist glatt'], 2, 'Nasses Gras bremst weniger.', 'Regen halbiert die Reibung, also lieber sanfter schlagen.')),
  kapitel('finale', 'Abschlussquiz', 'Wertung und Golf-Reise',
    { text: 'Es gewinnt, wer nach allen Löchern die wenigsten Schläge hat. Allein kannst du die Golf-Reise spielen: gegen drei Expertenbots, mit bis zu drei Sternen je Kurs. Mit Sternen schaltest du neue Kurse frei: Piratenbucht ab 1 Stern, Eisberg ab 4, Wolkeninseln ab 7, Vulkangipfel ab 10.', bild: '/start/gruppe/golf-reise.webp' },
    q('Der Sieger', 'Wer gewinnt eine Golfpartie?', ['Wer die meisten Löcher gewinnt', 'Wer insgesamt die wenigsten Schläge hat', 'Wer zuerst fertig ist'], 1, 'Wenig ist gut.', 'Die kleinste Summe aller Schläge gewinnt.'),
    q('Freischalten', 'Ab wie vielen Sternen ist die Piratenbucht frei?', ['Ab einem Stern', 'Ab vier Sternen', 'Ab zehn Sternen'], 0, 'Es ist der zweite Kurs.', 'Ein Stern auf dem Burghof genügt.'),
    q('Drei Sterne', 'Der Burghof hat Par 18. Du brauchst insgesamt 17 Schläge. Wie viele Sterne bekommst du?', ['Einen', 'Zwei', 'Drei'], 2, 'Drei Sterne gibt es ab Par − 1.', '17 ist Par − 1, also drei Sterne.'),
    q('Turbo bereit', 'Du hast einen Turbo. Wie setzt du ihn ein?', ['Er wirkt sofort beim Einsammeln', 'Knopf unten rechts tippen, dann wirkt er beim nächsten Schlag', 'Zweimal auf den Ball tippen'], 1, 'Turbo, Magnet und Geist schaltest du scharf.', 'Erst tippen, dann schlagen.')),
);

// ---------------------------------------------------------------------------
// Pinguin-Kegeln (game-kegeln, docs/KEGELN.md)
// ---------------------------------------------------------------------------

export const kegeln = quizpfad(
  kapitel('wischen', 'Wischen', 'Kraft, Richtung und Drall',
    { text: 'Beim Kegeln gibt es keine Knöpfe: Du wischst. Wo dein Finger aufsetzt, liegt die Kugel. Das Tempo am Ende des Wischs ist die Kraft, die Schräge die Richtung. Ein Bogen im Wisch gibt Drall, und die Kugel läuft hinten auf der Bahn in eine Kurve.', bild: '/hub/banner-kegeln.webp', zeichen: '👆 ⤴️ 🎳' },
    q('Kraft', 'Was bestimmt, wie fest die Kugel rollt?', ['Wie lange du den Finger hältst', 'Das Tempo am Ende deines Wischs', 'Ein Regler am Rand'], 1, 'Schwung zählt.', 'Schnell zum Schluss wischen heißt kräftig werfen.'),
    q('Kurve', 'Wie bekommt die Kugel Drall?', ['Mit einem Bogen im Wisch', 'Mit zwei Fingern', 'Gar nicht'], 0, 'Die Form des Wischs zählt.', 'Ein Bogen gibt Drall, die Kugel biegt hinten auf der Bahn ab.'),
    q('Zu langsam', 'Die Kugel rollt, und du willst nicht warten. Was tust du?', ['Nochmal wischen', 'Das Spiel verlassen', 'Tippen, das spult vor'], 2, 'Unten steht ein Hinweis.', 'Tippen spult den Wurf vor.')),
  kapitel('durchgang', 'Ein Durchgang', 'Zwei Würfe, reihum',
    'Ihr spielt reihum, und jeder spielt seinen ganzen Durchgang am Stück. Ein Durchgang hat bis zu zwei Würfe, der letzte bis zu drei. Ein Kegel ist gefallen, wenn er deutlich kippt. „Kurz“ hat fünf Durchgänge, „Klassisch“ zehn.',
    q('Würfe', 'Wie viele Würfe hast du in einem normalen Durchgang höchstens?', ['Einen', 'Zwei', 'Drei'], 1, 'Nur der letzte Durchgang hat mehr.', 'Zwei Würfe, außer im letzten Durchgang.'),
    q('Kurz', 'Wie viele Durchgänge hat die Spielart „Kurz“?', ['Fünf', 'Zehn', 'Drei'], 0, 'Sie dauert etwa vier Minuten.', '„Kurz“ hat fünf Durchgänge, „Klassisch“ zehn.'),
    q('Online zu lange', 'Online lässt du dir mehr als 90 Sekunden Zeit. Was passiert?', ['Du verlierst die Partie', 'Der Durchgang zählt null', 'Ein Bot wirft einmal für dich'], 2, 'Niemand soll ewig warten.', 'Nach 90 Sekunden wirft ein Bot einmal für dich.')),
  kapitel('strike', 'Strike', 'Alle zehn auf einmal',
    { text: 'Fallen alle zehn Kegel mit dem ersten Wurf, ist das ein Strike, im Zettel ein X. Er zählt 10 plus die Kegel deiner nächsten zwei Würfe.', zeichen: 'X = 10 + 🎳 + 🎳' },
    q('Strike und weiter', 'Du wirfst einen Strike, danach 3 und 4 Kegel. Was zählt der Strike-Durchgang?', ['10', '17', '24'], 1, '10 plus die nächsten zwei Würfe.', '10 + 3 + 4 = 17.'),
    q('Das X', 'Was bedeutet ein X im Zettel?', ['Strike', 'Fehlwurf', 'Spare'], 0, 'Alle zehn auf einmal.', 'X steht für einen Strike.'),
    q('Zwei Strikes', 'Strike, dann wieder Strike, dann 5 Kegel. Was zählt der erste Durchgang?', ['15', '20', '25'], 2, 'Die nächsten zwei Würfe: 10 und 5.', '10 + 10 + 5 = 25.')),
  kapitel('spare', 'Spare', 'Mit dem zweiten Wurf abräumen',
    { text: 'Fallen die restlichen Kegel mit dem zweiten Wurf, ist das ein Spare, im Zettel ein /. Er zählt 10 plus die Kegel deines nächsten Wurfs. Ein - heißt: kein Kegel gefallen.', zeichen: '/ = 10 + 🎳' },
    q('Spare und weiter', 'Du wirfst 7, dann 3, dann im nächsten Durchgang 5. Was zählt der Spare-Durchgang?', ['10', '15', '20'], 1, '10 plus der nächste Wurf.', '10 + 5 = 15.'),
    q('Der Strich', 'Was bedeutet ein - im Zettel?', ['Spare', 'Strike', 'Kein Kegel gefallen'], 2, 'Ein leerer Wurf.', 'Ein - heißt null Kegel.'),
    q('Kein Spare', 'Du wirfst 6, dann 2. Was zählt der Durchgang?', ['8', '10', '18'], 0, 'Es sind nicht alle zehn gefallen.', 'Ohne Strike oder Spare zählen nur die Kegel: 6 + 2 = 8.')),
  kapitel('tasche', 'Die Tasche', 'Wo am meisten fällt',
    'Am meisten fällt, wenn die Kugel knapp neben dem vordersten Kegel einschlägt, mit etwas Kurve. Genau mittig auf den vordersten Kegel bleiben oft Kegel links und rechts stehen, ein Split.',
    q('Der beste Treffer', 'Wohin zielst du für einen Strike?', ['Genau mittig auf den vordersten Kegel', 'Knapp neben den vordersten Kegel, mit etwas Kurve', 'An den Rand der Bahn'], 1, 'Man nennt die Stelle „die Tasche“.', 'Knapp daneben mit Kurve räumt am meisten ab.'),
    q('Rinne', 'Die Kugel rollt in die Rinne. Was zeigt der Zettel?', ['Ein X', 'Ein /', 'Ein -'], 2, 'Kein Kegel ist gefallen.', 'Eine Rinne bringt null Kegel, also ein -.'),
    q('Zu kurz', 'Deine Kugel bleibt auf der Bahn liegen. Was rät dir das Spiel?', ['Schwungvoller wischen', 'Langsamer wischen', 'Mit zwei Fingern wischen'], 0, 'Die Kraft kommt vom Tempo.', 'Schneller zum Schluss wischen, dann kommt die Kugel an.')),
  kapitel('finale', 'Abschlussquiz', 'Alles zusammen',
    'Zum Schluss gemischt. Es gewinnt, wer am Ende die meisten Punkte hat. Wirfst du im letzten Durchgang einen Strike oder Spare, bekommst du Zusatzwürfe. Höchstwert sind 150 Punkte bei „Kurz“ und 300 bei „Klassisch“.',
    q('Höchstwert', 'Wie viele Punkte schaffst du bei „Kurz“ höchstens?', ['100', '300', '150'], 2, 'Nur Strikes, fünf Durchgänge.', 'Fünf perfekte Durchgänge ergeben 150.'),
    q('Strike am Ende', 'Im letzten Durchgang wirfst du einen Strike. Was passiert?', ['Du bekommst Zusatzwürfe', 'Die Partie endet sofort', 'Der Strike zählt nur 10'], 0, 'Der Bonus braucht weitere Würfe.', 'Im letzten Durchgang gibt es dafür Zusatzwürfe.'),
    q('Der Sieger', 'Wer gewinnt beim Kegeln?', ['Wer die meisten Strikes hat', 'Wer die meisten Punkte hat', 'Wer zuerst fertig ist'], 1, 'Gezählt wird der ganze Zettel.', 'Die meisten Punkte gewinnen.'),
    q('Spare mit Strike', 'Du wirfst 9, dann 1, dann im nächsten Durchgang einen Strike. Was zählt der Spare-Durchgang?', ['10', '20', '19'], 1, '10 plus der nächste Wurf.', '10 + 10 = 20.')),
);
