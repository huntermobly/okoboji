import React, { useState } from "react";
import { Link, useLocation, useParams } from "wouter";
import {
  ArrowLeft,
  Bookmark,
  Check,
  ChevronRight,
  FileText,
  GitCompareArrows,
  ImageOff,
  MapPin,
  MessageCircle,
  Minus,
  PlayCircle,
  Plus,
} from "lucide-react";
import { ProductCard } from "@/components/ProductCard";
import { useStore } from "@/contexts/StoreContext";
import { useSeoHead } from "@/lib/seoHead";
import { trpc } from "@/lib/trpc";
import NotFound from "@/pages/NotFound";
import {
  ALL_PROCESSES,
  formatInr,
  OKOBOJI_VERIFIED_CONTACT,
  resolveBuyAction,
} from "../../../shared/catalog";
import { buildProductFaqs, buildProductGeoSummary } from "../../../shared/seoContent";

function toEmbedUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (url.includes("/embed/")) return url;
  const shortMatch = url.match(/youtu\.be\/([a-zA-Z0-9_-]+)/);
  if (shortMatch) return `https://www.youtube.com/embed/${shortMatch[1]}`;
  const watchMatch = url.match(/[?&]v=([a-zA-Z0-9_-]+)/);
  if (watchMatch) return `https://www.youtube.com/embed/${watchMatch[1]}`;
  return null;
}

