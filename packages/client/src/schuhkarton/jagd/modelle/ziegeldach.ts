/**
 * Das Dach des Hauses: ein Walmdach mit Reihen überlappender Ziegel, eines über den vier Zimmern und zwei kleinere, die hinten darin einlaufen, über dem Bad und über den Terrarien.
 * Die Garage hat ihr eigenes (garagendach.ts); dieses hört vor deren Klappen auf.
 *
 * Es ist nur von außen da: im Garten, in den Fluchtfilmen, für Zuschauer vor dem Haus. Das Spiel schaut fast immer ins Haus hinein, von oben oder durch eine aufgelöste
 * Wand, und da stünde es im Weg. Wer hinausgeht, für den klappt es auf wie die Berge (umgebung.ts); ist die Kamera selbst im Haus, ist es im selben Bild weg.
 *
 * Kosten: drei Zeichenaufrufe. Gezeichnet wird, was im Bild ist und zur Kamera schaut.
 */
import { Frustum, Matrix4, Plane, Vector3, type Bone, type Camera } from 'three';

import { MAUER } from '@brauweg/schuhkarton-kern/jagd/arena';
import { BAD } from '@brauweg/schuhkarton-kern/jagd/badezimmer';
import { AUSSENWAND, UMRISS } from '@brauweg/schuhkarton-kern/jagd/grund';
import { TERRARIENRAUM } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';

import { Bastler, FARBE, FLECK, klemme, lage, wuerfel, type Anstrich, type Fertig, type Guete, type P2, type Saeule, type Stoffsatz } from '../../modelle/stil-haus';
import { kasten, type Zufall } from './formen';
import { auskunft, Blickwechsel, imHaus, Sichtgruppe } from './raumblick';

/** So weit ragt es über die Wände hinaus, und so viel steigt es je Meter. Steiler, und es wäre höher als das Haus; flacher, und vom Garten aus sähe man keinen Ziegel. */
const UEBERSTAND = 1.2, STEIGT = 0.62;
const WINKEL = Math.atan(STEIGT), COS = Math.cos(WINKEL), R = Math.PI / 2;
/** So hoch liegt es an der Kante, und so hoch das Holz darunter. Tiefer dürfen die Sparren nicht: Neben der Küche liegt gleich darunter die Decke der Garage. */
const TRAUFE = MAUER.hoehe + 0.8, UNTERSICHT = MAUER.hoehe + 0.58;
/** Die Kanten der drei Dächer von oben. Die beiden kleinen laufen nach Norden in das große hinein. Zwischen ihnen ist für zwei Traufen kein Platz, darum treffen sie sich über der Rohrgasse in einer Rinne. */
const HAUS = { x0: UMRISS.x0 - UEBERSTAND, x1: UMRISS.x1 + UEBERSTAND, z0: UMRISS.z0 - UEBERSTAND, z1: UMRISS.z1 + UEBERSTAND } as const;
const RINNE = (BAD.x1 + TERRARIENRAUM.x0) / 2;
interface Anbau { x0: number; x1: number; z0: number; z1: number; b: number; halb: number; lang: number }
const anbau = (x0: number, x1: number, sued: number): Anbau => { const z0 = HAUS.z1, z1 = sued + AUSSENWAND + UEBERSTAND; return { x0, x1, z0, z1, b: x1 - x0, halb: (x1 - x0) / 2, lang: z1 - z0 }; };
const HINTEN_LINKS = anbau(BAD.x0 - AUSSENWAND - UEBERSTAND, RINNE, BAD.z1), HINTEN_RECHTS = anbau(RINNE, TERRARIENRAUM.x1 + AUSSENWAND + UEBERSTAND, TERRARIENRAUM.z1), ANBAUTEN = [HINTEN_LINKS, HINTEN_RECHTS] as const;
const BREIT = HAUS.x1 - HAUS.x0, TIEF = HAUS.z1 - HAUS.z0, HALB = TIEF / 2;

/** Die zehn Flächen als Höhe über dem Grundriss. Das Dach ist überall die niedrigste des großen oder die niedrigste eines kleinen, je nachdem, welche davon höher liegt. */
type Flaeche = (x: number, z: number) => number;
const GROSS: readonly Flaeche[] = [(_, z) => HAUS.z1 - z, (_, z) => z - HAUS.z0, (x) => HAUS.x1 - x, (x) => x - HAUS.x0];
const KLEINE: readonly (readonly Flaeche[])[] = ANBAUTEN.map((a) => [(_, z) => a.z1 - z, (x) => a.x1 - x, (x) => x - a.x0]);
/** So hoch liegt das Dach über diesem Ort, ohne die Dicke der Ziegel; `null`: Dort ist keines. */
export function dachhoehe(x: number, z: number): number | null {
  const gross = Math.min(...GROSS.map((f) => f(x, z))), klein = Math.max(...KLEINE.map((l) => Math.min(...l.map((f) => f(x, z))))), h = Math.max(gross, z > MAUER.z ? klein : -1);
  return h < 0 ? null : TRAUFE + h * STEIGT;
}

