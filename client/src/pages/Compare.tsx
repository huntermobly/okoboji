import React, { useMemo, useState } from "react";
import { Link, useSearch } from "wouter";
import { ArrowRight, FileText, GitCompareArrows, X } from "lucide-react";
import { useStore } from "@/contexts/StoreContext";
import { trpc } from "@/lib/trpc";
import type { Product } from "../../../drizzle/schema";
import { formatInr, resolveBuyAction } from "../../../shared/catalog";

interface CompareRow {
  label: string;
  values: string[];
  hasDifference: boolean;
}

export default function Compare() {
  const searchStr = useSearch();
  const { compareIds, toggleCompare, clearCompare, addToCart, addToQuote } = useStore();
  const [differencesOnly, setDifferencesOnly] = useState(false);

  const idsToFetch = useMemo(() => {
    const sp = new URLSearchParams(searchStr);
    const urlIds = (sp.get("ids") || "")
      .split(",")
      .map(s => Number(s.trim()))
      .filter(n => Number.isInteger(n) && n > 0)
      .slice(0, 3);
    return urlIds.length > 0 ? urlIds : compareIds.slice(0, 3);
  }, [searchStr, compareIds]);

  const productsQuery = trpc.catalog.byIds.useQuery(
    { ids: idsToFetch },
    { enabled: idsToFetch.length > 0 }
  );

  // Preserve requested order
  const machines: Product[] = useMemo(() => {
    const map = new Map((productsQuery.data ?? []).map(p => [p.id, p]));
    return idsToFetch.map(id => map.get(id)).filter((p): p is Product => Boolean(p));
  }, [productsQuery.data, idsToFetch]);

  // Normalized aligned rows (keeping Working / Cutting Width strictly separate from Machine Footprint)
  const rows: CompareRow[] = useMemo(() => {
    if (machines.length === 0) return [];
    const baseDefs: Array<{ label: string; get: (p: Product) => string }> = [
      { label: "SKU / Model Code", get: p => p.sku || p.modelName || "Not listed" },
      { label: "Process Category", get: p => p.categoryPath || "Not listed" },
      {
        label: "Availability",
        get: p =>
          p.stockStatus === "in_stock"
            ? "In stock"
            : p.stockStatus === "backorder"
              ? "On order / Ask"
              : "Quote only",
      },
      {
        label: "Price (INR)",
        get: p => formatInr(p.salePriceInr ?? p.regularPriceInr),
      },
      { label: "Drive Type", get: p => p.driveType || "Not listed" },
      {
        label: "Working / Cutting Width",
        get: p => (p.workingWidthMm ? `${p.workingWidthMm} mm` : "Not listed"),
      },
      { label: "Max Thickness / Capacity", get: p => p.maxThickness || "Not listed" },
      { label: "Sheet Format", get: p => p.sheetSize || "Not listed" },
      { label: "Speed / Output Rate", get: p => p.speedSpec || "Not listed" },
      { label: "Power / Voltage", get: p => p.powerSpec || "Not listed" },
      {
        label: "Machine Weight",
        get: p => (p.weightKg ? (p.weightKg.toLowerCase().includes("kg") ? p.weightKg : `${p.weightKg} kg`) : "Not listed"),
      },
      {
        label: "Machine Footprint (Dimensions)",
        get: p => p.footprintMm || "Not listed",
      },
    ];

    return baseDefs.map(def => {
      const values = machines.map(def.get);
      const unique = new Set(values.map(v => v.trim().toLowerCase()));
      return {
        label: def.label,
        values,
        hasDifference: unique.size > 1,
      };
    });
  }, [machines]);

  const visibleRows = differencesOnly ? rows.filter(r => r.hasDifference) : rows;

  return (
    <div className="studio-shell py-8 lg:py-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#D8CABB]">
        <div>
          <div className="flex items-center gap-2.5 mb-2">
            <span className="studio-rule" />
            <span className="text-xs uppercase tracking-[0.14em] text-[#62584E] font-semibold">
              Side-by-Side Specification Matrix
            </span>
          </div>
          <h1 className="font-editorial text-4xl sm:text-5xl text-[#211E1B]">
            Compare machines
          </h1>
          <p className="text-sm text-[#62584E] mt-2">
            Compare up to three machines from one category with normalized units. Working width and
            machine footprint are always separated.
          </p>
        </div>

        {machines.length > 0 && (
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 min-h-[44px] px-3.5 bg-[#FFFCF6] border border-[#D8CABB] text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={differencesOnly}
                onChange={e => setDifferencesOnly(e.target.checked)}
                className="accent-[#A34F2A] w-4 h-4"
              />
              <span>Show differences only</span>
            </label>
            <button type="button" onClick={clearCompare} className="studio-btn-outline text-xs">
              Clear all
            </button>
          </div>
        )}
      </div>

      {machines.length === 0 ? (
        <div className="mt-10 border border-[#D8CABB] bg-[#FFFCF6] p-10 text-center space-y-4">
          <GitCompareArrows className="w-8 h-8 text-[#62584E] mx-auto" />
          <h2 className="font-editorial text-3xl text-[#211E1B]">No machines selected yet</h2>
          <p className="text-sm text-[#62584E] max-w-md mx-auto">
            Select the compare icon on up to three machines from the same process category to align
            their cutting width, drive type, power and pricing side by side.
          </p>
          <div className="flex justify-center gap-3 pt-2">
            <Link href="/category/cutting" className="studio-btn-primary">
              <span>Browse paper cutters</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link href="/catalog" className="studio-btn-outline">
              All machines
            </Link>
          </div>
        </div>
      ) : (
        /* Only the comparison table may scroll horizontally on narrow phones */
        <div className="mt-8 overflow-x-auto border border-[#D8CABB] bg-[#FFFCF6]">
          <table className="w-full min-w-[680px] border-collapse text-left">
            <thead>
              <tr className="border-b border-[#D8CABB] bg-[#F7F2E8]/70 align-top">
                <th className="w-[210px] p-4 text-xs uppercase tracking-[0.12em] text-[#62584E] font-semibold">
                  Specification
                </th>
                {machines.map(machine => {
                  const buy = resolveBuyAction(machine);
                  return (
                    <th key={machine.id} className="p-4 border-l border-[#D8CABB] min-w-[210px]">
                      <div className="flex items-start justify-between gap-2 mb-3">
                        <span className="text-[0.7rem] uppercase tracking-[0.1em] text-[#62584E] font-normal">
                          {machine.sku || machine.primaryProcess}
                        </span>
                        <button
                          type="button"
                          onClick={() => toggleCompare(machine)}
                          aria-label={`Remove ${machine.name} from comparison`}
                          className="p-1 text-[#62584E] hover:text-[#9A2C22]"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      <Link
                        href={`/product/${machine.slug}`}
                        className="flex items-center justify-center h-36 bg-[#F7F2E8]/80 p-3 mb-3"
                      >
                        {machine.imagesJson?.[0] ? (
                          <img
                            src={machine.imagesJson[0]}
                            alt={machine.name}
                            className="max-h-full max-w-full object-contain machine-cutout"
                          />
                        ) : (
                          <span className="text-xs text-[#62584E]">No photo</span>
                        )}
                      </Link>

                      <Link
                        href={`/product/${machine.slug}`}
                        className="block font-studio text-sm font-semibold text-[#211E1B] hover:text-[#A34F2A] min-h-[2.5rem]"
                      >
                        {machine.name}
                      </Link>

                      <p className="text-base font-semibold tabular-nums text-[#211E1B] mt-2">
                        {formatInr(buy.displayPrice)}
                      </p>

                      <div className="flex flex-col gap-2 mt-3">
                        {buy.canPurchase && (
                          <button
                            type="button"
                            onClick={() => addToCart(machine, 1)}
                            className="studio-btn-primary w-full text-xs min-h-[40px] py-1.5"
                          >
                            Add to cart
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => addToQuote(machine, 1)}
                          className="studio-btn-outline w-full text-xs min-h-[40px] py-1.5"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>Request quote</span>
                        </button>
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D8CABB]">
              {visibleRows.map(row => (
                <tr
                  key={row.label}
                  className={row.hasDifference ? "bg-[#F7F2E8]/35" : "bg-[#FFFCF6]"}
                >
                  <th
                    scope="row"
                    className="p-4 text-xs font-semibold text-[#62584E] align-top"
                  >
                    {row.label}
                  </th>
                  {row.values.map((val, idx) => (
                    <td
                      key={idx}
                      className={`p-4 border-l border-[#D8CABB] text-sm tabular-nums align-top ${
                        val === "Not listed" ? "text-[#62584E]/75 italic" : "text-[#211E1B] font-medium"
                      }`}
                    >
                      {val}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
