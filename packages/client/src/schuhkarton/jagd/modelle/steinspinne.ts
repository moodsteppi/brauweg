/**
 * Die gesprühte Spinne aus Schriftzeichen: Jemand hat ein altes Zeichenbild vom Bildschirm Zeile für Zeile auf Schablonen übertragen und groß an die Steine gesprüht.
 * Zeichen und Raster stehen hier genau wie in der Vorlage, dazu nur die paar Zeichen der Bildschirmschrift, die darin vorkommen.
 *
 * Die Farbe ist Geometrie, kein Muster: So bleibt sie auch auf schwachen Handys scharf, wo die Muster klein sind. Jeder Strich wird auf die Steine zugeschnitten, über die er
 * geht (`deckeSteine` in steinwand.ts); in Fugen und Rissen ist keine Farbe, auf den gebrochenen Kanten ist sie dunkler.
 */
import { FLECK, lage, wuerfel, type Anstrich, type Bastler, type P2 } from '../../modelle/stil-haus';
import { deckeSteine, laengs, PLATTENTIEFE, type Himmel, type Steinplan } from './steinwand';

/** Zeile für Zeile die Vorlage. */
export const ZEILEN = [
  "              ,'            ,'",
  "             °             j'",
  "           •'             :'",
  "          d'  ,d$$?:.    d?",
  "         J' ,$$Z$$Ii:.  ª°",
  "        d7 j$$Z$$Sii:· d'",
  "        ?p SS$$$S?i:·.$'",
  "         °:?$Z$8S?:'.$'",
  '       dp, `ª?S?i:\',°',
  '       ?¨ª?,oS%.¨ ·',
  '    ,g%¬,.j$$$?i:·,iS$jp _',
  "   •?   ` 7ª?Si:' ¬.   ¨`ª?p,¬•·",
  "  j7  ,p:jb¨47·,j`47'",
  " d' .47' 7`¨? d7'  `$:",
  "?' j:'   `  `j?     `jL",
  ": :ª'        sL      `?k",
  '· :?         `jb       ¨j,_',
  "  j'           ?k        `ª:,",
  '  i             `?.          `·',
  '  :               :k',
  '  ·                `°.',
  '                      `',
] as const;
/** Die Bildschirmschrift: 16 Zeilen zu 8 Punkten, je Zeile zwei Stellen, der linke Punkt zuerst. */
export const SCHRIFT: Readonly<Record<string, string>> = {
  "'": '00181818300000000000000000000000', '`': '18180c00000000000000000000000000', ',': '0000000000000000000c0c0c18000000', '.': '000000000000000000000c0c00000000',
  ':': '000000000c0c0000000c0c0000000000', '·': '00000000000000000c00000000000000', '•': '0000000000000c1e1e0c000000000000', '°': '001c36361c0000000000000000000000',
  '¨': '00630000000000000000000000000000', _: '000000000000000000000000003f0000', '¬': '0000000000007f030303030000000000', 'ª': '001e36361f003f000000000000000000',
  '?': '00003e6363060c0c0c000c0c00000000', $: '0c0c3e6361603e030343633e0c0c0000', '%': '000000006163060c1830634300000000', 4: '0000060e1e36667f0606060f00000000',
  7: '00007f630303060c1818181800000000', 8: '00003e6363633e636363633e00000000', I: '00001e0c0c0c0c0c0c0c0c1e00000000', J: '00000f06060606066666663c00000000',
  L: '00007830303030303031337f00000000', S: '00003e6363301c060363633e00000000', Z: '00007f6143060c183060617f00000000', b: '00007030303c36333333333e00000000',
  d: '00000e06061e36666666663b00000000', g: '00000000003b66666666663e06663c00', i: '00000c0c001c0c0c0c0c0c1e00000000', j: '00000303000703030303030333331e00',
  k: '000070303033363c3c36337300000000', o: '00000000003e63636363633e00000000', p: '00000000006e33333333333e30307800', s: '00000000003e63301c06633e00000000',
};
/** So viele Punkte hat das ganze Bild, und so viel breiter als hoch ist einer: Die Vorlage ist ein Foto von einem Bildschirm. */
const BREIT = 32 * 8, HOCH = ZEILEN.length * 16, PUNKT = 1.077;

