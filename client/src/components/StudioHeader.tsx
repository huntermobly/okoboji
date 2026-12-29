import React, { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import {
  Bookmark,
  Camera,
  ChevronDown,
  FileText,
  GitCompareArrows,
  Menu,
  Search,
  ShoppingBag,
  User,
  X,
} from "lucide-react";
import { useAuth } from "@/_core/hooks/useAuth";
import { useStore } from "@/contexts/StoreContext";
import { trpc } from "@/lib/trpc";
import {
  ALL_PROCESSES,
  formatInr,
  PRIMARY_FOUR_PROCESSES,
  SHOP_BY_JOBS,
} from "../../../shared/catalog";

type OpenMenu = "shop" | "machines" | "industries" | null;

export function StudioHeader() {
  const [location, setLocation] = useLocation();
  const { user, isAuthenticated } = useAuth();
  const { savedIds, cartCount, quoteCount, compareIds, openPhotoSearch, storeSettings } = useStore();

  const [openMenu, setOpenMenu] = useState<OpenMenu>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchInput, setSearchInput] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(-1);

  const headerRef = useRef<HTMLElement>(null);
  const openerRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(searchInput.trim()), 180);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const suggestionsQuery = trpc.catalog.suggestions.useQuery(
    { q: debouncedQuery },
    { enabled: false }
  );

  const unifiedQuery = trpc.search.unified.useQuery(
    { q: debouncedQuery, limit: 5, logQuery: false },
    { enabled: openMenu === "shop" && debouncedQuery.length >= 2 }
  );

  const flatAutocompleteItems = [
    ...(unifiedQuery.data?.products ?? []).map(p => ({
      key: `p-${p.id}`,
      href: `/product/${p.slug}`,
      label: p.name,
      sub: `${p.categoryPath}${p.sku ? ` · SKU ${p.sku}` : ""}`,
      meta: p.priceFormatted,
      thumbnail: p.thumbnail,
      badge: "Machine",
    })),
    ...(unifiedQuery.data?.collections ?? []).slice(0, 2).map(c => ({
      key: `c-${c.slug}`,
      href: c.url,
      label: c.label,
      sub: `${c.count} machines · ${c.shortLabel}`,
      meta: "Category",
      thumbnail: null,
      badge: "Collection",
    })),
    ...(unifiedQuery.data?.guides ?? []).slice(0, 2).map(g => ({
      key: `g-${g.slug}`,
      href: g.url,
      label: g.title,
      sub: g.category,
      meta: "Guide",
      thumbnail: null,
      badge: "Guide",
    })),
  ];

  useEffect(() => {
    setActiveIdx(-1);
  }, [debouncedQuery, openMenu]);

  // Close menus on route change
  useEffect(() => {
    setOpenMenu(null);
    setMobileMenuOpen(false);
  }, [location]);

  // Escape closes dropdowns/drawer and restores focus to opener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (openMenu) {
          const prev = openMenu;
          setOpenMenu(null);
          openerRefs.current[prev]?.focus();
        } else if (mobileMenuOpen) {
          setMobileMenuOpen(false);
          openerRefs.current["mobile"]?.focus();
        }
      }
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [openMenu, mobileMenuOpen]);

  useEffect(() => {
    if (openMenu === "shop") {
      setTimeout(() => searchInputRef.current?.focus(), 40);
    }
  }, [openMenu]);

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (activeIdx >= 0 && flatAutocompleteItems[activeIdx]) {
      const target = flatAutocompleteItems[activeIdx];
      setOpenMenu(null);
      setMobileMenuOpen(false);
      setLocation(target.href);
      return;
    }
    const q = searchInput.trim();
    setOpenMenu(null);
    setMobileMenuOpen(false);
    setLocation(q ? `/search?q=${encodeURIComponent(q)}` : "/search");
  };

  const toggleMenu = (menu: OpenMenu) => {
    setOpenMenu(prev => (prev === menu ? null : menu));
  };

  const shopBadgeCount = cartCount + quoteCount;

  return (
    <header
      ref={headerRef}
      className="sticky top-0 z-40 w-full bg-[#F7F2E8]/95 backdrop-blur-sm border-b border-[#D8CABB]"
    >
      {storeSettings.general.announcementEnabled && storeSettings.general.announcementText && (
        <div className="bg-[#211E1B] text-[#F7F2E8] text-xs py-2 px-4 text-center">
          <Link
            href={storeSettings.general.announcementLink || "/support"}
            className="hover:underline inline-flex items-center gap-2"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-[#A34F2A]" aria-hidden="true" />
            <span>{storeSettings.general.announcementText}</span>
          </Link>
        </div>
      )}
      {/* Main Desktop & Tablet Header Row */}
      <div className="studio-shell">
        <div className="flex items-center justify-between h-[72px] lg:h-[78px] gap-3">
          {/* Left: OKOBOJI Wordmark */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              ref={el => {
                openerRefs.current["mobile"] = el;
              }}
              type="button"
              onClick={() => setMobileMenuOpen(v => !v)}
              aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={mobileMenuOpen}
              className="lg:hidden inline-flex items-center justify-center min-h-[44px] min-w-[44px] -ml-2 text-[#211E1B] hover:text-[#A34F2A] transition-colors"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>

            <Link
              href="/"
              aria-label="Okoboji Paper Studio home"
              className="inline-flex items-center hover:opacity-90 transition-opacity py-1"
            >
              <img
                src="/images/okoboji-logo.png"
                alt="Okoboji — Fulfilling Aspirations"
                width={143}
                height={44}
                className="h-9 sm:h-11 w-auto object-contain block"
              />
            </Link>
          </div>

          {/* Center: Desktop Navigation (Shop, Machines, Industries, Support) */}
          <nav
            aria-label="Primary"
            className="hidden lg:flex items-center justify-center gap-8 xl:gap-10"
          >
            <button
              ref={el => {
                openerRefs.current["shop"] = el;
              }}
              type="button"
              onClick={() => toggleMenu("shop")}
              aria-expanded={openMenu === "shop"}
              aria-haspopup="true"
              className={`inline-flex items-center gap-1.5 min-h-[44px] text-[0.95rem] font-medium transition-colors ${
                openMenu === "shop" ? "text-[#A34F2A]" : "text-[#211E1B] hover:text-[#A34F2A]"
              }`}
            >
              <span>Shop</span>
              {shopBadgeCount > 0 && (
                <span className="inline-flex items-center justify-center px-1.5 min-w-[20px] h-5 text-[0.7rem] font-semibold bg-[#211E1B] text-[#F7F2E8] rounded-[2px] tabular-nums">
                  {shopBadgeCount}
                </span>
              )}
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${
                  openMenu === "shop" ? "rotate-180" : ""
                }`}
              />
            </button>

            <button
              ref={el => {
                openerRefs.current["machines"] = el;
              }}
              type="button"
              onClick={() => toggleMenu("machines")}
              aria-expanded={openMenu === "machines"}
              aria-haspopup="true"
              className={`inline-flex items-center gap-1.5 min-h-[44px] text-[0.95rem] font-medium transition-colors ${
                openMenu === "machines" ? "text-[#A34F2A]" : "text-[#211E1B] hover:text-[#A34F2A]"
              }`}
            >
              <span>Machines</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${
                  openMenu === "machines" ? "rotate-180" : ""
                }`}
              />
            </button>

            <button
              ref={el => {
                openerRefs.current["industries"] = el;
              }}
              type="button"
              onClick={() => toggleMenu("industries")}
              aria-expanded={openMenu === "industries"}
              aria-haspopup="true"
              className={`inline-flex items-center gap-1.5 min-h-[44px] text-[0.95rem] font-medium transition-colors ${
                openMenu === "industries" ? "text-[#A34F2A]" : "text-[#211E1B] hover:text-[#A34F2A]"
              }`}
            >
              <span>Industries</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${
                  openMenu === "industries" ? "rotate-180" : ""
                }`}
              />
            </button>

            <Link
              href="/guides"
              className={`inline-flex items-center min-h-[44px] text-[0.95rem] font-medium transition-colors ${
                location.startsWith("/guides") ? "text-[#A34F2A]" : "text-[#211E1B] hover:text-[#A34F2A]"
              }`}
            >
              Guides
            </Link>

            <Link
              href="/support"
              className={`inline-flex items-center min-h-[44px] text-[0.95rem] font-medium transition-colors ${
                location === "/support" ? "text-[#A34F2A]" : "text-[#211E1B] hover:text-[#A34F2A]"
              }`}
            >
              Support
            </Link>
            {user?.role === "admin" && (
              <Link
                href="/admin"
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold uppercase tracking-[0.12em] bg-[#211E1B] text-[#F7F2E8] hover:bg-[#A34F2A] transition-colors rounded-[2px]"
              >
                <span>Admin</span>
              </Link>
            )}
          </nav>

          {/* Right: Hairline divider + Search by photo pill + Bookmark icon */}
          <div className="flex items-center gap-2 sm:gap-4 shrink-0">
            <span
              aria-hidden="true"
              className="hidden lg:block w-px h-7 bg-[#D8CABB]"
            />

            {/* Tablet & Desktop Search by photo pill */}
            {storeSettings.features.enablePhotoSearch && (
              <button
                type="button"
                onClick={openPhotoSearch}
                className="hidden sm:inline-flex studio-btn-pill text-[0.9rem]"
              >
                <Camera className="w-[18px] h-[18px] stroke-[1.6]" aria-hidden="true" />
                <span>Search by photo</span>
              </button>
            )}

            {/* Saved Machines Bookmark Icon */}
            <Link
              href="/saved"
              aria-label={`Saved machines (${savedIds.length})`}
              className="relative inline-flex items-center justify-center min-h-[44px] min-w-[44px] text-[#211E1B] hover:text-[#A34F2A] transition-colors"
            >
              <Bookmark className="w-[21px] h-[21px] stroke-[1.6]" aria-hidden="true" />
              {savedIds.length > 0 && (
                <span className="absolute top-1.5 right-1 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 text-[0.68rem] font-semibold bg-[#A34F2A] text-[#FFFCF6] rounded-full tabular-nums">
                  {savedIds.length}
                </span>
              )}
            </Link>
          </div>
        </div>

        {/* Phone (< 640px) labeled camera action row directly below wordmark & menu */}
        <div className="sm:hidden pb-3 pt-0.5 flex items-center gap-2">
          <button
            type="button"
            onClick={openPhotoSearch}
            className="studio-btn-pill flex-1 text-[0.875rem] py-2"
          >
            <Camera className="w-4 h-4 stroke-[1.7]" aria-hidden="true" />
            <span>Search by photo</span>
          </button>
          <Link
            href="/search"
            aria-label="Search catalog and guides"
            className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] border border-[#D8CABB] bg-[#FFFCF6] rounded-[2px] text-[#211E1B]"
          >
            <Search className="w-4 h-4" />
          </Link>
        </div>
      </div>

      {/* Desktop Dropdown Panel: SHOP */}
      {openMenu === "shop" && (
        <div
          role="region"
          aria-label="Shop menu and catalog search"
          className="hidden lg:block border-t border-[#D8CABB] bg-[#FFFCF6] shadow-[0_16px_32px_rgba(33,30,27,0.08)]"
        >
          <div className="studio-shell py-8 grid grid-cols-12 gap-8">
            {/* Search Box + Live Suggestions */}
            <div className="col-span-7 pr-6 border-r border-[#D8CABB]">
              <p className="text-xs uppercase tracking-[0.14em] text-[#62584E] mb-3">
                Search Okoboji Catalog (224 Machines)
              </p>
              <form onSubmit={submitSearch} className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[#62584E] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    ref={searchInputRef}
                    type="search"
                    role="combobox"
                    aria-expanded={debouncedQuery.length >= 2 && flatAutocompleteItems.length > 0}
                    aria-controls="header-search-listbox"
                    aria-autocomplete="list"
                    value={searchInput}
                    onChange={e => setSearchInput(e.target.value)}
                    onKeyDown={e => {
                      if (flatAutocompleteItems.length === 0) return;
                      if (e.key === "ArrowDown") {
                        e.preventDefault();
                        setActiveIdx(i => (i + 1) % flatAutocompleteItems.length);
                      } else if (e.key === "ArrowUp") {
                        e.preventDefault();
                        setActiveIdx(i => (i <= 0 ? flatAutocompleteItems.length - 1 : i - 1));
                      }
                    }}
                    placeholder="Search model, SKU, process (e.g. 520H, visiting card, perfect binder)..."
                    aria-label="Search machines by brand, model, SKU, or process"
                    className="w-full min-h-[44px] pl-10 pr-4 bg-[#F7F2E8] border border-[#D8CABB] rounded-[2px] text-[#211E1B] placeholder:text-[#62584E]/80"
                  />
                </div>
                <button type="submit" className="studio-btn-primary">
                  Search
                </button>
              </form>

              {/* Suggestions List */}
              {debouncedQuery.length >= 2 && (
                <div className="mt-4" aria-live="polite">
                  {unifiedQuery.isLoading ? (
                    <p className="text-sm text-[#62584E]">Searching machines, guides & FAQs…</p>
                  ) : flatAutocompleteItems.length > 0 ? (
                    <ul
                      id="header-search-listbox"
                      role="listbox"
                      className="divide-y divide-[#D8CABB]/60 border border-[#D8CABB] bg-[#F7F2E8]/40"
                    >
                      {flatAutocompleteItems.map((item, idx) => (
                        <li
                          key={item.key}
                          role="option"
                          aria-selected={idx === activeIdx}
                        >
                          <Link
                            href={item.href}
                            onClick={() => setOpenMenu(null)}
                            className={`flex items-center gap-3.5 px-3.5 py-2.5 transition-colors ${
                              idx === activeIdx ? "bg-[#EFE7D8]" : "hover:bg-[#F7F2E8]"
                            }`}
                          >
                            <div className="w-11 h-11 bg-[#F7F2E8] border border-[#D8CABB]/60 flex items-center justify-center shrink-0 p-1">
                              {item.thumbnail ? (
                                <img
                                  src={item.thumbnail}
                                  alt={item.label}
                                  className="max-w-full max-h-full object-contain"
                                />
                              ) : (
                                <span className="text-[10px] uppercase font-semibold text-[#A34F2A]">
                                  {item.badge.slice(0, 5)}
                                </span>
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-medium text-[#211E1B] truncate">
                                {item.label}
                              </p>
                              <p className="text-xs text-[#62584E] truncate">
                                {item.sub}
                              </p>
                            </div>
                            <span className="text-sm font-semibold tabular-nums text-[#211E1B] shrink-0">
                              {item.meta}
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-[#62584E] py-2">
                      No direct matches for "{debouncedQuery}". Press Enter to see full catalog options or try{" "}
                      <button
                        type="button"
                        onClick={() => {
                          setOpenMenu(null);
                          openPhotoSearch();
                        }}
                        className="underline text-[#A34F2A]"
                      >
                        Search by photo
                      </button>
                      .
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Quick Commerce Links */}
            <div className="col-span-5 grid grid-cols-2 gap-4 content-start">
              <Link
                href="/catalog"
                onClick={() => setOpenMenu(null)}
                className="flex items-center justify-between p-3.5 border border-[#D8CABB] bg-[#F7F2E8]/60 hover:border-[#211E1B] transition-colors"
              >
                <div>
                  <p className="font-medium text-sm text-[#211E1B]">All Machines</p>
                  <p className="text-xs text-[#62584E]">Full filtered catalog</p>
                </div>
                <Search className="w-4 h-4 text-[#62584E]" />
              </Link>

              <Link
                href="/cart"
                onClick={() => setOpenMenu(null)}
                className="flex items-center justify-between p-3.5 border border-[#D8CABB] bg-[#F7F2E8]/60 hover:border-[#211E1B] transition-colors"
              >
                <div>
                  <p className="font-medium text-sm text-[#211E1B]">
                    Cart {cartCount > 0 ? `(${cartCount})` : ""}
                  </p>
                  <p className="text-xs text-[#62584E]">Direct purchase items</p>
                </div>
                <ShoppingBag className="w-4 h-4 text-[#62584E]" />
              </Link>

              <Link
                href="/quote"
                onClick={() => setOpenMenu(null)}
                className="flex items-center justify-between p-3.5 border border-[#D8CABB] bg-[#F7F2E8]/60 hover:border-[#211E1B] transition-colors"
              >
                <div>
                  <p className="font-medium text-sm text-[#211E1B]">
                    Quote List {quoteCount > 0 ? `(${quoteCount})` : ""}
                  </p>
                  <p className="text-xs text-[#62584E]">Quotes & custom sourcing</p>
                </div>
                <FileText className="w-4 h-4 text-[#62584E]" />
              </Link>

              <Link
                href="/compare"
                onClick={() => setOpenMenu(null)}
                className="flex items-center justify-between p-3.5 border border-[#D8CABB] bg-[#F7F2E8]/60 hover:border-[#211E1B] transition-colors"
              >
                <div>
                  <p className="font-medium text-sm text-[#211E1B]">
                    Compare {compareIds.length > 0 ? `(${compareIds.length}/3)` : ""}
                  </p>
                  <p className="text-xs text-[#62584E]">Side-by-side specs</p>
                </div>
                <GitCompareArrows className="w-4 h-4 text-[#62584E]" />
              </Link>

              <Link
                href="/account"
                onClick={() => setOpenMenu(null)}
                className="col-span-2 flex items-center justify-between px-3.5 py-2.5 border border-[#D8CABB] hover:border-[#211E1B] transition-colors"
              >
                <div className="flex items-center gap-2.5">
                  <User className="w-4 h-4 text-[#62584E]" />
                  <span className="text-sm font-medium text-[#211E1B]">
                    {isAuthenticated
                      ? `Account — ${user?.name || user?.email || "Signed in"}`
                      : "Account, Order History & Quote Status"}
                  </span>
                </div>
                <span className="text-xs text-[#A34F2A] font-medium">Open →</span>
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Desktop Dropdown Panel: MACHINES */}
      {openMenu === "machines" && (
        <div
          role="region"
          aria-label="Machine categories"
          className="hidden lg:block border-t border-[#D8CABB] bg-[#FFFCF6] shadow-[0_16px_32px_rgba(33,30,27,0.08)]"
        >
          <div className="studio-shell py-8">
            <div className="grid grid-cols-4 gap-6 pb-6 border-b border-[#D8CABB]">
              {PRIMARY_FOUR_PROCESSES.map(proc => (
                <Link
                  key={proc.slug}
                  href={`/category/${proc.slug}`}
                  onClick={() => setOpenMenu(null)}
                  className="group p-4 bg-[#F7F2E8]/70 hover:bg-[#F7F2E8] border border-transparent hover:border-[#D8CABB] transition-colors"
                >
                  <div className="flex items-center gap-2.5 mb-2">
                    <span className="studio-rule" />
                    <span className="font-editorial text-xl text-[#211E1B] group-hover:text-[#A34F2A] transition-colors">
                      {proc.label}
                    </span>
                  </div>
                  <p className="text-xs text-[#62584E] leading-relaxed">{proc.description}</p>
                </Link>
              ))}
            </div>
            <div className="pt-5 flex flex-wrap items-center gap-x-6 gap-y-2">
              <span className="text-xs uppercase tracking-[0.14em] text-[#62584E]">
                More equipment:
              </span>
              {ALL_PROCESSES.slice(4).map(proc => (
                <Link
                  key={proc.slug}
                  href={`/category/${proc.slug}`}
                  onClick={() => setOpenMenu(null)}
                  className="text-sm font-medium text-[#211E1B] hover:text-[#A34F2A] py-1"
                >
                  {proc.label}
                </Link>
              ))}
              <Link
                href="/catalog"
                onClick={() => setOpenMenu(null)}
                className="ml-auto text-sm font-medium text-[#A34F2A] hover:underline"
              >
                Browse all 224 machines →
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Desktop Dropdown Panel: INDUSTRIES / JOBS */}
      {openMenu === "industries" && (
        <div
          role="region"
          aria-label="Shop by print job and industry"
          className="hidden lg:block border-t border-[#D8CABB] bg-[#FFFCF6] shadow-[0_16px_32px_rgba(33,30,27,0.08)]"
        >
          <div className="studio-shell py-8 grid grid-cols-4 gap-6">
            {SHOP_BY_JOBS.map(job => (
              <Link
                key={job.slug}
                href={`/catalog?job=${job.slug}`}
                onClick={() => setOpenMenu(null)}
                className="group p-4 border border-[#D8CABB] bg-[#F7F2E8]/50 hover:bg-[#F7F2E8] transition-colors"
              >
                <p className="text-xs uppercase tracking-[0.14em] text-[#A34F2A] mb-1.5">
                  Print Job
                </p>
                <p className="font-editorial text-xl text-[#211E1B] mb-2 group-hover:text-[#A34F2A]">
                  {job.title}
                </p>
                <p className="text-xs text-[#62584E] leading-relaxed">{job.subtitle}</p>
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* Mobile & Tablet Compact Navigation Drawer */}
      {mobileMenuOpen && (
        <div
          role="dialog"
          aria-label="Navigation menu"
          className="lg:hidden border-t border-[#D8CABB] bg-[#FFFCF6] max-h-[calc(100vh-120px)] overflow-y-auto"
        >
          <div className="studio-shell py-5 space-y-6">
            <form onSubmit={submitSearch} className="flex gap-2">
              <input
                type="search"
                value={searchInput}
                onChange={e => setSearchInput(e.target.value)}
                placeholder="Search model, SKU or process..."
                aria-label="Search Okoboji catalog"
                className="flex-1 min-h-[44px] px-3.5 bg-[#F7F2E8] border border-[#D8CABB] rounded-[2px] text-[#211E1B]"
              />
              <button type="submit" className="studio-btn-primary px-4">
                Go
              </button>
            </form>

            <div className="grid grid-cols-2 gap-2.5">
              <Link
                href="/catalog"
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-[44px] flex items-center justify-between px-3.5 border border-[#D8CABB] bg-[#F7F2E8]/70 text-sm font-medium"
              >
                <span>All Catalog</span>
                <span>→</span>
              </Link>
              <Link
                href="/cart"
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-[44px] flex items-center justify-between px-3.5 border border-[#D8CABB] bg-[#F7F2E8]/70 text-sm font-medium"
              >
                <span>Cart</span>
                <span className="tabular-nums font-semibold">{cartCount}</span>
              </Link>
              <Link
                href="/quote"
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-[44px] flex items-center justify-between px-3.5 border border-[#D8CABB] bg-[#F7F2E8]/70 text-sm font-medium"
              >
                <span>Quote List</span>
                <span className="tabular-nums font-semibold">{quoteCount}</span>
              </Link>
              <Link
                href="/compare"
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-[44px] flex items-center justify-between px-3.5 border border-[#D8CABB] bg-[#F7F2E8]/70 text-sm font-medium"
              >
                <span>Compare</span>
                <span className="tabular-nums font-semibold">{compareIds.length}/3</span>
              </Link>
            </div>

            <div>
              <p className="text-xs uppercase tracking-[0.14em] text-[#62584E] mb-2.5">
                Core Processes
              </p>
              <div className="grid grid-cols-2 gap-2">
                {PRIMARY_FOUR_PROCESSES.map(proc => (
                  <Link
                    key={proc.slug}
                    href={`/category/${proc.slug}`}
                    onClick={() => setMobileMenuOpen(false)}
                    className="min-h-[44px] flex items-center gap-2 px-3 border border-[#D8CABB] text-sm font-medium"
                  >
                    <span className="w-3 h-[1.5px] bg-[#A34F2A]" />
                    <span>{proc.label}</span>
                  </Link>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-4 pt-2 border-t border-[#D8CABB] text-sm">
              <Link href="/account" onClick={() => setMobileMenuOpen(false)} className="py-2 font-medium">
                Account & History
              </Link>
              <Link href="/guides" onClick={() => setMobileMenuOpen(false)} className="py-2 font-medium">
                Buying Guides
              </Link>
              <Link href="/about" onClick={() => setMobileMenuOpen(false)} className="py-2 font-medium">
                About
              </Link>
              <Link href="/support" onClick={() => setMobileMenuOpen(false)} className="py-2 font-medium">
                Showroom & Support
              </Link>
              <Link href="/deployment" onClick={() => setMobileMenuOpen(false)} className="py-2 text-[#62584E]">
                VPS Setup Guide
              </Link>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
