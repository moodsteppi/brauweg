/**
 * Was man am Filter in der Hand hat: der Kiesel, der sein Rad festklemmt, und der Algenwerfer, mit dem das Alien ihn zuwachsen lässt. Beide sind gebaut wie die übrigen: das Werkzeug längs auf x
 * und rund 1,3 m lang (modelle/werkzeug.ts), die Waffe längs auf x, vorn +x, der Griff im Nullpunkt (modelle/waffenform.ts). Der Griff selbst und die Kugel kommen von dort.
 */
import { Matrix4 } from 'three';

import { FARBE, lage, type Anstrich, type Bastler, type P2 } from '../../../modelle/stil-haus';
import { kreis } from '../formen';

const R = Math.PI / 2, papp = (farbe: string, linie = 1.6): Anstrich => ({ farbe, muster: 'stift', linie }), leuchtet = (farbe: string, linie = 1.2): Anstrich => ({ farbe, linie, licht: [0.45, 0.85] });
export const ALGENGRUEN = '#6fd0a0';
/** Die drei Grüntöne, aus denen alles wächst, was der Werfer verschießt. */
export const ALGENTOENE = ['#5fbf7a', '#3f9a68', '#8fd66a'] as const;
const laengs = (k: Bastler, profil: readonly P2[], a: Anstrich, { x = 0, y = 0, z = 0, ecken = 12 }: { x?: number; y?: number; z?: number; ecken?: number } = {}, hart?: number): void => k.bei(lage(x, y, z, 0, 0, -R), () => k.drehkoerper(profil, ecken, a, hart));

/** Die Bänder im Stein, von einem Ende zum anderen: bis wohin sie gehen (−1 bis 1) und ihre Farbe. Ungleich breit, sonst sähe er gestreift aus und nicht gewachsen. */
const BAENDER: readonly (readonly [bis: number, farbe: string])[] = [[-0.62, '#6f8ea6'], [-0.5, '#f3e9d6'], [-0.12, '#86a7bb'], [-0.05, '#f3e9d6'], [0.16, '#d79a86'], [0.24, '#f3e9d6'], [0.66, '#7c9db3'], [0.74, '#f3e9d6'], [1, '#64839c']];
/** Ein runder, flach geschliffener Kiesel, `r` lang vom Ursprung aus, mit schrägen Adern quer hindurch. */
export function kieselstein(k: Bastler, r: number, ecken = 12): void {
  const weit = (t: number): number => r * 0.82 * Math.sqrt(Math.max(0, 1 - Math.abs(t) ** 2.3));
  k.bei(lage(0, 0, 0, 0, 0, -R + 0.42), () => k.bei(new Matrix4().makeScale(1, 1, 0.62), () => {
    let ab = -1;
    for (const [bis, farbe] of BAENDER) {
      const von = ab, n = Math.max(1, Math.round((bis - von) / 0.17));
      // Um die Adern herum ohne Strich: Er ist ein Stein und kein Stapel.
      k.drehkoerper(Array.from({ length: n + 1 }, (_, i): P2 => { const t = von + ((bis - von) * i) / n; return [weit(t), t * r]; }), ecken, { farbe, muster: 'stift', linie: 1.2 }, 0);
      ab = bis;
    }
  }));
  // Ein Glanz vom Wasser, in dem er lag.
  k.zug([[-r * 0.5, r * 0.3], [-r * 0.28, r * 0.46], [0, r * 0.5]], '#f3f8fb', 2.6, r * 0.47);
}
export const kieselform = (k: Bastler): void => kieselstein(k, 0.6);

/** Eine Alge, die aus dem Wasser guckt: ein Stängel mit einem Auge obenauf. */
function guckt(k: Bastler, x: number, z: number, h: number, schief: number, ton: string): void {
  k.schlauch([[x, 0, z], [x + schief * 0.3, h * 0.55, z], [x + schief, h, z]], (t) => 0.06 - 0.02 * t, 6, papp(ton, 1));
  k.bei(lage(x + schief, h + 0.07, z), () => { k.kugel(0.115, 9, { farbe: '#ffffff', linie: 1.1 }); k.bei(lage(0.075, 0.01, 0.05), () => k.kugel(0.06, 7, { farbe: FARBE.tinte, linie: 0 })); });
}
/**
 * Halb Tauchglocke, halb Strahlenkanone: oben ein Glas voll grüner Suppe, aus der drei Algen nach vorn gucken, wohin es geht, hinten eine kleine Schiffsschraube, um den Lauf drei leuchtende Ringe und vorn ein
 * Trichter, aus dem es schon herauswächst.
 */
