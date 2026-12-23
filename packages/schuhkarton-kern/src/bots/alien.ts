/**
 * Bot für das Alien.
 *
 * Bekommt nur einen BotKontext: k.botSitze('alien') hat höchstens einen Eintrag, k.sichtFuer(sitz) ist die
 * gefilterte Sicht des Alien (Versteckte fehlen, Unscharfes ist gerundet), k.handeln(sitz, aktion) drückt die
 * Knöpfe. Die Welt gibt es hier absichtlich nicht, sonst wüsste der Bot, wo der Tunnel ist. Er lässt sich täuschen:
 * Eine Pappfigur ist für ihn ein Mensch, Lärm lockt ihn ins falsche Zimmer, eine Decke nimmt ihm die Sicht.
 *
 * So entscheidet er, bei jedem Blick (vier- bis fünfmal je Sekunde) von oben nach unten:
 *  1. Sieht er jemanden auf dem Tisch, bei Tag oder nachts geweckt, nimmt er den Becher, zielt etwas voraus und schlägt nach einem Zögern zu.
 *  2. Nachts geweckt, leuchtet er zuerst in das Zimmer, aus dem es kam, und merkt sich, wen er wo sah.
 *  3. Was er angefangen hat (Regal, Heben, Prüfen, Loch zudrücken), führt er zu Ende.
 *  4. Er schenkt, was zu den gewählten Wünschen passt, meist brav oder mittel, selten gefährlich.
 *  5. Er prüft, wenn sich an einem Möbel genug Verdacht gesammelt hat: Lärm in der Nacht, jemand im Lampenlicht
 *     daneben, jemand, der dort verschwand. Eine falsche Prüfung kostet ein Herz; ohne Verdacht lässt er es.
 *  6. Sonst wandert der Blick von Figur zu Figur und von Möbel zu Möbel. Hochheben und Kippen bleiben selten.
 *
 * Der Sitz kann in der Runde wechseln: Alles Gemerkte beginnt leer und darf jederzeit fehlen.
 */
import { grundflaeche, hausGrenzen, klemme, zimmerBei, zimmerMitte } from '../haus.js';
import type {
  Aktion, BotKontext, MenschId, MenschSicht, MoebelSicht, Phase, Punkt, RegelteilFabrik, Sicht, Teilsicht,
} from '../typen.js';
import { MOEBEL, PAKET_WEG, TISCHFLUCHT, TUNNEL_WEG, WUENSCHE } from '../werte.js';
import { eins, weit, zwischen } from './gemeinsam.js';
import { ALIEN_BOT as A, HAND } from './werte.js';

type Tat =
  | { art: 'regal'; ab: number }
  | { art: 'liefern'; ort: Punkt; stand: 'hin' | 'los' }
  | { art: 'heben'; wer: MenschId; bis: number; hielt: boolean; halteBis: number }
  | { art: 'pruefen'; moebel: number; gedrueckt: boolean }
  | { art: 'zudruecken'; tunnel: number }
  | { art: 'umwerfen'; ort: Punkt; hielt: boolean };

interface Kopf {
  blickUm: number;
  druckAb: number;
  tat: Tat | null;
  tatSeit: number;
  phase: Phase | null;
  tag: number;
  phaseSeit: number;
  /** Wohin er gerade schaut und bis wann. */
  schau: { ort: Punkt; wem: MenschId | null; bis: number };
  hand: { x: number; y: number; z: number; greift: boolean };
  verdacht: Map<number, number>;
  schwelle: number;
  /** Wo er jede Figur zuletzt scharf sah. */
  gesehen: Map<number, { x: number; z: number; um: number; gezaehlt: boolean }>;
  /** Möbel, wie er sie zuletzt sah: Nachts hört er etwas, obwohl er sie nicht sieht. */
  moebel: MoebelSicht[];
  gehoert: number;
  regalUm: number;
  hebenUm: number;
  gehoben: number;
  /** Zu dieser Kiste: schütteln oder nicht, und wann. */
  kiste: { id: number; um: number | null; /** Schaut er ihr am Ende zu, und greift er sich dann, wer danebensteht? */ achtsam: boolean; heben: boolean; /** Stand eben noch jemand daneben? */ daneben: number | null } | null;
  turmUm: number | null;
  becher: { ab: number; wer: MenschId | null; letzte: Punkt | null; um: number; tempo: Punkt };
  lampeUm: number;
  lampeWach: boolean;
  vorsicht: boolean;
}

