import { describe, expect, it } from 'vitest';
import { costSymbols, identityLabel, identityOrder, symbolInfo } from './mana';

describe('colour identity rule: real mana symbols', () => {
  it('splits a cost into symbols', () => {
    expect(costSymbols('{3}{G}{U}')).toEqual(['{3}', '{G}', '{U}']);
    expect(costSymbols('{w/u}{2/W}{G/P}')).toEqual(['{W/U}', '{2/W}', '{G/P}']);
    expect(costSymbols('')).toEqual([]);
    expect(costSymbols(undefined)).toEqual([]);
  });
  it('finds Scryfall\'s picture for every basic, hybrid, phyrexian and number symbol', () => {
    expect(symbolInfo('{W}')).toEqual({ src: '/mana/W.svg', en: 'one white mana' });
    expect(symbolInfo('u')?.src).toBe('/mana/U.svg');
    expect(symbolInfo('{W/U}')?.src).toBe('/mana/WU.svg');
    expect(symbolInfo('{2/W}')?.src).toBe('/mana/2W.svg');
    expect(symbolInfo('{G/W/P}')?.src).toBe('/mana/GWP.svg');
    expect(symbolInfo('{C}')?.src).toBe('/mana/C.svg');
    for (let n = 0; n <= 20; n++) expect(symbolInfo(`{${n}}`)?.src).toBe(`/mana/${n}.svg`);
    expect(symbolInfo('{X}')?.src).toBe('/mana/X.svg');
  });
  it('returns null for a symbol Scryfall has no picture for (the caller falls back to text)', () => {
    expect(symbolInfo('{NOPE}')).toBeNull();
  });
  it('orders an identity WUBRG and names it', () => {
    expect(identityOrder(['G', 'u', 'W', 'G', 'x'])).toEqual(['W', 'U', 'G']);
    expect(identityLabel(['U', 'G'])).toBe('Blue, Green');
    expect(identityLabel([])).toBe('Colourless');
  });
});
