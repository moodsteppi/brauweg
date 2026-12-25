/**
 * Der Bot für das Alien.
 *
 * Er sieht k.sichtFuer(sitz) für den Sitz aus k.botSitze('alien'), also nur den Raum unter seiner Hand und niemanden im Versteck, und
 *   handelt mit k.handeln(sitz, aktion): 'hand' führt und greift, dazu 'klopfen' und die Züge der Minispiele.
 *
 * Er weiß nur, was er gesehen oder gehört hat. Wer verschwindet, steht für ihn dort, wo er zuletzt war (Merker.gesehen), und das wird
 *   nach JAGD.gedaechtnis Sekunden wertlos. Sieht er niemanden, geht er einem Geräusch nach, klopft an ein Versteck oder sucht den
 *   nächsten Raum ab, am liebsten einen, in dem er lange nicht war. Ein Umweg über BotKontext.sichtFuer eines Menschen wirft (runde.ts).
 *
 * Fair bleibt er durch Zahlen, die sich in der Runde nicht ändern: Reaktion, Streuung und Atempause je Griff, eine Schonzeit für
 *   Befreite und eine Grenze fürs Bewachen des Glases. Zahlen: bots/werte.ts.
 */
import { DURCHGAENGE, GLASMASS, INNEN, MOEBEL, RAUMNAMEN, klemme, raumBei } from '../arena.js';
import type { Aktion, BotKontext, MenschId, MenschSicht, Punkt, RegelteilFabrik, Raum, Sicht } from '../typen.js';
import { ALIEN, DT, KLOPFEN, MENSCH } from '../werte.js';
import { inSpanne, pflichtVon, raummitte, weit, type Pflichtblick, type Spielblick } from './gemeinsam.js';
import { ALIENS, BLICK, JAGD, MINISPIEL, type AlienStaerke, type Spanne, type Staerke } from './werte.js';

interface Spielstand { seit: number; ab: number; dauer: number; nr: number; patzerBei: number; winkel: number; haelt: boolean; zuletzt: number }
interface Merker {
  gesehen: Map<MenschId, Punkt & { um: number }>;
  gehoert: (Punkt & { um: number }) | null;
  /** Bis dahin lässt es ihn in Ruhe; gesetzt, wenn er aus dem Glas kommt. */
  schont: Map<MenschId, number>;
  imGlas: Set<MenschId>;
  ziel: MenschId | null;
  zielSeit: number;
  /** Ab hier hat es sich entschlossen; gedrückt wird nach der Reaktion. */
  griffUm: number;
  streuung: Punkt;
  vorhalt: number;
  /** Der Finger ist unten: hier, seit wann, und ob die Hand schon ausgeholt hat. */
  druck: { ort: Punkt; seit: number; holteAus: boolean } | null;
  ruheBis: number;
  /** War schon einmal weg. Vorher sind alle noch im Startraum, soweit es weiß, und es bleibt dort. */
  warWeg: boolean;
  /** Wann es zuletzt in jedem Raum war. */
  warIn: Map<Raum, number>;
  suche: { ort: Punkt; bis: number; klopft: boolean } | null;
  /** So lange hängt es schon am vollen Glas, und bis wann es davon wegbleibt. */
  amGlasSeit: number | null;
  meidetBis: number;
  spiel: Spielstand | null;
}

const greifbar = (f: MenschSicht): boolean => f.imGlas === null && !f.blinkt && f.zustand !== 'zappelt' && f.zustand !== 'im_glas';
const VERSTECKE = MOEBEL.filter((m) => m.deckt).map((m) => ({ x: m.x, z: m.z, raum: raumBei(m.x, m.z)! }));

// ---------------------------------------------------------------- Die Minispiele

