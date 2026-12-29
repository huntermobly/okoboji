import React from "react";
import { Link, useLocation } from "wouter";
import { ArrowRight, GitCompareArrows, X } from "lucide-react";
import { useStore } from "@/contexts/StoreContext";

export function CompareBar() {
  const [location] = useLocation();
  const { compareIds, compareProcess, clearCompare } = useStore();

  if (compareIds.length === 0 || location === "/compare") return null;

  return (
    <div
      role="region"
      aria-label="Machine comparison tray"
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 w-[calc(100%-2rem)] max-w-xl bg-[#211E1B] text-[#F7F2E8] border border-[#62584E] shadow-[0_14px_32px_rgba(33,30,27,0.28)] px-4 py-3 flex items-center justify-between gap-3 rounded-[2px]"
    >
      <div className="flex items-center gap-3 min-w-0">
        <GitCompareArrows className="w-5 h-5 text-[#D8CABB] shrink-0" aria-hidden="true" />
        <div className="min-w-0">
          <p className="text-sm font-medium truncate">
            {compareIds.length} of 3 {compareProcess ?? ""} machines selected
          </p>
          <p className="text-xs text-[#D8CABB]/80 truncate">
            Compare normalized specifications side by side
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <Link
          href={`/compare?ids=${compareIds.join(",")}`}
          className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 bg-[#F7F2E8] text-[#211E1B] text-xs font-semibold rounded-[2px] hover:bg-[#FFFCF6] transition-colors"
        >
          <span>Compare now</span>
          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </Link>
        <button
          type="button"
          onClick={clearCompare}
          aria-label="Clear comparison selection"
          className="inline-flex items-center justify-center min-h-[40px] min-w-[40px] text-[#D8CABB] hover:text-[#FFFCF6]"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
