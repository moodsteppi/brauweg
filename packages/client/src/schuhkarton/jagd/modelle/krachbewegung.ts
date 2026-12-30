/**
 * Wie sich bewegt, was im Haus Krach macht: je Art eine kleine Szene aus mehreren Teilen. Jede Lage ist eine reine Funktion der Sekunden,
 * seit jemand darauftrat. So lässt sie sich prüfen, kommt auf jedem Gerät gleich an, und der Zufall steckt in der Nummer statt im Bild.
 *
 * Alles steht im Maß des Krachmachers: der Ursprung ist seine Mitte am Boden, x läuft längs. Was wie aussieht, baut krachzeug.ts.
 * `AUFPRALL` sagt, wann dabei etwas aufschlägt, klingelt oder platzt. Die Bewegung rechnet mit denselben Zahlen, darauf darf also der Ton.
 */
import { Matrix4 } from 'three';

import type { KrachArt } from '@brauweg/schuhkarton-kern/jagd/typen';

import { klemme, lage, mische, wuerfel } from '../../modelle/stil-haus';

/** So hoch über dem Boden liegt es: Teppiche, Schnee und Schwellen bleiben darunter. */
export const LIEGT = 0.045;
const R = Math.PI / 2, GANZ = Math.PI * 2;
/** Meter je Sekunde im Quadrat, wie bei den Menschen: Kleines fällt hier schnell. */
const SCHWERE = 22;

/** `um`: Sekunden seit dem Darauftreten. `staerke`: 0 bis 1, das Lauteste dieser Art hat 1. */
export interface Aufprall { um: number; staerke: number }
/** `platz`: So weit um die Mitte steht nichts im Weg. */
export interface Mass { nr: number; lang: number; tief: number; platz: number; fein: boolean }
/** Wohin es davonspringt: `w` weg vom Fuß, 0 ist +z und R ist +x, wie im Kern. `x`: Dort, längs, steht der Fuß. */
export interface Tritt { w: number; x: number }
/** Die Lagen aller Teile. Vor dem Tritt und nach der `DAUER` liegt jedes genau in seiner `ruhe`; was dort die Größe 0 hat, sieht man nur unterwegs. */
export interface Szene { ruhe: readonly Matrix4[]; lege: (t: number, teil: number, tritt: Tritt) => Matrix4 }

/** So lange (s) dauert es, bis alles wieder liegt. Kürzer als die Pause im Kern (KRACHARTEN): Wer es noch einmal auslöst, findet es heil vor. */
export const DAUER: Readonly<Record<KrachArt, number>> = { ente: 2.4, folie: 0.85, glocke: 2.4, diele: 1.4, kruemel: 0.95, dosen: 3.9, klavier: 0.56, murmeln: 2.9 };
/** So weit über seinen Rand hinaus und so hoch kommt dabei ein Teil. */
export const RAGT: Readonly<Record<KrachArt, { weit: number; oben: number }>> = {
  ente: { weit: 0.9, oben: 1.85 }, folie: { weit: 0.5, oben: 0.9 }, glocke: { weit: 0.3, oben: 0.9 }, diele: { weit: 0.7, oben: 1.7 },
  kruemel: { weit: 0.75, oben: 1.25 }, dosen: { weit: 0.95, oben: 1.8 }, klavier: { weit: 0.5, oben: 2.2 }, murmeln: { weit: 0.5, oben: 0.7 },
};

// ---------------------------------------------------------------- Werkzeug

const weich = (t: number): number => { const s = klemme(t); return s * s * (3 - 2 * s); };
/** Wie viel von `von` bis `bis` schon um ist, 0 bis 1. */
const anteil = (t: number, von: number, bis: number): number => klemme((t - von) / (bis - von));
/** Klingt vor dem Ende ganz aus: Dort muss alles genau liegen. */
const aus = (t: number, ende: number, ueber: number): number => weich((ende - t) / ueber);
/** Ein Hüpfer nach dem anderen, jeder `rest`-mal so hoch wie der davor. */
interface Hupf { ab: number; bis: number; hoch: number }
function huepfer(ab: number, hoch: number, rest: number, mal: number): Hupf[] {
  const l: Hupf[] = [];
  for (let i = 0, t = ab, h = hoch; i < mal; i++, h *= rest) { const bis = t + 2 * Math.sqrt((2 * h) / SCHWERE); l.push({ ab: t, bis, hoch: h }); t = bis; }
  return l;
}
function hoehe(l: readonly Hupf[], t: number): number {
  for (const { ab, bis, hoch } of l) if (t > ab && t < bis) { const s = (t - ab) / (bis - ab); return 4 * hoch * s * (1 - s); }
  return 0;
}
/** Nach jedem Aufprall zittert es und beruhigt sich: `tempo` Bogenmaß und `matt` je Sekunde. */
function zittert(l: readonly Aufprall[], t: number, tempo: number, matt: number): number {
  let s = 0;
  for (const { um, staerke } of l) if (t > um) s += staerke * Math.exp(-matt * (t - um)) * Math.sin(tempo * (t - um));
  return s;
}
const rund = (um: number, staerke: number): Aufprall => ({ um: Math.round(um * 1000) / 1000, staerke: Math.round(staerke * 100) / 100 });
const nachZeit = (l: readonly Aufprall[]): Aufprall[] => [...l].sort((a, b) => a.um - b.um);
const mal = (a: Matrix4, ...rest: readonly Matrix4[]): Matrix4 => { for (const m of rest) a.multiply(m); return a; };
const groesse = (breit: number, hoch = breit, tief = breit): Matrix4 => new Matrix4().makeScale(breit, hoch, tief);
/** Gibt es gerade nicht. */
const WEG = groesse(0);
/** Je Teil ein eigener Bereich von Zufall, aus der Nummer. */
const zahlen = (nr: number, anzahl: number): number[] => { const z = wuerfel(1009 + nr * 31); return Array.from({ length: anzahl }, () => z()); };

