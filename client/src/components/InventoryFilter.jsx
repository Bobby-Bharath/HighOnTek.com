import React from 'react';
import { Search, X, SlidersHorizontal } from 'lucide-react';

export default function InventoryFilter({
  filters,
  onFilterChange,
  totalCount
}) {
  const categoryOptions = [
    { label: 'All Hardware', value: 'All' },
    { label: 'GPUs', value: 'GPU' },
    { label: 'CPUs', value: 'CPU' },
    { label: 'Motherboards', value: 'Motherboards' },
    { label: 'Memory', value: 'Memory' },
    { label: 'Storage', value: 'Storage' },
    { label: 'Power Supplies', value: 'PSU' },
    { label: 'Monitors', value: 'Monitor' },
  ];

  return (
    <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
      
      {/* Category Pills Rail */}
      <div className="flex flex-wrap items-center gap-2">
        {categoryOptions.map((cat) => {
          const isActive = filters.category === cat.value || (cat.value === 'All' && (!filters.category || filters.category === 'All'));
          return (
            <button
              key={cat.value}
              onClick={() => onFilterChange({ ...filters, category: cat.value })}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                isActive
                  ? 'btn-red text-white shadow-clean-sm'
                  : 'bg-white text-secondary hover:text-red-primary hover:border-red-border border border-hairline'
              }`}
            >
              {cat.label}
            </button>
          );
        })}
      </div>

      {/* Search Input */}
      <div className="relative w-full sm:w-72">
        <Search className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          placeholder="Search GPU, CPU, brand, SKU..."
          value={filters.search}
          onChange={(e) => onFilterChange({ ...filters, search: e.target.value })}
          className="w-full pl-9 pr-8 py-2 bg-white border border-hairline rounded-xl text-xs text-ink placeholder-muted focus:outline-none focus:border-red-primary transition-colors shadow-clean-sm"
        />
        {filters.search && (
          <button
            onClick={() => onFilterChange({ ...filters, search: '' })}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted hover:text-ink"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

    </div>
  );
}