/** Ein Rechteck aus Punkten, von links oben gezählt, und das Zeichen, zu dem es gehört. */
export interface Strich { x: number; y: number; b: number; h: number; zeile: number; spalte: number }
/** Die Punkte aller Zeichen als möglichst wenige Rechtecke: Gleiche Striche untereinander sind eines. `grob` legt je zwei Punkte zusammen. */
export function striche(grob = false): Strich[] {
  const aus: Strich[] = [], s = grob ? 2 : 1, n = 8 / s, zeilen = 16 / s;
  ZEILEN.forEach((text, zeile) => [...text].forEach((zeichen, spalte) => {
    const bild = SCHRIFT[zeichen];
    if (!bild) return;
    const an = (x: number, y: number): boolean => { for (let v = 0; v < s; v++) for (let u = 0; u < s; u++) if ((parseInt(bild.substr((y * s + v) * 2, 2), 16) >> (7 - x * s - u)) & 1) return true; return false; };
    const offen = new Map<string, Strich>();
    for (let y = 0; y < zeilen; y++) {
      const jetzt = new Set<string>();
      for (let x = 0; x < n; x++) {
        if (!an(x, y)) continue;
        const von = x;
        while (x < n && an(x, y)) x++;
        const wo = `${von}-${x}`, alt = offen.get(wo);
        jetzt.add(wo);
        if (alt) alt.h += s;
        else { const neu: Strich = { x: spalte * 8 + von * s, y: zeile * 16 + y * s, b: (x - von) * s, h: s, zeile, spalte }; offen.set(wo, neu); aus.push(neu); }
      }
      for (const wo of offen.keys()) if (!jetzt.has(wo)) offen.delete(wo);
    }
  }));
  return aus;
}

/**
 * Wo sie sitzt, in den Koordinaten der Welt: Mitte, Unterkante und Höhe. Groß an der Südwand über den Regalen, zwischen Wimpel und Skateboard: Dort sieht man sie vom Boden aus über
 * die Untertasse hinweg. Dem Alien sind alle Wände der Garage unten abgeschnitten, von einem großen Bild sähe es nichts. Deshalb gibt es an der Nordwand, neben dem Regal, noch den
 * kleinen ersten Versuch, so niedrig, dass er auf dem Stück Wand liegt, das auch das Alien sieht.
 */
export const SPINNEN = { gross: { himmel: 'sued', w: 50.15, unten: 6.45, hoch: 5.5 }, klein: { himmel: 'nord', w: 53.05, unten: 0.98, hoch: 1.36 } } as const satisfies Record<string, { himmel: Himmel; w: number; unten: number; hoch: number }>;
export const spinnenbreite = (hoch: number): number => (hoch / HOCH) * PUNKT * BREIT;

const NEON = '#b9ffe2', NEBELTON = '#8ff0cd', GRUNDIERT = '#1f1a33', FARBTON: Anstrich = { farbe: NEON }, papp = (farbe: string, linie = 1.2): Anstrich => ({ farbe, muster: 'stift', linie });
/** Leib und Beine, von Spalte und Zeile bis Spalte und Zeile, und wie breit daneben gesprüht wurde (Meter am großen Bild): innen dunkel grundiert, damit die Zeichen weithin zu lesen sind, außen der helle Nebel. */
const STRAHLEN = [
  [17.6, 5.6, 17.6, 6.8, 1.2], [12, 10.5, 20, 10.5, 0.62], [8.2, 6.4, 14.4, 0.6, 0.42], [22.6, 7.6, 29, 0.6, 0.42], [11, 9.4, 5, 10.6, 0.4], [4.4, 11, 0.6, 14.8, 0.4], [21, 10.6, 31, 11.6, 0.4],
  [13, 12.2, 3, 15.6, 0.42], [2.6, 15.6, 2.4, 19.4, 0.34], [17.4, 12.2, 13.8, 14.6, 0.4], [13.8, 14.8, 22, 20.6, 0.42], [18.6, 12.4, 23, 15.4, 0.4], [23, 15.4, 30.4, 18, 0.4],
] as const;
/** Wo zu lange draufgehalten wurde, läuft es, vom untersten Punkt eines Zeichens aus: Zeile und Spalte, wie weit in Zeilen, wie breit in Punkten. Nur wo darunter Platz ist, sonst liest sich eine Nase wie ein Strich. */
const NASEN = [[7, 22, 1.5, 1.7], [11, 27, 3.3, 2.1], [15, 13, 2.7, 2], [17, 15, 1.7, 1.6], [13, 9, 2.5, 1.9], [17, 26, 1.4, 1.5], [9, 11, 0.7, 1.4], [15, 3, 0.6, 1.4]] as const;

