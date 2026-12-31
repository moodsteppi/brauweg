/**
 * Die Strecken des Pinguin-Kartrennens.
 *
 * Bauregeln (Recherche zu Kart-Strecken, 06.12.2026, siehe docs/KART-PLAN.md):
 * - Lesbar: Man sieht immer, wo es weitergeht. Was nach Straße aussieht, ist Straße.
 * - Rhythmus: Gerade, Kurve, Ereignis im Wechsel. Kurze Kurven für Stufe 1, lange Kehren und die Wendel für Stufe 3.
 * - Abkürzungen sparen etwa 1 s und sind schwerer als der Normalweg.
 * - Hindernisse laufen im festen Takt und kündigen sich an. Ein Treffer kostet etwas, wirft aber nie ganz raus.
 * - Pflichtsprünge schafft jeder; wer gut fliegt, holt im Gleitflug über den Aufwind Zeit heraus.
 */

import type { Streckenplan, Stuetze } from './strecke';

/** Punkte einer Wendel: Mittelpunkt, Halbmesser, Winkel von/bis in Grad, Höhe von/bis. */
function wendel(cx: number, cz: number, r: number, von: number, bis: number, y0: number, y1: number, schritt: number, extra: Partial<Stuetze> = {}): Stuetze[] {
  const out: Stuetze[] = [];
  const n = Math.round(Math.abs(bis - von) / schritt);
  for (let i = 0; i <= n; i += 1) {
    const w = ((von + ((bis - von) * i) / n) * Math.PI) / 180;
    out.push({ x: cx + r * Math.cos(w), z: cz + r * Math.sin(w), y: y0 + ((y1 - y0) * i) / n, ...(i === 0 ? extra : {}) });
  }
  return out;
}

/*
 * Burghof-Ring (Neubau 06.12.2026, am selben Nachmittag umgestellt). Rund
 * 1.850 Einheiten, gut 65–70 Sekunden je Runde.
 *
 * Robin (06.12.): „man fährt erst Richtung Burg" — der Start liegt deshalb
 * auf dem Vorplatz, und die Startgerade zielt aufs Burgtor (wie im
 * Konzeptbild). Außerdem sollte die Runde länger und abwechslungsreicher
 * werden, „vielleicht Felder mit Weiden": Nach den Feldern kommt jetzt eine
 * hügelige Kuhweide.
 *
 * Vorplatz (Start) → Torhaus (Fallgitter) → Burghof (lange Linkskehre) →
 * Halle (Tunnel) → Turm-Wendel hinauf (360°, die Drift-Stelle für Lila) →
 * Wehrgang → Gleitflug über den Burgsee → Felder mit Haarnadel und der
 * Abkürzung durch die Scheune, Heuwagen kreuzen → Kuhweide über zwei Kuppen,
 * Kühe trotten über den Weg, Haarnadel an der Mühle → Brücke über den Fluss →
 * Marktplatz → Gassen-Schikane → bergauf (rollende Fässer) → Ziel.
 */
const SPIRALE = wendel(105, -285, 30, 90, 450, 6.5, 18, 30, { art: 'bruecke', breite: 11, neigung: 0.14 });

// Indizes, damit Orte unten lesbar bleiben.
const I = {
  start: 0,
  tor: 2,
  hof: 4,
  halle: 7,
  wendel: 9,
  wehrgang: 9 + SPIRALE.length,
} as const;
const W = I.wehrgang;
/** Erster Punkt der Kuhweide. */
const K = W + 17;
/** Marktplatz (der alte Start). */
const M = K + 13;

export const BURGHOF_RING: Streckenplan = {
  kennung: 'burghof',
  name: 'Burghof-Ring',
  breite: 16,
  runden: 3,
  wasser: 0.05,
  seen: [
    // Burgsee westlich der Burg: Unter dem Gleitflug ist überall Wasser.
    [
      { x: 34, z: -335 },
      { x: 34, z: -205 },
      { x: -10, z: -184 },
      { x: -50, z: -188 },
      { x: -86, z: -206 },
      { x: -92, z: -245 },
      { x: -70, z: -305 },
      { x: -20, z: -340 },
    ],
    // Der Fluss vom See nach Süden, unter der Weidebrücke durch.
    [
      { x: -66, z: -196 },
      { x: -32, z: -192 },
      { x: -30, z: 125 },
      { x: -64, z: 125 },
    ],
  ],
  punkte: [
    // Vorplatz vor dem Burgtor mit Start/Ziel: Die Gerade zielt aufs Tor.
    { x: 243, z: -62, y: 5.5, breite: 18, art: 'platz' },
    { x: 248, z: -95, y: 5.5 },
    // Torhaus mit Fallgitter
    { x: 249, z: -120, y: 6, breite: 11, art: 'tunnel' },
    { x: 249, z: -147, y: 6 },
    // Burghof: weite Linkskehre um den Brunnen
    { x: 243, z: -183, breite: 18, art: 'platz' },
    { x: 222, z: -213 },
    { x: 189, z: -228 },
    // Rittersaal
    { x: 158, z: -237, breite: 12, art: 'tunnel' },
    { x: 132, z: -243 },
    // Turm-Wendel, 360° hinauf
    ...SPIRALE,
    // Wehrgang auf der Burgmauer
    { x: 75, z: -255, y: 18, breite: 10, art: 'mauer', neigung: 0 },
    { x: 35, z: -255, y: 18 },
    // Gleitflug über den Burgsee
    { x: 20, z: -254, y: 17, breite: 22, art: 'gleiter' },
    { x: -20, z: -245, y: 12 },
    { x: -65, z: -232, y: 6 },
    // Landung auf den Feldern, Kehre links (die Abkürzung zweigt geradeaus ab)
    { x: -95, z: -222, y: 2, breite: 14, art: 'weg' },
    { x: -122, z: -200, y: 1 },
    { x: -143, z: -182, y: 0.6 },
    { x: -150, z: -158, y: 0.4 },
    { x: -132, z: -138, y: 0 },
    { x: -104, z: -128 },
    { x: -80, z: -118 },
    { x: -78, z: -94 },
    { x: -108, z: -74 },
    { x: -138, z: -60 },
    { x: -143, z: -36 },
    { x: -124, z: -14 },
    // Kuhweide: zwei Kuppen, Kühe auf dem Weg, Haarnadel an der Mühle.
    { x: -118, z: 20, y: 0.3, breite: 15, art: 'weide' },
    { x: -128, z: 52, y: 2 },
    { x: -150, z: 78, y: 0.6 },
    { x: -176, z: 100, y: 2.4 },
    { x: -184, z: 132, y: 1 },
    { x: -164, z: 160, y: 0.4 },
    { x: -128, z: 166, y: 0 },
    { x: -96, z: 146, y: 0.5 },
    { x: -84, z: 114, y: 1.2 },
    // Holzbrücke über den Fluss
    { x: -76, z: 92, y: 1.8, breite: 11, art: 'bruecke' },
    { x: -20, z: 84, y: 1.8 },
    { x: -6, z: 54, y: 0.5, breite: 15, art: 'feld' },
    { x: -12, z: 26, y: 0 },
    // Marktplatz (der alte Start)
    { x: -2, z: 4, breite: 16, art: 'platz' },
    { x: 60, z: 0 },
    // Gassen-Schikane zwischen den Fachwerkhäusern
    { x: 120, z: -5, breite: 12, art: 'gasse' },
    { x: 150, z: 10 },
    { x: 183, z: 9, y: 0.5 },
    { x: 213, z: -12, y: 1 },
    // Bergauf zum Vorplatz (rollende Fässer kommen entgegen)
    { x: 228, z: -36, y: 3, breite: 14, art: 'feld' },
  ],
  turbos: [
    { bei: I.hof + 2.4, quer: -3 },
    { bei: W + 0.5, quer: 0 },
    { bei: W + 9.5, quer: 2.5 },
    { bei: W + 16.4, quer: 0 },
    // Auf der Weide nach der Haarnadel, und auf dem Markt.
    { bei: K + 6.5, quer: 2 },
    { bei: M + 0.55, quer: 0 },
  ],
  wuerfel: [{ bei: I.hof + 0.6 }, { bei: W + 6.3 }, { bei: W + 10.5 }, { bei: K + 1.4 }, { bei: K + 7.6 }, { bei: M + 2.6 }],
  schanzen: [
    // Die Gleitrampe am Ende des Wehrgangs.
    { bei: W + 1.85, quer: 0, kraft: 1.5 },
    // Kleine Kuppe auf dem Feldweg.
    { bei: W + 12.5, quer: 0, kraft: 0.9 },
    // Die zweite Weidekuppe: ein Hüpfer, und wer mag, macht einen Trick.
    { bei: K + 3, quer: 0, kraft: 0.85 },
  ],
  aufwinde: [{ bei: W + 3.3, quer: 0, radius: 7 }],
  nebenwege: [
    {
      // Geradeaus durch die Scheune statt durch die Haarnadel — schmal und dunkel.
      punkte: [
        { x: -150, z: -158, y: 0.4 },
        { x: -156, z: -125, y: 0, art: 'scheune' },
        { x: -158, z: -95, art: 'weg' },
        { x: -157, z: -62 },
        { x: -143, z: -36 },
      ],
      breite: 8,
      art: 'weg',
      von: W + 8,
      bis: W + 15,
      // Heu auf dem Boden: Drinnen geht es langsamer, so spart die Abkürzung nur gut eine Sekunde.
      tempo: 0.8,
    },
  ],
  hindernisse: [
    // Fallgitter im Torhaus: linke und rechte Hälfte abwechselnd.
    { art: 'fallgitter', bei: I.tor + 0.5, quer: -1, takt: 5, versatz: 0 },
    { art: 'fallgitter', bei: I.tor + 0.5, quer: 1, takt: 5, versatz: 2.5 },
    // Heuwagen kreuzen den Feldweg.
    { art: 'heuwagen', bei: W + 9.6, quer: 0, takt: 9, versatz: 0 },
    // Kühe trotten über die Weide und bleiben mitten auf dem Weg zum Grasen stehen
    // (`quer` = wo sie stehen bleiben, als Anteil der halben Breite).
    { art: 'kuh', bei: K + 1.5, quer: -0.35, takt: 11, versatz: 0 },
    { art: 'kuh', bei: K + 3.6, quer: 0.4, takt: 13, versatz: 4 },
    { art: 'kuh', bei: K + 3.75, quer: -0.2, takt: 13, versatz: 9 },
    { art: 'kuh', bei: K + 7.4, quer: 0.1, takt: 12, versatz: 6 },
    // Fässer rollen den Hang zum Vorplatz hinunter, den Fahrern entgegen. Nicht weiter als M + 5: Der
    // Stapel liegt ~20 hinter `bei`, bei M + 6,4 stand er auf der Startlinie neben der Aufstellung, und
    // die hinteren Karts blieben beim Anfahren daran hängen (07.12.2026).
    { art: 'fass', bei: M + 5.0, quer: -3, takt: 5, versatz: 0 },
    { art: 'fass', bei: M + 5.0, quer: 3, takt: 5, versatz: 2.5 },
    // Stehende Hindernisse auf Geraden, zum Drumherumfahren (Robin, 07.12.2026: „einfach einen parkenden
    // Heuwagen“). Nie vor einer scharfen Kurve und nie in den ersten 100 Einheiten nach dem Start.
    { art: 'parkt', bei: 27.65, quer: 0.5, takt: 1, versatz: 0, modell: 'heuwagen' },
    // Sperren (Robin, 07.12.): Wie der Leuchtturm verengen sie die Fahrbahn wirklich — eine Hälfte zu oder
    // beide Ränder, sodass nur die Mitte frei bleibt. Man muss sich vorher entscheiden und rumdriften.
    { art: 'parkt', bei: 52.7, quer: -0.66, sperre: 0.34, takt: 1, versatz: 0, modell: 'faesser' },
    { art: 'parkt', bei: 52.7, quer: 0.66, sperre: 0.34, takt: 1, versatz: 0, modell: 'faesser' },
  ],
};