// ---------------------------------------------------------------- Ente: platt, hoch, um, kullert, wieder auf

const ENTE = { platt: 0.09, los: 0.22, flug: huepfer(0.22, 0.72, 0.2, 2), auf: huepfer(1.62, 0.3, 0.14, 2), mitte: 0.2 } as const;
const ENTE_PRALL = [rund(0.03, 0.6), rund(ENTE.los, 0.9), ...ENTE.flug.map((h, i) => rund(h.bis, i ? 0.35 : 1)), ...ENTE.auf.map((h, i) => rund(h.bis, i ? 0.25 : 0.6))];
/** Teile: der Rumpf, der Kopf (er nickt nach) und der Schatten. */
function ente({ platz }: Mass): Szene {
  const ruhe = [lage(0, LIEGT, 0), lage(0, LIEGT, 0), lage(0, 0.036, 0)], frei = Math.max(0, Math.min(0.42, platz - 0.34));
  return {
    ruhe,
    lege(t, teil, { w }) {
      if (t >= DAUER.ente) return ruhe[teil]!.clone();
      const seite = Math.sin(w) < 0 ? -1 : 1, [flug, zweiter] = ENTE.flug, [hoch] = ENTE.auf, gelandet = flug!.bis, auf = anteil(t, hoch!.ab, hoch!.bis), zurueck = 1 - weich(auf);
      // Vom Fuß weg und auf die Seite; dort schaukelt sie, bis sie sich mit einem Satz wieder hinstellt.
      const kullert = t > gelandet ? 1.05 * Math.exp(-1.7 * (t - gelandet)) * Math.sin(9.5 * (t - gelandet)) : 0;
      const kippt = seite * ((R * weich(anteil(t, flug!.ab + 0.1, gelandet)) + kullert) * zurueck - 0.42 * (t > hoch!.bis ? Math.exp(-5 * (t - hoch!.bis)) * Math.sin(15 * (t - hoch!.bis)) : 0) * aus(t, DAUER.ente, 0.3));
      const fort = anteil(t, flug!.ab, gelandet) * 0.75 + weich(anteil(t, zweiter!.ab, zweiter!.bis + 0.2)) * 0.25;
      const x = (Math.sin(w) * frei * fort + seite * 0.24 * kullert) * zurueck, z = Math.cos(w) * frei * fort * zurueck, y = hoehe(ENTE.flug, t) + hoehe(ENTE.auf, t);
      if (teil === 2) return mal(lage(x, 0.036, z), groesse(1 / (1 + 0.7 * y), 1));
      // Losgelassen schnellt sie über ihre Größe hinaus, und jede Landung staucht sie noch einmal.
      const feder = t < ENTE.los ? weich(t / ENTE.platt) : Math.exp(-8 * (t - ENTE.los)) * Math.cos(22 * (t - ENTE.los)), stauch = zittert(ENTE_PRALL.slice(2), t, 26, 11);
      const gross = klemme(1 - 0.74 * feder - 0.3 * stauch * aus(t, DAUER.ente, 0.3), 0.2, 1.5), breit = Math.min(1.5, 1 / Math.sqrt(gross));
      const m = mal(lage(x, LIEGT + y + ENTE.mitte * gross + (0.27 - ENTE.mitte) * Math.min(1, Math.abs(Math.sin(kippt))), z, 0, 0, kippt), groesse(breit, gross, breit), lage(0, -ENTE.mitte, 0));
      return teil === 0 ? m : mal(m, lage(0, 0.28, 0.06, 0, 0.55 * zittert(ENTE_PRALL, t, 19, 6) * aus(t, DAUER.ente, 0.3)), lage(0, -0.28, -0.06));
    },
  };
}

// ---------------------------------------------------------------- Folie: Blase um Blase platzt, die Ecken schlagen hoch

