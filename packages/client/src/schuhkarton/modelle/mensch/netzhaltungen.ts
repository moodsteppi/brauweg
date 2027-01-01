/**
 * Durch das Lasernetz der Weltraumspinne (lasernetz.ts im Kern): für jede Lücke eine eigene Bewegung, jede aus der Hocke heraus und wieder in sie hinein.
 *
 *   drüber     oben      Hocksprung, die Knie an der Brust
 *   bäuchlings unten     ein Satz flach auf den Bauch, und hindurchgerutscht
 *   vorbei     seitlich  auf einem Fuß einmal um sich selbst, schräg an den Fäden vorbei
 *   hecht      oben      die Hände voran durch das kleine Loch, und drüben eine Rolle
 *   limbo      unten     rückwärts gebogen, die Nase knapp unter dem letzten Faden
 *
 * Der Kern schiebt sie dabei von Platz zu Platz (`netzweg`) und lässt die Füße am Boden; alles Hoch, Tief und Quer ist hier. Gerechnet wird in Metern und erst am Schluss durch die Beinlänge
 * geteilt: Die Fäden hängen für alle gleich hoch, also muss ein Pinguin höher hinauf als einer mit langen Beinen. Ob jemand einen Faden berührt, misst netzprobe.test.ts.
 */
import { platzX } from '@brauweg/schuhkarton-kern/jagd/lasernetz';
import { NETZ } from '@brauweg/schuhkarton-kern/jagd/werte';

import { tunneltiefe } from '../../jagd/ebene';
import type { Lauf, Zustandsart } from './grundhaltung';
import { fuss, hand, lege, type Pose, type Seite } from './pose';
import { klemme, mische, stufe, welle } from './rechnen';

/** So steil (Bogenmaß) fällt der Gang dort vom Bad weg ab: Wer flach am Boden liegt, liegt schräg wie er. */
const GEFAELLE = Math.atan2(tunneltiefe(platzX(NETZ.ebenen)) - tunneltiefe(platzX(0)), NETZ.ebenen * NETZ.abstand);
const SEITEN = [['L', 1], ['R', -1]] as const;
/** Ein Arm im Bogen um die Schulter: 0 hängt er, positiv geht es nach vorn und oben (π ist senkrecht hoch). `weit`: so weit steht er zur Seite ab. */
function arm(p: Pose, s: Seite, winkel: number, weit: number, ell = 0.3, lang = 0.96): void {
  const r = lang * Math.sqrt(Math.max(0, 1 - weit * weit));
  hand(p, s, { x: weit, y: -Math.cos(winkel) * r, z: Math.sin(winkel) * r, ell });
}
/** Die Hocke, 0 bis 1: Becken zurück, Rücken rund, der Blick bleibt vorn. */
function hocke(p: Pose, tief: number): void {
  lege(p, { beckenY: mische(0.96, 0.56, tief), beckenZ: -0.2 * tief, beckenKipp: 0.14 * tief });
  p.beuge += 0.5 * tief;
  p.stauch -= 0.08 * tief;
  p.kopfNick -= 0.44 * tief;
}
/** Erst ganz unten, dann hinauf und wieder hinab, 0 bis 1: So lange ist jemand in der Luft. Oben etwas flacher als ein Wurf, damit man die Haltung sieht. */
const bogen = (von: number, bis: number, u: number, flach = 0.62): number => { const v = klemme((u - von) / (bis - von), 0, 1); return (4 * v * (1 - v)) ** flach; };
/** Ein Satz nach vorn: erst bleibt der Körper zurück, dann überholt er seine Füße. So ist er schneller durch die Ebene, als der Kern ihn schiebt. */
const satz = (u: number): number => { const v = klemme((u - 0.06) / 0.88, 0, 1); return -Math.sin(2 * Math.PI * v) * Math.sin(Math.PI * v); };
/** Das Gleiche für jede: So viel ihrer Zeit ist um, und sie geht in der Hocke los und kommt in ihr an. */
/** `seite`: Dorthin liegt die Lücke der dritten Ebene, 1 ist links. `schraeg`: So fällt der Boden vor ihr ab. */
interface Hindurch { u: number; seite: number; b: number; hocke: number; schraeg: number }
function hindurch(l: Lauf): Hindurch {
  // Ohne Dauer (in einer Vorschau) gilt die gewöhnliche.
  const dauer = Math.abs(l.tempo) || NETZ.hindurch, u = klemme(l.t / dauer, 0, 1), seite = Math.sign(l.tempo) || 1;
  return { u, seite, schraeg: l.tempo === 0 ? 0 : -seite * GEFAELLE, b: l.bau.bein, hocke: 1 - stufe(0.08, 0.26, u) + stufe(0.78, 1, u) };
}
/** Dreht die ganze Figur um eine Stelle `h` Meter über der Hüfte statt um die Hüfte selbst. */
function dreheUm(p: Pose, kipp: number, h: number, b: number): void {
  p.kipp += kipp;
  p.wurzelY += (h * (1 - Math.cos(kipp))) / b;
  p.wurzelZ -= (h * Math.sin(kipp)) / b;
}
/** Wer seinem Platz voraus ist, hat auf der Schräge einen anderen Boden unter sich als dort. */
const aufDerSchraege = (p: Pose, { schraeg }: Hindurch, ganz: number): void => { p.wurzelY -= p.wurzelZ * Math.tan(schraeg) * ganz; };
const gesicht = (p: Pose, mut: number): void => lege(p, { auge: 1.15, braue: 0.45 - 0.5 * mut, zorn: 0.6 * mut, mundBreit: 0.85, mundBogen: mische(0.3, 0.55, mut), mundAuf: 0.3 });

