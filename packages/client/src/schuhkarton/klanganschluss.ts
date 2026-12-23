/**
 * Hängt den Klang an die Runde: macht aus Ereignissen und Sichten Aufrufe von SchuhkartonKlang.
 *
 * Was hier hörbar wird, steht alles schon in der Sicht dieses Geräts. Das Alien bekommt vom Lärm der
 * Menschen nur Zimmer und grobe Stärke; mehr als das darf auch sein Lautsprecher nicht sagen.
 */
import { HAUS, zimmerMitte } from '@brauweg/schuhkarton-kern/haus';
import type { EreignisSicht, GeraeuschArt, MenschSicht, MenschZustand, Rolle, Sicht } from '@brauweg/schuhkarton-kern/typen';

import { anlaufAus, kippwarnung } from './warnung';
import { SchuhkartonKlang, type Ereignisname, type Phase } from './klang';

export interface Klangruf { name: Ereignisname; x?: number; laut?: number }

/** So oft wird nachgesehen (ms). Der Server schickt höchstens 20 Sichten je Sekunde. */
const TAKT_MS = 50;
/** Meter je Schritt einer 1,7-Meter-Figur im Trippeln, und ab welchem Tempo es ein Schleichen ist. */
const SCHRITT = 0.62;
const SCHLEICHEN_BIS = 1.2;
/** So weit um den scharfen Kreis herum klopft das Herz schon. */
const HERZ_WEITE = 3;
/** Ab hier zählt die Uhr hörbar herunter (Sekunden). */
const KNAPP = 10;
/** Leiser gezogen klingt nach Teppich statt nach Holz auf Dielen. */
const TEPPICH_BIS = 0.33;

const GERAEUSCH: Record<GeraeuschArt, Ereignisname | null> = {
  // Schritte kommen aus der Bewegung der Figuren, sonst hörte man sie doppelt und im Takt des Servers.
  schritte: null,
  ziehen: 'ziehen_holz', graben: 'graben', fallen: 'stapeln', ball: 'ball', wecker: 'wecker',
  fernseher: 'fernseher', klettern: 'schleichen', rutschen: 'rutschen',
};

const GETRAGEN: ReadonlySet<MenschZustand> = new Set(['gehoben', 'zappelt', 'gefangen', 'klettert']);

const mensch = (s: Sicht | null, id: number): number | undefined => s?.menschen.find((m) => m.id === id)?.x;
const moebel = (s: Sicht | null, id: number): number | undefined => s?.moebel.find((m) => m.id === id)?.x;

/** Der Klang zu einem Vorfall. `s` ist die letzte Sicht und liefert den Ort, wo das Ereignis keinen nennt. */
export function klaengeZu(e: EreignisSicht, s: Sicht | null): Klangruf[] {
  switch (e.art) {
    case 'zimmerOffen': return [{ name: 'tuer', x: (e.zimmer - 1) * HAUS.zimmerBreite }];
    case 'wunschErfuellt': return [{ name: 'wunsch_erfuellt' }];
    case 'herz': return [{ name: e.aenderung > 0 ? 'wunsch_erfuellt' : 'herz_verloren' }];
    case 'geschenk': return [{ name: 'geschenk_landet', x: e.x }];
    case 'material': return [{ name: 'decke', x: mensch(s, e.mensch), laut: 0.7 }];
    case 'versteckt': {
      const art = s?.moebel.find((m) => m.id === e.moebel)?.art;
      return [{ name: art === 'kiste' ? 'kiste_zu' : art === 'schrank' ? 'tuer' : 'decke', x: moebel(s, e.moebel) }];
    }
    case 'geraeusch': {
      const name = GERAEUSCH[e.geraeusch];
      if (!name) return [];
      return [{ name: name === 'ziehen_holz' && e.staerke < TEPPICH_BIS ? 'ziehen_teppich' : name, x: e.x, ...(name === 'graben' && { laut: 0.7 }) }];
    }
    case 'geweckt': return [{ name: 'aufwachen' }];
    case 'geprueft': return [{ name: e.gefunden ? 'fund' : 'leer' }];
    case 'gehoben': return [{ name: 'hochheben', x: mensch(s, e.mensch) }];
    case 'abgesetzt': return [{ name: 'absetzen', x: mensch(s, e.mensch) }];
    case 'kippen': return [{ name: 'kippen' }];
    case 'turmStufe': return [{ name: 'stapeln', x: s?.wege.turm?.ort?.x }];
    case 'turmFertig': return [{ name: 'zeichen' }];
    case 'turmFaellt': return [{ name: 'stapeln', x: s?.wege.turm?.ort?.x }, { name: 'rutschen', x: s?.wege.turm?.ort?.x }];
    case 'gegraben': return e.fertig ? [{ name: 'brett_loest', x: s?.wege.tunnel.find((t) => t.id === e.tunnel)?.x }] : [];
    case 'tunnelEntdeckt': return [{ name: 'fund' }];
    case 'kisteBestiegen': return [{ name: 'kiste_zu', x: mensch(s, e.mensch) }];
    case 'kisteGeschuettelt': return [{ name: 'kiste_schuetteln', x: moebel(s, e.moebel) }, ...(e.gefunden ? [{ name: 'fund' as const }] : [])];
    case 'kisteAbgeholt': return [{ name: 'hochheben', x: moebel(s, e.moebel) }];
    case 'draussen': case 'entkommen': return [{ name: 'ausgebrochen' }];
    case 'gefangen': return [{ name: 'gefangen' }];
    case 'ende': return e.ergebnis?.sieger ? [{ name: e.ergebnis.sieger === 'alien' ? 'sieg_alien' : 'sieg_mensch' }] : [];
    // Prüfen, Lampe, Becher und die Uhr liest `Lauscher` aus der Sicht: Sie sind Zustände mit Anfang und Ende.
    default: return [];
  }
}