/*
 * Wolkeninsel (Robin, 06.12.2026, Planblatt „Wolkeninsel“). Vier schwebende
 * Inseln über dem Wolkenmeer, rund 1.800 Einheiten, gut 70 Sekunden je Runde.
 *
 * Das Prinzip: ein riesiges, immer sichtbares Ziel, die Wolkenburg, auf das
 * man vom Start an zufährt und in das man am Ende hineinfährt. Der Start liegt
 * deshalb am Marktplatz mit Blick nach Norden auf die Burg.
 *
 * Himmelsstadt (Häuserschlucht) → Messingkanone (Flug ohne Steuern) →
 * Hängende Gärten (Terrassen, Heckentunnel) → Regenbogenbrücke (kein
 * Geländer) → Ruine (eingestürzte Halle, rollende Säulentrommeln) → Schanze
 * und Gleitflug mit Aufwind → Wolkenburg (Zugbrücke, Torhaus, Thronhalle,
 * Turm-Wendel, Wehrgang) → Burgbrücke hinunter in die Stadt → Ziel.
 *
 * Wer von einer Kante fällt, sieht sich ins Wolkenmeer stürzen (`abgrund`),
 * dann holt ihn die Rettungsmöwe.
 */
const TURM = wendel(196, -374, 21, -90, 270, 6, 22, 30, { art: 'mauer', breite: 11, neigung: 0.12 });

/** Indizes der Abschnitte, damit Orte unten lesbar bleiben. */
const WI = {
  stadt: 2,
  vorplatz: 8,
  kanone: 10,
  garten: 12,
  hecke: 16,
  regenbogen: 21,
  ruine: 27,
  halle: 29,
  gleiten: 33,
  zugbruecke: 36,
  thron: 39,
  turm: 42,
} as const;
/** Erster Punkt der Burgbrücke. */
const WB = WI.turm + TURM.length + 2;

export const WOLKENINSEL: Streckenplan = {
  kennung: 'wolkeninsel',
  name: 'Wolkeninsel',
  welt: 'wolke',
  breite: 16,
  runden: 3,
  abgrund: -30,
  punkte: [
    // Marktplatz mit Start/Ziel: Die Gerade zielt nach Norden, auf die Wolkenburg.
    { x: 0, z: 0, y: 0, breite: 20, art: 'platz' },
    { x: 0, z: -34 },
    // Himmelsstadt: Häuserschlucht mit S-Kurve.
    { x: -6, z: -62, breite: 13, art: 'stadt' },
    { x: -26, z: -79 },
    { x: -52, z: -83 },
    { x: -70, z: -66 },
    { x: -75, z: -41 },
    { x: -91, z: -24 },
    // Kanonenvorplatz an der Inselkante
    { x: -117, z: -24, breite: 16, art: 'platz' },
    { x: -139, z: -31 },
    // Die Messingkanone schießt über die Lücke zu den Gärten.
    { x: -152, z: -37, art: 'kanone', breite: 14 },
    { x: -193, z: -52, y: 2 },
    // Hängende Gärten: Terrassen hinauf, Heckentunnel.
    { x: -232, z: -69, y: 4, breite: 15, art: 'garten' },
    { x: -254, z: -93, y: 5 },
    { x: -259, z: -123, y: 7 },
    { x: -241, z: -145, y: 9 },
    { x: -214, z: -151, y: 10, breite: 10, art: 'tunnel' },
    { x: -189, z: -160, y: 11 },
    { x: -179, z: -185, y: 12, breite: 14, art: 'garten' },
    { x: -195, z: -211, y: 13 },
    { x: -216, z: -229, y: 14 },
    // Regenbogenbrücke: kein Geländer, ein Bogen hinauf und wieder hinunter.
    { x: -224, z: -256, y: 15, breite: 13, art: 'regenbogen' },
    { x: -211, z: -286, y: 17.5 },
    { x: -178, z: -302, y: 19 },
    { x: -145, z: -301, y: 18.5 },
    { x: -122, z: -316, y: 16.5 },
    { x: -112, z: -338, y: 13.5 },
    // Ruine: zerbrochene Platten, eingestürzte Halle, Säulentrommeln rollen.
    { x: -104, z: -359, y: 10, breite: 16, art: 'ruine' },
    { x: -83, z: -377 },
    // Ruinengang: seit dem 09.12.2026 Torbögen statt Steinkasten und 10 statt 12 breit — sonst würden die Bögen
    // über 20 m hoch.
    { x: -57, z: -378, breite: 10, art: 'tunnel' },
    { x: -35, z: -371 },
    { x: -13, z: -374, breite: 16, art: 'ruine' },
    { x: 4, z: -380, y: 10.5 },
    // Schanze an der Kante, dann Gleitflug mit Aufwind hinüber zur Burg.
    { x: 19, z: -385, y: 12, breite: 22, art: 'gleiter' },
    { x: 50, z: -393, y: 9 },
    { x: 75, z: -403, y: 7 },
    // Wolkenburg: Zugbrücke, Torhaus, Thronhalle, Turm-Wendel, Wehrgang.
    { x: 93, z: -409, y: 6, breite: 11, art: 'bruecke' },
    { x: 112, z: -412, breite: 11, art: 'tunnel' },
    { x: 129, z: -412 },
    { x: 148, z: -411, breite: 18, art: 'burg' },
    { x: 166, z: -404 },
    { x: 179, z: -397 },
    // Der erste Wendelpunkt flach: Die Querneigung (0,12) wird zwischen zwei Stützen gemischt, und so hing schon das
    // Hallenende zur Kurve hin ab — der Boden am Rand lag bis 4,98 tief, der Burghof-Rasen (5,4) schaute zwischen den
    // Säulen durch („wand gelände fehlt“, Robin, 08.12.2026). Jetzt neigt sich erst die Wendel.
    { ...TURM[0]!, neigung: 0 },
    ...TURM.slice(1),
    { x: 218, z: -385, y: 22, breite: 10, art: 'mauer', neigung: 0 },
    { x: 227, z: -359, y: 22 },
    // Burgbrücke: in weiten Bögen hinunter in die Stadt.
    { x: 222, z: -329, y: 21, breite: 12, art: 'bruecke' },
    { x: 196, z: -284, y: 18 },
    { x: 160, z: -247, y: 14 },
    { x: 142, z: -202, y: 10 },
    { x: 147, z: -157, y: 7 },
    { x: 127, z: -112, y: 4 },
    // Zurück in die Himmelsstadt, die Zielkurve auf den Marktplatz.
    { x: 96, z: -79, y: 1.5, breite: 13, art: 'stadt' },
    { x: 75, z: -45, y: 0 },
    { x: 64, z: -6 },
    { x: 50, z: 27 },
    { x: 27, z: 45 },
    { x: 6, z: 36, breite: 20, art: 'platz' },
    { x: 0, z: 17 },
  ],
  kanonen: [{ bei: WI.kanone - 0.2, bis: WI.garten + 0.25, hoehe: 26, dauer: 2.6 }],
  turbos: [
    { bei: WI.stadt + 2.5, quer: 0 },
    { bei: WI.garten + 1.5, quer: -2.5 },
    { bei: WI.regenbogen + 1.6, quer: 0 },
    { bei: WI.ruine + 4.4, quer: 2.5 },
    { bei: WB + 1.4, quer: 0 },
    { bei: WB + 4.5, quer: -2.5 },
  ],
  wuerfel: [{ bei: WI.stadt + 0.6 }, { bei: WI.garten + 0.6 }, { bei: WI.regenbogen + 3.5 }, { bei: WI.ruine + 0.5 }, { bei: WI.thron + 0.5 }, { bei: WB + 3.2 }],
  schanzen: [
    // Die Gleitrampe an der Ruinenkante.
    { bei: WI.gleiten - 0.6, quer: 0, kraft: 1.5 },
  ],
  aufwinde: [{ bei: WI.gleiten + 1.2, quer: 0, radius: 7 }],
  hindernisse: [
    // Säulentrommeln rollen quer durch die Ruine (wie die Fässer am Burghof).
    { art: 'fass', bei: WI.ruine + 1.3, quer: -3, takt: 5, versatz: 0 },
    { art: 'fass', bei: WI.ruine + 1.3, quer: 3, takt: 5, versatz: 2.5 },
    // Fallgitter im Torhaus der Wolkenburg.
    { art: 'fallgitter', bei: WI.zugbruecke + 1.5, quer: -1, takt: 5, versatz: 0 },
    { art: 'fallgitter', bei: WI.zugbruecke + 1.5, quer: 1, takt: 5, versatz: 2.5 },
    // Stehende Hindernisse auf Geraden, zum Drumherumfahren (Robin, 07.12.2026: „einfach einen parkenden
    // Heuwagen“). Nie vor einer scharfen Kurve und nie in den ersten 100 Einheiten nach dem Start.
    { art: 'parkt', bei: 39.3, quer: 0.45, takt: 1, versatz: 0, modell: 'kisten' },
    { art: 'parkt', bei: 64.1, quer: -0.5, takt: 1, versatz: 0, modell: 'karren' },
  ],
};