/** Wer einen Schwanz oder einen langen Zipfel hat, steht so viel (m) weiter vorn: Er hinge sonst in der Ebene hinter ihm. */
const vorn = ({ bau }: Lauf): number => (bau.schmuck === 'dino' ? 0.13 : bau.schmuck === 'muetze' ? 0.1 : 0.03);
/** Was auf dem Kopf steht, stieße oben ans Gewölbe: So viel (m) niedriger springt sie. */
const hut = ({ bau }: Lauf): number => (bau.schmuck === 'muetze' ? 0.24 : bau.kluft === 'ritter' ? 0.17 : bau.schmuck === 'kochmuetze' || bau.schmuck === 'locken' ? 0.06 : bau.schmuck === 'tolle' ? 0.12 : 0);

// ---------------------------------------------------------------- Davor

/** Vor der nächsten Ebene. `tempo`: So weit ist die Lücke offen, 0 bis 1. Geht sie auf, duckt sie sich tiefer und holt mit den Armen aus: Man sieht ihr an, wann. */
function lauert(p: Pose, l: Lauf): void {
  const offen = klemme(l.tempo, 0, 1), w = welle(l.zeit * 0.9 + l.nummer * 0.3), tief = 0.62 + 0.3 * offen + 0.03 * w;
  hocke(p, tief);
  p.neige += 0.05 * w;
  p.beckenX += 0.06 * w;
  p.wurzelZ += vorn(l) / l.bau.bein;
  p.kopfGier += 0.12 * welle(l.zeit * 0.37) * (1 - offen);
  for (const [s, g] of SEITEN) {
    arm(p, s, mische(0.95, -0.75, offen) + g * 0.06 * w, mische(0.5, 0.34, offen), 0.3, 0.8);
    fuss(p, s, { x: 1.3, z: g * 0.1, dreh: 0.24, knie: 0.16, kipp: 0.22 * offen });
  }
  lege(p, { auge: 1.05 + 0.15 * offen, blickY: 0.1, braue: 0.1 + 0.25 * (1 - offen), zorn: 0.3 + 0.4 * offen, mundBreit: 0.8, mundBogen: 0.2, mundAuf: 0.1 * (1 - offen) });
}

