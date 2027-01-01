/**
 * Messen und Anhören der Fangjagd-Klänge. Gehört nicht ins Spiel, niemand lädt diese Datei von selbst.
 *
 * `npx vite` in packages/client, dann http://localhost:5173/src/schuhkarton/jagd/proben/runde.html öffnen und in der
 * Konsole eingeben:
 *
 *     const p = await import('/src/schuhkarton/jagd/klang/probe.ts');
 *     p.knoepfe();                       // zum Anhören: ein Knopf je Klang und Musikstufe
 *     console.table(await p.messeKlaenge());
 *     console.table([await p.messeTanzlied()]);
 *     console.table(await p.messeInkursion()); p.inkursionsregler(); // zum Anhören: ein Schieber, der die Zeit dreht
 *     console.log(await p.aussteuern()); // neue Tafeln für aussteuerung.ts
 *     console.table(await p.messeKlaenge(undefined, undefined, await p.tonspur())); // dasselbe mit den echten Aufnahmen
 *
 * Gemessen wird das echte `klangJagd` an einem echten Pult, nie ein Nachbau.
 */
import { endwert, handy, klanglaenge, lautheit, RATE, wahreSpitze, zaehleQuellen } from '../../klang/messen';
import { Pult, type Spur } from '../../klang/pult';
import { dbFaktor, gleichzeitig, laenge, zufallAus } from '../../klang/schicht';
import { Jagdklang, klangJagd, type JagdKlangSicht, type JagdLage, type Ort } from '../klang';
import { ECHT_DB, INKURSION_DB, KLANG_DB, MUSIK_DB, SPITZE_HOECHSTENS, TANZLIED_DB, ZIEL, ZIEL_INKURSION, ZIEL_MUSIK, ZIEL_TANZLIED } from './aussteuerung';
import { ECHTE, echtesRezept, greifer } from './echt';
import { baueBaender, type Inkursionsbaender, type Zeitrichtung } from './inkursionsklang';
import { INKURSIONSTOENE } from './inkursionstoene';
import { MUSIKSTUFEN, TAKTE, TEMPO, type Musikstufe } from './musik';
import { ANLAUF_S, KLAENGE, KLANGNAMEN, type Klangname } from './rezepte';
import { OHR_MITTE } from './richtung';
import { leiheSpur } from './spur';
import { ladeLied } from './tanzklang';
import { LIED_S } from './tanzlied';
import type { JagdEreignis, Rolle, SpielArt } from './zuordnung';

const SAATEN = [1, 2, 3] as const;
/**
 * Erst nach dieser Zeit (s) kommt der Klang. Chromes Begrenzer beginnt bei einem neuen Kontext voll zugezogen und
 * öffnet sich erst über gut 100 ms: Bei Zeit 0 gemessen wirkt ein kurzer Klang bis zu 15 dB zu leise, und die
 * Aussteuerung machte ihn dann genau so viel zu laut.
 */
const VORLAUF = 0.5;
/** So weit (m) nach rechts, oben und zum Alien hin, gemessen vom Ohr der Probe. */
const neben = (rechts: number, hoch: number, her: number): Ort => ({ x: OHR_MITTE.x + rechts, y: hoch, z: OHR_MITTE.z + her });
const LAGE = {
  ruhig: { naehe: 0, gefangen: 0, endspurt: false }, jagd: { naehe: 1, gefangen: 0, endspurt: false }, endspurt: { naehe: 1, gefangen: 0, endspurt: true },
} satisfies Partial<Record<Musikstufe, JagdLage>>;
type Grundstufe = keyof typeof LAGE;
const istGrundstufe = (s: Musikstufe): s is Grundstufe => Object.hasOwn(LAGE, s);
const bettSpiel = (s: Musikstufe): SpielArt | null => (s === 'bett_waffe' ? 'magnet' : s.startsWith('bett_') ? (s.slice(5) as SpielArt) : null);
const pflicht = (stufe: NonNullable<JagdKlangSicht['alien']['pflicht']>['stufe'], spiel: SpielArt = 'kessel'): JagdKlangSicht => ({ alien: { pflicht: { stufe, spiel } } });
/** Bringt einen Klang in die Stufe. Betten gibt es nur beim Alien, `frei` nur beim Menschen. */
const stelle = (k: { sicht(s: JagdKlangSicht): void; lage(l: JagdLage): void }, s: Musikstufe): void => {
  if (istGrundstufe(s)) { k.lage(LAGE[s]); return; }
  k.sicht(pflicht('weg', bettSpiel(s) ?? undefined));
  k.lage(LAGE.ruhig);
};

