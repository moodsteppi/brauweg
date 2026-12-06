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
    // Fässer rollen den Hang zum Vorplatz hinunter, den Fahrern entgegen.
    { art: 'fass', bei: M + 6.4, quer: -3, takt: 5, versatz: 0 },
    { art: 'fass', bei: M + 6.4, quer: 3, takt: 5, versatz: 2.5 },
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
    { x: -57, z: -378, breite: 12, art: 'tunnel' },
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
    ...TURM,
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
  ],
};

export const STRECKEN: Record<string, Streckenplan> = { burghof: BURGHOF_RING, wolkeninsel: WOLKENINSEL };