/** So viele Blasen platzen: die dicken. Die flachen ringsum gehören zur Folie. */
const PLATZT = { fein: 8, grob: 4, ab: 0.02, alle: 0.46, heil: 0.62, fertig: 0.83 } as const;
const platztUm = (rang: number, n: number): number => PLATZT.ab + (rang / (n - 1)) * PLATZT.alle;
/** Wo die dicken Blasen sitzen, in Anteilen der halben Maße: Die ersten Zahlen reichen auch allein für eine lose Reihe. */
const BLASEN = [[-0.62, 0.3], [-0.3, -0.36], [0.02, 0.24], [0.34, -0.3], [0.64, 0.34], [-0.1, -0.62], [0.24, 0.62], [-0.44, -0.02]] as const;
export const folienblasen = ({ lang, tief, fein }: Mass): [number, number][] => BLASEN.slice(0, fein ? PLATZT.fein : PLATZT.grob).map(([x, z]) => [(x * lang) / 2, (z * tief) / 2]);
/** So lang ist die Falte an jeder Ecke, von der Ecke aus an beiden Rändern gemessen. */
export const folienecke = (tief: number): number => 0.36 * tief;
/** Teile: die Folie, vier Ecken, dann die dicken Blasen. */
function folie(m: Mass): Szene {
  const { lang, tief } = m, e = folienecke(tief), orte = folienblasen(m), z = zahlen(m.nr, 40);
  const ecken = ([[1, 1], [-1, 1], [-1, -1], [1, -1]] as const).map(([sx, sz]) => lage(sx * (lang - e) / 2, 0, sz * (tief - e) / 2, Math.atan2(sx, sz)));
  const ruhe = [lage(0, LIEGT, 0), ...ecken.map((q) => mal(lage(0, LIEGT, 0), q)), ...orte.map(([x, zz]) => lage(x, LIEGT, zz))];
  return {
    ruhe,
    lege(t, teil, { w }) {
      if (t >= DAUER.folie) return ruhe[teil]!.clone();
      // Sie rutscht unter dem Fuß ein Stück mit.
      const rutscht = 0.09 * Math.sin(Math.PI * weich(t / 0.7)), decke = lage(Math.sin(w) * rutscht, LIEGT, Math.cos(w) * rutscht, 0.05 * Math.sin(Math.PI * weich(t / 0.7)));
      if (teil === 0) return decke;
      if (teil < 5) {
        const s = t - 0.02 - 0.055 * ((teil * 2 + (Math.sin(w) < 0 ? 2 : 0)) % 5), hoch = 1.35 * Math.sin(Math.PI * anteil(s, 0, 0.34) ** 0.7) + 0.4 * Math.sin(Math.PI * anteil(s, 0.34, 0.52));
        return mal(decke, ecken[teil - 1]!, lage(0, 0, 0, 0, -hoch));
      }
      const i = teil - 5, [x, zz] = orte[i]!, weg = (p: readonly [number, number]): number => p[0] * Math.sin(w) + p[1] * Math.cos(w), rang = orte.filter((p, j) => weg(p) < weg(orte[i]!) || (weg(p) === weg(orte[i]!) && j < i)).length;
      const um = platztUm(rang, orte.length), hin = mal(decke, lage(x, 0, zz));
      if (t < um) { const s = anteil(t, um - 0.08, um); return mal(hin, groesse(1 + 0.3 * s, 1 + 1.1 * s)); }
      const heilt = PLATZT.heil + 0.012 * rang;
      // Neu aufgeblasen, ein wenig zu dick, dann wie zuvor.
      if (t > heilt) { const s = anteil(t, heilt, PLATZT.fertig); return mal(hin, groesse(Math.min(1, 0.4 + s), klemme(1 - (1 - s) ** 2 + 0.7 * Math.sin(Math.PI * s) * s, 0.02, 2))); }
      // Geplatzt liegt sie auf dem Rücken: Dort klebt der Papierstern. Er springt hoch und bleibt schief liegen.
      const s = t - um, h = 0.34 * Math.sin(Math.PI * anteil(s, 0, 0.24)), schief = 0.8 * (z[i * 3]! - 0.5) * Math.sin(Math.PI * anteil(s, 0, 0.24));
      return mal(hin, lage(0, 0.03 + h, 0, z[i * 3 + 1]! * GANZ * weich(s / 0.24), Math.PI + schief), groesse((0.55 + 0.95 * weich(s / 0.07) - 0.55 * anteil(s, 0.12, 0.3)) * (1 - 0.6 * anteil(t, heilt - 0.05, heilt)), 0.4));
    },
  };
}

// ---------------------------------------------------------------- Glöckchen: Die Schnur zuckt, jedes schwingt für sich

