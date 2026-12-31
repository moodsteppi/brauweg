/** Ab sechs Plätzen jagen zwei: Was auf dem Gerät steht, darf nicht nur vom ersten Alien handeln. */
import { wellenankunft } from '@brauweg/schuhkarton-kern/jagd/horchen';
import type { AlienSicht, PflichtSicht, Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';
import { HORCHEN } from '@brauweg/schuhkarton-kern/jagd/werte';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { frischeSicht, ich, stelle } from '../proben/spielbilder';
import { pflichtFuer, traegerVon } from './aliens';
import { Ergebnis } from './Ergebnis';
import { horchlage, VORHER } from './horchwarnung';
import { Zuschauerreihe } from './Zuschauen';

afterEach(cleanup);

/** Vier Menschen gegen zwei Aliens, das andere noch nirgends weg. */
function zuSechst(rolle: 'mensch' | 'alien' = 'mensch'): { s: Sicht; zweites: AlienSicht } {
  const s = frischeSicht(rolle, 4, ['Anna', 'Ben', 'Cara', 'Dora', 'Emil', 'Fred'], 2), zweites = s.weitere[0]!;
  zweites.pflicht = null;
  return { s, zweites };
}
const pflicht = (stufe: PflichtSicht['stufe']): PflichtSicht => ({ stufe, spiel: 'kessel' });

describe('Zwei Aliens', () => {
  it('für einen Menschen ist die Luft erst rein, wenn beide weg sind; kommt eines zurück, gilt das', () => {
    const { s, zweites } = zuSechst();
    s.alien.pflicht = pflicht('weg'); expect(pflichtFuer(s)).toBeNull();
    zweites.pflicht = pflicht('weg'); expect(pflichtFuer(s)?.stufe).toBe('weg');
    zweites.pflicht = pflicht('kommt'); expect(pflichtFuer(s)?.stufe).toBe('kommt');
  });
  it('für ein Alien zählt nur es selbst', () => {
    const { s, zweites } = zuSechst('alien');
    zweites.pflicht = pflicht('weg'); expect(pflichtFuer(s)).toBeNull();
    s.alien.pflicht = pflicht('geht'); zweites.pflicht = null; expect(pflichtFuer(s)?.stufe).toBe('geht');
  });
  it('wer in der Hand des zweiten hängt, ist genauso gefangen', () => {
    const { s, zweites } = zuSechst(), ihr = ich(s).id;
    expect(traegerVon(s, ihr)).toBeUndefined();
    zweites.traegt = { id: ihr, seit: 1 }; expect(traegerVon(s, ihr)).toBe(zweites);
    expect(traegerVon(s, null)).toBeUndefined();
  });
  it('horchen beide, gilt die Welle, bei der man jetzt etwas tun muss', () => {
    const { s, zweites } = zuSechst(); stelle(s, { x: 12, y: 0, z: 34 });
    const { x, z } = ich(s), fern = { x: x + 30, z, seit: 60 }, nah = { x: x + 12, z, seit: 60 };
    s.alien.horcht = fern; zweites.horcht = nah;
    s.zeit = wellenankunft(nah, ich(s)) - VORHER / 2; expect(horchlage(s, ich(s), [])).toMatchObject({ art: 'jetzt' });
    // Die nahe ist durch, die ferne kommt noch: Es steht nicht da, dass es gut ging.
    s.zeit = wellenankunft(fern, ich(s)) - 0.1; expect(horchlage(s, ich(s), [])?.art).toBe('jetzt');
    s.zeit = wellenankunft(fern, ich(s)) + HORCHEN.nachsicht + 0.5; expect(horchlage(s, ich(s), [])?.art).toBe('gut');
  });
  it('gewinnen sie, stehen beide auf der ersten Stufe, jedes mit seinem Namen', () => {
    const { s } = zuSechst();
    s.ergebnis = { sieger: 'alien', grund: 'dreimalGefangen' } as Sicht['ergebnis'];
    render(<Ergebnis sicht={s} gastgeber={null} onNochmal={() => undefined} onVerlassen={() => undefined} />);
    const erste = document.querySelector('.skj-podest [data-stufe="1"]')!;
    expect([...erste.querySelectorAll('b')].map((b) => b.textContent)).toEqual(['Anna', 'Fred']);
    expect(erste.hasAttribute('data-paar')).toBe(true);
    expect(erste.textContent).toContain('Aliens');
    expect(screen.getByRole('heading', { level: 2 }).textContent).toMatch(/Aliens/);
    expect(document.querySelectorAll('.skj-ergebnis li')).toHaveLength(5);
  });
  it('wer zuschaut, kann jedem von beiden folgen', () => {
    const folge = vi.fn();
    render(<Zuschauerreihe lage={{ art: 'frei', filmt: false, ziel: null, da: [{ id: 0, skin: 0 }], aliens: 2 } as never} name={() => 'Ben'} onFolge={folge} />);
    expect(screen.getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual([expect.stringContaining('1'), expect.stringContaining('2'), expect.stringContaining('Ben')]);
  });
});
