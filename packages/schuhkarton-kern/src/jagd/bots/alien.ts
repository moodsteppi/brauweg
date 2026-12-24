/**
 * Der Bot für das Alien.
 *
 * Er sieht k.sichtFuer(sitz) für den Sitz aus k.botSitze('alien'), also keine Verdeckten und keine Taschen, und handelt mit
 *   k.handeln(sitz, aktion): 'hand' führt und greift, dazu 'klopfen', 'schuetteln' und die Züge der Minispiele.
 *
 * Er weiß nur, was er gesehen hat. Wer unter einer Pappe verschwindet oder wer sich bewegt, während es weg war, steht für ihn
 *   dort, wo er zuletzt war (Merker.gesehen), und das wird nach JAGD.gedaechtnis Sekunden wertlos. Ein Umweg über
 *   BotKontext.sichtFuer eines Menschen wirft (runde.ts).
 *
 * Fair bleibt er durch Zahlen, die sich in der Runde nicht ändern: Reaktion, Streuung und Atempause je Griff, eine Schonzeit für
 *   Befreite und eine Grenze fürs Bewachen des Glases. Zahlen: bots/werte.ts.
 */
import { BAUMASS, GLASMASS, HANDSTART, INNEN, KLAPPEN, RAND, istVerdeckt, klemme } from '../arena.js';
import type { Aktion, BauwerkSicht, BotKontext, MenschId, MenschSicht, Punkt, Punkt3, RegelteilFabrik, Sicht } from '../typen.js';
import { ALIEN, BAUWERK, DT, MENSCH } from '../werte.js';
import { HINAUS, inSpanne, netz, pflichtVon, weit, type Pflichtblick, type Spielblick } from './gemeinsam.js';
import { ALIENS, BLICK, JAGD, MINISPIEL, type AlienStaerke, type Spanne, type Staerke } from './werte.js';

type Ziel = { art: 'mensch'; id: MenschId } | { art: 'bauwerk'; id: number };
interface Spielstand { seit: number; ab: number; dauer: number; nr: number; patzerBei: number; winkel: number; haelt: boolean; zuletzt: number }
interface Merker {
  gesehen: Map<MenschId, Punkt3 & { um: number }>;
  /** Bis dahin lässt es ihn in Ruhe; gesetzt, wenn er aus dem Glas kommt. */
  schont: Map<MenschId, number>;
  imGlas: Set<MenschId>;
  ziel: Ziel | null;
  zielSeit: number;
  /** Ab hier hat es sich entschlossen; gedrückt wird nach der Reaktion. */
  griffUm: number;
  streuung: Punkt;
  vorhalt: number;
  /** Der Finger ist unten: hier, seit wann, und ob die Hand schon ausgeholt hat. */
  druck: { ort: Punkt; seit: number; holteAus: boolean } | null;
  ruheBis: number;
  niemandSeit: number;
  streife: { ort: Punkt; bis: number } | null;
  /** So lange hängt es schon am vollen Glas, und bis wann es davon wegbleibt. */
  amGlasSeit: number | null;
  meidetBis: number;
  spiel: Spielstand | null;
}

