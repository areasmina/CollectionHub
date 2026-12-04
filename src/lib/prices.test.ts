import { describe, expect, it } from 'vitest';
import { cad } from './prices';

describe('cad: one shared formatter (Dec 4 speed fix) writes prices exactly as before', () => {
  it('matches toLocaleString with the same options for every kind of amount', () => {
    const before = (n: number) => `CA$${n.toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    for (const n of [0, 0.1, 0.5, 1, 1.005, 2.345, 12.3, 999.99, 1000, 1234.5, 242231.97, 1e6, -3.2]) expect(cad(n)).toBe(before(n));
  });
  it('keeps the CA$ prefix, two decimals and thousands commas', () => {
    expect(cad(1234.5)).toBe('CA$1,234.50');
    expect(cad(0)).toBe('CA$0.00');
  });
});