/*
 * Piratenbucht (Robin, 07.12.2026: „Für den ersten vollen Cup brauchen wir
 * noch 2 Maps … abwechslungsreich, auch die Geraden, Kurven etc.“).
 *
 * Eine Insel im Meer bei Sonnenuntergang. Vom Start auf dem Hafenplatz sieht
 * man rechts voraus den riesigen Totenkopffelsen — das Ziel, in dessen Maul
 * man später hineinfährt (Prinzip der Wolkeninsel: ein großes, sichtbares
 * Ziel, durch das die Strecke führt).
 *
 * Rhythmus: Hafengasse (S-Kurven, eng) → Hafentor → langer Holzsteg (Vollgas,
 * rollende Fässer) → Rampe am Ende des Stegs und Gleitflug über die Bucht →
 * lange Strandgerade → Haarnadel um die Leuchtturmfelsen → Dschungelpfad
 * bergauf → Hängebrücke über die Schlucht → Rampe ins Totenkopfmaul,
 * Schatzhöhle → schnelle Abfahrt in Schwüngen mit einer Kuppe → zurück durch
 * die Oberstadt auf den Hafenplatz.
 *
 * Das Meer liegt auf 0: Wer vom Steg oder im Gleitflug daneben fällt, landet
 * im Wasser (`abgrund` 0, kein Boden), dann kommt die Rettungsmöwe.
 */
const PB = {
  gasse: 2,
  tor: 6,
  steg: 7,
  gleiten: 14,
  strand: 17,
  leuchtturm: 22,
  dschungel: 27,
  haengebruecke: 32,
  rampe: 35,
  hoehle: 37,
  abfahrt: 42,
  stadt: 51,
} as const;

export const PIRATENBUCHT: Streckenplan = {
  kennung: 'piratenbucht',
  name: 'Piratenbucht',
  welt: 'bucht',
  breite: 15,
  runden: 3,
  abgrund: 0,
  punkte: [
    // Hafenplatz mit Start/Ziel; die Gerade zielt nach Norden in die Hafengasse.
    { x: 0, z: 0, y: 0.6, breite: 20, art: 'platz' },
    { x: 0, z: -34 },
    // Hafengasse: bunte Häuser Wand an Wand, eine S-Kurve nach Westen.
    { x: -4, z: -65, breite: 13, art: 'stadt' },
    { x: -20, z: -89 },
    { x: -46, z: -100 },
    { x: -72, z: -91 },
    // Hafentor (ein Bogen über der Straße), dahinter der Steg.
    { x: -87, z: -81, breite: 12, art: 'tunnel' },
    // Holzsteg übers Wasser: lange Gerade an der Galeone vorbei, dann nach Norden.
    { x: -104, z: -74, y: 1.4, breite: 13, art: 'bruecke' },
    { x: -133, z: -76 },
    { x: -156, z: -91 },
    { x: -168, z: -117 },
    { x: -172, z: -148 },
    { x: -172, z: -174, y: 2.6 },
    { x: -171, z: -200, y: 4.6 },
    // Absprung vom Stegende: Gleitflug hinaus über die Bucht — und dann hinein (Robin, 09.12.2026:
    // „Wasserstrecken mit Propeller“). Unter Wasser geht es über den Meeresgrund an Wrack und Korallen
    // vorbei und die Sandrampe hinauf auf den Strand. Gleich viele Stützpunkte wie vorher: `PB` bleibt.
    { x: -170, z: -216, y: 5, breite: 22, art: 'gleiter' },
    { x: -167, z: -244, y: -4.2, breite: 16, art: 'unterwasser' },
    { x: -161, z: -268, y: -4.8 },
    { x: -153, z: -292, y: -4.9 },
    { x: -135, z: -319, y: -3.6 },
    // Strand: lange Gerade nach Osten, rechts Palmen, links das Meer. Er beginnt seit dem Tauchgang (09.12.) zwei
    // Stützpunkte später; `PB.strand` zeigt weiter auf den alten Anfang, damit Turbos und Würfel bleiben, wo sie sind.
    { x: -107, z: -339, y: 0.9, breite: 16, art: 'strand' },
    { x: -72, z: -351 },
    { x: -41, z: -361 },
    // Leuchtturmspitze: Haarnadel um die Felsen.
    { x: -26, z: -383, y: 1.6 },
    { x: -21, z: -411, y: 2.2 },
    { x: 0, z: -425, y: 2.6 },
    { x: 20, z: -410 },
    { x: 20, z: -381, y: 2.4 },
    // Dschungelpfad: erst Schwünge, dann bergauf.
    { x: 37, z: -361, y: 2.8, breite: 13, art: 'weg' },
    { x: 63, z: -354, y: 3.4 },
    { x: 87, z: -370, y: 4.2 },
    { x: 100, z: -396, y: 5 },
    { x: 122, z: -410, y: 5.8 },
    // Hängebrücke über die Schlucht, schnurgerade aufs Totenkopfmaul zu: Man sieht den Schädel
    // die ganze Brücke lang vor sich. Brücke, Zunge und Höhle liegen auf einer Linie (Richtung
    // 0,970 / −0,243), weil Schädel und Höhlengang starre Modelle sind (buehne/maul.ts).
    { x: 143, z: -415.75, y: 7, breite: 11, art: 'bruecke' },
    { x: 162.39, z: -420.6, y: 7.4 },
    { x: 181.79, z: -425.45, y: 7.8 },
    // Die Zunge des Schädels ist die Rampe hinauf ins Maul (Robin, 07.12.2026). Die Höhen folgen
    // ihrer gemessenen Oberkante (höchstens 0,17 daneben), sonst sänke man ein oder schwebte.
    { x: 201.2, z: -430.3, y: 9.3, breite: 12, art: 'weg' },
    { x: 220.6, z: -435.15, y: 11.4 },
    // Durch den Schädel in die Schatzhöhle mit Truhen. Schnurgerade, weil der Durchgang
    // als gerader Schnitt im Felsmodell liegt (Buchtwelt) — eine Kurve stieße innen an den Fels.
    { x: 240, z: -440, y: 13.6, breite: 14, art: 'tunnel' },
    { x: 252, z: -443, y: 13.6 },
    { x: 264, z: -446, y: 13.7 },
    { x: 276, z: -449, y: 13.7 },
    { x: 288, z: -452, y: 13.6 },
    // Abfahrt in Schwüngen hinunter zur Oberstadt. Der erste Punkt liegt noch auf der Höhlengeraden:
    // Sonst biegt der Spline schon im Tunnel ab, und die Höhlenachse passt nicht mehr zum Schnitt.
    { x: 300, z: -455, y: 13.3, breite: 14, art: 'weg' },
    { x: 318, z: -444, y: 12.3 },
    { x: 326, z: -398, y: 11 },
    { x: 331, z: -365, y: 9 },
    { x: 318, z: -338, y: 7.4 },
    { x: 320, z: -307, y: 6.2 },
    { x: 307, z: -279, y: 5 },
    { x: 283, z: -252, y: 3.8 },
    { x: 252, z: -231, y: 2.6 },
    { x: 222, z: -209, y: 1.8 },
    // Oberstadt: eine lange Gasse in weiten Bögen zurück zum Hafen.
    { x: 198, z: -183, y: 1.2, breite: 13, art: 'stadt' },
    { x: 174, z: -143, y: 0.8 },
    { x: 140, z: -113, y: 0.6 },
    { x: 100, z: -91 },
    { x: 70, z: -63 },
    { x: 52, z: -26 },
    { x: 41, z: 11 },
    { x: 24, z: 33 },
    { x: 7, z: 30, breite: 20, art: 'platz' },
    { x: 0, z: 14 },
  ],
  turbos: [
    { bei: PB.steg + 1.5, quer: 0 },
    { bei: PB.steg + 3.6, quer: 2.5 },
    { bei: PB.strand + 1.6, quer: -2.5 },
    { bei: PB.strand + 3.2, quer: 2.5 },
    { bei: PB.abfahrt + 2.5, quer: 0 },
    { bei: PB.stadt + 3.5, quer: -2.5 },
  ],
  wuerfel: [{ bei: PB.gasse + 0.4 }, { bei: PB.steg + 0.6 }, { bei: PB.strand + 2.4 }, { bei: PB.dschungel + 1.5 }, { bei: PB.abfahrt + 0.6 }, { bei: PB.stadt + 1.6 }],
  schanzen: [
    // Die Rampe am Stegende: Absprung zum Gleitflug.
    { bei: PB.gleiten - 0.5, quer: 0, kraft: 1.5 },
    // Eine Kuppe in der Abfahrt: Hüpfer, und wer mag, ein Trick.
    { bei: PB.abfahrt + 4.5, quer: 0, kraft: 0.85 },
  ],
  // Kein Aufwind mehr: Seit dem 09.12. geht es nach dem Gleitflug in die Wasserstrecke, und der Aufwind trug das Kart
  // so hoch (16), dass es über den ganzen Tauchgang hinwegsegelte.
  aufwinde: [],
  hindernisse: [
    // Fässer rollen quer über den Steg (vom Hafenkran).
    { art: 'fass', bei: PB.steg + 2.4, quer: -3, takt: 5, versatz: 0 },
    { art: 'fass', bei: PB.steg + 2.4, quer: 3, takt: 5, versatz: 2.5 },
    // Stehende Hindernisse auf Geraden, zum Drumherumfahren (Robin, 07.12.2026: „einfach einen parkenden
    // Heuwagen“). Nie vor einer scharfen Kurve und nie in den ersten 100 Einheiten nach dem Start.
    { art: 'parkt', bei: 19.0, quer: -0.5, takt: 1, versatz: 0, modell: 'kisten' },
    // Sperren (Robin, 07.12.): Wie der Leuchtturm verengen sie die Fahrbahn wirklich — eine Hälfte zu oder
    // beide Ränder, sodass nur die Mitte frei bleibt. Man muss sich vorher entscheiden und rumdriften.
    { art: 'parkt', bei: 43.5, quer: 0.5, sperre: 0.5, takt: 1, versatz: 0, modell: 'kisten' },
    { art: 'parkt', bei: 49.6, quer: -0.5, takt: 1, versatz: 0, modell: 'karren' },
  ],
};

/*
 * Bergwerk (07.12.2026, für den ersten vollen Cup; Robin wählte „Bergwerk und Piratenbucht“).
 * Rund 2.600 Einheiten, gut 100 s je Runde: die lange Strecke im Pokal (Robin: „eine der
 * Strecken kann gerne auch mal 90–120 Sekunden gehen“). Bis zur Passstraße waren es 1.640.
 *
 * Bergdorf (Start) → Dorfgasse → Serpentinen den Hang hinauf, die Lorenbahn daneben
 * (Fässer rollen vom Förderturm herab) → Holzbrücke über die Schlucht → Stollen in den
 * Berg → Kaverne: halbe Steilkurve abwärts um die Glutgrube mit den Kristallen → Stollen
 * hinaus → Passstraße: zwei Kehren hinauf ins Massiv bis unter die Schneegrenze → lange
 * Abfahrt an der Ostflanke mit Hüpfer übers Lorengleis → zurück durchs Dorf.
 *
 * Die Kaverne ist eine Kuppel (Bergwelt) mit Löchern genau dort, wo die Stollen
 * hineinführen. Ihre Steilkurve ist eine Wendel; die Querneigung steht auf jedem Punkt,
 * weil `auffuellen` sie nicht weiterträgt.
 */