const SCHNUR = { teile: 5, los: 0.1, wellen: 2.7 } as const;
/** So hoch hängt die Schnur, `s` von 0 bis 1 von Rolle zu Rolle. */
export const schnurhoehe = (s: number): number => 0.3 - 0.06 * (1 - (2 * s - 1) ** 2);
const schnurhalb = (lang: number): number => lang / 2 - 0.12;
/** Sekunden je Schwung: Keines schwingt wie sein Nachbar. */
const glockentakt = (i: number): number => 1 / (1.55 + 0.21 * ((i * 2) % 4));
const glockenbeginn = (i: number): number => 0.05 + 0.07 * i;
const GLOCKENMATT = 1.1;
/** Teile: das mittlere Stück der Schnur, die vier anderen von links nach rechts, dann vier Glöckchen. */
function glocke({ lang }: Mass): Szene {
  const halb = schnurhalb(lang), n = SCHNUR.teile;
  const knoten = (t: number, j: number, { w, x }: Tritt): [number, number, number] => {
    const s = j / n, y = schnurhoehe(s);
    if (t >= DAUER.glocke || j === 0 || j === n) return [-halb + 2 * halb * s, y, 0];
    // Gezupft wie eine Saite, dort, wo der Fuß hängen bleibt: drei Wellen, jede höhere vergeht schneller.
    const bei = klemme(0.5 + x / (2 * halb), 0.2, 0.8), zieht = weich(t / SCHNUR.los) * aus(t, DAUER.glocke, 0.6), frei = Math.max(0, t - SCHNUR.los);
    let quer = 0, tiefer = 0;
    for (let k = 1; k <= 3; k++) {
      const c = ((2 * Math.sin(Math.PI * k * bei)) / (Math.PI ** 2 * k * k * bei * (1 - bei))) * Math.sin(Math.PI * k * s), matt = Math.exp(-(0.7 + 0.7 * k) * frei);
      quer += c * matt * Math.cos(GANZ * SCHNUR.wellen * k * frei); tiefer += c * matt * Math.cos(GANZ * SCHNUR.wellen * 1.31 * k * frei);
    }
    return [-halb + 2 * halb * s, y - 0.1 * tiefer * zieht, (Math.cos(w) < 0 ? -1 : 1) * 0.34 * quer * zieht];
  };
  const lege = (t: number, teil: number, tritt: Tritt): Matrix4 => {
    if (teil < n) {
      const j = teil === 0 ? 2 : teil <= 2 ? teil - 1 : teil, [ax, ay, az] = knoten(t, j, tritt), [bx, by, bz] = knoten(t, j + 1, tritt);
      // Das Stück ist einen Meter lang gebaut und wird auf den Weg von Knoten zu Knoten gelegt.
      return new Matrix4().set(bx - ax, 0, 0, (ax + bx) / 2, by - ay, 1, 0, (ay + by) / 2, bz - az, 0, 1, (az + bz) / 2, 0, 0, 0, 1);
    }
    const i = teil - n, [x, y, z] = knoten(t, i + 1, tritt), rang = tritt.x > 0 ? 3 - i : i, s = Math.max(0, t - glockenbeginn(rang));
    if (t >= DAUER.glocke || s === 0) return lage(x, y, z);
    const matt = Math.exp(-GLOCKENMATT * s) * aus(t, DAUER.glocke, 0.7), dreh = (GANZ * s) / glockentakt(rang);
    return lage(x, y, z, 0, (Math.cos(tritt.w) < 0 ? 1 : -1) * 1.5 * matt * Math.sin(dreh), 0.5 * matt * Math.sin(dreh * 1.37 + i) * weich(s / 0.2));
  };
  const still: Tritt = { w: 0, x: 0 };
  return { ruhe: Array.from({ length: n + 4 }, (_, i) => lege(Infinity, i, still)), lege };
}
/** Es klingelt an jedem Wendepunkt, bis man es nicht mehr hört. */
const GLOCKE_PRALL = [0, 1, 2, 3].flatMap((i) => Array.from({ length: 9 }, (_, j) => { const s = (j / 2 + 0.25) * glockentakt(i); return rund(glockenbeginn(i) + s, 1.13 * Math.exp(-GLOCKENMATT * s)); })).filter((a) => a.staerke > 0.16 && a.um < 1.9);

// ---------------------------------------------------------------- Diele: eine Wippe, die ausklappert

/** `weit`: wie steil (Bogenmaß). Reihum steht das eine Ende hoch, dann das andere. */
const WIPPT = [{ ab: 0, bis: 0.36, weit: 0.42 }, { ab: 0.36, bis: 0.6, weit: -0.24 }, { ab: 0.6, bis: 0.78, weit: 0.14 }, { ab: 0.78, bis: 0.91, weit: -0.085 }, { ab: 0.91, bis: 1.01, weit: 0.05 }, { ab: 1.01, bis: 1.08, weit: -0.03 }] as const;
/** Sie liegt auf einem Nagel auf und steht darum an einem Ende eine Spur hoch. */
const SCHIEF = 0.035;
const NAGEL = huepfer(0.05, 0.85, 0.12, 2);
/** Teile: das Brett und ein Nagel, der herausspringt und in sein Loch zurückfällt. */
export const nagelort = (lang: number, tief: number): [number, number, number] => [0.42 * lang, 0.062, -0.3 * tief];
function diele({ lang, tief }: Mass): Szene {
  const halb = lang / 2 - 0.04, [nx, ny, nz] = nagelort(lang, tief), ruhe = [lage(0, LIEGT + 0.03, 0, 0, 0, SCHIEF), mal(lage(0, LIEGT + 0.03, 0, 0, 0, SCHIEF), lage(nx, ny, nz))];
  return {
    ruhe,
    lege(t, teil, { w }) {
      if (t >= DAUER.diele) return ruhe[teil]!.clone();
      const jetzt = WIPPT.find((p) => t < p.bis), s = jetzt ? anteil(t, jetzt.ab, jetzt.bis) : 0, seite = Math.sin(w) < 0 ? -1 : 1;
      // Der Tritt schleudert das andere Ende hoch; danach fällt es nur noch.
      const wippt = jetzt ? seite * jetzt.weit * (s < 0.35 ? weich(s / 0.35) : 1 - ((s - 0.35) / 0.65) ** 2) : 0, liegtAuf = SCHIEF * (1 - weich(t / 0.05) * (1 - weich(anteil(t, 1.08, 1.36))));
      const brett = lage(0, LIEGT + 0.03 + halb * Math.sin(Math.abs(wippt)) + 0.12 * Math.sin(Math.PI * anteil(t, 0.1, 0.36)), 0, 0.05 * Math.sin(Math.PI * weich(t / 1.1)) * seite, 0, wippt + liegtAuf);
      if (teil === 0) return brett;
      const flug = anteil(t, NAGEL[0]!.ab, NAGEL[0]!.bis);
      return mal(brett, lage(nx, ny + hoehe(NAGEL, t), nz + 0.12 * Math.sin(Math.PI * flug), 0, 2 * GANZ * flug));
    },
  };
}
const DIELE_PRALL = nachZeit([rund(0.02, 0.75), ...WIPPT.map((p, i) => rund(p.bis, [1, 0.65, 0.42, 0.28, 0.18, 0.1][i]!)), rund(NAGEL[0]!.bis, 0.3)]);

