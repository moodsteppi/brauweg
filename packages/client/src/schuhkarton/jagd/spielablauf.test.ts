// @vitest-environment node
/** Der Spielablauf gegen den echten Regelkern, vor allem das Weggehen und Wiederkommen des Alien (Regelwerk 8a). */
import { describe, expect, it } from 'vitest';

import { HANDSTART } from '@brauweg/schuhkarton-kern/jagd/arena';
import { neueLauffigur } from '@brauweg/schuhkarton-kern/jagd/bewegung';
import { Runde } from '@brauweg/schuhkarton-kern/jagd/runde';
import type { Aktion, Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';
import { DT } from '@brauweg/schuhkarton-kern/jagd/werte';

import { ortVon, Spielablauf, type Ablaufbild } from './spielablauf';

function spiele(sitz: 0 | 1) {
  const r = new Runde({ startwert: 7, sitze: [{ rolle: 'alien', name: 'A', bot: false }, { rolle: 'mensch', name: 'M', bot: false }] });
  const gesendet: Aktion[] = [], a = new Spielablauf((x) => { gesendet.push(x); r.handeln(sitz, x); });
  let zeit = 0;
  const bilder: Ablaufbild[] = [];
  return {
    r, a, gesendet, bilder,
    /** Drei Bilder je Takt. */
    takt(): Ablaufbild {
      r.schritt();
      a.empfange(JSON.parse(JSON.stringify(r.sichtFuer(sitz))) as Sicht, zeit);
      for (let i = 0; i < 3; i++) { zeit += DT / 3; bilder.push(a.bild(zeit)!); }
      return bilder.at(-1)!;
    },
    bis(f: () => boolean) { for (let i = 0; i < 4000 && !f(); i++) this.takt(); expect(f()).toBe(true); },
  };
}

describe('Das Alien geht weg', () => {
  it('zeigt danach nie eine Figur, wo sie vorher stand, und die Hand liegt, wo der Server sie hat', () => {
    const s = spiele(0), m = s.r.welt.menschen[0]!, stufe = () => s.r.welt.alien.pflicht?.stufe;
    // Am Anfang ist es schon fort. Hier geht es ums Weggehen, also um den ersten Ruf danach. Die Figur steht im Licht seiner Hand.
    s.bis(() => stufe() === undefined);
    s.bis(() => stufe() === 'ruf');
    Object.assign(m, neueLauffigur({ x: HANDSTART.x + 3, y: 0, z: HANDSTART.z - 2 }, 0));
    s.a.fuehre({ x: HANDSTART.x - 3, z: HANDSTART.z }, true);
    s.takt();
    expect(s.a.handFrei).toBe(true);
    s.bilder.length = 0;
    s.bis(() => stufe() === 'geht');
    s.takt();
    // In dem Moment, in dem es aufsteht, ist nichts mehr da, auch nichts aus dem Verlauf.
    s.bilder.splice(0, s.bilder.findIndex((b) => b.fort));
    expect(s.bilder.every((b) => b.fort && b.neu.menschen.length === 0 && b.von.menschen.length === 0 && b.hand === null)).toBe(true);
    expect(s.bilder.filter((b) => b.frisch)).toHaveLength(1);

    expect(s.a.handFrei).toBe(false);
    s.gesendet.length = 0;
    s.a.fuehre({ x: 3, z: 3 }, true);
    s.takt();
    expect(s.gesendet).toEqual([]);

    Object.assign(m, neueLauffigur({ x: HANDSTART.x + 2, y: 0, z: HANDSTART.z - 4 }, 0));
    s.bis(() => stufe() === 'kommt');
    s.takt();
    expect(s.a.handFrei).toBe(false);
    s.bis(() => stufe() === undefined);
    for (let i = 0; i < 10; i++) s.takt();
    s.bilder.splice(0, s.bilder.map((b) => b.fort).lastIndexOf(true) + 1);
    expect(s.bilder.filter((b) => b.frisch)).toHaveLength(1);
    expect(s.bilder[0]!.frisch).toBe(true);
    for (const b of s.bilder) {
      expect(ortVon(b.von, b.bis, b.t, m.id)!.x).toBeCloseTo(HANDSTART.x + 2, 1);
      expect(b.hand!.x).toBeCloseTo(HANDSTART.x, 1);
      expect(b.hand!.z).toBeCloseTo(HANDSTART.z, 1);
    }
    // Das alte Ziel von vor dem Weggehen darf die Hand nicht wieder holen.
    expect(s.gesendet.filter((x) => x.art === 'hand')).toEqual([]);
  });

  it('Züge im Minispiel gehen nur in `weg` hinaus und zählen je Pflicht von vorn', () => {
    const s = spiele(0), stufe = () => s.r.welt.alien.pflicht?.stufe;
    s.bis(() => stufe() === 'geht'); s.takt();
    s.a.spielzug({ art: 'tipp' } as never);
    expect(s.gesendet).toEqual([]);
    s.bis(() => stufe() === 'weg'); s.takt();
    s.a.spielzug({ art: 'tipp' } as never); s.a.spielzug({ art: 'tipp' } as never);
    expect(s.gesendet.map((a) => (a.art === 'spiel' ? a.nr : 0))).toEqual([1, 2]);
  });

  it('für den Menschen läuft alles weiter', () => {
    const s = spiele(1), stufe = () => s.r.welt.alien.pflicht?.stufe;
    s.bis(() => stufe() === 'ruf');
    s.bilder.length = 0;
    s.bis(() => stufe() === 'weg');
    expect(s.bilder.some((x) => x.fort)).toBe(false);
    expect(s.bilder.some((x) => x.frisch)).toBe(false);
    expect(s.takt().eigen).not.toBeNull();
  });
});

describe('Eingaben', () => {
  it('ein kurzer Tipp zwischen zwei Takten springt trotzdem', () => {
    const s = spiele(1);
    for (let i = 0; i < 40; i++) s.takt();
    s.a.springen(true); s.a.springen(false);
    s.takt(); s.takt();
    expect(s.r.welt.menschen[0]!.y).toBeGreaterThan(0.05);
  });

  it('in der Hand heißt Springen zappeln, und schneller als erlaubt zählt nicht', () => {
    const s = spiele(1), m = s.r.welt.menschen[0]!;
    s.takt();
    s.a.empfange({ ...s.a.sicht!, takt: s.a.sicht!.takt + 1, menschen: s.a.sicht!.menschen.map((x) => ({ ...x, zustand: 'zappelt' as const })) }, 1);
    s.gesendet.length = 0;
    for (let i = 0; i < 5; i++) { s.a.springen(true); s.a.springen(false); }
    expect(s.gesendet).toEqual([{ art: 'zappeln' }]);
    expect(m.vy).toBe(0);
  });

  it('eine neue Runde beginnt mit leerem Verlauf', () => {
    const s = spiele(1);
    for (let i = 0; i < 60; i++) s.takt();
    const neu = new Runde({ startwert: 8, sitze: [{ rolle: 'alien', name: 'A', bot: false }, { rolle: 'mensch', name: 'M', bot: false }] });
    neu.schritt();
    s.a.empfange(neu.sichtFuer(1), 99);
    const b = s.a.bild(99.01)!;
    expect(b.frisch).toBe(true);
    expect(b.von.takt).toBeLessThan(5);
  });
});

it('wer umgesetzt wird, gleitet nicht quer durchs Haus', () => {
  const s = spiele(1);
  const von = s.takt().neu, bis = { ...von, menschen: von.menschen.map((m) => ({ ...m, x: m.x + 6 })) };
  expect(ortVon(von, bis, 0.1, von.ich.mensch)!.x).toBe(bis.menschen[0]!.x);
});
