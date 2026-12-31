/** Zahlen der fünf Spiele Kippkasten, Echo, Halbieren, Schatten und Käfer. In werte.ts stehen sie mit den übrigen zusammen in KNACK. Orte im Feld KNACKFELD, Zeiten in Sekunden. */
export const KNACKZAHLEN = {
  /** Kästchen aus `seite` mal `seite` Fächern. So viele Drehungen braucht der kürzeste Weg hinaus, und mindestens so oft wechselt er die Richtung: Wer stur weiterdreht, kommt nie an. `faellt`: So lange nach der letzten Drehung ist er draußen, vorher sähe man ihn nicht mehr herausfallen. */
  kippkasten: { seite: 4, drehungen: { von: 3, bis: 5 }, wechsel: 2, faellt: 0.42 },
  /** `spult`: So lange läuft die Zeit zurück. `merkt`: Ab so vielen Schritten vergisst das Echo Umwege, sonst ließe sich sein Weg endlos strecken. */
  echo: { spalten: 7, zeilen: 3, spult: 0.45, merkt: 12 },
  /**
   * Eine Hälfte darf `von` bis `bis` Prozent haben. Bei einem Klecks ohne Buchten trifft das jeder Schnitt durch seinen Schwerpunkt, gleich in welcher Richtung.
   * `mitte` und `halb`: wo er liegt und wie weit er reicht. `krumm`: je Klecks, wie stark er verbeult ist und um wie viele Prozent man danebenliegt, wenn man ihn einfach in der Mitte teilt.
   * `strich`: Kürzer ist es nur ein Tippen. `rest`: Weniger ist kein Stück, sondern vorbeigeschnitten. `zeigt`: So lange liegen die Hälften auf den Schalen, `zuletzt` die vom letzten Klecks.
   */
  halbieren: {
    kleckse: 2, ecken: 30, mitte: [180, 52], halb: [80, 43], von: 44, bis: 56, strich: 30, rest: 3, zeigt: 0.7, zuletzt: 0.5, versuche: 60,
    krumm: [{ beulen: 0.2, schief: { von: 3, bis: 11 } }, { beulen: 0.34, schief: { von: 9, bis: 22 } }],
  },
  /**
   * Der Tisch von oben hinten gesehen: Bei `wand` stößt er an die Wand, die Lampe steht bei `lampe` (unter dem Rand der Karte). Dazwischen lassen sich die Dinge verschieben, `tisch` weit.
   * `genau`: So weit darf ein Schatten danebenliegen, quer in Einheiten der Karte und in der Größe als Anteil. `weg`: So weit daneben stehen zwei der drei am Anfang.
   */
  schatten: { wand: 88, lampe: [180, 170], tisch: { x: [34, 326], y: [99, 129] }, genau: { quer: 11, gross: 0.13 }, weg: { von: 34, bis: 80 }, halten: 0.35 },
  /**
   * Gerechnet in festen Schritten wie die Wippe. `feilen`: so viel braucht der Bügel. `warnt`: So lange vor der Pause wird die Blase groß. `erster`: Der erste Schnarcher ist lang, da liest man noch. `nachsicht`: So lange nach dem letzten Schnarcher hört er noch nichts.
   * Aufwecken kostet alles, was in diesem Schnarcher gefeilt ist, und dazu `verliert`: Wer nie loslässt, kommt keinen Strich weiter, wer sich einmal vertut, behält das meiste.
   */
  kaefer: { jeSekunde: 40, feilen: 1.8, verliert: 0.3, erster: { von: 1.1, bis: 1.4 }, schnarcht: { von: 0.7, bis: 1.3 }, pause: { von: 0.4, bis: 0.7 }, warnt: 0.4, nachsicht: 0.1, atemzuege: 9 },
} as const;
