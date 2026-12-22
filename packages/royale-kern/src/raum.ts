// Eine Battle-Royale-Runde in Göttingen: zehn Plätze, jeder für sich, Abflug, lila Zone, wer zuletzt steht, gewinnt.
// Läuft auf dem Server (/ws/royale) und offline im Client. Bewegung, Kollision, Treffer und Kisten kommen aus raid-kern
// (dieselbe Stadt wie Göttingen Raid), nur der Ablauf, das Inventar und die Bots sind eigene.
//
// Warum ein eigener Raum statt eines Modus im Raid-Raum: raid-kern kommt aus der Werkstatt (`nach_broweg.py`) und darf hier
// nicht geändert werden — ein Abgleich überschriebe jede Änderung. Was der Raid-Raum an Zombies, Verstecken und Ausgängen hat,
// braucht Battle Royale ohnehin nicht.
import { bewegen, neuerKoerper, DACH_LUFT, type Absicht, type Koerper } from '@brauweg/raid-kern/bewegung';
import type { Grundrisse } from '@brauweg/raid-kern/kollision';
import type { Wegenetz } from '@brauweg/raid-kern/wegnetz';
import { BIT, SKINS, TAKT, type Eingabe, type SpielerZeile, type Steckbrief } from '@brauweg/raid-kern/protokoll';
import {
  DINGE, SCHUSS_H, artNr, dingZeile, inKisten, kisteDrehung, kisteHoehe, kisteKlein, kisteSorte, kugelWeg, nahTreffer, schussUrsprung, strahlTreffer,
  type Art, type Ding, type DingZeile, type HausQuelle, type Ziel,
} from '@brauweg/raid-kern/kampf';
import { luecken, wegDurchLuecken } from '@brauweg/raid-kern/innenweg';
import { ablaufWuerfeln, draussen, flugBei, zoneBei, type AblaufInfo, type ZonenStand } from './ablauf.js';
import {
  aktiveWaffe, aufheben, fallenLassen, heilenFertig, heilenStarten, istWaffe, muniVon, naechsteWaffe, neuesInventar, platzWaehlen,
  type BrInventar,
} from './inventar.js';
import { BEUTE_EIMER, BEUTE_HAUS, BEUTE_STRASSE, EIMER_REICHWEITE, PLAETZE, RUCKSACK_MAX, type Tabelle } from './regeln.js';
import type { Wertung } from './protokoll.js';

/** Häuser, wie der Raum sie braucht (Ausschnitt aus raid-kern Haeuser) */
export type Haeuser = HausQuelle;

interface BotZustand {
  /** Landeplatz und Anteil der Flugstrecke, an dem er springt */
  landung: { x: number; y: number }; absprung: number;
  /** Wandern über das Wegenetz */
  ziel?: number; vorher?: number; pause?: number;
  merk?: { x: number; y: number; haenger: number };
  /** Hausbesuch (wie die Raid-Bots: vor die Tür, hinein, an der Beute vorbei, wieder hinaus) */
  besuch?: { punkte: { x: number; y: number; nehmen: boolean }[]; i: number; zeit: number; mx: number; my: number; haenger: number; haus: number };
  besucht: Set<number>;
  /** Beute im Blick: Ding oder Mülleimer */
  beute?: { art: 'ding' | 'eimer'; id: number; x: number; y: number; zeit: number };
  verworfen: Set<string>;
  /** Route über das Wegenetz (Zone) */
  route?: { knoten: number[]; i: number; zx: number; zy: number };
  /** Gegner, Reaktionszeit, Zielfehler, Ausweichrichtung, Schusspause */
  gegner?: number; reakt: number; fehler: number; seit: number; seitZeit: number; schussPause: number; zuletztGesehen: number;
  /** Bot-Stärke 0…1 (Zielgenauigkeit, Reaktion) */
  koennen: number;
}

export interface Teilnehmer extends Steckbrief {
  k: Koerper;
  absicht: Eingabe;
  warteschlange: Eingabe[];
  ack: number;
  leben: number;
  inv: BrInventar;
  alt: { nutzen: boolean; wechseln: boolean; nachladen: boolean; heilen: boolean };
  altPlatz: number;
  /** sitzt noch im Flugzeug */
  imFlug: boolean;
  /** 0 = noch im Spiel, sonst erreichter Platz */
  platz: number;
  erledigt: number;

  b?: BotZustand;
}

const BOTNAMEN = ['Gänseliesel', 'Lichtenberg', 'Bürgermeister', 'Wallläufer', 'Weender', 'Nikolausberger', 'Leinekanal', 'Kiessee', 'Bismarckturm', 'Junkernschänke', 'Rathausuhr', 'Stadtwall'];
const RUHE: Eingabe = { seq: 0, vor: 0, seit: 0, rennen: false, springen: false, blick: 0 };
const winkel = (w: number) => Math.atan2(Math.sin(w), Math.cos(w));

export class BrRaum {
  readonly teilnehmer = new Map<number, Teilnehmer>();
  tick = 0;
  /** Sekunden seit Abflug */
  zeit = 0;
  readonly ablauf: AblaufInfo;
  zone: ZonenStand;
  ende: Wertung | null = null;
  readonly dinge = new Map<number, Ding>();
  readonly kistenInhalt = new Map<number, Ding[]>();
  readonly eimerDurchsucht = new Set<number>();
  ereignisse: (string | number)[][] = [];
  private naechsteId = 1;
  private naechstesDing = 1;
  private dingRaster = new Map<number, Set<number>>();
  private eimerRaster = new Map<number, number[]>();
  private saat: number;

  constructor(
    private welt: Grundrisse,
    private hoehe: (x: number, y: number) => number,
    private wege: Wegenetz,
    private haeuser: Haeuser | undefined,
    /** Mülleimer [x, y, Deckelhöhe] aus welt/muelleimer.json */
    readonly eimer: [number, number, number][] = [],
    saat = Math.floor(Math.random() * 2147483646) + 1,
  ) {
    this.saat = saat;
    welt.strasseBei = (x, y) => { const k = wege.naechster(x, y); return k >= 0 ? { x: wege.x[k], y: wege.y[k] } : null; };
    this.ablauf = ablaufWuerfeln(this.zufall, hoehe);
    this.zone = zoneBei(this.ablauf, 0);
    eimer.forEach(([x, y], i) => { const k = this.rasterKey(x, y); (this.eimerRaster.get(k) ?? (this.eimerRaster.set(k, []), this.eimerRaster.get(k)!)).push(i); });
    this.beuteVerteilen();
  }

  zufall = () => ((this.saat = (this.saat * 16807) % 2147483647) / 2147483647);

  // ---------- Beute ----------

