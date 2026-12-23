/**
 * Ausgleich messen: ganze Runden nur mit Bots, je 1, 2 und 3 Menschen, mit festen Startwerten.
 *
 * Als Programm: node dist/test/ausgleich-simulation.js [Schalter]
 *   --runden=200      je Fall
 *   --erster=1        erster Startwert; zum Gegenprüfen einen anderen nehmen, etwa 100001
 *   --menschen=1,2,3
 *   --wahl=bot        was das Alien aus dem Regal nimmt: bot (wie der Bot will), brav, gemischt, gefaehrlich; mehrere mit Komma
 *   --regal=spiel     spiel (was in geschenke.ts eingebaut ist), a (immer alle drei), b (jedes Ding einmal je Runde),
 *                     c (höchstens ein braves Ding je Tag); mehrere mit Komma
 *   --setze=TURM.kletterZeit=4,LIEFERUNG.mitKiste.0=schwer    Werte aus werte.ts nur für diesen Lauf, zum Probieren;
 *                     nicht für JE_ZAHL, dafür gibt es --konzept
 *   --konzept=pruefungenJeTag+1,grabzeit+15,muessenEntkommen+1    dasselbe für die Zahlen je Menschenzahl, als Zuschlag.
 *                     Mehr als alle Menschen müssen nie entkommen, allein ändert muessenEntkommen also nichts
 *   --kerne=10
 * Ein Fall ist eine Menschenzahl mal eine Wahl mal ein Regal. Drei Fälle zu 200 Runden dauern
 * zwei bis vier Minuten, je nachdem, was der Rechner sonst tut; das Ergebnis ist dasselbe.
 * Ausgabe: eine Tabelle zum Einfügen. Letzte Zeile: dieselben Zahlen als JSON. Ausgang 1 bei Absturz oder Runde ohne Ende.
 *
 * Wahl und Regal ändern nichts an den Regeln und nichts an den Bots: Das Skript tauscht nur den Inhalt des offenen Regals
 * und das Ding, das der Bot daraus nimmt. „gemischt“ zieht jedes Angebotene gleich oft, „brav“ immer das erste.
 *
 * Flucht heißt hier: über die Tischkante, gezählt nach dem Weg, auf dem die Figur das Haus verließ. Die Tischflucht ist kein
 * eigener Weg, sondern das zweite Stück jedes Weges; deshalb steht daneben, wie viele hinauskamen und wie viele es schafften.
 */
import { availableParallelism, constants, setPriority } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import type { Aktion, Ereignis, Ergebnis, Fluchtweg, GeschenkArt, Menschenzahl, Welt, WunschArt, Zahlen } from '../src/typen.js';
import * as WERTE from '../src/werte.js';
import { zufallAus } from '../src/zufall.js';
import { HOECHSTENS } from './ganze-runde.js';
import { runde } from './hilfe.js';

const WAHLEN = ['bot', 'brav', 'gemischt', 'gefaehrlich'] as const;
const REGALE = ['spiel', 'a', 'b', 'c'] as const;
export type Wahl = (typeof WAHLEN)[number];
export type Regal = (typeof REGALE)[number];
type Weg = Fluchtweg['art'];
const WEGE: readonly Weg[] = ['turm', 'tunnel', 'paket'];
const MATERIAL: readonly GeschenkArt[] = ['decke', 'sofa', 'suppe'];

export interface Fall { menschen: Menschenzahl; wahl: Wahl; regal: Regal }
export interface Messung extends Fall {
  startwert: number; fehler: string | null; ergebnis: Ergebnis | null; sekunden: number; herzen: number;
  hinaus: Record<Weg, number>; entkommen: Record<Weg, number>;
  /** Über die Kante erst in der Nachspielzeit nach dem letzten Tag. */
  nachspiel: number;
  /** Bei Nacht: wie oft geweckt, wie viele hinauskamen, wie viele davon gefangen wurden. */
  geweckt: number; nachtsHinaus: number; nachtsGefangen: number;
  gefangen: number; pruefungen: number; falsch: number; geschuettelt: number; wuensche: number;
  dinge: Partial<Record<GeschenkArt, number>>;
  /** Fächer im offenen Regal, in denen nichts lag. Muss 0 sein, sonst ist ein Wunsch nicht erfüllbar. */
  leereFaecher: number;
}