// ---------------------------------------------------------------- Ziegel

/** Eine Dachfläche in ihrer eigenen Ebene: x an der Kante entlang, y den Hang hinauf. Links und rechts hört sie an einer geraden Linie auf: Anfang und wie weit sie je Meter Hang rückt. */
interface Hang { rahmen: Matrix4; hoch: number; links: P2; rechts: P2; /** Hier liegt ein anderes Dach darüber. */ verdeckt?: (x: number, y: number) => boolean; /** Hier geht das Nachbardach in derselben Ebene weiter: Darüber hinaus darf kein Ziegel, auch nicht unter der Traufe, wo die Reihe sonst breiter wird. */ stoss?: { x: number; seite: 1 | -1 } }
interface Mass { b: number; reihe: number; lang: number }
const TON = ['#cb7356', '#c2654a', '#d58462', '#b95a44', '#dc946c', '#c66d55', '#cf6e4e', '#b3523f'] as const, MOOS = '#a39a63', UNTEN = '#7d5740';
const HOLZ: Anstrich = { farbe: '#cfa878', muster: 'dielen', linie: 1.1 }, LEISTE: Anstrich = { farbe: '#f0e3c6', muster: 'papier', linie: 1.3 }, BLECH: Anstrich = { farbe: '#8ea6ad', muster: 'stift', linie: 1.2 };
/** Unten steht ein Ziegel auf dem darunter, oben liegt er auf den Latten: So liegen nie zwei in einer Ebene. */
const VORN = 0.2, HINTEN = 0.015;

const hang = (x: number, z: number, dreh: number, hoch: number, links: P2, rechts: P2, verdeckt?: Hang['verdeckt']): Hang => ({ rahmen: lage(x, TRAUFE, z, dreh, WINKEL - R), hoch, links, rechts, ...(verdeckt && { verdeckt }) });
const HAENGE: readonly Hang[] = [
  // Unter den kleinen Dächern braucht das große keine Ziegel. Ein Stück weit gehen sie darunter, sonst klaffte die Kehle.
  hang(HAUS.x0, HAUS.z1, 0, HALB / COS, [0, COS], [BREIT, -COS], (x, y) => { const u = y * COS + 1.6; return ANBAUTEN.some((a) => x > a.x0 - HAUS.x0 + u && x < a.x1 - HAUS.x0 - u); }),
  hang(HAUS.x1, HAUS.z0, 2 * R, HALB / COS, [0, COS], [BREIT, -COS]),
  hang(HAUS.x1, HAUS.z1, R, HALB / COS, [0, COS], [TIEF, -COS]),
  hang(HAUS.x0, HAUS.z0, -R, HALB / COS, [0, COS], [TIEF, -COS]),
];
/** Und die drei Flächen von jedem kleinen: hinten, rechts, links. */
const KLEINE_HAENGE = ANBAUTEN.map((a) => [
  { ...hang(a.x0, a.z1, 0, a.halb / COS, [0, COS], [a.b, -COS]), stoss: a === HINTEN_LINKS ? { x: a.b, seite: 1 as const } : { x: 0, seite: -1 as const } },
  hang(a.x1, a.z1, R, a.halb / COS, [0, COS], [a.lang, COS]),
  hang(a.x0, a.z0, -R, a.halb / COS, [0, -COS], [a.lang, -COS]),
] as const);

/** Schneidet einen Umriss an der Linie ab, auf deren einer Seite `f` positiv ist. */
function schneide(p: readonly P2[], f: (q: P2) => number): P2[] {
  if (p.every((q) => f(q) >= 0)) return [...p];
  const aus: P2[] = [];
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length]!, u = f(a), v = f(b);
    if (u >= 0) aus.push(a);
    if (u * v < 0) aus.push([a[0] + ((b[0] - a[0]) * u) / (u - v), a[1] + ((b[1] - a[1]) * u) / (u - v)]);
  });
  return aus;
}
/** Dasselbe mit einem Strich; was ganz draußen liegt, fehlt. */
function kuerze(a: P2, b: P2, grenzen: readonly ((q: P2) => number)[]): readonly [P2, P2] | null {
  for (const f of grenzen) {
    const u = f(a), v = f(b);
    if (u < 0 && v < 0) return null;
    if (u * v < 0) { const m: P2 = [a[0] + ((b[0] - a[0]) * u) / (u - v), a[1] + ((b[1] - a[1]) * u) / (u - v)]; if (u < 0) a = m; else b = m; }
  }
  return [a, b];
}

