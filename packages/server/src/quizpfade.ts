import { createDeck, type SkatLektion, type SkatLernSchritt } from '@brauweg/game-skat';

// Alle Anschauungskarten kommen auch im 32er-Blatt vor.
const blatt = createDeck();
export function karten(...werte: string[]) {
  return werte.map(wert => {
    const karte = blatt.find(k => k.suit + k.rank === wert);
    if (!karte) throw new Error('Unbekannte Lernkarte: ' + wert);
    return karte;
  });
}

export function frage(titel: string, text: string, antworten: string[], richtig: number, hinweis: string, merke: string, ...werte: string[]): SkatLernSchritt {
  return { art: 'frage', titel, text, antworten, richtig, hinweis, merke, karten: karten(...werte) };
}

type Karten = ReturnType<typeof karten>;
type Tisch = { art: 'board'; hand: Karten; board: Karten } | { art: 'auslage'; oben: Karten; unten: Karten; darunter: Karten; obenDarunter: Karten; antwortIndex: number[] };
/**
 * `bild` (Pfad unter public/) und `zeichen` (große Emoji-Zeile) für Spiele,
 * deren Blatt der Lerntisch nicht zeichnen kann oder die keine Karten haben.
 */
export type Schritt = SkatLernSchritt & { tisch?: Tisch; bild?: string; zeichen?: string };
type Kapitel = Omit<SkatLektion, 'schritte'> & { schritte: Schritt[] };

function board(hand: string, offen: string): Tisch {
  return { art: 'board', hand: karten(...hand.split(' ')), board: karten(...offen.split(' ')) };
}

function amBoard(hand: string, offen: string, aufgabe: SkatLernSchritt): Schritt {
  return { ...aufgabe, tisch: board(hand, offen) };
}

export function legen(titel: string, text: string, angespielt: string, hand: string[], ziel: string, hinweis: string, merke: string): Schritt {
  return { art: 'waehlen', titel, text, hand: karten(...hand), stich: [{sitz: 1, karte: karten(angespielt)[0]!}],
    richtig: [karten(ziel)[0]!.id], hinweis, merke };
}

export function kapitel(id: string, titel: string, kurz: string, start: string | { text: string; tisch?: Tisch; bild?: string; zeichen?: string }, ...aufgaben: Schritt[]): Kapitel {
  const einstieg = typeof start === 'string' ? {text: start} : start;
  return { id, titel, kurz, schritte: [{ art: 'erklaerung', titel, ...einstieg }, ...aufgaben] };
}

export function quizpfad(...lektionen: Kapitel[]) {
  return { lektionen, lektionVon: (id: string) => lektionen.find(l => l.id === id) ?? null, uebungsLektion: null };
}

