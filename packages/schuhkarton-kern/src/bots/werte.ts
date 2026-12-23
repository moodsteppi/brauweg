/**
 * Alle Zahlen der Bots. Getrennt von ../werte.ts, denn sie sind keine Spielregeln: Wer hier dreht, macht die Bots
 * geschickter oder ungeschickter, nicht das Spiel leichter. Paare [von, bis] werden mit k.zufall() gezogen.
 *
 * Es gibt nur eine Stufe. Zeiten in Sekunden, Strecken in Hausmetern.
 */
export type Spanne = readonly [von: number, bis: number];

/** Was für beide Rollen gilt: So schnell ist ein Mensch am Gerät. */
export const HAND = {
  /** Abstand zwischen zwei Blicken auf die eigene Sicht; dazwischen ändert sich keine Eingabe. */
  denken: [0.18, 0.28] as Spanne,
  /** Vom Sehen bis zum ersten Handeln bei etwas Unerwartetem. */
  reaktion: [0.28, 0.6] as Spanne,
  /** Zwischen zwei Knopfdrücken, und vom Ankommen bis zum Drücken. */
  druck: [0.3, 0.6] as Spanne,
} as const;

export const MENSCH_BOT = {
  /** Kurz überlegen, bevor das Nächste beginnt. */
  pause: [0.3, 1.5] as Spanne,
  pauseNachts: [0.2, 0.7] as Spanne,
  /** Wie eng ein Schritt des Wegs ist, im Haus und auf dem Tisch. */
  raster: 0.25,
  rasterTisch: 0.5,
  /** So nah geht der Bot heran; der Knopf reicht etwas weiter. */
  greifweite: 0.7,
  /** So oft kommt ein kleiner Umweg dazu, ab dieser Entfernung, so weit daneben und so lange höchstens. */
  umweg: { anteil: 0.25, ab: 2.5, weite: 1.1, dauer: 1.5 },
  /** Höchstens so schnell (Meter je Sekunde) läuft er nachts: Leiser ist kein Schritt mehr zu hören. */
  schleichen: 1.4,
  /** Kommt er so lange nicht so weit voran, geht er zur Seite; nach so vielen Malen lässt er es bleiben. */
  fest: { dauer: 1.5, weg: 0.2, mal: 3, ausweichen: 0.8 },
  /** Länger bleibt er an nichts dran. */
  arbeitDauer: 22,
  wunsch: { erster: [1.5, 6] as Spanne, zweiter: [0.8, 2.5] as Spanne, laune: 0.8, stimme: 0.6 },
  /** Zappeln: Abstand zwischen zwei Tippern. Schneller als HEBEN.zappelPause zählte ohnehin nicht. */
  zappeln: [0.3, 0.55] as Spanne,
  /** Die Hand macht Angst, wenn sie tiefer als `hoch` und näher als `nah` ist. Ab `fort` ist sie wieder weg. */
  gefahr: { hoch: 2.6, nah: 1.7, fort: 3, versteckBis: 3.2, ruhe: [1.2, 3.5] as Spanne, flucht: 0.9 },
  /** Mit dieser Wahrscheinlichkeit schlüpft er noch heraus, wenn sein Versteck geprüft wird. */
  herausschluepfen: 0.5,
  /** So lange wartet er, dass das Alien wegsieht, bevor er Material holt. */
  geduld: [4, 12] as Spanne,
  /** `knapp`: So weit bleibt er unter der Reichweite. Mehr geht am Bett nicht, näher als etwa 0,6 m kommt dort niemand heran. */
  graben: { laut: [0.65, 0.95] as Spanne, leise: 0.35, zuZweitBis: 0.3, ende: 1, knapp: 0.02 },
  /** Kiste: ab wann er sich in die Nähe stellt, wie oft er schon nachts einsteigt, und wie oft er sich vor den Augen des Alien traut. */
  kiste: { naehe: 14, nachts: 0.55, vorlauf: 0.3, mut: 0.4 },
  turm: { luft: 0.35, ablage: 1.4, vorschub: 0.55 },
  /** Auf dem letzten Tag gibt es kein Warten auf die Nacht mehr. Ab hier (Rest in Sekunden) geht es trotz Blick los. */
  letzteChance: 28,
  schlendern: { warten: [0.5, 3] as Spanne, zimmerwechsel: 0.35 },
  zeichen: { anteil: 0.35, pause: 9, folgen: 7, still: 2.5, stampfen: [0.5, 1.8] as Spanne },
  /** Auf dem Tisch: Haken schlagen, so lang und so schräg (Anteil quer zur Laufrichtung). */
  haken: { dauer: [0.5, 1.2] as Spanne, quer: 0.75, becherNah: 1.5, kante: 5 },
} as const;

