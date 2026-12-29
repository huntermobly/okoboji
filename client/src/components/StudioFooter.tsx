import React from "react";
import { Link } from "wouter";
import { ExternalLink, MapPin, MessageCircle, Server } from "lucide-react";
import { useAuth } from "@/_core/hooks/useAuth";
import { useStore } from "@/contexts/StoreContext";
import {
  OKOBOJI_VERIFIED_CONTACT,
  PRIMARY_FOUR_PROCESSES,
  SHOP_BY_JOBS,
} from "../../../shared/catalog";

export function StudioFooter() {
  const { user } = useAuth();
  const { storeSettings } = useStore();
  const waRaw = storeSettings.contact.whatsappNumber || OKOBOJI_VERIFIED_CONTACT.whatsappRaw;
  const waDisplay = storeSettings.contact.whatsappDisplay || OKOBOJI_VERIFIED_CONTACT.whatsappDisplay;
  const showroomUrl = storeSettings.contact.showroomMapUrl || OKOBOJI_VERIFIED_CONTACT.showroomMapUrl;
  const showroomLabel = storeSettings.contact.showroomLabel || OKOBOJI_VERIFIED_CONTACT.showroomLabel;

  return (
    <footer className="bg-[#EFE7D8]/70 border-t border-[#D8CABB] text-[#211E1B] mt-20">
      <div className="studio-shell py-12 lg:py-14">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-10">
          {/* Brand Column */}
          <div className="lg:col-span-4 space-y-4">
            <Link
              href="/"
              aria-label="Okoboji Paper Studio home"
              className="inline-flex items-center hover:opacity-90 transition-opacity"
            >
              <img
                src="/images/okoboji-logo.png"
                alt="Okoboji — Fulfilling Aspirations"
                width={156}
                height={48}
                className="h-11 sm:h-12 w-auto object-contain block"
              />
            </Link>
            <p className="text-sm text-[#62584E] leading-relaxed max-w-sm">
              Commercial print-finishing machinery catalog sourced directly from verified Okoboji
              specifications — cutting, binding, creasing, laminating and studio finishing systems.
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <a
                href={`https://wa.me/91${waRaw}?text=${encodeURIComponent(
                  "Hello Okoboji team, I would like assistance choosing a finishing machine."
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 min-h-[44px] px-3.5 border border-[#211E1B] text-xs font-medium hover:bg-[#211E1B] hover:text-[#F7F2E8] transition-colors"
              >
                <MessageCircle className="w-4 h-4" aria-hidden="true" />
                <span>WhatsApp {waDisplay}</span>
              </a>
              <a
                href={showroomUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 min-h-[44px] px-3.5 border border-[#D8CABB] bg-[#FFFCF6] text-xs font-medium hover:border-[#211E1B] transition-colors"
              >
                <MapPin className="w-4 h-4 text-[#A34F2A]" aria-hidden="true" />
                <span>{showroomLabel}</span>
                <ExternalLink className="w-3 h-3 opacity-70" aria-hidden="true" />
              </a>
            </div>
          </div>

          {/* Core Processes */}
          <div className="lg:col-span-3">
            <h2 className="text-xs uppercase tracking-[0.14em] text-[#62584E] font-semibold mb-4">
              Core Machines
            </h2>
            <ul className="space-y-2.5 text-sm">
              {PRIMARY_FOUR_PROCESSES.map(proc => (
                <li key={proc.slug}>
                  <Link
                    href={`/category/${proc.slug}`}
                    className="hover:text-[#A34F2A] transition-colors"
                  >
                    {proc.label}
                  </Link>
                </li>
              ))}
              <li>
                <Link href="/catalog" className="hover:text-[#A34F2A] transition-colors">
                  All 224 Machines
                </Link>
              </li>
            </ul>
          </div>

          {/* Shop by Job */}
          <div className="lg:col-span-2">
            <h2 className="text-xs uppercase tracking-[0.14em] text-[#62584E] font-semibold mb-4">
              Shop by Job
            </h2>
            <ul className="space-y-2.5 text-sm">
              {SHOP_BY_JOBS.map(job => (
                <li key={job.slug}>
                  <Link
                    href={`/catalog?job=${job.slug}`}
                    className="hover:text-[#A34F2A] transition-colors"
                  >
                    {job.title}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Buyer Services & Ops */}
          <div className="lg:col-span-3">
            <h2 className="text-xs uppercase tracking-[0.14em] text-[#62584E] font-semibold mb-4">
              Buyer Tools & Operations
            </h2>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link href="/guides" className="hover:text-[#A34F2A] transition-colors">
                  Paper & Finishing Guides
                </Link>
              </li>
              <li>
                <Link href="/about" className="hover:text-[#A34F2A] transition-colors">
                  About Okoboji Studio
                </Link>
              </li>
              <li>
                <Link href="/quote" className="hover:text-[#A34F2A] transition-colors">
                  Request a Quote / Sourcing
                </Link>
              </li>
              <li>
                <Link href="/compare" className="hover:text-[#A34F2A] transition-colors">
                  Compare Specifications
                </Link>
              </li>
              <li>
                <Link href="/account" className="hover:text-[#A34F2A] transition-colors">
                  Orders, Quotes & Saved Sync
                </Link>
              </li>
              <li>
                <Link href="/support" className="hover:text-[#A34F2A] transition-colors">
                  Showroom Demo & Service
                </Link>
              </li>
              <li>
                <Link href="/seo-insights" className="hover:text-[#A34F2A] transition-colors">
                  SEO & Search Insights
                </Link>
              </li>
              {user?.role === "admin" && (
                <li>
                  <Link
                    href="/admin"
                    className="font-semibold text-[#A34F2A] hover:underline transition-colors"
                  >
                    Operations Backend (/admin)
                  </Link>
                </li>
              )}
              <li>
                <Link
                  href="/deployment"
                  className="inline-flex items-center gap-1.5 text-[#62584E] hover:text-[#A34F2A] transition-colors"
                >
                  <Server className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Hostinger Ubuntu VPS Setup</span>
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-[#D8CABB] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-[#62584E]">
          <p>
            Okoboji Paper Studio · Sandbox checkout mode enabled (no live payments processed).
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/policies/shipping" className="hover:text-[#211E1B] underline-offset-4 hover:underline">
              Shipping
            </Link>
            <Link href="/policies/returns" className="hover:text-[#211E1B] underline-offset-4 hover:underline">
              Returns
            </Link>
            <Link href="/policies/privacy" className="hover:text-[#211E1B] underline-offset-4 hover:underline">
              Privacy
            </Link>
            <Link href="/policies/terms" className="hover:text-[#211E1B] underline-offset-4 hover:underline">
              Terms
            </Link>
            <a
              href="/sitemap.xml"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#211E1B] underline-offset-4 hover:underline"
            >
              XML Sitemap
            </a>
            <a
              href="/llms.txt"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#211E1B] underline-offset-4 hover:underline"
            >
              llms.txt
            </a>
            <a
              href="/api/v1/openapi.json"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#211E1B] underline-offset-4 hover:underline"
            >
              OpenAPI v1 Schema
            </a>
            <a
              href="/api/v1/design-tokens"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#211E1B] underline-offset-4 hover:underline"
            >
              Design Tokens JSON
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