export const bauernskat = quizpfad(
  kapitel('auslage', 'Deine Auslage', 'Zwei Personen, acht Kartenpaare',
    { text: 'Ihr spielt zu zweit, ohne Reizen. Auf jeder verdeckten Karte liegt eine offene. In diesem Beispiel ist Karo Trumpf. Spiele eine offene Karte an. Dein Gegenüber antwortet. Erst wenn beide Karten im Stich liegen, deckst du die frei gewordenen Karten auf.',
      tisch: { art: 'auslage', oben: karten('HA','S8','DT','CQ','D9','HK','C8','SJ'), unten: karten('DA','SK','CT','HQ','S9','DJ','H7','CA'), darunter: karten('D7','CK','HT','SA','DQ','H9','CJ','C7'), obenDarunter: karten('C9','S7','ST','SQ','H8','HJ','D8','DK'), antwortIndex: [2,1,3,0,1,7,5,6] } },
    frage('Wann umdrehen?', 'Deine Oberkarte ist gespielt. Dein Gegenüber hat noch keine Karte gelegt. Darfst du die untere Karte schon ansehen?', ['Ja, sofort', 'Erst nach dem vollständigen Stich', 'Erst wenn du wieder gibst'], 1, 'Ein Stich besteht hier aus zwei Karten.', 'Nach dem Stich dreht ihr die neu freigelegten Karten um. Sie stehen ab dem nächsten Stich zur Verfügung.'),
    frage('Die erste Karte', 'Du möchtest die Karte unter einer offenen Karte freilegen. Was darfst du tun?', ['Das Ass umdrehen', 'Die offene Karte darüber spielen', 'Den Stapel tauschen'], 1, 'Nur die Oberseite jedes Stapels ist zugänglich.', 'Du erschließt deine Auslage Zug für Zug.'),
    frage('Am anderen Ufer', 'Dein Gegenüber hat eine offene Herz-Zehn gespielt. Wem gehört die Karte darunter?', ['Dir, wenn du den Stich machst', 'Dem Gewinner der Partie', 'Weiterhin dem Gegenüber'], 2, 'Stich und Auslage sind getrennt.', 'Der Stich wechselt den Besitzer. Die neu aufgedeckte Karte bleibt an ihrem Platz.')),
  kapitel('bedienen', 'Farbe oder Trumpf?', 'Eine Karte für den Stich wählen',
    'Im Farbspiel sind alle Buben Trumpf, danach kommen die Karten der Trumpffarbe. Bei einer anderen ausgespielten Farbe musst du aus deinen offenen Karten bedienen, wenn du kannst.',
    { art: 'erklaerung', titel: 'Wer wählt Trumpf?', text: 'Vorhand ist die Person, die nicht gibt. Sobald sie ihre ersten vier offenen Karten sieht, sagt sie die Spielart an. Bei einem Farbspiel wählt sie eine Farbe, etwa Herz. Diese Ansage gilt bis zum Ende der Runde, auch wenn später neue Karten aufgedeckt werden.', karten: karten('HA','HT','CJ','S8') },
    frage('Herz ist angesagt', 'Welche dieser Karten zählt im Herzspiel als Trumpf?', ['Nur das Herz-Ass', 'Herz-Ass und Pik-Bube', 'Alle drei Karten'], 1, 'Die vier Buben gehören im Farbspiel zu den Trümpfen.', 'Herz ist die Trumpffarbe und der Pik-Bube ist unabhängig von seiner Farbe Trumpf. Das Kreuz-Ass bleibt eine Fehlfarbe.', 'HA','SJ','CA'),
    { art: 'erklaerung', titel: 'Was ändert sich beim Grand?', text: 'Vorhand kann auch Grand ansagen. Dann gibt es keine Trumpffarbe: Nur die vier Buben sind Trumpf. Ein Herz-Ass ist jetzt eine Herzkarte, die du zum Bedienen von Herz einsetzen kannst.', karten: karten('CJ','SJ','HJ','DJ') },
    legen('Grand: Trumpf bedienen', 'Ole spielt den Karo-Buben. Bei Grand ist das Trumpf. Welche deiner offenen Karten musst du legen?', 'DJ', ['DA','HJ','HA'], 'HJ', 'Suche den Buben in deiner Auslage.', 'Mit dem Herz-Buben bedienst du Trumpf. Das Karo-Ass gehört bei Grand zur Farbe Karo.'),
    { art: 'waehlen', titel: 'Du bist dran', text: 'Karo ist Trumpf. Ole spielt Herz-Ass. Tippe auf die Karte, die du legen musst.', stich: [{ sitz: 1, karte: karten('HA')[0]! }], hand: karten('HJ','H9','DA'), richtig: [karten('H9')[0]!.id], hinweis: 'Der Herz-Bube zählt als Trumpf.', merke: 'Die Herz-Neun ist deine einzige offene Karte der angespielten Farbe.' },
    frage('Farbe fehlt', 'Ole spielt Pik-Ass. Du hast kein Pik zum Bedienen. Wie kannst du den Stich gewinnen?', ['Mit einem Trumpf', 'Mit jedem anderen Ass', 'Mit einer beliebigen Zehn'], 0, 'Eine fremde Fehlfarbe schlägt die angespielte Farbe nicht.', 'Fehlt die Farbe, darfst du stechen oder abwerfen.')),
  kapitel('trumpf', 'Die vier Buben', 'Einen Trumpfstich gewinnen',
    'Im Farbspiel stehen die vier Buben über allen anderen Trümpfen. Ihre Reihenfolge von stark nach schwach ist Kreuz, Pik, Herz, Karo.',
    legen('Bube gegen Bube', 'Herz ist Trumpf. Ole spielt den Pik-Buben. Gewinne den Stich.', 'SJ', ['HA','CJ','DJ'], 'CJ', 'Auch das Trumpf-Ass steht unter jedem Buben.', 'Nur der Kreuz-Bube ist höher als der Pik-Bube.'),
    legen('Den hohen Trumpf sparen', 'Herz ist Trumpf. Schlage Oles Herz-König mit deinem niedrigsten ausreichenden Trumpf.', 'HK', ['HJ','HT','CA'], 'HT', 'In der Trumpffarbe steht die Zehn über dem König.', 'Die Zehn reicht. Der Bube bleibt für später.')),
  kapitel('abwerfen', 'Einen Stich abgeben', 'Wertvolle Augen behalten',
    'Wenn du weder die angespielte Farbe noch Trumpf offen hast, geht der Stich an dein Gegenüber. Dann kannst du entscheiden, wie viele Augen du mitgibst.',
    legen('Günstig abwerfen', 'Karo ist Trumpf. Du hast kein Pik. Gib möglichst wenige Augen ab.', 'SA', ['HA','CT','H8'], 'H8', 'Sieben, Acht und Neun zählen null Augen.', 'Die Acht kostet dich keine Augen.'),
    frage('Nach dem Abwurf', 'Ole hat den Stich gewonnen. Wer bestimmt die nächste angespielte Farbe?', ['Du', 'Ole', 'Wer noch mehr Karten verdeckt hat'], 1, 'Das Ausspiel folgt dem Stich.', 'Ole spielt aus. Du schaust auf deine jetzt offenen Karten.')),
  kapitel('ausspiel', 'Die Auslage lesen', 'Den nächsten Stich vorbereiten',
    'Vor dem Ausspiel kannst du die offenen Karten deines Gegenübers lesen. Ist die angespielte Farbe dort offen, muss sie bedient werden.',
    frage('Ein sicheres Ass', 'Herz ist Trumpf. Ole hat die drei gezeigten Karten offen. Du spielst Kreuz-Ass. Welche muss er legen?', ['Kreuz-König', 'Herz-Ass', 'Pik-Zehn'], 0, 'Nur eine seiner Karten bedient Kreuz.', 'Solange Kreuz offen liegt, darf Ole hier nicht mit Herz stechen.', 'CK','HA','ST'),
    legen('Die Zehn retten', 'Karo ist Trumpf. Ole eröffnet mit dem Pik-König. Dein Ass ist schon weg. Gewinne den Stich.', 'SK', ['S7','ST','CJ'], 'ST', 'Pik liegt offen, du musst bedienen.', 'Die Pik-Zehn schlägt den König. Der Kreuz-Bube bleibt liegen.')),
  kapitel('finale', 'Der letzte Stich', 'Augen zählen und den Sieg sichern',
    'Ass, Zehn, König, Dame und Bube zählen 11, 10, 4, 3 und 2 Augen. Sieben, Acht und Neun zählen null. Von 120 Augen sichern dir 61 die Mehrheit.',
    frage('Die Führung holen', 'Du hast 48 Augen und gewinnst diesen Stich. Wo stehst du jetzt?', ['Bei 59', 'Bei 62', 'Bei 52'], 1, 'Zähle Ass und Dame zu deinen 48 Augen.', '48 + 11 + 3 = 62. Du hast die Mehrheit.', 'SA','SQ'),
    frage('Wer eröffnet?', 'Du gewinnst den Stich mit einem Buben. Wer spielt die nächste Karte?', ['Wer weniger Augen hat', 'Wer gegeben hat', 'Du'], 2, 'Der gewonnene Stich bringt auch das Ausspiel.', 'Du kannst jetzt eine Farbe wählen, die dein Gegenüber offen kaum bedienen kann.')),
);

