import React, { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useParams, useSearch } from "wouter";
import {
  Camera,
  ChevronRight,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { ProductCard } from "@/components/ProductCard";
import { useStore } from "@/contexts/StoreContext";
import { useSeoHead } from "@/lib/seoHead";
import { trpc } from "@/lib/trpc";
import { ALL_PROCESSES, formatInr, SHOP_BY_JOBS } from "../../../shared/catalog";
import { buildCategoryFaqs, buildCategoryGeoSummary } from "../../../shared/seoContent";

const SCROLL_KEY = "okoboji_catalog_scroll_v1";

export default function Catalog() {
  const params = useParams<{ slug?: string }>();
  const searchStr = useSearch();
  const [, setLocation] = useLocation();
  const { openPhotoSearch } = useStore();

  const urlParams = useMemo(() => new URLSearchParams(searchStr), [searchStr]);

  const initialProcess = params.slug || urlParams.get("process") || "all";
  const [q, setQ] = useState(urlParams.get("q") || "");
  const [processSlug, setProcessSlug] = useState(initialProcess);
  const [job, setJob] = useState(urlParams.get("job") || "all");
  const [driveType, setDriveType] = useState(urlParams.get("drive") || "all");
  const [availability, setAvailability] = useState<
    "all" | "in_stock" | "backorder" | "quote_only"
  >((urlParams.get("availability") as "all" | "in_stock" | "backorder" | "quote_only") || "all");
  const [minWidth, setMinWidth] = useState(urlParams.get("minWidth") || "");
  const [maxWidth, setMaxWidth] = useState(urlParams.get("maxWidth") || "");
  const [minPrice, setMinPrice] = useState(urlParams.get("minPrice") || "");
  const [maxPrice, setMaxPrice] = useState(urlParams.get("maxPrice") || "");
  const [sort, setSort] = useState<
    "featured" | "price_asc" | "price_desc" | "width_desc" | "name_asc"
  >(
    (urlParams.get("sort") as
      | "featured"
      | "price_asc"
      | "price_desc"
      | "width_desc"
      | "name_asc") || "featured"
  );
  const [page, setPage] = useState(Number(urlParams.get("page") || "1") || 1);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  // Sync state when route param or URL search changes
  useEffect(() => {
    setProcessSlug(params.slug || urlParams.get("process") || "all");
    setQ(urlParams.get("q") || "");
    setJob(urlParams.get("job") || "all");
    setDriveType(urlParams.get("drive") || "all");
    setAvailability(
      (urlParams.get("availability") as "all" | "in_stock" | "backorder" | "quote_only") || "all"
    );
    setMinWidth(urlParams.get("minWidth") || "");
    setMaxWidth(urlParams.get("maxWidth") || "");
    setMinPrice(urlParams.get("minPrice") || "");
    setMaxPrice(urlParams.get("maxPrice") || "");
    setSort(
      (urlParams.get("sort") as
        | "featured"
        | "price_asc"
        | "price_desc"
        | "width_desc"
        | "name_asc") || "featured"
    );
    setPage(Number(urlParams.get("page") || "1") || 1);
  }, [params.slug, searchStr]);

  // Push filter state into URL cleanly so Back navigation & deep links preserve selections
  const syncUrl = (overrides: Record<string, string | number | undefined>) => {
    const next = {
      q,
      process: processSlug,
      job,
      drive: driveType,
      availability,
      minWidth,
      maxWidth,
      minPrice,
      maxPrice,
      sort,
      page,
      ...overrides,
    };

    const sp = new URLSearchParams();
    if (next.q) sp.set("q", String(next.q));
    if (next.process && next.process !== "all" && !params.slug) {
      sp.set("process", String(next.process));
    }
    if (next.job && next.job !== "all") sp.set("job", String(next.job));
    if (next.drive && next.drive !== "all") sp.set("drive", String(next.drive));
    if (next.availability && next.availability !== "all") {
      sp.set("availability", String(next.availability));
    }
    if (next.minWidth) sp.set("minWidth", String(next.minWidth));
    if (next.maxWidth) sp.set("maxWidth", String(next.maxWidth));
    if (next.minPrice) sp.set("minPrice", String(next.minPrice));
    if (next.maxPrice) sp.set("maxPrice", String(next.maxPrice));
    if (next.sort && next.sort !== "featured") sp.set("sort", String(next.sort));
    if (Number(next.page) > 1) sp.set("page", String(next.page));

    const targetBase =
      next.process && next.process !== "all" ? `/category/${next.process}` : "/catalog";
    const qs = sp.toString();
    setLocation(qs ? `${targetBase}?${qs}` : targetBase);
  };

  const queryInput = useMemo(
    () => ({
      q: q.trim() || undefined,
      process: processSlug !== "all" ? processSlug : undefined,
      job: job !== "all" ? job : undefined,
      driveType: driveType !== "all" ? driveType : undefined,
      availability,
      minWidthMm: minWidth ? Number(minWidth) : undefined,
      maxWidthMm: maxWidth ? Number(maxWidth) : undefined,
      minPriceInr: minPrice ? Number(minPrice) : undefined,
      maxPriceInr: maxPrice ? Number(maxPrice) : undefined,
      sort,
      page,
      pageSize: 24,
    }),
    [q, processSlug, job, driveType, availability, minWidth, maxWidth, minPrice, maxPrice, sort, page]
  );

  const catalogQuery = trpc.catalog.list.useQuery(queryInput);
  const data = catalogQuery.data;

  // Restore scroll position when returning from a product detail page
  useEffect(() => {
    if (!data) return;
    const savedScroll = sessionStorage.getItem(SCROLL_KEY);
    if (savedScroll) {
      const y = Number(savedScroll);
      sessionStorage.removeItem(SCROLL_KEY);
      if (Number.isFinite(y) && y > 0) {
        requestAnimationFrame(() => window.scrollTo(0, y));
      }
    }
  }, [data]);

  const rememberScroll = () => {
    sessionStorage.setItem(SCROLL_KEY, String(window.scrollY));
  };

  const currentProcessDef = ALL_PROCESSES.find(p => p.slug === processSlug);
  const currentJobDef = SHOP_BY_JOBS.find(j => j.slug === job);

  const pageTitle = currentProcessDef
    ? currentProcessDef.label
    : currentJobDef
      ? currentJobDef.title
      : q
        ? `Search: “${q}”`
        : "All Machines";

  const isFilteredView = Boolean(
    q.trim() ||
      job !== "all" ||
      driveType !== "all" ||
      availability !== "all" ||
      minWidth ||
      maxWidth ||
      minPrice ||
      maxPrice ||
      sort !== "featured" ||
      page > 1
  );

  const categoryGeoSummary = currentProcessDef
    ? buildCategoryGeoSummary(
        currentProcessDef,
        data?.total ?? 0,
        data?.facets.priceRange,
        data?.facets.widthRange
      )
    : "Browse all 224 verified Okoboji commercial print-finishing machines with working-width, drive-type, and INR price filters.";

  const categoryFaqs = currentProcessDef
    ? buildCategoryFaqs(currentProcessDef, data?.total ?? 0)
    : [];

  useSeoHead({
    title: currentProcessDef
      ? `${currentProcessDef.label} Machines | Okoboji Paper Studio`.slice(0, 58)
      : "Commercial Print-Finishing Catalog | Okoboji",
    description: categoryGeoSummary.slice(0, 156),
    canonicalPath: currentProcessDef ? `/category/${currentProcessDef.slug}` : "/catalog",
    robots: isFilteredView
      ? "noindex, follow"
      : "index, follow, max-snippet:-1, max-image-preview:large",
    keywords: currentProcessDef
      ? [currentProcessDef.label, currentProcessDef.shortLabel, "okoboji", "print finishing machines"]
      : ["print finishing catalog", "paper cutters", "book binders", "creasing machines", "laminators"],
  });
  const activeFiltersCount = [
    q.trim() ? 1 : 0,
    processSlug !== "all" ? 1 : 0,
    job !== "all" ? 1 : 0,
    driveType !== "all" ? 1 : 0,
    availability !== "all" ? 1 : 0,
    minWidth ? 1 : 0,
    maxWidth ? 1 : 0,
    minPrice ? 1 : 0,
    maxPrice ? 1 : 0,
  ].reduce((a, b) => a + b, 0);

  const resetAllFilters = () => {
    setQ("");
    setProcessSlug("all");
    setJob("all");
    setDriveType("all");
    setAvailability("all");
    setMinWidth("");
    setMaxWidth("");
    setMinPrice("");
    setMaxPrice("");
    setSort("featured");
    setPage(1);
    setLocation("/catalog");
  };

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  const filterControls = (
    <div className="space-y-6">
      {/* Process / Category */}
      <div>
        <h3 className="text-xs uppercase tracking-[0.14em] text-[#62584E] font-semibold mb-3">
          Process Category
        </h3>
        <div className="space-y-1">
          <button
            type="button"
            onClick={() => {
              setProcessSlug("all");
              syncUrl({ process: "all", page: 1 });
            }}
            className={`w-full flex items-center justify-between px-3 py-2 text-sm text-left border transition-colors ${
              processSlug === "all"
                ? "border-[#A34F2A] bg-[#FFFCF6] text-[#211E1B] font-semibold"
                : "border-transparent hover:bg-[#EFE7D8]/70 text-[#211E1B]"
            }`}
          >
            <span>All Equipment</span>
          </button>
          {ALL_PROCESSES.map(proc => {
            const count = data?.facets.processes.find(f => f.value === proc.slug)?.count;
            const active = processSlug === proc.slug;
            return (
              <button
                key={proc.slug}
                type="button"
                onClick={() => {
                  setProcessSlug(proc.slug);
                  syncUrl({ process: proc.slug, page: 1 });
                  setMobileFiltersOpen(false);
                }}
                className={`w-full flex items-center justify-between px-3 py-2 text-sm text-left border transition-colors ${
                  active
                    ? "border-[#A34F2A] bg-[#FFFCF6] text-[#211E1B] font-semibold"
                    : "border-transparent hover:bg-[#EFE7D8]/70 text-[#211E1B]"
                }`}
              >
                <span>{proc.label}</span>
                {count != null && (
                  <span className="text-xs text-[#62584E] tabular-nums">{count}</span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Drive Type (Data-backed) */}
      {(data?.facets.driveTypes.length ?? 0) > 0 && (
        <div className="pt-5 border-t border-[#D8CABB]">
          <h3 className="text-xs uppercase tracking-[0.14em] text-[#62584E] font-semibold mb-3">
            Drive Type
          </h3>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setDriveType("all");
                syncUrl({ drive: "all", page: 1 });
              }}
              className={`min-h-[38px] px-3 text-xs border transition-colors ${
                driveType === "all"
                  ? "border-[#A34F2A] bg-[#211E1B] text-[#F7F2E8]"
                  : "border-[#D8CABB] bg-[#FFFCF6] text-[#211E1B]"
              }`}
            >
              Any
            </button>
            {data?.facets.driveTypes.map(f => (
              <button
                key={f.value}
                type="button"
                onClick={() => {
                  const next = driveType === f.value ? "all" : f.value;
                  setDriveType(next);
                  syncUrl({ drive: next, page: 1 });
                }}
                className={`min-h-[38px] px-3 text-xs border transition-colors ${
                  driveType === f.value
                    ? "border-[#A34F2A] bg-[#211E1B] text-[#F7F2E8]"
                    : "border-[#D8CABB] bg-[#FFFCF6] text-[#211E1B] hover:border-[#211E1B]"
                }`}
              >
                {f.value} ({f.count})
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Working Width (mm) */}
      {(data?.facets.widthRange.max ?? 0) > 0 && (
        <div className="pt-5 border-t border-[#D8CABB]">
          <h3 className="text-xs uppercase tracking-[0.14em] text-[#62584E] font-semibold mb-2">
            Working Width (mm)
          </h3>
          <p className="text-xs text-[#62584E] mb-3 tabular-nums">
            Available range: {data?.facets.widthRange.min}–{data?.facets.widthRange.max} mm
          </p>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              value={minWidth}
              onChange={e => setMinWidth(e.target.value)}
              onBlur={() => syncUrl({ minWidth, page: 1 })}
              placeholder="Min mm"
              aria-label="Minimum working width in millimeters"
              className="w-full min-h-[42px] px-2.5 bg-[#FFFCF6] border border-[#D8CABB] text-sm tabular-nums"
            />
            <input
              type="number"
              value={maxWidth}
              onChange={e => setMaxWidth(e.target.value)}
              onBlur={() => syncUrl({ maxWidth, page: 1 })}
              placeholder="Max mm"
              aria-label="Maximum working width in millimeters"
              className="w-full min-h-[42px] px-2.5 bg-[#FFFCF6] border border-[#D8CABB] text-sm tabular-nums"
            />
          </div>
          <div className="flex flex-wrap gap-1.5 mt-2.5">
            {[
              { label: "A4 (≥297)", min: "297" },
              { label: "A3 (≥330)", min: "330" },
              { label: "≥500 mm", min: "500" },
              { label: "≥1000 mm", min: "1000" },
            ].map(preset => (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  setMinWidth(preset.min);
                  setMaxWidth("");
                  syncUrl({ minWidth: preset.min, maxWidth: "", page: 1 });
                }}
                className="text-[0.7rem] px-2 py-1 border border-[#D8CABB] bg-[#FFFCF6] hover:border-[#211E1B]"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Price Range (INR) */}
      {(data?.facets.priceRange.max ?? 0) > 0 && (
        <div className="pt-5 border-t border-[#D8CABB]">
          <h3 className="text-xs uppercase tracking-[0.14em] text-[#62584E] font-semibold mb-2">
            Price Range (INR)
          </h3>
          <p className="text-xs text-[#62584E] mb-3 tabular-nums">
            {formatInr(data?.facets.priceRange.min)} – {formatInr(data?.facets.priceRange.max)}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              value={minPrice}
              onChange={e => setMinPrice(e.target.value)}
              onBlur={() => syncUrl({ minPrice, page: 1 })}
              placeholder="Min ₹"
              aria-label="Minimum price in INR"
              className="w-full min-h-[42px] px-2.5 bg-[#FFFCF6] border border-[#D8CABB] text-sm tabular-nums"
            />
            <input
              type="number"
              value={maxPrice}
              onChange={e => setMaxPrice(e.target.value)}
              onBlur={() => syncUrl({ maxPrice, page: 1 })}
              placeholder="Max ₹"
              aria-label="Maximum price in INR"
              className="w-full min-h-[42px] px-2.5 bg-[#FFFCF6] border border-[#D8CABB] text-sm tabular-nums"
            />
          </div>
        </div>
      )}

      {/* Availability */}
      <div className="pt-5 border-t border-[#D8CABB]">
        <h3 className="text-xs uppercase tracking-[0.14em] text-[#62584E] font-semibold mb-3">
          Availability
        </h3>
        <div className="space-y-1.5">
          {[
            { value: "all", label: "All machines" },
            { value: "in_stock", label: "In stock (direct checkout)" },
            { value: "backorder", label: "On order / Ask availability" },
          ].map(opt => (
            <label
              key={opt.value}
              className="flex items-center gap-2.5 min-h-[38px] text-sm cursor-pointer"
            >
              <input
                type="radio"
                name="availability"
                checked={availability === opt.value}
                onChange={() => {
                  const val = opt.value as "all" | "in_stock" | "backorder" | "quote_only";
                  setAvailability(val);
                  syncUrl({ availability: val, page: 1 });
                }}
                className="accent-[#A34F2A] w-4 h-4"
              />
              <span>{opt.label}</span>
            </label>
          ))}
        </div>
      </div>

      {activeFiltersCount > 0 && (
        <button
          type="button"
          onClick={resetAllFilters}
          className="studio-btn-outline w-full text-xs"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset all filters</span>
        </button>
      )}
    </div>
  );

  return (
    <div className="studio-shell py-8 lg:py-10">
      {/* Breadcrumbs */}
      <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-[#62584E] mb-4">
        <Link href="/" className="hover:text-[#211E1B]">
          Home
        </Link>
        <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
        <Link href="/catalog" className="hover:text-[#211E1B]">
          Catalog
        </Link>
        {currentProcessDef && (
          <>
            <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="text-[#211E1B] font-medium">{currentProcessDef.label}</span>
          </>
        )}
      </nav>

      {/* Header Row: Title + Search + Sort */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 pb-6 border-b border-[#D8CABB]">
        <div>
          <div className="flex items-center gap-2.5 mb-2">
            <span className="studio-rule" aria-hidden="true" />
            <span className="text-xs uppercase tracking-[0.14em] text-[#62584E] font-semibold">
              Okoboji Machinery Catalog
            </span>
          </div>
          <h1 className="font-editorial text-4xl sm:text-5xl text-[#211E1B]">{pageTitle}</h1>
          {currentProcessDef && (
            <p
              data-geo-snippet="true"
              className="text-sm text-[#211E1B]/90 mt-3 max-w-2xl bg-[#FFFCF6] border border-[#D8CABB] border-l-2 border-l-[#A34F2A] px-4 py-3 leading-relaxed"
            >
              {categoryGeoSummary}
            </p>
          )}
        </div>

        {/* Inline Catalog Search */}
        <form
          onSubmit={e => {
            e.preventDefault();
            syncUrl({ q: q.trim(), page: 1 });
          }}
          className="flex gap-2 w-full lg:w-[440px]"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#62584E] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={q}
              onChange={e => setQ(e.target.value)}
              placeholder="Model, SKU, visiting card, 520H..."
              aria-label="Filter catalog by keyword, SKU or model"
              className="w-full min-h-[44px] pl-10 pr-3 bg-[#FFFCF6] border border-[#D8CABB] rounded-[2px]"
            />
          </div>
          <button type="submit" className="studio-btn-primary px-5">
            Find
          </button>
        </form>
      </div>

      {/* Result Count, Mobile Filter Button, Sort & Active Filter Chips */}
      <div className="flex flex-wrap items-center justify-between gap-3 py-4 border-b border-[#D8CABB]/70">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileFiltersOpen(true)}
            className="lg:hidden studio-btn-outline text-xs px-3.5 py-2"
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span>Filters {activeFiltersCount > 0 ? `(${activeFiltersCount})` : ""}</span>
          </button>
          <p className="text-sm text-[#62584E] tabular-nums" aria-live="polite">
            {catalogQuery.isLoading
              ? "Loading catalog…"
              : `${data?.total ?? 0} verified machine${data?.total === 1 ? "" : "s"}`}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <label htmlFor="catalog-sort" className="text-xs text-[#62584E] hidden sm:inline">
            Sort by
          </label>
          <select
            id="catalog-sort"
            value={sort}
            onChange={e => {
              const val = e.target.value as
                | "featured"
                | "price_asc"
                | "price_desc"
                | "width_desc"
                | "name_asc";
              setSort(val);
              syncUrl({ sort: val, page: 1 });
            }}
            className="min-h-[44px] px-3 bg-[#FFFCF6] border border-[#D8CABB] text-sm rounded-[2px]"
          >
            <option value="featured">Recommended</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="width_desc">Working Width: Widest</option>
            <option value="name_asc">Name: A to Z</option>
          </select>
        </div>
      </div>

      {/* Active Filter Chips */}
      {activeFiltersCount > 0 && (
        <div className="flex flex-wrap items-center gap-2 pt-4">
          {q && (
            <button
              type="button"
              onClick={() => {
                setQ("");
                syncUrl({ q: "", page: 1 });
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs bg-[#FFFCF6] border border-[#A34F2A] text-[#211E1B]"
            >
              <span>Search: {q}</span>
              <X className="w-3.5 h-3.5 text-[#A34F2A]" />
            </button>
          )}
          {job !== "all" && (
            <button
              type="button"
              onClick={() => {
                setJob("all");
                syncUrl({ job: "all", page: 1 });
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs bg-[#FFFCF6] border border-[#A34F2A] text-[#211E1B]"
            >
              <span>Job: {job}</span>
              <X className="w-3.5 h-3.5 text-[#A34F2A]" />
            </button>
          )}
          {driveType !== "all" && (
            <button
              type="button"
              onClick={() => {
                setDriveType("all");
                syncUrl({ drive: "all", page: 1 });
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs bg-[#FFFCF6] border border-[#A34F2A] text-[#211E1B]"
            >
              <span>Drive: {driveType}</span>
              <X className="w-3.5 h-3.5 text-[#A34F2A]" />
            </button>
          )}
          {(minWidth || maxWidth) && (
            <button
              type="button"
              onClick={() => {
                setMinWidth("");
                setMaxWidth("");
                syncUrl({ minWidth: "", maxWidth: "", page: 1 });
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs bg-[#FFFCF6] border border-[#A34F2A] text-[#211E1B]"
            >
              <span>
                Width: {minWidth || "0"}–{maxWidth || "max"} mm
              </span>
              <X className="w-3.5 h-3.5 text-[#A34F2A]" />
            </button>
          )}
          {availability !== "all" && (
            <button
              type="button"
              onClick={() => {
                setAvailability("all");
                syncUrl({ availability: "all", page: 1 });
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs bg-[#FFFCF6] border border-[#A34F2A] text-[#211E1B]"
            >
              <span>Status: {availability.replace("_", " ")}</span>
              <X className="w-3.5 h-3.5 text-[#A34F2A]" />
            </button>
          )}
          <button
            type="button"
            onClick={resetAllFilters}
            className="text-xs font-medium text-[#A34F2A] hover:underline px-2 py-1"
          >
            Reset all
          </button>
        </div>
      )}

      {/* Main Content: Desktop Filter Rail + Product Grid */}
      <div className="mt-7 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <aside aria-label="Catalog filters" className="hidden lg:block lg:col-span-3 pr-2">
          {filterControls}
        </aside>

        <div className="lg:col-span-9">
          {catalogQuery.isLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
              {Array.from({ length: 9 }).map((_, i) => (
                <div
                  key={i}
                  className="h-[430px] bg-[#FFFCF6] border border-[#D8CABB] animate-pulse"
                />
              ))}
            </div>
          ) : (data?.items.length ?? 0) === 0 ? (
            <div className="border border-[#D8CABB] bg-[#FFFCF6] p-8 sm:p-12 text-center space-y-4">
              <h2 className="font-editorial text-3xl text-[#211E1B]">
                No machines match these criteria
              </h2>
              <p className="text-sm text-[#62584E] max-w-lg mx-auto">
                Try broadening your working-width or price range, search by a machine photo, or ask
                Okoboji to source a specific unlisted model.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button type="button" onClick={resetAllFilters} className="studio-btn-primary">
                  Reset filters
                </button>
                <button type="button" onClick={openPhotoSearch} className="studio-btn-pill">
                  <Camera className="w-4 h-4" />
                  <span>Search by photo</span>
                </button>
                <Link href="/quote" className="studio-btn-outline">
                  Ask Okoboji to source it
                </Link>
              </div>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
                {data!.items.map(product => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    onActionNavigate={rememberScroll}
                  />
                ))}
              </div>

              {/* Pagination */}
              {totalPages > 1 && (
                <nav
                  aria-label="Catalog pagination"
                  className="mt-10 pt-6 border-t border-[#D8CABB] flex items-center justify-between gap-4"
                >
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => {
                      const next = Math.max(1, page - 1);
                      setPage(next);
                      syncUrl({ page: next });
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                    className="studio-btn-outline text-xs disabled:opacity-40"
                  >
                    ← Previous
                  </button>
                  <span className="text-sm text-[#62584E] tabular-nums">
                    Page {page} of {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => {
                      const next = Math.min(totalPages, page + 1);
                      setPage(next);
                      syncUrl({ page: next });
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                    className="studio-btn-outline text-xs disabled:opacity-40"
                  >
                    Next →
                  </button>
                </nav>
              )}
            </>
          )}

          {/* Category FAQs matching JSON-LD FAQPage schema */}
          {categoryFaqs.length > 0 && !isFilteredView && (
            <section aria-labelledby="cat-faq-heading" className="mt-14 pt-8 border-t border-[#D8CABB]">
              <div className="flex items-center gap-2.5 mb-5">
                <span className="studio-rule" />
                <h2 id="cat-faq-heading" className="font-editorial text-3xl text-[#211E1B]">
                  {currentProcessDef?.label} machine FAQs
                </h2>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {categoryFaqs.map((faq, idx) => (
                  <details key={idx} className="bg-[#FFFCF6] border border-[#D8CABB] p-4">
                    <summary className="font-medium text-sm text-[#211E1B] cursor-pointer list-none flex items-start justify-between gap-3">
                      <span>{faq.q}</span>
                      <span className="text-[#A34F2A] text-lg leading-none">+</span>
                    </summary>
                    <p className="text-sm text-[#62584E] mt-3 pt-3 border-t border-[#D8CABB]/60 leading-relaxed">
                      {faq.a}
                    </p>
                  </details>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>

      {/* Mobile & Tablet Filter Sheet */}
      {mobileFiltersOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Filter machines"
          className="fixed inset-0 z-50 lg:hidden flex justify-end bg-[#211E1B]/50"
        >
          <div className="w-full max-w-sm bg-[#F7F2E8] h-full flex flex-col shadow-2xl border-l border-[#D8CABB]">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#D8CABB] bg-[#FFFCF6]">
              <h2 className="font-editorial text-2xl text-[#211E1B]">Filter machines</h2>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                aria-label="Close filter sheet"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-5">{filterControls}</div>
            <div className="p-4 border-t border-[#D8CABB] bg-[#FFFCF6]">
              <button
                type="button"
                onClick={() => {
                  syncUrl({ minWidth, maxWidth, minPrice, maxPrice, page: 1 });
                  setMobileFiltersOpen(false);
                }}
                className="studio-btn-primary w-full"
              >
                Show {data?.total ?? 0} machines
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
