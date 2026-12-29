import React from "react";
import { Link } from "wouter";
import { ArrowRight } from "lucide-react";
import { ProductCard } from "@/components/ProductCard";
import { trpc } from "@/lib/trpc";
import { useSeoHead } from "@/lib/seoHead";
import { PRIMARY_FOUR_PROCESSES, SHOP_BY_JOBS } from "../../../shared/catalog";
import { EDITORIAL_GUIDES } from "../../../shared/seoContent";

const HERO_BACKDROP_URL = "/images/studio-hero-backdrop.svg";

export default function Home() {
  useSeoHead({
    title: "Okoboji Paper Studio — Print-Finishing Machinery",
    description:
      "Explore 224 verified Okoboji commercial print-finishing machines: hydraulic paper cutters, perfect book binders, digital creasers, and thermal roll laminators.",
    canonicalPath: "/",
    robots: "index, follow, max-snippet:-1, max-image-preview:large",
    keywords: [
      "okoboji paper studio",
      "hydraulic paper cutter",
      "perfect book binder",
      "digital creasing machine",
      "thermal roll laminator",
    ],
  });
  const homepageQuery = trpc.catalog.homepage.useQuery();
  const data = homepageQuery.data;

  const heroMachine = data?.heroMachine;
  const heroMachinePng = "/images/featured/cutting-520h.png";

  // Build four category panels (instant local PNG + live DB slugs as soon as hydrated)
  const panels = PRIMARY_FOUR_PROCESSES.map(def => {
    const live = data?.categoryPanels?.find(p => p.slug === def.slug);
    return {
      slug: def.slug,
      label: def.label,
      image: def.featuredLocalPng || live?.featuredProduct?.imagesJson?.[0] || null,
      productSlug: live?.featuredProduct?.slug ?? null,
      productName: live?.featuredProduct?.name ?? def.shortLabel,
      count: live?.count ?? null,
    };
  });

  return (
    <div className="bg-[#F7F2E8] text-[#211E1B]">
      {/* =====================================================================
          HERO SCENE — Morning-Lit Paper Studio (540–570px at 1536×1024 desktop)
          Live HTML text & controls on left; verified Okoboji cutter PNG on right
      ====================================================================== */}
      <section
        aria-label="Featured Paper Cutters"
        className="relative w-full overflow-hidden border-b border-[#D8CABB]"
        style={{
          background:
            "linear-gradient(125deg, #F6EFE2 0%, #EFE5D4 48%, #E7D9C4 100%)",
        }}
      >
        {/* Architectural sunlit studio backdrop image (layered paper sheets + diagonal light) */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-cover bg-center pointer-events-none opacity-85"
          style={{
            backgroundImage: `url(${HERO_BACKDROP_URL})`,
          }}
        />
        {/* Subtle left-edge readability wash ensuring WCAG 2.2 AA contrast over daylight backdrop */}
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              "linear-gradient(90deg, rgba(247,242,232,0.92) 0%, rgba(247,242,232,0.72) 38%, rgba(247,242,232,0.08) 68%, rgba(247,242,232,0.02) 100%)",
          }}
        />

        <div className="relative studio-shell">
          <div className="grid grid-cols-1 md:grid-cols-12 items-center min-h-[480px] md:min-h-[510px] lg:h-[550px] py-8 md:py-10 lg:py-0 gap-6 lg:gap-4">
            {/* Left Copy Column (live HTML, strictly broken after "The finishing") */}
            <div className="md:col-span-5 lg:col-span-5 z-10 flex flex-col items-start">
              <div className="flex items-center gap-3 mb-5">
                <span className="studio-rule" aria-hidden="true" />
                <span className="text-[0.95rem] font-medium tracking-[0.01em] text-[#211E1B]">
                  Paper cutters
                </span>
              </div>

              <h1 className="studio-hero-headline mb-7">
                <span className="block">The finishing</span>
                <span className="block">touch.</span>
              </h1>

              <Link href="/category/cutting" className="studio-btn-primary">
                <span>Explore cutters</span>
                <ArrowRight className="w-4 h-4 stroke-[1.75]" aria-hidden="true" />
              </Link>
            </div>

            {/* Right Verified Machine Column (~55% desktop width, full-width on phones) */}
            <div className="md:col-span-7 lg:col-span-7 z-10 flex items-end justify-center md:justify-end h-full">
              <Link
                href={heroMachine ? `/product/${heroMachine.slug}` : "/category/cutting"}
                aria-label={
                  heroMachine
                    ? `View ${heroMachine.name}`
                    : "Explore Okoboji hydraulic paper cutters"
                }
                className="relative flex items-end justify-center w-full max-w-[680px] lg:max-w-[740px] py-2 lg:py-6"
              >
                <img
                  src={heroMachinePng}
                  alt={
                    heroMachine?.name ||
                    "Okoboji Paper Cutter Digital Hydraulic 520mm with full feed table, touchscreen controls, and heavy steel base"
                  }
                  width={960}
                  height={926}
                  fetchPriority="high"
                  className="w-full max-h-[300px] sm:max-h-[370px] md:max-h-[430px] lg:max-h-[485px] object-contain machine-cutout-hero"
                />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          FOUR CATEGORY PANELS — Cutting, Binding, Creasing, Laminating
          Visible immediately below hero on 1536×1024 first view
      ====================================================================== */}
      <section aria-label="Core machine categories" className="w-full bg-[#F7F2E8] border-b border-[#D8CABB]">
        <div className="studio-shell px-0 sm:px-[clamp(1rem,3.6vw,4rem)]">
          <div className="grid grid-cols-1 min-[390px]:grid-cols-2 lg:grid-cols-4 divide-y min-[390px]:divide-y-0 min-[390px]:gap-px bg-[#D8CABB] lg:bg-transparent lg:divide-x lg:divide-[#D8CABB]">
            {panels.map(panel => (
              <article
                key={panel.slug}
                className="bg-[#F7F2E8] flex flex-col justify-between px-5 sm:px-6 lg:px-7 py-6 lg:py-7"
              >
                {/* Category Heading with short terracotta rule */}
                <div className="flex items-center gap-3 mb-4">
                  <span className="studio-rule" aria-hidden="true" />
                  <Link
                    href={`/category/${panel.slug}`}
                    className="studio-category-title hover:text-[#A34F2A] transition-colors"
                  >
                    {panel.label}
                  </Link>
                </div>

                {/* Centered Uncropped Machine PNG */}
                <Link
                  href={panel.productSlug ? `/product/${panel.productSlug}` : `/category/${panel.slug}`}
                  className="flex items-center justify-center h-[165px] sm:h-[185px] lg:h-[195px] my-1 px-2"
                >
                  {panel.image ? (
                    <img
                      src={panel.image}
                      alt={panel.productName}
                      loading="eager"
                      className="max-h-full max-w-full object-contain machine-cutout transition-transform duration-200 hover:scale-[1.03]"
                    />
                  ) : (
                    <span className="text-xs text-[#62584E]">Browse {panel.label}</span>
                  )}
                </Link>

                {/* Outlined "View machine ->" CTA */}
                <div className="mt-5 flex justify-center">
                  <Link
                    href={panel.productSlug ? `/product/${panel.productSlug}` : `/category/${panel.slug}`}
                    className="studio-btn-outline text-[0.875rem] px-5 py-2 min-h-[44px]"
                  >
                    <span>{panel.productSlug ? "View machine" : "Browse machines"}</span>
                    <ArrowRight className="w-3.5 h-3.5 stroke-[1.6]" aria-hidden="true" />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* =====================================================================
          BELOW FIRST SCREEN — Shop by Job (Cards, Books, Brochures, Labels)
      ====================================================================== */}
      <section aria-labelledby="shop-by-job-heading" className="studio-shell py-14 lg:py-16">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <div className="flex items-center gap-2.5 mb-2">
              <span className="studio-rule" aria-hidden="true" />
              <span className="text-xs uppercase tracking-[0.14em] text-[#62584E] font-semibold">
                By Print Application
              </span>
            </div>
            <h2
              id="shop-by-job-heading"
              className="font-editorial text-3xl sm:text-4xl text-[#211E1B]"
            >
              Shop by job
            </h2>
          </div>
          <Link
            href="/catalog"
            className="inline-flex items-center gap-2 text-sm font-medium text-[#211E1B] hover:text-[#A34F2A] min-h-[44px]"
          >
            <span>Explore all {data?.totalProducts ?? 224} machines</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-[#D8CABB] divide-y sm:divide-y-0 sm:gap-px bg-[#D8CABB]">
          {SHOP_BY_JOBS.map(job => (
            <Link
              key={job.slug}
              href={`/catalog?job=${job.slug}`}
              className="group bg-[#FFFCF6] hover:bg-[#F7F2E8] p-6 flex flex-col justify-between transition-colors min-h-[170px]"
            >
              <div>
                <p className="text-[0.7rem] uppercase tracking-[0.14em] text-[#A34F2A] font-semibold mb-2">
                  {job.slug}
                </p>
                <h3 className="font-editorial text-2xl text-[#211E1B] group-hover:text-[#A34F2A] transition-colors mb-2">
                  {job.title}
                </h3>
                <p className="text-sm text-[#62584E] leading-relaxed">{job.subtitle}</p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.1em] text-[#211E1B] mt-5">
                <span>View equipment</span>
                <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* =====================================================================
          CURATED OKOBOJI MACHINES
      ====================================================================== */}
      <section aria-labelledby="curated-heading" className="studio-shell pb-10">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8 pt-6 border-t border-[#D8CABB]">
          <div>
            <div className="flex items-center gap-2.5 mb-2">
              <span className="studio-rule" aria-hidden="true" />
              <span className="text-xs uppercase tracking-[0.14em] text-[#62584E] font-semibold">
                Verified Showroom Selection
              </span>
            </div>
            <h2
              id="curated-heading"
              className="font-editorial text-3xl sm:text-4xl text-[#211E1B]"
            >
              Curated machines
            </h2>
          </div>

          <div className="flex items-center gap-3">
            <Link href="/quote" className="studio-btn-outline text-xs">
              Request custom quote
            </Link>
            <Link href="/catalog" className="studio-btn-primary text-xs">
              <span>Full catalog</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        {homepageQuery.isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {Array.from({ length: 8 }).map((_, i) => (
              <div
                key={i}
                className="h-[420px] bg-[#FFFCF6] border border-[#D8CABB] animate-pulse"
              />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {(data?.curatedMachines ?? []).map(product => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </section>

      {/* =====================================================================
          TECHNICAL BUYING GUIDES (E-E-A-T & GEO Direct-Answer Snippets)
      ====================================================================== */}
      <section aria-labelledby="guides-home-heading" className="studio-shell pb-12">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8 pt-8 border-t border-[#D8CABB]">
          <div>
            <div className="flex items-center gap-2.5 mb-2">
              <span className="studio-rule" aria-hidden="true" />
              <span className="text-xs uppercase tracking-[0.14em] text-[#62584E] font-semibold">
                Engineering & Paper Knowledge
              </span>
            </div>
            <h2
              id="guides-home-heading"
              className="font-editorial text-3xl sm:text-4xl text-[#211E1B]"
            >
              Technical buying guides
            </h2>
          </div>
          <Link
            href="/guides"
            className="inline-flex items-center gap-2 text-sm font-medium text-[#211E1B] hover:text-[#A34F2A] min-h-[44px]"
          >
            <span>Read all {EDITORIAL_GUIDES.length} guides</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {EDITORIAL_GUIDES.slice(0, 3).map(guide => (
            <article
              key={guide.slug}
              className="bg-[#FFFCF6] border border-[#D8CABB] p-6 flex flex-col justify-between space-y-4"
            >
              <div className="space-y-2.5">
                <p className="text-[0.7rem] uppercase tracking-[0.14em] text-[#A34F2A] font-semibold">
                  {guide.category}
                </p>
                <h3 className="font-editorial text-xl text-[#211E1B] leading-snug">
                  <Link href={`/guides/${guide.slug}`} className="hover:text-[#A34F2A] transition-colors">
                    {guide.title}
                  </Link>
                </h3>
                <p className="text-sm text-[#62584E] leading-relaxed line-clamp-3">
                  {guide.directAnswer}
                </p>
              </div>
              <Link
                href={`/guides/${guide.slug}`}
                className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.1em] text-[#211E1B] hover:text-[#A34F2A]"
              >
                <span>Read guide</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
