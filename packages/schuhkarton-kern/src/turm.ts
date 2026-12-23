/**
 * Weg 1: Turm aus drei Möbeln an einer Außenwand, dazu ein Seil.
 *
 * Aufgabe: Erkennen, was aufeinandersteht, das Seil anbringen, klettern lassen, bei Stößen einstürzen.
 *
 * Aktionen: { art: 'benutzen' } mit getragenem Möbel am Turm setzt eine Stufe (nur MOEBEL.stufe), mit
 *   'seil' im Material bringt es das Seil an; { art: 'halten', an: true } am fertigen Turm klettert.
 *   Wird vor moebel.ts gefragt und darf nur zugreifen, wenn die Figur wirklich am Turm steht.
 * Schreibt: welt.wege.turm, Moebel.auf und y, Mensch.zustand 'klettert', material (Seil verbraucht);
 *   oben angekommen aufDenTisch() aus welt.ts.
 * Meldet: turmStufe, turmFertig, turmFaellt, draussen ({ weg: 'turm' }). Geräusche: klettern, fallen.
 * Zahlen: TURM, TURM_WEG, MOEBEL. Einsturz: alien.kippt, oder ein Möbel des Turms wird gegriffen.
 *
 * Wie es gemeint ist:
 *  - Unten steht irgendein Möbel mit `stufe` nah an der linken, rechten oder vorderen Wand (gezogen oder
 *    getragen, das macht moebel.ts); die Rückwand taugt nicht, sie grenzt an nichts, was `Wand` kennt.
 *  - Nur Getragenes kommt oben darauf. Der Turm ergibt sich aus Moebel.auf, nicht aus eigener Buchführung.
 *  - Nimmt eine Figur das oberste Möbel wieder herunter, schrumpft er. Jeder andere Griff wirft ihn um, und
 *    das Seil ist dann verloren.
 *  - Eine abgehobene Wand ändert nichts. Sonst hielte das Alien sie einfach hoch, und der Weg wäre tot.
 *
 * Hier liegen auch die Handgriffe, die alle drei Wege brauchen: hinaus() und benommen().
 */
import { darfLaufen } from './bewegung.js';
import { HAUS, grundflaeche, hausGrenzen, klemme, ueberlappen, umfeldFuer } from './haus.js';
import type {
  Aktion, Fluchtweg, Json, Kontext, Mensch, MenschId, Moebel, Punkt, Rechteck, RegelteilFabrik, Turm, Wand, Welt,
} from './typen.js';
import { aufDenTisch, freierPlatz, loslassen, menschAnSitz, moebelVon } from './welt.js';
import { MENSCH, MOEBEL, TURM, TURM_WEG } from './werte.js';

// ---------------------------------------------------------------- Für alle drei Wege

/** Abstand einer Figur vom Rand eines Rechtecks, 0 wenn sie darauf steht. */
export const abstand = (p: Punkt, k: Rechteck): number =>
  Math.hypot(p.x - klemme(p.x, k.x - k.b / 2, k.x + k.b / 2), p.z - klemme(p.z, k.z - k.t / 2, k.z + k.t / 2));

/** Steht frei im Haus und hat die Hände frei. */
export const haendeFrei = (f: Mensch): boolean => f.ort === 'haus' && darfLaufen(f) && f.versteckIn === null && f.traegt === null && f.zieht === null;

/** Die Figur kommt auf dem Schreibtisch heraus. Der Weg wird gemerkt, damit der Becher den richtigen schließt. */
export function hinaus(k: Kontext, f: Mensch, weg: Fluchtweg, ort: Punkt): void {
  aufDenTisch(k.welt, f, ort);
  f.weg = weg;
  k.melde({ art: 'draussen', mensch: f.id, weg: weg.art });
}

/**
 * Sitzt kurz zusammengekauert da und kann nicht laufen. Einen eigenen Zustand gibt es dafür nicht: 'versteckt'
 * ohne `versteckIn` hält die Figur fest, ohne sie vor dem Alien zu verbergen (sicht.ts fragt nur versteckIn).
 */
export function benommen(welt: Welt, f: Mensch, dauer: number): void {
  f.zustand = 'versteckt';
  f.zustandBis = welt.zeit + dauer;
}
const wiederWach = (welt: Welt): void => {
  for (const f of welt.menschen) {
    if (f.zustand !== 'versteckt' || f.versteckIn !== null || f.zustandBis === 0 || f.zustandBis > welt.zeit) continue;
    f.zustand = 'steht';
    f.zustandBis = 0;
  }
};

// ---------------------------------------------------------------- Erkennen

