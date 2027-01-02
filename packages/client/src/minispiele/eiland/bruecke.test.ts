// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { brueckenlage } from './Gelaende';
import { LINKS, OBEN, RECHTS, UNTEN } from './gelaendeart';

/*
 * Die Bruecke muss quer ueber den Lauf fuehren, von Ufer zu Ufer. Am Knick
 * lag sie bis zum 06.12.2026 waagrecht und endete im abgehenden Arm.
 */
describe('brueckenlage', () => {
  it('liegt quer zum geraden Lauf', () => {
    expect(brueckenlage(OBEN | UNTEN)).toBe(0);
    expect(brueckenlage(LINKS | RECHTS)).toBe(90);
  });

  it('liegt am Knick diagonal von der Innen- zur Aussenecke', () => {
    expect(brueckenlage(OBEN | RECHTS)).toBe(-45);
    expect(brueckenlage(UNTEN | LINKS)).toBe(-45);
    expect(brueckenlage(OBEN | LINKS)).toBe(45);
    expect(brueckenlage(UNTEN | RECHTS)).toBe(45);
  });

  it('liegt an der Quelle quer zum einen Arm', () => {
    expect(brueckenlage(OBEN)).toBe(0);
    expect(brueckenlage(LINKS)).toBe(90);
  });

  it('liegt an einer Gabelung quer zum durchgehenden Lauf', () => {
    expect(brueckenlage(LINKS | RECHTS | OBEN)).toBe(90);
    expect(brueckenlage(OBEN | UNTEN | RECHTS)).toBe(0);
  });
});