/** Was sich zwischen zwei Sichten geändert hat und zu hören sein soll. Merkt sich nur Zählerstände. */
export class Lauscher {
  private alt: Sicht | null = null;
  private weg = new Map<number, { x: number; z: number; summe: number }>();
  private grobUm = -Infinity;

  /** `neu` ist wahr, wenn die Sicht nicht an die letzte anschließt (Runde neu, Leitung neu): dann nur merken. */
  hoere(s: Sicht): Klangruf[] {
    const { alt } = this;
    const neu = !alt || s.takt < alt.takt || s.zeit - alt.zeit > 3;
    this.alt = s;
    const rufe: Klangruf[] = [];
    if (neu) this.weg.clear();
    if (s.ich.rolle === 'mensch') this.schritte(s, rufe); else this.vonUnten(s, neu, rufe);
    if (neu) return [];

    if (s.alien.lampe !== alt.alien.lampe) rufe.push({ name: 'lampe' });
    if (s.alien.prueft !== null && s.alien.prueft !== alt.alien.prueft) rufe.push({ name: 'pruefen', x: moebel(s, s.alien.prueft) });
    if (s.alien.becher?.unten && !alt.alien.becher?.unten) rufe.push({ name: 'becher', x: s.alien.becher.x });
    // Das Alien führt die Hand selbst; warnen muss der Anlauf nur die Menschen. Das Kippen hören alle.
    const griff = anlaufAus(s);
    if (griff && s.ich.rolle === 'mensch' && !anlaufAus(alt)) rufe.push({ name: 'griff_anlauf', x: griff.x });
    if (kippwarnung(s) !== null && kippwarnung(alt) === null) rufe.push({ name: 'kipp_warnung' });
    for (const m of s.menschen) {
      const v = alt.menschen.find((a) => a.id === m.id);
      if (!v || m.unscharf) continue;
      if (m.zeichen && m.zeichen !== v.zeichen) rufe.push({ name: 'zeichen' });
      if (m.zappeln > v.zappeln) rufe.push({ name: 'zappeln', x: m.x });
    }
    const rest = Math.ceil(s.uhr.rest);
    if (s.uhr.phase !== 'ende' && s.uhr.phase === alt.uhr.phase && rest > 0 && rest <= KNAPP && rest < Math.ceil(alt.uhr.rest)) rufe.push({ name: 'uhr_knapp' });
    return rufe;
  }

  private schritte(s: Sicht, rufe: Klangruf[]): void {
    for (const m of s.menschen) {
      const w = this.weg.get(m.id);
      if (!w) { this.weg.set(m.id, { x: m.x, z: m.z, summe: 0 }); continue; }
      const d = Math.hypot(m.x - w.x, m.z - w.z);
      w.x = m.x; w.z = m.z;
      // Getragen, abgesetzt oder geschoben ist nicht gelaufen.
      if (GETRAGEN.has(m.zustand) || d > 1) { w.summe = 0; continue; }
      w.summe += d;
      if (w.summe < SCHRITT) continue;
      w.summe %= SCHRITT;
      rufe.push({ name: m.tempo < SCHLEICHEN_BIS ? 'schleichen' : 'schritt', x: m.x, laut: m.id === s.ich.mensch ? 1 : 0.7 });
    }
  }