/** Unberührt: niemand zieht, trägt, hält oder prüft es. */
const inRuhe = (welt: Welt, m: Moebel): boolean =>
  !m.inDerHand && m.getragenVon === null && m.gezogenVon.length === 0 && welt.alien.prueft?.moebel !== m.id;

/** Die Außenwand, an der dieses Möbel steht, oder null. */
function wandAn(welt: Welt, m: Moebel): Wand | null {
  const g = hausGrenzen(welt.zimmer), r = grundflaeche(m);
  const luft: [Wand, number][] = [['links', r.x - r.b / 2 - g.x0], ['rechts', g.x1 - r.x - r.b / 2], ['vorn', g.z1 - r.z - r.t / 2]];
  const [wand, frei] = luft.reduce((a, b) => (b[1] < a[1] ? b : a));
  return frei <= TURM.wandAbstand && frei >= -TURM.wandAbstand ? wand : null;
}

/** Taugt als unterste Stufe. Eine Kiste mit jemandem darin nicht, der käme sonst nicht mehr heraus. */
const taugtUnten = (welt: Welt, m: Moebel): boolean =>
  MOEBEL[m.art].stufe && m.auf === null && m.y < TURM_WEG.spiel && inRuhe(welt, m)
  && !welt.menschen.some((f) => f.versteckIn === m.id) && wandAn(welt, m) !== null;

/** Was auf diesem Möbel übereinandersteht, von unten nach oben. */
function stapel(welt: Welt, unten: Moebel): Moebel[] {
  const reihe = [unten];
  while (reihe.length < TURM.stufen) {
    const oben = welt.moebel.find((m) => m.auf === reihe.at(-1)!.id && MOEBEL[m.art].stufe && inRuhe(welt, m));
    if (!oben) break;
    reihe.push(oben);
  }
  return reihe;
}

const leererTurm = (): Turm => ({ stufen: [], ort: null, wand: 'rechts', seil: false, fertig: false });

/** Trägt ein, was gerade aufeinandersteht, und meldet, was dazukam. */
function eintragen(k: Kontext, unten: Moebel): void {
  const { turm } = k.welt.wege;
  const reihe = stapel(k.welt, unten);
  if (reihe.length < 2) return;
  const vorher = turm.stufen.length, warFertig = turm.fertig;
  turm.stufen = reihe.map((m) => m.id);
  turm.ort = { x: unten.x, z: unten.z };
  if (vorher === 0) turm.wand = wandAn(k.welt, unten)!;
  turm.fertig = turm.seil && reihe.length === TURM.stufen;
  if (reihe.length > vorher) k.melde({ art: 'turmStufe', stufen: reihe.length });
  if (turm.fertig && !warFertig) k.melde({ art: 'turmFertig' });
}

// ---------------------------------------------------------------- Fallen

/** Legt ein Möbel auf den nächsten freien Fleck am Boden, in wachsenden Ringen gesucht wie freierPlatz(). */
function zuBoden(welt: Welt, m: Moebel): void {
  m.auf = null;
  m.y = 0;
  const { grenzen: g, hindernisse } = umfeldFuer('haus', welt.zimmer, welt.moebel, m.id);
  const r = grundflaeche(m);
  const mitte = { x: klemme(m.x, g.x0 + r.b / 2, g.x1 - r.b / 2), z: klemme(m.z, g.z0 + r.t / 2, g.z1 - r.t / 2) };
  const frei = (x: number, z: number): boolean => x - r.b / 2 >= g.x0 && x + r.b / 2 <= g.x1 && z - r.t / 2 >= g.z0 && z + r.t / 2 <= g.z1
    && !hindernisse.some((h) => ueberlappen({ ...r, x, z }, h));
  for (let ring = 0; ring <= HAUS.zimmerBreite; ring += MENSCH.radius) {
    for (let i = 0; i < 16; i++) {
      const w = (i / 16) * Math.PI * 2, x = mitte.x + Math.sin(w) * ring, z = mitte.z + Math.cos(w) * ring;
      if (frei(x, z)) { m.x = x; m.z = z; return; }
    }
  }
  Object.assign(m, mitte);
}