interface Tat { um: number; tu: (k: Jagdklang) => void }
interface Aufnahme { kanaele: Float32Array[]; stimmen: number; verworfeneNoten: number; verworfen: number; wechsel: ReturnType<Jagdklang['stand']>['wechsel'] }

/** Die Tonspur, so wie das Spiel sie lädt. Die Töne dürfen dafür nicht auf 0 stehen. */
export async function tonspur(): Promise<Spur> {
  const leihe = leiheSpur();
  for (let i = 0; i < 200; i += 1) {
    const spur = leihe.da();
    if (spur) return spur;
    await new Promise((f) => setTimeout(f, 100));
  }
  throw new Error('Die Tonspur kam nicht an.');
}

async function nimmAuf(sekunden: number, taten: readonly Tat[], saat = 1, takte = false, rolle: Rolle = 'mensch', spur: Spur | null = null, lied: Spur | null = null, baender: Inkursionsbaender | null = null): Promise<Aufnahme> {
  const off = new OfflineAudioContext(2, Math.ceil(sekunden * RATE), RATE);
  const quellen = zaehleQuellen(off);
  const pult = new Pult(off, rolle, zufallAus(saat));
  pult.regelnSofort(1, 1);
  const klang = new Jagdklang(pult, { zufall: saat, rolle, spur: () => spur, lied: () => lied, baender: () => baender });
  const offen = [...taten].sort((a, b) => a.um - b.um);
  const tu = (bis: number): void => { while (offen.length && offen[0]!.um <= bis + 1e-6) offen.shift()!.tu(klang); };
  tu(0);
  klang.takt();
  const zeiten = offen.map((h) => h.um);
  if (takte) for (let t = 0.05; t < sekunden - 0.01; t += 0.05) zeiten.push(t);
  // Der Kontext hält nur auf Blöcken von 128 Werten; zwei Halte im selben Block wären ein Fehler.
  for (const b of new Set(zeiten.map((t) => Math.ceil((t * RATE) / 128)))) {
    const t = (b * 128) / RATE;
    void off.suspend(t).then(() => { tu(t); klang.takt(); return off.resume(); });
  }
  const p = await off.startRendering();
  return {
    kanaele: [p.getChannelData(0), p.getChannelData(1)], stimmen: gleichzeitig(quellen()),
    verworfen: pult.verworfen, verworfeneNoten: pult.verworfeneNoten, wechsel: [...klang.stand().wechsel],
  };
}

export interface Zeile { name: string; stufe: string; ziel: number; lautheit: number; spitze: number; handy: number; laenge: number; stimmen: number; ende: number }