/** Stellen im Bergwerk-Plan (Index der Stützpunkte), damit Turbos und Würfel lesbar bleiben. */
const BW = { gasse: 2, serpentine: 6, kehre: 9, hang: 11, bruecke: 15, stollen: 20, kaverne: 26, ausgang: 35, pass: 38, kehre1: 44, kehre2: 51, passhoehe: 58, abfahrt: 61, dorf: 79 };
/** Der Plan ist in runden Zahlen gezeichnet und dann gestreckt: Ungestreckt dauerte die Runde nur 60 s. */
const BW_MASS = 1.12;
const KAVERNE_ROH = { x: -10, z: -370, r: 36 };
/** Mitte und Halbmesser der Kaverne (auch für die Kuppel in der Bergwelt), gestreckt wie der Plan. */
export const KAVERNE = { x: KAVERNE_ROH.x * BW_MASS, z: KAVERNE_ROH.z * BW_MASS, r: KAVERNE_ROH.r * BW_MASS } as const;
const STEILKURVE = wendel(KAVERNE_ROH.x, KAVERNE_ROH.z, KAVERNE_ROH.r, 90, 270, 9.6, 4, 22.5).map((p, i) => ({ ...p, neigung: 0.16, ...(i === 0 ? { art: 'mauer' as const, breite: 16 } : {}) }));

export const BERGWERK: Streckenplan = {
  kennung: 'bergwerk',
  name: 'Bergwerk',
  welt: 'berg',
  breite: 13,
  runden: 3,
  abgrund: 0,
  // Kein See, aber die Brückenpfeiler stehen auf „Wasser − 0,5“: so reichen sie bis auf den Schluchtgrund (−6).
  wasser: -5.6,
  punkte: ([
    // Dorfplatz mit Start/Ziel, die Gerade zielt nach Norden auf den Berg.
    { x: 0, z: 0, y: 0.3, breite: 20, art: 'platz' },
    { x: 0, z: -36 },
    // Dorfgasse: Fachwerkhäuser, eine Kurve nach Westen.
    { x: -3, z: -66, breite: 13, art: 'stadt' },
    { x: -18, z: -92 },
    { x: -42, z: -104 },
    { x: -70, z: -100 },
    // Serpentinen: erst nach Westen hinauf, Kehre, dann nach Osten am Hang entlang.
    { x: -98, z: -96, y: 0.8, art: 'weg' },
    { x: -126, z: -104, y: 2.4 },
    { x: -150, z: -122, y: 4.2 },
    { x: -166, z: -144, y: 5.6 },
    { x: -162, z: -170, y: 6.8 },
    { x: -140, z: -184, y: 8 },
    { x: -110, z: -190, y: 9.4 },
    { x: -78, z: -194, y: 11 },
    { x: -46, z: -198, y: 12.4 },
    // Holzbrücke über die Schlucht.
    { x: -22, z: -200, y: 13.2, breite: 11, art: 'bruecke' },
    { x: 8, z: -203, y: 13.8 },
    { x: 38, z: -205, y: 14.2 },
    { x: 60, z: -210, y: 14.8, breite: 13, art: 'weg' },
    { x: 78, z: -226, y: 15.6 },
    // Stollen: geschwungen und abwärts in den Berg.
    { x: 88, z: -248, y: 16, art: 'tunnel' },
    { x: 90, z: -276, y: 15 },
    { x: 80, z: -302, y: 13.4 },
    { x: 60, z: -322, y: 11.6 },
    { x: 36, z: -334, y: 10.2 },
    // Kaverne: Der Stollen endet an der Kuppelwand, dann die halbe Steilkurve hinab.
    { x: 14, z: -334, y: 9.9, breite: 16, art: 'mauer', neigung: 0.08 },
    ...STEILKURVE,
    // Stollen hinaus nach Osten. Er beginnt noch in der Kaverne (Abstand zur Mitte ~49 bei Kuppelrand ~54):
    // Sonst läge zwischen Steilkurve und Stollenmund ein Stück offene Fahrbahn genau im Kuppelrand.
    { x: 12, z: -407.5, y: 4.1, breite: 13, art: 'tunnel' },
    { x: 22, z: -408, y: 4 },
    { x: 50, z: -404, y: 3.8 },
    // Passstraße: am Fuß des Massivs nach Osten, dann zwei Kehren hinauf. Die Schenkel liegen 60 auseinander:
    // Dazwischen bleibt ein Grat stehen, sonst sähe man von der einen Kehre auf die Fahrbahn der nächsten.
    { x: 78, z: -400, y: 4.4, art: 'weg' },
    { x: 108, z: -401, y: 5.4 },
    { x: 138, z: -410, y: 6.6 },
    { x: 166, z: -424, y: 7.8 },
    { x: 194, z: -436, y: 9 },
    { x: 222, z: -442, y: 10.2 },
    // Erste Kehre (links herum).
    { x: 248, z: -442, y: 11.2 },
    { x: 266, z: -452, y: 11.9 },
    { x: 277, z: -469, y: 12.5 },
    { x: 268, z: -486, y: 13.1 },
    { x: 250, z: -496, y: 13.8 },
    { x: 226, z: -497, y: 14.8 },
    { x: 202, z: -495, y: 15.8 },
    // Zweite Kehre (rechts herum).
    { x: 182, z: -496, y: 16.6 },
    { x: 164, z: -506, y: 17.2 },
    { x: 153, z: -523, y: 17.8 },
    { x: 162, z: -540, y: 18.4 },
    { x: 180, z: -550, y: 19.1 },
    { x: 206, z: -552, y: 20.2 },
    { x: 232, z: -550, y: 21.2 },
    // Passhöhe, dann der Bogen nach Süden.
    { x: 258, z: -546, y: 22 },
    { x: 284, z: -536, y: 22.4 },
    { x: 306, z: -518, y: 22 },
    // Abfahrt an der Ostflanke: lange Bögen zurück ins Tal, mittendrin der Hüpfer übers Lorengleis.
    { x: 320, z: -494, y: 21.2 },
    { x: 326, z: -466, y: 20 },
    { x: 326, z: -436, y: 18.8 },
    { x: 322, z: -406, y: 17.4 },
    { x: 314, z: -376, y: 16 },
    { x: 310, z: -346, y: 14.6 },
    { x: 314, z: -316, y: 13.2 },
    { x: 320, z: -288, y: 11.8 },
    { x: 318, z: -258, y: 10.4 },
    { x: 306, z: -232, y: 9 },
    { x: 284, z: -212, y: 7.6 },
    { x: 256, z: -200, y: 6.2 },
    { x: 226, z: -196, y: 5 },
    { x: 196, z: -194, y: 3.8 },
    { x: 166, z: -190, y: 2.8 },
    { x: 140, z: -178, y: 2 },
    { x: 118, z: -158, y: 1.5 },
    { x: 100, z: -132, y: 1.1 },
    // Zurück durchs Dorf zum Platz.
    { x: 70, z: -90, y: 0.6, art: 'stadt' },
    { x: 52, z: -60 },
    { x: 40, z: -28 },
    { x: 28, z: 2 },
    { x: 16, z: 24 },
    { x: 4, z: 30, y: 0.3, breite: 20, art: 'platz' },
    { x: 0, z: 16 },
  ] satisfies Stuetze[]).map((p) => ({ ...p, x: p.x * BW_MASS, z: p.z * BW_MASS })),
  turbos: [
    { bei: BW.hang + 2.5, quer: 0 },
    { bei: BW.bruecke + 1, quer: 0 },
    { bei: BW.pass + 2.5, quer: 0 },
    { bei: BW.abfahrt + 1.5, quer: -2.5 },
    { bei: BW.abfahrt + 4.5, quer: 2.5 },
    { bei: BW.abfahrt + 12.5, quer: 0 },
    { bei: BW.dorf + 1.5, quer: 0 },
  ],
  wuerfel: [
    { bei: BW.gasse + 0.5 },
    { bei: BW.serpentine + 1.5 },
    { bei: BW.bruecke + 3.5 },
    { bei: BW.kaverne + 3 },
    { bei: BW.pass + 0.5 },
    { bei: BW.kehre2 - 1.5 },
    { bei: BW.passhoehe + 0.5 },
    { bei: BW.abfahrt + 10.5 },
    { bei: BW.dorf + 2.5 },
  ],
  schanzen: [
    // Kuppe übers Lorengleis in der Abfahrt.
    { bei: BW.abfahrt + 7.6, quer: 0, kraft: 0.9 },
  ],
  aufwinde: [],
  hindernisse: [
    // Fässer rollen vom Förderturm den Hang hinab quer über die Serpentine.
    { art: 'fass', bei: BW.hang + 1.4, quer: -3, takt: 5, versatz: 0 },
    { art: 'fass', bei: BW.hang + 1.4, quer: 3, takt: 5, versatz: 2.5 },
    // Stehende Hindernisse auf Geraden, zum Drumherumfahren (Robin, 07.12.2026: „einfach einen parkenden
    // Heuwagen“). Nie vor einer scharfen Kurve und nie in den ersten 100 Einheiten nach dem Start.
    { art: 'parkt', bei: 40.8, quer: 0.5, takt: 1, versatz: 0, modell: 'heuwagen' },
    // Sperren (Robin, 07.12.): Wie der Leuchtturm verengen sie die Fahrbahn wirklich — eine Hälfte zu oder
    // beide Ränder, sodass nur die Mitte frei bleibt. Man muss sich vorher entscheiden und rumdriften.
    { art: 'parkt', bei: 64, quer: -0.5, sperre: 0.5, takt: 1, versatz: 0, modell: 'faesser' },
    { art: 'parkt', bei: 78.4, quer: -0.66, sperre: 0.34, takt: 1, versatz: 0, modell: 'karren' },
    { art: 'parkt', bei: 78.4, quer: 0.66, sperre: 0.34, takt: 1, versatz: 0, modell: 'kisten' },
  ],
};

/**
 * Burghof bei Nacht (Robin, 07.12.2026, nach dem Abend-Versuch: „machen das jetzt erstmal auch als Map rein und
 * Scheinwerfer einbauen“): dieselbe Strecke in der blauen Stunde — Laternen, leuchtende Fenster, Scheinwerfer.
 * Nur Licht und Kulisse sind anders; deshalb kein eigener Plan, sondern der Burghof mit `nacht`.
 */
export const BURGHOF_NACHT: Streckenplan = { ...BURGHOF_RING, kennung: 'burgnacht', name: 'Burghof bei Nacht', nacht: true };