/** Deckt eine Fläche: Reihe um Reihe, jede um einen halben Ziegel versetzt. Ein paar sitzen schief, sind verrutscht oder geflickt. */
function decke(k: Bastler, z: Zufall, { rahmen, hoch, links, rechts, verdeckt, stoss }: Hang, { b, reihe, lang }: Mass, fein: boolean, schaeden: number): void {
  const rand = (e: P2, y: number): number => e[0] + e[1] * y;
  k.bei(rahmen, () => {
    // Die Schalung: Durch offene Türen und aufgelöste Wände sieht man sie vom Garten aus von unten, zwischen den Ziegeln schaut sie dunkel hervor.
    k.blatt([[links[0], 0], [rechts[0], 0], [rand(rechts, hoch), hoch], [rand(links, hoch), hoch]].filter((p, i, l) => i === 0 || Math.hypot(p[0]! - l[i - 1]![0]!, p[1]! - l[i - 1]![1]!) > 1e-3) as unknown as P2[], { farbe: UNTEN, muster: 'dielen', gross: 1.6 }, [], -0.03);
    // Unten rund geschnitten wie ein Biberschwanz; der Bogen beginnt und endet an der Fuge.
    const bogen: readonly P2[] = fein ? [[-0.5, 0.34], [-0.35, 0.09], [0, 0], [0.35, 0.09], [0.5, 0.34]] : [[-0.5, 0.3], [-0.24, 0], [0.24, 0], [0.5, 0.3]], halb = b / 2 - 0.02;
    for (let j = 0; j * reihe < hoch; j++) {
      const unten = j * reihe - 0.14, oben = Math.min(lang, hoch - unten), kipp = -Math.asin((VORN - HINTEN) / lang);
      const grenzen = [([x, y]: P2) => x - rand(links, unten + y * Math.cos(kipp)), ([x, y]: P2) => rand(rechts, unten + y * Math.cos(kipp)) - x, ...(stoss ? [([x]: P2) => stoss.seite * (stoss.x - x)] : [])], versatz = j % 2 ? 0.5 : 0;
      k.bei(lage(0, unten, VORN, 0, kipp), () => {
        const von = Math.floor(Math.min(rand(links, unten), rand(links, unten + lang)) / b) - 1, bis = Math.ceil(Math.max(rand(rechts, unten), rand(rechts, unten + lang)) / b) + 1;
        for (let i = von; i <= bis; i++) {
          const x = (i + versatz) * b, wuerfe = [z(), z(), z(), z()] as const;
          if (verdeckt?.(x, unten + oben) && verdeckt(x, unten)) continue;
          const drin = grenzen.every((f) => f([x - b, 0]) > 0 && f([x + b, 0]) > 0 && f([x - b, lang]) > 0 && f([x + b, lang]) > 0), mitten = drin && j > 1 && oben === lang;
          const art = wuerfe[0], schief = mitten && art < 0.03 * schaeden, rutscht = mitten && !schief && art < 0.05 * schaeden, geflickt = mitten && !schief && !rutscht && art < 0.058 * schaeden;
          if (geflickt) { flicken(k, x, reihe, b, wuerfe[1]); continue; }
          const farbe = wuerfe[2] < 0.012 ? MOOS : TON[Math.floor(wuerfe[1] * TON.length)]!, ruck = rutscht ? -0.32 - 0.2 * wuerfe[3] : (wuerfe[3] - 0.5) * 0.06, a: Anstrich = { farbe, muster: 'stift' };
          const form: readonly P2[] = bogen.map(([u, v]): P2 => [u * 2 * halb, v * b]);
          if (schief) {
            // Zwei schiefe nebeneinander lägen sonst übereinander in einer Ebene.
            k.bei(lage(x, ruck + 0.03, i % 2 ? 0.05 : 0.09, 0, 0, (wuerfe[3] - 0.5) * 0.5), () => { k.blatt([...form, [halb, lang], [-halb, lang]], a); k.zug([[-halb, reihe], ...form, [halb, reihe]], FARBE.tinte, 1); });
            continue;
          }
          const setz = ([u, v]: P2): P2 => [x + u, v + ruck], voll = [...form, [halb, oben - ruck] as P2, [-halb, oben - ruck] as P2].map(setz), umriss = drin ? voll : grenzen.reduce<P2[]>(schneide, voll);
          if (umriss.length < 3) continue;
          k.blatt(umriss, a);
          const strich = [[-halb, Math.min(reihe, oben - ruck)] as P2, ...form].map(setz);
          for (let s = 1; s < strich.length; s++) { const t = drin ? [strich[s - 1]!, strich[s]!] as const : kuerze(strich[s - 1]!, strich[s]!, grenzen); if (t) k.linie([t[0][0], t[0][1], 0.006], [t[1][0], t[1][1], 0.006], 1); }
        }
      });
    }
  });
}
/** Hier fehlte einer: ein Stück Wellpappe, mit Klebeband festgemacht. */
function flicken(k: Bastler, x: number, reihe: number, b: number, wurf: number): void {
  k.bei(lage(x, reihe * 0.42, 0.13, 0, 0, (wurf - 0.5) * 0.3), () => {
    k.blatt(kasten(b * 1.24, reihe * 1.08), { farbe: FARBE.pappeHell, muster: 'welle', linie: 1.2 });
    for (const s of [-1, 1]) k.streifen(s * b * 0.44, s * reihe * 0.36, b * 0.8, b * 0.2, -0.7 + wurf * 0.2, 0.024);
  });
}