/** Jeder Klang ohne Richtung, Mittel aus drei Streuungen (Spitze: die höchste). Mit `spur` die Fassungen aus Aufnahmen. */
export async function messeKlaenge(namen: readonly Klangname[] = KLANGNAMEN, ort?: Ort, spur: Spur | null = null): Promise<Zeile[]> {
  return Promise.all(namen.map(async (name) => {
    const echt = spur && echtesRezept(name), r = zufallAus(1);
    const sekunden = laenge(echt ? echt(r, greifer(r)) : KLAENGE[name].baue(r)) + VORLAUF + 0.6;
    const a = await Promise.all(SAATEN.map((s) => nimmAuf(sekunden, [{ um: VORLAUF, tu: (k) => k.ereignis(name, ort) }], s, false, 'mensch', spur)));
    const mittel = (f: (x: Aufnahme) => number): number => a.reduce((s, x) => s + f(x), 0) / a.length;
    const hoechst = (f: (x: Aufnahme) => number): number => Math.max(...a.map(f));
    return {
      name, stufe: KLAENGE[name].stufe, ziel: ZIEL[KLAENGE[name].stufe], lautheit: mittel((x) => lautheit(x.kanaele)), spitze: hoechst((x) => wahreSpitze(x.kanaele)),
      handy: mittel((x) => lautheit(x.kanaele.map(handy))), laenge: hoechst((x) => klanglaenge(x.kanaele)) - VORLAUF, stimmen: hoechst((x) => x.stimmen), ende: hoechst((x) => endwert(x.kanaele)),
    };
  }));
}

/** Ein Klang aus sechs Richtungen, je 4 m weit: Lautheit, rechts gegen links und der Anteil über 3 kHz (alles dB). */
export async function messeRichtung(name: Klangname = 'griff_anlauf'): Promise<{ wo: string; lautheit: number; rechtsVorLinks: number; hoehen: number }[]> {
  const orte: Record<string, Ort> = {
    vorn: neben(0, 0, -4), hinten: neben(0, 0, 4), oben: neben(0, 4, 0), links: neben(-4, 0, 0), rechts: neben(4, 0, 0), unten: neben(0, -4, 0),
  };
  return Promise.all(Object.entries(orte).map(async ([wo, ort]) => {
    const { kanaele: [l, r] } = await nimmAuf(1.7, [{ um: VORLAUF, tu: (k) => k.ereignis(name, ort) }]);
    // Differenz benachbarter Werte ist ein Hochpass; für den Vergleich derselben Quelle genügt er.
    const hell = [l!, r!].map((x) => x.map((w, i) => w - 2 * (x[i - 1] ?? 0) + (x[i - 2] ?? 0)));
    return { wo, lautheit: lautheit([l!, r!]), rechtsVorLinks: lautheit([r!]) - lautheit([l!]), hoehen: lautheit(hell) - lautheit([l!, r!]) };
  }));
}

/** Je Stufe das ganze Stück ohne das Einblenden im ersten Takt. */
export async function messeMusik(): Promise<Zeile[]> {
  return Promise.all(MUSIKSTUFEN.map(async (stufe) => {
    const taktS = 240 / TEMPO[stufe];
    const a = await nimmAuf(taktS * (TAKTE + 1) + 0.1, [{ um: 0, tu: (k) => stelle(k, stufe) }], 1, true, bettSpiel(stufe) ? 'alien' : 'mensch');
    const k = a.kanaele.map((x) => x.slice(Math.round(taktS * RATE)));
    return {
      name: stufe, stufe: 'musik', ziel: ZIEL_MUSIK[stufe], lautheit: lautheit(k, Infinity), spitze: wahreSpitze(k), handy: lautheit(k.map(handy), Infinity),
      laenge: k[0]!.length / RATE, stimmen: a.stimmen, ende: a.verworfeneNoten,
    };
  }));
}

/** Das Tanzlied, wie es der Tanzende selbst hört: `runden` Mal hintereinander, ohne Vorlauf. */
export async function nimmTanzlied(runden = 2): Promise<Aufnahme> {
  const a = await nimmAuf(VORLAUF + LIED_S * runden, [{ um: VORLAUF, tu: (k) => k.tanz({ seit: 0 }) }], 1, false, 'mensch', null, await ladeLied());
  return { ...a, kanaele: a.kanaele.map((x) => x.slice(Math.round(VORLAUF * RATE))) };
}

export async function messeTanzlied(): Promise<Zeile> {
  const a = await nimmTanzlied(), k = a.kanaele;
  return { name: 'tanzlied', stufe: 'tanz', ziel: ZIEL_TANZLIED, lautheit: lautheit(k, Infinity), spitze: wahreSpitze(k), handy: lautheit(k.map(handy), Infinity), laenge: k[0]!.length / RATE, stimmen: a.stimmen, ende: a.verworfen };
}