// ---------------------------------------------------------------- Die fünf Lücken

/** 1, oben: mit beiden Beinen ab, die Knie an die Brust, und drüben federnd auf. */
function drueber(p: Pose, l: Lauf): void {
  const h = hindurch(l), { u, b } = h, zu = stufe(0.16, 0.36, u) * (1 - stufe(0.66, 0.88, u)), hoch = bogen(0.1, 0.92, u);
  hocke(p, h.hocke);
  // Die Sohlen sollen über den obersten Faden, so weit die Knie es nicht schon tun.
  p.wurzelY += (hoch * (0.77 - 0.62 * b - 0.25 * hut(l))) / b;
  p.wurzelZ += (0.16 * satz(u)) / b;
  p.kipp += 0.34 * zu - 0.16 * stufe(0.7, 0.9, u) * (1 - stufe(0.9, 1, u));
  p.beuge += 0.42 * zu;
  p.kopfNick -= 0.3 * zu;
  p.stauch -= 0.06 * zu;
  for (const [s, g] of SEITEN) {
    arm(p, s, mische(mische(-0.9, 2.3, stufe(0.06, 0.28, u)), 0.9, stufe(0.3, 0.7, u)), mische(0.3, 0.55, stufe(0.55, 0.8, u)), 0.4, mische(0.9, 0.72, zu));
    fuss(p, s, { x: 1.1, y: 0.62 * zu, z: 0.2 * zu + g * 0.04, kipp: 0.7 * stufe(0.06, 0.16, u) * (1 - stufe(0.2, 0.4, u)) - 0.15 * stufe(0.7, 0.9, u) * (1 - stufe(0.9, 1, u)), dreh: 0.18, knie: 0.15 });
  }
  gesicht(p, 1 - zu);
}

/** 2, unten: flach auf den Bauch und hindurch, die Arme nach hinten angelegt wie ein Pinguin auf dem Eis; drüben zieht sie die Knie unter sich und ist wieder auf den Füßen. */
function baeuchlings(p: Pose, l: Lauf): void {
  const h = hindurch(l), { u, b } = h, flach = stufe(0.03, 0.29, u) * (1 - stufe(0.64, 0.92, u)), knie = stufe(0.5, 0.68, u) * (1 - stufe(0.82, 1, u)), dick = bauch(l);
  hocke(p, h.hocke * (1 - flach));
  p.kipp += (1.5 + h.schraeg) * flach;
  p.wurzelY += ((dick - b) * stufe(0.07, 0.31, u) * (1 - stufe(0.64, 0.92, u)) + 0.06 * Math.sin(Math.PI * klemme(u / 0.26, 0, 1))) / b;
  p.wurzelZ += (0.08 * satz(u) - 0.28 * stufe(0.07, 0.19, u) * (1 - stufe(0.3, 0.48, u)) - 0.14 * stufe(0.62, 0.74, u) * (1 - stufe(0.9, 1, u))) / b;
  aufDerSchraege(p, h, flach);
  p.beckenZ -= 0.1 * flach;
  p.beuge -= 0.14 * flach;
  // Der Blick geht nach vorn, nicht in den Teppich.
  p.kopfNick -= 0.8 * flach;
  const paddelt = Math.sin(u * 26) * flach;
  // Die Hüfte sinkt schneller, als die Beine nach hinten ausschwingen: So lange zieht sie sie an, sonst steckten die Füße im Boden.
  const hoch = b * (1 + p.wurzelY), an = Math.max(0, 1 - hoch / (b * Math.max(0.2, Math.cos(p.kipp - h.schraeg * flach)))) * stufe(0, 0.1, flach) * (1 - stufe(1.2, 1.45, p.kipp));
  for (const [s, g] of SEITEN) {
    arm(p, s, mische(mische(-0.8, 1.5, stufe(0.02, 0.16, u)), -0.35, stufe(0.16, 0.36, u)) + 1.1 * stufe(0.66, 0.84, u), mische(0.32, 0.5, flach), 0.25, mische(0.9, 0.84, flach));
    fuss(p, s, { x: 1.15 + 0.3 * knie, y: flach * (0.05 + 0.05 * g * paddelt) + Math.max(0.62 * knie, Math.min(0.7, an)), z: -((0.08 * l.bau.schuh[2]) / 0.09 / b) * flach * (1 - 0.4 * knie) + 0.1 * knie + g * 0.05 * (1 - flach), kipp: 1.1 * flach * (1 - knie), dreh: 0.2, knie: 0.12 + 0.3 * knie });
  }
  gesicht(p, flach);
}
/** So dick ist sie am Bauch: So hoch liegt die Hüfte, wenn sie auf ihm rutscht. */
const bauch = ({ bau }: Lauf): number => Math.max(...bau.profil.map(([, r]) => r)) * bau.tiefe * 0.9 + 0.025;