  private waehle(t: Tabelle): Art | null {
    const s = t.reduce((a, [, g]) => a + g, 0);
    let r = this.zufall() * s;
    for (const [a, g] of t) { r -= g; if (r <= 0) return a; }
    return t[0][0];
  }
  private anzahlFuer(a: Art) {
    const s = DINGE[a].stapel ?? 1;
    if (DINGE[a].typ === 'muni') return Math.max(3, Math.round(s * (0.8 + this.zufall() * 0.9)));
    if (a === 'verband') return 1 + (this.zufall() < 0.4 ? 1 : 0);
    return 1;
  }

  /** Häuser im Startkreis (in Kisten), lose Sachen auf den Straßen, ein paar Straßenkisten */
  private beuteVerteilen() {
    const k0 = this.ablauf.kreise[0], R = k0.r + 40;
    const roh: Ding[] = [];
    const hs = this.haeuser;
    if (hs) {
      for (const h of hs.nahe(k0.x, k0.y, R)) {
        const plaetze = hs.einrichtung(h).plaetze;
        if (!plaetze.length) continue;
        const tu = hs.tuerVon(h);
        if (Math.hypot(tu.x - k0.x, tu.y - k0.y) > R) continue;
        const wohnung = hs.art[h] === 0;
        const n = Math.min(plaetze.length, Math.round(wohnung ? 0.3 + this.zufall() * 1.5 : 1 + this.zufall() * 2.5));
        const frei = [...plaetze.keys()];
        for (let i = 0; i < n; i++) {
          const p = plaetze[frei.splice(Math.floor(this.zufall() * frei.length), 1)[0]];
          const art = this.waehle(BEUTE_HAUS);
          if (!art) continue;
          const kb = p.kiste ? { x: p.kiste.x, y: p.kiste.y, z: hs.boden[h] + p.kiste.z, w: p.kiste.w, spind: p.kiste.spind } : null;
          roh.push({ id: 0, art, n: this.anzahlFuer(art), x: p.x, y: p.y, z: hs.boden[h] + p.z, kisteBei: kb });
        }
      }
    }
    // Straßen: lose Waffen und Munition (wie Bodenbeute), dazu ein paar Straßenkisten
    const n = this.wege.x.length;
    for (let v = 0, gelegt = 0; v < 4000 && gelegt < 110; v++) {
      const k = Math.floor(this.zufall() * n), x = this.wege.x[k], y = this.wege.y[k];
      if (Math.hypot(x - k0.x, y - k0.y) > k0.r || !this.wege.nachbarn[k]?.length) continue;
      const art = this.waehle(BEUTE_STRASSE);
      if (!art) continue;
      const pos = { x, y };
      const w = this.zufall() * Math.PI * 2, l = 1 + this.zufall() * 3;
      for (let s = 0; s < 6; s++) this.welt.schieben(pos, (Math.sin(w) * l) / 6, (Math.cos(w) * l) / 6, 0.45, this.hoehe(x, y));
      roh.push({ id: 0, art, n: this.anzahlFuer(art), x: pos.x, y: pos.y, z: this.hoehe(pos.x, pos.y), kisteBei: this.zufall() < 0.6 ? null : undefined });
      gelegt++;
    }
    let ks = this.saat ^ 1213;
    const { lose, kisten } = inKisten(roh, () => ((ks = (Math.imul(ks, 16807) >>> 0) % 2147483647 || 1) / 2147483647), (d) => !!hs && hs.bei(d.x, d.y) >= 0);
    for (const d of lose) this.dingDazu(d, false);
    for (const { kiste, inhalt } of kisten) { this.dingDazu(kiste, false); this.kistenInhalt.set(kiste.id, inhalt); }
  }