/** Jeder fertige Ton der Inkursion, vorwärts und, wo es ihn gibt, rückwärts. */
export async function messeInkursion(): Promise<(Zeile & { zurueck: number })[]> {
  const baender = (await baueBaender())!;
  return Promise.all(INKURSIONSTOENE.map(async (name) => {
    const nimm = async (spur: Spur): Promise<Float32Array[]> => {
      const k = new OfflineAudioContext(2, Math.ceil((spur.puffer.duration + 0.1) * RATE), RATE), q = k.createBufferSource(), g = k.createGain();
      q.buffer = spur.puffer; g.gain.value = dbFaktor(INKURSION_DB[name]); q.connect(g).connect(k.destination); q.start();
      const p = await k.startRendering(); return [p.getChannelData(0), p.getChannelData(1)];
    };
    const { vor, zurueck } = baender[name], k = await nimm(vor), z = zurueck && await nimm(zurueck);
    return { name, stufe: 'inkursion', ziel: ZIEL_INKURSION[name], lautheit: lautheit(k), spitze: wahreSpitze(k), handy: lautheit(k.map(handy)), laenge: klanglaenge(k), stimmen: 1, ende: endwert(k), zurueck: z ? lautheit(z) : NaN };
  }));
}
/** Der ganze Film in `hin` Sekunden und danach in `her` Sekunden zurück, mit `jeSekunde` Rufen: So kommt er im Spiel an. */
export async function nimmInkursion(hin = 14, her = 6, jeSekunde = 60, baender?: Inkursionsbaender): Promise<Aufnahme> {
  const b = baender ?? (await baueBaender())!, ende = VORLAUF + hin + 1 + her, taten: Tat[] = [];
  for (let t = VORLAUF; t < ende; t += 1 / jeSekunde) {
    const s = t - VORLAUF, r: Zeitrichtung = s < hin ? 1 : s < hin + 1 ? 0 : -1, u = r === 1 ? s / hin : r === 0 ? 1 : Math.max(0, 1 - (s - hin - 1) / her);
    taten.push({ um: t, tu: (k) => k.inkursion(u, r) });
  }
  taten.push({ um: ende, tu: (k) => k.inkursion(0, -1) }, { um: ende + 0.05, tu: (k) => k.inkursion(null, 0) });
  return nimmAuf(ende + 2, taten, 1, false, 'mensch', null, null, b);
}

/** Rechnet aus der Messung die neue Tafel. Zweimal anwenden, wenn der Begrenzer beim ersten Mal noch griff. */
export async function aussteuern(): Promise<string> {
  const neu = (alt: number, z: Zeile): number => Math.floor((alt + Math.min(z.ziel - z.lautheit + 0.05, SPITZE_HOECHSTENS - z.spitze)) * 10) / 10;
  const satz = (z: readonly Zeile[], alt: Partial<Record<string, number>>): string => `{\n${z.map((x) => `  ${x.name}: ${neu(alt[x.name] ?? 0, x)},`).join('\n')}\n}`;
  return `export const KLANG_DB: Partial<Record<Klangname, number>> = ${satz(await messeKlaenge(), KLANG_DB)};\n`
    + `export const ECHT_DB: Partial<Record<Klangname, number>> = ${satz(await messeKlaenge(ECHTE, undefined, await tonspur()), ECHT_DB)};\n`
    + `export const MUSIK_DB: Partial<Record<Musikstufe, number>> = ${satz(await messeMusik(), MUSIK_DB)};\n`
    + `export const INKURSION_DB: Record<Inkursionston, number> = ${satz(await messeInkursion(), INKURSION_DB)};\n`
    + `export const TANZLIED_DB = ${neu(TANZLIED_DB, await messeTanzlied())};\n`;
}

