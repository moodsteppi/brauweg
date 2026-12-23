/**
 * Regal, Auswahl und Ablegen der Geschenke.
 *
 * Aufgabe: Das Alien öffnet das Regal, sieht je gewähltem, noch offenem Wunsch drei Dinge von brav bis
 * gefährlich, nimmt eines und stellt es ins Haus. Beim Griff ins Regal schaut es ALIEN.wegschauen Sekunden weg.
 *
 * Aktionen: { art: 'regal', auf } und { art: 'schenken', wunsch, ding }. `ding` muss zum Wunsch gehören.
 *   Danach hält das Alien { art: 'geschenk' }; lässt es über einem offenen Zimmer los (alien.greift wird falsch),
 *   steht das Ding dort, sonst bleibt es in der Hand.
 * Schreibt: welt.alien.regal, welt.alien.haelt (nur Art 'geschenk'), welt.wuensche.erfuellt; neue Möbel über
 *   stelleMoebel(..., { geschenktAm }). Größere Geschenke lassen eine leere 'kiste' zurück (für paket.ts).
 * Meldet: regal, geschenk, wunschErfuellt. Herzen über herzAendern(k, 1).
 * Zahlen: WUENSCHE, GESCHENKE (beide Nutzen je Ding), LIEFERUNG, ALIEN.wegschauen, MOEBEL.
 *
 * Wie es gemeint ist:
 *  - Vier Sekunden wegschauen kostet jedes Öffnen, auch das zweite. Wer umtauscht, legt das alte Ding zurück.
 *  - Der Wunsch ist erst erfüllt, wenn das Ding im Haus steht, nicht schon beim Nehmen.
 *  - Beim Gong steht ein Geschenk aus der Hand von selbst im Haus und zählt noch für den alten Tag.
 *  - Ist am gewünschten Ort kein Platz, steht es am nächsten freien, nie in Wand, Möbel oder Tür.
 * Nicht hier: was ein Geschenk im Haus bewirkt (handeln-mensch.ts, moebel.ts).
 */
import { alienWach } from './bewegung.js';
import { HAUS, beruehrt, grundflaeche, hausGrenzen, innenwaende, klemme, ueberlappen, umfeldFuer } from './haus.js';
import type {
  Aktion, GeschenkArt, Kontext, MoebelArt, Punkt, Rechteck, RegelteilFabrik, Teilsicht, Viertel, Welt, WunschArt,
} from './typen.js';
import { freierPlatz, herzAendern, stelleMoebel } from './welt.js';
import { ALIEN, LIEFERUNG, MENSCH, MOEBEL, WUENSCHE } from './werte.js';

// ---------------------------------------------------------------- Regal

/** Die gewählten Wünsche, die heute noch offen sind, mit ihren drei Dingen. */
const auswahl = ({ wuensche: { gewaehlt, erfuellt } }: Welt): { wunsch: WunschArt; dinge: GeschenkArt[] }[] =>
  gewaehlt.filter((_, i) => !erfuellt[i]).map((wunsch) => ({ wunsch, dinge: [...WUENSCHE[wunsch].dinge] }));

/** Frei heißt: nichts in der Hand außer einem Geschenk, das dann zurück ins Regal geht. */
function handFrei({ alien: a }: Welt): boolean {
  return (a.haelt === null || a.haelt.art === 'geschenk') && a.prueft === null && a.becher === null && a.kippt === null;
}

function oeffnen(k: Kontext): boolean {
  const { welt } = k, a = welt.alien, faecher = auswahl(welt);
  // Ohne offenen Wunsch bliebe das Regal leer. Dafür soll niemand vier Sekunden wegschauen müssen.
  if (a.regal.offen || welt.uhr.phase !== 'tag' || !alienWach(welt) || !handFrei(welt) || faecher.length === 0) return false;
  a.haelt = null;
  a.regal = { offen: true, wegBis: welt.zeit + ALIEN.wegschauen, auswahl: faecher };
  k.melde({ art: 'regal', auf: true });
  return true;
}

/** Zumachen holt den Blick nicht früher zurück, sonst wäre der Griff ins Regal kein Risiko. */
function schliessen(k: Kontext): boolean {
  const { regal } = k.welt.alien;
  if (!regal.offen) return false;
  regal.offen = false;
  regal.auswahl = [];
  k.melde({ art: 'regal', auf: false });
  return true;
}