  /** Das Alien hört Lärm nur als Rumoren aus einem Zimmer: ein Laut je Zimmer, aus dessen Mitte. */
  private vonUnten(s: Sicht, neu: boolean, rufe: Klangruf[]): void {
    const zimmer = new Map<1 | 2 | 3, 1 | 2 | 3>();
    let um = this.grobUm;
    for (const g of s.laerm.grob) {
      um = Math.max(um, g.um);
      if (g.um > this.grobUm) zimmer.set(g.zimmer, Math.max(g.stufe, zimmer.get(g.zimmer) ?? 0) as 1 | 2 | 3);
    }
    this.grobUm = neu && !s.laerm.grob.length ? -Infinity : um;
    if (neu) return;
    for (const [z, stufe] of zimmer) rufe.push({ name: stufe === 1 ? 'schritt' : stufe === 2 ? 'ziehen_teppich' : 'stapeln', x: zimmerMitte(z).x });
  }
}

const eigene = (s: Sicht): MenschSicht | undefined => s.menschen.find((m) => m.id === s.ich.mensch);

/** 0 weit weg, 1 im Blick. Wer im Versteck sitzt, wird nicht gesehen, hört sein Herz aber trotzdem. */
export function blickNaehe(s: Sicht): number {
  const ich = eigene(s), a = s.alien;
  if (!ich || !a.wach || a.schautWeg || s.uhr.phase === 'ende') return 0;
  const luecke = Math.hypot(ich.x - a.blick.x, ich.z - a.blick.z) - a.scharfRadius;
  const nah = Math.min(1, Math.max(0, 1 - luecke / HERZ_WEITE));
  // Tagsüber wohnt man unter diesem Blick; ein Dauerklopfen wäre bald nur noch Lärm.
  const heikel = s.uhr.phase !== 'tag' || (ich.geheim?.versteckIn ?? null) !== null;
  return nah * (heikel ? 1 : 0.35);
}

const MUSIK: Record<Sicht['uhr']['phase'], Phase> = { tag: 'tag', nacht: 'nacht', tischflucht: 'flucht', ende: 'ende' };

export interface Quelle {
  beiEreignis(f: (e: EreignisSicht) => void): () => void;
  readonly ablauf: { readonly sicht: Sicht | null };
}
type Klang = Pick<SchuhkartonKlang, 'start' | 'ort' | 'ereignis' | 'stimme' | 'phase' | 'blickNah' | 'entsorgen'>;

/**
 * Läuft, solange die Spielfläche steht. Der Rückgabewert räumt auf. `start()` gleich hier ist erlaubt:
 * Wer eben „Los gehts“ getippt hat, hat den Ton schon freigegeben; alle anderen weckt ihre erste Berührung.
 */
export function verbindeKlang(netz: Quelle, rolle: Rolle, klang: Klang = new SchuhkartonKlang({ sicht: rolle })): () => void {
  const lauscher = new Lauscher();
  let takt = -1, stimmung: string | null = null;
  const spiele = (r: Klangruf): void => klang.ereignis(r.name, { x: r.x, laut: r.laut });
  const sieh = (): void => {
    const s = netz.ablauf.sicht;
    if (!s || s.takt === takt) return;
    takt = s.takt;
    klang.phase(MUSIK[s.uhr.phase]);
    const ich = eigene(s);
    if (ich) klang.ort(ich.x);
    if (rolle === 'mensch') klang.blickNah(blickNaehe(s));
    for (const r of lauscher.hoere(s)) spiele(r);
    if (s.alien.stimmung !== stimmung) {
      if (stimmung !== null) klang.stimme(s.alien.stimmung);
      stimmung = s.alien.stimmung;
    }
  };
  klang.start();
  sieh();
  const ab = netz.beiEreignis((e) => { for (const r of klaengeZu(e, netz.ablauf.sicht)) spiele(r); });
  const uhr = setInterval(sieh, TAKT_MS);
  return () => { clearInterval(uhr); ab(); klang.entsorgen(); };
}