export default function ProductDetail() {
  const { slug } = useParams<{ slug: string }>();
  const [, setLocation] = useLocation();
  const { isSaved, toggleSave, isComparing, toggleCompare, addToCart, addToQuote } = useStore();

  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [quantity, setQuantity] = useState(1);

  const detailQuery = trpc.catalog.bySlug.useQuery(
    { slug: slug || "" },
    { enabled: Boolean(slug), retry: false }
  );

  const loadedProduct = detailQuery.data?.product;
  const geoSummary = loadedProduct ? buildProductGeoSummary(loadedProduct) : "";
  const resolvedFaqs = loadedProduct ? buildProductFaqs(loadedProduct) : [];

  useSeoHead({
    title: loadedProduct
      ? (loadedProduct.seoTitle || `${loadedProduct.name} | Okoboji`).slice(0, 58)
      : detailQuery.error?.data?.code === "NOT_FOUND"
        ? "Machine Not Found (404) | Okoboji"
        : "Machine Specifications | Okoboji Paper Studio",
    description: loadedProduct
      ? (loadedProduct.seoDescription || geoSummary).slice(0, 156)
      : "Verified technical specifications and INR pricing for Okoboji print-finishing machinery.",
    canonicalPath: loadedProduct ? `/product/${loadedProduct.slug}` : null,
    robots: loadedProduct
      ? "index, follow, max-snippet:-1, max-image-preview:large"
      : "noindex, nofollow",
    ogType: "product",
    ogImage: loadedProduct?.imagesJson?.[0] || "/images/featured/cutting-520h.png",
    keywords: loadedProduct
      ? [loadedProduct.name, loadedProduct.brand, loadedProduct.primaryProcess, loadedProduct.sku || "okoboji"]
      : ["okoboji", "machinery"],
  });

  if (detailQuery.isLoading) {
    return (
      <div className="studio-shell py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-7 h-[460px] bg-[#FFFCF6] border border-[#D8CABB] animate-pulse" />
          <div className="lg:col-span-5 h-[460px] bg-[#FFFCF6] border border-[#D8CABB] animate-pulse" />
        </div>
      </div>
    );
  }

  if (detailQuery.error?.data?.code === "NOT_FOUND" || (!detailQuery.isLoading && !detailQuery.data)) {
    return <NotFound />;
  }

  if (detailQuery.error) {
    return (
      <div className="studio-shell py-16 text-center space-y-4">
        <h1 className="font-editorial text-3xl">Unable to load machine details</h1>
        <p className="text-sm text-[#62584E]">{detailQuery.error.message}</p>
        <button type="button" onClick={() => detailQuery.refetch()} className="studio-btn-primary">
          Retry
        </button>
      </div>
    );
  }

  const { product, related } = detailQuery.data!;
  const images = product.imagesJson ?? [];
  const activeImage = images[selectedImageIdx] ?? images[0] ?? null;
  const action = resolveBuyAction(product);
  const saved = isSaved(product.id);
  const comparing = isComparing(product.id);
  const processDef = ALL_PROCESSES.find(p => p.slug === product.primaryProcess);
  const embedUrl = toEmbedUrl(product.videoUrl);

  const criticalSpecs = [
    { label: "Working / Cutting Width", value: product.workingWidthMm ? `${product.workingWidthMm} mm` : null },
    { label: "Drive Type", value: product.driveType },
    { label: "Max Thickness / Capacity", value: product.maxThickness },
    { label: "Sheet Format", value: product.sheetSize },
    { label: "Power / Voltage", value: product.powerSpec },
    {
      label: "Machine Dimensions",
      value:
        product.lengthCm && product.widthCm && product.heightCm
          ? `${product.lengthCm} × ${product.widthCm} × ${product.heightCm} cm`
          : product.footprintMm,
    },
  ].filter((s): s is { label: string; value: string } => Boolean(s.value));

  const handlePrimary = async () => {
    if (action.kind === "add_to_cart") {
      await addToCart(product, quantity);
    } else {
      await addToQuote(
        product,
        quantity,
        action.kind === "ask_availability"
          ? `Availability inquiry for ${product.name}`
          : undefined
      );
      setLocation("/quote");
    }
  };

  const whatsappNum = product.whatsappNumber || OKOBOJI_VERIFIED_CONTACT.whatsappRaw;
  const liveDemoNum = product.liveDemoWhatsapp || whatsappNum;
  const currentPageUrl =
    typeof window !== "undefined" ? window.location.href : `/product/${product.slug}`;
  const formatTemplate = (tpl: string | null | undefined, fallback: string) =>
    (tpl || fallback)
      .replace(/\{product_name\}/gi, product.name)
      .replace(/\{product_url\}/gi, currentPageUrl);
  const whatsappText = formatTemplate(
    product.whatsappMessage,
    `Hello Okoboji, I would like information about ${product.name}${product.sku ? ` (SKU: ${product.sku})` : ""}.`
  );
  const liveDemoMsg = formatTemplate(
    product.liveDemoMessage,
    `I would like a live video call demo of ${product.name} (${currentPageUrl}).`
  );
  const offerBlocks = Array.isArray(product.offerBlocksJson) ? product.offerBlocksJson : [];

  return (
    <div className="studio-shell py-8 lg:py-10">
      {/* Top Breadcrumb + Back */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs text-[#62584E]">
          <Link href="/" className="hover:text-[#211E1B]">
            Home
          </Link>
          <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
          <Link
            href={processDef ? `/category/${processDef.slug}` : "/catalog"}
            className="hover:text-[#211E1B]"
          >
            {processDef?.label ?? "Catalog"}
          </Link>
          <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="text-[#211E1B] font-medium truncate max-w-[260px] sm:max-w-md">
            {product.name}
          </span>
        </nav>

        <button
          type="button"
          onClick={() => window.history.back()}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#62584E] hover:text-[#211E1B] min-h-[36px]"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to results</span>
        </button>
      </div>

      {/* Main Split: Gallery Left / Buying & Critical Specs Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
        {/* Gallery Column */}
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-[#FFFCF6] border border-[#D8CABB] p-6 sm:p-10 flex items-center justify-center min-h-[320px] sm:min-h-[460px]">
            {activeImage ? (
              <img
                src={activeImage}
                alt={`${product.name} — view ${selectedImageIdx + 1}`}
                className="max-h-[420px] max-w-full object-contain machine-cutout"
              />
            ) : (
              <div className="flex flex-col items-center gap-2 text-[#62584E] text-sm">
                <ImageOff className="w-10 h-10 opacity-40" />
                <span>Approved machine photograph pending</span>
              </div>
            )}
          </div>

          {images.length > 1 && (
            <div className="flex gap-2.5 overflow-x-auto pb-1">
              {images.map((url, idx) => (
                <button
                  key={url + idx}
                  type="button"
                  onClick={() => setSelectedImageIdx(idx)}
                  aria-label={`Show image ${idx + 1} of ${images.length}`}
                  aria-current={idx === selectedImageIdx ? "true" : undefined}
                  className={`w-20 h-20 p-2 bg-[#FFFCF6] border shrink-0 flex items-center justify-center transition-colors ${
                    idx === selectedImageIdx
                      ? "border-[#A34F2A] ring-1 ring-[#A34F2A]"
                      : "border-[#D8CABB] hover:border-[#211E1B]"
                  }`}
                >
                  <img
                    src={url}
                    alt={`${product.name} thumbnail ${idx + 1}`}
                    className="max-w-full max-h-full object-contain"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Buying & Specifications Column */}
        <div className="lg:col-span-5 space-y-6">
          <div className="border-b border-[#D8CABB] pb-5">
            <div className="flex flex-wrap items-center gap-2.5 mb-2">
              <span className="studio-rule" />
              <span className="text-xs uppercase tracking-[0.14em] text-[#62584E] font-semibold">
                {product.categoryPath}
              </span>
            </div>

            <h1 className="font-editorial text-3xl sm:text-4xl text-[#211E1B] leading-tight">
              {product.name}
            </h1>

            <p
              data-geo-snippet="true"
              className="mt-3 text-sm text-[#211E1B]/90 bg-[#FFFCF6] border border-[#D8CABB] border-l-2 border-l-[#A34F2A] px-3.5 py-2.5 leading-relaxed"
            >
              {geoSummary}
            </p>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 mt-3 text-xs text-[#62584E]">
              {product.sku && (
                <span className="font-medium text-[#211E1B]">SKU: {product.sku}</span>
              )}
              {product.modelName && <span>Model: {product.modelName}</span>}
              <span>Brand: {product.brand}</span>
              <a
                href={`/product/${product.slug}.md`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#A34F2A] hover:underline"
              >
                Specs (.md)
              </a>
            </div>
          </div>

          {/* Verified Availability & INR Pricing */}
          <div className="bg-[#FFFCF6] border border-[#D8CABB] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span
                className={`inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.1em] ${
                  product.stockStatus === "in_stock"
                    ? "text-[#2F5E3F]"
                    : product.stockStatus === "backorder"
                      ? "text-[#8C5A1E]"
                      : "text-[#62584E]"
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    product.stockStatus === "in_stock"
                      ? "bg-[#2F5E3F]"
                      : product.stockStatus === "backorder"
                        ? "bg-[#8C5A1E]"
                        : "bg-[#62584E]"
                  }`}
                />
                {product.stockStatus === "in_stock"
                  ? "Verified in stock"
                  : product.stockStatus === "backorder"
                    ? "Currently on order — confirm availability"
                    : product.stockStatus === "quote_only"
                      ? "Quote required"
                      : "Currently unavailable"}
              </span>

              <span className="text-xs text-[#62584E]">Variant: Standard</span>
            </div>

            <div>
              {action.displayPrice ? (
                <div className="flex items-baseline gap-3">
                  <span className="text-3xl font-semibold tabular-nums text-[#211E1B]">
                    {formatInr(action.displayPrice)}
                  </span>
                  {product.regularPriceInr &&
                    product.salePriceInr &&
                    product.regularPriceInr > product.salePriceInr && (
                      <span className="text-sm text-[#62584E] line-through tabular-nums">
                        {formatInr(product.regularPriceInr)}
                      </span>
                    )}
                </div>
              ) : (
                <p className="text-xl font-semibold text-[#211E1B]">Request quote for pricing</p>
              )}
              <p className="text-xs text-[#62584E] mt-1">
                Taxes, freight & installation terms confirmed on formal invoice.
              </p>
            </div>

            {/* Quantity + Primary Action */}
            <div className="flex flex-col sm:flex-row gap-3 pt-1">
              <div className="inline-flex items-center border border-[#D8CABB] bg-[#F7F2E8] self-start">
                <button
                  type="button"
                  onClick={() => setQuantity(q => Math.max(1, q - 1))}
                  aria-label="Decrease quantity"
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center hover:bg-[#EFE7D8]"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="w-10 text-center text-sm font-semibold tabular-nums">
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={() => setQuantity(q => Math.min(20, q + 1))}
                  aria-label="Increase quantity"
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center hover:bg-[#EFE7D8]"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={handlePrimary}
                className={
                  action.canPurchase
                    ? "studio-btn-primary flex-1"
                    : "studio-btn-outline flex-1"
                }
              >
                {action.label}
              </button>
            </div>

            {/* Secondary Actions: Add to Quote List (kept separate from cart), Save, Compare */}
            <div className="grid grid-cols-3 gap-2 pt-1">
              <button
                type="button"
                onClick={() => addToQuote(product, quantity)}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-2 border border-[#D8CABB] bg-[#F7F2E8]/70 hover:border-[#211E1B] text-xs font-medium"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Add to quote</span>
              </button>

              <button
                type="button"
                onClick={() => toggleSave(product)}
                aria-pressed={saved}
                className={`inline-flex items-center justify-center gap-1.5 min-h-[44px] px-2 border text-xs font-medium ${
                  saved
                    ? "border-[#A34F2A] bg-[#A34F2A]/10 text-[#A34F2A]"
                    : "border-[#D8CABB] bg-[#F7F2E8]/70 hover:border-[#211E1B]"
                }`}
              >
                <Bookmark className={`w-3.5 h-3.5 ${saved ? "fill-current" : ""}`} />
                <span>{saved ? "Saved" : "Save"}</span>
              </button>

              <button
                type="button"
                onClick={() => toggleCompare(product)}
                aria-pressed={comparing}
                className={`inline-flex items-center justify-center gap-1.5 min-h-[44px] px-2 border text-xs font-medium ${
                  comparing
                    ? "border-[#A34F2A] bg-[#A34F2A]/10 text-[#A34F2A]"
                    : "border-[#D8CABB] bg-[#F7F2E8]/70 hover:border-[#211E1B]"
                }`}
              >
                {comparing ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <GitCompareArrows className="w-3.5 h-3.5" />
                )}
                <span>{comparing ? "Comparing" : "Compare"}</span>
              </button>
            </div>

            {/* Verified Showroom & Live Demo Inquiry */}
            <div className="pt-3 border-t border-[#D8CABB] flex flex-wrap gap-3 text-xs">
              <a
                href={`https://wa.me/91${liveDemoNum}?text=${encodeURIComponent(liveDemoMsg)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-[#211E1B] hover:text-[#A34F2A] font-medium py-1"
              >
                <MessageCircle className="w-4 h-4 text-[#A34F2A]" />
                <span>{product.liveDemoText || "Schedule live demo"} (WhatsApp)</span>
              </a>
              <a
                href={`https://wa.me/91${whatsappNum}?text=${encodeURIComponent(whatsappText)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-[#62584E] hover:text-[#211E1B] py-1"
              >
                <span>WhatsApp Sales Desk</span>
              </a>
              {product.showroomUrl && (
                <a
                  href={product.showroomUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-[#62584E] hover:text-[#211E1B] py-1"
                >
                  <MapPin className="w-4 h-4" />
                  <span>{product.showroomText || "Visit Our Showroom"}</span>
                </a>
              )}
            </div>

            {/* Enriched WooCommerce CSV Offer Blocks (Live demo, Insurance, Finance, Service) */}
            {offerBlocks.length > 0 && (
              <div className="pt-3 border-t border-[#D8CABB] grid grid-cols-2 sm:grid-cols-4 gap-2">
                {offerBlocks.map((block, idx) => {
                  const blkNum = block.whatsappNumber || liveDemoNum;
                  const blkMsg = formatTemplate(
                    block.whatsappMessage,
                    `Hello Okoboji, I would like details on ${block.label} for ${product.name} (${currentPageUrl}).`
                  );
                  return (
                    <a
                      key={`${block.label}-${idx}`}
                      href={`https://wa.me/91${blkNum}?text=${encodeURIComponent(blkMsg)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-2 px-2.5 py-2 border border-[#D8CABB] bg-[#F7F2E8]/70 hover:border-[#A34F2A] transition-colors text-xs text-[#211E1B]"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-[#A34F2A] shrink-0" />
                      <span className="font-medium truncate">{block.label}</span>
                    </a>
                  );
                })}
              </div>
            )}
          </div>

          {/* Critical Specifications Highlight (shown BEFORE full table) */}
          {criticalSpecs.length > 0 && (
            <div>
              <h2 className="text-xs uppercase tracking-[0.14em] text-[#62584E] font-semibold mb-3">
                Critical Specifications
              </h2>
              <dl className="grid grid-cols-2 gap-px bg-[#D8CABB] border border-[#D8CABB]">
                {criticalSpecs.map(item => (
                  <div key={item.label} className="bg-[#FFFCF6] p-3.5">
                    <dt className="text-[0.7rem] uppercase tracking-[0.08em] text-[#62584E]">
                      {item.label}
                    </dt>
                    <dd className="text-sm font-semibold text-[#211E1B] mt-0.5 tabular-nums">
                      {item.value}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </div>
      </div>

      {/* Full Specifications Table & Overview */}
      <div className="mt-14 pt-10 border-t border-[#D8CABB] grid grid-cols-1 lg:grid-cols-12 gap-10">
        {/* Full Technical Specifications */}
        <section aria-labelledby="full-specs-heading" className="lg:col-span-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <span className="studio-rule" />
            <h2 id="full-specs-heading" className="font-editorial text-3xl text-[#211E1B]">
              Technical specifications
            </h2>
          </div>

          <div className="border border-[#D8CABB] bg-[#FFFCF6] divide-y divide-[#D8CABB]/70">
            <div className="grid grid-cols-12 px-4 py-3 text-sm">
              <span className="col-span-5 text-[#62584E]">Working / Cutting Width</span>
              <span className="col-span-7 font-medium tabular-nums">
                {product.workingWidthMm ? `${product.workingWidthMm} mm` : "Not listed"}
              </span>
            </div>
            <div className="grid grid-cols-12 px-4 py-3 text-sm">
              <span className="col-span-5 text-[#62584E]">Machine Footprint</span>
              <span className="col-span-7 font-medium tabular-nums">
                {product.footprintMm || "Not listed"}
              </span>
            </div>
            {(product.specsJson ?? []).map(spec => (
              <div key={spec.key} className="grid grid-cols-12 px-4 py-3 text-sm">
                <span className="col-span-5 text-[#62584E]">{spec.label}</span>
                <span className="col-span-7 font-medium tabular-nums">{spec.value}</span>
              </div>
            ))}
          </div>
        </section>

        {/* Machine Overview & Key Features */}
        <section aria-labelledby="overview-heading" className="lg:col-span-6 space-y-6">
          <div className="flex items-center gap-2.5">
            <span className="studio-rule" />
            <h2 id="overview-heading" className="font-editorial text-3xl text-[#211E1B]">
              Machine overview
            </h2>
          </div>

          {product.description && (
            <div className="text-sm sm:text-[0.95rem] text-[#211E1B]/90 leading-relaxed space-y-3 whitespace-pre-line">
              {product.description.slice(0, 1800)}
            </div>
          )}

          {(product.keyFeaturesJson?.length ?? 0) > 0 && (
            <div className="pt-2">
              <h3 className="text-xs uppercase tracking-[0.14em] text-[#62584E] font-semibold mb-3">
                Key Capabilities
              </h3>
              <ul className="space-y-2 border-t border-[#D8CABB] pt-3">
                {product.keyFeaturesJson.slice(0, 6).map((feat, idx) => (
                  <li key={idx} className="text-sm text-[#211E1B] flex items-start gap-2.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#A34F2A] mt-2 shrink-0" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>

      {/* Product Demo Video (only shown when supplied in CSV) */}
      {embedUrl && (
        <section aria-labelledby="video-heading" className="mt-14 pt-10 border-t border-[#D8CABB]">
          <div className="flex items-center gap-2.5 mb-5">
            <PlayCircle className="w-5 h-5 text-[#A34F2A]" />
            <h2 id="video-heading" className="font-editorial text-3xl text-[#211E1B]">
              Machine demonstration
            </h2>
          </div>
          <div className="aspect-video max-w-3xl border border-[#D8CABB] bg-[#211E1B]">
            <iframe
              src={embedUrl}
              title={`${product.name} demonstration video`}
              className="w-full h-full"
              loading="lazy"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
        </section>
      )}

      {/* Product FAQs (only shown when supplied in CSV) */}
      {resolvedFaqs.length > 0 && (
        <section aria-labelledby="faq-heading" className="mt-14 pt-10 border-t border-[#D8CABB]">
          <div className="flex items-center gap-2.5 mb-6">
            <span className="studio-rule" />
            <h2 id="faq-heading" className="font-editorial text-3xl text-[#211E1B]">
              Frequently asked questions
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {resolvedFaqs.map((faq, idx) => (
              <details
                key={idx}
                className="bg-[#FFFCF6] border border-[#D8CABB] p-4 group"
              >
                <summary className="font-medium text-sm text-[#211E1B] cursor-pointer list-none flex items-start justify-between gap-3">
                  <span>{faq.q}</span>
                  <span className="text-[#A34F2A] text-lg leading-none">+</span>
                </summary>
                <p className="text-sm text-[#62584E] mt-3 leading-relaxed border-t border-[#D8CABB]/60 pt-3">
                  {faq.a}
                </p>
              </details>
            ))}
          </div>
        </section>
      )}

      {/* Related / Alternative Okoboji Models */}
      {related.length > 0 && (
        <section aria-labelledby="related-heading" className="mt-16 pt-10 border-t border-[#D8CABB]">
          <div className="flex items-center justify-between gap-4 mb-6">
            <div>
              <div className="flex items-center gap-2.5 mb-1.5">
                <span className="studio-rule" />
                <span className="text-xs uppercase tracking-[0.14em] text-[#62584E] font-semibold">
                  {action.canPurchase ? "Comparable Okoboji Models" : "Available Alternatives"}
                </span>
              </div>
              <h2 id="related-heading" className="font-editorial text-3xl text-[#211E1B]">
                Related machines
              </h2>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {related.map(rel => (
              <ProductCard key={rel.id} product={rel} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