/** Eine Reihe halbrunder Ziegel von `a` nach `b`, den First oder einen Grat entlang. Von unten nach oben gelegt; jeder steckt mit dem oberen Ende unter dem nächsten. */
function grat(k: Bastler, z: Zufall, a: Vector3, b: Vector3, gross: number): void {
  const nach = b.clone().sub(a), lang = nach.length(), n = Math.max(1, Math.round(lang / (1.5 * gross))), quer = new Vector3(0, 1, 0).cross(nach).normalize(), auf = nach.clone().normalize().cross(quer), je = lang / n;
  const bogen: readonly P2[] = [[0.66, -0.12], [0.46, 0.28], [0, 0.46], [-0.46, 0.28], [-0.66, -0.12]];
  k.bei(new Matrix4().makeBasis(quer, auf, nach.clone().normalize()).setPosition(a), () => {
    for (let i = 0; i < n; i++) k.bei(lage((z() - 0.5) * 0.05, 0, i * je, (z() - 0.5) * 0.06), () => {
      const ring = (g: number, s: number) => bogen.map(([x, y]): readonly [number, number, number] => [x * g * gross, y * g * gross, s]);
      k.haut([ring(1.08, -0.06), ring(0.9, je * 1.12)], { farbe: TON[Math.floor(z() * TON.length)]!, muster: 'stift', linie: 1 }, 0.4);
      k.zug(bogen.map(([x, y]): P2 => [x * 1.08 * gross, y * 1.08 * gross]), FARBE.tinte, 1.2, -0.07);
    });
  });
}

// ---------------------------------------------------------------- Kanten