/** 3, seitlich: ein Schritt schräg zur Wand, dort einmal um sich selbst und wieder in die Mitte. Nach außen legt sie sich in die Drehung. */
function vorbei(p: Pose, l: Lauf): void {
  const h = hindurch(l), { u, b, seite } = h, dort = stufe(0.08, 0.34, u) * (1 - stufe(0.66, 0.94, u)), dreht = stufe(0.1, 0.9, u), mitten = Math.sin(Math.PI * dreht);
  hocke(p, 0.8 * h.hocke * (1 - dort));
  p.beckenY -= 0.06 * dort;
  p.wurzelX += (seite * 0.43 * dort) / b;
  p.wurzelY += (0.05 * bogen(0.16, 0.5, u) + 0.05 * bogen(0.5, 0.86, u)) / b;
  p.gier += seite * 2 * Math.PI * dreht;
  p.roll -= seite * 0.1 * Math.cos(2 * Math.PI * dreht) * dort;
  p.stauch += 0.05 * mitten;
  p.brustGier += seite * 0.25 * Math.sin(2 * Math.PI * dreht);
  for (const [s, g] of SEITEN) {
    // Die Arme eng an der Brust: Damit dreht es sich schneller, und nichts steht ab.
    arm(p, s, mische(0.6, 1.25, dort), mische(0.5, -0.3, dort), 0.15, mische(0.9, 0.62, dort));
    const hebt = g * seite > 0 ? mitten : 0;
    fuss(p, s, { x: mische(1.3, 0.85, dort), y: 0.3 * hebt, z: 0.12 * hebt, kipp: 0.5 * dort * (1 - hebt), dreh: 0.1, knie: 0.1 });
  }
  gesicht(p, 1 - dort);
}

/** 4, oben und schmal: gestreckt ab, die Hände voran durch das Loch, dann macht sie sich klein und rollt sich in der Luft zu Ende. */
function hecht(p: Pose, l: Lauf): void {
  const h = hindurch(l), { u, b } = h, { bau } = l, mitte = bau.rumpf * 0.55, streckt = stufe(0.08, 0.34, u) * (1 - stufe(0.5, 0.64, u)), klein = stufe(0.52, 0.66, u) * (1 - stufe(0.82, 0.97, u));
  hocke(p, h.hocke);
  const kipp = 1.45 * stufe(0.03, 0.35, u) + (2 * Math.PI - 1.45) * stufe(0.5, 0.95, u);
  dreheUm(p, kipp, mitte, b);
  // In der Ebene ist die Mitte des Rumpfs genau in der Mitte des Lochs.
  p.wurzelY += (stufe(0.04, 0.34, u) * (1 - stufe(0.64, 0.97, u)) * (1.16 - hut(l) - b - mitte)) / b;
  p.wurzelZ += (0.2 * satz(u)) / b;
  p.beuge += 0.55 * klein;
  p.kopfNick += -0.5 * streckt + 0.35 * klein;
  p.stauch += 0.06 * streckt - 0.08 * klein;
  for (const [s, g] of SEITEN) {
    arm(p, s, mische(mische(-0.9, 2.95, stufe(0.02, 0.28, u)), 1.0, stufe(0.5, 0.68, u)), mische(0.26, 0.2, klein), 0.3, mische(0.96, 0.7, klein));
    fuss(p, s, { x: 1, y: 0.66 * klein + 0.02 * g * streckt, z: 0.3 * klein - 0.06 * streckt, kipp: 1.0 * streckt, dreh: 0.1, knie: 0.12 });
  }
  gesicht(p, streckt);
}

