import React from "react";
import { Link, useParams } from "wouter";
import { ChevronRight } from "lucide-react";
import { useSeoHead } from "@/lib/seoHead";
import NotFound from "@/pages/NotFound";
import { getPolicyBySlug, POLICY_PAGES } from "../../../shared/seoContent";

export default function PolicyPage() {
  const { slug } = useParams<{ slug: string }>();
  const policy = slug ? getPolicyBySlug(slug) : undefined;

  useSeoHead({
    title: policy ? policy.metaTitle : "Policy Not Found | Okoboji",
    description: policy
      ? policy.metaDescription
      : "The requested Okoboji Paper Studio policy page was not found.",
    canonicalPath: policy ? `/policies/${policy.slug}` : null,
    robots: policy ? "index, follow" : "noindex, nofollow",
    keywords: policy ? ["okoboji", policy.slug, "policy", "machinery"] : ["404"],
  });

  if (!policy) return <NotFound />;

  return (
    <div className="studio-shell py-10 lg:py-14 max-w-4xl space-y-8">
      <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-[#62584E]">
        <Link href="/" className="hover:text-[#211E1B]">Home</Link>
        <ChevronRight className="w-3.5 h-3.5" />
        <span className="text-[#211E1B] font-medium">{policy.title}</span>
      </nav>

      <header className="space-y-3 border-b border-[#D8CABB] pb-6">
        <p className="text-xs uppercase tracking-[0.14em] text-[#A34F2A] font-semibold">
          Store Policy · Updated {policy.lastUpdated}
        </p>
        <h1 className="font-editorial text-4xl text-[#211E1B]">{policy.title}</h1>
        <p
          data-geo-snippet="true"
          className="text-base text-[#211E1B] bg-[#FFFCF6] border border-[#D8CABB] border-l-4 border-l-[#A34F2A] p-4 leading-relaxed"
        >
          {policy.directAnswer}
        </p>
      </header>

      <div className="space-y-6">
        {policy.sections.map(sec => (
          <section key={sec.heading} className="space-y-2">
            <h2 className="font-editorial text-2xl text-[#211E1B]">{sec.heading}</h2>
            <p className="text-sm sm:text-base text-[#62584E] leading-relaxed">{sec.body}</p>
          </section>
        ))}
      </div>

      <aside className="pt-6 border-t border-[#D8CABB] flex flex-wrap gap-3 text-xs">
        <span className="text-[#62584E] font-semibold uppercase tracking-[0.1em]">All policies:</span>
        {POLICY_PAGES.map(p => (
          <Link
            key={p.slug}
            href={`/policies/${p.slug}`}
            className={`underline-offset-4 hover:underline ${
              p.slug === policy.slug ? "text-[#A34F2A] font-semibold" : "text-[#211E1B]"
            }`}
          >
            {p.title}
          </Link>
        ))}
      </aside>
    </div>
  );
}