/*
 * Sofies Bauernhof (Robin, 08.12.2026: „die krasseste Map bisher“, Bauplan docs/KART-SOFIE.md).
 * Die erste Strecke mit drei Höhenebenen und zwei Innenräumen:
 *
 * Hofallee (Start, Hofebene 8) → Hofplatz (Rechtskurve um die Linde) → Erdrampe hinauf zur Hocheinfahrt der
 * Bergscheune → Heuboden (14, innen, S-Kurve zwischen Heustapeln) → Sprung durch die Heuluke hinunter in den
 * Kuhstall (8, innen) → Kälberwiese → Hühnerhof → Pferdekoppel (Sand, Cavaletti) → Maisfeld → Schweinesuhle →
 * Silo-Wendel hinauf (26) → Förderband-Brücke quer über die Hofallee (Kreuzung oben) → Gleitflug über den
 * Ententeich → Landung mitten auf Sofies Fußballplatz im Bachtal → Bachfurt an der Wassermühle → Schafhang mit
 * zwei Haarnadeln hinauf → Obstgarten, unter der Förderband-Brücke durch (Kreuzung unten) → Zielkehre in die Allee.
 *
 * Neu gegenüber allen Karten: Die Zielkurve ist eine Kehre aus dem Obstgarten, kein Platz; man landet oben im
 * Gebäude und fällt durch die Luke nach unten; die Strecke kreuzt sich selbst. Innenräume und Fassaden baut die
 * Hofwelt (buehne/Hofwelt.tsx) selbst, Tripo-Modelle sind nur Ausstattung — eine geschlossene Tripo-Hülle zum
 * Durchfahren war beim Totenkopf der Bucht der Ärger.
 */
/**
 * Der Plan ist in runden Zahlen gezeichnet und dann gestaucht (das Bergwerk ist gestreckt): Ungestaucht war die
 * Runde 2.880 lang, die Bots brauchten 118 s statt der gewünschten ~90 s.
 */
const SF_MASS = 0.8;
const sf = (x: number, z: number): { x: number; z: number } => ({ x: x * SF_MASS, z: z * SF_MASS });
/** Höhe der Hofebene. */
export const HOFEBENE = 8;
/** Silo-Wendel: 450° gegen den Uhrzeigersinn (von oben) um die Zwillingssilos, von der Hofebene auf die Silokrone. */
export const SILO = { ...sf(95, 20), r: 24 * SF_MASS } as const;
const SILOWENDEL = wendel(95, 20, 24, 0, -450, HOFEBENE, 26, 30).map((p, i) => ({ ...p, neigung: -0.12, ...(i === 0 ? { art: 'bruecke' as const, breite: 11 } : {}) }));
/** Mitte des Fußballplatzes im Bachtal (lange Seite Nord–Süd); der Gleitflug landet auf dem Mittelkreis. */
export const FUSSBALLPLATZ = { ...sf(-272, 6), laenge: 62, breite: 40, y: 1.9 } as const;
/**
 * Die Bergscheune (Fahrtrichtung Ost): oben der Heuboden mit Hocheinfahrt über die Erdrampe, darunter ebenerdig die
 * Wagenremise. Robin (08.12.2026): „Bahn trennt sich auf 2 Höhen und kommt dann wieder zusammen … man kann unten und
 * oben wo reinfahren“ — oben über Rampe, Heuboden und Lukensprung, unten durch die Remise; beide enden im Kuhstall.
 */
// 38 breit: Am Westgiebel liegen Hocheinfahrt (Rampe mit Dammmauer) und Remisentor nebeneinander, und bei 34
// stand entweder die Nordwand in der Rampe oder die Dammmauer in der Remise (Strahltest 08.12.).
export const BERGSCHEUNE = { x0: 146 * SF_MASS, x1: 256 * SF_MASS, z: -235 * SF_MASS, breit: 38 * SF_MASS, boden: 14 } as const;
export const KUHSTALL = { x0: 256 * SF_MASS, x1: 382 * SF_MASS, z: -232 * SF_MASS, breit: 22 * SF_MASS, boden: HOFEBENE } as const;

const SF_ROH: Stuetze[] = [
  // A Hofallee mit Start/Ziel: lange Gerade nach Norden, sie zielt auf die Bergscheune.
  { x: 0, z: 0, y: HOFEBENE, breite: 17, art: 'weg' },
  { x: 0, z: -60 },
  { x: 0, z: -120 },
  { x: 0, z: -165 },
  // B Hofplatz: Rechtskurve um die alte Linde. Hier teilt sich die Bahn (unten: Remise, Nebenweg).
  { x: 4, z: -196, breite: 18, art: 'platz' },
  { x: 20, z: -219 },
  { x: 44, z: -231 },
  // C Erdrampe: biegt nach Norden aus und steigt zur Hocheinfahrt.
  { x: 70, z: -248, breite: 13, art: 'weg' },
  { x: 96, z: -258, y: 9.4 },
  { x: 120, z: -260, y: 11.6 },
  // Die letzten beiden Punkte liegen so, dass die Bahn mittig durch die Hocheinfahrt kommt: Vorher querte sie
  // den Westgiebel schräg an der Nordecke, und die Scheunenwand ragte gut einen Meter in die Fahrspur (Strahltest 08.12.).
  { x: 137, z: -249, y: 13.4 },
  { x: 151, z: -241, y: 14 },
  // D Heuboden: innen, S-Kurve zwischen den Heustapeln, genau über der Remise.
  { x: 164, z: -238, breite: 12, art: 'scheune' },
  { x: 184, z: -229 },
  { x: 204, z: -239 },
  { x: 224, z: -229 },
  { x: 240, z: -232 },
  // E Heuluke: Pflichtsprung hinunter in den Stall (die Fahrbahn fällt um 6).
  { x: 252, z: -232, art: 'kante' },
  { x: 264, z: -232, y: HOFEBENE, art: 'scheune' },
  // F Kuhstall-Futtergang, raus durchs Stalltor.
  { x: 292, z: -232 },
  { x: 320, z: -232 },
  { x: 350, z: -232 },
  { x: 376, z: -230 },
  // G Kälberwiese.
  { x: 398, z: -220, breite: 15, art: 'weide' },
  { x: 414, z: -198 },
  { x: 418, z: -168 },
  { x: 410, z: -140 },
  // H Hühnerhof: enge Zaun-Schikane.
  { x: 392, z: -118, breite: 12 },
  { x: 402, z: -94 },
  { x: 420, z: -74 },
  { x: 412, z: -50 },
  // I Pferdekoppel: Sandweg an der Reitbahn, zwei Cavaletti als Hüpfer.
  { x: 396, z: -26, breite: 15, art: 'strand' },
  { x: 392, z: 4 },
  { x: 398, z: 34 },
  { x: 394, z: 62 },
  { x: 376, z: 86 },
  { x: 348, z: 97 },
  // J Maisfeld: Zickzack zwischen den Maiswänden.
  { x: 316, z: 100, breite: 12, art: 'feld' },
  { x: 286, z: 112 },
  { x: 254, z: 102 },
  { x: 222, z: 113 },
  { x: 190, z: 104 },
  { x: 160, z: 110 },
  // K Schweinesuhle: Kurve nach Norden zur Silo-Wendel.
  { x: 136, z: 102, breite: 14, art: 'weg' },
  { x: 122, z: 78 },
  { x: 119, z: 48 },
  // L Silo-Wendel hinauf.
  ...SILOWENDEL,
  // M Förderband-Brücke nach Westen, quer über Allee und Obstgarten.
  { x: 66, z: -4, y: 26, breite: 10, art: 'bruecke' },
  { x: 30, z: -4 },
  { x: -10, z: -4 },
  { x: -50, z: -4 },
  { x: -88, z: -4 },
  // N Gleitflug über den Ententeich ins Bachtal.
  { x: -104, z: -4, y: 25.4, breite: 22, art: 'gleiter' },
  { x: -150, z: -2, y: 17 },
  { x: -196, z: 2, y: 9 },
  { x: -232, z: 5, y: 3.6 },
  // O Landung mitten auf dem Fußballplatz, quer über den Mittelkreis, dann die Bachfurt.
  { x: -254, z: 6, y: FUSSBALLPLATZ.y, breite: 16, art: 'weg' },
  { x: -290, z: 6 },
  { x: -322, z: 8, y: 1.4 },
  { x: -346, z: 8, y: 0.8 },
  { x: -370, z: 2, y: 1.1 },
  // P Schafhang: zwei Haarnadeln hinauf auf die Hofebene.
  { x: -386, z: -24, y: 1.6, breite: 14, art: 'weide' },
  { x: -374, z: -54, y: 2.6 },
  { x: -346, z: -70, y: 3.4 },
  { x: -302, z: -78, y: 4.3 },
  { x: -270, z: -92, y: 5 },
  { x: -264, z: -114, y: 5.4 },
  { x: -282, z: -128, y: 5.8 },
  { x: -322, z: -132, y: 6.4 },
  { x: -352, z: -144, y: 7 },
  { x: -360, z: -164, y: 7.4 },
  { x: -340, z: -180, y: 7.8 },
  { x: -300, z: -182, y: HOFEBENE },
  // Q Obstgarten, unter der Förderband-Brücke durch, Zielkehre in die Allee.
  { x: -250, z: -176, breite: 14, art: 'weg' },
  { x: -200, z: -168 },
  { x: -150, z: -158 },
  { x: -106, z: -138 },
  { x: -70, z: -108 },
  { x: -50, z: -72 },
  { x: -44, z: -36 },
  { x: -44, z: 2 },
  { x: -42, z: 38 },
  { x: -32, z: 64 },
  { x: -10, z: 78 },
  { x: 6, z: 62, breite: 17 },
  { x: 3, z: 30 },
];
const SF_PUNKTE: Stuetze[] = SF_ROH.map((p) => ({ ...p, ...sf(p.x, p.z) }));
/** Stellen im Plan (Index der Stützpunkte), damit Turbos, Würfel und Hindernisse lesbar bleiben. */
const SF = (() => {
  const nach = (x: number, z: number): number => SF_ROH.findIndex((p) => p.x === x && p.z === z);
  return {
    hofplatz: nach(4, -196),
    teilung: nach(44, -231),
    rampe: nach(70, -248),
    heuboden: nach(164, -238),
    stall: nach(264, -232),
    stall2: nach(292, -232),
    kaelber: nach(398, -220),
    koppel: nach(396, -26),
    mais: nach(316, 100),
    suhle: nach(136, 102),
    band: nach(66, -4),
    gleiten: nach(-104, -4),
    platz: nach(-254, 6),
    hang: nach(-386, -24),
    obst: nach(-250, -176),
  };
})();

