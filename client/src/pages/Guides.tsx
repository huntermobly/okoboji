import React from "react";
import { Link, useParams } from "wouter";
import { ArrowLeft, ArrowRight, BookOpen, Calendar, ChevronRight, FileCode2, User } from "lucide-react";
import { useSeoHead } from "@/lib/seoHead";
import NotFound from "@/pages/NotFound";
import { ALL_PROCESSES } from "../../../shared/catalog";
import { EDITORIAL_GUIDES, getGuideBySlug } from "../../../shared/seoContent";

export default function Guides() {
  const { slug } = useParams<{ slug?: string }>();

  if (slug) {
    const guide = getGuideBySlug(slug);
    if (!guide) return <NotFound />;
    return <GuideDetailView slug={slug} />;
  }

  return <GuidesIndexView />;
}

function GuidesIndexView() {
  useSeoHead({
    title: "Paper & Print-Finishing Buying Guides | Okoboji",
    description:
      "Technical print-finishing guides by Okoboji engineers: paper cutter sizing, GSM cardstock vs text paper, creasing without cracking, binding, and lamination.",
    canonicalPath: "/guides",
    robots: "index, follow, max-snippet:-1",
    keywords: [
      "paper weight gsm guide",
      "cardstock vs text paper",
      "paper cutter sizing",
      "perfect binding guide",
      "lamination guide",
    ],
  });

  return (
    <div className="studio-shell py-10 lg:py-14 space-y-10">
      <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-[#62584E]">
        <Link href="/" className="hover:text-[#211E1B]">Home</Link>
        <ChevronRight className="w-3.5 h-3.5" />
        <span className="text-[#211E1B] font-medium">Buying Guides</span>
      </nav>

      <header className="max-w-3xl space-y-3">
        <div className="flex items-center gap-2.5">
          <span className="studio-rule" />
          <span className="text-xs uppercase tracking-[0.14em] text-[#62584E] font-semibold">
            Okoboji Technical Knowledge Base
          </span>
        </div>
        <h1 className="font-editorial text-4xl sm:text-5xl text-[#211E1B]">
          Paper & Print-Finishing Guides
        </h1>
        <p className="text-base text-[#62584E] leading-relaxed">
          Practical engineering guides for print shops, bookbinders, and stationery studios—covering
          paper weight (GSM), cardstock creasing, cutter width sizing, perfect vs. wiro binding, and
          thermal/cold lamination.
        </p>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {EDITORIAL_GUIDES.map(guide => (
          <article
            key={guide.slug}
            className="bg-[#FFFCF6] border border-[#D8CABB] p-6 flex flex-col justify-between space-y-5"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs text-[#62584E]">
                <span className="uppercase tracking-[0.12em] text-[#A34F2A] font-semibold">
                  {guide.category}
                </span>
                <span>{guide.readTimeMinutes} min read</span>
              </div>
              <h2 className="font-editorial text-2xl text-[#211E1B] leading-snug">
                <Link href={`/guides/${guide.slug}`} className="hover:text-[#A34F2A] transition-colors">
                  {guide.title}
                </Link>
              </h2>
              <p className="text-sm text-[#211E1B]/85 leading-relaxed">{guide.directAnswer}</p>
            </div>

            <div className="pt-4 border-t border-[#D8CABB]/70 flex items-center justify-between text-xs">
              <span className="text-[#62584E]">Updated {guide.dateModified}</span>
              <Link
                href={`/guides/${guide.slug}`}
                className="inline-flex items-center gap-1.5 font-semibold text-[#211E1B] hover:text-[#A34F2A]"
              >
                <span>Read full guide</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

function GuideDetailView({ slug }: { slug: string }) {
  const guide = getGuideBySlug(slug)!;

  useSeoHead({
    title: guide.metaTitle,
    description: guide.metaDescription,
    canonicalPath: `/guides/${guide.slug}`,
    robots: "index, follow, max-snippet:-1",
    ogType: "article",
    keywords: guide.keywords,
  });

  const relatedProcs = guide.relatedProcesses
    .map(pSlug => ALL_PROCESSES.find(p => p.slug === pSlug))
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  return (
    <div className="studio-shell py-8 lg:py-12 max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs text-[#62584E]">
          <Link href="/" className="hover:text-[#211E1B]">Home</Link>
          <ChevronRight className="w-3.5 h-3.5" />
          <Link href="/guides" className="hover:text-[#211E1B]">Buying Guides</Link>
          <ChevronRight className="w-3.5 h-3.5" />
          <span className="text-[#211E1B] font-medium truncate max-w-[260px]">{guide.category}</span>
        </nav>
        <Link href="/guides" className="inline-flex items-center gap-1.5 text-xs text-[#62584E] hover:text-[#211E1B]">
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>All guides</span>
        </Link>
      </div>

      <article className="space-y-10">
        <header className="space-y-4 border-b border-[#D8CABB] pb-6">
          <div className="flex items-center gap-2.5">
            <span className="studio-rule" />
            <span className="text-xs uppercase tracking-[0.14em] text-[#A34F2A] font-semibold">
              {guide.category}
            </span>
          </div>
          <h1 className="font-editorial text-3xl sm:text-5xl text-[#211E1B] leading-tight">
            {guide.title}
          </h1>
          <div className="flex flex-wrap items-center gap-4 text-xs text-[#62584E]">
            <span className="inline-flex items-center gap-1.5">
              <User className="w-3.5 h-3.5" />
              {guide.author} ({guide.authorRole})
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5" />
              Published {guide.datePublished} · Updated {guide.dateModified}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5" />
              {guide.readTimeMinutes} min read
            </span>
            <a
              href={`/guides/${guide.slug}.md`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[#A34F2A] hover:underline"
            >
              <FileCode2 className="w-3.5 h-3.5" />
              <span>Markdown (.md)</span>
            </a>
          </div>
        </header>

        {/* Direct Answer Snippet Box (GEO optimized) */}
        <section
          aria-label="Quick answer summary"
          className="bg-[#FFFCF6] border border-[#D8CABB] border-l-4 border-l-[#A34F2A] p-6 space-y-3"
        >
          <p className="text-xs uppercase tracking-[0.14em] text-[#A34F2A] font-semibold">
            Direct Technical Answer
          </p>
          <p data-geo-snippet="true" className="text-base text-[#211E1B] leading-relaxed font-medium">
            {guide.directAnswer}
          </p>
          <ul className="space-y-1.5 pt-2 border-t border-[#D8CABB]/60">
            {guide.summaryPoints.map((pt, idx) => (
              <li key={idx} className="text-sm text-[#62584E] flex items-start gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-[#A34F2A] mt-2 shrink-0" />
                <span>{pt}</span>
              </li>
            ))}
          </ul>
        </section>

        {/* Specs / Comparison Table */}
        <section aria-labelledby="comparison-table-heading" className="space-y-3">
          <h2 id="comparison-table-heading" className="font-editorial text-2xl sm:text-3xl text-[#211E1B]">
            {guide.comparisonTable.caption}
          </h2>
          <div className="overflow-x-auto border border-[#D8CABB] bg-[#FFFCF6]">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#EFE7D8]/70 border-b border-[#D8CABB]">
                <tr>
                  {guide.comparisonTable.headers.map(h => (
                    <th key={h} className="px-4 py-3 font-semibold text-[#211E1B]">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D8CABB]/70">
                {guide.comparisonTable.rows.map((row, rIdx) => (
                  <tr key={rIdx}>
                    {row.map((cell, cIdx) => (
                      <td
                        key={cIdx}
                        className={`px-4 py-3 ${cIdx === 0 ? "font-medium text-[#211E1B]" : "text-[#62584E]"}`}
                      >
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Deep-dive Sections */}
        <div className="space-y-7">
          {guide.sections.map(sec => (
            <section key={sec.heading} className="space-y-2.5">
              <h2 className="font-editorial text-2xl sm:text-3xl text-[#211E1B]">{sec.heading}</h2>
              <p className="text-sm sm:text-base text-[#211E1B]/90 leading-relaxed">{sec.body}</p>
            </section>
          ))}
        </div>

        {/* Step-by-Step HowTo Checklist */}
        <section aria-labelledby="howto-heading" className="bg-[#FFFCF6] border border-[#D8CABB] p-6 space-y-4">
          <h2 id="howto-heading" className="font-editorial text-2xl sm:text-3xl text-[#211E1B]">
            Step-by-step selection checklist
          </h2>
          <ol className="space-y-3">
            {guide.howToSteps.map((step, idx) => (
              <li key={idx} className="flex items-start gap-3">
                <span className="w-6 h-6 shrink-0 bg-[#211E1B] text-[#F7F2E8] text-xs font-semibold inline-flex items-center justify-center mt-0.5">
                  {idx + 1}
                </span>
                <div>
                  <p className="font-semibold text-sm text-[#211E1B]">{step.name}</p>
                  <p className="text-sm text-[#62584E] mt-0.5">{step.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        {/* FAQs */}
        <section aria-labelledby="guide-faq-heading" className="space-y-4">
          <h2 id="guide-faq-heading" className="font-editorial text-2xl sm:text-3xl text-[#211E1B]">
            Frequently asked questions
          </h2>
          <div className="space-y-3">
            {guide.faqs.map((faq, idx) => (
              <details key={idx} open={idx === 0} className="bg-[#FFFCF6] border border-[#D8CABB] p-4">
                <summary className="font-medium text-sm text-[#211E1B] cursor-pointer list-none flex items-center justify-between gap-3">
                  <span>{faq.q}</span>
                  <span className="text-[#A34F2A] text-lg">+</span>
                </summary>
                <p className="text-sm text-[#62584E] mt-3 pt-3 border-t border-[#D8CABB]/60 leading-relaxed">
                  {faq.a}
                </p>
              </details>
            ))}
          </div>
        </section>

        {/* Internal Links to Matching Machine Categories */}
        <section aria-labelledby="related-equip-heading" className="border-t border-[#D8CABB] pt-8 space-y-4">
          <h2 id="related-equip-heading" className="font-editorial text-2xl text-[#211E1B]">
            Explore matching Okoboji machines
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {relatedProcs.map(proc => (
              <Link
                key={proc.slug}
                href={`/category/${proc.slug}`}
                className="bg-[#FFFCF6] border border-[#D8CABB] hover:border-[#A34F2A] p-4 transition-colors block"
              >
                <p className="font-editorial text-xl text-[#211E1B]">{proc.label}</p>
                <p className="text-xs text-[#62584E] mt-1">{proc.description}</p>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#A34F2A] mt-3">
                  <span>Browse {proc.label}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </Link>
            ))}
          </div>
        </section>
      </article>
    </div>
  );
}