const neuerKopf = (k: BotKontext): Kopf => ({
  blickUm: k.zeit + zwischen(k, HAND.reaktion), druckAb: 0, tat: null, tatSeit: 0, phase: null, tag: 0, phaseSeit: k.zeit,
  schau: { ort: zimmerMitte(1), wem: null, bis: 0 }, hand: { x: 0, y: 0, z: 0, greift: false }, verdacht: new Map(),
  schwelle: zwischen(k, A.verdacht.ab), gesehen: new Map(), moebel: [], gehoert: 0, regalUm: Infinity,
  hebenUm: k.zeit + zwischen(k, A.heben.pause), gehoben: 0, kiste: null, turmUm: null,
  becher: { ab: 0, wer: null, letzte: null, um: 0, tempo: { x: 0, z: 0 } }, lampeUm: 0, lampeWach: false, vorsicht: false,
});

const rand = (p: Punkt, m: MoebelSicht): number => {
  const r = grundflaeche(m);
  return Math.hypot(Math.max(0, Math.abs(p.x - r.x) - r.b / 2), Math.max(0, Math.abs(p.z - r.z) - r.t / 2));
};
/** Worunter oder worin etwas sein könnte. */
const verdaechtig = (m: MoebelSicht): boolean =>
  (MOEBEL[m.art].versteck || m.art === 'teppich' || m.verdecktVon !== null) && m.getragenVon === null && !m.inDerHand;
const lebhaft = (f: MenschSicht): boolean => f.zustand === 'zieht' || f.zustand === 'traegt' || f.zustand === 'benutzt' || f.zustand === 'klettert';