export const easypoker = quizpfad(
  kapitel('tisch', 'Vom Flop zum River', 'Deine zwei Karten und das gemeinsame Board',
    { tisch: board('HA SK','CA D9 HT'), text: 'Bei Texas Hold’em bekommst du zwei private Karten. Nach der ersten Setzrunde kommen drei gemeinsame Karten (Flop), dann eine vierte (Turn) und eine fünfte (River). Dazwischen könnt ihr jeweils setzen.' },
    amBoard('HA SK','CA D9 HT', frage('Der Flop liegt', 'Du hältst zwei Karten. Drei weitere liegen offen. Wer darf diese drei verwenden?', ['Nur der erste Spieler', 'Alle im Spiel verbliebenen Spieler', 'Nur wer erhöht'], 1, 'Die offenen Karten bilden das gemeinsame Board.', 'Jeder kombiniert die Gemeinschaftskarten mit seiner eigenen Hand.')),
    amBoard('HA SK','CA D9 HT C7', frage('Noch eine Karte?', 'Die vierte Gemeinschaftskarte liegt. Was kommt nach dieser Setzrunde, wenn mehrere Spieler bleiben?', ['Der River', 'Ein neuer Flop', 'Zwei neue Handkarten'], 0, 'Auf den Turn folgt die letzte Gemeinschaftskarte.', 'Nach dem River gibt es eine letzte Setzrunde.'))),
  kapitel('setzen', 'Deine Entscheidung', 'Checken, mitgehen, erhöhen oder aussteigen',
    'Die Blinds sind Pflichteinsätze. Ist dein Einsatz bereits so hoch wie der höchste am Tisch, kannst du checken. Sonst kannst du mitgehen, erhöhen oder deine Karten abgeben.',
    frage('Den Flop sehen', 'Du hast 2 Jetons im Pot, der höchste Einsatz ist 6. Was kostet das Mitgehen bei ausreichendem Guthaben?', ['6 Jetons', '8 Jetons', '4 Jetons'], 2, 'Deine bereits gesetzten Jetons zählen mit.', 'Du ergänzt nur die Differenz von 2 auf 6.'),
    frage('Kostenlos weiterspielen', 'Nach dem Flop hat noch niemand gesetzt. Du möchtest ohne zusätzlichen Einsatz im Spiel bleiben.', ['Aussteigen', 'Checken', 'Erhöhen'], 1, 'Du musst gerade keinen Einsatz ausgleichen.', 'Mit einem Check gibst du die Entscheidung weiter.')),
  kapitel('paare', 'Paar oder Drilling?', 'Gleiche Werte im Board finden',
    { text: 'Ein Paar sind zwei Karten mit demselben Rang. Benutze deine Hand und den Flop gemeinsam. Schau zuerst nach gleichen Werten.', tisch: board('HQ S9','DQ C7 HT') },
    amBoard('HQ S9','DQ C7 HT', frage('Auf dem Flop', 'Welche Karten bilden dein Paar?', ['Die beiden Damen', 'Die beiden Herzen', 'Die Neun und die Zehn'], 0, 'Beim Paar zählt der Rang.', 'Deine Herz-Dame und die Karo-Dame vom Board gehören zusammen.')),
    amBoard('HQ S9','DQ C7 HT CQ', frage('Nach dem Turn', 'Welche Hand hast du jetzt?', ['Zwei Paare', 'Drilling', 'Straße'], 1, 'Welche Karte kam dazu?', 'Die Kreuz-Dame macht aus deinem Paar einen Drilling.'))),
  kapitel('strasse', 'Die Lücke schließen', 'Eine Straße auf dem River erkennen',
    { text: 'Eine Straße braucht fünf aufeinanderfolgende Werte. Die Farben dürfen verschieden sein. Hier fehlen dir am Turn noch passende Werte.', tisch: board('H9 ST','C7 D8 SK CA') },
    amBoard('H9 ST','C7 D8 SK CA', frage('Die fehlende Karte', 'Welche dieser Riverkarten macht eine Straße?', ['Pik-Dame', 'Herz-Bube', 'Karo-Ass'], 1, 'Suche die Fortsetzung von Sieben, Acht, Neun, Zehn.', 'Der Bube schließt die Straße von der Sieben bis zum Buben.')),
    amBoard('H9 ST','C7 D8 SK CA DJ', frage('Fünf auswählen', 'Welche Karten lässt du bei der Wertung weg?', ['Sieben und Acht', 'Neun und Zehn', 'König und Ass'], 2, 'Die Straße muss ohne Lücke verlaufen.', 'Die beiden hohen Einzelkarten verbessern die Straße nicht.'))),
  kapitel('flush', 'Fünf einer Farbe', 'Einen Flush von einem Draw unterscheiden',
    { text: 'Ein Flush braucht fünf Karten derselben Farbe. Vier sind eine Chance auf einen Flush, ein sogenannter Draw.', tisch: board('HA H9','HK H7 ST') },
    amBoard('HA H9','HK H7 ST', frage('Schon ein Flush?', 'Wie viele Herzen kannst du jetzt benutzen?', ['Drei', 'Vier', 'Fünf'], 1, 'Zähle Hand und Board zusammen.', 'Vier Herzen. Ein weiteres Herz macht den Flush.')),
    amBoard('HA H9','HK H7 ST HQ CA', frage('Der River liegt', 'Was ist deine stärkste Hand?', ['Ein Paar Asse', 'Eine Straße', 'Ein Flush'], 2, 'Vergleiche das Ass-Paar mit deinen fünf Herzen.', 'Ass, König, Dame, Neun und Sieben in Herz schlagen das Paar.'))),
  kapitel('haende', 'Die besten fünf', 'Kombinationen und Gleichstände erkennen',
    'Beim Aufdecken zählen die besten fünf Karten aus deinen zwei und den fünf auf dem Tisch. Von schwach nach stark: höchste Karte, Paar, zwei Paare, Drilling, Straße, Flush, Full House, Vierling, Straight Flush.',
    amBoard('HA SA','DA CK HK', frage('Was hältst du?', 'Was sind deine besten fünf Karten?', ['Full House', 'Zwei Paare', 'Flush'], 0, 'Zähle die Asse und die Könige getrennt.', 'Drei Asse und zwei Könige bilden ein Full House.')),
    amBoard('H7 D8','ST DJ CQ HK SA', frage('Gleiche Straße', 'Auf dem Tisch liegt die höchste mögliche Straße in gemischten Farben. Niemand hat einen Flush. Beide bleiben bis zum Aufdecken. Wer gewinnt?', ['Wer zuerst erhöht hat', 'Wer das höchste private Ass hat', 'Beide teilen den Pot'], 2, 'Beide dürfen alle fünf Tischkarten nutzen.', 'Sind die besten fünf gleich, entscheidet keine sechste Karte.'))),
);
