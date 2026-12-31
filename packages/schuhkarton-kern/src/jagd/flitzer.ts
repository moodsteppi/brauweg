/**
 * Der Flitzer: ein Spielzeugauto, mit dem Menschen durchs Haus fahren. Es steht in jeder Runde irgendwo anders auf dem Boden.
 *
 * Aktionen: { art: 'tun' } daneben: einsteigen, wenn es steht. Darin: aussteigen; war es in Fahrt, rollt es ohne ihn weiter. Solange jemand darin sitzt, gilt der
 *   Knopf nichts anderem (tun.ts).
 * Wie es fährt, steht in bewegung.ts (fahren): Auch das Gerät des Fahrers rechnet damit voraus. Es ist viel schneller als ein Mensch zu Fuß, passt aber in kein
 * Mauseloch und kein Versteck, und wer damit rast, ist laut (horchen.ts, krach.ts).
 * Was das Alien damit tut:
 * - Hochheben (alien-hand.ts). Sitzt jemand darin, hängt er mit in der Hand, als hätte sie ihn gepackt: Er zappelt sich frei oder landet im Schuhkarton.
 *   Das Auto behält sie, bis sie es abstellt oder wirft.
 * - Schlagen (schlag.ts): Die Schockwelle wirft den Fahrer hinaus wie jeden anderen, und das Auto bekommt einen Stoß.
 * - Werfen (fangen.ts): mit Fahrer oder ohne. Beim ersten Aufprall fliegt der Fahrer hinaus. Leer reißt es um, wem es zu nahe kommt.
 * Kaputt geht es nie, und es liegt nie im Schuhkarton (FLITZERSPERREN in arena.ts).
 *
 * Hinaus fährt man durch die offene Katzenklappe, ohne auszusteigen, und dahinter über die Autostrecke bis zur Schranke (autostrecke.ts). Dort ist man frei, und das Auto ist mit weg. Wer im
 * Garten gefangen wird oder aussteigt, lässt es stehen, und jeder kann es dort wieder nehmen. Braucht es draußen lange keiner mehr, steht es wieder an seinem Platz vom Anfang, nach einer Flucht auch.
 *
 * Schreibt: welt.flitzer, alien.flitzer, von seinem Fahrer Ort, Zustand und `fahrt`. Meldet: einsteigen, aussteigen, flitzerHoch, flitzerWurf, flitzerKracht,
 * geworfen, flitzerHeim. Zahlen: FLITZER.
 */
import { DURCHGAENGE, HAUSTUERKLAPPE, INNEN, KAESTEN, STREICHE, aufAutostrecke, bisKarton, drinnen, flaecheUnter, flitzerKoerper, freieSicht, istFrei, kreisGegen, stehtImWeg } from './arena.js';
import { pause } from './alien-hand.js';
import { TUERLOCH, imTuerloch } from './autostrecke.js';
import { lauffigurVon, menschSchritt, neueLauffigur } from './bewegung.js';
import { freieStelle } from './fangen.js';
import { laesstSichUmwerfen } from './schlag.js';
import { stadtDavor } from './stadt.js';
import { vorFlitzer } from './tun.js';
import { lochBei } from './tunnel.js';
import type { Aktion, Flitzer, Kontext, Mensch, MenschId, Punkt, Punkt3, RegelteilFabrik, Teilsicht, Welt } from './typen.js';
import { menschAnSitz, menschVon, schleudere, versetze, wirfUm } from './welt.js';
import { DINGWERTE, FLITZER, MENSCH, SCHLAG, WURF } from './werte.js';

const abstand = (a: Punkt, b: Punkt): number => Math.hypot(a.x - b.x, a.z - b.z);

// ---------------------------------------------------------------- Was die anderen Regelteile damit tun

/** Steht oder rollt es leer in diesem Umkreis, ohne Mauer dazwischen? */
export const flitzerBei = ({ flitzer: fl }: Pick<Welt, 'flitzer'>, p: Punkt, weite: number): Flitzer | null =>
  (fl && fl.fahrer === null && (fl.lage === 'steht' || fl.lage === 'rollt') && abstand(fl, p) <= weite && freieSicht(p, fl) ? fl : null);

/** Hier hängt es unter der Hand, auf derselben Höhe wie ein Mensch: Sitzt einer darin, passt er hinein. */
const unterDerHand = ({ x, y, z }: Punkt3): Punkt3 => ({ x, y: Math.max(0, y - MENSCH.hoehe), z });