export const SOFIES_HOF: Streckenplan = {
  kennung: 'sofie',
  name: 'Sofies Bauernhof',
  welt: 'hof',
  breite: 15,
  runden: 3,
  abgrund: 0,
  wasser: 0.45,
  seen: [
    // Ententeich unter dem Gleitflug.
    [
      { x: -124, z: -34 },
      { x: -170, z: -44 },
      { x: -214, z: -30 },
      { x: -226, z: 8 },
      { x: -206, z: 40 },
      { x: -160, z: 46 },
      { x: -126, z: 26 },
    ].map((p) => sf(p.x, p.z)),
    // Der Bach durchs Bachtal; die Furt liegt knapp darüber (Fahrbahn 0,8).
    [
      { x: -352, z: -260 },
      { x: -338, z: -260 },
      { x: -336, z: 220 },
      { x: -354, z: 220 },
    ].map((p) => sf(p.x, p.z)),
  ],
  punkte: SF_PUNKTE,
  nebenwege: [
    {
      // Unten durch die Wagenremise unter dem Heuboden: geradeaus und eben, aber ohne Turbo und Lukensprung.
      // Oben ist man mit Rampen-Turbo und Trick-Landung etwas schneller.
      punkte: (
        [
          // Bis zur Gabelung der Rampe noch Hofpflaster: Begann die Erde schon an der Teilung, lag sie als
          // breiter oranger Keil mitten auf dem Pflaster (Rundgang 08.12.).
          { x: 44, z: -231, y: HOFEBENE, art: 'platz' },
          // Die Remise liegt im Süden der Scheune, damit die Dammmauer der Rampe nördlich davon Platz hat.
          { x: 72, z: -231, art: 'weg' },
          { x: 104, z: -227 },
          { x: 132, z: -225 },
          { x: 152, z: -225, art: 'scheune' },
          { x: 184, z: -226 },
          { x: 216, z: -228 },
          { x: 246, z: -231 },
          { x: 272, z: -232 },
          { x: 292, z: -232 },
        ] satisfies Stuetze[]
      ).map((p) => ({ ...p, ...sf(p.x, p.z) })),
      breite: 11,
      art: 'weg',
      von: SF.teilung,
      bis: SF.stall2,
    },
  ],
  turbos: [
    { bei: 1.5, quer: 0 },
    { bei: SF.rampe + 1.5, quer: 0 },
    { bei: SF.stall + 2, quer: 0 },
    { bei: SF.koppel + 2.5, quer: -3 },
    { bei: SF.band + 1.5, quer: 0 },
    { bei: SF.obst + 2.5, quer: 0 },
  ],
  wuerfel: [
    { bei: SF.hofplatz + 0.5 },
    { bei: SF.heuboden + 2.5 },
    { bei: SF.kaelber + 2 },
    { bei: SF.koppel + 4.5 },
    { bei: SF.suhle + 0.5 },
    { bei: SF.band + 3 },
    { bei: SF.platz + 2 },
    { bei: SF.hang + 7.5 },
    { bei: SF.obst + 5.5 },
  ],
  schanzen: [
    // Zwei Cavaletti in der Koppel.
    { bei: SF.koppel + 1.4, quer: 0, kraft: 0.8 },
    { bei: SF.koppel + 3.6, quer: 0, kraft: 0.8 },
  ],
  aufwinde: [{ bei: SF.gleiten + 1.3, quer: 0, radius: 8 }],
  hindernisse: [
    // Der Heuwagen quert im Obstgarten (wird zum Traktor mit Anhänger).
    { art: 'heuwagen', bei: SF.obst + 3.5, quer: 0, takt: 9, versatz: 0 },
    // Kühe auf dem Schafhang (werden zur Schafherde).
    { art: 'kuh', bei: SF.hang + 3, quer: -0.3, takt: 11, versatz: 0 },
    { art: 'kuh', bei: SF.hang + 3.3, quer: 0.35, takt: 13, versatz: 5 },
  ],
};

/*
 * Weihnachtsmarkt (Robins Wahl, Abstimmung 09.12.2026; Bauplan docs/KART-WEIHNACHTSMARKT.md), die zweite Strecke von
 * Cup 2 nach Sofies Hof: eine verschneite Altstadt bei Abendlicht, dicht wie eine Häuserschlucht.
 *
 * Marktgasse mit Buden (Start unter dem Schwibbogen) → mitten durch das Erdgeschoss der riesigen Weihnachtspyramide
 * (darüber drehen sich ihre Stockwerke) → Glühweingasse nach Osten (Schikane) → Lebkuchenhaus-Tunnel nach Süden →
 * zugefrorener Marktplatz (Eis: Man rutscht) im Bogen um den großen Christbaum → Rathausecke und durchs innere
 * Stadttor → Untere Gasse nach Westen mit Fässern → Kirchplatz → Zielkehre in die Marktgasse.
 *
 * Abkürzung über die Dächer: Am Ende der Glühweingasse führt eine Bretterrampe auf die Firste, ein Laufsteg der
 * Kaminkehrer quer über den Häuserblock und das Dach des Lebkuchenhauses — vom Giebel springt man auf das Eis.
 *
 * Höhe 0 ist die Gasse; die Welt (buehne/Marktwelt.tsx) baut Häuserreihen, Pyramide, Lebkuchenhaus und Tor selbst.
 */
/** Wie bei Sofie in runden Zahlen gezeichnet, dann gestreckt: Ungestreckt fuhren die Bots die Runde in 60 s statt ~85 s. */
const WM_MASS = 1.4;
const wm = (x: number, z: number): { x: number; z: number } => ({ x: x * WM_MASS, z: z * WM_MASS });
/** Mitte der Weihnachtspyramide; die Marktgasse fährt durch ihr Erdgeschoss. */
export const PYRAMIDE = { ...wm(-150, -205), r: 15 } as const;
/** Der große Christbaum mitten auf dem zugefrorenen Marktplatz. */
export const CHRISTBAUM = wm(232, -108);
/** Das Lebkuchenhaus über dem Tunnel (Fahrt nach Süden); oben läuft der Dachsteg der Abkürzung über den First. */
export const LEBKUCHENHAUS = { x: 232 * WM_MASS, z0: -262 * WM_MASS, z1: -200 * WM_MASS, breit: 24 } as const;
/** Höhe des Dachstegs über die Firste. */
export const DACHSTEG = 11;
/** Der Marktplatz als Eisfläche (Vieleck von oben); dort hat die Fahrbahn wenig Griff. */
export const EISPLATZ: readonly { x: number; z: number }[] = [
  { x: 200, z: -186 },
  { x: 278, z: -180 },
  { x: 300, z: -120 },
  { x: 288, z: -52 },
  { x: 232, z: -26 },
  { x: 176, z: -40 },
  { x: 166, z: -110 },
].map((p) => wm(p.x, p.z));

const WM_ROH: Stuetze[] = [
  // A Marktgasse mit Start/Ziel: Buden beidseits, die Gerade zielt auf die Pyramide.
  { x: -150, z: 0, y: 0, breite: 17, art: 'platz' },
  { x: -150, z: -60 },
  { x: -150, z: -120 },
  { x: -150, z: -170 },
  // B Durch das Erdgeschoss der Weihnachtspyramide (die Pfeiler stehen außen, über einem drehen sich die Stockwerke).
  { x: -150, z: -205, breite: 16 },
  { x: -148, z: -240 },
  // Pyramidenplatz: Rechtskurve nach Osten.
  { x: -136, z: -272, breite: 17 },
  { x: -108, z: -294 },
  { x: -70, z: -302 },
  // C Glühweingasse: eng zwischen Häusern und Buden, eine Schikane.
  { x: -30, z: -300, breite: 13, art: 'gasse' },
  { x: 8, z: -290 },
  { x: 44, z: -304 },
  { x: 82, z: -296 },
  { x: 120, z: -302 },
  { x: 160, z: -300 },
  // Ecke zum Lebkuchenhaus: Rechtskehre nach Süden.
  { x: 196, z: -296 },
  { x: 222, z: -284 },
  // D Lebkuchenhaus-Tunnel.
  { x: 232, z: -262, breite: 12, art: 'tunnel' },
  { x: 232, z: -232 },
  { x: 232, z: -202 },
  // E Zugefrorener Marktplatz: weiter Bogen links um den Christbaum, man rutscht.
  { x: 236, z: -178, breite: 24, art: 'eis' },
  { x: 262, z: -152 },
  { x: 276, z: -112 },
  { x: 266, z: -70 },
  { x: 236, z: -48 },
  { x: 198, z: -46 },
  // F Rathausecke, dann durchs innere Stadttor nach Süden.
  { x: 168, z: -24, breite: 16, art: 'platz' },
  { x: 156, z: 10 },
  { x: 150, z: 40, breite: 12, art: 'tunnel' },
  { x: 146, z: 62 },
  // G Untere Gasse nach Westen: Glühweinfässer rollen, Kistenstapel verengen sie.
  { x: 128, z: 88, breite: 14, art: 'gasse' },
  { x: 92, z: 98 },
  { x: 52, z: 92 },
  { x: 12, z: 104 },
  { x: -28, z: 96 },
  { x: -64, z: 106 },
  // H Kirchplatz: Bogen um die Kirche, dann die Zielkehre nach Norden in die Marktgasse.
  { x: -100, z: 118, breite: 16, art: 'platz' },
  { x: -136, z: 116 },
  { x: -158, z: 92 },
  { x: -156, z: 56 },
  { x: -151, z: 26, breite: 17 },
];
const WM_PUNKTE: Stuetze[] = WM_ROH.map((p) => ({ ...p, ...wm(p.x, p.z) }));
const WM = (() => {
  const nach = (x: number, z: number): number => WM_ROH.findIndex((p) => p.x === x && p.z === z);
  return {
    pyramide: nach(-150, -205),
    platz: nach(-136, -272),
    gasse: nach(-30, -300),
    abzweig: nach(120, -302),
    tunnel: nach(232, -262),
    eis: nach(236, -178),
    eis2: nach(262, -152),
    rathaus: nach(168, -24),
    unten: nach(128, 88),
    kirche: nach(-100, 118),
  };
})();