/** Die Kanten, je eine an ihrem Hang: von wo bis wo, und ob es an den Enden um eine äußere (1) oder eine innere Ecke (−1) geht oder geradeaus weiter (0). */
const [L, M] = ANBAUTEN, KANTEN: readonly { x: number; z: number; dreh: number; lang: number; ecken: readonly [number, number] }[] = [
  { x: HAUS.x0, z: HAUS.z1, dreh: 0, lang: L.x0 - HAUS.x0, ecken: [1, -1] }, { x: M.x1, z: HAUS.z1, dreh: 0, lang: HAUS.x1 - M.x1, ecken: [-1, 1] },
  { x: HAUS.x1, z: HAUS.z0, dreh: 2 * R, lang: BREIT, ecken: [1, 1] }, { x: L.x0, z: L.z1, dreh: 0, lang: L.b, ecken: [1, 0] }, { x: M.x0, z: M.z1, dreh: 0, lang: M.b, ecken: [0, 1] },
  { x: HAUS.x1, z: HAUS.z1, dreh: R, lang: TIEF, ecken: [1, 1] }, { x: HAUS.x0, z: HAUS.z0, dreh: -R, lang: TIEF, ecken: [1, 1] },
  { x: M.x1, z: M.z1, dreh: R, lang: M.lang, ecken: [1, -1] }, { x: L.x0, z: L.z0, dreh: -R, lang: L.lang, ecken: [-1, 1] },
];
/** Traufe: Untersicht aus Brettern, Sparrenköpfe, Blende und Regenrinne; dazu die Pfette, die den Spalt über der Wand schließt. Von hier unten sieht man vom Dach am meisten. */
function kante(k: Bastler, { x, z, dreh, lang, ecken: [l, r] }: (typeof KANTEN)[number], fein: boolean): void {
  // Wo zwei Kanten sich treffen, läuft die eine durch, und die andere stößt daran und liegt um ein Haar tiefer.
  const durch = Math.abs(Math.sin(dreh)) < 0.5, tiefer = durch ? 0 : 0.03, U = UEBERSTAND;
  k.bei(lage(x, UNTERSICHT, z, dreh, R), () => k.blatt([[l * U, -U], [lang - r * U, -U], [lang, 0], [0, 0]], { ...HOLZ, linie: 0 }));
  k.bei(lage(x, 0, z, dreh), () => {
    const stoss = durch ? 0 : 0.12, von = l > 0 ? stoss : 0, bis = lang - (r > 0 ? stoss : 0);
    k.bei(lage((von + bis) / 2, UNTERSICHT - 0.07 + tiefer, -0.06), () => k.quader(bis - von, TRAUFE - UNTERSICHT + 0.02 - tiefer, 0.12, LEISTE));
    const innen0 = l * (U - 0.12) + (durch ? 0 : l * 0.32), innen1 = lang - r * (U - 0.12) - (durch ? 0 : r * 0.32);
    k.bei(lage((innen0 + innen1) / 2, MAUER.hoehe - 0.03 - tiefer, -U - 0.04), () => k.quader(innen1 - innen0, UNTERSICHT - MAUER.hoehe + 0.06 + tiefer, 0.32, { ...HOLZ, farbe: FARBE.holzTief }));
    const s0 = l > 0 ? 2 : 1, s1 = lang - (r > 0 ? 2 : 1), n = Math.max(1, Math.round((s1 - s0) / (fein ? 2.3 : 4.6)));
    for (let i = 0; i <= n; i++) { const s = s0 + ((s1 - s0) * i) / n; if ((l < 0 && i === 0) || (r < 0 && i === n)) continue; k.bei(lage(s, UNTERSICHT - 0.24, -U / 2 - 0.02), () => k.quader(0.3, 0.25, U - 0.22, HOLZ)); }
    // Die Rinne hängt davor, in Stücken, wie sie im Baumarkt liegen.
    const g0 = l > 0 ? (durch ? -0.5 : -0.02) : 0, g1 = lang + (r > 0 ? (durch ? 0.5 : 0.02) : 0), m = Math.max(1, Math.round((g1 - g0) / 5.4)), rinne: readonly P2[] = [[0.27, 0], [0.22, -0.17], [0.08, -0.27], [-0.08, -0.27], [-0.2, -0.17], [-0.2, 0]], y = TRAUFE - 0.06 - tiefer;
    for (let i = 0; i < m; i++) {
      const a = g0 + ((g1 - g0) * i) / m, e = g0 + ((g1 - g0) * (i + 1)) / m;
      k.haut([a + 0.01, e - 0.01].map((s) => rinne.map(([v, h]): readonly [number, number, number] => [s, y + h, 0.22 + v])), BLECH, 0.5);
      if (i > 0) k.bei(lage(a, 0, 0), () => k.haut([-0.09, 0.09].map((s) => rinne.map(([v, h]): readonly [number, number, number] => [s, y + (h ? h - 0.03 : 0.03), 0.22 + v * 1.12])), { ...BLECH, farbe: '#7b939b' }, 0.5));
    }
  });
}

// ---------------------------------------------------------------- Was daraufsteht

/** Gauben: ein Fenster im Dach mit eigenem Giebel. `weit`: So weit hinter der Kante steht die Vorderseite. */
const GAUBEN: readonly { x: number; z: number; dreh: number; b: number }[] = [
  { x: HAUS.x1 - 7.5, z: MAUER.z + 0.6, dreh: R, b: 6.4 }, { x: HAUS.x0 + 7.5, z: MAUER.z - 1, dreh: -R, b: 6.4 }, { x: 24, z: HAUS.z0 + 7, dreh: 2 * R, b: 5.4 }, { x: 45.5, z: HAUS.z0 + 7, dreh: 2 * R, b: 5.4 },
];
function gaube(k: Bastler, z: Zufall, { x, z: wo, dreh, b }: (typeof GAUBEN)[number], mass: Mass, fein: boolean): void {
  const w = b / 2, h = b * 0.42, steil = 0.78, o = 0.5, vor = 0.5, winkel = Math.atan(steil), ab = h - o * steil + 0.08, first = ab + (w + o) * steil, wand: Anstrich = { farbe: '#efdcb4', muster: 'pappe', linie: 1.4 };
  k.bei(lage(x, dachhoehe(x, wo)!, wo, dreh), () => {
    k.blatt([[-w, -0.4], [w, -0.4], [w, h], [0, h + w * steil], [-w, h]], wand);
    k.bei(lage(w, 0, 0, R), () => k.blatt([[0, -0.4], [h / STEIGT + 0.3, h], [0, h]], { ...wand, farbe: '#e2cda3' }));
    k.bei(lage(-w, 0, 0, -R), () => k.blatt([[0, -0.4], [0, h], [-h / STEIGT - 0.3, h]], { ...wand, farbe: '#e2cda3' }));
    // Das Fenster ist ein wenig schief eingesetzt; drinnen brennt Licht.
    const fb = b * 0.46, fh = h * 0.86, zwei = fb / 4 - 0.02;
    k.bei(lage(0, 0.32, 0.05, 0, 0, (z() - 0.5) * 0.07), () => {
      k.blatt([[-fb / 2 - 0.16, -0.16], [fb / 2 + 0.16, -0.16], [fb / 2 + 0.16, fh], [fb * 0.28, fh + fb * 0.24], [-fb * 0.28, fh + fb * 0.24], [-fb / 2 - 0.16, fh]], { farbe: '#9b6a45', muster: 'dielen', linie: 1.3 });
      for (const s of [-1, 1]) k.blatt([[s * (fb / 4) - zwei, 0], [s * (fb / 4) + zwei, 0], [s * (fb / 4) + zwei, fh * 0.92], [s * (fb / 4) - zwei, fh * 0.92]], { farbe: s < 0 ? '#ffe3a1' : '#ffd98a', linie: 1, licht: [0.18, 0.7] }, [], 0.04);
      k.bei(lage(0, -0.24, 0.12), () => k.quader(fb + 0.7, 0.12, 0.3, LEISTE));
    });
    const seite = (s: 1 | -1): Hang => {
      const nachHinten: P2 = [vor + ab / STEIGT + 0.25, Math.sin(winkel) / STEIGT];
      return { rahmen: lage(s * (w + o), ab, vor, s * R, winkel - R), hoch: (w + o) / Math.cos(winkel), links: s > 0 ? [0, 0] : [-nachHinten[0], -nachHinten[1]], rechts: s > 0 ? nachHinten : [0, 0] };
    };
    for (const s of [1, -1] as const) decke(k, z, seite(s), mass, fein, 0.5);
    // Vorn ein Brett in Giebelform, sonst sähe man unter die Ziegel.
    const W = w + o, dick = 0.34;
    k.bei(lage(0, 0, vor + 0.02), () => k.blatt([[-W, ab - dick * 0.6], [-W + 0.1, ab - dick], [0, first - dick - 0.08], [W - 0.1, ab - dick], [W, ab - dick * 0.6], [W, ab + 0.12], [0, first + 0.14], [-W, ab + 0.12]], LEISTE));
    grat(k, z, new Vector3(0, first + 0.02, vor + 0.12), new Vector3(0, first + 0.02, -first / STEIGT), 0.62);
  });
}

