import { describe, expect, it, vi } from 'vitest';
import { noPins, PIN_FILTER_MIN_DECKS, pinnedSuggestions } from './pins';

type Page = { id: string; numDecks?: number };
const plain: Page = { id: 'plain', numDecks: 5000 };
const none = { inc: [] as string[], exc: [] as string[] };

describe('suggestions from EDHREC with your filter and pins', () => {
  it('no filter and no pins: nothing to ask, the plain page is used', async () => {
    const fetchWith = vi.fn();
    expect(await pinnedSuggestions(none, noPins(), plain, fetchWith)).toBeNull();
    expect(fetchWith).not.toHaveBeenCalled();
  });

  it('your typed filter alone is sent as is', async () => {
    const fetchWith = vi.fn(async () => ({ page: { id: 'f', numDecks: 3 }, applied: true }));
    const r = await pinnedSuggestions({ inc: ['Sol Ring'], exc: [] }, noPins(), plain, fetchWith);
    expect(fetchWith).toHaveBeenCalledWith({ inc: ['Sol Ring'], exc: [] });
    expect(r).toEqual({ page: { id: 'f', numDecks: 3 }, applied: true, pins: false }); // few decks is fine without pins
  });

  it('pins ride along when enough decks are left', async () => {
    const fetchWith = vi.fn(async () => ({ page: { id: 'p', numDecks: PIN_FILTER_MIN_DECKS }, applied: true }));
    const r = await pinnedSuggestions(none, { in: ['Rhystic Study'], out: ['Basalt Monolith'] }, plain, fetchWith);
    expect(fetchWith).toHaveBeenCalledWith({ inc: ['Rhystic Study'], exc: ['Basalt Monolith'] });
    expect(r).toEqual({ page: { id: 'p', numDecks: PIN_FILTER_MIN_DECKS }, applied: true, pins: true });
  });

  it('pins that leave too few decks are dropped: back to the plain page when you typed nothing', async () => {
    const fetchWith = vi.fn(async () => ({ page: { id: 'p', numDecks: PIN_FILTER_MIN_DECKS - 1 }, applied: true }));
    expect(await pinnedSuggestions(none, { in: ['Rhystic Study'], out: [] }, plain, fetchWith)).toEqual({ page: plain, applied: false });
    expect(fetchWith).toHaveBeenCalledTimes(1);
  });

  it('pins EDHREC ignored are dropped, and your typed filter is asked for alone', async () => {
    const fetchWith = vi
      .fn()
      .mockResolvedValueOnce({ page: { id: 'p', numDecks: 900 }, applied: false })
      .mockResolvedValueOnce({ page: { id: 'typed', numDecks: 40 }, applied: true });
    const r = await pinnedSuggestions({ inc: ['Sol Ring'], exc: [] }, { in: ['Rhystic Study'], out: [] }, plain, fetchWith);
    expect(fetchWith).toHaveBeenNthCalledWith(1, { inc: ['Sol Ring', 'Rhystic Study'], exc: [] });
    expect(fetchWith).toHaveBeenNthCalledWith(2, { inc: ['Sol Ring'], exc: [] });
    expect(r).toEqual({ page: { id: 'typed', numDecks: 40 }, applied: true });
  });
});