export const WEIHNACHTSMARKT: Streckenplan = {
  kennung: 'weihnachtsmarkt',
  name: 'Weihnachtsmarkt',
  welt: 'markt',
  breite: 15,
  runden: 3,
  abgrund: 0,
  punkte: WM_PUNKTE,
  nebenwege: [
    {
      // Über die Dächer: Bretterrampe aus der Glühweingasse hinauf, Laufsteg über die Firste des Häuserblocks und das
      // Lebkuchenhaus, am Giebel ein Sprung hinunter aufs Eis. Kürzer als Gasse, Kehre und Tunnel, aber schmal und
      // ohne Bande am Absprung — wer schief springt, landet neben der Bahn.
      punkte: (
        [
          { x: 120, z: -302, y: 0, art: 'gasse' },
          { x: 138, z: -292, art: 'bruecke' },
          { x: 156, z: -280, y: 3.5 },
          { x: 174, z: -268, y: 7.5 },
          { x: 192, z: -258, y: DACHSTEG },
          { x: 212, z: -250 },
          { x: 230, z: -240 },
          { x: 232, z: -222 },
          { x: 232, z: -206 },
          // Absprung vom Giebel des Lebkuchenhauses: Die Bahn fällt um 11 aufs Eis.
          { x: 232, z: -196, art: 'kante' },
          { x: 236, z: -178, y: 0, art: 'eis' },
          { x: 262, z: -152 },
        ] satisfies Stuetze[]
      ).map((p) => ({ ...p, ...wm(p.x, p.z) })),
      breite: 9,
      art: 'gasse',
      von: WM.abzweig,
      bis: WM.eis2,
    },
  ],
  turbos: [
    { bei: 1.5, quer: 0 },
    { bei: WM.platz + 1.5, quer: 0 },
    { bei: WM.tunnel + 1, quer: 0 },
    { bei: WM.rathaus + 0.5, quer: 3 },
    { bei: WM.kirche + 3.3, quer: 0 },
  ],
  wuerfel: [
    { bei: WM.pyramide - 0.8 },
    { bei: WM.gasse + 1.5 },
    { bei: WM.eis + 3 },
    { bei: WM.unten + 1.5 },
    { bei: WM.unten + 4.5 },
    { bei: WM.kirche + 1.5 },
  ],
  schanzen: [
    // Eine Schneewehe am Kirchplatz als Hüpfer.
    { bei: WM.kirche + 0.6, quer: -3, kraft: 0.8 },
  ],
  hindernisse: [
    // Glühweinfässer rollen durch die Untere Gasse.
    { art: 'fass', bei: WM.unten + 2.3, quer: -3, takt: 5, versatz: 0 },
    { art: 'fass', bei: WM.unten + 2.3, quer: 3, takt: 5, versatz: 2.5 },
    // Kistenstapel vor den Buden verengen die Gasse abwechselnd links und rechts.
    { art: 'parkt', modell: 'kisten', bei: WM.unten + 1, quer: 0.62, sperre: 0.38, takt: 1, versatz: 0 },
    { art: 'parkt', modell: 'faesser', bei: WM.unten + 3.5, quer: -0.62, sperre: 0.38, takt: 1, versatz: 0 },
  ],
};

/*
 * Eisberg-Gletscher (Cup 3, 09.12.2026; Bauplan docs/KART-EISBERG.md): die Heimat der Pinguine. Robin wollte „mehr
 * Strecken bis zu einem Cup 3“ und ließ offen, welche — gewählt wurden Eisberg und Vulkan wie die Golf-Welten.
 *
 * Iglu-Dorf am Ufer (Start nach Osten) → Eisschollen-Brücke über die Bucht → Schneepiste am Ostufer → Serpentine den
 * Gletscher hinauf → Gletscherplateau mit zwei Spalten (Holzbrücken) → Eishöhle mit leuchtenden Kristallen →
 * Eisrutsche in Steilkurven hinunter (Abschnittsart `eis`: man rutscht) → Sprungschanze und Gleitflug über die
 * zugefrorene Lagune → Landung vor dem Dorf, zurück zum Start.
 *
 * Höhe 0 ist das Schelfeis am Ufer, die Bucht liegt bei −1,2; die Welt (buehne/Gletscherwelt.tsx) baut Gletscher,
 * Spalten, Höhle, Iglus und Schollen um die Fahrbahn herum.
 */
/** In runden Zahlen gezeichnet, dann gestreckt (wie Sofie und Weihnachtsmarkt). */
const EB_MASS = 1.6;
const eb = (x: number, z: number): { x: number; z: number } => ({ x: x * EB_MASS, z: z * EB_MASS });
/** Höhe des Gletscherplateaus. */
export const PLATEAU = 26;
/** Wasserlinie der Bucht und der Lagune. */
export const EIS_WASSER = -1.2;
/** Gletscherspalten quer zur Fahrbahn (Mitte und Richtung der Spalte), die Brücken führen darüber. */
export const SPALTEN: readonly { x: number; z: number; tx: number; tz: number; lang: number }[] = [
  { ...eb(74, -221), tx: 0.25, tz: 1, lang: 90 },
  { ...eb(-14, -240), tx: -0.2, tz: 1, lang: 80 },
];
/** Die Bucht (Wasser unter der Schollenbrücke) und die Lagune unter dem Gleitflug, als Vielecke von oben. */
export const BUCHT: readonly { x: number; z: number }[] = [
  { x: -30, z: 26 },
  { x: 40, z: 24 },
  { x: 120, z: 30 },
  { x: 150, z: 52 },
  { x: 175, z: 120 },
  { x: 140, z: 190 },
  { x: 20, z: 200 },
  { x: -60, z: 170 },
  { x: -60, z: 70 },
].map((p) => eb(p.x, p.z));
export const LAGUNE: readonly { x: number; z: number }[] = [
  { x: -168, z: -90 },
  { x: -150, z: -66 },
  { x: -150, z: -40 },
  { x: -164, z: -26 },
  { x: -200, z: -28 },
  { x: -222, z: -50 },
  { x: -214, z: -84 },
].map((p) => eb(p.x, p.z));

const EB_ROH: Stuetze[] = [
  // A Iglu-Dorf mit Start/Ziel: festgefahrener Schnee zwischen Iglus, die Gerade zielt nach Osten aufs Meer.
  { x: -110, z: 0, y: 0.6, breite: 17, art: 'schnee' },
  { x: -72, z: 0 },
  { x: -36, z: 4 },
  // B Eisschollen-Brücke: Bohlen von Scholle zu Scholle in weitem Bogen über die Bucht.
  { x: -8, z: 18, breite: 13, art: 'bruecke' },
  { x: 10, z: 46, y: 1 },
  { x: 36, z: 74 },
  { x: 72, z: 88 },
  { x: 108, z: 80 },
  { x: 134, z: 58 },
  { x: 150, z: 30, y: 0.8 },
  // C Ostufer: Schneepiste, dann die Serpentine den Gletscher hinauf.
  { x: 162, z: 2, y: 1.2, breite: 15, art: 'schnee' },
  { x: 168, z: -30, y: 3 },
  { x: 160, z: -62, y: 6 },
  { x: 132, z: -80, y: 9 },
  { x: 98, z: -76, y: 11.5 },
  { x: 72, z: -92, y: 14 },
  { x: 76, z: -124, y: 17 },
  { x: 108, z: -142, y: 20 },
  { x: 140, z: -160, y: 22.5 },
  { x: 144, z: -194, y: 24.5 },
  // D Gletscherplateau nach Westen: zwei Spalten mit Holzbrücken.
  { x: 120, z: -214, y: PLATEAU },
  { x: 90, z: -219, breite: 12, art: 'bruecke' },
  { x: 60, z: -223 },
  { x: 36, z: -228, breite: 15, art: 'schnee' },
  { x: 8, z: -236 },
  { x: -4, z: -239, breite: 12, art: 'bruecke' },
  { x: -26, z: -241 },
  { x: -46, z: -236, breite: 15, art: 'schnee' },
  // E Eishöhle: eine Linkskurve unter der Kristallkuppel nach Süden.
  { x: -66, z: -222, breite: 14, art: 'tunnel' },
  { x: -90, z: -212 },
  { x: -112, z: -192 },
  { x: -120, z: -164 },
  // F Eisrutsche: steil hinunter in Steilkurven, kaum Griff.
  { x: -112, z: -140, y: 24, breite: 17, art: 'eis' },
  { x: -82, z: -126, y: 22.5, neigung: -0.12 },
  { x: -64, z: -104, y: 21 },
  { x: -76, z: -80, y: 19.5, neigung: 0.12 },
  { x: -106, z: -72, y: 18 },
  { x: -124, z: -96, y: 16.8, neigung: -0.1 },
  { x: -150, z: -112, y: 15.8 },
  // G Schanze am Rutschenende, Gleitflug über die Lagune nach Süden.
  { x: -176, z: -108, y: 15, breite: 15, art: 'schnee' },
  { x: -196, z: -92, y: 15.2 },
  { x: -196, z: -70, y: 15.6, breite: 22, art: 'gleiter' },
  { x: -186, z: -40, y: 7 },
  // H Landung am Dorfrand, Bogen zurück auf den Dorfplatz.
  { x: -176, z: -14, y: 0.6, breite: 16, art: 'schnee' },
  { x: -160, z: 6 },
  { x: -136, z: 6, breite: 17 },
];
const EB_PUNKTE: Stuetze[] = EB_ROH.map((p) => ({ ...p, ...eb(p.x, p.z) }));
/** Stellen im Plan (Stützpunkt-Index) für Turbos, Würfel und die Welt. */
export const EB = (() => {
  const nach = (x: number, z: number): number => EB_ROH.findIndex((p) => p.x === x && p.z === z);
  return {
    schollen: nach(-8, 18),
    ufer: nach(162, 2),
    serpentine: nach(160, -62),
    plateau: nach(120, -214),
    spalte1: nach(90, -219),
    spalte2: nach(-4, -239),
    abzweig: nach(-46, -236),
    hoehle: nach(-66, -222),
    rutsche: nach(-112, -140),
    rutsche2: nach(-76, -80),
    schanze: nach(-196, -92),
    gleiter: nach(-196, -70),
    landung: nach(-176, -14),
  };
})();

export const EISBERG: Streckenplan = {
  kennung: 'eisberg',
  name: 'Eisberg-Gletscher',
  welt: 'gletscher',
  breite: 15,
  runden: 3,
  abgrund: 0,
  wasser: EIS_WASSER,
  seen: [BUCHT, LAGUNE],
  punkte: EB_PUNKTE,
  turbos: [
    { bei: 1.5, quer: 0 },
    { bei: EB.schollen + 4, quer: 0 },
    { bei: EB.serpentine + 3.5, quer: 2 },
    { bei: EB.plateau + 3.5, quer: 0 },
    { bei: EB.hoehle + 2, quer: -2 },
    { bei: EB.rutsche2 + 2.5, quer: 0 },
  ],
  wuerfel: [
    { bei: EB.schollen + 2 },
    { bei: EB.ufer + 1 },
    { bei: EB.serpentine + 5.5 },
    { bei: EB.plateau + 5 },
    { bei: EB.hoehle + 1 },
    { bei: EB.rutsche + 1.5 },
    { bei: EB.landung + 1 },
  ],
  schanzen: [
    // Die große Schanze am Ende der Rutsche: Absprung in den Gleitflug über die Lagune.
    { bei: EB.schanze - 0.4, quer: 0, kraft: 1.5 },
    // Eine Schneewehe auf dem Plateau als Hüpfer.
    { bei: EB.plateau + 4.5, quer: 3, kraft: 0.8 },
  ],
  hindernisse: [],
};