/** Wie viele gute Züge das Spiel braucht und wie viele schon getan sind. */
function stand(a: Spielblick): { getan: number; von: number } {
  switch (a.art) {
    case 'kessel': return { getan: a.voll, von: a.anzahl };
    case 'fliege': return { getan: a.runde, von: a.anzahl };
    case 'suppe': return { getan: Math.floor(a.runden), von: a.anzahl };
    case 'kabel': return { getan: a.verbunden.filter((v) => v !== null).length, von: a.kabel.length };
    // Eine Socke bleibt übrig, sie zählt nicht als halbes Paar.
    case 'socken': return { getan: a.socken.filter((x) => x.weg).length / 2, von: Math.floor(a.socken.length / 2) };
  }
}
type Zug = Extract<Aktion, { art: 'spiel' }>['zug'];

/**
 * Der Zug, der jetzt dran ist, oder null. Gespielt wird nach einem Plan: Der i-te gute Zug fällt frühestens, wenn der i-te Teil
 * der geplanten Dauer um ist. `patzt`: Diesen Zug verpatzt es, wie ein Mensch, der zu früh loslässt oder danebenschlägt.
 */
function zugFuer(a: Spielblick, sp: Spielstand, zeit: number, patzt: boolean, zufall: () => number): Zug | null {
  const { getan, von } = stand(a), faellig = sp.ab + (sp.dauer * (getan + 1)) / von, dran = zeit >= faellig && zeit - sp.zuletzt >= 0.35;
  switch (a.art) {
    case 'kessel': {
      if (!a.becher) return null;
      const { von: gruen, bis, tempo } = a.becher, halten = (((gruen + bis) / 2) * (patzt ? 0.6 : 1)) / tempo;
      if (!sp.haelt) return zeit >= faellig - halten && zeit - sp.zuletzt >= 0.2 ? { spiel: 'kessel', haelt: true } : null;
      return a.haeltSeit !== null && zeit - a.haeltSeit >= halten ? { spiel: 'kessel', haelt: false } : null;
    }
    case 'fliege': {
      if (!dran) return null;
      const w = zufall() * 2 * Math.PI, daneben = patzt ? a.umkreis * 2 : a.umkreis * 0.4 * zufall();
      return { spiel: 'fliege', x: a.x + Math.cos(w) * daneben, y: a.y + Math.sin(w) * daneben };
    }
    case 'suppe': {
      const tempo = Math.min(MINISPIEL.ruehren, a.anzahl / sp.dauer);
      sp.winkel += 2 * Math.PI * (patzt ? 0.3 : tempo * DT * BLICK.alien);
      if (sp.winkel > Math.PI) sp.winkel -= 2 * Math.PI;
      return { spiel: 'suppe', winkel: sp.winkel };
    }
    case 'kabel': {
      if (!dran) return null;
      const kabel = a.verbunden.indexOf(null), k = a.kabel[kabel], passt = a.stecker.findIndex((s) => s.farbe === k?.farbe && s.form === k.form);
      if (!k) return null;
      const falsch = a.stecker.findIndex((_, i) => i !== passt && !a.verbunden.includes(i));
      return { spiel: 'kabel', kabel, stecker: patzt && falsch >= 0 ? falsch : passt };
    }
    case 'socken': {
      if (!dran) return null;
      const da = a.socken.flatMap((s, i) => (s.weg ? [] : [i]));
      const passt = (i: number, j: number): boolean => i !== j && a.socken[i]!.farbe === a.socken[j]!.farbe && a.socken[i]!.muster === a.socken[j]!.muster;
      // Die einzelne Socke liegt oft vorn; nach ihrem Partner suchte er sonst bis zum Schluss.
      const eins = da.find((i) => da.some((j) => passt(i, j)));
      if (eins === undefined) return null;
      const zwei = da.find((i) => i !== eins && passt(i, eins) !== patzt) ?? da.find((i) => passt(i, eins))!;
      return { spiel: 'socken', a: eins, b: zwei };
    }
  }
}

// ---------------------------------------------------------------- Der Bot