/** In die Hand. `f`: Wer darin sitzt, den hat sie damit auch; das trägt alien-hand.ts ein. */
export function nimmFlitzer(k: Kontext, f: Mensch | null): void {
  const { welt } = k, fl = welt.flitzer!;
  welt.alien.flitzer = { seit: welt.zeit };
  if (f) f.fahrt = { tempo: 0 };
  fl.lage = 'hand';
  k.melde({ art: 'flitzerHoch', mensch: f?.id ?? null, x: fl.x, y: fl.y, z: fl.z });
}

/** Von hier aus fliegt es los, ohne in etwas zu stecken. */
export const abwurfplatz = ({ welt, fest }: Kontext): Punkt3 => freieStelle(flitzerKoerper(fest, welt.dinge, null), unterDerHand(welt.alien.hand), FLITZER.radius);
/** Ab hier fliegt und rutscht es von selbst. */
export function schickeLos(fl: Flitzer, von: Punkt3, schwung: Punkt3, winkel: number): void {
  Object.assign(fl, neueLauffigur(von, winkel), { vx: schwung.x, vy: schwung.y, vz: schwung.z, amBoden: false, tempo: Math.hypot(schwung.x, schwung.z), lage: 'rollt' });
}
/** Aus der Hand auf den Boden darunter. Ohne Flitzer in der Hand geschieht nichts. */
export function lassFlitzer(k: Kontext): void {
  const { welt } = k, a = welt.alien;
  if (!a.flitzer) return;
  a.flitzer = null;
  a.griffPause = Math.max(a.griffPause, pause(welt, DINGWERTE.abstellen));
  schickeLos(welt.flitzer!, abwurfplatz(k), { x: 0, y: 0, z: 0 }, welt.flitzer!.winkel);
}
/** Die Schockwelle von `ort`. Wen sie nicht vom Sitz warf, weil er gerade unangreifbar ist, der fährt einfach weiter. */
export function stosseFlitzer({ flitzer: fl, menschen }: Welt, ort: Punkt): void {
  if (!fl || fl.lage === 'hand' || menschen.some((f) => f.id === fl.fahrer && f.fahrt)) return;
  const d = abstand(fl, ort), { nah, fern, hoch } = FLITZER.stoss;
  if (d > SCHLAG.umkreis || !freieSicht(ort, fl)) return;
  const tempo = nah + ((fern - nah) * d) / SCHLAG.umkreis, w = d > 1e-3 ? Math.atan2(fl.x - ort.x, fl.z - ort.z) : fl.winkel;
  schickeLos(fl, fl, { x: Math.sin(w) * tempo, y: hoch, z: Math.cos(w) * tempo }, fl.winkel);
}

// ---------------------------------------------------------------- Einsteigen und aussteigen

/** Neben dem Auto, am liebsten an einer der Türen; `null`: nirgends ist Platz. Mitten in der Haustür geht es davor oder dahinter hinaus, je nachdem, was näher ist. */
function daneben({ fest }: Kontext, f: Mensch): Punkt3 | null {
  if (imTuerloch(f)) { const { a, b } = DURCHGAENGE[HAUSTUERKLAPPE]!; return f.z > TUERLOCH.z ? { ...a } : { ...b }; }
  const weit = FLITZER.radius + MENSCH.radius + 0.05;
  for (const grad of [90, -90, 120, -120, 60, -60, 150, -150, 180, 30, -30, 0]) {
    const w = f.winkel + (grad * Math.PI) / 180, p = { x: f.x + Math.sin(w) * weit, z: f.z + Math.cos(w) * weit }, boden = flaecheUnter(p.x, p.z, f.y + MENSCH.stufe, fest)?.y ?? 0;
    if (boden < f.y - MENSCH.stufe || !istFrei(p.x, boden, p.z, fest) || !freieSicht(f, p) || (boden < 0.05 && lochBei(p.x, p.z))) continue;
    return { ...p, y: boden };
  }
  return null;
}

// ---------------------------------------------------------------- Wo es anfangs steht