/** Was ein Vorhaben wert ist. Das Höchste gewinnt; `laune` streut, damit nicht alle dasselbe tun. */
export const NUTZEN = {
  hinaus: 100, klettern: 95, seilAnbringen: 90, stapeln: 82, kiste: 78, graben: 74, helfen: 66, material: 60, ruf: 56,
  naheKiste: 48, vorrat: 44, schieben: 42, fernseher: 38, nutzen: 20, schlendern: 16, laune: 12,
  /** Jemand anders ist näher dran. */
  andererNaeher: 26,
  /** Je Meter Weg. */
  weg: 0.8,
} as const;

export const ALIEN_BOT = {
  /** Höhe und Tiefe, in der die Hand ruht: vor dem Haus, damit sie nichts verdeckt. */
  ruhe: { y: 5, z: 7.5 },
  schweben: 2.2,
  /** So lange ruht der Blick auf einer Stelle. */
  verweilen: [1.4, 3.8] as Spanne,
  /** Ungenau ist auch der beste Finger (Meter). */
  zittern: 0.12,
  /** Von den bekannten Wünschen bis zum Griff ins Regal, und vor dem offenen Regal. */
  regal: [2, 9] as Spanne,
  waehlen: [0.6, 1.8] as Spanne,
  /** brav, mittel, gefährlich. Vorsichtig wird es, wenn ein Loch gefunden wurde. */
  dinge: { sonst: [0.42, 0.33, 0.25], vorsichtig: [0.62, 0.28, 0.1] },
  /**
   * Verdacht je Möbel: Was ihn nährt, wie er nachlässt (je Sekunde), und ab wann geprüft wird. Nachtlärm allein bleibt
   * knapp unter der Schwelle: Er nennt nur das Zimmer. Erst mit einer zweiten Beobachtung wird daraus eine Prüfung.
   */
  verdacht: {
    nachtlaerm: 0.11, nachtHoechstens: 1.4, imLicht: 1.8, verschwunden: 1.1, verschwundenNach: 4, nah: 1.3,
    verlust: 0.006, ab: [1.5, 2.6] as Spanne, knapp: 0.8,
  },
  pruefen: { frueh: 6, abstand: 1, dauer: 5 },
  /** Hochheben: frühestens nach, Abstand dazwischen, höchstens je Tag, und wie oft es Auffälligem nachgeht. */
  heben: { frueh: 14, pause: [22, 50] as Spanne, jeTag: 2, anteil: 0.35, halten: [2, 4.5] as Spanne, dauer: 4, voraus: 0.2 },
  /** Kippen: nur einmal je Runde, deshalb erst spät oder gegen einen fertigen Turm. */
  kippen: { abTag: 3, verdacht: 3.2, turmStufen: 3 },
  /** Die Kiste vor dem Abholen: schütteln (Anteil, wie lange vorher) und, wenn er daran denkt, bis zuletzt hinsehen. */
  kiste: {
    anteil: 0.6, vorher: [4.6, 10] as Spanne, achtsam: 0.65, hinsehen: 5.5, nah: 1.4, heben: 0.5, verschwunden: 1.2,
    pruefen: 0.6, pruefenBis: 2.6, handBereit: 1, vorherAnderes: 1,
    keinRegal: 12,
  },
  turmSehen: [0.8, 2.6] as Spanne,
  becher: { reaktion: [0.45, 0.95] as Spanne, fehler: 0.55, nachsetzen: [0.25, 0.6] as Spanne, nah: 1.6, voraus: 0.5 },
  lampe: { schwenk: 1.6, wechsel: [0.7, 1.3] as Spanne },
} as const;
