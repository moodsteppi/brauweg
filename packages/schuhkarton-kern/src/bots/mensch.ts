/**
 * Bot für die Menschen. Spielt jeden Menschensitz, den gerade niemand besetzt.
 *
 * Bekommt nur einen BotKontext: k.botSitze('mensch'), k.sichtFuer(sitz) und k.handeln(sitz, aktion). Der Bot
 * sieht also genau das, was ein Gerät auf seinem Platz sähe, und drückt dieselben Knöpfe. Die Welt gibt es hier
 * absichtlich nicht; ob ein Druck gewirkt hat, liest er wie ein Spieler an der nächsten Sicht ab.
 *
 * So entscheidet er, bei jedem Blick (vier- bis fünfmal je Sekunde) von oben nach unten:
 *  1. Hängt er in der Hand, zappelt er. Ist er auf dem Tisch, rennt er mit Haken zur Kante.
 *  2. Kommt die Hand (oder nachts die Lampe), schlüpft er ins nächste Versteck oder läuft weg, nach einer Schrecksekunde.
 *  3. Er stimmt über die Wünsche ab: am liebsten für das, was noch Material für einen Weg bringt.
 *  4. Sonst hat er EIN Vorhaben. vorschlaege() sammelt, was die Lage hergibt, bewertet mit NUTZEN; das beste gewinnt und
 *     bleibt, bis es fertig ist, scheitert oder etwas deutlich Besseres kommt.
 *
 * Laufen ohne `folge`: Die Richtung gilt, bis eine neue kommt. Die Sitze können in der Runde wechseln; Gemerktes liegt
 * je Sitz in einem Kopf und beginnt leer, was die Figur gerade tut (trägt, zieht, versteckt), steht in der Sicht.
 */
import { DECKUNG, TISCH, beruehrt, grundflaeche, hausGrenzen, innenwaende, klemme, streckeTrifft, ueberlappen, umfeldFuer, zimmerBei } from '../haus.js';
import type {
  Aktion, BotKontext, Material, MenschId, MenschSicht, MoebelSicht, Phase, Punkt, Rechteck, RegelteilFabrik, Sicht, Teilsicht,
  Tunnel, WunschArt, Zeichen,
} from '../typen.js';
import { MENSCH, MOEBEL, PAKET_WEG, TISCHFLUCHT, TUNNEL, TUNNEL_WEG, TURM, WUENSCHE } from '../werte.js';
import { eins, laufweg, weit, zwischen } from './gemeinsam.js';
import { HAND, MENSCH_BOT as B, NUTZEN as N } from './werte.js';

type Vorhaben =
  | { art: 'hinaus'; tunnel: number }
  | { art: 'klettern' | 'seilAnbringen'; moebel: number }
  | { art: 'stapeln'; moebel: number; auf: number }
  | { art: 'vorrat'; moebel: number; zu: number }
  | { art: 'schieben'; moebel: number; um: Punkt }
  | { art: 'kiste' | 'naheKiste'; moebel: number }
  | { art: 'graben'; ort: Punkt; moebel: number | null }
  | { art: 'material'; moebel: number; was: Material }
  | { art: 'fernseher' | 'ausruhen'; moebel: number }
  | { art: 'helfen'; moebel: number; wem: MenschId }
  | { art: 'ruf'; wem: MenschId }
  | { art: 'schlendern'; ort: Punkt };

/** Was ein Bot sich merkt. Alles andere liest er jedes Mal neu aus der Sicht. */
interface Kopf {
  blickUm: number;
  druckAb: number;
  pauseBis: number;
  phase: Phase | null;
  tat: { v: Vorhaben; name: string; wert: number; seit: number; druecke: number; angekommen: number; griff: Punkt | null } | null;
  /** Worauf er gerade Lust hat; je Phase neu, sonst wollten alle immer dasselbe. */
  laune: Map<string, number>;
  gesperrt: Map<string, number>;
  richtung: Punkt;
  haelt: boolean;
  gefahrAb: number | null;
  ruheBis: number;
  schluepft: boolean | null;
  fest: { x: number; z: number; um: number; mal: number };
  ausweichen: { bis: number; hin: Punkt } | null;
  umweg: { bis: number; ort: Punkt } | null;
  wunschUm: number;
  /** Hängt er in der Hand, seit er zuletzt hinsah? */
  haengt: boolean;
  grabpause: boolean;
  /** So laut darf es heute Nacht werden, bevor er aussetzt. */
  grabLaut: number;
  kisteVorlauf: number;
  kisteNachts: boolean;
  kisteMut: boolean;
  stampfAb: number | null;
  zeichenAb: number;
  ruf: { wem: MenschId; bis: number } | null;
  haken: { bis: number; seite: number; kante: Punkt | null };
}

const neuerKopf = (k: BotKontext): Kopf => ({
  blickUm: k.zeit + zwischen(k, HAND.reaktion), druckAb: 0, pauseBis: 0, phase: null, tat: null, laune: new Map(), gesperrt: new Map(),
  richtung: { x: 0, z: 0 }, haelt: false, gefahrAb: null, ruheBis: 0, schluepft: null, fest: { x: 0, z: 0, um: 0, mal: 0 },
  ausweichen: null, umweg: null, wunschUm: 0, haengt: false, grabpause: false, grabLaut: B.graben.laut[0], kisteVorlauf: 0, kisteNachts: false, kisteMut: false, stampfAb: null, zeichenAb: 0, ruf: null,
  haken: { bis: 0, seite: 1, kante: null },
});

// ---------------------------------------------------------------- Was in der Sicht steht

const rand = (p: Punkt, r: Rechteck): number =>
  Math.hypot(Math.max(0, Math.abs(p.x - r.x) - r.b / 2), Math.max(0, Math.abs(p.z - r.z) - r.t / 2));
