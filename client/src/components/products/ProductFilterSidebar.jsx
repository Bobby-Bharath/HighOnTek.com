import React, { useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import { 
  Filter, 
  RotateCcw, 
  Check, 
  SlidersHorizontal,
  Search,
  Tag,
  ShieldCheck,
  CheckCircle2,
  DollarSign
} from 'lucide-react';

export default function ProductFilterSidebar({
  filters,
  onFilterChange,
  items = [],
  onReset
}) {
  const { categories: dbCategories } = useApp();

  const categories = useMemo(() => {
    const base = [{ label: 'All Components', value: 'All' }];
    const knownValues = new Set(['ALL']);

    if (Array.isArray(dbCategories) && dbCategories.length > 0) {
      dbCategories.forEach(c => {
        if (c.slug) {
          knownValues.add(c.slug.toUpperCase());
          base.push({ label: c.label || c.slug, value: c.slug });
        }
      });
    } else {
      [
        { label: 'Graphics Cards (GPUs)', value: 'GPU' },
        { label: 'Processors (CPUs)', value: 'CPU' },
        { label: 'Motherboards', value: 'MOTHERBOARD' },
        { label: 'Memory (RAM)', value: 'RAM' },
        { label: 'Solid State (Storage)', value: 'STORAGE' },
        { label: 'Power Supplies (PSU)', value: 'PSU' },
        { label: 'Gaming Monitors', value: 'MONITOR' },
      ].forEach(c => {
        knownValues.add(c.value);
        base.push(c);
      });
    }

    items.forEach(it => {
      if (it.category) {
        const up = it.category.toUpperCase();
        if (!knownValues.has(up)) {
          knownValues.add(up);
          base.push({ label: it.category, value: it.category });
        }
      }
    });

    return base;
  }, [items, dbCategories]);

  const grades = [
    { label: 'All Grades', value: 'All' },
    { label: 'Grade A+ • Mint / Pristine', value: 'PRISTINE' },
    { label: 'Grade A • Near Mint', value: 'NEAR_MINT' },
    { label: 'Grade B+ • Light Wear', value: 'LIGHT_WEAR' },
  ];

  const statuses = [
    { label: 'All Stock Units', value: 'All' },
    { label: 'Available • 1 of 1', value: 'AVAILABLE' },
    { label: 'In Active Talks', value: 'IN_NEGOTIATION' },
    { label: 'Sold Archive', value: 'SOLD' },
  ];

  const priceRanges = [
    { label: 'All Prices', min: 0, max: Infinity },
    { label: 'Under ₹20,000', min: 0, max: 20000 },
    { label: '₹20,000 – ₹40,000', min: 20000, max: 40000 },
    { label: '₹40,000 – ₹80,000', min: 40000, max: 80000 },
    { label: 'Above ₹80,000', min: 80000, max: Infinity },
  ];

  // Helper to count items per category
  const getItemCount = (catValue) => {
    if (catValue === 'All') return items.length;
    return items.filter(i => (i.category || '').toUpperCase() === catValue.toUpperCase()).length;
  };

  const isFiltered = 
    (filters.category && filters.category !== 'All') ||
    (filters.grade && filters.grade !== 'All') ||
    (filters.status && filters.status !== 'All') ||
    (filters.search && filters.search.trim() !== '') ||
    (filters.priceRange && filters.priceRange !== 'All');

  return (
    <aside className="w-full bg-white rounded-2xl border border-hairline p-5 shadow-clean-sm flex flex-col gap-6">
      
      {/* Header */}
      <div className="flex items-center justify-between pb-3.5 border-b border-hairline">
        <div className="flex items-center gap-2 text-ink font-display font-bold text-sm">
          <SlidersHorizontal className="w-4 h-4 text-red-primary" />
          <span>Filters</span>
        </div>
        {isFiltered && (
          <button
            onClick={onReset}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-primary hover:text-red-hover transition-colors"
          >
            <RotateCcw className="w-3 h-3" />
            Reset All
          </button>
        )}
      </div>

      {/* Search Input */}
      <div>
        <label className="block text-xs font-semibold text-secondary mb-2">
          Keyword Search
        </label>
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="GPU, CPU, Brand, SKU..."
            value={filters.search || ''}
            onChange={(e) => onFilterChange({ ...filters, search: e.target.value })}
            className="w-full pl-8 pr-3 py-2 bg-subtle border border-hairline rounded-xl text-xs text-ink placeholder-muted focus:bg-white focus:border-red-primary outline-none transition-all"
          />
        </div>
      </div>

      {/* Categories Section */}
      <div>
        <div className="text-xs font-semibold text-secondary uppercase tracking-wider mb-2.5 flex items-center justify-between">
          <span>Component Type</span>
        </div>
        <div className="flex flex-col gap-1">
          {categories.map((cat) => {
            const isSelected = (filters.category || 'All') === cat.value;
            const count = getItemCount(cat.value);

            return (
              <button
                key={cat.value}
                onClick={() => onFilterChange({ ...filters, category: cat.value })}
                className={`w-full text-left px-2.5 py-1.5 rounded-xl text-xs font-medium flex items-center justify-between transition-colors ${
                  isSelected
                    ? 'bg-red-light font-bold text-red-primary border border-red-border/60'
                    : 'text-secondary hover:text-ink hover:bg-subtle'
                }`}
              >
                <span className="truncate">{cat.label}</span>
                <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                  isSelected ? 'bg-white text-red-primary font-bold' : 'bg-subtle text-muted'
                }`}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Condition Grade */}
      <div className="pt-2 border-t border-hairline">
        <div className="text-xs font-semibold text-secondary uppercase tracking-wider mb-2.5">
          Condition Grade
        </div>
        <div className="flex flex-col gap-1">
          {grades.map((gr) => {
            const isSelected = (filters.grade || 'All') === gr.value;

            return (
              <button
                key={gr.value}
                onClick={() => onFilterChange({ ...filters, grade: gr.value })}
                className={`w-full text-left px-2.5 py-1.5 rounded-xl text-xs font-medium flex items-center justify-between transition-colors ${
                  isSelected
                    ? 'bg-red-light font-bold text-red-primary border border-red-border/60'
                    : 'text-secondary hover:text-ink hover:bg-subtle'
                }`}
              >
                <span>{gr.label}</span>
                {isSelected && <Check className="w-3.5 h-3.5 text-red-primary shrink-0" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Availability Status */}
      <div className="pt-2 border-t border-hairline">
        <div className="text-xs font-semibold text-secondary uppercase tracking-wider mb-2.5">
          Availability
        </div>
        <div className="flex flex-col gap-1">
          {statuses.map((st) => {
            const isSelected = (filters.status || 'All') === st.value;

            return (
              <button
                key={st.value}
                onClick={() => onFilterChange({ ...filters, status: st.value })}
                className={`w-full text-left px-2.5 py-1.5 rounded-xl text-xs font-medium flex items-center justify-between transition-colors ${
                  isSelected
                    ? 'bg-red-light font-bold text-red-primary border border-red-border/60'
                    : 'text-secondary hover:text-ink hover:bg-subtle'
                }`}
              >
                <span>{st.label}</span>
                {isSelected && <Check className="w-3.5 h-3.5 text-red-primary shrink-0" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Quality Assurance Note */}
      <div className="p-3 rounded-xl bg-subtle border border-hairline text-[11px] text-muted flex items-start gap-2">
        <ShieldCheck className="w-4 h-4 text-emerald-text shrink-0 mt-0.5" />
        <span>Every listing is a single verified physical unit with bench diagnostics.</span>
      </div>

    </aside>
  );
}
