import React from "react";
import { Link } from "wouter";
import { ArrowRight, Bookmark, Check, GitCompareArrows, ImageOff } from "lucide-react";
import { useStore } from "@/contexts/StoreContext";
import type { Product } from "../../../drizzle/schema";
import { formatInr, resolveBuyAction } from "../../../shared/catalog";

interface ProductCardProps {
  product: Product;
  onActionNavigate?: () => void;
}

export function ProductCard({ product, onActionNavigate }: ProductCardProps) {
  const { isSaved, toggleSave, isComparing, toggleCompare, addToCart, addToQuote } = useStore();
  const saved = isSaved(product.id);
  const comparing = isComparing(product.id);
  const action = resolveBuyAction(product);

  const primaryImage = product.imagesJson?.[0] ?? null;

  // Two decision-making specifications (kept concise and scannable)
  const specPills: Array<{ label: string; value: string }> = [];
  if (product.workingWidthMm) {
    specPills.push({ label: "Width", value: `${product.workingWidthMm} mm` });
  } else if (product.sheetSize) {
    specPills.push({ label: "Format", value: product.sheetSize });
  }
  if (product.driveType) {
    specPills.push({ label: "Drive", value: product.driveType });
  }
  if (specPills.length < 2 && product.maxThickness) {
    specPills.push({ label: "Capacity", value: product.maxThickness });
  }
  if (specPills.length < 2 && product.powerSpec) {
    specPills.push({ label: "Power", value: product.powerSpec });
  }

  const handlePrimaryAction = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (action.kind === "add_to_cart") {
      await addToCart(product, 1);
    } else {
      await addToQuote(
        product,
        1,
        action.kind === "ask_availability"
          ? "Availability inquiry (currently backorder/unavailable)"
          : undefined
      );
    }
  };

  return (
    <article className="group flex flex-col bg-[#FFFCF6] border border-[#D8CABB] hover:border-[#211E1B]/50 transition-colors">
      {/* Top utility bar: Process / Stock + Save & Compare */}
      <div className="flex items-center justify-between px-4 pt-3.5 pb-1 gap-2">
        <span
          className={`inline-flex items-center gap-1.5 text-[0.7rem] uppercase tracking-[0.12em] font-semibold ${
            product.stockStatus === "in_stock"
              ? "text-[#2F5E3F]"
              : product.stockStatus === "backorder"
                ? "text-[#8C5A1E]"
                : "text-[#62584E]"
          }`}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              product.stockStatus === "in_stock"
                ? "bg-[#2F5E3F]"
                : product.stockStatus === "backorder"
                  ? "bg-[#8C5A1E]"
                  : "bg-[#62584E]"
            }`}
          />
          {product.stockStatus === "in_stock"
            ? "In stock"
            : product.stockStatus === "backorder"
              ? "On order / Ask"
              : product.stockStatus === "quote_only"
                ? "Quote only"
                : "Unavailable"}
        </span>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => toggleCompare(product)}
            aria-label={comparing ? `Remove ${product.name} from compare` : `Compare ${product.name}`}
            aria-pressed={comparing}
            title="Compare machine"
            className={`inline-flex items-center justify-center min-h-[36px] min-w-[36px] px-2 text-xs border transition-colors ${
              comparing
                ? "border-[#A34F2A] bg-[#A34F2A]/10 text-[#A34F2A]"
                : "border-transparent text-[#62584E] hover:text-[#211E1B] hover:border-[#D8CABB]"
            }`}
          >
            {comparing ? <Check className="w-3.5 h-3.5" /> : <GitCompareArrows className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => toggleSave(product)}
            aria-label={saved ? `Remove ${product.name} from saved` : `Save ${product.name}`}
            aria-pressed={saved}
            title="Save machine"
            className={`inline-flex items-center justify-center min-h-[36px] min-w-[36px] px-2 border transition-colors ${
              saved
                ? "border-[#A34F2A] bg-[#A34F2A]/10 text-[#A34F2A]"
                : "border-transparent text-[#62584E] hover:text-[#211E1B] hover:border-[#D8CABB]"
            }`}
          >
            <Bookmark className={`w-4 h-4 ${saved ? "fill-current" : ""}`} />
          </button>
        </div>
      </div>

      {/* Uncropped Transparent Machine Cutout Frame */}
      <Link
        href={`/product/${product.slug}`}
        onClick={onActionNavigate}
        className="relative flex items-center justify-center h-[215px] sm:h-[235px] px-6 py-4 bg-[#F7F2E8]/55 mx-3 mt-1"
      >
        {primaryImage ? (
          <img
            src={primaryImage}
            alt={`${product.name}${product.sku ? ` (${product.sku})` : ""}`}
            loading="lazy"
            className="max-h-full max-w-full object-contain machine-cutout transition-transform duration-200 group-hover:scale-[1.02]"
          />
        ) : (
          <div className="flex flex-col items-center justify-center text-center text-[#62584E] gap-2 px-4">
            <ImageOff className="w-7 h-7 opacity-40" aria-hidden="true" />
            <span className="text-xs">Approved photo pending</span>
          </div>
        )}
      </Link>

      {/* Info & Specifications */}
      <div className="flex flex-col flex-1 px-4 pt-4 pb-4">
        <p className="text-[0.72rem] uppercase tracking-[0.11em] text-[#62584E] mb-1 truncate">
          {product.subCategory || product.categoryPath}
          {product.sku ? ` · ${product.sku}` : ""}
        </p>

        <Link
          href={`/product/${product.slug}`}
          onClick={onActionNavigate}
          className="font-studio text-[1rem] font-semibold leading-snug text-[#211E1B] hover:text-[#A34F2A] transition-colors line-clamp-2 min-h-[2.75rem]"
        >
          {product.name}
        </Link>

        {/* Two Decision-Making Specifications */}
        <div className="mt-3 grid grid-cols-2 gap-2 border-y border-[#D8CABB]/70 py-2.5 text-xs">
          {specPills.slice(0, 2).map(spec => (
            <div key={spec.label} className="min-w-0">
              <span className="block text-[0.68rem] uppercase tracking-[0.08em] text-[#62584E]">
                {spec.label}
              </span>
              <span className="block font-medium text-[#211E1B] truncate tabular-nums">
                {spec.value}
              </span>
            </div>
          ))}
          {specPills.length === 0 && (
            <div className="col-span-2 text-[#62584E]">Full specifications on machine page</div>
          )}
        </div>

        {/* Price & Verified Buying Action */}
        <div className="mt-auto pt-3.5 flex items-end justify-between gap-3">
          <div>
            {action.displayPrice ? (
              <div>
                <p className="text-lg font-semibold text-[#211E1B] tabular-nums leading-tight">
                  {formatInr(action.displayPrice)}
                </p>
                {product.regularPriceInr &&
                  product.salePriceInr &&
                  product.regularPriceInr > product.salePriceInr && (
                    <p className="text-xs text-[#62584E] line-through tabular-nums">
                      {formatInr(product.regularPriceInr)}
                    </p>
                  )}
              </div>
            ) : (
              <p className="text-sm font-semibold text-[#211E1B]">Request quote</p>
            )}
          </div>

          <button
            type="button"
            onClick={handlePrimaryAction}
            className={
              action.canPurchase
                ? "studio-btn-primary text-xs px-3.5 py-2 min-h-[44px]"
                : "studio-btn-outline text-xs px-3.5 py-2 min-h-[44px]"
            }
          >
            <span>{action.label}</span>
          </button>
        </div>

        <Link
          href={`/product/${product.slug}`}
          onClick={onActionNavigate}
          className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-medium text-[#62584E] hover:text-[#211E1B] py-1"
        >
          <span>Full specifications</span>
          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </Link>
      </div>
    </article>
  );
}
