import { flexRender, type Header } from '@tanstack/react-table';

import type { Vm } from '../../types';

interface GridHeaderProps {
  headers: Header<Vm, unknown>[];
  height: number;
  allSelected: boolean;
  someSelected: boolean;
  onToggleAll: () => void;
}

const ARIA_SORT = { asc: 'ascending', desc: 'descending' } as const;
const SORT_ICON = { asc: '▲', desc: '▼' } as const;

export function GridHeader({ headers, height, allSelected, someSelected, onToggleAll }: GridHeaderProps) {
  return (
    <div role="rowgroup" className="grid__head" style={{ height }}>
      <div role="row" aria-rowindex={1} className="grid__row grid__row--head">
        <div role="columnheader" className="grid__cell grid__cell--check">
          <input
            type="checkbox"
            aria-label="Select all virtual machines in the list"
            checked={allSelected}
            ref={(element) => {
              if (element) element.indeterminate = someSelected && !allSelected;
            }}
            onChange={onToggleAll}
          />
        </div>
        {headers.map((header) => {
          const sorted = header.column.getIsSorted();
          return (
            <div
              key={header.id}
              role="columnheader"
              className="grid__cell"
              aria-sort={sorted ? ARIA_SORT[sorted] : 'none'}
            >
              <button type="button" className="sort-button" onClick={header.column.getToggleSortingHandler()}>
                {flexRender(header.column.columnDef.header, header.getContext())}
                <span className="sort-button__icon" aria-hidden>
                  {sorted ? SORT_ICON[sorted] : ''}
                </span>
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