  private rasterKey = (x: number, y: number) => (Math.floor(x / 8) + 4096) * 8192 + Math.floor(y / 8) + 4096;
  dingDazu(d: Ding, melden = true) {
    d.id = this.naechstesDing++;
    this.dinge.set(d.id, d);
    const k = this.rasterKey(d.x, d.y);
    (this.dingRaster.get(k) ?? (this.dingRaster.set(k, new Set()), this.dingRaster.get(k)!)).add(d.id);
    if (melden) this.ereignisse.push(['ding+', ...dingZeile(d)]);
  }
  private dingWeg(d: Ding) {
    this.dinge.delete(d.id);
    this.dingRaster.get(this.rasterKey(d.x, d.y))?.delete(d.id);
    this.ereignisse.push(['ding-', d.id]);
  }
  /** Dinge im Umkreis (Raster 8 m) */
  private *dingeBei(x: number, y: number, r: number) {
    const n = Math.ceil(r / 8), cx = Math.floor(x / 8), cy = Math.floor(y / 8);
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) for (const id of this.dingRaster.get((cx + i + 4096) * 8192 + cy + j + 4096) ?? []) yield this.dinge.get(id)!;
  }
  naechstesDingBei(x: number, y: number, z: number, r = 1.8): Ding | null {
    let best: Ding | null = null, bd = Infinity;
    for (const d of this.dingeBei(x, y, r)) {
      if (d.art === 'kiste_offen') continue;
      const ab = Math.hypot(d.x - x, d.y - y);
      if (ab >= r || Math.abs(d.z - z) >= 2) continue;
      const a = ab + (d.art === 'kiste' ? 0.5 : 0);
      if (a < bd) { bd = a; best = d; }
    }
    return best;
  }
  naechsterEimer(x: number, y: number, z: number, r = EIMER_REICHWEITE): number {
    let best = -1, bd = r;
    const cx = Math.floor(x / 8), cy = Math.floor(y / 8);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const e of this.eimerRaster.get((cx + i + 4096) * 8192 + cy + j + 4096) ?? []) {
      if (this.eimerDurchsucht.has(e)) continue;
      const [ex, ey, ez] = this.eimer[e];
      const d = Math.hypot(ex - x, ey - y);
      if (d < bd && Math.abs(ez - 1 - z) < 2.5) { bd = d; best = e; }
    }
    return best;
  }
  dingZeilen(): DingZeile[] { return [...this.dinge.values()].map(dingZeile); }

  /** Mülleimer durchsuchen: 1–2 Sachen fallen daneben heraus (oder nur Müll) */
  private eimerDurchsuchen(t: Teilnehmer, e: number) {
    this.eimerDurchsucht.add(e);
    const [ex, ey] = this.eimer[e];
    const n = this.zufall() < 0.35 ? 2 : 1, neu: Ding[] = [];
    const w0 = Math.atan2(t.k.x - ex, t.k.y - ey);
    for (let i = 0; i < n; i++) {
      const art = this.waehle(BEUTE_EIMER);
      if (!art) continue;
      const pos = { x: ex, y: ey }, w = w0 + (i - (n - 1) / 2) * 0.7;
      this.welt.schieben(pos, Math.sin(w) * 0.75, Math.cos(w) * 0.75, 0.2, this.hoehe(ex, ey));
      const d: Ding = { id: 0, art, n: this.anzahlFuer(art), x: pos.x, y: pos.y, z: this.hoehe(pos.x, pos.y) };
      this.dingDazu(d); neu.push(d);
    }
    this.ereignisse.push(['eimer', e, t.id, neu.length]);
    if (!neu.length) this.ereignisse.push(['sagt', t.id, 'Nur Müll …', 0]);
    if (t.bot) for (const d of neu) if (this.dinge.has(d.id)) this.nehmen(t, d);
  }

  private kisteOeffnen(t: Teilnehmer, k: Ding) {
    const inhalt = this.kistenInhalt.get(k.id) ?? [];
    this.kistenInhalt.delete(k.id);
    this.dingWeg(k);
    this.dingDazu({ id: 0, art: 'kiste_offen', n: k.n, x: k.x, y: k.y, z: k.z });
    const w = kisteDrehung(k.n), gross = kisteKlein(k.n) ? 0.6 : 1, h = kisteHoehe(k.n), neu: Ding[] = [];
    inhalt.forEach((d, i) => {
      const eng = kisteSorte(k.n) === 3 ? 0.5 : 1;
      const u = (i - (inhalt.length - 1) / 2) * 0.2 * gross * eng, v = ((i % 2) - 0.5) * 0.1 * gross * eng;
      const nd: Ding = { ...d, id: 0, x: k.x + Math.cos(w) * u - Math.sin(w) * v, y: k.y + Math.sin(w) * u + Math.cos(w) * v, z: k.z + h * 0.45, kisteBei: undefined };
      this.dingDazu(nd); neu.push(nd);
    });
    this.ereignisse.push(['kiste', t.id, k.id, inhalt.length]);
    if (t.bot) for (const d of neu) if (this.dinge.has(d.id) && this.willHaben(t, d)) this.nehmen(t, d);
  }

  private nehmen(t: Teilnehmer, d: Ding) {
    if (d.art === 'kiste') { this.kisteOeffnen(t, d); return; }
    if (d.art === 'kiste_offen') return;
    const { rest, abgelegt, gesagt, ok } = aufheben(t.inv, d);
    if (rest !== d) { this.dingWeg(d); if (rest) this.dingDazu(rest); }
    for (const a of abgelegt) this.dingDazu(a);
    this.ereignisse.push(['sagt', t.id, gesagt, ok ? 1 : 0]);
  }

  // ---------- Teilnehmer ----------

  beitreten(name: string, skin: string, bot = false): Teilnehmer | null {
    if (this.teilnehmer.size >= PLAETZE) {
      if (bot) return null;
      const b = [...this.teilnehmer.values()].find((t) => t.bot);
      if (!b) return null;
      this.teilnehmer.delete(b.id);
    }
    const id = this.naechsteId++;
    const f = flugBei(this.ablauf.flug, this.zeit);
    const t: Teilnehmer = {
      id, name, skin: SKINS.includes(skin as (typeof SKINS)[number]) ? skin : 'basis', team: id, bot,
      k: { ...neuerKoerper(f.x, f.y, f.z), blick: f.kurs, amBoden: false }, absicht: { ...RUHE }, warteschlange: [], ack: 0, leben: 100,
      inv: neuesInventar(), alt: { nutzen: false, wechseln: false, nachladen: false, heilen: false }, altPlatz: 0,
      imFlug: true, platz: 0, erledigt: 0,
    };
    if (bot) t.b = this.botAnlegen();
    this.teilnehmer.set(id, t);
    return t;
  }

  private botAnlegen(): BotZustand {
    // Landeplatz: ein Wegknoten im Startkreis (lieber nicht am Rand); gesprungen wird, wo die Flugbahn ihm am nächsten ist
    const k0 = this.ablauf.kreise[0], f = this.ablauf.flug;
    let lx = k0.x, ly = k0.y;
    for (let v = 0; v < 200; v++) {
      const k = Math.floor(this.zufall() * this.wege.x.length), x = this.wege.x[k], y = this.wege.y[k];
      if (Math.hypot(x - k0.x, y - k0.y) < k0.r * 0.8) { lx = x; ly = y; break; }
    }
    const dx = f.bx - f.ax, dy = f.by - f.ay, l2 = dx * dx + dy * dy;
    const anteil = Math.max(0.05, Math.min(0.95, ((lx - f.ax) * dx + (ly - f.ay) * dy) / l2 + (this.zufall() - 0.5) * 0.1));
    return { landung: { x: lx, y: ly }, absprung: anteil, besucht: new Set(), verworfen: new Set(), reakt: 0, fehler: 0, seit: 1, seitZeit: 0, schussPause: 0, zuletztGesehen: -1e9, koennen: 0.25 + this.zufall() * 0.6 };
  }

  verlassen(id: number) {
    const t = this.teilnehmer.get(id);
    if (!t) return;
    // ein Mensch, der geht, scheidet aus (seine Sachen bleiben liegen); vor dem Start einfach weg
    if (t.platz === 0 && !this.ende) this.ausscheiden(t, null);
    this.teilnehmer.delete(id);
  }

  /** Freie Plätze mit Bots füllen */
  auffuellen() {
    let n = Math.floor(this.zufall() * BOTNAMEN.length);
    while (this.teilnehmer.size < PLAETZE) {
      if (!this.beitreten(BOTNAMEN[n++ % BOTNAMEN.length], SKINS[Math.floor(this.zufall() * SKINS.length)], true)) break;
    }
  }

  eingabe(id: number, e: Eingabe[]) {
    const t = this.teilnehmer.get(id);
    if (!t) return;
    for (const x of e) if (x.seq > t.ack && t.warteschlange.length < 30) t.warteschlange.push(x);
  }

  get lebend() { let n = 0; for (const t of this.teilnehmer.values()) if (t.platz === 0) n++; return n; }

  private abspringen(t: Teilnehmer) {
    const f = flugBei(this.ablauf.flug, this.zeit);
    t.imFlug = false;
    Object.assign(t.k, { x: f.x, y: f.y, z: f.z, vx: Math.sin(f.kurs) * 6, vy: Math.cos(f.kurs) * 6, vz: 0, luft: 1, amBoden: false });
    this.ereignisse.push(['sprung', t.id]);
  }

  private ausscheiden(t: Teilnehmer, von: Teilnehmer | null) {
    if (t.platz) return;
    t.platz = this.lebend;
    t.leben = 0;
    if (t.imFlug) { t.imFlug = false; }
    else for (const d of fallenLassen(t.inv, t.k.x, t.k.y, t.k.z, this.zufall)) this.dingDazu(d);
    t.inv = neuesInventar();
    if (von && von !== t) von.erledigt++;
    this.ereignisse.push(['tot', t.id, von && von !== t ? von.id : -1, t.platz]);
    if (this.lebend <= 1 && !this.ende) this.beenden();
  }

  private beenden() {
    for (const t of this.teilnehmer.values()) if (t.platz === 0) { t.platz = 1; this.ereignisse.push(['sieg', t.id]); }
    this.ende = [...this.teilnehmer.values()].sort((a, b) => a.platz - b.platz).map((t) => [t.id, t.platz, t.erledigt]);
    this.ereignisse.push(['ende', JSON.stringify(this.ende)]);
  }

  // ---------- Kampf ----------

  private ziele(t: Teilnehmer, weite: number): Ziel[] {
    const aus: Ziel[] = [];
    for (const o of this.teilnehmer.values()) {
      if (o === t || o.platz || o.imFlug) continue;
      if (Math.abs(o.k.x - t.k.x) > weite || Math.abs(o.k.y - t.k.y) > weite) continue;
      aus.push({ art: 's', id: o.id, x: o.k.x, y: o.k.y, z: o.k.z, team: o.team });
    }
    return aus;
  }

  private schaden(t: Teilnehmer, q: Ziel, schaden: number, kopf = false) {
    const o = this.teilnehmer.get(q.id);
    if (!o || o.platz) return;
    o.leben = Math.max(0, o.leben - schaden);
    if (o.inv.heilen > 0) { o.inv.heilen = 0; o.inv.heilArt = null; o.inv.version++; }
    this.ereignisse.push(['treffer', 's', q.id, t.id, Math.round(q.x * 10) / 10, Math.round(q.y * 10) / 10, Math.round((q.z + (kopf ? 1.5 : 1.1)) * 10) / 10, o.leben <= 0 ? 1 : 0, kopf ? 1 : 0]);
    // Bots wehren sich: wer sie trifft, wird ihr Gegner
    if (o.b && o.leben > 0 && o.b.gegner !== t.id) { o.b.gegner = t.id; o.b.reakt = 0.25 + (1 - o.b.koennen) * 0.4; o.b.zuletztGesehen = this.zeit; }
    if (o.leben <= 0) this.ausscheiden(o, t);
  }

  private handeln(t: Teilnehmer, e: Eingabe) {
    const dt = 1 / TAKT, i = t.inv;
    const flanke = (k: 'nutzen' | 'wechseln' | 'nachladen' | 'heilen') => { const jetzt = !!e[k], war = t.alt[k]; t.alt[k] = jetzt; return jetzt && !war; };
    const nutzen = flanke('nutzen'), wechseln = flanke('wechseln'), nachladen = flanke('nachladen'), heilen = flanke('heilen');
    if (i.pause > 0) i.pause -= dt;
    const art = aktiveWaffe(i), w = DINGE[art].waffe!, m = muniVon(art);
    if (i.laden > 0) {
      i.laden -= dt;
      if (i.laden <= 0) {
        if (m) { const n = Math.min(w.magazin - i.magazin[i.hand], i.muni[m]); i.magazin[i.hand] += n; i.muni[m] -= n; }
        i.laden = 0; i.version++;
      }
    }
    if (i.heilen > 0) {
      i.heilen -= dt;
      if (i.heilen <= 0) { i.heilen = 0; t.leben = heilenFertig(i, t.leben); this.ereignisse.push(['geheilt', t.id, t.leben]); }
    }
    if (wechseln) naechsteWaffe(i);
    const platz = e.platz && e.platz !== t.altPlatz ? e.platz : 0;
    t.altPlatz = e.platz ?? 0;
    if (platz >= 1 && platz <= 3) platzWaehlen(i, platz - 1);
    else if ((platz === 4 || platz === 5) && heilenStarten(i, t.leben, platz === 4 ? 'verband' : 'medkit')) this.ereignisse.push(['heilt', t.id]);
    if (heilen && heilenStarten(i, t.leben)) this.ereignisse.push(['heilt', t.id]);
    if (nutzen) {
      const d = this.naechstesDingBei(t.k.x, t.k.y, t.k.z);
      const ei = this.naechsterEimer(t.k.x, t.k.y, t.k.z);
      if (d && (ei < 0 || Math.hypot(d.x - t.k.x, d.y - t.k.y) < Math.hypot(this.eimer[ei][0] - t.k.x, this.eimer[ei][1] - t.k.y) + 0.3)) this.nehmen(t, d);
      else if (ei >= 0) this.eimerDurchsuchen(t, ei);
    }
    const a2 = aktiveWaffe(i), w2 = DINGE[a2].waffe!, m2 = muniVon(a2);
    if (nachladen && m2 && i.magazin[i.hand] < w2.magazin && i.muni[m2] > 0 && i.laden <= 0) { i.laden = w2.nachladen; i.version++; }
    if (!e.schuss || i.pause > 0 || i.laden > 0) return;
    if (i.heilen > 0) { i.heilen = 0; i.heilArt = null; i.version++; }
    const x = t.k.x, y = t.k.y, z = t.k.z;
    if (DINGE[a2].typ === 'fern') {
      if (i.magazin[i.hand] <= 0) {
        if (m2 && i.muni[m2] > 0) { i.laden = w2.nachladen; i.version++; }
        else { i.pause = 0.4; this.ereignisse.push(['klick', t.id]); }
        return;
      }
      i.magazin[i.hand]--; i.pause = w2.pause; i.version++;
      const tempo = Math.hypot(t.k.vx, t.k.vy);
      const streu = w2.streuung * (e.zielen ? 0.45 : 1) * (tempo > 0.5 ? 1.7 : 1) * (t.k.amBoden ? 1 : 2.5);
      const ziele = this.ziele(t, w2.weite);
      let ende = 0;
      const getroffen = new Map<Ziel, number>(), kopf = new Set<Ziel>();
      const zielA = Number.isFinite(e.zielA) ? Math.max(-1, Math.min(4, e.zielA!)) : NaN, zielS = Number.isFinite(e.zielS) ? Math.max(-2, Math.min(2, e.zielS!)) : NaN;
      // Kugel startet an der Waffe und fliegt schräg auf den Punkt unter dem Fadenkreuz (wie im Raid-Raum). Entlang des Blicks lag sie
      // bis 1,85 m neben dem Kreuz, weil die Schulterkamera seitlich sitzt. Bots schicken nichts davon und schießen gerade.
      const abweichung = Math.abs(Math.atan2(Math.sin((e.zielG ?? NaN) - e.blick), Math.cos((e.zielG ?? NaN) - e.blick)));
      const steig = Number.isFinite(e.zielK) && abweichung < 1.45 ? Math.max(-3, Math.min(3, e.zielK!)) : undefined;
      const richtung = steig === undefined ? e.blick : e.zielG!;
      const [x0, y0] = steig === undefined ? [x, y] : schussUrsprung(this.welt, x, y, z, e.blick, e.zielSeite === -1 ? -1 : 1, t.team);
      for (let k = 0; k < w2.kugeln; k++) {
        let r = strahlTreffer(this.welt, x0, y0, z, richtung + (this.zufall() - 0.5) * 2 * streu, w2.weite, ziele, 0.42, t.team, steig);
        // was direkt vor der Brust steht, trifft man auch, wenn das Kreuz an ihm vorbei zeigt
        if (steig !== undefined) { const nah = strahlTreffer(this.welt, x, y, z, e.blick, Math.min(1.8, w2.weite), ziele, 0.42, t.team); if (nah.ziel && nah.ende < r.ende) r = nah; }
        ende = Math.max(ende, r.ende);
        if (r.ziel) {
          const abfall = r.ende > w2.weite / 2 ? 1 - ((r.ende - w2.weite / 2) / (w2.weite / 2)) * 0.5 : 1;
          let mal = 1;
          if (!Number.isNaN(zielA)) { const h = zielA + zielS * r.ende + z - r.ziel.z; if (h >= 1.25 && h <= 1.7) { mal = 2; kopf.add(r.ziel); } }
          getroffen.set(r.ziel, (getroffen.get(r.ziel) ?? 0) + w2.schaden * abfall * mal);
        }
      }
      for (const [q, s] of getroffen) this.schaden(t, q, Math.round(s), kopf.has(q));
      if (steig !== undefined && !getroffen.size) ende = Math.min(ende, kugelWeg(this.welt, this.hoehe, x0, y0, z, richtung, w2.weite, steig, t.team));
      const ex = x0 + Math.sin(richtung) * ende, ey = y0 + Math.cos(richtung) * ende;
      const ez = steig !== undefined ? z + SCHUSS_H + steig * ende : Number.isNaN(zielA) ? z + 1.3 : z + Math.max(0.2, Math.min(3.5, zielA + zielS * ende));
      this.ereignisse.push(['schuss', t.id, artNr(a2), Math.round(ex * 10) / 10, Math.round(ey * 10) / 10, Math.round(ez * 10) / 10]);
    } else {
      i.pause = w2.pause;
      for (const q of nahTreffer(x, y, z, e.blick, w2, this.ziele(t, 4))) this.schaden(t, q, w2.schaden);
      this.ereignisse.push(['schlag', t.id, artNr(a2)]);
    }
  }

  // ---------- Takt ----------

  schritt() {
    const dt = 1 / TAKT;
    this.tick++;
    this.ereignisse = [];
    if (this.ende) {
      for (const t of this.teilnehmer.values()) { t.warteschlange.forEach((e) => { t.ack = e.seq; }); t.warteschlange.length = 0; }
      return;
    }
    this.zeit += dt;
    this.zone = zoneBei(this.ablauf, this.zeit);
    const flug = flugBei(this.ablauf.flug, this.zeit);
    for (const t of this.teilnehmer.values()) {
      if (t.platz) { t.warteschlange.forEach((e) => { t.ack = e.seq; }); t.warteschlange.length = 0; continue; }
      if (t.imFlug) {
        let springt = flug.anteil >= 1;
        if (t.bot) springt ||= flug.anteil >= t.b!.absprung;
        else {
          for (const e of t.warteschlange) { t.ack = e.seq; t.absicht = e; if (e.springen) springt = true; }
          t.warteschlange.length = 0;
        }
        if (springt) this.abspringen(t);
        else { t.k.x = flug.x; t.k.y = flug.y; t.k.z = flug.z; t.k.blick = t.bot ? flug.kurs : t.absicht.blick; continue; }
      }
      if (t.bot) {
        this.botDenken(t);
        bewegen(t.k, t.absicht, dt, this.welt, this.hoehe, t.team);
        if (!t.k.luft) this.handeln(t, t.absicht);
      } else {
        const e = t.warteschlange.shift();
        // Absprung: wer noch lädt (keine erste Eingabe), hängt in der Luft, statt unbemerkt zu landen (wie im Raid)
        if (!e && t.ack === 0 && t.k.luft) continue;
        if (e) { t.absicht = e; t.ack = e.seq; }
        else t.absicht = { ...t.absicht, springen: false, schuss: false, nutzen: false };
        bewegen(t.k, t.absicht, dt, this.welt, this.hoehe, t.team);
        if (!t.k.luft) this.handeln(t, t.absicht);
        while (t.warteschlange.length > 4) { const x = t.warteschlange.shift()!; t.absicht = x; t.ack = x.seq; bewegen(t.k, x, dt, this.welt, this.hoehe, t.team); if (!t.k.luft) this.handeln(t, x); }
      }
      // die Zone frisst Leben
      if (t.platz === 0 && this.zone.schaden > 0 && draussen(this.zone, t.k.x, t.k.y)) {
        t.leben = Math.max(0, t.leben - this.zone.schaden * dt);
        if (t.leben <= 0) this.ausscheiden(t, null);
      }
    }
  }

  // ---------- Bots ----------

  private lenken(t: Teilnehmer, zx: number, zy: number, tempo: number, nah: number): boolean {
    if (Math.hypot(zx - t.k.x, zy - t.k.y) < nah) return true;
    const soll = Math.atan2(zx - t.k.x, zy - t.k.y);
    const dw = winkel(soll - t.k.blick);
    const eng = Math.abs(dw) > 0.8;
    t.absicht = { ...RUHE, vor: eng ? 0.2 : tempo, rennen: tempo >= 1 && Math.abs(dw) < 0.4, blick: t.k.blick + Math.max(-0.35, Math.min(0.35, dw)) };
    return false;
  }

  /** hängt fest? nach 2 s Ausweichen, nach 5 s auf den nächsten Wegknoten setzen (wie die Raid-Bots) */
  private haenger(t: Teilnehmer, wenn: () => void) {
    const b = t.b!;
    if (this.tick % 30 !== t.id % 30) return;
    const m = b.merk ?? { x: t.k.x, y: t.k.y, haenger: 0 };
    if (Math.hypot(t.k.x - m.x, t.k.y - m.y) < 0.8) {
      m.haenger++;
      if (m.haenger === 2) wenn();
      if (m.haenger >= 5) { const k = this.wege.naechster(t.k.x, t.k.y); if (k >= 0) { t.k.x = this.wege.x[k]; t.k.y = this.wege.y[k]; t.k.z = this.hoehe(t.k.x, t.k.y); } m.haenger = 0; b.route = undefined; b.beute = undefined; b.besuch = undefined; }
    } else m.haenger = 0;
    m.x = t.k.x; m.y = t.k.y; b.merk = m;
  }

  private sichtbar(a: Teilnehmer, o: Teilnehmer) {
    if (Math.abs(a.k.z - o.k.z) > 8) return false;
    return this.welt.strahl(a.k.x, a.k.y, o.k.x, o.k.y, Math.max(a.k.z, o.k.z) + 1.4) >= 0.999;
  }

  /** Will der Bot das haben? (Waffe, solange ein Platz frei ist oder sie besser ist; Munition für seine Waffen; Heilung) */
  private willHaben(t: Teilnehmer, d: Ding): boolean {
    const i = t.inv;
    if (d.art === 'kiste') return true;
    if (istWaffe(d.art)) {
      if (i.waffen.includes(d.art)) return false;
      if (i.waffen.some((w) => w === null)) return true;
      return DINGE[d.art].typ === 'fern' && i.waffen.some((w) => w && DINGE[w].typ === 'nah');
    }
    if (d.art === 'verband' || d.art === 'medkit') return i[d.art] < RUCKSACK_MAX[d.art];
    if (d.art === 'muni_p' || d.art === 'muni_s' || d.art === 'muni_g') return i.waffen.some((w) => w && muniVon(w) === d.art) && i.muni[d.art] < RUCKSACK_MAX[d.art];
    return false;
  }

  private botDenken(t: Teilnehmer) {
    const b = t.b!, dt = 1 / TAKT;
    if (t.k.luft) { this.botFliegen(t); return; }
    if (b.schussPause > 0) b.schussPause -= dt;
    // Beute im Vorbeigehen
    if (this.tick % 10 === t.id % 10) {
      const d = this.naechstesDingBei(t.k.x, t.k.y, t.k.z, 2.2);
      if (d && this.willHaben(t, d)) this.nehmen(t, d);
      const e = this.naechsterEimer(t.k.x, t.k.y, t.k.z, 1.6);
      if (e >= 0) this.eimerDurchsuchen(t, e);
    }
    if (t.inv.heilen > 0) { t.absicht = { ...RUHE, blick: t.k.blick }; return; }
    if (this.botKaempfen(t)) return;
    if (t.leben < 70 && heilenStarten(t.inv, t.leben)) { t.absicht = { ...RUHE, blick: t.k.blick }; return; }
    if (this.botZone(t)) return;
    if (this.botBesuch(t)) return;
    if (this.botBeute(t)) return;
    this.botWandern(t);
  }

  /** In der Luft: Gleiter früh öffnen und zum Landeplatz steuern */
  private botFliegen(t: Teilnehmer) {
    const b = t.b!, k = t.k;
    const ueber = k.z - this.hoehe(k.x, k.y), d = Math.hypot(b.landung.x - k.x, b.landung.y - k.y);
    const soll = Math.atan2(b.landung.x - k.x, b.landung.y - k.y);
    const dw = winkel(soll - k.blick);
    const ueberDach = k.luft === 2 && (this.welt.dachBei(k.x, k.y)?.h ?? -1e9) >= k.z - DACH_LUFT - 0.1;
    // weit weg: schnell; über dem Ziel: langsam kreisen
    const vor = ueberDach ? 0 : d > (ueber / 4.5) * 9 ? 1 : d < 15 ? -1 : 0;
    t.absicht = { ...RUHE, vor, springen: k.luft === 1 && ueber < 175, blick: k.blick + Math.max(-0.06, Math.min(0.06, d < 15 ? 0.04 : dw)) };
  }

  private botKaempfen(t: Teilnehmer): boolean {
    const b = t.b!, i = t.inv;
    // Gegner suchen (alle 6 Takte): der nächste sichtbare im Umkreis 60 m; einen getroffenen Angreifer behält er
    if (this.tick % 6 === t.id % 6) {
      let best: Teilnehmer | null = null, bd = 60;
      for (const o of this.teilnehmer.values()) {
        if (o === t || o.platz || o.imFlug || (o.k.luft && o.k.z - this.hoehe(o.k.x, o.k.y) > 30)) continue;
        const d = Math.hypot(o.k.x - t.k.x, o.k.y - t.k.y);
        if (d < bd && this.sichtbar(t, o)) { bd = d; best = o; }
      }
      if (best) {
        if (b.gegner !== best.id) { b.gegner = best.id; b.reakt = 0.35 + (1 - b.koennen) * 0.6 + this.zufall() * 0.3; }
        b.zuletztGesehen = this.zeit;
      } else if (b.gegner !== undefined && this.zeit - b.zuletztGesehen > 4) b.gegner = undefined;
    }
    const g = b.gegner !== undefined ? this.teilnehmer.get(b.gegner) : undefined;
    if (!g || g.platz || g.imFlug) { b.gegner = undefined; return false; }
    const dx = g.k.x - t.k.x, dy = g.k.y - t.k.y, d = Math.hypot(dx, dy);
    // Waffe wählen: Fernwaffe mit Patronen passend zum Abstand, sonst Nahkampf, sonst Fäuste
    let wahl = -1, wert = -1;
    i.waffen.forEach((w, k) => {
      if (!w) return;
      const info = DINGE[w], m = muniVon(w);
      let s = 0;
      if (info.typ === 'fern') {
        if (i.magazin[k] <= 0 && (!m || i.muni[m] <= 0)) return;
        s = w === 'schrot' ? (d < 12 ? 9 : d < 22 ? 4 : 1) : w === 'gewehr' ? (d > 25 ? 9 : 5) : (d < 40 ? 7 : 4);
      } else s = d < 3 ? 6 : 0.5;
      if (s > wert) { wert = s; wahl = k; }
    });
    const art = wahl >= 0 ? i.waffen[wahl]! : 'faust';
    const fern = DINGE[art].typ === 'fern';
    // nur Fäuste/Klinge gegen einen Schützen auf Abstand: nicht anlegen, lieber weiter Beute suchen
    if (!fern && d > 14) return false;
    const e: Eingabe = { ...RUHE, blick: t.k.blick, zielen: fern };
    if (wahl >= 0 && wahl !== i.hand) e.platz = wahl + 1;
    // Zielen: Fehler wird alle 10 Takte neu gewürfelt (wackelt nicht jedes Bild), größer auf Distanz und bei schwachen Bots
    if (this.tick % 10 === t.id % 10) {
      const quer = Math.hypot(g.k.vx, g.k.vy) > 2 ? 0.05 : 0;
      b.fehler = (this.zufall() - 0.5) * 2 * (0.035 + (1 - b.koennen) * 0.07 + d * 0.0012 + quer);
    }
    const soll = Math.atan2(dx, dy) + b.fehler;
    const dw = winkel(soll - t.k.blick);
    e.blick = t.k.blick + Math.max(-0.22, Math.min(0.22, dw));
    // Ausweichen: seitlich, Richtung wechselt alle 0,8–2 s
    b.seitZeit -= 1 / TAKT;
    if (b.seitZeit <= 0) { b.seit = this.zufall() < 0.5 ? -1 : 1; b.seitZeit = 0.8 + this.zufall() * 1.2; }
    if (fern) {
      const [nah, weit] = art === 'schrot' ? [4, 10] : art === 'gewehr' ? [18, 45] : [7, 22];
      e.vor = d > weit ? 1 : d < nah ? -0.7 : 0;
      e.seit = d > weit ? b.seit * 0.4 : b.seit * 0.8;
      if (b.reakt > 0) b.reakt -= 1 / TAKT;
      else if (Math.abs(dw) < 0.12 && b.schussPause <= 0 && i.laden <= 0) {
        e.schuss = true;
        // Bots schießen langsamer als die Waffe kann (sonst leert eine Pistole in 4 s das ganze Leben)
        b.schussPause = Math.max(DINGE[art].waffe!.pause, art === 'gewehr' ? 1.6 : art === 'schrot' ? 1.1 : 0.55) + this.zufall() * 0.25;
        e.zielS = 0; e.zielA = (this.zufall() < 0.12 * b.koennen ? 1.5 : 1.15) + g.k.z - t.k.z;
      }
      if (i.magazin[i.hand] <= 0 && i.laden <= 0 && wahl === i.hand) e.nachladen = !t.alt.nachladen;
    } else {
      e.vor = d > 1.5 ? 1 : 0; e.rennen = d > 3; e.seit = 0;
      if (d < 1.9 && Math.abs(dw) < 0.5) e.schuss = true;
    }
    t.absicht = e;
    return true;
  }

  /** Zone: rechtzeitig in den (nächsten) Kreis */
  private botZone(t: Teilnehmer): boolean {
    const b = t.b!, z = this.zone;
    const ziel = z.naechster && (z.schrumpft || z.rest < 25) ? z.naechster : { x: z.x, y: z.y, r: z.r };
    const d = Math.hypot(t.k.x - ziel.x, t.k.y - ziel.y), rand = Math.max(4, ziel.r * 0.8 - 6);
    if (d < rand && !draussen(z, t.k.x, t.k.y)) { if (b.route) b.route = undefined; return false; }
    b.besuch = undefined; b.beute = undefined;
    if (!b.route || Math.hypot(b.route.zx - ziel.x, b.route.zy - ziel.y) > 5) {
      if (this.tick % 15 !== t.id % 15) { this.lenken(t, ziel.x, ziel.y, 1, 1); return true; }
      const von = this.wege.naechster(t.k.x, t.k.y), nach = this.wege.naechster(ziel.x, ziel.y);
      const knoten = von >= 0 && nach >= 0 ? this.wege.route(von, nach) : null;
      b.route = { knoten: knoten ?? [], i: 0, zx: ziel.x, zy: ziel.y };
    }
    const r = b.route;
    if (r.i < r.knoten.length) {
      const k = r.knoten[r.i];
      if (this.lenken(t, this.wege.x[k], this.wege.y[k], 1, 2)) r.i++;
    } else if (this.lenken(t, ziel.x, ziel.y, 1, 1)) { b.route = undefined; return false; }
    this.haenger(t, () => { b.route = undefined; });
    return true;
  }

  /** Beute in Sichtweite ansteuern: Dinge, Kisten, Mülleimer */
  private botBeute(t: Teilnehmer): boolean {
    const b = t.b!;
    if (b.beute) {
      const z = b.beute;
      z.zeit += 1 / TAKT;
      const noch = z.art === 'ding' ? this.dinge.has(z.id) : !this.eimerDurchsucht.has(z.id);
      if (!noch || z.zeit > 12) { b.verworfen.add(`${z.art}${z.id}`); b.beute = undefined; return false; }
      if (this.lenken(t, z.x, z.y, 0.9, z.art === 'eimer' ? 1.2 : 1.0)) {
        if (z.art === 'ding') { const d = this.dinge.get(z.id); if (d) this.nehmen(t, d); }
        else this.eimerDurchsuchen(t, z.id);
        b.verworfen.add(`${z.art}${z.id}`); b.beute = undefined;
        return false;
      }
      this.haenger(t, () => { b.verworfen.add(`${z.art}${z.id}`); b.beute = undefined; });
      return true;
    }
    if (this.tick % 15 !== t.id % 15) return false;
    let best: { art: 'ding' | 'eimer'; id: number; x: number; y: number } | null = null, bd = 32;
    const sicht = (x: number, y: number, z: number) => Math.abs(z - t.k.z) < 1.5 && this.welt.strahl(t.k.x, t.k.y, x, y, t.k.z + 0.9) >= 0.999;
    for (const d of this.dingeBei(t.k.x, t.k.y, bd)) {
      if (d.art === 'kiste_offen' || b.verworfen.has(`ding${d.id}`) || !this.willHaben(t, d)) continue;
      const a = Math.hypot(d.x - t.k.x, d.y - t.k.y);
      if (a < bd && sicht(d.x, d.y, d.z)) { bd = a; best = { art: 'ding', id: d.id, x: d.x, y: d.y }; }
    }
    const cx = Math.floor(t.k.x / 8), cy = Math.floor(t.k.y / 8);
    for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) for (const e of this.eimerRaster.get((cx + i + 4096) * 8192 + cy + j + 4096) ?? []) {
      if (this.eimerDurchsucht.has(e) || b.verworfen.has(`eimer${e}`)) continue;
      const [ex, ey, ez] = this.eimer[e], a = Math.hypot(ex - t.k.x, ey - t.k.y);
      if (a < bd && sicht(ex, ey, ez - 1)) { bd = a; best = { art: 'eimer', id: e, x: ex, y: ey }; }
    }
    if (!best) return false;
    b.beute = { ...best, zeit: 0 };
    return true;
  }

  /** Haus in der Nähe aussuchen und Besuch planen (aus dem Raid-Raum übernommen) */
  private hausBesuchPlanen(t: Teilnehmer) {
    const hs = this.haeuser, b = t.b!;
    if (!hs) return;
    let best = -1, bd = 26;
    for (const h of hs.nahe(t.k.x, t.k.y, 26)) {
      if (b.besucht.has(h)) continue;
      const tu = hs.tuerVon(h), d = Math.hypot(tu.x - t.k.x, tu.y - t.k.y);
      if (d < bd) { bd = d; best = h; }
    }
    if (best < 0) return;
    b.besucht.add(best);
    const tu = hs.tuerVon(best);
    const punkte: { x: number; y: number; nehmen: boolean }[] = [
      { x: tu.x - tu.nx * 1.8, y: tu.y - tu.ny * 1.8, nehmen: false }, { x: tu.x, y: tu.y, nehmen: false }, { x: tu.x + tu.nx * 1.6, y: tu.y + tu.ny * 1.6, nehmen: false }];
    const innen: { x: number; y: number; d: number }[] = [];
    for (const d of this.dingeBei(tu.x, tu.y, 30)) if (d.art !== 'kiste_offen' && hs.bei(d.x, d.y) === best) innen.push({ x: d.x, y: d.y, d: Math.hypot(d.x - tu.x, d.y - tu.y) });
    innen.sort((a, c) => a.d - c.d);
    for (const p of innen.slice(0, 4)) punkte.push({ x: p.x, y: p.y, nehmen: true });
    if (punkte.length === 3) return;
    punkte.push({ x: punkte[2].x, y: punkte[2].y, nehmen: false }, { x: punkte[1].x, y: punkte[1].y, nehmen: false }, { x: punkte[0].x, y: punkte[0].y, nehmen: false });
    const route = wegDurchLuecken(this.welt, luecken(hs, best), punkte, hs.boden[best] + 1, (x, y) => ({ x, y, nehmen: false }));
    b.besuch = { punkte: route, i: 0, zeit: 0, mx: t.k.x, my: t.k.y, haenger: 0, haus: best };
  }

  private botBesuch(t: Teilnehmer): boolean {
    const b = t.b!, s = b.besuch;
    if (!s) return false;
    s.zeit += 1 / TAKT;
    const p = s.punkte[s.i];
    const d = Math.hypot(p.x - t.k.x, p.y - t.k.y);
    if (p.nehmen && d < 1.7) {
      const ding = this.naechstesDingBei(p.x, p.y, t.k.z, 0.6);
      if (ding && this.willHaben(t, ding)) this.nehmen(t, ding);
      s.i++;
    } else if (!p.nehmen && d < 0.7) s.i++;
    if (this.tick % 15 === t.id % 15) {
      if (Math.hypot(t.k.x - s.mx, t.k.y - s.my) < 0.4) { if (++s.haenger >= 3) { s.i++; s.haenger = 0; } } else s.haenger = 0;
      s.mx = t.k.x; s.my = t.k.y;
    }
    if (s.i >= s.punkte.length || s.zeit > 40) { b.besuch = undefined; b.ziel = this.wege.naechster(t.k.x, t.k.y); b.vorher = -1; return false; }
    const q = s.punkte[s.i];
    const soll = Math.atan2(q.x - t.k.x, q.y - t.k.y), dw = winkel(soll - t.k.blick);
    t.absicht = { ...RUHE, vor: Math.abs(dw) > 0.8 ? 0.2 : 0.85, blick: t.k.blick + Math.max(-0.35, Math.min(0.35, dw)) };
    return true;
  }

  /** Über das Wegenetz streifen, dabei Häuser besuchen; eher zur Zonenmitte hin */
  private botWandern(t: Teilnehmer) {
    const b = t.b!;
    if (b.pause && b.pause > 0) { b.pause -= 1 / TAKT; t.absicht = { ...RUHE, blick: t.k.blick + 0.02 }; return; }
    if (b.ziel === undefined || b.ziel < 0) { b.ziel = this.wege.naechster(t.k.x, t.k.y); b.vorher = -1; }
    if (b.ziel < 0) return;
    const zx = this.wege.x[b.ziel], zy = this.wege.y[b.ziel];
    if (Math.hypot(zx - t.k.x, zy - t.k.y) < 1.5) {
      // nächster Knoten: unter den Nachbarn bevorzugt Richtung Zonenmitte
      const nb = this.wege.nachbarn[b.ziel] ?? [];
      const z = this.zone;
      let wahl = this.wege.weiter(b.ziel, b.vorher ?? -1, this.zufall);
      if (nb.length > 1 && this.zufall() < 0.5) {
        let bw = Infinity;
        for (const n of nb) { if (n === b.vorher) continue; const w = Math.hypot(this.wege.x[n] - z.x, this.wege.y[n] - z.y) + this.zufall() * 30; if (w < bw) { bw = w; wahl = n; } }
      }
      b.vorher = b.ziel; b.ziel = wahl;
      if (this.zufall() < 0.03) b.pause = 0.5 + this.zufall() * 1.5;
      else if (this.zufall() < 0.4) this.hausBesuchPlanen(t);
      return;
    }
    this.lenken(t, zx, zy, 1, 1.5);
    this.haenger(t, () => { const z = b.vorher !== undefined && b.vorher >= 0 ? b.vorher : this.wege.weiter(b.ziel!, -1, this.zufall); b.vorher = b.ziel; b.ziel = z; });
  }

  // ---------- Netz ----------

  steckbriefe(): Steckbrief[] {
    return [...this.teilnehmer.values()].map(({ id, name, skin, team, bot }) => ({ id, name, skin, team, bot }));
  }
  imFlugzeug(): number[] { return [...this.teilnehmer.values()].filter((t) => t.imFlug).map((t) => t.id); }

  zeilen(): SpielerZeile[] {
    return [...this.teilnehmer.values()].map((t) => {
      const a = t.absicht;
      const bits = (t.k.amBoden ? BIT.BODEN : 0) | (a.zielen ? BIT.ZIELT : 0) | (t.inv.heilen > 0 ? BIT.HEILT : 0) | (t.inv.laden > 0 ? BIT.LAEDT : 0)
        | (t.platz ? BIT.TOT : 0) | (t.k.luft === 1 ? BIT.FALL : t.k.luft === 2 ? BIT.GLEIT : t.k.luft === 3 ? BIT.FALL | BIT.GLEIT : 0) | (artNr(aktiveWaffe(t.inv)) << 8);
      const z: SpielerZeile = [t.id, t.k.x, t.k.y, t.k.z, t.k.blick, t.k.vx, t.k.vy, t.k.vz, bits, Math.ceil(t.leben)];
      if (t.k.rutsch) z.push(0, 0, t.k.rutsch); // 22.12.: Rutschen (rutschen.ts), 13. Feld wie im Raid
      return z;
    });
  }
}

export type { Absicht };
