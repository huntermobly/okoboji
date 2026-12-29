import React, { useState } from "react";
import { Link } from "wouter";
import { Activity, ExternalLink, RefreshCw, Search, Send } from "lucide-react";
import { useSeoHead } from "@/lib/seoHead";
import { trpc } from "@/lib/trpc";

export default function SeoInsights() {
  useSeoHead({
    title: "SEO, GEO & Site Search Analytics | Okoboji",
    description:
      "Privacy-safe top site searches, zero-result search gaps, XML sitemaps, Merchant Center feeds, llms.txt, and IndexNow controls.",
    robots: "noindex, nofollow",
    canonicalPath: null,
  });

  const analyticsQuery = trpc.search.analytics.useQuery();
  const indexNowMutation = trpc.seo.pingIndexNow.useMutation();
  const [pingResult, setPingResult] = useState<string | null>(null);

  const handleIndexNowPing = async () => {
    setPingResult(null);
    const res = await indexNowMutation.mutateAsync({
      urls: ["/", "/catalog", "/guides", "/about", "/support", "/category/cutting", "/category/binding"],
    });
    setPingResult(JSON.stringify(res, null, 2));
  };

  const data = analyticsQuery.data;

  const endpoints = [
    { label: "robots.txt (AI & Search Bot Policy)", href: "/robots.txt" },
    { label: "XML Sitemap Index", href: "/sitemap.xml" },
    { label: "Products Sitemap (224 Machines)", href: "/sitemap-products.xml" },
    { label: "Collections Sitemap", href: "/sitemap-collections.xml" },
    { label: "Buying Guides Sitemap", href: "/sitemap-guides.xml" },
    { label: "Google Merchant Center XML Feed", href: "/feeds/google-merchant.xml" },
    { label: "Bing Merchant Center XML Feed", href: "/feeds/bing-merchant.xml" },
    { label: "Bing Merchant Center TSV Feed", href: "/feeds/bing-merchant.tsv" },
    { label: "AI Directory (/llms.txt)", href: "/llms.txt" },
    { label: "SEO Status JSON API", href: "/api/seo/status" },
  ];

  return (
    <div className="studio-shell py-10 space-y-10">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#D8CABB] pb-6">
        <div>
          <div className="flex items-center gap-2.5 mb-2">
            <span className="studio-rule" />
            <span className="text-xs uppercase tracking-[0.14em] text-[#62584E] font-semibold">
              Privacy-Safe Telemetry & Diagnostics (Noindex)
            </span>
          </div>
          <h1 className="font-editorial text-4xl text-[#211E1B]">SEO, GEO & Search Insights</h1>
        </div>
        <div className="flex gap-3">
          <button
            type="button"
            onClick={() => analyticsQuery.refetch()}
            className="studio-btn-outline text-xs"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh telemetry</span>
          </button>
          <button
            type="button"
            disabled={indexNowMutation.isPending}
            onClick={handleIndexNowPing}
            className="studio-btn-primary text-xs"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{indexNowMutation.isPending ? "Pinging…" : "Ping IndexNow"}</span>
          </button>
        </div>
      </header>

      {pingResult && (
        <pre className="bg-[#211E1B] text-[#F7F2E8] p-4 text-xs overflow-x-auto">{pingResult}</pre>
      )}

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        <div className="bg-[#FFFCF6] border border-[#D8CABB] p-5">
          <p className="text-xs uppercase tracking-[0.12em] text-[#62584E]">Total Logged Searches</p>
          <p className="font-editorial text-4xl text-[#211E1B] mt-1 tabular-nums">
            {data?.totalSearches ?? 0}
          </p>
        </div>
        <div className="bg-[#FFFCF6] border border-[#D8CABB] p-5">
          <p className="text-xs uppercase tracking-[0.12em] text-[#62584E]">Unique Queries</p>
          <p className="font-editorial text-4xl text-[#211E1B] mt-1 tabular-nums">
            {data?.uniqueQueries ?? 0}
          </p>
        </div>
        <div className="bg-[#FFFCF6] border border-[#D8CABB] p-5">
          <p className="text-xs uppercase tracking-[0.12em] text-[#62584E]">Zero-Result Searches</p>
          <p className="font-editorial text-4xl text-[#A34F2A] mt-1 tabular-nums">
            {data?.totalZeroResults ?? 0}
          </p>
        </div>
      </div>

      {/* Top Searches & Zero-Result Searches */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-[#FFFCF6] border border-[#D8CABB] p-6 space-y-4">
          <h2 className="font-editorial text-2xl flex items-center gap-2">
            <Search className="w-5 h-5 text-[#A34F2A]" />
            <span>Top Site Searches</span>
          </h2>
          {data?.topSearches.length ? (
            <table className="w-full text-sm text-left">
              <thead className="border-b border-[#D8CABB] text-xs uppercase text-[#62584E]">
                <tr>
                  <th className="py-2">Query</th>
                  <th className="py-2 text-right">Hits</th>
                  <th className="py-2 text-right">Last Results</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D8CABB]/60">
                {data.topSearches.map(row => (
                  <tr key={row.query}>
                    <td className="py-2">
                      <Link href={`/search?q=${encodeURIComponent(row.query)}`} className="hover:text-[#A34F2A]">
                        {row.query}
                      </Link>
                    </td>
                    <td className="py-2 text-right tabular-nums font-medium">{row.count}</td>
                    <td className="py-2 text-right tabular-nums text-[#62584E]">{row.lastResultCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="text-sm text-[#62584E]">No searches recorded yet—try searching in the header or /search.</p>
          )}
        </section>

        <section className="bg-[#FFFCF6] border border-[#D8CABB] p-6 space-y-4">
          <h2 className="font-editorial text-2xl flex items-center gap-2">
            <Activity className="w-5 h-5 text-[#A34F2A]" />
            <span>Zero-Result Search Gaps</span>
          </h2>
          {data?.zeroResultSearches.length ? (
            <table className="w-full text-sm text-left">
              <thead className="border-b border-[#D8CABB] text-xs uppercase text-[#62584E]">
                <tr>
                  <th className="py-2">Query</th>
                  <th className="py-2 text-right">Zero-Hit Count</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D8CABB]/60">
                {data.zeroResultSearches.map(row => (
                  <tr key={row.query}>
                    <td className="py-2">{row.query}</td>
                    <td className="py-2 text-right tabular-nums text-[#A34F2A] font-semibold">
                      {row.zeroResultCount}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="text-sm text-[#62584E]">Zero-result searches will appear here so you can add synonyms or source missing machines.</p>
          )}
        </section>
      </div>

      {/* Technical SEO & Feed Endpoints */}
      <section className="bg-[#FFFCF6] border border-[#D8CABB] p-6 space-y-4">
        <h2 className="font-editorial text-2xl">Live SEO, Sitemap, Merchant Feed & GEO Endpoints</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {endpoints.map(ep => (
            <a
              key={ep.href}
              href={ep.href}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between p-3 border border-[#D8CABB] hover:border-[#A34F2A] text-sm"
            >
              <span>{ep.label}</span>
              <ExternalLink className="w-3.5 h-3.5 text-[#A34F2A] shrink-0" />
            </a>
          ))}
        </div>
      </section>
    </div>
  );
}
