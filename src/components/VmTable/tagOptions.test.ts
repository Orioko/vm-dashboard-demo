import { expect, it } from 'vitest';

import type { Vm } from '../../types';
import { countTags } from './tagOptions';

const tagged = (...lists: string[][]) => lists.map((tags, id) => ({ id: String(id), tags }) as Vm);

it('counts tags in alphabetical order', () => {
  expect(countTags(tagged(['web', 'prod'], ['web'], []), null)).toEqual([
    { tag: 'prod', count: 1 },
    { tag: 'web', count: 2 },
  ]);
});

it('keeps the active tag even when no machine has it', () => {
  expect(countTags(tagged([]), 'gone')).toEqual([{ tag: 'gone', count: 0 }]);
});
