import React, { useState, useMemo, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import ProductFilterSidebar from '../components/products/ProductFilterSidebar';
import InventoryCard from '../components/InventoryCard';
import { 
  Package, 
  ArrowUpDown, 
  X, 
  Sparkles,
  SlidersHorizontal,
  ChevronDown
} from 'lucide-react';

export default function ProductsPage() {
  const { items, loadingItems, setSelectedProduct } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const urlCategory = searchParams.get('category');

  const [filters, setFilters] = useState(() => ({
    category: urlCategory || 'All',
    grade: 'All',
    status: 'All',
    search: '',
    sort: 'newest'
  }));

  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

  // Sync with URL category parameter
  useEffect(() => {
    if (urlCategory && urlCategory !== filters.category) {
      setFilters(prev => ({ ...prev, category: urlCategory }));
    }
  }, [urlCategory]);

  const handleFilterChange = (newFilters) => {
    setFilters(newFilters);
    if (newFilters.category && newFilters.category !== 'All') {
      setSearchParams({ category: newFilters.category });
    } else {
      setSearchParams({});
    }
  };

  const handleResetFilters = () => {
    setSearchParams({});
    setFilters({
      category: 'All',
      grade: 'All',
      status: 'All',
      search: '',
      sort: 'newest'
    });
  };

  const clearSingleFilter = (key, defaultVal = 'All') => {
    if (key === 'category') {
      setSearchParams({});
    }
    setFilters(prev => ({ ...prev, [key]: defaultVal }));
  };

  // Filter and sort items locally
  const filteredItems = useMemo(() => {
    return items.filter(item => {
      // Category filter
      if (filters.category && filters.category !== 'All') {
        const itemCat = (item.category || '').toUpperCase();
        const filterCat = filters.category.toUpperCase();
        if (itemCat !== filterCat) return false;
      }

      // Grade filter
      if (filters.grade && filters.grade !== 'All') {
        if (item.condition_grade !== filters.grade && item.conditionGrade !== filters.grade) {
          return false;
        }
      }

      // Status filter
      if (filters.status && filters.status !== 'All') {
        const itemStatus = (item.status || '').toUpperCase();
        const filterStatus = filters.status.toUpperCase();
        if (itemStatus !== filterStatus) return false;
      }

      // Search keyword
      if (filters.search && filters.search.trim() !== '') {
        const q = filters.search.toLowerCase().trim();
        const titleMatch = (item.title || '').toLowerCase().includes(q);
        const brandMatch = (item.brand || '').toLowerCase().includes(q);
        const skuMatch = (item.sku || '').toLowerCase().includes(q);
        const catMatch = (item.category || '').toLowerCase().includes(q);
        if (!titleMatch && !brandMatch && !skuMatch && !catMatch) return false;
      }

      return true;
    }).sort((a, b) => {
      const priceA = Number(a.askingPrice || a.price || a.asking_price) || 0;
      const priceB = Number(b.askingPrice || b.price || b.asking_price) || 0;

      if (filters.sort === 'price_asc') return priceA - priceB;
      if (filters.sort === 'price_desc') return priceB - priceA;
      // Default: newest
      return new Date(b.created_at || b.createdAt || 0) - new Date(a.created_at || a.createdAt || 0);
    });
  }, [items, filters]);

  return (
    <div className="min-h-screen bg-canvas py-6 sm:py-8 px-3 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto">
        
        {/* Top Header / Breadcrumb */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5 sm:mb-6">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-ink font-display tracking-tight">
              Hardware Catalogue
            </h1>
            <p className="text-xs text-muted mt-1">
              Verified 1-of-1 pre-owned PC hardware. All listings bench-tested &amp; individually serialized.
            </p>
          </div>

          {/* Mobile Filter Toggle & Sort Dropdown */}
          <div className="flex items-center justify-between sm:justify-end gap-2.5 w-full sm:w-auto">
            <button
              onClick={() => setMobileFilterOpen(true)}
              className="lg:hidden px-3.5 py-2 rounded-xl bg-white border border-hairline text-xs font-semibold text-secondary hover:text-ink flex items-center gap-1.5 shadow-clean-sm"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-red-primary" />
              <span>Filters</span>
            </button>

            <div className="flex items-center gap-2 bg-white px-3 py-2 sm:py-1.5 rounded-xl border border-hairline shadow-clean-sm text-xs flex-1 sm:flex-initial justify-between sm:justify-start">
              <div className="flex items-center gap-1.5 shrink-0">
                <ArrowUpDown className="w-3.5 h-3.5 text-muted" />
                <span className="text-muted font-medium">Sort:</span>
              </div>
              <select
                value={filters.sort}
                onChange={(e) => setFilters(prev => ({ ...prev, sort: e.target.value }))}
                className="bg-transparent text-ink font-semibold outline-none cursor-pointer min-w-0 truncate"
              >
                <option value="newest">Newest Certified</option>
                <option value="price_asc">Price: Low to High</option>
                <option value="price_desc">Price: High to Low</option>
              </select>
            </div>
          </div>
        </div>

        {/* Main Grid: Left Filter Sidebar + Right Products Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-8 items-start">
          
          {/* Left Column: Desktop Filter Sidebar */}
          <div className="hidden lg:block lg:col-span-1">
            <div className="lg:sticky lg:top-20">
              <ProductFilterSidebar
                filters={filters}
                onFilterChange={handleFilterChange}
                items={items}
                onReset={handleResetFilters}
              />
            </div>
          </div>

          {/* Mobile Slide-Over Filter Drawer */}
          {mobileFilterOpen && (
            <div className="fixed inset-0 z-50 lg:hidden flex">
              <div
                className="fixed inset-0 bg-black/50 backdrop-blur-sm"
                onClick={() => setMobileFilterOpen(false)}
              />
              <div className="relative z-10 w-full max-w-xs bg-white h-[100dvh] flex flex-col shadow-clean-xl animate-in slide-in-from-left duration-200">
                <div className="p-4 border-b border-hairline flex items-center justify-between bg-white shrink-0">
                  <span className="font-display font-bold text-sm text-ink flex items-center gap-2">
                    <SlidersHorizontal className="w-4 h-4 text-red-primary" />
                    <span>Filter Components</span>
                  </span>
                  <button
                    onClick={() => setMobileFilterOpen(false)}
                    className="p-1.5 rounded-lg border border-hairline text-secondary hover:text-ink"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex-1 overflow-y-auto p-3">
                  <ProductFilterSidebar
                    filters={filters}
                    onFilterChange={handleFilterChange}
                    items={items}
                    onReset={handleResetFilters}
                  />
                </div>
                <div className="p-4 border-t border-hairline bg-white shrink-0 safe-area-inset-bottom">
                  <button
                    onClick={() => setMobileFilterOpen(false)}
                    className="btn-red w-full py-2.5 rounded-xl text-xs font-bold text-white shadow-clean-sm"
                  >
                    Show {filteredItems.length} Verified Unit{filteredItems.length === 1 ? '' : 's'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Right Column: Product Cards Grid */}
          <div className="lg:col-span-3 flex flex-col gap-5">
            
            {/* Active Filters Bar */}
            <div className="bg-white p-3 rounded-xl border border-hairline shadow-clean-sm flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-ink">
                Showing <span className="text-red-primary font-bold">{filteredItems.length}</span> verified units
              </span>

              {/* Active Filter Tags */}
              <div className="flex flex-wrap items-center gap-1.5">
                {filters.category && filters.category !== 'All' && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-red-light text-red-primary font-semibold text-[11px] border border-red-border">
                    {filters.category}
                    <X 
                      className="w-3 h-3 cursor-pointer hover:text-red-hover" 
                      onClick={() => clearSingleFilter('category')}
                    />
                  </span>
                )}

                {filters.grade && filters.grade !== 'All' && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-subtle text-secondary font-semibold text-[11px] border border-hairline">
                    Grade: {filters.grade}
                    <X 
                      className="w-3 h-3 cursor-pointer hover:text-ink" 
                      onClick={() => clearSingleFilter('grade')}
                    />
                  </span>
                )}

                {filters.status && filters.status !== 'All' && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-subtle text-secondary font-semibold text-[11px] border border-hairline">
                    Status: {filters.status}
                    <X 
                      className="w-3 h-3 cursor-pointer hover:text-ink" 
                      onClick={() => clearSingleFilter('status')}
                    />
                  </span>
                )}

                {filters.search && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-subtle text-secondary font-semibold text-[11px] border border-hairline">
                    Search: "{filters.search}"
                    <X 
                      className="w-3 h-3 cursor-pointer hover:text-ink" 
                      onClick={() => clearSingleFilter('search', '')}
                    />
                  </span>
                )}
              </div>
            </div>

            {/* Product Grid */}
            {loadingItems ? (
              <div className="py-24 text-center">
                <div className="w-8 h-8 rounded-full border-2 border-red-primary border-t-transparent animate-spin mx-auto mb-3" />
                <p className="text-xs font-mono text-muted uppercase">
                  Benchmarking certified hardware...
                </p>
              </div>
            ) : filteredItems.length === 0 ? (
              <div className="bg-white rounded-2xl border border-hairline p-16 text-center shadow-clean-sm">
                <div className="w-14 h-14 rounded-2xl bg-subtle border border-hairline flex items-center justify-center text-muted mx-auto mb-3">
                  <Package className="w-7 h-7" />
                </div>
                <h3 className="font-bold text-ink font-display text-base mb-1">
                  No Hardware Found
                </h3>
                <p className="text-xs text-muted max-w-sm mx-auto mb-4">
                  No components matched your selected filters or keyword search. Try clearing filters to view all available verified inventory.
                </p>
                <button
                  onClick={handleResetFilters}
                  className="btn-red px-4 py-2 rounded-xl text-xs font-semibold text-white shadow-clean-sm"
                >
                  Reset All Filters
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
                {filteredItems.map(item => (
                  <InventoryCard
                    key={item.id}
                    item={item}
                    onSelectProduct={setSelectedProduct}
                  />
                ))}
              </div>
            )}

          </div>

        </div>

      </div>
    </div>
  );
}