export function algenform(k: Bastler): void {
  laengs(k, [[0, -0.95], [0.25, -0.92], [0.36, -0.72], [0.36, 0.2], [0.24, 0.42], [0.15, 0.5], [0, 0.5]], papp('#3f6f9a', 1.7));
  for (const x of [-0.66, 0.1]) laengs(k, [[0.365, x - 0.05], [0.41, x - 0.03], [0.41, x + 0.03], [0.365, x + 0.05]], papp('#e0a94a', 1.1));
  // Ein Bullauge an der Seite.
  for (const s of [-1, 1]) k.bei(lage(-0.28, 0, s * 0.33, s > 0 ? 0 : Math.PI), () => { k.bei(lage(0, 0, 0, 0, R), () => k.drehkoerper([[0.13, 0], [0.2, 0.01], [0.2, 0.06], [0.13, 0.07]], 11, papp('#e0a94a', 1.1), 0.5)); k.bei(lage(0, 0, 0.056), () => k.blatt(kreis(0.14, 11), leuchtet('#9ff0d8', 0.8))); });
  // Die Schraube, die ihn im Wasser nach vorn schieben soll; sie ist zu klein.
  laengs(k, [[0, -1.2], [0.07, -1.16], [0.07, -0.9]], papp('#c3cfd2', 1.1), { ecken: 7 });
  for (let i = 0; i < 3; i++) k.bei(lage(-1.08, 0, 0, R, 0, 0), () => k.bei(lage(0, 0, 0, 0, 0, (i * 2 * Math.PI) / 3 + 0.3), () => k.bei(lage(0.2, 0, 0, 0, 0.5), () => k.platte([[-0.16, -0.05], [0.1, -0.12], [0.18, 0], [0.1, 0.12], [-0.16, 0.05]], 0.03, papp('#ff8a6b', 1.1), papp('#ff8a6b', 1.1), papp('#ff8a6b', 1.1)))));
  // Das Glas ist oben offen, und die Suppe steht darin bis fast an den Rand.
  k.bei(lage(0.16, 0.33, 0), () => {
    k.drehkoerper([[0.16, 0], [0.3, 0.05], [0.37, 0.2], [0.35, 0.37], [0.3, 0.44]], 13, leuchtet('#4fb98c', 1.6), 0.2);
    k.drehkoerper([[0.3, 0.42], [0.36, 0.43], [0.36, 0.49], [0.29, 0.5], [0.29, 0.43], [0, 0.43]], 13, papp('#e0a94a', 1.2), 0.5);
    k.bei(lage(0, 0.455, 0, 0, -R), () => k.blatt(kreis(0.27, 11), leuchtet('#a5f2b8', 0.8)));
    k.bei(lage(0, 0.44, 0), () => { guckt(k, 0.08, 0.1, 0.3, 0.1, ALGENTOENE[0]); guckt(k, 0.02, -0.12, 0.44, 0.06, ALGENTOENE[1]); guckt(k, -0.12, 0.02, 0.2, -0.04, ALGENTOENE[2]); });
  });
  // Der Lauf mit den Ringen, jeder kleiner als der davor.
  laengs(k, [[0.13, 0.46], [0.12, 1.16], [0, 1.16]], papp('#c3cfd2', 1.3), { ecken: 9 });
  for (const [x, r] of [[0.62, 0.3], [0.82, 0.26], [1.0, 0.22]] as const) laengs(k, [[r - 0.09, x - 0.03], [r, x - 0.045], [r, x + 0.045], [r - 0.09, x + 0.03], [r - 0.09, x - 0.03]], leuchtet(ALGENGRUEN, 1.1), { ecken: 11 }, 0.5);
  laengs(k, [[0.12, 1.1], [0.17, 1.2], [0.33, 1.52], [0.38, 1.6], [0.33, 1.61], [0.13, 1.3], [0, 1.3]], papp('#ff8a6b', 1.7), { ecken: 13 });
  for (const [i, [y, z, l]] of ([[-0.22, 0.1, 0.42], [-0.16, -0.2, 0.3], [0.04, 0.27, 0.24]] as const).entries()) k.schlauch([[1.38, y * 0.4, z * 0.5], [1.55, y * 0.85, z * 0.9], [1.67, y - l * 0.1, z], [1.73, y - l * 0.35, z * 1.05], [1.72, y - l * 0.65, z * 1.1], [1.65, y - l, z * 1.15]], (t) => 0.07 - 0.05 * t, 5, papp(ALGENTOENE[i]!, 1));
}
