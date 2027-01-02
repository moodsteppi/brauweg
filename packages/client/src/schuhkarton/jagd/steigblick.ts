/**
 * Über Absätze hinauf zu einem Kästchen: Regalbretter, Stuhl und Tisch, Schubladen, Wannenrand und Schiff. Auf jedem zeigt die Kamera von selbst den nächsten, wie am Riesenbaum
 * (baumblick.ts). Drehen tut `zumSprung` in kamera.ts; hier steht nur, wohin.
 *
 * Die Wege stehen nirgends von Hand: Sie folgen aus dem, was im Kern fest steht, und daraus, wie weit ein Sprung trägt. Rückt dort ein Brett oder kommt ein Kästchen dazu, stimmt es hier von selbst.
 */
import { ABLAGEN, BOEDEN, FEST, freieSicht, imIrrgang, imKarton, istFrei, KAESTEN, klemme, liegtUeber, MAUERN, RUMPF, unterkante } from '@brauweg/schuhkarton-kern/jagd/arena';
import { BIOSPHAERE } from '@brauweg/schuhkarton-kern/jagd/biosphaere';
import type { Flaeche, Punkt, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';
import { KANTE, MENSCH } from '@brauweg/schuhkarton-kern/jagd/werte';

import type { Blickziel } from './kamera';

/** Was gleich hoch ist und sich berührt, ist ein Absatz: der Wannenrand aus fünf Stücken, der Tisch mit seinem Tuch. */
export interface Absatz {
  teile: readonly Flaeche[];
  y: number;
  /** So viele Absätze sind es noch bis oben. */
  rang: number;
  weiter: Absatz | null;
  /** Woran es weitergeht: der nächste Absatz oder, wenn man klettert, nur das, woran man sich festhält. */
  halt: readonly Flaeche[];
  /** Das Kästchen, das hier steht. */
  kasten: number | null;
  /** So groß, dass man auch aus anderen Gründen darauf herumläuft. */
  breit: boolean;
  /** Immer derselbe Gegenstand, nur mit anderen Zahlen: An ihm erkennt die Kamera, ob das Ziel ein neues ist. */
  blick: Blickziel;
}

/** Ab hier zieht der nächste Absatz den Blick an, und so weit darf man sich dann noch von ihm entfernen. */
const NAH = { an: 3.6, aus: 4.4 } as const;
/** Auf dem Boden erst dicht davor: Wer nur vorbeiläuft, soll nichts davon merken. */
const DAVOR = { weit: 1.5, gerade: 0.75 } as const;
/** Oben schaut sie einmal zum Kästchen, so lange. Danach ist Ruhe, denn auf dem Tisch läuft man auch weg vor dem Alien. */
const OBEN = 1.1;
/** Bis er nach der Landung steht, zählt nicht, wohin er läuft: Um eine Ecke zeigt der Schwung immer falsch. */
const LANDET = 0.6;
/** Ist jemand so weit weg vom letzten Absatz, ist er nicht gesprungen, sondern getragen worden oder gefallen. */
const VERLOREN = 6;
/** Ab so viel Länge ist ein Absatz breit. */
const BREIT = 6;
/** So viel von der Weite eines Sprungs nimmt jemand, der nicht auf den letzten Zentimeter abspringt. */
const SICHER = 0.9;
/** So viel steht das Ziel hinter der Kante: Dort landet man. */
const DAHINTER = 0.6;

const abstand = (a: Flaeche, b: Flaeche): number => Math.hypot(Math.max(0, Math.abs(a.x - b.x) - (a.b + b.b) / 2), Math.max(0, Math.abs(a.z - b.z) - (a.t + b.t) / 2));
/** Der Punkt von `f`, der `p` am nächsten ist, `innen` Meter hinter dessen Kante. */
const naechster = (f: Flaeche, p: Punkt, innen = 0): Punkt => {
  const b = Math.max(0, f.b / 2 - innen), t = Math.max(0, f.t / 2 - innen);
  return { x: klemme(p.x, f.x - b, f.x + b), z: klemme(p.z, f.z - t, f.z + t) };
};
const weg = (f: Flaeche, p: Punkt): number => { const q = naechster(f, p); return Math.hypot(q.x - p.x, q.z - p.z); };
const dichteste = (teile: readonly Flaeche[], p: Punkt): Flaeche => teile.reduce((a, b) => (weg(b, p) < weg(a, p) ? b : a));

/** So weit (m) trägt ein Sprung aus vollem Lauf, der `hoch` Meter höher endet. Das letzte Stück ziehen ihn die Arme hinauf. */
function sprungweite(hoch: number): number {
  const faellt = MENSCH.sprung - (hoch - KANTE.arme);
  return faellt < 0 ? -1 : (Math.sqrt((2 * MENSCH.sprung) / MENSCH.schwerkraft) + Math.sqrt((2 * Math.min(faellt, MENSCH.sprung)) / MENSCH.schwerkraft)) * MENSCH.tempo;
}
/** Steht zwischen den beiden etwas, um das kein Sprung herumkommt, etwa die Wand vom Raumschiff? */
function freierSprung(a: Flaeche, b: Flaeche): boolean {
  const von = naechster(a, b, DAHINTER / 2), nach = naechster(b, von, DAHINTER / 2), hoch = Math.max(a.y, b.y);
  if (!freieSicht(von, nach)) return false;
  for (let i = 0; i <= 8; i++) if (!istFrei(von.x + ((nach.x - von.x) * i) / 8, hoch, von.z + ((nach.z - von.z) * i) / 8, FEST)) return false;
  return true;
}
/** Woran es von `a` auf `b` geht; leer, wenn gar nicht. */
function haltVon(a: readonly Flaeche[], b: readonly Flaeche[]): readonly Flaeche[] {
  const hoch = b[0]!.y - a[0]!.y;
  // Was gleich hoch ist oder tiefer, führt nicht hinauf: Sonst wäre jedes Möbel neben der Werkbank ein Weg.
  if (hoch < 0.1) return [];
  if (hoch <= KANTE.hoehe) { const weit = sprungweite(hoch) * SICHER; return a.some((p) => b.some((q) => abstand(p, q) <= weit && freierSprung(p, q))) ? b : []; }
  return b.filter((q) => q.griffig && unterkante(q) <= a[0]!.y + 0.01 && a.some((p) => abstand(p, q) < MENSCH.radius));
}
const geneigt = (hoch: number): number => klemme(0.12 - hoch * 0.13, -0.08, 0.16);

/**
 * Alles, was zu einem Kästchen hinaufführt, oder zu einem Platz, an dem ein Werkzeug liegen kann: Von dort aus rückwärts, immer der kürzeste Weg. Kästchen gehen vor.
 * Was nur vom Boden aus erklettert wird, hat keinen nächsten Absatz. Den Karton und den Baum führen `sprungziel` und `baumziel`.
 */
function finde(): readonly Absatz[] {
  const aus = new Set<Flaeche>([...BOEDEN, ...MAUERN, ...BIOSPHAERE, ...RUMPF]), gruppen: Flaeche[][] = [];
  for (const f of FEST) {
    // In der Wanne schwimmt man und steht nicht, und unter dem Bett ist eine Decke darüber.
    if ((f.y < 2 && imIrrgang({ x: f.x, y: 0, z: f.z })) || f.spitz || aus.has(f) || f.y < 0.3 || /^(kasten|sturz)-/.test(f.id) || (f as { art?: string }).art === 'wannengrund' || imKarton({ x: f.x, y: 0, z: f.z })) continue;
    const dazu = gruppen.filter((g) => Math.abs(g[0]!.y - f.y) < 0.01 && g.some((h) => abstand(h, f) < 0.05));
    for (const g of dazu) gruppen.splice(gruppen.indexOf(g), 1);
    gruppen.push([f, ...dazu.flat()]);
  }
  const fertig = new Map<Flaeche[], Absatz>();
  const ab = (ziele: readonly (Punkt3 & { nr?: number })[]): void => {
    const reihe: Flaeche[][] = [];
    for (const p of ziele) {
      const g = p.y < 0.3 ? undefined : gruppen.find((t) => Math.abs(t[0]!.y - p.y) < 0.05 && t.some((f) => liegtUeber(f, p.x, p.z)));
      if (!g || fertig.has(g)) continue;
      fertig.set(g, { teile: g, y: g[0]!.y, rang: 0, weiter: null, halt: [], kasten: p.nr ?? null, breit: false, blick: { x: p.x, z: p.z, steiler: 0.1 } });
      reihe.push(g);
    }
    for (const g of reihe) for (const a of gruppen) {
      if (fertig.has(a)) continue;
      const halt = haltVon(a, g);
      if (halt.length === 0) continue;
      const weiter = fertig.get(g)!, lang = (x: 'x' | 'z', b: 'b' | 't'): number => Math.max(...a.map((f) => f[x] + f[b] / 2)) - Math.min(...a.map((f) => f[x] - f[b] / 2));
      fertig.set(a, { teile: a, y: a[0]!.y, rang: weiter.rang + 1, weiter, halt, kasten: null, breit: Math.max(lang('x', 'b'), lang('z', 't')) > BREIT, blick: { x: 0, z: 0, steiler: geneigt(weiter.y - a[0]!.y) } });
      reihe.push(a);
    }
  };
  ab(KAESTEN); ab(ABLAGEN);
  return [...fertig.values()];
}
let gefunden: readonly Absatz[] | null = null;
/** Erst wenn jemand danach fragt: Das Suchen dauert ein paar Millisekunden, und im Warteraum braucht es niemand. */
export const absaetze = (): readonly Absatz[] => (gefunden ??= finde());
/** Auf diesen Absätzen fängt ein Weg am Boden an: niedrig genug für einen Sprung, und danach geht es weiter. Der Blick dorthin ist ein eigener. */
let erste: readonly { auf: Absatz; blick: Blickziel }[] | null = null;
const anfaenge = (): NonNullable<typeof erste> => (erste ??= absaetze().filter((a) => a.weiter && a.y <= KANTE.hoehe).map((auf) => ({ auf, blick: { x: 0, z: 0, steiler: 0.06 } })));

/** Wer fragt: wo er ist, wohin er schaut und wie schnell er läuft. */
export type Steiger = Punkt3 & { winkel: number; tempo: number };
/** Wie gerade es dorthin geht, wohin er schaut: 1 genau darauf zu, -1 davon weg. */
const gerade = (f: Steiger, p: Punkt): number => { const x = p.x - f.x, z = p.z - f.z, l = Math.hypot(x, z); return l < 0.3 ? 1 : (x * Math.sin(f.winkel) + z * Math.cos(f.winkel)) / l; };
const aufAbsatz = (a: Absatz, f: Punkt3): boolean => Math.abs(f.y - a.y) < 0.03 && a.teile.some((t) => weg(t, f) < MENSCH.radius);

/** Liegt `ziel` weiter oben auf demselben Weg? Nur dann ist er von dort herabgekommen und nicht von einem ganz anderen Möbel. */
function fuehrtZu(a: Absatz, ziel: Absatz): boolean { for (let w = a.weiter; w; w = w.weiter) if (w === ziel) return true; return false; }

export class Steigblick {
  private letzter: Absatz | null = null;
  private seit = 0;
  /** Er will gerade nicht hinauf. Dann dreht ihm nichts den Blick herum, bis er wieder hinschaut. */
  private mag = true;
  /** Das Ziel von eben, auch das auf dem Boden davor. */
  private jetzt: Blickziel | null = null;

  neu(): void { this.letzter = this.jetzt = null; this.seit = 0; this.mag = true; }

  /** `flug`: Er springt oder klettert gerade, dann gilt das Ziel von eben. `null`: Hier führt nichts hinauf, oder er will nicht. `zu`: Ist in diesem Kästchen noch ein Schlüssel? */
  ziel(dt: number, f: Steiger, zu: (kasten: number) => boolean): Blickziel | 'flug' | null {
    // Im Tunnel und in Tropfstadt liegt alles das über ihm.
    if (f.y < -0.05) { this.neu(); return null; }
    if (f.y < 0.05) return this.amBoden(f);
    const auf = absaetze().find((a) => aufAbsatz(a, f));
    if (!auf) {
      if ((this.letzter && weg(dichteste(this.letzter.teile, f), f) > VERLOREN) || (this.jetzt && Math.hypot(this.jetzt.x - f.x, this.jetzt.z - f.z) > VERLOREN)) this.neu();
      return this.jetzt && 'flug';
    }
    if (auf !== this.letzter) {
      // Auf einem breiten läuft man auch aus anderen Gründen herum: Dort muss er erst hinschauen. Wer hinabsteigt, ebenso.
      this.mag = !auf.breit && !(this.letzter && fuehrtZu(auf, this.letzter));
      this.letzter = auf;
      this.seit = 0;
    }
    this.seit += dt;
    return (this.jetzt = auf.weiter ? this.hinauf(f, auf) : this.oben(f, auf, zu));
  }

  private amBoden(f: Steiger): Blickziel | null {
    const vorn = anfaenge().find(({ auf }) => { const t = dichteste(auf.teile, f); return weg(t, f) < DAVOR.weit && gerade(f, t) > DAVOR.gerade; });
    this.neu();
    return (this.jetzt = vorn ? Object.assign(vorn.blick, naechster(dichteste(vorn.auf.teile, f), f, DAHINTER)) : null);
  }

  private hinauf(f: Steiger, auf: Absatz): Blickziel | null {
    const t = dichteste(auf.halt, f), p = naechster(t, f, DAHINTER), hin = gerade(f, p);
    if (hin > 0.5) this.mag = true;
    else if (f.tempo > 0.5 && this.seit > LANDET && hin < (auf.breit ? 0.1 : -0.3)) this.mag = false;
    return this.mag && weg(t, f) < (this.jetzt === auf.blick ? NAH.aus : NAH.an) ? Object.assign(auf.blick, p) : null;
  }

  private oben(f: Steiger, auf: Absatz, zu: (kasten: number) => boolean): Blickziel | null {
    return this.mag && auf.kasten !== null && this.seit < OBEN && zu(auf.kasten) && Math.hypot(auf.blick.x - f.x, auf.blick.z - f.z) > 0.9 ? auf.blick : null;
  }
}