export const botAlienMit = (staerke: Staerke): RegelteilFabrik<BotKontext> => () => {
  const st: AlienStaerke = ALIENS[staerke];
  const merker = new Map<number, Merker>();
  const neu = (k: BotKontext): Merker => ({
    gesehen: new Map(), gehoert: null, schont: new Map(), imGlas: new Set(), ziel: null, zielSeit: 0, griffUm: 0, streuung: { x: 0, z: 0 }, vorhalt: 1,
    druck: null, ruheBis: Math.max(k.zeit + st.reaktion[1], JAGD.anfang), warWeg: false, warIn: new Map(), suche: null, amGlasSeit: null, meidetBis: 0, spiel: null,
  });

  function spiele(k: BotKontext, sitz: number, m: Merker, p: Pflichtblick): void {
    const e = p.eigen, a = e?.aufgabe;
    if (!e || !a || e.fertig) return;
    const seit = e.seit;
    if (m.spiel?.seit !== seit) {
      const ansehen = inSpanne(MINISPIEL.ansehen, k.zufall());
      m.spiel = { seit, ab: seit + ansehen, dauer: inSpanne(st.minispiel, k.zufall()) - ansehen, nr: e.nr, winkel: 0, haelt: false, zuletzt: seit,
        patzerBei: k.zufall() < st.patzer ? Math.floor(k.zufall() * stand(a).von) : -1 };
    }
    const sp = m.spiel;
    if (k.zeit < sp.ab) return;
    // Der Fehler ist passiert, einmal reicht.
    if (e.sperre > 0) { sp.patzerBei = -1; sp.haelt = false; sp.zuletzt = Math.max(sp.zuletzt, k.zeit + e.sperre + MINISPIEL.schreck - 0.2); return; }
    const zug = zugFuer(a, sp, k.zeit, stand(a).getan === sp.patzerBei, () => k.zufall());
    if (!zug) return;
    k.handeln(sitz, { art: 'spiel', nr: ++sp.nr, zug });
    if (zug.spiel === 'kessel') sp.haelt = zug.haelt;
    sp.zuletzt = k.zeit;
  }

  // -------------------------------------------------------------- Merken und wählen

  function merke(k: BotKontext, m: Merker, s: Sicht): void {
    const { hand } = s.alien, raum = raumBei(hand.x, hand.z);
    if (raum) m.warIn.set(raum, k.zeit);
    for (const f of s.menschen) if (greifbar(f)) m.gesehen.set(f.id, { x: f.x, z: f.z, um: k.zeit });
    for (const e of s.ereignisse) if (e.art === 'geraeusch') m.gehoert = { x: e.x, z: e.z, um: k.zeit };
    for (const { id, lage } of s.stand) {
      if (lage === 'glas') m.imGlas.add(id); else if (m.imGlas.delete(id)) m.schont.set(id, k.zeit + JAGD.schonzeit);
      if (lage !== 'haus') m.gesehen.delete(id);
    }
    for (const [id, p] of m.gesehen) if (k.zeit - p.um > JAGD.gedaechtnis) m.gesehen.delete(id);
    if (m.gehoert && k.zeit - m.gehoert.um > JAGD.gehoert) m.gehoert = null;
    // Vor dem vollen Glas zu warten lohnt sich nicht und macht keinem Spaß.
    const voll = amVollenGlas(s, hand);
    if (!voll) m.amGlasSeit = null;
    else if ((m.amGlasSeit ??= k.zeit) < k.zeit - JAGD.bewachen) { m.meidetBis = k.zeit + JAGD.abstandDanach; m.amGlasSeit = k.zeit; m.suche = null; m.ziel = null; }
  }
  const amVollenGlas = (s: Sicht, p: Punkt): boolean => s.glaeser.some((g) => g.insassen.length > 0 && weit(g, p) < JAGD.glasnah);

  /** Wen es sich vornimmt: den Nächsten, und näher zählt, wer an einem Ausgang drückt oder jemanden befreit. */
  function waehle(k: BotKontext, m: Merker, s: Sicht): MenschSicht | null {
    let bester: MenschSicht | null = null, wert = Infinity;
    for (const f of s.menschen) {
      if (!greifbar(f) || (m.schont.get(f.id) ?? 0) > k.zeit || (k.zeit < m.meidetBis && amVollenGlas(s, f))) continue;
      const w = weit(f, s.alien.hand) - (f.zustand === 'drueckt' || f.zustand === 'befreit' ? JAGD.drueckt : 0)
        + (m.ziel !== f.id ? 0 : k.zeit - m.zielSeit > JAGD.geduld ? 5 : -1.5);
      if (w < wert) { wert = w; bester = f; }
    }
    return bester;
  }

  /** Niemand zu sehen. Wohin jetzt, und ob es dort klopft: Verschwundene zuerst, dann Geräusche, sonst der Reihe nach die Räume. */
  function suche(k: BotKontext, m: Merker, s: Sicht): { ort: Punkt; bis: number; klopft: boolean } {
    const { hand } = s.alien, raum = raumBei(hand.x, hand.z), zufall = (): number => k.zufall(), bis = (): number => k.zeit + inSpanne(JAGD.umsehen, zufall());
    const frei = (p: Punkt): boolean => k.zeit >= m.meidetBis || !amVollenGlas(s, p);
    const versteckBei = (p: Punkt, umkreis: number): Punkt | undefined => VERSTECKE.filter((v) => v.raum === raumBei(p.x, p.z) && weit(v, p) < umkreis).sort((a, b) => weit(a, p) - weit(b, p))[0];
    const letzter = [...m.gesehen.values()].filter(frei).sort((a, b) => b.um - a.um)[0];
    if (letzter) {
      m.gesehen.clear();
      const versteck = versteckBei(letzter, 3.2);
      return { ort: versteck ?? letzter, bis: bis(), klopft: versteck !== undefined && zufall() < JAGD.klopftSicher };
    }
    if (m.gehoert && frei(m.gehoert)) {
      const p = m.gehoert;
      m.gehoert = null;
      return { ort: imHaus(p), bis: bis(), klopft: false };
    }
    if (!m.warWeg) {
      const hier = VERSTECKE.filter((v) => v.raum === 'start'), v = hier[Math.floor(zufall() * hier.length)]!, klopft = zufall() < JAGD.klopftSicher;
      return { ort: klopft ? v : imHaus({ x: 6 + zufall() * 6 - 3, z: 13.5 + zufall() * 6 - 3 }), bis: bis(), klopft };
    }
    // Es hat sich hier umgesehen. Vielleicht noch an ein Versteck klopfen, dann weiter.
    if (raum && zufall() < JAGD.klopftVerdacht) {
      const hier = VERSTECKE.filter((v) => v.raum === raum && frei(v)), v = hier[Math.floor(zufall() * hier.length)];
      if (v) return { ort: v, bis: k.zeit + 1.4, klopft: true };
    }
    // Wo ein Ausgang ist, sieht es öfter nach; wo es lange nicht war, auch.
    let ziel: Raum = 'flur', wert = -Infinity;
    for (const r of RAUMNAMEN) {
      if (r === raum) continue;
      const ausgang = DURCHGAENGE.some((d) => d.hinaus && raumBei(d.a.x, d.a.z) === r && s.durchgaenge[d.nr]!.zustand !== 'zu');
      const w = Math.min(30, k.zeit - (m.warIn.get(r) ?? -10)) + (ausgang ? 8 : 0) + zufall() * 12 - weit(raummitte(r), hand) * 0.3;
      if (w > wert) { wert = w; ziel = r; }
    }
    const p = raummitte(ziel);
    return { ort: imHaus({ x: p.x + zufall() * 3 - 1.5, z: p.z + zufall() * 3 - 1.5 }), bis: bis() + weit(p, hand) / ALIEN.handTempo, klopft: false };
  }
  const imHaus = (p: Punkt): Punkt => ({ x: klemme(p.x, INNEN.x0 + 0.1, INNEN.x1 - 0.1), z: klemme(p.z, INNEN.z0 + 0.1, INNEN.z1 - 0.1) });

  // -------------------------------------------------------------- Ein Takt

  function jage(k: BotKontext, sitz: number, m: Merker, s: Sicht): void {
    const { alien } = s, { hand } = alien, zufall = (sp: Spanne): number => inSpanne(sp, k.zufall());
    const fuehre = (p: Punkt, greift: boolean): void => { k.handeln(sitz, { art: 'hand', x: p.x, z: p.z, greift }); };
    const lassLos = (): void => { m.druck = null; m.ziel = null; m.ruheBis = k.zeit + zufall(st.verschnaufen) * JAGD.atem[s.stand.length - 1]!; fuehre(hand, false); };

    if (alien.traegt) {
      const g = s.glaeser.reduce((a, b) => (weit(a, hand) <= weit(b, hand) ? a : b));
      if (weit(g, hand) < GLASMASS.radius * 0.6) lassLos(); else { m.druck = { ort: g, seit: k.zeit, holteAus: true }; fuehre(g, true); }
      return;
    }
    if (m.druck) {
      if (alien.anlauf) { m.druck.holteAus = true; fuehre(m.druck.ort, true); return; }
      // Ausgeholt und nichts in der Hand, oder sie kommt gar nicht hin: aufhören.
      if (m.druck.holteAus || k.zeit - m.druck.seit > 0.8) lassLos(); else fuehre(m.druck.ort, true);
      return;
    }
    if (alien.klopft) return;

    const eigen = alien.eigen ?? { griffPause: 0, klopfPause: 1 }, f = waehle(k, m, s);
    if (!f) {
      m.ziel = null;
      if (!m.suche || k.zeit >= m.suche.bis || (!m.suche.klopft && m.gehoert)) m.suche = suche(k, m, s);
      fuehre(m.suche.ort, false);
      if (m.suche.klopft && eigen.klopfPause === 0 && k.zeit >= m.ruheBis && weit(m.suche.ort, hand) < 0.4) {
        k.handeln(sitz, { art: 'klopfen' });
        // Danach schaut es noch hin, wer herauskommt.
        m.suche = { ort: m.suche.ort, bis: k.zeit + KLOPFEN.aufgescheucht, klopft: false };
      }
      return;
    }
    m.suche = null;
    if (m.ziel !== f.id) {
      const w = k.zufall() * 2 * Math.PI, r = Math.sqrt(k.zufall()) * st.streuung;
      m.ziel = f.id;
      m.zielSeit = k.zeit;
      m.griffUm = k.zeit + zufall(st.reaktion);
      m.streuung = { x: Math.cos(w) * r, z: Math.sin(w) * r };
      m.vorhalt = zufall(st.vorhalt);
    }
    const voraus = f.tempo * ALIEN.anlauf * m.vorhalt, daneben = Math.min(1, f.tempo / MENSCH.tempo + 0.3);
    const ort = imHaus({ x: f.x + Math.sin(f.winkel) * voraus + m.streuung.x * daneben, z: f.z + Math.cos(f.winkel) * voraus + m.streuung.z * daneben });
    const bereit = k.zeit >= m.griffUm && k.zeit >= m.ruheBis && eigen.griffPause === 0;
    if (bereit && weit(ort, hand) < 1.2) { m.druck = { ort, seit: k.zeit, holteAus: false }; fuehre(ort, true); } else fuehre(ort, false);
  }

  return {
    name: 'bot-alien',
    start(_k: BotKontext): void {},
    schritt(k: BotKontext, _dt: number): void {
      const sitze = k.botSitze('alien');
      for (const sitz of merker.keys()) if (!sitze.includes(sitz)) merker.delete(sitz);
      for (const sitz of sitze) {
        if ((k.takt + sitz) % BLICK.alien !== 0) continue;
        let m = merker.get(sitz);
        if (!m) merker.set(sitz, m = neu(k));
        const s = k.sichtFuer(sitz), p = pflichtVon(s.alien);
        if (p && p.stufe !== 'ruf') {
          // Es ist nicht da. Danach fängt es von vorn an zu suchen, im Startraum.
          m.warWeg = true;
          m.druck = null; m.ziel = null; m.suche = null; m.gehoert = null;
          m.gesehen.clear();
          m.ruheBis = k.zeit + st.reaktion[1];
          if (p.stufe === 'weg') spiele(k, sitz, m, p);
          continue;
        }
        merke(k, m, s);
        jage(k, sitz, m, s);
      }
    },
    handeln: () => false,
    sicht: () => null,
  };
};
export const botAlien = botAlienMit('mittel');