/*
 * Göttingen (Robins Wahl, Abstimmung 09.12.2026; Bauplan docs/KART-GOETTINGEN.md), die vierte Strecke des
 * Stern-Cups: die Universitätsstadt an einem sonnigen Sommertag. Robin wollte, dass man das Haus Brauweg 23 mit
 * dem Schild „Zentrale“ erkennt, und dass die Runde von Brauweg 3 über das Brauweg-Freibad zum Kiessee führt. Eine
 * Runde darf bis zu zwei Minuten dauern.
 *
 * Brauweg nach Osten (Start vor Brauweg 3, die Zentrale gleich links) → ins Freibad, auf einem Holzsteg zwischen
 * Schwimmer- und Sprungbecken hindurch → am Kiessee entlang und über einen Steg quer über die Nordbucht → Rampe hinauf
 * auf den Wall, die Lindenallee über den Dächern → Sprung hinunter in die Weender Straße → Markt mit Gänseliesel und
 * Altem Rathaus → Wilhelmsplatz mit der Aula → Bogen an der Sternwarte vorbei → zurück in den Brauweg.
 *
 * Abkürzung durch den Botanischen Garten: Vom Wilhelmsplatz quer über Kieswege und durch das Palmenhaus — kürzer
 * als der Bogen über die Sternwarte, aber der Kies bremst (`tempo`).
 *
 * Höhe 0 ist die Straße; den Wall als Damm, die Becken und den See baut die Welt (buehne/Goettingenwelt.tsx).
 */
/** In runden Zahlen gezeichnet, dann gestreckt wie Sofie und Weihnachtsmarkt: Mit 1,1 fuhr der Bot die Runde in 98 s statt ~115 s. */
const GOE_MASS = 1.3;
const goe = (x: number, z: number): { x: number; z: number } => ({ x: x * GOE_MASS, z: z * GOE_MASS });
/** Die Zentrale (Brauweg 23): links am Brauweg gleich hinter der Startlinie, Front zur Straße (nach Süden). */
export const ZENTRALE = goe(-262, 52);
/** Höhe der Wallkrone; die Welt schüttet den Damm darunter auf. */
export const WALLKRONE = 8;
/** Das Gänseliesel mitten auf dem Markt, innen in der Kurve. */
export const GAENSELIESEL = goe(-130, -114);
/** Die Becken des Freibads (Schwimmer westlich, Sprungbecken östlich des Holzstegs), achsparallel. */
export const BECKEN = [
  { x0: -96 * GOE_MASS, x1: -44 * GOE_MASS, z0: 112 * GOE_MASS, z1: 204 * GOE_MASS, art: 'schwimmer' },
  { x0: -28 * GOE_MASS, x1: 14 * GOE_MASS, z0: 124 * GOE_MASS, z1: 184 * GOE_MASS, art: 'springer' },
] as const;
/** Das Palmenhaus über der Abkürzung: Mitte des Glashauses, seine Länge längs der Fahrt und die Breite. */
export const PALMENHAUS = { ...goe(-275, -95), laenge: 40 * GOE_MASS, breit: 24 } as const;
/** Der Kiessee als Vieleck von oben. */
export const KIESSEE: readonly { x: number; z: number }[] = [
  { x: 100, z: 292 },
  { x: 150, z: 284 },
  { x: 200, z: 287 },
  { x: 250, z: 280 },
  { x: 292, z: 302 },
  { x: 322, z: 352 },
  { x: 304, z: 422 },
  { x: 232, z: 452 },
  { x: 150, z: 442 },
  { x: 95, z: 402 },
  { x: 74, z: 342 },
].map((p) => goe(p.x, p.z));

const GOE_ROH: Stuetze[] = [
  // A Brauweg nach Osten: Gründerzeitvillen mit Vorgärten, die Zentrale links gleich hinter dem Start.
  { x: -300, z: 80, y: 0, breite: 16, art: 'platz' },
  { x: -240, z: 80 },
  { x: -180, z: 82 },
  { x: -120, z: 78 },
  { x: -80, z: 80 },
  // B Rechts ins Freibad, auf dem Holzsteg zwischen den Becken nach Süden (wer runterfällt, landet im Wasser).
  { x: -50, z: 94 },
  { x: -36, z: 120, y: 0.55, breite: 11, art: 'bruecke' },
  { x: -36, z: 160 },
  { x: -36, z: 200 },
  // Liegewiese am Südtor.
  { x: -30, z: 228, y: 0, breite: 15, art: 'platz' },
  // C Am Ufer des Kiessees nach Osten, dann über den langen Steg quer über die Nordbucht.
  { x: -4, z: 252, breite: 14, art: 'weg' },
  { x: 40, z: 264 },
  { x: 78, z: 272 },
  { x: 106, z: 284, y: 1.2, breite: 12, art: 'bruecke' },
  { x: 150, z: 320 },
  { x: 200, z: 334 },
  { x: 250, z: 318 },
  { x: 286, z: 284, y: 0, breite: 14, art: 'weg' },
  { x: 316, z: 250 },
  { x: 330, z: 206 },
  // D Rampe hinauf auf den Wall, oben die Lindenallee im weiten Bogen nach Nordwesten.
  { x: 334, z: 166, y: 1 },
  { x: 334, z: 130, y: 3.5 },
  { x: 330, z: 95, y: 6.5 },
  { x: 324, z: 62, y: WALLKRONE, breite: 13, art: 'garten' },
  { x: 318, z: 20 },
  { x: 306, z: -30 },
  { x: 290, z: -80 },
  { x: 262, z: -128 },
  { x: 222, z: -165 },
  { x: 172, z: -190 },
  { x: 118, z: -200 },
  { x: 64, z: -198 },
  // Absprung von der Wallkrone hinunter in die Weender Straße.
  { x: 22, z: -190, art: 'kante' },
  // E Weender Straße (Fußgängerzone, Fachwerk) nach Südwesten.
  { x: -8, z: -182, y: 0, breite: 14, art: 'gasse' },
  { x: -36, z: -170 },
  { x: -60, z: -150 },
  { x: -78, z: -125 },
  // Markt: Bogen um das Gänseliesel, das Alte Rathaus dahinter.
  { x: -96, z: -96, breite: 20, art: 'platz' },
  { x: -124, z: -82 },
  { x: -156, z: -86 },
  { x: -180, z: -104 },
  // F Wilhelmsplatz mit der Aula.
  { x: -198, z: -134, breite: 16 },
  { x: -216, z: -165 },
  // Bogen um den Botanischen Garten an der Sternwarte vorbei, dann nach Süden zurück zum Brauweg.
  { x: -250, z: -195 },
  { x: -295, z: -202 },
  { x: -340, z: -182 },
  { x: -366, z: -132 },
  { x: -376, z: -70 },
  { x: -371, z: -10 },
  { x: -360, z: 40 },
  { x: -336, z: 72 },
];
const GOE_PUNKTE: Stuetze[] = GOE_ROH.map((p) => ({ ...p, ...goe(p.x, p.z) }));
const GOE = (() => {
  const nach = (x: number, z: number): number => GOE_ROH.findIndex((p) => p.x === x && p.z === z);
  return {
    freibad: nach(-36, 120),
    see: nach(-4, 252),
    steg: nach(106, 284),
    ufer: nach(286, 284),
    rampe: nach(334, 166),
    wall: nach(324, 62),
    sprung: nach(22, -190),
    weender: nach(-8, -182),
    markt: nach(-96, -96),
    aula: nach(-198, -134),
    abzweig: nach(-216, -165),
    sternwarte: nach(-295, -202),
    zurueck: nach(-360, 40),
  };
})();

export const GOETTINGEN: Streckenplan = {
  kennung: 'goettingen',
  name: 'Göttingen',
  welt: 'goettingen',
  breite: 15,
  runden: 3,
  abgrund: 0,
  // Wasser knapp unter der Straße: Becken und See sind Mulden im Boden (Goettingenwelt), ringsum bleibt es eben.
  wasser: -0.3,
  seen: [
    KIESSEE,
    ...BECKEN.map((b) => [
      { x: b.x0, z: b.z0 },
      { x: b.x1, z: b.z0 },
      { x: b.x1, z: b.z1 },
      { x: b.x0, z: b.z1 },
    ]),
  ],
  punkte: GOE_PUNKTE,
  nebenwege: [
    {
      // Durch den Botanischen Garten: Kieswege zwischen Beeten, mittendurch das Palmenhaus. Der Kies bremst, darum
      // spart der Weg nur wenig gegen den Bogen über die Sternwarte.
      punkte: (
        [
          { x: -216, z: -165, y: 0, art: 'garten' },
          { x: -240, z: -140 },
          { x: -258, z: -112, art: 'tunnel' },
          { x: -275, z: -95 },
          { x: -292, z: -78 },
          { x: -308, z: -52, art: 'garten' },
          { x: -326, z: -22 },
          { x: -345, z: 8 },
          { x: -360, z: 40, art: 'platz' },
        ] satisfies Stuetze[]
      ).map((p) => ({ ...p, ...goe(p.x, p.z) })),
      breite: 11,
      art: 'garten',
      von: GOE.abzweig,
      bis: GOE.zurueck,
      tempo: 0.8,
    },
  ],
  turbos: [
    { bei: 1.5, quer: 0 },
    { bei: GOE.freibad + 1, quer: 0 },
    { bei: GOE.steg + 1.5, quer: 0 },
    { bei: GOE.wall + 2.5, quer: 0 },
    { bei: GOE.weender + 1.5, quer: 0 },
    { bei: GOE.sternwarte + 2.5, quer: 0 },
  ],
  wuerfel: [
    { bei: 3.5 },
    { bei: GOE.see + 1 },
    { bei: GOE.ufer + 1.5 },
    { bei: GOE.wall + 5.5 },
    { bei: GOE.markt + 1.5 },
    { bei: GOE.sternwarte + 4.5 },
  ],
  schanzen: [
    // Absprung von der Wallkrone: Die Bahn fällt danach um 8 in die Weender Straße.
    { bei: GOE.sprung - 0.25, quer: 0, kraft: 1 },
  ],
  hindernisse: [
    // Marktkarren und Kistenstapel verengen die Weender Straße abwechselnd links und rechts.
    { art: 'parkt', modell: 'karren', bei: GOE.weender + 1.2, quer: 0.62, sperre: 0.38, takt: 1, versatz: 0 },
    { art: 'parkt', modell: 'kisten', bei: GOE.weender + 2.4, quer: -0.62, sperre: 0.38, takt: 1, versatz: 0 },
  ],
};

export const STRECKEN: Record<string, Streckenplan> = {
  burghof: BURGHOF_RING,
  wolkeninsel: WOLKENINSEL,
  piratenbucht: PIRATENBUCHT,
  bergwerk: BERGWERK,
  burgnacht: BURGHOF_NACHT,
  sofie: SOFIES_HOF,
  weihnachtsmarkt: WEIHNACHTSMARKT,
  eisberg: EISBERG,
  goettingen: GOETTINGEN,
};
