/**
 * Hängt den Klang an eine Runde Fangjagd. Mehr braucht die Szene nicht:
 *
 *     const weg = verbindeJagdKlang(netz, rolle, { ohr: () => ({ x, y, z, blick }) }); // Kamera, jedes Mal frisch
 *     weg();                                                                            // beim Verlassen
 *
 * Das Pult leiht `SchuhkartonKlang.beiPult`: Regler, Wecken nach der ersten Berührung, Hintergrund und Plattformmusik
 * sind damit dieselben wie im alten Spiel. Die alte Musik schweigt, weil ihr hier niemand eine Phase nennt.
 *
 * Alles Hörbare steht in der Sicht dieses Geräts; mehr als sein Bildschirm darf auch der Lautsprecher nicht verraten.
 */
import { gleisOrt, KLETTERSTELLEN } from '@brauweg/schuhkarton-kern/jagd/arena';
import { umfeldFuer } from '@brauweg/schuhkarton-kern/jagd/bewegung';
import type { EreignisSicht, MenschSicht, Rolle, Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';
import { SchuhkartonKlang, type Pult } from '../../klang';
import { klangJagd, type JagdKlang, type JagdLage } from '../klang';
import type { Klangname } from './rezepte';
import type { Ohr, Ort } from './richtung';

/** So oft wird nachgesehen (ms). Der Server schickt höchstens 20 Sichten je Sekunde. */
const TAKT_MS = 50;
/** Abstand der Hand in der Ebene (m): Ab `nah` ist die Gefahr voll da, ab `fern` keine mehr. */
const HAND = { nah: 1.5, fern: 8 } as const;

const eigene = (s: Sicht): MenschSicht | undefined => s.menschen.find((m) => m.id === s.ich.mensch);

/** Für Menschen zählt die eigene Figur, für das Alien die nächste, die es sieht. */
export function lageAus(s: Sicht): JagdLage {
  const ich = eigene(s), gejagt = s.ich.rolle === 'alien' ? s.menschen.filter((m) => m.imGlas === null) : ich ? [ich] : [];
  const weit = Math.min(...gejagt.map((m) => Math.hypot(m.x - s.alien.hand.x, m.z - s.alien.hand.z)));
  return {
    naehe: Math.min(1, Math.max(0, (HAND.fern - weit) / (HAND.fern - HAND.nah))),
    // Endgültig Gefangene zählen nicht: Für sie kann niemand mehr etwas tun, und die Jagdmusik liefe bis zum Schluss.
    imGlas: s.stand.filter((m) => m.lage === 'glas').length,
    endspurt: s.uhr.phase === 'endspurt',
  };
}

/** Der Ort zu Vorfällen, die nur ein Glas oder eine Figur nennen. */
export function ortZu(e: EreignisSicht, s: Sicht | null): Ort | undefined {
  if (!s || !(e.art === 'imGlas' || e.art === 'befreit' || e.art === 'endgueltig')) return undefined;
  const nr = e.art === 'endgueltig' ? s.menschen.find((m) => m.id === e.mensch)?.imGlas : e.glas;
  const g = s.glaeser.find((x) => x.nr === nr);
  return g && { x: g.x, y: 0, z: g.z };
}

/** Netz und Seil knarzen, Sprossen klacken. */
const klettertAn = (id: string, s: Sicht): Klangname =>
  ([...KLETTERSTELLEN, ...umfeldFuer(s).kletterstellen].find((k) => k.id === id)?.art === 'leiter' ? 'leiter' : 'seil');

/** Was gerade andauert. Jedes Bild gerufen, reihen sich die Klänge von selbst aneinander. */
export function dauerklaenge(s: Sicht, vorher: Sicht | null): { name: Klangname; ort: Ort }[] {
  const rufe: { name: Klangname; ort: Ort }[] = [];
  const { zug } = s.nachschub;
  if (zug.zustand === 'faehrt') rufe.push({ name: 'zug_rattert', ort: { ...gleisOrt(zug.strecke), y: 0 } });
  for (const b of s.bauwerke) if (b.wackelt > 0) rufe.push({ name: 'wackeln', ort: b.ort });
  for (const m of s.menschen) {
    if (m.zustand === 'baut') rufe.push({ name: 'haemmern', ort: m });
    if (m.zustand === 'befreit') rufe.push({ name: 'aufschrauben', ort: m });
    if (m.klettertAn !== null && m.tempo > 0) rufe.push({ name: klettertAn(m.klettertAn, s), ort: m });
    if (m.zappeln > (vorher?.menschen.find((v) => v.id === m.id)?.zappeln ?? m.zappeln)) rufe.push({ name: 'zappeln', ort: m });
  }
  return rufe;
}

export interface Jagdquelle {
  beiEreignis(f: (e: EreignisSicht) => void): () => void;
  readonly ablauf: { readonly sicht: Sicht | null };
}
export interface Anschlusswahl {
  /** Die Kamera. Ohne sie hört man aus der eigenen Figur mit Blick zur Rückwand, das Alien von der Mitte aus. */
  ohr?: () => Ohr | undefined;
  /** Nur für Probe und Test. */
  geraet?: Pick<SchuhkartonKlang, 'start' | 'beiPult' | 'entsorgen'>;
}

/** Läuft, solange die Spielfläche steht. Der Rückgabewert räumt alles auf. */
export function verbindeJagdKlang(netz: Jagdquelle, rolle: Rolle, wahl: Anschlusswahl = {}): () => void {
  const geraet = wahl.geraet ?? new SchuhkartonKlang({ sicht: rolle });
  let pult: Pult | null = null, klang: JagdKlang | null = null, vorher: Sicht | null = null;
  const neu = (): void => { klang?.entsorgen(); klang = pult && klangJagd(pult, { rolle }); };
  const abPult = geraet.beiPult((p) => {
    pult = p;
    neu();
    return () => { klang?.entsorgen(); klang = null; pult = null; };
  });
  const sieh = (): void => {
    const s = netz.ablauf.sicht;
    if (!s) return;
    // Die Uhr springt zurück: eine neue Runde. Ihre Bauwerke zählen wieder von vorn, und ihre Musik darf wieder spielen.
    if (vorher && s.takt < vorher.takt) { neu(); vorher = null; }
    klang?.sicht(s);
    if (s.uhr.phase !== 'ende') {
      const ich = eigene(s);
      klang?.lage({ ...lageAus(s), ohr: wahl.ohr?.() ?? (ich && { x: ich.x, y: ich.y, z: ich.z, blick: { x: 0, z: -1 } }) });
      for (const r of dauerklaenge(s, vorher)) klang?.ereignis(r.name, r.ort);
    }
    vorher = s;
  };
  geraet.start();
  sieh();
  const abNetz = netz.beiEreignis((e) => {
    // Erst die Sicht, mit der das Ereignis kam: Sie kennt das Bauwerk und sagt, ob das Alien noch im Zimmer ist.
    sieh();
    klang?.ereignis(e, ortZu(e, netz.ablauf.sicht));
  });
  const uhr = setInterval(sieh, TAKT_MS);
  return () => { clearInterval(uhr); abNetz(); abPult(); geraet.entsorgen(); };
}