/** Was im Fach liegt, wenn die Fassung gälte. `schon`: Geschenktes dieser Runde, `heute`: war heute schon ein braves dabei? */
export function fach(regal: Regal, wunsch: WunschArt, schon: ReadonlySet<GeschenkArt>, heuteBrav: boolean): GeschenkArt[] {
  const dinge = [...WERTE.WUENSCHE[wunsch].dinge];
  if (regal === 'b') { const rest = dinge.filter((d) => !schon.has(d)); return rest.length ? rest : dinge; }
  return regal === 'c' && heuteBrav ? dinge.slice(1) : dinge;
}

/** Zuschläge auf die Zahlen je Menschenzahl. Ein unbekannter Name bricht ab. */
export function konzept(zahlen: Zahlen, liste: string): void {
  for (const eintrag of liste.split(',').filter(Boolean)) {
    const [, name, um] = /^(pruefungenJeTag|grabzeit|muessenEntkommen|brauchtHerzen)([+-]\d+)$/.exec(eintrag) ?? [];
    if (!name) throw new Error(`--konzept: ${eintrag} gibt es nicht, Beispiel: pruefungenJeTag+1`);
    const feld = name as Exclude<keyof Zahlen, 'menschen'>, neu = zahlen[feld] + Number(um);
    zahlen[feld] = feld === 'muessenEntkommen' ? Math.min(zahlen.menschen, neu) : neu;
  }
}