/** Der Schornstein sitzt dicht am First, vorn zum Garten. Er ist schief gemauert, trägt zwei Tonrohre und die alte Antenne, und es kommt Rauch heraus. */
const SCHORNSTEIN = { x: 38.5, z: MAUER.z - 3.6, b: 2.7, oben: TRAUFE + HALB * STEIGT + 2.9 } as const;
function schornstein(k: Bastler, z: Zufall): void {
  const { x, z: wo, b, oben } = SCHORNSTEIN, unten = dachhoehe(x, wo)! - b, h = oben - unten;
  k.bei(lage(x, unten, wo, 0.06, 0.012, -0.02), () => {
    k.quader(b, h, b, { farbe: '#c98f78', muster: 'ziegel', linie: 1.5 });
    // Blech um den Fuß: So läuft der Regen außen herum.
    k.bei(lage(0, b * 0.72, 0, 0, -WINKEL), () => k.quader(b + 0.7, 0.34, b * 1.2 + 0.7, { ...BLECH, linie: 1.3 }));
    k.bei(lage(0, h - 0.9, 0), () => k.quader(b + 0.24, 0.26, b + 0.24, { farbe: '#b97b66', muster: 'ziegel', linie: 1.2 }));
    k.bei(lage(0, h - 0.02, 0, 0.03), () => k.quader(b + 0.55, 0.34, b + 0.55, { farbe: '#cbbfae', muster: 'stift', linie: 1.5 }));
    for (const s of [-1, 1]) k.bei(lage(s * 0.6, h + 0.3, s * 0.14, 0, 0, s * 0.03), () => k.drehkoerper([[0.4, 0], [0.34, 0.85], [0.44, 0.92], [0.44, 1.08], [0.28, 1.08], [0.24, 0.6]], 9, { farbe: s < 0 ? '#b9553f' : '#c86f4f', muster: 'stift', linie: 1.2 }));
    // Eine Zeitung steckt seit Jahren daneben.
    k.bei(lage(0.1, h - 2, b / 2 + 0.05, 0, 0, (z() - 0.5) * 0.4), () => { k.blatt(kasten(1.1, 0.8), { farbe: FARBE.pappeHell, muster: 'welle', linie: 1.1 }); k.streifen(-0.5, 0.3, 0.6, 0.2, 0.7, 0.02); k.streifen(0.5, -0.3, 0.6, 0.2, 0.7, 0.02); });
    for (const d of [0.3, 0.3 + R]) k.bei(lage(0.2, h + 1.4 + 3.1, 0, d), () => k.fleck(FLECK.dampf, 1.7, 3.2, '#ffffff', 0.62, 0.2));
  });
  const stab: Anstrich = { farbe: '#77828a', linie: 0.9 };
  k.bei(lage(x - b / 2 - 0.12, oben - 2.6, wo - 0.7, 0.5, 0, 0.05), () => {
    k.drehkoerper([[0.07, 0], [0.07, 5.2], [0, 5.25]], 5, stab);
    for (const l of [2.3, 1.8, 1.3]) k.bei(lage(-l / 2, 4.7, (2.3 - l) * 1.3 - 0.6, 0, 0, -R), () => k.drehkoerper([[0.045, 0], [0.045, l], [0, l]], 4, stab));
    k.bei(lage(0, 4.66, -0.7, 0, R), () => k.drehkoerper([[0.05, 0], [0.05, 1.9], [0, 1.9]], 4, stab));
  });
}