// ---------------------------------------------------------------- Krümel: spritzen im Bogen auseinander

const KRUEMEL = { fein: 6, grob: 4, weg: 0.82 } as const;
const kruemelflug = (i: number, z: readonly number[]): Hupf[] => huepfer(0.02 + 0.012 * i, 0.3 + 0.45 * z[i * 4]!, 0.16, 2);
/** Teile: zweimal liegende Krümel, die nur aufhüpfen, dann die fliegenden. Die gibt es sonst nicht: Zurück müsste sie jemand tragen. */
function kruemel({ nr, lang, tief, platz, fein }: Mass): Szene {
  const n = fein ? KRUEMEL.fein : KRUEMEL.grob, z = zahlen(nr, 40), ruhe = [lage(0, LIEGT, 0), lage(0, LIEGT, 0), ...Array.from({ length: n }, () => WEG.clone())], rand = Math.min(platz - 0.15, Math.max(lang, tief) / 2 + 0.45);
  return {
    ruhe,
    lege(t, teil, { w }) {
      if (t >= DAUER.kruemel) return ruhe[teil]!.clone();
      if (teil < 2) { const h = huepfer(0.02 + 0.06 * teil, 0.13, 0.3, 3); return lage(0, LIEGT + hoehe(h, t), 0, (teil ? -0.12 : 0.12) * Math.sin(Math.PI * weich(anteil(t, 0.02, 0.6)))); }
      const i = teil - 2, flug = kruemelflug(i, z), fort = anteil(t, flug[0]!.ab, flug[0]!.bis) * 0.8 + anteil(t, flug[1]!.ab, flug[1]!.bis) * 0.2, wohin = w + ((i + 0.5) / n - 0.5) * 3.6 + (z[i * 4 + 1]! - 0.5) * 0.5;
      const ab = -0.25, bis = Math.max(0.3, rand * (0.72 + 0.28 * z[i * 4 + 2]!)), r = mische(0, bis, fort), da = weich(anteil(t, flug[0]!.ab, flug[0]!.ab + 0.04)) * (1 - weich(anteil(t, KRUEMEL.weg, DAUER.kruemel)));
      return mal(lage(Math.sin(w) * ab * (1 - fort) + Math.sin(wohin) * r, LIEGT + 0.035 + 0.004 * i + hoehe(flug, t), Math.cos(w) * ab * (1 - fort) + Math.cos(wohin) * r, wohin, fort * GANZ * (1 + Math.round(z[i * 4 + 3]!)) - R), groesse(da));
    },
  };
}
const KRUEMEL_PRALL = nachZeit([rund(0.02, 1), ...Array.from({ length: KRUEMEL.fein }, (_, i) => rund(kruemelflug(i, Array.from({ length: 24 }, () => 0.5))[0]!.bis, 0.45 - 0.04 * i))]);

// ---------------------------------------------------------------- Dosen: Der Turm fällt, die Dosen rollen, und jede hüpft wieder auf ihren Platz