export function messe(startwert: number, { menschen, wahl, regal }: Fall, zuschlag = ''): Messung {
  const r = runde(menschen, startwert, true), { welt } = r, wuerfel = zufallAus(startwert * 7919 + 3);
  const m: Messung = {
    startwert, menschen, wahl, regal, fehler: null, ergebnis: null, sekunden: 0, herzen: 0, hinaus: { turm: 0, tunnel: 0, paket: 0 },
    entkommen: { turm: 0, tunnel: 0, paket: 0 }, nachspiel: 0, geweckt: 0, nachtsHinaus: 0, nachtsGefangen: 0, gefangen: 0, pruefungen: 0, falsch: 0, geschuettelt: 0, wuensche: 0, dinge: {}, leereFaecher: 0,
  };
  konzept(r.zahlen, zuschlag);
  const schon = new Set<GeschenkArt>(), weg = new Map<number, Weg>(), nachts = new Set<number>();
  // Direkt aus der Runde statt über eine Sicht: Die müsste für jeden Takt mit einem Geräusch neu gebaut werden.
  const gemerkt = (): readonly { ereignis: Ereignis }[] => (r as unknown as { gemerkt: { ereignis: Ereignis }[] }).gemerkt;
  let bravAmTag = 0, gelesen = 0;

  const handeln = r.handeln.bind(r);
  r.handeln = (sitz: number, a: Aktion): boolean => {
    const { auswahl } = welt.alien.regal;
    if (a.art === 'schenken' && wahl !== 'bot') {
      const dinge = auswahl.find((f) => f.wunsch === a.wunsch)?.dinge ?? [];
      const i = wahl === 'brav' ? 0 : wahl === 'gefaehrlich' ? dinge.length - 1 : Math.floor(wuerfel() * dinge.length);
      return handeln(sitz, { ...a, ding: dinge[i] ?? a.ding });
    }
    const gewirkt = handeln(sitz, a);
    if (gewirkt && a.art === 'regal' && a.auf) {
      const offen: Welt['alien']['regal'] = welt.alien.regal;
      if (regal !== 'spiel') offen.auswahl = offen.auswahl.map((f) => ({ wunsch: f.wunsch, dinge: fach(regal, f.wunsch, schon, bravAmTag === welt.uhr.tag) }));
      m.leereFaecher += offen.auswahl.filter((f) => f.dinge.length === 0).length;
    }
    return gewirkt;
  };

  try {
    while (!r.vorbei) {
      if (welt.zeit > HOECHSTENS) { m.fehler = `läuft nach ${HOECHSTENS} s noch`; break; }
      r.schritt();
      if (r.letztesEreignis === gelesen) continue;
      for (const { ereignis: e } of gemerkt()) {
        if (e.nr <= gelesen) continue;
        if (e.art === 'draussen') {
          m.hinaus[e.weg]++;
          weg.set(e.mensch, e.weg);
          if (welt.uhr.phase === 'nacht') { m.nachtsHinaus++; nachts.add(e.mensch); } else nachts.delete(e.mensch);
        }
        else if (e.art === 'entkommen') { m.entkommen[weg.get(e.mensch)!]++; if (welt.uhr.phase === 'tischflucht') m.nachspiel++; }
        else if (e.art === 'gefangen') { m.gefangen++; if (nachts.has(e.mensch)) m.nachtsGefangen++; }
        else if (e.art === 'geweckt') m.geweckt++;
        else if (e.art === 'geprueft') { m.pruefungen++; if (!e.gefunden) m.falsch++; }
        else if (e.art === 'kisteGeschuettelt') m.geschuettelt++;
        else if (e.art === 'wunschErfuellt') {
          m.wuensche++;
          m.dinge[e.ding] = (m.dinge[e.ding] ?? 0) + 1;
          // Ist alles, was zum Wunsch passt, schon verschenkt, durften seine Dinge wiederkommen; die Liste bleibt trotzdem.
          schon.add(e.ding);
          if (WERTE.WUENSCHE[e.wunsch].dinge[0] === e.ding) bravAmTag = welt.uhr.tag;
        }
      }
      gelesen = r.letztesEreignis;
    }
  } catch (e) { m.fehler = `Takt ${welt.takt}: Absturz ${(e as Error).stack}`; }
  if (!m.fehler && !welt.ergebnis) m.fehler = 'endet ohne Ergebnis';
  return { ...m, ergebnis: welt.ergebnis, sekunden: welt.zeit, herzen: welt.herzen };
}

// ---------------------------------------------------------------- Auswerten

const summe = (l: readonly number[]): number => l.reduce((a, b) => a + b, 0);
const rund = (v: number, stellen = 1): number => Math.round(v * 10 ** stellen) / 10 ** stellen;
const prozent = (teil: number, ganz: number): number => (ganz ? rund((100 * teil) / ganz) : 0);

