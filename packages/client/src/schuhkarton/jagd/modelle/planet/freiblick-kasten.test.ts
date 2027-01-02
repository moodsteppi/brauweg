/** Nach dem Film der Inkursion stand die Kastenwand vor der eigenen Figur: Der Stoff für die kaputte Erde kannte den freien Blick nicht. */
import { Group, Texture, type Material, type ShaderMaterial } from 'three';
import { describe, expect, it } from 'vitest';

import { Freiblick } from '../../freiblick';
import { Planetenfenster } from './fenster';

const mitFreiblick = (m: Material): boolean => m.customProgramCacheKey().includes('|frei');

/** Was die Grafikkarte nach `#ifdef` und `#ifndef` noch sieht: nur so weit, wie diese Programme es brauchen. */
function uebrig(text: string, defines: Record<string, unknown>): string {
  const an: boolean[] = [];
  return text.split('\n').filter((zeile) => {
    const [, was, name] = /^\s*#(ifdef|ifndef|if|else|endif)\b\s*(\w*)/.exec(zeile) ?? [];
    if (was === 'ifdef' || was === 'ifndef') an.push((name! in defines) === (was === 'ifdef'));
    else if (was === 'if') an.push(true);
    else if (was === 'else') an[an.length - 1] = !an.at(-1);
    else if (was === 'endif') an.pop();
    else return an.every(Boolean);
    return false;
  }).join('\n');
}
/** Das Programm, wie es nach dem Zusatz des freien Blicks zum Übersetzen geht. */
function programm(m: Material): string {
  const s = m as ShaderMaterial, werk = { vertexShader: s.vertexShader, fragmentShader: s.fragmentShader, uniforms: {} };
  m.onBeforeCompile(werk as never, undefined as never);
  return uebrig(werk.fragmentShader, s.defines);
}
const wieOft = (text: string, was: RegExp): number => text.match(was)?.length ?? 0;

describe.each([['hoch', true], ['niedrig', false]] as const)('Der Kasten des kleinen Planeten bei Güte %s', (_, fein) => {
  const fenster = new Planetenfenster(false, () => new Texture(), fein), welt = new Group();
  welt.add(...fenster.teile);
  new Freiblick().anwenden(welt);
  const stoff = (): Material => fenster.netz.material;

  it('löst sich für die Menschen auch auf, solange die Erde kaputt ist', () => {
    fenster.stelleInkursion(0, 0, true);
    expect(mitFreiblick(stoff())).toBe(true);
    fenster.stelleInkursion(1, 0, true);
    expect(mitFreiblick(stoff())).toBe(true);
  });
  it('hat auch dann genau ein Hauptprogramm, sonst übersetzt es nicht und der Kasten fehlt', () => {
    for (const u of [0, 1]) {
      fenster.stelleInkursion(u, 0, true);
      const text = programm(stoff());
      expect([wieOft(text, /void\s+main\s*\(/g), wieOft(text, /void\s+freiHaupt\s*\(/g)], `u = ${u}`).toEqual([1, 1]);
    }
  });
  it('bleibt im Film und für das Alien ganz', () => {
    fenster.stelleInkursion(0.5, 0);
    expect(mitFreiblick(stoff())).toBe(false);
  });
});