/** Führt dieses Bauwerk auf den Rand? Das sieht jeder, der die Höhe sieht. */
const fuehrtHinaus = (b: BauwerkSicht): boolean => (HINAUS as readonly string[]).includes(b.art) && (b.art === 'sprungfeder' ? b.ort.y === 5 : b.ort.y + b.ort.hoehe > RAND.y - 0.1);
const greifbar = (f: MenschSicht): boolean => f.imGlas === null && !f.blinkt && f.zustand !== 'zappelt' && f.zustand !== 'im_glas';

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
    gesehen: new Map(), schont: new Map(), imGlas: new Set(), ziel: null, zielSeit: 0, griffUm: 0, streuung: { x: 0, z: 0 }, vorhalt: 1, druck: null,
    ruheBis: Math.max(k.zeit + st.reaktion[1], JAGD.anfang), niemandSeit: k.zeit, streife: null, amGlasSeit: null, meidetBis: 0, spiel: null,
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
    for (const f of s.menschen) if (greifbar(f)) m.gesehen.set(f.id, { x: f.x, y: f.y, z: f.z, um: k.zeit });
    for (const { id, lage } of s.stand) {
      if (lage === 'glas') m.imGlas.add(id); else if (m.imGlas.delete(id)) m.schont.set(id, k.zeit + JAGD.schonzeit);
      if (lage !== 'arena') m.gesehen.delete(id);
    }
    for (const [id, p] of m.gesehen) if (k.zeit - p.um > JAGD.gedaechtnis) m.gesehen.delete(id);
    // Vor dem vollen Glas zu warten lohnt sich nicht und macht keinem Spaß.
    const { hand } = s.alien, voll = s.glaeser.some((g) => g.insassen.length > 0 && weit(g, hand) < JAGD.glasnah);
    if (!voll) m.amGlasSeit = null;
    else if ((m.amGlasSeit ??= k.zeit) < k.zeit - JAGD.bewachen) { m.meidetBis = k.zeit + JAGD.abstandDanach; m.amGlasSeit = k.zeit; m.streife = null; m.ziel = null; }
  }
  const amVollenGlas = (s: Sicht, p: Punkt): boolean => s.glaeser.some((g) => g.insassen.length > 0 && weit(g, p) < JAGD.glasnah);

  /** Wie weit die Baustelle ist, an der er steht, 0 bis 1. Wer daran baut, sagt die Sicht dem Alien nicht, also zählt die Nähe. */
  const bauBei = (s: Sicht, f: MenschSicht): number => Math.max(0, ...s.baustellen.filter((b) => Math.abs(b.ort.y - f.y) < 1 && weit(b.ort, f) < JAGD.amBau).map((b) => {
    const summe = (zahl: object): number => Object.values(zahl).reduce((a: number, n: number) => a + n, 0);
    return (summe(b.drin) / summe(BAUWERK[b.art].teile) + b.fortschritt) / 2;
  }));

  /** Wen oder was es sich vornimmt: das Nächste, und näher zählt, wer hoch oben ist oder baut, am meisten der mit dem weitesten Bau. */
  function waehle(k: BotKontext, m: Merker, s: Sicht): Ziel | null {
    let beste: Ziel | null = null, wert = 14;
    const { hand } = s.alien, meidet = k.zeit < m.meidetBis;
    const nimm = (z: Ziel, w: number): void => {
      if (m.ziel && z.art === m.ziel.art && z.id === m.ziel.id) w += k.zeit - m.zielSeit > JAGD.geduld ? 5 : -1.5;
      if (w < wert) { wert = w; beste = z; }
    };
    for (const f of s.menschen) {
      if (!greifbar(f) || (m.schont.get(f.id) ?? 0) > k.zeit || (meidet && amVollenGlas(s, f))) continue;
      const arbeitet = f.zustand === 'baut' || f.zustand === 'befreit' || f.zustand === 'steigt_aus';
      nimm({ art: 'mensch', id: f.id }, weit(f, hand) - (JAGD.naeherJeEbene * f.y) / 2.5 - (arbeitet ? JAGD.baut : 0) - JAGD.weiterBau * bauBei(s, f) - (f.y >= RAND.y ? JAGD.aufRand : 0));
    }
    for (const b of s.bauwerke) {
      const oben = { x: b.ort.x, y: b.ort.y + b.hub, z: b.ort.z };
      if (!(fuehrtHinaus(b) || b.art === 'blinklampe') || istVerdeckt(oben.x, oben.y, oben.z)) continue;
      nimm({ art: 'bauwerk', id: b.id }, weit(b.ort, hand) - (fuehrtHinaus(b) ? JAGD.bauwerk : 0));
    }
    return beste;
  }

  /** Kein Ziel in Sicht: nachsehen, wo zuletzt jemand war, wo es Nachschub gibt, wo gebaut wird, oder irgendwo. */
  function streife(k: BotKontext, m: Merker, s: Sicht): Punkt {
    if (m.streife && k.zeit < m.streife.bis) return m.streife.ort;
    const orte: Punkt[] = [...m.gesehen.values()];
    for (const b of s.baustellen) orte.push(b.ort);
    for (const x of s.nachschub.klappen) if (x.zustand !== 'zu') orte.push(KLAPPEN[x.nr]!);
    const n = netz().knoten;
    while (orte.length < 4) orte.push(n[Math.floor(k.zufall() * n.length)]!);
    const gut = k.zeit < m.meidetBis ? orte.filter((o) => !amVollenGlas(s, o)) : orte;
    const ort = gut[Math.floor(k.zufall() * gut.length)] ?? HANDSTART;
    // Nicht genau über der Stelle: Es sucht ja, und ein Schatten, der immer trifft, sähe nach Hellsehen aus.
    m.streife = { ort: imKarton({ x: ort.x + k.zufall() * 2 - 1, z: ort.z + k.zufall() * 2 - 1 }), bis: k.zeit + inSpanne(JAGD.streife, k.zufall()) };
    return m.streife.ort;
  }
  const imKarton = (p: Punkt): Punkt => ({ x: klemme(p.x, INNEN.x0 + 0.1, INNEN.x1 - 0.1), z: klemme(p.z, INNEN.z0 + 0.1, INNEN.z1 - 0.1) });

  // -------------------------------------------------------------- Ein Takt

  function jage(k: BotKontext, sitz: number, m: Merker, s: Sicht): void {
    const { alien } = s, { hand } = alien, zufall = (sp: Spanne): number => inSpanne(sp, k.zufall());
    const fuehre = (p: Punkt, greift: boolean): void => { k.handeln(sitz, { art: 'hand', x: p.x, z: p.z, greift }); };
    const lassLos = (): void => { m.druck = null; m.ziel = null; m.ruheBis = k.zeit + zufall(st.verschnaufen) * JAGD.atem[s.stand.length - 1]!; fuehre(hand, false); };

    if (alien.geblendet) { m.druck = null; m.ziel = null; m.ruheBis = k.zeit + zufall(st.reaktion); fuehre(hand, false); return; }
    if (alien.traegt?.art === 'mensch') {
      const g = s.glaeser.reduce((a, b) => (weit(a, hand) <= weit(b, hand) ? a : b));
      if (weit(g, hand) < GLASMASS.radius * 0.6) lassLos(); else { m.druck = { ort: g, seit: k.zeit, holteAus: true }; fuehre(g, true); }
      return;
    }
    if (alien.traegt) { lassLos(); return; }
    if (alien.reisst) { m.druck = { ort: hand, seit: k.zeit, holteAus: true }; fuehre(hand, true); return; }
    if (m.druck) {
      if (alien.anlauf) { m.druck.holteAus = true; fuehre(m.druck.ort, true); return; }
      // Ausgeholt und nichts in der Hand, oder sie kommt gar nicht hin: aufhören.
      if (m.druck.holteAus || k.zeit - m.druck.seit > 0.8) lassLos(); else fuehre(m.druck.ort, true);
      return;
    }

    const eigen = alien.eigen ?? { griffPause: 0, klopfPause: 1, schuettelPause: 1 }, je = DT * BLICK.alien;
    const oben = s.menschen.filter((f) => greifbar(f) && (f.klettertAn !== null || f.y >= 5)).length;
    if (eigen.schuettelPause === 0 && oben >= JAGD.schuetteltAb && k.zufall() < JAGD.schuetteltOft * je && k.handeln(sitz, { art: 'schuetteln' })) return;

    const vorher = m.ziel, ziel = (m.ziel = waehle(k, m, s));
    if (ziel && (vorher?.art !== ziel.art || vorher.id !== ziel.id)) {
      const w = k.zufall() * 2 * Math.PI, r = Math.sqrt(k.zufall()) * st.streuung;
      m.zielSeit = k.zeit;
      m.griffUm = k.zeit + zufall(st.reaktion);
      m.streuung = { x: Math.cos(w) * r, z: Math.sin(w) * r };
      m.vorhalt = zufall(st.vorhalt);
    }
    if (!ziel) {
      // Unter der Pappe ist jemand verschwunden: draufklopfen, wo er zuletzt war.
      const letzter = [...m.gesehen.values()].sort((a, b) => b.um - a.um)[0];
      if (letzter && k.zeit - m.niemandSeit > JAGD.klopftNach && eigen.klopfPause === 0 && k.zeit >= m.ruheBis) {
        fuehre(letzter, false);
        if (weit(letzter, hand) < 0.5 && k.zufall() < JAGD.klopftOft * je * 4) k.handeln(sitz, { art: 'klopfen' });
        return;
      }
      fuehre(streife(k, m, s), false);
      return;
    }
    m.niemandSeit = k.zeit;
    m.streife = null;
    let ort: Punkt;
    if (ziel.art === 'mensch') {
      const f = s.menschen.find((x) => x.id === ziel.id)!, voraus = f.klettertAn !== null ? 0 : f.tempo * ALIEN.anlauf * m.vorhalt;
      ort = { x: f.x + Math.sin(f.winkel) * voraus + m.streuung.x * Math.min(1, f.tempo / MENSCH.tempo + 0.3), z: f.z + Math.cos(f.winkel) * voraus + m.streuung.z * Math.min(1, f.tempo / MENSCH.tempo + 0.3) };
    } else {
      const b = s.bauwerke.find((x) => x.id === ziel.id)!;
      ort = { x: b.ort.x, z: b.ort.z };
      if (BAUMASS[b.art].hoch > 0 && b.art !== 'ballonkorb') ort = { x: ort.x + (b.ort.viertel % 2 ? (b.ort.viertel === 1 ? -0.2 : 0.2) : 0), z: ort.z + (b.ort.viertel % 2 ? 0 : b.ort.viertel === 0 ? -0.2 : 0.2) };
    }
    ort = imKarton(ort);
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
          // Es ist nicht da. Was es sich gemerkt hat, bleibt stehen, wie es war; neu dazu kommt nichts.
          m.druck = null; m.ziel = null; m.streife = null;
          // Solange es weg ist, altert das Gemerkte nicht: Es sucht danach dort, wo vorher jemand war.
          for (const x of m.gesehen.values()) x.um += DT * BLICK.alien;
          m.ruheBis = k.zeit + st.reaktion[1];
          m.niemandSeit = k.zeit;
          if (p.stufe === 'weg') spiele(k, sitz, m, p); else k.handeln(sitz, { art: 'hand', x: s.alien.hand.x, z: s.alien.hand.z, greift: false });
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
