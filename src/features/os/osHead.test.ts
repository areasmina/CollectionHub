import { describe, expect, it } from 'vitest';
import { teleLine } from './OsHead';

describe('CollectionHub telemetry line', () => {
  it('names the binder and its card count, mockup style', () => {
    expect(teleLine('Main', 2423)).toBe('MAIN // 2,423 CARDS');
    expect(teleLine('', 0)).toBe('MAIN // 0 CARDS');
  });
});