/** x, z und y des Bodens: drei unten, eine oben. */
export const DOSENPLATZ = [[0, 0, 0.5], [-0.22, 0.12, 0], [0.22, 0.12, 0], [0, -0.26, 0]] as const;
const DOSE = { r: 0.2, h: 0.5 } as const;
/** Unten kippt eine nach der anderen; die oberste fällt durch die Luft. */
const KIPPT = { ab: [0, 0.03, 0.1, 0.17], dauer: 0.36 } as const;
const OBEN = huepfer(0.4, 0.22, 0.3, 3);
/** Dann baut er sich wieder auf, die oberste zuletzt. */
const STEHT = { ab: [3.32, 2.62, 2.84, 3.06], dauer: 0.36, hoch: 0.75 } as const;
/** Wohin eine von unten kippt: von der Mitte des Turms weg, und dabei etwas dorthin, wohin der Fuß stößt. */
const kipptNach = (i: number, w: number): number => { const [x, z] = DOSENPLATZ[i]!, a = Math.atan2(x, z); return a + 0.5 * Math.sin(w - a); };
/** Die oberste fliegt vom Fuß weg, aber in eine Lücke zwischen den anderen. */
const fliegtNach = (w: number): number => { const frei = (a: number): number => Math.max(...[1, 2, 3].map((i) => Math.cos(a - kipptNach(i, w)))); return [0, 0.2, -0.2, 0.4, -0.4, 0.6, -0.6].map((d) => w + d).reduce((l, a) => (frei(l) > 0.8 && frei(a) < frei(l) ? a : l)); };
/** Teile: die vier Dosen, die oberste zuerst. */
function dosen({ nr, platz }: Mass): Szene {
  const z = zahlen(nr, 16), ruhe = DOSENPLATZ.map(([x, zz, y], i) => lage(x, LIEGT + y, zz, i)), grenze = Math.min(1.3, platz - 0.3);
  /** Wo ihre Mitte ist, wohin ihre Achse zeigt, wie weit sie gekippt und wie weit um die Achse gerollt ist. */
  const gefallen = (t: number, i: number, w: number): { x: number; y: number; z: number; w: number; kippt: number; rollt: number } => {
    const oben = fliegtNach(w);
    if (i === 0) {
      // Erst mit dem Turm nach vorn, dann hinunter, dann springt sie dreimal auf und rutscht aus.
      const faellt = anteil(t, 0.03, OBEN[0]!.ab), r = grenze * 0.85 * (0.42 * faellt ** 1.4 + 0.42 * anteil(t, OBEN[0]!.ab, OBEN[2]!.bis) + 0.16 * weich(anteil(t, OBEN[2]!.bis, 1.5)));
      return { x: Math.sin(oben) * r, z: Math.cos(oben) * r, y: mische(0.75, DOSE.r, faellt ** 2) + 0.12 * Math.sin(Math.PI * faellt) + hoehe(OBEN, t), w: oben, kippt: R * weich(faellt) + (GANZ / 2) * weich(anteil(t, OBEN[0]!.ab, OBEN[0]!.bis)), rollt: t > OBEN[0]!.ab ? 1.6 * Math.exp(-1.3 * (t - OBEN[0]!.ab)) * Math.sin(5 * (t - OBEN[0]!.ab)) : 0 };
    }
    // Sie kippt über ihre Kante, prallt noch einmal vom Boden ab und rollt quer zu ihrer Achse davon, bis sie auspendelt.
    const [px, pz] = DOSENPLATZ[i]!, ab = KIPPT.ab[i]!, s = anteil(t, ab, ab + KIPPT.dauer), a = kipptNach(i, w), seite = Math.sin(a - oben) < 0 ? -1 : 1, liegt = Math.max(0, t - ab - KIPPT.dauer);
    const kippt = R * s ** 2 - 0.3 * Math.exp(-7 * liegt) * Math.abs(Math.sin(13 * liegt)), vor = DOSE.r - DOSE.r * Math.cos(kippt) + (DOSE.h / 2) * Math.sin(kippt);
    const rollt = (0.24 + 0.16 * z[i + 8]!) * (1 - Math.exp(-2.6 * liegt)) + 0.13 * Math.exp(-1.4 * liegt) * Math.sin(5.5 * liegt), n = a + seite * R;
    return { x: px + Math.sin(a) * vor + Math.sin(n) * rollt, z: pz + Math.cos(a) * vor + Math.cos(n) * rollt, y: DOSE.r * Math.sin(kippt) + (DOSE.h / 2) * Math.cos(kippt), w: a, kippt, rollt: (-seite * rollt) / DOSE.r };
  };
  return {
    ruhe,
    lege(t, teil, { w }) {
      if (t >= DAUER.dosen) return ruhe[teil]!.clone();
      const ab = STEHT.ab[teil]!, zurueck = anteil(t, ab, ab + STEHT.dauer), l = gefallen(Math.min(t, ab), teil, w), [px, pz, py] = DOSENPLATZ[teil]!, s = weich(zurueck);
      // Beim Aufbauen staucht sie sich zum Sprung und noch einmal, wenn sie steht.
      const duckt = t < ab ? 0.25 * weich(anteil(t, ab - 0.1, ab)) : 0.25 * (1 - anteil(t, ab, ab + 0.08)) + 0.22 * Math.sin(Math.PI * anteil(t, ab + STEHT.dauer, ab + STEHT.dauer + 0.12)), sinkt = duckt * DOSE.r * (t < ab + 0.1 ? 1 : 0);
      const kippt = mische(l.kippt % GANZ, l.kippt % GANZ > Math.PI ? GANZ : 0, s), rollt = mische(l.rollt, teil - l.w + GANZ * Math.round((l.rollt - teil + l.w) / GANZ), s), wohin = l.w;
      const hoch = 1 - (t > ab + 0.1 ? duckt : 0), y = mische(l.y - sinkt, py + (DOSE.h / 2) * hoch, s) + STEHT.hoch * 4 * zurueck * (1 - zurueck) * (teil === 0 ? 1 : 0.7);
      return mal(lage(mische(l.x, px, s), LIEGT + y, mische(l.z, pz, s), wohin, kippt), lage(0, 0, 0, rollt), groesse(1 + 0.4 * (1 - hoch), hoch), lage(0, -DOSE.h / 2, 0));
    },
  };
}
const DOSEN_PRALL = nachZeit([rund(0.02, 0.5), ...[1, 2, 3].map((i) => rund(KIPPT.ab[i]! + KIPPT.dauer, 0.7 - 0.06 * i)), rund(OBEN[0]!.ab, 1), ...OBEN.map((h, i) => rund(h.bis, [0.6, 0.35, 0.2][i]!)), ...STEHT.ab.map((ab, i) => rund(ab + STEHT.dauer, i ? 0.35 : 0.5))]);