/** 5, unten und sehr tief: Die Füße gehen voraus, der Rücken biegt sich nach hinten, bis er fast den Boden streift. Zuletzt kommt der Kopf. */
function limbo(p: Pose, l: Lauf): void {
  const h = hindurch(l), { u, b } = h, biegt = stufe(0.06, 0.3, u) * (1 - stufe(0.8, 1, u)), w = Math.sin(u * 30) * biegt, tief = Math.max(0.3, bauch(l) + 0.07);
  hocke(p, h.hocke * (1 - biegt) * 0.9);
  p.kipp += h.schraeg * biegt;
  // Erst schieben sich die Füße vor, der Kopf bleibt noch. Am Ende ist sie ihrem Platz ein Stück voraus: Aufrichten kann sie sich erst, wenn auch der Kopf hindurch ist.
  p.wurzelZ += (0.2 * biegt + 0.2 * stufe(0.5, 0.8, u) * (1 - stufe(0.9, 1, u)) + 0.08 * satz(u)) / b;
  aufDerSchraege(p, h, biegt);
  p.beckenY = mische(p.beckenY, tief / b, biegt);
  // Die Knie tragen, die Hüfte schiebt sich vor, und von dort an liegt alles waagerecht in der Luft.
  p.beckenKipp -= 1.05 * biegt;
  p.beuge -= 0.5 * biegt;
  p.neige += 0.06 * w;
  p.kopfNick -= (l.bau.schmuck === 'churro' ? 0.3 : 0.95) * biegt;
  for (const [s, g] of SEITEN) {
    arm(p, s, mische(0.5, 0.15, biegt), mische(0.45, 0.9, biegt) + 0.04 * g * w, 0.1, 0.9);
    // Kleine Schritte, auf den Fersen.
    fuss(p, s, { x: mische(1.3, 1.7, biegt), y: 0.06 * Math.max(0, g * w), z: biegt * (0.1 + 0.05 * g * w) / b, kipp: 0.1 * biegt, dreh: 0.3, knie: 0.9 * biegt });
  }
  lege(p, { auge: 1.25, blickY: 0.5 * biegt, braue: 0.5, zorn: -0.3 * biegt, mundBreit: 0.7, mundBogen: -0.05, mundAuf: 0.12 });
}

// ---------------------------------------------------------------- Daneben