/** Alles fällt. Wer oben ist, fällt weich und ist kurz benommen. Auch tischflucht.ts ruft das, wenn der Weg zu ist. */
export function turmFaellt(k: Kontext): void {
  const { welt } = k, { turm } = welt.wege;
  if (turm.stufen.length === 0) return;
  const ort = turm.ort!, stufen = turm.stufen;
  welt.wege.turm = leererTurm();
  for (const id of stufen) {
    const m = moebelVon(welt, id);
    if (!m || (m.auf === null && m.y < TURM_WEG.spiel)) continue;
    m.auf = null;
    // Was schon jemand in der Hand hat, führt der weiter.
    if (!m.inDerHand && m.getragenVon === null) zuBoden(welt, m);
  }
  for (const f of welt.menschen) {
    if (f.zustand !== 'klettert') continue;
    loslassen(welt, f);
    f.y = 0;
    Object.assign(f, freierPlatz(welt, 'haus', f));
    benommen(welt, f, TURM_WEG.benommen);
  }
  k.geraeusch('fallen', ort.x, ort.z, TURM_WEG.laermFallen);
  k.melde({ art: 'turmFaellt' });
}

/** Steht noch alles, wie es stand? Ein heruntergenommenes oberstes Möbel zählt nicht als Stoß. */
function pruefeStand(k: Kontext): void {
  const { welt } = k, { turm } = welt.wege;
  const oben = moebelVon(welt, turm.stufen.at(-1)!);
  const nehmer = welt.menschen.find((f) => f.id === oben?.getragenVon);
  const reihe = nehmer ? turm.stufen.slice(0, -1) : turm.stufen;
  const steht = reihe.every((id, i) => {
    const m = moebelVon(welt, id);
    return m !== undefined && inRuhe(welt, m) && m.auf === (i === 0 ? null : reihe[i - 1])
      && Math.hypot(m.x - turm.ort!.x, m.z - turm.ort!.z) <= TURM_WEG.spiel;
  });
  // Wächst das Haus, ist die rechte Außenwand auf einmal eine Zwischenwand: Der Turm verliert seinen Halt.
  const unten = moebelVon(welt, reihe[0]!);
  if (!steht || !unten || welt.alien.kippt !== null || wandAn(welt, unten) !== turm.wand) return turmFaellt(k);
  if (!nehmer) return;
  oben!.auf = null;
  turm.stufen = reihe;
  turm.fertig = false;
  if (reihe.length >= 2) return;
  if (turm.seil) nehmer.material.push('seil');
  welt.wege.turm = leererTurm();
}

// ---------------------------------------------------------------- Was der Knopf hier täte

type Tun = { was: 'stufe'; auf: Moebel; moebel: Moebel } | { was: 'seil' } | { was: 'klettern' };

function moeglich(k: Kontext, f: Mensch, ziel?: number): Tun | null {
  const { welt } = k, { turm } = welt.wege;
  if (f.ort !== 'haus' || !darfLaufen(f) || f.versteckIn !== null || f.zieht !== null) return null;
  const inReichweite = (m: Moebel): boolean => abstand(f, grundflaeche(m)) <= MENSCH.reichweite;
  const traegt = moebelVon(welt, f.traegt);
  if (traegt) {
    if (!MOEBEL[traegt.art].stufe || turm.stufen.length >= TURM.stufen) return null;
    // Es gibt nur einen Turm: Steht schon einer, kommt nichts auf ein anderes Möbel.
    const unten = welt.moebel
      .filter((m) => (turm.stufen.length ? m.id === turm.stufen[0] : m.id !== traegt.id && taugtUnten(welt, m)) && inReichweite(m))
      .sort((a, b) => abstand(f, grundflaeche(a)) - abstand(f, grundflaeche(b)) || a.id - b.id)[0];
    if (!unten) return null;
    const auf = stapel(welt, unten).at(-1)!;
    if (ziel !== undefined && ziel !== unten.id && ziel !== auf.id && ziel !== traegt.id && !turm.stufen.includes(ziel)) return null;
    return { was: 'stufe', auf, moebel: traegt };
  }
  const unten = moebelVon(welt, turm.stufen[0] ?? null);
  if (!unten || !inReichweite(unten) || (ziel !== undefined && !turm.stufen.includes(ziel))) return null;
  if (turm.fertig) return welt.menschen.some((g) => g.zustand === 'klettert') ? null : { was: 'klettern' };
  return turm.stufen.length === TURM.stufen && !turm.seil && f.material.includes('seil') ? { was: 'seil' } : null;
}