function taugt({ welt, fest }: Kontext, p: Punkt3): boolean {
  const { frei, loch, knopf, karton } = FLITZER.start;
  return bisKarton(p) > karton && !lochBei(p.x, p.z, loch) && !aufAutostrecke(p, frei)
    && [...KAESTEN, ...STREICHE, stadtDavor, ...DURCHGAENGE.map((d) => d.a)].every((s) => s.y > MENSCH.hoehe || abstand(s, p) > knopf)
    && !flitzerKoerper(fest, welt.dinge, null).some((f) => stehtImWeg(f, 0, 0) && kreisGegen(p.x, p.z, frei, f) !== null);
}

export const flitzer: RegelteilFabrik = () => {
  /** Wen es in diesem Flug schon umgerissen hat oder wer gerade erst herauskam. */
  let verschont = new Set<MenschId>();
  /** Sein Platz vom Anfang. `fort`: Jemand ist damit entkommen. `leer`: so lange ist es das schon, oder so lange steht es unbenutzt im Garten. */
  let platz: { ort: Punkt3; winkel: number } | null = null, fort = false, leer = 0;

  function haengtAn({ hand }: { hand: Punkt3 }, fl: Flitzer): void {
    Object.assign(fl, unterDerHand(hand), { vx: 0, vz: 0, vy: 0, tempo: 0, amBoden: false, lage: 'hand' });
  }
  /** Ohne ihn geht es weiter wie bisher. */
  function verliertFahrer(fl: Flitzer): void {
    verschont.add(fl.fahrer!);
    fl.fahrer = null;
    if (fl.lage === 'faehrt') fl.lage = 'rollt';
  }

  /** Mit jemandem darin geworfen und eben aufgekommen: Es prallt weiter, und er fliegt in hohem Bogen hinaus. */
  function wirftAb(k: Kontext, fl: Flitzer, f: Mensch): void {
    const l = Math.hypot(f.vx, f.vz), { vor, hoch } = FLITZER.auswurf, r = l > 0.1 ? { x: f.vx / l, z: f.vz / l } : { x: Math.sin(f.winkel), z: Math.cos(f.winkel) };
    k.melde({ art: 'flitzerKracht', mensch: f.id, wucht: Math.max(FLITZER.rumms, l), x: f.x, y: f.y, z: f.z });
    verliertFahrer(fl);
    // Wie lange er liegt, läuft seit dem Wurf: Der zweite Flug schenkt dem Alien keine Zeit dazu.
    schleudere(f, { x: r.x * vor, y: hoch, z: r.z * vor }, 0);
  }

  function vonSelbst(k: Kontext, fl: Flitzer, dt: number): void {
    const { welt } = k, fiel = fl.vy;
    const { figur, vorfaelle } = menschSchritt({ ...fl, fahrt: { tempo: 0 }, liegt: 99, zustand: 'geworfen' }, { x: 0, z: 0, springen: false }, dt, k.fest, welt.dinge);
    Object.assign(fl, figur);
    for (const v of vorfaelle) {
      if (v.art !== 'landung') continue;
      const wucht = v.wand ? v.wucht! : Math.max(0, -fiel);
      if (v.wand) { fl.vx += v.wand.x * wucht * (1 + FLITZER.abprall); fl.vz += v.wand.z * wucht * (1 + FLITZER.abprall); }
      // Einmal hüpft es noch.
      else if (wucht > 2 * FLITZER.rumms) { fl.vy = wucht * FLITZER.abprall; fl.amBoden = false; }
      if (wucht >= FLITZER.rumms) k.melde({ art: 'flitzerKracht', mensch: null, wucht, x: fl.x, y: fl.y, z: fl.z });
    }
    const schnell = Math.hypot(fl.vx, fl.vz);
    if (schnell > FLITZER.reisst) for (const m of welt.menschen) {
      if (verschont.has(m.id) || m.verdeckt || !laesstSichUmwerfen(welt, m) || abstand(m, fl) > FLITZER.trifft || Math.abs(m.y - fl.y) > MENSCH.hoehe || !freieSicht(fl, m)) continue;
      verschont.add(m.id);
      k.melde({ art: 'geworfen', mensch: m.id, x: m.x, y: m.y, z: m.z });
      wirfUm(m, fl, WURF.wucht);
    }
    if (!fl.amBoden || schnell > FLITZER.ruht) return;
    Object.assign(fl, { vx: 0, vz: 0, tempo: 0, lage: 'steht' });
  }

  /** Ist sein Platz gerade verstellt oder steht jemand davor, dem es vor der Nase auftauchte, wartet es noch. */
  function kommtHeim(k: Kontext): void {
    if (!platz) return;
    const { welt, fest } = k, { ort, winkel } = platz, { frei, leute } = FLITZER.heim;
    if (flitzerKoerper(fest, welt.dinge, null).some((f) => stehtImWeg(f, 0, 0) && kreisGegen(ort.x, ort.z, frei, f) !== null) || welt.menschen.some((f) => f.ort === 'haus' && abstand(f, ort) < leute)) return;
    welt.flitzer = { ...neueLauffigur(ort, winkel), lage: 'steht', fahrer: null };
    fort = false;
    leer = 0;
    k.melde({ art: 'flitzerHeim', ...ort });
  }

  return {
    name: 'flitzer',
    start(k: Kontext): void {
      let p: Punkt3 = { x: 0, y: 0, z: 0 };
      do p = { x: INNEN.x0 + k.zufall() * (INNEN.x1 - INNEN.x0), y: 0, z: INNEN.z0 + k.zufall() * (INNEN.z1 - INNEN.z0) }; while (!taugt(k, p));
      platz = { ort: p, winkel: (k.zufall() * 2 - 1) * Math.PI };
      fort = false;
      leer = 0;
      k.welt.flitzer = { ...neueLauffigur(p, platz.winkel), lage: 'steht', fahrer: null };
    },
    schritt(k: Kontext, dt: number): void {
      const { welt } = k, fl = welt.flitzer;
      if (!fl) {
        if (fort && (leer += dt) >= FLITZER.heim.flucht) kommtHeim(k);
        return;
      }
      leer = fl.lage === 'steht' && !drinnen(fl) ? leer + dt : 0;
      if (leer >= FLITZER.heim.leer) { kommtHeim(k); return; }
      const f = fl.fahrer === null ? undefined : menschVon(welt, fl.fahrer), halter = welt.aliens.find((a) => a.flitzer);
      // Auf und davon, und das Auto mit ihm.
      if (f?.ort === 'frei') { welt.flitzer = null; fort = true; leer = 0; return; }
      // Umgeworfen, losgezappelt oder im Schuhkarton: Wer ihn herausholt, nimmt ihm nur `fahrt`, den Rest macht das Auto hier.
      if (fl.fahrer !== null && (f?.ort !== 'haus' || !f.fahrt)) verliertFahrer(fl);
      if (halter) haengtAn(halter, fl);
      else if (fl.fahrer !== null && f) {
        Object.assign(fl, lauffigurVon(f), { lage: f.liegt > 0 ? 'rollt' : 'faehrt' });
        if (f.liegt > 0 && f.amBoden) wirftAb(k, fl, f);
      } else if (fl.lage === 'rollt') vonSelbst(k, fl, dt);
      // Worauf es stand, das hat das Alien weggenommen.
      else if ((flaecheUnter(fl.x, fl.z, fl.y + 0.05, flitzerKoerper(k.fest, welt.dinge, fl))?.y ?? 0) < fl.y - 0.05) fl.lage = 'rollt';
      if (fl.lage !== 'rollt' && verschont.size > 0) verschont = new Set();
    },
    handeln(k: Kontext, sitz: number, aktion: Aktion): boolean {
      const f = menschAnSitz(k.welt, sitz), fl = k.welt.flitzer;
      if (aktion.art !== 'tun' || !f || !fl) return false;
      if (f.fahrt) {
        if (!f.amBoden) return false;
        // Ist ringsum kein Platz, klettert er oben hinaus.
        const platz = daneben(k, f) ?? { x: f.x, y: f.y + FLITZER.hoehe, z: f.z };
        verliertFahrer(fl);
        versetze(f, platz);
        k.melde({ art: 'aussteigen', mensch: f.id, x: fl.x, y: fl.y, z: fl.z });
        return true;
      }
      if (!vorFlitzer(f, fl)) return false;
      versetze(f, fl);
      Object.assign(f, { winkel: fl.winkel, fahrt: { tempo: 0 }, zustand: 'faehrt' });
      fl.fahrer = f.id;
      fl.lage = 'faehrt';
      k.melde({ art: 'einsteigen', mensch: f.id, x: fl.x, y: fl.y, z: fl.z });
      return true;
    },
    // Alles, was man von ihm sieht, steht schon in sicht.ts.
    sicht(_k: Kontext): Teilsicht | null { return null; },
  };
};
