/**
 * Hält der Knopf, was er verspricht? Die Beschriftung kommt aus der Sicht, gedrückt wird in einer echten Runde, und was dabei
 * geschah, steht danach in ihrer Welt.
 */
import { AUTOMAT, GLAESER, GLASMASS, KLAPPEN, RAND } from '@brauweg/schuhkarton-kern/jagd/arena';
import { Runde } from '@brauweg/schuhkarton-kern/jagd/runde';
import type { Baustelle, Mensch, MenschSicht, Punkt3, Sicht, Teil, TeilArt, Teilzahl } from '@brauweg/schuhkarton-kern/jagd/typen';
import { legeTeil, versetze } from '@brauweg/schuhkarton-kern/jagd/welt';
import { BAUWERK, GLASWERTE } from '@brauweg/schuhkarton-kern/jagd/werte';
import { describe, expect, it } from 'vitest';

import { zufallAus } from '../../klang/schicht';
import { automatOffen, wasTutTun, type Tat } from './tun';

const neueRunde = (menschen: number, startwert: number, bot: boolean): Runde => new Runde({
  startwert, sitze: [{ rolle: 'alien', name: 'A', bot }, ...Array.from({ length: menschen }, (_, i) => ({ rolle: 'mensch' as const, name: `M${i}`, bot }))],
});
const blick = (r: Runde, f: Mensch): { sicht: Sicht; ich: MenschSicht } => {
  const sicht = r.sichtFuer(f.sitz);
  return { sicht, ich: sicht.menschen.find((m) => m.id === f.id)! };
};

/** Die Beschriftung, soweit sie etwas verspricht. */
function kurz(tat: Tat): string {
  if (tat.art === 'einlegen') return `einlegen ${tat.zahl}${tat.halten ? ', dann bauen' : ''}`;
  return tat.teil ? `${tat.art} ${tat.teil}` : tat.art;
}
const sagt = (r: Runde, f: Mensch): string => { const { sicht, ich } = blick(r, f); return kurz(wasTutTun(sicht, ich, null)); };

/** Drückt einmal, lässt wieder los und liest ab, was dabei geschehen ist, in denselben Worten wie `kurz`. */
function druecke(r: Runde, f: Mensch): string {
  const eingelegt = (): number => r.welt.baustellen.reduce((summe, b) => summe + Object.values(b.drin).reduce((a, n) => a + n, 0), 0);
  const offen = (): boolean => automatOffen(r.sichtFuer(f.sitz), f.id);
  const vorher = { drin: eingelegt(), offen: offen(), haende: f.haende };
  r.handeln(f.sitz, { art: 'tun', an: true });
  const an = f.tutAn, neu = eingelegt() - vorher.drin;
  r.handeln(f.sitz, { art: 'tun', an: false });
  if (neu > 0) return `einlegen ${neu}${an?.art === 'baustelle' ? ', dann bauen' : ''}`;
  if (an) return { rand: 'aussteigen', glas: 'befreien', baustelle: 'bauen', klappe: 'oeffnen' }[an.art];
  if (offen() !== vorher.offen) return vorher.offen ? 'automatZu' : 'automat';
  if (vorher.haende !== null) return f.haende === null ? `ablegen ${vorher.haende}` : 'nichts';
  return f.haende === null ? 'nichts' : `nehmen ${f.haende}`;
}

const FREI = { x: 12, y: 0, z: 6.4 }, AM_AUTOMATEN = { x: AUTOMAT.x - 1, y: AUTOMAT.y, z: AUTOMAT.z }, SIMS = { x: 12, y: RAND.y, z: 0.3 };
const AM_GLAS = { x: GLAESER[0]!.x + GLASMASS.radius + 0.5, y: 0, z: GLAESER[0]!.z }, VOR_KLAPPE = { ...KLAPPEN[2]!, x: 0.6 };