export function auswerten(alle: readonly Messung[]) {
  const n = alle.length, je = (f: (m: Messung) => number): number => rund(summe(alle.map(f)) / n, 2);
  const zaehle = (feld: 'hinaus' | 'entkommen') => Object.fromEntries(WEGE.map((w) => [w, summe(alle.map((m) => m[feld][w]))])) as Record<Weg, number>;
  const hinaus = zaehle('hinaus'), entkommen = zaehle('entkommen'), frei = summe(Object.values(entkommen)), draussen = summe(Object.values(hinaus));
  const mit = (f: (m: Messung) => boolean): number => prozent(alle.filter(f).length, n), zeiten = alle.map((m) => m.sekunden).sort((a, b) => a - b);
  const ohne = (d: GeschenkArt) => (m: Messung): boolean => !m.dinge[d];
  return {
    runden: n, fehler: alle.filter((m) => m.fehler).length,
    siegAlien: mit((m) => m.ergebnis?.sieger === 'alien'), siegMenschen: mit((m) => m.ergebnis?.sieger === 'menschen'),
    /** So genau ist die Siegquote bei dieser Rundenzahl (halbe Breite, 95 %). */
    genau: rund(196 * Math.sqrt(0.25 / n)),
    durchFlucht: mit((m) => m.ergebnis?.grund === 'entkommen'), durchHerzen: mit((m) => m.ergebnis?.grund === 'zuWenigHerzen'),
    hinaus, entkommen, anteil: Object.fromEntries(WEGE.map((w) => [w, prozent(entkommen[w], frei)])) as Record<Weg, number>,
    tischflucht: { hinaus: draussen, geschafft: frei, quote: prozent(frei, draussen), gefangen: summe(alle.map((m) => m.gefangen)), nachspiel: summe(alle.map((m) => m.nachspiel)) },
    nacht: { geweckt: je((m) => m.geweckt), hinaus: summe(alle.map((m) => m.nachtsHinaus)), gefangen: summe(alle.map((m) => m.nachtsGefangen)) },
    pruefungen: je((m) => m.pruefungen), falsch: je((m) => m.falsch), falschAnteil: prozent(summe(alle.map((m) => m.falsch)), summe(alle.map((m) => m.pruefungen))),
    geschuettelt: je((m) => m.geschuettelt), wuensche: je((m) => m.wuensche), herzen: je((m) => m.herzen),
    dauer: rund(summe(zeiten) / n), dauerMitte: rund(zeiten[Math.floor(n / 2)] ?? 0),
    ohneMaterial: mit((m) => MATERIAL.every((d) => !m.dinge[d])), ohneSeil: mit(ohne('decke')), ohneGrabwerkzeug: mit((m) => !m.dinge.sofa && !m.dinge.suppe),
    leereFaecher: summe(alle.map((m) => m.leereFaecher)),
  };
}
export type Bilanz = ReturnType<typeof auswerten>;

const KOPF = ['Menschen', 'Regal', 'Wahl', 'Runden', 'Alien %', 'Menschen % (Flucht / Herzen)', 'Turm %', 'Tunnel %', 'Paket %', 'Fluchten (hinaus, geschafft)', 'Nachts: geweckt je Runde, hinaus, gefangen', 'Prüfungen, falsch', 'Herzen', 'Dauer s', 'ohne Material %', 'ohne Seil %', 'ohne Löffel und Feder %'];
export const zeile = (f: Fall, b: Bilanz): string => [
  f.menschen, f.regal, f.wahl, b.runden, b.siegAlien, `${b.siegMenschen} (${b.durchFlucht} / ${b.durchHerzen})`, b.anteil.turm, b.anteil.tunnel, b.anteil.paket,
  `${b.tischflucht.hinaus}, ${b.tischflucht.geschafft} (${b.tischflucht.quote} %)`, `${b.nacht.geweckt}, ${b.nacht.hinaus}, ${b.nacht.gefangen}`, `${b.pruefungen}, ${b.falsch} (${b.falschAnteil} %)`, b.herzen, b.dauer, b.ohneMaterial, b.ohneSeil, b.ohneGrabwerkzeug,
].join(' | ');

// ---------------------------------------------------------------- Programm

/** Ändert Werte nur in diesem Prozess. Ein Tippfehler im Namen bricht ab, statt still den alten Wert zu messen. */
export function setze(liste: string): void {
  for (const eintrag of liste.split(',').filter(Boolean)) {
    const [pfad, wert] = eintrag.split('=') as [string, string | undefined], teile = pfad.split('.'), letzter = teile.pop()!;
    let ort: any = WERTE;
    for (const t of teile) ort = ort?.[t];
    const bisher = teile.length ? typeof ort?.[letzter] : 'undefined', neu = bisher === 'number' ? Number(wert) : wert;
    if (!['number', 'string'].includes(bisher) || !wert || Number.isNaN(neu)) throw new Error(`--setze: ${eintrag} gibt es in werte.ts nicht als Zahl oder Wort`);
    ort[letzter] = neu;
  }
}