/** Eine Runde im Kleinen mit allen Übergängen der Musik. */
export async function messeWechsel(): Promise<{ wechsel: Aufnahme['wechsel']; verworfeneNoten: number; stimmen: number; spitze: number; sprung: number }> {
  const zeiten: [number, Grundstufe][] = [[0, 'ruhig'], [6.3, 'jagd'], [12.1, 'ruhig'], [21.7, 'jagd'], [27.4, 'endspurt']];
  const taten: Tat[] = [];
  // `lage` kommt im Spiel jedes Bild; ohne die Wiederholung liefe die Beruhigungszeit nicht ab.
  for (let t = 0; t < 34; t += 0.1) taten.push({ um: t, tu: (k) => k.lage(LAGE[zeiten.filter(([z]) => z <= t + 1e-6).at(-1)![1]]) });
  taten.push({ um: 34, tu: (k) => k.ereignis({ art: 'ende', ergebnis: { sieger: 'menschen', grund: 'entkommen' } }) });
  const a = await nimmAuf(38, taten, 1, true);
  let sprung = 0;
  for (const k of a.kanaele) for (let i = 1; i < k.length; i += 1) sprung = Math.max(sprung, Math.abs(k[i]! - k[i - 1]!));
  return { wechsel: a.wechsel, verworfeneNoten: a.verworfeneNoten, stimmen: a.stimmen, spitze: wahreSpitze(a.kanaele), sprung };
}

// ---------------------------------------------------------------- Hört man den Anlauf?

/** Mitten der Terzbänder (Hz), in denen ein Handy etwas wiedergibt. */
const BAENDER = Array.from({ length: 14 }, (_, i) => 400 * 2 ** (i / 3));

/** Leistung je Terzband, über drei Goertzel-Stellen, in dB. */
function terzen(k: readonly Float32Array[], von: number, n: number): number[] {
  return BAENDER.map((mitte) => {
    let p = 0;
    for (const x of k) for (const f of [mitte * 0.92, mitte, mitte * 1.08]) {
      const c = 2 * Math.cos((2 * Math.PI * f) / RATE);
      let s1 = 0, s2 = 0;
      for (let i = 0; i < n; i += 1) {
        const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n);
        const s0 = x[von + i]! * w + c * s1 - s2;
        s2 = s1; s1 = s0;
      }
      p += s1 * s1 + s2 * s2 - c * s1 * s2;
    }
    return 10 * Math.log10(p + 1e-12);
  });
}

export interface Abstand {
  ort: string;
  /** Lautheit des Anlaufs über der des ganzen Rests, in dB. */
  lauter: number;
  /** Vorsprung im besten Terzband, je 50 ms: der schlechteste und der mittlere Abschnitt. */
  schlechtestes: number;
  mittel: number;
  /** Dasselbe für die ersten 100 ms: So früh muss man reagieren können. */
  anfang: number;
}

/**
 * Das Schlimmste: Endspurt und alle 70 ms irgendein Klang aus der Nähe. Dieselbe Szene wird zweimal aufgenommen, einmal
 * nur der Anlauf und einmal nur alles andere. Beide Male gilt dieselbe Absenkung, der Unterschied ist also echt.
 */