const nah = (r: Rechteck, p: Punkt): Punkt => ({ x: klemme(p.x, r.x - r.b / 2, r.x + r.b / 2), z: klemme(p.z, r.z - r.t / 2, r.z + r.t / 2) });
const moebelMit = (s: Sicht, id: number | null | undefined): MoebelSicht | undefined => s.moebel.find((m) => m.id === id);
const material = (f: MenschSicht): readonly Material[] => f.geheim?.material ?? [];
const werkzeug = (f: MenschSicht): boolean => material(f).includes('loeffel') || material(f).includes('feder');
const liegtFrei = (s: Sicht, m: MoebelSicht): boolean =>
  m.getragenVon === null && !m.inDerHand && m.auf === null && m.y < 0.05 && !s.moebel.some((o) => o.auf === m.id)
  && !s.menschen.some((f) => f.zieht === m.id);
/** Sieht das Alien gerade nicht dorthin? */
const unbeobachtet = (s: Sicht, p: Punkt): boolean =>
  !s.alien.wach || s.alien.schautWeg || weit(s.alien.blick, p) > s.alien.scharfRadius + 0.5;
const feld = (s: Sicht, teil: string, name: string): unknown => (s.teile[teil] as Record<string, unknown> | undefined)?.[name];

/** Von wo aus der Knopf dieses Rechteck erreicht: nah genug und keine Zwischenwand dazwischen. */
const erreichbar = (s: Sicht, r: Rechteck, weite: number = B.greifweite) => {
  const waende = innenwaende(s.zimmer);
  return (p: Punkt): boolean => rand(p, r) <= weite && !waende.some((w) => streckeTrifft(p, nah(r, p), w));
};

// ---------------------------------------------------------------- Der Turm

interface Turmplan { unten: MoebelSicht; /** Steht schon an der Wand, oder dorthin muss es noch. */ um: Punkt | null; teile: MoebelSicht[] }

/** Welche Möbel zu einem Turm taugen: unten etwas Breites an einer Wand, darauf zwei kleine. */
function turmplan(s: Sicht, ich: MenschSicht): Turmplan | null {
  const { turm } = s.wege, g = hausGrenzen(s.zimmer);
  const teile = s.moebel.filter((m) => MOEBEL[m.art].stufe && MOEBEL[m.art].gewicht === 'klein' && !m.inDerHand && m.auf === null && !turm?.stufen.includes(m.id));
  if (turm?.stufen.length) {
    const unten = moebelMit(s, turm.stufen[0]);
    return unten ? { unten, um: null, teile } : null;
  }
  if (teile.length < TURM.stufen - 1) return null;
  let bester: Turmplan | null = null, kosten = Infinity;
  for (const m of s.moebel) {
    // Die Kiste wird abgeholt, und Kleines wird oben gebraucht.
    if (!MOEBEL[m.art].stufe || MOEBEL[m.art].gewicht === 'klein' || m.art === 'kiste') continue;
    // Was er selbst gerade schiebt, bleibt sein Plan; sonst ließe er es nach jedem Griff wieder los.
    const meins = ich.zieht === m.id;
    if (!meins && !liegtFrei(s, m)) continue;
    const r = grundflaeche(m);
    const wege: Punkt[] = [{ x: 0, z: g.z1 - r.z - r.t / 2 }, { x: -(r.x - r.b / 2 - g.x0), z: 0 }];
    // Solange das Haus noch wächst, ist rechts keine Außenwand von Dauer.
    if (s.zimmer === 3) wege.push({ x: g.x1 - r.x - r.b / 2, z: 0 });
    for (const w of wege) {
      const luft = Math.abs(w.x + w.z);
      const fertig = luft <= TURM.wandAbstand;
      if (!fertig && MOEBEL[m.art].gewicht === 'schwer') continue;
      const f = fertig ? 0 : (luft - B.turm.luft) / luft;
      const um = { x: r.x + w.x * f, z: r.z + w.z * f };
      const bahn = { x: (r.x + um.x) / 2, z: (r.z + um.z) / 2, b: r.b + Math.abs(um.x - r.x), t: r.t + Math.abs(um.z - r.z) };
      if (!fertig && umfeldFuer('haus', s.zimmer, s.moebel, m.id).hindernisse.some((h) => ueberlappen(bahn, h))) continue;
      const preis = (fertig ? 0 : 3 + 3 * luft) + teile.reduce((summe, t) => summe + weit(t, um), 0) + 0.3 * weit(ich, r) - (meins ? 100 : 0);
      if (preis < kosten) { kosten = preis; bester = { unten: m, um: fertig ? null : um, teile }; }
    }
  }
  return bester;
}

// ---------------------------------------------------------------- Vorhaben sammeln

const nameVon = (v: Vorhaben): string =>
  v.art === 'schlendern' || v.art === 'graben' ? v.art : `${v.art}:${'moebel' in v ? v.moebel : 'tunnel' in v ? v.tunnel : v.wem}`;

