import type { Karte } from '../../karte';

/**
 * Burghof 6 — Der Thron steht auf einem Hügel, und das Loch liegt genau auf
 * seiner Kuppe.
 *
 * Der Abschluss des Burghofs ist eine Frage der Kraft: Zu wenig, und der
 * Ball rollt den Hang wieder herunter; zu viel, und er läuft über die Kuppe
 * hinweg. Wer schief anrollt, den drückt der Hang zur Seite weg.
 *
 *   y  1,7 bis 7,5 ─ die Thronnische: Rückwand und zwei Wangen. Was über die
 *          Kuppe läuft, prallt dort ab und bleibt in der Nische liegen —
 *          einen kurzen Putt vom Loch, nicht einen ganzen Saal.
 *   y  6 ─ die Kuppe mit dem Loch bei (7, 6); der Hügel ist 0,45 E hoch und
 *          läuft im Umkreis von 3,6 E aus
 *   y 12,5 bis 17,5 ─ fünf Säulen wie die Fünf auf dem Würfel. Die mittlere
 *          steht im Gang: Kein Abschlag sieht die Kuppe auf gerader Linie.
 *   y 21 ─ Abschlag
 *
 * Sicher: an der Mittelsäule vorbei bis an den Fuß des Hügels legen und von
 * dort gerade hinaufputten.
 * Abkürzung: über die Bande an den Säulen vorbei gleich auf den Hügel — das
 * gelingt nur mit genau der richtigen Kraft.
 *
 * Kisten: hinter den Säulen links und rechts und im Seitengang neben der
 * Nische.
 */
export const bahn: Karte = {
  id: 'neu-burghof-6-thronsaal',
  name: 'Der Thronsaal',
  schwierigkeit: 2,
  breite: 14,
  hoehe: 24,
  par: 3,
  schlagLimit: 8,
  zeitLimitS: 75,
  abschlaege: [
    [7, 21],
    [5.8, 21],
    [8.2, 21],
    [7, 22.2],
  ],
  loch: [7, 6],
  waende: [
    // Vier Säulen rahmen den Gang.
    { x: 3, y: 12.5, w: 1, h: 1 },
    { x: 10, y: 12.5, w: 1, h: 1 },
    { x: 3, y: 16.5, w: 1, h: 1 },
    { x: 10, y: 16.5, w: 1, h: 1 },
    // Die fünfte steht mitten im Gang: Kein Abschlag sieht die Kuppe auf gerader Linie.
    { x: 6.5, y: 14.5, w: 1, h: 1 },
    // Die Thronnische: Rückwand und zwei Wangen. Was über die Kuppe läuft, prallt hier ab und rollt nach vorn heraus.
    { x: 3, y: 1.7, w: 8, h: 0.6 },
    { x: 3, y: 2.3, w: 0.6, h: 5.2 },
    { x: 10.4, y: 2.3, w: 0.6, h: 5.2 },
  ],
  zonen: [],
  hoehen: [{ art: 'huegel', x: 7, y: 6, r: 3.6, hoch: 0.45 }],
  kisten: [
    [1.7, 14.8],
    [12.3, 14.8],
    [1.5, 5],
  ],
  dekor: 'wiese',
  kurs: 'burghof',
  thema: 'Burghof',
  beschreibung: 'Das Loch thront auf einem Hügel: Nur wer mit Gefühl hinaufputtet, bleibt oben.',
  tags: ['huegel', 'kraft', 'saeulen'],
};