type Auftrag = { startwert: number; fall: number };
if (!isMainThread && workerData?.ausgleich) {
  setze(workerData.setze as string);
  parentPort!.on('message', (a: Auftrag) => parentPort!.postMessage({ fall: a.fall, messung: messe(a.startwert, (workerData.faelle as Fall[])[a.fall]!, workerData.zuschlag as string) }));
} else if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const von = performance.now(), schalter = new Map(process.argv.slice(2).map((a) => { const i = a.indexOf('='); return [a.slice(2, i), a.slice(i + 1)] as const; }));
  const BEKANNT = ['runden', 'erster', 'menschen', 'wahl', 'regal', 'setze', 'konzept', 'kerne'];
  for (const s of schalter.keys()) if (!BEKANNT.includes(s)) throw new Error(`Unbekannter Schalter ${s}; es gibt ${BEKANNT.join(', ')}`);
  const liste = <T extends string>(name: string, vorgabe: string, erlaubt: readonly T[]): T[] => (schalter.get(name) ?? vorgabe).split(',').map((w) => {
    if (!erlaubt.includes(w as T)) throw new Error(`--${name}: ${w} gibt es nicht, nur ${erlaubt.join(', ')}`);
    return w as T;
  });
  const runden = Number(schalter.get('runden') ?? 200), erster = Number(schalter.get('erster') ?? 1), probe = schalter.get('setze') ?? '', zuschlag = schalter.get('konzept') ?? '';
  setze(probe);
  const zahlen = liste('menschen', '1,2,3', ['1', '2', '3']).map((z) => Number(z) as Menschenzahl);
  const faelle: Fall[] = liste('regal', 'spiel', REGALE).flatMap((regal) => liste('wahl', 'bot', WAHLEN).flatMap((wahl) => zahlen.map((menschen) => ({ menschen, wahl, regal }))));
  // Lange Fälle zuerst, und jeder Kern holt sich die nächste Runde selbst: So wartet am Ende niemand auf den letzten.
  const auftraege: Auftrag[] = faelle.map((f, fall) => ({ f, fall })).sort((a, b) => a.f.menschen - b.f.menschen)
    .flatMap(({ fall }) => Array.from({ length: runden }, (_, i) => ({ startwert: erster + i, fall })));
  // Zwei Kerne frei lassen: Der Rechner tut meist noch etwas anderes.
  // Und hinten anstellen, damit die Messung niemanden stört.
  setPriority(constants.priority.PRIORITY_BELOW_NORMAL);
  const kerne = Math.max(1, Math.min(Number(schalter.get('kerne') ?? 10), availableParallelism() - 2)), gemessen: Messung[][] = faelle.map(() => []);
  await Promise.all(Array.from({ length: kerne }, () => new Promise<void>((fertig, fehler) => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: { ausgleich: true, setze: probe, zuschlag, faelle } });
    const naechster = (): void => { const a = auftraege.pop(); if (a) w.postMessage(a); else void w.terminate(); };
    w.on('message', ({ fall, messung }: { fall: number; messung: Messung }) => { gemessen[fall]!.push(messung); naechster(); });
    w.on('error', fehler);
    w.on('exit', () => fertig());
    naechster();
  })));

  const ergebnis = faelle.map((fall, i) => ({ ...fall, ...auswerten(gemessen[i]!) }));
  for (const m of gemessen.flat()) if (m.fehler) console.log(`Startwert ${m.startwert} (${m.menschen} Menschen, ${m.regal}, ${m.wahl}): ${m.fehler}`);
  if (ergebnis.some((e) => e.fehler || e.leereFaecher || e.runden < runden)) process.exitCode = 1;
  console.log(`| ${KOPF.join(' | ')} |\n|${KOPF.map(() => ' --- |').join('')}`);
  for (const e of ergebnis) console.log(`| ${zeile(e, e)} |`);
  console.log(JSON.stringify({ erster, setze: probe, konzept: zuschlag, rechenzeit: Math.round((performance.now() - von) / 1000), faelle: ergebnis }));
}