export const botAlien: RegelteilFabrik<BotKontext> = () => {
  const koepfe = new Map<number, Kopf>();

  function blick(k: BotKontext, sitz: number, kopf: Kopf): void {
    const s = k.sichtFuer(sitz), eigen = s.alien.eigen!, a = s.alien;
    if (s.ergebnis) return;
    const g = hausGrenzen(s.zimmer);

    // ---- Eingaben
    const tu = (aktion: Aktion): boolean => k.handeln(sitz, aktion);
    const drueck = (aktion: Aktion): boolean => {
      if (k.zeit < kopf.druckAb) return false;
      kopf.druckAb = k.zeit + zwischen(k, HAND.druck);
      tu(aktion);
      return true;
    };
    const fuehre = (p: Punkt, y: number, greift: boolean): void => {
      const h = kopf.hand;
      if (h.greift === greift && Math.abs(h.y - y) < 0.05 && weit(h, p) < 0.05) return;
      kopf.hand = { x: p.x, y, z: p.z, greift };
      tu({ art: 'hand', ...kopf.hand });
    };
    const ruhe = (): void => fuehre({ x: g.x1 / 2, z: A.ruhe.z }, A.ruhe.y, false);
    const schaue = (p: Punkt, wem: MenschId | null = null, dauer = zwischen(k, A.verweilen)): void => {
      const ort = { x: klemme(p.x, g.x0 - 2, g.x1 + 2), z: klemme(p.z, g.z0, g.z1) };
      if (weit(ort, kopf.schau.ort) > 0.15) tu({ art: 'blick', ...ort });
      kopf.schau = { ort, wem, bis: k.zeit + dauer };
    };
    const beginne = (tat: Tat | null): void => { kopf.tat = tat; kopf.tatSeit = k.zeit; if (!tat) ruhe(); };
    const zitter = (): number => (k.zufall() * 2 - 1) * A.zittern;
    const verdaechtige = (id: number, um: number): void => { kopf.verdacht.set(id, (kopf.verdacht.get(id) ?? 0) + um); };

    // ---- Was geschah
    const neueNacht = s.uhr.phase === 'nacht' && kopf.phase !== 'nacht';
    if (kopf.phase !== s.uhr.phase || kopf.tag !== s.uhr.tag) {
      kopf.phase = s.uhr.phase;
      kopf.tag = s.uhr.tag;
      kopf.phaseSeit = k.zeit;
      kopf.gehoben = 0;
      kopf.regalUm = Infinity;
      kopf.lampeWach = false;
      kopf.hebenUm = k.zeit + A.heben.frueh + zwischen(k, A.heben.pause) / 2;
      kopf.schwelle = zwischen(k, A.verdacht.ab);
      if (neueNacht) { kopf.gehoert = k.zeit; kopf.tat = null; }
    }
    const { verdacht: V } = A;
    for (const e of s.ereignisse) {
      if (e.art === 'geprueft') { kopf.verdacht.delete(e.moebel); if (e.gefunden) kopf.vorsicht = true; }
      if (e.art === 'tunnelEntdeckt') kopf.vorsicht = true;
      if (e.art === 'turmFaellt') kopf.turmUm = null;
    }
    if (!s.blind) kopf.moebel = s.moebel;
    if (s.uhr.phase === 'nacht') {
      // Nur Zimmer und Stärke. Verdächtig wird dort alles, worunter sich graben oder verstecken ließe.
      for (const l of s.laerm.grob) {
        if (l.um <= kopf.gehoert) continue;
        for (const m of kopf.moebel) {
          if (!verdaechtig(m) || zimmerBei(m.x) !== l.zimmer || (m.art === 'schrank' || m.art === 'kiste')) continue;
          if ((kopf.verdacht.get(m.id) ?? 0) < V.nachtHoechstens) verdaechtige(m.id, V.nachtlaerm * l.stufe);
        }
      }
    }
    for (const l of s.laerm.grob) kopf.gehoert = Math.max(kopf.gehoert, l.um);
    for (const [id, v] of kopf.verdacht) { if (v <= 0) kopf.verdacht.delete(id); else kopf.verdacht.set(id, v - V.verlust * HAND.denken[1]); }
    merken();

    if (s.blind) { kopf.lampeWach = false; return; }
    // Auch nachts vor der Lampe: Wer schon draußen rennt, ist gleich weg. Schläft es, kommt es nie bis hierher.
    if (s.menschen.some((f) => f.ort === 'tisch')) return becher();
    kopf.becher.wer = null;
    if (s.uhr.phase === 'nacht' || a.lampe) return leuchten();
    if (a.haelt?.art === 'becher') return;

    // Wurde ein Griff mittendrin übernommen (Spieler ging), wird er sauber beendet.
    if (!kopf.tat && a.haelt?.art === 'geschenk') beginne({ art: 'liefern', ort: stelle(), stand: 'hin' });
    if (!kopf.tat && (a.haelt?.art === 'moebel' || a.haelt?.art === 'mensch')) ruhe();
    if (kopf.tat) { weiter(kopf.tat); return; }
    if (a.prueft !== null || a.neigung !== 0) return;
    etwasNeues();

    // ---------------------------------------------------------------- Merken

    /** Wen es scharf sah, und an welchem Versteck jemand verschwand. */
    function merken(): void {
      if (s.blind) return;
      for (const f of s.menschen) {
        if (f.unscharf || f.ort !== 'haus') continue;
        kopf.gesehen.set(f.id, { x: f.x, z: f.z, um: k.zeit, gezaehlt: false });
      }
      for (const [id, o] of kopf.gesehen) {
        if (o.gezaehlt || k.zeit - o.um < V.verschwundenNach) continue;
        o.gezaehlt = true;
        // Unscharf irgendwo zu sehen heißt: nicht verschwunden, nur weitergegangen.
        if (s.menschen.some((f) => f.id === id)) continue;
        const m = s.moebel.filter((o2) => verdaechtig(o2) && rand(o, o2) < V.nah).sort((p, q) => rand(o, p) - rand(o, q))[0];
        if (m && s.uhr.phase === 'tag') verdaechtige(m.id, V.verschwunden);
      }
    }

    // ---------------------------------------------------------------- Nachts mit der Lampe

    function leuchten(): void {
      if (!kopf.lampeWach) {
        kopf.lampeWach = true;
        const geweckt = s.ereignisse.find((e) => e.art === 'geweckt');
        const laut = [...s.laerm.grob].sort((p, q) => q.stufe - p.stufe || q.um - p.um)[0];
        const zimmer = geweckt?.art === 'geweckt' ? geweckt.zimmer : laut?.zimmer ?? 1;
        const m = zimmerMitte(zimmer);
        kopf.lampeUm = k.zeit + zwischen(k, HAND.reaktion);
        kopf.schau = { ort: { x: m.x + (k.zufall() * 2 - 1) * A.lampe.schwenk, z: m.z + zitter() }, wem: null, bis: 0 };
        return;
      }
      for (const f of s.menschen) {
        if (f.unscharf || f.ort !== 'haus') continue;
        const m = s.moebel.filter((o) => verdaechtig(o) && o.art !== 'schrank' && rand(f, o) < V.nah).sort((p, q) => rand(f, p) - rand(f, q))[0];
        // Einmal je Wecken und Möbel genügt; jeder weitere Blick bringt nur noch wenig.
        if (m) verdaechtige(m.id, (V.imLicht * HAND.denken[1]) / 1.5);
      }
      if (k.zeit < kopf.lampeUm) return;
      kopf.lampeUm = k.zeit + zwischen(k, A.lampe.wechsel);
      const wer = eins(k, s.menschen.filter((f) => f.ort === 'haus'));
      const m = eins(k, s.moebel.filter((o) => verdaechtig(o) && zimmerBei(o.x) === zimmerBei(kopf.schau.ort.x)));
      const hin = wer && k.zufall() < 0.6 ? wer : m ?? kopf.schau.ort;
      schaue({ x: hin.x + zitter(), z: hin.z + zitter() });
    }

    // ---------------------------------------------------------------- Der Becher

    function becher(): void {
      const b = kopf.becher, B = A.becher;
      if (kopf.tat) { kopf.tat = null; }
      if (a.haelt && a.haelt.art !== 'becher') { fuehre(a.hand, 1, false); return; }
      const draussen = s.menschen.filter((f) => f.ort === 'tisch' && f.zustand !== 'gefangen');
      const ziel = draussen.find((f) => f.id === b.wer) ?? draussen[0];
      if (!ziel) return;
      if (b.wer !== ziel.id) { b.wer = ziel.id; b.ab = k.zeit + zwischen(k, B.reaktion); b.letzte = null; }
      // Wie schnell es läuft, sieht er am Weg seit dem letzten Blick; unscharf ist das nur grob.
      if (b.letzte && k.zeit > b.um) {
        const f = ziel.unscharf ? 0.3 : 0.6, dt = k.zeit - b.um;
        b.tempo = { x: b.tempo.x * (1 - f) + ((ziel.x - b.letzte.x) / dt) * f, z: b.tempo.z * (1 - f) + ((ziel.z - b.letzte.z) / dt) * f };
      } else b.tempo = { x: 0, z: 0 };
      b.letzte = { x: ziel.x, z: ziel.z };
      b.um = k.zeit;
      tu({ art: 'blick', x: ziel.x, z: ziel.z });
      kopf.schau = { ort: { x: ziel.x, z: ziel.z }, wem: ziel.id, bis: 0 };
      if (k.zeit < b.ab || a.becher?.unten) return;
      // So lange braucht der Becher noch: der Weg dorthin, dann das Fallen.
      const voraus = B.voraus + weit(a.becher ?? a.hand, ziel) / TISCHFLUCHT.becherTempo;
      const hin = { x: ziel.x + b.tempo.x * voraus + zitter() * (B.fehler / A.zittern), z: ziel.z + b.tempo.z * voraus + zitter() * (B.fehler / A.zittern) };
      const nah = a.becher !== null && weit(a.becher, hin) < B.nah;
      tu({ art: 'becher', ...hin, unten: nah });
      if (nah) b.ab = k.zeit + zwischen(k, B.nachsetzen) + 0.5;
    }

    // ---------------------------------------------------------------- Angefangenes

    function stelle(): Punkt {
      // Dorthin, wo er gerade hinschaut oder in ein Zimmer mit Platz; das Haus rückt es selbst zurecht.
      const z = 1 + Math.floor(k.zufall() * s.zimmer), m = zimmerMitte(z as 1 | 2 | 3);
      return { x: m.x + (k.zufall() * 2 - 1) * 1.8, z: m.z + (k.zufall() * 2 - 1) * 1.2 };
    }

    function weiter(t: Tat): void {
      switch (t.art) {
        case 'regal': {
          if (!eigen.regal.offen) {
            if (a.haelt?.art === 'geschenk') return beginne({ art: 'liefern', ort: stelle(), stand: 'hin' });
            if (k.zeit - kopf.tatSeit > 8) { beginne(null); kopf.regalUm = k.zeit + zwischen(k, A.regal); }
            return;
          }
          if (k.zeit < t.ab) return;
          const fach = eins(k, eigen.regal.auswahl);
          if (!fach) { drueck({ art: 'regal', auf: false }); return beginne(null); }
          const anteile = kopf.vorsicht ? A.dinge.vorsichtig : A.dinge.sonst, w = k.zufall();
          const ding = WUENSCHE[fach.wunsch].dinge[w < anteile[0]! ? 0 : w < anteile[0]! + anteile[1]! ? 1 : 2]!;
          if (drueck({ art: 'schenken', wunsch: fach.wunsch, ding: fach.dinge.includes(ding) ? ding : fach.dinge[0]! })) {
            beginne({ art: 'liefern', ort: stelle(), stand: 'hin' });
          }
          return;
        }
        case 'liefern': {
          if (a.haelt?.art !== 'geschenk') {
            if (k.zeit - kopf.tatSeit < 1.2) return;
            beginne(null);
            kopf.regalUm = k.zeit + zwischen(k, A.regal);
            return;
          }
          if (a.schautWeg) return;
          if (weit(kopf.schau.ort, t.ort) > 0.2) schaue(t.ort);
          fuehre(t.ort, 1.2, t.stand === 'hin');
          if (t.stand === 'hin' && weit(a.hand, t.ort) < 0.4 && k.zeit >= kopf.druckAb) t.stand = 'los';
          else if (t.stand === 'los' && k.zeit - kopf.tatSeit > 6) { t.ort = stelle(); t.stand = 'hin'; kopf.tatSeit = k.zeit; }
          return;
        }
        case 'heben': {
          const wer = s.menschen.find((f) => f.id === t.wer);
          if (a.haelt?.art === 'mensch') {
            // Kurz anschauen, dann behutsam wieder hinstellen.
            if (!t.hielt) { t.hielt = true; t.halteBis = k.zeit + zwischen(k, A.heben.halten); kopf.gehoben++; }
            const zurueck = k.zeit > t.halteBis;
            fuehre({ x: klemme(a.hand.x, 1, g.x1 - 1), z: klemme(a.hand.z, 1, g.z1 - 0.5) }, zurueck ? 1.1 : 2.6, !zurueck);
            return;
          }
          // Im Anlauf bleibt der Finger, wo er ist, auch wenn ein Möbel die Figur kurz verdeckt; wer ausweicht, entkommt.
          if (!t.hielt && s.teile['alien-hand']?.anlauf) return;
          if (t.hielt || !wer || wer.ort !== 'haus' || wer.unscharf || k.zeit > t.bis) return beginne(null);
          const p = { x: wer.x + Math.sin(wer.winkel) * wer.tempo * A.heben.voraus, z: wer.z + Math.cos(wer.winkel) * wer.tempo * A.heben.voraus };
          schaue(p, wer.id);
          // Erst hinüber, dann drücken: Ein Druck ist ein Versuch.
          const da = weit(a.hand, p) < 0.6 && a.hand.y < A.schweben;
          fuehre(p, 1.6, da);
          if (kopf.hand.greift && !da) fuehre(p, 1.6, false);
          return;
        }
        case 'pruefen': {
          const m = s.moebel.find((o) => o.id === t.moebel);
          if (a.prueft !== null) { t.gedrueckt = true; return; }
          if (!m || k.zeit - kopf.tatSeit > A.pruefen.dauer) return beginne(null);
          if (weit(kopf.schau.ort, m) > 0.2) schaue(m);
          fuehre(m, A.schweben, false);
          if (!t.gedrueckt && weit(a.hand, m) < A.pruefen.abstand && drueck({ art: 'pruefen', moebel: m.id })) t.gedrueckt = true;
          return;
        }
        case 'zudruecken': {
          const loch = s.wege.tunnel.find((o) => o.id === t.tunnel);
          if (!loch || loch.zu || loch.verdecktVon !== null || k.zeit - kopf.tatSeit > A.pruefen.dauer) return beginne(null);
          if (weit(kopf.schau.ort, loch) > 0.2) schaue(loch);
          fuehre(loch, TUNNEL_WEG.handHoehe - 0.3, weit(a.hand, loch) < 0.5);
          return;
        }
        case 'umwerfen': {
          // Das oberste Stück vom Turm nehmen und daneben abstellen.
          if (a.haelt?.art === 'moebel') { t.hielt = true; const p = { x: klemme(t.ort.x + 2.5, 1, g.x1 - 1), z: 2.5 }; schaue(p); fuehre(p, 1.5, weit(a.hand, p) > 0.4); return; }
          if (t.hielt || k.zeit - kopf.tatSeit > A.pruefen.dauer) return beginne(null);
          if (s.teile['alien-hand']?.anlauf) return;
          schaue(t.ort);
          fuehre(t.ort, 1.6, weit(a.hand, t.ort) < 0.3 && weit(a.blick, t.ort) < 0.3);
          return;
        }
        default:
      }
    }

    // ---------------------------------------------------------------- Etwas Neues

    function etwasNeues(): void {
      const seit = k.zeit - kopf.phaseSeit, frei = a.haelt === null && k.zeit >= kopf.druckAb;
      if (!frei) return;

      // Ein offenes Loch wird zugedrückt, sobald er es sieht.
      const loch = s.wege.tunnel.find((o) => o.entdeckt && !o.zu && o.verdecktVon === null);
      if (loch) return beginne({ art: 'zudruecken', tunnel: loch.id });

      // Der Turm: erst sehen, dann stutzen, dann handeln. Kippen nur gegen einen fast fertigen.
      const turm = s.wege.turm;
      if (turm && turm.stufen.length >= 2 && turm.ort && (weit(turm.ort, a.blick) < a.scharfRadius || turm.fertig)) {
        kopf.turmUm ??= k.zeit + zwischen(k, A.turmSehen);
        if (k.zeit >= kopf.turmUm) {
          kopf.turmUm = null;
          if (eigen.kippenFrei && turm.stufen.length >= A.kippen.turmStufen && s.uhr.tag >= A.kippen.abTag) { drueck({ art: 'kippen', richtung: k.zufall() < 0.5 ? -1 : 1 }); return; }
          return beginne({ art: 'umwerfen', ort: { x: turm.ort.x, z: turm.ort.z }, hielt: false });
        }
      }

      // Die Kiste, kurz bevor sie hinausgeht.
      const kiste = s.wege.paket.kiste;
      if (kiste !== null) {
        const bis = s.wege.paket.abholungUm;
        if (kopf.kiste?.id !== kiste) kopf.kiste = { id: kiste, um: k.zufall() < A.kiste.anteil ? bis - zwischen(k, A.kiste.vorher) : null, achtsam: k.zufall() < A.kiste.achtsam, heben: k.zufall() < A.kiste.heben, daneben: null };
        const m = s.moebel.find((o) => o.id === kiste), um = kopf.kiste.um;
        if (m && kopf.kiste.achtsam && bis - k.zeit < A.kiste.hinsehen && zuKiste(m, bis - k.zeit)) return;
        if (m && um !== null && k.zeit >= um) {
          kopf.kiste.um = null;
          if (k.zeit < bis - PAKET_WEG.schuettelSperre && s.teile.paket?.schuettelnFrei) { schaue(m); drueck({ art: 'schuetteln', moebel: m.id }); return; }
        }
      }

      // Wünsche: nicht sofort, und nie in den letzten Sekunden erst.
      const offen = s.wuensche.gewaehlt.some((_, i) => !s.wuensche.erfuellt[i]);
      if (offen && kopf.regalUm === Infinity) kopf.regalUm = k.zeit + zwischen(k, A.regal);
      const kisteGeht = kiste !== null && kopf.kiste!.achtsam && s.wege.paket.abholungUm - k.zeit < A.kiste.keinRegal;
      if (offen && k.zeit >= kopf.regalUm && s.uhr.rest > 8 && !kisteGeht) {
        if (drueck({ art: 'regal', auf: true })) { ruhe(); beginne({ art: 'regal', ab: k.zeit + zwischen(k, A.waehlen) }); }
        return;
      }

      // Prüfen, wo sich genug gesammelt hat. Je knapper die Herzen, desto vorsichtiger.
      if (eigen.pruefungenRest > 0 && seit > A.pruefen.frueh) {
        const [id, wert] = [...kopf.verdacht].reduce<[number, number]>((p, q) => (q[1] > p[1] ? q : p), [-1, 0]);
        const knapp = s.herzen <= 1 || s.brauchtHerzen - s.herzen >= 2 * (4 - s.uhr.tag) + 2 ? V.knapp : 0;
        if (wert >= kopf.schwelle + knapp && s.moebel.some((m) => m.id === id)) {
          kopf.schwelle = zwischen(k, V.ab) + V.knapp;
          kopf.verdacht.delete(id);
          return beginne({ art: 'pruefen', moebel: id, gedrueckt: false });
        }
      }

      // Hochheben: ab und zu, eher wen es bei etwas Auffälligem sieht.
      if (k.zeit >= kopf.hebenUm && kopf.gehoben < A.heben.jeTag && s.uhr.rest > 10) {
        const wer = s.menschen.filter((f) => !f.unscharf && f.ort === 'haus' && !eigen.gehobenHeute.includes(f.id));
        const auffaellig = wer.find(lebhaft), f = auffaellig ?? (k.zufall() < A.heben.anteil ? eins(k, wer) : undefined);
        kopf.hebenUm = k.zeit + (f ? zwischen(k, A.heben.pause) : 2);
        if (f) return beginne({ art: 'heben', wer: f.id, bis: k.zeit + A.heben.dauer, hielt: false, halteBis: 0 });
      }

      // Kippen gegen starken Verdacht, wenn keine Prüfung mehr übrig ist.
      if (eigen.kippenFrei && eigen.pruefungenRest === 0 && s.uhr.tag >= A.kippen.abTag && Math.max(0, ...kopf.verdacht.values()) > A.kippen.verdacht) {
        drueck({ art: 'kippen', richtung: k.zufall() < 0.5 ? -1 : 1 });
        return;
      }
      umsehen();
    }

    /** Die letzten Sekunden der Kiste: Wer danebensteht, wird vielleicht hochgehoben; wer dort verschwindet, sitzt wohl darin. */
    function zuKiste(m: MoebelSicht, rest: number): boolean {
      const kk = kopf.kiste!, K = A.kiste;
      const wer = s.menschen.find((f) => f.ort === 'haus' && !f.unscharf && rand(f, m) < K.nah);
      if (wer) {
        if (kk.heben && kopf.gehoben < A.heben.jeTag && !eigen.gehobenHeute.includes(wer.id)) {
          kk.heben = false;
          kk.daneben = k.zeit;
          kopf.hebenUm = k.zeit + zwischen(k, A.heben.pause);
          beginne({ art: 'heben', wer: wer.id, bis: k.zeit + A.heben.dauer, hielt: false, halteBis: 0 });
          return true;
        }
        kk.daneben = k.zeit;
      } else if (kk.daneben !== null && weit(a.blick, m) < 1 && k.zeit - kk.daneben < K.verschwunden && rest > K.pruefenBis && eigen.pruefungenRest > 0) {
        kk.daneben = null;
        if (k.zufall() < K.pruefen) { beginne({ art: 'pruefen', moebel: m.id, gedrueckt: false }); return true; }
      }
      schaue(m);
      // Die Hand wartet schon dort, wo die Kiste gleich abgestellt wird.
      if (rest < K.handBereit) fuehre(PAKET_WEG.ablage, A.schweben, false); else ruhe();
      return rest > K.vorherAnderes || rest < K.handBereit;
    }

    /** Der Blick folgt eine Weile einer Figur, dann einem Möbel, das ihm komisch vorkommt, dann irgendwem. */
    function umsehen(): void {
      ruhe();
      const wem = kopf.schau.wem === null ? undefined : s.menschen.find((f) => f.id === kopf.schau.wem && f.ort === 'haus');
      if (k.zeit < kopf.schau.bis) {
        if (wem && weit(wem, a.blick) > 1) { const bis = kopf.schau.bis; schaue(wem, wem.id); kopf.schau.bis = bis; }
        return;
      }
      const w = k.zufall(), figur = eins(k, s.menschen.filter((f) => f.ort === 'haus' && f.id !== kopf.schau.wem));
      if (w < 0.6 && figur) return schaue(figur, figur.id);
      const komisch = [...kopf.verdacht].sort((p, q) => q[1] - p[1])[0];
      const m = w < 0.8 && komisch ? s.moebel.find((o) => o.id === komisch[0]) : eins(k, s.moebel);
      if (m) return schaue({ x: m.x + zitter(), z: m.z + zitter() });
      schaue(stelle());
    }
  }

  return {
    name: 'bots/alien',
    start() {},
    schritt(k) {
      const sitze = k.botSitze('alien');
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
