import React from "react";
import { Link } from "wouter";
import { ArrowRight, CheckCircle2, MapPin, MessageCircle, ShieldCheck, Wrench } from "lucide-react";
import { useSeoHead } from "@/lib/seoHead";
import { ALL_PROCESSES, OKOBOJI_VERIFIED_CONTACT } from "../../../shared/catalog";
import { OKOBOJI_BRAND } from "../../../shared/seoContent";

export default function About() {
  useSeoHead({
    title: "About Okoboji Paper Studio — Finishing Experts",
    description:
      "Learn about Okoboji Paper Studio: 224 verified commercial print-finishing machines, showroom live demos, technical engineering support, and pan-India dispatch.",
    canonicalPath: "/about",
    robots: "index, follow, max-snippet:-1",
    keywords: [
      "about okoboji paper studio",
      "print finishing showroom",
      "commercial machinery specialists",
      "live machine demos",
    ],
  });

  return (
    <div className="studio-shell py-10 lg:py-14 space-y-12">
      <nav aria-label="Breadcrumb" className="text-xs text-[#62584E] flex items-center gap-2">
        <Link href="/" className="hover:text-[#211E1B]">Home</Link>
        <span>/</span>
        <span className="text-[#211E1B] font-medium">About Okoboji</span>
      </nav>

      <header className="max-w-3xl space-y-4">
        <div className="flex items-center gap-2.5">
          <span className="studio-rule" aria-hidden="true" />
          <span className="text-xs uppercase tracking-[0.14em] text-[#62584E] font-semibold">
            Commercial Print-Finishing Specialists
          </span>
        </div>
        <h1 className="font-editorial text-4xl sm:text-5xl text-[#211E1B]">
          About Okoboji Paper Studio
        </h1>
        <p
          data-geo-snippet="true"
          className="text-base sm:text-lg text-[#211E1B] bg-[#FFFCF6] border-l-2 border-[#A34F2A] border border-[#D8CABB] p-5 leading-relaxed"
        >
          {OKOBOJI_BRAND.description}
        </p>
      </header>

      <section aria-labelledby="eeat-pillars" className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <h2 id="eeat-pillars" className="sr-only">Verified Standards</h2>
        <div className="bg-[#FFFCF6] border border-[#D8CABB] p-6 space-y-3">
          <CheckCircle2 className="w-5 h-5 text-[#A34F2A]" />
          <h3 className="font-editorial text-2xl">Verified Specifications</h3>
          <p className="text-sm text-[#62584E] leading-relaxed">
            Every machine listing publishes real working width (mm), drive type, sheet format,
            footprint, and INR pricing directly from verified Okoboji showroom data—never generic
            placeholders.
          </p>
        </div>
        <div className="bg-[#FFFCF6] border border-[#D8CABB] p-6 space-y-3">
          <ShieldCheck className="w-5 h-5 text-[#A34F2A]" />
          <h3 className="font-editorial text-2xl">Live Video Demos</h3>
          <p className="text-sm text-[#62584E] leading-relaxed">
            Before dispatch, our engineering desk runs live WhatsApp video demonstrations on your
            actual paper GSM, cardstock, or laminated stock so you verify cut squareness and finish.
          </p>
        </div>
        <div className="bg-[#FFFCF6] border border-[#D8CABB] p-6 space-y-3">
          <Wrench className="w-5 h-5 text-[#A34F2A]" />
          <h3 className="font-editorial text-2xl">Parts & Technical Support</h3>
          <p className="text-sm text-[#62584E] leading-relaxed">
            We back print shops with spare guillotine blades, polyurethane cutting sticks, creasing
            matrices, heating elements, dies, and responsive operator support.
          </p>
        </div>
      </section>

      <section aria-labelledby="expertise-heading" className="border-t border-[#D8CABB] pt-10 space-y-5">
        <h2 id="expertise-heading" className="font-editorial text-3xl text-[#211E1B]">
          Equipment Categories We Supply
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {ALL_PROCESSES.map(proc => (
            <Link
              key={proc.slug}
              href={`/category/${proc.slug}`}
              className="bg-[#FFFCF6] border border-[#D8CABB] hover:border-[#A34F2A] p-4 transition-colors block"
            >
              <p className="font-editorial text-xl text-[#211E1B]">{proc.label}</p>
              <p className="text-xs text-[#62584E] mt-1">{proc.shortLabel}</p>
            </Link>
          ))}
        </div>
      </section>

      <section className="bg-[#EFE7D8]/70 border border-[#D8CABB] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div>
          <h2 className="font-editorial text-2xl text-[#211E1B]">Speak with our Engineering Desk</h2>
          <p className="text-sm text-[#62584E] mt-1">
            Authored & maintained by {OKOBOJI_BRAND.authorName} ({OKOBOJI_BRAND.authorRole}).
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <a
            href={`https://wa.me/91${OKOBOJI_VERIFIED_CONTACT.whatsappRaw}`}
            target="_blank"
            rel="noopener noreferrer"
            className="studio-btn-primary"
          >
            <MessageCircle className="w-4 h-4" />
            <span>WhatsApp {OKOBOJI_VERIFIED_CONTACT.whatsappDisplay}</span>
          </a>
          <a
            href={OKOBOJI_VERIFIED_CONTACT.showroomMapUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="studio-btn-outline"
          >
            <MapPin className="w-4 h-4" />
            <span>Showroom Map</span>
          </a>
          <Link href="/guides" className="studio-btn-outline">
            <span>Read Buying Guides</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </section>
    </div>
  );
}