/** Drei Dächer brauchen viele: Kleiner geschnitten wären es aus der Luft mehr, als ein Handy trägt. */
const ziegelmass = (guete: Guete): Mass => (guete === 'hoch' ? { b: 1.3, reihe: 1.4, lang: 1.87 } : { b: 1.66, reihe: 1.84, lang: 2.4 });
/** `fest` bleibt, wo es ist, und zerfällt in Stücke, die einzeln wegbleiben; `oben` ragt über die Fläche hinaus und ist immer da. */
function baue(k: Bastler, fest: Bone, oben: Bone, guete: Guete): void {
  const z = wuerfel(1187), fein = guete === 'hoch', mass = ziegelmass(guete);
  k.an(fest, () => {
    for (const h of [...HAENGE, ...KLEINE_HAENGE.flat()]) decke(k, z, h, mass, fein, 1);
    for (const e of KANTEN) kante(k, e, fein);
    const p = (x: number, wo: number): Vector3 => new Vector3(x, dachhoehe(x, wo)!, wo);
    const west = p(HAUS.x0 + HALB, HAUS.z0 + HALB), ost = p(HAUS.x1 - HALB, HAUS.z0 + HALB);
    for (const [ex, ez, zu] of [[HAUS.x0, HAUS.z0, west], [HAUS.x0, HAUS.z1, west], [HAUS.x1, HAUS.z0, ost], [HAUS.x1, HAUS.z1, ost], ...ANBAUTEN.flatMap((a) => { const sued = p((a.x0 + a.x1) / 2, a.z1 - a.halb); return [[a.x0, a.z1, sued], [a.x1, a.z1, sued]] as const; })] as const) grat(k, z, new Vector3(ex, TRAUFE + 0.06, ez), zu.clone().setY(zu.y + 0.06), 1);
    grat(k, z, west.clone().setY(west.y + 0.12), ost.clone().setY(ost.y + 0.12), 1.1);
    for (const a of ANBAUTEN) { const mitte = (a.x0 + a.x1) / 2, sued = p(mitte, a.z1 - a.halb); grat(k, z, sued.clone().setY(sued.y + 0.12), new Vector3(mitte, sued.y + 0.12, HAUS.z1 - a.halb), 1.1); }
    // In den Kehlen liegt Blech, und zwischen den beiden kleinen eine breite Rinne bis zur hinteren Kante.
    const kehle = (h: Hang, halb: number, s: 1 | -1, c0: number, c1: number): void => k.bei(h.rahmen, () => { const o = halb / COS - 0.4, bei = (y: number): number => c0 + c1 * y; k.blatt((s > 0 ? [[bei(0.1) - 0.05, 0.1], [bei(0.1) + 0.5, 0.1], [bei(o) + 0.5, o], [bei(o) - 0.05, o]] : [[bei(0.1) - 0.5, 0.1], [bei(0.1) + 0.05, 0.1], [bei(o) + 0.05, o], [bei(o) - 0.5, o]]) as P2[], BLECH, [], 0.29); });
    ANBAUTEN.forEach((a, i) => {
      const [, rechts, links] = KLEINE_HAENGE[i]!;
      kehle(HAENGE[0]!, a.halb, -1, a.x0 - HAUS.x0, COS); kehle(HAENGE[0]!, a.halb, 1, a.x1 - HAUS.x0, -COS);
      kehle(rechts, a.halb, -1, a.lang, COS); kehle(links, a.halb, 1, 0, -COS);
    });
    k.bei(lage(RINNE, TRAUFE + 0.06, (L.z0 + L.z1) / 2), () => k.quader(1, 0.34, L.lang - 0.1, BLECH));
  });
  k.an(oben, () => {
    for (const g of GAUBEN) gaube(k, z, g, fein ? { b: 0.92, reihe: 0.98, lang: 1.34 } : { b: 1.3, reihe: 1.4, lang: 1.9 }, fein);
    schornstein(k, z);
  });
}

// ---------------------------------------------------------------- Wann es da ist