// ---------------------------------------------------------------- Klaviermatte: Die Tasten gehen nacheinander hinunter, Noten steigen auf

export const TASTEN = 8, NOTEN = 4;
/** Ein Lauf von so vielen Tasten, vom Fuß aus. */
const LAUF = { tasten: 5, ab: 0.02, je: 0.075, haelt: 0.17 } as const;
/** So lange (s) steigt eine Note. Das ist länger, als die Matte still bleibt; darum gehören je zwei zu jedem zweiten Tritt. */
export const NOTENZEIT = 1.15;
/** Bei welcher Taste der Lauf beginnt und wohin er geht. */
export const klavierlauf = (lang: number, { w, x }: Tritt): { hin: 1 | -1; erste: number } => { const hin = Math.sin(w) < 0 ? -1 : 1; return { hin, erste: klemme(Math.round((x / lang + 0.5) * TASTEN - 0.5), hin > 0 ? 0 : LAUF.tasten - 1, hin > 0 ? TASTEN - LAUF.tasten : TASTEN - 1) }; };
export const tastenort = (lang: number, i: number): number => (i - (TASTEN - 1) / 2) * ((lang - 0.24) / TASTEN);
/** Teile: die Matte und acht Tasten; die Noten legt `note`. */
function klavier({ lang }: Mass): Szene {
  const ruhe = [lage(0, LIEGT, 0), ...Array.from({ length: TASTEN }, (_, i) => lage(tastenort(lang, i), LIEGT + 0.012, 0))];
  return {
    ruhe,
    lege(t, teil, tritt) {
      if (t >= DAUER.klavier) return ruhe[teil]!.clone();
      if (teil === 0) return lage(0, LIEGT + 0.015 * Math.sin(Math.PI * anteil(t, 0, 0.2)), 0);
      const taste = teil - 1, { hin, erste } = klavierlauf(lang, tritt), rang = (taste - erste) * hin, m = ruhe[teil]!.clone();
      if (rang < 0 || rang >= LAUF.tasten) return m;
      const s = t - LAUF.ab - rang * LAUF.je;
      // Gedrückt liegt sie auf dem Rücken, denn der ist bunt und leuchtet. Losgelassen schnellt sie etwas zu hoch.
      if (s >= 0 && s < LAUF.haelt) return mal(m, lage(0, 0.004, 0, 0, Math.PI), groesse(1, 0.1, 1));
      return s < 0 ? m : mal(m, lage(0, 0.09 * Math.exp(-16 * (s - LAUF.haelt)) * Math.abs(Math.sin(30 * (s - LAUF.haelt))) * aus(t, DAUER.klavier, 0.06), 0));
    },
  };
}
/** Eine Note aus Papier, `t` Sekunden nach ihrem Tritt: Sie wächst aus der Taste, schaukelt hoch und ist fort. */
export function note(t: number, teil: number, { w, x }: Tritt, { nr, lang }: Mass): Matrix4 {
  const zweite = teil % 2, ab = 0.03 + 0.16 * zweite, s = (t - ab) / (NOTENZEIT - ab);
  if (s <= 0 || s >= 1) return WEG.clone();
  const [a, b] = zahlen(nr * 7 + teil, 2), hin = Math.sin(w) < 0 ? -1 : 1, von = klemme(x + hin * (0.1 + 0.55 * zweite), -lang / 2 + 0.3, lang / 2 - 0.3), g = weich(s / 0.12) * (1 - weich((s - 0.8) / 0.2)), schaukelt = Math.sin(s * 9 + a! * GANZ);
  return mal(lage(von + 0.16 * schaukelt * s, LIEGT + 0.1 + 1.25 * (1 - (1 - s) ** 1.7), 0.1 * (b! - 0.5), w + Math.PI + 0.5 * schaukelt, 0, 0.35 * schaukelt), groesse(g));
}
const KLAVIER_PRALL = Array.from({ length: LAUF.tasten }, (_, i) => rund(LAUF.ab + i * LAUF.je, 1 - 0.12 * i));

// ---------------------------------------------------------------- Murmeln: auseinander, prallen am Ring ab, kullern zurück