/** Sprüht, was an diese Wand gehört, auf die Steine eines Stockwerks. `fein` nur mit allen Punkten; der kleine Versuch hat immer die grobe Schablone. */
export function spruehe(k: Bastler, himmel: Himmel, plan: Steinplan, fein: boolean): void {
  for (const [name, s] of Object.entries(SPINNEN)) {
    if (s.himmel !== himmel) continue;
    const gross = name === 'gross', py = s.hoch / HOCH, px = py * PUNKT, x0 = laengs(himmel, s.w) - spinnenbreite(s.hoch) / 2, y1 = s.unten + s.hoch, z = wuerfel(gross ? 4711 : 4712), ort = (x: number, y: number): P2 => [x0 + x * px, y1 - y * py];
    const steine = plan.steine.filter(({ kante }) => kante.some(([x]) => x > x0 - 0.3) && kante.some(([x]) => x < x0 + BREIT * px + 0.3) && kante.some(([, y]) => y > s.unten - 0.6) && kante.some(([, y]) => y < y1 + 0.3));
    const decke = (form: P2[], licht: number): void => deckeSteine(k, steine, form, FARBTON, licht, fein);
    // Je Zeichen eine Schablone: Mal ist mehr Farbe darauf, mal weniger, und nach unten wird die Dose matter.
    const satt = ZEILEN.map((text) => [...text].map(() => 0.84 + z() * 0.16));
    for (const { x, y, b, h, zeile, spalte } of striche(!gross)) decke([ort(x, y + h), ort(x + b, y + h), ort(x + b, y), ort(x, y)], satt[zeile]![spalte]! * (0.95 + z() * 0.08));
    // Zuerst der Nebel, darüber die Grundierung; beide liegen zwischen Stein und Farbe.
    for (const [farbe, breiter, deckt, tief] of [[NEBELTON, 1.5, 0.34, 0.0006], [GRUNDIERT, 1, 0.62, 0.0016]] as const) STRAHLEN.forEach(([sa, za, sb, zb, dick], i) => {
      const a = ort(sa * 8, za * 16), b = ort(sb * 8, zb * 16), r = dick * breiter * (s.hoch / SPINNEN.gross.hoch), lang = Math.hypot(b[0] - a[0], b[1] - a[1]) / 2;
      k.bei(lage((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, tief + i * 0.00004 - PLATTENTIEFE, 0, 0, Math.atan2(b[1] - a[1], b[0] - a[0])), () => k.fleck(FLECK.rund, lang + r, r, farbe, deckt, deckt));
    });
    if (!gross) continue;
    for (const [zeile, spalte, lang, b] of NASEN) {
      const an = striche().filter((s) => s.zeile === zeile && s.spalte === spalte).sort((p, q) => q.y + q.h - p.y - p.h)[0];
      if (!an) continue;
      const x = an.x + an.b / 2, y = an.y + an.h, u = y + lang * 16, w = b / 2;
      decke([ort(x - w * 0.5, u), ort(x + w * 0.5, u), ort(x + w, y), ort(x - w, y)], 0.92);
      decke([ort(x, u + 4.6), ort(x + w * 1.6, u + 2.4), ort(x + w * 1.1, u - 0.6), ort(x - w * 1.1, u - 0.6), ort(x - w * 1.6, u + 2.4)], 1);
    }
    // Spritzer.
    for (let i = 0; i < (fein ? 34 : 12); i++) { const [sa, za, sb, zb] = STRAHLEN[Math.floor(z() * STRAHLEN.length)]!, u = z(), [x, y] = ort((sa + (sb - sa) * u + (z() - 0.5) * 8) * 8, (za + (zb - za) * u + (z() - 0.5) * 5) * 16), r = 0.008 + z() ** 3 * 0.022; decke([[x, y - r], [x + r, y], [x, y + r], [x - r, y]], 0.8 + z() * 0.2); }
  }
}

/** Die leere Dose liegt noch darunter, der Deckel daneben. Ihre Achse zeigt nach x. */
export function spruehdose(k: Bastler): void {
  const blech = papp('#c9ced6', 1), r = 0.13;
  k.bei(lage(0, r, 0, 0, 0, -Math.PI / 2), () => {
    k.drehkoerper([[0, 0], [r, 0], [r, 0.05]], 12, blech);
    k.drehkoerper([[r, 0.05], [r, 0.46]], 12, papp(NEBELTON, 1.1));
    k.drehkoerper([[r, 0.46], [r * 0.96, 0.5], [r * 0.45, 0.56], [r * 0.45, 0.58], [0, 0.58]], 12, blech);
    k.bei(lage(0, 0.58, 0), () => k.drehkoerper([[0.035, 0], [0.035, 0.06], [0, 0.065]], 7, papp('#f1eef6', 0.8)));
  });
  k.bei(lage(-0.22, 0, 0.3), () => k.drehkoerper([[0.12, 0], [0.12, 0.15], [0.1, 0.17], [0, 0.17]], 12, papp(NEBELTON, 1.1)));
  // Was aus dem Ventil noch kam. Es liegt über den gelben Strichen am Boden.
  k.bei(lage(0.86, 0.036, 0.02, 0, -Math.PI / 2), () => k.fleck(FLECK.rund, 0.32, 0.22, NEBELTON, 0.4, 0.6));
}