/** Sekunden zum Aufklappen. Springt die Kamera weiter als `SPRUNG` (m), war das ein Schnitt: Dann steht es sofort oder ist sofort weg. */
const KLAPPT = 0.4, SPRUNG = 4;
/** Solange es sich noch aufklappt, liegt alles woanders als gebaut: Dann wird nichts weggelassen. */
const ALLES = new Frustum(...([0, 1, 2, 3, 4, 5].map(() => new Plane(new Vector3(0, 1, 0), 1e6)) as [Plane, Plane, Plane, Plane, Plane, Plane]));

export class Ziegeldach {
  readonly gruppe: Sichtgruppe;
  private readonly da: Fertig;
  private readonly wechsel = new Blickwechsel();
  private readonly auge = new Vector3(NaN);
  /** 0 weg, 1 ganz da. */
  private weite = 0;
  private ziel = 0;
  private fuerMenschen = false;
  private war = 0;

  constructor(satz: Stoffsatz, guete: Guete, private readonly sanft: boolean) {
    const k = new Bastler(), fest = k.gelenk('ziegel'), oben = k.gelenk('dachaufbau');
    baue(k, fest, oben, guete);
    this.gruppe = new Sichtgruppe(this.sicht);
    this.gruppe.name = 'ziegeldach';
    // Ehe eine Kamera danach fragt, ist es nicht da.
    this.gruppe.inhalt.visible = false;
    this.da = k.fertig(this.gruppe.inhalt, guete, guete === 'hoch' ? 0.6 : 0.9, satz, [fest]);
    // Wie die hohen Wände: Sein Schatten läge über dem ganzen Haus und dem halben Garten.
    for (const n of this.da.netze) n.castShadow = false;
  }

  /** Vor jedem Bild, noch ehe gezeichnet wird: Nach einem Schnitt stimmt schon das erste. */
  private readonly sicht = (kamera: Camera): boolean => {
    const { position: o } = kamera, drin = imHaus(o), springt = !(this.auge.distanceTo(o) < SPRUNG);
    this.auge.copy(o);
    this.ziel = this.fuerMenschen && !drin && !auskunft(kamera).drin ? 1 : 0;
    if (drin) this.weite = 0; else if (springt || this.sanft) this.weite = this.ziel;
    if (this.weite <= 0) { this.war = 0; return false; }
    const w = this.weite * this.weite * (3 - 2 * this.weite), { inhalt } = this.gruppe, neu = this.wechsel.neu(kamera);
    if (w !== this.war) {
      // Es wächst von der Traufe nach oben. three hat die Lagen für dieses Bild schon gerechnet.
      inhalt.scale.y = Math.max(0.02, w); inhalt.position.y = TRAUFE * (1 - inhalt.scale.y);
      inhalt.updateMatrixWorld(true);
    }
    if (neu || w !== this.war) this.da.siehe(w < 1 ? { blick: ALLES, frei: () => true, nah: () => true } : { blick: this.wechsel.blick, frei: this.zugewandt(o), nah: this.wechsel.nah });
    this.war = w;
    return true;
  };
  /** Schaut etwas von diesem Stück zur Kamera? Die Kante sieht man auch von unten, alles andere nur, wer über seiner Fläche ist. An der Kehle zählen beide Dächer. */
  private zugewandt({ x, y, z }: Vector3): (s: Saeule) => boolean {
    const vorn = new Set<Flaeche>([...GROSS, ...KLEINE.flat()].filter((f) => y > TRAUFE + f(x, z) * STEIGT)), KEHLE = 4;
    return (s) => [[0, 0], [-1, -1], [1, -1], [1, 1], [-1, 1]].some(([a, b]) => {
      const sx = s.x + a! * s.weit, sz = s.z + b! * s.weit, tiefste = (l: readonly Flaeche[]): Flaeche => l.reduce((m, g) => (g(sx, sz) < m(sx, sz) ? g : m)), gross = tiefste(GROSS), klein = tiefste(KLEINE[sx < RINNE ? 0 : 1]!), g = gross(sx, sz), k = sz > MAUER.z ? klein(sx, sz) : -Infinity;
      return Math.max(g, k) < 1.5 || (g > k - KEHLE && vorn.has(gross)) || (k > Math.max(0, g - KEHLE) && vorn.has(klein));
    });
  }

  /** `tief`: wie weit die Wände für das Alien unten sind, 0 bis 1. `fuerMenschen`: aus ihrer Sicht. */
  aktualisieren(dt: number, tief: number, fuerMenschen: boolean): void {
    this.fuerMenschen = fuerMenschen && tief <= 0;
    if (!this.fuerMenschen) this.ziel = 0;
    this.weite = klemme(this.weite + (Math.sign(this.ziel - this.weite) * dt) / KLAPPT, Math.min(this.weite, this.ziel), Math.max(this.weite, this.ziel));
  }
  entsorgen(): void { this.da.entsorgen(); }
}