export const murmelzahl = (fein: boolean): number => (fein ? 6 : 4);
export const murmelgroesse = (nr: number, i: number): number => 0.105 + 0.045 * zahlen(nr, 32)[i]!;
/** An dieser Schnur prallen sie ab, so weit, wie es im Kern klappert. */
export const RINGWEIT = 0.8;
const prallt = (i: number): number => 0.3 + 0.05 * ((i * 5) % 6);
/** Je Murmel ein Teil, die erste liegt in der Mitte. */
function murmeln({ nr, fein }: Mass): Szene {
  const z = zahlen(nr, 32), n = murmelzahl(fein), g = Array.from({ length: n }, (_, i) => murmelgroesse(nr, i));
  // Eine in der Mitte, die übrigen im Kreis darum: So liegt keine in der anderen, auch nicht, wenn alle am Ring sind.
  const richtung = g.map((_, i) => (i / (n - 1)) * GANZ + 0.35 * z[i + 8]!), ort = richtung.map((w, i): [number, number] => { const r = i ? 0.33 + 0.12 * z[i + 16]! : 0; return [Math.sin(w) * r, Math.cos(w) * r]; }), ruhe = ort.map(([x, zz], i) => lage(x, LIEGT + g[i]!, zz));
  return {
    ruhe,
    lege(t, i, { w }) {
      if (t >= DAUER.murmeln) return ruhe[i]!.clone();
      // Weg vom Fuß bis an die Schnur; die mittlere kommt nur halb so weit, sie stößt an die anderen.
      const [px, pz] = ort[i]!, r = g[i]!, um = prallt(i), hueb = huepfer(0.02, 0.1 + 0.16 * z[i + 24]!, 0.25, 2), wohin = i ? richtung[i]! + 0.35 * Math.sin(w - richtung[i]!) : w, weit = i ? RINGWEIT - r : 0.3;
      // Zurück geht es im Bogen und am Ziel ein Stück darüber hinaus.
      const da = 1.95 + 0.08 * i, heim = anteil(t, um, da), s = heim === 0 ? anteil(t, 0.02, um) ** 0.85 : (1 - heim) ** 1.8, nach = heim === 1 ? -0.14 * Math.exp(-3.4 * (t - da)) * Math.sin(8 * (t - da)) * aus(t, DAUER.murmeln, 0.3) : 0, bogen = (i % 2 ? 1 : -1) * 0.3 * Math.sin(Math.PI * heim) * s;
      const dx = Math.sin(wohin) * weit - px, dz = Math.cos(wohin) * weit - pz, achse = Math.atan2(dx, dz);
      return mal(lage(px + dx * (s + nach) - dz * bogen, LIEGT + r + hoehe(hueb, t), pz + dz * (s + nach) + dx * bogen, achse, (Math.hypot(dx, dz) * (s + nach)) / r), lage(0, 0, 0, -achse));
    },
  };
}
const MURMELN_PRALL = nachZeit([rund(0.02, 1), ...[0, 1, 2, 3, 4, 5].map((i) => rund(prallt(i), 0.75 - 0.07 * i)), rund(1.95, 0.25), rund(2.2, 0.18)]);

// ---------------------------------------------------------------- Für alle

const BAU: Readonly<Record<KrachArt, (m: Mass) => Szene>> = { ente, folie, glocke, diele, kruemel, dosen, klavier, murmeln };
export const szene = (art: KrachArt, m: Mass): Szene => BAU[art](m);
/** Wann es wie stark knallt, klappert, klingelt: Darauf lässt sich der Ton setzen. Nach der Zeit geordnet. */
export const AUFPRALL: Readonly<Record<KrachArt, readonly Aufprall[]>> = {
  ente: nachZeit(ENTE_PRALL), folie: Array.from({ length: PLATZT.fein }, (_, i) => rund(platztUm(i, PLATZT.fein), 0.65 + 0.35 * ((i * 3) % 4) / 3)), glocke: nachZeit(GLOCKE_PRALL), diele: DIELE_PRALL,
  kruemel: KRUEMEL_PRALL, dosen: DOSEN_PRALL, klavier: KLAVIER_PRALL, murmeln: MURMELN_PRALL,
};

/** So lange (s) klappert etwas nach, wenn neben ihm die Faust einschlägt. */
export const BEBT = 0.9;
/** So viele Teile, von vorn gezählt, bleiben dabei liegen: Die Schnur risse sonst von ihren Rollen, und eine Folie klappert nicht. */
export const STARR: Readonly<Record<KrachArt, number>> = { ente: 0, folie: 5, glocke: 5, diele: 0, kruemel: 0, dosen: 0, klavier: 1, murmeln: 0 };
/**
 * Ein Beben, `t` Sekunden danach: Ein Teil hüpft ein paarmal auf der Stelle und wackelt dabei, jedes für sich. `kraft` 0 bis 1; `hoch`, wie
 * weit es dabei abhebt (m). Dasselbe bekommt, wer im Gerät „weniger Bewegung“ eingestellt hat, statt der ganzen Szene: Man sieht, was
 * klang, aber nichts fliegt.
 */
export function bebt(ruhe: Matrix4, t: number, teil: number, kraft: number, hoch = 0.13): Matrix4 {
  if (t >= BEBT || t <= 0) return ruhe.clone();
  const takt = 21 + 7 * ((teil * 0.618) % 1), matt = (1 - t / BEBT) ** 2 * kraft;
  return mal(new Matrix4().makeTranslation(0, hoch * matt * Math.abs(Math.sin(t * takt)), 0), ruhe, lage(0, 0, 0, 0.14 * matt * Math.sin(t * takt * 0.8), 0.13 * matt * Math.sin(t * takt), 0.13 * matt * Math.sin(t * takt * 1.13)));
}
