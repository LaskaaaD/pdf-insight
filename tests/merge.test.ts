import { describe, expect, it } from 'vitest';
import { modelOutputSchema } from '../shared/schema';
import { mergeResults } from '../worker/src/merge';
import { sample } from './sample';

describe('mergeResults', () => {
  it('keeps equal amounts and dates that mean different things', () => {
    const part = (context: string) =>
      modelOutputSchema.parse({
        ...sample,
        amounts: [{ value: 5000, currency: 'EUR', context }],
        dates: [{ date: '2026-01-31', context }],
      });
    const [deposit, penalty] = [part('kaucja'), part('kara')];
    const result = mergeResults([deposit, penalty, deposit], deposit);
    expect(result.amounts).toHaveLength(2);
    expect(result.dates).toHaveLength(2);
  });
});
