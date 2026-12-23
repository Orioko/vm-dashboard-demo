import type { Vm } from '../../types';

export interface TagOption {
  tag: string;
  count: number;
}

export function countTags(vms: Vm[], activeTag: string | null): TagOption[] {
  const counts = new Map<string, number>();
  // A tag from a link may be gone from the inventory, and still has to be shown to be cleared.
  if (activeTag) counts.set(activeTag, 0);

  for (const vm of vms) {
    for (const tag of vm.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  }
  return [...counts].map(([tag, count]) => ({ tag, count })).sort((a, b) => a.tag.localeCompare(b.tag, 'en'));
}