export async function messeAnlauf(szenen = 4, spur: Spur | null = null): Promise<Abstand[]> {
  const orte: Record<string, Ort> = { ueber: neben(0, 4, 0), hinten: neben(0, 3, 6), links: neben(-6, 3, 0), fern: neben(20, 3, -10) };
  // Nur ganze Abschnitte des Anlaufs: Danach ist er vorbei, und eine Messung fände dort bloß noch den Rest.
  const um = 3, abschnitte = Math.floor(ANLAUF_S / 0.05 + 1e-9);
  return Promise.all(Object.entries(orte).map(async ([ort, wo]) => {
    let lauter = 0, mittel = 0, schlechtestes = Infinity, anfang = Infinity;
    for (let saat = 1; saat <= szenen; saat += 1) {
      const szene = (was: 'anlauf' | 'rest'): Promise<Aufnahme> => {
        const r = zufallAus(saat * 77);
        const taten: Tat[] = [{ um: 0, tu: (k) => {
          k.lage(LAGE.endspurt);
          // Nur der Ausgang wird getrennt: Belegung der Stimmen und Absenkung bleiben in beiden Aufnahmen gleich.
          for (const bus of was === 'anlauf' ? [k.rest, k.musikweg] : [k.vorn]) bus.disconnect();
        } }];
        for (let t = 0.5; t < 3.6; t += 0.07) {
          const name = KLANGNAMEN[Math.floor(r() * KLANGNAMEN.length)]!;
          const o = neben(r() * 8 - 4, r() * 2, r() * 8 - 4);
          if (name !== 'griff_anlauf') taten.push({ um: t, tu: (k) => k.ereignis(name, o) });
        }
        taten.push({ um, tu: (k) => k.ereignis('griff_anlauf', wo) });
        return nimmAuf(3.8, taten, saat, true, 'mensch', spur);
      };
      const [a, b] = await Promise.all([szene('anlauf'), szene('rest')]);
      const von = Math.round(um * RATE), n = Math.round(0.05 * RATE);
      const teil = (k: readonly Float32Array[]): Float32Array[] => k.map((x) => x.slice(von, von + Math.round(ANLAUF_S * RATE)));
      lauter += (lautheit(teil(a.kanaele)) - lautheit(teil(b.kanaele))) / szenen;
      for (let i = 0; i < abschnitte; i += 1) {
        const s = terzen(a.kanaele, von + i * n, n), rest = terzen(b.kanaele, von + i * n, n);
        const best = Math.max(...s.map((x, j) => x - rest[j]!));
        mittel += best / abschnitte / szenen;
        schlechtestes = Math.min(schlechtestes, best);
        if (i < 2) anfang = Math.min(anfang, best);
      }
    }
    return { ort, lauter, schlechtestes, mittel, anfang };
  }));
}

// ---------------------------------------------------------------- Vorfälle und Weggehen

/** Lautheit eines Vorfalls, so wie der Kern ihn schickt. `-Infinity` heißt stumm. */
export async function messeVorfall(e: JagdEreignis, rolle: Rolle, stufe: 'weg' | null = null): Promise<number> {
  const a = await nimmAuf(VORLAUF + 4.6, [
    { um: 0, tu: (k) => k.sicht({ alien: { pflicht: stufe && { stufe, spiel: 'kessel' } } }) }, { um: VORLAUF, tu: (k) => k.ereignis(e) },
  ], 1, false, rolle);
  return lautheit(a.kanaele);
}

/** Lautheit je halber Sekunde: Werden die Schritte wirklich leiser und lauter? */
export async function messeVerlauf(name: Klangname): Promise<number[]> {
  const { kanaele } = await nimmAuf(3.5, [{ um: VORLAUF, tu: (k) => k.ereignis(name) }]);
  const n = RATE / 2;
  return Array.from({ length: 5 }, (_, i) => lautheit(kanaele.map((x) => x.slice(VORLAUF * RATE + i * n, VORLAUF * RATE + (i + 1) * n)), 0.5));
}

/** Einmal Weggehen in echter Länge für eine Rolle; im Haus nestelt jemand die ganze Zeit an einem Schloss. */
export async function messeWeggehen(rolle: Rolle): Promise<{ wechsel: Aufnahme['wechsel']; verworfeneNoten: number; stimmen: number; spitze: number }> {
  const taten: Tat[] = [];
  const stufen = [[0, null], [6, 'geht'], [8, 'weg'], [15, 'kommt'], [16.5, null]] as const;
  const arten = { geht: { art: 'alienGeht' }, kommt: { art: 'alienKommt' }, da: { art: 'alienDa' } } as const;
  for (let t = 0; t < 22; t += 0.05) taten.push({ um: t, tu: (k) => {
    const s = stufen.filter(([z]) => z <= t + 1e-6).at(-1)![1];
    k.sicht(s ? pflicht(s, 'suppe') : { alien: { pflicht: null } });
    k.lage(LAGE.jagd);
    k.ereignis('nesteln', neben(-7, 0, -4));
  } });
  for (const [um, s] of stufen) if (um > 0 && s !== 'weg') taten.push({ um: um + 0.001, tu: (k) => k.ereignis(arten[s ?? 'da']) });
  const a = await nimmAuf(22, taten, 1, false, rolle);
  return { wechsel: a.wechsel, verworfeneNoten: a.verworfeneNoten, stimmen: a.stimmen, spitze: wahreSpitze(a.kanaele) };
}

