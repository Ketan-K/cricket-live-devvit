import { describe, expect, it } from 'vitest';
import { applyPollVoteCounts, parseCounts } from '../src/server/services/PollService';
import type { PollOption } from '../src/shared/types';

const OPTIONS: PollOption[] = [
  { id: 'opt_1', label: 'India Win' },
  { id: 'opt_2', label: 'Sri Lanka Win' },
];

describe('PollService tallying helpers', () => {
  it('parses Redis hash counts safely with missing/invalid values', () => {
    expect(parseCounts({ opt_1: '12', opt_2: 'invalid' }, OPTIONS)).toEqual({
      opt_1: 12,
      opt_2: 0,
    });
    expect(parseCounts({}, OPTIONS)).toEqual({ opt_1: 0, opt_2: 0 });
  });

  it('handles first vote, duplicate no-op, and vote switching cleanly', () => {
    const initial = { opt_1: 5, opt_2: 3 };

    const afterFirst = applyPollVoteCounts(initial, 'opt_1');
    expect(afterFirst).toEqual({ opt_1: 6, opt_2: 3 });

    const afterDuplicate = applyPollVoteCounts(afterFirst, 'opt_1', 'opt_1');
    expect(afterDuplicate).toEqual({ opt_1: 6, opt_2: 3 });

    const afterSwitch = applyPollVoteCounts(afterDuplicate, 'opt_2', 'opt_1');
    expect(afterSwitch).toEqual({ opt_1: 5, opt_2: 4 });
  });

  it('never decrements a count below zero when switching from an empty bucket', () => {
    const switched = applyPollVoteCounts({ opt_1: 0, opt_2: 1 }, 'opt_2', 'opt_1');
    expect(switched).toEqual({ opt_1: 0, opt_2: 2 });
  });
});