export const turm: RegelteilFabrik = () => {
  /** Wer gerade klettert: wie weit und von wo. Das Seil trägt immer nur eine Figur. */
  const kletternde = new Map<MenschId, { anteil: number; von: Punkt; laerm: number }>();

  function klettern(k: Kontext, f: Mensch, dt: number): void {
    const { welt } = k, { turm: t } = welt.wege, stand = kletternde.get(f.id)!;
    stand.anteil += (f.haelt ? 1 : -TURM_WEG.abFaktor) * (dt / TURM.kletterZeit);
    if (stand.anteil <= 0) {
      kletternde.delete(f.id);
      f.y = 0;
      f.zustand = 'steht';
      Object.assign(f, freierPlatz(welt, 'haus', stand.von));
      return;
    }
    const g = hausGrenzen(welt.zimmer), ort = t.ort!, weit = TURM_WEG.hinaus;
    if (stand.anteil >= 1 - 1e-9) {
      kletternde.delete(f.id);
      const draussen = t.wand === 'links' ? { x: g.x0 - weit, z: ort.z } : t.wand === 'rechts' ? { x: g.x1 + weit, z: ort.z } : { x: ort.x, z: g.z1 + weit };
      hinaus(k, f, { art: 'turm', tunnel: null }, draussen);
      return;
    }
    const krone = t.wand === 'links' ? { x: g.x0, z: ort.z } : t.wand === 'rechts' ? { x: g.x1, z: ort.z } : { x: ort.x, z: g.z1 };
    f.x = stand.von.x + (krone.x - stand.von.x) * stand.anteil;
    f.z = stand.von.z + (krone.z - stand.von.z) * stand.anteil;
    f.y = HAUS.wandHoehe * stand.anteil;
    stand.laerm -= dt;
    if (stand.laerm <= 0) {
      stand.laerm += TURM_WEG.laermTakt;
      k.geraeusch('klettern', f.x, f.z, TURM_WEG.laermKlettern, f.id);
    }
  }

  return {
    name: 'turm',
    start() {},
    schritt(k, dt) {
      const { welt } = k;
      wiederWach(welt);
      if (welt.wege.turm.stufen.length) pruefeStand(k);
      if (welt.alien.kippt === null) {
        // Auch was ein anderer Regelteil gestapelt hat, ist ein Turm.
        const unten = welt.wege.turm.stufen.length
          ? moebelVon(welt, welt.wege.turm.stufen[0]!)
          : welt.moebel.find((m) => taugtUnten(welt, m) && stapel(welt, m).length >= 2);
        if (unten) eintragen(k, unten);
      }
      for (const f of welt.menschen) {
        if (!kletternde.has(f.id)) continue;
        // Gestürzt oder vom Alien gepflückt: Dann führt jemand anderes die Figur.
        if (f.zustand !== 'klettert') kletternde.delete(f.id);
        else klettern(k, f, dt);
      }
    },
    handeln(k, sitz, aktion: Aktion) {
      const f = menschAnSitz(k.welt, sitz);
      if (!f || (aktion.art !== 'benutzen' && aktion.art !== 'halten')) return false;
      // Auf dem Seil gehört der Knopf dem Klettern; ob gehalten wird, hat runde.ts schon eingetragen.
      if (kletternde.has(f.id) && f.zustand === 'klettert') return true;
      const tun = moeglich(k, f, aktion.ziel);
      if (!tun) return false;
      if (aktion.art === 'halten') {
        if (!aktion.an || tun.was !== 'klettern') return false;
        const ort = k.welt.wege.turm.ort!;
        kletternde.set(f.id, { anteil: 0, von: { x: f.x, z: f.z }, laerm: 0 });
        f.zustand = 'klettert';
        f.zustandBis = 0;
        f.winkel = Math.atan2(ort.x - f.x, ort.z - f.z);
        return true;
      }
      if (tun.was === 'klettern') return false;
      if (tun.was === 'seil') {
        f.material.splice(f.material.indexOf('seil'), 1);
        k.welt.wege.turm.seil = true;
      } else {
        const { auf, moebel } = tun;
        Object.assign(moebel, { x: auf.x, z: auf.z, y: auf.y + MOEBEL[auf.art].h, auf: auf.id, getragenVon: null });
        f.traegt = null;
      }
      eintragen(k, tun.was === 'seil' ? moebelVon(k.welt, k.welt.wege.turm.stufen[0]!)! : bodenVon(k.welt, tun.auf));
      return true;
    },
    // Nichts davon unter `alle`: Das bekäme auch ein schlafendes Alien. Den Turm selbst schickt sicht.ts.
    sicht(k) {
      const kann: Record<string, Json> = {};
      for (const f of k.welt.menschen) {
        const tun = moeglich(k, f);
        if (tun) kann[f.id] = tun.was;
      }
      return { nurMenschen: { kann, klettert: [...kletternde].map(([mensch, s]) => ({ mensch, anteil: Math.round(s.anteil * 100) / 100 })) } };
    },
  };
};

function bodenVon(welt: Welt, m: Moebel): Moebel {
  let unten = m;
  for (let i = 0; i < TURM.stufen && unten.auf !== null; i++) unten = moebelVon(welt, unten.auf) ?? unten;
  return unten;
}
