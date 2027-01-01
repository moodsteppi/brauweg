/**
 * Die Liane an der Seite der Wanne mit ihren sechs großen Blättern. Sie federn wie im Kern (blattsprung.ts): Solange jemand in einem steht, hängt es genau so tief,
 * wie seine Füße sind. Alles andere ist Beiwerk und nur hier: der Stiel biegt sich, die Spitze kommt später nach, das losgelassene Blatt zittert aus, und die Nachbarn
 * und der Stamm zittern mit.
 *
 * Ein Blatt besteht aus fünf Stücken, zwei für den Stiel, drei für das Blatt. Sie stoßen dort aneinander, wo sie sich biegen; je eine Matrix je Bild, kein eigenes Netz.
 */
import { Matrix4, Vector3, type Bone } from 'three';

import { WANNE } from '@brauweg/schuhkarton-kern/jagd/badezimmer';
import { BLAETTER, LIANE, type Lianenblatt } from '@brauweg/schuhkarton-kern/jagd/blattsprung';
import type { Blattsprung, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';
import { BLATT } from '@brauweg/schuhkarton-kern/jagd/werte';

import { klemme, lage, type Anstrich, type Bastler, type P2, type Saeule } from '../../modelle/stil-haus';
import { kreis, type Haus } from './formen';

type P3 = readonly [number, number, number];
/** Wer sich gerade wo aufhält, und in welchem Blatt. */
export interface Blattgast extends Punkt3 { mensch: number; blatt?: Pick<Blattsprung, 'nr' | 'lage'> | null }

const STAMM: Anstrich = { farbe: '#3f7a40', muster: 'stift', linie: 1.3 }, STIEL: Anstrich = { farbe: '#5a9a45', muster: 'stift', linie: 1.2 };
/** Heller als alles andere Grün im Bad: Hier hinein springt man. */
const GRUEN = ['#8ccb5e', '#7dc057', '#9ad567'] as const, ADER = '#d9efad';
/** Vom Punkt unter den Füßen aus: So weit reicht das Blatt zurück bis zum Stiel, und bis hier geht jedes seiner drei Stücke. Danach knickt es weich ab. */
const FERSE = 0.5, KNICK = [0.36, 0.72] as const, SPITZE = 1.02;
/** Halbe Breite (m) an jeder Stelle. Um die Mitte ist es eben, dort stehen die Füße; außen wölbt es sich auf. */
const BREIT: readonly P2[] = [[-FERSE, 0.05], [-0.4, 0.26], [-0.18, 0.46], [0.1, 0.54], [KNICK[0], 0.49], [0.55, 0.39], [KNICK[1], 0.27], [0.88, 0.13], [SPITZE, 0.012]];
const EBEN = 0.24, WOELBT = 0.09, DICK = 0.035;
/** Der Stiel kommt so viel tiefer aus dem Stamm und steigt in der Mitte um `bogen` über die gerade Linie. */
const ANSATZ = { tiefer: 0.2, bogen: 0.13 } as const;
/** Anteil der Schräge, den das Blatt selbst mitmacht; den Rest nimmt der Stiel. Sonst stünde man auf einer Rutsche. */
const NEIGT = 0.34;
/** Die Spitze: So weit bleibt sie hinter dem Blatt zurück (Bogenmaß je m/s), so straff und zäh kommt sie nach, so hängt sie in Ruhe. */
const NACH = { je: 0.13, weit: 0.62, steif: [250, 150], zaeh: [9, 7], ruhe: [0.16, 0.24] } as const;
/** So sehr nimmt ein Blatt seine Nachbarn mit, je weiter weg, desto weniger, und so weit (m) zieht es den Stamm zu sich. */
const MIT = { stoss: 5, je: 1.1, stamm: 0.055 } as const;
/** Wer unter einem Blatt durchläuft, streift es hoch: Ab so nah, so schnell, so weit (Bogenmaß). */
const STREIFT = { nah: 0.85, hoch: 1.3, rate: 11, auf: 1.15 } as const;
/** So hoch (m) über dem Blatt sind die Füße, wenn es für sie schon stillhalten muss. */
const HAELT = 0.4;
const SCHRITT = 1 / 120;
/** So viel (Bogenmaß) dreht sich ein Blatt aus der Richtung vom Stamm weg: vom Topf nebenan, denn seine Spitze steckte sonst darin, und zum Ende seines Stiels hin. */
const DREHT: Partial<Record<number, number>> = { 0: 0.5, 2: -0.92, 3: 0.92, 4: 0.3 };
/**
 * Die beiden äußeren Blätter hängen über dem Weg nach oben: Gerade gewachsen lägen ihre Stiele quer in der Flugbahn. Darum kriechen sie an der Wanne entlang außen
 * herum, über diese Stelle, und wölben sich dabei um diesen Teil ihrer Länge nach außen.
 */
const AUSSEN: Partial<Record<number, { ueber: P2; bauch: number }>> = { 2: { ueber: [22.55, 59.9], bauch: 0.15 }, 3: { ueber: [22.55, 62.2], bauch: -0.15 } };

interface Blattlage {
  b: Lianenblatt; stiel: readonly [Bone, Bone]; teile: readonly [Bone, Bone, Bone];
  /** Wohin das Blatt zeigt, wohin es vom Stamm aus liegt, und wie weit das ist. */
  gier: number; hin: number; weit: number;
  /** So lang sind die beiden Stücke Stiel gebaut. */
  lang: P2;
  /** Höhe über der Ruhelage und Tempo; darunter negativ. */
  h: number; v: number; belastet: boolean;
  /** Wer es zuletzt belastet hat. */
  wer: number | null;
  /** Um so viel sind die beiden vorderen Stücke gegen das davor geneigt, und wie schnell sich das ändert. */
  spitze: [number, number]; dreht: [number, number];
  /** 0 bis 1: Jemand streift es von unten hoch. */
  auf: number; soll: number;
  /** 0: Gleich landet jemand darin, da steht es still. */
  frei: number;
}

export class Lianenleben {
  private readonly blaetter: readonly Blattlage[];
  private readonly stamm: readonly Bone[];
  private readonly war = new Map<number, number>();
  private gaeste: readonly Blattgast[] = [];
  private uhr = 0;

  constructor(h: Haus) {
    const { k } = h.badezimmer;
    this.stamm = BLAETTER.map((b) => { const bone = k.gelenk(`liane-${b.nr}`); k.an(bone, () => k.stueck(() => stammstueck(k, b.nr))); return bone; });
    this.blaetter = BLAETTER.map((b) => {
      const dx = b.x - LIANE.x, dz = b.z - LIANE.z, weit = Math.hypot(dx, dz), halb = (weit - FERSE) / 2, farbe = GRUEN[b.nr % 3]!, gier = Math.atan2(dx, dz) + (DREHT[b.nr] ?? 0);
      const um = AUSSEN[b.nr], ende: P2 = [b.x - Math.sin(gier) * FERSE, b.z - Math.cos(gier) * FERSE], bauch = um?.bauch ?? 0;
      const lang: P2 = um ? [Math.hypot(um.ueber[0] - LIANE.x, um.ueber[1] - LIANE.z), Math.hypot(ende[0] - um.ueber[0], ende[1] - um.ueber[1])] : [halb, halb];
      const an = (name: string, bau: () => void): Bone => { const bone = k.gelenk(`lianenblatt-${b.nr}-${name}`); k.an(bone, () => k.stueck(bau)); return bone; };
      return {
        b, weit, hin: Math.atan2(dx, dz), gier, lang,
        stiel: [an('stiel', () => stiel(k, lang[0], 0.085, 0.07, bauch, true)), an('hals', () => stiel(k, lang[1], 0.07, 0.05, bauch, false))],
        teile: [an('blatt', () => blattstueck(k, -FERSE, KNICK[0], 0, farbe)), an('vorn', () => blattstueck(k, KNICK[0], KNICK[1], KNICK[0], farbe)), an('spitze', () => blattstueck(k, KNICK[1], SPITZE, KNICK[1], farbe))],
        h: 0, v: 0, belastet: false, wer: null, spitze: [0, 0], dreht: [0, 0], auf: 0, soll: 0, frei: 1,
      };
    });
    this.stelle();
  }
  *bereiche(): Generator<readonly [Bone, Saeule]> {
    for (const bone of this.stamm) yield [bone, { x: LIANE.x, z: LIANE.z, weit: 0.5, oben: WANNE.rand + 0.2 }];
    for (const l of this.blaetter) for (const bone of [...l.stiel, ...l.teile]) yield [bone, { x: l.b.x, z: l.b.z, weit: l.weit + 0.4, oben: l.b.y + 1.4 }];
  }
  neu(): void {
    this.war.clear();
    for (const l of this.blaetter) { l.h = l.v = l.auf = l.soll = 0; l.belastet = false; l.wer = null; l.spitze = [0, 0]; l.dreht = [0, 0]; }
    this.stelle();
  }
  /** Je Bild, nachdem die Figuren stehen: `gaeste` sind dort, wo man sie sieht. */
  setze(gaeste: readonly Blattgast[]): void { this.gaeste = gaeste; }

  aktualisieren(dt: number): void {
    this.uhr += dt;
    for (const l of this.blaetter) this.belaste(l, dt);
    for (let rest = Math.min(dt, 0.1); rest > 1e-6; rest -= SCHRITT) this.schwinge(Math.min(rest, SCHRITT));
    for (const g of this.gaeste) this.war.set(g.mensch, g.y);
    this.stelle();
  }

  /** Steht jemand darin, hängt es an seinen Füßen. Stehen zwei darin, am tieferen. */
  private belaste(l: Blattlage, dt: number): void {
    const { b } = l, war = l.h, belastet = l.belastet;
    let tief: number | null = null, wer: number | null = null;
    l.frei = 1; l.soll = 0;
    for (const g of this.gaeste) {
      const d = Math.hypot(g.x - b.x, g.z - b.z), ueber = g.y - b.y;
      const hin = g.blatt?.nr === b.nr, fliegt = g.blatt?.lage === 'fliegt', drin = hin && (g.blatt!.lage === 'federt' || g.blatt!.lage === 'schnellt'), eben = fliegt && l.wer === g.mensch;
      // Gezeichnet wird er einen Takt später als gerechnet: Er fliegt schon ins nächste und steckt im Bild noch unten in diesem. Bis er oben ist, trägt es ihn.
      if (d < BLATT.halb + 0.1 && ueber <= 0.004 && (drin || eben)) { tief = Math.min(tief ?? 0, ueber); wer = g.mensch; continue; }
      if (hin && ueber > 0 && ueber < HAELT && g.y < (this.war.get(g.mensch) ?? g.y)) l.frei = Math.min(l.frei, ueber / HAELT);
      // Auch wer von unten hineinspringt oder an ihm vorbei ins übernächste, schiebt es mit dem Kopf hoch.
      if ((!g.blatt || fliegt) && d < STREIFT.nah && ueber < -0.1 && ueber > -STREIFT.hoch) l.soll = Math.max(l.soll, klemme((STREIFT.nah - d) / 0.4));
    }
    l.wer = wer;
    l.belastet = tief !== null;
    if (tief !== null) { l.h = tief; if (dt > 0) l.v = klemme((tief - war) / dt, -9, 9); } else if (belastet) { l.h = 0; l.v = Math.max(0, l.v) * BLATT.leer.nimmt; }
    // Bis jemand darin landet, liegt es wieder, und unter seinen Füßen kippt es nicht nach.
    l.auf = l.belastet ? 0 : Math.min(l.frei, l.auf + (l.soll - l.auf) * (1 - Math.exp(-STREIFT.rate * dt)));
  }
  private schwinge(dt: number): void {
    const { schnell, daempft } = BLATT.leer;
    for (const l of this.blaetter) {
      if (!l.belastet) {
        let stoss = 0;
        for (const n of this.blaetter) if (n !== l) stoss += n.v * MIT.stoss * Math.exp(-MIT.je * Math.abs(n.b.nr - l.b.nr));
        l.v += (stoss - schnell * schnell * l.h - 2 * daempft * l.v) * dt;
        l.h += l.v * dt;
      }
      // Geht das Blatt hinunter, bleibt die Spitze oben, und umgekehrt; das letzte Stück hängt am vorletzten.
      for (const i of [0, 1] as const) {
        const soll = klemme(l.v * NACH.je, -NACH.weit, NACH.weit) + (i === 1 ? l.spitze[0] * 0.5 : 0);
        l.dreht[i] += ((soll - l.spitze[i]) * NACH.steif[i] - l.dreht[i] * NACH.zaeh[i] * 2) * dt;
        l.spitze[i] += l.dreht[i] * dt;
      }
    }
  }

  /** Wohin es den Stamm an der Stelle dieses Blatts gerade zieht. */
  private zug(nr: number): P2 {
    let x = 0, z = 0;
    for (const l of this.blaetter) { const g = -l.h * MIT.stamm / 0.44 * Math.exp(-0.9 * Math.abs(l.b.nr - nr)); x += Math.sin(l.hin) * g; z += Math.cos(l.hin) * g; }
    return [x, z];
  }
  private stelle(): void {
    const ab = new Vector3(), mitte = new Vector3(), hals = new Vector3(), m = new Matrix4();
    for (const [i, l] of this.blaetter.entries()) {
      const { b } = l, [sx, sz] = this.zug(i), wind = Math.sin(this.uhr * 1.1 + i * 1.7);
      this.stamm[i]!.matrix.copy(lage(sx, 0, sz));
      const h = l.belastet ? l.h : l.h * l.frei + 0.008 * wind * l.frei, auf = l.auf * STREIFT.auf, neigt = (-h / l.weit) * NEIGT - auf;
      const [blatt, vorn, spitze] = l.teile;
      // Hochgestreift dreht es sich um das Ende des Stiels, sonst um die Füße.
      blatt.matrix.copy(lage(b.x, b.y + h, b.z, l.gier, neigt));
      if (auf > 0) blatt.matrix.copy(lage(b.x - Math.sin(l.gier) * FERSE, b.y + h, b.z - Math.cos(l.gier) * FERSE, l.gier, neigt).multiply(lage(0, 0, FERSE)));
      vorn.matrix.multiplyMatrices(blatt.matrix, lage(0, 0, KNICK[0], 0, NACH.ruhe[0] + l.spitze[0] + 0.02 * wind));
      spitze.matrix.multiplyMatrices(vorn.matrix, lage(0, 0, KNICK[1] - KNICK[0], 0, NACH.ruhe[1] + l.spitze[1] + 0.03 * Math.sin(this.uhr * 1.4 + i * 2.3)));
      ab.set(LIANE.x + sx, b.y - ANSATZ.tiefer, LIANE.z + sz);
      hals.set(0, -DICK / 2, -FERSE + 0.04).applyMatrix4(blatt.matrix);
      // Unten am Stamm bleibt der Stiel, wie er gewachsen ist; er biegt sich erst zum Blatt hin.
      mitte.copy(ab).lerp(hals, 0.5);
      const um = AUSSEN[b.nr];
      if (um) { mitte.x = um.ueber[0] + sx / 2; mitte.z = um.ueber[1] + sz / 2; }
      mitte.y += ANSATZ.bogen + klemme(-h, -0.3, 0.6) * 0.24;
      this.spanne(l.stiel[0], ab, mitte, m, l.lang[0]);
      this.spanne(l.stiel[1], mitte, hals, m, l.lang[1]);
    }
  }
  /** Legt ein Stück Stiel von hier dorthin. Gebaut ist es `lang` und zeigt nach +z. */
  private spanne(bone: Bone, von: Vector3, nach: Vector3, m: Matrix4, lang: number): void {
    const dx = nach.x - von.x, dy = nach.y - von.y, dz = nach.z - von.z, eben = Math.hypot(dx, dz);
    bone.matrix.copy(lage(von.x, von.y, von.z, Math.atan2(dx, dz), -Math.atan2(dy, eben))).multiply(m.makeScale(1, 1, Math.hypot(eben, dy) / lang));
  }
}

// ---------------------------------------------------------------- Formen

/** Ein Stück Stiel, nach +z, am Ende dünner als am Anfang; `bauch`: So weit wölbt es sich zur Seite, in Teilen seiner Länge. Die runden Enden schließen die Fuge, wenn es sich gegen das nächste biegt. */
function stiel(k: Bastler, lang: number, von: number, bis: number, bauch: number, amStamm: boolean): void {
  const weg = bauch === 0 ? [0, 0.5, 1] : [0, 0.17, 0.33, 0.5, 0.67, 0.83, 1];
  k.schlauch(weg.map((t): P3 => [4 * bauch * lang * t * (1 - t), 0.048 * t * (1 - t), lang * t + (t === 0 ? -0.03 : t === 1 ? 0.03 : 0)]), (t) => von + (bis - von) * t, 7, STIEL);
  if (amStamm) k.kugel(0.13, 8, STIEL, 0.11);
}

/** Der Querschnitt an der Stelle `z`: eben in der Mitte, zum Rand hin hochgewölbt. Erst oben hinüber, dann unten zurück. */
function schnitt(z: number, breit: number, ab: number): P3[] {
  const oben = [-1, -0.72, -0.4, 0, 0.4, 0.72, 1].map((t): P3 => { const x = t * breit, a = klemme((Math.abs(x) - EBEN) / 0.3); return [x, WOELBT * a * a - (z < -0.3 ? (z + 0.3) * 0.12 : 0), z - ab]; });
  return [...oben, ...[5, 3, 1].map((i): P3 => { const [x, y, d] = oben[i]!; return [x, y - DICK * (i === 3 ? 1.6 : 1), d]; })];
}
/** Ein Stück Blatt von `von` bis `bis`, gebaut um die Stelle `ab`, an der es sich gegen das davor neigt. */
function blattstueck(k: Bastler, von: number, bis: number, ab: number, farbe: string): void {
  const a: Anstrich = { farbe, muster: 'stift', linie: 1.4 }, breite = (z: number): number => { const i = Math.max(1, BREIT.findIndex(([s]) => s >= z - 1e-6)), [z0, b0] = BREIT[i - 1]!, [z1, b1] = BREIT[i]!; return b0 + ((b1 - b0) * (z - z0)) / (z1 - z0); };
  k.haut(BREIT.filter(([z]) => z >= von - 1e-6 && z <= bis + 1e-6).map(([z, b]) => schnitt(z, b, ab)), a, 0.5);
  // Rippen: eine die Mitte entlang, die anderen schräg nach vorn. Sie liegen auf der Wölbung.
  const auf = (x: number, z: number): P3 => { const t = klemme((Math.abs(x) - EBEN) / 0.3); return [x, WOELBT * t * t + 0.008 + (z < -0.3 ? -(z + 0.3) * 0.12 : 0), z - ab]; };
  k.linie(auf(0, von), auf(0, bis - 0.01), 2.4, ADER);
  for (let z = -0.36; z < 0.9; z += 0.18) {
    const hin = z + 0.15;
    if (z < von - 1e-6 || hin > bis + 1e-6) continue;
    for (const s of [-1, 1]) { const w = breite(hin) * 0.86; k.linie(auf(0, z), auf(s * w * 0.55, z + 0.075), 1.4, ADER); k.linie(auf(s * w * 0.55, z + 0.075), auf(s * w, hin), 1.2, ADER); }
  }
}

/** Zwischen diesen Höhen hängt der Stamm an je einem Blatt. Die Stücke stecken ein wenig ineinander, denn jedes zittert für sich. */
const FUGEN = BLAETTER.map((b, i) => (i === 0 ? 0 : (BLAETTER[i - 1]!.y + b.y) / 2 - ANSATZ.tiefer));
/** Zwei armdicke Triebe, umeinander gewunden, und ein dünner darum. Kein Blatt, das wie eine Sprosse aussieht: Hier klettert man nicht, hier springt man. */
function stammstueck(k: Bastler, nr: number): void {
  const von = Math.max(0, FUGEN[nr]! - 0.06), bis = nr + 1 < FUGEN.length ? FUGEN[nr + 1]! + 0.06 : WANNE.rand - 0.06, n = Math.max(3, Math.round((bis - von) / 0.16));
  const trieb = (r: number, dick: number, dreh: number, ab: number, a: Anstrich): void => k.schlauch(Array.from({ length: n + 1 }, (_, i): P3 => { const y = von + ((bis - von) * i) / n, w = y * dreh + ab; return [LIANE.x + 0.5 * r * Math.sin(w), y, LIANE.z + r * Math.cos(w)]; }), dick, 7, a);
  trieb(0.1, 0.115, 2.1, 0, STAMM);
  trieb(0.1, 0.1, 2.1, Math.PI, { ...STAMM, farbe: '#4c8c46' });
  trieb(0.2, 0.026, -3.4, 1, { ...STIEL, linie: 0.9 });
  // Hier und da eine Blüte zwischen den Trieben.
  if (nr % 2 === 1) k.bei(lage(LIANE.x + 0.17, (von + bis) / 2 + 0.1, LIANE.z - 0.1, Math.PI / 2), () => {
    for (let j = 0; j < 5; j++) k.bei(lage(0, 0, 0, 0, 0, (j / 5) * 2 * Math.PI), () => k.blatt([[-0.05, 0.03], [0.05, 0.03], [0.075, 0.15], [0, 0.2], [-0.075, 0.15]], { farbe: '#f6d7ef', linie: 0.9 }));
    k.blatt(kreis(0.05, 7), { farbe: '#f0c04a' }, [], 0.012);
  });
}