function vorschlaege(k: BotKontext, s: Sicht, ich: MenschSicht, kopf: Kopf): { v: Vorhaben; wert: number }[] {
  const liste: { v: Vorhaben; wert: number }[] = [];
  const andere = s.menschen.filter((f) => f.id !== ich.id && f.ort === 'haus');
  const dazu = (v: Vorhaben, grund: number, ort: Punkt, geteilt = false): void => {
    const name = nameVon(v);
    if ((kopf.gesperrt.get(name) ?? 0) > k.zeit) return;
    let laune = kopf.laune.get(name);
    if (laune === undefined) kopf.laune.set(name, (laune = k.zufall() * N.laune));
    const naeher = !geteilt && andere.some((f) => weit(f, ort) < weit(ich, ort) - 0.5);
    liste.push({ v, wert: grund + laune - N.weg * weit(ich, ort) - (naeher ? N.andererNaeher : 0) });
  };
  const nacht = s.uhr.phase === 'nacht', { turm, tunnel, paket } = s.wege;
  const eilt = s.uhr.tag === 4 && s.uhr.rest < B.letzteChance;
  const leer = ich.traegt === null, traegt = moebelMit(s, ich.traegt);

  // Fertige Wege zuerst.
  for (const t of tunnel) if (t.fertig && !t.zu && leer) dazu({ art: 'hinaus', tunnel: t.id }, N.hinaus, t, true);
  const unten = moebelMit(s, turm?.stufen[0]);
  if (turm?.fertig && unten && leer) dazu({ art: 'klettern', moebel: unten.id }, N.klettern, unten, true);
  else if (unten && turm!.stufen.length === TURM.stufen && leer && material(ich).includes('seil')) {
    dazu({ art: 'seilAnbringen', moebel: unten.id }, N.seilAnbringen, unten, true);
  }

  // Der Turm: unten schieben, Kleines bereitstellen, und erst wenn das Alien schläft (oder die Zeit drängt) stapeln.
  const seil = s.menschen.some((f) => f.ort === 'haus' && material(f).includes('seil'));
  const decke = s.moebel.find((m) => m.art === 'decke' && m.getragenVon === null && !m.inDerHand && !s.moebel.some((o) => o.verdecktVon === m.id));
  const plan = turmplan(s, ich);
  if (plan && (turm?.stufen.length ?? 0) < TURM.stufen) {
    const jetzt = nacht || s.uhr.tag === 4 || (turm?.stufen.length ?? 0) > 0;
    if (plan.um) {
      if (leer && !nacht) dazu({ art: 'schieben', moebel: plan.unten.id, um: plan.um }, N.schieben + (seil ? N.laune : 0), plan.unten);
    } else {
      const ziel = grundflaeche(plan.unten);
      for (const m of traegt ? plan.teile.filter((t) => t.id === ich.traegt) : plan.teile) {
        if (!traegt && !liegtFrei(s, m)) continue;
        if (seil && jetzt) dazu({ art: 'stapeln', moebel: m.id, auf: plan.unten.id }, N.stapeln, m);
        else if (traegt ? true : rand(m, ziel) > B.turm.ablage + 1) dazu({ art: 'vorrat', moebel: m.id, zu: plan.unten.id }, N.vorrat, m);
      }
    }
  }
  if (!leer) return liste;

  // Die Kiste geht am Morgen hinaus. Hinein im letzten Augenblick, wenn niemand mehr schüttelt, oder schon nachts.
  const kiste = moebelMit(s, paket.kiste);
  if (kiste && paket.insasse === null && liegtFrei(s, kiste)) {
    const bis = paket.abholungUm - s.zeit;
    if ((bis < PAKET_WEG.schuettelSperre - kopf.kisteVorlauf && (eilt || kopf.kisteMut || unbeobachtet(s, kiste))) || (nacht && kopf.kisteNachts && s.uhr.rest < B.kiste.naehe)) dazu({ art: 'kiste', moebel: kiste.id }, N.kiste, kiste);
    else if (bis < B.kiste.naehe) dazu({ art: 'naheKiste', moebel: kiste.id }, N.naheKiste, kiste);
  }

  // Graben geht nur nachts und nur mit Werkzeug.
  if (nacht && werkzeug(ich)) {
    const heute = (feld(s, 'tunnel', 'heuteNoch') as number[] | undefined) ?? [];
    const offen = tunnel.filter((t, i) => !t.zu && !t.fertig && (heute[i] ?? 0) > B.graben.ende);
    for (const t of offen) dazu({ art: 'graben', ort: t, moebel: t.verdecktVon }, N.graben, t, true);
    // Nur einer: Zwei halbe Löcher bringen niemanden hinaus.
    if (!tunnel.some((t) => !t.zu)) {
      for (const m of s.moebel) {
        if ((m.art !== 'bett' && m.art !== 'teppich') || !liegtFrei(s, m)) continue;
        const r = grundflaeche(m), e = 2 * TUNNEL_WEG.einrueckung, ort = nah({ ...r, b: r.b - e, t: r.t - e }, ich);
        if (!tunnel.some((t) => weit(t, ort) < TUNNEL.reichweite)) dazu({ art: 'graben', ort, moebel: m.id }, N.graben - N.laune, ort, true);
      }
    }
  }

  // Jemand zieht an etwas Schwerem und kommt nicht vom Fleck.
  const knopf = feld(s, 'handeln-mensch', 'knopf') as Record<string, { hilfe?: boolean }> | undefined;
  for (const f of andere) if (f.zieht !== null && knopf?.[f.id]?.hilfe) dazu({ art: 'helfen', moebel: f.zieht, wem: f.id }, N.helfen, f);

  // Material für einen Weg, den noch niemand hat.
  if (!werkzeug(ich)) {
    for (const m of s.moebel) {
      const was = (['feder', 'loeffel'] as const).find((w) => m.material?.includes(w));
      if (was && liegtFrei(s, m)) dazu({ art: 'material', moebel: m.id, was }, N.material, m);
    }
  }
  if (decke && !seil) dazu({ art: 'material', moebel: decke.id, was: 'seil' }, N.material, decke);

  if (nacht) {
    // Der Ton überdeckt das Graben, aber nur im selben Zimmer.
    const loch = tunnel.find((t) => !t.zu && !t.fertig) ?? s.moebel.find((m) => m.art === 'bett');
    const tv = s.moebel.find((m) => m.art === 'fernseher' && !m.an && liegtFrei(s, m) && loch && zimmerBei(m.x) === zimmerBei(loch.x));
    if (tv && s.menschen.some(werkzeug)) dazu({ art: 'fernseher', moebel: tv.id }, N.fernseher + (werkzeug(ich) ? 0 : N.laune), tv);
  } else {
    const sofa = s.moebel.find((m) => m.art === 'sofa' && !m.material?.length && liegtFrei(s, m));
    if (sofa) dazu({ art: 'ausruhen', moebel: sofa.id }, N.nutzen, sofa);
  }
  if (kopf.ruf && kopf.ruf.bis > k.zeit) {
    const wer = andere.find((f) => f.id === kopf.ruf!.wem);
    if (wer) dazu({ art: 'ruf', wem: wer.id }, N.ruf, wer, true);
  }

  if (!eilt || liste.length === 0) {
    const zimmer = k.zufall() < B.schlendern.zimmerwechsel ? 1 + Math.floor(k.zufall() * s.zimmer) : zimmerBei(ich.x);
    const g = hausGrenzen(1), r = 2 * MENSCH.radius;
    dazu({ art: 'schlendern', ort: { x: (zimmer - 1) * g.x1 + r + k.zufall() * (g.x1 - 2 * r), z: r + k.zufall() * (g.z1 - 2 * r) } }, N.schlendern, ich, true);
  }
  return liste;
}

