/**
 * Die Bodenbilder der 3D-Kurse für die Draufsicht (Nochmal ansehen, Banner,
 * Rückfall ohne WebGL).
 *
 * **Warum es das gibt:** Der 2D-Zeichner kannte nur vier feste Stimmungen
 * nach `dekor`. Von oben sah deshalb jede Bahn der neuen Kurse aus wie eine
 * Burgwiese mit blauem Teich — auf dem Vulkan war die Lava blau und die Asche
 * beiger Sand, über den Wolken lag ein See. Jetzt nimmt die Draufsicht
 * dieselben Kacheln wie die Bühne (`neu/kurse3d.ts`): eigene Datei des Kurses,
 * sonst die Burghof-Datei mit dem Ersatzton, und bis ein Bild da ist die
 * Farbe der Kachel.
 *
 * **Kein three hier.** Der Zeichner läuft auch im Banner und auf Geräten ohne
 * WebGL; `stoffe.tsx` zöge three mit. Darum steht die Ordnerregel unten ein
 * zweites Mal (`kursordner` dort).
 *
 * Jedes Bild wird einmal je Kurs geladen, auf {@link KANTE} Pixel verkleinert
 * und mit seinem Ton malgenommen — genau wie `Stoff` die Farbe mit der Textur
 * malnimmt. Wer zeichnet, fragt nur `bodenbilder(kurs)` und vergleicht die
 * Fassung: Steigt sie, ist ein Bild dazugekommen und die statische Ebene
 * wird neu gemalt.
 */

import { type Kachelwahl, type Kurs3d, kursVon } from './neu/kurse3d';

/** Was die Draufsicht malt. `deckel` ist die Deckleiste auf den Banden — von oben sieht man von einer Wand nur sie. */
export type Bodenrolle = 'bahn' | 'bande' | 'deckel' | 'sand' | 'wasser' | 'eis';

/**
 * Welteinheiten je Kachel, dieselben Maße wie auf der Bühne: Boden 1/4
 * (`gelaendenetz`), Banden 1/2 (`gelaende`), Deckleiste 1/1,2, Flächenzonen
 * 1/3 (`zonen3d`). So liegt das Muster von oben so groß wie im Spiel.
 */
export const KACHEL_EINHEITEN: Readonly<Record<Bodenrolle, number>> = {
  bahn: 4,
  bande: 2,
  deckel: 1.2,
  sand: 3,
  wasser: 3,
  eis: 3,
};

/** Kantenlänge der verkleinerten Bilder: Eine 4-E-Kachel bei höchstens 64 px je Einheit (Zeichner) braucht nie mehr. */
const KANTE = 256;

const BILDER = '/golf/neu';

/** Ordner eines Kurses — wie `kursordner` in `stoffe.tsx`. */
function ordnerVon(kurs: Kurs3d): string {
  return kurs.ordner === '' ? BILDER : `${BILDER}/${kurs.ordner}`;
}

export interface Bodenstand {
  /** Die fertig getönten Bilder; was fehlt, malt der Zeichner in der Kachelfarbe. */
  bilder: Partial<Record<Bodenrolle, HTMLCanvasElement>>;
  /** Zählt hoch, sobald ein Bild dazukommt. */
  fassung: number;
}

const LEER: Bodenstand = { bilder: {}, fassung: 0 };
const lager = new Map<string, Bodenstand>();

/**
 * Zwei Hex-Töne malnehmen, wie three es mit Kachelton und Zusatzton tut.
 * `aufhellen` > 0 zieht das Ergebnis so weit Richtung Weiß.
 */
function malTon(a: string, b: string, aufhellen = 0): string {
  const za = Number.parseInt(a.slice(1), 16);
  const zb = Number.parseInt(b.slice(1), 16);
  let aus = '#';
  for (const schub of [16, 8, 0]) {
    const k = (((za >> schub) & 255) * ((zb >> schub) & 255)) / 255;
    aus += Math.round(k + (255 - k) * aufhellen).toString(16).padStart(2, '0');
  }
  return aus;
}

function leuchtdichte(farbe: string): number {
  const z = Number.parseInt(farbe.slice(1), 16);
  return ((z >> 16) & 255) * 0.3 + ((z >> 8) & 255) * 0.59 + (z & 255) * 0.11;
}