// ---------------------------------------------------------------- Anhören

/** Ein Schieber für `u`: Schieben dreht die Zeit, loslassen hält sie an, der Knopf lässt den Film laufen. */
export async function inkursionsregler(dauer = 14): Promise<void> {
  const ktx = new AudioContext(), pult = new Pult(ktx, 'mensch', Math.random), b = await baueBaender(), klang = klangJagd(pult, { baender: () => b });
  pult.regelnSofort(0.5, 0);
  const s = document.createElement('input'), los = document.createElement('button'); let u = 0, ziel = 0, laeuft = false, vorher = performance.now();
  Object.assign(s, { type: 'range', min: '0', max: '1', step: '0.001', value: '0' }); s.style.width = '90%'; los.textContent = 'Film läuft / hält';
  s.oninput = () => { void ktx.resume(); laeuft = false; ziel = Number(s.value); }; los.onclick = () => { void ktx.resume(); laeuft = !laeuft; ziel = u; };
  document.body.prepend(s, los);
  const bild = (): void => {
    const jetzt = performance.now(), dt = (jetzt - vorher) / 1000, alt = u; vorher = jetzt;
    u = laeuft ? Math.min(1, u + dt / dauer) : ziel; if (laeuft) s.value = String(u);
    klang.inkursion(u, u > alt ? 1 : u < alt ? -1 : 0); requestAnimationFrame(bild);
  };
  bild();
}

/** Hängt Knöpfe an die Seite. Der Ort liegt schräg über und hinter einem, damit man die Richtung mitprüft. */
export function knoepfe(): void {
  const ktx = new AudioContext();
  const pult = new Pult(ktx, 'mensch', Math.random);
  pult.regelnSofort(0.5, 0.5);
  // Zwei Rollen an einem Pult: Die Betten hört nur das Alien.
  const leihe = leiheSpur();
  let echt = true;
  const spur = (): Spur | null => (echt ? leihe.da() : null);
  const klang = klangJagd(pult, { spur }), alien = klangJagd(pult, { rolle: 'alien', spur });
  let musik: Musikstufe = 'ruhig', an = false;
  setInterval(() => { if (an && !bettSpiel(musik)) stelle(klang, musik); if (an && bettSpiel(musik)) stelle(alien, musik); }, 100);
  const kasten = document.createElement('div');
  const knopf = (text: string, tu: () => void): void => {
    const b = document.createElement('button');
    b.textContent = text;
    b.onclick = () => { void ktx.resume().then(tu); };
    kasten.append(b);
  };
  const orte: Record<string, Ort | undefined> = { mitte: undefined, links: neben(-8, 0, 0), rechts: neben(8, 0, 0), hinten: neben(0, 0, 8), oben: neben(0, 6, 0) };
  let ort: Ort | undefined;
  knopf('Aufnahmen an/aus', () => { echt = !echt; });
  for (const [name, o] of Object.entries(orte)) knopf(`Ort: ${name}`, () => { ort = o; });
  for (const s of MUSIKSTUFEN) knopf(`Musik: ${s}`, () => { musik = s; an = true; klang.sicht({ alien: { pflicht: null } }); });
  for (const n of KLANGNAMEN) knopf(n, () => klang.ereignis(n, ort));
  document.body.prepend(kasten);
}