/** Am Faden hängengeblieben: Alles fährt auseinander und zittert, `strom` stellt ihr die Haare auf und lässt sie lila leuchten (werkstoffe.ts). Danach schüttelt sie sich. */
function elektrisch(p: Pose, l: Lauf): void {
  const dauer = Math.abs(l.tempo) || NETZ.zuckt, u = klemme(l.t / dauer, 0, 1), strom = stufe(0, 0.15, u) * (1 - stufe(0.42, 0.72, u)), z = Math.sin(l.t * 95) * strom, y = Math.sin(l.t * 71 + 1) * strom, nach = Math.sin(u * 40) * stufe(0.5, 0.65, u) * (1 - u);
  hocke(p, 0.55 * (1 - strom) + 0.1);
  p.strom = strom;
  p.wurzelY += 0.24 * strom;
  p.wurzelZ -= 0.3 * strom + 0.1 * (1 - u);
  p.kipp -= 0.12 * strom;
  p.roll += 0.07 * z;
  p.kopfRoll += 0.14 * y + 0.5 * nach;
  p.stauch += 0.06 * strom;
  for (const [s, g] of SEITEN) {
    arm(p, s, mische(0.6, 1.9, strom) + 0.16 * z * g, mische(0.5, 0.86, strom), 0.2, 0.95);
    hand(p, s, { finger: strom });
    fuss(p, s, { x: 1.3 + 0.5 * strom, y: 0.12 * strom + 0.1 * strom * Math.max(0, g * y), z: 0, dreh: 0.3, kipp: -0.2 * strom, knie: 0.3 * strom });
  }
  lege(p, { auge: 1.45 - 0.45 * u, lid: -1, braue: 1 - 0.6 * u, zorn: -0.7, mundBreit: mische(0.8, 1.25, strom), mundBogen: -0.35, mundAuf: 0.75 * strom });
}
/** Zum zweiten Mal: Es wirft sie rücklings durch die Ebene dahinter, die ihr dafür Platz macht. Ein Purzelbaum rückwärts. */
function wirft(p: Pose, l: Lauf): void {
  const dauer = Math.abs(l.tempo) || NETZ.zurueck, u = klemme(l.t / dauer, 0, 1), strom = stufe(0, 0.05, u) * (1 - stufe(0.25, 0.5, u)), klein = stufe(0.08, 0.3, u) * (1 - stufe(0.72, 0.95, u));
  hocke(p, 0.4 + 0.5 * stufe(0.75, 1, u));
  p.strom = strom;
  dreheUm(p, -2 * Math.PI * stufe(0.1, 0.9, u), l.bau.rumpf * 0.5, l.bau.bein);
  p.wurzelY += (0.34 * bogen(0.04, 0.92, u)) / l.bau.bein;
  p.beuge += 0.5 * klein;
  p.kopfNick += 0.3 * klein;
  for (const [s, g] of SEITEN) {
    arm(p, s, mische(1.9, 1.1, klein) + 0.2 * g * Math.sin(l.t * 60) * strom, mische(0.8, 0.3, klein), 0.3, mische(0.95, 0.7, klein));
    fuss(p, s, { x: 1.2, y: 0.55 * klein, z: 0.3 * klein, dreh: 0.2, knie: 0.2 });
  }
  lege(p, { auge: 1.3, lid: -1, braue: 0.8, zorn: -0.6, mundBreit: 1, mundBogen: -0.3, mundAuf: 0.6 * (1 - u) });
}

/** In der Reihenfolge der Ebenen, vom Bad aus gezählt. */
export const NETZSPRUENGE = ['netz_drueber', 'netz_baeuchlings', 'netz_vorbei', 'netz_hecht', 'netz_limbo'] as const;
/** `haengt`: Das Aufkommen gehört schon zur Bewegung, danach federt nicht noch einmal der Boden (landung.ts). `tempo` ist bei allen die Dauer; das Vorzeichen sagt, zu welcher Seite die Lücke liegt. */
export const NETZHALTUNGEN = {
  netz_lauert: { haltung: lauert, haerte: 26, haengt: true },
  netz_drueber: { haltung: drueber, haerte: 34, haengt: true },
  netz_baeuchlings: { haltung: baeuchlings, haerte: 34, haengt: true },
  netz_vorbei: { haltung: vorbei, haerte: 34, haengt: true },
  netz_hecht: { haltung: hecht, haerte: 31, haengt: true },
  netz_limbo: { haltung: limbo, haerte: 34, haengt: true },
  netz_zuckt: { haltung: elektrisch, haerte: 28, haengt: true },
  netz_wirft: { haltung: wirft, haerte: 34, haengt: true },
} as const satisfies Record<string, Zustandsart>;