function ladeBild(url: string): Promise<HTMLImageElement | null> {
  return new Promise((fertig) => {
    const bild = new Image();
    bild.decoding = 'async';
    bild.onload = () => fertig(bild);
    // Fehlt die Datei (der Dev-Server liefert dann HTML), springt der Ersatz ein — kein Fehler.
    bild.onerror = () => fertig(null);
    bild.src = url;
  });
}

function getoent(bild: HTMLImageElement, ton: string): HTMLCanvasElement | null {
  const k = document.createElement('canvas');
  k.width = KANTE;
  k.height = KANTE;
  const c = k.getContext('2d');
  if (c === null) return null;
  c.drawImage(bild, 0, 0, KANTE, KANTE);
  if (ton.toLowerCase() !== '#ffffff') {
    c.globalCompositeOperation = 'multiply';
    c.fillStyle = ton;
    c.fillRect(0, 0, KANTE, KANTE);
    // Multiply füllt auch durchsichtige Stellen; die Form des Bildes wieder ausstanzen.
    c.globalCompositeOperation = 'destination-in';
    c.drawImage(bild, 0, 0, KANTE, KANTE);
    c.globalCompositeOperation = 'source-over';
  }
  return k;
}

/**
 * Die Bilder eines Kurses für die Draufsicht. Der erste Aufruf stößt das
 * Laden an und gibt sofort zurück; was noch fehlt, fehlt eben.
 */
export function bodenbilder(kennung: string): Bodenstand {
  // Kein DOM (Tests, Server): Der Zeichner malt dann nur Farben.
  if (typeof document === 'undefined' || typeof Image === 'undefined') return LEER;
  const da = lager.get(kennung);
  if (da) return da;
  const stand: Bodenstand = { bilder: {}, fassung: 0 };
  lager.set(kennung, stand);

  const kurs = kursVon(kennung);
  const geladen = new Map<string, Promise<HTMLImageElement | null>>();
  const hole = (url: string): Promise<HTMLImageElement | null> => {
    let p = geladen.get(url);
    if (!p) {
      p = ladeBild(url);
      geladen.set(url, p);
    }
    return p;
  };
  /** Eigene Datei, sonst Ersatz — mit dem Ton, den die Bühne dazu nimmt. */
  const quelle = (wahl: Kachelwahl): Promise<{ bild: HTMLImageElement; ton: string } | null> => {
    const eigen = wahl.datei === null ? Promise.resolve(null) : hole(`${ordnerVon(kurs)}/${wahl.datei}.webp`);
    return eigen.then((b) => {
      if (b) return { bild: b, ton: wahl.ton ?? '#ffffff' };
      if (wahl.ersatz === undefined) return null;
      return hole(`${BILDER}/${wahl.ersatz}.webp`).then((e) => (e ? { bild: e, ton: wahl.ersatzTon ?? '#ffffff' } : null));
    });
  };
  const k = kurs.kacheln;
  const auftraege: [Bodenrolle, Kachelwahl, string][] = [
    ['bahn', k.bahn, '#ffffff'],
    ['bande', k.bande, '#ffffff'],
    // Die Deckleiste ist die Bandenkachel, zusätzlich mit dem Ton der Leiste (gelaende.tsx).
    ['deckel', k.bande, kurs.deckleiste.ton],
    ['sand', k.sand, '#ffffff'],
    ['wasser', k.wasser, '#ffffff'],
    ['eis', k.eis, '#ffffff'],
  ];
  for (const [rolle, wahl, zusatz] of auftraege) {
    void quelle(wahl).then((q) => {
      if (q === null) return;
      let ton = malTon(q.ton, zusatz);
      /*
       * Helle Flächen (Wolkendecke, Schnee) sind auf der Bühne abgetönt, damit
       * die pralle Sonne sie nicht zu reinem Weiß ausbrennt. Von oben ohne Licht
       * wirkte derselbe Ton graublau — hier also nur halb so stark.
       */
      if (leuchtdichte(wahl.farbe) > 200) ton = malTon(ton, '#ffffff', 0.5);
      const bild = getoent(q.bild, ton);
      if (bild === null) return;
      stand.bilder[rolle] = bild;
      stand.fassung += 1;
    });
  }
  return stand;
}
