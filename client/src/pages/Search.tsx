import React, { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useSearch } from "wouter";
import {
  ArrowRight,
  BookOpen,
  Camera,
  HelpCircle,
  Layers,
  Search as SearchIcon,
  SlidersHorizontal,
} from "lucide-react";
import { useStore } from "@/contexts/StoreContext";
import { useSeoHead } from "@/lib/seoHead";
import { trpc } from "@/lib/trpc";
import { ALL_PROCESSES } from "../../../shared/catalog";

export default function SearchPage() {
  const searchStr = useSearch();
  const [, setLocation] = useLocation();
  const { openPhotoSearch } = useStore();
  const urlParams = useMemo(() => new URLSearchParams(searchStr), [searchStr]);

  const [inputVal, setInputVal] = useState(urlParams.get("q") || "");
  const [submittedQ, setSubmittedQ] = useState(urlParams.get("q") || "");
  const [processSlug, setProcessSlug] = useState(urlParams.get("process") || "all");
  const [availability, setAvailability] = useState<"all" | "in_stock" | "backorder" | "quote_only">(
    (urlParams.get("availability") as "all" | "in_stock" | "backorder" | "quote_only") || "all"
  );
  const [sort, setSort] = useState<
    "relevance" | "featured" | "price_asc" | "price_desc" | "width_desc" | "name_asc"
  >("relevance");

  useEffect(() => {
    const qParam = urlParams.get("q") || "";
    setInputVal(qParam);
    setSubmittedQ(qParam);
    setProcessSlug(urlParams.get("process") || "all");
  }, [searchStr]);

  useSeoHead({
    title: submittedQ ? `Search: ${submittedQ} | Okoboji` : "Search Catalog, Guides & FAQs | Okoboji",
    description:
      "Fast typo-tolerant search across 224 Okoboji commercial print-finishing machines, process collections, technical buying guides, and FAQs.",
    robots: "noindex, follow",
    canonicalPath: null,
  });

  const searchQuery = trpc.search.unified.useQuery(
    {
      q: submittedQ,
      process: processSlug !== "all" ? processSlug : undefined,
      availability,
      sort,
      limit: 24,
      logQuery: submittedQ.trim().length >= 2,
    },
    { enabled: true }
  );

  const data = searchQuery.data;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = inputVal.trim();
    setSubmittedQ(clean);
    const sp = new URLSearchParams();
    if (clean) sp.set("q", clean);
    if (processSlug !== "all") sp.set("process", processSlug);
    setLocation(sp.toString() ? `/search?${sp.toString()}` : "/search");
  };

  const applySuggestion = (term: string) => {
    setInputVal(term);
    setSubmittedQ(term);
    setLocation(`/search?q=${encodeURIComponent(term)}`);
  };

  return (
    <div className="studio-shell py-8 lg:py-12 space-y-8">
      <header className="space-y-4 border-b border-[#D8CABB] pb-6">
        <div className="flex items-center gap-2.5">
          <span className="studio-rule" />
          <span className="text-xs uppercase tracking-[0.14em] text-[#62584E] font-semibold">
            Unified Typo-Tolerant Search
          </span>
        </div>
        <h1 className="font-editorial text-4xl sm:text-5xl text-[#211E1B]">
          {submittedQ ? `Results for “${submittedQ}”` : "Search Okoboji Paper Studio"}
        </h1>

        <form onSubmit={handleSubmit} role="search" className="flex flex-col sm:flex-row gap-3 max-w-3xl">
          <div className="relative flex-1">
            <SearchIcon className="w-4 h-4 text-[#62584E] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={inputVal}
              onChange={e => setInputVal(e.target.value)}
              placeholder="Search machines, SKUs, GSM cardstock, A4/SRA3, creasers, guides..."
              aria-label="Search Okoboji machines, collections, guides and FAQs"
              className="w-full min-h-[48px] pl-10 pr-4 bg-[#FFFCF6] border border-[#D8CABB] text-base"
            />
          </div>
          <button type="submit" className="studio-btn-primary px-6">
            Search
          </button>
          <button type="button" onClick={openPhotoSearch} className="studio-btn-pill">
            <Camera className="w-4 h-4" />
            <span>Photo search</span>
          </button>
        </form>

        {/* Filter Bar */}
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <span className="inline-flex items-center gap-1.5 text-xs text-[#62584E] font-semibold uppercase tracking-[0.1em]">
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Filter:
          </span>
          <select
            aria-label="Filter by category"
            value={processSlug}
            onChange={e => setProcessSlug(e.target.value)}
            className="min-h-[40px] px-3 bg-[#FFFCF6] border border-[#D8CABB] text-sm"
          >
            <option value="all">All categories</option>
            {ALL_PROCESSES.map(p => (
              <option key={p.slug} value={p.slug}>{p.label}</option>
            ))}
          </select>
          <select
            aria-label="Filter by availability"
            value={availability}
            onChange={e =>
              setAvailability(e.target.value as "all" | "in_stock" | "backorder" | "quote_only")
            }
            className="min-h-[40px] px-3 bg-[#FFFCF6] border border-[#D8CABB] text-sm"
          >
            <option value="all">Any availability</option>
            <option value="in_stock">In stock</option>
            <option value="backorder">On order</option>
          </select>
          <select
            aria-label="Sort results"
            value={sort}
            onChange={e =>
              setSort(
                e.target.value as
                  | "relevance"
                  | "featured"
                  | "price_asc"
                  | "price_desc"
                  | "width_desc"
                  | "name_asc"
              )
            }
            className="min-h-[40px] px-3 bg-[#FFFCF6] border border-[#D8CABB] text-sm"
          >
            <option value="relevance">Sort: Best match</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="width_desc">Working Width: Widest</option>
            <option value="name_asc">Name: A–Z</option>
          </select>
        </div>

        {(data?.expandedSynonyms?.length ?? 0) > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#62584E]">
            <span>Related print terms matched:</span>
            {data!.expandedSynonyms.map(syn => (
              <button
                key={syn}
                type="button"
                onClick={() => applySuggestion(syn)}
                className="px-2.5 py-1 bg-[#FFFCF6] border border-[#D8CABB] hover:border-[#A34F2A] text-[#211E1B]"
              >
                {syn}
              </button>
            ))}
          </div>
        )}
      </header>

      {searchQuery.isLoading ? (
        <div className="h-48 bg-[#FFFCF6] border border-[#D8CABB] animate-pulse" />
      ) : data &&
        data.totalProducts === 0 &&
        data.collections.length === 0 &&
        data.guides.length === 0 &&
        data.faqs.length === 0 ? (
        <div className="bg-[#FFFCF6] border border-[#D8CABB] p-8 sm:p-12 text-center space-y-4">
          <h2 className="font-editorial text-3xl text-[#211E1B]">
            No exact matches for “{submittedQ}”
          </h2>
          <p className="text-sm text-[#62584E] max-w-lg mx-auto">
            Try one of these popular print-finishing searches, upload a machine nameplate photo, or
            ask Okoboji to source the model.
          </p>
          <div className="flex flex-wrap justify-center gap-2 pt-1">
            {data.suggestions.map(s => (
              <button
                key={s}
                type="button"
                onClick={() => applySuggestion(s)}
                className="px-3 py-2 text-xs bg-[#F7F2E8] border border-[#D8CABB] hover:border-[#A34F2A]"
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-10">
          {/* Matching Categories */}
          {(data?.collections.length ?? 0) > 0 && (
            <section aria-labelledby="search-cats" className="space-y-3">
              <h2 id="search-cats" className="text-xs uppercase tracking-[0.14em] text-[#62584E] font-semibold flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#A34F2A]" />
                <span>Matching Categories ({data!.collections.length})</span>
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {data!.collections.map(col => (
                  <Link
                    key={col.slug}
                    href={col.url}
                    className="bg-[#FFFCF6] border border-[#D8CABB] hover:border-[#A34F2A] p-4 block transition-colors"
                  >
                    <p className="font-editorial text-xl text-[#211E1B]">{col.label}</p>
                    <p className="text-xs text-[#62584E] mt-1">{col.count} verified machines</p>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* Matching Machines */}
          {(data?.products.length ?? 0) > 0 && (
            <section aria-labelledby="search-products" className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 id="search-products" className="font-editorial text-3xl text-[#211E1B]">
                  Machines ({data!.totalProducts})
                </h2>
                <Link
                  href={submittedQ ? `/catalog?q=${encodeURIComponent(submittedQ)}` : "/catalog"}
                  className="text-xs font-semibold text-[#A34F2A] hover:underline"
                >
                  Open full filter view →
                </Link>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {data!.products.map(p => (
                  <Link
                    key={p.id}
                    href={`/product/${p.slug}`}
                    className="bg-[#FFFCF6] border border-[#D8CABB] hover:border-[#A34F2A] p-4 flex gap-4 items-center transition-colors"
                  >
                    <div className="w-20 h-20 bg-[#F7F2E8] border border-[#D8CABB]/60 p-2 flex items-center justify-center shrink-0">
                      {p.thumbnail ? (
                        <img
                          src={p.thumbnail}
                          alt={p.name}
                          loading="lazy"
                          className="max-w-full max-h-full object-contain"
                        />
                      ) : (
                        <span className="text-[10px] text-[#62584E]">Okoboji</span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="text-sm font-semibold text-[#211E1B] line-clamp-2">{p.name}</p>
                      <p className="text-xs text-[#62584E] truncate">
                        {p.categoryPath} {p.workingWidthMm ? `· ${p.workingWidthMm} mm` : ""}
                      </p>
                      <p className="text-sm font-semibold text-[#A34F2A] tabular-nums">
                        {p.priceFormatted}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* Matching Buying Guides */}
          {(data?.guides.length ?? 0) > 0 && (
            <section aria-labelledby="search-guides" className="space-y-3">
              <h2 id="search-guides" className="text-xs uppercase tracking-[0.14em] text-[#62584E] font-semibold flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[#A34F2A]" />
                <span>Technical Buying Guides ({data!.guides.length})</span>
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {data!.guides.map(g => (
                  <Link
                    key={g.slug}
                    href={g.url}
                    className="bg-[#FFFCF6] border border-[#D8CABB] hover:border-[#A34F2A] p-5 block transition-colors space-y-2"
                  >
                    <p className="font-editorial text-xl text-[#211E1B]">{g.title}</p>
                    <p className="text-xs text-[#62584E] leading-relaxed">{g.directAnswer}</p>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#A34F2A]">
                      <span>Read guide</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* Matching FAQs */}
          {(data?.faqs.length ?? 0) > 0 && (
            <section aria-labelledby="search-faqs" className="space-y-3">
              <h2 id="search-faqs" className="text-xs uppercase tracking-[0.14em] text-[#62584E] font-semibold flex items-center gap-2">
                <HelpCircle className="w-4 h-4 text-[#A34F2A]" />
                <span>Direct FAQ Answers ({data!.faqs.length})</span>
              </h2>
              <div className="space-y-3">
                {data!.faqs.map((f, idx) => (
                  <div key={idx} className="bg-[#FFFCF6] border border-[#D8CABB] p-4 space-y-1.5">
                    <p className="text-sm font-semibold text-[#211E1B]">{f.question}</p>
                    <p className="text-sm text-[#62584E] leading-relaxed">{f.answer}</p>
                    <Link href={f.sourceUrl} className="inline-block text-xs text-[#A34F2A] hover:underline">
                      Source: {f.sourceTitle} →
                    </Link>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