/** Eine Runde ohne Bots und ohne herumliegende Teile. Gedrückt wird vom ersten Menschen, die anderen stehen abseits. */
function szene() {
  const r = neueRunde(3, 5, false);
  r.schritt();
  const { welt } = r, [f, g, h] = welt.menschen as [Mensch, Mensch, Mensch];
  welt.teile.length = 0;
  for (const k of welt.nachschub.klappen) k.zustand = 'zu';
  versetze(g, { x: 14, y: 0, z: 8.5 }); versetze(h, { x: 15, y: 0, z: 8.5 });
  return {
    r, welt, f, g, h,
    stelle: (ort: Punkt3, wer = f): void => versetze(wer, { x: ort.x, y: ort.y, z: ort.z }),
    teil: (art: TeilArt, ort: Punkt3, liegt = true): Teil => Object.assign(legeTeil(welt, art, ort), { liegt }),
    baustelle: (drin: Teilzahl): void => {
      const b: Baustelle = { id: 900, art: 'leiter', ort: { ...FREI, x: 13, viertel: 0, hoehe: 2.5 }, von: g.id, drin: { ...drin }, baut: [], fortschritt: 0, seit: 0 };
      welt.baustellen.push(b);
    },
    insGlas: (wer: Mensch, endgueltig = false): void => { Object.assign(wer, { imGlas: 0, zustand: 'im_glas', endgueltig }); welt.glaeser[0]!.insassen.push(wer.id); },
  };
}
type Szene = ReturnType<typeof szene>;

describe('Ein Druck tut, was auf dem Knopf steht', () => {
  it.each<[string, (s: Szene) => void]>([
    ['nichts', (s) => s.stelle(FREI)],
    ['aussteigen', (s) => { s.stelle(SIMS); s.f.haende = 'brett'; }],
    ['befreien', (s) => { s.stelle(AM_GLAS); s.insGlas(s.g); s.f.haende = 'brett'; }],
    ['nichts', (s) => { s.stelle(AM_GLAS); s.insGlas(s.g, true); }],
    ['einlegen 2', (s) => { s.stelle(FREI); s.baustelle({}); s.f.tasche = ['schnur', 'batterie']; s.f.haende = 'brett'; }],
    ['einlegen 1, dann bauen', (s) => { s.stelle(FREI); s.baustelle({ brett: 2 }); s.f.tasche = ['schnur']; }],
    ['bauen', (s) => { s.stelle(FREI); s.baustelle(BAUWERK.leiter.teile); s.f.haende = 'brett'; }],
    ['ablegen ballon', (s) => { s.stelle(FREI); s.baustelle({}); s.f.haende = 'ballon'; }],
    ['oeffnen', (s) => { s.stelle(VOR_KLAPPE); s.welt.nachschub.klappen[2]!.zustand = 'voll'; s.teil('brett', VOR_KLAPPE); }],
    ['automat', (s) => { s.stelle(AM_AUTOMATEN); s.f.haende = 'ballon'; }],
    ['automatZu', (s) => { s.stelle(AM_AUTOMATEN); s.r.handeln(1, { art: 'tun', an: true }); s.r.handeln(1, { art: 'tun', an: false }); }],
    ['nehmen brett', (s) => { s.stelle(AM_AUTOMATEN); s.teil('brett', AM_AUTOMATEN); }],
    ['automat', (s) => { s.stelle(AM_AUTOMATEN); s.teil('brett', { ...AM_AUTOMATEN, y: AUTOMAT.y + 0.3 }, false); }],
    ['nichts', (s) => { s.stelle(FREI); s.teil('brett', { ...FREI, y: 0.5 }, false); }],
    ['ablegen brett', (s) => { s.stelle(FREI); Object.assign(s.f, { klettertAn: 'leiter-links', amBoden: false, zustand: 'klettert', haende: 'brett' }); }],
  ])('%s', (soll, baue) => {
    const s = szene();
    baue(s);
    expect(sagt(s.r, s.f)).toBe(soll);
    expect(druecke(s.r, s.f)).toBe(soll);
  });

  it('das Geistbild geht vor, nur nicht auf dem Sims', () => {
    const s = szene(), mit = (passt: boolean): string => { const { sicht, ich } = blick(s.r, s.f); return wasTutTun(sicht, ich, { bauwerk: 'leiter', passt }).art; };
    s.stelle(FREI); s.teil('brett', FREI);
    expect([mit(true), mit(false)]).toEqual(['hinstellen', 'passtNicht']);
    s.stelle(SIMS);
    expect(mit(true)).toBe('aussteigen');
  });
});