function nehmen(k: Kontext, wunsch: WunschArt, ding: GeschenkArt): boolean {
  const { regal } = k.welt.alien;
  if (!regal.offen || !handFrei(k.welt) || !regal.auswahl.some((r) => r.wunsch === wunsch && r.dinge.includes(ding))) return false;
  k.welt.alien.haelt = { art: 'geschenk', ding, wunsch };
  return schliessen(k);
}

// ---------------------------------------------------------------- Platz im Haus

/** Flaches liegt auf dem Boden: Anderes darf darauf stehen. */
const flach = (art: MoebelArt): boolean => !MOEBEL[art].fest && MOEBEL[art].h < MENSCH.radius / 2;

/** Die Türen samt Platz davor und dahinter; auch die, die erst morgen aufgeht. */
const tueren: readonly Rechteck[] = [1, 2].map((i) => ({
  x: i * HAUS.zimmerBreite, z: (HAUS.tuer.von + HAUS.tuer.bis) / 2,
  b: HAUS.wandStaerke + 2 * LIEFERUNG.tuerFrei, t: HAUS.tuer.bis - HAUS.tuer.von,
}));

function hindernisse(welt: Welt, art: MoebelArt): Rechteck[] {
  // Mit allen Wänden, auch wo das Zimmer noch zu ist: Morgen steht dort eine, und das Sofa steckte darin.
  const waende: Rechteck[] = innenwaende(3);
  if (flach(art)) return waende;
  const stehend = welt.moebel.filter((m) => !flach(m.art) && !m.inDerHand && m.getragenVon === null).map((m) => grundflaeche(m));
  return [...waende, ...stehend, ...(MOEBEL[art].fest ? tueren : [])];
}

/**
 * Der freie Platz für dieses Ding, der dem Wunsch am nächsten liegt, notfalls um ein Viertel gedreht.
 * null: Im ganzen offenen Haus ist keiner. `meiden` sind weitere Flächen, etwa Figuren.
 */
export function lieferplatz(welt: Welt, art: MoebelArt, wunsch: Punkt, meiden: readonly Rechteck[] = []): (Punkt & { viertel: Viertel }) | null {
  const g = hausGrenzen(welt.zimmer), stoss = [...hindernisse(welt, art), ...meiden];
  let bester: (Punkt & { viertel: Viertel }) | null = null, weite = Infinity;
  for (const viertel of [0, 1] as const) {
    const { b, t } = grundflaeche({ art, x: 0, z: 0, viertel });
    const x0 = g.x0 + b / 2, x1 = g.x1 - b / 2, z0 = g.z0 + t / 2, z1 = g.z1 - t / 2;
    const versuche = (x: number, z: number): void => {
      const d = Math.hypot(x - wunsch.x, z - wunsch.z);
      if (d < weite - 1e-6 && !stoss.some((k) => ueberlappen({ x, z, b, t }, k))) { bester = { x, z, viertel }; weite = d; }
    };
    versuche(klemme(wunsch.x, x0, x1), klemme(wunsch.z, z0, z1));
    if (weite < LIEFERUNG.raster) return bester;
    for (let x = x0; x <= x1 + 1e-9; x += LIEFERUNG.raster) for (let z = z0; z <= z1 + 1e-9; z += LIEFERUNG.raster) versuche(x, z);
  }
  return bester;
}

/** Wem etwas auf den Kopf gestellt wurde, der steht danach daneben. */
function freistellen(welt: Welt, neu: readonly Rechteck[]): void {
  const { radius } = MENSCH;
  for (const f of welt.menschen) {
    // Wer versteckt ist, klettert oder oben auf dem Turm steht, steckt mit Absicht in einem Möbel.
    if (f.ort !== 'haus' || f.versteckIn !== null || f.zustand === 'klettert' || f.y > radius) continue;
    const trifft = (p: Punkt, k: Rechteck): boolean =>
      // Der zweite Vergleich fängt eine Mitte GENAU auf der Kante: Dort teilt kreisGegenRechteck() durch null.
      beruehrt(p.x, p.z, radius, k) || ueberlappen({ x: p.x, z: p.z, b: radius, t: radius }, k);
    if (!neu.some((k) => trifft(f, k))) continue;
    const { grenzen: g, hindernisse: alle } = umfeldFuer('haus', welt.zimmer, welt.moebel);
    let platz: Punkt | null = freierPlatz(welt, 'haus', f);
    if (alle.some((k) => trifft(platz!, k))) {
      platz = null;
      let weite = Infinity;
      for (let x = g.x0 + radius; x <= g.x1 - radius; x += LIEFERUNG.raster) for (let z = g.z0 + radius; z <= g.z1 - radius; z += LIEFERUNG.raster) {
        const d = Math.hypot(x - f.x, z - f.z);
        if (d < weite && !alle.some((k) => trifft({ x, z }, k))) { platz = { x, z }; weite = d; }
      }
    }
    if (platz) { f.x = platz.x; f.z = platz.z; }
  }
}