// ---------------------------------------------------------------- Der Bot

export const botMensch: RegelteilFabrik<BotKontext> = () => {
  const koepfe = new Map<number, Kopf>();

  function blick(k: BotKontext, sitz: number, kopf: Kopf): void {
    const s = k.sichtFuer(sitz), ich = s.menschen.find((f) => f.id === s.ich.mensch);
    if (!ich || ich.ort === 'frei' || s.ergebnis) return;

    // ---- Eingaben: nie schneller als eine Hand
    const lauf = (x: number, z: number): void => {
      if (Math.hypot(x - kopf.richtung.x, z - kopf.richtung.z) < 0.02) return;
      kopf.richtung = { x, z };
      k.handeln(sitz, { art: 'laufen', x, z });
    };
    const steh = (): void => lauf(0, 0);
    const drueck = (aktion: Aktion): boolean => {
      if (k.zeit < kopf.druckAb) return false;
      kopf.druckAb = k.zeit + zwischen(k, aktion.art === 'zappeln' ? B.zappeln : HAND.druck);
      if (kopf.tat) kopf.tat.druecke++;
      k.handeln(sitz, aktion);
      return true;
    };
    const lass = (): void => {
      if (!kopf.haelt) return;
      kopf.haelt = false;
      k.handeln(sitz, { art: 'halten', an: false });
    };
    const halte = (ziel?: number): void => {
      if (!kopf.haelt && drueck({ art: 'halten', an: true, ...(ziel === undefined ? {} : { ziel }) })) kopf.haelt = true;
    };
    const zeige = (zeichen: Zeichen, sicher = false): void => {
      if (k.zeit < kopf.zeichenAb) return;
      kopf.zeichenAb = k.zeit + (sicher ? B.zeichen.still : B.zeichen.pause);
      if (sicher || k.zufall() < B.zeichen.anteil) k.handeln(sitz, { art: 'zeichen', zeichen });
    };
    const fertig = (sperre = 0): void => {
      lass();
      steh();
      // Schlendern nie: Der nächste Ort ist ohnehin ein anderer, und ohne es stünde er reglos da.
      if (kopf.tat && sperre && kopf.tat.v.art !== 'schlendern') kopf.gesperrt.set(kopf.tat.name, k.zeit + sperre);
      kopf.tat = null;
      kopf.pauseBis = k.zeit + zwischen(k, s.uhr.phase === 'nacht' ? B.pauseNachts : B.pause);
    };

    const nacht = s.uhr.phase === 'nacht';
    const tempo = ich.ort === 'tisch' ? MENSCH.tempoTisch : ich.traegt !== null ? MENSCH.tempoTragen : MENSCH.tempo;
    const auslenkung = nacht && ich.ort === 'haus' && ich.zieht === null ? Math.min(1, B.schleichen / tempo) : 1;
    const richtung = (hin: Punkt, sanft = false): void => {
      const d = weit(ich, hin);
      if (d < 0.03) return steh();
      // Kurz vor dem Ziel nimmt der Daumen Tempo weg, sonst schösse er zwischen zwei Blicken darüber hinaus.
      const f = Math.min(auslenkung, sanft ? Math.max(0.2, d / (tempo * HAND.denken[1])) : 1);
      lauf(((hin.x - ich.x) / d) * f, ((hin.z - ich.z) / d) * f);
    };

    /** Geht zu einem Ort. true: Dort angekommen und steht. */
    const geh = (ziel: Punkt, da: (p: Punkt) => boolean): boolean => {
      if (da(ich)) { kopf.umweg = null; kopf.fest = { x: ich.x, z: ich.z, um: k.zeit, mal: 0 }; steh(); return true; }
      if (kopf.ausweichen) {
        if (k.zeit < kopf.ausweichen.bis) { richtung(kopf.ausweichen.hin); return false; }
        kopf.ausweichen = null;
      }
      // Kommt er nicht voran, geht er ein Stück zur Seite; hilft das mehrmals nicht, sucht er sich etwas anderes.
      if (weit(kopf.fest, ich) > B.fest.weg) kopf.fest = { x: ich.x, z: ich.z, um: k.zeit, mal: Math.max(0, kopf.fest.mal - 0.1) };
      else if (k.zeit - kopf.fest.um > B.fest.dauer) {
        kopf.fest = { x: ich.x, z: ich.z, um: k.zeit, mal: kopf.fest.mal + 1 };
        if (kopf.fest.mal >= B.fest.mal) { kopf.fest.mal = 0; fertig(B.arbeitDauer); return false; }
        const w = k.zufall() * 2 * Math.PI;
        kopf.ausweichen = { bis: k.zeit + B.fest.ausweichen, hin: { x: ich.x + 2 * Math.sin(w), z: ich.z + 2 * Math.cos(w) } };
      }
      const umfeld = umfeldFuer(ich.ort, s.zimmer, s.moebel, ich.zieht);
      const weg = laufweg(umfeld, ich, ziel, da, ich.ort === 'haus' ? B.raster : B.rasterTisch);
      if (!weg || (!weg.erreicht && weg.laenge < B.raster)) { fertig(B.arbeitDauer / 2); return false; }
      if (kopf.umweg && k.zeit < kopf.umweg.bis && weit(ich, kopf.umweg.ort) > 0.3) { richtung(kopf.umweg.ort); return false; }
      richtung(weg.naechster, weit(ich, weg.naechster) >= weg.laenge - B.raster);
      return false;
    };
    const wegHin = (m: MoebelSicht, weite?: number): boolean => { const r = grundflaeche(m); return geh(r, erreichbar(s, r, weite)); };

    for (const e of s.ereignisse) {
      if (e.art === 'phase') { kopf.laune.clear(); kopf.gesperrt.clear(); }
      if (e.art === 'turmFaellt' && kopf.tat && ['klettern', 'stapeln', 'seilAnbringen'].includes(kopf.tat.v.art)) fertig();
    }
    if (kopf.phase !== s.uhr.phase) {
      kopf.phase = s.uhr.phase;
      kopf.wunschUm = k.zeit + zwischen(k, B.wunsch.erster);
      kopf.kisteNachts = k.zufall() < B.kiste.nachts;
      kopf.kisteMut = k.zufall() < B.kiste.mut;
      kopf.kisteVorlauf = B.kiste.vorlauf + k.zufall();
      kopf.grabpause = false;
      kopf.grabLaut = zwischen(k, B.graben.laut);
    }
    for (const f of s.menschen) if (f.id !== ich.id && f.zeichen === 'hierher') kopf.ruf = { wem: f.id, bis: k.zeit + B.zeichen.folgen };

    // ---- 1. Nicht Herr der Lage
    if (ich.zustand === 'gehoben' || ich.zustand === 'zappelt') {
      kopf.tat = null;
      kopf.haelt = false;
      steh();
      // Auch wer die Hand kommen sah, braucht einen Augenblick, bis er merkt, dass er hängt.
      if (!kopf.haengt) { kopf.haengt = true; kopf.druckAb = k.zeit + zwischen(k, HAND.reaktion); }
      kopf.gefahrAb ??= k.zeit;
      drueck({ art: 'zappeln' });
      return;
    }
    kopf.haengt = false;
    if (ich.zustand === 'gefangen' || (ich.zustand === 'versteckt' && ich.geheim?.versteckIn === null)) { kopf.tat = null; lass(); steh(); return; }
    if (ich.ort === 'tisch') { kopf.tat = null; lass(); return fliehen(); }

    abstimmen();
    // Stampfen lenkt den Becher ab, solange ein anderer draußen rennt. Auch dafür braucht er einen Augenblick.
    if (!s.alien.becher) kopf.stampfAb = null;
    else if (s.menschen.some((f) => f.ort === 'tisch')) {
      kopf.stampfAb ??= k.zeit + zwischen(k, B.zeichen.stampfen);
      if (k.zeit >= kopf.stampfAb) zeige('achtung', true);
    }
    if (ich.zustand === 'klettert') { if (!kopf.haelt) halte(); return; }

    // ---- 2. Die Hand kommt
    if (erschrecken()) return;

    // ---- 4. Ein Vorhaben
    if (ich.geheim?.versteckIn != null) {
      // In der Kiste wartet er auf die Abholung, sonst kommt er heraus, sobald die Luft rein ist.
      if (s.wege.paket.insasse === ich.id) return;
      if (k.zeit >= kopf.ruheBis) drueck({ art: 'benutzen' });
      return;
    }
    if (ich.zustand === 'benutzt' || ich.zustand === 'ruht') return;
    if (kopf.haelt && kopf.tat?.v.art === 'material') lass();

    // Der Knopf zieht, statt zu graben: Hier ist für heute Nacht genug gegraben. Vor den Vorschlägen, denn darin fehlt ein
    // Teppich, an dem jemand zieht.
    if (kopf.tat?.v.art === 'graben' && ich.zieht !== null) return fertig(B.arbeitDauer * 3);

    const liste = vorschlaege(k, s, ich, kopf);
    const beste = liste.reduce<{ v: Vorhaben; wert: number } | null>((a, b) => (a && a.wert >= b.wert ? a : b), null);
    const tat = kopf.tat;
    const nochGut = tat && (tat.v.art === 'schlendern' || liste.some((o) => nameVon(o.v) === tat.name));
    if (tat && (!nochGut || k.zeit - tat.seit > B.arbeitDauer * (tat.v.art === 'graben' ? 2 : 1))) { fertig(nochGut ? B.arbeitDauer : 0); return; }
    if (beste && (!tat || (nameVon(beste.v) !== tat.name && beste.wert > tat.wert + N.laune))) {
      if (tat) { lass(); steh(); kopf.tat = null; }
      if (k.zeit < kopf.pauseBis) return steh();
      kopf.tat = { v: beste.v, name: nameVon(beste.v), wert: beste.wert, seit: k.zeit, druecke: 0, angekommen: 0, griff: null };
      kopf.fest = { x: ich.x, z: ich.z, um: k.zeit, mal: 0 };
      if (k.zufall() < B.umweg.anteil && beste.wert < N.kiste) {
        kopf.umweg = { bis: k.zeit + B.umweg.dauer, ort: { x: ich.x + (k.zufall() * 2 - 1) * B.umweg.weite, z: ich.z + (k.zufall() * 2 - 1) * B.umweg.weite } };
      }
    }
    if (!kopf.tat) {
      // Etwas in der Hand, wozu es gerade nichts zu tun gibt.
      if (ich.traegt !== null) drueck({ art: 'benutzen' });
      return steh();
    }
    if (kopf.tat.druecke > 5 && kopf.tat.v.art !== 'graben') return fertig(B.arbeitDauer);
    arbeiten(kopf.tat);

    // ---------------------------------------------------------------- Handlungen

    function arbeiten(t: NonNullable<Kopf['tat']>): void {
      const v = t.v, ich2 = ich!;
      const m = 'moebel' in v ? moebelMit(s, v.moebel) : undefined;
      const eilt = s.uhr.tag === 4 && s.uhr.rest < B.letzteChance;
      /** Erst wenn er steht, und mit der Pause zwischen Ankommen und Drücken. */
      const bereit = (): boolean => {
        if (!t.angekommen) { t.angekommen = k.zeit; kopf.druckAb = Math.max(kopf.druckAb, k.zeit + zwischen(k, HAND.druck)); }
        return k.zeit >= kopf.druckAb;
      };
      const geduldig = (): boolean => unbeobachtet(s, ich2) || eilt || k.zeit - t.angekommen > B.geduld[0] + (kopf.laune.get(t.name) ?? 0) / N.laune * (B.geduld[1] - B.geduld[0]);
      switch (v.art) {
        case 'schlendern':
          if (!geh(v.ort, (p) => weit(p, v.ort) < 0.35)) return;
          fertig();
          kopf.pauseBis += zwischen(k, B.schlendern.warten);
          return;
        case 'ruf': {
          const wer = s.menschen.find((f) => f.id === v.wem);
          if (!wer) return fertig();
          if (geh(wer, (p) => weit(p, wer) < 1)) { zeige('ja', true); kopf.ruf = null; fertig(); }
          return;
        }
        case 'hinaus': {
          const loch = s.wege.tunnel.find((o) => o.id === v.tunnel);
          if (!loch) return fertig();
          if (geh(loch, (p) => weit(p, loch) <= TUNNEL.reichweite - B.graben.knapp) && bereit() && geduldig()) drueck({ art: 'benutzen', ...(loch.verdecktVon === null ? {} : { ziel: loch.verdecktVon }) });
          return;
        }
        case 'graben': return graben(v);
        case 'helfen': {
          const wer = s.menschen.find((f) => f.id === v.wem);
          if (!m || !wer) return fertig();
          if (ich2.zieht === m.id) {
            // In dieselbe Richtung wie der andere, sonst steht das Möbel still.
            const d = weit(m, wer) || 1;
            return lauf((wer.x - m.x) / d, (wer.z - m.z) / d);
          }
          if (kopf.haelt) return lass();
          const r = grundflaeche(m), hin = erreichbar(s, r);
          if (geh(wer, (p) => hin(p) && weit(p, wer) < 1.6 && weit(p, wer) > 2 * MENSCH.radius) && bereit()) halte(m.id);
          return;
        }
        default:
      }
      if (!m) return fertig();
      switch (v.art) {
        case 'klettern':
          if (s.menschen.some((f) => f.zustand === 'klettert')) { wegHin(m); return; }
          if (wegHin(m) && bereit() && geduldig()) halte(m.id);
          return;
        case 'seilAnbringen':
          if (wegHin(m) && bereit()) drueck({ art: 'benutzen', ziel: m.id });
          return;
        case 'kiste':
          if (wegHin(m) && bereit()) drueck({ art: 'benutzen', ziel: m.id });
          return;
        case 'naheKiste':
          wegHin(m, 1.2);
          return;
        case 'material':
          if (!wegHin(m) || !bereit() || !geduldig()) return;
          if (v.was === 'seil') halte(m.id);
          else drueck({ art: 'benutzen', ziel: m.id });
          return;
        case 'fernseher': case 'ausruhen':
          if (wegHin(m) && bereit() && drueck({ art: 'benutzen', ziel: m.id })) {
            if (v.art === 'ausruhen') { fertig(B.arbeitDauer * 2); kopf.pauseBis = k.zeit + 1; }
          }
          return;
        case 'stapeln': case 'vorrat': {
          if (ich2.traegt !== m.id) {
            if (wegHin(m) && bereit() && drueck({ art: 'benutzen', ziel: m.id })) t.angekommen = 0;
            return;
          }
          const unten = moebelMit(s, v.art === 'stapeln' ? v.auf : v.zu);
          if (!unten) return fertig();
          const r = grundflaeche(unten);
          if (v.art === 'stapeln') { if (wegHin(unten) && bereit()) drueck({ art: 'benutzen', ziel: unten.id }); return; }
          // Außer Reichweite absetzen, sonst stünde es gleich oben und das Alien sähe den Turm.
          const hin = erreichbar(s, r, B.turm.ablage + 0.4);
          if (geh(r, (p) => hin(p) && rand(p, r) > MENSCH.reichweite + 0.15) && bereit() && drueck({ art: 'benutzen' })) fertig();
          return;
        }
        case 'schieben': return schieben(t, m, v.um);
        default: return fertig();
      }
    }

    function graben(v: { ort: Punkt; moebel: number | null }): void {
      const da = (p: Punkt): boolean => weit(p, v.ort) <= TUNNEL.reichweite - B.graben.knapp;
      if (s.laerm.pegel > kopf.grabLaut || s.alien.wach) kopf.grabpause = true;
      else if (s.laerm.pegel < B.graben.leise) kopf.grabpause = false;
      if (!geh(v.ort, da)) return;
      if (kopf.grabpause) return lass();
      if (ich!.zustand === 'graebt') return;
      // Zu zweit geht es schneller, ist aber deutlich lauter.
      if (s.menschen.some((f) => f.id !== ich!.id && f.zustand === 'graebt') && s.laerm.pegel > B.graben.zuZweitBis) return lass();
      if (kopf.haelt) return lass();
      halte(v.moebel ?? undefined);
      zeige('graben');
    }

    function schieben(t: NonNullable<Kopf['tat']>, m: MoebelSicht, um: Punkt): void {
      const r = grundflaeche(m), v = { x: um.x - m.x, z: um.z - m.z };
      if (Math.hypot(v.x, v.z) < 0.08) return fertig();
      if (ich!.zieht === m.id) {
        if (k.zeit - kopf.fest.um > B.fest.dauer * 2 && weit(kopf.fest, ich!) < B.fest.weg) return fertig(B.arbeitDauer * 2);
        if (weit(kopf.fest, ich!) > B.fest.weg) kopf.fest = { x: ich!.x, z: ich!.z, um: k.zeit, mal: 0 };
        const d = Math.hypot(v.x, v.z), f = Math.min(1, Math.max(0.25, d / (MENSCH.tempoZiehenMittel * HAND.denken[1])));
        return lauf((v.x / d) * f, (v.z / d) * f);
      }
      if (kopf.haelt) return lass();
      if (!t.griff) {
        // Eine Seite, an der er stehen kann und auch mit dem Möbel noch Platz hat.
        const a = MENSCH.radius + 0.12, { grenzen: g, hindernisse } = umfeldFuer('haus', s.zimmer, s.moebel, m.id);
        const frei = (p: Punkt): boolean => p.x > g.x0 + MENSCH.radius && p.x < g.x1 - MENSCH.radius && p.z > g.z0 + MENSCH.radius && p.z < g.z1 - MENSCH.radius
          && !hindernisse.some((h) => beruehrt(p.x, p.z, MENSCH.radius, h));
        t.griff = [{ x: r.x - r.b / 2 - a, z: r.z }, { x: r.x + r.b / 2 + a, z: r.z }, { x: r.x, z: r.z - r.t / 2 - a }, { x: r.x, z: r.z + r.t / 2 + a }]
          .filter((p) => frei(p) && frei({ x: p.x + v.x, z: p.z + v.z })).sort((p, q) => weit(p, ich!) - weit(q, ich!))[0] ?? null;
        if (!t.griff) return fertig(B.arbeitDauer * 2);
      }
      const griff = t.griff;
      if (geh(griff, (p) => weit(p, griff) < 0.3)) halte(m.id);
    }

    function abstimmen(): void {
      const { geheim, gewaehlt } = s.wuensche;
      if (!geheim || gewaehlt.length || !geheim.angebot.length || k.zeit < kopf.wunschUm) return;
      const meine = geheim.stimmen[ich!.id] ?? [];
      if (meine.length >= 2) return;
      const hatWerkzeug = s.menschen.some(werkzeug), hatSeil = s.menschen.some((f) => material(f).includes('seil'));
      const wert = (w: WunschArt): number => {
        const stimmen = Object.values(geheim.stimmen).filter((l) => l?.includes(w)).length;
        const nutzen = WUENSCHE[w].dinge.reduce((summe, d) => summe + (d === 'decke' && !hatSeil ? 1 : 0)
          + ((d === 'suppe' || d === 'sofa') && !hatWerkzeug ? 1 : 0) + (MOEBEL[d].gewicht !== 'klein' ? 0.4 : 0), 0);
        return nutzen + stimmen * B.wunsch.stimme + k.zufall() * B.wunsch.laune;
      };
      const wahl = geheim.angebot.filter((w) => !meine.includes(w)).map((w) => ({ w, wert: wert(w) })).sort((a, b) => b.wert - a.wert)[0];
      if (!wahl) return;
      kopf.wunschUm = k.zeit + zwischen(k, B.wunsch.zweiter);
      k.handeln(sitz, { art: 'wunsch', wunsch: wahl.w });
    }

    /** true: Er ist mit der Hand (oder der Lampe) beschäftigt. */
    function erschrecken(): boolean {
      const a = s.alien, versteck = ich!.geheim?.versteckIn ?? null, G = B.gefahr;
      if (s.wege.paket.insasse === ich!.id) return false;
      const anlauf = feld(s, 'alien-hand', 'anlauf') as { art: string; x: number; z: number } | null | undefined;
      const ziel = feld(s, 'alien-hand', 'ziel') as number | null | undefined;
      const quelle: Punkt = a.lampe ? a.blick : anlauf ?? a.hand;
      const beschaeftigt = a.haelt !== null && a.haelt.art !== 'moebel';
      const drohtHand = a.wach && !a.schautWeg && !a.lampe && !beschaeftigt && (anlauf?.art === 'mensch' || (a.hand.y < G.hoch && a.prueft === null && anlauf?.art !== 'pruefen'));
      const weite = kopf.gefahrAb === null ? G.nah : G.fort;
      const gefahr = (drohtHand || a.lampe) && weit(quelle, ich!) < weite;
      if (versteck !== null) {
        // Sein eigenes Versteck wird geprüft: Manchmal schlüpft er noch heraus.
        if (anlauf?.art === 'pruefen' && ziel === versteck) {
          if (kopf.schluepft === null) { kopf.schluepft = k.zufall() < B.herausschluepfen; kopf.druckAb = Math.max(kopf.druckAb, k.zeit + zwischen(k, HAND.reaktion)); }
          if (kopf.schluepft && drueck({ art: 'benutzen' })) kopf.ruheBis = 0;
          return true;
        }
        if (gefahr) kopf.ruheBis = k.zeit + zwischen(k, G.ruhe);
        return false;
      }
      kopf.schluepft = null;
      if (!gefahr) { kopf.gefahrAb = null; return false; }
      if (kopf.gefahrAb === null) kopf.gefahrAb = k.zeit + zwischen(k, HAND.reaktion);
      if (k.zeit < kopf.gefahrAb) return false;
      if (kopf.haelt) { lass(); }
      kopf.tat = null;
      kopf.umweg = null;
      // Wer nichts trägt, schlüpft ins nächste Versteck, wenn eins nah genug ist.
      if (ich!.traegt === null) {
        const orte = s.moebel.filter((m) => MOEBEL[m.art].versteck && m.art !== 'kiste' && liegtFrei(s, m) && m.id !== a.prueft
          && !s.menschen.some((f) => f.geheim?.versteckIn === m.id) && rand(ich!, grundflaeche(m)) < G.versteckBis && rand(quelle, grundflaeche(m)) > 0.4)
          .sort((p, q) => rand(ich!, grundflaeche(p)) - rand(ich!, grundflaeche(q)));
        const m = orte[0];
        if (m) {
          const r = grundflaeche(m), da = erreichbar(s, r, MENSCH.reichweite - 0.1);
          const weg = laufweg(umfeldFuer('haus', s.zimmer, s.moebel), ich!, r, da, B.raster);
          if (da(ich!)) { steh(); if (drueck({ art: 'benutzen', ziel: m.id })) kopf.ruheBis = k.zeit + zwischen(k, G.ruhe); return true; }
          if (weg?.erreicht && weg.laenge < G.versteckBis) { lauf(...einheit(weg.naechster)); return true; }
        }
      }
      if (a.lampe) { steh(); return true; }
      // Sonst weg von der Hand, und zwar dorthin, wo auch Platz ist.
      const { grenzen: g, hindernisse } = umfeldFuer('haus', s.zimmer, s.moebel);
      let bester: Punkt | null = null, wert = -Infinity;
      for (let i = 0; i < 12; i++) {
        const w = (i / 12) * 2 * Math.PI, p = { x: ich!.x + Math.sin(w) * G.flucht, z: ich!.z + Math.cos(w) * G.flucht };
        if (p.x < g.x0 + MENSCH.radius || p.x > g.x1 - MENSCH.radius || p.z < g.z0 + MENSCH.radius || p.z > g.z1 - MENSCH.radius) continue;
        if (hindernisse.some((h) => streckeTrifft(ich!, p, h))) continue;
        const v = weit(p, quelle) + 0.2 * k.zufall();
        if (v > wert) { wert = v; bester = p; }
      }
      if (bester) lauf(...einheit(bester)); else steh();
      return true;
    }
    function einheit(p: Punkt): [number, number] { const d = weit(p, ich!) || 1; return [(p.x - ich!.x) / d, (p.z - ich!.z) / d]; }

    /** Auf dem Tisch: zur nächsten Kante, mit Haken, und quer weg, sobald der Becher fällt. */
    function fliehen(): void {
      const h = kopf.haken, b = s.alien.becher;
      if (!h.kante) {
        const orte = [{ x: TISCH.x0, z: ich!.z }, { x: TISCH.x1, z: ich!.z }, { x: ich!.x, z: TISCH.z0 }, { x: ich!.x, z: TISCH.z1 }];
        const umfeld = umfeldFuer('tisch', s.zimmer, s.moebel);
        h.kante = orte.map((ort) => ({ ort, w: (laufweg(umfeld, ich!, ort, (p) => weit(p, ort) < 1, B.rasterTisch)?.laenge ?? 99) + k.zufall() * B.haken.kante }))
          .sort((p, q) => p.w - q.w)[0]!.ort;
      }
      if (k.zeit > h.bis) { h.bis = k.zeit + zwischen(k, B.haken.dauer); h.seite = k.zufall() < 0.5 ? -1 : 1; }
      const faellt = feld(s, 'tischflucht', 'stand') === 'faellt';
      if (b && faellt && weit(b, ich!) < B.haken.becherNah) {
        if (kopf.gefahrAb === null) kopf.gefahrAb = k.zeit + zwischen(k, HAND.reaktion) - HAND.denken[0];
        if (k.zeit >= kopf.gefahrAb) { const d = weit(b, ich!) || 1; return lauf((ich!.x - b.x) / d, (ich!.z - b.z) / d); }
      } else kopf.gefahrAb = null;
      const kante = h.kante, umfeld = umfeldFuer('tisch', s.zimmer, s.moebel);
      const weg = laufweg(umfeld, ich!, kante, (p) => Math.abs(p.x - kante.x) < 0.8 || Math.abs(p.z - kante.z) < 0.8 ? weit(p, kante) < 1.5 : false, B.rasterTisch);
      // Dicht an der Kante führt das Raster nicht weiter: einfach hinüber.
      const hin = !weg || weit(ich!, kante) < 2 ? kante : weg.naechster;
      let [x, z] = einheit(hin);
      const gedeckt = DECKUNG.some((d) => d.h > MENSCH.hoehe && rand(ich!, d) < 0.8);
      if (b && !gedeckt && weit(ich!, kante) > 1.5) { const q = B.haken.quer * h.seite; [x, z] = [x - z * q, z + x * q]; }
      const l = Math.hypot(x, z) || 1;
      lauf(x / l, z / l);
    }
  }

  return {
    name: 'bots/mensch',
    start() {},
    schritt(k) {
      const sitze = k.botSitze('mensch');
      for (const sitz of koepfe.keys()) if (!sitze.includes(sitz)) koepfe.delete(sitz);
      for (const sitz of sitze) {
        let kopf = koepfe.get(sitz);
        if (!kopf) koepfe.set(sitz, (kopf = neuerKopf(k)));
        if (k.zeit < kopf.blickUm) continue;
        kopf.blickUm = k.zeit + zwischen(k, HAND.denken);
        blick(k, sitz, kopf);
      }
    },
    handeln(): boolean { return false; },
    sicht(): Teilsicht | null { return null; },
  };
};