describe('Mithelfen im Glas', () => {
  /** Tippt, solange der Knopf es anbietet. Jeder dieser Drücke muss zählen, der erste danach nicht mehr. */
  function tippeAlles({ r, f }: Szene): number {
    let n = 0;
    while (sagt(r, f) === 'helfen' && n < 100) { expect(r.handeln(f.sitz, { art: 'zappeln' })).toBe(true); n++; }
    expect(sagt(r, f)).toBe('warten');
    expect(r.handeln(f.sitz, { art: 'zappeln' })).toBe(false);
    return n;
  }
  const genug = Math.ceil(GLASWERTE.tippenHoechstens / GLASWERTE.schritt - 1e-9);

  it('erst wenn draußen jemand hält, und nur bis der Vorteil verbraucht ist', () => {
    const s = szene();
    s.insGlas(s.f); s.stelle(AM_GLAS, s.g);
    expect(tippeAlles(s)).toBe(0);
    s.r.handeln(s.g.sitz, { art: 'tun', an: true }); s.r.schritt();
    expect(tippeAlles(s)).toBe(genug);
  });
  it('auch wer selbst nicht mehr herausdarf, hilft den anderen', () => {
    const s = szene();
    s.insGlas(s.f, true); s.insGlas(s.h); s.stelle(AM_GLAS, s.g);
    s.r.handeln(s.g.sitz, { art: 'tun', an: true }); s.r.schritt();
    expect(tippeAlles(s)).toBe(genug);
  });
});

/** So weit kann die Sicht danebenliegen: Sie rundet Figur und Ziel auf Millimeter. */
const RUNDUNG = [0, -0.002, 0.002];

it('ganze Runden: Beschriftung und Wirkung stimmen immer überein', () => {
  const gesehen = new Map<string, number>();
  let gerundet = 0, versuche = 0;
  for (const [menschen, startwert] of [[1, 301], [2, 302], [3, 303], [3, 304]] as const) {
    const r = neueRunde(menschen, startwert, true), zufall = zufallAus(startwert);
    for (r.schritt(); !r.vorbei; r.schritt()) {
      const f = r.welt.menschen[Math.floor(zufall() * menschen)]!;
      if (zufall() > 0.04 || f.ort === 'frei') continue;
      // Der Bot lässt für diesen einen Druck los und spielt danach weiter.
      r.setzeBot(f.sitz, false);
      const { sicht, ich } = blick(r, f), tat = wasTutTun(sicht, ich, null), getan = druecke(r, f), wo = `Startwert ${startwert}, Takt ${r.welt.takt}, Mensch ${f.id}`;
      versuche++;
      gesehen.set(tat.art, (gesehen.get(tat.art) ?? 0) + 1);
      if (['zappeln', 'helfen', 'warten', 'benommen'].includes(tat.art)) {
        // Hier ist der Knopf zum Tippen da oder gesperrt: Drücken darf nichts bewirken, Tippen genau dann, wenn er es anbietet.
        expect(getan, wo).toBe('nichts');
        expect(r.handeln(f.sitz, { art: 'zappeln' }), `${wo}: ${tat.art}`).toBe(tat.art === 'zappeln' || tat.art === 'helfen');
      } else if (kurz(tat) !== getan) {
        const daneben = RUNDUNG.some((x) => RUNDUNG.some((y) => RUNDUNG.some((z) => kurz(wasTutTun(sicht, { ...ich, x: ich.x + x, y: ich.y + y, z: ich.z + z }, null)) === getan)));
        expect(daneben, `${wo}: Der Knopf sagt „${kurz(tat)}“, geschehen ist „${getan}“`).toBe(true);
        gerundet++;
      }
      r.setzeBot(f.sitz, true);
    }
  }
  expect(gesehen.size, `nur ${[...gesehen.keys()].join(', ')} kamen vor`).toBeGreaterThanOrEqual(6);
  expect(gerundet, `${gerundet} von ${versuche} hingen an der Rundung`).toBeLessThanOrEqual(versuche / 100);
}, 180_000);