/** Stellt das Geschenk aus der Hand ins Haus. false: Es passt nirgends hin und bleibt in der Hand. */
function abstellen(k: Kontext, wunschort: Punkt): boolean {
  const { welt } = k, a = welt.alien;
  if (a.haelt?.art !== 'geschenk') return false;
  const { ding, wunsch } = a.haelt, platz = lieferplatz(welt, ding, wunschort);
  if (!platz) return false;
  const geschenktAm = welt.uhr.tag;
  a.haelt = null;
  const m = stelleMoebel(welt, ding, platz.x, platz.z, { viertel: platz.viertel, geschenktAm });
  const neu = MOEBEL[ding].fest ? [grundflaeche(m)] : [];
  if (LIEFERUNG.mitKiste.includes(MOEBEL[ding].gewicht)) {
    const figuren = welt.menschen.filter((f) => f.ort === 'haus').map((f) => ({ x: f.x, z: f.z, b: 2 * MENSCH.radius, t: 2 * MENSCH.radius }));
    // Zu voll für die Kiste: Dann nimmt das Alien sie gleich wieder mit. Das Geschenk zählt trotzdem.
    const stelle = lieferplatz(welt, 'kiste', platz, figuren);
    if (stelle) neu.push(grundflaeche(stelleMoebel(welt, 'kiste', stelle.x, stelle.z, { viertel: stelle.viertel, geschenktAm })));
  }
  freistellen(welt, neu);
  k.melde({ art: 'geschenk', ding, moebel: m.id, x: m.x, z: m.z });
  const i = welt.wuensche.gewaehlt.findIndex((w, n) => w === wunsch && !welt.wuensche.erfuellt[n]);
  if (i < 0) return true;
  welt.wuensche.erfuellt[i] = true;
  k.melde({ art: 'wunschErfuellt', wunsch, ding });
  herzAendern(k, 1);
  return true;
}

// ---------------------------------------------------------------- Regelteil

export const geschenke: RegelteilFabrik = () => {
  /** Drückte die Hand im vorigen Takt? Losgelassen ist erst, wer vorher drückte. */
  let drueckte = false;

  const ueberHaus = ({ zimmer, alien: { hand } }: Welt): boolean => {
    const g = hausGrenzen(zimmer);
    return hand.x >= g.x0 && hand.x <= g.x1 && hand.z >= g.z0 && hand.z <= g.z1;
  };

  return {
    name: 'geschenke',
    start(_k: Kontext): void {},
    schritt(k: Kontext, _dt: number): void {
      const { welt } = k, a = welt.alien;
      if (welt.uhr.phase !== 'tag') {
        schliessen(k);
        // Der Gong nimmt niemandem ein Geschenk weg, das schon in der Hand liegt.
        if (!welt.ergebnis) abstellen(k, a.hand);
        drueckte = false;
        return;
      }
      // Wer wegschaut oder schläft, dem öffnet die Welt die Hand (bewegung.ts). Das ist kein Loslassen.
      if (!alienWach(welt)) { drueckte = false; return; }
      if (drueckte && !a.greift && ueberHaus(welt)) abstellen(k, a.hand);
      drueckte = a.greift;
    },
    handeln(k: Kontext, _sitz: number, aktion: Aktion): boolean {
      if (aktion.art === 'regal') return aktion.auf ? oeffnen(k) : schliessen(k);
      return aktion.art === 'schenken' && nehmen(k, aktion.wunsch, aktion.ding);
    },
    // Regal und Hand gibt sicht.ts selbst weiter; was im Regal liegt, sieht nur das Alien.
    sicht(_k: Kontext): Teilsicht | null { return null; },
  };
};
